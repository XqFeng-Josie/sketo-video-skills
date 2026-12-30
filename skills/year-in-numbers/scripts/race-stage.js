// The race stage: a bar chart race or a line race drawn on one canvas as a pure function of time.
// race.mjs inlines numbers.mjs, race-model.mjs, stage-base.js and this file into one page per format.
// Data: <script id="data"> with w, h, fmt, recap.zh, pal, type, race { model, title, subtitle, source, name, colorBy }.
// API: window.__race.{ ready, layout, frame, draw, probe }.
const RC = D.race, MD = RC.model, F = D.fmt, P = PAL.main, LINE = MD.chart === "line";
const WIDE = D.w > D.h, NP = MD.labels.length;
const intro = MD.timeline.intro;

// ---- static layout for this format ----
function plan() {
  const ctx = CTX, W = D.w, H = D.h, side = F.side, out = { problems: [], fonts: [] };
  REPORT = out.problems;
  const k = WIDE ? 1 : 1.12;
  // header: accent tick, title (display face), subtitle, the handle on the right
  const headTop = F.top;
  const nameSpec = { ...sp.caps(WIDE ? 22 : 26), caps: false, spacing: 0.03 };
  const titleW = W - 2 * side - (WIDE && RC.name ? measure(ctx, RC.name, nameSpec) + 40 : 0);
  const title = fit(ctx, RC.title, sp.display((WIDE ? 62 : 74) * (ZH ? 0.9 : 1)), titleW, { maxLines: WIDE ? 1 : 2, min: 0.7, what: "the title" });
  const sub = RC.subtitle ? fit(ctx, RC.subtitle, sp.sans(WIDE ? 28 : 34, 450), W - 2 * side, { maxLines: WIDE ? 1 : 2, min: 0.8, what: "the subtitle" }) : null;
  let y = headTop + (WIDE ? 0 : RC.name ? 48 : 0);
  const head = { tickY: y, titleY: y + 30 };
  y = head.titleY + blockH(title, 1.08);
  if (sub) { head.subY = y + 16; y = head.subY + blockH(sub, 1.25); }
  // group legend
  let legend = null;
  if (RC.colorBy === "group" && MD.groups) {
    const ls = sp.sans(WIDE ? 24 : 28, 500), items = [];
    let lx = side, ly = y + (WIDE ? 26 : 34);
    for (const g of MD.groups) {
      const w = 22 + 12 + measure(ctx, g.name, ls);
      if (lx + w > W - side) { lx = side; ly += ls.size * 1.6; }
      items.push({ ...g, x: lx, y: ly, w }); lx += w + 30;
    }
    legend = { items, spec: ls };
    y = ly + ls.size * 0.6;
    out.fonts.push({ what: "the legend", px: ls.size, minor: true });
  }
  const headBottom = y + (WIDE ? 34 : 40);
  const footSpec = sp.sans(WIDE ? 22 : 26, 450);
  const srcText = (ZH ? "数据来源：" : "Source: ") + RC.source;
  const source = fit(ctx, srcText, footSpec, W - 2 * side, { maxLines: 2, min: 0.85, what: "the source" });
  const footTop = H - F.bottom - blockH(source, 1.25);
  out.fonts.push({ what: "the source line", px: source.spec.size, minor: true });

  // counter (the period) and note area: a sidebar on 16:9, a band on 9:16
  const longest = MD.labels.reduce((a, l) => (numW(ctx, l, sp.num(100)) > numW(ctx, a, sp.num(100)) ? l : a), MD.labels[0]);
  const noteSpec = sp.text(WIDE ? 32 : 36);
  const hasNotes = MD.notes.length > 0;
  let chart, counter, note;
  if (WIDE) {
    const sideW = 440, sx = W - side - sideW;
    const size = Math.min(190, (sideW / numW(ctx, longest, sp.num(100))) * 100 * 0.98);
    counter = { x: W - side, y: headBottom + 40 + size * metric(sp.num(size)).cap, spec: sp.num(size), align: "right", w: sideW, x0: sx };
    counter.rule = counter.y + 34;
    note = { x: sx, y: counter.rule + 74, w: sideW, maxLines: 6, bottom: footTop - 30 };
    chart = { x0: side, x1: sx - 70, top: headBottom, bottom: footTop - 34 };
  } else {
    const size = Math.min(150, ((W - 2 * side) / numW(ctx, longest, sp.num(100))) * 100 * 0.98);
    counter = { x: side - size * 0.02, y: headBottom + size * metric(sp.num(size)).cap, spec: sp.num(size), align: "left", w: W - 2 * side, x0: side };
    counter.rule = counter.y + 30;
    // the note band is as tall as the longest note needs (up to 3 lines), so the chart keeps the rest
    const noteLines = hasNotes ? Math.max(...MD.notes.map((n) => fit(ctx, n.text, noteSpec, W - 2 * side, { maxLines: 3, min: 0.8 }).lines.length)) : 0;
    const noteH = hasNotes ? noteLines * noteSpec.size * 1.28 + 70 : 0;
    note = hasNotes ? { x: side, y: footTop - 34 - noteH + 46, w: W - 2 * side, maxLines: 3, bottom: footTop - 34 } : null;
    chart = { x0: side, x1: W - side, top: counter.rule + 56, bottom: footTop - 40 - noteH };
  }
  out.fonts.push({ what: "the period counter", px: counter.spec.size * 0.5 });
  const L = { W, H, side, head, title, sub, nameSpec, legend, source, footTop, counter, note, noteSpec, chart };
  if (LINE) planLine(L, out); else planBars(L, out);
  // what fills the main column, top to bottom, for the empty-band check
  const capC = counter.spec.size * metric(counter.spec).cap;
  out.blocks = [{ what: "the title", y0: head.tickY, y1: headBottom - (WIDE ? 34 : 40) }];
  if (!WIDE) out.blocks.push({ what: "the date counter", y0: counter.y - capC, y1: counter.rule + 34 });
  out.blocks.push({ what: "the chart", y0: chart.top, y1: LINE ? chart.py1 + 44 : chart.bottom });
  if (!WIDE && note) out.blocks.push({ what: "the note band", y0: note.y, y1: note.bottom });
  out.blocks.push({ what: "the source line", y0: footTop, y1: footTop + blockH(source, 1.25) });
  REPORT = null;
  out.problems = [...new Set(out.problems)];
  return [L, out];
}

