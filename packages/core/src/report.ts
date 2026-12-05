import type { AuditDiff } from "./compare.js";
import type { AuditResult, Finding, Severity } from "./types.js";
import { CATEGORY_LABELS } from "./types.js";

const csvCell = (v: unknown) => {
  const s = v === undefined || v === null ? "" : String(v);
  // Neutralise spreadsheet formula injection.
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function findingsToCsv(findings: Finding[]): string {
  const header = ["severity", "category", "rule_id", "title", "url", "evidence", "explanation", "fix", "verify", "source", "docs"];
  const rows = findings.map((f) =>
    [f.severity, CATEGORY_LABELS[f.category], f.ruleId, f.title, f.url, f.evidence.map((e) => `${e.label}: ${e.value}`).join(" | "), f.explanation, f.fix, f.verify, f.source, f.docs ?? ""].map(csvCell).join(","),
  );
  return [header.join(","), ...rows].join("\r\n") + "\r\n";
}

export function pagesToCsv(audit: AuditResult): string {
  const header = ["url", "status", "depth", "inlinks", "title", "title_length", "meta_description_length", "h1", "word_count", "canonical", "noindex", "response_ms", "in_sitemap"];
  const rows = audit.crawl.pages.map((p) =>
    [
      p.url,
      p.status,
      p.depth,
      p.inlinks,
      p.data?.title ?? "",
      p.data?.title?.length ?? "",
      p.data?.metaDescription?.length ?? "",
      p.data?.headings.find((h) => h.level === 1)?.text ?? "",
      p.data?.wordCount ?? "",
      p.data?.canonical ?? "",
      /noindex/i.test(p.data?.metaRobots ?? "") ? "yes" : "",
      p.timingMs,
      p.fromSitemap ? "yes" : "",
    ]
      .map(csvCell)
      .join(","),
  );
  return [header.join(","), ...rows].join("\r\n") + "\r\n";
}

export function auditToJson(audit: AuditResult, opts: { includePageText?: boolean } = {}): string {
  if (opts.includePageText) return JSON.stringify(audit, null, 2);
  const slim = {
    ...audit,
    crawl: {
      ...audit.crawl,
      pages: audit.crawl.pages.map((p) => (p.data ? { ...p, data: { ...p.data, text: undefined, paragraphs: undefined } } : p)),
    },
  };
  return JSON.stringify(slim, null, 2);
}

const SEV_EMOJI: Record<Severity, string> = { critical: "🟥", high: "🟧", medium: "🟨", low: "🟦", info: "⬜" };

export function auditToMarkdown(audit: AuditResult, diff?: AuditDiff): string {
  const lines: string[] = [];
  lines.push(`# SiteLens audit — ${audit.url}`, "");
  lines.push(`**Overall score: ${audit.overall}/100** · ${audit.stats.pagesCrawled} URLs crawled · ${audit.findings.length} findings · ${new Date(audit.createdAt).toUTCString()}`, "");
  if (diff) {
    lines.push(`## Change since baseline`, "", `Overall ${diff.overallDelta >= 0 ? "+" : ""}${diff.overallDelta} · ✅ ${diff.fixed.length} fixed · ❌ ${diff.introduced.length} new · ${diff.persisting.length} persisting`, "");
    if (diff.introduced.length) {
      lines.push("### New issues", "");
      diff.introduced.slice(0, 30).forEach((f) => lines.push(`- ${SEV_EMOJI[f.severity]} **${f.title}** — ${f.url}`));
      lines.push("");
    }
  }
  lines.push("## Scores", "", "| Category | Score | Findings |", "|---|---:|---:|");
  for (const s of audit.scores) lines.push(`| ${CATEGORY_LABELS[s.category]} | ${s.score ?? "n/a"} | ${s.findings} |`);
  lines.push("");
  const bySev = (sev: Severity) => audit.findings.filter((f) => f.severity === sev);
  for (const sev of ["critical", "high", "medium", "low"] as Severity[]) {
    const fs = bySev(sev);
    if (!fs.length) continue;
    lines.push(`## ${SEV_EMOJI[sev]} ${sev[0]!.toUpperCase()}${sev.slice(1)} (${fs.length})`, "");
    const groups = new Map<string, Finding[]>();
    fs.forEach((f) => groups.set(f.title, [...(groups.get(f.title) ?? []), f]));
    for (const [title, list] of groups) {
      lines.push(`### ${title} (${list.length})`, "", list[0]!.explanation, "", `**Fix:** ${list[0]!.fix}`, "", `**Verify:** ${list[0]!.verify}`, "");
      list.slice(0, 10).forEach((f) => lines.push(`- ${f.url}${f.evidence[0] ? ` — ${f.evidence[0].label}: ${f.evidence[0].value.split("\n")[0]}` : ""}`));
      if (list.length > 10) lines.push(`- …and ${list.length - 10} more`);
      lines.push("");
    }
  }
  if (audit.crawl.notes.length) lines.push("## Notes", "", ...audit.crawl.notes.map((n) => `- ${n}`), "");
  return lines.join("\n");
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Self-contained, print-ready HTML report (Save as PDF from any browser, or via Playwright). */
export function auditToHtml(audit: AuditResult): string {
  const sevColor: Record<Severity, string> = { critical: "#dc2626", high: "#ea580c", medium: "#ca8a04", low: "#2563eb", info: "#6b7280" };
  const counts = (["critical", "high", "medium", "low", "info"] as Severity[]).map((s) => [s, audit.findings.filter((f) => f.severity === s).length] as const);
  const groups = new Map<string, Finding[]>();
  audit.findings.filter((f) => f.severity !== "info").forEach((f) => groups.set(`${f.severity}|${f.title}`, [...(groups.get(`${f.severity}|${f.title}`) ?? []), f]));
  const scoreColor = (s: number | null) => (s === null ? "#9ca3af" : s >= 90 ? "#16a34a" : s >= 50 ? "#ca8a04" : "#dc2626");
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>SiteLens report — ${esc(audit.url)}</title>
<style>
:root{--fg:#0f172a;--muted:#64748b;--line:#e2e8f0}
*{box-sizing:border-box}body{font:14px/1.55 ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--fg);margin:0;padding:40px;max-width:980px;margin-inline:auto}
h1{font-size:26px;margin:0 0 4px}h2{font-size:18px;margin:36px 0 12px;border-bottom:1px solid var(--line);padding-bottom:6px}h3{font-size:15px;margin:0}
.muted{color:var(--muted)}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}
.card{border:1px solid var(--line);border-radius:10px;padding:12px}.score{font-size:28px;font-weight:700}
.badge{display:inline-block;padding:1px 8px;border-radius:99px;color:#fff;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:.03em}
.finding{border:1px solid var(--line);border-radius:10px;padding:14px;margin:10px 0;break-inside:avoid}
code,pre{font:12px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace}pre{background:#f8fafc;border:1px solid var(--line);border-radius:8px;padding:10px;white-space:pre-wrap;word-break:break-all}
ul{margin:6px 0;padding-left:18px}li{word-break:break-all}
@media print{body{padding:0}h2{break-after:avoid}}
</style></head><body>
<h1>Website audit report</h1>
<div class="muted">${esc(audit.url)} · ${new Date(audit.createdAt).toUTCString()} · ${audit.stats.pagesCrawled} URLs · engine: ${esc(audit.crawl.engine)}</div>
<h2>Summary</h2>
<div class="grid">
<div class="card"><div class="muted">Overall</div><div class="score" style="color:${scoreColor(audit.overall)}">${audit.overall}</div></div>
${counts.map(([s, n]) => `<div class="card"><div class="muted">${s}</div><div class="score" style="color:${sevColor[s]}">${n}</div></div>`).join("")}
</div>
<h2>Category scores</h2>
<div class="grid">${audit.scores.map((s) => `<div class="card"><div class="muted">${CATEGORY_LABELS[s.category]}</div><div class="score" style="color:${scoreColor(s.score)}">${s.score ?? "n/a"}</div><div class="muted">${s.findings} findings</div></div>`).join("")}</div>
<h2>Findings</h2>
${[...groups.entries()]
  .map(([key, list]) => {
    const f = list[0]!;
    const sev = key.split("|")[0] as Severity;
    return `<div class="finding"><span class="badge" style="background:${sevColor[sev]}">${sev}</span> <span class="muted">${CATEGORY_LABELS[f.category]}</span>
<h3 style="margin-top:6px">${esc(f.title)} <span class="muted">(${list.length})</span></h3>
<p>${esc(f.explanation)}</p>
<p><strong>Fix:</strong> ${esc(f.fix)}<br><strong>Verify:</strong> ${esc(f.verify)}</p>
<ul>${list
      .slice(0, 12)
      .map((x) => `<li><code>${esc(x.url)}</code>${x.evidence.length ? ` — ${esc(x.evidence.map((e) => `${e.label}: ${e.value.split("\n")[0]}`).join(" · "))}` : ""}</li>`)
      .join("")}${list.length > 12 ? `<li class="muted">…and ${list.length - 12} more</li>` : ""}</ul>
${f.fixCode ? `<pre>${esc(f.fixCode.code)}</pre>` : ""}</div>`;
  })
  .join("\n")}
${audit.crawl.notes.length ? `<h2>Notes</h2><ul>${audit.crawl.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
<p class="muted" style="margin-top:40px">Generated by SiteLens — open-source website intelligence. Scores are deterministic; no rankings, volumes or backlink data are estimated.</p>
</body></html>`;
}

/** SARIF 2.1.0 output so findings can appear in GitHub code scanning. */
export function auditToSarif(audit: AuditResult): string {
  const level = (s: Severity) => (s === "critical" || s === "high" ? "error" : s === "medium" ? "warning" : "note");
  const rules = [...new Map(audit.findings.map((f) => [f.ruleId, f])).values()];
  return JSON.stringify(
    {
      $schema: "https://json.schemastore.org/sarif-2.1.0.json",
      version: "2.1.0",
      runs: [
        {
          tool: { driver: { name: "SiteLens", informationUri: "https://github.com/prajwal032004/Crawlora", rules: rules.map((f) => ({ id: f.ruleId, shortDescription: { text: f.title }, fullDescription: { text: f.explanation }, help: { text: `${f.fix}\nVerify: ${f.verify}` }, helpUri: f.docs })) } },
          results: audit.findings.map((f) => ({
            ruleId: f.ruleId,
            level: level(f.severity),
            message: { text: `${f.title} — ${f.evidence.map((e) => `${e.label}: ${e.value.split("\n")[0]}`).join("; ")}` },
            locations: [{ physicalLocation: { artifactLocation: { uri: f.url } } }],
          })),
        },
      ],
    },
    null,
    2,
  );
}
