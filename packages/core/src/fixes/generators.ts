import { AI_CRAWLERS, parseRobots } from "../robots.js";
import type { AuditResult, CrawledPage, PageData } from "../types.js";
import { collapseWs, truncate } from "../text.js";
import { isNoindex } from "../rules/helpers.js";

type HtmlPage = CrawledPage & { data: PageData };

export interface MetaSuggestion {
  url: string;
  currentTitle: string | null;
  suggestedTitle: string;
  currentDescription: string | null;
  suggestedDescription: string;
  rationale: string[];
}

const xmlEsc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const htmlAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

/** Brand guess: og:site_name, or the segment shared by most titles after a separator. */
export function detectBrand(pages: HtmlPage[]): string | null {
  const og = pages.map((p) => p.data.og["og:site_name"]).find(Boolean);
  if (og) return og;
  const counts = new Map<string, number>();
  for (const p of pages) {
    const parts = (p.data.title ?? "").split(/\s[|–—•·-]\s/);
    if (parts.length > 1) {
      const last = parts[parts.length - 1]!.trim();
      counts.set(last, (counts.get(last) ?? 0) + 1);
    }
  }
  const best = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= Math.max(2, pages.length * 0.3) ? best[0] : null;
}

/**
 * Deterministic metadata suggestions built only from the page's own content.
 * (The AI Copilot can rewrite these further; these are a safe, factual baseline.)
 */
export function suggestMetadata(page: HtmlPage, brand: string | null, primary: string | null): MetaSuggestion {
  const d = page.data;
  const rationale: string[] = [];
  const h1 = d.headings.find((h) => h.level === 1 && h.text)?.text;
  let core = collapseWs((d.title ?? "").split(/\s[|–—•·-]\s/)[0] ?? "");
  if (!core || core.length < 15) core = h1 ?? core;
  if (!core) core = primary ? capitalize(primary) : new URL(page.finalUrl).hostname;
  if (primary && !core.toLowerCase().includes(primary)) {
    const candidate = `${capitalize(primary)}: ${core}`;
    if (candidate.length <= 60) {
      core = candidate;
      rationale.push(`Leads with the detected main topic “${primary}”.`);
    }
  }
  let title = brand && !core.toLowerCase().includes(brand.toLowerCase()) ? `${core} | ${brand}` : core;
  if (title.length > 60) title = brand && core.length <= 57 ? core : truncate(core, 60);
  if (title.length < 30 && brand && !title.includes(brand)) title = `${title} | ${brand}`;
  rationale.push(`Title is ${title.length} characters (target 30–60).`);

  let desc = d.metaDescription && d.metaDescription.length >= 70 && d.metaDescription.length <= 160 ? d.metaDescription : "";
  if (!desc) {
    const source = d.paragraphs.find((p) => p.length >= 80 && !/cookie|javascript|©/i.test(p)) ?? d.intro;
    const sentences = source.split(/(?<=[.!?])\s+/);
    for (const s of sentences) {
      if ((desc + " " + s).trim().length > 158) break;
      desc = (desc + " " + s).trim();
    }
    if (desc.length < 70) desc = truncate(source, 158);
    rationale.push("Description derived from the page's own opening content.");
  }
  rationale.push(`Description is ${desc.length} characters (target 70–160).`);
  return { url: page.finalUrl, currentTitle: d.title, suggestedTitle: title, currentDescription: d.metaDescription, suggestedDescription: desc, rationale };
}

