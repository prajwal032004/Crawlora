import type { Rule } from "../types.js";
import { ev, isNoindex, pageRule, siteRule } from "./helpers.js";

export const indexabilityRules: Rule[] = [
  pageRule({
    id: "index/noindex",
    category: "indexability",
    severity: "info",
    title: "Page is set to noindex",
    description: "This page asks search engines not to index it. Correct for private/utility pages, harmful if the page should rank.",
    fix: "If the page should appear in search, remove `noindex` from the robots meta tag and the X-Robots-Tag header.",
    verify: "View source and response headers; neither should contain noindex.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/block-indexing",
    check: ({ page }) => {
      const x = page.headers["x-robots-tag"];
      if (!isNoindex(page.data.metaRobots, x)) return null;
      const important = page.depth === 0 || page.fromSitemap;
      return {
        severity: important ? "high" : "info",
        title: important ? (page.depth === 0 ? "Homepage is set to noindex" : "Sitemap URL is set to noindex") : undefined,
        evidence: [ev("meta robots", page.data.metaRobots), ev("X-Robots-Tag", x), ev("In sitemap", page.fromSitemap)],
      };
    },
  }),
  pageRule({
    id: "index/canonical-missing",
    category: "indexability",
    severity: "medium",
    title: "Missing canonical tag",
    description: "A self-referencing canonical consolidates duplicate URLs (parameters, tracking, case) onto your preferred URL.",
    fix: "Add <link rel=\"canonical\" href=\"<absolute preferred URL>\"> in the <head>.",
    verify: "View source: exactly one canonical link pointing at the preferred absolute URL.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls",
    check: ({ page }) =>
      page.data.canonicalCount === 0 && !page.headers["link"]?.includes('rel="canonical"')
        ? { evidence: [ev("Canonical", "not found")], fixCode: { label: "Add to <head>", language: "html", code: `<link rel="canonical" href="${page.finalUrl}" />` } }
        : null,
  }),
  pageRule({
    id: "index/canonical-multiple",
    category: "indexability",
    severity: "high",
    title: "Multiple canonical tags",
    description: "When several canonicals are present search engines may ignore all of them.",
    fix: "Keep exactly one canonical link element (often a CMS plugin and theme both inject one).",
    verify: "View source: only one rel=canonical.",
    check: ({ page }) => (page.data.canonicalCount > 1 ? { evidence: [ev("Count", page.data.canonicalCount)] } : null),
  }),
  pageRule({
    id: "index/canonical-relative",
    category: "indexability",
    severity: "low",
    title: "Canonical uses a relative URL",
    description: "Relative canonicals are allowed but error-prone (e.g. on staging hosts). Absolute URLs are recommended.",
    fix: "Use a fully-qualified URL including protocol and host.",
    verify: "Canonical href starts with https://.",
    check: ({ page }) => (page.data.canonicalRaw && !/^https?:\/\//i.test(page.data.canonicalRaw) ? { evidence: [ev("href", page.data.canonicalRaw)] } : null),
  }),
  pageRule({
    id: "index/canonical-other",
    category: "indexability",
    severity: "info",
    title: "Canonical points to a different URL",
    description: "This page declares another URL as canonical, so it will usually not be indexed itself. Verify this is intentional.",
    fix: "If this page should rank on its own, make the canonical self-referencing.",
    verify: "Canonical href matches the page URL (or the intended primary version).",
    check: ({ page, site }) => {
      const c = page.data.canonical;
      if (!c || c === page.finalUrl) return null;
      const target = site.pageByUrl.get(c);
      const problems: string[] = [];
      if (target && (target.status >= 300 || target.status === 0)) problems.push(`target returns ${target.status || target.error}`);
      if (target?.data && isNoindex(target.data.metaRobots, target.headers["x-robots-tag"])) problems.push("target is noindex");
      if (c.startsWith("http:") && page.finalUrl.startsWith("https:")) problems.push("canonical uses http:// on an https page");
      return {
        severity: problems.length ? "high" : "info",
        title: problems.length ? "Canonical points to a problematic URL" : undefined,
        evidence: [ev("Canonical", c), ev("Problems", problems.join("; ") || "none detected")],
      };
    },
  }),
  pageRule({
    id: "index/client-rendered",
    category: "indexability",
    severity: "high",
    title: "Content depends on JavaScript rendering",
    description:
      "The initial HTML contains almost no text. Google renders JavaScript with a delay, while many other search engines, social previews and AI crawlers do not execute JavaScript at all.",
    fix: "Server-render or statically generate the main content (e.g. Next.js SSG/SSR, Astro, prerendering).",
    verify: "`curl` the URL (or View Source) — the main text should be present without JavaScript. Use the companion's rendered mode to compare.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics",
    check: ({ page }) => (page.data.likelyClientRendered ? { evidence: [ev("Words in HTML", page.data.wordCount), ev("Scripts", page.data.resources.filter((r) => r.type === "script").length), ev("Framework hints", page.data.frameworkHints.join(", ") || "—")] } : null),
  }),
  pageRule({
    id: "index/soft-404",
    category: "indexability",
    severity: "high",
    title: "Possible soft 404",
    description: "The page returns 200 but looks like an error page. Search engines treat these as soft 404s and drop them.",
    fix: "Return a real 404/410 status for missing content, or restore meaningful content.",
    verify: "`curl -I` the URL: missing content should return 404.",
    check: ({ page }) => {
      const t = `${page.data.title ?? ""} ${page.data.headings.find((h) => h.level === 1)?.text ?? ""}`;
      return /\b(404|page not found|not found|doesn['’]t exist|no longer available)\b/i.test(t) && page.data.wordCount < 250 ? { evidence: [ev("Title / H1", t.trim()), ev("Status", page.status)] } : null;
    },
  }),
  pageRule({
    id: "index/meta-refresh",
    category: "indexability",
    severity: "medium",
    title: "Meta refresh redirect",
    description: "Meta refresh redirects are slower and less reliable than server-side redirects.",
    fix: "Replace with a server-side 301 redirect.",
    verify: "The old URL responds with 301 + Location header.",
    check: ({ page }) => {
      const r = page.data.metaRefresh;
      if (!r) return null;
      const m = r.match(/^\s*(\d+)\s*[;,]\s*url\s*=\s*['"]?([^'"]+)/i);
      return m ? { evidence: [ev("Delay", `${m[1]}s`), ev("Target", m[2])] } : null;
    },
  }),
  siteRule({
    id: "index/indexable-ratio",
    category: "indexability",
    severity: "medium",
    title: "Large share of crawled pages are not indexable",
    description: "More than half of the crawled HTML pages are noindexed, canonicalised elsewhere or erroring. That often signals a misconfiguration.",
    fix: "Review robots meta, canonical templates and status codes across templates.",
    verify: "Most important pages should be indexable (200, self-canonical, no noindex).",
    check: ({ crawl, htmlPages }) => {
      const total = crawl.pages.filter((p) => !p.blockedByRobots).length;
      if (total < 5) return null;
      const indexable = htmlPages.filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"]) && (!p.data.canonical || p.data.canonical === p.finalUrl)).length;
      return indexable / total < 0.5 ? { url: crawl.startUrl, evidence: [ev("Indexable", `${indexable} of ${total}`)] } : null;
    },
  }),
];
