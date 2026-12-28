// A ski area has more runs than a thread can show. This keeps the ones that read as single lines.
import { even, soften } from "./stage.mjs";

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), long = (l) => { let s = 0; for (let i = 1; i < l.length; i++) s += far(l[i], l[i - 1]); return s; };

/**
 * runs: [{ level, line: [[x, y], …] }] in the scene's units. Where two lie closer than `gap`, the longer one stays and the
 * other keeps only the part that goes its own way, joined to its neighbour. What is left shorter than `least` is dropped, the
 * shortest first until `most` are left.
 */
export function thin(runs, { gap = 0.05, least = 0.45, most = 15 } = {}) {
  const step = gap / 3, ranked = joined(runs).map((r) => ({ ...r, line: even(soften(r.line, 2), step) })).sort((a, b) => long(b.line) - long(a.line)), levels = [...new Set(ranked.map((r) => r.level))]; let all = ranked; const go = (g) => {
    const kept = [], cell = new Map(), key = (p, i = 0, j = 0) => `${Math.floor(p[0] / g) + i},${Math.floor(p[1] / g) + j}`, near = (p, r) => { let best = null, d = r; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const q of cell.get(key(p, i, j)) ?? []) { const e = far(p, q); if (e < d) { d = e; best = q; } } return best; };
    for (const r of all) {
      const own = r.line.map((p) => !near(p, g)), parts = []; let a = -1; for (let i = 0; i <= own.length; i++) { if (own[i] && a < 0) a = i; else if (!own[i] && a >= 0) { parts.push([a, i - 1]); a = -1; } }
      for (const [i, j] of parts) { let l = r.line.slice(i, j + 1); if (long(l) < least) continue; const before = i && near(l[0], g * 1.6), after = j < own.length - 1 && near(l.at(-1), g * 1.6); l = [...(before ? [before] : []), ...l, ...(after ? [after] : [])]; kept.push({ ...r, line: l }); for (const p of l) { const k = key(p); if (!cell.has(k)) cell.set(k, []); cell.get(k).push(p); } }
    } return kept; };
  let g = gap, out = go(g); for (const l of levels) if (!out.some((r) => r.level === l)) { const lost = ranked.find((r) => r.level === l); all = [lost, ...all.filter((r) => r !== lost)]; out = go(g); } // a color that lost its place to its neighbours goes first
  while (out.length > most * 1.6 && g < gap * 3.2) { g *= 1.2; out = go(g); } // a crowded place needs more room between its lines
  out.sort((a, b) => long(b.line) - long(a.line)); const sure = levels.map((l) => out.find((r) => r.level === l)).filter(Boolean); return [...new Set([...sure, ...out])].slice(0, most);
}
/** Pieces of one run that follow each other become one line again. */
function joined(runs) {
  const left = runs.filter((r) => r.line.length > 1).map((r) => ({ ...r, line: r.line.slice() })), out = [], same = (a, b) => far(a, b) < 0.012;
  while (left.length) { const c = left.shift(); for (let hit = true; hit;) { hit = false; for (let i = 0; i < left.length; i++) { const q = left[i]; if (q.level !== c.level) continue; if (same(c.line.at(-1), q.line[0])) c.line.push(...q.line.slice(1)); else if (same(c.line[0], q.line.at(-1))) c.line.unshift(...q.line.slice(0, -1)); else continue; left.splice(i, 1); hit = true; break; } } out.push(c); } return out;
}
export { long };
