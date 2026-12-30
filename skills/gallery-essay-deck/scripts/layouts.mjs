// The layouts of gallery-essay-deck: all 17 common layouts plus the signature wall-label.
// Every slide is an essay pinned to a gallery wall: one flat dark field that never changes, a light
// italic serif as the only display voice, a quiet grotesque for the text, hairlines in the ink mixed into
// the field as the only structure, and a typed pin note (mono) in the bottom-left corner, like a tag
// pinned beside a work. No panels, no cards, no ornaments: a quiet slide is filled with type size.
//
// Fill: each layout knows its geometry (1920 x 1080, 96 px margins, the pin note), estimates how text
// wraps at a candidate size (fit.mjs, per-glyph widths, measured advances for a brand face) and takes the
// largest size on a ladder that fits. Ladders stop at the family's speaker floors (32 px single-column
// body, 26 px multi-item bodies, 32 px item titles, names and content labels, 24 px roles), so the most
// the schema allows still sets at or above them.
import { DeckError } from "./deck/build.mjs";
import { tones } from "./tones.mjs";
import { LH, blockH, contactLines, fitSize, lineCount, measure, runW, words } from "./fit.mjs";

const SX = 96, W = 1728, RIGHT = 1824, SY = 80;
export const FLOORS = { body: 32, card: 26, label: 32, role: 24 };
const speaker = (ctx) => ctx.theme.density !== "reading";
const sc = (ctx, v) => (speaker(ctx) ? v : Math.round(v * 0.8));
/** Hero display maxima shrink less in reading density: the essay's large type is its structure. */
const scH = (ctx, v) => (speaker(ctx) ? v : Math.round(v * 0.92));
const floor = (ctx, k) => (speaker(ctx) ? FLOORS[k] : 24);
const px = (n) => `${Math.round(n)}px`;
const pos = (x, y, w, h) => `left:${px(x)};top:${px(y)};width:${px(w)}${h === undefined ? "" : `;height:${px(h)}`}`;
const pad2 = (n) => String(n).padStart(2, "0");
const T = (ctx) => ctx.theme;
const max = (a) => (a.length ? Math.max(...a) : 0);
/** The typed kicker and label size: a content label, so 32 px in speaker density. */
const KZ = (ctx) => (speaker(ctx) ? 32 : 26);
const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
const roman = (i) => `${ROMAN[i] ?? i + 1}.`;
/** Accent-coloured display type: the 3.2:1 tone from 48 px, the 4.6:1 tone below it. */
const accent = (z) => (z >= 48 ? "ge-accent" : "ge-accent-sm");

// ---------------------------------------------------------------- the pin note, notes and frame

const PIN_BOTTOM = 52, PIN_W = 1120;
const pinZ = (ctx) => (speaker(ctx) ? 26 : 22);
/** The pin note's lines: the deck's title and its footer, typed. */
const pinLines = (ctx) => [ctx.deck.title, ctx.deck.footer].filter((x) => typeof x === "string" && x.trim());
function pinH(ctx) {
  const z = pinZ(ctx);
  return pinLines(ctx).reduce((a, l) => a + lineCount(T(ctx), "mono", l, z, PIN_W) * z * 1.35, 0);
}

/** Height of the reading body and footnote stack at a width. */
function stackH(s, ctx, w) {
  let h = 0;
  if (s.body && !speaker(ctx)) h += blockH(T(ctx), "body", s.body, 24, w, 1.4);
  if (s.footnote) h += (h ? 12 : 0) + blockH(T(ctx), "body", s.footnote, 22, w, 1.32);
  return h;
}
/** Where the pin note's top edge is (or the slide's bottom margin without one). */
const pinTop = (ctx, pin = true) => (pin && pinLines(ctx).length ? 1080 - PIN_BOTTOM - pinH(ctx) : 1080 - 72);
/** The y where content must end, above the notes stack and the pin note. */
const bottomOf = (s, ctx, w = W, pin = true) => { const h = stackH(s, ctx, w); return pinTop(ctx, pin) - 40 - (h ? h + 28 : 0); };
function notesHtml(s, ctx, x, w, pin = true) {
  const body = s.body && !speaker(ctx) ? `<p class="ge-bodytext">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="ge-fn" data-role="footnote">${ctx.esc(s.footnote)}</p>` : "";
  return body || fn ? `<div class="ge-notes" style="left:${px(x)};width:${px(w)};bottom:${px(1080 - pinTop(ctx, pin) + 40)}">${body}${fn}</div>` : "";
}

/**
 * Wraps a slide: the content, the reading body and footnote (above the pin, at x, width w), the typed
 * pin note bottom-left (the deck's title and footer) and the page number bottom-right.
 */
function frame(s, ctx, inner, { x = SX, w = W, pin = true, num = true } = {}) {
  const notes = notesHtml(s, ctx, x, w, pin);
  const lines = pinLines(ctx);
  const pinNote = pin && lines.length ? `<p class="ge-pin" data-role="footnote" style="left:${px(SX)};width:${px(PIN_W)};bottom:${px(PIN_BOTTOM)};font-size:${px(pinZ(ctx))}">${lines.map((l) => `<span>${ctx.esc(l)}</span>`).join("")}</p>` : "";
  const number = num ? `<p class="ge-num" data-role="footnote" style="right:${px(1920 - RIGHT)};bottom:${px(PIN_BOTTOM)};font-size:${px(pinZ(ctx))}">${pad2(ctx.index)}</p>` : "";
  return `${inner}${notes}${pinNote}${number}`;
}

// ---------------------------------------------------------------- heads

/** A typed kicker: mono, in the accent, at the label size. */
const kickerHtml = (ctx, text, x, y, w, align = "left") => `<p class="ge-kick" style="${pos(x, y, w)};font-size:${px(KZ(ctx))}${align === "center" ? ";text-align:center" : ""}">${ctx.esc(text)}</p>`;
const kickerH = (ctx, text, w) => (text ? lineCount(T(ctx), "mono", text, KZ(ctx), w) * KZ(ctx) * 1.3 : 0);

/**
 * The head of content slides: the typed kicker above, the headline in the light italic as large as one
 * line allows (two lines when it must), and a hairline under it across the measure.
 */
