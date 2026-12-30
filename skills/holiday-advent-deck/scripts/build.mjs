#!/usr/bin/env node
// Build a holiday advent deck from deck.json.
//
//   node build.mjs <deck.json> <output folder> [--no-export] [--video]
//
// Writes deck.html (one self-contained file: fonts and images embedded, works offline): a
// letterpress advent calendar whose doors open onto the slides, or plain slides with
// "mode": "deck". With local headless Chrome it fits every text block, checks that no engraved
// art touches text, and exports slides/slide-NN.png, calendar.png and deck.pdf. --video also
// renders walkthrough.mp4 from the deck's own clock when FFmpeg is installed.
// No network, no npm packages; writes only to the output folder.
// Exit codes: 0 ok, 1 bad input, 2 Chrome missing (deck.html is still written), 3 text that
// doesn't fit or touches the art (shorten it or pick another art preset, then run again).

import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { art, PRESETS, forestStrip, doorSprig, doorBack, giftRibbon, F } from "./engrave.mjs";
import { layoutCalendar } from "./calendar.mjs";
import { COUNTER, STOPS } from "./grounds.mjs";

const W = 1920, H = 1080;
const HERE = dirname(fileURLToPath(import.meta.url));
const font = (f) => readFileSync(resolve(HERE, "../assets/fonts", f)).toString("base64");
const RUNTIME = readFileSync(join(HERE, "runtime.js"), "utf8");

const fail = (code, msg) => { console.error(msg); process.exit(code); };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// *words* become the foil italic; everything else is escaped.
const md = (s) => esc(s).replace(/\*([^*]+)\*/g, '<i class="foil">$1</i>');
const words = (s) => String(s ?? "").replace(/\*/g, "").trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const LAYOUTS = {
  title: { need: ["title"], opt: ["kicker", "subtitle", "sign"], ground: "evergreen" },
  bignumber: { need: ["number", "headline"], opt: ["kicker", "note"], ground: "cream" },
  list: { need: ["title", "items"], opt: ["kicker"], ground: "cream" },
  photo: { need: ["image", "title"], opt: ["kicker", "text", "caption", "credit", "fit"], ground: "cream" },
  photos: { need: ["title", "photos"], opt: ["kicker"], ground: "cream" },
  quote: { need: ["text"], opt: ["who", "kicker"], ground: "evergreen" },
  thanks: { need: ["title", "names"], opt: ["kicker"], ground: "cream" },
  timeline: { need: ["title", "items"], opt: ["kicker"], ground: "cream" },
  closing: { need: ["title"], opt: ["wish", "sign"], ground: "cream" },
};
const COMMON = ["layout", "ground", "art", "door", "label"];
const LIMITS = { title: 8, kicker: 8, subtitle: 24, sign: 6, headline: 12, note: 24, text: 32, caption: 8, credit: 6, who: 8, wish: 20, label: 3 };
const GROUNDS = ["cream", "evergreen", "brick"];
const DECK_KEYS = ["title", "kicker", "mark", "footer", "mode", "seed", "snow", "lang", "hint", "slides"];
// Latin, Greek and Cyrillic only: the bundled Bodoni and Geist have no CJK, Arabic, Hebrew, Indic or Thai glyphs.
const NON_LATIN = /[\u0590-\u08FF\u0900-\u0DFF\u0E00-\u0EFF\u1100-\u11FF\u3000-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF\uFF00-\uFFEF]/;
const IMG_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

