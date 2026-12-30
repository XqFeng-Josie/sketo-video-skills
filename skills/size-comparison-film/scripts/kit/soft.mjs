// Rounded solids from a short list of plain shapes: ball, limb, box, drum, shield. They melt into each other by `blend`,
// other shapes cut into them, and the skin comes back as a mesh of quads. No packages, no Blender in here.
//
//   ball { c: [x,y,z], r: number | [rx,ry,rz], turn }        limb { p: [[x,y,z,r], …] }  a smooth, tapering line
//   box  { c, size: [x,y,z], round, turn }                   drum { a, b, r, top, round }  a cylinder or cone
//   shield { c, size: [wide, up, down], thick, bend, turn }  a curved plate: a frill, an ear, a shell
//   "mirror": "x" | "y" | "xy" makes copies; "ring": n goes round the upright axis ("about": [x,y], "arc", "from").
// z is up, the camera stands at -y. Units are free: the thing is scaled to its true size afterwards.

const { abs, max, min, hypot, sqrt, cos, sin, PI } = Math;
export const KINDS = ["ball", "limb", "box", "drum", "shield"];

const mul = (a, b) => [0, 3, 6].flatMap((r) => [0, 1, 2].map((c) => a[r] * b[c] + a[r + 1] * b[3 + c] + a[r + 2] * b[6 + c]));
/** Turns about x, then y, then z, in degrees: a 3 × 3 matrix, row by row. */
export function rot([x = 0, y = 0, z = 0]) {
  const q = PI / 180, cx = cos(x * q), sx = sin(x * q), cy = cos(y * q), sy = sin(y * q), cz = cos(z * q), sz = sin(z * q);
  return mul(mul([cz, -sz, 0, sz, cz, 0, 0, 0, 1], [cy, 0, sy, 0, 1, 0, -sy, 0, cy]), [1, 0, 0, 0, cx, -sx, 0, sx, cx]);
}
export const turned = (m, [x, y, z]) => [m[0] * x + m[1] * y + m[2] * z, m[3] * x + m[4] * y + m[5] * z, m[6] * x + m[7] * y + m[8] * z];

/** A curve through the points (Catmull-Rom), radius included. */
export function spline(p, n = 10) {
  if (p.length < 3) return p.map((q) => [...q]);
  const ends = (a, b) => a.map((v, i) => 2 * v - b[i]), q = [ends(p[0], p[1]), ...p, ends(p.at(-1), p.at(-2))], out = [];
  for (let i = 1; i < q.length - 2; i++) {
    const [a, b, c, d] = q.slice(i - 1, i + 3);
    for (let k = 0; k < n; k++) { const t = k / n; out.push(b.map((_, j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - 3 * c[j] + d[j] - a[j]) * t ** 3))); }
  }
  out.push([...p.at(-1)]); for (const o of out) o[3] = max(o[3], 1e-4);
  return out;
}

/** Mirrors and rings become plain copies: [matrix, about]. */
export function copies(s) {
  let list = [[1, 0, 0, 0, 1, 0, 0, 0, 1]];
  for (const ax of s.mirror ?? "") { const m = [ax === "x" ? -1 : 1, 0, 0, 0, ax === "y" ? -1 : 1, 0, 0, 0, 1]; list = [...list, ...list.map((c) => mul(m, c))]; }
  if (s.ring) { const arc = s.arc ?? 360, n = s.ring; list = Array.from({ length: n }, (_, k) => rot([0, 0, (s.from ?? 0) + (arc * k) / (arc === 360 ? n : max(n - 1, 1))])).flatMap((m) => list.map((c) => mul(m, c))); }
  return list.map((m) => [m, s.about ?? [0, 0]]);
}

