// ruled-table-deck: the style module for the Sketo deck engine (see deck/build.mjs and the "deck" section
// of the shared README). A ruled, tabular, editorial-catalogue look: heavy and hairline rules, index
// numbers, mono metadata columns and a large display face against small mono, on muted paper and ink.
// The signature is the index table. Look adapted from the raw-grid template of beautiful-html-templates
// (MIT; see NOTICE.md); nothing is copied.
import { resolve } from "node:path";
import { mixRgb } from "./sketo-lint/color.mjs";
import { fontFor, textTone } from "./brand.mjs";
import { PALETTES, FONTS } from "./palettes.mjs";
import { css } from "./css.mjs";
import { layouts, SAFE } from "./layouts.mjs";
import { ornaments } from "./ornaments.mjs";

/** brand.json -> palette and fonts: ground, ink (lifted to 7:1 when needed), accent, accent2, and every font slot that has a file. */
export function brand(b) {
  const r = b.roles;
  const dark = isDark(r.ground);
  const ink = textTone(b, r.ink, r.ground, { min: 7, name: "ink", use: "body text", groundName: "ground" });
  const muted = textTone(b, mixRgb(ink, r.ground, 0.3), r.ground, { min: 4.6, use: "muted text" });
  const palette = { ground: r.ground, ink, accent: r.accent, muted, paper: mixRgb(r.ground, dark ? ink : "#FFFFFF", dark ? 0.05 : 0.4).toUpperCase(), dark };
  if (r.accent2) palette.accent2 = r.accent2;
  const fonts = {}, notes = [];
  for (const [slot, from] of [["display", ["display"]], ["body", ["text", "body"]], ["mono", ["mono"]]]) {
    for (const k of from) {
      const f = fontFor(b, k, { output: "web" });
      if (f?.file) { fonts[slot] = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
      if (f && !f.file) { notes.push(`brand font ${f.family} has no font file here; ruled-table-deck's own type is used`); break; }
    }
  }
  return { palette, fonts, notes };
}

function isDark(hex) {
  const [R, G, B] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * R + 0.7152 * G + 0.0722 * B < 0.18;
}

export default {
  id: "ruled-table-deck",
  name: "Ruled table deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "paper", fonts: "index" },
  safeArea: { ...SAFE },
  css,
  layouts,
  signature: { "index-table": { fallback: "columns" } },
  ornaments,
  brand,
};
