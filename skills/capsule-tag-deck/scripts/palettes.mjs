// capsule-tag-deck: palettes, font pairings and every tone the style draws with.
// Calm, friendly grounds first; the one loud palette (sherbet) is last and never the default.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { faceEm } from "./deck/measure.mjs";

export const PALETTES = {
  oat: { ground: "#F1ECE3", ink: "#23211E", accent: "#3D6A5B", accent2: "#C4865A", muted: "#5D5850", paper: "#FFFDF8", dark: false },
  mist: { ground: "#E8EDEF", ink: "#1C262C", accent: "#3D5C77", accent2: "#6F9886", muted: "#4F5D66", paper: "#FAFCFC", dark: false },
  blush: { ground: "#F4E9E4", ink: "#2A1F22", accent: "#9E4F47", accent2: "#73875F", muted: "#675759", paper: "#FFFAF8", dark: false },
  evening: { ground: "#1E2321", ink: "#ECE8E0", accent: "#DDB46C", accent2: "#8DB5A5", muted: "#ABA79E", paper: "#272D2A", dark: true },
  sherbet: { ground: "#FBF5EA", ink: "#1B1A19", accent: "#C4452E", accent2: "#5E8A2A", muted: "#57524C", paper: "#FFFFFF", dark: false, outline: true },
};

// The pill and card tints of each palette, soft enough that ink reads on them at 7:1 or more.
export const TINTS = {
  oat: ["#D3E1D2", "#F2D8C1", "#DCD6E8", "#D0E0EA", "#EEE2B8"],
  mist: ["#D2E0EB", "#D4E7DD", "#E4DCEA", "#F0E5CD", "#DCE3E6"],
  blush: ["#F1D2CA", "#DFE5CF", "#F3E0C1", "#E2D5E3", "#D5E1E4"],
  evening: ["#33413A", "#473B31", "#3A3846", "#2E3D45", "#45422F"],
  sherbet: ["#F4D35E", "#C8DC64", "#CBB9EF", "#A4C6F6", "#F6BA97"],
};

// Display faces and the reading face of each pairing. All SIL OFL 1.1 (see NOTICE.md).
export const FONTS = {
  soft: {
    display: { family: "Fraunces", file: "assets/fonts/Fraunces.woff2", weight: "400 800", fallback: "serif" },
    body: { family: "Figtree", file: "assets/fonts/Figtree.woff2", weight: "300 900", fallback: "sans-serif" },
  },
  rounded: {
    display: { family: "Nunito", file: "assets/fonts/Nunito.woff2", weight: "200 1000", fallback: "sans-serif" },
    body: { family: "Nunito", file: "assets/fonts/Nunito.woff2", weight: "200 1000", fallback: "sans-serif" },
  },
  clean: {
    display: { family: "Outfit", file: "assets/fonts/Outfit.woff2", weight: "100 900", fallback: "sans-serif" },
    body: { family: "DM Sans", file: "assets/fonts/DMSans.woff2", weight: "100 1000", fallback: "sans-serif" },
  },
};

// em: average glyph width per em for mixed-case English (measured on the woff2s, plus a margin);
// w: the weight the style sets the face at; num: width per em of figures.
export const FACES = {
  Fraunces: { em: 0.45, w: 640, num: 0.6 },
  Nunito: { em: 0.5, w: 820, num: 0.62 },
  Outfit: { em: 0.48, w: 600, num: 0.6 },
};
export const BODIES = {
  Figtree: { em: 0.48, w: 460, strong: 650 },
  Nunito: { em: 0.49, w: 520, strong: 760 },
  "DM Sans": { em: 0.5, w: 430, strong: 620 },
};
const isMono = (family) => /mono/i.test(family ?? "");
// a brand face: averages from the advances the build measured in Chrome (deck/faces.mjs; a wide fallback without it)
const measured = (f) => ({ em: faceEm(f), num: faceEm(f, { text: "0123456789$%,." }) });
export const face = (theme) => (theme.fonts.display.brand ? { ...measured(theme.fonts.display), w: 700 } : FACES[theme.fonts.display.family] ?? { em: isMono(theme.fonts.display.family) ? 0.64 : 0.54, w: 700, num: 0.66 });
export const body = (theme) => (theme.fonts.body.brand ? { em: measured(theme.fonts.body).em, w: 400, strong: 700 } : BODIES[theme.fonts.body.family] ?? { em: isMono(theme.fonts.body.family) ? 0.64 : 0.53, w: 400, strong: 700 });

