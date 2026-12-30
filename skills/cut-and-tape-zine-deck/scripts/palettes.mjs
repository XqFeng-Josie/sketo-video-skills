// Palettes and font pairings for cut-and-tape-zine-deck. Muted, print-like first; the dark one last.
// ground is the sheet the cards are taped onto (newsprint, kraft, pale blue board), paper the card
// stock, ink the type and the photocopy black, accent the second riso drum (the off-register print,
// the washi pattern, the ransom scraps), accent2 a third colour used sparingly, kraft the scrap stock,
// tape the masking-tape tint, muted the quiet text on the ground. Card type is derived in style.mjs.
export const PALETTES = {
  newsprint: { ground: "#E7E2D6", paper: "#F8F5EE", ink: "#1C1B19", accent: "#C8402E", accent2: "#2F5E8C", muted: "#57534B", kraft: "#BF9A68", tape: "#E9DAAA", dark: false },
  kraft: { ground: "#C3A273", paper: "#F3ECDD", ink: "#22180F", accent: "#24385C", accent2: "#A8432A", muted: "#3F3122", kraft: "#A9834F", tape: "#EDE3C4", dark: false, grain: "kraft" },
  bluebook: { ground: "#C9D7DD", paper: "#F6F2E8", ink: "#3A271B", accent: "#8E4A28", accent2: "#C9A04A", muted: "#4A3A2E", kraft: "#C0A27A", tape: "#EADCB0", dark: false },
  mimeo: { ground: "#E4DECB", paper: "#FBF8EE", ink: "#1D2A27", accent: "#2E7A66", accent2: "#D9952F", muted: "#4C5550", kraft: "#BC9C6C", tape: "#E8D9A6", dark: false },
  backroom: { ground: "#24221F", paper: "#EFE8D8", ink: "#EEE6D5", accent: "#E0563E", accent2: "#D8B456", muted: "#B9B0A0", kraft: "#A9875A", tape: "#D9CB9F", dark: true },
};

const F = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });
const SANS = "Helvetica Neue, Arial, sans-serif";
const MONO = "Courier New, ui-monospace, monospace";

export const FONTS = {
  cutup: {
    display: F("Anton", "Anton.woff2", "400", "Impact, Arial Narrow, sans-serif"),
    body: F("Archivo", "Archivo.woff2", "100 900", SANS),
    mono: F("Courier Prime", "CourierPrime-Bold.woff2", "700", MONO),
  },
  broadsheet: {
    display: F("Big Shoulders Display", "BigShouldersDisplay.woff2", "100 900", "Arial Narrow, sans-serif"),
    body: F("Work Sans", "WorkSans.woff2", "100 900", SANS),
    mono: F("Space Mono", "SpaceMono-Bold.woff2", "700", MONO),
  },
  pressroom: {
    display: F("Archivo", "Archivo.woff2", "100 900", "Arial Narrow, sans-serif"),
    body: F("Work Sans", "WorkSans.woff2", "100 900", SANS),
    mono: F("Courier Prime", "CourierPrime-Bold.woff2", "700", MONO),
  },
};

// How each pairing sets its display face: weight, width (Archivo's wdth axis) and tracking.
export const DISPLAY = {
  cutup: { weight: 400, wdth: null, track: "0", upper: true },
  broadsheet: { weight: 850, wdth: null, track: "-.005em", upper: true },
  pressroom: { weight: 850, wdth: 62, track: "-.01em", upper: true },
};
