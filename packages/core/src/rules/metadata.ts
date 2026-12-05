import type { Rule, RuleHit } from "../types.js";
import { approxTitlePixels, truncate } from "../text.js";
import { ev, isNoindex, listPreview, pageRule, siteRule } from "./helpers.js";

export const metadataRules: Rule[] = [
  pageRule({
    id: "meta/title-missing",
    category: "metadata",
    severity: "critical",
    title: "Missing <title>",
    description: "The title is the main headline in search results and browser tabs, and a strong relevance signal.",
    fix: "Add a unique, descriptive <title> of roughly 30–60 characters leading with the page's main topic.",
    verify: "View source: a single non-empty <title> in <head>.",
    docs: "https://developers.google.com/search/docs/appearance/title-link",
    check: ({ page }) => (!page.data.title ? { evidence: [ev("Title", page.data.titleCount ? "empty" : "not found")] } : null),
  }),
  pageRule({
    id: "meta/title-length",
    category: "metadata",
    severity: "low",
    title: "Title length outside the recommended range",
    description: "Titles longer than ~60 characters (~580px) are usually truncated in Google results; very short titles waste the most visible ranking element.",
    fix: "Aim for 30–60 characters with the primary keyword near the start and the brand at the end.",
    verify: "Title is 30–60 characters long.",
    check: ({ page }) => {
      const t = page.data.title;
      if (!t) return null;
      const px = approxTitlePixels(t);
      if (t.length > 60 || px > 580) return { title: "Title is likely truncated in search results", evidence: [ev("Title", t), ev("Length", `${t.length} chars (~${px}px)`)] };
      if (t.length < 30) return { title: "Title is very short", evidence: [ev("Title", t), ev("Length", `${t.length} chars`)] };
      return null;
    },
  }),
  pageRule({
    id: "meta/title-multiple",
    category: "metadata",
    severity: "medium",
    title: "Multiple <title> elements",
    description: "Browsers and search engines use only one title; duplicates are usually a template bug.",
    fix: "Remove the extra <title> tags so exactly one remains in <head>.",
    verify: "View source: exactly one <title>.",
    check: ({ page }) => (page.data.titleCount > 1 ? { evidence: [ev("Count", page.data.titleCount)] } : null),
  }),
  siteRule({
    id: "meta/title-duplicate",
    category: "metadata",
    severity: "medium",
    title: "Duplicate title across pages",
    description: "Identical titles make pages compete with each other and make it hard for users to pick the right result.",
    fix: "Write a unique title for each page that reflects its specific content.",
    verify: "Each indexable page has a distinct title.",
    check: ({ htmlPages }) => dupes(htmlPages.filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"])), (p) => p.data.title, "Title"),
  }),
  pageRule({
    id: "meta/description-missing",
    category: "metadata",
    severity: "medium",
    title: "Missing meta description",
    description: "Without a description, search engines pick a snippet themselves, which is often less compelling.",
    fix: "Add a unique meta description of ~120–160 characters summarising the page and inviting the click.",
    verify: "View source: <meta name=\"description\" content=\"…\"> with 70–160 characters.",
    docs: "https://developers.google.com/search/docs/appearance/snippet",
    check: ({ page }) => (!page.data.metaDescription ? { evidence: [ev("Meta description", page.data.metaDescriptionCount ? "empty" : "not found")] } : null),
  }),
  pageRule({
    id: "meta/description-length",
    category: "metadata",
    severity: "low",
    title: "Meta description length outside recommended range",
    description: "Descriptions over ~160 characters are truncated; under ~70 characters rarely sell the page.",
    fix: "Rewrite to 120–160 characters, including the primary topic and a clear benefit.",
    verify: "Description is 70–160 characters long.",
    check: ({ page }) => {
      const d = page.data.metaDescription;
      if (!d) return null;
      if (d.length > 160) return { title: "Meta description is too long", evidence: [ev("Description", d), ev("Length", `${d.length} chars`)] };
      if (d.length < 70) return { title: "Meta description is too short", evidence: [ev("Description", d), ev("Length", `${d.length} chars`)] };
      return null;
    },
  }),
  siteRule({
    id: "meta/description-duplicate",
    category: "metadata",
    severity: "low",
    title: "Duplicate meta description across pages",
    description: "Duplicate descriptions are often ignored by search engines and do not help users distinguish pages.",
    fix: "Write a unique description per page.",
    verify: "Each indexable page has a distinct meta description.",
    check: ({ htmlPages }) => dupes(htmlPages.filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"])), (p) => p.data.metaDescription, "Description"),
  }),
  pageRule({
    id: "meta/description-multiple",
    category: "metadata",
    severity: "low",
    title: "Multiple meta descriptions",
    description: "Only one meta description is used; multiples indicate conflicting templates or plugins.",
    fix: "Remove the extra meta description tags.",
    verify: "View source: exactly one meta description.",
    check: ({ page }) => (page.data.metaDescriptionCount > 1 ? { evidence: [ev("Count", page.data.metaDescriptionCount)] } : null),
  }),
  pageRule({
    id: "meta/h1-missing",
    category: "metadata",
    severity: "medium",
    title: "Missing H1 heading",
    description: "The H1 tells users and search engines what the page is about. Pages without one lack a clear primary topic.",
    fix: "Add one visible <h1> that describes the page's main topic.",
    verify: "Exactly one non-empty <h1> on the page.",
    check: ({ page }) => {
      const h1s = page.data.headings.filter((h) => h.level === 1 && h.text);
      return h1s.length === 0 ? { evidence: [ev("H1 count", 0)] } : null;
    },
  }),
  pageRule({
    id: "meta/h1-multiple",
    category: "metadata",
    severity: "low",
    title: "Multiple H1 headings",
    description: "Multiple H1s are valid HTML but usually dilute the page's primary topic and hint at template issues.",
    fix: "Keep a single H1 for the main topic and demote others to H2.",
    verify: "One H1 per page.",
    check: ({ page }) => {
      const h1s = page.data.headings.filter((h) => h.level === 1);
      return h1s.length > 1 ? { evidence: [ev("H1 count", h1s.length), ev("H1s", listPreview(h1s.map((h) => h.text || "(empty)")))] } : null;
    },
  }),
  pageRule({
    id: "meta/heading-hierarchy",
    category: "metadata",
    severity: "low",
    title: "Heading levels are skipped",
    description: "Jumping from H2 to H4 breaks the document outline that screen readers and crawlers rely on.",
    fix: "Use headings in order (H1 → H2 → H3) without skipping levels; style with CSS instead.",
    verify: "Each heading is at most one level deeper than the previous one.",
    check: ({ page }) => {
      const skips: string[] = [];
      let prev = 0;
      for (const h of page.data.headings) {
        if (prev && h.level > prev + 1) skips.push(`H${prev} → H${h.level}: "${truncate(h.text, 50)}"`);
        prev = h.level;
      }
      return skips.length ? { evidence: [ev("Skips", listPreview(skips))] } : null;
    },
  }),
  pageRule({
    id: "meta/empty-headings",
    category: "metadata",
    severity: "low",
    title: "Empty heading elements",
    description: "Empty headings create noise in the outline and are announced by screen readers.",
    fix: "Remove empty headings or add meaningful text.",
    verify: "No <h1>–<h6> without text.",
    check: ({ page }) => {
      const n = page.data.headings.filter((h) => !h.text).length;
      return n ? { evidence: [ev("Empty headings", n)] } : null;
    },
  }),
  pageRule({
    id: "meta/lang-missing",
    category: "metadata",
    severity: "medium",
    title: "Missing lang attribute on <html>",
    description: "The lang attribute helps search engines serve the right audience and lets screen readers use the correct pronunciation (WCAG 3.1.1).",
    fix: "Add a valid BCP 47 language code, e.g. <html lang=\"en\">.",
    verify: "View source: <html lang=\"…\"> is present and valid.",
    check: ({ page }) => (!page.data.lang ? { evidence: [ev("lang", "not set")], fixCode: { label: "Fix", language: "html", code: '<html lang="en">' } } : null),
  }),
  pageRule({
    id: "meta/viewport-missing",
    category: "metadata",
    severity: "high",
    title: "Missing viewport meta tag",
    description: "Without a viewport tag mobile browsers render a zoomed-out desktop layout. Google uses mobile-first indexing.",
    fix: "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">.",
    verify: "Page renders at device width on mobile.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/mobile/mobile-sites-mobile-first-indexing",
    check: ({ page }) => (!page.data.viewport ? { evidence: [ev("viewport", "not found")], fixCode: { label: "Add to <head>", language: "html", code: '<meta name="viewport" content="width=device-width, initial-scale=1" />' } } : null),
  }),
  pageRule({
    id: "meta/charset-missing",
    category: "metadata",
    severity: "low",
    title: "No character encoding declared in HTML",
    description: "Declaring UTF-8 prevents garbled characters when the HTTP header is missing.",
    fix: "Add <meta charset=\"utf-8\"> as the first element in <head>.",
    verify: "View source: <meta charset=\"utf-8\"> near the top of <head>.",
    check: ({ page }) => (!page.data.charset && !/charset=/i.test(page.contentType) ? { evidence: [ev("Content-Type", page.contentType)] } : null),
  }),
  pageRule({
    id: "meta/keywords-tag",
    category: "metadata",
    severity: "info",
    title: "Meta keywords tag present",
    description: "Google and Bing ignore meta keywords; it only reveals your keyword strategy to competitors.",
    fix: "You can safely remove the meta keywords tag.",
    verify: "No <meta name=\"keywords\"> in source.",
    check: ({ page }) => (page.data.metaKeywords ? { evidence: [ev("Content", truncate(page.data.metaKeywords, 140))] } : null),
  }),
  siteRule({
    id: "meta/favicon-missing",
    category: "metadata",
    severity: "low",
    title: "No favicon declared",
    description: "Google shows favicons next to results on mobile and desktop; missing icons look untrustworthy.",
    fix: "Add <link rel=\"icon\" href=\"/favicon.ico\"> (at least 48×48) and an apple-touch-icon.",
    verify: "Favicon visible in browser tab; Search results show it after recrawl.",
    docs: "https://developers.google.com/search/docs/appearance/favicon-in-search",
    check: ({ htmlPages, crawl }) => {
      const home = htmlPages.find((p) => p.finalUrl === crawl.startUrl) ?? htmlPages[0];
      return home && !home.data.favicon ? { url: home.finalUrl, evidence: [ev("link rel=icon", "not found")] } : null;
    },
  }),
  pageRule({
    id: "meta/title-equals-description",
    category: "metadata",
    severity: "low",
    title: "Title and meta description are identical",
    description: "Repeating the title in the description wastes the snippet's opportunity to add detail.",
    fix: "Write a description that expands on the title with specifics and a benefit.",
    verify: "Title and description differ.",
    check: ({ page }) => (page.data.title && page.data.title === page.data.metaDescription ? { evidence: [ev("Both", page.data.title)] } : null),
  }),
];

function dupes<P extends { finalUrl: string }>(pages: P[], key: (p: P) => string | null, label: string): RuleHit[] {
  const groups = new Map<string, string[]>();
  for (const p of pages) {
    const k = key(p)?.trim().toLowerCase();
    if (!k) continue;
    groups.set(k, [...(groups.get(k) ?? []), p.finalUrl]);
  }
  const hits: RuleHit[] = [];
  for (const [value, urls] of groups) {
    if (urls.length < 2) continue;
    for (const url of urls) hits.push({ url, evidence: [ev(label, value), ev("Shared with", listPreview(urls.filter((u) => u !== url)))] });
  }
  return hits;
}
