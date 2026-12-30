// Die-cut stickers for sticker-frame-deck, drawn in code as flat SVG. Every sticker is built from one
// printed shape (a polygon): around it the white kiss-cut edge (the shape grown outward with round
// joins), under it a soft lift shadow (the edge shape stacked three times, offset and faintly
// alpha'd: a shape, never a CSS filter), on it a printed hairline, a fine print grain and a sheen
// band clipped to the shape by plain geometry (no ids, no clipPath, no gradient). A peeled corner
// cuts the sticker along a fold line and lays the lifted part back over the face as a flap showing
// the pale backing. Everything is computed in page space, so shadows fall down and right and the
// sheen sits top left whatever the sticker's rotation.

const f = (n) => (Math.round(n * 10) / 10).toString();
const TAU = Math.PI * 2;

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

/** Text on a sticker is escaped here, once, for every caller: plain text in, "\n" breaks lines. */
const esc = (t) => String(t).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
const hex2rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgb2hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export function mix(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); }
const lum = (h) => { const [r, g, b] = hex2rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrastOf = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

// ---------------------------------------------------------------- polygon geometry

export function area(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; }
  return a / 2;
}

/**
 * Grow (d > 0) or shrink (d < 0) a simple polygon by d: corners on the open side of the offset get
 * round arcs, the others a miter. Densely sampled curves stay smooth.
 */
export function offset(p, d) {
  const s = Math.sign(area(p)) || 1;
  const n = p.length, out = [];
  const normal = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return s > 0 ? [dy / l, -dx / l] : [-dy / l, dx / l]; };
  for (let i = 0; i < n; i++) {
    const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n];
    const n1 = normal(a, b), n2 = normal(b, c);
    const e1 = [b[0] - a[0], b[1] - a[1]], e2 = [c[0] - b[0], c[1] - b[1]];
    const convex = (e1[0] * e2[1] - e1[1] * e2[0]) * s > 0;
    let a1 = Math.atan2(n1[1], n1[0]), a2 = Math.atan2(n2[1], n2[0]);
    let delta = a2 - a1;
    while (delta > Math.PI) delta -= TAU;
    while (delta <= -Math.PI) delta += TAU;
    if (convex === d > 0 && Math.abs(delta) > 0.05) {
      const steps = Math.max(2, Math.ceil(Math.abs(delta) / (Math.PI / 14)));
      for (let k = 0; k <= steps; k++) { const t = a1 + (delta * k) / steps; out.push([b[0] + Math.cos(t) * d, b[1] + Math.sin(t) * d]); }
    } else {
      const dot = Math.max(-0.6, n1[0] * n2[0] + n1[1] * n2[1]);
      out.push([b[0] + ((n1[0] + n2[0]) / (1 + dot)) * d, b[1] + ((n1[1] + n2[1]) / (1 + dot)) * d]);
    }
  }
  return unloop(out);
}

function cross(p, q, r, s) {
  const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
  if (Math.abs(d) < 1e-9) return null;
  const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
  const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
  return t > 0 && t < 1 && u > 0 && u < 1 ? [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] : null;
}

/**
 * Cuts the small reversed loops an offset makes where it is wider than a concave curve: when an edge
 * crosses a later edge within a short window, the points between go and the crossing joins them.
 */
function unloop(p, win = 80) {
  // start on the rightmost point, which lies on the hull and so never inside a loop
  let k = 0;
  for (let i = 1; i < p.length; i++) if (p[i][0] > p[k][0]) k = i;
  p = [...p.slice(k), ...p.slice(0, k)];
  const n = p.length, out = [];
  for (let i = 0; i < n; i++) {
    out.push(p[i]);
    const a = p[i], b = p[(i + 1) % n];
    for (let j = Math.min(n - 2, i + win); j >= i + 2; j--) {
      const x = cross(a, b, p[j], p[(j + 1) % n]);
      if (x) { out.push(x); i = j; break; }
    }
  }
  return out;
}

/** Round every corner of a polygon by about r (shrink, then grow). */
export const roundPoly = (p, r) => (r > 0 ? offset(offset(p, -r), r) : p);

