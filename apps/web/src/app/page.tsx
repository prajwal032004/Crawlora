import type { Metadata } from "next";
import Link from "next/link";
import {
  Accessibility, Braces, Lightbulb, FileCode2, Gauge, GitCompare, Image as ImageIcon, KeyRound, Languages, Network, ScanSearch, Server, Share2, ShieldCheck, Sparkles, Terminal, Type, Wand2,
} from "lucide-react";
import { UrlForm } from "@/components/url-form";
import { site } from "@/site.config";

const FAQ = [
  {
    q: `Is ${site.name} really free?`,
    a: `Yes. ${site.name} is open source under the MIT licence. There are no API keys, no account and no usage limits beyond polite crawling rate limits.`,
  },
  {
    q: "What does the SEO audit check?",
    a: "Crawlability, indexability, titles and meta descriptions, headings, canonicals, redirects, broken links, Open Graph and Twitter cards, image alt text and weight, content quality, keyword placement and cannibalization, JSON-LD structured data, Core Web Vitals, WCAG accessibility, security headers, DNS email security and AI-search readiness.",
  },
  {
    q: "Does it show keyword search volume or backlinks?",
    a: `No — and that is deliberate. ${site.name} never invents keyword volumes, backlink counts or rankings. Topics come from your own page text, and performance numbers come from Lighthouse or PageSpeed Insights, labelled with their source.`,
  },
  {
    q: "Is my data private?",
    a: "Audits are stored only in your browser (IndexedDB). There is no account and no tracking. Pages are fetched through an SSRF-protected proxy — or your own local companion — and nothing is sent to an AI provider.",
  },
  {
    q: "Can I check AI search (GEO / AEO) readiness?",
    a: "Yes. It reports which AI crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended and others) your robots.txt allows, checks llms.txt, semantic structure, structured data and how answerable your content is.",
  },
  {
    q: "Can I use it in CI or from the terminal?",
    a: "Yes. A CLI exports PDF, HTML, CSV, JSON, Markdown and SARIF reports, a GitHub Action fails pull requests on SEO regressions, and an MCP server exposes audits to AI agents.",
  },
];

function JsonLd() {
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        "@id": `${site.url}/#website`,
        url: `${site.url}/`,
        name: site.name,
        description: site.shortDescription,
        inLanguage: "en",
        publisher: { "@id": `${site.url}/#organization` },
      },
      {
        "@type": "Organization",
        "@id": `${site.url}/#organization`,
        name: site.name,
        url: `${site.url}/`,
        logo: { "@type": "ImageObject", url: `${site.url}/icon-512.png`, width: 512, height: 512 },
        ...(site.repo ? { sameAs: [site.repo] } : {}),
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${site.url}/#app`,
        name: site.name,
        url: `${site.url}/`,
        description: site.longDescription,
        applicationCategory: "DeveloperApplication",
        applicationSubCategory: "SEO audit tool",
        operatingSystem: "Any (web browser)",
        browserRequirements: "Requires JavaScript.",
        image: `${site.url}/og.jpg`,
        isAccessibleForFree: true,
        license: "https://opensource.org/licenses/MIT",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock" },
        featureList: MODULES.map((m) => m.title),
        publisher: { "@id": `${site.url}/#organization` },
        ...(site.repo ? { codeRepository: site.repo } : {}),
      },
      {
        "@type": "FAQPage",
        "@id": `${site.url}/#faq`,
        mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }} />;
}

