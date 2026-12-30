// Cut-and-tape zine ornaments, drawn in code: masking tape, washi tape, torn paper edges, kraft scraps,
// a photocopy halftone band and the ransom-note cut-out label. Everything is flat print colour: no
// gradients, no filters, no feTurbulence. Texture is seeded vector specks and fibres, so a build is
// byte-for-byte repeatable and the PDF stays vector and light. Shadows are flat offset shapes.
// Each drawing returns an <svg> with data-ornament (or, for the ransom label, an HTML span of real
// text), positioned by the caller through `style`.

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

// ---------------------------------------------------------------- colour helpers

function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb2hex(c) { return "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase(); }
export function mix(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); }
export function lum(h) {
  const c = hex2rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function ratio(a, b) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

const pts = (p) => p.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
const pathOf = (p) => `M${p.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z`;

function wrap({ w, h, vb, body, name, cls = "", style = "", overlap = false, stretch = false }) {
  return `<svg class="cz-orn ${cls}" data-ornament${overlap ? '="overlap"' : ""} data-ornament-name="${name}" aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="${vb}"${stretch ? ' preserveAspectRatio="none"' : ""} style="${style}">${body}</svg>`;
}
const place = (x, y, rot) => `left:${px(x)};top:${px(y)};transform:rotate(${f(rot)}deg)`;

// ---------------------------------------------------------------- edges

/**
 * A torn line from a to b: points along it pushed sideways (along `n`) by an irregular amount. Paper
 * tears in runs: a few small bites, then a deeper tooth, with the depth drifting slowly. Returns the
 * paper's edge and the core's edge (the lighter torn fibre that shows past the printed face).
 */
function tornLine(a, b, r, { step = [2.2, 5], bite = 2.2, tooth = 5, toothP = 0.18, core = [1.6, 4.6], drift = 2.5 } = {}) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = uy, ny = -ux; // n points to the left of a->b (outward for a clockwise polygon)
  const edge = [], coreEdge = [];
  let t = 0, d = 0, wander = 0;
  while (t < L) {
    wander += (r() - 0.5) * drift * 0.5;
    wander *= 0.85;
    const deep = r() < toothP;
    d = (deep ? tooth * (0.6 + r() * 0.6) : r() * bite) - bite * 0.5 + wander;
    const c = core[0] + r() * (core[1] - core[0]);
    const x = a[0] + ux * t, y = a[1] + uy * t;
    edge.push([x + nx * d, y + ny * d]);
    coreEdge.push([x + nx * (d + c), y + ny * (d + c)]);
    t += step[0] + r() * (step[1] - step[0]);
  }
  edge.push([b[0], b[1]]);
  coreEdge.push([b[0] + nx * core[0], b[1] + ny * core[0]]);
  return { edge, coreEdge, n: [nx, ny] };
}

/** A scissor cut from a to b: nearly straight, with a hair of wobble and the odd tiny step where the blade re-bit. */
function cutLine(a, b, r) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L, nx = uy, ny = -ux;
  const out = [];
  let off = 0;
  for (let t = 0; t < L; t += 40 + r() * 70) {
    if (r() < 0.25) off += (r() - 0.5) * 1.6;
    out.push([a[0] + ux * t + nx * off, a[1] + uy * t + ny * off]);
  }
  out.push([b[0], b[1]]);
  return out;
}

/** Fibre hairs standing off a torn edge: short thin curls from random edge points, outward. */
function hairs(edge, n, r, { count = 0.12, len = [2, 6] } = {}) {
  let d = "";
  for (let i = 1; i < edge.length - 1; i++) {
    if (r() > count) continue;
    const [x, y] = edge[i], l = len[0] + r() * (len[1] - len[0]);
    const sx = (r() - 0.5) * 0.9, ex = x + (n[0] + sx * n[1]) * l, ey = y + (n[1] - sx * n[0]) * l;
    d += `M${f(x)} ${f(y)}Q${f((x + ex) / 2 + (r() - 0.5) * 2)} ${f((y + ey) / 2 + (r() - 0.5) * 2)} ${f(ex)} ${f(ey)}`;
  }
  return d;
}

