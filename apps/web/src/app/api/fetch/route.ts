import { createNodeFetcher } from "@sitelens/core/node";
import { failedResult } from "@sitelens/core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/**
 * SSRF-guarded fetch proxy used by the web app's "Hosted proxy" engine.
 * - Private/reserved IPs blocked at DNS-connect time (no rebinding), allowed ports only
 * - Manual redirects re-validated per hop, 3 MB body cap, 15 s timeout
 * - Per-IP token bucket (best effort per serverless instance)
 * - Same-origin only (no CORS headers are sent), so other sites can't use it as an open proxy
 */
const fetcher = createNodeFetcher({ name: "hosted-proxy", timeoutMs: 15_000, maxBytes: 3_000_000 });

// A 50-page audit needs ~250 requests (pages, robots, sitemaps, link & image checks).
const RATE = { capacity: 400, refillPerSec: 5 };
const buckets = new Map<string, { tokens: number; ts: number }>();
function allow(ip: string): boolean {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: RATE.capacity, ts: now };
  b.tokens = Math.min(RATE.capacity, b.tokens + ((now - b.ts) / 1000) * RATE.refillPerSec);
  b.ts = now;
  if (b.tokens < 1) {
    buckets.set(ip, b);
    return false;
  }
  b.tokens -= 1;
  buckets.set(ip, b);
  if (buckets.size > 5000) buckets.clear();
  return true;
}

export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: "Cross-origin use of the proxy is not allowed" }, { status: 403 });
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? req.headers.get("x-real-ip") ?? "local";
  if (!allow(ip)) return Response.json({ error: "Rate limit reached — slow down or use the local companion for large crawls" }, { status: 429, headers: { "retry-after": "5" } });

  let body: { url?: unknown; method?: unknown; accept?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const url = typeof body.url === "string" ? body.url : "";
  if (!url || url.length > 4096) return Response.json({ error: "Missing or invalid url" }, { status: 400 });
  const method = body.method === "HEAD" ? "HEAD" : "GET";
  try {
    const result = await fetcher.fetch(url, { method, accept: typeof body.accept === "string" ? body.accept.slice(0, 200) : undefined, signal: req.signal });
    return Response.json(result, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return Response.json(failedResult(url, (e as Error).message), { headers: { "cache-control": "no-store" } });
  }
}
