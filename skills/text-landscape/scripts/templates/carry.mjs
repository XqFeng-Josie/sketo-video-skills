// CARRY · keep going. The text is set as a staircase: flush right, each step two lines justified to the same
// measure (so its riser is a clean vertical edge), each step a big tread narrower than the one below, standing
// on a full landing line and a ground of justified lines. The kept sentence is the top line, and its key word
// has fallen out of it: it lies at the foot of the stairs. The friend picks the word up, carries it up the
// steps overhead, slips, and the word tumbles back down (physics); it goes back for it, climbs again, sets it
// into its place, sits on the top step, and underlines the sentence.
import { POSE, hop, ease } from "../motion.mjs";
import { ACTS } from "../story.mjs";

export const meta = { name: "carry", lang: ["en", "zh"], setting: ["horizontal"], piece: "key" };

export const story = [
  ["approach", "intro", { at: "foot", look: "piece", beats: 1 }],
  ["approach", "walkTo", { to: "grab" }],
  ["act", "lift", { upright: false }],
  ["act", "walkTo", { to: "riser", heavy: 0.5, carry: true }],
  ["act", "climb", { to: "slip", carry: true }],
  ["setback", "slip", { ok: function (pose) { return !!beside(this, pose) && clearOf(this, pose); }, prefer: function (pose) { const b = beside(this, pose), a = Math.abs(Math.atan2(Math.sin(pose[2]), Math.cos(pose[2]))); return (b && b.j === (this.at.step ?? 0) + 1 ? 1 : 0) + (Math.min(a, Math.PI - a) < 0.2 ? 2 : 0); } }], // lying flat (a word leaning on a riser stands in the friend's way back down)
  ["recover", "fetch", {}],
  ["recover", "climb", { to: "top", carry: true }],
  ["place", "walkTo", { to: "before", heavy: 0.4, carry: true }],
  ["place", "place", {}],
  ["reveal", "inkWalk", { to: "sitWalk" }],
  ["reveal", "sitAt", { at: "sit", face: -1 }],
  ["reveal", "reveal", { beats: 3.5 }],
];

/** the parts of the kept line: before the key word, the key word, after it */
export function keepParts(keep, key, zh) {
  const i = keep.indexOf(key);
  if (i < 0) return null;
  return [keep.slice(0, i).trimEnd(), key, keep.slice(i + key.length)];
}

/** the page's side margins: the column narrows when the text is too short to fill the page at a size the stairs allow */
export const variants = ({ zh }) => [
  { inset: 0.075 }, { inset: 0.075, leading: zh ? 1.62 : 1.36 }, { inset: 0.075, leading: zh ? 1.72 : 1.45 },
  { inset: 0.075, leading: zh ? 1.62 : 1.36, rows: 3 }, { inset: 0.075, leading: zh ? 1.72 : 1.45, rows: 3 },
  { inset: 0.1, leading: zh ? 1.72 : 1.45, rows: 3 },
];

