// sketo-shared deck 1.4.1 sha256:6159abfc37260a4eca61c90d346e6da25037d795a1b51fbf8f5a406ade38207e: copied from skills/_shared; edit there and re-sync
// Deck charts: labelled SVG bars and lines drawn only from the slide's data, with no chart library.
// The style picks the colours, font and size through opts; the engine invents no numbers, draws no
// gridlines and puts one baseline at 0 (bars grow up from it, or hang below it for negative values).
//
//   bars(data, { width, height, colors: { bar, axis, label, value?, highlight?, surface? }, unit, font, fontSize?, minPx?, highlight?, title? })
//   line(data, { width, height, colors: { line, axis, label, value?, dot?, surface? }, unit, font, fontSize?, values?: "all"|"ends", title? })
//
// data: [{ label, value }]. Returns an <svg> string for inline HTML (no xmlns needed there). Bars, the
// line and dots carry data-mark="bar|line|dot" (the export checks them at 3:1 against their ground);
// colors.surface, the colour the chart is drawn on, lifts every mark colour to 3:1 against it.

import { liftTone } from "../sketo-lint/color.mjs";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const r2 = (v) => +(+v).toFixed(2);

// Text width is estimated, not measured: about 0.58 em a character for a text face.
export const CHAR_EM = 0.58;
const textW = (t, size) => String(t).length * size * CHAR_EM;
// Keep a centred label inside the chart.
const within = (cx, w, width) => { const half = Math.min(w / 2, width / 2); return Math.min(Math.max(cx, half), width - half); };

/**
 * Fit a label into a slot `slot` px wide: one line at `size`; else two lines split at the space that
 * makes the longer line shortest (unless wrap is false, as for value labels); then a smaller size, down to `min` (70% of
 * `size` unless given). Returns { lines, size }.
 */
export function fitLabel(text, size, slot, { wrap = true, min = size * 0.7 } = {}) {
  const t = String(text ?? "");
  if (textW(t, size) <= slot) return { lines: [t], size };
  let lines = [t];
  const spaces = [...t.matchAll(/ /g)].map((m) => m.index);
  if (wrap && spaces.length) {
    // the split with the shortest longer line (ties: nearer the middle)
    const longer = (i) => Math.max(i, t.length - i - 1), mid = t.length / 2;
    const at = spaces.reduce((a, b) => (longer(b) < longer(a) || (longer(b) === longer(a) && Math.abs(b - mid) < Math.abs(a - mid)) ? b : a));
    lines = [t.slice(0, at), t.slice(at + 1)];
  }
  const longest = Math.max(...lines.map((l) => l.length));
  return { lines, size: r2(Math.max(Math.min(min, size), Math.min(size, slot / (longest * CHAR_EM)))) };
}

// Fit every label at one shared size (the smallest any label needs), so a row reads evenly. The floor
// is 70% of the style's size, or o.minPx when that is larger (a deck passes 24 so labels keep the
// minimum type); the second pass never shrinks again below it.
export function fitRow(texts, size, slot, o = {}) {
  const { minPx = 0, ...rest } = o;
  o = rest;
  const min = r2(Math.max(size * 0.7, minPx));
  const common = Math.min(...texts.map((t) => fitLabel(t, size, slot, { ...o, min }).size));
  return texts.map((t) => fitLabel(t, common, slot, { ...o, min }));
}

// The width a label may take: the spacing between centres less a gap, and no more than lets the first
// label, pushed inside the left edge, clear its neighbour.
function slotWidth(spacing, firstCx) {
  const gap = spacing * 0.06;
  return Math.max(1, Math.min(spacing - gap, (2 / 3) * (firstCx + spacing - gap)));
}

