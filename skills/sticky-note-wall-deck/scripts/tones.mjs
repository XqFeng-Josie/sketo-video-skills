// Tones derived from a palette for sticky-note-wall-deck: the four note stocks, the marker inks, the
// wall texture, and every text colour lifted until it reads on what it sits on. Shared by the CSS
// (style.mjs) and the layouts.
import { contrast, liftTone } from "./sketo-lint/color.mjs";
import { mix } from "./ornaments.mjs";
import { PALETTES, NOTE_COLOURS } from "./palettes.mjs";

const BASE = PALETTES.whiteboard;
/** A mark colour lifted along its own hue until it reaches `min` against every background in `bgs`. */
export function mark(c, bgs, min = 3) {
  let out = c;
  for (let k = 0; k < 4; k++) {
    const worst = bgs.reduce((a, b) => (contrast(out, b) < contrast(out, a) ? b : a));
    if (contrast(out, worst) >= min) break;
    out = liftTone(out, worst, min + 0.05).hex;
  }
  return out;
}
const cache = new WeakMap();

export function derive(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const dark = !!p.dark;
  const notes = NOTE_COLOURS.map((k) => p[k] ?? BASE[k]);
  const paper = p.paper && contrast(p.paper, p.ground) > 1.04 && !dark ? p.paper : "#F7F5EF"; // the big easel sheet
  const stocks = [...notes, paper];
  const worst = (c) => stocks.reduce((a, s) => (contrast(c, s) < contrast(c, a) ? s : a));
  // the marker ink written on notes: dark on every stock (notes stay light on every wall)
  const base = p.noteInk ?? (dark ? BASE.noteInk : p.ink);
  const noteInk = contrast(base, worst(base)) >= 8 ? base : liftTone(base, worst(base), 8).hex;
  const noteMuted = liftTone(mix(noteInk, notes[0], 0.28), worst(mix(noteInk, notes[0], 0.28)), 5).hex;
  // accent words on a note: the accent along its own hue until it reads on every stock
  const noteAccent = liftTone(p.accent, worst(p.accent), 4.8).hex;
  const note2 = liftTone(p.accent2 ?? p.accent, worst(p.accent2 ?? p.accent), 4.8).hex;
  // the wall: a felt board under any dark ground, a painted wall under a light one it does not know
  const marker2 = p.accent2 ?? mix(p.ink, p.accent, 0.4);
  const wall = dark ? "felt" : p.wall && ["board", "cork", "wall"].includes(p.wall) ? p.wall : "wall";
  const d = {
    dark, notes, paper, wall, noteInk, noteMuted, noteAccent, note2,
    // marker marks that carry meaning (votes, underlines, bullet dots) are lifted along their own hue to
    // at least 3:1, so an accent or brand override can never make them vanish: red and blue on the
    // wall against the ground, noteRed and noteBlue against the worst note stock
    red: mark(p.accent, [p.ground]), blue: mark(marker2, [p.ground]),
    noteRed: mark(p.accent, stocks), noteBlue: mark(marker2, stocks),
    line: dark ? mix(p.ink, p.ground, 0.1) : p.ink,
    shadow: dark ? "#000000" : "#2A2016", shadowAlpha: dark ? 2.4 : 1,
    // text on the wall: lifted with headroom for the texture specks
    ink: liftTone(p.ink, p.ground, 7.5).hex,
    muted: liftTone(p.muted, p.ground, 5.4).hex,
    accentText: liftTone(p.accent, p.ground, 5).hex,
    accent2Text: liftTone(p.accent2 ?? p.accent, p.ground, 5).hex,
    // dot stickers: the two markers and a mustard (or the yellow note on a dark wall)
    dots: [mark(p.accent, [p.ground]), mark(marker2, [p.ground]), mark(dark ? notes[0] : "#C49A2C", [p.ground])],
    noteDots: [mark(p.accent, stocks), mark(marker2, stocks)],
  };
  cache.set(theme, d);
  return d;
}

/** The colour of the i-th note in a run, starting from an offset so slides don't all open on yellow. */
export const noteColour = (d, i, start = 0) => d.notes[(start + i) % 4];
