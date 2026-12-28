// The friend's motion, written in beats. A timeline is a list of segments; each gives the friend's root (the
// point on the ground between its feet), pose (photo-doodle-friend's units: ~95 tall, y up negative) and
// facing at a beat. Walks plant each foot on the glyph tops under it (terrain.foot), so feet stand on the
// type; hops crouch before the beat, fly, and land on it.

export const KIND = { // the rig's proportions (shared doodle.js), plus what sits on top of the head
  pip: { head: 15, spine: 24, thigh: 18, shin: 18, neck: 2, upper: 14, fore: 13 },
  scout: { head: 14, spine: 23, thigh: 18, shin: 18, neck: 2, top: 11, upper: 14, fore: 13 },
  bun: { head: 15.5, spine: 19, thigh: 14, shin: 14, neck: 1, top: 12, upper: 12, fore: 11 },
  poppy: { head: 12.5, spine: 29, thigh: 17, shin: 17, neck: 2, top: 6, upper: 15.5, fore: 14.5 },
  mochi: { head: 0, spine: 40, thigh: 11, shin: 10, neck: 0, top: 4, upper: 11, fore: 10 },
};
export const legScale = (kind) => (KIND[kind].thigh + KIND[kind].shin) / 42;

export const POSE = {
  stand: { pelvis: [0, -40], footL: [-7, 0], footR: [7, 0], armL: [24, 18], armR: [24, 18], face: "smile" },
  crouch: { pelvis: [0, -30], sq: 0.9, footL: [-8, 0], footR: [8, 0], armL: [60, 30], armR: [60, 30], face: "grin" },
  jump: { pelvis: [0, -44], sq: 1.06, footL: [-6, -10], footR: [7, -8], armL: [118, 28], armR: [118, 28], face: "grin" },
  oh: { pelvis: [0, -41], footL: [-8, 0], footR: [8, 0], armL: [82, 28], armR: [82, 28], face: "oh" },
};

export const ease = {
  smooth: (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u)),
  out: (u) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 3,
  in: (u) => Math.min(1, Math.max(0, u)) ** 2,
  snap: (t) => { t = Math.min(1, Math.max(0, t)); const c = 2.2, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; },
};
const lerp = (a, b, t) => a + (b - a) * t;
export function mix(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[k] ?? POSE.stand[k], y = b[k] ?? POSE.stand[k];
    if (x === undefined) { o[k] = y; continue; } if (y === undefined) { o[k] = x; continue; }
    if ((k === "armL" || k === "armR") && (x[0] > 200) !== (y[0] > 200)) o[k] = t < 0.5 ? x : y;
    else if (Array.isArray(x)) o[k] = x.map((v, i) => lerp(v, y[i], t)); else if (typeof x === "number") o[k] = lerp(x, y, t); else o[k] = t < 0.5 ? x : y;
  }
  return o;
}

/** Where things are on the friend, in px: the top of its head (hat, ears) for a word held overhead. */
export function geom(kind, pose, root, U, facing) {
  const K = KIND[kind], ls = legScale(kind), sq = pose.sq ?? 1, sx = 1 / Math.sqrt(sq), f = facing < 0 ? -1 : 1;
  const L = ((pose.lean ?? 0) * Math.PI) / 180, T = (((pose.tilt ?? 0) + (pose.lean ?? 0) * 0.6) * Math.PI) / 180;
  const pel = [pose.pelvis[0], pose.pelvis[1] * ls], neck = [pel[0] + Math.sin(L) * K.spine, pel[1] - Math.cos(L) * K.spine];
  const head = [neck[0] + Math.sin(T) * (K.head + K.neck), neck[1] - Math.cos(T) * (K.head + K.neck)];
  const P = (x, y) => [root[0] + x * U * sx * f, root[1] + y * U * sq];
  return { P, neck: P(...neck), head: P(...head), top: P(head[0], head[1] - K.head - (K.top ?? 0)), sx, sq, f };
}
/** px -> pose units for a hand target (arms are not scaled by leg length) */
export function handTarget(px, root, U, pose, facing) {
  const sq = pose.sq ?? 1, sx = 1 / Math.sqrt(sq), f = facing < 0 ? -1 : 1;
  return [1000 + ((px[0] - root[0]) / (U * sx)) * f, (px[1] - root[1]) / (U * sq)];
}

