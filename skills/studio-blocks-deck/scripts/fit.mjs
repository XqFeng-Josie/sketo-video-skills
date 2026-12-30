// Type fitting for studio-blocks-deck: sizes are chosen from the text's length so the longest text the
// schema allows still fits its box. Widths are estimated from each face's measured average advance
// (palettes.mjs), with a small margin; the Chrome checks are the final word.
import { DISPLAY, WIDEST, TEXT_EM, MONO_EM } from "./palettes.mjs";
import { faceEm, symbolWidth, wrapContact, wrapLines as wrapRuns } from "./deck/measure.mjs";

export const plain = (t) => String(t ?? "").replace(/\*\*|\*/g, "");
export const words = (t) => plain(t).split(/\s+/).filter(Boolean).length;

/** Lines `text` wraps to at `size` px in a box `w` px wide, for a face whose average advance is `em`, breaking where Chrome does (after - / – — too), a symbol at least the stand-in's advance; Infinity when a run is wider than the box. */
export function wrapLines(text, size, w, em) {
  // a symbol counts at least the engine stand-in's advance (★ 1.04 em, № 1.1 em; deck/measure.mjs symbolAdvance)
  return Math.max(1, wrapRuns(plain(text), { max: w * 0.95, width: (s) => symbolWidth(s, { em }) * size, space: em * size }));
}

/** The largest size from max down to min at which text fits w x h in at most `lines` lines. */
export function fit(text, { w, h = Infinity, max, min = 24, em, lh = 1.3, lines = Infinity }) {
  for (let size = Math.floor(max); size > min; size -= 1) {
    const n = wrapLines(text, size, w, typeof em === "function" ? em(size) : em);
    if (n <= lines && n * size * lh <= h) return size;
  }
  return min;
}

// A brand face: averages over English text and figures from the advances the build measured in Chrome
// (deck/faces.mjs; without Chrome a wide fallback), like the pairings' own (spaces included).
const SENTENCE = "Water use fell by a fifth across forty offices in two winters, and every building kept its own record.";
const FIGURES = "$142,500 98% 1,240 -12.5";
const brandD = (f) => { const em = faceEm(f, { text: SENTENCE }); return { ...WIDEST, em, small: em, num: faceEm(f, { text: FIGURES }) }; };
export const disp = (ctx) => {
  const name = ctx.theme.fonts?.name, d = ctx.theme.fonts?.display;
  if (d?.brand) return brandD(d);
  return name && DISPLAY[name] && !d?.field ? DISPLAY[name] : WIDEST;
};
/** Display advance at a size: the small-size measure at 40 px and under, the large one from 100 px. */
export const dEmAt = (ctx, size) => { const d = disp(ctx), t = Math.min(1, Math.max(0, (size - 40) / 60)); return (d.small + (d.em - d.small) * t) * 1.12; };
export const dEm = (ctx) => disp(ctx).small * 1.12; // the safe (widest) value, for callers without a size
export const nEm = (ctx) => disp(ctx).num * 1.04;
// a brand body face: its measured average over English text
export const tEm = (ctx) => (ctx.theme.fonts?.body?.brand ? faceEm(ctx.theme.fonts.body, { text: SENTENCE }) : ctx.theme.fonts?.body?.field ? 0.5 : TEXT_EM) * 1.03;
export const mEm = MONO_EM;

/** Fit display type; returns { size, lines, height } (height at line-height lh). */
export function fitD(ctx, text, { w, h, max, min = 36, lines = 4, lh = 0.94 }) {
  const size = fit(text, { w, h, max: max * ctx.theme.scale, min, em: (z) => dEmAt(ctx, z), lh, lines });
  const n = wrapLines(text, size, w, dEmAt(ctx, size));
  return { size, lines: n, height: n * size * lh };
}

/** Fit running text; returns { size, lines, height }. */
export function fitT(ctx, text, { w, h, max, min = 24, lh = 1.3, lines = Infinity }) {
  const size = fit(text, { w, h, max: Math.max(min, max * ctx.theme.scale), min, em: tEm(ctx), lh, lines });
  const n = wrapLines(text, size, w, tEm(ctx));
  return { size, lines: n, height: n * size * lh };
}

/** The largest size a run of figures can take in w px. */
export const numSize = (ctx, text, w) => w / Math.max(nEm(ctx), symbolWidth(String(text), { em: nEm(ctx) }));

/**
 * Lines a contact chip takes in `w` px: mono capitals tracked .08 em (MONO_EM) at `size` px, breaking only
 * where ctx.contact lets it (a space, or after @ / ,; never at a hyphen or a dot); Infinity when a run is
 * wider than the chip.
 */
export const contactLines = (text, size, w) => wrapContact(plain(text).toUpperCase(), { max: w, width: (s) => symbolWidth(s, { em: MONO_EM }) * size, space: MONO_EM * size });