function head(s, ctx, { x = SX, w = W, top = SY, maxZ = 150, minOne = 104, lines = 2, rule = true } = {}) {
  const th = T(ctx);
  const title = s.title, kicker = s.kicker;
  if (!title && !kicker) return { html: "", bottom: top - 32 };
  const kH = kickerH(ctx, kicker, w);
  let z = 0, n = 0;
  if (title) {
    z = fitSize(sc(ctx, maxZ), sc(ctx, Math.min(minOne, maxZ)), (v) => lineCount(th, "display", title, v, w) <= 1);
    if (lineCount(th, "display", title, z, w) > 1) z = fitSize(sc(ctx, Math.min(maxZ, 120)), sc(ctx, Math.min(64, maxZ)), (v) => lineCount(th, "display", title, v, w) <= lines);
    n = lineCount(th, "display", title, z, w);
  }
  const tTop = top + (kH ? kH + 16 : 0);
  const tH = n * z * LH(th);
  const ruleY = Math.round(tTop + tH + (title ? 28 : 8));
  const html = (kicker ? kickerHtml(ctx, kicker, x, top, w) : "")
    + (title ? `<h2 class="ge-d ge-h2" style="${pos(x - 4, tTop, w + 8)};font-size:${px(z)}">${ctx.inline(title)}</h2>` : "")
    + (rule ? `<div class="ge-rule" aria-hidden="true" style="${pos(x, ruleY, w)}"></div>` : "");
  return { html, bottom: ruleY + 2, z };
}

/**
 * A hero headline's size: the largest that fits `room` in at most `maxLines` lines, but fewer lines win
 * unless more lines make the type larger by `more` (a quarter).
 */
function heroZ(ctx, text, w, maxZ, minZ, room, maxLines = 3, more = 1.25) {
  const th = T(ctx);
  let best = null;
  for (let n = 1; n <= maxLines; n++) {
    const ok = (v) => lineCount(th, "display", text, v, w) <= n && n * v * LH(th) <= room;
    const z = fitSize(maxZ, minZ, ok);
    if (!ok(z)) continue;
    if (!best || z > best * more) best = z;
  }
  return best ?? Math.round(minZ);
}

/**
 * A row of item titles at one size: when one title would wrap to more lines than its neighbours, try up to
 * 15% smaller (never under the label floor) for a size at which every title takes the same number of lines.
 */
function evenTitles(ctx, titles, tw, z) {
  const th = T(ctx);
  const lines = (v) => titles.map((t, i) => lineCount(th, "display", t, v, tw(i)));
  const even = (v) => { const l = lines(v); return Math.max(...l) === Math.min(...l); };
  if (titles.length < 2 || even(z)) return z;
  const lo = Math.max(floor(ctx, "label"), Math.round(z * 0.85));
  for (let v = z - 2; v >= lo; v -= 2) if (even(v) && Math.max(...lines(v)) <= Math.max(...lines(z))) return v;
  return z;
}

/** The running count of section slides up to this one, as a lowercase roman numeral. */
function ordinal(ctx) {
  let n = 0;
  const slides = ctx.deck.slides ?? [];
  for (let i = 0; i < ctx.index && i < slides.length; i++) if (slides[i].layout === "section") n++;
  return roman(Math.max(0, n - 1));
}

// ---------------------------------------------------------------- title and closing

/** The cover: the typed kicker, the title centred as large as three lines allow, the subtitle under it. */
function cover(s, ctx) {
  const th = T(ctx);
  const CW = 1600, cx = (1920 - CW) / 2;
  const bottom = bottomOf(s, ctx, W);
  const top = 96;
  const kH = s.kicker ? kickerH(ctx, s.kicker, CW) + 40 : 0;
  const SW = 1320;
  const subZ = s.subtitle ? fitSize(sc(ctx, 50), floor(ctx, "body"), (v) => lineCount(th, "body", s.subtitle, v, SW) <= 2) : 0;
  const subH = s.subtitle ? blockH(th, "body", s.subtitle, subZ, SW, 1.34) + 48 : 0;
  const room = bottom - top - kH - subH;
  const z = heroZ(ctx, s.title, CW, scH(ctx, 300), sc(ctx, 80), room, 3, 1.15);
  const tH = lineCount(th, "display", s.title, z, CW) * z * LH(th);
  const y = Math.round(top + kH + Math.max(0, (room - tH) * 0.45));
  const kick = s.kicker ? kickerHtml(ctx, s.kicker, cx, top, CW, "center") : "";
  const h1 = `<h1 class="ge-d ge-hero" style="${pos(cx, y, CW)};font-size:${px(z)};text-align:center">${ctx.inline(s.title)}</h1>`;
  const sub = s.subtitle ? `<p class="ge-sub" style="${pos((1920 - SW) / 2, y + tH + 48, SW)};font-size:${px(subZ)};text-align:center">${ctx.inline(s.subtitle)}</p>` : "";
  return frame(s, ctx, `${kick}${h1}${sub}`, { num: false });
}

/** The closing: the title as large as it goes, the subtitle, a short hairline and the contact typed. */
function closing(s, ctx) {
  const th = T(ctx);
  const CW = 1600, cx = (1920 - CW) / 2;
  const bottom = bottomOf(s, ctx, W);
  const top = 112;
  // an address breaks only after its @ (or a path's / or a comma), never at a hyphen or a dot (ctx.contact);
  // it steps down to the label floor and fails closed when it still takes more than two lines
  const cOk = (v) => contactLines(th, "mono", s.contact, v, CW) <= 2;
  const cz = s.contact ? fitSize(sc(ctx, 40), floor(ctx, "label"), cOk) : 0;
  if (s.contact && !cOk(cz)) throw new DeckError(`slide ${ctx.index}: closing: the contact "${s.contact}" does not fit two lines of ${CW} px even at ${cz} px; shorten it`);
  const cH = s.contact ? contactLines(th, "mono", s.contact, cz, CW) * cz * 1.34 + 48 + 2 + 40 : 0;
  const SW = 1320;
  const subZ = s.subtitle ? fitSize(sc(ctx, 50), floor(ctx, "body"), (v) => lineCount(th, "body", s.subtitle, v, SW) <= 2) : 0;
  const subH = s.subtitle ? blockH(th, "body", s.subtitle, subZ, SW, 1.34) + 44 : 0;
  const room = bottom - top - subH - cH;
  const z = heroZ(ctx, s.title, CW, scH(ctx, 280), sc(ctx, 80), room);
  const tH = lineCount(th, "display", s.title, z, CW) * z * LH(th);
  const y = Math.round(top + Math.max(0, (room - tH) * 0.5));
  const h1 = `<h1 class="ge-d ge-hero" style="${pos(cx, y, CW)};font-size:${px(z)};text-align:center">${ctx.inline(s.title)}</h1>`;
  let yy = y + tH;
  const sub = s.subtitle ? `<p class="ge-sub" style="${pos((1920 - SW) / 2, yy + 44, SW)};font-size:${px(subZ)};text-align:center">${ctx.inline(s.subtitle)}</p>` : "";
  yy += subH;
  const addr = ctx.contact(s.contact);
  const contact = s.contact ? `<div class="ge-rule" aria-hidden="true" style="${pos(960 - 80, yy + 48, 160)}"></div><p class="ge-contact" style="${pos(cx, yy + 48 + 2 + 40, CW)};font-size:${px(cz)};text-align:center">${addr}</p>` : "";
  return frame(s, ctx, `${h1}${sub}${contact}`, { num: false });
}

