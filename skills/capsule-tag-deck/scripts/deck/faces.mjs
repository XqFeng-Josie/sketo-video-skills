// sketo-shared deck 1.4.1 sha256:d5c2ad86ae8d82938a85980a1a7e17f6eacb6c4db461eb814c1d16d4884cb5d9: copied from skills/_shared; edit there and re-sync
// Brand faces measured, not guessed. A style fits its own type with metrics tables; a brand's display,
// body or mono face has no table, and an average advance guessed for it is too narrow for a wide face
// (Syne, Archivo Expanded). So the build measures each brand face once in Chrome: the font file is loaded
// in a blank page and canvas measureText gives the advance of every character from U+0020 to U+017F (and
// common punctuation, and the stand-in's symbols, drawn by the stand-in where the face lacks them, as the
// deck declares it: deck/build.mjs) at the weight the deck declares for that face (its @font-face weight: one weight,
// or for a range like "100 900" every 100 inside it, so a variable font is measured at the instances the
// deck can show), in the face's style, as a share of the size. The result is cached by the font file's
// sha256, the style and the declared weight under the OS temp folder, so one file used at two weights
// (display 700, body 400) gets two tables. Without Chrome, the face gets a deliberately wide fallback (0.74 em, capitals 0.84 em) and
// the build warns.
//
//   import { measureFaces } from "./deck/faces.mjs";
//   const notes = await measureFaces(theme.fonts);   // brand faces gain widths, avgEm, capsEm, measured
//   // then deck/measure.mjs advancesWidth(text, { font, size, weight }) in a style's fitting code
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome, launch, removeProfileSync } from "../chrome.mjs";
import { fontChars } from "./cmap.mjs";

/** The advance a brand face gets when it could not be measured: wide, so text fails closed. */
export const FACE_FALLBACK = { em: 0.74, caps: 0.84 };
const VERSION = 3;
/** The weights a declared font-weight covers: one weight, or every 100 within a range (ends included). */
export function faceWeights(weight) {
  const [a, b] = String(weight ?? 400).trim().split(/\s+/).map(Number);
  const lo = Number.isFinite(a) ? a : 400, hi = Number.isFinite(b) ? b : lo;
  if (hi <= lo) return [lo];
  const out = [lo];
  for (let w = Math.ceil(lo / 100) * 100; w < hi; w += 100) if (w > lo) out.push(w);
  out.push(hi);
  return out;
}
const EXTRA = "‐‑–—‘’‚“”„•…′″€₹™−∕×÷";
const STANDIN = JSON.parse(readFileSync(new URL("./standin/standin.json", import.meta.url), "utf8"));
const STANDIN_FILE = new URL("./standin/Standin.woff2", import.meta.url);
/** The characters measured: U+0020-U+007E, U+00A0-U+017F, common punctuation and the stand-in's symbols. */
export const FACE_CHARS = (() => {
  let s = "";
  for (let c = 0x20; c <= 0x7e; c++) s += String.fromCharCode(c);
  for (let c = 0xa0; c <= 0x17f; c++) s += String.fromCharCode(c);
  return [...new Set(s + EXTRA + STANDIN.chars)].join("");
})();
export const FACE_CACHE = join(tmpdir(), "sketo-deck-faces");

const sha = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
const AVG = /[A-Za-z0-9]/, CAPS = /[A-Z]/;
const mean = (t, re) => { const v = Object.entries(t).filter(([c]) => re.test(c)).map(([, w]) => w); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0; };

// The page side: load each face from base64 with its declared weight (or range), then measure every
// character at each weight it covers.
const PAGE = String.raw`(async (faces, chars) => {
  const out = [];
  const cv = document.createElement("canvas").getContext("2d");
  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const bin = atob(f.data), buf = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) buf[k] = bin.charCodeAt(k);
    const fam = "__sketo_face_" + i;
    const ff = new FontFace(fam, buf, { weight: f.weight, style: f.style });
    try { await ff.load(); } catch (e) { out.push({ error: String(e && e.message || e) }); continue; }
    document.fonts.add(ff);
    // the engine's stand-in for the characters this face lacks, as the deck declares it (deck/build.mjs)
    if (f.range) {
      const sb = atob(f.standin), sbuf = new Uint8Array(sb.length);
      for (let k = 0; k < sb.length; k++) sbuf[k] = sb.charCodeAt(k);
      const sf = new FontFace(fam, sbuf, { weight: f.weight, style: f.style, unicodeRange: f.range });
      try { await sf.load(); document.fonts.add(sf); } catch (e) {}
    }
    const widths = {};
    for (const w of f.weights) {
      cv.font = f.style + " " + w + " 1000px " + fam;
      const t = {};
      for (const ch of chars) t[ch] = Math.round(cv.measureText(ch).width) / 1000;
      widths[w] = t;
    }
    out.push({ widths });
  }
  return out;
})`;

