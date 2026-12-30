// The set: every picture, clip, word and name tab of the film, and one function that draws film frame f.
import { FULL, apply, clamp, cover, flight, inverse, mix, opened, smooth, view } from "./geometry.mjs";
import { bounds, deepest, edge, outline, oval, quad, reach, rounded, roundish, sample, snap, spread } from "./opening.mjs";
import { chain, follow, NONE, undo } from "./track.mjs";
import { engine } from "./gl.js";
import { drawTab, drawWords, layout, letter } from "./words.js";

const DRIFT = 0.026, SHUTTER = 0.62, PEEK = 0.3, G = 480; // the push-in a second; how long the shutter is open; seconds the next picture shows before the camera sets off; the tracker's picture width
let E, F, W, H, S, M; const lin = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)), lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b, ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const load = async (url) => { const i = new Image(); i.src = url; await i.decode(); return i; };
const canvas = (w, h) => { const c = new OffscreenCanvas(Math.round(w), Math.round(h)); return [c, c.getContext("2d", { willReadFrequently: true })]; };

/** Where the loaded piece of the picture lies, in frame points, when `crop` is what the frame shows. */
const place = (s, crop) => { const r = s.region, k = W / crop.w; return [(r[0] - crop.x) * k, (r[1] - crop.y) * k, r[2] * k, r[3] * k]; };
const cropAt = (s, f) => { const a = Math.max(0, s.f0), b = s.goes; return view(s.start, s.leave, b > a ? smooth((f - a) / (b - a)) : 1); };
/** What the frame shows of picture `img` at `crop`, drawn at width w. */
const shown = (s, img, crop, w) => { const [c, g] = canvas(w, (w * H) / W), [x, y, rw, rh] = place(s, crop), k = w / W; g.imageSmoothingQuality = "high"; g.drawImage(img, x * k, y * k, rw * k, rh * k); return [c, g]; };
const picked = (s, f) => { const l = s.pick.find((p) => f >= p.f0 && f < p.f0 + p.i.length) ?? s.pick[0]; return l.i[clamp(Math.floor(f) - l.f0, 0, l.i.length - 1)]; };
const frameUrl = (s, i) => `${s.url}/${String(i + 1).padStart(5, "0")}.jpg`;

