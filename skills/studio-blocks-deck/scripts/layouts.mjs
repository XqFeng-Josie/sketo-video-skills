// The layouts of studio-blocks-deck. Every slide is a composition of flat colour blocks on the ground:
// - blocks (.blk) hold no text; some bleed off the slide edge;
// - panels (.pl) are blocks that hold text: plates that clip, so text never runs out of them;
// - big type (.free) sits on the ground and may run over the edge of the "cross" block only, whose
//   colour is picked so the ink reads on it (tones.mjs). No other block is ever placed under free text.
// Geometry is in px on the 1920 x 1080 stage; type sizes are fitted from the text's length (fit.mjs).
import { DeckError } from "./deck/build.mjs";
import { disp, fitD, fitT, numSize, plain, words, wrapLines, contactLines, dEm, dEmAt, tEm } from "./fit.mjs";
import { symbolWidth } from "./deck/measure.mjs";
import { quoteMark, stackMark } from "./ornaments.mjs";
import { tones } from "./tones.mjs";

// ---------------------------------------------------------------- geometry

const X0 = 72, X1 = 1848, CW = X1 - X0;
const Y0 = 120;
const BODY_H = 150;
const hasBody = (s, ctx) => !!(s.body && ctx.theme.density === "reading");
const bottom = (s, ctx) => (hasBody(s, ctx) ? 972 - BODY_H : 972);

const px = (n) => `${Math.round(n)}px`;
const pos = (x, y, w, h) => `left: ${px(x)}; top: ${px(y)}; width: ${px(w)}${h == null ? "" : `; height: ${px(h)}`}`;
const blk = (k, x, y, w, h) => `<div class="blk k-${k}" style="${pos(x, y, w, h)}"></div>`;
const slab = (k, x, y, w, h) => `<div class="blk sh-${k}" style="${pos(x, y, w, h)}"></div>`;
const panel = (k, [x, y, w, h], inner, { pad = "32px 36px", cls = "", step = "" } = {}) =>
  `<div class="pl k-${k} ${cls}" style="${pos(x, y, w, h)}; padding: ${pad}"${step}>${inner}</div>`;
const free = ([x, y, w, h], inner, cls = "") => `<div class="free ${cls}" style="${pos(x, y, w, h)}">${inner}</div>`;
const fs = (n, lh) => ` style="font-size: ${px(n)}${lh ? `; line-height: ${lh}` : ""}"`;
const n2 = (i) => String(i).padStart(2, "0");
const sc = (ctx) => ctx.theme.scale;

// block colours: four in a fixed order, turned by the slide number so a deck does not repeat itself
const SEQ = ["a", "c", "b", "d"];
const seq = (ctx, i) => SEQ[(i + ctx.index) % 4];
// the offset slab behind a panel: the panel's own shade; behind paper, the ink (light) or the cross block (dark)
const slabOf = (ctx, k) => (k !== "p" ? k : ctx.theme.palette.dark ? "x" : "i");

function frame(s, ctx, inner) {
  const top = `<div class="sb-top"><p class="sb-run" data-role="footnote">${ctx.esc(ctx.deck.title ?? "")}</p><p class="sb-pg" data-role="footnote">${n2(ctx.index)} / ${n2(ctx.total)}</p></div>`;
  const fn = s.footnote ? `<p class="sb-fn" data-role="footnote">${ctx.esc(s.footnote)}</p>` : "<span></span>";
  const ft = ctx.deck.footer ? `<p class="sb-ft" data-role="footnote">${ctx.esc(ctx.deck.footer)}</p>` : "";
  const body = hasBody(s, ctx) ? `<p class="sb-body" style="top: ${px(bottom(s, ctx) + 30)}">${ctx.inline(s.body)}</p>` : "";
  return `${inner}${body}${top}<div class="sb-foot">${fn}${ft}</div>`;
}

const chip = (s, ctx) => (s.kicker ? `<p class="m chip">${ctx.esc(s.kicker)}</p>` : "");
const CHIP_H = 64; // the kicker chip and its gap below

/** Kicker and slide title as free type at the top of the slide; returns { html, end } (end: y below it). */
function head(s, ctx, { x = X0, y = Y0, w, max = 88, lines = 2, tag = "h2" }) {
  const k = s.kicker ? CHIP_H : 0;
  const t = fitD(ctx, s.title, { w, h: 2.2 * max * sc(ctx), max, min: 40, lines });
  const html = free([x, y, w], `${chip(s, ctx)}<${tag} class="d"${fs(t.size)}>${ctx.inline(s.title)}</${tag}>`);
  return { html, end: y + k + t.height };
}

// ---------------------------------------------------------------- title, section, statement, quote, closing

