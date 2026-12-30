// brand.json support for pinned-paper-deck (skills/_shared/README.md, "brand"). The deck engine calls
// fromBrand through the style's brand hook. A brand maps onto the board: its ground becomes the board,
// its ink the type on the board, its accent the pens, pins and stamps, its second accent the tape and
// second pin; a quiet tone for the board's small text is mixed from ink and ground. The cards stay paper,
// derived from the board in tones.mjs, and their type is lifted until it reads on every card stock.
// Brand fonts that come with a file replace the display, body and mono faces; the handwriting stays.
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
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]], ["mono", ["mono"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the pinned paper type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}
