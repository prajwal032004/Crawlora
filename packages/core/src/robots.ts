/**
 * robots.txt parser implementing RFC 9309 semantics:
 * - groups keyed by user-agent (case-insensitive, product token match)
 * - most specific (longest) matching rule wins; Allow wins ties
 * - supports `*` wildcards and `$` end anchors
 */

export interface RobotsRule {
  allow: boolean;
  path: string;
}

export interface RobotsGroup {
  agents: string[];
  rules: RobotsRule[];
  crawlDelay?: number;
}

export interface ParsedRobots {
  groups: RobotsGroup[];
  sitemaps: string[];
  invalidLines: number[];
}

export function parseRobots(text: string): ParsedRobots {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  const invalidLines: number[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;

  text.split(/\r?\n/).forEach((rawLine, idx) => {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) return;
    const colon = line.indexOf(":");
    if (colon === -1) {
      invalidLines.push(idx + 1);
      return;
    }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    switch (key) {
      case "user-agent": {
        if (!current || !lastWasAgent) {
          current = { agents: [], rules: [] };
          groups.push(current);
        }
        current.agents.push(value.toLowerCase());
        lastWasAgent = true;
        return;
      }
      case "allow":
      case "disallow": {
        lastWasAgent = false;
        if (!current) {
          invalidLines.push(idx + 1);
          return;
        }
        // An empty Disallow means "allow everything" — represent as no rule.
        if (value === "" ) return;
        current.rules.push({ allow: key === "allow", path: value });
        return;
      }
      case "crawl-delay": {
        lastWasAgent = false;
        const n = Number(value);
        if (current && Number.isFinite(n)) current.crawlDelay = n;
        return;
      }
      case "sitemap": {
        if (value) sitemaps.push(value);
        return;
      }
      default:
        lastWasAgent = false;
        // Unknown directives (host, clean-param, ...) are ignored per RFC.
        return;
    }
  });
  return { groups, sitemaps, invalidLines };
}

function patternToRegex(pattern: string): RegExp {
  let p = pattern;
  const anchored = p.endsWith("$");
  if (anchored) p = p.slice(0, -1);
  const escaped = p.replace(/[.+?^{}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp(`^${escaped}${anchored ? "$" : ""}`);
}

/** Select the group(s) that apply to a user agent (falls back to `*`). */
export function groupsFor(robots: ParsedRobots, userAgent: string): RobotsGroup[] {
  const token = userAgent.toLowerCase();
  const specific = robots.groups.filter((g) => g.agents.some((a) => a !== "*" && token.includes(a)));
  if (specific.length) return specific;
  return robots.groups.filter((g) => g.agents.includes("*"));
}

export interface RobotsVerdict {
  allowed: boolean;
  rule?: RobotsRule;
  matchedAgent?: string;
}

export function isAllowed(robots: ParsedRobots, url: string, userAgent: string): RobotsVerdict {
  let path: string;
  try {
    const u = new URL(url);
    path = decodeSafe(u.pathname) + u.search;
  } catch {
    return { allowed: true };
  }
  if (path === "/robots.txt") return { allowed: true };
  const groups = groupsFor(robots, userAgent);
  let best: RobotsRule | undefined;
  for (const g of groups) {
    for (const r of g.rules) {
      if (!patternToRegex(decodeSafe(r.path)).test(path)) continue;
      if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow && !best.allow)) {
        best = r;
      }
    }
  }
  return { allowed: !best || best.allow, rule: best, matchedAgent: groups[0]?.agents.join(", ") };
}

export function crawlDelayFor(robots: ParsedRobots, userAgent: string): number | undefined {
  for (const g of groupsFor(robots, userAgent)) if (g.crawlDelay !== undefined) return g.crawlDelay;
  return undefined;
}

function decodeSafe(s: string): string {
  try {
    return decodeURI(s);
  } catch {
    return s;
  }
}

/** Well-known AI crawlers and what they are used for. */
export const AI_CRAWLERS: { agent: string; owner: string; purpose: "training" | "search" | "user-fetch" | "mixed" }[] = [
  { agent: "GPTBot", owner: "OpenAI", purpose: "training" },
  { agent: "OAI-SearchBot", owner: "OpenAI", purpose: "search" },
  { agent: "ChatGPT-User", owner: "OpenAI", purpose: "user-fetch" },
  { agent: "ClaudeBot", owner: "Anthropic", purpose: "training" },
  { agent: "Claude-SearchBot", owner: "Anthropic", purpose: "search" },
  { agent: "Claude-User", owner: "Anthropic", purpose: "user-fetch" },
  { agent: "PerplexityBot", owner: "Perplexity", purpose: "search" },
  { agent: "Perplexity-User", owner: "Perplexity", purpose: "user-fetch" },
  { agent: "Google-Extended", owner: "Google", purpose: "training" },
  { agent: "Applebot-Extended", owner: "Apple", purpose: "training" },
  { agent: "Amazonbot", owner: "Amazon", purpose: "mixed" },
  { agent: "meta-externalagent", owner: "Meta", purpose: "training" },
  { agent: "CCBot", owner: "Common Crawl", purpose: "training" },
  { agent: "Bytespider", owner: "ByteDance", purpose: "training" },
  { agent: "DuckAssistBot", owner: "DuckDuckGo", purpose: "search" },
];
