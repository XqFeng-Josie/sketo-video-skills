// Thick letters: reads a TrueType font, sets a line of words, and cuts it out of a board. No browser needed.
import { existsSync, readFileSync } from "node:fs";
import { Mesh, area, board } from "./kit/hard.mjs";
import { crossing, merge } from "./kit/merge.mjs";
import { crosses, unite } from "./kit/unite.mjs";

export class Font {
  constructor(file) {
    const b = readFileSync(file), t = (this.b = new DataView(b.buffer, b.byteOffset, b.byteLength)), tag = t.getUint32(0); this.file = file;
    if (tag !== 0x00010000 && tag !== 0x74727565) throw new Error(`${file} can't be cut into letters: it has to be a TrueType font (.ttf). OTF, WOFF and WOFF2 fonts can be saved as TTF first.`);
    this.at = {}; for (let i = 0, n = t.getUint16(4); i < n; i++) { const o = 12 + i * 16; this.at[String.fromCharCode(...[0, 1, 2, 3].map((k) => t.getUint8(o + k)))] = t.getUint32(o + 8); }
    if (!this.at.glyf) throw new Error(`${file} can't be cut into letters: it holds no TrueType outlines.`);
    this.em = t.getUint16(this.at.head + 18); this.long = t.getInt16(this.at.head + 50); this.count = t.getUint16(this.at.maxp + 4); this.wide = t.getUint16(this.at.hhea + 34); this.done = new Map(); this.map = this.cmap();
    const kern = file.replace(/\.ttf$/i, ".kern.json"); this.kern = existsSync(kern) ? JSON.parse(readFileSync(kern, "utf8")).kern : {};
    const h = this.glyph("H"); this.cap = h ? Math.max(...h.rings.flat().map((p) => p[1])) : 0.7;
  }
  cmap() {
    const t = this.b, o = this.at.cmap, out = new Map(); let best = null;
    for (let i = 0, n = t.getUint16(o + 2); i < n; i++) { const s = o + t.getUint32(o + 8 + i * 8), f = t.getUint16(s); if (f === 12 || (f === 4 && best?.f !== 12)) best = { f, s }; }
    if (!best) throw new Error(`${this.file} has no table of letters this skill can read.`);
    const { f, s } = best;
    if (f === 12) for (let i = 0, n = t.getUint32(s + 12); i < n; i++) { const g = s + 16 + i * 12, a = t.getUint32(g), z = t.getUint32(g + 4), first = t.getUint32(g + 8); for (let c = a; c <= z; c++) out.set(c, first + c - a); }
    else { const n = t.getUint16(s + 6) / 2; for (let i = 0; i < n; i++) { const end = t.getUint16(s + 14 + i * 2), a = t.getUint16(s + 16 + n * 2 + i * 2), d = t.getInt16(s + 16 + n * 4 + i * 2), ro = s + 16 + n * 6 + i * 2, r = t.getUint16(ro); for (let c = a; c <= end && c < 0xffff; c++) { let g = r ? t.getUint16(ro + r + (c - a) * 2) : c; if (g || !r) g = (g + d) & 0xffff; if (g) out.set(c, g); } } }
    return out;
  }
  has(ch) { return this.map.has(ch.codePointAt(0)); }
  outline(g, depth = 0) {
    const t = this.b, loca = this.at.loca, a = this.long ? t.getUint32(loca + g * 4) : t.getUint16(loca + g * 2) * 2, z = this.long ? t.getUint32(loca + g * 4 + 4) : t.getUint16(loca + g * 2 + 2) * 2; if (a === z || depth > 5) return [];
    let o = this.at.glyf + a; const n = t.getInt16(o); o += 10;
    if (n < 0) { // made of other glyphs
      const out = [];
      for (let more = true; more; ) { const flags = t.getUint16(o), k = t.getUint16(o + 2); o += 4; let dx, dy; if (flags & 1) { dx = t.getInt16(o); dy = t.getInt16(o + 2); o += 4; } else { dx = t.getInt8(o); dy = t.getInt8(o + 1); o += 2; } let m = [1, 0, 0, 1]; const f = () => { const v = t.getInt16(o) / 16384; o += 2; return v; }; if (flags & 8) { const s = f(); m = [s, 0, 0, s]; } else if (flags & 0x40) m = [f(), 0, 0, f()]; else if (flags & 0x80) m = [f(), f(), f(), f()]; for (const r of this.outline(k, depth + 1)) out.push(r.map(([x, y, on]) => [x * m[0] + y * m[2] + dx, x * m[1] + y * m[3] + dy, on])); more = !!(flags & 0x20); }
      return out;
    }
    const ends = Array.from({ length: n }, (_, i) => t.getUint16(o + i * 2)); o += n * 2; o += 2 + t.getUint16(o); const total = ends.at(-1) + 1, flags = [];
    while (flags.length < total) { const f = t.getUint8(o++); flags.push(f); if (f & 8) for (let r = t.getUint8(o++); r > 0; r--) flags.push(f); }
    const read = (short, same) => { let v = 0; return flags.map((f) => { if (f & short) { const d = t.getUint8(o++); v += f & same ? d : -d; } else if (!(f & same)) { v += t.getInt16(o); o += 2; } return v; }); }, xs = read(2, 16), ys = read(4, 32);
    let from = 0; return ends.map((e) => { const r = []; for (let i = from; i <= e; i++) r.push([xs[i], ys[i], flags[i] & 1]); from = e + 1; return r; });
  }
  /** { rings: closed lines in ems, wide: how far to the next letter } */
  glyph(ch) {
    if (this.done.has(ch)) return this.done.get(ch); const g = this.map.get(ch.codePointAt(0)); if (g === undefined) return null;
    const wide = this.b.getUint16(this.at.hmtx + Math.min(g, this.wide - 1) * 4) / this.em, rings = [];
    for (const r of this.outline(g)) {
      if (r.length < 3) continue; const q = []; r.forEach((p, i) => { const b = r[(i + 1) % r.length]; q.push(p); if (!p[2] && !b[2]) q.push([(p[0] + b[0]) / 2, (p[1] + b[1]) / 2, 1]); }); // two bends in a row have a point between them
      const s = q.findIndex((p) => p[2]), c = [...q.slice(s), ...q.slice(0, s)], out = [];
      for (let i = 0; i < c.length; i++) { const p = c[i], b = c[(i + 1) % c.length]; if (p[2]) { out.push([p[0] / this.em, p[1] / this.em]); continue; } const a = c[i - 1], turn = Math.abs(Math.atan2((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]), (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]))), n = Math.max(2, Math.ceil(turn / 0.24)); for (let k = 1; k < n; k++) { const u = k / n, v = 1 - u; out.push([(v * v * a[0] + 2 * u * v * p[0] + u * u * b[0]) / this.em, (v * v * a[1] + 2 * u * v * p[1] + u * u * b[1]) / this.em]); } }
      rings.push(out.filter((p, i) => { const a = out[(i + out.length - 1) % out.length]; return Math.hypot(p[0] - a[0], p[1] - a[1]) > 1e-6; }));
    }
    let whole = unite(rings); if (whole.some(crosses) || crossing(whole) || !alike(rings, whole)) whole = merge(rings).filter((r) => Math.abs(area(r)) > 1e-6); // a few Chinese letters have strokes that only the thorough way gets apart
    const out = { rings: whole, wide }; this.done.set(ch, out); return out;
  }
}
/** Whether the joined outline covers what the strokes cover, looked at point by point. */
function alike(strokes, whole) {
  const edges = (rings) => rings.flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]])), a = edges(strokes), b = edges(whole), all = strokes.flat(), at = [0, 1].map((k) => Math.min(...all.map((p) => p[k]))), big = [0, 1].map((k) => Math.max(...all.map((p) => p[k])) - at[k]), N = 40; let off = 0;
  const line = (list, y) => list.filter(([p, q]) => p[1] <= y !== q[1] <= y).map(([p, q]) => [p[0] + ((y - p[1]) / (q[1] - p[1])) * (q[0] - p[0]), q[1] > p[1] ? 1 : -1]);
  for (let j = 0; j < N; j++) { const y = at[1] + ((j + 0.4137) / N) * big[1], u = line(a, y), v = line(b, y); for (let i = 0; i < N; i++) { const x = at[0] + ((i + 0.3791) / N) * big[0], inn = u.reduce((w, c) => w + (c[0] > x ? c[1] : 0), 0) !== 0, now = v.filter((c) => c[0] > x).length % 2 === 1; if (inn !== now) off++; } }
  return off < 3;
}
const within = ([x, y], ring) => { let on = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xa, ya] = ring[i], [xb, yb] = ring[j]; if (ya > y !== yb > y && x < ((xb - xa) * (y - ya)) / (yb - ya) + xa) on = !on; } return on; };
/** Which rings are solid and which are holes in them, by how deep they lie inside each other. */
export function nest(rings) {
  const deep = rings.map((r, i) => rings.filter((q, j) => j !== i && Math.abs(area(q)) > Math.abs(area(r)) && within(r[0], q)).length), solid = [];
  rings.forEach((r, i) => { if (deep[i] % 2 === 0) solid.push({ outer: r, holes: [], i }); });
  rings.forEach((r, i) => { if (deep[i] % 2) { const own = solid.filter((s) => deep[s.i] === deep[i] - 1 && within(r[0], s.outer)).sort((a, b) => Math.abs(area(a.outer)) - Math.abs(area(b.outer)))[0]; own?.holes.push(r); } });
  return solid;
}

