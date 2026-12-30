// Sticky-note wall ornaments, drawn in code: square sticky notes with an adhesive strip and a curled
// bottom edge, marker doodles (a loop circle, an underline, an arrow, a tick, a star) and dot stickers
// from a workshop vote, plus the wall grounds (whiteboard, cork, a painted wall, a felt board).
//
// Craft rules: flat tonal colour only (no gradients, no filters, no feTurbulence). Light comes from the
// top left. A note is four flat tones: the adhesive strip (pressed flat to the wall, a touch deeper), the
// face, and two narrowing bands where the bottom edge curls off the wall, with a lit rim on the very
// edge. Its shadow is three stacked low-alpha shapes that only start below the strip (the glued part
// casts none) and reach furthest under the lifted corners. Paper grain is vector specks and fibres in
// one path per tone. Marker lines are round-capped strokes at 92% ink, so a loop that crosses itself
// darkens where the ink doubles, with a thin dry-ink streak along each stroke. Everything is seeded; the
// same seed draws the same shape.
//
// Each ornament returns an element with data-ornament and data-ornament-name, positioned by its caller
// through `x`, `y`, `rot` and `cls`. noteArt() draws a note without data-ornament, for a note that holds
// text (the layout puts data-ornament on the note's wrapper so its text counts as the note's own).

import { readFileSync } from "node:fs";
import { join } from "node:path";

