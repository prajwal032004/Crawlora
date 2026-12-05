"use client";
import { useMemo } from "react";
import { Check, Minus } from "lucide-react";
import { looksEnglish, readability, type AuditResult } from "@sitelens/core";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { cn, pathOnly } from "@/lib/utils";
import { IssuesPanel } from "./issues";
import { site } from "@/site.config";

export function KeywordsPanel({ audit }: { audit: AuditResult }) {
  const k = audit.keywords;
  const intents = useMemo(() => {
    const m = new Map<string, number>();
    k.pages.forEach((p) => m.set(p.intent, (m.get(p.intent) ?? 0) + 1));
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  }, [k]);
  const read = useMemo(
    () =>
      audit.crawl.pages
        .filter((p) => p.data && p.data.wordCount > 100 && looksEnglish(p.data.text))
        .map((p) => ({ url: p.finalUrl, words: p.data!.wordCount, r: readability(p.data!.text) }))
        .filter((x) => x.r),
    [audit],
  );
  const maxScore = Math.max(1, ...k.phrases.map((t) => t.score));

  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">
        Topics are derived only from your own page text (TF-IDF over titles, headings and body). {site.name} does not estimate search volume, difficulty or rankings — connect Google Search Console data for those.
        {k.brandTerms.length > 0 && (
          <>
            {" "}Brand terms excluded: <span className="font-mono text-fg">{k.brandTerms.join(", ")}</span>.
          </>
        )}
      </p>
      <div className="grid gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <Card className="lg:col-span-5">
          <CardHeader title="Site topics" description="Recurring phrases across crawled pages" />
          <ul className="space-y-1.5 p-5">
            {k.phrases.slice(0, 18).map((t) => (
              <li key={t.term} className="grid grid-cols-[1fr_auto] items-center gap-3">
                <div className="relative h-6 overflow-hidden rounded bg-sunken">
                  <div className="absolute inset-y-0 left-0 rounded bg-accent-soft" style={{ width: `${(t.score / maxScore) * 100}%` }} />
                  <span className="relative px-2 text-[12px] leading-6 text-fg">{t.term}</span>
                </div>
                <span className="w-24 text-right text-[11px] tabular-nums text-muted">
                  {t.count}× · {t.pages}p
                </span>
              </li>
            ))}
            {k.phrases.length === 0 && <li className="text-sm text-muted">Not enough text to extract recurring phrases.</li>}
          </ul>
        </Card>
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader title="Search intent (heuristic)" description="Classified from titles, H1, URL and schema" />
            <div className="flex flex-wrap gap-2 p-5">
              {intents.map(([i, n]) => (
                <Badge key={i} tone={i === "unknown" ? "neutral" : "accent"} className="text-[12px]">
                  {i} <span className="text-muted">· {n}</span>
                </Badge>
              ))}
            </div>
          </Card>
          {k.cannibalization.length > 0 && (
            <Card>
              <CardHeader title="Possible cannibalization" description="Pages sharing the same main topic" />
              <ul className="divide-y divide-line">
                {k.cannibalization.map((c) => (
                  <li key={c.term} className="px-5 py-3">
                    <div className="text-[13px] font-medium text-fg">“{c.term}”</div>
                    <div className="mt-1 space-y-0.5">
                      {c.urls.map((u) => (
                        <div key={u} className="truncate font-mono text-[12px] text-muted">
                          {pathOnly(u)}
                        </div>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card>
            <CardHeader title="Readability" description="Flesch Reading Ease (English pages only). 60+ is plain English; below 30 is very difficult." />
            <ul className="scroll-thin max-h-64 divide-y divide-line overflow-auto">
              {read.length === 0 && <li className="px-5 py-3 text-sm text-muted">No English pages with enough prose to score.</li>}
              {read
                .sort((a, b) => a.r!.fleschReadingEase - b.r!.fleschReadingEase)
                .map((x) => (
                  <li key={x.url} className="flex items-center gap-3 px-5 py-2 text-[12px]">
                    <span className="min-w-0 flex-1 truncate font-mono text-fg">{pathOnly(x.url)}</span>
                    <span className="text-muted">{x.words} words</span>
                    <span className={cn("w-12 text-right font-semibold tabular-nums", x.r!.fleschReadingEase >= 60 ? "text-good" : x.r!.fleschReadingEase >= 30 ? "text-warn" : "text-bad")}>{x.r!.fleschReadingEase}</span>
                  </li>
                ))}
            </ul>
          </Card>
        </div>
      </div>
      <Card className="overflow-hidden">
        <CardHeader title="Main topic per page & placement" description="Is each page's detected main topic present in its key positions?" />
        <div className="scroll-thin max-h-[60vh] overflow-auto">
          <table className="w-full text-left text-[12px]">
            <thead className="sticky top-0 bg-sunken text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Page</th>
                <th className="px-3 py-2 font-medium">Main topic</th>
                {["Title", "H1", "Description", "URL", "Intro"].map((h) => (
                  <th key={h} className="hidden px-2 py-2 text-center font-medium md:table-cell">
                    {h}
                  </th>
                ))}
                <th className="hidden px-3 py-2 font-medium lg:table-cell">Related terms</th>
              </tr>
            </thead>
            <tbody>
              {k.pages.map((p) => (
                <tr key={p.url} className="border-t border-line/70">
                  <td className="max-w-[240px] truncate px-4 py-2 font-mono text-fg">{pathOnly(p.url)}</td>
                  <td className="px-3 py-2 text-fg">{p.primary ?? "—"}</td>
                  {(["title", "h1", "description", "url", "intro"] as const).map((key) => (
                    <td key={key} className="hidden px-2 py-2 text-center md:table-cell">
                      {p.placement?.[key] ? <Check className="mx-auto h-3.5 w-3.5 text-good" aria-label="present" /> : <Minus className="mx-auto h-3.5 w-3.5 text-subtle" aria-label="absent" />}
                    </td>
                  ))}
                  <td className="hidden max-w-[300px] truncate px-3 py-2 text-muted lg:table-cell">{p.secondary.slice(0, 5).join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <IssuesPanel audit={audit} categories={["content", "keywords"]} title="Content & keyword issues" />
    </div>
  );
}
