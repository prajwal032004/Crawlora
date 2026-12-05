"use client";
import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { create } from "zustand";

/**
 * Slim top progress bar. It starts immediately on internal link clicks or programmatic navigations
 * (call `startRouteProgress()`), on long in-page work (`useBusy`), and finishes when the route
 * changes or the work ends, so the UI never feels frozen.
 */
const useProgress = create<{ active: number; start: () => void; done: () => void }>()((set) => ({
  active: 0,
  start: () => set((s) => ({ active: s.active + 1 })),
  done: () => set((s) => ({ active: Math.max(0, s.active - 1) })),
}));

let navPending = false;
export function startRouteProgress() {
  if (navPending) return;
  navPending = true;
  useProgress.getState().start();
  // Safety: never spin forever (e.g. navigation to the same URL).
  setTimeout(finishRouteProgress, 8000);
}
function finishRouteProgress() {
  if (!navPending) return;
  navPending = false;
  useProgress.getState().done();
}

/** Show the bar while `busy` is true (for in-page work such as switching heavy tabs). */
export function useBusyProgress(busy: boolean) {
  useEffect(() => {
    if (!busy) return;
    useProgress.getState().start();
    return () => useProgress.getState().done();
  }, [busy]);
}

export function RouteProgress() {
  const pathname = usePathname();
  const search = useSearchParams();
  const active = useProgress((s) => s.active > 0);
  const [width, setWidth] = useState(0);
  const [visible, setVisible] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  // Route committed → finish.
  useEffect(() => {
    finishRouteProgress();
  }, [pathname, search]);

  // Start on internal link clicks.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a");
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const href = a.getAttribute("href");
      if (!href || href.startsWith("#")) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin) return;
      if (url.pathname === location.pathname && url.search === location.search) return;
      startRouteProgress();
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    if (timer.current) clearInterval(timer.current);
    if (active) {
      setVisible(true);
      setWidth(8);
      // Trickle toward 90% — fast at first, slower later.
      timer.current = setInterval(() => setWidth((w) => (w < 90 ? w + (90 - w) * 0.08 : w)), 180);
    } else if (visible) {
      setWidth(100);
      const t = setTimeout(() => {
        setVisible(false);
        setWidth(0);
      }, 260);
      return () => clearTimeout(t);
    }
    return () => {
      if (timer.current) clearInterval(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-[2.5px]" style={{ opacity: visible ? 1 : 0, transition: "opacity 200ms ease" }}>
      <div
        className="h-full bg-gradient-to-r from-accent via-[#8b5cf6] to-[#22d3ee] shadow-[0_0_10px_var(--accent)]"
        style={{ width: `${width}%`, transition: "width 200ms ease-out" }}
      />
    </div>
  );
}
