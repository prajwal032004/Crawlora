<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.png">
    <source media="(prefers-color-scheme: light)" srcset=".github/assets/banner-light.png">
    <img alt="Crawlora — Enter a URL. Understand everything. Fix everything. Open-source SEO audit & website intelligence with a prioritised action plan." src=".github/assets/banner-dark.png" width="100%">
  </picture>
</p>

<p align="center">
  <a href="LICENSE"><img alt="MIT licence" src="https://img.shields.io/badge/licence-MIT-8b5cf6?style=flat-square"></a>
  <img alt="Zero API keys" src="https://img.shields.io/badge/API%20keys-zero-06b6d4?style=flat-square">
  <img alt="No account" src="https://img.shields.io/badge/account-not%20needed-10b981?style=flat-square">
  <img alt="Node 20.9+" src="https://img.shields.io/badge/node-%E2%89%A520.9-f59e0b?style=flat-square">
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-ec4899?style=flat-square">
</p>

# Crawlora

**Crawlora** is a free, open-source, privacy-first SEO audit tool and website intelligence platform. A deterministic audit engine crawls a site and finds technical SEO, metadata, social, image, content, structured-data, performance, accessibility, security and AI-search issues. It then gives you copy-ready fixes, a prioritised action plan and a detailed profile of the site — with **no API keys, no account, and audits stored only in your browser**.

> The CLI and npm packages are still published under the working name `sitelens` (e.g. `npx sitelens audit`).

- 🔎 **Crawler** — links, XML sitemaps (incl. indexes), redirects & chains, click depth, duplicates, orphan pages; robots.txt (RFC 9309) and Crawl-delay honoured
- 🏷️ **SEO audit** — titles, descriptions, H1–H6, canonicals, robots meta / X-Robots-Tag, indexability, URL structure, soft 404s, JS-rendering dependence
- 🖼️ **Open Graph & images** — live social previews, og:image checks, alt text, broken/heavy images, modern formats, dimensions, lazy-loading
- 🧠 **Keywords & content** — topics from your own text (TF-IDF), placement, cannibalization, readability, near-duplicates, intent
- 🧩 **Structured data** — JSON-LD parsing & validation against rich-result requirements, generation
- ⚡ **Performance** — real Lighthouse (local) or PageSpeed Insights measurements + static render-blocking checks
- ♿ **Accessibility** — axe-core WCAG 2.2 on static HTML (sandboxed) or fully rendered pages
- 🔒 **Security** — HTTPS, HSTS, CSP, mixed content, cookies, SPF/DMARC/CAA/DNSSEC (DNS-over-HTTPS)
- ✨ **AI search readiness** — AI crawler access matrix, llms.txt, semantic structure, answerability
- 🆚 **Competitor comparison**, 🛠️ **automatic fixes**, 📄 **PDF/HTML/CSV/JSON/Markdown/SARIF reports**, 📈 **re-audit diffs** that verify improvements

Every finding includes the **affected URL, severity, explanation, evidence, suggested fix and verification method**. Crawlora never fabricates keyword volumes, backlinks, rankings or speed scores — measurements come from real tools and are labelled with their source.

---

<p align="center">
  <a href="https://crawlora-website.vercel.app/tour"><img alt="Watch the video: a free SEO audit of a real website in three minutes" src="apps/web/public/tour/seo-audit-video-thumbnail.jpg" width="640"></a><br>
  <a href="https://crawlora-website.vercel.app/tour"><b>▶ Watch the 3-minute tour</b></a>
</p>

## Quick start

```bash
git clone https://github.com/prajwal032004/Crawlora.git && cd Crawlora
npm install
npm run dev            # → http://localhost:3000
```

Requires **Node.js 20.9+**.

### CLI

```bash
npm run build:cli
node packages/cli/dist/index.js audit example.com --format html,json,csv
# once published: npx sitelens audit example.com
```

Optional browser tooling (rendering, axe-core, Lighthouse, PDF):

```bash
npx playwright install chromium
sitelens audit example.com --render --axe --lighthouse --format pdf
```

| Command | What it does |
|---|---|
| `sitelens audit <url>` | Crawl + audit. `--max-pages`, `--max-depth`, `--prefix /blog/`, `--format json,csv,md,html,sarif,pdf` |
| `sitelens serve` | Local companion for the web app (full fetch, rendering, Lighthouse, axe). `--allow-private` to audit localhost |
| `sitelens mcp` | Model Context Protocol server on stdio |
| `sitelens init` | Create `sitelens.config.mjs` with plugin + CI-gate examples |

**CI gates:** `--fail-on high`, `--min-score 80`, `--baseline prev.json --max-regressions 0`. Exit code is `1` when a gate fails, `2` on errors.

---

## Architecture

```
packages/core   Isomorphic TypeScript engine (browser + Node): crawler, extractor (cheerio/slim), 120+ rules,
                scoring, keyword analysis, fix generators, reports, audit diffing. Node-only SSRF fetcher in core/node.
packages/cli    CLI, companion HTTP server, MCP server; optional Playwright, Lighthouse, @axe-core/playwright.
apps/web        Next.js (App Router) + Tailwind v4 + Radix/shadcn-style UI, Zustand, TanStack Table, Recharts,
                Dexie (IndexedDB). One server route: the SSRF-guarded fetch proxy.
```

