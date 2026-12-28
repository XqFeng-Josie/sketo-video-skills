// The story grammar. A template is a short list of beats, each a phase of the arc (approach, act, setback,
// recover, place, reveal) and an act from the library below (walk, hop, climb, lift, slip, fetch, place, push,
// teeter, release, topple, cross, sit, cheer, hum, ink, reveal). Acts are written in beats of the music: a hop
// lands on a beat, steps fall on half-beats, a turn waits for the next downbeat. Their places come from the
// template's layout (named spots and a route over the type); their words come from the spec (the key word,
// the kept sentence). The director runs the acts in order, simulating physics as it goes, so an act can plan
// from where a word actually came to rest. Then every frame is sampled from the tracks.
import { Timeline, walk, hop, stand, plant, geom, handTarget, POSE, mix, ease, KIND } from "./motion.mjs";
import { makeWorld, makeWord, glyphPoses, release, step, speed } from "./physics.mjs";
import { polyOf } from "./terrain.mjs";
import { fitArms, geometry } from "./rig.mjs";
import { Hulls } from "./checks.mjs";

export const SIT = (sw) => ({ pelvis: [0, -1], lean: -4, tilt: 6, footL: [4 + sw * 7, 30 - Math.abs(sw) * 2], footR: [10 - sw * 7, 29 - Math.abs(sw) * 2], kneeL: 1, kneeR: 1, armL: [98, 34], armR: [98, 34], face: "smile", look: 0.3, keepFeet: true });
/** sitting with the legs stretched out along the ground (on a word, with nothing to dangle them over) */
export const SIT_LONG = (sw) => ({ pelvis: [0, -2], lean: -10, tilt: 4, footL: [15 + sw * 2, -9 - Math.abs(sw) * 3], footR: [20 - sw * 2, -7 - Math.abs(sw) * 2], kneeL: 1, kneeR: 1, armL: [96, 30], armR: [96, 30], face: "smile", look: 0.3, keepFeet: true });
export const TUCK = (P) => ({ ...P(0), footL: [8, -12], footR: [14, -10], kneeL: 1, kneeR: 1 });
export const PLOP = { pelvis: [0, -2], lean: -12, tilt: -6, footL: [12, -22], footR: [19, -19], kneeL: 1, kneeR: 1, armL: [110, 30], armR: [110, 30], face: "oh", keepFeet: true };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export class Director {
  constructor(ctx, tpl) {
    Object.assign(this, { ctx, tpl, M: tpl.meta });
    const { glyphs: G, U, spec } = ctx;
    this.kind = spec.friend; this.U = U; this.G = G; this.ter = ctx.terrain;
    this.TL = new Timeline(this.kind, U);
    this.ids = ctx.movers; this.piece = this.ids.length ? makeWord(G, this.ids) : null;
    this.track = []; this.holds = []; this.shots = []; this.props = []; this.marks = []; this.keys = []; this.phases = []; this.notes = [];
    this.samples = new Map(); // frame -> piece pose, while physics has it
    this.b = -1; this.facing = 1; this.cues = [];
    this.story = { lifted: 0, fell: 0, rested: 0, placed: 0, released: 0, landed: 0, crossed: 0, inked: 0 };
  }
  // ---- helpers
  cue(b, kind, x, e = 0.6, d) { this.cues.push({ b, kind, x: x / this.ctx.W, e, d }); }
  key(b, kind) { this.keys.push({ b, kind }); }
  half(b) { return Math.ceil(b * 2 - 1e-6) / 2; }
  nextDown(b) { return Math.ceil(b / 4 - 1e-6) * 4; }
  spot(s) { return typeof s === "string" ? this.tpl.spots[s] : s; }
  add(b0, b1, fn) { this.TL.add(b0, b1, fn); }
  shot(b0, b1, fn) { this.shots.push({ b0, b1, fn }); }
  pieceSeg(b0, b1, fn) { this.track.push({ b0, b1, fn }); }
  hold(b0, b1, fn) { this.holds.push({ b0, b1, fn }); }
  frameOf(b) { return Math.round(this.ctx.timeOfBeat(b) * this.ctx.FPS); }
  get here() { return this.at; }
  /** where the piece's ink sits at a pose: its ends, for hands and spacing */
  box(pose) {
    const bx = this.piece.box, [x, y, a] = pose, c = Math.cos(a), s = Math.sin(a), pt = (lx, ly) => [x + c * lx - s * ly, y + s * lx + c * ly];
    const cs = [pt(bx.x0, bx.y0), pt(bx.x1, bx.y0), pt(bx.x1, bx.y1), pt(bx.x0, bx.y1)];
    return { L: pt(bx.x0, bx.y1 * 0.6), R: pt(bx.x1, bx.y1 * 0.6), left: Math.min(...cs.map((p) => p[0])), right: Math.max(...cs.map((p) => p[0])), top: Math.min(...cs.map((p) => p[1])), bottom: Math.max(...cs.map((p) => p[1])) };
  }
  /** carried overhead: the piece's bottom rests just above the head, swaying with the walk */
  carried(st, b) {
    // held at the friend's standing height (the arms flex when it crouches), so the word clears the steps
    // never lower than over the standing friend, and always clear of its head as it is now (a hop stretches it)
    const g = geom(this.kind, POSE.stand, st.root, this.U, st.facing), gNow = geom(this.kind, st.pose, st.root, this.U, st.facing), bx = this.piece.box;
    const a = 0.05 * Math.sin(Math.PI * b) + (st.pose.lean || 0) * 0.003 * st.facing;
    return [st.root[0] + st.facing * this.U * 2, Math.min(g.top[1], gNow.top[1]) - 10 * this.U - bx.y1, a];
  }
  grabArms(st, wpose) {
    // both hands on the word's near end, just outside its ink (an arm reaching across the word would cover it)
    const bx = this.piece.box, [x, y, a] = wpose, c = Math.cos(a), s2 = Math.sin(a), pt = (lx, ly) => [x + c * lx - s2 * ly, y + s2 * lx + c * ly];
    const e0 = pt(bx.x0, 0), e1 = pt(bx.x1, 0), nearLeft = Math.abs(e0[0] - st.root[0]) < Math.abs(e1[0] - st.root[0]);
    const lx = nearLeft ? bx.x0 - 3 * this.U : bx.x1 + 3 * this.U, h1 = pt(lx, bx.y0 * 0.2), h2 = pt(lx, bx.y1 * 0.35);
    return { armL: handTarget(h1, st.root, this.U, st.pose, st.facing), armR: handTarget(h2, st.root, this.U, st.pose, st.facing), elbow: -1 };
  }
  holdArms(st, wpose) {
    // hands under the word, wide enough apart that the arms stand clear of the head
    const e = this.box(wpose), lo = e.L[0] <= e.R[0] ? e.L : e.R, hi = lo === e.L ? e.R : e.L, back = st.facing > 0 ? lo : hi, front = st.facing > 0 ? hi : lo, mid = [(e.L[0] + e.R[0]) / 2, (e.L[1] + e.R[1]) / 2];
    const half = Math.hypot(front[0] - mid[0], front[1] - mid[1]) || 1, want = Math.max(half * 0.85, 27 * this.U), k = want / half;
    const a = [mid[0] + (back[0] - mid[0]) * k, mid[1] + (back[1] - mid[1]) * k], b = [mid[0] + (front[0] - mid[0]) * k, mid[1] + (front[1] - mid[1]) * k];
    // below the head the far arm would cross the face: the near hand alone takes it until it is overhead
    const g = geom(this.kind, st.pose, st.root, this.U, st.facing);
    if (Math.max(a[1], b[1]) > g.top[1] - 2 * this.U) { // the near hand under the word's near end, just outside its ink
      const nearPt = Math.abs(e.L[0] - st.root[0]) < Math.abs(e.R[0] - st.root[0]) ? e.L : e.R, h = [nearPt[0] - st.facing * 3 * this.U, nearPt[1] + 3 * this.U];
      return { armL: [62, 26], armR: handTarget(h, st.root, this.U, st.pose, st.facing), ...this.reach(st, [h]) };
    }
    // an arm that would reach across letters lets go (the other hand keeps the word)
    const sh = [st.root[0], g.top[1] + 16 * this.U], crosses = (h) => { for (let k = 2; k <= 10; k++) { const x = sh[0] + (h[0] - sh[0]) * k / 10, y = sh[1] + (h[1] - sh[1]) * k / 10; if (this.ter.at(x, y, 2, 2) !== null) return true; } return false; };
    if (crosses(b) && !crosses(a)) return { armL: handTarget(a, st.root, this.U, st.pose, st.facing), armR: [150, 20], ...this.reach(st, [a]) };
    if (crosses(a) && !crosses(b)) return { armL: [150, 20], armR: handTarget(b, st.root, this.U, st.pose, st.facing), ...this.reach(st, [b]) };
    return { armL: handTarget(a, st.root, this.U, st.pose, st.facing), armR: handTarget(b, st.root, this.U, st.pose, st.facing), ...this.reach(st, [a, b]) };
  }
  /** arms long enough to hold a word overhead, elbows bent out (a cartoon's stretch) */
  reach(st, hands) {
    const K = KIND[this.kind], g = geom(this.kind, st.pose, st.root, this.U, st.facing), sh = [g.neck[0], g.neck[1] + 6 * this.U];
    const d = Math.max(...hands.map((h) => Math.hypot(h[0] - sh[0], h[1] - sh[1]))) / this.U, up = Math.min(...hands.map((h) => sh[1] - h[1])) / this.U;
    if (up < 18) return { reach: 1, elbow: -1 };
    return { reach: Math.max(1, Math.min(3.2, d / (0.72 * (K.upper + K.fore)))), elbow: -1 };
  }
  standAt(b0, b1, spot, facing, to, from) { this.add(b0, b1, stand(this.ter, this.kind, this.U, { x: spot.x, yRef: spot.y, facing, b0, b1, to, from })); }
  /** a physics trial in a fresh world: the piece released at a pose with a velocity, stepped frame by frame
   *  from beat b (with an optional slow start) until it rests or leaves the page. Deterministic. */
  async fall(b, pose, vel, { maxBeats = 10, slow = null, friction = 0.6, restitution = 0.2, density = 1, out = null, gravity = 15, restSpeed = 16, damping } = {}) {
    const { ctx } = this, G = this.G, P = await makeWorld({ glyphs: G, statics: [...G.keys()].filter((i) => !this.ids.includes(i)), air: ctx.spec.lang === "zh" ? 2 : 1, gravity });
    const w = makeWord(G, this.ids); w.pose = pose.slice();
    release(P, G, w, { vx: vel[0], vy: vel[1], w: vel[2], friction, restitution, density, damping });
    const f0 = this.frameOf(b), samples = new Map(), hits = []; let still = 0, f = f0, rest = null, gone = null;
    const fMax = this.frameOf(b + maxBeats);
    samples.set(f0, w.pose.slice());
    for (f = f0 + 1; f <= fMax; f++) {
      const bb = ctx.beatAt(f / ctx.FPS), ts = slow ? slow(bb) : 1;
      for (const h of step(P, [w], ts / ctx.FPS)) hits.push({ f, e: h.e, pose: w.pose.slice() });
      samples.set(f, w.pose.slice());
      if (out && out(w.pose)) { gone = f; break; }
      const v = speed(w); still = v < restSpeed || (bb > b + 3.5 && v < 45) ? still + 1 : 0;
      if (still >= 6 && bb > b + 1) { rest = f; break; }
    }
    return { samples, hits, rest, gone, pose: w.pose.slice(), end: f };
  }
  /** let the piece fall and settle off-screen (before the film starts); returns its resting pose */
  async settle(pose, vel, steps = 300) {
    const G = this.G, P = await makeWorld({ glyphs: G, statics: [...G.keys()].filter((i) => !this.ids.includes(i)), air: this.ctx.spec.lang === "zh" ? 2 : 1 });
    const w = makeWord(G, this.ids); w.pose = pose.slice();
    release(P, G, w, { vx: vel[0], vy: vel[1], w: vel[2], friction: 0.8, restitution: 0.15 });
    for (let k = 0; k < steps; k++) step(P, [w], 1 / 60);
    return w.pose.slice();
  }
  /** the nearest x (searching both ways from x0) where every given pose, standing or sitting on the letter tops
   *  there, covers no letter: measured in pixels on the page. null if none within reach */
  async clearSpot(x0, yRef, facing, poses, { seated = false, reach = 60, also = [] } = {}) {
    const P = this.piece ? Object.fromEntries(this.ids.map((i, k) => { const [x, y, a] = this.piece.pose, [lx, ly, la] = this.piece.local[k], c = Math.cos(a), s = Math.sin(a); return [i, [x + c * lx - s * ly, y + s * lx + c * ly, a + la]]; })) : {};
    for (let d = 0; d <= reach; d = d <= 0 ? -d + 4 : -d) {
      const x = x0 + d; let ok = true;
      for (const [pose, sit] of [...poses.map((p) => [p, seated]), ...also.map((p) => [p, false])]) {
        const seated = sit;
        const st = seated ? { root: [x, (this.ter.foot(x, yRef) ?? yRef) + 1], pose } : stand(this.ter, this.kind, this.U, { x, yRef, facing, to: pose })(0);
        // the same allowance as the check: a sole on the letter top under each foot (or the seat)
        const r = st.root, U = this.U, fx = (p) => r[0] + facing * p[0] * U;
        if (this.ter.foot(x, yRef, undefined, this.ctx.size * 1.6, seated ? this.ctx.size * 0.12 + 4 : this.ctx.size * 0.3 + 6) === null) { ok = false; break; } // on the line's letters, not down on a full stop
        const allow = seated ? [[r[0] - U * 8, r[1] - U * 3, r[0] + U * 8, r[1] + U * 1]] : [st.pose.footL, st.pose.footR].map((p) => [fx(p) - U * 7, r[1] - U * 3.5, fx(p) + U * 7, r[1] + U * 3]);
        // a seat is held a while: every boil drawing, with the hem and hair swung either way, covers nothing
        const tries = seated ? [[3, -8], [13, 8], [34, 0]] : [[3, null]];
        for (const [seed, sw] of tries) { const o = await this.ctx.probe({ pose: st.pose, lag: sw === null ? undefined : { ...st.pose, tilt: (st.pose.tilt ?? 0) + sw }, root: r, facing, seed }, { allow, pieceIds: this.ids, poses: P });
          if (o.letters + o.piece > (seated ? 0 : 4)) { ok = false; break; } }
        if (!ok) break;
      }
      if (ok) return x;
    }
    return null;
  }
  /** does a falling word pass through the friend (head, body, legs, arms) in the first beats of a physics result?
   *  friendAt(f) gives the friend's state at a frame; hands may touch it for the first few frames */
  hitsFriend(r, friendAt, { skip = 3, frames = 400 } = {}) {
    const keys = [...r.samples.keys()].sort((a, b) => a - b).slice(skip, skip + frames);
    for (const f of keys) {
      const st = friendAt(f); if (!st) continue;
      const g = geometry(this.kind, st.pose, st.root, this.U, st.facing), H = new Hulls([]);
      const [x, y, a] = r.samples.get(f), c = Math.cos(a), sn = Math.sin(a);
      this.ids.forEach((i, k) => { const [lx, ly, la] = this.piece.local[k]; H.addPoly(polyOf(this.G[i], [x + c * lx - sn * ly, y + sn * lx + c * ly, a + la]), i); });
      const head = []; for (let q = 0; q <= 12; q++) head.push([g.head.c[0] + Math.cos(q * 0.52) * g.head.r, g.head.c[1] + Math.sin(q * 0.52) * g.head.r]);
      for (const line of [head, g.spine, g.limbs.legL, g.limbs.legR, g.limbs.armL.slice(0, 2), g.limbs.armR.slice(0, 2)]) if (H.hits(line).size) return true;
    }
    return false;
  }
  /** take a physics result into the piece's track */
  useFall(r, b0, lift = 0.55) {
    for (const [f, p] of r.samples) this.samples.set(f, p);
    const fEnd = r.rest ?? r.gone ?? r.end, bEnd = this.ctx.beatAt(fEnd / this.ctx.FPS);
    this.pieceSeg(b0, bEnd, ({ f }) => ({ pose: this.samples.get(Math.min(f, fEnd)) ?? r.pose, lift: f >= fEnd && r.rest ? 0 : lift }));
    for (const h of r.hits) if (!r.gone || h.f < r.gone) {
      this.ctx.events.push({ t: h.f / this.ctx.FPS, kind: h.e > 0.45 ? "thud" : "clack", x: h.pose[0] / this.ctx.W, e: Math.min(1, h.e * 1.5) });
      if (h.e > 0.12) { const e = this.box(h.pose); this.ctx.impacts.push({ t: h.f / this.ctx.FPS, x: (e.left + e.right) / 2, y: e.bottom, e: Math.min(1, h.e * 2), crumbs: 12, r: this.ctx.size * 2.4 }); }
    }
    this.piece.pose = r.pose.slice();
    return bEnd;
  }

  // ---- run a story: [[phase, act, args], ...]
  async run(storyList) {
    for (const [phase, act, args = {}] of storyList) {
      const fn = this.tpl.acts?.[act] ?? ACTS[act];
      if (!fn) throw new Error(`unknown act ${act}`);
      const b0 = this.b;
      await fn.call(this, args);
      this.phases.push({ phase, act, b0, b1: this.b });
    }
    return this;
  }
}

