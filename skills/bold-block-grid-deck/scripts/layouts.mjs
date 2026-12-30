// The layouts of bold-block-grid-deck: every slide is a 12 x 6 block grid of panels (paper, ink and one
// field of the accent colour) on thick rules, with a foot band (footnote or running head, footer, page)
// and, in reading density, a body band. Type sizes are fitted to each panel from the text's length, so
// the longest text the schema allows still fits without overflow.
import { DeckError } from "./deck/build.mjs";
import { wrapLines as wrapWidth, wrapContact, symbolWidth } from "./deck/measure.mjs";
import { DISPLAY } from "./palettes.mjs";
import { arrow, hatch, quilt, quotes, stamp, ticks } from "./ornaments.mjs";

// ---------------------------------------------------------------- geometry (px at 1920 x 1080)

const INNER_W = 1920 - 2 * 40 - 2 * 10; // 1820: the grid inside the frame and its outer rule
const GAP = 10;
const COL = (INNER_W - 11 * GAP) / 12;
const FOOT = 76, BODY = 140;

const hasBody = (s, ctx) => !!(s.body && ctx.theme.density === "reading");
const mainH = (s, ctx) => 1080 - 80 - 20 - FOOT - GAP - (hasBody(s, ctx) ? BODY + GAP : 0);
const W = (cols) => cols * COL + (cols - 1) * GAP;
const H = (rows, s, ctx) => rows * ((mainH(s, ctx) - 5 * GAP) / 6) + (rows - 1) * GAP;
const PX = 32, PY = 28;

// ---------------------------------------------------------------- fitting type

const plain = (t) => String(t ?? "").replace(/\*\*|\*/g, "");
const EM = { say: 0.49, txt: 0.5, lab: 0.62 }; // sentence-case faces, measured in Chrome (widest pairing)

/** Width in em of `text` for a face of average width `em`: a symbol counts at least at the stand-in's advance
 *  (the engine's one rule, deck/measure.mjs symbolAdvance), so ★ № ✓ never count at the average. */
const emW = (text, em, opts = {}) => symbolWidth(String(text ?? ""), { em, ...opts });

/** Lines a text wraps to at `size` px in a box `w` px wide, for a face of average width `em` (breaking where Chrome does; a run wider than the box takes more lines). */
export function wrapLines(text, size, w, em) {
  return Math.max(1, wrapWidth(plain(text), { max: w * 0.95, width: (s) => emW(s, em) * size, space: 0.28 * size, on: "split" }));
}

/** The largest size (max down to min) at which text fits w x h px in at most `lines` lines. */
export function fit(text, { w, h = Infinity, max, min = 24, em = EM.txt, lh = 1.3, lines = Infinity }) {
  for (let size = Math.round(max); size > min; size -= 1) {
    const n = wrapLines(text, size, w, em);
    if (n <= lines && n * size * lh <= h) return size;
  }
  return min;
}

const disp = (ctx) => DISPLAY[ctx.theme.fonts?.name] ?? DISPLAY.archivo; // brand faces are not used (brand-map.mjs fontNotes)
const dispEm = (ctx) => disp(ctx).em * 1.12; // headlines: a margin over the measured average
const numEm = (ctx) => disp(ctx).num;
/** Width in em of a figure in the display face (a symbol at least at the stand-in's advance). */
const numW = (ctx, t) => emW(t, numEm(ctx));

// ---------------------------------------------------------------- building blocks

const area = ([c, cs, r, rs]) => `grid-area: ${r} / ${c} / span ${rs} / span ${cs}`;
const cell = (cls, at, inner, extra = "", style = "") => {
  const st = [at ? area(at) : "", style].filter(Boolean).join("; ");
  return `<div class="cell ${cls}"${st ? ` style="${st}"` : ""}${extra}>${inner}</div>`;
};
const px = (n) => `${Math.round(n)}px`;
const fs = (n) => ` style="font-size: ${px(n)}"`;
const txtSize = (ctx, n) => Math.max(24, Math.round(n * ctx.theme.scale));

function frame(s, ctx, main) {
  const fn = s.footnote ? `<p class="fn" data-role="footnote">${ctx.esc(s.footnote)}</p>` : `<p class="run muted" data-role="footnote">${ctx.esc(ctx.deck.title ?? "")}</p>`;
  const footer = ctx.deck.footer ? cell("paper", null, `<p class="run" data-role="footnote">${ctx.esc(ctx.deck.footer)}</p>`) : "";
  const pg = `${String(ctx.index).padStart(2, "0")} / ${String(ctx.total).padStart(2, "0")}`;
  const body = hasBody(s, ctx) ? `<div class="band">${cell("paper", null, `<p class="txt">${ctx.inline(s.body)}</p>`)}</div>` : "";
  return `<div class="frame${body ? " has-body" : ""}"><div class="main">${main}</div>${body}<div class="foot">${cell("paper", null, fn)}${footer}${cell("ink", null, `<p class="pg" data-role="footnote">${pg}</p>`)}</div></div>`;
}