// ---------------------------------------------------------------- agenda, section, statement, quote

/** Contents: a typed heading, then ruled rows of roman numerals and italic items filling the height. */
function agenda(s, ctx) {
  const th = T(ctx);
  const top = SY, kz = KZ(ctx);
  const heading = kickerHtml(ctx, "Contents", SX, top, W);
  const rTop = top + kz * 1.3 + 28, bottom = bottomOf(s, ctx), H = bottom - rTop;
  const n = s.items.length;
  const nwOf = (v) => Math.ceil(max(s.items.map((_, i) => measure(th, "display", roman(i), v)))) + 56;
  const fs = fitSize(sc(ctx, 104), floor(ctx, "body"), (v) => s.items.reduce((a, it) => a + blockH(th, "display", it, v, W - nwOf(v), LH(th)) + 2 * Math.max(16, v * 0.26) + 2, 0) <= H);
  const nw = nwOf(fs);
  const rows = s.items.map((it, i) => `<li${ctx.step(i + 1)} style="grid-template-columns:${px(nw)} minmax(0,1fr)"><span class="ge-d ge-numeral${fs < 48 ? " ge-numeral-sm" : ""}" style="font-size:${px(fs)}">${roman(i)}</span><p class="ge-d" style="font-size:${px(fs)}">${ctx.inline(it)}</p></li>`).join("");
  void n;
  return frame(s, ctx, `${heading}<ol class="ge-rows" style="${pos(SX, rTop, W, H)}">${rows}</ol>`);
}

/** A section: a huge accent numeral on the left, a hairline, and the title large on the right. */
function section(s, ctx) {
  const th = T(ctx);
  const num = s.number !== undefined && s.number !== null && s.number !== "" ? String(s.number) : ordinal(ctx);
  const bottom = bottomOf(s, ctx, W);
  const top = SY + 16;
  const H = bottom - top;
  const nz = fitSize(scH(ctx, 640), 120, (v) => measure(th, "display", num, v) <= 760 && v * LH(th) <= H);
  const nW = Math.ceil(measure(th, "display", num, nz)) + Math.round(nz * 0.12);
  const lineX = SX + nW + 72;
  const x = lineX + 80, w = RIGHT - x;
  const kH = s.kicker ? kickerH(ctx, s.kicker, w) + 32 : 0;
  const z = heroZ(ctx, s.title, w, scH(ctx, 250), sc(ctx, 64), H - kH, 3, 1.15);
  const tH = lineCount(th, "display", s.title, z, w) * z * LH(th);
  const y = Math.round(top + Math.max(0, (H - kH - tH) * 0.5));
  const numeral = `<p class="ge-d ge-big ge-accent" style="left:${px(SX - 8)};bottom:${px(1080 - bottom)};font-size:${px(nz)}">${ctx.esc(num)}</p>`;
  const rule = `<div class="ge-vrule" aria-hidden="true" style="left:${px(lineX)};top:${px(top)};height:${px(H)}"></div>`;
  const kick = s.kicker ? kickerHtml(ctx, s.kicker, x, y, w) : "";
  const h1 = `<h1 class="ge-d ge-hero" style="${pos(x - 4, y + kH, w + 8)};font-size:${px(z)}">${ctx.inline(s.title)}</h1>`;
  return frame(s, ctx, `${numeral}${rule}${kick}${h1}`);
}

/** A statement: one thought set large, left-aligned under a typed kicker and a short hairline. */
function statement(s, ctx) {
  const th = T(ctx);
  const bottom = bottomOf(s, ctx, W);
  const top = SY + 16;
  const kH = s.kicker ? kickerH(ctx, s.kicker, W) + 28 + 2 + 48 : 0;
  const H = bottom - top - kH;
  const z = fitSize(scH(ctx, 176), floor(ctx, "body"), (v) => blockH(th, "display", s.text, v, W, LH(th, 1.08)) <= H);
  const tH = blockH(th, "display", s.text, z, W, LH(th, 1.08));
  const y = Math.round(top + Math.max(0, (H - tH) * 0.42));
  const kick = s.kicker ? kickerHtml(ctx, s.kicker, SX, y, W) + `<div class="ge-rule" aria-hidden="true" style="${pos(SX, y + kH - 50, 200)}"></div>` : "";
  const text = `<p class="ge-d ge-say" style="${pos(SX - 4, y + kH, W + 8)};font-size:${px(z)};line-height:${LH(th, 1.08)}">${ctx.inline(s.text)}</p>`;
  return frame(s, ctx, `${kick}${text}`);
}

/** A quote: the accent quotation mark, the words centred and large, the speaker typed under them. */
function quote(s, ctx) {
  const th = T(ctx);
  const bottom = bottomOf(s, ctx, W);
  const CW = 1640, cx = (1920 - CW) / 2;
  const mz = sc(ctx, 240);
  const top = 64;
  const markH = Math.round(mz * 0.62);
  const whoZ = sc(ctx, 34) < floor(ctx, "label") ? floor(ctx, "label") : sc(ctx, 34);
  const whoH = s.who ? blockH(th, "mono", s.who, whoZ, CW, 1.3) + 56 : 0;
  const H = bottom - top - markH - whoH;
  const z = fitSize(scH(ctx, 150), floor(ctx, "body"), (v) => blockH(th, "display", s.text, v, CW, LH(th, 1.08)) <= H);
  const tH = blockH(th, "display", s.text, z, CW, LH(th, 1.08));
  const y = Math.round(top + markH + Math.max(0, (H - tH) * 0.45));
  const mark = `<p class="ge-d ge-qmark ge-accent" aria-hidden="true" style="${pos(cx, y - markH - 16, CW, markH)};font-size:${px(mz)};line-height:${px(markH)}">\u201C</p>`;
  const text = `<blockquote class="ge-d ge-say" style="${pos(cx, y, CW)};font-size:${px(z)};line-height:${LH(th, 1.08)};text-align:center">${ctx.inline(s.text)}</blockquote>`;
  const who = s.who ? `<p class="ge-who" style="${pos(cx, y + tH + 56, CW)};font-size:${px(whoZ)};text-align:center">${ctx.esc(s.who)}</p>` : "";
  return frame(s, ctx, `${mark}${text}${who}`);
}

