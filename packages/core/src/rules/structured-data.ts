import type { Rule } from "../types.js";
import { validateJsonLd } from "../schema.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";
import { generateJsonLd } from "../fixes/jsonld.js";

export const structuredDataRules: Rule[] = [
  pageRule({
    id: "schema/invalid-json",
    category: "structured-data",
    severity: "high",
    title: "JSON-LD block cannot be parsed",
    description: "A syntax error makes the entire structured-data block invisible to search engines.",
    fix: "Fix the JSON syntax (trailing commas, unescaped quotes, comments are not allowed).",
    verify: "Run the block through Google's Rich Results Test or a JSON validator.",
    docs: "https://search.google.com/test/rich-results",
    check: ({ page }) =>
      page.data.jsonLd
        .filter((b) => b.error)
        .map((b) => ({ evidence: [ev("Parse error", b.error), ev("Snippet", b.raw.slice(0, 200))] })),
  }),
  pageRule({
    id: "schema/validation",
    category: "structured-data",
    severity: "medium",
    title: "Structured data is missing required properties",
    description: "Rich results are only eligible when required properties are present and valid.",
    fix: "Add the missing properties listed in the evidence.",
    verify: "Google Rich Results Test shows the item as valid with no errors.",
    docs: "https://developers.google.com/search/docs/appearance/structured-data/search-gallery",
    check: ({ page }) => {
      const issues = page.data.jsonLd.filter((b) => !b.error).flatMap((b) => validateJsonLd(b.data));
      const errors = issues.filter((i) => i.level === "error");
      const warnings = issues.filter((i) => i.level === "warning");
      if (!errors.length && !warnings.length) return null;
      if (!errors.length)
        return { severity: "info", title: "Structured data could be enhanced", evidence: [ev("Recommendations", listPreview(warnings.map((w) => `${w.type}: ${w.message}`), 8))] };
      return { evidence: [ev("Errors", listPreview(errors.map((e) => `${e.type} (${e.path}): ${e.message}`), 8)), ev("Warnings", warnings.length)] };
    },
  }),
  siteRule({
    id: "schema/none",
    category: "structured-data",
    severity: "medium",
    title: "No structured data found on the site",
    description: "Structured data (JSON-LD) helps search engines and AI assistants understand entities on your pages and unlocks rich results.",
    fix: "Add Organization + WebSite JSON-LD to the homepage, and page-type schema (Article, Product, FAQPage, BreadcrumbList…) on templates. See the generated code below.",
    verify: "Rich Results Test detects the items.",
    check: ({ htmlPages, crawl }) => {
      if (!htmlPages.length || htmlPages.some((p) => p.data.jsonLd.length || p.data.microdataTypes.length || p.data.rdfaTypes.length)) return null;
      const home = htmlPages.find((p) => p.finalUrl === crawl.startUrl) ?? htmlPages[0]!;
      return { url: home.finalUrl, evidence: [ev("Pages checked", htmlPages.length)], fixCode: { label: "Homepage JSON-LD", language: "html", code: generateJsonLd(home, "Organization+WebSite") } };
    },
  }),
  siteRule({
    id: "schema/homepage-entity",
    category: "structured-data",
    severity: "low",
    title: "Homepage lacks Organization / WebSite schema",
    description: "Organization and WebSite markup on the homepage establish your brand entity (name, logo, social profiles).",
    fix: "Add Organization and WebSite JSON-LD to the homepage.",
    verify: "Rich Results Test on the homepage detects Organization and WebSite.",
    docs: "https://developers.google.com/search/docs/appearance/structured-data/organization",
    check: ({ htmlPages, crawl }) => {
      const home = htmlPages.find((p) => p.finalUrl === crawl.startUrl);
      if (!home || !home.data.jsonLd.length) return null;
      const types = home.data.jsonLd.flatMap((b) => b.types);
      const hasOrg = types.some((t) => /Organization|LocalBusiness|Corporation|Person/.test(t));
      const hasSite = types.includes("WebSite");
      if (hasOrg && hasSite) return null;
      return { url: home.finalUrl, evidence: [ev("Types found", types.join(", ") || "none"), ev("Missing", [!hasOrg && "Organization", !hasSite && "WebSite"].filter(Boolean).join(", "))], fixCode: { label: "Add JSON-LD", language: "html", code: generateJsonLd(home, "Organization+WebSite") } };
    },
  }),
  pageRule({
    id: "schema/breadcrumbs",
    category: "structured-data",
    severity: "info",
    title: "Deep page without BreadcrumbList schema",
    description: "Breadcrumb markup replaces the URL in search results with a readable path and clarifies site hierarchy.",
    fix: "Add BreadcrumbList JSON-LD mirroring the page's position in the site.",
    verify: "Rich Results Test detects a valid Breadcrumb.",
    check: ({ page }) => {
      const depth = new URL(page.finalUrl).pathname.split("/").filter(Boolean).length;
      const types = [...page.data.jsonLd.flatMap((b) => b.types), ...page.data.microdataTypes];
      return depth >= 2 && !types.includes("BreadcrumbList") ? { evidence: [ev("Path depth", depth)], fixCode: { label: "BreadcrumbList", language: "html", code: generateJsonLd(page, "BreadcrumbList") } } : null;
    },
  }),
];