// ---------------------------------------------------------------- the acts
export const ACTS = {
  /** the friend is there at the start, looks at what matters, then at us */
  async intro({ at, look = "piece", beats = 1.5, face = 1 }) {
    face = face || this.tpl.meta.dir || 1;
    const s = this.spot(at); this.at = s; this.facing = face;
    const tgt = look === "piece" && this.piece ? this.piece.pose : look ? [this.spot(look).x, this.spot(look).y] : null;
    const up = tgt ? clamp((s.y - tgt[1]) / 300, -1, 1) : 0, b1 = this.b + 1 + beats;
    this.standAt(this.b, b1, s, face, (b) => ({ ...POSE.stand, tilt: b < this.b + 1 ? -12 : 10 - 18 * up, look: b < this.b + 1 ? -0.5 : 0.6, face: b < this.b + 1 ? "smile" : "oh" }));
    const lead = tgt ? clamp((tgt[0] - s.x) * 0.35, -200, 200) : 90 * face;
    this.shot(this.b, b1, (b, st) => [st.root[0] + lead, st.root[1] - 90 - up * 40, this.ctx.Z + 0.25, 0.6]);
    this.b = b1;
  },
  /** walk along a line to a spot, a step on each half-beat */
  async walkTo({ to, heavy = 0, carry = false, face, lift = 7, beatsPerStep = 0.5, cam = 0, band = null, yLine = null }) {
    const s = this.spot(to), from = this.at, dx = s.x - from.x;
    if (Math.abs(dx) < 4) { this.at = s; return; }
    const steps = clamp(Math.round(Math.abs(dx) / (this.U * (heavy ? 18 : 24))), 2, 14), b0 = this.half(this.b), b1 = b0 + steps * beatsPerStep;
    const facing = face ?? (Math.sign(dx) || 1);
    this.add(b0, b1, walk(this.ter, this.kind, this.U, { x0: from.x, x1: s.x, yRef: yLine ?? s.y, b0, b1, steps, heavy, lift, facing, band }));
    for (let k = 1; k <= steps; k++) this.cue(b0 + k * beatsPerStep, "step", from.x + (dx * k) / steps, heavy ? 0.6 : 0.45);
    if (carry) this.carryOver(b0, b1);
    this.shot(b0, b1, (b, st) => [st.root[0] + facing * 70, st.root[1] - 95 + cam, this.ctx.Z, 0.25]);
    this.at = s; this.facing = facing; this.b = b1;
  },
  /** hop up or down a list of spots, one hop a beat (landing on the beat) */
  async hops({ path, carry = false, apex = 26, per = 1, crouch = 0.35, zoom = 0, look = 0 }) {
    let b = Math.ceil(this.b - 1e-6);
    const b0 = this.b;
    for (const name of path) {
      const s = this.spot(name), from = this.at, facing = Math.sign(s.x - from.x) || this.facing;
      this.add(b, b + per + 0.35, hop(this.ter, this.kind, this.U, { from: [from.x, from.y], to: [s.x, s.y], b0: b, b1: b + per, apex, facing, crouch }));
      this.cue(b + per, "land", s.x, 0.7); this.key(b + per, "land");
      this.at = s; this.facing = facing; b += per;
    }
    if (carry) this.carryOver(b0, b);
    const fc = this.facing; this.shot(b0, b, (bb, st) => [st.root[0] + fc * 60, st.root[1] - 100 + look, this.ctx.Z + zoom, 0.22]);
    this.b = b;
  },
  /** climb the template's route to a station */
  async climb({ to, carry = false }) {
    const R = this.tpl.route, i0 = R.findIndex((n) => this.spot(n) === this.at || (Math.abs(this.spot(n).x - this.at.x) < 3 && Math.abs(this.spot(n).y - this.at.y) < 3));
    const tgt = this.spot(to), i1 = R.findIndex((n) => this.spot(n) === tgt), path = [];
    const start = i0 >= 0 ? i0 : nearestIndex(this, R);
    for (let i = start + Math.sign(i1 - start); Math.sign(i1 - start) && (i1 - i) * Math.sign(i1 - start) >= 0; i += Math.sign(i1 - start)) path.push(R[i]);
    await ACTS.hops.call(this, { path, carry });
  },
  /** crouch, take the piece in both hands and lift it overhead (two beats) */
  async lift({ upright = true }) {
    // it faces the word it picks up
    const b0 = Math.ceil(this.b - 1e-6), s = this.at, from = this.piece.pose.slice(), f = Math.sign(from[0] - s.x) || this.facing; this.facing = f;
    this.standAt(b0, b0 + 1, s, f, { ...POSE.crouch, lean: 18, face: "grin" }, POSE.stand);
    this.standAt(b0 + 1, b0 + 2, s, f, { ...POSE.stand, sq: 0.93, pelvis: [0, -37], face: "squint" }, { ...POSE.crouch, lean: 18 });
    this.hold(b0, b0 + 1, (st) => this.grabArms(st, from));
    this.pieceSeg(b0, b0 + 1, () => ({ pose: from, lift: 0.15 }));
    // up in front of the friend, then over its head (a curve, never through the head)
    const ahead = Math.max((this.piece.box.x1 - this.piece.box.x0) / 2 + 30 * this.U, 48 * this.U);
    this.pieceSeg(b0 + 1, b0 + 2, ({ bF, st }) => {
      const c = this.carried(st, bF), u = ease.smooth(bF - b0 - 1), a0 = from[2], da = Math.atan2(Math.sin(c[2] - a0), Math.cos(c[2] - a0)) * (upright ? 1 : 0);
      // up in front of the friend to carry height first, then across over its head (never through it)
      const k = [st.root[0] + f * ahead, c[1] - 8 * this.U], v = ease.smooth(Math.min(1, u / 0.55)), w = ease.smooth(Math.max(0, (u - 0.55) / 0.45));
      const px = from[0] + (k[0] - from[0]) * v + (c[0] - k[0]) * w, py = from[1] + (k[1] - from[1]) * v + (c[1] - k[1]) * w;
      return { pose: [px, py, a0 + da * u], lift: 0.15 + 0.55 * u };
    });
    this.hold(b0 + 1, b0 + 2, (st, wp) => this.holdArms(st, wp));
    this.shot(b0, b0 + 2, (b, st) => [st.root[0] + f * 40, st.root[1] - 110, this.ctx.Z + 0.2, 0.4]);
    this.key(b0 + 1, "lift"); this.cue(b0 + 1, "lift", s.x, 0.5);
    this.story.lifted++; this.b = b0 + 2; this.carrying = true;
  },
  /** setback: a wobble, the piece tips back and goes (physics); the friend turns to watch it */
  async slip({ tries = [[-70, -40, -1.6], [-50, -60, -1.2], [-90, -30, -2.0], [-40, -20, -0.8], [-110, -50, -2.4], [-30, -80, -0.6], [-60, 0, -1.0], [-20, -10, -0.4], [-30, -30, -0.6], [-15, -50, -0.3], [-55, -20, -1.4], [-80, -60, -0.9], [-10, -20, -0.2], [-45, -45, -2.6]], ok, prefer }) {
    // the turn lands on a strong beat (the bar's first or third): the wobble lasts as long as it takes
    const bSlip = this.b, bRel = Math.ceil((bSlip + 0.6) / 2 - 1e-6) * 2, s = this.at;
    this.standAt(bSlip, bRel + 0.9, s, this.facing, (b) => {
      if (b < bRel) { const u = (b - bSlip) / (bRel - bSlip), n = Math.max(1, Math.round(bRel - bSlip)); return { ...POSE.stand, sq: 0.93, lean: -14 * Math.sin(u * Math.PI * (1.5 + n)) * (0.4 + 0.6 * u), face: u > 0.6 ? "oh" : "squint" }; }
      return mix({ ...POSE.oh, lean: -10 }, { ...POSE.oh, lean: 0, tilt: -10 }, ease.smooth((b - bRel) / 0.9));
    });
    // it slides back off the hands until it hangs behind the friend's head, so it falls behind, not through it
    // (to whichever side has open paper, so the hands that follow it do not cross letters)
    const half = (this.piece.box.x1 - this.piece.box.x0) / 2, c0 = this.carried(this.TL.at(bSlip), bSlip);
    const busy = (d) => { let n = 0; for (let x = c0[0] + d * (half + 24 * this.U) - half * 1.4; x <= c0[0] + d * (half + 24 * this.U) + half * 1.4; x += 4) for (let y = c0[1] - 30 * this.U; y <= s.y - 30 * this.U; y += 8) if (this.ter.at(x, y, 4, 4) !== null) n++; return n; };
    const side = busy(-this.facing) <= busy(this.facing) ? -this.facing : this.facing, back = -(half + 24 * this.U) * side * this.facing; // c[0] - back·facing = c[0] + side·(half + 24U)
    const fc = this.facing; // captured: the closure runs at sampling time, after later acts turn the friend
    this.carryOver(bSlip, bRel, (c, b) => { const u = (b - bSlip) / (bRel - bSlip), w = Math.sin(u * Math.PI * (1.5 + Math.round(bRel - bSlip))) * 0.12 * (1 - u); return [c[0] - back * ease.smooth(u) * fc, c[1] + 4 * u, c[2] + w - 0.35 * u * u * fc]; });
    this.standAt(bRel + 0.9, bRel + 1.6, s, -this.facing, { ...POSE.stand, tilt: 18, look: 0.7, face: "oh", armL: [34, 16], armR: [34, 16] }, POSE.oh);
    // where the piece is when it goes
    const st = this.TL.at(bRel), c = this.carried(st, bRel), p0 = [c[0] - back * this.facing, c[1] + 4, c[2] - 0.35 * this.facing];
    let r = null, used = null, best = -1e9;
    for (const v of tries) {
      // a short word (one 字, a two-letter word) is light and rolls: it tumbles with more drag so it stops on the steps
      const small = this.piece.box.x1 - this.piece.box.x0 < this.ctx.size * 1.8, damping = small ? [0.5, 2.2] : undefined;
      const vv = [v[0] * this.facing, v[1], v[2] * this.facing], t = await this.fall(bRel, p0, vv, { friction: small ? 1.0 : 0.8, restitution: small ? 0.1 : 0.2, maxBeats: 9, damping, out: (p) => p[1] > this.ctx.H + 80 || p[0] < -80 || p[0] > this.ctx.W + 80 });
      const friendAt = (f) => { const b = this.ctx.beatAt(f / this.ctx.FPS); return this.TL.at(b); };
      const good = t.rest && (!ok || ok.call(this, t.pose)), beats = t.rest ? this.ctx.beatAt(t.rest / this.ctx.FPS) - bRel : 99;
      // a fall that passes through the friend is the last resort (the check would refuse the film)
      const score = (good ? 100 : 0) + (this.hitsFriend(t, friendAt) ? -120 : 0) + (prefer && good ? prefer.call(this, t.pose) * 10 : 0) - beats;
      if (score > best) { best = score; r = t; used = v; }
    }
    if (!r.rest || (ok && !ok.call(this, r.pose))) { this.story.failed = "the word did not come to rest where the friend could reach it"; }
    this.cue(bRel, "whoosh", p0[0], 0.8, 0.5); this.key(bRel, "turn");
    const bEnd = this.useFall(r, bRel, 0.55);
    this.story.fell++; if (r.rest) this.story.rested++;
    this.shot(bSlip - 0.2, bRel + 0.5, (b, st2) => [st2.root[0], st2.root[1] - 100, this.ctx.Z + 0.55, 0.3]);
    this.shot(bRel + 0.5, bEnd, (b, st2, wp) => [(wp[0] * 2 + st2.root[0]) / 3, (wp[1] * 2 + st2.root[1] - 80) / 3, this.ctx.Z - 0.5, 0.3]);
    this.slipUsed = used; this.carrying = false; this.b = Math.max(bEnd, bRel + 1.6);
  },
  /** sit down on a spot at the edge, legs over it, swinging on the beats */
  async sitAt({ at, face = 1, until = 8, long = false }) {
    face = face || this.tpl.seatFace || 1; long = long || this.tpl.seatLong;
    let s = this.spot(at);
    let sitPose = long ? SIT_LONG : SIT, found = false;
    // legs further out over the drop when hanging straight down would cover a letter (a full stop at the edge)
    const SIT_OUT = (sw) => ({ ...SIT(sw), footL: [16 + sw * 5, 22 - Math.abs(sw) * 2], footR: [21 - sw * 5, 21 - Math.abs(sw) * 2], lean: -8 });
    // the seat: the nearest spot (outward first) on letter tops where the friend, sitting down and swinging its
    // legs, covers no letter: measured in pixels on the page, the moving word included where it lies now
    const poses = this.piece ? glyphPosesAt3(this) : {}, ex = (x, y) => ({ allow: [[x - this.U * 8, y - this.U * 3, x + this.U * 8, y + this.U * 1]], pieceIds: this.ids, poses }); // a margin under the film's own allowance
    // the seat is on the line's letter tops (not down on a full stop beside them)
    const clear = async (P, x) => { const y = this.ter.foot(x, s.y, undefined, this.ctx.size * 1.6, this.ctx.size * 0.12 + 4); if (y === null) return null;
      // every swing, with the line's boil (three different drawings): not one pixel on a letter
      // (each with the pose a moment before, so a trailing scarf or ears swing as they will in the film, and
      // tipped a little either way: it sways as it hums; and the crouch on the way down onto it)
      for (const [pose, seed, lag] of [[TUCK(P), 3, P(0)], [P(-1), 5, P(-0.6)], [P(-0.5), 8, P(-1)], [P(0), 13, P(0.6)], [P(0.5), 21, P(0)], [P(1), 34, P(0.6)], [P(0.8), 55, P(1)], [{ ...P(-1), tilt: P(-1).tilt + 4 }, 89, P(-0.6)], [{ ...P(1), tilt: P(1).tilt + 4 }, 144, P(0.6)], [{ ...P(-1), tilt: P(-1).tilt - 4 }, 233, P(-1)], ...[0.2, 0.4, 0.7].map((k, j) => [{ ...mix({ ...POSE.crouch, footL: [-4, 0], footR: [6, 0] }, TUCK(P), k), tilt: 10 }, 377 + j, POSE.crouch])]) { const o = await this.ctx.probe({ pose, lag: { ...lag, tilt: (lag.tilt ?? 0) + 4 }, root: [x, y + 1], facing: face, seed }, ex(x, y)); if (o.letters + o.piece > 0) return null; } return x; };
    search: for (const P of long ? [SIT_LONG] : [SIT, SIT_OUT]) for (const d of [0, 3, -3, 6, -6, 9, -9, 12, -12, 16, -16, 20, -20, 26, -26, 32, -32, 40, -40, 50, -50, 60]) {
      const x = await clear(P, s.x + d * face); if (x !== null) { s = { ...s, x }; sitPose = P; found = true; break search; } }
    if (!found) return ACTS.standBy.call(this, { at: s, face });
    // it walks up to the seat on the line's tops (a foot never steps down past the last letter)
    if (Math.abs(s.x - this.at.x) > 4) await ACTS.walkTo.call(this, { to: { ...s }, face: Math.sign(s.x - this.at.x) || face, band: this.ctx.size * 0.12 + 4 });
    const b0 = this.b, seatY = this.ter.foot(s.x, s.y, undefined, this.ctx.size * 1.6, this.ctx.size * 0.12 + 4) ?? s.y;
    this.add(b0, b0 + 40, (b) => {
      const u = ease.smooth((b - b0) / 0.75), sw = Math.sin(Math.PI * (b - b0 - 0.75)) * ease.smooth((b - b0 - 0.75) / 0.5);
      // down onto the seat with the feet tucked up, then the legs drop over the edge (never through the letters beside it)
      const tuck = TUCK(sitPose), p = u < 0.5 ? mix({ ...POSE.crouch, footL: [-4, 0], footR: [6, 0] }, tuck, u * 2) : mix(tuck, sitPose(sw), (u - 0.5) * 2);
      return { root: [s.x, seatY + 1], pose: { ...p, face: b > b0 + 2 ? "grin" : "smile", tilt: 6 + 4 * Math.sin((Math.PI * b) / 2) }, facing: face, seated: true };
    });
    this.at = s; this.facing = face; this.b = b0 + 0.75; this.seated = true;
  },
  /** light ink on the kept sentence: an underline (or a circle) drawn in the friend's own ink */
  async ink({ beats = 1.2 }) {
    const path = inkChoice(this); if (!path) return;
    const b0 = this.half(this.b) + 0.25, pts = path.pts;
    this.marks.push({ b0, b1: 1e9, fn: (bF) => { const u = clamp((bF - b0) / beats, 0, 1), n = Math.max(2, Math.round(pts.length * ease.out(u))); return u <= 0 ? [] : [{ pts: pts.slice(0, n), w: path.w ?? 3.4, taper: 1, alpha: 0.82 }]; } });
    this.cue(b0, "scribble", pts[0][0], 0.5, beats * 60 / this.ctx.bpm);
    this.inkMark = path; this.story.inked++; this.b = b0 + beats;
  },
  /** no clear seat at the edge: the friend stands beside the line instead, swaying on the beats (a spot verified
   *  in pixels: its soles on the letter tops, nothing else touching) */
  async standBy({ at, face = 1 }) {
    let s = this.spot(at);
    const SWAY = (k) => ({ ...POSE.stand, lean: 3 * k, tilt: 6 * k, armL: [70, 30], armR: [70, 30], face: "grin" });
    const x = await this.clearSpot(s.x, s.y, face, [SWAY(-1), SWAY(0), SWAY(1)], { reach: 120 });
    if (x !== null) s = { ...s, x };
    if (Math.abs(s.x - this.at.x) > 4) await ACTS.walkTo.call(this, { to: s, face: Math.sign(s.x - this.at.x) || face });
    const b0 = this.b;
    this.standAt(b0, b0 + 40, s, face, (b) => ({ ...POSE.stand, lean: 3 * Math.sin(Math.PI * b), tilt: 6 * Math.sin((Math.PI * b) / 2), armL: [70, 30], armR: [70, 30], face: "grin" }));
    this.at = s; this.facing = face; this.b = b0 + 0.5;
  },
  /** walk back along the kept line with the pen: the underline follows the friend's feet */
  async inkWalk({ to, beats }) {
    const path = inkChoice(this); if (!path) return ACTS.walkTo.call(this, { to });
    if (path.kind === "circle") { await ACTS.walkTo.call(this, { to }); return ACTS.ink.call(this, {}); }
    const s = this.spot(to), b0 = this.half(this.b);
    await ACTS.walkTo.call(this, { to: s, cam: -20 });
    const b1 = this.b, pts = path.pts.slice().reverse(), x0 = pts[0][0], x1 = pts.at(-1)[0];
    this.marks.push({ b0, b1: 1e9, fn: (bF, st) => { const x = bF >= b1 ? x1 : Math.max(x1, Math.min(x0, st.root[0] + 10 * this.U)), n = pts.findIndex((p) => p[0] < x); const k = n < 0 ? pts.length : n; return k < 2 ? [] : [{ pts: pts.slice(0, k), w: path.w ?? 3.4, taper: 1, alpha: 0.82 }]; } });
    this.cue(b0, "scribble", (x0 + x1) / 2, 0.5, (this.ctx.timeOfBeat(b1) - this.ctx.timeOfBeat(b0)) * 0.9);
    this.inkMark = path; this.story.inked++;
  },
  /** the friend's little cheer: arms up on a beat */
  async cheer({ beats = 1 }) {
    const b0 = Math.ceil(this.b - 1e-6), s = this.at;
    this.standAt(b0 - 0.5, b0 + beats, s, this.facing, (b) => b < b0 ? { ...POSE.crouch, face: "grin" } : { ...POSE.stand, sq: 1.06, armL: [165, 10], armR: [165, 10], face: "grin", tilt: -6 });
    this.key(b0, "cheer"); this.b = b0 + beats;
  },
  /** hand-drawn notes, one per beat, while the friend hums */
  async hum({ from = 0 }) { const b0 = this.b + from; this.props.push({ b0, b1: 1e9, fn: (bF, st) => { const out = []; for (let k = 0; k < 4; k++) { const age = ((bF - b0 - k) % 4 + 4) % 4; if (bF - b0 < k || age > 3) continue; const { W, H } = this.ctx; out.push({ name: "note", args: [Math.min(W * 0.96, Math.max(W * 0.04, st.root[0] + st.facing * (30 + age * 14) * this.U * 0.6)), Math.max(H * 0.035 + (3 - age) * 10, st.root[1] - (150 + age * 28) * this.U * 0.6), this.U * 2.3 * (1 - age * 0.12), Math.sin(age * 1.7 + k) * 0.3, k % 3 === 1] }); } return out; } }); },
  /** the camera pulls back to the whole page: the poster */
  async reveal({ beats = 4.5 }) {
    const b0 = this.b + 0.25, R = this.tpl.revealCam?.call(this) ?? fitPage(this);
    this.shot(b0, b0 + beats + 10, () => [R[0], R[1], R[2], 0.5]);
    this.revealAt = b0; this.b = b0 + beats; this.end = this.b;
  },
  async wait({ beats = 1 }) { this.b += beats; },
};

