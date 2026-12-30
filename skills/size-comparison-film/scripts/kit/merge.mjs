// One outline from several that overlap: the strokes of a brush mark, letters that touch. Without this every seam
// between two of them would show as a scratch once they are cut out of board.

const around = (p, rings) => { let n = 0; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[1] <= p[1]) !== (b[1] <= p[1])) { const x = a[0] + ((p[1] - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); if (x > p[0]) n += b[1] > a[1] ? 1 : -1; } } return n; };

/** Whether any two of the rings cross each other. */
export function crossing(rings) {
  const box = rings.map((r) => [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))]), side = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
  for (let i = 0; i < rings.length; i++) for (let j = i + 1; j < rings.length; j++) { const p = box[i], q = box[j]; if (p[0] > q[2] || q[0] > p[2] || p[1] > q[3] || q[1] > p[3]) continue; for (let u = 0; u < rings[i].length; u++) for (let v = 0; v < rings[j].length; v++) { const a = rings[i][u], b = rings[i][(u + 1) % rings[i].length], c = rings[j][v], d = rings[j][(v + 1) % rings[j].length]; if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true; } }
  return false;
}

/** The edge of everything the rings cover, as an SVG fills it ("nonzero"): outer rings run one way, holes the other. */
export function merge(rings) {
  const all = rings.flat(), size = Math.max(...[0, 1].map((k) => Math.max(...all.map((p) => p[k])) - Math.min(...all.map((p) => p[k])))), grid = size * 1e-7, key = (p) => `${Math.round(p[0] / grid)},${Math.round(p[1] / grid)}`, edges = [];
  for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (key(a) !== key(b)) edges.push({ a, b, cuts: [0, 1], box: [Math.min(a[0], b[0]) - grid, Math.min(a[1], b[1]) - grid, Math.max(a[0], b[0]) + grid, Math.max(a[1], b[1]) + grid] }); });
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const e = edges[i], f = edges[j]; if (e.box[0] > f.box[2] || f.box[0] > e.box[2] || e.box[1] > f.box[3] || f.box[1] > e.box[3]) continue; const u = [e.b[0] - e.a[0], e.b[1] - e.a[1]], v = [f.b[0] - f.a[0], f.b[1] - f.a[1]], w = [f.a[0] - e.a[0], f.a[1] - e.a[1]], d = u[0] * v[1] - u[1] * v[0], uu = u[0] ** 2 + u[1] ** 2, vv = v[0] ** 2 + v[1] ** 2;
    if (Math.abs(d) > 1e-12 * Math.sqrt(uu * vv)) { const s = (w[0] * v[1] - w[1] * v[0]) / d, t = (w[0] * u[1] - w[1] * u[0]) / d; if (s >= -1e-9 && s <= 1 + 1e-9 && t >= -1e-9 && t <= 1 + 1e-9) { e.cuts.push(s); f.cuts.push(t); } }
    else if (Math.abs(w[0] * u[1] - w[1] * u[0]) < grid * Math.sqrt(uu)) { for (const p of [f.a, f.b]) e.cuts.push(((p[0] - e.a[0]) * u[0] + (p[1] - e.a[1]) * u[1]) / uu); for (const p of [e.a, e.b]) f.cuts.push(((p[0] - f.a[0]) * v[0] + (p[1] - f.a[1]) * v[1]) / vv); } // they lie on each other
  }
  // keep the pieces that have something on one side only, with it on their left
  const from = new Map(), seen = new Set(); for (const e of edges) { const at = (t) => [e.a[0] + (e.b[0] - e.a[0]) * t, e.a[1] + (e.b[1] - e.a[1]) * t], ts = [...new Set(e.cuts.filter((t) => t >= 0 && t <= 1))].sort((x, y) => x - y); for (let k = 1; k < ts.length; k++) {
    const p = at(ts[k - 1]), q = at(ts[k]), l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (key(p) === key(q)) continue; const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], n = [(-(q[1] - p[1]) / l) * grid * 4, ((q[0] - p[0]) / l) * grid * 4], left = around([mid[0] + n[0], mid[1] + n[1]], rings) !== 0, right = around([mid[0] - n[0], mid[1] - n[1]], rings) !== 0; if (left === right) continue;
    const [a, b] = left ? [p, q] : [q, p], id = `${key(a)}>${key(b)}`; if (seen.has(id)) continue; seen.add(id); from.set(key(a), [...(from.get(key(a)) ?? []), { a, b }]); } }
  const out = []; for (const list of from.values()) while (list.length) { // walk along them, always taking the sharpest turn to the right
    const first = list.pop(), ring = [first.a]; let e = first; for (let guard = 0; guard < 1e5; guard++) { if (key(e.b) === key(first.a)) break; const next = from.get(key(e.b)); if (!next?.length) { ring.length = 0; break; } const way = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]), turn = (q) => { let t = Math.atan2(q.b[1] - q.a[1], q.b[0] - q.a[0]) - way; while (t <= -Math.PI + 1e-12) t += 2 * Math.PI; while (t > Math.PI) t -= 2 * Math.PI; return t; }; next.sort((x, y) => turn(y) - turn(x)); e = next.pop(); ring.push(e.a); } if (ring.length > 2) out.push(ring); }
  return out;
}