/** A dot as four cubic quarter-arcs (SVG arc commands become many small curves in Chrome's PDF). */
function disc(cx, cy, rx, ry) {
  const k = 0.5523, a = rx * k, b = ry * k;
  return `M${f(cx + rx)} ${f(cy)}C${f(cx + rx)} ${f(cy + b)} ${f(cx + a)} ${f(cy + ry)} ${f(cx)} ${f(cy + ry)}` +
    `C${f(cx - a)} ${f(cy + ry)} ${f(cx - rx)} ${f(cy + b)} ${f(cx - rx)} ${f(cy)}` +
    `C${f(cx - rx)} ${f(cy - b)} ${f(cx - a)} ${f(cy - ry)} ${f(cx)} ${f(cy - ry)}` +
    `C${f(cx + a)} ${f(cy - ry)} ${f(cx + rx)} ${f(cy - b)} ${f(cx + rx)} ${f(cy)}Z`;
}

/** Seeded specks inside a box as one path: tiny squares, rotated a little by being parallelograms. */
function specks(r, x0, y0, w, h, count, size = [0.6, 1.6]) {
  let d = "";
  for (let i = 0; i < count; i++) {
    const s = size[0] + r() * (size[1] - size[0]), x = x0 + r() * w, y = y0 + r() * h, k = (r() - 0.5) * s;
    d += `M${f(x)} ${f(y)}l${f(s)} ${f(k)}l${f(-k)} ${f(s)}l${f(-s)} ${f(-k)}z`;
  }
  return d;
}

/** Short bent fibres inside a box as one path. */
function fibres(r, x0, y0, w, h, count, len = [3, 12], angle = null) {
  let d = "";
  for (let i = 0; i < count; i++) {
    const x = x0 + r() * w, y = y0 + r() * h, l = len[0] + r() * (len[1] - len[0]);
    const a = angle == null ? r() * Math.PI : angle + (r() - 0.5) * 0.5;
    const dx = Math.cos(a) * l, dy = Math.sin(a) * l, bend = (r() - 0.5) * l * 0.5;
    d += `M${f(x)} ${f(y)}q${f(dx / 2 - (dy / l) * bend)} ${f(dy / 2 + (dx / l) * bend)} ${f(dx)} ${f(dy)}`;
  }
  return d;
}

/** Sutherland-Hodgman: clip a polygon to an axis-aligned rectangle. */
function clipRect(poly, x0, y0, x1, y1) {
  const edges = [
    (p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])],
    (p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])],
    (p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0],
    (p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1],
  ];
  let out = poly;
  for (let e = 0; e < 8; e += 2) {
    const inside = edges[e], cross = edges[e + 1], src = out;
    out = [];
    for (let i = 0; i < src.length; i++) {
      const cur = src[i], prev = src[(i + src.length - 1) % src.length];
      if (inside(cur)) { if (!inside(prev)) out.push(cross(prev, cur)); out.push(cur); }
      else if (inside(prev)) out.push(cross(prev, cur));
    }
    if (!out.length) break;
  }
  return out;
}

// ---------------------------------------------------------------- masking tape

/**
 * Masking tape: crêpe paper, warm cream, nearly opaque, laid flat. Both ends are torn across the
 * width the way masking tape tears, in a ragged slant with fibre hairs; the long edges have the crêpe's
 * slight wave; fine crinkles run across the strip (not along it), with a scatter of fibre specks.
 */
