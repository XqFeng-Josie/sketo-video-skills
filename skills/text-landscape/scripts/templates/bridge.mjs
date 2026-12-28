// BRIDGE · cross over. Two banks of the text with a gap between them that the friend cannot jump. On the near
// bank stands a tower: the kept sentence, standing on end. The friend comes along the near bank, looks across,
// looks down, steps back, then pushes the tower on the beats; on a strong beat the sentence topples across the
// gap (physics on the letters' own hulls) and lies there as a bridge. The friend hops onto it (it flexes),
// walks across, reaches the far bank, cheers and sits; a line of ink under the bridge.
// Two settings share the story:
//   竖排 (Chinese, vertical): columns of characters standing on one baseline, read right to left; their ragged
//     tops are a skyline; the tower is the kept sentence set as a column on a stub of text; it falls left.
//   横排 / English: two blocks of justified lines with a canyon between; the tower is the kept sentence set on
//     its spine (reading upward) at the near bank's edge; it falls right and lands reading left to right.
// Before the film the topple is simulated; if the sentence does not land across the gap, the layout is changed
// (a narrower gap, a lower far bank, a different push) and tried again, a bounded number of times.
import { POSE, stand, hop, mix, ease, handTarget } from "../motion.mjs";
import { ACTS } from "../story.mjs";
import { polyOf } from "../terrain.mjs";

export const meta = { name: "bridge", lang: ["en", "zh"], setting: ["horizontal", "vertical"], piece: "keep" };
export const walkOnPiece = true;

export const story = [
  ["approach", "intro", { at: "start", look: "far", beats: 1, face: 0 }],
  ["approach", "approach", {}],
  ["act", "hesitate", {}],
  ["act", "topple", {}],
  ["turn", "landing", {}],
  ["recover", "cross", {}],
  ["place", "arrive", {}],
  ["reveal", "sitAt", { at: "seat", face: 0 }],
  ["reveal", "ink", { beats: 1.3 }],
  ["reveal", "reveal", { beats: 4 }],
];
export const needs = { released: 1, landed: 1, crossed: 1 };
export const sizeRange = ({ zh, spec }) => (spec.setting === "vertical" ? [30, 96] : zh ? [22, 44] : [22, 46]);
export const leading = (spec) => (spec.lang === "zh" ? 1.55 : 1.3);
export const emptyMax = 3;
/** 竖排: how much of the skyline the text leaves unset, in columns' worth */
export const emptyOf = (rep, lay) => (lay.meta.vertical ? Math.floor(Math.max(0, lay.meta.capacity - (rep.used ?? 0)) / (lay.meta.maxRows * 0.3)) : null);
export const variants = ({ spec }) => (spec.setting === "vertical" ? [1.04, 1.16, 1.3, 1.45, 1.6].map((cell) => ({ cell })) : [{ near: 0.42 }, { near: 0.42, leading: spec.lang === "zh" ? 1.7 : 1.42 }, { near: 0.42, top: 0.52, leading: spec.lang === "zh" ? 1.7 : 1.42 }, { near: 0.42, top: 0.56, leading: spec.lang === "zh" ? 1.8 : 1.5 }]);
export const friendSize = ({ lead, size, lay }) => (lay.meta.vertical ? Math.min(lay.meta.em * 2.4, lay.meta.pitch * 1.9) : lead * 2.6);
const MAX_TRIES = 6;

export async function layout(o) { return o.spec.setting === "vertical" ? layoutV(o) : layoutH(o); }

