import type { CrawledPage, PageData } from "../types.js";
import { safeUrl } from "../url.js";

type HtmlPage = CrawledPage & { data: PageData };
export type JsonLdKind = "Organization+WebSite" | "BreadcrumbList" | "Article" | "FAQPage" | "Product" | "LocalBusiness" | "WebPage";

const siteName = (p: HtmlPage) => p.data.og["og:site_name"] ?? (p.data.title ?? "").split(/\s[|–—-]\s/).pop()?.trim() ?? new URL(p.finalUrl).hostname;

/** Generate JSON-LD prefilled from the page's real data. Unknown values are marked with TODO. */
export function buildJsonLd(page: HtmlPage, kind: JsonLdKind): Record<string, unknown> {
  const d = page.data;
  const origin = new URL(page.finalUrl).origin;
  const name = siteName(page);
  switch (kind) {
    case "Organization+WebSite":
      return {
        "@context": "https://schema.org",
        "@graph": [
          {
            "@type": "Organization",
            "@id": `${origin}/#organization`,
            name,
            url: `${origin}/`,
            logo: d.appleTouchIcon ?? d.favicon ?? `${origin}/logo.png`,
            sameAs: d.links.filter((l) => /(twitter|x|linkedin|facebook|instagram|youtube|github|tiktok|mastodon)\.(com|social)/i.test(safeUrl(l.url)?.hostname ?? "")).map((l) => l.url).slice(0, 8),
          },
          { "@type": "WebSite", "@id": `${origin}/#website`, name, url: `${origin}/`, publisher: { "@id": `${origin}/#organization` }, inLanguage: d.lang ?? undefined },
        ],
      };
    case "BreadcrumbList": {
      const u = new URL(page.finalUrl);
      const parts = u.pathname.split("/").filter(Boolean);
      const items = [{ name: "Home", item: `${origin}/` }];
      let acc = "";
      parts.forEach((p, i) => {
        acc += `/${p}`;
        const isLast = i === parts.length - 1;
        items.push({ name: isLast ? (d.headings.find((h) => h.level === 1)?.text ?? titleCase(p)) : titleCase(p), item: `${origin}${acc}${u.pathname.endsWith("/") || !isLast ? "/" : ""}` });
      });
      return { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: it.item })) };
    }
    case "Article":
      return {
        "@context": "https://schema.org",
        "@type": "Article",
        headline: (d.headings.find((h) => h.level === 1)?.text ?? d.title ?? "").slice(0, 110),
        description: d.metaDescription ?? undefined,
        image: d.og["og:image"] ? [d.og["og:image"]] : ["TODO: absolute image URL"],
        datePublished: d.publishedTime ?? "TODO: ISO 8601 date",
        dateModified: d.modifiedTime ?? d.publishedTime ?? "TODO: ISO 8601 date",
        author: d.author ? { "@type": "Person", name: d.author } : { "@type": "Person", name: "TODO: author name", url: "TODO: author bio URL" },
        publisher: { "@type": "Organization", name, logo: { "@type": "ImageObject", url: d.favicon ?? `${origin}/logo.png` } },
        mainEntityOfPage: page.finalUrl,
      };
    case "FAQPage": {
      const qs = d.headings.filter((h) => h.level >= 2 && /\?$/.test(h.text)).slice(0, 10);
      return {
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: (qs.length ? qs : [{ text: "TODO: question?" }]).map((q) => ({ "@type": "Question", name: q.text, acceptedAnswer: { "@type": "Answer", text: "TODO: the answer exactly as shown on the page" } })),
      };
    }
    case "Product":
      return {
        "@context": "https://schema.org",
        "@type": "Product",
        name: d.headings.find((h) => h.level === 1)?.text ?? d.title,
        description: d.metaDescription ?? undefined,
        image: d.og["og:image"] ?? "TODO",
        brand: { "@type": "Brand", name },
        offers: { "@type": "Offer", price: "TODO", priceCurrency: "USD", availability: "https://schema.org/InStock", url: page.finalUrl },
      };
    case "LocalBusiness":
      return {
        "@context": "https://schema.org",
        "@type": "LocalBusiness",
        name,
        url: `${origin}/`,
        image: d.og["og:image"] ?? undefined,
        telephone: "TODO",
        address: { "@type": "PostalAddress", streetAddress: "TODO", addressLocality: "TODO", postalCode: "TODO", addressCountry: "TODO" },
      };
    case "WebPage":
    default:
      return { "@context": "https://schema.org", "@type": "WebPage", name: d.title, description: d.metaDescription ?? undefined, url: page.finalUrl };
  }
}

export function generateJsonLd(page: HtmlPage, kind: JsonLdKind): string {
  return `<script type="application/ld+json">\n${JSON.stringify(buildJsonLd(page, kind), null, 2)}\n</script>`;
}

/** Suggest the most appropriate schema type for a page based on its content. */
export function suggestSchemaKind(page: HtmlPage, isHome: boolean): JsonLdKind {
  if (isHome) return "Organization+WebSite";
  const d = page.data;
  const path = new URL(page.finalUrl).pathname.toLowerCase();
  if (/\/(product|products|shop|item)\//.test(path) || /add to cart|in stock/i.test(d.text)) return "Product";
  if (d.questionHeadings >= 3 || /faq/i.test(path)) return "FAQPage";
  if (/\/(blog|news|articles?|posts?|insights)\//.test(path) || d.og["og:type"] === "article" || d.publishedTime) return "Article";
  if (path.split("/").filter(Boolean).length >= 2) return "BreadcrumbList";
  return "WebPage";
}

function titleCase(slug: string) {
  return decodeURIComponent(slug)
    .replace(/[-_]+/g, " ")
    .replace(/\.\w+$/, "")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}
