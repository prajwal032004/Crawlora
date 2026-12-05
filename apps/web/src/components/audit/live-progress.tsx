"use client";
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Square } from "lucide-react";
import { useAudit } from "@/lib/store";
import { Button, Card, Spinner } from "@/components/ui/primitives";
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
  // Overall progress across phases, so the bar keeps moving after crawling finishes.
  const overall = Math.round(progress?.phase === "crawl" ? 10 + pct * 0.6 : Math.min(98, ((phaseIdx + (progress ? 0.5 : 0.1)) / PHASES.length) * 100));
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(started);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const elapsed = Math.floor((now - started) / 1000);
  return (
    <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
      <p className="scribble text-xl">reading every page so you don&apos;t have to</p>
      <h1 className="display mt-1 text-4xl text-fg">Auditing</h1>
      <p className="mt-1 truncate font-mono text-sm text-muted">{url}</p>

      <Card className="mt-8 p-5">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="flex min-w-0 items-center gap-2.5 font-medium text-fg">
            <Spinner className="h-4 w-4 shrink-0" />
            <span className="truncate">{progress?.message ?? "Starting…"}</span>
          </span>
          <span className="shrink-0 tabular-nums text-muted">
            {progress?.crawled ?? 0} / {progress?.total ?? "–"} pages · {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
          </span>
        </div>
        <div className="relative mt-3 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-label="Audit progress" aria-valuenow={overall} aria-valuemin={0} aria-valuemax={100}>
          <motion.div className="progress-shine h-full rounded-full bg-gradient-to-r from-accent to-[#22d3ee]" initial={{ width: "3%" }} animate={{ width: `${Math.max(overall, 3)}%` }} transition={{ type: "spring", stiffness: 60, damping: 20 }} />
        </div>
        <div className="mt-1.5 text-right text-[12px] tabular-nums text-subtle">{overall}%</div>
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
            <li key={`${l.url}-${log.length - i}`} className={cn("flex items-center gap-3 border-b border-line/60 px-4 py-1.5", i === 0 && "fade-in")}>
              <span className={cn("w-9 tabular-nums", l.status >= 400 || l.status === 0 ? "text-bad" : l.status >= 300 ? "text-warn" : "text-good")}>{l.status || "ERR"}</span>
              <span className="min-w-0 flex-1 truncate text-fg">{pathOnly(l.url)}</span>
              <span className="tabular-nums text-subtle">{l.ms} ms</span>
            </li>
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
