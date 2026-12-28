// What the scenes are built from: pictures, type, the mark, easings.
import { engine, rgb } from "./gl.js";
import { parts } from "./score.mjs";
import { apart, FONTS, inkOn, markOn, MARKS, contrast } from "./looks.mjs";

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
export const outExpo = (x) => (x >= 1 ? 1 : 1 - 2 ** (-10 * x)), outCubic = (x) => 1 - (1 - x) ** 3, inCubic = (x) => x ** 3, inOut = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), soft = (x) => x * x * (3 - 2 * x), outBack = (x, s = 1.7) => 1 + (s + 1) * (x - 1) ** 3 + s * (x - 1) ** 2;
/** Progress of b between a and z, eased. */
export const seg = (b, a, z, e = (x) => x) => e(clamp((b - a) / (z - a)));
export const hash = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const PX = 170e6; // how many picture pixels stay on the graphics card at once

export async function kit(canvas, film) {
  const { W, H, look, pieces, fps } = film, E = engine(canvas, W, H), S = Math.min(W, H), U = S / 1080, tall = H > W * 1.1, wide = W > H * 1.2, F = FONTS[look.font], SF = F.smallFont ? FONTS[F.smallFont] : F;
  const faces = [["show", look.fontFile ? "/font" : `/fonts/${F.file}`, F], ["small", F.smallFont || !look.fontFile ? `/fonts/${SF.file}` : "/font", SF]];
  for (const [n, u, f] of faces) { const x = new FontFace(n, `url(${u})`, { weight: look.fontFile && n === "show" ? "100 900" : f.range, ...(f.stretchRange ? { stretch: f.stretchRange } : {}) }); document.fonts.add(await x.load()); }
  const cjk = ', "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Source Han Sans SC", "Microsoft YaHei", sans-serif';

  // ---- type. Every word is drawn once, white, at its final size, and colored when it is used.
  const mc = document.createElement("canvas").getContext("2d"), cache = new Map();
  const set = (g, size, o) => { const f = o.small ? SF : F; g.font = `${o.weight ?? (o.small ? F.smallWeight ?? F.small : F.weight)} ${size}px ${o.small ? "small" : "show"}${cjk}`; g.letterSpacing = `${(o.ls ?? (o.small ? 0 : F.ls)) * size}px`; g.fontStretch = f.stretch ?? "normal"; g.fontKerning = "normal"; };
  const cased = (s, o = {}) => (F.upper && !o.small ? s.toLocaleUpperCase() : s);
  const measure = (s, size, o = {}) => { set(mc, size, o); return mc.measureText(cased(s, o)).width - (s ? (o.ls ?? (o.small ? 0 : F.ls)) * size : 0); };
  const cap = (() => { set(mc, 1000, {}); const c = mc.measureText("H"), x = mc.measureText("x"); return { H: c.actualBoundingBoxAscent / 1000, x: F.upper ? c.actualBoundingBoxAscent / 1000 : x.actualBoundingBoxAscent / 1000 }; })();
  const glyphs = (s, size, o = {}) => {
    const key = `${s}|${size}|${o.small ? 1 : 0}|${o.weight ?? ""}|${o.ls ?? ""}`, hit = cache.get(key); if (hit) return hit;
    const pad = Math.ceil(size * 0.3) + 2, w = Math.ceil(measure(s, size, o) + 2 * pad), h = Math.ceil(size * 1.7), c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); set(g, size, o); g.fillStyle = "#fff"; g.fillText(cased(s, o), pad, Math.round(size * 1.15));
    const t = { ...E.texture(c, w, h), pad, base: Math.round(size * 1.15) }; cache.set(key, t); return t;
  };
  /** One run of type with its baseline at y. x is its left edge (or its centre, or its right edge). */
  const text = (s, x, y, size, { color, a = 1, clip, align = "left", dx = 0, dy = 0, scale = [1, 1], from = [0.5, 0.5], rot = 0, ...o } = {}) => {
    if (!s || a <= 0) return 0; const t = glyphs(s, size, o), w = t.w - 2 * t.pad, x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    let cx = x0 - t.pad + t.w / 2, cy = y - t.base + t.h / 2; if (scale[0] !== 1 || scale[1] !== 1) { const ax = x0 + w * from[0], ay = y - cap.H * size * from[1]; cx = ax + (cx - ax) * scale[0]; cy = ay + (cy - ay) * scale[1]; }
    E.quad({ tex: t, x: cx + dx, y: cy + dy, w: t.w, h: t.h, sx: scale[0], sy: scale[1], rot, tint: color, a, clip }); return w;
  };
  /** A line split into words (or letters) that can rise into place one by one from behind its own baseline. */
  const line = (s, { size, x, y, align = "left", by = "word", ...o }) => {
    const w = measure(s, size, o), x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x, items = []; let pre = "";
    for (const part of by === "char" ? [...s] : parts(s)) { items.push({ s: part.trimEnd(), x: x0 + (pre ? measure(pre + part, size, o) - measure(part, size, o) : 0) }); pre += part; }
    return { s, w, x: x0, y, size, items, end: x0 + w, rise(i, p, q = 0, color, more = {}) { if (p <= 0 || q >= 1) return; const it = items[i]; text(it.s, it.x, y, size, { ...o, color, dy: ((1 - p) - q) * size * 1.22, clip: [-1e5, y - size * 1.02, 1e5, y + size * 0.3], ...more }); }, draw(color, more = {}) { items.forEach((_, i) => this.rise(i, 1, 0, color, more)); } };
  };
  /** The largest size at which these lines fit a box. */
  const fit = (lines, w, h, max, o = {}) => Math.floor(Math.min(max, h / (lines.length * F.lh), ...lines.map((l) => (w / measure(l, 1000, o)) * 1000)));

  // ---- pictures. A scene asks; anything not on the card yet is noted, loaded, and the frame is drawn again.
  const store = new Map(), wants = new Set(); let used = new Set(), total = 0, stamp = 0;
  const get = (url) => { used.add(url); const x = store.get(url); if (x) { x.seen = ++stamp; return x; } wants.add(url); return null; };
  const load = async () => {
    const list = [...wants]; wants.clear();
    await Promise.all(list.map(async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`picture ${u} is missing`); const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: "premultiply" }); const t = E.texture(b, b.width, b.height); b.close(); t.seen = ++stamp; store.set(u, t); total += t.px; }));
    if (total > PX) for (const [u, t] of [...store].sort((a, b) => a[1].seen - b[1].seen)) { if (total <= PX * 0.8) break; if (used.has(u)) continue; E.drop(t); store.delete(u); total -= t.px; }
  };
  const soften = new Map(); // how much each piece had to be enlarged, for the report
  /** A piece as a texture, sharp enough for `size` pixels of width; clips move with t (seconds). */
  const pic = (i, size, t = 0) => {
    const P = pieces[i]; if (size / P.w > (soften.get(i) ?? 0)) soften.set(i, size / P.w);
    if (P.frames && size > 200) /* smaller than that nobody sees it move */ return get(`/clip/${i}/${String((P.loop ? Math.max(0, Math.floor(t * fps + 1e-6)) % P.frames : clamp(Math.floor(t * fps + 1e-6), 0, P.frames - 1)) + 1).padStart(4, "0")}.jpg`);
    return get(size > P.thumbW * 1.15 ? P.full : P.thumb);
  };
  const piece = (i) => pieces[i];
  /** A piece laid flat: centre, width, turn; prints and cut-outs get a shadow that follows their own outline. */
  const print = (i, { x, y, w, rot = 0, scale = 1, a = 1, t, clip, r = 0, drop = 1, crop, h, tint = "#000000" }) => {
    const P = pieces[i], hh = h ?? (w * P.h) / P.w, tex = pic(i, w * scale * (crop ? 1 / (crop[2] - crop[0]) : 1), t); if (!tex) return;
    if (drop) { const s = [6 * U * drop, 14 * U * drop]; if (P.cut) E.quad({ tex, x: x + s[0], y: y + s[1], w, h: hh, rot, sx: scale, sy: scale, color: tint, shadow: Math.max(1, Math.log2(Math.max(1, (tex.w / (w * scale)) * 14 * U))), a: 0.34 * a, clip }); else E.quad({ x: x + s[0], y: y + s[1] * 1.4, w, h: hh, rot, sx: scale, sy: scale, r, soft: 30 * U * drop, color: tint, a: 0.36 * a, clip }); }
    E.quad({ tex, crop, x, y, w, h: hh, rot, sx: scale, sy: scale, a, clip, r });
  };
  /** A piece filling a box, keeping its point `at` as near the middle as it can. */
  const fill = (i, { x = W / 2, y = H / 2, w = W, h = H, at = [0.5, 0.5], zoom = 1, t, clip, dim = 0, dimTo = "#0b0b0c", a = 1, r = 0 }) => {
    const P = pieces[i], k = Math.max(w / P.w, h / P.h) * zoom, cw = w / (P.w * k), ch = h / (P.h * k), cx = clamp(at[0], cw / 2, 1 - cw / 2), cy = clamp(at[1], ch / 2, 1 - ch / 2), tex = pic(i, P.w * k, t); if (!tex) return { k, cx, cy };
    E.quad({ tex, crop: [cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2], x, y, w: w + 0.02, h: h + 0.02, clip, dim, color: dimTo, a, r }); return { k, cx, cy };
  };
  /** A piece seen by a camera: its point `at` lands on (x,y), at `z` screen pixels per picture pixel. */
  const shot = (i, { at, x = W / 2, y = H / 2, z, t, dim = 0, clip }) => { const P = pieces[i], tex = pic(i, P.w * z, t); if (tex) E.quad({ tex, x: x + (0.5 - at[0]) * P.w * z, y: y + (0.5 - at[1]) * P.h * z, w: P.w * z, h: P.h * z, dim, color: "#0b0b0c", clip }); };
  /** The least zoom at which the piece covers the frame with `at` on (x,y). */
  const covers = (i, at, x = W / 2, y = H / 2) => { const P = pieces[i], e = 0.004; return Math.max(x / (Math.max(at[0], e) * P.w), (W - x) / (Math.max(1 - at[0], e) * P.w), y / (Math.max(at[1], e) * P.h), (H - y) / (Math.max(1 - at[1], e) * P.h)); };

  // ---- the mark
  const shape = MARKS[look.mark], corners = (w, h, k = 1) => shape.map((s) => s * Math.min(w, h) * k);
  const ticks = (() => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d"), out = []; g.lineWidth = 32; g.lineCap = look.mark === "square" ? "square" : "round"; g.lineJoin = "miter"; g.strokeStyle = "#fff"; const A = [[62, 134], [110, 180], [196, 82]], l1 = Math.hypot(48, 46), l2 = Math.hypot(86, 98);
    for (let k = 1; k <= 8; k++) { g.clearRect(0, 0, 256, 256); const d = (k / 8) * (l1 + l2), p = Math.min(1, d / l1), q = clamp((d - l1) / l2); g.beginPath(); g.moveTo(...A[0]); g.lineTo(lerp(A[0][0], A[1][0], p), lerp(A[0][1], A[1][1], p)); if (q > 0) g.lineTo(lerp(A[1][0], A[2][0], q), lerp(A[1][1], A[2][1], q)); g.stroke(); out.push(E.texture(c, 256, 256)); } return out; })();
  const drawMark = (m) => {
    if (!m || m.a === 0 || !(m.w > 0.5)) return; const w = m.w, h = m.h ?? m.w, col = m.color, rot = m.rot ?? 0, r = m.r ?? corners(w, h, m.round ?? 1);
    if (m.ring > 0 && m.ring < 1) { const g = m.ring * 130 * U; E.quad({ x: m.x, y: m.y, w: w + g, h: h + g, r: corners(w + g, h + g, m.round ?? 1), rot, stroke: 3 * U, color: col, a: 1 - m.ring, clip: m.clip }); }
    E.quad({ x: m.x, y: m.y, w, h, r, rot, color: col, stroke: m.stroke ?? 0, a: m.a ?? 1, clip: m.clip });
    if (m.tick > 0) { const ink = apart(col, look.paper) > 0.25 && contrast(col, look.paper) > 1.7 ? look.paper : look.ink; E.quad({ tex: ticks[clamp(Math.ceil(m.tick * 8) - 1, 0, 7)], x: m.x, y: m.y, w, h, tint: ink }); }
  };

  // ---- small notes in the corners: whose reel it is, and what is on screen
  const N = { size: Math.round((tall ? 34 : 30) * U), x: Math.round(W * (wide ? 0.026 : 0.05)), top: Math.round(H * (tall ? 0.075 : wide ? 0.05 : 0.045)), bottom: Math.round(H * (tall ? 0.8 : 0.955)) };
  const note = (s, side, where, { color, plate }) => {
    if (!s) return; const w = measure(s, N.size, { small: true }), right = side === "right", x = right ? W - N.x - w : N.x, y = where === "top" ? N.top + N.size * 0.7 : N.bottom;
    if (plate) E.quad({ x: x + w / 2, y: y - N.size * 0.33, w: w + N.size * 0.95, h: N.size * 1.62, color: look.paper }); text(s, x, y, N.size, { small: true, color: plate ? look.ink : color });
  };
  const ground = (g) => (g?.startsWith?.("#") ? g : look.grounds[g] ?? look.grounds.plain), ink = (bg) => inkOn(look, bg), mark = (bg) => markOn(look, bg);

  const sizes = []; // the size of every big line, for the report
  return { E, W, H, S, U, tall, wide, look, F, cap, film, fps, rgb, measure, text, line, fit, glyphs, cased, pic, piece, print, fill, shot, covers, drawMark, corners, shape, note, N, ground, ink, mark, mx: Math.round(W * (wide ? 0.061 : 0.07)), rest: 72 * U,
    safe: tall ? { t: H * 0.1, b: H * 0.815 } : { t: H * 0.09, b: H * 0.91 }, dot: (size) => Math.round(size * (F.upper ? 0.17 : 0.19)),
    misses: () => wants.size, load, frameStart: () => { used = new Set(); }, soften, sizes, scene: 0, say(size) { sizes.push({ i: this.scene, size }); } };
}
