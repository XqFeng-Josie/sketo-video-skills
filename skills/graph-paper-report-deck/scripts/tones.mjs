// The tones graph-paper-report-deck draws with, derived from the theme so an accent override or a brand
// carries through everywhere:
//   paper  the ground;
//   block  the accent, lifted to 3:1 on the paper: solid blocks, filled cells, bars, the scanline column;
//   tint   a pale tint of the block on the paper (the only second tone);
//   text   the ink, lifted to 4.5:1 on both the paper and the tint;
//   soft   the muted tone, lifted to 4.5:1 on both;
//   onBlock the type on a solid block: the paper when it reads (4.5:1), else whichever of white or the
//          darkest ink reads, lifted if neither does;
//   grid   the graph-paper lines: the ink at low opacity (drawn art, never under-text colour).
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";

const up = (h) => String(h ?? "").toUpperCase();
const cache = new WeakMap();

/** The first candidate that reaches `min` on `bg`; else the best one, lifted until it does. */
export function readOn(bg, cands, min) {
  for (const c of cands) if (contrast(c, bg) >= min) return up(c);
  const best = cands.reduce((x, y) => (contrast(y, bg) > contrast(x, bg) ? y : x));
  return up(liftTone(best, bg, min).hex);
}

/** `fg` lifted until it reaches `min` on every one of `bgs`. */
function liftAll(fg, bgs, min) {
  let c = up(fg);
  for (let i = 0; i < 4; i++) {
    const worst = bgs.reduce((a, b) => (contrast(c, b) < contrast(c, a) ? b : a));
    if (contrast(c, worst) >= min) break;
    c = up(liftTone(c, worst, min).hex);
  }
  return c;
}

export const TINT = 0.13;

export function tones(theme) {
  if (cache.has(theme)) return cache.get(theme);
  const p = theme.palette;
  const paper = up(p.ground);
  const block = up(liftTone(p.accent, paper, 3).hex);
  const tint = up(mixRgb(block, paper, 1 - TINT));
  const text = liftAll(p.ink, [paper, tint], 4.5);
  const soft = liftAll(p.muted ?? p.ink, [paper, tint], 4.5);
  const onBlock = readOn(block, [paper, "#FFFFFF", "#111111"], 4.5);
  const dark = contrast("#FFFFFF", paper) > contrast("#111111", paper);
  const t = { paper, block, tint, text, soft, onBlock, dark, grid: text };
  cache.set(theme, t);
  return t;
}

/** CSS variables for the tones: --gp-paper, --gp-block, … */
export const toneVars = (t) => `--gp-paper:${t.paper};--gp-block:${t.block};--gp-tint:${t.tint};--gp-text:${t.text};--gp-soft:${t.soft};--gp-on:${t.onBlock};`;
