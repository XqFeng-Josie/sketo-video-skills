// Tones derived from a palette for pinned-paper-deck: card stocks, card type, the board's quiet text,
// tape and metal. Shared by the CSS (style.mjs) and the layouts (ornament colours).
import { contrast, liftTone } from "./sketo-lint/color.mjs";
import { mix } from "./ornaments.mjs";

const cache = new WeakMap();
/**
 * Everything the CSS and the layouts need beyond the palette: the card stocks, the type on cards
 * (lifted until it reads on the darkest stock), the board's quiet text, the tape tint and the metal.
 */
export function derive(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const dark = !!p.dark;
  const paper = p.paper && contrast(p.paper, p.ground) > 1.15 ? p.paper : dark ? "#EEE6D2" : mix(p.ground, "#FFFFFF", 0.84);
  const stocks = {
    paper,
    paper2: mix(paper, dark ? "#D8C59C" : p.ground, 0.3),
    paper3: mix(paper, p.accent2 ?? p.accent, 0.1),
    kraft: mix(paper, "#C4A274", 0.42),
  };
  const darkest = Object.values(stocks).reduce((a, c) => (contrast("#000000", c) < contrast("#000000", a) ? c : a));
  let cardInk = dark ? mix(p.ground, "#000000", 0.12) : p.ink;
  if (contrast(cardInk, darkest) < 7) cardInk = liftTone(cardInk, darkest, 7).hex;
  const cardMuted = liftTone(mix(cardInk, paper, 0.28), darkest, 4.6).hex;
  const cardAccent = liftTone(p.accent, darkest, 4.6).hex;
  const boardMuted = liftTone(p.muted, p.ground, 5.2).hex; // headroom for the paper texture under small text
  const handBoard = liftTone(p.accent, p.ground, 4.6).hex;
  const accentDisplay = liftTone(p.accent, p.ground, 3.2).hex; // accent type of 48 px and up (the section numeral)
  const d = {
    dark, stocks, cardInk, cardMuted, cardAccent, boardMuted, handBoard, accentDisplay,
    metal: p.metal ?? (dark ? "brass" : "steel"),
    tape: mix(stocks.paper, p.accent2 ?? p.accent, 0.2),
    pin1: p.accent, pin2: p.accent2 ?? p.ink,
    seed: 0,
  };
  cache.set(theme, d);
  return d;
}