const kicker = (s, ctx, cls = "") => (s.kicker ? `<p class="lab ${cls}">${ctx.esc(s.kicker)}</p>` : "");
const n2 = (i) => String(i).padStart(2, "0");

// a heading panel: the slide title in display caps, sized to the panel
function head(s, ctx, cls, at, { rows = 1, cols = 12, tag = "h2", max = 80, extra = "" } = {}) {
  const w = W(at[1]) - 2 * PX, h = H(at[3], s, ctx) - 2 * 18;
  const size = fit(s.title, { w, h, max: max * ctx.theme.scale, min: 30, em: dispEm(ctx), lh: 0.98, lines: 3 });
  return cell(`${cls} end`, at, `${extra}<${tag} class="disp"${fs(size)}>${ctx.inline(s.title)}</${tag}>`, "", "padding: 18px 32px");
}

// ---------------------------------------------------------------- charts

// The engine shrinks a row of labels to fit its slot (fitLabel, then once more for the shared size), so
// the sizes are chosen here by simulating that, to keep every drawn label at 24 px or more.
const MIN_LABEL = 24.5;
function slotOf(kind, n, width, fs, gap) {
  if (n === 1) return width;
  if (kind === "bars") { const bw = width / (n + (n - 1) * gap), sp = bw * (1 + gap), g = sp * 0.06; return Math.min(sp - g, (2 / 3) * (bw / 2 + sp - g)); }
  const padX = Math.max(fs * 2, width * 0.04), sp = (width - 2 * padX) / (n - 1), g = sp * 0.06;
  return Math.min(sp - g, (2 / 3) * (padX + sp - g));
}
function rowSize(ctx, texts, fs, slot, o) {
  const common = Math.min(...texts.map((t) => ctx.chart.fitLabel(t, fs, slot, o).size));
  return Math.min(...texts.map((t) => ctx.chart.fitLabel(t, common, slot, o).size));
}
function chartSizes(kind, s, ctx, width, gap) {
  const n = s.data.length;
  for (const unit of [s.unit ?? "", ...(s.unit && s.unit !== "$" && s.unit !== "%" ? [""] : [])]) {
    for (let fs = 36; fs >= 25; fs--) {
      const slot = slotOf(kind, n, width, fs, gap);
      if (rowSize(ctx, s.data.map((d) => d.label), fs, slot) < MIN_LABEL) continue;
      const vals = s.data.map((d) => ctx.chart.fmt(d.value, unit));
      const vslot = kind === "bars" ? slot : Infinity;
      for (let vs = 42; vs >= 25; vs--) if (rowSize(ctx, vals, vs, vslot, { wrap: false }) >= MIN_LABEL) return { fs, vs, unit };
    }
  }
  return { fs: 36, vs: 40, unit: s.unit ?? "" };
}

function chart(kind, s, ctx, w, h) {
  const p = ctx.theme.palette;
  const ink = p.ink;
  // the highlighted bar and the latest point keep 3:1 against the paper panel they sit on
  const mark = ctx.chart.markTone(p.accent, p.paper ?? p.ground);
  const data = s.data;
  const hi = kind === "bars" ? data.reduce((a, d, i) => (d.value > data[a].value ? i : a), 0) : data.length - 1;
  const gap = 0.22;
  const z = chartSizes(kind, s, ctx, Math.round(w), gap);
  const opts = {
    width: Math.round(w), height: Math.round(h), unit: z.unit, font: ctx.theme.fonts.body.family, title: plain(s.title),
    fontSize: z.fs, valueSize: z.vs, valueWeight: 700, axisWidth: 8, gap, lineWidth: 12, dot: 14, values: "ends",
    colors: { bar: ink, highlight: mark, line: ink, axis: ink, label: ink, value: ink, dot: ink },
    highlight: hi,
  };
  let svg = ctx.chart[kind](data, opts);
  if (kind === "line") {
    // hard edges: mitred joins, square ends, square dots, the last point in the field colour
    svg = svg.replace(/stroke-linejoin="round" stroke-linecap="round"/, 'stroke-linejoin="miter" stroke-linecap="square"');
    let i = 0;
    svg = svg.replace(/<circle cx="([\d.-]+)" cy="([\d.-]+)" r="([\d.]+)" fill="([^"]+)" data-mark="dot"\/>/g, (m, cx, cy, r, fill) => {
      const last = i++ === data.length - 1;
      const R = last ? +r * 1.5 : +r;
      return `<rect x="${(+cx - R).toFixed(2)}" y="${(+cy - R).toFixed(2)}" width="${(2 * R).toFixed(2)}" height="${(2 * R).toFixed(2)}" fill="${last ? mark : fill}" stroke="${ink}" stroke-width="${last ? 6 : 0}" data-mark="dot"/>`;
    });
  }
  return { svg, hi, unitDropped: (s.unit ?? "") !== z.unit };
}

// ---------------------------------------------------------------- layouts

