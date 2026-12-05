import type { FetchResult } from "./types.js";

export interface FetchOptions {
  method?: "GET" | "HEAD";
  accept?: string;
  signal?: AbortSignal;
  /** Bodies larger than this are truncated. */
  maxBytes?: number;
}

/**
 * Abstraction over "how we reach the network". Implementations:
 * - NodeFetcher (CLI / companion / server proxy) — full headers, manual redirects, SSRF guard
 * - ProxyFetcher (web app → /api/fetch) — server-side fetch, full headers
 * - DirectFetcher (web app → site) — only works on CORS-enabled sites, limited headers
 */
export interface Fetcher {
  readonly name: string;
  /** Whether this fetcher can read arbitrary cross-origin responses and all headers. */
  readonly fullAccess: boolean;
  fetch(url: string, options?: FetchOptions): Promise<FetchResult>;
}

export function failedResult(url: string, error: string, timingMs = 0): FetchResult {
  return {
    requestedUrl: url,
    finalUrl: url,
    status: 0,
    ok: false,
    headers: {},
    body: "",
    contentType: "",
    bytes: 0,
    redirects: [],
    timingMs,
    error,
    headersComplete: false,
  };
}

export const DEFAULT_USER_AGENT = "Mozilla/5.0 (compatible; SiteLensBot/0.1; +https://github.com/prajwal032004/Crawlora)";
export const ROBOTS_TOKEN = "SiteLensBot";