// every entity that is ever drawn (bars: in the top list at a step; lines: all)
const SHOWN = (() => {
  if (LINE) return MD.entities.map((_, e) => e);
  const s = new Set();
  for (let i = 0; i < NP; i++) orderAt(MD, i).slice(0, MD.top).forEach((e) => s.add(e));
  for (let i = 0; i + 1 < NP; i++) orderAt(MD, i + 0.5).slice(0, MD.top).forEach((e) => s.add(e));
  return [...s];
})();
const allMax = Math.max(...MD.values.flat().filter((v) => v !== null));
const othersLabel = (n) => (ZH ? `其他（${n}）` : `Others (${n})`);

function planBars(L, out) {
  const ctx = CTX, c = L.chart, rows = MD.top + (MD.others ? 1 : 0);
  c.axisH = WIDE ? 40 : 46;
  c.y0 = c.top + c.axisH;
  // rows fill the chart; with few bars the bars stay a comfortable thickness and the rows open up
  c.rowH = (c.bottom - c.y0) / rows;
  c.barH = Math.min(c.rowH * 0.72, WIDE ? 70 : 84);
  const size = Math.min(WIDE ? 34 : 40, c.rowH * 0.44);
  c.nameSpec = sp.sans(size, 520);
  c.valSpec = { ...sp.num(size * (ARCHIVO ? 0.98 : 1.12)), spacing: 0 };
  out.fonts.push({ what: "the name labels", px: size }, { what: "the value labels", px: c.valSpec.size * 0.94 });
  // name column: as wide as the longest name, at most 34% (16:9) / 40% (9:16) of the chart
  const maxCol = (c.x1 - c.x0) * (WIDE ? 0.3 : 0.38);
  const names = SHOWN.map((e) => MD.entities[e].label).concat(MD.others ? [othersLabel(MD.entities.length)] : []);
  let col = 0;
  c.nameFits = {};
  for (const nm of names) {
    let s = c.nameSpec, w = measure(ctx, nm, s);
    if (w > maxCol) { const k = Math.max(0.8, maxCol / w); s = { ...s, size: s.size * k }; w = measure(ctx, nm, s); }
    if (w > maxCol + 0.5) out.problems.push(`the name "${nm}" is too long for the label column (${Math.round(w)} px of ${Math.round(maxCol)}); give it a shorter label: "labels": { "${nm}": "…" }`);
    c.nameFits[nm] = s; col = Math.max(col, Math.min(w, maxCol));
  }
  c.labelW = col;
  c.barX = c.x0 + col + 22;
  c.valueW = Math.max(...widestValueTexts(MD.values, MD.fmt).map((t) => numW(ctx, t, c.valSpec))) + 18;
  c.full = c.x1 - c.barX - c.valueW;
  if (c.full < (c.x1 - c.x0) * 0.35) out.problems.push(`the bars have only ${Math.round(c.full)} px; shorten the names or the number format (value.compact)`);
  c.tickSpec = sp.mono(WIDE ? 22 : 26);
  out.fonts.push({ what: "the axis labels", px: c.tickSpec.size, minor: true });
}

