import { isIP } from "node:net";

/** Returns a reason string if the IP is private/reserved/loopback, otherwise null. */
export function blockedIpReason(ip: string): string | null {
  const v = isIP(ip);
  if (v === 4) return blockedV4(ip);
  if (v === 6) {
    const lower = ip.toLowerCase().replace(/^\[|\]$/g, "");
    const g = expandV6(lower);
    if (!g) return "invalid IPv6";
    const v4 = (hi: number, lo: number) => `${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`;
    const zeros = (from: number, to: number) => g.slice(from, to).every((x) => x === 0);
    // IPv4-mapped (::ffff:a.b.c.d) — judge the embedded IPv4.
    if (zeros(0, 5) && g[5] === 0xffff) return blockedV4(v4(g[6]!, g[7]!));
    // NAT64 well-known prefix 64:ff9b::/96 (RFC 6052). DNS64 networks return these for ordinary public
    // sites, so judge the embedded IPv4 rather than rejecting the whole range.
    if (g[0] === 0x64 && g[1] === 0xff9b && zeros(2, 6)) return blockedV4(v4(g[6]!, g[7]!));
    // NAT64 local-use prefix 64:ff9b:1::/48 (RFC 8215) is operator-defined: can't tell what it reaches.
    if (g[0] === 0x64 && g[1] === 0xff9b) return "NAT64 local-use range (64:ff9b:1::/48)";
    // 6to4 2002::/16 embeds an IPv4 in the next 32 bits.
    if (g[0] === 0x2002) return blockedV4(v4(g[1]!, g[2]!));
    if (zeros(0, 7) && (g[7] === 1 || g[7] === 0)) return "loopback/unspecified IPv6";
    if (zeros(0, 6)) return "IPv4-compatible IPv6 (deprecated)";
    if ((g[0]! & 0xfe00) === 0xfc00) return "unique-local IPv6 (fc00::/7)";
    if ((g[0]! & 0xffc0) === 0xfe80) return "link-local IPv6 (fe80::/10)";
    if ((g[0]! & 0xff00) === 0xff00) return "multicast IPv6";
    if (g[0] === 0x2001 && g[1] === 0x0db8) return "documentation range";
    if (g[0] === 0x2001 && g[1] === 0) return "Teredo tunnel (2001::/32)";
    return null;
  }
  return "not an IP address";
}

/** Expand an IPv6 string (incl. "::" and a trailing dotted IPv4) into 8 16-bit groups. */
function expandV6(ip: string): number[] | null {
  let addr = ip.split("%")[0]!;
  const dotted = addr.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (dotted) {
    const [a, b, c, d] = dotted.slice(1).map(Number) as [number, number, number, number];
    addr = addr.slice(0, dotted.index) + `${((a << 8) | b).toString(16)}:${((c << 8) | d).toString(16)}`;
  }
  const halves = addr.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const fill = halves.length === 2 ? 8 - head.length - tail.length : 0;
  if (fill < 0 || (halves.length === 1 && head.length !== 8)) return null;
  const groups = [...head, ...Array(fill).fill("0"), ...tail].map((h) => parseInt(h, 16));
  return groups.length === 8 && groups.every((n) => Number.isInteger(n) && n >= 0 && n <= 0xffff) ? groups : null;
}

function blockedV4(ip: string): string | null {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return "invalid IPv4";
  const [a, b] = p as [number, number, number, number];
  if (a === 0) return "unspecified (0.0.0.0/8)";
  if (a === 10) return "private (10.0.0.0/8)";
  if (a === 127) return "loopback (127.0.0.0/8)";
  if (a === 169 && b === 254) return "link-local / cloud metadata (169.254.0.0/16)";
  if (a === 172 && b >= 16 && b <= 31) return "private (172.16.0.0/12)";
  if (a === 192 && b === 168) return "private (192.168.0.0/16)";
  if (a === 100 && b >= 64 && b <= 127) return "carrier-grade NAT (100.64.0.0/10)";
  if (a === 192 && b === 0 && p[2] === 0) return "IETF protocol assignments";
  if (a === 198 && (b === 18 || b === 19)) return "benchmarking (198.18.0.0/15)";
  if (a >= 224) return "multicast/reserved";
  return null;
}

export interface UrlPolicy {
  allowPrivate?: boolean;
  allowedPorts?: number[];
}

/** Synchronous URL validation (scheme, credentials, port, literal IPs). DNS is validated at connect time. */
export function validateTargetUrl(raw: string, policy: UrlPolicy = {}): { ok: true; url: URL } | { ok: false; reason: string } {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: "Invalid URL" };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return { ok: false, reason: `Scheme ${url.protocol} not allowed` };
  if (url.username || url.password) return { ok: false, reason: "URLs with credentials are not allowed" };
  const port = url.port ? Number(url.port) : url.protocol === "https:" ? 443 : 80;
  const ports = policy.allowedPorts ?? [80, 443, 8080, 8443];
  if (!policy.allowPrivate && !ports.includes(port)) return { ok: false, reason: `Port ${port} not allowed` };
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!policy.allowPrivate) {
    if (/^(localhost|.*\.localhost|.*\.local|.*\.internal|metadata\.google\.internal)$/i.test(host)) return { ok: false, reason: `Host ${host} is internal` };
    if (isIP(host)) {
      const r = blockedIpReason(host);
      if (r) return { ok: false, reason: `Blocked address: ${r}` };
    }
  }
  return { ok: true, url };
}
