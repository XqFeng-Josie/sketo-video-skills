// The pointer: one character in several forms (arrow, point, open, fist, peace, slap), made of whatever the look says: a white
// glove, big pixels, yellow rubber, black kid leather. The hand is built from fingers that bend, so its forms melt together.
import { D, lerp } from "./tools.mjs";
export const HAND = {
  open: { f: [[17.5, -14, 25, 30, 6], [7, -18, 34, 11, 2], [-4.5, -18.5, 36, -6, -2], [-15, -15, 32, -24, -6]], th: [-19, 6, 25, -68, 18] },
  fist: { f: [[17, -13, 5, 4, 0], [6, -16, 7, 2, 0], [-5, -16.5, 7.5, -1, 0], [-16, -13.5, 6, -4, 0]], th: [-17, 8, 13, -30, 70] },
  point: { f: [[17, -12, 5, 4, 0], [6.5, -14.5, 7, 2, 0], [-4, -15.5, 8, 0, 0], [-15.5, -14, 45, -2, 0]], th: [-18, 8, 21, -44, 14] },
  peace: { f: [[17, -12, 5, 4, 0], [6.5, -14.5, 7, 2, 0], [-3.5, -15.5, 44, 15, -2], [-15, -14, 43, -14, 2]], th: [-17, 8, 14, -22, 62] },
  slap: { f: [[17.5, -14, 28, 16, 2], [6.8, -18, 36, 5, 0], [-4.5, -18.5, 38, -4, 0], [-15.5, -15, 33, -13, -2]], th: [-19, 6, 24, -60, 16] },
};
const mixHand = (a, b, t) => { const m = (p, q) => p.map((v, i) => lerp(v, q[i], t)); return { f: a.f.map((v, i) => m(v, b.f[i])), th: m(a.th, b.th) }; }, W = 11.6;
function finger(c, [x, y, len, ang, bend], w) { const a = ang * D, b = (ang + bend) * D, mx = x + Math.sin(a) * len * 0.55, my = y - Math.cos(a) * len * 0.55, ex = mx + Math.sin(b) * len * 0.45, ey = my - Math.cos(b) * len * 0.45; c.lineWidth = w; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(mx, my, ex, ey); c.stroke(); return [ex, ey, b]; }
const palm = (c, g) => { c.beginPath(); c.moveTo(-21 - g, -14); c.bezierCurveTo(-23 - g, 4, -20 - g, 16, -13.5 - g, 25 + g); c.lineTo(14 + g, 25 + g); c.bezierCurveTo(20 + g, 15, 24.5 + g, 4, 23.2 + g, -12); c.bezierCurveTo(18, -21 - g, -15, -23 - g, -21 - g, -14); c.closePath(); };
const cuffPath = (c, o) => { c.beginPath(); if (o.long) { c.moveTo(-14, 21); c.lineTo(-18.5, 44); c.quadraticCurveTo(0, 49, 19, 44); c.lineTo(14.5, 21); c.closePath(); } else c.roundRect(-15.5, 22, 31.5, 13.5, 4.5); };
function hand(c, H, o) {
  const ink = o.ink, lw = o.lw, skin = o.skin, dark = o.seam; c.lineCap = "round"; c.lineJoin = "round"; const line = dark ? skin : ink;
  if (o.edge) { const g = lw * 2 + o.edge * 2; c.strokeStyle = "#FFFFFF"; for (const f of [H.th, ...H.f]) finger(c, f, W + g); c.beginPath(); palm(c, 0); c.lineWidth = g; c.stroke(); if (o.cuff) { cuffPath(c, o); c.lineWidth = lw + o.edge * 2; c.stroke(); } }
  if (o.cuff) { cuffPath(c, o); c.fillStyle = o.cuff; c.fill(); c.strokeStyle = dark ? ink : ink; c.lineWidth = lw; c.stroke(); if (o.long) { c.beginPath(); c.moveTo(-17.4, 38.5); c.quadraticCurveTo(0, 43, 17.8, 38.5); c.lineWidth = lw * 0.6; c.stroke(); } }
  c.strokeStyle = line; finger(c, H.th, W + lw * 2); c.beginPath(); palm(c, 0); c.lineWidth = lw * 2; c.stroke(); c.strokeStyle = skin; finger(c, H.th, W); c.fillStyle = skin;
  for (const f of H.f) { c.strokeStyle = dark ? o.seam : line; if (dark) finger(c, f, W + lw * 0.9); else finger(c, f, W + lw * 2); c.strokeStyle = skin; finger(c, f, W); }
  if (dark) { c.save(); c.beginPath(); palm(c, 3); c.clip(); c.restore(); } palm(c, -0.4); c.fillStyle = skin; c.fill();
  c.strokeStyle = dark ? o.seam : line; c.lineWidth = lw * (dark ? 0.55 : 0.8);
  for (let i = 0; i < 3; i++) { const a = H.f[i], b = H.f[i + 1], fold = Math.max(0, 1 - Math.min(a[2], b[2]) / 16); if (fold < 0.2) continue; const x = (a[0] + b[0]) / 2, y = Math.max(a[1], b[1]) + 1; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x, y + 5.5 * fold); c.stroke(); }
  if (dark) for (const x of [-7.5, 0.5, 8.5]) { c.beginPath(); c.moveTo(x, -3); c.lineTo(x + (x > 0 ? -0.6 : 0.8), 11); c.stroke(); } // the three seams on the back of a glove
  if (o.long) { c.strokeStyle = "rgba(255,255,255,.62)"; c.lineWidth = 2.6; c.beginPath(); c.moveTo(-14.5, -3); c.quadraticCurveTo(-15, 7, -10.5, 15); c.stroke(); } // rubber shines
}
const ARROW = [[0, 0], [0, 70], [16.5, 55], [28, 81], [40.5, 75.5], [29, 50.5], [51, 50.5]];
function arrowPath(c, r) { const P = ARROW, n = P.length; c.beginPath(); c.moveTo((P[n - 1][0] + P[0][0]) / 2, (P[n - 1][1] + P[0][1]) / 2); for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; c.arcTo(a[0], a[1], b[0], b[1], r[i]); } c.closePath(); }
function shape(c, form, o) {
  if (form === "arrow") { c.lineJoin = "round"; arrowPath(c, [2.5, 3, 1.5, 3, 3, 1.5, 3]); const solid = !o.long && !o.pixel; c.strokeStyle = "#FFFFFF"; c.lineWidth = solid ? 11 : 9 + o.lw * 2; c.stroke(); if (!solid) { c.strokeStyle = o.ink; c.lineWidth = o.lw * 2; c.stroke(); } c.fillStyle = solid ? o.ink : o.skin; c.fill(); if (solid) { c.strokeStyle = o.ink; c.lineWidth = 2; c.stroke(); } }
  else hand(c, Array.isArray(form) ? mixHand(HAND[form[0]], HAND[form[1]], form[2]) : HAND[form], o);
}
let tiny = null;
/** c is already at the pointer's middle (or, for the arrow, its tip), and turned; o.s: pixels per unit. */
export function drawPointer(c, form, o) {
  if (!o.pixel) { c.save(); c.scale(o.s, o.s); shape(c, form, o); c.restore(); return; }
  // big pixels: drawn small with a hard edge, then blown up without smoothing
  const N = 64, q = o.pixel, k = tiny ??= document.createElement("canvas"); k.width = k.height = N; const t = k.getContext("2d", { willReadFrequently: true }); t.clearRect(0, 0, N, N); t.save(); t.translate(N / 2, N / 2); t.scale(1 / q, 1 / q); shape(t, form, { ...o, lw: q * 1.05, edge: q * 0.9 }); t.restore();
  const im = t.getImageData(0, 0, N, N), a = im.data; for (let i = 0; i < a.length; i += 4) { const on = a[i + 3] > 128; a[i + 3] = on ? 255 : 0; if (on) { const l = a[i] * 0.3 + a[i + 1] * 0.6 + a[i + 2] * 0.1, w = l > 118 ? [255, 255, 255] : [22, 24, 29]; a[i] = w[0]; a[i + 1] = w[1]; a[i + 2] = w[2]; } } t.putImageData(im, 0, 0);
  c.save(); c.imageSmoothingEnabled = false; c.scale(o.s, o.s); c.drawImage(k, (-N / 2) * q, (-N / 2) * q, N * q, N * q); c.restore();
}
