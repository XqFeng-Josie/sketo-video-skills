// sticker-frame-deck: every slide sits inside a thick coloured frame, with die-cut stickers slapped on
// top (star bursts, wavy badges, labels, speech bubbles, arrows, hearts, bolts, icon dots). Flat,
// confident colour in muted palettes; cards are paper with an ink keyline and a flat offset block in
// the frame colour. The signature, sticker-card, is one big statement on a card with 1-3 stickers
// that carry the speaker's own short words.
// The look adapts BlockFrame from beautiful-html-templates (MIT, see NOTICE.md); nothing is copied.
import { resolve } from "node:path";
import { contrast, liftTone, mixRgb } from "./sketo-lint/color.mjs";
import { fontFor, textTone } from "./brand.mjs";
import { DeckError } from "./deck/build.mjs";
import { markTone } from "./deck/charts.mjs";
import { advancesWidth, faceHas, symbolAdvance, wrapContact, wrapLines } from "./deck/measure.mjs";
import { kind, hash, rng, ICON_NAMES, KINDS } from "./ornaments.mjs";
import { PALETTES, FONTS } from "./palettes.mjs";
import { METRICS } from "./metrics.mjs";

export { PALETTES, FONTS };

// ---------------------------------------------------------------- geometry (px at 1920 x 1080)

const PAGE = { x0: 52, y0: 52, x1: 1868, y1: 980 }; // the page inside the frame; the bottom band holds the footer
const PADX = 84, PADY = 60;
const CW = PAGE.x1 - PAGE.x0 - 2 * PADX; // 1648: the content width
const CH = PAGE.y1 - PAGE.y0 - 2 * PADY; // 808: the content height
const X0 = PAGE.x0 + PADX, Y0 = PAGE.y0 + PADY; // 136, 112
const HEAD_W = 1400; // headings stop short of the top-right sticker corner
const NOTE_W = CW; // body and footnote run the full width (a bottom-right sticker only comes when neither is there)

// ---------------------------------------------------------------- colour

const up = (h) => String(h).toUpperCase();
const pick = (cands, bg, min) => cands.find((c) => contrast(c, bg) >= min) ?? cands.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a));

const toneCache = new WeakMap();
/** Every tone the style draws with, derived from the theme's palette, so a brand or an accent override carries through. */
export function tones(theme) {
  if (toneCache.has(theme)) return toneCache.get(theme);
  const p = theme.palette;
  const base = PALETTES[p.name];
  const same = base && up(base.ground) === up(p.ground);
  const dark = !!p.dark;
  // a brand's own second colour, never one left over from the default palette
  const a2 = theme.brand ? theme.brand.roles?.accent2 : p.accent2;
  const frame = same ? base.frame : a2 && contrast(a2, p.ground) > 1.25 ? a2 : mixRgb(p.accent, dark ? "#000000" : p.ink, 0.25);
  // cards are a step off the page, on the page's side of light and dark
  const paper = same ? base.paper : dark ? mixRgb(p.ground, p.ink, 0.08) : mixRgb(p.ground, "#FFFFFF", 0.65);
  const ink = liftTone(liftTone(p.ink, p.ground, 7).hex, paper, 7).hex;
  const muted = liftTone(liftTone(p.muted, p.ground, 4.6).hex, paper, 4.6).hex;
  const accentText = liftTone(liftTone(theme.accentText ?? p.accent, p.ground, 4.6).hex, paper, 4.6).hex;
  const accentBig = liftTone(liftTone(p.accent, p.ground, 3.2).hex, paper, 3.2).hex;
  const line = dark ? mixRgb(p.ink, p.ground, 0.45) : ink;
  const offset = contrast(frame, paper) > 1.15 ? frame : mixRgb(frame, dark ? "#000000" : p.ink, 0.3);
  const onFrame = pick([ink, p.ground, paper, "#FFFFFF", "#151515"], frame, 4.6);
  const onAccent = pick(["#FFFFFF", p.ground, "#151515", ink], p.accent, 4.6);
  const accent2 = (same ? p.accent2 : a2) ?? mixRgb(p.accent, dark ? "#FFFFFF" : p.ground, 0.45);
  const accent3 = same ? base.accent3 : mixRgb(p.accent, accent2, 0.5);
  const inks = [p.accent, accent2, accent3];
  const t = { dark, frame, paper, ink, muted, accentText, accentBig, line, offset, onFrame, onAccent, inks, accent2, accent3 };
  toneCache.set(theme, t);
  return t;
}

// ---------------------------------------------------------------- measuring text

const plain = (t) => String(t ?? "").replace(/\*\*?/g, "");
const words = (t) => plain(t).trim().split(/\s+/).filter(Boolean).length;
const isYoung = (ctx) => /young serif/i.test(ctx.theme.fonts.display.family);
/** The weight display type is set in: 800, or the face's only weight. */
function displayWeight(theme) {
  const f = theme.fonts.display;
  if (/young serif/i.test(f.family)) return 400;
  const w = String(f.weight ?? "800");
  if (/^\d+$/.test(w)) return +w;
  const [lo, hi] = w.split(/\s+/).map(Number);
  return Math.max(lo, Math.min(hi || lo, 800));
}

// which characters each bundled face draws (its cmap), by family
const ROOT = resolve(import.meta.dirname, "..");
const HAS = new Map(Object.values(FONTS).flatMap((p) => [p.display, p.body]).map((f) => [f.family, faceHas(resolve(ROOT, f.file))]));

function metricsFor(family, weight) {
  const want = [weight, 800, 700, 600, 400];
  for (const w of want) if (METRICS[`${family}/${w}`]) return METRICS[`${family}/${w}`];
  return null;
}

/** Width in px of `text` set in the slide's `role` face at `size` px. role: display | body | bold */
export function measure(ctx, role, text, size) {
  const f = role === "display" ? ctx.theme.fonts.display : ctx.theme.fonts.body;
  const w = role === "display" ? displayWeight(ctx.theme) : role === "bold" ? 600 : 400;
  const m = metricsFor(f.family, w);
  const track = role === "display" ? -0.015 : 0;
  // a brand face: the advances the build measured in Chrome (deck/faces.mjs; a wide fallback without it)
  if (!m) return advancesWidth(plain(text), { font: f, size, weight: w, tracking: track });
  // a character outside the table, or one the face lacks (the engine's stand-in draws it), counts at the
  // wider of 0.6 em and the stand-in's advance (deck/measure.mjs symbolAdvance)
  const opts = { table: m, em: 0.6, has: HAS.get(f.family), weight: w };
  let em = 0, n = 0;
  for (const ch of plain(text)) { em += symbolAdvance(ch, opts); n++; }
  return (em + track * n) * size * 1.01;
}

/** Lines greedy word wrap gives `text` at `size` px in `width` px, breaking where Chrome does (a run wider than the line takes more lines). */
export function lineCount(ctx, role, text, size, width) {
  return Math.max(1, wrapLines(plain(text), { max: width * 0.97, width: (w) => measure(ctx, role, w, size), space: measure(ctx, role, " ", size), on: "split" }));
}

/** Height in px of a text block. */
const blockH = (ctx, role, text, size, width, lh) => lineCount(ctx, role, text, size, width) * size * lh;

/**
 * The largest size from `max` down to `min` (px, already scaled) at which every text in `texts`
 * fits `width` in at most `lines` lines and the stack fits `height` (with `gap` px between texts).
 */
function fit(ctx, role, texts, { width, height = Infinity, max, min = 24, lines = 99, lh = 1.2, gap = 0, each = false }) {
  const list = (Array.isArray(texts) ? texts : [texts]).filter((t) => t !== undefined && t !== null && t !== "");
  if (!list.length) return Math.round(max);
  for (let z = Math.round(max); z > min; z -= 2) {
    const ok = list.every((t) => lineCount(ctx, role, t, z, width) <= lines);
    if (!ok) continue;
    const hs = list.map((t) => blockH(ctx, role, t, z, width, lh));
    const h = each ? Math.max(...hs) : hs.reduce((a, b) => a + b, 0) + gap * (list.length - 1);
    if (h <= height) return z;
  }
  return Math.round(min);
}

// ---------------------------------------------------------------- slide pieces

const pad2 = (n) => String(n).padStart(2, "0");
const px = (n) => `${Math.round(n)}px`;
const isReading = (ctx) => ctx.theme.density === "reading";
const sc = (ctx) => ctx.theme.scale;
const G = (ctx) => Math.round(28 * sc(ctx)); // the gap between blocks on the page
/** The family's speaker floors at the schema maxima (single-column body and labels 32, card bodies 26); reading density keeps the 24 px minimum. */
const floor = (ctx, speaker) => (isReading(ctx) ? 24 : speaker);