// ---------------------------------------------------------------- 竖排
async function layoutV({ W, H, size, spec, variant = {} }) {
  // cell: the character pitch down a column; a short text is set more openly (疏排) so it still fills the page
  const cell = variant.cell ?? 1.04, em = Math.round(size * cell), pitch = Math.round(size * 1.5), yB = Math.round(H - H * 0.045), top = Math.round(H * 0.085);
  const maxRows = Math.floor((yB - top) / em), K = [...spec.keep.replace(/\s+/g, "")].length, try_ = variant.try ?? 0;
  const S = Math.max(3, maxRows - K - 1 - Math.min(2, try_ >> 1));
  if (S + K > maxRows) return { error: `the kept sentence "${spec.keep}" (${K} 字) is too long to stand as a tower in ${spec.format}; shorten it` };
  const xr = W - Math.round(W * 0.075) - size / 2, xl = Math.round(W * 0.075) + size / 2;
  const L = K * em, gapK = [0.4, 0.34, 0.28, 0.4, 0.34, 0.28][try_] ?? 0.28; let G = Math.max(pitch * 1.2, Math.min(L * gapK, L - em * 2.2));
  const cols = [];
  // near: two columns rising toward the tower; the last is the friend's platform, level with the sentence's middle
  const plat = Math.min(maxRows - 1, S + Math.round(K * 0.42));
  // the first column stands to the top of the page (the poster's skyline keeps its height after the tower falls)
  cols.push({ x: xr, n: maxRows - 1, part: "near" }, { x: xr - pitch, n: plat, part: "near" });
  let xk = xr - 2 * pitch; cols.push({ x: xk, n: S, part: "stub" });
  // far: supports level with the stub under the whole fallen sentence, then columns rising to full height
  let x = xk - size / 2 - G - size / 2; const foot = xk - size / 2 - L;
  while (x > foot - pitch * 0.2 && x >= xl) { cols.push({ x, n: S + (try_ % 2 ? 0 : 0), part: "support" }); x -= pitch; }
  const rise = [S + 2, Math.min(maxRows, S + 4), maxRows - 1, maxRows - 3, maxRows - 1];
  for (let j = 0; x >= xl; j++, x -= pitch) cols.push({ x, n: Math.min(maxRows, rise[Math.min(j, rise.length - 1)]), part: "far" });
  // the columns span the page from margin to margin (no band of paper left over at the far side)
  { const xLast = Math.min(...cols.map((c) => c.x)), k = Math.min(1.25, (xr - xl) / Math.max(1, xr - xLast)); if (k > 1.001) { for (const c of cols) c.x = Math.round(xr - (xr - c.x) * k); G *= k; xk = cols.find((c) => c.part === "stub").x; } }
  if (cols.filter((c) => c.part === "support").length < 2) return { error: `no room for the far bank in ${spec.format}; shorten the kept sentence` };
  return {
    meta: { vertical: true, dir: -1, em, pitch, yB, K, S, cols, xk, size, G, L, plat, maxRows, capacity: cols.reduce((a, c) => a + c.n, 0) },
    blocks: [
      { id: "body", role: "terrain", vertical: true, script: "han", repeat: false, cell, text: spec.text, slots: cols.map((c) => ({ x: c.x, y0: yB - c.n * em, y1: yB })) },
      { id: "keep", role: "kept", vertical: true, script: "han", natural: true, keepAll: true, cell, text: spec.keep.replace(/\s+/g, ""), slots: [{ x: xk, y0: yB - (S + K) * em, y1: yB - S * em }] },
    ],
  };
}

