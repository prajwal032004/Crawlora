import { analyzeKeywords } from "./keywords.js";
import { builtInRules } from "./rules/index.js";
import { scoreAudit } from "./scoring.js";
import type { AuditResult, Category, CrawledPage, CrawlResult, Finding, Measurements, PageData, Rule, RuleHit, SiteContext, SiteLensPlugin } from "./types.js";
import { CATEGORY_LABELS } from "./types.js";
import { isNoindex } from "./rules/helpers.js";
import { shortHash } from "./url.js";

export interface AuditOptions {
  plugins?: SiteLensPlugin[];
  measurements?: Partial<Measurements>;
  /** Rule IDs to skip. */
  disabledRules?: string[];
  /** Only run built-in rules from these categories. */
  categories?: Category[];
}

const MAX_HITS_PER_RULE = 500;

/** Run all rules against a crawl. Deterministic: same crawl + measurements → same findings and scores. */
export function runAudit(crawl: CrawlResult, opts: AuditOptions = {}): AuditResult {
  const measurements: Measurements = { performance: [], accessibility: [], ...opts.measurements };
  const htmlPages = crawl.pages.filter((p): p is CrawledPage & { data: PageData } => !!p.data && p.status >= 200 && p.status < 300);
  const keywords = analyzeKeywords(htmlPages.filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"])));
  const pageByUrl = new Map<string, CrawledPage>();
  for (const p of crawl.pages) {
    pageByUrl.set(p.url, p);
    if (!pageByUrl.has(p.finalUrl)) pageByUrl.set(p.finalUrl, p);
  }
  const site: SiteContext = { crawl, htmlPages, keywords, measurements, pageByUrl };
  const disabled = new Set(opts.disabledRules ?? []);
  const rules: Rule[] = [...builtInRules, ...(opts.plugins ?? []).flatMap((p) => p.rules)].filter(
    (r) => !disabled.has(r.id) && (!opts.categories || opts.categories.includes(r.category)),
  );

  const findings: Finding[] = [];
  const seen = new Set<string>();
  const push = (rule: Rule, hit: RuleHit, defaultUrl: string) => {
    const url = hit.url ?? defaultUrl;
    const keyBase = `${rule.id}|${url}|${hit.evidence.map((e) => e.value).join("|")}`;
    const id = `${rule.id}:${shortHash(keyBase)}`;
    if (seen.has(id)) return;
    seen.add(id);
    findings.push({
      id,
      ruleId: rule.id,
      category: rule.category,
      severity: hit.severity ?? rule.severity,
      title: hit.title ?? rule.title,
      url,
      scope: rule.scope,
      explanation: hit.explanation ?? rule.description,
      evidence: hit.evidence,
      fix: hit.fix ?? rule.fix,
      fixCode: hit.fixCode,
      verify: rule.verify,
      docs: rule.docs,
      source: rule.source ?? "static",
    });
  };
  const asArray = (r: RuleHit | RuleHit[] | null | undefined | void): RuleHit[] => (!r ? [] : Array.isArray(r) ? r : [r]);

  for (const rule of rules) {
    try {
      let count = 0;
      if (rule.scope === "page") {
        for (const page of htmlPages) {
          for (const hit of asArray(rule.check({ page, site }))) {
            if (count++ >= MAX_HITS_PER_RULE) break;
            push(rule, hit, page.finalUrl);
          }
        }
      } else {
        for (const hit of asArray(rule.check(site))) {
          if (count++ >= MAX_HITS_PER_RULE) break;
          push(rule, hit, crawl.startUrl);
        }
      }
    } catch (e) {
      crawl.notes.push(`Rule ${rule.id} failed: ${(e as Error).message}`);
    }
  }

  const SEV_ORDER = { critical: 0, high: 1, medium: 2, low: 3, info: 4 } as const;
  findings.sort((a, b) => SEV_ORDER[a.severity] - SEV_ORDER[b.severity] || a.category.localeCompare(b.category) || a.url.localeCompare(b.url));

  const categories = (Object.keys(CATEGORY_LABELS) as Category[]).filter((c) => !opts.categories || opts.categories.includes(c));
  // International is only scored if the site uses hreflang/lang features
  const usesIntl = htmlPages.some((p) => p.data.hreflang.length > 0);
  const scored = categories.filter((c) => c !== "international" || usesIntl);
  const { scores, overall } = scoreAudit(findings, htmlPages.length, measurements, scored);

  const responseTimes = crawl.pages.filter((p) => p.status > 0).map((p) => p.timingMs);
  return {
    id: `${new URL(crawl.startUrl).hostname}-${Date.parse(crawl.finishedAt) || Date.now()}`,
    version: 1,
    url: crawl.startUrl,
    origin: crawl.origin,
    createdAt: crawl.finishedAt,
    crawl,
    findings,
    scores,
    overall,
    keywords,
    measurements,
    stats: {
      pagesCrawled: crawl.pages.length,
      htmlPages: htmlPages.length,
      indexablePages: htmlPages.filter((p) => !isNoindex(p.data.metaRobots, p.headers["x-robots-tag"]) && (!p.data.canonical || p.data.canonical === p.finalUrl)).length,
      brokenLinks: crawl.linkChecks.filter((l) => l.status >= 400).length,
      redirects: crawl.pages.filter((p) => p.redirects.length > 0).length,
      avgWordCount: htmlPages.length ? Math.round(htmlPages.reduce((s, p) => s + p.data.wordCount, 0) / htmlPages.length) : 0,
      avgResponseMs: responseTimes.length ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length) : 0,
    },
    rulesRun: rules.length,
    pluginsUsed: (opts.plugins ?? []).map((p) => p.name),
  };
}

/** Helper for plugin authors. */
export function definePlugin(plugin: SiteLensPlugin): SiteLensPlugin {
  return plugin;
}

/** Re-run rules on an existing audit (e.g. after attaching Lighthouse/axe measurements). */
export function reaudit(audit: AuditResult, measurements: Partial<Measurements>, opts: Omit<AuditOptions, "measurements"> = {}): AuditResult {
  const next = runAudit(audit.crawl, { ...opts, measurements: { ...audit.measurements, ...measurements } });
  return { ...next, id: audit.id, createdAt: audit.createdAt };
}