const KICK = (ctx) => Math.max(24, Math.round(27 * sc(ctx)));
const BODY = 24, NOTE = 20;

function headSize(ctx, title, width = HEAD_W) {
  return fit(ctx, "display", title, { width, max: 84 * sc(ctx), min: Math.max(34, 46 * sc(ctx)), lines: 2, lh: 1.06 });
}

/** The height the parts around the main block take: heading, body, footnote and the gaps between. */
function around(s, ctx, { title = s.title, kicker = s.kicker, width = HEAD_W, noteW = NOTE_W } = {}) {
  let h = 0, blocks = 0;
  if (kicker) { h += KICK(ctx) * 1.25; blocks++; }
  if (title) { const z = headSize(ctx, title, width); h += blockH(ctx, "display", title, z, width, 1.06); blocks++; }
  if (kicker && title) h -= G(ctx) - 14; // the kicker sits close over its heading
  if (isReading(ctx) && s.body) { h += blockH(ctx, "body", s.body, BODY, noteW, 1.42); blocks++; }
  if (s.footnote) { h += blockH(ctx, "body", s.footnote, NOTE, noteW, 1.35); blocks++; }
  return h + blocks * G(ctx);
}
/** The height left for the main block, with a margin for the estimates. */
const room = (s, ctx, o) => (CH - around(s, ctx, o)) * 0.96;

const kickerHtml = (s, ctx) => (s.kicker ? `<p class="sf-kick" style="font-size:${px(KICK(ctx))}">${ctx.esc(s.kicker)}</p>` : "");
function head(s, ctx, title = s.title) {
  if (!title && !s.kicker) return "";
  const h2 = title ? `<h2 class="sf-h2" style="font-size:${px(headSize(ctx, title))}">${ctx.inline(title)}</h2>` : "";
  return `<header class="sf-head">${kickerHtml(s, ctx)}${h2}</header>`;
}
const bodyHtml = (s, ctx) => (isReading(ctx) && s.body ? `<p class="sf-body">${ctx.inline(s.body)}</p>` : "");
const noteHtml = (s, ctx) => (s.footnote ? `<p class="sf-note" data-role="footnote">${ctx.esc(s.footnote)}</p>` : "");

function footer(ctx) {
  return `<footer class="sf-foot" data-role="footnote"><span class="sf-foot-l">${ctx.deck.footer ? ctx.esc(ctx.deck.footer) : ""}</span><span class="sf-count">${pad2(ctx.index)} / ${pad2(ctx.total)}</span></footer>`;
}

/**
 * A slide: the frame, the page (the plate every text sits on), the content stacked on the page
 * (heading, main, body, footnote), stickers on top and the footer in the frame's bottom band.
 */
function slide(s, ctx, { main = "", headHtml = "", cls = "", stickers = "", tail = true } = {}) {
  const m = main ? `<div class="sf-main">${main}</div>` : "";
  return `<div class="sf ${cls}"><div class="sf-page">${headHtml}${m}${tail ? bodyHtml(s, ctx) + noteHtml(s, ctx) : ""}</div>${stickers}${footer(ctx)}</div>`;
}

// ---------------------------------------------------------------- stickers

/** The seeded random source for one slide, so a rebuild draws the same stickers. */
const rand = (ctx, salt = "") => rng(hash(`${ctx.index}:${ctx.layout}:${salt}`));
/** The three sticker inks, rotated per slide so neighbouring slides differ. */
function inks(ctx) {
  const t = tones(ctx.theme), k = ctx.index % 3;
  return [t.inks[k], t.inks[(k + 1) % 3], t.inks[(k + 2) % 3]];
}

/** A sticker of `kindName`, centred at (x, y) in its positioned parent. */
function st(ctx, kindName, d, o = {}) {
  const r = rand(ctx, `${kindName}${o.x}${o.y}`);
  const rot = o.rot ?? Math.round((r() * 2 - 1) * 9);
  const font = "var(--font-display)";
  const weight = displayWeight(ctx.theme);
  return kind(kindName, d, { font, weight, dark: tones(ctx.theme).dark, seed: Math.floor(r() * 1e6), rot, ...o });
}

/** A word on a sticker: its size and how it breaks, fitted to `width` px (one or two lines, at least 32 px). */
function stickerWord(ctx, word, width, { max = 56, min = 32, lines = 2 } = {}) {
  const w = String(word).trim();
  const one = Math.min(max, Math.floor(width / Math.max(1, measure(ctx, "display", w, 1))));
  if (one >= Math.min(max, 44) || !w.includes(" ") || lines < 2) return { text: w, size: Math.max(min, one), w: measure(ctx, "display", w, Math.max(min, one)) };
  const parts = w.split(/\s+/);
  const best = parts.length === 2 ? parts : [parts.slice(0, Math.ceil(parts.length / 2)).join(" "), parts.slice(Math.ceil(parts.length / 2)).join(" ")];
  const wid = Math.max(...best.map((b) => measure(ctx, "display", b, 1)));
  const two = Math.min(max, Math.floor(width / wid), Math.floor((width * 0.9) / 2.1));
  if (two > one) return { text: best.join("\n"), size: Math.max(min, two), w: wid * Math.max(min, two) };
  return { text: w, size: Math.max(min, one), w: measure(ctx, "display", w, Math.max(min, one)) };
}

/** A small numbered dot sticker (agenda, columns, timeline): the number in display type. */
function numberDot(ctx, n, d, color, o = {}) {
  const label = typeof n === "number" ? pad2(n) : String(n);
  const size = Math.max(36, Math.min(Math.round(d * 0.42), Math.floor((d * 0.66) / Math.max(0.5, measure(ctx, "display", label, 1)))));
  return st(ctx, "dot", d, { color, text: label, size, textW: measure(ctx, "display", label, size), grain: true, ...o });
}

// corners of the page, in slide space
const TR = (ctx, kindName, d, o = {}) => st(ctx, kindName, d, { x: PAGE.x1 - 58, y: PAGE.y0 + 46, ...o });
const BR = (ctx, kindName, d, o = {}) => st(ctx, kindName, d, { x: PAGE.x1 - 50, y: PAGE.y1 - 96, ...o });
/** The bottom-right corner is free only when no footnote or body runs along the page's foot. */
const brFree = (s, ctx) => !s.footnote && !(isReading(ctx) && s.body);
/** A zero-size anchor, placed with CSS, that a sticker centres on. */
const anchor = (style, inner, cls = "") => `<span class="sf-anchor ${cls}" data-plate="free" style="${style}">${inner}</span>`;

const DECOR = [
  ["dot", { icon: "smile" }], ["burst", { icon: "star" }], ["heart", {}], ["dot", { icon: "check" }],
  ["bolt", {}], ["badge", { icon: "sparkle" }], ["dot", { icon: "heart" }], ["bubble", { icon: "dots", w: 170, h: 112 }],
];
/** A decorative icon sticker for a corner, varied by slide. */
function decor(ctx, at, d = 140, k = 0) {
  const [name, o] = DECOR[(ctx.index * 3 + k) % DECOR.length];
  const c = inks(ctx)[k % 3];
  const size = name === "bubble" ? 150 : name === "heart" || name === "bolt" ? d * 0.95 : d;
  return at(ctx, name, size, { color: c, iconSize: d * 0.5, iconColor: undefined, peel: k === 0 && ctx.index % 4 === 1 ? { angle: 135, depth: 0.12 } : undefined, ...o });
}

// ---------------------------------------------------------------- cards

/** A paper card; its text sits in a clipping area so an overflow fails the checks in any palette. */
const card = (inner, { cls = "", style = "", extra = "", step = "" } = {}) => `<div class="sf-card ${cls}"${step} style="${style}"><div class="sf-ct">${inner}</div>${extra}</div>`;

// ---------------------------------------------------------------- layouts

