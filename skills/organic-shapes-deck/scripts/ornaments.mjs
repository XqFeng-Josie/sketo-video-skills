// Organic shapes, drawn in code: hand-tuned blobs and pebbles with stippled grain, brush-stroke
// squiggles, rings and sparks, sprouts with veined leaves, pebble cairns and confetti dots.
//
// Craft rules: flat colour only (no gradients, no filters, no feTurbulence). Texture is vector: specks
// placed only inside each shape (point-in-polygon at build time, so nothing needs a clipPath id), denser
// on the shaded side so a flat shape reads as a pebble with a little volume (stippling), plus a few short
// fibres. Pen lines are brush strokes: a filled outline whose width swells and tapers along the line, so
// they look drawn rather than stroked. Everything is seeded; the same seed draws the same shape.
//
// Each ornament returns an <svg> with data-ornament and data-ornament-name, positioned by its caller
// through `x`, `y`, `rot` and `cls`. blobArt() draws the same blobs without data-ornament, for plates and
// backgrounds that text sits on.

const f = (n) => (Math.round(n * 10) / 10).toString();
const i0 = (n) => Math.round(n).toString();
const px = (v) => (typeof v === "string" ? v : `${f(v)}px`);

/** A small seeded random generator (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return h >>> 0;
}

const hex2 = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
/** Mix two #RRGGBB colours: t = 0 gives a, 1 gives b. */
export function mix(a, b, t) {
  const A = hex2(a), B = hex2(b);
  return "#" + A.map((v, k) => Math.round(v + (B[k] - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
}
const lum = (h) => { const [r, g, b] = hex2(h).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

// ---------------------------------------------------------------- geometry

// Hand-tuned blob profiles: radius multipliers at even angles, clockwise from the top. Tuned by eye so
// each shape has one character (a dent, a shoulder, a lean) rather than random wobble.
export const PROFILES = {
  pebble: [1.0, 1.05, 0.98, 0.93, 1.0, 1.06, 0.97, 0.94],
  bean: [0.92, 1.02, 1.1, 1.04, 0.95, 1.02, 1.12, 1.0, 0.7, 0.74],
  potato: [1.0, 0.86, 1.06, 1.16, 0.92, 0.84, 1.04, 1.14, 0.95, 0.88],
  cloud: [1.08, 0.86, 1.1, 0.9, 1.04, 0.92, 1.12, 0.86, 1.06, 0.9, 1.1, 0.86],
  drop: [1.2, 1.04, 0.92, 0.86, 0.94, 1.06, 1.0, 0.86, 0.8, 0.98],
  leaf: [1.0, 0.8, 0.74, 0.88, 1.1, 1.0, 0.78, 0.72, 0.9, 1.12],
  kidney: [1.0, 1.08, 1.04, 0.96, 1.0, 1.06, 0.98, 0.62, 0.66, 0.96],
};

/** Catmull-Rom through closed points, as cubic Bezier segments [p0, c1, c2, p1]. */
function closedSegments(pts, k = 1) {
  const n = pts.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    out.push([p1, [p1[0] + (p2[0] - p0[0]) * k / 6, p1[1] + (p2[1] - p0[1]) * k / 6], [p2[0] - (p3[0] - p1[0]) * k / 6, p2[1] - (p3[1] - p1[1]) * k / 6], p2]);
  }
  return out;
}
const bez = ([a, b, c, d], t) => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};
const segPath = (segs) => `M${f(segs[0][0][0])} ${f(segs[0][0][1])}` + segs.map(([, b, c, d]) => `C${f(b[0])} ${f(b[1])} ${f(c[0])} ${f(c[1])} ${f(d[0])} ${f(d[1])}`).join("") + "Z";
const sample = (segs, per = 14) => segs.flatMap((s) => Array.from({ length: per }, (_, j) => bez(s, j / per)));

/** Is a point inside a polygon (even-odd ray cast)? */
export function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/**
 * A fast inside test for one polygon: the inside intervals of every 1 px row, computed once (even-odd,
 * like inside()). Grain and innerRect ask thousands of points of the same shape.
 */
export function mask(poly, { strict = false } = {}) {
  const ys = poly.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  const rows = [];
  for (let y = y0; y <= y1; y++) {
    const xs = [];
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y)) xs.push(((xj - xi) * (y - yi)) / (yj - yi) + xi);
    }
    rows.push(xs.sort((a, b) => a - b));
  }
  const at = (r, x) => {
    if (!r) return false;
    let c = false;
    for (const v of r) { if (x < v) break; c = !c; }
    return c;
  };
  // strict: inside only if inside on both neighbouring rows (floor and ceil of y), so a yes is never
  // wrong between rows; the loose form rounds to the nearest row (good enough for grain specks)
  if (strict) return (x, y) => at(rows[Math.floor(y) - y0], x) && at(rows[Math.ceil(y) - y0], x);
  return (x, y) => at(rows[Math.round(y) - y0], x);
}

