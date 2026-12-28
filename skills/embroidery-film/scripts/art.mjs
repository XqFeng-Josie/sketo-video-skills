// A logo or a drawing as thread: Chrome paints it, its flat colors are found, and every patch of color gets the stitch that suits its width.
import { areaOf, box, contours, depth, insideOf, raster, simplify } from "./geo.mjs";
import { fill, split } from "./stitches.mjs";
import { letter } from "./letters.mjs";

/** Reads an SVG or a picture: { shape: height / width, colors: [{ hex, share, polys }] } with the picture 1 wide, its middle at 0,0, y going up. */
export async function readArt(studio, file, max = 8) {
  return studio.run(`async function (url, max) {
    const contours = ${contours.toString()}; const img = new Image(); img.src = url; try { await img.decode(); } catch { throw new Error("Chrome can't read this picture"); }
    const iw = img.naturalWidth || 300, ih = img.naturalHeight || 300, k = 1000 / Math.max(iw, ih), w = Math.max(2, Math.round(iw * k)), h = Math.max(2, Math.round(ih * k)), c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d", { willReadFrequently: true }); g.imageSmoothingQuality = "high"; g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data, n = w * h, near = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), at = (i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]]; let clear = 0; for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 40) clear++;
    let ground = null; if (clear < n * 0.02) { const q = [0, w - 1, n - w, n - 1].map(at); if (q.every((p) => near(p, q[0]) < 24)) ground = q[0]; }
    const on = (i) => d[i * 4 + 3] >= 128 && !(ground && near(at(i), ground) < 30), bins = new Map(); let inked = 0; for (let i = 0; i < n; i++) if (on(i)) { inked++; const key = (d[i * 4] >> 3) * 1024 + (d[i * 4 + 1] >> 3) * 32 + (d[i * 4 + 2] >> 3), b = bins.get(key) ?? [0, 0, 0, 0]; b[0]++; b[1] += d[i * 4]; b[2] += d[i * 4 + 1]; b[3] += d[i * 4 + 2]; bins.set(key, b); }
    if (!inked) throw new Error("There is nothing in this picture but its background");
    const pal = []; for (const b of [...bins.values()].sort((p, q) => q[0] - p[0])) { const v = [b[1] / b[0], b[2] / b[0], b[3] / b[0]], hit = pal.find((p) => near(p.v, v) < 38); if (hit) hit.n += b[0]; else pal.push({ v, n: b[0] }); }
    const all = pal.length, keep = pal.sort((p, q) => q.n - p.n).filter((p) => p.n > inked * 0.006).slice(0, max), id = new Int16Array(n).fill(-1), sure = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (on(i)) { let best = 0, m = 1e9; keep.forEach((p, j) => { const e = near(p.v, at(i)); if (e < m) { m = e; best = j; } }); id[i] = best; sure[i] = m < 20 ? 1 : 0; }
    for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) { const i = y * w + x; if (id[i] < 0 || sure[i]) continue; const t = new Map(); for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const j = i + a * w + b; if (sure[j]) t.set(id[j], (t.get(id[j]) ?? 0) + 1); } if (t.size) id[i] = [...t].sort((p, q) => q[1] - p[1])[0][0]; }
    const hex = (v) => "#" + v.map((q) => Math.round(q).toString(16).padStart(2, "0")).join("");
    return { shape: h / w, many: all, colors: keep.map((p, j) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = id[i] === j ? 1 : 0; const s = new Float32Array(n); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; s[i] = (a[i] * 4 + 2 * (a[i - 1] + a[i + 1] + a[i - w] + a[i + w]) + a[i - w - 1] + a[i - w + 1] + a[i + w - 1] + a[i + w + 1]) / 16; } return { hex: hex(p.v), share: p.n / inked, polys: contours(s, w, h, 0.5, (x, y) => [(x + 0.5) / w - 0.5, (h / 2 - y - 0.5) / w]) }; }) };
  }`, studio.file(file), max).then((a) => ({ ...a, colors: a.colors.map((c) => ({ ...c, polys: c.polys.filter((p) => Math.abs(areaOf(p)) > 3e-5).map((p) => simplify([...p, p[0]], 0.0009).slice(0, -1)) })).filter((c) => c.polys.length) }));
}

