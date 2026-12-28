// A picture is a list of parts, and a part is one shape in one kind of stitch. Motifs are made of them, and so is
// anything drawn in piece.json. Parts are drawn in a box 100 wide with its middle at 0,0 and y going down, like an SVG.
import { across, back, blanket, chain, coil, couch, cross, fill, knot, knots, loops, rose, running, seed, split, stem, THREAD } from "./stitches.mjs";
import { box, clamp, depth, dist, ellipse, insideOf, parsePath, raster, through } from "./geo.mjs";

export const STITCHES = {
  satin: "threads laid side by side from edge to edge", shade: "long and short stitches in several shades, like painting", fill: "satin in staggered rows, for large areas", leaf: "satin on both sides of a vein",
  stem: "a line like a cord", split: "a fine even line", back: "a line of straight stitches", chain: "a line of loops", running: "a dashed line", blanket: "stitches across an edge",
  knots: "French knots, over an area or at dots", seed: "small scattered pairs", cross: "cross stitch", couch: "gold cord held down by small stitches", coil: "a spiral of gold cord", straight: "single stitches", loops: "single loops, like daisy petals", rose: "a woven rose",
};
export const FIELDS = new Set(["stitch", "thread", "d", "poly", "line", "circle", "ellipse", "dots", "lines", "dir", "vein", "slant", "puff", "brim", "size", "space", "rows", "taper", "closed", "outline", "lift", "max", "before", "after", "from", "tag", "tie", "step", "turns", "rise", "wide", "shadeFrom", "guide", "skip"]);

const dome = (polys, amount) => { // padding: highest in the middle, nothing at the edge
  const m = raster(polys, 22), d = depth(m); let top = 0; for (const v of d) if (v > top) top = v; const cap = Math.min(top, 14);
  return (x, y) => { const i = Math.round((x - m.x0) * m.per - 0.5), j = Math.round((y - m.y0) * m.per - 0.5); if (i < 0 || j < 0 || i >= m.w || j >= m.h) return 0; const k = clamp(d[j * m.w + i] / cap); return amount * Math.sqrt(k * (2 - k)); };
};
const list = (v) => (v === undefined ? [] : Array.isArray(v) && Array.isArray(v[0]) ? v : [v]);

/** The outlines of a part on the cloth: closed shapes and open lines. */
export function shapesOf(part, place) {
  const polys = [], lines = [], add = (p, closed) => (closed ? polys : lines).push(p.map(place));
  for (const d of Array.isArray(part.d) ? part.d : part.d ? [part.d] : []) for (const s of parsePath(d)) add(s.pts, s.closed);
  for (const p of part.poly ? (Array.isArray(part.poly[0][0]) ? part.poly : [part.poly]) : []) add(p, true);
  for (const p of part.line ? (Array.isArray(part.line[0][0]) ? part.line : [part.line]) : []) add(p.length > 2 ? through(p, part.closed) : p, part.closed);
  for (const c of list(part.circle)) add(ellipse(c[0], c[1], c[2]), true); for (const c of list(part.ellipse)) add(ellipse(c[0], c[1], c[2], c[3], ((c[4] ?? 0) * Math.PI) / 180), true);
  return { polys, lines, dots: (part.dots ?? []).map(place), pairs: (part.lines ?? []).map((l) => l.map(place)) };
}

