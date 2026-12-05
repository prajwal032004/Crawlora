"use client";
import { useState } from "react";
import { Plus, X } from "lucide-react";
import { CATEGORY_LABELS, coerceStartUrl, compareCompetitors, type AuditResult, type Category, type CompetitorComparison } from "@sitelens/core";
import { saveAudit } from "@/lib/db";
import { runBrowserAudit } from "@/lib/runner";
import { useSettings } from "@/lib/store";
import { Badge, Button, Card, CardHeader, Input } from "@/components/ui/primitives";
import { cn, scoreTone, TONE_TEXT } from "@/lib/utils";

export function CompareView() {
  const settings = useSettings((s) => s.settings);
  const [urls, setUrls] = useState(["", ""]);
  const [pages, setPages] = useState(15);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompetitorComparison | null>(null);

  const run = async () => {
    const list = urls.map((u) => coerceStartUrl(u)).filter((u): u is string => !!u);
    if (list.length < 2) return setError("Enter your site and at least one competitor.");
    setError(null);
    setResult(null);
    const audits: AuditResult[] = [];
    try {
      for (const [i, u] of list.entries()) {
        setStatus(`Auditing ${i + 1}/${list.length}: ${u}`);
        const a = await runBrowserAudit(u, { settings, maxPagesOverride: pages, onProgress: (p) => setStatus(`Auditing ${i + 1}/${list.length}: ${u} — ${p.crawled} pages`) });
        audits.push(a);
        await saveAudit(a, i === 0 ? "primary" : "competitor").catch(() => undefined);
      }
      setResult(compareCompetitors(audits[0]!, audits.slice(1)));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setStatus(null);
    }
  };

  const cats: Category[] = ["crawlability", "indexability", "metadata", "social", "images", "content", "structured-data", "performance", "security", "ai-readiness"];

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="display text-4xl text-fg">Compare competitors</h1>
        <p className="mt-1 text-sm text-muted">Same engine, same rules, side by side. Gaps come from crawled content and markup — not from estimated search data.</p>
      </div>
      <Card className="p-5">
        <div className="space-y-2">
          {urls.map((u, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="w-24 shrink-0 text-[12px] text-muted">{i === 0 ? "Your site" : `Competitor ${i}`}</span>
              <Input value={u} onChange={(e) => setUrls((s) => s.map((x, j) => (j === i ? e.target.value : x)))} placeholder={i === 0 ? "yoursite.com" : "competitor.com"} className="font-mono" aria-label={i === 0 ? "Your site" : `Competitor ${i}`} />
              {i > 1 && (
                <Button size="icon" variant="ghost" onClick={() => setUrls((s) => s.filter((_, j) => j !== i))} aria-label="Remove">
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          {urls.length < 5 && (
            <Button variant="ghost" size="sm" onClick={() => setUrls((s) => [...s, ""])}>
              <Plus className="h-3.5 w-3.5" /> Add competitor
            </Button>
          )}
          <label className="ml-auto flex items-center gap-2 text-[13px] text-muted">
            Pages per site
            <Input type="number" min={1} max={100} value={pages} onChange={(e) => setPages(Math.max(1, Math.min(100, Number(e.target.value) || 1)))} className="w-20" />
          </label>
          <Button onClick={run} loading={!!status}>
            Compare
          </Button>
        </div>
        {status && <p className="mt-3 text-[13px] text-muted">{status}</p>}
        {error && <p className="mt-3 text-[13px] text-bad">{error}</p>}
      </Card>

      {result && (
        <>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-[13px]">
              <thead className="bg-sunken/60 text-[12px] text-muted">
                <tr>
                  <th className="px-4 py-2 font-medium">Metric</th>
                  {result.rows.map((r, i) => (
                    <th key={r.url} className="px-3 py-2 font-medium">
                      <span className="block max-w-[180px] truncate font-mono text-fg">{new URL(r.url).hostname}</span>
                      {i === 0 && <Badge tone="accent">you</Badge>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <Row label="Overall" values={result.rows.map((r) => r.overall)} score />
                {cats.map((c) => (
                  <Row key={c} label={CATEGORY_LABELS[c]} values={result.rows.map((r) => r.scores[c] ?? null)} score />
                ))}
                <Row label="HTML pages crawled" values={result.rows.map((r) => r.pages)} />
                <Row label="Avg. words / page" values={result.rows.map((r) => r.avgWords)} />
                <Row label="Avg. title length" values={result.rows.map((r) => r.avgTitleLength)} />
                <Row label="Pages with OG title+image" values={result.rows.map((r) => `${r.hasOg}%`)} />
                <Row label="Avg. response (ms)" values={result.rows.map((r) => r.avgResponseMs)} />
                <tr className="border-t border-line/70 align-top">
                  <td className="px-4 py-2 text-muted">Schema types</td>
                  {result.rows.map((r) => (
                    <td key={r.url} className="px-3 py-2 text-[12px] text-fg">
                      {r.schemaTypes.join(", ") || "—"}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader title="Content gaps" description="Recurring topics on competitor sites that never appear in your crawled text" />
              <ul className="flex flex-wrap gap-2 p-5">
                {result.contentGaps.length === 0 && <li className="text-sm text-muted">No gaps found in the crawled sample.</li>}
                {result.contentGaps.map((g) => (
                  <li key={g.term}>
                    <Badge tone="accent">
                      {g.term} <span className="text-muted">· {g.competitors.length}</span>
                    </Badge>
                  </li>
                ))}
              </ul>
            </Card>
            <Card>
              <CardHeader title="Structured data gaps" description="Schema types competitors use that you don't" />
              <ul className="divide-y divide-line">
                {result.schemaGaps.length === 0 && <li className="px-5 py-3 text-sm text-muted">None.</li>}
                {result.schemaGaps.map((g) => (
                  <li key={g.type} className="flex items-center justify-between px-5 py-2 text-[13px]">
                    <span className="font-mono text-fg">{g.type}</span>
                    <span className="text-[12px] text-muted">{g.competitors.map((c) => new URL(c).hostname).join(", ")}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, values, score }: { label: string; values: (number | string | null)[]; score?: boolean }) {
  const nums = values.filter((v): v is number => typeof v === "number");
  const best = score && nums.length ? Math.max(...nums) : null;
  return (
    <tr className="border-t border-line/70">
      <td className="px-4 py-2 text-muted">{label}</td>
      {values.map((v, i) => (
        <td key={i} className={cn("px-3 py-2 tabular-nums", score && typeof v === "number" ? TONE_TEXT[scoreTone(v)] : "text-fg", best !== null && v === best && "font-semibold")}>
          {v ?? "n/a"}
        </td>
      ))}
    </tr>
  );
}
