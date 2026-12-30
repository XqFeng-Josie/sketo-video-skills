// The words: a big one lying on a picture, whose letters can be flown through, and the small name tabs.
import { bounds, edge } from "./opening.mjs";
const cv = (w, h) => { const c = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))), g = c.getContext("2d", { willReadFrequently: true }); return [c, g]; };
const han = /[\u2e80-\u9fff\uac00-\ud7af\u3040-\u30ff\uff00-\uffef]/, SYSTEM = '"PingFang SC","Hiragino Sans","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
const face = (f, px, small) => { const st = !small && f.stretch ? `${f.stretch} ` : ""; return `${small ? f.small : f.weight} ${st}${px}px ${small && f.smallFont ? "small" : "big"}, ${SYSTEM}`; };
const set = (g, f, px, small) => { g.font = face(f, px, small); if (!small && f.stretch) g.fontStretch = f.stretch; g.letterSpacing = `${(small ? -0.012 : f.ls) * px}px`; g.textBaseline = "alphabetic"; g.fontKerning = "normal"; };

const SIDE = 0.06, EDGE = 0.075; // words keep this far from the frame, because the camera's slow push carries them outwards
/** Lays the word out: its size, its lines, and where each letter sits. All in frame points. */
export function layout(s, f0, W, H) {
  const f = han.test(s.word) ? { ...f0, weight: 700, ls: 0 } : f0; // the system's Chinese, Japanese and Korean type is thin at a poster font's own weight
  const [, g] = cv(8, 8), lines = (f.upper ? s.word.toUpperCase() : s.word).split("|").map((l) => l.trim()); set(g, f, 200); const wide = Math.max(...lines.map((l) => g.measureText(l).width - f.ls * 200)), m = g.measureText("Hxo0"), up = m.actualBoundingBoxAscent / 200, room = (s.size ?? (W >= H ? 0.74 : 0.86)) * W;
  const lead = up + 0.34, tall = up + (lines.length - 1) * lead, px = Math.min((room / wide) * 200, (H * (lines.length > 1 ? 0.66 : 0.5)) / tall), sp = s.small ? Math.max(px * 0.17, Math.min(W, H) * 0.044) : 0, full = tall * px + (sp ? sp * 2.1 : 0);
  set(g, f, px); const y0 = Math.min(H * (1 - EDGE) - full, Math.max(H * EDGE, s.at[1] * H - full / 2)) + up * px, out = { px, small: sp, lines: [], f }; let box = [W, H, 0, 0];
  for (const [i, t] of lines.entries()) { const w = g.measureText(t).width - f.ls * px, x = Math.min(W * (1 - SIDE) - w, Math.max(W * SIDE, s.at[0] * W - w / 2)), y = y0 + i * lead * px; out.lines.push({ t, x, y, w }); box = [Math.min(box[0], x), Math.min(box[1], y - up * px), Math.max(box[2], x + w), Math.max(box[3], y)]; }
  if (sp) { set(g, f, sp, true); const w = g.measureText(s.small).width, x = Math.min(W * (1 - SIDE) - w, Math.max(W * SIDE, s.at[0] * W - w / 2)), y = out.lines.at(-1).y + sp * 1.95; out.note = { t: s.small, x, y, w }; box = [Math.min(box[0], x), box[1], Math.max(box[2], x + w), Math.max(box[3], y + sp * 0.2)]; } out.box = box; return out;
}
const lay = (g, L, k) => { for (const l of L.lines) { set(g, L.f, L.px * k); g.fillText(l.t, l.x * k, l.y * k); } if (L.note) { set(g, L.f, L.small * k, true); g.fillText(L.note.t, L.note.x * k, L.note.y * k); } };
/** The words as a clear picture the size of the frame, `k` times as fine. */
export function drawWords(L, color, W, H, k) { const [c, g] = cv(W * k, H * k); g.fillStyle = color; lay(g, L, k); return c; }