/** Sews one part. Sizes inside a part grow with the motif but stay within what a needle can do. */
export function sew(cloth, part, place) {
  const k = place.scale, thread = part.thread ?? "ink", { polys, lines, dots, pairs } = shapesOf(part, place), edges = [...lines.map((l) => [l, false]), ...polys.map((p) => [p, true])], w = cloth.weight, on = (fn, o) => edges.forEach(([l, closed]) => fn(cloth, l, { thread: Array.isArray(thread) && !["stem", "chain", "blanket"].includes(part.stitch) ? thread[0] : thread, closed, ...o })); // a line is sewn with one thread
  const puff = part.puff && polys.length ? dome(polys, clamp(part.puff * k, 0, 0.34)) : 0, r = part.size && !["knots", "rose", "coil", "loops"].includes(part.stitch) ? clamp(part.size * k, 0.008, 0.05) : undefined, first = cloth.sewn.length, skip = part.skip ? (Array.isArray(part.skip[0][0]) ? part.skip : [part.skip]).map((p) => p.map(place)) : undefined;
  const flow = () => { const d = part.dir ?? 0; if (typeof d === "number") return { angle: place.angle(d) }; if (typeof d === "string") return { guide: place.path(d) }; if (d.fan) return { fan: place(d.fan) }; return { guide: (d.length > 2 ? through(d) : d).map(place) }; };
  const shade = () => { if (part.shadeFrom) { const [a, b] = part.shadeFrom.map(place), l = dist(a, b) ** 2; return (x, y) => ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / l; } if (part.dir?.fan) { const c = place(part.dir.fan), far = Math.max(...polys.flat().map((p) => dist(p, c))); return (x, y) => dist([x, y], c) / far; } return undefined; };
  switch (part.stitch) {
    case "satin": if (part.vein || part.guide) across(cloth, polys, place.path(part.guide ?? part.vein), { thread, slant: part.slant ?? 0, lift: part.lift ?? 0.05, puff, before: (part.before ?? 0) * k, after: (part.after ?? 0) * k, ...(r ? { r } : {}) }); else fill(cloth, polys, { thread, flow: flow(), max: part.max ?? 1.3, lift: part.lift ?? 0.05, puff, shade: shade(), ...(r ? { r } : {}) }); break;
    case "shade": fill(cloth, polys, { thread, flow: flow(), painted: true, shade: shade(), puff, lift: part.lift ?? 0.045, ...(r ? { r } : {}) }); break;
    case "fill": fill(cloth, polys, { thread, flow: flow(), max: part.max ?? 0.5, lift: part.lift ?? 0.03, puff, shade: shade(), kind: "fill", skip }); break;
    case "leaf": { const v = place.path(part.vein); across(cloth, polys, v, { thread, slant: part.slant ?? 46, split: true, lift: part.lift ?? 0.045, before: 8 * k + 0.3, after: 0.02, puff }); break; }
    case "stem": on(stem, { rows: part.rows ?? 1, taper: part.taper ?? 0, ...(r ? { r } : {}), ...(part.step ? { step: part.step * k } : {}), ...(part.lift ? { lift: part.lift, over: true } : {}) }); break; // lifted, it lies on satin like a cord and doesn't dip between the threads
    case "split": on(split, r ? { r } : {}); break;
    case "back": on(back, { ...(r ? { r } : {}), ...(part.step ? { step: part.step * k } : {}), ...(part.lift ? { lift: part.lift } : {}) }); break;
    case "chain": on(chain, { step: clamp((part.step ?? 2.8) * k, 0.085, 0.2), ...(r ? { r } : {}) }); break;
    case "running": on(running, { r: Math.max(r ?? 0, cloth.r * 1.2), step: clamp((part.step ?? 3) * k, 0.11, 0.22) }); break;
    case "blanket": on(blanket, { wide: (part.wide ?? 4) * k, ...(r ? { r } : {}) }); break;
    case "couch": on(couch, { tie: part.tie, ...(r ? { r } : {}) }); break;
    case "coil": for (const p of polys) { const b = box([p]); coil(cloth, [b.cx, b.cy], b.w / 2, { thread, tie: part.tie }); } break;
    case "cross": cross(cloth, polys, { thread, cell: clamp((part.space ?? 2.4) * k, 0.085, 0.15) }); break;
    case "seed": seed(cloth, polys, { thread, space: clamp((part.space ?? 4) * k, 0.12, 0.3) }); break;
    case "knots": { const size = clamp((part.size ?? 1.1) * k, 0.026, 0.06) * Math.sqrt(w); if (polys.length) knots(cloth, polys, { thread, size, ...(part.space ? { space: size * part.space } : {}), puff, sweep: part.from ?? 20, skip, brim: part.brim }); for (const p of [...dots, ...lines.flat()]) knot(cloth, p, { thread: Array.isArray(thread) ? cloth.chance.pick(thread) : thread, size, rise: (part.rise ?? 0) * k, ...(part.turns ? { turns: part.turns } : {}) }); break; }
    case "straight": for (const [i, l] of [...pairs, ...lines].entries()) cloth.stitch(Array.isArray(thread) ? thread[i % thread.length] : thread, l, { ...(r ? { r } : {}), lift: part.lift ?? 0.025, kind: "straight" }); break;
    case "loops": loops(cloth, pairs, { thread, wide: part.wide ?? 0.24, ...(part.size ? { r: clamp(part.size * k, 0.01, 0.03) } : {}) }); break;
    case "rose": for (const [x, y, q] of list(part.circle)) rose(cloth, place([x, y]), q * k, { thread }); break;
    default: throw new Error(`"${part.stitch}" is not a stitch. There are: ${Object.keys(STITCHES).join(", ")}`);
  }
  if (part.outline) { cloth.settle(); for (const p of polys) split(cloth, p, { thread: part.outline, closed: true, r: THREAD * w * 0.95 }); }
  cloth.settle(); return cloth.sewn.slice(first);
}
export { insideOf };
