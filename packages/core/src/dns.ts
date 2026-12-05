import type { DnsReport } from "./types.js";

/**
 * DNS checks via DNS-over-HTTPS JSON API (Cloudflare, CORS-enabled, no key).
 * Works in browsers and Node 18+. The resolver sees the domain being queried.
 */
const DOH = "https://cloudflare-dns.com/dns-query";

interface DohAnswer {
  name: string;
  type: number;
  data: string;
}
interface DohResponse {
  Status: number;
  AD?: boolean;
  Answer?: DohAnswer[];
}

async function query(name: string, type: string, fetchImpl: typeof fetch, signal?: AbortSignal): Promise<DohResponse> {
  const res = await fetchImpl(`${DOH}?name=${encodeURIComponent(name)}&type=${type}&do=1`, { headers: { accept: "application/dns-json" }, signal });
  if (!res.ok) throw new Error(`DoH ${type} ${res.status}`);
  return (await res.json()) as DohResponse;
}

export async function checkDns(hostname: string, opts: { fetch?: typeof fetch; signal?: AbortSignal } = {}): Promise<DnsReport> {
  const f = opts.fetch ?? fetch;
  const domain = hostname.replace(/^www\./, "");
  const report: DnsReport = { domain, a: [], aaaa: [], mx: [], txt: [], caa: [], dmarc: null, spf: null, dnssec: null };
  try {
    const [a, aaaa, mx, txt, caa, dmarc] = await Promise.all([
      query(hostname, "A", f, opts.signal),
      query(hostname, "AAAA", f, opts.signal),
      query(domain, "MX", f, opts.signal),
      query(domain, "TXT", f, opts.signal),
      query(domain, "CAA", f, opts.signal),
      query(`_dmarc.${domain}`, "TXT", f, opts.signal),
    ]);
    const vals = (r: DohResponse, t: number) => (r.Answer ?? []).filter((x) => x.type === t).map((x) => x.data.replace(/^"|"$/g, "").replace(/"\s*"/g, ""));
    report.a = vals(a, 1);
    report.aaaa = vals(aaaa, 28);
    report.mx = vals(mx, 15);
    report.txt = vals(txt, 16);
    report.caa = vals(caa, 257);
    report.spf = report.txt.find((t) => /^v=spf1/i.test(t)) ?? null;
    report.dmarc = vals(dmarc, 16).find((t) => /^v=DMARC1/i.test(t)) ?? null;
    report.dnssec = !!a.AD;
  } catch (e) {
    report.error = (e as Error).message;
  }
  return report;
}
