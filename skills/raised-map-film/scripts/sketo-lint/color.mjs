// sketo-shared color 1.0.0 sha256:977cac13f4f95e8d0fc71fd8b1c2eb147f4a8d8cbdb84ca894b7a880b008ca7b: copied from skills/_shared; edit there and re-sync
// sketo-lint colour maths, shared by brand.mjs and the lint. No dependencies.
// Ported from brand-guidelines-book/scripts/color.mjs and cvd.mjs (same maths, one file): sRGB to and
// from OKLab/OKLCH, CSS Color 4 gamut mapping, WCAG 2.x contrast, APCA Lc, CIELAB, dE2000, dEok, CVD.
// Colours travel as "#RRGGBB" strings; OKLab is [L, a, b]; OKLCH is [L, C, h°].

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;
export function parseHex(v) {
  const m = HEX.exec(String(v ?? "").trim());
  if (!m) return null;
  const s = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16));
}
export const isHex = (v) => parseHex(v) !== null;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const toHex = (rgb) => "#" + rgb.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("").toUpperCase();
export const normHex = (v) => toHex(parseHex(v));

const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.sign(c) * Math.abs(c) ** (1 / 2.4) - 0.055);
/** Linear-light sRGB 0…1 of a hex colour. */
export const hexToLinear = (h) => parseHex(h).map((v) => toLin(v / 255));
export const linearToHex = (l) => toHex(l.map((v) => toGam(clamp(v, 0, 1)) * 255));

export function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
export function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
export const labToLch = ([L, a, b]) => { const h = (Math.atan2(b, a) * 180) / Math.PI; return [L, Math.hypot(a, b), h < 0 ? h + 360 : h]; };
export const lchToLab = ([L, C, h]) => [L, C * Math.cos((h * Math.PI) / 180), C * Math.sin((h * Math.PI) / 180)];
export const hexToOklab = (h) => linearToOklab(hexToLinear(h));
export const oklabToHex = (lab) => linearToHex(oklabToLinear(lab));
export const hexToOklch = (h) => labToLch(hexToOklab(h));
export const oklchToHex = (lch) => oklabToHex(lchToLab(lch));

/** Is an OKLCH colour inside sRGB (with a small tolerance)? */
export function inGamut(lch, eps = 1e-6) {
  return oklabToLinear(lchToLab(lch)).every((v) => v >= -eps && v <= 1 + eps);
}
const clipLch = (lch) => linearToOklab(oklabToLinear(lchToLab(lch)).map((v) => clamp(v, 0, 1)));
const dOk = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
/** CSS Color 4 gamut mapping: lower chroma at constant L and h until the clipped colour is within JND 0.02. */
export function gamutMap(lch) {
  const [L, C, h] = lch;
  if (L >= 1) return [1, 0, h];
  if (L <= 0) return [0, 0, h];
  if (inGamut(lch)) return lch;
  let lo = 0, hi = C, clipped = labToLch(clipLch(lch));
  while (hi - lo > 1e-4) {
    const mid = (lo + hi) / 2, cur = [L, mid, h];
    if (inGamut(cur)) { lo = mid; continue; }
    const c = clipLch(cur), e = dOk(c, lchToLab(cur));
    clipped = labToLch(c);
    if (e < 0.02) { if (0.02 - e < 1e-4) break; lo = mid; } else hi = mid;
  }
  return inGamut(clipped, 1e-4) ? clipped : [L, lo, h];
}
/** OKLCH → in-gamut hex. */
export const lch = (L, C, h) => oklchToHex(gamutMap([clamp(L, 0, 1), Math.max(0, C), ((h % 360) + 360) % 360]));

