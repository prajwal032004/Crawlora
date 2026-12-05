import type { Rule } from "../types.js";
import { ev, listPreview, pageRule, siteRule } from "./helpers.js";

const homeOf = (ctx: { crawl: { startUrl: string }; htmlPages: { finalUrl: string; headers: Record<string, string>; headersComplete: boolean }[] }) =>
  ctx.htmlPages.find((p) => p.finalUrl === ctx.crawl.startUrl) ?? ctx.htmlPages[0];

const headerRule = (o: { id: string; header: string; title: string; description: string; fix: string; severity: "high" | "medium" | "low" | "info"; code: string; test?: (v: string) => boolean; docs?: string }): Rule =>
  siteRule({
    id: o.id,
    category: "security",
    severity: o.severity,
    title: o.title,
    description: o.description,
    fix: o.fix,
    verify: `\`curl -I <url>\` shows a valid \`${o.header}\` header.`,
    docs: o.docs,
    check: (ctx) => {
      const home = homeOf(ctx);
      if (!home || !home.headersComplete || !home.finalUrl.startsWith("https:")) return null;
      const v = home.headers[o.header];
      if (v && (!o.test || o.test(v))) return null;
      return { url: home.finalUrl, evidence: [ev(o.header, v ?? "missing")], fixCode: { label: "Header", language: "text", code: o.code } };
    },
  });

