import type { PerformanceMeasurement } from "./types.js";

/* Parsers that turn Lighthouse / PageSpeed Insights JSON into PerformanceMeasurement. */

interface LhAudit {
  id?: string;
  title?: string;
  description?: string;
  numericValue?: number;
  score?: number | null;
  details?: { type?: string; overallSavingsMs?: number; overallSavingsBytes?: number };
  metricSavings?: { LCP?: number; FCP?: number; TBT?: number; CLS?: number; INP?: number };
}
interface LhResult {
  finalDisplayedUrl?: string;
  finalUrl?: string;
  requestedUrl?: string;
  fetchTime?: string;
  configSettings?: { formFactor?: string };
  categories?: { performance?: { score: number | null } };
  audits?: Record<string, LhAudit>;
}

export function parseLighthouse(lhr: LhResult, source: PerformanceMeasurement["source"] = "lighthouse", strategy?: "mobile" | "desktop"): PerformanceMeasurement {
  const a = lhr.audits ?? {};
  const num = (id: string) => (typeof a[id]?.numericValue === "number" ? a[id]!.numericValue : undefined);
  const opportunities = Object.values(a)
    .filter((x) => x.details?.type === "opportunity" && (x.score ?? 1) < 0.9 && ((x.details.overallSavingsMs ?? 0) > 50 || (x.details.overallSavingsBytes ?? 0) > 10_000))
    .map((x) => ({ id: x.id ?? "", title: x.title ?? "", savingsMs: x.details?.overallSavingsMs, savingsBytes: x.details?.overallSavingsBytes, description: x.description }))
    .sort((p, q) => (q.savingsMs ?? 0) - (p.savingsMs ?? 0));
  return {
    url: lhr.finalDisplayedUrl ?? lhr.finalUrl ?? lhr.requestedUrl ?? "",
    source,
    strategy: strategy ?? (lhr.configSettings?.formFactor === "desktop" ? "desktop" : "mobile"),
    fetchedAt: lhr.fetchTime ?? new Date().toISOString(),
    performanceScore: lhr.categories?.performance?.score ?? null,
    metrics: {
      lcp: num("largest-contentful-paint"),
      fcp: num("first-contentful-paint"),
      cls: num("cumulative-layout-shift"),
      tbt: num("total-blocking-time"),
      si: num("speed-index"),
      ttfb: num("server-response-time"),
    },
    opportunities,
  };
}

interface PsiResponse {
  lighthouseResult?: LhResult;
  loadingExperience?: {
    overall_category?: string;
    metrics?: Record<string, { percentile?: number; category?: string }>;
  };
  error?: { message?: string };
}

/** Parse a PageSpeed Insights v5 response (lab Lighthouse + CrUX field data). */
export function parsePageSpeed(psi: PsiResponse, strategy: "mobile" | "desktop"): PerformanceMeasurement {
  if (!psi.lighthouseResult) throw new Error(psi.error?.message ?? "PageSpeed Insights returned no Lighthouse result");
  const m = parseLighthouse(psi.lighthouseResult, "pagespeed-insights", strategy);
  const f = psi.loadingExperience?.metrics;
  if (f && Object.keys(f).length) {
    m.field = {
      lcp: f.LARGEST_CONTENTFUL_PAINT_MS?.percentile,
      inp: f.INTERACTION_TO_NEXT_PAINT?.percentile,
      cls: f.CUMULATIVE_LAYOUT_SHIFT_SCORE?.percentile !== undefined ? f.CUMULATIVE_LAYOUT_SHIFT_SCORE.percentile / 100 : undefined,
      category: psi.loadingExperience?.overall_category,
      source: "Chrome UX Report (p75, 28 days)",
    };
    if (m.field.inp !== undefined) m.metrics.inp = m.field.inp;
  }
  return m;
}

export function pageSpeedUrl(url: string, strategy: "mobile" | "desktop", apiKey?: string): string {
  const u = new URL("https://www.googleapis.com/pagespeedonline/v5/runPagespeed");
  u.searchParams.set("url", url);
  u.searchParams.set("strategy", strategy);
  u.searchParams.append("category", "performance");
  if (apiKey) u.searchParams.set("key", apiKey);
  return u.toString();
}
