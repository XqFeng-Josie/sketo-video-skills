// The layouts of sticky-note-wall-deck: all 17 common layouts plus the signature note-board.
//
// A note that holds text is one element marked data-ornament (so its text is its own) and data-plate (so
// a spill fails C2), with the drawn note (noteArt) under a padded text box that keeps clear of the
// adhesive strip and the curled bottom edge. Doodles, dot stickers and blank notes are ornaments in their
// own cells or rows, never over a text box; vote dots sit in a note's adhesive strip, above its text.
//
// Fill: each layout knows its geometry (1920 x 1080, the safe area, the footer), estimates how text wraps
// at a candidate size (greedy word wrap with per-face character widths) and takes the largest size from a
// ladder that fits; notes grow into the free height. Speaker floors at the schema maxima: 32 px for
// single-column text, labels and item titles, 26 px for the bodies of multi-item layouts.
// Every rotation, colour and seed comes from the deck title and slide number, so builds are repeatable.
import { DeckError } from "./deck/build.mjs";
import { advancesWidth, faceEm, symbolWidth, advancesFn, wrapContact, wrapLines } from "./deck/measure.mjs";
import { noteArt, curlOf, stickyNote, circle, underline, arrow, tick, star, dots, rng, hash } from "./ornaments.mjs";
import { derive, noteColour } from "./tones.mjs";
import { contrast, liftTone } from "./sketo-lint/color.mjs";

const R = (ctx, salt = 0) => rng(hash(`${ctx.deck.title}|${ctx.index}|${salt}`));
const px = (n) => `${Math.round(n)}px`;
const words = (t) => (String(t ?? "").trim() ? String(t).trim().split(/\s+/).length : 0);
const plain = (t) => String(t ?? "").replace(/\*\*?([^*]+)\*\*?/g, "$1");
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// ---------------------------------------------------------------- measuring

// average advance per character (em), measured in Chrome on English text, plus a little slack
const EM = {
  marker: { display: 0.5, hand: 0.51 },
  felt: { display: 0.52, hand: 0.37 },
  sketch: { display: 0.49, hand: 0.505 },
};
// a brand face: the average the build measured in Chrome (deck/faces.mjs; a wide fallback without it)
const emFor = (ctx, face) => (ctx.theme.fonts[face]?.brand ? brandEm(ctx.theme.fonts[face]) : (EM[ctx.theme.fonts.name] ?? EM.marker)[face]);

// A brand face's average (em) also carries the face, so wraps measure it glyph by glyph with the advances
// the build measured in Chrome (deck/faces.mjs); arithmetic on it still sees the plain average.
const brandEm = (font, upper = false) => Object.assign(new Number(faceEm(font, { upper })), { font, upper });
/** The floor of a headline ladder: lower for a brand display face, which may be much wider than the style's own. */
const hfloor = (ctx, own) => (ctx.theme.fonts.display.brand ? 48 : own);
/** A numeral's length in characters of the style's own average `own` (em): its measured width over `own` for a brand display face. */
const numLen = (ctx, text, own) => (ctx.theme.fonts.display.brand ? advancesWidth(String(text), { font: ctx.theme.fonts.display }) / own : symbolWidth(String(text), { em: own }) / own);
/**
 * Lines a text takes at a size in a width: greedy wrap on words, with a little slack. A hyphenated word
 * breaks where the browser does (after - / – —, deck/measure.mjs); a piece that cannot fit even alone makes it 99.
 */
export function lines(text, size, width, em) {
  const n = em?.font ? wrapLines(plain(text).trim(), { max: width * 0.93, width: advancesFn({ font: em.font, size, upper: em.upper }) }) : wrapLines(plain(text).trim(), { max: width * 0.93, width: (w) => symbolWidth(w, { em: +em }) * size, space: em * size * 0.55 });
  return n === Infinity ? 99 : n;
}
const textH = (ctx, text, size, width, face = "hand", lh = 1.18) => lines(text, size, width, emFor(ctx, face)) * size * lh;
const pick = (ladder, ok) => ladder.find(ok) ?? ladder[ladder.length - 1];
export const LADDER = (max, min) => { const out = []; for (let v = max; v > min; v -= v > 80 ? 6 : v > 40 ? 3 : 2) out.push(v); out.push(min); return out; };
/** Height of stacked parts at base size z: [{ text, k, face, lh, gap }] (gap in units of z, after the part). */
const stackH = (ctx, parts, z, w) => parts.reduce((a, p) => a + (p.fixed ?? 0) + (p.text ? textH(ctx, p.text, z * (p.k ?? 1), w, p.face ?? "hand", p.lh ?? 1.18) + (p.gap ?? 0) * z : 0), 0);
const fitStack = (ctx, parts, w, h, max, min) => pick(LADDER(max, min), (z) => stackH(ctx, parts, z, w) <= h);

const W = 1696;                 // frame width (1920 less the safe area)
const SAFE_Y = 72;
const reading = (ctx) => ctx.theme.density === "reading";
// The family's speaker floors at the schema maxima. Reading density goes down to 24.
export const FLOORS = { single: 32, multi: 26 };
const floor = (ctx, kind = "single") => (reading(ctx) ? 24 : FLOORS[kind]);
const H2 = (ctx) => (reading(ctx) ? 66 : 82);
const h2Size = (s, ctx) => (String(s.title ?? "").length > 40 ? Math.round(H2(ctx) * 0.86) : H2(ctx));
const KICK = (ctx) => (reading(ctx) ? 30 : 34);

function footH(s, ctx) {
  const fn = s.footnote ? textH(ctx, s.footnote, 20, 1100, "display", 1.3) : 26;
  return Math.max(26, fn) + 26;
}
/** The room left in the main area of a slide, after the footer, body, kicker and headline. */
function room(s, ctx, { title = true, kick = true } = {}) {
  let h = 1080 - 2 * SAFE_Y - footH(s, ctx);
  if (s.body && reading(ctx)) h -= 24 + textH(ctx, s.body, 26, 1500, "display", 1.36);
  if (kick && s.kicker) h -= KICK(ctx) * 1.2 + 14;
  if (title && s.title) h -= h2Size(s, ctx) * 1.04 * lines(s.title, h2Size(s, ctx), 1600, emFor(ctx, "display")) + 34;
  return h * 0.98;
}

