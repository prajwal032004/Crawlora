import type { Rule, RuleHit } from "../types.js";
import { jaccard, looksEnglish, readability, shingles } from "../text.js";
import { ev, isNoindex, pageRule, siteRule } from "./helpers.js";

export const contentRules: Rule[] = [
  pageRule({
    id: "content/thin",
    category: "content",
    severity: "medium",
    title: "Thin content",
    description: "Pages with very little unique text rarely satisfy search intent and may be treated as low-value.",
    fix: "Expand the page with genuinely useful information (answers, examples, specs, FAQs) or consolidate it into a stronger page.",
    verify: "Main content has enough depth for the topic (typically 300+ words for informational pages).",
    docs: "https://developers.google.com/search/docs/fundamentals/creating-helpful-content",
    check: ({ page }) => {
      if (page.data.likelyClientRendered || isNoindex(page.data.metaRobots)) return null;
      const w = page.data.wordCount;
      if (w >= 300) return null;
      return { severity: w < 100 ? "medium" : "low", evidence: [ev("Words in main content", w)] };
    },
  }),
  siteRule({
    id: "content/duplicate",
    category: "content",
    severity: "high",
    title: "Duplicate or near-duplicate content",
    description: "Pages with substantially identical text compete with each other; search engines pick one and filter the rest.",
    fix: "Merge the pages and 301-redirect, differentiate their content, or canonicalise the duplicates to the primary version.",
    verify: "Re-run SiteLens; similarity between the pages should fall below 70%.",
    check: ({ htmlPages }) => {
      const candidates = htmlPages.filter((p) => p.data.wordCount >= 80 && !isNoindex(p.data.metaRobots) && (!p.data.canonical || p.data.canonical === p.finalUrl)).slice(0, 300);
      const sh = candidates.map((p) => shingles(p.data.text));
      const hits: RuleHit[] = [];
      for (let i = 0; i < candidates.length; i++) {
        for (let j = i + 1; j < candidates.length; j++) {
          const sim = jaccard(sh[i]!, sh[j]!);
          if (sim >= 0.7) {
            hits.push({
              url: candidates[j]!.finalUrl,
              severity: sim >= 0.9 ? "high" : "medium",
              title: sim >= 0.9 ? "Duplicate content" : "Near-duplicate content",
              evidence: [ev("Similar to", candidates[i]!.finalUrl), ev("Text similarity", `${Math.round(sim * 100)}%`)],
            });
          }
        }
      }
      return hits.slice(0, 100);
    },
  }),
  pageRule({
    id: "content/readability",
    category: "content",
    severity: "low",
    title: "Text is hard to read",
    description: "Dense, complex sentences increase bounce and reduce comprehension. (Flesch Reading Ease, English only.)",
    fix: "Shorten sentences, prefer common words, break up paragraphs and use lists and subheadings.",
    verify: "Flesch Reading Ease ≥ 50 for general audiences (≥ 30 for specialist content).",
    source: "heuristic",
    check: ({ page }) => {
      if (!looksEnglish(page.data.text)) return null;
      const r = readability(page.data.text);
      if (!r || r.fleschReadingEase >= 30) return null;
      return { evidence: [ev("Flesch Reading Ease", r.fleschReadingEase), ev("Grade level", r.fleschKincaidGrade), ev("Avg sentence length", `${r.avgSentenceLength} words`), ev("Sentences > 30 words", r.longSentences)] };
    },
  }),
  pageRule({
    id: "content/no-subheadings",
    category: "content",
    severity: "low",
    title: "Long content without subheadings",
    description: "Long pages without H2/H3 structure are hard to scan and harder for search engines and AI systems to segment into answers.",
    fix: "Break the content into sections with descriptive H2/H3 headings.",
    verify: "At least one subheading per ~300 words.",
    check: ({ page }) => {
      const subs = page.data.headings.filter((h) => h.level >= 2 && h.level <= 3).length;
      return page.data.wordCount > 600 && subs < 2 ? { evidence: [ev("Words", page.data.wordCount), ev("H2/H3 headings", subs)] } : null;
    },
  }),
  pageRule({
    id: "content/placeholder",
    category: "content",
    severity: "high",
    title: "Placeholder text detected",
    description: "Lorem ipsum or template placeholder text signals an unfinished page.",
    fix: "Replace placeholder copy with real content before publishing.",
    verify: "Search the page for 'lorem ipsum' — no matches.",
    check: ({ page }) => {
      const m = page.data.text.match(/lorem ipsum|dolor sit amet|consectetur adipiscing|\[(?:insert|your) [^\]]+\]|your (company|business) name here/i);
      return m ? { evidence: [ev("Found", m[0])] } : null;
    },
  }),
  pageRule({
    id: "content/low-text-ratio",
    category: "content",
    severity: "info",
    title: "Low text-to-HTML ratio",
    description: "Very little visible text relative to markup can indicate code bloat or thin content.",
    fix: "Reduce inline scripts/styles and markup bloat, or add meaningful content.",
    verify: "Text ratio above ~10%.",
    source: "heuristic",
    check: ({ page }) => (page.data.textRatio < 8 && page.data.htmlBytes > 50_000 ? { evidence: [ev("Text ratio", `${page.data.textRatio}%`), ev("HTML size", `${Math.round(page.data.htmlBytes / 1024)} KB`)] } : null),
  }),
];
