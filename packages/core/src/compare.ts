import type { AuditResult, Category, Finding } from "./types.js";

export interface AuditDiff {
  baseline: { id: string; createdAt: string; overall: number };
  current: { id: string; createdAt: string; overall: number };
  overallDelta: number;
  categoryDeltas: { category: Category; before: number | null; after: number | null; delta: number | null }[];
  fixed: Finding[];
  introduced: Finding[];
  persisting: Finding[];
}

/** Stable identity for a finding across runs (ignores evidence values that change between crawls). */
export function findingKey(f: Finding): string {
  return `${f.ruleId}|${f.url}`;
}

/** Diff two audits of the same site to verify improvements (or catch regressions). */
export function diffAudits(baseline: AuditResult, current: AuditResult): AuditDiff {
  const before = new Map(baseline.findings.map((f) => [findingKey(f), f]));
  const after = new Map(current.findings.map((f) => [findingKey(f), f]));
  const fixed = [...before.entries()].filter(([k]) => !after.has(k)).map(([, f]) => f);
  const introduced = [...after.entries()].filter(([k]) => !before.has(k)).map(([, f]) => f);
  const persisting = [...after.entries()].filter(([k]) => before.has(k)).map(([, f]) => f);
  const cats = new Set<Category>([...baseline.scores.map((s) => s.category), ...current.scores.map((s) => s.category)]);
  return {
    baseline: { id: baseline.id, createdAt: baseline.createdAt, overall: baseline.overall },
    current: { id: current.id, createdAt: current.createdAt, overall: current.overall },
    overallDelta: current.overall - baseline.overall,
    categoryDeltas: [...cats].map((category) => {
      const b = baseline.scores.find((s) => s.category === category)?.score ?? null;
      const a = current.scores.find((s) => s.category === category)?.score ?? null;
      return { category, before: b, after: a, delta: a !== null && b !== null ? a - b : null };
    }),
    fixed,
    introduced,
    persisting,
  };
}

export interface CompetitorRow {
  url: string;
  overall: number;
  scores: Partial<Record<Category, number | null>>;
  pages: number;
  avgWords: number;
  schemaTypes: string[];
  hasOg: number;
  avgTitleLength: number;
  topTerms: string[];
  avgResponseMs: number;
}

export interface CompetitorComparison {
  rows: CompetitorRow[];
  /** Terms prominent on competitor sites but absent from the primary site's crawled text. */
  contentGaps: { term: string; competitors: string[] }[];
  /** Schema types competitors use that the primary site doesn't. */
  schemaGaps: { type: string; competitors: string[] }[];
}

export function compareCompetitors(primary: AuditResult, competitors: AuditResult[]): CompetitorComparison {
  const row = (a: AuditResult): CompetitorRow => {
    const html = a.crawl.pages.filter((p) => p.data && p.status === 200);
    return {
      url: a.url,
      overall: a.overall,
      scores: Object.fromEntries(a.scores.map((s) => [s.category, s.score])),
      pages: html.length,
      avgWords: a.stats.avgWordCount,
      schemaTypes: [...new Set(html.flatMap((p) => p.data!.jsonLd.flatMap((b) => b.types)))],
      hasOg: html.length ? Math.round((html.filter((p) => p.data!.og["og:title"] && p.data!.og["og:image"]).length / html.length) * 100) : 0,
      avgTitleLength: html.length ? Math.round(html.reduce((s, p) => s + (p.data!.title?.length ?? 0), 0) / html.length) : 0,
      topTerms: a.keywords.phrases.slice(0, 15).map((t) => t.term),
      avgResponseMs: a.stats.avgResponseMs,
    };
  };
  const primaryText = primary.crawl.pages
    .map((p) => `${p.data?.title ?? ""} ${p.data?.text ?? ""}`)
    .join(" ")
    .toLowerCase();
  const gapMap = new Map<string, Set<string>>();
  for (const c of competitors) {
    for (const t of [...c.keywords.phrases.slice(0, 30), ...c.keywords.siteTerms.slice(0, 30)]) {
      if (t.pages < 1 || primaryText.includes(t.term)) continue;
      if (!gapMap.has(t.term)) gapMap.set(t.term, new Set());
      gapMap.get(t.term)!.add(c.url);
    }
  }
  const primaryTypes = new Set(primary.crawl.pages.flatMap((p) => p.data?.jsonLd.flatMap((b) => b.types) ?? []));
  const schemaMap = new Map<string, Set<string>>();
  for (const c of competitors) {
    for (const t of new Set(c.crawl.pages.flatMap((p) => p.data?.jsonLd.flatMap((b) => b.types) ?? []))) {
      if (primaryTypes.has(t)) continue;
      if (!schemaMap.has(t)) schemaMap.set(t, new Set());
      schemaMap.get(t)!.add(c.url);
    }
  }
  return {
    rows: [row(primary), ...competitors.map(row)],
    contentGaps: [...gapMap.entries()]
      .map(([term, s]) => ({ term, competitors: [...s] }))
      .sort((a, b) => b.competitors.length - a.competitors.length || (b.term.includes(" ") ? 1 : 0) - (a.term.includes(" ") ? 1 : 0))
      .slice(0, 40),
    schemaGaps: [...schemaMap.entries()].map(([type, s]) => ({ type, competitors: [...s] })),
  };
}