// ---------------------------------------------------------------- 横排 / English
async function layoutH({ W, H, size, lead, spec, measure, zh, variant = {} }) {
  const xL = Math.round(W * 0.075), xR = W - xL, try_ = variant.try ?? 0, block = zh ? { script: "han", hyphenate: false } : {};
  const yTop = Math.round(H * (variant.top ?? (H / W > 1.5 ? 0.47 : H / W > 1.1 ? 0.46 : 0.42))), Lmax = yTop - Math.round(H * 0.13);
  const gapL = Math.round(xL + (xR - xL) * (variant.near ?? 0.3));
  // a Latin sentence is set in capitals: a level deck to walk across when it lies down (lowercase ascenders would
  // stand in front of the friend's legs)
  const deck = zh ? spec.keep : spec.keep.toUpperCase();
  const w1 = zh ? [...deck].length * size : await measure(deck, "body", size);
  let ts = Math.floor(size * Math.min(Lmax, (xR - gapL) * 0.97) / w1);
  ts = Math.min(ts, Math.round(size * 4.2));
  if (ts < size * 0.95) return { error: `the kept sentence "${spec.keep}" is too long to stand as a tower in ${spec.format}; shorten it` };
  const L = Math.round(zh ? [...deck].length * ts : await measure(deck, "tower", ts));
  // a gap that reads as a gap (a canyon, not a gutter between two columns): wide, never past the sentence's balance
  const gapK = [0.42, 0.38, 0.34, 0.42, 0.38, 0.34][try_] ?? 0.34, G = Math.round(Math.max(lead * 2.6, W * 0.14, Math.min(L * gapK, L - ts * 1.6)));
  if (G > L * 0.45) return { error: `the kept sentence "${spec.keep}" is too short to span a gap the friend can't jump; use a longer one` };
  const gapR = gapL + G;
  if (xR - gapR < size * (zh ? 5 : 6)) return { error: `no room for the far bank in ${spec.format}; shorten the kept sentence` };
  // the near bank: its first line indented twice (two small steps up toward the tower); the far bank level with it
  const slots = [];
  if (gapL - xL < size * (zh ? 6 : 7)) return { error: `the near bank is too narrow for type this size` };
  const yEnd = H - Math.round(H * (spec.credit ? 0.075 : 0.045));
  // the sky left of the tower holds the opening of the text (the tower's fall sweeps only the right), so the
  // top of the page is never a band of empty paper; it stops well above the near bank, where the friend walks
  const towerLeft = gapL - ts * 0.95, upper = [];
  for (let y = Math.round(H * 0.13 + size); y <= yTop - lead * 3.2; y += lead) upper.push({ x0: xL, x1: Math.round(towerLeft - size * 0.9), y, track: 0.03, bank: "sky", rag: zh ? undefined : "right" });
  if (upper.length && upper[0].x1 - upper[0].x0 < size * 6) upper.length = 0;
  slots.push(...upper);
  for (let y = yTop; y <= yEnd; y += lead) slots.push({ x0: xL, x1: gapL, y, track: 0.03, bank: "near", rag: zh ? undefined : "left" }); // the cliff faces are straight; the outer edges ragged
  const yFar = yTop + (try_ >= 3 ? lead : 0);
  for (let y = yFar; y <= yEnd; y += lead) slots.push({ x0: gapR, x1: xR, y, track: 0.03, bank: "far", rag: zh ? undefined : "right" });
  return {
    fonts: { tower: ts },
    meta: { vertical: false, dir: 1, xL, xR, gapL, gapR, G, L, yTop, yFar, ts, size, lead },
    blocks: [
      { id: "body", role: "terrain", text: spec.text, repeat: false, slots, ...block },
      { id: "keep", role: "kept", natural: true, keepAll: true, font: "tower", text: deck, slots: [{ x0: 0, x1: L + 10, y: -1000 }], ...block },
    ],
  };
}

export const movers = (G) => [...G.keys()].filter((i) => G[i].block === "keep");

// the tower's standing pose: English stands its line on end (reading upward) at the near bank's edge
export function standTower(ctx, M) {
  if (M.vertical) return;
  const G = ctx.glyphs, ids = movers(G), ys = ids.map((i) => G[i].y), base = Math.max(...ids.map((i) => G[i].y + Math.max(...G[i].hull.map((h) => h[1]))));
  const x0 = Math.min(...ids.map((i) => G[i].left)), desc = base - G[ids[0]].base;
  // rotate -90° about the line's left end on its baseline: the text reads bottom to top; its foot at the bank's top
  const px = M.gapL - desc - 1, py = Math.min(...ctx.glyphs.filter((g) => g.block === "body" && g.base <= M.yTop + 1).map((g) => g.y + Math.min(...g.hull.map((h) => h[1])))) - 1;
  for (const i of ids) { const g = G[i], dx = g.x - x0, dy = g.y - G[ids[0]].base; g.x = px + dy; g.y = py - dx; g.a = (g.a || 0) - Math.PI / 2; }
  M.towerFoot = [px, py];
}