function planLine(L, out) {
  const ctx = CTX, c = L.chart;
  const size = WIDE ? 30 : 34;
  c.nameSpec = sp.sans(size, 520);
  c.valSpec = { ...sp.num(size * (ARCHIVO ? 0.98 : 1.1)), spacing: 0 };
  c.tickSpec = sp.mono(WIDE ? 22 : 26);
  out.fonts.push({ what: "the line labels", px: size }, { what: "the axis labels", px: c.tickSpec.size, minor: true });
  const maxText = widestValueTexts(MD.values, MD.fmt).reduce((a, t) => (numW(ctx, t, c.valSpec) > numW(ctx, a, c.valSpec) ? t : a));
  c.labelReserve = Math.min((c.x1 - c.x0) * 0.45, Math.max(...MD.entities.map((e) => measure(ctx, e.label, c.nameSpec))) + 16 + numW(ctx, maxText, c.valSpec) + 40 + (MD.entities[0]?.dash ? 36 : 0));
  for (const e of MD.entities) {
    const w = measure(ctx, e.label, c.nameSpec) + 16 + numW(ctx, maxText, c.valSpec) + 40 + (e.dash ? 36 : 0);
    if (w > (c.x1 - c.x0) * 0.45) out.problems.push(`the line label "${e.label}" is too long (${Math.round(w)} px); give it a shorter label: "labels": { "${e.name}": "…" }`);
  }
  c.yMax = niceCeil(MD.scale === "fixed" ? (MD.fixedMax ?? allMax) : allMax);
  const tickW = Math.max(...niceTicks(c.yMax).map((v) => measure(ctx, tickText(v, c.yMax, MD.fmt), c.tickSpec)));
  c.px0 = c.x0 + tickW + 22; c.px1 = c.x1 - c.labelReserve;
  c.py0 = c.top + 30; c.py1 = c.bottom - (WIDE ? 50 : 58);
  c.lineH = size * 1.3;
  if (c.py1 - c.py0 < MD.entities.length * c.lineH) out.problems.push(`${MD.entities.length} line labels don't fit the chart height; draw fewer lines (top)`);
}

// ---- scale helpers (niceStep, niceCeil, niceTicks, tickText come from race-model.mjs) ----
/** Gridlines for a moving scale: ticks of the next coarser step stay; the finer ones fade as the scale grows. */
function movingTicks(max, count = 4.2) {
  const ideal = max / count, p = 10 ** Math.floor(Math.log10(ideal)), seq = [1, 2, 5, 10, 20].map((k) => k * p);
  const i = seq.findIndex((s, j) => s <= ideal && seq[j + 1] > ideal), s1 = seq[Math.max(0, i)], s2 = seq[Math.max(0, i) + 1];
  const fade = 1 - clamp(Math.log(ideal / s1) / Math.log(s2 / s1));
  const out = [];
  for (let v = s1; v <= max * 1.0001; v += s1) { const vv = Math.round(v / s1) * s1; const major = Math.abs(vv / s2 - Math.round(vv / s2)) < 1e-6; out.push({ v: vv, a: major ? 1 : fade, step: fade > 0.01 ? s1 : s2 }); }
  return out;
}