function title(s, ctx) {
  const em = dispEm(ctx);
  const tH = H(6, s, ctx) - 2 * PY - (s.kicker ? 60 : 0);
  const size = fit(s.title, { w: W(8) - 2 * PX, h: tH, max: 176 * ctx.theme.scale, min: 40, em, lh: 0.98, lines: 3 });
  const subW = W(4) - 2 * PX, subH = H(3, s, ctx) - 2 * PY - 90;
  const sub = s.subtitle ? `<p class="say"${fs(fit(s.subtitle, { w: subW, h: subH, max: 40 * ctx.theme.scale, min: 24, em: EM.say, lh: 1.14 }))}>${ctx.inline(s.subtitle)}</p>` : "";
  return frame(s, ctx, [
    cell("field between", [1, 8, 1, 6], `${kicker(s, ctx)}<h1 class="disp"${fs(size)}>${ctx.inline(s.title)}</h1>`),
    cell("ink center", [9, 4, 1, 3], quilt({ cols: 5, rows: 4, cell: Math.min(58, Math.floor((H(3, s, ctx) - 2 * PY) / 4)), seed: ctx.index + 3 })),
    cell("paper between", [9, 4, 4, 3], `${stamp({ size: 64 })}${sub}`),
  ].join(""));
}

function agenda(s, ctx) {
  const n = s.items.length;
  const rowH = (H(6, s, ctx) - (n - 1) * GAP) / n;
  const w = W(8) - 2 * PX - 110;
  const size = Math.min(...s.items.map((t) => fit(t, { w, h: rowH - 36, max: 60 * ctx.theme.scale, min: 24, em: dispEm(ctx), lh: 1.04, lines: 2 })));
  const items = s.items.map((t, i) => cell("paper center", null, `<div class="item" style="width: 100%; align-items: center"><span class="lab hi" style="width: 88px">${n2(i + 1)}</span><p class="disp" style="font-size: ${px(size)}; line-height: 1.04; letter-spacing: -.01em">${ctx.inline(t)}</p></div>`, ctx.step(i + 1), "padding: 14px 32px"));
  return frame(s, ctx, [
    cell("field between", [1, 4, 1, 6], `<p class="lab">Agenda · ${n2(n)} parts</p><h2 class="disp" style="font-size: ${px(Math.min(120, 120 * ctx.theme.scale))}">Agenda</h2>`),
    `<div class="nest" style="${area([5, 8, 1, 6])}; grid-template-rows: repeat(${n}, minmax(0, 1fr))">${items.join("")}</div>`,
  ].join(""));
}

function section(s, ctx) {
  const nw = W(5) - 2 * PX;
  const num = s.number ? String(s.number) : "";
  const numSize = Math.min(H(6, s, ctx) * 0.62, nw / Math.max(2 * numEm(ctx), numW(ctx, num)));
  const left = num
    ? cell("field end", [1, 5, 1, 6], `<p class="num" style="font-size: ${px(numSize)}">${ctx.esc(num)}</p>`)
    : cell("field center", [1, 5, 1, 6], quilt({ cols: 5, rows: 6, cell: 60, seed: ctx.index }));
  const tsize = fit(s.title, { w: W(7) - 2 * PX, h: H(4, s, ctx) - 2 * PY - (s.kicker ? 50 : 0), max: 112 * ctx.theme.scale, min: 40, em: dispEm(ctx), lh: 0.98, lines: 3 });
  return frame(s, ctx, [
    left,
    cell("ink between", [6, 7, 1, 4], `${kicker(s, ctx)}<h2 class="disp"${fs(tsize)}>${ctx.inline(s.title)}</h2>`),
    cell("paper bare", [6, 7, 5, 2], hatch({ w: 900, h: 300, stripe: 16, gap: 26, cls: "fill" })),
  ].join(""));
}

function statement(s, ctx) {
  const size = fit(s.text, { w: W(9) - 2 * PX, h: H(6, s, ctx) - 2 * PY - (s.kicker ? 70 : 0), max: 96 * ctx.theme.scale, min: 28, em: EM.say, lh: 1.14 });
  return frame(s, ctx, [
    cell("paper between", [1, 9, 1, 6], `${kicker(s, ctx, "hi")}<p class="say"${fs(size)}>${ctx.inline(s.text)}</p>`),
    cell("field center", [10, 3, 1, 4], quilt({ cols: 3, rows: 4, cell: Math.min(70, Math.floor((H(4, s, ctx) - 2 * PY) / 4)), seed: ctx.index + 11 })),
    cell("ink end", [10, 3, 5, 2], arrow({ size: 150 })),
  ].join(""));
}

// items in a nested grid under a heading row: n <= 3 stack as rows, more go in two columns
function itemGrid(s, ctx, items, render, { at = [1, 12, 2, 5], twoCols = 4 } = {}) {
  const n = items.length;
  const cols = n >= twoCols ? 2 : 1;
  const rows = Math.ceil(n / cols);
  const w = (W(at[1]) - (cols - 1) * GAP) / cols, h = (H(at[3], s, ctx) - (rows - 1) * GAP) / rows;
  const cells = items.map((it, i) => render(it, i, { w, h }));
  if (n % cols) cells.push(cell("ink bare", null, hatch({ w: 900, h: 400, stripe: 14, gap: 24, cls: "fill" })));
  return `<div class="nest" style="${area(at)}; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); grid-template-rows: repeat(${rows}, minmax(0, 1fr))">${cells.join("")}</div>`;
}

