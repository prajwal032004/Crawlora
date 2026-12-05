import { load, type CheerioAPI } from "cheerio/slim";
import type { HeadingInfo, ImageInfo, JsonLdBlock, LinkInfo, PageData, ResourceInfo } from "./types.js";
import { collapseWs, tokenize } from "./text.js";
import { isSameSite, normalizeUrl, safeUrl } from "./url.js";

/** Extract structured SEO data from an HTML document. Pure function, works in browser & Node. */
export function extractPage(html: string, pageUrl: string): PageData {
  const $ = load(html);
  const baseHref = $("base[href]").attr("href") ?? null;
  const base = (baseHref && safeUrl(baseHref, pageUrl)?.toString()) || pageUrl;
  const abs = (href: string | undefined) => (href ? (normalizeUrl(href, base) ?? "") : "");
  const isHttps = pageUrl.startsWith("https:");

  const titles = $("head title, title").filter((_, el) => $(el).parents("svg").length === 0);
  const title = titles.length ? collapseWs(titles.first().text()) : null;
  const metaContent = (sel: string) => {
    const v = $(sel).first().attr("content");
    return v === undefined ? null : collapseWs(v);
  };
  const metaDescriptionEls = $('meta[name="description" i]');
  const canonicalEls = $('link[rel~="canonical" i]');
  const canonicalRaw = canonicalEls.first().attr("href") ?? null;

  // Robots: merge `robots` and `googlebot` metas (both apply to Googlebot).
  const robotsParts = $('meta[name="robots" i], meta[name="googlebot" i]')
    .map((_, el) => $(el).attr("content") ?? "")
    .get()
    .filter(Boolean);

  // --- headings
  const headings: HeadingInfo[] = [];
  $("h1, h2, h3, h4, h5, h6").each((_, el) => {
    const level = Number((el as { tagName: string }).tagName.slice(1));
    headings.push({ level, text: collapseWs($(el).text()) });
  });

  // --- links
  const links: LinkInfo[] = [];
  $("a[href], area[href]").each((_, el) => {
    const $el = $(el);
    const href = ($el.attr("href") ?? "").trim();
    if (!href || href.startsWith("#") || /^(javascript|mailto|tel|sms|data):/i.test(href)) return;
    const url = abs(href);
    const rel = ($el.attr("rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean);
    const img = $el.find("img").first();
    links.push({
      href,
      url,
      text: collapseWs($el.text()) || collapseWs($el.attr("aria-label") ?? "") || collapseWs($el.attr("title") ?? ""),
      rel,
      internal: url ? isSameSite(url, pageUrl) : false,
      nofollow: rel.includes("nofollow") || rel.includes("ugc") || rel.includes("sponsored"),
      anchor: (el as { tagName: string }).tagName === "a",
      hasImage: img.length > 0,
      imageAlt: img.length ? (img.attr("alt") ?? undefined) : undefined,
    });
  });

  // --- images
  const images: ImageInfo[] = [];
  $("img").each((i, el) => {
    const $el = $(el);
    const src = $el.attr("src") ?? $el.attr("data-src") ?? $el.attr("data-lazy-src") ?? "";
    const picture = $el.parent("picture");
    const role = ($el.attr("role") ?? "").toLowerCase();
    images.push({
      src,
      url: src && !src.startsWith("data:") ? abs(src) : src.startsWith("data:") ? "data:" : "",
      alt: $el.attr("alt") ?? null,
      width: $el.attr("width"),
      height: $el.attr("height"),
      loading: $el.attr("loading")?.toLowerCase(),
      decoding: $el.attr("decoding")?.toLowerCase(),
      fetchpriority: $el.attr("fetchpriority")?.toLowerCase(),
      srcset: $el.attr("srcset") ?? $el.attr("data-srcset"),
      sizes: $el.attr("sizes"),
      inPicture: picture.length > 0,
      pictureTypes: picture.length
        ? picture
            .find("source[type]")
            .map((_, s) => $(s).attr("type") ?? "")
            .get()
        : [],
      index: i,
      isDecorativeRole: role === "presentation" || role === "none" || $el.attr("aria-hidden") === "true",
    });
  });

  // --- social
  const og: Record<string, string> = {};
  $('meta[property^="og:" i], meta[name^="og:" i]').each((_, el) => {
    const k = ($(el).attr("property") ?? $(el).attr("name") ?? "").toLowerCase();
    const v = $(el).attr("content");
    if (k && v !== undefined && !(k in og)) og[k] = v.trim();
  });
  // article:* metadata also lives in the OG namespace
  $('meta[property^="article:" i]').each((_, el) => {
    const k = ($(el).attr("property") ?? "").toLowerCase();
    const v = $(el).attr("content");
    if (k && v !== undefined && !(k in og)) og[k] = v.trim();
  });
  const twitter: Record<string, string> = {};
  $('meta[name^="twitter:" i], meta[property^="twitter:" i]').each((_, el) => {
    const k = ($(el).attr("name") ?? $(el).attr("property") ?? "").toLowerCase();
    const v = $(el).attr("content");
    if (k && v !== undefined && !(k in twitter)) twitter[k] = v.trim();
  });

  // --- structured data
  const jsonLd: JsonLdBlock[] = [];
  $('script[type="application/ld+json" i]').each((_, el) => {
    const raw = $(el).text().trim();
    try {
      const data = JSON.parse(raw);
      jsonLd.push({ raw, data, types: collectTypes(data) });
    } catch (e) {
      jsonLd.push({ raw, data: null, error: (e as Error).message, types: [] });
    }
  });
  const microdataTypes = uniq(
    $("[itemscope][itemtype]")
      .map((_, el) => ($(el).attr("itemtype") ?? "").split(/\s+/).map((t) => t.replace(/^https?:\/\/schema\.org\//i, "")))
      .get()
      .flat()
      .filter(Boolean),
  );
  const rdfaTypes = uniq(
    $("[typeof]")
      .map((_, el) => $(el).attr("typeof") ?? "")
      .get()
      .flatMap((t) => t.split(/\s+/))
      .filter(Boolean),
  );

  const hreflang = $('link[rel~="alternate" i][hreflang]')
    .map((_, el) => ({ lang: ($(el).attr("hreflang") ?? "").trim(), href: $(el).attr("href") ?? "", url: abs($(el).attr("href")) }))
    .get();

  // --- resources
  const resources: ResourceInfo[] = [];
  $("script").each((_, el) => {
    const $el = $(el);
    const type = ($el.attr("type") ?? "").toLowerCase();
    if (type && !/(javascript|module|ecmascript)/.test(type)) return;
    const src = $el.attr("src");
    resources.push({
      type: "script",
      url: src ? abs(src) : "",
      inHead: $el.parents("head").length > 0,
      async: $el.attr("async") !== undefined,
      defer: $el.attr("defer") !== undefined,
      module: type === "module",
      inline: !src,
      bytes: src ? undefined : $el.text().length,
    });
  });
  $('link[rel~="stylesheet" i]').each((_, el) => {
    const $el = $(el);
    const media = ($el.attr("media") ?? "all").toLowerCase();
    resources.push({ type: "stylesheet", url: abs($el.attr("href")), inHead: $el.parents("head").length > 0, async: media === "print" || $el.attr("disabled") !== undefined });
  });
  $("style").each((_, el) => {
    resources.push({ type: "stylesheet", url: "", inHead: $(el).parents("head").length > 0, inline: true, bytes: $(el).text().length });
  });
  $("iframe[src]").each((_, el) => {
    resources.push({ type: "iframe", url: abs($(el).attr("src")), inHead: false });
  });
  $("video[src], audio[src], source[src]").each((_, el) => {
    resources.push({ type: "media", url: abs($(el).attr("src")), inHead: false });
  });

  // --- mixed content (only meaningful on https pages): active + passive subresources over http
  const mixedContent: string[] = [];
  if (isHttps) {
    $("script[src], link[rel~='stylesheet'][href], img[src], iframe[src], video[src], audio[src], source[src], embed[src], object[data]").each((_, el) => {
      const v = $(el).attr("src") ?? $(el).attr("href") ?? $(el).attr("data") ?? "";
      if (/^http:\/\//i.test(v.trim())) mixedContent.push(v.trim());
    });
  }

  // --- frameworks / rendering hints (before stripping scripts)
  const frameworkHints: string[] = [];
  if ($("#__NEXT_DATA__").length || $('script[src*="/_next/"]').length) frameworkHints.push("Next.js");
  if ($("#__nuxt, #__NUXT__").length || html.includes("window.__NUXT__")) frameworkHints.push("Nuxt");
  if ($("[data-reactroot], #root").length) frameworkHints.push("React");
  if ($("[ng-version], app-root").length) frameworkHints.push("Angular");
  if ($("#app[data-v-app], [data-v-app]").length) frameworkHints.push("Vue");
  if ($('script[src*="/_astro/"], astro-island').length) frameworkHints.push("Astro");
  if ($('meta[name="generator"]').length) frameworkHints.push(`generator: ${$('meta[name="generator"]').attr("content")}`);
  // Only count the site's own WordPress assets: linking to an image on someone else's WordPress site isn't a signal.
  {
    const host = (() => {
      try {
        return new URL(pageUrl).host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      } catch {
        return "";
      }
    })();
    const ownWp = new RegExp(`(?:src|href)=["'](?:(?:https?:)?//${host})?/wp-(?:content|includes|json)/`, "i");
    if (ownWp.test(html) || /<link[^>]+rel=["']https:\/\/api\.w\.org\//i.test(html)) frameworkHints.push("WordPress");
  }
  if (html.includes("cdn.shopify.com")) frameworkHints.push("Shopify");

  const semantic = {
    main: $("main, [role='main']").length,
    article: $("article").length,
    nav: $("nav, [role='navigation']").length,
    header: $("header").length,
    footer: $("footer").length,
    section: $("section").length,
    aside: $("aside").length,
  };
  const hasNoscript = $("noscript").length > 0;
  const iframes = $("iframe").length;
  const lists = $("ul, ol").length;
  const tables = $("table").length;

  // Forms: inputs lacking an associated label / aria-label
  let formsWithoutLabels = 0;
  $("input, select, textarea").each((_, el) => {
    const $el = $(el);
    const type = ($el.attr("type") ?? "text").toLowerCase();
    if (["hidden", "submit", "button", "reset", "image"].includes(type)) return;
    // Hidden from assistive tech and keyboard (e.g. UI-library "bubble" inputs mirroring a labelled control).
    if ($el.attr("aria-hidden") === "true" && $el.attr("tabindex") === "-1") return;
    if ($el.is("[disabled][aria-hidden='true']")) return;
    const id = $el.attr("id");
    const labelled =
      $el.attr("aria-label") || $el.attr("aria-labelledby") || $el.attr("title") || $el.parents("label").length > 0 || (id && $(`label[for="${cssEscape(id)}"]`).length > 0);
    if (!labelled) formsWithoutLabels++;
  });

  // --- main text (strip chrome)
  const $text = load(html);
  $text("script, style, noscript, template, svg, iframe, canvas").remove();
  const mainEl = $text("main, [role='main'], article").first();
  const textRoot = mainEl.length ? mainEl : $text("body");
  const chromeless = textRoot.clone();
  if (!mainEl.length) chromeless.find("nav, header, footer, aside, [role='navigation'], [role='banner'], [role='contentinfo']").remove();
  const text = collapseWs(blockText($text, chromeless));
  const allBodyText = collapseWs(blockText($text, $text("body")));
  const words = tokenize(text);
  const paragraphs = $text("p")
    .map((_, el) => collapseWs($text(el).text()))
    .get()
    .filter((p) => p.length > 40);
  const questionHeadings = headings.filter((h) => h.level >= 2 && /\?$|^(what|how|why|when|where|who|which|can|does|do|is|are|should)\b/i.test(h.text)).length;

  const htmlBytes = utf8Length(html);
  const scriptCount = resources.filter((r) => r.type === "script").length;
  const bodyWords = tokenize(allBodyText).length;
  const likelyClientRendered = bodyWords < 50 && (scriptCount >= 3 || $("#root, #app, #__next, app-root").length > 0);

  const author = metaContent('meta[name="author" i]') ?? og["article:author"] ?? null;

  return {
    url: pageUrl,
    title,
    titleCount: titles.length,
    metaDescription: metaDescriptionEls.length ? collapseWs(metaDescriptionEls.first().attr("content") ?? "") : null,
    metaDescriptionCount: metaDescriptionEls.length,
    metaRobots: robotsParts.length ? robotsParts.join(", ").toLowerCase() : null,
    metaKeywords: metaContent('meta[name="keywords" i]'),
    canonical: canonicalRaw ? abs(canonicalRaw) || null : null,
    canonicalCount: canonicalEls.length,
    canonicalRaw,
    lang: $("html").attr("lang")?.trim() || null,
    charset: $("meta[charset]").attr("charset") ?? (metaContent('meta[http-equiv="content-type" i]')?.match(/charset=([\w-]+)/i)?.[1] ?? null),
    viewport: metaContent('meta[name="viewport" i]'),
    favicon: abs($('link[rel~="icon" i]').first().attr("href")) || null,
    baseHref,
    headings,
    links,
    images,
    og,
    twitter,
    jsonLd,
    microdataTypes,
    rdfaTypes,
    hreflang,
    resources,
    text,
    wordCount: words.length,
    intro: words.slice(0, 120).join(" "),
    htmlBytes,
    textRatio: htmlBytes ? Math.round((utf8Length(allBodyText) / htmlBytes) * 1000) / 10 : 0,
    semantic,
    frameworkHints: uniq(frameworkHints),
    likelyClientRendered,
    mixedContent: uniq(mixedContent),
    hasNoscript,
    formsWithoutLabels,
    iframes,
    paragraphs,
    questionHeadings,
    lists,
    tables,
    author,
    publishedTime: og["article:published_time"] ?? metaContent('meta[itemprop="datePublished"]') ?? $("time[datetime]").first().attr("datetime") ?? null,
    modifiedTime: og["article:modified_time"] ?? og["og:updated_time"] ?? metaContent('meta[itemprop="dateModified"]') ?? null,
    manifest: abs($('link[rel~="manifest" i]').attr("href")) || null,
    themeColor: metaContent('meta[name="theme-color" i]'),
    appleTouchIcon: abs($('link[rel~="apple-touch-icon" i]').attr("href")) || null,
    preconnects: $('link[rel~="preconnect" i]').map((_, el) => $(el).attr("href") ?? "").get(),
    preloads: $('link[rel~="preload" i]').map((_, el) => `${$(el).attr("as") ?? "?"}:${$(el).attr("href") ?? ""}`).get(),
    metaRefresh: metaContent('meta[http-equiv="refresh" i]'),
  };
}

/** Text with whitespace between block elements so words don't fuse ("Title</h1><p>Body" → "Title Body"). */
function blockText($: CheerioAPI, root: ReturnType<CheerioAPI>): string {
  const clone = root.clone();
  clone.find("br").replaceWith(" ");
  clone.find("p, div, li, h1, h2, h3, h4, h5, h6, td, th, section, article, header, footer, blockquote, dd, dt, figcaption, label, button, option").each((_, el) => {
    $(el).prepend(" ").append(" ");
  });
  return clone.text();
}

function collectTypes(data: unknown, out: string[] = []): string[] {
  if (Array.isArray(data)) data.forEach((d) => collectTypes(d, out));
  else if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    const t = o["@type"];
    if (typeof t === "string") out.push(t);
    else if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && out.push(x));
    if (Array.isArray(o["@graph"])) collectTypes(o["@graph"], out);
  }
  return uniq(out);
}

export function uniq<T>(arr: T[]): T[] {
  return [...new Set(arr)];
}

function utf8Length(s: string): number {
  if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(s).length;
  return s.length;
}

function cssEscape(s: string): string {
  return s.replace(/["\\]/g, "\\$&");
}
