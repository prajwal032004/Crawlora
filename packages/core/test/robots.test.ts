import { describe, expect, it } from "vitest";
import { crawlDelayFor, isAllowed, parseRobots } from "../src/robots.js";

const txt = `
# comment
User-agent: *
Disallow: /admin/
Allow: /admin/public/
Disallow: /*.pdf$
Crawl-delay: 2

User-agent: GPTBot
User-agent: CCBot
Disallow: /

Sitemap: https://example.com/sitemap.xml
`;

describe("robots.txt", () => {
  const r = parseRobots(txt);
  it("parses groups and sitemaps", () => {
    expect(r.groups).toHaveLength(2);
    expect(r.groups[1]!.agents).toEqual(["gptbot", "ccbot"]);
    expect(r.sitemaps).toEqual(["https://example.com/sitemap.xml"]);
  });
  it("applies longest-match precedence", () => {
    expect(isAllowed(r, "https://example.com/admin/x", "SiteLensBot").allowed).toBe(false);
    expect(isAllowed(r, "https://example.com/admin/public/x", "SiteLensBot").allowed).toBe(true);
    expect(isAllowed(r, "https://example.com/blog", "SiteLensBot").allowed).toBe(true);
  });
  it("supports wildcards and end anchors", () => {
    expect(isAllowed(r, "https://example.com/files/a.pdf", "SiteLensBot").allowed).toBe(false);
    expect(isAllowed(r, "https://example.com/files/a.pdf?x=1", "SiteLensBot").allowed).toBe(true);
  });
  it("matches specific user agents", () => {
    expect(isAllowed(r, "https://example.com/", "GPTBot").allowed).toBe(false);
    expect(isAllowed(r, "https://example.com/", "Mozilla/5.0 (compatible; CCBot/2.0)").allowed).toBe(false);
    expect(isAllowed(r, "https://example.com/", "ClaudeBot").allowed).toBe(true);
  });
  it("reads crawl-delay", () => {
    expect(crawlDelayFor(r, "SiteLensBot")).toBe(2);
  });
  it("treats empty disallow as allow-all", () => {
    expect(isAllowed(parseRobots("User-agent: *\nDisallow:"), "https://x.com/a", "bot").allowed).toBe(true);
  });
});
