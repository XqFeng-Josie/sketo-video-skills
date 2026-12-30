// Renders the sticker close-up sheet (examples/ornaments.jpg) at 2x: every sticker kind on four
// palettes, framed as on a slide, plus one sample sticker-card slide. A design review aid, not part
// of a build.
//   node tests/ornament-sheet.mjs [out.jpg]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { kind } from "../scripts/ornaments.mjs";
import { PALETTES } from "../scripts/palettes.mjs";

const root = resolve(import.meta.dirname, "..");
const out = resolve(process.argv[2] ?? join(root, "examples/ornaments.jpg"));
const W = 1600, PH = 500, SLIDE = 900, H = PH * 2 + SLIDE;
const DISPLAY = "Bricolage Grotesque", BODY = "Instrument Sans";

function panel(name, x0, y0) {
  const p = PALETTES[name];
  const o = { font: DISPLAY, dark: p.dark, ink: p.ink };
  const s = [
    kind("burst", 190, { ...o, x: 150, y: 150, rot: -8, color: p.accent, text: "NEW!", size: 44, seed: 1 }),
    kind("badge", 170, { ...o, x: 380, y: 140, rot: 6, color: p.accent2, text: "No.\n1", size: 40, seed: 2, peel: { angle: 50, depth: 0.15 } }),
    kind("label", 210, { ...o, x: 610, y: 120, rot: -4, color: p.accent3, text: "DRAFT", size: 40, tracking: 2, seed: 3 }),
    kind("bubble", 230, { ...o, x: 170, y: 340, rot: 4, color: p.paper, textColor: p.ink, text: "psst!", size: 52, seed: 4 }),
    kind("arrow", 200, { ...o, x: 420, y: 330, rot: -10, color: p.accent, text: "next", size: 34, seed: 5, peel: { angle: 150, depth: 0.14 } }),
    kind("heart", 120, { ...o, x: 600, y: 285, rot: 9, color: p.accent3, seed: 6 }),
    kind("bolt", 120, { ...o, x: 720, y: 290, rot: 12, color: p.accent2, seed: 7 }),
    kind("dot", 104, { ...o, x: 560, y: 420, rot: 0, color: p.accent2, icon: "smile", seed: 8 }),
    kind("dot", 92, { ...o, x: 690, y: 425, rot: 0, color: p.accent, icon: "check", seed: 9, peel: { angle: -50, depth: 0.2 } }),
  ].join("");
  return `<div class="panel" style="left:${x0}px;top:${y0}px;background:${p.frame}">
    <div class="page" style="background:${p.ground}"></div>
    ${s}
    <div class="lab" style="color:${p.dark ? p.ink : p.ink}">${name}</div>
  </div>`;
}

function sample() {
  const p = PALETTES.sage;
  const o = { font: DISPLAY, ink: p.ink };
  // a 1920x1080 sticker-card slide, scaled into the sheet
  return `<div class="slide" style="top:${PH * 2}px;background:${p.frame}">
    <div class="sp" style="background:${p.ground}">
      <div class="kick" style="color:${p.muted}">Team retro / week 48</div>
      <div class="card" style="background:${p.paper};border-color:${p.ink};box-shadow:14px 14px 0 ${p.frame}">
        <p style="color:${p.ink}">We ship small, every Tuesday, and nobody waits for the <em style="color:${p.accent};font-style:normal">big launch</em> any more.</p>
      </div>
    </div>
    ${kind("burst", 250, { ...o, x: 1590, y: 255, rot: 9, color: p.accent, text: "WEEKLY", size: 44, seed: 11 })}
    ${kind("bubble", 260, { ...o, x: 300, y: 830, rot: -6, color: p.accent3, text: "ship it", size: 50, seed: 12, peel: { angle: 30, depth: 0.12 } })}
    ${kind("dot", 120, { ...o, x: 1650, y: 820, rot: 0, color: p.accent2, icon: "smile", seed: 13 })}
    <div class="foot" style="color:${p.ink}"><span>Sprint notes</span><span>07 / 12</span></div>
  </div>`;
}

const ff = (fam, file) => `@font-face{font-family:"${fam}";src:url("file://${join(root, "assets/fonts", file)}") format("woff2");font-weight:100 900}`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${ff(DISPLAY, "BricolageGrotesque.woff2")}${ff(BODY, "InstrumentSans.woff2")}
body{margin:0;width:${W}px;height:${H}px;background:#777;position:relative}
.panel{position:absolute;width:800px;height:${PH}px;overflow:hidden}
.page{position:absolute;left:28px;top:28px;right:28px;bottom:28px;border-radius:14px}
.lab{position:absolute;left:46px;top:6px;font:600 14px "${BODY}";opacity:.55;letter-spacing:.08em;text-transform:uppercase}
.slide{position:absolute;left:0;width:1920px;height:1080px;transform:scale(${W / 1920});transform-origin:0 0;overflow:hidden}
.sp{position:absolute;left:44px;top:44px;right:44px;bottom:84px;border-radius:22px}
.kick{position:absolute;left:120px;top:96px;font:600 30px "${BODY}";letter-spacing:.04em;text-transform:uppercase}
.card{position:absolute;left:120px;top:170px;right:180px;bottom:130px;border:5px solid;border-radius:18px;display:flex;align-items:center;padding:0 96px}
.card p{margin:0;font:800 104px/1.02 "${DISPLAY}";letter-spacing:-.02em}
.foot{position:absolute;left:66px;right:66px;bottom:26px;display:flex;justify-content:space-between;font:600 24px "${BODY}";letter-spacing:.05em;text-transform:uppercase}
</style></head><body>
${panel("sage", 0, 0)}${panel("clay", 800, 0)}${panel("harbour", 0, PH)}${panel("cocoa", 800, PH)}${sample()}
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), "sf-orn-"));
const page = join(dir, "sheet.html"), png = join(dir, "sheet.png");
writeFileSync(page, html);
const chrome = findChrome();
if (!chrome) { console.error("Chrome not found"); process.exit(2); }
try {
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(dir, "p")}`, `--window-size=${W},${H}`, "--force-device-scale-factor=2", "--virtual-time-budget=3000", `--screenshot=${png}`, `file://${page}`], { stdio: "ignore", timeout: 90000 });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", out]);
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
}
console.log(`wrote ${out}`);
