import { checkDns, pageSpeedUrl, parsePageSpeed, type AccessibilityMeasurement, type DnsReport, type PerformanceMeasurement } from "@sitelens/core";

/** Google PageSpeed Insights — free, keyless at low volume, returns real Lighthouse lab + CrUX field data. */
export async function runPageSpeed(url: string, strategy: "mobile" | "desktop", apiKey?: string, signal?: AbortSignal): Promise<PerformanceMeasurement> {
  const res = await fetch(pageSpeedUrl(url, strategy, apiKey || undefined), { signal });
  const json = await res.json();
  if (!res.ok) throw new Error((json as { error?: { message?: string } }).error?.message ?? `PageSpeed Insights HTTP ${res.status}`);
  return parsePageSpeed(json, strategy);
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