function validate(d, base) {
  const e = [];
  if (!d || typeof d !== "object" || Array.isArray(d)) return ["deck.json must be an object"];
  for (const k of Object.keys(d)) if (!DECK_KEYS.includes(k)) e.push(`unknown deck field "${k}" (allowed: ${DECK_KEYS.join(", ")})`);
  const mode = d.mode ?? "advent";
  if (!["advent", "deck"].includes(mode)) e.push('mode must be "advent" (calendar and doors, the default) or "deck" (plain slides)');
  if (!d.title) e.push("title is required (the calendar heading, ≤ 8 words)");
  else if (words(d.title) > 8) e.push(`title has ${words(d.title)} words; keep it to 8`);
  if (d.kicker && words(d.kicker) > 8) e.push("kicker: keep it to 8 words");
  if (d.mark && words(d.mark) > 3) e.push("mark: a name or wordmark of at most 3 words");
  if (d.footer && words(d.footer) > 8) e.push("footer: keep it to 8 words");
  if (d.hint && words(d.hint) > 16) e.push("hint: keep it to 16 words");
  if (d.seed !== undefined && !Number.isInteger(d.seed)) e.push("seed must be a whole number");
  const max = mode === "advent" ? 12 : 20, min = mode === "advent" ? 1 : 2;
  if (!Array.isArray(d.slides) || d.slides.length < min || d.slides.length > max) return [...e, `slides must be a list of ${min} to ${max} slides in ${mode} mode`];
  const doors = new Set();
  const check = (at, k, v, lim) => { if (v !== undefined && words(v) > lim) e.push(`${at}: ${k} has ${words(v)} words; the limit is ${lim}`); };
  const img = (at, p) => {
    if (typeof p !== "string" || !p) return e.push(`${at}: image path is required`);
    const f = resolve(base, p);
    if (!existsSync(f)) e.push(`${at}: image not found: ${p}`);
    else if (!IMG_TYPES[extname(f).toLowerCase()]) e.push(`${at}: image must be .jpg, .png or .webp`);
  };
  d.slides.forEach((s, i) => {
    const L = LAYOUTS[s?.layout], at = `slide ${i + 1} (${s?.layout})`;
    if (!L) return e.push(`slide ${i + 1}: layout must be one of ${Object.keys(LAYOUTS).join(", ")}`);
    for (const k of Object.keys(s)) if (![...COMMON, ...L.need, ...L.opt].includes(k)) e.push(`${at}: unknown field "${k}" (allowed: ${[...L.need, ...L.opt, ...COMMON.slice(1)].join(", ")})`);
    for (const k of L.need) if (s[k] === undefined || s[k] === "" || (Array.isArray(s[k]) && !s[k].length)) e.push(`${at}: ${k} is required`);
    if (s.ground && !GROUNDS.includes(s.ground)) e.push(`${at}: ground must be cream, evergreen or brick`);
    const presets = PRESETS[s.layout];
    if (s.art && !presets.includes(s.art)) e.push(`${at}: art must be one of ${presets.join(", ")}`);
    if (s.door !== undefined) {
      if (!Number.isInteger(s.door) || s.door < 1 || s.door > 24) e.push(`${at}: door must be a number from 1 to 24`);
      else if (doors.has(s.door)) e.push(`${at}: door ${s.door} is used twice`);
      doors.add(s.door);
    }
    for (const [k, lim] of Object.entries(LIMITS)) if (typeof s[k] === "string" && k !== "number") check(at, k, s[k], s.layout === "closing" && k === "title" ? 6 : s.layout === "photo" || s.layout === "photos" || s.layout === "list" || s.layout === "timeline" ? (k === "title" ? 10 : lim) : lim);
    if (s.layout === "bignumber" && String(s.number ?? "").length > 5) e.push(`${at}: number must be at most 5 characters (e.g. "17", "2026", "98%")`);
    if (s.layout === "list") {
      if (!Array.isArray(s.items) || s.items.length < 2 || s.items.length > 7) e.push(`${at}: list needs 2 to 7 items`);
      else s.items.forEach((it, j) => {
        if (!it || typeof it.label !== "string") e.push(`${at}: item ${j + 1} needs a label`);
        else if (words(it.label) > 6) e.push(`${at}: item ${j + 1} label has ${words(it.label)} words; the limit is 6`);
        if (it && it.value !== undefined && String(it.value).length > 14) e.push(`${at}: item ${j + 1} value must be at most 14 characters`);
        for (const k of Object.keys(it || {})) if (!["label", "value"].includes(k)) e.push(`${at}: item ${j + 1} has unknown field "${k}"`);
      });
    }
    if (s.layout === "timeline") {
      if (!Array.isArray(s.items) || s.items.length < 2 || s.items.length > 6) e.push(`${at}: timeline needs 2 to 6 items`);
      else s.items.forEach((it, j) => {
        if (!it?.when || !it?.what) e.push(`${at}: item ${j + 1} needs when and what`);
        else { if (words(it.when) > 3) e.push(`${at}: item ${j + 1} when: at most 3 words`); if (words(it.what) > 10) e.push(`${at}: item ${j + 1} what: at most 10 words`); }
      });
    }
    if (s.layout === "thanks") {
      if (!Array.isArray(s.names) || s.names.length < 2 || s.names.length > 24) e.push(`${at}: names needs 2 to 24 entries`);
      else s.names.forEach((n, j) => {
        const name = typeof n === "string" ? n : n?.name;
        if (!name) e.push(`${at}: name ${j + 1} is empty`);
        else if (words(name) > 4) e.push(`${at}: name ${j + 1} has more than 4 words`);
        if (n && typeof n === "object" && n.role && words(n.role) > 4) e.push(`${at}: name ${j + 1} role: at most 4 words`);
      });
    }
    if (s.layout === "photo") { img(at, s.image); if (s.fit && !["cover", "contain"].includes(s.fit)) e.push(`${at}: fit must be cover or contain`); }
    if (s.layout === "photos") {
      if (!Array.isArray(s.photos) || s.photos.length < 2 || s.photos.length > 4) e.push(`${at}: photos needs 2 to 4 pictures`);
      else s.photos.forEach((p, j) => { img(`${at} photo ${j + 1}`, p?.image); if (p?.caption && words(p.caption) > 6) e.push(`${at}: photo ${j + 1} caption: at most 6 words`); if (p?.credit && words(p.credit) > 5) e.push(`${at}: photo ${j + 1} credit: at most 5 words`); });
    }
  });
  if (NON_LATIN.test(JSON.stringify(d))) e.push("this style's fonts cover Latin, Greek and Cyrillic text only; Chinese, Japanese, Korean, Arabic, Hebrew, Indic and Thai text won't render. Write the deck in a Latin-script language.");
  return e;
}

function prepareImage(src, outDir, n) {
  const ext = extname(src).toLowerCase();
  mkdirSync(join(outDir, "images"), { recursive: true });
  const dest = join(outDir, "images", `image-${String(n).padStart(2, "0")}${ext === ".jpeg" ? ".jpg" : ext}`);
  let done = false;
  for (const [cmd, args] of [["sips", ["-Z", "1600", src, "--out", dest]], ["ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", "scale='min(1600,iw)':'min(1600,ih)':force_original_aspect_ratio=decrease", dest]]]) {
    try { execFileSync(cmd, args, { stdio: "ignore", timeout: 60000 }); if (existsSync(dest) && statSync(dest).size > 0) { done = true; break; } } catch { /* tool missing: try the next */ }
  }
  if (!done) copyFileSync(src, dest);
  return `data:${IMG_TYPES[ext]};base64,${readFileSync(dest).toString("base64")}`;
}

/* ---------------- slides ---------------- */
const fitBox = (field, x, y, w, h, inner, cls = "") => `<div class="fit ${cls}" data-field="${field}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">${inner}</div>`;
const T = (tag, cls, field, max, min, html) => `<${tag} class="ink nosnow ${cls}" data-field="${field}" data-max="${max}" data-min="${min}">${html}</${tag}>`;
const kick = (s) => (s.kicker ? T("div", "kick", "kicker", 21, 16, esc(s.kicker)) : "");

function footer(d, s) {
  if (!d.mark && !d.footer) return "";
  return `<div class="foot ink nosnow" data-field="footer">${d.mark ? `<span class="wm">${esc(d.mark)}</span>` : ""}${d.mark && d.footer ? "<span>&ensp;·&ensp;</span>" : ""}${d.footer ? `<span>${esc(d.footer)}</span>` : ""}</div>`;
}