export function maskingTape({ width = 220, height = 54, color = "#E9DAAA", alpha = 0.86, rot = 0, x = 0, y = 0, seed = 1, name = "masking tape", cls = "", style = "", dark = false } = {}) {
  const r = rng(seed);
  const W = width, H = height, pad = 8;
  const slantL = (r() - 0.5) * 10, slantR = (r() - 0.5) * 10;
  const L = tornLine([pad + 4 + slantL, H + pad], [pad + 4 - slantL, pad], r, { bite: 2.6, tooth: 4.5, toothP: 0.2, step: [1.6, 3.6] });
  const R = tornLine([W + pad - 4 + slantR, pad], [W + pad - 4 - slantR, H + pad], r, { bite: 2.6, tooth: 4.5, toothP: 0.2, step: [1.6, 3.6] });
  const wave = (y0, x0, x1, dir) => {
    const out = [];
    for (let xx = x0; dir > 0 ? xx < x1 : xx > x1; xx += dir * (5 + r() * 6)) out.push([xx, y0 + (r() - 0.5) * 0.9]);
    return out;
  };
  const top = wave(pad, L.edge.at(-1)[0] + 2, R.edge[0][0] - 2, 1);
  const bot = wave(H + pad, R.edge.at(-1)[0] - 2, L.edge[0][0] + 2, -1);
  const poly = [...L.edge, ...top, ...R.edge, ...bot];
  // crêpe crinkles: short broken wavy strokes across the width, in light and dark runs
  let lite = "", shade = "";
  for (let xx = pad + 10; xx < W + pad - 10; xx += 2.6 + r() * 5) {
    let yy = pad + 1 + r() * 6;
    while (yy < H + pad - 3) {
      const len = 4 + r() * 14, k = (r() - 0.5) * 2, y1 = Math.min(H + pad - 1, yy + len);
      const seg = `M${f(xx + (r() - 0.5) * 1.5)} ${f(yy)}q${f(k)} ${f((y1 - yy) / 2)} ${f(k * 0.3)} ${f(y1 - yy)}`;
      if (r() < 0.5) lite += seg; else shade += seg;
      yy = y1 + 2 + r() * 10;
    }
  }
  const inkC = "70,52,24";
  const body =
    `<polygon points="${pts(poly)}" fill="rgba(${dark ? "0,0,0" : "40,28,12"},${dark ? 0.35 : 0.13})" transform="translate(1.6 2.4)"/>` +
    `<polygon points="${pts(poly)}" fill="${color}" fill-opacity="${alpha}"/>` +
    `<path d="${lite}" stroke="rgba(255,252,240,0.3)" stroke-width="0.8" fill="none"/>` +
    `<path d="${shade}" stroke="rgba(${inkC},0.07)" stroke-width="0.7" fill="none"/>` +
    `<path d="${specks(r, pad + 6, pad + 3, W - 12, H - 6, Math.round(W * H / 260))}" fill="rgba(${inkC},0.16)"/>` +
    `<path d="${fibres(r, pad + 8, pad + 4, W - 16, H - 8, Math.round(W / 30), [4, 10])}" stroke="rgba(${inkC},0.14)" stroke-width="0.6" fill="none"/>` +
    `<path d="${hairs(L.edge, L.n, r, { count: 0.3 }) + hairs(R.edge, R.n, r, { count: 0.3 })}" stroke="${color}" stroke-opacity="${alpha}" stroke-width="0.7" fill="none"/>` +
    // the crêpe's long edges catch a thin darker line where the tape's glue side curls
    `<path d="M${pts(top).replace(/ /g, "L")}" stroke="rgba(${inkC},0.12)" stroke-width="0.9" fill="none"/>`;
  const vw = W + pad * 2, vh = H + pad * 2;
  return wrap({ w: vw, h: vh, vb: `0 0 ${vw} ${vh}`, body, name, cls: `cz-tape cz-masking ${cls}`, style: style || place(x, y, rot) });
}

// ---------------------------------------------------------------- washi tape