/**
 * A blob that fills the box (x0, y0, w, h) exactly: profile radii around the centre, a seeded wobble of
 * `wobble` on each radius, smoothed, then scaled so its outline touches all four sides of the box.
 * Returns { d, poly, segs, box }.
 */
export function blobShape({ profile = "pebble", x0 = 0, y0 = 0, w = 200, h = 160, seed = 1, wobble = 0.05, turn = 0 } = {}) {
  const r = rng(seed);
  const prof = Array.isArray(profile) ? profile : PROFILES[profile] ?? PROFILES.pebble;
  const n = prof.length;
  const raw = prof.map((m, i) => {
    const a = -Math.PI / 2 + turn + (i / n) * Math.PI * 2 + (r() - 0.5) * (0.35 / n) * Math.PI;
    const rr = m * (1 + (r() * 2 - 1) * wobble);
    return [Math.cos(a) * rr, Math.sin(a) * rr];
  });
  const s0 = sample(closedSegments(raw), 10);
  const xs = s0.map((p) => p[0]), ys = s0.map((p) => p[1]);
  const [mnx, mxx, mny, mxy] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pts = raw.map(([x, y]) => [x0 + ((x - mnx) / (mxx - mnx)) * w, y0 + ((y - mny) / (mxy - mny)) * h]);
  const segs = closedSegments(pts);
  return { d: segPath(segs), poly: sample(segs, 16), segs, box: { x: x0, y: y0, w, h } };
}

/** Shrink a polygon toward its centroid (a cheap inset for margins). */
function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p[0]; y += p[1]; }
  return [x / poly.length, y / poly.length];
}

/**
 * The largest axis-aligned rectangle of a given aspect (w / h) that sits inside the blob with `pad` to
 * spare, searched around the centroid. Text in a blob goes in this rectangle, so it never leaves the shape.
 */
export function innerRect(poly, aspect = 1.6, pad = 0, also = null) {
  const [cx0, cy0] = centroid(poly);
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const W = Math.max(...xs) - Math.min(...xs), H = Math.max(...ys) - Math.min(...ys);
  const tests = (also ? [poly, also] : [poly]).map((q) => mask(q, { strict: true }));
  const e = pad + 0.75; // a sub-pixel safety inset on top of pad, so containment holds at pad 0 too
  const ok = (cx, cy, w, h) => {
    const x0 = cx - w / 2 - e, x1 = cx + w / 2 + e, y0 = cy - h / 2 - e, y1 = cy + h / 2 + e;
    // every edge is walked in steps of at most 3 px, so a dent between samples can't slip in
    const nx = Math.max(2, Math.ceil((x1 - x0) / 3)), ny = Math.max(2, Math.ceil((y1 - y0) / 3));
    for (const P of tests) {
      for (let k = 0; k <= nx; k++) { const X = x0 + ((x1 - x0) * k) / nx; if (!P(X, y0) || !P(X, y1)) return false; }
      for (let k = 0; k <= ny; k++) { const Y = y0 + ((y1 - y0) * k) / ny; if (!P(x0, Y) || !P(x1, Y)) return false; }
    }
    return true;
  };
  let best = { x: cx0, y: cy0, w: 0, h: 0 };
  for (let dx = -0.08; dx <= 0.081; dx += 0.04) for (let dy = -0.08; dy <= 0.081; dy += 0.04) {
    const cx = cx0 + dx * W, cy = cy0 + dy * H;
    let lo = 0, hi = Math.min(W, H * aspect) * 1.2;
    for (let it = 0; it < 22; it++) { const m = (lo + hi) / 2; if (ok(cx, cy, m, m / aspect)) lo = m; else hi = m; }
    if (lo > best.w) best = { x: cx - lo / 2, y: cy - lo / aspect / 2, w: lo, h: lo / aspect };
  }
  return best;
}

