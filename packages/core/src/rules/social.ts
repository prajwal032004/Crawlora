import type { Rule } from "../types.js";
import { normalizeUrl } from "../url.js";
import { ev, pageRule } from "./helpers.js";

const VALID_TWITTER_CARDS = ["summary", "summary_large_image", "app", "player"];

export const socialRules: Rule[] = [
  pageRule({
    id: "social/og-missing",
    category: "social",
    severity: "medium",
    title: "Missing core Open Graph tags",
    description: "og:title, og:description, og:image and og:url control how links look when shared on LinkedIn, Facebook, Slack, Discord, iMessage and more.",
    fix: "Add the missing Open Graph tags to <head>. The Fixes tab generates a complete set.",
    verify: "Paste the URL into a share-preview tool (e.g. LinkedIn Post Inspector) and check the card.",
    docs: "https://ogp.me/",
    check: ({ page }) => {
      const missing = ["og:title", "og:description", "og:image", "og:url", "og:type"].filter((k) => !page.data.og[k]);
      if (!missing.length) return null;
      const d = page.data;
      const code = [
        !d.og["og:title"] && `<meta property="og:title" content="${esc(d.title ?? "")}" />`,
        !d.og["og:description"] && `<meta property="og:description" content="${esc(d.metaDescription ?? "")}" />`,
        !d.og["og:image"] && `<meta property="og:image" content="https://…/og-image.png" />  <!-- 1200×630 -->`,
        !d.og["og:url"] && `<meta property="og:url" content="${d.canonical ?? page.finalUrl}" />`,
        !d.og["og:type"] && `<meta property="og:type" content="website" />`,
      ]
        .filter(Boolean)
        .join("\n");
      return {
        severity: missing.includes("og:image") || missing.includes("og:title") ? "medium" : "low",
        evidence: [ev("Missing", missing.join(", "))],
        fixCode: { label: "Add to <head>", language: "html", code },
      };
    },
  }),
  pageRule({
    id: "social/og-image-relative",
    category: "social",
    severity: "medium",
    title: "og:image is not an absolute URL",
    description: "Most platforms require og:image to be an absolute https URL; relative paths produce no preview image.",
    fix: "Use a fully-qualified https URL for og:image.",
    verify: "og:image content starts with https://.",
    check: ({ page }) => {
      const img = page.data.og["og:image"];
      return img && !/^https?:\/\//i.test(img) ? { evidence: [ev("og:image", img)] } : null;
    },
  }),
  pageRule({
    id: "social/og-image-broken",
    category: "social",
    severity: "high",
    title: "og:image is broken",
    description: "The share image returns an error, so shared links show no image.",
    fix: "Upload the image and point og:image at a URL that returns 200 with an image content type.",
    verify: "Open the og:image URL directly; it should display the image.",
    check: ({ page, site }) => {
      const img = page.data.og["og:image"];
      if (!img) return null;
      const n = normalizeUrl(img, page.finalUrl);
      const chk = site.crawl.imageChecks.find((c) => c.url === n);
      if (!chk) return null;
      if (chk.status >= 400) return { evidence: [ev("og:image", n), ev("Status", chk.status)] };
      if (chk.status === 200 && chk.contentType && !/^image\//i.test(chk.contentType)) return { title: "og:image is not served as an image", evidence: [ev("og:image", n), ev("Content-Type", chk.contentType)] };
      return null;
    },
  }),
  pageRule({
    id: "social/og-image-size",
    category: "social",
    severity: "low",
    title: "og:image declared dimensions are small",
    description: "Large-card previews need at least 1200×630 (1.91:1). Smaller images are shown as tiny thumbnails or not at all.",
    fix: "Provide a 1200×630 image and update og:image:width / og:image:height.",
    verify: "Share preview shows a large image card.",
    check: ({ page }) => {
      const w = Number(page.data.og["og:image:width"]);
      const h = Number(page.data.og["og:image:height"]);
      if (!w || !h) return null;
      return w < 1200 || h < 630 ? { evidence: [ev("Declared size", `${w}×${h}`), ev("Recommended", "1200×630")] } : null;
    },
  }),
  pageRule({
    id: "social/og-image-heavy",
    category: "social",
    severity: "low",
    title: "og:image file is very large",
    description: "Some platforms (e.g. WhatsApp ~600 KB, others ~5 MB) skip images that are too heavy.",
    fix: "Compress the share image to under ~300 KB (JPEG/PNG/WebP at 1200×630).",
    verify: "Content-Length of the og:image is below 300 KB.",
    check: ({ page, site }) => {
      const img = page.data.og["og:image"];
      if (!img) return null;
      const chk = site.crawl.imageChecks.find((c) => c.url === normalizeUrl(img, page.finalUrl));
      return chk?.bytes && chk.bytes > 600_000 ? { evidence: [ev("og:image", chk.url), ev("Size", `${Math.round(chk.bytes / 1024)} KB`)] } : null;
    },
  }),
  pageRule({
    id: "social/og-url-mismatch",
    category: "social",
    severity: "low",
    title: "og:url differs from canonical",
    description: "og:url should match the canonical URL so share counts and previews consolidate on one URL.",
    fix: "Set og:url to the same absolute URL as the canonical tag.",
    verify: "og:url equals the canonical href.",
    check: ({ page }) => {
      const ogUrl = page.data.og["og:url"];
      const c = page.data.canonical;
      if (!ogUrl || !c) return null;
      const n = normalizeUrl(ogUrl, page.finalUrl);
      return n && n !== c ? { evidence: [ev("og:url", n), ev("canonical", c)] } : null;
    },
  }),
  pageRule({
    id: "social/twitter-card",
    category: "social",
    severity: "low",
    title: "Missing or invalid twitter:card",
    description: "X (Twitter) falls back to Open Graph for title/image, but twitter:card decides the layout (summary_large_image gives a full-width image).",
    fix: "Add <meta name=\"twitter:card\" content=\"summary_large_image\">.",
    verify: "Preview the URL in an X post composer.",
    docs: "https://developer.x.com/en/docs/x-for-websites/cards/overview/markup",
    check: ({ page }) => {
      const card = page.data.twitter["twitter:card"];
      if (!card) return { evidence: [ev("twitter:card", "not set")], fixCode: { label: "Add to <head>", language: "html", code: '<meta name="twitter:card" content="summary_large_image" />' } };
      if (!VALID_TWITTER_CARDS.includes(card)) return { title: "Invalid twitter:card value", evidence: [ev("twitter:card", card), ev("Valid", VALID_TWITTER_CARDS.join(", "))] };
      return null;
    },
  }),
  pageRule({
    id: "social/og-title-length",
    category: "social",
    severity: "info",
    title: "og:title or og:description is long",
    description: "Social platforms truncate titles around 60–90 characters and descriptions around 150–200.",
    fix: "Keep og:title under ~70 characters and og:description under ~200.",
    verify: "Preview the share card for truncation.",
    check: ({ page }) => {
      const t = page.data.og["og:title"] ?? "";
      const d = page.data.og["og:description"] ?? "";
      return t.length > 90 || d.length > 200 ? { evidence: [ev("og:title length", t.length), ev("og:description length", d.length)] } : null;
    },
  }),
];

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
}
