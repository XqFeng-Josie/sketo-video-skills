// Text measuring for gallery-essay-deck: greedy word wrap with the bundled faces' advance widths
// (metrics.mjs), breaking where Chrome does (deck/measure.mjs), so each layout can take the largest type
// that fits its box. A brand face has no table: it is fitted with the advances the build measured in
// Chrome (deck/faces.mjs; a wide fallback without Chrome).
import { METRICS } from "./metrics.mjs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { wrapLines, wrapContact, longestRun as sharedLongestRun, advancesWidth, symbolAdvance, faceHas } from "./deck/measure.mjs";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
/** The characters a bundled face draws (its cmap), so a character it lacks counts at the stand-in's advance. */
const hasOf = (f) => (f.file ? faceHas(resolve(ROOT, f.file)) : null);

export const plain = (t) => String(t ?? "").replace(/\*\*?([^*]+?)\*\*?/g, "$1");
export { wordCount as words } from "./deck/schema.mjs";

/** Tracking (em) of display figures: stats values and the big number. */
export const FIG_TRACK = 0.025;
/** Tracking (em) of the typed (mono) labels. */
export const MONO_TRACK = 0.02;

/** The numeric weight a face is set at: its declared weight, or the lower end of a range. */
export const weightOf = (f, fallback = 400) => {
  const n = parseInt(String(f?.weight ?? fallback), 10);
  return Number.isFinite(n) ? n : fallback;
};

/** The weight the display face is drawn at: light for the bundled italics, the brand's own otherwise. */
export const DISPLAY_WEIGHT = { Newsreader: 300, Fraunces: 300, "Bodoni Moda": 400 };
export const displayWeight = (theme) => {
  const f = theme.fonts.display;
  return f.brand ? weightOf(f, 400) : DISPLAY_WEIGHT[f.family] ?? weightOf(f, 400);
};

// role -> [font slot, weight (null: the display weight), tracking (em)]
const ROLES = {
  display: ["display", null, 0],
  // display figures (stats values, the big number) carry a little tracking so italic figures never touch
  fig: ["display", null, FIG_TRACK],
  body: ["body", 400, 0],
  bold: ["body", 600, 0],
  mono: ["mono", 400, MONO_TRACK],
};

const fontOf = (theme, slot) => theme.fonts[slot] ?? theme.fonts.body;

function table(theme, role) {
  const [slot, w0] = ROLES[role];
  const f = fontOf(theme, slot);
  if (f.brand) return null;
  const w = w0 ?? displayWeight(theme);
  for (const k of [w, 400, 600, 300]) { const m = METRICS[`${f.family}/${k}`]; if (m) return m; }
  return null;
}

/** Width in px of `text` in `role` at `size` px. */
export function measure(theme, role, text, size) {
  const m = table(theme, role);
  const [slot, w0, track] = ROLES[role];
  const font = fontOf(theme, slot);
  const t = plain(text);
  if (!m) return advancesWidth(t, { font, size, weight: w0 ?? displayWeight(theme), tracking: track });
  let em = 0, n = 0;
  // the engine's one rule (deck/measure.mjs symbolAdvance): a character the face lacks or the table does
  // not hold counts at the wider of 0.62 em and the stand-in's advance
  const opts = { table: m, em: 0.62, has: hasOf(font), weight: w0 ?? displayWeight(theme) };
  for (const ch of t) { em += symbolAdvance(ch, opts); n++; }
  return (em + track * n) * size * 1.02;
}

/** Lines greedy wrap gives `text` at `size` px in `width` px; 99 if a run is wider than the line. */
export function lineCount(theme, role, text, size, width) {
  const t = plain(text).trim();
  if (!t) return 0;
  const n = wrapLines(t, { max: width * 0.97, width: (w) => measure(theme, role, w, size), space: measure(theme, role, " ", size) });
  return n === Infinity ? 99 : n;
}

/** Lines a contact takes as ctx.contact draws it (breaks only after @ / , or at a space, never at a hyphen
 *  or a dot); 99 if a run is wider than the line. */
export function contactLines(theme, role, text, size, width) {
  const t = plain(text).trim();
  if (!t) return 0;
  const n = wrapContact(t, { max: width * 0.97, width: (w) => measure(theme, role, w, size), space: measure(theme, role, " ", size) });
  return n === Infinity ? 99 : n;
}

/** Height in px of a text block at a line height. */
export const blockH = (theme, role, text, size, width, lh) => (text ? lineCount(theme, role, text, size, width) * size * lh : 0);

/** Width in px of the widest unbreakable run of `text`. */
export const runW = (theme, role, text, size) => sharedLongestRun(plain(text), (r) => measure(theme, role, r, size));

/** A size ladder from max down to min (both included). */
export function ladder(max, min) {
  const out = [];
  for (let v = Math.round(max); v > min; v -= v > 160 ? 8 : v > 64 ? 4 : 2) out.push(v);
  out.push(Math.round(min));
  return out;
}

/** The first size on the ladder for which ok(size) holds, else the floor. */
export const fitSize = (max, min, ok) => (max <= min ? Math.round(min) : ladder(max, min).find(ok) ?? Math.round(min));

/**
 * The display face's line height: the tallest ascender plus the deepest descender of the bundled italic,
 * measured with fontTools (tools/make-metrics.py), plus a little air, so a descender on one line never
 * meets the ascender below. A brand display face gets a generous 1.16.
 */
export const DISPLAY_LH = { Newsreader: 1.04, Fraunces: 1.06, "Bodoni Moda": 1.1 };
export const dispLH = (theme) => (theme.fonts.display.brand ? 1.16 : DISPLAY_LH[theme.fonts.display.family] ?? 1.16);
/** A display line height of at least `min`, and never tighter than the face needs. */
export const LH = (theme, min = 0) => Math.max(min, dispLH(theme));
/** The fixed optical size of each bundled display italic (the CSS pins it). */
export const DISPLAY_OPSZ = { Newsreader: 72, Fraunces: 144, "Bodoni Moda": 40 };
/** The fixed optical size of the bundled body faces that have one (the relaxed text cut). */
export const BODY_OPSZ = { "DM Sans": 24 };
