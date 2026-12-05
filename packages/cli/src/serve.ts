import http from "node:http";
import { createNodeFetcher } from "@sitelens/core/node";
import { checkDns, failedResult } from "@sitelens/core";
import { renderPage, runAxe, runLighthouse } from "./browser.js";
import { c, log } from "./ui.js";

export interface ServeOptions {
  port: number;
  host: string;
  origins: string[];
  allowPrivate: boolean;
}

/**
 * Local companion server for the SiteLens web app.
 * The web UI (hosted or local) calls these endpoints to get full-fidelity fetching,
 * JavaScript rendering, Lighthouse and axe-core — all executed on the user's own machine.
 *
 * Security: binds to 127.0.0.1, CORS allowlist of origins, SSRF guard on by default.
 */
export function startCompanion(o: ServeOptions) {
  const fetcher = createNodeFetcher({ allowPrivate: o.allowPrivate, name: "companion" });
  let busy = 0;

  const originAllowed = (origin: string | undefined) => {
    if (!origin) return true; // non-browser clients (curl)
    return o.origins.some((allowed) => {
      if (allowed === "*") return true;
      if (allowed.includes("*")) return new RegExp(`^${allowed.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "[^/]+")}$`).test(origin);
      return allowed === origin;
    });
  };

  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (!originAllowed(origin)) {
      res.writeHead(403, { "content-type": "application/json" });
      return res.end(JSON.stringify({ error: `Origin ${origin} not allowed. Start with --origin ${origin}` }));
    }
    if (origin) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("vary", "origin");
      res.setHeader("access-control-allow-methods", "GET, POST, OPTIONS");
      res.setHeader("access-control-allow-headers", "content-type");
      // Chrome Private Network Access preflight
      if (req.headers["access-control-request-private-network"]) res.setHeader("access-control-allow-private-network", "true");
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      return res.end();
    }
    const send = (status: number, body: unknown) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    const path = (req.url ?? "/").split("?")[0];
    if (req.method === "GET" && path === "/health") {
      let playwright = false;
      try {
        await import("playwright");
        playwright = true;
      } catch {
        /* optional */
      }
      return send(200, { ok: true, name: "sitelens-companion", version: "0.1.0", allowPrivate: o.allowPrivate, capabilities: { fetch: true, render: playwright, axe: playwright, lighthouse: playwright, dns: true }, busy });
    }
    if (req.method !== "POST") return send(404, { error: "Not found" });
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readBody(req, 64_000)) as Record<string, unknown>;
    } catch (e) {
      return send(400, { error: (e as Error).message });
    }
    const url = typeof body.url === "string" ? body.url : "";
    if (!url) return send(400, { error: "Missing url" });
    busy++;
    try {
      if (path === "/fetch") {
        const method = body.method === "HEAD" ? "HEAD" : "GET";
        return send(200, await fetcher.fetch(url, { method, accept: typeof body.accept === "string" ? body.accept : undefined }));
      }
      if (path === "/render") {
        const base = await fetcher.fetch(url);
        if (base.status !== 200 || !/html/i.test(base.contentType)) return send(200, base);
        return send(200, await renderPage(url, base, { allowPrivate: o.allowPrivate }));
      }
      if (path === "/lighthouse") return send(200, await runLighthouse(url, body.strategy === "desktop" ? "desktop" : "mobile"));
      if (path === "/axe") return send(200, await runAxe(url, { allowPrivate: o.allowPrivate }));
      if (path === "/dns") return send(200, await checkDns(new URL(url).hostname));
      return send(404, { error: "Unknown endpoint" });
    } catch (e) {
      if (path === "/fetch") return send(200, failedResult(url, (e as Error).message));
      return send(500, { error: (e as Error).message });
    } finally {
      busy--;
    }
  });
  server.listen(o.port, o.host, () => {
    log(`${c.bold("SiteLens companion")} listening on ${c.cyan(`http://${o.host}:${o.port}`)}`);
    log(c.dim(`Allowed origins: ${o.origins.join(", ")}`));
    log(c.dim(`Private network targets: ${o.allowPrivate ? c.yellow("ALLOWED") : "blocked (use --allow-private to audit localhost sites)"}`));
    log(c.dim("In the web app: Settings → Engine → Local companion."));
  });
  return server;
}

function readBody(req: http.IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("Body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8") || "{}"));
    req.on("error", reject);
  });
}