// ---- drawing ----
let LAY = null, PLAN = null;
const PROBE = { on: false };
function box(id, x, y, w, h, moving = false, clipBottom = Infinity) {
  if (!PROBE.on) return;
  const h2 = Math.min(y + h, clipBottom) - y; // a row sliding out under the list is clipped there
  if (h2 > 4) PROBE.texts.push({ id, x, y, w, h: h2, moving });
}

function drawHeader(L, T) {
  const ctx = CTX, k = intro > 0 ? seg(T, 0, Math.min(0.9, intro)) : 1;
  ctx.fillStyle = P.accent; ctx.fillRect(L.side, L.head.tickY, 64 * E.expoOut(k), 7);
  drawLines(ctx, L.title, L.side - L.title.spec.size * 0.02, L.head.titleY, { color: P.ink, p: intro > 0 ? seg(T, 0.05, 0.8) : 1, lh: 1.08 });
  box("the title", L.side, L.head.titleY, Math.max(...L.title.lines.map((l) => measure(ctx, l, L.title.spec))), blockH(L.title, 1.08));
  if (L.sub) {
    drawLines(ctx, L.sub, L.side, L.head.subY, { color: P.muted, p: intro > 0 ? seg(T, 0.2, 1) : 1, lh: 1.25 });
    box("the subtitle", L.side, L.head.subY, Math.max(...L.sub.lines.map((l) => measure(ctx, l, L.sub.spec))), blockH(L.sub, 1.25));
  }
  if (RC.name) {
    const w = measure(ctx, RC.name, L.nameSpec), x = L.W - L.side - w, y = WIDE ? L.head.titleY + L.title.spec.size * 0.62 : L.head.tickY + 10;
    text(ctx, RC.name, x, y, L.nameSpec, { color: P.muted });
    box("the name", x, y - L.nameSpec.size * 0.8, w, L.nameSpec.size);
  }
  if (L.legend) for (const it of L.legend.items) {
    ctx.fillStyle = it.color; ctx.fillRect(it.x, it.y - L.legend.spec.size * 0.62, 22, L.legend.spec.size * 0.62);
    text(ctx, it.name, it.x + 34, it.y, L.legend.spec, { color: P.ink });
    box(`legend ${it.name}`, it.x, it.y - L.legend.spec.size * 0.8, it.w, L.legend.spec.size);
  }
  drawLines(ctx, L.source, L.side, L.footTop, { color: P.muted, lh: 1.25 });
  box("the source", L.side, L.footTop, Math.max(...L.source.lines.map((l) => measure(ctx, l, L.source.spec))), blockH(L.source, 1.25));
}

function drawCounter(L, fs, T) {
  const ctx = CTX, c = L.counter, label = fs.label;
  const w = numW(ctx, label, c.spec), x = c.align === "right" ? c.x - w : c.x;
  drawNum(ctx, label, x, c.y, c.spec, { color: P.ink, alpha: intro > 0 ? E.out3(seg(T, 0.2, 0.9)) : 1 });
  const cap = c.spec.size * metric(c.spec).cap;
  box("the period counter", x, c.y - cap, w, cap);
  // progress rule: the whole period, the part already run in the accent
  const rx = c.x0, rw = c.w, k = fs.s / (NP - 1);
  ctx.fillStyle = rgba(P.ink, 0.22); ctx.fillRect(rx, c.rule, rw, 2);
  ctx.fillStyle = P.accent; ctx.fillRect(rx, c.rule - 1, rw * k, 4);
  const ms = sp.mono(WIDE ? 20 : 24);
  text(ctx, MD.labels[0], rx, c.rule + 32, ms, { color: P.muted });
  text(ctx, MD.labels[NP - 1], rx + rw, c.rule + 32, ms, { color: P.muted, align: "right" });
}

