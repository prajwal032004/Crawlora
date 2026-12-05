"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Bot, Cpu, Loader2, Square, Trash2, User } from "lucide-react";
import type { AuditResult } from "@sitelens/core";
import { buildChunks, buildPrompt, lexicalSearch, SYSTEM_PROMPT, type KnowledgeChunk } from "@/lib/ai/context";
import { chatOllama, chatWebLLM, hasWebGPU, loadWebLLM, semanticSearch, webLLMReady, type ChatTurn } from "@/lib/ai/engines";
import { db, type ChatMessage } from "@/lib/db";
import { useSettings } from "@/lib/store";
import { Badge, Button, Card, CopyButton } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { site } from "@/site.config";

const SUGGESTIONS = [
  "What should I fix first, and why?",
  "Write a better title and meta description for the homepage",
  "Explain the structured data errors and give corrected JSON-LD",
  "Create a 2-week implementation plan for these issues",
  "Is my site ready for AI search engines?",
];

export function CopilotPanel({ audit }: { audit: AuditResult }) {
  const settings = useSettings((s) => s.settings);
  const chunks = useMemo(() => buildChunks(audit), [audit]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [sources, setSources] = useState<KnowledgeChunk[]>([]);
  const ctrl = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    db.chats.where("auditId").equals(audit.id).sortBy("createdAt").then(setMessages);
  }, [audit.id]);
  useEffect(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), [messages]);

  const provider = settings.aiProvider;
  const modelLabel = provider === "webllm" ? settings.webllmModel || "no model selected" : provider === "ollama" ? settings.ollamaModel : "Evidence search only";

  const send = async (text: string) => {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    setBusy(true);
    const user: ChatMessage = { auditId: audit.id, role: "user", content: q, createdAt: new Date().toISOString() };
    await db.chats.add(user);
    setMessages((m) => [...m, user]);
    const assistant: ChatMessage = { auditId: audit.id, role: "assistant", content: "", createdAt: new Date().toISOString() };
    setMessages((m) => [...m, assistant]);
    const update = (content: string) => setMessages((m) => [...m.slice(0, -1), { ...assistant, content }]);
    ctrl.current = new AbortController();
    try {
      // 1) Retrieve evidence — semantic (local embeddings) with lexical fallback
      let retrieved: KnowledgeChunk[];
      if (settings.useEmbeddings) {
        setStatus("Searching audit evidence (local embeddings)…");
        retrieved = await semanticSearch(chunks, q, 8).catch(() => lexicalSearch(chunks, q, 8));
      } else retrieved = lexicalSearch(chunks, q, 8);
      setSources(retrieved);

      // 2) Generate
      if (provider === "none") {
        const body = retrieved.length
          ? `No local model is enabled, so here is the most relevant evidence from your audit:\n\n${retrieved.map((r) => `• ${r.text}`).join("\n\n")}\n\nEnable a local model in Settings to get written explanations and generated fixes.`
          : "No matching evidence found in this audit. Try rephrasing, or enable a local model in Settings.";
        update(body);
        await db.chats.add({ ...assistant, content: body });
        return;
      }
      const history: ChatTurn[] = messages.slice(-6).map((m) => ({ role: m.role, content: m.content.slice(0, 1500) }));
      const turns: ChatTurn[] = [{ role: "system", content: SYSTEM_PROMPT }, ...history, { role: "user", content: buildPrompt(audit, retrieved, q) }];
      let stream: AsyncGenerator<string>;
      if (provider === "webllm") {
        if (!settings.webllmModel) throw new Error("Choose a WebLLM model in Settings first.");
        if (!webLLMReady(settings.webllmModel)) {
          await loadWebLLM(settings.webllmModel, (t, p) => setStatus(`Loading ${settings.webllmModel}: ${Math.round(p * 100)}% — ${t.slice(0, 80)}`));
        }
        stream = chatWebLLM(turns, ctrl.current.signal);
      } else {
        stream = chatOllama(settings.ollamaUrl, settings.ollamaModel, turns, ctrl.current.signal);
      }
      setStatus(null);
      let acc = "";
      for await (const t of stream) {
        acc += t;
        update(acc);
      }
      await db.chats.add({ ...assistant, content: acc || "(no response)" });
    } catch (e) {
      const err = e as Error;
      const msg = err.name === "AbortError" ? "(stopped)" : `⚠ ${err.message}${provider === "ollama" ? `\n\nIs Ollama running with OLLAMA_ORIGINS="${typeof window !== "undefined" ? window.location.origin : "*"}"?` : ""}`;
      update(msg);
    } finally {
      setBusy(false);
      setStatus(null);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      <Card className="flex h-[calc(100dvh-230px)] min-h-[520px] flex-col lg:col-span-8">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Bot className="h-4 w-4 text-accent" />
          <span className="text-sm font-semibold text-fg">{site.name} Copilot</span>
          <Badge tone={provider === "none" ? "neutral" : "accent"}>
            <Cpu className="h-3 w-3" /> {modelLabel}
          </Badge>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/settings" className="rounded-md px-2 py-1 text-[12px] text-muted hover:bg-sunken hover:text-fg">
              Model settings
            </Link>
            {messages.length > 0 && (
              <button
                onClick={async () => {
                  await db.chats.where("auditId").equals(audit.id).delete();
                  setMessages([]);
                }}
                className="rounded-md p-1.5 text-muted hover:bg-sunken hover:text-fg"
                aria-label="Clear conversation"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
        <div className="scroll-thin flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <p className="display text-3xl text-fg">Ask about your audit</p>
              <p className="scribble mt-1 text-lg">grounded in your evidence, running on your device</p>
              {provider === "webllm" && !hasWebGPU() && <p className="mt-3 text-[13px] text-warn">WebGPU isn’t available in this browser — try Chrome/Edge, or use Ollama.</p>}
              <div className="mt-6 flex max-w-xl flex-wrap justify-center gap-2">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-full border border-line px-3 py-1.5 text-[12px] text-muted transition hover:border-line-strong hover:text-fg">
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
              <div className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-line", m.role === "assistant" ? "bg-accent-soft text-accent" : "bg-sunken text-muted")}>
                {m.role === "assistant" ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
              </div>
              <div className={cn("group relative max-w-[85%] rounded-xl px-3.5 py-2.5 text-[13.5px] leading-relaxed", m.role === "user" ? "bg-fg text-bg" : "border border-line bg-sunken/60 text-fg")}>
                {m.content ? <RichText text={m.content} /> : <Loader2 className="h-4 w-4 animate-spin text-muted" />}
                {m.role === "assistant" && m.content && <CopyButton text={m.content} className="absolute -bottom-3 right-2 hidden bg-elev group-hover:inline-flex" />}
              </div>
            </div>
          ))}
          {status && <p className="text-center text-[12px] text-muted">{status}</p>}
          <div ref={endRef} />
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="border-t border-line p-3"
        >
          <div className="flex items-end gap-2 rounded-xl border border-line bg-elev p-1.5 focus-within:border-accent">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send(input);
                }
              }}
              rows={1}
              placeholder="Ask anything about this audit…"
              aria-label="Message"
              className="max-h-40 min-h-[36px] flex-1 resize-none bg-transparent px-2 py-2 text-sm text-fg outline-none placeholder:text-subtle"
            />
            {busy ? (
              <Button type="button" size="icon" variant="secondary" onClick={() => ctrl.current?.abort()} aria-label="Stop">
                <Square className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button type="submit" size="icon" disabled={!input.trim()} aria-label="Send">
                <ArrowUp className="h-4 w-4" />
              </Button>
            )}
          </div>
          <p className="mt-1.5 px-1 text-[11px] text-subtle">The Copilot interprets audit evidence; scores and findings come from the deterministic engine. Verify generated code before deploying.</p>
        </form>
      </Card>
      <Card className="lg:col-span-4">
        <div className="border-b border-line px-4 py-2.5 text-sm font-semibold text-fg">Evidence used</div>
        <ul className="scroll-thin max-h-[calc(100dvh-280px)] space-y-2 overflow-y-auto p-3">
          {sources.length === 0 && <li className="px-1 py-2 text-[13px] text-muted">The audit passages retrieved for your last question appear here, so you can check what the answer is based on.</li>}
          {sources.map((s) => (
            <li key={s.id} className="rounded-lg border border-line bg-sunken/50 p-2.5 text-[12px] leading-relaxed text-muted">
              <Badge className="mb-1">{s.kind}</Badge>
              <p className="line-clamp-6">{s.text}</p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

/** Minimal, safe markdown: fenced code blocks, bold, inline code. No HTML injection. */
function RichText({ text }: { text: string }) {
  const parts = text.split(/```(\w*)\n?([\s\S]*?)(?:```|$)/g);
  const out: React.ReactNode[] = [];
  for (let i = 0; i < parts.length; i += 3) {
    const prose = parts[i];
    if (prose)
      out.push(
        <span key={`p${i}`} className="whitespace-pre-wrap">
          {prose.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((seg, j) =>
            seg.startsWith("**") ? <strong key={j}>{seg.slice(2, -2)}</strong> : seg.startsWith("`") ? <code key={j} className="rounded bg-line/60 px-1 font-mono text-[12px]">{seg.slice(1, -1)}</code> : seg,
          )}
        </span>,
      );
    const code = parts[i + 2];
    if (code !== undefined)
      out.push(
        <pre key={`c${i}`} className="scroll-thin my-2 overflow-x-auto rounded-lg border border-line bg-bg p-2.5 font-mono text-[12px]">
          <code>{code.trimEnd()}</code>
        </pre>,
      );
  }
  return <>{out}</>;
}
