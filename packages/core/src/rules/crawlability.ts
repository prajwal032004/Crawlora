import type { Rule } from "../types.js";
import { pathOf, safeUrl } from "../url.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";

const GENERIC_ANCHORS = /^(click here|here|read more|more|learn more|this|link|go|continue|details|this page|click|see more|view more)$/i;

export const crawlabilityRules: Rule[] = [
  siteRule({
    id: "crawl/broken-internal-links",
    category: "crawlability",
    severity: "high",
    title: "Broken internal link",
    description: "Internal links that return 4xx/5xx waste crawl budget, leak link equity and frustrate visitors.",
    fix: "Update the link to the correct live URL, or 301-redirect the dead URL to its closest replacement.",
    verify: "Re-run the crawl; the target should return 200 (or a single 301 to a 200 page).",
    docs: "https://developers.google.com/search/docs/crawling-indexing/http-network-errors",
    check: ({ crawl }) =>
      crawl.linkChecks
        .filter((l) => l.internal && l.status >= 400)
        .flatMap((l) =>
          l.foundOn.slice(0, 20).map((src) => ({
            url: src,
            evidence: [ev("Broken target", l.url), ev("HTTP status", l.status), ev("Linked from", `${l.foundOn.length} page(s)`)],
          })),
        ),
  }),
  siteRule({
    id: "crawl/broken-external-links",
    category: "crawlability",
    severity: "medium",
    title: "Broken outbound link",
    description: "Links to external pages that no longer exist degrade user trust and content quality signals.",
    fix: "Replace the link with a working source, link to an archived copy, or remove it.",
    verify: "Open the target URL; it should load with status 200.",
    check: ({ crawl }) =>
      crawl.linkChecks
        .filter((l) => !l.internal && (l.status === 404 || l.status === 410 || (l.status >= 500 && l.status < 600) || /ENOTFOUND|getaddrinfo|dns/i.test(l.error ?? "")))
        .flatMap((l) => l.foundOn.slice(0, 10).map((src) => ({ url: src, evidence: [ev("Broken target", l.url), ev("Status", l.status || l.error)] }))),
  }),
  siteRule({
    id: "crawl/error-pages",
    category: "crawlability",
    severity: "high",
    title: "Page returns an error status",
    description: "URLs discovered on the site (via links or sitemap) that respond with 4xx/5xx cannot be indexed.",
    fix: "Restore the page, or redirect it (301) to the most relevant live URL and update internal links.",
    verify: "Request the URL (e.g. `curl -I <url>`) and confirm a 200 or 301 response.",
    check: ({ crawl }) =>
      crawl.pages
        .filter((p) => p.status >= 400)
        .map((p) => ({ url: p.url, severity: p.status >= 500 ? "critical" : "high", evidence: [ev("HTTP status", p.status), ev("Found on", p.foundOn ?? (p.fromSitemap ? "XML sitemap" : "start URL"))] })),
  }),
  siteRule({
    id: "crawl/unreachable-pages",
    category: "crawlability",
    severity: "medium",
    title: "Page could not be fetched",
    description: "The crawler could not get any HTTP response (DNS, TLS, timeout or connection error).",
    fix: "Check server availability, TLS certificate validity and firewall/WAF rules for crawlers.",
    verify: "Fetch the URL from a different network and with `curl -v` to inspect the error.",
    check: ({ crawl }) =>
      crawl.pages.filter((p) => p.status === 0 && !p.blockedByRobots && p.error).map((p) => ({ url: p.url, evidence: [ev("Error", p.error)] })),
  }),
  siteRule({
    id: "crawl/redirect-chains",
    category: "crawlability",
    severity: "medium",
    title: "Redirect chain",
    description: "Multiple hops slow users down and search engines may stop following after several redirects.",
    fix: "Point the original URL (and internal links to it) directly at the final destination with a single 301.",
    verify: "`curl -IL <url>` should show exactly one redirect followed by 200.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/301-redirects",
    check: ({ crawl }) =>
      crawl.pages
        .filter((p) => p.redirects.length > 1)
        .map((p) => ({ url: p.url, evidence: [ev("Hops", p.redirects.length), ev("Chain", [...p.redirects.map((r) => `${r.status} ${r.url}`), p.finalUrl].join("\n→ "))] })),
  }),
  siteRule({
    id: "crawl/temporary-redirects",
    category: "crawlability",
    severity: "low",
    title: "Temporary (302/307) redirect used",
    description: "Temporary redirects signal the move is not permanent; permanent moves should use 301/308 so signals consolidate on the target.",
    fix: "If the move is permanent, change the redirect to 301 (or 308).",
    verify: "`curl -I <url>` should return 301/308.",
    check: ({ crawl }) =>
      crawl.pages
        .filter((p) => p.redirects.some((r) => r.status === 302 || r.status === 307))
        .map((p) => ({ url: p.url, evidence: [ev("Redirect", p.redirects.map((r) => `${r.status} → ${r.location}`).join("\n"))] })),
  }),
  siteRule({
    id: "crawl/internal-links-to-redirects",
    category: "crawlability",
    severity: "low",
    title: "Internal links point to redirecting URLs",
    description: "Linking to URLs that redirect adds latency and dilutes signals. Link to the final URL instead.",
    fix: "Update internal links to point to the final destination URL.",
    verify: "Re-crawl; internal link targets should return 200 directly.",
    check: ({ crawl }) =>
      crawl.linkChecks
        .filter((l) => l.internal && l.redirectedTo && l.status >= 200 && l.status < 400)
        .flatMap((l) => l.foundOn.slice(0, 10).map((src) => ({ url: src, evidence: [ev("Link target", l.url), ev("Redirects to", l.redirectedTo)] }))),
  }),
  siteRule({
    id: "crawl/robots-missing",
    category: "crawlability",
    severity: "low",
    title: "robots.txt not found",
    description: "Without robots.txt crawlers assume everything is allowed, and you lose a standard place to declare your sitemap.",
    fix: "Add /robots.txt with your crawl rules and a `Sitemap:` line. SiteLens can generate one in the Fixes tab.",
    verify: "Open https://your-site/robots.txt; it should return 200 with text/plain.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/robots/create-robots-txt",
    check: ({ crawl }) => (!crawl.robots.found && crawl.robots.status < 500 ? { url: crawl.robots.url, evidence: [ev("HTTP status", crawl.robots.status || crawl.robots.error)] } : null),
  }),
  siteRule({
    id: "crawl/robots-server-error",
    category: "crawlability",
    severity: "critical",
    title: "robots.txt returns a server error",
    description: "Per RFC 9309 and Google's documentation, a 5xx on robots.txt makes crawlers treat the whole site as disallowed.",
    fix: "Make /robots.txt return 200 (or 404 if you have no rules). Never let it error.",
    verify: "`curl -I https://your-site/robots.txt` should return 200 or 404.",
    check: ({ crawl }) => (crawl.robots.status >= 500 ? { url: crawl.robots.url, evidence: [ev("HTTP status", crawl.robots.status)] } : null),
  }),
  siteRule({
    id: "crawl/start-url-blocked",
    category: "crawlability",
    severity: "critical",
    title: "Homepage blocked by robots.txt",
    description: "robots.txt disallows the start URL, so search engines cannot crawl it.",
    fix: "Remove or narrow the `Disallow` rule that matches this URL.",
    verify: "Use the robots.txt tester in Search Console or re-run SiteLens.",
    check: ({ crawl }) => {
      const p = crawl.pages.find((x) => x.url === crawl.startUrl);
      return p?.blockedByRobots ? { url: p.url, evidence: [ev("robots.txt", crawl.robots.url)] } : null;
    },
  }),
  siteRule({
    id: "crawl/blocked-pages",
    category: "crawlability",
    severity: "info",
    title: "Linked page disallowed by robots.txt",
    description: "These internal URLs are linked but disallowed. That is fine for private areas; make sure nothing you want indexed is blocked.",
    fix: "If the page should rank, remove the matching Disallow rule. If not, consider removing internal links to it.",
    verify: "Check the URL against robots.txt with a robots tester.",
    check: ({ crawl }) => crawl.pages.filter((p) => p.blockedByRobots && p.url !== crawl.startUrl).slice(0, 50).map((p) => ({ url: p.url, evidence: [ev("Linked from", p.foundOn)] })),
  }),
  siteRule({
    id: "crawl/sitemap-missing",
    category: "crawlability",
    severity: "medium",
    title: "No XML sitemap found",
    description: "A sitemap helps search engines discover all your URLs, especially new or deeply nested pages.",
    fix: "Publish /sitemap.xml listing your canonical, indexable URLs and reference it in robots.txt. SiteLens can generate one from this crawl.",
    verify: "Open /sitemap.xml and submit it in Google Search Console.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap",
    check: ({ crawl }) =>
      crawl.sitemap.urls.length === 0
        ? { url: crawl.origin + "/sitemap.xml", evidence: [ev("Tried", crawl.sitemap.sources.map((s) => `${s.url} → ${s.error ?? s.status}`).join("\n") || "no sitemap sources")] }
        : null,
  }),
  siteRule({
    id: "crawl/sitemap-not-in-robots",
    category: "crawlability",
    severity: "low",
    title: "Sitemap not referenced in robots.txt",
    description: "Declaring the sitemap in robots.txt lets every crawler find it without manual submission.",
    fix: "Add `Sitemap: https://your-site/sitemap.xml` to robots.txt.",
    verify: "robots.txt contains a Sitemap: line with an absolute URL.",
    check: ({ crawl }) => (crawl.robots.found && crawl.robots.sitemaps.length === 0 && crawl.sitemap.urls.length > 0 ? { url: crawl.robots.url, evidence: [ev("Sitemap found at", crawl.sitemap.sources[0]?.url)] } : null),
  }),
  siteRule({
    id: "crawl/sitemap-bad-urls",
    category: "crawlability",
    severity: "medium",
    title: "Sitemap lists non-indexable URLs",
    description: "Sitemaps should only contain canonical URLs that return 200 and are indexable. Errors, redirects and noindex URLs waste crawl budget and send mixed signals.",
    fix: "Regenerate the sitemap to include only final, canonical, 200-status, indexable URLs.",
    verify: "Every URL in the sitemap should return 200 with a self-referencing canonical and no noindex.",
    check: ({ crawl }) =>
      crawl.pages
        .filter((p) => p.fromSitemap)
        .map((p) => {
          const reasons: string[] = [];
          if (p.status >= 300 || p.status === 0) reasons.push(p.redirects.length ? `redirects to ${p.finalUrl}` : `status ${p.status || p.error}`);
          if (p.redirects.length && p.status < 300) reasons.push(`redirects to ${p.finalUrl}`);
          if (/noindex/i.test(p.data?.metaRobots ?? "") || /noindex/i.test(p.headers["x-robots-tag"] ?? "")) reasons.push("noindex");
          if (p.data?.canonical && p.data.canonical !== p.finalUrl) reasons.push(`canonicalised to ${p.data.canonical}`);
          return reasons.length ? { url: p.url, evidence: [ev("Problem", reasons.join("; "))] } : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
  }),
  siteRule({
    id: "crawl/orphan-pages",
    category: "crawlability",
    severity: "medium",
    title: "Orphan page (in sitemap, not linked internally)",
    description: "Pages without internal links are hard for users and crawlers to discover and receive little internal link equity.",
    fix: "Link to the page from relevant pages, navigation, or hub/category pages — or remove it from the sitemap if obsolete.",
    verify: "Re-crawl: the page should be discovered through links (inlinks > 0).",
    check: ({ crawl }) => {
      if (crawl.limits.hitPageLimit) return null; // can't be sure when crawl was truncated
      return crawl.pages
        .filter((p) => p.fromSitemap && p.depth === -1 && p.inlinks === 0 && p.status >= 200 && p.status < 300)
        .map((p) => ({ url: p.url, evidence: [ev("Internal inlinks", 0), ev("Source", "XML sitemap only")] }));
    },
  }),
  siteRule({
    id: "crawl/deep-pages",
    category: "crawlability",
    severity: "low",
    title: "Page is deep in the site architecture",
    description: "Pages more than 3 clicks from the homepage are crawled less often and tend to perform worse.",
    fix: "Add links from higher-level pages (navigation, hubs, related content) to bring the page within 3 clicks.",
    verify: "Re-crawl and confirm click depth ≤ 3.",
    check: ({ crawl }) => crawl.pages.filter((p) => p.depth > 3 && p.status === 200).map((p) => ({ url: p.url, evidence: [ev("Click depth", p.depth)] })),
  }),
  pageRule({
    id: "crawl/internal-nofollow",
    category: "crawlability",
    severity: "low",
    title: "Internal links marked nofollow",
    description: "rel=nofollow on internal links stops link equity from flowing between your own pages.",
    fix: "Remove rel=\"nofollow\" from internal links. Use robots meta or authentication for pages you want to keep out of search.",
    verify: "Inspect the links: they should not carry rel=nofollow.",
    check: ({ page }) => {
      const links = page.data.links.filter((l) => l.internal && l.nofollow);
      return links.length ? { evidence: [ev("Count", links.length), ev("Examples", listPreview(links.map((l) => l.url)))] } : null;
    },
  }),
  pageRule({
    id: "crawl/generic-anchor-text",
    category: "crawlability",
    severity: "low",
    title: "Non-descriptive link text",
    description: "Anchors like “click here” give search engines and screen-reader users no context about the target.",
    fix: "Rewrite the anchor text to describe the destination, e.g. “View pricing plans”.",
    verify: "Each link's text should make sense out of context.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/links-crawlable#anchor-text-placement",
    check: ({ page }) => {
      const bad = page.data.links.filter((l) => l.anchor && GENERIC_ANCHORS.test(l.text));
      return bad.length ? { evidence: [ev("Count", bad.length), ev("Examples", listPreview(bad.map((l) => `"${l.text}" → ${l.url}`)))] } : null;
    },
  }),
  pageRule({
    id: "crawl/empty-anchor",
    category: "accessibility",
    severity: "medium",
    title: "Link without accessible text",
    description: "Links with no text (and images without alt inside) are announced as just “link” by screen readers and give no anchor signal.",
    fix: "Add visible text, an aria-label, or an alt attribute on the linked image.",
    verify: "Every <a> should expose a non-empty accessible name.",
    check: ({ page }) => {
      const bad = page.data.links.filter((l) => l.anchor && !l.text && !(l.hasImage && l.imageAlt));
      return bad.length ? { evidence: [ev("Count", bad.length), ev("Targets", listPreview(bad.map((l) => l.href)))] } : null;
    },
  }),
  pageRule({
    id: "crawl/too-many-links",
    category: "crawlability",
    severity: "low",
    title: "Very high number of links on page",
    description: "Hundreds of links dilute the value passed to each and can indicate bloated navigation.",
    fix: "Trim navigation/footer links and focus on the most important internal destinations.",
    verify: "Keep links per page well below 300.",
    check: ({ page }) => (page.data.links.length > 300 ? { evidence: [ev("Links", page.data.links.length)] } : null),
  }),
  pageRule({
    id: "crawl/url-structure",
    category: "crawlability",
    severity: "low",
    title: "URL structure could be cleaner",
    description: "Short, lowercase, hyphen-separated URLs are easier to read, share and understand.",
    fix: "Use lowercase, hyphens instead of underscores, fewer parameters, and descriptive words. Redirect old URLs with 301.",
    verify: "New URLs follow the pattern /lowercase-words-with-hyphens.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/url-structure",
    check: ({ page }) => {
      const u = safeUrl(page.finalUrl);
      if (!u) return null;
      const problems: string[] = [];
      if (/[A-Z]/.test(u.pathname)) problems.push("contains uppercase characters");
      if (u.pathname.includes("_")) problems.push("uses underscores instead of hyphens");
      if (page.finalUrl.length > 115) problems.push(`is long (${page.finalUrl.length} chars)`);
      if ([...u.searchParams.keys()].length > 2) problems.push(`has ${[...u.searchParams.keys()].length} query parameters`);
      if (/\/\/.+\/\//.test(u.pathname)) problems.push("contains double slashes");
      if (/%20|\s/.test(u.pathname)) problems.push("contains spaces");
      return problems.length ? { evidence: [ev("URL", pathOf(page.finalUrl)), ev("Issues", problems.join("; "))] } : null;
    },
  }),
  siteRule({
    id: "crawl/duplicate-url-variants",
    category: "crawlability",
    severity: "medium",
    title: "Same content served on multiple URL variants",
    description: "Trailing-slash, case or parameter variants that all return 200 split signals between duplicates.",
    fix: "Pick one variant, 301-redirect the others to it, and use a self-referencing canonical.",
    verify: "Only one variant returns 200; the others 301 to it.",
    check: ({ htmlPages }) => {
      const groups = new Map<string, string[]>();
      for (const p of htmlPages) {
        const u = safeUrl(p.finalUrl);
        if (!u) continue;
        const key = `${u.host}${u.pathname.toLowerCase().replace(/\/+$/, "").replace(/\/index\.(html?|php)$/, "")}`;
        groups.set(key, [...(groups.get(key) ?? []), p.finalUrl]);
      }
      return [...groups.values()]
        .filter((g) => new Set(g).size > 1)
        .map((g) => ({ url: g[0]!, evidence: [ev("Variants returning 200", [...new Set(g)].join("\n"))] }));
    },
  }),
  siteRule({
    id: "crawl/http-not-redirected",
    category: "security",
    severity: "high",
    title: "HTTP version does not redirect to HTTPS",
    description: "If http:// serves content instead of redirecting, users and crawlers may land on the insecure, duplicate version.",
    fix: "Add a server-wide 301 redirect from http:// to https:// and enable HSTS.",
    verify: "`curl -I http://your-site/` returns 301 with a Location on https://.",
    check: ({ crawl }) => {
      const h = crawl.extraFiles.httpCheck;
      if (!h || !crawl.origin.startsWith("https:")) return null;
      if (h.status >= 200 && h.status < 300 && h.finalUrl.startsWith("http:")) return { url: h.url, evidence: [ev("Response", `${h.status} served over HTTP`)] };
      return null;
    },
  }),
];
