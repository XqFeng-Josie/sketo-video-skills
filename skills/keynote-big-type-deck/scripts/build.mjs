#!/usr/bin/env node
// Build a keynote big-type talk deck from deck.json.
//
//   node build.mjs <deck.json> <output folder> [--no-export]
//
// Writes deck.html (one self-contained file: fonts and images embedded, works offline, presenter
// view with speaker notes on P, a synced second window on W), then, using local headless Chrome,
// checks that every phrase fits at a readable size and exports slides/slide-NN.png,
// presenter.png and deck.pdf. No network, no npm packages; writes only to the output folder.
// Exit codes: 0 ok, 1 bad input, 2 Chrome missing (deck.html is still written),
// 3 text that only fits below the readable minimum (shorten it and run again).

import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolvePalette } from "./palette.mjs";

const W = 1920;
const H = 1080;
const HERE = dirname(fileURLToPath(import.meta.url));
const font = (f) => readFileSync(resolve(HERE, "../assets/fonts", f)).toString("base64");

const LAYOUTS = ["title", "statement", "stack", "number", "quote", "image", "photo", "command", "closing"];
const DEFAULT_GROUND = { title: "dark", statement: "dark", stack: "dark", number: "dark", quote: "paper", image: "paper", photo: "dark", command: "paper", closing: "paper" };
// Field limits: [required, max words] (or max characters where noted).
const FIELDS = {
  title: { text: [1, 10], kicker: [0, 8], byline: [0, 10], aside: [0, 12] },
  statement: { text: [1, 14], detail: [0, 16] },
  stack: { note: [0, 32], tag: [0, 4] },
  number: { number: [1, 0], text: [1, 12], source: [0, 14] },
  quote: { text: [1, 32], who: [0, 10] },
  image: { text: [1, 10], image: [1, 0], caption: [0, 30], credit: [0, 8] },
  photo: { text: [0, 8], image: [1, 0], credit: [0, 8] },
  command: { text: [1, 8], note: [0, 14] },
  closing: { big: [1, 0], text: [0, 10], left: [0, 8], right: [0, 8] },
};
const COMMON = ["layout", "ground", "section", "notes", "cue"];
const EXTRA = { stack: ["items"], command: ["lines"], statement: ["align"] };
const NON_LATIN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Thai}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}]/u;
const IMG_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif" };

function fail(code, msg) {
  console.error(msg);
  process.exit(code);
}