/** feet on the ground under a root x; returns {root, footL, footR} for a pose */
export function plant(ter, kind, x, yRef, U, facing, spread = 7, pose = {}) {
  const ls = legScale(kind), f = facing < 0 ? -1 : 1, sq = pose.sq ?? 1, sx = 1 / Math.sqrt(sq);
  const xl = ter.flat(x - spread * U * sx * f, yRef, 6), xr = ter.flat(x + spread * U * sx * f, yRef, 6);
  const gl = ter.foot(xl, yRef) ?? yRef, gr = ter.foot(xr, yRef) ?? yRef, gy = Math.max(gl, gr);
  return { root: [x, gy], footL: [((xl - x) / (U * sx)) * f, (gl - gy) / (U * sq * ls)], footR: [((xr - x) / (U * sx)) * f, (gr - gy) / (U * sq * ls)] };
}

export class Timeline {
  constructor(kind, U) { this.kind = kind; this.U = U; this.segs = []; }
  add(b0, b1, fn) { this.segs.push({ b0, b1, fn }); this.segs.sort((a, b) => a.b0 - b.b0); return this; }
  get end() { return this.segs.length ? this.segs[this.segs.length - 1].b1 : 0; }
  at(b) {
    if (!this.segs.length) return null;
    let s = this.segs[0];
    for (const q of this.segs) if (q.b0 <= b) s = q;
    return s.fn(Math.min(b, s.b1), b);
  }
}

/**
 * A walk from x0 to x1 on the type, `steps` steps between beats b0 and b1. yRef: the line's top (or a
 * function of x). Feet are planted on glyph tops; the swing foot lifts in an arc; the pelvis bobs.
 * o.pose: extra pose keys (arms for carrying, lean, face) or a function (b, state) -> keys.
 */
export function walk(ter, kind, U, { x0, x1, yRef, b0, b1, steps, facing = Math.sign(x1 - x0) || 1, lift = 7, bob = 2, heavy = 0, pose = {}, spread = 6, band = null }) {
  const ls = legScale(kind), s = (x1 - x0) / steps, f = facing < 0 ? -1 : 1;
  const yr = typeof yRef === "function" ? yRef : () => yRef;
  const sg = Math.sign(s) || f, d = Math.min(Math.abs(s) / 2, spread * U * 0.6);
  const q = []; for (let k = 0; k <= steps + 1; k++) q.push(x0 + (k - 0.5) * s);
  q[0] = x0 - sg * d; q[1] = x0 + sg * d; q[steps] = x1 - sg * d; q[steps + 1] = x1 + sg * d;
  for (let k = 0; k < q.length; k++) q[k] = ter.flat(q[k], (typeof yRef === "function" ? yRef(q[k]) : yRef), Math.min(10, Math.abs(s) * 0.3 + 3));
  // each foot lands where no taller letter stands beside it (searching up to half a step either way)
  for (let k = 1; k <= steps; k++) { if (ter.safe(q[k], yr(q[k]), U * 14)) continue; const R = Math.abs(s) * 0.45;
    for (let d = 2; d <= R; d += 2) { if (ter.safe(q[k] + d, yr(q[k] + d), U * 14)) { q[k] += d; break; } if (ter.safe(q[k] - d, yr(q[k] - d), U * 14)) { q[k] -= d; break; } } }
  const gy = q.map((x) => (band ? ter.foot(x, yr(x), undefined, band, band) : ter.foot(x, yr(x))) ?? yr(x));
  // the swing foot clears every letter between two plants (an ascender in the way is stepped over)
  const liftPx = q.slice(0, -2).map((x, k) => { let top = Math.min(gy[k], gy[k + 2]); const a = Math.min(x, q[k + 2]), b = Math.max(x, q[k + 2]); for (let xx = a; xx <= b; xx += 2) { const y = ter.at(xx, yr(xx), 50, 5); if (y !== null) top = Math.min(top, y); } return Math.min(28 * U, Math.max(lift * U, Math.min(gy[k], gy[k + 2]) - top + 7 * U)); });
  return (b) => {
    const u = Math.max(0, Math.min(steps, ((b - b0) / (b1 - b0)) * steps)), k = Math.min(steps - 1, Math.floor(u)), ph = u >= steps ? 1 : u - k;
    // step k: the foot at q[k] swings to q[k+2]; the other stands at q[k+1]
    // over a taller letter the foot goes up first, across, then down (a high step), never through the letter
    const L = Math.max(liftPx[k] ?? 0, lift * U * (1 - heavy * 0.5)), high = (liftPx[k] ?? 0) > lift * U * 1.2;
    const e = ease.smooth(ph), ex = high ? ease.smooth((ph - 0.3) / 0.4) : e, ey = high ? (ph < 0.3 ? ease.smooth(ph / 0.3) : ph > 0.7 ? ease.smooth((1 - ph) / 0.3) : 1) : Math.sin(Math.PI * ph);
    const sw = [lerp(q[k], q[k + 2], ex), lerp(gy[k], gy[k + 2], ex) - ey * L];
    const st = [q[k + 1], gy[k + 1]];
    const a = k % 2 === 0 ? sw : st, c = k % 2 === 0 ? st : sw; // a = left foot
    const rx = (a[0] + c[0]) / 2, ry = Math.max(k % 2 === 0 ? lerp(gy[k], gy[k + 2], e) : gy[k + 1], k % 2 === 0 ? gy[k + 1] : lerp(gy[k], gy[k + 2], e));
    const sq = 1 - heavy * 0.08 - (1 - Math.sin(Math.PI * ph)) * 0.02 * (1 + heavy * 2), sx = 1 / Math.sqrt(sq);
    const toU = (p) => [((p[0] - rx) / (U * sx)) * f, (p[1] - ry) / (U * sq * ls)];
    const swing = Math.sin(Math.PI * (k + ph));
    const base = {
      pelvis: [0, -40 + heavy * 5 - Math.sin(Math.PI * ph) * bob], sq, lean: 6 * f * 0 + 5 + heavy * 10, tilt: 0,
      footL: toU(f > 0 ? a : c), footR: toU(f > 0 ? c : a), kneeL: -1, kneeR: 1,
      armL: [44 + 20 * swing, 24], armR: [44 - 20 * swing, 24], face: heavy > 0.5 ? "squint" : "smile",
    };
    const extra = typeof pose === "function" ? pose(b, { root: [rx, ry], sq, facing: f }) : pose;
    return { root: [rx, ry], pose: Object.assign(base, extra), facing: f };
  };
}