function nearestIndex(D, R) { let best = 0, bd = 1e9; R.forEach((n, i) => { const s = D.spot(n), d = Math.hypot(s.x - D.at.x, s.y - D.at.y); if (d < bd) { bd = d; best = i; } }); return best; }

/** the piece rides overhead between two beats (optionally reshaped by fn) */
Director.prototype.carryOver = function (b0, b1, fn) {
  this.pieceSeg(b0, b1, ({ bF, st }) => { let c = this.carried(st, bF); if (fn) c = fn(c, bF); return { pose: c, lift: 0.7 }; });
  this.hold(b0, b1, (st, wp) => this.holdArms(st, wp));
};

// ---------------------------------------------------------------- sampling frames
/**
 * Every frame of the film from the tracks: the friend (drawn on twos, a new drawing on the frame nearest each
 * beat), the piece, hands, props, marks and a camera target. Returns frames and the friend's landings.
 */
export function sample(D, { endBeat }) {
  const { ctx } = D, FPS = ctx.FPS, frames = [], nF = Math.round(ctx.timeOfBeat(endBeat) * FPS) + 1;
  // drawings on twos, phase reset at each beat's nearest frame so beats always start a drawing
  const beatFrames = new Map(); for (let b = Math.floor(ctx.beatAt(0)); b <= endBeat + 1; b += 0.5) beatFrames.set(Math.round(ctx.timeOfBeat(b) * FPS), b);
  let draw = 0, run = 0;
  const snapB = (f) => (beatFrames.has(f) ? beatFrames.get(f) : ctx.beatAt(f / FPS));
  let restPiece = D.piece ? D.piece.rest : null;
  for (let f = 0; f < nF; f++) {
    if (beatFrames.has(f) || run >= 2) { draw = f; run = 0; } run++;
    const b = ctx.beatAt(f / FPS), bF = snapB(draw);
    let st = D.TL.at(bF); const stL = D.TL.at(bF - 0.15);
    const bend = D.bend ? D.bend(bF, st) : null;
    if (bend && D.tpl.sagAt) st = { ...st, root: [st.root[0], st.root[1] + (st.air ? 0 : D.tpl.sagAt(bend, st.root[0]))] };
    let wp = restPiece, lift = 0;
    if (D.piece) {
      // the latest segment that has begun holds the piece (a physics stretch is sampled on ones)
      let seg = null; for (const s of D.track) if (s.b0 <= bF + 1e-9 && (!seg || s.b0 >= seg.b0)) seg = s;
      if (seg) { const bb = Math.min(bF, seg.b1), r = seg.fn({ f, b, bF: bb, st: bb < bF ? D.TL.at(bb) : st }); wp = r.pose; lift = r.lift; }
    }
    let pose = { ...st.pose };
    for (const h of D.holds) if (bF >= h.b0 && bF < h.b1) Object.assign(pose, h.fn(st, wp, pose));
    pose = fitCache(D, draw, pose);
    const props = D.props.flatMap((p) => (bF >= p.b0 && bF < p.b1 ? p.fn(bF, st) : []));
    const marks = D.marks.flatMap((m) => (bF >= m.b0 ? m.fn(bF, st) : []));
    let cam = null; for (const s of D.shots) if (b >= s.b0 && b < s.b1) cam = s.fn(b, st, wp);
    if (!cam) cam = [st.root[0], st.root[1] - 90, ctx.Z, 0.3];
    frames.push({ f, t: f / FPS, b, bF, cam, piece: D.piece ? { pose: wp, lift, bend } : null, friend: { pose, lag: stL?.pose, root: [st.root[0], st.root[1] - 1], facing: st.facing, seed: draw, props, marks, air: !!st.air, seated: !!st.seated } });
  }
  return frames;
}

