// The layouts of ruled-table-deck. Every slide is a ruled sheet: a mono running head over a hairline, the
// content between heavy rules (top and bottom) with hairlines between rows, and a mono foot with the page.
// Type sizes are worked out here from the bundled faces' real widths (measure.mjs) so the longest text the
// schema allows still fits; rows then stretch to fill the sheet.
import { DeckError } from "./deck/build.mjs";
import { fmt } from "./deck/charts.mjs";
import { longestContactRun } from "./deck/measure.mjs";
import { contactLines, fitSize, lineCount, textWidth } from "./measure.mjs";
import { tones, weightsFor } from "./palettes.mjs";
import { cropMarks, quoteMark, arrowHead } from "./ornaments.mjs";

// ---------------------------------------------------------------- geometry (px at 1920 x 1080)

export const SAFE = { x: 96, y: 64 };
const W = 1920 - 2 * SAFE.x; // 1728: the measure of every sheet
const FRAME_H = 1080 - 2 * SAFE.y; // 952
const RUN_H = 20 * 1.3 + 14 + 2; // running head: one mono line, its padding and hairline
const HEAVY = 6, MID = 3, HAIR = 2;

const pad2 = (n) => String(n).padStart(2, "0");
const words = (t) => String(t ?? "").trim().split(/\s+/).filter(Boolean).length;
const plain = (t) => String(t ?? "").replace(/\*\*|\*/g, "");
const fs = (px) => `font-size:${Math.round(px)}px`;

/** The faces of the theme, as measure.mjs takes them. */
function faces(ctx) {
  const f = ctx.theme.fonts;
  const w = weightsFor(f.display.family);
  return {
    big: { family: f.display.family, weight: w.big, track: w.track, font: f.display },
    // the stats values and bar values: set with tabular figures (css.mjs), so measured with them
    fig: { family: f.display.family, weight: w.big, track: w.track, font: f.display, tnum: true },
    term: { family: f.display.family, weight: w.term, track: w.track / 2, font: f.display },
    body: { family: f.body.family, weight: 400, font: f.body },
    mono: { family: (f.mono ?? f.body).family, weight: 400, font: f.mono ?? f.body },
    caps: { family: (f.mono ?? f.body).family, weight: 400, caps: true, track: 0.08, font: f.mono ?? f.body },
  };
}

const reading = (ctx) => ctx.theme.density === "reading";
const sc = (ctx) => ctx.theme.scale;
/** A speaker size scaled for the density, never under the 24 px minimum. */
const z = (ctx, n) => Math.max(24, Math.round(n * sc(ctx)));

// ---------------------------------------------------------------- the sheet: running head, foot, notes

function footLines(ctx) {
  const F = faces(ctx);
  return ctx.deck.footer ? Math.max(1, lineCount(ctx.deck.footer, F.caps, 20, W - 260)) : 1;
}
const fnHeight = (s, ctx) => (s.footnote ? lineCount(s.footnote, faces(ctx).body, 20, 1500) * 20 * 1.35 + 18 * sc(ctx) : 0);
const bodyHeight = (s, ctx) => (s.body && reading(ctx) ? lineCount(s.body, faces(ctx).body, 24, 1500) * 24 * 1.42 + 22 * sc(ctx) : 0);

/** The height free for a slide's main block, between the running head and the notes and foot. */
export function mainHeight(s, ctx) {
  const foot = HAIR + 14 + footLines(ctx) * 26;
  const h = FRAME_H - RUN_H - 40 * sc(ctx) - foot - 28 * sc(ctx) - fnHeight(s, ctx) - bodyHeight(s, ctx);
  return Math.floor(h * 0.97);
}

/** Section the slide sits in: the last section slide at or before it. */
function sections(ctx) {
  return ctx.deck.slides.map((x, i) => ({ s: x, page: i + 1 })).filter((x) => x.s.layout === "section");
}

