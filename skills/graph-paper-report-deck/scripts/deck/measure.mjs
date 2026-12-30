// sketo-shared deck 1.4.1 sha256:ad214346cc462933874a4533432a12666710e34d7bc787f4a9c16222682585b9: copied from skills/_shared; edit there and re-sync
// Line estimates for fitting type before the browser sees it, breaking where Chrome breaks: at spaces,
// and after a hyphen or slash that a letter follows, or after an en or em dash. A no-break space glues
// words, as it does in Chrome. Widths come from the style (an average advance, or a metrics table).
//
//   import { pieces, runs, longestRun, wrapLines, symbolAdvance, faceHas } from "./deck/measure.mjs";
//   wrapLines("A community-supported, farm-to-table programme", { max: 420, width: (s) => s.length * 22 })
//
// wrapLines returns Infinity when a piece is wider than the line (on: "fail", the default), so a fit
// ladder steps down; with on: "split" the piece breaks across lines (overflow-wrap: anywhere).

import { readFileSync } from "node:fs";
import { fontChars } from "./cmap.mjs";

/** Where a word may break: after - or / before a letter, after – or — before anything. */
export const BREAK_AFTER = /(?<=[^\s][-/])(?=\p{L})|(?<=[^\s][–—])(?=\S)/u;
/** The pieces Chrome may break a word into: "farm-to-table" -> ["farm-", "to-", "table"]. */
export const pieces = (word) => String(word).split(BREAK_AFTER);
/**
 * The pieces ctx.contact (build.mjs contactHtml) may break a contact word into: only after @ / and ,
 * never at a hyphen or a dot: "maria@tide-pool.example.com," -> ["maria@", "tide-pool.example.com,"].
 */
export const contactPieces = (word) => String(word).split(/(?<=[@/,])(?=\S)/);
/** Words of a text, split at ordinary white space only (a no-break space keeps its words together). */
export const wordsOf = (text) => String(text ?? "").split(/[ \t\n\r\f]+/).filter(Boolean);
/** Every unbreakable run of a text. */
export const runs = (text) => wordsOf(text).flatMap(pieces);
/** The widest unbreakable run: width(s) in px, or characters when no width is given. */
export const longestRun = (text, width = (s) => s.length) => Math.max(0, ...runs(text).map((r) => width(r)));

/**
 * Lines `text` takes with greedy wrap in `max` px. width(s) gives a string's px; space is a space's px
 * (default width(" ")). A piece wider than the line: on "fail" -> Infinity, on "split" -> it runs over
 * ceil(w / max) lines. An empty text takes 0 lines. split(word): where a word may break (default pieces;
 * contactPieces for a contact, or use wrapContact).
 */
export function wrapLines(text, { max, width, space, on = "fail", split = pieces }) {
  const ws = wordsOf(text);
  if (!ws.length) return 0;
  const sp = space ?? width(" ");
  let n = 1, x = 0;
  for (const w of ws) {
    const ps = split(w);
    for (let k = 0; k < ps.length; k++) {
      const pw = width(ps[k]);
      const gap = k === 0 && x > 0 ? sp : 0;
      if (pw > max) {
        if (on !== "split") return Infinity;
        if (x > 0) n++;
        n += Math.ceil(pw / max) - 1;
        x = pw - (Math.ceil(pw / max) - 1) * max;
        continue;
      }
      if (x === 0) x = pw;
      else if (x + gap + pw <= max) x += gap + pw;
      else { n++; x = pw; }
    }
  }
  return n;
}

/** wrapLines for a closing contact set through ctx.contact: it breaks at spaces and after @ / , only. */
export const wrapContact = (text, opts) => wrapLines(text, { ...opts, split: contactPieces });
/** The widest run of a contact that ctx.contact keeps whole, in px (width(s)) or characters. */
export const longestContactRun = (text, width = (s) => s.length) => Math.max(0, ...wordsOf(text).flatMap(contactPieces).map((r) => width(r)));

/** wrapLines with a flat advance: each character `em` × `size` px wide, a space `spaceEm` of that. */
export const wrapEm = (text, { size, em, max, spaceEm = 0.5, on }) => wrapLines(text, { max, width: (s) => [...s].length * em * size, space: em * size * spaceEm, on });

// ---------------------------------------------------------------- the stand-in face

const STANDIN = JSON.parse(readFileSync(new URL("./standin/standin.json", import.meta.url), "utf8"));
/** The characters the engine's stand-in face draws for any face that lacks them (deck/build.mjs). */
export const STANDIN_CHARS = STANDIN.chars;
/**
 * The advance in em of `ch` as the stand-in draws it at `weight` (nearest 100), or null when the stand-in
 * does not have it. A style's own metrics table that lacks a symbol (✓, →, №, ₹ …) can use this: the
 * build gives the face the stand-in's glyph for it.
 */
export function standinAdvance(ch, weight = 400) {
  const w = Math.min(900, Math.max(100, Math.round((Number(weight) || 400) / 100) * 100));
  return STANDIN.widths[String(w)]?.[ch] ?? null;
}

/**
 * THE rule for a style's own width table (since deck 1.4.1). The advance in em of `ch` in a bundled face
 * that a style fits with a metrics table: table[ch] when the table has it and the face draws it; for any
 * other character (one the face lacks, which the build draws with the stand-in; or a symbol outside the
 * table, which the face may draw itself) max(em, the stand-in's advance), so a symbol is never counted
 * narrower than the stand-in draws it (★ 1.04 em, № 1.1 em, ✓ 0.88 em against a 0.6 em average).
 *   table:  { [ch]: em } the style measured for the face (or null: every character takes the fallback)
 *   em:     the style's fallback advance for a character outside the table (its average, e.g. 0.62)
 *   has:    (ch) => boolean, the face's cmap (faceHas(file)); omitted: a table entry is trusted
 *   weight: the CSS weight the text is set at (the stand-in's advance at the nearest 100); omitted: the
 *           widest advance over 100-900, safe when the weight is not known
 *   symbolAdvance("★", { table: m, em: 0.62, has: faceHas(file), weight: 700 })   // 1.0449
 */