function label(cx, y, fit, width, attrs, cls) {
  const w = Math.max(...fit.lines.map((l) => textW(l, fit.size)));
  const x = r2(within(cx, w, width));
  const open = `<text x="${x}" y="${r2(y)}" text-anchor="middle" font-size="${fit.size}" ${attrs} class="${cls}">`;
  if (fit.lines.length === 1) return `${open}${esc(fit.lines[0])}</text>`;
  return `${open}${fit.lines.map((l, i) => `<tspan x="${x}" dy="${i ? "1.15em" : "0"}">${esc(l)}</tspan>`).join("")}</text>`;
}

// Units: a currency symbol goes in front ("$2.5M", "£65k"), a magnitude suffix (k, K, M, bn, B) joins the
// number with no space ("211k"), "%" is a tight suffix, and any other word follows after a space.
export const CURRENCY = ["$", "£", "€", "¥", "₹"];
export const MAGNITUDE = ["k", "K", "M", "bn", "B"];
const UNIT = new RegExp(`^([${CURRENCY.join("")}]?)(${MAGNITUDE.join("|")})?$`, "u");

/**
 * 16400 -> "16.4k", 2500000 -> "2.5M", 999999 -> "1M", 4300 -> "4,300". unit "$" -> "$2.5M", "£k" -> "£65k",
 * "k" -> "211k" (the value is already in thousands, so it is not scaled again), "%" -> "12%", any other
 * word follows: "12 buildings".
 */
export function fmt(v, unit = "") {
  const a = Math.abs(v);
  const u = String(unit ?? "").trim();
  const m = u && u !== "%" ? UNIT.exec(u) : null;
  const scaled = !(m && m[2]);
  const k = +(a / 1e3).toFixed(1);
  const s = scaled && (a >= 1e6 || (a >= 1e4 && k >= 1000)) ? `${+(a / 1e6).toFixed(2)}M` : scaled && a >= 1e4 ? `${k}k` : (+a.toFixed(2)).toLocaleString("en-US");
  const sign = v < 0 && s !== "0" ? "-" : "";
  if (!u) return `${sign}${s}`;
  if (u === "%") return `${sign}${s}%`;
  if (m) return `${sign}${m[1]}${s}${m[2] ?? ""}`;
  return `${sign}${s} ${u}`;
}

/**
 * A data mark (bar, line, dot) that keeps 3:1 against the surface it is drawn on (WCAG 1.4.11): the
 * colour lifted along its own hue, darker on a light surface and lighter on a dark one; unchanged when
 * it already reaches 3:1.
 */
export const MARK_CONTRAST = 3;
export const markTone = (fg, surface, min = MARK_CONTRAST) => liftTone(fg, surface, min).hex;
// with colors.surface, every mark colour given as #RRGGBB is lifted against it
const HEX = /^#[0-9a-f]{6}$/i;
const lifted = (colors) => {
  if (!HEX.test(colors.surface ?? "")) return colors;
  const c = { ...colors };
  for (const k of ["bar", "line", "highlight", "dot"]) if (HEX.test(c[k] ?? "")) c[k] = markTone(c[k], colors.surface);
  return c;
};

function frame(kind, opts, body) {
  const { width, height } = opts;
  const font = opts.font ? ` font-family="${esc(opts.font)}"` : "";
  return `<svg class="chart chart-${kind}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(opts.title ?? (kind === "bars" ? "Bar chart" : "Line chart"))}"${font}>${body}</svg>`;
}

function check(data, opts, kind) {
  if (!Array.isArray(data) || !data.length) throw new Error(`${kind}: data must be a non-empty array of { label, value }`);
  for (const p of data) if (!p || typeof p.value !== "number" || !Number.isFinite(p.value)) throw new Error(`${kind}: every value must be a finite number`);
  if (!(opts.width > 0 && opts.height > 0)) throw new Error(`${kind}: opts.width and opts.height are required`);
  if (!opts.colors) throw new Error(`${kind}: opts.colors is required`);
}

// The vertical scale, always including 0.
function scale(vals, top, bottom) {
  const max = Math.max(0, ...vals), min = Math.min(0, ...vals), span = max - min || 1;
  return (v) => top + ((max - v) / span) * (bottom - top);
}

