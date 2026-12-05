"use client";
import { Fragment, useDeferredValue, useMemo, useState } from "react";
import { getCoreRowModel, getExpandedRowModel, getSortedRowModel, useReactTable, flexRender, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { ChevronDown, ChevronRight, ExternalLink, Search } from "lucide-react";
import { CATEGORY_LABELS, SEVERITIES, type AuditResult, type Category, type Finding, type Severity } from "@sitelens/core";
import { Badge, Card, CodeBlock, EmptyState, Input, SeverityBadge } from "@/components/ui/primitives";
import { cn, pathOnly } from "@/lib/utils";

interface Group {
  key: string;
  title: string;
  ruleId: string;
  severity: Severity;
  category: Category;
  findings: Finding[];
}

const NO_RULES: string[] = [];
const SEV_RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };

export function IssuesPanel({
  audit,
  categories,
  title,
  initialQuery = "",
  extraRules = NO_RULES,
  schemaInventory = false,
}: {
  audit: AuditResult;
  categories?: Category[];
  title?: string;
  initialQuery?: string;
  extraRules?: string[];
  schemaInventory?: boolean;
}) {
  const [q, setQ] = useState(initialQuery);
  const query = useDeferredValue(q.trim().toLowerCase());
  const [sev, setSev] = useState<Set<Severity>>(new Set(SEVERITIES));
  const [cat, setCat] = useState<Category | "all">("all");
  const [sorting, setSorting] = useState<SortingState>([]);

  const scoped = useMemo(() => audit.findings.filter((f) => !categories || categories.includes(f.category) || extraRules.includes(f.ruleId)), [audit, categories, extraRules]);
  const groups = useMemo(() => {
    const m = new Map<string, Group>();
    for (const f of scoped) {
      if (!sev.has(f.severity)) continue;
      if (cat !== "all" && f.category !== cat) continue;
      if (query) {
        const hay = `${f.title} ${f.url} ${f.ruleId} ${f.evidence.map((e) => e.value).join(" ")}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }
      const key = `${f.ruleId}|${f.title}`;
      const g = m.get(key) ?? { key, title: f.title, ruleId: f.ruleId, severity: f.severity, category: f.category, findings: [] };
      if (SEV_RANK[f.severity] < SEV_RANK[g.severity]) g.severity = f.severity;
      g.findings.push(f);
      m.set(key, g);
    }
    return [...m.values()].sort((a, b) => SEV_RANK[a.severity] - SEV_RANK[b.severity] || b.findings.length - a.findings.length);
  }, [scoped, sev, cat, query]);

  const columns = useMemo<ColumnDef<Group>[]>(
    () => [
      {
        id: "expander",
        header: "",
        size: 32,
        cell: ({ row }) => (row.getIsExpanded() ? <ChevronDown className="h-4 w-4 text-muted" /> : <ChevronRight className="h-4 w-4 text-subtle" />),
      },
      { accessorKey: "severity", header: "Severity", size: 110, sortingFn: (a, b) => SEV_RANK[a.original.severity] - SEV_RANK[b.original.severity], cell: ({ row }) => <SeverityBadge severity={row.original.severity} /> },
      {
        accessorKey: "title",
        header: "Issue",
        cell: ({ row }) => (
          <div className="min-w-0">
            <div className="truncate text-[13px] font-medium text-fg">{row.original.title}</div>
            <div className="font-mono text-[11px] text-subtle">{row.original.ruleId}</div>
          </div>
        ),
      },
      { accessorKey: "category", header: "Category", size: 170, cell: ({ row }) => <span className="text-[12px] text-muted">{CATEGORY_LABELS[row.original.category]}</span> },
      { id: "count", header: "URLs", size: 70, accessorFn: (g) => g.findings.length, cell: ({ getValue }) => <span className="tabular-nums text-[13px] text-fg">{getValue<number>()}</span> },
    ],
    [],
  );

  const table = useReactTable({
    data: groups,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getExpandedRowModel: getExpandedRowModel(),
    getRowCanExpand: () => true,
    getRowId: (g) => g.key,
  });

  const presentCats = [...new Set(scoped.map((f) => f.category))];
  const schemaTypes = schemaInventory ? inventory(audit) : null;

  return (
    <div className="space-y-4">
      {schemaTypes && (
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-fg">Structured data inventory</h3>
          {schemaTypes.length === 0 ? (
            <p className="mt-1 text-sm text-muted">No JSON-LD, Microdata or RDFa found on crawled pages. Generate markup in the Fixes tab.</p>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              {schemaTypes.map(([t, n]) => (
                <Badge key={t} tone="accent">
                  {t} <span className="text-muted">· {n} page{n === 1 ? "" : "s"}</span>
                </Badge>
              ))}
            </div>
          )}
        </Card>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        {title && <h2 className="mr-auto text-lg font-semibold text-fg">{title}</h2>}
        <div className="relative sm:w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-subtle" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter issues, URLs, evidence…" className="pl-8" aria-label="Filter issues" />
        </div>
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Severity filter">
          {SEVERITIES.map((s) => {
            const on = sev.has(s);
            const n = scoped.filter((f) => f.severity === s).length;
            return (
              <button
                key={s}
                onClick={() => setSev((prev) => {
                  const next = new Set(prev);
                  if (next.has(s)) next.delete(s);
                  else next.add(s);
                  return next;
                })}
                aria-pressed={on}
                className={cn("rounded-md border px-2 py-1 text-[12px] capitalize transition", on ? "border-line-strong bg-elev text-fg" : "border-transparent text-subtle line-through")}
              >
                {s} <span className="tabular-nums text-muted">{n}</span>
              </button>
            );
          })}
        </div>
        {!categories && (
          <select value={cat} onChange={(e) => setCat(e.target.value as Category | "all")} className="h-8 rounded-md border border-line bg-elev px-2 text-[13px] text-fg" aria-label="Category filter">
            <option value="all">All categories</option>
            {presentCats.map((c) => (
              <option key={c} value={c}>
                {CATEGORY_LABELS[c]}
              </option>
            ))}
          </select>
        )}
      </div>

      <Card className="overflow-hidden">
        {groups.length === 0 ? (
          <EmptyState title={scoped.length ? "No matches" : "Nothing to fix here"} scribble={scoped.length ? undefined : "clean as a whistle"} description={scoped.length ? "Try clearing filters." : "No findings in this category for the crawled pages."} />
        ) : (
          <table className="w-full table-fixed text-left">
            <thead className="border-b border-line bg-sunken/60 text-[12px] text-muted">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th
                      key={h.id}
                      style={{ width: h.column.columnDef.size && h.column.id !== "title" ? h.column.columnDef.size : undefined }}
                      className={cn("px-3 py-2 font-medium", h.column.id === "category" && "hidden md:table-cell", h.column.getCanSort() && "cursor-pointer select-none hover:text-fg")}
                      onClick={h.column.getToggleSortingHandler()}
                    >
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {{ asc: " ↑", desc: " ↓" }[h.column.getIsSorted() as string] ?? ""}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((row) => (
                <Fragment key={row.id}>
                  <tr
                    className={cn("cursor-pointer border-b border-line transition hover:bg-sunken/70", row.getIsExpanded() && "bg-sunken/50")}
                    onClick={row.getToggleExpandedHandler()}
                    aria-expanded={row.getIsExpanded()}
                    tabIndex={0}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), row.toggleExpanded())}
                  >
                    {row.getVisibleCells().map((cell) => (
                      <td key={cell.id} className={cn("px-3 py-2.5 align-middle", cell.column.id === "category" && "hidden md:table-cell")}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </td>
                    ))}
                  </tr>
                  {row.getIsExpanded() && (
                    <tr className="border-b border-line bg-sunken/30">
                      <td colSpan={columns.length} className="px-4 py-4 sm:px-11">
                        <GroupDetail group={row.original} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function GroupDetail({ group }: { group: Group }) {
  const [limit, setLimit] = useState(10);
  const f = group.findings[0]!;
  const withCode = group.findings.find((x) => x.fixCode);
  return (
    <div className="grid gap-5 lg:grid-cols-2 [&>*]:min-w-0">
      <div className="space-y-4 text-[13px] leading-relaxed">
        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">Why it matters</h4>
          <p className="text-fg">{f.explanation}</p>
        </section>
        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">How to fix</h4>
          <p className="text-fg">{f.fix}</p>
        </section>
        <section>
          <h4 className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-subtle">How to verify</h4>
          <p className="text-fg">{f.verify}</p>
        </section>
        <div className="flex flex-wrap items-center gap-2">
          <Badge>{f.source === "measured" ? "Measured" : f.source === "heuristic" ? "Heuristic" : "Static analysis"}</Badge>
          {f.docs && (
            <a href={f.docs} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[12px] text-accent hover:underline">
              Reference <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
        {withCode?.fixCode && <CodeBlock code={withCode.fixCode.code} title={withCode.fixCode.label} language={withCode.fixCode.language} maxHeight={240} />}
      </div>
      <div>
        <h4 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-subtle">Affected URLs & evidence ({group.findings.length})</h4>
        <ul className="space-y-2">
          {group.findings.slice(0, limit).map((x) => (
            <li key={x.id} className="rounded-lg border border-line bg-elev p-3">
              <a href={x.url} target="_blank" rel="noreferrer" className="block truncate font-mono text-[12px] text-fg hover:text-accent" title={x.url}>
                {pathOnly(x.url)}
              </a>
              {x.evidence.length > 0 && (
                <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[12px]">
                  {x.evidence.map((e, i) => (
                    <Fragment key={i}>
                      <dt className="text-subtle">{e.label}</dt>
                      <dd className="min-w-0 whitespace-pre-wrap break-words font-mono text-muted">{e.value}</dd>
                    </Fragment>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ul>
        {group.findings.length > limit && (
          <button onClick={() => setLimit((l) => l + 25)} className="mt-2 text-[12px] text-accent hover:underline">
            Show {Math.min(25, group.findings.length - limit)} more
          </button>
        )}
      </div>
    </div>
  );
}

function inventory(audit: AuditResult): [string, number][] {
  const m = new Map<string, number>();
  for (const p of audit.crawl.pages) {
    if (!p.data) continue;
    for (const t of new Set([...p.data.jsonLd.flatMap((b) => b.types), ...p.data.microdataTypes.map((t) => `${t} (microdata)`)])) m.set(t, (m.get(t) ?? 0) + 1);
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}
