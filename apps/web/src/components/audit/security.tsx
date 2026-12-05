"use client";
import type { AuditResult } from "@sitelens/core";
import { Card, CardHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { IssuesPanel } from "./issues";

const HEADERS = ["strict-transport-security", "content-security-policy", "x-content-type-options", "x-frame-options", "referrer-policy", "permissions-policy", "cross-origin-opener-policy", "server", "x-powered-by", "content-encoding", "cache-control"];

export function SecurityPanel({ audit }: { audit: AuditResult }) {
  const home = audit.crawl.pages.find((p) => p.finalUrl === audit.crawl.startUrl && p.data) ?? audit.crawl.pages.find((p) => p.data);
  const dns = audit.measurements.dns;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card>
          <CardHeader title="Response headers" description={home ? `Homepage: ${home.finalUrl}` : undefined} />
          {home && !home.headersComplete ? (
            <p className="px-5 py-4 text-[13px] text-muted">Browser-only mode can’t read most response headers. Use the hosted proxy or local companion to check security headers.</p>
          ) : (
            <dl className="divide-y divide-line">
              {HEADERS.map((h) => {
                const v = home?.headers[h];
                return (
                  <div key={h} className="grid grid-cols-[minmax(0,200px)_1fr] gap-3 px-5 py-2 text-[12px]">
                    <dt className="truncate font-mono text-muted">{h}</dt>
                    <dd className={cn("min-w-0 break-all font-mono", v ? "text-fg" : "text-subtle")}>{v ?? "—"}</dd>
                  </div>
                );
              })}
            </dl>
          )}
        </Card>
        <Card>
          <CardHeader title="DNS & email authentication" description="Queried live via DNS-over-HTTPS (Cloudflare)" />
          {!dns ? (
            <p className="px-5 py-4 text-[13px] text-muted">DNS checks were not run for this audit (local or IP-address target).</p>
          ) : dns.error ? (
            <p className="px-5 py-4 text-[13px] text-bad">DNS lookup failed: {dns.error}</p>
          ) : (
            <dl className="divide-y divide-line">
              {(
                [
                  ["Domain", dns.domain],
                  ["A", dns.a.join(", ")],
                  ["AAAA (IPv6)", dns.aaaa.join(", ")],
                  ["MX", dns.mx.join(", ")],
                  ["SPF", dns.spf],
                  ["DMARC", dns.dmarc],
                  ["CAA", dns.caa.join(", ")],
                  ["DNSSEC", dns.dnssec === null ? null : dns.dnssec ? "validated (AD flag)" : "not enabled"],
                ] as [string, string | null][]
              ).map(([k, v]) => (
                <div key={k} className="grid grid-cols-[120px_1fr] gap-3 px-5 py-2 text-[12px]">
                  <dt className="text-muted">{k}</dt>
                  <dd className={cn("min-w-0 break-all font-mono", v ? "text-fg" : "text-subtle")}>{v || "none"}</dd>
                </div>
              ))}
            </dl>
          )}
        </Card>
      </div>
      <IssuesPanel audit={audit} categories={["security"]} title="Security issues" />
    </div>
  );
}