// ---------------------------------------------------------------- texture

/**
 * Stipple grain for a shape: specks only inside `poly` (and `margin` from its edge), denser toward the
 * shaded side (light from the top left), in a darker and a lighter tone of the fill, plus a few fibres.
 * Returns SVG paths. `density` is specks per 1000 square px at the light side.
 */
export function grain(poly, fill, { seed = 1, density = 14, margin = 3, shade = 1, ink = "#000000", fibres = true, scale = 1 } = {}) {
  const r = rng(seed ^ 0x5eed);
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const W = x1 - x0, H = y1 - y0;
  const light = lum(fill) > 0.5;
  const darkTone = mix(fill, ink, light ? 0.36 : 0.44);
  const liteTone = mix(fill, "#FFFFFF", light ? 0.55 : 0.38);
  const In = mask(poly);
  const inn = (x, y) => In(x, y) && In(x - margin, y) && In(x + margin, y) && In(x, y - margin) && In(x, y + margin);
  // low-frequency unevenness, so the grain clumps a little like real print
  const ph = [r() * 6.28, r() * 6.28, r() * 6.28];
  const clump = (u, v) => 0.75 + 0.25 * Math.sin(u * 7 + ph[0]) * Math.sin(v * 5 + ph[1]) + 0.12 * Math.sin((u + v) * 13 + ph[2]);
  const n = Math.round((W * H * density) / 1000);
  const dk = [[], []], lt = [];
  for (let k = 0; k < n; k++) {
    const x = x0 + r() * W, y = y0 + r() * H;
    const u = (x - x0) / W, v = (y - y0) / H;
    const s = Math.min(1, Math.max(0, u * 0.5 + v * 0.7 - 0.2)); // 0 at the lit top left, 1 at the shaded bottom right
    const p = Math.min(1, (0.3 + shade * 1.4 * Math.pow(s, 1.3)) * clump(u, v));
    if (r() > p) { if (r() < 0.09 * (1 - s) && inn(x, y)) lt.push(`M${f(x)} ${f(y)}h0`); continue; }
    if (!inn(x, y)) continue;
    (r() < 0.14 ? dk[1] : dk[0]).push(`M${f(x)} ${f(y)}h0`);
  }
  let fib = "";
  if (fibres) {
    const m = Math.round((W * H) / (typeof fibres === "number" ? fibres : 12000));
    const parts = [];
    for (let k = 0; k < m; k++) {
      const x = x0 + r() * W, y = y0 + r() * H, a = r() * Math.PI, L = (4 + r() * 7) * scale;
      const ex = x + Math.cos(a) * L, ey = y + Math.sin(a) * L;
      if (!inn(x, y) || !inn(ex, ey)) continue;
      const mx = (x + ex) / 2 + Math.sin(a) * L * 0.25, my = (y + ey) / 2 - Math.cos(a) * L * 0.25;
      parts.push(`M${f(x)} ${f(y)}Q${f(mx)} ${f(my)} ${f(ex)} ${f(ey)}`);
    }
    if (parts.length) fib = `<path d="${parts.join("")}" fill="none" stroke="${darkTone}" stroke-width="${f(1.2 * scale)}" stroke-linecap="round" opacity=".85"/>`;
  }
  const dot = (arr, w, c, o = 1) => (arr.length ? `<path d="${arr.join("")}" stroke="${c}" stroke-width="${f(w * scale)}" stroke-linecap="round"${o < 1 ? ` opacity="${o}"` : ""}/>` : "");
  return dot(dk[0], 1.6, darkTone, 0.95) + dot(dk[1], 2.7, darkTone, 0.75) + dot(lt, 1.9, liteTone, 0.95) + fib;
}

// ---------------------------------------------------------------- brush strokes