/** The distance from a point to one shape, as a function of x, y, z, and the box it fills. */
function shape(s) {
  if (s.kind === "ball") {
    const [cx, cy, cz] = s.c, r = Array.isArray(s.r) ? s.r : [s.r, s.r, s.r], [a, b, c] = r, big = max(...r);
    const box = [[cx - big, cy - big, cz - big], [cx + big, cy + big, cz + big]];
    if (a === b && b === c && !s.turn) return { box, d: (x, y, z) => hypot3(x - cx, y - cy, z - cz) - a };
    const m = rot(s.turn ?? [0, 0, 0]), small = min(...r), a2 = 1 / (a * a), b2 = 1 / (b * b), c2 = 1 / (c * c);
    return { box, d: (x, y, z) => {
      x -= cx; y -= cy; z -= cz; const u = m[0] * x + m[3] * y + m[6] * z, v = m[1] * x + m[4] * y + m[7] * z, w = m[2] * x + m[5] * y + m[8] * z;
      const k0 = sqrt(u * u * a2 + v * v * b2 + w * w * c2); if (k0 < 1e-3) return -small;
      return (k0 * (k0 - 1)) / max(sqrt((u * a2) ** 2 + (v * b2) ** 2 + (w * c2) ** 2), 1e-9);
    } };
  }
  if (s.kind === "limb") {
    const q = spline(s.p, s.fine ?? 10), n = q.length - 1, f = new Float64Array(n * 9), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of q) for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k] - p[3]); hi[k] = max(hi[k], p[k] + p[3]); }
    for (let i = 0; i < n; i++) { const a = q[i], b = q[i + 1], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; f.set([a[0], a[1], a[2], d[0], d[1], d[2], 1 / max(d[0] ** 2 + d[1] ** 2 + d[2] ** 2, 1e-12), a[3], b[3] - a[3]], i * 9); }
    return { box: [lo, hi], d: (px, py, pz) => {
      let best = 1e9;
      for (let i = 0; i < f.length; i += 9) {
        let x = px - f[i], y = py - f[i + 1], z = pz - f[i + 2]; let t = (x * f[i + 3] + y * f[i + 4] + z * f[i + 5]) * f[i + 6]; t = t < 0 ? 0 : t > 1 ? 1 : t;
        x -= t * f[i + 3]; y -= t * f[i + 4]; z -= t * f[i + 5]; const d = sqrt(x * x + y * y + z * z) - (f[i + 7] + f[i + 8] * t); if (d < best) best = d;
      }
      return best;
    } };
  }
  if (s.kind === "box") {
    const [cx, cy, cz] = s.c, r = s.round ?? 0.02, [hx, hy, hz] = s.size.map((v) => v / 2 - r), m = rot(s.turn ?? [0, 0, 0]), half = s.turn ? Array(3).fill(hypot(...s.size) / 2) : s.size.map((v) => v / 2);
    return { box: [s.c.map((v, i) => v - half[i]), s.c.map((v, i) => v + half[i])], d: (x, y, z) => {
      x -= cx; y -= cy; z -= cz; const u = abs(m[0] * x + m[3] * y + m[6] * z) - hx, v = abs(m[1] * x + m[4] * y + m[7] * z) - hy, w = abs(m[2] * x + m[5] * y + m[8] * z) - hz;
      const a = max(u, 0), b = max(v, 0), c = max(w, 0); return sqrt(a * a + b * b + c * c) + min(max(u, v, w), 0) - r;
    } };
  }
  if (s.kind === "drum") {
    const { a, b, r: r0, top: r1 = r0, round: rnd = 0.01 } = { ...s }, ax = b.map((v, i) => v - a[i]), L = hypot(...ax), n = ax.map((v) => v / L), lean = cos(Math.atan2(abs(r0 - r1), L)), big = max(r0, r1);
    return { box: [a.map((v, i) => min(v, b[i]) - big), a.map((v, i) => max(v, b[i]) + big)], d: (x, y, z) => {
      x -= a[0]; y -= a[1]; z -= a[2]; const t = x * n[0] + y * n[1] + z * n[2]; x -= t * n[0]; y -= t * n[1]; z -= t * n[2];
      const k = t / L, rr = r0 + (r1 - r0) * (k < 0 ? 0 : k > 1 ? 1 : k) - rnd, u = (sqrt(x * x + y * y + z * z) - rr) * lean, v = abs(t - L / 2) - (L / 2 - rnd), p = max(u, 0), q = max(v, 0);
      return sqrt(p * p + q * q) + min(max(u, v), 0) - rnd;
    } };
  }
  if (s.kind === "shield") { // looks to -x; its width runs along y and bends back round the upright axis that lies `bend` behind it
    const [cx, cy, cz] = s.c, [wide, up, down = up] = s.size, R = s.bend ?? 1e3, half = wide / 2, t = (s.thick ?? 0.1) / 2, m = rot(s.turn ?? [0, 0, 0]), big = hypot(max(half, R < 1e3 ? min(2 * R, half) : 0), max(up, down)) + t;
    return { box: [[cx - big, cy - big, cz - big], [cx + big, cy + big, cz + big]], d: (x, y, z) => {
      x -= cx; y -= cy; z -= cz; const n = R - (m[0] * x + m[3] * y + m[6] * z), l = m[1] * x + m[4] * y + m[7] * z, h = m[2] * x + m[5] * y + m[8] * z;
      const u = (Math.atan2(l, n) * R) / half, w = hypot(l, n) - R, tall = h > 0 ? up : down, v = h / tall, k = sqrt(u * u + v * v), e = k < 1e-3 ? -min(half, tall) : (k * (k - 1)) / hypot(u / half, v / tall), o = e + t;
      return o > 0 ? hypot(o, w) - t : abs(w) - t;
    } };
  }
  throw new Error(`There is no shape called "${s.kind}": use ${KINDS.join(", ")}`);
}
const hypot3 = (x, y, z) => sqrt(x * x + y * y + z * z);