// ---------------------------------------------------------------- frame

function frame(s, ctx, inner, { cls = "" } = {}) {
  const body = s.body && reading(ctx) ? `<p class="sn-body">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="sn-fn">${ctx.esc(s.footnote)}</p>` : `<p class="sn-fn sn-deckname">${ctx.esc(ctx.deck.title)}</p>`;
  const ft = ctx.deck.footer ? `<span class="sn-footer">${ctx.esc(ctx.deck.footer)}</span>` : "";
  const foot = `<footer class="sn-foot" data-role="footnote">${fn}${ft}<span class="sn-page">${String(ctx.index).padStart(2, "0")} / ${String(ctx.total).padStart(2, "0")}</span></footer>`;
  const kick = kicked.has(s) ? "" : kicker(s, ctx); // layouts that do not place the kicker get it on top
  return `<div class="sn ${cls}"><div class="sn-main">${kick}${inner}</div>${body}${foot}</div>`;
}
const kicked = new WeakSet();
const kicker = (s, ctx) => { kicked.add(s); return s.kicker ? `<p class="sn-kicker" style="font-size:${px(KICK(ctx))}">${ctx.esc(s.kicker)}</p>` : ""; };
const h2 = (s, ctx) => (s.title ? `<h2 class="sn-h2" style="font-size:${px(h2Size(s, ctx))}">${ctx.inline(s.title)}</h2>` : "");

// ---------------------------------------------------------------- notes

/** The padded text box of a w×h note: clear of the adhesive strip, the sides and the curled edge. */
export function noteBox(w, h, curl = "both", seed = 1) {
  const c = curlOf(w, h, curl, seed);
  const side = clamp(Math.round(w * 0.075), 20, 46);
  const top = c.strip + clamp(Math.round(h * 0.045), 12, 34);
  const bottom = Math.round(c.depth * 0.45 + 14);
  return { side, top, bottom, w: w - 2 * side, h: h - top - bottom };
}
const CURLS = ["both", "right", "left", "both", "flat"];

/**
 * A sticky note holding text: one element that is the ornament (its text is its own) and the plate.
 * extra: more markup inside the note (vote dots in the strip). center: centre the text block.
 */
function note(ctx, inner, { w, h, color, rot = 0, seed = 1, curl = "both", cls = "", step = "", style = "", center = false, extra = "", align = "" }) {
  const d = derive(ctx.theme);
  const b = noteBox(w, h, curl, seed);
  const tr = rot ? `transform:rotate(${rot.toFixed(2)}deg);` : "";
  return `<div class="sn-note ${cls}" data-ornament data-ornament-name="sticky note" data-plate style="width:${px(w)};height:${px(h)};${tr}${style}"${step}>${noteArt({ w, h, color, seed, curl, shadow: d.shadow, shadowAlpha: d.shadowAlpha })}${extra}<div class="sn-nt${center ? " mid" : ""}${align ? ` ${align}` : ""}" style="padding:${b.top}px ${b.side}px ${b.bottom}px">${inner}</div></div>`;
}
const rotOf = (r, max = 2) => (r() - 0.5) * 2 * max;
const seedOf = (ctx, salt) => hash(`${ctx.deck.title}|${ctx.index}|${salt}`) % 100000;

/** Vote dots across the right of a note's adhesive strip. */
function voteDots(ctx, n, w, h, curl, seed) {
  if (!n) return "";
  const d = derive(ctx.theme), c = curlOf(w, h, curl, seed);
  const dia = clamp(Math.round(c.strip * 0.62), 20, 34), gap = dia * 0.82;
  const list = Array.from({ length: n }, (_, i) => ({ x: dia / 2 + 3 + i * gap, y: dia / 2 + 3, color: d.noteRed }));
  const bw = dia + 6 + (n - 1) * gap;
  return dots({ w: bw, h: dia + 6, d: dia, list, seed, x: w - bw - 10, y: Math.max(2, (c.strip - dia - 6) / 2), name: "vote dots", cls: "sn-votes" });
}

// ---------------------------------------------------------------- title, closing

