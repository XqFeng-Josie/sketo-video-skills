// capsule-tag-deck layouts: the 17 common layouts and the tag-cloud signature.
// Every layout knows its geometry and sizes its type to the content (a greedy word-wrap estimate per
// face, the largest size that fits, 24 px floor), so slides fill the stage without spilling.
import { DeckError } from "./deck/build.mjs";
import { fmt } from "./deck/charts.mjs";
import { symbolWidth, wrapContact, wrapLines } from "./deck/measure.mjs";
import { tones, face, body as bodyFace } from "./palettes.mjs";
import { cluster, strip, chipMark, quoteMark, arrowButton } from "./ornaments.mjs";

export const W = 1728; // the frame: 1920 less the side safe area
const FRAME_H = 936; // 1080 less the top and bottom safe area
const FOOT = 32;
const pad2 = (n) => String(n).padStart(2, "0");
export const words = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean).length;
const plain = (s) => String(s ?? "").replace(/\*+/g, "");
const px = (n) => `${Math.round(n)}px`;

/** How many lines greedy word wrap gives `text` at `size` px in `width` px, at `em` (glyph width per em), breaking where Chrome does. */
export function wrapCount(text, width, size, em) {
  const per = width / (size * em * 1.06);
  return Math.max(1, wrapLines(plain(text), { max: per, width: (w) => nLen(w, em), space: 1, on: "split" }));
}
/**
 * A text's length in characters of `em`: its character count, except that a symbol counts at least the
 * engine stand-in's advance over `em` (★ 1.04 em, № 1.1 em, ✓ 0.88 em; deck/measure.mjs symbolAdvance).
 */
const nLen = (t, em) => symbolWidth(String(t), { em }) / em;

/** The largest size from `max` down to `min` at which every text wraps in `maxLines` and the stack fits `maxH`. */
export function fit(texts, width, max, { em, maxLines = Infinity, maxH = Infinity, lh = 1.2, gap = 0, min = 24, extra = 0 } = {}) {
  const list = texts.filter((t) => t !== undefined && t !== null && t !== "");
  const ok = (z) => list.every((t) => wrapCount(t, width, z, em) <= maxLines) && list.reduce((h, t) => h + wrapCount(t, width, z, em) * z * lh, 0) + gap * z * Math.max(0, list.length - 1) + extra <= maxH;
  let z = Math.floor(max);
  while (z > min && !ok(z)) z -= 1;
  return Math.max(min, z);
}
const linesAt = (text, width, z, em) => wrapCount(text, width, z, em);

// ---------------------------------------------------------------- the frame

const G = (ctx) => Math.round(30 * ctx.theme.scale);
const reading = (ctx) => ctx.theme.density === "reading";
const BODY_W = 1560, BODY_FS = 26, FN_FS = 22;

function kickerSize(ctx) { return Math.max(24, Math.round(26 * ctx.theme.scale)); }
const kickerH = (ctx) => kickerSize(ctx) * 1.25 + 22;

function h2Size(ctx, text, width = W) {
  const f = face(ctx.theme);
  return fit([text], width, 80 * ctx.theme.scale, { em: f.em, maxLines: 2, min: Math.round(40 * ctx.theme.scale) });
}

/** The height of the heading block (kicker pill and headline), 0 when there is none. */
function headH(s, ctx, title = s.title) {
  if (!title && !s.kicker) return 0;
  const f = face(ctx.theme);
  let h = 0;
  if (s.kicker) h += kickerH(ctx) + (title ? 18 : 0);
  if (title) { const z = h2Size(ctx, title); h += linesAt(title, W, z, f.em) * z * 1.08; }
  return h;
}

/** The height the frame leaves for the slide's main block, under the heading, above body, footnote and footer. */
function mainH(s, ctx, title = s.title, { width = W, head = true } = {}) {
  const b = bodyFace(ctx.theme), g = G(ctx);
  let h = FRAME_H - FOOT - g;
  if (head) { const hh = headH(s, ctx, title); if (hh) h -= hh + g; }
  if (s.footnote) h -= linesAt(s.footnote, Math.min(width, BODY_W), FN_FS, b.em) * FN_FS * 1.35 + g;
  if (reading(ctx) && s.body) h -= linesAt(s.body, Math.min(width, BODY_W), BODY_FS, b.em) * BODY_FS * 1.45 + g;
  return Math.floor(h * 0.97);
}

const kicker = (s, ctx, cls = "") => (s.kicker ? `<p class="ct-kicker ${cls}"><i class="ct-dot" aria-hidden="true"></i>${ctx.esc(s.kicker)}</p>` : "");
const bodyP = (s, ctx) => (s.body && reading(ctx) ? `<p class="ct-body">${ctx.inline(s.body)}</p>` : "");
const fnP = (s, ctx) => (s.footnote ? `<p class="ct-fn" data-role="footnote">${ctx.esc(s.footnote)}</p>` : "");