/** Keep the part of a polygon where a*x + b*y + c >= 0 (Sutherland-Hodgman against one half-plane). */
export function clipHalf(p, a, b, c) {
  const out = [];
  const val = (q) => a * q[0] + b * q[1] + c;
  for (let i = 0; i < p.length; i++) {
    const P = p[i], Q = p[(i + 1) % p.length], vp = val(P), vq = val(Q);
    if (vp >= 0) out.push(P);
    if ((vp >= 0) !== (vq >= 0)) { const t = vp / (vp - vq); out.push([P[0] + (Q[0] - P[0]) * t, P[1] + (Q[1] - P[1]) * t]); }
  }
  return out;
}

/** Do two polygons touch? (a vertex of one inside the other, or two edges crossing) */
export function overlaps(a, b) {
  if (a.some(([x, y]) => inside(b, x, y)) || b.some(([x, y]) => inside(a, x, y))) return true;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) if (cross(a[i], a[(i + 1) % a.length], b[j], b[(j + 1) % b.length])) return true;
  return false;
}

export function inside(p, x, y) {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

const rotate = (p, deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return p.map(([x, y]) => [x * c - y * s, x * s + y * c]); };
const move = (p, dx, dy) => p.map(([x, y]) => [x + dx, y + dy]);
const pathOf = (p) => (p.length < 3 ? "" : "M" + p.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z");
const bbox = (ps) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of ps) for (const [x, y] of p) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return { x0, y0, x1, y1 }; };

// ---------------------------------------------------------------- shapes (centred on 0,0)

const arc = (cx, cy, r, a0, a1, steps) => Array.from({ length: steps + 1 }, (_, k) => { const t = a0 + ((a1 - a0) * k) / steps; return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; });

export function circle(d) { return arc(0, 0, d / 2, 0, TAU * (1 - 1 / 96), 95); }

/** A star burst: n points, the valleys depth of the radius in, tips softly rounded. */
export function burst(d, n = 16, depth = 0.17) {
  const R = d / 2, p = [];
  for (let k = 0; k < n * 2; k++) { const t = -Math.PI / 2 + (k * Math.PI) / n; const r = k % 2 ? R * (1 - depth) : R; p.push([Math.cos(t) * r, Math.sin(t) * r]); }
  return roundPoly(p, d * 0.018);
}

/** A round badge with a soft wavy (bottle-cap) edge. */
export function wavy(d, n = 14, amp = 0.035) {
  const R = d / 2;
  return Array.from({ length: 240 }, (_, k) => { const t = (k / 240) * TAU; const r = R * (1 - amp + amp * Math.cos(n * t)); return [Math.cos(t) * r, Math.sin(t) * r]; });
}

/** A rounded rectangle, clockwise on screen. tail: { x, w, len, lean } adds a speech-bubble tail on the bottom edge. */
export function roundRect(w, h, r, tail) {
  r = Math.min(r, w / 2, h / 2);
  const x = w / 2, y = h / 2, q = Math.PI / 2, st = 10;
  const p = [
    ...arc(x - r, -y + r, r, -q, 0, st),
    ...arc(x - r, y - r, r, 0, q, st),
  ];
  if (tail) {
    const tx = tail.x ?? -w * 0.18, tw = tail.w ?? h * 0.36, len = tail.len ?? h * 0.42, lean = tail.lean ?? -tw * 0.9;
    p.push([tx + tw / 2, y], [tx + lean, y + len], [tx - tw / 2, y]);
  }
  p.push(...arc(-x + r, y - r, r, q, 2 * q, st), ...arc(-x + r, -y + r, r, 2 * q, 3 * q, st));
  return tail ? roundPoly(p, h * 0.03) : p;
}

/** A fat arrow pointing right. */
export function arrow(w, h) {
  const shaft = h * 0.46, head = w * 0.42, x0 = -w / 2, x1 = w / 2, xh = x1 - head;
  return roundPoly([[x0, -shaft / 2], [xh, -shaft / 2], [xh, -h / 2], [x1, 0], [xh, h / 2], [xh, shaft / 2], [x0, shaft / 2]], h * 0.07);
}

