import type { Metadata } from "next";
import { pageMeta } from "@/lib/seo";
import Link from "next/link";
import {
  Accessibility, ArrowUpRight, Braces, Lightbulb, FileCode2, Gauge, GitCompare, Image as ImageIcon, KeyRound, Languages, Network, ScanSearch, Server, Share2, ShieldCheck, Sparkles, Star, GitFork, Terminal, Type, Wand2,
} from "lucide-react";
import { UrlForm } from "@/components/url-form";
import { MarkedPage } from "@/components/home/marked-page";
import { Tour } from "@/components/home/tour";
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
        "@type": "VideoObject",
        "@id": `${site.url}/#tour`,
        name: `${site.name} tour: auditing a real website`,
        description: `A three-minute narrated tour of every ${site.name} tab and tool, using a real website audit.`,
        thumbnailUrl: `${site.url}/tour/poster.jpg`,
        contentUrl: `${site.url}/tour/crawlora-seo-audit-tour.mp4`,
        uploadDate: "2026-12-12T00:00:00+05:30",
        duration: "PT3M3S",
        publisher: { "@id": `${site.url}/#organization` },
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

export const metadata: Metadata = pageMeta({ path: "/", title: `${site.name} — ${site.tagline}`, description: site.description, absoluteTitle: true });

const STATS = [
  { v: "120+", l: "rules, every audit" },
  { v: "12", l: "lenses on one crawl" },
  { v: "0", l: "API keys or accounts" },
  { v: "100%", l: "stored in your browser" },
];

const STEPS = [
  { hand: "first", t: "Crawl", d: "Follows links and sitemaps like a search engine, politely: robots.txt, crawl-delay and rate limits are honoured." },
  { hand: "then", t: "Diagnose", d: "120+ deterministic rules compute findings and scores. Same input, same result — no guesswork in the numbers." },
  { hand: "finally", t: "Fix & verify", d: "Copy-ready fixes, an action plan ranked by score impact, and re-audit diffs that prove what improved." },
];