function placed(s) {
  const { d, box } = shape(s);
  return copies(s).map(([m, [ax, ay]]) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) { const p = turned(m, [box[i & 1][0] - ax, box[(i >> 1) & 1][1] - ay, box[i >> 2][2]]); p[0] += ax; p[1] += ay; for (let k = 0; k < 3; k++) { lo[k] = min(lo[k], p[k]); hi[k] = max(hi[k], p[k]); } }
    const plain = m.every((v, i) => v === (i % 4 ? 0 : 1));
    return { lo, hi, d: plain ? d : (x, y, z) => { x -= ax; y -= ay; return d(m[0] * x + m[3] * y + m[6] * z + ax, m[1] * x + m[4] * y + m[7] * z + ay, m[2] * x + m[5] * y + m[8] * z); } };
  });
}
const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = k - abs(a - b); return h <= 0 ? (a < b ? a : b) : (a < b ? a : b) - (h * h * 0.25) / k; };

/** One part as a distance field: { d(x,y,z), lo, hi }. */
export function field(part) {
  const blend = part.blend ?? 0, on = part.shapes.flatMap((s) => placed(s).map((p) => ({ ...p, k: s.blend ?? blend }))), off = (part.cut ?? []).flatMap((s) => placed(s)), kc = part.cutBlend ?? 0.004;
  const lo = [0, 1, 2].map((k) => min(...on.map((p) => p.lo[k]))), hi = [0, 1, 2].map((k) => max(...on.map((p) => p.hi[k])));
  const sum = (on, off) => (x, y, z) => { let v = on[0].d(x, y, z); for (let i = 1; i < on.length; i++) v = smin(v, on[i].d(x, y, z), on[i].k); for (let i = 0; i < off.length; i++) v = -smin(-v, off[i].d(x, y, z), kc); return v; };
  const past = [], after = (d, near) => past.reduce((was, fn) => { const f = fn(near); return (x, y, z) => f(was(x, y, z), x, y, z); }, d), most = max(blend, kc, ...on.map((p) => p.k));
  /** The same field, good only within R of a place: shapes too far away to matter there are left out. */
  const local = (x, y, z, R) => { const far = on.map((p) => p.d(x, y, z)), m = min(...far) + 2.6 * R + most, a = on.filter((_, i) => far[i] < m), b = off.filter((p) => p.d(x, y, z) < 1.4 * R + kc + 0.6 * most); return after(sum(a, b), [x, y, z, R]); };
  if (part.within) { // a patch: a skin a little above another part, only where its own shapes are
    const host = field(part.within), lift = part.lift ?? 0.006, e = part.edge ?? 0.006; past.push((near) => { const h = near ? host.local(...near) : host.d; return (v, x, y, z) => -smin(-v, lift - h(x, y, z), e); });
    for (let k = 0; k < 3; k++) { lo[k] = max(lo[k], host.lo[k] - 0.03); hi[k] = min(hi[k], host.hi[k] + 0.03); }
  }
  if (part.dimples) { // small hollows spread evenly over a ball
    const q = part.dimples, seeds = Array.from({ length: q.n }, (_, i) => { const z = 1 - (2 * (i + 0.5)) / q.n, a = (i + 0.5) * PI * (3 - sqrt(5)), r = sqrt(1 - z * z); return [q.c[0] + q.r * r * cos(a), q.c[1] + q.r * r * sin(a), q.c[2] + q.r * z]; });
    past.push((near) => { const own = near ? seeds.filter((s) => hypot3(s[0] - near[0], s[1] - near[1], s[2] - near[2]) < near[3] * 1.2 + q.size) : seeds; return (v, x, y, z) => { if (abs(v) > q.size * 1.5) return v; let b = 1e9; for (const s of own) b = min(b, (x - s[0]) ** 2 + (y - s[1]) ** 2 + (z - s[2]) ** 2); const w = b / (q.size * q.size); return w < 1 ? v + q.deep * (1 - w) : v; }; });
  }
  if (part.folds) { // grooves that run up a form: cloth, bark, pleats
    const f = part.folds, [ax, ay] = f.about ?? [0, 0], ease = f.ease ?? 0.05, one = (v) => max(0, min(1, v));
    past.push(() => (v, x, y, z) => v + f.deep * cos(Math.atan2(y - ay, x - ax) * f.n + (f.phase ?? 0) + (f.twist ?? 0) * z + (f.wave ?? 0) * sin(z * (f.rate ?? 20))) * one((z - (f.from ?? -1e9)) / ease) * one(((f.to ?? 1e9) - z) / ease));
  }
  return { d: after(sum(on, off)), local, lo, hi, slack: blend };
}

