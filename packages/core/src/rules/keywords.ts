import type { Rule } from "../types.js";
import { tokenize } from "../text.js";
import { ev, pageRule, siteRule } from "./helpers.js";

export const keywordRules: Rule[] = [
  pageRule({
    id: "keywords/placement",
    category: "keywords",
    severity: "low",
    title: "Main topic missing from key positions",
    description: "The page's dominant topic (derived from its own title, H1 and body) should appear in the title, H1, meta description and opening paragraph.",
    fix: "Work the main topic naturally into the missing positions. Don't force exact repetitions.",
    verify: "Re-run the audit — placement checks should pass for title, H1 and intro.",
    source: "heuristic",
    check: ({ page, site }) => {
      const kw = site.keywords.pages.find((k) => k.url === page.finalUrl);
      if (!kw?.primary || !kw.placement || page.data.wordCount < 150) return null;
      const missing = Object.entries(kw.placement)
        .filter(([k, v]) => !v && k !== "url")
        .map(([k]) => k);
      return missing.length >= 2 ? { evidence: [ev("Detected main topic", kw.primary), ev("Missing from", missing.join(", "))] } : null;
    },
  }),
  siteRule({
    id: "keywords/cannibalization",
    category: "keywords",
    severity: "medium",
    title: "Possible keyword cannibalization",
    description: "Several pages appear to target the same main topic, so they may compete for the same queries.",
    fix: "Differentiate each page's focus, consolidate overlapping pages, or make one the clear primary page and link to it from the others.",
    verify: "Each topic maps to one primary URL; verify in Search Console's Performance report which URL ranks per query.",
    source: "heuristic",
    check: ({ keywords }) => keywords.cannibalization.flatMap((c) => c.urls.map((u) => ({ url: u, evidence: [ev("Shared main topic", c.term), ev("Competing pages", c.urls.filter((x) => x !== u).join("\n"))] }))),
  }),
  pageRule({
    id: "keywords/stuffing",
    category: "keywords",
    severity: "medium",
    title: "Possible keyword stuffing",
    description: "A single term makes up an unusually large share of the text, which reads unnaturally and can violate spam policies.",
    fix: "Rewrite with natural language, synonyms and related concepts.",
    verify: "No single content word exceeds ~3% of the text.",
    source: "heuristic",
    check: ({ page, site }) => {
      const kw = site.keywords.pages.find((k) => k.url === page.finalUrl)?.primary;
      if (!kw || kw.includes(" ") || page.data.wordCount < 200 || site.keywords.brandTerms.includes(kw)) return null;
      const toks = tokenize(page.data.text);
      const count = toks.filter((t) => t === kw).length;
      const density = count / toks.length;
      return density > 0.05 && count > 15 ? { evidence: [ev("Term", kw), ev("Occurrences", count), ev("Density", `${(density * 100).toFixed(1)}%`)] } : null;
    },
  }),
];
