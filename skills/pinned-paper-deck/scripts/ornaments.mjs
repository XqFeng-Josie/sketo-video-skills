// Pinned paper ornaments, drawn in code: a safety pin, a pushpin, a paperclip, a strip of tape, a
// hand-drawn arrow and underline, and the paper grain of the board and the cards. Everything is flat
// tonal SVG (no gradients, no filters on text): metal is four flat tones (outline, body, shade,
// highlight) lit from the top left; shadows are flat alpha shapes offset down and to the right.
// Each drawing returns an <svg> with data-ornament, positioned by the caller through `style`.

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

export const METALS = {
  steel: { outline: "#3E444B", dark: "#6B737B", mid: "#AEB6BD", light: "#EEF1F3" },
  brass: { outline: "#5B4214", dark: "#8C6726", mid: "#C79D4B", light: "#F4E0AC" },
};

const SHADOW = "rgba(28,22,14,0.22)";
const SHADOW_SOFT = "rgba(28,22,14,0.12)";

function wrap({ w, h, vb, body, name, cls = "", style = "", overlap = false, title }) {
  return `<svg class="pp-orn ${cls}" data-ornament${overlap ? '="overlap"' : ""} data-ornament-name="${name}" aria-hidden="true" width="${f(w)}" height="${f(h)}" viewBox="${vb}" style="${style}"${title ? ` data-title="${title}"` : ""}>${body}</svg>`;
}

// A wire drawn as four strokes: outline, body, a shade on its lower side and a highlight on its upper side.
function wire(d, m, w, { cap = "round" } = {}) {
  const base = `fill="none" stroke-linecap="${cap}" stroke-linejoin="round" d="${d}"`;
  return `<path ${base} stroke="${m.outline}" stroke-width="${f(w + 1.5)}"/>` +
    `<path ${base} stroke="${m.mid}" stroke-width="${f(w)}"/>` +
    `<path ${base} stroke="${m.dark}" stroke-width="${f(w * 0.42)}" transform="translate(0.4 ${f(w * 0.26)})"/>` +
    `<path ${base} stroke="${m.light}" stroke-width="${f(w * 0.26)}" transform="translate(-0.3 ${f(-w * 0.24)})"/>`;
}
const shadowPath = (d, w, dx, dy, c = SHADOW) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${f(w)}" stroke-linecap="round" stroke-linejoin="round" transform="translate(${dx} ${dy})"/>`;

// ---------------------------------------------------------------- safety pin

/**
 * A closed safety pin lying horizontally, head (the clasp) on the left and the coil on the right.
 * The drawing is 300 units long; `length` scales it. pierce: the pin arm dips through the paper
 * between two punctures (pinning a card), so its middle is hidden under the sheet.
 */