const f = (n) => (Math.round(n * 10) / 10).toString();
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
/** Relative luminance of #RRGGBB. */
export const lum = (h) => {
  const [r, g, b] = hex2(h).map((v) => v / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

function place({ x = 0, y = 0, rot = 0, style = "" }) {
  return `left:${px(x)};top:${px(y)};${rot ? `transform:rotate(${f(rot)}deg);` : ""}${style}`;
}
function wrap({ w, h, body, name, cls = "", overlap = false, ornament = true, ...pos }) {
  const orn = ornament ? ` data-ornament${overlap ? '="overlap"' : ""} data-ornament-name="${name}"` : "";
  return `<svg class="sn-orn ${cls}"${orn} aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="0 0 ${f(w)} ${f(h)}" overflow="visible" style="${place(pos)}">${body}</svg>`;
}

// ---------------------------------------------------------------- curves

/** Catmull-Rom through open points, as an SVG path. */
function smooth(pts, k = 1) {
  if (pts.length < 3) return `M${pts.map((p) => `${f(p[0])} ${f(p[1])}`).join("L")}`;
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1 = [p1[0] + ((p2[0] - p0[0]) * k) / 6, p1[1] + ((p2[1] - p0[1]) * k) / 6];
    const c2 = [p2[0] - ((p3[0] - p1[0]) * k) / 6, p2[1] - ((p3[1] - p1[1]) * k) / 6];
    d += `C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

/** Points shifted sideways along their normals by off (positive = to the left of travel). */
function offset(pts, off) {
  return pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return [p[0] + (dy / L) * off, p[1] - (dx / L) * off];
  });
}

/**
 * One marker stroke through pts: a round-capped line at 92% ink (crossings darken), and a thin dry
 * streak of lighter ink running along part of it.
 */
function marker(pts, { width, color, r, streak = true, k = 1 }) {
  let s = `<path d="${smooth(pts, k)}" fill="none" stroke="${color}" stroke-width="${f(width)}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.92"/>`;
  if (streak && pts.length >= 4) {
    const n = pts.length, a = Math.floor(n * (0.08 + r() * 0.2)), b = Math.max(a + 3, Math.ceil(n * (0.62 + r() * 0.3)));
    const part = offset(pts.slice(a, Math.min(n, b)), width * (0.12 + r() * 0.1) * (r() > 0.5 ? 1 : -1));
    if (part.length >= 2) s += `<path d="${smooth(part, k)}" fill="none" stroke="${mix(color, "#FFFFFF", 0.42)}" stroke-width="${f(Math.max(1, width * 0.16))}" stroke-linecap="round" stroke-opacity="0.38"/>`;
  }
  return s;
}

// ---------------------------------------------------------------- paper grain

/**
 * Specks and short fibres scattered over a w×h rectangle (inset by m), as two paths: a darker tone and
 * a lighter one. density is specks per 10,000 px².
 */
export function grain(w, h, base, { seed = 1, density = 7, m = 2, dark = 0.22, light = 0.4, alphaDark = 0.32, alphaLight = 0.5 } = {}) {
  const r = rng(seed);
  const n = Math.round((w * h) / 10000 * density);
  let dd = "", ld = "";
  for (let i = 0; i < n; i++) {
    const x = m + r() * (w - 2 * m), y = m + r() * (h - 2 * m);
    const kind = r();
    let seg;
    if (kind < 0.18) { // a fibre
      const a = r() * Math.PI, L = 3 + r() * 6;
      seg = `M${f(x)} ${f(y)}l${f(Math.cos(a) * L)} ${f(Math.sin(a) * L)}`;
      if (r() < 0.5) dd += seg; else ld += seg;
      continue;
    }
    const s = 0.5 + r() * 1.1;
    seg = `M${f(x)} ${f(y)}h${f(s)}v${f(s * (0.7 + r() * 0.6))}h${f(-s)}z`;
    if (kind < 0.62) dd += seg; else ld += seg;
  }
  const fibre = (c, a) => `stroke="${c}" stroke-opacity="${a}" stroke-width="0.6" stroke-linecap="round"`;
  return (dd ? `<path d="${dd}" fill="${mix(base, "#2A2016", dark)}" fill-opacity="${alphaDark}" ${fibre(mix(base, "#2A2016", dark), alphaDark * 0.7)}/>` : "") +
    (ld ? `<path d="${ld}" fill="${mix(base, "#FFFFFF", light)}" fill-opacity="${alphaLight}" ${fibre(mix(base, "#FFFFFF", light), alphaLight * 0.7)}/>` : "");
}

// ---------------------------------------------------------------- sticky note

/**
 * The geometry of a note's curled bottom: lift at each corner (how far the edge has risen as it curls
 * toward you) and how deep the curl bands run. curl: "both" | "left" | "right" | "flat".
 */
export function curlOf(w, h, curl = "both", seed = 1) {
  const r = rng(seed);
  const base = Math.min(w, h);
  const big = base * (0.04 + r() * 0.014), small = base * (0.01 + r() * 0.006);
  const lift = { both: [big * 0.85, big], left: [big, small], right: [small, big], flat: [small * 0.6, small * 0.6] }[curl] ?? [big, big];
  const depth = base * (0.15 + r() * 0.04); // how far up the face the curl reaches at a lifted corner
  return { liftL: lift[0], liftR: lift[1], depth, strip: Math.round(Math.min(h * 0.15, 84)) }; // a jumbo sheet keeps a strip of usual depth
}

/** Bottom edge from right to left: [x, y] samples (bowed: the middle stays down, the corners rise). */
function bottomEdge(w, h, c, n = 16) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, x = w * (1 - t);
    // corner lift falls off quadratically toward the middle
    const lr = c.liftR * (1 - t) ** 2.2, ll = c.liftL * t ** 2.2;
    return [x, h - lr - ll];
  });
}

/** An inner curve parallel to the bottom edge, depth d at a lifted corner and frac·d in the middle. */
function curlLine(w, h, c, d, frac = 0.35, n = 16) {
  const maxLift = Math.max(c.liftL, c.liftR, 0.01);
  return bottomEdge(w, h, c, n).map(([x, y], i) => {
    const t = i / n;
    const weight = Math.max((c.liftR / maxLift) * (1 - t) ** 1.6, (c.liftL / maxLift) * t ** 1.6);
    return [x, y - d * (frac + (1 - frac) * weight)];
  });
}
const pl = (pts) => pts.map((p) => `${f(p[0])} ${f(p[1])}`).join("L");