function title(s, ctx) {
  const t = tones(ctx.theme), c = inks(ctx);
  const W = 1140;
  const sub = s.subtitle ? fit(ctx, "body", s.subtitle, { width: W, max: 46 * sc(ctx), min: floor(ctx, 32), lines: 3, lh: 1.32 }) : 0;
  let used = (s.kicker ? KICK(ctx) * 1.25 + 18 : 0) + (s.subtitle ? blockH(ctx, "body", s.subtitle, sub, W, 1.32) + G(ctx) * 1.3 : 0);
  if (isReading(ctx) && s.body) used += blockH(ctx, "body", s.body, BODY, W, 1.42) + G(ctx);
  if (s.footnote) used += blockH(ctx, "body", s.footnote, NOTE, W, 1.35) + G(ctx);
  const z = fit(ctx, "display", s.title, { width: W, height: (CH - used) * 0.94, max: 156 * sc(ctx), min: 48, lines: 5, lh: 1.02 });
  const main = `<div class="sf-hero" style="width:${W}px">${kickerHtml(s, ctx)}<h1 class="sf-h1" data-max-lines="5" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${s.subtitle ? `<p class="sf-lede" style="font-size:${px(sub)}">${ctx.inline(s.subtitle)}</p>` : ""}${bodyHtml(s, ctx)}${noteHtml(s, ctx)}</div>`;
  const stickers =
    st(ctx, "burst", 360, { x: 1560, y: 370, rot: -8, color: c[0], icon: "star", iconSize: 150 }) +
    st(ctx, "badge", 230, { x: 1700, y: 640, rot: 7, color: c[1], icon: "smile", iconSize: 120, peel: { angle: 45, depth: 0.12 } }) +
    st(ctx, "heart", 170, { x: 1430, y: 690, rot: -12, color: c[2] }) +
    st(ctx, "bolt", 130, { x: 1770, y: 200, rot: 14, color: t.inks[1] === c[1] ? c[2] : c[1] });
  return slide(s, ctx, { main, cls: "is-title", stickers, tail: false });
}

function agenda(s, ctx) {
  const n = s.items.length, c = inks(ctx);
  const ttl = s.title ?? "Agenda";
  const avail = room(s, ctx, { title: ttl });
  const size = (two) => {
    const colW = two ? (CW - 80) / 2 : 1400;
    const d = Math.round((two ? 96 : 108) * sc(ctx));
    const rows = two ? Math.ceil(n / 2) : n;
    const z = fit(ctx, "display", s.items, { width: colW - d - 40, height: avail - (rows - 1) * 24 * sc(ctx), max: (two ? 60 : 78) * sc(ctx), min: 32, lines: 2, lh: 1.08 });
    return { two, colW, d, rows, z, ok: s.items.every((t) => blockH(ctx, "display", t, z, colW - d - 40, 1.08) * rows + (rows - 1) * 24 * sc(ctx) <= avail) };
  };
  const one = size(false);
  const { two, d, rows, z } = n <= 5 && one.z >= 48 * sc(ctx) ? one : size(true);
  const rowH = Math.max(d + 12, Math.min((avail - (rows - 1) * 24 * sc(ctx)) / rows, 2 * z * 1.08 + 30));
  const list = s.items.map((it, i) => `<li${ctx.step(i + 1)} style="min-height:${px(rowH)}">${anchor(`left:${px(d / 2)};top:50%`, numberDot(ctx, i + 1, d, c[i % 3], { rot: ((i * 37) % 11) - 5 }))}<span class="sf-ag-t" style="font-size:${px(z)};margin-left:${px(d + 40)}">${ctx.inline(it)}</span></li>`).join("");
  return slide(s, ctx, {
    headHtml: head(s, ctx, ttl),
    main: `<ol class="sf-ag${two ? " two" : ""}" style="--rows:${rows}">${list}</ol>`,
    stickers: brFree(s, ctx) ? decor(ctx, BR, 132, 1) : "",
  });
}

function section(s, ctx) {
  const c = inks(ctx);
  const W = s.number ? 1060 : 1400;
  const z = fit(ctx, "display", s.title, { width: W, height: room(s, ctx, { title: null, kicker: s.kicker, noteW: W }) - 40, max: 140 * sc(ctx), min: 48, lines: 4, lh: 1.02 });
  const num = String(s.number ?? "");
  let badge = "";
  if (num) {
    const d = 440 * (isReading(ctx) ? 0.9 : 1);
    const size = Math.max(48, Math.min(190, Math.floor((d * 0.6) / Math.max(0.4, measure(ctx, "display", num, 1)))));
    badge = st(ctx, "badge", d, { x: X0 + d / 2 + 10, y: 500, rot: -6, color: c[0], text: num, size, textW: measure(ctx, "display", num, size), peel: { angle: 40, depth: 0.12 } }) +
      st(ctx, "dot", 120, { x: X0 + d - 10, y: 500 + d / 2 - 20, rot: 0, color: c[1], icon: "sparkle", iconSize: 64 });
  } else {
    badge = TR(ctx, "burst", 200, { color: c[0], icon: "star", iconSize: 90, rot: 10 });
  }
  const main = `<div class="sf-sec" style="width:${W}px">${kickerHtml(s, ctx)}<h1 class="sf-h1" data-max-lines="5" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1></div>`;
  return slide(s, ctx, { main, cls: `is-section${num ? " has-num" : ""}`, stickers: badge });
}

function statement(s, ctx) {
  const c = inks(ctx);
  const W = 1380;
  const z = fit(ctx, "display", s.text, { width: W, height: room(s, ctx, { title: null, kicker: s.kicker }) - 20, max: 120 * sc(ctx), min: 34, lines: 9, lh: 1.08 });
  const main = `<div class="sf-stmt" style="width:${W}px">${kickerHtml(s, ctx)}<p class="sf-say" style="font-size:${px(z)}">${ctx.inline(s.text)}</p></div>`;
  const stickers = TR(ctx, "bubble", 210, { w: 210, h: 140, color: c[0], icon: "dots", iconSize: 110, rot: 7, x: 1736, y: 170 }) + (brFree(s, ctx) ? BR(ctx, "dot", 140, { color: c[1], icon: "smile", iconSize: 80 }) : "");
  return slide(s, ctx, { main, cls: "is-statement", stickers });
}

function bullets(s, ctx) {
  const c = inks(ctx);
  const n = s.items.length;
  const avail = room(s, ctx) - 2 * 44 * sc(ctx) - 8;
  const d = Math.round(58 * sc(ctx));
  const W = CW - 2 * 64 - d - 30;
  const z = fit(ctx, "body", s.items, { width: W, height: avail - (n - 1) * 18 * sc(ctx), max: 54 * sc(ctx), min: floor(ctx, 32), lh: 1.3 });
  const list = s.items.map((it, i) => `<li${ctx.step(i + 1)}>${anchor(`left:${px(d / 2)};top:${px(z * 0.65)}`, st(ctx, "dot", d, { color: c[i % 3], icon: "check", iconSize: d * 0.56, grain: false, rot: 0 }))}<span style="font-size:${px(z)};margin-left:${px(d + 30)}">${ctx.inline(it)}</span></li>`).join("");
  return slide(s, ctx, {
    headHtml: head(s, ctx),
    main: card(`<ul class="sf-list">${list}</ul>`, { cls: "sf-fill" }),
    stickers: decor(ctx, TR, 150, 0),
  });
}

/** Cards in a row (columns, process): a numbered dot sticker on each card's corner, the title and body fitted. */
function cardRow(s, ctx, { arrows = false } = {}) {
  const n = s.items.length, c = inks(ctx);
  const reading = isReading(ctx);
  // four cards in reading density are tight: the number dot moves to the top-right corner, clear of
  // the title by a float, and the cards give up some padding
  const tight = reading && n >= 4;
  const gap = arrows ? (tight ? 64 : 76) : tight ? 24 : 40;
  const padX = tight ? 22 : reading ? 30 : n >= 4 ? 30 : 38;
  const cardW = (CW - 10 - gap * (n - 1)) / n;
  const inW = cardW - 2 * padX - 8;
  const d = reading ? 66 : 80;
  const lift = tight ? 22 : d / 2 + 4; // how far the dot rises above the cards
  const padT = tight ? 24 : d / 2 + (reading ? 22 : 20), padB = tight ? 18 : reading ? 26 : 28;
  const lh = 1.3;
  // the row grows into the room left on the page (less the heading gap it gives back)
  const avail = room(s, ctx) + 10 - lift - padT - padB - 8 - 10;
  const tW = tight ? inW - 52 : inW;
  const tz = fit(ctx, "display", s.items.map((it) => it.title), { width: tW, max: (tight ? 30 : n >= 4 ? 44 : n === 3 ? 54 : 60) * sc(ctx), min: floor(ctx, 32), lines: 3, lh: 1.08, each: true });
  const tH = Math.max(...s.items.map((it) => blockH(ctx, "display", it.title, tz, tW, 1.08)));
  const bMax = (n >= 4 ? 52 : n === 3 ? 60 : 66) * sc(ctx);
  const bz = fit(ctx, "body", s.items.map((it) => it.body), { width: inW, height: avail - tH - (tight ? 10 : 16), max: bMax, min: floor(ctx, 26), lh, each: true });
  const dotAt = tight ? `left:calc(100% - 22px);top:${px(-lift + d / 2)}` : `left:${px(30 + d / 2)};top:0`;
  const spacer = tight ? `<i class="sf-spacer" aria-hidden="true" style="width:${px(52 - padX + 22)};height:${px(d - lift + 12 - padT)}"></i>` : "";
  const cards = s.items.map((it, i) => card(`<div class="sf-cw">${spacer}<h3 class="sf-h3" data-max-lines="4" style="font-size:${px(tz)}">${ctx.inline(it.title)}</h3><p class="sf-txt" style="font-size:${px(bz)};line-height:${lh}">${ctx.inline(it.body)}</p></div>`, {
    cls: "sf-colcard",
    step: ctx.step(i + 1),
    extra: anchor(dotAt, numberDot(ctx, i + 1, d, c[i % 3], { rot: ((i * 53) % 13) - 6 })) +
      (arrows && i < n - 1 ? anchor(`left:calc(100% + ${px(gap / 2)});top:50%`, st(ctx, "arrow", gap + 30, { w: gap + 30, h: 64, color: c[(i + 1) % 3], rot: 0, grain: false })) : ""),
  })).join("");
  return `<div class="sf-row" style="--n:${n};--padx:${padX}px;--padt:${padT}px;--padb:${padB}px;--gap3:${tight ? 10 : 16}px;gap:${px(gap)};padding-top:${px(lift)}">${cards}</div>`;
}

