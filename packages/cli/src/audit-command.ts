import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  auditToHtml,
  auditToJson,
  auditToMarkdown,
  auditToSarif,
  CATEGORY_LABELS,
  checkDns,
  coerceStartUrl,
  crawlSite,
  diffAudits,
  findingsToCsv,
  pagesToCsv,
  runAudit,
  SEVERITIES,
  type AuditDiff,
  type AuditResult,
  type Measurements,
  type Severity,
} from "@sitelens/core";
import { createNodeFetcher } from "@sitelens/core/node";
import { closeBrowser, createRenderFetcher, getBrowser, runAxe, runLighthouse } from "./browser.js";
import type { SiteLensConfig } from "./config.js";
import { c, log, progressLine, scoreColor, sevColor } from "./ui.js";

export interface AuditCommandOptions {
  maxPages?: number;
  maxDepth?: number;
  concurrency?: number;
  delay?: number;
  format: string;
  out?: string;
  render?: boolean;
  lighthouse?: boolean;
  lighthousePages?: number;
  axe?: boolean;
  axePages?: number;
  dns?: boolean;
  allowPrivate?: boolean;
  ignoreRobots?: boolean;
  external?: boolean;
  baseline?: string;
  failOn?: Severity;
  minScore?: number;
  maxRegressions?: number;
  quiet?: boolean;
  prefix?: string;
}

export interface AuditRunOutput {
  audit: AuditResult;
  diff?: AuditDiff;
  failed: boolean;
  reasons: string[];
}

export async function executeAudit(input: string, o: AuditCommandOptions, config: SiteLensConfig = {}): Promise<AuditRunOutput> {
  const url = coerceStartUrl(input);
  if (!url) throw new Error(`Not a valid URL: ${input}`);
  const quiet = o.quiet ?? false;
  const base = createNodeFetcher({ allowPrivate: o.allowPrivate, name: "cli" });
  const fetcher = o.render ? createRenderFetcher(base, { allowPrivate: o.allowPrivate }) : base;
  if (o.render) await getBrowser();

  if (!quiet) log(`${c.bold("SiteLens")} auditing ${c.cyan(url)}${o.render ? c.dim(" (rendered with Chromium)") : ""}`);
  const crawl = await crawlSite(url, fetcher, {
    maxPages: o.maxPages ?? config.maxPages ?? 50,
    maxDepth: o.maxDepth ?? config.maxDepth ?? 5,
    concurrency: o.concurrency ?? config.concurrency ?? 4,
    delayMs: o.delay ?? config.delayMs ?? 150,
    respectRobots: o.ignoreRobots ? false : (config.respectRobots ?? true),
    checkExternalLinks: o.external ?? true,
    pathPrefix: o.prefix,
    onProgress: quiet ? undefined : (e) => progressLine(`${c.dim(`[${e.phase}]`)} ${e.crawled}/${e.total} ${e.message}`),
  });
  if (!quiet) progressLine("", true);

  const measurements: Measurements = { performance: [], accessibility: [] };
  const htmlUrls = crawl.pages.filter((p) => p.data && p.status === 200).map((p) => p.finalUrl);
  try {
    if (o.lighthouse) {
      for (const u of htmlUrls.slice(0, o.lighthousePages ?? 1)) {
        if (!quiet) log(c.dim(`Lighthouse → ${u}`));
        try {
          measurements.performance.push(await runLighthouse(u, "mobile"));
        } catch (e) {
          crawl.notes.push(`Lighthouse failed for ${u}: ${(e as Error).message}`);
          if (!quiet) log(c.yellow(`  ${(e as Error).message}`));
        }
      }
    }
    if (o.axe) {
      for (const u of htmlUrls.slice(0, o.axePages ?? 5)) {
        if (!quiet) log(c.dim(`axe-core → ${u}`));
        try {
          measurements.accessibility.push(await runAxe(u, { allowPrivate: o.allowPrivate }));
        } catch (e) {
          crawl.notes.push(`axe-core failed for ${u}: ${(e as Error).message}`);
          if (!quiet) log(c.yellow(`  ${(e as Error).message}`));
        }
      }
    }
  } finally {
    await closeBrowser();
  }
  if (o.dns !== false) {
    const host = new URL(crawl.origin).hostname;
    if (!/^(localhost|\d+\.\d+\.\d+\.\d+|\[.*\])$/.test(host)) measurements.dns = await checkDns(host);
  }

  const audit = runAudit(crawl, { measurements, plugins: config.plugins, disabledRules: config.disabledRules });
  let diff: AuditDiff | undefined;
  if (o.baseline) {
    const baseline = JSON.parse(readFileSync(resolve(o.baseline), "utf8")) as AuditResult;
    diff = diffAudits(baseline, audit);
  }

  // ---- outputs
  const formats = o.format.split(",").map((f) => f.trim().toLowerCase()).filter(Boolean);
  const outDir = resolve(o.out ?? ".");
  const host = new URL(audit.url).hostname.replace(/[^a-z0-9.-]/gi, "_");
  const written: string[] = [];
  const write = (ext: string, content: string) => {
    mkdirSync(outDir, { recursive: true });
    const p = join(outDir, `sitelens-${host}.${ext}`);
    writeFileSync(p, content);
    written.push(p);
  };
  for (const f of formats) {
    if (f === "json") write("json", auditToJson(audit));
    else if (f === "csv") {
      write("findings.csv", findingsToCsv(audit.findings));
      write("pages.csv", pagesToCsv(audit));
    } else if (f === "md" || f === "markdown") write("md", auditToMarkdown(audit, diff));
    else if (f === "html") write("html", auditToHtml(audit));
    else if (f === "sarif") write("sarif", auditToSarif(audit));
    else if (f === "pdf") {
      const html = auditToHtml(audit);
      try {
        const browser = await getBrowser();
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: "load" });
        mkdirSync(outDir, { recursive: true });
        const p = join(outDir, `sitelens-${host}.pdf`);
        await page.pdf({ path: p, format: "A4", printBackground: true, margin: { top: "16mm", bottom: "16mm", left: "12mm", right: "12mm" } });
        written.push(p);
      } catch (e) {
        write("html", html);
        log(c.yellow(`PDF needs Playwright (${(e as Error).message.split(".")[0]}). Wrote HTML instead — print it to PDF from any browser.`));
      } finally {
        await closeBrowser();
      }
    } else if (f !== "none" && f !== "console") log(c.yellow(`Unknown format: ${f}`));
  }

  // ---- gates
  const reasons: string[] = [];
  const failOn = o.failOn ?? config.failOn;
  if (failOn) {
    const threshold = SEVERITIES.indexOf(failOn);
    const bad = audit.findings.filter((f) => SEVERITIES.indexOf(f.severity) <= threshold);
    if (bad.length) reasons.push(`${bad.length} finding(s) at or above "${failOn}" severity`);
  }
  const minScore = o.minScore ?? config.minScore;
  if (minScore !== undefined && audit.overall < minScore) reasons.push(`overall score ${audit.overall} is below the minimum ${minScore}`);
  if (diff && o.maxRegressions !== undefined) {
    const regressions = diff.introduced.filter((f) => f.severity !== "info" && f.severity !== "low");
    if (regressions.length > o.maxRegressions) reasons.push(`${regressions.length} new medium+ finding(s) vs baseline (allowed: ${o.maxRegressions})`);
  }

  if (!quiet) printSummary(audit, diff, written, reasons);
  return { audit, diff, failed: reasons.length > 0, reasons };
}