function slideBody(s, i, d, imgs) {
  const fx = s.art !== "none";
  switch (s.layout) {
    case "title": {
      const wide = s.art === "none" ? 1560 : s.art === "spray-low" ? 1180 : 1080;
      return fitBox("title", 160, 120, wide, 760, `${kick(s)}${T("h1", "h-title", "title", 176, 100, md(s.title))}${s.subtitle ? `<div class="rule"></div>${T("p", "sub", "subtitle", 40, 30, esc(s.subtitle))}` : ""}`, "col center")
        + `<div class="sig ink nosnow" data-field="sign">${d.mark ? `<span class="wm big">${esc(d.mark)}</span>` : ""}${s.sign ? `<span class="caps">${esc(s.sign)}</span>` : ""}</div>`;
    }
    case "bignumber":
      return fitBox("number", 100, 60, 860, 640, T("div", "num foil", "number", 640, 280, esc(s.number)), "col center nowrap")
        + fitBox("headline", 1010, 130, 800, 800, `${kick(s)}${T("h2", "h-2", "headline", 96, 58, md(s.headline))}${s.note ? T("p", "note", "note", 34, 26, esc(s.note)) : ""}`, "col center")
        + footer(d, s).replace('class="foot', 'style="left:1010px" class="foot');
    case "list":
      return fitBox("title", 150, 140, 720, s.art === "sprig-left" ? 560 : 760, `${kick(s)}${T("h2", "h-2", "title", 104, 60, md(s.title))}`, "col center")
        + fitBox("items", 980, 130, 800, 800, `<ul class="menu">${s.items.map((it) => `<li class="ink nosnow" data-field="items" data-max="42" data-min="28"><span class="lab">${esc(it.label)}</span>${it.value !== undefined ? `<span class="dots"></span><b>${esc(it.value)}</b>` : ""}</li>`).join("")}</ul>`, "col center")
        + footer(d, s).replace('class="foot', 'style="left:990px" class="foot');
    case "photo":
      return `<div class="mount" style="left:150px;top:170px;width:1000px;height:680px;transform:rotate(-1.4deg)"><div class="pic ${s.fit === "contain" ? "contain" : ""}" style="height:575px"><img src="${imgs[0]}" alt=""></div><div class="cap ink nosnow" data-field="caption"><span>${esc(s.caption ?? "")}</span><span>${esc(s.credit ?? "")}</span></div>${corners()}</div>`
        + fitBox("title", 1280, 236, 560, 690, `${kick(s)}${T("h2", "h-2", "title", 84, 54, md(s.title))}${s.text ? T("p", "note", "text", 31, 24, esc(s.text)) : ""}`, "col top")
        + footer(d, s).replace('class="foot', 'style="left:1290px" class="foot');
    case "photos": {
      const P = { 2: [[170, 352, 760, 620, -2], [990, 372, 760, 620, 1.6]], 3: [[150, 362, 520, 600, -2.2], [700, 344, 520, 600, 1.2], [1250, 374, 520, 600, -1]], 4: [[140, 384, 390, 560, -2], [560, 356, 390, 560, 1.5], [980, 390, 390, 560, -1.2], [1400, 364, 390, 560, 1.8]] }[s.photos.length];
      return fitBox("title", 150, 90, 1360, 220, `${kick(s)}${T("h2", "h-2", "title", 90, 56, md(s.title))}`, "col bottom")
        + s.photos.map((p, j) => { const [x, y, w, h, r] = P[j]; return `<div class="mount sm" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;transform:rotate(${r}deg)"><div class="pic" style="height:${h - 92}px"><img src="${imgs[j]}" alt=""></div><div class="cap ink nosnow" data-field="photo ${j + 1} caption"><span>${esc(p.caption ?? "")}</span><span>${esc(p.credit ?? "")}</span></div>${corners()}</div>`; }).join("");
    }
    case "quote":
      return fitBox("text", 260, 150, 1400, 700, `<div class="qmark foil">“</div>${T("blockquote", "qt", "text", 88, 50, esc(s.text))}${s.who ? T("div", "who", "who", 22, 17, esc(s.who)) : ""}`, "col center mid")
        + (s.kicker ? `<div class="qk ink nosnow kick" data-field="kicker">${esc(s.kicker)}</div>` : "");
    case "thanks": {
      const n = s.names.length, cols = n <= 6 ? 2 : n <= 12 ? 3 : 4;
      return fitBox("title", 150, 100, 1620, 230, `${kick(s)}${T("h2", "h-2", "title", 96, 60, md(s.title))}`, "col bottom mid")
        + fitBox("names", 200, 372, 1520, s.art === "corners" ? 420 : 560, `<ul class="names c${cols}">${s.names.map((x) => { const nm = typeof x === "string" ? x : x.name, role = typeof x === "string" ? "" : x.role; return `<li><span class="ink nosnow nm" data-field="names" data-max="62" data-min="30">${esc(nm)}</span>${role ? `<span class="ink nosnow role" data-field="names" data-max="18" data-min="13">${esc(role)}</span>` : ""}</li>`; }).join("")}</ul>`, "col center");
    }
    case "timeline":
      return fitBox("title", 150, 100, 1400, 280, `${kick(s)}${T("h2", "h-2", "title", 92, 58, md(s.title))}`, "col bottom")
        + `<div class="tline"></div>`
        + fitBox("items", 150, 470, 1620, s.art === "corners" ? 340 : 460, `<ol class="tl n${s.items.length}">${s.items.map((it) => `<li><span class="when ink nosnow" data-field="when" data-max="58" data-min="34">${esc(it.when)}</span><i class="dot"></i><span class="what ink nosnow" data-field="what" data-max="40" data-min="26">${esc(it.what)}</span></li>`).join("")}</ol>`, "col top");
    case "closing": {
      const wr = s.art === "wreath";
      const title = wr ? fitBox("title", 680, 330, 560, 300, T("h2", "h-close", "title", 118, 70, md(s.title)), "col center mid") : fitBox("title", 160, s.art === "star" ? 410 : 300, 1600, 330, T("h2", "h-close", "title", 170, 96, md(s.title)), "col center mid");
      const wish = s.wish ? fitBox("wish", 260, wr ? 850 : s.art === "star" ? 760 : 660, 1400, 80, T("p", "wish", "wish", 38, 28, esc(s.wish)), "col center mid") : "";
      const sig = `<div class="sig c ink nosnow" data-field="sign">${d.mark ? `<span class="wm">${esc(d.mark)}</span>` : ""}${s.sign ? `<span class="caps">${esc(s.sign)}</span>` : ""}</div>`;
      return title + wish + sig;
    }
  }
}
const corners = () => `<svg class="corner tl" viewBox="0 0 74 74"><path d="M0 0H74L0 74Z" fill="url(#foil)"/><path d="M8 8H52L8 52Z" fill="none" stroke="#5b4418" stroke-width=".8" opacity=".5"/></svg><svg class="corner br" viewBox="0 0 74 74"><path d="M0 0H74L0 74Z" fill="url(#foil)"/><path d="M8 8H52L8 52Z" fill="none" stroke="#5b4418" stroke-width=".8" opacity=".5"/></svg>`;

