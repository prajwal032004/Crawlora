import { failedResult, type Fetcher, type FetchResult } from "@sitelens/core";

export type EngineKind = "proxy" | "companion" | "direct";

export const ENGINE_INFO: Record<EngineKind, { label: string; description: string }> = {
  proxy: {
    label: "Hosted proxy",
    description: "Pages are fetched by this app's serverless function (SSRF-guarded, rate-limited, robots.txt respected). No JS rendering. Best default.",
  },
  companion: {
    label: "Local companion",
    description: "Runs on your machine via `npx sitelens serve`. Full headers, JavaScript rendering, Lighthouse, axe-core, and localhost sites.",
  },
  direct: {
    label: "Browser only",
    description: "Fetches straight from your browser. Works only for sites that send CORS headers (most do not), and response headers are hidden.",
  },
};

async function postJson<T>(url: string, body: unknown, signal?: AbortSignal): Promise<T> {
  let res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  // Back off politely when the proxy rate-limits us.
  for (let attempt = 0; res.status === 429 && attempt < 3; attempt++) {
    const wait = Math.min(15, Number(res.headers.get("retry-after")) || 3) * 1000;
    await new Promise((r) => setTimeout(r, wait));
    if (signal?.aborted) throw Object.assign(new Error("Aborted"), { name: "AbortError" });
    res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal });
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let msg = text;
    try {
      msg = (JSON.parse(text) as { error?: string }).error ?? text;
    } catch {
      /* not JSON */
    }
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export function createProxyFetcher(endpoint = "/api/fetch"): Fetcher {
  return {
    name: "hosted-proxy",
    fullAccess: true,
    async fetch(url, opts = {}) {
      try {
        return await postJson<FetchResult>(endpoint, { url, method: opts.method ?? "GET", accept: opts.accept }, opts.signal);
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        return failedResult(url, `Proxy: ${(e as Error).message}`);
      }
    },
  };
}

export function createCompanionFetcher(base: string, render = false): Fetcher {
  const root = base.replace(/\/+$/, "");
  return {
    name: render ? "companion-rendered" : "companion",
    fullAccess: true,
    async fetch(url, opts = {}) {
      const isPage = (opts.method ?? "GET") === "GET" && (!opts.accept || opts.accept.includes("text/html"));
      try {
        return await postJson<FetchResult>(`${root}/${render && isPage ? "render" : "fetch"}`, { url, method: opts.method ?? "GET", accept: opts.accept }, opts.signal);
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        return failedResult(url, `Companion: ${(e as Error).message}`);
      }
    },
  };
}

/** Direct browser fetch. Only CORS-enabled responses are readable; opaque failures are reported honestly. */
export function createDirectFetcher(): Fetcher {
  return {
    name: "browser-direct",
    fullAccess: false,
    async fetch(url, opts = {}) {
      const started = performance.now();
      try {
        const res = await fetch(url, { method: opts.method ?? "GET", mode: "cors", redirect: "follow", credentials: "omit", signal: opts.signal, headers: opts.accept ? { accept: opts.accept } : undefined });
        const body = opts.method === "HEAD" ? "" : await res.text();
        const headers: Record<string, string> = {};
        res.headers.forEach((v, k) => (headers[k] = v));
        return {
          requestedUrl: url,
          finalUrl: res.url || url,
          status: res.status,
          ok: res.ok,
          headers,
          body,
          contentType: res.headers.get("content-type") ?? "",
          bytes: body.length,
          redirects: res.redirected ? [{ url, status: 301, location: res.url }] : [],
          timingMs: Math.round(performance.now() - started),
          headersComplete: false,
        };
      } catch (e) {
        if ((e as Error).name === "AbortError") throw e;
        return failedResult(url, "Blocked by CORS or network error (browser-only mode cannot read this resource)", Math.round(performance.now() - started));
      }
    },
  };
}

export interface CompanionHealth {
  ok: boolean;
  version: string;
  allowPrivate: boolean;
  capabilities: { fetch: boolean; render: boolean; axe: boolean; lighthouse: boolean; dns: boolean };
}

export async function checkCompanion(base: string): Promise<CompanionHealth | null> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`${base.replace(/\/+$/, "")}/health`, { signal: ctrl.signal });
    clearTimeout(t);
    return res.ok ? ((await res.json()) as CompanionHealth) : null;
  } catch {
    return null;
  }
}