export function heart(d) {
  const p = [];
  for (let k = 0; k < 160; k++) {
    const t = (k / 160) * TAU;
    p.push([16 * Math.sin(t) ** 3, -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]);
  }
  const s = d / 34;
  return p.map(([x, y]) => [x * s, (y + 2.5) * s]);
}

export function bolt(d) {
  const s = d / 100;
  return roundPoly([[12, -50], [-30, 6], [-4, 6], [-14, 50], [32, -10], [6, -10], [20, -50]].map(([x, y]) => [x * s, y * s]), d * 0.035);
}

// icons drawn on a printed face (not die-cut), as SVG markup in local units around 0,0
const ICONS = {
  check: (s, c) => `<path d="M${f(-0.36 * s)} ${f(0.02 * s)}L${f(-0.1 * s)} ${f(0.27 * s)}L${f(0.38 * s)} ${f(-0.26 * s)}" fill="none" stroke="${c}" stroke-width="${f(0.15 * s)}" stroke-linecap="round" stroke-linejoin="round"/>`,
  smile: (s, c) => `<ellipse cx="${f(-0.17 * s)}" cy="${f(-0.12 * s)}" rx="${f(0.055 * s)}" ry="${f(0.09 * s)}" fill="${c}"/><ellipse cx="${f(0.17 * s)}" cy="${f(-0.12 * s)}" rx="${f(0.055 * s)}" ry="${f(0.09 * s)}" fill="${c}"/>` +
    `<path d="M${f(-0.3 * s)} ${f(0.1 * s)}Q0 ${f(0.42 * s)} ${f(0.3 * s)} ${f(0.1 * s)}" fill="none" stroke="${c}" stroke-width="${f(0.085 * s)}" stroke-linecap="round"/>`,
  sparkle: (s, c) => { const a = 0.42 * s, b = 0.07 * s; return `<path d="M0 ${f(-a)}Q${f(b)} ${f(-b)} ${f(a)} 0Q${f(b)} ${f(b)} 0 ${f(a)}Q${f(-b)} ${f(b)} ${f(-a)} 0Q${f(-b)} ${f(-b)} 0 ${f(-a)}Z" fill="${c}"/>`; },
  heart: (s, c) => `<path d="${pathOf(heart(s * 0.7))}" fill="${c}"/>`,
  dots: (s, c) => [-0.27, 0, 0.27].map((x) => `<circle cx="${f(x * s)}" cy="0" r="${f(0.085 * s)}" fill="${c}"/>`).join(""),
  quote: (s, c) => [-0.17, 0.17].map((x) => { const cx = x * s; return `<circle cx="${f(cx)}" cy="${f(-0.05 * s)}" r="${f(0.12 * s)}" fill="${c}"/><path d="M${f(cx + 0.118 * s)} ${f(-0.04 * s)}Q${f(cx + 0.12 * s)} ${f(0.2 * s)} ${f(cx - 0.11 * s)} ${f(0.29 * s)}Q${f(cx + 0.03 * s)} ${f(0.18 * s)} ${f(cx - 0.02 * s)} ${f(0.06 * s)}Z" fill="${c}"/>`; }).join(""),
  arrowUp: (s, c) => `<path d="M0 ${f(-0.36 * s)}L${f(0.3 * s)} ${f(-0.02 * s)}H${f(0.11 * s)}V${f(0.34 * s)}H${f(-0.11 * s)}V${f(-0.02 * s)}H${f(-0.3 * s)}Z" fill="${c}" stroke="${c}" stroke-width="${f(0.04 * s)}" stroke-linejoin="round"/>`,
  star: (s, c) => { const p = []; for (let k = 0; k < 10; k++) { const t = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 0.17 * s : 0.42 * s; p.push([Math.cos(t) * r, Math.sin(t) * r + 0.02 * s]); } return `<path d="${pathOf(roundPoly(p, s * 0.02))}" fill="${c}"/>`; },
};
export const ICON_NAMES = Object.keys(ICONS);

// ---------------------------------------------------------------- the sticker

