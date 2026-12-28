// Find what two screens share, and say how good a cut on it would be.
//
// A cut feels like one move when most of what you were looking at is still there afterwards. So a match is
// scored on the two pictures the audience would really see: "carry" is the share of the visible
// content of the frame that stays the same, in the same place, across the cut. Perfect geometry on a
// tiny label scores low, because everything else on the screen changes.
import { blocks as findBlocks, ground, grey, loadPart, loadRgb, ncc, patch, pyramid, sampler } from "./image.mjs";
import { iou } from "./shots.mjs";

export const STRONG = 0.3, WEAK = 0.18, REST = 1.0, MOVING = 1.15;       // carry limits; output px per screenshot px
const norm = (t) => t.toLowerCase().replace(/\s+/g, " ").trim(), ctr = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2], clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v)));

/** Attach the pictures the scoring needs: about one sample per page pixel. */
export function withPictures(shot) {
  if (shot.pic) return shot; const file = shot.file, rgb = loadRgb(file, Math.round(Math.min(shot.px[0], Math.max(shot.size[0], 720))));
  const pic = (im) => ({ k: im.w / shot.size[0], rgb: pyramid(im), grey: pyramid(grey(im), 1), ground: ground(im) });
  shot.pic = pic(rgb); shot.picEnd = shot.clip ? pic(loadRgb(`${shot.clip.folder}/${String(shot.clip.count).padStart(4, "0")}.jpg`, rgb.w)) : shot.pic; return shot;
}
/** Smallest zoom (output px per page px) that fills the frame; a phone screen in a wide frame only has to fill its height. */
export const cover = (s, W, H) => (s.size[1] > s.size[0] * 1.3 && W > H ? H / (s.bottom ?? s.size[1]) : Math.max(W / s.size[0], H / (s.bottom ?? s.size[1])));

/** The zooms (in B's pixels) at which a cut from A to B on regions a, b is possible, or the density it would take. */
export function feasible(A, B, a, b, W, H) {
  const r = b[2] / a[2], lo = Math.max(cover(B, W, H), cover(A, W, H) / r), hi = Math.min(B.density * MOVING, (A.density * MOVING) / r, 2 * lo);   // no closer than twice the widest view: past that a cut shows a detail, not a screen
  const needs = []; if (lo > B.density * MOVING) needs.push(`"${B.id}" needs a ${(lo / MOVING).toFixed(1)}x screenshot (this one is ${+B.density.toFixed(1)}x)`); if (lo * r > A.density * MOVING) needs.push(`"${A.id}" needs a ${((lo * r) / MOVING).toFixed(1)}x screenshot (this one is ${+A.density.toFixed(1)}x)`);
  return { r, lo, hi, needs };
}

const GW = 192;
/** What the frame shows of a shot, as a small RGB grid: centre (cx, cy) in page px at zoom z. */
function view(pic, size, cx, cy, z, W, H, gw, gh) {
  const step = W / gw / z, s = sampler(pic.rgb, 3, step * pic.k), d = new Float32Array(gw * gh * 3).fill(-1);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) s((cx + ((i + 0.5) / gw - 0.5) * (W / z)) * pic.k, (cy + ((j + 0.5) / gh - 0.5) * (H / z)) * pic.k, d, (j * gw + i) * 3);
  return d;
}
/** Share of the visible content that is the same in both pictures, tile by tile. Also returns the tiles that hold. */
export function carry(u, v, gw, gh, gu, gv, T = 8) {
  let same = 0, all = 0; const tiles = [], n = T * T;
  for (let y = 0; y + T <= gh; y += T) for (let x = 0; x + T <= gw; x += T) {
    const a = new Float32Array(n), b = new Float32Array(n); let ca = 0, cb = 0, out = 0, dist = 0, sa = 0, sb = 0, ma = 0, mb = 0;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const o = ((y + j) * gw + x + i) * 3, q = j * T + i; if (u[o] < 0 && v[o] < 0) out++; let p = 0, r = 0, d = 0; for (let c = 0; c < 3; c++) { p += Math.abs(u[o + c] - gu[c]); r += Math.abs(v[o + c] - gv[c]); d += Math.abs(u[o + c] - v[o + c]); } ca += Math.min(p, 240); cb += Math.min(r, 240); dist += d; a[q] = u[o] * 0.3 + u[o + 1] * 0.59 + u[o + 2] * 0.11; b[q] = v[o] * 0.3 + v[o + 1] * 0.59 + v[o + 2] * 0.11; ma += a[q]; mb += b[q]; }
    if (out) continue;                                       // beside a phone screen: neither picture is there
    ma /= n; mb /= n; for (let q = 0; q < n; q++) { sa += (a[q] - ma) ** 2; sb += (b[q] - mb) ** 2; } sa = Math.sqrt(sa / n); sb = Math.sqrt(sb / n); ca /= n * 240; cb /= n * 240; dist /= n * 3;
    const w = Math.max(ca, cb) + 0.6 * Math.min(1, Math.max(sa, sb) / 60); if (w < 0.03) continue; all += w;
    if (sa < 3 && sb < 3 ? dist < 12 && Math.min(ca, cb) > 0.05 : ncc(a, b) > 0.8 && dist < 26) { same += w; tiles.push([x / gw, y / gh, w]); }
  }
  return { share: all ? same / all : 0, frame: (tiles.length * n) / (gw * gh), tiles };
}