function title(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hx = 72, hy = 136 + (s.kicker ? CHIP_H : 0), hw = 1360;
  let sub = null, subTop = Y1;
  if (s.subtitle) sub = fitT(ctx, s.subtitle, { w: 1000, h: 220 * sc(ctx), max: 46, min: 26, lh: 1.24 });
  const room = (sub ? Y1 - sub.height - 48 : Y1 - 40) - hy;
  const t = fitD(ctx, s.title, { w: hw, h: Math.min(room, 640), max: 200, min: 48, lines: 3, lh: disp(ctx).lead + 0.02 });
  if (sub) subTop = hy + t.height + 48;
  const xH = Math.max(360, Math.min(Y1 - 200, 800));
  return frame(s, ctx, [
    blk("x", 1010, 0, 910, xH),
    blk(seq(ctx, 1), 1180, Y1 - 220, 290, 220),
    slab(seq(ctx, 0), 1490, Y1 - 340, 430, 360),
    blk(seq(ctx, 0), 1460, Y1 - 370, 460, 340),
    s.kicker ? free([hx, 136, 1200], chip(s, ctx)) : "",
    free([hx, hy, hw], `<h1 class="d"${fs(t.size)}>${ctx.inline(s.title)}</h1>`),
    sub ? free([hx, subTop, 1040], `<p class="t"${fs(sub.size, 1.24)}>${ctx.inline(s.subtitle)}</p>`) : "",
  ].join(""));
}

function section(s, ctx) {
  const Y1 = bottom(s, ctx);
  const num = s.number !== undefined && s.number !== "" ? String(s.number) : "";
  const parts = [blk("x", 0, 0, 760, 1080)];
  parts.push(slab(seq(ctx, 1), 1540, 150, 308, 250), blk(seq(ctx, 0), 1480, 104, 300, 230));
  const tx = num ? 860 : 420, tw = X1 - tx;
  const k = s.kicker ? CHIP_H : 0;
  const t = fitD(ctx, s.title, { w: tw, h: Y1 - 440 - k, max: num ? 132 : 170, min: 44, lines: 3 });
  const ty = Y1 - t.height - k;
  parts.push(free([tx, ty, tw], `${chip(s, ctx)}<h2 class="d"${fs(t.size)}>${ctx.inline(s.title)}</h2>`));
  if (num) {
    const size = Math.min(560 * sc(ctx), (ty - Y0 - 40) / 0.86, numSize(ctx, num, 1150));
    const w = num.length * size * 0.5;
    const x = Math.max(X0, Math.min(760 - w * 0.45, 760 - 80));
    parts.push(free([x, Y0 + 10, Math.min(1300, X1 - x)], `<p class="n"${fs(size)}>${ctx.esc(num)}</p>`));
  }
  return frame(s, ctx, parts.join(""));
}

function statement(s, ctx) {
  const Y1 = bottom(s, ctx);
  const k = s.kicker ? CHIP_H : 0;
  const w = 1330;
  const t = fitD(ctx, s.text, { w, h: Y1 - Y0 - 40 - k, max: 128, min: 34, lines: 9, lh: 1.04 });
  const xB = 104 + Math.round((Y1 - 104) * 0.62);
  return frame(s, ctx, [
    blk("x", 1180, 104, 740, xB - 104),
    slab(seq(ctx, 0), 1530, xB - 10, 318, Y1 - xB + 10),
    blk(seq(ctx, 0), 1500, xB - 40, 348, Y1 - xB + 10),
    blk(seq(ctx, 2), 1660, xB - 160, 188, 120),
    free([X0, Y0 + 20, w], `${chip(s, ctx)}<p class="d"${fs(t.size, 1.04)}>${ctx.inline(s.text)}</p>`),
  ].join(""));
}

function quote(s, ctx) {
  const Y1 = bottom(s, ctx);
  const x = 380, w = X1 - x;
  const who = s.who ? 80 : 0;
  const t = fitD(ctx, s.text, { w, h: Y1 - Y0 - 40 - who, max: 116, min: 32, lines: 10, lh: 1.08 });
  return frame(s, ctx, [
    blk("x", 0, 104, 660, Y1 - 104),
    blk(seq(ctx, 0), 0, Y1 - 210, 230, 210),
    quoteMark({ x: 96, y: Y0 + 20, size: 200 }),
    free([x, Y0 + 20, w], `<blockquote class="d"${fs(t.size, 1.08)}>${ctx.inline(s.text)}</blockquote>${s.who ? `<p class="m chip" style="margin-top: 36px">${ctx.esc(s.who)}</p>` : ""}`),
  ].join(""));
}