export const EDGE = "#FFFDF8";      // the kiss-cut white
export const MAX_PEEL = 0.14;      // the deepest fold, as a share of the sticker's size
const BACKING = "#E7E2D8";          // the back of a peeled flap
const BACKING_SHADE = "#D6D0C4";

/** The colour that reads best on a face: the ink, or the edge white. */
export function textOn(face, ink = "#1C1C1C") {
  const dark = mix(ink, "#000000", 0.5);
  return contrastOf(dark, face) >= contrastOf(EDGE, face) ? dark : EDGE;
}

/**
 * Builds a sticker as an absolutely positioned <svg data-ornament>. The printed face is `shape`
 * (a polygon around 0,0); (x, y) is where its centre lands in the parent. Options:
 *   color   the printed face colour       edge   width of the white kiss-cut margin
 *   rot     degrees                        peel   { angle, depth } a peeled corner toward angle (page space)
 *   text    a short word, plain text (escaped here), set in `font` at `size` px; "\n" breaks it in two
 *   icon    one of ICON_NAMES, drawn at `iconSize` in `iconColor`
 *   dark    the sticker sits on a dark page (deeper shadow)    grain  print specks (default on)
 */
/**
 * The geometry of a sticker in page space (around its centre): the printed face, the kiss-cut outline,
 * the peeled flap (or null), the fold, and the boxes of what the face carries (word, icon), which a
 * flap never covers. sticker() draws from it; tests read it.
 */
export function stickerGeometry(o) {
  const {
    shape, rot = 0, edge: edgeW, peel, text, size = 32, icon, iconSize, iconAt = [0, 0], textAt = [0, 0], textW,
  } = o;
  const b0 = bbox([shape]);
  const span = Math.max(b0.x1 - b0.x0, b0.y1 - b0.y0);
  const edge = edgeW ?? Math.max(5, Math.min(13, span * 0.055));
  let face = rotate(shape, rot);
  let outer = offset(face, edge);
  const lift = Math.max(4, Math.min(11, span * 0.035));

  // what the face carries (a word, an icon), as a polygon in page space: a peel never folds over it
  const lines = text ? String(text).split("\n") : [];
  const boxes = [];
  if (text) {
    const tw = (textW ?? Math.max(...lines.map((l) => l.length)) * size * 0.62) / 2 + 6, th = (lines.length * size) / 2 + 6;
    boxes.push(rotate([[textAt[0] - tw, textAt[1] - th], [textAt[0] + tw, textAt[1] - th], [textAt[0] + tw, textAt[1] + th], [textAt[0] - tw, textAt[1] + th]], rot));
  }
  if (icon) {
    const r = (iconSize ?? span * 0.55) / 2 + 6;
    boxes.push(rotate([[iconAt[0] - r, iconAt[1] - r], [iconAt[0] + r, iconAt[1] - r], [iconAt[0] + r, iconAt[1] + r], [iconAt[0] - r, iconAt[1] + r]], rot));
  }

  // the peel: a fold line across the corner toward `angle`, kept shallow; if the flap would cover the
  // word or icon it is made shallower, and dropped if it still would
  let flap = null, fold = null;
  if (peel) {
    const t = (peel.angle * Math.PI) / 180, ux = Math.cos(t), uy = Math.sin(t);
    const reach = Math.max(...outer.map(([px, py]) => px * ux + py * uy));
    const want = Math.min(peel.depth ?? 0.13, MAX_PEEL);
    for (const depth of [want, want * 0.72, want * 0.5]) {
      const h = reach - span * depth;
      const lifted = clipHalf(outer, ux, uy, -h);
      if (lifted.length < 3) break;
      // reflect the lifted part across the fold line, and lay it back over the face
      const fl = lifted.map(([px, py]) => { const dd = px * ux + py * uy - h; return [px - 2 * dd * ux, py - 2 * dd * uy]; });
      if (boxes.some((b) => overlaps(fl, b))) continue;
      face = clipHalf(face, -ux, -uy, h);
      outer = clipHalf(outer, -ux, -uy, h);
      flap = fl;
      fold = { ux, uy, h };
      break;
    }
  }

  return { face, outer, flap, fold, boxes, lines, span, edge, lift };
}

