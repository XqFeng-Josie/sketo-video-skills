// brand.json support for daisy-classroom-deck (skills/_shared/README.md, "brand"). The deck engine calls
// fromBrand through the style's brand hook. Brand ground becomes the paper the flowers sit on, ink the
// type and pen lines, accent the badges and big numbers, the second accent the second badge colour. A quiet tone for
// small text is mixed from ink and ground. The flower colours keep the default palette; the card stocks are derived
// in tones.mjs, and every text colour is lifted there until it reads.
// Brand fonts that come with a file replace the display and body faces.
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
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the deck's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}
