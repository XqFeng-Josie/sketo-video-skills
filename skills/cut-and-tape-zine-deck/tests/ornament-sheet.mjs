// Renders the ornament close-up sheet (examples/ornaments.jpg) at 2x: masking and washi tape, torn
// paper, kraft scraps, the halftone band and the ransom label on four palettes, plus one sample
// taped-cards slide. A design review aid, not part of a build.
//   node tests/ornament-sheet.mjs [out.jpg]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { maskingTape, washiTape, tornStrip, kraftScrap, halftoneBand, ransomLabel, kraftTexture, newsprintTexture, textureUrl, mix, ratio } from "../scripts/ornaments.mjs";
import { PALETTES } from "../scripts/palettes.mjs";

const root = resolve(import.meta.dirname, "..");
const out = resolve(process.argv[2] ?? join(root, "examples/ornaments.jpg"));
const W = 1600, PH = 500, SLIDE = 900, H = PH * 2 + SLIDE;
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const FACES = [
  { family: "'Anton'", weight: 400, upper: true, k: 1.05 },
  { family: "'Courier Prime'", weight: 700, upper: false, lower: true, alwaysLower: true, k: 1 },
  { family: "'Archivo'", weight: 900, upper: true, k: 0.92 },
  { family: "'Big Shoulders Display'", weight: 850, upper: true, k: 1.12 },
];
const best = (bg, a, b) => (ratio(bg, a) >= ratio(bg, b) ? a : b);
const stocksOf = (p) => {
  const ink = p.dark ? "#1E1C19" : p.ink;
  return [
    { bg: p.paper, fg: ink },
    { bg: ink, fg: p.paper },
    { bg: p.accent, fg: best(p.accent, p.paper, ink) },
    { bg: p.kraft, fg: best(p.kraft, ink, p.paper) },
    { bg: p.tape, fg: ink },
  ];
};
const groundBg = (p, name) => {
  const tex = name === "kraft" ? kraftTexture({ color: p.ground, seed: 21 }) : newsprintTexture({ ink: p.ink, dark: p.dark, seed: 22 });
  return `${textureUrl(tex)}, ${p.ground}`;
};

function panel(name, x0, y0) {
  const p = PALETTES[name];
  const dk = p.dark;
  const card = p.paper;
  const cardInk = dk ? "#1E1C19" : p.ink;
  const washiBase = mix(p.paper, p.accent, 0.12);
  return `<div class="panel" style="left:${x0}px;top:${y0}px;background:${groundBg(p, name)}">
    ${tornStrip({ width: 800, depth: 34, color: mix(p.paper, p.ground, 0.25), seed: 31, dark: dk, style: "left:0;top:0" })}
    ${kraftScrap({ width: 230, height: 150, color: p.kraft, torn: [false, true, false, true], x: 470, y: 230, rot: 4, seed: 41, dark: dk })}
    <div class="card" style="background:${textureUrl(newsprintTexture({ ink: cardInk, seed: 23, strength: 0.6 }))}, ${card};left:50px;top:110px;transform:rotate(-1.8deg)">
      <b style="color:${cardInk}">Card stock</b><i style="color:${mix(cardInk, card, 0.3)}">taped down, edge torn</i>
      ${tornStrip({ width: 330, depth: 20, color: card, seed: 32, style: "left:0;top:166px", dark: dk })}
    </div>
    ${maskingTape({ width: 150, height: 44, color: p.tape, x: 22, y: 84, rot: -32, seed: 51, dark: dk })}
    ${maskingTape({ width: 140, height: 44, color: p.tape, x: 280, y: 86, rot: 28, seed: 52, dark: dk })}
    ${washiTape({ width: 220, height: 36, color: washiBase, ink: p.accent, pattern: "stripe", x: 460, y: 196, rot: -6, seed: 61, dark: dk })}
    ${washiTape({ width: 190, height: 34, color: mix(p.paper, p.accent2, 0.14), ink: p.accent2, pattern: "dots", x: 560, y: 350, rot: 8, seed: 62, dark: dk })}
    ${washiTape({ width: 170, height: 34, color: washiBase, ink: p.ink === "#EEE6D5" ? p.accent : p.ink, pattern: "grid", x: 70, y: 380, rot: 3, seed: 63, dark: dk })}
    ${washiTape({ width: 170, height: 34, color: mix(p.paper, p.accent, 0.1), ink: p.accent, pattern: "check", x: 290, y: 404, rot: -4, seed: 64, dark: dk })}
    ${halftoneBand({ width: 300, height: 92, ink: dk ? p.ink : p.ink, offset: p.accent, cell: 12, dir: "right", seed: 71, style: "left:470px;top:60px" })}
    <div style="position:absolute;left:430px;top:430px">${ransomLabel("ZINE No.4", { esc, stocks: stocksOf(p), faces: FACES, size: 40, seed: 81 })}</div>
    <div class="lab" style="color:${p.dark ? p.ink : p.ink}">${name}</div>
  </div>`;
}

