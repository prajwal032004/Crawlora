import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crawlSite } from "../src/crawler.js";
import { runAudit } from "../src/audit.js";
import { diffAudits } from "../src/compare.js";
import { createNodeFetcher } from "../src/node/fetcher.js";
import { findingsToCsv, auditToHtml, auditToMarkdown, auditToSarif } from "../src/report.js";
import { generateRobots, generateSitemap, suggestMetadata, generateLlmsTxt } from "../src/fixes/generators.js";
import { definePlugin, pageRule, ev } from "../src/index.js";
import type { AuditResult } from "../src/types.js";
import { startFixtureSite } from "./fixture-site.js";

let site: Awaited<ReturnType<typeof startFixtureSite>>;
let audit: AuditResult;

beforeAll(async () => {
  site = await startFixtureSite();
  const fetcher = createNodeFetcher({ allowPrivate: true });
  const crawl = await crawlSite(site.base, fetcher, { maxPages: 30, delayMs: 0, checkExternalLinks: false });
  audit = runAudit(crawl, {
    plugins: [
      definePlugin({
        name: "test-plugin",
        rules: [pageRule({ id: "custom/no-acme", category: "content", severity: "low", title: "Mentions Acme", description: "Custom brand rule from a plugin.", fix: "Replace the brand mention.", verify: "Search page text for Acme.", check: ({ page }) => (page.data.text.includes("Acme") ? { evidence: [ev("Found", "Acme")] } : null) })],
      }),
    ],
  });
});
afterAll(() => site.close());

const has = (ruleId: string, urlPart?: string) => audit.findings.some((f) => f.ruleId === ruleId && (!urlPart || f.url.includes(urlPart)));

describe("crawl", () => {
  it("discovers pages via links and sitemap, respecting robots.txt", () => {
    const urls = audit.crawl.pages.map((p) => new URL(p.url).pathname);
    expect(urls).toEqual(expect.arrayContaining(["/", "/about", "/contact", "/blog/seo-guide", "/orphan"]));
    expect(site.hits).not.toContain("GET /private/secret");
    expect(audit.crawl.robots.found).toBe(true);
    expect(audit.crawl.sitemap.urls).toHaveLength(4);
  });
  it("records redirect chains and inlinks", () => {
    const old = audit.crawl.pages.find((p) => p.url.endsWith("/old"))!;
    expect(old.redirects.map((r) => r.status)).toEqual([301, 302]);
    const about = audit.crawl.pages.find((p) => p.url.endsWith("/about"))!;
    expect(about.inlinks).toBeGreaterThan(1);
  });
});

describe("audit findings", () => {
  it("every finding is complete", () => {
    expect(audit.findings.length).toBeGreaterThan(10);
    for (const f of audit.findings) {
      expect(f.url).toMatch(/^https?:\/\//);
      expect(f.explanation.length).toBeGreaterThan(10);
      expect(f.fix.length).toBeGreaterThan(5);
      expect(f.verify.length).toBeGreaterThan(5);
      expect(Array.isArray(f.evidence)).toBe(true);
    }
  });
  it.each([
    ["crawl/broken-internal-links"],
    ["crawl/redirect-chains"],
    ["crawl/temporary-redirects"],
    ["crawl/orphan-pages", "/orphan"],
    ["crawl/generic-anchor-text"],
    ["crawl/sitemap-bad-urls", "/old"],
    ["meta/title-length", "/blog/seo-guide"],
    ["meta/description-length", "/blog/seo-guide"],
    ["meta/heading-hierarchy", "/about"],
    ["social/og-missing"],
    ["social/og-image-broken", "/blog/seo-guide"],
    ["images/alt-missing"],
    ["images/heavy"],
    ["images/lcp-lazy"],
    ["schema/invalid-json"],
    ["schema/validation", "/blog/seo-guide"],
    ["content/duplicate"],
    ["perf/render-blocking-scripts"],
    ["a11y/form-labels", "/contact"],
    ["ai/crawlers-blocked"],
    ["index/canonical-missing", "/about"],
    ["custom/no-acme"],
  ] as [string, string?][])("detects %s", (rule, url) => {
    expect(has(rule, url)).toBe(true);
  });
  it("does not report false positives", () => {
    expect(has("meta/title-missing")).toBe(false);
    expect(has("meta/viewport-missing")).toBe(false);
    expect(has("crawl/robots-missing")).toBe(false);
    expect(has("crawl/sitemap-missing")).toBe(false);
  });
  it("produces deterministic scores", () => {
    const again = runAudit(audit.crawl);
    const base = runAudit(audit.crawl);
    expect(again.overall).toBe(base.overall);
    expect(again.findings.map((f) => f.id)).toEqual(base.findings.map((f) => f.id));
    expect(audit.overall).toBeGreaterThan(0);
    expect(audit.overall).toBeLessThan(100);
  });
});

describe("fixes & reports", () => {
  it("generates a sitemap of indexable pages only", () => {
    const xml = generateSitemap(audit);
    expect(xml).toContain(`<loc>${site.base}/about</loc>`);
    expect(xml).not.toContain("/old<");
  });
  it("preserves existing robots rules", () => {
    const txt = generateRobots(audit, { allowAiSearch: true });
    expect(txt).toContain("Disallow: /private/");
    expect(txt).toContain("User-agent: PerplexityBot");
    expect(txt).toContain(`Sitemap: ${site.base}/sitemap.xml`);
  });
  it("suggests metadata within length limits", () => {
    const page = audit.crawl.pages.find((p) => p.url.endsWith("/blog/seo-guide"))! as Parameters<typeof suggestMetadata>[0];
    const s = suggestMetadata(page, "Acme", "technical seo");
    expect(s.suggestedTitle.length).toBeLessThanOrEqual(60);
    expect(s.suggestedDescription.length).toBeGreaterThanOrEqual(70);
    expect(s.suggestedDescription.length).toBeLessThanOrEqual(160);
  });
  it("exports CSV with formula injection protection", () => {
    const csv = findingsToCsv([{ ...audit.findings[0]!, title: "=HYPERLINK(evil)" }]);
    expect(csv).toContain("'=HYPERLINK(evil)");
  });
  it("renders markdown, html, sarif and llms.txt", () => {
    expect(auditToMarkdown(audit)).toContain("# SiteLens audit");
    expect(auditToHtml(audit)).toContain("<!doctype html>");
    expect(JSON.parse(auditToSarif(audit)).version).toBe("2.1.0");
    expect(generateLlmsTxt(audit)).toMatch(/^# /);
  });
  it("diffs audits to verify fixes", () => {
    const fewer = { ...audit, findings: audit.findings.filter((f) => f.ruleId !== "images/alt-missing"), overall: audit.overall + 3 };
    const d = diffAudits(audit, fewer);
    expect(d.fixed.every((f) => f.ruleId === "images/alt-missing")).toBe(true);
    expect(d.fixed.length).toBeGreaterThan(0);
    expect(d.introduced).toHaveLength(0);
    expect(d.overallDelta).toBe(3);
  });
});
