import { CATEGORY_LABELS, type AuditResult, type Finding } from "@sitelens/core";
import { site } from "@/site.config";

export interface KnowledgeChunk {
  id: string;
  text: string;
  kind: "summary" | "finding-group" | "page" | "keywords";
}

/** Turn an audit into retrievable text chunks. Everything here is factual audit output. */
export function buildChunks(audit: AuditResult): KnowledgeChunk[] {
  const chunks: KnowledgeChunk[] = [];
  chunks.push({
    id: "summary",
    kind: "summary",
    text: `Audit of ${audit.url} (${new Date(audit.createdAt).toUTCString()}). Overall score ${audit.overall}/100. ${audit.stats.pagesCrawled} URLs crawled, ${audit.stats.htmlPages} HTML pages, ${audit.stats.indexablePages} indexable, ${audit.stats.brokenLinks} broken links, ${audit.stats.redirects} redirects, average ${audit.stats.avgWordCount} words per page. Category scores: ${audit.scores.map((s) => `${CATEGORY_LABELS[s.category]} ${s.score ?? "not measured"}`).join("; ")}. Findings by severity: ${(["critical", "high", "medium", "low", "info"] as const).map((s) => `${s} ${audit.findings.filter((f) => f.severity === s).length}`).join(", ")}.`,
  });
  const groups = new Map<string, Finding[]>();
  audit.findings.forEach((f) => groups.set(f.ruleId + f.title, [...(groups.get(f.ruleId + f.title) ?? []), f]));
  for (const [key, list] of groups) {
    const f = list[0]!;
    chunks.push({
      id: `g:${key}`,
      kind: "finding-group",
      text: `[${f.severity.toUpperCase()}] ${f.title} (rule ${f.ruleId}, ${CATEGORY_LABELS[f.category]}) on ${list.length} URL(s). Why: ${f.explanation} Fix: ${f.fix} Verify: ${f.verify} Examples: ${list
        .slice(0, 4)
        .map((x) => `${x.url} — ${x.evidence.map((e) => `${e.label}: ${e.value.split("\n")[0]}`).join("; ")}`)
        .join(" | ")}`,
    });
  }
  for (const p of audit.crawl.pages.slice(0, 150)) {
    if (!p.data) continue;
    const kw = audit.keywords.pages.find((k) => k.url === p.finalUrl);
    chunks.push({
      id: `p:${p.url}`,
      kind: "page",
      text: `Page ${p.finalUrl}: status ${p.status}, depth ${p.depth}, ${p.inlinks} inlinks. Title "${p.data.title ?? "(none)"}" (${p.data.title?.length ?? 0} chars). Meta description "${p.data.metaDescription ?? "(none)"}". H1: ${p.data.headings.filter((h) => h.level === 1).map((h) => `"${h.text}"`).join(", ") || "(none)"}. ${p.data.wordCount} words. Main topic: ${kw?.primary ?? "unknown"}; intent: ${kw?.intent ?? "unknown"}. Schema: ${p.data.jsonLd.flatMap((b) => b.types).join(", ") || "none"}. Intro: ${p.data.intro.slice(0, 300)}`,
    });
  }
  chunks.push({
    id: "keywords",
    kind: "keywords",
    text: `Site-wide topics (from on-page text only; no search volumes): ${audit.keywords.phrases.slice(0, 20).map((t) => t.term).join(", ")}. Top terms: ${audit.keywords.siteTerms.slice(0, 25).map((t) => t.term).join(", ")}. Possible cannibalization: ${audit.keywords.cannibalization.map((c) => `"${c.term}" on ${c.urls.length} pages`).join("; ") || "none"}.`,
  });
  return chunks;
}

const tokenize = (s: string) => s.toLowerCase().match(/[a-z0-9]{2,}/g) ?? [];

/** BM25-ish lexical retrieval — instant fallback when embeddings aren't loaded. */
export function lexicalSearch(chunks: KnowledgeChunk[], query: string, k = 8): KnowledgeChunk[] {
  const q = new Set(tokenize(query));
  const N = chunks.length;
  const df = new Map<string, number>();
  const docs = chunks.map((c) => tokenize(c.text));
  docs.forEach((d) => new Set(d).forEach((t) => df.set(t, (df.get(t) ?? 0) + 1)));
  const avg = docs.reduce((s, d) => s + d.length, 0) / Math.max(1, N);
  const scored = docs.map((d, i) => {
    let s = 0;
    const tf = new Map<string, number>();
    d.forEach((t) => tf.set(t, (tf.get(t) ?? 0) + 1));
    for (const t of q) {
      const f = tf.get(t);
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.length / avg))));
    }
    if (chunks[i]!.kind === "summary") s += 0.5;
    return { c: chunks[i]!, s };
  });
  return scored
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.c);
}

export const SYSTEM_PROMPT = `You are ${site.name} Copilot, an expert technical SEO assistant embedded in an audit tool.
Rules:
- Ground every statement in the AUDIT CONTEXT provided. Cite URLs and rule IDs from it.
- The deterministic audit engine computed all scores and findings. Never invent new measurements, rankings, search volumes, traffic or backlink numbers. If the context lacks the data, say so and suggest how to measure it (e.g. Search Console, Lighthouse).
- Be concise and practical. Prefer ordered steps, concrete code (HTML, JSON-LD, Next.js) and copy-ready metadata.
- When writing titles keep them 30–60 characters; meta descriptions 120–160 characters.`;

export function buildPrompt(audit: AuditResult, retrieved: KnowledgeChunk[], question: string): string {
  const ctx = [buildChunks(audit)[0]!, ...retrieved.filter((r) => r.id !== "summary")].map((c) => `- ${c.text}`).join("\n");
  return `AUDIT CONTEXT:\n${ctx.slice(0, 9000)}\n\nQUESTION: ${question}`;
}
