// studio-blocks-deck: the style module for the Sketo deck engine (see deck/build.mjs and the "deck"
// section of the shared README). A creative-studio deck built from big overlapping flat colour blocks,
// with heavy display type that runs over the edge of a block; flat fills, no gradients, no glow.
// Mood adapted from the creative-mode template of beautiful-html-templates (MIT; see NOTICE.md).
import { resolve } from "node:path";
import { palettes, fonts } from "./palettes.mjs";
import { css } from "./css.mjs";
import { layouts } from "./layouts.mjs";
import { ornaments } from "./ornaments.mjs";
import { brandTheme } from "./brand-map.mjs";

export default {
  id: "studio-blocks-deck",
  name: "Studio blocks deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes,
  fonts,
  defaults: { palette: "clay", fonts: "studio" },
  safeArea: { x: 72, y: 44 },
  css,
  layouts,
  signature: { "stacked-blocks": { fallback: "columns" } },
  ornaments,
  brand: brandTheme,
};
