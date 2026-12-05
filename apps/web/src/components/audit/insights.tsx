"use client";
import { useMemo } from "react";
import { Check, ChevronRight, Globe, Lightbulb, Minus, X } from "lucide-react";
import { CATEGORY_LABELS, SEVERITY_WEIGHT, isNoindex, type AuditResult, type CrawledPage, type Finding, type Severity } from "@sitelens/core";
import { Badge, Card, CardHeader, CopyButton, SeverityBadge, Stat } from "@/components/ui/primitives";
import { cn, formatBytes, pathOnly } from "@/lib/utils";

/**
 * Website insights: a deterministic profile of the audited site plus a prioritised action plan.
 * Everything here is derived from the crawl — no estimates, no AI.
 */

const HOSTS: [string, (h: Record<string, string>) => boolean][] = [
  ["Vercel", (h) => "x-vercel-id" in h || /vercel/i.test(h.server ?? "")],
  ["Netlify", (h) => "x-nf-request-id" in h || /netlify/i.test(h.server ?? "")],
  ["Cloudflare", (h) => "cf-ray" in h || /cloudflare/i.test(h.server ?? "")],
  ["AWS CloudFront", (h) => "x-amz-cf-id" in h || /cloudfront/i.test(h.via ?? "")],
  ["Fastly", (h) => /fastly/i.test(`${h["x-served-by"] ?? ""} ${h.via ?? ""}`) || "x-fastly-request-id" in h],
  ["GitHub Pages", (h) => "x-github-request-id" in h],
  ["Google Cloud", (h) => /gws|gfe|google/i.test(h.server ?? "") || "x-goog-generation" in h],
  ["Azure", (h) => "x-azure-ref" in h || "x-ms-request-id" in h],
  ["Akamai", (h) => /akamai/i.test(h.server ?? "") || "x-akamai-transformed" in h],
  ["Render", (h) => "rndr-id" in h],
  ["Fly.io", (h) => "fly-request-id" in h],
  ["PythonAnywhere", (h) => /pythonanywhere/i.test(h.server ?? "")],
  ["Shopify", (h) => "x-shopid" in h || "x-shopify-stage" in h],
  ["WP Engine", (h) => "x-wpe-backend" in h],
];

const SECURITY_HEADERS: [string, string][] = [
  ["strict-transport-security", "HSTS"],
  ["content-security-policy", "Content-Security-Policy"],
  ["x-content-type-options", "X-Content-Type-Options"],
  ["x-frame-options", "X-Frame-Options"],
  ["referrer-policy", "Referrer-Policy"],
  ["permissions-policy", "Permissions-Policy"],
];

interface PlanItem {
  key: string;
  title: string;
  severity: Severity;
  category: Finding["category"];
  urls: string[];
  fix: string;
  verify: string;
  explanation: string;
  points: number;
}

function pct(n: number, d: number) {
  return d ? Math.round((n / d) * 100) : 0;
}

