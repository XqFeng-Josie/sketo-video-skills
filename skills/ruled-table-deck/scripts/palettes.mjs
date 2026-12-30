// Palettes, font pairings and the tones ruled-table-deck draws with.
//
// The look is a well-set index or spec sheet: paper, one ink, heavy and hairline rules, one accent for
// index numbers and the marked row. Muted paper-and-ink palettes come first; the dark "carbon" and the
// warmer "manila" folder come last and are never the default.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";

export const PALETTES = {
  paper: { ground: "#EEEAE0", paper: "#F6F3EB", ink: "#1A1916", accent: "#A8432A", accent2: "#3B5566", muted: "#5C574D", dark: false },
  ledger: { ground: "#E2E5D9", paper: "#ECEEE5", ink: "#17201A", accent: "#2C664A", accent2: "#8A6A2F", muted: "#4E5950", dark: false },
  slate: { ground: "#E3E4E2", paper: "#EFF0EE", ink: "#15171A", accent: "#2F4C74", accent2: "#A9522F", muted: "#53575C", dark: false },
  carbon: { ground: "#1B1A18", paper: "#24231F", ink: "#EAE5D9", accent: "#D9934F", accent2: "#8FB0A4", muted: "#A39D90", dark: true },
  manila: { ground: "#E9D8A6", paper: "#F1E5BF", ink: "#211B10", accent: "#962E1C", accent2: "#2F4A3A", muted: "#57492B", dark: false },
};

const f = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });

// Each pairing: a display face for titles, terms and figures; a body face for reading; a mono for the
// metadata columns, running heads and page numbers.
export const FONTS = {
  index: {
    display: f("Newsreader", "Newsreader.woff2", "200 800", "Georgia, serif"),
    body: f("Instrument Sans", "InstrumentSans.woff2", "400 700", "Helvetica Neue, Arial, sans-serif"),
    mono: f("IBM Plex Mono", "IBMPlexMono-Regular.woff2", "400", "Menlo, monospace"),
  },
  grotesk: {
    display: f("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    body: f("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    mono: f("Geist Mono", "GeistMono.woff2", "100 900", "Menlo, monospace"),
  },
  modern: {
    display: f("Bodoni Moda", "BodoniModa.woff2", "400 900", "Didot, Georgia, serif"),
    body: f("Geist", "Geist.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    mono: f("Geist Mono", "GeistMono.woff2", "100 900", "Menlo, monospace"),
  },
};

// Display weights per face: `big` for titles and figures, `term` for table terms and column heads.
export const WEIGHTS = {
  Newsreader: { big: 400, term: 600, track: -0.015 },
  Archivo: { big: 700, term: 600, track: -0.025 },
  "Bodoni Moda": { big: 500, term: 600, track: -0.01 },
};
export const weightsFor = (family) => WEIGHTS[family] ?? { big: 600, term: 600, track: -0.01 };

const pick = (cands, bg, min) => cands.find((c) => contrast(c, bg) >= min) ?? cands.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a));
const lift = (fg, bg, min) => (contrast(fg, bg) >= min ? fg.toUpperCase() : liftTone(fg, bg, min).hex.toUpperCase());

/** Every tone the style draws with, derived from the theme's palette, so a brand or accent override carries through. */
export function tones(theme) {
  const p = theme.palette;
  const dark = !!p.dark;
  const paper = p.paper ?? mixRgb(p.ground, dark ? p.ink : "#FFFFFF", dark ? 0.05 : 0.4);
  const tint = mixRgb(p.ground, p.accent, dark ? 0.16 : 0.11); // the marked row and the chosen side
  const ink = p.ink;
  const hair = mixRgb(p.ink, p.ground, dark ? 0.55 : 0.5); // hairline rules
  const accentText = lift(theme.accentText ?? p.accent, p.ground, 4.6); // accent text under 48 px
  const accentTint = lift(accentText, tint, 4.6); // the same on the marked row
  const accentBig = lift(p.accent, p.ground, 3.2); // accent display type, 48 px and up
  const accentBigTint = lift(accentBig, tint, 3.2);
  const muted = lift(p.muted, p.ground, 4.6);
  const mutedTint = lift(muted, tint, 4.6);
  const mutedPaper = lift(muted, paper, 4.6);
  const onAccent = pick([p.ground, p.ink, "#FFFFFF", "#111111"], p.accent, 4.5);
  const bar = mixRgb(p.ink, p.ground, dark ? 0.35 : 0.3); // a bar that is not the highlighted one
  const mark = lift(p.accent, p.ground, 3); // the highlighted bar, the line and its points: 3:1 on the ground
  return { mark, paper, tint, ink, hair, accentText, accentTint, accentBig, accentBigTint, muted, mutedTint, mutedPaper, onAccent, bar, dark };
}