function chrome(ctx) {
  const pct = Math.round((ctx.index / Math.max(1, ctx.total)) * 100);
  return `<footer class="ct-foot" data-role="footnote"><span class="ct-foot-l">${ctx.deck.footer ? ctx.esc(ctx.deck.footer) : ""}</span><span class="ct-prog" aria-hidden="true"><i style="width:${pct}%"></i></span><span class="ct-count">${pad2(ctx.index)} / ${pad2(ctx.total)}</span></footer>`;
}

function head(s, ctx, title = s.title) {
  if (!title && !s.kicker) return "";
  return `<header class="ct-head">${kicker(s, ctx)}${title ? `<h2 class="ct-h2" style="font-size:${px(h2Size(ctx, title))}">${ctx.inline(title)}</h2>` : ""}</header>`;
}

/** A slide: ornaments, the heading, the main block (which takes the free height), body, footnote and footer. */
function page(s, ctx, main, { cls = "", orn = "", title = s.title, headless = false } = {}) {
  const h = headless ? "" : head(s, ctx, title);
  return `<div class="ct ${cls}">${orn}<div class="ct-frame">${h}<div class="ct-main">${main}</div>${bodyP(s, ctx)}${fnP(s, ctx)}${chrome(ctx)}</div></div>`;
}

const items = (arr, ctx, fn) => arr.map((it, i) => fn(it, i, ctx.step(i + 1))).join("");
const tintVar = (i) => `--tint:var(--t${i % 5})`;

// ---------------------------------------------------------------- hero slides: title, closing, section

