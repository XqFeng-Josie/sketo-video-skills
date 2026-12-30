// Mountains, carved. A knife leaves planes, so everything here is planes: every ridge is a roof with two flat sides, every
// top a pyramid, every spur a smaller roof, and where two of them meet there is a clean crease.
//
//   carved { ridges: [{ line: [[x,y,z], …], steep, spurs }], snow: "snow", rock: "rock", snowline, seed, cell }
// Units are free (kilometres are handy); z is the height above the floor. What sinks below 0 is cut off.
import { dice } from "./soft.mjs";
const { hypot, max, min, abs, sqrt, PI, cos, sin, atan2, floor, ceil } = Math;

/** The planes of a mountain: [{ a, b, c, lo, hi }], z = a x + b y + c, each good only near its own piece of ridge. */
export function planes(spec) {
  const r = dice(spec.seed ?? 1), out = [], near = (v, by) => v * (1 + (r() - 0.5) * 2 * by);
  const top = ([x, y, z], steep, n, turn, spread = 0.22) => { // a pyramid with uneven sides
    for (let k = 0; k < n; k++) { const t = turn + ((k + (r() - 0.5) * 0.5) / n) * 2 * PI, s = near(steep, spread); out.push({ set: out.sets, a: -s * cos(t), b: -s * sin(t), c: z + s * (x * cos(t) + y * sin(t)) }); }
    out.sets++;
  };
  out.sets = 0;
  const roof = (p, q, steep, thin = 1) => {
    const dx = q[0] - p[0], dy = q[1] - p[1], L = hypot(dx, dy); if (L < 1e-6) return; const ux = dx / L, uy = dy / L, fall = (q[2] - p[2]) / L;
    for (const s of [1, -1]) { const k = near(steep, 0.16), nx = -uy * s, ny = ux * s, a = fall * ux - k * nx, b = fall * uy - k * ny; out.push({ set: out.sets, a, b, c: p[2] - a * p[0] - b * p[1] }); }
    // the two ends, so that a roof doesn't run on for ever
    for (const [e, s] of [[p, -1], [q, 1]]) { const k = near(steep * thin, 0.2), a = -k * ux * s, b = -k * uy * s; out.push({ set: out.sets, a, b, c: e[2] - a * e[0] - b * e[1] + 1e-4 }); }
    out.sets++;
  };
  const walk = (line, steep, spurs, depth) => {
    for (let i = 0; i < line.length - 1; i++) {
      roof(line[i], line[i + 1], steep, 1.4);
      const b = spec.bench; if (b && depth <= (b.depth ?? 1)) { const low = (p) => [p[0], p[1], p[2] - near(b.under, 0.35) * (p[2] / (spec.top ?? 1) + 0.25)]; roof(low(line[i]), low(line[i + 1]), steep * b.flat, 1.4 / b.flat); }
    }
    if (!spurs || depth > (spec.depth ?? 2)) return;
    let side = r() < 0.5 ? 1 : -1; const gap = spurs.every;
    let walked = 0, next = gap * (0.35 + 0.3 * r());
    for (let i = 0; i < line.length - 1; i++) {
      const p = line[i], q = line[i + 1], L = hypot(q[0] - p[0], q[1] - p[1]), way = atan2(q[1] - p[1], q[0] - p[0]);
      while (next < walked + L) {
        const t = (next - walked) / L, at = p.map((v, k) => v + (q[k] - v) * t), angle = way + side * near(spurs.angle ?? 1.05, 0.18), z0 = at[2] - near(spurs.under ?? 0.12, 0.6) * (spec.top ?? 1);
        if (z0 > (spurs.above ?? 0.4)) {
          const fall = near(spurs.fall ?? 0.9, 0.14), len = min(z0 / fall, spurs.long ?? 1e9), bend = (r() - 0.5) * 0.7, mid = [at[0] + cos(angle) * len * 0.45, at[1] + sin(angle) * len * 0.45, z0 - fall * len * near(0.4, 0.25)], end = [mid[0] + cos(angle + bend) * len * 0.62, mid[1] + sin(angle + bend) * len * 0.62, z0 - fall * len * 1.05];
          walk([[at[0], at[1], z0], mid, end], steep * (spurs.steeper ?? 1.18), depth < (spec.depth ?? 2) ? { ...spurs, every: gap * (spurs.finer ?? 0.62), under: (spurs.under ?? 0.12) * 0.7 } : null, depth + 1);
        }
        next += gap * near(1, 0.22) * (side > 0 ? 0.55 : 0.45); side = -side;
      }
      walked += L;
    }
  };
  for (const g of spec.ridges) { if (g.top) top(g.line[0], g.steep ?? 1.2, g.top, r() * 6); walk(g.line, g.steep ?? 1.2, g.spurs === false ? null : { ...(spec.spurs ?? { every: 1.6 }), ...(g.spurs ?? {}) }, 1); }
  for (const [x, y, z, steep = 1.1, sides = 5] of spec.hills ?? []) top([x, y, z], steep, sides, r() * 6, 0.3);
  return out;
}