function cover(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const H = room(s, ctx, { title: false, kick: true });
  const nw = s.subtitle ? 1060 : 1180, sideW = W - nw - 70;
  const nh = Math.round(Math.min(H - 24, 680));
  const seed = seedOf(ctx, "cover"), curl = "both";
  const b = noteBox(nw, nh, curl, seed);
  const z = pick(LADDER(reading(ctx) ? 120 : 136, 56), (v) => lines(s.title, v, b.w, emFor(ctx, "display")) <= 3 && textH(ctx, s.title, v, b.w, "display", 1.02) <= b.h * 0.94);
  const hero = note(ctx, `<h1 class="sn-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>`, { w: nw, h: nh, color: d.notes[0], rot: -1.2, seed, curl, center: true });
  let side;
  if (s.subtitle) {
    const sw = sideW - 30, sh = Math.round(Math.min(460, nh * 0.74)), sseed = seed + 1;
    const sb = noteBox(sw, sh, "right", sseed);
    const sz = fitStack(ctx, [{ text: s.subtitle }], sb.w, sb.h * 0.96, 56, floor(ctx));
    side = `<div class="sn-cover-side">${note(ctx, `<p class="sn-hand" style="font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>`, { w: sw, h: sh, color: d.notes[2], rot: 2, seed: sseed, curl: "right", center: true })}
      <div class="sn-deco-row">${dots({ w: 170, h: 60, d: 40, colors: d.dots, seed: seed + 2, cls: "flow" })}${star({ size: 92, color: d.red, seed: seed + 3, cls: "flow" })}</div></div>`;
  } else {
    side = `<div class="sn-cover-side">${stickyNote({ w: 300, h: 300, color: d.notes[3], seed: seed + 4, curl: "right", rot: 2.4, shadow: d.shadow, shadowAlpha: d.shadowAlpha, cls: "flow" })}${star({ size: 100, color: d.red, seed: seed + 3, cls: "flow" })}</div>`;
  }
  return frame(s, ctx, `${kicker(s, ctx)}<div class="sn-cover" style="grid-template-columns:${nw}px minmax(0,1fr);gap:70px">${hero}${side}</div>`);
}


/**
 * The closing contact, set through ctx.contact: it breaks at a space or after @ / , only (never at a hyphen
 * or a dot). The largest size from 36 px down to 24 px at which it takes at most 2 lines of 1500 px, and the
 * lines it takes there (a bold face: 10% over the style's average); none fits: a DeckError naming the slide.
 */
function contactFit(s, ctx) {
  const em = emFor(ctx, "display");
  const width = (z) => (t) => (em?.font ? advancesWidth(t, { font: em.font, size: z, weight: 800, tracking: 0.01 }) : symbolWidth(t, { em: em * 1.1 + 0.01, weight: 800 }) * z);
  for (let z = 36; z >= 24; z -= 2) {
    const n = wrapContact(String(s.contact).trim(), { max: 1500 * 0.93, width: width(z) });
    if (n <= 2) return { z, n };
  }
  throw new DeckError(`slide ${ctx.index} (closing): the contact "${s.contact}" does not fit in 2 lines even at 24 px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
}

function closing(s, ctx) {
  const cf = s.contact ? contactFit(s, ctx) : null;
  const d = derive(ctx.theme);
  const sub = s.subtitle ? textH(ctx, s.subtitle, 56, 1400, "hand", 1.15) + 24 : 0;
  const H = room(s, ctx, { title: false }) - sub - (cf ? Math.max(90, 30 + cf.n * cf.z * 1.3 + 12) : 0);
  const nw = 1280, nh = Math.round(Math.min(H, 600)), seed = seedOf(ctx, "close");
  const b = noteBox(nw, nh, "both", seed);
  const z = pick(LADDER(128, hfloor(ctx, 56)), (v) => lines(s.title, v, b.w, emFor(ctx, "display")) <= 3 && textH(ctx, s.title, v, b.w, "display", 1.04) <= b.h * 0.95);
  const subZ = s.subtitle ? pick(LADDER(56, floor(ctx)), (v) => lines(s.subtitle, v, 1400, emFor(ctx, "hand")) <= 2) : 0;
  const subH = s.subtitle ? `<p class="sn-label sn-close-sub" style="font-size:${px(subZ)}">${ctx.inline(s.subtitle)}</p>` : "";
  const card = note(ctx, `<h1 class="sn-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>`, { w: nw, h: nh, color: d.notes[1], rot: 1, seed, curl: "both", center: true });
  const contact = s.contact ? `<p class="sn-contact" style="font-size:${px(cf.z)}">${ctx.contact(s.contact)}</p>` : "";
  return frame(s, ctx, `<div class="sn-close">${subH}<div class="sn-close-row">${dots({ w: 120, h: 150, d: 42, list: [{ x: 30, y: 30, color: d.dots[0] }, { x: 80, y: 74, color: d.dots[1] }, { x: 36, y: 120, color: d.dots[2] }], seed, cls: "flow" })}${card}${star({ size: 110, color: d.red, seed: seed + 1, cls: "flow" })}</div>${contact}</div>`);
}

// ---------------------------------------------------------------- agenda, section, statement

function agenda(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 1);
  const leftW = 440, gap = 64, areaW = W - leftW - gap;
  const H = room(s, ctx, { title: false });
  const n = s.items.length;
  const cols = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const g = 34;
  const cw = (areaW - g * (cols - 1)) / cols, ch = (H - g * (rows - 1)) / rows;
  const nw = Math.round(cw - 12), nh = Math.round(Math.min(ch - 14, nw * 1.08));
  const boxes = s.items.map((_, i) => noteBox(nw, nh, CURLS[i % 5], seedOf(ctx, `a${i}`)));
  const ib = { w: Math.min(...boxes.map((b) => b.w)), h: Math.min(...boxes.map((b) => b.h)) };
  const fs = pick(LADDER(rows === 1 ? 64 : 56, floor(ctx)), (z) => s.items.every((t) => z * 1.5 * 1.05 + 10 + textH(ctx, t, z, ib.w, "hand", 1.14) <= ib.h));
  const ink = d.noteAccent;
  const notes = s.items.map((t, i) => note(ctx, `<p class="sn-num" style="font-size:${px(fs * 1.5)};color:${ink}">${i + 1}</p><p class="sn-hand" style="font-size:${px(fs)}">${ctx.inline(t)}</p>`,
    { w: nw, h: nh, color: noteColour(d, i, ctx.index), rot: rotOf(r, 2.2), seed: seedOf(ctx, `a${i}`), curl: CURLS[i % 5], center: true })).join("");
  const title = s.title ?? "Agenda";
  const left = `<div class="sn-agenda-l">${kicker(s, ctx)}<h2 class="sn-h2" style="font-size:${px(H2(ctx) * 1.22)}">${ctx.esc(title)}</h2>${underline({ w: 300, h: 30, color: d.red, seed: seedOf(ctx, "u"), cls: "flow" })}${arrow({ w: 200, h: 120, color: d.line, seed: seedOf(ctx, "ar"), cls: "flow sn-agenda-arrow" })}</div>`;
  return frame(s, ctx, `<div class="sn-agenda" style="grid-template-columns:${leftW}px minmax(0,1fr);gap:${gap}px">${left}<div class="sn-grid" style="grid-template-columns:repeat(${cols},${px(cw)});grid-template-rows:repeat(${rows},${px(ch)});gap:${g}px">${notes}</div></div>`);
}

function section(s, ctx) {
  const d = derive(ctx.theme);
  const H = room(s, ctx, { title: false, kick: true });
  const side = Math.round(Math.min(560, H - 20)), gap = 80, textW = W - side - gap;
  const z = pick(LADDER(160, hfloor(ctx, 72)), (v) => lines(s.title, v, textW, emFor(ctx, "display")) <= 3 && textH(ctx, s.title, v, textW, "display", 1.02) <= H - 90);
  const seed = seedOf(ctx, "sec");
  const left = s.number
    ? note(ctx, `<p class="sn-secnum" style="font-size:${px(Math.min(noteBox(side, side).h * 0.86, noteBox(side, side).w / (String(s.number).length * (ctx.theme.fonts.display.brand ? faceEm(ctx.theme.fonts.display, { text: String(s.number) }) : symbolWidth(String(s.number), { em: 0.6 }) / [...String(s.number)].length))))}">${ctx.esc(s.number)}</p>`, { w: side, h: side, color: noteColour(d, ctx.index, 1), rot: -2, seed, curl: "right", center: true })
    : `<div class="sn-sec-art">${stickyNote({ w: side, h: side, color: noteColour(d, ctx.index, 1), seed, curl: "right", rot: -2, shadow: d.shadow, shadowAlpha: d.shadowAlpha, cls: "flow" })}</div>`;
  const right = `<div>${kicker(s, ctx)}<h1 class="sn-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${underline({ w: 460, h: 36, color: d.red, seed: seed + 1, width: 8, double: true, cls: "flow sn-sec-ul" })}</div>`;
  return frame(s, ctx, `<div class="sn-section" style="grid-template-columns:${side}px minmax(0,1fr);gap:${gap}px">${left}${right}</div>`);
}