// ---------------------------------------------------------------- lists

/** Bullets: the head, then ruled rows, each with an accent roman numeral and the point in the grotesque. */
function bullets(s, ctx) {
  const th = T(ctx);
  const h = head(s, ctx, { rule: false });
  const top = h.bottom + 24, bottom = bottomOf(s, ctx), H = bottom - top;
  const nwOf = (v) => Math.ceil(max(s.items.map((_, i) => measure(th, "display", roman(i), v * 1.3)))) + 44;
  const gap = (v) => Math.max(16, v * 0.42);
  const fs = fitSize(sc(ctx, 60), floor(ctx, "body"), (v) => s.items.reduce((a, it) => a + blockH(th, "body", it, v, W - nwOf(v), 1.3) + 2 * gap(v) + 2, 0) <= H);
  const nz = Math.round(fs * 1.3), nw = nwOf(fs);
  const rows = s.items.map((it, i) => `<li${ctx.step(i + 1)} style="grid-template-columns:${px(nw)} minmax(0,1fr);padding:${px(gap(fs))} 0"><span class="ge-d ge-numeral${nz < 48 ? " ge-numeral-sm" : ""}" style="font-size:${px(nz)}">${roman(i)}</span><p class="ge-body" style="font-size:${px(fs)}">${ctx.inline(it)}</p></li>`).join("");
  return frame(s, ctx, `${h.html}<ul class="ge-rows ge-bul" style="${pos(SX, top, W, H)}">${rows}</ul>`);
}

/**
 * Columns: the sample's ruled columns: a hairline across the top, hairlines between, and in each an
 * accent roman numeral, an italic title and the text in the grotesque. The numeral takes the room the
 * text leaves, so a short column still fills its height.
 */
function columns(s, ctx) {
  const th = T(ctx);
  const n = s.items.length, cw = W / n;
  const pad = n >= 4 ? 32 : 48;
  const tw = (i) => cw - (i ? pad : 0) - (i < n - 1 ? pad : 0);
  const titles = s.items.map((it) => it.title);
  const tzOf = (v, k) => evenTitles(ctx, titles, tw, (() => { let z = Math.max(floor(ctx, "label"), Math.round(v * k)); while (z > floor(ctx, "card") && titles.some((t, i) => lineCount(th, "display", t, z, tw(i)) > 3)) z -= 2; return z; })());
  // titles share the tallest title's height, so every body starts on one line
  const titlesH = (v, k) => max(titles.map((t, i) => blockH(th, "display", t, tzOf(v, k), tw(i), LH(th))));
  const textH = (v, k) => 36 + 12 + titlesH(v, k) + 24 + max(s.items.map((it, i) => blockH(th, "body", it.body, v, tw(i), 1.36)));
  // a large numeral first; a smaller numeral and title only when the most the schema allows needs the
  // room; a smaller headline last, for a wide body face at the reading maximum
  const tries = [[sc(ctx, 72), 1.6], [48, 1.3], [36, 1.1]];
  const fitsAt = (H) => tries.find(([nm, k]) => nm * 1.05 + textH(floor(ctx, "card"), k) <= H);
  let h, H, top, pick;
  for (const [maxZ, minOne] of [[150, 104], [104, 80], [80, 64]]) {
    h = head(s, ctx, { rule: false, maxZ, minOne });
    top = h.bottom + 16; H = bottomOf(s, ctx) - top;
    pick = fitsAt(H);
    if (pick) break;
  }
  const [NMIN, tk] = pick ?? tries.at(-1);
  // the same caps in both densities: a reading deck's columns fill their rules too
  const fs = fitSize(44, floor(ctx, "card"), (v) => NMIN * 1.05 + textH(v, tk) <= H);
  const tz = tzOf(fs, tk);
  const nz = Math.round(Math.max(NMIN, Math.min(200, (H - textH(fs, tk)) / 1.05 - 8)));
  // the grid (and its hairlines) is as tall as its content, centred in the room
  const gridH = Math.min(H, Math.round(nz * 1.05 + textH(fs, tk) + 12));
  const y = top + Math.round((H - gridH) * 0.5);
  const cols = s.items.map((it, i) => `<div class="ge-col ge-subgrid"${ctx.step(i + 1)} style="padding:36px ${px(i < n - 1 ? pad : 0)} 0 ${px(i ? pad : 0)}"><p class="ge-d ge-numeral" style="font-size:${px(nz)};line-height:1.05">${roman(i)}</p><h3 class="ge-d" style="font-size:${px(tz)}">${ctx.inline(it.title)}</h3><p class="ge-body" style="font-size:${px(fs)}">${ctx.inline(it.body)}</p></div>`).join("");
  return frame(s, ctx, `${h.html}<div class="ge-grid ge-topline ge-rows3" style="${pos(SX, y, W, gridH)};grid-template-columns:repeat(${n}, minmax(0,1fr))">${cols}</div>`);
}