const MODULES = [
  { icon: Network, title: "Crawler", text: "Internal links, sitemaps, redirects, depth, duplicates and orphan pages — robots.txt respected." },
  { icon: Type, title: "Metadata & headings", text: "Titles, descriptions, H1–H6, canonicals, robots directives and URL structure." },
  { icon: Share2, title: "Open Graph", text: "Live social card previews, image checks and Twitter/X card validation." },
  { icon: ImageIcon, title: "Image SEO", text: "Alt text, broken & heavy images, modern formats, dimensions, lazy loading." },
  { icon: ScanSearch, title: "Keywords & content", text: "Topics from your own text, placement, cannibalization, readability, duplicates." },
  { icon: Braces, title: "Structured data", text: "JSON-LD detection, validation against rich-result requirements, generation." },
  { icon: Gauge, title: "Performance", text: "Real Lighthouse / PageSpeed measurements plus static render-blocking checks." },
  { icon: Accessibility, title: "Accessibility", text: "axe-core WCAG 2.2 scans on static or fully rendered pages." },
  { icon: ShieldCheck, title: "Security", text: "HTTPS, HSTS, CSP, mixed content, cookies, SPF/DMARC/CAA/DNSSEC." },
  { icon: Sparkles, title: "AI search readiness", text: "AI crawler access, llms.txt, semantic structure and answerability." },
  { icon: GitCompare, title: "Competitors", text: "Side-by-side scores, schema and topic gaps across multiple sites." },
  { icon: Wand2, title: "Automatic fixes", text: "Metadata, JSON-LD, robots.txt, sitemap.xml, llms.txt and Next.js code." },
];

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: site.name,
    title: `${site.name} — ${site.tagline}`,
    description: site.shortDescription,
    images: [{ url: "/og.jpg", width: 1200, height: 630, alt: `${site.name} — ${site.headline}`, type: "image/jpeg" }],
  },
};