export function safetyPin({ length = 220, metal = "steel", pierce = false, rot = 0, x = 0, y = 0, name = "safety pin", cls = "", flip = false } = {}) {
  const m = METALS[metal] ?? METALS.steel;
  const s = length / 300;
  const W = 330, H = 78; // local units, incl. room for the shadow
  const wW = 4.6; // wire width in local units
  // geometry (local units): the clasp spans x 12..64, the coil sits at the right, the wires run between
  const coil = { x: 284, y: 32, r: 11.5 };
  const yTop = coil.y - coil.r, yBot = coil.y + coil.r;
  const headTop = 22, headBot = 44.5;                                        // where the wires meet the clasp
  const fixed = `M ${coil.x} ${yBot} L 58 ${headBot}`;                       // the fixed bar, coil bottom into the clasp
  const armEnd = 40;                                                         // the point, hidden in the clasp's channel
  const yAt = (xx) => yTop + ((xx - coil.x) / (armEnd - coil.x)) * (headTop - yTop);
  const armA = `M ${coil.x} ${yTop} L ${armEnd} ${f(yAt(armEnd))}`;
  const p1 = 118, p2 = 206;                                                  // punctures when pierced
  const armRight = `M ${coil.x} ${yTop} L ${p2} ${f(yAt(p2))}`;
  const armLeft = `M ${p1} ${f(yAt(p1))} L ${armEnd} ${f(yAt(armEnd))}`;
  // the coil: one full loop behind, then the wire crossing in front as it turns into the arm
  const coilRing = `M ${coil.x} ${yBot} A ${coil.r} ${coil.r} 0 1 0 ${coil.x - 0.01} ${yBot}`;
  const coilCross = `M ${coil.x - 7} ${yBot - 1.5} C ${coil.x - 3} ${coil.y + 3} ${coil.x - 3} ${coil.y - 5} ${coil.x} ${yTop}`;
  // the clasp: a small folded cap, rounded at its outer end, open toward the coil, with a channel
  // along its top that takes the point
  const cap = "M 62 16.5 L 30 15 C 19 15 12 22 12 33 C 12 44 19 51 30 51 L 62 49.5 C 65.5 49.3 67 47 67 44 L 67 22 C 67 19 65.5 16.7 62 16.5 Z";
  const capShade = "M 12.5 37 C 14 45.5 20.5 51 30 51 L 62 49.5 C 65.5 49.3 67 47 67 44 L 67 37.5 Z";
  const capLip = "M 18 25 C 21 21.5 25 20.5 31 20.5 L 66 21.6 L 66 27.2 L 31 26.8 C 25.5 26.8 21.5 27.6 18.5 29.5 Z";
  const capHi = "M 19 19.6 C 22 17.4 25.5 16.8 30 16.8 L 61 18 L 61 19.4 L 30 18.6 C 26 18.6 22.5 19.2 20.4 20.6 Z";
  const capRib = "M 30 37 L 60 36.4 M 30 42.6 L 60 41.9";

  const shadowDx = 5, shadowDy = 7;
  let sh = shadowPath(fixed, wW + 2.4, shadowDx, shadowDy) + shadowPath(coilRing, wW + 2.4, shadowDx, shadowDy);
  sh += pierce ? shadowPath(armRight, wW + 2.4, shadowDx, shadowDy) + shadowPath(armLeft, wW + 2.4, shadowDx, shadowDy) : shadowPath(armA, wW + 2.4, shadowDx, shadowDy);
  sh += `<path d="${cap}" fill="${SHADOW}" transform="translate(${shadowDx} ${shadowDy})"/>`;

  let art = sh;
  art += wire(coilRing, m, wW);
  art += wire(fixed, m, wW);
  if (pierce) {
    // where the arm goes into the sheet: a dimple of shade, a dark hole, a lit lip on the far side
    const hole = (xx, side) => {
      const yy = yAt(xx);
      return `<ellipse cx="${f(xx + side * 2)}" cy="${f(yy + 1.2)}" rx="9" ry="4.2" fill="${SHADOW_SOFT}"/>` +
        `<ellipse cx="${f(xx + side * 1.5)}" cy="${f(yy + 0.4)}" rx="4.6" ry="3.1" fill="rgba(24,18,10,0.72)"/>` +
        `<path d="M ${f(xx + side * 1.5 - 4.6 * side)} ${f(yy + 2.6)} q ${f(4.6 * side)} 3.2 ${f(9.2 * side)} 0" stroke="rgba(255,255,255,0.55)" stroke-width="1.1" fill="none"/>`;
    };
    art += hole(p1, 1) + hole(p2, -1);
    art += wire(armRight, m, wW, { cap: "butt" }) + wire(armLeft, m, wW, { cap: "butt" });
  } else art += wire(armA, m, wW);
  art += wire(coilCross, m, wW);
  // a glint on the coil
  art += `<path d="M ${coil.x + 3} ${yTop + 3} A ${coil.r - 2.5} ${coil.r - 2.5} 0 0 1 ${coil.x + coil.r - 2.2} ${coil.y - 1}" fill="none" stroke="${m.light}" stroke-width="1.3" stroke-linecap="round"/>`;
  // the clasp
  art += `<path d="${cap}" fill="${m.mid}"/>`;
  art += `<path d="${capShade}" fill="${m.dark}"/>`;
  art += `<path d="${capLip}" fill="${m.dark}" opacity="0.55"/>`;
  art += `<path d="${capHi}" fill="${m.light}"/>`;
  art += `<path d="${capRib}" stroke="${m.outline}" stroke-width="1" opacity="0.4" fill="none" stroke-linecap="round"/>`;
  art += `<path d="${cap}" fill="none" stroke="${m.outline}" stroke-width="1.5" stroke-linejoin="round"/>`;

  const body = `<g transform="${flip ? `translate(${W} 0) scale(-1 1)` : ""}">${art}</g>`;
  const w = W * s, h = H * s;
  const style = `left:${px(x)};top:${px(y)};transform:rotate(${f(rot)}deg)`;
  return wrap({ w, h, vb: `0 0 ${W} ${H}`, body, name, cls: `pp-pin ${cls}`, style });
}