function bullets(s, ctx) {
  const n = s.items.length, cols = n >= 4 ? 2 : 1, rows = Math.ceil(n / cols);
  const w = (W(12) - (cols - 1) * GAP) / cols - 2 * PX - 70, h = (H(5, s, ctx) - (rows - 1) * GAP) / rows - 2 * 22;
  const size = Math.min(...s.items.map((t) => fit(t, { w, h, max: 50 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.26 })));
  return frame(s, ctx, [
    head(s, ctx, "field", [1, 12, 1, 1]),
    itemGrid(s, ctx, s.items, (t, i) => cell("paper", null, `<div class="item"><span class="lab hi">${n2(i + 1)}</span><p class="txt" style="font-size: ${px(size)}; line-height: 1.26">${ctx.inline(t)}</p></div>`, ctx.step(i + 1), "padding: 22px 32px; justify-content: center")),
  ].join(""));
}

function columns(s, ctx) {
  const n = s.items.length;
  const w = (W(12) - (n - 1) * GAP) / n - 2 * PX, h = H(5, s, ctx) - 2 * PY;
  const tsize = Math.min(...s.items.map((it) => fit(it.title, { w, h: 170, max: 60 * ctx.theme.scale, min: 26, em: dispEm(ctx), lh: 1.0, lines: 3 })));
  const tH = Math.max(...s.items.map((it) => wrapLines(it.title, tsize, w, dispEm(ctx)))) * tsize * 1.0;
  const bsize = Math.min(...s.items.map((it) => fit(it.body, { w, h: h - tH - 70, max: 40 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.3 })));
  const cells = s.items.map((it, i) => cell(i === 0 ? "field" : "paper", null,
    `<span class="lab${i ? " hi" : ""}">${n2(i + 1)}</span><h3 class="disp gap-m" style="font-size: ${px(tsize)}; line-height: 1">${ctx.inline(it.title)}</h3><p class="txt push" style="font-size: ${px(bsize)}; line-height: 1.3">${ctx.inline(it.body)}</p>`, ctx.step(i + 1)));
  return frame(s, ctx, [
    head(s, ctx, "paper", [1, 9, 1, 1]),
    cell("ink center", [10, 3, 1, 1], ticks({ w: Math.min(360, W(3) - 2 * PX), h: 54, n: 20 })),
    `<div class="nest" style="${area([1, 12, 2, 5])}; grid-template-columns: repeat(${n}, minmax(0, 1fr))">${cells.join("")}</div>`,
  ].join(""));
}

function bignumber(s, ctx) {
  const num = String(s.number);
  const w = W(8) - 2 * PX, h = H(6, s, ctx) - 2 * PY - (s.kicker ? 70 : 0);
  const size = Math.min(h * 0.95, 340 * ctx.theme.scale, w / numW(ctx, num));
  const lsize = fit(s.label, { w: W(4) - 2 * PX, h: H(4, s, ctx) - 2 * PY, max: 50 * ctx.theme.scale, min: 26, em: EM.say, lh: 1.12 });
  return frame(s, ctx, [
    cell("field between", [1, 8, 1, 6], `${kicker(s, ctx)}<p class="num" style="font-size: ${px(size)}">${ctx.esc(num)}</p>`),
    cell("ink end", [9, 4, 1, 4], `<p class="say"${fs(lsize)}>${ctx.inline(s.label)}</p>`),
    cell("paper end", [9, 4, 5, 2], ticks({ w: Math.min(520, W(4) - 2 * PX), h: 64, n: 24 })),
  ].join(""));
}

function stats(s, ctx) {
  const n = s.items.length;
  const grid = n === 4 ? [2, 2] : [n, 1];
  const top = s.title ? 2 : 1, rowsAvail = 7 - top;
  const w = (W(12) - (grid[0] - 1) * GAP) / grid[0] - 2 * PX;
  const h = (H(rowsAvail, s, ctx) - (grid[1] - 1) * GAP) / grid[1] - 2 * PY;
  const longest = Math.max(...s.items.map((it) => numW(ctx, it.value)));
  const lsize = Math.min(...s.items.map((it) => fit(it.label, { w, h: h * 0.4, max: 38 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.25 })));
  const lH = Math.max(...s.items.map((it) => wrapLines(it.label, lsize, w, EM.txt))) * lsize * 1.25;
  const vsize = Math.min(220 * ctx.theme.scale, w / longest, h - lH - 24);
  const cells = s.items.map((it, i) => cell(`${i === 0 ? "field" : "paper"} between`, null, `<p class="num" style="font-size: ${px(vsize)}">${ctx.esc(it.value)}</p><p class="txt" style="font-size: ${px(lsize)}; line-height: 1.25">${ctx.inline(it.label)}</p>`, ctx.step(i + 1)));
  return frame(s, ctx, [
    s.title ? head(s, ctx, "paper", [1, 12, 1, 1]) : "",
    `<div class="nest" style="${area([1, 12, top, rowsAvail])}; grid-template-columns: repeat(${grid[0]}, minmax(0, 1fr)); grid-template-rows: repeat(${grid[1]}, minmax(0, 1fr))">${cells.join("")}</div>`,
  ].join(""));
}

