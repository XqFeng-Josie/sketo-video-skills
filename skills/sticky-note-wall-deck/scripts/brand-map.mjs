// brand.json support for sticky-note-wall-deck (skills/_shared/README.md, "brand"). The deck engine calls
// fromBrand through the style's brand hook. The brand's ground becomes the wall, its ink the headings and
// marker lines, its accent the red marker and its second accent the blue one. A quiet tone for small text
// is mixed from ink and ground. The four note stocks stay the style's own muted yellow, pink, blue and
// green (they carry the look; the brand colours mark them), and every text colour is lifted in tones.mjs.
// A brand display font with a file replaces the heading face; the notes keep the marker hand.
import { fontFor } from "./brand.mjs";
import { liftTone } from "./sketo-lint/color.mjs";
import { mix } from "./ornaments.mjs";

export const BRAND_SUPPORT = "full";

export function fromBrand(b) {
  const r = b.roles;
  const palette = { ground: r.ground, ink: r.ink, accent: r.accent };
  if (r.accent2) palette.accent2 = r.accent2;
  palette.muted = liftTone(mix(r.ink, r.ground, 0.3), r.ground, 4.6).hex;
  const fonts = {}, notes = [];
  const f = fontFor(b, "display", { output: "web" });
  if (f?.file) fonts.display = { family: f.family, file: f.file, weight: f.weight ?? 400, field: "brand.json fonts.display" };
  else if (f) notes.push(`brand font ${f.family} has no font file here; the deck's own type is used`);
  return { palette, fonts, notes };
}
