// The colours of a studio-blocks slide, worked out from the theme so that any palette, brand or accent
// override keeps its text readable:
// - four block colours (accent, accent2, block3, block4) and, for each, the text colour that reads on it;
// - "cross", the block that big type runs over: the palette's own cross colour, else one of the block
//   colours on which the ink reads at 4.6:1, else the accent lifted away from the ink until it does;
// - a "shade" of each block (the block mixed toward the ink) for the offset slab behind a panel.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { palettes } from "./palettes.mjs";

const up = (h) => h.toUpperCase();
export const mix = (a, b, t) => up(mixRgb(a, b, t));

/** The first candidate that reads on bg at 4.5:1, else the strongest one. */
export function onColour(bg, candidates) {
  for (const c of candidates) if (contrast(c, bg) >= 4.5) return c;
  return candidates.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a));
}

export function tones(theme) {
  const p = theme.palette;
  const base = palettes[p.name];
  const paper = p.paper ?? mix(p.ground, "#FFFFFF", p.dark ? 0.07 : 0.5);
  // the palette's own extra blocks only while its accents are the ones it was drawn with
  const own = base && !theme.brand && up(base.accent) === up(p.accent) && up(base.accent2 ?? "") === up(p.accent2 ?? "");
  const a = up(p.accent);
  const b = up(p.accent2 ?? mix(p.accent, p.dark ? p.ground : p.ink, 0.45));
  const c = own && base.block3 ? base.block3 : mix(a, paper, 0.55);
  const d = own && base.block4 ? base.block4 : mix(b, paper, 0.55);
  const light = p.dark ? p.ink : paper, darkT = p.dark ? p.ground : p.ink;
  const on = (bg) => onColour(bg, contrast(darkT, bg) >= contrast(light, bg) ? [darkT, light, "#000000", "#FFFFFF"] : [light, darkT, "#FFFFFF", "#000000"]);
  const crossOk = (x) => contrast(p.ink, x) >= 4.6;
  const cross = own && base.cross && crossOk(base.cross) ? base.cross : [c, d, b, a].find(crossOk) ?? liftTone(a, p.ink, 4.6).hex;
  const blocks = { a, b, c, d, x: up(cross), p: up(paper), i: up(p.ink) };
  const text = Object.fromEntries(Object.entries(blocks).map(([k, v]) => [k, k === "x" ? up(p.ink) : on(v)]));
  const shade = Object.fromEntries(Object.entries(blocks).map(([k, v]) => [k, mix(v, p.dark ? "#000000" : p.ink, p.dark ? 0.45 : 0.32)]));
  return {
    paper: up(paper),
    blocks,
    text,
    shade,
    // small accent-coloured text on paper panels and on the ground
    labelOnPaper: liftTone(a, paper, 4.5).hex,
  };
}
