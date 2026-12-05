import type { Rule } from "../types.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";

const BAD_FILENAME = /(^|\/)(img|image|dsc|dscn|pxl|photo|screenshot|screen shot|untitled|whatsapp image|pic|file)[-_ ]?\d*[^/]*\.(jpe?g|png|webp|gif|avif)$/i;
const filename = (url: string) => {
  try {
    return decodeURIComponent(new URL(url).pathname.split("/").pop() ?? "");
  } catch {
    return url;
  }
};

export const imageRules: Rule[] = [
  pageRule({
    id: "images/alt-missing",
    category: "images",
    severity: "medium",
    title: "Images missing alt attribute",
    description: "Alt text describes images to screen-reader users (WCAG 1.1.1) and to search engines for image search.",
    fix: "Add descriptive alt text to informative images, and alt=\"\" to purely decorative ones.",
    verify: "Every <img> has an alt attribute (empty only when decorative).",
    docs: "https://developers.google.com/search/docs/appearance/google-images#use-descriptive-alt-text",
    check: ({ page }) => {
      const bad = page.data.images.filter((i) => i.alt === null && !i.isDecorativeRole);
      return bad.length ? { evidence: [ev("Images without alt", `${bad.length} of ${page.data.images.length}`), ev("Examples", listPreview(bad.map((i) => i.url || i.src)))] } : null;
    },
  }),
  pageRule({
    id: "images/alt-quality",
    category: "images",
    severity: "low",
    title: "Low-quality alt text",
    description: "Alt text that repeats the filename, says “image”, or exceeds ~125 characters is unhelpful.",
    fix: "Write concise alt text (5–15 words) that conveys the image's meaning in context.",
    verify: "Alt text reads naturally and describes the image.",
    check: ({ page }) => {
      const bad = page.data.images
        .filter((i) => i.alt)
        .filter((i) => {
          const a = i.alt!.trim().toLowerCase();
          const fn = filename(i.url).toLowerCase().replace(/\.[a-z0-9]+$/, "");
          return a.length > 125 || /^(image|img|photo|picture|logo|icon|banner|graphic)\s*\d*$/.test(a) || (fn.length > 3 && a.replace(/[\s_-]+/g, "") === fn.replace(/[\s_-]+/g, "")) || /\.(jpe?g|png|webp|gif|svg)$/.test(a);
        });
      return bad.length ? { evidence: [ev("Examples", listPreview(bad.map((i) => `alt="${i.alt}" — ${filename(i.url)}`)))] } : null;
    },
  }),
  pageRule({
    id: "images/filename",
    category: "images",
    severity: "info",
    title: "Non-descriptive image filenames",
    description: "Filenames like IMG_1234.jpg give search engines no context. Descriptive names are a minor image-search signal.",
    fix: "Rename files descriptively (e.g. red-trail-running-shoes.jpg) and update references.",
    verify: "Image URLs contain meaningful words.",
    check: ({ page }) => {
      const bad = page.data.images.filter((i) => i.url && BAD_FILENAME.test(i.url));
      return bad.length ? { evidence: [ev("Examples", listPreview(bad.map((i) => filename(i.url))))] } : null;
    },
  }),
  siteRule({
    id: "images/broken",
    category: "images",
    severity: "high",
    title: "Broken image",
    description: "Images that fail to load leave holes in the layout and hurt user trust and image-search visibility.",
    fix: "Fix the image path or re-upload the file.",
    verify: "Image URL returns 200 with an image/* content type.",
    check: ({ crawl }) =>
      crawl.imageChecks
        .filter((c) => c.status >= 400)
        .flatMap((c) => c.foundOn.slice(0, 10).map((u) => ({ url: u, evidence: [ev("Image", c.url), ev("Status", c.status)] }))),
  }),
  siteRule({
    id: "images/heavy",
    category: "images",
    severity: "medium",
    title: "Heavy image file",
    description: "Large image files slow down LCP and waste mobile data.",
    fix: "Resize to the displayed dimensions and compress; serve WebP/AVIF with a fallback.",
    verify: "Image weight below ~200 KB (hero images ≤ ~300 KB).",
    check: ({ crawl }) =>
      crawl.imageChecks
        .filter((c) => c.status === 200 && (c.bytes ?? 0) > 300_000 && !/svg/i.test(c.contentType))
        .flatMap((c) => c.foundOn.slice(0, 5).map((u) => ({ url: u, severity: (c.bytes ?? 0) > 1_000_000 ? ("high" as const) : undefined, evidence: [ev("Image", c.url), ev("Size", `${Math.round((c.bytes ?? 0) / 1024)} KB`), ev("Type", c.contentType)] }))),
  }),
  siteRule({
    id: "images/legacy-format",
    category: "images",
    severity: "low",
    title: "Image not served in a modern format",
    description: "WebP and AVIF are typically 25–50% smaller than JPEG/PNG at similar quality.",
    fix: "Serve WebP/AVIF via <picture>, an image CDN, or your framework's image component (e.g. next/image).",
    verify: "Network panel shows image/webp or image/avif responses.",
    check: ({ crawl, htmlPages }) => {
      const inPictureModern = new Set<string>();
      for (const p of htmlPages) for (const i of p.data.images) if (i.inPicture && i.pictureTypes.some((t) => /webp|avif/.test(t))) inPictureModern.add(i.url);
      return crawl.imageChecks
        .filter((c) => c.status === 200 && /image\/(jpe?g|png|gif|bmp)/i.test(c.contentType) && (c.bytes ?? 0) > 100_000 && !inPictureModern.has(c.url))
        .slice(0, 50)
        .map((c) => ({ url: c.foundOn[0]!, evidence: [ev("Image", c.url), ev("Type", c.contentType), ev("Size", `${Math.round((c.bytes ?? 0) / 1024)} KB`)] }));
    },
  }),
  pageRule({
    id: "images/dimensions",
    category: "performance",
    severity: "medium",
    title: "Images without width and height",
    description: "Without intrinsic dimensions the browser cannot reserve space, causing layout shifts (CLS).",
    fix: "Add width and height attributes (or CSS aspect-ratio) to every <img>.",
    verify: "Lighthouse “Image elements have explicit width and height” passes; CLS < 0.1.",
    source: "heuristic",
    check: ({ page }) => {
      const bad = page.data.images.filter((i) => i.url !== "data:" && (!i.width || !i.height) && !/\.svg($|\?)/i.test(i.url));
      return bad.length ? { evidence: [ev("Count", `${bad.length} of ${page.data.images.length}`), ev("Examples", listPreview(bad.map((i) => filename(i.url) || i.src)))] } : null;
    },
  }),
  pageRule({
    id: "images/lazy-loading",
    category: "performance",
    severity: "low",
    title: "Below-the-fold images not lazy-loaded",
    description: "Native lazy loading defers offscreen images, speeding up initial load and saving bandwidth.",
    fix: "Add loading=\"lazy\" to images that are not visible in the first viewport.",
    verify: "Offscreen images load only when scrolled near.",
    source: "heuristic",
    check: ({ page }) => {
      const imgs = page.data.images.filter((i) => i.url && i.url !== "data:");
      if (imgs.length < 6) return null;
      const late = imgs.slice(4).filter((i) => i.loading !== "lazy");
      return late.length >= 3 ? { evidence: [ev("Images after the 4th without loading=lazy", late.length)] } : null;
    },
  }),
  pageRule({
    id: "images/lcp-lazy",
    category: "performance",
    severity: "medium",
    title: "First image is lazy-loaded",
    description: "The first image is often the LCP element; lazy-loading it delays the Largest Contentful Paint.",
    fix: "Remove loading=\"lazy\" from above-the-fold hero images and consider fetchpriority=\"high\".",
    verify: "Lighthouse “Largest Contentful Paint image was not lazily loaded” passes.",
    source: "heuristic",
    check: ({ page }) => {
      const first = page.data.images.find((i) => i.url && i.url !== "data:");
      return first && first.loading === "lazy" && first.index === 0 ? { evidence: [ev("Image", first.url)], fixCode: { label: "Hero image", language: "html", code: `<img src="${first.src}" alt="${first.alt ?? ""}" fetchpriority="high" width="…" height="…" />` } } : null;
    },
  }),
  pageRule({
    id: "images/responsive",
    category: "images",
    severity: "info",
    title: "Content images without srcset",
    description: "srcset/sizes let browsers download an appropriately sized image for each screen.",
    fix: "Provide multiple widths via srcset + sizes, or use an image CDN / framework image component.",
    verify: "DevTools shows smaller images downloaded on mobile.",
    source: "heuristic",
    check: ({ page }) => {
      const imgs = page.data.images.filter((i) => i.url && i.url !== "data:" && !/\.svg($|\?)/i.test(i.url) && Number(i.width ?? 0) >= 400);
      const bad = imgs.filter((i) => !i.srcset && !i.inPicture);
      return bad.length >= 2 ? { evidence: [ev("Large images without srcset", bad.length), ev("Examples", listPreview(bad.map((i) => filename(i.url))))] } : null;
    },
  }),
];
