// Renders the ornament close-up sheet (examples/ornaments.jpg): every shape at 2x on four palettes, and
// one sample blob-feature slide. A design review aid, not part of a build.
//   node tests/ornament-sheet.mjs [out.jpg]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { blob, blobArt, ring, squiggle, underline, spark, sprout, pebbles, dots, arrow, grain, blobShape, innerRect, mix } from "../scripts/ornaments.mjs";
import { PALETTES } from "../scripts/palettes.mjs";

const out = resolve(process.argv[2] ?? join(import.meta.dirname, "../examples/ornaments.jpg"));
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(import.meta.dirname, "../assets/fonts", f)).toString("base64")}) format("woff2")`;
const W = 1600, PH = 560, SLIDE_H = 900;
const H = PH * 2 + SLIDE_H + 40;

const paper = (pal, w, h, seed) => `<svg style="position:absolute;left:0;top:0" width="${w}" height="${h}">${grain([[0, 0], [w, 0], [w, h], [0, h]], pal.ground, { seed, density: 0.9, ink: pal.ink, shade: 0.2, margin: 0 })}</svg>`;

function panel(name, x0, y0) {
  const p = PALETTES[name];
  const cols = [p.accent, p.tint, p.accent2];
  return `<div class="panel" style="left:${x0}px;top:${y0}px;background:${p.ground}">${paper(p, 800, PH, 3)}
    ${blob({ w: 300, h: 230, profile: "bean", fill: p.accent, ink: p.ink, seed: 11, outline: true, x: 30, y: 30, name: "bean + outline" })}
    ${blob({ w: 210, h: 170, profile: "potato", fill: p.tint, ink: p.ink, seed: 4, x: 345, y: 40 })}
    ${blob({ w: 150, h: 190, profile: "leaf", fill: p.accent2, ink: p.ink, seed: 8, x: 590, y: 26, rot: -8 })}
    ${ring({ w: 190, h: 150, color: p.ink, seed: 5, x: 30, y: 300 })}
    ${squiggle({ w: 230, h: 66, color: p.ink, seed: 3, pair: true, x: 240, y: 252 })}
    ${underline({ w: 230, h: 34, color: p.accent, seed: 2, x: 240, y: 340 })}
    ${spark({ size: 76, color: p.ink, seed: 6, x: 500, y: 250 })}
    ${arrow({ w: 150, h: 84, color: p.ink, seed: 4, x: 600, y: 250 })}
    ${sprout({ w: 150, h: 200, leaf: p.accent2, soil: p.accent, ink: p.ink, seed: 2, x: 230, y: 360 })}
    ${pebbles({ w: 160, h: 150, colors: cols, ink: p.ink, seed: 9, x: 390, y: 400 })}
    ${pebbles({ w: 190, h: 90, colors: [p.tint, p.accent2, p.accent], ink: p.ink, seed: 4, stack: false, x: 560, y: 360 })}
    ${dots({ w: 210, h: 90, colors: cols, ink: p.ink, seed: 7, x: 560, y: 460 })}
    <div class="lab" style="color:${p.muted}">${name}</div></div>`;
}

function sample() {
  const p = PALETTES.clay;
  let shape;
  const big = blobArt({ w: 1180, h: 700, profile: "kidney", fill: p.tint, ink: p.ink, seed: 21, outline: true, shapeOut: (s) => (shape = s), name: "feature" });
  const r = innerRect(shape.poly, 1.9, 22, shape.outlinePoly);
  const ghost = blobArt({ w: 640, h: 520, profile: "cloud", fill: mix(p.ground, p.accent, 0.12), ink: p.ink, seed: 5, grainDensity: 3, shade: 0.4 });
  return `<div class="slide" style="background:${p.ground}">${paper(p, 1920, 1080, 9)}
  <div style="position:absolute;left:1340px;top:-140px">${ghost}</div>
  <p class="kick" style="position:absolute;left:120px;top:96px;color:${p.accent}">Field notes · Spring 2027</p>
  <div style="position:absolute;left:96px;top:170px;width:1180px;height:700px">${big}
    <div class="msg" style="position:absolute;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px"><p>Small gardens fed <b>412 families</b> this year.</p></div></div>
  ${arrow({ w: 170, h: 96, color: p.ink, seed: 3, flip: true, x: 1300, y: 600, rot: 10 })}
  <p class="sup" style="position:absolute;left:1330px;top:720px;width:470px;color:${p.ink}">Twelve plots, one shared shed, and volunteers on Saturdays.</p>
  ${sprout({ w: 190, h: 250, leaf: p.accent2, soil: p.accent, ink: p.ink, seed: 4, x: 1600, y: 330 })}
  ${pebbles({ w: 190, h: 170, colors: [p.accent, p.tint, p.accent2], ink: p.ink, seed: 3, x: 1380, y: 360 })}
  ${dots({ w: 260, h: 90, colors: [p.accent, p.accent2, p.tint], ink: p.ink, seed: 12, x: 120, y: 920 })}
  ${squiggle({ w: 220, h: 50, color: p.accent, seed: 8, x: 900, y: 950 })}
  <p class="foot" style="color:${p.muted}">04 / 12</p>
  </div>`;
}

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Fredoka";src:${font("Fredoka.woff2")};font-weight:300 700}
@font-face{font-family:"Nunito";src:${font("Nunito.woff2")};font-weight:200 1000}
body{margin:0;width:${W}px;height:${H}px;background:#8A8178;font-family:Nunito}
.panel{position:absolute;width:800px;height:${PH}px;overflow:hidden}
.os-orn{position:absolute;overflow:visible}
.lab{position:absolute;right:16px;bottom:10px;font:600 15px Nunito;letter-spacing:.1em;text-transform:uppercase}
.wrap{position:absolute;left:0;top:${PH * 2 + 40}px;width:1600px;height:900px;overflow:hidden}
.slide{position:absolute;left:0;top:0;width:1920px;height:1080px;transform:scale(${1600 / 1920});transform-origin:0 0;overflow:hidden}
.slide .os-orn{position:absolute}
.kick{margin:0;font:700 30px Nunito;letter-spacing:.14em;text-transform:uppercase}
.msg{display:flex;align-items:center;justify-content:center;text-align:center}.msg p{margin:0;font:600 96px/1.02 Fredoka;letter-spacing:-.02em;color:#2C2320}
.msg b{font-weight:700;color:#8F3C1E}
.sup{margin:0;font:500 38px/1.3 Nunito}
.foot{position:absolute;right:96px;bottom:48px;margin:0;font:700 22px Nunito;letter-spacing:.12em}
</style></head><body>
${panel("clay", 0, 0)}${panel("sage", 800, 0)}${panel("blush", 0, PH)}${panel("cocoa", 800, PH)}
<div class="wrap">${sample()}</div>
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), "os-orn-"));
try {
  const page = join(dir, "sheet.html"), png = join(dir, "sheet.png");
  writeFileSync(page, html);
  const chrome = findChrome();
  if (!chrome) { console.error("Chrome not found"); process.exit(2); }
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(dir, "p")}`, `--window-size=${W},${H}`, "--force-device-scale-factor=2", `--screenshot=${png}`, `file://${page}`], { stdio: "ignore", timeout: 90000 });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", out]);
  console.log(`wrote ${out} (${Math.round(html.length / 1024)} KB html)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
