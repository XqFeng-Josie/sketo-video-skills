// Palettes and font pairings for graph-paper-report-deck. A report printed in one ink on cream paper:
//   ground  the paper, with the 40 px graph-paper grid drawn on it in the ink at low opacity;
//   ink     the type and the 2 px rules;
//   accent  the ink of the solid blocks, the filled grid cells and the scanline column (the same ink as
//           the type in every bundled palette, so a slide is one ink plus a pale tint of it);
//   muted   the soft secondary text (notes, roles), mixed from the ink.
// The pale tint is not a palette colour: tones.mjs mixes it from the accent and the paper, so an accent
// override or a brand carries through to it. Muted first; the loud electric cobalt is last.
export const PALETTES = {
  // deep pine green on cream (the default)
  pine: { ground: "#ECEBE2", ink: "#2B5545", accent: "#2B5545", muted: "#4A6E60", dark: false },
  // indigo riso ink on newsprint
  indigo: { ground: "#EEEAE0", ink: "#2F3C8C", accent: "#2F3C8C", muted: "#4F5893", dark: false },
  // oxide red on warm paper
  oxide: { ground: "#F2ECE2", ink: "#9A3D28", accent: "#9A3D28", muted: "#8E4F3F", dark: false },
  // graphite on grey paper
  graphite: { ground: "#ECEAE5", ink: "#2C2C2A", accent: "#2C2C2A", muted: "#55544F", dark: false },
  // the loud original: electric cobalt
  cobalt: { ground: "#F0EBDE", ink: "#1F2BE0", accent: "#1F2BE0", muted: "#3F48C8", dark: false },
};

/** The names a person sees for each palette. */
export const PALETTE_LABELS = { pine: "Pine", indigo: "Indigo Riso", oxide: "Oxide Red", graphite: "Graphite", cobalt: "Electric Cobalt" };

const F = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });

export const FONTS = {
  // a light display serif for headlines and numbers, a plain grotesque for text, a typewriter mono for labels
  report: {
    display: F("Source Serif 4", "SourceSerif4.woff2", "200 900", "Georgia, serif"),
    body: F("Work Sans", "WorkSans.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    mono: F("IBM Plex Mono", "IBMPlexMono-Regular.woff2", "400", "ui-monospace, monospace"),
  },
  // an engineering notebook: a light geometric grotesque throughout, with a coding mono
  drafting: {
    display: F("Space Grotesk", "SpaceGrotesk.woff2", "300 700", "Helvetica Neue, Arial, sans-serif"),
    body: F("Space Grotesk", "SpaceGrotesk.woff2", "300 700", "Helvetica Neue, Arial, sans-serif"),
    mono: F("JetBrains Mono", "JetBrainsMono.woff2", "100 800", "ui-monospace, monospace"),
  },
};

// How each pairing sets its faces. display: weight, optical size (Source Serif 4 has an opsz axis; set at
// its display end), tracking (em) and leading. The leading is measured from the face's glyphs: Source
// Serif 4 at opsz 60 reaches 0.756 em above the baseline and 0.261 below; a highlighted word's block
// covers 0.80 above and 0.30 below, so lines 1.12 em apart keep every descender, ascender and i-dot clear
// of the next line and of a block. Space Grotesk (0.714 / 0.235) needs 1.08; it is set at 1.1.
// em: the highlight block as an inline-block: its line height, bottom padding and the negative bottom
// margin that keeps it inside the line box (so a line with a block is as tall as one without).
export const SETS = {
  report: {
    display: { wght: 340, opsz: 60, track: -0.012, lead: 1.12 },
    strong: { wght: 560 },
    body: { wght: 400, track: 0 },
    bold: { wght: 600, track: 0 },
    mono: { wght: 400, track: 0.06 },
    em: { lh: 0.9, pb: 0.2, mb: -0.1 },
  },
  drafting: {
    display: { wght: 360, opsz: null, track: -0.02, lead: 1.1 },
    strong: { wght: 560 },
    body: { wght: 400, track: 0 },
    bold: { wght: 600, track: 0 },
    mono: { wght: 400, track: 0.04 },
    em: { lh: 0.84, pb: 0.2, mb: -0.08 },
  },
};