function closing(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hy = Y0 + 70;
  const sub = s.subtitle ? fitT(ctx, s.subtitle, { w: 1000, h: 140, max: 44, min: 26, lh: 1.2 }) : null;
  // the contact chip (24 px mono capitals, the floor) stays on one line when it fits 1100 px; else it may break
  // where ctx.contact lets it (never at a hyphen or a dot) into 2 lines; past that, a DeckError naming the slide
  const cLines = s.contact ? contactLines(s.contact, 24, 1100 - 28) : 0;
  if (cLines > 2) throw new DeckError(`slide ${ctx.index} (closing): the contact "${s.contact}" does not fit its chip in 2 lines of 1100 px at 24 px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
  const foot = (sub ? sub.height + 36 : 0) + (s.contact ? 80 : 0);
  const t = fitD(ctx, s.title, { w: 1420, h: Y1 - hy - foot - 40, max: 190, min: 48, lines: 3 });
  const subY = hy + t.height + 40;
  return frame(s, ctx, [
    blk("x", 1040, 380, 880, 700),
    slab(seq(ctx, 1), 1600, 150, 248, 200),
    blk(seq(ctx, 0), 1540, 104, 280, 210),
    blk(seq(ctx, 2), 1560, Y1 - 150, 220, 150), // right of the title's 1420 px column, so a 3-line title never reaches it
    stackMark({ x: X0, y: Y0, size: 66 }),
    free([X0, hy, 1420], `<h1 class="d"${fs(t.size)}>${ctx.inline(s.title)}</h1>`),
    sub || s.contact ? free([X0, subY, 1100], `${sub ? `<p class="t"${fs(sub.size, 1.2)}>${ctx.inline(s.subtitle)}</p>` : ""}${s.contact ? `<p class="m chip" style="margin-top: ${sub ? 36 : 0}px${cLines > 1 ? "; white-space: normal" : ""}">${ctx.contact(s.contact)}</p>` : ""}`) : "",
  ].join(""));
}

// ---------------------------------------------------------------- agenda, bullets, columns, process

function agenda(s, ctx) {
  const Y1 = bottom(s, ctx);
  const n = s.items.length, gap = 14;
  const h = (Y1 - Y0 - (n - 1) * gap) / n;
  const OFF = [0, 70, 140, 70, 0, 70];
  const x0 = 640;
  const w = X1 - x0 - 140;
  const size = Math.min(...s.items.map((t) => fitD(ctx, t, { w: w - 150, h: h - 28, max: 60, min: 28, lines: 2, lh: 1.0 }).size));
  const strips = s.items.map((t, i) => {
    const k = i % 2 ? "p" : seq(ctx, i >> 1);
    return panel(k, [x0 + OFF[i], Y0 + i * (h + gap), w, h], `<div class="row" style="align-items: center; height: 100%"><span class="n" style="font-size: ${px(Math.min(64, h * 0.6))}; width: 110px; flex: none">${n2(i + 1)}</span><p class="d"${fs(size, 1)}>${ctx.inline(t)}</p></div>`, { pad: "10px 30px", step: ctx.step(i + 1) });
  });
  const ag = Math.min(170 * sc(ctx), 380 / (6 * dEm(ctx) * 1.3));
  return frame(s, ctx, [
    blk("x", 0, 104, 560, Y1 - 104),
    ...strips,
    s.kicker ? free([X0, Y0, 480], chip(s, ctx)) : "",
    free([230, Y1 - ag * 1.05, 390], `<h2 class="d"${fs(ag, 1)}>Agenda</h2>`),
  ].join(""));
}

function bullets(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hd = head(s, ctx, { w: 1400, max: 88 });
  const n = s.items.length, cols = n >= 4 ? 2 : 1, rows = Math.ceil(n / cols), gap = 24;
  const top = hd.end + 40;
  const w = (CW - (cols - 1) * gap) / cols, h = (Y1 - top - (rows - 1) * gap) / rows;
  const tile = Math.min(110, h);
  const size = Math.min(...s.items.map((t) => fitT(ctx, t, { w: w - tile - 72, h: h - 36, max: 42, min: 24, lh: 1.26 }).size));
  const items = s.items.map((t, i) => {
    const c = Math.floor(i / rows), r = i % rows;
    const x = X0 + c * (w + gap), y = top + r * (h + gap);
    return panel("p", [x, y, w, h], `<div style="display: flex; height: 100%"><div class="k-${seq(ctx, i)}" style="width: ${px(tile)}; flex: none; display: flex; align-items: flex-start; justify-content: center; padding-top: 18px"><span class="n" style="font-size: ${px(Math.min(50, tile * 0.48))}">${n2(i + 1)}</span></div><p class="t" style="font-size: ${px(size)}; line-height: 1.26; padding: 18px 36px; align-self: center">${ctx.inline(t)}</p></div>`, { pad: "0", step: ctx.step(i + 1) });
  });
  return frame(s, ctx, [
    blk(seq(ctx, 0), 1560, 104, 288, Math.max(60, hd.end - 104 - 10)),
    hd.html,
    ...items,
  ].join(""));
}

function cards(kind, s, ctx) {
  const Y1 = bottom(s, ctx);
  const reading = ctx.theme.density === "reading";
  const hd = head(s, ctx, { w: 1400, max: 84 });
  const n = s.items.length, gap = reading ? 28 : 40, sh = 18;
  const top = hd.end + (reading ? 34 : 44);
  const w = (CW - (n - 1) * gap - sh) / n;
  // the staircase (process) and the stagger (columns) need room: speaker density only
  const stair = kind === "process" && !reading ? Math.min(40, (Y1 - top) * 0.07) : 0;
  const stagger = kind === "columns" && n > 1 && !reading ? 48 : 0;
  const minH = Y1 - top - sh - stagger - (n - 1) * stair;
  const pad = reading ? 26 : 32, iw = w - 2 * pad;
  const big = kind === "process" && !reading;
  const numH = big ? Math.min(84, minH * 0.15) : 30;
  const tt = Math.min(...s.items.map((it) => fitD(ctx, it.title, { w: iw * 0.9, h: 3 * 64, max: 62, min: 28, lines: 3, lh: 1 }).size));
  const tH = Math.max(...s.items.map((it) => wrapLines(it.title, tt, iw, dEm(ctx)))) * tt;
  const gapT = reading ? 14 : 20, gapB = reading ? 16 : 24, blh = reading ? 1.26 : 1.3;
  const bs = Math.min(...s.items.map((it) => fitT(ctx, it.body, { w: iw, h: minH - 2 * pad - numH - gapT - tH - gapB - 6, max: 44, min: 24, lh: blh }).size));
  // what is left under the longest body takes a big numeral, if there is room for one (the speaker
  // staircase already leads with one)
  const bodyH = Math.max(...s.items.map((it) => wrapLines(it.body, bs, iw, tEm(ctx)))) * bs * blh;
  const spare = minH - 2 * pad - numH - gapT - tH - gapB - bodyH;
  const numeral = !big && spare >= 110 ? Math.min(180 * sc(ctx), spare - 30) : 0;
  const parts = [];
  s.items.forEach((it, i) => {
    const last = i === n - 1;
    const k = kind === "process" ? (last ? "a" : ["p", "c", "d"][i % 3]) : i === 0 ? "p" : seq(ctx, i);
    const x = X0 + i * (w + gap);
    const y = top + (i % 2) * stagger + (n - 1 - i) * stair;
    const h = Y1 - sh - y - (kind === "columns" ? stagger - (i % 2) * stagger : 0);
    const lead = big ? `<p class="n"${fs(numH)}>${n2(i + 1)}</p>` : numeral ? "" : `<p class="m">${n2(i + 1)}</p>`;
    const tail = numeral ? `<p class="n push"${fs(numeral)}>${n2(i + 1)}</p>` : "";
    parts.push(`<div class="grp"${ctx.step(i + 1)}>${slab(slabOf(ctx, k), x + sh, y + sh, w, h)}${panel(k, [x, y, w, h], `${lead}<h3 class="d" style="font-size: ${px(tt)}; line-height: 1${lead ? `; margin-top: ${gapT}px` : ""}">${ctx.inline(it.title)}</h3><p class="t" style="font-size: ${px(bs)}; line-height: ${blh}; padding-top: ${gapB}px">${ctx.inline(it.body)}</p>${tail}`, { pad: `${pad}px` })}</div>`);
  });
  return frame(s, ctx, [hd.html, ...parts].join(""));
}

// ---------------------------------------------------------------- numbers and charts

function bignumber(s, ctx) {
  const Y1 = bottom(s, ctx);
  const num = String(s.number);
  const k = s.kicker ? CHIP_H : 0;
  const xB = Math.round(104 + (Y1 - 104) * 0.6);
  const pTop = xB - 50;
  const size = Math.min(480 * sc(ctx), numSize(ctx, num, CW - 40), (pTop - 40 - Y0 - k) / 0.86);
  const lab = fitT(ctx, s.label, { w: 788 - 80, h: Y1 - pTop - 72, max: 46, min: 26, lh: 1.18 });
  return frame(s, ctx, [
    blk("x", 640, 104, 1280, xB - 104),
    slab(seq(ctx, 0), 1080, pTop + 22, 790, Y1 - pTop - 22),
    panel(seq(ctx, 0), [1060, pTop, 788, Y1 - pTop - 18], `<p class="t"${fs(lab.size, 1.18)}>${ctx.inline(s.label)}</p>`, { pad: "36px 40px", cls: "end" }),
    free([X0, Y0, CW], `${chip(s, ctx)}<p class="n"${fs(size)}>${ctx.esc(num)}</p>`),
  ].join(""));
}

function stats(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hd = s.title ? head(s, ctx, { w: 1500, max: 80 }) : { html: s.kicker ? free([X0, Y0, 1200], chip(s, ctx)) : "", end: Y0 + (s.kicker ? CHIP_H : 0) };
  const n = s.items.length, gap = 28;
  const top = hd.end + 40;
  const w = (CW - (n - 1) * gap) / n;
  const H = Y1 - top;
  const RISE = [1, 0.84, 0.93, 0.77];
  const minH = H * Math.min(...RISE.slice(0, n));
  const iw = w - 64;
  const longest = s.items.reduce((a, it) => (String(it.value).length > String(a).length ? String(it.value) : a), "");
  const ls = Math.min(...s.items.map((it) => fitT(ctx, it.label, { w: iw, h: minH * 0.42, max: 40, min: 24, lh: 1.22 }).size));
  const lH = Math.max(...s.items.map((it) => wrapLines(it.label, ls, iw, tEm(ctx)))) * ls * 1.22;
  const vs = Math.min(230 * sc(ctx), numSize(ctx, longest, iw), (minH - lH - 100) / 0.9);
  const tiles = s.items.map((it, i) => {
    const h = H * RISE[i], x = X0 + i * (w + gap), k = i === 0 ? "a" : ["p", "c", "d", "b"][i % 4];
    return panel(k, [x, Y1 - h, w, h], `<p class="n"${fs(vs)}>${ctx.esc(it.value)}</p><p class="t"${fs(ls, 1.22)}>${ctx.inline(it.label)}</p>`, { pad: "36px 32px 30px", cls: "between", step: ctx.step(i + 1) });
  });
  return frame(s, ctx, [hd.html, ...tiles].join(""));
}

const CHAR = 0.58; // the chart engine's width estimate per character

function plot(kind, s, ctx) {
  const Y1 = bottom(s, ctx);
  const hd = head(s, ctx, { w: 1300, max: 80 });
  const top = hd.end + 40;
  const cw = 1300, ch = Y1 - top;
  const w = cw - 80, h = ch - 70 - 44;
  const n = s.data.length;
  // label slots as the engine computes them, to drop a long unit word when values would not fit
  const slot = kind === "bars" ? (w / (n + (n - 1) * 0.3)) * 1.3 * 0.94 : n === 1 ? w : ((w - 2 * Math.max(56, w * 0.04)) / (n - 1)) * 0.94;
  let unit = s.unit ?? "";
  const vals = (u) => s.data.map((d) => ctx.chart.fmt(d.value, u));
  const tooWide = (u) => (kind === "bars" ? vals(u).some((v) => symbolWidth(v, { em: CHAR }) * 24 > slot) : [vals(u)[0], vals(u)[n - 1]].some((v) => symbolWidth(v, { em: CHAR }) * 24 > 260));
  if (unit && unit !== "$" && unit !== "%" && tooWide(unit)) unit = "";
  const p = ctx.theme.palette;
  const hi = kind === "bars" ? s.data.reduce((a, d, i) => (d.value > s.data[a].value ? i : a), 0) : n - 1;
  let svg = ctx.chart[kind](s.data, {
    width: Math.round(w), height: Math.round(h), unit, font: ctx.theme.fonts.body.family, title: plain(s.title),
    fontSize: 28, valueSize: 32, valueWeight: 600, axisWidth: 6, gap: 0.3, lineWidth: 10, dot: 11, values: "ends",
    // the highlighted bar keeps 3:1 on the paper panel, whatever the accent
    colors: { bar: p.ink, highlight: ctx.chart.markTone(p.accent, tones(ctx.theme).paper), line: p.ink, axis: p.ink, label: p.ink, value: p.ink, dot: p.ink },
    highlight: hi,
  });
  if (kind === "line") svg = svg.replace(/stroke-linejoin="round" stroke-linecap="round"/, 'stroke-linejoin="miter" stroke-linecap="butt"');
  const d = s.data[hi];
  const full = ctx.chart.fmt(d.value, s.unit ?? "");
  const val = full.length <= 7 ? full : ctx.chart.fmt(d.value, s.unit === "$" || s.unit === "%" ? s.unit : "");
  const sideW = 440 - 72;
  const vsz = Math.min(150 * sc(ctx), numSize(ctx, val, sideW));
  const lsz = fitT(ctx, d.label, { w: sideW, h: 120, max: 32, min: 24, lh: 1.2 }).size;
  const note = unit !== (s.unit ?? "") ? `In ${s.unit}` : `${plain(s.data[0].label)} – ${plain(s.data[n - 1].label)}`;
  return frame(s, ctx, [
    blk("x", 1408, 0, 512, top + 60),
    hd.html,
    panel("p", [X0, top, cw, ch], `<p class="m lab">${ctx.esc(note)}</p><div style="margin-top: 26px">${svg}</div>`, { pad: "26px 40px 0" }),
    panel("a", [1408, top + 40, 440, Y1 - top - 40], `<p class="m">${kind === "bars" ? "Highest" : "Latest"}</p><div><p class="n"${fs(vsz)}>${ctx.esc(val)}</p><p class="t" style="font-size: ${px(lsz)}; line-height: 1.2; margin-top: 18px">${ctx.esc(d.label)}</p>${val !== full ? `<p class="m" style="margin-top: 10px">${ctx.esc(s.unit)}</p>` : ""}</div>`, { pad: "32px 36px", cls: "between" }),
  ].join(""));
}

// ---------------------------------------------------------------- timeline, comparison

function timeline(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hd = head(s, ctx, { w: 1500, max: 80 });
  const n = s.items.length, gap = 32, bar = 14;
  const top = hd.end + 36;
  const zig = n >= 4;
  const A = zig ? Math.ceil(n / 2) : n;
  const w = zig ? (CW - (A - 1) * gap) / (A + 0.5) : (CW - (n - 1) * gap) / n;
  const mid = zig ? Math.round((top + Y1) / 2) : top + 20;
  const hA = mid - bar / 2 - top, hB = Y1 - mid - bar / 2;
  const ph = zig ? Math.min(hA, hB) : hB;
  const iw = w - 64;
  const whenS = Math.min(...s.items.map((it) => Math.min(64 * sc(ctx), numSize(ctx, it.when, iw))));
  const ws = Math.min(...s.items.map((it) => fitT(ctx, it.what, { w: iw, h: ph - 60 - whenS - 20, max: 40, min: 24, lh: 1.26 }).size));
  const parts = [`<div class="blk k-i" style="${pos(0, mid - bar / 2, 1920, bar)}"></div>`];
  s.items.forEach((it, i) => {
    const up = zig && i % 2 === 0, j = zig ? i >> 1 : i;
    const x = X0 + j * (w + gap) + (zig && !up ? w / 2 + gap / 2 : 0);
    const y = up ? top : mid + bar / 2;
    const h = up ? hA : hB;
    const k = i === n - 1 ? "a" : ["p", "c", "d", "b"][i % 4];
    parts.push(`<div class="grp"${ctx.step(i + 1)}>${blk("i", x, up ? mid - bar / 2 - 26 : mid - bar / 2, 26, 26 + bar)}${panel(k, [x + 26, y, w - 26, h], `<p class="n"${fs(whenS)}>${ctx.esc(it.when)}</p><p class="t"${fs(ws, 1.26)}>${ctx.inline(it.what)}</p>`, { pad: "28px 30px", cls: up ? "between" : "", })}</div>`);
  });
  return frame(s, ctx, [hd.html, ...parts].join(""));
}

function comparison(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hd = head(s, ctx, { w: 1500, max: 84 });
  const top = hd.end + 40;
  const lw = 900, rx = 920, rw = X1 - rx, drop = 56;
  const side = (c, w, h) => {
    const ts = fitD(ctx, c.title, { w: w - 140, h: 140, max: 64, min: 32, lines: 2, lh: 1 });
    const iw = w - 140 - 44;
    let size = 52 * sc(ctx);
    for (; size > 24; size--) {
      const tall = c.items.reduce((a, t) => a + wrapLines(t, size, iw, tEm(ctx)) * size * 1.26, 0) + (c.items.length - 1) * 18;
      if (tall <= h - 64 - ts.height - 40) break;
    }
    return { ts, size: Math.max(24, Math.floor(size)) };
  };
  const L = side(s.left, lw, Y1 - top), R = side(s.right, rw, Y1 - top - drop);
  const size = Math.min(L.size, R.size);
  const list = (c) => `<ul style="margin-top: 36px">${c.items.map((t) => `<li class="t" style="font-size: ${px(size)}; line-height: 1.26; display: flex; gap: 22px; margin-bottom: 18px"><span style="flex: none; width: 18px; height: 18px; margin-top: ${px(size * 0.42)}; background: currentColor"></span><span>${ctx.inline(t)}</span></li>`).join("")}</ul>`;
  return frame(s, ctx, [
    hd.html,
    panel("p", [X0, top, lw, Y1 - top], `<h3 class="d"${fs(L.ts.size, 1)}>${ctx.inline(s.left.title)}</h3>${list(s.left)}`, { pad: "32px 104px 32px 40px" }),
    slab("a", rx + 18, top + drop + 18, rw - 18, Y1 - top - drop - 18),
    panel("a", [rx, top + drop, rw - 18, Y1 - top - drop - 18], `<h3 class="d"${fs(R.ts.size, 1)}>${ctx.inline(s.right.title)}</h3>${list(s.right)}`, { pad: "32px 40px" }),
  ].join(""));
}

// ---------------------------------------------------------------- image, team

function image(s, ctx) {
  const Y1 = bottom(s, ctx);
  const cap = s.caption ? fitT(ctx, s.caption, { w: 700 - 80, h: Math.min(380, Y1 - 560) - 110, max: 38, min: 24, lh: 1.22 }) : null;
  const capH = cap ? Math.min(Y1 - Y0 - 200, cap.height + 150) : 0;
  return frame(s, ctx, [
    blk("x", 1300, 0, 620, 560),
    blk(seq(ctx, 0), X0 - 30, Y0 - 30, 1120, Y1 - Y0),
    `<div class="ph" style="${pos(X0 + 16, Y0 + 16, 1120, Y1 - Y0 - 16)}"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></div>`,
    free([1300, Y0 + 20, 520], `<p class="m chip">Fig. ${n2(ctx.index)}</p>`),
    cap ? panel("p", [1100, Y1 - capH, 748, capH], `<p class="m lab">${ctx.esc(plain(s.alt ?? "") || "Caption")}</p><p class="t"${fs(cap.size, 1.22)}>${ctx.inline(s.caption)}</p>`, { pad: "32px 40px", cls: "between" }) : "",
  ].join(""));
}

const initials = (name) => plain(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");

function team(s, ctx) {
  const Y1 = bottom(s, ctx);
  const hd = s.title ? head(s, ctx, { w: 1500, max: 84 }) : { html: s.kicker ? free([X0, Y0, 1200], chip(s, ctx)) : "", end: Y0 + (s.kicker ? CHIP_H : 0) };
  const n = s.items.length;
  const cols = n <= 4 ? n : 3, rows = Math.ceil(n / cols), gap = 28;
  const top = hd.end + 40;
  const w = (CW - (cols - 1) * gap) / cols, h = (Y1 - top - (rows - 1) * gap) / rows;
  const iw = w - 56;
  const ns = Math.min(...s.items.map((it) => fitD(ctx, it.name, { w: rows > 1 ? iw - Math.min(h - 56, iw * 0.42) - 24 : iw, h: 96, max: 40, min: 26, lines: 2, lh: 1 }).size));
  const rs = Math.min(...s.items.map((it) => fitT(ctx, it.role, { w: rows > 1 ? iw - Math.min(h - 56, iw * 0.42) - 24 : iw, h: 70, max: 28, min: 24, lh: 1.22 }).size));
  const tiles = s.items.map((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = X0 + c * (w + gap), y = top + r * (h + gap);
    const k = seq(ctx, i);
    const textH = 2 * ns + 2 * rs * 1.22 + 30;
    const face = rows > 1 ? Math.min(h - 56, iw * 0.42) : Math.min(iw, h - 56 - textH);
    const pic = it.photo
      ? `<img class="face" src="${ctx.img(it.photo)}" alt="" style="width: ${px(face)}; height: ${px(face)}; flex: none">`
      : `<div class="k-${k}" style="width: ${px(face)}; height: ${px(face)}; flex: none; display: flex; align-items: flex-end; padding: 0 0 ${px(face * 0.08)} ${px(face * 0.1)}; box-sizing: border-box"><span class="n" style="font-size: ${px(face * 0.42)}">${ctx.esc(initials(it.name))}</span></div>`;
    const txt = `<div><h3 class="d"${fs(ns, 1)}>${ctx.esc(it.name)}</h3><p class="t" style="font-size: ${px(rs)}; line-height: 1.22; margin-top: 10px">${ctx.esc(it.role)}</p></div>`;
    const inner = rows > 1 ? `<div style="display: flex; gap: 24px; height: 100%; align-items: flex-end">${pic}${txt}</div>` : `${pic}${txt}`;
    return panel("p", [x, y, w, h], inner, { pad: "28px", cls: "between" });
  });
  return frame(s, ctx, [hd.html, ...tiles].join(""));
}

// ---------------------------------------------------------------- the signature layout: stacked-blocks

// Beyond the columns fallback's limits: blocks are short, so labels and lines are too.
// line: [speaker, reading]; line5: the speaker limit with 5 blocks, so lines keep 32 px at the limit
export const STACK_LIMITS = { min: 3, max: 5, title: 10, label: 4, line: [12, 18], line5: 10 };

/**
 * stacked-blocks: 3-5 offset blocks stacked like layers, each with a label and a short line.
 * Fields: title, kicker?, items (1-4 x { title, body }), extra? (one more { title, body }, so 5 blocks).
 * Falls back to columns under another style (extra is dropped there).
 */
function stackedBlocks(s, ctx) {
  const at = `slide ${ctx.index}: stacked-blocks`;
  if (!Array.isArray(s.items)) throw new DeckError(`${at}: items must be an array of { title, body } blocks`);
  if (s.extra !== undefined && (!Array.isArray(s.extra) || s.extra.length > 1)) throw new DeckError(`${at}: extra must be an array of at most 1 { title, body } block`);
  const all = [...s.items, ...(s.extra ?? [])];
  if (all.length < STACK_LIMITS.min || all.length > STACK_LIMITS.max) throw new DeckError(`${at}: ${STACK_LIMITS.min} to ${STACK_LIMITS.max} blocks (items plus extra), got ${all.length}`);
  if (words(s.title) > STACK_LIMITS.title) throw new DeckError(`${at}: title at most ${STACK_LIMITS.title} words, got ${words(s.title)}`);
  const reading = ctx.theme.density === "reading";
  const lineMax = reading ? STACK_LIMITS.line[1] : all.length === 5 ? STACK_LIMITS.line5 : STACK_LIMITS.line[0];
  all.forEach((it, j) => {
    if (!it || typeof it !== "object" || typeof it.title !== "string" || typeof it.body !== "string" || !it.title || !it.body) throw new DeckError(`${at}: block ${j + 1} needs a title and a body (text)`);
    if (words(it.title) > STACK_LIMITS.label) throw new DeckError(`${at}: block ${j + 1} label (title) at most ${STACK_LIMITS.label} words, got ${words(it.title)}`);
    if (words(it.body) > lineMax) throw new DeckError(`${at}: block ${j + 1} line (body) at most ${lineMax} words${all.length === 5 && !reading ? " with 5 blocks" : ""}, got ${words(it.body)}`);
  });
  const Y1 = bottom(s, ctx);
  const n = all.length, sh = 18;
  // a tight stack (reading density, or 5 blocks) steps less, so the lines get more width
  const tight = ctx.theme.density === "reading" || n >= 4 ? 0.5 : 1;
  const OFF = { 3: [0, 130, 50], 4: [0, 130, 50, 170], 5: [0, 130, 50, 170, 80] }[n].map((o) => Math.round(o * tight));
  const sx = 770, bw = X1 - sx - Math.round(170 * tight) - sh;
  const bh = (Y1 - Y0 - sh) / n;
  const iw = bw - 64 - 92;
  // a label above its line, or beside it: whichever keeps the smaller of the two larger
  const sizes = (side) => {
    const lw = side ? Math.round(iw * 0.38) : iw, bwT = side ? iw - lw - 28 : iw;
    const lwFit = lw * (side ? 0.86 : 0.9);
    // labels on one line when that still sets them at 36 px or more, else on two
    // a label above its line leaves room for two lines of 34 px under it
    const labMax = side ? 52 : Math.max(32, Math.min(52, (bh - 48 - 2.4 * 34 * sc(ctx)) / sc(ctx)));
    const lab = (lines) => Math.min(...all.map((it) => fitD(ctx, it.title, { w: lwFit, h: side ? bh - 36 : bh * 0.45, max: labMax, min: 28, lines, lh: 1 }).size));
    const one = lab(1), ls = one >= 36 * sc(ctx) ? one : lab(2);
    const labH = side ? 0 : Math.max(...all.map((it) => wrapLines(it.title, ls, lwFit, dEmAt(ctx, ls)))) * ls + 12;
    const bs = Math.min(...all.map((it) => fitT(ctx, it.body, { w: bwT * 0.92, h: bh - 36 - labH, max: 36, min: 24, lh: 1.2 }).size));
    return { side, lw, ls, bs };
  };
  const A = sizes(false), B = sizes(true);
  const score = (z) => Math.min(z.ls, z.bs) * 1000 + z.bs; // the smaller of label and line first
  const { side, lw, ls, bs } = score(B) > score(A) ? B : A;
  const K = ["c", "a", "d", "b", "p"];
  const blocks = all.map((it, i) => {
    const x = sx + OFF[i], y = Y0 + i * bh, k = K[(i + ctx.index) % 5];
    const label = `<h3 class="d" style="font-size: ${px(ls)}; line-height: 1${side ? `; width: ${px(lw)}; flex: none` : ""}">${ctx.inline(it.title)}</h3>`;
    const line = `<p class="t" style="font-size: ${px(bs)}; line-height: 1.2${side ? "" : "; margin-top: 12px"}">${ctx.inline(it.body)}</p>`;
    const text = side ? `<div class="row" style="align-items: center; gap: 28px; height: 100%; min-width: 0">${label}${line}</div>` : `<div style="display: flex; flex-direction: column; justify-content: center; height: 100%; min-width: 0">${label}${line}</div>`;
    return `<div class="grp"${ctx.step(i + 1)}>${slab(slabOf(ctx, k), x + sh, y + sh, bw, bh)}${panel(k, [x, y, bw, bh], `<div class="row" style="align-items: ${side ? "center" : "flex-start"}; height: 100%"><p class="m" style="width: 64px; flex: none${side ? "" : "; padding-top: 6px"}">${n2(i + 1)}</p>${text}</div>`, { pad: "14px 28px" })}</div>`;
  });
  const k = s.kicker ? CHIP_H : 0;
  const t = fitD(ctx, s.title, { w: 680, h: Y1 - Y0 - k - 40, max: 120, min: 40, lines: 3, lh: disp(ctx).lead + 0.02 });
  return frame(s, ctx, [
    blk("x", 0, 0, 560, 1080),
    blk(seq(ctx, 2), 0, Y1 - 150, 240, 150),
    ...blocks,
    free([X0, Y0, 700], `${chip(s, ctx)}<h2 class="d"${fs(t.size)}>${ctx.inline(s.title)}</h2>`),
  ].join(""));
}

export const layouts = {
  title, agenda, section, statement, bullets,
  columns: (s, ctx) => cards("columns", s, ctx),
  bignumber, stats,
  bars: (s, ctx) => plot("bars", s, ctx),
  line: (s, ctx) => plot("line", s, ctx),
  timeline,
  process: (s, ctx) => cards("process", s, ctx),
  comparison, quote, image, team, closing,
  "stacked-blocks": stackedBlocks,
};