export function places(ctx, M) {
  standTower(ctx, M);
  const G = ctx.glyphs, body = G.filter((g) => g.block === "body"), S = {}, route = [];
  const topAt = (pred) => Math.min(...G.filter(pred).map((g) => g.y + Math.min(...g.hull.map((h) => h[1]))));
  if (M.vertical) {
    const colTop = M.cols.map((c, i) => topAt((g) => g.block === "body" && g.line === i));
    M.colTop = colTop;
    S.start = { x: M.cols[0].x, y: colTop[0] + 6 }; S.plat = { x: M.cols[1].x - M.size * 0.08, y: colTop[1] + 6 };
    route.push("start", "plat");
    const far = M.cols.map((c, i) => ({ c, i })).filter((o) => o.c.part === "far" && Number.isFinite(colTop[o.i]));
    far.forEach((o, k) => { S[`far${k}`] = { x: o.c.x, y: colTop[o.i] + 6 }; });
    M.farN = far.length;
    const sup = M.cols.map((c, i) => ({ c, i })).filter((o) => o.c.part === "support" && Number.isFinite(colTop[o.i])).at(-1);
    if (sup) S.supportEnd = { x: sup.c.x, y: colTop[sup.i] + 6 };
  } else {
    const yRef = M.yTop - 0.5 * M.size;
    const row = body.filter((g) => Math.abs(g.base - M.yTop) < 2 && g.x < M.gapL), firstLeft = row.length ? Math.min(...row.map((g) => g.left)) : M.xL;
    S.start = { x: firstLeft + ctx.U * 14, y: yRef }; // the near bank is ragged on its outer edge: start on its first letters
    S.plat = { x: M.gapL - ctx.U * 34, y: yRef };
    S.farTop = { x: M.gapR + ctx.U * 30, y: M.yFar - 0.5 * M.size };
  }
  return { spots: S, route };
}

export async function prepare(D, ctx) {
  const T = D.tpl, M = T.meta;
  D.piece.pose = D.piece.rest.slice(); D.pieceSeg(-100, -99, () => ({ pose: D.piece.rest, lift: 0 }));
  if (!M.vertical) { const e = D.box(D.piece.rest); T.spots.plat = { x: e.left - D.U * 44, y: T.spots.plat.y }; }
  T.spots.far = M.vertical ? T.spots.far0 ?? T.spots.supportEnd ?? { x: M.xk - M.G - M.size, y: M.yB - M.S * M.em } : T.spots.farTop;
  // simulate the topple; a push that does not lay the sentence across the gap is tried again another way
  const pushes = [[-15, 0, -0.5], [-30, 0, -0.8], [-8, -10, -0.35], [-45, -10, -1.1], [-20, 0, -0.65]], tryNote = [];
  for (const v of pushes) {
    const vel = [v[0] * -M.dir, v[1], v[2] * -M.dir], r = await D.fall(0, pivotPose(D, 0.02), vel, { friction: 0.9, restitution: 0.08, density: 2, maxBeats: 8, restSpeed: 30, damping: [0.25, 1.4] });
    // the friend stands where it pushes, arms out: the falling tower must not pass through it
    const pl = T.spots.plat, me = { root: [pl.x - M.dir * D.U * 4, (D.ter.foot(pl.x, pl.y) ?? pl.y) + 1], pose: { ...POSE.stand, lean: 14 }, facing: M.dir };
    const verdict = D.hitsFriend(r, () => me, { skip: 2 }) ? { ok: false, note: "it would fall through the friend" } : landed(D, r);
    tryNote.push(verdict.note);
    if (verdict.ok) { T.push = vel; T.trial = r; T.bridgeTry = { ok: true, note: verdict.note }; return; }
  }
  T.bridgeTry = { ok: false, note: tryNote.at(-1) };
}