/** The best picture to cut on for this pair of regions: zoom and centre in B's page px, with its score. */
export function bestCut(A, B, a, b, W, H, { fast = false } = {}) {
  const f = feasible(A, B, a, b, W, H); if (f.needs.length || f.lo > f.hi * 1.001) return { ...f, score: 0, needs: f.needs.length ? f.needs : [`"${A.id}" and "${B.id}" can't both be sharp and fill the frame there: a bigger screenshot of either would help`] };
  const gh = Math.round((GW * H) / W / 8) * 8, ca = ctr(a), cb = ctr(b); let best = null; const options = [];
  const zs = fast ? [f.lo * 1.02, Math.sqrt(f.lo * f.hi)] : [0, 0.2, 0.45, 0.7, 1].map((t) => Math.max(f.lo * 1.01, Math.min(f.hi, f.lo * (f.hi / f.lo) ** t)));
  for (const z of zs) {
    const za = z * f.r, hw = W / 2 / z, hh = H / 2 / z, aw = W / 2 / za, ah = H / 2 / za;
    for (const [ox, oy] of fast ? [[0, 0]] : [[0, 0], [-0.22, 0], [0.22, 0], [0, -0.22], [0, 0.22]]) {
      // the centre must keep both frames inside their screenshots
      let cx = cb[0] + (ox * W) / z, cy = cb[1] + (oy * H) / z;
      const ax = (v) => ca[0] + ((v - cb[0]) * z) / za, ay = (v) => ca[1] + ((v - cb[1]) * z) / za, bx = (v) => cb[0] + ((v - ca[0]) * za) / z, by = (v) => cb[1] + ((v - ca[1]) * za) / z;
      const x0 = Math.max(hw, bx(aw)), x1 = Math.min(B.size[0] - hw, bx(A.size[0] - aw)), y0 = Math.max(hh, by(ah)), y1 = Math.min((B.bottom ?? B.size[1]) - hh, by(A.size[1] - ah));
      if ((x0 > x1 + 2 && cover(B, W, H) >= W / B.size[0] - 1e-6) || y0 > y1 + 2) continue; cx = clamp(cx, x0, x1); cy = clamp(cy, y0, y1);
      const seen = Math.max(0, Math.min(b[0] + b[2], cx + hw) - Math.max(b[0], cx - hw)) * Math.max(0, Math.min(b[1] + b[3], cy + hh) - Math.max(b[1], cy - hh)) / (b[2] * b[3]); if (seen < 0.4) continue;
      const u = view(A.picEnd, A.size, ax(cx), ay(cy), za, W, H, GW, gh), v = view(B.pic, B.size, cx, cy, z, W, H, GW, gh), c = carry(u, v, GW, gh, A.picEnd.ground, B.pic.ground);
      const score = c.share * (0.75 + 0.25 * seen); options.push({ score, z, centre: [cx, cy] }); if (!best || score > best.score) best = { score, carry: c.share, frame: c.frame, z, centre: [cx, cy], tiles: c.tiles };
    }
  }
  return best ? { ...f, ...best, options } : { ...f, score: 0, needs: [`the shared part sits too near an edge of "${A.id}" or "${B.id}" for both to fill the frame`] };
}

