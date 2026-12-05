#!/usr/bin/env node
/**
 * Renders the GitHub README banner (dark + light) and the repository social-preview image.
 *
 *   node apps/web/scripts/generate-readme-banner.mjs
 *
 * Outputs (.github/assets): banner-dark.png, banner-light.png (1280×440 @2x), social-preview.png (1280×640).
 * Brand name is read from apps/web/src/site.config.ts. Requires `npx playwright install chromium`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..");
const root = join(web, "../..");
const pub = join(web, "public");
const out = join(root, ".github/assets");
mkdirSync(out, { recursive: true });
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const config = readFileSync(join(web, "src/site.config.ts"), "utf8");
const NAME = config.match(/\bname:\s*"([^"]+)"/)?.[1] ?? "Crawlora";

const b64 = (p) => readFileSync(p).toString("base64");
const geistDir = [join(web, "node_modules/geist/dist/fonts"), join(root, "node_modules/geist/dist/fonts")].find(existsSync);
if (!geistDir) throw new Error("geist package not found — run npm install");
const font = (family, weight, file, fmt) => `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/${fmt};base64,${b64(file)}) format("${fmt}");}`;
const fontCss = [
  `@font-face{font-family:"MyCustomFont";src:url(data:font/woff;base64,${b64(join(pub, "fonts/MyCustomFont.woff"))}) format("woff");unicode-range:U+0041-005A;}`,
  `@font-face{font-family:"MyCustomFont";src:url(data:font/ttf;base64,${b64(join(pub, "fonts/MyCustomFont.ttf"))}) format("truetype");unicode-range:U+0020,U+0061-007A;}`,
  font("Geist", 400, join(geistDir, "geist-sans/Geist-Regular.woff2"), "woff2"),
  font("Geist", 500, join(geistDir, "geist-sans/Geist-Medium.woff2"), "woff2"),
  font("Geist", 600, join(geistDir, "geist-sans/Geist-SemiBold.woff2"), "woff2"),
  font("Geist Mono", 400, join(geistDir, "geist-mono/GeistMono-Regular.woff2"), "woff2"),
].join("\n");
const iconSvg = readFileSync(join(pub, "icon.svg"), "utf8").replace(/<metadata>[\s\S]*?<\/metadata>/, "");
const iconUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`;

const THEMES = {
  dark: {
    bg: "#0b0a11", fg: "#f4f2fb", muted: "#b0abc4", subtle: "#7d7891", line: "rgba(255,255,255,.1)",
    card: "linear-gradient(180deg,rgba(33,30,48,.96),rgba(20,18,30,.97))", track: "rgba(255,255,255,.08)",
    chip: "rgba(255,255,255,.05)", glowA: "rgba(139,92,246,.40)", glowB: "rgba(34,211,238,.24)", grid: "rgba(255,255,255,.045)",
    shadow: "0 30px 70px -18px rgba(0,0,0,.75)", code: "#c9c3dd", key: "#a78bfa", str: "#67e8f9", note: "#c4b5fd",
  },
  light: {
    bg: "#fbfaff", fg: "#17151f", muted: "#5d586e", subtle: "#8a859b", line: "rgba(23,21,31,.1)",
    card: "linear-gradient(180deg,#ffffff,#fbfaff)", track: "rgba(23,21,31,.08)",
    chip: "rgba(255,255,255,.8)", glowA: "rgba(139,92,246,.20)", glowB: "rgba(34,211,238,.18)", grid: "rgba(23,21,31,.05)",
    shadow: "0 28px 60px -22px rgba(76,52,160,.35)", code: "#4a4560", key: "#6d28d9", str: "#0e7490", note: "#7c3aed",
  },
};

const bars = [
  ["Metadata", 92, "#10b981"],
  ["Structured data", 74, "#f59e0b"],
  ["Performance", 81, "#10b981"],
  ["Accessibility", 67, "#f59e0b"],
  ["AI readiness", 95, "#10b981"],
];

function html(t, { w, h, social }) {
  const head = social ? 76 : 60;
  return `<!doctype html><html><head>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Chewy&display=block" rel="stylesheet">
<style>${fontCss}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${w}px;height:${h}px}
body{position:relative;overflow:hidden;background:${t.bg};color:${t.fg};font-family:Geist,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.g1{position:absolute;left:-200px;top:-320px;width:860px;height:860px;border-radius:50%;background:radial-gradient(circle,${t.glowA},transparent 64%)}
.g2{position:absolute;right:-160px;bottom:-420px;width:900px;height:900px;border-radius:50%;background:radial-gradient(circle,${t.glowB},transparent 62%)}
.grid{position:absolute;inset:0;background-image:linear-gradient(${t.grid} 1px,transparent 1px),linear-gradient(90deg,${t.grid} 1px,transparent 1px);background-size:40px 40px;mask-image:radial-gradient(ellipse 75% 95% at 28% 45%,#000 25%,transparent 78%)}
.left{position:absolute;left:${social ? 72 : 64}px;top:50%;transform:translateY(-50%);width:${social ? 600 : 580}px}
.brand{display:flex;align-items:center;gap:14px}
.brand img{width:${head}px;height:${head}px;filter:drop-shadow(0 8px 22px rgba(139,92,246,.4))}
.word{font-family:"MyCustomFont","Chewy",cursive;font-size:${social ? 66 : 56}px;line-height:1}
h1{margin-top:${social ? 34 : 24}px;font-family:"Chewy",cursive;font-weight:400;font-size:${social ? 58 : 50}px;line-height:1.03;letter-spacing:.3px}
.grad{background:linear-gradient(95deg,#a78bfa,#8b5cf6 45%,#06b6d4);-webkit-background-clip:text;background-clip:text;color:transparent}
.sub{max-width:${social ? 560 : 520}px;margin-top:${social ? 22 : 16}px;font-size:${social ? 23 : 20}px;line-height:1.4;color:${t.muted}}
.sub b{color:${t.fg};font-weight:600}
.chips{margin-top:${social ? 30 : 22}px;display:flex;flex-wrap:wrap;gap:9px}
.chip{display:flex;align-items:center;gap:8px;height:${social ? 36 : 32}px;padding:0 14px;border-radius:999px;border:1px solid ${t.line};background:${t.chip};font-size:${social ? 16 : 14.5}px;font-weight:500;color:${t.fg}}
.chip i{width:7px;height:7px;border-radius:50%;display:block}
.card{position:absolute;border-radius:18px;background:${t.card};border:1px solid ${t.line};box-shadow:${t.shadow};overflow:hidden}
.code{right:${social ? 250 : 330}px;top:${social ? 64 : 50}px;width:330px;transform:rotate(-5deg);padding:16px 18px;font-family:"Geist Mono",monospace;font-size:12.5px;line-height:1.65;color:${t.code}}
.code .k{color:${t.key}}.code .s{color:${t.str}}
.code .ttl{font-family:Geist,sans-serif;font-size:12px;font-weight:600;color:${t.subtle};letter-spacing:.4px;text-transform:uppercase;margin-bottom:6px}
.score{right:${social ? 56 : 62}px;top:${social ? 150 : 40}px;width:340px;transform:rotate(2.5deg)}
.top{display:flex;align-items:center;gap:6px;padding:12px 16px;border-bottom:1px solid ${t.line}}
.top span{width:9px;height:9px;border-radius:50%;background:${t.track}}
.url{margin-left:8px;flex:1;height:22px;border-radius:6px;background:${t.track};font-family:"Geist Mono",monospace;font-size:11.5px;color:${t.subtle};display:flex;align-items:center;padding:0 9px}
.hd{display:flex;align-items:center;gap:16px;padding:16px 18px 6px}
.ring{position:relative;width:78px;height:78px}.ring svg{transform:rotate(-90deg)}
.ring b{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:26px;font-weight:600}
.hd h3{font-size:16px;font-weight:600}.hd p{margin-top:3px;font-size:12.5px;color:${t.subtle};line-height:1.35}
.rows{padding:4px 18px 16px}
.row{display:grid;grid-template-columns:108px 1fr 26px;align-items:center;gap:10px;height:26px;font-size:12.5px;color:${t.muted}}
.track{height:6px;border-radius:99px;background:${t.track};overflow:hidden}.track div{height:100%;border-radius:99px}
.row em{font-style:normal;text-align:right;font-weight:600;color:${t.fg};font-variant-numeric:tabular-nums}
.fix{right:${social ? 262 : 408}px;top:${social ? 468 : 262}px;width:${social ? 330 : 282}px;transform:rotate(-1.5deg);padding:13px 15px;display:flex;gap:11px;align-items:flex-start}
.ok{flex:none;width:26px;height:26px;border-radius:8px;background:rgba(16,185,129,.15);color:#10b981;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:15px}
.fix strong{display:block;font-size:13.5px;font-weight:600}.fix span{display:block;margin-top:2px;font-size:12px;color:${t.subtle}}
.note{position:absolute;right:${social ? 90 : 70}px;top:${social ? 545 : 372}px;font-family:"MyCustomFont","Chewy",cursive;font-size:${social ? 28 : 25}px;color:${t.note};transform:rotate(-4deg)}
</style></head><body>
<div class="g1"></div><div class="g2"></div><div class="grid"></div>
<div class="left">
  <div class="brand"><img src="${iconUri}" alt=""><div class="word">${NAME}</div></div>
  <h1>${social ? "Enter a URL.<br>Understand" : "Enter a URL. Understand"} <span class="grad">everything</span>.<br>Fix everything.</h1>
  <p class="sub"><b>Open-source SEO audit</b> &amp; website intelligence — with a private, local AI copilot.</p>
  <div class="chips">
    <div class="chip"><i style="background:#8b5cf6"></i>120+ rules</div>
    <div class="chip"><i style="background:#06b6d4"></i>Local AI</div>
    <div class="chip"><i style="background:#10b981"></i>Zero API keys</div>
    <div class="chip"><i style="background:#f59e0b"></i>CLI · CI · MCP</div>
  </div>
</div>
<div class="card code"><div class="ttl">Generated fix · JSON-LD</div>
{<br>&nbsp;&nbsp;<span class="k">"@type"</span>: <span class="s">"Organization"</span>,<br>&nbsp;&nbsp;<span class="k">"name"</span>: <span class="s">"Your Site"</span>,<br>&nbsp;&nbsp;<span class="k">"logo"</span>: <span class="s">"/logo.png"</span><br>}</div>
<div class="card score">
  <div class="top"><span></span><span></span><span></span><div class="url">https://your-site.com</div></div>
  <div class="hd">
    <div class="ring"><svg width="78" height="78" viewBox="0 0 78 78"><circle cx="39" cy="39" r="32" fill="none" stroke="${t.track}" stroke-width="8"/><circle cx="39" cy="39" r="32" fill="none" stroke="url(#g)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${(2 * Math.PI * 32 * 0.84).toFixed(1)} 999"/><defs><linearGradient id="g" x1="0" x2="1"><stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#06b6d4"/></linearGradient></defs></svg><b>84</b></div>
    <div><h3>Site health</h3><p>SEO · social · schema · speed<br>accessibility · security · AI</p></div>
  </div>
  <div class="rows">${bars.map(([l, v, c]) => `<div class="row"><span>${l}</span><div class="track"><div style="width:${v}%;background:${c}"></div></div><em>${v}</em></div>`).join("")}</div>
</div>
<div class="card fix"><div class="ok">✓</div><div><strong>og:image added on 3 pages</strong><span>Re-audit verified · Social +12</span></div></div>
<div class="note">crawl · fix · verify</div>
</body></html>`;
}

const browser = await chromium.launch();
try {
  const jobs = [
    ["banner-dark.png", THEMES.dark, { w: 1280, h: 440, social: false }, 2],
    ["banner-light.png", THEMES.light, { w: 1280, h: 440, social: false }, 2],
    ["social-preview.png", THEMES.dark, { w: 1280, h: 640, social: true }, 1],
  ];
  for (const [file, theme, size, scale] of jobs) {
    const page = await browser.newPage({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: scale });
    await page.setContent(html(theme, size), { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    if (!(await page.evaluate(() => document.fonts.check('50px "Chewy"')))) console.warn("⚠ Chewy did not load (offline?)");
    writeFileSync(join(out, file), await page.screenshot({ type: "png" }));
    await page.close();
    console.log(`✓ .github/assets/${file} ${size.w * scale}×${size.h * scale}`);
  }
} finally {
  await browser.close();
}