// Up to 6 points: the chart beside a tall field panel with the highest (bars) or latest (line) value.
// More points: the chart takes the full width and the value sits in a field panel in the heading row.
function plot(kind, s, ctx) {
  const wide = s.data.length > 6;
  const w = W(wide ? 12 : 9) - 2 * PX, h = H(5, s, ctx) - 2 * PY - 44;
  const { svg, hi, unitDropped } = chart(kind, s, ctx, w, h);
  const d = s.data[hi];
  const val = ctx.chart.fmt(d.value, s.unit ?? "");
  const what = kind === "bars" ? "Highest" : "Latest";
  const unitLab = `<p class="lab muted">${unitDropped ? `In ${ctx.esc(s.unit)}` : `${ctx.esc(plain(s.data[0].label))} – ${ctx.esc(plain(s.data[s.data.length - 1].label))}`}</p>`;
  const chartCell = cell("paper between", wide ? [1, 12, 2, 5] : [1, 9, 2, 5], `${unitLab}${svg}`);
  if (wide) {
    const sideW = W(3) - 2 * 24 - 130;
    const vsize = Math.min(H(1, s, ctx) - 2 * 14, 72, sideW / numW(ctx, val));
    return frame(s, ctx, [
      head(s, ctx, "paper", [1, 9, 1, 1]),
      cell("field", [10, 3, 1, 1], `<p class="lab">${what}</p><p class="num" style="font-size: ${px(vsize)}">${ctx.esc(val)}</p>`, "", "padding: 14px 24px; flex-direction: row; align-items: center; justify-content: space-between; gap: 16px"),
      chartCell,
    ].join(""));
  }
  const sideW = W(3) - 2 * PX;
  const vsize = Math.min(120 * ctx.theme.scale, sideW / numW(ctx, val));
  return frame(s, ctx, [
    head(s, ctx, "paper", [1, 9, 1, 1]),
    chartCell,
    cell("field between", [10, 3, 1, 6], `<p class="lab">${what}</p><div><p class="num" style="font-size: ${px(vsize)}">${ctx.esc(val)}</p><p class="lab gap-m">${ctx.esc(d.label)}</p></div>`),
  ].join(""));
}

function timeline(s, ctx) {
  const n = s.items.length;
  const w = (W(12) - (n - 1) * GAP) / n - 2 * PX;
  const whenSize = Math.min(...s.items.map((it) => Math.min(96 * ctx.theme.scale, w / numW(ctx, it.when))));
  const h = H(5, s, ctx) - whenSize - 2 * PY - 2 * PY - GAP;
  const size = Math.min(...s.items.map((it) => fit(it.what, { w, h, max: 44 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.28 })));
  const cells = s.items.map((it, i) => {
    const last = i === n - 1;
    return `<div class="nest" style="grid-template-rows: auto minmax(0, 1fr)"${ctx.step(i + 1)}>${cell(last ? "field" : "ink", null, `<p class="num" style="font-size: ${px(whenSize)}">${ctx.esc(it.when)}</p>`)}${cell("paper", null, `<p class="txt" style="font-size: ${px(size)}; line-height: 1.28">${ctx.inline(it.what)}</p>`)}</div>`;
  });
  return frame(s, ctx, [
    head(s, ctx, "paper", [1, 12, 1, 1]),
    `<div class="nest" style="${area([1, 12, 2, 5])}; grid-template-columns: repeat(${n}, minmax(0, 1fr))">${cells.join("")}</div>`,
  ].join(""));
}

function process(s, ctx) {
  const n = s.items.length;
  const w = (W(12) - (n - 1) * GAP) / n - 2 * PX, h = H(5, s, ctx) - 2 * PY;
  const numSize = Math.min(110 * ctx.theme.scale, h * 0.2);
  const tsize = Math.min(...s.items.map((it) => fit(it.title, { w, h: 160, max: 52 * ctx.theme.scale, min: 26, em: dispEm(ctx), lh: 1.0, lines: 3 })));
  const tH = Math.max(...s.items.map((it) => wrapLines(it.title, tsize, w, dispEm(ctx)))) * tsize;
  const bsize = Math.min(...s.items.map((it) => fit(it.body, { w, h: h - numSize - tH - 50, max: 38 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.3 })));
  const cells = s.items.map((it, i) => cell(i === n - 1 ? "field" : "paper", null,
    `<p class="num" style="font-size: ${px(numSize)}">${n2(i + 1)}</p><h3 class="disp gap-m" style="font-size: ${px(tsize)}; line-height: 1">${ctx.inline(it.title)}</h3><p class="txt push" style="font-size: ${px(bsize)}; line-height: 1.3">${ctx.inline(it.body)}</p>`, ctx.step(i + 1)));
  return frame(s, ctx, [
    head(s, ctx, "paper", [1, 9, 1, 1]),
    cell("ink center", [10, 3, 1, 1], arrow({ size: Math.min(170, H(1, s, ctx) * 1.2) })),
    `<div class="nest" style="${area([1, 12, 2, 5])}; grid-template-columns: repeat(${n}, minmax(0, 1fr))">${cells.join("")}</div>`,
  ].join(""));
}