export default function Home() {
  return (
    <div className="relative overflow-hidden">
      <JsonLd />
      <div className="grid-bg pointer-events-none absolute inset-x-0 top-0 h-[560px] sm:h-[680px]" aria-hidden />
      <div className="pointer-events-none absolute left-1/2 top-[-180px] h-[420px] w-[720px] max-w-[140vw] -translate-x-1/2 rounded-full bg-accent/15 blur-3xl" aria-hidden />

      {/* ── Hero ─────────────────────────────────────────────── */}
      <section className="relative mx-auto max-w-[1100px] px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-20">
        <div className="mx-auto max-w-4xl text-center">
          <p className="scribble inline-block rotate-[-2deg] text-xl sm:text-2xl">
            hey, drop a link and I&apos;ll read every page
          </p>
          <h1 className="display mt-4 text-[40px] leading-[1.04] text-fg min-[400px]:text-[46px] sm:text-[60px] lg:text-[70px]">
            Enter a URL.
            <br />
            Understand{" "}
            <span className="relative inline-block">
              <span className="doodle text-accent">everything</span>
              <svg viewBox="0 0 300 20" className="draw draw-load absolute -bottom-2 left-0 h-3 w-full sm:-bottom-3 sm:h-4" fill="none" preserveAspectRatio="none" aria-hidden>
                <path d="M4 13 C 60 4, 120 18, 170 9 S 260 6, 296 11" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" pathLength="1" />
              </svg>
            </span>
            .
            <br />
            Fix everything.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-[16px] leading-relaxed text-muted sm:text-[17px]">
            {site.name} is a free, open-source SEO audit tool and website checker. It finds every technical, SEO, accessibility and AI-search issue — then hands you copy-ready fixes and a prioritised action plan. No API keys. No account. Your data stays in your browser.
          </p>
        </div>

        <div className="relative mx-auto mt-9 max-w-2xl sm:mt-10">
          <UrlForm autoFocus examples={["htmx.org", "web.dev", "nextjs.org"]} />
          <span className="scribble pointer-events-none absolute -right-40 top-0 hidden rotate-[-6deg] text-xl lg:block" aria-hidden>
            paste any site
            <svg viewBox="0 0 80 30" className="draw draw-load mt-1 h-7 w-20 text-accent" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M78 5 C55 2, 25 10, 6 24 M6 24 l10 -1 M6 24 l3 -9" pathLength="1" />
            </svg>
          </span>
          <span className="scribble pointer-events-none absolute -left-48 top-3 hidden rotate-[5deg] text-lg xl:block" aria-hidden>
            no sign up, promise
          </span>
        </div>

        <div className="mx-auto mt-8 flex max-w-2xl flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] text-muted">
          <span className="inline-flex items-center gap-1.5"><KeyRound className="h-3.5 w-3.5" /> Zero API keys</span>
          <span className="inline-flex items-center gap-1.5"><Lightbulb className="h-3.5 w-3.5" /> Prioritised action plan</span>
          <span className="inline-flex items-center gap-1.5"><Server className="h-3.5 w-3.5" /> Optional self-hosted companion</span>
          <span className="inline-flex items-center gap-1.5"><FileCode2 className="h-3.5 w-3.5" /> MIT licensed</span>
        </div>
      </section>

      {/* ── Stats ────────────────────────────────────────────── */}
      <section className="relative mx-auto max-w-[1100px] px-4 sm:px-6" aria-label="At a glance">
        <ul className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line sm:grid-cols-4">
          {STATS.map((x) => (
            <li key={x.l} className="bg-elev px-4 py-5 text-center sm:py-6">
              <div className="display text-4xl text-fg sm:text-5xl">{x.v}</div>
              <div className="scribble mt-1 text-lg sm:text-xl">{x.l}</div>
            </li>
          ))}
        </ul>
      </section>

      {/* ── Video tour ───────────────────────────────────────── */}
      <section className="relative mx-auto max-w-[1100px] px-4 pt-20 sm:px-6 sm:pt-24" aria-labelledby="tour-heading">
        <div className="mb-8 max-w-2xl">
          <p className="scribble text-xl text-accent sm:text-2xl">grab a coffee, it&apos;s three minutes</p>
          <h2 id="tour-heading" className="display mt-1 text-[34px] leading-tight text-fg sm:text-5xl">Watch it audit a real site.</h2>
          <p className="mt-3 text-muted">Every tab and tool, shown on a real portfolio with its real results. Pick a chapter to jump straight to it.</p>
        </div>
        <Tour />
      </section>

      {/* ── Red-pen showcase ─────────────────────────────────── */}
      <section className="relative mx-auto max-w-[1100px] px-4 pb-24 pt-20 sm:px-6 sm:pt-24">
        <div className="mb-10 max-w-2xl">
          <p className="scribble text-xl text-accent sm:text-2xl">like a teacher with a red pen</p>
          <h2 className="display mt-1 text-[34px] leading-tight text-fg sm:text-5xl">Your site, marked up by hand.</h2>
          <p className="mt-3 text-muted">
            Every problem is pinned to the exact page and element, with the evidence, why it matters, a concrete fix and a way to verify it. Here&apos;s the kind of thing it catches.
          </p>
        </div>
        <MarkedPage />
      </section>

      {/* ── Modules ──────────────────────────────────────────── */}
      <section className="relative mx-auto max-w-[1100px] px-4 pb-24 sm:px-6">
        <div className="mb-8 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="display text-[34px] leading-tight text-fg sm:text-4xl">One crawl. Twelve lenses.</h2>
            <p className="mt-2 max-w-xl text-muted">Every finding includes the affected URL, severity, evidence, an explanation, a concrete fix and a way to verify it.</p>
          </div>
          <span className="scribble rotate-[-3deg] self-start text-xl text-accent sm:self-auto sm:text-2xl">all included, always free</span>
        </div>
        <div className="grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {MODULES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="group bg-elev p-5 transition hover:bg-sunken">
              <Icon className="h-5 w-5 text-accent transition group-hover:scale-110" aria-hidden />
              <h3 className="mt-3 text-[15px] font-semibold text-fg">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── Steps ────────────────────────────────────────────── */}
      <section className="border-y border-line bg-sunken/60">
        <ol className="mx-auto grid max-w-[1100px] gap-10 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-3 lg:gap-14">
          {STEPS.map((s, i) => (
            <li key={s.t} className="relative">
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-sm text-accent">0{i + 1}</span>
                <span className="scribble text-2xl">{s.hand}</span>
              </div>
              <h3 className="display mt-1 text-3xl text-fg">{s.t}</h3>
              <p className="mt-2 text-muted">{s.d}</p>
              {i < STEPS.length - 1 && (
                <svg viewBox="0 0 60 24" className="absolute -right-12 top-4 hidden h-6 w-14 text-subtle lg:block" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
                  <path d="M2 14 C 18 4, 36 22, 54 10 M54 10 l-8 0 M54 10 l-3 7" />
                </svg>
              )}
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto grid max-w-[1100px] gap-10 px-4 py-24 sm:px-6 lg:grid-cols-2">
        <div>
          <h2 className="display text-[34px] leading-tight text-fg sm:text-4xl">Honest by design</h2>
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
        <h2 id="faq-heading" className="display text-[34px] leading-tight text-fg sm:text-4xl">Questions, answered</h2>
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

      <section className="mx-auto max-w-[1100px] px-4 pb-24 sm:px-6" aria-labelledby="star-heading">
        <div className="card relative overflow-hidden p-8 text-center sm:p-12">
          <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-accent/10 blur-3xl" />
          <p className="scribble rotate-[-2deg] text-xl text-accent sm:text-2xl">psst, it&apos;s free because of people like you</p>
          <h2 id="star-heading" className="display mx-auto mt-3 max-w-2xl text-[32px] leading-tight text-fg sm:text-[44px]">
            Like {site.name}? Give it a <span className="doodle text-accent">star</span> on GitHub
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-muted">
            A star helps other people find it. Fork it to run your own copy, add audit rules or send a pull request — every contribution is welcome.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href={site.repo} target="_blank" rel="noreferrer" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-fg px-5 text-sm font-semibold text-bg transition hover:opacity-90 sm:w-auto">
              <Star className="h-4 w-4" /> Star on GitHub
            </a>
            <a href={`${site.repo}/fork`} target="_blank" rel="noreferrer" className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-line-strong px-5 text-sm font-semibold text-fg transition hover:bg-sunken sm:w-auto">
              <GitFork className="h-4 w-4" /> Fork the repo
            </a>
          </div>
        </div>
      </section>

      {/* ── More from the author ─────────────────────────────── */}
      <section className="mx-auto max-w-[1100px] px-4 pb-24 sm:px-6" aria-labelledby="more-heading">
        <p className="scribble text-xl text-accent sm:text-2xl">from the same desk</p>
        <h2 id="more-heading" className="display mt-1 text-[34px] leading-tight text-fg sm:text-4xl">More things I&apos;ve made</h2>
        <ul className="mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
          {site.moreSites.map((s) => (
            <li key={s.url} className="bg-elev">
              {/* No "noreferrer": these are our own sites, so their analytics should see the visit. */}
              <a href={s.url} target="_blank" rel="noopener" className="group flex h-full items-start gap-4 p-5 transition hover:bg-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent">
                {/* eslint-disable-next-line @next/next/no-img-element -- tiny local SVG, nothing to optimise */}
                <img src={s.icon} alt="" width={44} height={44} loading="lazy" decoding="async" className="h-11 w-11 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-[15px] font-semibold text-fg">{s.name}</span>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-subtle transition group-hover:text-accent" aria-hidden />
                  </span>
                  <span className="mt-1 block text-sm leading-relaxed text-muted">{s.text}</span>
                </span>
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto grid max-w-[1100px] gap-8 px-4 py-10 text-[13px] text-muted sm:px-6 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <span className="font-brandmark text-3xl text-fg">{site.name}</span>
            <p className="scribble mt-1 text-xl">built in the open, checked by hand</p>
            <p className="mt-3 max-w-md">Open source · MIT · Privacy-first. Audits are stored only in your browser (IndexedDB).</p>
            <p className="mt-4 flex items-baseline gap-2 text-[15px] text-fg">
              Made by <a href={site.authorUrl} target="_blank" rel="noreferrer author" className="font-brandmark text-[30px] text-accent transition hover:opacity-80">Prajwal</a>
              <a href={site.repo} target="_blank" rel="noreferrer" className="ml-2 inline-flex items-center gap-1 text-[13px] text-muted hover:text-fg"><Star className="h-3.5 w-3.5" /> star it</a>
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2">
            <Link href="/compare" className="hover:text-fg">Compare</Link>
            <Link href="/history" className="hover:text-fg">History</Link>
            <Link href="/settings" className="hover:text-fg">Settings</Link>
            <a href={site.repo} target="_blank" rel="noreferrer" className="hover:text-fg">GitHub</a>
            <a href="/llms.txt" className="hover:text-fg">llms.txt</a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