/**
 * The drawing of a sticky note, w×h, in color. Returns the inner SVG markup (shadow, face, strip, curl,
 * grain); the shadow spills past the box (the caller's svg is overflow:visible).
 * shadow: the shadow colour (dark grounds want it deeper).
 */
export function noteBody({ w, h, color, seed = 1, curl = "both", shadow = "#2A2016", shadowAlpha = 1, grainDensity = 12 }) {
  const c = curlOf(w, h, curl, seed);
  const edge = bottomEdge(w, h, c);
  const face = `M0 0L${f(w)} 0L${pl(edge)}Z`;

  // shadow: stacked low-alpha shapes that start at the strip (the glued part casts none) and fall
  // further from the note toward the bottom, furthest under the lifted corners
  let sh = "";
  const layers = [[1.5, 0.05], [3.5, 0.045], [6, 0.04], [9, 0.035], [13, 0.03]];
  const top = c.strip + 4, span = h - top;
  for (const [g, a] of layers) {
    const side = (y, dir) => { const t = Math.max(0, (y - top) / span); return dir * g * t ** 1.3 * (dir > 0 ? 0.9 : 0.35); };
    const right = Array.from({ length: 7 }, (_, i) => { const y = top + (span * i) / 6 - (i === 6 ? c.liftR : 0); return [w + side(y, 1) + 1, y + g * 0.25 * (i / 6)]; });
    const left = Array.from({ length: 7 }, (_, i) => { const y = top + (span * (6 - i)) / 6 - (i === 0 ? c.liftL : 0); return [side(y, -1) + 1, y + g * 0.25 * ((6 - i) / 6)]; });
    const bottom = bottomEdge(w, h, c).map(([x, y], i, arr) => {
      const t = i / (arr.length - 1);
      const lift = c.liftR * (1 - t) ** 1.4 + c.liftL * t ** 1.4;
      return [x + 1 + g * 0.3 * (0.5 - t), y + 1 + g * 0.55 + lift * (1.2 + g * 0.12)];
    });
    sh += `<path d="M${pl([...right, ...bottom, ...left])}Z" fill="${shadow}" fill-opacity="${f(a * shadowAlpha * 1000) / 1000}"/>`;
  }
  // a crisp contact line right under the curled edge
  sh += `<path d="M${pl(edge.map(([x, y]) => [x + 0.6, y + 1.6]))}" fill="none" stroke="${shadow}" stroke-opacity="${f(0.1 * shadowAlpha * 100) / 100}" stroke-width="2"/>`;

  const stripTone = mix(color, "#3B2A10", 0.05);
  const band1 = curlLine(w, h, c, c.depth, 0.3), band2 = curlLine(w, h, c, c.depth * 0.4, 0.22);
  const curlA = `<path d="M${pl(band1)}L${pl(edge.slice().reverse())}Z" fill="${mix(color, "#FFFFFF", 0.13)}"/>`;
  const curlB = `<path d="M${pl(band2)}L${pl(edge.slice().reverse())}Z" fill="${mix(color, "#3B2A10", 0.09)}"/>`;
  const rim = `<path d="M${pl(edge.map(([x, y]) => [x, y - 1.1]))}" fill="none" stroke="${mix(color, "#FFFFFF", 0.38)}" stroke-width="1.4" stroke-opacity="0.75"/>`;
  // the strip: pressed flat, a touch deeper, with a pale bend line where the paper leaves the wall
  const strip = `<rect x="0" y="0" width="${f(w)}" height="${f(c.strip)}" fill="${stripTone}"/>` +
    `<path d="M0 ${f(c.strip + 0.8)}H${f(w)}" stroke="${mix(color, "#FFFFFF", 0.3)}" stroke-width="1.4" stroke-opacity="0.7"/>` +
    `<rect x="0" y="${f(c.strip + 1.5)}" width="${f(w)}" height="${f(Math.max(3, h * 0.012))}" fill="${mix(color, "#3B2A10", 0.035)}"/>`;
  // the top edge catches the light; the right edge sits a hair in shade
  const edges = `<path d="M0.5 0.6H${f(w - 0.5)}" stroke="${mix(color, "#FFFFFF", 0.45)}" stroke-width="1.2" stroke-opacity="0.8"/>` +
    `<path d="M${f(w - 0.6)} 0V${f(h - c.liftR - 1)}" stroke="${mix(color, "#3B2A10", 0.12)}" stroke-width="1.2" stroke-opacity="0.6"/>`;

  return `${sh}<path d="${face}" fill="${color}"/>${strip}${curlA}${curlB}${grain(w, h - c.liftR * 0.5, color, { seed: seed * 7 + 3, density: grainDensity, m: 3, alphaDark: 0.45, alphaLight: 0.6 })}${rim}${edges}`;
}