function comparison(s, ctx) {
  const w = W(6) - 2 * PX - 34, h = H(5, s, ctx) - 2 * PY - 90;
  const all = [...s.left.items, ...s.right.items];
  const count = Math.max(s.left.items.length, s.right.items.length);
  let size = 54 * ctx.theme.scale;
  for (; size > 24; size--) {
    const tall = (items) => items.reduce((a, t) => a + wrapLines(t, size, w, EM.txt) * size * 1.26, 0) + (items.length - 1) * 16;
    if (Math.max(tall(s.left.items), tall(s.right.items)) <= h) break;
  }
  void all; void count;
  const side = (c, cls, at) => cell(cls, at, `<h3 class="disp" style="font-size: ${px(Math.min(56 * ctx.theme.scale, fit(c.title, { w: W(6) - 2 * PX, max: 56, min: 30, em: dispEm(ctx), lines: 1 })))}">${ctx.inline(c.title)}</h3><ul class="ticks gap-m" style="margin-top: 36px">${c.items.map((t) => `<li class="txt" style="font-size: ${px(Math.max(24, size))}; line-height: 1.26"><span class="sq"></span>${ctx.inline(t)}</li>`).join("")}</ul>`);
  return frame(s, ctx, [
    head(s, ctx, "paper", [1, 12, 1, 1]),
    side(s.left, "paper", [1, 6, 2, 5]),
    side(s.right, "field", [7, 6, 2, 5]),
  ].join(""));
}

function quote(s, ctx) {
  const size = fit(s.text, { w: W(9) - 2 * PX, h: H(6, s, ctx) - 2 * PY - (s.who ? 70 : 0), max: 96 * ctx.theme.scale, min: 26, em: EM.say, lh: 1.16 });
  return frame(s, ctx, [
    cell("paper between", [1, 9, 1, 6], `<blockquote class="say" style="font-size: ${px(size)}; line-height: 1.16">${ctx.inline(s.text)}</blockquote>${s.who ? `<p class="lab hi gap-m">${ctx.esc(s.who)}</p>` : ""}`),
    cell("field", [10, 3, 1, 3], quotes({ size: Math.min(220, W(3) - 2 * PX) })),
    cell("ink bare", [10, 3, 4, 3], hatch({ w: 500, h: 500, stripe: 18, gap: 30, cls: "fill" })),
  ].join(""));
}

function image(s, ctx) {
  const csize = s.caption ? fit(s.caption, { w: W(4) - 2 * PX, h: H(4, s, ctx) - 2 * PY - 60, max: 40 * ctx.theme.scale, min: 24, em: EM.say, lh: 1.16 }) : 0;
  return frame(s, ctx, [
    cell("photo bare", [1, 8, 1, 6], `<img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}">`),
    cell("paper between", [9, 4, 1, 4], `<p class="lab hi">Fig. ${n2(ctx.index)}</p>${s.caption ? `<p class="say" style="font-size: ${px(csize)}; line-height: 1.16">${ctx.inline(s.caption)}</p>` : ""}`),
    cell("field center", [9, 4, 5, 2], quilt({ cols: 6, rows: 2, cell: Math.min(62, Math.floor((H(2, s, ctx) - 2 * PY) / 2)), seed: ctx.index + 5 })),
  ].join(""));
}

