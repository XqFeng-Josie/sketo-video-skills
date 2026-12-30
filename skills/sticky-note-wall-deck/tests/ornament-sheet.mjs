// Renders the ornament close-up sheet (examples/ornaments.jpg): the sticky notes, marker doodles and
// dot stickers at 2x on four walls, and one sample note-board slide. A design review aid, not a build.
//   node tests/ornament-sheet.mjs [out.jpg]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { stickyNote, noteArt, circle, underline, arrow, tick, star, dots, wallCss } from "../scripts/ornaments.mjs";
import { PALETTES } from "../scripts/palettes.mjs";

const out = resolve(process.argv[2] ?? join(import.meta.dirname, "../examples/ornaments.jpg"));
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(import.meta.dirname, "../assets/fonts", f)).toString("base64")}) format("woff2")`;
const W = 1600, PH = 560, SLIDE_H = 900;
const H = PH * 2 + SLIDE_H + 40;
const shadowOf = (p) => (p.dark ? "#000000" : "#2A2016");

function panel(name, x0, y0) {
  const p = PALETTES[name];
  const sa = p.dark ? 2.4 : 1;
  const note = (color, x, y, s, rot, seed, curl, text = "") => text
    ? `<div class="nt" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;transform:rotate(${rot}deg)">${noteArt({ w: s, h: s, color: p[color], seed, curl, shadow: shadowOf(p), shadowAlpha: sa })}<p style="color:${p.noteInk}">${text}</p></div>`
    : stickyNote({ w: s, h: s, color: p[color], seed, curl, shadow: shadowOf(p), shadowAlpha: sa, x, y, rot });
  const ink = p.ink, red = p.accent, blue = p.accent2;
  return `<div class="panel" style="left:${x0}px;top:${y0}px;background:${wallCss(p.wall, p.ground)}">
    ${note("yellow", 34, 34, 200, -1.5, 3, "both", "Ask the night shift")}
    ${note("pink", 262, 50, 170, 1.8, 8, "right")}
    ${note("blue", 34, 288, 170, 1, 12, "left")}
    ${note("green", 232, 270, 200, -2.2, 21, "both", "Fewer forms, more calls")}
    ${circle({ w: 250, h: 110, color: red, seed: 4, x: 470, y: 34 })}
    ${underline({ w: 250, h: 34, color: blue, seed: 2, double: true, x: 470, y: 164 })}
    ${arrow({ w: 170, h: 100, color: ink, seed: 6, x: 460, y: 222 })}
    ${tick({ size: 80, color: blue, seed: 3, x: 650, y: 224 })}
    ${star({ size: 96, color: red, seed: 5, x: 470, y: 352 })}
    ${dots({ w: 200, h: 80, d: 40, colors: [red, blue, mix2(p)], seed: 9, x: 580, y: 330 })}
    ${dots({ w: 110, h: 60, d: 24, colors: [red, red], seed: 3, x: 590, y: 430 })}
    <div class="lab" style="color:${p.muted}">${name} · ${p.wall}</div></div>`;
}
const mix2 = (p) => (p.dark ? p.yellow : "#C49A2C");

