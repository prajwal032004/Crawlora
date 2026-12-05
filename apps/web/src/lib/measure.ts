import { checkDns, extractPage, pageSpeedUrl, parsePageSpeed, pool, type AccessibilityMeasurement, type AuditResult, type DnsReport, type Fetcher, type PerformanceMeasurement } from "@sitelens/core";

/** Error with a machine-readable reason so the UI can offer the right next step. */
export class MeasureError extends Error {
  constructor(message: string, readonly reason: "quota" | "key" | "unreachable" | "other") {
    super(message);
  }
}

/** Google PageSpeed Insights — real Lighthouse lab + CrUX field data. Google's shared keyless quota is often exhausted. */
export async function runPageSpeed(url: string, strategy: "mobile" | "desktop", apiKey?: string, signal?: AbortSignal): Promise<PerformanceMeasurement> {
  let res: Response;
  try {
    res = await fetch(pageSpeedUrl(url, strategy, apiKey || undefined), { signal });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new MeasureError("Couldn't reach Google PageSpeed Insights (network error or blocked by an extension).", "unreachable");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (json as { error?: { message?: string } }).error?.message ?? `HTTP ${res.status}`;
    if (res.status === 429 || /quota/i.test(msg))
      throw new MeasureError(
        apiKey
          ? "Your PageSpeed API key has hit its daily quota. Try again tomorrow, or use the Quick speed check / local Lighthouse."
          : "Google's shared free PageSpeed quota is used up for today (this happens to every keyless app). Add your own free API key in Settings — it takes a minute and needs no billing — or use the Quick speed check below.",
        "quota",
      );
    if (res.status === 400 && /api key/i.test(msg)) throw new MeasureError("The PageSpeed API key in Settings is invalid.", "key");
    if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|unreachable/i.test(msg)) throw new MeasureError(`Google's Lighthouse couldn't load the page: ${msg}`, "unreachable");
    throw new MeasureError(`PageSpeed Insights: ${msg}`, "other");
  }
  return parsePageSpeed(json, strategy);
}

export interface QuickSpeedResult {
  url: string;
  fetchedAt: string;
  engine: string;
  responseMs: number;
  status: number;
  htmlBytes: number;
  compressed: boolean | null;
  cacheControl: string | null;
  requests: number;
  totals: { script: number; stylesheet: number; font: number; image: number };
  measuredResources: number;
  renderBlocking: { url: string; type: string; bytes?: number }[];
  largest: { url: string; type: string; bytes: number }[];
}

/**
 * Network-level speed check through the active crawl engine: real response time and real byte
 * weights of the page and its resources. It is NOT a browser measurement (no LCP/CLS/INP).
 */
export async function quickSpeedCheck(fetcher: Fetcher, url: string, audit: AuditResult, signal?: AbortSignal): Promise<QuickSpeedResult> {
  const page = await fetcher.fetch(url, { signal });
  if (page.status === 0) throw new MeasureError(`Couldn't load the page: ${page.error ?? "no response"}`, "unreachable");
  const data = extractPage(page.body, page.finalUrl);
  const external = data.resources.filter((r) => !r.inline && r.url && (r.type === "script" || r.type === "stylesheet" || r.type === "font"));
  const unique = [...new Map(external.map((r) => [r.url, r])).values()].slice(0, 30);
  const sizes = new Map<string, number>();
  await pool(unique, 4, async (r) => {
    if (signal?.aborted) return;
    const res = await fetcher.fetch(r.url, { signal }).catch(() => null);
    if (res && res.status >= 200 && res.status < 400) sizes.set(r.url, res.bytes);
  });
  const imgChecks = new Map(audit.crawl.imageChecks.map((c) => [c.url, c.bytes]));
  const images = [...new Set(data.images.map((i) => i.url).filter(Boolean))];
  const totals = { script: 0, stylesheet: 0, font: 0, image: 0 };
  const all: { url: string; type: string; bytes: number }[] = [];
  for (const r of unique) {
    const b = sizes.get(r.url);
    if (b === undefined) continue;
    totals[r.type as "script" | "stylesheet" | "font"] += b;
    all.push({ url: r.url, type: r.type, bytes: b });
  }
  for (const u of images) {
    const b = imgChecks.get(u);
    if (b === undefined) continue;
    totals.image += b;
    all.push({ url: u, type: "image", bytes: b });
  }
  const enc = page.headers["content-encoding"];
  return {
    url: page.finalUrl,
    fetchedAt: new Date().toISOString(),
    engine: fetcher.name,
    responseMs: page.timingMs,
    status: page.status,
    htmlBytes: page.bytes,
    compressed: page.headersComplete ? Boolean(enc && /br|gzip|zstd|deflate/i.test(enc)) : null,
    cacheControl: page.headers["cache-control"] ?? null,
    requests: 1 + external.length + images.length,
    totals,
    measuredResources: sizes.size + images.filter((u) => imgChecks.get(u) !== undefined).length,
    renderBlocking: data.resources
      .filter((r) => r.inHead && !r.inline && ((r.type === "script" && !r.async && !r.defer && !r.module) || r.type === "stylesheet"))
      .map((r) => ({ url: r.url, type: r.type, bytes: sizes.get(r.url) })),
    largest: all.sort((a, b) => b.bytes - a.bytes).slice(0, 6),
  };
}