/** Process: numbered steps; each numeral is followed by a hairline that runs on to the next step and ends in an arrow. */
function process(s, ctx) {
  const th = T(ctx);
  const h = head(s, ctx, { rule: false });
  const top = h.bottom + 32, bottom = bottomOf(s, ctx), H = bottom - top;
  const n = s.items.length, gap = 56, cw = (W - gap * (n - 1)) / n;
  const titles = s.items.map((it) => it.title);
  const tzOf = (v) => evenTitles(ctx, titles, () => cw, (() => { let z = Math.max(floor(ctx, "label"), Math.round(v * 1.6)); while (z > floor(ctx, "card") && titles.some((t) => lineCount(th, "display", t, z, cw) > 3)) z -= 2; return z; })());
  // titles share the tallest title's height, so every body starts on one line
  const titlesH = (v) => max(titles.map((t) => blockH(th, "display", t, tzOf(v), cw, LH(th))));
  const textH = (v) => 28 + titlesH(v) + 20 + max(s.items.map((it) => blockH(th, "body", it.body, v, cw, 1.36)));
  const NMIN = sc(ctx, 80);
  // the same caps in both densities, so short steps in a reading deck still fill the room
  const fs = fitSize(52, floor(ctx, "card"), (v) => NMIN * LH(th) + textH(v) <= H);
  const tz = tzOf(fs);
  const nz = Math.round(Math.max(NMIN, Math.min(260, (H - textH(fs)) / LH(th))));
  const total = nz * LH(th) + textH(fs);
  const y = top + Math.round(Math.max(0, H - total) * 0.5);
  const steps = s.items.map((it, i) => {
    const numW = Math.ceil(measure(th, "display", String(i + 1), nz)) + Math.round(nz * 0.18);
    const lead = i < n - 1 ? `<svg class="ge-arrow" aria-hidden="true" style="left:${px(numW + 24)};width:${px(cw + gap - numW - 24 - 12)}" height="24" viewBox="0 0 ${Math.round(cw + gap - numW - 36)} 24" preserveAspectRatio="none"><path d="M0 12H${Math.round(cw + gap - numW - 38)}M${Math.round(cw + gap - numW - 52)} 3L${Math.round(cw + gap - numW - 38)} 12L${Math.round(cw + gap - numW - 52)} 21" fill="none" stroke-width="2"/></svg>` : "";
    return `<div class="ge-col ge-subgrid"${ctx.step(i + 1)}><div class="ge-stephead" style="height:${px(nz * LH(th))}"><p class="ge-d ge-numeral" style="font-size:${px(nz)}">${i + 1}</p>${lead}</div><h3 class="ge-d" style="margin-top:28px;font-size:${px(tz)}">${ctx.inline(it.title)}</h3><p class="ge-body" style="font-size:${px(fs)}">${ctx.inline(it.body)}</p></div>`;
  }).join("");
  return frame(s, ctx, `${h.html}<div class="ge-grid ge-rows3" style="${pos(SX, y, W)};grid-template-columns:repeat(${n}, minmax(0,1fr));column-gap:${px(gap)}">${steps}</div>`);
}

/** Comparison: two halves divided by a hairline; italic titles (the right one in the accent) over ruled items. */
function comparison(s, ctx) {
  const th = T(ctx);
  const h = head(s, ctx, { rule: false });
  const top = h.bottom + 16, bottom = bottomOf(s, ctx), H = bottom - top;
  const pad = 64, cw = W / 2 - pad;
  const titles = [s.left.title, s.right.title];
  const tzOf = (v, k) => { let z = Math.max(floor(ctx, "label"), Math.round(v * k)); while (z > floor(ctx, "card") && titles.some((t) => lineCount(th, "display", t, z, cw) > 2)) z -= 2; return z; };
  const gap = (v) => Math.max(12, v * 0.34);
  const need = (v, k) => max(["left", "right"].map((key) => 40 + blockH(th, "display", s[key].title, tzOf(v, k), cw, LH(th)) + 28 + s[key].items.reduce((a, it) => a + 2 + 2 * gap(v) + blockH(th, "body", it, v, cw, 1.32), 0)));
  const k = [2.2, 1.8, 1.4, 1.1].find((kk) => need(floor(ctx, "card"), kk) <= H) ?? 1.1;
  const fs = fitSize(sc(ctx, 50), floor(ctx, "card"), (v) => need(v, k) <= H);
  const tz = tzOf(fs, k);
  const side = (key, i) => {
    const c = s[key];
    const items = c.items.map((it) => `<li style="padding:${px(gap(fs))} 0"><p class="ge-body" style="font-size:${px(fs)}">${ctx.inline(it)}</p></li>`).join("");
    return `<div class="ge-side" style="padding:40px ${px(i ? 0 : pad)} 0 ${px(i ? pad : 0)}"><h3 class="ge-d${i ? ` ${accent(tz)}` : ""}" style="font-size:${px(tz)}">${ctx.inline(c.title)}</h3><ul class="ge-vs">${items}</ul></div>`;
  };
  return frame(s, ctx, `${h.html}<div class="ge-vsrow ge-topline" style="${pos(SX, top, W, H)}">${side("left", 0)}${side("right", 1)}</div>`);
}

/** Timeline: the sample's row of italic dates over a hairline with accent dots, the events in the grotesque. */
function timeline(s, ctx) {
  const th = T(ctx);
  const h = head(s, ctx, { rule: false });
  const n = s.items.length, gap = n >= 6 ? 32 : 44, cw = (W - gap * (n - 1)) / n;
  const room0 = h.bottom + 48, bottom = bottomOf(s, ctx);
  // the dates on one line when they can stay at 88 px or more, else on up to two
  const whenFit = (lines) => (v) => s.items.every((it) => runW(th, "display", it.when, v) <= cw && lineCount(th, "display", it.when, v, cw) <= lines);
  let wz = fitSize(sc(ctx, 150), sc(ctx, 88), whenFit(1));
  if (!whenFit(1)(wz)) wz = fitSize(sc(ctx, 120), floor(ctx, "label"), whenFit(2));
  const wLines = max(s.items.map((it) => lineCount(th, "display", it.when, wz, cw)));
  const wH = Math.round(wLines * wz * LH(th));
  const DOT = 22;
  const H = bottom - room0 - wH - 24 - DOT - 36;
  const textMax = (v) => max(s.items.map((it) => blockH(th, "body", it.what, v, cw, 1.3)));
  const fs = fitSize(sc(ctx, 52), floor(ctx, "card"), (v) => textMax(v) <= H);
  const blockHt = wH + 24 + DOT + 36 + textMax(fs);
  const y = room0 + Math.round(Math.max(0, bottom - room0 - blockHt) * 0.4);
  const lineY = y + wH + 24 + DOT / 2;
  const rule = `<div class="ge-rule" aria-hidden="true" style="${pos(SX, lineY - 1, W)}"></div>`;
  const cols = s.items.map((it, i) => `<div class="ge-col"${ctx.step(i + 1)}><p class="ge-d ge-when" style="height:${px(wH)};font-size:${px(wz)}">${ctx.esc(it.when)}</p><span class="ge-dot" aria-hidden="true" style="margin:24px 0 36px;width:${px(DOT)};height:${px(DOT)}"></span><p class="ge-body" style="font-size:${px(fs)}">${ctx.inline(it.what)}</p></div>`).join("");
  return frame(s, ctx, `${h.html}${rule}<div class="ge-grid" style="${pos(SX, y, W)};grid-template-columns:repeat(${n}, minmax(0,1fr));column-gap:${px(gap)}">${cols}</div>`);
}

