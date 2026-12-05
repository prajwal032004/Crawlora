/**
 * Single source of truth for branding and the public URL. No .env file needed.
 *
 * - To rename the product, change `name` (everything — header, metadata, OG image, JSON-LD — follows).
 * - Once the site is live, put its address in `productionUrl`. Until then, on Vercel the URL is
 *   detected automatically from Vercel's built-in system variables; locally it is http://localhost:3000.
 */
const productionUrl: string = "https://crawlora-website.vercel.app";

function resolveUrl(): string {
  if (productionUrl) return productionUrl.replace(/\/+$/, "");
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL; // set by Vercel automatically
  if (vercel) return `https://${vercel}`;
  return "http://localhost:3000";
}

export const site = {
  name: "Crawlora",
  tagline: "Free AI SEO audit & website checker",
  headline: "Enter a URL. Understand everything. Fix everything.",
  /** Meta description: kept under ~155 characters so search results don't truncate it. */
  description: "Free open-source SEO audit tool: crawl any site, find technical SEO, schema, speed and accessibility issues, and get a prioritised fix plan. No sign-up.",
  longDescription:
    "Crawlora is a free, open-source SEO audit tool and website checker. Crawl any site to find technical SEO, Open Graph, structured data, Core Web Vitals, accessibility, security and AI-search issues — with copy-ready fixes, a prioritised action plan and detailed website insights. No API keys, no sign-up.",
  shortDescription: "Free open-source SEO audit, website crawler and fix planner. No API keys, no sign-up.",
  keywords: [
    "SEO audit tool",
    "free SEO checker",
    "website audit",
    "technical SEO",
    "site crawler",
    "broken link checker",
    "Open Graph checker",
    "structured data validator",
    "schema markup",
    "Core Web Vitals",
    "accessibility checker",
    "AI SEO",
    "GEO",
    "llms.txt",
    "open source SEO",
  ],
  url: resolveUrl(),
  repo: "https://github.com/prajwal032004/Crawlora",
  author: "Prajwal",
  authorUrl: "https://github.com/prajwal032004",
  locale: "en_US",
  /** Search engine ownership verification tokens (Google Search Console). */
  verification: { google: "N5z16EW8tGD83J0Mc6vgz1sFqCllk7oVyvOQSNYjanU" },
} as const;