// ---------------------------------------------------------------- pushpin

/** A round-headed pushpin seen from above: a dome over a collar, lit from the top left. */
export function pushpin({ size = 54, color = "#B4442C", x = 0, y = 0, name = "pushpin", cls = "" } = {}) {
  const c = tones(color);
  const W = 64, H = 64;
  const body =
    // shadow: the head's and the needle's, falling down-right
    `<ellipse cx="33" cy="35" rx="17" ry="16" fill="${SHADOW}"/>` +
    `<path d="M 34 34 L 52 50" stroke="${SHADOW}" stroke-width="3" stroke-linecap="round"/>` +
    // collar (the flat disc under the dome)
    `<circle cx="27" cy="27" r="20" fill="${c.dark}"/>` +
    `<circle cx="27" cy="27" r="20" fill="none" stroke="${c.deep}" stroke-width="1.2"/>` +
    `<path d="M 9.5 22 A 18.5 18.5 0 0 1 32 8.8" fill="none" stroke="${c.mid}" stroke-width="2.2" stroke-linecap="round"/>` +
    // dome
    `<circle cx="26" cy="26" r="13.5" fill="${c.mid}"/>` +
    `<path d="M 36.5 17.5 A 13.5 13.5 0 0 1 17 36.2 A 15 15 0 0 0 36.5 17.5 Z" fill="${c.dark}"/>` +
    `<path d="M 15.5 25 A 11 11 0 0 1 26 14.6 A 13 13 0 0 0 15.5 25 Z" fill="${c.light}"/>` +
    `<ellipse cx="21.5" cy="20.5" rx="4.2" ry="2.6" transform="rotate(-38 21.5 20.5)" fill="${c.light}"/>` +
    `<circle cx="20.4" cy="19.4" r="1.5" fill="#FFFFFF" opacity="0.85"/>` +
    `<circle cx="26" cy="26" r="13.5" fill="none" stroke="${c.deep}" stroke-width="1" opacity="0.6"/>`;
  const style = `left:${px(x)};top:${px(y)}`;
  return wrap({ w: size, h: size, vb: `0 0 ${W} ${H}`, body, name, cls: `pp-pushpin ${cls}`, style });
}

// ---------------------------------------------------------------- paperclip

/**
 * A gem paperclip slid over a sheet's top edge. The inner loops lie on the front of the sheet; the
 * outer loop runs behind it and shows only above the edge, plus a faint pressed line through the paper.
 */