function drawNote(L, T) {
  const ctx = CTX, n = MD.notes.find((x) => T >= x.start && T < x.end);
  if (!n || !L.note) return;
  const a = Math.min(seg(T, n.start, n.start + 0.35), 1 - seg(T, n.end - 0.35, n.end));
  if (a <= 0) return;
  const N = L.note, f = NOTEFIT[n.start];
  ctx.save(); ctx.globalAlpha *= a;
  ctx.fillStyle = P.accent; ctx.fillRect(N.x, N.y, 44, 5);
  text(ctx, n.label, N.x + 60, N.y + 9, sp.caps(WIDE ? 20 : 24), { color: P.accent });
  drawLines(ctx, f, N.x, N.y + 34, { color: P.ink, lh: 1.28, p: seg(T, n.start, n.start + 0.6) });
  ctx.restore();
  box("the note", N.x, N.y, Math.max(...f.lines.map((l) => measure(ctx, l, f.spec))), 34 + blockH(f, 1.28));
}
const NOTEFIT = {};

function drawBars(L, fs, T) {
  const ctx = CTX, c = L.chart, grow = intro > 0 ? E.out3(seg(T, 0.25, Math.max(0.3, intro - 0.05))) : 1;
  const sx = (v) => (v / fs.max) * c.full * grow;
  // gridlines and the zero line
  for (const t of movingTicks(fs.max, Math.min(5, c.full / 190))) {
    const x = c.barX + sx(t.v);
    if (x > c.barX + c.full + 1) continue;
    ctx.fillStyle = rgba(P.ink, 0.1 * t.a); ctx.fillRect(x - 0.75, c.y0 - 6, 1.5, c.bottom - c.y0 + 6);
    text(ctx, tickText(t.v, fs.max, MD.fmt, t.step), x, c.y0 - 16, c.tickSpec, { color: P.muted, align: "center", alpha: t.a * grow });
  }
  ctx.fillStyle = rgba(P.ink, 0.55); ctx.fillRect(c.barX - 1, c.y0 - 6, 2, c.bottom - c.y0 + 6);
  text(ctx, tickText(0, fs.max, MD.fmt), c.barX, c.y0 - 16, c.tickSpec, { color: P.muted, align: "center", alpha: grow });
  // bars: lowest first so a rising bar passes over
  const vis = fs.bars.filter((b) => b.pos < MD.top - 0.001).sort((a, b) => b.pos - a.pos);
  const drawn = [];
  ctx.save(); ctx.beginPath(); ctx.rect(0, c.y0, L.W, c.rowH * MD.top + 2); ctx.clip();
  for (const b of vis) {
    const ent = MD.entities[b.e], alpha = clamp(MD.top - b.pos), y = c.y0 + b.pos * c.rowH + (c.rowH - c.barH) / 2, w = sx(b.value);
    const moving = b.pos !== Math.round(b.pos);
    // mid-swap, the lower of two crossing bars lets its labels fade so the two don't print on top of each other
    const over = vis.filter((o) => o !== b && o.pos < b.pos && b.pos - o.pos < 0.9).reduce((a, o) => Math.min(a, b.pos - o.pos), 1);
    const la = over < 0.9 ? 0.12 + 0.88 * E.inOut3(clamp(over / 0.9)) : 1;
    ctx.save(); ctx.globalAlpha = alpha;
    ctx.fillStyle = ent.color; ctx.fillRect(c.barX, y, w, c.barH);
    const ns = c.nameFits[ent.label] ?? c.nameSpec, mid = y + c.barH / 2;
    const nb = mid + ns.size * 0.36, nw = measure(ctx, ent.label, ns);
    text(ctx, ent.label, c.barX - 22, nb, ns, { color: P.ink, align: "right", alpha: la });
    const vt = formatValue(b.value, MD.fmt), vb = mid + c.valSpec.size * 0.36, vw = numW(ctx, vt, c.valSpec);
    drawNum(ctx, vt, c.barX + w + 14, vb, c.valSpec, { color: P.ink, alpha: grow * la });
    ctx.restore();
    const cap = c.valSpec.size * metric(c.valSpec).cap;
    const clipB = c.y0 + c.rowH * MD.top;
    box(`name ${ent.label}`, c.barX - 22 - nw, nb - ns.size * 0.74, nw, ns.size * 0.94, moving, clipB);
    box(`value ${ent.label}`, c.barX + w + 14, vb - cap, vw, cap + c.valSpec.size * 0.04, moving, clipB);
    drawn.push({ e: b.e, x: c.barX, w, y, h: c.barH, pos: b.pos, text: vt, alpha, color: ent.color });
  }
  ctx.restore();
  let others = null;
  if (MD.others && fs.others) {
    const y = c.y0 + MD.top * c.rowH + (c.rowH - c.barH) / 2, w = sx(fs.others.value), mid = y + c.barH / 2;
    ctx.fillStyle = mixHex(P.soft, P.mark, 0.45); ctx.fillRect(c.barX, y, w, c.barH);
    ctx.fillStyle = rgba(P.ink, 0.2); ctx.fillRect(c.barX - 40, y - (c.rowH - c.barH) / 2, c.x1 - c.barX + 40, 1.5);
    const lab = othersLabel(fs.others.count), ns = c.nameFits[othersLabel(MD.entities.length)] ?? c.nameSpec, nw = measure(ctx, lab, ns);
    text(ctx, lab, c.barX - 22, mid + ns.size * 0.36, ns, { color: P.muted, align: "right" });
    const vt = formatValue(fs.others.value, MD.fmt), vw = numW(ctx, vt, c.valSpec), cap = c.valSpec.size * metric(c.valSpec).cap;
    drawNum(ctx, vt, c.barX + w + 14, mid + c.valSpec.size * 0.36, c.valSpec, { color: P.muted, alpha: grow });
    box("name others", c.barX - 22 - nw, mid + ns.size * 0.36 - ns.size * 0.74, nw, ns.size * 0.94);
    box("value others", c.barX + w + 14, mid + c.valSpec.size * 0.36 - cap, vw, cap);
    others = { x: c.barX, w, y, h: c.barH, text: vt, color: mixHex(P.soft, P.mark, 0.45) };
  }
  return { bars: drawn, others, full: c.full, y0: c.y0, rowH: c.rowH, barH: c.barH, grow };
}