function statement(s, ctx) {
  const d = derive(ctx.theme);
  const H = room(s, ctx, { title: false, kick: true });
  const nw = W - 250, nh = Math.round(Math.min(H - 16, 780)), seed = seedOf(ctx, "st");
  const b = noteBox(nw, nh, "both", seed);
  // Excalifont's ascenders and descenders run long (l over p spans about 1.2 em), so its lines open to 1.3
  const lh = /excalifont/i.test(ctx.theme.fonts.body.family) ? 1.3 : 1.16;
  const z = pick(LADDER(reading(ctx) ? 84 : 96, floor(ctx)), (v) => textH(ctx, s.text, v, b.w * 0.94, "hand", lh) <= b.h * 0.94);
  const card = note(ctx, `<p class="sn-hand sn-say" style="font-size:${px(z)}${lh === 1.16 ? "" : `;line-height:${lh}`}">${ctx.inline(s.text)}</p>`, { w: nw, h: nh, color: noteColour(d, ctx.index, 0), rot: -0.8, seed, curl: "both", center: true });
  const deco = `<div class="sn-side">${star({ size: 110, color: d.red, seed: seed + 1, cls: "flow" })}${dots({ w: 70, h: 180, d: 44, list: [{ x: 30, y: 30, color: d.dots[0] }, { x: 40, y: 88, color: d.dots[0] }, { x: 28, y: 146, color: d.dots[1] }], seed: seed + 2, cls: "flow" })}${tick({ size: 100, color: d.blue, seed: seed + 3, cls: "flow" })}</div>`;
  return frame(s, ctx, `${kicker(s, ctx)}<div class="sn-state" style="grid-template-columns:${nw}px minmax(0,1fr)">${card}${deco}</div>`);
}

// ---------------------------------------------------------------- lists

function bullets(s, ctx) {
  const d = derive(ctx.theme);
  const H = room(s, ctx) - 6;
  const nw = W - 240, nh = Math.round(H), seed = seedOf(ctx, "bl");
  const b = noteBox(nw, nh, "flat", seed);
  const n = s.items.length;
  const textW = b.w - 80;
  const need = (z) => s.items.reduce((a, t) => a + textH(ctx, t, z, textW - z * 0.9, "hand", 1.16), 0) + (n - 1) * z * 0.45;
  const fs = pick(LADDER(n <= 3 ? 64 : 56, floor(ctx)), (z) => need(z) <= b.h * 0.95);
  const gap = clamp((b.h * 0.95 - need(fs) + (n - 1) * fs * 0.45) / Math.max(1, n - 1), fs * 0.45, fs * 1.3);
  const dia = Math.round(Math.max(26, fs * 0.66));
  const items = s.items.map((t, i) => `<li${ctx.step(i + 1)} style="grid-template-columns:${px(dia + 28)} minmax(0,1fr)">${dots({ w: dia + 8, h: dia + 8, d: dia, list: [{ x: dia / 2 + 2, y: dia / 2 + 2, color: d.noteDots[i % 2] }], seed: seed + i, cls: "flow sn-mark", style: `margin-top:${px(fs * 0.2)}`, name: "dot sticker" })}<p class="sn-hand" style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const sheet = note(ctx, `<ul class="sn-list" style="gap:${px(gap)}">${items}</ul>`, { w: nw, h: nh, color: d.paper, rot: 0.5, seed, curl: "flat", center: true });
  const deco = `<div class="sn-side">${stickyNote({ w: 170, h: 170, color: d.notes[0], seed: seed + 7, curl: "right", rot: 3, shadow: d.shadow, shadowAlpha: d.shadowAlpha, cls: "flow" })}${arrow({ w: 150, h: 110, color: d.line, seed: seed + 8, flip: true, cls: "flow" })}${stickyNote({ w: 150, h: 150, color: d.notes[1], seed: seed + 9, curl: "left", rot: -2.5, shadow: d.shadow, shadowAlpha: d.shadowAlpha, cls: "flow" })}</div>`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-split" style="grid-template-columns:${nw}px minmax(0,1fr)">${sheet}${deco}</div>`);
}

function comparison(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 4);
  const mid = 150, H = room(s, ctx) - 6;
  const nw = Math.round((W - mid) / 2), nh = Math.round(H);
  const seeds = [seedOf(ctx, "vl"), seedOf(ctx, "vr")];
  const b = noteBox(nw, nh, "both", seeds[0]);
  const innerW = b.w - 50;
  const need = (z) => Math.max(...["left", "right"].map((k) => textH(ctx, s[k].title, z * 1.3, b.w, "display", 1.06) + z * 0.6 + s[k].items.reduce((a, t) => a + textH(ctx, t, z, innerW, "hand", 1.16), 0) + (s[k].items.length - 1) * z * 0.45));
  const fs = pick(LADDER(54, floor(ctx, "multi")), (z) => need(z) <= b.h * 0.95);
  const side = (k, i) => {
    const c = s[k];
    const items = c.items.map((t, j) => `<li style="grid-template-columns:40px minmax(0,1fr)">${i ? tick({ size: 34, width: 5, color: d.note2, seed: seeds[i] + j, cls: "flow sn-mark", style: `margin-top:${px(fs * 0.12)}` }) : dash({ color: d.noteAccent, seed: seeds[i] + j, cls: "flow sn-mark", style: `margin-top:${px(fs * 0.45)}` })}<p class="sn-hand" style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
    return note(ctx, `<h3 class="sn-h3" style="font-size:${px(fs * 1.3)}">${ctx.inline(c.title)}</h3><ul class="sn-list" style="gap:${px(fs * 0.45)};margin-top:${px(fs * 0.6)}">${items}</ul>`,
      { w: nw, h: nh, color: d.notes[i ? 3 : 1], rot: i ? 1.1 : -1.1, seed: seeds[i], curl: i ? "right" : "left", center: true });
  };
  const vs = `<div class="sn-vs-mid">${arrow({ w: 120, h: 80, color: d.line, seed: seedOf(ctx, "vs"), bend: 0.12, cls: "flow" })}</div>`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-vs" style="grid-template-columns:${nw}px ${mid}px ${nw}px">${side("left", 0)}${vs}${side("right", 1)}</div>`);
}
// a short marker dash, for the left list of a comparison
function dash({ w = 34, h = 20, color, seed = 1, ...pos }) {
  return underline({ w, h, color, seed, width: 5, name: "marker dash", ...pos });
}

