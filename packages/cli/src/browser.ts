/**
 * Optional heavy integrations, loaded lazily so the base CLI stays light:
 *   - Playwright rendered crawling (JavaScript execution)
 *   - axe-core accessibility scans on rendered pages
 *   - Lighthouse performance audits
 */
import { lookup } from "node:dns/promises";
import type { AccessibilityMeasurement, Fetcher, FetchResult, PerformanceMeasurement } from "@sitelens/core";
import { parseLighthouse } from "@sitelens/core";
import { blockedIpReason } from "@sitelens/core/node";

type PW = typeof import("playwright");
type Browser = import("playwright").Browser;

const INSTALL_HINT = "Install the optional browser tooling: npm i -D playwright @axe-core/playwright lighthouse chrome-launcher && npx playwright install chromium";

export async function loadPlaywright(): Promise<PW> {
  try {
    return (await import("playwright")) as PW;
  } catch {
    throw new Error(`Playwright is not installed. ${INSTALL_HINT}`);
  }
}

let browserPromise: Promise<Browser> | null = null;
export async function getBrowser(): Promise<Browser> {
  if (!browserPromise) {
    browserPromise = loadPlaywright().then((pw) => pw.chromium.launch({ headless: true }));
  }
  return browserPromise;
}
export async function closeBrowser() {
  if (browserPromise) {
    const b = await browserPromise.catch(() => null);
    browserPromise = null;
    await b?.close();
  }
}

async function hostAllowed(url: string, allowPrivate: boolean): Promise<boolean> {
  if (allowPrivate) return true;
  try {
    const u = new URL(url);
    if (!/^https?:$/.test(u.protocol)) return u.protocol === "data:" || u.protocol === "blob:";
    const addrs = await lookup(u.hostname, { all: true });
    return addrs.every((a) => !blockedIpReason(a.address));
  } catch {
    return false;
  }
}

async function guardedPage(allowPrivate: boolean, userAgent?: string) {
  const browser = await getBrowser();
  const context = await browser.newContext({ userAgent, viewport: { width: 1366, height: 900 } });
  // Block requests (including subresources) to private networks unless explicitly allowed.
  await context.route("**/*", async (route) => {
    if (await hostAllowed(route.request().url(), allowPrivate)) return route.continue();
    return route.abort("blockedbyclient");
  });
  return { context, page: await context.newPage() };
}

/** A fetcher that renders HTML pages in Chromium and delegates everything else to a base fetcher. */
export function createRenderFetcher(base: Fetcher, opts: { allowPrivate?: boolean; timeoutMs?: number } = {}): Fetcher {
  return {
    name: "playwright-rendered",
    fullAccess: true,
    async fetch(url, options = {}) {
      if ((options.method ?? "GET") !== "GET" || (options.accept && !options.accept.includes("text/html"))) return base.fetch(url, options);
      const head = await base.fetch(url, { ...options, method: "GET" });
      if (!/html/i.test(head.contentType) || head.status !== 200) return head;
      return renderPage(url, head, opts);
    },
  };
}

export async function renderPage(url: string, fallback: FetchResult, opts: { allowPrivate?: boolean; timeoutMs?: number } = {}): Promise<FetchResult> {
  const started = Date.now();
  const { context, page } = await guardedPage(!!opts.allowPrivate);
  try {
    const res = await page.goto(url, { waitUntil: "networkidle", timeout: opts.timeoutMs ?? 30_000 }).catch(async () => page.waitForLoadState("domcontentloaded").then(() => null));
    const html = await page.content();
    return {
      ...fallback,
      finalUrl: page.url() || fallback.finalUrl,
      status: res?.status() ?? fallback.status,
      body: html,
      bytes: Buffer.byteLength(html),
      timingMs: fallback.timingMs,
      headers: fallback.headers,
    };
  } catch (e) {
    return { ...fallback, error: `Render failed: ${(e as Error).message}`, timingMs: Date.now() - started };
  } finally {
    await context.close();
  }
}

export async function runAxe(url: string, opts: { allowPrivate?: boolean } = {}): Promise<AccessibilityMeasurement> {
  let AxeBuilder: typeof import("@axe-core/playwright").default;
  try {
    AxeBuilder = (await import("@axe-core/playwright")).default;
  } catch {
    throw new Error(`@axe-core/playwright is not installed. ${INSTALL_HINT}`);
  }
  const { context, page } = await guardedPage(!!opts.allowPrivate);
  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30_000 }).catch(() => page.waitForLoadState("domcontentloaded"));
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"]).analyze();
    return {
      url,
      source: "axe-core",
      mode: "rendered",
      fetchedAt: new Date().toISOString(),
      violations: r.violations.map((v) => ({
        id: v.id,
        impact: (v.impact ?? null) as AccessibilityMeasurement["violations"][number]["impact"],
        help: v.help,
        description: v.description,
        helpUrl: v.helpUrl,
        tags: v.tags,
        nodes: v.nodes.slice(0, 10).map((n) => ({ target: n.target.join(" "), html: n.html, summary: n.failureSummary })),
      })),
      passes: r.passes.length,
      incomplete: r.incomplete.length,
    };
  } finally {
    await context.close();
  }
}

export async function runLighthouse(url: string, strategy: "mobile" | "desktop" = "mobile"): Promise<PerformanceMeasurement> {
  let lighthouse: (url: string, flags: Record<string, unknown>, config?: unknown) => Promise<{ lhr: unknown } | undefined>;
  let chromeLauncher: typeof import("chrome-launcher");
  let desktopConfig: unknown;
  try {
    lighthouse = (await import("lighthouse")).default as unknown as typeof lighthouse;
    chromeLauncher = await import("chrome-launcher");
    if (strategy === "desktop") desktopConfig = (await import("lighthouse/core/config/desktop-config.js" as string)).default;
  } catch {
    throw new Error(`Lighthouse is not installed. ${INSTALL_HINT}`);
  }
  let chromePath: string | undefined = process.env.CHROME_PATH;
  if (!chromePath) {
    try {
      chromePath = (await loadPlaywright()).chromium.executablePath();
    } catch {
      /* fall back to system Chrome */
    }
  }
  const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"] });
  try {
    const result = await lighthouse(url, { port: chrome.port, output: "json", logLevel: "error", onlyCategories: ["performance"] }, desktopConfig);
    if (!result) throw new Error("Lighthouse returned no result");
    return parseLighthouse(result.lhr as Parameters<typeof parseLighthouse>[0], "lighthouse", strategy);
  } finally {
    await chrome.kill();
  }
}
