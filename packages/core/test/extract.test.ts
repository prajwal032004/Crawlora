import { describe, expect, it } from "vitest";
import { extractPage } from "../src/extract.js";
import { parseSitemap } from "../src/sitemap.js";
import { normalizeUrl, coerceStartUrl } from "../src/url.js";
import { readability } from "../src/text.js";

const html = `<!doctype html><html lang="en"><head>
<title> Hello   World </title><meta name="description" content="Desc">
<link rel="canonical" href="/page"><meta name="robots" content="noindex, follow">
<meta property="og:title" content="OG"><meta name="twitter:card" content="summary">
<link rel="alternate" hreflang="de" href="https://ex.com/de/page">
<script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Organization","name":"X"},{"@type":"WebSite"}]}</script>
<script src="/a.js"></script><script src="/b.js" defer></script>
</head><body><header><nav><a href="/x">Nav link</a></nav></header>
<main><h1>Title</h1><h3>Sub</h3><p>Some body text here.</p>
<a href="https://other.com/" rel="nofollow sponsored">Out</a><a href="mailto:a@b.c">mail</a><a href="#top">top</a>
<img src="/i.png" alt="An image"><img src="http://ex.com/insecure.jpg">
</main></body></html>`;

describe("extractPage", () => {
  const d = extractPage(html, "https://ex.com/page?utm_source=x");
  it("extracts head metadata", () => {
    expect(d.title).toBe("Hello World");
    expect(d.metaDescription).toBe("Desc");
    expect(d.canonical).toBe("https://ex.com/page");
    expect(d.canonicalRaw).toBe("/page");
    expect(d.metaRobots).toContain("noindex");
    expect(d.og["og:title"]).toBe("OG");
    expect(d.twitter["twitter:card"]).toBe("summary");
    expect(d.hreflang[0]).toMatchObject({ lang: "de", url: "https://ex.com/de/page" });
    expect(d.lang).toBe("en");
  });
  it("extracts structured data types from @graph", () => {
    expect(d.jsonLd[0]!.types).toEqual(["Organization", "WebSite"]);
  });
  it("extracts links, skipping mailto and fragments", () => {
    expect(d.links.map((l) => l.url)).toEqual(["https://ex.com/x", "https://other.com/"]);
    expect(d.links[1]!.nofollow).toBe(true);
    expect(d.links[1]!.internal).toBe(false);
  });
  it("extracts main content text without nav chrome", () => {
    expect(d.text).toContain("Some body text here.");
    expect(d.text).not.toContain("Nav link");
    expect(d.text).toContain("Title Sub"); // block elements separated
  });
  it("detects images, blocking scripts and mixed content", () => {
    expect(d.images).toHaveLength(2);
    expect(d.images[1]!.alt).toBeNull();
    expect(d.resources.filter((r) => r.type === "script" && r.inHead && !r.defer && !r.inline)).toHaveLength(1);
    expect(d.mixedContent).toEqual(["http://ex.com/insecure.jpg"]);
  });
});

describe("url helpers", () => {
  it("normalises URLs", () => {
    expect(normalizeUrl("HTTPS://Ex.com:443/a?utm_source=x&b=2&a=1#frag")).toBe("https://ex.com/a?a=1&b=2");
    expect(normalizeUrl("javascript:void(0)")).toBeNull();
  });
  it("coerces user input", () => {
    expect(coerceStartUrl("example.com")).toBe("https://example.com/");
    expect(coerceStartUrl("not a url")).toBeNull();
    expect(coerceStartUrl("ftp://x.com")).toBeNull();
  });
});

describe("sitemap", () => {
  it("parses urlset and index", () => {
    expect(parseSitemap(`<urlset><url><loc> https://a.com/ </loc><lastmod>2024-01-01</lastmod></url></urlset>`).urls).toEqual([{ loc: "https://a.com/", lastmod: "2024-01-01" }]);
    const idx = parseSitemap(`<sitemapindex><sitemap><loc>https://a.com/s1.xml</loc></sitemap></sitemapindex>`);
    expect(idx.isIndex).toBe(true);
    expect(idx.sitemaps).toEqual(["https://a.com/s1.xml"]);
  });
});

describe("readability", () => {
  it("returns null for short text and a score for prose", () => {
    expect(readability("Too short.")).toBeNull();
    const prose = Array.from({ length: 12 }, () => "The cat sat on the mat. It was a sunny day and everyone was happy.").join(" ");
    const r = readability(prose)!;
    expect(r.fleschReadingEase).toBeGreaterThan(70);
  });
});

describe("form label detection", () => {
  it("ignores aria-hidden helper inputs but counts real unlabelled fields", () => {
    const d = extractPage(
      `<html><body>
        <label for="a">A</label><input id="a">
        <input type="checkbox" aria-hidden="true" tabindex="-1">
        <input name="unlabelled">
      </body></html>`,
      "https://ex.com/",
    );
    expect(d.formsWithoutLabels).toBe(1);
  });
});

describe("framework hints", () => {
  it("detects WordPress from own assets only", () => {
    const own = extractPage(`<html><head><link rel="stylesheet" href="/wp-content/themes/x/style.css"></head><body></body></html>`, "https://site.com/");
    expect(own.frameworkHints).toContain("WordPress");
    const foreign = extractPage(`<html><body><img src="https://blog.other.com/wp-content/uploads/a.png"></body></html>`, "https://site.com/");
    expect(foreign.frameworkHints).not.toContain("WordPress");
  });
});
