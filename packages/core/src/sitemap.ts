import { load } from "cheerio/slim";

export interface ParsedSitemap {
  isIndex: boolean;
  urls: { loc: string; lastmod?: string }[];
  sitemaps: string[];
  error?: string;
}

/** Parse an XML sitemap or sitemap index. Plain-text sitemaps (one URL per line) are supported too. */
export function parseSitemap(xml: string): ParsedSitemap {
  const trimmed = xml.trim();
  if (!trimmed) return { isIndex: false, urls: [], sitemaps: [], error: "Empty sitemap" };
  if (!trimmed.startsWith("<")) {
    const urls = trimmed
      .split(/\s+/)
      .filter((l) => /^https?:\/\//i.test(l))
      .map((loc) => ({ loc }));
    return { isIndex: false, urls, sitemaps: [], error: urls.length ? undefined : "Not an XML or text sitemap" };
  }
  const $ = load(trimmed, { xml: true });
  const isIndex = $("sitemapindex").length > 0;
  if (isIndex) {
    const sitemaps = $("sitemap > loc")
      .map((_, el) => $(el).text().trim())
      .get()
      .filter(Boolean);
    return { isIndex, urls: [], sitemaps };
  }
  if ($("urlset").length === 0) return { isIndex: false, urls: [], sitemaps: [], error: "No <urlset> or <sitemapindex> root element" };
  const urls = $("url")
    .map((_, el) => {
      const loc = $(el).children("loc").first().text().trim();
      const lastmod = $(el).children("lastmod").first().text().trim() || undefined;
      return { loc, lastmod };
    })
    .get()
    .filter((u) => u.loc);
  return { isIndex, urls, sitemaps: [] };
}