function hero(s, ctx, { title, max, sub, contact, orn, variant }) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme), g = G(ctx);
  const width = 1150;
  const avail = mainH(s, ctx, null, { head: false, width });
  const subFs = Math.max(24, Math.round(40 * sc));
  const subH = sub ? linesAt(sub, width, subFs, b.em) * subFs * 1.35 + g : 0;
  // the contact pill: it breaks only where ctx.contact lets it (a space, or after @ / ,; never at a hyphen or
  // a dot), from 32 px (scaled) down to 24 px in at most 2 lines; past that, a DeckError naming the slide
  const cLines = (z) => wrapContact(plain(contact), { max: (width - 72) * 0.95, width: (w) => symbolWidth(w, { em: b.em * 1.1 }) * z });
  let cz = contact ? Math.round(Math.max(24, 32 * sc)) : 0;
  while (contact && cz > 24 && cLines(cz) > 2) cz -= 1;
  if (contact && cLines(cz) > 2) throw new DeckError(`slide ${ctx.index} (closing): the contact "${contact}" does not fit its pill in 2 lines even at 24 px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
  const contactH = contact ? cLines(cz) * cz * 1.3 + 32 + g : 0;
  const kH = s.kicker ? kickerH(ctx) + g : 0;
  const z = fit([title], width, max * sc, { em: f.em, maxLines: 3, lh: 1.04, maxH: avail - subH - contactH - kH, min: Math.round(48 * sc) });
  return page(s, ctx, `<div class="ct-hero">${kicker(s, ctx)}<h1 class="ct-h1" style="font-size:${px(z)}">${ctx.inline(title)}</h1>${sub ? `<p class="ct-lede" style="font-size:${px(subFs)}">${ctx.inline(sub)}</p>` : ""}${contact ? `<p class="ct-contact" style="font-size:${px(cz)}">${ctx.contact(contact)}</p>` : ""}</div>`, { cls: `is-hero ${variant}`, orn, headless: true });
}

function section(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), g = G(ctx);
  const num = s.number !== undefined && s.number !== null && String(s.number) !== "" ? String(s.number) : "";
  const avail = mainH(s, ctx, null, { head: false, width: 1180 });
  const nz = num ? Math.round(Math.min(250 * sc, 600 / (nLen(num, f.num) * f.num))) : 0;
  const pillW = num ? nLen(num, f.num) * f.num * nz + 2 * 72 * sc : 0;
  const tw = W - (num ? pillW + 80 : 0) - (num ? 0 : 420);
  const kH = s.kicker ? kickerH(ctx) + g : 0;
  const z = fit([s.title], tw, 150 * sc, { em: f.em, maxLines: 3, lh: 1.05, maxH: avail - kH, min: Math.round(48 * sc) });
  const pill = num ? `<div class="ct-sec-n" style="height:${px(nz * 1.45)};padding:0 ${px(72 * sc)}"><span style="font-size:${px(nz)}">${ctx.esc(num)}</span></div>` : "";
  return page(s, ctx, `<div class="ct-sec">${pill}<div class="ct-sec-t">${kicker(s, ctx)}<h1 class="ct-h1" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1></div></div>`, { cls: "is-orn is-sec", orn: strip(ctx.theme), headless: true });
}

// ---------------------------------------------------------------- lists

function agenda(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), g = G(ctx);
  const n = s.items.length, left = 500, right = W - left - 72;
  const avail = mainH(s, ctx, null, { head: false });
  const gap = Math.round(20 * sc), padY = Math.round(18 * sc), chip = Math.round(68 * sc);
  const tw = right - 2 * 36 - chip - 28;
  const want = (n <= 3 ? 56 : n <= 4 ? 50 : n <= 5 ? 46 : 42) * sc;
  const z = fit(s.items, tw, want, { em: f.em, maxLines: 2, lh: 1.15, maxH: avail - n * 2 * padY - (n - 1) * gap, min: 24 });
  const tz = Math.round(Math.min(132 * sc, (left - 10) / (6 * f.em * 1.06)));
  const rows = items(s.items, ctx, (t, i) => `<li class="ct-arow"><span class="ct-num" style="${tintVar(i)}">${pad2(i + 1)}</span><span class="ct-arow-t">${ctx.inline(t)}</span></li>`);
  return page(s, ctx, `<div class="ct-agenda" style="--gap:${px(gap)};--pady:${px(padY)};--chip:${px(chip)};--fs:${px(z)}"><div class="ct-agenda-l"><h2 class="ct-h1 ct-agenda-h" style="font-size:${px(tz)}">Agenda</h2>${strip(ctx.theme).replace('class="ct-orn ct-strip"', 'class="ct-orn ct-strip ct-strip-in"')}</div><ol class="ct-arows">${rows}</ol></div>`, { headless: true, cls: "is-agenda" });
}

function bullets(s, ctx) {
  const sc = ctx.theme.scale, b = bodyFace(ctx.theme);
  const n = s.items.length, gap = Math.round((n >= 6 ? 14 : 20) * sc), padY = Math.round((n >= 6 ? 13 : n === 5 ? 16 : 24) * sc), chip = Math.round((n >= 6 ? 56 : n === 5 ? 62 : 72) * sc);
  const tw = W - 2 * 44 - chip - 36;
  const want = (n <= 3 ? 54 : n === 4 ? 50 : n === 5 ? 46 : 42) * sc;
  const avail = mainH(s, ctx) - n * 2 * padY - (n - 1) * gap - n * 6 - 10; // borders and the pressed shadow
  // a row is as tall as its text or its number chip, whichever is taller
  const need = (z) => s.items.reduce((h, t) => h + Math.max(chip, linesAt(t, tw, z, b.em) * z * 1.3), 0);
  let z = Math.floor(want);
  while (z > 24 && need(z) > avail) z -= 1;
  const rows = items(s.items, ctx, (t, i, st) => `<li class="ct-card ct-row"${st}><span class="ct-num" style="${tintVar(i)}">${pad2(i + 1)}</span><span class="ct-row-t">${ctx.inline(t)}</span></li>`);
  return page(s, ctx, `<ol class="ct-rows" style="--gap:${px(gap)};--pady:${px(padY)};--chip:${px(chip)};--fs:${px(z)}">${rows}</ol>`);
}

// ---------------------------------------------------------------- cards

function cardsRow(s, ctx, { process = false } = {}) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme), g = G(ctx);
  const n = s.items.length, gap = process ? 76 : 32, pad = Math.round((n >= 4 ? 32 : 40) * sc);
  const inner = (W - gap * (n - 1)) / n - 2 * pad;
  const avail = mainH(s, ctx) - 2 * pad - 18; // borders and the pressed shadow
  const chipH = 48 * sc + 6;
  const hWant = (n <= 2 ? 60 : n === 3 ? 52 : 46) * sc;
  const hz = fit(s.items.map((it) => it.title), inner, hWant, { em: f.em, maxLines: 3, lh: 1.1, min: Math.max(26, Math.round(30 * sc)) });
  const titleH = Math.max(...s.items.map((it) => linesAt(it.title, inner, hz, f.em))) * hz * 1.1;
  const bWant = (n <= 2 ? 48 : n === 3 ? 44 : 40) * sc;
  const cardMin = reading(ctx) ? 24 : 26; // the family's speaker floor for multi-item card bodies
  const bz = Math.min(...s.items.map((it) => fit([it.body], inner, bWant, { em: b.em, lh: 1.38, maxH: avail - chipH - titleH - 2 * Math.round(22 * sc), min: cardMin })));
  const bodyH = Math.max(...s.items.map((it) => linesAt(it.body, inner, bz, b.em))) * bz * 1.38;
  // the number disc takes the height the words leave, so short cards are not empty
  const disc = Math.round(Math.max(48 * sc, Math.min(220 * sc, inner * 0.7, avail - titleH - bodyH - 2 * Math.round(22 * sc) - 24)));
  const cards = items(s.items, ctx, (it, i, st) => `<li class="ct-card ct-col${process ? "" : " is-tint"}"${st} style="${tintVar(i)}"><span class="ct-disc${process ? " is-accent" : ""}" style="width:${disc}px;height:${disc}px;font-size:${Math.max(24, Math.round(disc * 0.4))}px">${pad2(i + 1)}</span><div class="ct-col-w"><h3 class="ct-h3">${ctx.inline(it.title)}</h3><p class="ct-txt">${ctx.inline(it.body)}</p></div>${process && i < n - 1 ? arrowButton(ctx.theme) : ""}</li>`);
  return page(s, ctx, `<ol class="ct-cols${process ? " is-proc" : ""}" style="--n:${n};--gap:${gap}px;--pad:${px(pad)};--h3:${px(hz)};--fs:${px(bz)}">${cards}</ol>`);
}

const meterOf = (it) => { const m = /^\s*(\d+(?:\.\d+)?)\s*%\s*$/.exec(String(it.value ?? "")); return m && +m[1] <= 100 ? +m[1] : null; };
const meterHtml = (m) => (m === null ? "" : `<span class="ct-meter" aria-hidden="true"><i data-mark="bar" style="width:${Math.max(4, m)}%"></i></span>`);

/** Stats: one or two big cards side by side; three or four as capsule rows (a value chip, then the label). */
function stats(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme);
  const n = s.items.length;
  const longest = Math.max(...s.items.map((it) => nLen(it.value, f.num)));
  const avail = mainH(s, ctx);
  if (n <= 2) {
    const gap = 40, pad = Math.round(56 * sc);
    const inner = (W - gap * (n - 1)) / n - 2 * pad;
    const vz = Math.round(Math.max(48, Math.min(230 * sc, inner / (longest * f.num * 1.04), (avail - 2 * pad) * 0.5)));
    const lz = Math.min(...s.items.map((it) => fit([it.label], inner, 50 * sc, { em: b.em, lh: 1.3, maxH: avail - 2 * pad - vz * 1.05 - 90 })));
    const cards = items(s.items, ctx, (it, i, st) => `<li class="ct-card ct-stat"${st}><p class="ct-stat-v" style="font-size:${px(vz)}">${ctx.esc(it.value)}</p>${meterHtml(meterOf(it))}<p class="ct-stat-l">${ctx.inline(it.label)}</p></li>`);
    return page(s, ctx, `<ol class="ct-cols ct-stats" style="--n:${n};--gap:${gap}px;--pad:${px(pad)};--fs:${px(lz)}">${cards}</ol>`);
  }
  const gap = Math.round(22 * sc), padY = Math.round(20 * sc), padX = Math.round(28 * sc);
  const rowH = (avail - gap * (n - 1)) / n;
  const vz = Math.round(Math.max(40, Math.min(104 * sc, (rowH - 2 * padY) / 1.3 - 8)));
  const chipW = Math.ceil(longest * f.num * vz) + 2 * Math.round(40 * sc);
  const lw = W - 2 * padX - chipW - 48;
  const anyMeter = s.items.some((it) => meterOf(it) !== null);
  const lz = Math.min(...s.items.map((it) => fit([it.label], lw, 46 * sc, { em: b.em, lh: 1.28, maxLines: 2, maxH: rowH - 2 * padY - (anyMeter ? 40 : 0) })));
  const rows = items(s.items, ctx, (it, i, st) => `<li class="ct-card ct-srow"${st}><p class="ct-srow-v" style="font-size:${px(vz)};${tintVar(i)}">${ctx.esc(it.value)}</p><div class="ct-srow-w"><p class="ct-stat-l">${ctx.inline(it.label)}</p>${meterHtml(meterOf(it))}</div></li>`);
  return page(s, ctx, `<ol class="ct-srows" style="--gap:${px(gap)};--pady:${px(padY)};--padx:${px(padX)};--chipw:${chipW}px;--fs:${px(lz)}">${rows}</ol>`);
}

function bignumber(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme), g = G(ctx);
  const num = String(s.number);
  const avail = mainH(s, ctx, null, { head: false });
  const kH = s.kicker ? kickerH(ctx) + g : 0;
  const padX = Math.round(80 * sc);
  let nz = Math.round(Math.min(380 * sc, (1560 - 2 * padX) / (nLen(num, f.num) * f.num), (avail - kH) * 0.7 / 1.3));
  const pillW = nLen(num, f.num) * f.num * nz + 2 * padX;
  const side = pillW <= 1000; // a short number: the label sits beside the pill
  const lw = side ? W - pillW - 80 : 1500;
  const lz = fit([s.label], lw, (side ? 76 : 60) * sc, { em: b.em, lh: 1.22, maxLines: side ? 5 : 2, maxH: side ? nz * 1.3 : avail - kH - nz * 1.3 - g });
  return page(s, ctx, `<div class="ct-big${side ? " is-side" : ""}">${kicker(s, ctx)}<div class="ct-big-row"><div class="ct-big-pill" style="height:${px(nz * 1.3)};padding:0 ${px(padX)}"><span class="ct-big-n" style="font-size:${px(nz)}">${ctx.esc(num)}</span></div><p class="ct-big-l" style="font-size:${px(lz)}">${ctx.inline(s.label)}</p></div></div>`, { headless: true, cls: "is-big" });
}

function statement(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), g = G(ctx);
  const padY = Math.round(60 * sc), padX = 84;
  const avail = mainH(s, ctx, null, { head: false }) - 2 * padY - 84 - g;
  const tw = W - 2 * padX;
  const z = fit([s.text], tw, (words(s.text) <= 14 ? 112 : 90) * Math.max(sc, 0.9), { em: f.em, lh: 1.14, maxH: avail, min: 32 });
  return page(s, ctx, `<div class="ct-card ct-stmt" style="padding:${px(padY)} ${padX}px"><div class="ct-stmt-top">${kicker(s, ctx)}${chipMark(ctx.theme)}</div><p class="ct-stmt-t" style="font-size:${px(z)}">${ctx.inline(s.text)}</p></div>`, { headless: true });
}

function quote(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), g = G(ctx);
  const padY = Math.round(64 * sc), padL = 230, padR = 88;
  const whoH = s.who ? Math.max(24, 30 * sc) * 1.25 + 24 + g : 0;
  const avail = mainH(s, ctx, null, { head: false }) - 2 * padY - whoH;
  const n = words(s.text);
  const big = Math.max(sc, 0.9);
  const z = fit([s.text], W - padL - padR, (n <= 22 ? 104 : n <= 40 ? 78 : 60) * big, { em: f.em * 0.96, lh: 1.3, maxH: avail, min: 28 });
  return page(s, ctx, `<figure class="ct-card ct-quote" style="padding:${px(padY)} ${padR}px ${px(padY)} ${padL}px">${quoteMark(ctx.theme)}<blockquote class="ct-q" style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>${s.who ? `<figcaption class="ct-who"><i class="ct-dot" aria-hidden="true"></i>${ctx.esc(s.who)}</figcaption>` : ""}</figure>`, { headless: true });
}

function comparison(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme);
  const gap = 40, pad = Math.round(48 * sc);
  const inner = (W - gap) / 2 - 2 * pad;
  const hz = fit([s.left.title, s.right.title], inner, 62 * sc, { em: f.em, maxLines: 2, lh: 1.1, min: 30 });
  const hH = Math.max(linesAt(s.left.title, inner, hz, f.em), linesAt(s.right.title, inner, hz, f.em)) * hz * 1.1 + Math.round(28 * sc);
  const avail = mainH(s, ctx) - 2 * pad - hH;
  const tw = inner - 56;
  const most = Math.max(s.left.items.length, s.right.items.length);
  const want = (most <= 3 ? 56 : most === 4 ? 50 : 44) * sc;
  const z = Math.min(...["left", "right"].map((k) => fit(s[k].items, tw, want, { em: b.em, lh: 1.32, gap: 0.6, maxH: avail, min: reading(ctx) ? 24 : 26 })));
  const side = (k, j) => `<div class="ct-card ct-cmp-c${j ? " is-pick" : ""}"><h3 class="ct-cmp-h" style="font-size:${px(hz)}">${ctx.inline(s[k].title)}</h3><ul class="ct-cmp-l">${s[k].items.map((t) => `<li><i class="ct-mark" aria-hidden="true"></i><span>${ctx.inline(t)}</span></li>`).join("")}</ul></div>`;
  return page(s, ctx, `<div class="ct-cmp" style="--pad:${px(pad)};--fs:${px(z)}">${side("left", 0)}${side("right", 1)}</div>`);
}

// ---------------------------------------------------------------- charts and time

function capsuleBars(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme);
  const n = s.data.length, unit = s.unit ?? "";
  const padY = Math.round(44 * sc), padX = 56;
  const avail = mainH(s, ctx) - 2 * padY;
  const rowH = Math.min(126 * sc, avail / n);
  const lab = Math.max(24, Math.round(Math.min(38 * sc, rowH * 0.4)));
  const labels = s.data.map((d) => fmt(d.value, unit));
  const val = Math.max(24, Math.round(Math.min(44 * sc, rowH * 0.46)));
  const labW = Math.min(460, Math.ceil(Math.max(...s.data.map((d) => nLen(d.label, b.em + 0.04))) * (b.em + 0.04) * lab) + 12);
  const valW = Math.ceil(Math.max(...labels.map((l) => nLen(l, f.num))) * f.num * val) + 12;
  const max = Math.max(...s.data.map((d) => d.value));
  const bar = Math.round(Math.min(64 * sc, rowH * 0.56));
  const rows = s.data.map((d, i) => {
    const w = max > 0 && d.value > 0 ? Math.max(5, (d.value / max) * 100) : 0;
    return `<li class="ct-bar-row"><span class="ct-bar-lab">${ctx.esc(d.label)}</span><span class="ct-bar-track">${w ? `<i class="${d.value === max ? "is-top" : ""}" data-mark="bar" style="width:${w.toFixed(1)}%"></i>` : ""}</span><span class="ct-bar-val">${ctx.esc(labels[i])}</span></li>`;
  }).join("");
  return `<ol class="ct-card ct-bars" style="padding:${px(padY)} ${padX}px;--rows:${n};--lab:${px(lab)};--val:${px(val)};--labw:${labW}px;--valw:${valW}px;--bar:${px(bar)}">${rows}</ol>`;
}

function engineChart(kind, s, ctx) {
  const t = tones(ctx.theme), sc = ctx.theme.scale;
  const padY = Math.round(40 * sc), padX = 56;
  const width = W - 2 * padX, height = Math.max(260, mainH(s, ctx) - 2 * padY);
  const fsz = Math.max(24, Math.round(34 * sc));
  const svg = ctx.chart[kind](s.data, {
    width, height, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: fsz, title: s.title,
    colors: { bar: t.accent, line: t.accent, axis: t.outline ? t.line : t.mutedPaper, label: t.ink, value: t.ink, dot: t.accent, highlight: t.accent, surface: t.paper },
    lineWidth: 7, axisWidth: 3, dot: 11, valueWeight: 700, radius: 14,
  });
  return `<div class="ct-card ct-chart" style="padding:${px(padY)} ${padX}px">${svg}</div>`;
}

function timeline(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme);
  const n = s.items.length, gap = 28, pad = Math.round(36 * sc);
  const colW = (W - gap * (n - 1)) / n, inner = colW - 2 * pad;
  // when: a chip over the track; what: a card under it that hugs its words
  const whenZ = fit(s.items.map((it) => it.when), colW - 60, (n <= 4 ? 48 : 40) * sc, { em: f.em, maxLines: 1, min: 24 });
  const avail = mainH(s, ctx) - (whenZ * 1.2 + 20) - 24 - 64 - 30 - 2 * pad;
  const z = Math.min(...s.items.map((it) => fit([it.what], inner, (n <= 3 ? 64 : n === 4 ? 54 : n === 5 ? 48 : 42) * Math.max(sc, 0.9), { em: b.em, lh: 1.3, maxH: Math.min(avail, 560) })));
  // the track: a link from each node to the next, drawn at the nodes' centre line
  const t = tones(ctx.theme);
  const linkTop = Math.round(whenZ * 1.2 + 20 + (t.outline ? 5 : 0) + 24 + 32 - 8);
  const cols = items(s.items, ctx, (it, i, st) => `<li${st}>${i < n - 1 ? `<i class="ct-tl-link" aria-hidden="true" style="top:${linkTop}px;width:${Math.round(colW + gap)}px"></i>` : ""}<p class="ct-when" style="font-size:${px(whenZ)};${tintVar(i)}">${ctx.esc(it.when)}</p><span class="ct-tl-node${i === n - 1 ? " is-last" : ""}" aria-hidden="true"></span><div class="ct-card ct-tl-card"><p class="ct-what">${ctx.inline(it.what)}</p></div></li>`);
  return page(s, ctx, `<div class="ct-tl" style="--n:${n};--gap:${gap}px;--pad:${px(pad)};--fs:${px(z)}"><ol class="ct-tl-cols">${cols}</ol></div>`);
}

// ---------------------------------------------------------------- media and people

function image(s, ctx) {
  const sc = ctx.theme.scale, b = bodyFace(ctx.theme);
  const capW = 540, pad = Math.round(44 * sc);
  const avail = mainH(s, ctx, null, { head: false }) - 2 * pad;
  const cz = s.caption ? fit([s.caption], capW - 2 * pad, 42 * sc, { em: b.em, lh: 1.36, maxH: avail }) : 0;
  return page(s, ctx, `<div class="ct-img${s.caption ? " has-cap" : ""}"><figure class="ct-photo"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></figure>${s.caption ? `<div class="ct-card ct-cap is-tint" style="--tint:var(--t1);padding:${px(pad)}"><p class="ct-cap-t" style="font-size:${px(cz)}">${ctx.inline(s.caption)}</p></div>` : ""}</div>`, { headless: true });
}

function team(s, ctx) {
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme);
  const n = s.items.length, cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const gap = 32, pad = Math.round(36 * sc);
  const cardH = (mainH(s, ctx) - gap * (rows - 1)) / rows, cardW = (W - gap * (cols - 1)) / cols;
  // profile cards: the face on top when the cards are narrow, beside the words when they are wide (2 x 2)
  const vertical = cols !== 2;
  let av = vertical ? 0 : Math.round(Math.min(180 * sc, cardH - 2 * pad));
  const inner = cardW - 2 * pad - (vertical ? 0 : av + 36);
  const nz = fit(s.items.map((it) => it.name), inner, (n <= 3 ? 56 : 48) * sc, { em: f.em, maxLines: 2, lh: 1.1, min: 28 });
  const rz = fit(s.items.map((it) => it.role), inner, (n <= 3 ? 38 : 34) * sc, { em: b.em, maxLines: 3, lh: 1.3, min: 24 });
  const textH = Math.max(...s.items.map((it) => linesAt(it.name, inner, nz, f.em))) * nz * 1.1 + 10 + Math.max(...s.items.map((it) => linesAt(it.role, inner, rz, b.em))) * rz * 1.3;
  if (vertical) av = Math.round(Math.max(72, Math.min(220 * sc, cardH - 2 * pad - textH - 30)));
  const cards = s.items.map((it, i) => {
    const ini = String(it.name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const pic = it.photo ? `<img class="ct-face" src="${ctx.img(it.photo)}" alt="">` : `<span class="ct-face ct-ini" style="${tintVar(i)};font-size:${px(av * 0.36)}" aria-hidden="true">${ctx.esc(ini)}</span>`;
    return `<li class="ct-card ct-member">${pic}<div class="ct-member-w"><h3 class="ct-name">${ctx.esc(it.name)}</h3><p class="ct-role">${ctx.esc(it.role)}</p></div></li>`;
  }).join("");
  return page(s, ctx, `<ol class="ct-team${vertical ? " is-vert" : ""}" style="--c:${cols};--gap:${gap}px;--pad:${px(pad)};--av:${px(av)};--name:${px(nz)};--role:${px(rz)}">${cards}</ol>`);
}

// ---------------------------------------------------------------- signature: tag cloud

export const TAG_LIMITS = { min: 5, max: 12, words: 4, chars: 24, title: 10, heavy: 3 };
const ROT = [-2.5, 2, -1.5, 2.5, -2, 1.5, -1, 2, -2.5, 1, -2, 2.5];
const NUDGE = [-6, 8, -4, 6, 8, -8, 4, -6, 6, -8, 6, -4];

/** The tags of a tag-cloud slide and their weights (3 heavy, 2 medium, 1 light), checked against its own limits. */
export function cloudTags(s, at) {
  if (s.extra !== undefined && !Array.isArray(s.extra)) throw new DeckError(`${at}: extra must be an array of short tags`);
  const tags = [...(s.items ?? []), ...(s.extra ?? [])];
  if (tags.length < TAG_LIMITS.min || tags.length > TAG_LIMITS.max) throw new DeckError(`${at}: ${TAG_LIMITS.min} to ${TAG_LIMITS.max} tags (items plus extra), got ${tags.length}`);
  tags.forEach((t, j) => {
    if (typeof t !== "string" || !t.trim()) throw new DeckError(`${at}: tag ${j + 1} must be text`);
    if (words(t) > TAG_LIMITS.words) throw new DeckError(`${at}: tag ${j + 1} at most ${TAG_LIMITS.words} words, got ${words(t)}`);
    if (plain(t).length > TAG_LIMITS.chars) throw new DeckError(`${at}: tag ${j + 1} at most ${TAG_LIMITS.chars} characters, got ${plain(t).length}`);
  });
  if (words(s.title) > TAG_LIMITS.title) throw new DeckError(`${at}: the headline is at most ${TAG_LIMITS.title} words, got ${words(s.title)}`);
  let weights;
  if (s.weights !== undefined) {
    if (!Array.isArray(s.weights) || s.weights.length !== tags.length) throw new DeckError(`${at}: weights must list one weight (1, 2 or 3) per tag, ${tags.length} in all`);
    s.weights.forEach((w, j) => { if (![1, 2, 3].includes(w)) throw new DeckError(`${at}: weight ${j + 1} must be 1, 2 or 3, got ${JSON.stringify(w)}`); });
    weights = s.weights;
  } else weights = tags.map((_, j) => (j === 0 ? 3 : j < (s.items ?? []).length ? 2 : 1));
  const heavy = weights.filter((w) => w === 3).length;
  if (heavy > TAG_LIMITS.heavy) throw new DeckError(`${at}: at most ${TAG_LIMITS.heavy} tags of weight 3, got ${heavy}`);
  return { tags, weights };
}

// speaker type floors for the cloud: every tag is at least 32 px when presented, 24 px when read
export const TAG_FLOOR = { speaker: 32, reading: 24 };

/**
 * Size and split the pills: tags alternate above and below the headline; each band is one row or two rows
 * split where the longer row is shortest. The pills grow when there is room (up to 1.9x) and shrink until
 * both bands keep to two rows and the slide fits, never below the density's floor. Throws a DeckError
 * naming the slide when even the floor does not fit.
 */
export function planCloud({ tags, weights, titleH, avail, sc = 1, displayEm, bodyEm, floor = 32, at = "tag-cloud", width = W }) {
  const base = { 3: { fs: 64, px: 46, py: 20, em: displayEm }, 2: { fs: 48, px: 38, py: 16, em: displayEm }, 1: { fs: 36, px: 32, py: 14, em: bodyEm + 0.03 } };
  const gapX = 28, rowGap = 40, bandGap = Math.round(56 * sc);
  const size = (w, k) => {
    const p = base[w];
    const fs = Math.max(floor, Math.round(p.fs * sc * k));
    return { fs, padX: Math.round((fs * p.px) / p.fs), padY: Math.round((fs * p.py) / p.fs), em: p.em };
  };
  const widthOf = (i, k) => { const z = size(weights[i], k); return nLen(plain(tags[i]), z.em) * z.em * 1.06 * z.fs + 2 * z.padX + 6; };
  const heightOf = (i, k) => { const z = size(weights[i], k); return z.fs * 1.2 + 2 * z.padY + 4; };
  const rowW = (r, k) => r.reduce((a, i) => a + widthOf(i, k), 0) + gapX * Math.max(0, r.length - 1);
  const band = (idx, k) => {
    let rows = [idx];
    if (rowW(idx, k) > width) {
      rows = null;
      for (let c = 1; c < idx.length; c++) {
        const r = [idx.slice(0, c), idx.slice(c)];
        if (r.some((x) => rowW(x, k) > width)) continue;
        if (!rows || Math.max(rowW(r[0], k), rowW(r[1], k)) < Math.max(rowW(rows[0], k), rowW(rows[1], k))) rows = r;
      }
      if (!rows) return { rows: 3, h: Infinity, split: [idx] }; // does not fit in two rows at this size
    }
    const h = rows.reduce((a, r) => a + Math.max(...r.map((i) => heightOf(i, k))), 0) + rowGap * (rows.length - 1);
    return { rows: rows.length, h, split: rows };
  };
  const top = [], bot = [];
  tags.forEach((_, i) => (i % 2 ? bot : top).push(i));
  const ok = (k) => band(top, k).rows <= 2 && band(bot, k).rows <= 2 && band(top, k).h + band(bot, k).h + titleH + 2 * bandGap <= avail;
  let k = 1.9;
  while (k > 0.3 && !ok(k)) k -= 0.04;
  if (!ok(k)) throw new DeckError(`${at}: the tags do not fit in two rows above and two below the headline at ${floor} px; use fewer or shorter tags, or a shorter headline`);
  return { k, size, gapX, rowGap, bandGap, top: band(top, k).split, bot: band(bot, k).split };
}

function tagCloud(s, ctx) {
  const at = `slide ${ctx.index}: tag-cloud`;
  const { tags, weights } = cloudTags(s, at);
  const sc = ctx.theme.scale, f = face(ctx.theme), b = bodyFace(ctx.theme);
  const avail = mainH(s, ctx, null, { head: false });
  const hz = fit([s.title], 1440, (tags.length <= 7 ? 116 : 96) * sc, { em: f.em, maxLines: 2, lh: 1.06, min: 40 });
  const titleH = linesAt(s.title, 1440, hz, f.em) * hz * 1.06 + (s.kicker ? kickerH(ctx) + 18 : 0);
  const plan = planCloud({ tags, weights, titleH, avail, sc, displayEm: f.em, bodyEm: b.em, floor: reading(ctx) ? TAG_FLOOR.reading : TAG_FLOOR.speaker, at });
  const pill = (i) => {
    const z = plan.size(weights[i], plan.k);
    const cls = weights[i] === 3 ? "is-w3" : weights[i] === 2 ? "is-w2" : "is-w1";
    return `<li class="ct-pill ${cls}"${ctx.step(i + 1)} style="font-size:${z.fs}px;padding:${z.padY}px ${z.padX}px;--r:${ROT[i % ROT.length]}deg;--y:${NUDGE[i % NUDGE.length]}px;${tintVar(i)}">${ctx.inline(tags[i])}</li>`;
  };
  const bandHtml = (rows, cls) => `<div class="ct-band ${cls}" style="--gx:${plan.gapX}px;--gy:${plan.rowGap}px">${rows.map((r) => `<ul class="ct-band-row">${r.map(pill).join("")}</ul>`).join("")}</div>`;
  return page(s, ctx, `<div class="ct-cloud" style="--bg:${plan.bandGap}px">${bandHtml(plan.top, "is-top")}<div class="ct-cloud-h">${kicker(s, ctx)}<h2 class="ct-cloud-t" style="font-size:${px(hz)}">${ctx.inline(s.title)}</h2></div>${bandHtml(plan.bot, "is-bot")}</div>`, { headless: true, cls: "is-cloud" });
}

// ---------------------------------------------------------------- the table

export const layouts = {
  title: (s, ctx) => hero(s, ctx, { title: s.title, max: words(s.title) <= 4 ? 168 : 136, sub: s.subtitle, orn: cluster(ctx.theme, 0), variant: "is-title" }),
  agenda,
  section,
  statement,
  bullets,
  columns: (s, ctx) => cardsRow(s, ctx),
  bignumber,
  stats,
  bars: (s, ctx) => page(s, ctx, s.data.some((d) => d.value < 0) ? engineChart("bars", s, ctx) : capsuleBars(s, ctx)),
  line: (s, ctx) => page(s, ctx, engineChart("line", s, ctx)),
  timeline,
  process: (s, ctx) => cardsRow(s, ctx, { process: true }),
  comparison,
  quote,
  image,
  team,
  closing: (s, ctx) => hero(s, ctx, { title: s.title, max: words(s.title) <= 4 ? 156 : 124, sub: s.subtitle, contact: s.contact, orn: cluster(ctx.theme, 1), variant: "is-closing" }),
  "tag-cloud": tagCloud,
};