/** The skin where a field changes sign, as quads, moved onto the true surface so that no steps of the grid are left. */
export function skin({ d, local, lo, hi, slack = 0 }, fine = 160) {
  const span = max(...hi.map((v, k) => v - lo[k])), pad = slack * 0.5 + span * 0.02, a = lo.map((v) => v - pad), h = (span + pad * 2) / fine, n = hi.map((v, k) => Math.ceil((v + pad - a[k]) / h) + 1), [nx, ny, nz] = n, B = 6;
  const v = new Float32Array(nx * ny * nz), far = h * B * 1.75 + slack * 0.3, own = new Map(), block = (x, y, z) => (Math.floor(x / B) * 4096 + Math.floor(y / B)) * 4096 + Math.floor(z / B); // blocks far from the skin need one look only
  for (let i = 0; i < nx; i += B) for (let j = 0; j < ny; j += B) for (let k = 0; k < nz; k += B) {
    const at = [a[0] + h * (i + (B - 1) / 2), a[1] + h * (j + (B - 1) / 2), a[2] + h * (k + (B - 1) / 2)], c = d(...at), skip = abs(c) > far, f = skip ? null : local ? local(...at, h * B) : d; if (f) own.set(block(i, j, k), f); const x1 = min(i + B, nx), y1 = min(j + B, ny), z1 = min(k + B, nz);
    for (let x = i; x < x1; x++) for (let y = j; y < y1; y++) for (let z = k, q = (x * ny + y) * nz + k; z < z1; z++, q++) v[q] = skip ? c : f(a[0] + h * x, a[1] + h * y, a[2] + h * z);
  }
  const ids = new Int32Array(nx * ny * nz).fill(-1), pos = [], who = [], faces = [], at = (x, y, z) => (x * ny + y) * nz + z;
  const E = [[0, 0, 0, 1, 0, 0], [0, 1, 0, 1, 1, 0], [0, 0, 1, 1, 0, 1], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1]].map((e) => [...e, at(e[0], e[1], e[2]), at(e[3], e[4], e[5])]);
  for (let x = 0; x < nx - 1; x++) for (let y = 0; y < ny - 1; y++) for (let z = 0, q = at(x, y, 0); z < nz - 1; z++, q++) {
    const s = v[q] < 0; if (s === v[q + 1] < 0 && s === v[q + nz] < 0 && s === v[q + nz + 1] < 0 && s === v[q + ny * nz] < 0 && s === v[q + ny * nz + 1] < 0 && s === v[q + (ny + 1) * nz] < 0 && s === v[q + (ny + 1) * nz + 1] < 0) continue;
    let px = 0, py = 0, pz = 0, c = 0;
    for (const e of E) { const p = v[q + e[6]], w = v[q + e[7]]; if (p < 0 === w < 0) continue; const t = p / (p - w); px += e[0] + (e[3] - e[0]) * t; py += e[1] + (e[4] - e[1]) * t; pz += e[2] + (e[5] - e[2]) * t; c++; }
    ids[q] = pos.length / 3; who.push(own.get(block(x, y, z)) ?? d); pos.push(a[0] + h * (x + px / c), a[1] + h * (y + py / c), a[2] + h * (z + pz / c));
  }
  const X = ny * nz, Y = nz, Z = 1, quad = (flip, a, b, c, d) => (flip ? faces.push(d, c, b, a) : faces.push(a, b, c, d));
  for (let x = 1; x < nx - 1; x++) for (let y = 1; y < ny - 1; y++) for (let z = 1, q = at(x, y, 1); z < nz - 1; z++, q++) {
    const s = v[q] < 0;
    if (s !== v[q + X] < 0) quad(!s, ids[q - Y - Z], ids[q - Z], ids[q], ids[q - Y]);
    if (s !== v[q + Y] < 0) quad(!s, ids[q - Z - X], ids[q - X], ids[q], ids[q - Z]);
    if (s !== v[q + Z] < 0) quad(!s, ids[q - X - Y], ids[q - Y], ids[q], ids[q - X]);
  }
  const p = new Float32Array(pos), e = h * 0.5;
  for (let turn = 0; turn < 2; turn++) for (let i = 0; i < p.length; i += 3) {
    const d = who[i / 3], x = p[i], y = p[i + 1], z = p[i + 2], f = d(x, y, z), gx = (d(x + e, y, z) - d(x - e, y, z)) / h, gy = (d(x, y + e, z) - d(x, y - e, z)) / h, gz = (d(x, y, z + e) - d(x, y, z - e)) / h, k = max(-h, min(h, f / max(gx * gx + gy * gy + gz * gz, 0.25)));
    p[i] = x - k * gx; p[i + 1] = y - k * gy; p[i + 2] = z - k * gz;
  }
  return { verts: p, faces: new Uint32Array(faces), sides: 4, smooth: true };
}