const columns = (s, ctx) => slide(s, ctx, { headHtml: head(s, ctx), main: cardRow(s, ctx), stickers: decor(ctx, TR, 150, 2) });
const processL = (s, ctx) => slide(s, ctx, { headHtml: head(s, ctx), main: cardRow(s, ctx, { arrows: true }), stickers: decor(ctx, TR, 140, 0) });

function bignumber(s, ctx) {
  const c = inks(ctx);
  const W = 1280;
  const avail = room(s, ctx, { title: null });
  const lz = fit(ctx, "display", s.label, { width: W, max: 64 * sc(ctx), min: 32, lines: 3, lh: 1.12 });
  const lH = blockH(ctx, "display", s.label, lz, W, 1.12);
  const nz = Math.max(72, Math.min(Math.round(380 * sc(ctx)), Math.floor((W * 0.97) / Math.max(0.3, measure(ctx, "display", s.number, 1))), Math.floor((avail - lH - 30) / 1.0)));
  const main = `<div class="sf-big">${kickerHtml(s, ctx)}<p class="sf-big-n" style="font-size:${px(nz)}">${ctx.esc(s.number)}</p><p class="sf-big-l" style="font-size:${px(lz)};width:${W}px">${ctx.inline(s.label)}</p></div>`;
  const stickers = st(ctx, "burst", 300, { x: 1620, y: 420, rot: 12, color: c[0], icon: "arrowUp", iconSize: 130 }) +
    st(ctx, "dot", 130, { x: 1700, y: 650, rot: 0, color: c[1], icon: "sparkle", iconSize: 74, peel: { angle: 120, depth: 0.12 } });
  return slide(s, ctx, { main, cls: "is-big", stickers });
}

function stats(s, ctx) {
  const n = s.items.length, c = inks(ctx);
  const gap = 40, cardW = (CW - gap * (n - 1)) / n, inW = cardW - 2 * 40 - 8;
  const longest = s.items.reduce((a, it) => (measure(ctx, "display", it.value, 1) > measure(ctx, "display", a, 1) ? String(it.value) : a), "");
  const vz = Math.max(48, Math.min(Math.round((n <= 2 ? 230 : n === 3 ? 190 : 140) * sc(ctx)), Math.floor((inW * 0.96) / Math.max(0.3, measure(ctx, "display", longest, 1)))));
  const avail = room(s, ctx) - 2 * 48 * sc(ctx) - vz * 1.1 - 26 * sc(ctx) - 30 - 10;
  const lz = fit(ctx, "body", s.items.map((it) => it.label), { width: inW, height: avail, max: (n >= 4 ? 40 : 50) * sc(ctx), min: floor(ctx, 32), lh: 1.3, each: true });
  const cards = s.items.map((it, i) => card(`<p class="sf-stat-v" style="font-size:${px(vz)}">${ctx.esc(it.value)}</p><p class="sf-txt" style="font-size:${px(lz)}">${ctx.inline(it.label)}</p>`, {
    cls: "sf-statcard", step: ctx.step(i + 1),
    extra: i === n - 1 ? anchor("right:-20px;top:-14px", st(ctx, "burst", 116, { color: c[0], icon: "star", iconSize: 54, rot: 12 })) : "",
  })).join("");
  return slide(s, ctx, { headHtml: head(s, ctx), main: `<div class="sf-row sf-statrow" style="--n:${n};gap:${gap}px;padding-top:30px">${cards}</div>` });
}

function chartSlide(kindName, s, ctx) {
  const t = tones(ctx.theme), p = ctx.theme.palette, c = inks(ctx);
  const height = Math.max(300, Math.round(room(s, ctx) - 2 * 44 * sc(ctx) - 20));
  const width = CW - 10 - 8 - 2 * 56; // the card (less its offset block), its border and padding
  const max = s.data.reduce((m, d, i) => (d.value > s.data[m].value ? i : m), 0);
  // every mark keeps 3:1 on the card; a lifted highlight goes on to 4.5:1 so it still stands out from the other bars
  const hi = contrast(p.accent, t.paper) >= 3 ? p.accent : markTone(p.accent, t.paper, 4.5);
  const svg = ctx.chart[kindName](s.data, {
    width, height, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: Math.round(34 * sc(ctx) + 4), title: s.title,
    colors: { bar: markTone(mixRgb(p.accent, t.paper, 0.35), t.paper), highlight: hi, line: hi, axis: t.line, label: t.ink, value: t.ink, dot: hi },
    highlight: max, lineWidth: 7, axisWidth: 4, dot: 10, valueWeight: 700,
  });
  return slide(s, ctx, {
    headHtml: head(s, ctx),
    main: card(`<div class="sf-chart">${svg}</div>`, { cls: "sf-chartcard" }),
    stickers: TR(ctx, kindName === "bars" ? "badge" : "burst", 150, { color: c[0], icon: kindName === "bars" ? "star" : "arrowUp", iconSize: 74 }),
  });
}

function timeline(s, ctx) {
  const n = s.items.length, c = inks(ctx);
  // a ruled track with a numbered dot per stage, and under each dot a small card: when, then what
  const gap = n >= 5 ? 26 : 36, colW = (CW - 10 - gap * (n - 1)) / n;
  const padX = n >= 5 ? 24 : 32, inW = colW - 2 * padX - 8;
  const d = Math.round(92 * sc(ctx) + 6);
  const avail = room(s, ctx) - d - 34 - 2 * 34 * sc(ctx) - 8 - 10;
  const wz = fit(ctx, "display", s.items.map((it) => it.when), { width: inW, max: 66 * sc(ctx), min: floor(ctx, 32), lines: 2, lh: 1.05, each: true });
  const wH = Math.max(...s.items.map((it) => blockH(ctx, "display", it.when, wz, inW, 1.05)));
  const tz = fit(ctx, "body", s.items.map((it) => it.what), { width: inW, height: avail - wH - 14, max: (n <= 3 ? 52 : n === 4 ? 46 : 40) * sc(ctx), min: floor(ctx, 26), lh: 1.32, each: true });
  const items = s.items.map((it, i) => `<li${ctx.step(i + 1)}>${anchor(`left:${px(d / 2 + 18)};top:${px(-d / 2 - 34)}`, numberDot(ctx, i + 1, d, c[i % 3], { rot: ((i * 41) % 13) - 6, grain: false }))}${card(`<p class="sf-when" style="font-size:${px(wz)}">${ctx.esc(it.when)}</p><p class="sf-txt" style="font-size:${px(tz)};line-height:1.32">${ctx.inline(it.what)}</p>`, { cls: "sf-tlcard", style: `--padx:${padX}px` })}</li>`).join("");
  return slide(s, ctx, { headHtml: head(s, ctx), main: `<ol class="sf-tl" style="--n:${n};--d:${px(d / 2 - 3)};gap:${gap}px;padding-top:${px(d + 34)}">${items}</ol>`, stickers: brFree(s, ctx) ? decor(ctx, BR, 130, 2) : "" });
}