export function paperclip({ length = 120, metal = "steel", rot = 0, x = 0, y = 0, name = "paperclip", cls = "" } = {}) {
  const m = METALS[metal] ?? METALS.steel;
  const W = 52, H = 112;
  const edge = 26; // where the sheet's edge crosses the clip, in local units
  const front = `M 21 38 V 82 A 5.5 5.5 0 0 0 32 82 V 19 A 10.5 10.5 0 0 0 11 19 V ${edge}`;
  const behind = `M 11 ${edge} V 88 A 14.5 14.5 0 0 0 40 88 V 36`;
  const w = 3.4;
  const body =
    `<path d="${behind}" fill="none" stroke="rgba(28,22,14,0.03)" stroke-width="${w + 1}" stroke-linecap="round" transform="translate(0.8 1)"/>` +
        shadowPath(front, w + 2, 3, 4) +
    wire(front, m, w);
  const s = length / H;
  const style = `left:${px(x)};top:${px(y)};transform:rotate(${f(rot)}deg)`;
  return wrap({ w: W * s, h: H * s, vb: `0 0 ${W} ${H}`, body, name, cls: `pp-clip ${cls}`, style });
}

// ---------------------------------------------------------------- tape

/**
 * A strip of paper tape with torn ends: translucent flat fill, a darker edge where it lifts, fibres
 * running along its length and a few creases. seed makes each strip's tear different.
 */
export function tape({ width = 170, height = 44, color = "#EDE5CC", alpha = 0.78, rot = 0, x = 0, y = 0, seed = 1, name = "tape", cls = "" } = {}) {
  const r = rng(seed);
  const W = width, H = height;
  const tear = (x0, dir) => {
    // a torn end: uneven steps, mostly small bites with the odd deeper tooth and a slight overall slant
    const pts = [];
    const slant = (r() - 0.5) * 5;
    let yy = 0;
    while (yy < H) {
      const deep = r() < 0.22;
      pts.push([x0 + dir * ((deep ? 3.5 + r() * 3 : r() * 2.4) + slant * (yy / H)), yy]);
      yy += 1.6 + r() * 3.4;
    }
    pts.push([x0 + dir * (r() * 2 + slant), H]);
    return pts;
  };
  const left = tear(2, 1), right = tear(W - 2, -1).reverse();
  const poly = [...left, ...right].map(([a, b]) => `${f(a)},${f(b)}`).join(" ");
  let fib = "";
  for (let i = 0; i < Math.round(W / 9); i++) {
    const yy = 3 + r() * (H - 6), x0 = 6 + r() * (W * 0.6), len = 18 + r() * (W * 0.45);
    const light = r() > 0.45;
    fib += `<path d="M ${f(x0)} ${f(yy)} q ${f(len / 2)} ${f((r() - 0.5) * 2.2)} ${f(Math.min(len, W - 8 - x0))} ${f((r() - 0.5) * 1.6)}" stroke="${light ? "rgba(255,255,255,0.42)" : "rgba(80,64,40,0.10)"}" stroke-width="${f(0.5 + r() * 0.7)}" fill="none"/>`;
  }
  let creases = "";
  for (let i = 0; i < 2; i++) {
    const cx = W * (0.25 + r() * 0.5);
    const dx = (r() - 0.5) * 12;
    creases += `<path d="M ${f(cx)} 1 q ${f(dx / 2 + 2)} ${f(H / 2)} ${f(dx)} ${f(H - 2)}" stroke="rgba(255,255,255,0.22)" stroke-width="1.4" fill="none"/><path d="M ${f(cx + 1.5)} 1 q ${f(dx / 2 + 2)} ${f(H / 2)} ${f(dx)} ${f(H - 2)}" stroke="rgba(70,56,36,0.06)" stroke-width="1" fill="none"/>`;
  }
  const body =
    `<polygon points="${poly}" fill="rgba(28,22,14,0.10)" transform="translate(1.5 2.5)"/>` +
    `<polygon points="${poly}" fill="${color}" fill-opacity="${alpha}"/>` +
    fib + creases +
    `<path d="M 4 1 H ${W - 4}" stroke="rgba(255,255,255,0.5)" stroke-width="1.2"/>` +
    `<path d="M 4 ${H - 0.8} H ${W - 4}" stroke="rgba(70,56,36,0.16)" stroke-width="1.2"/>`;
  const style = `left:${px(x)};top:${px(y)};transform:rotate(${f(rot)}deg)`;
  return wrap({ w: W, h: H, vb: `-1 -1 ${W + 4} ${H + 5}`, body, name, cls: `pp-tape ${cls}`, style });
}

