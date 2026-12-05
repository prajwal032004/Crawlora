"use client";
import { coerceStartUrl, crawlSite, runAudit, type AuditResult, type CrawlProgress, type Fetcher } from "@sitelens/core";
import { createCompanionFetcher, createDirectFetcher, createProxyFetcher } from "./fetchers";
import { runDns } from "./measure";
import type { Settings } from "./store";

export function fetcherFor(settings: Settings): Fetcher {
  if (settings.engine === "companion") return createCompanionFetcher(settings.companionUrl, settings.renderJs);
  if (settings.engine === "direct") return createDirectFetcher();
  return createProxyFetcher();
}

export interface RunOptions {
  settings: Settings;
  signal?: AbortSignal;
  onProgress?: (p: CrawlProgress) => void;
  maxPagesOverride?: number;
}

/** Crawl + audit entirely client-orchestrated. Network access goes through the selected engine. */
export async function runBrowserAudit(input: string, o: RunOptions): Promise<AuditResult> {
  const url = coerceStartUrl(input);
  if (!url) throw new Error("Please enter a valid website address, e.g. example.com");
  const { settings } = o;
  const fetcher = fetcherFor(settings);
  const crawl = await crawlSite(url, fetcher, {
    maxPages: o.maxPagesOverride ?? settings.maxPages,
    maxDepth: settings.maxDepth,
    concurrency: settings.concurrency,
    respectRobots: settings.respectRobots,
    checkExternalLinks: settings.checkExternal && fetcher.fullAccess,
    delayMs: settings.engine === "proxy" ? 250 : 150,
    // Keep hosted-proxy audits light; the companion/CLI can check everything.
    maxExternalChecks: settings.engine === "proxy" ? 40 : 100,
    maxImageChecks: settings.engine === "proxy" ? 80 : 150,
    signal: o.signal,
    onProgress: o.onProgress,
  });
  if (!crawl.pages.some((p) => p.status > 0)) {
    const err = crawl.pages[0]?.error ?? crawl.notes[0] ?? "No response";
    throw new Error(
      settings.engine === "direct"
        ? `The site could not be read from your browser (${err}). Most sites block cross-origin reads — switch to the hosted proxy or the local companion in Settings.`
        : `Could not reach ${url}: ${err}`,
    );
  }
  const host = new URL(crawl.origin).hostname;
  const dns = /^(localhost|\d+\.\d+\.\d+\.\d+)$/.test(host) ? undefined : await runDns(host).catch(() => undefined);
  return runAudit(crawl, { measurements: { performance: [], accessibility: [], dns } });
}
