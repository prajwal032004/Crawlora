import type { Category, CategoryScore, Finding, Measurements, Severity } from "./types.js";
import { CATEGORY_LABELS } from "./types.js";

/** Penalty points per finding *rule* (not per instance) by severity. */
export const SEVERITY_WEIGHT: Record<Severity, number> = { critical: 25, high: 12, medium: 5, low: 2, info: 0 };

/**
 * Deterministic scoring:
 *  - For each rule in a category, penalty = weight(severity) × (0.4 + 0.6 × share of pages affected).
 *    Site-scope rules count as affecting the whole site.
 *  - Category score = max(0, 100 − Σ penalties), rounded.
 *  - Measured categories (performance, accessibility) blend in the tool's own score when available.
 *  - Overall = weighted mean of available category scores.
 */
export function scoreAudit(findings: Finding[], htmlPageCount: number, measurements: Measurements, categories: Category[]): { scores: CategoryScore[]; overall: number } {
  const pages = Math.max(1, htmlPageCount);
  const scores: CategoryScore[] = categories.map((category) => {
    const fs = findings.filter((f) => f.category === category);
    const bySeverity: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0, info: 0 };
    fs.forEach((f) => bySeverity[f.severity]++);
    const byRule = new Map<string, Finding[]>();
    fs.forEach((f) => byRule.set(f.ruleId, [...(byRule.get(f.ruleId) ?? []), f]));
    let penalty = 0;
    for (const [, list] of byRule) {
      const worst = list.reduce<Severity>((w, f) => (SEVERITY_WEIGHT[f.severity] > SEVERITY_WEIGHT[w] ? f.severity : w), "info");
      const site = list.some((f) => f.scope === "site");
      const share = site ? 1 : Math.min(1, new Set(list.map((f) => f.url)).size / pages);
      penalty += SEVERITY_WEIGHT[worst] * (0.4 + 0.6 * share);
    }
    let score: number | null = Math.max(0, Math.round(100 - penalty));
    let note: string | undefined;
    if (category === "performance") {
      const perf = measurements.performance.filter((m) => m.performanceScore !== null);
      if (perf.length) {
        const measured = (perf.reduce((s, m) => s + (m.performanceScore ?? 0), 0) / perf.length) * 100;
        score = Math.round(measured * 0.7 + score * 0.3);
        note = `Blends ${perf[0]!.source === "lighthouse" ? "Lighthouse" : "PageSpeed Insights"} lab score (70%) with static checks (30%).`;
      } else {
        note = "Static checks only. Run Lighthouse (companion/CLI) or PageSpeed Insights for measured Core Web Vitals.";
      }
    }
    if (category === "accessibility" && !measurements.accessibility.length) {
      note = "Static markup checks only. Run axe-core for a full WCAG scan.";
    }
    return { category, score, findings: fs.length, bySeverity, note };
  });
  const WEIGHTS: Partial<Record<Category, number>> = { indexability: 1.5, crawlability: 1.3, metadata: 1.3, content: 1.1, performance: 1.2 };
  let num = 0;
  let den = 0;
  for (const s of scores) {
    if (s.score === null) continue;
    const w = WEIGHTS[s.category] ?? 1;
    num += s.score * w;
    den += w;
  }
  return { scores, overall: den ? Math.round(num / den) : 0 };
}

export function scoreLabel(score: number | null): "good" | "needs-work" | "poor" | "n/a" {
  if (score === null) return "n/a";
  if (score >= 90) return "good";
  if (score >= 50) return "needs-work";
  return "poor";
}

export { CATEGORY_LABELS };
