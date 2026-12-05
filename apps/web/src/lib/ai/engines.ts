"use client";
/**
 * Local AI engines. Nothing leaves the user's machine:
 *  - WebLLM: runs quantised Qwen / Llama / Gemma / Phi / SmolLM models on WebGPU in the browser
 *  - Ollama: optional local companion (http://127.0.0.1:11434). Needs OLLAMA_ORIGINS to include this site.
 *  - Transformers.js: local embedding model for semantic retrieval over audit findings
 */
import type { KnowledgeChunk } from "./context";

export interface ChatTurn {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelOption {
  id: string;
  family: string;
  vramMB?: number;
  lowResource?: boolean;
}

const FAMILY_ORDER = ["Qwen", "Llama", "gemma", "Phi", "SmolLM"];

/** Read the models actually shipped with the installed WebLLM version (no hard-coded IDs that may drift). */
export async function listWebLLMModels(): Promise<ModelOption[]> {
  const { prebuiltAppConfig } = await import("@mlc-ai/web-llm");
  return prebuiltAppConfig.model_list
    .filter((m) => FAMILY_ORDER.some((f) => m.model_id.toLowerCase().startsWith(f.toLowerCase())))
    .filter((m) => /instruct|-it-|chat/i.test(m.model_id) && /q4f16|q4f32/.test(m.model_id) && !/vision|coder|math/i.test(m.model_id))
    .filter((m) => (m.vram_required_MB ?? 0) < 6500)
    .map((m) => ({ id: m.model_id, family: FAMILY_ORDER.find((f) => m.model_id.toLowerCase().startsWith(f.toLowerCase())) ?? "Other", vramMB: m.vram_required_MB, lowResource: m.low_resource_required }))
    .sort((a, b) => FAMILY_ORDER.indexOf(a.family) - FAMILY_ORDER.indexOf(b.family) || (a.vramMB ?? 0) - (b.vramMB ?? 0));
}

export function hasWebGPU(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

type Engine = import("@mlc-ai/web-llm").MLCEngineInterface;
let engine: Engine | null = null;
let engineModel = "";

export async function loadWebLLM(modelId: string, onProgress: (text: string, progress: number) => void): Promise<void> {
  if (engine && engineModel === modelId) return;
  const { CreateMLCEngine } = await import("@mlc-ai/web-llm");
  if (engine) await engine.unload();
  engine = await CreateMLCEngine(modelId, { initProgressCallback: (r) => onProgress(r.text, r.progress) });
  engineModel = modelId;
}

export function webLLMReady(modelId: string) {
  return !!engine && engineModel === modelId;
}

export async function* chatWebLLM(messages: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
  if (!engine) throw new Error("Model not loaded");
  const stream = await engine.chat.completions.create({ messages, stream: true, temperature: 0.3, max_tokens: 900 });
  for await (const chunk of stream) {
    if (signal?.aborted) {
      engine.interruptGenerate();
      return;
    }
    const t = chunk.choices[0]?.delta?.content;
    if (t) yield t;
  }
}

export async function listOllamaModels(base: string): Promise<string[]> {
  const res = await fetch(`${base.replace(/\/+$/, "")}/api/tags`);
  if (!res.ok) throw new Error(`Ollama HTTP ${res.status}`);
  const json = (await res.json()) as { models?: { name: string }[] };
  return (json.models ?? []).map((m) => m.name);
}

export async function* chatOllama(base: string, model: string, messages: ChatTurn[], signal?: AbortSignal): AsyncGenerator<string> {
  const res = await fetch(`${base.replace(/\/+$/, "")}/api/chat`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ model, messages, stream: true, options: { temperature: 0.3 } }),
    signal,
  });
  if (!res.ok || !res.body) throw new Error(`Ollama error ${res.status}: ${await res.text().catch(() => "")}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.trim()) continue;
      const j = JSON.parse(line) as { message?: { content?: string }; error?: string };
      if (j.error) throw new Error(j.error);
      if (j.message?.content) yield j.message.content;
    }
  }
}

// ---------------- Embeddings (Transformers.js) ----------------
type Extractor = (texts: string[], opts: { pooling: "mean"; normalize: boolean }) => Promise<{ tolist(): number[][] }>;
let extractorPromise: Promise<Extractor> | null = null;
export const EMBEDDING_MODEL = "Xenova/all-MiniLM-L6-v2";

export function loadEmbedder(onProgress?: (p: number) => void): Promise<Extractor> {
  if (!extractorPromise) {
    extractorPromise = (async () => {
      const { pipeline } = await import("@huggingface/transformers");
      const ex = await pipeline("feature-extraction", EMBEDDING_MODEL, {
        progress_callback: (p: { progress?: number }) => p.progress !== undefined && onProgress?.(p.progress),
      } as never);
      return ex as unknown as Extractor;
    })().catch((e) => {
      extractorPromise = null;
      throw e;
    });
  }
  return extractorPromise;
}

const cache = new Map<string, number[]>();
export async function semanticSearch(chunks: KnowledgeChunk[], query: string, k = 8): Promise<KnowledgeChunk[]> {
  const ex = await loadEmbedder();
  const missing = chunks.filter((c) => !cache.has(c.text));
  for (let i = 0; i < missing.length; i += 16) {
    const batch = missing.slice(i, i + 16);
    const out = (await ex(batch.map((c) => c.text.slice(0, 1200)), { pooling: "mean", normalize: true })).tolist();
    batch.forEach((c, j) => cache.set(c.text, out[j]!));
  }
  const [q] = (await ex([query], { pooling: "mean", normalize: true })).tolist();
  return chunks
    .map((c) => ({ c, s: dot(q!, cache.get(c.text)!) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, k)
    .map((x) => x.c);
}

function dot(a: number[], b: number[]) {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}
