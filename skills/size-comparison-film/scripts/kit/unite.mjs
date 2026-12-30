// Letters are often drawn as strokes laid over each other. Sawn out of board they have to be one outline.
const { abs, hypot, min, max } = Math;

/** Closed lines that may cross or overlap, as one shape: what is inside any of them (by the nonzero rule fonts use). */
export function unite(rings) {
  const all = rings.filter((r) => r.length > 2); if (all.length < 2 && !crosses(all[0] ?? [])) return all;
  // a hair of difference in size keeps edges from lying exactly on each other
  const own = all.map((r, i) => { const cx = r.reduce((s, p) => s + p[0], 0) / r.length, cy = r.reduce((s, p) => s + p[1], 0) / r.length, k = 1 + (i - all.length / 2) * 4.1e-5; return r.map(([x, y]) => [cx + (x - cx) * k + i * 1.7e-6, cy + (y - cy) * k + i * 2.3e-6]); });
  const segs = own.flatMap((r, ring) => r.map((a, i) => ({ a, b: r[(i + 1) % r.length], ring, i, n: r.length, cuts: [] }))).filter((s) => hypot(s.a[0] - s.b[0], s.a[1] - s.b[1]) > 1e-9); let met = 0;
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const s = segs[i], q = segs[j]; if (s.ring === q.ring && (abs(s.i - q.i) === 1 || abs(s.i - q.i) === s.n - 1)) continue; if (max(s.a[0], s.b[0]) < min(q.a[0], q.b[0]) || max(q.a[0], q.b[0]) < min(s.a[0], s.b[0]) || max(s.a[1], s.b[1]) < min(q.a[1], q.b[1]) || max(q.a[1], q.b[1]) < min(s.a[1], s.b[1])) continue;
    const r = [s.b[0] - s.a[0], s.b[1] - s.a[1]], t = [q.b[0] - q.a[0], q.b[1] - q.a[1]], d = r[0] * t[1] - r[1] * t[0]; if (abs(d) < 1e-16) continue; const u = ((q.a[0] - s.a[0]) * t[1] - (q.a[1] - s.a[1]) * t[0]) / d, v = ((q.a[0] - s.a[0]) * r[1] - (q.a[1] - s.a[1]) * r[0]) / d; if (u <= 0 || u >= 1 || v <= 0 || v >= 1) continue;
    const p = [s.a[0] + r[0] * u, s.a[1] + r[1] * u]; s.cuts.push([u, p]); q.cuts.push([v, p]); met++;
  }
  const wind = (x, y) => { let w = 0; for (const { a, b } of segs) if (a[1] <= y !== b[1] <= y) { const at = a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]); if (at > x) w += b[1] > a[1] ? 1 : -1; } return w !== 0; };
  if (!met && !own.some((r, i) => own.some((q, j) => j !== i && (turn(r) > 0) === (turn(q) > 0) && within(r[0], q)))) return all;
  const next = new Map(), key = (p) => `${p[0].toFixed(10)},${p[1].toFixed(10)}`;
  for (const s of segs) { const line = [s.a, ...s.cuts.sort((a, b) => a[0] - b[0]).map((c) => c[1]), s.b]; for (let k = 0; k < line.length - 1; k++) { const [a, b] = [line[k], line[k + 1]], L = hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-10) continue; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, nx = (-(b[1] - a[1]) / L) * 1e-7, ny = ((b[0] - a[0]) / L) * 1e-7, left = wind(mx + nx, my + ny), right = wind(mx - nx, my - ny); if (left === right) continue; const [p, q] = left ? [a, b] : [b, a], K = key(p); if (!next.has(K)) next.set(K, []); next.get(K).push({ p, q }); } }
  const out = [];
  for (const list of next.values()) while (list.length) { const first = list.pop(), ring = [first.p]; let at = first; for (let guard = 0; guard < 20000; guard++) { if (key(at.q) === key(first.p)) break; ring.push(at.q); const go = next.get(key(at.q)); if (!go?.length) break; let pick = 0; if (go.length > 1) { const inn = Math.atan2(at.q[1] - at.p[1], at.q[0] - at.p[0]); let best = -9; go.forEach((g, i) => { let d = Math.atan2(g.q[1] - g.p[1], g.q[0] - g.p[0]) - inn; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (d > best) { best = d; pick = i; } }); } at = go.splice(pick, 1)[0]; } const c = trim(ring); if (c.length > 2 && abs(turn(c)) > 1e-6) out.push(c); }
  return out.length ? out : all;
}
const turn = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
const within = ([x, y], ring) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xa, ya] = ring[i], [xb, yb] = ring[j]; if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) on = !on; } return on; };
/** Whether a closed line crosses itself. */
export const crosses = (r) => { for (let i = 0; i < r.length; i++) for (let j = i + 2; j < r.length; j++) { if (!i && j === r.length - 1) continue; const a = r[i], b = r[i + 1], c = r[j], d = r[(j + 1) % r.length], s = (p, q, o) => (q[0] - p[0]) * (o[1] - p[1]) - (q[1] - p[1]) * (o[0] - p[0]); if (s(a, b, c) * s(a, b, d) < -1e-18 && s(c, d, a) * s(c, d, b) < -1e-18) return true; } return false; };
/** Without the hair's breadth steps that the union leaves behind, and without points in the middle of a straight edge. */
function trim(r) {
  let k = r; for (let again = true; again && k.length > 3; ) { again = false; const out = []; for (const p of k) if (!out.length || hypot(p[0] - out.at(-1)[0], p[1] - out.at(-1)[1]) > 3e-4) out.push(p); while (out.length > 3 && hypot(out[0][0] - out.at(-1)[0], out[0][1] - out.at(-1)[1]) <= 3e-4) out.pop(); const keep = out.filter((p, i) => { const a = out[(i + out.length - 1) % out.length], b = out[(i + 1) % out.length], L = hypot(b[0] - a[0], b[1] - a[1]); return L < 1e-9 || abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / L > 1.2e-4; }); again = keep.length < k.length; k = keep; } return k;
}