function slideHtml(s, i, d, imgs, seed) {
  const ground = s.ground ?? LAYOUTS[s.layout].ground;
  const preset = s.art ?? PRESETS[s.layout][0];
  const a = art(s.layout, preset, ground, seed + i * 101);
  // the page counter sits bottom right; when the art is drawn there, it moves to the top right
  const countTop = a.boxes.some((b) => 1790 < b[0] + b[2] && b[0] < 1866 && 1016 < b[1] + b[3] && b[1] < 1042);
  return `<section class="slide g-${ground} l-${s.layout}" data-i="${i}"${countTop ? ` data-count="top"` : ""}><svg class="art" viewBox="0 0 ${W} ${H}" data-preset="${preset}" data-boxes='${JSON.stringify(a.boxes)}'${a.ring ? ` data-ring='${JSON.stringify(a.ring)}'` : ""}>${a.svg}</svg>${slideBody({ ...s, art: preset }, i, d, imgs)}<div class="wash"></div></section>`;
}

/* ---------------- calendar ---------------- */
const TONE_INK = { cream: ["#1F3A2E", "#f6f0e3"], evergreen: ["#EEE6D2", "#22402f"], brick: ["#F3E6D2", "#9a4135"] };
function calendarHtml(d, doors) {
  const slideLabel = (k) => d.slides[k].label ?? "";
  const cells = doors.map((c, i) => {
    const { x, y, w, h } = c.px, live = c.slide >= 0, [ink, fill] = TONE_INK[c.tone];
    let front = `<div class="n foil${c.tone !== "cream" ? " lt" : ""} nosnow">${c.num}</div>`;
    if (live) front += `${slideLabel(c.slide) ? `<div class="lab nosnow">${esc(slideLabel(c.slide))}</div>` : ""}${c.num === 24 ? "" : '<div class="open nosnow">open</div>'}`;
    let deco = c.sprig ? doorSprig(ink, fill, w, h, i) : "";
    if (c.num === 24) deco += giftRibbon(w, h);
    if (deco) front += `<svg class="sprig" viewBox="0 0 ${F(w)} ${F(h)}">${deco}</svg>`;
    const back = live ? `<div class="face back"><svg viewBox="0 0 ${F(w)} ${F(h)}">${doorBack(w, h, c.num)}</svg></div><div class="edge"></div>` : "";
    return `<div class="cell${live ? " live" : ""} big${live && c.w === 2 ? "2" : ""}" data-i="${i}" style="left:${F(x)}px;top:${F(y)}px;width:${F(w)}px;height:${F(h)}px"><div class="well"><div class="glow"></div></div><div class="door t-${c.tone}"><div class="face front">${front}</div>${back}</div></div>`;
  }).join("");
  const hint = d.hint ?? "Click a door to open it · → skips ahead · Esc returns here";
  return `<div id="board" class="tex"><div class="frame"></div><div class="hint nosnow">${esc(hint)}</div><header>${d.mark ? `<div class="wm nosnow">${esc(d.mark)}</div>` : "<div></div>"}${fitBox("calendar title", 700, 0, 1094, 128, `${d.kicker ? `<div class="kick nosnow">${esc(d.kicker)}</div>` : ""}${T("h1", "cal-title", "calendar title", 84, 54, md(d.title))}`, "col bottom right")}</header><div id="grid">${cells}</div><svg class="strip" viewBox="0 0 ${W} ${H}">${forestStrip()}</svg><div id="dim"></div></div>`;
}

