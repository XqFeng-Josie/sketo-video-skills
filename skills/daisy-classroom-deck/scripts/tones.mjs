// Tones derived from a palette for daisy-classroom-deck: the card stocks, the badge fills, the flower
// colours and every text colour lifted until it reads on what it sits on. Shared by style.mjs and the
// layouts.
import { contrast, liftTone } from "./sketo-lint/color.mjs";
import { mix, lum } from "./ornaments.mjs";

/** The text colour for a fill: ink or ground, whichever reads better, lifted to `min` if it must. */
export function onFill(p, fill, min = 4.6) {
  const c = contrast(p.ink, fill) >= contrast(p.ground, fill) ? p.ink : p.ground;
  const alt = contrast(p.ink, fill) >= contrast(p.ground, fill) ? p.ground : p.ink;
  const best = contrast(c, fill) >= min ? c : contrast(alt, fill) >= min ? alt : liftTone(c, fill, min).hex;
  return best;
}

const cache = new WeakMap();
export function derive(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const dark = !!p.dark;
  const branded = !!theme.brand;
  const tint = p.tint ?? mix(p.accent, p.ground, 0.6);
  const accent2 = p.accent2 ?? mix(p.ink, p.accent, 0.4);
  // the pen line round every flower and the card edges; a brand's ink replaces the palette's
  const line = dark ? (branded ? mix(p.ground, "#000000", 0.45) : p.line ?? "#1C2621") : branded ? p.ink : p.line ?? p.ink;
  // cards are always a light stock, even on a dark ground (a sheet of paper on a chalkboard)
  const paper = dark ? (p.petal && lum(p.petal) > 0.75 ? mix(p.petal, p.ground, 0.06) : "#F4F1E6") : p.paper && contrast(p.paper, p.ground) > 1.04 ? p.paper : mix(p.ground, "#FFFFFF", 0.7);
  const cardInkBase = dark ? (p.ground && lum(p.ground) < 0.2 ? p.ground : "#22281F") : p.ink;
  const stocks = [paper, mix(paper, dark || lum(tint) < 0.45 ? accent2 : tint, dark ? 0.22 : 0.45), mix(paper, accent2, 0.16), mix(paper, p.accent, 0.12)];
  const worst = (c) => stocks.reduce((a, s) => (contrast(c, s) < contrast(c, a) ? s : a));
  // lift a colour until it reads on every stock (a few passes, as each lift can change which is worst)
  const onAll = (c, min) => { for (let k = 0; k < 6 && contrast(c, worst(c)) < min; k++) c = liftTone(c, worst(c), min + 0.05).hex; return c; };
  const cardInk = onAll(cardInkBase, 7);
  const cardMuted = onAll(mix(cardInk, paper, 0.32), 4.8);
  const cardAccent = onAll(p.accent, 4.8);
  const flowers = {
    petal: p.petal ?? (dark ? "#F5F2E7" : "#FFFDF6"),
    centre: p.centre ?? "#E2AF3A",
    leaf: p.leaf ?? mix("#7E9A6B", p.ink, 0.1),
    wild: p.wild ?? "#7F9EC0",
    wild2: p.wild2 ?? "#B59BC2",
    rule: p.rule ?? mix(paper, p.accent, 0.35),
  };
  // badge fills: the accent, the second colour, and a deeper accent for variety
  const fills = [p.accent, accent2, mix(p.accent, line, 0.22)];
  const d = {
    dark, paper, stocks, tint, accent2, line, fills, ...flowers,
    cardInk, cardMuted, cardAccent,
    muted: liftTone(p.muted ?? mix(p.ink, p.ground, 0.35), p.ground, 5).hex,
    accentText: liftTone(p.accent, p.ground, 4.8).hex,
    accentDisplay: liftTone(p.accent, p.ground, 3.2).hex,
    graphite: dark ? mix(p.ink, p.ground, 0.2) : mix(line, p.ground, 0.2),
    margin: mix("#D98C83", paper, 0.1),
    // the flat highlighter band behind the highlighted schedule slot: the second colour washed toward paper
    // until card ink reads on it
    highlight: (() => { for (const t of [0.5, 0.6, 0.7, 0.8, 0.9]) { const c = mix(accent2, paper, t); if (contrast(cardInk, c) >= 6) return c; } return mix(accent2, paper, 0.95); })(),
    gingham: { cloth: dark ? flowers.petal : paper, check: dark ? accent2 : p.accent },
  };
  cache.set(theme, d);
  return d;
}