export default function Home() {
  return (
    <div className="relative overflow-hidden">
      <JsonLd />
      <div className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-[640px]" aria-hidden />
      <section className="relative mx-auto max-w-[1100px] px-4 pb-20 pt-16 sm:px-6 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <p className="scribble text-xl sm:text-2xl">for developers, agencies and website owners</p>
          <h1 className="display mt-4 text-[44px] leading-[1.02] text-fg sm:text-[68px]">
            Enter a URL.
            <br />
            Understand <span className="doodle text-accent">everything</span>.
            <br />
            Fix everything.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[17px] leading-relaxed text-muted">
            {site.name} is a free, open-source SEO audit tool and website checker. A deterministic audit engine finds every technical, SEO, accessibility and AI-search issue — then gives you copy-ready fixes and a prioritised action plan. No API keys. No account. Your data stays in your browser.
          </p>
        </div>
        <div className="relative mx-auto mt-10 max-w-2xl">
          <UrlForm autoFocus />
          <span className="scribble pointer-events-none absolute -right-36 top-2 hidden rotate-[-6deg] text-lg lg:block" aria-hidden>
            paste any site
            <svg viewBox="0 0 80 30" className="mt-1 h-6 w-16 text-subtle" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M78 5 C55 2, 25 10, 6 24" />
              <path d="M6 24 l9 -1 M6 24 l3 -8" />
            </svg>
          </span>
        </div>
        <div className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> Zero API keys</span>
          <span className="inline-flex items-center gap-1.5"><Lightbulb className="h-3.5 w-3.5" /> Prioritised action plan</span>
          <span className="inline-flex items-center gap-1.5"><Server className="h-3.5 w-3.5" /> Optional self-hosted companion</span>
          <span className="inline-flex items-center gap-1.5"><FileCode2 className="h-3.5 w-3.5" /> MIT licensed</span>
        </div>
      </section>

      <section className="relative mx-auto max-w-[1100px] px-4 pb-24 sm:px-6">
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            <h2 className="display text-4xl text-fg">One crawl. Twelve lenses.</h2>
            <p className="mt-2 max-w-xl text-muted">Every finding includes the affected URL, severity, evidence, an explanation, a concrete fix and a way to verify it.</p>
          </div>
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="bg-elev p-5 transition hover:bg-sunken">
              <Icon className="h-5 w-5 text-accent" aria-hidden />
              <h3 className="mt-3 text-[15px] font-semibold text-fg">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="border-y border-line bg-sunken/60">
        <div className="mx-auto grid max-w-[1100px] gap-10 px-4 py-20 sm:px-6 lg:grid-cols-3">
          {[
            { n: "01", t: "Crawl", d: "Follows links and sitemaps like a search engine, politely: robots.txt, crawl-delay and rate limits are honoured." },
            { n: "02", t: "Diagnose", d: "120+ deterministic rules compute findings and scores. Same input, same result — no AI guesswork in the numbers." },
            { n: "03", t: "Fix & verify", d: "Copy-ready fixes, a prioritised action plan ranked by score impact, and re-audit diffs that prove what improved." },
          ].map((s) => (
            <div key={s.n}>
              <div className="font-mono text-sm text-accent">{s.n}</div>
              <h3 className="display mt-2 text-3xl text-fg">{s.t}</h3>
              <p className="mt-2 text-muted">{s.d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto grid max-w-[1100px] gap-10 px-4 py-24 sm:px-6 lg:grid-cols-2">
        <div>
          <h2 className="display text-4xl text-fg">Honest by design</h2>
          <p className="mt-3 text-muted">
            {site.name} never invents keyword volumes, backlink counts, rankings or speed scores. Measurements come from real tools — Lighthouse, PageSpeed Insights, axe-core, DNS — and are labelled with their source. When something can&apos;t be measured in your current mode, we say so.
          </p>
          <ul className="mt-6 space-y-3 text-sm">
            {[
              ["Browser only", "Works for CORS-enabled sites. Limited, and we tell you exactly how."],
              ["Hosted proxy", "SSRF-guarded serverless fetches. The default."],
              ["Local companion", "npx sitelens serve — rendering, Lighthouse, axe, localhost sites."],
            ].map(([t, d]) => (
              <li key={t} className="flex gap-3">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent" />
                <span>
                  <span className="font-medium text-fg">{t}</span> <span className="text-muted">— {d}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <div className="card overflow-hidden">
          <div className="flex items-center gap-2 border-b border-line px-4 py-2.5 text-[12px] text-muted">
            <Terminal className="h-3.5 w-3.5" /> CLI · CI · MCP
          </div>
          <pre className="scroll-thin overflow-x-auto p-4 font-mono text-[12.5px] leading-relaxed text-fg">
{`# audit from your terminal
npx sitelens audit example.com --format html,json,csv

# fail CI on regressions
npx sitelens audit https://staging.example.com \\
  --baseline main.json --max-regressions 0 --fail-on high

# full-fidelity companion for this web app
npx sitelens serve

# expose audits to AI agents over MCP
npx sitelens mcp`}
          </pre>
        </div>
      </section>

      <section className="mx-auto max-w-[1100px] px-4 pb-24 sm:px-6">
        <div className="card flex flex-col items-start gap-6 p-8 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <Lightbulb className="mt-1 h-6 w-6 text-accent" />
            <div>
              <h2 className="display text-3xl text-fg">Know every website inside out</h2>
              <p className="mt-1 max-w-xl text-muted">The Insights tab profiles any site: hosting and tech stack, content and link structure, search-appearance coverage, security headers, schema types and topics — plus an action plan ordered by how many points each fix is worth.</p>
            </div>
          </div>
          <Link href="/compare" className="inline-flex h-10 shrink-0 items-center rounded-lg border border-line-strong px-4 text-sm font-medium text-fg transition hover:bg-sunken">
            Compare competitors
          </Link>
        </div>
      </section>

      <section className="mx-auto max-w-[1100px] px-4 pb-24 sm:px-6" aria-labelledby="faq-heading">
        <h2 id="faq-heading" className="display text-4xl text-fg">Questions, answered</h2>
        <div className="mt-8 divide-y divide-line rounded-xl border border-line bg-elev">
          {FAQ.map((f) => (
            <details key={f.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-fg">
                <h3>{f.q}</h3>
                <span className="text-subtle transition group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1100px] flex-col gap-3 px-4 py-8 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span className="font-brandmark text-lg text-fg">{site.name}</span>
          <span>Open source · MIT · Privacy-first. Audits are stored only in your browser (IndexedDB).</span>
        </div>
      </footer>
    </div>
  );
}
