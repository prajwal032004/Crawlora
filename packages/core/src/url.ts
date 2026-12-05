/** URL utilities shared by crawler, extractor and rules. */

const TRACKING_PARAMS = /^(utm_[a-z]+|gclid|fbclid|msclkid|mc_cid|mc_eid|_ga|_gl|yclid|igshid|ref_src)$/i;

export function safeUrl(input: string, base?: string): URL | null {
  try {
    return base ? new URL(input, base) : new URL(input);
  } catch {
    return null;
  }
}

/**
 * Normalise a URL for de-duplication: lowercase host, drop fragment, drop default ports,
 * strip common tracking parameters and sort the remaining query string.
 * The path's trailing slash is preserved because `/a` and `/a/` are distinct URLs.
 */
export function normalizeUrl(input: string, base?: string): string | null {
  const u = safeUrl(input.trim(), base);
  if (!u) return null;
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  u.hash = "";
  u.hostname = u.hostname.toLowerCase();
  if ((u.protocol === "http:" && u.port === "80") || (u.protocol === "https:" && u.port === "443")) u.port = "";
  const params = [...u.searchParams.entries()].filter(([k]) => !TRACKING_PARAMS.test(k));
  params.sort(([a], [b]) => a.localeCompare(b));
  u.search = "";
  for (const [k, v] of params) u.searchParams.append(k, v);
  if (!u.pathname) u.pathname = "/";
  return u.toString();
}

/** Accepts user input like "example.com" and returns a full https URL. */
export function coerceStartUrl(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = `https://${s}`;
  const u = safeUrl(s);
  if (!u || (u.protocol !== "http:" && u.protocol !== "https:") || !u.hostname.includes(".") && u.hostname !== "localhost") return null;
  return normalizeUrl(u.toString());
}

/** Registrable-ish host comparison: treats www. and apex as the same site. */
export function siteKey(host: string): string {
  return host.toLowerCase().replace(/^www\./, "");
}

export function isSameSite(a: string, b: string): boolean {
  const ua = safeUrl(a);
  const ub = safeUrl(b);
  if (!ua || !ub) return false;
  return siteKey(ua.hostname) === siteKey(ub.hostname);
}

const NON_HTML_EXT = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|bmp|tiff?|mp4|webm|mov|avi|mp3|wav|ogg|flac|zip|rar|7z|gz|tar|dmg|exe|msi|apk|docx?|xlsx?|pptx?|csv|json|xml|txt|css|js|mjs|map|woff2?|ttf|otf|eot|rss|atom)$/i;

export function looksLikeHtmlUrl(url: string): boolean {
  const u = safeUrl(url);
  if (!u) return false;
  return !NON_HTML_EXT.test(u.pathname);
}

export function urlDepth(url: string): number {
  const u = safeUrl(url);
  if (!u) return 0;
  return u.pathname.split("/").filter(Boolean).length;
}

export function shortHash(s: string): string {
  // FNV-1a 32-bit — deterministic, fast, good enough for finding IDs.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

export function pathOf(url: string): string {
  const u = safeUrl(url);
  return u ? u.pathname + u.search : url;
}
