/**
 * Core domain types for the SiteLens audit engine.
 * Everything here is serialisable JSON so audits can be stored (IndexedDB),
 * exported (JSON/CSV) and diffed between runs.
 */

export type Severity = "critical" | "high" | "medium" | "low" | "info";

export const SEVERITIES: Severity[] = ["critical", "high", "medium", "low", "info"];

export type Category =
  | "crawlability"
  | "indexability"
  | "metadata"
  | "social"
  | "images"
  | "content"
  | "keywords"
  | "structured-data"
  | "performance"
  | "accessibility"
  | "security"
  | "international"
  | "ai-readiness";

export const CATEGORY_LABELS: Record<Category, string> = {
  crawlability: "Crawlability & Links",
  indexability: "Indexability",
  metadata: "Metadata & Headings",
  social: "Open Graph & Social",
  images: "Image SEO",
  content: "Content Quality",
  keywords: "Keywords & Topics",
  "structured-data": "Structured Data",
  performance: "Performance",
  accessibility: "Accessibility",
  security: "Security",
  international: "International",
  "ai-readiness": "AI Search Readiness",
};

export interface Evidence {
  label: string;
  value: string;
}

export interface FixCode {
  label: string;
  language: "html" | "json" | "tsx" | "ts" | "text" | "xml" | "nginx" | "apache";
  code: string;
}

/** A single, verifiable problem or observation on a URL. */
export interface Finding {
  id: string;
  ruleId: string;
  category: Category;
  severity: Severity;
  title: string;
  url: string;
  scope: "page" | "site";
  explanation: string;
  evidence: Evidence[];
  fix: string;
  fixCode?: FixCode;
  verify: string;
  docs?: string;
  /** "heuristic" findings are inferred from markup; "measured" ones come from a real measurement tool. */
  source: "static" | "measured" | "heuristic";
}

export interface LinkInfo {
  href: string;
  /** Absolute, normalised URL (empty string if unparseable). */
  url: string;
  text: string;
  rel: string[];
  internal: boolean;
  nofollow: boolean;
  /** true for <a>, false for <link>/<area> etc. */
  anchor: boolean;
  hasImage: boolean;
  imageAlt?: string;
}

export interface ImageInfo {
  src: string;
  url: string;
  alt: string | null;
  width?: string;
  height?: string;
  loading?: string;
  decoding?: string;
  fetchpriority?: string;
  srcset?: string;
  sizes?: string;
  inPicture: boolean;
  pictureTypes: string[];
  /** Position in document order (0 = first image). */
  index: number;
  isDecorativeRole: boolean;
}

export interface HeadingInfo {
  level: number;
  text: string;
}

export interface JsonLdBlock {
  raw: string;
  data: unknown;
  error?: string;
  types: string[];
}

export interface ResourceInfo {
  type: "script" | "stylesheet" | "font" | "iframe" | "media" | "other";
  url: string;
  inHead: boolean;
  async?: boolean;
  defer?: boolean;
  module?: boolean;
  inline?: boolean;
  bytes?: number;
}

export interface HreflangInfo {
  lang: string;
  href: string;
  url: string;
}

/** Everything extracted from a single HTML document. */
export interface PageData {
  url: string;
  title: string | null;
  titleCount: number;
  metaDescription: string | null;
  metaDescriptionCount: number;
  metaRobots: string | null;
  metaKeywords: string | null;
  canonical: string | null;
  canonicalCount: number;
  canonicalRaw: string | null;
  lang: string | null;
  charset: string | null;
  viewport: string | null;
  favicon: string | null;
  baseHref: string | null;
  headings: HeadingInfo[];
  links: LinkInfo[];
  images: ImageInfo[];
  og: Record<string, string>;
  twitter: Record<string, string>;
  jsonLd: JsonLdBlock[];
  microdataTypes: string[];
  rdfaTypes: string[];
  hreflang: HreflangInfo[];
  resources: ResourceInfo[];
  text: string;
  wordCount: number;
  /** First ~120 words of main content. */
  intro: string;
  htmlBytes: number;
  textRatio: number;
  semantic: { main: number; article: number; nav: number; header: number; footer: number; section: number; aside: number };
  frameworkHints: string[];
  likelyClientRendered: boolean;
  mixedContent: string[];
  hasNoscript: boolean;
  formsWithoutLabels: number;
  iframes: number;
  paragraphs: string[];
  questionHeadings: number;
  lists: number;
  tables: number;
  author: string | null;
  publishedTime: string | null;
  modifiedTime: string | null;
  manifest: string | null;
  themeColor: string | null;
  appleTouchIcon: string | null;
  preconnects: string[];
  preloads: string[];
  metaRefresh: string | null;
}

export interface RedirectHop {
  url: string;
  status: number;
  location: string;
}

export interface FetchResult {
  requestedUrl: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  body: string;
  contentType: string;
  bytes: number;
  redirects: RedirectHop[];
  timingMs: number;
  /** Set when the request failed at network level. */
  error?: string;
  /** Whether response headers are complete (browser direct mode only sees CORS-safelisted headers). */
  headersComplete: boolean;
  truncated?: boolean;
}

export interface CrawledPage {
  url: string;
  finalUrl: string;
  status: number;
  depth: number;
  contentType: string;
  redirects: RedirectHop[];
  headers: Record<string, string>;
  headersComplete: boolean;
  timingMs: number;
  bytes: number;
  error?: string;
  blockedByRobots?: boolean;
  fromSitemap: boolean;
  inlinks: number;
  /** Extracted data; absent for non-HTML or failed responses. */
  data?: PageData;
  /** URL of a page that first linked here. */
  foundOn?: string;
}

