import http from "node:http";
import type { AddressInfo } from "node:net";

const layout = (title: string, body: string, head = "") => `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>${head}</head><body><nav><a href="/">Home</a> <a href="/about">About us</a> <a href="/blog/seo-guide">Guide</a> <a href="/contact">Contact</a></nav><main>${body}</main></body></html>`;

const para = (topic: string, n: number) =>
  Array.from({ length: n }, (_, i) => `<p>${topic} matters for every website owner. Paragraph ${i + 1} explains how ${topic} improves visibility, trust and conversions over time. Good ${topic} practices are simple to adopt.</p>`).join("");

export const routes: Record<string, { status?: number; headers?: Record<string, string>; body?: string }> = {
  "/": {
    body: layout(
      "Acme Widgets | Acme",
      `<h1>Acme widgets for modern teams</h1>${para("widget design", 6)}<img src="/hero.jpg" loading="lazy"><a href="/missing-page">old link</a><a href="/old">legacy</a><a href="/blog/seo-guide">click here</a>`,
      `<meta name="description" content="Acme builds durable widgets for modern product teams. Explore our catalogue, guides and pricing."><link rel="canonical" href="BASE/"><meta property="og:title" content="Acme"><script src="/app.js"></script>`,
    ),
  },
  "/about": { body: layout("About", `<h1>About Acme</h1>${para("company history", 2)}<h4>Skipped heading</h4>`) },
  "/contact": { body: layout("Contact Acme", `<h1>Contact</h1><form><input type="text" name="q"></form><p>Email us anytime.</p>`) },
  "/blog/seo-guide": {
    body: layout(
      "The complete technical SEO guide for widget sites in 2026 and beyond",
      `<h1>Technical SEO guide</h1>${para("technical seo", 8)}<script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","author":"x"}</script><script type="application/ld+json">{broken json</script>`,
      `<meta name="description" content="Short."><meta property="og:image" content="/og.png">`,
    ),
  },
  "/blog/seo-guide-copy": { body: layout("Copy of guide", `<h1>Technical SEO guide</h1>${para("technical seo", 8)}`) },
  "/orphan": { body: layout("Orphan page here", `<h1>Orphan</h1>${para("orphan content", 3)}`) },
  "/private/secret": { body: layout("Secret", "<h1>Secret</h1>") },
  "/old": { status: 301, headers: { location: "/older" } },
  "/older": { status: 302, headers: { location: "/about" } },
  "/hero.jpg": { headers: { "content-type": "image/jpeg", "content-length": "450000" }, body: "x" },
  "/og.png": { status: 404, body: "nope" },
  "/app.js": { headers: { "content-type": "application/javascript" }, body: "console.log(1)" },
  "/robots.txt": { headers: { "content-type": "text/plain" }, body: "User-agent: *\nDisallow: /private/\n\nUser-agent: GPTBot\nDisallow: /\n\nUser-agent: PerplexityBot\nDisallow: /\n\nSitemap: BASE/sitemap.xml\n" },
  "/sitemap.xml": {
    headers: { "content-type": "application/xml" },
    body: `<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>BASE/</loc></url><url><loc>BASE/orphan</loc><lastmod>2026-01-01</lastmod></url><url><loc>BASE/blog/seo-guide-copy</loc></url><url><loc>BASE/old</loc></url></urlset>`,
  },
};

export async function startFixtureSite(): Promise<{ base: string; close: () => Promise<void>; hits: string[] }> {
  const hits: string[] = [];
  let base = "";
  const server = http.createServer((req, res) => {
    const path = (req.url ?? "/").split("?")[0]!;
    hits.push(`${req.method} ${path}`);
    const r = routes[path];
    if (!r) {
      res.writeHead(404, { "content-type": "text/html" });
      return res.end("<html><head><title>Not found</title></head><body>404</body></html>");
    }
    res.writeHead(r.status ?? 200, { "content-type": "text/html; charset=utf-8", ...(r.headers ?? {}), ...(r.headers?.location ? { location: r.headers.location } : {}) });
    res.end(req.method === "HEAD" ? undefined : (r.body ?? "").replaceAll("BASE", base));
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { base, hits, close: () => new Promise((r) => server.close(() => r())) };
}
