// LET GO. A justified column of the text is a cliff; the kept sentence, set large to exactly the column's
// width, is the ledge on top; to the right there is nothing. A heavy word (the key word, from the text) sits on
// the ledge. The friend pushes it along, a shove on each beat, to the edge, where it tips; the friend grabs it
// and holds on, leaning back; on a strong beat it lets go. The word falls (physics) into the void and out of
// the page, a far thud. The friend sits down hard, gets up lighter, walks to the edge underlining the
// sentence as it goes, and sits there with its legs over the drop, humming.
import { POSE, walk, stand, mix, ease, handTarget } from "../motion.mjs";
import { ACTS, PLOP, SIT } from "../story.mjs";

export const meta = { name: "letgo", lang: ["en", "zh"], setting: ["horizontal"], piece: "key" };

export const story = [
  ["approach", "intro", { at: "push0", look: "piece", beats: 1, face: 1 }],
  ["act", "push", {}],
  ["act", "teeter", {}],
  ["turn", "letgo", {}],
  ["recover", "plop", {}],
  ["reveal", "sitAt", { at: "edgeSit", face: 1 }],
  ["reveal", "hum", {}],
  ["reveal", "ink", { beats: 1.5 }],
  ["reveal", "reveal", { beats: 4 }],
];
export const needs = { released: 1, fell: 1 };
export const emptyOk = 0; // the column runs to the foot of the page
export const sizeRange = ({ zh }) => (zh ? [24, 46] : [24, 46]);
export const variants = ({ zh }) => [0.78, 0.76, 0.74].flatMap((column) => [{ column }, { column, leading: zh ? 1.68 : 1.42 }, { column, leading: zh ? 1.8 : 1.52 }, { column, leading: zh ? 1.9 : 1.62 }, { column, leading: zh ? 2.05 : 1.74 }]);
// on a ledge of big Latin type the feet rest on the highest letter under a wide sole (an ascender beside an x-height
// letter carries the foot), so a leg never stands in front of a taller letter
export const sole = (spec) => (spec.lang === "zh" ? 6.5 : 11);
export const leading = (spec) => (spec.lang === "zh" ? 1.55 : 1.3);
export const friendSize = ({ lead, lay }) => Math.min(lead * 2.8, lay.meta.hs * 1.9);

export async function layout({ W, H, size, lead, spec, measure, zh, variant = {} }) {
  // the column is centred on the page (a balanced poster); the word falls past its right face, off the page
  const colW = Math.round(W * (variant.column ?? 0.76)), xL = Math.round((W - colW) / 2), edge = xL + colW;
  const block = zh ? { script: "han", hyphenate: false } : {};
  // the ledge: the kept sentence at exactly the column's width
  // a Latin ledge is set in capitals: a level top to walk on (lowercase ascenders would stand in front of the legs)
  const ledge = zh ? spec.keep : spec.keep.toUpperCase();
  const w1 = zh ? [...ledge].length * size : await measure(ledge, "body", size);
  const hs = Math.floor(size * (colW / w1) * 0.995);
  if (hs < size * 1.5) return { error: `the kept sentence "${spec.keep}" is too long to stand as a ledge over the column; shorten it` };
  if (hs > H * 0.16) return { error: "too short a kept sentence for this column (it would be set huge)" };
  const ks = Math.round(size * (zh ? 1.7 : 1.9));
  // room above the kept line for the friend standing on it, whole in the frame (ears, arms up and all)
  const fh = Math.min(lead * 2.8, hs * 1.9), yTop = Math.round(Math.max(H * (H / W > 1.5 ? 0.155 : 0.17) + hs * 0.55, H * 0.03 + fh * 1.15 + hs * (zh ? 0.9 : 0.75))), hLead = Math.round(hs * 1.1);
  const yEnd = H - Math.round(H * (spec.credit ? 0.062 : 0.045));
  const slots = []; for (let y = Math.round(yTop + hLead * 0.5 + lead); y <= yEnd; y += lead) slots.push({ x0: xL, x1: edge, y, track: 0.02 });
  const wk = zh ? [...spec.key].length * ks : await measure(spec.key, "key", ks);
  if (wk > colW * 0.42) return { error: `the key word "${spec.key}" is too wide to push along the ledge; pick a shorter one` };
  return {
    fonts: { key: ks, head: hs },
    meta: { xL, edge, yTop, lead, size, hs, ks, wk, colW },
    blocks: [
      { id: "keep", role: "kept", natural: true, keepAll: true, font: "head", text: ledge, slots: [{ x0: xL, x1: edge, y: yTop }], ...block },
      { id: "body", role: "terrain", text: spec.text, repeat: false, slots, ...block },
      { id: "key", role: "key", natural: true, font: "key", text: spec.key, slots: [{ x0: xL, x1: W, y: Math.round(yTop - hs * 2) }], ...block },
    ],
  };
}