const SUMS = new WeakMap();
/** Running sums of a grey picture and its squares, so the spread of any window costs four look-ups. */
function sums(g) {
  let r = SUMS.get(g); if (r) return r; const W = g.w + 1, a = new Float64Array(W * (g.h + 1)), b = new Float64Array(W * (g.h + 1));
  for (let y = 0; y < g.h; y++) { let p = 0, q = 0; for (let x = 0; x < g.w; x++) { const v = g.d[y * g.w + x]; p += v; q += v * v; a[(y + 1) * W + x + 1] = a[y * W + x + 1] + p; b[(y + 1) * W + x + 1] = b[y * W + x + 1] + q; } }
  r = { W, a, b }; SUMS.set(g, r); return r;
}
/** Look for box a of picture A anywhere in B, at any size from 0.25x to 4x. */
export function find(A, a, B, { min = 0.25, max = 4 } = {}) {
  const pa = A.picEnd.grey, ka = A.picEnd.k, pb = B.pic.grey, kb = B.pic.k, box = a.map((v) => v * ka), top = [];
  for (let k = min; k <= max; k *= 1.08) {
    // compare at the size where the template is about 13 samples across, averaged, so thin lines aren't skipped over
    const lv = Math.max(0, Math.min(pb.length - 1, Math.round(Math.log2((Math.sqrt(a[2] * a[3]) * k * kb) / 13)))), g = pb[lv], q = kb / 2 ** lv, w = Math.round(a[2] * k * q), h = Math.round(a[3] * k * q);
    if (w < 6 || h < 4 || w > g.w || h > g.h) continue;
    const t = patch(pa, box, w, h); if (!t) continue; let mt = 0, tt = 0; for (const v of t) mt += v; mt /= t.length; for (let i = 0; i < t.length; i++) { t[i] -= mt; tt += t[i] * t[i]; } if (tt < 4 * t.length) return { v: 0 }; let best = { v: 0 }; const I = sums(g);
    for (let y = 0; y + h <= g.h; y++) for (let x = 0; x + w <= g.w; x++) {
      const p = y * I.W + x, q0 = p + w, q1 = p + h * I.W, q2 = q1 + w, s = I.a[q2] - I.a[q1] - I.a[q0] + I.a[p], va = I.b[q2] - I.b[q1] - I.b[q0] + I.b[p] - (s * s) / (w * h); if (va < tt * 0.02 || va < 2 * w * h) continue;
      let ts = 0, i = 0; for (let j = 0; j < h; j++) { let o = (y + j) * g.w + x; for (let c = 0; c < w; c++, i++, o++) ts += t[i] * g.d[o]; }
      const v = ts / Math.sqrt(va * tt); if (v > best.v) best = { v, b: [x / q, y / q, a[2] * k, a[3] * k] };
    }
    if (best.b) top.push(best);
  }
  // refine the best few sizes; the coarse score alone can prefer a near miss
  return top.sort((p, q) => q.v - p.v).filter((m, i) => !top.slice(0, i).some((o) => iou(o.b, m.b) > 0.75)).slice(0, 4).map((m) => refine(A, a, B, m.b)).sort((p, q) => q.v - p.v)[0] ?? { v: 0 };
}

/** Nudge box b until it lies on the same thing as box a, to a fraction of a pixel. */
export function refine(A, a, B, b, { grid = 64, least = 0.04, from = null } = {}) {
  const n = Math.max(8, Math.min(grid, Math.round(a[2] * A.picEnd.k))), m = Math.max(6, Math.min(grid, Math.round(a[3] * A.picEnd.k))), t = patch(A.picEnd.grey, a.map((v) => v * A.picEnd.k), n, m); if (!t) return { v: 0, b };
  const val = (x) => { const c = [x[0] - x[2] / 2, x[1] - (x[2] * a[3]) / a[2] / 2, x[2], (x[2] * a[3]) / a[2]].map((v) => v * B.pic.k), p = patch(B.pic.grey, c, n, m); return p ? ncc(t, p) : -1; };
  let x = [b[0] + b[2] / 2, b[1] + b[3] / 2, b[2]], v = val(x);
  for (let s = from ?? Math.max(2, b[2] * 0.03); s > least; s *= 0.6) for (let go = true, i = 0; go && i < 12; i++) { go = false; for (const d of [[s, 0, 0], [-s, 0, 0], [0, s, 0], [0, -s, 0], [0, 0, s], [0, 0, -s]]) { const y = x.map((p, j) => p + d[j]); if (y[2] < 6) continue; const w = val(y); if (w > v + 1e-6) { v = w; x = y; go = true; } } }
  const h = (x[2] * a[3]) / a[2]; return { v, b: [x[0] - x[2] / 2, x[1] - h / 2, x[2], h].map((q) => +q.toFixed(3)) };
}