// ---------------------------------------------------------------- hand-drawn marks

// A pen stroke along a cubic Bezier as a filled shape: thin at both ends, full in the middle, with a
// little wobble, so it reads as ink from a felt pen rather than a uniform vector line.
function penStroke(p0, p1, p2, p3, wMax, r, { taperIn = 0.35, taperOut = 0.25 } = {}) {
  const N = 28, L = [], R = [];
  const bz = (t) => {
    const u = 1 - t;
    return [u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]];
  };
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const a = bz(Math.max(0, t - 0.01)), b = bz(Math.min(1, t + 0.01)), p = bz(t);
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const k = Math.min(1, t / taperIn, (1 - t) / taperOut);
    const w = (wMax * (0.25 + 0.75 * Math.sqrt(Math.max(0, k)))) / 2 + (r() - 0.5) * 0.25;
    L.push([p[0] + nx * w, p[1] + ny * w]);
    R.push([p[0] - nx * w, p[1] - ny * w]);
  }
  const pts = [...L, ...R.reverse()];
  return `M ${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(" L ")} Z`;
}

/** A quick hand-drawn arrow: a curved shaft and a two-stroke head, in pen ink. dir flips it. */
export function handArrow({ width = 200, height = 110, color = "#1F3470", rot = 0, x = 0, y = 0, seed = 3, flip = false, name = "hand arrow", cls = "" } = {}) {
  const r = rng(seed);
  const W = 200, H = 110;
  const p0 = [8, 18 + r() * 8], p3 = [184, 78 + r() * 6];
  const shaft = penStroke(p0, [60 + r() * 10, 0 + r() * 8], [120, 96 + r() * 8], p3, 5.2, r);
  const ang = Math.atan2(p3[1] - (88), p3[0] - 140);
  const head = (da, len) => {
    const a = ang + Math.PI + da;
    const e = [p3[0] + Math.cos(a) * len, p3[1] + Math.sin(a) * len];
    return penStroke(e, [e[0] + (p3[0] - e[0]) * 0.3, e[1] + (p3[1] - e[1]) * 0.3 + 1], [e[0] + (p3[0] - e[0]) * 0.7, e[1] + (p3[1] - e[1]) * 0.7], p3, 4.6, r, { taperIn: 0.2, taperOut: 0.15 });
  };
  const body = `<g transform="${flip ? `translate(${W} 0) scale(-1 1)` : ""}" fill="${color}">` +
    `<path d="${shaft}"/><path d="${head(0.5, 30 + r() * 4)}"/><path d="${head(-0.42, 26 + r() * 4)}"/></g>`;
  const style = `left:${px(x)};top:${px(y)};transform:rotate(${f(rot)}deg)`;
  return wrap({ w: width, h: height, vb: `0 0 ${W} ${H}`, body, name, cls: `pp-arrow ${cls}`, style });
}

/** A hand-drawn underline: one confident pass and a shorter second pass, as a quick double stroke. */
export function handUnderline({ width = 320, color = "#B4442C", seed = 5, name = "hand underline", cls = "", style = "" } = {}) {
  const r = rng(seed);
  const W = 400, H = 34;
  const a = penStroke([4, 14 + r() * 3], [120, 6 + r() * 4], [260, 18 + r() * 4], [394, 9 + r() * 3], 6.2, r, { taperIn: 0.12, taperOut: 0.3 });
  const b = penStroke([40 + r() * 20, 27 + r() * 2], [150, 20 + r() * 3], [260, 28 + r() * 3], [330 + r() * 20, 21 + r() * 2], 4.4, r, { taperIn: 0.2, taperOut: 0.35 });
  const body = `<g fill="${color}"><path d="${a}"/><path d="${b}"/></g>`;
  return wrap({ w: width, h: (H * width) / W, vb: `0 0 ${W} ${H}`, body, name, cls: `pp-underline ${cls}`, style });
}

