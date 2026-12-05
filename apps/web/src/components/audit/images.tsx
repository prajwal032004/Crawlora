"use client";
import { memo, useDeferredValue, useMemo, useState } from "react";
import { AlertTriangle, ExternalLink, ImageOff, Images, Search } from "lucide-react";
import type { AuditResult } from "@sitelens/core";
import { Badge, Card, CardHeader, CopyButton, EmptyState, Input, Stat } from "@/components/ui/primitives";
import { cn, formatBytes, pathOnly } from "@/lib/utils";
import { IssuesPanel } from "./issues";

const IMAGE_RULES = ["images/dimensions", "images/lazy-loading", "images/lcp-lazy"];
const PAGE_SIZE = 48;
const HEAVY = 200 * 1024;
const MODERN = /\.(avif|webp)(\?|#|$)/i;

interface ImageRow {
  url: string;
  alts: Set<string>;
  missingAlt: boolean;
  emptyAlt: boolean;
  width?: string;
  height?: string;
  lazy: boolean;
  pages: Set<string>;
  bytes?: number;
  status?: number;
  contentType?: string;
  error?: string;
  format: string;
}

type Filter = "all" | "missing-alt" | "heavy" | "broken" | "legacy" | "no-size";

const FILTERS: { id: Filter; label: string; test: (r: ImageRow) => boolean }[] = [
  { id: "all", label: "All", test: () => true },
  { id: "missing-alt", label: "Missing alt", test: (r) => r.missingAlt },
  { id: "heavy", label: "Over 200 KB", test: (r) => (r.bytes ?? 0) > HEAVY },
  { id: "broken", label: "Broken", test: (r) => r.status !== undefined && (r.status === 0 || r.status >= 400) },
  { id: "legacy", label: "Not WebP/AVIF", test: (r) => !isModern(r) && r.format !== "svg" },
  { id: "no-size", label: "No width/height", test: (r) => !r.width || !r.height },
];

function isModern(r: ImageRow) {
  return MODERN.test(r.url) || /image\/(avif|webp)/.test(r.contentType ?? "");
}

function formatOf(url: string, contentType?: string): string {
  const ct = contentType?.match(/image\/([a-z0-9+.-]+)/i)?.[1];
  if (ct) return ct.replace("svg+xml", "svg").replace("jpeg", "jpg");
  if (url.startsWith("data:")) return url.slice(5, url.indexOf(";")).replace("image/", "") || "data";
  return url.split(/[?#]/)[0]!.match(/\.([a-z0-9]{2,5})$/i)?.[1]?.toLowerCase() ?? "?";
}

/** Aggregate every <img> across crawled pages into one row per image URL, joined with network checks. */
function collect(audit: AuditResult): ImageRow[] {
  const checks = new Map(audit.crawl.imageChecks.map((c) => [c.url, c]));
  const rows = new Map<string, ImageRow>();
  for (const page of audit.crawl.pages) {
    for (const img of page.data?.images ?? []) {
      if (!img.url) continue;
      let r = rows.get(img.url);
      if (!r) {
        const c = checks.get(img.url);
        r = {
          url: img.url,
          alts: new Set(),
          missingAlt: false,
          emptyAlt: false,
          width: img.width,
          height: img.height,
          lazy: img.loading === "lazy",
          pages: new Set(),
          bytes: c?.bytes,
          status: c?.status,
          contentType: c?.contentType,
          error: c?.error,
          format: formatOf(img.url, c?.contentType),
        };
        rows.set(img.url, r);
      }
      r.pages.add(page.finalUrl);
      if (img.alt === null) r.missingAlt = true;
      else if (img.alt.trim() === "") r.emptyAlt = true;
      else r.alts.add(img.alt.trim());
      r.width ??= img.width;
      r.height ??= img.height;
    }
  }
  return [...rows.values()].sort((a, b) => b.pages.size - a.pages.size || (b.bytes ?? 0) - (a.bytes ?? 0));
}

export function ImagesPanel({ audit }: { audit: AuditResult }) {
  const all = useMemo(() => collect(audit), [audit]);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const query = useDeferredValue(q.trim().toLowerCase());
  const [limit, setLimit] = useState(PAGE_SIZE);

  const counts = useMemo(() => Object.fromEntries(FILTERS.map((f) => [f.id, all.filter(f.test).length])) as Record<Filter, number>, [all]);
  const rows = useMemo(() => {
    const test = FILTERS.find((f) => f.id === filter)!.test;
    return all.filter((r) => test(r) && (!query || r.url.toLowerCase().includes(query) || [...r.alts].some((a) => a.toLowerCase().includes(query))));
  }, [all, filter, query]);

  const totalBytes = all.reduce((n, r) => n + (r.bytes ?? 0), 0);
  const measured = all.filter((r) => r.bytes !== undefined).length;

  return (
    <div className="space-y-4">
      <Card>
        <div className="grid grid-cols-2 gap-6 p-5 sm:grid-cols-4 lg:grid-cols-6">
          <Stat label="Unique images" value={all.length} hint={`on ${audit.stats.htmlPages} pages`} />
          <Stat label="Missing alt" value={<span className={counts["missing-alt"] ? "text-bad" : ""}>{counts["missing-alt"]}</span>} />
          <Stat label="Broken" value={<span className={counts.broken ? "text-bad" : ""}>{counts.broken}</span>} hint={`${measured} checked`} />
          <Stat label="Over 200 KB" value={<span className={counts.heavy ? "text-warn" : ""}>{counts.heavy}</span>} />
          <Stat label="Not WebP/AVIF" value={counts.legacy} />
          <Stat label="Weight checked" value={formatBytes(totalBytes)} hint={measured < all.length ? `${measured} of ${all.length} images` : "all images"} />
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Image gallery"
          description="Every image found during the crawl, with its URL, alt text, size and where it is used. Previews load directly from the audited site."
        />
        <div className="flex flex-col gap-3 border-b border-line px-5 py-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Filter images">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                role="radio"
                aria-checked={filter === f.id}
                onClick={() => {
                  setFilter(f.id);
                  setLimit(PAGE_SIZE);
                }}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition",
                  filter === f.id ? "border-accent bg-accent-soft text-fg" : "border-line text-muted hover:bg-sunken hover:text-fg",
                )}
              >
                {f.label}
                <span className="tabular-nums text-subtle">{counts[f.id]}</span>
              </button>
            ))}
          </div>
          <div className="relative w-full lg:w-72">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-subtle" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search URL or alt text" className="pl-8" aria-label="Search images" />
          </div>
        </div>

        {rows.length === 0 ? (
          <EmptyState icon={<Images className="h-5 w-5" />} title={all.length ? "No images match" : "No images found"} description={all.length ? "Try another filter or search." : "None of the crawled pages contain <img> elements."} />
        ) : (
          <>
            <ul className="grid gap-px bg-line sm:grid-cols-2 xl:grid-cols-3 [&>*]:min-w-0">
              {rows.slice(0, limit).map((r) => (
                <ImageCard key={r.url} row={r} />
              ))}
            </ul>
            {rows.length > limit && (
              <div className="flex items-center justify-center gap-3 border-t border-line p-4 text-[13px] text-muted">
                Showing {limit} of {rows.length}
                <button className="rounded-md border border-line-strong px-3 py-1.5 font-medium text-fg hover:bg-sunken" onClick={() => setLimit((l) => l + PAGE_SIZE)}>
                  Show {Math.min(PAGE_SIZE, rows.length - limit)} more
                </button>
              </div>
            )}
          </>
        )}
      </Card>

      <IssuesPanel audit={audit} categories={["images"]} title="Image SEO issues" extraRules={IMAGE_RULES} />
    </div>
  );
}