/** The chosen match once more, on the screenshots' own pixels: a match found at page size can be a pixel or two out once the camera is close. */
export function settle(A, a, B, b) {
  const part = (s, r, end, pad) => {
    const file = !s.clip ? s.file : `${s.clip.folder}/${String(end ? s.clip.count : 1).padStart(4, "0")}.jpg`, d = s.density, x = Math.max(0, r[0] - pad), y = Math.max(0, r[1] - pad), w = Math.min(s.size[0], r[0] + r[2] + pad) - x, h = Math.min(s.size[1], r[1] + r[3] + pad) - y;
    const im = loadPart(file, [x * d, y * d, Math.floor(w * d), Math.floor(h * d)]), k = im.w / w, pic = { k, grey: pyramid(im, 1) }; return { shot: { pic, picEnd: pic }, x, y };
  };
  const p = part(A, a, true, 0), q = part(B, b, false, 6 + b[2] * 0.02), r = refine(p.shot, [a[0] - p.x, a[1] - p.y, a[2], a[3]], q.shot, [b[0] - q.x, b[1] - q.y, b[2], b[3]], { grid: 160, least: 0.01, from: 0.8 });
  const to = [r.b[0] + q.x, r.b[1] + q.y, r.b[2], r.b[3]], moved = Math.max(...to.map((v, i) => Math.abs(v - b[i]))); return r.v > 0.6 && moved < 4 ? { b: to.map((v) => +v.toFixed(3)), v: r.v, moved } : { b, v: r.v, moved: 0 };
}

/** Of several boxes that say the two screens line up the same way, the one that shows it most exactly. */
function surest(A, B, seeds) {
  const pick = [...seeds].sort((p, q) => q.a[2] * q.a[3] - p.a[2] * p.a[3]).filter((s) => s.how !== "the same screen").slice(0, 5); let best = null;
  for (const s of pick) { const f = refine(A, s.a, B, s.b), v = f.v + 0.015 * Math.log(s.a[2] * s.a[3]); if (!best || v > best.v) best = { v, s, f }; }
  return best ?? { s: seeds[0], f: { v: 1, b: seeds[0].b } };
}
const label = (shot, r) => shot.texts.filter((t) => t.x + t.w / 2 > r[0] && t.x + t.w / 2 < r[0] + r[2] && t.y + t.h / 2 > r[1] && t.y + t.h / 2 < r[1] + r[3]).sort((p, q) => q.h - p.h)[0]?.t ?? "";