/**
 * Washi tape: thin, see-through paper tape printed with a riso pattern (stripe, dots, grid or check).
 * One end is cut with pinking shears (a small zigzag), the other torn fine and feathery; long kozo
 * fibres show pale through the colour.
 */
export function washiTape({ width = 200, height = 38, color = "#F2E4E0", ink = "#C8402E", pattern = "stripe", alpha = 0.74, rot = 0, x = 0, y = 0, seed = 2, name = "washi tape", cls = "", style = "", dark = false } = {}) {
  const r = rng(seed);
  const W = width, H = height, pad = 8;
  // pinked end on the left: teeth of 6 units
  const left = [];
  const tooth = H / Math.max(3, Math.round(H / 6.5));
  for (let yy = H; yy >= 0; yy -= tooth) {
    left.push([pad + 5, pad + yy]);
    if (yy - tooth / 2 > 0) left.push([pad + 0.5, pad + yy - tooth / 2]);
  }
  const R = tornLine([W + pad - 5, pad], [W + pad - 5 + (r() - 0.5) * 6, H + pad], r, { bite: 1.6, tooth: 3, toothP: 0.14, step: [1.4, 2.8], core: [0.8, 2] });
  const poly = [...left, ...R.edge];
  const x0 = pad + 5.5, x1 = Math.min(...R.edge.map((p) => p[0])) - 0.5, y0 = pad, y1 = H + pad;
  let pat = "", pat2 = "";
  const sq = (pp) => (pp.length > 2 ? pathOf(pp) : "");
  if (pattern === "stripe") {
    const s = 16, w = 6;
    for (let k = -H; k < W + H; k += s) pat += sq(clipRect([[x0 + k, y1], [x0 + k + w, y1], [x0 + k + w + H, y0], [x0 + k + H, y0]], x0, y0, x1, y1));
  } else if (pattern === "dots") {
    const s = 11;
    for (let row = 0; row * s * 0.86 < H + s; row++) {
      for (let xx = x0 + (row % 2 ? s / 2 : 0) + 3; xx < x1 - 2; xx += s) {
        const yy = y0 + 4 + row * s * 0.86, rr = 2.4 + r() * 0.5;
        if (yy > y1 - 2) continue;
        pat += disc(xx, yy, rr, rr);
      }
    }
  } else if (pattern === "grid") {
    const s = 9;
    for (let xx = x0 + 3; xx < x1; xx += s) pat += `M${f(xx)} ${f(y0)}h1.1V${f(y1)}h-1.1z`;
    for (let yy = y0 + 3; yy < y1; yy += s) pat += `M${f(x0)} ${f(yy)}H${f(x1)}v1.1H${f(x0)}z`;
  } else {
    const s = 7;
    for (let xx = x0; xx < x1; xx += s * 2) pat += sq(clipRect([[xx, y0], [xx + s, y0], [xx + s, y1], [xx, y1]], x0, y0, x1, y1));
    let rows = "";
    for (let yy = y0; yy < y1; yy += s * 2) rows += `M${f(x0)} ${f(yy)}H${f(x1)}v${f(Math.min(s, y1 - yy))}H${f(x0)}z`;
    pat2 = rows; // gingham: the second pass overlaps the first, so it is its own path
  }
  const body =
    `<polygon points="${pts(poly)}" fill="rgba(${dark ? "0,0,0" : "40,28,12"},${dark ? 0.3 : 0.1})" transform="translate(1.4 2)"/>` +
    `<polygon points="${pts(poly)}" fill="${color}" fill-opacity="${alpha}"/>` +
    `<path d="${pat}" fill="${ink}" fill-opacity="${pattern === "check" ? 0.3 : 0.62}"/>` +
    (pat2 ? `<path d="${pat2}" fill="${ink}" fill-opacity="0.3"/>` : "") +
    `<path d="${fibres(r, pad + 6, pad + 2, W - 14, H - 4, Math.round(W / 16), [10, 34])}" stroke="rgba(255,253,246,0.5)" stroke-width="0.7" fill="none"/>` +
    `<path d="${hairs(R.edge, R.n, r, { count: 0.4, len: [1.5, 4.5] })}" stroke="${color}" stroke-opacity="${alpha}" stroke-width="0.6" fill="none"/>`;
  const vw = W + pad * 2, vh = H + pad * 2;
  return wrap({ w: vw, h: vh, vb: `0 0 ${vw} ${vh}`, body, name, cls: `cz-tape cz-washi ${cls}`, style: style || place(x, y, rot) });
}

