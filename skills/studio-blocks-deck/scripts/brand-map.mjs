// brand.json support for studio-blocks-deck (skills/_shared/README.md, "brand"). The deck engine calls the
// style's brand() hook with the loaded brand; this file maps it and declares the level for skills:check.
// Every colour role is used: ground, ink, the accent and accent2 as block colours (the other two blocks
// and the cross block are mixed from them in tones.mjs), a paper tone lifted from the ground. The brand's
// display and text fonts replace ours when the brand ships their files.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { fontFor } from "./brand.mjs";

export const BRAND_SUPPORT = "full";

const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

export function brandPalette(b) {
  const r = b.roles;
  const dark = lum(r.ground) < 0.5;
  const ground = r.ground.toUpperCase();
  const paper = mixRgb(r.ground, "#FFFFFF", dark ? 0.08 : 0.5).toUpperCase();
  let ink = r.ink.toUpperCase();
  if (contrast(ink, ground) < 7) ink = liftTone(ink, ground, 7).hex.toUpperCase(); // a text tone, not a brand colour
  let muted = mixRgb(ink, ground, 0.35).toUpperCase();
  if (contrast(muted, ground) < 4.5) muted = liftTone(muted, ground, 4.5).hex.toUpperCase();
  const p = { ground, ink, accent: r.accent.toUpperCase(), paper, muted, dark };
  if (r.accent2) p.accent2 = r.accent2.toUpperCase();
  return p;
}

export function brandTheme(b) {
  const fonts = {}, notes = [];
  for (const [slot, from] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    for (const k of from) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the style's own type is used`); break; }
    }
  }
  return { palette: brandPalette(b), fonts, notes };
}

/** What the user could have typed in deck.json: style.palette with every colour. */
export function fromBrand(b) {
  return { palette: brandPalette(b) };
}
