// brand.json support for campaign-placard-deck (skills/_shared/README.md, "brand"). The deck engine
// calls fromBrand through the style's brand hook. A brand gives the paper (its ground), the type on paper
// (its ink) and the placard field (its accent); the headline ink on the field, the offset and the brush
// aside are derived and checked in tones.mjs, which drops the offset when no ink for it reads. Brand
// fonts that come with a file replace the headline and text faces; the brush asides and mono labels stay.
import { fontFor } from "./brand.mjs";
import { mixRgb } from "./sketo-lint/color.mjs";

export const BRAND_SUPPORT = "full";

export function fromBrand(b) {
  const r = b.roles;
  const palette = { ground: r.ground, ink: r.ink, accent: r.accent, muted: mixRgb(r.ink, r.ground, 0.3) };
  if (r.accent2) palette.accent2 = r.accent2;
  const fonts = {}, notes = [];
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? (slot === "display" ? 800 : 400), field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the placard's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}