/** The note as a standalone svg (no data-ornament): the layout wraps it with the note's text. */
export function noteArt({ w, h, cls = "sn-paper", ...o }) {
  return `<svg class="${cls}" aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="0 0 ${f(w)} ${f(h)}" overflow="visible">${noteBody({ w, h, ...o })}</svg>`;
}

/** A blank sticky note ornament. */
export function stickyNote({ w = 220, h = 220, color = "#EEDA8E", seed = 1, curl = "both", shadow, shadowAlpha, name = "sticky note", ...pos } = {}) {
  return wrap({ w, h, name, body: noteBody({ w, h, color, seed, curl, shadow, shadowAlpha }), ...pos });
}

// ---------------------------------------------------------------- marker doodles

/** A loose loop drawn around something: overshoots its start, so the ink doubles where the ends cross. */
export function circle({ w = 260, h = 120, color = "#B3412E", width = 6, seed = 1, name = "marker circle", ...pos } = {}) {
  const r = rng(seed);
  const cx = w / 2, cy = h / 2, rx = w / 2 - width, ry = h / 2 - width;
  const a0 = Math.PI * (0.92 + r() * 0.2), span = Math.PI * 2 + 0.5 + r() * 0.35;
  const tilt = (r() - 0.5) * 0.12, n = 40;
  const pts = Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, a = a0 + span * t;
    const k = 1 + 0.035 * Math.sin(a * 2 + seed) - 0.07 * t + (r() - 0.5) * 0.012;
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    return [cx + x * Math.cos(tilt) - y * Math.sin(tilt), cy + x * Math.sin(tilt) + y * Math.cos(tilt) + (t - 0.5) * ry * 0.08];
  });
  const cut = Math.floor(n * 0.88);
  const body = marker(pts.slice(0, cut + 1), { width, color, r }) + marker(pts.slice(cut - 2), { width: width * 0.94, color, r, streak: false });
  return wrap({ w, h, name, body, ...pos });
}

/** A quick underline swoosh, rising a little to the right; double adds a shorter second pass. */
export function underline({ w = 300, h = 30, color = "#B3412E", width = 6, seed = 1, double = false, name = "marker underline", ...pos } = {}) {
  const r = rng(seed);
  const line = (x0, x1, y0, rise) => Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return [x0 + (x1 - x0) * t, y0 - rise * t + Math.sin(t * Math.PI) * (1.5 + r() * 2) + (r() - 0.5) * 0.8];
  });
  let body = marker(line(width, w - width, h * (double ? 0.38 : 0.62), h * 0.22 + r() * 3), { width, color, r });
  if (double) body += marker(line(w * (0.1 + r() * 0.06), w * (0.78 + r() * 0.1), h * 0.86, h * 0.12), { width: width * 0.86, color, r });
  return wrap({ w, h, name, body, ...pos });
}

