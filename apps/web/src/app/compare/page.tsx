import type { Metadata } from "next";
import { CompareView } from "@/components/compare-view";
import { site } from "@/site.config";

const TITLE = "Compare competitor websites — free SEO comparison";
const DESCRIPTION = "Compare SEO scores, metadata, structured data, performance and topic gaps of up to five websites side by side. Free, open source, no sign-up.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/compare" },
  openGraph: { type: "website", url: "/compare", title: TITLE, description: DESCRIPTION, images: [{ url: "/og.jpg", width: 1200, height: 630 }] },
};

const STEPS = [
  { t: "Add up to five sites", d: "Enter your own website and up to four competitors. Each one is crawled with the same rules, limits and politeness settings." },
  { t: "Same engine, same scores", d: "Every site gets deterministic category scores for metadata, social, images, content, structured data, performance, accessibility, security and AI-search readiness." },
  { t: "Find the gaps", d: "See which schema.org types competitors use that you don't, which topics they cover in their own content, and where their pages are faster, lighter or better linked." },
];

const COMPARED = [
  "Overall and per-category SEO scores",
  "Title, meta description and heading coverage",
  "Open Graph and social card completeness",
  "JSON-LD structured data types and rich-result eligibility",
  "Topics and keywords extracted from each site's own text",
  "Broken links, redirects and crawl depth",
  "Security headers and HTTPS setup",
  "AI crawler access and llms.txt",
];

function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    "@id": `${site.url}/compare#webpage`,
    url: `${site.url}/compare`,
    name: TITLE,
    description: DESCRIPTION,
    isPartOf: { "@id": `${site.url}/#website` },
    breadcrumb: {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: site.name, item: `${site.url}/` },
        { "@type": "ListItem", position: 2, name: "Compare competitors", item: `${site.url}/compare` },
      ],
    },
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

export default function Page() {
  return (
    <>
      <JsonLd />
      <CompareView />
      {/* Server-rendered explainer: readable without JavaScript, by people and crawlers alike. */}
      <section className="mx-auto max-w-[1100px] px-4 pb-24 sm:px-6" aria-labelledby="how-compare">
        <h2 id="how-compare" className="display text-3xl text-fg">
          How the competitor comparison works
        </h2>
        <p className="mt-3 max-w-3xl text-muted">
          {site.name} compares websites using only what it can actually crawl and measure. It never estimates search volume, backlinks or rankings — every difference you see comes from real pages, real markup and real response data.
        </p>
        <ol className="mt-8 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <li key={s.t} className="card p-5">
              <div className="font-mono text-sm text-accent">0{i + 1}</div>
              <h3 className="mt-2 text-[15px] font-semibold text-fg">{s.t}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
        <h3 className="mt-10 text-lg font-semibold text-fg">What gets compared</h3>
        <ul className="mt-3 grid gap-2 text-sm text-muted sm:grid-cols-2">
          {COMPARED.map((c) => (
            <li key={c} className="flex gap-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
              {c}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