/** arms fitted once per drawing (both frames of a drawing share it) */
function fitCache(D, draw, pose) { D._fit ??= new Map(); if (!D._fit.has(draw)) D._fit.set(draw, fitArms(D.kind, pose)); return D._fit.get(draw); }

/** the poster's camera: the whole page, or (when the text and the friend leave a margin of empty paper all round)
 *  a crop that frames them, so the reveal never opens on a band of blank paper */
function fitPage(D) {
  const { W, H } = D.ctx, G = D.G, last = D.piece ? D.piece.pose : null;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const add = (x, y, r = 0) => { x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); };
  G.forEach((g, i) => { if (D.ids.includes(i)) return; add(g.x, g.y, g.size * 0.6); });
  if (last) { const e = D.box(last); add(e.left, e.top); add(e.right, e.bottom); }
  if (D.at) add(D.at.x, D.at.y - D.U * 110, D.U * 20);
  for (const c of D.ctx.captions || []) { add(c.x0, c.y0); add(c.x1, c.y1); }
  const m = Math.min(W, H) * 0.06, bw = x1 - x0 + 2 * m, bh = y1 - y0 + 2 * m, z = Math.max(1, Math.min(W / bw, H / bh));
  return [(x0 + x1) / 2, (y0 + y1) / 2, Math.min(1.6, z)];
}

