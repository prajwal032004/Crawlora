"use client";
import { useMemo } from "react";
import { AI_CRAWLERS, isAllowed, parseRobots, type AuditResult } from "@sitelens/core";
import { Badge, Card, CardHeader } from "@/components/ui/primitives";
import { IssuesPanel } from "./issues";

export function AiReadinessPanel({ audit }: { audit: AuditResult }) {
  const rows = useMemo(() => {
    const parsed = parseRobots(audit.crawl.robots.raw);
    return AI_CRAWLERS.map((c) => ({ ...c, verdict: isAllowed(parsed, audit.crawl.startUrl, c.agent) }));
  }, [audit]);
  const html = audit.crawl.pages.filter((p) => p.data);
  const csr = html.filter((p) => p.data!.likelyClientRendered).length;
  const withSchema = html.filter((p) => p.data!.jsonLd.length).length;
  const llms = audit.crawl.extraFiles.llmsTxt?.status === 200;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-3 [&>*]:min-w-0">
        <Card className="p-5">
          <div className="text-[12px] text-muted">Content visible without JavaScript</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-fg">{html.length ? Math.round(((html.length - csr) / html.length) * 100) : 0}%</div>
          <div className="mt-1 text-[12px] text-subtle">Most AI crawlers don’t execute JS</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-muted">Pages with structured data</div>
          <div className="mt-1 text-2xl font-semibold tabular-nums text-fg">
            {withSchema} / {html.length}
          </div>
          <div className="mt-1 text-[12px] text-subtle">Entities help answer engines</div>
        </Card>
        <Card className="p-5">
          <div className="text-[12px] text-muted">llms.txt</div>
          <div className="mt-1 text-2xl font-semibold text-fg">{llms ? "Present" : "Not found"}</div>
          <div className="mt-1 text-[12px] text-subtle">Emerging convention — optional</div>
        </Card>
      </div>
      <Card>
        <CardHeader title="AI crawler access" description={audit.crawl.robots.found ? "Evaluated against your robots.txt for the homepage (RFC 9309 matching)." : "No robots.txt — all crawlers are allowed by default."} />
        <table className="w-full text-left text-[13px]">
          <thead className="bg-sunken/60 text-[12px] text-muted">
            <tr>
              <th className="px-5 py-2 font-medium">User agent</th>
              <th className="px-3 py-2 font-medium">Operator</th>
              <th className="hidden px-3 py-2 font-medium sm:table-cell">Purpose</th>
              <th className="px-3 py-2 font-medium">Access</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.agent} className="border-t border-line/70">
                <td className="px-5 py-2 font-mono text-[12px] text-fg">{r.agent}</td>
                <td className="px-3 py-2 text-muted">{r.owner}</td>
                <td className="hidden px-3 py-2 text-muted sm:table-cell">{r.purpose}</td>
                <td className="px-3 py-2">{r.verdict.allowed ? <Badge tone="good">Allowed</Badge> : <Badge tone={r.purpose === "training" ? "neutral" : "bad"}>Blocked{r.verdict.rule ? ` · ${r.verdict.rule.path}` : ""}</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <IssuesPanel audit={audit} categories={["ai-readiness"]} title="AI search readiness" />
    </div>
  );
}
