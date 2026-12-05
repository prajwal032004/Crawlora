import { extractPage } from "./extract.js";
import type { Fetcher } from "./fetcher.js";
import { ROBOTS_TOKEN } from "./fetcher.js";
import { crawlDelayFor, isAllowed, parseRobots, type ParsedRobots } from "./robots.js";
import { parseSitemap } from "./sitemap.js";
import type { CrawledPage, CrawlResult, ImageCheck, LinkCheck, RobotsInfo, SitemapInfo } from "./types.js";
import { isSameSite, looksLikeHtmlUrl, normalizeUrl, safeUrl } from "./url.js";

export interface CrawlOptions {
  maxPages?: number;
  maxDepth?: number;
  concurrency?: number;
  /** Minimum delay between request starts, in ms. robots.txt Crawl-delay raises it (capped at 10 s). */
  delayMs?: number;
  respectRobots?: boolean;
  useSitemap?: boolean;
  checkExternalLinks?: boolean;
  maxExternalChecks?: number;
  checkImages?: boolean;
  maxImageChecks?: number;
  /** Restrict crawling to URLs whose path starts with this prefix. */
  pathPrefix?: string;
  signal?: AbortSignal;
  onProgress?: (e: CrawlProgress) => void;
}

export interface CrawlProgress {
  phase: "robots" | "sitemap" | "crawl" | "links" | "images" | "done";
  crawled: number;
  queued: number;
  total: number;
  current?: string;
  message: string;
  page?: CrawledPage;
}

const MAX_SITEMAP_FILES = 10;
const MAX_SITEMAP_URLS = 10000;