/** A curved arrow with an open two-stroke head. bend: how far the shaft bows (share of the length). */
export function arrow({ w = 220, h = 110, color = "#23262A", width = 5.5, seed = 1, bend = 0.28, flip = false, name = "marker arrow", ...pos } = {}) {
  const r = rng(seed);
  const m = width * 2.5;
  const s = [m, h - m], e = [w - m, m + h * 0.08];
  const mid = [(s[0] + e[0]) / 2 - (e[1] - s[1]) * bend * (flip ? -1 : 1), (s[1] + e[1]) / 2 + (e[0] - s[0]) * bend * (flip ? -1 : 1)];
  const q = (t) => [(1 - t) ** 2 * s[0] + 2 * (1 - t) * t * mid[0] + t * t * e[0], (1 - t) ** 2 * s[1] + 2 * (1 - t) * t * mid[1] + t * t * e[1]];
  const shaft = Array.from({ length: 13 }, (_, i) => { const p = q(i / 12); return [p[0] + (r() - 0.5) * 0.9, p[1] + (r() - 0.5) * 0.9]; });
  const tip = shaft[12], back = shaft[10];
  const ang = Math.atan2(tip[1] - back[1], tip[0] - back[0]);
  const L = Math.min(w, h) * 0.3 + r() * 6;
  const barb = (da) => { const a = ang + Math.PI + da; return [[tip[0] + Math.cos(a) * L, tip[1] + Math.sin(a) * L], [tip[0] + Math.cos(a) * L * 0.5 + (r() - 0.5), tip[1] + Math.sin(a) * L * 0.5], [tip[0], tip[1]]]; };
  const body = marker(shaft, { width, color, r }) + marker(barb(0.5 + r() * 0.08), { width, color, r, streak: false }) + marker(barb(-0.48 - r() * 0.08), { width, color, r, streak: false });
  return wrap({ w, h, name, body, ...pos });
}

/** A tick: a short stroke down, then a long one up and right, in one movement. */
export function tick({ size = 90, color = "#3B6A5A", width = 7, seed = 1, name = "marker tick", ...pos } = {}) {
  const r = rng(seed);
  const w = size, h = size, m = width * 1.6;
  const pts = [[m, h * 0.52], [w * 0.2, h * 0.64], [w * 0.36, h - m - r() * 2], [w * 0.46, h * 0.78], [w * 0.66, h * 0.4], [w - m, m + r() * 4]];
  return wrap({ w, h, name, body: marker(pts, { width, color, r, k: 0.6 }), ...pos });
}

/** A star in one stroke, the way people draw it: five lines, the last one overshooting the start. */
export function star({ size = 100, color = "#B3412E", width = 5.5, seed = 1, name = "marker star", ...pos } = {}) {
  const r = rng(seed);
  const c = size / 2, R = size / 2 - width * 1.4;
  const a0 = -Math.PI / 2 + (r() - 0.5) * 0.15;
  const pt = (k) => { const a = a0 + (k * 2 * Math.PI) / 5; const j = 1 + (r() - 0.5) * 0.08; return [c + Math.cos(a) * R * j, c + Math.sin(a) * R * j * 0.97]; };
  const order = [3, 0, 2, 4, 1, 3];
  const pts = [];
  for (let i = 0; i < order.length - 1; i++) {
    const p = pt(order[i]), q = pt(order[i + 1]);
    for (let t = 0; t < 1; t += 0.34) pts.push([p[0] + (q[0] - p[0]) * t + (r() - 0.5) * 0.8, p[1] + (q[1] - p[1]) * t + (r() - 0.5) * 0.8]);
  }
  const last = pts[pts.length - 1], end = pt(3);
  pts.push(end, [end[0] + (end[0] - last[0]) * 0.18, end[1] + (end[1] - last[1]) * 0.18]);
  return wrap({ w: size, h: size, name, body: marker(pts, { width, color, r, k: 0.35 }), ...pos });
}

// ---------------------------------------------------------------- dot stickers

/**
 * Round vote stickers: flat vinyl dots with a soft shadow, a dark rim on the lower right, a lit arc on
 * the upper left and a little grain. dots: [{ x, y, color }] in the box, d = diameter.
 */