/* ---------------- styles ---------------- */
function css() {
  return `
@font-face{font-family:"Bodoni Moda";src:url(data:font/ttf;base64,${font("BodoniModa.ttf")}) format("truetype");font-weight:400 900;font-style:normal}
@font-face{font-family:"Bodoni Moda";src:url(data:font/ttf;base64,${font("BodoniModa-Italic.ttf")}) format("truetype");font-weight:400 900;font-style:italic}
@font-face{font-family:"Geist";src:url(data:font/ttf;base64,${font("Geist.ttf")}) format("truetype");font-weight:100 900}
:root{--green:#1F3A2E;--paper:#F4EEE1;--gold-d:#6E5221;--gold:#B8913F;--gold-l:#EBD79C;--sh:20%}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:#e9e2d2}
body{font-family:"Bodoni Moda",serif;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
#stage{position:absolute;width:${W}px;height:${H}px;transform-origin:0 0;overflow:hidden;background:var(--paper)}
.wm{font-family:Geist,sans-serif;font-weight:600;letter-spacing:-.035em;line-height:1}
.kick{font-family:Geist,sans-serif;font-weight:500;letter-spacing:.3em;text-transform:uppercase;line-height:1.3;color:var(--kick);margin-bottom:28px}
.caps{font-family:Geist,sans-serif;font-weight:500;font-size:19px;letter-spacing:.24em;text-transform:uppercase;color:var(--kick)}
.foil{background:linear-gradient(105deg,#6E5221 0%,#A9853A 20%,#EFDDA2 36%,#C9A24E 48%,#7C5D26 64%,#B9944A 80%,#E3CC8C 92%,#6E5221 100%);background-size:260% 100%;background-position:var(--sh) 0;-webkit-background-clip:text;background-clip:text;color:transparent;font-style:inherit}
i.foil{font-style:italic;font-weight:400;padding-right:.06em}
.foil{text-shadow:none!important}
.g-cream i.foil{filter:drop-shadow(0 1px 0 rgba(255,255,255,.7))}
.g-evergreen i.foil,.g-brick i.foil{filter:drop-shadow(0 -1px 0 rgba(0,0,0,.3))}
.g-cream i.foil{font-weight:500;background-image:linear-gradient(105deg,#6E5221 0%,#94702e 22%,#C9A65A 40%,#A9853A 55%,#6E5221 72%,#9c7834 88%,#6E5221 100%)}
.g-evergreen .foil,.g-brick .foil,.foil.lt{background-image:linear-gradient(105deg,#D4B266 0%,#EBD08A 18%,#FBF0C8 34%,#E6C877 48%,#CFAA5A 62%,#EFDA92 80%,#FAEDC0 90%,#D4B266 100%)}
.tex::after,.slide::after{content:"";position:absolute;inset:0;pointer-events:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='400'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' seed='7'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .45 0 0 0 0 .35 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='400' height='400' filter='url(%23n)'/%3E%3C/svg%3E");mix-blend-mode:multiply;opacity:.22}
.g-evergreen::after,.g-brick::after{mix-blend-mode:soft-light;opacity:.5}

/* calendar */
#board{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;background:radial-gradient(110% 90% at 45% 35%,#f8f3e8 0%,var(--paper) 55%,#e9e0cc 100%);--kick:var(--gold-d)}
#board .frame{position:absolute;inset:30px;border:1.5px solid #c9a24e;opacity:.75;pointer-events:none}
#board .frame::after{content:"";position:absolute;inset:6px;border:1px solid rgba(184,145,63,.45)}
#board header{position:absolute;left:127px;right:127px;top:70px;height:128px}
#board header .wm{position:absolute;left:0;bottom:6px;font-size:64px;color:var(--green)}
#board header .fit{left:auto!important;right:0}
#board .kick{font-size:18px;margin-bottom:8px}
.cal-title{font-weight:500;line-height:1;letter-spacing:-.02em;color:var(--green);font-variation-settings:"opsz" 96;white-space:nowrap}
#board .hint{position:absolute;left:131px;top:46px;font-family:Geist;font-size:15px;letter-spacing:.22em;text-transform:uppercase;color:rgba(31,58,46,.7);z-index:3}
#board svg.strip{position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;filter:drop-shadow(0 -2px 3px rgba(40,30,10,.12)) drop-shadow(0 6px 8px rgba(40,30,10,.18))}
#dim{position:absolute;inset:0;background:#2a2116;opacity:0;pointer-events:none;z-index:6}
.cell{position:absolute;perspective:1600px}
.well{position:absolute;inset:0;overflow:hidden;border-radius:2px;background:radial-gradient(70% 80% at 50% 60%,#fff3d6 0%,#f6d28f 40%,#c98a43 80%,#8a5523 100%);box-shadow:inset 0 0 0 1px rgba(80,55,20,.45),inset 0 8px 18px rgba(80,50,15,.45)}
.well > .slide{transform-origin:0 0}
.well > .slide > .wash{position:absolute;inset:0;background:radial-gradient(80% 90% at 50% 55%,rgba(255,226,160,.5),rgba(170,110,40,.45));mix-blend-mode:soft-light;z-index:20}
.door{position:absolute;inset:0;transform-origin:0 50%;transform-style:preserve-3d;transform:rotateY(var(--a,0deg))}
.face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;border-radius:2px;overflow:hidden}
.front{background:var(--bg);box-shadow:inset 0 1px 0 rgba(255,255,255,.35),inset 0 -1px 0 rgba(0,0,0,.18),0 1px 2px rgba(60,40,10,.18)}
.front::before{content:"";position:absolute;inset:6px;border:1.2px dashed var(--perf);border-radius:1px}
.t-evergreen{--bg:linear-gradient(155deg,#27473a,#1c3629);--perf:rgba(230,205,140,.32);--ink:#EEE6D2}
.t-cream{--bg:linear-gradient(155deg,#fdf9f0,#eee5d2);--perf:rgba(150,115,50,.35);--ink:#1F3A2E}
.t-brick{--bg:linear-gradient(155deg,#a6493c,#8d3a2f);--perf:rgba(240,210,160,.35);--ink:#F3E6D2}
.front .n{position:absolute;left:15px;top:10px;font-weight:700;font-size:46px;line-height:1;font-variation-settings:"opsz" 11;letter-spacing:0}
.t-cream .front .n{filter:drop-shadow(0 1px 0 rgba(255,255,255,.8))}
.t-evergreen .front .n,.t-brick .front .n{filter:drop-shadow(0 -1px 0 rgba(0,0,0,.3))}
.front svg.sprig{position:absolute;inset:0;width:100%;height:100%}
.cell.live .front{box-shadow:inset 0 1px 0 rgba(255,255,255,.35),0 1px 2px rgba(60,40,10,.2),5px 6px 12px rgba(60,40,10,.22)}
.cell.live .front::before{border:1.5px solid rgba(201,162,78,.9);inset:8px}
.cell.live .front::after{content:"";position:absolute;inset:13px;border:1px solid rgba(201,162,78,.75)}
.cell.live .front .n{font-size:118px;left:30px;top:16px;font-weight:700;font-variation-settings:"opsz" 28}
.cell.live.big2 .front .n{font-size:96px}
.cell.live .front .lab{position:absolute;left:34px;bottom:28px;font-family:Geist;font-size:15px;font-weight:500;letter-spacing:.26em;text-transform:uppercase;color:var(--ink);opacity:.85;white-space:nowrap}
.cell.live.big2 .front .lab{left:26px;bottom:24px;font-size:12px;letter-spacing:.18em}
.cell.live.big2 .front .open{display:none}
.cell.live .front .open{position:absolute;right:30px;bottom:24px;font-style:italic;font-size:28px;color:var(--ink);opacity:.75}
.cell.live{cursor:pointer}
.back{transform:rotateY(180deg);background:#f5eedf}
.back svg{position:absolute;inset:0;width:100%;height:100%}
.back::after{content:"";position:absolute;inset:0;background:radial-gradient(120% 90% at 100% 50%,rgba(255,210,130,.4),rgba(255,210,130,0) 70%);opacity:var(--glow,0)}
.edge{position:absolute;left:100%;top:0;width:5px;height:100%;transform-origin:0 50%;transform:rotateY(90deg);background:linear-gradient(180deg,#7C5D26,#E9D59A 30%,#B8913F 55%,#F1E0A6 75%,#7C5D26)}

/* slides */
#panes{position:absolute;inset:0;pointer-events:none}
.slide{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;overflow:hidden;visibility:hidden;color:var(--ink);background:var(--bg)}
.slide.show{visibility:visible}
.slide > .wash{position:absolute;inset:0;opacity:0;pointer-events:none}
.g-cream{--bg:radial-gradient(120% 100% at 40% 30%,${STOPS.cream[0]} 0%,${STOPS.cream[1]} 55%,${STOPS.cream[2]} 100%);--ink:#1F3A2E;--soft:#33493c;--kick:#6E5221;--rule:rgba(31,58,46,.18)}
.g-evergreen{--bg:radial-gradient(120% 90% at 30% 35%,${STOPS.evergreen[0]} 0%,${STOPS.evergreen[1]} 45%,${STOPS.evergreen[2]} 100%);--ink:#EEE6D2;--soft:#e2d9c2;--kick:#d8c992;--rule:rgba(238,230,210,.22)}
.g-brick{--bg:radial-gradient(120% 90% at 30% 35%,${STOPS.brick[0]} 0%,${STOPS.brick[1]} 45%,${STOPS.brick[2]} 100%);--ink:#F6EBDA;--soft:#f1e2cd;--kick:#F0D59A;--rule:rgba(246,235,218,.25)}
.g-cream .h-title,.g-cream .h-2,.g-cream .h-close{text-shadow:0 1px 0 rgba(255,255,255,.55)}
.g-evergreen .h-title,.g-brick .h-title,.g-evergreen .h-2,.g-brick .h-2,.g-evergreen .h-close,.g-brick .h-close{text-shadow:0 -1px 0 rgba(0,0,0,.3)}
svg.art{position:absolute;inset:0;width:${W}px;height:${H}px;pointer-events:none}
.fit{position:absolute;display:flex;flex-direction:column;overflow:hidden}
.fit.center{justify-content:center}.fit.top{justify-content:flex-start}.fit.bottom{justify-content:flex-end}.fit.mid{align-items:center;text-align:center}.fit.right{align-items:flex-end;text-align:right}
.fit.nowrap{white-space:nowrap}
.h-title{font-weight:500;line-height:.98;letter-spacing:-.025em;font-variation-settings:"opsz" 96;text-wrap:balance}
.h-2{font-weight:500;line-height:1.04;letter-spacing:-.02em;font-variation-settings:"opsz" 96;text-wrap:balance}
.h-close{font-weight:500;line-height:1.02;letter-spacing:-.02em;font-variation-settings:"opsz" 96;text-wrap:balance}
.rule{width:140px;height:2px;margin:44px 0 34px;flex:none;background:linear-gradient(90deg,var(--gold-d),var(--gold-l) 45%,var(--gold) 70%,var(--gold-d));background-size:200% 100%;background-position:var(--sh) 0}
.sub{font-style:italic;line-height:1.32;color:var(--soft);max-width:900px;text-wrap:balance}
.note{margin-top:34px;line-height:1.38;color:var(--soft);font-weight:500;text-wrap:pretty}
.sig{position:absolute;left:170px;bottom:90px;display:flex;align-items:baseline;gap:28px}
.sig .wm{font-size:40px;color:var(--ink)}.sig .wm.big{font-size:64px}
.sig.c{left:0;right:0;bottom:72px;justify-content:center}
.foot{position:absolute;left:150px;bottom:84px;white-space:nowrap;font-family:Geist;font-size:17px;letter-spacing:.22em;text-transform:uppercase;color:var(--soft);opacity:.85;display:flex;align-items:baseline}
.foot .wm{font-size:26px;letter-spacing:-.035em;text-transform:none;color:var(--ink)}
.num{font-weight:500;line-height:.92;letter-spacing:-.06em;font-variation-settings:"opsz" 96;filter:drop-shadow(0 1px 0 rgba(255,255,255,.5))}
.g-evergreen .num,.g-brick .num{filter:drop-shadow(0 -1px 0 rgba(0,0,0,.35))}
.menu{list-style:none;width:100%}
.menu li{display:flex;align-items:baseline;line-height:1.15;padding:.42em 0;border-bottom:1px solid var(--rule)}
.menu li:first-child{border-top:1px solid var(--rule)}
.menu .lab{font-style:italic}
.menu .dots{flex:1;min-width:40px;margin:0 16px;border-bottom:2px dotted var(--rule);transform:translateY(-.2em)}
.menu b{font-weight:500;font-size:1.08em;white-space:nowrap}
.mount{position:absolute;background:#fbf8f0;padding:40px 40px 0;box-shadow:0 1px 1px rgba(40,30,10,.12),0 14px 30px -12px rgba(40,30,10,.28),0 40px 80px -40px rgba(40,30,10,.3)}
.mount.sm{padding:24px 24px 0}
.mount .pic{width:100%;overflow:hidden;background:#efe9dc}
.mount .pic img{display:block;width:100%;height:100%;object-fit:cover}
.mount .pic.contain img{object-fit:contain}
.mount .cap{font-family:Geist;font-size:15px;letter-spacing:.16em;text-transform:uppercase;color:#8b8a7c;margin-top:16px;display:flex;justify-content:space-between;gap:20px;white-space:nowrap;overflow:hidden}
.mount.sm .cap{font-size:13px;letter-spacing:.12em;margin-top:14px}
.mount .corner{position:absolute;width:74px;height:74px}.mount .corner.tl{left:-14px;top:-14px}.mount .corner.br{right:-14px;bottom:-14px;transform:rotate(180deg)}
.mount.sm .corner{width:54px;height:54px}
.qmark{font-size:300px;line-height:.7;height:150px;font-weight:800;font-variation-settings:"opsz" 6}
.qt{font-style:italic;line-height:1.18;letter-spacing:-.01em;text-wrap:balance;max-width:1300px}
.who{margin-top:40px;font-family:Geist;font-weight:500;letter-spacing:.24em;text-transform:uppercase;color:var(--kick)}
.qk{position:absolute;left:0;right:0;top:110px;text-align:center;font-size:19px}
.names{list-style:none;display:grid;column-gap:60px;row-gap:22px;width:100%;text-align:center}
.names.c2{grid-template-columns:repeat(2,1fr)}.names.c3{grid-template-columns:repeat(3,1fr)}.names.c4{grid-template-columns:repeat(4,1fr)}
.names li{display:flex;flex-direction:column;align-items:center;gap:6px}
.names .nm{font-style:italic;line-height:1.15}
.names .role{font-family:Geist;font-weight:500;letter-spacing:.2em;text-transform:uppercase;color:var(--kick)}
.tline{position:absolute;left:170px;right:150px;top:603px;height:2px;background:linear-gradient(90deg,var(--gold-d),var(--gold-l) 45%,var(--gold) 70%,var(--gold-d));background-size:200% 100%;background-position:var(--sh) 0}
.tl{list-style:none;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;column-gap:40px;width:100%}
.tl li{display:flex;flex-direction:column;align-items:flex-start;position:relative}
.tl .when{font-style:italic;line-height:1.1;height:122px;display:flex;align-items:flex-end;padding-bottom:22px;color:var(--ink)}
.tl .dot{width:22px;height:22px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#F6E8B8,#C9A24E 50%,#7C5D26);box-shadow:0 1px 2px rgba(0,0,0,.3);margin:-12px 0 0 0}
.tl .what{margin-top:26px;line-height:1.3;color:var(--soft)}
.wish{font-style:italic;color:var(--soft)}
#snow{position:absolute;inset:0;width:${W}px;height:${H}px;pointer-events:none;z-index:30}
#count{position:absolute;right:56px;bottom:40px;z-index:31;font-family:Geist;font-size:15px;letter-spacing:.2em;color:${COUNTER.cream}}
${Object.entries(COUNTER).map(([g, c]) => `#count.on-${g}{color:${c}}`).join("")}
#count.top{bottom:auto;top:40px}
@page{size:${W}px ${H}px;margin:0}
@media print{
  html,body{width:${W}px;height:auto;overflow:visible;background:none}
  #stage{position:static!important;transform:none!important;width:${W}px;height:auto;overflow:visible}
  #board{position:relative!important;transform:none!important;visibility:visible!important;opacity:1!important;break-after:page;page-break-after:always}
  #dim,#count,#snow,.tex::after,.slide::after{display:none!important}
  #panes{position:static}
  .slide{position:relative!important;transform:none!important;visibility:visible!important;opacity:1!important;break-after:page;page-break-after:always;-webkit-mask-image:none!important;mask-image:none!important}
  .door{transform:none!important}.back,.edge{display:none!important}
  .foil{background:none!important;color:#B48B3C!important;-webkit-text-fill-color:#B48B3C!important}
  .g-evergreen .foil,.g-brick .foil,.foil.lt{color:#DCC07A!important;-webkit-text-fill-color:#DCC07A!important}
  *{animation:none!important;transition:none!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
}`;
}

const DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="foil" x1="0" y1="0" x2="1" y2="1" spreadMethod="reflect"><stop offset="0" stop-color="#6E5221"/><stop offset=".22" stop-color="#B08A3C"/><stop offset=".42" stop-color="#F1E0A6"/><stop offset=".55" stop-color="#C79F4C"/><stop offset=".8" stop-color="#7C5D26"/><stop offset="1" stop-color="#A9853A"/></linearGradient>
<pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(38)"><line x1="0" y1="0" x2="0" y2="5" stroke="#4f3a14" stroke-width="1.1" opacity=".55"/></pattern>
<pattern id="engr" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="7" stroke="#1F3A2E" stroke-width=".8" opacity=".13"/></pattern>
<radialGradient id="halo"><stop offset="0" stop-color="#F6D896" stop-opacity=".55"/><stop offset=".45" stop-color="#F6D896" stop-opacity=".16"/><stop offset="1" stop-color="#F6D896" stop-opacity="0"/></radialGradient>
</defs></svg>`;

function deckHtml(d, imgs, doors) {
  const seed = d.seed ?? 2026, advent = (d.mode ?? "advent") === "advent";
  const cfg = { mode: advent ? "advent" : "deck", seed, snow: d.snow !== false, doors: advent ? doors.map((c) => ({ slide: c.slide, num: c.num, px: c.px })) : [] };
  return `<!doctype html><html lang="${esc(d.lang ?? "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(String(d.title).replace(/\*/g, ""))}</title><style>${css()}</style></head><body>${DEFS}<div id="stage">${advent ? calendarHtml(d, doors) : ""}<div id="panes">${d.slides.map((s, i) => slideHtml(s, i, d, imgs[i], seed)).join("")}</div><canvas id="snow" width="${W}" height="${H}"></canvas><div id="count"></div></div><script>window.DECK=${JSON.stringify(cfg).replace(/</g, "\\u003c")};</script><script>${RUNTIME}</script></body></html>`;
}

/* ---------------- export ---------------- */
function findChrome() {
  return [process.env.CHROME_PATH, "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/Applications/Chromium.app/Contents/MacOS/Chromium", "/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"].filter(Boolean).find((p) => existsSync(p)) ?? null;
}
function findFfmpeg() {
  for (const p of ["ffmpeg", "/opt/homebrew/bin/ffmpeg", "/usr/local/bin/ffmpeg", "/usr/bin/ffmpeg"]) {
    try { execFileSync(p, ["-version"], { stdio: "ignore", timeout: 20000 }); return p; } catch { /* not here */ }
  }
  return null;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One headless Chrome, driven over the DevTools protocol on a private pipe (no ports, no network).
async function withChrome(chrome, profile, fn) {
  const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--force-device-scale-factor=1", `--user-data-dir=${profile}`, "--remote-debugging-pipe", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: true });
  // detached (above): Chrome leads its own process group, so it and every helper (GPU, renderer)
  // end together. Ctrl-C no longer reaches that group, so end it on exit, SIGINT and SIGTERM here,
  // then let the signal stop the script as before.
  const hardKill = () => { try { process.kill(-proc.pid, "SIGKILL"); } catch { /* gone */ } };
  const onSignal = (sig) => { hardKill(); if (process.listenerCount(sig) === 0) process.kill(process.pid, sig); };
  process.once("exit", hardKill);
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  const out = proc.stdio[3], inp = proc.stdio[4];
  let buf = Buffer.alloc(0), seq = 0, dead = null;
  const waiting = new Map();
  const die = (why) => { dead = why; for (const w of waiting.values()) w.reject(new Error(why)); waiting.clear(); };
  proc.on("exit", () => die("Chrome exited"));
  proc.on("error", (e) => die(e.message));
  inp.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    let z;
    while ((z = buf.indexOf(0)) >= 0) {
      const msg = JSON.parse(buf.subarray(0, z).toString("utf8"));
      buf = buf.subarray(z + 1);
      const w = msg.id && waiting.get(msg.id);
      if (w) { waiting.delete(msg.id); clearTimeout(w.t); if (msg.error) w.reject(new Error(msg.error.message)); else w.resolve(msg.result); }
    }
  });
  const send = (method, params = {}, sessionId, ms = 120000) => new Promise((res, rej) => {
    if (dead) return rej(new Error(dead));
    const id = ++seq, t = setTimeout(() => { waiting.delete(id); rej(new Error(`${method} timed out`)); }, ms);
    waiting.set(id, { resolve: res, reject: rej, t });
    out.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
  });
  try {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const page = (m, p, ms) => send(m, p, sessionId, ms);
    const value = async (expression) => (await page("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
    await page("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    const open = async (u) => {
      await page("Page.navigate", { url: u });
      const until = Date.now() + 120000;
      while ((await value("document.body && document.body.dataset.ready")) !== "1") {
        if (Date.now() > until) throw new Error("the deck didn't finish laying out");
        await sleep(150);
      }
    };
    const settle = () => value("new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(r, 40); }); }); })");
    const shot = async (file, format = "png") => writeFileSync(file, Buffer.from((await page("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality: 92 } : {}) })).data, "base64"));
    return await fn({ page, value, open, settle, shot });
  } finally {
    await send("Browser.close", {}, undefined, 10000).catch(() => {});
    if (proc.exitCode === null) await new Promise((r) => { const t = setTimeout(() => { hardKill(); r(); }, 5000); proc.once("exit", () => { clearTimeout(t); r(); }); try { process.kill(-proc.pid, "SIGTERM"); } catch { r(); } });
    // any helper still running goes with the group
    hardKill(); process.off("exit", hardKill); process.off("SIGINT", onSignal); process.off("SIGTERM", onSignal);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const noExport = args.includes("--no-export"), wantVideo = args.includes("--video");
  const [input, out] = args.filter((a) => !a.startsWith("--"));
  if (!input || !out) fail(1, "usage: node build.mjs <deck.json> <output folder> [--no-export] [--video]");
  let d;
  try { d = JSON.parse(readFileSync(input, "utf8")); } catch (e) { fail(1, `cannot read ${input}: ${e.message}`); }
  const base = dirname(resolve(input));
  const errors = validate(d, base);
  if (errors.length) fail(1, `deck.json has problems:\n- ${errors.join("\n- ")}`);
  const advent = (d.mode ?? "advent") === "advent";

  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  let n = 0;
  const imgs = d.slides.map((s) => (s.layout === "photo" ? [prepareImage(resolve(base, s.image), outDir, ++n)] : s.layout === "photos" ? s.photos.map((p) => prepareImage(resolve(base, p.image), outDir, ++n)) : []));
  let doors = [];
  if (advent) {
    try { doors = layoutCalendar(d.slides, d.seed ?? 2026); } catch (e) { fail(1, `${e.message}; try another seed`); }
  }
  const htmlPath = join(outDir, "deck.html");
  writeFileSync(htmlPath, deckHtml(d, imgs, doors));
  console.log(`deck.html (${d.slides.length} slides, ${advent ? "advent calendar" : "plain deck"}, ${(statSync(htmlPath).size / 1048576).toFixed(1)} MB)`);
  if (advent) console.log(`doors: ${doors.filter((c) => c.slide >= 0).sort((a, b) => a.slide - b.slide).map((c) => `slide ${c.slide + 1} → door ${c.num}`).join(", ")}`);
  if (noExport) return;

  const chrome = findChrome();
  if (!chrome) fail(2, "deck.html is ready, but the fit check and the PNG, PDF and video export need Google Chrome or Chromium. Install Chrome from https://www.google.com/chrome/ or set CHROME_PATH, then run again.");
  const url = pathToFileURL(htmlPath).href;
  const profile = join(outDir, ".chrome-profile");
  mkdirSync(join(outDir, "slides"), { recursive: true });
  let over = [], touch = [];
  try {
    await withChrome(chrome, profile, async ({ page, value, open, settle, shot }) => {
      await open(`${url}?still#1`);
      over = String((await value("document.body.dataset.overflow")) ?? "").split("|").filter(Boolean);
      touch = String((await value("document.body.dataset.collide")) ?? "").split("|").filter(Boolean);
      console.log(over.length || touch.length ? `fit check: ${over.length + touch.length} problem(s), listed below` : "fit check: every text block fits and no art touches text");
      for (let i = 1; i <= d.slides.length; i++) {
        await value(`location.hash = "#${i}"; true`);
        await settle();
        await shot(join(outDir, "slides", `slide-${String(i).padStart(2, "0")}.png`));
      }
      console.log(`slides/slide-01.png … slide-${String(d.slides.length).padStart(2, "0")}.png`);
      if (advent) { await value(`location.hash = "#0"; true`); await settle(); await shot(join(outDir, "calendar.png")); console.log("calendar.png"); }
      try {
        await open(`${url}?still&snow=0`);
        const pdf = await page("Page.printToPDF", { preferCSSPageSize: true, printBackground: true }, 240000);
        writeFileSync(join(outDir, "deck.pdf"), Buffer.from(pdf.data, "base64"));
        console.log(`deck.pdf (${advent ? "calendar + " : ""}${d.slides.length} slides)`);
      } catch { console.log("note: the PDF export failed; deck.html and the PNGs are fine"); }
      if (wantVideo) {
        const ff = findFfmpeg();
        if (!ff) { console.log("note: --video needs FFmpeg (https://ffmpeg.org); skipped walkthrough.mp4. Everything else is ready."); return; }
        const frames = join(outDir, ".frames");
        rmSync(frames, { recursive: true, force: true });
        mkdirSync(frames, { recursive: true });
        await open(`${url}?t=0`);
        const len = await value("scriptLength()"), fps = 30, N = Math.round(len * fps);
        console.log(`walkthrough: rendering ${N} frames (${len.toFixed(1)} s) from the deck's clock…`);
        for (let f = 0; f < N; f++) {
          await value(`seek(${(f / fps).toFixed(4)}); true`);
          await settle();
          await shot(join(frames, `f${String(f).padStart(4, "0")}.jpg`), "jpeg");
        }
        execFileSync(ff, ["-v", "error", "-y", "-framerate", String(fps), "-i", join(frames, "f%04d.jpg"), "-c:v", "libx264", "-preset", "slow", "-crf", "24", "-pix_fmt", "yuv420p", "-movflags", "+faststart", join(outDir, "walkthrough.mp4")], { stdio: "ignore", timeout: 600000 });
        rmSync(frames, { recursive: true, force: true });
        console.log(`walkthrough.mp4 (${(statSync(join(outDir, "walkthrough.mp4")).size / 1048576).toFixed(1)} MB)`);
      }
    });
  } catch (e) {
    fail(2, `deck.html is ready, but Chrome couldn't export (${e.message}). Run the same command again; if it keeps failing, close other Chrome windows or set CHROME_PATH.`);
  } finally {
    rmSync(profile, { recursive: true, force: true });
  }
  if (over.length || touch.length) {
    const lines = [...over.map((o) => `${o} doesn't fit even at the smallest readable size: shorten it`), ...touch.map((t) => `${t}: shorten the text or set "art" to another preset for this layout (${"see SKILL.md"})`)];
    fail(3, `Fix these and run again:\n- ${lines.join("\n- ")}`);
  }
  console.log(`Done: ${outDir}`);
}

main();
