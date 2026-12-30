// The few ornaments of ruled-table-deck, drawn in code. The style's character is in its rules and type, so
// these stay printer's marks: crop marks at the sheet's corners, a quotation mark cut from two heavy
// commas, and the arrowhead that ends a process rule. Every one is a real <svg> marked data-ornament.
import { mixRgb } from "./sketo-lint/color.mjs";
import { tones } from "./palettes.mjs";

/** Crop marks in the four corners of the sheet, outside the safe area: two short hairlines each, set off from the trim corner. */
export function cropMarks(theme) {
  const c = mixRgb(theme.palette.ink, theme.palette.ground, 0.45);
  const L = 34, off = 14, S = L + off; // mark length, the gap at the trim corner, the box
  const one = (pos) => `<svg class="rt-crop ${pos}" data-ornament data-ornament-name="crop-mark" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}" aria-hidden="true"><path d="M${off} 1h${L}M1 ${off}v${L}" fill="none" stroke="${c}" stroke-width="2"/></svg>`;
  return ["tl", "tr", "bl", "br"].map(one).join("");
}

/** An opening quotation mark: two heavy commas, the ball cut with a flat top like a slab serif. */
export function quoteMark(theme) {
  const t = tones(theme);
  const comma = (x) => `<path d="M${x + 4} 6h52v50c0 30-14 52-44 66l-8-14c18-10 26-24 26-40h-26z"/>`;
  return `<svg class="rt-qm" data-ornament data-ornament-name="quote-mark" viewBox="0 0 140 130" width="140" height="130" aria-hidden="true"><g fill="${t.accentBig}">${comma(0)}${comma(74)}</g></svg>`;
}

/** The arrowhead at the end of a process rule; it sits in the gutter between two steps. */
export function arrowHead(theme) {
  const ink = theme.palette.ink;
  return `<svg class="rt-arrow" data-ornament data-ornament-name="arrow" viewBox="0 0 40 28" width="40" height="28" aria-hidden="true"><path d="M0 11h24V0l16 14-16 14V17H0z" fill="${ink}"/></svg>`;
}

export const ornaments = {
  "crop-marks": (ctx) => cropMarks(ctx.theme),
  "quote-mark": (ctx) => quoteMark(ctx.theme),
  arrow: (ctx) => arrowHead(ctx.theme),
};
