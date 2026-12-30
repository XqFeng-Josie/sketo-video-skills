// Tones derived from a palette for organic-shapes-deck: the card stocks, the shape colours, and every
// text colour lifted until it reads on what it sits on. Shared by the CSS (style.mjs) and the layouts.
import { contrast, liftTone } from "./sketo-lint/color.mjs";
import { mix } from "./ornaments.mjs";

/** The text colour for a fill: ink or ground, whichever reads better, lifted to `min` if it must. */
export function onFill(p, fill, min = 4.6) {
  const c = contrast(p.ink, fill) >= contrast(p.ground, fill) ? p.ink : p.ground;
  return liftTone(c, fill, min).hex;
}

const cache = new WeakMap();
export function derive(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const dark = !!p.dark;
  const tint = p.tint ?? mix(p.accent, p.ground, 0.45);
  const accent2 = p.accent2 ?? mix(p.ink, p.accent, 0.35);
  const paper = p.paper && contrast(p.paper, p.ground) > 1.06 ? p.paper : dark ? mix(p.ground, "#FFFFFF", 0.07) : mix(p.ground, "#FFFFFF", 0.62);
  // card stocks: plain paper and three washes of the shape colours
  const stocks = [paper, mix(paper, p.accent, dark ? 0.12 : 0.13), mix(paper, accent2, dark ? 0.14 : 0.16), mix(paper, tint, dark ? 0.12 : 0.3)];
  const worst = (c) => stocks.reduce((a, s) => (contrast(c, s) < contrast(c, a) ? s : a));
  let cardInk = p.ink;
  if (contrast(cardInk, worst(cardInk)) < 7) cardInk = liftTone(cardInk, worst(cardInk), 7).hex;
  const cardMuted = liftTone(mix(cardInk, paper, 0.3), worst(mix(cardInk, paper, 0.3)), 4.8).hex;
  const cardAccent = liftTone(p.accent, worst(p.accent), 4.8).hex;
  const ghost = mix(p.ground, p.accent, dark ? 0.1 : 0.12);
  const d = {
    dark, paper, stocks, tint, accent2,
    shapes: [p.accent, tint, accent2],
    cardInk, cardMuted, cardAccent,
    muted: liftTone(liftTone(p.muted, ghost, 5.2).hex, p.ground, 5).hex, // reads on the ground and on the ghost blob, with headroom for the grain
    accentText: liftTone(p.accent, p.ground, 4.8).hex,
    accentDisplay: liftTone(p.accent, p.ground, 3.2).hex, // accent type of 48 px and up
    ghost,                                               // the big quiet blob behind some slides
    line: dark ? mix(p.ink, p.ground, 0.15) : p.ink,     // pen lines: outlines, squiggles, rings
  };
  cache.set(theme, d);
  return d;
}