/**
 * A brush stroke along a centreline (points), as a filled outline: width `w`, swelling a little in the
 * middle, tapering over `taper` of the length at each end, with a slow seeded wobble in width.
 */
export function brush(pts, { w = 6, taper = 0.18, seed = 1, startTaper = true, endTaper = true, swell = 0.18 } = {}) {
  const r = rng(seed ^ 0xb055);
  const ph = r() * 6.28, fr = 2 + r() * 3;
  const L = [0];
  for (let k = 1; k < pts.length; k++) L.push(L[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const total = L[L.length - 1] || 1;
  const left = [], right = [];
  for (let k = 0; k < pts.length; k++) {
    const t = L[k] / total;
    const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)];
    let nx = -(b[1] - a[1]), ny = b[0] - a[0];
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    let ww = w * (1 + swell * Math.sin(Math.PI * t)) * (1 + 0.1 * Math.sin(t * fr * 6.28 + ph));
    if (startTaper && t < taper) ww *= 0.25 + 0.75 * Math.sin((t / taper) * Math.PI / 2);
    if (endTaper && t > 1 - taper) ww *= 0.25 + 0.75 * Math.sin(((1 - t) / taper) * Math.PI / 2);
    left.push([pts[k][0] + nx * ww / 2, pts[k][1] + ny * ww / 2]);
    right.push([pts[k][0] - nx * ww / 2, pts[k][1] - ny * ww / 2]);
  }
  const all = [...left, ...right.reverse()];
  return `M${all.map((p) => `${f(p[0])} ${f(p[1])}`).join("L")}Z`;
}

/** Points along the outline of a shape from fraction a to b of its perimeter (the shape's sampled poly). */
function along(poly, a, b) {
  const n = poly.length, out = [];
  const s = Math.floor(a * n), e = Math.floor(b * n);
  for (let k = s; k <= e; k++) out.push(poly[((k % n) + n) % n]);
  return out;
}

// ---------------------------------------------------------------- wrappers

function wrap({ w, h, body, name, cls = "", x, y, rot = 0, style = "", ornament = true, under = false }) {
  const pos = x !== undefined || y !== undefined ? `left:${px(x ?? 0)};top:${px(y ?? 0)};` : "";
  const tr = rot ? `transform:rotate(${f(rot)}deg);` : "";
  const mark = ornament ? ` data-ornament data-ornament-name="${name}"` : ` data-shape="${name}"`;
  return `<svg class="os-orn ${cls}"${mark}${under ? " data-under" : ""} aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="0 0 ${f(w)} ${f(h)}" style="${pos}${tr}${style}">${body}</svg>`;
}

/**
 * The drawing of one blob: an optional offset outline (a hand trace that misses a little of the way
 * round), the fill, its grain, and an optional light rim on the lit side.
 */
function blobBody(shape, { fill, ink, seed, grainDensity = 14, outline = false, outlineOffset = [12, 10], outlineW = 3.2, rim = false, shade = 1, scale = 1 }) {
  let s = "";
  s += `<path d="${shape.d}" fill="${fill}"/>`;
  s += grain(shape.poly, fill, { seed, density: grainDensity, ink, shade, scale });
  if (rim) {
    // a thin lighter lip along the top left edge, as if the shape caught the light
    const lip = along(shape.poly, 0.62, 0.9).map(([x, y]) => [x + 4 * scale, y + 4 * scale]);
    s += `<path d="${brush(lip, { w: 3 * scale, seed: seed + 3, taper: 0.3 })}" fill="${mix(fill, "#FFFFFF", lum(fill) > 0.5 ? 0.5 : 0.3)}" opacity=".75"/>`;
  }
  if (outline) {
    const r = rng(seed ^ 0x0071);
    const start = r();
    const [dx, dy] = outlineOffset;
    const pts = along(shape.poly, start, start + 0.86 + r() * 0.06).map(([x, y]) => [x + dx, y + dy]);
    s += `<path data-outline="${dx},${dy}" d="${brush(pts, { w: outlineW, seed: seed + 9, taper: 0.06, swell: 0.12 })}" fill="${ink}"/>`;
  }
  return s;
}

/**
 * A grained blob. With ornament: false it is plain art (no data-ornament), for a plate or a backdrop
 * text may sit on; then `shapeOut` receives the shape so the caller can place text in innerRect().
 */