export const movers = (G) => [...G.keys()].filter((i) => G[i].block === "key");

export function places(ctx, M) {
  const G = ctx.glyphs, head = G.filter((g) => g.block === "keep");
  const edge = Math.max(...head.map((g) => g.x + Math.max(...g.hull.map((h) => h[0]))));
  // the ledge's walking line: the typical top of its letters (x-height in Latin, the full body of 汉字)
  const tops = head.map((g) => g.y + Math.min(...g.hull.map((h) => h[1]))).sort((a, b) => a - b), yRef = tops[Math.floor(tops.length * 0.5)] + 6; // the capitals' (or 汉字') common top
  // the seat: on the last letter (not the full stop), legs hanging over the drop past the punctuation
  const letters = head.filter((g) => /[\p{L}\p{N}]/u.test(g.ch)), last = letters.reduce((m, g) => (g.x > m.x ? g : m), letters[0]);
  const lastRight = last.x + Math.max(...last.hull.map((h) => h[0])), seat = lastRight + ctx.U * 1.5;
  // the word is pushed to the last letter's edge (a full stop beyond it is too low to stand on)
  return { spots: { edgeSit: { x: seat, y: yRef } }, route: [], edge: lastRight, yRef, inkEnd: edge };
}

/** the word sits on the ledge's letter tops at a centre x */
function onLine(D, cx) {
  const bx = D.piece.box, T = D.tpl; let top = null;
  for (let x = cx + bx.x0 + 4; x <= cx + bx.x1 - 4; x += 3) { const y = D.ter.at(x, T.yRef, T.meta.hs * 0.5, T.meta.hs * 0.5); if (y !== null && (top === null || y < top)) top = y; }
  return [cx, (top ?? T.meta.yTop - T.meta.hs * 0.7) - bx.y1 - 1, 0];
}

export async function prepare(D, ctx) {
  const T = D.tpl, M = T.meta, bx = D.piece.box, wW = bx.x1 - bx.x0;
  // room behind the word for the friend's whole stance, on the ledge's letters
  T.startC = M.xL + D.U * 64 + wW / 2; T.endC = T.edge + wW * 0.08;
  const p = onLine(D, T.startC); D.piece.pose = p; D.pieceSeg(-100, -99, () => ({ pose: p, lift: 0.12 }));
  T.behind = (cx) => cx - wW / 2 - 36 * D.U;
  T.spots.push0 = { x: T.behind(T.startC) - 2 * D.U, y: T.yRef };
}