function capitalize(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function headSnippet(page: HtmlPage, s: MetaSuggestion): string {
  const d = page.data;
  const canonical = d.canonical ?? page.finalUrl;
  return [
    `<title>${xmlEsc(s.suggestedTitle)}</title>`,
    `<meta name="description" content="${htmlAttr(s.suggestedDescription)}" />`,
    `<link rel="canonical" href="${canonical}" />`,
    `<meta property="og:type" content="${d.og["og:type"] ?? "website"}" />`,
    `<meta property="og:title" content="${htmlAttr(s.suggestedTitle)}" />`,
    `<meta property="og:description" content="${htmlAttr(s.suggestedDescription)}" />`,
    `<meta property="og:url" content="${canonical}" />`,
    `<meta property="og:image" content="${d.og["og:image"] ?? "https://…/og-image.png"}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
  ].join("\n");
}

/** Next.js App Router `metadata` export. */
export function nextMetadataSnippet(page: HtmlPage, s: MetaSuggestion): string {
  const d = page.data;
  const canonical = d.canonical ?? page.finalUrl;
  const img = d.og["og:image"] ?? "/og-image.png";
  return `import type { Metadata } from "next";

export const metadata: Metadata = {
  title: ${JSON.stringify(s.suggestedTitle)},
  description: ${JSON.stringify(s.suggestedDescription)},
  alternates: { canonical: ${JSON.stringify(canonical)} },
  openGraph: {
    type: ${JSON.stringify(d.og["og:type"] === "article" ? "article" : "website")},
    url: ${JSON.stringify(canonical)},
    title: ${JSON.stringify(s.suggestedTitle)},
    description: ${JSON.stringify(s.suggestedDescription)},
    images: [{ url: ${JSON.stringify(img)}, width: 1200, height: 630 }],
  },
  twitter: { card: "summary_large_image" },
};`;
}

/** React (react-helmet-async / React 19 native <title>) snippet. */
export function reactHeadSnippet(page: HtmlPage, s: MetaSuggestion): string {
  const canonical = page.data.canonical ?? page.finalUrl;
  return `// React 19 hoists these elements into <head> automatically.
export function PageMeta() {
  return (
    <>
      <title>${xmlEsc(s.suggestedTitle)}</title>
      <meta name="description" content=${JSON.stringify(s.suggestedDescription)} />
      <link rel="canonical" href=${JSON.stringify(canonical)} />
      <meta property="og:title" content=${JSON.stringify(s.suggestedTitle)} />
      <meta property="og:description" content=${JSON.stringify(s.suggestedDescription)} />
      <meta name="twitter:card" content="summary_large_image" />
    </>
  );
}`;
}

/** Generate a sitemap.xml from crawled indexable, canonical, 200 pages. */
export function generateSitemap(audit: Pick<AuditResult, "crawl">): string {
  const urls = audit.crawl.pages
    .filter((p): p is HtmlPage => !!p.data && p.status === 200 && p.redirects.length === 0)
    .filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"]))
    .filter((p) => !p.data.canonical || p.data.canonical === p.finalUrl)
    .map((p) => ({ loc: p.finalUrl, lastmod: p.data.modifiedTime ?? p.headers["last-modified"] }));
  const body = urls
    .map((u) => {
      const lm = u.lastmod && !Number.isNaN(Date.parse(u.lastmod)) ? `\n    <lastmod>${new Date(u.lastmod).toISOString().slice(0, 10)}</lastmod>` : "";
      return `  <url>\n    <loc>${xmlEsc(u.loc)}</loc>${lm}\n  </url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

export interface RobotsOptions {
  allowAiSearch?: boolean;
  blockAiTraining?: boolean;
  extraDisallow?: string[];
}

/** Generate a robots.txt, preserving existing Disallow rules for `*`. */
export function generateRobots(audit: Pick<AuditResult, "crawl">, opts: RobotsOptions = {}): string {
  const { crawl } = audit;
  const existing = parseRobots(crawl.robots.raw);
  const starRules = existing.groups.filter((g) => g.agents.includes("*")).flatMap((g) => g.rules);
  const disallow = [...new Set([...starRules.filter((r) => !r.allow).map((r) => r.path), ...(opts.extraDisallow ?? [])])];
  const allow = [...new Set(starRules.filter((r) => r.allow).map((r) => r.path))];
  const lines: string[] = ["# Generated by SiteLens — review before deploying", "User-agent: *"];
  allow.forEach((a) => lines.push(`Allow: ${a}`));
  if (disallow.length) disallow.forEach((d) => lines.push(`Disallow: ${d}`));
  else lines.push("Disallow:");
  if (opts.blockAiTraining) {
    lines.push("", "# AI model-training crawlers (policy choice)");
    AI_CRAWLERS.filter((c) => c.purpose === "training").forEach((c) => lines.push(`User-agent: ${c.agent}`));
    lines.push("Disallow: /");
  }
  if (opts.allowAiSearch !== false) {
    lines.push("", "# AI search & user-initiated fetchers");
    AI_CRAWLERS.filter((c) => c.purpose === "search" || c.purpose === "user-fetch").forEach((c) => lines.push(`User-agent: ${c.agent}`));
    lines.push("Allow: /");
    if (disallow.length) disallow.forEach((d) => lines.push(`Disallow: ${d}`));
  }
  const sitemaps = crawl.robots.sitemaps.length ? crawl.robots.sitemaps : [`${crawl.origin}/sitemap.xml`];
  lines.push("", ...sitemaps.map((s) => `Sitemap: ${s}`));
  return lines.join("\n") + "\n";
}

/** Draft llms.txt (https://llmstxt.org) from crawled pages. */
export function generateLlmsTxt(audit: Pick<AuditResult, "crawl">): string {
  const pages = audit.crawl.pages.filter((p): p is HtmlPage => !!p.data && p.status === 200 && !isNoindex(p.data.metaRobots));
  const home = pages.find((p) => p.finalUrl === audit.crawl.startUrl) ?? pages[0];
  const brand = detectBrand(pages) ?? new URL(audit.crawl.origin).hostname;
  const groups = new Map<string, HtmlPage[]>();
  for (const p of pages) {
    if (p === home) continue;
    const seg = new URL(p.finalUrl).pathname.split("/").filter(Boolean)[0] ?? "pages";
    groups.set(seg, [...(groups.get(seg) ?? []), p]);
  }
  const out = [`# ${brand}`, "", `> ${home?.data.metaDescription ?? "TODO: one-sentence summary of what this site offers."}`, ""];
  for (const [seg, list] of [...groups.entries()].sort((a, b) => b[1].length - a[1].length).slice(0, 8)) {
    out.push(`## ${seg.replace(/[-_]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`, "");
    for (const p of list.slice(0, 15)) out.push(`- [${(p.data.title ?? p.finalUrl).replace(/[[\]]/g, "")}](${p.finalUrl})${p.data.metaDescription ? `: ${truncate(p.data.metaDescription, 140)}` : ""}`);
    out.push("");
  }
  return out.join("\n");
}

/** Next.js app/robots.ts & app/sitemap.ts equivalents. */
export function nextRobotsAndSitemap(audit: Pick<AuditResult, "crawl">): string {
  const urls = audit.crawl.pages.filter((p) => p.data && p.status === 200 && p.redirects.length === 0 && !isNoindex(p.data.metaRobots)).map((p) => p.finalUrl);
  return `// app/robots.ts
import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/" }],
    sitemap: "${audit.crawl.origin}/sitemap.xml",
  };
}

// app/sitemap.ts
import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [
${urls
  .slice(0, 50)
  .map((u) => `    { url: "${u}", lastModified: new Date() },`)
  .join("\n")}${urls.length > 50 ? `\n    // …${urls.length - 50} more URLs` : ""}
  ];
}`;
}