function comparison(s, ctx) {
  const c = inks(ctx);
  const gap = 132, cardW = (CW - gap) / 2, inW = cardW - 2 * 52 - 8;
  const all = [...s.left.items, ...s.right.items];
  const hz = fit(ctx, "display", [s.left.title, s.right.title], { width: inW, max: 60 * sc(ctx), min: 32, lines: 2, lh: 1.08, each: true });
  const hH = Math.max(blockH(ctx, "display", s.left.title, hz, inW, 1.08), blockH(ctx, "display", s.right.title, hz, inW, 1.08));
  const avail = room(s, ctx) - 2 * 36 * sc(ctx) - hH - 22 - 8 - 10;
  const iz = Math.min(...["left", "right"].map((k) => fit(ctx, "body", s[k].items, { width: inW - 40, height: avail - (s[k].items.length - 1) * 10 * sc(ctx), max: 46 * sc(ctx), min: floor(ctx, 26), lh: 1.3 })));
  const side = (k, j) => card(`<h3 class="sf-h3" data-max-lines="4" style="font-size:${px(hz)}">${ctx.inline(s[k].title)}</h3><ul class="sf-cmp">${s[k].items.map((t) => `<li style="font-size:${px(iz)}"><i class="sf-pip" aria-hidden="true"></i><span>${ctx.inline(t)}</span></li>`).join("")}</ul>`, { cls: `sf-cmpcard${j ? " is-pick" : ""}` });
  const vs = st(ctx, "burst", 170, { color: c[0], text: "vs", size: 52, textW: measure(ctx, "display", "vs", 52), rot: -8 });
  return slide(s, ctx, { headHtml: head(s, ctx), main: `<div class="sf-cmpwrap" style="gap:${gap}px">${side("left", 0)}${anchor("left:50%;top:50%", vs)}${side("right", 1)}</div>` });
}

function quote(s, ctx) {
  const c = inks(ctx);
  const inW = CW - 2 * 110;
  const whoH = s.who ? 40 * sc(ctx) + G(ctx) : 0;
  const z = fit(ctx, "display", s.text, { width: inW, height: room(s, ctx, { title: null }) - whoH - 2 * 70 * sc(ctx) - 30, max: 96 * sc(ctx), min: floor(ctx, 32), lh: 1.16 });
  const main = `<figure class="sf-quote">${card(`<blockquote class="sf-q" style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>`, {
    cls: "sf-qcard",
    extra: anchor("left:-6px;top:-34px", st(ctx, "bubble", 170, { w: 170, h: 118, color: c[0], icon: "quote", iconSize: 100, rot: -8 })),
  })}${s.who ? `<figcaption class="sf-who" style="font-size:${px(Math.max(24, 34 * sc(ctx)))}">${ctx.esc(s.who)}</figcaption>` : ""}</figure>`;
  return slide(s, ctx, { main, cls: "is-quote", stickers: brFree(s, ctx) ? BR(ctx, "dot", 130, { color: c[1], icon: "heart", iconSize: 70 }) : "" });
}

function image(s, ctx) {
  const c = inks(ctx);
  const capW = 520;
  const cz = s.caption ? fit(ctx, "body", s.caption, { width: capW, max: 40 * sc(ctx), min: floor(ctx, 32), lh: 1.36 }) : 0;
  const main = `<figure class="sf-fig${s.caption ? " has-cap" : ""}"><div class="sf-photo">${anchor("right:26px;top:6px", st(ctx, "dot", 128, { color: c[0], icon: "heart", iconSize: 66, rot: 0, peel: { angle: -40, depth: 0.12 } }))}<img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></div>${s.caption ? `<figcaption class="sf-cap" style="font-size:${px(cz)};width:${capW}px">${ctx.inline(s.caption)}</figcaption>` : ""}</figure>`;
  return slide(s, ctx, { main, cls: "is-image" });
}