/** A small hand-drawn tick or dash used as a list marker (not an ornament: it sits in the text flow). */
export function handMark(kind, color, seed) {
  const r = rng(seed);
  const d = kind === "tick"
    ? penStroke([3, 15], [6, 17], [8, 21], [10, 24], 3.4, r, { taperIn: 0.3, taperOut: 0.1 }) + " " + penStroke([10, 24], [14, 14], [20, 7], [29, 2], 3.2, r, { taperIn: 0.1, taperOut: 0.4 })
    : penStroke([2, 14 + r()], [10, 12], [20, 15], [28, 12 + r()], 3.6, r, { taperIn: 0.2, taperOut: 0.35 });
  return `<svg class="pp-mark" viewBox="0 0 32 28" width="32" height="28" aria-hidden="true"><path d="${d}" fill="${color}"/></svg>`;
}

/** A thread or string pulled across the board (timeline), slightly sagging, drawn as a thin twisted cord. */
export function thread({ width = 1720, color = "#6B5A44", seed = 9, sag = 10, name = "thread", cls = "", style = "" } = {}) {
  const r = rng(seed);
  const W = width, H = 30;
  const d = `M 0 ${f(10 + r() * 3)} C ${f(W * 0.3)} ${f(10 + sag + r() * 4)} ${f(W * 0.7)} ${f(10 + sag + r() * 4)} ${W} ${f(10 + r() * 3)}`;
  let twist = "";
  for (let xx = 6; xx < W; xx += 9) {
    const t = xx / W, yy = 10 + 4 * t * (1 - t) * (sag + 2) + 1.5;
    twist += `M ${f(xx)} ${f(yy - 1.4)} l 3.2 2.8 `;
  }
  const body = `<path d="${d}" fill="none" stroke="${SHADOW_SOFT}" stroke-width="3.4" transform="translate(2 5)"/>` +
    `<path d="${d}" fill="none" stroke="${color}" stroke-width="3"/>` +
    `<path d="${twist}" stroke="rgba(255,255,255,0.28)" stroke-width="1" fill="none"/>`;
  return wrap({ w: W, h: H, vb: `0 0 ${W} ${H}`, body, name, cls: `pp-thread ${cls}`, style });
}

// ---------------------------------------------------------------- tone helpers