export function bars(data, opts = {}) {
  check(data, opts, "bars");
  const { width, height, unit = "" } = opts;
  const colors = lifted(opts.colors);
  const fs = opts.fontSize ?? 28, vs = opts.valueSize ?? fs;
  const vals = data.map((p) => p.value);
  const neg = vals.some((v) => v < 0);
  const n = data.length, g = opts.gap ?? 0.35;
  const bw = width / (n + (n - 1) * g), spacing = bw * (1 + g);
  const slot = n === 1 ? width : slotWidth(spacing, bw / 2);
  const cats = fitRow(data.map((p) => p.label), fs, slot, { minPx: opts.minPx });
  const values = fitRow(vals.map((v) => fmt(v, unit)), vs, slot, { wrap: false, minPx: opts.minPx });
  const vsz = values[0].size, lines = Math.max(...cats.map((c) => c.lines.length));
  const top = vsz * 1.8, catPad = fs * 2.2 + (lines - 1) * cats[0].size * 1.15, negPad = neg ? vsz * 1.8 : 0;
  const bottom = height - catPad - negPad;
  const y = scale(vals, top, bottom), base = y(0);
  const valueAttrs = `font-weight="${opts.valueWeight ?? 600}" fill="${esc(colors.value ?? colors.label)}"`;
  const labelAttrs = `fill="${esc(colors.label)}"`;
  let body = "";
  data.forEach((p, i) => {
    const x = i * spacing, yv = y(p.value), cx = x + bw / 2;
    const fill = i === opts.highlight && colors.highlight ? colors.highlight : colors.bar;
    body += `<rect x="${r2(x)}" y="${r2(Math.min(yv, base))}" width="${r2(bw)}" height="${r2(Math.abs(yv - base))}" fill="${esc(fill)}" data-mark="bar"/>`;
    body += label(cx, p.value >= 0 ? yv - vsz * 0.5 : yv + vsz * 1.15, values[i], width, valueAttrs, "chart-value");
    body += label(cx, bottom + negPad + fs * 1.4, cats[i], width, labelAttrs, "chart-label");
  });
  body += `<line x1="0" y1="${r2(base)}" x2="${width}" y2="${r2(base)}" stroke="${esc(colors.axis)}" stroke-width="${opts.axisWidth ?? 2}"/>`;
  return frame("bars", opts, body);
}

/**
 * Which side of its dot each line value label takes (true: below), away from the line: below a trough,
 * below a point the line falls into or rises out of at the ends, above a peak; at a point mid-slope, on
 * the side of the gentler segment (the steeper one would cross the label). A single point: above, or
 * below when negative.
 */
export function labelSides(vals) {
  const n = vals.length;
  return vals.map((v, i) => {
    if (n === 1) return v < 0;
    const nb = [vals[i - 1], vals[i + 1]].filter((u) => u !== undefined);
    const up = nb.filter((u) => u > v), down = nb.filter((u) => u < v);
    if (!up.length) return false; // a peak, a plateau or the end of a rise: above
    if (!down.length) return true; // a trough, or the end of a fall: below
    // mid-slope: the segment towards the higher neighbour runs over the dot, the other under it
    return Math.max(...up) - v > v - Math.min(...down);
  });
}