export async function companionLighthouse(base: string, url: string, strategy: "mobile" | "desktop"): Promise<PerformanceMeasurement> {
  const res = await fetch(`${base}/lighthouse`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, strategy }) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "Lighthouse failed");
  return json as PerformanceMeasurement;
}

export async function companionAxe(base: string, url: string): Promise<AccessibilityMeasurement> {
  const res = await fetch(`${base}/axe`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error ?? "axe failed");
  return json as AccessibilityMeasurement;
}

export async function runDns(hostname: string): Promise<DnsReport> {
  return checkDns(hostname);
}

/**
 * Run axe-core against the page's static HTML inside a sandboxed iframe.
 * - Site scripts are stripped; the iframe is sandboxed with allow-scripts only (opaque origin),
 *   so the page cannot touch this app. A strict CSP limits script execution to our injected axe.
 * - External CSS still loads via <base href>, so colour-contrast is approximately evaluated.
 * Results are labelled "static-html": they are a real axe scan, but not of the JS-rendered page.
 */
export async function axeStatic(html: string, pageUrl: string, timeoutMs = 25_000): Promise<AccessibilityMeasurement> {
  const axeSource = await (await fetch("/axe.min.js")).text();
  const nonce = Math.random().toString(36).slice(2);
  const cleaned = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, "")
    .replace(/<meta[^>]+http-equiv=["']?(refresh|content-security-policy)["']?[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(".*?"|'.*?'|[^\s>]+)/gi, "");
  const inject = `<base href="${pageUrl.replace(/"/g, "&quot;")}"><meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'; frame-src 'none'; object-src 'none'">`;
  const runner = `<script nonce="${nonce}">${axeSource}</script><script nonce="${nonce}">
window.addEventListener('load', function(){ setTimeout(function(){
  axe.run(document, { resultTypes: ['violations'], runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } })
   .then(function(r){ parent.postMessage({ __sitelensAxe: true, ok: true, result: { violations: r.violations.map(function(v){ return { id: v.id, impact: v.impact, help: v.help, description: v.description, helpUrl: v.helpUrl, tags: v.tags, nodes: v.nodes.slice(0,10).map(function(n){ return { target: n.target.join(' '), html: n.html.slice(0,300), summary: n.failureSummary }; }) }; }), passes: r.passes.length, incomplete: r.incomplete.length } }, '*'); })
   .catch(function(e){ parent.postMessage({ __sitelensAxe: true, ok: false, error: String(e) }, '*'); });
 }, 300); });
</script>`;
  let doc = /<head[^>]*>/i.test(cleaned) ? cleaned.replace(/<head[^>]*>/i, (m) => `${m}${inject}`) : `<head>${inject}</head>${cleaned}`;
  doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `${runner}</body>`) : doc + runner;

  return new Promise((resolve, reject) => {
    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.setAttribute("aria-hidden", "true");
    iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:1280px;height:900px;border:0;visibility:hidden";
    const cleanup = () => {
      window.removeEventListener("message", onMsg);
      clearTimeout(timer);
      iframe.remove();
    };
    const onMsg = (e: MessageEvent) => {
      if (e.source !== iframe.contentWindow || !e.data?.__sitelensAxe) return;
      cleanup();
      if (!e.data.ok) return reject(new Error(e.data.error));
      resolve({ url: pageUrl, source: "axe-core", mode: "static-html", fetchedAt: new Date().toISOString(), ...e.data.result });
    };
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("axe-core scan timed out"));
    }, timeoutMs);
    window.addEventListener("message", onMsg);
    iframe.srcdoc = doc;
    document.body.appendChild(iframe);
  });
}
