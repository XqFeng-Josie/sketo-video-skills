// The flower set for daisy-classroom-deck, drawn in code: front-facing daisies with uneven petals,
// daisies on stems with leaves and a bud, forget-me-not and lavender sprigs, single leaves, a scalloped
// badge, a ruled-paper strip, a gingham ribbon, a pencil underline, a doodle star and a doodle tick.
//
// Craft rules: flat colour only (no gradients, no filters, no feTurbulence, no ids, so copies in the
// overview never break). Shading is flat and tonal: a darker half on each petal and leaf, a back ring of
// petals a step darker, an offset disc that leaves a crescent of shade on each flower eye. Texture is
// vector: seed dots in the eyes, veins on petals and leaves, specks of grain on the badge and the paper,
// and pencil lines built from broken lanes of graphite. The pen line round each shape is drawn a little
// off the fill, as a printed or hand-coloured line would be. Everything is seeded; a seed always draws
// the same flower.
//
// Each ornament returns an <svg> with data-ornament and data-ornament-name, placed by its caller through
// x, y, rot and cls. Pass art: true to draw the same shape without data-ornament (for plates).

export const f = (n) => (Math.round(n * 10) / 10).toString();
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
export const lum = (h) => { const [r, g, b] = hex2(h).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** A flat shade of a colour: toward the line colour, a little. */
const shade = (c, line, t = 0.14) => mix(c, line, t);

/** Wrap a drawing as a placed ornament. */
function wrap({ w, h, x, y, rot = 0, name, body, cls = "", art = false, overlap = false }) {
  const style = [x !== undefined ? `left:${px(x)}` : "", y !== undefined ? `top:${px(y)}` : "", rot ? `transform:rotate(${f(rot)}deg)` : ""].filter(Boolean).join(";");
  const mark = art ? ` data-shape="${name}"` : ` data-ornament${overlap ? `="overlap"` : ""} data-ornament-name="${name}"`;
  return `<svg class="dc-orn${cls ? " " + cls : ""}"${mark} aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="0 0 ${f(w)} ${f(h)}" overflow="visible"${style ? ` style="${style}"` : ""}>${body}</svg>`;
}

// ---------------------------------------------------------------- geometry

const rot2 = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const P = (p) => `${f(p[0])} ${f(p[1])}`;

/** Open Catmull-Rom through points, sampled `per` times a segment. */
export function spline(pts, per = 12) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)));
    }
  }
  out.push(pts[n - 1]);
  return out;
}

/** Smooth path through points (as a polyline of the sampled spline). */
const polyPath = (pts, close = false) => `M${pts.map(P).join("L")}${close ? "Z" : ""}`;

/**
 * A tapered brush stroke along a polyline, as a filled shape: width(t) gives the width at t in 0..1.
 * Ends are rounded. Drawn this way a stem or a pen line swells and thins like ink.
 */
export function brush(pts, width) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const d = Math.hypot(dx, dy) || 1;
    dx /= d; dy /= d;
    const w = width(i / (n - 1)) / 2;
    L.push([pts[i][0] - dy * w, pts[i][1] + dx * w]);
    R.push([pts[i][0] + dy * w, pts[i][1] - dx * w]);
  }
  const we = Math.max(0.3, width(1) / 2), ws = Math.max(0.3, width(0) / 2);
  return `M${L.map(P).join("L")}A${f(we)} ${f(we)} 0 0 1 ${P(R[n - 1])}L${R.reverse().map(P).join("L")}A${f(ws)} ${f(ws)} 0 0 1 ${P(L[0])}Z`;
}

/** Is a point inside a polygon (even-odd)? */
export function inside(poly, x, y) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** Grain: specks (tiny dots and short fibres) scattered inside a polygon, in one path per tone. */
export function grain(poly, { seed = 1, count = 60, dark = "#000000", light = null, size = 1.2, darkOpacity = 0.16, lightOpacity = 0.35 } = {}) {
  const r = rng(seed);
  const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let dk = "", lt = "";
  let placed = 0, tries = 0;
  while (placed < count && tries < count * 8) {
    tries++;
    const x = x0 + r() * (x1 - x0), y = y0 + r() * (y1 - y0);
    if (!inside(poly, x, y)) continue;
    placed++;
    const s = size * (0.5 + r());
    const fibre = r() < 0.18;
    const seg = fibre
      ? (() => { const a = r() * Math.PI, l = s * 3; return `M${f(x)} ${f(y)}l${f(Math.cos(a) * l)} ${f(Math.sin(a) * l)}`; })()
      : `M${f(x)} ${f(y)}h0.01`;
    if (light && r() < 0.4) lt += seg; else dk += seg;
  }
  const sw = f(size * 1.1);
  return `<path d="${dk}" stroke="${dark}" stroke-opacity="${darkOpacity}" stroke-width="${sw}" stroke-linecap="round" fill="none"/>` +
    (light && lt ? `<path d="${lt}" stroke="${light}" stroke-opacity="${lightOpacity}" stroke-width="${sw}" stroke-linecap="round" fill="none"/>` : "");
}

/** Sample a closed polar shape r(θ) around (cx, cy). */
const polar = (cx, cy, rf, n = 120) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2; const rr = rf(a, i); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; });

/** A slightly irregular disc: a wobbly circle, never quite round. */
function wobblyDisc(cx, cy, rad, r, wob = 0.05, k = 7) {
  const amps = Array.from({ length: k }, () => (r() * 2 - 1) * wob);
  return polar(cx, cy, (a) => rad * (1 + amps.reduce((s, m, j) => s + m * Math.sin(a * (j + 1) + j * 1.7) / (j + 1), 0)), 72);
}

// ---------------------------------------------------------------- petals and eyes

/**
 * One petal pointing up from the origin: base at -r0, tip at -r1, half-widths lw and rw, tip bent sideways
 * by `bend`, and an optional notch in the tip (real daisy petals are often nicked). Returns the outline,
 * the shaded right half, and a vein.
 */
