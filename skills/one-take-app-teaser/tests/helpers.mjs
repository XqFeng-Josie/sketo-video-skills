// Made-up screens drawn straight into memory, so the tests need no browser and no FFmpeg.
import { ground, grey, pyramid } from "../scripts/image.mjs";
import { number } from "../scripts/shots.mjs";

/** rects: [x, y, w, h, [r, g, b]] in page px; texts: [words, x, y, size]. Letters are drawn as uneven bars. */
export function screen(id, { size = [1440, 900], density = 4, rects = [], texts = [], bg = [255, 255, 255] } = {}) {
  const [w, h] = size, d = new Uint8Array(w * h * 3); for (let i = 0; i < d.length; i++) d[i] = bg[i % 3];
  const fill = ([x, y, bw, bh, c]) => { for (let j = Math.max(0, Math.round(y)); j < Math.min(h, Math.round(y + bh)); j++) for (let i = Math.max(0, Math.round(x)); i < Math.min(w, Math.round(x + bw)); i++) for (let q = 0; q < 3; q++) d[(j * w + i) * 3 + q] = c[q]; };
  rects.forEach(fill); const lines = texts.map(([t, x, y, s, c = [20, 24, 30]]) => { [...t].forEach((ch, i) => { if (ch !== " ") fill([x + i * s * 0.55, y + s * (0.1 + (ch.charCodeAt(0) % 5) * 0.09), s * 0.32, s * (0.5 + (ch.charCodeAt(0) % 3) * 0.12), c]); }); return { t, x, y, w: t.length * s * 0.55, h: s * 1.25, size: s }; });
  const im = { w, h, d }, pic = { k: 1, rgb: pyramid(im), grey: pyramid(grey(im), 1), ground: ground(im) };
  return { id, kind: "image", src: id, file: id, clip: null, masks: [], px: [w * density, h * density], size: [...size], density, texts: lines, textsFrom: "page", regions: number(rects.map((r) => r.slice(0, 4)), lines, size), pic, picEnd: pic };
}
const RAND = (s) => () => ((s = (s * 48271) % 2147483647) / 2147483647);
/** A picture made of coloured patches: the same seed gives the same picture at any size. */
export function patches(x, y, w, h, seed, n = 9) { const r = RAND(seed), out = [[x, y, w, h, [214, 232, 238]]]; for (let i = 0; i < n * 5; i++) { const pw = (0.05 + r() * 0.2) * w, ph = (0.08 + r() * 0.25) * h; out.push([x + r() * (w - pw), y + r() * (h - ph), pw, ph, [r() * 220, 60 + r() * 160, r() * 220].map(Math.round)]); } return out; }
