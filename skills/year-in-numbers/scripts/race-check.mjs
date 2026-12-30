// Checks on what the stage actually drew, against values worked out here from the data on their
// own (straight-line interpolation and a plain sort, written separately from race-model.mjs), plus
// label collisions, phone-size readability and the encoded video's size and length.
import { stepAt } from "./race-model.mjs";
import { formatValue } from "./race-model.mjs";
import { PHONE_PX, PHONE_PX_MINOR } from "./race-spec.mjs";

const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
function lerpRow(values, s) {
  const i = Math.floor(s), k = s - i, a = values[i], b = values[i + 1] ?? a;
  return a.map((v, e) => (k === 0 ? v : v === null || b[e] === null ? null : v * (1 - k) + b[e] * k));
}
function sortDesc(vals) {
  const idx = [];
  for (let e = 0; e < vals.length; e++) if (vals[e] !== null) idx.push(e);
  return idx.sort((a, b) => (vals[b] === vals[a] ? a - b : vals[b] - vals[a]));
}

/** What frame T should show, from the data alone. */
export function expectedAt(m, T) {
  const s = stepAt(m, T), values = lerpRow(m.values, s), order = sortDesc(values);
  const rest = order.slice(m.top), othersValue = rest.reduce((a, e) => a + values[e], 0);
  const top = order.length ? values[order[0]] : 0;
  const max = m.scale === "fixed" ? (m.fixedMax ?? Math.max(...m.values.flat().filter((v) => v !== null))) : Math.max(top, m.others ? othersValue : 0);
  // rank range over the swap window [T - tau, T]
  const lo = m.entities.map(() => Infinity), hi = m.entities.map(() => -Infinity);
  for (let k = 0; k <= 48; k++) {
    const o = sortDesc(lerpRow(m.values, stepAt(m, T - (m.tau * k) / 48)));
    const r = m.entities.map(() => m.top);
    o.forEach((e, i) => { r[e] = Math.min(i, m.top); });
    r.forEach((v, e) => { lo[e] = Math.min(lo[e], v); hi[e] = Math.max(hi[e], v); });
  }
  const settledRank = lo.map((v, e) => (v === hi[e] ? v : null));
  const visible = order.filter((e) => order.indexOf(e) < m.top);
  return { s, values, order, max, label: m.labels[Math.floor(s + 1e-9)], lo, hi, settledRank, visible, others: m.others ? { value: othersValue, count: rest.length } : null };
}

/** Problems in one probed bar-race frame (empty when it matches the data). */
export function checkBarsFrame(m, f) {
  const out = [], x = expectedAt(m, f.T), at = `frame at ${f.T.toFixed(2)} s (${x.label})`, name = (e) => m.entities[e].label;
  if (f.grow !== undefined && f.grow < 1) return out;
  if (f.label !== x.label) out.push(`${at}: the counter shows "${f.label}", the data says "${x.label}"`);
  const drawn = new Map(f.bars.map((b) => [b.e, b]));
  for (const e of x.visible) if (x.hi[e] < m.top && !drawn.has(e)) out.push(`${at}: ${name(e)} is in the top ${m.top} but its bar is missing`);
  const anyMoving = f.bars.some((b) => x.settledRank[b.e] === null);
  for (const b of f.bars) {
    if (x.values[b.e] === null) { out.push(`${at}: ${name(b.e)} has no value here but a bar is drawn`); continue; }
    if (x.lo[b.e] >= m.top) out.push(`${at}: ${name(b.e)} is outside the top ${m.top} but drawn`);
    const want = (x.values[b.e] / x.max) * f.full;
    if (Math.abs(b.w - want) > 0.6) out.push(`${at}: ${name(b.e)}'s bar length is ${b.w.toFixed(1)} px, the data gives ${want.toFixed(1)} px (${x.values[b.e]} of ${x.max})`);
    const text = formatValue(x.values[b.e], m.fmt);
    if (b.text !== text) out.push(`${at}: ${name(b.e)}'s value label reads "${b.text}", the data gives "${text}"`);
    const pos = (b.y - f.y0 - (f.rowH - f.barH) / 2) / f.rowH;
    if (x.settledRank[b.e] !== null) {
      if (Math.abs(pos - x.settledRank[b.e]) * f.rowH > 0.5) out.push(`${at}: ${name(b.e)} is drawn at position ${(pos + 1).toFixed(2)}, the data ranks it ${x.settledRank[b.e] + 1} (order wrong)`);
    } else if (pos < x.lo[b.e] - 0.02 || pos > x.hi[b.e] + 0.02) out.push(`${at}: ${name(b.e)} is drawn at position ${(pos + 1).toFixed(2)}, outside its ranks ${x.lo[b.e] + 1}-${x.hi[b.e] + 1} during this swap (order wrong)`);
    if (!anyMoving && b.alpha === 1 && b.pixel) {
      const d = Math.max(...rgb(b.pixel).map((v, i) => Math.abs(v - rgb(b.color)[i])));
      if (d > 28) out.push(`${at}: the pixel at the end of ${name(b.e)}'s bar is ${b.pixel}, not its colour ${b.color}`);
    }
  }
  if (x.others && m.others) {
    if (!f.others) out.push(`${at}: the others bar is missing`);
    else {
      const want = (x.others.value / x.max) * f.full, text = formatValue(x.others.value, m.fmt);
      if (Math.abs(f.others.w - want) > 0.6) out.push(`${at}: the others bar is ${f.others.w.toFixed(1)} px, the data gives ${want.toFixed(1)} px`);
      if (f.others.text !== text) out.push(`${at}: the others label reads "${f.others.text}", the data gives "${text}"`);
    }
  }
  return out;
}