// ---------------------------------------------------------------- rows of notes

function rowNotes(s, ctx, { kind }) {
  const d = derive(ctx.theme), r = R(ctx, 5);
  const n = s.items.length, arrowW = kind === "process" ? 76 : 0, gap = kind === "process" ? 0 : n >= 4 ? 36 : 48;
  const nw = Math.round((W - gap * (n - 1) - arrowW * (n - 1)) / n - 8);
  const H = room(s, ctx) - 10;
  const nh = Math.round(H);
  const boxes = s.items.map((_, i) => noteBox(nw, nh, CURLS[(i + 1) % 5], seedOf(ctx, `c${i}`)));
  const ib = { w: Math.min(...boxes.map((b) => b.w)), h: Math.min(...boxes.map((b) => b.h)) };
  const tk = 1.25, numK = kind === "process" ? 1.6 : 0;
  const parts = (it) => [
    ...(numK ? [{ fixed: 0, text: "1", k: numK, face: "display", lh: 1, gap: 0.3 }] : []),
    { text: it.title, k: tk, lh: 1.1, gap: 0.2 }, { fixed: 22 }, { text: it.body, lh: 1.18 },
  ];
  const lad = LADDER(n <= 2 ? 60 : n === 3 ? 52 : 46, floor(ctx, "multi"));
  let fs = pick(lad, (z) => s.items.every((it) => stackH(ctx, parts(it), z, ib.w) <= ib.h * 0.96));
  const out = [];
  s.items.forEach((it, i) => {
    const seed = seedOf(ctx, `c${i}`);
    const num = numK ? `<p class="sn-num" style="font-size:${px(fs * numK)};color:${d.noteAccent}">${i + 1}</p>` : "";
    out.push(note(ctx, `${num}<h3 class="sn-h3 sn-hand-b" style="font-size:${px(fs * tk)}">${ctx.inline(it.title)}</h3>${underline({ w: Math.min(160, ib.w * 0.6), h: 22, color: noteColour(d, i, 0) === d.notes[1] ? d.note2 : d.noteAccent, seed, width: 5, cls: "flow sn-ul" })}<p class="sn-hand" style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`,
      { w: nw, h: nh, color: noteColour(d, i, ctx.index), rot: rotOf(r, 1.6), seed, curl: CURLS[(i + 1) % 5], step: ctx.step(i + 1), center: true }));
    if (arrowW && i < n - 1) out.push(`<div class="sn-gap">${arrow({ w: 64, h: 50, color: d.line, seed: seed + 9, bend: 0.1, cls: "flow" })}</div>`);
  });
  const cols = arrowW ? Array.from({ length: n }, () => "minmax(0,1fr)").join(` ${arrowW}px `) : `repeat(${n},minmax(0,1fr))`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-row" style="grid-template-columns:${cols};gap:${gap}px">${out.join("")}</div>`);
}
const columns = (s, ctx) => rowNotes(s, ctx, { kind: "columns" });
const process = (s, ctx) => rowNotes(s, ctx, { kind: "process" });

function stats(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 6);
  const n = s.items.length, gap = n >= 4 ? 40 : 56;
  const nw = Math.round((W - gap * (n - 1)) / n - 8);
  const H = room(s, ctx) - 10;
  const nh = Math.round(Math.min(H, nw * 1.55));
  const ib = noteBox(nw, nh, "both", 1);
  const longest = s.items.reduce((m, it) => Math.max(m, numLen(ctx, it.value, 0.6)), 1);
  const vz = Math.round(clamp(ib.w / (longest * 0.6), 56, n <= 2 ? 200 : 150));
  const fs = pick(LADDER(60, floor(ctx)), (z) => s.items.every((it) => vz * 1.05 + 40 + textH(ctx, it.label, z, ib.w, "hand", 1.16) <= ib.h * 0.96));
  const cells = s.items.map((it, i) => {
    const seed = seedOf(ctx, `s${i}`);
    return note(ctx, `<p class="sn-stat" style="font-size:${px(vz)}">${ctx.esc(it.value)}</p>${underline({ w: Math.min(220, ib.w * 0.7), h: 26, color: d.noteAccent, seed, width: 6, cls: "flow sn-ul" })}<p class="sn-hand" style="font-size:${px(fs)}">${ctx.inline(it.label)}</p>`,
      { w: nw, h: nh, color: noteColour(d, i, ctx.index + 1), rot: rotOf(r, 1.8), seed, curl: CURLS[i % 5], step: ctx.step(i + 1), center: true });
  }).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-row sn-stats" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${cells}</div>`);
}

// ---------------------------------------------------------------- numbers and charts