/** Time-axis labels: the first period of each year as the year when the data spans years, else evenly spaced labels; thinned until none touch. */
let XT = null;
function xTicks(c) {
  if (XT) return XT;
  const X = (s) => c.px0 + (s / (NP - 1)) * (c.px1 - c.px0), years = MD.isos.map((d) => d.slice(0, 4));
  let cand;
  if (MD.kind !== "year" && years[0] !== years[NP - 1]) cand = years.map((y, i) => (i === 0 || y !== years[i - 1] ? { i, text: y } : null)).filter(Boolean);
  else { const n = Math.min(NP, 8); cand = [...new Set(Array.from({ length: n }, (_, k) => Math.round((k * (NP - 1)) / (n - 1))))].map((i) => ({ i, text: MD.labels[i] })); }
  for (const t of cand) { t.w = measure(CTX, t.text, c.tickSpec); t.x = Math.min(Math.max(X(t.i) - t.w / 2, c.px0), c.px1 - t.w); }
  for (let step = 1; step <= cand.length; step++) {
    const pick = cand.filter((_, k) => k % step === 0);
    if (pick.every((t, k) => k === 0 || t.x > pick[k - 1].x + pick[k - 1].w + 28)) return (XT = pick);
  }
  return (XT = [cand[0]]);
}

