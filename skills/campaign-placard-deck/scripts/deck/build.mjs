// sketo-shared deck 1.4.1 sha256:77b9340bac2fe5229710e833f8cac42cab97e8907cdd27bfa87efe1f4f0e7eca: copied from skills/_shared; edit there and re-sync
// The deck build: one portable deck.json plus a style module -> one self-contained deck.html.
//
//   import { buildDeck, runCli } from "./deck/build.mjs";
//   const r = await buildDeck({ deckPath, style, out, brand, palette, fonts });
//   // r = { html, htmlPath, slides, warnings, info, sizeBytes, assetsDir|null, theme, images: { mode, count, bytes } }
//   process.exitCode = await runCli(style);   // a style skill's scripts/build.mjs
//
// The build normalizes and validates deck.json (schema.mjs), resolves the palette and fonts (CLI option,
// then deck.json "style", then the style's defaults; a brand.json maps through the style's brand()),
// renders every slide with the style's layout functions, and inlines the runtime, the style CSS, the
// fonts (woff2 data URIs) and the images (data URIs, or files in <out>/assets/ when they total more
// than 25 MB). Errors are DeckError (exit 1) and name the slide. Node 22, no packages, no network.
//
// The style contract (the default export of a style skill's scripts/style.mjs) is documented in
// skills/_shared/README.md ("deck"); checkStyle() enforces it.
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { LAYOUTS, STEP_LAYOUTS, normalizeWithWarnings, signatureFallback, validate } from "./schema.mjs";
import * as charts from "./charts.mjs";
import { measureFaces } from "./faces.mjs";
import { fontChars } from "./cmap.mjs";
import { advancesWidth } from "./measure.mjs";
import { BrandError, fontFor, lightness, loadBrand, textTone } from "../brand.mjs";
import { liftTone, mixRgb } from "../sketo-lint/color.mjs";

export const IMAGE_INLINE_LIMIT = 25 * 1024 * 1024;
export const TRANSITIONS = ["none", "fade", "slide"];
export const IMAGE_TYPES = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };
const FONT_TYPES = { ".woff2": ["font/woff2", "woff2"], ".woff": ["font/woff", "woff"], ".ttf": ["font/ttf", "truetype"], ".otf": ["font/otf", "opentype"] };
const COLOUR_KEYS = ["ground", "ink", "accent", "accent2", "muted", "paper"];
const HEX = /^#[0-9A-Fa-f]{6}$/;
const MB = (n) => `${(n / 1024 / 1024).toFixed(1)} MB`;

export class DeckError extends Error {
  constructor(problems, opts) {
    const list = [].concat(problems);
    super(list.join("\n"), opts);
    this.name = "DeckError";
    this.problems = list;
    this.code = 1;
  }
}

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
/** Escaped text with the only inline markup a deck allows: **bold** and *italic*. */
export const inline = (s) => esc(s)
  .replace(/\*\*(?=\S)([^*]+?)(?<=\S)\*\*/g, "<strong>$1</strong>")
  .replace(/\*(?=\S)([^*]+?)(?<=\S)\*/g, "<em>$1</em>");

/**
 * A contact line (an address, a phone number, a handle) as HTML that breaks only at spaces and after
 * @ / and , (a <wbr>): every run between those stays whole (white-space: nowrap), so Chrome never breaks
 * "tidepool-water-works.example.com" at a hyphen. Escaped; for ctx.contact.
 */
export const contactHtml = (text) => String(text ?? "")
  .replace(/([@/,])(?=\S)/g, "$1\u0001").split("\u0001")
  .map((seg) => seg.split(/ (?=\S)/).map((w) => `<span style="white-space:nowrap">${esc(w)}</span>`).join(" "))
  .join("<wbr>");

// Titles before a name, left out of initials ("Dr Ada Obi" -> AO).
export const HONORIFICS = /^(dr|mr|mrs|ms|mx|prof|sir|dame|rev|fr)\.?$/i;
/**
 * A person's initials for a team avatar, one rule for every style: the first letter (or digit) of the first
 * and the last word, titles left out, in capitals ("Maria Chen Okafor Reyes" -> MR, "Dr Ada Obi" -> AO,
 * "Cher" -> C). stops: true sets a full stop after each ("A.O."). For ctx.initials.
 */