function bignumber(s, ctx) {
  const d = derive(ctx.theme);
  const H = room(s, ctx, { title: false });
  const rightW = 620, gap = 70, nw = W - rightW - gap, nh = Math.round(Math.min(H, 760)), seed = seedOf(ctx, "big");
  const b = noteBox(nw, nh, "both", seed);
  const chars = String(s.number).length;
  const z = Math.round(Math.min(b.h * 0.66, b.w / (numLen(ctx, s.number, 0.6) * 0.6)));
  const card = note(ctx, `<p class="sn-num-big" style="font-size:${px(z)}">${ctx.esc(s.number)}</p>${underline({ w: Math.min(b.w * 0.8, chars * z * 0.5), h: 40, color: d.noteAccent, seed, width: 10, double: true, cls: "flow sn-ul" })}`,
    { w: nw, h: nh, color: noteColour(d, ctx.index, 0), rot: -1.4, seed, curl: "both", center: true, align: "c" });
  const lz = pick(LADDER(72, floor(ctx)), (v) => textH(ctx, s.label, v, rightW, "hand", 1.16) <= H - 300 - (s.kicker ? 60 : 0));
  const right = `<div class="sn-big-r">${kicker(s, ctx)}<p class="sn-hand sn-wall" style="font-size:${px(lz)}">${ctx.inline(s.label)}</p>${arrow({ w: 220, h: 120, color: d.line, seed: seed + 1, flip: true, cls: "flow" })}${dots({ w: 180, h: 60, d: 42, colors: d.dots, seed: seed + 2, cls: "flow" })}</div>`;
  return frame(s, ctx, `<div class="sn-big" style="grid-template-columns:${nw}px minmax(0,1fr);gap:${gap}px">${card}${right}</div>`);
}

function chart(kind, s, ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const H = room(s, ctx) - 6;
  const nw = W, nh = Math.round(H), seed = seedOf(ctx, "ch");
  const b = noteBox(nw, nh, "flat", seed);
  const cw = Math.round(b.w), chh = Math.round(Math.max(260, b.h - 10));
  const bar = contrast(p.accent2 ?? p.accent, d.paper) >= 2 ? (p.accent2 ?? p.accent) : d.note2;
  const colors = kind === "bars"
    ? { bar, highlight: d.noteRed, axis: d.noteMuted, label: d.noteInk, value: d.noteInk, surface: d.paper }
    : { line: d.noteRed, dot: d.noteInk, axis: d.noteMuted, label: d.noteInk, value: d.noteInk, surface: d.paper };
  const hi = kind === "bars" && s.data.some((x) => x && x.highlight) ? { highlight: s.data.findIndex((x) => x && x.highlight) } : {};
  const svg = ctx.chart[kind](s.data, { width: cw, height: chh, colors, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: reading(ctx) ? 28 : 32, title: s.title, ...hi, ...(kind === "line" ? { values: s.data.length > 6 ? "ends" : "all" } : {}) });
  return frame(s, ctx, `${h2(s, ctx)}${note(ctx, `<div class="sn-chart">${svg}</div>`, { w: nw, h: nh, color: d.paper, rot: 0, seed, curl: "flat", center: true })}`);
}

// ---------------------------------------------------------------- timeline

function timeline(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 8);
  const n = s.items.length, gap = n >= 5 ? 26 : 40;
  const lineH = 96;
  const nw = Math.round((W - gap * (n - 1)) / n - 8);
  const H = room(s, ctx) - lineH - 16;
  const nh = Math.round(Math.min(H, nw * 1.6));
  const boxes = s.items.map((_, i) => noteBox(nw, nh, CURLS[(i + 2) % 5], seedOf(ctx, `t${i}`)));
  const ib = { w: Math.min(...boxes.map((b) => b.w)), h: Math.min(...boxes.map((b) => b.h)) };
  const wk = 1.3;
  const fs = pick(LADDER(n <= 3 ? 56 : 48, floor(ctx, "multi")), (z) => s.items.every((it) => textH(ctx, it.when, Math.max(floor(ctx), z * wk), ib.w, "display", 1.05) + z * 0.4 + textH(ctx, it.what, z, ib.w, "hand", 1.18) <= ib.h * 0.96));
  const wz = Math.max(floor(ctx), Math.round(fs * wk));
  const notes = s.items.map((it, i) => note(ctx, `<p class="sn-when" style="font-size:${px(wz)};color:${d.noteAccent}">${ctx.esc(it.when)}</p><p class="sn-hand" style="font-size:${px(fs)};margin-top:${px(fs * 0.4)}">${ctx.inline(it.what)}</p>`,
    { w: nw, h: nh, color: noteColour(d, i, ctx.index), rot: rotOf(r, 1.8), seed: seedOf(ctx, `t${i}`), curl: CURLS[(i + 2) % 5], step: ctx.step(i + 1), center: true })).join("");
  // a marker line under the notes with a vote-dot at each stop, in its own row
  const cx = (i) => (nw + 8) / 2 + i * (nw + 8 + gap);
  const line = `<div class="sn-tl-line">${arrow({ w: W, h: lineH, color: d.line, seed: seedOf(ctx, "tl"), bend: 0.02, width: 6, cls: "flow" })}${dots({ w: W, h: lineH, d: 34, list: s.items.map((_, i) => ({ x: cx(i), y: lineH * (0.86 - (0.74 * cx(i)) / W), color: d.dots[i % 3] })), seed: seedOf(ctx, "td"), cls: "sn-tl-dots" })}</div>`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-tl"><div class="sn-row" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px;align-items:end">${notes}</div>${line}</div>`);
}

// ---------------------------------------------------------------- quote, image, team

function quote(s, ctx) {
  const d = derive(ctx.theme);
  const H = room(s, ctx, { title: false });
  const nw = 1500, nh = Math.round(Math.min(H, 800)), seed = seedOf(ctx, "q");
  const b = noteBox(nw, nh, "both", seed);
  const markZ = reading(ctx) ? 110 : 130;
  const whoH = s.who ? 80 : 0;
  const z = pick(LADDER(reading(ctx) ? 68 : 80, floor(ctx)), (v) => markZ * 1.0 + textH(ctx, s.text, v, b.w, "hand", 1.18) + whoH <= b.h * 0.95);
  const who = s.who ? `<p class="sn-who">${ctx.esc(s.who)}</p>` : "";
  const inner = `<p class="sn-qmark" style="font-size:${px(markZ)};color:${d.noteAccent}">“</p><blockquote class="sn-hand" style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>${who}`;
  return frame(s, ctx, `<div class="sn-quote">${note(ctx, inner, { w: nw, h: nh, color: noteColour(d, ctx.index, 2), rot: -0.7, seed, curl: "both", center: true })}</div>`);
}

function image(s, ctx) {
  const d = derive(ctx.theme);
  const cap = !!s.caption;
  const sideW = cap ? 500 : 0, gap = cap ? 60 : 0;
  const H = room(s, ctx, { title: false });
  const iw = cap ? W - sideW - gap : Math.min(W, 1500), ih = Math.round(H - 10);
  const fig = `<figure class="sn-photo" style="width:${px(iw)};height:${px(ih)}"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}" style="width:${px(iw - 36)};height:${px(ih - 36)}"></figure>`;
  let side = "";
  if (cap) {
    const seed = seedOf(ctx, "img"), nw = sideW - 20, nh = Math.round(Math.min(ih * 0.7, 520));
    const b = noteBox(nw, nh, "right", seed);
    const cz = fitStack(ctx, [{ text: s.caption }], b.w, b.h * 0.95, 52, floor(ctx));
    side = `<div class="sn-img-side">${note(ctx, `<p class="sn-hand" style="font-size:${px(cz)}">${ctx.inline(s.caption)}</p>`, { w: nw, h: nh, color: noteColour(d, ctx.index, 0), rot: 2, seed, curl: "right", center: true })}${arrow({ w: 180, h: 110, color: d.line, seed: seed + 1, flip: true, cls: "flow" })}</div>`;
  }
  return frame(s, ctx, `<div class="sn-image" style="grid-template-columns:${iw}px ${cap ? `${sideW}px` : ""};gap:${gap}px">${fig}${side}</div>`);
}

