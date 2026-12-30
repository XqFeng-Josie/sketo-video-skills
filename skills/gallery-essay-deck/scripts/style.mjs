// gallery-essay-deck: every slide is an essay pinned to a gallery wall. One flat dark field that never
// changes, a light italic serif (Newsreader Italic by default) as the only display voice, a quiet
// grotesque for the text, hairlines as the only structure and a typed pin note in the bottom-left
// corner, like a tag pinned beside a work. The signature, wall-label, is a hairline-framed excerpt beside
// a typed museum label: the object's name, date and medium, its provenance and the curator's comment.
// Adapted from the "Vellum" template of beautiful-html-templates (MIT, see NOTICE.md): its periwinkle
// field became walnut by default (navy kept as an option), Cormorant became Newsreader Italic, and
// everything was scaled up to fill the stage; re-implemented on the Sketo deck engine, nothing is copied.
import { resolve } from "node:path";
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { fontFor } from "./brand.mjs";
import { PALETTES, FONTS } from "./palettes.mjs";
import { layouts } from "./layouts.mjs";
import { css } from "./css.mjs";
import { tones } from "./tones.mjs";

export { PALETTES, FONTS, tones };

/**
 * brand.json -> palette and fonts: the brand ground becomes the field, its ink the type, its accent the
 * typed labels, numerals and dots; quiet text is mixed from the ink. Brand fonts with a file replace the
 * display and body faces (a brand display face is set upright, as drawn); the typed mono stays.
 */
function brand(b) {
  const r = b.roles;
  const dark = contrast("#FFFFFF", r.ground) > contrast("#111111", r.ground);
  const ink = liftTone(r.ink, r.ground, 7).hex;
  const palette = { ground: r.ground, ink, accent: r.accent, muted: liftTone(mixRgb(ink, r.ground, 0.16), r.ground, 4.6).hex, dark };
  const fonts = {}, notes = [];
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the essay's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}

export default {
  id: "gallery-essay-deck",
  name: "Gallery essay deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "walnut", fonts: "gallery" },
  safeArea: { x: 40, y: 30 },
  css,
  layouts,
  signature: { "wall-label": { fallback: "quote" } },
  brand,
};