export async function layout({ W, H, size, lead, spec, measure, zh, variant = {} }) {
  const inset = variant.inset ?? 0.075, xR = W - Math.round(W * inset), xL = Math.round(W * inset);
  const [a, k, z] = keepParts(spec.keep, spec.key, zh);
  const ks = size, F = "body";
  const sp = zh ? 0 : (await measure("A B", F, ks)) - (await measure("AB", F, ks));
  const em = size, wa = a ? (zh ? [...a].length * em : await measure(a, F, ks)) : 0;
  const wk = zh ? [...k].length * em : await measure(k, F, ks);
  const zTrim = z.trimStart(), zSpace = !zh && z.length > zTrim.length;
  const wz = zTrim ? (zh ? [...zTrim].length * em : await measure(zTrim, F, ks)) : 0;
  const gapA = a && !zh ? sp : 0, gapZ = zSpace ? sp : 0, w0 = wa + gapA + wk + gapZ + wz, xTop0 = xR - w0;
  // the top step holds at least a few words and stands a clear tread out from the kept line; the bottom step
  // leaves a landing to walk on; the treads between are even
  // the landing left of the stairs holds the friend and the fallen word side by side; every tread is deep
  // enough for the friend to stand on with its elbows clear of the next riser (the friend is sized to the tread)
  const maxW = xR - xL - Math.round(wk + size * 1.6 + lead * 1.0), m1 = Math.max(w0 + size * 1.5, size * (zh ? 6 : 7.5));
  // a tread holds the friend (the word overhead rides above the next riser, so it may overhang the tread)
  const need = size * 1.9;
  let steps = 5; while (steps > 3 && (maxW - m1) / (steps - 1) < need) steps--;
  const tread = (maxW - m1) / Math.max(1, steps - 1), rows = variant.rows ?? 2;
  if (tread < need * 0.92) return { error: `the kept sentence "${spec.keep}" is too wide to leave room for stairs in ${spec.format}; shorten it` };
  const yTop = Math.round(H * (H / W > 1.5 ? 0.135 : 0.15) + size * 0.8);
  const slots = [];
  for (let i = 1; i <= steps; i++) for (let r = 0; r < rows; r++) slots.push({ x0: Math.round(xR - (m1 + (i - 1) * tread)), x1: xR, y: yTop + slots.length * lead + lead, step: i });
  const yLand = yTop + (slots.length + 1) * lead;
  slots.push({ x0: xL, x1: xR, y: yLand, landing: true });
  for (let y = yLand + lead; y <= H - Math.round(H * (spec.credit ? 0.075 : 0.045)); y += lead) slots.push({ x0: xL, x1: xR, y });
  const keepY = yTop, block = zh ? { script: "han", hyphenate: false } : {};
  const xA = xTop0, xK = xA + wa + gapA, xZ = xK + wk + gapZ;
  return {
    meta: { xR, xL, xTop0, steps, rows, yTop, lead, size, sp, wa, wk, wz, xK, slots, tread, w0 },
    blocks: [
      ...(a ? [{ id: "keepA", role: "kept", natural: true, keepAll: true, text: a, slots: [{ x0: xA, x1: xA + wa, y: keepY }], ...block }] : []),
      { id: "key", role: "key", natural: true, keepAll: true, text: k, slots: [{ x0: xK, x1: xK + wk, y: keepY }], ...block },
      ...(zTrim ? [{ id: "keepZ", role: "kept", natural: true, keepAll: true, text: zTrim, slots: [{ x0: xZ, x1: xZ + wz, y: keepY }], ...block }] : []),
      { id: "body", role: "terrain", text: spec.text, repeat: false, slots: slots.map((s) => ({ x0: s.x0, x1: s.x1, y: s.y, track: s.step ? 0.07 : 0.03, noHang: !!s.step })), ...block },
    ],
  };
}

export const movers = (G) => [...G.keys()].filter((i) => G[i].block === "key");