### Crawl engines (choose in Settings)

| Engine | Reach | Headers | JS rendering | Lighthouse / axe (rendered) |
|---|---|---|---|---|
| **Browser only** | CORS-enabled sites only | CORS-safelisted only | – | axe static only |
| **Hosted proxy** (default) | Any public site | Full | – | PageSpeed Insights, axe static |
| **Local companion** (`sitelens serve`) | Any site incl. localhost (`--allow-private`) | Full | ✓ Chromium | ✓ Lighthouse, ✓ axe |

Browsers cannot read most cross-origin sites, so browser-only mode is honest about its limits and tells you when to switch.

### Deterministic scores

For each rule: `penalty = weight(severity) × (0.4 + 0.6 × share of pages affected)` with weights critical 25 / high 12 / medium 5 / low 2. Category score = `100 − Σ penalties`. Performance blends a measured Lighthouse/PSI score (70%) with static checks (30%) when available. Overall = weighted mean. Same crawl ⇒ same score.

### Website insights

The **Insights** tab profiles the audited site from crawl data only: hosting/CDN and tech stack (from headers and markup), content and link structure, search-appearance coverage, security headers, schema.org types and topics — plus an **action plan** ordered by score impact, using the same formula as the scores.

---

## Plugins: custom rules

```js
// sitelens.config.mjs
export default {
  failOn: "critical",
  plugins: [{
    name: "my-rules",
    rules: [{
      id: "custom/title-brand", scope: "page", category: "metadata", severity: "low",
      title: "Title missing brand", description: "…", fix: "…", verify: "…",
      check: ({ page }) => page.data.title?.endsWith("| Acme") ? null : { evidence: [{ label: "Title", value: page.data.title ?? "" }] },
    }],
  }],
};
```

See [`examples/plugins/house-style.mjs`](examples/plugins/house-style.mjs). Rules receive fully extracted page data and the whole crawl.

## MCP

```json
{ "mcpServers": { "sitelens": { "command": "npx", "args": ["-y", "sitelens", "mcp"] } } }
```

Tools: `audit_site`, `get_findings`, `audit_page`, `generate_fixes`.

## GitHub Action — SEO regression checks

```yaml
- uses: prajwal032004/Crawlora@main
  with:
    url: https://preview.example.com
    baseline: baseline/sitelens-example.com.json
    max-regressions: 0
    fail-on: critical
    format: md,sarif
```

Full example: [`.github/workflows/seo-regression.example.yml`](.github/workflows/seo-regression.example.yml).

## Docker

```bash
docker compose up --build
# web → http://localhost:3000   companion → http://localhost:4317 (bound to localhost)
```

## Deploying to Vercel

Import the repo, set the root directory to `apps/web`. Pages are static; `/api/fetch` runs as a Node function.

**No `.env` file is needed.** Branding and the public URL live in one file, [`apps/web/src/site.config.ts`](apps/web/src/site.config.ts). On Vercel the production URL is detected automatically (`VERCEL_PROJECT_PRODUCTION_URL`); once you have a custom domain, set `productionUrl` there. The site ships its own `robots.txt`, `sitemap.xml`, `manifest.webmanifest`, `llms.txt`, JSON-LD (WebSite, Organization, SoftwareApplication, FAQPage) and a 1200×630 Open Graph image.

### Brand assets

`public/og.jpg` and the PNG icons are rendered from HTML with the real brand fonts:

```bash
node apps/web/scripts/generate-brand-assets.mjs   # re-run after changing the name in site.config.ts
node apps/web/scripts/generate-readme-banner.mjs  # README banner (dark/light) + GitHub social preview
```

## Typography

| Role | Font | Used for |
|---|---|---|
| UI & body | Geist Sans | All interface text, tables, paragraphs |
| Code | Geist Mono | URLs, code, evidence |
| Brand / handwritten | **MyCustomFont** | “SiteLens” wordmark, short handwritten annotations |
| Display | Chewy | Hero and section headings |
| Decorative (rare) | Rubik Doodle Shadow | One hero word, the 404 numeral |

The two supplied MyCustomFont files are complementary: the **WOFF maps A–Z** and the **TTF maps a–z + space**. Both are registered under one family with exact `unicode-range`s, so together they form a full mixed-case handwritten face. Digits and punctuation fall back to Chewy. All roles are centralised as CSS variables in `apps/web/src/app/globals.css`.

> ⚠️ MyCustomFont's embedded licence is *personal use only* — see [NOTICE.md](NOTICE.md).

## Security

SSRF protection validates every connection at DNS-resolution time (blocking private, loopback, link-local and cloud-metadata ranges, and preventing DNS rebinding), re-validates each redirect, caps size and time, and rate-limits the proxy. See [SECURITY.md](SECURITY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). `npm test` runs unit tests plus an integration test that crawls a local fixture site end-to-end.

## License

MIT — see [LICENSE](LICENSE). Third-party assets: [NOTICE.md](NOTICE.md).
