"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { History, Trash2 } from "lucide-react";
import { diffAudits, type AuditDiff } from "@sitelens/core";
import { db, type StoredAudit } from "@/lib/db";
import { Button, Card, CardHeader, EmptyState, SeverityBadge, PageLoader } from "@/components/ui/primitives";
import { UrlForm } from "@/components/url-form";
import { cn, pathOnly, scoreTone, TONE_TEXT, timeAgo } from "@/lib/utils";

export function HistoryView() {
  const [rows, setRows] = useState<Omit<StoredAudit, "data">[] | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [diff, setDiff] = useState<AuditDiff | null>(null);

  const load = () =>
    db.audits
      .orderBy("createdAt")
      .reverse()
      .filter((a) => a.kind === "primary")
      .toArray()
      .then((list) => setRows(list.map(({ data: _d, ...r }) => r)));
  useEffect(() => {
    load();
  }, []);

  const byHost = useMemo(() => {
    const m = new Map<string, Omit<StoredAudit, "data">[]>();
    rows?.forEach((r) => m.set(r.host, [...(m.get(r.host) ?? []), r]));
    return [...m.entries()];
  }, [rows]);

  useEffect(() => {
    if (selected.length !== 2) return setDiff(null);
    Promise.all(selected.map((id) => db.audits.get(id))).then(([a, b]) => {
      if (!a || !b) return;
      const [older, newer] = a.createdAt < b.createdAt ? [a, b] : [b, a];
      setDiff(diffAudits(older.data, newer.data));
    });
  }, [selected]);

  if (rows === null)
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <h1 className="display text-4xl text-fg">History</h1>
        <p className="mt-1 text-sm text-muted">Past audits saved in this browser. Select two audits of the same site to verify what was fixed and what regressed.</p>
        <PageLoader message="Loading saved audits…" className="min-h-[30vh]" />
      </div>
    );
  if (!rows.length)
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <h1 className="display mb-8 text-center text-4xl text-fg">History</h1>
        <EmptyState icon={<History className="h-5 w-5" />} title="No audits yet" scribble="history starts with one url" description="Audits are saved in this browser automatically." />
        <UrlForm />
      </div>
    );

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="display text-4xl text-fg">History</h1>
        <p className="mt-1 text-sm text-muted">Select two audits of the same site to verify what was fixed and what regressed.</p>
      </div>
      {diff && (
        <Card>
          <CardHeader title={`Change: ${new Date(diff.baseline.createdAt).toLocaleString()} → ${new Date(diff.current.createdAt).toLocaleString()}`} description={`Overall ${diff.baseline.overall} → ${diff.current.overall} (${diff.overallDelta >= 0 ? "+" : ""}${diff.overallDelta})`} />
          <div className="grid gap-4 p-5 md:grid-cols-2">
            {(
              [
                ["Fixed", diff.fixed, "text-good"],
                ["New", diff.introduced, "text-bad"],
              ] as const
            ).map(([label, list, tone]) => (
              <div key={label}>
                <div className={cn("text-sm font-semibold", tone)}>
                  {label} ({list.length})
                </div>
                <ul className="scroll-thin mt-2 max-h-72 space-y-1.5 overflow-y-auto">
                  {list.slice(0, 100).map((f) => (
                    <li key={f.id} className="flex items-center gap-2 text-[12px]">
                      <SeverityBadge severity={f.severity} />
                      <span className="min-w-0 flex-1 truncate text-fg">{f.title}</span>
                      <span className="max-w-[40%] truncate font-mono text-subtle">{pathOnly(f.url)}</span>
                    </li>
                  ))}
                  {list.length === 0 && <li className="text-[12px] text-muted">None</li>}
                </ul>
              </div>
            ))}
          </div>
        </Card>
      )}
      {byHost.map(([host, list]) => (
        <Card key={host}>
          <CardHeader title={host} description={`${list.length} audit${list.length === 1 ? "" : "s"}`} />
          <ul className="divide-y divide-line">
            {list.map((r) => (
              <li key={r.id} className="flex items-center gap-4 px-5 py-2.5">
                <input
                  type="checkbox"
                  aria-label={`Select audit from ${new Date(r.createdAt).toLocaleString()}`}
                  checked={selected.includes(r.id)}
                  onChange={(e) => setSelected((s) => (e.target.checked ? [...s.slice(-1), r.id] : s.filter((x) => x !== r.id)))}
                  className="h-4 w-4 accent-[var(--accent)]"
                />
                <span className={cn("w-10 text-lg font-semibold tabular-nums", TONE_TEXT[scoreTone(r.overall)])}>{r.overall}</span>
                <Link href={`/audit?id=${encodeURIComponent(r.id)}`} className="min-w-0 flex-1 hover:text-accent">
                  <div className="text-[13px] text-fg">{new Date(r.createdAt).toLocaleString()}</div>
                  <div className="text-[12px] text-muted">
                    {r.pages} URLs · {r.findings} findings · {timeAgo(r.createdAt)}
                  </div>
                </Link>
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Delete audit"
                  onClick={async () => {
                    await db.audits.delete(r.id);
                    await db.chats.where("auditId").equals(r.id).delete();
                    setSelected((s) => s.filter((x) => x !== r.id));
                    load();
                  }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