// ---------------------------------------------------------------- torn paper

/**
 * A strip of paper torn along one long edge: the printed face, and past it the paler core of the sheet
 * where the fibres pulled, feathered with hairs. side: which edge is torn ("bottom" or "top"). Used as
 * a torn header band, or laid along a card's edge so the card reads as ripped from a page.
 */
export function tornStrip({ width = 1920, depth = 60, color = "#F8F5EE", core = null, side = "bottom", seed = 3, name = "torn edge", cls = "", style = "", dark = false, stretch = false } = {}) {
  const r = rng(seed);
  const W = width, D = depth, room = 14;
  const coreC = core ?? mix(color, "#FFFFFF", 0.55);
  // tear runs right-to-left along y = D so the left normal points down (outward)
  const T = tornLine([W + 2, D], [-2, D], r, { step: [3, 9], bite: 3.2, tooth: 7, toothP: 0.16, core: [2, 6.5], drift: 5 });
  const face = [[-2, -2], [W + 2, -2], ...T.edge];
  const coreP = [[-2, -2], [W + 2, -2], ...T.coreEdge];
  const sh = `rgba(${dark ? "0,0,0" : "40,28,12"},${dark ? 0.4 : 0.12})`;
  const body =
    `<g${side === "top" ? ` transform="translate(0 ${D + room}) scale(1 -1)"` : ""}>` +
    `<polygon points="${pts(coreP)}" fill="${sh}" transform="translate(0 3)"/>` +
    `<polygon points="${pts(coreP)}" fill="${coreC}"/>` +
    `<path d="${hairs(T.coreEdge, T.n, r, { count: 0.5, len: [1.5, 5] })}" stroke="${coreC}" stroke-width="0.8" fill="none"/>` +
    `<polygon points="${pts(face)}" fill="${color}"/>` +
    `<path d="${specks(r, 0, 0, W, D - 6, Math.round(W * D / 900))}" fill="rgba(${dark ? "255,248,232" : "60,44,20"},0.1)"/>` +
    `</g>`;
  return wrap({ w: W, h: D + room, vb: `0 0 ${W} ${D + room}`, body, name, cls: `cz-torn ${cls}`, style, stretch });
}

// ---------------------------------------------------------------- kraft scrap

/**
 * A kraft paper scrap: four corners set off-square, each side either scissor-cut or torn (the torn ones
 * show a paler core), flecked with dark fibres and pale specks, with a flat offset shadow.
 * torn: which sides are torn, in order top, right, bottom, left.
 */