export function sticker(o) {
  const {
    color, x = 0, y = 0, rot = 0, text, font = "sans-serif", weight = 800, size = 32,
    textColor, icon, iconSize, iconColor, dark = false, name = "sticker", seed = 1, grain = true, cls = "", overlap = false,
    tracking = 0, iconAt = [0, 0], textAt = [0, 0],
  } = o;
  const { face, outer, flap, fold, lines, span, lift } = stickerGeometry(o);
  const sAlpha = dark ? 1.9 : 1;
  const sc = dark ? "0,0,0" : "40,30,18";
  const sh = (a) => `rgba(${sc},${(a * sAlpha).toFixed(3)})`;

  // the soft lift shadow: three stacked grown shapes, faint, offset down and right, plus a contact line
  const dx = lift * 0.45, dy = lift;
  const shadows = [
    [offset(outer, lift * 0.9), 0.035], [offset(outer, lift * 0.45), 0.05], [outer, 0.075],
  ].map(([p, a]) => `<path d="${pathOf(move(p, dx, dy))}" fill="${sh(a)}"/>`).join("") +
    `<path d="${pathOf(move(outer, 0.5, 1.4))}" fill="${sh(0.16)}"/>`;

  let art = shadows;
  art += `<path d="${pathOf(outer)}" fill="${EDGE}"/>`;
  art += `<path d="${pathOf(outer)}" fill="none" stroke="${sh(0.12)}" stroke-width="1"/>`;
  art += `<path class="st-face" d="${pathOf(face)}" fill="${color}"/>`;

  // print grain: fine specks of a deeper and a lighter tone of the face, inside the face only
  if (grain) {
    const r = rng(seed * 7919 + 13);
    const fb = bbox([face]);
    const n = Math.round(Math.min(220, ((fb.x1 - fb.x0) * (fb.y1 - fb.y0)) / 260));
    const deep = mix(color, "#000000", 0.35), light = mix(color, "#FFFFFF", 0.45);
    let d1 = "", d2 = "";
    for (let i = 0; i < n; i++) {
      const px = fb.x0 + r() * (fb.x1 - fb.x0), py = fb.y0 + r() * (fb.y1 - fb.y0);
      if (!inside(face, px, py)) continue;
      const rr = 0.5 + r() * 0.9;
      const dot = `M${f(px - rr)} ${f(py)}a${f(rr)} ${f(rr)} 0 1 0 ${f(2 * rr)} 0a${f(rr)} ${f(rr)} 0 1 0 ${f(-2 * rr)} 0`;
      if (r() < 0.6) d1 += dot; else d2 += dot;
    }
    art += `<path d="${d1}" fill="${deep}" opacity="0.16"/><path d="${d2}" fill="${light}" opacity="0.22"/>`;
  }

  // the sheen: two bands across the top-left of the face, clipped by geometry
  // (measured from the face's own top-left extreme, so a wide label keeps its sheen at its corner)
  const ux = Math.SQRT1_2, uy = Math.SQRT1_2;
  const m = Math.min(...face.map(([px, py]) => px * ux + py * uy));
  const band = (from, to) => clipHalf(clipHalf(face, ux, uy, -(m + from * span)), -ux, -uy, m + to * span);
  art += `<path d="${pathOf(band(0.05, 0.13))}" fill="#FFFFFF" opacity="0.16"/>`;
  art += `<path d="${pathOf(band(0.165, 0.19))}" fill="#FFFFFF" opacity="0.11"/>`;
  // the printed edge: a hairline where the ink meets the white
  art += `<path d="${pathOf(face)}" fill="none" stroke="${mix(color, "#000000", 0.4)}" stroke-opacity="0.22" stroke-width="1.2"/>`;

  // contents, rotated with the sticker
  let inner = "";
  if (icon && ICONS[icon]) inner += `<g transform="translate(${f(iconAt[0])} ${f(iconAt[1])})">${ICONS[icon](iconSize ?? span * 0.55, iconColor ?? textOn(color))}</g>`;
  if (text) {
    const lh = size * 1.0, y0 = textAt[1] - ((lines.length - 1) * lh) / 2;
    const fill = textColor ?? textOn(color);
    inner += `<text x="${f(textAt[0])}" y="${f(y0)}" text-anchor="middle" dominant-baseline="central" style="font-family:${font}" font-weight="${weight}" font-size="${f(size)}" letter-spacing="${tracking}" fill="${fill}">` +
      lines.map((l, i) => `<tspan x="${f(textAt[0])}" y="${f(y0 + i * lh)}">${esc(l)}</tspan>`).join("") + `</text>`;
  }
  if (inner) art += `<g transform="rotate(${f(rot)})">${inner}</g>`;

  if (flap) {
    const { ux: fx, uy: fy } = fold;
    // the flap's own shadow on the face, then the backing, then a shade along the fold and a lit crease
    art += `<path d="${pathOf(move(flap, fx * 2 + 1.5, fy * 2 + 2.5))}" fill="${sh(0.2)}"/>`;
    art += `<path d="${pathOf(flap)}" fill="${BACKING}"/>`;
    const near = clipHalf(flap, fx, fy, -(fold.h - span * 0.05));
    art += `<path d="${pathOf(near)}" fill="${BACKING_SHADE}" opacity="0.7"/>`;
    art += `<path d="${pathOf(flap)}" fill="none" stroke="${sh(0.14)}" stroke-width="1"/>`;
    const ends = flap.filter(([px, py]) => Math.abs(px * fx + py * fy - fold.h) < 0.6);
    if (ends.length >= 2) {
      const [p, q] = [ends[0], ends[ends.length - 1]];
      art += `<path d="M${f(p[0])} ${f(p[1])}L${f(q[0])} ${f(q[1])}" stroke="#FFFFFF" stroke-opacity="0.85" stroke-width="1.4"/>`;
    }
  }

  const all = [offset(outer, lift * 0.9).map(([a, c]) => [a + dx, c + dy]), outer, ...(flap ? [flap] : [])];
  const bb = bbox(all);
  const pad = 2, vx = bb.x0 - pad, vy = bb.y0 - pad, w = bb.x1 - bb.x0 + 2 * pad, h = bb.y1 - bb.y0 + 2 * pad;
  return `<svg class="sf-st ${cls}" data-ornament${overlap ? '="overlap"' : ""} data-ornament-name="${name}" data-plate="free" aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="${f(vx)} ${f(vy)} ${f(w)} ${f(h)}" style="position:absolute;left:${f(x + vx)}px;top:${f(y + vy)}px;overflow:visible">${art}</svg>`;
}