/** The picture of a clip its opening is measured in: the one it comes to rest on, or starts from. */
const still = (s, m) => (m.kind === "back" ? picked(s, Math.floor(m.f0)) : picked(s, Math.ceil(m.f1)));
/** The opening of a move, in frame points of the picture it is in. */
async function measure(s, o, img, crop) {
  const at = ([u, v]) => [((u * s.w - crop.x) / crop.w) * W, ((v * s.h - crop.y) / crop.h) * H]; let Q = null, leaks = false, ink = null, tol = null, pts = null, grow = o.grow ?? 0;
  if (o.letter) { Q = letter(s.layout, o.letter, o.nth ?? 1); ink = s.ink; }
  else if (o.at) { const w = Math.min(1440, W), [, g] = shown(s, img, crop, w), d = g.getImageData(0, 0, w, Math.round((w * H) / W)), im = { d: d.data, w, h: d.height }, k = W / w, [x, y] = at(o.at), m = spread(im, x / k, y / k, o.tol ?? null), e = !m.leaks && o.snap !== false && roundish(m.mask, im.w, im.h); leaks = m.leaks; tol = m.tol; if (e) { pts = oval(snap(im, e, 0.06)).map((p) => [p[0] * k, p[1] * k]); grow = o.grow ?? 1.5; } else Q = outline(m.mask, im.w, im.h, k, o.grow ?? 2.5); }
  else {
    let four = null, round = 0, curve = false; const T = Math.PI / 180, kx = s.w / crop.w * W, ky = s.h / crop.h * H; if (o.ellipse) { const [cx, cy, rx, ry, turn = 0] = o.ellipse, c = at([cx, cy]), a = rx * kx, b = ry * ky; pts = Array.from({ length: 180 }, (_, i) => { const t = (i / 90) * Math.PI, u = a * Math.cos(t), v = b * Math.sin(t); return [c[0] + u * Math.cos(turn * T) - v * Math.sin(turn * T), c[1] + u * Math.sin(turn * T) + v * Math.cos(turn * T)]; }); }
    else if (o.box) { const [a, b] = [at(o.box.slice(0, 2)), at(o.box.slice(2))], c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], hw = (b[0] - a[0]) / 2, hh = (b[1] - a[1]) / 2, t = (o.turn ?? 0) * T; round = clamp(o.round ?? 0, 0, 0.5) * 2 * Math.min(hw, hh); four = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([u, v]) => [c[0] + u * Math.cos(t) - v * Math.sin(t), c[1] + u * Math.sin(t) + v * Math.cos(t)]); pts = rounded(four, round); }
    else { pts = o.shape.map(at); curve = o.smooth === true; }
    if (curve) pts = pts.flatMap((p, i) => { const n = pts.length, a = pts[(i + n - 1) % n], b = pts[(i + 1) % n], c = pts[(i + 2) % n]; return Array.from({ length: 12 }, (_, k) => { const t = k / 12; return [0, 1].map((j) => 0.5 * (2 * p[j] + (b[j] - a[j]) * t + (2 * a[j] - 5 * p[j] + 4 * b[j] - c[j]) * t * t + (3 * p[j] - a[j] - 3 * b[j] + c[j]) * t ** 3)); }); });
    if (o.snap !== false) { const w = Math.min(1440, W), [, g] = shown(s, img, crop, w), d = g.getImageData(0, 0, w, Math.round((w * H) / W)), k = W / w; pts = snap({ d: d.data, w, h: d.height }, pts.map((p) => [p[0] / k, p[1] / k]), typeof o.snap === "number" ? o.snap : 0.12).map((p) => [p[0] * k, p[1] * k]); if (o.ellipse) pts = oval(pts); if (four) pts = rounded(quad(pts, four), round); grow = o.grow ?? 1.5; } // onto the real edge
  }
  if (!Q) {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), bw = Math.max(...xs) - Math.min(...xs), bh = Math.max(...ys) - Math.min(...ys), pad = Math.max(bw, bh) * 0.12 + 3, x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad, k = 860 / (Math.max(bw, bh) + 2 * pad), [c, g] = canvas((bw + 2 * pad) * k, (bh + 2 * pad) * k); g.beginPath(); pts.forEach(([x, y], i) => g[i ? "lineTo" : "moveTo"]((x - x0) * k, (y - y0) * k)); g.closePath(); g.fill();
    const d = g.getImageData(0, 0, c.width, c.height).data, m = new Float32Array(c.width * c.height); for (let i = 0; i < m.length; i++) m[i] = d[i * 4 + 3] / 255; const sd = edge(m, c.width, c.height, 1 / k); if (grow) for (let i = 0; i < sd.length; i++) sd[i] += grow; Q = { sd, x: x0, y: y0, s: 1 / k, w: c.width, h: c.height };
  }
  if (!Q) return null; const m = Uint8Array.from(Q.sd, (v) => (v > 0 ? 1 : 0)), b = bounds(m, Q.w, Q.h); if (!b) return null; const { p, r } = deepest(Q); return { Q, p, r, leaks, tol, ink, box: [Q.x + b.x0 * Q.s, Q.y + b.y0 * Q.s, Q.x + b.x1 * Q.s, Q.y + b.y1 * Q.s], area: b.n * Q.s * Q.s };
}

const grey = (s, img, crop) => { const h = Math.round((G * H) / W), [, g] = shown(s, img, crop, G), d = g.getImageData(0, 0, G, h).data, o = new Float32Array(G * h); for (let i = 0; i < o.length; i++) o[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2]; return o; };
/** For a clip that still moves while its opening is in use: how to get from each of its pictures back to the one the opening was measured in. */
async function steady(m, s, crop) {
  m.back = new Map(); if (s.kind !== "clip") return; const list = []; for (let f = Math.floor(m.f0 - (m.kind === "in" ? PEEK * F.fps + 1 : 0)); f <= Math.ceil(m.f1); f++) { const i = picked(s, clamp(f, s.pick[0].f0, 1e9)); if (list.at(-1) !== i) list.push(i); } const ref = m.kind === "in" ? list.at(-1) : list[0], order = m.kind === "in" ? list.reverse() : list; let last = null, T = NONE, lost = 0; const h = Math.round((G * H) / W), k = W / G;
  for (const i of order) { const g = grey(s, await load(frameUrl(s, i)), crop); if (last) { const c = apply({ ...T }, [m.p[0] / k, m.p[1] / k]), step = follow(last, g, G, h, [c[0], c[1], Math.max(m.box[2] - m.box[0], m.box[3] - m.box[1]) / 2 / k], (x, y) => { const q = apply(undo(T), [x, y]); return sample(m.Q, q[0] * k, q[1] * k) > -1.5 * k; }); if (step.ok) T = chain(step, T); else lost++; const b = undo(T); m.back.set(i, { a: b.a, b: b.b, x: b.x * k, y: b.y * k }); } else m.back.set(i, NONE); last = g; }
  m.followed = { pictures: order.length, lost, shift: Math.hypot(...apply(T, [m.p[0] / k, m.p[1] / k]).map((v, j) => v * k - m.p[j])) }; m.ref = ref;
}

