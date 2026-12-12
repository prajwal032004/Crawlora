"use client";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Captions, CaptionsOff, Maximize, Minimize, Pause, PictureInPicture2, Play, RotateCcw, Volume1, Volume2, VolumeX } from "lucide-react";
import { CHAPTERS, clock, tour } from "@/lib/tour";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
const chapterAt = (s: number) => Math.max(0, CHAPTERS.findLastIndex((c) => s >= c.t));
const endOf = (i: number) => CHAPTERS[i + 1]?.t ?? tour.seconds;

/** public/tour/sprite.jpg: one 224×126 frame every 3 seconds, 8 per row. */
function spriteStyle(s: number): CSSProperties {
  const i = Math.min(60, Math.floor(s / 3));
  return { backgroundImage: "url(/tour/sprite.jpg)", backgroundSize: "800% 800%", backgroundPosition: `${((i % 8) / 7) * 100}% ${(Math.floor(i / 8) / 7) * 100}%` };
}

const ctl = "inline-flex h-9 min-w-9 shrink-0 items-center justify-center rounded-lg text-white/85 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-white";

/** Narrated tour with a custom, chaptered player. Nothing but the poster downloads until play. */
export function Tour() {
  const box = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const idle = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [now, setNow] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [captions, setCaptions] = useState(true);
  const [cue, setCue] = useState("");
  const [full, setFull] = useState(false);
  const [bar, setBar] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const active = chapterAt(now);

  const seek = useCallback((s: number) => {
    const v = video.current;
    if (!v) return;
    const t = Math.min(tour.seconds - 0.5, Math.max(0, s));
    v.currentTime = t;
    setNow(t);
    setEnded(false);
  }, []);
  const play = useCallback(() => {
    setStarted(true);
    setEnded(false);
    video.current?.play().catch(() => undefined);
  }, []);
  const toggle = () => (video.current?.paused ? play() : video.current?.pause());
  const jump = (t: number) => {
    seek(t + 0.05);
    play();
  };

  // Deep links: /tour?t=57 opens at that moment (also used by the search engines' "key moments").
  useEffect(() => {
    const t = Number(new URLSearchParams(window.location.search).get("t"));
    if (t > 0 && t < tour.seconds) {
      seek(t);
      play();
    }
  }, [seek, play]);

  // Captions are drawn by us, so they can sit above the control bar.
  useEffect(() => {
    const track = video.current?.textTracks[0];
    if (!track) return;
    track.mode = "hidden";
    const onCue = () => setCue(Array.from(track.activeCues ?? [], (c) => (c as VTTCue).text).join(" "));
    track.addEventListener("cuechange", onCue);
    return () => track.removeEventListener("cuechange", onCue);
  }, []);

  useEffect(() => {
    const onFull = () => setFull(document.fullscreenElement === box.current);
    document.addEventListener("fullscreenchange", onFull);
    return () => {
      document.removeEventListener("fullscreenchange", onFull);
      clearTimeout(idle.current);
    };
  }, []);

  // Keep the current chapter in view inside its own list, without scrolling the page.
  useEffect(() => {
    const ol = list.current;
    const li = ol?.children[active] as HTMLElement | undefined;
    if (!started || !ol || !li) return;
    ol.scrollTo({ left: li.offsetLeft - 12, top: li.offsetTop - ol.clientHeight / 2 + li.clientHeight / 2, behavior: "smooth" });
  }, [active, started]);

  const wake = () => {
    setBar(true);
    clearTimeout(idle.current);
    idle.current = setTimeout(() => setBar(false), 2600);
  };
  const toggleMute = () => {
    const v = video.current;
    if (v) v.muted = !v.muted;
  };
  const changeVolume = (x: number) => {
    const v = video.current;
    if (!v) return;
    v.volume = Math.min(1, Math.max(0, x));
    setVolume(v.volume); // Now, not on the later volumechange event, so quick key presses add up.
    v.muted = x <= 0;
  };
  const toggleFull = () => {
    if (document.fullscreenElement) return void document.exitFullscreen();
    if (box.current?.requestFullscreen) return void box.current.requestFullscreen().catch(() => undefined);
    // iPhone only allows the native full-screen player.
    (video.current as (HTMLVideoElement & { webkitEnterFullscreen?: () => void }) | null)?.webkitEnterFullscreen?.();
  };
  const togglePip = () => {
    if (document.pictureInPictureElement) void document.exitPictureInPicture();
    else void video.current?.requestPictureInPicture?.().catch(() => undefined);
  };
  const nextSpeed = () => {
    const s = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
    if (video.current) video.current.playbackRate = s;
    setSpeed(s);
  };

  const onKey = (e: KeyboardEvent) => {
    if (!started || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const onVolume = (e.target as HTMLElement).dataset.volume !== undefined;
    if (k === " " && (e.target as HTMLElement).tagName === "BUTTON") return; // Space already presses the focused button.
    const t = video.current?.currentTime ?? 0;
    const keys: Record<string, () => void> = {
      " ": toggle, k: toggle, j: () => seek(t - 10), l: () => seek(t + 10), m: toggleMute, c: () => setCaptions((x) => !x), f: toggleFull,
      ...(onVolume ? {} : { arrowleft: () => seek(t - 5), arrowright: () => seek(t + 5), home: () => seek(0), end: () => seek(tour.seconds) }),
    };
    if (!keys[k]) return;
    e.preventDefault();
    keys[k]();
    wake();
  };

  const showBar = started && (bar || !playing);
  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_250px]">
      <div
        ref={box}
        role="region"
        aria-label={`${site.name} video tour`}
        onKeyDown={onKey}
        onPointerMove={wake}
        onPointerLeave={() => playing && setBar(false)}
        onFocus={wake}
        className={cn("relative aspect-video self-start overflow-hidden bg-black", full ? "h-full w-full" : "rounded-2xl border border-line-strong shadow-card", started && !showBar && "cursor-none")}
      >
        <video
          ref={video}
          className="h-full w-full"
          playsInline
          preload="none"
          poster={tour.poster}
          aria-label={tour.title}
          onClick={(e) => {
            // On touch, the first tap only reveals the controls.
            if ((e.nativeEvent as PointerEvent).pointerType === "touch" && !showBar) return wake();
            toggle();
          }}
          onPlay={() => { setStarted(true); setPlaying(true); wake(); }}
          onPause={() => setPlaying(false)}
          onWaiting={() => setWaiting(true)}
          onPlaying={() => setWaiting(false)}
          onCanPlay={() => setWaiting(false)}
          onEnded={() => setEnded(true)}
          onTimeUpdate={(e) => setNow(e.currentTarget.currentTime)}
          onProgress={(e) => { const b = e.currentTarget.buffered; if (b.length) setBuffered(b.end(b.length - 1)); }}
          onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
        >
          <source src={tour.file} type="video/mp4" />
          <track kind="captions" src={tour.captions} srcLang="en" label="English" default />
        </video>

        {started && captions && cue && (
          <p className={cn("pointer-events-none absolute inset-x-3 text-center transition-all duration-200", showBar ? "bottom-[76px]" : "bottom-3 sm:bottom-5")} aria-hidden>
            <span className={cn("inline-block rounded-lg bg-black/80 px-3 py-1.5 font-medium leading-snug text-white", full ? "text-2xl" : "text-[11px] sm:text-base")}>{cue}</span>
          </p>
        )}

        {!started && (
          <button type="button" onClick={play} className="group absolute inset-0 flex items-center justify-center bg-black/35 transition hover:bg-black/20 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-accent">
            <span className="flex items-center gap-3 rounded-full bg-white py-3 pl-4 pr-6 text-[15px] font-semibold text-black shadow-xl transition group-hover:scale-105">
              <Play className="h-5 w-5 fill-current" aria-hidden /> Play the tour <span className="font-mono text-[13px] font-normal text-black/60">{clock(tour.seconds)}</span>
            </span>
          </button>
        )}
        {started && waiting && playing && <span className="pointer-events-none absolute left-1/2 top-1/2 -ml-6 -mt-6 h-12 w-12 animate-spin rounded-full border-4 border-white/25 border-t-white" role="status" aria-label="Loading video" />}

        {started && (
          <div
            className={cn("absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-2 pb-1.5 pt-8 text-white transition duration-200 sm:px-4 sm:pb-2.5", showBar ? "opacity-100" : "pointer-events-none translate-y-2 opacity-0")}
          >
            {/* Chaptered timeline: the visible segments sit under a transparent native slider. */}
            <div
              className="group/seek relative flex h-5 items-center gap-[3px]"
              onPointerMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setHover(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)) * tour.seconds);
              }}
              onPointerLeave={() => setHover(null)}
            >
              {CHAPTERS.map((c, i) => {
                const len = endOf(i) - c.t;
                const part = (s: number) => `${Math.min(1, Math.max(0, (s - c.t) / len)) * 100}%`;
                const hot = hover !== null && chapterAt(hover) === i;
                return (
                  <span key={c.t} style={{ flex: `${len} 0 0` }} className={cn("relative overflow-hidden rounded-full bg-white/25 transition-[height] duration-150", hot ? "h-2" : "h-1 group-hover/seek:h-1.5")}>
                    <span className="absolute inset-y-0 left-0 bg-white/30" style={{ width: part(buffered) }} />
                    <span className="absolute inset-y-0 left-0 bg-[oklch(0.7_0.16_285)]" style={{ width: part(now) }} />
                  </span>
                );
              })}
              <span className="pointer-events-none absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-md ring-4 ring-[oklch(0.7_0.16_285/0.45)]" style={{ left: `${(now / tour.seconds) * 100}%` }} />
              <input
                type="range"
                min={0}
                max={tour.seconds}
                step={0.1}
                value={now}
                onChange={(e) => seek(Number(e.target.value))}
                aria-label="Seek"
                aria-valuetext={`${clock(now)} of ${clock(tour.seconds)}, ${CHAPTERS[active]!.title}`}
                className="peer absolute inset-0 h-full w-full cursor-pointer touch-none opacity-0"
              />
              <span className="pointer-events-none absolute inset-0 rounded-md peer-focus-visible:outline-2 peer-focus-visible:outline-white" />
              {hover !== null && (
                <div className="pointer-events-none absolute bottom-6 w-[150px] -translate-x-1/2 sm:w-[190px]" style={{ left: `clamp(95px, ${(hover / tour.seconds) * 100}%, calc(100% - 95px))` }} aria-hidden>
                  <div className="overflow-hidden rounded-lg border border-white/25 bg-black shadow-xl">
                    <div className="aspect-video w-full" style={spriteStyle(hover)} />
                    <div className="flex items-baseline gap-2 px-2 py-1 text-[11px]">
                      <span className="font-mono text-white/70">{clock(hover)}</span>
                      <span className="truncate font-medium">{CHAPTERS[chapterAt(hover)]!.title}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-0.5">
              <button type="button" className={ctl} onClick={ended ? () => jump(0) : toggle} aria-label={ended ? "Replay" : playing ? "Pause" : "Play"}>
                {ended ? <RotateCcw className="h-5 w-5" /> : playing ? <Pause className="h-5 w-5 fill-current" /> : <Play className="h-5 w-5 fill-current" />}
              </button>
              <div className="group/vol flex items-center">
                <button type="button" className={ctl} onClick={toggleMute} aria-label={muted ? "Unmute" : "Mute"}>
                  <VolumeIcon className="h-5 w-5" />
                </button>
                <input data-volume type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume} onChange={(e) => changeVolume(Number(e.target.value))} aria-label="Volume" className="hidden h-1 w-0 cursor-pointer accent-white opacity-0 transition-all focus-visible:w-20 focus-visible:opacity-100 group-hover/vol:w-20 group-hover/vol:opacity-100 sm:block" />
              </div>
              <span className="whitespace-nowrap pl-1.5 font-mono text-[12px] tabular-nums text-white/85">
                {clock(now)} <span className="text-white/60">/ {clock(tour.seconds)}</span>
              </span>
              <span className="ml-3 hidden min-w-0 truncate text-[13px] text-white/80 md:block">{CHAPTERS[active]!.title}</span>
              <div className="ml-auto flex items-center gap-0.5">
                <button type="button" className={cn(ctl, "px-1 font-mono text-[12px] font-semibold")} onClick={nextSpeed} aria-label={`Playback speed, ${speed} times`}>
                  {speed}×
                </button>
                <button type="button" className={ctl} onClick={() => setCaptions((x) => !x)} aria-label="Captions" aria-pressed={captions}>
                  {captions ? <Captions className="h-5 w-5" /> : <CaptionsOff className="h-5 w-5" />}
                </button>
                <button type="button" className={cn(ctl, "hidden sm:inline-flex")} onClick={togglePip} aria-label="Picture in picture">
                  <PictureInPicture2 className="h-5 w-5" />
                </button>
                <button type="button" className={ctl} onClick={toggleFull} aria-label={full ? "Exit full screen" : "Full screen"}>
                  {full ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="relative min-w-0">
        <ol ref={list} aria-label="Video chapters" className="scroll-thin relative flex gap-1 overflow-x-auto pb-2 lg:absolute lg:inset-0 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:pb-0">
          {CHAPTERS.map((c, i) => (
            <li key={c.t} className="shrink-0">
              <button
                type="button"
                onClick={() => jump(c.t)}
                aria-current={started && i === active ? "true" : undefined}
                className={cn("flex w-full items-baseline gap-3 whitespace-nowrap rounded-lg px-3 py-2 text-left text-[13px] transition hover:bg-sunken hover:text-fg", started && i === active ? "bg-accent-soft font-medium text-fg" : "text-muted")}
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
