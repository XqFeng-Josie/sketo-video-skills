// Shared stage helpers: fonts, text fitting, tabular numerals and textured grounds, drawn on one
// canvas. render.mjs (the recap) and race.mjs (the race) inline numbers.mjs, this file and their
// own drawing code into one page per format. Data: <script id="data"> with w, h, recap.zh, pal, type.
const D = JSON.parse(document.getElementById("data").textContent);
const canvas = document.getElementById("stage");
canvas.width = D.w; canvas.height = D.h;
const CTX = canvas.getContext("2d");
const R = D.recap, PAL = D.pal, TY = D.type, ZH = R.zh;

// ---- maths ----
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const E = {
  out3: (u) => 1 - (1 - u) ** 3, out4: (u) => 1 - (1 - u) ** 4, in3: (u) => u ** 3,
  inOut3: (u) => (u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2),
  expoOut: (u) => (u >= 1 ? 1 : 1 - 2 ** (-10 * u)), expoIn: (u) => (u <= 0 ? 0 : 2 ** (10 * u - 10)),
  expoInOut: (u) => (u <= 0 ? 0 : u >= 1 ? 1 : u < 0.5 ? 2 ** (20 * u - 10) / 2 : (2 - 2 ** (-20 * u + 10)) / 2),
};
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const rgbOf = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const rgba = (h, a) => `rgba(${rgbOf(h).join(",")},${(+a).toFixed(3)})`;
const mixHex = (a, b, k) => { const A = rgbOf(a), B = rgbOf(b); return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("")}`; };
const isDark = (h) => { const [r, g, b] = rgbOf(h); return 0.299 * r + 0.587 * g + 0.114 * b < 128; };

// ---- fonts ----
const CJK_SANS = `"YIN Sans SC", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif`;
const CJK_BLACK = `"YIN Sans SC Black", ${CJK_SANS}`;
const CJK_SERIF = `"YIN Serif SC", "Songti SC", serif`;
const CJK_SERIF_BOLD = `"YIN Serif SC Bold", "Songti SC", serif`;
const F_SANS = `"Geist", ${CJK_SANS}`;
const F_MONO = `"Geist Mono", "Geist", ${CJK_SANS}`;
const F_NUM = `"${TY.num.family}", "Geist", sans-serif`;
const SERIFISH = TY.cjk === "serif";
const F_DISPLAY = `"${TY.display.family}", ${SERIFISH ? CJK_SERIF_BOLD : CJK_BLACK}`;
const F_TEXT = `"${TY.display.family}", ${SERIFISH ? CJK_SERIF : CJK_BLACK}`;
const ARCHIVO = TY.num.family === "Archivo";
const sp = {
  num: (size) => ({ family: F_NUM, size, weight: TY.num.weight, stretch: TY.num.stretch, spacing: ARCHIVO ? -0.012 : -0.025 }),
  display: (size, o = {}) => ({ family: F_DISPLAY, size, weight: TY.display.weight, stretch: TY.display.stretch, spacing: ZH ? 0.02 : ARCHIVO ? -0.012 : -0.018, ...o }),
  text: (size, o = {}) => ({ family: F_TEXT, size, weight: SERIFISH ? 400 : 640, stretch: TY.display.stretch, italic: SERIFISH && !ZH, spacing: ZH ? 0.03 : -0.01, ...o }),
  sans: (size, weight = 500, o = {}) => ({ family: F_SANS, size, weight, spacing: ZH ? 0.02 : -0.005, ...o }),
  caps: (size) => ({ family: F_SANS, size, weight: 600, spacing: ZH ? 0.12 : 0.14, caps: true }),
  mono: (size) => ({ family: F_MONO, size, weight: 500, spacing: 0 }),
};
/** spec: { family, size, weight, stretch, italic, spacing (em), caps } */
function font(ctx, s) {
  ctx.font = `${s.italic ? "italic " : ""}${s.weight ?? 400} ${s.size.toFixed(2)}px ${s.family}`;
  ctx.fontStretch = s.stretch ?? "normal";
  ctx.letterSpacing = `${((s.spacing ?? 0) * s.size).toFixed(2)}px`;
}
const caps = (str, s) => (s.caps ? str.toUpperCase() : str);
function measure(ctx, str, s) { ctx.save(); font(ctx, s); const w = ctx.measureText(caps(str, s)).width - (s.spacing ?? 0) * s.size; ctx.restore(); return w; }
function text(ctx, str, x, y, s, { align = "left", color = "#000", alpha = 1 } = {}) {
  if (!str || alpha <= 0) return 0;
  ctx.save(); font(ctx, s); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  const str2 = caps(str, s), w = ctx.measureText(str2).width - (s.spacing ?? 0) * s.size;
  ctx.fillText(str2, align === "center" ? x - w / 2 : align === "right" ? x - w : x, y); ctx.restore();
  return w;
}
const METRIC = {};
/** Cap height (digits) and ascent of a spec's face, as fractions of the size. */
function metric(s) {
  const key = `${s.family}|${s.weight}|${s.stretch}|${s.italic}`;
  return (METRIC[key] ??= (() => {
    const ctx = CTX; ctx.save(); font(ctx, { ...s, size: 100, spacing: 0 });
    const d = ctx.measureText("0123456789"), a = ctx.measureText("HÅbdfl国");
    ctx.restore();
    return { cap: d.actualBoundingBoxAscent / 100, asc: a.actualBoundingBoxAscent / 100, desc: Math.max(0.18, a.actualBoundingBoxDescent / 100) };
  })());
}

// ---- fit: shrink until the text fits maxW in at most maxLines lines ----
let REPORT = null;
function fit(ctx, str, s, maxW, { maxLines = 1, min = 0.62, what = "text" } = {}) {
  if (maxLines > 1) for (let k = 1; k >= 0.88 - 1e-6; k -= 0.02) { // one line fewer at up to 12% smaller reads better
    const sp2 = { ...s, size: s.size * k };
    const lines = layoutLines(str, { measure: (x) => measure(ctx, x, sp2), maxW, maxLines: maxLines - 1, cjk: ZH });
    if (lines) return { lines, spec: sp2 };
  }
  for (let k = 1; k >= min - 1e-6; k -= 0.03) {
    const sp2 = { ...s, size: s.size * k };
    const lines = layoutLines(str, { measure: (x) => measure(ctx, x, sp2), maxW, maxLines, cjk: ZH });
    if (lines) return { lines, spec: sp2 };
  }
  if (REPORT) REPORT.push(`${what} "${str}" is too long to fit`);
  const sp2 = { ...s, size: s.size * min };
  return { lines: layoutLines(str, { measure: (x) => measure(ctx, x, sp2), maxW: 1e9, maxLines: 1, cjk: ZH }), spec: sp2 };
}
const blockH = (f, lh = 1.16) => f.spec.size * (metric(f.spec).asc + (f.lines.length - 1) * lh + metric(f.spec).desc * 0.6);
/** Draw fitted lines; y is the top of the block. Each line rises out of a mask when p < 1. */
function drawLines(ctx, f, x, y, { color, lh = 1.16, p = 1, stagger = 0.08, align = "left", alpha = 1 } = {}) {
  const m = metric(f.spec), s = f.spec.size;
  f.lines.forEach((l, i) => {
    const base = y + s * m.asc + i * s * lh;
    reveal(ctx, clamp(p * (1 + stagger * f.lines.length) - i * stagger), base - s * m.asc - 4, s * (m.asc + m.desc) + 8, () => text(ctx, l, x, base, f.spec, { color, align, alpha }));
  });
}
/** Reveal what fn draws in the band [top, top+h] by sliding it up out of a mask. */
function reveal(ctx, p, top, h, fn) {
  if (p <= 0) return;
  const k = E.expoOut(p);
  if (k > 0.999) { fn(); return; }
  ctx.save(); ctx.beginPath(); ctx.rect(-10, top, 1e5, h + 6); ctx.clip();
  ctx.translate(0, (1 - k) * h * 1.02); fn(); ctx.restore();
}

// ---- numerals with tabular figures: every digit sits in a slot as wide as the widest digit ----
const SLOT = {};
function slotW(ctx, s) {
  const key = `${s.family}|${s.weight}|${s.stretch}`;
  return s.size * (SLOT[key] ??= (() => { ctx.save(); font(ctx, { ...s, size: 100, spacing: 0 }); let w = 0; for (let d = 0; d <= 9; d++) w = Math.max(w, ctx.measureText(String(d)).width); ctx.restore(); return w / 100; })());
}
function numW(ctx, str, s) {
  const slot = slotW(ctx, s), gap = (s.spacing ?? 0) * s.size;
  let w = 0;
  ctx.save(); font(ctx, { ...s, spacing: 0 });
  for (const p of splitNumeral(str)) w += (p.digit ? slot : ctx.measureText(p.ch).width) + gap;
  ctx.restore();
  return w - gap;
}
function drawNum(ctx, str, x, y, s, { align = "left", color, alpha = 1 } = {}) {
  if (alpha <= 0) return 0;
  const w = numW(ctx, str, s), slot = slotW(ctx, s), gap = (s.spacing ?? 0) * s.size;
  let cx = align === "right" ? x - w : align === "center" ? x - w / 2 : x;
  ctx.save(); font(ctx, { ...s, spacing: 0 }); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.textBaseline = "alphabetic"; ctx.textAlign = "left";
  for (const p of splitNumeral(str)) {
    const cw = ctx.measureText(p.ch).width;
    if (p.digit) { ctx.fillText(p.ch, cx + (slot - cw) / 2, y); cx += slot + gap; } else { ctx.fillText(p.ch, cx, y); cx += cw + gap; }
  }
  ctx.restore();
  return w;
}
const shown = (n, k) => formatWith(countAt(n.value, k, n.plan), n.plan);
/**
 * A numeral (and its unit, set small after it on the baseline) sized to fit maxW and maxCap
 * (its cap height). Returns { spec, unitSpec, w, cap, unitInline }.
 */
function sizeNum(ctx, n, unit, base, maxW, maxCap, what) {
  let size = base;
  if (maxCap) size = Math.min(size, maxCap / metric(sp.num(100)).cap);
  const uSpec = (s) => (/^[%‰]$/.test(unit) ? { ...sp.num(s * 0.5), spacing: 0 } : sp.sans(Math.max(34, s * 0.16), 600));
  const gapK = /^[%‰]$/.test(unit) ? 0.02 : 0.07, total = (s) => numW(ctx, n.text, sp.num(s)) + (unit ? s * gapK + measure(ctx, unit, uSpec(s)) : 0);
  for (let i = 0; i < 4; i++) { const w = total(size); if (w > maxW) size *= (maxW / w) * 0.995; }
  if (size < base * 0.22 && REPORT) REPORT.push(`the number ${n.text}${unit ? " " + unit : ""} (${what}) is too wide`);
  const spec = sp.num(size);
  return { spec, unitSpec: uSpec(size), gapK, w: total(size), cap: size * metric(spec).cap };
}
function drawSized(ctx, z, n, unit, x, baseline, k, { color, unitColor, align = "left" } = {}) {
  const str = shown(n, k);
  const fullW = z.w, x0 = align === "right" ? x - fullW : align === "center" ? x - fullW / 2 : x;
  const w = drawNum(ctx, str, x0, baseline, z.spec, { color });
  if (unit) text(ctx, unit, x0 + numW(ctx, n.text, z.spec) + z.spec.size * z.gapK, baseline, z.unitSpec, { color: unitColor, alpha: clamp(k * 1.4 - 0.3) });
  return w;
}

// ---- layers and textures ----
const LAYERS = {};
function layer(key, w, h) {
  let c = LAYERS[key];
  if (!c || c.width !== w || c.height !== h) { c = LAYERS[key] = document.createElement("canvas"); c.width = w; c.height = h; }
  const x = c.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, w, h); x.globalAlpha = 1; x.globalCompositeOperation = "source-over";
  return [c, x];
}
const CACHE = {};
function noiseTile(seed, size = 256, cell = 1) {
  return (CACHE[`n${seed}-${size}-${cell}`] ??= (() => {
    const c = document.createElement("canvas"); c.width = c.height = size;
    const g = c.getContext("2d"), r = rng(seed);
    for (let y = 0; y < size; y += cell) for (let x = 0; x < size; x += cell) { const v = Math.floor(r() * 255); g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, cell, cell); }
    return c;
  })());
}
/** The ground of a scheme with its texture, cached per size. */
function ground(W, H, P) {
  return (CACHE[`g${W}x${H}${P.ground}`] ??= (() => {
    const c = document.createElement("canvas"); c.width = W; c.height = H;
    const g = c.getContext("2d"), r = rng(7), dark = isDark(P.ground), kind = PAL.grain;
    g.fillStyle = P.ground; g.fillRect(0, 0, W, H);
    if (kind === "paper" || kind === "riso") { // soft mottling, like pulp
      for (let i = 0; i < 70; i++) {
        const x = r() * W, y = r() * H, rad = 160 + r() * 460, a = 0.008 + r() * 0.014;
        const gr = g.createRadialGradient(x, y, 0, x, y, rad);
        const tone = r() > 0.6 ? P.ink : "#ffffff"; gr.addColorStop(0, rgba(tone, a)); gr.addColorStop(1, rgba(tone, 0));
        g.fillStyle = gr; g.fillRect(x - rad, y - rad, 2 * rad, 2 * rad);
      }
    }
    if (kind === "paper") { // fibres
      g.lineCap = "round";
      for (let i = 0; i < 420; i++) {
        const x = r() * W, y = r() * H, len = 8 + r() * 26, ang = r() * Math.PI;
        g.strokeStyle = rgba(r() > 0.5 ? P.ink : "#ffffff", 0.035 + r() * 0.04); g.lineWidth = 0.6 + r() * 0.8;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (r() - 0.5) * 6, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len); g.stroke();
      }
    }
    g.globalAlpha = kind === "riso" ? 0.09 : kind === "fine" ? 0.045 : 0.06;
    g.globalCompositeOperation = dark ? "screen" : "multiply";
    if (dark) g.globalAlpha *= 0.55;
    g.fillStyle = g.createPattern(noiseTile(11, 256, kind === "riso" ? 2 : 1), "repeat"); g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = "source-over"; g.globalAlpha = 1;
    if (kind === "fine") { // a quiet vignette for the dark premium look
      const v = g.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.3, W / 2, H * 0.5, Math.max(W, H) * 0.8);
      v.addColorStop(0, rgba(dark ? "#000000" : P.ink, 0)); v.addColorStop(1, rgba(dark ? "#000000" : P.ink, dark ? 0.35 : 0.06));
      g.fillStyle = v; g.fillRect(0, 0, W, H);
    }
    return c;
  })());
}
