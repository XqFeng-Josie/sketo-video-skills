// Every tone gallery-essay-deck draws with, derived from the theme's palette so that a brand or an
// accent override goes through the same steps: the field, the ink, the quiet text, the accent for typed
// labels (4.6:1) and for display numerals (3.2:1), the hairlines, the frame and the chart marks.
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";

const up = (h) => String(h ?? "").toUpperCase();
const cache = new WeakMap();

export function tones(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const ground = up(p.ground);
  const dark = contrast("#FFFFFF", ground) > contrast("#111111", ground);
  // the ink: 7:1 where the field allows it (a mid field like vermilion takes the best it can)
  const ink = up(liftTone(p.ink, ground, 7).hex);
  // quiet text (bodies, captions): the palette's muted tone, held at 4.6:1
  const text = up(liftTone(p.muted ?? mixRgb(ink, ground, 0.14), ground, 4.6).hex);
  // the accent as typed labels and small numerals (4.6:1) and as display numerals and marks (3.2:1)
  const acc = up(liftTone(p.accent, ground, 4.6).hex);
  const accDisplay = up(liftTone(p.accent, ground, 3.2).hex);
  // hairlines: the ink mixed into the field, visible but quiet; the wall label's frame a little stronger
  let rule = up(mixRgb(ink, ground, 0.64));
  for (let i = 0; i < 12 && contrast(rule, ground) < 1.9; i++) rule = up(mixRgb(ink, rule, 0.8));
  let frame = up(mixRgb(ink, ground, 0.5));
  for (let i = 0; i < 12 && contrast(frame, ground) < 2.6; i++) frame = up(mixRgb(ink, frame, 0.8));
  // chart marks: bars in a quiet ink, the highlighted bar and the line in the accent, each 3:1 or more
  const mark = up(liftTone(mixRgb(ink, ground, 0.42), ground, 3.1).hex);
  const markHi = up(liftTone(p.accent, ground, 3.2).hex);
  const t = { dark, ground, ink, text, acc, accDisplay, rule, frame, mark, markHi };
  cache.set(theme, t);
  return t;
}
