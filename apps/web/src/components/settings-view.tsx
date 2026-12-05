"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, HardDrive, Loader2, Server, XCircle } from "lucide-react";
import { checkCompanion, ENGINE_INFO, type CompanionHealth, type EngineKind } from "@/lib/fetchers";
import { useSettings } from "@/lib/store";
import { Badge, Button, Card, CardHeader, Field, Input, Select, Switch } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

export function SettingsView() {
  const { settings, update, reset } = useSettings();
  const [health, setHealth] = useState<CompanionHealth | null | "checking">(null);
  useEffect(() => {
    if (settings.engine !== "companion") return;
    setHealth("checking");
    checkCompanion(settings.companionUrl).then(setHealth);
  }, [settings.engine, settings.companionUrl]);

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10 sm:px-6">
      <div>
        <h1 className="display text-4xl text-fg">Settings</h1>
        <p className="mt-1 text-sm text-muted">Stored in this browser only.</p>
      </div>

      <Card>
        <CardHeader title="Crawl engine" description={`How ${site.name} reaches the websites you audit.`} />
        <div className="grid gap-2 p-4 sm:grid-cols-3">
          {(Object.keys(ENGINE_INFO) as EngineKind[]).map((k) => (
            <button
              key={k}
              onClick={() => update({ engine: k })}
              aria-pressed={settings.engine === k}
              className={cn("rounded-lg border p-3 text-left transition", settings.engine === k ? "border-accent bg-accent-soft/40" : "border-line hover:border-line-strong")}
            >
              <div className="flex items-center gap-2 text-sm font-medium text-fg">
                {k === "companion" ? <HardDrive className="h-4 w-4" /> : k === "proxy" ? <Server className="h-4 w-4" /> : <Cpu className="h-4 w-4" />}
                {ENGINE_INFO[k].label}
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-muted">{ENGINE_INFO[k].description}</p>
            </button>
          ))}
        </div>
        {settings.engine === "companion" && (
          <div className="divide-y divide-line border-t border-line px-5">
            <Field label="Companion URL" description={<>Start it with <code className="kbd">npx sitelens serve</code> (add <code className="kbd">--allow-private</code> to audit localhost).</>}>
              <div className="flex items-center gap-2">
                <Input value={settings.companionUrl} onChange={(e) => update({ companionUrl: e.target.value })} className="w-56 font-mono text-[13px]" aria-label="Companion URL" />
                {health === "checking" ? <Loader2 className="h-4 w-4 animate-spin text-muted" /> : health ? <CheckCircle2 className="h-4 w-4 text-good" aria-label="connected" /> : <XCircle className="h-4 w-4 text-bad" aria-label="not reachable" />}
              </div>
            </Field>
            {health && health !== "checking" && (
              <div className="flex flex-wrap gap-2 py-3">
                {Object.entries(health.capabilities).map(([k, v]) => (
                  <Badge key={k} tone={v ? "good" : "neutral"}>
                    {k}
                  </Badge>
                ))}
                {health.allowPrivate && <Badge tone="warn">private targets allowed</Badge>}
              </div>
            )}
            <Field label="Render JavaScript" htmlFor="renderJs" description="Use headless Chromium for pages (slower; needs Playwright in the companion).">
              <Switch id="renderJs" checked={settings.renderJs} onCheckedChange={(v) => update({ renderJs: v })} disabled={health !== "checking" && health !== null && !health.capabilities.render} />
            </Field>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader title="Crawl limits" description="Be a good citizen — keep crawls small on sites you don't own." />
        <div className="divide-y divide-line px-5">
          <Field label="Max pages" htmlFor="maxPages">
            <Input id="maxPages" type="number" min={1} max={settings.engine === "proxy" ? 200 : 2000} value={settings.maxPages} onChange={(e) => update({ maxPages: Math.max(1, Math.min(settings.engine === "proxy" ? 200 : 2000, Number(e.target.value) || 1)) })} className="w-24" />
          </Field>
          <Field label="Max click depth" htmlFor="maxDepth">
            <Input id="maxDepth" type="number" min={0} max={20} value={settings.maxDepth} onChange={(e) => update({ maxDepth: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })} className="w-24" />
          </Field>
          <Field label="Parallel requests" htmlFor="conc">
            <Input id="conc" type="number" min={1} max={8} value={settings.concurrency} onChange={(e) => update({ concurrency: Math.max(1, Math.min(8, Number(e.target.value) || 1)) })} className="w-24" />
          </Field>
          <Field label="Respect robots.txt" htmlFor="respectRobots" description="Only disable for sites you own.">
            <Switch id="respectRobots" checked={settings.respectRobots} onCheckedChange={(v) => update({ respectRobots: v })} />
          </Field>
          <Field label="Check outbound links" htmlFor="checkExternal">
            <Switch id="checkExternal" checked={settings.checkExternal} onCheckedChange={(v) => update({ checkExternal: v })} />
          </Field>
          <Field label="PageSpeed Insights API key" htmlFor="psiKey" description="Recommended for PageSpeed: Google's shared keyless quota is often used up. Free, no billing needed.">
            <Input id="psiKey" type="password" value={settings.psiKey} onChange={(e) => update({ psiKey: e.target.value })} placeholder="optional" className="w-56" aria-label="PageSpeed API key" />
          </Field>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button variant="ghost" size="sm" onClick={reset}>
          Reset to defaults
        </Button>
      </div>
    </div>
  );
}