// ---------------------------------------------------------------- contrast
export function luminance(h) {
  const [r, g, b] = hexToLinear(h);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG 2.x contrast ratio, 1…21. */
export function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** APCA Lc of text on background (APCA-W3 0.0.98G-4g). Positive = dark text on light. */
export function apca(text, bg) {
  const Y = (h) => { const [r, g, b] = parseHex(h).map((v) => (v / 255) ** 2.4); return 0.2126729 * r + 0.7151522 * g + 0.072175 * b; };
  const soft = (y) => (y > 0.022 ? y : y + (0.022 - y) ** 1.414);
  const t = soft(Y(text)), g = soft(Y(bg));
  if (Math.abs(g - t) < 0.0005) return 0;
  if (g > t) { const s = (g ** 0.56 - t ** 0.57) * 1.14; return s < 0.1 ? 0 : (s - 0.027) * 100; }
  const s = (g ** 0.65 - t ** 0.62) * 1.14;
  return s > -0.1 ? 0 : (s + 0.027) * 100;
}

// ---------------------------------------------------------------- differences
/** ΔE in OKLab, scaled ×100 so it reads like CIE ΔE (≈ 2 is a just-noticeable difference). */
export const deltaEok = (a, b) => 100 * dOk(hexToOklab(a), hexToOklab(b));
export const deltaEokLab = (p, q) => 100 * dOk(p, q);

export function linearToLab([r, g, b]) {
  const X = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const Z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  const [fx, fy, fz] = [X, Y, Z].map(f);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
export const hexToLab = (h) => linearToLab(hexToLinear(h));

/** CIEDE2000 between two CIELAB colours. */
export function deltaE2000([L1, a1, b1], [L2, a2, b2]) {
  const rad = Math.PI / 180, deg = 180 / Math.PI;
  const C1 = Math.hypot(a1, b1), C2 = Math.hypot(a2, b2), Cb = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)));
  const ap1 = (1 + G) * a1, ap2 = (1 + G) * a2;
  const Cp1 = Math.hypot(ap1, b1), Cp2 = Math.hypot(ap2, b2);
  const hp = (b, a) => (a === 0 && b === 0 ? 0 : (Math.atan2(b, a) * deg + 360) % 360);
  const hp1 = hp(b1, ap1), hp2 = hp(b2, ap2);
  const dL = L2 - L1, dC = Cp2 - Cp1;
  let dh = 0;
  if (Cp1 * Cp2 !== 0) { dh = hp2 - hp1; if (dh > 180) dh -= 360; else if (dh < -180) dh += 360; }
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh / 2) * rad);
  const Lb = (L1 + L2) / 2, Cpb = (Cp1 + Cp2) / 2;
  let hb = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) { if (Math.abs(hp1 - hp2) > 180) hb += hb < 360 ? 360 : -360; hb /= 2; }
  const T = 1 - 0.17 * Math.cos((hb - 30) * rad) + 0.24 * Math.cos(2 * hb * rad) + 0.32 * Math.cos((3 * hb + 6) * rad) - 0.2 * Math.cos((4 * hb - 63) * rad);
  const dTh = 30 * Math.exp(-(((hb - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cpb ** 7 / (Cpb ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lb - 50) ** 2) / Math.sqrt(20 + (Lb - 50) ** 2), SC = 1 + 0.045 * Cpb, SH = 1 + 0.015 * Cpb * T;
  const RT = -Math.sin(2 * dTh * rad) * RC;
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
export const de2000 = (a, b) => deltaE2000(hexToLab(a), hexToLab(b));

// ---------------------------------------------------------------- mixing
export function mixOk(a, b, t) {
  const p = hexToOklab(a), q = hexToOklab(b);
  return oklabToHex(p.map((v, i) => v + (q[i] - v) * t));
}
/** sRGB-space mix, the way most Sketo skills derive tones. */
export function mixRgb(a, b, t) {
  const p = parseHex(a), q = parseHex(b);
  return toHex(p.map((v, i) => v + (q[i] - v) * t));
}
export const fmtOklch = (h) => { const [L, C, H] = hexToOklch(h); return `oklch(${(L * 100).toFixed(1)}% ${C.toFixed(3)} ${C < 0.002 ? 0 : H.toFixed(1)})`; };
export const fmtRgb = (h) => parseHex(h).join(", ");

// Colour-vision-deficiency simulation (Machado, Oliveira & Fernandes 2009, severity 1.0,
// applied in linear sRGB) and a separation report for chart series.

const M = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export const CVD_TYPES = Object.keys(M);

/** How a colour looks to someone with the given (full) deficiency. */
export function simulate(hex, type) {
  const m = M[type];
  if (!m) return hex;
  const l = hexToLinear(hex);
  return linearToHex(m.map((row) => row[0] * l[0] + row[1] * l[1] + row[2] * l[2]));
}

/** For a list of colours: per vision type, the smallest ΔEok between any two and which pair it is. */
export function separation(colors) {
  const out = {};
  for (const t of ["normal", ...CVD_TYPES]) {
    const sim = colors.map((c) => (t === "normal" ? c : simulate(c, t)));
    let min = Infinity, pair = [0, 0];
    for (let i = 0; i < sim.length; i++) for (let j = i + 1; j < sim.length; j++) {
      const d = deltaEok(sim[i], sim[j]);
      if (d < min) { min = d; pair = [i, j]; }
    }
    out[t] = { min, pair };
  }
  return out;
}

const VISIONS = ["normal", ...CVD_TYPES];
const labCache = new Map();
/** OKLab of a colour as seen with normal vision and each deficiency (cached). */
export function visionLabs(hex) {
  let v = labCache.get(hex);
  if (!v) { v = VISIONS.map((t) => hexToOklab(t === "normal" ? hex : simulate(hex, t))); labCache.set(hex, v); }
  return v;
}
/** Smallest ΔEok between two colours across all four visions. */
export function worstDelta(a, b) {
  const p = visionLabs(a), q = visionLabs(b);
  let m = Infinity;
  for (let i = 0; i < 4; i++) m = Math.min(m, 100 * Math.hypot(p[i][0] - q[i][0], p[i][1] - q[i][1], p[i][2] - q[i][2]));
  return m;
}

// ---------------------------------------------------------------- pixels (0…255 channels)
const LIN = Array.from({ length: 256 }, (_, v) => toLin(v / 255));
/** WCAG relative luminance of one 8-bit pixel. */
export const pixelLuminance = (r, g, b) => 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];
/** WCAG contrast of two relative luminances. */
export const lumContrast = (x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
/** OKLCH of one 8-bit pixel. */
export const pixelOklch = (r, g, b) => labToLch(linearToOklab([LIN[r], LIN[g], LIN[b]]));

/**
 * Move a text tone in OKLCH lightness, at the same hue, until it reaches `min`:1 on `bg`.
 * It goes darker on a light ground and lighter on a dark one. Returns { hex, ratio, moved }.
 * If even black or white can't reach `min`, the best reachable tone is returned with moved: true.
 */
export function liftTone(fg, bg, min) {
  const start = normHex(fg), ratio = contrast(start, bg);
  if (ratio >= min) return { hex: start, ratio, moved: false };
  const [L, C, H] = hexToOklch(start);
  const down = contrast("#000000", bg) >= contrast("#FFFFFF", bg);
  let best = start;
  for (let i = 1; i <= 100; i++) {
    const hex = lch(down ? L - (L * i) / 100 : L + ((1 - L) * i) / 100, C, H);
    best = hex;
    if (contrast(hex, bg) >= min) break;
  }
  return { hex: best, ratio: contrast(best, bg), moved: true };
}