export function blob({ w = 240, h = 200, profile = "pebble", fill = "#C8643F", ink = "#2C2320", seed = 1, wobble = 0.05, turn = 0, outline = false, outlineOffset, rim = false, grainDensity = 14, shade = 1, x, y, rot = 0, cls = "", name = "blob", ornament = true, under = false, style = "", shapeOut } = {}) {
  const off = outline ? (outlineOffset ?? outlineOffsetFor(w, h)) : [0, 0];
  const m0 = outline || Math.min(w, h) > 80 ? 4 : 1;
  const pad = outline ? Math.max(4, Math.abs(off[0]), Math.abs(off[1])) + 4 : m0;
  const shape = blobShape({ profile, x0: m0, y0: m0, w: w - pad - m0, h: h - pad - m0, seed, wobble, turn });
  if (outline) shape.outlinePoly = shape.poly.map(([a, b]) => [a + off[0], b + off[1]]);
  if (shapeOut) shapeOut(shape);
  const scale = Math.max(0.8, Math.min(1.6, Math.min(w, h) / 360));
  return wrap({ w, h, name, cls, x, y, rot, ornament, under, style, body: blobBody(shape, { fill, ink, seed, outline, outlineOffset: off, rim, grainDensity, shade, outlineW: Math.max(2.4, 3.2 * scale), scale }) });
}

/** The pen outline's offset for a blob of a given box: down and to the right, growing with its size. */
export function outlineOffsetFor(w, h) { return [Math.round(Math.min(w, h) * 0.05) + 4, Math.round(Math.min(w, h) * 0.045) + 3]; }

/** blob() as art for plates and backdrops: no data-ornament. */
export const blobArt = (o) => blob({ ...o, ornament: false });

/** A hollow blob drawn as one pen line, going a little more than once round (a frame or a doodled circle). */
export function ring({ w = 220, h = 180, profile = "potato", color = "#2C2320", seed = 1, stroke = 5, turns = 1.08, x, y, rot = 0, cls = "", name = "ring" } = {}) {
  const pad = stroke + 4;
  const a = blobShape({ profile, x0: pad, y0: pad, w: w - 2 * pad, h: h - 2 * pad, seed, wobble: 0.06 });
  const b = blobShape({ profile, x0: pad + 3, y0: pad - 2, w: w - 2 * pad - 6, h: h - 2 * pad, seed: seed + 1, wobble: 0.06 });
  const n = a.poly.length, end = Math.floor(n * turns);
  const pts = [];
  for (let k = 0; k <= end; k++) {
    const t = k / end, p = a.poly[k % n], q = b.poly[k % n];
    pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); // the second time round drifts off the first
  }
  return wrap({ w, h, name, cls, x, y, rot, body: `<path d="${brush(pts, { w: stroke, seed, taper: 0.1 })}" fill="${color}"/>` });
}

/** A wavy pen line, `waves` crests long, tapering at both ends. pair: a second line below, like a doodle. */
export function squiggle({ w = 260, h = 60, waves = 2.5, color = "#2C2320", seed = 1, stroke = 6, pair = false, x, y, rot = 0, cls = "", name = "squiggle" } = {}) {
  const r = rng(seed);
  const line = (yo, ph) => {
    const pts = [];
    const amp = (h - stroke * 2 - (pair ? h * 0.32 : 0)) / 2;
    for (let k = 0; k <= 90; k++) {
      const t = k / 90, xx = stroke + t * (w - stroke * 2);
      const a = amp * (0.82 + 0.18 * Math.sin(t * 3.1 + ph));
      pts.push([xx, yo + amp + stroke + Math.sin(t * waves * Math.PI * 2 + ph) * a]);
    }
    return pts;
  };
  const ph = r() * 0.6;
  let body = `<path d="${brush(line(0, ph), { w: stroke, seed })}" fill="${color}"/>`;
  if (pair) body += `<path d="${brush(line(h * 0.3, ph + 0.5).map(([a, b], k) => [a * 0.86 + w * 0.08, b]), { w: stroke * 0.8, seed: seed + 2 })}" fill="${color}"/>`;
  return wrap({ w, h, name, cls, x, y, rot, body });
}

