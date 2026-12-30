// Palettes and font pairings for studio-blocks-deck.
//
// A slide is a composition of flat colour blocks on a ground: four block colours (accent, accent2,
// block3, block4), a paper tone for quiet panels and the ink. Big type sits on the ground and runs over
// the edge of one block, the "cross" block, whose colour is picked so the ink reads on it (see tones.mjs).
// block3, block4 and cross (night's deep rust: no mid tone carries light ink) are this style's own
// extra keys; the engine passes them through untouched. When a brand or an accent override changes the
// accent, they are mixed from the new colours instead.
// Muted palettes come first; "pop" is the loud one and is never the default.

export const palettes = {
  clay: { ground: "#EAE3D6", paper: "#F6F2EA", ink: "#1F1B16", accent: "#C4663E", accent2: "#6F8466", block3: "#DDB35E", block4: "#A9B6C0", muted: "#5D564C", dark: false },
  chalk: { ground: "#E2E2DC", paper: "#F2F2EE", ink: "#17191B", accent: "#3F6A86", accent2: "#CF9B3A", block3: "#E3C2AC", block4: "#8E9C7E", muted: "#53575A", dark: false },
  fig: { ground: "#EEE5DE", paper: "#F8F3EE", ink: "#231A19", accent: "#9E4A3E", accent2: "#3E5E5B", block3: "#E7B8A2", block4: "#C8C6A6", muted: "#5F5450", dark: false },
  night: { ground: "#181715", paper: "#26241F", ink: "#EEE9DF", accent: "#D27A4E", accent2: "#8DA084", block3: "#C6A35B", block4: "#7E8D9E", cross: "#6E3B26", muted: "#A9A397", dark: true },
  pop: { ground: "#F3EFE6", paper: "#FBF9F4", ink: "#121212", accent: "#FF5B2E", accent2: "#2D5BD0", block3: "#FFC83A", block4: "#F59BC2", muted: "#555048", dark: false },
};

// Heavy display + a plain sans for text + a mono for labels. Files are relative to the skill folder;
// every face ships with its OFL text in assets/fonts.
const f = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });
const SANS = "Helvetica Neue, Arial, sans-serif";
const MONO = "Menlo, monospace";
export const fonts = {
  studio: {
    display: f("Bricolage Grotesque", "BricolageGrotesque.woff2", "200 800", SANS),
    body: f("Instrument Sans", "InstrumentSans.woff2", "400 700", SANS),
    mono: f("DM Mono", "DMMono-Medium.woff2", "500", MONO),
  },
  syne: {
    display: f("Syne", "Syne.woff2", "400 800", SANS),
    body: f("Inter Tight", "InterTight.woff2", "100 900", SANS),
    mono: f("JetBrains Mono", "JetBrainsMono.woff2", "100 800", MONO),
  },
  serif: {
    display: f("Fraunces", "Fraunces.woff2", "100 900", "Georgia, serif"),
    body: f("Instrument Sans", "InstrumentSans.woff2", "400 700", SANS),
    mono: f("DM Mono", "DMMono-Medium.woff2", "500", MONO),
  },
};

// Per pairing: the display weight and the average advance of a character (spaces included) in em,
// measured in Chrome on English sentences at the CSS below (em: sentence case, num: figures and signs).
// A brand's display face is measured by the build (fit.mjs).
export const DISPLAY = {
  studio: { weight: 800, em: 0.40, small: 0.43, num: 0.49, light: 300, lead: 0.92 },
  syne: { weight: 700, em: 0.49, small: 0.49, num: 0.62, light: 400, lead: 0.92 },
  // Fraunces descends further: its headlines get more leading so lines never touch (D11)
  serif: { weight: 800, em: 0.39, small: 0.44, num: 0.49, light: 300, lead: 1.02 },
};
// em is measured at 100 px and small at 40 px: optical sizing (Bricolage, Fraunces) widens small type
export const WIDEST = { weight: 700, em: 0.49, small: 0.49, num: 0.62, light: 400, lead: 0.96 };
export const TEXT_EM = 0.44; // Instrument Sans and Inter Tight, regular
export const MONO_EM = 0.68; // both monos, caps, tracked .08em