const ImageCard = memo(function ImageCard({ row: r }: { row: ImageRow }) {
  const [failed, setFailed] = useState(false);
  const broken = r.status !== undefined && (r.status === 0 || r.status >= 400);
  const alt = [...r.alts][0];
  const pages = [...r.pages];
  return (
    <li className="flex flex-col bg-elev">
      <a
        href={r.url}
        target="_blank"
        rel="noreferrer noopener"
        className="group relative flex aspect-[16/10] items-center justify-center overflow-hidden bg-[length:16px_16px] bg-sunken [background-image:conic-gradient(var(--line)_25%,transparent_0_50%,var(--line)_0_75%,transparent_0)]"
        title="Open image in a new tab"
      >
        {failed || broken ? (
          <span className="flex flex-col items-center gap-1.5 text-[12px] text-muted">
            <ImageOff className="h-6 w-6" />
            {broken ? `HTTP ${r.status || "error"}` : "Preview unavailable"}
          </span>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={r.url}
            alt={alt ?? ""}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setFailed(true)}
            className="max-h-full max-w-full object-contain transition duration-300 group-hover:scale-[1.03]"
          />
        )}
        <span className="absolute left-2 top-2 flex gap-1">
          <Badge className="bg-elev/90 uppercase backdrop-blur">{r.format}</Badge>
          {r.bytes !== undefined && <Badge tone={r.bytes > HEAVY ? "warn" : "neutral"} className="bg-elev/90 backdrop-blur">{formatBytes(r.bytes)}</Badge>}
        </span>
        <ExternalLink className="absolute right-2 top-2 h-4 w-4 text-white opacity-0 drop-shadow transition group-hover:opacity-100" />
      </a>
      <div className="flex flex-1 flex-col gap-2 p-3.5">
        <div className="flex items-start gap-1.5">
          <a href={r.url} target="_blank" rel="noreferrer noopener" className="min-w-0 flex-1 break-all font-mono text-[11.5px] leading-snug text-fg hover:text-accent" title={r.url}>
            {r.url.startsWith("data:") ? `${r.url.slice(0, 60)}…` : r.url}
          </a>
          <CopyButton text={r.url} label="Copy URL" className="shrink-0" />
        </div>
        <div className="text-[12px] leading-snug">
          {r.missingAlt ? (
            <span className="inline-flex items-center gap-1 text-bad">
              <AlertTriangle className="h-3.5 w-3.5" /> No alt attribute
            </span>
          ) : alt ? (
            <span className="text-muted">
              <span className="text-subtle">alt: </span>“{alt}”
            </span>
          ) : (
            <span className="text-subtle">alt=&quot;&quot; (decorative)</span>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-1.5 text-[11px]">
          <Badge tone={r.width && r.height ? "neutral" : "warn"}>{r.width && r.height ? `${r.width}×${r.height}` : "no width/height"}</Badge>
          {r.lazy && <Badge>lazy</Badge>}
          {!isModern(r) && r.format !== "svg" && <Badge tone="warn">legacy format</Badge>}
          <span className="ml-auto text-subtle" title={pages.slice(0, 10).join("\n")}>
            on {pages.length} page{pages.length === 1 ? "" : "s"} · {pathOnly(pages[0]!)}
          </span>
        </div>
      </div>
    </li>
  );
});

