// The race as a pure function of time: which period we're at, every entity's value (a straight
// line between periods), the order, smooth rank positions, the scale and the counter.
// Browser-safe: race.mjs inlines this file (exports stripped) into the stage page, and the
// frame checks in Node call the same functions, so what is drawn and what is checked agree.
//
// model: { labels[], entities[{ name }], values[period][entity] (null = absent), top, others,
//   tau (seconds a rank swap takes), scale: dynamic|fixed, timeline: { intro, step, outro, holds[{ at, seconds }] }, fmt }

/** Timeline pieces: [{ T0, T1, s0, s1 }]; s is the period index (fractional while moving). */
function segments(m) {
  const tl = m.timeline, n = m.values.length, out = [];
  let T = 0;
  const hold = (s, sec) => { if (sec > 0) { out.push({ T0: T, T1: T + sec, s0: s, s1: s }); T += sec; } };
  const holdAt = (i) => (tl.holds ?? []).filter((h) => h.at === i).reduce((a, h) => a + h.seconds, 0);
  hold(0, tl.intro + holdAt(0));
  for (let i = 0; i + 1 < n; i++) {
    out.push({ T0: T, T1: T + tl.step, s0: i, s1: i + 1 }); T += tl.step;
    hold(i + 1, holdAt(i + 1) + (i + 1 === n - 1 ? tl.outro : 0));
  }
  return out;
}
const SEG = new WeakMap();
const segs = (m) => { let s = SEG.get(m); if (!s) { s = segments(m); SEG.set(m, s); } return s; };
function totalSeconds(m) { const s = segs(m); return s[s.length - 1].T1; }
/** The period position at time T (seconds). */
function stepAt(m, T) {
  const ss = segs(m);
  if (T <= ss[0].T0) return ss[0].s0;
  for (const g of ss) if (T < g.T1) return g.s0 + ((g.s1 - g.s0) * (T - g.T0)) / (g.T1 - g.T0);
  return ss[ss.length - 1].s1;
}
/** When the race arrives at period i. */
function timeOf(m, i) {
  for (const g of segs(m)) if (g.s1 === i && g.s0 !== i) return g.T1;
  return 0;
}

/** Every entity's value at period position s; null when absent at either end of the step. */
function valuesAt(m, s) {
  const n = m.values.length, i = Math.min(n - 1, Math.max(0, Math.floor(s))), k = s - i;
  const a = m.values[i], b = m.values[Math.min(n - 1, i + 1)];
  return a.map((v, e) => {
    if (k <= 1e-12) return v;
    if (v === null || b[e] === null) return null;
    return v + (b[e] - v) * k;
  });
}
/** Entity indices, largest value first (ties keep entity order); absent ones left out. */
function orderAt(m, s) {
  const v = valuesAt(m, s);
  return v.map((x, e) => e).filter((e) => v[e] !== null).sort((a, b) => v[b] - v[a] || a - b);
}
/** Each entity's rank at s, capped at `top` (just below the visible list). */
function ranksAt(m, s) {
  const r = m.entities.map(() => m.top);
  orderAt(m, s).forEach((e, i) => { r[e] = Math.min(i, m.top); });
  return r;
}
const K = 33;
const W = Array.from({ length: K }, (_, k) => 0.5 - 0.5 * Math.cos((2 * Math.PI * (k + 0.5)) / K));
const WSUM = W.reduce((a, b) => a + b, 0);
/** Smooth rank positions at time T: the ranks over the last tau seconds, averaged with a Hann window. */
function positionsAt(m, T) {
  const acc = m.entities.map(() => 0);
  for (let k = 0; k < K; k++) {
    const r = ranksAt(m, stepAt(m, T - m.tau * (1 - (k + 0.5) / K)));
    for (let e = 0; e < acc.length; e++) acc[e] += W[k] * r[e];
  }
  return acc.map((a) => { const p = a / WSUM; return Math.abs(p - Math.round(p)) < 1e-9 ? Math.round(p) : p; });
}