/** The same random numbers for the same seed. */
export function dice(seed) { let a = (seed * 0x9e3779b9) >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** A skin of cells a little above another part, with gaps between them: a giraffe, a tortoise, cracked mud. */
export function cells(host, mesh, spec) {
  const r = dice(spec.seed ?? 1), v = mesh.verts, near = [], from = spec.from ?? -9, to = spec.to ?? 9, grow = spec.grow ?? 0, tall = spec.tall ?? 1;
  const box = spec.only ?? [[-9, -9], [9, 9]]; // [[x, y], [x, y]]: only this part of it
  for (let k = 0; k < 9000; k++) {
    const i = Math.floor(r() * (v.length / 3)) * 3, p = [v[i], v[i + 1], v[i + 2]]; if (p[2] < from || p[2] > to || p[0] < box[0][0] || p[0] > box[1][0]) continue;
    const s = spec.size * (1 - grow * abs(p[2] - (spec.middle ?? 0.5))); if (near.every((q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + ((p[2] - q[2]) / tall) ** 2 > min(s, q[3]) ** 2)) near.push([...p, s]);
  }
  const unit = spec.unit ?? 1, { size, gap, edge = 0.008, lift = 0.004 } = spec, G = size * 1.6, key = (x, y, z) => `${Math.floor(x / G)},${Math.floor(y / G)},${Math.floor(z / G)}`, map = new Map();
  for (const q of near) for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) { const k = key(q[0] + a * G, q[1] + b * G, q[2] + c * G); if (!map.has(k)) map.set(k, []); map.get(k).push(q); }
  const d = (at) => (x, y, z) => {
    const base = at(x, y, z) - lift; if (base > size || base < -size) return base > 0 ? base : -base;
    let a = 1e9, b = 1e9; for (const q of map.get(key(x, y, z)) ?? []) { const w = (x - q[0]) ** 2 + (y - q[1]) ** 2 + ((z - q[2]) / tall) ** 2; if (w < a) { b = a; a = w; } else if (w < b) b = w; }
    const cell = max((gap - (sqrt(b) - sqrt(a))) * 0.5, from - z, z - to, box[0][0] - x, x - box[1][0]); return -smin(-cell, -base, edge);
  };
  const whole = (at) => { const own = d(at); return (x, y, z) => (at(x, y, z) < -0.03 * unit ? 0.03 * unit : own(x, y, z)); };
  return { d: whole(host.d), local: (x, y, z, R) => whole(host.local(x, y, z, R)), lo: host.lo, hi: host.hi, slack: 0.02 * unit };
}