function team(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 9);
  const n = s.items.length;
  const perRow = n <= 3 ? n : n === 4 ? 4 : 3, rows = Math.ceil(n / perRow);
  const gx = 44, gy = 36;
  const cw = (W - gx * (perRow - 1)) / perRow;
  const H = (room(s, ctx) - (rows - 1) * gy) / rows;
  const nw = Math.round(cw - 10), nh = Math.round(Math.min(H, rows === 1 ? nw * 1.3 : H));
  const tall = rows === 1;
  const ib = noteBox(nw, nh, "both", 1);
  const face = Math.round(tall ? Math.min(ib.w * 0.6, ib.h * 0.42, 220) : Math.min(ib.h * 0.8, 150));
  const textW = tall ? ib.w : ib.w - face - 28;
  const roleMin = reading(ctx) ? 24 : 24;
  const fs = pick(LADDER(44, Math.max(roleMin, floor(ctx) - 6)), (z) => Math.max(32, z * 1.2) >= (reading(ctx) ? 24 : 32) && s.items.every((it) => (tall ? face + 24 : 0) + textH(ctx, it.name, Math.max(reading(ctx) ? 24 : 32, z * 1.2), textW, "display", 1.08) + 8 + textH(ctx, it.role, z, textW, "hand", 1.16) <= ib.h * 0.96));
  const nz = Math.max(reading(ctx) ? 24 : 32, Math.round(fs * 1.2));
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const cells = s.items.map((it, i) => {
    const seed = seedOf(ctx, `p${i}`);
    const fill = d.noteDots[i % 2];
    const on = contrast("#FFFFFF", fill) >= contrast(d.noteInk, fill) ? "#FFFFFF" : d.noteInk;
    const pic = it.photo
      ? `<div class="sn-face" style="width:${px(face)};height:${px(face)}"><img src="${ctx.img(it.photo)}" alt="" style="width:${px(face)};height:${px(face)}"></div>`
      : `<div class="sn-face sn-initials" style="width:${px(face)};height:${px(face)}">${dots({ w: face, h: face, d: face - 6, list: [{ x: face / 2, y: face / 2, color: fill }], seed, ornament: false, cls: "sn-dotart" })}<span style="font-size:${px(face * 0.36)};color:${liftTone(on, fill, 4.6).hex}">${ctx.esc(initials(it.name))}</span></div>`;
    return note(ctx, `<div class="sn-person ${tall ? "tall" : ""}">${pic}<div class="sn-person-t"><h3 class="sn-name" style="font-size:${px(nz)}">${ctx.esc(it.name)}</h3><p class="sn-hand" style="font-size:${px(fs)}">${ctx.esc(it.role)}</p></div></div>`,
      { w: nw, h: nh, color: noteColour(d, i, ctx.index), rot: rotOf(r, 1.6), seed, curl: CURLS[i % 5], center: true });
  }).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-team" style="grid-template-columns:repeat(${perRow},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr));gap:${gy}px ${gx}px">${cells}</div>`);
}

// ---------------------------------------------------------------- the signature: note-board

// limits: groups, notes per group, notes in all, words per note, label and takeaway (speaker / reading)
export const NOTE_BOARD = { groups: [2, 3], perGroup: [1, 4], notes: [4, 9], note: [8, 12], label: 4, takeaway: [10, 14], votes: 5, rot: 3 };