export const acts = {
  /** shove the word along the ledge, one shove a beat, ending so the let-go falls on a strong beat */
  async push() {
    const T = this.tpl, b0 = Math.ceil(this.b - 1e-6), wW = this.piece.box.x1 - this.piece.box.x0;
    // shoves, then two beats of teetering: the let-go lands on the bar's downbeat when it can, else beat 3
    let NS = Math.max(5, Math.min(9, Math.round((T.endC - T.startC) / (wW * 0.42))));
    while ((b0 + NS + 2) % 4 !== 0 && NS < 10) NS++;
    if ((b0 + NS + 2) % 2 !== 0) NS++;
    const per = (T.endC - T.startC) / NS, shoveC = (b) => { if (b <= b0) return T.startC; const k = Math.min(NS, Math.floor(b - b0)), u = Math.min(1, b - b0 - k); return T.startC + per * (k + (k < NS ? ease.out(u / 0.45) : 0)); };
    const x0 = T.behind(T.startC) - 2 * this.U, x1 = T.behind(T.endC) - 2 * this.U, W = walk(this.ter, this.kind, this.U, { x0, x1, yRef: T.yRef, b0, b1: b0 + NS, steps: 2 * NS, heavy: 0.6 });
    this.add(this.b, b0 + NS, (b) => { const st = W(Math.max(b0, b)), ph = b - Math.floor(b); st.pose.lean = 17 + 5 * Math.sin(Math.PI * ph); st.pose.face = ph < 0.35 ? "squint" : "grin"; return st; });
    for (let k = 0; k < NS; k++) { this.cue(b0 + k, "scrape", shoveC(b0 + k), 0.7, 0.3); this.key(b0 + k, "shove"); this.cue(b0 + k + 0.5, "step", x0 + (x1 - x0) * (k + 0.5) / NS, 0.5); }
    this.pieceSeg(this.b, b0 + NS, ({ bF }) => ({ pose: onLine(this, shoveC(bF)), lift: 0.15 }));
    this.hold(this.b, b0 + NS, (st, wp) => pushHands(this, st, wp));
    for (let k = 0; k < NS; k++) this.ctx.impacts.push({ t: this.ctx.timeOfBeat(b0 + k), x: shoveC(b0 + k + 0.3) - wW * 0.3, y: T.meta.yTop - T.meta.hs * 0.3, e: 0.42, crumbs: 7, r: T.meta.hs * 1.6 });
    this.props.push({ b0: b0 + 2, b1: b0 + 6, fn: (bF, st) => (Math.floor(bF) % 2 === 1 ? [{ name: "drop", args: [st.root[0] - 4 * this.U, st.root[1] - 98 * this.U, 3 * this.U] }] : []) });
    this.shot(this.b, b0 + NS - 0.5, (b, st) => [st.root[0] + 110, st.root[1] - 110, this.ctx.Z, 0.35]);
    this.at = { x: x1, y: T.yRef }; this.facing = 1; this.b = b0 + NS; T.NS = NS;
    this.cue(b0 + NS, "tock", T.edge, 0.5);
  },
  /** at the edge the word tips; the friend grabs it and holds on, leaning back */
  async teeter() {
    const T = this.tpl, b0 = this.b, bRel = b0 + 2, bx = this.piece.box;
    const base = onLine(this, T.endC), pv = [T.edge, base[1] + bx.y1 + 1];
    T.tipAt = (b) => { const a = 0.16 + 0.05 * Math.sin(Math.PI * (b - b0)) * Math.min(1, b - b0) + (b > bRel - 1 ? (b - bRel + 1) * 0.12 : 0), c = Math.cos(a), s = Math.sin(a), dx = base[0] - pv[0], dy = base[1] - pv[1]; return [pv[0] + c * dx - s * dy, pv[1] + s * dx + c * dy, a]; };
    // it steps back to take the weight, arms out to the word's back end
    const TEE = (k) => ({ ...POSE.stand, lean: -14 - 5 * k, sq: 0.95, face: "oh" });
    const bx0 = await this.clearSpot(this.at.x - 30 * this.U, this.at.y, 1, [TEE(0), TEE(1), { ...POSE.oh, lean: -6, tilt: 12 }], { reach: 40 });
    const back = { x: bx0 ?? this.at.x - 30 * this.U, y: this.at.y };
    this.standAt(b0, bRel, back, 1, (b) => ({ ...POSE.stand, lean: -14 - 5 * Math.sin(Math.PI * (b - b0)), sq: 0.95, face: b < b0 + 1 ? "oh" : "squint" }));
    this.at = back;
    this.pieceSeg(b0, bRel, ({ bF }) => ({ pose: T.tipAt(bF), lift: 0.15 }));
    this.hold(b0, bRel, (st, wp) => pushHands(this, st, wp));
    this.cue(b0 + 0.5, "creak", T.edge, 0.4); this.cue(b0 + 1.5, "creak", T.edge, 0.5);
    this.shot(b0 - 0.5, bRel, (b, st) => [(st.root[0] + T.edge) / 2 + 20, st.root[1] - 120, this.ctx.Z + 0.45, 0.35]);
    this.b = bRel;
  },
  /** the turn: it lets go. The first beat hangs (slow), then the word falls out of the page; a far thud */
  async letgo() {
    const T = this.tpl, bRel = this.b, H = this.ctx.H;
    const r = await this.fall(bRel, T.tipAt(bRel), [this.ctx.spec.fallV?.[0] ?? 55, -20, this.ctx.spec.fallV?.[1] ?? 0.9], { friction: 0.5, restitution: 0.3, maxBeats: 8, gravity: 26, slow: (b) => (b < bRel + 0.75 ? 0.25 : Math.min(1, 0.25 + (b - bRel - 0.75) * 1.5)), out: (p) => p[1] > H + 140 });
    this.key(bRel, "turn"); this.cue(bRel, "whoosh", T.edge, 0.9, 1.2);
    this.ctx.impacts.push({ t: this.ctx.timeOfBeat(bRel), x: T.edge - 8, y: T.meta.yTop - T.meta.hs * 0.4, e: 0.9, crumbs: 16, r: T.meta.hs * 1.4 });
    const bOut = this.useFall(r, bRel, 0.5);
    if (r.gone) { this.cue(bOut + 0.6, "thud", T.edge, 0.35); this.story.fell++; } else this.story.failed = "the word did not fall out of the page";
    this.story.released++;
    this.shot(bRel, bOut, (b, st, wp) => [Math.max(wp[0], T.edge + 60), Math.min(H - 300, wp[1] + 140), this.ctx.Z - 0.35, 0.12]);
    this.shot(bOut, bOut + 1.2, () => [T.edge + 80, H - 300, this.ctx.Z - 0.35, 0.3]);
    T.bOut = bOut;
  },
  /** it sits down hard, watches, gets up lighter and stretches */
  async plop() {
    const T = this.tpl, b0 = this.b, bUp = Math.max(b0 + 2.5, Math.ceil(T.bOut + 0.25));
    // where it sits down hard: a spot where the plop and the getting up cover no letter (checked in pixels)
    const CHEER = { ...POSE.stand, sq: 1.06, armL: [165, 10], armR: [165, 10], tilt: -6 };
    // knees up or knees forward, whichever sits clear of the letters here (every tilt it takes while it sits)
    let plop = PLOP, spot = null;
    for (const k of [1, -1]) { const P = { ...PLOP, kneeL: k, kneeR: k };
      spot = await this.clearSpot(this.at.x - 10, T.yRef, 1, [P, { ...P, face: "smile", lean: -8, tilt: 4, look: 0.8 }, { ...P, lean: -8, tilt: 16, look: 0.8 }, { ...P, face: "oh", lean: -8, tilt: 16, look: 0.8 }], { seated: true, reach: 24, also: [POSE.crouch, POSE.stand, CHEER] });
      if (spot !== null) { plop = P; break; } }
    if (spot === null) { // nowhere clear to sit down hard: it stands and watches the word go, then stretches
      this.standAt(b0, bUp + 1, this.at, 1, (b) => ({ ...POSE.oh, lean: -6 + 4 * Math.sin(b * 1.2), tilt: 12, look: 0.8, face: b < b0 + 2 ? "oh" : "smile" }));
      this.b = bUp + 1; await ACTS.cheer.call(this, { beats: 1 });
      this.shot(T.bOut + 1.2, this.b + 1, (b, st) => [st.root[0] + 60, st.root[1] - 120, this.ctx.Z, 0.6]);
      return;
    }
    this.at = { x: spot + 10, y: T.yRef };
    const ax = this.at.x, xs = ax - 10, gy = this.ter.foot(xs, T.yRef) ?? T.yRef; // captured now: the closures run later
    this.add(b0, bUp, (b) => { const u = ease.out((b - b0) / 0.5), x = ax - 10 * u; const p = b < b0 + 0.5 ? mix({ ...POSE.oh, lean: -20 }, plop, u) : { ...plop, face: b < b0 + 2 ? "oh" : "smile", tilt: 10 + 6 * Math.sin((b - b0) * 1.2), look: 0.8, lean: -8 }; return { root: [x, gy + 1], pose: p, facing: 1, seated: true }; });
    this.cue(b0 + 0.5, "land", xs, 0.6);
    // up again: the feet come down first (from the plop), then it rises through a crouch
    this.add(bUp, bUp + 1, (b) => {
      const u = ease.smooth(b - bUp), pl = stand(this.ter, this.kind, this.U, { x: xs, yRef: T.yRef, facing: 1, to: POSE.stand })(b), v = Math.min(1, u / 0.6);
      const feet = { footL: PLOP.footL.map((q, i) => q + (pl.pose.footL[i] - q) * v), footR: PLOP.footR.map((q, i) => q + (pl.pose.footR[i] - q) * v) };
      pl.pose = Object.assign(u < 0.6 ? mix(PLOP, POSE.crouch, v) : mix(POSE.crouch, POSE.stand, (u - 0.6) / 0.4), u < 0.6 ? feet : { footL: pl.pose.footL, footR: pl.pose.footR }, { kneeL: 1, kneeR: 1 });
      if (u < 0.6) { pl.seated = true; pl.root = [xs, gy + 1]; }
      return pl;
    });
    this.at = { x: xs, y: T.yRef }; this.b = bUp + 1;
    await ACTS.cheer.call(this, { beats: 1 });
    this.shot(T.bOut + 1.2, this.b + 1, (b, st) => [st.root[0] + 60, st.root[1] - 120, this.ctx.Z, 0.6]);
  },
};

