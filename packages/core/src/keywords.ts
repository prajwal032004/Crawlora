import type { CrawledPage, KeywordReport, KeywordTerm, PageData, PageKeywords, SearchIntent } from "./types.js";
import { contentTokens, frequency, phraseCandidates, tokenize } from "./text.js";
import { safeUrl } from "./url.js";

type HtmlPage = CrawledPage & { data: PageData };

/**
 * Derive topics from on-page text only. No search volumes or rankings are estimated —
 * scores are relative TF-IDF weights within the crawled site.
 */
export function analyzeKeywords(pages: HtmlPage[]): KeywordReport {
  const N = pages.length || 1;
  const brand = brandTerms(pages);
  const pageTerms = pages.map((p) => weightedTerms(p.data));

  const df = new Map<string, number>();
  for (const terms of pageTerms) for (const t of terms.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const idf = (t: string) => (N === 1 ? 1 : Math.log(1 + N / (df.get(t) ?? 1)));

  const pageReports: PageKeywords[] = pages.map((p, i) => {
    const terms = pageTerms[i]!;
    const scored = [...terms.entries()]
      .map(([t, tf]) => ({ t, s: tf * idf(t) * (t.includes(" ") ? 1.6 : 1) }))
      .sort((a, b) => b.s - a.s);
    const primary = choosePrimary(p.data, terms, brand);
    const secondary = scored
      .map((x) => x.t)
      .filter((t) => !brand.has(t) && t !== primary && !(primary && (primary.includes(t) || t.includes(primary))))
      .slice(0, 8);
    return {
      url: p.finalUrl,
      primary,
      secondary,
      placement: primary ? placement(p.data, p.finalUrl, primary) : null,
      intent: classifyIntent(p.data, p.finalUrl),
    };
  });

  // Site-level aggregates
  const siteUni = new Map<string, { count: number; pages: number }>();
  const sitePhr = new Map<string, { count: number; pages: number }>();
  for (const p of pages) {
    const uni = frequency(contentTokens(`${p.data.title ?? ""} ${p.data.text}`));
    for (const [t, c] of uni) {
      const e = siteUni.get(t) ?? { count: 0, pages: 0 };
      e.count += c;
      e.pages++;
      siteUni.set(t, e);
    }
    const phr = frequency([...phraseCandidates(p.data.text, 2), ...phraseCandidates(p.data.text, 3)]);
    for (const [t, c] of phr) {
      if (c < 2) continue;
      const e = sitePhr.get(t) ?? { count: 0, pages: 0 };
      e.count += c;
      e.pages++;
      sitePhr.set(t, e);
    }
  }
  const toTerms = (m: Map<string, { count: number; pages: number }>, limit: number): KeywordTerm[] =>
    [...m.entries()]
      .map(([term, v]) => ({ term, count: v.count, pages: v.pages, score: Math.round(v.count * (1 + Math.log(v.pages)) * 10) / 10 }))
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);

  // Cannibalization: multiple indexable pages targeting the same primary phrase.
  const byPrimary = new Map<string, string[]>();
  pageReports.forEach((r) => {
    if (!r.primary) return;
    const key = r.primary;
    byPrimary.set(key, [...(byPrimary.get(key) ?? []), r.url]);
  });
  const cannibalization = [...byPrimary.entries()].filter(([, urls]) => urls.length > 1).map(([term, urls]) => ({ term, urls }));

  for (const b of brand) siteUni.delete(b);
  return { siteTerms: toTerms(siteUni, 60), phrases: toTerms(sitePhr, 40), pages: pageReports, cannibalization, brandTerms: [...brand] };
}

/**
 * Brand tokens: the hostname label plus tokens present in most titles. Brand names are
 * expected on every page, so they must not count as a topic (or as cannibalization/stuffing).
 */
export function brandTerms(pages: HtmlPage[]): Set<string> {
  const set = new Set<string>();
  const host = pages[0] ? (safeUrl(pages[0].finalUrl)?.hostname ?? "") : "";
  const label = host.replace(/^www\./, "").split(".")[0];
  if (label && label.length > 2) {
    set.add(label.toLowerCase());
    for (const part of label.toLowerCase().split("-")) if (part.length > 2) set.add(part);
  }
  if (pages.length >= 3) {
    const df = new Map<string, number>();
    for (const p of pages) for (const t of new Set(contentTokens(p.data.title ?? ""))) df.set(t, (df.get(t) ?? 0) + 1);
    for (const [t, n] of df) if (n / pages.length >= 0.6) set.add(t);
  }
  return set;
}

