"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import {
  detectBrand, generateJsonLd, generateLlmsTxt, generateRobots, generateSitemap, headSnippet, nextMetadataSnippet, nextRobotsAndSitemap, reactHeadSnippet, suggestMetadata, suggestSchemaKind,
  type AuditResult, type CrawledPage, type JsonLdKind, type PageData,
} from "@sitelens/core";
import { Button, Card, CardHeader, CodeBlock, Field, Select, Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { cn, download } from "@/lib/utils";
import { PagePicker } from "./page-picker";

type HtmlPage = CrawledPage & { data: PageData };
const KINDS: JsonLdKind[] = ["Organization+WebSite", "Article", "BreadcrumbList", "FAQPage", "Product", "LocalBusiness", "WebPage"];

export function FixesPanel({ audit }: { audit: AuditResult }) {
  const pages = useMemo(() => audit.crawl.pages.filter((p): p is HtmlPage => !!p.data && p.status === 200), [audit]);
  const brand = useMemo(() => detectBrand(pages), [pages]);
  const [url, setUrl] = useState(pages[0]?.finalUrl ?? "");
  const page = pages.find((p) => p.finalUrl === url) ?? pages[0];
  const [kind, setKind] = useState<JsonLdKind | "auto">("auto");
  const [aiSearch, setAiSearch] = useState(true);
  const [blockTraining, setBlockTraining] = useState(false);
  const [fw, setFw] = useState<"html" | "next" | "react">("html");

  if (!page) return <p className="text-sm text-muted">No HTML pages available to generate fixes from.</p>;
  const primary = audit.keywords.pages.find((k) => k.url === page.finalUrl)?.primary ?? null;
  const meta = suggestMetadata(page, brand, primary);
  const resolvedKind = kind === "auto" ? suggestSchemaKind(page, page.finalUrl === audit.crawl.startUrl) : kind;
  const host = new URL(audit.url).hostname;

  const robots = generateRobots(audit, { allowAiSearch: aiSearch, blockAiTraining: blockTraining });
  const sitemap = generateSitemap(audit);
  const llms = generateLlmsTxt(audit);

  return (
    <Tabs defaultValue="metadata" className="space-y-4">
      <TabsList className="border-b border-line pb-2">
        <TabsTrigger value="metadata">Metadata</TabsTrigger>
        <TabsTrigger value="jsonld">JSON-LD</TabsTrigger>
        <TabsTrigger value="robots">robots.txt</TabsTrigger>
        <TabsTrigger value="sitemap">sitemap.xml</TabsTrigger>
        <TabsTrigger value="llms">llms.txt</TabsTrigger>
        <TabsTrigger value="next">Next.js</TabsTrigger>
      </TabsList>

      <TabsContent value="metadata" className="space-y-4">
        <Card>
          <CardHeader
            title="Metadata suggestions"
            description="Built deterministically from the page's own title, H1, detected topic and opening text. Edit them into your own voice before publishing."
            action={<PagePicker audit={audit} value={page.finalUrl} onChange={setUrl} />}
          />
          <div className="grid gap-5 p-5 lg:grid-cols-2 [&>*]:min-w-0">
            <Compare label="Title" current={meta.currentTitle} suggested={meta.suggestedTitle} range={[30, 60]} />
            <Compare label="Meta description" current={meta.currentDescription} suggested={meta.suggestedDescription} range={[70, 160]} />
          </div>
          <div className="border-t border-line px-5 py-4">
            <div className="mb-3 text-[12px] font-medium text-muted">Search result preview</div>
            <div className="max-w-[600px] font-sans">
              <div className="truncate text-[12px] text-muted">{page.finalUrl}</div>
              <div className="truncate text-[19px] leading-snug text-[#1a0dab] dark:text-[#8ab4f8]">{meta.suggestedTitle}</div>
              <div className="line-clamp-2 text-[13px] text-muted">{meta.suggestedDescription}</div>
            </div>
            <ul className="mt-3 space-y-0.5 text-[12px] text-subtle">
              {meta.rationale.map((r) => (
                <li key={r}>• {r}</li>
              ))}
            </ul>
          </div>
        </Card>
        <div className="flex items-center gap-1">
          {(["html", "next", "react"] as const).map((f) => (
            <button key={f} onClick={() => setFw(f)} className={cn("rounded-md px-2.5 py-1 text-[12px]", fw === f ? "bg-sunken text-fg" : "text-muted hover:text-fg")}>
              {f === "html" ? "HTML <head>" : f === "next" ? "Next.js metadata" : "React 19"}
            </button>
          ))}
        </div>
        <CodeBlock code={fw === "html" ? headSnippet(page, meta) : fw === "next" ? nextMetadataSnippet(page, meta) : reactHeadSnippet(page, meta)} title={fw === "html" ? "index.html" : fw === "next" ? "app/page.tsx" : "PageMeta.tsx"} />
      </TabsContent>

      <TabsContent value="jsonld" className="space-y-4">
        <Card>
          <CardHeader
            title="Structured data generator"
            description="Prefilled with real values from the page. Replace any TODO markers, then validate with Google's Rich Results Test."
            action={
              <div className="flex flex-wrap gap-2">
                <PagePicker audit={audit} value={page.finalUrl} onChange={setUrl} />
                <Select value={kind} onChange={(v) => setKind(v as JsonLdKind | "auto")} options={[{ value: "auto", label: `Auto (${resolvedKind})` }, ...KINDS.map((k) => ({ value: k, label: k }))]} />
              </div>
            }
          />
          <div className="p-5">
            <CodeBlock code={generateJsonLd(page, resolvedKind)} title={`${resolvedKind} JSON-LD`} maxHeight={480} />
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="robots">
        <Card>
          <CardHeader title="robots.txt" description="Keeps your existing Disallow rules for all crawlers and adds a Sitemap line." action={<DlButton name="robots.txt" content={robots} />} />
          <div className="divide-y divide-line px-5">
            <Field label="Allow AI search & user-initiated fetchers" description="OAI-SearchBot, ChatGPT-User, Claude-SearchBot, Claude-User, PerplexityBot…">
              <Switch checked={aiSearch} onCheckedChange={setAiSearch} />
            </Field>
            <Field label="Block AI model-training crawlers" description="GPTBot, ClaudeBot, Google-Extended, CCBot… (a policy choice — no SEO impact on classic search)">
              <Switch checked={blockTraining} onCheckedChange={setBlockTraining} />
            </Field>
          </div>
          <div className="p-5">
            <CodeBlock code={robots} title="robots.txt" />
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="sitemap">
        <Card>
          <CardHeader title="sitemap.xml" description="Only crawled URLs that returned 200, weren't redirected, aren't noindex and are self-canonical." action={<DlButton name="sitemap.xml" content={sitemap} type="application/xml" />} />
          <div className="p-5">
            <CodeBlock code={sitemap} title={`sitemap.xml — ${(sitemap.match(/<url>/g) ?? []).length} URLs`} maxHeight={480} />
            {audit.crawl.limits.hitPageLimit && <p className="mt-2 text-[12px] text-warn">The crawl hit its page limit, so this sitemap may be incomplete. Increase max pages in Settings or use the CLI.</p>}
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="llms">
        <Card>
          <CardHeader title="llms.txt draft" description="A curated markdown map of your site for LLM tools (llmstxt.org). Edit the summary and prune sections before publishing." action={<DlButton name="llms.txt" content={llms} />} />
          <div className="p-5">
            <CodeBlock code={llms} title="llms.txt" maxHeight={480} />
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="next">
        <Card>
          <CardHeader title="Next.js App Router" description={`Native robots.ts and sitemap.ts for ${host}`} />
          <div className="p-5">
            <CodeBlock code={nextRobotsAndSitemap(audit)} title="app/robots.ts + app/sitemap.ts" maxHeight={480} />
          </div>
        </Card>
      </TabsContent>
    </Tabs>
  );
}

function Compare({ label, current, suggested, range }: { label: string; current: string | null; suggested: string; range: [number, number] }) {
  const ok = (s: string | null) => !!s && s.length >= range[0] && s.length <= range[1];
  return (
    <div className="space-y-2">
      <div className="text-[12px] font-medium text-muted">{label}</div>
      <div className="rounded-lg border border-line bg-sunken p-3">
        <div className="flex items-center justify-between text-[11px] text-subtle">
          <span>Current</span>
          <span className={cn("tabular-nums", ok(current) ? "text-good" : "text-warn")}>{current?.length ?? 0} chars</span>
        </div>
        <p className="mt-1 text-[13px] text-fg">{current || <span className="text-bad">missing</span>}</p>
      </div>
      <div className="rounded-lg border border-accent/40 bg-accent-soft/40 p-3">
        <div className="flex items-center justify-between text-[11px] text-subtle">
          <span>Suggested</span>
          <span className={cn("tabular-nums", ok(suggested) ? "text-good" : "text-warn")}>{suggested.length} chars</span>
        </div>
        <p className="mt-1 text-[13px] text-fg">{suggested}</p>
      </div>
    </div>
  );
}

function DlButton({ name, content, type = "text/plain" }: { name: string; content: string; type?: string }) {
  return (
    <Button size="sm" variant="outline" onClick={() => download(name, content, type)}>
      <Download className="h-3.5 w-3.5" /> {name}
    </Button>
  );
}
