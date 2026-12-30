// campaign-placard-deck: a campaign placard deck. One loud flat field colour and cream paper, huge
// capitals in the widest, heaviest Archivo, a lower-case brush aside as the human voice, DM Mono for
// labels, 6 px rules, and one hard, flat offset under hero type, like a two-colour screen print slightly
// out of register. The signature, placard, stacks a few huge words beside practical notes over a ribbon
// carrying the campaign line.
// Adapted from the "People's Platform" template of beautiful-html-templates (MIT, see NOTICE.md) and
// re-implemented on the Sketo deck engine; nothing is copied.
import { resolve } from "node:path";
import { PALETTES, FONTS, SETS, BRUSH, PALETTE_LABELS } from "./palettes.mjs";
import { layouts } from "./layouts.mjs";
import { tones } from "./tones.mjs";
import { css } from "./css.mjs";
import { fromBrand } from "./brand-map.mjs";

export { PALETTES, FONTS, SETS, BRUSH, PALETTE_LABELS, tones };
const DIR = resolve(import.meta.dirname, "..");

export default {
  id: "campaign-placard-deck",
  name: "Campaign placard deck",
  dir: DIR,
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "mustard", fonts: "placard" },
  safeArea: { x: 64, y: 32 },
  css,
  layouts,
  signature: { placard: { fallback: "statement" } },
  brand: fromBrand,
};