const KIND = { bars: "Fig.", line: "Fig.", image: "Plate", "index-table": "Table", comparison: "Table", stats: "Table" };
/** The catalogue tag in the running head: Table 2, Fig. 3, Plate 1, or the section the slide belongs to. */
function runTag(ctx) {
  const lay = ctx.deck.slides[ctx.index - 1].layout;
  const kind = KIND[lay];
  if (kind) {
    const n = ctx.deck.slides.slice(0, ctx.index).filter((x) => KIND[x.layout] === kind).length;
    return `${kind} ${n}`;
  }
  if (lay === "title" || lay === "section") return "";
  const sec = sections(ctx).filter((x) => x.page < ctx.index).at(-1);
  if (!sec) return "";
  const no = sec.s.number ?? pad2(sections(ctx).indexOf(sec) + 1);
  return clip(`§ ${no} ${plain(sec.s.title)}`, 52);
}
/** Shorten at a word to `n` characters, with an ellipsis (never a CSS clip). */
function clip(t, n) {
  const s = String(t ?? "").trim();
  if (s.length <= n) return s;
  const cut = s.slice(0, n - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), Math.floor(n / 2))).trim()}…`;
}

function sheet(s, ctx, inner, cls = "") {
  const title = clip(ctx.deck.title, 56);
  const tag = runTag(ctx);
  const run = `<header class="rt-run" data-role="footnote"><span class="rt-run-l">${ctx.esc(title)}</span><span class="rt-run-r">${ctx.esc(tag)}</span></header>`;
  const body = s.body && reading(ctx) ? `<p class="rt-body">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="rt-fn" data-role="footnote">${ctx.esc(s.footnote)}</p>` : "";
  const foot = `<footer class="rt-foot" data-role="footnote"><span class="rt-foot-l">${ctx.deck.footer ? ctx.esc(ctx.deck.footer) : ""}</span><span class="rt-pg">${pad2(ctx.index)} / ${pad2(ctx.total)}</span></footer>`;
  return `<div class="rt ${cls}">${cropMarks(ctx.theme)}<div class="rt-frame">${run}<div class="rt-main">${inner}</div>${body}${fn}${foot}</div></div>`;
}

/** Kicker and slide heading; returns { html, h } with the height they take, gap below included. */
function head(s, ctx, title = s.title, { max = 80, width = W } = {}) {
  const F = faces(ctx);
  let h = 0, html = "";
  if (s.kicker) { html += `<p class="rt-kicker">${ctx.esc(s.kicker)}</p>`; h += 24 * 1.25 + 14; }
  if (title) {
    const size = fitSize(title, F.big, { width, max: max * sc(ctx), min: Math.max(32, 44 * sc(ctx)), maxLines: 2, lh: 1.06 });
    html += `<h2 class="rt-h2" style="${fs(size)}">${ctx.inline(title)}</h2>`;
    h += lineCount(title, F.big, size, width) * size * 1.06;
  }
  if (!html) return { html: "", h: 0 };
  return { html: `<div class="rt-head">${html}</div>`, h: h + 34 * sc(ctx) };
}

/** Accent figures: the display accent at 48 px and up, the lifted text accent below. */
const accentCls = (size) => (size >= 48 ? "acc-big" : "acc");

// ---------------------------------------------------------------- the signature: index table

// Limits beyond the columns fallback's: rows are narrower than columns, and up to eight share a sheet.
// Speaker density holds the type at 40 px for terms and 32 px for descriptions (SPEAKER_MIN), so its
// limits are tighter and it takes at most 7 rows; reading density sets type down to the 24 px floor.
export const INDEX_LIMITS = {
  rows: { speaker: [3, 7], reading: [3, 8] },
  term: { speaker: { 4: 6, 7: 3 }, reading: { 4: 6, 6: 6, 8: 4 } }, // words, by row count up to
  body: { speaker: { 4: 12, 7: 6 }, reading: { 4: 24, 6: 16, 8: 10 } },
  meta: 24, // characters
  no: 4, // characters
  label: 18, // characters, each column head
};
export const SPEAKER_MIN = { term: 40, body: 32 };
const byRows = (table, n) => table[Object.keys(table).map(Number).find((k) => n <= k)];

function indexRows(s, ctx) {
  const at = `slide ${ctx.index}: index-table`;
  if (s.extra !== undefined && !Array.isArray(s.extra)) throw new DeckError(`${at}: extra must be an array of rows`);
  const rows = [...(s.items ?? []), ...(s.extra ?? [])];
  const density = reading(ctx) ? "reading" : "speaker";
  const [lo, hi] = INDEX_LIMITS.rows[density];
  if (rows.length < lo || rows.length > hi) throw new DeckError(`${at}: ${lo} to ${hi} rows (items plus extra) in ${density} density, got ${rows.length}`);
  const n = rows.length;
  const termMax = byRows(INDEX_LIMITS.term[density], n);
  const bodyMax = byRows(INDEX_LIMITS.body[density], n);
  rows.forEach((r, j) => {
    const row = `${at}: row ${j + 1}`;
    if (!r || typeof r !== "object" || typeof r.title !== "string" || !r.title.trim() || typeof r.body !== "string" || !r.body.trim()) throw new DeckError(`${row} needs a title and a body, both text`);
    if (words(r.title) > termMax) throw new DeckError(`${row}: title at most ${termMax} words with ${n} rows, got ${words(r.title)}`);
    if (words(r.body) > bodyMax) throw new DeckError(`${row}: body at most ${bodyMax} words with ${n} rows, got ${words(r.body)}`);
    if (r.meta !== undefined && String(r.meta).length > INDEX_LIMITS.meta) throw new DeckError(`${row}: meta at most ${INDEX_LIMITS.meta} characters, got ${String(r.meta).length}`);
    if (r.no !== undefined && String(r.no).length > INDEX_LIMITS.no) throw new DeckError(`${row}: no at most ${INDEX_LIMITS.no} characters, got ${String(r.no).length}`);
  });
  if (s.mark !== undefined && !(Number.isInteger(s.mark) && s.mark >= 1 && s.mark <= n)) throw new DeckError(`${at}: mark must be a row number from 1 to ${n}, got ${JSON.stringify(s.mark)}`);
  if (s.labels !== undefined) {
    if (!s.labels || typeof s.labels !== "object" || Array.isArray(s.labels)) throw new DeckError(`${at}: labels must be an object like { "no": "No.", "title": "Entry", "body": "Description", "meta": "Note" }`);
    for (const [k, v] of Object.entries(s.labels)) {
      if (!["no", "title", "body", "meta"].includes(k)) throw new DeckError(`${at}: labels.${k} is not a column (no, title, body, meta)`);
      if (typeof v !== "string" || v.length > INDEX_LIMITS.label) throw new DeckError(`${at}: labels.${k} must be text of at most ${INDEX_LIMITS.label} characters`);
    }
  }
  return rows;
}

/**
 * index-table: a ruled table of 3-8 rows, each a number, a term, a description and an optional metadata
 * column, under mono column heads. Fields: title, kicker?, items (1-4 x { title, body, meta?, no? }),
 * extra? (more rows, same shape), labels? ({ no, title, body, meta }), mark? (the row number to set off).
 * In another style it renders as columns (items only).
 */
function indexTable(s, ctx) {
  const rows = indexRows(s, ctx);
  const n = rows.length, F = faces(ctx), k = sc(ctx);
  const hasMeta = rows.some((r) => r.meta !== undefined && String(r.meta).trim());
  const L = { no: "No.", title: "Entry", body: "Description", meta: "Note", ...(s.labels ?? {}) };
  const gap = 40;
  const noW = Math.max(100, Math.ceil(Math.max(...rows.map((r, j) => textWidth(r.no ?? pad2(j + 1), F.big, n <= 4 ? 56 : 46)))) + 8);
  // the meta column is as wide as its longest entry needs (one line where it can), the term column as its longest term
  const metaW = hasMeta ? Math.min(320, Math.max(120, Math.ceil(Math.max(textWidth(L.meta, F.caps, 24), ...rows.map((r) => textWidth(String(r.meta ?? ""), F.mono, 24)))) + 8)) : 0;
  let termW, descW;
  const widths = (tz) => {
    termW = Math.min(n <= 4 ? 560 : 500, Math.max(280, Math.ceil(Math.max(textWidth(L.title, F.caps, 24), ...rows.map((r) => textWidth(r.title, F.term, tz)))) + 8));
    descW = W - noW - termW - metaW - gap * (hasMeta ? 3 : 2);
  };
  const rowsH = (termSize, descSize, padY) => rows.reduce((acc, r) => acc + 2 * padY + Math.max(
    lineCount(r.title, F.term, termSize, termW) * termSize * 1.12,
    lineCount(r.body, F.body, descSize, descW) * descSize * 1.36,
    hasMeta ? lineCount(String(r.meta ?? ""), F.mono, 24, metaW) * 24 * 1.3 : 0), 0);
  const minT = reading(ctx) ? 24 : SPEAKER_MIN.term, minD = reading(ctx) ? 24 : SPEAKER_MIN.body;
  // shrink the type (never under the density's minimum) and the row padding together until the rows fit;
  // then, if need be, the heading
  let best = null, hd = null;
  for (const headMax of [n <= 6 ? 80 : 68, 52]) {
    hd = head(s, ctx, s.title, { max: headMax });
    const avail = mainHeight(s, ctx) - hd.h - (HEAVY + MID + HEAVY) - (24 * 1.3 + 2 * 12) - (n - 1) * HAIR;
    for (let f = 1; f >= 0.5; f -= 0.04) {
      const tz = Math.max(minT, Math.round((n <= 4 ? 60 : n <= 6 ? 50 : 44) * k * f));
      const dz = Math.max(minD, Math.round((n <= 4 ? 44 : n <= 6 ? 38 : 34) * k * f));
      const padY = Math.max(6, Math.round((n <= 4 ? 20 : 16) * k * f));
      widths(tz);
      const termSize = fitSize(rows.map((r) => r.title), F.term, { width: termW, max: tz, min: minT, maxLines: 2 });
      const descSize = fitSize(rows.map((r) => r.body), F.body, { width: descW, max: dz, min: minD, maxLines: reading(ctx) ? 4 : 3 });
      best = { termSize, descSize, padY, termW, descW, fits: rowsH(termSize, descSize, padY) <= avail };
      if (best.fits) break;
    }
    if (best.fits) break;
  }
  const cols = [`${noW}px`, `${best.termW}px`, "minmax(0, 1fr)", ...(hasMeta ? [`${metaW}px`] : [])].join(" ");
  const th = `<div class="rt-ix-row rt-ix-head"><span>${ctx.esc(L.no)}</span><span>${ctx.esc(L.title)}</span><span>${ctx.esc(L.body)}</span>${hasMeta ? `<span class="rt-ix-m">${ctx.esc(L.meta)}</span>` : ""}</div>`;
  const body = rows.map((r, j) => {
    const marked = s.mark === j + 1;
    const no = r.no !== undefined ? String(r.no) : pad2(j + 1);
    return `<div class="rt-ix-row${marked ? " is-mark" : ""}"${ctx.step(j + 1)}><span class="rt-ix-no ${accentCls(best.termSize)}" style="${fs(best.termSize)}">${ctx.esc(no)}</span><span class="rt-ix-t" style="${fs(best.termSize)}">${ctx.inline(r.title)}</span><span class="rt-ix-d" style="${fs(best.descSize)}">${ctx.inline(r.body)}</span>${hasMeta ? `<span class="rt-ix-m">${ctx.esc(r.meta ?? "")}</span>` : ""}</div>`;
  }).join("");
  return sheet(s, ctx, `${hd.html}<div class="rt-ix rt-fill" style="--cols:${cols};--gap:${gap}px;--pady:${best.padY}px">${th}<div class="rt-ix-rows">${body}</div></div>`);
}

// ---------------------------------------------------------------- common layouts

function title(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const secs = sections(ctx);
  const contents = secs.length >= 2 && secs.length <= 6 ? secs : null;
  const subW = contents ? W - 560 - 72 : 1320;
  const subSize = s.subtitle ? fitSize(s.subtitle, F.body, { width: subW, max: 40 * k, min: 26, maxLines: 4, lh: 1.32 }) : 0;
  const subH = s.subtitle ? lineCount(s.subtitle, F.body, subSize, subW) * subSize * 1.32 : 0;
  const cz = 26;
  const conH = contents ? 24 * 1.3 + 14 + contents.reduce((a, x) => a + lineCount(x.s.title, F.body, cz, 560 - 80 - 90 - 32) * cz * 1.25 + 2 * 10 + HAIR, 0) : 0;
  const lower = Math.max(subH, conH);
  const kick = s.kicker ? 24 * 1.25 + 22 * k : 0;
  const avail = mainHeight(s, ctx) - kick - (HEAVY + 2 * 34 * k) - lower;
  const size = fitSize(s.title, F.big, { width: W, max: 190 * k, min: Math.max(48, 60 * k), maxLines: 4, height: avail, lh: 1.08 });
  const con = contents ? `<div class="rt-con"><p class="rt-con-h">Contents</p><ol>${contents.map((x, j) => `<li><span class="rt-con-n acc">${ctx.esc(x.s.number ?? pad2(j + 1))}</span><span class="rt-con-t" style="${fs(cz)}">${ctx.inline(x.s.title)}</span><span class="rt-con-p">p. ${x.page}</span></li>`).join("")}</ol></div>` : "";
  const inner = `<div class="rt-cover">${s.kicker ? `<p class="rt-kicker">${ctx.esc(s.kicker)}</p>` : ""}<h1 class="rt-h1" data-max-lines="4" style="${fs(size)}">${ctx.inline(s.title)}</h1><hr class="rt-heavy"><div class="rt-cover-low${contents ? " has-con" : ""}">${s.subtitle ? `<p class="rt-lede" style="${fs(subSize)}">${ctx.inline(s.subtitle)}</p>` : "<span></span>"}${con}</div></div>`;
  return sheet(s, ctx, inner, "is-cover");
}

function agenda(s, ctx) {
  const F = faces(ctx), k = sc(ctx), n = s.items.length;
  const hd = head(s, ctx, "Contents");
  const secs = sections(ctx);
  const pageOf = (t) => secs.find((x) => plain(x.s.title).trim().toLowerCase() === plain(t).trim().toLowerCase())?.page;
  const hasPages = s.items.some((t) => pageOf(t));
  const textW = W - 150 - (hasPages ? 160 : 0) - 40 * (hasPages ? 2 : 1);
  const avail = mainHeight(s, ctx) - hd.h - 2 * HEAVY - n * (2 * 14 * k + HAIR);
  const size = fitSize(s.items, F.big, { width: textW, max: (n <= 4 ? 72 : 60) * k, min: 30, maxLines: 2, height: avail, lh: 1.08 });
  const rows = s.items.map((t, i) => { const p = pageOf(t); return `<li><span class="rt-ag-n ${accentCls(size)}" style="${fs(size)}">${pad2(i + 1)}</span><span class="rt-ag-t" style="${fs(size)}">${ctx.inline(t)}</span>${hasPages ? `<span class="rt-ag-p">${p ? `p. ${p}` : ""}</span>` : ""}</li>`; }).join("");
  return sheet(s, ctx, `${hd.html}<ol class="rt-list rt-ag rt-fill${hasPages ? " has-p" : ""}">${rows}</ol>`);
}

function section(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const secs = sections(ctx);
  const j = secs.findIndex((x) => x.page === ctx.index);
  const no = s.number ?? pad2(j + 1);
  const next = secs[j + 1]?.page ?? ctx.total + 1;
  const pages = next - 1 > ctx.index ? `pp. ${ctx.index}–${next - 1}` : `p. ${ctx.index}`;
  const numSize = fitSize(no, F.big, { width: 720, max: 500 * k, min: 96, maxLines: 1, lh: 0.9 });
  const numW = Math.min(720, Math.ceil(textWidth(no, F.big, numSize))) + 8;
  const titleW = W - numW - 64;
  const avail = mainHeight(s, ctx) - (HEAVY + 2 * 30 * k) - 30 - (s.kicker ? 24 * 1.25 + 18 * k : 0);
  const size = fitSize(s.title, F.big, { width: titleW, max: 150 * k, min: 48, maxLines: 4, height: Math.min(avail, numSize * 1.1), lh: 1.02 });
  const ofN = secs.length > 1 && j >= 0 ? `Section ${j + 1} of ${secs.length}` : "Section";
  const inner = `<div class="rt-sec"><div class="rt-sec-top"><p class="rt-sec-n acc-big" style="${fs(numSize)};min-width:${numW}px">${ctx.esc(no)}</p><div class="rt-sec-t">${s.kicker ? `<p class="rt-kicker">${ctx.esc(s.kicker)}</p>` : ""}<h1 class="rt-h1" data-max-lines="4" style="${fs(size)}">${ctx.inline(s.title)}</h1></div></div><hr class="rt-heavy"><p class="rt-sec-meta"><span>${ctx.esc(ofN)}</span><span>${ctx.esc(pages)}</span></p></div>`;
  return sheet(s, ctx, inner, "is-section");
}

function statement(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const tw = W - 320 - 64;
  const avail = mainHeight(s, ctx) - HEAVY - 48 * k;
  const size = fitSize(s.text, F.big, { width: tw, max: (words(s.text) <= 14 ? 140 : 120) * k, min: 40, maxLines: 8, height: avail, lh: 1.14 });
  return sheet(s, ctx, `<div class="rt-say"><hr class="rt-heavy"><div class="rt-say-grid"><div class="rt-say-aside"><i class="rt-tab" aria-hidden="true"></i>${s.kicker ? `<p class="rt-kicker">${ctx.esc(s.kicker)}</p>` : ""}</div><p class="rt-say-t" style="${fs(size)}">${ctx.inline(s.text)}</p></div></div>`);
}

function bullets(s, ctx) {
  const F = faces(ctx), k = sc(ctx), n = s.items.length;
  const hd = head(s, ctx);
  const tw = W - 120 - 32;
  const avail = mainHeight(s, ctx) - hd.h - 2 * HEAVY - n * (2 * 14 * k + HAIR);
  const size = fitSize(s.items, F.body, { width: tw, max: (n <= 3 ? 60 : n === 4 ? 54 : n === 5 ? 48 : 44) * k, min: 24, maxLines: reading(ctx) ? 4 : 3, height: avail, lh: 1.3 });
  return sheet(s, ctx, `${hd.html}<ol class="rt-list rt-bl rt-fill">${s.items.map((t, i) => `<li${ctx.step(i + 1)}><span class="rt-bl-n acc">${pad2(i + 1)}</span><span class="rt-bl-t" style="${fs(size)}">${ctx.inline(t)}</span></li>`).join("")}</ol>`);
}

/** Columns and process share a ruled grid of 1-4 cells: a label, a title, a hairline and the body. */
function grid(s, ctx, { numerals }) {
  const F = faces(ctx), k = sc(ctx), n = s.items.length;
  const hd = head(s, ctx);
  const gap = numerals ? 64 : 72;
  const inner = (W - gap * (n - 1)) / n;
  const avail = mainHeight(s, ctx) - hd.h - 2 * HEAVY - 2 * 30 * k;
  const titleSize = fitSize(s.items.map((it) => it.title), F.term, { width: inner, max: (n <= 2 ? 56 : n === 3 ? 48 : 42) * k, min: 28, maxLines: 3, lh: 1.1 });
  const titleH = Math.max(...s.items.map((it) => lineCount(it.title, F.term, titleSize, inner))) * titleSize * 1.1;
  const top = numerals ? 0 : 24 * 1.25 + 18 * k;
  let numSize = numerals ? 64 : 0;
  const rest = (ns) => avail - top - (numerals ? ns * 0.95 + 20 * k : 0) - titleH - (HAIR + 2 * 20 * k);
  const bodyFor = (h) => Math.min(...s.items.map((it) => fitSize(it.body, F.body, { width: inner, max: (n <= 2 ? 56 : n === 3 ? 50 : 44) * k, min: 24, height: h, lh: 1.36 })));
  let body = bodyFor(rest(numSize));
  if (numerals) {
    // the words take the size they would have beside small numerals; the step numerals then take the
    // height left over (the words sit at the foot of each step), up to 320 px and the column's width
    body = bodyFor(rest(64));
    const wordsH = Math.max(...s.items.map((it) => lineCount(it.body, F.body, body, inner))) * body * 1.36;
    const free = avail - titleH - (HAIR + 2 * 20 * k) - wordsH - 24 * k;
    const widest = Math.max(...s.items.map((_, i) => textWidth(String(i + 1), F.big, 100) / 100));
    numSize = Math.round(Math.max(64, Math.min(320 * k, free / 0.95, (inner * 0.9) / widest)));
  }
  const cells = s.items.map((it, i) => `<li class="rt-cell"${ctx.step(i + 1)}>${numerals ? `<span class="rt-step-rule" aria-hidden="true">${i < n - 1 ? arrowHead(ctx.theme) : ""}</span><p class="rt-step-n acc-big" style="${fs(numSize)}">${i + 1}</p>` : `<p class="rt-cell-l acc">${pad2(i + 1)}</p>`}<h3 class="rt-cell-h" style="${fs(titleSize)}">${ctx.inline(it.title)}</h3><hr class="rt-hair"><p class="rt-cell-b" style="${fs(body)}">${ctx.inline(it.body)}</p></li>`).join("");
  return sheet(s, ctx, `${hd.html}<ol class="rt-grid rt-fill${numerals ? " is-process" : ""}" style="--n:${n};--gap:${gap}px">${cells}</ol>`);
}

function bignumber(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const lw = 1240;
  const labelSize = fitSize(s.label, F.big, { width: lw, max: 76 * k, min: 36, maxLines: 3, lh: 1.12 });
  const labelH = lineCount(s.label, F.big, labelSize, lw) * labelSize * 1.12;
  const avail = mainHeight(s, ctx) - (s.kicker ? 24 * 1.25 + 18 * k : 0) - (HEAVY + 2 * 36 * k) - labelH;
  const size = Math.min(fitSize(s.number, F.big, { width: W, max: 420 * k, min: 96, maxLines: 1, lh: 1 }), Math.floor(avail / 1.12));
  return sheet(s, ctx, `<div class="rt-big">${s.kicker ? `<p class="rt-kicker">${ctx.esc(s.kicker)}</p>` : ""}<p class="rt-big-n acc-big" style="${fs(size)}">${ctx.esc(s.number)}</p><hr class="rt-heavy"><p class="rt-big-l" style="${fs(labelSize)}">${ctx.inline(s.label)}</p></div>`, "is-big");
}

function stats(s, ctx) {
  const F = faces(ctx), k = sc(ctx), n = s.items.length;
  const hd = head(s, ctx);
  const gap = 64;
  const inner = (W - gap * (n - 1)) / n;
  const avail = mainHeight(s, ctx) - hd.h - 2 * HEAVY - 2 * 30 * k;
  const lab = Math.min(...s.items.map((it) => fitSize(it.label, F.body, { width: inner, max: (n <= 2 ? 44 : 38) * k, min: 24, maxLines: 4, lh: 1.32 })));
  const labH = Math.max(...s.items.map((it) => lineCount(it.label, F.body, lab, inner))) * lab * 1.32;
  const roomV = avail - (24 * 1.25 + 18 * k) - labH - (HAIR + 2 * 22 * k);
  const vs = Math.min(fitSize(s.items.map((it) => it.value), F.fig, { width: inner, max: (n <= 2 ? 220 : n === 3 ? 180 : 150) * k, min: 48, maxLines: 1, lh: 1 }), Math.floor(roomV));
  return sheet(s, ctx, `${hd.html}<ol class="rt-grid rt-stats rt-fill" style="--n:${n};--gap:${gap}px">${s.items.map((it, i) => `<li class="rt-cell"${ctx.step(i + 1)}><p class="rt-cell-l acc">${pad2(i + 1)}</p><p class="rt-stat-v" style="${fs(vs)}">${ctx.esc(it.value)}</p><hr class="rt-hair"><p class="rt-cell-b" style="${fs(lab)}">${ctx.inline(it.label)}</p></li>`).join("")}</ol>`);
}

function bars(s, ctx) {
  const F = faces(ctx), k = sc(ctx), n = s.data.length;
  const hd = head(s, ctx);
  const avail = mainHeight(s, ctx) - hd.h - 2 * HEAVY;
  const t = tones(ctx.theme);
  if (s.data.some((d) => d.value < 0)) {
    const svg = ctx.chart.bars(s.data, { width: W, height: Math.round(avail - 40), unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: Math.round(32 * k), title: s.title, colors: { bar: t.bar, highlight: t.mark, axis: t.ink, label: t.ink, value: t.ink }, highlight: s.data.reduce((m, d, i, a) => (d.value > a[m].value ? i : m), 0), gap: 0.4, axisWidth: HEAVY });
    return sheet(s, ctx, `${hd.html}<div class="rt-chart rt-fill">${svg}</div>`);
  }
  const unit = s.unit ?? "";
  const vals = s.data.map((d) => fmt(d.value, unit));
  const rowH = (avail - (n - 1) * HAIR) / n;
  const labW = 440;
  const lab = fitSize(s.data.map((d) => d.label), F.body, { width: labW, max: (n <= 5 ? 38 : 34) * k, min: 24, maxLines: 2, height: rowH * 0.9 * n, lh: 1.15 });
  const vz = Math.max(28, Math.min(Math.round((n <= 5 ? 60 : 48) * k), Math.floor(rowH * 0.7)));
  const valW = Math.ceil(Math.max(...vals.map((v) => v.length)) * vz * 0.62) + 12;
  const max = Math.max(...s.data.map((d) => d.value)) || 1;
  const thick = Math.round(Math.max(14, Math.min(56, rowH * 0.42)));
  const rows = s.data.map((d, i) => `<li${d.value === max ? ' class="is-top"' : ""}><span class="rt-br-l" style="${fs(lab)}">${ctx.esc(d.label)}</span><span class="rt-br-track"><i class="rt-br-bar" data-mark="bar" style="width:${((d.value / max) * 100).toFixed(2)}%;height:${thick}px"></i></span><span class="rt-br-v" style="${fs(vz)}">${ctx.esc(vals[i])}</span></li>`).join("");
  return sheet(s, ctx, `${hd.html}<ol class="rt-list rt-br rt-fill" style="--labw:${labW}px;--valw:${valW}px">${rows}</ol>`);
}

function line(s, ctx) {
  const k = sc(ctx);
  const hd = head(s, ctx);
  const t = tones(ctx.theme);
  const h = Math.round(mainHeight(s, ctx) - hd.h - HEAVY - 30 * k);
  const svg = ctx.chart.line(s.data, { width: W, height: h, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: Math.round(32 * k), title: s.title, colors: { line: t.mark, axis: t.ink, label: t.muted, value: t.ink, dot: t.mark }, lineWidth: 5, axisWidth: HEAVY, dot: 8 });
  return sheet(s, ctx, `${hd.html}<div class="rt-chart rt-line rt-fill">${svg}</div>`);
}

function timeline(s, ctx) {
  const F = faces(ctx), k = sc(ctx), n = s.items.length;
  const hd = head(s, ctx);
  const colW = W / n - 40;
  const avail = mainHeight(s, ctx) - hd.h;
  const when = fitSize(s.items.map((it) => it.when), F.big, { width: colW, max: (n <= 3 ? 110 : n === 4 ? 96 : n === 5 ? 72 : 60) * k, min: 30, maxLines: 2, lh: 1.04 });
  const whenH = Math.max(...s.items.map((it) => lineCount(it.when, F.big, when, colW))) * when * 1.04;
  const what = Math.min(...s.items.map((it) => fitSize(it.what, F.body, { width: colW, max: (n <= 3 ? 60 : n <= 4 ? 56 : 44) * k, min: 24, height: avail - whenH - 160, lh: 1.34 })));
  return sheet(s, ctx, `${hd.html}<ol class="rt-tl rt-fill" style="--n:${n}">${s.items.map((it, i) => `<li${ctx.step(i + 1)}><p class="rt-tl-w ${accentCls(when)}" style="${fs(when)}">${ctx.esc(it.when)}</p><span class="rt-tl-r" aria-hidden="true"><i></i></span><p class="rt-tl-t" style="${fs(what)}">${ctx.inline(it.what)}</p></li>`).join("")}</ol>`);
}

// Speaker floors for the family: a card-like body (columns, process, comparison cells) never under 26 px.
export const SPEAKER_CARD_MIN = 26;

function comparison(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const padX = 28, colW = W / 2 - 2 * padX, textW = colW - 44; // the cell, less the marker and its gap
  const rows = Math.max(s.left.items.length, s.right.items.length);
  const min = reading(ctx) ? 24 : SPEAKER_CARD_MIN;
  const hz = fitSize([s.left.title, s.right.title], F.term, { width: colW, max: 56 * k, min: 30, maxLines: 2, lh: 1.08 });
  const hH = Math.max(lineCount(s.left.title, F.term, hz, colW), lineCount(s.right.title, F.term, hz, colW)) * hz * 1.08 + 2 * 22 * k;
  const all = [...s.left.items, ...s.right.items];
  // rows line up across the sides, so a row is as tall as its taller cell
  const height = (z) => Array.from({ length: rows }, (_, r) => Math.max(...[s.left, s.right].map((side) => (side.items[r] ? lineCount(side.items[r], F.body, z, textW) : 0)))).reduce((a, l) => a + l * z * 1.32, 0);
  const top = fitSize(all, F.body, { width: textW, max: (rows <= 3 ? 52 : rows === 4 ? 46 : 40) * k, min, maxLines: 3, lh: 1.32 });
  // the largest size that fits, trying a roomier sheet first: full heading and row padding, then less of each
  let pick = null;
  for (const [headMax, padY] of [[80, 16], [80, 10], [64, 10], [64, 6]]) {
    const hd = head(s, ctx, s.title, { max: headMax });
    const avail = mainHeight(s, ctx) - hd.h - HEAVY - MID - HEAVY - hH - rows * (2 * padY * k + HAIR);
    let size = top;
    while (size > min && height(size) > avail) size--;
    pick = { hd, padY, size };
    if (height(size) <= avail) break;
    pick.over = true;
  }
  if (pick.over && !reading(ctx)) throw new DeckError(`slide ${ctx.index}: comparison: in speaker density the items do not fit at ${min} px; shorten the longest items or use fewer of them`);
  const { hd, padY, size } = pick;
  const cell = (side, r, right) => { const t = side.items[r]; return `<div class="rt-cmp-c${right ? " is-pick" : ""}">${t ? `<span class="rt-cmp-k ${right ? "acc" : "mut"}" aria-hidden="true">${right ? "+" : "\u2013"}</span><span class="rt-cmp-t" style="${fs(size)}">${ctx.inline(t)}</span>` : ""}</div>`; };
  const body = Array.from({ length: rows }, (_, r) => `<div class="rt-cmp-row">${cell(s.left, r, false)}${cell(s.right, r, true)}</div>`).join("");
  return sheet(s, ctx, `${hd.html}<div class="rt-cmp rt-fill" style="--cpx:${padX}px;--cpy:${Math.round(padY * k)}px"><div class="rt-cmp-row rt-cmp-head"><h3 class="rt-cmp-c" style="${fs(hz)}">${ctx.inline(s.left.title)}</h3><h3 class="rt-cmp-c is-pick ${accentCls(hz)}" style="${fs(hz)}">${ctx.inline(s.right.title)}</h3></div><div class="rt-cmp-rows">${body}</div></div>`);
}

function quote(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const tw = W - 320 - 64;
  const whoH = s.who ? lineCount(s.who, F.caps, 24, tw) * 24 * 1.3 + 2 * 26 * k + HAIR : 0;
  const avail = mainHeight(s, ctx) - HEAVY - 48 * k - whoH;
  const size = fitSize(s.text, F.big, { width: tw, max: (words(s.text) <= 25 ? 100 : 84) * k, min: 34, height: avail, lh: 1.18 });
  return sheet(s, ctx, `<div class="rt-say rt-q"><hr class="rt-heavy"><div class="rt-say-grid"><div class="rt-say-aside">${quoteMark(ctx.theme)}</div><figure class="rt-q-f"><blockquote class="rt-say-t" style="${fs(size)}">${ctx.inline(s.text)}</blockquote>${s.who ? `<figcaption class="rt-q-who">${ctx.esc(s.who)}</figcaption>` : ""}</figure></div></div>`);
}

function image(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  const n = ctx.deck.slides.slice(0, ctx.index).filter((x) => x.layout === "image").length;
  const capW = 480;
  const avail = mainHeight(s, ctx) - (24 * 1.25 + 20 * k + HEAVY + 24 * k);
  const cz = s.caption ? fitSize(s.caption, F.body, { width: capW, max: 46 * k, min: 26, height: avail, lh: 1.36 }) : 0;
  const cap = s.caption ? `<figcaption class="rt-img-cap"><p class="rt-kicker">Plate ${n}</p><hr class="rt-heavy"><p class="rt-img-t" style="${fs(cz)}">${ctx.inline(s.caption)}</p></figcaption>` : "";
  return sheet(s, ctx, `<figure class="rt-img rt-fill${s.caption ? " has-cap" : ""}"><div class="rt-img-f"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></div>${cap}</figure>`);
}

function team(s, ctx) {
  const F = faces(ctx), k = sc(ctx), n = s.items.length;
  const hd = head(s, ctx);
  const cols = n <= 4 ? n : 3;
  const rowsN = Math.ceil(n / cols);
  const gap = 48;
  const colW = (W - gap * (cols - 1)) / cols;
  const avail = mainHeight(s, ctx) - hd.h - (rowsN - 1) * 40 * k;
  const rowH = avail / rowsN;
  const stacked = rowsN === 1; // one row: the portrait above the name; two rows: beside it
  const face = Math.round(stacked ? Math.min(colW, rowH - HEAVY - 24 * k - 150 * k, 420) : Math.min(rowH - HEAVY - 2 * 22 * k, 220, colW * 0.42));
  const tw = stacked ? colW : colW - face - 32;
  const nz = fitSize(s.items.map((it) => it.name), F.term, { width: tw, max: (stacked ? 46 : 40) * k, min: 28, maxLines: 2, lh: 1.1 });
  const rz = fitSize(s.items.map((it) => it.role), F.body, { width: tw, max: 32 * k, min: 24, maxLines: 3, lh: 1.3 });
  const people = s.items.map((it) => {
    const ini = String(it.name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    const pic = it.photo ? `<img class="rt-face" src="${ctx.img(it.photo)}" alt="">` : `<span class="rt-face rt-ini" style="font-size:${Math.round(face * 0.36)}px">${ctx.esc(ini)}</span>`;
    return `<li class="rt-person"><span class="rt-face-w" style="width:${face}px;height:${face}px">${pic}</span><div><h3 class="rt-name" style="${fs(nz)}">${ctx.esc(it.name)}</h3><p class="rt-role" style="${fs(rz)}">${ctx.esc(it.role)}</p></div></li>`;
  }).join("");
  return sheet(s, ctx, `${hd.html}<ol class="rt-team rt-fill${stacked ? " is-stacked" : ""}" style="--c:${cols};--gap:${gap}px">${people}</ol>`);
}

function closing(s, ctx) {
  const F = faces(ctx), k = sc(ctx);
  // the contact (ctx.contact: broken only after @ / , never at a hyphen or a dot) at 28 px, down to 24, in
  // three lines at most of the column beside the 900 px lede; a long unbreakable run (a hyphenated domain)
  // widens its column, the lede keeping 560 px; past that the build fails naming the slide
  let conW = W - 900 - 72, cz = 28;
  if (s.contact) {
    const ok = (v, w) => contactLines(s.contact, F.mono, v, w) <= 3;
    cz = [28, 26, 24].find((v) => ok(v, conW)) ?? 0;
    if (!cz) {
      conW = Math.min(W - 560 - 72, Math.max(conW, Math.ceil(longestContactRun(String(s.contact), (r) => textWidth(r, F.mono, 24)))));
      cz = ok(24, conW) ? 24 : 0;
    }
    if (!cz) throw new DeckError(`slide ${ctx.index}: closing: the contact "${s.contact}" does not fit three lines of its ${conW} px column even at 24 px; shorten it`);
  }
  const lowW = s.contact ? W - conW - 72 : 1320;
  const subSize = s.subtitle ? fitSize(s.subtitle, F.body, { width: lowW, max: 44 * k, min: 26, maxLines: 3, lh: 1.3 }) : 0;
  const subH = s.subtitle ? lineCount(s.subtitle, F.body, subSize, lowW) * subSize * 1.3 : 0;
  const conH = s.contact ? contactLines(s.contact, F.mono, cz, conW) * cz * 1.35 + 24 * 1.3 + 10 : 0;
  const avail = mainHeight(s, ctx) - (HEAVY + 2 * 34 * k) - Math.max(subH, conH);
  const size = fitSize(s.title, F.big, { width: W, max: 200 * k, min: 48, maxLines: 4, height: avail, lh: 1.08 });
  const con = s.contact ? `<div class="rt-contact"><p class="rt-con-h">Contact</p><p class="rt-contact-t" style="${fs(cz)}">${ctx.contact(s.contact)}</p></div>` : "";
  return sheet(s, ctx, `<div class="rt-cover"><h1 class="rt-h1" data-max-lines="4" style="${fs(size)}">${ctx.inline(s.title)}</h1><hr class="rt-heavy"><div class="rt-cover-low${s.contact ? " has-contact" : ""}"${s.contact ? ` style="grid-template-columns:minmax(0, ${lowW}px) minmax(0, 1fr)"` : ""}>${s.subtitle ? `<p class="rt-lede" style="${fs(subSize)}">${ctx.inline(s.subtitle)}</p>` : "<span></span>"}${con}</div></div>`, "is-cover is-closing");
}

export const layouts = {
  title, agenda, section, statement, bullets,
  columns: (s, ctx) => grid(s, ctx, { numerals: false }),
  bignumber, stats, bars, line, timeline,
  process: (s, ctx) => grid(s, ctx, { numerals: true }),
  comparison, quote, image, team, closing,
  "index-table": indexTable,
};