function sample() {
  const p = PALETTES.newsprint;
  const cards = [
    { t: "Print run", b: "300 copies on a borrowed riso, two drums, one weekend.", rot: -2.2, tape: "m" },
    { t: "Paper", b: "Newsprint inside, kraft covers, staples from the corner shop.", rot: 1.6, tape: "w" },
    { t: "Price", b: "Four dollars, or a trade for your zine.", rot: -1.2, tape: "m" },
    { t: "Stockists", b: "Six shops, two fairs and a box at the library.", rot: 2.4, tape: "w" },
  ];
  const cw = 380, gap = 44, x0 = 140, top = 430;
  const tex = textureUrl(newsprintTexture({ ink: p.ink, seed: 23, strength: 0.6 }));
  let html = "";
  cards.forEach((c, i) => {
    const x = x0 + i * (cw + gap), y = top + (i % 2 ? 30 : 0);
    html += `<div class="scard" style="left:${x}px;top:${y}px;width:${cw}px;transform:rotate(${c.rot}deg);background:${tex}, ${p.paper}">
      <div class="st">${c.t}</div><div class="sb">${c.b}</div>${i === 2 ? tornStrip({ width: cw, depth: 16, color: p.paper, seed: 110, style: "left:0;top:350px" }) : ""}</div>`;
    const tx = x + cw / 2 - 90, ty = y - 30;
    html += c.tape === "m"
      ? maskingTape({ width: 170, height: 50, color: p.tape, x: tx, y: ty, rot: c.rot * 3 - 4, seed: 90 + i })
      : washiTape({ width: 180, height: 40, color: mix(p.paper, p.accent, 0.12), ink: p.accent, pattern: i === 1 ? "stripe" : "dots", x: tx, y: ty + 4, rot: c.rot * 2 + 3, seed: 95 + i });
  });
  return `<div class="slide" style="top:${PH * 2}px;background:${groundBg(p, "newsprint")}">
    ${tornStrip({ width: 1920, depth: 58, color: p.paper, seed: 101, style: "left:0;top:0" })}
    ${halftoneBand({ width: 640, height: 210, ink: p.ink, offset: p.accent, cell: 15, dir: "left", seed: 102, style: "left:1260px;top:70px" })}
    ${kraftScrap({ width: 420, height: 120, color: p.kraft, torn: [true, false, true, false], x: 1380, y: 880, rot: -3, seed: 103 })}
    <div style="position:absolute;left:140px;top:132px">${ransomLabel("ISSUE 04", { esc, stocks: stocksOf(p), faces: FACES, size: 56, seed: 104 })}</div>
    <h1 class="sh" style="color:${p.ink};text-shadow:6px 4px 0 ${p.accent}">How the zine gets made</h1>
    ${html}
    <div class="sf" style="color:${p.muted}"><span>Back Lane Press</span><span>06 / 12</span></div>
  </div>`;
}

const ff = (fam, file, w) => `@font-face{font-family:"${fam}";src:url("file://${join(root, "assets/fonts", file)}") format("woff2");font-weight:${w}}`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
${ff("Anton", "Anton.woff2", "400")}${ff("Archivo", "Archivo.woff2", "100 900")}${ff("Courier Prime", "CourierPrime-Bold.woff2", "700")}${ff("Big Shoulders Display", "BigShouldersDisplay.woff2", "100 900")}
body{margin:0;width:${W}px;height:${H}px;background:#777;position:relative}
.panel{position:absolute;width:800px;height:${PH}px;overflow:hidden}
.cz-orn{position:absolute;transform-origin:50% 50%;overflow:visible}
.card{position:absolute;width:330px;height:170px;padding:36px 30px;box-sizing:border-box;box-shadow:3px 4px 0 rgba(40,28,12,.14)}
.card b{display:block;font:400 44px/1 "Anton";text-transform:uppercase}
.card i{display:block;margin-top:12px;font:700 20px "Courier Prime";font-style:normal}
.lab{position:absolute;left:14px;bottom:8px;font:700 14px "Courier Prime";opacity:.6;letter-spacing:.1em;text-transform:uppercase}
.cz-ransom{display:inline-flex;align-items:center;gap:3px;line-height:1}
.cz-rl{display:inline-block;padding:.08em .14em .02em;min-width:.62em;text-align:center;line-height:1.05}
.cz-rl-gap{display:inline-block;width:.35em}
.slide{position:absolute;left:0;width:1920px;height:1080px;transform:scale(${W / 1920});transform-origin:0 0;overflow:hidden}
.sh{position:absolute;left:140px;top:210px;margin:0;font:400 150px/1 "Anton";text-transform:uppercase;letter-spacing:.005em}
.scard{position:absolute;height:360px;box-sizing:border-box;padding:64px 40px 40px;box-shadow:4px 6px 0 rgba(40,28,12,.16)}
.st{font:400 60px/1 "Anton";text-transform:uppercase;color:${PALETTES.newsprint.ink};margin-bottom:22px}
.sb{font:500 36px/1.2 "Archivo";color:${PALETTES.newsprint.ink}}
.sf{position:absolute;left:140px;right:140px;bottom:46px;display:flex;justify-content:space-between;font:700 24px "Courier Prime";letter-spacing:.1em;text-transform:uppercase}
</style></head><body>
${panel("newsprint", 0, 0)}${panel("kraft", 800, 0)}${panel("bluebook", 0, PH)}${panel("backroom", 800, PH)}${sample()}
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), "cz-orn-"));
const page = join(dir, "sheet.html"), png = join(dir, "sheet.png");
writeFileSync(page, html);
const chrome = findChrome();
if (!chrome) { console.error("Chrome not found"); process.exit(2); }
try {
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(dir, "p")}`, `--window-size=${W},${H}`, "--force-device-scale-factor=2", "--virtual-time-budget=3000", `--screenshot=${png}`, `file://${page}`], { stdio: "ignore", timeout: 90000 });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", out]);
} finally {
  if (process.env.KEEP_SHEET) console.log(page); else rmSync(dir, { recursive: true, force: true });
}
console.log(`wrote ${out}`);