export interface LinkCheck {
  url: string;
  status: number;
  error?: string;
  foundOn: string[];
  internal: boolean;
  redirectedTo?: string;
}

export interface ImageCheck {
  url: string;
  status: number;
  contentType: string;
  bytes?: number;
  error?: string;
  foundOn: string[];
}

export interface RobotsInfo {
  url: string;
  found: boolean;
  status: number;
  raw: string;
  sitemaps: string[];
  error?: string;
}

export interface SitemapInfo {
  urls: string[];
  sources: { url: string; status: number; urls: number; error?: string; isIndex: boolean }[];
  lastmodCount: number;
}

export interface CrawlResult {
  startUrl: string;
  origin: string;
  startedAt: string;
  finishedAt: string;
  pages: CrawledPage[];
  robots: RobotsInfo;
  sitemap: SitemapInfo;
  linkChecks: LinkCheck[];
  imageChecks: ImageCheck[];
  extraFiles: {
    llmsTxt?: { status: number; bytes: number };
    securityTxt?: { status: number };
    httpCheck?: { url: string; status: number; finalUrl: string };
  };
  limits: { maxPages: number; maxDepth: number; hitPageLimit: boolean };
  engine: string;
  notes: string[];
}

/** Optional measurements produced by real tools (Lighthouse, PSI, axe). */
export interface PerformanceMeasurement {
  url: string;
  source: "lighthouse" | "pagespeed-insights";
  strategy: "mobile" | "desktop";
  fetchedAt: string;
  performanceScore: number | null;
  metrics: {
    lcp?: number;
    fcp?: number;
    cls?: number;
    tbt?: number;
    si?: number;
    ttfb?: number;
    inp?: number;
  };
  field?: { lcp?: number; inp?: number; cls?: number; category?: string; source: string };
  opportunities: { id: string; title: string; savingsMs?: number; savingsBytes?: number; description?: string }[];
}

export interface AxeViolation {
  id: string;
  impact: "minor" | "moderate" | "serious" | "critical" | null;
  help: string;
  description: string;
  helpUrl: string;
  tags: string[];
  nodes: { target: string; html: string; summary?: string }[];
}

export interface AccessibilityMeasurement {
  url: string;
  source: "axe-core";
  mode: "static-html" | "rendered";
  fetchedAt: string;
  violations: AxeViolation[];
  passes: number;
  incomplete: number;
}

export interface DnsReport {
  domain: string;
  a: string[];
  aaaa: string[];
  mx: string[];
  txt: string[];
  caa: string[];
  dmarc: string | null;
  spf: string | null;
  dnssec: boolean | null;
  error?: string;
}

export interface Measurements {
  performance: PerformanceMeasurement[];
  accessibility: AccessibilityMeasurement[];
  dns?: DnsReport;
}

export interface CategoryScore {
  category: Category;
  score: number | null;
  findings: number;
  bySeverity: Record<Severity, number>;
  /** Why a score is null, e.g. "Run Lighthouse to measure". */
  note?: string;
}

export interface KeywordTerm {
  term: string;
  count: number;
  pages: number;
  score: number;
}

export interface PageKeywords {
  url: string;
  primary: string | null;
  secondary: string[];
  placement: { title: boolean; h1: boolean; description: boolean; url: boolean; intro: boolean } | null;
  intent: SearchIntent;
}

export type SearchIntent = "informational" | "commercial" | "transactional" | "navigational" | "unknown";

export interface KeywordReport {
  siteTerms: KeywordTerm[];
  phrases: KeywordTerm[];
  pages: PageKeywords[];
  cannibalization: { term: string; urls: string[] }[];
  /** Tokens identified as the brand (excluded from topics). */
  brandTerms: string[];
}

export interface AuditResult {
  id: string;
  version: 1;
  url: string;
  origin: string;
  createdAt: string;
  crawl: CrawlResult;
  findings: Finding[];
  scores: CategoryScore[];
  overall: number;
  keywords: KeywordReport;
  measurements: Measurements;
  stats: {
    pagesCrawled: number;
    htmlPages: number;
    indexablePages: number;
    brokenLinks: number;
    redirects: number;
    avgWordCount: number;
    avgResponseMs: number;
  };
  rulesRun: number;
  pluginsUsed: string[];
}

// ---------------------------------------------------------------------------
// Rule / plugin API
// ---------------------------------------------------------------------------

export interface RuleHit {
  url?: string;
  evidence: Evidence[];
  severity?: Severity;
  title?: string;
  explanation?: string;
  fix?: string;
  fixCode?: FixCode;
}

export interface SiteContext {
  crawl: CrawlResult;
  /** HTML pages with extracted data that returned 2xx. */
  htmlPages: (CrawledPage & { data: PageData })[];
  keywords: KeywordReport;
  measurements: Measurements;
  pageByUrl: Map<string, CrawledPage>;
}

export interface PageContext {
  page: CrawledPage & { data: PageData };
  site: SiteContext;
}

interface RuleBase {
  id: string;
  category: Category;
  severity: Severity;
  title: string;
  /** Why this matters (shown as explanation). */
  description: string;
  fix: string;
  verify: string;
  docs?: string;
  source?: Finding["source"];
}

export interface PageRule extends RuleBase {
  scope: "page";
  check(ctx: PageContext): RuleHit | RuleHit[] | null | undefined | void;
}

export interface SiteRule extends RuleBase {
  scope: "site";
  check(ctx: SiteContext): RuleHit | RuleHit[] | null | undefined | void;
}

export type Rule = PageRule | SiteRule;

export interface SiteLensPlugin {
  name: string;
  version?: string;
  rules: Rule[];
}