async function setup(film) {
  F = film; ({ W, H } = F); S = F.shots; M = F.moves; E = engine(document.getElementById("c"), W, H); for (const [name, url, d] of F.faces) { const f = new FontFace(name, `url(${url})`, d); document.fonts.add(await f.load()); }
  for (const [i, s] of S.entries()) {
    s.f0 = i ? M.find((m) => m.to === i).f1 : 0; const out = M.find((m) => m.i === i); s.goes = out ? out.f0 - (out.kind === "in" ? PEEK * F.fps : 0) : F.total; // a pan is over before the opening is used
    s.start = cover([s.w, s.h], [W, H], s.focus); s.leave = cover([s.w, s.h], [W, H], s.leave ?? s.focus);
    if (s.kind === "photo") { // only the part the film shows, as fine as the screen can use
      const img = await load(s.url), nw = img.naturalWidth, k = nw / s.w, a = s.start, b = s.leave, pad = 0.04 * Math.max(a.w, b.w), x0 = Math.max(0, Math.min(a.x, b.x) - pad), y0 = Math.max(0, Math.min(a.y, b.y) - pad), x1 = Math.min(s.w, Math.max(a.x + a.w, b.x + b.w) + pad), y1 = Math.min(s.h, Math.max(a.y + a.h, b.y + b.h) + pad); s.region = [x0, y0, x1 - x0, y1 - y0]; const z = Math.min(k, (1.9 * W) / Math.min(a.w, b.w), 8000 / Math.max(x1 - x0, y1 - y0));
      s.img = await createImageBitmap(img, x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k, { resizeWidth: Math.round((x1 - x0) * z), resizeHeight: Math.round((y1 - y0) * z), resizeQuality: "high" }); s.pic = E.picture(s.img); s.fine = (s.img.width / s.region[2]) * Math.min(a.w, b.w) / W;
    } else { s.region = [0, 0, s.w, s.h]; const one = await load(frameUrl(s, 0)); s.fine = ((one.naturalWidth / s.w) * Math.min(s.start.w, s.leave.w)) / W; }
    if (s.word) { // the color that reads better on the hardest part of what is under the word
      s.layout = layout(s, F.font, W, H); const b = s.layout.box, cells = []; for (const [img, crop] of s.kind === "photo" ? [[s.img, s.start], [s.img, s.leave]] : [[await load(frameUrl(s, 0)), s.start], [await load(frameUrl(s, s.count - 1)), s.leave]]) { const [, g] = shown(s, img, crop, W / 8), d = g.getImageData(b[0] / 8, b[1] / 8, Math.max(8, (b[2] - b[0]) / 8), Math.max(4, (b[3] - b[1]) / 8)); for (let y = 0; y + 4 <= d.height; y += 4) for (let x = 0; x + 4 <= d.width; x += 4) { let r = [0, 0, 0]; for (let j = 0; j < 4; j++) for (let i2 = 0; i2 < 4; i2++) { const o = ((y + j) * d.width + x + i2) * 4; r = r.map((v, c) => v + d.data[o + c] / 16); } cells.push(lum(lin(`#${r.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`))); } }
      const worst = (h) => { const l = cells.map((c) => ratio(c, lum(lin(h)))).sort((x, y) => x - y); return l[Math.floor(l.length * 0.12)] ?? 21; }, hex = s.color ?? (worst(F.look.paper) * 1.15 >= worst(F.look.ink) ? F.look.paper : F.look.ink); s.reads = worst(hex); s.ink = lin(hex); s.inkHex = hex; s.words = E.picture(drawWords(s.layout, "#fff", W, H, Math.min(2, 4000 / Math.max(W, H))));
    }
    if (s.label) { const t = drawTab(s, F.look, F.font, W, H); s.tab = { ...t, tex: E.plain(t.c) }; }
  }
  for (const [n, m] of M.entries()) {
    const back = m.kind === "back", s = S[back ? m.to : m.i], o = back ? s.in : s.out, crop = back ? s.start : s.leave, img = s.kind === "photo" ? s.img : await load(frameUrl(s, still(s, m))), q = await measure(s, o, img, crop); if (!q) { m.bad = true; continue; }
    m.roll = m.roll ?? (o.letter ? 11 : 7) * (n % 2 ? 1 : -1); Object.assign(m, q, { crop, tex: E.field(q.Q), z1: reach(q.Q, q.p, m.roll, W, H), k: FULL * Math.max((q.box[2] - q.box[0]) / W, (q.box[3] - q.box[1]) / H) }); await steady(m, s, crop);
  }
  for (const m of M) { // how much of a word lies over the opening, and would be cut off by the next picture
    const L = S[m.kind === "back" ? m.to : m.i].layout; m.over = 0; if (m.bad || !L || m.ink) continue; let all = 0, on = 0; for (const l of L.lines) for (let i = 0; i < 40; i++) for (let j = 0; j < 5; j++) { all++; if (sample(m.Q, l.x + ((i + 0.5) / 40) * l.w, l.y - ((j + 0.5) / 5) * L.px * 0.7) > 0) on++; } m.over = on / all;
  }
  return { moves: M.map((m) => (m.bad ? { bad: true } : { p: m.p, r: m.r, z1: m.z1, box: m.box, area: m.area / (W * H), leaks: m.leaks, tol: m.tol, over: m.over, followed: m.followed ?? null })), shots: S.map((s) => ({ fine: s.fine, reads: s.reads ?? null, px: s.layout?.px ?? null, note: s.layout?.small || null, fits: s.layout ? s.layout.box[0] >= W * 0.02 && s.layout.box[2] <= W * 0.98 && s.layout.box[1] >= 0 && s.layout.box[3] <= H : true, tab: s.tab ? { px: s.tab.px, w: s.tab.w } : null })) };
}

