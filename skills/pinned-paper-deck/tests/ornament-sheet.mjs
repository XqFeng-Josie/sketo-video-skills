// Renders the ornament close-up sheet (examples/ornaments.jpg): every ornament at 2x on the board and
// on a card, in two palettes. A design review aid, not part of a build.
//   node tests/ornament-sheet.mjs [out.jpg]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { safetyPin, pushpin, paperclip, tape, handArrow, handUnderline, handMark, thread, grainSvg, toothSvg, mix } from "../scripts/ornaments.mjs";
import { PALETTES } from "../scripts/palettes.mjs";

const out = resolve(process.argv[2] ?? join(import.meta.dirname, "../examples/ornaments.jpg"));
const W = 1600, H = 1000;

let css = "";
function panel(pal, label, x0, y0) {
  const board = pal.ground, card = pal.paper;
  const metal = pal.metal ?? "steel";
  const tapeC = mix(pal.paper, pal.accent2 ?? pal.accent, 0.18);
  const k = label.split(" ")[0];
  css += `.p-${k}{background:${grainSvg({ width: 800, height: 500, seed: 7, dark: pal.dark })}, ${toothSvg({ dark: pal.dark })}, ${board}}
.p-${k} .card{background:${grainSvg({ width: 420, height: 300, seed: 3, density: 0.5 })}, ${toothSvg({ seed: 17, strength: 0.6 })}, ${card}}\n`;
  return `<div class="panel p-${k}" style="left:${x0}px;top:${y0}px">
    <div class="lab" style="color:${pal.dark ? "#EEE" : "#222"}">${label}</div>
    <div class="card"></div>
    ${safetyPin({ length: 300, metal, pierce: true, x: 70, y: 70, rot: -4 })}
    ${safetyPin({ length: 250, metal, x: 480, y: 40, rot: 8 })}
    ${pushpin({ size: 64, color: pal.accent, x: 420, y: 330 })}
    ${pushpin({ size: 64, color: pal.accent2 ?? pal.ink, x: 500, y: 350 })}
    ${paperclip({ length: 140, metal, x: 340, y: 170, rot: 6 })}
    ${tape({ width: 200, height: 50, color: tapeC, x: 560, y: 190, rot: -9, seed: 4 })}
    ${tape({ width: 170, height: 46, color: "#F2ECD8", x: 120, y: 360, rot: 4, seed: 9 })}
    ${handArrow({ width: 200, height: 110, color: pal.dark ? pal.ink : pal.accent, x: 590, y: 300, seed: 2 })}
    <div style="position:absolute;left:70px;top:260px">${handUnderline({ width: 260, color: pal.dark ? pal.accent : pal.ink, seed: 6 })}</div>
    <div style="position:absolute;left:70px;top:310px;display:flex;gap:10px">${handMark("tick", pal.dark ? pal.ink : pal.accent, 1)}${handMark("dash", pal.dark ? pal.ink : pal.ink, 2)}</div>
    <div style="position:absolute;left:40px;top:450px">${thread({ width: 720, color: pal.dark ? "#B8A98E" : "#6B5A44", seed: 4 })}</div>
  </div>`;
}

const panels = panel(PALETTES.butter, "butter", 0, 0) + panel(PALETTES.kraft, "kraft (brass)", 800, 0) + panel(PALETTES.sky, "sky", 0, 500) + panel(PALETTES.charcoal, "charcoal", 800, 500);
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;width:${W}px;height:${H}px;background:#777}
.panel{position:absolute;width:800px;height:500px;overflow:hidden}
.card{position:absolute;left:40px;top:90px;width:420px;height:300px;box-shadow:0 1px 1px rgba(0,0,0,.14),0 10px 22px -10px rgba(0,0,0,.35)}
.pp-orn{position:absolute;transform-origin:center}
${css}
.lab{position:absolute;right:16px;bottom:12px;font:14px monospace;opacity:.6}
</style></head><body>
${panels}
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), "pp-orn-"));
const page = join(dir, "sheet.html"), png = join(dir, "sheet.png");
writeFileSync(page, html);
const chrome = findChrome();
if (!chrome) { console.error("Chrome not found"); process.exit(2); }
execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(dir, "p")}`, `--window-size=${W},${H}`, "--force-device-scale-factor=2", `--screenshot=${png}`, `file://${page}`], { stdio: "ignore", timeout: 60000 });
execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", out]);
rmSync(dir, { recursive: true, force: true });
console.log(`wrote ${out}`);
