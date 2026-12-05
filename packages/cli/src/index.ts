import { Command, Option } from "commander";
import { executeAudit } from "./audit-command.js";
import { loadConfig } from "./config.js";
import { startCompanion } from "./serve.js";
import { c, log } from "./ui.js";

const program = new Command();
program.name("sitelens").description("Open-source website intelligence: crawl, audit, fix, verify.").version("0.1.0");

program
  .command("audit")
  .description("Crawl a site and run the full audit")
  .argument("<url>", "website URL (e.g. example.com)")
  .option("-p, --max-pages <n>", "maximum pages to crawl", (v) => parseInt(v, 10))
  .option("-d, --max-depth <n>", "maximum click depth", (v) => parseInt(v, 10))
  .option("-c, --concurrency <n>", "parallel requests (1-10)", (v) => parseInt(v, 10))
  .option("--delay <ms>", "minimum delay between requests", (v) => parseInt(v, 10))
  .option("--prefix <path>", "only crawl URLs under this path (e.g. /blog/)")
  .option("-f, --format <list>", "outputs: json,csv,md,html,sarif,pdf,console", "console")
  .option("-o, --out <dir>", "output directory", ".")
  .option("--render", "render pages with headless Chromium (Playwright) before auditing")
  .option("--lighthouse", "run Lighthouse on the top page(s)")
  .option("--lighthouse-pages <n>", "number of pages for Lighthouse", (v) => parseInt(v, 10), 1)
  .option("--axe", "run axe-core accessibility scans on rendered pages")
  .option("--axe-pages <n>", "number of pages for axe-core", (v) => parseInt(v, 10), 5)
  .option("--no-dns", "skip DNS-over-HTTPS checks (SPF, DMARC, CAA, DNSSEC)")
  .option("--no-external", "skip checking outbound links")
  .option("--allow-private", "allow auditing localhost / private network targets")
  .option("--ignore-robots", "ignore robots.txt (only for sites you own)")
  .option("--baseline <file>", "compare against a previous JSON report")
  .addOption(new Option("--fail-on <severity>", "exit 1 if findings at/above severity exist").choices(["critical", "high", "medium", "low"]))
  .option("--min-score <n>", "exit 1 if overall score is below n", (v) => parseInt(v, 10))
  .option("--max-regressions <n>", "with --baseline: exit 1 if more than n new medium+ findings", (v) => parseInt(v, 10))
  .option("--config <file>", "path to sitelens.config.(mjs|js|json)")
  .option("-q, --quiet", "no console output")
  .action(async (url: string, opts) => {
    try {
      const { config, path } = await loadConfig(opts.config);
      if (path && !opts.quiet) log(c.dim(`Using config ${path}`));
      const r = await executeAudit(url, opts, config);
      if (opts.format.split(",").includes("json") && opts.out === "-") process.stdout.write(JSON.stringify(r.audit));
      process.exitCode = r.failed ? 1 : 0;
    } catch (e) {
      log(c.red(`Error: ${(e as Error).message}`));
      process.exitCode = 2;
    }
  });

program
  .command("serve")
  .description("Run the local companion server for the web app (full crawling, rendering, Lighthouse, axe)")
  .option("--port <n>", "port", (v) => parseInt(v, 10), 4317)
  .option("--host <host>", "bind address", "127.0.0.1")
  .option("--origin <origins...>", "allowed web app origins", ["http://localhost:3000", "http://127.0.0.1:3000", "https://sitelens.vercel.app"])
  .option("--allow-private", "allow auditing localhost / private network targets")
  .action((opts) => {
    startCompanion({ port: opts.port, host: opts.host, origins: opts.origin, allowPrivate: !!opts.allowPrivate });
  });

program
  .command("mcp")
  .description("Start a Model Context Protocol server on stdio (for Claude, Cursor and other MCP clients)")
  .option("--allow-private", "allow auditing localhost / private network targets")
  .action(async (opts) => {
    const { startMcpServer } = await import("./mcp.js");
    await startMcpServer({ allowPrivate: !!opts.allowPrivate });
  });

program
  .command("init")
  .description("Create a sitelens.config.mjs with examples (custom rule plugin, CI gates)")
  .action(async () => {
    const { writeFileSync, existsSync } = await import("node:fs");
    if (existsSync("sitelens.config.mjs")) {
      log(c.yellow("sitelens.config.mjs already exists"));
      return;
    }
    writeFileSync("sitelens.config.mjs", CONFIG_TEMPLATE);
    log(c.green("Created sitelens.config.mjs"));
  });

const CONFIG_TEMPLATE = `// SiteLens configuration — https://github.com/prajwal032004/Crawlora
/** @type {import('sitelens').SiteLensConfig} */
export default {
  maxPages: 100,
  maxDepth: 6,
  // CI gates (also available as CLI flags)
  failOn: "critical",
  minScore: 70,
  disabledRules: [
    // "images/filename",
  ],
  plugins: [
    {
      name: "my-team-rules",
      rules: [
        {
          id: "custom/title-brand",
          scope: "page",
          category: "metadata",
          severity: "low",
          title: "Title does not include the brand",
          description: "Our style guide requires the brand name at the end of every title.",
          fix: "Append ' | Acme' to the title.",
          verify: "Title ends with ' | Acme'.",
          check: ({ page }) =>
            page.data.title && !page.data.title.endsWith("| Acme")
              ? { evidence: [{ label: "Title", value: page.data.title }] }
              : null,
        },
      ],
    },
  ],
};
`;

program.parseAsync(process.argv);