/** Everything two screens share, best cut first: [{from, to, what, score, carry, z, centre, needs}]. */
export function propose(A, B, W, H, { keep = 6, thorough = true } = {}) {
  withPictures(A); withPictures(B); const seeds = [], put = (a, b, how) => { if (b[2] / a[2] > 0.22 && b[2] / a[2] < 4.6) seeds.push({ a, b, how }); };
  const ra = A.regions.map((r) => r.box), rb = B.regions.map((r) => r.box);
  put([0, 0, ...A.size], [0, 0, B.size[0], (B.size[0] * A.size[1]) / A.size[0]], "the same screen");
  // the same words on both screens
  for (const t of A.texts) { if (norm(t.t).length < 2 || t.w < 12) continue; for (const u of B.texts) if (norm(u.t) === norm(t.t)) put([t.x, t.y, t.w, t.h], [u.x, u.y, u.w, u.h], `"${t.t}"`); }
  // boxes of the same shape with the same picture in them
  const thumb = (pic, r) => patch(pic.grey, r.map((v) => v * pic.k), 20, 20), ta = ra.map((r) => thumb(A.picEnd, r)), tb = rb.map((r) => thumb(B.pic, r));
  ra.forEach((a, i) => rb.forEach((b, j) => { const s = (a[2] * b[3]) / (a[3] * b[2]); if (s > 0.92 && s < 1.09 && ta[i] && tb[j] && ncc(ta[i], tb[j]) > 0.72) put(a, b, "block"); }));
  if (thorough) { // one screen's picture inside the other's: a thumbnail and the full map
    const big = (rs, s) => rs.filter((r) => r[2] * r[3] > 0.006 * s[0] * s[1] && r[2] * r[3] < 0.5 * s[0] * s[1]).sort((p, q) => q[2] * q[3] - p[2] * p[3]).slice(0, 9);
    for (const a of big(ra, A.size)) { const f = find(A, a, B); if (f.v > 0.66) put(a, f.b, "found"); }
    const back = { ...B, picEnd: B.pic }, to = { ...A, pic: A.picEnd }; for (const b of big(rb, B.size)) { const f = find(back, b, to); if (f.v > 0.66) put(f.b, b, "found"); }
  }
  // one entry per way of laying B over A
  const kinds = []; for (const s of seeds) { const r = s.b[2] / s.a[2], o = [s.b[0] - s.a[0] * r, s.b[1] - s.a[1] * r], whole = s.how === "the same screen", q = !whole && kinds.find((k) => !k.whole && Math.abs(k.r / r - 1) < 0.04 && Math.hypot(k.o[0] - o[0], k.o[1] - o[1]) < 12 * Math.max(1, r)); if (q) q.s.push(s); else kinds.push({ r, o, whole, s: [s] }); }
  const kindOf = new Map(); for (const k of kinds) for (const q of k.s) kindOf.set(q, k.s);
  const area = (s) => s.a[2] * s.a[3], first = kinds.map((k) => { const s = k.s.sort((p, q) => area(q) - area(p))[0], c = bestCut(A, B, s.a, s.b, W, H, { fast: true }); return { s, c }; }).sort((p, q) => q.c.score - p.c.score || area(q.s) - area(p.s));
  const out = [];
  for (let { s } of [...first.slice(0, keep * 2), ...first.slice(keep * 2).filter((q) => q.c.needs?.length).slice(0, 3)]) {
    const { s: pickS, f } = s.how === "the same screen" ? { s, f: { v: 1, b: s.b } } : surest(A, B, kindOf.get(s)); s = pickS; const cut = bestCut(A, B, s.a, f.b, W, H);
    out.push({ from: s.a.map((v) => +v.toFixed(2)), to: f.b, alike: +f.v.toFixed(2), what: s.how === "block" || s.how === "found" ? label(A, s.a) || label(B, f.b) || "picture" : s.how, ...cut });
  }
  const said = (shot, r) => shot.texts.filter((t) => t.x > r[0] - 2 && t.y > r[1] - 2 && t.x + t.w < r[0] + r[2] + 2 && t.y + t.h < r[1] + r[3] + 2).map((t) => norm(t.t));
  // two buttons of the same shape with different words on them are not the same thing
  const differs = (m) => { const p = said(A, m.from), q = said(B, m.to); return p.length > 0 && q.length > 0 && p.length <= 4 && !p.some((t) => q.includes(t)); };
  const ok = out.filter((m) => m.what === "the same screen" || (m.alike > 0.8 && !differs(m))).sort((p, q) => q.score - p.score);
  // the same way of laying one screen over the other needs listing once, by its surest region
  const lay = (m) => { const r = m.to[2] / m.from[2]; return [Math.log(r) * 700, m.to[0] - m.from[0] * r, m.to[1] - m.from[1] * r]; }, near = (p, q) => Math.hypot(...lay(p).map((v, i) => v - lay(q)[i])) < 14 * Math.max(1, p.to[2] / p.from[2]);
  // (two whole screens laid on each other count as one entry only when nearly everything is the same)
  const sure = (m) => (m.what === "the same screen" ? (m.score > 0.55 ? 9 : 0) : m.alike + 0.015 * Math.log(m.from[2] * m.from[3])), one = []; for (const m of ok) { const i = one.findIndex((o) => near(o, m)); if (i < 0) one.push(m); else if (sure(m) > sure(one[i]) + 0.01) one[i] = m; }
  return one.sort((p, q) => q.score - p.score).filter((m, i) => m.score > 0.08 || i < 2).slice(0, keep);
}
export const grade = (s) => (s >= STRONG ? "strong" : s >= WEAK ? "fair" : "weak");
export { findBlocks };

/** How much of a region has something drawn in it, not just a flat panel: 0 to 1. */
export function detail(shot, r) {
  const n = 40, m = 24, t = patch(shot.pic.grey, r.map((v) => v * shot.pic.k), n, m); if (!t) return 0; let c = 0;
  for (let y = 0; y + 1 < m; y++) for (let x = 0; x + 1 < n; x++) { const o = y * n + x; if (Math.abs(t[o] - t[o + 1]) + Math.abs(t[o] - t[o + n]) > 8) c++; }
  return c / ((n - 1) * (m - 1));
}

/** How much of what the frame shows of a screenshot isn't bare background: corners are page px. */
export function content(shot, corners, n = 40, m = 24) {
  const { pic } = shot, s = sampler(pic.rgb, 3, (Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]) / n) * pic.k * 0.6), d = new Float32Array(3); let c = 0, all = 0;
  const g = pic.ground; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, v = (j + 0.5) / m, p = [0, 1].map((q) => (corners[0][q] * (1 - u) + corners[1][q] * u) * (1 - v) + (corners[3][q] * (1 - u) + corners[2][q] * u) * v); if (!s(p[0] * pic.k, p[1] * pic.k, d, 0)) continue; all++; if (Math.abs(d[0] - g[0]) + Math.abs(d[1] - g[1]) + Math.abs(d[2] - g[2]) > 18) c++; }
  return all ? c / all : 0;
}