export const securityRules: Rule[] = [
  siteRule({
    id: "security/no-https",
    category: "security",
    severity: "critical",
    title: "Site is not served over HTTPS",
    description: "HTTPS is a ranking signal, required for modern browser features, and browsers label HTTP pages “Not secure”.",
    fix: "Install a TLS certificate (e.g. Let's Encrypt), redirect all HTTP traffic to HTTPS and update internal links.",
    verify: "The site loads on https:// with a valid certificate and http:// 301-redirects to it.",
    docs: "https://developers.google.com/search/docs/crawling-indexing/http-network-errors",
    check: ({ crawl }) => (crawl.startUrl.startsWith("http:") ? { url: crawl.startUrl, evidence: [ev("Final URL", crawl.startUrl)] } : null),
  }),
  pageRule({
    id: "security/mixed-content",
    category: "security",
    severity: "high",
    title: "Mixed content",
    description: "HTTPS pages loading HTTP resources get blocked or flagged by browsers and break the padlock.",
    fix: "Load every resource over https:// (or protocol-relative to the same origin).",
    verify: "Browser console shows no mixed-content warnings.",
    check: ({ page }) => (page.data.mixedContent.length ? { evidence: [ev("Insecure resources", listPreview(page.data.mixedContent))] } : null),
  }),
  headerRule({
    id: "security/hsts",
    header: "strict-transport-security",
    severity: "medium",
    title: "Missing HSTS header",
    description: "Strict-Transport-Security forces browsers to always use HTTPS, preventing protocol-downgrade attacks.",
    fix: "Send Strict-Transport-Security with a long max-age once HTTPS works everywhere.",
    code: "Strict-Transport-Security: max-age=31536000; includeSubDomains",
    test: (v) => /max-age=\d{6,}/.test(v),
    docs: "https://developer.mozilla.org/docs/Web/HTTP/Headers/Strict-Transport-Security",
  }),
  headerRule({
    id: "security/csp",
    header: "content-security-policy",
    severity: "low",
    title: "No Content-Security-Policy",
    description: "A CSP mitigates XSS and data-injection attacks by whitelisting where scripts and other resources can load from.",
    fix: "Start with a report-only CSP, review reports, then enforce.",
    code: "Content-Security-Policy: default-src 'self'; img-src 'self' https: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'self'",
    docs: "https://developer.mozilla.org/docs/Web/HTTP/CSP",
  }),
  headerRule({
    id: "security/nosniff",
    header: "x-content-type-options",
    severity: "low",
    title: "Missing X-Content-Type-Options",
    description: "Prevents browsers from MIME-sniffing responses into executable types.",
    fix: "Send `X-Content-Type-Options: nosniff`.",
    code: "X-Content-Type-Options: nosniff",
    test: (v) => /nosniff/i.test(v),
  }),
  siteRule({
    id: "security/clickjacking",
    category: "security",
    severity: "low",
    title: "No clickjacking protection",
    description: "Without X-Frame-Options or CSP frame-ancestors, other sites can embed your pages in invisible frames.",
    fix: "Send `Content-Security-Policy: frame-ancestors 'self'` (or X-Frame-Options: SAMEORIGIN).",
    verify: "`curl -I` shows frame-ancestors or X-Frame-Options.",
    check: (ctx) => {
      const home = homeOf(ctx);
      if (!home?.headersComplete || !home.finalUrl.startsWith("https:")) return null;
      const h = home.headers;
      if (h["x-frame-options"] || /frame-ancestors/i.test(h["content-security-policy"] ?? "")) return null;
      return { url: home.finalUrl, evidence: [ev("x-frame-options", "missing"), ev("csp frame-ancestors", "missing")], fixCode: { label: "Header", language: "text", code: "Content-Security-Policy: frame-ancestors 'self'" } };
    },
  }),
  headerRule({
    id: "security/referrer-policy",
    header: "referrer-policy",
    severity: "info",
    title: "No Referrer-Policy",
    description: "Controls how much URL information is sent to other sites. Browsers default to strict-origin-when-cross-origin.",
    fix: "Send an explicit Referrer-Policy.",
    code: "Referrer-Policy: strict-origin-when-cross-origin",
  }),
  siteRule({
    id: "security/info-disclosure",
    category: "security",
    severity: "low",
    title: "Server software version disclosed",
    description: "Headers that reveal exact software versions help attackers target known vulnerabilities.",
    fix: "Remove X-Powered-By and strip version numbers from the Server header.",
    verify: "`curl -I` shows no version numbers.",
    check: (ctx) => {
      const home = homeOf(ctx);
      if (!home?.headersComplete) return null;
      const server = home.headers["server"] ?? "";
      const powered = home.headers["x-powered-by"];
      const leaks = [/\d+\.\d+/.test(server) ? `Server: ${server}` : null, powered ? `X-Powered-By: ${powered}` : null].filter(Boolean) as string[];
      return leaks.length ? { url: home.finalUrl, evidence: [ev("Headers", leaks.join("\n"))] } : null;
    },
  }),
  siteRule({
    id: "security/cookies",
    category: "security",
    severity: "low",
    title: "Cookies without Secure / HttpOnly / SameSite",
    description: "Cookies lacking these flags can leak over HTTP, be read by injected scripts, or be sent cross-site.",
    fix: "Set cookies with `Secure; HttpOnly; SameSite=Lax` (HttpOnly may be omitted for cookies JS must read).",
    verify: "DevTools → Application → Cookies shows the flags.",
    check: (ctx) => {
      const home = homeOf(ctx);
      const raw = home?.headers["set-cookie"];
      if (!raw || !home?.finalUrl.startsWith("https:")) return null;
      const cookies = raw.split(/\n/).filter(Boolean);
      const bad = cookies.filter((c) => !/;\s*secure/i.test(c) || !/;\s*samesite/i.test(c));
      return bad.length ? { url: home.finalUrl, evidence: [ev("Cookies", listPreview(bad.map((c) => c.split(";")[0]!)))] } : null;
    },
  }),
  siteRule({
    id: "security/security-txt",
    category: "security",
    severity: "info",
    title: "No security.txt",
    description: "RFC 9116 security.txt tells researchers how to report vulnerabilities.",
    fix: "Publish /.well-known/security.txt with Contact and Expires fields.",
    verify: "https://your-site/.well-known/security.txt returns 200.",
    check: ({ crawl }) => (crawl.extraFiles.securityTxt && crawl.extraFiles.securityTxt.status !== 200 ? { url: `${crawl.origin}/.well-known/security.txt`, evidence: [ev("Status", crawl.extraFiles.securityTxt.status)], fixCode: { label: "/.well-known/security.txt", language: "text", code: `Contact: mailto:security@${new URL(crawl.origin).hostname.replace(/^www\./, "")}\nExpires: ${new Date(Date.now() + 365 * 864e5).toISOString()}\nPreferred-Languages: en` } } : null),
  }),
  // ---- DNS (requires DNS measurement)
  siteRule({
    id: "security/dns-email",
    category: "security",
    severity: "medium",
    title: "Email authentication records missing",
    description: "Without SPF and DMARC anyone can spoof email from your domain, harming deliverability and brand trust.",
    fix: "Publish an SPF TXT record and a DMARC record at _dmarc.<domain> (start with p=none and monitor).",
    verify: "`dig TXT <domain>` shows v=spf1; `dig TXT _dmarc.<domain>` shows v=DMARC1.",
    source: "measured",
    check: ({ measurements, crawl }) => {
      const d = measurements.dns;
      if (!d || d.error || !d.mx.length) return null;
      const missing = [!d.spf && "SPF", !d.dmarc && "DMARC"].filter(Boolean) as string[];
      return missing.length ? { url: crawl.origin, evidence: [ev("Domain", d.domain), ev("Missing", missing.join(", ")), ev("MX", d.mx.join(", "))], fixCode: { label: "DNS records", language: "text", code: `${d.domain}.        TXT  "v=spf1 mx ~all"\n_dmarc.${d.domain}. TXT  "v=DMARC1; p=none; rua=mailto:dmarc@${d.domain}"` } } : null;
    },
  }),
  siteRule({
    id: "security/dns-caa",
    category: "security",
    severity: "info",
    title: "No CAA record",
    description: "CAA records restrict which certificate authorities may issue certificates for your domain.",
    fix: "Add a CAA record for your CA, e.g. `0 issue \"letsencrypt.org\"`.",
    verify: "`dig CAA <domain>` returns your record.",
    source: "measured",
    check: ({ measurements, crawl }) => {
      const d = measurements.dns;
      return d && !d.error && !d.caa.length ? { url: crawl.origin, evidence: [ev("Domain", d.domain), ev("CAA", "none")] } : null;
    },
  }),
  siteRule({
    id: "security/dnssec",
    category: "security",
    severity: "info",
    title: "DNSSEC not enabled",
    description: "DNSSEC protects against DNS spoofing by signing records.",
    fix: "Enable DNSSEC at your DNS provider and publish the DS record at your registrar.",
    verify: "A validating resolver returns the AD flag for your domain.",
    source: "measured",
    check: ({ measurements, crawl }) => {
      const d = measurements.dns;
      return d && !d.error && d.dnssec === false ? { url: crawl.origin, evidence: [ev("Domain", d.domain), ev("AD flag", "not set")] } : null;
    },
  }),
];
