import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { SiteLensPlugin, Severity } from "@sitelens/core";

export interface SiteLensConfig {
  maxPages?: number;
  maxDepth?: number;
  concurrency?: number;
  delayMs?: number;
  respectRobots?: boolean;
  disabledRules?: string[];
  plugins?: SiteLensPlugin[];
  /** CI gates */
  failOn?: Severity;
  minScore?: number;
}

const CANDIDATES = ["sitelens.config.mjs", "sitelens.config.js", "sitelens.config.json"];

export async function loadConfig(explicit?: string, cwd = process.cwd()): Promise<{ config: SiteLensConfig; path?: string }> {
  const path = explicit ? resolve(cwd, explicit) : CANDIDATES.map((c) => resolve(cwd, c)).find((p) => existsSync(p));
  if (!path) return { config: {} };
  if (!existsSync(path)) throw new Error(`Config file not found: ${path}`);
  if (path.endsWith(".json")) return { config: JSON.parse(readFileSync(path, "utf8")) as SiteLensConfig, path };
  const mod = (await import(pathToFileURL(path).href)) as { default?: SiteLensConfig };
  return { config: mod.default ?? {}, path };
}