/** A hand underline: a quick marker swipe that arches a little and thins out, with a shorter second pass. */
export function underline({ w = 360, h = 34, color = "#C8643F", seed = 1, stroke = 8, x, y, rot = 0, cls = "", name = "underline" } = {}) {
  const r = rng(seed);
  const line = (x0, x1, y0, rise, sag) => Array.from({ length: 50 }, (_, k) => { const t = k / 49; return [x0 + t * (x1 - x0), y0 - t * rise - Math.sin(t * Math.PI) * sag + Math.sin(t * 11 + r() * 0.3) * 0.6]; });
  const a = line(stroke, w - stroke, h * 0.42, 4 + r() * 3, 3 + r() * 3);
  const b = line(w * 0.12, w * 0.78, h * 0.78, 2 + r() * 2, 2);
  return wrap({ w, h, name, cls, x, y, rot, body: `<path d="${brush(a, { w: stroke, seed, taper: 0.22, swell: 0.25 })}" fill="${color}"/><path d="${brush(b, { w: stroke * 0.6, seed: seed + 1, taper: 0.3 })}" fill="${color}" opacity=".9"/>` });
}

/** A hand-drawn spark: three or four brush strokes crossing near the centre, of uneven length. */
export function spark({ size = 80, color = "#2C2320", seed = 1, arms = 4, stroke, x, y, rot = 0, cls = "", name = "spark" } = {}) {
  const r = rng(seed);
  const c = size / 2, sw = stroke ?? Math.max(3, size * 0.075);
  let body = "";
  for (let k = 0; k < arms; k++) {
    const a = (k / arms) * Math.PI + (r() - 0.5) * 0.22;
    const L1 = c * (0.62 + r() * 0.3), L2 = c * (0.62 + r() * 0.3);
    const ox = (r() - 0.5) * size * 0.05, oy = (r() - 0.5) * size * 0.05;
    const pts = [[c + ox - Math.cos(a) * L1, c + oy - Math.sin(a) * L1], [c + ox, c + oy], [c + ox + Math.cos(a) * L2, c + oy + Math.sin(a) * L2]];
    const dense = [];
    for (let s = 0; s < 2; s++) for (let k2 = 0; k2 <= 10; k2++) { const t = k2 / 10; dense.push([pts[s][0] + (pts[s + 1][0] - pts[s][0]) * t, pts[s][1] + (pts[s + 1][1] - pts[s][1]) * t]); }
    body += `<path d="${brush(dense, { w: sw, seed: seed + k, taper: 0.35, swell: 0.3 })}" fill="${color}"/>`;
  }
  return wrap({ w: size, h: size, name, cls, x, y, rot, body });
}

/** A leaf: two arcs from base to tip, grained, with a midrib and two side veins. */
function leafBody(base, tip, width, fill, vein, seed, scale) {
  const [bx, by] = base, [tx, ty] = tip;
  const dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
  const c1 = [bx + dx * 0.3 + nx * width, by + dy * 0.3 + ny * width], c2 = [bx + dx * 0.78 + nx * width * 0.55, by + dy * 0.78 + ny * width * 0.55];
  const c3 = [bx + dx * 0.78 - nx * width * 0.6, by + dy * 0.78 - ny * width * 0.6], c4 = [bx + dx * 0.3 - nx * width * 0.95, by + dy * 0.3 - ny * width * 0.95];
  const segs = [[base, c1, c2, tip], [tip, c3, c4, base]];
  const d = `M${f(bx)} ${f(by)}C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(tx)} ${f(ty)}C${f(c3[0])} ${f(c3[1])} ${f(c4[0])} ${f(c4[1])} ${f(bx)} ${f(by)}Z`;
  const poly = sample(segs, 24);
  const mid = Array.from({ length: 20 }, (_, k) => { const t = 0.04 + (k / 19) * 0.8; return [bx + dx * t + nx * Math.sin(t * Math.PI) * width * 0.08, by + dy * t + ny * Math.sin(t * Math.PI) * width * 0.08]; });
  let veins = "";
  for (const [t, side] of [[0.35, 1], [0.55, -1], [0.62, 1]]) {
    const p = [bx + dx * t, by + dy * t];
    const q = [p[0] + (dx / L) * L * 0.16 + nx * side * width * 0.5, p[1] + (dy / L) * L * 0.16 + ny * side * width * 0.5];
    veins += `<path d="${brush([p, [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], q], { w: 1.6 * scale, seed: seed + t * 10, taper: 0.5 })}" fill="${vein}" opacity=".8"/>`;
  }
  return `<path d="${d}" fill="${fill}"/>` + grain(poly, fill, { seed, density: 26, margin: 2, fibres: false, scale: Math.min(1, scale) }) +
    `<path d="${brush(mid, { w: 2.4 * scale, seed, taper: 0.4 })}" fill="${vein}" opacity=".85"/>` + veins;
}