export function kraftScrap({ width = 260, height = 180, color = "#BF9A68", torn = [false, true, false, true], rot = 0, x = 0, y = 0, seed = 4, name = "kraft scrap", cls = "", style = "", dark = false } = {}) {
  const r = rng(seed);
  const W = width, H = height, pad = 12, j = Math.min(W, H) * 0.05;
  const c = [[pad + r() * j, pad + r() * j], [W + pad - r() * j, pad + r() * j], [W + pad - r() * j, H + pad - r() * j], [pad + r() * j, H + pad - r() * j]];
  const face = [], coreP = [];
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4];
    // corners run clockwise on screen, so tornLine's left normal points out of the scrap
    if (torn[i]) {
      const t = tornLine(a, b, r, { step: [2.4, 6], bite: 2.6, tooth: 5.5, toothP: 0.2, core: [2, 5.5], drift: 4 });
      face.push(...t.edge); coreP.push(...t.coreEdge);
    } else {
      const e = cutLine(a, b, r);
      face.push(...e); coreP.push(...e);
    }
  }
  const coreC = mix(color, "#F4E7CC", 0.55);
  const fibreDark = mix(color, "#2A1A08", 0.55), fibreLite = mix(color, "#FFF6E2", 0.5);
  const body =
    `<polygon points="${pts(coreP)}" fill="rgba(${dark ? "0,0,0" : "40,28,12"},${dark ? 0.4 : 0.16})" transform="translate(3 4)"/>` +
    `<polygon points="${pts(coreP)}" fill="${coreC}"/>` +
    `<polygon points="${pts(face)}" fill="${color}"/>` +
    `<path d="${fibres(r, pad + 4, pad + 4, W - 8, H - 8, Math.round(W * H / 420), [3, 11])}" stroke="${fibreDark}" stroke-opacity="0.42" stroke-width="0.7" fill="none"/>` +
    `<path d="${fibres(r, pad + 4, pad + 4, W - 8, H - 8, Math.round(W * H / 900), [4, 14])}" stroke="${fibreLite}" stroke-opacity="0.6" stroke-width="0.8" fill="none"/>` +
    `<path d="${specks(r, pad + 4, pad + 4, W - 8, H - 8, Math.round(W * H / 240), [0.6, 1.8])}" fill="${fibreDark}" fill-opacity="0.38"/>` +
    `<path d="${specks(r, pad + 4, pad + 4, W - 8, H - 8, Math.round(W * H / 520), [0.8, 2.2])}" fill="${fibreLite}" fill-opacity="0.55"/>`;
  const vw = W + pad * 2, vh = H + pad * 2;
  return wrap({ w: vw, h: vh, vb: `0 0 ${vw} ${vh}`, body, name, cls: `cz-scrap ${cls}`, style: style || place(x, y, rot) });
}

/** The kraft fibres and specks alone (no outline), as SVG markup for a ground tile or a plate background. */
export function kraftTexture({ width = 480, height = 480, color = "#BF9A68", seed = 5, strength = 1, density = 1 } = {}) {
  const r = rng(seed);
  const n = (k) => Math.round((width * height * density) / k);
  const dk = mix(color, "#2A1A08", 0.55), lt = mix(color, "#FFF6E2", 0.5);
  const a = (v) => (v * strength).toFixed(3);
  return `<path d='${fibres(r, 0, 0, width, height, n(520), [3, 12])}' stroke='${dk}' stroke-opacity='${a(0.3)}' stroke-width='0.7' fill='none'/>` +
    `<path d='${fibres(r, 0, 0, width, height, n(900), [5, 16])}' stroke='${lt}' stroke-opacity='${a(0.45)}' stroke-width='0.9' fill='none'/>` +
    `<path d='${specks(r, 0, 0, width, height, n(300))}' fill='${dk}' fill-opacity='${a(0.3)}'/>` +
    `<path d='${specks(r, 0, 0, width, height, n(600), [0.8, 2])}' fill='${lt}' fill-opacity='${a(0.45)}'/>`;
}

/** Photocopy toner on newsprint: sparse dark specks, a few stray toner dots and faint grey fibres. */
export function newsprintTexture({ width = 480, height = 480, ink = "#1C1B19", seed = 6, dark = false, strength = 1, density = 1 } = {}) {
  const r = rng(seed);
  const n = (k) => Math.round((width * height * density) / k);
  const tone = dark ? "#FFF8E8" : ink;
  const a = (v) => (v * strength).toFixed(3);
  return `<path d='${specks(r, 0, 0, width, height, n(700), [0.5, 1.3])}' fill='${tone}' fill-opacity='${a(0.22)}'/>` +
    `<path d='${specks(r, 0, 0, width, height, n(16000), [1.6, 3])}' fill='${tone}' fill-opacity='${a(0.3)}'/>` +
    `<path d='${fibres(r, 0, 0, width, height, n(2600), [4, 10])}' stroke='${tone}' stroke-opacity='${a(0.08)}' stroke-width='0.6' fill='none'/>`;
}