function petalShape({ r0, r1, lw, rw, bend = 0, notch = 0, tipRound = 0.5 }) {
  const L = r1 - r0;
  const tipY = -r1;
  const rTip = [rw * tipRound + bend, tipY + L * 0.08], lTip = [-lw * tipRound + bend, tipY + L * 0.08];
  const right = `C${f(rw * 1.08)} ${f(-r0 - L * 0.12)} ${f(rw * 1.12 + bend * 0.5)} ${f(-r0 - L * 0.7)} ${P(rTip)}`;
  const tip = notch
    ? `Q${f(rw * 0.3 + bend)} ${f(tipY - L * 0.02)} ${f(bend + rw * 0.05)} ${f(tipY + notch)}Q${f(-lw * 0.3 + bend)} ${f(tipY - L * 0.03)} ${P(lTip)}`
    : `C${f(rw * 0.25 + bend)} ${f(tipY - L * 0.05)} ${f(-lw * 0.25 + bend)} ${f(tipY - L * 0.05)} ${P(lTip)}`;
  const left = `C${f(-lw * 1.12 + bend * 0.5)} ${f(-r0 - L * 0.7)} ${f(-lw * 1.08)} ${f(-r0 - L * 0.12)} 0 ${f(-r0)}`;
  const d = `M0 ${f(-r0)}${right}${tip}${left}Z`;
  const mid = [bend * 0.55 + (rw - lw) * 0.2, tipY + L * 0.06];
  const half = `M0 ${f(-r0)}${right}Q${f(rw * 0.15 + bend)} ${f(tipY - L * 0.02)} ${P(mid)}C${f(bend * 0.3 + rw * 0.1)} ${f(-r0 - L * 0.6)} ${f(rw * 0.12)} ${f(-r0 - L * 0.2)} 0 ${f(-r0)}Z`;
  const vein = `M${f(-lw * 0.05)} ${f(-r0 - L * 0.16)}Q${f(bend * 0.2 - lw * 0.1)} ${f(-r0 - L * 0.5)} ${f(bend * 0.5 - lw * 0.18)} ${f(tipY + L * 0.26)}`;
  return { d, half, vein };
}

/** A flower eye: a wobbly disc with a crescent of shade, seed dots in a spiral, and a pen ring. */
function eye(cx, cy, rad, { color, line, seed = 1, lineW = 2, seeds = true, offset = [-1.2, -0.8] }) {
  const r = rng(seed * 31 + 7);
  const disc = wobblyDisc(cx, cy, rad, r, 0.05);
  const dark = shade(color, line, 0.28), light = mix(color, "#FFFFFF", 0.35);
  const lit = disc.map(([x, y]) => [cx + (x - cx) * 0.84 - rad * 0.11, cy + (y - cy) * 0.84 - rad * 0.11]);
  let dots = "", hi = "";
  if (seeds) {
    const n = Math.round(rad * rad * 0.09) + 8;
    for (let i = 0; i < n; i++) {
      const rr = Math.sqrt((i + 0.5) / n) * rad * 0.78, a = i * 2.39996 + r() * 0.2;
      const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
      const s = Math.max(0.8, rad * 0.055) * (0.75 + r() * 0.5);
      if (x + y < cx + cy - rad * 0.5 && r() < 0.5) hi += `M${f(x)} ${f(y)}h0.01`;
      else dots += `M${f(x)} ${f(y)}h0.01`;
      void s;
    }
  }
  const dotW = f(Math.max(1.4, rad * 0.11));
  const o = offset;
  return `<path d="${polyPath(disc, true)}" fill="${dark}"/><path d="${polyPath(lit, true)}" fill="${color}"/>` +
    (seeds ? `<path d="${dots}" stroke="${dark}" stroke-width="${dotW}" stroke-linecap="round" stroke-opacity="0.75"/><path d="${hi}" stroke="${light}" stroke-width="${dotW}" stroke-linecap="round"/>` : "") +
    `<path d="${polyPath(disc.map(([x, y]) => [x + o[0], y + o[1]]), true)}" fill="none" stroke="${line}" stroke-width="${f(lineW)}" stroke-linejoin="round"/>`;
}

/**
 * The daisy head itself (no wrapper), centred at (cx, cy) with outer radius R. petals: count; back: a
 * second, darker ring behind; cup: squash for a slight three-quarter tilt (1 = face on).
 */
export function daisyHead(cx, cy, R, { petals = 13, petal = "#FFFFFF", centre = "#E2AF3A", line = "#333333", seed = 1, back = true, cup = 1, turn = 0, eyeR = 0.27, lineW = null } = {}) {
  const r = rng(seed);
  const lw0 = lineW ?? Math.max(1.3, R * 0.022);
  const rc = R * eyeR;
  const n = petals;
  const off = [-lw0 * 0.7, -lw0 * 0.5];
  const shadeC = shade(petal, line, 0.1), backC = shade(petal, line, 0.17), veinC = shade(petal, line, 0.3);
  const layer = (count, phase, lenK, fill, half, withVein) => {
    let s = "";
    for (let i = 0; i < count; i++) {
      const a = turn + ((i + phase) / count) * Math.PI * 2 + (r() - 0.5) * (Math.PI / count) * 0.45;
      const r1 = R * lenK * (0.9 + r() * 0.12);
      const w = (R * Math.PI * 2 * 0.62) / count * 0.5 * (0.85 + r() * 0.3) * (n < 10 ? 1.35 : 1);
      const ps = petalShape({ r0: rc * 0.7, r1, lw: w * (0.88 + r() * 0.24), rw: w * (0.88 + r() * 0.24), bend: (r() - 0.5) * w * 0.5, notch: r() < 0.3 ? r1 * 0.06 : 0, tipRound: 0.45 + r() * 0.15 });
      const deg = (a * 180) / Math.PI;
      const tf = `translate(${f(cx)} ${f(cy)}) scale(1 ${f(cup)}) rotate(${f(deg)})`;
      s += `<g transform="${tf}"><path d="${ps.d}" fill="${fill}"/>` +
        (half ? `<path d="${ps.half}" fill="${shadeC}"/>` : "") +
        (withVein ? `<path d="${ps.vein}" fill="none" stroke="${veinC}" stroke-width="${f(lw0 * 0.6)}" stroke-linecap="round" stroke-opacity="0.7"/>` : "") +
        `<path d="${ps.d}" transform="translate(${f(off[0])} ${f(off[1])})" fill="none" stroke="${line}" stroke-width="${f(lw0)}" stroke-linejoin="round"/></g>`;
    }
    return s;
  };
  let body = "";
  if (back) body += layer(n, 0.5, 0.9, backC, false, false);
  body += layer(n, 0, 1, petal, true, true);
  const er = rc * (cup < 1 ? 1 : 1);
  body += `<g transform="translate(${f(cx)} ${f(cy)}) scale(1 ${f(cup)}) translate(${f(-cx)} ${f(-cy)})">${eye(cx, cy, er, { color: centre, line, seed: seed + 3, lineW: lw0 })}</g>`;
  return body;
}

