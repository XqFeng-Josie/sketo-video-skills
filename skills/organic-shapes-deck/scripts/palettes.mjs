// Palettes and font pairings for organic-shapes-deck. Warm and muted first; the one loud palette is last.
// ground is the paper the shapes sit on, ink the type and the pen lines, accent the main shape colour,
// accent2 the second (often a leaf green), tint a third shape colour, muted the quiet text. paper is a
// lighter stock for cards. Grain tones, shades and card type are derived in tones.mjs.
export const PALETTES = {
  clay: { ground: "#F2DFC9", paper: "#FBF2E6", ink: "#2C2320", accent: "#C8643F", accent2: "#7D9468", tint: "#E3B55B", muted: "#6A574B", dark: false },
  sage: { ground: "#E2E5D2", paper: "#F6F5EA", ink: "#22302A", accent: "#C47A4C", accent2: "#5F7F62", tint: "#E0C36E", muted: "#4E5B52", dark: false },
  oat: { ground: "#F1EBDF", paper: "#FCF9F2", ink: "#2E2A27", accent: "#B4543D", accent2: "#87A3B0", tint: "#DDA94C", muted: "#625A53", dark: false },
  blush: { ground: "#F1DAD2", paper: "#FBF0EC", ink: "#3A2328", accent: "#A9483F", accent2: "#6F8A71", tint: "#E2A77F", muted: "#6E5257", dark: false },
  cocoa: { ground: "#2F2622", paper: "#3D322D", ink: "#F3E7D7", accent: "#E09A6C", accent2: "#A7BB8C", tint: "#E7C36F", muted: "#C2B19F", dark: true },
  marigold: { ground: "#EDAE3F", paper: "#F8D58E", ink: "#2A1D14", accent: "#B7392A", accent2: "#2F6656", tint: "#F4E3C3", muted: "#4A3420", dark: false },
};

const F = (family, file, weight, fallback, extra = {}) => ({ family, file: `assets/fonts/${file}`, weight, fallback, ...extra });
const ROUND = "ui-rounded, Nunito, Helvetica Neue, Arial, sans-serif";

export const FONTS = {
  pebble: {
    display: F("Fredoka", "Fredoka.woff2", "300 700", ROUND),
    body: F("Nunito", "Nunito.woff2", "200 1000", ROUND),
  },
  soft: {
    display: F("Fraunces", "Fraunces.woff2", "100 900", "Georgia, serif"),
    body: F("Nunito", "Nunito.woff2", "200 1000", ROUND),
  },
  bouncy: {
    display: F("Baloo 2", "Baloo2.woff2", "400 800", ROUND),
    body: F("Nunito", "Nunito.woff2", "200 1000", ROUND),
  },
};
