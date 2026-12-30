// Palettes and font pairings for daisy-classroom-deck. Soft and muted first; the bright primary-school
// palette is last and never the default.
//
// ground is the paper, paper a lighter stock for cards and the lesson-plan sheet, ink the type, accent the
// main colour (big type, fills, the badge), accent2 the second, tint a pale wash for cards and bands,
// muted the quiet text. The flower roles: petal (daisy petals), centre (daisy eyes), leaf (stems and
// leaves), wild and wild2 (the small wildflowers), rule (ruled-paper lines and gingham), line (the pen line
// round every flower).
export const PALETTES = {
  buttercup: {
    ground: "#F5EEDC", paper: "#FFFBF1", ink: "#2E3626", accent: "#6B8A5F", accent2: "#DDB244", tint: "#EFDDA6", muted: "#5D6553",
    petal: "#FFFDF6", centre: "#E2AF3A", leaf: "#7E9A6B", wild: "#7F9EC0", wild2: "#B59BC2", rule: "#A8BFD3", line: "#3A3D2E", dark: false,
  },
  chalk: {
    ground: "#E1E8EC", paper: "#F8FAF9", ink: "#1F2E3A", accent: "#4D7695", accent2: "#E0B955", tint: "#C9D8E2", muted: "#51616D",
    petal: "#FFFFFF", centre: "#E2B44A", leaf: "#7D9C84", wild: "#5E85AD", wild2: "#C79AA6", rule: "#9AB3C6", line: "#22313C", dark: false,
  },
  blush: {
    ground: "#F4E2DA", paper: "#FDF6F2", ink: "#3A2629", accent: "#B05A5F", accent2: "#8FA683", tint: "#EEC9BE", muted: "#6D5256",
    petal: "#FFFBF8", centre: "#E1AC4A", leaf: "#88A07A", wild: "#8A9FC6", wild2: "#C77F8D", rule: "#D9B1AA", line: "#3A2629", dark: false,
  },
  meadow: {
    ground: "#E5E9D7", paper: "#F8F8EE", ink: "#243026", accent: "#B66E45", accent2: "#5F8460", tint: "#D3DDBE", muted: "#536051",
    petal: "#FFFEF7", centre: "#E0AC3E", leaf: "#6F9163", wild: "#7C98BC", wild2: "#C98C6E", rule: "#A9BDB0", line: "#283326", dark: false,
  },
  chalkboard: {
    ground: "#2F3D36", paper: "#3A4A42", ink: "#F0ECDF", accent: "#E8C66C", accent2: "#A8C6A2", tint: "#46584E", muted: "#BAC3B4",
    petal: "#F5F2E7", centre: "#E3B64C", leaf: "#8EAE86", wild: "#9DB6D6", wild2: "#D7A7B4", rule: "#61766A", line: "#1C2621", dark: true,
  },
  crayon: {
    ground: "#FFF4D8", paper: "#FFFFFF", ink: "#1E2A46", accent: "#D9443A", accent2: "#2F70B6", tint: "#FBE08A", muted: "#4A5370",
    petal: "#FFFFFF", centre: "#F5C12A", leaf: "#3D9853", wild: "#2F70B6", wild2: "#E0483B", rule: "#8DB6DF", line: "#1E2A46", dark: false,
  },
};

const F = (family, file, weight, fallback, extra = {}) => ({ family, file: `assets/fonts/${file}`, weight, fallback, ...extra });
const ROUND = "ui-rounded, Nunito, Helvetica Neue, Arial, sans-serif";
const SANS = "Helvetica Neue, Arial, sans-serif";

export const FONTS = {
  classroom: {
    display: F("Fredoka", "Fredoka.woff2", "300 700", ROUND),
    body: F("Lexend", "Lexend.woff2", "100 900", SANS),
  },
  notebook: {
    display: F("Nunito", "Nunito.woff2", "200 1000", ROUND),
    body: F("Atkinson Hyperlegible Next", "AtkinsonHyperlegibleNext.woff2", "200 800", SANS),
  },
  workshop: {
    display: F("Baloo 2", "Baloo2.woff2", "400 800", ROUND),
    body: F("Figtree", "Figtree.woff2", "300 900", SANS),
  },
};
