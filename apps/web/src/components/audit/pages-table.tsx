"use client";
import { useMemo, useState } from "react";
import { flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { Search } from "lucide-react";
import type { AuditResult, CrawledPage } from "@sitelens/core";
import { Card, Input } from "@/components/ui/primitives";
import { cn, pathOnly } from "@/lib/utils";

const statusTone = (s: number) => (s === 0 ? "text-bad" : s >= 400 ? "text-bad" : s >= 300 ? "text-warn" : "text-good");

export function PagesTable({ audit }: { audit: AuditResult }) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [filter, setFilter] = useState("");
  const issuesByUrl = useMemo(() => {
    const m = new Map<string, number>();
    audit.findings.forEach((f) => f.severity !== "info" && m.set(f.url, (m.get(f.url) ?? 0) + 1));
    return m;
  }, [audit]);

  const columns = useMemo<ColumnDef<CrawledPage>[]>(
    () => [
      { accessorKey: "status", header: "Status", size: 70, cell: ({ row }) => <span className={cn("font-mono text-[12px] tabular-nums", statusTone(row.original.status))}>{row.original.blockedByRobots ? "robots" : row.original.status || "ERR"}</span> },
      {
        id: "url",
        header: "URL",
        accessorFn: (p) => p.url,
        cell: ({ row }) => (
          <a href={row.original.url} target="_blank" rel="noreferrer" className="block truncate font-mono text-[12px] text-fg hover:text-accent" title={row.original.url}>
            {pathOnly(row.original.url)}
            {row.original.redirects.length > 0 && <span className="text-warn"> → {pathOnly(row.original.finalUrl)}</span>}
          </a>
        ),
      },
      { id: "title", header: "Title", accessorFn: (p) => p.data?.title ?? "", cell: ({ getValue }) => <span className="block truncate text-[12px] text-muted">{getValue<string>() || "—"}</span> },
      { id: "words", header: "Words", size: 70, accessorFn: (p) => p.data?.wordCount ?? -1, cell: ({ getValue }) => <span className="tabular-nums text-[12px]">{getValue<number>() < 0 ? "—" : getValue<number>()}</span> },
      { accessorKey: "depth", header: "Depth", size: 64, cell: ({ getValue }) => <span className="tabular-nums text-[12px]">{getValue<number>() < 0 ? "sitemap" : getValue<number>()}</span> },
      { accessorKey: "inlinks", header: "Inlinks", size: 70, cell: ({ getValue }) => <span className="tabular-nums text-[12px]">{getValue<number>()}</span> },
      { accessorKey: "timingMs", header: "Resp.", size: 76, cell: ({ getValue }) => <span className="tabular-nums text-[12px] text-muted">{getValue<number>()} ms</span> },
      { id: "issues", header: "Issues", size: 70, accessorFn: (p) => issuesByUrl.get(p.finalUrl) ?? issuesByUrl.get(p.url) ?? 0, cell: ({ getValue }) => <span className={cn("tabular-nums text-[12px]", getValue<number>() ? "text-fg" : "text-subtle")}>{getValue<number>()}</span> },
    ],
    [issuesByUrl],
  );
  const table = useReactTable({
    data: audit.crawl.pages,
    columns,
    state: { sorting, globalFilter: filter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setFilter,
    globalFilterFn: (row, _id, value: string) => `${row.original.url} ${row.original.data?.title ?? ""} ${row.original.status}`.toLowerCase().includes(value.toLowerCase()),
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const hidden = (id: string) => (["title", "inlinks", "timingMs"].includes(id) ? "hidden lg:table-cell" : id === "depth" || id === "words" ? "hidden sm:table-cell" : "");

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold text-fg">
          Crawled URLs <span className="text-muted">({table.getFilteredRowModel().rows.length})</span>
        </h2>
        <div className="relative w-72">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-subtle" />
          <Input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter URLs, titles, status…" className="pl-8" aria-label="Filter pages" />
        </div>
      </div>
      <Card className="overflow-hidden">
        <div className="scroll-thin max-h-[70vh] overflow-auto">
          <table className="w-full table-fixed text-left">
            <thead className="sticky top-0 z-10 border-b border-line bg-sunken text-[12px] text-muted">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id}>
                  {hg.headers.map((h) => (
                    <th key={h.id} style={{ width: ["url", "title"].includes(h.column.id) ? undefined : h.column.columnDef.size }} className={cn("cursor-pointer select-none px-3 py-2 font-medium hover:text-fg", hidden(h.column.id))} onClick={h.column.getToggleSortingHandler()}>
                      {flexRender(h.column.columnDef.header, h.getContext())}
                      {{ asc: " ↑", desc: " ↓" }[h.column.getIsSorted() as string] ?? ""}
                    </th>
                  ))}
                </tr>
              ))}
            </thead>
            <tbody>
              {table.getRowModel().rows.map((r) => (
                <tr key={r.id} className="border-b border-line/70 hover:bg-sunken/60">
                  {r.getVisibleCells().map((c) => (
                    <td key={c.id} className={cn("px-3 py-2", hidden(c.column.id))}>
                      {flexRender(c.column.columnDef.cell, c.getContext())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