/** The first of several fonts that has a letter sets it, so that a name can hold two scripts. */
export class Type {
  constructor(files) { this.fonts = files.map((f) => new Font(f)); }
  missing(text) { return [...new Set([...text].filter((c) => c.trim() && !this.fonts.some((f) => f.has(c))))]; }
  get cap() { return this.fonts[0].cap; }
  /** One line. Returns { rings, x0, x1, y0, y1 } with the first letter at 0 and the line's foot at 0. */
  line(text, size, track = this.track ?? 0) {
    let x = 0, was = null, whole = this.fonts.find((f) => [...text].every((c) => !c.trim() || f.has(c))); const rings = [];
    for (const ch of text) { const f = whole ?? this.fonts.find((q) => q.has(ch)) ?? this.fonts[0], g = f.glyph(ch === "\u00a0" ? " " : ch) ?? { rings: [], wide: 0.3 }; if (was?.f === f) x += (f.kern[was.ch + ch] ?? 0) / f.em; rings.push(...g.rings.map((r) => r.map(([a, b]) => [(a + x) * size, b * size]))); x += g.wide + track; was = { f, ch }; }
    const p = rings.flat(); return { rings, x0: Math.min(...p.map((q) => q[0])), x1: Math.max(...p.map((q) => q[0])), y0: Math.min(...p.map((q) => q[1])), y1: Math.max(...p.map((q) => q[1])) };
  }
  /** A line as a solid with its front at y = 0. align: where 0 lies on it. Returns the mesh and its size. */
  solid(text, size, { thick = 0.02, align = "center", track = this.track ?? 0, round = 0.0032, lead = 0.92 } = {}) {
    const lines = text.split("|").map((s) => this.line(s.trim(), size, track)), mesh = new Mesh(), box = [1e9, 1e9, -1e9, -1e9];
    lines.forEach((l, i) => {
      const dx = align === "left" ? -l.x0 : align === "right" ? -l.x1 : -(l.x0 + l.x1) / 2, dy = (lines.length - 1 - i) * size * lead; for (const s of nest(l.rings)) board(mesh, s.outer.map(([x, y]) => [x + dx, y + dy]), s.holes.map((h) => h.map(([x, y]) => [x + dx, y + dy])), thick, round, false);
      box[0] = Math.min(box[0], l.x0 + dx); box[1] = Math.min(box[1], l.y0 + dy); box[2] = Math.max(box[2], l.x1 + dx); box[3] = Math.max(box[3], l.y1 + dy);
    });
    return { mesh: mesh.done, box };
  }
}
