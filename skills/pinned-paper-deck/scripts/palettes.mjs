// Palettes and font pairings for pinned-paper-deck. Muted first. ground is the board the cards are
// pinned to, paper the main card stock, ink the type on the board, accent the pens, pins and stamps,
// accent2 the second pen and the tape tint, muted the quiet text on the board. metal picks the pins'
// finish (steel or brass). Card type and the alternate card stocks are derived in style.mjs.
export const PALETTES = {
  butter: { ground: "#E8DC98", paper: "#FBF5E3", ink: "#1F3470", accent: "#B4442C", accent2: "#6F7B3C", muted: "#4A4D5A", dark: false, metal: "steel" },
  kraft: { ground: "#C9AD84", paper: "#F7F1E3", ink: "#1E3A2B", accent: "#9C3A22", accent2: "#2F5D46", muted: "#33392F", dark: false, metal: "brass" },
  sky: { ground: "#C9D6DC", paper: "#FBF8F1", ink: "#22262D", accent: "#B04A27", accent2: "#2E5B75", muted: "#444C55", dark: false, metal: "steel" },
  charcoal: { ground: "#2D2C2A", paper: "#EEE6D2", ink: "#EFE8D6", accent: "#D9A441", accent2: "#8DAE9C", muted: "#B9B1A1", dark: true, metal: "brass" },
};

const F = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });

export const FONTS = {
  field: {
    display: F("Space Grotesk", "SpaceGrotesk.woff2", "300 700", "Helvetica Neue, Arial, sans-serif"),
    body: F("Space Grotesk", "SpaceGrotesk.woff2", "300 700", "Helvetica Neue, Arial, sans-serif"),
    mono: F("DM Mono", "DMMono-Medium.woff2", "500", "ui-monospace, monospace"),
  },
  marker: {
    display: F("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    body: F("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    mono: F("JetBrains Mono", "JetBrainsMono.woff2", "100 800", "ui-monospace, monospace"),
  },
};

// The handwriting face of each pairing. The style contract has display, body and mono slots; the hand
// is this style's fourth face, embedded by style.css() itself (OFL, see assets/fonts).
export const HANDS = {
  // lead: extra leading for stacked hand lines (Kalam's l over y spans 1.07 em, Caveat's 0.89 em)
  field: { family: "Caveat", file: "assets/fonts/Caveat.woff2", weight: "400 700", size: 1, lead: 0 },
  marker: { family: "Kalam", file: "assets/fonts/Kalam-Bold.woff2", weight: "700", size: 0.84, lead: 0.16 },
};
