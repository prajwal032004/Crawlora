"use client";
import { useEffect, useMemo, useState } from "react";
import { normalizeUrl, type AuditResult, type CrawledPage, type PageData } from "@sitelens/core";
import { Card, CardHeader, Select } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { IssuesPanel } from "./issues";

type HtmlPage = CrawledPage & { data: PageData };

function useImageSize(src: string | undefined) {
  const [state, setState] = useState<{ w: number; h: number } | "error" | null>(null);
  useEffect(() => {
    setState(null);
    if (!src) return;
    const img = new Image();
    img.referrerPolicy = "no-referrer";
    img.onload = () => setState({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => setState("error");
    img.src = src;
  }, [src]);
  return state;
}

export function SocialPanel({ audit }: { audit: AuditResult }) {
  const pages = useMemo(() => audit.crawl.pages.filter((p): p is HtmlPage => !!p.data && p.status === 200), [audit]);
  const [url, setUrl] = useState(pages[0]?.finalUrl ?? "");
  const page = pages.find((p) => p.finalUrl === url) ?? pages[0];
  if (!page) return null;
  const d = page.data;
  const title = d.og["og:title"] ?? d.twitter["twitter:title"] ?? d.title ?? "";
  const desc = d.og["og:description"] ?? d.twitter["twitter:description"] ?? d.metaDescription ?? "";
  const rawImg = d.og["og:image"] ?? d.twitter["twitter:image"];
  const img = rawImg ? (normalizeUrl(rawImg, page.finalUrl) ?? undefined) : undefined;
  const host = new URL(page.finalUrl).hostname.replace(/^www\./, "");
  const size = useImageSize(img);
  const card = d.twitter["twitter:card"] ?? (img ? "summary_large_image (fallback)" : "summary");

  const rows: [string, string | undefined][] = [
    ["og:title", d.og["og:title"]],
    ["og:description", d.og["og:description"]],
    ["og:image", d.og["og:image"]],
    ["og:url", d.og["og:url"]],
    ["og:type", d.og["og:type"]],
    ["og:site_name", d.og["og:site_name"]],
    ["twitter:card", d.twitter["twitter:card"]],
    ["twitter:site", d.twitter["twitter:site"]],
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto text-lg font-semibold text-fg">Social sharing previews</h2>
        <Select value={page.finalUrl} onChange={setUrl} options={pages.map((p) => ({ value: p.finalUrl, label: new URL(p.finalUrl).pathname }))} className="max-w-xs" />
      </div>
      <div className="grid gap-4 lg:grid-cols-12 [&>*]:min-w-0">
        <div className="space-y-4 lg:col-span-7">
          <Card className="overflow-hidden">
            <CardHeader title="Large card" description="Approximation of Facebook / LinkedIn / Slack link unfurls" />
            <div className="p-5">
              <div className="overflow-hidden rounded-lg border border-line bg-sunken">
                <div className="flex aspect-[1.91/1] items-center justify-center bg-line/40">
                  {img && size !== "error" ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  ) : (
                    <span className="scribble text-xl">{img ? "image failed to load" : "no share image"}</span>
                  )}
                </div>
                <div className="space-y-1 px-4 py-3">
                  <div className="text-[11px] uppercase tracking-wide text-subtle">{host}</div>
                  <div className="line-clamp-2 text-[15px] font-semibold text-fg">{title || <span className="text-bad">Missing title</span>}</div>
                  <div className="line-clamp-2 text-[13px] text-muted">{desc || <span className="text-bad">Missing description</span>}</div>
                </div>
              </div>
            </div>
          </Card>
          <Card className="overflow-hidden">
            <CardHeader title="X (Twitter) card" description={`Layout: ${card}`} />
            <div className="p-5">
              <div className={cn("overflow-hidden rounded-2xl border border-line", d.twitter["twitter:card"] === "summary" && "flex")}>
                <div className={cn("bg-line/40", d.twitter["twitter:card"] === "summary" ? "h-28 w-28 shrink-0" : "aspect-[2/1]")}>
                  {img && size !== "error" && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={img} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                  )}
                </div>
                <div className="px-4 py-3">
                  <div className="text-[13px] text-subtle">{host}</div>
                  <div className="line-clamp-1 text-[14px] text-fg">{d.twitter["twitter:title"] ?? title}</div>
                </div>
              </div>
            </div>
          </Card>
        </div>
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader title="Image check" description="Measured in your browser by loading the image" />
            <div className="space-y-1.5 px-5 py-4 text-[13px]">
              <div className="flex justify-between gap-4">
                <span className="text-muted">Dimensions</span>
                <span className={cn("font-mono", size && size !== "error" && (size.w < 1200 || size.h < 630) ? "text-warn" : "text-fg")}>{!img ? "—" : size === null ? "loading…" : size === "error" ? "failed to load" : `${size.w}×${size.h}`}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Aspect ratio</span>
                <span className="font-mono text-fg">{size && size !== "error" ? (size.w / size.h).toFixed(2) + " : 1" : "—"}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-muted">Recommended</span>
                <span className="font-mono text-fg">1200×630 (1.91 : 1)</span>
              </div>
            </div>
          </Card>
          <Card>
            <CardHeader title="Tags found" />
            <dl className="divide-y divide-line">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-5 py-2 text-[12px]">
                  <dt className="font-mono text-muted">{k}</dt>
                  <dd className={cn("min-w-0 break-words font-mono", v ? "text-fg" : "text-subtle")}>{v ?? "missing"}</dd>
                </div>
              ))}
            </dl>
          </Card>
        </div>
      </div>
      <IssuesPanel audit={audit} categories={["social"]} />
    </div>
  );
}