// ---------------------------------------------------------------- numbers and charts

/**
 * Stats: the head, then the facts as ruled cells: italic figures over their labels. Four facts sit two
 * by two so the figures can stay large; up to three share one row.
 */
function stats(s, ctx) {
  const th = T(ctx);
  const h = head(s, ctx, { rule: false, maxZ: 140 });
  const top = s.title || s.kicker ? h.bottom + 16 : SY + 24, bottom = bottomOf(s, ctx), H = bottom - top;
  const n = s.items.length;
  // one row, or two by two for four facts, whichever sets the figures larger
  const plan = (perRow) => {
    const rows = Math.ceil(n / perRow), cw = W / perRow, pad = perRow >= 4 ? 40 : 56, GAP = rows > 1 ? 28 : 40, PB = rows > 1 ? 24 : 0;
    const tw = (i) => cw - (i % perRow ? pad : 0) - (i % perRow < perRow - 1 ? pad : 0);
    const rowH = H / rows;
    const labH = (v) => max(s.items.map((it, i) => blockH(th, "body", it.label, v, tw(i), 1.32)));
    const fs = fitSize(sc(ctx, 48), floor(ctx, "body"), (v) => labH(v) <= rowH * (rows > 1 ? 0.34 : 0.4));
    const cellH = (v) => GAP + v * LH(th) + 16 + labH(fs) + PB;
    const vz = fitSize(scH(ctx, n <= 2 ? 320 : 260), floor(ctx, "label"), (v) => s.items.every((it, i) => measure(th, "fig", it.value, v) <= tw(i)) && cellH(v) * rows <= H);
    // figures bound by the width leave height over: the labels grow into it (up to 60 px)
    const fz = fitSize(60, fs, (v) => labH(v) <= rowH * 0.5 && (GAP + vz * LH(th) + 16 + labH(v) + PB) * rows <= H);
    return { perRow, rows, pad, GAP, PB, fs: fz, vz, blockHt: (GAP + vz * LH(th) + 16 + labH(fz) + PB) * rows };
  };
  const a = plan(n), b = n === 4 ? plan(2) : null;
  const pk = b && b.vz > a.vz * 1.1 ? b : a;
  const { perRow, rows, pad, PB, fs, vz } = pk;
  // short facts with width-bound figures still leave height over: the cells open up (more air under each
  // rule, up to 160 px a row) so the block, not an empty band, takes the room
  const lift = Math.min(160, Math.max(0, H - pk.blockHt - 2 * 100) / rows);
  const GAP = Math.round(pk.GAP + lift), blockHt = pk.blockHt + lift * rows;
  const cells = s.items.map((it, i) => `<div class="ge-col${i >= perRow ? " ge-row2" : ""}"${ctx.step(i + 1)} style="padding:${px(GAP)} ${px(i % perRow < perRow - 1 ? pad : 0)} ${px(PB)} ${px(i % perRow ? pad : 0)}"><p class="ge-d ge-sval" style="font-size:${px(vz)}">${ctx.esc(it.value)}</p><p class="ge-body" style="margin-top:16px;font-size:${px(fs)}">${ctx.inline(it.label)}</p></div>`).join("");
  const y = top + Math.round(Math.max(0, H - blockHt) * 0.5);
  return frame(s, ctx, `${h.html}<div class="ge-grid ge-topline${rows > 1 ? " ge-stats" : ""}" style="${pos(SX, y, W, Math.min(H, Math.round(blockHt + 4)))};grid-template-columns:repeat(${perRow}, minmax(0,1fr));grid-template-rows:repeat(${rows}, minmax(0,1fr))">${cells}</div>`);
}

/** The big number: centred, as large as the width allows, its label under it in the grotesque. */
function bignumber(s, ctx) {
  const th = T(ctx);
  const bottom = bottomOf(s, ctx, W);
  const top = SY;
  const kH = s.kicker ? kickerH(ctx, s.kicker, W) + 32 : 0;
  const LW = 1440;
  const lz = fitSize(sc(ctx, 64), floor(ctx, "body"), (v) => lineCount(th, "body", s.label, v, LW) <= 2);
  const lH = blockH(th, "body", s.label, lz, LW, 1.3);
  const room = bottom - top - kH - lH - 40;
  const nz = fitSize(scH(ctx, 520), 96, (v) => measure(th, "fig", s.number, v) <= W && v * 1.0 <= room);
  const nH = Math.round(nz * 1.0);
  const y = Math.round(top + kH + Math.max(0, (room - nH) * 0.5));
  const kick = s.kicker ? kickerHtml(ctx, s.kicker, SX, top, W, "center") : "";
  const num = `<p class="ge-d ge-big" style="${pos(SX, y, W, nH)};font-size:${px(nz)};line-height:1;text-align:center">${ctx.esc(s.number)}</p>`;
  const label = `<p class="ge-sub" style="${pos((1920 - LW) / 2, y + nH + 40, LW)};font-size:${px(lz)};text-align:center">${ctx.inline(s.label)}</p>`;
  return frame(s, ctx, `${kick}${num}${label}`);
}

/** Bars: the head, then the chart: quiet ink bars, the highlighted one in the accent. */
function bars(s, ctx) {
  const th = T(ctx), t = ctx.tones;
  const h = head(s, ctx, { rule: false, maxZ: 130 });
  const data = s.data, vals = data.map((d) => d.value);
  let hi = data.findIndex((d) => d.highlight);
  if (hi < 0) hi = vals.indexOf(Math.max(...vals));
  const unit = s.unit ?? "";
  const fs = speaker(ctx) ? 32 : 26;
  // a word unit ("buildings") would crowd every bar's value: the bars carry the numbers and the unit is
  // typed once over the chart
  const n = data.length, slot = W / (n + (n - 1) * 0.4) * 1.4;
  const wordUnit = /[A-Za-z]{3,}/.test(unit) && max(vals.map((v) => ctx.chart.fmt(v, unit).length)) * 0.58 * fs > slot;
  const unitLab = wordUnit ? kickerHtml(ctx, unit, SX, h.bottom + 32, W) : "";
  const top = h.bottom + 40 + (wordUnit ? KZ(ctx) * 1.3 + 16 : 0), bottom = bottomOf(s, ctx), H = bottom - top;
  const svg = ctx.chart.bars(data, { width: W, height: H, colors: { bar: t.mark, highlight: t.markHi, axis: t.rule, label: t.text, value: t.ink }, unit: wordUnit ? "" : unit, font: th.fonts.body.family, fontSize: fs, highlight: hi, gap: 0.4, axisWidth: 2, title: s.title });
  return frame(s, ctx, `${h.html}${unitLab}<div class="ge-chart" style="${pos(SX, top, W, H)}">${svg}</div>`);
}

