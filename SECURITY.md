# Security policy

SiteLens fetches arbitrary URLs on behalf of users, so server-side request forgery (SSRF) is our main threat model.

- The hosted proxy (`apps/web/src/app/api/fetch`) and companion use `createNodeFetcher`, which validates scheme, port and credentials, blocks private/reserved/link-local/metadata IP ranges **at DNS-connect time** (preventing DNS rebinding), and re-validates every redirect hop.
- The companion binds to `127.0.0.1`, enforces a CORS origin allowlist, and blocks private targets unless started with `--allow-private`.
- Static axe-core scans run in a sandboxed iframe (`sandbox="allow-scripts"`, opaque origin) with site scripts stripped and a nonce CSP.

Please report vulnerabilities privately via GitHub Security Advisories rather than public issues.