/** named spots and the route over the stairs, read from the set glyphs */
export function places(ctx, M) {
  const G = ctx.glyphs, body = G.filter((g) => g.block === "body");
  const rowsY = [...new Set(body.map((g) => Math.round(g.base)))].sort((p, q) => p - q);
  const stepY = [M.yTop], lefts = [M.xTop0];
  for (let i = 1; i <= M.steps; i++) {
    const ys = M.slots.filter((s) => s.step === i).map((s) => s.y), gs = body.filter((g) => Math.abs(g.base - ys[0]) < 2);
    stepY.push(ys[0]); lefts.push(gs.length ? Math.min(...gs.map((g) => g.left)) : M.slots.find((s) => s.step === i).x0);
  }
  const land = M.steps + 1, yLand = M.slots.find((s) => s.landing).y; stepY.push(yLand); lefts.push(M.xL);
  // on the top tread the kept line is at the friend's chest: it stands further back from it
const yRef = (i) => stepY[i] - 0.5 * M.size, tc = (i) => lefts[i] + Math.min((lefts[i - 1] - lefts[i]) * (i === 1 ? 0.26 : 0.32), Math.max(M.size * 0.5, lefts[i - 1] - lefts[i] - M.lead * 0.9));
  const S = { foot: { x: M.xL + 24, y: yRef(land) }, top: { x: lefts[0] + 24, y: yRef(0) }, sit: { x: lefts[0] + 4, y: yRef(0) }, sitWalk: { x: lefts[0] + 10, y: yRef(0) }, riser: { x: lefts[M.steps] - M.lead * 1.25, y: yRef(land) } };
  for (let i = 1; i <= M.steps; i++) S[`s${i}`] = { x: tc(i), y: yRef(i), step: i };
  const slip = Math.max(1, Math.min(M.steps - 1, ctx.spec.slipStep ?? Math.ceil(M.steps / 2)));
  S.slip = S[`s${slip}`];
  const keyGlyphs = G.filter((g) => g.block === "key"), keyLeft = Math.min(...keyGlyphs.map((g) => g.left));
  S.before = { x: keyLeft - ctx.U * 40, y: yRef(0) };
  const route = ["riser"]; for (let i = M.steps; i >= 1; i--) route.push(`s${i}`); route.push("top");
  return { spots: S, route, stepY, lefts, land, yRef, rowsY };
}

/** the word did not come to rest under the friend's own arms */
function clearOf(D, pose) { const e = D.box(pose), a = D.at, half = D.U * 22; return e.right < a.x - half || e.left > a.x + half || e.top > a.y + D.ctx.lead * 0.4; }

/** where the friend can stand to pick the word up: beside it on the tread it lies on, its body clear of the
 *  riser above, its feet on letters; null if there is no room (then physics is tried again) */
function beside(D, pose, force = false) {
  const T = D.tpl, P = T.P, e = D.box(pose), wx = (e.left + e.right) / 2, half = D.U * 95 * 0.3, gap = D.U * 12;
  let j = P.land; for (let i = 1; i <= T.meta.steps; i++) if (wx >= P.lefts[i] - 4 && e.bottom < P.stepY[i] + T.meta.size * 0.4) { j = i; break; }
  if (e.bottom > P.stepY[P.land] + T.meta.size * 0.6 || e.left < T.meta.xL - 10) return force ? { j, x: Math.max(T.meta.xL + half, e.left - gap - half), face: 1 } : null;
  const riser = j === P.land ? P.lefts[T.meta.steps] : P.lefts[j - 1], floor = j === P.land ? T.meta.xL : P.lefts[j];
  const xr = e.right + gap + half * 0.6, xl = e.left - gap - half * 0.6;
  if (xr <= riser - half - D.ctx.size * 0.15) return { j, x: xr, face: -1 };
  if (xl >= floor + D.U * 9) return { j, x: xl, face: 1 };
  return force ? { j, x: Math.max(floor + D.U * 9, xl), face: 1 } : null;
}

