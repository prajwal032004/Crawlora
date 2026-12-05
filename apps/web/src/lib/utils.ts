import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { Severity } from "@sitelens/core";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const SEV_STYLES: Record<Severity, { dot: string; text: string; bg: string; label: string }> = {
  critical: { dot: "bg-critical", text: "text-critical", bg: "bg-critical/12", label: "Critical" },
  high: { dot: "bg-high", text: "text-high", bg: "bg-high/12", label: "High" },
  medium: { dot: "bg-medium", text: "text-medium", bg: "bg-medium/14", label: "Medium" },
  low: { dot: "bg-low", text: "text-low", bg: "bg-low/12", label: "Low" },
  info: { dot: "bg-info", text: "text-info", bg: "bg-info/12", label: "Info" },
};

export function scoreTone(score: number | null): "good" | "warn" | "bad" | "none" {
  if (score === null) return "none";
  return score >= 90 ? "good" : score >= 50 ? "warn" : "bad";
}

export const TONE_TEXT = { good: "text-good", warn: "text-warn", bad: "text-bad", none: "text-subtle" } as const;
export const TONE_VAR = { good: "var(--good)", warn: "var(--warn)", bad: "var(--bad)", none: "var(--fg-subtle)" } as const;

export function formatBytes(n?: number) {
  if (!n) return "—";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function pathOnly(url: string) {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return url;
  }
}

export function timeAgo(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return new Date(iso).toLocaleDateString();
}

export function download(filename: string, content: string, type = "text/plain") {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
