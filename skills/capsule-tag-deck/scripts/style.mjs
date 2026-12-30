// capsule-tag-deck: a soft modern UI deck. Content sits in pills, capsules and rounded cards with a
// pressed shadow; labels and numbers are chips; charts are capsule bars; the signature tag-cloud sets
// 5-12 tag pills of varied weight around a short headline. Calm palettes first (oat, mist, blush,
// evening), the loud sherbet last. The look adapts Capsule from beautiful-html-templates (MIT, see
// NOTICE.md); nothing is copied.
import { resolve } from "node:path";
import { contrast, mixRgb } from "./sketo-lint/color.mjs";
import { fontFor, textTone } from "./brand.mjs";
import { PALETTES, FONTS, TINTS, tones } from "./palettes.mjs";
import { layouts } from "./layouts.mjs";
import { css } from "./css.mjs";
import { ORNAMENTS } from "./ornaments.mjs";

export { PALETTES, FONTS, TINTS, tones };

/** brand.json -> palette and fonts: ground, ink, accent and accent2, a muted tone, and brand faces that may be embedded. */
function brand(b) {
  const r = b.roles;
  const dark = contrast("#FFFFFF", r.ground) > contrast("#111111", r.ground);
  const ink = textTone(b, r.ink, r.ground, { min: 7, name: "ink", use: "body text", groundName: "ground" });
  const muted = textTone(b, mixRgb(ink, r.ground, 0.32), r.ground, { min: 4.5, use: "muted text" });
  const palette = { ground: r.ground, ink, accent: r.accent, muted, dark };
  if (r.accent2) palette.accent2 = r.accent2;
  const fonts = {};
  const notes = [];
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? (slot === "display" ? 700 : 400), field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; capsule-tag-deck's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}

export default {
  id: "capsule-tag-deck",
  name: "Capsule tag deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "oat", fonts: "soft" },
  safeArea: { x: 96, y: 72 },
  css,
  layouts,
  signature: { "tag-cloud": { fallback: "bullets" } },
  ornaments: ORNAMENTS,
  brand,
};
