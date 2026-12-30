// Renders the ornament close-up sheet (examples/ornaments.jpg): the flower set at 2x on four palettes,
// and one sample schedule slide. A design review aid, not part of a build.
//   node tests/ornament-sheet.mjs [out.jpg]
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { daisy, daisyStem, forgetMeNot, lavender, leaf, badge, badgeInner, ruledPaper, gingham, pencilLine, doodleStar, doodleTick, petals, paperGrain, mix } from "../scripts/ornaments.mjs";
import { PALETTES } from "../scripts/palettes.mjs";

const out = resolve(process.argv[2] ?? join(import.meta.dirname, "../examples/ornaments.jpg"));
const font = (f) => `url(data:font/woff2;base64,${readFileSync(join(import.meta.dirname, "../assets/fonts", f)).toString("base64")}) format("woff2")`;
const W = 1600, PH = 600, SLIDE_H = 900;
const H = PH * 2 + SLIDE_H + 40;
const graphiteOf = (p) => (p.dark ? mix(p.ink, p.ground, 0.15) : mix(p.line, p.ground, 0.18));

function panel(name, x0, y0) {
  const p = PALETTES[name];
  const L = p.line;
  const b = badgeInner(170);
  return `<div class="panel" style="left:${x0}px;top:${y0}px;background:${p.ground}">${paperGrain({ w: 800, h: PH, line: p.dark ? "#000000" : L, light: p.dark ? "#FFFFFF" : null, seed: 3 })}
    ${daisy({ size: 210, petals: 13, petal: p.petal, centre: p.centre, line: L, seed: 4, x: 18, y: 16 })}
    ${daisy({ size: 96, petals: 21, petal: p.petal, centre: p.centre, line: L, seed: 9, x: 226, y: 20, back: false })}
    ${daisy({ size: 112, petals: 8, petal: p.petal, centre: p.accent2 === p.centre ? p.centre : p.centre, line: L, seed: 15, x: 214, y: 128, back: false })}
    ${daisyStem({ w: 160, h: 300, petals: 11, petal: p.petal, centre: p.centre, leafC: p.leaf, line: L, seed: 2, x: 340, y: 16 })}
    ${forgetMeNot({ w: 150, h: 200, color: p.wild, eyeC: p.centre, leafC: p.leaf, line: L, seed: 5, x: 500, y: 40 })}
    ${lavender({ w: 96, h: 250, color: p.wild2, leafC: p.leaf, line: L, seed: 3, x: 672, y: 44 })}
    <div style="position:absolute;left:30px;top:262px;width:170px;height:238px">${badge({ size: 170, color: p.accent, line: L, seed: 7, ribbons: true, ribbonC: p.accent2, x: 0, y: 0 })}
      <div class="bt" style="left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;color:${p.dark ? p.ground : p.paper}"><small>Week</small>3</div></div>
    <div style="position:absolute;left:236px;top:340px;width:360px;height:126px">${ruledPaper({ w: 360, h: 126, paper: p.dark ? p.petal : p.paper, rule: p.rule, line: L, seed: 4, x: 0, y: 0, gap: 30 })}
      <div class="rt" style="color:${p.dark ? "#2A2A2A" : p.ink}">Today's plan</div>
      ${pencilLine({ w: 210, h: 26, color: graphiteOf({ ...p, dark: false }), seed: 3, x: 92, y: 66 })}</div>
    ${leaf({ w: 130, h: 64, color: p.leaf, line: L, seed: 6, x: 620, y: 300, rot: -14 })}
    ${doodleStar({ size: 78, color: p.dark ? p.accent : L, fill: p.accent2, seed: 2, x: 628, y: 380, rot: 8 })}
    ${doodleTick({ size: 58, color: p.accent, seed: 4, x: 714, y: 392 })}
    ${petals({ w: 180, h: 90, petal: p.petal, line: L, seed: 8, count: 4, x: 600, y: 440 })}
    ${pencilLine({ w: 190, h: 30, color: graphiteOf(p), seed: 9, passes: 1, x: 236, y: 478 })}
    ${doodleStar({ size: 52, color: graphiteOf(p), seed: 7, pencil: true, x: 440, y: 470 })}
    ${gingham({ w: 800, h: 50, color: p.dark ? p.accent2 : p.accent, cloth: p.dark ? p.petal : p.paper, line: L, seed: 2, x: 0, y: 532, check: 16 })}
    <div class="lab" style="color:${p.muted}">${name}</div></div>`;
}