function sample() {
  const p = PALETTES.whiteboard;
  const N = (color, x, y, s, rot, seed, curl, text) =>
    `<div class="nt big" style="left:${x}px;top:${y}px;width:${s}px;height:${s}px;transform:rotate(${rot}deg)">${noteArt({ w: s, h: s, color: p[color], seed, curl })}<p style="color:${p.noteInk}">${text}</p></div>`;
  return `<div class="slide" style="background:${wallCss(p.wall, p.ground)}">
  <p class="kick" style="color:${p.accent}">Workshop · Clinic intake</p>
  <h1 class="h1" style="color:${p.ink}">What slows patients down</h1>
  <p class="glab" style="left:150px;top:282px;color:${p.accent}">Before the visit</p>
  ${underline({ w: 330, h: 26, color: p.accent, seed: 7, x: 146, y: 346 })}
  ${N("yellow", 150, 400, 290, -1.6, 2, "both", "Forms ask the same thing twice")}
  ${N("pink", 480, 410, 290, 1.4, 5, "right", "Nobody says how long the wait is")}
  ${N("yellow", 320, 720, 270, 2.2, 9, "left", "Parking is a puzzle")}
  ${dots({ w: 150, h: 60, d: 40, colors: [p.accent, p.accent, p.accent2], seed: 4, x: 610, y: 340 })}
  <p class="glab" style="left:1030px;top:282px;color:${p.accent2}">At the desk</p>
  ${underline({ w: 300, h: 26, color: p.accent2, seed: 3, x: 1026, y: 346 })}
  ${N("blue", 1030, 410, 290, 1.2, 11, "both", "Two queues, one sign")}
  ${N("green", 1390, 400, 290, -2, 14, "both", "Staff re-type the referral")}
  ${N("blue", 1210, 720, 270, -0.8, 17, "right", "Cards only, no cash")}
  ${circle({ w: 400, h: 400, color: p.accent, seed: 12, x: 1335, y: 345 })}
  ${star({ size: 84, color: p.accent, seed: 2, x: 1610, y: 790 })}
  ${tick({ size: 76, color: p.accent2, seed: 5, x: 680, y: 740 })}
  ${arrow({ w: 220, h: 120, color: p.ink, seed: 8, x: 800, y: 560 })}
  <p class="foot" style="color:${p.muted}">04 / 12</p>
  </div>`;
}

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Figtree";src:${font("Figtree.woff2")};font-weight:300 900}
@font-face{font-family:"Shantell Sans";src:${font("ShantellSans.woff2")};font-weight:300 800}
body{margin:0;width:${W}px;height:${H}px;background:#7E7A72;font-family:Figtree}
.panel{position:absolute;width:800px;height:${PH}px;overflow:hidden}
.sn-orn{position:absolute;overflow:visible}
.nt{position:absolute}.nt svg{position:absolute;left:0;top:0;overflow:visible}
.nt p{position:relative;margin:0;padding:44px 22px 20px;font:500 27px/1.15 "Shantell Sans"}
.nt.big p{padding:66px 30px 28px;font:500 40px/1.14 "Shantell Sans"}
.lab{position:absolute;right:16px;bottom:10px;font:600 15px Figtree;letter-spacing:.1em;text-transform:uppercase}
.wrap{position:absolute;left:0;top:${PH * 2 + 40}px;width:1600px;height:900px;overflow:hidden}
.slide{position:absolute;left:0;top:0;width:1920px;height:1080px;transform:scale(${1600 / 1920});transform-origin:0 0;overflow:hidden}
.kick{position:absolute;left:140px;top:84px;margin:0;font:700 26px Figtree;letter-spacing:.16em;text-transform:uppercase}
.h1{position:absolute;left:140px;top:124px;margin:0;font:800 96px/1 Figtree;letter-spacing:-.02em}
.glab{position:absolute;margin:0;font:700 52px "Shantell Sans"}
.foot{position:absolute;right:96px;bottom:44px;margin:0;font:700 22px Figtree;letter-spacing:.12em}
</style></head><body>
${panel("whiteboard", 0, 0)}${panel("cork", 800, 0)}${panel("plaster", 0, PH)}${panel("slate", 800, PH)}
<div class="wrap">${sample()}</div>
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), "sn-orn-"));
try {
  const page = join(dir, "sheet.html"), png = join(dir, "sheet.png");
  writeFileSync(page, html);
  const chrome = findChrome();
  if (!chrome) { console.error("Chrome not found"); process.exit(2); }
  try {
    execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(dir, "p")}`, `--window-size=${W},${H}`, "--force-device-scale-factor=2", `--screenshot=${png}`, `file://${page}`], { stdio: "ignore", timeout: 90000 });
  } catch (e) {
    if (!existsSync(png)) throw e; // Chrome sometimes exits non-zero after writing the screenshot
  }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", out]);
  console.log(`wrote ${out} (${Math.round(html.length / 1024)} KB html)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