export function initials(name, { stops = false } = {}) {
  const all = String(name ?? "").replace(/[*_]/g, "").trim().split(/\s+/).filter(Boolean);
  const kept = all.filter((w) => !HONORIFICS.test(w));
  const ws = kept.length ? kept : all;
  const first = (w) => (w ? /[\p{L}\p{N}]/u.exec(w)?.[0] ?? "" : "");
  const letters = [first(ws[0]), ws.length > 1 ? first(ws[ws.length - 1]) : ""].filter(Boolean).map((c) => c.toUpperCase());
  return letters.map((c) => (stops ? `${c}.` : c)).join("");
}

// ---------------------------------------------------------------- the style contract

const fontBase = (style) => style?.fontDir ?? style?.dir;

/** Problems with a style module, as a list; with strict: true it throws a DeckError instead. */
export function checkStyle(style, { strict = false } = {}) {
  const p = [];
  if (!style || typeof style !== "object") p.push("style: the style module must default-export an object");
  else {
    const at = `style "${style.id ?? "?"}"`;
    const bad = (m) => p.push(`${at}: ${m}`);
    if (typeof style.id !== "string" || !style.id) bad("id is required");
    if (typeof style.name !== "string" || !style.name) bad("name is required");
    if (!TRANSITIONS.includes(style.transition)) bad(`transition must be one of ${TRANSITIONS.join(", ")}, got ${JSON.stringify(style.transition)}`);
    if (typeof style.css !== "function") bad("css(theme) must be a function returning the style's CSS");
    const sa = style.safeArea;
    if (!sa || !(sa.x >= 0) || !(sa.y >= 0)) bad("safeArea must be { x, y } in px");
    const pals = style.palettes && typeof style.palettes === "object" ? Object.entries(style.palettes) : [];
    if (!pals.length) bad("palettes: give at least one palette");
    for (const [n, pal] of pals) {
      if (!pal || typeof pal !== "object") { bad(`palette "${n}" must be an object`); continue; }
      for (const k of ["ground", "ink", "accent", "muted"]) if (!HEX.test(pal[k] ?? "")) bad(`palette "${n}": ${k} must be a hex colour like #2B2A27`);
      for (const k of ["accent2", "paper"]) if (pal[k] !== undefined && !HEX.test(pal[k])) bad(`palette "${n}": ${k} must be a hex colour`);
      if (typeof pal.dark !== "boolean") bad(`palette "${n}": dark must be true or false`);
    }
    const fonts = style.fonts && typeof style.fonts === "object" ? Object.entries(style.fonts) : [];
    if (!fonts.length) bad("fonts: give at least one font pairing");
    const base = fontBase(style);
    if (typeof base !== "string" || !isAbsolute(base)) bad("dir (the skill folder, e.g. resolve(import.meta.dirname, \"..\")) or fontDir must be an absolute path; font files are relative to it");
    for (const [n, pair] of fonts) {
      for (const slot of ["display", "body", "mono"]) {
        const f = pair?.[slot];
        if (f === undefined && slot === "mono") continue;
        if (!f || typeof f.family !== "string" || !f.family || typeof f.file !== "string") { bad(`fonts "${n}": ${slot} needs { family, file, weight }`); continue; }
        if (!FONT_NAME.test(f.family)) bad(`fonts "${n}": ${slot} family "${f.family}" may only use letters, digits, spaces, dots, underscores and hyphens`);
        if (extname(f.file).toLowerCase() !== ".woff2") bad(`fonts "${n}": ${slot} file "${f.file}" must be a .woff2`);
        else if (typeof base === "string" && isAbsolute(base) && !existsSync(resolve(base, f.file))) bad(`fonts "${n}": ${slot} file "${f.file}" not found in ${base}`);
      }
    }
    if (!style.defaults || !style.palettes?.[style.defaults.palette]) bad("defaults.palette must name one of the palettes");
    if (!style.defaults || !style.fonts?.[style.defaults.fonts]) bad("defaults.fonts must name one of the font pairings");
    const L = style.layouts && typeof style.layouts === "object" ? style.layouts : null;
    if (!L) bad("layouts: an object of render functions, one per layout");
    else for (const l of LAYOUTS) if (typeof L[l] !== "function") bad(`missing layout "${l}" (every style renders all ${LAYOUTS.length} common layouts)`);
    for (const [n, sig] of Object.entries(style.signature ?? {})) {
      if (LAYOUTS.includes(n)) bad(`signature "${n}" is a common layout name`);
      if (!LAYOUTS.includes(sig?.fallback)) bad(`signature "${n}" needs a common fallback layout`);
      if (L && typeof L[n] !== "function") bad(`signature "${n}" has no layout function`);
    }
    for (const [n, o] of Object.entries(style.ornaments ?? {})) if (typeof o !== "function") bad(`ornament "${n}" must be a function (ctx) -> svg`);
    if (style.brand !== undefined && typeof style.brand !== "function") bad("brand must be a function (brand) -> { palette, fonts }");
  }
  if (strict && p.length) throw new DeckError(p);
  return p;
}

