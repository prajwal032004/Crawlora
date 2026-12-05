"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, Cpu, HardDrive, Loader2, Server, XCircle } from "lucide-react";
import { checkCompanion, ENGINE_INFO, type CompanionHealth, type EngineKind } from "@/lib/fetchers";
import { hasWebGPU, listOllamaModels, listWebLLMModels, loadEmbedder, loadWebLLM, EMBEDDING_MODEL, type ModelOption } from "@/lib/ai/engines";
import { useSettings, type AiProvider } from "@/lib/store";
import { Badge, Button, Card, CardHeader, Field, Input, Select, Switch } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

export function SettingsView() {
  const { settings, update, reset } = useSettings();
  const [health, setHealth] = useState<CompanionHealth | null | "checking">(null);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [ollamaModels, setOllamaModels] = useState<string[] | string>([]);
  const [loadState, setLoadState] = useState<string | null>(null);
  const [embedState, setEmbedState] = useState<string | null>(null);
  const [gpu, setGpu] = useState<boolean | null>(null);

  useEffect(() => {
    setGpu(hasWebGPU());
    listWebLLMModels().then(setModels).catch(() => setModels([]));
  }, []);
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
            <Field label="Render JavaScript" description="Use headless Chromium for pages (slower; needs Playwright in the companion).">
              <Switch checked={settings.renderJs} onCheckedChange={(v) => update({ renderJs: v })} disabled={health !== "checking" && health !== null && !health.capabilities.render} />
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
          <Field label="Respect robots.txt" description="Only disable for sites you own.">
            <Switch checked={settings.respectRobots} onCheckedChange={(v) => update({ respectRobots: v })} />
          </Field>
          <Field label="Check outbound links">
            <Switch checked={settings.checkExternal} onCheckedChange={(v) => update({ checkExternal: v })} />
          </Field>
          <Field label="PageSpeed Insights API key" description="Optional. Raises Google's free quota; not required.">
            <Input type="password" value={settings.psiKey} onChange={(e) => update({ psiKey: e.target.value })} placeholder="optional" className="w-56" aria-label="PageSpeed API key" />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader title="Local AI Copilot" description="Models run on your device. Nothing is sent to an AI provider." />
        <div className="grid gap-2 p-4 sm:grid-cols-3">
          {(
            [
              ["none", "Off", "Evidence search only — no generation."],
              ["webllm", "WebLLM (in-browser)", gpu === false ? "WebGPU not available in this browser." : "Runs on WebGPU. First load downloads the model (cached)."],
              ["ollama", "Ollama", "Use models you've pulled locally with Ollama."],
            ] as [AiProvider, string, string][]
          ).map(([k, label, d]) => (
            <button key={k} onClick={() => update({ aiProvider: k })} aria-pressed={settings.aiProvider === k} className={cn("rounded-lg border p-3 text-left transition", settings.aiProvider === k ? "border-accent bg-accent-soft/40" : "border-line hover:border-line-strong")}>
              <div className="text-sm font-medium text-fg">{label}</div>
              <p className="mt-1 text-[12px] text-muted">{d}</p>
            </button>
          ))}
        </div>
        <div className="divide-y divide-line border-t border-line px-5">
          {settings.aiProvider === "webllm" && (
            <>
              <Field label="Model" description="Qwen, Llama, Gemma, Phi and SmolLM builds shipped with WebLLM. Smaller = faster download.">
                <Select
                  value={settings.webllmModel}
                  onChange={(v) => update({ webllmModel: v })}
                  options={[{ value: "", label: models.length ? "Choose a model…" : "Loading list…" }, ...models.map((m) => ({ value: m.id, label: `${m.id}${m.vramMB ? ` · ~${(m.vramMB / 1024).toFixed(1)} GB` : ""}` }))]}
                  className="w-72"
                />
              </Field>
              <div className="flex items-center justify-between gap-4 py-3">
                <span className="text-[12px] text-muted">{loadState ?? "Pre-download the model now so the first answer is fast."}</span>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!settings.webllmModel || !gpu}
                  onClick={async () => {
                    try {
                      await loadWebLLM(settings.webllmModel, (t, p) => setLoadState(`${Math.round(p * 100)}% · ${t.slice(0, 70)}`));
                      setLoadState("Model ready ✓");
                    } catch (e) {
                      setLoadState(`Failed: ${(e as Error).message}`);
                    }
                  }}
                >
                  Load model
                </Button>
              </div>
            </>
          )}
          {settings.aiProvider === "ollama" && (
            <>
              <Field label="Ollama URL" description={<>Allow this site: <code className="kbd">OLLAMA_ORIGINS=&quot;{typeof window !== "undefined" ? window.location.origin : "*"}&quot; ollama serve</code></>}>
                <Input value={settings.ollamaUrl} onChange={(e) => update({ ollamaUrl: e.target.value })} className="w-56 font-mono text-[13px]" aria-label="Ollama URL" />
              </Field>
              <Field label="Model" description="e.g. qwen2.5:3b, llama3.2:3b, gemma3:4b, phi4-mini">
                <div className="flex items-center gap-2">
                  {Array.isArray(ollamaModels) && ollamaModels.length ? (
                    <Select value={settings.ollamaModel} onChange={(v) => update({ ollamaModel: v })} options={ollamaModels.map((m) => ({ value: m, label: m }))} className="w-48" />
                  ) : (
                    <Input value={settings.ollamaModel} onChange={(e) => update({ ollamaModel: e.target.value })} className="w-48 font-mono text-[13px]" aria-label="Ollama model" />
                  )}
                  <Button size="sm" variant="outline" onClick={() => listOllamaModels(settings.ollamaUrl).then(setOllamaModels).catch((e) => setOllamaModels(String(e.message)))}>
                    Detect
                  </Button>
                </div>
              </Field>
              {typeof ollamaModels === "string" && <p className="py-2 text-[12px] text-bad">Could not reach Ollama: {ollamaModels}</p>}
            </>
          )}
          <Field label="Semantic retrieval" description={`Local embeddings (${EMBEDDING_MODEL}, ~25 MB via Transformers.js) to find relevant evidence. Falls back to keyword search.`}>
            <div className="flex items-center gap-3">
              <Button
                size="sm"
                variant="ghost"
                onClick={async () => {
                  setEmbedState("loading…");
                  try {
                    await loadEmbedder((p) => setEmbedState(`${Math.round(p)}%`));
                    setEmbedState("ready ✓");
                  } catch (e) {
                    setEmbedState(`failed: ${(e as Error).message}`);
                  }
                }}
              >
                {embedState ?? "Preload"}
              </Button>
              <Switch checked={settings.useEmbeddings} onCheckedChange={(v) => update({ useEmbeddings: v })} />
            </div>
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