/** the tower turned a little about its foot (the corner it falls over) */
function pivotPose(D, a) {
  const M = D.tpl.meta, [x, y, a0] = D.piece.rest, e = D.box(D.piece.rest);
  const pv = M.dir > 0 ? [e.right, e.bottom] : [e.left, e.bottom], c = Math.cos(a * M.dir), s = Math.sin(a * M.dir), dx = x - pv[0], dy = y - pv[1];
  return [pv[0] + c * dx - s * dy, pv[1] + s * dx + c * dy, a0 + a * M.dir];
}

/** did the sentence land across the gap: at rest, lying flat, its two ends on the two banks */
function landed(D, r) {
  const M = D.tpl.meta;
  if (!r.rest) return { ok: false, note: "it did not come to rest" };
  const e = D.box(r.pose), flat = Math.abs(Math.sin(r.pose[2] - D.piece.rest[2])) > 0.9976; // within about 4° of level
  if (!flat) return { ok: false, note: "it came to rest more than 4° off level" };
  const lo = M.vertical ? M.xk - M.size / 2 - M.G : M.gapL, hi = M.vertical ? M.xk - M.size / 2 : M.gapR;
  const bankY = M.vertical ? M.yB - M.S * M.em : M.yTop;
  if (e.bottom > bankY + M.size * 0.8) return { ok: false, note: "it fell into the gap" };
  // it pivots over the near bank's corner, so its near end reaches that corner and its weight lies on the far bank
  const nearEnd = M.dir > 0 ? lo - e.left : e.right - hi, farOn = M.dir > 0 ? e.right - hi : lo - e.left;
  if (nearEnd < -M.size * 0.3 || farOn < M.size * 0.8) return { ok: false, note: "it does not reach across the gap" };
  return { ok: true, note: `lies flat across the ${Math.round(M.G)} px gap, ${Math.round(farOn)} px onto the far bank` };
}

