"use client";
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { saveAudit } from "./db";
import { runBrowserAudit } from "./runner";
import type { CrawlProgress } from "@sitelens/core";
import { useAudit, useSettings, type RunState } from "./store";
import { startRouteProgress } from "@/components/route-progress";

/** Start an audit and route to the live dashboard. */
export function useStartAudit() {
  const router = useRouter();
  return useCallback(
    async (url: string) => {
      const state = useAudit.getState();
      state.controller?.abort();
      const controller = new AbortController();
      state.set({ status: "running", url, progress: null, log: [], error: null, audit: null, controller });
      startRouteProgress();
      router.push("/audit");
      // Progress events arrive per page and per link check; batch them into one store update per
      // animation frame so the UI stays responsive on large crawls.
      let pending: CrawlProgress | null = null;
      let entries: RunState["log"] = [];
      let frame = 0;
      const flush = () => {
        frame = 0;
        const s = useAudit.getState();
        s.set({ ...(pending ? { progress: pending } : {}), ...(entries.length ? { log: [...entries.reverse(), ...s.log].slice(0, 80) } : {}) });
        pending = null;
        entries = [];
      };
      try {
        const audit = await runBrowserAudit(url, {
          settings: useSettings.getState().settings,
          signal: controller.signal,
          onProgress: (p) => {
            pending = p;
            if (p.page) entries.push({ status: p.page.status, url: p.page.url, ms: p.page.timingMs });
            if (!frame) frame = requestAnimationFrame(flush);
          },
        });
        if (frame) cancelAnimationFrame(frame);
        flush();
        await saveAudit(audit).catch(() => undefined);
        useAudit.getState().set({ status: "done", audit, controller: null });
        router.replace(`/audit?id=${encodeURIComponent(audit.id)}`);
      } catch (e) {
        const err = e as Error;
        useAudit.getState().set({ status: err.name === "AbortError" ? "cancelled" : "error", error: err.name === "AbortError" ? null : err.message, controller: null });
      }
    },
    [router],
  );
}
