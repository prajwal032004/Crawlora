"use client";
import { useState } from "react";
import Link from "next/link";
import { Gauge, KeyRound, Play, Server, Zap } from "lucide-react";
import type { AuditResult, PerformanceMeasurement } from "@sitelens/core";
import { companionLighthouse, MeasureError, quickSpeedCheck, runPageSpeed, type QuickSpeedResult } from "@/lib/measure";
import { fetcherFor } from "@/lib/runner";
import { useSettings } from "@/lib/store";
import { useAddMeasurements } from "@/lib/use-audit-update";
import { Badge, Button, Card, CardHeader, EmptyState, ScoreRing, Spinner, Stat } from "@/components/ui/primitives";
import { cn, formatBytes, pathOnly } from "@/lib/utils";
import { IssuesPanel } from "./issues";
import { htmlUrls, PagePicker } from "./page-picker";

const METRICS: { key: keyof PerformanceMeasurement["metrics"]; label: string; good: number; poor: number; fmt: (v: number) => string }[] = [
  { key: "lcp", label: "Largest Contentful Paint", good: 2500, poor: 4000, fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  { key: "inp", label: "Interaction to Next Paint (field)", good: 200, poor: 500, fmt: (v) => `${Math.round(v)} ms` },
  { key: "cls", label: "Cumulative Layout Shift", good: 0.1, poor: 0.25, fmt: (v) => v.toFixed(3) },
  { key: "fcp", label: "First Contentful Paint", good: 1800, poor: 3000, fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  { key: "tbt", label: "Total Blocking Time", good: 200, poor: 600, fmt: (v) => `${Math.round(v)} ms` },
  { key: "si", label: "Speed Index", good: 3400, poor: 5800, fmt: (v) => `${(v / 1000).toFixed(2)} s` },
  { key: "ttfb", label: "Server response time", good: 800, poor: 1800, fmt: (v) => `${Math.round(v)} ms` },
];

export function PerformancePanel({ audit }: { audit: AuditResult }) {
  const settings = useSettings((s) => s.settings);
  const add = useAddMeasurements();
  const [url, setUrl] = useState(htmlUrls(audit)[0] ?? audit.url);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; reason: string } | null>(null);
  const [quick, setQuick] = useState<QuickSpeedResult | null>(null);

  const runQuick = async () => {
    setBusy("quick");
    setError(null);
    try {
      setQuick(await quickSpeedCheck(fetcherFor(settings), url, audit));
    } catch (e) {
      setError({ message: (e as Error).message, reason: e instanceof MeasureError ? e.reason : "other" });
    } finally {
      setBusy(null);
    }
  };

  const run = async (kind: "psi-mobile" | "psi-desktop" | "lh-mobile") => {
    setBusy(kind);
    setError(null);
    try {
      const m = kind === "lh-mobile" ? await companionLighthouse(settings.companionUrl, url, "mobile") : await runPageSpeed(url, kind === "psi-mobile" ? "mobile" : "desktop", settings.psiKey);
      await add((prev) => ({ performance: [...prev.performance.filter((x) => !(x.url === m.url && x.strategy === m.strategy && x.source === m.source)), m] }));
    } catch (e) {
      setError({ message: (e as Error).message, reason: e instanceof MeasureError ? e.reason : "other" });
    } finally {
      setBusy(null);
    }
  };
  const ms = audit.measurements.performance;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="Measure Core Web Vitals"
          description="Real measurements only: PageSpeed Insights (Google; a free API key in Settings makes it reliable), Lighthouse on your machine via the companion, or a key-free Quick speed check."
          action={<PagePicker audit={audit} value={url} onChange={setUrl} />}
        />
        <div className="flex flex-wrap items-center gap-2 p-5">
          <Button onClick={() => run("psi-mobile")} loading={busy === "psi-mobile"} disabled={!!busy}>
            <Play className="h-3.5 w-3.5" /> PageSpeed — mobile
          </Button>
          <Button variant="outline" onClick={() => run("psi-desktop")} loading={busy === "psi-desktop"} disabled={!!busy}>
            PageSpeed — desktop
          </Button>
          <Button variant="outline" onClick={() => run("lh-mobile")} loading={busy === "lh-mobile"} disabled={!!busy || settings.engine !== "companion"} title={settings.engine !== "companion" ? "Switch the engine to Local companion in Settings" : undefined}>
            <Server className="h-3.5 w-3.5" /> Lighthouse (companion)
          </Button>
          <Button variant="outline" onClick={runQuick} loading={busy === "quick"} disabled={!!busy}>
            <Zap className="h-3.5 w-3.5" /> Quick speed check
          </Button>
        </div>
        <p className="-mt-2 px-5 pb-4 text-[12px] text-muted">
          PageSpeed sends the URL to Google ({settings.psiKey ? "using your API key" : "no key — shared daily quota"}). Lighthouse via the companion stays local. Quick speed check needs nothing: it times the page and weighs its files through your crawl engine.
        </p>
        {busy && busy !== "quick" && (
          <div className="flex items-center gap-2.5 border-t border-line px-5 py-3 text-[13px] text-muted">
            <Spinner className="h-4 w-4" /> Google is loading the page in Lighthouse — this usually takes 15–40 seconds…
          </div>
        )}
        {error && (
          <div className="flex flex-col gap-3 border-t border-line bg-bad/5 px-5 py-3 text-[13px] sm:flex-row sm:items-center sm:justify-between">
            <p className="text-bad">{error.message}</p>
            {(error.reason === "quota" || error.reason === "key") && (
              <div className="flex shrink-0 gap-2">
                <a href="https://developers.google.com/speed/docs/insights/v5/get-started#APIKey" target="_blank" rel="noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 font-medium text-fg hover:bg-sunken">
                  <KeyRound className="h-3.5 w-3.5" /> Get a free key
                </a>
                <Link href="/settings" className="inline-flex h-8 items-center rounded-lg bg-fg px-3 font-medium text-bg hover:opacity-90">
                  Add key in Settings
                </Link>
              </div>
            )}
          </div>
        )}
      </Card>

      {quick && <QuickResult r={quick} />}

      {ms.length === 0 ? (
        <Card>
          <EmptyState icon={<Gauge className="h-5 w-5" />} title="Not measured yet" scribble="no fake numbers here" description="Static checks below come from the HTML. Run a measurement above to get real LCP, CLS, TBT and field INP." />
        </Card>
      ) : (
        ms.map((m) => (
          <Card key={`${m.source}-${m.strategy}-${m.url}`}>
            <CardHeader
              title={
                <span className="flex flex-wrap items-center gap-2">
                  {m.source === "lighthouse" ? "Lighthouse" : "PageSpeed Insights"} <Badge>{m.strategy}</Badge> <span className="font-mono text-[12px] font-normal text-muted">{pathOnly(m.url)}</span>
                </span>
              }
              description={`Measured ${new Date(m.fetchedAt).toLocaleString()}`}
            />
            <div className="grid gap-6 p-5 md:grid-cols-[auto_1fr]">
              <ScoreRing score={m.performanceScore === null ? null : Math.round(m.performanceScore * 100)} label="Performance" size={116} />
              <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
                {METRICS.filter((x) => m.metrics[x.key] !== undefined).map((x) => {
                  const v = m.metrics[x.key]!;
                  const tone = v <= x.good ? "text-good" : v <= x.poor ? "text-warn" : "text-bad";
                  return (
                    <div key={x.key} className="flex items-baseline justify-between gap-3 border-b border-line/70 pb-2">
                      <span className="text-[13px] text-muted">{x.label}</span>
                      <span className={cn("font-mono text-sm font-semibold", tone)}>{x.fmt(v)}</span>
                    </div>
                  );
                })}
              </div>
            </div>
            {m.field && (
              <div className="border-t border-line px-5 py-3 text-[12px] text-muted">
                Field data ({m.field.source}): {m.field.category ?? "—"} · LCP {m.field.lcp ?? "—"} ms · INP {m.field.inp ?? "—"} ms · CLS {m.field.cls ?? "—"}
              </div>
            )}
            {m.opportunities.length > 0 && (
              <div className="border-t border-line">
                <div className="px-5 pt-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">Opportunities</div>
                <ul className="divide-y divide-line">
                  {m.opportunities.slice(0, 8).map((o) => (
                    <li key={o.id} className="flex items-center gap-3 px-5 py-2 text-[13px]">
                      <span className="min-w-0 flex-1 text-fg">{o.title}</span>
                      {o.savingsMs ? <span className="font-mono text-[12px] text-warn">~{Math.round(o.savingsMs)} ms</span> : null}
                      {o.savingsBytes ? <span className="font-mono text-[12px] text-muted">{Math.round(o.savingsBytes / 1024)} KB</span> : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </Card>
        ))
      )}
      <IssuesPanel audit={audit} categories={["performance"]} title="Performance checks" />
    </div>
  );
}

function QuickResult({ r }: { r: QuickSpeedResult }) {
  const total = r.htmlBytes + r.totals.script + r.totals.stylesheet + r.totals.font + r.totals.image;
  const tone = (v: number, good: number, poor: number) => (v <= good ? "text-good" : v <= poor ? "text-warn" : "text-bad");
  return (
    <Card>
      <CardHeader
        title={
          <span className="flex flex-wrap items-center gap-2">
            Quick speed check <Badge>network</Badge> <span className="font-mono text-[12px] font-normal text-muted">{pathOnly(r.url)}</span>
          </span>
        }
        description={`Measured ${new Date(r.fetchedAt).toLocaleString()} via ${r.engine}. Real timings and byte counts from the server side — not a browser, so no LCP/CLS/INP.`}
      />
      <div className="grid grid-cols-2 gap-6 p-5 sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="Response time" value={<span className={tone(r.responseMs, 800, 1800)}>{r.responseMs} ms</span>} hint="full HTML download" />
        <Stat label="HTML size" value={<span className={tone(r.htmlBytes, 100_000, 300_000)}>{formatBytes(r.htmlBytes)}</span>} />
        <Stat label="Page weight" value={<span className={tone(total, 1_600_000, 4_000_000)}>{formatBytes(total)}</span>} hint={`${r.measuredResources} files weighed`} />
        <Stat label="Requests" value={r.requests} hint="HTML + scripts, CSS, fonts, images" />
        <Stat label="Render-blocking" value={<span className={r.renderBlocking.length > 3 ? "text-warn" : ""}>{r.renderBlocking.length}</span>} hint="in <head>" />
        <Stat label="Compression" value={r.compressed === null ? "n/a" : r.compressed ? <span className="text-good">on</span> : <span className="text-bad">off</span>} hint={r.cacheControl ? `cache: ${r.cacheControl.slice(0, 28)}` : "no cache-control"} />
      </div>
      <div className="grid gap-px border-t border-line bg-line md:grid-cols-2 [&>*]:min-w-0">
        <div className="bg-elev p-5">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">Weight by type</div>
          {(
            [
              ["HTML", r.htmlBytes],
              ["JavaScript", r.totals.script],
              ["CSS", r.totals.stylesheet],
              ["Fonts", r.totals.font],
              ["Images", r.totals.image],
            ] as const
          ).map(([label, v]) => (
            <div key={label} className="grid grid-cols-[90px_1fr_70px] items-center gap-3 py-1 text-[13px]">
              <span className="text-muted">{label}</span>
              <div className="h-1.5 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-accent" style={{ width: `${total ? Math.max(1, (v / total) * 100) : 0}%` }} />
              </div>
              <span className="text-right font-mono text-[12px] text-fg">{formatBytes(v)}</span>
            </div>
          ))}
        </div>
        <div className="bg-elev p-5">
          <div className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-subtle">Largest files</div>
          <ul className="space-y-1.5">
            {r.largest.map((f) => (
              <li key={f.url} className="flex items-center gap-2 text-[12px]">
                <Badge className="w-14 justify-center">{f.type === "stylesheet" ? "css" : f.type === "script" ? "js" : f.type}</Badge>
                <a href={f.url} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-muted hover:text-fg" title={f.url}>
                  {f.url}
                </a>
                <span className="font-mono text-fg">{formatBytes(f.bytes)}</span>
              </li>
            ))}
            {r.largest.length === 0 && <li className="text-[12px] text-subtle">No resources could be weighed.</li>}
          </ul>
        </div>
      </div>
    </Card>
  );
}
