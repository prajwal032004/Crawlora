"use client";
import { useCallback } from "react";
import { useRouter } from "next/navigation";
import { saveAudit } from "./db";
import { runBrowserAudit } from "./runner";
import { useAudit, useSettings } from "./store";

/** Start an audit and route to the live dashboard. */
export function useStartAudit() {
  const router = useRouter();
  return useCallback(
    async (url: string) => {
      const state = useAudit.getState();
      state.controller?.abort();
      const controller = new AbortController();
      state.set({ status: "running", url, progress: null, log: [], error: null, audit: null, controller });
      router.push("/audit");
      try {
        const audit = await runBrowserAudit(url, {
          settings: useSettings.getState().settings,
          signal: controller.signal,
          onProgress: (p) => {
            useAudit.getState().set({ progress: p });
            if (p.page) useAudit.getState().pushLog({ status: p.page.status, url: p.page.url, ms: p.page.timingMs });
          },
        });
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
