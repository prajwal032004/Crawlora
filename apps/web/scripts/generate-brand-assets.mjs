#!/usr/bin/env node
/**
 * Renders the social share image and PNG icons from HTML using Playwright and the real brand fonts.
 *
 *   node apps/web/scripts/generate-brand-assets.mjs
 *
 * Outputs (apps/web/public): og.jpg (1200×630), apple-icon.png (180), icon-192.png, icon-512.png.
 * The brand name is read from src/site.config.ts so a rename only needs one edit + a re-run.
 * Requires a Chromium for Playwright: `npx playwright install chromium`.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..");
const pub = join(web, "public");
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const config = readFileSync(join(web, "src/site.config.ts"), "utf8");
const pick = (key) => config.match(new RegExp(`\\b${key}:\\s*"([^"]+)"`))?.[1];
const NAME = pick("name") ?? "Crawlora";

const b64 = (p) => readFileSync(p).toString("base64");
import { existsSync } from "node:fs";
const geistDir = [join(web, "node_modules/geist/dist/fonts"), join(web, "../../node_modules/geist/dist/fonts")].find(existsSync);
if (!geistDir) throw new Error("geist package not found — run npm install");
const fontCss = `
@font-face{font-family:"MyCustomFont";src:url(data:font/woff;base64,${b64(join(pub, "fonts/MyCustomFont.woff"))}) format("woff");unicode-range:U+0041-005A;}
@font-face{font-family:"MyCustomFont";src:url(data:font/ttf;base64,${b64(join(pub, "fonts/MyCustomFont.ttf"))}) format("truetype");unicode-range:U+0020,U+0061-007A;}
@font-face{font-family:"Geist";font-weight:400;src:url(data:font/woff2;base64,${b64(join(geistDir, "geist-sans/Geist-Regular.woff2"))}) format("woff2");}
@font-face{font-family:"Geist";font-weight:500;src:url(data:font/woff2;base64,${b64(join(geistDir, "geist-sans/Geist-Medium.woff2"))}) format("woff2");}
@font-face{font-family:"Geist";font-weight:600;src:url(data:font/woff2;base64,${b64(join(geistDir, "geist-sans/Geist-SemiBold.woff2"))}) format("woff2");}
@font-face{font-family:"Geist Mono";font-weight:400;src:url(data:font/woff2;base64,${b64(join(geistDir, "geist-mono/GeistMono-Regular.woff2"))}) format("woff2");}
`;
const iconSvg = readFileSync(join(pub, "icon.svg"), "utf8").replace(/<metadata>[\s\S]*?<\/metadata>/, "");
const iconUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`;

const bars = [
  ["Metadata", 92, "#34d399"],
  ["Social", 88, "#34d399"],
  ["Structured data", 74, "#fbbf24"],
  ["Performance", 81, "#34d399"],
  ["Accessibility", 67, "#fbbf24"],
  ["AI readiness", 95, "#34d399"],
];

const ogHtml = `<!doctype html><html><head>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Chewy&display=block" rel="stylesheet">
<style>${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:1200px;height:630px}
body{position:relative;overflow:hidden;background:#0b0a11;color:#f4f2fb;font-family:Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.glow1{position:absolute;left:-180px;top:-260px;width:820px;height:820px;border-radius:50%;background:radial-gradient(circle,rgba(139,92,246,.42),rgba(139,92,246,0) 65%)}
.glow2{position:absolute;right:-220px;bottom:-320px;width:860px;height:860px;border-radius:50%;background:radial-gradient(circle,rgba(34,211,238,.26),rgba(34,211,238,0) 62%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.045) 1px,transparent 1px);background-size:44px 44px;mask-image:radial-gradient(ellipse 80% 90% at 30% 40%,#000 30%,transparent 80%)}
.left{position:absolute;left:72px;top:64px;width:640px}
.brand{display:flex;align-items:center;gap:16px}
.brand img{width:68px;height:68px;filter:drop-shadow(0 8px 24px rgba(139,92,246,.45))}
.word{font-family:"MyCustomFont","Chewy",cursive;font-size:62px;line-height:1;letter-spacing:.5px}
h1{margin-top:38px;font-family:"Chewy",cursive;font-weight:400;font-size:66px;line-height:1.02;letter-spacing:.3px}
.grad{background:linear-gradient(95deg,#c4b5fd,#8b5cf6 45%,#22d3ee);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{margin-top:24px;font-size:25px;line-height:1.35;color:#b9b4cc;font-weight:400;max-width:600px}
.sub b{color:#f4f2fb;font-weight:600}
.chips{position:absolute;left:72px;bottom:58px;display:flex;gap:10px}
.chip{display:flex;align-items:center;gap:8px;height:38px;padding:0 16px;border-radius:999px;border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.05);font-size:17px;font-weight:500;color:#dcd8ea}
.chip i{width:8px;height:8px;border-radius:50%;background:#8b5cf6;display:block}
.chip:nth-child(2) i{background:#22d3ee}.chip:nth-child(3) i{background:#34d399}.chip:nth-child(4) i{background:#fbbf24}
.card{position:absolute;right:62px;top:92px;width:400px;border-radius:22px;background:linear-gradient(180deg,rgba(32,29,46,.92),rgba(20,18,30,.94));border:1px solid rgba(255,255,255,.1);box-shadow:0 40px 90px -20px rgba(0,0,0,.7),0 0 0 1px rgba(139,92,246,.08) inset;transform:rotate(2.2deg);overflow:hidden}
.bar-top{display:flex;align-items:center;gap:7px;padding:14px 18px;border-bottom:1px solid rgba(255,255,255,.07)}
.bar-top span{width:10px;height:10px;border-radius:50%;background:#3a3550}
.url{margin-left:10px;flex:1;height:26px;border-radius:7px;background:rgba(255,255,255,.06);font-family:"Geist Mono",monospace;font-size:13px;color:#9a95ad;display:flex;align-items:center;padding:0 10px}
.score{display:flex;align-items:center;gap:20px;padding:20px 22px 12px}
.ring{position:relative;width:96px;height:96px}
.ring svg{transform:rotate(-90deg)}
.ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:32px;font-weight:600}
.score h3{font-size:19px;font-weight:600}.score p{margin-top:4px;font-size:14px;color:#9a95ad;line-height:1.35}
.rows{padding:6px 22px 20px}
.row{display:grid;grid-template-columns:122px 1fr 30px;align-items:center;gap:12px;height:31px;font-size:14px;color:#cfcade}
.track{height:7px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden}
.track div{height:100%;border-radius:99px}
.row em{font-style:normal;text-align:right;font-weight:600;font-variant-numeric:tabular-nums;color:#f4f2fb}
.finding{margin:0 22px 22px;padding:12px 14px;border-radius:12px;background:rgba(251,191,36,.08);border:1px solid rgba(251,191,36,.2);font-size:13.5px;color:#e8e3f5;display:flex;gap:10px;align-items:flex-start;line-height:1.35}
.sev{flex:none;padding:2px 8px;border-radius:6px;background:rgba(251,191,36,.18);color:#fcd34d;font-size:11.5px;font-weight:600;letter-spacing:.3px;text-transform:uppercase}
.note{position:absolute;right:92px;bottom:40px;font-family:"MyCustomFont","Chewy",cursive;font-size:30px;color:#c4b5fd;transform:rotate(-4deg)}
</style></head><body>
<div class="glow1"></div><div class="glow2"></div><div class="grid"></div>
<div class="left">
  <div class="brand"><img src="${iconUri}" alt=""><div class="word">${NAME}</div></div>
  <h1>Enter a URL.<br>Understand <span class="grad">everything</span>.<br>Fix everything.</h1>
  <p class="sub"><b>Free, open-source SEO audit</b> &amp; website checker with a private local AI copilot.</p>
</div>
<div class="chips"><div class="chip"><i></i>120+ SEO rules</div><div class="chip"><i></i>Local AI</div><div class="chip"><i></i>Zero API keys</div><div class="chip"><i></i>MIT</div></div>
<div class="card">
  <div class="bar-top"><span></span><span></span><span></span><div class="url">https://your-site.com</div></div>
  <div class="score">
    <div class="ring"><svg width="96" height="96" viewBox="0 0 96 96"><circle cx="48" cy="48" r="40" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="9"/><circle cx="48" cy="48" r="40" fill="none" stroke="url(#g)" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(2 * Math.PI * 40 * 0.84).toFixed(1)} 999"/><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#22d3ee"/></linearGradient></defs></svg><b>84</b></div>
    <div><h3>Site health</h3><p>SEO · social · schema · speed<br>accessibility · security · AI</p></div>
  </div>
  <div class="rows">${bars.map(([l, v, c]) => `<div class="row"><span>${l}</span><div class="track"><div style="width:${v}%;background:${c}"></div></div><em>${v}</em></div>`).join("")}</div>
  <div class="finding"><span class="sev">Medium</span><span>og:image missing on 3 pages — fix and verify included</span></div>
</div>
<div class="note">every issue, fixed ↗</div>
</body></html>`;

const iconHtml = (size) => `<!doctype html><html><head><style>*{margin:0}html,body{width:${size}px;height:${size}px;background:transparent}img{width:${size}px;height:${size}px;display:block}</style></head><body><img src="${iconUri}" alt=""></body></html>`;

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(ogHtml, { waitUntil: "networkidle" });
  await page.evaluate(() => document.fonts.ready);
  const chewy = await page.evaluate(() => document.fonts.check('66px "Chewy"'));
  if (!chewy) console.warn("⚠ Chewy did not load (offline?) — headline uses a fallback font.");
  // JPEG keeps the share image small (~100 KB) while staying compatible with every social platform.
  writeFileSync(join(pub, "og.jpg"), await page.screenshot({ type: "jpeg", quality: 86 }));
  console.log("✓ og.jpg 1200×630");

  for (const [file, size] of [["apple-icon.png", 180], ["icon-192.png", 192], ["icon-512.png", 512]]) {
    const p = await browser.newPage({ viewport: { width: size, height: size } });
    await p.setContent(iconHtml(size));
    writeFileSync(join(pub, file), await p.screenshot({ type: "png", omitBackground: true }));
    await p.close();
    console.log(`✓ ${file} ${size}×${size}`);
  }
} finally {
  await browser.close();
}