export const acts = {
  /** recover: go back down to wherever the word came to rest, stand beside it and lift it again */
  async fetch() {
    const T = this.tpl, P = T.P, B = beside(this, this.piece.pose) ?? beside(this, this.piece.pose, true), j = B.j, xs = B.x, face = B.face;
    let bq = Math.ceil(this.b * 2) / 2 + 0.5, cur = this.at;
    for (let i = (this.at.step ?? 0) + 1; i < j && i <= T.meta.steps; i++) { const to = T.spots[`s${i}`]; this.add(bq, bq + 0.8, hop(this.ter, this.kind, this.U, { from: [cur.x, cur.y], to: [to.x, to.y], b0: bq, b1: bq + 0.5, apex: 14, facing: -1, crouch: 0.25 })); this.cue(bq + 0.5, "land", to.x, 0.5); this.key(bq + 0.5, "land"); cur = to; bq += 0.5; }
    const to = { x: xs, y: P.yRef(j), step: j === P.land ? 0 : j };
    this.add(bq, bq + 0.9, hop(this.ter, this.kind, this.U, { from: [cur.x, cur.y], to: [to.x, to.y], b0: bq, b1: bq + 0.5, apex: 14, facing: Math.sign(xs - cur.x) || -1, crouch: 0.25 }));
    this.cue(bq + 0.5, "land", xs, 0.6); this.key(bq + 0.5, "land");
    this.shot(this.b, bq + 3, (b, st) => [st.root[0] + face * 40, st.root[1] - 100, this.ctx.Z, 0.35]);
    this.at = to; this.facing = face; this.b = bq + 1;
    await ACTS.lift.call(this, { upright: true });
    if (face < 0) { this.standAt(this.b, this.b + 0.5, this.at, 1, { ...POSE.stand, sq: 0.93, face: "grin" }, { ...POSE.stand, sq: 0.93 }); this.carryOver(this.b, this.b + 0.5); this.b += 0.5; this.facing = 1; }
    if (j === P.land) await ACTS.walkTo.call(this, { to: "riser", heavy: 0.5, carry: true });
  },
  /** set the word into its slot: it lands with a tock on the beat */
  async place() {
    const s = this.at, slot = this.piece.rest.slice(), b0 = this.b, bT = Math.ceil(b0 + 1.1 - 1e-6), dur = bT - b0;
    this.standAt(b0, bT + 0.5, s, 1, { ...POSE.stand, lean: 12, face: "grin" }, { ...POSE.stand, sq: 0.93 });
    let from = null;
    // across at carry height until it is clear of the friend's head, then down into its slot
    this.pieceSeg(b0, bT, ({ bF, st }) => { if (!from) from = this.carried(this.TL.at(b0), b0); const u = ease.smooth((bF - b0) / dur), ux = ease.smooth(Math.min(1, u / 0.55)), uy = ease.smooth(Math.max(0, (u - 0.45) / 0.55)); return { pose: [from[0] + (slot[0] - from[0]) * ux, from[1] + (slot[1] - from[1]) * uy, from[2] * (1 - u)], lift: 0.7 * (1 - u) }; });
    this.pieceSeg(bT, 1e9, () => ({ pose: slot, lift: 0 }));
    this.hold(b0, b0 + dur * 0.5, (st, wp) => this.holdArms(st, wp)); // it lets the word drop the last bit into its slot
    this.cue(bT, "tock", slot[0], 0.9); this.key(bT, "place");
    this.ctx.impacts.push({ t: this.ctx.timeOfBeat(bT), x: slot[0], y: slot[1] + 10, e: 0.7, crumbs: 10 });
    this.shot(b0 - 0.6, bT + 1.5, (b, st) => [(st.root[0] + slot[0]) / 2, slot[1] - 60, this.ctx.Z + 0.35, 0.4]);
    this.story.placed++; this.carrying = false; this.b = bT + 0.5;
  },
};

