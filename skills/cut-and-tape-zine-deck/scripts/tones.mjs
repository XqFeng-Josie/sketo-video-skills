// Tones derived from a palette for cut-and-tape-zine-deck: the card stocks, the type on cards, the quiet
// text on the ground, the tape and scrap colours, the halftone inks and the ransom-label stocks. Shared by
// the CSS and the layouts, so a brand or an accent override carries through everywhere.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";

const cache = new WeakMap();
const best = (bg, cands, min = 4.5) => cands.find((c) => contrast(c, bg) >= min) ?? cands.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a));
const up = (h) => String(h).toUpperCase();

/** The kraft scrap colour for a ground: the palette's kraft, pulled toward the ground to sit in it, then pushed off it until it reads as a separate piece. */
export function scrapTone(kraft, ground, dark) {
  let c = mixRgb(kraft, ground, dark ? 0.12 : 0.22);
  // a scrap that melts into its ground goes darker on light grounds and lighter on dark ones
  for (let i = 0; i < 20 && contrast(c, ground) < 1.32; i++) c = mixRgb(c, dark ? "#F2E2C2" : "#5A3E1E", 0.12);
  return up(c);
}

export function derive(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const dark = !!p.dark;
  const ground = p.ground;
  const paper = p.paper && contrast(p.paper, ground) > 1.12 ? p.paper : dark ? "#EFE8D8" : up(mixRgb(ground, "#FFFFFF", 0.78));
  const kraftBase = p.kraft ?? (dark ? "#A9875A" : "#BF9A68");
  const stocks = {
    paper,
    tint: up(mixRgb(paper, p.accent, dark ? 0.1 : 0.09)),
    kraft: up(mixRgb(kraftBase, paper, 0.38)),
  };
  // a kraft card on a kraft ground still reads as a separate sheet: lighten it toward the paper until it does
  const rgbGap = (a, b) => Math.hypot(...[1, 3, 5].map((k) => parseInt(a.slice(k, k + 2), 16) - parseInt(b.slice(k, k + 2), 16)));
  for (let i = 0; i < 12 && contrast(stocks.kraft, ground) < 1.22 && rgbGap(stocks.kraft, ground) < 50; i++) stocks.kraft = up(mixRgb(stocks.kraft, dark ? kraftBase : paper, 0.14));
  // type on cards reads on every stock at 7:1
  const darkest = Object.values(stocks).reduce((a, c) => (contrast("#000000", c) < contrast("#000000", a) ? c : a));
  let cardInk = dark ? "#1E1C19" : p.ink;
  if (contrast(cardInk, darkest) < 7) cardInk = liftTone(cardInk, darkest, 7).hex;
  const cardMuted = liftTone(mixRgb(cardInk, paper, 0.3), darkest, 4.8).hex;
  const cardAccent = liftTone(p.accent, darkest, 4.8).hex;
  const cardAccentBig = liftTone(p.accent, darkest, 3.3).hex; // accent display type (48 px and up) on cards
  const groundMuted = liftTone(p.muted ?? mixRgb(p.ink, ground, 0.35), ground, 5).hex; // headroom for the toner specks
  const accentText = theme.accentText ?? liftTone(p.accent, ground, 4.5).hex;
  const accentGround = liftTone(accentText, ground, 4.8).hex;
  const accentBig = liftTone(p.accent, ground, 3.3).hex;
  const accent2 = p.accent2 ?? p.accent;
  // the off-register second drum behind display type: the accent, unless it nearly matches the ink or the ground
  const offset = contrast(p.accent, ground) >= 1.6 && contrast(p.accent, p.ink) >= 1.6 ? p.accent : up(mixRgb(p.ink, ground, 0.55));
  const scrap = scrapTone(kraftBase, ground, dark);
  const tape = p.tape ?? (dark ? "#D9CB9F" : "#E9DAAA");
  const washi = [
    { base: up(mixRgb(paper, p.accent, 0.12)), ink: p.accent },
    { base: up(mixRgb(paper, accent2, 0.14)), ink: accent2 },
    { base: up(mixRgb(paper, p.ink, 0.06)), ink: dark ? cardInk : p.ink },
  ];
  // ransom-label stocks: each letter's own scrap and a letter colour that reads on it at 4.5:1
  const ransom = [
    { bg: paper, fg: cardInk },
    { bg: dark ? "#141311" : p.ink, fg: best(dark ? "#141311" : p.ink, [paper, "#FFFFFF"]) },
    { bg: p.accent, fg: best(p.accent, [paper, cardInk, "#FFFFFF", "#141311"]) },
    { bg: stocks.kraft, fg: best(stocks.kraft, [cardInk, "#141311"]) },
    { bg: tape, fg: best(tape, [cardInk, "#141311"]) },
  ].filter((s) => contrast(s.fg, s.bg) >= 4.5);
  const onAccent = best(p.accent, [paper, cardInk, "#FFFFFF", "#141311"]);
  const halftone = { ink: dark ? up(mixRgb(p.ink, ground, 0.15)) : p.ink, offset };
  const d = { dark, ground, ink: p.ink, paper, stocks, cardInk, cardMuted, cardAccent, cardAccentBig, groundMuted, accentText, accentGround, accentBig, accent: p.accent, onAccent, accent2, offset, scrap, tape, washi, ransom, halftone };
  cache.set(theme, d);
  return d;
}
