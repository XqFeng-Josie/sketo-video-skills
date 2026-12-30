// gallery-essay-deck palettes and font pairings. One flat field on every slide, never inverted, one warm
// ink for every word, and one quiet accent for the typed labels, numerals and the timeline's dots.
// Muted first; the original navy and primrose survives as an option and the loud vermilion is last.
// No gradients, no panels: the only structure is hairlines drawn in the ink mixed into the field.
//   ground: the field      ink: type      accent: typed labels, numerals, dots      muted: quiet text
export const PALETTES = {
  // deep walnut brown, wheat ink, a terracotta pin (the default)
  walnut: { ground: "#352B23", ink: "#E8D6AE", accent: "#C08A66", muted: "#C9BA98", dark: true },
  // damson plum, straw ink, a sage pin
  damson: { ground: "#3B2E3A", ink: "#EADCA6", accent: "#A3B8A2", muted: "#CCC093", dark: true },
  // slate, chalk ink, an old-gold pin
  slate: { ground: "#30363A", ink: "#E7E3D6", accent: "#C9A55E", muted: "#C6C3B8", dark: true },
  // the original: deep periwinkle navy, primrose ink, a sea-green pin
  navy: { ground: "#2A3870", ink: "#E8D85C", accent: "#8DC0B6", muted: "#D2C661", dark: true },
  // the loud one, last: vermilion, cream ink, an apricot pin
  vermilion: { ground: "#A23A27", ink: "#FBF0DA", accent: "#FFD9A0", muted: "#F6E6CB", dark: true },
};

const F = (family, file, weight, fallback, style) => ({ family, file: `assets/fonts/${file}`, weight, fallback, ...(style ? { style } : {}) });
const SERIF = "Georgia, Times New Roman, serif";
const SANS = "Helvetica Neue, Arial, sans-serif";
const MONO = "Courier New, Courier, monospace";

// The display face is always a light italic serif (its own italic file, never a slanted roman); the body
// a quiet grotesque; the mono the typed gallery label.
export const FONTS = {
  // Newsreader Italic, calm and bookish, with DM Sans and Courier Prime (the default)
  gallery: {
    display: F("Newsreader", "Newsreader-Italic.woff2", "200 800", SERIF, "italic"),
    body: F("DM Sans", "DMSans.woff2", "100 1000", SANS),
    mono: F("Courier Prime", "CourierPrime.woff2", "400", MONO),
  },
  // Fraunces Italic, softer and warmer, for craft, food and personal essays, with Instrument Sans
  salon: {
    display: F("Fraunces", "Fraunces-Italic.woff2", "100 900", SERIF, "italic"),
    body: F("Instrument Sans", "InstrumentSans.woff2", "400 700", SANS),
    mono: F("Courier Prime", "CourierPrime.woff2", "400", MONO),
  },
  // Bodoni Moda Italic, a sharp Didone for fashion, art and design talks, with Work Sans and IBM Plex Mono
  atelier: {
    display: F("Bodoni Moda", "BodoniModa-Italic.woff2", "400 900", SERIF, "italic"),
    body: F("Work Sans", "WorkSans.woff2", "100 900", SANS),
    mono: F("IBM Plex Mono", "IBMPlexMono-Regular.woff2", "400", MONO),
  },
};
