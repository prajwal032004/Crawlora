import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  CATEGORY_LABELS,
  coerceStartUrl,
  crawlSite,
  detectBrand,
  extractPage,
  generateJsonLd,
  generateLlmsTxt,
  generateRobots,
  generateSitemap,
  runAudit,
  suggestMetadata,
  suggestSchemaKind,
  type AuditResult,
  type CrawledPage,
  type PageData,
} from "@sitelens/core";
import { createNodeFetcher } from "@sitelens/core/node";

/**
 * MCP server exposing SiteLens to AI agents (Claude Desktop/Code, Cursor, etc.).
 * Results are deterministic audit data — the model interprets, SiteLens measures.
 */
export async function startMcpServer(opts: { allowPrivate?: boolean } = {}) {
  const fetcher = createNodeFetcher({ allowPrivate: opts.allowPrivate, name: "mcp" });
  const audits = new Map<string, AuditResult>();
  const server = new McpServer({ name: "sitelens", version: "0.1.0" });
  const text = (data: unknown) => ({ content: [{ type: "text" as const, text: typeof data === "string" ? data : JSON.stringify(data, null, 2) }] });

  const summary = (a: AuditResult) => ({
    auditId: a.id,
    url: a.url,
    overall: a.overall,
    stats: a.stats,
    scores: a.scores.map((s) => ({ category: CATEGORY_LABELS[s.category], score: s.score, findings: s.findings, note: s.note })),
    topIssues: Object.entries(
      a.findings.reduce<Record<string, { severity: string; count: number; ruleId: string }>>((acc, f) => {
        acc[f.title] = { severity: f.severity, ruleId: f.ruleId, count: (acc[f.title]?.count ?? 0) + 1 };
        return acc;
      }, {}),
    )
      .slice(0, 25)
      .map(([title, v]) => ({ title, ...v })),
    notes: a.crawl.notes,
  });

  server.registerTool(
    "audit_site",
    {
      title: "Audit a website",
      description: "Crawl a website (respecting robots.txt) and run SiteLens's deterministic SEO/technical/accessibility/AI-readiness audit. Returns scores and top issues plus an auditId for follow-up tools.",
      inputSchema: { url: z.string().describe("Site URL, e.g. https://example.com"), maxPages: z.number().int().min(1).max(500).optional().describe("Max pages to crawl (default 30)") },
    },
    async ({ url, maxPages }) => {
      const start = coerceStartUrl(url);
      if (!start) return text(`Invalid URL: ${url}`);
      const crawl = await crawlSite(start, fetcher, { maxPages: maxPages ?? 30, checkExternalLinks: false });
      const audit = runAudit(crawl);
      audits.set(audit.id, audit);
      return text(summary(audit));
    },
  );

  server.registerTool(
    "get_findings",
    {
      title: "Get audit findings",
      description: "List findings from a previous audit_site call, optionally filtered by severity, category, rule or URL substring. Each finding includes evidence, fix and verification method.",
      inputSchema: {
        auditId: z.string(),
        severity: z.enum(["critical", "high", "medium", "low", "info"]).optional(),
        category: z.string().optional(),
        ruleId: z.string().optional(),
        urlContains: z.string().optional(),
        limit: z.number().int().min(1).max(200).optional(),
      },
    },
    async ({ auditId, severity, category, ruleId, urlContains, limit }) => {
      const a = audits.get(auditId);
      if (!a) return text(`Unknown auditId. Known: ${[...audits.keys()].join(", ") || "none — run audit_site first"}`);
      const list = a.findings
        .filter((f) => (!severity || f.severity === severity) && (!category || f.category === category) && (!ruleId || f.ruleId === ruleId) && (!urlContains || f.url.includes(urlContains)))
        .slice(0, limit ?? 50)
        .map(({ id, ...f }) => ({ id, ...f }));
      return text(list);
    },
  );

  server.registerTool(
    "audit_page",
    {
      title: "Inspect a single page",
      description: "Fetch one URL and return its extracted SEO data: title, meta, headings, canonical, robots, Open Graph, structured data, links and images summary.",
      inputSchema: { url: z.string() },
    },
    async ({ url }) => {
      const res = await fetcher.fetch(url);
      if (!res.ok) return text({ status: res.status, error: res.error, redirects: res.redirects });
      const d = extractPage(res.body, res.finalUrl);
      return text({
        status: res.status,
        finalUrl: res.finalUrl,
        redirects: res.redirects,
        title: d.title,
        metaDescription: d.metaDescription,
        canonical: d.canonical,
        metaRobots: d.metaRobots,
        xRobotsTag: res.headers["x-robots-tag"] ?? null,
        lang: d.lang,
        headings: d.headings.slice(0, 40),
        og: d.og,
        twitter: d.twitter,
        jsonLdTypes: d.jsonLd.map((b) => b.types),
        jsonLdErrors: d.jsonLd.filter((b) => b.error).map((b) => b.error),
        wordCount: d.wordCount,
        links: { total: d.links.length, internal: d.links.filter((l) => l.internal).length },
        images: { total: d.images.length, missingAlt: d.images.filter((i) => i.alt === null).length },
        likelyClientRendered: d.likelyClientRendered,
      });
    },
  );

  server.registerTool(
    "generate_fixes",
    {
      title: "Generate fixes",
      description: "Generate concrete fix artifacts from a previous audit: robots.txt, sitemap.xml, llms.txt, per-page metadata suggestions, or JSON-LD for a URL.",
      inputSchema: { auditId: z.string(), kind: z.enum(["robots", "sitemap", "llms", "metadata", "jsonld"]), url: z.string().optional().describe("Page URL for metadata/jsonld") },
    },
    async ({ auditId, kind, url }) => {
      const a = audits.get(auditId);
      if (!a) return text("Unknown auditId — run audit_site first");
      if (kind === "robots") return text(generateRobots(a));
      if (kind === "sitemap") return text(generateSitemap(a));
      if (kind === "llms") return text(generateLlmsTxt(a));
      const pages = a.crawl.pages.filter((p): p is CrawledPage & { data: PageData } => !!p.data && p.status === 200);
      const page = url ? pages.find((p) => p.finalUrl === url || p.url === url) : pages[0];
      if (!page) return text(`Page not found in audit: ${url}`);
      if (kind === "jsonld") return text(generateJsonLd(page, suggestSchemaKind(page, page.finalUrl === a.crawl.startUrl)));
      const kw = a.keywords.pages.find((k) => k.url === page.finalUrl)?.primary ?? null;
      return text(suggestMetadata(page, detectBrand(pages), kw));
    },
  );

  await server.connect(new StdioServerTransport());
}
