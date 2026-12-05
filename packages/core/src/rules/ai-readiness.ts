import { AI_CRAWLERS, isAllowed, parseRobots } from "../robots.js";
import type { Rule } from "../types.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";

export const aiReadinessRules: Rule[] = [
  siteRule({
    id: "ai/crawlers-blocked",
    category: "ai-readiness",
    severity: "medium",
    title: "AI search crawlers are blocked",
    description:
      "robots.txt blocks crawlers that power AI search and assistant answers (e.g. OAI-SearchBot, Claude-SearchBot, PerplexityBot). Blocking training-only bots is a legitimate policy choice; blocking search/user-fetch bots removes you from AI answers.",
    fix: "If you want to appear in AI search results, allow the search and user-fetch agents while keeping training bots blocked if you prefer.",
    verify: "Re-run SiteLens: AI search bots show as allowed.",
    check: ({ crawl }) => {
      if (!crawl.robots.found) return null;
      const parsed = parseRobots(crawl.robots.raw);
      const blocked = AI_CRAWLERS.filter((c) => !isAllowed(parsed, crawl.startUrl, c.agent).allowed);
      if (!blocked.length) return null;
      const searchBlocked = blocked.filter((b) => b.purpose === "search" || b.purpose === "user-fetch");
      return {
        url: crawl.robots.url,
        severity: searchBlocked.length ? "medium" : "info",
        title: searchBlocked.length ? undefined : "AI training crawlers are blocked (policy choice)",
        evidence: [ev("Blocked agents", blocked.map((b) => `${b.agent} (${b.owner}, ${b.purpose})`).join("\n"))],
        fixCode: searchBlocked.length
          ? { label: "robots.txt — allow AI search, block training", language: "text", code: `${searchBlocked.map((b) => `User-agent: ${b.agent}\nAllow: /`).join("\n\n")}\n\nUser-agent: GPTBot\nUser-agent: Google-Extended\nUser-agent: CCBot\nDisallow: /` }
          : undefined,
      };
    },
  }),
  siteRule({
    id: "ai/llms-txt",
    category: "ai-readiness",
    severity: "info",
    title: "No llms.txt",
    description: "llms.txt is an emerging (not yet widely adopted) convention that gives LLM tools a curated, markdown map of your most important content.",
    fix: "Optionally publish /llms.txt. SiteLens generates a draft from your crawl in the Fixes tab.",
    verify: "https://your-site/llms.txt returns 200 text/plain or text/markdown.",
    docs: "https://llmstxt.org/",
    check: ({ crawl }) => (crawl.extraFiles.llmsTxt && crawl.extraFiles.llmsTxt.status !== 200 ? { url: `${crawl.origin}/llms.txt`, evidence: [ev("Status", crawl.extraFiles.llmsTxt.status)] } : null),
  }),
  pageRule({
    id: "ai/semantic-structure",
    category: "ai-readiness",
    severity: "low",
    title: "Weak semantic structure for AI extraction",
    description: "AI systems segment pages by headings and semantic elements. Pages with long text but few headings, lists or tables are harder to quote accurately.",
    fix: "Use descriptive H2/H3 headings, short paragraphs, lists and tables for facts, and semantic elements (main, article).",
    verify: "Content is split into clearly headed sections of ~100–300 words.",
    source: "heuristic",
    check: ({ page }) => {
      const d = page.data;
      if (d.wordCount < 400) return null;
      const subs = d.headings.filter((h) => h.level >= 2).length;
      const longParas = d.paragraphs.filter((p) => p.split(/\s+/).length > 150).length;
      const problems = [subs < 2 && "few subheadings", d.lists + d.tables === 0 && "no lists or tables", longParas > 0 && `${longParas} very long paragraph(s)`, !d.semantic.main && !d.semantic.article && "no <main>/<article>"].filter(Boolean) as string[];
      return problems.length >= 2 ? { evidence: [ev("Signals", problems.join("; ")), ev("Words", d.wordCount)] } : null;
    },
  }),
  pageRule({
    id: "ai/faq-schema",
    category: "ai-readiness",
    severity: "info",
    title: "Question-style headings without matching structured data",
    description: "The page is organised as questions and answers. Marking it up (FAQPage/QAPage) or keeping concise answers directly under each question helps answer engines extract it.",
    fix: "Keep a 40–60 word direct answer right below each question heading; add FAQPage JSON-LD if the content is a genuine FAQ.",
    verify: "Each question heading is followed by a short, self-contained answer.",
    source: "heuristic",
    check: ({ page }) => {
      const types = page.data.jsonLd.flatMap((b) => b.types);
      return page.data.questionHeadings >= 3 && !types.some((t) => /FAQPage|QAPage/.test(t)) ? { evidence: [ev("Question headings", page.data.questionHeadings)] } : null;
    },
  }),
  pageRule({
    id: "ai/authorship",
    category: "ai-readiness",
    severity: "low",
    title: "Article without author or date",
    description: "Clear authorship and dates are trust signals for both search quality systems (E-E-A-T) and AI answer engines choosing sources.",
    fix: "Show the author (linked to a bio) and publish/updated dates on the page and in Article JSON-LD.",
    verify: "Author name and date visible and present in structured data.",
    check: ({ page }) => {
      const types = page.data.jsonLd.flatMap((b) => b.types);
      const isArticle = types.some((t) => /Article|BlogPosting/.test(t)) || page.data.og["og:type"] === "article";
      if (!isArticle) return null;
      const missing = [!page.data.author && !page.data.jsonLd.some((b) => JSON.stringify(b.data).includes('"author"')) && "author", !page.data.publishedTime && !page.data.jsonLd.some((b) => JSON.stringify(b.data).includes("datePublished")) && "published date"].filter(Boolean) as string[];
      return missing.length ? { evidence: [ev("Missing", missing.join(", "))] } : null;
    },
  }),
  siteRule({
    id: "ai/trust-pages",
    category: "ai-readiness",
    severity: "low",
    title: "No About or Contact page found",
    description: "About and contact pages are basic trust signals for users, search quality raters and AI systems assessing source reliability.",
    fix: "Create and link (e.g. from the footer) an About page and a Contact page.",
    verify: "Both pages are linked from the homepage.",
    check: ({ htmlPages, crawl }) => {
      if (htmlPages.length < 5) return null;
      const urls = new Set<string>();
      htmlPages.forEach((p) => p.data.links.filter((l) => l.internal).forEach((l) => urls.add(`${l.url} ${l.text}`.toLowerCase())));
      const all = [...urls].join("\n");
      const missing = [!/about|über|a-propos|sobre|chi-siamo/.test(all) && "About", !/contact|kontakt|contacto|contatti|support/.test(all) && "Contact"].filter(Boolean) as string[];
      return missing.length ? { url: crawl.startUrl, evidence: [ev("Not found", missing.join(", "))] } : null;
    },
  }),
  pageRule({
    id: "ai/noscript-content",
    category: "ai-readiness",
    severity: "info",
    title: "Most AI crawlers will see an empty page",
    description: "AI crawlers (GPTBot, ClaudeBot, PerplexityBot, etc.) generally do not execute JavaScript; this page's initial HTML has almost no content.",
    fix: "Server-render or pre-render the main content.",
    verify: "`curl -A ClaudeBot <url>` returns the main content.",
    check: ({ page }) => (page.data.likelyClientRendered ? { evidence: [ev("Words in initial HTML", page.data.wordCount), ev("Frameworks", listPreview(page.data.frameworkHints) || "—")] } : null),
  }),
];
