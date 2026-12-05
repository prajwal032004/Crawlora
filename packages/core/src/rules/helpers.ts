import type { Evidence, PageRule, SiteRule } from "../types.js";

export const ev = (label: string, value: string | number | boolean | null | undefined): Evidence => ({
  label,
  value: value === null || value === undefined ? "—" : String(value),
});

export const pageRule = (r: Omit<PageRule, "scope">): PageRule => ({ ...r, scope: "page" });
export const siteRule = (r: Omit<SiteRule, "scope">): SiteRule => ({ ...r, scope: "site" });

export function listPreview(items: string[], max = 5): string {
  const shown = items.slice(0, max).join("\n");
  return items.length > max ? `${shown}\n…and ${items.length - max} more` : shown;
}

export function isNoindex(robots: string | null | undefined, xRobots?: string): boolean {
  return /\bnoindex\b|\bnone\b/i.test(robots ?? "") || /\bnoindex\b|\bnone\b/i.test(xRobots ?? "");
}