export const acts = {
  /** along the near bank to the platform beside the tower */
  async approach() {
    const T = this.tpl, M = T.meta;
    if (M.vertical) await ACTS.hops.call(this, { path: ["plat"], apex: 34 });
    else await ACTS.walkTo.call(this, { to: "plat" });
    this.facing = M.dir;
  },
  /** looks across with a hand at its brow, looks down, steps back */
  async hesitate() {
    const s = this.at, f = this.facing, b0 = this.b;
    this.standAt(b0, b0 + 2, s, f, (b) => (b < b0 + 1 ? { ...POSE.stand, lean: 14, tilt: 8, armR: [60, 24], armL: [60, 24], face: "squint" } : { ...POSE.stand, lean: 14, tilt: 20, look: 0.6, face: "oh", armL: [45, 30], armR: [45, 30] }));
    const back = { x: s.x - f * this.U * 6, y: s.y };
    this.standAt(b0 + 2, b0 + 3, back, f, { ...POSE.stand, lean: -8, tilt: -16, face: "smile", look: -0.4 }, { ...POSE.stand, lean: 14, tilt: 20, face: "oh" });
    this.shot(b0, b0 + 3, (b, st) => [st.root[0] + f * (b < b0 + 1 ? 160 : 90), st.root[1] - (b < b0 + 1 ? 90 : 40), this.ctx.Z - 0.3, 0.5]);
    this.at = back; this.b = b0 + 3;
  },
  /** hands on the tower, a push on each beat (it shivers and creaks), and on a strong beat it goes */
  async topple() {
    const T = this.tpl, M = T.meta, s = this.at, f = this.facing, b0 = this.b;
    let bGo = Math.ceil(b0 + 2.5); while (bGo % 4 !== 0 && bGo - b0 < 4.6) bGo++; if (bGo % 2) bGo++;
    const shiver = (b) => (b > b0 + 1 && b < bGo ? Math.exp(-(b - Math.floor(b)) * 7) * 0.012 : 0);
    // leaning into it from arm's length (its head never goes into the tower)
    this.standAt(b0, bGo + 0.6, { x: s.x - f * this.U * 4, y: s.y }, f, (b) => { const k = b - Math.floor(b), sh = b > b0 + 1 ? Math.exp(-k * 6) : 0; return { ...POSE.stand, lean: (b < b0 + 1 ? 6 + 8 * (b - b0) : 14 + 5 * sh) + (b > bGo ? 4 : 0), sq: 0.95, face: b > bGo ? "oh" : "squint" }; });
    this.pieceSeg(b0, bGo, ({ bF }) => ({ pose: pivotPose(this, shiver(bF)), lift: 0 }));
    this.hold(b0 + 0.3, bGo, (st) => { const e = this.box(this.piece.rest), xh = f > 0 ? e.left - 2 : e.right + 2, yh = st.root[1] - 50 * this.U; return { armL: handTarget([xh, yh], st.root, this.U, st.pose, f), armR: handTarget([xh, yh + 16 * this.U], st.root, this.U, st.pose, f), elbow: -1 }; });
    for (let b = Math.ceil(b0 + 1); b < bGo; b++) this.cue(b, "creak", M.vertical ? M.xk : M.gapL, 0.45);
    this.cue(bGo, "crack", M.vertical ? M.xk : M.gapL, 1); this.key(bGo, "turn");
    this.shot(b0, bGo + 0.3, (b, st) => [st.root[0] + f * 70, st.root[1] - 150, this.ctx.Z + 0.25, 0.4]);
    this.b = bGo; T.bGo = bGo; this.story.released++;
  },
  /** the fall, as simulated before the film (or, if no push worked, the best try) */
  async landing() {
    const T = this.tpl, M = T.meta, bGo = this.b;
    const r = await this.fall(bGo, pivotPose(this, 0.02), T.push ?? [15 * M.dir, 0, 0.5 * M.dir], { friction: 0.9, restitution: 0.08, density: 2, maxBeats: 8, restSpeed: 30, damping: [0.25, 1.4] });
    const bRest = this.useFall(r, bGo, 0.35);
    const ok = landed(this, r).ok; if (ok) this.story.landed++; else this.story.failed = "the sentence did not land across the gap";
    const e = this.box(r.pose);
    for (const x of [e.left + 20, e.right - 20]) this.ctx.impacts.push({ t: this.ctx.timeOfBeat(Math.min(bRest, bGo + 1.4)), x, y: e.bottom, e: 0.9, crumbs: 14, r: M.size * 2.6 });
    const H = this.ctx.H, W = this.ctx.W;
    this.shot(bGo + 0.3, bRest + 1, (b, st, wp) => [wp[0], Math.min(H - 250, wp[1] + 40), Math.max(1.2, this.ctx.Z - 0.9), 0.3]);
    this.b = Math.ceil(Math.max(bRest, bGo + 1.6) * 2) / 2;
    T.bridge = { e, y: e.top };
  },
  /** onto the fallen sentence (a hop that lands on the beat), across it as it flexes, off the far end */
  async cross() {
    const T = this.tpl, M = T.meta, e = T.bridge.e, f = M.dir;
    this.ter.setDynamic(this.ids.map((i) => polyAt(this, i)));
    // the fallen sentence may lie at a slight slope: the walking line follows its top from end to end
    const on = f > 0 ? e.left + this.U * 26 : e.right - this.U * 26, off = f > 0 ? e.right - this.U * 26 : e.left + this.U * 26;
    const topAt = (x) => { let best = null; for (const i of this.ids) { const p = polyAt(this, i), xs = p.map((q) => q[0]); if (x < Math.min(...xs) - 4 || x > Math.max(...xs) + 4) continue; const y = Math.min(...p.map((q) => q[1])); if (best === null || y < best) best = y; } return best; };
    const yOn = (topAt(on) ?? e.top) + 6, yOff = (topAt(off) ?? e.top) + 6, line = (x) => yOn + (yOff - yOn) * Math.min(1, Math.max(0, (x - on) / (off - on)));
    await ACTS.hops.call(this, { path: [{ x: on, y: yOn }], apex: 24 });
    T.onAt = this.b - 1;
    await ACTS.walkTo.call(this, { to: { x: off, y: yOff }, lift: 9, band: M.size * 0.3, yLine: line });
    T.offAt = this.b; this.story.crossed++;
    // the fallen sentence flexes under the friend's feet and bounces when it lands on it
    this.bend = (bF, st) => { if (bF < T.onAt || bF > T.offAt + 1.5) return null; const L = e.right - e.left, on = bF <= T.offAt && !st.air, land = bF > T.onAt + 1 ? 16 * Math.exp(-(bF - T.onAt - 1) * 3) * Math.cos((bF - T.onAt - 1) * 9) : 0; return { x0: e.left, L, at: st.root[0], amp: (on ? 7 : 0) + land }; };
  },
  /** at the far end: (竖排) up the rising far columns; a cheer on the beat; the seat is chosen here */
  async arrive() {
    const T = this.tpl, M = T.meta, e = T.bridge.e;
    if (M.vertical && M.farN >= 2) {
      this.ter.setDynamic([]);
      await ACTS.hops.call(this, { path: ["far0", "far1"], apex: 30 });
      const c = this.at; T.spots.seat = { x: c.x + M.size * 0.42, y: c.y }; T.seatFace = 1;
    } else if (M.vertical) { T.spots.seat = { x: e.left + this.U * 3, y: this.at.y }; T.seatFace = -1; } // at the far end, legs over it
    else { T.spots.seat = { x: M.dir > 0 ? e.right - this.U * 6 : e.left + this.U * 6, y: this.at.y }; T.seatFace = -M.dir; T.seatLong = true; } // on the bridge, legs along it, looking back
    await ACTS.cheer.call(this, { beats: 1 });
    this.ter.setDynamic(M.vertical && M.farN >= 2 ? [] : this.ids.map((i) => polyAt(this, i)));
    this.shot(this.b - 3, this.b + 2, (b, st) => [st.root[0] - M.dir * 80, st.root[1] - 100, this.ctx.Z - 0.2, 0.4]);
  },
};