/** The carved solid as flat faces, in one mesh for the rock and one for the snow. */
export function carved(spec) {
  const all = planes(spec), sets = Array.from({ length: all.sets }, () => []); all.forEach((p, i) => sets[p.set].push({ ...p, i }));
  /** height and the plane it belongs to: inside one roof the lowest plane counts, between roofs the highest */
  const at = (x, y) => { let z = -1e9, w = -1; for (const s of sets) { let m = 1e9, k = -1; for (const p of s) { const v = p.a * x + p.b * y + p.c; if (v < m) { m = v; k = p.i; if (m < z) break; } } if (m > z) { z = m; w = k; } } return [z, w]; };
  const cell = spec.cell ?? 0.05, step = cell * 8; let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9]; const R = spec.reach ?? 14;
  for (let x = -R; x <= R; x += step) for (let y = -R; y <= R; y += step) if (at(x, y)[0] > 0) { x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x); y1 = max(y1, y); }
  x0 -= step; y0 -= step; x1 += step; y1 += step;
  const nx = ceil((x1 - x0) / cell), ny = ceil((y1 - y0) / cell), Z = new Float64Array((nx + 1) * (ny + 1)), W = new Int32Array((nx + 1) * (ny + 1)), id = (i, j) => j * (nx + 1) + i;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const [z, w] = at(x0 + i * cell, y0 + j * cell); Z[id(i, j)] = z; W[id(i, j)] = w; }
  const r = dice((spec.seed ?? 1) + 9), tilt = spec.tilt ?? 0.35, line = all.map((p) => { const s = hypot(p.a, p.b), way = r() * 2 * PI; return { z: (spec.snowline ?? 1e9) + (r() - 0.5) * (spec.ragged ?? 1.6) + (s - (spec.even ?? 1.2)) * (spec.steeper ?? 1.5), a: tilt * cos(way), b: tilt * sin(way) }; });
  const white = (x, y, z, w) => min(z - (spec.never ?? -1e9), z - line[w].z - line[w].a * (x - (spec.middle?.[0] ?? 0)) - line[w].b * (y - (spec.middle?.[1] ?? 0))); // above 0: snow
  // one point a cell, drawn onto the crease or the edge of the snow if one runs through it
  const P = new Float64Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const cx = x0 + (i + 0.5) * cell, cy = y0 + (j + 0.5) * cell, ids = [id(i, j), id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)], ws = [...new Set(ids.map((k) => W[k]))], lines = []; let x = cx, y = cy;
    for (let k = 1; k < ws.length; k++) { const p = all[ws[k]], q = all[ws[0]]; lines.push([p.a - q.a, p.b - q.b, -(p.a * cx + p.b * cy + p.c - q.a * cx - q.b * cy - q.c)]); }
    for (const w of ws) { const own = ids.map((k, n) => [k, n]).filter(([k]) => W[k] === w).map(([k, n]) => white(cx + (n & 1 ? 0.5 : -0.5) * cell, cy + (n > 1 ? 0.5 : -0.5) * cell, Z[k], w) > 0); if (own.some((v) => v !== own[0])) { const p = all[w], q = line[w]; lines.push([p.a - q.a, p.b - q.b, -white(cx, cy, p.a * cx + p.b * cy + p.c, w)]); } }
    if (lines.length) { // the nearest place on all of these lines
      let A = 1e-3, B = 0, C = 1e-3, E = 0, F = 0; for (let [a, b, c] of lines) { const l = hypot(a, b) || 1; a /= l; b /= l; c /= l; A += a * a; B += a * b; C += b * b; E += a * c; F += b * c; }
      const D = A * C - B * B; x += max(-0.5 * cell, min(0.5 * cell, (E * C - F * B) / D)); y += max(-0.5 * cell, min(0.5 * cell, (A * F - B * E) / D));
    }
    const k = j * nx + i; P[k * 3] = x; P[k * 3 + 1] = y; P[k * 3 + 2] = at(x, y)[0];
  }
  if (spec.ease) { // the sharpest ridges are taken down a touch, as sandpaper does
    const old = Float64Array.from(P); for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i, m = (old[k * 3 - 1] + old[k * 3 + 5] + old[(k - nx) * 3 + 2] + old[(k + nx) * 3 + 2]) / 4; P[k * 3 + 2] += (m - old[k * 3 + 2]) * spec.ease; }
  }
  const parts = new Map([["snow", []], ["rock", []]]), foot = spec.sink ?? 0.05;
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const q = [j * nx + i, j * nx + i + 1, (j + 1) * nx + i + 1, (j + 1) * nx + i], k = id(i + 1, j + 1); if (max(...q.map((n) => P[n * 3 + 2])) < -foot) continue;
    parts.get(white(x0 + (i + 1) * cell, y0 + (j + 1) * cell, Z[k], W[k]) > 0 ? "snow" : "rock").push(q);
  }
  return [...parts].filter(([, f]) => f.length).map(([name, quads]) => {
    const map = new Map(), verts = [], faces = []; for (const q of quads) for (const k of q) { if (!map.has(k)) { map.set(k, verts.length / 3); verts.push(P[k * 3], P[k * 3 + 1], max(P[k * 3 + 2], -foot)); } faces.push(map.get(k)); }
    return { paint: spec[name] ?? name, verts: new Float32Array(verts), faces: new Uint32Array(faces), sides: 4, smooth: false };
  });
}