function printSummary(audit: AuditResult, diff: AuditDiff | undefined, written: string[], reasons: string[]) {
  log("");
  log(`${c.bold("Overall")} ${scoreColor(audit.overall)(c.bold(String(audit.overall)))}/100   ${c.dim(`${audit.stats.pagesCrawled} URLs · ${audit.stats.htmlPages} HTML pages · ${audit.rulesRun} rules`)}`);
  log("");
  for (const s of audit.scores) {
    const bar = s.score === null ? c.dim("n/a".padEnd(20)) : scoreColor(s.score)("█".repeat(Math.round(s.score / 5)).padEnd(20, "·"));
    log(`  ${CATEGORY_LABELS[s.category].padEnd(22)} ${bar} ${String(s.score ?? "–").padStart(3)}  ${c.dim(`${s.findings} findings`)}`);
  }
  log("");
  const counts = SEVERITIES.map((sv) => `${sevColor(sv)(sv)} ${audit.findings.filter((f) => f.severity === sv).length}`);
  log(`  ${counts.join("   ")}`);
  const top = new Map<string, { sev: Severity; n: number }>();
  // findings are sorted worst-first, so the first severity seen per title is the worst
  for (const f of audit.findings) if (f.severity !== "info") top.set(f.title, { sev: top.get(f.title)?.sev ?? f.severity, n: (top.get(f.title)?.n ?? 0) + 1 });
  log("");
  log(c.bold("Top issues"));
  [...top.entries()].slice(0, 10).forEach(([t, v]) => log(`  ${sevColor(v.sev)("●")} ${t} ${c.dim(`× ${v.n}`)}`));
  if (diff) {
    log("");
    log(`${c.bold("vs baseline")}  ${diff.overallDelta >= 0 ? c.green(`+${diff.overallDelta}`) : c.red(String(diff.overallDelta))}   ${c.green(`✔ ${diff.fixed.length} fixed`)}   ${c.red(`✖ ${diff.introduced.length} new`)}   ${c.dim(`${diff.persisting.length} persisting`)}`);
  }
  if (audit.crawl.notes.length) {
    log("");
    audit.crawl.notes.slice(0, 6).forEach((n) => log(c.dim(`  note: ${n}`)));
  }
  if (written.length) {
    log("");
    written.forEach((w) => log(`  ${c.dim("wrote")} ${w}`));
  }
  if (reasons.length) {
    log("");
    reasons.forEach((r) => log(c.red(`✖ Gate failed: ${r}`)));
  }
}
