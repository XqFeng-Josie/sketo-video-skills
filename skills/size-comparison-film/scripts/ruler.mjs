// The wall: every board is a piece of a ruler. Its edges are round numbers, and the board's height is the distance between them.
import { FT, IN, mark, step } from "./units.mjs";

const run = (from, to, f) => { const out = []; for (let i = from; i <= to; i++) out.push(f(i)); return out.flat(); };
/** kind "tens": a board for every power of ten. "fine": 1, 2, 5, 10, 20 … "even": boards of one height, small enough for two numbers in the first picture (first: how much of the wall that shows) and few enough for the last (seen). */
export function ruler(kind, lo, hi, units, seen = hi, first = seen) {
  const ft = units === "imperial"; let edges;
  if (kind === "even") { const u = ft ? FT : 1; let s = u * step(seen / u, 8); for (const n of [9, 10, 11]) if (first / s < 2.05 || seen / s < 4) s = u * step(seen / u, n); edges = run(1, Math.ceil(Math.max(hi, seen) / s) + 1, (i) => i * s); return { kind, step: s, edges: edges.map((at) => ({ at, mark: mark(at, units) })) }; }
  const a = Math.floor(Math.log10(lo)) - 1, b = Math.ceil(Math.log10(hi)) + 1;
  if (!ft) edges = run(a, b, (e) => (kind === "tens" ? [10 ** e] : [10 ** e, 2 * 10 ** e, 5 * 10 ** e]));
  else edges = [...run(-4, 0, (e) => (kind === "tens" ? [10 ** e * IN] : [10 ** e * IN, 2 * 10 ** e * IN, 5 * 10 ** e * IN])), ...run(0, 7, (e) => (kind === "tens" ? [10 ** e * FT] : [10 ** e * FT, 2 * 10 ** e * FT, 5 * 10 ** e * FT]))];
  edges = [...new Set(edges.map((v) => +v.toPrecision(9)))].sort((x, y) => x - y).filter((v) => v > lo * 0.02 && v < hi * 40); return { kind, edges: edges.map((at) => ({ at, mark: mark(at, units) })) };
}
/** How many boards, counted with a fraction, lie below a length: the wall keeps its nearest board at one distance while the view widens. */
export function count(edges, v) { if (v <= edges[0].at) return Math.log(v / edges[0].at) / Math.log(edges[1].at / edges[0].at); for (let i = 1; i < edges.length; i++) if (v <= edges[i].at) return i - 1 + Math.log(v / edges[i - 1].at) / Math.log(edges[i].at / edges[i - 1].at); return edges.length - 1 + Math.log(v / edges.at(-1).at) / Math.log(edges.at(-1).at / edges.at(-2).at); }
