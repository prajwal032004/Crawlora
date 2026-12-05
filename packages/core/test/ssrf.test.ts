import { describe, expect, it } from "vitest";
import { blockedIpReason, validateTargetUrl } from "../src/node/ssrf.js";
import { createNodeFetcher } from "../src/node/fetcher.js";

describe("SSRF guard", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.20.0.1", "192.168.1.1", "169.254.169.254", "0.0.0.0", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "::ffff:7f00:1", "64:ff9b::a9fe:a9fe", "64:ff9b::7f00:1", "64:ff9b::10.0.0.1", "64:ff9b:1::808:808", "2002:c0a8:101::1", "0:0:0:0:0:0:0:1", "fe80::1%eth0"])("blocks %s", (ip) => {
    expect(blockedIpReason(ip)).not.toBeNull();
  });
  it.each(["8.8.8.8", "1.1.1.1", "2606:4700:4700::1111", "172.32.0.1", "64:ff9b::d8c6:4f41", "64:ff9b::8.8.8.8", "::ffff:8.8.8.8"])("allows %s", (ip) => {
    expect(blockedIpReason(ip)).toBeNull();
  });
  it("rejects bad schemes, credentials, ports and internal hosts", () => {
    expect(validateTargetUrl("file:///etc/passwd").ok).toBe(false);
    expect(validateTargetUrl("http://user:pw@example.com").ok).toBe(false);
    expect(validateTargetUrl("http://example.com:6379").ok).toBe(false);
    expect(validateTargetUrl("http://localhost/").ok).toBe(false);
    expect(validateTargetUrl("http://[::1]/").ok).toBe(false);
    expect(validateTargetUrl("https://example.com/").ok).toBe(true);
    expect(validateTargetUrl("http://localhost:3000/", { allowPrivate: true }).ok).toBe(true);
  });
  it("refuses hostnames that resolve to private IPs at connect time", async () => {
    const f = createNodeFetcher();
    const r = await f.fetch("http://localtest.me/"); // public DNS name → 127.0.0.1
    expect(r.status).toBe(0);
    expect(r.error).toMatch(/SSRF|ENOTFOUND|EAI_AGAIN/);
  });
});
