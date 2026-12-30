// brand.json support for bold-block-grid-deck (skills/_shared/README.md, "brand"). The deck engine calls
// the style's brand() hook with the loaded brand; this file maps it and declares the level for skills:check.
// Every role is used: ground, ink, the accent as the field colour, accent2; the paper panels are the
// ground lifted toward white (or, on a dark ground, a step lighter). Text on the field and on ink panels
// is picked for contrast by the style's CSS, so any brand accent stays readable.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { fontFor } from "./brand.mjs";

export const BRAND_SUPPORT = "full";

const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export function brandPalette(b) {
  const r = b.roles;
  const dark = lum(r.ground) < 0.5;
  const paper = mixRgb(r.ground, "#FFFFFF", dark ? 0.08 : 0.55).toUpperCase();
  let muted = mixRgb(r.ink, r.ground, 0.35).toUpperCase();
  if (contrast(muted, paper) < 4.5) muted = liftTone(muted, paper, 4.5).hex.toUpperCase(); // a derived tone, not a brand colour
  const p = { ground: r.ground.toUpperCase(), ink: r.ink.toUpperCase(), accent: r.accent.toUpperCase(), paper, muted, dark };
  if (r.accent2) p.accent2 = r.accent2.toUpperCase();
  return p;
}

/** Brand faces are not used: the grid's type is fitted to its own pairings. Says so, one note per face. */
export function fontNotes(b) {
  const notes = [];
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    const f = keys.map((k) => fontFor(b, k, { output: "web" })).find(Boolean);
    if (f) notes.push(`brand ${slot} face ${f.family} is not used: bold-block-grid-deck keeps its own type, which its grid is fitted to`);
  }
  return notes;
}

/** What the user could have typed in deck.json: style.palette with every colour (the brand's fonts are not used; see fontNotes). */
export function fromBrand(b) {
  return { palette: brandPalette(b), notes: fontNotes(b) };
}
