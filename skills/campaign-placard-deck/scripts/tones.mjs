// The inks campaign-placard-deck prints with, derived from the theme so an accent override or a brand
// carries through everywhere, and checked so every one reads:
//   paper    the ground (cream stock);           text, soft   type on paper (4.5:1);
//   field    the placard colour (the accent, raw: a fill that carries no data);
//   onField  small type and rules on the field (4.5:1);
//   type     display type on the field (3:1 at 48 px and up; the palette's accent2 when it reads);
//   off      the one hard, flat offset under hero type on the field: it must stay 3:1 from the type it
//            sits under (it is in the contrast check's background) and differ from the field, else null
//            (the style prints flat);
//   brush    the hand-lettered aside on the field (3:1);
//   head     display type on paper (3:1): the palette's head, else the field when it reads, else the ink;
//   paperOff the offset under hero type on paper, by the same rules as off;
//   em, fieldEm   a `*phrase*` in display type on paper and on the field: another ink that reads on the
//            ground (emOff, fieldEmOff: and on the offset too), else null (then the phrase is underlined);
//   mark     bars and lines on paper (3:1, D10);  track  the pale rail behind a bar; markOnTrack the
//            highlighted bar, 3:1 on that rail;  frame  the inset frame on the field (paper, or the
//            type on the field when the paper would not show).
import { contrast, de2000, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { PALETTES } from "./palettes.mjs";

const up = (h) => String(h ?? "").toUpperCase();
const cache = new WeakMap();
export const DISPLAY_MIN = 3.2; // display type: 3:1 with a margin
export const VISIBLE = 9; // an offset must differ from its ground by this much (CIEDE2000) to be seen

/** The first candidate that reaches `min` on `bg`; else the best one, lifted until it does. */
export function readOn(bg, cands, min) {
  const cs = cands.filter(Boolean);
  for (const c of cs) if (contrast(c, bg) >= min) return up(c);
  const best = cs.reduce((x, y) => (contrast(y, bg) > contrast(x, bg) ? y : x));
  return up(liftTone(best, bg, min).hex);
}

/** `fg` lifted until it reaches `min` on every one of `bgs`. */
export function liftAll(fg, bgs, min) {
  let c = up(fg);
  for (let i = 0; i < 4; i++) {
    const worst = bgs.reduce((a, b) => (contrast(c, b) < contrast(c, a) ? b : a));
    if (contrast(c, worst) >= min) break;
    c = up(liftTone(c, worst, min).hex);
  }
  return c;
}

/** An offset ink for `type` printed on `ground`: the first candidate 3.2:1 from the type and visible on the ground. */
export function offsetFor(type, ground, cands) {
  for (const c of cands.filter(Boolean)) if (contrast(type, c) >= DISPLAY_MIN && de2000(c, ground) >= VISIBLE) return up(c);
  return null;
}

/** An emphasis ink: reads on the ground (and on the offset when there is one) and is not the headline ink. */
function emFor(ground, off, head, cands) {
  for (const c of cands.filter(Boolean)) {
    if (up(c) === up(head) || contrast(c, head) < 1.3) continue;
    if (contrast(c, ground) >= DISPLAY_MIN && (!off || contrast(c, off) >= DISPLAY_MIN)) return up(c);
  }
  return null;
}

export function tones(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const q = theme.palette;
  // the palette's own extra inks belong to its own field, paper and ink: under an accent override or a
  // brand they are derived again
  const base = PALETTES[q.name];
  const own = base && ["ground", "ink", "accent"].every((k) => up(base[k]) === up(q[k]));
  const p = own ? q : { ...q, off: undefined, brush: undefined, head: undefined, paperOff: undefined };
  const paper = up(p.ground);
  const text = liftAll(p.ink, [paper], 4.5);
  const soft = liftAll(p.muted ?? p.ink, [paper], 4.5);
  const field = up(p.accent);
  const onField = readOn(field, [paper, text, "#FFFFFF", "#141414"], 4.5);
  const type = readOn(field, [p.accent2, paper, text, "#FFFFFF", "#141414"], DISPLAY_MIN);
  const darkType = contrast(type, "#000000") < contrast(type, "#FFFFFF");
  const off = offsetFor(type, field, [p.off, mixRgb(field, "#000000", 0.45), mixRgb(field, "#000000", 0.6), darkType ? mixRgb(field, "#FFFFFF", 0.45) : null]);
  const brush = readOn(field, [p.brush, paper, type], DISPLAY_MIN);
  const head = readOn(paper, [p.head, field, text], DISPLAY_MIN);
  const paperOff = offsetFor(head, paper, [p.paperOff, p.off && mixRgb(p.off, paper, 0.45), mixRgb(field, paper, 0.55), mixRgb(field, paper, 0.7), p.off && mixRgb(p.off, paper, 0.7), mixRgb(field, paper, 0.35)]);
  const emC = [text, liftTone(field, paper, DISPLAY_MIN).hex, p.off && liftTone(p.off, paper, DISPLAY_MIN).hex, p.brush];
  const em = emFor(paper, null, head, emC), emOff = emFor(paper, paperOff, head, emC);
  const fieldEm = emFor(field, null, type, [paper, onField, p.brush, brush]), fieldEmOff = emFor(field, off, type, [paper, onField, p.brush, brush]);
  const mark = up(liftTone(field, paper, 3).hex);
  const track = up(mixRgb(text, paper, 0.86));
  const markOnField = readOn(field, [type, onField], 3);
  const markOnTrack = up(liftTone(liftTone(field, paper, 3).hex, mixRgb(text, paper, 0.86), 3).hex);
  const frame = de2000(paper, field) >= 20 ? paper : onField;
  const t = { paper, text, soft, field, onField, type, off, brush, head, paperOff, em, emOff, fieldEm, fieldEmOff, mark, track, markOnField, markOnTrack, frame };
  cache.set(theme, t);
  return t;
}

/** CSS variables for the tones: --cp-paper, --cp-field, … (a missing offset or emphasis ink is "none"). */
export const toneVars = (t) => Object.entries(t).map(([k, v]) => `--cp-${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}:${v ?? "transparent"};`).join("");
