// Fitting type to its box before the browser sees it: string widths from the bundled faces' real advance
// widths (metrics.mjs), greedy word wrap, and the largest size at which a set of texts fits a box.
// A brand face has no table: it is measured with the advances the build measured in Chrome
// (deck/faces.mjs; a wide fallback without Chrome), given as `face.font` (the theme font).
import { METRICS } from "./metrics.mjs";
import { advancesWidth, symbolAdvance, wrapContact, wrapLines } from "./deck/measure.mjs";

const SAFETY = 1.05; // bold runs, kerning and rounding: measure a little wide
const plain = (t) => String(t ?? "").replace(/\*\*|\*/g, "");

// a face's printable-ASCII advances (metrics.mjs, 1/1000 em) as a { ch: em } table, cached per face and weight
const TABLES = new Map();
function table(face) {
  const m = METRICS[face.family];
  if (!m) return null;
  const ws = Object.keys(m).map(Number);
  const w = ws.reduce((a, b) => (Math.abs(b - face.weight) < Math.abs(a - face.weight) ? b : a));
  const key = `${face.family}/${w}`;
  if (!TABLES.has(key)) TABLES.set(key, Object.fromEntries(m[String(w)].map((u, i) => [String.fromCharCode(32 + i), u / 1000])));
  return TABLES.get(key);
}

const DIGITS = "0123456789";
// the table with every figure at the widest figure's advance: tabular figures (font-variant-numeric)
function tabular(row, key) {
  if (!TABLES.has(key)) { const d = Math.max(...[...DIGITS].map((c) => row[c])); TABLES.set(key, { ...row, ...Object.fromEntries([...DIGITS].map((c) => [c, d])) }); }
  return TABLES.get(key);
}

/**
 * Width in px of `text` set in `face` ({ family, weight, caps?, track? (em), tnum? }) at `size` px. tnum:
 * the text is set with tabular figures (the stats values and bar values), each figure as wide as the
 * widest one, which in a proportional face (Archivo, a brand's) is wider than its own figures.
 */
export function textWidth(text, face, size) {
  const t = face.caps ? plain(text).toUpperCase() : plain(text);
  let row = table(face);
  if (!row) {
    const opts = { font: face.font, size, tracking: face.track ?? 0, weight: face.weight };
    if (!face.tnum) return advancesWidth(t, opts) * SAFETY;
    const figs = [...t].filter((c) => DIGITS.includes(c)).length;
    const fig = Math.max(...[...DIGITS].map((c) => advancesWidth(c, opts)));
    return (advancesWidth([...t].filter((c) => !DIGITS.includes(c)).join(""), opts) + figs * fig) * SAFETY;
  }
  if (face.tnum) row = tabular(row, `${face.family}/${face.weight}/tnum`);
  // the engine's one rule (deck/measure.mjs symbolAdvance): a character outside the face's ASCII table
  // (accented Latin, a symbol the face draws or the engine's stand-in draws for it) counts at the wider of
  // a wide letter (0.62 em; a full em from U+2000 on, CJK) and the stand-in's advance, so ★ № ✓ never
  // count narrower than they are drawn
  let em = 0;
  for (const ch of t) em += symbolAdvance(ch, { table: row, em: ch.codePointAt(0) < 0x2000 ? 0.62 : 1, weight: face.weight });
  return (em + (face.track ?? 0) * t.length) * size * SAFETY;
}

/** Lines `text` wraps to at `size` px in `width` px, breaking where Chrome does (a run wider than the line breaks across lines, as overflow-wrap does). */
export function lineCount(text, face, size, width) {
  return wrapLines(plain(text), { max: width, width: (w) => textWidth(w, face, size), space: textWidth(" ", face, size), on: "split" });
}

/** Lines a contact takes as ctx.contact draws it (broken only after @ / , or at a space, never at a hyphen
 *  or a dot); Infinity when a run is wider than the line. */
export function contactLines(text, face, size, width) {
  return wrapContact(plain(text), { max: width, width: (w) => textWidth(w, face, size), space: textWidth(" ", face, size) });
}

/**
 * The largest whole px size from `max` down to `min` at which every text fits `width`, in at most
 * `maxLines` lines each, and the stack of all of them (line height `lh`, `gap` em between texts) fits
 * `height`. Returns `min` when nothing larger fits (the export checks then have the last word).
 */
export function fitSize(texts, face, { width, max, min = 24, maxLines = 99, height = Infinity, lh = 1.3, gap = 0 }) {
  const list = (Array.isArray(texts) ? texts : [texts]).filter((t) => plain(t).trim());
  for (let z = Math.floor(max); z > min; z--) {
    let h = 0, ok = true;
    for (const t of list) {
      const n = lineCount(t, face, z, width);
      if (n > maxLines) { ok = false; break; }
      h += n * z * lh;
    }
    if (ok && h + Math.max(0, list.length - 1) * gap * z <= height) return z;
  }
  return Math.ceil(min);
}

/** Height in px of `text` wrapped at `size` in `width`, at line height `lh`. */
export const blockHeight = (text, face, size, width, lh) => lineCount(text, face, size, width) * size * lh;