/**
 * Style CSS must target .deck descendants: the overview thumbnails and the presenter's next slide are
 * copies of .deck in other containers, with ids removed. Returns problems for main.deck and id selectors.
 */
export function checkStyleCss(css) {
  const s = String(css ?? "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""')
    .replace(/url\([^)]*\)/gi, "url()");
  const out = [];
  for (const m of s.matchAll(/([^{};]*)\{/g)) {
    const sel = m[1].trim();
    if (!sel || sel.startsWith("@")) continue;
    if (/(^|[^\w.-])main\.deck\b/.test(sel)) out.push(`style CSS targets "main.deck" in "${sel}"; write ".deck …" so the overview and presenter copies match`);
    const id = /#(-?[_a-zA-Z][\w-]*)/.exec(sel);
    if (id) out.push(`style CSS uses the id selector "#${id[1]}" in "${sel}"; ids are removed from the overview and presenter copies, so use classes under .deck`);
  }
  return out;
}

// ---------------------------------------------------------------- theme: palette, fonts, density

function defaultBrandMap(b, style) {
  const r = b.roles;
  const palette = { ground: r.ground, ink: r.ink, accent: r.accent, muted: textTone(b, mixRgb(r.ink, r.ground, 0.35), r.ground, { min: 4.5, use: "muted text" }) };
  if (r.accent2) palette.accent2 = r.accent2;
  const fonts = {}, notes = [];
  for (const [slot, from] of [["display", ["display"]], ["body", ["text", "body"]], ["mono", ["mono"]]]) {
    for (const k of from) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; ${style.name}'s own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}

// Font names and properties go into CSS, so only plain values pass (a brand.json is user input).
export const FONT_NAME = /^[A-Za-z0-9 ._-]+$/;
const FALLBACK = /^[A-Za-z0-9 ._,-]+$/;
const cssStr = (v) => String(v).replace(/[\\"<]/g, (c) => `\\${c.charCodeAt(0).toString(16)} `);

function resolveFont(f, base, what) {
  const at = f.field ?? what;
  if (!FONT_NAME.test(f.family ?? "")) throw new DeckError(`${at}.family "${f.family}" may only use letters, digits, spaces, dots, underscores and hyphens`);
  if (f.fallback !== undefined && !FALLBACK.test(f.fallback)) throw new DeckError(`${at}.fallback "${f.fallback}" may only list plain family names or generic families, separated by commas`);
  if (f.weight !== undefined && !/^\d{1,4}( \d{1,4})?$/.test(String(f.weight))) throw new DeckError(`${at}.weight "${f.weight}" must be a number or a range like "100 900"`);
  if (f.style !== undefined && !["normal", "italic", "oblique"].includes(f.style)) throw new DeckError(`${at}.style "${f.style}" must be normal, italic or oblique`);
  const file = resolve(base, f.file);
  const type = FONT_TYPES[extname(file).toLowerCase()];
  if (!type) throw new DeckError(`${what}: font file "${f.file}" must be woff2, woff, ttf or otf`);
  if (!existsSync(file)) throw new DeckError(`${what}: font file "${f.file}" not found (looked for ${file})`);
  return { family: f.family, file, weight: f.weight ?? 400, style: f.style ?? "normal", fallback: f.fallback };
}

export function resolveTheme(deck, style, { palette, fonts, brand = null } = {}) {
  const st = deck.style && typeof deck.style === "object" ? deck.style : {};
  const ps = st.palette;
  const named = palette ?? (typeof ps === "string" ? ps : ps && typeof ps === "object" ? ps.name : undefined);
  const pname = named ?? style.defaults.palette;
  if (!style.palettes[pname]) throw new DeckError(`deck: palette "${pname}" is not in style ${style.id}; the palettes are ${Object.keys(style.palettes).join(", ")}`);
  const pal = { ...style.palettes[pname], name: pname };
  const mapped = brand ? (style.brand ? style.brand(brand) ?? {} : defaultBrandMap(brand, style)) : {};
  const warnings = [...(mapped.notes ?? [])];
  const set = (src, what) => {
    for (const [k, v] of Object.entries(src ?? {})) {
      if (k === "name" || k === "dark") continue;
      if (!COLOUR_KEYS.includes(k)) { warnings.push(`${what}: "${k}" is not a palette colour (${COLOUR_KEYS.join(", ")}); ignored`); continue; }
      if (v === undefined || v === null) continue;
      if (typeof v !== "string" || !HEX.test(v)) throw new DeckError(`${what}: ${k} must be a hex colour like #E5322D, got ${JSON.stringify(v)}`);
      pal[k] = v.toUpperCase();
    }
  };
  let darkGiven = false;
  if (brand && !named) {
    set(mapped.palette, "brand");
    if (typeof mapped.palette?.dark === "boolean") { pal.dark = mapped.palette.dark; darkGiven = true; }
  } else if (brand && mapped.palette) warnings.push(`palette "${pname}" was chosen, so the brand's colours are not applied`);
  if (ps && typeof ps === "object") set(ps, "deck: style.palette");
  if (!darkGiven && pal.ground.toUpperCase() !== style.palettes[pname].ground.toUpperCase()) pal.dark = lightness(pal.ground) < 0.6;

  const fs = st.fonts;
  const fnamed = fonts ?? (typeof fs === "string" ? fs : fs && typeof fs === "object" ? fs.name : undefined);
  const fname = fnamed ?? style.defaults.fonts;
  if (!style.fonts[fname]) throw new DeckError(`deck: fonts "${fname}" is not in style ${style.id}; the pairings are ${Object.keys(style.fonts).join(", ")}`);
  const pair = style.fonts[fname];
  const base = fontBase(style);
  const out = { name: fname };
  for (const slot of ["display", "body", "mono"]) if (pair[slot]) out[slot] = resolveFont(pair[slot], base, `style ${style.id} fonts "${fname}" ${slot}`);
  if (brand && !fnamed) {
    for (const [slot, f] of Object.entries(mapped.fonts ?? {})) if (f?.file && f.family) out[slot] = { ...resolveFont(f, base, `brand font ${slot}`), brand: true };
  } else if (brand && Object.keys(mapped.fonts ?? {}).length) warnings.push(`fonts "${fname}" were chosen, so the brand's fonts are not applied`);

  const density = st.density ?? "speaker";
  // accent-coloured text under 48 px needs 4.5:1: the accent, lifted along its own hue until it gets there
  const accentText = liftTone(pal.accent, pal.ground, 4.5).hex;
  // a data mark (bar, line, dot) needs 3:1 against the ground it is drawn on (WCAG 1.4.11)
  const accentMark = liftTone(pal.accent, pal.ground, 3).hex;
  return { theme: { palette: pal, accentText, accentMark, fonts: out, density, scale: density === "reading" ? 0.8 : 1, safeArea: { ...style.safeArea }, transition: style.transition, brand }, warnings };
}

function fontCss(theme) {
  const seen = new Set();
  let css = "";
  for (const slot of ["display", "body", "mono"]) {
    const f = theme.fonts[slot];
    if (!f) continue;
    const key = [f.family, f.file, f.weight, f.style].join("|");
    if (seen.has(key)) continue;
    seen.add(key);
    const [mime, format] = FONT_TYPES[extname(f.file).toLowerCase()];
    css += `@font-face { font-family: "${cssStr(f.family)}"; src: url(data:${mime};base64,${readFileSync(f.file).toString("base64")}) format("${format}"); font-weight: ${f.weight}; font-style: ${f.style}; font-display: block; }\n`;
  }
  const fam = (slot, generic) => { const f = theme.fonts[slot] ?? theme.fonts.body; return `"${cssStr(f.family)}", ${f.fallback ?? generic}`; };
  const p = theme.palette;
  css += `.deck { --ground: ${p.ground}; --ink: ${p.ink}; --accent: ${p.accent}; --accent2: ${p.accent2 ?? p.accent}; --accent-text: ${theme.accentText}; --accent-mark: ${theme.accentMark}; --muted: ${p.muted}; --paper: ${p.paper ?? p.ground}; ` +
    `--font-display: ${fam("display", "sans-serif")}; --font-body: ${fam("body", "sans-serif")}; --font-mono: ${theme.fonts.mono ? fam("mono", "monospace") : "ui-monospace, monospace"}; ` +
    `--scale: ${theme.scale}; --safe-x: ${theme.safeArea.x}px; --safe-y: ${theme.safeArea.y}px; }\n`;
  return css;
}

// ---------------------------------------------------------------- stand-in glyphs

// The engine's stand-in face (deck/standin: a subset of Inter, OFL) draws common symbols a style's own
// faces often lack: ✓ ✗ arrows № ≈ ≤ ≥ − ± × ÷ currency signs (₹ ₩ ₺ ₽ …), typographic punctuation. For
// every @font-face in the deck (the theme's and the style's own), the build adds a companion under the
// same family, weight, style and stretch with a unicode-range of exactly the characters the deck uses
// that the face lacks (from its cmap), so they never fall back to a system font (C10).
export const STANDIN = JSON.parse(readFileSync(new URL("./standin/standin.json", import.meta.url), "utf8"));
const STANDIN_FILE = new URL("./standin/Standin.woff2", import.meta.url);
let standinData = null;
const standinB64 = () => (standinData ??= readFileSync(STANDIN_FILE).toString("base64"));
/** The stand-in face's file (woff2), for pages that load it themselves (deck/faces.mjs). */
export const standinFile = () => STANDIN_FILE;

const ENTITY = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00A0", rarr: "→", larr: "←", uarr: "↑", darr: "↓", harr: "↔", check: "✓", cross: "✗", middot: "·", bull: "•", ndash: "–", mdash: "—", hellip: "…", times: "×", divide: "÷", minus: "−", plusmn: "±", asymp: "≈", ne: "≠", le: "≤", ge: "≥", euro: "€", pound: "£", yen: "¥", cent: "¢", numero: "№", trade: "™", copy: "©", reg: "®", deg: "°", sect: "§", para: "¶", dagger: "†", Dagger: "‡", permil: "‰", prime: "′", Prime: "″", lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", sbquo: "‚", bdquo: "„", laquo: "«", raquo: "»", lsaquo: "‹", rsaquo: "›", frasl: "⁄", star: "☆", starf: "★" };
/** The characters a deck's HTML and CSS can show: text, entities and CSS escapes decoded. */
export function usedChars(...parts) {
  const out = new Set();
  for (const part of parts) {
    const t = String(part ?? "")
      .replace(/url\([^)]*\)/g, "")
      .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d)))
      .replace(/&([a-z]+);/gi, (m, n) => ENTITY[n] ?? m)
      .replace(/\\([0-9a-f]{1,6})\s?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
    for (const c of t) out.add(c.codePointAt(0));
  }
  return out;
}

// @font-face rules of a stylesheet: { family, weight, style, stretch, range (code points or null), data (base64 or null) }
const FACE_RULE = /@font-face\s*\{([^}]*)\}/g;
function unicodeRange(v) {
  const out = new Set();
  for (const part of String(v).split(",")) {
    const m = /^\s*U\+([0-9a-f?]+)(?:-([0-9a-f]+))?\s*$/i.exec(part);
    if (!m) continue;
    const lo = parseInt(m[1].replace(/\?/g, "0"), 16), hi = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "F"), 16);
    for (let c = lo; c <= hi && c - lo < 0x10000; c++) out.add(c);
  }
  return out;
}
export function fontFaces(css) {
  const out = [];
  for (const m of String(css ?? "").matchAll(FACE_RULE)) {
    const body = m[1];
    const prop = (k) => { const r = new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([^;]+)`, "i").exec(body); return r ? r[1].trim() : null; };
    const family = prop("font-family")?.replace(/^["']|["']$/g, "");
    if (!family) continue;
    const data = /url\(\s*["']?data:[^;,]*;base64,([A-Za-z0-9+/=]+)/.exec(body);
    const range = prop("unicode-range");
    out.push({ family, weight: prop("font-weight") ?? "400", style: prop("font-style") ?? "normal", stretch: prop("font-stretch"), range: range ? unicodeRange(range) : null, data: data ? data[1] : null });
  }
  return out;
}

const charCache = new Map();
const charsOf = (b64) => {
  const key = createHash("sha1").update(b64).digest("hex");
  if (!charCache.has(key)) charCache.set(key, fontChars(Buffer.from(b64, "base64")));
  return charCache.get(key);
};
const rangeOf = (cps) => [...cps].sort((a, b) => a - b).map((c) => `U+${c.toString(16).toUpperCase()}`).join(", ");

/**
 * Stand-in companions for a deck's CSS: for each family + weight + style + stretch declared with
 * @font-face, the characters of `used` that the stand-in draws and none of that group's faces has.
 * Returns { css, companions: [{ family, weight, style, chars }] }.
 */
export function standinCompanions(css, used) {
  const want = [...STANDIN.chars].map((c) => c.codePointAt(0)).filter((c) => used.has(c));
  if (!want.length) return { css: "", companions: [] };
  const groups = new Map();
  for (const f of fontFaces(css)) {
    const key = [f.family.toLowerCase(), f.weight, f.style, f.stretch ?? ""].join("|");
    if (!groups.has(key)) groups.set(key, { f, faces: [] });
    groups.get(key).faces.push(f);
  }
  let out = "";
  const companions = [];
  for (const { f, faces } of groups.values()) {
    if (faces.some((x) => !x.data && !x.range)) continue; // a face we cannot read: leave it alone
    const has = (c) => faces.some((x) => (!x.range || x.range.has(c)) && x.data && charsOf(x.data).has(c));
    const miss = want.filter((c) => !has(c));
    if (!miss.length) continue;
    out += `@font-face { font-family: "${cssStr(f.family)}"; src: url(data:font/woff2;base64,${standinB64()}) format("woff2"); font-weight: ${f.weight}; font-style: ${f.style};${f.stretch ? ` font-stretch: ${f.stretch};` : ""} unicode-range: ${rangeOf(miss)}; font-display: block; }\n`;
    companions.push({ family: f.family, weight: f.weight, style: f.style, chars: String.fromCodePoint(...miss) });
  }
  return { css: out, companions };
}

// ---------------------------------------------------------------- images

const IMAGE_KEYS = new Set(["src", "photo"]);
function imageRefs(slide, i) {
  const refs = [];
  const walk = (v) => {
    if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) { if (IMAGE_KEYS.has(k) && typeof x === "string" && x) refs.push({ slide: i + 1, src: x }); else walk(x); }
  };
  walk(slide);
  return refs;
}

function checkImage(slide, src, base) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(src) && !/^[a-z]:[\\/]/i.test(src)) return { error: `slide ${slide}: image "${src}" must be a file next to deck.json (no URLs or data: links)` };
  const ext = extname(src).toLowerCase();
  if (!IMAGE_TYPES[ext]) return { error: `slide ${slide}: image "${src}" is not an allowed type; use jpg, jpeg, png, webp, gif or svg` };
  const abs = resolve(base, src);
  if (!existsSync(abs) || !statSync(abs).isFile()) return { error: `slide ${slide}: image file "${src}" not found (looked for ${abs})` };
  return { abs, mime: IMAGE_TYPES[ext], size: statSync(abs).size };
}

// ---------------------------------------------------------------- build

// Charts in a deck keep the minimum type: labels never shrink below 24 (chart units; draw a chart near
// 1:1 so a unit is a pixel) unless the style asks for less with minPx.
const deckCharts = { ...charts, bars: (d, o = {}) => charts.bars(d, { minPx: 24, ...o }), line: (d, o = {}) => charts.line(d, { minPx: 24, ...o }) };

const runtime = (f) => readFileSync(new URL(`./${f}`, import.meta.url), "utf8");

/**
 * Build a deck. deckPath: deck.json; style: a style module; out: the output folder (deck.html is
 * written there; omit to only return the html); brand: --brand (path, saved name, false or "none");
 * palette, fonts: names that beat deck.json. Throws DeckError (or BrandError) on bad input.
 */
export async function buildDeck({ deckPath, style, out = null, brand, palette, fonts, measure } = {}) {
  checkStyle(style, { strict: true });
  if (!deckPath || !existsSync(deckPath)) throw new DeckError(`deck.json not found: ${deckPath}`);
  let raw;
  try { raw = JSON.parse(readFileSync(deckPath, "utf8").replace(/^\uFEFF/, "")); } catch (e) { throw new DeckError(`${deckPath} is not valid JSON (${e.message})`); }
  const { deck, warnings: dropped } = normalizeWithWarnings(raw);
  const v = validate(deck, { style });
  if (v.errors.length) throw new DeckError(v.errors);
  const warnings = [...dropped, ...v.warnings];
  const info = [];
  const deckDir = dirname(resolve(deckPath));

  const def = style.palettes[style.defaults.palette];
  const b = await loadBrand({ spec: deck, specDir: deckDir, flag: brand, skill: { paper: def.paper ?? def.ground }, log: (m) => info.push(m) });
  const t = resolveTheme(deck, style, { palette, fonts, brand: b });
  const theme = t.theme;
  warnings.push(...t.warnings);
  // brand faces: measured advances (deck/faces.mjs), or a wide fallback and a warning
  warnings.push(...(await measureFaces(theme.fonts, { chrome: measure === false ? false : undefined })));
  if (b) for (const n of [...b.notes, ...b.fixes]) info.push(`brand: ${n}`);

  const css = String(style.css(theme) ?? "");
  const cssProblems = checkStyleCss(css).map((m) => m.replace(/^style CSS/, `style CSS of ${style.id}`));
  if (cssProblems.length) throw new DeckError(cssProblems);

  // images: every src / photo field, checked before rendering
  const imgs = new Map(), problems = [];
  deck.slides.forEach((s, i) => {
    for (const r of imageRefs(s, i)) {
      if (imgs.has(r.src)) continue;
      const c = checkImage(r.slide, r.src, deckDir);
      if (c.error) problems.push(c.error);
      else imgs.set(r.src, c);
    }
  });
  if (problems.length) throw new DeckError(problems);
  const unique = new Map();
  for (const c of imgs.values()) unique.set(c.abs, c);
  const bytes = [...unique.values()].reduce((a, c) => a + c.size, 0);
  const mode = bytes > IMAGE_INLINE_LIMIT ? "assets" : "inline";
  if (mode === "assets" && !out) throw new DeckError(`images total ${MB(bytes)}, over the 25 MB inline limit; give an output folder so they can go in assets/`);
  const assetsDir = mode === "assets" ? join(out, "assets") : null;
  const urls = new Map();
  let n = 0;
  const urlFor = (c) => {
    if (urls.has(c.abs)) return urls.get(c.abs).url;
    let url, name = null;
    if (mode === "inline") url = `data:${c.mime};base64,${readFileSync(c.abs).toString("base64")}`;
    else { name = `${String(++n).padStart(2, "0")}-${basename(c.abs)}`; url = `assets/${encodeURIComponent(name)}`; }
    urls.set(c.abs, { url, name, abs: c.abs });
    return url;
  };
  if (mode === "assets") warnings.push(`images total ${MB(bytes)}, over the 25 MB inline limit; ${unique.size} copied to assets/ next to deck.html (keep that folder with the file)`);

  // render
  // the width of a text in a theme face: measured advances for a brand face, else its wide fallback
  const textWidth = (slot, text, size, o = {}) => advancesWidth(text, { font: theme.fonts[slot] ?? theme.fonts.body, size, ...o });
  const total = deck.slides.length;
  const ornaments = style.ornaments ?? {};
  const sections = deck.slides.map((s, i) => {
    let layout = s.layout, foreign = null, stepLayout = s.layout;
    if (!LAYOUTS.includes(layout)) {
      if (style.signature?.[layout]) stepLayout = style.signature[layout].fallback;
      else { foreign = layout; layout = stepLayout = signatureFallback(layout); }
    }
    const steps = s.steps === true && STEP_LAYOUTS.has(stepLayout);
    const ctx = {
      theme, chart: deckCharts, esc, inline, contact: contactHtml, initials, index: i + 1, total, deck, layout, textWidth,
      step: (k) => (steps && Number.isInteger(k) && k >= 1 ? ` data-step="${k}"` : ""),
      img: (src) => {
        let c = imgs.get(src);
        if (!c) { c = checkImage(i + 1, String(src ?? ""), deckDir); if (c.error) throw new DeckError(c.error); imgs.set(src, c); }
        return urlFor(c);
      },
      ornament: (name) => (typeof ornaments[name] === "function" ? String(ornaments[name](ctx) ?? "") : ""),
    };
    let inner;
    try { inner = style.layouts[layout](s, ctx); } catch (e) {
      if (e instanceof DeckError) throw e;
      throw new DeckError(`slide ${i + 1}: the ${style.id} "${layout}" layout failed: ${e.message}`, { cause: e });
    }
    if (typeof inner !== "string") throw new DeckError(`slide ${i + 1}: the ${style.id} "${layout}" layout must return an HTML string`);
    const notes = Array.isArray(s.notes) ? s.notes.join("\n") : s.notes;
    return `<section class="slide" data-layout="${esc(layout)}" data-index="${i + 1}"${foreign ? ` data-signature="${esc(foreign)}"` : ""}>\n${inner}\n<aside class="notes">${esc(notes ?? "")}</aside>\n</section>`;
  });

  const p = theme.palette;
  const faceCss = fontCss(theme) + css;
  const glyphs = standinCompanions(faceCss, usedChars(sections.join("\n"), css, deck.title));
  const html = `<!doctype html>
<html lang="${esc(deck.lang ?? "en")}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="Sketo deck, style ${esc(style.id)}">
<title>${esc(deck.title)}</title>
<style>
${runtime("runtime.css")}
</style>
<style>
${faceCss}${glyphs.css}
</style>
</head>
<body>
<main class="deck" data-transition="${style.transition}" data-style="${esc(style.id)}" data-palette="${esc(p.name)}" data-density="${theme.density}"${p.dark ? " data-dark" : ""}>
${sections.join("\n")}
</main>
<script>
${runtime("runtime.js")}
</script>
</body>
</html>
`;

  let htmlPath = null;
  if (out) {
    mkdirSync(out, { recursive: true });
    if (assetsDir) {
      mkdirSync(assetsDir, { recursive: true });
      for (const u of urls.values()) if (u.name) copyFileSync(u.abs, join(assetsDir, u.name));
    }
    htmlPath = join(out, "deck.html");
    writeFileSync(htmlPath, html);
  }
  return { html, htmlPath, slides: total, warnings, info, sizeBytes: Buffer.byteLength(html), assetsDir, theme, images: { mode, count: unique.size, bytes }, companions: glyphs.companions };
}

// ---------------------------------------------------------------- CLI

export const USAGE = "usage: node build.mjs <deck.json> <output folder> [--no-export] [--palette name] [--fonts name] [--brand path|name|none]";

export function parseArgs(argv) {
  const o = { positional: [], export: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { const v = argv[++i]; if (v === undefined || v.startsWith("--")) throw new DeckError(`${a} needs a value\n${USAGE}`); return v; };
    if (a === "-h" || a === "--help") o.help = true;
    else if (a === "--no-export") o.export = false;
    else if (a === "--palette") o.palette = val();
    else if (a === "--fonts") o.fonts = val();
    else if (a === "--brand") o.brand = val();
    else if (a.startsWith("-")) throw new DeckError(`unknown option ${a}\n${USAGE}`);
    else o.positional.push(a);
  }
  return o;
}

// After a successful build, each step gets { style, opts, out, result, io } and returns an exit code
// (0 to go on). The export and checks join here (exit 2 Chrome missing, 3 checks failed).
const AFTER_BUILD = [];

/** Register a step for runCli to run after a successful build, in order. Returns a function that removes it. */
export function addAfterBuild(fn) {
  if (typeof fn !== "function") throw new TypeError("addAfterBuild: a function ({ style, opts, out, result, io }) => exit code");
  AFTER_BUILD.push(fn);
  return () => { const i = AFTER_BUILD.indexOf(fn); if (i >= 0) AFTER_BUILD.splice(i, 1); };
}

/**
 * The whole CLI for a style skill's scripts/build.mjs: `process.exitCode = await runCli(style)`.
 * Returns the exit code: 0 ok, 1 bad input (usage, deck.json, brand, style or images). Unless --no-export,
 * it loads check.mjs, whose step exports the PDF, PNGs and contact sheet and runs the checks: 2 when
 * Chrome is missing (deck.html is still written), 3 when a check fails.
 */
export async function runCli(style, argv = process.argv.slice(2), io = console) {
  let opts;
  try { opts = parseArgs(argv); } catch (e) { io.error(e.message); return 1; }
  if (opts.help) {
    io.log(`${USAGE}\n\n${style?.name ?? "deck"}: palettes ${Object.keys(style?.palettes ?? {}).join(", ")}; fonts ${Object.keys(style?.fonts ?? {}).join(", ")}`);
    return 0;
  }
  if (opts.positional.length !== 2) { io.error(USAGE); return 1; }
  const [deckPath, out] = opts.positional.map((p) => resolve(p));
  let result;
  try {
    result = await buildDeck({ deckPath, style, out, brand: opts.brand, palette: opts.palette, fonts: opts.fonts, measure: opts.export ? undefined : false });
  } catch (e) {
    if (e instanceof DeckError || e instanceof BrandError) { io.error(e.message); return 1; }
    throw e;
  }
  for (const l of result.info) io.log(l);
  for (const w of result.warnings) io.error(`warning: ${w}`);
  const where = result.images.count ? (result.assetsDir ? `, ${result.images.count} images in assets/` : `, ${result.images.count} images inlined`) : "";
  io.log(`wrote ${result.htmlPath} (${result.slides} slides, ${MB(result.sizeBytes)}${where})`);
  if (opts.export) await import("./check.mjs"); // registers the export and checks (exit 2 or 3)
  for (const step of AFTER_BUILD) {
    const code = await step({ style, opts, out, result, io });
    if (code) return code;
  }
  return 0;
}
