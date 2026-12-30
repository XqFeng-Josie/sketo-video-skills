// Palettes and font pairings for campaign-placard-deck. A campaign placard printed in two flat inks on
// cream stock:
//   ground   the cream paper most slides are printed on;
//   ink      the type on paper and the 6 px rules;
//   accent   the placard field: the full-bleed colour of the cover, sections, big numbers, panels, ribbon;
//   accent2  the headline ink printed on the field;
//   muted    secondary text on paper.
// Three more inks are this style's own (tones.mjs derives each when a palette, an accent override or a
// brand leaves it out, and drops any that would not read):
//   off      the misregistered second ink: one hard, flat offset under hero headlines on the field;
//   brush    the hand-lettered aside on the field;
//   head, paperOff   the headline ink on paper and its offset there.
// Muted first; Mustard (inverted: dark type on a mustard field) is the default; the loud cobalt is last.
export const PALETTES = {
  // dark type on a mustard field, a tomato-red misregistration; on paper, dark type with a mustard offset
  mustard: { ground: "#F3EBD7", ink: "#2B2622", accent: "#D2A03C", accent2: "#2B2622", muted: "#5F564B", off: "#C9563A", brush: "#7E3420", head: "#2B2622", paperOff: "#D2A03C", dark: false },
  // ochre type on a brick field
  brick: { ground: "#F2E8D5", ink: "#1D1916", accent: "#8F3B2C", accent2: "#E8B65A", muted: "#5E534A", off: "#5A2117", dark: false },
  // ochre type on a pine field
  pine: { ground: "#EFE9D8", ink: "#1A1F1B", accent: "#2F4B3C", accent2: "#E4B250", muted: "#525A52", off: "#192C22", dark: false },
  // vermilion type on a slate field
  slate: { ground: "#EEE8DC", ink: "#1C1C20", accent: "#34353B", accent2: "#E06B4E", muted: "#56565C", off: "#141417", dark: false },
  // the loud original: amber type on electric cobalt with a red offset
  cobalt: { ground: "#F5F2EA", ink: "#0E0E14", accent: "#2C2CDC", accent2: "#F2A03A", muted: "#55555F", off: "#A8201A", paperOff: "#F2A03A", dark: false },
};

/** The names a person sees for each palette. */
export const PALETTE_LABELS = { mustard: "Mustard", brick: "Brick", pine: "Pine", slate: "Slate", cobalt: "Cobalt (loud)" };

const F = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });
const SANS = "Helvetica Neue, Arial, sans-serif";

export const FONTS = {
  // the placard: Archivo at its widest and heaviest for headlines, Archivo for text, DM Mono for labels
  placard: {
    display: F("Archivo", "Archivo.woff2", "100 900", SANS),
    body: F("Archivo", "Archivo.woff2", "100 900", SANS),
    mono: F("DM Mono", "DMMono-Medium.woff2", "500", "ui-monospace, monospace"),
  },
  // the soapbox: Caprasimo, a heavy soft serif, for headlines; a warmer, fundraiser-and-fete voice
  soapbox: {
    display: F("Caprasimo", "Caprasimo.woff2", "400", "Georgia, serif"),
    body: F("Archivo", "Archivo.woff2", "100 900", SANS),
    mono: F("DM Mono", "DMMono-Medium.woff2", "500", "ui-monospace, monospace"),
  },
};

/** The brush face for hand-lettered asides: always lower case, a few words. Declared by the style's CSS. */
export const BRUSH = { family: "Caveat Brush", file: "assets/fonts/CaveatBrush.woff2", weight: "400", fallback: "cursive" };

// How each pairing sets its faces. display: weight, Archivo's width axis for headlines (wdth) and for
// card titles and names (sub; null: none), tracking (em).
export const SETS = {
  placard: { display: { wght: 900, wdth: 125, sub: 112, track: -0.005 }, body: { wght: 400 }, bold: { wght: 700 }, mono: { wght: 500, track: 0.16 } },
  soapbox: { display: { wght: 400, wdth: null, sub: null, track: 0.01 }, body: { wght: 400 }, bold: { wght: 700 }, mono: { wght: 500, track: 0.16 } },
};

/**
 * Companion faces for the marks a face lacks, cut from Archivo (tools/make-marks.py) and declared by
 * css.mjs under the face's own family name with a unicode-range: [family, CSS weight, file, range].
 */
export const MARKS = [
  ["Caprasimo", "400", "assets/fonts/ArchivoMarks-Heavy.woff2", "U+00B7, U+2116, U+2190-2193"],
  ["DM Mono", "500", "assets/fonts/ArchivoMarks-Medium.woff2", "U+2116, U+2190-2193"],
  ["Caveat Brush", "400", "assets/fonts/ArchivoMarks-Medium.woff2", "U+2190-2193"],
];