/** Puts shot i's picture for film frame f on the graphics card. */
async function ready(i, f) {
  const s = S[i]; if (s.kind === "photo") return NONE; const n = picked(s, f); if (s.on !== n) { const im = await createImageBitmap(await (await fetch(frameUrl(s, n))).blob()); s.pic = E.picture(im, s.pic); im.close(); s.on = n; } return n;
}
const pose = (s, crop) => ({ pic: s.pic, crop: place(s, crop), words: s.words, ink: s.ink });
/** Draws film frame f. `sub` limits the moments averaged for the blur (0 = as many as it takes). */
async function frame(f, sub, url) {
  const peek = PEEK * F.fps, m = M.find((x) => !x.bad && f < x.f1 && f >= x.f0 - (x.kind === "in" ? peek : 0)), i = m ? (m.kind === "in" ? m.i : m.to) : S.findLastIndex((s, k) => k === 0 || f >= s.f0), s = S[i], out = M.find((x) => x.i === i && x.kind === "in" && !x.bad), C = [W / 2, H / 2];
  const pushed = (k, t) => 1 + (DRIFT * Math.max(0, t - S[k].f0)) / F.fps, hub = (k) => { const o = M.find((x) => x.i === k && x.kind === "in" && !x.bad); return o ? o.p : C; }, moments = [];
  const n = await ready(i, f); let B = null; if (m) await ready(m.kind === "in" ? m.to : m.i, m.loop ? f - F.total : f);
  if (!m) { const N = sub || 2; for (let j = 0; j < N; j++) { const d = pushed(i, f + ((j + 0.5) / N) * SHUTTER), p = out?.p ?? C; moments.push({ mA: inverse({ scale: d, turn: 0, a: p, to: p }) }); } }
  else {
    const inn = m.kind === "in", other = S[inn ? m.to : m.i], D = m.f1 - m.f0, at = (x) => (inn ? clamp((x - m.f0) / D) : 1 - clamp((x - m.f0) / D)), pos = (x) => { const t = at(x), q = flight({ t, z1: m.z1, p: m.p, k: m.k, roll: m.roll, drift: inn ? pushed(i, x) : 1, W, H }); if (!inn) { const d = pushed(m.i, x); q.next.scale *= d; } return { ...q, t }; };
    const a = pos(f), b = pos(f + SHUTTER), grow = Math.max(a.z / b.z, b.z / a.z) - 1, need = Math.min(72, Math.max(2, Math.ceil(Math.max((W / 2) * grow, Math.abs(a.out.turn - b.out.turn) * W * 0.009) / 1.6))), N = sub ? Math.min(sub, need) : need;
    for (let j = 0; j < N; j++) { const x = f + ((j + 0.5) / N) * SHUTTER, q = pos(x); moments.push({ mA: inverse(q.out), mB: inverse(q.next), mH: m.back.get(n) ?? NONE, zoom: q.z, open: opened(m, x, peek), dark: 0.62 * Math.max(0, 1 - q.t * 1.25) }); }
    B = pose(other, inn ? other.start : other.leave);
  }
  const crop = m ? m.crop : cropAt(s, f), A = pose(s, m?.kind === "in" && f < m.f0 ? cropAt(s, f) : crop), rim = m?.ink ? [...m.ink, 1] : null; E.draw({ A, B, F: m && { ...m.Q, tex: m.tex }, ink: rim, deep: m ? Math.max(3, m.r * 0.85) : 1 }, moments, tabs(f), f); if (url) await fetch(url, { method: "POST", body: E.read() });
}
/** The name tabs: each wipes in as the camera lands and out as it sets off. */
function tabs(f) {
  const l = []; for (const [i, s] of S.entries()) { if (!s.tab) continue; const into = i ? s.f0 - 3 : F.loop ? -99 : 5, out = M.find((m) => m.i === i), gone = out ? out.f0 + 4 : 1e9, a = smooth((f - into) / 8), b = smooth((f - gone + 8) / 8); let vis = [b, a]; if (F.loop && i === 0 && f > F.total - 40) vis = [0, smooth((f - F.total + 3) / 8)]; if (vis[1] > vis[0] && vis[1] > 0 && vis[0] < 1) l.push({ tex: s.tab.tex, box: [s.tab.x, s.tab.y, s.tab.w, s.tab.h], cut: vis }); } return l.slice(0, 2);
}
/** The picture a move leaves through, with its opening drawn on it, for looking at. */
async function mark(n, url) {
  const m = M[n], s = S[m.kind === "back" ? m.to : m.i], img = s.kind === "photo" ? s.img : await load(frameUrl(s, still(s, m))), crop = m.crop ?? (m.kind === "back" ? s.start : s.leave), [c, g] = shown(s, img, crop, 960), k = 960 / W; if (s.layout) { g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(drawWords(s.layout, s.inkHex, W, H, k), 0, 0); g.restore(); }
  if (!m.bad) { const { Q } = m, d = g.getImageData(0, 0, c.width, c.height); for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const u = Math.floor((x / k - Q.x) / Q.s), v = Math.floor((y / k - Q.y) / Q.s); if (u < 0 || v < 0 || u >= Q.w || v >= Q.h) continue; const e = Q.sd[v * Q.w + u] * k, o = (y * c.width + x) * 4; if (Math.abs(e) < 1.8) { d.data[o] = 255; d.data[o + 1] = 0; d.data[o + 2] = 150; } else if (e > 0) { d.data[o] = mix(d.data[o], 255, 0.28); d.data[o + 1] = mix(d.data[o + 1], 0, 0.28); d.data[o + 2] = mix(d.data[o + 2], 150, 0.28); } } g.putImageData(d, 0, 0); g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.moveTo(m.p[0] * k - 9, m.p[1] * k); g.lineTo(m.p[0] * k + 9, m.p[1] * k); g.moveTo(m.p[0] * k, m.p[1] * k - 9); g.lineTo(m.p[0] * k, m.p[1] * k + 9); g.stroke(); }
  await fetch(url, { method: "POST", body: await c.convertToBlob({ type: "image/jpeg", quality: 0.9 }) });
}
window.stage = { setup, frame, mark };
