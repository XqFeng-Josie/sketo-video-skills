// Lays out the 24 doors of the advent calendar on a 12 × 6 unit grid.
// Slide doors are big (3×2 units, close to 16:9; 2×2 when there are more than 8), the other
// doors fill every remaining unit with no gaps and no overlaps. Same seed, same calendar.
import { mulberry } from "./engrave.mjs";

export const GRID = { cols: 12, rows: 6, w: 126, g: 14, x0: 127, y0: 214 };
GRID.h = (((3 * GRID.w + 2 * GRID.g) * 9) / 16 - GRID.g) / 2;

export const rectPx = ({ c, r, w, h }) => ({
  x: GRID.x0 + c * (GRID.w + GRID.g),
  y: GRID.y0 + r * (GRID.h + GRID.g),
  w: w * GRID.w + (w - 1) * GRID.g,
  h: h * GRID.h + (h - 1) * GRID.g,
});

// Door numbers for the slides: the ones given, the rest spread out, the last slide on 24.
export function doorNumbers(slides) {
  const k = slides.length, given = slides.map((s) => s.door ?? null), used = new Set(given.filter(Boolean));
  const out = [...given];
  if (out[k - 1] == null && !used.has(24)) { out[k - 1] = 24; used.add(24); }
  for (let i = 0; i < k; i++) {
    if (out[i] != null) continue;
    let target = k === 1 ? 24 : Math.round(1 + (i * 23) / (k - 1));
    for (let d = 0; d < 24; d++) {
      for (const cand of [target + d, target - d]) {
        if (cand >= 1 && cand <= 24 && !used.has(cand)) { out[i] = cand; used.add(cand); d = 99; break; }
      }
    }
  }
  return out;
}

function tryLayout(k, rnd) {
  const { cols, rows } = GRID;
  const big = k <= 8 ? { w: 3, h: 2 } : { w: 2, h: 2 };
  const occ = Array.from({ length: rows }, () => Array(cols).fill(-1));
  const doors = [];
  // 1. place the slide doors, spreading them out
  for (let i = 0; i < k; i++) {
    const cands = [];
    for (let r = 0; r + big.h <= rows; r++)
      for (let c = 0; c + big.w <= cols; c++) {
        let free = true;
        for (let y = r; y < r + big.h && free; y++) for (let x = c; x < c + big.w; x++) if (occ[y][x] !== -1) { free = false; break; }
        if (!free) continue;
        const cx = c + big.w / 2, cy = r + big.h / 2;
        const dmin = doors.length ? Math.min(...doors.map((d) => Math.hypot(d.c + d.w / 2 - cx, (d.r + d.h / 2 - cy) * 1.4))) : 6;
        cands.push({ c, r, score: Math.min(dmin, 5) + rnd() * 1.6 });
      }
    if (!cands.length) return null;
    cands.sort((a, b) => b.score - a.score);
    const pick = cands[Math.floor(rnd() * Math.min(3, cands.length))];
    const d = { c: pick.c, r: pick.r, w: big.w, h: big.h, slide: i };
    for (let y = d.r; y < d.r + d.h; y++) for (let x = d.c; x < d.c + d.w; x++) occ[y][x] = doors.length;
    doors.push(d);
  }
  // 2. the rest: start from 1×1 doors and merge neighbours until exactly 24 doors remain
  let small = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (occ[r][c] === -1) small.push({ c, r, w: 1, h: 1, slide: -1 });
  const target = 24 - k;
  if (small.length < target) return null;
  const okSize = (w, h) => w <= 3 && h <= 2 && w * h <= 4 && !(w === big.w && h === big.h);
  while (small.length > target) {
    const order = small.map((s, i) => [s.w * s.h + rnd() * 0.9, i]).sort((a, b) => a[0] - b[0]);
    let merged = false;
    for (const [, i] of order) {
      const a = small[i];
      const opts = [];
      small.forEach((b, j) => {
        if (j === i) return;
        if (a.r === b.r && a.h === b.h && (a.c + a.w === b.c || b.c + b.w === a.c)) opts.push(j);
        if (a.c === b.c && a.w === b.w && (a.r + a.h === b.r || b.r + b.h === a.r)) opts.push(j);
      });
      const good = opts.filter((j) => { const b = small[j]; const w = Math.max(a.c + a.w, b.c + b.w) - Math.min(a.c, b.c), h = Math.max(a.r + a.h, b.r + b.h) - Math.min(a.r, b.r); return okSize(w, h); });
      if (!good.length) continue;
      const j = good[Math.floor(rnd() * good.length)], b = small[j];
      const m = { c: Math.min(a.c, b.c), r: Math.min(a.r, b.r), w: 0, h: 0, slide: -1 };
      m.w = Math.max(a.c + a.w, b.c + b.w) - m.c;
      m.h = Math.max(a.r + a.h, b.r + b.h) - m.r;
      small = small.filter((_, n) => n !== i && n !== j);
      small.push(m);
      merged = true;
      break;
    }
    if (!merged) return null;
  }
  return [...doors, ...small];
}

const TONES = ["cream", "evergreen", "brick"];

export function layoutCalendar(slides, seed = 2026) {
  const k = slides.length;
  let doors = null;
  for (let attempt = 0; attempt < 400 && !doors; attempt++) doors = tryLayout(k, mulberry(seed * 977 + attempt * 131 + k));
  if (!doors) throw new Error(`could not lay out a calendar for ${k} slides`);
  // numbers
  const slideNums = doorNumbers(slides);
  const rest = Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => !slideNums.includes(n));
  const r = mulberry(seed + 7);
  for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
  let ri = 0;
  doors.forEach((d) => { d.num = d.slide >= 0 ? slideNums[d.slide] : rest[ri++]; });
  // tones: no two touching doors share a colour where that can be avoided; cream is the most common
  const touch = (a, b) => {
    const h = a.c <= b.c + b.w && b.c <= a.c + a.w && (a.r + a.h === b.r || b.r + b.h === a.r);
    const v = a.r <= b.r + b.h - 1 && b.r <= a.r + a.h - 1 && (a.c + a.w === b.c || b.c + b.w === a.c);
    return h || v;
  };
  const order = doors.map((d, i) => i).sort((a, b) => doors[a].r - doors[b].r || doors[a].c - doors[b].c);
  const tr = mulberry(seed + 13);
  for (const i of order) {
    const near = new Set(doors.filter((o, j) => j !== i && o.tone && touch(doors[i], o)).map((o) => o.tone));
    const prefs = tr() < 0.45 ? ["cream", "evergreen", "brick"] : tr() < 0.6 ? ["evergreen", "cream", "brick"] : ["brick", "cream", "evergreen"];
    doors[i].tone = prefs.find((t) => !near.has(t)) ?? prefs[0];
  }
  // a printed sprig on about a third of the small doors
  doors.forEach((d, i) => { d.sprig = d.slide < 0 && mulberry(seed + 31 + i)() < 0.34; });
  return doors.map((d) => ({ ...d, px: rectPx(d) }));
}

export { TONES };