/**
 * Everything one frame shows: { s, label, max, bars: [{ e, value, pos }], others: { value, count } | null }.
 * bars holds every entity present at s (pos ≥ top is below the list).
 */
function frameState(m, T) {
  const s = stepAt(m, T), v = valuesAt(m, s), pos = positionsAt(m, T), order = orderAt(m, s);
  const bars = v.map((value, e) => ({ e, value, pos: pos[e] })).filter((b) => b.value !== null);
  let others = null;
  if (m.others) {
    const rest = order.slice(m.top);
    others = { value: rest.reduce((a, e) => a + v[e], 0), count: rest.length };
  }
  const top = order.length ? v[order[0]] : 0;
  const max = m.scale === "fixed" ? m.fixedMax ?? Math.max(...m.values.flat().filter((x) => x !== null)) : Math.max(top, others?.value ?? 0);
  return { s, label: m.labels[Math.min(m.labels.length - 1, Math.floor(s + 1e-9))], max, bars, others };
}

const NF = {};
/** A value as written on screen: fmt { locale, decimals, compact, prefix, suffix, currency }. */
function formatValue(v, fmt = {}) {
  const key = JSON.stringify(fmt);
  const nf = (NF[key] ??= (() => {
    const o = {};
    if (fmt.currency) { o.style = "currency"; o.currency = fmt.currency; }
    if (fmt.compact) { o.notation = "compact"; o.maximumFractionDigits = fmt.decimals ?? 1; }
    else { o.minimumFractionDigits = fmt.decimals ?? 0; o.maximumFractionDigits = fmt.decimals ?? 0; }
    return new Intl.NumberFormat(fmt.locale || "en-US", o);
  })());
  return `${fmt.prefix ?? ""}${nf.format(v)}${fmt.suffix ?? ""}`;
}

// ---- axis ticks and label widths ----
const NICE = [1, 2, 2.5, 5, 10];
function niceStep(raw) { const p = 10 ** Math.floor(Math.log10(raw)); return NICE.map((k) => k * p).find((s) => s >= raw * 0.999) ?? 10 * p; }
function niceCeil(v) { const st = niceStep(v / 5); return Math.ceil(v / st - 1e-9) * st; }
function niceTicks(max) { const st = niceStep(max / 5), out = []; for (let v = 0; v <= max + st * 1e-6; v += st) out.push(Math.round(v / st) * st); return out; }
/** An axis label: compact above 10,000, with just enough decimals that neighbouring ticks (step apart) differ. */
function tickText(v, max, fmt = {}, step = niceStep(max / 5)) {
  const f = { locale: fmt.locale, prefix: fmt.prefix, suffix: fmt.suffix, currency: fmt.currency };
  const need = (unit) => { const d = step / unit; return d >= 1 - 1e-9 ? 0 : Math.min(2, Math.ceil(-Math.log10(d) - 1e-9)); };
  if (max >= 10000) {
    const unit = v >= 1e9 ? 1e9 : v >= 1e6 ? 1e6 : v >= 1e3 ? 1e3 : 1;
    return formatValue(v, { ...f, compact: true, decimals: need(unit) });
  }
  return formatValue(v, { ...f, decimals: need(1) });
}
/** Every value label the race could show, to size the room after the bars: each data value and 0.9999 × each power of ten up to the largest. */
function widestValueTexts(values, fmt) {
  const flat = values.flat().filter((v) => v !== null), max = Math.max(...flat), out = new Set(flat.map((v) => formatValue(v, fmt)));
  for (let k = 1; 10 ** k * 0.9999 <= max; k++) out.add(formatValue(10 ** k * 0.9999, fmt));
  return [...out];
}

export { niceStep, niceCeil, niceTicks, tickText, widestValueTexts, segments, stepAt, timeOf, totalSeconds, valuesAt, orderAt, ranksAt, positionsAt, frameState, formatValue };