/**
 * A sprout: a pebble of soil, a stem that leans and curls, two leaves and a bud. `leaf` is the leaf
 * colour, `soil` the pebble's, `ink` the stem and veins.
 */
export function sprout({ w = 150, h = 200, leaf = "#7D9468", soil = "#C8643F", ink = "#2C2320", seed = 1, lean = 1, x, y, rot = 0, cls = "", name = "sprout" } = {}) {
  const r = rng(seed);
  const scale = Math.max(0.8, h / 200);
  const soilH = h * 0.22, soilW = w * 0.7;
  const sx = w / 2, sy = h - soilH * 0.55;
  const stem = [];
  const top = [w / 2 + lean * w * 0.06, h * 0.22];
  for (let k = 0; k <= 30; k++) {
    const t = k / 30;
    stem.push([sx + (top[0] - sx) * t + Math.sin(t * Math.PI) * lean * w * 0.1, sy + (top[1] - sy) * t]);
  }
  const at = (t) => stem[Math.round(t * 30)];
  const vein = mix(leaf, ink, 0.45);
  const L = h * 0.3, Wd = h * 0.085;
  const p1 = at(0.55), p2 = at(0.78);
  let body = "";
  body += `<path d="${brush(stem, { w: 4.2 * scale, seed, taper: 0.25, startTaper: false, swell: 0.1 })}" fill="${ink}"/>`;
  body += leafBody(p1, [p1[0] - L * 0.95, p1[1] - L * 0.42 - r() * 6], Wd, leaf, vein, seed + 1, scale);
  body += leafBody(p2, [p2[0] + L * 0.86, p2[1] - L * 0.5 - r() * 6], Wd * 0.9, mix(leaf, "#FFFFFF", 0.12), vein, seed + 2, scale);
  const tp = stem[stem.length - 1];
  body += leafBody(tp, [tp[0] - L * 0.12 * lean, tp[1] - L * 0.42], Wd * 0.55, leaf, vein, seed + 3, scale);
  const soilShape = blobShape({ profile: "pebble", x0: (w - soilW) / 2, y0: h - soilH - 2, w: soilW, h: soilH, seed: seed + 7, wobble: 0.04 });
  body += `<path d="${soilShape.d}" fill="${soil}"/>` + grain(soilShape.poly, soil, { seed: seed + 7, density: 24, ink, margin: 2, scale: Math.min(1, scale) });
  return wrap({ w, h, name, cls, x, y, rot, body });
}

/** Pebbles: a small cairn (stacked) or a scattered row, each grained, with a light highlight stroke. */
export function pebbles({ w = 200, h = 170, colors = ["#C8643F", "#E3B55B", "#7D9468"], ink = "#2C2320", seed = 1, stack = true, x, y, rot = 0, cls = "", name = "pebbles" } = {}) {
  const r = rng(seed);
  const parts = stack
    ? [{ cx: 0.5, cy: 0.8, w: 0.92, h: 0.36 }, { cx: 0.46 + r() * 0.06, cy: 0.5, w: 0.66, h: 0.3 }, { cx: 0.52 + r() * 0.05, cy: 0.23, w: 0.4, h: 0.24 }]
    : [{ cx: 0.2, cy: 0.66, w: 0.38, h: 0.5 }, { cx: 0.58, cy: 0.55, w: 0.42, h: 0.7 }, { cx: 0.88, cy: 0.74, w: 0.22, h: 0.36 }];
  let body = "";
  parts.forEach((p, k) => {
    const pw = p.w * w, ph = p.h * h;
    const sh = blobShape({ profile: k === 1 ? "potato" : "pebble", x0: p.cx * w - pw / 2, y0: p.cy * h - ph / 2, w: pw - 2, h: ph - 2, seed: seed + k * 13, wobble: 0.04, turn: (r() - 0.5) * 0.4 });
    const c = colors[k % colors.length];
    // a flat contact shadow under each pebble, offset down
    body += `<path d="${sh.d}" fill="${ink}" opacity=".14" transform="translate(0 ${f(Math.max(3, ph * 0.06))})"/>`;
    body += `<path d="${sh.d}" fill="${c}"/>` + grain(sh.poly, c, { seed: seed + k, density: 24, ink, margin: 2 });
  });
  return wrap({ w, h, name, cls, x, y, rot, body });
}