function buildInsights(audit: AuditResult) {
  const html = audit.crawl.pages.filter((p): p is CrawledPage & { data: NonNullable<CrawledPage["data"]> } => !!p.data && p.status >= 200 && p.status < 300);
  const home = html.find((p) => p.depth === 0) ?? html[0];
  const h = home?.headers ?? {};
  const hosting = HOSTS.filter(([, test]) => test(h)).map(([n]) => n);
  const tech = new Set<string>();
  html.forEach((p) => p.data.frameworkHints.forEach((t) => tech.add(t)));
  if (h["x-powered-by"]) tech.add(h["x-powered-by"]);

  // Content & links
  let words = 0, h1 = 0, h2 = 0, h3 = 0, internal = 0, external = 0, images = 0, imagesAlt = 0;
  const extDomains = new Map<string, number>();
  const inbound = new Map<string, number>();
  for (const p of html) {
    words += p.data.wordCount;
    for (const hd of p.data.headings) (hd.level === 1 ? (h1++) : hd.level === 2 ? (h2++) : hd.level === 3 ? (h3++) : 0);
    for (const l of p.data.links) {
      if (!l.anchor || !l.url) continue;
      if (l.internal) {
        internal++;
        if (l.url !== p.finalUrl) inbound.set(l.url, (inbound.get(l.url) ?? 0) + 1);
      } else {
        external++;
        try {
          const d = new URL(l.url).hostname.replace(/^www\./, "");
          extDomains.set(d, (extDomains.get(d) ?? 0) + 1);
        } catch {}
      }
    }
    images += p.data.images.length;
    imagesAlt += p.data.images.filter((i) => i.alt !== null).length;
  }
  const byWords = [...html].sort((a, b) => b.data.wordCount - a.data.wordCount);

  // Search appearance coverage
  const n = html.length;
  const coverage = [
    ["Title tag", html.filter((p) => p.data.title).length],
    ["Meta description", html.filter((p) => p.data.metaDescription).length],
    ["Canonical URL", html.filter((p) => p.data.canonical).length],
    ["Exactly one H1", html.filter((p) => p.data.headings.filter((x) => x.level === 1).length === 1).length],
    ["Open Graph image", html.filter((p) => p.data.og["og:image"]).length],
    ["Twitter card", html.filter((p) => p.data.twitter["twitter:card"]).length],
    ["Structured data (JSON-LD)", html.filter((p) => p.data.jsonLd.length > 0).length],
    ["Language attribute", html.filter((p) => p.data.lang).length],
    ["Indexable", html.filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"])).length],
  ] as [string, number][];

  const schemaTypes = new Map<string, number>();
  html.forEach((p) => new Set(p.data.jsonLd.flatMap((b) => b.types)).forEach((t) => schemaTypes.set(t, (schemaTypes.get(t) ?? 0) + 1)));

  // Action plan: group findings, estimate points using the same formula as the scorer.
  const groups = new Map<string, PlanItem>();
  for (const f of audit.findings) {
    if (f.severity === "info") continue;
    const key = `${f.ruleId}|${f.title}`;
    const g = groups.get(key) ?? { key, title: f.title, severity: f.severity, category: f.category, urls: [], fix: f.fix, verify: f.verify, explanation: f.explanation, points: 0 };
    if (SEVERITY_WEIGHT[f.severity] > SEVERITY_WEIGHT[g.severity]) g.severity = f.severity;
    if (!g.urls.includes(f.url)) g.urls.push(f.url);
    groups.set(key, g);
  }
  const plan = [...groups.values()]
    .map((g) => ({ ...g, points: Math.round(SEVERITY_WEIGHT[g.severity] * (0.4 + 0.6 * Math.min(1, g.urls.length / Math.max(1, n)))) }))
    .sort((a, b) => b.points - a.points || b.urls.length - a.urls.length);

  const durationS = Math.max(0, (new Date(audit.crawl.finishedAt).getTime() - new Date(audit.crawl.startedAt).getTime()) / 1000);
  const htmlBytes = html.reduce((s, p) => s + p.bytes, 0);

  return {
    home,
    hosting,
    tech: [...tech],
    server: h.server ?? null,
    https: audit.url.startsWith("https://"),
    httpRedirect: audit.crawl.extraFiles.httpCheck,
    words,
    headings: { h1, h2, h3 },
    internal,
    external,
    extDomains: [...extDomains.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
    topLinked: [...inbound.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6),
    images,
    imagesAlt,
    longest: byWords.slice(0, 3),
    shortest: byWords.slice(-3).reverse(),
    coverage,
    n,
    schemaTypes: [...schemaTypes.entries()].sort((a, b) => b[1] - a[1]),
    plan,
    durationS,
    avgHtml: n ? htmlBytes / n : 0,
    maxDepth: Math.max(0, ...audit.crawl.pages.map((p) => p.depth)),
  };
}

export function InsightsPanel({ audit, onNavigate }: { audit: AuditResult; onNavigate: (tab: string) => void }) {
  const x = useMemo(() => buildInsights(audit), [audit]);
  const home = x.home?.data;
  const totalPoints = x.plan.reduce((s, p) => s + p.points, 0);
  const summary = useMemo(() => summaryText(audit, x), [audit, x]);

  return (
    <div className="grid gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      {/* Profile */}
      <Card className="lg:col-span-12">
        <div className="flex flex-col gap-5 p-5 md:flex-row md:items-start">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-line bg-sunken">
            {home?.favicon ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={home.favicon} alt="" className="h-8 w-8 object-contain" referrerPolicy="no-referrer" onError={(e) => (e.currentTarget.style.display = "none")} />
            ) : (
              <Globe className="h-6 w-6 text-subtle" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-fg">{home?.title ?? new URL(audit.url).hostname}</h2>
            <p className="mt-1 max-w-3xl text-sm text-muted">{home?.metaDescription ?? <span className="italic text-subtle">No meta description on the home page.</span>}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {x.hosting.map((hst) => (
                <Badge key={hst} tone="accent">{hst}</Badge>
              ))}
              {x.tech.map((t) => (
                <Badge key={t}>{t}</Badge>
              ))}
              {x.server && <Badge>server: {x.server}</Badge>}
              {home?.lang && <Badge>lang: {home.lang}</Badge>}
              <Badge tone={x.https ? "good" : "bad"}>{x.https ? "HTTPS" : "no HTTPS"}</Badge>
              {x.hosting.length === 0 && x.tech.length === 0 && !x.server && <span className="text-[12px] text-subtle">Hosting and framework not identifiable from headers/markup.</span>}
            </div>
          </div>
          <CopyButton text={summary} label="Copy summary" className="shrink-0" />
        </div>
        <div className="grid grid-cols-2 gap-6 border-t border-line p-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="Pages crawled" value={audit.stats.pagesCrawled} hint={`${audit.crawl.sitemap.urls.length} in sitemap`} />
          <Stat label="Total words" value={x.words.toLocaleString()} hint={`${audit.stats.avgWordCount} avg / page`} />
          <Stat label="Internal links" value={x.internal.toLocaleString()} hint={`${x.external} external`} />
          <Stat label="Images" value={x.images} hint={`${pct(x.imagesAlt, x.images)}% with alt`} />
          <Stat label="Avg HTML size" value={formatBytes(x.avgHtml)} hint={`${audit.stats.avgResponseMs} ms avg response`} />
          <Stat label="Crawl" value={`${Math.round(x.durationS)} s`} hint={`max depth ${x.maxDepth}`} />
        </div>
      </Card>

      {/* Action plan */}
      <Card className="lg:col-span-7">
        <CardHeader
          title={
            <span className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-accent" /> Prioritised action plan
            </span>
          }
          description={x.plan.length ? `${x.plan.length} issues, ordered by score impact. Points use the same formula as the scores (severity weight × share of pages affected).` : "Nothing above info severity — well done."}
          action={totalPoints > 0 ? <Badge tone="good" className="shrink-0 whitespace-nowrap">up to +{totalPoints} pts</Badge> : undefined}
        />
        <ol className="divide-y divide-line">
          {x.plan.slice(0, 12).map((p, i) => (
            <li key={p.key}>
              <details className="group px-5 py-3 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center gap-3">
                  <span className="w-5 shrink-0 text-right font-mono text-[12px] text-subtle">{i + 1}</span>
                  <SeverityBadge severity={p.severity} className="w-[74px] shrink-0 justify-center" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-medium text-fg">{p.title}</span>
                    <span className="text-[11.5px] text-subtle">
                      {CATEGORY_LABELS[p.category]} · {p.urls.length} URL{p.urls.length === 1 ? "" : "s"}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[12px] text-good">+{p.points}</span>
                  <ChevronRight className="h-4 w-4 shrink-0 text-subtle transition group-open:rotate-90" />
                </summary>
                <div className="mt-3 space-y-2 pl-8 text-[13px]">
                  <p className="text-muted">{p.explanation}</p>
                  <p>
                    <span className="font-medium text-fg">Fix: </span>
                    <span className="text-muted">{p.fix}</span>
                  </p>
                  <p>
                    <span className="font-medium text-fg">Verify: </span>
                    <span className="text-muted">{p.verify}</span>
                  </p>
                  <ul className="space-y-0.5 font-mono text-[11.5px] text-subtle">
                    {p.urls.slice(0, 5).map((u) => (
                      <li key={u} className="truncate">
                        {u}
                      </li>
                    ))}
                    {p.urls.length > 5 && <li>+{p.urls.length - 5} more</li>}
                  </ul>
                </div>
              </details>
            </li>
          ))}
        </ol>
        {x.plan.length > 12 && (
          <button onClick={() => onNavigate("issues")} className="flex w-full items-center justify-center gap-1 border-t border-line py-3 text-[13px] text-muted hover:text-fg">
            See all {x.plan.length} issues <ChevronRight className="h-3.5 w-3.5" />
          </button>
        )}
      </Card>

      {/* Search appearance */}
      <Card className="lg:col-span-5">
        <CardHeader title="Search appearance coverage" description={`Share of ${x.n} HTML pages that have each element.`} />
        <ul className="space-y-2.5 p-5">
          {x.coverage.map(([label, have]) => {
            const v = pct(have, x.n);
            return (
              <li key={label} className="grid grid-cols-[1fr_80px_40px] items-center gap-3 text-[13px] sm:grid-cols-[1fr_120px_44px]">
                <span className="text-muted">{label}</span>
                <div className="h-1.5 overflow-hidden rounded-full bg-line">
                  <div className={cn("h-full rounded-full", v >= 90 ? "bg-good" : v >= 50 ? "bg-warn" : "bg-bad")} style={{ width: `${Math.max(v, 2)}%` }} />
                </div>
                <span className="text-right font-mono text-[12px] text-fg">{v}%</span>
              </li>
            );
          })}
        </ul>
      </Card>

      {/* Content */}
      <Card className="lg:col-span-6">
        <CardHeader title="Content & structure" description="Headings, longest and thinnest pages, and the most linked-to pages." />
        <div className="grid grid-cols-3 gap-4 border-b border-line p-5">
          <Stat label="H1 headings" value={x.headings.h1} />
          <Stat label="H2 headings" value={x.headings.h2} />
          <Stat label="H3 headings" value={x.headings.h3} />
        </div>
        <div className="grid grid-cols-1 gap-px bg-line sm:grid-cols-2 [&>*]:min-w-0">
          <PageList title="Most content" rows={x.longest.map((p) => [p.finalUrl, `${p.data.wordCount} words`])} />
          <PageList title="Least content" rows={x.shortest.map((p) => [p.finalUrl, `${p.data.wordCount} words`])} />
          <PageList title="Most linked internally" rows={x.topLinked.map(([u, c]) => [u, `${c} links`])} />
          <PageList title="Top external domains" rows={x.extDomains.map(([d, c]) => [d, `${c} links`])} raw />
        </div>
      </Card>

      {/* Technical */}
      <Card className="lg:col-span-6">
        <CardHeader title="Technical setup" description="Crawl files, security headers and structured data found." />
        <ul className="divide-y divide-line text-[13px]">
          <Row ok={audit.crawl.robots.found} label="robots.txt" detail={audit.crawl.robots.found ? `${audit.crawl.robots.sitemaps.length} sitemap reference(s)` : `not found (HTTP ${audit.crawl.robots.status})`} />
          <Row ok={audit.crawl.sitemap.urls.length > 0} label="XML sitemap" detail={audit.crawl.sitemap.urls.length ? `${audit.crawl.sitemap.urls.length} URLs from ${audit.crawl.sitemap.sources.length} file(s)` : "none found"} />
          <Row ok={audit.crawl.extraFiles.llmsTxt?.status === 200} label="llms.txt" detail={audit.crawl.extraFiles.llmsTxt?.status === 200 ? formatBytes(audit.crawl.extraFiles.llmsTxt.bytes) : "not found"} neutral />
          <Row ok={audit.crawl.extraFiles.securityTxt?.status === 200} label="security.txt" detail={audit.crawl.extraFiles.securityTxt?.status === 200 ? "present" : "not found"} neutral />
          {x.httpRedirect && <Row ok={x.httpRedirect.finalUrl.startsWith("https://")} label="HTTP → HTTPS redirect" detail={x.httpRedirect.finalUrl.startsWith("https://") ? "redirects" : `ends at ${x.httpRedirect.finalUrl}`} />}
          {x.home?.headersComplete !== false &&
            SECURITY_HEADERS.map(([k, label]) => <Row key={k} ok={!!x.home?.headers[k]} label={label} detail={x.home?.headers[k]?.slice(0, 60) ?? "missing"} />)}
        </ul>
        <div className="border-t border-line p-5">
          <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">Schema.org types</div>
          {x.schemaTypes.length ? (
            <div className="flex flex-wrap gap-1.5">
              {x.schemaTypes.map(([t, c]) => (
                <Badge key={t}>
                  {t} <span className="text-subtle">×{c}</span>
                </Badge>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted">No JSON-LD structured data found. The Fixes tab can generate it.</p>
          )}
        </div>
      </Card>

      {/* Topics */}
      <Card className="lg:col-span-12">
        <CardHeader title="What the site is about" description="Most distinctive topics in the site's own text (TF-IDF). Brand terms are excluded." />
        <div className="flex flex-wrap gap-2 p-5">
          {audit.keywords.siteTerms.slice(0, 24).map((t) => (
            <span key={t.term} className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1 text-[13px] text-fg">
              {t.term} <span className="text-[11px] text-subtle">{t.pages}p</span>
            </span>
          ))}
          {audit.keywords.siteTerms.length === 0 && <p className="text-[13px] text-muted">Not enough text to extract topics.</p>}
        </div>
      </Card>
    </div>
  );
}

function PageList({ title, rows, raw }: { title: string; rows: [string, string][]; raw?: boolean }) {
  return (
    <div className="bg-elev p-4">
      <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">{title}</div>
      {rows.length ? (
        <ul className="space-y-1">
          {rows.map(([u, v]) => (
            <li key={u} className="flex items-center gap-2 text-[12px]">
              <span className="min-w-0 flex-1 truncate font-mono text-muted" title={u}>
                {raw ? u : pathOnly(u)}
              </span>
              <span className="shrink-0 text-fg">{v}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[12px] text-subtle">—</p>
      )}
    </div>
  );
}

function Row({ ok, label, detail, neutral }: { ok: boolean; label: string; detail: string; neutral?: boolean }) {
  return (
    <li className="flex items-center gap-3 px-5 py-2">
      {ok ? <Check className="h-4 w-4 shrink-0 text-good" /> : neutral ? <Minus className="h-4 w-4 shrink-0 text-subtle" /> : <X className="h-4 w-4 shrink-0 text-bad" />}
      <span className="w-32 shrink-0 text-fg sm:w-48">{label}</span>
      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-muted" title={detail}>
        {detail}
      </span>
    </li>
  );
}

function summaryText(audit: AuditResult, x: ReturnType<typeof buildInsights>) {
  const lines = [
    `Website insights — ${audit.url}`,
    `Audited ${new Date(audit.createdAt).toLocaleString()} · overall score ${audit.overall}/100`,
    "",
    `Hosting: ${x.hosting.join(", ") || "unknown"} · Tech: ${x.tech.join(", ") || "unknown"} · ${x.https ? "HTTPS" : "no HTTPS"}`,
    `Pages: ${audit.stats.pagesCrawled} crawled, ${audit.stats.indexablePages} indexable · ${x.words} words · ${x.internal} internal / ${x.external} external links · ${x.images} images (${pct(x.imagesAlt, x.images)}% with alt)`,
    "",
    "Scores:",
    ...audit.scores.map((s) => `- ${CATEGORY_LABELS[s.category]}: ${s.score ?? "n/a"}`),
    "",
    "Action plan:",
    ...x.plan.slice(0, 10).map((p, i) => `${i + 1}. [${p.severity}] ${p.title} (${p.urls.length} URLs, +${p.points} pts) — ${p.fix}`),
  ];
  return lines.join("\n");
}