/** Problems in one probed line-race frame. */
export function checkLineFrame(m, f) {
  const out = [], x = expectedAt(m, f.T), at = `frame at ${f.T.toFixed(2)} s (${x.label})`;
  if (f.grow !== undefined && f.grow < 1) return out;
  const dataMax = Math.max(...m.values.flat().filter((v) => v !== null));
  if (!(f.yMax >= dataMax - 1e-9) || f.yMax > dataMax * 1.6) out.push(`${at}: the axis runs 0-${f.yMax} but the data reaches ${dataMax}; the scale must start at zero and hold every value`);
  if (f.label !== x.label) out.push(`${at}: the counter shows "${f.label}", the data says "${x.label}"`);
  const tips = new Map(f.tips.map((t) => [t.e, t]));
  const wantX = f.px0 + (x.s / (m.labels.length - 1)) * (f.px1 - f.px0);
  m.entities.forEach((ent, e) => {
    const v = x.values[e];
    if (v === null) return;
    const t = tips.get(e);
    if (!t) { out.push(`${at}: ${ent.label}'s line end is missing`); return; }
    const wantY = f.py1 - (v / f.yMax) * (f.py1 - f.py0);
    if (Math.abs(t.y - wantY) > 0.75) out.push(`${at}: ${ent.label}'s line ends at height ${t.y.toFixed(1)}, the data gives ${wantY.toFixed(1)} (${v})`);
    if (Math.abs(t.x - wantX) > 0.75) out.push(`${at}: ${ent.label}'s line ends at x ${t.x.toFixed(1)}, the time gives ${wantX.toFixed(1)}`);
    const text = formatValue(v, m.fmt);
    if (t.text !== undefined && t.text !== text) out.push(`${at}: ${ent.label}'s value label reads "${t.text}", the data gives "${text}"`);
  });
  return out;
}

/** Text boxes that overlap (two rows passing each other mid-swap are allowed) or leave the safe area. */
export function collisions(boxes, safe, at = "") {
  const out = [], pre = at ? `${at}: ` : "";
  for (let i = 0; i < boxes.length; i++) {
    const a = boxes[i];
    if (a.x < safe.left - 0.5 || a.x + a.w > safe.right + 0.5 || a.y < safe.top - 0.5 || a.y + a.h > safe.bottom + 0.5) out.push(`${pre}${a.id} runs past the edge of the safe area`);
    for (let j = i + 1; j < boxes.length; j++) {
      const b = boxes[j];
      if (a.moving && b.moving) continue;
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 1 && oy > 1) out.push(`${pre}${a.id} overlaps ${b.id}`);
    }
  }
  return out;
}

/** Text smaller than PHONE_PX points (PHONE_PX_MINOR for axis, source and legend) on a phone showing the video full width. */
export function readability(fonts, fmt) {
  const k = fmt.phone / fmt.w;
  return fonts.filter((f) => f.px * k < (f.minor ? PHONE_PX_MINOR : PHONE_PX) - 1e-6).map((f) => {
    const need = f.minor ? PHONE_PX_MINOR : PHONE_PX;
    return `${f.what} are ${Math.round(f.px)} px, about ${(f.px * k).toFixed(1)} pt at ${fmt.label} on a phone; they need ${Math.ceil(need / k)} px (${need} pt). Show fewer bars (top) or shorter text`;
  });
}

/** The encoded file: H.264, exact size, length within a frame (+50 ms). */
export function checkVideo(probe, { w, h, seconds, fps, name }) {
  const out = [], v = probe.streams?.find((s) => s.codec_type === "video");
  if (!v) return [`${name} has no video stream`];
  if (v.codec_name !== "h264") out.push(`${name} is ${v.codec_name}, not H.264`);
  if (v.width !== w || v.height !== h) out.push(`${name} is ${v.width}×${v.height}, not ${w}×${h}`);
  const d = Number(probe.format?.duration);
  if (!(Math.abs(d - seconds) <= 1 / fps + 0.05)) out.push(`${name} runs ${d} s, not ${seconds.toFixed(2)} s`);
  return out;
}

/** Empty horizontal bands between the blocks of the main column taller than `max` px (a half-empty frame). */
export function emptyBands(blocks, max, at = "") {
  const b = [...blocks].sort((x, y) => x.y0 - y.y0), out = [];
  for (let i = 1; i < b.length; i++) {
    const gap = b[i].y0 - Math.max(...b.slice(0, i).map((x) => x.y1));
    if (gap > max) out.push(`${at ? at + ": " : ""}a ${Math.round(gap)} px empty band between ${b[i - 1].what} and ${b[i].what} (at most ${Math.round(max)} px)`);
  }
  return out;
}