/** A texture as a CSS background value (an SVG data URI tile). */
export function textureUrl(markup, width = 480, height = 480) {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>${markup}</svg>`;
  return `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}')`;
}

// ---------------------------------------------------------------- halftone band

/**
 * A photocopied halftone band: a 45° dot screen whose dots shrink to nothing along the band (a fade
 * printed the zine way), with toner grain: uneven dots, dropouts, stray specks and a couple of faint
 * copier streaks. offset: a second drum in another colour printed a few units off register, flat.
 * dir: "right" (big dots on the left), "left", "down" or "up".
 */
export function halftoneBand({ width = 600, height = 140, ink = "#1C1B19", offset = null, cell = 13, dir = "right", seed = 7, name = "halftone band", cls = "", style = "", overlap = false } = {}) {
  const r = rng(seed);
  const W = width, H = height;
  const reg = offset ? { dx: 3.5 + r() * 1.5, dy: 2 + r() * 1.5 } : null;
  const along = (xx, yy) => (dir === "right" ? xx / W : dir === "left" ? 1 - xx / W : dir === "down" ? yy / H : 1 - yy / H);
  let main = "", second = "";
  const step = cell / Math.SQRT2;
  for (let row = 0; row * step < H + cell; row++) {
    for (let col = 0; col * cell < W + cell; col++) {
      const xx = col * cell + (row % 2 ? cell / 2 : 0), yy = row * step;
      if (xx > W || yy > H) continue;
      const g = 1 - along(xx, yy);
      const rad = cell * 0.5 * Math.sqrt(Math.max(0, g)) * (0.86 + r() * 0.24);
      if (rad < 0.7 || (g < 0.75 && r() < 0.015)) continue;
      const dot = (cx, cy, rr) => disc(cx, cy, rr, rr * (0.92 + r() * 0.1));
      main += dot(xx, yy, Math.min(rad, cell * 0.56));
      if (reg && r() > 0.08) second += dot(xx + reg.dx, yy + reg.dy, Math.min(rad * 0.94, cell * 0.54));
    }
  }
  // stray toner and streaks, heavier where the screen is dense
  let stray = "";
  for (let i = 0; i < Math.round(W * H / 900); i++) {
    const xx = r() * W, yy = r() * H;
    if (r() > 1 - along(xx, yy) + 0.15) continue;
    const s = 0.6 + r() * 1.6;
    stray += `M${f(xx)} ${f(yy)}h${f(s)}v${f(s)}h${f(-s)}z`;
  }
  let streak = "";
  for (let i = 0; i < 2; i++) { const yy = H * (0.2 + r() * 0.6); streak += `M0 ${f(yy)}H${f(W * (0.4 + r() * 0.5))}v${f(0.8 + r())}H0z`; }
  const body = (second ? `<path d="${second}" fill="${offset}" fill-opacity="0.85"/>` : "") +
    `<path d="${main}" fill="${ink}"/>` +
    `<path d="${stray}" fill="${ink}" fill-opacity="0.55"/>` +
    `<path d="${streak}" fill="${ink}" fill-opacity="0.08"/>`;
  return wrap({ w: W + 8, h: H + 8, vb: `-2 -2 ${W + 8} ${H + 8}`, body, name, cls: `cz-halftone ${cls}`, style, overlap });
}

// ---------------------------------------------------------------- ransom label

/**
 * A cut-out label in ransom-note style: each letter on its own scrap, in its own face and colour,
 * a little rotated and lifted. Real, selectable text (each letter is a painted span, so the checks read
 * it). For short kickers only: at most 18 characters. esc: the caller's escaper (ctx.esc).
 *   stocks: [{ bg, fg }] pairs the letters cycle through at random; faces: CSS font-family values.
 */