/** Line: the head, then the line in the accent over quiet ink dots. */
function line(s, ctx) {
  const th = T(ctx), t = ctx.tones;
  const h = head(s, ctx, { rule: false, maxZ: 130 });
  const top = h.bottom + 48, bottom = bottomOf(s, ctx), H = bottom - top;
  const svg = ctx.chart.line(s.data, { width: W, height: H, colors: { line: t.markHi, dot: t.ink, axis: t.rule, label: t.text, value: t.ink }, unit: s.unit ?? "", font: th.fonts.body.family, fontSize: speaker(ctx) ? 32 : 26, axisWidth: 2, lineWidth: 4, title: s.title, values: s.data.length > 7 ? "ends" : "all" });
  return frame(s, ctx, `${h.html}<div class="ge-chart" style="${pos(SX, top, W, H)}">${svg}</div>`);
}

// ---------------------------------------------------------------- image, team

/** Image: the photograph hung in a hairline frame with a mat, the caption in italic beside it. */
function image(s, ctx) {
  const th = T(ctx);
  const cap = s.caption;
  const FW = cap ? 1140 : W;
  const fx = SX, fy = SY - 16, fb = pinTop(ctx) - 40;
  const MAT = 32;
  const frameHtml = `<figure class="ge-frame ge-mat" style="${pos(fx, fy, FW, fb - fy)};padding:${px(MAT)}"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></figure>`;
  if (!cap) return frame(s, ctx, frameHtml);
  const x = fx + FW + 88, w = RIGHT - x;
  const bottom = bottomOf(s, ctx, w);
  const z = fitSize(sc(ctx, 96), floor(ctx, "body"), (v) => blockH(th, "display", cap, v, w, LH(th)) <= bottom - SY && runW(th, "display", cap, v) <= w);
  const capHtml = `<p class="ge-d ge-cap" style="left:${px(x)};width:${px(w)};bottom:${px(1080 - bottom)};font-size:${px(z)}">${ctx.inline(cap)}</p>`;
  const rule = `<div class="ge-rule" aria-hidden="true" style="${pos(x, fy, w)}"></div>`;
  return frame(s, ctx, `${frameHtml}${rule}${capHtml}`, { x, w });
}

/** Team: each person in a hairline portrait frame (a photo, or initials in the italic), the name and role under it. */
function team(s, ctx) {
  const th = T(ctx);
  const h = head(s, ctx, { rule: false, maxZ: 140 });
  const top = (s.title ? h.bottom : SY) + 48, bottom = bottomOf(s, ctx), H = bottom - top;
  const n = s.items.length;
  const perRow = n <= 4 ? n : 3, rows = Math.ceil(n / perRow);
  const gx = 64, gy = 40, cw = (W - gx * (perRow - 1)) / perRow, rh = (H - gy * (rows - 1)) / rows;
  const tall = rows === 1;
  const D0 = Math.round(tall ? Math.min(cw * 0.7, rh * 0.5, 300) : Math.min(rh - 8, 220, cw * 0.4));
  const tw = tall ? cw : cw - D0 - 36;
  const nzOf = (v) => Math.max(floor(ctx, "label"), Math.round(v * 1.6));
  const textH = (v) => max(s.items.map((it) => blockH(th, "display", it.name, nzOf(v), tw, LH(th)) + 10 + blockH(th, "body", it.role, v, tw, 1.3)));
  const ok = (v) => s.items.every((it) => lineCount(th, "display", it.name, nzOf(v), tw) <= 2) && (tall ? D0 + 28 + textH(v) <= rh : textH(v) <= rh);
  const fs = fitSize(sc(ctx, 40), floor(ctx, "role"), ok);
  const nz = nzOf(fs);
  const D = tall ? Math.round(Math.max(D0, Math.min(cw, 420, rh - 28 - textH(fs)))) : D0;
  const initials = (name) => ctx.initials(name);
  const cells = s.items.map((it) => {
    const iz = fitSize(Math.round(D * 0.5), 24, (v) => measure(th, "display", initials(it.name), v) <= D * 0.7);
    const face = it.photo
      ? `<div class="ge-portrait ge-frame" style="width:${px(D)};height:${px(D)}"><img src="${ctx.img(it.photo)}" alt=""></div>`
      : `<div class="ge-portrait ge-frame" style="width:${px(D)};height:${px(D)}"><span class="ge-d ${accent(iz)}" style="font-size:${px(iz)}">${ctx.esc(initials(it.name))}</span></div>`;
    return `<div class="ge-person${tall ? " tall" : ""}">${face}<div class="ge-pt"><h3 class="ge-d" style="font-size:${px(nz)}">${ctx.esc(it.name)}</h3><p class="ge-role" style="font-size:${px(fs)}">${ctx.esc(it.role)}</p></div></div>`;
  }).join("");
  const used = tall ? D + 28 + textH(fs) : H;
  const lift = tall ? Math.max(0, Math.floor((H - used) * 0.45)) : 0;
  return frame(s, ctx, `${h.html}<div class="ge-team" style="${pos(SX, top + lift, W, H - lift)};grid-template-columns:repeat(${perRow}, minmax(0,1fr));grid-template-rows:repeat(${rows}, ${tall ? "auto" : "minmax(0,1fr)"});gap:${px(gy)} ${px(gx)}">${cells}</div>`);
}

// ---------------------------------------------------------------- the signature: wall-label

/** The wall label's own limits beyond its quote fallback (text at most 40 / 70 words). */
export const WALL_LABEL_LIMITS = { lines: 3, lineWords: 8, provenance: [20, 30], comment: 20 };

