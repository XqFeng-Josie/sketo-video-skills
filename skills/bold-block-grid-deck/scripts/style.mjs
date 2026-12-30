// bold-block-grid-deck: the style module for the Sketo deck engine (see deck/build.mjs and the "deck"
// section of the shared README). A hard-edged block grid with thick rules, one bold field colour per
// slide, heavy grotesk display caps and mono labels; flat fills, no gradients, no glow.
// Look adapted from the neo-grid-bold template of beautiful-html-templates (MIT; see NOTICE.md).
import { resolve } from "node:path";
import { palettes, fonts } from "./palettes.mjs";
import { css } from "./css.mjs";
import { layouts } from "./layouts.mjs";
import { ornaments } from "./ornaments.mjs";
import { brandPalette, fontNotes } from "./brand-map.mjs";

export default {
  id: "bold-block-grid-deck",
  name: "Bold block grid deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes,
  fonts,
  defaults: { palette: "bone", fonts: "grotesk" },
  safeArea: { x: 64, y: 56 },
  css,
  layouts,
  signature: { mosaic: { fallback: "columns" } },
  ornaments,
  brand: (b) => ({ palette: brandPalette(b), notes: fontNotes(b) }),
};