/** A front-facing daisy. */
export function daisy({ size = 160, petals = 13, petal, centre, line, seed = 1, back = true, x, y, rot, cls, art, name = "daisy", overlap, cup = 1 } = {}) {
  const R = size / 2;
  return wrap({ w: size, h: size, x, y, rot, cls, art, overlap, name, body: daisyHead(R, R, R * 0.96, { petals, petal, centre, line, seed, back, cup }) });
}

// ---------------------------------------------------------------- leaves and stems

/** A leaf from base b along angle a (radians, 0 = right), length len, width wid. Returns svg. */
export function leafAt(b, a, len, wid, { color, line, seed = 1, lineW = 1.6, veins = 4, curl = 0.12 } = {}) {
  const r = rng(seed);
  const c = curl * (r() < 0.5 ? -1 : 1);
  const tip = [len, len * c];
  const w1 = wid * (0.9 + r() * 0.2), w2 = wid * (0.9 + r() * 0.2);
  const pts = [[0, 0], tip];
  const up = `C${f(len * 0.25)} ${f(-w1 * 1.1)} ${f(len * 0.7)} ${f(-w1 * 0.8 + len * c * 0.6)} ${P(tip)}`;
  const down = `C${f(len * 0.72)} ${f(w2 * 0.75 + len * c * 0.6)} ${f(len * 0.28)} ${f(w2 * 1.05)} 0 0`;
  const d = `M0 0${up}${down}Z`;
  const rib = `M${f(len * 0.02)} 0Q${f(len * 0.55)} ${f(len * c * 0.45)} ${f(len * 0.93)} ${f(len * c * 0.92)}`;
  const half = `M0 0Q${f(len * 0.55)} ${f(len * c * 0.45)} ${P(tip)}${down}Z`;
  let vs = "";
  for (let i = 1; i <= veins; i++) {
    const t = i / (veins + 1);
    const mx = len * t * 0.95, my = len * c * t * t * 0.9;
    vs += `M${f(mx)} ${f(my)}q${f(len * 0.09)} ${f(-w1 * 0.25)} ${f(len * 0.14)} ${f(-w1 * 0.55 * (1 - t * 0.6))}`;
    vs += `M${f(mx)} ${f(my)}q${f(len * 0.09)} ${f(w2 * 0.25)} ${f(len * 0.14)} ${f(w2 * 0.55 * (1 - t * 0.6))}`;
  }
  void pts;
  const dk = shade(color, line, 0.22), lt = mix(color, "#FFFFFF", 0.28);
  const tf = `translate(${f(b[0])} ${f(b[1])}) rotate(${f((a * 180) / Math.PI)})`;
  return `<g transform="${tf}"><path d="${d}" fill="${color}"/><path d="${half}" fill="${dk}"/>` +
    `<path d="${vs}" fill="none" stroke="${lt}" stroke-width="${f(lineW * 0.6)}" stroke-linecap="round" stroke-opacity="0.8"/>` +
    `<path d="${rib}" fill="none" stroke="${lt}" stroke-width="${f(lineW * 0.8)}" stroke-linecap="round"/>` +
    `<path d="${d}" transform="translate(${f(-lineW * 0.6)} ${f(-lineW * 0.4)})" fill="none" stroke="${line}" stroke-width="${f(lineW)}" stroke-linejoin="round"/></g>`;
}