function noteBoard(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 11);
  const at = `slide ${ctx.index}: note-board`;
  const rd = reading(ctx), L = NOTE_BOARD;
  const groups = s.items;
  if (!Array.isArray(groups) || groups.length < L.groups[0] || groups.length > L.groups[1]) throw new DeckError(`${at}: ${L.groups[0]} to ${L.groups[1]} groups (items), got ${Array.isArray(groups) ? groups.length : 0}`);
  let total = 0;
  const all = groups.map((g, gi) => {
    if (!g || typeof g !== "object") throw new DeckError(`${at}: group ${gi + 1} must be an object with a title, a body and notes`);
    if (words(g.title) > L.label) throw new DeckError(`${at}: group ${gi + 1} label (title) at most ${L.label} words, got ${words(g.title)}`);
    const tMax = L.takeaway[rd ? 1 : 0];
    if (words(g.body) > tMax) throw new DeckError(`${at}: group ${gi + 1} takeaway (body) at most ${tMax} words in ${rd ? "reading" : "speaker"} density, got ${words(g.body)}`);
    if (!Array.isArray(g.notes)) throw new DeckError(`${at}: group ${gi + 1} needs notes, an array of 1 to 4 short notes`);
    if (g.notes.length < L.perGroup[0] || g.notes.length > L.perGroup[1]) throw new DeckError(`${at}: group ${gi + 1} has ${L.perGroup[0]} to ${L.perGroup[1]} notes, got ${g.notes.length}`);
    total += g.notes.length;
    return g.notes.map((nt, ni) => {
      const o = typeof nt === "string" ? { text: nt } : nt;
      if (!o || typeof o !== "object" || typeof o.text !== "string" || !o.text.trim()) throw new DeckError(`${at}: group ${gi + 1} note ${ni + 1} must be text, or { text, votes }`);
      const nMax = L.note[rd ? 1 : 0];
      if (words(o.text) > nMax) throw new DeckError(`${at}: group ${gi + 1} note ${ni + 1} at most ${nMax} words in ${rd ? "reading" : "speaker"} density, got ${words(o.text)}`);
      const v = o.votes ?? 0;
      if (!Number.isInteger(v) || v < 0 || v > L.votes) throw new DeckError(`${at}: group ${gi + 1} note ${ni + 1} votes must be a whole number from 0 to ${L.votes}, got ${JSON.stringify(o.votes)}`);
      return { text: o.text, votes: v };
    });
  });
  if (total < L.notes[0] || total > L.notes[1]) throw new DeckError(`${at}: ${L.notes[0]} to ${L.notes[1]} notes in all, got ${total}`);

  const G = groups.length;
  const ggap = G === 3 ? 50 : 84, ngap = 24;
  const H = room(s, ctx);
  // try every arrangement (1, 2 or 3 notes across in each group) and keep the one with the biggest notes
  const plan = (gcols) => {
    const colSum = gcols.reduce((a, b) => a + b, 0);
    const unit = (W - ggap * (G - 1) - ngap * gcols.reduce((a, c) => a + (c - 1), 0)) / colSum;
    const gw = (gi) => gcols[gi] * unit + (gcols[gi] - 1) * ngap;
    const labZ = pick(LADDER(rd ? 46 : 54, floor(ctx)), (z) => groups.every((g, gi) => lines(g.title, z, gw(gi), emFor(ctx, "hand")) <= 1));
    const tkZ = pick(LADDER(rd ? 34 : 40, floor(ctx)), (z) => groups.every((g, gi) => lines(g.body, z, gw(gi) - 70, emFor(ctx, "hand")) <= 2));
    // each group stacks label, notes and takeaway in its own column: the tallest decides the note height
    const per = all.map((ns, gi) => {
      const rows = Math.ceil(ns.length / gcols[gi]);
      const fixed = textH(ctx, groups[gi].title, labZ, gw(gi), "hand", 1.1) + 30 + textH(ctx, groups[gi].body, tkZ, gw(gi) - 70, "hand", 1.15) + 22 + 20;
      return (H - fixed - (rows - 1) * ngap) / rows - 8;
    });
    const hAvail = Math.min(...per);
    const nw = Math.round(Math.min(unit - 10, hAvail * 1.25));
    const nh = Math.round(Math.min(hAvail, nw * 1.3));
    const ib = noteBox(nw, nh, "both", 1);
    const fits = (z) => all.every((ns) => ns.every((o) => textH(ctx, o.text, z, ib.w, "hand", 1.15) <= ib.h * 0.95));
    const fs = pick(LADDER(rd ? 44 : 52, floor(ctx)), fits);
    // bigger notes win; an arrangement whose notes cannot hold their text at the floor never does
    return { gcols, unit, gw, labZ, tkZ, nw, nh, fs, score: (fits(fs) ? 1e4 : 0) + fs * 10 + Math.min(nw, nh * 1.1) };
  };
  let options = [[]];
  for (const ns of all) options = options.flatMap((o) => [1, 2, 3].filter((c) => c <= ns.length && (c > 1 || ns.length <= 2)).map((c) => [...o, c]));
  const best = options.map(plan).reduce((a, b) => (b.score > a.score ? b : a));
  const { gcols, unit, gw, labZ, tkZ, nw, nh, fs } = best;

  let k = 0;
  const html = all.map((ns, gi) => {
    const g = groups[gi];
    const col = gi % 2 ? d.accent2Text : d.accentText;
    const notes = ns.map((o, ni) => {
      const seed = seedOf(ctx, `nb${gi}.${ni}`), curl = CURLS[(k + 2) % 5];
      const rot = clamp(rotOf(r, 2.4), -L.rot, L.rot);
      const lone = ns.length === 3 && gcols[gi] === 2 && ni === 2; // the third note sits under the gap between the first two
      const cell = `grid-column:${lone ? "1 / span 2" : "auto"};${lone ? "justify-self:center;" : ""}`;
      const el = note(ctx, `<p class="sn-hand" style="font-size:${px(fs)}">${ctx.inline(o.text)}</p>`,
        { w: nw, h: nh, color: d.notes[(gi * 2 + ni + ctx.index) % 4], rot, seed, curl, center: true, style: cell, extra: voteDots(ctx, o.votes, nw, nh, curl, seed) });
      k++;
      return el;
    }).join("");
    const label = `<p class="sn-label" style="font-size:${px(labZ)};color:${col}">${ctx.esc(g.title)}</p>${underline({ w: Math.min(gw(gi) * 0.7, plain(g.title).length * labZ * emFor(ctx, "hand") * 1.05 + 20), h: 24, color: gi % 2 ? d.blue : d.red, seed: seedOf(ctx, `nl${gi}`), width: 6, cls: "flow sn-ul" })}`;
    const take = `<div class="sn-take">${arrow({ w: 56, h: 40, color: d.line, seed: seedOf(ctx, `nt${gi}`), bend: 0.18, width: 4.5, cls: "flow" })}<p class="sn-hand sn-wall" style="font-size:${px(tkZ)}">${ctx.inline(g.body)}</p></div>`;
    return `<div class="sn-group" style="width:${px(gw(gi))}"${ctx.step(gi + 1)}>${label}<div class="sn-gnotes" style="grid-template-columns:repeat(${gcols[gi]},${px(unit)});gap:${ngap}px">${notes}</div>${take}</div>`;
  }).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="sn-board" style="gap:${ggap}px">${html}</div>`);
}

export const layouts = {
  title: cover,
  agenda, section, statement, bullets, columns, bignumber, stats,
  bars: (s, ctx) => chart("bars", s, ctx),
  line: (s, ctx) => chart("line", s, ctx),
  timeline, process, comparison, quote, image, team,
  closing,
  "note-board": noteBoard,
};
