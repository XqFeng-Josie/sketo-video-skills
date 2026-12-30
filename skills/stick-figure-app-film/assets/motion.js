// stick-figure-friends: motion. Poses are flat sets of channels blended in angle space (so limbs move
// on arcs), keyed in beats with eases that anticipate, overshoot and settle. Walking plants each foot
// in the world and swings the other, so feet never slide. Gags are short scripted clips with comic
// timing (anticipation, the hit on a beat, a hold, the payoff); templates string gags into a small arc
// with a punchline. Secondary motion (pompoms, ears, scarves, umbrellas, balloons) is simulated by
// springs in the engine (doodle.js).
(function () {
  "use strict";
  const { CAST, skeleton, reach } = window.CAST;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  const TAU = Math.PI * 2;

  // ---------- channels and eases ----------
  const NUM = ["px", "py", "lean", "tilt", "fLx", "fLy", "fRx", "fRy", "kL", "kR", "faL", "faR", "aLa", "aLe", "aRa", "aRe", "look", "lookY", "eye", "blink", "sq", "spin", "rise", "dx", "swish", "fx", "seated"];
  const EZ = {
    lin: (t) => t,
    io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
    sine: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
    in: (t) => t * t * t,
    in2: (t) => t * t,
    out: (t) => 1 - (1 - t) ** 3,
    back: (t) => { const c = 1.7, u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; },     // lands with a little overshoot
    snap: (t) => { const k = clamp(t / 0.8), c = 2.0, u = k - 1; return 1 + (c + 1) * u * u * u + c * u * u; }, // fast, overshoots, settles
    wob: (t) => (t >= 1 ? 1 : 1 - Math.exp(-4 * t) * (Math.cos(3 * Math.PI * t) + (4 / (3 * Math.PI)) * Math.sin(3 * Math.PI * t)) * (1 - t * t)), // a damped wobble from rest
    hold: (t) => (t < 1 ? 0 : 1),
  };
  function mix(a, b, t, u = t) {
    const o = {};
    for (const k of NUM) { const x = a[k] ?? 0, y = b[k] ?? 0; o[k] = x + (y - x) * t; }
    o.face = u >= 0.4 ? b.face : a.face;
    // facing never passes edge-on: the drawing swaps sides at the middle of the move (in the air, at the top of a hop)
    o.fx = Math.sign(t < 0.5 ? (a.fx ?? 1) : (b.fx ?? 1)) || 1;
    // a foot that moves along the ground between two keys steps (lifts) rather than slides
    if (!b.slideOk && !a.slideOk && (a.seated || 0) < 0.5 && (b.seated || 0) < 0.5) for (const [fx, fy] of [["fLx", "fLy"], ["fRx", "fRy"]]) {
      const dx = Math.abs((b[fx] ?? 0) - (a[fx] ?? 0)); if (dx > 0.3 && Math.min(a[fy] ?? 0, b[fy] ?? 0) < 2.5 && Math.max(a[fy] ?? 0, b[fy] ?? 0) < 6) o[fy] += Math.min(1, Math.sin(Math.PI * clamp(u)) * 2.5) * clamp(dx * 0.5, 0.8, 3.5); }
    // a foot that lands moves across first and comes straight down at the end; one that lifts off goes
    // straight up first: so a foot never skids along the ground as it touches down or leaves it
    if ((a.seated || 0) < 0.5 && (b.seated || 0) < 0.5) for (const [fx, fy] of [["fLx", "fLy"], ["fRx", "fRy"]]) {
      const ya = a[fy] ?? 0, yb = b[fy] ?? 0, xa = a[fx] ?? 0, xb = b[fx] ?? 0; if (Math.abs(xb - xa) < 0.05) continue;
      if (ya > 1 && Math.abs(yb) < 0.3) o[fx] = xa + (xb - xa) * ss(Math.min(1, t / 0.8));
      else if (yb > 1 && Math.abs(ya) < 0.3) o[fx] = xa + (xb - xa) * ss(Math.max(0, (t - 0.2) / 0.8)); }
    o.slideOk = t < 0.5 ? a.slideOk : b.slideOk;
    return o;
  }
  // ease from one pose into another (used where a walk takes over from keys and hands back)
  function blendTo(p, q, e) { if (e <= 0) return p; if (e >= 1) return Object.assign({}, q); const o = mix(p, q, e, e); return o; }
  // keys: [[beat, pose, ease]] sorted; the ease shapes the move *into* that key
  function sample(ks, b) {
    if (b <= ks[0][0]) return Object.assign({}, ks[0][1]);
    for (let i = 1; i < ks.length; i++) if (b < ks[i][0]) { const [b0, p0] = ks[i - 1], [b1, p1, e] = ks[i], u = (b - b0) / (b1 - b0); return mix(p0, p1, EZ[e || "io"](u), u); }
    return Object.assign({}, ks[ks.length - 1][1]);
  }

  // ---------- poses for one friend ----------
  // Feet are in ground space: x forward (units), lift above the ground (units). The engine turns them
  // into ankle targets (and undoes squash, so a planted foot never moves).
  function Poser(key, wear) {
    const K = CAST[key].K, so = K.sole ?? 0.5, Lg = K.thigh + K.shin, ls = Lg / 18.8, B = K.body, ao = K.armOut || 0;
    const hw = B.type === "stick" ? 4 : B.type === "dress" ? B.hw + 4.5 : B.hw * 1.08;
    const holdItem = wear.hold ? wear.hold.item : null;
    const toSk = (p) => Object.assign({}, p, { fLy: -so - p.fLy, fRy: -so - p.fRy });
    const base = { px: 0, py: -(so + Lg * 0.985), lean: 0, tilt: 2, fLx: -3.6, fLy: 0, fRx: 3.6, fRy: 0, kL: -1, kR: 1, faL: 0, faR: 0, aLa: -33 - ao, aLe: 12, aRa: 33 + ao, aRe: -12, look: 0.35, lookY: 0, eye: 1, blink: 0, sq: 1, spin: 0, rise: 0, dx: 0, swish: 0, fx: 1, seated: 0, face: "smile" };
    { const sk = skeleton(K, toSk(base)), hy = sk.legs[0].hip[1]; base.py += -so - Lg * 0.996 - hy; }
    const hipH = Lg * 0.996;
    const S = { K, Lg, ls, hw, so, B, holdItem, base, toSk, hipH,
      head(p) { return skeleton(K, toSk(p)).headC; },
      sk(p) { return skeleton(K, toSk(p)); },
      // a hand on a target (character units, y down; the ground is at -so)
      reach(p, side, t, bend) { const r = reach(K, toSk(p), side, t, bend); if (side) { p.aRa = r.a; p.aRe = r.e; } else { p.aLa = r.a; p.aLe = r.e; } return p; },
      // a friend with a bill holds things lower, at its chest, so the hand never covers the bill
      hold(p) { if (!holdItem) return p; const t = holdItem === "balloon" ? [hw + 6, p.py - B.hh * 1.0] : K.face && K.face.bill ? [hw + 3.5, p.py - B.hh * 0.75] : [hw + 5, p.py - B.hh * 1.4 - (holdItem === "lollipop" ? 0 : 2)]; return S.reach(p, 1, t, 1); },
      // a friend holding something keeps that arm on it in every pose, unless a gag frees it (holdFree)
      stand(o = {}) { const p = Object.assign({}, base, o); return o.holdFree ? p : S.hold(p); },
      crouch(k, o = {}) { const p = Object.assign({}, base, { py: base.py + k * Lg }, o); return o.holdFree ? p : S.hold(p); },
      sit(sw = 0, o = {}) {
        const p = Object.assign({}, base, { seated: 1, py: B.type === "stick" ? -0.6 : -B.below, lean: -2, tilt: 5, kL: -1, kR: 1,
          fLx: -3.2 + sw * 1.4, fLy: -(Lg * 0.92 - B.below) - so + Math.max(0, sw) * 2.4, fRx: 3.2 + sw * 1.4, fRy: -(Lg * 0.92 - B.below) - so + Math.max(0, -sw) * 2.4,
          faL: 100 + sw * 12, faR: 70 + sw * 12, look: 0.15 }, o);
        const out = 3.6 + (K.sitOut || 0);
        if (o.aLa === undefined) S.reach(p, 0, [-hw - out, -1.6], -1);
        if (holdItem && !o.holdFree) S.hold(p); else if (o.aRa === undefined) S.reach(p, 1, [hw + out, -1.6], 1);
        return p; },
      // knocked onto its bottom on top of the ledge, legs stuck out in front along it (feet stay on the edge)
      plop(o = {}) {
        const p = Object.assign({}, base, { seated: 1, plop: 1, py: B.type === "stick" ? -0.6 : -B.below, lean: -8, tilt: 4, kL: 1, kR: 1,
          fLx: hw * 0.55 + Lg * 0.5, fLy: 0, fRx: hw * 0.55 + Lg * 0.66, fRy: 1.2, faL: -14, faR: -6, look: 0.15 }, o);
        // hands out low to the sides, propping it up
        if (o.aLa === undefined) Object.assign(p, { aLa: -62, aLe: -14 });
        if (holdItem && !o.holdFree) S.hold(p); else if (o.aRa === undefined) Object.assign(p, { aRa: 62, aRe: 14 });
        return p; },
    };
    // arm sets (angles: 0 hangs down, 90 points forward/out, 180 points up)
    S.ARM = {
      rest: { aLa: -33 - ao, aLe: 12, aRa: 33 + ao, aRe: -12 },
      up: { aLa: -150, aLe: 6, aRa: 150, aRe: -6 },
      V: { aLa: -132, aLe: -4, aRa: 132, aRe: 4 },
      out: { aLa: -96, aLe: -6, aRa: 96, aRe: 6 },
      flung: { aLa: -108, aLe: -18, aRa: 108, aRe: 18 },
      shrug: { aLa: -64, aLe: -62, aRa: 64, aRe: 62 },
      lowOut: { aLa: -55, aLe: -10, aRa: 55, aRe: 10 },
    };
    // raised arms are aimed beside the head (this friend's head and shoulders), so they never hide behind it
    { const h = S.head(base), rx = K.head.rx, ry = K.head.ry, aim = (tx, ty) => { const p = Object.assign({}, base); S.reach(p, 0, [h[0] - tx, h[1] + ty], 1); S.reach(p, 1, [h[0] + tx, h[1] + ty], -1); return { aLa: p.aLa, aLe: p.aLe, aRa: p.aRa, aRe: p.aRe }; };
      S.ARM.up = aim(rx + 4.5, -ry * 0.55); S.ARM.V = aim(rx + 8.5, -ry * 0.25); S.ARM.flung = aim(rx + 10, ry * 0.45); S.UP = Object.assign({}, S.ARM.up); S.VV = Object.assign({}, S.ARM.V); }
    // hands on hips, elbows out
    { const sk = S.sk(base), y = B.type === "stick" ? sk.bb[1] - 2.5 : sk.bc[1] + B.hh * 0.22, bw = B.type === "stick" ? 4.2 : B.type === "dress" ? lerp(B.tw, B.hw, 0.61) + 0.9 : B.hw * (1 + (B.pear || 0) * 0.22) * 0.97 + 0.8, p = Object.assign({}, base);
      S.reach(p, 0, [sk.bc[0] - bw, y], -1); S.reach(p, 1, [sk.bc[0] + bw, y], 1); S.ARM.hips = { aLa: p.aLa, aLe: p.aLe, aRa: p.aRa, aRe: p.aRe }; S.HIPS = Object.assign({}, S.ARM.hips); }
    // a friend holding something keeps it up: arm sets move only the free (left) arm
    if (holdItem) for (const k of Object.keys(S.ARM)) { delete S.ARM[k].aRa; delete S.ARM[k].aRe; }
    return S;
  }

  // ---------- walking: feet planted in the world ----------
  // Screen-space feet A (left) and B (right). n steps (even) from xa to xb (px) between beats b0 and b1;
  // each step swings the trailing foot past the planted one. The pelvis sits between the feet and dips
  // when they are apart (it can't reach), which gives the walk its bob.
  function walkPlan(xa, xb, n, U, stance = 3.6) {
    const s = Math.sign(xb - xa) || 1, sw = stance * U;
    const p = [xa - s * sw, xa + s * sw]; const last = [xb - s * sw, xb + s * sw];
    for (let j = 2; j <= n + 1; j++) p.push(j >= n ? last[j - n] : lerp(p[1], last[0], (j - 1) / (n - 1)));
    return { s, p, n };
  }
  // returns { x (root px), a: [x, lift] screen-left foot, b: [x, lift] screen-right foot, spread }
  function walkAt(plan, u, liftU, U, straightLg) {
    const { s, p, n } = plan; u = clamp(u); const k = Math.min(n - 1, Math.floor(u * n)), f = u * n - k; // step k, phase f
    // foot that moved at step j started at p[j] and lands at p[j+2]
    const feet = {}; // by plant-chain parity: chain 0 (trailing foot at start), chain 1
    for (const c of [0, 1]) {
      // last completed step for this chain: steps c, c+2, ... ; the current step k moves chain (k % 2)
      let pos;
      if (k % 2 === c) { const a = p[k], b = p[k + 2], e = ss(f); pos = [lerp(a, b, e), f]; }
      else { const done = k - 1 >= 0 && (k - 1) % 2 === c ? k - 1 : k - 2; pos = [done >= 0 ? p[done + 2] : p[c], -1]; }
      feet[c] = pos;
    }
    const x0 = feet[0][0], x1 = feet[1][0], x = (x0 + x1) / 2, spread = Math.abs(x0 - x1) / U / 2;
    const lift = (c) => { const ph = feet[c][1]; if (ph < 0) return 0; const dxh = Math.abs(feet[c][0] - x) / U;
      return straightLg ? Math.max(0, straightLg - Math.sqrt(Math.max(0, straightLg * straightLg - dxh * dxh))) + Math.sin(Math.PI * ph) * liftU * 0.35 : Math.sin(Math.PI * ph) * liftU; };
    // chain 0 is the trailing foot at the start: screen-left when walking right
    const left = s > 0 ? 0 : 1, right = 1 - left;
    return { x, a: [feet[left][0], lift(left)], b: [feet[right][0], lift(right)], spread, swingChain: k % 2, f, phase: k + ss(f) };
  }
  // pose for a walk: feet from the plan, pelvis height from the spread, arms swinging opposite
  function walkPose(S, w, rootX, U, dir, o = {}) {
    const reachL = S.Lg * 0.975, hip = Math.min(S.hipH, Math.sqrt(Math.max(1, reachL * reachL - w.spread * w.spread))), drop = S.hipH - hip;
    const loc = (ft) => (ft[0] - rootX) / U * dir; // forward-positive local x
    const L = dir > 0 ? w.a : w.b, R = dir > 0 ? w.b : w.a; // skeleton left leg is screen-left when facing right
    const sw = Math.cos(Math.PI * (w.phase ?? 0)) * (w.n === undefined ? 1 : 1);
    const p = S.stand(Object.assign({ fx: dir, lean: 4, tilt: 3, kL: 1, kR: 1, fLx: loc(L), fLy: L[1], fRx: loc(R), fRy: R[1], py: S.base.py + drop + 0.4 * S.ls,
      aLa: -44 - (S.K.armOut || 0) * 0.9 + sw * 13, aLe: 12, aRa: 44 + (S.K.armOut || 0) * 0.9 - sw * 13, aRe: -12, look: 0.8 }, o));
    if (S.K.straight) { p.kL = 0.55; p.kR = 0.55; }
    return p;
  }

  // ---------- clips ----------
  // A clip has len (beats) and at(b) -> { pose, x (root px), feet?, slide?, fx: [], acc: {}, hidden? }.
  // keyed clips: pose.dx (units, screen space) moves the root, and only when the feet are off the ground
  function keyed(A, len, ks, extra) {
    const x0 = A.x;
    const c = { len, keys: ks, at(b) { const pose = sample(ks, b); const r = { pose, x: x0 + (pose.dx || 0) * A.U, fx: [], acc: {} }; if (extra) extra(b, r); return r; } };
    const end = sample(ks, len); c.endX = x0 + (end.dx || 0) * A.U; c.endDir = Math.sign(end.fx) || A.dir; c.endSeated = end.seated > 0.5; c.endPose = end;
    return c;
  }
  const fxAge = (b, t0, dur) => (b >= t0 && b < t0 + dur ? (b - t0) / dur : -1);

  // a held pose that keeps breathing on the beat (the poster pose)
  function holdClip(A, len, pose, extra) {
    pose = Object.assign({}, pose, { dx: 0, spin: (pose.spin || 0) % 360 }); // the root is already where the last clip left it
    return keyed(A, len, [[0, pose, "io"], [len, pose, "io"]], (b, r) => { const k = 0.5 - 0.5 * Math.cos(TAU * b); r.pose.sq = (r.pose.sq || 1) * (1 + 0.012 * k); r.pose.py += k * 0.25; if (extra) extra(b, r); });
  }

  const G = {};
  // ---- fillers ----
  // short bits between gags, four beats each, so a friend is never just standing there
  const BITS = {
    wave: (S, d) => { const k = [[0, S.stand({ fx: d }), "io"]]; for (let i = 0; i < 6; i++) { const s2 = i % 2 ? 1 : -1; k.push([0.45 + i * 0.45, S.stand({ fx: d, look: 0, face: i % 2 ? "laugh" : "grin", rise: i % 2 ? 2.5 : 0.5, sq: i % 2 ? 1.06 : 0.96, lean: s2 * 8, tilt: -s2 * 8, aLa: S.UP.aLa + s2 * 18, aLe: s2 * 25, aRa: S.UP.aRa + s2 * 18, aRe: s2 * 25 }), "sine"]); } k.push([3.5, S.stand({ fx: d, face: "smile", look: 0 }), "io"], [4, S.stand({ fx: d }), "io"]); return k; },
    hops: (S, d) => [[0, S.stand({ fx: d }), "io"], [0.4, S.crouch(0.14, { fx: d, sq: 0.88 }), "io"], [0.7, S.stand({ fx: d, rise: 4.5, sq: 1.1, fLy: 2.5, fRy: 2.5, kL: 1, kR: 1, face: "grin" }), "out"], [1.0, S.crouch(0.12, { fx: d, sq: 0.88 }), "in2"], [1.3, S.stand({ fx: d, rise: 4.5, sq: 1.1, fLy: 2.5, fRy: 2.5, kL: 1, kR: 1, face: "grin" }), "out"], [1.6, S.crouch(0.18, { fx: d, sq: 0.84 }), "in2"], [2.1, S.stand({ fx: d, rise: 10, sq: 1.18, ...S.ARM.V, fLy: 5, fRy: 5, kL: 1, kR: 1, face: "laugh" }), "out"], [2.6, S.crouch(0.16, { fx: d, sq: 0.8 }), "in2"], [3.1, S.stand({ fx: d, sq: 1.04, face: "grin", ...S.ARM.V }), "back"], [4, S.stand({ fx: d }), "io"]],
    twirl: (S, d) => [[0, S.stand({ fx: d }), "io"], [0.4, S.crouch(0.14, { fx: d, sq: 0.88, ...S.ARM.lowOut }), "io"], [0.9, S.stand({ fx: -d, rise: 7, sq: 1.12, ...S.ARM.out, face: "laugh" }), "out"], [1.4, S.stand({ fx: d, rise: 6, sq: 1.1, ...S.ARM.out, face: "laugh" }), "io"], [1.8, S.crouch(0.16, { fx: d, sq: 0.82, ...S.ARM.lowOut, face: "grin" }), "in2"], [2.4, S.stand({ fx: d, sq: 1.04, ...S.ARM.V, face: "grin", look: 0, tilt: -8 }), "back"], [3.4, S.stand({ fx: d, ...S.ARM.V, face: "grin", look: 0, tilt: -6 }), "io"], [4, S.stand({ fx: d }), "io"]],
    kicks: (S, d) => { const k = [[0, S.stand({ fx: d }), "io"]]; for (let i = 0; i < 3; i++) { const R2 = i % 2 === 0; k.push([0.5 + i * 0.9, S.stand({ fx: d, rise: 1.5, [R2 ? "fRx" : "fLx"]: R2 ? 9 : -9, [R2 ? "fRy" : "fLy"]: 11 * S.ls, [R2 ? "kR" : "kL"]: R2 ? 1 : -1, lean: R2 ? -10 : 10, ...S.ARM.V, face: "laugh" }), "back"], [0.95 + i * 0.9, S.crouch(0.08, { fx: d, sq: 0.92 }), "in2"]); } k.push([4, S.stand({ fx: d }), "io"]); return k; },
    jig: (S, d) => { const k = [[0, S.stand({ fx: d }), "io"]]; for (let i = 0; i < 4; i++) { const s2 = i % 2 ? 1 : -1; k.push([i + 0.5, S.stand({ fx: d, rise: 2, px: s2 * 2.4, lean: s2 * 12, tilt: -s2 * 9, [s2 > 0 ? "fRy" : "fLy"]: 6, [s2 > 0 ? "fRx" : "fLx"]: s2 * 8, aLa: -60 + s2 * 18, aLe: -40, aRa: 60 + s2 * 18, aRe: 40, face: i === 3 ? "laugh" : "grin", look: s2 * 0.8 }), "back"]); } k.push([4, S.stand({ fx: d }), "io"]); return k; },
    peek: (S, d) => [[0, S.stand({ fx: d }), "io"], [0.8, S.stand({ fx: d, lean: 26, tilt: 14, lookY: 1, look: 1.2, fRx: 6.5, ...S.ARM.lowOut, face: "oh" }), "io"], [1.6, S.stand({ fx: d, lean: 30, tilt: 18, lookY: 1, look: 1.2, fRx: 6.5, ...S.ARM.lowOut, face: "oh" }), "sine"], [2.15, S.stand({ fx: d, lean: -6, tilt: -6, eye: 1.6, face: "shock", fRx: 3.6, ...S.ARM.flung, rise: 1.5, fLy: 1.2, fRy: 1.2 }), "out"], [2.6, S.stand({ fx: d, face: "worried", look: 0, tilt: 4 }), "io"], [3.4, S.stand({ fx: d, face: "smile", look: 0 }), "io"], [4, S.stand({ fx: d }), "io"]],
  };
  G.bits = (A, n) => { const S = A.S, d = A.dir, names = Object.keys(BITS), k = [], seq = [];
    let b = 0, i = (A.bitSeed = (A.bitSeed ?? A.i * 2 + (A.key || "").length) + 1);
    while (b + 4 <= n) { const nm = names[i++ % names.length]; seq.push([b, nm]); for (const [t, p, e] of BITS[nm](S, d)) if (!(t === 0 && k.length)) k.push([b + t, p, e]); b += 4; }
    // two or three beats left: a quick bit squeezed in, so the friend never stands about
    if (n - b >= 2) { const r = n - b; if (!k.length) k.push([b, S.stand({ fx: d }), "io"]);
      k.push([b + 0.4, S.crouch(0.14, { fx: d, sq: 0.9, face: "grin" }), "io"], [b + 0.9, S.stand({ fx: d, rise: 5, sq: 1.12, ...S.ARM.V, face: "laugh", look: 0 }), "out"], [b + 1.35, S.crouch(0.1, { fx: d, sq: 0.9 }), "in2"]);
      if (r >= 3) k.push([b + 1.85, S.stand({ fx: d, rise: 3, sq: 1.08, ...S.ARM.V, face: "laugh", look: 0 }), "out"], [b + 2.3, S.crouch(0.08, { fx: d, sq: 0.92 }), "in2"]); b = n; k.push([n, S.stand({ fx: d }), "io"]); }
    if (!k.length) k.push([0, S.stand({ fx: d }), "io"]); if (b < n) k.push([n, S.stand({ fx: d }), "io"]);
    return keyed(A, n, k); };

  // seated bits: big leg kicks, bouncing on the seat, a wave, leaning back with the feet up
  const SEATBITS = {
    kicks: (S, d) => { const k = [[0, S.sit(0, { fx: d }), "io"]]; for (let i = 0; i < 4; i++) { const sw = i % 2 ? -1 : 1, L0 = -(S.Lg * 0.92 - S.B.below) - S.so; k.push([0.5 + i * 0.75, S.sit(0, { fx: d, [sw > 0 ? "fRy" : "fLy"]: L0 + S.Lg * 0.7, [sw > 0 ? "fRx" : "fLx"]: sw * 9, lean: -6, tilt: sw * 8, face: "laugh", ...S.ARM.V }), "back"]); } k.push([4, S.sit(0, { fx: d }), "io"]); return k; },
    bounce: (S, d) => { const k = [[0, S.sit(0, { fx: d })]]; for (let i = 0; i < 3; i++) k.push([0.5 + i, S.sit(0, { fx: d, rise: 4, sq: 1.1, face: "grin", ...S.ARM.lowOut }), "out"], [1 + i, S.sit(0, { fx: d, sq: 0.84, face: "laugh" }), "in2"]); k.push([4, S.sit(0, { fx: d }), "io"]); return k; },
    wave: (S, d) => [[0, S.sit(0, { fx: d }), "io"], [0.5, S.sit(0, { fx: d, look: 0, face: "grin", aRa: 128, aRe: 30, tilt: -6 }), "back"], [1, S.sit(0, { fx: d, look: 0, face: "grin", aRa: 128, aRe: 75, tilt: -6 }), "sine"], [1.5, S.sit(0, { fx: d, look: 0, face: "grin", aRa: 128, aRe: 22, tilt: -6 }), "sine"], [2, S.sit(0, { fx: d, look: 0, face: "grin", aRa: 128, aRe: 75, tilt: -6 }), "sine"], [2.5, S.sit(0, { fx: d, look: 0, face: "grin", aRa: 128, aRe: 30 }), "sine"], [3.4, S.sit(0, { fx: d }), "io"], [4, S.sit(0, { fx: d }), "io"]],
    leanback: (S, d) => { const L0 = -(S.Lg * 0.92 - S.B.below) - S.so, up = (o) => S.sit(0, Object.assign({ fx: d, lean: -22, tilt: -10, fLy: L0 + S.Lg * 0.8, fRy: L0 + S.Lg * 0.8, fLx: -6, fRx: 6, face: "closed" }, o));
      return [[0, S.sit(0, { fx: d }), "io"], [0.8, up({}), "io"], [1.6, up({ fLx: -8, fRx: 8, face: "laugh" }), "sine"], [2.4, up({ fLx: -4, fRx: 4 }), "sine"], [3.2, S.sit(0, { fx: d, sq: 0.9, face: "grin" }), "in2"], [4, S.sit(0, { fx: d }), "io"]]; },
  };
  G["seat-bits"] = (A, n, o = {}) => { const S = A.S, d = A.dir, names = Object.keys(SEATBITS), k = []; let b = 0, i = (A.bitSeed = (A.bitSeed ?? A.i * 2) + 1);
    while (b + 4 <= n) { const nm = names[i++ % names.length]; for (const [t, p, e] of SEATBITS[nm](S, d)) if (!(t === 0 && k.length)) k.push([b + t, p, e]); b += 4; }
    if (n - b >= 2) { const r = n - b; if (!k.length) k.push([b, S.sit(0, { fx: d }), "io"]);
      k.push([b + 0.5, S.sit(0, { fx: d, rise: 4, sq: 1.1, face: "grin", ...S.ARM.lowOut }), "out"], [b + 1, S.sit(0, { fx: d, sq: 0.84, face: "laugh" }), "in2"]);
      if (r >= 3) k.push([b + 1.5, S.sit(0, { fx: d, rise: 4, sq: 1.1, face: "grin", ...S.ARM.lowOut }), "out"], [b + 2, S.sit(0, { fx: d, sq: 0.84, face: "laugh" }), "in2"]); b = n; k.push([n, S.sit(0, { fx: d }), "io"]); }
    if (!k.length) k.push([0, S.sit(0, { fx: d }), "io"]); if (b < n) k.push([n, S.sit(0, { fx: d }), "io"]);
    const c = keyed(A, n, k, o.extra); c.endSeated = true; return c; };

  // a stroll back toward the middle of the stage (adventure's filler), then a look around
  G.stroll = (A, n) => { const S = A.S, U = A.U, mid = (A.lo + A.hi) / 2, far = clamp((mid - A.x) / U, -28, 28);
    if (Math.abs(far) < 12 || n < 3) return G.bits(A, n);
    const walkLen = Math.min(n - 1, Math.max(2, Math.round(Math.abs(far) / 7))), to = A.x + far * U, w = G.walk(A, walkLen, to);
    const dir = Math.sign(far), rest = n - walkLen, A2 = Object.assign({}, A, { x: to, dir }), tail = G.bits(A2, rest); A.bitSeed = A2.bitSeed;
    const c = { len: n, at(b) { if (b < walkLen) return w.at(b); const r = tail.at(b - walkLen); r.x = to + ((r.pose.dx || 0) * U);
        const e = ss((b - walkLen) / 0.4); r.pose = blendTo(w.endPose, r.pose, e); return r; } };
    c.endX = to; c.endDir = dir; c.endSeated = false; c.endPose = c.at(n).pose; return c; };

  // the dance: a bar of four moves, varied each bar; every hit lands on a beat with a little overshoot
  G.groove = (A, n) => { const S = A.S, d = A.dir, ks = [];
    const bars = Math.ceil(n / 4);
    const H = S.HIPS, ls = S.ls;
    // the routine carries on where the last stretch of dancing stopped (a gag in between doesn't restart it)
    const from = A.grooveBar || 0; A.grooveBar = from + bars;
    for (let bar = 0; bar < bars; bar++) { const o = bar * 4, v = [3, 4, 5, 6, 0, 1, 2][(from + bar + (A.variant || 0)) % 7];
      if (v === 3) { // hands on hips: a knee bounce on every beat, the head bobbing, a heel flick, a wink
        for (let i = 0; i < 4; i++) { const s2 = i % 2 ? 1 : -1;
          ks.push([o + i, S.crouch(0.12, { fx: d, ...H, px: s2 * 1.8, lean: s2 * 6, tilt: -s2 * 12, sq: 0.93, face: i === 3 ? "wink" : "grin", look: i === 3 ? 0 : s2 * 0.5, [s2 > 0 ? "fRy" : "fLy"]: i === 2 ? 3 * ls : 0, [s2 > 0 ? "faR" : "faL"]: i === 2 ? -25 : 0 }), "back"]);
          ks.push([o + i + 0.5, S.stand({ fx: d, ...H, rise: 1.8, sq: 1.06, tilt: s2 * 4, fLy: 1.2 * ls, fRy: 1.2 * ls, kL: 1, kR: 1, face: "smile", look: 0.2 }), "out"]); }
      } else if (v === 4) { // arms out for balance on one leg, see-sawing, then the other leg with a little hop
        const bal = (side, k2, o2) => S.stand(Object.assign({ fx: d, aLa: -96 - k2 * 22, aLe: -6 + k2 * 10, aRa: 96 - k2 * 22, aRe: 6 + k2 * 10, lean: 9 * side, tilt: -k2 * 12, face: "oh", look: 0.4,
          [side > 0 ? "fLx" : "fRx"]: -9, [side > 0 ? "fLy" : "fRy"]: 7 * ls, [side > 0 ? "kL" : "kR"]: 1 }, o2)); // the standing foot stays where it is
        ks.push([o, bal(1, 1, { face: "oh" }), "back"], [o + 0.6, bal(1, -1, { face: "worried" }), "sine"], [o + 1.2, bal(1, 0.8, { face: "grin" }), "sine"],
          [o + 1.75, S.stand({ fx: d, rise: 3.5, sq: 1.08, ...S.ARM.out, fLy: 2 * ls, fRy: 2 * ls, kL: 1, kR: 1, face: "grin" }), "out"],
          [o + 2, bal(-1, -1, { face: "oh", look: 0 }), "in2"], [o + 2.6, bal(-1, 1, { face: "grin", look: 0 }), "sine"], [o + 3.2, bal(-1, -0.6, { face: "laugh", look: 0 }), "sine"],
          [o + 3.6, S.crouch(0.08, { fx: d, ...S.ARM.lowOut, sq: 0.93, face: "grin" }), "io"]);
      } else if (v === 5) { // a kick, a hop, the other kick, a big hop
        const kick = (R2) => S.stand({ fx: d, rise: 1.2, [R2 ? "fRx" : "fLx"]: 10.5, [R2 ? "fRy" : "fLy"]: 10 * ls, [R2 ? "kR" : "kL"]: R2 ? 1 : -1, lean: -9, tilt: -6, aLa: -120, aLe: -20, aRa: 70, aRe: 60, face: "laugh", look: 0.3 });
        const hop = (big) => S.stand({ fx: d, rise: big ? 9 : 5, sq: big ? 1.14 : 1.08, fLy: (big ? 4 : 3) * ls, fRy: (big ? 4 : 3) * ls, kL: 1, kR: 1, ...(big ? S.ARM.V : S.ARM.out), face: big ? "laugh" : "grin", look: 0 });
        const land = (k2) => S.crouch(k2, { fx: d, sq: 0.88, ...S.ARM.lowOut, face: "grin" });
        ks.push([o, kick(true), "back"], [o + 0.5, land(0.1), "in2"], [o + 1, hop(false), "out"], [o + 1.5, land(0.12), "in2"],
          [o + 2, kick(false), "back"], [o + 2.5, land(0.1), "in2"], [o + 3, hop(true), "out"], [o + 3.5, land(0.16), "in2"]);
      } else if (v === 6) { // a hand on the hip, a big wave at the camera, a wink
        // the waving arm is raised out to the side and the forearm swings from upright to out
        const wv = (k2, o2) => S.stand(Object.assign({ fx: d, aLa: H.aLa, aLe: H.aLe, aRa: k2 > 0 ? 104 : 112, aRe: k2 > 0 ? 72 : 16, tilt: -6 * k2, face: "grin", look: 0 }, o2));
        ks.push([o, wv(1, { rise: 1 }), "back"], [o + 0.5, wv(-1, { sq: 0.97 }), "sine"], [o + 1, wv(1, { rise: 1 }), "sine"], [o + 1.5, wv(-1, { sq: 0.97 }), "sine"],
          [o + 2, wv(1, { face: "wink", tilt: -12, lean: -4, rise: 1.5, sq: 1.04 }), "back"], [o + 2.6, wv(0.2, { face: "wink", tilt: -10, lean: -3 }), "io"],
          [o + 3, S.crouch(0.08, { fx: d, ...H, face: "grin", look: 0, sq: 0.94, tilt: 6 }), "back"], [o + 3.5, S.stand({ fx: d, ...H, face: "smile", rise: 1, sq: 1.03 }), "out"]);
      } else if (v === 0) { // side bounce, side bounce, kick, kick
        ks.push([o, S.crouch(0.07, { fx: d, lean: -7, tilt: -9, aLa: -78, aLe: -40, aRa: 46, aRe: 50, face: "grin", look: -0.3 }), "back"]);
        ks.push([o + 0.5, S.stand({ fx: d, sq: 1.03, tilt: 0 }), "io"]);
        ks.push([o + 1, S.crouch(0.07, { fx: d, lean: 7, tilt: 9, aLa: -46, aLe: -50, aRa: 78, aRe: 40, face: "grin", look: 0.9 }), "back"]);
        ks.push([o + 1.5, S.stand({ fx: d, sq: 1.03 }), "io"]);
        ks.push([o + 2, S.stand({ fx: d, rise: 1.2, fRx: 7.5, fRy: 6 * S.ls, kR: -1, lean: -5, tilt: -6, aLa: -122, aLe: -14, aRa: 62, aRe: 50, face: "laugh" }), "back"]);
        ks.push([o + 2.5, S.crouch(0.05, { fx: d }), "io"]);
        ks.push([o + 3, S.stand({ fx: d, rise: 1.2, fLx: -7.5, fLy: 6 * S.ls, kL: 1, lean: 5, tilt: 6, aLa: -60, aLe: -50, aRa: 120, aRe: 20, face: "laugh" }), "back"]);
        ks.push([o + 3.5, S.crouch(0.05, { fx: d }), "io"]);
      } else if (v === 1) { // disco point up, down, up, spin-hop
        ks.push([o, S.crouch(0.04, { fx: d, lean: 6, tilt: 8, aRa: S.VV.aRa, aRe: S.VV.aRe, aLa: -48, aLe: 10, face: "grin", look: 1 }), "back"]);
        ks.push([o + 0.5, S.crouch(0.09, { fx: d, lean: -2, aRa: 64, aRe: 40, aLa: -46, aLe: 10 }), "io"]);
        ks.push([o + 1, S.crouch(0.04, { fx: d, lean: 6, tilt: 8, aRa: S.VV.aRa, aRe: S.VV.aRe, aLa: -48, aLe: 10, face: "grin", look: 1 }), "back"]);
        ks.push([o + 1.5, S.crouch(0.09, { fx: d, aRa: 64, aRe: 40, aLa: -46, aLe: 10 }), "io"]);
        ks.push([o + 2, S.crouch(0.04, { fx: d, lean: -6, tilt: -8, aLa: S.VV.aLa, aLe: S.VV.aLe, aRa: 48, aRe: -10, face: "grin", look: -0.4 }), "back"]);
        ks.push([o + 2.5, S.crouch(0.12, { fx: d, aLa: -64, aLe: -40, aRa: 48, aRe: -10 }), "io"]);
        ks.push([o + 3, S.stand({ fx: -d, rise: 3, sq: 1.06, ...S.ARM.V, face: "laugh" }), "out"]);
        ks.push([o + 3.5, S.crouch(0.08, { fx: d, sq: 0.95 }), "in"]);
      } else { // shoulder shimmy and a wiggle
        for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1;
          ks.push([o + i, S.crouch(0.05, { fx: d, px: s * 1.6, lean: s * 9, tilt: -s * 7, aLa: -70 + s * 30, aLe: -70, aRa: 70 + s * 30, aRe: 70, face: i === 3 ? "laugh" : "grin", look: s * 0.7 }), "back"]);
          ks.push([o + i + 0.5, S.stand({ fx: d, px: 0, sq: 1.02, aLa: -70, aLe: -60, aRa: 70, aRe: 60 }), "io"]); }
      }
    }
    const kept = ks.filter((k) => k[0] < n - 0.25); kept.push([n, S.stand({ fx: d }), "io"]);
    return keyed(A, n, kept, (b, r) => { r.notes = true; });
  };

  // ---- the gag library ----
  // a double-take at the camera
  G["double-take"] = (A) => { const S = A.S, d = A.dir, h = S.head(S.base);
    const scratch = S.reach(S.stand({ fx: d }), 0, [h[0] - S.K.head.rx - 1.5, h[1] - 3], -1);
    const away = (o) => S.stand(Object.assign({ fx: d, look: 1.3, lookY: -0.5, tilt: 7, face: "smug" }, o));
    return keyed(A, 8, [
      [0, S.stand({ fx: d }), "io"],
      [0.5, away({ rise: 1.5, fRy: 4 * S.ls, kR: 1, lean: 8, aLa: -70, aLe: -40, aRa: 70, aRe: 40 }), "out"], [1.0, away({ lean: -6, sq: 0.95 }), "in2"],
      [1.5, away({ rise: 1.5, fLy: 4 * S.ls, kL: -1, lean: -8, aLa: -70, aLe: -40, aRa: 70, aRe: 40, tilt: 10 }), "out"], [2.0, away({ lean: 6, sq: 0.95 }), "in2"],
      [2.5, S.stand({ fx: d, look: 0, tilt: 3, face: "smile" }), "out"],
      [2.8, S.stand({ fx: d, look: 0, tilt: 3, face: "smile" }), "hold"],
      [3.2, away({}), "io"],
      [3.75, S.crouch(0.08, { fx: d, look: 1.4, tilt: 9, sq: 0.95, lookY: -0.5, face: "smug" }), "io"],
      [4, S.stand({ fx: d, look: 0, tilt: -2, rise: 6, sq: 1.24, eye: 2.1, face: "shock", ...S.ARM.flung }), "back"],
      [4.45, S.stand({ fx: d, look: 0, tilt: -2, sq: 0.86, eye: 1.9, face: "shock", aLa: -100, aLe: -30, aRa: 100, aRe: 30 }), "in2"],
      [5.1, S.stand({ fx: d, look: 0, eye: 1.7, face: "shock", aLa: -95, aLe: -30, aRa: 95, aRe: 30 }), "io"],
      [5.45, Object.assign({}, scratch, { look: 0.2, tilt: -14, lean: -6, face: "grin", aRa: 140, aRe: 30 }), "back"],
      [5.8, Object.assign({}, scratch, { look: 0.2, tilt: 6, lean: 4, rise: 1.5, face: "grin", aRa: 140, aRe: 62 }), "io"],
      [6.15, Object.assign({}, scratch, { look: 0.2, tilt: -14, lean: -6, face: "grin", aRa: 140, aRe: 22 }), "io"],
      [6.6, away({ rise: 1.5, fRy: 4 * S.ls, kR: 1, lean: 8, aLa: -70, aLe: -40, aRa: 70, aRe: 40 }), "out"], [7.1, away({ lean: -6, sq: 0.95 }), "in2"],
      [7.6, away({ rise: 1.5, fLy: 4 * S.ls, kL: -1, lean: -8, aLa: -70, aLe: -40, aRa: 70, aRe: 40, tilt: 10 }), "out"],
      [8, S.stand({ fx: d }), "io"],
    ], (b, r) => { const a = fxAge(b, 4, 1.4); if (a >= 0) { r.fx.push({ k: "bang", at: "head", x: 0, y: S.K.head.ry + 9, age: a }); r.fx.push({ k: "burst", at: "head", r: S.K.head.rx + 5, age: clamp(a * 2.2) }); }
      const w = fxAge(b, 0.8, 1.4); if (w >= 0) r.fx.push({ k: "whistle", at: "head", age: w }); const w2 = fxAge(b, 6.6, 1.3); if (w2 >= 0) r.fx.push({ k: "whistle", at: "head", age: w2 }); }); };

  // slips on the ledge, windmills, catches itself, and checks nobody saw
  G.slip = (A) => { const S = A.S, d = A.dir, ls = S.ls;
    const flail = (ph) => ({ aLa: -125 + 35 * Math.sin(ph), aLe: -40 * Math.cos(ph), aRa: 125 + 35 * Math.sin(ph + Math.PI), aRe: 40 * Math.cos(ph + Math.PI) });
    const ks = [
      [0, S.stand({ fx: d }), "io"],
      [0.55, S.stand({ fx: d, look: 1.1, face: "smug", lean: 3 }), "io"],
      [1.0, S.crouch(0.16, { fx: d, fRx: 12, kR: 1, lean: -18, tilt: -10, ...S.ARM.flung, eye: 1.6, face: "shock", slideOk: 1 }), "out"],
      [1.3, S.stand({ fx: d, rise: 2.5, fRx: 9, fRy: 9 * ls, kR: 1, lean: -28, tilt: -14, ...flail(0), eye: 1.6, face: "shock" }), "out"],
    ];
    for (let i = 1; i <= 9; i++) { const b = 1.3 + i * 0.25, ph = i * Math.PI / 2, wob = i % 2 ? 1 : -1;
      ks.push([b, S.stand({ fx: d, rise: 3 + (i % 2) * 2.6, fRx: 9 + wob * 4, fRy: (9 + wob * 3) * ls, kR: 1, fLy: (i % 2) * 2.4, lean: -26 + wob * 13, tilt: -12 - wob * 9, ...flail(ph), eye: 1.6, face: i > 6 ? "worried" : "shock" }), "sine"]); }
    ks.push([4.0, S.stand({ fx: d, lean: 9, tilt: 6, fRx: 3.6, kR: 1, ...S.ARM.out, eye: 1.7, face: "shock", sq: 0.94 }), "io"],
      [4.6, S.stand({ fx: d, lean: -2, tilt: -2, ...S.ARM.out, eye: 1.6, face: "shock" }), "io"],
      [5.0, S.stand({ fx: d, lean: 0, ...S.ARM.out, eye: 1.4, face: "flat" }), "io"],
      [5.35, S.crouch(0.16, { fx: d, look: -1.5, lean: -14, tilt: -12, face: "flat", aLa: -60, aLe: -70, aRa: 60, aRe: 70 }), "out"],
      [5.85, S.crouch(0.16, { fx: d, look: -1.5, lean: -16, tilt: -14, face: "flat", aLa: -60, aLe: -70, aRa: 60, aRe: 70 }), "sine"],
      [6.2, S.crouch(0.16, { fx: d, look: 1.6, lean: 14, tilt: 12, face: "flat", aLa: -60, aLe: -70, aRa: 60, aRe: 70 }), "out"],
      [6.6, S.crouch(0.16, { fx: d, look: 1.6, lean: 16, tilt: 14, face: "flat", aLa: -60, aLe: -70, aRa: 60, aRe: 70 }), "sine"],
      [7.0, S.stand({ fx: d, look: 0, tilt: 8, face: "smug" }), "io"],
      [7.5, S.stand({ fx: d, look: 0, tilt: -6, face: "smug", lean: 2 }), "io"],
      [8.0, S.stand({ fx: d, face: "smile" }), "io"]);
    return keyed(A, 8, ks, (b, r) => {
      r.slide = b >= 0.55 && b <= 1.05;
      if (b >= 0.6 && b < 1.3) r.fx.push({ k: "skid", x: 9, y: 0, age: (b - 0.6) / 0.7 });
      const a = fxAge(b, 1.3, 2.7); if (a >= 0) { r.fx.push({ k: "swoosh", at: "handL", age: a }); r.fx.push({ k: "swoosh", at: "handR", age: a, flip: true }); }
      const s = fxAge(b, 4.0, 1.0); if (s >= 0) r.fx.push({ k: "sweat", at: "head", age: s });
      const w = fxAge(b, 7.0, 1.0); if (w >= 0) r.fx.push({ k: "whistle", at: "head", age: w });
    }); };

  // the wind takes its hat; it runs after it, jumps and catches it on its head
  G["hat-chase"] = (A) => { const S = A.S, U = A.U, ls = S.ls;
    const fwd = A.dir > 0 ? A.room.right : A.room.left, c = fwd >= 30 ? A.dir : A.room.right >= A.room.left ? 1 : -1, room = (c > 0 ? A.room.right : A.room.left), run = clamp(room - 8, 0, 34), jumpDx = run > 6 ? 6 : 0, runDx = Math.max(0, run - jumpDx);
    const x0 = A.x, d0 = A.dir, n = 4, xr = x0 + c * runDx * U;
    const plan = walkPlan(x0, xr, n, U), liftU = S.Lg * 0.3;
    const reachUp = S.stand({ fx: c, ...S.ARM.up, lookY: -1, look: 0.4, eye: 1.6, face: "shock" });
    const ks = [
      [0, S.stand({ fx: d0 }), "io"],
      [0.4, S.stand({ fx: d0, lean: -c * d0 * 6, face: "squint", tilt: -4 }), "io"],
      [0.7, S.stand({ fx: d0, lean: -c * d0 * 9, face: "shock", eye: 1.4, lookY: -0.6 }), "out"],
      [1.0, S.stand({ fx: d0, ...S.ARM.up, lookY: -1, eye: 1.6, face: "shock", sq: 1.06 }), "back"],
      [1.5, Object.assign({}, reachUp, { fx: d0, look: 0.8 * c * d0 }), "io"],
      [1.85, S.stand({ fx: c, rise: 2.5, fLy: 1.5, fRy: 1.5, lean: 10, aLa: -60, aLe: -30, aRa: 120, aRe: 10, face: "worried", look: 1 }), "io"],
    ];
    const runEnd = 4.0;
    const jump = S.stand({ fx: c, rise: 13, sq: 1.14, lean: 6, ...S.ARM.up, lookY: -1, face: "shock", eye: 1.4, fLy: 3 * ls, fRy: 5 * ls, kL: 1, kR: 1, dx: c * (runDx + jumpDx * 0.6) });
    ks.push([runEnd, S.crouch(0.18, { fx: c, lean: 8, aLa: -40, aLe: -20, aRa: 40, aRe: 20, face: "worried", look: 0.8, lookY: -0.8, dx: c * runDx }), "io"],
      [4.6, jump, "out"],
      [4.85, Object.assign({}, jump, { rise: 13.6, sq: 1.02, face: "oh", eye: 1.6 }), "io"],
      [5.35, S.crouch(0.22, { fx: c, sq: 0.76, aLa: -70, aLe: -20, aRa: 70, aRe: 20, face: "oh", eye: 1.5, dx: c * (runDx + jumpDx) }), "in"],
      [5.8, S.stand({ fx: c, sq: 1.03, face: "grin", look: 0, dx: c * (runDx + jumpDx) }), "back"]);
    const hand = S.stand({ fx: c, dx: c * (runDx + jumpDx) }), h = S.head(hand); S.reach(hand, 1, [h[0] + S.K.head.rx * 0.55, h[1] - S.K.head.ry * 0.95], 1);
    ks.push([6.3, Object.assign({}, hand, { face: "smile", look: 0, tilt: -6 }), "io"],
      [6.9, Object.assign({}, hand, { face: "smug", look: 0, tilt: 4 }), "io"],
      [7.25, S.stand({ fx: c, rise: 4, sq: 1.1, ...S.ARM.V, face: "laugh", look: 0, dx: c * (runDx + jumpDx), tilt: -6 }), "out"], [7.6, S.crouch(0.1, { fx: c, sq: 0.9, face: "grin", dx: c * (runDx + jumpDx) }), "in2"],
      [8, S.stand({ fx: c, face: "smile", dx: c * (runDx + jumpDx) }), "io"]);
    const clip = keyed(A, 8, ks, (b, r) => {
      if (b >= 2 && b < runEnd) { const w = walkAt(plan, (b - 2) / (runEnd - 2), liftU, U, S.K.straight ? S.Lg * 0.98 : 0);
        const wp = walkPose(S, w, w.x, U, c, { lean: 12, aLa: -62 + Math.cos(Math.PI * w.phase) * 22, aLe: -40, aRa: 128, aRe: 5 + Math.cos(Math.PI * w.phase) * 10, look: 1.1, lookY: -0.7, face: "worried" });
        const e = Math.min(ss((b - 2) / 0.35), ss((runEnd - b) / 0.35)); const keep = r.pose; r.pose = blendTo(keep, wp, e);
        for (const k of ["fLx", "fLy", "fRx", "fRy"]) r.pose[k] = wp[k]; r.pose.dx = (w.x - x0) / U; r.x = w.x; r.feet = { a: w.a, b: w.b }; }
      const a = fxAge(b, 0, 1.8); if (a >= 0) r.fx.push({ k: "wind", dir: c, age: a, y: S.Lg + 30 });
      const k = fxAge(b, 5.35, 0.8); if (k >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: k });
      if (b >= 0.62 && b < 4.85) r.acc.hatOff = true;
      const g = fxAge(b, 1.0, 1.2); if (g >= 0) r.fx.push({ k: "bang", at: "head", x: 0, y: S.K.head.ry + 9, age: g });
      // the hat's own flight: up and away with the wind, then down onto the head at the jump's top
      r.acc.hat = b < 0.62 ? null : b < 4.85 ? null : b < 5.8 ? { rot: lerp(16, 12, clamp((b - 4.85) / 0.95)), off: [1, -1.2] } : b < 6.9 ? { rot: lerp(12, 0, ss((b - 6.3) / 0.6)), off: [lerp(1, 0, ss((b - 6.3) / 0.6)), lerp(-1.2, 0, ss((b - 6.3) / 0.6))] } : null;
    });
    // the flight path: from the head at 0.62 to the head at the jump's top (4.85), in world px
    const at = (b) => { const r = clip.at(b), hc = S.head(r.pose); return { x: r.x + hc[0] * U * (Math.sign(r.pose.fx) || 1), up: (-hc[1] - S.so + r.pose.rise) * U * (r.pose.sq || 1), sq: r.pose.sq }; };
    // up and well ahead of where it will be caught, then fluttering back down onto the head at the jump's top
    const top = ((A.headroom ?? 200) - S.K.head.ry * 2.2) * U, p0 = at(0.62), p1 = at(4.85), c1 = { x: p0.x + c * (run * 0.55 + 14) * U, up: Math.min(top * 1.25, p0.up + 34 * U) }, c2 = { x: p1.x + c * 22 * U, up: Math.min(top * 1.2, p1.up + 30 * U) };
    clip.flight = { b0: 0.62, b1: 4.85, p0, p1, c1, c2, dir: c };
    clip.endX = x0 + c * (runDx + jumpDx) * U; clip.endDir = c;
    return clip; };

  // the umbrella blows inside out; a deadpan stare; a second gust pops it back
  G["umbrella-flip"] = (A) => { const S = A.S, d = A.dir, c = -d;
    const k = [
      [0, S.stand({ fx: d }), "io"],
      [0.5, S.stand({ fx: d, lean: 10, rise: 0.8, tilt: 4, face: "oh", lookY: -0.5 }), "io"],
      [1.0, S.stand({ fx: d, lean: -6, rise: 2.4, sq: 1.08, face: "shock", eye: 1.5, lookY: -1, aLa: -70, aLe: -30 }), "snap"],
      [1.5, S.stand({ fx: d, lean: -2, rise: 0, face: "oh", eye: 1.3, lookY: -1, look: 0.6 }), "in2"],
      [2.0, S.stand({ fx: d, look: 0.6, lookY: -1, face: "flat" }), "io"],
      [2.6, S.stand({ fx: d, look: 0, lookY: 0, face: "flat", tilt: 0 }), "io"],
      [3.5, S.stand({ fx: d, look: 0, face: "flat", tilt: 0 }), "hold"],
      [3.8, S.stand({ fx: d, look: 0, face: "flat", tilt: -6, py: S.base.py - 0.8, sq: 1.03, aLa: -64, aLe: -62 }), "back"],
      [4.2, S.stand({ fx: d, look: 0.4, lookY: -0.8, face: "worried" }), "io"],
    ];
    for (let i = 0; i < 4; i++) k.push([4.4 + i * 0.25, S.stand({ fx: d, look: 0.4, lookY: -0.8, face: "worried", rise: i % 2 ? 0 : 0.8, tilt: i % 2 ? 5 : -5 }), "io"]);
    k.push([5.4, S.stand({ fx: d, rise: 11, sq: 1.14, fLy: 3 * S.ls, fRy: 4 * S.ls, kL: 1, kR: 1, face: "oh", eye: 1.5, lookY: -1, aLa: -120, aLe: -20 }), "out"],
      [5.9, S.crouch(0.18, { fx: d, sq: 0.78, face: "oh", eye: 1.3 }), "in2"],
      [6.4, S.stand({ fx: d, sq: 1.02, face: "smug", tilt: 8, look: 0, aLa: -40, aLe: -95 }), "back"],
      [7.4, S.stand({ fx: d, face: "smug", tilt: 6, look: 0, aLa: -40, aLe: -95 }), "io"],
      [8, S.stand({ fx: d }), "io"]);
    return keyed(A, 8, k, (b, r) => {
      const o = b < 0.95 ? 1 : b < 1.15 ? lerp(1, -1.18, EZ.out((b - 0.95) / 0.2)) : b < 1.4 ? lerp(-1.18, -1, (b - 1.15) / 0.25) : b < 5.1 ? -1 : b < 5.3 ? lerp(-1, 1.2, EZ.out((b - 5.1) / 0.2)) : b < 5.6 ? lerp(1.2, 1, (b - 5.3) / 0.3) : 1;
      r.acc.umbOpen = o; r.acc.gust = b < 1.4 ? Math.sin(clamp(b / 1.4) * Math.PI) * c : b > 4.9 && b < 5.7 ? Math.sin(clamp((b - 4.9) / 0.8) * Math.PI) * -c : 0;
      const w = fxAge(b, 0, 1.6); if (w >= 0) r.fx.push({ k: "wind", dir: c, age: w, y: S.Lg + 40 });
      const w2 = fxAge(b, 4.8, 1.2); if (w2 >= 0) r.fx.push({ k: "wind", dir: -c, age: w2, y: S.Lg + 40 });
      if (b >= 2.6 && b < 3.9) r.fx.push({ k: "dots", at: "head", n: Math.min(3, Math.floor((b - 2.6) / 0.33) + 1) });
      const p = fxAge(b, 1.0, 0.6); if (p >= 0) r.fx.push({ k: "burst", at: "handR", y: 40, r: 16, age: p });
    }); };

  // the balloon lifts it onto tiptoe, then off the ground; it kicks, comes down, glares at the balloon
  G["balloon-lift"] = (A) => { const S = A.S, d = A.dir, ls = S.ls, hd = S.head(S.base);
    const up = (o) => S.stand(Object.assign({ fx: d, aRa: S.UP.aRa, aRe: S.UP.aRe, holdFree: 1 }, o));
    const k = [
      [0, S.stand({ fx: d }), "io"],
      [0.5, up({ faL: -20, faR: -20, face: "oh", lookY: -1, tilt: -4, look: 0.4 }), "io"],
      [1.0, up({ rise: 2, fLy: 1.5 * ls, fRy: 1.5 * ls, face: "shock", eye: 1.5, lookY: -1 }), "out"],
    ];
    for (let i = 0; i < 8; i++) { const b = 1.25 + i * 0.25, s = i % 2 ? 1 : -1;
      k.push([b, up({ rise: Math.min(20, 2 + i * 2.8), fLy: (4 + s * 3) * ls, fRy: (4 - s * 3) * ls, kL: 1, kR: 1, fLx: -3 + s * 2, fRx: 3 - s * 2, aLa: -100 + s * 35, aLe: -30, face: i > 3 ? "worried" : "shock", eye: 1.5, lookY: i > 3 ? 1 : -1, tilt: s * 5 }), "io"]); }
    k.push([3.6, up({ rise: 20, fLy: 3 * ls, fRy: 3 * ls, kL: 1, kR: 1, aLa: S.UP.aLa, aLe: S.UP.aLe, face: "worried", eye: 1.4, lookY: -1 }), "io"]); // both hands up on the string
    k.push([4.35, S.crouch(0.2, { fx: d, sq: 0.86, face: "oh", eye: 1.4, aRa: S.UP.aRa, aRe: S.UP.aRe, holdFree: 1 }), "sine"],
      [4.7, S.stand({ fx: d, lean: 8, face: "worried", aRa: S.UP.aRa, aRe: S.UP.aRe, holdFree: 1 }), "wob"],
      [5.0, S.stand({ fx: d, lean: 0, face: "flat", aRa: S.UP.aRa, aRe: S.UP.aRe, holdFree: 1 }), "io"]);
    const wipe = S.reach(S.stand({ fx: d, face: "flat", aRa: S.UP.aRa, aRe: S.UP.aRe, holdFree: 1 }), 0, [hd[0] - 3, hd[1] - S.K.head.ry * 0.55], -1);
    k.push([5.5, wipe, "io"], [5.9, Object.assign({}, wipe, { tilt: 4 }), "io"],
      [6.3, S.stand({ fx: d, face: "flat", lookY: -1, look: 0.6, aRa: S.UP.aRa, aRe: S.UP.aRe, aLa: S.VV.aLa, aLe: -10 }), "io"]);
    for (let i = 0; i < 3; i++) k.push([6.5 + i * 0.2, S.stand({ fx: d, face: "flat", lookY: -1, look: 0.6, aRa: S.UP.aRa, aRe: S.UP.aRe, aLa: S.VV.aLa, aLe: i % 2 ? -40 : -5 }), "io"]);
    k.push([7.4, S.stand({ fx: d, face: "grin", look: 0, tilt: -6 }), "io"], [8, S.stand({ fx: d }), "io"]);
    return keyed(A, 8, k, (b, r) => {
      r.acc.pull = b < 0.4 ? 0 : b < 1 ? (b - 0.4) / 0.6 : b < 3.6 ? 1 : b < 4.35 ? 1 - (b - 3.6) / 0.75 : 0;
      const s = fxAge(b, 5.3, 1.0); if (s >= 0) r.fx.push({ k: "sweat", at: "head", age: s });
      const l = fxAge(b, 4.35, 0.8); if (l >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: l });
    }); };

  // a sneeze that knocks it back a step
  G.sneeze = (A) => { const S = A.S, d = A.dir, hd = S.head(S.base), back = -d * 10;
    const k = [
      [0, S.stand({ fx: d }), "io"],
      [0.5, S.stand({ fx: d, lookY: -0.5, face: "oh", eye: 0.9, sq: 1.03, tilt: -3 }), "back"],
      [1.0, S.stand({ fx: d, lookY: -0.6, face: "oh", sq: 1.0 }), "io"],
      [1.25, S.stand({ fx: d, lookY: -0.9, face: "oh", sq: 1.06, rise: 0.6, lean: -5, aLa: -50, aLe: 20, aRa: 50, aRe: -20 }), "back"],
      [1.75, S.stand({ fx: d, lookY: -1, face: "sneeze", sq: 1.11, rise: 1.2, lean: -11, aLa: -56, aLe: 24, aRa: 56, aRe: -24 }), "io"],
      [2.0, S.stand({ fx: d, lookY: 0.6, face: "sneeze", sq: 0.86, lean: 22, tilt: 12, aLa: -58, aLe: -30, aRa: 58, aRe: 30 }), "out"],
      [2.4, S.stand({ fx: d, rise: 7.5, lean: -18, tilt: -10, sq: 1.08, fLy: 3 * S.ls, fRy: 4 * S.ls, kL: 1, kR: 1, face: "shock", eye: 1.4, ...S.ARM.flung, dx: back * 0.6 }), "out"],
      [2.8, S.crouch(0.18, { fx: d, sq: 0.8, face: "flat", eye: 1.2, dx: back, lean: -4 }), "in2"],
      [3.3, S.stand({ fx: d, face: "flat", tilt: 10, dx: back }), "back"],
      [3.6, S.stand({ fx: d, face: "flat", blink: 1, tilt: 6, dx: back }), "io"],
      [3.8, S.stand({ fx: d, face: "flat", tilt: 6, dx: back }), "io"],
      [4.1, S.stand({ fx: d, face: "squint", tilt: -18, lean: -10, dx: back, ...S.ARM.out }), "sine"], [4.4, S.stand({ fx: d, face: "squint", tilt: 18, lean: 10, dx: back, ...S.ARM.out }), "sine"],
      [4.7, S.stand({ fx: d, face: "squint", tilt: -14, lean: -8, dx: back, ...S.ARM.out }), "sine"], [5.0, S.stand({ fx: d, face: "squint", tilt: 10, lean: 6, dx: back, ...S.ARM.out }), "sine"],
      [5.3, S.crouch(0.14, { fx: d, face: "flat", sq: 0.88, dx: back, blink: 1 }), "io"],
      [5.7, S.stand({ fx: d, face: "laugh", look: 0, rise: 5, sq: 1.14, ...S.ARM.V, dx: back }), "out"],
      [6.1, S.crouch(0.12, { fx: d, face: "grin", look: 0, sq: 0.88, dx: back }), "in2"],
      [6.5, S.stand({ fx: d, face: "laugh", look: 0, rise: 3, sq: 1.08, ...S.ARM.V, dx: back }), "out"],
      [6.9, S.crouch(0.08, { fx: d, face: "grin", look: 0, sq: 0.92, dx: back }), "in2"],
      [7.4, S.stand({ fx: d, face: "grin", tilt: -6, look: 0, dx: back }), "io"],
      [8, S.stand({ fx: d, dx: back }), "io"],
    ];
    return keyed(A, 8, k, (b, r) => {
      const a = fxAge(b, 2.0, 0.9); if (a >= 0) { r.fx.push({ k: "spray", at: "head", age: a }); r.fx.push({ k: "burst", at: "head", r: S.K.head.rx + 4, age: clamp(a * 2) }); }
      const l = fxAge(b, 2.75, 0.7); if (l >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: l });
      // a hat pops up and lands crooked
      r.acc.hat = b < 2.0 ? null : b < 2.3 ? { off: [0, -6 * EZ.out((b - 2) / 0.3)], rot: 28 * EZ.out((b - 2) / 0.3) } : b < 2.75 ? { off: [lerp(0, 1.4, (b - 2.3) / 0.45), lerp(-6, -0.6, EZ.in2((b - 2.3) / 0.45))], rot: lerp(28, 14, (b - 2.3) / 0.45) } : b < 6.3 ? { off: [1.4, -0.6], rot: 14 } : b < 7 ? { off: [lerp(1.4, 0, ss((b - 6.3) / 0.7)), lerp(-0.6, 0, ss((b - 6.3) / 0.7))], rot: lerp(14, 0, ss((b - 6.3) / 0.7)) } : null;
    }); };

  // a big stretch and a yawn (standing, or seated)
  G["stretch-yawn"] = (A) => { const S = A.S, d = A.dir, sat = A.seated, P = (o) => (sat ? S.sit(0, Object.assign({ fx: d }, o)) : S.stand(Object.assign({ fx: d }, o)));
    const rub = (() => { const p = P({ face: "squint" }), h = S.head(p); return S.reach(p, 1, [h[0] + 4.6, h[1] + 0.6], 1); })();
    const k = [
      [0, P({}), "io"],
      [0.5, P({ face: "smile", sq: 0.97, aLa: -60, aLe: 30, aRa: 60, aRe: -30 }), "io"],
      [1.6, P({ ...S.VV, sq: 1.12, rise: sat ? 0 : 1.6, lean: -4, tilt: -6, face: "yawn", lookY: -0.4 }), "io"],
      [2.6, P({ ...S.UP, sq: 1.14, rise: sat ? 0 : 1.8, lean: -5, tilt: -8, face: "yawn", lookY: -0.5 }), "lin"],
      [3.0, P({ ...S.ARM.lowOut, sq: 0.9, rise: 0, tilt: 4, face: "sleep" }), "in"],
      [3.35, P({ aLa: -44, aLe: 6, aRa: 44, aRe: -6, sq: 1.0, tilt: 2, face: "sleep" }), "back"],
      [3.9, rub, "io"], [4.2, Object.assign({}, rub, { tilt: 4 }), "io"], [4.5, Object.assign({}, rub, { tilt: -2 }), "io"],
      [5.0, P({ face: "smile", blink: 1 }), "io"], [5.15, P({ face: "smile" }), "io"],
      [6.0, P({ face: "smile", lean: 4, tilt: 6 }), "sine"], [7.0, P({ face: "smile", lean: -3, tilt: -4 }), "sine"],
      [8, P({}), "io"],
    ];
    return keyed(A, 8, k, (b, r) => { const z = fxAge(b, 3.2, 1.6); if (z >= 0) r.fx.push({ k: "zzz", at: "head", age: z, n: 1 });
      if (sat) r.swing = true; }); };

  // trips over its own feet into a roll, pops up into a ta-da as if it meant it
  G["trip-roll"] = (A) => { const S = A.S, U = A.U, ls = S.ls;
    const fwd = A.dir > 0 ? A.room.right : A.room.left, c = fwd >= 26 ? A.dir : A.room.right >= A.room.left ? 1 : -1, room = c > 0 ? A.room.right : A.room.left;
    const walkD = clamp(room - 34, 0, 10), rollD = clamp(room - walkD - 8, 6, 26);
    const plan = walkPlan(A.x, A.x + c * walkD * U, 2, U), liftU = S.Lg * 0.22;
    const hd = S.head(S.base);
    const tuck = (spin, o) => S.crouch(0.42, Object.assign({ fx: c, spin, fLy: 7 * ls, fRy: 7 * ls, kL: 1, kR: 1, aLa: -70, aLe: 80, aRa: 70, aRe: -80, face: "squint", lean: 20, dx: c * walkD }, o));
    const k = [
      [0, S.stand({ fx: c, face: "smug" }), "io"],
      [1.5, S.stand({ fx: c, face: "smug", look: 1, dx: c * walkD }), "io"],
      [1.75, S.stand({ fx: c, lean: 32, tilt: 16, fRx: 7, fRy: 4 * ls, kR: 1, aLa: S.UP.aLa, aLe: -30, aRa: 115, aRe: 25, eye: 1.7, face: "shock", dx: c * walkD }), "out"],
      [2.0, tuck(0, { lean: 40, face: "shock", eye: 1.5 }), "in2"],
      [2.5, tuck(180, { dx: c * (walkD + rollD * 0.5) }), "lin"],
      [3.0, tuck(360, { dx: c * (walkD + rollD) }), "lin"],
      [3.3, S.crouch(0.24, { fx: c, spin: 360, sq: 0.88, face: "squint", dx: c * (walkD + rollD), aLa: -60, aLe: -10, aRa: 60, aRe: 10 }), "out"],
      [3.7, S.stand({ fx: c, spin: 360, rise: 6, sq: 1.18, ...S.ARM.V, fRx: 8.5, fRy: 2.5 * ls, kR: 1, face: "grin", look: 0, tilt: -8, dx: c * (walkD + rollD) }), "back"],
      [4.0, S.stand({ fx: c, spin: 360, sq: 1.0, ...S.ARM.V, fRx: 8.5, fRy: 1.5 * ls, kR: 1, face: "grin", look: 0, tilt: -8, dx: c * (walkD + rollD) }), "in"],
      [5.0, S.stand({ fx: c, spin: 360, ...S.ARM.V, fRx: 8.5, fRy: 1.5 * ls, kR: 1, face: "grin", look: 0, tilt: -6, dx: c * (walkD + rollD) }), "io"],
      [5.6, S.stand({ fx: c, spin: 360, face: "smug", look: 0, lean: 38, tilt: 20, aLa: -40, aLe: 10, aRa: 100, aRe: 60, dx: c * (walkD + rollD) }), "io"],
      [6.3, S.stand({ fx: c, spin: 360, face: "smug", look: 0, lean: 42, tilt: 24, aLa: -40, aLe: 10, aRa: 150, aRe: 20, dx: c * (walkD + rollD) }), "sine"],
      [6.8, S.crouch(0.12, { fx: c, spin: 360, sq: 0.88, face: "grin", look: 0, dx: c * (walkD + rollD) }), "io"],
      [7.2, S.stand({ fx: c, spin: 360, rise: 5, sq: 1.12, ...S.ARM.V, face: "laugh", look: 0, dx: c * (walkD + rollD) }), "out"],
      [7.6, S.crouch(0.1, { fx: c, spin: 360, sq: 0.9, dx: c * (walkD + rollD) }), "in2"],
      [8, S.stand({ fx: c, spin: 360, dx: c * (walkD + rollD) }), "io"],
    ];
    const clip = keyed(A, 8, k, (b, r) => {
      if (b < 1.5 && walkD > 0.5) { const w = walkAt(plan, b / 1.5, liftU, U, S.K.straight ? S.Lg * 0.98 : 0), wp = walkPose(S, w, w.x, U, c, { face: "smug", look: 1 });
        const e = Math.min(ss(b / 0.3), ss((1.5 - b) / 0.3)); const keep = r.pose; r.pose = blendTo(keep, wp, e); for (const k of ["fLx", "fLy", "fRx", "fRy"]) r.pose[k] = wp[k]; r.pose.dx = (w.x - A.x) / U; r.x = w.x; r.feet = { a: w.a, b: w.b }; }
      r.roll = b >= 1.6 && b < 3.2;
      const s = fxAge(b, 3.7, 1.6); if (s >= 0) r.fx.push({ k: "sparkles", at: "head", age: s, r: 26 });
      const d2 = fxAge(b, 3.0, 0.7); if (d2 >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: d2 });
      if (b >= 2.0 && b < 3.0) r.fx.push({ k: "roll", age: (b - 2) });
    });
    clip.endX = A.x + c * (walkD + rollD) * U; clip.endDir = c; return clip; };

  // tiny victory dance; ends on a fist up (the poster pose when it closes a film)
  G.victory = (A, n = 4) => { const S = A.S, d = A.dir;
    const k = [];
    for (let i = 0; i < 4; i++) { const s = i % 2 ? -1 : 1;
      k.push([i, S.stand({ fx: d, rise: i === 2 ? 8 : 4.5, sq: i === 2 ? 1.14 : 1.08, px: s * 1.2, lean: s * 7, tilt: -s * 6, aLa: s > 0 ? -66 : S.UP.aLa, aLe: s > 0 ? -70 : S.UP.aLe, aRa: s > 0 ? S.UP.aRa : 66, aRe: s > 0 ? S.UP.aRe : 70, face: "laugh" }), "back"]);
      k.push([i + 0.5, S.crouch(0.12, { fx: d, sq: 0.88, px: 0, aLa: -66, aLe: -70, aRa: 66, aRe: 70, face: "grin" }), "in2"]); }
    k.push([4.0, S.stand({ fx: d, rise: 0, sq: 1.02, aRa: S.UP.aRa, aRe: S.UP.aRe, aLa: -52, aLe: -100, face: "grin", look: 0, tilt: -7 }), "back"]);
    if (n > 4) k.push([n, S.stand({ fx: d, aRa: S.UP.aRa, aRe: S.UP.aRe, aLa: -52, aLe: -100, face: "grin", look: 0, tilt: -7 }), "io"]);
    return keyed(A, n, k, (b, r) => { const s = fxAge(b, 0, 1.2); if (s >= 0) r.fx.push({ k: "sparkles", at: "head", age: s, r: 22 }); const s2 = fxAge(b, 4, 1.4); if (s2 >= 0) r.fx.push({ k: "sparkles", at: "head", age: s2, r: 28 });
      if (b > 4) { const ph = b - Math.floor(b); r.pose.sq *= 1 + 0.012 * (0.5 - 0.5 * Math.cos(TAU * ph)); } }); };

  // a dramatic finale: twirl, crouch, leap, land in a big pose on the beat and hold it
  G.finale = (A, n = 4) => { const S = A.S, d = A.dir, ls = S.ls;
    const big = S.stand({ fx: d, fLx: -7, fRx: 8.5, fRy: 0.8 * ls, kR: 1, aRa: S.UP.aRa, aRe: S.UP.aRe, aLa: -108, aLe: -18, lean: -4, tilt: -10, face: "grin", look: 0 });
    const k = [
      [0, S.stand({ fx: d }), "io"],
      [0.5, S.stand({ fx: -d, rise: 4, sq: 1.08, ...S.ARM.out, face: "smug", lean: 0 }), "out"],
      [1.0, S.stand({ fx: d, rise: 0.6, ...S.ARM.out, face: "smug" }), "out"],
      [1.35, S.crouch(0.2, { fx: d, sq: 0.9, aLa: -52, aLe: 10, aRa: 52, aRe: -10, face: "smug" }), "io"],
      [1.75, S.stand({ fx: d, rise: 11, sq: 1.2, ...S.ARM.up, fLy: 3 * ls, fRy: 3 * ls, face: "grin" }), "out"],
      [2.0, Object.assign({}, big, { sq: 0.8 }), "in2"],
      [2.35, Object.assign({}, big, { sq: 1.03 }), "sine"],
      [2.65, big, "io"],
      [n, big, "io"],
    ];
    return keyed(A, n, k.filter((x) => x[0] <= n), (b, r) => { r.slide = b > 0.2 && b < 1.1;
      const s = fxAge(b, 2.0, 1.6); if (s >= 0) r.fx.push({ k: "sparkles", at: "head", age: s, r: 30, n: 6 });
      if (b > 3.6) { const ph = (b - 3.6) % 2 / 2; r.fx.push({ k: "twinkle", at: "head", age: ph, r: 30 }); r.pose.sq *= 1 + 0.01 * Math.sin(TAU * (b - 2.6)); }
      const d0 = fxAge(b, 2.0, 0.7); if (d0 >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: d0 }); }); };

  // proud hands on hips (an adventure's last pose)
  G.proud = (A, n = 4) => { const S = A.S, d = A.dir, ls = S.ls;
    const p = S.stand({ fx: d, ...S.ARM.V, fRx: 8, fRy: 0.6 * ls, kR: 1, face: "grin", look: 0, tilt: -8, lean: -3 });
    if (S.holdItem) S.hold(p);
    return keyed(A, n, [[0, S.stand({ fx: d }), "io"], [0.6, S.crouch(0.12, { fx: d, sq: 0.93 }), "io"], [1.0, Object.assign({}, p, { sq: 1.06, rise: 1.5 }), "back"], [1.4, p, "in2"], [n, p, "io"]],
      (b, r) => { if (b > 1.4) r.pose.sq *= 1 + 0.012 * (0.5 - 0.5 * Math.cos(TAU * (b - 1.4))); const s2 = fxAge(b, 1.0, 1.6); if (s2 >= 0) r.fx.push({ k: "sparkles", at: "head", age: s2, r: 26, n: 5 });
        if (b > 3) r.fx.push({ k: "twinkle", at: "head", age: ((b - 3) % 2) / 2, r: 28, n: 3 }); }); };

  // goes to sit on the edge, misses, hangs on, scrambles up and checks nobody saw
  G["sit-miss"] = (A) => { const S = A.S, d = A.dir, ls = S.ls, hw = S.hw, B = S.B;
    const hang = (drop, o) => { const p = S.sit(0, Object.assign({ fx: d, rise: -drop, face: "shock", eye: 1.6, lookY: -0.4 }, o)); const gy = -S.so - drop * 0; // the ledge is drop units above the seat
      S.reach(p, 0, [-hw - 3.2, -drop - S.so * 0 - 0.4], -1); S.reach(p, 1, [hw + 3.2, -drop - 0.4], 1); return p; };
    const drop = Math.min(13, S.B.hh * 1.0 + 3);
    const k = [
      [0, S.stand({ fx: d, look: 0 }), "io"],
      [0.5, S.crouch(0.2, { fx: d, sq: 0.95, lookY: 0.6, aLa: -50, aLe: 10, aRa: 50, aRe: -10, face: "smile" }), "io"],
      [1.0, S.stand({ fx: d, rise: 3, sq: 1.05, fLy: 5 * ls, fRy: 5 * ls, kL: 1, kR: 1, ...S.ARM.lowOut, face: "smile" }), "out"],
      [1.5, hang(drop, { sq: 0.94 }), "in"],
      [1.8, hang(drop - 1.2, { sq: 1.02 }), "out"],
    ];
    for (let i = 0; i < 4; i++) { const s = i % 2 ? 1 : -1; k.push([2.0 + i * 0.25, hang(drop, { fLx: -3.2 + s * 3, fRx: 3.2 - s * 3, fLy: -(S.Lg * 0.92 - B.below) - S.so + (s > 0 ? 3 : 0) * ls, fRy: -(S.Lg * 0.92 - B.below) - S.so + (s < 0 ? 3 : 0) * ls, face: i > 1 ? "worried" : "shock", tilt: s * 4 }), "io"]); }
    k.push([3.1, hang(drop + 1.5, { face: "worried", sq: 0.96 }), "io"],
      [3.55, S.sit(0, { fx: d, rise: 4, sq: 1.05, lean: -6, fLy: -4 * ls, fRy: -4 * ls, face: "worried", eye: 1.3, ...S.ARM.lowOut }), "out"],
      [4.0, S.sit(0, { fx: d, sq: 0.88, face: "flat" }), "in"],
      [4.3, S.sit(0, { fx: d, sq: 1.03, face: "flat" }), "out"],
      [4.6, S.sit(0, { fx: d, face: "flat", look: -1.4 }), "io"], [5.0, S.sit(0, { fx: d, face: "flat", look: -1.4 }), "hold"],
      [5.35, S.sit(0, { fx: d, face: "flat", look: 1.5 }), "out"], [5.8, S.sit(0, { fx: d, face: "flat", look: 1.5 }), "hold"],
      [6.2, S.sit(0, { fx: d, face: "smug", look: 0, tilt: 8 }), "back"],
      [8, S.sit(0, { fx: d, face: "smile" }), "io"]);
    const c = keyed(A, 8, k, (b, r) => { const s = fxAge(b, 1.6, 1.4); if (s >= 0) r.fx.push({ k: "sweat", at: "head", age: s }); r.hang = b >= 1.4 && b < 3.7; if (b >= 6.2) r.swing = true; const z = fxAge(b, 4.0, 0.6); if (z >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: z }); });
    c.endSeated = true; return c; };

  // sits down on the edge (no fuss) and stands back up
  G["sit-down"] = (A) => { const S = A.S, d = A.dir, ls = S.ls;
    const c = keyed(A, 4, [
      [0, S.stand({ fx: d }), "io"],
      [0.6, S.crouch(0.2, { fx: d, sq: 0.95, lookY: 0.5, aLa: -50, aLe: 10, aRa: 50, aRe: -10 }), "io"],
      [1.1, S.stand({ fx: d, rise: 3, sq: 1.04, fLy: 5 * ls, fRy: 5 * ls, kL: 1, kR: 1, ...S.ARM.lowOut }), "out"],
      [1.6, S.sit(0, { fx: d, sq: 0.9, face: "grin" }), "in"],
      [2.0, S.sit(0, { fx: d, sq: 1.02, face: "smile" }), "out"],
      [4, S.sit(0, { fx: d }), "io"],
    ], (b, r) => { if (b > 2) r.swing = true; });
    c.endSeated = true; return c; };
  G["stand-up"] = (A, n = 2) => { const S = A.S, d = A.dir, ls = S.ls;
    const c = keyed(A, n, [[0, S.sit(0, { fx: d }), "io"], [n * 0.45, S.sit(0, { fx: d, lean: 6, aLa: -40, aLe: 10, aRa: 40, aRe: -10, sq: 0.95 }), "io"], [n * 0.75, S.stand({ fx: d, rise: 3, fLy: 3 * ls, fRy: 3 * ls, kL: 1, kR: 1, sq: 1.04 }), "out"], [n, S.stand({ fx: d }), "in"]]);
    c.endSeated = false; return c; };

  // seated: legs swing on the beat
  G.swing = (A, n) => (A.cup ? G["bath-bits"](A, n) : G["seat-bits"](A, n));
  // bits in a cup, four beats each: splashing with both arms, bobbing, a big two-armed wave, a happy wiggle
  const BATHBITS = {
    splash: (S, d) => { const p = (o) => S.sit(0, Object.assign({ fx: d, look: 0, face: "laugh" }, o)), k = [[0, S.sit(0, { fx: d }), "io"]];
      for (let i = 0; i < 6; i++) k.push([0.5 + i * 0.5, p(i % 2 ? { aLa: -45, aLe: -20, aRa: 45, aRe: 20, sq: 0.95 } : { aLa: -105, aLe: -30, aRa: 105, aRe: 30, rise: 2, sq: 1.06, face: i % 4 ? "grin" : "laugh" }), "sine"]);
      k.push([4, S.sit(0, { fx: d }), "io"]); return { k, free: [[0.2, 3.6]], splash: [1, 2, 3] }; },
    bob: (S, d) => { const k = [[0, S.sit(0, { fx: d }), "io"]]; for (let i = 0; i < 3; i++) k.push([0.5 + i, S.sit(0, { fx: d, rise: 4, sq: 1.1, face: "grin", look: 0 }), "out"], [1 + i, S.sit(0, { fx: d, rise: -3, sq: 0.9, face: "laugh", look: 0 }), "in2"]); k.push([4, S.sit(0, { fx: d }), "io"]); return { k, free: [], splash: [1, 2, 3] }; },
    wave: (S, d) => { const k = [[0, S.sit(0, { fx: d }), "io"]]; for (let i = 0; i < 6; i++) { const s2 = i % 2 ? 1 : -1; k.push([0.45 + i * 0.45, S.sit(0, { fx: d, look: 0, face: i % 2 ? "laugh" : "grin", rise: i % 2 ? 1.5 : 0, tilt: -s2 * 10, aLa: S.UP.aLa + s2 * 18, aLe: s2 * 25, aRa: S.UP.aRa + s2 * 18, aRe: s2 * 25 }), "sine"]); } k.push([3.5, S.sit(0, { fx: d, face: "smile", look: 0 }), "io"], [4, S.sit(0, { fx: d }), "io"]); return { k, free: [[0.15, 3.6]], splash: [] }; },
    wiggle: (S, d) => { const k = [[0, S.sit(0, { fx: d }), "io"]]; for (let i = 0; i < 6; i++) { const s2 = i % 2 ? 1 : -1; k.push([0.5 + i * 0.5, S.sit(0, { fx: d, look: 0, face: i % 2 ? "laugh" : "closed", tilt: s2 * 16, lean: s2 * 6, rise: 1 }), "sine"]); } k.push([4, S.sit(0, { fx: d }), "io"]); return { k, free: [], splash: [] }; },
  };
  G["bath-bits"] = (A, n) => { const S = A.S, d = A.dir, names = Object.keys(BATHBITS), k = [], free = [], spl = []; let b = 0, i = (A.bitSeed = (A.bitSeed ?? A.i * 2) + 1);
    // whole bits, and a half-speed one squeezed into a last stretch of two or three beats
    while (b + 2 <= n) { const sc = b + 4 <= n ? 1 : 0.5, r = BATHBITS[names[i++ % names.length]](S, d); for (const [t, p, e] of r.k) if (!(t === 0 && k.length)) k.push([b + t * sc, p, e]); for (const [f0, f1] of r.free) free.push([b + f0 * sc, b + f1 * sc]); for (const x of r.splash) spl.push(b + x * sc); b += 4 * sc; }
    if (!k.length) k.push([0, S.sit(0, { fx: d }), "io"]); if (b < n) k.push([n, S.sit(0, { fx: d }), "io"]);
    const c = keyed(A, n, k, (bb, r) => { r.bath = true; r.fx.push({ k: "ripple", age: bb % 1 });
      // the arms leave the rim (eased in and out) to splash and wave
      let f = 0; for (const [f0, f1] of free) f = Math.max(f, Math.min(clamp((bb - f0) / 0.35), clamp((f1 - bb) / 0.35))); r.free = EZ.io(f);
      for (const x of spl) { const a = fxAge(bb, x - 0.1, 0.6); if (a >= 0) r.fx.push({ k: "splash", age: a, small: true }); } });
    c.endSeated = true; return c; };

  // seated with chin on hand, a thought cloud with a heart beating on the beat
  G.dream = (A, n, o = {}) => G["seat-bits"](A, n, { extra: (b, r) => { if (o.cloud !== false) r.fx.push({ k: "cloud", at: "head", age: b, what: A.dream || "heart", pop: o.popIn === false ? 1 : clamp(b / 1.5) }); } });

  // the dream pops; it startles, little hearts rain down, one bonks it, it giggles
  G["dream-pop"] = (A) => { const S = A.S, d = A.dir, K = S.K;
    const lounge = (o) => S.sit(0, Object.assign({ fx: d, face: "closed", tilt: 10, lookY: -0.6, look: 0.6, lean: -5 }, o));
    const k = [
      [0, lounge({}), "io"], [0.75, lounge({ tilt: 10 }), "io"],
      [1.0, S.sit(0, { fx: d, face: "shock", eye: 1.7, sq: 1.08, lookY: -1, look: 0.6, ...S.ARM.flung }), "snap"],
      [1.8, S.sit(0, { fx: d, face: "oh", eye: 1.4, lookY: -1, look: 0.6, ...S.ARM.lowOut }), "io"],
      [2.5, S.sit(0, { fx: d, face: "oh", eye: 1.4, lookY: -1, look: 0.3, ...S.ARM.lowOut }), "io"],
      [2.75, S.sit(0, { fx: d, face: "squint", sq: 0.88, tilt: -6, ...S.ARM.lowOut }), "snap"],
      [3.3, S.sit(0, { fx: d, face: "laugh", sq: 1.03, tilt: 6, ...S.ARM.lowOut }), "io"], [3.6, S.sit(0, { fx: d, face: "laugh", sq: 0.98, tilt: -4, ...S.ARM.lowOut }), "io"], [3.9, S.sit(0, { fx: d, face: "laugh", sq: 1.02, tilt: 5, ...S.ARM.lowOut }), "io"],
      [4.7, lounge({ face: "smile" }), "io"], [8, lounge({}), "io"],
    ];
    const c = keyed(A, 8, k, (b, r) => {
      if (b < 1.0) r.fx.push({ k: "cloud", at: "head", age: b, what: A.dream || "heart", pop: 1 });
      const p = fxAge(b, 1.0, 0.5); if (p >= 0) r.fx.push({ k: "pop", at: "head", age: p });
      const h = fxAge(b, 1.0, 1.75); if (h >= 0) r.fx.push({ k: "rain", at: "head", age: h, what: A.dream || "heart" });
      if (b >= 2.75 && b < 4.2) r.fx.push({ k: "bonk", at: "head", age: (b - 2.75) / 1.45, what: A.dream || "heart" });
      if (b >= 5) r.fx.push({ k: "cloud", at: "head", age: b - 5, what: A.dream || "heart", pop: clamp((b - 5) / 1.5) });
    });
    c.endSeated = true; return c; };

  // nods off, jerks awake, tips over, catches itself, then sleeps (seated); the last pose is asleep
  G["nod-off"] = (A, n = 8) => { const S = A.S, d = A.dir, hw = S.hw;
    const sl = (o) => S.sit(0, Object.assign({ fx: d, face: "sleep" }, o));
    const k = [
      [0, S.sit(0, { fx: d }), "io"],
      [0.6, sl({ tilt: 3 }), "io"],
      [1.5, sl({ tilt: 16, lookY: 1, sq: 0.97, lean: 4 }), "io"],
      [2.0, S.sit(0, { fx: d, tilt: -3, eye: 1.6, face: "shock", sq: 1.06 }), "snap"],
      [2.5, S.sit(0, { fx: d, face: "flat", look: -1.2 }), "io"], [3.0, S.sit(0, { fx: d, face: "flat", look: 1.3 }), "io"],
      [3.4, sl({ tilt: 6 }), "io"],
      [4.6, sl({ tilt: 18, lean: 30, lookY: 0.6, aLa: -96, aLe: -24 }), "in2"],
    ];
    const catchP = S.sit(0, { fx: d, lean: 10, tilt: -4, eye: 1.6, face: "shock", aLa: -112, aLe: -22 }); S.reach(catchP, 1, [hw + 7, -0.6], 1);
    k.push([5.0, catchP, "snap"], [5.6, Object.assign({}, catchP, { face: "flat", look: 0 }), "io"],
      [6.2, S.sit(0, { fx: d, face: "smug", look: 0, lean: 0, tilt: 4 }), "io"],
      [7.0, sl({ tilt: 12, lean: 2 }), "io"], [n, sl({ tilt: 14, lean: 3 }), "io"]);
    const c = keyed(A, n, k, (b, r) => { const z = b >= 7 ? (b - 7) : -1; if (z >= 0) r.fx.push({ k: "zzz", at: "head", age: z, n: 3, loop: true }); const s = fxAge(b, 5.0, 1.0); if (s >= 0) r.fx.push({ k: "sweat", at: "head", age: s }); if (b > 7) r.pose.sq *= 1 + 0.015 * Math.sin(TAU * (b - 7) / 2); });
    c.endSeated = true; return c; };

  // ---- the cup: a bath ----
  G["bath-sneeze"] = (A) => { const S = A.S, d = A.dir, p = (o) => S.sit(0, Object.assign({ fx: d }, o));
    const k = [
      [0, p({ face: "closed" }), "io"],
      [0.5, p({ face: "oh", lookY: -0.6, sq: 1.03 }), "back"], [1.25, p({ face: "oh", lookY: -0.9, sq: 1.07, lean: -5 }), "back"],
      [1.75, p({ face: "sneeze", lookY: -1, sq: 1.1, lean: -9 }), "io"],
      [2.0, p({ face: "sneeze", sq: 0.9, lean: 16, rise: -6 }), "back"],
      [2.3, p({ face: "sneeze", rise: -42, sq: 1.0 }), "in"],
      [3.4, p({ face: "flat", rise: -42 }), "hold"],
      [3.8, p({ face: "flat", rise: 3, sq: 1.08 }), "out"],
      [4.15, p({ face: "flat", rise: 0, sq: 0.95 }), "in"],
      [4.5, p({ face: "flat", blink: 1 }), "io"], [4.65, p({ face: "flat" }), "io"],
      [5.6, p({ face: "flat", look: 0, tilt: -4 }), "io"],
      [6.3, p({ face: "grin", look: 0, tilt: 8 }), "back"],
      [8, p({ face: "closed", tilt: 6 }), "io"],
    ];
    const c = keyed(A, 8, k, (b, r) => { r.bath = true;
      const a = fxAge(b, 2.0, 0.8); if (a >= 0) r.fx.push({ k: "spray", at: "head", age: a });
      const s = fxAge(b, 2.15, 0.9); if (s >= 0) r.fx.push({ k: "splash", age: s });
      if (b >= 2.4 && b < 3.8) r.fx.push({ k: "bubbles", age: (b - 2.4) / 1.4 });
      const s2 = fxAge(b, 3.7, 0.8); if (s2 >= 0) r.fx.push({ k: "splash", age: s2, small: true });
      if (b >= 3.75) r.acc.foam = b < 7.1 ? clamp((b - 3.75) / 0.2) : clamp(1 - (b - 7.1) / 0.5); // the foam hat, then it melts away
      const pf = fxAge(b, 7.35, 0.6); if (pf >= 0) r.fx.push({ k: "sparkles", at: "head", age: pf, r: 14, n: 3 });
      if (b < 2.2 || b > 4.2) r.fx.push({ k: "ripple", age: b % 1 }); });
    c.endSeated = true; return c; };
  G["bath-nap"] = (A, n = 8) => { const S = A.S, d = A.dir, p = (o) => S.sit(0, Object.assign({ fx: d }, o));
    const k = [[0, p({ face: "closed", tilt: 6 }), "io"], [1.0, p({ face: "sleep", tilt: 12 }), "io"], [2.0, p({ face: "sleep", tilt: 18, rise: -5, lookY: 0.6 }), "io"],
      [2.5, p({ face: "shock", eye: 1.5, tilt: 2, rise: 0, sq: 1.06 }), "snap"], [3.2, p({ face: "flat", look: -1 }), "io"], [3.7, p({ face: "flat", look: 1.2 }), "io"],
      [4.5, p({ face: "sleep", tilt: 10 }), "io"], [6, p({ face: "sleep", tilt: 16, rise: -3 }), "io"], [n, p({ face: "sleep", tilt: 17, rise: -3.5 }), "io"]];
    const c = keyed(A, n, k, (b, r) => { r.bath = true; r.fx.push({ k: "ripple", age: b % 1 }); if (b >= 4.5) r.fx.push({ k: "zzz", at: "head", age: b - 4.5, n: 3, loop: true }); if (b > 1.6 && b < 2.5) r.fx.push({ k: "noseBubble", at: "head", age: (b - 1.6) / 0.9 }); });
    c.endSeated = true; return c; };

  // ---- the horizon: fishing for a star ----
  G["fish-wait"] = (A, n) => { const S = A.S, d = A.dir, P = (o) => S.sit(0, Object.assign({ fx: d, look: 0.7, tilt: 4 }, o));
    // one small thing a bar while it waits: a whistle, peering at the bobber, a look at the camera, a doze and a jolt
    const bits = [
      (o) => SEATBITS.kicks(S, d).map(([t, p, e]) => [o + t, Object.assign(p, { look: 0.7 }), e]),
      (o) => [[o, P({}), "io"], [o + 1.0, P({ lean: 32, tilt: 16, look: 1.2, lookY: 1, eye: 1.5, face: "oh" }), "io"], [o + 2.2, P({ lean: 36, tilt: 18, look: 1.2, lookY: 1, eye: 1.5, face: "flat" }), "sine"], [o + 2.6, P({ lean: -10, rise: 2, eye: 1.6, face: "shock", sq: 1.06 }), "out"], [o + 3.3, P({}), "io"]],
      (o) => SEATBITS.bounce(S, d).map(([t, p, e]) => [o + t, Object.assign(p, { look: 0.7 }), e || "io"]),
      (o) => [[o, P({}), "io"], [o + 0.9, P({ lean: -26, tilt: -12, face: "grin", rise: 2 }), "io"], [o + 1.5, P({ lean: 28, tilt: 14, sq: 0.86, face: "laugh" }), "snap"], [o + 2.4, P({ lean: 6, face: "smile" }), "io"], [o + 3.4, P({}), "io"]],
      (o) => [[o, P({}), "io"], [o + 1.0, P({ face: "sleep", tilt: 10 }), "io"], [o + 2.2, P({ face: "sleep", tilt: 22, lean: 24, lookY: 0.8 }), "io"], [o + 2.55, P({ face: "shock", eye: 1.8, tilt: -4, lean: -6, rise: 3, sq: 1.1 }), "out"], [o + 3.3, P({ face: "flat", look: 0 }), "io"]],
    ];
    const ks = []; let o = 0, i = (A.fishSeed = (A.fishSeed ?? 2) + 1); while (o + 4 <= n) { for (const kk of bits[i++ % bits.length](o)) if (!(kk[0] === o && ks.length)) ks.push(kk); o += 4; }
    if (!ks.length) ks.push([0, P({}), "io"]); ks.push([n, P({}), "io"]);
    const marks = []; { let o2 = 0, i2 = A.fishSeed; while (o2 + 4 <= n) { marks.push([o2, i2++ % bits.length]); o2 += 4; } }
    const c = keyed(A, n, ks.filter((k, idx, L) => !(k[0] === n && idx !== L.length - 1)), (b, r) => { const sw = Math.sin(b * Math.PI); r.pose.fLx += sw * 1.2; r.pose.fRx -= sw * 1.2; r.rod = { bend: 0, bob: Math.sin(b * Math.PI) * 0.5, line: 1 };
      { const m = marks.filter((x) => x[0] <= b).pop(); if (m && m[1] === 3) { const u = b - m[0]; // the recast: rod back over the shoulder, a whip forward, the line flies out again
          const lift = u < 0.9 ? EZ.io(u / 0.9) : u < 1.5 ? 1 - EZ.in2((u - 0.9) / 0.6) * 1.3 : u < 2.2 ? -0.3 + 0.3 * EZ.out((u - 1.5) / 0.7) : 0;
          r.rod = { bend: u > 1.4 && u < 1.8 ? 0.4 : 0, bob: 0, line: u < 0.4 || u > 1.5 ? 1 : 0, lift, cast: u > 1.5 && u < 2.4 ? (u - 1.5) / 0.9 : null };
          if (u > 1.3 && u < 2.0) r.fx.push({ k: "swoosh", at: "handR", age: (u - 1.3) / 0.7 }); const sp = fxAge(u, 2.3, 0.6); if (sp >= 0) r.fx.push({ k: "splashline", age: sp }); } }
      const m = marks.filter((x) => x[0] <= b).pop();
      if (m && m[1] === 4 && b - m[0] > 1.2 && b - m[0] < 2.4) r.fx.push({ k: "zzz", at: "head", age: (b - m[0] - 1.2) / 1.2, n: 1 }); });
    c.endSeated = true; return c; };
  // a nibble that turns out to be nothing: it leans in, yanks, the hook comes up empty; a deadpan "..."
  G["fish-nibble"] = (A) => { const S = A.S, d = A.dir;
    const k = [[0, S.sit(0, { fx: d, look: 0.7 }), "io"], [0.9, S.sit(0, { fx: d, look: 0.8, lean: 8, eye: 1.3, face: "oh" }), "io"], [1.6, S.sit(0, { fx: d, look: 0.9, lean: 18, tilt: 8, eye: 1.6, face: "oh" }), "io"],
      [2.0, S.sit(0, { fx: d, lean: -18, tilt: -8, sq: 1.08, eye: 1.5, face: "grin", aLa: S.VV.aLa, aLe: S.VV.aLe }), "back"],
      [2.6, S.sit(0, { fx: d, lean: -6, lookY: -1, look: 0.5, face: "oh", eye: 1.3 }), "io"], [3.2, S.sit(0, { fx: d, lean: -4, lookY: -1, look: 0.5, face: "flat" }), "io"],
      [4.4, S.sit(0, { fx: d, look: 0, lookY: 0, face: "flat", tilt: 0 }), "io"], [5.4, S.sit(0, { fx: d, look: 0, face: "flat", tilt: 0 }), "hold"],
      [5.8, S.sit(0, { fx: d, look: 0, face: "flat", tilt: -8, py: S.sit(0).py - 0.8, aLa: -64, aLe: -62 }), "back"], [6.6, S.sit(0, { fx: d, face: "smile", look: 0.7, tilt: 4 }), "io"], [8, S.sit(0, { fx: d, look: 0.7 }), "io"]];
    const c = keyed(A, 8, k, (b, r) => { const bend = b < 0.9 ? 0 : b < 1.9 ? (b - 0.9) * 0.4 : b < 2.1 ? 0.4 - (b - 1.9) * 2 : 0;
      r.rod = { bend, bob: b < 0.9 ? Math.sin(b * Math.PI) * 0.5 : 0, line: 1, tug: b >= 0.9 && b < 1.95, dip: b >= 0.9 && b < 1.95 };
      if (b >= 3.2 && b < 5.6) r.fx.push({ k: "dots", at: "head", n: Math.min(3, Math.floor((b - 3.2) / 0.4) + 1) });
      const s2 = fxAge(b, 2.0, 0.6); if (s2 >= 0) r.fx.push({ k: "splashline", age: s2 }); });
    c.endSeated = true; return c; };
  G["star-catch"] = (A, n = 8) => { const S = A.S, d = A.dir;
    const k = [[0, S.sit(0, { fx: d, look: 0.7 }), "io"], [1.0, S.sit(0, { fx: d, look: 0.8, lean: 6, eye: 1.3, face: "oh" }), "io"],
      [2.0, S.sit(0, { fx: d, lean: 30, tilt: 10, eye: 1.7, face: "shock", sq: 0.95, aLa: -130, aLe: -30 }), "snap"],
      [2.5, S.sit(0, { fx: d, lean: 24, tilt: 6, eye: 1.6, face: "worried", aLa: -60, aLe: -60 }), "io"], [3.0, S.sit(0, { fx: d, lean: 30, eye: 1.6, face: "worried", aLa: -150, aLe: -20 }), "io"],
      [3.5, S.sit(0, { fx: d, lean: -22, tilt: -10, eye: 1.4, face: "sneeze", sq: 1.06, aLa: -60, aLe: 20 }), "back"],
      [4.4, S.sit(0, { fx: d, lean: -6, eye: 1.5, face: "oh", lookY: -1, look: 0 }), "io"],
      [5.0, S.sit(0, { fx: d, sq: 0.86, face: "squint", tilt: -8 }), "snap"],
      [5.6, S.sit(0, { fx: d, sq: 1.0, face: "flat", tilt: 6 }), "io"]];
    const proud = S.sit(0, { fx: d, face: "grin", look: 0, tilt: -6 }), hd = S.head(proud); S.reach(proud, 0, [hd[0] - S.K.head.rx - 11, hd[1] - 3], 1); // the star held up and out, clear of the head
    k.push([6.3, proud, "back"], [n, proud, "io"]);
    const c = keyed(A, n, k, (b, r) => {
      const bend = b < 1 ? 0 : b < 2 ? (b - 1) * 0.3 : b < 3.5 ? 1 : b < 4 ? 1 - (b - 3.5) * 2 : 0;
      r.rod = { bend, bob: 0, line: b < 3.5 ? 1 : 0, tug: b >= 1 && b < 3.5 };
      if (b >= 3.5 && b < 5.0) r.fx.push({ k: "flystar", age: (b - 3.5) / 1.5 });
      if (b >= 5.0 && b < 6.3) { r.fx.push({ k: "heldstar", where: "head", age: (b - 5) }); r.fx.push({ k: "dizzy", at: "head", age: (b - 5) }); }
      if (b >= 6.3) { r.fx.push({ k: "heldstar", where: "handL", age: b - 6.3 }); r.fx.push({ k: "sparkles", at: "handL", y: 7, age: ((b - 6.3) % 1.6) / 1.6, r: 11, n: 3 }); }
      if (b >= 2 && b < 3.5) r.fx.push({ k: "splashline", age: (b - 2) / 1.5 }); });
    c.endSeated = true; return c; };

  // ---- two friends ----
  // they walk toward each other looking away, bump, land on their bottoms on the ledge, see stars, laugh, and high-five
  G.bump = (A, B) => { const mk = (X, side) => { const S = X.S, U = X.U, d = side; X.dir0 = X.dir; X.x0 = X.x; // side: +1 walks right (the left friend)
      const gap = (S.hw + 2.6) * U, meet = (A.x + B.x) / 2, xb = meet - side * gap, n = 4, plan = walkPlan(X.x, xb, n, U), liftU = S.Lg * 0.22;
      const back = -side * 11; // bounced back far enough that the legs, out in front, stay clear of the other friend
      const k = [
        [0, S.stand({ fx: X.dir0, look: -1.2, lookY: -0.6, tilt: -6, face: "smug" }), "io"],
        [3.0, S.stand({ fx: d, look: -1.2, lookY: -0.6, tilt: -6, face: "smug", dx: (xb - X.x) / U }), "io"],
        [3.25, S.stand({ fx: d, sq: 0.84, lean: -10, face: "shock", eye: 1.6, look: 0.4, dx: (xb - X.x) / U, ...S.ARM.flung }), "out"],
        [3.6, S.stand({ fx: d, rise: 5, sq: 1.04, lean: -16, fLy: 3 * S.ls, fRy: 4 * S.ls, kL: 1, kR: 1, face: "shock", eye: 1.5, dx: (xb - X.x) / U + back * 0.6, ...S.ARM.flung }), "out"],
        [3.9, S.plop({ fx: d, sq: 0.84, face: "squint", dx: (xb - X.x) / U + back, ...S.ARM.lowOut }), "in"],
        [4.3, S.plop({ fx: d, sq: 1.02, face: "squint", dx: (xb - X.x) / U + back, tilt: 8 }), "out"],
        [4.8, S.plop({ fx: d, face: "flat", dx: (xb - X.x) / U + back, tilt: -8 }), "sine"],
        [5.3, S.plop({ fx: d, face: "flat", dx: (xb - X.x) / U + back, tilt: 8 }), "sine"],
        [5.6, S.plop({ fx: d, face: "oh", eye: 1.3, look: 1.4, dx: (xb - X.x) / U + back, tilt: 0 }), "out"],
        [6.0, S.plop({ fx: d, face: "laugh", look: 1.4, sq: 1.03, dx: (xb - X.x) / U + back, tilt: 6 }), "io"],
        [6.3, S.plop({ fx: d, face: "laugh", look: 1.4, sq: 0.98, dx: (xb - X.x) / U + back, tilt: -3 }), "io"],
        [6.6, S.plop({ fx: d, face: "laugh", look: 1.4, sq: 1.03, dx: (xb - X.x) / U + back, tilt: 6 }), "io"],
        [7.0, S.stand({ fx: d, rise: 3, sq: 1.05, face: "grin", look: 1.2, dx: (xb - X.x) / U + back, fLy: 3 * S.ls, fRy: 3 * S.ls, kL: 1, kR: 1 }), "out"],
        [7.4, S.stand({ fx: d, face: "grin", look: 1.2, dx: (xb - X.x) / U + back }), "in"],
      ];
      // the high five: a step in, a jump, palms meet over the middle on the beat
      const hx = (meet - X.x) / U * side - back * side - (xb - X.x) / U * side; // the middle, in this friend's local units (forward)
      const hf = S.stand({ fx: d, rise: 4, sq: 1.06, face: "laugh", look: 1, dx: (xb - X.x) / U + back * 0.35, fLy: 2.5 * S.ls, fRy: 2.5 * S.ls, kL: 1, kR: 1 });
      const fwd = ((meet - (X.x + ((xb - X.x) / U + back * 0.35) * U)) / U) * side;
      S.reach(hf, 1, [fwd - 0.8, hf.py - S.B.hh * 2.6 - 6], 1);
      k.push([7.75, S.stand({ fx: d, face: "grin", look: 1, rise: 2, fLy: 1.5 * S.ls, fRy: 1.5 * S.ls, dx: (xb - X.x) / U + back * 0.35, sq: 1.03 }), "io"],
        [8.0, hf, "back"],
        [8.4, Object.assign({}, hf, { rise: 0, sq: 0.94 }), "in2"],
        [8.8, S.stand({ fx: d, aRa: 160, aRe: 8, aLa: -50, aLe: -95, face: "grin", look: 0, tilt: -6, dx: (xb - X.x) / U + back * 0.35 }), "back"],
        [12, S.stand({ fx: d, aRa: 160, aRe: 8, aLa: -50, aLe: -95, face: "grin", look: 0, tilt: -6, dx: (xb - X.x) / U + back * 0.35 }), "io"]);
      const c = keyed(X, 12, k, (b, r) => {
        if (b < 0.5 && X.dir0 !== d) { const u = b / 0.5; r.pose = S.stand({ fx: u < 0.5 ? X.dir0 : d, rise: Math.sin(Math.PI * u) * 2.2, fLy: Math.sin(Math.PI * u) * 1.5, fRy: Math.sin(Math.PI * u) * 1.5, face: "smug" }); r.x = X.x0; r.air = true; }
        else if (b < 3) { const t0 = X.dir0 !== d ? 0.5 : 0, w = walkAt(plan, (b - t0) / (3 - t0), liftU, U, S.K.straight ? S.Lg * 0.98 : 0), wp = walkPose(S, w, w.x, U, d, { look: -1.2, lookY: -0.6, tilt: -6, face: "smug" });
          const e = Math.min(ss((b - t0) / 0.3), ss((3 - b) / 0.25)); const keep = r.pose; keep.fx = d; r.pose = blendTo(keep, wp, e); for (const k of ["fLx", "fLy", "fRx", "fRy"]) r.pose[k] = wp[k]; r.pose.dx = (w.x - X.x) / U; r.x = w.x; r.feet = { a: w.a, b: w.b }; if (side > 0 && b > 0.5) r.fx.push({ k: "whistle", at: "head", age: (b % 1.5) / 1.5 }); }
        if (b >= 3.0 && b < 3.6 && side > 0) r.fx.push({ k: "burst", at: "partnerMid", r: 18, age: (b - 3) / 0.6 });
        if (b >= 3.9 && b < 5.6) r.fx.push({ k: "dizzy", at: "head", age: b - 3.9 });
        if (b >= 7.95 && b < 9.2 && side > 0) r.fx.push({ k: "sparkles", at: "handR", age: (b - 7.95) / 1.25, r: 14, n: 5 });
        if (b >= 3.6 && b < 7.2) r.slide = false;
      });
      c.endX = X.x + ((xb - X.x) / U + back * 0.35) * U; c.endDir = d; return c; };
    return [mk(A, A.x <= B.x ? 1 : -1), mk(B, A.x <= B.x ? -1 : 1)]; };

  // watching a friend's gag: points at them and laughs, doubled over
  G.laugh = (A, n) => { const S = A.S, d = A.dir;
    const lol = (o) => S.stand(Object.assign({ fx: d, face: "laugh", look: 1.2, lean: 10, tilt: -8, aRa: 92, aRe: -4, aLa: -60, aLe: -40 }, o));
    const k = [[0, S.stand({ fx: d, look: 1.2 }), "io"], [n * 0.12, S.stand({ fx: d, look: 1.2, face: "oh", eye: 1.4 }), "io"], [n * 0.25, lol({}), "back"]];
    for (let b = n * 0.25 + 0.5, i = 0; b < n - 0.8; b += 0.5, i++) k.push([b, lol({ sq: i % 2 ? 0.9 : 1.08, rise: i % 2 ? 0 : 2.5, tilt: i % 2 ? -14 : -4, lean: i % 2 ? 20 : 6, aLa: i % 2 ? -80 : -40, aLe: -60 }), i % 2 ? "in2" : "out"]);
    k.push([n, S.stand({ fx: d }), "io"]);
    return keyed(A, n, k); };

  // ---- entrances and exits for stories ----
  // falls in from above the frame (its shadow grows first) and lands on the downbeat
  G.enter = (A, n = 2, seated = false) => { const S = A.S, d = A.dir, top = A.dropFrom; // units above the ground to the top of the frame
    const fall = (r) => S.stand({ fx: d, rise: r, sq: 1.12, ...S.ARM.up, fLy: 4 * S.ls, fRy: 6 * S.ls, kL: 1, kR: 1, face: "shock", eye: 1.4, lookY: 1 });
    const land = seated ? S.sit(0, { fx: d, sq: 0.84, face: "squint" }) : S.crouch(0.24, { fx: d, sq: 0.82, face: "squint", ...S.ARM.lowOut });
    const c = keyed(A, n, [[0, fall(top + 18), "lin"], [n, land, "in2"]], (b, r) => { r.shadowGrow = clamp(0.3 + b / n); r.air = b < n; }); // in view within a third of a beat
    c.endSeated = seated; return c; };
  G.land = (A, n = 1, seated = false) => { const S = A.S, d = A.dir;
    const c = keyed(A, n, seated ? [[0, S.sit(0, { fx: d, sq: 0.84, face: "squint" }), "io"], [0.35, S.sit(0, { fx: d, sq: 1.05, face: "grin" }), "out"], [n, S.sit(0, { fx: d }), "wob"]]
      : [[0, S.crouch(0.26, { fx: d, sq: 0.74, face: "squint", ...S.ARM.lowOut }), "io"], [0.35, S.stand({ fx: d, sq: 1.1, face: "grin", rise: 2.5, ...S.ARM.V }), "out"], [n, S.stand({ fx: d }), "wob"]],
      (b, r) => { const a = fxAge(b, 0, 0.8); if (a >= 0) r.fx.push({ k: "dust", x: 0, y: 0, age: a }); });
    c.endSeated = seated; return c; };
  // crouches and shoots straight up out of the frame
  G.exit = (A, n = 3) => { const S = A.S, d = A.dir, top = A.dropFrom, seated = A.seated;
    const k = seated ? [[0, S.sit(0, { fx: d }), "io"], [0.5, S.stand({ fx: d, rise: 2, fLy: 3 * S.ls, fRy: 3 * S.ls, kL: 1, kR: 1 }), "out"], [0.8, S.stand({ fx: d, look: 0, face: "grin" }), "in"]]
      : [[0, S.stand({ fx: d }), "io"], [0.45, S.stand({ fx: d, look: 0, face: "grin", aRa: 120, aRe: 40 }), "io"], [0.8, S.stand({ fx: d, look: 0, face: "grin", aRa: 120, aRe: 70 }), "io"]];
    k.push([1.3, S.crouch(0.3, { fx: d, sq: 0.84, face: "smug", aLa: -46, aLe: 10, aRa: 46, aRe: -10, lookY: -0.6 }), "io"],
      [1.55, S.stand({ fx: d, rise: 6, sq: 1.3, ...S.ARM.up, fLy: 2 * S.ls, fRy: 2 * S.ls, face: "grin", lookY: -1 }), "out"],
      [2.1, S.stand({ fx: d, rise: top + 80, sq: 1.3, ...S.ARM.up, fLy: 4 * S.ls, fRy: 4 * S.ls, face: "grin", lookY: -1 }), "in2"],
      [n, S.stand({ fx: d, rise: top + 120, ...S.ARM.up }), "lin"]);
    const c = keyed(A, n, k, (b, r) => { r.hidden = b > 2.1; r.air = b > 1.4; const z = fxAge(b, 1.5, 0.9); if (z >= 0) { r.fx.push({ k: "dust", x: 0, y: 0, age: z }); r.fx.push({ k: "speed", x: 0, y: 0, age: z }); } });
    c.endSeated = false; return c; };

  // walk to a spot along the stage
  G.walk = (A, n, toX) => { const S = A.S, U = A.U, c = Math.sign(toX - A.x) || A.dir, D = Math.abs(toX - A.x) / U;
    // turning round first: a little hop with the drawing flipping through its edge
    const turn = c !== A.dir ? 0.5 : 0, wn = n - turn;
    let steps = Math.max(2, 2 * Math.round(D / (S.Lg * 0.5) / 2 + 0.5)); steps = Math.min(steps, Math.max(2, Math.floor(wn * 2 / 2) * 2));
    const plan = walkPlan(A.x, toX, steps, U), liftU = S.Lg * 0.34, d0 = A.dir, x0 = A.x;
    const c2 = { len: n, at(b) {
      if (b < turn) { const u = b / turn, e = EZ.io(u); return { pose: S.stand({ fx: u < 0.5 ? d0 : c, rise: Math.sin(Math.PI * u) * 2.2, fLy: Math.sin(Math.PI * u) * 1.5, fRy: Math.sin(Math.PI * u) * 1.5, look: 0.6 }), x: x0, fx: [], acc: {}, air: true }; }
      const u = clamp((b - turn) / wn); const w = walkAt(plan, u, liftU, U, S.K.straight ? S.Lg * 0.98 : 0); return { pose: walkPose(S, w, w.x, U, c), x: w.x, feet: { a: w.a, b: w.b }, fx: [], acc: {} }; } };
    c2.endX = toX; c2.endDir = c; c2.endSeated = false; c2.endPose = c2.at(n).pose; return c2; };

  // ---------- gags: what each needs ----------
  const GAGS = {
    "double-take": { len: 8, stand: true }, slip: { len: 8, stand: true }, "hat-chase": { len: 8, stand: true, needs: "hat", moves: true },
    "umbrella-flip": { len: 8, stand: true, needs: "umbrella" }, "balloon-lift": { len: 8, stand: true, needs: "balloon" },
    sneeze: { len: 8, stand: true, moves: true }, "stretch-yawn": { len: 8, any: true }, "trip-roll": { len: 8, stand: true, moves: true },
    victory: { len: 4, stand: true }, finale: { len: 4, stand: true }, "sit-miss": { len: 8, stand: true, ledge: true },
    "dream-pop": { len: 8, sit: true }, "nod-off": { len: 8, sit: true }, "bath-sneeze": { len: 8, cup: true }, "bath-nap": { len: 8, cup: true },
    "star-catch": { len: 8, sit: true, horizon: true }, "fish-nibble": { len: 8, sit: true, horizon: true }, bump: { len: 12, duo: true },
  };

  // ---------- templates: a small arc with a punchline ----------
  // Each returns, for one scene's steady part of n beats, the clip list for each friend.
  const TEMPLATES = {
    dance: { stage: "ledge", seated: false, filler: "groove", gagEvery: 14, gags: (A) => ["slip", "double-take", "sneeze", "trip-roll", A.hat ? "hat-chase" : "stretch-yawn"], closer: "finale", duo: "laugh" },
    celebrate: { stage: "ledge", seated: false, filler: "groove", gags: (A) => [A.holds === "balloon" ? "balloon-lift" : A.holds === "umbrella" ? "umbrella-flip" : A.hat ? "hat-chase" : "trip-roll", "double-take", "sneeze", "slip", "trip-roll"], closer: "victory", duo: "same" },
    adventure: { stage: "ledge", seated: false, filler: "stroll", gags: (A) => ["trip-roll", A.holds === "umbrella" ? "umbrella-flip" : A.holds === "balloon" ? "balloon-lift" : A.hat ? "hat-chase" : "slip", "double-take", "sneeze", "slip"], closer: "proud", duo: "bump" },
    daydream: { stage: "ledge", seated: true, filler: "dream", gags: (A) => ["sit-miss", "dream-pop", "stretch-yawn", "nod-off"], closer: "dream", duo: "same" },
    cosy: { stage: "ledge", seated: true, filler: "swing", gags: (A) => (A.cup ? ["bath-sneeze"] : ["stretch-yawn", "dream-pop"]), closer: "nod-off", duo: "same" },
    fishing: { stage: "ledge", seated: true, filler: "fish-wait", gags: () => ["fish-nibble", "stretch-yawn", "nod-off", "dream-pop"], closer: "star-catch", duo: "same" },
  };

  // can this friend do this gag here? (what it holds or wears, the stage, a loop's return to its start)
  function canDo(g, A, o = {}) { const m = GAGS[g]; if (!m || m.duo) return false;
    if (m.needs === "hat" && !A.hat) return false; if (m.needs === "umbrella" && A.holds !== "umbrella") return false; if (m.needs === "balloon" && A.holds !== "balloon") return false;
    if (m.cup && !A.cup) return false; if (m.horizon && !A.horizon) return false; if (m.ledge && (A.cup || A.horizon)) return false;
    if (o.loop && (m.moves || g === "sit-miss")) return false; return true; }
  // The arc for one scene's steady part (n beats): which gags fit, the filler beats before each, and
  // the closer (held to the end in a film's last scene). Seated templates sit down first unless the
  // first gag is the sit-miss; standing templates only use standing gags.
  function arcFor(tplName, A, n, o) {
    const T = TEMPLATES[tplName], loop = !!o.loop, explicit = !!(o.gags && o.gags.length);
    const posture = (g) => (GAGS[g].sit || GAGS[g].cup || GAGS[g].horizon ? "sit" : GAGS[g].any ? "any" : g === "sit-miss" ? "sit-miss" : "stand");
    // the spec's gags come first; the template's own fill any room left
    let want = (explicit ? o.gags.concat(T.gags(A).filter((g) => !o.gags.includes(g))) : T.gags(A)).filter((g) => canDo(g, A, { loop }));
    want = want.filter((g, i) => { const p = posture(g); return T.seated ? p !== "stand" && (p !== "sit-miss" || i === 0) : p === "stand" || p === "any"; });
    let closer = loop || !o.last ? null : T.closer; if (closer === "nod-off" && A.cup) closer = "bath-nap";
    if (o.duo && T.duo === "bump" && !loop) closer = "bump";
    if (!closer && T.closer === "star-catch" && !want.includes("star-catch")) want.unshift("star-catch");
    if (closer) want = want.filter((g) => g !== closer); // the punchline is never also a gag before it
    if (explicit && o.gags.some((g) => g !== closer && !want.includes(g))) { const bad = o.gags.filter((g) => g !== closer && !want.includes(g));
      const why = (g) => { const m = GAGS[g]; if (!m) return "a known gag name"; if (m.needs) return `a friend with ${m.needs === "hat" ? "a hat" : `a ${m.needs}`}`; if (m.cup) return "a cup"; if (m.horizon) return "a horizon"; if (m.sit) return "a seated template"; if (o.loop && m.moves) return "a film that isn't a loop"; return "a standing template"; };
      return { error: `the ${tplName} template can't use ${bad.join(", ")} here (${bad.map((g) => `${g} needs ${why(g)}`).join("; ")})` }; }
    const closeMin = closer ? (closer === "bump" || closer === "star-catch" ? 12 : ["nod-off", "bath-nap"].includes(closer) ? 8 : 4) : 0;
    const startSeated = T.seated && (A.cup || A.horizon || loop || want[0] !== "sit-miss");
    const sitFirst = T.seated && !startSeated && want[0] !== "sit-miss" ? 4 : 0;
    let budget = n - closeMin - sitFirst; const chosen = [];
    const cap = clamp(Math.floor((n - closeMin) / (T.gagEvery || 9)), 1, 5); // a dance keeps more of its routine between gags
    for (const g of want) { const asked = explicit && o.gags.includes(g), L = GAGS[g].len;
      if (L <= budget && (asked || chosen.length < cap)) { chosen.push(g); budget -= L; }
      else if (asked) return { error: `the gags ${o.gags.join(", ")} need ${o.gags.reduce((a, x) => a + (GAGS[x] ? GAGS[x].len : 0), 0) + closeMin} beats; this scene has ${n}. Drop a gag or give the scene more bars` }; }
    // filler slots: before each gag (not before a first sit-miss) and before the closer
    const slots = chosen.map((g, i) => !(i === 0 && g === "sit-miss")).concat([true]);
    const lens = slots.map(() => 0); let extra = budget, k = 0, open = slots.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
    // keep the gags on downbeats: fillers grow by whole bars; the opening filler gets the first bar
    while (extra >= 4 && open.length) { lens[open[k % open.length]] += 4; extra -= 4; k++; }
    const closeLen = closeMin + (closer ? extra : 0); if (!closer) lens[lens.length - 1] += extra;
    return { chosen, closer, closeLen, lens, startSeated, sitFirst };
  }

  window.MOTION = { NUM, EZ, mix, blendTo, sample, Poser, walkPlan, walkAt, walkPose, G, GAGS, TEMPLATES, arcFor, canDo, keyed, holdClip };
})();