/** Confetti dots: small grained blobs and a couple of drawn rings, scattered along a loose arc. */
export function dots({ w = 220, h = 120, colors = ["#C8643F", "#E3B55B", "#7D9468"], ink = "#2C2320", seed = 1, count = 7, x, y, rot = 0, cls = "", name = "dots" } = {}) {
  const r = rng(seed);
  let body = "";
  for (let k = 0; k < count; k++) {
    const t = (k + 0.5) / count;
    const sz = Math.min(h * 0.42, 12 + r() * 22);
    const cx = t * (w - sz) + sz / 2, cy = h / 2 + Math.sin(t * 3.4 + r()) * (h / 2 - sz / 2 - 2) * 0.8;
    if (k % 3 === 2) {
      const sh = blobShape({ profile: "pebble", x0: cx - sz / 2, y0: cy - sz / 2, w: sz, h: sz * 0.9, seed: seed + k, wobble: 0.08 });
      body += `<path d="${brush([...sh.poly, sh.poly[0], sh.poly[1]], { w: 2.6, seed: seed + k, taper: 0.08 })}" fill="${ink}"/>`;
    } else {
      const sh = blobShape({ profile: "pebble", x0: cx - sz / 2, y0: cy - sz / 2, w: sz, h: sz * (0.82 + r() * 0.2), seed: seed + k, wobble: 0.08 });
      const c = colors[k % colors.length];
      body += `<path d="${sh.d}" fill="${c}"/>` + grain(sh.poly, c, { seed: seed + k, density: 30, ink, margin: 1.5, fibres: false, scale: 0.8 });
    }
  }
  return wrap({ w, h, name, cls, x, y, rot, body });
}

/** A hand-drawn arrow: a curved brush stem and a two-stroke head. */
export function arrow({ w = 160, h = 90, color = "#2C2320", seed = 1, stroke = 5, flip = false, x, y, rot = 0, cls = "", name = "arrow" } = {}) {
  const r = rng(seed);
  const pts = [];
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const xx = stroke + t * (w - stroke * 3), yy = h * 0.7 - Math.sin(t * Math.PI * 0.9) * h * 0.42 + t * h * 0.08 + (r() - 0.5) * 0.6;
    pts.push([flip ? w - xx : xx, yy]);
  }
  const e = pts[pts.length - 1], p = pts[pts.length - 5];
  const a = Math.atan2(e[1] - p[1], e[0] - p[0]);
  const head = (da) => [e, [e[0] - Math.cos(a + da) * h * 0.28, e[1] - Math.sin(a + da) * h * 0.28]];
  const dense = (seg) => Array.from({ length: 8 }, (_, k) => [seg[0][0] + (seg[1][0] - seg[0][0]) * (k / 7), seg[0][1] + (seg[1][1] - seg[0][1]) * (k / 7)]);
  const body = `<path d="${brush(pts, { w: stroke, seed, taper: 0.2, endTaper: false })}" fill="${color}"/>` +
    `<path d="${brush(dense(head(0.5)), { w: stroke * 0.9, seed: seed + 1, taper: 0.5, startTaper: false })}" fill="${color}"/>` +
    `<path d="${brush(dense(head(-0.55)), { w: stroke * 0.9, seed: seed + 2, taper: 0.5, startTaper: false })}" fill="${color}"/>`;
  return wrap({ w, h, name, cls, x, y, rot, body });
}