function weightedTerms(d: PageData): Map<string, number> {
  const m = new Map<string, number>();
  const add = (text: string | null | undefined, w: number) => {
    if (!text) return;
    for (const t of contentTokens(text)) m.set(t, (m.get(t) ?? 0) + w);
    for (const n of [2, 3]) for (const p of phraseCandidates(text, n)) m.set(p, (m.get(p) ?? 0) + w);
  };
  add(d.title, 3);
  d.headings.filter((h) => h.level === 1).forEach((h) => add(h.text, 3));
  d.headings.filter((h) => h.level === 2).forEach((h) => add(h.text, 1.5));
  add(d.metaDescription, 1.5);
  add(d.text, 1);
  // drop terms that appear only once overall — noise
  for (const [k, v] of m) if (v < 2) m.delete(k);
  return m;
}

function choosePrimary(d: PageData, terms: Map<string, number>, brand: Set<string>): string | null {
  const h1 = d.headings.find((h) => h.level === 1)?.text ?? "";
  const anchorText = `${d.title ?? ""} ${h1}`;
  const candidates = new Set<string>();
  for (const n of [1, 2, 3]) for (const p of n === 1 ? contentTokens(anchorText) : phraseCandidates(anchorText, n)) candidates.add(p);
  const bodyTokens = tokenize(d.text).join(" ");
  let best: { t: string; s: number } | null = null;
  for (const c of candidates) {
    if (brand.has(c) || c.split(" ").every((w) => brand.has(w))) continue;
    const occurrences = countOccurrences(bodyTokens, c);
    const inTitle = (d.title ?? "").toLowerCase().includes(c) ? 1 : 0;
    const inH1 = h1.toLowerCase().includes(c) ? 1 : 0;
    const words = c.split(" ").length;
    const s = (occurrences + (terms.get(c) ?? 0) * 0.3) * (1 + 0.5 * (words - 1)) * (1 + inTitle + inH1);
    if (occurrences === 0 && words > 1) continue;
    if (!best || s > best.s) best = { t: c, s };
  }
  if (best && best.s > 0) return best.t;
  const top = [...terms.entries()].filter(([t]) => !brand.has(t)).sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  const re = new RegExp(`\\b${needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "g");
  return haystack.match(re)?.length ?? 0;
}

function placement(d: PageData, url: string, kw: string) {
  const has = (s: string | null | undefined) => !!s && tokenize(s).join(" ").includes(kw);
  const slug = (safeUrl(url)?.pathname ?? "").toLowerCase().replace(/[-_/]+/g, " ");
  return {
    title: has(d.title),
    h1: d.headings.filter((h) => h.level === 1).some((h) => has(h.text)),
    description: has(d.metaDescription),
    url: kw.split(" ").every((w) => slug.includes(w)),
    intro: has(d.intro.split(" ").slice(0, 100).join(" ")),
  };
}

export function classifyIntent(d: PageData, url: string): SearchIntent {
  const path = (safeUrl(url)?.pathname ?? "/").toLowerCase();
  // Only the strongest signals (title, H1, path) — body headings are too noisy.
  const hay = `${d.title ?? ""} ${d.headings.filter((h) => h.level === 1).map((h) => h.text).join(" ")} ${path}`.toLowerCase();
  const types = d.jsonLd.flatMap((b) => b.types).map((t) => t.toLowerCase());
  if (types.includes("product") || /\b(buy|price|pricing|checkout|cart|order|shop|subscribe|plans?|deal|discount|coupon)\b|\/(shop|cart|checkout|pricing|product)/.test(hay)) return "transactional";
  if (/\b(best|top \d+|vs\.?|versus|review|reviews|compare|comparison|alternatives?)\b/.test(hay)) return "commercial";
  if (path === "/" || /\/(about|contact|login|signin|account|careers|team)\b/.test(path)) return "navigational";
  if (types.some((t) => ["article", "blogposting", "newsarticle", "howto", "faqpage"].includes(t)) || /\b(how|what|why|guide|tutorial|learn|tips|examples?|definition)\b|\/(blog|docs|guide|learn|help|articles?)\//.test(hay)) return "informational";
  return "unknown";
}
