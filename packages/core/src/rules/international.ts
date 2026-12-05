import type { Rule } from "../types.js";
import { ev, listPreview, pageRule } from "./helpers.js";

const LANG_RE = /^([a-z]{2,3})(-[a-z]{4})?(-([a-z]{2}|\d{3}))?$/i;

export const internationalRules: Rule[] = [
  pageRule({
    id: "intl/hreflang-invalid",
    category: "international",
    severity: "high",
    title: "Invalid hreflang value",
    description: "hreflang must be an ISO 639-1 language code optionally followed by an ISO 3166-1 region (e.g. en, en-GB) or x-default. Invalid values are ignored.",
    fix: "Correct the codes (common mistakes: en-UK → en-GB, using region alone, underscores).",
    verify: "Every hreflang value matches language(-REGION) or x-default.",
    docs: "https://developers.google.com/search/docs/specialty/international/localized-versions",
    check: ({ page }) => {
      const bad = page.data.hreflang.filter((h) => h.lang.toLowerCase() !== "x-default" && (!LANG_RE.test(h.lang) || /-uk$/i.test(h.lang)));
      return bad.length ? { evidence: [ev("Invalid values", bad.map((b) => b.lang).join(", "))] } : null;
    },
  }),
  pageRule({
    id: "intl/hreflang-self",
    category: "international",
    severity: "medium",
    title: "hreflang set lacks a self-reference",
    description: "Each page in an hreflang cluster should include itself.",
    fix: "Add an hreflang entry pointing to this page's own URL.",
    verify: "The hreflang set includes the page's canonical URL.",
    check: ({ page }) => {
      if (!page.data.hreflang.length) return null;
      const self = page.data.canonical ?? page.finalUrl;
      return page.data.hreflang.some((h) => h.url === self || h.url === page.finalUrl) ? null : { evidence: [ev("Page", self), ev("hreflang targets", listPreview(page.data.hreflang.map((h) => `${h.lang}: ${h.url}`)))] };
    },
  }),
  pageRule({
    id: "intl/hreflang-return",
    category: "international",
    severity: "medium",
    title: "hreflang missing return link",
    description: "hreflang annotations must be reciprocal. If page A points to B, B must point back to A, or both may be ignored.",
    fix: "Add the reciprocal hreflang link on the target pages.",
    verify: "Each alternate page lists this page in its hreflang set.",
    check: ({ page, site }) => {
      const missing: string[] = [];
      for (const h of page.data.hreflang) {
        if (h.url === page.finalUrl) continue;
        const target = site.pageByUrl.get(h.url);
        if (!target?.data) continue;
        if (!target.data.hreflang.some((t) => t.url === page.finalUrl || t.url === page.data.canonical)) missing.push(`${h.lang}: ${h.url}`);
      }
      return missing.length ? { evidence: [ev("No return link from", listPreview(missing))] } : null;
    },
  }),
  pageRule({
    id: "intl/hreflang-xdefault",
    category: "international",
    severity: "info",
    title: "No x-default hreflang",
    description: "x-default tells search engines which page to show users whose language doesn't match any alternate.",
    fix: "Add <link rel=\"alternate\" hreflang=\"x-default\" href=\"…\"> pointing to your language selector or default version.",
    verify: "hreflang set contains x-default.",
    check: ({ page }) => (page.data.hreflang.length >= 2 && !page.data.hreflang.some((h) => h.lang.toLowerCase() === "x-default") ? { evidence: [ev("Languages", page.data.hreflang.map((h) => h.lang).join(", "))] } : null),
  }),
  pageRule({
    id: "intl/lang-invalid",
    category: "international",
    severity: "low",
    title: "Invalid lang attribute",
    description: "The html lang attribute should be a valid BCP 47 tag.",
    fix: "Use a valid code such as en, en-US, de-DE.",
    verify: "lang attribute matches the pattern language(-REGION).",
    check: ({ page }) => (page.data.lang && !LANG_RE.test(page.data.lang.replace(/_/g, "-")) ? { evidence: [ev("lang", page.data.lang)] } : page.data.lang?.includes("_") ? { evidence: [ev("lang", page.data.lang), ev("Problem", "uses underscore instead of hyphen")] } : null),
  }),
];