/** A hop from `from` to `to` (ground points), crouching from b0, landing on b1, recovering until b1 + rec. */
export function hop(ter, kind, U, { from, to, b0, b1, rec = 0.35, apex = 30, facing = Math.sign(to[0] - from[0]) || 1, yRefTo, pose = {}, crouch = 0.35 }) {
  const f = facing < 0 ? -1 : 1, bt = b0 + (b1 - b0) * crouch;
  const pA = plant(ter, kind, from[0], from[1], U, f), pB = plant(ter, kind, to[0], yRefTo ?? to[1], U, f);
  const top = Math.min(pA.root[1], pB.root[1]) - apex;
  return (b) => {
    const extra = typeof pose === "function" ? pose(b) : pose;
    if (b < bt) { const u = ease.smooth((b - b0) / (bt - b0)); return { root: pA.root, pose: Object.assign(mix(POSE.stand, POSE.crouch, u), { footL: pA.footL, footR: pA.footR, lean: 8 * u }, extra), facing: f }; }
    if (b < b1) {
      const u = (b - bt) / (b1 - bt), x = lerp(pA.root[0], pB.root[0], u);
      // a parabola through both ground points and the apex
      const y0 = pA.root[1], y1 = pB.root[1], h0 = y0 - top, h1 = y1 - top;
      const s0 = Math.sqrt(h0), s1 = Math.sqrt(h1), um = s0 / (s0 + s1); // time of apex
      const y = u < um ? top + h0 * ((um - u) / um) ** 2 : top + h1 * ((u - um) / (1 - um)) ** 2;
      const tuck = Math.sin(Math.PI * u);
      const p = mix(POSE.jump, { pelvis: [0, -40], footL: [-7, -4], footR: [7, -4], armL: [100, 30], armR: [100, 30] }, u > 0.7 ? (u - 0.7) / 0.3 : 0);
      p.footL = [-6, -10 * tuck - 1]; p.footR = [7, -8 * tuck - 1]; p.lean = 10 - 14 * u;
      return { root: [x, y], pose: Object.assign(p, extra), facing: f, air: true };
    }
    const u = Math.min(1, (b - b1) / rec), sq = 0.86 + 0.14 * ease.out(u);
    return { root: pB.root, pose: Object.assign(mix(POSE.crouch, POSE.stand, ease.out(u)), { sq, footL: pB.footL, footR: pB.footR }, extra), facing: f };
  };
}

/** Hold a pose (or blend from one to another) standing at x on the type. */
export function stand(ter, kind, U, { x, yRef, facing = 1, from = null, to = POSE.stand, b0 = 0, b1 = 1, spread = 7 }) {
  return (b) => {
    const u = ease.smooth((b - b0) / Math.max(1e-6, b1 - b0));
    const p = typeof to === "function" ? to(b, u) : from ? mix(from, to, u) : { ...to };
    const pl = plant(ter, kind, x, yRef, U, facing, spread, p);
    if (!p.footL || p.keepFeet !== true) { p.footL = pl.footL; p.footR = pl.footR; }
    return { root: pl.root, pose: p, facing };
  };
}
