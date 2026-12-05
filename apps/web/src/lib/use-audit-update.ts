"use client";
import { useCallback } from "react";
import { reaudit, type Measurements } from "@sitelens/core";
import { saveAudit } from "./db";
import { useAudit } from "./store";

/** Attach new measurements (Lighthouse, PSI, axe) and re-run the deterministic rules. */
export function useAddMeasurements() {
  return useCallback(async (patch: (m: Measurements) => Partial<Measurements>) => {
    const audit = useAudit.getState().audit;
    if (!audit) return;
    const next = reaudit(audit, patch(audit.measurements));
    useAudit.getState().set({ audit: next });
    await saveAudit(next).catch(() => undefined);
  }, []);
}