/** The closed inside of one letter, as a distance field. */
export function letter(L, ch, nth) {
  let seen = 0; for (const l of L.lines) for (let i = 0; i < l.t.length; i++) {
    if (l.t[i].toLowerCase() !== ch.toLowerCase() || (l.t[i] !== ch && !L.f.upper) || ++seen < nth) continue; const [, m] = cv(8, 8); set(m, L.f, L.px); const x1 = l.x + m.measureText(l.t.slice(0, i + 1)).width - L.f.ls * L.px, w = m.measureText(l.t[i]).width - L.f.ls * L.px, x0 = x1 - w, mt = m.measureText(l.t[i]), y0 = l.y - mt.actualBoundingBoxAscent, y1 = l.y + mt.actualBoundingBoxDescent, pad = L.px * 0.04;
    const box = [x0 - pad, y0 - pad, w + 2 * pad, y1 - y0 + 2 * pad], k = 900 / Math.max(box[2], box[3]), cw = Math.ceil(box[2] * k), chh = Math.ceil(box[3] * k), [, g] = cv(cw, chh); g.fillStyle = "#000"; g.setTransform(1, 0, 0, 1, -box[0] * k, -box[1] * k); set(g, L.f, L.px * k); g.fillText(l.t, l.x * k, l.y * k); const d = g.getImageData(0, 0, cw, chh).data, ink = new Uint8Array(cw * chh); for (let j = 0; j < ink.length; j++) ink[j] = d[j * 4 + 3] > 127 ? 1 : 0;
    // everything that isn't ink and that the outside can't reach
    const out = new Uint8Array(ink.length), run = (start, mark) => { const todo = [start], got = []; mark[start] = 1; while (todo.length) { const j = todo.pop(), x = j % cw; got.push(j); for (const q of [x > 0 ? j - 1 : -1, x < cw - 1 ? j + 1 : -1, j - cw, j + cw]) if (q >= 0 && q < ink.length && !ink[q] && !mark[q]) { mark[q] = 1; todo.push(q); } } return got; };
    for (let x = 0; x < cw; x++) for (const j of [x, (chh - 1) * cw + x]) if (!ink[j] && !out[j]) run(j, out); for (let y = 0; y < chh; y++) for (const j of [y * cw, y * cw + cw - 1]) if (!ink[j] && !out[j]) run(j, out);
    let best = []; const mark = out.slice(); for (let j = 0; j < ink.length; j++) if (!ink[j] && !mark[j]) { const got = run(j, mark); if (got.length > best.length) best = got; } if (best.length < 60) return null;
    const M = new Uint8Array(ink.length); for (const j of best) M[j] = 1; const b = bounds(M, cw, chh), p = Math.round(Math.max(b.x1 - b.x0, b.y1 - b.y0) * 0.12) + 4, fx = b.x0 - p, fy = b.y0 - p, fw = b.x1 - b.x0 + 2 * p, fh = b.y1 - b.y0 + 2 * p, C = new Float32Array(fw * fh), by = (j) => M[j] || M[j - 1] || M[j + 1] || M[j - cw] || M[j + cw] || M[j - cw - 1] || M[j - cw + 1] || M[j + cw - 1] || M[j + cw + 1]; for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) { const sx = x + fx, sy = y + fy; if (sx >= 0 && sy >= 0 && sx < cw && sy < chh) { const j = sy * cw + sx; C[y * fw + x] = by(j) ? 1 - d[j * 4 + 3] / 255 : 0; } }
    return { sd: edge(C, fw, fh, 1 / k), x: box[0] + fx / k, y: box[1] + fy / k, s: 1 / k, w: fw, h: fh };
  } return null;
}

/** A name tab: one line, or a line and a smaller one under it. */
export function drawTab(s, look, f, W, H) {
  const u = Math.min(W, H) / 1080, tall = H > W, big = look.label.size ?? 1, px = (tall ? 50 : 46) * u * big, sp = (tall ? 38 : 34) * u * big, [, g] = cv(8, 8), tab = { small: f.small, smallFont: f.smallFont, ls: 0, weight: f.small }; set(g, tab, px, true); const w1 = g.measureText(s.label).width; set(g, tab, sp, true); const w2 = s.sub ? g.measureText(s.sub).width : 0, padX = px * 0.72, padY = px * 0.52, h = Math.round(padY * 2 + px * 0.74 + (s.sub ? sp * 1.42 : 0)), w = Math.round(Math.max(w1, w2) + padX * 2);
  const side = Math.round((tall ? 0.055 : 0.0315) * W), [c, q] = cv(w, h); q.fillStyle = look.label.bg; q.beginPath(); q.roundRect(0, 0, w, h, Math.min(h / 2, look.label.round * Math.min(h, px * 2.2))); q.fill(); q.fillStyle = look.label.ink; set(q, tab, px, true); q.fillText(s.label, padX, padY + px * 0.74); if (s.sub) { q.globalAlpha = 0.78; set(q, tab, sp, true); q.fillText(s.sub, padX, padY + px * 0.74 + sp * 1.38); } return { c, w, h, px, sub: s.sub ? sp : null, x: s.corner?.endsWith("right") ? Math.round(W - side - w) : side, y: s.corner?.startsWith("top") ? Math.round((tall ? 0.09 : 0.052) * H) : Math.round(H - (tall ? 0.16 * H : 0.052 * H) - h) };
}
