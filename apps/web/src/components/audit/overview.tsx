"use client";
import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, ChevronRight, Info } from "lucide-react";
import { CATEGORY_LABELS, diffAudits, SEVERITIES, type AuditDiff, type AuditResult, type Category } from "@sitelens/core";
import { previousAuditFor } from "@/lib/db";
import { Card, CardHeader, ScoreBar, ScoreRing, SeverityBadge, Stat, Tip } from "@/components/ui/primitives";
import { cn, scoreTone, SEV_STYLES, TONE_TEXT } from "@/lib/utils";

const CATEGORY_TAB: Partial<Record<Category, string>> = {
  social: "social",
  images: "images",
  content: "content",
  keywords: "content",
  "structured-data": "schema",
  performance: "performance",
  accessibility: "accessibility",
  security: "security",
  "ai-readiness": "ai",
};

export function Overview({ audit, onNavigate }: { audit: AuditResult; onNavigate: (tab: string) => void }) {
  const [diff, setDiff] = useState<AuditDiff | null>(null);
  useEffect(() => {
    previousAuditFor(audit).then((prev) => setDiff(prev ? diffAudits(prev.data, audit) : null));
  }, [audit]);

  const total = audit.findings.length;
  const sevCounts = SEVERITIES.map((s) => ({ s, n: audit.findings.filter((f) => f.severity === s).length }));
  const groups = new Map<string, { title: string; severity: (typeof SEVERITIES)[number]; n: number; category: Category }>();
  audit.findings.forEach((f) => {
    if (f.severity === "info") return;
    const g = groups.get(f.title);
    const rank = (s: string) => SEVERITIES.indexOf(s as (typeof SEVERITIES)[number]);
    const severity = g && rank(g.severity) < rank(f.severity) ? g.severity : f.severity;
    groups.set(f.title, { title: f.title, severity, category: f.category, n: (g?.n ?? 0) + 1 });
  });
  const top = [...groups.values()].sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) || b.n - a.n).slice(0, 8);

  return (
    <div className="grid gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      <Card className="flex flex-col items-center justify-center gap-3 p-6 lg:col-span-3">
        <ScoreRing score={audit.overall} size={152} stroke={10} label="Overall" />
        <p className="text-center text-[12px] text-muted">Weighted average of {audit.scores.filter((s) => s.score !== null).length} category scores. Deterministic — re-running on the same crawl yields the same score.</p>
        {diff && (
          <div className={cn("inline-flex items-center gap-1 text-sm font-medium", diff.overallDelta >= 0 ? "text-good" : "text-bad")}>
            {diff.overallDelta >= 0 ? <ArrowUpRight className="h-4 w-4" /> : <ArrowDownRight className="h-4 w-4" />}
            {diff.overallDelta >= 0 ? "+" : ""}
            {diff.overallDelta} since previous audit
          </div>
        )}
      </Card>

      <Card className="lg:col-span-9">
        <div className="grid grid-cols-2 gap-6 p-5 sm:grid-cols-3 lg:grid-cols-6">
          <Stat label="URLs crawled" value={audit.stats.pagesCrawled} hint={`depth ≤ ${audit.crawl.limits.maxDepth}`} />
          <Stat label="Indexable pages" value={audit.stats.indexablePages} hint={`of ${audit.stats.htmlPages} HTML`} />
          <Stat label="Broken links" value={<span className={audit.stats.brokenLinks ? "text-bad" : ""}>{audit.stats.brokenLinks}</span>} hint={`${audit.crawl.linkChecks.length} links checked`} />
          <Stat label="Redirected URLs" value={audit.stats.redirects} />
          <Stat label="Avg. words / page" value={audit.stats.avgWordCount} />
          <Stat label="Avg. response" value={`${audit.stats.avgResponseMs} ms`} hint={`from ${audit.crawl.engine}`} />
        </div>
        <div className="border-t border-line px-5 py-4">
          <div className="mb-2 flex items-center justify-between text-[12px] text-muted">
            <span>{total} findings by severity</span>
            <button className="inline-flex items-center gap-0.5 hover:text-fg" onClick={() => onNavigate("issues")}>
              View all <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full" role="img" aria-label={sevCounts.map((x) => `${x.n} ${x.s}`).join(", ")}>
            {sevCounts
              .filter((x) => x.n > 0)
              .map((x) => (
                <Tip key={x.s} content={`${x.n} ${SEV_STYLES[x.s].label}`}>
                  <div className={cn("h-full first:rounded-l-full last:rounded-r-full", SEV_STYLES[x.s].dot)} style={{ width: `${(x.n / Math.max(1, total)) * 100}%` }} />
                </Tip>
              ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5">
            {sevCounts.map((x) => (
              <span key={x.s} className="inline-flex items-center gap-1.5 text-[12px] text-muted">
                <span className={cn("h-2 w-2 rounded-full", SEV_STYLES[x.s].dot)} />
                {SEV_STYLES[x.s].label} <span className="tabular-nums text-fg">{x.n}</span>
              </span>
            ))}
          </div>
        </div>
      </Card>

      <Card className="lg:col-span-7">
        <CardHeader title="Category scores" description="100 minus weighted penalties per rule; measured categories blend in their tool score." />
        <ul className="divide-y divide-line">
          {audit.scores.map((s) => {
            const tone = scoreTone(s.score);
            return (
              <li key={s.category}>
                <button
                  onClick={() => onNavigate(CATEGORY_TAB[s.category] ?? "issues")}
                  className="grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 px-5 py-2.5 text-left transition hover:bg-sunken sm:grid-cols-[180px_1fr_44px_90px]"
                >
                  <span className="flex items-center gap-1.5 text-[13px] font-medium text-fg">
                    {CATEGORY_LABELS[s.category]}
                    {s.note && (
                      <Tip content={s.note}>
                        <Info className="h-3.5 w-3.5 text-subtle" />
                      </Tip>
                    )}
                  </span>
                  <span className="order-3 col-span-2 sm:order-none sm:col-span-1">
                    <ScoreBar score={s.score} />
                  </span>
                  <span className={cn("text-right text-sm font-semibold tabular-nums", TONE_TEXT[tone])}>{s.score ?? "n/a"}</span>
                  <span className="hidden text-right text-[12px] text-muted sm:block">{s.findings} findings</span>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      <div className="flex flex-col gap-4 lg:col-span-5">
        <Card>
          <CardHeader title="Top issues" description="Highest-impact problems first" />
          {top.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">No issues above “info” severity. Nicely done.</p>
          ) : (
            <ul className="divide-y divide-line">
              {top.map((g) => (
                <li key={g.title} className="flex items-center gap-3 px-5 py-2.5">
                  <SeverityBadge severity={g.severity} className="w-[74px] justify-center" />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-fg">{g.title}</span>
                  <span className="text-[12px] tabular-nums text-muted">×{g.n}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        {diff && (
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-fg">Since the previous audit</h3>
            <p className="mt-0.5 text-[12px] text-muted">Compared with {new Date(diff.baseline.createdAt).toLocaleString()}</p>
            <div className="mt-4 grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-xl font-semibold tabular-nums text-good">{diff.fixed.length}</div>
                <div className="text-[12px] text-muted">fixed</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums text-bad">{diff.introduced.length}</div>
                <div className="text-[12px] text-muted">new</div>
              </div>
              <div>
                <div className="text-xl font-semibold tabular-nums text-fg">{diff.persisting.length}</div>
                <div className="text-[12px] text-muted">persisting</div>
              </div>
            </div>
          </Card>
        )}
        {audit.crawl.notes.length > 0 && (
          <Card className="p-5">
            <h3 className="text-sm font-semibold text-fg">Crawl notes</h3>
            <ul className="mt-2 space-y-1.5 text-[12px] text-muted">
              {audit.crawl.notes.slice(0, 8).map((n) => (
                <li key={n} className="flex gap-2">
                  <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {n}
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
    </div>
  );
}