function pushHands(D, st, wp) {
  const bx = D.piece.box, [x, y, a] = wp, c = Math.cos(a), s = Math.sin(a), pt = (lx, ly) => [x + c * lx - s * ly, y + s * lx + c * ly];
  // palms flat against the word's back end, just outside its ink
  const hi = pt(bx.x0 - 3 * D.U, (bx.y0 + bx.y1) * 0.25 - 6), lo = pt(bx.x0 - 3 * D.U, (bx.y0 + bx.y1) * 0.5 + 6);
  return { armL: handTarget(hi, st.root, D.U, st.pose, 1), armR: handTarget(lo, st.root, D.U, st.pose, 1), elbow: -1 };
}

/** the underline under the ledge sentence, below its descenders */
export function inkPath() {
  const G = this.G, kept = G.filter((g) => g.block === "keep"), M = this.tpl.meta;
  const bottom = Math.max(...kept.map((g) => g.y + Math.max(...g.hull.map((h) => h[1]))));
  const x0 = Math.min(...kept.map((g) => g.left)) - 4, x1 = (this.tpl.inkEnd ?? this.tpl.edge) + 4, y = bottom + M.size * 0.16, pts = [];
  for (let k = 0; k <= 56; k++) { const u = k / 56; pts.push([x0 + (x1 - x0) * u, y + Math.sin(u * 9.1) * 1.3 + u * 2.5 - (u > 0.95 ? (u - 0.95) * 60 : 0)]); }
  return { pts, w: 3.6, kind: "underline" };
}

/** the credit as a colophon under the column (the friend works on the ledge at the top) */
export function creditAt(lay, { W, H }) { return { x: lay.meta.xL, y: Math.round(H - H * 0.03) }; }