/** the underline: under the whole kept line, below its descenders, in the friend's ink */
export function inkPath() {
  const G = this.G, kept = G.filter((g) => g.block === "keepA" || g.block === "key" || g.block === "keepZ");
  const bottom = Math.max(...kept.map((g) => g.hull.reduce((m, [, hy]) => Math.max(m, g.y + hy), -1e9)));
  const x0 = Math.min(...kept.map((g) => g.left)) - 4, x1 = Math.max(...kept.map((g) => g.x + g.hull.reduce((m, [hx]) => Math.max(m, hx), 0))) + 6;
  // midway between the kept line's lowest descender and the tops of the line under it (the pen touches neither)
  const below = G.filter((g) => !kept.includes(g) && g.x >= x0 - this.ctx.size && g.x <= x1 + this.ctx.size).map((g) => g.y + g.hull.reduce((m, [, hy]) => Math.min(m, hy), 1e9)).filter((t) => t > bottom - this.ctx.size * 0.2);
  const nextTop = below.length ? Math.min(...below) : bottom + this.ctx.size * 0.5, pts = [];
  // locally midway too: it eases down past a descender and up over a tall letter beneath (a hand would)
  const span = (g) => [g.x + Math.min(...g.hull.map((h) => h[0])), g.x + Math.max(...g.hull.map((h) => h[0]))], r = this.ctx.size * 0.35;
  const loc = (x) => { let lb = bottom - this.ctx.size * 0.25, lt = nextTop + this.ctx.size * 0.25;
    for (const g of kept) { const [a, b] = span(g); if (x > a - r && x < b + r) lb = Math.max(lb, g.y + Math.max(...g.hull.map((h) => h[1]))); }
    for (const g of G) { if (kept.includes(g)) continue; const t = g.y + Math.min(...g.hull.map((h) => h[1])); if (t <= bottom - this.ctx.size * 0.2) continue; const [a, b] = span(g); if (x > a - r && x < b + r) lt = Math.min(lt, t); }
    return (lb + lt) / 2; };
  const raw = []; for (let k = 0; k <= 48; k++) raw.push(loc(x0 + (x1 - x0) * k / 48));
  for (let k = 0; k <= 48; k++) { const u = k / 48; let m = 0, n = 0; for (let d = -3; d <= 3; d++) { const q = raw[Math.min(48, Math.max(0, k + d))]; m += q; n++; } pts.push([x0 + (x1 - x0) * u, m / n - 1 + Math.sin(u * 7.3) * 0.6]); }
  return { pts, w: 3.4, kind: "underline" };
}

export const needs = { lifted: 2, fell: 1, rested: 1, placed: 1 };
export const sizeRange = ({ zh }) => (zh ? [26, 58] : [27, 60]);
// the friend stands taller than a riser (so the word it carries clears the step above) and fits its tread
export const friendSize = ({ lead, lay }) => (lay.meta.rows === 3 ? lead * 3.15 : Math.max(lead * 2.05, Math.min(lead * 2.6, lay.meta.tread * 1.75)));

/** before the film: the key word has fallen out of the top line and lies at the foot of the stairs */
export async function prepare(D, ctx) {
  const T = D.tpl, M = T.meta, land = T.yRef(T.land) + 0.5 * M.size, bx = D.piece.box, w = bx.x1 - bx.x0;
  const xr = T.lefts[M.steps] - M.size * 0.9 - w / 2;
  const lying = await D.settle([xr, land - M.size * 1.6, 0.3], [-15, 0, -0.5]);
  D.piece.pose = lying; D.pieceSeg(-100, -99, () => ({ pose: lying, lift: 0.12 }));
  const e = D.box(lying);
  T.spots.grab = { x: e.left - ctx.U * 42, y: T.yRef(T.land) };
  T.spots.foot = { x: Math.max(M.xL + ctx.U * 12, Math.min(T.spots.foot.x, e.left - ctx.size * 2.2)), y: T.spots.foot.y };
}

/** the stairs read as stairs: every step indented from the one below by a real tread */
export function settingNotes(D) {
  const L = D.tpl.lefts, em = D.tpl.meta.size, out = [];
  for (let i = 1; i < L.length - 1; i++) { const t = L[i - 1] - L[i]; if (t < em * 0.85) out.push(`step ${i}'s tread is ${(t / em).toFixed(2)} em (needs 0.85)`); }
  return out;
}
export const emptyMax = 3; // a few rows of paper may stay at the foot of the page; more and it asks for another format

/** the credit as a colophon under the text (the friend works at the top of the stairs with the word overhead) */
export function creditAt(lay, { W, H }) { return { x: lay.meta.xR, y: Math.round(H - H * 0.03), align: "right" }; }

