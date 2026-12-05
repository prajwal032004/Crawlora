"use client";
import { useState } from "react";
import { Gauge, Play, Server } from "lucide-react";
import type { AuditResult, PerformanceMeasurement } from "@sitelens/core";
import { companionLighthouse, runPageSpeed } from "@/lib/measure";
import { useSettings } from "@/lib/store";
import { useAddMeasurements } from "@/lib/use-audit-update";
import { Badge, Button, Card, CardHeader, EmptyState, ScoreRing } from "@/components/ui/primitives";
import { cn, pathOnly } from "@/lib/utils";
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
  const [error, setError] = useState<string | null>(null);

  const run = async (kind: "psi-mobile" | "psi-desktop" | "lh-mobile") => {
    setBusy(kind);
    setError(null);
    try {
      const m = kind === "lh-mobile" ? await companionLighthouse(settings.companionUrl, url, "mobile") : await runPageSpeed(url, kind === "psi-mobile" ? "mobile" : "desktop", settings.psiKey);
      await add((prev) => ({ performance: [...prev.performance.filter((x) => !(x.url === m.url && x.strategy === m.strategy && x.source === m.source)), m] }));
    } catch (e) {
      setError((e as Error).message);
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
          description="Real measurements only. PageSpeed Insights (Google, free, no key needed at low volume) or Lighthouse on your machine via the companion."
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
          <span className="text-[12px] text-muted">PageSpeed requests send the URL to Google. Lighthouse via companion stays local.</span>
        </div>
        {error && <p className="border-t border-line px-5 py-3 text-[13px] text-bad">{error}</p>}
      </Card>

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