const same = (a, b) => String(a ?? "").toUpperCase() === String(b ?? "").toUpperCase();
const pick = (cands, against, min) => cands.find((c) => contrast(c, against) >= min) ?? cands.reduce((a, b) => (contrast(b, against) > contrast(a, against) ? b : a));

/** A fill that keeps `ink` at `min`:1 or more: the mix of `from` toward `to` is eased off until it reads. */
function readableMix(from, to, t, ink, min) {
  for (let k = t; k > 0; k -= 0.02) {
    const c = mixRgb(from, to, k);
    if (contrast(ink, c) >= min) return c;
  }
  return from;
}

/** Every tone the style draws with, derived from the theme's palette, so a brand or accent override carries through. */
export function tones(theme) {
  const p = theme.palette;
  const base = PALETTES[p.name];
  const pristine = !!base && same(base.ground, p.ground) && same(base.ink, p.ink);
  const dark = !!p.dark;
  const accent2 = p.accent2 ?? p.accent;
  const paper0 = pristine ? base.paper : dark ? mixRgb(p.ground, p.ink, 0.07) : mixRgb(p.ground, "#FFFFFF", 0.72);
  const ink = liftTone(p.ink, paper0, 7).hex;
  const paper = contrast(ink, paper0) >= 7 ? paper0 : p.ground;
  const tints = pristine
    ? TINTS[p.name].map((c) => (contrast(ink, c) >= 7 ? c : readableMix(paper, c, 1, ink, 7)))
    : [[p.accent, 0.2], [accent2, 0.24], [p.ink, 0.07], [p.accent, 0.34], [accent2, 0.13]].map(([c, t]) => readableMix(paper, c, dark ? t * 1.3 : t, ink, 7));
  const outline = pristine && !!base.outline;
  const line = outline ? p.ink : mixRgb(paper, p.ink, dark ? 0.16 : 0.14);
  const shade = dark ? mixRgb(p.ground, "#000000", 0.42) : mixRgb(p.ground, p.ink, outline ? 0.9 : 0.09);
  const track = dark ? mixRgb(p.ground, p.ink, 0.12) : mixRgb(p.ground, p.ink, 0.08);
  const onAccent = pick([paper, p.ground, ink, "#FFFFFF", "#151515"], p.accent, 4.5);
  const accentText = theme.accentText ?? liftTone(p.accent, p.ground, 4.5).hex;
  const accentGround = liftTone(accentText, p.ground, 4.6).hex;
  const accentPaper = liftTone(accentText, paper, 4.6).hex;
  // display type in the accent (48 px and up) needs 3:1 on the ground and on cards
  const accentBig = liftTone(liftTone(p.accent, p.ground, 3.3).hex, paper, 3.3).hex;
  const mutedGround = liftTone(p.muted, p.ground, 4.6).hex;
  const mutedPaper = liftTone(p.muted, paper, 4.6).hex;
  // chart fills carry data, so every bar keeps 3:1 on its track (WCAG 1.4.11): the accent (lifted if it
  // has to be) for the lead bar and meters, a softer accent for the rest; when the softer one cannot be
  // told apart, the lead bar goes on to 4.5:1
  const soft = [0.5, 0.42, 0.34, 0.26, 0.18, 0.1, 0].map((k) => mixRgb(p.accent, paper, k)).find((c) => contrast(c, track) >= 3) ?? liftTone(p.accent, track, 3).hex;
  const lead = contrast(p.accent, track) >= 3 ? p.accent : liftTone(p.accent, track, 3).hex;
  const mark = contrast(lead, soft) >= 1.3 ? lead : liftTone(lead, track, Math.min(contrast(soft, track) + 1.5, 7)).hex;
  return { mark, ground: p.ground, ink, paper, tints, outline, line, shade, track, accent: p.accent, accent2, onAccent, accentGround, accentPaper, accentBig, mutedGround, mutedPaper, soft, dark };
}