export async function crawlSite(startInput: string, fetcher: Fetcher, opts: CrawlOptions = {}): Promise<CrawlResult> {
  const o = {
    maxPages: opts.maxPages ?? 50,
    maxDepth: opts.maxDepth ?? 5,
    concurrency: Math.max(1, Math.min(opts.concurrency ?? 4, 10)),
    delayMs: opts.delayMs ?? 150,
    respectRobots: opts.respectRobots ?? true,
    useSitemap: opts.useSitemap ?? true,
    checkExternalLinks: opts.checkExternalLinks ?? fetcher.fullAccess,
    maxExternalChecks: opts.maxExternalChecks ?? 100,
    checkImages: opts.checkImages ?? true,
    maxImageChecks: opts.maxImageChecks ?? 150,
  };
  const startUrl = normalizeUrl(startInput);
  if (!startUrl) throw new Error(`Invalid URL: ${startInput}`);
  const signal = opts.signal;
  const notes: string[] = [];
  const startedAt = new Date().toISOString();
  const emit = (e: Omit<CrawlProgress, "total">) => opts.onProgress?.({ ...e, total: o.maxPages });

  // Politeness throttle per host: each server sees at most one request start per `delay` ms,
  // while checks against many different hosts (outbound links, CDNs) proceed in parallel.
  const nextSlot = new Map<string, number>();
  let delay = o.delayMs;
  const throttle = async (url: string) => {
    const host = safeUrl(url)?.host ?? "";
    const now = Date.now();
    const slot = nextSlot.get(host) ?? 0;
    const wait = Math.max(0, slot - now);
    nextSlot.set(host, Math.max(now, slot) + delay);
    if (wait > 0) await sleep(wait, signal);
  };
  const doFetch = async (url: string, method: "GET" | "HEAD" = "GET", accept?: string) => {
    throwIfAborted(signal);
    await throttle(url);
    return fetcher.fetch(url, { method, accept, signal, maxBytes: 5_000_000 });
  };

  // ---- Resolve the canonical origin by fetching the start URL first (follows http→https, apex→www).
  emit({ phase: "robots", crawled: 0, queued: 1, message: "Resolving start URL" });
  const first = await doFetch(startUrl);
  const resolvedStart = first.status > 0 ? normalizeUrl(first.finalUrl) ?? startUrl : startUrl;
  const origin = new URL(resolvedStart).origin;
  if (first.error) notes.push(`Start URL fetch error: ${first.error}`);

  // ---- robots.txt
  emit({ phase: "robots", crawled: 0, queued: 1, message: "Reading robots.txt" });
  const robotsUrl = `${origin}/robots.txt`;
  const robotsRes = await doFetch(robotsUrl, "GET", "text/plain");
  const robotsFound = robotsRes.status >= 200 && robotsRes.status < 300 && !/text\/html/i.test(robotsRes.contentType);
  const robots: RobotsInfo = {
    url: robotsUrl,
    found: robotsFound,
    status: robotsRes.status,
    raw: robotsFound ? robotsRes.body.slice(0, 200_000) : "",
    sitemaps: [],
    error: robotsRes.error,
  };
  const parsedRobots: ParsedRobots = parseRobots(robots.raw);
  robots.sitemaps = parsedRobots.sitemaps;
  const crawlDelay = crawlDelayFor(parsedRobots, ROBOTS_TOKEN);
  if (crawlDelay) {
    delay = Math.max(delay, Math.min(crawlDelay, 10) * 1000);
    notes.push(`Honouring robots.txt Crawl-delay of ${crawlDelay}s${crawlDelay > 10 ? " (capped at 10s)" : ""}.`);
  }
  // RFC 9309: a 5xx on robots.txt means "assume complete disallow".
  const robotsUnreachable = robotsRes.status >= 500;
  if (robotsUnreachable && o.respectRobots) notes.push("robots.txt returned a server error; per RFC 9309 the crawl was limited to the start URL.");
  const allowed = (url: string) => {
    if (!o.respectRobots) return true;
    if (robotsUnreachable) return url === resolvedStart;
    return isAllowed(parsedRobots, url, ROBOTS_TOKEN).allowed;
  };

  // ---- sitemaps
  const sitemap: SitemapInfo = { urls: [], sources: [], lastmodCount: 0 };
  if (o.useSitemap) {
    emit({ phase: "sitemap", crawled: 0, queued: 1, message: "Reading XML sitemaps" });
    const queue = robots.sitemaps.length ? [...robots.sitemaps] : [`${origin}/sitemap.xml`];
    const seen = new Set<string>();
    const urlSet = new Set<string>();
    while (queue.length && sitemap.sources.length < MAX_SITEMAP_FILES && urlSet.size < MAX_SITEMAP_URLS) {
      const smUrl = queue.shift()!;
      if (seen.has(smUrl)) continue;
      seen.add(smUrl);
      if (/\.gz($|\?)/i.test(smUrl)) {
        sitemap.sources.push({ url: smUrl, status: 0, urls: 0, isIndex: false, error: "Gzipped sitemaps are not supported in this engine" });
        continue;
      }
      const res = await doFetch(smUrl, "GET", "application/xml,text/xml;q=0.9,*/*;q=0.5");
      if (res.status !== 200 || /text\/html/i.test(res.contentType)) {
        sitemap.sources.push({ url: smUrl, status: res.status, urls: 0, isIndex: false, error: res.error ?? (res.status === 200 ? "Served as HTML, not XML" : `HTTP ${res.status}`) });
        continue;
      }
      const parsed = parseSitemap(res.body);
      sitemap.sources.push({ url: smUrl, status: res.status, urls: parsed.urls.length, isIndex: parsed.isIndex, error: parsed.error });
      queue.push(...parsed.sitemaps);
      for (const u of parsed.urls) {
        const n = normalizeUrl(u.loc);
        if (n && urlSet.size < MAX_SITEMAP_URLS) urlSet.add(n);
        if (u.lastmod) sitemap.lastmodCount++;
      }
    }
    sitemap.urls = [...urlSet];
  }
  const sitemapSet = new Set(sitemap.urls);

  // ---- BFS crawl
  const pages: CrawledPage[] = [];
  const pageMap = new Map<string, CrawledPage>();
  const visited = new Set<string>();
  const inlinks = new Map<string, Set<string>>();
  const firstFoundOn = new Map<string, string>();
  const queue: { url: string; depth: number; fromSitemap: boolean }[] = [];
  const enqueued = new Set<string>();
  const prefix = opts.pathPrefix;
  const inScope = (url: string) => {
    if (!isSameSite(url, origin)) return false;
    if (prefix && !(safeUrl(url)?.pathname ?? "").startsWith(prefix)) return false;
    return true;
  };
  const enqueue = (url: string, depth: number, fromSitemap: boolean) => {
    if (enqueued.has(url) || !inScope(url) || !looksLikeHtmlUrl(url)) return;
    enqueued.add(url);
    queue.push({ url, depth, fromSitemap });
  };
  enqueue(resolvedStart, 0, sitemapSet.has(resolvedStart));
  if (startUrl !== resolvedStart) enqueued.add(startUrl);

  let hitPageLimit = false;
  let sitemapPhaseStarted = false;
  const firstResult = first; // reuse the first response for the start URL

  const processPage = async (item: { url: string; depth: number; fromSitemap: boolean }) => {
    const { url, depth } = item;
    if (!allowed(url)) {
      const blocked: CrawledPage = {
        url,
        finalUrl: url,
        status: 0,
        depth,
        contentType: "",
        redirects: [],
        headers: {},
        headersComplete: false,
        timingMs: 0,
        bytes: 0,
        blockedByRobots: true,
        fromSitemap: sitemapSet.has(url),
        inlinks: 0,
        foundOn: firstFoundOn.get(url),
      };
      pages.push(blocked);
      pageMap.set(url, blocked);
      return;
    }
    const res = url === resolvedStart && firstResult.status > 0 ? firstResult : await doFetch(url);
    const finalUrl = normalizeUrl(res.finalUrl) ?? url;
    const isHtml = /html|xhtml/i.test(res.contentType) || (!res.contentType && /^\s*</.test(res.body));
    const page: CrawledPage = {
      url,
      finalUrl,
      status: res.status,
      depth,
      contentType: res.contentType,
      redirects: url === resolvedStart && startUrl !== resolvedStart ? first.redirects : res.redirects,
      headers: res.headers,
      headersComplete: res.headersComplete,
      timingMs: res.timingMs,
      bytes: res.bytes,
      error: res.error,
      fromSitemap: sitemapSet.has(url),
      inlinks: 0,
      foundOn: firstFoundOn.get(url),
    };
    // If we were redirected to a URL we already crawled, don't extract twice.
    const duplicateTarget = finalUrl !== url && visited.has(finalUrl);
    visited.add(url);
    if (finalUrl !== url) visited.add(finalUrl);
    if (res.status >= 200 && res.status < 300 && isHtml && !duplicateTarget && isSameSite(finalUrl, origin)) {
      page.data = extractPage(res.body, finalUrl);
      for (const link of page.data.links) {
        if (!link.url || !link.internal) continue;
        if (!inlinks.has(link.url)) inlinks.set(link.url, new Set());
        inlinks.get(link.url)!.add(finalUrl);
        if (!firstFoundOn.has(link.url)) firstFoundOn.set(link.url, finalUrl);
        if (depth + 1 <= o.maxDepth) enqueue(link.url, depth + 1, false);
      }
    }
    pages.push(page);
    pageMap.set(url, page);
    emit({ phase: "crawl", crawled: pages.length, queued: queue.length, current: url, message: `${res.status || "ERR"} ${url}`, page });
  };

  // Worker pool
  let active = 0;
  await new Promise<void>((resolve, reject) => {
    const pump = () => {
      if (signal?.aborted) return reject(abortError());
      if (pages.length + active >= o.maxPages) {
        if (queue.length) hitPageLimit = true;
        if (active === 0) return resolve();
        return;
      }
      if (!queue.length && o.useSitemap && !sitemapPhaseStarted && active === 0) {
        // Link graph exhausted: crawl sitemap URLs we never discovered via links (orphan candidates).
        sitemapPhaseStarted = true;
        for (const u of sitemap.urls) enqueue(u, -1, true);
      }
      if (!queue.length) {
        if (active === 0) return resolve();
        return;
      }
      while (queue.length && active < o.concurrency && pages.length + active < o.maxPages) {
        const item = queue.shift()!;
        if (visited.has(item.url)) continue;
        visited.add(item.url);
        active++;
        processPage(item)
          .catch((e) => {
            if (isAbort(e)) throw e;
            notes.push(`Failed to process ${item.url}: ${(e as Error).message}`);
          })
          .then(
            () => {
              active--;
              pump();
            },
            (e) => reject(e),
          );
      }
      if (active === 0 && !queue.length) pump();
    };
    pump();
  });

  for (const p of pages) {
    p.inlinks = inlinks.get(p.url)?.size ?? inlinks.get(p.finalUrl)?.size ?? 0;
  }

  // ---- link checks: internal links pointing to non-crawled targets + external links
  emit({ phase: "links", crawled: pages.length, queued: 0, message: "Checking links" });
  const linkTargets = new Map<string, { internal: boolean; foundOn: Set<string> }>();
  for (const p of pages) {
    if (!p.data) continue;
    for (const l of p.data.links) {
      if (!l.url) continue;
      const t = linkTargets.get(l.url) ?? { internal: l.internal, foundOn: new Set<string>() };
      t.foundOn.add(p.finalUrl);
      linkTargets.set(l.url, t);
    }
  }
  const linkChecks: LinkCheck[] = [];
  const toCheck: { url: string; internal: boolean; foundOn: string[] }[] = [];
  for (const [url, t] of linkTargets) {
    const crawled = pageMap.get(url);
    if (crawled && !crawled.blockedByRobots) {
      linkChecks.push({ url, status: crawled.status, error: crawled.error, foundOn: [...t.foundOn], internal: t.internal, redirectedTo: crawled.finalUrl !== url ? crawled.finalUrl : undefined });
    } else if (t.internal && allowed(url)) {
      toCheck.push({ url, internal: true, foundOn: [...t.foundOn] });
    } else if (!t.internal && o.checkExternalLinks) {
      toCheck.push({ url, internal: false, foundOn: [...t.foundOn] });
    }
  }
  const internalToCheck = toCheck.filter((t) => t.internal).slice(0, 200);
  const externalToCheck = toCheck.filter((t) => !t.internal).slice(0, o.maxExternalChecks);
  if (toCheck.filter((t) => !t.internal).length > o.maxExternalChecks) notes.push(`Only the first ${o.maxExternalChecks} external links were checked.`);
  await pool([...internalToCheck, ...externalToCheck], o.concurrency, async (t) => {
    const res = await headThenGet(doFetch, t.url);
    linkChecks.push({ url: t.url, status: res.status, error: res.error, foundOn: t.foundOn, internal: t.internal, redirectedTo: res.redirects.length ? res.finalUrl : undefined });
  }, signal);

  // ---- image checks
  const imageChecks: ImageCheck[] = [];
  if (o.checkImages) {
    emit({ phase: "images", crawled: pages.length, queued: 0, message: "Checking images" });
    const imgs = new Map<string, Set<string>>();
    for (const p of pages) {
      if (!p.data) continue;
      for (const im of p.data.images) {
        if (!im.url || im.url === "data:") continue;
        if (!imgs.has(im.url)) imgs.set(im.url, new Set());
        imgs.get(im.url)!.add(p.finalUrl);
      }
      const ogImg = p.data.og["og:image"];
      if (ogImg) {
        const n = normalizeUrl(ogImg, p.finalUrl);
        if (n) {
          if (!imgs.has(n)) imgs.set(n, new Set());
          imgs.get(n)!.add(p.finalUrl);
        }
      }
    }
    const list = [...imgs].slice(0, o.maxImageChecks);
    if (imgs.size > o.maxImageChecks) notes.push(`Only the first ${o.maxImageChecks} of ${imgs.size} images were checked.`);
    if (!fetcher.fullAccess) notes.push("Image checks in browser-direct mode may fail on cross-origin images due to CORS; those are reported as unverified, not broken.");
    await pool(list, o.concurrency, async ([url, foundOn]) => {
      const res = await headThenGet(doFetch, url);
      const len = Number(res.headers["content-length"]);
      imageChecks.push({
        url,
        status: res.status,
        contentType: res.contentType,
        bytes: Number.isFinite(len) && len > 0 ? len : res.bytes && res.status === 200 && res.body ? res.bytes : undefined,
        error: res.error,
        foundOn: [...foundOn],
      });
    }, signal);
  }

  // ---- llms.txt / security.txt
  const extraFiles: CrawlResult["extraFiles"] = {};
  const llms = await doFetch(`${origin}/llms.txt`, "GET", "text/plain");
  extraFiles.llmsTxt = { status: llms.status && !/text\/html/i.test(llms.contentType) ? llms.status : llms.status === 200 ? 404 : llms.status, bytes: llms.bytes };
  const sec = await doFetch(`${origin}/.well-known/security.txt`, "GET", "text/plain");
  extraFiles.securityTxt = { status: sec.status === 200 && /text\/html/i.test(sec.contentType) ? 404 : sec.status };

  if (origin.startsWith("https:") && fetcher.fullAccess) {
    const httpUrl = origin.replace(/^https:/, "http:") + "/";
    const h = await doFetch(httpUrl, "HEAD");
    if (h.status > 0) extraFiles.httpCheck = { url: httpUrl, status: h.status, finalUrl: h.finalUrl };
  }

  if (!fetcher.fullAccess) notes.push("Browser-direct mode: only CORS-enabled resources and CORS-safelisted headers are visible. Use the proxy or local companion for a complete audit.");

  emit({ phase: "done", crawled: pages.length, queued: 0, message: "Crawl complete" });
  return {
    startUrl: resolvedStart,
    origin,
    startedAt,
    finishedAt: new Date().toISOString(),
    pages,
    robots,
    sitemap,
    linkChecks,
    imageChecks,
    extraFiles,
    limits: { maxPages: o.maxPages, maxDepth: o.maxDepth, hitPageLimit },
    engine: fetcher.name,
    notes,
  };
}

async function headThenGet(doFetch: (u: string, m?: "GET" | "HEAD") => Promise<import("./types.js").FetchResult>, url: string) {
  const head = await doFetch(url, "HEAD");
  // Many servers mishandle HEAD (405/403/501) — confirm with GET before calling it broken.
  if (head.status === 0 || head.status === 405 || head.status === 403 || head.status === 501 || head.status >= 500) {
    const get = await doFetch(url, "GET");
    if (get.status !== 0 || head.status === 0) return get;
  }
  return head;
}

export async function pool<T>(items: T[], concurrency: number, fn: (item: T) => Promise<void>, signal?: AbortSignal): Promise<void> {
  let i = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (i < items.length) {
      throwIfAborted(signal);
      const item = items[i++]!;
      await fn(item);
    }
  });
  await Promise.all(workers);
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        reject(abortError());
      },
      { once: true },
    );
  });
}

function abortError() {
  const e = new Error("Crawl aborted");
  e.name = "AbortError";
  return e;
}
function isAbort(e: unknown) {
  return e instanceof Error && e.name === "AbortError";
}
function throwIfAborted(signal?: AbortSignal) {
  if (signal?.aborted) throw abortError();
}