/** the friend's closing mark: a circle round the kept sentence when it clears every letter, else the underline */
function inkChoice(D) {
  const under = D.tpl.inkPath?.call(D); if (!under || D.ctx.spec.ink !== "circle") return under;
  const kept = D.G.map((g, i) => i).filter((i) => D.G[i].keep), P = D.piece ? glyphPosesAt(D) : {};
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const i of kept) { const [x, y] = P[i] ?? [D.G[i].x, D.G[i].y], r = D.G[i].size * 0.55; x0 = Math.min(x0, x - r); x1 = Math.max(x1, x + r); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = (x1 - x0) / 2 + D.ctx.size * 0.5, ry = (y1 - y0) / 2 + D.ctx.size * 0.45, pts = [];
  for (let k = 0; k <= 64; k++) { const a = -2.4 + (k / 64) * (Math.PI * 2 + 0.5), w = 1 + 0.03 * Math.sin(a * 3 + 1); pts.push([cx + Math.cos(a) * rx * w, cy + Math.sin(a) * ry * w]); }
  const H = new Hulls(D.G, new Set([...kept, ...D.ids]));
  return H.hits(pts).size ? under : { pts, w: 3.2, kind: "circle" };
}
function glyphPosesAt(D) { const out = {}, [x, y, a] = D.piece.pose, c = Math.cos(a), s = Math.sin(a); D.ids.forEach((i, k) => { const [lx, ly] = D.piece.local[k]; out[i] = [x + c * lx - s * ly, y + s * lx + c * ly]; }); return out; }

function glyphPosesAt3(D) { const out = {}, [x, y, a] = D.piece.pose, c = Math.cos(a), s = Math.sin(a); D.ids.forEach((i, k) => { const [lx, ly, la] = D.piece.local[k]; out[i] = [x + c * lx - s * ly, y + s * lx + c * ly, a + la]; }); return out; }