function drawLine(L, fs, T) {
  const ctx = CTX, c = L.chart, grow = intro > 0 ? E.out3(seg(T, 0.25, Math.max(0.3, intro - 0.05))) : 1;
  const X = (s) => c.px0 + (s / (NP - 1)) * (c.px1 - c.px0), Y = (v) => c.py1 - (v / c.yMax) * (c.py1 - c.py0);
  for (const v of niceTicks(c.yMax)) {
    ctx.fillStyle = rgba(P.ink, v === 0 ? 0.55 : 0.1); ctx.fillRect(c.px0, Y(v) - (v === 0 ? 1 : 0.75), c.px1 - c.px0, v === 0 ? 2 : 1.5);
    text(ctx, tickText(v, c.yMax, MD.fmt), c.px0 - 16, Y(v) + c.tickSpec.size * 0.35, c.tickSpec, { color: P.muted, align: "right" });
  }
  for (const t of xTicks(c)) {
    ctx.fillStyle = rgba(P.ink, 0.3); ctx.fillRect(X(t.i) - 0.75, c.py1, 1.5, 10);
    text(ctx, t.text, t.x, c.py1 + 40, c.tickSpec, { color: P.muted });
    box(`axis ${t.text}`, t.x, c.py1 + 40 - c.tickSpec.size * 0.75, t.w, c.tickSpec.size * 0.95);
  }
  const s = fs.s, vals = valuesAt(MD, s), tips = [];
  ctx.save(); ctx.beginPath(); ctx.rect(c.px0 - 10, c.py0 - 20, (c.px1 - c.px0) * grow + 20, c.py1 - c.py0 + 40); ctx.clip();
  MD.entities.forEach((ent, e) => {
    ctx.strokeStyle = ent.color; ctx.lineWidth = WIDE ? 5 : 6; ctx.lineJoin = "round"; ctx.lineCap = ent.dash?.length ? "butt" : "round";
    ctx.setLineDash((ent.dash ?? []).map((v) => v * (WIDE ? 1 : 1.15)));
    ctx.beginPath(); let pen = false;
    const pts = [];
    for (let i = 0; i <= Math.floor(s); i++) pts.push([i, MD.values[i][e]]);
    if (s > Math.floor(s)) pts.push([s, vals[e]]);
    for (const [i, v] of pts) { if (v === null) { pen = false; continue; } if (!pen) { ctx.moveTo(X(i), Y(v)); pen = true; } else ctx.lineTo(X(i), Y(v)); }
    ctx.stroke();
    if (vals[e] !== null) tips.push({ e, x: X(s), y: Y(vals[e]), value: vals[e] });
  });
  ctx.restore();
  // end labels, pushed apart so they never overlap
  const lab = tips.map((t) => ({ ...t, ly: t.y })).sort((a, b) => a.ly - b.ly), gap = c.lineH;
  for (let i = 1; i < lab.length; i++) lab[i].ly = Math.max(lab[i].ly, lab[i - 1].ly + gap);
  const over = lab.length ? lab[lab.length - 1].ly - (c.py1 - 4) : 0;
  if (over > 0) { lab[lab.length - 1].ly -= over; for (let i = lab.length - 2; i >= 0; i--) lab[i].ly = Math.min(lab[i].ly, lab[i + 1].ly - gap); }
  for (const t of lab) {
    const ent = MD.entities[t.e];
    ctx.save(); ctx.globalAlpha = grow;
    ctx.fillStyle = P.ground; ctx.beginPath(); ctx.arc(t.x, t.y, 11, 0, 7); ctx.fill();
    ctx.fillStyle = ent.color; ctx.beginPath(); ctx.arc(t.x, t.y, 7.5, 0, 7); ctx.fill();
    const sw = ent.dash ? 28 : 0, lx = t.x + 22 + (sw ? sw + 8 : 0);
    if (sw) { ctx.strokeStyle = ent.color; ctx.lineWidth = 5; ctx.setLineDash(ent.dash.length ? ent.dash.map((v) => v * 0.6) : []); ctx.beginPath(); ctx.moveTo(lx - sw - 10, t.ly); ctx.lineTo(lx - 10, t.ly); ctx.stroke(); ctx.setLineDash([]); }
    if (Math.abs(t.ly - t.y) > 2) { ctx.strokeStyle = rgba(ent.color, 0.8); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(t.x + 11, t.y); ctx.lineTo(lx - (sw ? sw + 14 : 4), t.ly); ctx.stroke(); }
    const nb = t.ly + c.nameSpec.size * 0.36, nw = measure(ctx, ent.label, c.nameSpec);
    text(ctx, ent.label, lx, nb, c.nameSpec, { color: P.ink });
    const vt = formatValue(t.value, MD.fmt), vx = lx + nw + 16, vw = numW(ctx, vt, c.valSpec);
    drawNum(ctx, vt, vx, nb, c.valSpec, { color: P.muted });
    ctx.restore();
    box(`label ${ent.label}`, lx, nb - c.nameSpec.size * 0.74, vx + vw - lx, c.nameSpec.size * 0.94);
    t.text = vt;
  }
  return { tips: lab, px0: c.px0, px1: c.px1, py0: c.py0, py1: c.py1, yMax: c.yMax, grow };
}

