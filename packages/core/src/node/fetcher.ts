import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import zlib from "node:zlib";
import { DEFAULT_USER_AGENT, failedResult, type Fetcher, type FetchOptions } from "../fetcher.js";
import type { FetchResult, RedirectHop } from "../types.js";
import { blockedIpReason, validateTargetUrl, type UrlPolicy } from "./ssrf.js";

export interface NodeFetcherOptions extends UrlPolicy {
  userAgent?: string;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  name?: string;
}

/**
 * A server-side fetcher with SSRF protection:
 * - only http(s), allowed ports, no credentials
 * - every DNS answer is validated *at connect time* (defeats DNS rebinding)
 * - redirects followed manually, each hop re-validated
 * - body size cap + timeout, gzip/brotli/deflate decoding
 */
export function createNodeFetcher(opts: NodeFetcherOptions = {}): Fetcher {
  const ua = opts.userAgent ?? DEFAULT_USER_AGENT;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  const maxRedirects = opts.maxRedirects ?? 10;
  const defaultMax = opts.maxBytes ?? 5_000_000;

  const guardedLookup: LookupFunction = (hostname, options, callback) => {
    dnsLookup(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return (callback as (e: Error | null, a: string, f: number) => void)(err, "", 4);
      const list = (addresses as unknown as LookupAddress[]) ?? [];
      if (!opts.allowPrivate) {
        for (const a of list) {
          const reason = blockedIpReason(a.address);
          if (reason) {
            const e = new Error(`SSRF protection: ${hostname} resolves to ${a.address} (${reason})`) as NodeJS.ErrnoException;
            e.code = "ESSRF";
            return (callback as (e: Error | null, a: string, f: number) => void)(e, "", 4);
          }
        }
      }
      if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
      const first = list[0];
      if (!first) return (callback as (e: Error | null, a: string, f: number) => void)(new Error(`No address for ${hostname}`), "", 4);
      (callback as (e: null, a: string, f: number) => void)(null, first.address, first.family);
    });
  };

  const once = (url: URL, method: string, accept: string, maxBytes: number, signal?: AbortSignal) =>
    new Promise<{ status: number; headers: Record<string, string>; body: Buffer; truncated: boolean; ttfb: number }>((resolve, reject) => {
      const lib = url.protocol === "https:" ? https : http;
      const started = Date.now();
      const req = lib.request(
        url,
        {
          method,
          lookup: guardedLookup,
          headers: { "user-agent": ua, accept, "accept-encoding": "gzip, deflate, br", "accept-language": "en;q=0.9, *;q=0.5" },
          timeout: timeoutMs,
          signal,
        },
        (res) => {
          const ttfb = Date.now() - started;
          const headers: Record<string, string> = {};
          for (const [k, v] of Object.entries(res.headers)) {
            if (v === undefined) continue;
            headers[k.toLowerCase()] = Array.isArray(v) ? v.join(k.toLowerCase() === "set-cookie" ? "\n" : ", ") : String(v);
          }
          const status = res.statusCode ?? 0;
          if (method === "HEAD" || (status >= 300 && status < 400 && headers.location)) {
            res.resume();
            return resolve({ status, headers, body: Buffer.alloc(0), truncated: false, ttfb });
          }
          const enc = (headers["content-encoding"] ?? "").toLowerCase();
          let stream: NodeJS.ReadableStream = res;
          if (enc.includes("br")) stream = res.pipe(zlib.createBrotliDecompress());
          else if (enc.includes("gzip")) stream = res.pipe(zlib.createGunzip());
          else if (enc.includes("deflate")) stream = res.pipe(zlib.createInflate());
          const chunks: Buffer[] = [];
          let size = 0;
          let truncated = false;
          stream.on("data", (c: Buffer) => {
            if (truncated) return;
            size += c.length;
            if (size > maxBytes) {
              truncated = true;
              chunks.push(c.subarray(0, c.length - (size - maxBytes)));
              res.destroy();
              resolve({ status, headers, body: Buffer.concat(chunks), truncated, ttfb });
              return;
            }
            chunks.push(c);
          });
          stream.on("end", () => resolve({ status, headers, body: Buffer.concat(chunks), truncated, ttfb }));
          stream.on("error", (e) => (truncated ? undefined : reject(e)));
        },
      );
      req.on("timeout", () => req.destroy(new Error(`Timeout after ${timeoutMs} ms`)));
      req.on("error", reject);
      req.end();
    });

  return {
    name: opts.name ?? "node",
    fullAccess: true,
    async fetch(input: string, options: FetchOptions = {}): Promise<FetchResult> {
      const started = Date.now();
      let method = options.method ?? "GET";
      const accept = options.accept ?? "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8";
      const redirects: RedirectHop[] = [];
      let current = input;
      try {
        for (let hop = 0; hop <= maxRedirects; hop++) {
          const v = validateTargetUrl(current, opts);
          if (!v.ok) return { ...failedResult(input, v.reason, Date.now() - started), redirects };
          const r = await once(v.url, method, accept, options.maxBytes ?? defaultMax, options.signal);
          if (r.status >= 300 && r.status < 400 && r.headers.location) {
            const next = new URL(r.headers.location, v.url).toString();
            redirects.push({ url: current, status: r.status, location: next });
            if (r.status === 303) method = "GET";
            current = next;
            continue;
          }
          const contentType = r.headers["content-type"] ?? "";
          const charset = contentType.match(/charset=([\w-]+)/i)?.[1]?.toLowerCase();
          let body: string;
          try {
            body = new TextDecoder(charset && charset !== "utf8" ? charset : "utf-8").decode(r.body);
          } catch {
            body = r.body.toString("utf8");
          }
          return {
            requestedUrl: input,
            finalUrl: current,
            status: r.status,
            ok: r.status >= 200 && r.status < 300,
            headers: r.headers,
            body,
            contentType,
            bytes: r.body.length,
            redirects,
            timingMs: r.ttfb,
            headersComplete: true,
            truncated: r.truncated,
          };
        }
        return { ...failedResult(input, `Too many redirects (> ${maxRedirects})`, Date.now() - started), redirects };
      } catch (e) {
        const err = e as NodeJS.ErrnoException;
        if (err.name === "AbortError") throw err;
        return { ...failedResult(input, err.code ? `${err.code}: ${err.message}` : err.message, Date.now() - started), redirects, finalUrl: current };
      }
    },
  };
}
