import type { Rule, RuleHit } from "../types.js";
import { isSameSite } from "../url.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";

export const performanceRules: Rule[] = [
  pageRule({
    id: "perf/render-blocking-scripts",
    category: "performance",
    severity: "medium",
    title: "Render-blocking scripts in <head>",
    description: "Classic <script src> in the head blocks HTML parsing and delays first paint.",
    fix: "Add defer (or async for independent scripts), use type=\"module\", or move scripts to the end of <body>.",
    verify: "Lighthouse “Eliminate render-blocking resources” no longer lists these scripts.",
    source: "heuristic",
    check: ({ page }) => {
      const bad = page.data.resources.filter((r) => r.type === "script" && r.inHead && !r.inline && !r.async && !r.defer && !r.module);
      return bad.length ? { evidence: [ev("Blocking scripts", bad.length), ev("Scripts", listPreview(bad.map((r) => r.url)))] } : null;
    },
  }),
  pageRule({
    id: "perf/many-stylesheets",
    category: "performance",
    severity: "low",
    title: "Many render-blocking stylesheets",
    description: "Each blocking stylesheet must download before first render.",
    fix: "Bundle CSS, inline critical CSS, and load non-critical CSS asynchronously.",
    verify: "Fewer than 4 blocking stylesheets in <head>.",
    source: "heuristic",
    check: ({ page }) => {
      const css = page.data.resources.filter((r) => r.type === "stylesheet" && !r.inline && !r.async);
      return css.length > 4 ? { evidence: [ev("Stylesheets", css.length), ev("Files", listPreview(css.map((r) => r.url)))] } : null;
    },
  }),
  pageRule({
    id: "perf/html-size",
    category: "performance",
    severity: "low",
    title: "Large HTML document",
    description: "Big HTML documents (often from inlined data or SVG) slow down download and parsing. Google indexes only the first 2 MB of HTML.",
    fix: "Remove inlined data blobs, paginate long lists, and avoid huge inline SVG/JSON.",
    verify: "HTML transfer size under ~200 KB (uncompressed under ~500 KB).",
    check: ({ page }) => {
      const kb = Math.round(page.data.htmlBytes / 1024);
      if (kb < 500) return null;
      return { severity: kb > 2048 ? "high" : "low", evidence: [ev("Uncompressed HTML", `${kb} KB`)] };
    },
  }),
  pageRule({
    id: "perf/slow-response",
    category: "performance",
    severity: "medium",
    title: "Slow server response",
    description: "The server took a long time to deliver the HTML. Slow responses delay every other metric (FCP, LCP).",
    fix: "Add page/CDN caching, optimise database queries, or use static generation.",
    verify: "Server response (TTFB) under ~800 ms from multiple regions.",
    source: "measured",
    check: ({ page, site }) => {
      if (page.timingMs < 1500) return null;
      return { evidence: [ev("Response time", `${page.timingMs} ms`), ev("Measured by", `${site.crawl.engine} (single sample, includes network latency)`)] };
    },
  }),
  pageRule({
    id: "perf/compression",
    category: "performance",
    severity: "medium",
    title: "HTML served without compression",
    description: "gzip/brotli typically shrinks HTML by 70–90%.",
    fix: "Enable brotli or gzip compression for text responses on your server/CDN.",
    verify: "Response header `content-encoding: br` or `gzip`.",
    check: ({ page }) => {
      if (!page.headersComplete || page.data.htmlBytes < 4096) return null;
      const enc = page.headers["content-encoding"];
      return !enc ? { evidence: [ev("content-encoding", "none"), ev("HTML size", `${Math.round(page.data.htmlBytes / 1024)} KB`)] } : null;
    },
  }),
  pageRule({
    id: "perf/too-many-scripts",
    category: "performance",
    severity: "low",
    title: "Large number of scripts",
    description: "Many separate scripts increase main-thread work and network contention, hurting INP and TBT.",
    fix: "Audit third-party tags, remove unused scripts, and lazy-load non-critical widgets.",
    verify: "Lighthouse “Reduce JavaScript execution time” improves.",
    source: "heuristic",
    check: ({ page }) => {
      const ext = page.data.resources.filter((r) => r.type === "script" && !r.inline);
      const third = ext.filter((r) => r.url && !isSameSite(r.url, page.finalUrl));
      return ext.length > 25 ? { evidence: [ev("External scripts", ext.length), ev("Third-party", third.length)] } : null;
    },
  }),
  pageRule({
    id: "perf/font-preconnect",
    category: "performance",
    severity: "info",
    title: "Third-party fonts without preconnect",
    description: "Preconnecting to font origins saves a DNS+TLS round trip before text renders.",
    fix: "Add <link rel=\"preconnect\" href=\"https://fonts.gstatic.com\" crossorigin> (or self-host fonts).",
    verify: "Preconnect present for each font origin.",
    check: ({ page }) => {
      const usesGoogleFonts = page.data.resources.some((r) => r.type === "stylesheet" && r.url.includes("fonts.googleapis.com"));
      return usesGoogleFonts && !page.data.preconnects.some((p) => p.includes("fonts.gstatic.com"))
        ? { evidence: [ev("Font CSS", "fonts.googleapis.com")], fixCode: { label: "Add to <head>", language: "html", code: '<link rel="preconnect" href="https://fonts.googleapis.com" />\n<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />' } }
        : null;
    },
  }),
  pageRule({
    id: "perf/cache-headers",
    category: "performance",
    severity: "info",
    title: "No caching headers on HTML",
    description: "Without Cache-Control/ETag, browsers and CDNs re-download the document on every visit.",
    fix: "Send Cache-Control (e.g. `public, max-age=0, must-revalidate` with ETag, or s-maxage on a CDN).",
    verify: "Response includes Cache-Control and ETag or Last-Modified.",
    check: ({ page }) => {
      if (!page.headersComplete) return null;
      const h = page.headers;
      return !h["cache-control"] && !h["etag"] && !h["last-modified"] ? { evidence: [ev("cache-control", "missing"), ev("etag / last-modified", "missing")] } : null;
    },
  }),
  // ---- measured (Lighthouse / PageSpeed Insights)
  siteRule({
    id: "perf/core-web-vitals",
    category: "performance",
    severity: "high",
    title: "Core Web Vitals need improvement",
    description: "Measured lab metrics exceed Google's “good” thresholds (LCP ≤ 2.5 s, CLS ≤ 0.1, TBT ≤ 200 ms as INP proxy).",
    fix: "Follow the opportunities listed in the evidence. Prioritise the LCP element, layout stability and JavaScript cost.",
    verify: "Re-run Lighthouse/PageSpeed: metrics in the green range. Confirm with field data (CrUX) over 28 days.",
    docs: "https://web.dev/articles/vitals",
    source: "measured",
    check: ({ measurements }) => {
      const hits: RuleHit[] = [];
      for (const m of measurements.performance) {
        const problems: string[] = [];
        const { lcp, cls, tbt, fcp } = m.metrics;
        if (lcp !== undefined && lcp > 2500) problems.push(`LCP ${(lcp / 1000).toFixed(2)} s (good ≤ 2.5 s)`);
        if (cls !== undefined && cls > 0.1) problems.push(`CLS ${cls.toFixed(3)} (good ≤ 0.1)`);
        if (tbt !== undefined && tbt > 200) problems.push(`TBT ${Math.round(tbt)} ms (good ≤ 200 ms)`);
        if (fcp !== undefined && fcp > 1800) problems.push(`FCP ${(fcp / 1000).toFixed(2)} s (good ≤ 1.8 s)`);
        if (m.field?.inp !== undefined && m.field.inp > 200) problems.push(`Field INP ${m.field.inp} ms (good ≤ 200 ms)`);
        if (!problems.length) continue;
        const poor = (lcp ?? 0) > 4000 || (cls ?? 0) > 0.25 || (tbt ?? 0) > 600;
        hits.push({
          url: m.url,
          severity: poor ? "high" : "medium",
          evidence: [
            ev("Source", `${m.source === "lighthouse" ? "Lighthouse" : "PageSpeed Insights"} (${m.strategy})`),
            ev("Metrics", problems.join("\n")),
            ev("Top opportunities", listPreview(m.opportunities.slice(0, 5).map((o) => `${o.title}${o.savingsMs ? ` — ~${Math.round(o.savingsMs)} ms` : ""}`)) || "—"),
          ],
        });
      }
      return hits;
    },
  }),
];