/** Outlines sorted into pieces: each outer edge with its own holes. */
export function pieces(polys) {
  const list = polys.map((p) => ({ p, a: Math.abs(areaOf(p)), in: insideOf([p]) })).sort((x, y) => y.a - x.a), out = [];
  for (const q of list) { const [x, y] = q.p[0], around = list.filter((o) => o !== q && o.a > q.a && o.in(x, y)); if (around.length % 2 === 0) out.push({ ...q, polys: [q.p] }); else { const home = around.sort((m, n) => m.a - n.a)[0]; out.find((o) => o.p === home.p)?.polys.push(q.p); } }
  return out.map((o) => o.polys);
}
/** The order a hand would take, whatever the order in the file: lines from the top, in a line from the left, so that a word can be read as it grows. What overlaps keeps its order. list: [{ polys, … }] */
export function inOrder(list) {
  const all = list.map((o) => ({ o: [o], b: box(o.polys) })), over = (p, q, a, z) => Math.min(p[z], q[z]) - Math.max(p[a], q[a]), across = (p, q) => over(p, q, "x0", "x1") / Math.min(p.w, q.w), dotOf = all.map((d) => { const s = all.filter((s) => s !== d && d.b.h < s.b.h * 0.45 && across(d.b, s.b) > 0.7 && over(d.b, s.b, "y0", "y1") < 0 && -over(d.b, s.b, "y0", "y1") < s.b.h * 0.35).sort((p, q) => over(d.b, q.b, "y0", "y1") - over(d.b, p.b, "y0", "y1"))[0]; return s ?? null; });
  const few = dotOf.map((s) => (s && dotOf.filter((q) => q === s).length < 3 ? s : null)), groups = all.filter((_, i) => !few[i]); all.forEach((d, i) => { const s = few[i]; if (!s || !groups.includes(s)) { if (s) groups.push(d); return; } s.o.push(...d.o); s.b = box([[[s.b.x0, s.b.y0], [s.b.x1, s.b.y1], [d.b.x0, d.b.y0], [d.b.x1, d.b.y1]]]); }); // the dot of an i belongs to it, and comes after it
  const join = (l, touch) => { const sets = []; for (const g of l) { const hit = sets.filter((s) => s.some((q) => touch(q.b, g.b))), one = [...hit.flat(), g]; for (const h of hit) sets.splice(sets.indexOf(h), 1); sets.push(one.sort((p, q) => l.indexOf(p) - l.indexOf(q))); } return sets; }, edge = (s, k, f) => f(...s.map((g) => g.b[k]));
  const go = (l) => { if (l.length < 2) return l; const rows = join(l, (p, q) => over(p, q, "y0", "y1") > 0); if (rows.length > 1) return rows.sort((p, q) => edge(q, "y1", Math.max) - edge(p, "y1", Math.max)).flatMap(go); const cols = join(l, (p, q) => across(p, q) > 0.35); return cols.length > 1 ? cols.sort((p, q) => edge(p, "x0", Math.min) - edge(q, "x0", Math.min)).flatMap(go) : l; };
  return go(groups).flatMap((g) => g.o);
}
/** Strokes are satin from edge to edge; other shapes are filled in one direction and edged with a fine line. */
export function sewPiece(cloth, piece, { thread, i = 0, dir = 28, edge = true, wide = 0.95 }) {
  { const m = raster(piece, 26), d = depth(m); let top = 0; for (const v of d) if (v > top) top = v; const thick = (2 * top) / m.per, b = box(piece), area = piece.reduce((s, p, k) => s + (k ? -1 : 1) * Math.abs(areaOf(p)), 0);
    if (thick < wide && area > 3.4 * thick * thick) letter(cloth, piece, { thread }); else { fill(cloth, piece, { thread, flow: { angle: dir + (i % 3) * 24 }, max: thick < 1.25 ? 1.4 : 0.46, lift: 0.026, kind: "fill", ragged: 0.002 }); cloth.settle(); if (edge) for (const p of piece) split(cloth, p, { thread: Array.isArray(thread) ? thread[0] : thread, closed: true, r: cloth.r * 1.05 }); cloth.settle(); } }
}