export function symbolAdvance(ch, { table = null, em, has = null, weight } = {}) {
  const c = ch === "\u00A0" ? " " : String(ch);
  const own = table ? table[c] : undefined;
  const drawn = !has || has(c);
  if (own !== undefined && own !== null && drawn) return own;
  const fb = Number(em);
  if (!Number.isFinite(fb)) throw new TypeError("symbolAdvance: em (the style's fallback advance) is required");
  return Math.max(fb, standinWidest(c, weight) ?? 0, drawn ? 0 : own ?? 0);
}
/** The width in em (no size) of `text` by symbolAdvance with the same options; tracking: em per character. */
export function symbolWidth(text, { upper = false, tracking = 0, ...opts } = {}) {
  const t = upper ? String(text ?? "").toUpperCase() : String(text ?? "");
  let w = 0;
  for (const c of t) w += symbolAdvance(c, opts) + tracking;
  return w;
}
/** A per-character advance function (ch) => em by symbolAdvance with fixed options. */
export const symbolAdvanceFn = (opts) => (ch) => symbolAdvance(ch, opts);

// the stand-in's advance at a weight, or with none the widest over its weights
function standinWidest(ch, weight) {
  if (weight !== undefined && weight !== null && weight !== "widest") return standinAdvance(ch, weight);
  let best = null;
  for (const t of Object.values(STANDIN.widths)) if (t[ch] !== undefined && (best === null || t[ch] > best)) best = t[ch];
  return best;
}

const HAS = new Map();
/**
 * The characters a bundled font file draws, as (ch) => boolean (deck/cmap.mjs fontChars; cached per path).
 * file: a path, a file URL, or the font's bytes. An unreadable font draws nothing (every character then
 * takes the symbolAdvance fallback, which fails closed).
 */
export function faceHas(file) {
  const key = Buffer.isBuffer(file) || file instanceof Uint8Array ? null : String(file instanceof URL ? file.href : file);
  let set = key ? HAS.get(key) : null;
  if (!set) {
    try { set = fontChars(key === null ? file : readFileSync(file)); } catch { set = new Set(); }
    if (key) HAS.set(key, set);
  }
  return (ch) => set.has(String(ch).codePointAt(0));
}

// ---------------------------------------------------------------- brand faces (measured by the build)

/**
 * The table of a measured face at the weight nearest `weight` (deck/faces.mjs), or null. With no weight
 * (or "widest"), the table of its widest weight: safe when the CSS weight of a brand face is not known.
 */
export function advancesAt(font, weight) {
  const ws = font?.widths;
  if (!ws) return null;
  if (weight === undefined || weight === null || weight === "widest") {
    const sum = (t) => Object.values(t).reduce((a, v) => a + v, 0);
    return Object.values(ws).reduce((best, t) => (!best || sum(t) > sum(best) ? t : best), null);
  }
  const w = Number(weight) || 400;
  const best = Object.keys(ws).map(Number).sort((a, b) => Math.abs(a - w) - Math.abs(b - w) || b - a)[0];
  return ws[best] ?? null;
}

/**
 * Width in px of `text` in a face at `size` px. font: a theme font; a brand face carries the advances
 * the build measured (widths, avgEm, capsEm; deck/faces.mjs) at `weight` (the nearest measured weight;
 * omitted: the widest), a face with none uses fallbackEm (default
 * its avgEm, else 0.74 em; 0.84 em when upper). upper: the text is set in capitals (text-transform);
 * tracking: letter-spacing in em per character; margin: a factor for safety (default 1.03 measured,
 * 1 for the fallback, which is already wide). A character the table lacks counts by symbolAdvance: the
 * wider of the face's average and the stand-in's advance.
 */
export function advancesWidth(text, { font = null, size = 1, weight, upper = false, tracking = 0, margin, fallbackEm } = {}) {
  const t = upper ? String(text ?? "").toUpperCase() : String(text ?? "");
  const table = advancesAt(font, weight);
  const avg = upper ? font?.capsEm ?? 0.84 : font?.avgEm ?? 0.74;
  let em = 0, n = 0;
  for (const c of t) {
    const ch = c === "\u00A0" ? " " : c;
    em += table ? symbolAdvance(ch, { table, em: avg, weight: weight ?? 700 }) : fallbackEm ?? avg;
    n++;
  }
  return (em + tracking * n) * size * (margin ?? (table ? 1.03 : 1));
}

/** A width function (s) => px for wrapLines, from advancesWidth with fixed options. */
export const advancesFn = (opts) => (s) => advancesWidth(s, opts);

/**
 * A flat average advance (em per character) for a theme font, for styles that fit with one average:
 * with `text`, that text's measured width over its length; without, the face's avgEm (capsEm when upper),
 * times the 3% margin when measured. A face with no measured advances gives the wide fallback (0.74 em,
 * capitals 0.84 em).
 */
export function faceEm(font, { text, upper = false, weight } = {}) {
  const t = text === undefined ? "" : String(text);
  if (t.length) return advancesWidth(t, { font, size: 1, upper, weight }) / [...(upper ? t.toUpperCase() : t)].length;
  const em = upper ? font?.capsEm ?? 0.84 : font?.avgEm ?? 0.74;
  return em * (font?.widths ? 1.03 : 1);
}