const initials = (name) => plain(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

function team(s, ctx) {
  const n = s.items.length;
  const cols = n <= 3 ? n : n === 4 ? 4 : 3;
  const rows = Math.ceil(n / cols);
  const top = s.title ? 2 : 1, rowsAvail = 7 - top;
  const w = (W(12) - (cols - 1) * GAP) / cols - 2 * PX;
  const h = (H(rowsAvail, s, ctx) - (rows - 1) * GAP) / rows - 2 * PY;
  const nsize = Math.min(...s.items.map((it) => fit(it.name, { w, h: 100, max: 40 * ctx.theme.scale, min: 26, em: dispEm(ctx), lh: 1, lines: 2 })));
  const rsize = Math.min(...s.items.map((it) => fit(it.role, { w, h: 70, max: 28 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.25, lines: 2 })));
  const textH = 2 * nsize + 2 * rsize * 1.25 + 24;
  const face = Math.max(60, Math.min(w, h - textH - 16));
  const cells = s.items.map((it, i) => {
    const cls = i === 0 ? "field" : "paper";
    const pic = it.photo
      ? `<img class="face" src="${ctx.img(it.photo)}" alt="" style="width: ${px(face)}">`
      : `<div class="mono-block ${i === 0 ? "ink" : "field"}" style="width: ${px(face)}"><span class="num" style="font-size: ${px(face * 0.42)}">${ctx.esc(initials(it.name))}</span></div>`;
    return cell(`${cls} between`, null, `${pic}<div><h3 class="disp" style="font-size: ${px(nsize)}; line-height: 1">${ctx.esc(it.name)}</h3><p class="txt gap-s" style="font-size: ${px(rsize)}; line-height: 1.25">${ctx.esc(it.role)}</p></div>`);
  });
  if (n % cols) cells.push(cell("ink bare", null, hatch({ w: 600, h: 400, stripe: 14, gap: 24, cls: "fill" })));
  return frame(s, ctx, [
    s.title ? head(s, ctx, "paper", [1, 12, 1, 1]) : "",
    `<div class="nest" style="${area([1, 12, top, rowsAvail])}; grid-template-columns: repeat(${cols}, minmax(0, 1fr)); grid-template-rows: repeat(${rows}, minmax(0, 1fr))">${cells.join("")}</div>`,
  ].join(""));
}

function closing(s, ctx) {
  // the contact is a 24 px tracked label (ctx.contact: broken only after @ / , never at a hyphen or a dot);
  // two lines at most, else the build fails naming the slide
  const cw = W(7) - 2 * PX;
  const cLines = s.contact ? wrapContact(String(s.contact), { max: cw * 0.95, width: (t) => emW(t, EM.lab, { upper: true, tracking: 0.1 }) * 24, space: 0.62 * 24, on: "fail" }) : 0;
  if (cLines > 2) throw new DeckError(`slide ${ctx.index}: closing: the contact "${s.contact}" does not fit two lines of its ${Math.round(cw)} px cell at 24 px; shorten it`);
  const size = fit(s.title, { w: W(12) - 2 * PX, h: H(4, s, ctx) - 2 * PY - 80, max: 190 * ctx.theme.scale, min: 40, em: dispEm(ctx), lh: 0.98, lines: 3 });
  const subSize = s.subtitle ? fit(s.subtitle, { w: W(7) - 2 * PX, h: H(2, s, ctx) - 2 * PY - (s.contact ? 70 : 0), max: 40 * ctx.theme.scale, min: 24, em: EM.say, lh: 1.12 }) : 0;
  return frame(s, ctx, [
    cell("field between", [1, 12, 1, 4], `${stamp({ size: 56 })}<h1 class="disp"${fs(size)}>${ctx.inline(s.title)}</h1>`),
    cell("paper between", [1, 7, 5, 2], `${s.subtitle ? `<p class="say" style="font-size: ${px(subSize)}">${ctx.inline(s.subtitle)}</p>` : ""}${s.contact ? `<p class="lab${s.subtitle ? "" : " push"}">${ctx.contact(s.contact)}</p>` : ""}`),
    cell("ink center", [8, 5, 5, 2], quilt({ cols: 9, rows: 3, cell: Math.min(56, Math.floor((H(2, s, ctx) - 2 * PY) / 3)), seed: ctx.index + 2 })),
  ].join(""));
}

// ---------------------------------------------------------------- the signature layout: mosaic

// Mosaic limits beyond the columns fallback's: tiles are smaller than columns, so bodies are shorter.
export const MOSAIC_LIMITS = { title: 10, statement: 16, value: 8, body: [16, 24] };

// Tile areas on the 12 x 6 grid by tile count; tile 0 is the title, the "hero" is the largest other tile.
const MOSAIC = {
  3: { areas: [[1, 6, 1, 6], [7, 6, 1, 3], [7, 6, 4, 3]], hero: 1 },
  4: { areas: [[1, 4, 1, 6], [5, 8, 1, 3], [5, 4, 4, 3], [9, 4, 4, 3]], hero: 1 },
  5: { areas: [[1, 5, 1, 3], [6, 7, 1, 3], [1, 5, 4, 3], [6, 3, 4, 3], [9, 4, 4, 3]], hero: 1 },
  6: { areas: [[1, 6, 1, 2], [7, 3, 1, 3], [10, 3, 1, 3], [1, 6, 3, 4], [7, 3, 4, 3], [10, 3, 4, 3]], hero: 3 },
};

/**
 * mosaic: a block grid of 3-6 tiles. Fields: title, kicker?, items (1-4 x { title, body, value? }),
 * statement? (one short line in an ink tile). An item with a value is a number tile; the first number
 * takes the largest tile in the field colour. Falls back to columns under another style.
 */
function mosaic(s, ctx) {
  const items = Array.isArray(s.items) ? s.items : [];
  const tiles = 1 + items.length + (s.statement ? 1 : 0);
  if (tiles < 3) throw new DeckError(`slide ${ctx.index}: mosaic: at least 3 tiles (the title plus 2 items, or 1 item and a statement), got ${tiles}`);
  if (tiles > 6) throw new DeckError(`slide ${ctx.index}: mosaic: at most 6 tiles (the title, 4 items and a statement), got ${tiles}`);
  if (s.statement && plain(s.statement).split(/\s+/).length > 16) throw new DeckError(`slide ${ctx.index}: mosaic: statement at most 16 words`);
  for (const it of items) if (it?.value !== undefined && String(it.value).length > 8) throw new DeckError(`slide ${ctx.index}: mosaic: value at most 8 characters, got ${String(it.value).length}`);
  const words = (t) => plain(t).split(/\s+/).filter(Boolean).length;
  const bodyMax = MOSAIC_LIMITS.body[ctx.theme.density === "reading" ? 1 : 0];
  if (words(s.title) > MOSAIC_LIMITS.title) throw new DeckError(`slide ${ctx.index}: mosaic: title at most ${MOSAIC_LIMITS.title} words, got ${words(s.title)}`);
  items.forEach((it, j) => {
    if (words(it?.body) > bodyMax) throw new DeckError(`slide ${ctx.index}: mosaic: item ${j + 1} body at most ${bodyMax} words in a tile, got ${words(it.body)}`);
  });
  const { areas, hero } = MOSAIC[tiles];
  // order: the first item with a value goes to the hero slot, the rest keep their order
  const heroItem = items.findIndex((it) => it.value !== undefined && it.value !== "");
  const order = items.map((_, i) => i);
  const slots = areas.map((_, i) => i).filter((i) => i !== 0);
  const plan = new Map(); // slot -> { kind, item }
  if (heroItem >= 0) { plan.set(hero, { kind: "item", i: heroItem }); order.splice(order.indexOf(heroItem), 1); }
  const free = slots.filter((x) => !plan.has(x));
  if (s.statement) plan.set(free.pop(), { kind: "statement" });
  for (const x of free) if (!plan.has(x) && order.length) plan.set(x, { kind: "item", i: order.shift() });

  const dims = (a) => ({ w: W(a[1]) - 2 * PX, h: H(a[3], s, ctx) - 2 * PY });
  const t0 = dims(areas[0]);
  const fieldTitle = heroItem < 0;
  const tsize = fit(s.title, { w: t0.w, h: t0.h - 70, max: 120 * ctx.theme.scale, min: 34, em: dispEm(ctx), lh: 0.98, lines: 3 });
  const out = [cell(`${fieldTitle ? "field" : "paper"} between tile`, areas[0], `${s.kicker ? `<p class="lab${fieldTitle ? "" : " hi"}">${ctx.esc(s.kicker)}</p>` : stamp({ size: 48 })}<h2 class="disp"${fs(tsize)}>${ctx.inline(s.title)}</h2>`)];
  let step = 0;
  for (const [slot, p] of [...plan.entries()].sort((a, b) => a[0] - b[0])) {
    const a = areas[slot], d = dims(a);
    if (p.kind === "statement") {
      const size = fit(s.statement, { w: d.w, h: d.h, max: 64 * ctx.theme.scale, min: 26, em: EM.say, lh: 1.1 });
      out.push(cell("ink end tile", a, `<p class="say" style="font-size: ${px(size)}; line-height: 1.1">${ctx.inline(s.statement)}</p>`, ctx.step(++step)));
      continue;
    }
    const it = items[p.i];
    const isHero = slot === hero && p.i === heroItem;
    const cls = isHero ? "field" : "paper";
    const bsize = fit(it.body, { w: d.w, h: d.h * 0.4, max: 34 * ctx.theme.scale, min: 24, em: EM.txt, lh: 1.28 });
    const bH = wrapLines(it.body, bsize, d.w, EM.txt) * bsize * 1.28;
    if (it.value !== undefined && it.value !== "") {
      const v = String(it.value);
      const vsize = Math.min(d.h - bH - 60, (isHero ? 300 : 190) * ctx.theme.scale, d.w / numW(ctx, v));
      out.push(cell(`${cls} between tile`, a, `<p class="lab${isHero ? "" : " hi"}">${ctx.esc(plain(it.title))}</p><div><p class="num" style="font-size: ${px(vsize)}">${ctx.esc(v)}</p><p class="txt gap-m" style="font-size: ${px(bsize)}; line-height: 1.28">${ctx.inline(it.body)}</p></div>`, ctx.step(++step)));
    } else {
      const hsize = fit(it.title, { w: d.w, h: d.h - bH - 40, max: 52 * ctx.theme.scale, min: 26, em: dispEm(ctx), lh: 1, lines: 3 });
      out.push(cell(`${cls} between tile`, a, `<h3 class="disp" style="font-size: ${px(hsize)}; line-height: 1">${ctx.inline(it.title)}</h3><p class="txt" style="font-size: ${px(bsize)}; line-height: 1.28">${ctx.inline(it.body)}</p>`, ctx.step(++step)));
    }
  }
  return frame(s, ctx, out.join(""));
}

export const layouts = { title, agenda, section, statement, bullets, columns, bignumber, stats, bars: (s, ctx) => plot("bars", s, ctx), line: (s, ctx) => plot("line", s, ctx), timeline, process, comparison, quote, image, team, closing, mosaic };