// ---------------------------------------------------------------- the named kinds

/**
 * The sticker kinds a layout asks for by name, each a preset over sticker(): kind picks the shape and
 * where the word or icon sits; d is the sticker's size in px. Extra options pass through.
 */
export function kind(name, d, o = {}) {
  switch (name) {
    case "burst": return sticker({ shape: burst(d), name: "star burst", ...o });
    case "badge": return sticker({ shape: wavy(d), name: "badge", ...o });
    case "dot": return sticker({ shape: circle(d), name: "dot", ...o });
    case "label": { const w = o.w ?? d, h = o.h ?? d * 0.42; return sticker({ shape: roundRect(w, h, h * 0.2), name: "label", ...o }); }
    case "bubble": {
      const w = o.w ?? d, h = o.h ?? d * 0.62;
      return sticker({ shape: roundRect(w, h, h * 0.44, { x: -w * 0.16, w: h * 0.34, len: h * 0.4, lean: -h * 0.3 }), name: "speech bubble", textAt: [0, 0], ...o });
    }
    case "arrow": { const w = o.w ?? d, h = o.h ?? d * 0.56; return sticker({ shape: arrow(w, h), name: "arrow", textAt: [-w * 0.1, 0], ...o }); }
    case "heart": return sticker({ shape: heart(d), name: "heart", ...o });
    case "bolt": return sticker({ shape: bolt(d), name: "bolt", ...o });
    default: throw new Error(`unknown sticker kind "${name}"`);
  }
}
export const KINDS = ["burst", "badge", "dot", "label", "bubble", "arrow", "heart", "bolt"];