/**
 * Measure faces in Chrome: [{ file, weight, style }] -> [{ widths: { [weight]: { [ch]: em } } } | { error }].
 * Throws when Chrome cannot start.
 */
export async function measureInChrome(faces, { chrome = findChrome() } = {}) {
  if (!chrome) throw new Error("Chrome not found");
  const tmp = mkdtempSync(join(tmpdir(), "sketo-deck-faces-"));
  const profile = join(tmp, "profile");
  let browser = null;
  try {
    browser = await launch({ chrome, profile, width: 400, height: 300, scale: 1 });
    const s = browser.session;
    const standin = readFileSync(STANDIN_FILE).toString("base64");
    const arg = JSON.stringify(faces.map((f) => {
      const buf = readFileSync(f.file), has = fontChars(buf);
      const lack = [...STANDIN.chars].filter((c) => !has.has(c.codePointAt(0)));
      return { data: buf.toString("base64"), weight: String(f.weight ?? 400), weights: faceWeights(f.weight), style: f.style ?? "normal", standin, range: lack.length && has.size ? lack.map((c) => "U+" + c.codePointAt(0).toString(16).toUpperCase()).join(", ") : "" };
    }));
    return await s.evaluate(`${PAGE}(${arg}, ${JSON.stringify(FACE_CHARS)})`);
  } finally {
    if (browser) { try { browser.close(); } catch {} }
    removeProfileSync(browser?.proc, profile);
    try { rmSync(tmp, { recursive: true, force: true }); } catch {}
  }
}

function attach(f, widths) {
  f.widths = widths;
  f.measured = true;
  f.avgEm = Math.max(...Object.values(widths).map((t) => mean(t, AVG)));
  f.capsEm = Math.max(...Object.values(widths).map((t) => mean(t, CAPS)));
}
function fallback(f) {
  f.widths = null;
  f.measured = false;
  f.avgEm = FACE_FALLBACK.em;
  f.capsEm = FACE_FALLBACK.caps;
}

/**
 * Give every brand face in a theme's fonts (entries with brand: true) its measured advances: widths
 * ({ [weight]: { [ch]: em } }), avgEm and capsEm (the widest declared weight's averages) and measured: true;
 * from the cache when the file was measured before. chrome: false (--no-export; the cache is not read
 * either, so the build is the same on every machine), no Chrome found, or Chrome failing gives the wide
 * fallback instead (measured: false) and a note. Returns the notes (warnings).
 */
export async function measureFaces(fonts, { chrome = undefined, cacheDir = FACE_CACHE } = {}) {
  const notes = [];
  const todo = [];
  for (const slot of ["display", "body", "mono"]) {
    const f = fonts?.[slot];
    if (!f || !f.brand || f.widths !== undefined) continue;
    if (chrome === false) { todo.push({ slot, f, path: null }); continue; } // deterministic: no cache either
    const key = `${sha(f.file)}-${f.style ?? "normal"}-${String(f.weight ?? 400).trim().replace(/\s+/g, "_")}-v${VERSION}`;
    const path = join(cacheDir, `${key}.json`);
    let cached = null;
    if (existsSync(path)) { try { cached = JSON.parse(readFileSync(path, "utf8")); } catch { cached = null; } }
    if (cached?.widths) attach(f, cached.widths);
    else todo.push({ slot, f, path });
  }
  if (!todo.length) return notes;
  const bin = chrome === false ? null : chrome || findChrome();
  let res = null, why = bin ? "" : chrome === false ? "a --no-export build does not open Chrome" : "Chrome was not found";
  if (bin) {
    try { res = await measureInChrome(todo.map((t) => t.f), { chrome: bin }); } catch (e) { why = `Chrome could not measure it (${e.message})`; }
  }
  todo.forEach((t, i) => {
    const r = res?.[i];
    if (r?.widths) {
      attach(t.f, r.widths);
      try { mkdirSync(cacheDir, { recursive: true }); writeFileSync(t.path, JSON.stringify({ family: t.f.family, widths: r.widths })); } catch {}
      return;
    }
    fallback(t.f);
    notes.push(`brand ${t.slot} face ${t.f.family} was not measured (${r?.error ?? why}); it is fitted with a wide fallback advance (${FACE_FALLBACK.em} em, capitals ${FACE_FALLBACK.caps} em), so its type may set smaller than it needs to`);
  });
  return notes;
}