function team(s, ctx) {
  const n = s.items.length, c = inks(ctx);
  const cols = n <= 3 ? n : n === 4 ? 2 : 3;
  const rows = Math.ceil(n / cols);
  const gap = 40, cardW = (CW - gap * (cols - 1)) / cols;
  const cardH = (room(s, ctx) - 30 - gap * (rows - 1)) / rows;
  const face = Math.round(Math.max(96, Math.min(rows === 1 ? 220 : 190, cardH - 44, cardW * (cols >= 3 ? 0.3 : 0.34))) * (isReading(ctx) ? 0.9 : 1));
  const inW = cardW - face - 2 * 36 - 36 - 8;
  const nz = fit(ctx, "display", s.items.map((it) => it.name), { width: inW, max: (n <= 4 ? 66 : 54) * sc(ctx), min: floor(ctx, 32), lines: 2, lh: 1.08, each: true });
  const rz = fit(ctx, "body", s.items.map((it) => it.role), { width: inW, height: cardH - 60 - 2 * nz * 1.08, max: (n <= 4 ? 46 : 40) * sc(ctx), min: 24, lh: 1.3, each: true });
  const cards = s.items.map((it, i) => {
    const ini = String(it.name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const pic = it.photo
      ? `<span class="sf-face is-photo" style="width:${face}px;height:${face}px"><img src="${ctx.img(it.photo)}" alt=""></span>`
      : `<span class="sf-face" style="width:${face}px;height:${face}px">${anchor("left:50%;top:50%", st(ctx, "dot", face - 14, { color: c[i % 3], text: ini, size: Math.round(face * 0.34), textW: measure(ctx, "display", ini, Math.round(face * 0.34)), rot: ((i * 29) % 11) - 5 }))}</span>`;
    return card(`${pic}<div class="sf-who-t"><h3 class="sf-name" style="font-size:${px(nz)}">${ctx.esc(it.name)}</h3><p class="sf-role" style="font-size:${px(rz)}">${ctx.esc(it.role)}</p></div>`, { cls: "sf-member" });
  }).join("");
  return slide(s, ctx, { headHtml: head(s, ctx), main: `<div class="sf-team" style="--c:${cols};gap:${gap}px">${cards}</div>`, stickers: decor(ctx, TR, 140, 1) });
}

/**
 * The contact pill's type size: from 32 px (scaled) down to 24 px, the largest at which the address takes
 * at most 2 lines in `width` px, breaking only where ctx.contact lets it (a space, or after @ / ,; never
 * at a hyphen or a dot). None fits: a DeckError naming the slide.
 */
function contactSize(s, ctx, width) {
  const lines = (z) => wrapContact(plain(s.contact), { max: width * 0.97, width: (t) => measure(ctx, "bold", t, z) });
  for (let z = Math.max(24, Math.round(32 * sc(ctx))); z >= 24; z--) if (lines(z) <= 2) return z;
  throw new DeckError(`slide ${ctx.index} (closing): the contact "${s.contact}" does not fit the contact pill in 2 lines even at 24 px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
}

function closing(s, ctx) {
  const c = inks(ctx);
  const W = 1300;
  let used = 0;
  const sub = s.subtitle ? fit(ctx, "body", s.subtitle, { width: W, max: 42 * sc(ctx), min: floor(ctx, 32), lines: 3, lh: 1.3 }) : 0;
  if (s.subtitle) used += blockH(ctx, "body", s.subtitle, sub, W, 1.3) + G(ctx);
  const cz = s.contact ? contactSize(s, ctx, W - 80) : 0;
  if (s.contact) used += wrapContact(plain(s.contact), { max: (W - 80) * 0.97, width: (t) => measure(ctx, "bold", t, cz) }) * cz * 1.3 + 36 + G(ctx);
  if (isReading(ctx) && s.body) used += blockH(ctx, "body", s.body, BODY, W, 1.42) + G(ctx);
  if (s.footnote) used += blockH(ctx, "body", s.footnote, NOTE, W, 1.35) + G(ctx);
  const z = fit(ctx, "display", s.title, { width: W, height: (CH - used) * 0.92, max: 156 * sc(ctx), min: 44, lines: 4, lh: 1.02 });
  const main = `<div class="sf-close" style="width:${W}px"><h1 class="sf-h1" data-max-lines="5" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${s.subtitle ? `<p class="sf-lede" style="font-size:${px(sub)}">${ctx.inline(s.subtitle)}</p>` : ""}${s.contact ? `<p class="sf-contact" style="font-size:${px(cz)}">${ctx.contact(s.contact)}</p>` : ""}${bodyHtml(s, ctx)}${noteHtml(s, ctx)}</div>`;
  const stickers = st(ctx, "heart", 190, { x: 196, y: 214, rot: -12, color: c[0] }) +
    st(ctx, "burst", 230, { x: 1730, y: 250, rot: 10, color: c[1], icon: "star", iconSize: 100, peel: { angle: 135, depth: 0.12 } }) +
    st(ctx, "dot", 150, { x: 1740, y: 790, rot: 0, color: c[2], icon: "smile", iconSize: 90 }) +
    st(ctx, "bolt", 140, { x: 190, y: 800, rot: 10, color: c[1] });
  return slide(s, ctx, { main, cls: "is-closing", stickers, tail: false });
}

// ---------------------------------------------------------------- signature: sticker-card

/** sticker-card's own limits, beyond statement's (text, kicker, footnote, body). */
export const STICKER_CARD = { stickers: [1, 3], wordChars: 12, wordWords: 2, roundLine: 9, dotChars: 5 };
const NO_WORD = new Set(["heart", "bolt"]);
const ICONS_OK = new Set(["burst", "badge", "dot", "bubble"]);
const DEFAULT_ICON = { burst: "star", badge: "smile", dot: "check", bubble: "dots" };

/** A sticker word as the layout sets it: trimmed, any run of spaces or newlines one space. */
const norm = (w) => String(w).trim().replace(/\s+/g, " ");

function checkStickers(s, ctx) {
  const at = `slide ${ctx.index}: sticker-card`;
  const list = s.stickers === undefined ? [{ shape: "burst" }] : s.stickers;
  if (!Array.isArray(list)) throw new DeckError(`${at}: stickers must be an array of 1 to 3 stickers`);
  const [lo, hi] = STICKER_CARD.stickers;
  if (list.length < lo || list.length > hi) throw new DeckError(`${at}: ${lo} to ${hi} stickers, got ${list.length}`);
  list.forEach((k, j) => {
    const w = `${at}: sticker ${j + 1}`;
    if (!k || typeof k !== "object") throw new DeckError(`${w} must be an object like { "shape": "burst", "word": "new" }`);
    const shape = k.shape ?? "burst";
    if (!KINDS.includes(shape)) throw new DeckError(`${w}: shape "${shape}" is not one of ${KINDS.join(", ")}`);
    if (k.word !== undefined) {
      if (typeof k.word !== "string" || !norm(k.word)) throw new DeckError(`${w}: word must be text`);
      if (words(k.word) > STICKER_CARD.wordWords) throw new DeckError(`${w}: word at most ${STICKER_CARD.wordWords} words, got ${words(k.word)}`);
      if (norm(k.word).length > STICKER_CARD.wordChars) throw new DeckError(`${w}: word at most ${STICKER_CARD.wordChars} characters, got ${norm(k.word).length}`);
      if (NO_WORD.has(shape)) throw new DeckError(`${w}: a ${shape} sticker carries no word; use burst, badge, dot, label, bubble or arrow`);
      if (k.icon !== undefined) throw new DeckError(`${w}: give a word or an icon, not both`);
    }
    if (shape === "label" && !k.word) throw new DeckError(`${w}: a label sticker needs a word`);
    if (k.icon !== undefined) {
      if (!ICON_NAMES.includes(k.icon)) throw new DeckError(`${w}: icon "${k.icon}" is not one of ${ICON_NAMES.join(", ")}`);
      if (!ICONS_OK.has(shape)) throw new DeckError(`${w}: a ${shape} sticker carries no icon; icons go on burst, badge, dot or bubble`);
    }
    if ((shape === "burst" || shape === "badge") && k.word) {
      const long = norm(k.word).split(/\s+/).find((x) => x.length > STICKER_CARD.roundLine);
      if (long) throw new DeckError(`${w}: a ${shape} sticker sets each word on its own line, at most ${STICKER_CARD.roundLine} characters; "${long}" has ${long.length}. Use a label or bubble for longer words`);
    }
    if (shape === "dot" && k.word && norm(k.word).length > 5) throw new DeckError(`${w}: a dot sticker holds at most 5 characters; use a burst or a label for longer words`);
  });
  return list.map((k) => ({ shape: k.shape ?? "burst", word: k.word === undefined ? undefined : norm(k.word), icon: k.icon })); // a newline in a word is a space: the layout breaks lines
}

/** A sticker for sticker-card, sized to its word; k scales it down when the slide is crowded. */
function wordSticker(ctx, k, color, { x = 0, y = 0, rot = 0, peel, scale: q = 1 } = {}) {
  const o = { x, y, rot, color, peel };
  const word = k.word;
  const top = Math.round(54 * q), min = 36;
  switch (k.shape) {
    case "label": {
      const f = stickerWord(ctx, word, 9999, { max: top, min, lines: 1 });
      const w = Math.max(200 * q, f.w + 84 * q), h = Math.round(f.size * 1.9);
      return st(ctx, "label", w, { ...o, w, h, text: f.text, size: f.size, textW: f.w, tracking: 1 });
    }
    case "bubble": {
      if (!word) return st(ctx, "bubble", 230 * q, { ...o, w: 230 * q, h: 150 * q, icon: k.icon ?? "dots", iconSize: 116 * q });
      const f = stickerWord(ctx, word, 9999, { max: top, min, lines: 1 });
      const w = Math.max(230 * q, f.w + 100 * q), h = Math.max(140 * q, f.size * 2.5);
      return st(ctx, "bubble", w, { ...o, w, h, text: f.text, size: f.size, textW: f.w });
    }
    case "arrow": {
      const f = word ? stickerWord(ctx, word, 9999, { max: Math.round(44 * q), min, lines: 1 }) : null;
      const w = Math.max(250 * q, f ? f.w / 0.52 : 0), h = Math.max(120 * q, f ? f.size * 3 : 0);
      return st(ctx, "arrow", w, { ...o, w, h, text: f ? f.text : undefined, size: f?.size, textW: f?.w, textAt: [-w * 0.1, 0] });
    }
    case "heart": case "bolt":
      return st(ctx, k.shape, 170 * q, o);
    default: { // burst, badge, dot: the word in one or two lines, the sticker grown to hold it
      const base = (k.shape === "dot" ? 150 : 230) * q;
      if (!word) return st(ctx, k.shape, base, { ...o, icon: k.icon ?? DEFAULT_ICON[k.shape], iconSize: base * 0.46 });
      const inner = k.shape === "burst" ? 0.54 : k.shape === "badge" ? 0.6 : 0.64;
      let d = base, f = stickerWord(ctx, word, d * inner, { max: top, min });
      while (f.w > d * inner && d < 400) { d += 10; f = stickerWord(ctx, word, d * inner, { max: top, min }); }
      if (f.w > d * inner * 1.02) throw new DeckError(`slide ${ctx.index}: sticker-card: "${word}" is too long for a ${k.shape} sticker; use a label or bubble, or a shorter word`);
      return st(ctx, k.shape, d, { ...o, text: f.text, size: f.size, textW: f.w });
    }
  }
}

/** The drawn box of a sticker's svg: [width, height]. */
const boxOf = (html) => [+/ width="([\d.]+)"/.exec(html)[1], +/ height="([\d.]+)"/.exec(html)[1]];

/**
 * sticker-card: one statement on a big card, 1-3 stickers slapped on its corners (top right, bottom
 * left, bottom right). The card's padding grows to keep its text clear of the stickers, and the
 * footnote and body sit below the stickers that hang off the card's foot.
 */
function stickerCard(s, ctx) {
  const list = checkStickers(s, ctx);
  const c = inks(ctx);
  const reading = isReading(ctx);
  let below = 0;
  if (reading && s.body) below += blockH(ctx, "body", s.body, BODY, NOTE_W, 1.42) + G(ctx);
  if (s.footnote) below += blockH(ctx, "body", s.footnote, NOTE, NOTE_W, 1.35) + G(ctx);
  const x0 = X0 + 16, x1 = X0 + CW - 120;
  const cardW = x1 - x0;
  const padX = 100;
  const kz = KICK(ctx);
  let best = null;
  for (const q of [1, 0.9, 0.8, 0.72]) {
    const scale = q * (reading ? 0.88 : 1);
    const boxes = list.map((k, i) => boxOf(wordSticker(ctx, k, c[i % 3], { scale })));
    const [wTR, hTR] = boxes[0];
    // top right: hangs off the card's right edge; the text keeps clear of it sideways
    // (a wide sticker, a label or a bubble, sits on the card's top edge instead, clear of the text by height)
    const wide = wTR > 1.35 * hTR;
    const cxTR = wide ? x1 - 0.3 * wTR : Math.min(x1 + 0.1 * wTR, 1852 - wTR / 2);
    const padR = wide ? padX : Math.max(padX, x1 - (cxTR - wTR / 2) + 18);
    const y0 = wide ? Math.max(Y0 + 10, 36 + 0.6 * hTR) : Math.max(Y0 + 10, 36 + 0.4 * hTR);
    const cyTR = wide ? y0 - 0.1 * hTR : y0 + 0.1 * hTR;
    // bottom left and right: hang off the card's foot; the text keeps clear of them by height
    const bottom = boxes.slice(1).map((b) => b[1]);
    const hang = bottom.length ? Math.max(...bottom.map((h) => 0.6 * h)) + 26 : 0;
    const y1 = PAGE.y1 - PADY - below - hang;
    const padT = wide ? Math.max(64, 0.4 * hTR + 26) : 64;
    const padB = bottom.length ? Math.max(64, ...bottom.map((h) => 0.4 * h + 18)) : 64;
    const inW = cardW - padX - padR - 10;
    const inH = y1 - y0 - padT - padB - 10 - (s.kicker ? kz * 1.3 + 22 : 0);
    const z = fit(ctx, "display", s.text, { width: inW, height: inH * 0.96, max: (words(s.text) <= 8 ? 150 : 118) * sc(ctx), min: 40, lh: 1.06 });
    best = { scale, boxes, y0, y1, padT, padB, padR, cxTR, cyTR, z, hang };
    if (blockH(ctx, "display", s.text, z, inW, 1.06) <= inH * 0.96 && z >= 52 * sc(ctx)) break;
  }
  const { scale, boxes, y0, y1, padT, padB, padR, cxTR, cyTR, z, hang } = best;
  const spots = [
    [cxTR, cyTR, boxes[0][0] > 1.35 * boxes[0][1] ? 4 : 8, { angle: 35, depth: 0.12 }],
    boxes[1] && [x0 + 0.36 * boxes[1][0], y1 + 0.1 * boxes[1][1], -7, undefined],
    boxes[2] && [x1 - 0.3 * boxes[2][0], y1 + 0.1 * boxes[2][1], 6, { angle: -35, depth: 0.1 }],
  ];
  const stickers = list.map((k, i) => wordSticker(ctx, k, c[i % 3], { x: spots[i][0], y: spots[i][1], rot: spots[i][2], peel: spots[i][3], scale })).join("");
  const inner = `${kickerHtml(s, ctx)}<p class="sf-sc-t" style="font-size:${px(z)}">${ctx.inline(s.text)}</p>`;
  const main = `<div class="sf-sc" style="left:${px(x0 - PAGE.x0)};top:${px(y0 - PAGE.y0)};width:${px(cardW)};height:${px(y1 - y0)}">${card(inner, { cls: "sf-sc-card", style: `--padt:${px(padT)};--padb:${px(padB)};--padl:${padX}px;--padr:${px(padR)}` })}</div>`;
  return `<div class="sf is-sc"><div class="sf-page">${main}<div class="sf-sc-under" style="margin-top:${px(y1 + hang - PAGE.y0 - PADY)}">${bodyHtml(s, ctx)}${noteHtml(s, ctx)}</div></div>${stickers}${footer(ctx)}</div>`;
}

const layouts = {
  title, agenda, section, statement, bullets, columns, bignumber, stats,
  bars: (s, ctx) => chartSlide("bars", s, ctx), line: (s, ctx) => chartSlide("line", s, ctx),
  timeline, process: processL, comparison, quote, image, team, closing,
  "sticker-card": stickerCard,
};

// ---------------------------------------------------------------- CSS

function css(theme) {
  const t = tones(theme);
  const dw = displayWeight(theme);
  return `
.deck { --frame: ${t.frame}; --paper2: ${t.paper}; --ink2: ${t.ink}; --muted2: ${t.muted}; --acc-t: ${t.accentText}; --acc-big: ${t.accentBig}; --line: ${t.line}; --offset: ${t.offset}; --on-frame: ${t.onFrame}; --dw: ${dw}; font-family: var(--font-body); color: var(--ink2); }
.deck .slide { background: var(--frame); }
:where(.deck .sf) :where(h1, h2, h3, p, ol, ul, li, figure, blockquote, figcaption) { margin: 0; padding: 0; }
:where(.deck .sf) :where(ol, ul) { list-style: none; }
.deck .sf strong { font-weight: 700; }
.deck .sf em { font-style: italic; }
.deck .sf { position: absolute; inset: 0; }
.deck .sf-page { position: absolute; left: ${PAGE.x0}px; top: ${PAGE.y0}px; width: ${PAGE.x1 - PAGE.x0}px; height: ${PAGE.y1 - PAGE.y0}px; box-sizing: border-box; padding: ${PADY}px ${PADX}px; border-radius: 26px; background: var(--ground); display: flex; flex-direction: column; gap: calc(28px * var(--scale)); overflow: hidden; }
.deck .sf-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: safe center; }
.deck .sf-main > * { flex: none; }
.deck .sf-main > .sf-fill, .deck .sf-main > .sf-cmpwrap, .deck .sf-main > .sf-team, .deck .sf-main > .sf-chartcard, .deck .sf-main > .sf-fig { flex: 1 1 auto; min-height: 0; }
.deck .sf-main > .sf-row { flex: 1 1 auto; min-height: 0; margin-top: -10px; }
.deck .sf-main > .sf-statrow { flex: 1 1 auto; max-height: 640px; }
.deck .sf-anchor { position: absolute; width: 0; height: 0; }
.deck .sf-st { pointer-events: none; }
.deck .sf > .sf-st { z-index: 2; }

/* type */
.deck .sf-h1, .deck .sf-h2, .deck .sf-h3, .deck .sf-say, .deck .sf-big-n, .deck .sf-big-l, .deck .sf-stat-v, .deck .sf-when, .deck .sf-ag-t, .deck .sf-q, .deck .sf-name, .deck .sf-sc-t { font-family: var(--font-display); font-weight: var(--dw); letter-spacing: -0.015em; color: var(--ink2); }
.deck .sf-h1 { line-height: 1.02; text-wrap: balance; }
.deck .sf-h2 { line-height: 1.06; max-width: ${HEAD_W}px; text-wrap: balance; }
.deck .sf-h3 { line-height: 1.08; }
.deck .sf-head { display: flex; flex-direction: column; gap: 14px; max-width: ${HEAD_W}px; }
.deck .sf-kick { font-family: var(--font-body); font-weight: 700; line-height: 1.25; letter-spacing: .08em; text-transform: uppercase; color: var(--acc-t); }
.deck .sf-lede { line-height: 1.32; color: var(--muted2); }
.deck .sf-body { font-size: ${BODY}px; line-height: 1.42; color: var(--ink2); max-width: ${NOTE_W}px; }
.deck .sf-note { font-size: ${NOTE}px; line-height: 1.35; color: var(--muted2); max-width: ${NOTE_W}px; }
.deck .sf-txt { line-height: 1.36; color: var(--ink2); }
.deck .sf-foot { position: absolute; left: ${PAGE.x0 + 20}px; right: ${1920 - PAGE.x1 + 20}px; top: ${PAGE.y1}px; height: ${1080 - PAGE.y1}px; display: flex; align-items: center; justify-content: space-between; gap: 40px; font-family: var(--font-body); font-weight: 700; font-size: 22px; letter-spacing: .07em; text-transform: uppercase; color: var(--on-frame); line-height: 1.2; }
.deck .sf-foot-l { min-width: 0; }
.deck .sf-count { font-variant-numeric: tabular-nums; white-space: nowrap; }

/* cards: paper, an ink keyline and a flat block in the frame colour */
.deck .sf-card { position: relative; background: var(--paper2); border: 4px solid var(--line); border-radius: 22px; box-shadow: 10px 10px 0 var(--offset); display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.deck .sf-ct { flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; padding: calc(44px * var(--scale)) 40px; gap: 18px; }

/* title, section, closing, statement */
.deck .sf.is-title .sf-main, .deck .sf.is-section .sf-main, .deck .sf.is-statement .sf-main, .deck .sf.is-big .sf-main { justify-content: safe center; }
.deck .sf-hero { display: flex; flex-direction: column; gap: calc(28px * var(--scale)); }
.deck .sf-hero .sf-kick { margin-bottom: -10px; }
.deck .sf-sec { display: flex; flex-direction: column; gap: 22px; }
.deck .sf.is-section.has-num .sf-main { padding-left: 520px; }
.deck .sf.is-section.has-num .sf-page > :is(.sf-body, .sf-note) { margin-left: 520px; max-width: 1060px; }
.deck .sf-stmt { display: flex; flex-direction: column; gap: 26px; }
.deck .sf-say { line-height: 1.08; text-wrap: pretty; }
.deck .sf-close { display: flex; flex-direction: column; align-items: center; text-align: center; gap: calc(28px * var(--scale)); align-self: center; }
.deck .sf-close .sf-note, .deck .sf-close .sf-body { max-width: 1300px; }
.deck .sf-contact { font-weight: 600; line-height: 1.3; color: var(--ink2); background: var(--paper2); border: 4px solid var(--line); border-radius: 999px; padding: 14px 34px; box-shadow: 6px 6px 0 var(--offset); }

/* agenda */
.deck .sf-ag { display: grid; grid-template-columns: 1fr; grid-auto-rows: auto; align-content: center; gap: calc(24px * var(--scale)); }
.deck .sf-ag.two { grid-template-columns: 1fr 1fr; grid-template-rows: repeat(var(--rows), auto); grid-auto-flow: column; column-gap: 80px; }
.deck .sf-ag li { position: relative; display: flex; align-items: center; }
.deck .sf-ag-t { line-height: 1.08; }

/* bullets */
.deck .sf-list { display: flex; flex-direction: column; justify-content: space-evenly; flex: 1; gap: calc(18px * var(--scale)); padding: 0 24px; }
.deck .sf-list li { position: relative; line-height: 1.3; }
.deck .sf-list li > span:last-child { display: block; }

/* card rows: columns, process, stats */
.deck .sf-row { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); align-items: stretch; box-sizing: border-box; padding-right: 10px; padding-bottom: 10px; }
.deck .sf-colcard .sf-ct { padding: var(--padt, 70px) var(--padx, 40px) var(--padb, 40px); justify-content: flex-start; gap: calc(18px * var(--scale)); }
.deck .sf-colcard .sf-h3 { margin-bottom: var(--gap3, 18px); }
.deck .sf-cw { display: block; }
.deck .sf-spacer { float: right; display: block; }
.deck .sf-statcard .sf-ct { gap: calc(26px * var(--scale)); padding: calc(48px * var(--scale)) 40px; }
/* content centred in its card (margins, since the clip area is a column flexbox) */
.deck :is(.sf-statcard, .sf-sc-card, .sf-qcard, .sf-chartcard) .sf-ct > :first-child { margin-top: auto; }
.deck :is(.sf-statcard, .sf-sc-card, .sf-qcard, .sf-chartcard) .sf-ct > :last-child { margin-bottom: auto; }
.deck .sf-stat-v { line-height: 1.05; color: var(--acc-big); white-space: nowrap; }

/* big number */
.deck .sf-big { display: flex; flex-direction: column; gap: 16px; }
.deck .sf-big-n { line-height: 1; color: var(--acc-big); white-space: nowrap; letter-spacing: -0.03em; }
.deck .sf-big-l { line-height: 1.12; }

/* charts */
.deck .sf-chartcard { margin-right: 10px; margin-bottom: 10px; }
.deck .sf-chartcard .sf-ct { padding: calc(40px * var(--scale)) 56px calc(30px * var(--scale)); justify-content: center; }
.deck .sf-chart svg { display: block; width: 100%; height: auto; overflow: visible; }

/* timeline: a ruled track with numbered dots */
.deck .sf-tl { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); position: relative; }
.deck .sf-tl::before { content: ""; position: absolute; left: 0; right: 0; top: var(--d, 40px); height: 6px; border-radius: 3px; background: var(--line); opacity: .85; }
.deck .sf-tl { padding-right: 10px; padding-bottom: 10px; align-items: stretch; }
.deck .sf-tl li { position: relative; display: flex; flex-direction: column; min-width: 0; }
.deck .sf-tlcard { flex: 1; }
.deck .sf-tlcard .sf-ct { padding: calc(34px * var(--scale)) var(--padx, 32px); gap: 12px; }
.deck .sf-when { line-height: 1.05; color: var(--acc-t); }

/* comparison */
.deck .sf-cmpwrap { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: stretch; padding: 0 10px 10px 0; }
.deck .sf-cmpcard .sf-ct { padding: calc(36px * var(--scale)) 52px; gap: 22px; }
.deck .sf-cmpcard.is-pick { border-color: var(--acc-big); }
.deck .sf-cmp { display: flex; flex-direction: column; justify-content: space-evenly; flex: 1; gap: calc(10px * var(--scale)); }
.deck .sf-cmp li { display: flex; gap: 22px; align-items: baseline; line-height: 1.3; }
.deck .sf-pip { flex: none; width: 16px; height: 16px; border-radius: 50%; background: var(--line); transform: translateY(-3px); }
.deck .is-pick .sf-pip { background: var(--acc-big); }

/* quote */
.deck .sf-quote { display: flex; flex-direction: column; gap: calc(28px * var(--scale)); }
.deck .sf-qcard .sf-ct { padding: calc(76px * var(--scale)) 110px calc(70px * var(--scale)); }
.deck .sf-q { line-height: 1.18; }
.deck .sf-who { align-self: flex-start; margin-left: 44px; font-weight: 700; letter-spacing: .02em; color: var(--muted2); }

/* image: the photo as a sticker, white kiss-cut edge and a lift shadow */
.deck .sf-fig { display: flex; gap: 64px; align-items: center; }
.deck .sf-photo { position: relative; flex: 1 1 auto; align-self: stretch; min-width: 0; background: #FFFDF8; padding: 16px; border-radius: 26px; box-shadow: 0 2px 2px rgba(40,30,18,.16), 6px 12px 0 rgba(40,30,18,.08); display: flex; margin: 4px 14px 14px 4px; }
.deck .sf-photo img { flex: 1; min-width: 0; min-height: 0; width: 100%; object-fit: cover; border-radius: 14px; display: block; }
.deck .sf-photo .sf-anchor { z-index: 2; }
.deck .sf-cap { flex: none; line-height: 1.36; color: var(--ink2); }

/* team */
.deck .sf-team { display: grid; grid-template-columns: repeat(var(--c), minmax(0, 1fr)); align-content: stretch; padding: 0 10px 10px 0; }
.deck .sf-member .sf-ct { flex-direction: row; align-items: center; gap: 36px; padding: 24px 36px; }
.deck .sf-face { position: relative; flex: none; display: block; }
.deck .sf-face.is-photo { border-radius: 50%; background: #FFFDF8; padding: 8px; box-sizing: border-box; box-shadow: 0 2px 2px rgba(40,30,18,.16), 4px 8px 0 rgba(40,30,18,.08); }
.deck .sf-face.is-photo img { width: 100%; height: 100%; border-radius: 50%; object-fit: cover; display: block; }
.deck .sf-who-t { min-width: 0; display: flex; flex-direction: column; gap: 8px; }
.deck .sf-name { line-height: 1.08; }
.deck .sf-role { line-height: 1.3; color: var(--muted2); }

/* sticker-card */
.deck .sf-sc { position: absolute; display: flex; }
.deck .sf-sc-card { flex: 1; border-width: 5px; box-shadow: 14px 14px 0 var(--offset); }
.deck .sf-sc-card .sf-ct { justify-content: center; padding: var(--padt) var(--padr) var(--padb) var(--padl); gap: 22px; }
.deck .sf-sc-under { display: flex; flex-direction: column; gap: calc(28px * var(--scale)); }
.deck .sf-sc-t { line-height: 1.06; text-wrap: pretty; }
@media (prefers-reduced-motion: reduce) { .deck .sf * { transition: none !important; animation: none !important; } }
`;
}

// ---------------------------------------------------------------- brand

/** brand.json -> palette and fonts: the brand's ground is the page, its accent the first sticker ink. */
function brand(b) {
  const r = b.roles;
  const dark = contrast("#FFFFFF", r.ground) > contrast("#111111", r.ground);
  const ink = textTone(b, r.ink, r.ground, { min: 7, name: "ink", use: "body text", groundName: "ground" });
  const muted = textTone(b, mixRgb(ink, r.ground, 0.3), r.ground, { min: 4.6, use: "muted text" });
  const palette = { ground: r.ground, ink, accent: r.accent, muted, dark };
  if (r.accent2) palette.accent2 = r.accent2;
  const fonts = {};
  const d = fontFor(b, "display", { output: "web" });
  if (d?.file) fonts.display = { family: d.family, file: d.file, weight: d.weight ?? 700, field: "brand.json fonts.display" };
  for (const k of ["text", "body"]) {
    const f = fontFor(b, k, { output: "web" });
    if (f?.file) { fonts.body = { family: f.family, file: f.file, weight: f.weight ?? 400, field: `brand.json fonts.${k}` }; break; }
  }
  return { palette, fonts, notes: [] };
}

export default {
  id: "sticker-frame-deck",
  name: "Sticker frame deck",
  dir: resolve(import.meta.dirname, ".."),
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "sage", fonts: "bricolage" },
  safeArea: { x: 60, y: 24 },
  css,
  layouts,
  signature: { "sticker-card": { fallback: "statement" } },
  ornaments: Object.fromEntries(KINDS.map((k) => [k, (ctx) => kind(k, 160, { color: ctx.theme.palette.accent, font: "var(--font-display)", icon: DEFAULT_ICON[k], text: k === "label" ? "note" : undefined, size: 40 })])),
  brand,
};
