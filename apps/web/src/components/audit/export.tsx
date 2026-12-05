"use client";
import { Braces, FileSpreadsheet, FileText, FileType, Printer, ShieldAlert } from "lucide-react";
import { auditToHtml, auditToJson, auditToMarkdown, auditToSarif, findingsToCsv, pagesToCsv, type AuditResult } from "@sitelens/core";
import { Card } from "@/components/ui/primitives";
import { download } from "@/lib/utils";

export function ExportPanel({ audit }: { audit: AuditResult }) {
  const host = new URL(audit.url).hostname;
  const items = [
    { icon: Printer, title: "PDF report", text: "Opens a print-ready report. Choose “Save as PDF” in the print dialog.", run: () => printHtml(auditToHtml(audit)) },
    { icon: FileType, title: "HTML report", text: "Self-contained, shareable report file.", run: () => download(`sitelens-${host}.html`, auditToHtml(audit), "text/html") },
    { icon: FileSpreadsheet, title: "Findings CSV", text: "One row per finding with evidence, fix and verification.", run: () => download(`sitelens-${host}-findings.csv`, findingsToCsv(audit.findings), "text/csv") },
    { icon: FileSpreadsheet, title: "Pages CSV", text: "Every crawled URL with status, depth, title and word count.", run: () => download(`sitelens-${host}-pages.csv`, pagesToCsv(audit), "text/csv") },
    { icon: Braces, title: "JSON", text: "The full audit. Usable as a CLI --baseline for regression checks.", run: () => download(`sitelens-${host}.json`, auditToJson(audit), "application/json") },
    { icon: FileText, title: "Markdown", text: "Paste into GitHub issues, PRs or docs.", run: () => download(`sitelens-${host}.md`, auditToMarkdown(audit), "text/markdown") },
    { icon: ShieldAlert, title: "SARIF", text: "Upload to GitHub code scanning.", run: () => download(`sitelens-${host}.sarif`, auditToSarif(audit), "application/json") },
  ];
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>*]:min-w-0">
      {items.map(({ icon: Icon, title, text, run }) => (
        <button key={title} onClick={run} className="text-left">
          <Card className="h-full p-5 transition hover:border-line-strong hover:bg-sunken">
            <Icon className="h-5 w-5 text-accent" />
            <div className="mt-3 text-sm font-semibold text-fg">{title}</div>
            <p className="mt-1 text-[13px] text-muted">{text}</p>
          </Card>
        </button>
      ))}
    </div>
  );
}

function printHtml(html: string) {
  const w = window.open("", "_blank");
  if (!w) return download("sitelens-report.html", html, "text/html");
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.onload = () => setTimeout(() => w.print(), 200);
}
