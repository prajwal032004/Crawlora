"use client";
import { motion } from "motion/react";
import { Square } from "lucide-react";
import { useAudit } from "@/lib/store";
import { Button, Card } from "@/components/ui/primitives";
import { cn, pathOnly } from "@/lib/utils";

const PHASES = [
  { id: "robots", label: "robots.txt" },
  { id: "sitemap", label: "Sitemaps" },
  { id: "crawl", label: "Crawling pages" },
  { id: "links", label: "Checking links" },
  { id: "images", label: "Checking images" },
  { id: "done", label: "Scoring" },
];

export function LiveProgress() {
  const { url, progress, log, controller } = useAudit();
  const phaseIdx = Math.max(0, PHASES.findIndex((p) => p.id === progress?.phase));
  const pct = progress ? Math.min(100, (progress.crawled / Math.max(1, progress.total)) * 100) : 0;
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="scribble text-xl">reading every page so you don&apos;t have to</p>
      <h1 className="display mt-1 text-4xl text-fg">Auditing</h1>
      <p className="mt-1 truncate font-mono text-sm text-muted">{url}</p>

      <Card className="mt-8 p-5">
        <div className="flex items-center justify-between text-sm">
          <span className="font-medium text-fg">{progress?.message ?? "Starting…"}</span>
          <span className="tabular-nums text-muted">
            {progress?.crawled ?? 0} / {progress?.total ?? "–"} pages
          </span>
        </div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <motion.div className="h-full rounded-full bg-accent" animate={{ width: `${progress?.phase === "crawl" || !progress ? Math.max(pct, 3) : 100}%` }} transition={{ type: "spring", stiffness: 80, damping: 20 }} />
        </div>
        <ol className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6">
          {PHASES.map((p, i) => (
            <li key={p.id} className="flex items-center gap-2 text-[12px]">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", i < phaseIdx ? "bg-good" : i === phaseIdx ? "animate-pulse bg-accent" : "bg-line-strong")} />
              <span className={cn(i <= phaseIdx ? "text-fg" : "text-subtle")}>{p.label}</span>
            </li>
          ))}
        </ol>
      </Card>

      <Card className="mt-4 overflow-hidden">
        <div className="border-b border-line px-4 py-2 text-[12px] font-medium text-muted">Live log</div>
        <ul className="scroll-thin h-64 overflow-y-auto font-mono text-[12px]">
          {log.length === 0 && <li className="px-4 py-3 text-subtle">Waiting for the first response…</li>}
          {log.map((l, i) => (
            <motion.li key={`${l.url}-${i}`} initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 border-b border-line/60 px-4 py-1.5">
              <span className={cn("w-9 tabular-nums", l.status >= 400 || l.status === 0 ? "text-bad" : l.status >= 300 ? "text-warn" : "text-good")}>{l.status || "ERR"}</span>
              <span className="min-w-0 flex-1 truncate text-fg">{pathOnly(l.url)}</span>
              <span className="tabular-nums text-subtle">{l.ms} ms</span>
            </motion.li>
          ))}
        </ul>
      </Card>
      <div className="mt-4 flex justify-end">
        <Button variant="outline" size="sm" onClick={() => controller?.abort()}>
          <Square className="h-3.5 w-3.5" /> Stop
        </Button>
      </div>
    </div>
  );
}