/** A single leaf ornament. */
export function leaf({ w = 140, h = 70, color, line, seed = 1, x, y, rot, cls, art, name = "leaf" } = {}) {
  const body = leafAt([w * 0.04, h * 0.55], -0.12, w * 0.92, h * 0.38, { color, line, seed, lineW: Math.max(1.3, w * 0.012), veins: 4 });
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

/** A stem as a tapered brush along points, with a darker edge for flat shading. */
function stem(pts, { color, line, w0 = 6, w1 = 3 }) {
  const s = spline(pts, 10);
  const main = brush(s, (t) => w0 + (w1 - w0) * t);
  const edge = brush(s.map(([x, y]) => [x + w0 * 0.18, y]), (t) => (w0 + (w1 - w0) * t) * 0.42);
  return `<path d="${main}" fill="${color}"/><path d="${edge}" fill="${shade(color, line, 0.25)}"/>` +
    `<path d="${polyPath(s.map(([x, y]) => [x - w0 * 0.55, y]))}" fill="none" stroke="${line}" stroke-width="${f(Math.max(1, w0 * 0.22))}" stroke-linecap="round" stroke-opacity="0.85"/>`;
}

/** A closed bud: a teardrop of petal colour held by pointed green sepals. */
function bud(cx, cy, s, ang, { petal, leafC, line, lineW }) {
  const tf = `translate(${f(cx)} ${f(cy)}) rotate(${f(ang)})`;
  const body = `M0 0C${f(s * 0.55)} ${f(-s * 0.2)} ${f(s * 0.45)} ${f(-s * 0.95)} 0 ${f(-s * 1.15)}C${f(-s * 0.45)} ${f(-s * 0.95)} ${f(-s * 0.55)} ${f(-s * 0.2)} 0 0Z`;
  const sep = `M0 ${f(s * 0.12)}C${f(s * 0.55)} ${f(-s * 0.05)} ${f(s * 0.5)} ${f(-s * 0.45)} ${f(s * 0.32)} ${f(-s * 0.62)}C${f(s * 0.22)} ${f(-s * 0.3)} ${f(s * 0.05)} ${f(-s * 0.32)} 0 ${f(-s * 0.48)}C${f(-s * 0.05)} ${f(-s * 0.32)} ${f(-s * 0.22)} ${f(-s * 0.3)} ${f(-s * 0.32)} ${f(-s * 0.62)}C${f(-s * 0.5)} ${f(-s * 0.45)} ${f(-s * 0.55)} ${f(-s * 0.05)} 0 ${f(s * 0.12)}Z`;
  const o = `translate(${f(-lineW * 0.6)} ${f(-lineW * 0.4)})`;
  return `<g transform="${tf}"><path d="${body}" fill="${petal}"/><path d="M0 0C${f(s * 0.55)} ${f(-s * 0.2)} ${f(s * 0.45)} ${f(-s * 0.95)} 0 ${f(-s * 1.15)}C${f(s * 0.12)} ${f(-s * 0.7)} ${f(s * 0.1)} ${f(-s * 0.3)} 0 0Z" fill="${shade(petal, line, 0.12)}"/>` +
    `<path d="${body}" transform="${o}" fill="none" stroke="${line}" stroke-width="${f(lineW)}"/>` +
    `<path d="${sep}" fill="${leafC}"/><path d="${sep}" transform="${o}" fill="none" stroke="${line}" stroke-width="${f(lineW)}" stroke-linejoin="round"/></g>`;
}

/**
 * A daisy on a stem with leaves and, if `bud`, a side stem with a closed bud. Fills a w×h box; the head
 * sits at the top. lean tilts the stem.
 */
export function daisyStem({ w = 180, h = 320, petals = 11, petal, centre, leafC, line, seed = 1, withBud = true, lean = 0.08, x, y, rot, cls, art, name = "daisy-stem" } = {}) {
  const r = rng(seed + 101);
  const R = Math.min(w * 0.42, h * 0.26);
  const hx = w * 0.5 + lean * h * 0.3, hy = R + 2;
  const base = [w * 0.5 - lean * h * 0.2, h];
  const midA = [w * 0.5 + (r() - 0.5) * w * 0.12, h * 0.62];
  const lw = Math.max(1.3, R * 0.03);
  const pts = [base, midA, [hx, hy + R * 0.2]];
  let body = "";
  const s = spline(pts, 10);
  if (withBud) {
    const j = Math.floor(s.length * 0.48);
    const bx = s[j][0] + (r() < 0.5 ? -1 : 1) * w * 0.3, by = s[j][1] - h * 0.18;
    const side = [s[j], [(s[j][0] + bx) / 2, s[j][1] - h * 0.04], [bx, by]];
    body += stem(side, { color: leafC, line, w0: R * 0.07, w1: R * 0.05 });
    body += bud(bx, by, R * 0.42, (bx - s[j][0]) * 0.25, { petal, leafC, line, lineW: lw });
  }
  body += stem(pts, { color: leafC, line, w0: R * 0.1, w1: R * 0.075 });
  const k1 = s[Math.floor(s.length * 0.78)], k2 = s[Math.floor(s.length * 0.6)];
  body += leafAt(k1, -Math.PI * 0.18, w * 0.42, w * 0.11, { color: leafC, line, seed: seed + 5, lineW: lw, veins: 3 });
  body += leafAt(k2, -Math.PI * 0.86, w * 0.36, w * 0.1, { color: leafC, line, seed: seed + 9, lineW: lw, veins: 3 });
  body += daisyHead(hx, hy, R, { petals, petal, centre, line, seed, back: true, cup: 0.92, lineW: lw });
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

// ---------------------------------------------------------------- wildflowers

/** One five-petal forget-me-not: round petals, a yellow eye ring and a pale heart. */
function fiveFlower(cx, cy, s, { color, eyeC, line, r, lineW }) {
  let out = "";
  const turn = r() * Math.PI;
  const dk = shade(color, line, 0.16), lt = mix(color, "#FFFFFF", 0.3);
  for (let i = 0; i < 5; i++) {
    const a = turn + (i / 5) * Math.PI * 2 + (r() - 0.5) * 0.2;
    const pr = s * (0.36 + r() * 0.06);
    const px0 = cx + Math.cos(a) * s * 0.5, py0 = cy + Math.sin(a) * s * 0.5;
    const disc = wobblyDisc(px0, py0, pr, r, 0.06, 4);
    const hl = disc.map(([x, y]) => [px0 + (x - px0) * 0.75 + pr * 0.12, py0 + (y - py0) * 0.75 + pr * 0.12]);
    out += `<path d="${polyPath(disc, true)}" fill="${color}"/><path d="${polyPath(hl, true)}" fill="${dk}" fill-opacity="0.55"/>` +
      `<path d="M${f(px0 - Math.cos(a) * pr * 0.2)} ${f(py0 - Math.sin(a) * pr * 0.2)}L${f(px0 + Math.cos(a) * pr * 0.45)} ${f(py0 + Math.sin(a) * pr * 0.45)}" stroke="${lt}" stroke-width="${f(lineW * 0.7)}" stroke-linecap="round"/>` +
      `<path d="${polyPath(disc.map(([x, y]) => [x - lineW * 0.5, y - lineW * 0.4]), true)}" fill="none" stroke="${line}" stroke-width="${f(lineW)}"/>`;
  }
  out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(s * 0.2)}" fill="${eyeC}" stroke="${line}" stroke-width="${f(lineW * 0.8)}"/><circle cx="${f(cx - s * 0.03)}" cy="${f(cy - s * 0.03)}" r="${f(s * 0.08)}" fill="#FFFFFF" fill-opacity="0.85"/>`;
  return out;
}

/** A forget-me-not sprig: a curved stem with a few small flowers and buds. */
export function forgetMeNot({ w = 170, h = 210, color, eyeC, leafC, line, seed = 1, x, y, rot, cls, art, name = "forget-me-not" } = {}) {
  const r = rng(seed + 17);
  const lw = Math.max(1.1, w * 0.009);
  const pts = [[w * 0.42, h], [w * 0.46, h * 0.6], [w * 0.6, h * 0.3], [w * 0.55, h * 0.12]];
  const s = spline(pts, 12);
  let body = stem(pts, { color: leafC, line, w0: w * 0.03, w1: w * 0.02 });
  body += leafAt(s[Math.floor(s.length * 0.2)], -Math.PI * 0.95, w * 0.3, w * 0.075, { color: leafC, line, seed: seed + 2, lineW: lw, veins: 2 });
  body += leafAt(s[Math.floor(s.length * 0.35)], -Math.PI * 0.12, w * 0.28, w * 0.07, { color: leafC, line, seed: seed + 4, lineW: lw, veins: 2 });
  const spots = [[0.1, -0.2, 0.28], [0.34, 0.24, 0.26], [0.02, 0.24, 0.22], [0.5, -0.24, 0.24], [0.0, 0.02, 0.16]];
  const heads = [];
  for (const [t, dx, k] of spots) {
    const p = s[Math.floor(t * (s.length - 1))];
    heads.push([p[0] + dx * w + (r() - 0.5) * w * 0.04, p[1] + (r() - 0.5) * h * 0.05 - h * 0.02, w * k]);
  }
  for (const [hx, hy] of heads) {
    const p = s[Math.min(s.length - 1, Math.floor(s.length * 0.62 + r() * 6))];
    body += `<path d="M${P(p)}Q${f((p[0] + hx) / 2)} ${f(Math.max(p[1], hy) + h * 0.02)} ${f(hx)} ${f(hy)}" fill="none" stroke="${leafC}" stroke-width="${f(w * 0.014)}" stroke-linecap="round"/>`;
  }
  heads.sort((a, b) => a[2] - b[2]);
  for (const [hx, hy, sz] of heads.slice(0, 1)) body += `<circle cx="${f(hx)}" cy="${f(hy)}" r="${f(sz * 0.32)}" fill="${mix(color, eyeC === undefined ? "#FFFFFF" : "#FFFFFF", 0.1)}" stroke="${line}" stroke-width="${f(lw)}"/>`;
  for (const [hx, hy, sz] of heads.slice(1)) body += fiveFlower(hx, hy, sz, { color, eyeC, line, r, lineW: lw });
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

/** A lavender sprig: a tall stem with paired florets that shrink toward the tip. */
export function lavender({ w = 90, h = 260, color, leafC, line, seed = 1, x, y, rot, cls, art, name = "lavender" } = {}) {
  const r = rng(seed + 29);
  const lw = Math.max(0.9, w * 0.013);
  const pts = [[w * 0.5, h], [w * 0.48, h * 0.62], [w * 0.53, h * 0.28], [w * 0.51, h * 0.03]];
  const s = spline(pts, 16);
  let body = stem(pts, { color: leafC, line, w0: w * 0.035, w1: w * 0.022 });
  body += leafAt(s[Math.floor(s.length * 0.16)], -Math.PI * 0.6, h * 0.26, w * 0.05, { color: leafC, line, seed: seed + 6, lineW: lw, veins: 0, curl: 0.04 });
  body += leafAt(s[Math.floor(s.length * 0.22)], -Math.PI * 0.38, h * 0.22, w * 0.05, { color: leafC, line, seed: seed + 8, lineW: lw, veins: 0, curl: 0.04 });
  const dk = shade(color, line, 0.22), lt = mix(color, "#FFFFFF", 0.35);
  // whorls of tiny paired florets: tight near the tip, spaced out lower down, as on a real spike
  const whorls = 8;
  for (let i = 0; i < whorls; i++) {
    const t = 0.03 + Math.pow(i / (whorls - 1), 1.35) * 0.5;
    const p = s[Math.max(0, Math.floor(t * (s.length - 1)))];
    const sz = w * (0.092 + i * 0.006) * (0.92 + r() * 0.16);
    const floret = (cx, cy, a, fill) => {
      const fl = `M0 ${f(sz * 0.55)}C${f(sz * 0.42)} ${f(sz * 0.35)} ${f(sz * 0.4)} ${f(-sz * 0.5)} 0 ${f(-sz * 0.62)}C${f(-sz * 0.4)} ${f(-sz * 0.5)} ${f(-sz * 0.42)} ${f(sz * 0.35)} 0 ${f(sz * 0.55)}Z`;
      return `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(a)})"><path d="${fl}" fill="${fill}"/>` +
        `<path d="M${f(-sz * 0.08)} ${f(-sz * 0.3)}L${f(-sz * 0.08)} ${f(sz * 0.1)}" stroke="${lt}" stroke-width="${f(lw * 0.7)}" stroke-linecap="round"/>` +
        `<path d="${fl}" transform="translate(${f(-lw * 0.4)} ${f(-lw * 0.3)})" fill="none" stroke="${line}" stroke-width="${f(lw)}"/></g>`;
    };
    if (i > 0) body += floret(p[0] + (r() - 0.5) * sz * 0.2, p[1] - sz * 0.35, (r() - 0.5) * 10, dk);
    for (const side of [-1, 1]) {
      if (i === 0 && side === 1) continue;
      body += floret(p[0] + side * sz * 0.62, p[1] - sz * 0.15, side * (34 + r() * 12), side > 0 ? dk : color);
    }
  }
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

// ---------------------------------------------------------------- badge, paper, gingham

/**
 * A scalloped badge (a rosette edge) of diameter `size`: a flat crescent of shade, grain, a stitched ring
 * inside and, if `ribbons`, two notched tails below. Text goes over it from the caller, inside
 * badgeInner(size).
 */
export function badge({ size = 220, color, line, ring = null, seed = 1, scallops = 16, ribbons = false, ribbonC = null, x, y, rot, cls, art, name = "badge" } = {}) {
  const r = rng(seed + 43);
  const R = size / 2, cx = R, cy = R;
  const depth = R * 0.07, base = R - depth;
  const edge = polar(cx, cy, (a) => base + depth * Math.abs(Math.sin((a * scallops) / 2)), 360);
  const lit = edge.map(([x, y]) => [cx + (x - cx) * 0.9 - R * 0.07, cy + (y - cy) * 0.9 - R * 0.07]);
  const lw = Math.max(1.4, size * 0.011);
  const dk = shade(color, line, 0.16);
  let tails = "";
  if (ribbons) {
    const rc = ribbonC ?? shade(color, line, 0.05);
    for (const s of [-1, 1]) {
      const x0 = cx + s * R * 0.25, tw = R * 0.36, tl = R * 0.95;
      const tail = `M${f(x0 - tw / 2)} ${f(cy + R * 0.5)}L${f(x0 + tw / 2)} ${f(cy + R * 0.5)}L${f(x0 + tw / 2 + s * R * 0.18)} ${f(cy + R * 0.5 + tl)}L${f(x0 + s * R * 0.18)} ${f(cy + R * 0.5 + tl - tw * 0.4)}L${f(x0 - tw / 2 + s * R * 0.18)} ${f(cy + R * 0.5 + tl)}Z`;
      tails += `<g transform="rotate(${f(s * 14)} ${f(x0)} ${f(cy + R * 0.5)})"><path d="${tail}" fill="${rc}"/><path d="${tail}" transform="translate(${f(-lw * 0.6)} ${f(-lw * 0.4)})" fill="none" stroke="${line}" stroke-width="${f(lw)}" stroke-linejoin="round"/></g>`;
    }
  }
  const ringC = ring ?? mix(color, "#FFFFFF", 0.55);
  const inner = polar(cx, cy, () => R * 0.74, 90);
  const body = tails + `<path d="${polyPath(edge, true)}" fill="${dk}"/><path d="${polyPath(lit, true)}" fill="${color}"/>` +
    grain(edge, { seed: seed + 5, count: Math.round(size * 0.9), dark: line, light: "#FFFFFF", size: Math.max(0.9, size * 0.006), darkOpacity: 0.13, lightOpacity: 0.3 }) +
    `<path d="${polyPath(inner, true)}" fill="none" stroke="${ringC}" stroke-width="${f(lw * 1.2)}" stroke-dasharray="${f(R * 0.09)} ${f(R * 0.06)}" stroke-linecap="round"/>` +
    `<path d="${polyPath(edge.map(([x, y]) => [x - lw * 0.6, y - lw * 0.4]), true)}" fill="none" stroke="${line}" stroke-width="${f(lw)}" stroke-linejoin="round"/>`;
  void r;
  return wrap({ w: size, h: ribbons ? size * 1.4 : size, x, y, rot, cls, art, name, body });
}
/** The square inside a badge where its text sits. */
export const badgeInner = (size) => ({ x: size * 0.24, y: size * 0.24, w: size * 0.52, h: size * 0.52 });

/** A torn-off strip of ruled exercise paper: blue rules, a red margin line, a torn lower edge. */
export function ruledPaper({ w = 600, h = 150, paper = "#FFFFFF", rule = "#A8BFD3", margin = "#D98C83", line = "#333333", shadowC = null, seed = 1, gap = 30, holes = true, x, y, rot, cls, art, name = "ruled-paper" } = {}) {
  const r = rng(seed + 61);
  const torn = [];
  for (let xx = w; xx >= 0; xx -= 6 + r() * 8) torn.push([xx, h - 6 - r() * 9]);
  torn.push([0, h - 8]);
  const poly = [[0, 0], [w, 0], ...torn];
  const d = polyPath(poly, true);
  const sh = shadowC ?? shade(paper, line, 0.2);
  let rules = "";
  for (let yy = gap * 1.3; yy < h - 10; yy += gap) {
    let ok = true;
    for (const [tx, ty] of torn) if (ty < yy + 2) { ok = false; break; }
    const end = ok ? w : w;
    rules += `M0 ${f(yy)}H${f(end)}`;
  }
  let fibre = "";
  for (const [tx, ty] of torn) if (r() < 0.5) fibre += `M${f(tx)} ${f(ty)}l${f((r() - 0.5) * 4)} ${f(2 + r() * 3)}`;
  const holeS = holes ? [0.33, 0.66].map((t) => `<circle cx="${f(gap * 0.55)}" cy="${f(h * t)}" r="${f(gap * 0.2)}" fill="${sh}"/>`).join("") : "";
  const below = polyPath(poly.map(([px0, py0]) => [px0 + 4, py0 + 5]), true);
  const body = `<path d="${below}" fill="${sh}" fill-opacity="0.55"/><path d="${d}" fill="${paper}"/>` +
    `<g data-under>${grain(poly, { seed: seed + 3, count: Math.round(w * h / 900), dark: line, size: 1, darkOpacity: 0.1 })}</g>` +
    `<path d="${rules}" stroke="${rule}" stroke-width="2" fill="none"/>` +
    `<path d="M${f(gap * 1.6)} 0V${f(h - 12)}M${f(gap * 1.6 + 4)} 0V${f(h - 12)}" stroke="${margin}" stroke-width="1.6" fill="none" stroke-opacity="0.85"/>` +
    holeS + `<path d="${fibre}" stroke="${paper}" stroke-width="1.6" stroke-linecap="round"/>`;
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

/**
 * A gingham ribbon: two sets of translucent stripes woven into checks (where they cross the colour
 * doubles, as in real gingham), a fine weave hatch, and pinked (zigzag) long edges.
 */
export function gingham({ w = 600, h = 70, color, cloth = "#FFFFFF", line = "#333333", seed = 1, check = 18, x, y, rot, cls, art, name = "gingham" } = {}) {
  const r = rng(seed + 73);
  const tooth = Math.max(5, h * 0.09);
  // Pinked edges: a triangle wave, so every stripe can be cut to the cloth without a clip path.
  const tri = (xx) => { const k = xx / tooth, fl = Math.floor(k), fr = k - fl; return tooth * (fl % 2 ? 1 - fr : fr); };
  const top = (xx) => tri(xx), bot = (xx) => h - tri(xx);
  const edgePts = (x0, x1, fn) => { const out = [[x0, fn(x0)]]; for (let k = Math.ceil(x0 / tooth) * tooth; k < x1; k += tooth) if (k > x0) out.push([k, fn(k)]); out.push([x1, fn(x1)]); return out; };
  const poly = [...edgePts(0, w, top), ...edgePts(0, w, bot).reverse()];
  const d = polyPath(poly, true);
  let v = "", hz = "";
  const off = r() * check;
  for (let xx = -off; xx < w; xx += check * 2) {
    const x0 = Math.max(0, xx), x1 = Math.min(w, xx + check);
    if (x1 - x0 < 0.5) continue;
    v += polyPath([...edgePts(x0, x1, top), ...edgePts(x0, x1, bot).reverse()], true);
  }
  for (let yy = tooth + check * 0.4; yy < h - tooth; yy += check * 2) hz += `M0 ${f(yy)}H${f(w)}V${f(Math.min(h - tooth, yy + check))}H0Z`;
  const weave = [];
  for (let yy = tooth + 3; yy < h - tooth; yy += 4) weave.push(`M0 ${f(yy)}H${f(w)}`);
  const shadowD = polyPath(poly.map(([a, b]) => [a + 3, b + 4]), true);
  const body = `<path d="${shadowD}" fill="${line}" fill-opacity="0.12"/><path d="${d}" fill="${cloth}"/>` +
    `<path d="${v}" fill="${color}" fill-opacity="0.5"/><path d="${hz}" fill="${color}" fill-opacity="0.5"/>` +
    `<path d="${weave.join("")}" stroke="${line}" stroke-opacity="0.05" stroke-width="1"/>` +
    `<path d="${d}" transform="translate(-1 -0.8)" fill="none" stroke="${line}" stroke-opacity="0.35" stroke-width="1.2" stroke-linejoin="round"/>`;
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

// ---------------------------------------------------------------- pencil and pen doodles

/**
 * Graphite along a polyline: `lanes` broken strands side by side, each with its own uneven dash pattern
 * and opacity, so the line has the grain of pencil on paper. width is the whole stroke.
 */
export function graphite(pts, { color = "#4A4D50", width = 6, seed = 1, lanes = 5, opacity = 0.85 } = {}) {
  const r = rng(seed + 89);
  let out = "";
  const n = pts.length;
  const norms = pts.map((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    return [-dy / d, dx / d];
  });
  for (let k = 0; k < lanes; k++) {
    const o = (k / (lanes - 1) - 0.5) * width * 0.8;
    const wob = r() * 6;
    const lane = pts.map((p, i) => {
      const t = i / (n - 1);
      const taper = Math.sin(Math.PI * Math.min(1, t * 1.15 + 0.02)) ** 0.35;
      const oo = o * taper + Math.sin(i * 0.15 + wob) * width * 0.06;
      return [p[0] + norms[i][0] * oo, p[1] + norms[i][1] * oo];
    });
    let dash = [];
    for (let j = 0; j < 14; j++) dash.push(f(4 + r() * 22), f(0.6 + r() * (k === 0 || k === lanes - 1 ? 7 : 2.4)));
    const edge = k === 0 || k === lanes - 1;
    out += `<path d="${polyPath(lane)}" fill="none" stroke="${color}" stroke-width="${f((width / lanes) * 1.45)}" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="${dash.join(" ")}" stroke-dashoffset="${f(r() * 30)}" stroke-opacity="${f(opacity * (edge ? 0.45 + r() * 0.15 : 0.75 + r() * 0.25))}"/>`;
  }
  return out;
}

/** A pencil underline: one confident swoosh, optionally a quick second pass back. */
export function pencilLine({ w = 420, h = 40, color = "#4A4D50", seed = 1, passes = 2, width = 7, x, y, rot, cls, art, name = "pencil-line", overlap } = {}) {
  const r = rng(seed + 97);
  const y0 = h * 0.55;
  const ctrl = [[width, y0 + (r() - 0.5) * h * 0.2], [w * 0.35, y0 - h * 0.12 + (r() - 0.5) * h * 0.1], [w * 0.7, y0 + h * 0.04], [w - width, y0 - h * 0.2]];
  let body = graphite(spline(ctrl, Math.max(20, Math.round(w / 12))), { color, width, seed, lanes: 5 });
  if (passes > 1) {
    const back = [[w - width * 2, y0 - h * 0.08], [w * 0.6, y0 + h * 0.2], [w * 0.25, y0 + h * 0.16], [w * 0.08, y0 + h * 0.3]];
    body += graphite(spline(back, Math.max(20, Math.round(w / 14))), { color, width: width * 0.75, seed: seed + 1, lanes: 4, opacity: 0.7 });
  }
  return wrap({ w, h, x, y, rot, cls, art, name, body, overlap });
}

/** A doodle star drawn in one go with a felt pen: uneven arms, a loop that overshoots where it started. */
export function doodleStar({ size = 90, color = "#333333", fill = null, seed = 1, x, y, rot, cls, art, name = "doodle-star", pencil = false } = {}) {
  const r = rng(seed + 113);
  const R = size * 0.46, c = size / 2;
  const pts = [];
  const start = -Math.PI / 2 + (r() - 0.5) * 0.2;
  for (let i = 0; i <= 11; i++) {
    const a = start + (i / 10) * Math.PI * 2 + (r() - 0.5) * 0.12;
    const rr = (i % 2 ? R * (0.42 + r() * 0.08) : R * (0.92 + r() * 0.12));
    pts.push([c + Math.cos(a) * rr, c + Math.sin(a) * rr]);
  }
  pts[11] = [(pts[1][0] + pts[0][0] * 2) / 3 + R * 0.05, (pts[1][1] + pts[0][1] * 2) / 3];
  const sw = Math.max(2, size * 0.045);
  let body = "";
  if (fill) body += `<path d="${polyPath(pts.slice(0, 10), true)}" transform="translate(${f(sw * 0.8)} ${f(sw * 0.6)})" fill="${fill}"/>`;
  if (pencil) body += graphite(pts, { color, width: sw * 1.3, seed, lanes: 3 });
  else body += `<path d="${polyPath(pts)}" fill="none" stroke="${color}" stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round"/>`;
  return wrap({ w: size, h: size, x, y, rot, cls, art, name, body });
}

/** A doodle tick, for a done item: a short down-stroke and a long flick, tapered like a pen mark. */
export function doodleTick({ size = 60, color = "#333333", seed = 1, x, y, rot, cls, art, name = "tick" } = {}) {
  const r = rng(seed + 127);
  const pts = spline([[size * 0.08, size * 0.52], [size * 0.3, size * (0.74 + r() * 0.05)], [size * 0.42, size * 0.86], [size * 0.66, size * 0.4], [size * 0.94, size * (0.08 + r() * 0.06)]], 10);
  const sw = size * 0.09;
  const body = `<path d="${brush(pts, (t) => sw * (0.55 + Math.sin(Math.PI * Math.min(1, t * 1.25)) * 0.65) * (1 - t * 0.55))}" fill="${color}"/>`;
  return wrap({ w: size, h: size, x, y, rot, cls, art, name, body });
}

/** A pencil arrow: a graphite curve and a two-stroke head. flip points it left. */
export function pencilArrow({ w = 110, h = 60, color = "#4A4D50", seed = 1, flip = false, width = 5, x, y, rot, cls, art, name = "pencil-arrow" } = {}) {
  const r = rng(seed + 139);
  const X = (v) => (flip ? w - v : v);
  const ctrl = [[X(width), h * (0.62 + r() * 0.1)], [X(w * 0.4), h * (0.3 + r() * 0.1)], [X(w - width * 2), h * 0.48]];
  const pts = spline(ctrl, 18);
  const end = pts[pts.length - 1], prev = pts[pts.length - 5];
  const ang = Math.atan2(end[1] - prev[1], end[0] - prev[0]);
  const hl = Math.min(w, h) * 0.36;
  const head = (da) => [end, [end[0] - Math.cos(ang + da) * hl, end[1] - Math.sin(ang + da) * hl]];
  const body = graphite(pts, { color, width, seed, lanes: 4 }) +
    graphite(spline(head(0.55), 6), { color, width: width * 0.9, seed: seed + 1, lanes: 3 }) +
    graphite(spline(head(-0.55), 6), { color, width: width * 0.9, seed: seed + 2, lanes: 3 });
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

/** A daisy chain: a graphite line with small daisy heads at given x positions (for the timeline). */
export function daisyChain({ w = 1600, h = 110, stops = [], petal, centre, line, graphiteC, seed = 1, size = 76, x, y, cls, name = "daisy chain" } = {}) {
  const r = rng(seed + 151);
  const cy = h / 2;
  const pts = [];
  for (let k = 0; k <= 80; k++) { const t = k / 80; pts.push([6 + t * (w - 12), cy + Math.sin(t * Math.PI * 3 + 0.5) * 6 + (r() - 0.5) * 1.2]); }
  let body = graphite(pts, { color: graphiteC ?? line, width: 6, seed, lanes: 5 });
  stops.forEach((sx, i) => {
    body += daisyHead(sx, cy, size / 2, { petals: [11, 13, 9, 12, 14, 10][i % 6], petal, centre, line, seed: seed + i * 7, back: i % 2 === 0, turn: r() });
  });
  return wrap({ w, h, x, y, cls, name, body });
}

/** Loose petals scattered (as if blown off a daisy). */
export function petals({ w = 220, h = 120, petal, line, seed = 1, count = 5, x, y, rot, cls, art, name = "petals" } = {}) {
  const r = rng(seed + 131);
  let body = "";
  for (let i = 0; i < count; i++) {
    const L = Math.min(w, h) * (0.32 + r() * 0.12), wid = L * 0.24;
    const ps = petalShape({ r0: 0, r1: L, lw: wid, rw: wid * (0.85 + r() * 0.3), bend: (r() - 0.5) * wid, notch: r() < 0.4 ? L * 0.06 : 0 });
    const cx = w * (0.1 + 0.8 * (i + r() * 0.6) / count), cy = h * (0.3 + r() * 0.5);
    const lw = Math.max(1.1, L * 0.03);
    body += `<g transform="translate(${f(cx)} ${f(cy + L / 2)}) rotate(${f(r() * 360)}) translate(0 ${f(L / 2)})"><path d="${ps.d}" fill="${petal}"/><path d="${ps.half}" fill="${shade(petal, line, 0.1)}"/><path d="${ps.d}" transform="translate(${f(-lw * 0.6)} ${f(-lw * 0.4)})" fill="none" stroke="${line}" stroke-width="${f(lw)}"/></g>`;
  }
  return wrap({ w, h, x, y, rot, cls, art, name, body });
}

/** Paper grain for a whole ground: sparse specks and fibres in the line colour, under everything. */
export function paperGrain({ w = 1920, h = 1080, line = "#333333", light = null, seed = 1, density = 1, x = 0, y = 0, cls = "" } = {}) {
  const poly = [[0, 0], [w, 0], [w, h], [0, h]];
  const body = grain(poly, { seed, count: Math.round((w * h) / 2400 * density), dark: line, light, size: 1.3, darkOpacity: 0.07, lightOpacity: 0.22 });
  return `<svg class="dc-grain${cls ? " " + cls : ""}" aria-hidden="true" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="left:${px(x)};top:${px(y)}">${body}</svg>`;
}