function findChrome() {
  return (
    [
      process.env.CHROME_PATH,
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
      "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    ]
      .filter(Boolean)
      .find((p) => existsSync(p)) ?? null
  );
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const plain = (s) => String(s ?? "").replace(/[*~{}]/g, "");
const words = (s) => plain(s).trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

// Typographer's quotes, dashes and ellipses.
function smart(s) {
  return String(s ?? "")
    .replace(/\.\.\./g, "\u2026")
    .replace(/ -- | - /g, " \u2014 ")
    .replace(/--/g, "\u2014")
    .replace(/(^|[\s(\[{\u2014*~])"/g, "$1\u201C")
    .replace(/"/g, "\u201D")
    .replace(/(^|[\s(\[{\u2014*~])'/g, "$1\u2018")
    .replace(/'/g, "\u2019");
}

// Phrase markup: *serif italic*, ~muted~, {accent with a painted underline}, and \n for a forced
// line break. Returns tokens for the in-browser line breaker, or an error string.
function tokens(src) {
  const s = smart(src);
  const out = [];
  let it = false, mu = false, group = null, word = "", wordCls = "";
  const cls = () => [it && "it", mu && "mu"].filter(Boolean).join(" ");
  const flush = () => {
    if (!word) return;
    const t = { t: word, c: wordCls };
    (group ? group.g : out).push(t);
    word = "";
  };
  for (const ch of s) {
    if (ch === "*") { flush(); it = !it; continue; }
    if (ch === "~") { flush(); mu = !mu; continue; }
    if (ch === "{") { if (group) return "nested { }"; flush(); group = { g: [], c: "acc" }; continue; }
    if (ch === "}") { if (!group) return "a } without its {"; flush(); if (!group.g.length) return "empty { }"; out.push(group); group = null; continue; }
    if (ch === "\n") { flush(); if (group) return "a line break inside { }"; out.push({ br: 1 }); continue; }
    if (/\s/.test(ch)) { flush(); continue; }
    if (!word) wordCls = cls();
    word += ch;
  }
  flush();
  if (it) return "an unclosed *";
  if (mu) return "an unclosed ~";
  if (group) return "an unclosed {";
  if (!out.some((t) => t.t || t.g)) return "no words";
  return out;
}

function validate(d, base) {
  const e = [];
  if (!d || typeof d !== "object") return ["deck.json must be an object"];
  if (!d.title || typeof d.title !== "string") e.push("title is required (the talk's name, used for the window title and the presenter view)");
  if (d.accent && !/^#[0-9a-fA-F]{6}$/.test(d.accent)) e.push("accent must be a hex colour like #1444DF");
  if (d.minutes !== undefined && !(Number.isFinite(d.minutes) && d.minutes >= 1 && d.minutes <= 240)) e.push("minutes must be a number from 1 to 240 (the talk length, for the presenter timer)");
  if (d.mark !== undefined && (typeof d.mark !== "string" || words(d.mark) > 4)) e.push("mark must be at most 4 words (a small running name in the top-left corner)");
  if (!Array.isArray(d.slides) || d.slides.length < 3 || d.slides.length > 40) return [...e, "slides must be a list of 3 to 40 slides"];
  const checkText = (at, k, v, max) => {
    if (typeof v !== "string") return e.push(`${at}: ${k} must be text`);
    if (NON_LATIN.test(v)) e.push(`${at}: ${k} uses a script this style's fonts don't cover; it supports Latin-script languages only`);
    if (max && words(v) > max) e.push(`${at}: ${k} has ${words(v)} words; the limit is ${max}. Shorten it (detail belongs in notes)`);
  };
  d.slides.forEach((s, i) => {
    const at = `slide ${i + 1}${s && s.layout ? ` (${s.layout})` : ""}`;
    if (!s || typeof s !== "object") return e.push(`slide ${i + 1}: must be an object`);
    if (!LAYOUTS.includes(s.layout)) return e.push(`slide ${i + 1}: layout must be one of ${LAYOUTS.join(", ")}`);
    const spec = FIELDS[s.layout];
    for (const k of Object.keys(s)) if (!COMMON.includes(k) && !(k in spec) && !(EXTRA[s.layout] ?? []).includes(k)) e.push(`${at}: unknown field "${k}"`);
    for (const [k, [req, max]] of Object.entries(spec)) {
      if (s[k] === undefined || s[k] === "") { if (req) e.push(`${at}: ${k} is required`); continue; }
      checkText(at, k, s[k], max);
    }
    for (const k of ["text", "big", "number"]) {
      if (typeof s[k] !== "string" || !(k in spec)) continue;
      const t = tokens(s[k]);
      if (typeof t === "string") e.push(`${at}: ${k} markup problem: ${t}`);
      else if (t.filter((x) => x.g).length > 1) e.push(`${at}: ${k} may have only one {accent} group`);
    }
    if (s.align !== undefined && !["top", "middle", "bottom"].includes(s.align)) e.push(`${at}: align must be "top", "middle" or "bottom"`);
    if (s.ground !== undefined && !["dark", "paper"].includes(s.ground)) e.push(`${at}: ground must be "dark" or "paper"`);
    if (s.section !== undefined) checkText(at, "section", s.section, 4);
    if (s.notes !== undefined) checkText(at, "notes", s.notes, 170);
    if (s.cue !== undefined) checkText(at, "cue", s.cue, 24);
    if (s.layout === "number" && typeof s.number === "string" && plain(s.number).length > 7) e.push(`${at}: number must be at most 7 characters (e.g. "42%", "3.2×", "$4M")`);
    if (s.layout === "closing" && typeof s.big === "string" && (plain(s.big).length > 14 || /\s/.test(plain(s.big).trim()))) e.push(`${at}: big must be one word or name of at most 14 characters (a name, a URL, a handle)`);
    if (s.layout === "stack") {
      if (!Array.isArray(s.items) || s.items.length < 2 || s.items.length > 4) e.push(`${at}: items must be 2 to 4 short phrases`);
      else s.items.forEach((t, k) => {
        checkText(at, `items[${k}]`, t, 3);
        const tk = typeof t === "string" ? tokens(t) : "not text";
        if (typeof tk === "string") e.push(`${at}: items[${k}] markup problem: ${tk}`);
        else if (tk.some((x) => x.br)) e.push(`${at}: items[${k}] can't contain a line break`);
      });
      if (s.tag && !s.note) e.push(`${at}: tag goes with a note`);
    }
    if (s.layout === "command") {
      if (!Array.isArray(s.lines) || s.lines.length < 1 || s.lines.length > 4) e.push(`${at}: lines must be 1 to 4 lines of code or commands`);
      else s.lines.forEach((t, k) => {
        if (typeof t !== "string") e.push(`${at}: lines[${k}] must be text`);
        else if (t.length > 72) e.push(`${at}: lines[${k}] is ${t.length} characters; the limit is 72`);
      });
    }
    if (s.layout === "image" || s.layout === "photo") {
      if (typeof s.image === "string") {
        const p = resolve(base, s.image);
        if (!existsSync(p) || !statSync(p).isFile()) e.push(`${at}: image not found: ${s.image} (paths are relative to deck.json)`);
        else if (!IMG_TYPES[extname(p).toLowerCase()]) e.push(`${at}: image must be .jpg, .png, .webp or .gif`);
        else {
          const wh = imageSize(p);
          if (wh && wh[0] > 0 && wh[1] > 0) {
            const r = wh[0] / wh[1];
            if (r < 0.45 || r > 4.5) e.push(`${at}: ${s.image} is ${wh[0]}\u00D7${wh[1]}, too ${r < 1 ? "tall" : "wide"} to read on a slide. Use a crop between 1:2 and 4:1 (a full-page screenshot won't work; crop the part that matters)`);
            else if (s.layout === "photo" && r < 1.1) e.push(`${at}: photo needs a landscape image (it fills the slide); ${s.image} is ${wh[0]}\u00D7${wh[1]}. Use the image layout for portrait pictures`);
            else if (Math.max(...wh) < 800) console.warn(`note: ${s.image} is only ${wh[0]}\u00D7${wh[1]}; it may look soft on a projector`);
          }
        }
      }
    }
  });
  return e;
}

// Width and height from a PNG, JPEG, GIF or WebP header (null if unknown).
function imageSize(file) {
  const b = readFileSync(file);
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)];
  if (b.length > 10 && b.toString("ascii", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8)];
  if (b.length > 30 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") {
    const kind = b.toString("ascii", 12, 16);
    if (kind === "VP8X") return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
    if (kind === "VP8 ") return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
    if (kind === "VP8L") { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  }
  if (b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue; }
      const m = b[i + 1], len = b.readUInt16BE(i + 2);
      if (m >= 0xc0 && m <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(m)) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
      i += 2 + len;
    }
  }
  return null;
}

// Copy and downscale an image into <out>/images, then return it as a data URI to embed.
function prepareImage(src, outDir, n) {
  const ext = extname(src).toLowerCase();
  mkdirSync(join(outDir, "images"), { recursive: true });
  const dest = join(outDir, "images", `image-${String(n).padStart(2, "0")}${ext === ".jpeg" ? ".jpg" : ext}`);
  let done = false;
  if (ext !== ".gif") {
    for (const [cmd, args] of [
      ["sips", ["-Z", "1920", src, "--out", dest]],
      ["ffmpeg", ["-v", "error", "-y", "-i", src, "-vf", "scale='min(1920,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease", ...(ext === ".png" ? [] : ["-q:v", "3"]), dest]],
    ]) {
      try {
        execFileSync(cmd, args, { stdio: "ignore", timeout: 60000 });
        if (existsSync(dest) && statSync(dest).size > 0) { done = true; break; }
      } catch {
        // tool missing or failed: try the next one
      }
    }
  }
  if (!done) copyFileSync(src, dest);
  const size = statSync(dest).size;
  if (size > 4 * 1024 * 1024) console.warn(`note: ${basename(src)} is still ${(size / 1048576).toFixed(1)} MB after copying; deck.html will be large`);
  return `data:${IMG_TYPES[ext]};base64,${readFileSync(dest).toString("base64")}`;
}

// A phrase box: the browser picks the line breaks and the largest size that fits.
function phrase(src, cls, { max, min, lh = 0.9, lines = 4, align = "top", field = "text", fixed = false }) {
  return `<div class="ph ${cls}"${fixed ? ' data-fixed="1"' : ""} data-tokens="${esc(JSON.stringify(tokens(src)))}" data-max="${max}" data-min="${min}" data-lh="${lh}" data-lines="${lines}" data-align="${align}" data-field="${field}"></div>`;
}

const BRUSH = `<svg class="brush" viewBox="0 0 600 60" preserveAspectRatio="none" aria-hidden="true"><path d="M8 36 C 120 22, 260 30, 380 25 S 560 19, 594 29 L 590 43 C 470 39, 330 45, 200 47 S 40 51, 10 49 Z" filter="url(#rough)"/></svg>`;

function slideHtml(s, i, d, img) {
  const ground = s.ground ?? DEFAULT_GROUND[s.layout];
  const chrome = s.layout === "photo" ? "" : `<div class="chrome"><span class="mark">${esc(d.mark ?? "")}</span><span class="sec">${esc(smart(s.kicker && s.layout === "title" ? s.kicker : s.section ?? ""))}</span></div>`;
  let body = "";
  switch (s.layout) {
    case "title":
      body = phrase(s.text, "b-title", { max: 250, min: 120, align: "bottom" }) +
        ((s.byline || s.aside) ? `<div class="foot reveal"><span class="byline">${esc(smart(s.byline ?? ""))}</span><span class="aside">${esc(smart(s.aside ?? ""))}</span></div>` : "");
      break;
    case "statement":
      body = phrase(s.text, s.detail ? "b-stmt with-detail" : "b-stmt", { max: 330, min: 120, align: s.align ?? (s.detail ? "bottom" : "middle") }) +
        (s.detail ? `<p class="detail reveal" data-fitline="detail">${esc(smart(s.detail))}</p>` : "");
      break;
    case "stack": {
      const auto = !s.items.some((t) => /[*~{}]/.test(t));
      const items = s.items.map((t, k) => (auto ? (k === s.items.length - 1 ? `*${t}*` : `~${t}~`) : t));
      body = phrase(items.join("\n"), s.note ? "b-stack narrow" : "b-stack", { max: 300, min: 130, lh: 0.86, lines: 4, align: "middle", field: "items", fixed: true }) +
        (s.note ? `<div class="side reveal" data-fitbox="note">${s.tag ? `<span class="tag">${esc(smart(s.tag))}</span>` : ""}<p>${esc(smart(s.note))}</p></div>` : "");
      break;
    }
    case "number":
      body = phrase(s.number, "b-num", { max: 560, min: 240, lh: 0.84, lines: 1, align: "bottom", field: "number" }) +
        phrase(s.text, "b-numtext", { max: 120, min: 60, lh: 0.96, lines: 2, align: "top" }) +
        (s.source ? `<p class="source reveal" data-fitline="source">${esc(smart(s.source))}</p>` : "");
      break;
    case "quote":
      body = phrase(`\u201C${plain(s.text).replace(/^["\u201C]|["\u201D]$/g, "")}\u201D`, "b-quote", { max: 150, min: 64, lh: 1.02, lines: 7, align: "middle" }) +
        (s.who ? `<p class="who reveal" data-fitline="who">${esc(smart(s.who))}</p>` : "");
      break;
    case "image":
      body = phrase(s.text, "b-imgtext", { max: 132, min: 72, lh: 0.98, lines: 2, align: "top" }) +
        `<figure class="fig reveal"><img src="${img}" alt="${esc(plain(s.caption ?? s.text))}"></figure>` +
        ((s.caption || s.credit) ? `<div class="cap reveal" data-fitbox="caption">${s.caption ? `<q>${esc(smart(s.caption).replace(/^[\u201C"]|[\u201D"]$/g, ""))}</q>` : "<span></span>"}${s.credit ? `<span class="credit">${esc(smart(s.credit))}</span>` : ""}</div>` : "");
      break;
    case "photo":
      body = `<img class="bleed" src="${img}" alt="${esc(plain(s.text ?? ""))}"><div class="scrim"></div>` +
        (s.text ? phrase(s.text, "b-photo", { max: 210, min: 96, lh: 0.9, lines: 3, align: "bottom" }) : "") +
        (s.credit ? `<p class="pcredit reveal" data-fitline="credit">${esc(smart(s.credit))}</p>` : "");
      break;
    case "command":
      body = phrase(s.text, "b-cmd", { max: 236, min: 110, align: "middle" }) +
        `<div class="term reveal" data-fitline="lines">${s.lines.map((l) => `<div><span class="p">$</span>${esc(l)}</div>`).join("")}</div>` +
        (s.note ? `<p class="cnote reveal" data-fitline="note">${esc(smart(s.note))}</p>` : "");
      break;
    case "closing":
      body = `<div class="b-bigwrap">${phrase(s.big, "b-big", { max: 600, min: 200, lh: 0.8, lines: 1, align: "bottom", field: "big" })}</div>` +
        (s.text ? phrase(s.text, "b-close", { max: 150, min: 80, lh: 0.95, lines: 2, align: "top" }) : "") +
        ((s.left || s.right) ? `<div class="foot reveal"><span class="mono">${esc(smart(s.left ?? ""))}</span><span>${esc(smart(s.right ?? ""))}</span></div>` : "");
      break;
  }
  const notes = String(s.notes ?? "").split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean).map((p) => `<p>${esc(smart(p))}</p>`).join("");
  const cue = s.cue ? `<p class="cue">${esc(smart(s.cue))}</p>` : "";
  return `<section class="slide ${ground} l-${s.layout}" data-title="${esc(plain(smart(s.text ?? s.big ?? (s.items ?? []).join(" "))))}">${chrome}${body}<aside class="notes">${notes}${cue}</aside></section>`;
}

function css(t) {
  return `
@font-face { font-family: "Geist"; src: url(data:font/ttf;base64,${font("Geist.ttf")}) format("truetype"); font-weight: 100 900; }
@font-face { font-family: "Geist Mono"; src: url(data:font/ttf;base64,${font("GeistMono.ttf")}) format("truetype"); font-weight: 100 900; }
@font-face { font-family: "Instrument Serif"; src: url(data:font/ttf;base64,${font("InstrumentSerif.ttf")}) format("truetype"); font-style: normal; }
@font-face { font-family: "Instrument Serif"; src: url(data:font/ttf;base64,${font("InstrumentSerif-Italic.ttf")}) format("truetype"); font-style: italic; }
:root { --paper: ${t.paper}; --ink: ${t.ink}; --ink-soft: ${t.inkSoft}; --night: ${t.night}; --chalk: ${t.chalk}; --chalk-soft: ${t.chalkSoft}; --accent: ${t.accent}; --accent-on-dark: ${t.accentOnDark}; --ease: cubic-bezier(.16,.9,.12,1); }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; background: ${t.page}; overflow: hidden; }
body { font-family: "Geist", system-ui, sans-serif; -webkit-font-smoothing: antialiased; color: var(--chalk); }
#viewport { position: fixed; inset: 0; }
#stage { position: absolute; left: 50%; top: 50%; width: ${W}px; height: ${H}px; transform-origin: 0 0; overflow: hidden; background: var(--night); }
.slide { position: absolute; inset: 0; width: ${W}px; height: ${H}px; overflow: hidden; visibility: hidden; opacity: 0; background: var(--night); color: var(--chalk); --mu: ${t.muNight}; --em: var(--chalk); --acc: var(--accent-on-dark); --soft: var(--chalk-soft); }
.slide.active { visibility: visible; opacity: 1; }
.slide.paper { background: var(--paper); color: var(--ink); --mu: ${t.muPaper}; --em: var(--ink); --acc: var(--accent); --soft: var(--ink-soft); }
.slide.dark::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 4; opacity: .07; mix-blend-mode: screen; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1 0'/></filter><rect width='240' height='240' filter='url(%23n)'/></svg>"); }
.slide.paper::before { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 4; opacity: .35; mix-blend-mode: multiply; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.75' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 .55  0 0 0 0 .52  0 0 0 0 .45  0 0 0 .18 0'/></filter><rect width='300' height='300' filter='url(%23n)'/></svg>"); }
.chrome { position: absolute; left: 120px; right: 120px; top: 64px; display: flex; justify-content: space-between; align-items: baseline; gap: 40px; font-size: 24px; letter-spacing: .005em; color: var(--soft); z-index: 2; white-space: nowrap; }
.chrome .mark { font-weight: 600; letter-spacing: -.035em; color: var(--em); font-size: 30px; }

/* phrases: sized and broken into lines by the runtime */
.ph { position: absolute; display: flex; flex-direction: column; font-weight: 700; letter-spacing: -.048em; font-kerning: normal; color: var(--em); visibility: hidden; isolation: isolate; }
.ph.done { visibility: visible; }
.ph[data-align="middle"] { justify-content: center; } .ph[data-align="bottom"] { justify-content: flex-end; }
.ph .ln { display: block; white-space: nowrap; margin-left: -.045em; }
.ph .ln.it0 { margin-left: -.01em; }
.ph .tk { display: inline-block; white-space: nowrap; text-indent: 0; }
.ph .it, .ph .acc { font-family: "Instrument Serif", serif; font-style: italic; font-weight: 400; letter-spacing: -.02em; font-size: 1.12em; }
.ph .acc .it { font-size: 1em; }
.ph .mu { color: var(--mu); }
.ph .kx { margin-right: .045em; }
.ph .it .kx, .ph .acc .kx, .b-quote .kx { margin-right: 0; }
.ph .acc { color: var(--acc); position: relative; }
.ph .meas { position: absolute; left: 0; top: 0; visibility: hidden; white-space: nowrap; }
.brush { position: absolute; left: -3%; width: 106%; bottom: -.17em; height: .3em; overflow: visible; z-index: -1; }
.brush path { fill: var(--acc); opacity: .92; clip-path: inset(0 100% 0 0); }
.slide.active .brush path { clip-path: inset(0 0 0 0); transition: clip-path .7s cubic-bezier(.6,0,.2,1) var(--bd, .9s); }
.dark .brush { display: none; }

/* word reveal */
.w { display: inline-block; clip-path: inset(-.35em -.3em -.3em -.3em); }
.w > i { display: inline-block; font-style: inherit; transform: translateY(105%); opacity: 0; }
.slide.active .w > i { transform: none; opacity: 1; transition: transform .46s var(--ease) calc(var(--i) * 70ms + 60ms), opacity .2s linear calc(var(--i) * 70ms + 60ms); }
.reveal { opacity: 0; transform: translateY(14px); }
.slide.active .reveal { opacity: 1; transform: none; transition: opacity .5s ease var(--rd, .6s), transform .6s var(--ease) var(--rd, .6s); }

/* layouts */
.b-title { left: 120px; top: 190px; width: 1680px; height: 650px; }
.l-title .foot { position: absolute; left: 120px; right: 120px; bottom: 80px; display: flex; justify-content: space-between; align-items: baseline; gap: 60px; color: var(--soft); font-size: 28px; white-space: nowrap; }
.l-title .byline { font-size: 40px; font-weight: 600; letter-spacing: -.025em; color: var(--em); }
.b-stmt { left: 120px; top: 190px; width: 1680px; height: 720px; }
.b-stmt.with-detail { height: 640px; }
.detail { position: absolute; left: 120px; right: 120px; bottom: 104px; font: 400 28px/1.3 "Geist Mono", monospace; letter-spacing: .01em; color: var(--soft); white-space: nowrap; overflow: hidden; }
.b-stack { left: 120px; top: 150px; width: 1680px; height: 800px; }
.b-stack.narrow { width: 1040px; }
.l-stack .side { position: absolute; right: 120px; bottom: 120px; width: 540px; max-height: 560px; overflow: hidden; font-size: 30px; line-height: 1.38; color: var(--soft); text-wrap: pretty; }
.l-stack .tag { display: inline-block; font: 500 20px/1 "Geist Mono", monospace; letter-spacing: .08em; text-transform: uppercase; color: var(--night); background: var(--em); padding: 9px 12px 8px; margin-bottom: 24px; }
.paper .l-stack .tag, .paper .tag { color: var(--paper); }
.b-num { left: 120px; top: 130px; width: 1680px; height: 560px; }
.b-numtext { left: 120px; top: 720px; width: 1500px; height: 230px; }
.source { position: absolute; left: 120px; right: 120px; bottom: 64px; font-size: 24px; color: var(--soft); white-space: nowrap; overflow: hidden; }
.b-quote { left: 220px; top: 150px; width: 1480px; height: 700px; font-family: "Instrument Serif", serif; font-weight: 400; letter-spacing: -.02em; }
.b-quote .ln { margin-left: 0; }
.b-quote .ln:first-child { text-indent: -.42em; }
.who { position: absolute; left: 220px; right: 120px; bottom: 96px; font-size: 30px; color: var(--soft); white-space: nowrap; overflow: hidden; }
.b-imgtext { left: 120px; top: 150px; width: 1680px; height: 270px; }
.fig { position: absolute; left: 120px; right: 120px; top: 450px; height: 420px; display: flex; justify-content: center; align-items: center; }
.fig img { display: block; max-width: 100%; max-height: 100%; object-fit: contain; }
.cap { position: absolute; left: 120px; right: 120px; bottom: 64px; height: 110px; overflow: hidden; display: flex; gap: 64px; justify-content: space-between; align-items: flex-start; font-size: 24px; line-height: 1.45; color: var(--soft); }
.cap q { font-family: "Instrument Serif", serif; font-style: italic; font-size: 34px; line-height: 1.25; color: var(--em); max-width: 1200px; text-indent: -.4em; text-wrap: pretty; quotes: "\\201C" "\\201D"; }
.cap .credit { font-weight: 600; color: var(--em); font-size: 26px; letter-spacing: -.01em; white-space: nowrap; text-align: right; }
.l-photo .bleed { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.l-photo .scrim { position: absolute; inset: 0; background: linear-gradient(to top, rgba(${t.scrimRgb},.86) 0%, rgba(${t.scrimRgb},.45) 38%, rgba(${t.scrimRgb},0) 68%), linear-gradient(to right, rgba(${t.scrimRgb},.45), rgba(${t.scrimRgb},0) 60%); }
.b-photo { left: 120px; bottom: 120px; width: 1400px; height: 600px; color: var(--chalk); }
.l-photo .ph .mu { color: rgba(${t.chalkRgb},.55); }
.pcredit { position: absolute; right: 120px; bottom: 64px; font-size: 22px; color: rgba(${t.chalkRgb},.7); white-space: nowrap; }
.b-cmd { left: 120px; top: 170px; width: 1680px; height: 500px; }
.term { position: absolute; left: 120px; right: 120px; bottom: 150px; font: 400 40px/1.6 "Geist Mono", monospace; color: var(--em); white-space: nowrap; overflow: hidden; }
.term .p { color: var(--mu); margin-right: .6em; }
.cnote { position: absolute; left: 120px; right: 120px; bottom: 76px; font: 400 23px/1.3 "Geist Mono", monospace; color: var(--soft); white-space: nowrap; overflow: hidden; }
.b-bigwrap { position: absolute; left: 104px; top: 120px; width: 1712px; height: 540px; }
.b-big { left: 0; top: 0; width: 1712px; height: 540px; font-weight: 600; letter-spacing: -.06em; }
.b-big .ln { margin-left: 0; }
.b-close { left: 128px; top: 680px; width: 1660px; height: 220px; }
.l-closing .foot { position: absolute; left: 128px; right: 120px; bottom: 80px; display: flex; justify-content: space-between; gap: 60px; font-size: 26px; color: var(--soft); white-space: nowrap; }
.l-closing .foot .mono { font-family: "Geist Mono", monospace; color: var(--em); }
.notes { display: none; }
#counter { position: fixed; right: 22px; bottom: 16px; font: 500 12px/1 "Geist Mono", monospace; color: #6b6e78; letter-spacing: .06em; z-index: 5; pointer-events: none; mix-blend-mode: difference; }
#toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); background: #f3f1ea; color: #0e0f12; font: 500 15px/1.4 "Geist", sans-serif; padding: 12px 18px; z-index: 30; display: none; max-width: 90vw; }
#toast.on { display: block; }

/* presenter view */
#presenter { position: fixed; inset: 0; background: #060608; display: none; z-index: 10; }
body.presenting #presenter { display: block; }
body.presenting #counter { display: none; }
#pv { position: absolute; left: 50%; top: 50%; width: ${W}px; height: ${H}px; transform-origin: 0 0; background: #0b0c0f; color: var(--chalk); overflow: hidden; font-family: "Geist", sans-serif; }
#pv .top { position: absolute; left: 64px; right: 64px; top: 44px; height: 88px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid #22242b; gap: 40px; }
#pv .brandrow { display: flex; align-items: baseline; gap: 18px; font-size: 22px; color: var(--chalk-soft); min-width: 0; }
#pv .brandrow .ttl { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 720px; }
#pv .pill { font: 500 15px/1 "Geist Mono", monospace; letter-spacing: .12em; text-transform: uppercase; color: var(--night); background: var(--chalk); padding: 7px 10px 6px; transform: translateY(-3px); white-space: nowrap; }
#pv .link { font: 500 14px/1 "Geist Mono", monospace; letter-spacing: .1em; text-transform: uppercase; color: #6b6e78; white-space: nowrap; display: none; }
#pv .link.on { display: inline; }
#pv .link i { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #6b6e78; margin-right: 8px; transform: translateY(-1px); font-style: normal; }
#pv .link.ok i { background: #3ccf7a; } #pv .link.ok { color: #9fd9b5; }
#pv .clocks { display: flex; gap: 56px; align-items: baseline; }
#pv .clk { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
#pv .clk label { font: 500 14px/1 "Geist Mono", monospace; letter-spacing: .14em; text-transform: uppercase; color: #6b6e78; white-space: nowrap; }
#pv .clk span { font: 500 44px/1 "Geist Mono", monospace; font-feature-settings: "tnum"; letter-spacing: -.02em; }
#pv #pvClock { color: var(--chalk-soft); }
#pv #pvElapsed { cursor: pointer; }
#pv #pvElapsed.paused { color: #6b6e78; }
#pv .pace { position: absolute; left: 64px; right: 64px; top: 131px; height: 2px; }
#pv .pace i { display: block; height: 2px; width: 0; background: var(--accent-on-dark); }
#pv .pace i.over { background: #e5604d; }
#pv .lbl { font: 500 14px/1 "Geist Mono", monospace; letter-spacing: .14em; text-transform: uppercase; color: #6b6e78; display: flex; justify-content: space-between; gap: 24px; white-space: nowrap; }
#pv .lbl b { color: var(--chalk); font-weight: 500; }
#pv .lbl .clip { overflow: hidden; text-overflow: ellipsis; }
#pv .now { position: absolute; left: 64px; top: 172px; width: 1008px; }
#pv .now .lbl { margin-bottom: 16px; }
.thumb { position: relative; overflow: hidden; background: var(--night); outline: 1px solid #2a2c33; }
.thumb .inner { position: absolute; left: 0; top: 0; width: ${W}px; height: ${H}px; transform-origin: 0 0; }
.thumb .slide { visibility: visible; opacity: 1; }
.thumb .w > i, .thumb .reveal { transform: none !important; opacity: 1 !important; transition: none !important; }
.thumb .brush path { clip-path: none !important; transition: none !important; }
#pvNow { width: 1008px; height: 567px; outline: 2px solid #3a3d46; }
#pv .nextwrap { position: absolute; left: 64px; top: 810px; width: 1008px; display: flex; gap: 32px; align-items: flex-start; }
#pvNext { width: 352px; height: 198px; flex: none; cursor: pointer; }
#pv .nextmeta { flex: 1; min-width: 0; padding-top: 30px; }
#pv .nextmeta .lbl { margin-bottom: 14px; justify-content: flex-start; }
#pv .nextmeta .ph2 { font-size: 34px; line-height: 1.12; font-weight: 600; letter-spacing: -.03em; color: #c9c7c0; text-wrap: balance; max-height: 2.3em; overflow: hidden; }
#pv .ticks { display: flex; gap: 6px; margin-top: 22px; }
#pv .ticks i { flex: 1; height: 4px; background: #25272e; }
#pv .ticks i.on { background: var(--chalk-soft); }
#pv .ticks i.cur { background: var(--accent-on-dark); }
#pv .side { position: absolute; left: 1136px; right: 64px; top: 172px; bottom: 64px; display: flex; flex-direction: column; }
#pv .side .lbl { margin-bottom: 22px; }
#pvNotes { flex: 1; overflow: auto; padding-right: 12px; font-size: 31px; line-height: 1.5; letter-spacing: -.008em; color: #e9e7e0; text-wrap: pretty; scrollbar-width: thin; scrollbar-color: #2a2c33 transparent; }
#pvNotes p + p { margin-top: .75em; }
#pvNotes .cue { font-family: "Instrument Serif", serif; font-style: italic; font-size: 34px; line-height: 1.3; color: var(--accent-on-dark); padding-left: 22px; border-left: 2px solid var(--accent-on-dark); }
#pvNotes .none { color: #55585f; font-style: italic; }
#pv .keys { display: flex; gap: 20px; white-space: nowrap; font-size: 17px; color: #6b6e78; padding-top: 22px; border-top: 1px solid #22242b; margin-top: 22px; }
#pv .keys kbd { font: 500 14px/1 "Geist Mono", monospace; color: var(--chalk); border: 1px solid #33363e; padding: 5px 7px 4px; margin-right: 8px; border-radius: 3px; }

@media (prefers-reduced-motion: reduce) {
  .w > i, .reveal { transform: none !important; opacity: 1 !important; transition: none !important; }
  .brush path { clip-path: none !important; transition: none !important; }
}
body.still .w > i, body.still .reveal { transform: none !important; opacity: 1 !important; transition: none !important; }
body.still .brush path { clip-path: none !important; transition: none !important; }
body.still #counter { display: none; }
@page { size: ${W}px ${H}px; margin: 0; }
@media print {
  html, body { overflow: visible; height: auto; background: none; }
  #viewport { position: static; }
  #stage { position: static; transform: none !important; overflow: visible; background: none; width: auto; height: auto; }
  .slide { position: relative; visibility: visible; opacity: 1; break-after: page; }
  .slide::before { display: none; }
  .w > i, .reveal { transform: none !important; opacity: 1 !important; transition: none !important; }
  .brush path { clip-path: none !important; }
  #counter, #presenter, #toast { display: none !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}`;
}

const PRESENTER = `<div id="presenter" aria-label="Presenter view"><div id="pv">
<div class="top">
  <div class="brandrow"><span class="pill">Presenter</span><span class="ttl" id="pvTitle"></span><span class="link" id="pvLink"><i></i><span></span></span></div>
  <div class="clocks">
    <div class="clk"><label>Slide</label><span id="pvSlide">01 / 01</span></div>
    <div class="clk"><label id="pvElapsedLbl">Elapsed</label><span id="pvElapsed" title="Click to pause">00:00</span></div>
    <div class="clk"><label>Local time</label><span id="pvClock">--:--</span></div>
  </div>
</div>
<div class="pace"><i id="pvPace"></i></div>
<div class="now"><div class="lbl"><span class="clip"><b>Now</b> &nbsp;\u2014 <span id="pvNowTitle"></span></span><span id="pvNowNo"></span></div><div class="thumb" id="pvNow"><div class="inner"></div></div></div>
<div class="nextwrap"><div class="thumb" id="pvNext" title="Next slide"><div class="inner"></div></div><div class="nextmeta"><div class="lbl"><b>Up next</b></div><div class="ph2" id="pvNextTitle"></div><div class="ticks" id="pvTicks"></div></div></div>
<div class="side"><div class="lbl"><b>Speaker notes</b><span id="pvSpoken"></span></div><div id="pvNotes"></div>
<div class="keys"><span><kbd>\u2190</kbd><kbd>\u2192</kbd>Move</span><span id="pvKeyP"><kbd>P</kbd>Close</span><span><kbd>W</kbd>Second window</span><span><kbd>T</kbd>Reset timer</span><span><kbd>F</kbd>Full screen</span></div></div>
</div></div>`;

// The deck runtime. Plain JS in a string; deck settings arrive through window.DECK.
const RUNTIME = String.raw`
(function () {
  var D = window.DECK, q = new URLSearchParams(location.search);
  var STILL = q.has("still"), POPUP = q.has("popup");
  if (STILL) document.body.classList.add("still");
  var slides = [].slice.call(document.querySelectorAll("#stage > .slide"));
  var N = slides.length, stage = document.getElementById("stage"), pv = document.getElementById("pv");
  var counter = document.getElementById("counter"), cur = 0, ready = false, presenting = false;
  var pad = function (v) { return String(v).padStart(2, "0"); };
  var WEAK = /^(a|an|the|of|to|in|on|at|by|for|with|and|or|but|nor|is|are|was|be|as|if|so|my|your|our|their|its|his|her|from|into|than|that|this|no|not)$/i;
  var PUNCT = /[.,:;!?\u2014\u2026\u201D)]$/;

  function fitScale() {
    var s = Math.min(innerWidth / 1920, innerHeight / 1080);
    var t = "scale(" + s + ") translate(-50%,-50%)";
    stage.style.transform = t; pv.style.transform = t;
  }
  addEventListener("resize", fitScale); fitScale();

  // ---------- phrase fitting: choose line breaks and the largest size that fits ----------
  function mkToken(tok, idx) {
    var el = document.createElement("span");
    if (tok.g) {
      el.className = "tk acc";
      tok.g.forEach(function (t, k) { if (k) el.appendChild(document.createTextNode(" ")); el.appendChild(mkWord(t, idx ? idx.n++ : 0)); });
      if (idx) el.insertAdjacentHTML("beforeend", D.brush);
    } else {
      el.className = "tk " + (tok.c || "");
      el.appendChild(mkWord({ t: tok.t, c: "" }, idx ? idx.n++ : 0));
    }
    return el;
  }
  function mkWord(t, i) {
    var w = document.createElement("span"); w.className = "w" + (t.c ? " " + t.c : "");
    var inner = document.createElement("i"); inner.style.setProperty("--i", i);
    // Tight display tracking makes a T's arm touch a following ascender (Th, Tk, Tl, Tb): open those pairs.
    var parts = t.t.split(/(T(?=[hklbf]))/);
    parts.forEach(function (p) { if (!p) return; if (p === "T" && parts.length > 1) { var k = document.createElement("span"); k.className = "kx"; k.textContent = p; inner.appendChild(k); } else inner.appendChild(document.createTextNode(p)); });
    w.appendChild(inner); return w;
  }
  function textOf(tok) { return tok.g ? tok.g.map(function (t) { return t.t; }).join(" ") : tok.t; }

  function fitPhrase(el, counterIdx) {
    var toks = JSON.parse(el.dataset.tokens), max = +el.dataset.max, min = +el.dataset.min, lh = +el.dataset.lh, maxLines = +el.dataset.lines;
    el.style.lineHeight = lh;
    var BW = el.clientWidth, BH = el.clientHeight;
    el.style.fontSize = "100px"; el.innerHTML = "";
    var meas = document.createElement("div"); meas.className = "meas"; el.appendChild(meas);
    var forced = [[]];
    toks.forEach(function (t) { if (t.br) forced.push([]); else forced[forced.length - 1].push(t); });
    forced = forced.filter(function (g) { return g.length; });
    var flat = [], widths = [];
    forced.forEach(function (g) { g.forEach(function (t) { var s = mkToken(t, null); meas.appendChild(s); widths.push(s.getBoundingClientRect().width / 100 / stageScale()); flat.push(t); }); });
    meas.innerHTML = '<span class="tk">x x</span><span class="tk">xx</span>';
    var sp = (meas.children[0].getBoundingClientRect().width - meas.children[1].getBoundingClientRect().width) / 100 / stageScale();
    el.removeChild(meas);
    var cap = function (f) { return BW / f; };
    var hFor = function (L) { return L * lh + 0.22; };
    var best = null;
    var lineW = function (a, b) { var s = 0; for (var k = a; k < b; k++) s += widths[k]; return s + sp * (b - a - 1); };
    var bounds = [], acc0 = 0; forced.forEach(function (g) { acc0 += g.length; bounds.push(acc0); });
    var crosses = function (a, b) { for (var q = 0; q < bounds.length; q++) if (bounds[q] > a && bounds[q] < b) return true; return false; };
    if (el.dataset.fixed || maxLines === 1) {
      // fixed lines
      var lines = [], at = 0;
      if (maxLines === 1) lines = [[0, flat.length]];
      else forced.forEach(function (g) { lines.push([at, at + g.length]); at += g.length; });
      var mw = Math.max.apply(null, lines.map(function (l) { return lineW(l[0], l[1]); }));
      var f = Math.min(max, BW / mw, BH / hFor(lines.length));
      best = { f: f, lines: lines };
    } else {
      var n = flat.length, nWords = 0;
      flat.forEach(function (t) { nWords += t.g ? t.g.length : 1; });
      for (var f = max; f >= min * 0.6; f *= 0.97) {
        var C = cap(f), Lmax = Math.min(maxLines, Math.floor((BH / f - 0.22) / lh));
        if (Lmax < 1) continue;
        // dp[j][L] = best cost covering tokens [0, j) with L lines
        var INF = 1e9, dp = [], from = [];
        for (var j = 0; j <= n; j++) { dp.push(new Array(Lmax + 1).fill(INF)); from.push(new Array(Lmax + 1).fill(-1)); }
        dp[0][0] = 0;
        for (var j2 = 1; j2 <= n; j2++) for (var i2 = 0; i2 < j2; i2++) {
          var w = lineW(i2, j2); if (w > C || crosses(i2, j2)) continue;
          var last = j2 === n, endTok = flat[j2 - 1], c = 0;
          var endTxt = textOf(endTok);
          if (!last) {
            if (PUNCT.test(endTxt)) c -= 0.06;
            else if (WEAK.test(endTxt.replace(/[^\w']/g, ""))) c += 0.14;
            c += 0.06 * Math.pow((C - w) / C, 2);
            var startTxt = textOf(flat[j2]);
            if (/^[\u2014\u2013-]/.test(startTxt)) c += 0.2;
          } else if (j2 - i2 === 1 && nWords >= 3 && !(endTok.g && endTok.g.length > 1)) c += endTxt.length <= 6 ? 0.22 : 0.12;
          for (var L = 1; L <= Lmax; L++) if (dp[i2][L - 1] < INF && dp[i2][L - 1] + c < dp[j2][L]) { dp[j2][L] = dp[i2][L - 1] + c; from[j2][L] = i2; }
        }
        for (var L2 = 1; L2 <= Lmax; L2++) {
          if (dp[n][L2] >= INF) continue;
          var ls = [], jj = n, LL = L2;
          while (LL > 0) { var ii = from[jj][LL]; ls.unshift([ii, jj]); jj = ii; LL--; }
          var mw2 = Math.max.apply(null, ls.map(function (l) { return lineW(l[0], l[1]); }));
          var fz = Math.min(max, BW / mw2, BH / hFor(L2));
          var score = fz * Math.exp(-dp[n][L2]) * (1 - 0.015 * (L2 - 1));
          if (!best || score > best.score) best = { f: fz, lines: ls, score: score };
        }
        if (best && f < best.f * 0.78) break;
      }
      if (!best) best = { f: min, lines: [[0, n]] };
    }
    // render
    el.innerHTML = "";
    best.lines.forEach(function (l) {
      var ln = document.createElement("span"); ln.className = "ln";
      for (var k = l[0]; k < l[1]; k++) { if (k > l[0]) ln.appendChild(document.createTextNode(" ")); ln.appendChild(mkToken(flat[k], counterIdx)); }
      var first = flat[l[0]];
      if (first.g || /\bit\b/.test(first.c || "")) ln.classList.add("it0");
      el.appendChild(ln);
    });
    var size = Math.floor(best.f);
    el.style.fontSize = size + "px";
    var guard = 0;
    var tooBig = function () {
      var h = 0, wide = false;
      [].forEach.call(el.children, function (c) { h += c.offsetHeight; var lt = c.lastElementChild; if (lt && lt.offsetLeft + lt.offsetWidth > BW + 2) wide = true; });
      return wide || h > BH * 1.06;
    };
    while (tooBig() && guard++ < 40) { size = Math.floor(size * 0.98); el.style.fontSize = size + "px"; }
    el.classList.add("done");
    if (q.has("debug")) console.log("FIT " + el.dataset.field + " box " + BW + "x" + BH + " best " + best.f.toFixed(1) + " final " + size + " lines " + JSON.stringify(best.lines) + " w " + widths.map(function (x) { return x.toFixed(2); }).join(","));
    return size >= min;
  }
  function stageScale() { var r = stage.getBoundingClientRect(); return r.width / 1920 || 1; }

  // Fixed-size lines and boxes: shrink a little if needed, report if they still don't fit.
  function fitFixed(el) {
    var over = function () { return el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1; };
    if (el.dataset.fitline) { var size = parseFloat(getComputedStyle(el).fontSize), floor = size * 0.8; while (over() && size > floor) { size -= 1; el.style.fontSize = size + "px"; } }
    return !over();
  }

  function fitAll() {
    var bad = [];
    slides.forEach(function (sl, i) {
      sl.style.visibility = "visible";
      var idx = { n: 0 };
      [].forEach.call(sl.querySelectorAll(".ph"), function (el) { if (!fitPhrase(el, idx)) bad.push((i + 1) + ":" + el.dataset.field); });
      [].forEach.call(sl.querySelectorAll("[data-fitline],[data-fitbox]"), function (el) { if (!fitFixed(el)) bad.push((i + 1) + ":" + (el.dataset.fitline || el.dataset.fitbox)); });
      var bd = 0.12 + idx.n * 0.07;
      [].forEach.call(sl.querySelectorAll(".brush"), function (b) { b.style.setProperty("--bd", bd + 0.25 + "s"); });
      [].forEach.call(sl.querySelectorAll(".reveal"), function (r, k) { r.style.setProperty("--rd", (bd + 0.15 + k * 0.12).toFixed(2) + "s"); });
      sl.style.visibility = "";
    });
    document.body.dataset.overflow = bad.join(",");
    document.body.dataset.ready = "1";
    ready = true;
  }

  // ---------- navigation and sync between windows ----------
  var ME = Math.random().toString(36).slice(2), lastT = 0, KEY = "keynote-deck:" + D.id;
  var bc = null; try { bc = new BroadcastChannel(KEY); } catch (e) {}
  var peer = null, peerSeen = 0;
  function send(msg) {
    msg.deck = D.id; msg.from = ME;
    try { if (bc) bc.postMessage(msg); } catch (e) {}
    try { if (peer && !peer.closed) peer.postMessage(msg, "*"); } catch (e) {}
    try { if (window.opener && !window.opener.closed && window.opener !== peer) window.opener.postMessage(msg, "*"); } catch (e) {}
    try { if (msg.type === "go") localStorage.setItem(KEY, JSON.stringify(msg)); } catch (e) {}
  }
  function receive(m, source) {
    if (!m || m.deck !== D.id || m.from === ME) return;
    if (source && source !== window) { peer = source; }
    peerSeen = Date.now(); linkState();
    if (m.type === "go") { if (m.t > lastT) { lastT = m.t; go(m.n, false); } }
    else if (m.type === "hello") send({ type: "go", n: cur, t: lastT || 1 });
  }
  if (bc) bc.onmessage = function (e) { receive(e.data, null); };
  addEventListener("message", function (e) { receive(e.data, e.source); });
  addEventListener("storage", function (e) { if (e.key === KEY && e.newValue) { try { receive(JSON.parse(e.newValue), null); } catch (x) {} } });

  function go(n, local) {
    if (local === undefined) local = true;
    n = Math.max(0, Math.min(N - 1, n));
    if (n !== cur) { slides[cur].classList.remove("active"); if (!STILL) void slides[n].offsetWidth; }
    cur = n; slides[n].classList.add("active");
    counter.textContent = pad(n + 1) + " / " + pad(N);
    var h = "#" + (n + 1);
    if (location.hash !== h) try { history.replaceState(null, "", location.pathname + location.search + h); } catch (e) { location.hash = h; }
    if (presenting && ready) renderPresenter();
    if (local) { lastT = Date.now(); send({ type: "go", n: n, t: lastT }); }
  }

  // ---------- presenter ----------
  var t0 = null, paused = 0, pausedAt = null;
  var $ = function (id) { return document.getElementById(id); };
  function thumb(box, i) {
    var inner = box.querySelector(".inner"); inner.innerHTML = "";
    inner.style.transform = "scale(" + (box.clientWidth / 1920) + ")";
    if (i < N) { var c = slides[i].cloneNode(true); c.classList.remove("active"); inner.appendChild(c); }
    else inner.innerHTML = '<div style="position:absolute;inset:0;display:grid;place-items:center;background:#0c0d10;color:#585c68;font:600 120px Geist,sans-serif;letter-spacing:-.04em">End of talk</div>';
  }
  function renderPresenter() {
    thumb($("pvNow"), cur); thumb($("pvNext"), cur + 1);
    $("pvNowTitle").textContent = slides[cur].dataset.title;
    $("pvNowNo").textContent = $("pvSlide").textContent = pad(cur + 1) + " / " + pad(N);
    $("pvNextTitle").textContent = cur + 1 < N ? slides[cur + 1].dataset.title : "End of talk \u2014 questions.";
    var notes = slides[cur].querySelector(".notes"), box = $("pvNotes");
    box.innerHTML = notes && notes.innerHTML.trim() ? notes.innerHTML : '<p class="none">No notes for this slide.</p>';
    box.scrollTop = 0;
    var wc = notes ? notes.textContent.trim().split(/\s+/).filter(Boolean).length : 0;
    $("pvSpoken").textContent = wc ? "\u2248 " + Math.max(5, Math.round(wc / 2.4 / 5) * 5) + " s spoken" : "";
    var t = ""; for (var i = 0; i < N; i++) t += '<i class="' + (i < cur ? "on" : i === cur ? "cur" : "") + '"></i>'; $("pvTicks").innerHTML = t;
  }
  function elapsed() { if (!t0) return 0; return Math.floor(((pausedAt || Date.now()) - t0 - paused) / 1000); }
  function tick() {
    var d = new Date(); $("pvClock").textContent = pad(d.getHours()) + ":" + pad(d.getMinutes());
    var e = elapsed(); $("pvElapsed").textContent = pad(Math.floor(e / 60)) + ":" + pad(e % 60);
    if (D.minutes) { var p = e / (D.minutes * 60); $("pvPace").style.width = Math.min(100, p * 100) + "%"; $("pvPace").classList.toggle("over", p > 1); }
  }
  function linkState() {
    var l = $("pvLink"); if (!POPUP && !peer) { l.classList.remove("on"); return; }
    var ok = Date.now() - peerSeen < 6000;
    l.classList.add("on"); l.classList.toggle("ok", ok);
    l.lastChild.textContent = ok ? (POPUP ? "Linked to deck" : "Second window linked") : "Not linked \u2014 keep deck.html open";
  }
  function setPresenting(on) {
    presenting = on; document.body.classList.toggle("presenting", on);
    if (on) { if (!t0 && !STILL) t0 = Date.now(); if (ready) renderPresenter(); tick(); linkState(); }
  }
  if (!STILL) {
    setInterval(function () { if (presenting) { tick(); linkState(); } }, 500);
    // The second window keeps announcing itself, so a reloaded deck finds it again.
    setInterval(function () { if (POPUP || peer) send({ type: "ping" }); }, 2000);
  }

  function toast(msg) { var t = $("toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(function () { t.classList.remove("on"); }, 5000); }
  function openSecond() {
    if (POPUP) return;
    var url = location.href.split("#")[0].split("?")[0] + "?presenter&popup#" + (cur + 1), w = null;
    try { w = window.open(url, "keynote-presenter-" + D.id, "width=1440,height=810"); } catch (e) {}
    if (!w) { setPresenting(true); toast("Your browser blocked the second window, so the presenter view opened here. Allow pop-ups for this file and press W again."); return; }
    peer = w; peerSeen = Date.now(); setPresenting(false);
    toast("Presenter view opened in a second window. Drag it to your screen; keep this one on the projector.");
  }

  addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var k = e.key;
    if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].indexOf(k) >= 0) { e.preventDefault(); go(cur + 1); }
    else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].indexOf(k) >= 0) { e.preventDefault(); go(cur - 1); }
    else if (k === "Home") go(0);
    else if (k === "End") go(N - 1);
    else if (k === "p" || k === "P") { if (!POPUP) setPresenting(!presenting); }
    else if (k === "w" || k === "W") openSecond();
    else if (k === "t" || k === "T") { t0 = Date.now(); paused = 0; pausedAt = null; $("pvElapsed").classList.remove("paused"); tick(); }
    else if (k === "f" || k === "F") { if (document.fullscreenElement) document.exitFullscreen(); else if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(function () {}); }
  });
  $("viewport").addEventListener("click", function (e) { go(cur + (e.clientX < innerWidth * 0.25 ? -1 : 1)); });
  $("pvNext").addEventListener("click", function () { go(cur + 1); });
  $("pvElapsed").addEventListener("click", function () {
    if (!t0) return;
    if (pausedAt) { paused += Date.now() - pausedAt; pausedAt = null; } else pausedAt = Date.now();
    $("pvElapsed").classList.toggle("paused", !!pausedAt); tick();
  });
  var tx = null;
  document.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
  document.addEventListener("touchend", function (e) { if (tx === null) return; var dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1)); tx = null; });
  addEventListener("hashchange", function () { var n = parseInt(location.hash.slice(1), 10); if (n && n - 1 !== cur) go(n - 1); });

  // ---------- boot ----------
  $("pvTitle").textContent = D.title;
  if (D.minutes) $("pvElapsedLbl").textContent = "Elapsed \u00B7 of " + D.minutes + ":00";
  if (POPUP) { document.title = "Presenter \u2014 " + D.title; $("pvKeyP").style.display = "none"; }
  var start = Math.max(1, Math.min(N, parseInt(location.hash.slice(1), 10) || 1)) - 1;
  go(start, false);
  if (q.has("presenter") || POPUP) setPresenting(true);
  var boot = function () { fitAll(); if (presenting) renderPresenter(); if (!STILL) send({ type: "hello" }); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(boot); else boot();
})();
`;

function deckHtml(d, imgs) {
  const colours = resolvePalette(d).tokens;
  const id = [...d.title].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7).toString(36);
  const cfg = { id, title: plain(smart(d.title)), minutes: d.minutes ?? null, brush: BRUSH };
  const filter = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="rough" x="-5%" y="-50%" width="110%" height="200%"><feTurbulence type="fractalNoise" baseFrequency=".035 .9" numOctaves="3" seed="7"/><feDisplacementMap in="SourceGraphic" scale="14"/></filter></svg>`;
  return `<!doctype html><html lang="${esc(d.lang ?? "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(plain(smart(d.title)))}</title><style>${css(colours)}</style></head><body>${filter}<div id="viewport"><div id="stage">${d.slides
    .map((s, i) => slideHtml(s, i, d, imgs[i]))
    .join("")}</div></div><div id="counter"></div><div id="toast" role="status"></div>${PRESENTER}<script>window.DECK=${JSON.stringify(cfg).replace(/</g, "\\u003c")};</script><script>${RUNTIME}</script></body></html>`;
}


const CHROME_FLAGS = (profile) => ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--force-device-scale-factor=1", `--user-data-dir=${profile}`];
const slidePng = (outDir, i) => join(outDir, "slides", `slide-${String(i).padStart(2, "0")}.png`);
const report = (over, n) => {
  console.log(over.length ? `fit check: ${over.length} field(s) too long (listed below)` : "fit check: every phrase fits");
  console.log(`slides/slide-01.png \u2026 slide-${String(n).padStart(2, "0")}.png, presenter.png`);
};

// Export with one Chrome process, driven over the DevTools protocol on a private pipe (no ports).
async function exportOnce(chrome, profile, url, outDir, n) {
  const proc = spawn(chrome, [...CHROME_FLAGS(profile), "--remote-debugging-pipe", "about:blank"], { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], detached: true });
  // detached (above): Chrome leads its own process group, so it and every helper (GPU, renderer)
  // end together. Ctrl-C no longer reaches that group, so end it on exit, SIGINT and SIGTERM here,
  // then let the signal stop the script as before.
  const hardKill = () => { try { process.kill(-proc.pid, "SIGKILL"); } catch { /* gone */ } };
  const onSignal = (sig) => { hardKill(); if (process.listenerCount(sig) === 0) process.kill(process.pid, sig); };
  process.once("exit", hardKill);
  process.once("SIGINT", onSignal);
  process.once("SIGTERM", onSignal);
  const toChrome = proc.stdio[3], fromChrome = proc.stdio[4];
  let buf = Buffer.alloc(0), seq = 0, dead = null;
  const waiting = new Map();
  const die = (why) => { dead = why; for (const w of waiting.values()) w.reject(new Error(why)); waiting.clear(); };
  proc.on("exit", () => die("Chrome exited"));
  proc.on("error", (e) => die(e.message));
  fromChrome.on("data", (chunk) => {
    buf = Buffer.concat([buf, chunk]);
    let z;
    while ((z = buf.indexOf(0)) >= 0) {
      const msg = JSON.parse(buf.subarray(0, z).toString("utf8"));
      buf = buf.subarray(z + 1);
      const w = msg.id && waiting.get(msg.id);
      if (w) { waiting.delete(msg.id); clearTimeout(w.t); if (msg.error) w.reject(new Error(msg.error.message)); else w.resolve(msg.result); }
    }
  });
  const send = (method, params = {}, sessionId, ms = 90000) => new Promise((resolve, reject) => {
    if (dead) return reject(new Error(dead));
    const id = ++seq;
    const t = setTimeout(() => { waiting.delete(id); reject(new Error(`${method} timed out`)); }, ms);
    waiting.set(id, { resolve, reject, t });
    toChrome.write(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }) + "\0");
  });
  try {
    const { targetId } = await send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await send("Target.attachToTarget", { targetId, flatten: true });
    const page = (m, p, ms) => send(m, p, sessionId, ms);
    const value = async (expression) => (await page("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
    await page("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    const open = async (u) => {
      await page("Page.navigate", { url: u });
      const until = Date.now() + 90000;
      while ((await value("document.body && document.body.dataset.ready")) !== "1") {
        if (Date.now() > until) throw new Error("the deck didn't finish laying out");
        await new Promise((r) => setTimeout(r, 150));
      }
    };
    const settle = () => value("new Promise(function (r) { requestAnimationFrame(function () { requestAnimationFrame(function () { setTimeout(r, 60); }); }); })");
    const shot = async (file) => writeFileSync(file, Buffer.from((await page("Page.captureScreenshot", { format: "png" })).data, "base64"));
    await open(`${url}?still#1`);
    const over = String(await value("document.body.dataset.overflow") ?? "").split(",").filter(Boolean);
    for (let i = 1; i <= n; i++) {
      await value(`location.hash = "#${i}"; true`);
      await settle();
      await shot(slidePng(outDir, i));
    }
    await open(`${url}?still&presenter#1`);
    await settle();
    await shot(join(outDir, "presenter.png"));
    report(over, n);
    try {
      await open(`${url}?still`);
      const pdf = await page("Page.printToPDF", { preferCSSPageSize: true, printBackground: true }, 180000);
      writeFileSync(join(outDir, "deck.pdf"), Buffer.from(pdf.data, "base64"));
      console.log("deck.pdf");
    } catch {
      console.log("note: the PDF export failed; deck.html and the PNGs are fine");
    }
    await send("Browser.close", {}, undefined, 10000).catch(() => {});
    return over;
  } finally {
    // Wait for Chrome to exit, so its profile folder can be removed.
    if (proc.exitCode === null) {
      await new Promise((r) => {
        const t = setTimeout(() => { hardKill(); r(); }, 5000);
        proc.once("exit", () => { clearTimeout(t); r(); });
        try { process.kill(-proc.pid, "SIGTERM"); } catch { r(); }
      });
    }
    // any helper still running goes with the group
    hardKill(); process.off("exit", hardKill); process.off("SIGINT", onSignal); process.off("SIGTERM", onSignal);
  }
}

// Fallback: one Chrome start per image, retried, for Chrome builds without pipe support.
function exportEach(chrome, profile, url, outDir, n) {
  const flags = [...CHROME_FLAGS(profile), "--virtual-time-budget=6000", `--window-size=${W},${H}`];
  const run = (extra, timeout = 120000) => {
    for (let attempt = 1; ; attempt++) {
      try {
        return execFileSync(chrome, [...flags, ...extra], { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], timeout });
      } catch (e) {
        if (attempt >= 3) throw e;
      }
    }
  };
  const dom = run(["--dump-dom", `${url}?still`]);
  if (!/data-ready="1"/.test(dom)) throw new Error("the deck didn't finish laying out");
  const over = (/data-overflow="([^"]*)"/.exec(dom)?.[1] ?? "").split(",").filter(Boolean);
  for (let i = 1; i <= n; i++) run([`--screenshot=${slidePng(outDir, i)}`, `${url}?still#${i}`]);
  run([`--screenshot=${join(outDir, "presenter.png")}`, `${url}?still&presenter#1`]);
  report(over, n);
  try {
    run(["--no-pdf-header-footer", `--print-to-pdf=${join(outDir, "deck.pdf")}`, `${url}?still`], 180000);
    console.log("deck.pdf");
  } catch {
    console.log("note: the PDF export failed; deck.html and the PNGs are fine");
  }
  return over;
}

async function main() {
  const args = process.argv.slice(2);
  const noExport = args.includes("--no-export");
  const [input, out] = args.filter((a) => !a.startsWith("--"));
  if (!input || !out) fail(1, "usage: node build.mjs <deck.json> <output folder> [--no-export]");
  let d;
  try {
    d = JSON.parse(readFileSync(input, "utf8"));
  } catch (e) {
    fail(1, `cannot read ${input}: ${e.message}`);
  }
  const base = dirname(resolve(input));
  const pal = resolvePalette(d);
  const errors = [...validate(d, base), ...pal.errors];
  if (errors.length) fail(1, `deck.json has problems:\n- ${errors.join("\n- ")}`);
  for (const w of pal.warnings) console.error(`warning: ${w}`);

  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  let n = 0;
  const imgs = d.slides.map((s) => (s.image ? prepareImage(resolve(base, s.image), outDir, ++n) : ""));
  const htmlPath = join(outDir, "deck.html");
  writeFileSync(htmlPath, deckHtml(d, imgs));
  const missingNotes = d.slides.map((s, i) => (s.notes ? 0 : i + 1)).filter(Boolean);
  console.log(`deck.html (${d.slides.length} slides, ${(statSync(htmlPath).size / 1048576).toFixed(1)} MB)`);
  if (missingNotes.length) console.log(`note: no speaker notes on slide ${missingNotes.join(", ")}`);
  if (noExport) return;

  const chrome = findChrome();
  if (!chrome) fail(2, "deck.html is ready, but checking the fit and exporting PNGs and the PDF needs Google Chrome or Chromium. Install Chrome from https://www.google.com/chrome/ or set CHROME_PATH, then run again.");
  const url = pathToFileURL(htmlPath).href;
  // A private, throwaway Chrome profile inside the output folder, so an open Chrome window or a
  // second build running at the same time can't interfere.
  const profile = join(outDir, ".chrome-profile");
  mkdirSync(profile, { recursive: true });
  mkdirSync(join(outDir, "slides"), { recursive: true });
  const cleanup = () => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* leave it */ } };
  let over;
  try {
    over = await exportOnce(chrome, profile, url, outDir, d.slides.length);
  } catch (e) {
    console.log(`note: single-session export failed (${e.message}); retrying one Chrome start per image`);
    try {
      over = exportEach(chrome, profile, url, outDir, d.slides.length);
    } catch (e2) {
      cleanup();
      fail(2, `deck.html is ready, but Chrome failed while exporting (${e2.code ?? e2.signal ?? e2.message}). Run the same command again; if it keeps failing, set CHROME_PATH to another Chrome or Chromium.`);
    }
  }
  cleanup();

  if (over.length) {
    const list = over.map((x) => { const [s, f] = x.split(":"); return `slide ${s}: ${f}`; });
    fail(3, `Some text only fits below the readable minimum. Shorten it (move detail into notes) and run again:\n- ${list.join("\n- ")}`);
  }
  console.log(`Done: ${outDir}`);
}

main().catch((e) => fail(1, e.message));