export function line(data, opts = {}) {
  check(data, opts, "line");
  const { width, height, unit = "" } = opts;
  const colors = lifted(opts.colors);
  const fs = opts.fontSize ?? 28, vs = opts.valueSize ?? fs;
  const vals = data.map((p) => p.value);
  const neg = vals.some((v) => v < 0);
  const n = data.length, padX = opts.padX ?? Math.max(fs * 2, width * 0.04);
  const spacing = n === 1 ? width : (width - 2 * padX) / (n - 1);
  const slot = n === 1 ? width : slotWidth(spacing, padX);
  const show = opts.values ?? (n <= 6 ? "all" : "ends");
  const labelled = (i) => show === "all" || i === 0 || i === n - 1;
  const cats = fitRow(data.map((p) => p.label), fs, slot, { minPx: opts.minPx });
  // value labels sit at different heights along the line; shown ones share one size fitted to the slot
  const values = fitRow(vals.map((v) => fmt(v, unit)), vs, show === "all" ? slot : Infinity, { wrap: false, minPx: opts.minPx });
  const vsz = values[0].size, lines = Math.max(...cats.map((c) => c.lines.length));
  const below = labelSides(vals);
  const top = vsz * 1.8, catPad = fs * 2.2 + (lines - 1) * cats[0].size * 1.15;
  const x = (i) => (n === 1 ? width / 2 : padX + i * spacing);
  const clear = (opts.lineWidth ?? 4) / 2 + 3;
  // a label's baseline on its side of the dot, pushed off far enough that the segment on that side (the
  // part under the label's width) passes it; a label set below a point near the baseline goes under the axis
  const placeAt = (yy) => vals.map((v, i) => {
    if (!labelled(i)) return null;
    const py = yy(v), px = x(i), w = textW(values[i].lines[0], values[i].size), cx = within(px, w, width);
    let need = 0;
    for (const j of [i - 1, i + 1]) {
      if (j < 0 || j >= n) continue;
      const dy = yy(vals[j]) - py; // > 0: the neighbour is drawn lower
      if (below[i] ? dy <= 0 : dy >= 0) continue;
      const dx = Math.min(spacing, j > i ? cx + w / 2 - px : px - (cx - w / 2));
      if (dx > 0) need = Math.max(need, (Math.abs(dy) / spacing) * dx + clear);
    }
    // the dot itself is cleared too; below, the label's capitals start 0.72 em under its baseline, so 1.42 em
    // below the dot leaves the same gap as 0.7 em above it
    const dot = (opts.dot ?? 7) + clear;
    if (!below[i]) return py - Math.max(vsz * 0.7, need + vsz * 0.2, dot + vsz * 0.2);
    let b = py + Math.max(vsz * 1.42, need + vsz * 0.78, dot + vsz * 0.78);
    const z = yy(0);
    if (v >= 0 && b + vsz * 0.2 > z - clear) b = Math.max(b, z + clear + vsz * 0.78);
    return b;
  });
  // room under the baseline for negative values, or for a label set under the axis
  const zero = scale(vals, top, height - catPad);
  const under = placeAt(zero).some((b, i) => b !== null && below[i] && vals[i] >= 0 && b + vsz * 0.2 > zero(0) - clear);
  const negPad = neg || under ? vsz * 1.8 : 0;
  const bottom = height - catPad - negPad;
  const y = scale(vals, top, bottom), base = y(0);
  const at = placeAt(y);
  const pts = data.map((p, i) => [r2(x(i)), r2(y(p.value))]);
  const stroke = colors.line ?? colors.bar;
  const valueAttrs = `font-weight="${opts.valueWeight ?? 600}" fill="${esc(colors.value ?? colors.label)}"`;
  const labelAttrs = `fill="${esc(colors.label)}"`;
  let body = `<line x1="0" y1="${r2(base)}" x2="${width}" y2="${r2(base)}" stroke="${esc(colors.axis)}" stroke-width="${opts.axisWidth ?? 2}"/>`;
  body += `<polyline points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${esc(stroke)}" stroke-width="${opts.lineWidth ?? 4}" stroke-linejoin="round" stroke-linecap="round" data-mark="line"/>`;
  data.forEach((p, i) => {
    const [px, py] = pts[i];
    body += `<circle cx="${px}" cy="${py}" r="${opts.dot ?? 7}" fill="${esc(colors.dot ?? stroke)}" data-mark="dot"/>`;
    if (labelled(i)) body += label(px, at[i], values[i], width, valueAttrs, "chart-value");
    body += label(px, bottom + negPad + fs * 1.4, cats[i], width, labelAttrs, "chart-label");
  });
  return frame("line", opts, body);
}
