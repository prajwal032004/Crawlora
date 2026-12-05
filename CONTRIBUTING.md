# Contributing to SiteLens

Thanks for helping! SiteLens values **accuracy over feature count**: a rule that is right 99% of the time beats ten noisy ones.

## Setup

```bash
npm install
npm test            # unit + integration tests (crawls a local fixture site)
npm run dev         # web app on http://localhost:3000
npm run build:cli && node packages/cli/dist/index.js audit example.com
```

Requires Node 20.9+. For browser features (`--render`, `--axe`, `--lighthouse`, PDF): `npx playwright install chromium`.

## Repository layout

| Path | What |
|---|---|
| `packages/core` | Isomorphic audit engine: crawler, extractor, rules, scoring, fixes, reports. No DOM or Node APIs except `src/node/*`. |
| `packages/cli` | `sitelens` CLI, companion server (`serve`), MCP server (`mcp`), Playwright/Lighthouse/axe integrations. |
| `apps/web` | Next.js web app. Client-side orchestration, IndexedDB storage, local AI. One server route: the SSRF-guarded fetch proxy. |

## Writing a rule

Rules live in `packages/core/src/rules/<category>.ts`. Every rule must provide:

- `description` — why it matters (plain language)
- `fix` — what to do
- `verify` — how the user can confirm the fix
- `docs` — an authoritative reference when one exists
- evidence on every hit (what exactly was observed)

Then add a fixture to `packages/core/test/fixture-site.ts` and assert it in `crawl-audit.test.ts`, including a negative case that must *not* fire.

**Never** emit fabricated numbers (search volume, rankings, backlinks, speed). Measured data must come from a real tool and be labelled with its `source`.

## Commit & PR

Small focused PRs, conventional commit messages welcome. The PR template has a short checklist.