function sample() {
  const p = PALETTES.buttercup, L = p.line;
  const slots = [
    ["9:00", "Welcome and warm-up", "Name game, coffee, the day at a glance"],
    ["9:30", "Wedging and centring", "Demo at the front wheel, then pairs"],
    ["11:00", "Pull your first cylinder", "Three tries each; keep the best one"],
    ["12:30", "Lunch in the garden", "Bring a plate, we share the table"],
    ["1:30", "Trim, sign, set aside", "Leather-hard pieces from last week"],
  ];
  const rows = slots.map(([t, ti, n], i) => `<div class="row">
      <div class="time">${t}</div>
      <div class="dot" style="background:${i === 2 ? p.accent2 : p.paper};border-color:${L}"></div>
      <div class="what"><div class="ti">${ti}</div><div class="no">${n}</div></div>
      ${i === 2 ? doodleStar({ size: 56, color: L, fill: p.accent2, seed: 4, x: 900, y: 10, rot: 10 }) : ""}
    </div>`).join("");
  const bi = badgeInner(190);
  return `<div class="slide" style="background:${p.ground}">${paperGrain({ w: 1920, h: 1080, line: L, seed: 9 })}
  ${gingham({ w: 1920, h: 54, color: p.accent, cloth: p.paper, line: L, seed: 5, x: 0, y: 0, check: 22 })}
  <p class="kick" style="color:${p.accent}">Saturday clay class</p>
  <h1 class="h">Day one, hour by hour</h1>
  ${pencilLine({ w: 560, h: 40, color: mix(L, p.ground, 0.15), seed: 6, x: 124, y: 322 })}
  <p class="lede" style="color:${p.muted}">Aprons on by nine. Everything you make today is fired by next week.</p>
  <div class="sheet" style="background:${p.paper};border-color:${mix(p.paper, L, 0.25)}">
    <div class="margin" style="border-color:${mix(p.accent2, p.ground, 0.1)}"></div>
    ${rows}
  </div>
  <div style="position:absolute;left:470px;top:650px;width:190px;height:266px">${badge({ size: 190, color: p.accent, line: L, seed: 11, ribbons: true, ribbonC: p.accent2, x: 0, y: 0 })}
    <div class="bt" style="left:${bi.x}px;top:${bi.y}px;width:${bi.w}px;height:${bi.h}px;color:${p.paper}"><small>Day</small>1</div></div>
  ${daisyStem({ w: 260, h: 470, petals: 12, petal: p.petal, centre: p.centre, leafC: p.leaf, line: L, seed: 7, x: 70, y: 600, rot: -6 })}
  ${forgetMeNot({ w: 170, h: 220, color: p.wild, eyeC: p.centre, leafC: p.leaf, line: L, seed: 3, x: 300, y: 850 })}
  ${daisy({ size: 150, petals: 14, petal: p.petal, centre: p.centre, line: L, seed: 21, x: 1790, y: 70, rot: 12 })}
  <p class="foot" style="color:${p.muted}">03 / 12</p>
  </div>`;
}

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"Fredoka";src:${font("Fredoka.woff2")};font-weight:300 700}
@font-face{font-family:"Lexend";src:${font("Lexend.woff2")};font-weight:100 900}
body{margin:0;width:${W}px;height:${H}px;background:#8A8577;font-family:Lexend}
.panel{position:absolute;width:800px;height:${PH}px;overflow:hidden}
.dc-orn{position:absolute;overflow:visible}
.lab{position:absolute;right:16px;top:10px;font:600 15px Lexend;letter-spacing:.1em;text-transform:uppercase}
.bt{position:absolute;display:flex;flex-direction:column;align-items:center;justify-content:center;font:600 64px/0.9 Fredoka}
.bt small{font:600 18px Lexend;letter-spacing:.14em;text-transform:uppercase;margin-bottom:4px}
.rt{position:absolute;left:66px;top:30px;font:600 34px Fredoka}
.wrap{position:absolute;left:0;top:${PH * 2 + 40}px;width:1600px;height:900px;overflow:hidden}
.slide{position:absolute;left:0;top:0;width:1920px;height:1080px;transform:scale(${1600 / 1920});transform-origin:0 0;overflow:hidden;color:#2E3626}
.kick{position:absolute;left:128px;top:118px;margin:0;font:600 30px Lexend;letter-spacing:.14em;text-transform:uppercase}
.h{position:absolute;left:124px;top:160px;width:640px;margin:0;font:600 92px/1.0 Fredoka;letter-spacing:-.01em}
.lede{position:absolute;left:128px;top:390px;width:600px;margin:0;font:400 34px/1.4 Lexend}
.sheet{position:absolute;left:800px;top:130px;width:1000px;height:840px;border:2px solid;border-radius:18px;box-shadow:8px 10px 0 rgba(58,61,46,.12);padding:28px 40px 28px 40px;box-sizing:border-box;display:flex;flex-direction:column;justify-content:space-between}
.margin{position:absolute;left:196px;top:0;bottom:0;border-left:3px solid}
.row{position:relative;display:grid;grid-template-columns:150px 50px 1fr;align-items:start;height:150px;padding-top:14px;box-sizing:border-box;border-bottom:2px solid #A8BFD3}.row:last-child{border-bottom:0}
.time{font:600 40px Fredoka;color:#6B8A5F;padding-top:4px}
.dot{width:26px;height:26px;border-radius:50%;border:2.5px solid;margin:14px 0 0 -9px}
.what{padding-left:6px}.ti{font:600 44px/1.1 Fredoka}.no{font:400 30px/1.3 Lexend;color:#5D6553;margin-top:6px}
.foot{position:absolute;right:120px;bottom:40px;margin:0;font:600 22px Lexend;letter-spacing:.12em}
</style></head><body>
${panel("buttercup", 0, 0)}${panel("chalk", 800, 0)}${panel("blush", 0, PH)}${panel("chalkboard", 800, PH)}
<div class="wrap">${sample()}</div>
</body></html>`;

const dir = mkdtempSync(join(tmpdir(), "dc-orn-"));
try {
  const page = join(dir, "sheet.html"), png = join(dir, "sheet.png");
  writeFileSync(page, html);
  if (process.env.KEEP_HTML) writeFileSync(process.env.KEEP_HTML, html);
  const chrome = findChrome();
  if (!chrome) { console.error("Chrome not found"); process.exit(2); }
  execFileSync(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(dir, "p")}`, `--window-size=${W},${H}`, "--force-device-scale-factor=2", `--screenshot=${png}`, `file://${page}`], { stdio: "ignore", timeout: 90000 });
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", png, "-q:v", "3", out]);
  console.log(`wrote ${out} (${Math.round(html.length / 1024)} KB html)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
