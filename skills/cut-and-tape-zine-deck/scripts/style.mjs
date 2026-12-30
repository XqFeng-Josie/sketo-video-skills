// cut-and-tape-zine-deck: an indie zine made with scissors, tape and a photocopier. Paper cards are taped
// onto newsprint or kraft at small angles, headlines are a heavy condensed face printed with a flat
// off-register second colour, labels are typewriter mono, and the ornaments are drawn in code: crêpe
// masking tape, printed washi tape, torn paper, kraft scraps, a photocopied halftone band and a
// ransom-note label for short kickers. The signature taped-cards sets 3-5 cards, each a title and a
// short line. Adapted from the "Retro Zine" template of beautiful-html-templates (MIT, see NOTICE.md)
// and re-implemented on the Sketo deck engine; nothing is copied.
import { resolve } from "node:path";
import { contrast, mixRgb } from "./sketo-lint/color.mjs";
import { fontFor, textTone } from "./brand.mjs";
import { PALETTES, FONTS, DISPLAY } from "./palettes.mjs";
import { layouts } from "./layouts.mjs";
import { css } from "./css.mjs";
import { maskingTape, washiTape, tornStrip, kraftScrap, halftoneBand, cutArrow } from "./ornaments.mjs";
import { derive } from "./tones.mjs";

export { PALETTES, FONTS, DISPLAY, derive };

/** brand.json -> palette and fonts: ground, ink, accent and accent2, a muted tone, and brand faces that may be embedded. */
function brand(b) {
  const r = b.roles;
  const dark = contrast("#FFFFFF", r.ground) > contrast("#111111", r.ground);
  const ink = textTone(b, r.ink, r.ground, { min: 7, name: "ink", use: "body text", groundName: "ground" });
  const muted = textTone(b, mixRgb(ink, r.ground, 0.32), r.ground, { min: 4.6, use: "muted text" });
  const palette = { ground: r.ground, ink, accent: r.accent, muted, dark };
  if (r.accent2) palette.accent2 = r.accent2;
  const fonts = {};
  const notes = [];
  for (const [slot, keys] of [["display", ["display"]], ["body", ["text", "body"]], ["mono", ["mono"]]]) {
    for (const k of keys) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? (slot === "display" ? 700 : 400), field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; the zine's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}

const ornaments = {
  "masking-tape": (ctx) => maskingTape({ color: derive(ctx.theme).tape, seed: ctx.index ?? 1, dark: derive(ctx.theme).dark }),
  "washi-tape": (ctx) => { const d = derive(ctx.theme); return washiTape({ color: d.washi[0].base, ink: d.washi[0].ink, seed: ctx.index ?? 2, dark: d.dark }); },
  "torn-edge": (ctx) => { const d = derive(ctx.theme); return tornStrip({ width: 600, depth: 30, color: d.paper, seed: ctx.index ?? 3, dark: d.dark }); },
  "kraft-scrap": (ctx) => { const d = derive(ctx.theme); return kraftScrap({ color: d.scrap, seed: ctx.index ?? 4, dark: d.dark }); },
  "halftone-band": (ctx) => { const d = derive(ctx.theme); return halftoneBand({ ink: d.halftone.ink, offset: d.halftone.offset, seed: ctx.index ?? 7 }); },
  "cut-arrow": (ctx) => { const d = derive(ctx.theme); return cutArrow({ color: d.accent, seed: ctx.index ?? 9, dark: d.dark }); },
};

export default {
  id: "cut-and-tape-zine-deck",
  name: "Cut-and-tape zine deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "newsprint", fonts: "cutup" },
  safeArea: { x: 96, y: 52 },
  css,
  layouts,
  signature: { "taped-cards": { fallback: "columns" } },
  ornaments,
  brand,
};
