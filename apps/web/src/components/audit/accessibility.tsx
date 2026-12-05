"use client";
import { useState } from "react";
import { Accessibility, Play, Server } from "lucide-react";
import type { AuditResult } from "@sitelens/core";
import { axeStatic, companionAxe } from "@/lib/measure";
import { createCompanionFetcher, createProxyFetcher } from "@/lib/fetchers";
import { useSettings } from "@/lib/store";
import { useAddMeasurements } from "@/lib/use-audit-update";
import { Badge, Button, Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { IssuesPanel } from "./issues";
import { htmlUrls, PagePicker } from "./page-picker";

export function AccessibilityPanel({ audit }: { audit: AuditResult }) {
  const settings = useSettings((s) => s.settings);
  const add = useAddMeasurements();
  const [url, setUrl] = useState(htmlUrls(audit)[0] ?? audit.url);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (mode: "static" | "rendered") => {
    setBusy(mode);
    setError(null);
    try {
      let m;
      if (mode === "rendered") m = await companionAxe(settings.companionUrl, url);
      else {
        const fetcher = settings.engine === "companion" ? createCompanionFetcher(settings.companionUrl) : createProxyFetcher();
        const res = await fetcher.fetch(url);
        if (!res.ok) throw new Error(`Could not fetch page HTML (${res.status || res.error})`);
        m = await axeStatic(res.body, res.finalUrl);
      }
      await add((prev) => ({ accessibility: [...prev.accessibility.filter((x) => x.url !== m.url), m] }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const scans = audit.measurements.accessibility;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader title="axe-core WCAG scan" description="Static mode runs axe in a sandboxed iframe on the page's HTML (scripts removed). Rendered mode runs on the live, JavaScript-executed page via the companion." action={<PagePicker audit={audit} value={url} onChange={setUrl} />} />
        <div className="flex flex-wrap items-center gap-2 p-5">
          <Button onClick={() => run("static")} loading={busy === "static"} disabled={!!busy}>
            <Play className="h-3.5 w-3.5" /> Scan static HTML
          </Button>
          <Button variant="outline" onClick={() => run("rendered")} loading={busy === "rendered"} disabled={!!busy || settings.engine !== "companion"} title={settings.engine !== "companion" ? "Requires the Local companion engine" : undefined}>
            <Server className="h-3.5 w-3.5" /> Scan rendered page (companion)
          </Button>
        </div>
        {error && <p className="border-t border-line px-5 py-3 text-[13px] text-bad">{error}</p>}
        {scans.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-line px-5 py-3 text-[12px] text-muted">
            {scans.map((s) => (
              <Badge key={s.url}>
                {new URL(s.url).pathname} · {s.violations.length} violations · {s.mode}
              </Badge>
            ))}
          </div>
        )}
      </Card>
      {scans.length === 0 && (
        <Card>
          <EmptyState icon={<Accessibility className="h-5 w-5" />} title="No axe scan yet" description="Static markup checks are listed below. Run axe-core above for the full WCAG 2.2 rule set (contrast, ARIA, names, roles…)." />
        </Card>
      )}
      <IssuesPanel audit={audit} categories={["accessibility"]} title="Accessibility issues" />
    </div>
  );
}
