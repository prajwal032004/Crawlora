"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AuditResult, CrawlProgress } from "@sitelens/core";
import type { EngineKind } from "./fetchers";

export type AiProvider = "none" | "webllm" | "ollama";

export interface Settings {
  engine: EngineKind;
  companionUrl: string;
  renderJs: boolean;
  maxPages: number;
  maxDepth: number;
  concurrency: number;
  respectRobots: boolean;
  checkExternal: boolean;
  aiProvider: AiProvider;
  webllmModel: string;
  ollamaUrl: string;
  ollamaModel: string;
  useEmbeddings: boolean;
  psiKey: string;
}

export const DEFAULT_SETTINGS: Settings = {
  engine: "proxy",
  companionUrl: "http://127.0.0.1:4317",
  renderJs: false,
  maxPages: 50,
  maxDepth: 5,
  concurrency: 4,
  respectRobots: true,
  checkExternal: true,
  aiProvider: "none",
  webllmModel: "",
  ollamaUrl: "http://127.0.0.1:11434",
  ollamaModel: "qwen2.5:3b",
  useEmbeddings: true,
  psiKey: "",
};

interface SettingsState {
  settings: Settings;
  update: (patch: Partial<Settings>) => void;
  reset: () => void;
}

export const useSettings = create<SettingsState>()(
  persist(
    (set) => ({
      settings: DEFAULT_SETTINGS,
      update: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
      reset: () => set({ settings: DEFAULT_SETTINGS }),
    }),
    { name: "sitelens-settings", merge: (persisted, current) => ({ ...current, settings: { ...DEFAULT_SETTINGS, ...((persisted as SettingsState)?.settings ?? {}) } }) },
  ),
);

export interface RunState {
  status: "idle" | "running" | "done" | "error" | "cancelled";
  url: string | null;
  progress: CrawlProgress | null;
  log: { status: number; url: string; ms: number }[];
  error: string | null;
  audit: AuditResult | null;
  controller: AbortController | null;
}

interface AuditState extends RunState {
  set: (patch: Partial<RunState>) => void;
  pushLog: (entry: RunState["log"][number]) => void;
}

export const useAudit = create<AuditState>()((set) => ({
  status: "idle",
  url: null,
  progress: null,
  log: [],
  error: null,
  audit: null,
  controller: null,
  set: (patch) => set(patch),
  pushLog: (entry) => set((s) => ({ log: [entry, ...s.log].slice(0, 200) })),
}));
