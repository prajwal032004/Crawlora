"use client";
import { useRef, useState } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

/** Chapter starts (seconds) in public/tour/crawlora-seo-audit-tour.mp4. */
const CHAPTERS = [
  { t: 0, title: "Meet Crawlora" },
  { t: 11.2, title: "Enter a URL" },
  { t: 19.8, title: "The live crawl" },
  { t: 34.1, title: "Overview" },
  { t: 46, title: "Insights" },
  { t: 57.1, title: "Issues" },
  { t: 69.3, title: "Pages & structure" },
  { t: 80.5, title: "Social & images" },
  { t: 93.2, title: "Content & schema" },
  { t: 103.7, title: "Speed & accessibility" },
  { t: 116.4, title: "Security & AI readiness" },
  { t: 126.6, title: "Automatic fixes" },
  { t: 141.8, title: "Export, compare, history" },
  { t: 155, title: "Settings & shortcuts" },
  { t: 162.4, title: "For developers" },
  { t: 170, title: "Your turn" },
];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** Narrated product tour with clickable chapters. Nothing but the poster downloads until play. */
export function Tour() {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);
  const [active, setActive] = useState(-1);

  const playFrom = (t?: number) => {
    const v = video.current;
    if (!v) return;
    setStarted(true);
    if (t !== undefined) v.currentTime = t + 0.05;
    v.play().catch(() => undefined);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_250px]">
      <div className="relative aspect-video self-start overflow-hidden rounded-2xl border border-line-strong bg-black shadow-card">
        <video
          ref={video}
          className="h-full w-full"
          controls={started}
          playsInline
          preload="none"
          poster="/tour/poster.jpg"
          aria-label={`${site.name} video tour`}
          onPlay={() => setStarted(true)}
          onTimeUpdate={(e) => {
            const now = e.currentTarget.currentTime;
            setActive(CHAPTERS.findLastIndex((c) => now >= c.t));
          }}
        >
          <source src="/tour/crawlora-seo-audit-tour.mp4" type="video/mp4" />
          <track kind="captions" src="/tour/crawlora-seo-audit-tour.vtt" srcLang="en" label="English" default />
        </video>
        {!started && (
          <button type="button" onClick={() => playFrom()} className="group absolute inset-0 flex items-center justify-center bg-black/35 transition hover:bg-black/20 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent">
            <span className="flex items-center gap-3 rounded-full bg-white py-3 pl-4 pr-6 text-[15px] font-semibold text-black shadow-xl transition group-hover:scale-105">
              <Play className="h-5 w-5 fill-current" aria-hidden /> Play the tour <span className="font-mono text-[13px] font-normal text-black/60">3:03</span>
            </span>
          </button>
        )}
      </div>
      <div className="relative min-w-0">
        <ol aria-label="Video chapters" className="scroll-thin flex gap-1 overflow-x-auto pb-2 lg:absolute lg:inset-0 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0">
          {CHAPTERS.map((c, i) => (
            <li key={c.t} className="shrink-0">
              <button
                type="button"
                onClick={() => playFrom(c.t)}
                aria-current={i === active ? "true" : undefined}
                className={cn("flex w-full items-baseline gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-sunken hover:text-fg", i === active ? "bg-accent-soft font-medium text-fg" : "text-muted")}
              >
                <span className="font-mono text-[12px] text-accent">{clock(c.t)}</span>
                {c.title}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