/**
 * The wall label: a hairline-framed "object" (an excerpt, a line from a letter, a front page) set large
 * in the italic, beside a typed museum label: the object's name, up to three typed lines (date, medium,
 * place), its provenance in the accent and the curator's one-line comment in the italic under a hairline.
 */
function wallLabel(s, ctx) {
  const th = T(ctx);
  const at = `slide ${ctx.index}: wall-label`;
  const L = WALL_LABEL_LIMITS;
  const provMax = L.provenance[speaker(ctx) ? 0 : 1];
  const str = (v) => typeof v === "string" && v.trim();
  if (s.lines !== undefined) {
    if (!Array.isArray(s.lines) || s.lines.some((l) => !str(l))) throw new DeckError(`${at}: lines must be a list of short texts`);
    if (s.lines.length > L.lines) throw new DeckError(`${at}: at most ${L.lines} lines, got ${s.lines.length}`);
    s.lines.forEach((l, j) => { if (words(l) > L.lineWords) throw new DeckError(`${at}: line ${j + 1} at most ${L.lineWords} words, got ${words(l)}`); });
  }
  if (s.provenance !== undefined && !str(s.provenance)) throw new DeckError(`${at}: provenance must be text`);
  if (str(s.provenance) && words(s.provenance) > provMax) throw new DeckError(`${at}: provenance at most ${provMax} words, got ${words(s.provenance)}`);
  if (s.comment !== undefined && !str(s.comment)) throw new DeckError(`${at}: comment must be text`);
  if (str(s.comment) && words(s.comment) > L.comment) throw new DeckError(`${at}: comment at most ${L.comment} words, got ${words(s.comment)}`);
  if (s.who !== undefined && words(s.who) > 8) throw new DeckError(`${at}: who (the object's name) at most 8 words, got ${words(s.who)}`);

  const hasLabel = !!(s.who || s.lines?.length || s.provenance || s.comment);
  const FX = SX, FY = SY, FB = 1080 - SY;
  const FW = hasLabel ? 1100 : W;
  const LX = FX + FW + 80, LW = RIGHT - LX;
  // the label column: everything typed at one size (the content-label floor and up), the comment in italic
  const notesH = stackH(s, ctx, LW);
  const lBottom = FB - (notesH ? notesH + 28 : 0);
  const LH0 = lBottom - FY;
  const lab = (v, cz) => {
    let hh = 0;
    if (s.who) hh += blockH(th, "mono", s.who, Math.round(v * 1.1), LW, 1.25) + 20;
    for (const l of s.lines ?? []) hh += blockH(th, "mono", l, v, LW, 1.36) + 8;
    if (s.provenance) hh += 28 + blockH(th, "mono", s.provenance, v, LW, 1.36);
    if (s.comment) hh += 36 + 2 + 32 + blockH(th, "display", s.comment, cz, LW, LH(th, 1.12));
    return hh;
  };
  const lz = hasLabel ? fitSize(sc(ctx, 36), floor(ctx, "label"), (v) => lab(v, Math.round(v * 1.4)) <= LH0) : 0;
  const cz = hasLabel ? fitSize(sc(ctx, 56), floor(ctx, "label"), (v) => lab(lz, v) <= LH0) : 0;
  const labelH = hasLabel ? lab(lz, cz) : 0;
  const ly = Math.round(FY + Math.max(0, (LH0 - labelH) * 0.5));
  // the framed object: its kicker typed, the excerpt as large as the frame allows
  const PADX = hasLabel ? 80 : 120, PADY = 72;
  const iw = FW - 2 * PADX - 4;
  const kH = s.kicker ? kickerH(ctx, s.kicker, iw) + 36 : 0;
  const frameNotes = hasLabel ? 0 : stackH(s, ctx, W);
  const fb = hasLabel ? FB : FB - (frameNotes ? frameNotes + 28 : 0);
  const ih = fb - FY - 2 * PADY - 4 - kH;
  const z = fitSize(scH(ctx, hasLabel ? 120 : 150), floor(ctx, "body"), (v) => blockH(th, "display", s.text, v, iw, LH(th, 1.12)) <= ih);
  const kick = s.kicker ? `<p class="ge-kick" style="font-size:${px(KZ(ctx))};margin-bottom:36px">${ctx.esc(s.kicker)}</p>` : "";
  const object = `<div class="ge-frame ge-object" style="${pos(FX, FY, FW, fb - FY)};padding:${px(PADY)} ${px(PADX)}">${kick}<p class="ge-d ge-say" style="font-size:${px(z)};line-height:${LH(th, 1.12)}">${ctx.inline(s.text)}</p></div>`;
  let label = "";
  if (hasLabel) {
    const parts = [];
    if (s.who) parts.push(`<p class="ge-lname" style="font-size:${px(Math.round(lz * 1.1))};margin-bottom:20px">${ctx.esc(s.who)}</p>`);
    for (const l of s.lines ?? []) parts.push(`<p class="ge-ltype" style="font-size:${px(lz)};margin-bottom:8px">${ctx.esc(l)}</p>`);
    if (s.provenance) parts.push(`<p class="ge-ltype ge-lprov" style="font-size:${px(lz)};margin-top:28px">${ctx.esc(s.provenance)}</p>`);
    if (s.comment) parts.push(`<div class="ge-rule" aria-hidden="true" style="position:static;margin-top:36px"></div><p class="ge-d ge-lnote" style="font-size:${px(cz)};line-height:${LH(th, 1.12)};margin-top:32px">${ctx.inline(s.comment)}</p>`);
    label = `<div class="ge-label" style="${pos(LX, ly, LW)}">${parts.join("")}</div>`;
  }
  const notes = notesHtml(s, ctx, hasLabel ? LX : SX, hasLabel ? LW : W, false);
  return `${object}${label}${notes.replace(/bottom:\d+px/, `bottom:${px(1080 - FB)}`)}`;
}

/** Every layout gets the derived tones on ctx (charts need them as colours, not CSS variables). */
const withTones = (fn) => (s, ctx) => fn(s, Object.assign(Object.create(ctx), { tones: tones(ctx.theme) }));

export const layouts = Object.fromEntries(Object.entries({
  title: cover, agenda, section, statement, bullets, columns, bignumber, stats, bars, line, timeline, process, comparison, quote, image, team, closing,
  "wall-label": wallLabel,
}).map(([k, fn]) => [k, withTones(fn)]));
