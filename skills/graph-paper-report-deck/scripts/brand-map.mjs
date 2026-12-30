// brand.json support for graph-paper-report-deck (skills/_shared/README.md, "brand"). The deck engine
// calls fromBrand through the style's brand hook. A brand gives the paper (its ground), the type (its
// ink) and the ink of the blocks, cells, bars and scanlines (its accent); the soft text is mixed from the
// ink and the paper. tones.mjs lifts any of them that would not read. Brand fonts that come with a file
// replace the headline and text faces; the mono labels stay.
import { fontFor } from "./brand.mjs";
import { mixRgb } from "./sketo-lint/color.mjs";

export const BRAND_SUPPORT = "full";

export function fromBrand(b) {
  const r = b.roles;
  const palette = { ground: r.ground, ink: r.ink, accent: r.accent, muted: mixRgb(r.ink, r.ground, 0.25) };
  const fonts = {}, notes = [];
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? (slot === "display" ? 700 : 400), field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the report's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}
