// Example SiteLens plugin: enforce team-specific rules.
// Use it from sitelens.config.mjs:  import houseStyle from "./examples/plugins/house-style.mjs";
//                                   export default { plugins: [houseStyle] };

/** @type {import("@sitelens/core").SiteLensPlugin} */
export default {
  name: "house-style",
  version: "1.0.0",
  rules: [
    {
      id: "house/title-brand-suffix",
      scope: "page",
      category: "metadata",
      severity: "low",
      title: "Title is missing the brand suffix",
      description: "Our style guide requires every title to end with “| Acme”.",
      fix: "Append “ | Acme” to the title (keep the total under 60 characters).",
      verify: "The page title ends with “| Acme”.",
      check: ({ page }) =>
        page.data.title && !/\|\s*Acme$/.test(page.data.title) ? { evidence: [{ label: "Title", value: page.data.title }] } : null,
    },
    {
      id: "house/blog-needs-author",
      scope: "page",
      category: "content",
      severity: "medium",
      title: "Blog post without an author",
      description: "Blog posts must credit an author for trust and E-E-A-T.",
      fix: "Add <meta name=\"author\"> and a visible byline linking to the author bio.",
      verify: "View source: meta author is present.",
      check: ({ page }) => (new URL(page.finalUrl).pathname.startsWith("/blog/") && !page.data.author ? { evidence: [{ label: "author", value: "missing" }] } : null),
    },
    {
      id: "house/max-sitemap-age",
      scope: "site",
      category: "crawlability",
      severity: "info",
      title: "Sitemap has no lastmod dates",
      description: "lastmod helps crawlers prioritise recently changed URLs.",
      fix: "Emit <lastmod> for each URL in the sitemap.",
      verify: "Sitemap entries include lastmod.",
      check: ({ crawl }) =>
        crawl.sitemap.urls.length && crawl.sitemap.lastmodCount === 0 ? { url: crawl.sitemap.sources[0]?.url, evidence: [{ label: "URLs", value: String(crawl.sitemap.urls.length) }] } : null,
    },
  ],
};
