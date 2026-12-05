"use client";
import { useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChevronDown, ChevronRight, FileText, Folder } from "lucide-react";
import type { AuditResult, CrawledPage } from "@sitelens/core";
import { Card, CardHeader, Stat } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface Node {
  name: string;
  path: string;
  page?: CrawledPage;
  children: Map<string, Node>;
  count: number;
  issues: number;
}

function buildTree(audit: AuditResult): Node {
  const issues = new Map<string, number>();
  audit.findings.forEach((f) => f.severity !== "info" && issues.set(f.url, (issues.get(f.url) ?? 0) + 1));
  const root: Node = { name: new URL(audit.url).hostname, path: "/", children: new Map(), count: 0, issues: 0 };
  for (const p of audit.crawl.pages) {
    let u: URL;
    try {
      u = new URL(p.url);
    } catch {
      continue;
    }
    const parts = u.pathname.split("/").filter(Boolean);
    let node = root;
    root.count++;
    let path = "";
    for (const part of parts) {
      path += `/${part}`;
      if (!node.children.has(part)) node.children.set(part, { name: decodeURIComponent(part), path, children: new Map(), count: 0, issues: 0 });
      node = node.children.get(part)!;
      node.count++;
    }
    node.page = p;
    const n = issues.get(p.finalUrl) ?? issues.get(p.url) ?? 0;
    node.issues += n;
  }
  const sum = (n: Node): number => (n.issues += [...n.children.values()].reduce((s, c) => s + sum(c), 0)) && n.issues;
  sum(root);
  return root;
}

function TreeNode({ node, level }: { node: Node; level: number }) {
  const [open, setOpen] = useState(level < 2);
  const kids = [...node.children.values()].sort((a, b) => b.count - a.count);
  const status = node.page?.status;
  const tone = status === undefined ? "bg-line-strong" : status === 0 || status >= 400 ? "bg-bad" : status >= 300 ? "bg-warn" : "bg-good";
  return (
    <li>
      <div className="flex items-center gap-1.5 rounded-md py-1 pr-2 hover:bg-sunken" style={{ paddingLeft: level * 16 + 4 }}>
        {kids.length ? (
          <button onClick={() => setOpen(!open)} className="text-subtle hover:text-fg" aria-label={open ? "Collapse" : "Expand"} aria-expanded={open}>
            {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        ) : (
          <span className="w-3.5" />
        )}
        {kids.length ? <Folder className="h-3.5 w-3.5 text-subtle" /> : <FileText className="h-3.5 w-3.5 text-subtle" />}
        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", tone)} title={status !== undefined ? `HTTP ${status}` : "not crawled directly"} />
        {node.page ? (
          <a href={node.page.url} target="_blank" rel="noreferrer" className="min-w-0 truncate font-mono text-[12px] text-fg hover:text-accent">
            {level === 0 ? node.name : `/${node.name}`}
          </a>
        ) : (
          <span className="min-w-0 truncate font-mono text-[12px] text-muted">{level === 0 ? node.name : `/${node.name}`}</span>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-3 text-[11px] tabular-nums text-subtle">
          {node.issues > 0 && <span className="text-warn">{node.issues} issues</span>}
          {kids.length > 0 && <span>{node.count} URLs</span>}
          {node.page && node.page.depth >= 0 && <span>depth {node.page.depth}</span>}
        </span>
      </div>
      {open && kids.length > 0 && (
        <ul>
          {kids.slice(0, 200).map((k) => (
            <TreeNode key={k.path} node={k} level={level + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

export function StructurePanel({ audit }: { audit: AuditResult }) {
  const tree = useMemo(() => buildTree(audit), [audit]);
  const depthData = useMemo(() => {
    const m = new Map<string, number>();
    audit.crawl.pages.forEach((p) => {
      const k = p.depth < 0 ? "Sitemap only" : `${p.depth}`;
      m.set(k, (m.get(k) ?? 0) + 1);
    });
    return [...m.entries()].sort((a, b) => (a[0] === "Sitemap only" ? 1 : b[0] === "Sitemap only" ? -1 : Number(a[0]) - Number(b[0]))).map(([depth, pages]) => ({ depth, pages }));
  }, [audit]);
  const orphans = audit.crawl.pages.filter((p) => p.depth === -1 && p.inlinks === 0).length;
  const maxDepth = Math.max(0, ...audit.crawl.pages.map((p) => p.depth));
  const topLinked = [...audit.crawl.pages].filter((p) => p.data).sort((a, b) => b.inlinks - a.inlinks).slice(0, 8);

  return (
    <div className="grid gap-4 lg:grid-cols-12 [&>*]:min-w-0">
      <Card className="lg:col-span-7">
        <CardHeader title="Site architecture" description="URL hierarchy of crawled pages. Dot = HTTP status (green 2xx, amber 3xx, red error)." />
        <ul className="scroll-thin max-h-[70vh] overflow-auto p-2">
          <TreeNode node={tree} level={0} />
        </ul>
      </Card>
      <div className="flex flex-col gap-4 lg:col-span-5">
        <Card className="p-5">
          <div className="grid grid-cols-3 gap-4">
            <Stat label="Max click depth" value={maxDepth} />
            <Stat label="Sitemap URLs" value={audit.crawl.sitemap.urls.length} />
            <Stat label="Orphan candidates" value={audit.crawl.limits.hitPageLimit ? "—" : orphans} hint={audit.crawl.limits.hitPageLimit ? "crawl truncated" : undefined} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Pages by click depth" description="Clicks from the homepage. Aim for important pages within 3." />
          <div className="h-56 p-4" role="img" aria-label={depthData.map((d) => `depth ${d.depth}: ${d.pages} pages`).join(", ")}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depthData} margin={{ top: 4, right: 4, bottom: 0, left: -24 }}>
                <XAxis dataKey="depth" tick={{ fill: "var(--fg-subtle)", fontSize: 11 }} axisLine={{ stroke: "var(--line)" }} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "var(--fg-subtle)", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "var(--bg-sunken)" }} contentStyle={{ background: "var(--bg-elev)", border: "1px solid var(--line)", borderRadius: 8, fontSize: 12, color: "var(--fg)" }} labelFormatter={(l) => `Depth ${l}`} />
                <Bar dataKey="pages" name="Pages" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHeader title="Most linked pages" description="Internal inlinks from crawled pages" />
          <ul className="divide-y divide-line">
            {topLinked.map((p) => (
              <li key={p.url} className="flex items-center gap-3 px-5 py-2">
                <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-fg">{new URL(p.url).pathname}</span>
                <span className="text-[12px] tabular-nums text-muted">{p.inlinks}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