export function dots({ w = 160, h = 70, d = 40, list = null, colors = ["#B3412E", "#2C5A86", "#3B6A5A"], seed = 1, name = "dot stickers", ...pos } = {}) {
  const r = rng(seed);
  const items = list ?? colors.map((color, i) => ({ x: d / 2 + 4 + i * (w - d - 8) / Math.max(1, colors.length - 1) + (r() - 0.5) * 6, y: h / 2 + (r() - 0.5) * (h - d - 8), color }));
  let body = "";
  const rad = d / 2;
  for (const it of items) {
    const { x, y, color } = it, rr = it.d ? it.d / 2 : rad;
    body += `<circle cx="${f(x + 1.6)}" cy="${f(y + 2.4)}" r="${f(rr + 1.2)}" fill="#2A2016" fill-opacity="0.08"/><circle cx="${f(x + 0.9)}" cy="${f(y + 1.4)}" r="${f(rr + 0.3)}" fill="#2A2016" fill-opacity="0.14"/>`;
    body += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="${color}"/>`;
    // the lower-right rim, a crescent: the dot less a copy nudged down-right
    const off = rr * 0.12;
    body += `<path d="M${f(x + rr * 0.97)} ${f(y - rr * 0.2)}A${f(rr)} ${f(rr)} 0 0 1 ${f(x - rr * 0.2)} ${f(y + rr * 0.97)}A${f(rr - off)} ${f(rr - off)} 0 0 0 ${f(x + rr * 0.97)} ${f(y - rr * 0.2)}Z" fill="${mix(color, "#1A120A", 0.2)}" fill-opacity="0.7"/>`;
    // the lit arc on the upper left
    const a1 = Math.PI * (1.08 + r() * 0.05), a2 = Math.PI * 1.42, ri = rr * 0.7;
    body += `<path d="M${f(x + Math.cos(a1) * ri)} ${f(y + Math.sin(a1) * ri)}A${f(ri)} ${f(ri)} 0 0 1 ${f(x + Math.cos(a2) * ri)} ${f(y + Math.sin(a2) * ri)}" fill="none" stroke="${mix(color, "#FFFFFF", 0.55)}" stroke-width="${f(rr * 0.13)}" stroke-linecap="round" stroke-opacity="0.75"/>`;
    body += `<g transform="translate(${f(x - rr * 0.7)} ${f(y - rr * 0.7)})">${grain(rr * 1.4, rr * 1.4, color, { seed: Math.floor(r() * 1e6), density: 30, m: rr * 0.2, alphaDark: 0.25, alphaLight: 0.35 })}</g>`;
  }
  return wrap({ w, h, name, body, ...pos });
}

// ---------------------------------------------------------------- wall grounds

/**
 * One square tile of wall texture as an SVG document, for a CSS background-image data URI.
 * kind: "board" (a whiteboard with faint ghosts of erased marker), "cork" (granules in three tones),
 * "wall" (a painted wall: soft mottling and specks) or "felt" (a felt board: short fibres).
 */