export function ransomLabel(text, { esc, stocks, faces, size = 44, seed = 8, cls = "", label = true } = {}) {
  const r = rng(seed ^ hash(text));
  const chars = [...String(text)];
  let lastStock = -1, lastFace = -1, html = "";
  for (const ch of chars) {
    if (/\s/.test(ch)) { html += `<span class="cz-rl-gap"> </span>`; continue; }
    let si; do si = Math.floor(r() * stocks.length); while (stocks.length > 1 && si === lastStock);
    let fi; do fi = Math.floor(r() * faces.length); while (faces.length > 1 && fi === lastFace);
    lastStock = si; lastFace = fi;
    const s = stocks[si], face = faces[fi];
    const rot = (r() - 0.5) * 9, dy = (r() - 0.5) * size * 0.14, k = 1 + (r() - 0.5) * 0.18;
    // an off-square scrap: each corner nicked in by a few percent
    const c = () => f(r() * 7);
    const clip = `polygon(${c()}% ${c()}%,${f(100 - r() * 7)}% ${c()}%,${f(100 - r() * 7)}% ${f(100 - r() * 7)}%,${c()}% ${f(100 - r() * 7)}%)`;
    const lower = face.lower && (face.alwaysLower || r() < 0.5);
    // a capital I and a small l are bare bars on their own scrap, so they are cut as "i" and "L"
    let glyph = lower ? ch.toLowerCase() : face.upper ? ch.toUpperCase() : ch;
    if (glyph === "I" || glyph === "l") glyph = glyph === "I" ? "i" : "L";
    html += `<span class="cz-rl" style="background:${s.bg};color:${s.fg};font-family:${face.family};font-weight:${face.weight};font-size:${f(size * k * (face.k ?? 1))}px;transform:translate(0,${f(dy)}px) rotate(${f(rot)}deg);clip-path:${clip}">${esc(glyph)}</span>`;
  }
  return `<span class="cz-ransom ${cls}"${label ? ` aria-label="${esc(text)}"` : ""}>${html}</span>`;
}

// ---------------------------------------------------------------- cut-paper arrow

/**
 * An arrow cut from a scrap of coloured paper with scissors: a slightly uneven shaft and head (each cut
 * a straight line with a hair of wobble), a flat offset shadow and a few paper specks. Points right.
 */
export function cutArrow({ width = 84, height = 56, color = "#C8402E", seed = 9, name = "cut arrow", cls = "", style = "", dark = false } = {}) {
  const r = rng(seed);
  const W = width, H = height, j = () => (r() - 0.5) * 3;
  const sh = H * 0.36, head = W * 0.42;
  const P = [[2 + j(), H / 2 - sh / 2 + j()], [W - head + j(), H / 2 - sh / 2 + j()], [W - head + j(), 2 + j()], [W - 2 + j(), H / 2 + j()], [W - head + j(), H - 2 + j()], [W - head + j(), H / 2 + sh / 2 + j()], [2 + j(), H / 2 + sh / 2 + j()]];
  const dk = mix(color, "#000000", 0.35);
  const body =
    `<polygon points="${pts(P)}" fill="rgba(${dark ? "0,0,0" : "40,28,12"},${dark ? 0.4 : 0.16})" transform="translate(2.5 3)"/>` +
    `<polygon points="${pts(P)}" fill="${color}"/>` +
    `<path d="${specks(r, 4, H / 2 - sh / 2 + 2, W - head, sh - 4, Math.round(W / 5))}" fill="${dk}" fill-opacity="0.35"/>`;
  return wrap({ w: W + 6, h: H + 6, vb: `0 0 ${W + 6} ${H + 6}`, body, name, cls: `cz-arrow ${cls}`, style });
}