function polyAt(D, i) {
  const k = D.ids.indexOf(i), [x, y, a] = D.piece.pose, [lx, ly, la] = D.piece.local[k], c = Math.cos(a), s = Math.sin(a);
  return polyOf(D.G[i], [x + c * lx - s * ly, y + s * lx + c * ly, a + la]);
}

/** the sag of the fallen sentence at x (used for its letters and for the friend's feet on it) */
export function sagAt(bend, x) { if (!bend) return 0; const u = Math.min(1, Math.max(0, (x - bend.x0) / bend.L)); return bend.amp * Math.sin(Math.PI * u) * Math.max(0.25, 1 - Math.abs(x - bend.at) / bend.L); }

/** the underline: under the fallen sentence, spanning the gap like the bridge's own line */
export function inkPath() {
  // across the gap only: under the bridge's span, never over the letters it rests on
  const M = this.tpl.meta, e = this.tpl.bridge.e, y = e.bottom + this.ctx.size * 0.18, pts = [];
  const lo = (M.vertical ? M.xk - M.size / 2 - M.G : M.gapL) + M.size * 0.25, hi = (M.vertical ? M.xk - M.size / 2 : M.gapR) - M.size * 0.25;
  for (let k = 0; k <= 40; k++) { const u = k / 40; pts.push([lo + (hi - lo) * u, y + Math.sin(u * 6.5) * 1.4 + Math.sin(Math.PI * u) * 7]); }
  return { pts, w: 3.4, kind: "underline" };
}

/** the credit just above where the text begins (the tower's height leaves the top of the page to the sky) */
export function creditAt(lay, { W, H }) {
  const M = lay.meta;
  if (M.vertical) return { x: Math.round(W * 0.075), y: Math.round(H * 0.06) }; // the far side's sky, clear of the standing tower
  return { x: M.xR, y: Math.round(H - H * 0.03), align: "right" }; // a colophon under the far bank, clear of the tower and the bridge
}