function hex2rgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgb2hex(c) { return "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("").toUpperCase(); }
export function mix(a, b, t) { const x = hex2rgb(a), y = hex2rgb(b); return rgb2hex(x.map((v, i) => v + (y[i] - v) * t)); }
function tones(c) {
  return { deep: mix(c, "#000000", 0.55), dark: mix(c, "#000000", 0.28), mid: c, light: mix(c, "#FFFFFF", 0.38) };
}

// ---------------------------------------------------------------- paper grain

/**
 * The board's fibres as an SVG data URI for a CSS background: a few hundred seeded fibres and flecks
 * (the tooth under them is toothSvg). dark: light fibres on a dark board.
 */
export function grainSvg(o = {}) {
  const { width = 1920, height = 1080 } = o;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>${grainPaths(o)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}")`;
}

/** The fibres and flecks as SVG markup (five paths), for an inline <svg> or a <pattern>. */
export function grainPaths({ width = 1920, height = 1080, seed = 11, dark = false, density = 1, flecks = 1 } = {}) {
  const r = rng(seed);
  const ink = dark ? "255,248,232" : "60,44,20";
  const lift = dark ? "0,0,0" : "255,255,255";
  // fibres grouped by tone and weight into four paths, flecks into one
  const b = [[], [], [], []];
  const n = Math.round(320 * density * (width * height) / (1920 * 1080));
  for (let i = 0; i < n; i++) {
    const x = r() * width, y = r() * height, len = 3 + r() * 11, a = r() * Math.PI;
    const dx = Math.cos(a) * len, dy = Math.sin(a) * len;
    const bend = (r() - 0.5) * 6;
    const lightOne = r() > 0.55, thick = r() > 0.5;
    b[(lightOne ? 2 : 0) + (thick ? 1 : 0)].push(`M${f(x)} ${f(y)}q${f(dx / 2 - dy * bend / len)} ${f(dy / 2 + dx * bend / len)} ${f(dx)} ${f(dy)}`);
  }
  let fib = b.map((d, i) => `<path d='${d.join("")}' stroke='rgba(${i >= 2 ? lift : ink},${i >= 2 ? (i === 3 ? 0.13 : 0.1) : (i === 1 ? 0.07 : 0.05)})' stroke-width='${i % 2 ? 1.1 : 0.6}' fill='none'/>`).join("");
  const fl = [];
  for (let i = 0; i < Math.round((n / 5) * flecks); i++) { const w = f(0.8 + r() * 1.4); fl.push(`M${f(r() * width)} ${f(r() * height)}h${w}v${w}h-${w}z`); }
  fib += `<path d='${fl.join("")}' fill='rgba(${ink},0.1)'/>`;
  return fib;
}

/**
 * The paper's tooth: a small tile of seeded specks, dark and light, repeated under the fibres. Vector
 * dots rather than a noise filter, so print and PDF export stay fast and exact.
 */
export function toothSvg(o = {}) {
  const { size = 240 } = o;
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${size}' height='${size}' viewBox='0 0 ${size} ${size}'>${toothPaths(o)}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, "%27")}")`;
}

/** The tooth's specks as SVG markup (six paths) for a size x height tile. */
export function toothPaths({ size = 240, height = size, seed = 13, dark = false, strength = 1, count = 520 } = {}) {
  const r = rng(seed);
  const ink = dark ? "255,248,232" : "60,44,20";
  const lift = dark ? "0,0,0" : "255,255,255";
  // specks are grouped by tone into a handful of paths: the same look as separate dots, a fraction of the PDF size
  const buckets = [[], [], [], [], [], []];
  for (let i = 0; i < count; i++) {
    const light = r() > 0.5, k = Math.floor(r() * 3), w = f(0.7 + r() * 0.9);
    buckets[(light ? 3 : 0) + k].push(`M${f(r() * size)} ${f(r() * height)}h${w}v${w}h-${w}z`);
  }
  const paths = buckets.map((b, i) => {
    const light = i >= 3, k = i % 3;
    const a = (light ? 0.11 + k * 0.05 : 0.04 + k * 0.022) * strength;
    return `<path d='${b.join("")}' fill='rgba(${light ? lift : ink},${a.toFixed(3)})'/>`;
  }).join("");
  return paths;
}

/** A hand-drawn opening quotation mark (two inked commas), set in the flow above a quote. */
export function handQuote(color, seed = 1, size = 120) {
  const r = rng(seed);
  const mark = (cx) => `<circle cx="${cx}" cy="38" r="${f(12.5 + r())}"/><path d="${penStroke([cx - 11, 36], [cx - 14, 20], [cx - 6, 8], [cx + 9, 2], 9, r, { taperIn: 0.1, taperOut: 0.6 })}"/>`;
  return `<svg class="pp-qmark" viewBox="0 0 90 54" width="${size}" height="${f(size * 0.6)}" aria-hidden="true"><g fill="${color}">${mark(22)}${mark(62)}</g></svg>`;
}
