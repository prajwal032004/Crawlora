/** Language-light text analysis helpers (optimised for English, degrade gracefully elsewhere). */

export const STOPWORDS = new Set(
  (
    "a about above after again against all also am an and any are aren't as at be because been before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down during each few for from further get got had hadn't has hasn't have haven't having he he'd he'll he's her here here's hers herself him himself his how how's i i'd i'll i'm i've if in into is isn't it it's its itself just let's like make many may me might more most much must mustn't my myself new no nor not now of off on once one only or other ought our ours ourselves out over own per same shan't she she'd she'll she's should shouldn't so some such than that that's the their theirs them themselves then there there's these they they'd they'll they're they've this those through to too two under until up upon us use used using very via was wasn't we we'd we'll we're we've well were weren't what what's when when's where where's which while who who's whom why why's will with within without won't would wouldn't yet you you'd you'll you're you've your yours yourself yourselves " +
    "click here read more learn more home menu skip content main navigation search login sign log cookie cookies privacy policy terms copyright rights reserved contact"
  ).split(/\s+/),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).map((t) => t.replace(/[’']s$/, "").replace(/['’-]+$/, ""));
}

export function contentTokens(text: string): string[] {
  return tokenize(text).filter((t) => t.length > 2 && !STOPWORDS.has(t) && !/^\d+$/.test(t));
}

export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  const stripped = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "");
  const groups = stripped.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

export function splitSentences(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“])/)
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 3);
}

export interface Readability {
  fleschReadingEase: number;
  fleschKincaidGrade: number;
  avgSentenceLength: number;
  sentences: number;
  words: number;
  longSentences: number;
}

/** Flesch Reading Ease & Flesch–Kincaid grade. Only meaningful for English text. */
export function readability(text: string): Readability | null {
  const sentences = splitSentences(text);
  const words = tokenize(text).filter((w) => /[a-z]/i.test(w));
  if (sentences.length < 3 || words.length < 50) return null;
  const syllables = words.reduce((n, w) => n + countSyllables(w), 0);
  const wps = words.length / sentences.length;
  const spw = syllables / words.length;
  return {
    fleschReadingEase: round(206.835 - 1.015 * wps - 84.6 * spw, 1),
    fleschKincaidGrade: round(0.39 * wps + 11.8 * spw - 15.59, 1),
    avgSentenceLength: round(wps, 1),
    sentences: sentences.length,
    words: words.length,
    longSentences: sentences.filter((s) => s.split(/\s+/).length > 30).length,
  };
}

export function round(n: number, d = 0): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

/** Rough English detection based on stopword density. */
export function looksEnglish(text: string): boolean {
  const toks = tokenize(text).slice(0, 400);
  if (toks.length < 30) return false;
  const common = new Set(["the", "and", "to", "of", "a", "in", "is", "for", "that", "with", "on", "you", "it", "are", "this"]);
  const hits = toks.filter((t) => common.has(t)).length;
  return hits / toks.length > 0.08;
}

export function ngrams(tokens: string[], n: number): string[] {
  const out: string[] = [];
  for (let i = 0; i + n <= tokens.length; i++) out.push(tokens.slice(i, i + n).join(" "));
  return out;
}

/** Content n-grams that neither start nor end with a stopword. */
export function phraseCandidates(text: string, n: number): string[] {
  const toks = tokenize(text);
  const out: string[] = [];
  for (let i = 0; i + n <= toks.length; i++) {
    const slice = toks.slice(i, i + n);
    if (STOPWORDS.has(slice[0]!) || STOPWORDS.has(slice[n - 1]!)) continue;
    if (slice.some((t) => t.length < 2 || /^\d+$/.test(t))) continue;
    out.push(slice.join(" "));
  }
  return out;
}

export function frequency<T>(items: T[]): Map<T, number> {
  const m = new Map<T, number>();
  for (const it of items) m.set(it, (m.get(it) ?? 0) + 1);
  return m;
}

/** Word shingles for near-duplicate detection. */
export function shingles(text: string, size = 5): Set<string> {
  const toks = tokenize(text);
  const set = new Set<string>();
  for (let i = 0; i + size <= toks.length; i++) set.add(toks.slice(i, i + size).join(" "));
  return set;
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  const [small, large] = a.size < b.size ? [a, b] : [b, a];
  for (const x of small) if (large.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export function truncate(s: string, n: number): string {
  return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s;
}

export function collapseWs(s: string): string {
  return s.replace(/\s+/g, " ").trim();
}

/** Approximate rendered pixel width of a SERP title (Arial ~ 20px). Used only as guidance. */
export function approxTitlePixels(s: string): number {
  let px = 0;
  for (const ch of s) {
    if ("ijlI.,;:!|' ".includes(ch)) px += 5;
    else if ("mwMW@".includes(ch)) px += 15;
    else if (/[A-Z]/.test(ch)) px += 12;
    else px += 9.5;
  }
  return Math.round(px);
}