function draw(T) {
  if (!LAY) layout();
  const ctx = CTX, L = LAY;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  ctx.drawImage(ground(L.W, L.H, P), 0, 0);
  const fs = frameState(MD, T);
  drawHeader(L, T);
  drawCounter(L, fs, T);
  drawNote(L, T);
  const geo = LINE ? drawLine(L, fs, T) : drawBars(L, fs, T);
  ctx.restore();
  return { fs, geo };
}

function layout() {
  [LAY, PLAN] = plan();
  for (const n of MD.notes) {
    REPORT = PLAN.problems;
    NOTEFIT[n.start] = LAY.note ? fit(CTX, n.text, LAY.noteSpec, LAY.note.w, { maxLines: LAY.note.maxLines, min: 0.8, what: `the note at ${n.label}` }) : null;
    REPORT = null;
    if (NOTEFIT[n.start]) PLAN.fonts.push({ what: `the note at ${n.label}`, px: NOTEFIT[n.start].spec.size });
  }
  PLAN.problems = [...new Set(PLAN.problems)];
  return PLAN;
}

let LASTPX = null;
/** Draw the frame at T; say whether it changed (holds reuse the last capture). */
function frame(T, first) {
  draw(T);
  const [c, x] = layer("probe", 240, Math.round((240 * D.h) / D.w));
  x.drawImage(canvas, 0, 0, c.width, c.height);
  const px = x.getImageData(0, 0, c.width, c.height).data;
  let same = !first && LASTPX && LASTPX.length === px.length;
  if (same) for (let k = 0; k < px.length; k++) if (px[k] !== LASTPX[k]) { same = false; break; }
  LASTPX = px;
  return !same;
}
/** Draw T and report what was drawn: geometry, value texts, a pixel at each bar's end, every text box. */
function probe(T) {
  PROBE.on = true; PROBE.texts = [];
  const { fs, geo } = draw(T);
  PROBE.on = false;
  const hexAt = (x, y) => { const d = CTX.getImageData(Math.round(x), Math.round(y), 1, 1).data; return "#" + [d[0], d[1], d[2]].map((v) => v.toString(16).padStart(2, "0")).join(""); };
  if (geo.bars) for (const b of geo.bars) if (b.w > 8) b.pixel = hexAt(b.x + b.w - 4, b.y + b.h / 2);
  if (geo.others && geo.others.w > 8) geo.others.pixel = hexAt(geo.others.x + geo.others.w - 4, geo.others.y + geo.others.h / 2);
  return { T, label: fs.label, texts: PROBE.texts, ...geo, W: D.w, H: D.h, safe: { top: F.top, bottom: D.h - F.bottom, left: F.side * 0.5, right: D.w - F.side * 0.5 } };
}

const ready = (async () => {
  const all = JSON.stringify(RC) + MD.labels.join("");
  const faces = [`500 40px "Geist"`, `500 40px "Geist Mono"`, `400 40px "Fraunces"`, `italic 400 40px "Fraunces"`, `400 40px "Instrument Serif"`, `italic 400 40px "Instrument Serif"`, `700 40px "Archivo"`, `400 40px "Newsreader"`];
  if (ZH) faces.push(`400 40px "YIN Sans SC"`, `400 40px "YIN Sans SC Black"`, `400 40px "YIN Serif SC"`, `400 40px "YIN Serif SC Bold"`);
  await Promise.all(faces.map((f) => document.fonts.load(f, all + "0123456789%“—·").catch(() => null)));
  await document.fonts.ready;
})();
window.__race = { ready, layout, frame, draw: (T) => { draw(T); return true; }, probe };