export function wallTile(kind, { size = kind === "cork" ? 520 : 640, seed = 5 } = {}) {
  const r = rng(seed);
  let body = "";
  const specks = (n, tone, a, smin, smax) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const x = r() * size, y = r() * size, s = smin + r() * (smax - smin), s2 = s * (0.6 + r() * 0.8);
      d += `M${f(x)} ${f(y)}l${f(s)} ${f(s2 * 0.2)}l${f(-s * 0.2)} ${f(s2)}l${f(-s * 0.9)} ${f(-s2 * 0.3)}z`;
    }
    return `<path d="${d}" fill="${tone}" fill-opacity="${a}"/>`;
  };
  const fibres = (n, tone, a, L) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const x = r() * size, y = r() * size, an = r() * Math.PI, l = L * (0.4 + r());
      d += `M${f(x)} ${f(y)}q${f(Math.cos(an) * l * 0.5 + (r() - 0.5) * 3)} ${f(Math.sin(an) * l * 0.5 + (r() - 0.5) * 3)} ${f(Math.cos(an) * l)} ${f(Math.sin(an) * l)}`;
    }
    return `<path d="${d}" fill="none" stroke="${tone}" stroke-opacity="${a}" stroke-width="0.8" stroke-linecap="round"/>`;
  };
  // rounded, irregular granules: 5-7 jittered points joined by quadratic curves through their midpoints;
  // sizes skewed small, with a few large ones
  const granules = (n, tone, a, smin, smax, skew = 2.2) => {
    let d = "";
    for (let i = 0; i < n; i++) {
      const x = r() * size, y = r() * size, s = smin + (smax - smin) * r() ** skew;
      const k = 5 + Math.floor(r() * 3), a0 = r() * Math.PI * 2, sq = 0.55 + r() * 0.45;
      const pts = Array.from({ length: k }, (_, j) => {
        const an = a0 + (j / k) * Math.PI * 2, rr = s * (0.6 + r() * 0.5);
        return [x + Math.cos(an) * rr, y + Math.sin(an) * rr * sq];
      });
      const mid = (j) => { const p = pts[j % k], q = pts[(j + 1) % k]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; };
      d += `M${f(mid(0)[0])} ${f(mid(0)[1])}`;
      for (let j = 1; j <= k; j++) { const p = pts[j % k], m = mid(j); d += `Q${f(p[0])} ${f(p[1])} ${f(m[0])} ${f(m[1])}`; }
      d += "Z";
    }
    return `<path d="${d}" fill="${tone}" fill-opacity="${a}"/>`;
  };
  if (kind === "cork") {
    body += granules(1000, "#3A2210", 0.16, 0.7, 3.6);
    body += granules(600, "#FFF4E0", 0.2, 0.7, 3.2);
    body += granules(210, "#24140A", 0.25, 0.5, 2);
    body += granules(50, "#24140A", 0.12, 3, 7, 1.5);
  } else if (kind === "felt") {
    body += fibres(1400, "#FFFFFF", 0.09, 7);
    body += fibres(900, "#000000", 0.18, 6);
    body += specks(500, "#FFFFFF", 0.06, 0.6, 1.6);
  } else if (kind === "board") {
    // ghosts of erased marker: wide faint strokes, a word-shaped scribble or two
    let d = "";
    for (let i = 0; i < 5; i++) {
      const x = r() * size, y = r() * size, L = 80 + r() * 160;
      const pts = Array.from({ length: 7 }, (_, j) => [x + (j / 6) * L, y + Math.sin(j * 1.7 + r()) * 7]);
      d += smooth(pts);
    }
    body += `<path d="${d}" fill="none" stroke="#3A3F45" stroke-opacity="0.02" stroke-width="10" stroke-linecap="round"/>`;
    body += specks(300, "#3A3F45", 0.06, 0.5, 1.4);
    body += specks(200, "#FFFFFF", 0.4, 0.5, 1.6);
  } else {
    // a painted wall: faint roller streaks, then fine specks of grit and paint
    let d = "";
    for (let i = 0; i < 14; i++) {
      const x = r() * size, y = r() * size, L = 120 + r() * 260;
      d += `M${f(x)} ${f(y)}q${f(L / 2)} ${f((r() - 0.5) * 10)} ${f(L)} ${f((r() - 0.5) * 6)}`;
    }
    body += `<path d="${d}" fill="none" stroke="#FFFFFF" stroke-opacity="0.07" stroke-width="22" stroke-linecap="round"/>`;
    body += specks(1100, "#3A2A18", 0.1, 0.5, 1.5);
    body += specks(700, "#FFFFFF", 0.4, 0.5, 1.5);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${body}</svg>`;
}

export const WALLS = ["board", "cork", "wall", "felt"];
const tileCache = new Map();
/**
 * The CSS background for a wall: the ground colour under a repeating texture tile. The tiles are the
 * wallTile() drawings pre-rendered to transparent PNGs (scripts/tools/gen-walls.mjs): a vector tile
 * prints into the PDF once per repeat on every page, a PNG is embedded once.
 */
export function wallCss(kind, ground) {
  if (!tileCache.has(kind)) tileCache.set(kind, readFileSync(join(import.meta.dirname, "../assets/walls", `${WALLS.includes(kind) ? kind : "wall"}.png`)).toString("base64"));
  return `${ground} url('data:image/png;base64,${tileCache.get(kind)}')`;
}
