// The story engine: who is where at any second. It knows only boxes (the page's own cards, rows, panel, button and ledges) and
// time, so it runs in Node for the checks and in the page for the pictures. The page is scaled first so that its own cards are
// about the same size on every page; every length below is a share of that. The gags are in gags.mjs, the choice in plan.mjs.
import { arc, bump, chance, clamp, D, E, key, lerp, ring, TAU, tw, u01 } from "./tools.mjs";

export const TALL = 150; // his height in the page's scaled units; a card is about 250 x 140, a row about 64 tall
const THICK = 7;         // how thick a loose card is

export function newStory(stage, film) {
  const M = window.MOTION, G = window.CAST; G.CAST.stick.K.sole = 2.5;
  const P0 = M.Poser("stick", {}), K = G.CAST.stick.K, U = TALL / 67.5, f = TALL / 131, by = new Map(stage.blocks.map((b) => [b.id, b]));
  const S = {
    stage, film, M, G, P0, K, U, f, acts: [], pk: [], rk: [], fk: [], more: [], ck: [], mods: new Map(), hits: new Map(), marks: [], shakes: [], cuts: [], snd: [], music: [], follow: [], named: [], loose: null, away: null, press: null,
    t: 0, luck: chance(film.seed ?? 1), now: null, AR: P0.ARM, st: (o) => P0.stand(o), cr: (k, o) => P0.crouch(k, o), arms: (l, le, r, re) => ({ aLa: l, aLe: le, aRa: r, aRe: re }), keyed: (ks) => (at) => M.sample(ks, at),
  };
  // ---- boxes
  S.box = (b) => { const p = typeof b === "string" ? by.get(b) : b; if (!p) throw new Error(`no part called ${b}`); return { ...p, cx: p.x + p.w / 2, cy: p.y + p.h / 2, r: p.x + p.w, b: p.y + p.h }; };
  // ---- writing the story: figure, pointer (place, turn, form, small extras), camera, cards, marks, sound
  S.act = (t, blend, fn, o = {}) => S.acts.push({ t, blend, fn, ...o });
  S.P = (t, p, ease, bulge) => S.pk.push([t, p, ease, bulge]); S.R = (t, deg, ease) => S.rk.push([t, deg, ease]); S.F = (t, form, len = 0.1) => S.fk.push([t, form, len]);
  S.extra = (t0, t1, fn) => S.more.push({ t0, t1, fn }); S.C = (t, c, ease = "sine") => S.ck.push([t, c, ease]);
  S.hit = (id, t, dy, rot = 0) => { if (!S.hits.has(id)) S.hits.set(id, []); S.hits.get(id).push([t, dy, rot]); };
  S.mod = (id, t, fn) => { if (!S.mods.has(id)) S.mods.set(id, []); S.mods.get(id).push([t, fn]); };
  S.mark = (kind, t, o) => S.marks.push({ kind, t, ...o }); S.shake = (t, a) => S.shakes.push([t, a]); S.cut = (...t) => S.cuts.push(...t); S.say = (t, kind, ...a) => S.snd.push([t, kind, ...a]); S.mood = (t0, t1, mood) => S.music.push({ t0, t1, mood });
  S.beat = (name, t0, t1) => S.named.push({ name, t0, t1 });
  // ---- where a card is
  const looseAt = (p, at) => { if (!S.loose || p.fixed) return 0; const d = Math.hypot(p.x + p.w / 2 - S.loose.x, (p.y + p.h / 2 - S.loose.y) * 1.2) / 1700, k = S.loose.t + 0.02 + d; return at < k ? 0 : E.back(clamp((at - k) / 0.28)); };
  S.block = (id, at) => {
    const p = by.get(id); let c = { x: p.x + p.w / 2, y: p.y + p.h / 2, rot: 0, d: (p.thick ?? THICK) * looseAt(p, at), up: 0, sx: 1, sy: 1, z: p.z ?? 10, out: 0, gone: false };
    for (const [t, dy, rot] of S.hits.get(id) ?? []) if (at > t) { c.y += dy * ring(at, t, 3.6, 0.55); c.rot += rot * ring(at, t, 3.2, 0.7); }
    for (const [t, fn] of S.mods.get(id) ?? []) if (at >= t) c = fn(at, c) ?? c;
    return c;
  };
  /** a point on a card's top edge: lx from its middle */
  S.onTop = (id, lx, at) => { const c = S.block(id, at), p = by.get(id), ly = (-p.h / 2 - c.d * 0.5) * c.sy; return [c.x + lx * Math.cos(c.rot) - ly * Math.sin(c.rot), c.y + lx * Math.sin(c.rot) + ly * Math.cos(c.rot)]; };
  /** the same by its x on the page */
  S.ledge = (id, x, at) => { const c = S.block(id, at), p = by.get(id); return S.onTop(id, clamp(x - c.x, -p.w / 2, p.w / 2), at); };
  /** the row of cards that share a top edge with this one, left to right */
  S.rowOf = (id) => { const b = S.box(id); return stage.blocks.filter((q) => !q.fixed && Math.abs(q.y - b.y) < 6 && Math.abs(q.h - b.h) < b.h * 0.3 + 8).sort((p, q) => p.x - q.x).map((q) => S.box(q)); };
  /** of the places he could stand on this edge, the one with the fewest words behind him, and among equals the nearest to `wish` */
  S.calm = (y, from, to, wish) => { let best = null; for (let i = 0; i <= 16; i++) { const x = lerp(from, to, i / 16), a = { x: x - 44 * f, y: y - 158 * f, r: x + 44 * f, b: y - 4 }; let busy = 0; for (const q of stage.texts ?? []) busy += Math.max(0, Math.min(a.r, q.x + q.w) - Math.max(a.x, q.x)) * Math.max(0, Math.min(a.b, q.y + q.h) - Math.max(a.y, q.y)); const s = busy + Math.abs(x - wish) * 1.5; if (!best || s < best.s) best = { s, x }; } return best.x; };
  /** how far he can run from x to the right on this row without a gap he couldn't hop */
  S.reach = (id, x) => { let r = S.box(id).r; for (const b of S.rowOf(id)) if (b.x > r - 2 && b.x - r < 90) r = b.r; return r - x; };
  /** the ground at x on a row; gaps wider than a stride are hopped */
  S.ground = (id) => { const row = S.rowOf(id), gaps = row.slice(1).map((b, i) => [row[i].r, b.x]).filter(([a, b]) => b - a > 34), on = (x) => row.find((b) => x >= b.x - 17 && x <= b.r + 17) ?? row.reduce((p, q) => (Math.min(Math.abs(q.x - x), Math.abs(q.r - x)) < Math.min(Math.abs(p.x - x), Math.abs(p.r - x)) ? q : p));
    return { row, on, y: (x, at) => S.ledge(on(x).id, x, at)[1], hop: (x) => { for (const [a, b] of gaps) { const u = (x - a + 22) / (b - a + 44); if (u > 0 && u < 1) return (14 + (b - a) * 0.3) * 4 * u * (1 - u); } return 0; } }; };
  // ---- walking: a run whose feet are planted while the body passes over them (x in his own units)
  S.stride = (x0, x, stride, o = {}) => { const a = 10, b = 15, feet = [0, 1].map((side) => { const ph = (x - x0) / stride, k0 = Math.floor((ph - side) / 2) * 2 + side; for (const k of [k0, k0 + 2]) { const px = x0 + k * stride, r = x - px; if (r >= -a && r <= b) return [-r, 0, 0]; }
      const from = x0 + k0 * stride + b, to = x0 + (k0 + 2) * stride - a, u = clamp((x - from) / (to - from)); return [lerp(-b, a, E.sine(u)), 15 * Math.sin(Math.PI * Math.pow(u, 0.8)) * (1 - 0.3 * u), 34 * Math.sin(Math.PI * clamp(u * 1.25)) - 16 * bump(u, 0.55, 0.45)]; });
    const ph = ((x - x0) / stride) * TAU, s = Math.sin(ph / 2), up = Math.cos(ph - 0.9);
    return S.st({ fLx: feet[1][0], fLy: feet[1][1], faL: feet[1][2], fRx: feet[0][0], fRy: feet[0][1], faR: feet[0][2], kL: 1, kR: 1, py: P0.base.py + 4.4 - 1.6 * up, lean: 15, tilt: -6, look: 0.9, face: "oh", eye: 1.25, slideOk: true, aLa: -42 - 46 * s, aLe: 58, aRa: 62 - 46 * s, aRe: 66, ...o }); };
  /** legs that whirl on the spot */
  S.whirl = (at, hz, o = {}) => { const a = at * TAU * hz, q = (v) => [11 * Math.cos(v) - 2, Math.max(0, 7 + 7 * Math.sin(v))], l = q(a), r = q(a + Math.PI); return S.st({ fLx: l[0], fLy: l[1], fRx: r[0], fRy: r[1], faL: 14, faR: 14, kL: 1, kR: 1, py: P0.base.py + 3.6, slideOk: true, ...o }); };
  /** the same arm angles, counted so that a blend from p goes the short way round */
  S.near = (q, p) => { for (const k of ["aLa", "aLe", "aRa", "aRe"]) q[k] -= 360 * Math.round((q[k] - p[k]) / 360); return q; };
  // ---- the pointer's tools: where a finger tip is, seen from the hand's middle
  const size = film.pointer?.size ?? 1.12 * f; S.size = size;
  S.tip = (deg) => { const x = -15.5 * size, y = -64 * size, a = deg * D; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
  /** the hand's middle when its finger tip touches (x, y) */
  S.point = (x, y, deg) => { const t = S.tip(deg); return [x - t[0], y - t[1]]; };
  S.AIM = { right: 113.6, down: 203.6, left: 293.6 }; // the arrow's own angle for each way it can point

  // ---- reading the story back
  let last = null;
  S.figure = (at) => {
    if (last && last.at === at) return last.r;
    let i = 0; while (i + 1 < S.acts.length && at >= S.acts[i + 1].t) i++;
    const a = S.acts[i], r = a.fn(at);
    if (i > 0 && at < a.t + a.blend) { const q = S.acts[i - 1].fn(a.t - 1e-4), k = E.sine(u01(at, a.t, a.t + a.blend)); r.pose = M.mix(q.pose, S.near({ ...r.pose }, q.pose), k);
      if (!a.jump) { const j = a.fn(a.t).root; r.root = [r.root[0] + (q.root[0] - j[0]) * (1 - k), r.root[1] + (q.root[1] - j[1]) * (1 - k)]; } r.spin = lerp(q.spin || 0, r.spin || 0, k); }
    r.z ??= 50; last = { at, r }; return r;
  };
  S.form = (at) => { let i = 0; while (i + 1 < S.fk.length && at >= S.fk[i + 1][0]) i++; const [t, form, len] = S.fk[i], was = i ? S.fk[i - 1][1] : form; return was === form || was === "arrow" || form === "arrow" || at >= t + len ? form : [was, form, tw(at, t, t + len)]; };
  S.pointer = (at) => { const o = { p: key(at, S.pk).slice(0, 2), rot: key(at, S.rk), sx: 1, sy: 1, form: S.form(at), over: false, hide: false }; { let i = 0; while (i + 1 < S.fk.length && at >= S.fk[i + 1][0]) i++; const t = S.fk[i][0], was = i ? S.fk[i - 1][1] : null; if (was && (was === "arrow") !== (S.fk[i][1] === "arrow") && at < t + 0.16) { const k = 1 - 0.32 * (1 - tw(at, t, t + 0.16, "back")); o.sx = o.sy = k; } }
    for (const m of S.more) if (at >= m.t0 && at < m.t1) m.fn(at, o); o.rot *= D; return o; };
  S.want = (at) => key(at, S.ck);
  S.shakeAt = (at) => { let x = 0, y = 0; S.shakes.forEach(([t0, a], i) => { const s = at - t0; if (s < 0 || s > 0.5) return; const k = a * Math.exp(-s * 11); y += k * Math.cos(s * 62); x += k * 0.5 * Math.sin(s * 47 + i); }); return [x, y]; };
  S.gone = (at) => (S.away && at > S.away.t0 ? [S.away.by[0] * tw(at, S.away.t0, S.away.t1), S.away.by[1] * tw(at, S.away.t0, S.away.t1)] : [0, 0]);
  // ---- a point of his body on the page
  S.unit = (fg, p) => { const q = fg.pose, sq = q.sq || 1, sx = (q.fx || 1) / Math.sqrt(Math.max(0.3, sq)); let x = p[0] * sx, y = p[1] * sq; if (fg.turn) { const y0 = -30, c = Math.cos(fg.turn), s = Math.sin(fg.turn); [x, y] = [x * c - (y - y0) * s, x * s + (y - y0) * c + y0]; } if (fg.spin) { const c = Math.cos(fg.spin), s = Math.sin(fg.spin); [x, y] = [x * c - y * s, x * s + y * c]; } return [fg.root[0] + x * U, fg.root[1] - (q.rise || 0) * U + y * U]; };
  S.skel = (fg) => G.skeleton(K, P0.toSk(fg.pose));
  return S;
}

/** When every gag is written: sort the tracks and turn the story round if it runs the other way. `flip` is the page's middle line, or null. */
export function finish(S, seconds, flip = null) {
  const byTime = (p, q) => p[0] - q[0]; for (const k of ["pk", "rk", "fk", "ck", "shakes", "snd"]) S[k].sort(byTime); S.acts.sort((p, q) => p.t - q.t); S.cuts = [...new Set(S.cuts)].sort((p, q) => p - q); S.marks.sort((p, q) => p.t - q.t); S.seconds = seconds;
  // a spring makes the camera's plan into one smooth move; while it follows a ride it is also told where the ride is going
  const HZ = 120, N = Math.ceil(seconds * HZ) + 2, want = guard(S, HZ, N, Array.from({ length: N }, (_, i) => S.want(i / HZ).slice())), cams = [], poms = [], add = (a, b) => [a[0] + b[0], a[1] + b[1]]; let c = want[0].slice(), v = [0, 0, 0], m = null, mv = [0, 0]; const dt = 1 / HZ;
  for (let i = 0; i < N; i++) { const at = i * dt, g = want[i], g1 = want[Math.min(N - 1, i + 1)], F = S.follow.find((q) => at > q[0] && at < q[1]), ff = F ? 1 : 0, W = F?.[2] ?? 15;
    for (let k = 0; k < 3; k++) { const a = W * W * (g[k] - c[k]) + 2 * W * ((ff * (g1[k] - g[k])) / dt - v[k]); v[k] += a * dt; c[k] += v[k] * dt; } cams.push(c.slice());
    const fg = S.figure(at), h = S.unit(fg, add(S.skel(fg).headC, [0, -16])); if (!m || Math.hypot(h[0] - m[0], h[1] - m[1]) > 90) { m = h.slice(); mv = [0, 0]; } for (let k = 0; k < 2; k++) { const a = 520 * (h[k] - m[k]) - 17 * mv[k]; mv[k] += a * dt; m[k] += mv[k] * dt; }
    const lim = (x) => 4.6 * Math.tanh(x / 4.6); poms.push([lim((m[0] - h[0]) / S.U) * (fg.pose.fx || 1), lim((m[1] - h[1]) / S.U)]); }
  guard(S, HZ, N, cams, 0.06); // the spring lags a little on fast moves; make up for it
  const samp = (L, at) => { const i = clamp(at * HZ, 0, L.length - 1.001), k = Math.floor(i), u = i - k; return L[k].map((x, j) => lerp(x, L[k + 1][j], u)); };
  S.camera = (at) => samp(cams, at); S.pom = (at) => samp(poms, at); S.flip = flip;
  return S;
}
/** The camera's plan, moved and widened just enough that his head and the pointer stay inside the picture on any page. */
function guard(S, HZ, N, L, quick = 0.1) {
  const q = S.q ?? 1, asp = S.format ? S.format.size[1] / S.format.size[0] : 9 / 16, stop = S.end ? S.end.t.wall : 1e9, f = S.f, first = Math.round(0.3 * HZ);
  const need = L.map((g, i) => { const at = i / HZ; if (at > stop) return null; const fg = S.figure(at), h = S.unit(fg, S.skel(fg).headC), low = fg.behind ? h[1] + 30 * f : Math.max(h[1] + 40 * f, fg.root[1] + 16 * f), box = [h[0] - 38 * f, h[1] - 47 * f, h[0] + 38 * f, low], p = i >= first ? S.pointer(at) : null, both = p && !p.hide ? [Math.min(box[0], p.p[0] - 40 * f), Math.min(box[1], p.p[1] - 46 * f), Math.max(box[2], p.p[0] + 40 * f), Math.max(box[3], p.p[1] + 46 * f)] : box; for (const [a, b, id] of S.keep ?? []) if (at >= a && at <= b) { const c = S.block(id, at), q = S.stage.blocks.find((x) => x.id === id), hw = q.w / 2 + 10, hh = q.h / 2 + 10; both[0] = Math.min(both[0], c.x - hw); both[1] = Math.min(both[1], c.y - hh); both[2] = Math.max(both[2], c.x + hw); both[3] = Math.max(both[3], c.y + hh); } return [box, both]; });
  const smooth = (A, sec) => { const r = Math.round(sec * HZ); let out = A; for (let k = 0; k < 2; k++) { const sum = [0]; for (const x of out) sum.push(sum.at(-1) + x); out = out.map((_, i) => { const a = Math.max(0, i - r), b = Math.min(N, i + r + 1); return (sum[b] - sum[a]) / (b - a); }); } return out; }, wide = (A, sec) => { const r = Math.round(sec * HZ); return A.map((_, i) => { let m = 0; for (let j = Math.max(0, i - r); j <= Math.min(N - 1, i + r); j++) if (Math.abs(A[j]) > Math.abs(m)) m = A[j]; return m; }); };
  // wider first, if the two are further apart than the picture is wide
  const span = smooth(wide(L.map((g, i) => { if (!need[i]) return 0; const b = need[i][1], w = Math.max(b[2] - b[0], (b[3] - b[1]) / asp) * 1.04; return clamp(w - g[2] * q, 0, g[2] * q * 0.3) / q; }), 0.14), 0.12); L.forEach((g, i) => { g[2] += span[i]; });
  for (let turn = 0; turn < 4; turn++) for (const [k, side] of [[0, 1], [1, asp]]) { const push = L.map((g, i) => { if (!need[i]) return 0; const half = (g[2] * q * side) / 2, [me, both] = need[i], fit = (b) => { const lo = b[k + 2] - half, hi = b[k] + half; return lo > hi ? null : clamp(g[k], lo, hi) - g[k]; }; return (turn < 2 ? fit(both) : null) ?? fit(me) ?? 0; }); const s = smooth(wide(push, quick * (turn < 2 ? 1.6 : 2)), quick); L.forEach((g, i) => { g[k] += s[i]; }); }
  return L;
}
export { arc, bump, chance, clamp, D, E, key, lerp, ring, TAU, tw, u01 };
