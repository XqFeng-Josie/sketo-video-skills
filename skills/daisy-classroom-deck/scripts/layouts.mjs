// The layouts of daisy-classroom-deck: all 17 common layouts plus the signature schedule (a lesson plan).
//
// Look: warm paper with a light grain, paper cards with a soft pen edge and a flat offset shadow, ruled
// lines between list rows, scalloped badges that hold numbers, and hand-drawn flowers (ornaments.mjs)
// that always sit in their own grid cell or row, never over a text box. A badge that holds text is plain
// art inside a box marked data-plate, and its text sits in the square inside the stitched ring.
//
// Fill: each layout knows its geometry (1920 x 1080, the safe area, the footer), estimates how text wraps
// at a candidate size (greedy word wrap with per-face character widths) and takes the largest size from
// a ladder that fits. Short content is set large; the longest content the schema allows still fits at the
// family's speaker floors. Rows and lists spread into the free height. Every flower is seeded from the
// deck title and the slide number, so a build is deterministic.
import { DeckError } from "./deck/build.mjs";
import { advancesWidth, faceEm, symbolWidth, advancesFn, wrapContact, wrapLines } from "./deck/measure.mjs";
import { daisy, daisyStem, forgetMeNot, lavender, leaf, badge, badgeInner, gingham, pencilLine, pencilArrow, doodleStar, doodleTick, petals, paperGrain, daisyChain, rng, hash, mix } from "./ornaments.mjs";
import { derive, onFill } from "./tones.mjs";
import { liftTone } from "./sketo-lint/color.mjs";

const px = (n) => `${Math.round(n)}px`;
const words = (t) => (String(t ?? "").trim() ? String(t).trim().split(/\s+/).length : 0);
const plain = (t) => String(t ?? "").replace(/\*\*?([^*]+)\*\*?/g, "$1");
const seedOf = (ctx, salt = "") => hash(`${ctx.deck.title}|${ctx.index}|${salt}`);

// ---------------------------------------------------------------- measuring

// average advance per character (em), measured on the faces at their set weights, with a little margin
const EM = {
  classroom: { display: 0.51, body: 0.53 },
  notebook: { display: 0.54, body: 0.5 },
  workshop: { display: 0.51, body: 0.51 },
};
// a brand face: the average the build measured in Chrome (deck/faces.mjs; a wide fallback without it)
const emFor = (ctx, face) => (ctx.theme.fonts[face]?.brand ? brandEm(ctx.theme.fonts[face]) : (EM[ctx.theme.fonts.name] ?? EM.classroom)[face]);

// A brand face's average (em) also carries the face, so wraps measure it glyph by glyph with the advances
// the build measured in Chrome (deck/faces.mjs); arithmetic on it still sees the plain average.
const brandEm = (font, upper = false) => Object.assign(new Number(faceEm(font, { upper })), { font, upper });
/** The floor of a headline ladder: lower for a brand display face, which may be much wider than the style's own. */
const hfloor = (ctx, own) => (ctx.theme.fonts.display.brand ? 48 : own);
/** A numeral's length in characters of the style's own average `own` (em): its measured width over `own` for a brand display face. */
const numLen = (ctx, text, own) => (ctx.theme.fonts.display.brand ? advancesWidth(String(text), { font: ctx.theme.fonts.display }) / own : symbolWidth(String(text), { em: own }) / own);
/** Lines a text takes at a size in a width (greedy wrap, breaking where Chrome does, with a little slack); 99 if a run is wider than the box. */
export function lines(text, size, width, em) {
  const n = em?.font ? wrapLines(plain(text).trim(), { max: width * 0.93, width: advancesFn({ font: em.font, size, upper: em.upper }) }) : wrapLines(plain(text).trim(), { max: width * 0.93, width: (w) => symbolWidth(w, { em: +em }) * size, space: em * size * 0.55 });
  return n === Infinity ? 99 : n;
}
const textH = (ctx, text, size, width, face = "body", lh = 1.3) => lines(text, size, width, emFor(ctx, face)) * size * lh;
const pick = (ladder, ok) => ladder.find(ok) ?? ladder[ladder.length - 1];
const LADDER = (max, min = 24) => { const out = []; for (let v = max; v >= min; v -= v > 80 ? 6 : v > 40 ? 3 : 2) out.push(v); if (out[out.length - 1] !== min) out.push(min); return out; };

const W = 1696;                 // frame width (1920 less the safe area)
const SAFE_Y = 72;
const reading = (ctx) => ctx.theme.density === "reading";
// The family's speaker floors at the schema maxima: single-column bodies and labels 32 px, bodies of
// multi-item layouts (columns, process, comparison, timeline) 26 px. Reading density goes down to 24.
export const FLOORS = { single: 32, multi: 26 };
const floor = (ctx, kind = "single") => (reading(ctx) ? 24 : FLOORS[kind]);
const H2 = (ctx) => (reading(ctx) ? 68 : 84);
const h2Size = (s, ctx) => (String(s.title ?? "").length > 40 ? Math.round(H2(ctx) * 0.86) : H2(ctx));

function footH(s, ctx) {
  const fn = s.footnote ? textH(ctx, s.footnote, 22, 1100, "body", 1.3) : 28;
  return Math.max(28, fn) + 24;
}
/** The room left in the main area of a slide, after the footer, body, kicker and headline. */
function room(s, ctx, { title = true, kick = true, band = false } = {}) {
  let h = 1080 - 2 * SAFE_Y - footH(s, ctx) - (band ? 20 : 0);
  if (s.body && reading(ctx)) h -= 26 + textH(ctx, s.body, 26, 1500, "body", 1.38);
  if (kick && s.kicker) h -= 32 + 22;
  if (title && s.title) h -= h2Size(s, ctx) * 1.08 * lines(s.title, h2Size(s, ctx), 1600, emFor(ctx, "display")) + 36;
  return h * 0.97;
}

// ---------------------------------------------------------------- frame

const grainCache = new Map();
function ground(ctx) {
  const p = ctx.theme.palette, d = derive(ctx.theme);
  const k = `${p.ground}|${d.line}|${d.dark}`;
  if (!grainCache.has(k)) grainCache.set(k, paperGrain({ w: 1920, h: 1080, line: d.dark ? "#000000" : d.line, light: d.dark ? "#FFFFFF" : null, seed: 5, cls: "dc-tex" }));
  return grainCache.get(k);
}
const band = (ctx) => {
  const d = derive(ctx.theme);
  return gingham({ w: 1920, h: 46, color: d.gingham.check, cloth: d.gingham.cloth, line: d.line, seed: seedOf(ctx, "band"), check: 20, x: 0, y: 0, cls: "dc-band" });
};

function frame(s, ctx, inner, { cls = "", withBand = false } = {}) {
  const body = s.body && reading(ctx) ? `<p class="dc-body">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="dc-fn">${ctx.esc(s.footnote)}</p>` : `<p class="dc-fn dc-deckname">${ctx.esc(ctx.deck.title)}</p>`;
  const ft = ctx.deck.footer ? `<span class="dc-footer">${ctx.esc(ctx.deck.footer)}</span>` : "";
  const foot = `<footer class="dc-foot" data-role="footnote">${fn}${ft}<span class="dc-page">${String(ctx.index).padStart(2, "0")} / ${String(ctx.total).padStart(2, "0")}</span></footer>`;
  return `${ground(ctx)}${withBand ? band(ctx) : ""}<div class="dc ${withBand ? "dc-banded" : ""} ${cls}"><div class="dc-main">${inner}</div>${body}${foot}</div>`;
}

const kicker = (s, ctx) => (s.kicker ? `<p class="dc-kicker">${ctx.esc(s.kicker)}</p>` : "");
const h2 = (s, ctx) => kicker(s, ctx) + (s.title ? `<h2 class="dc-h2" style="font-size:${px(h2Size(s, ctx))}">${ctx.inline(s.title)}</h2>` : "");

// flower helpers in the theme's colours
const F = (ctx) => {
  const d = derive(ctx.theme);
  return {
    daisy: (o) => daisy({ petal: d.petal, centre: d.centre, line: d.line, ...o }),
    stem: (o) => daisyStem({ petal: d.petal, centre: d.centre, leafC: d.leaf, line: d.line, ...o }),
    fmn: (o) => forgetMeNot({ color: d.wild, eyeC: d.centre, leafC: d.leaf, line: d.line, ...o }),
    lav: (o) => lavender({ color: d.wild2, leafC: d.leaf, line: d.line, ...o }),
    leaf: (o) => leaf({ color: d.leaf, line: d.line, ...o }),
    star: (o) => doodleStar({ color: d.line, fill: d.accent2, ...o }),
    tick: (o) => doodleTick({ color: ctx.theme.palette.accent, ...o }),
    pencil: (o) => pencilLine({ color: d.graphite, ...o }),
    arrow: (o) => pencilArrow({ color: d.graphite, ...o }),
    petals: (o) => petals({ petal: d.petal, line: d.line, ...o }),
  };
};

// ---------------------------------------------------------------- plates

/** A scalloped badge that holds text: the badge is art in a data-plate box; text sits inside its ring. */
function badgePlate(ctx, html, { size, fill, seed, ribbons = false, cls = "", step = "" }) {
  const d = derive(ctx.theme);
  const b = badgeInner(size);
  const on = onFill(ctx.theme.palette, fill);
  const h = ribbons ? size * 1.4 : size;
  return `<div class="dc-badge ${cls}" data-plate style="width:${px(size)};height:${px(h)};--on:${on}"${step}>${badge({ size, color: fill, line: d.line, seed, ribbons, ribbonC: d.accent2 === fill ? ctx.theme.palette.accent : d.accent2, art: true, x: 0, y: 0, name: "badge" })}<div class="dc-bin" data-plate style="left:${px(b.x)};top:${px(b.y)};width:${px(b.w)};height:${px(b.h)}">${html}</div></div>`;
}
const numBadge = (ctx, text, { size, i = 0, seed }) => {
  const d = derive(ctx.theme);
  const t = String(text);
  return badgePlate(ctx, `<span class="dc-bnum" style="font-size:${px(Math.min(size * 0.36, (size * 0.52) / (t.length * (ctx.theme.fonts.display.brand ? faceEm(ctx.theme.fonts.display, { text: t }) : symbolWidth(t, { em: 0.6 }) / [...t].length))))}">${ctx.esc(t)}</span>`, { size, fill: d.fills[i % 3], seed });
};

const CARD_PAD = 44;
/** A paper card with a pen edge, a flat offset shadow and a clipping text area. */
function card(ctx, inner, { tone = 0, cls = "", step = "", style = "", tab = null } = {}) {
  const d = derive(ctx.theme);
  const t = tab ? `<div class="dc-tab" style="background:${tab}"></div>` : "";
  return `<div class="dc-card ${cls}" style="background-color:${d.stocks[tone % 4]};${style}"${step}>${t}<div class="dc-ct">${inner}</div></div>`;
}
function cardH(ctx, it, z, innerW, { badgeH = 0, tk = 1.3, pt = CARD_PAD, pb = CARD_PAD - 4, tab = 0 } = {}) {
  return pt + pb + 12 + tab + (badgeH ? badgeH + 18 : 0) + (it.title ? textH(ctx, it.title, z * tk, innerW, "display", 1.1) + 12 : 0) + textH(ctx, it.body, z, innerW, "body", 1.32);
}

// ---------------------------------------------------------------- title, closing

function cover(s, ctx) {
  const f = F(ctx);
  const side = 620, gap = 60, textW = W - side - gap;
  const H = room(s, ctx, { title: false, kick: true, band: true });
  const z = pick(LADDER(reading(ctx) ? 168 : 196, hfloor(ctx, 64)), (v) => {
    const n = lines(s.title, v, textW, emFor(ctx, "display"));
    const sub = s.subtitle ? 40 + textH(ctx, s.subtitle, Math.max(floor(ctx), Math.min(46, v * 0.3)), textW * 0.92, "body", 1.32) : 0;
    return n <= 3 && n * v * 1.04 + 70 + sub <= H - 10;
  });
  const sz = Math.max(floor(ctx), Math.min(46, Math.round(z * 0.3)));
  const sd = seedOf(ctx, "cover");
  const hero = `<h1 class="dc-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>`;
  const ul = f.pencil({ w: Math.min(textW * 0.6, 560), h: 44, seed: sd, width: 8, cls: "flow dc-ul" });
  const sub = s.subtitle ? `<p class="dc-lede" style="font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>` : "";
  const art = `<div class="dc-cluster" style="width:${side}px">
    ${f.lav({ w: 120, h: 470, seed: sd + 5, x: 486, y: 150, rot: 6 })}
    ${f.stem({ w: 320, h: 640, petals: 13, seed: sd + 1, x: 210, y: 60, rot: -4 })}
    ${f.daisy({ size: 250, petals: 14, seed: sd + 2, x: 0, y: 40, rot: -10 })}
    ${f.fmn({ w: 210, h: 260, seed: sd + 3, x: 40, y: 420 })}
    ${f.star({ size: 76, seed: sd + 4, x: 520, y: 40, rot: 12 })}
  </div>`;
  return frame(s, ctx, `<div class="dc-cover" style="grid-template-columns:minmax(0,1fr) ${side}px;gap:${gap}px"><div class="dc-cover-t">${kicker(s, ctx)}${hero}${ul}${sub}</div>${art}</div>`, { withBand: true });
}


/**
 * The closing contact, set through ctx.contact: it breaks at a space or after @ / , only (never at a hyphen
 * or a dot). The largest size from 36 px down to 24 px at which it takes at most 2 lines of 1500 px, and the
 * lines it takes there (a bold face: 10% over the style's average); none fits: a DeckError naming the slide.
 */
function contactFit(s, ctx) {
  const em = emFor(ctx, "body");
  const width = (z) => (t) => (em?.font ? advancesWidth(t, { font: em.font, size: z, weight: 600 }) : symbolWidth(t, { em: em * 1.1, weight: 600 }) * z);
  for (let z = 36; z >= 24; z -= 2) {
    const n = wrapContact(String(s.contact).trim(), { max: 1500 * 0.93, width: width(z) });
    if (n <= 2) return { z, n };
  }
  throw new DeckError(`slide ${ctx.index} (closing): the contact "${s.contact}" does not fit in 2 lines even at 24 px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
}

function closing(s, ctx) {
  const cf = s.contact ? contactFit(s, ctx) : null;
  const f = F(ctx);
  const sd = seedOf(ctx, "close");
  const H = room(s, ctx, { title: false, band: true }) - 250 - (cf ? Math.max(80, 30 + cf.n * cf.z * 1.3 + 12) : 0) - (s.subtitle ? 30 : 0);
  const subH = s.subtitle ? textH(ctx, s.subtitle, 40, 1300, "body", 1.3) : 0;
  const z = pick(LADDER(reading(ctx) ? 150 : 170, hfloor(ctx, 56)), (v) => lines(s.title, v, 1500, emFor(ctx, "display")) <= 3 && textH(ctx, s.title, v, 1500, "display", 1.04) + subH <= H);
  const row = `<div class="dc-close-row">
    ${f.fmn({ w: 150, h: 190, seed: sd + 1, cls: "flow" })}${f.daisy({ size: 150, petals: 12, seed: sd + 2, cls: "flow", rot: -8 })}${f.daisy({ size: 210, petals: 14, seed: sd + 3, cls: "flow" })}${f.daisy({ size: 130, petals: 9, seed: sd + 4, back: false, cls: "flow", rot: 12 })}${f.lav({ w: 80, h: 220, seed: sd + 5, cls: "flow" })}
  </div>`;
  const sub = s.subtitle ? `<p class="dc-close-sub">${ctx.inline(s.subtitle)}</p>` : "";
  const contact = s.contact ? `<p class="dc-contact" style="font-size:${px(cf.z)}">${ctx.contact(s.contact)}</p>` : "";
  return frame(s, ctx, `<div class="dc-close">${row}<h1 class="dc-hero dc-center" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${sub}${contact}</div>`, { withBand: true });
}

// ---------------------------------------------------------------- agenda, section, statement

function agenda(s, ctx) {
  const f = F(ctx);
  const leftW = 500, gap = 80, bs = 0;
  const H = room(s, ctx, { title: false });
  const n = s.items.length;
  const badge0 = (z) => Math.max(76, Math.min(118, z * 1.7));
  const textW = (z) => W - leftW - gap - badge0(z) - 36;
  const rowH = (t, z) => Math.max(textH(ctx, t, z, textW(z), "body", 1.22), badge0(z)) + 24;
  const fs = pick(LADDER(n <= 4 ? 64 : 56, floor(ctx)), (z) => s.items.reduce((a, t) => a + rowH(t, z), 0) <= H - 10);
  void bs;
  const size = badge0(fs);
  const sd = seedOf(ctx, "agenda");
  const rows = s.items.map((t, i) => `<li style="grid-template-columns:${px(size)} minmax(0,1fr)">${numBadge(ctx, i + 1, { size, i, seed: sd + i })}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const title = s.title ?? "Agenda";
  const tz = pick(LADDER(H2(ctx) * 1.25, 56), (v) => lines(title, v, leftW, emFor(ctx, "display")) <= 3);
  const left = `<div class="dc-agenda-l">${kicker(s, ctx)}<h2 class="dc-h2" style="font-size:${px(tz)}">${ctx.esc(title)}</h2>${f.pencil({ w: 320, h: 36, seed: sd, cls: "flow" })}<div class="dc-agenda-art">${f.stem({ w: 230, h: Math.max(240, Math.min(470, H - 3 * tz - 120)), seed: sd + 9, cls: "flow" })}${f.fmn({ w: 160, h: 200, seed: sd + 8, cls: "flow" })}</div></div>`;
  return frame(s, ctx, `<div class="dc-agenda" style="grid-template-columns:${leftW}px minmax(0,1fr);gap:${gap}px">${left}<ol class="dc-agenda-list dc-ruled">${rows}</ol></div>`);
}

function section(s, ctx) {
  const f = F(ctx), d = derive(ctx.theme);
  const artW = 560, gap = 80, textW = W - artW - gap;
  const H = room(s, ctx, { title: false, kick: true, band: true });
  const z = pick(LADDER(168, hfloor(ctx, 72)), (v) => lines(s.title, v, textW, emFor(ctx, "display")) <= 3 && lines(s.title, v, textW, emFor(ctx, "display")) * v * 1.04 <= H - 90);
  const sd = seedOf(ctx, "sec");
  const size = Math.min(500, H - 40);
  const left = s.number
    ? `<div class="dc-sec-art">${badgePlate(ctx, `<p class="dc-secnum" style="font-size:${px(Math.min(size * 0.4, (size * 0.52) / (String(s.number).length * (ctx.theme.fonts.display.brand ? faceEm(ctx.theme.fonts.display, { text: String(s.number) }) : symbolWidth(String(s.number), { em: 0.6 }) / [...String(s.number)].length))))}">${ctx.esc(s.number)}</p>`, { size, fill: ctx.theme.palette.accent, seed: sd })}</div>`
    : `<div class="dc-sec-art">${f.stem({ w: 300, h: Math.min(600, H), petals: 14, seed: sd, cls: "flow" })}${f.lav({ w: 100, h: Math.min(440, H * 0.8), seed: sd + 1, cls: "flow" })}</div>`;
  void d;
  const right = `<div class="dc-sec-t">${kicker(s, ctx)}<h1 class="dc-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${f.pencil({ w: 440, h: 44, seed: sd + 2, width: 8, cls: "flow dc-ul" })}</div>`;
  return frame(s, ctx, `<div class="dc-section" style="grid-template-columns:${artW}px minmax(0,1fr);gap:${gap}px">${left}${right}</div>`, { withBand: true });
}

function statement(s, ctx) {
  const f = F(ctx);
  const decoW = 300, textW = W - decoW - 60;
  const H = room(s, ctx, { title: false, kick: true }) - 80;
  const z = pick(LADDER(reading(ctx) ? 104 : 120, 44), (v) => textH(ctx, s.text, v, textW, "display", 1.12) <= H);
  const sd = seedOf(ctx, "st");
  const deco = `<div class="dc-st-deco">${f.daisy({ size: 200, petals: 13, seed: sd, cls: "flow", rot: -8 })}${f.fmn({ w: 170, h: 210, seed: sd + 1, cls: "flow" })}${f.star({ size: 72, seed: sd + 2, cls: "flow", rot: 10 })}</div>`;
  return frame(s, ctx, `<div class="dc-state" style="grid-template-columns:minmax(0,1fr) ${decoW}px"><div>${kicker(s, ctx)}<p class="dc-say" style="font-size:${px(z)}">${ctx.inline(s.text)}</p>${f.pencil({ w: 420, h: 44, seed: sd + 3, width: 8, cls: "flow dc-ul" })}</div>${deco}</div>`);
}

// ---------------------------------------------------------------- lists

const marker = (ctx, i, size) => F(ctx).daisy({ size, petals: [9, 11, 13, 10, 12, 8][i % 6], seed: seedOf(ctx, `m${i}`), back: false, cls: "flow dc-mark", name: "bullet daisy" });

function bullets(s, ctx) {
  const f = F(ctx);
  const decoW = 260, gap = 44;
  const H = room(s, ctx) - 24;
  const n = s.items.length;
  const innerW = (z) => W - decoW - gap - 2 * 56 - (z * 0.9 + 28);
  const pv = (z) => Math.round(Math.max(8, z * 0.3));
  const need = (z) => 2 * 40 + 24 + s.items.reduce((a, t) => a + textH(ctx, t, z, innerW(z), "body", 1.26) + 2 * pv(z) + 2, 0);
  const fs = pick(LADDER(n <= 4 ? 60 : 54, floor(ctx)), (z) => need(z) <= H);
  const mk = Math.round(fs * 0.9);
  const items = s.items.map((t, i) => `<li${ctx.step(i + 1)} style="grid-template-columns:${px(mk + 28)} minmax(0,1fr);padding:${pv(fs)}px 0">${marker(ctx, i, mk)}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const sheet = card(ctx, `<ul class="dc-list dc-ruled">${items}</ul>`, { cls: "dc-sheet" });
  const sd = seedOf(ctx, "bl");
  const deco = `<div class="dc-deco">${f.stem({ w: 240, h: Math.max(300, Math.min(560, H - 140)), petals: 12, seed: sd, cls: "flow" })}${f.star({ size: 80, seed: sd + 1, cls: "flow", rot: -8 })}</div>`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-split" style="grid-template-columns:minmax(0,1fr) ${decoW}px;gap:${gap}px">${sheet}${deco}</div>`);
}

function comparison(s, ctx) {
  const f = F(ctx);
  const mid = 120;
  const H = room(s, ctx) - 24;
  const cw = (W - mid) / 2;
  const innerW = (z) => cw - 2 * 48 - (z * 0.8 + 22);
  const need = (z) => Math.max(...["left", "right"].map((k) => 2 * CARD_PAD + textH(ctx, s[k].title, z * 1.3, cw - 96, "display", 1.08) + 24 + s[k].items.reduce((a, t) => a + textH(ctx, t, z, innerW(z), "body", 1.26) + 2 * pv(z) + 2, 0) + 24));
  const pv = (z) => Math.round(Math.max(6, z * 0.26));
  const fs = pick(LADDER(54, floor(ctx, "multi")), (z) => need(z) <= H);
  const mk = Math.round(fs * 0.8);
  const side = (k, i) => {
    const c = s[k];
    const items = c.items.map((t, j) => `<li style="grid-template-columns:${px(mk + 22)} minmax(0,1fr);padding:${pv(fs)}px 0">${marker(ctx, i * 3 + j, mk)}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
    return card(ctx, `<h3 style="font-size:${px(fs * 1.3)}">${ctx.inline(c.title)}</h3><ul class="dc-list dc-ruled">${items}</ul>`, { tone: i ? 1 : 0 });
  };
  const sd = seedOf(ctx, "vs");
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-vs" style="grid-template-columns:minmax(0,1fr) ${mid}px minmax(0,1fr)">${side("left", 0)}<div class="dc-vs-mid">${f.star({ size: 86, seed: sd, cls: "flow" })}${f.leaf({ w: 100, h: 50, seed: sd + 1, cls: "flow", rot: -20 })}</div>${side("right", 1)}</div>`);
}

// ---------------------------------------------------------------- rows of cards

// Card set-ups, roomiest first: with a number badge, without it, then with tighter padding. A layout
// takes the first set-up that fits at its floor, then the largest size that set-up allows.
const SETUPS = [{ badge: true, pad: CARD_PAD }, { badge: false, pad: CARD_PAD }, { badge: false, pad: 28 }];
function cardFit(ctx, items, { H, innerW, bs, lad, tk, tab = 0 }) {
  const fits = (z, o, wk = 1) => Math.max(...items.map((it) => cardH(ctx, it, z, innerW * wk, { badgeH: o.badge ? bs : 0, tk, tab, pt: o.pad, pb: o.pad - 4 }))) <= H;
  const min = lad[lad.length - 1];
  const o = SETUPS.find((x) => fits(min, x)) ?? SETUPS[SETUPS.length - 1];
  let fs = pick(lad, (z) => fits(z, o, 1.04));
  // the wrap estimate keeps 7% slack on each line; let the type take up to two more rungs when the card,
  // measured at its full width, still holds them (the clip and plate checks guard the real fit)
  for (let k = 0; k < 2; k++) {
    const up = lad[lad.indexOf(fs) - 1];
    if (up && fits(up, o, 1.08)) fs = up; else break;
  }
  return { fs, o };
}

function columns(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length, gap = n >= 4 ? 34 : 46;
  const cw = (W - gap * (n - 1)) / n, padX = n >= 4 ? 34 : 44, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 24;
  const bs = n >= 4 ? 82 : 96;
  const { fs, o } = cardFit(ctx, s.items, { H, innerW, bs, lad: LADDER(n <= 2 ? 64 : n === 3 ? 58 : 50, floor(ctx, "multi")), tk: 1.3, tab: 14 });
  const cards = s.items.map((it, i) => card(ctx,
    `${o.badge ? numBadge(ctx, String(i + 1), { size: bs, i, seed: seedOf(ctx, `c${i}`) }) : ""}<h3 style="font-size:${px(fs * 1.3)}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`,
    { tone: i % 2 ? 2 : 0, step: ctx.step(i + 1), style: `padding:${o.pad}px ${padX}px ${o.pad - 4}px`, tab: d.fills[i % 3] },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-row" style="gap:${gap}px">${cards}</div>`);
}

function process(s, ctx) {
  const f = F(ctx);
  const n = s.items.length, arrowW = 84;
  const cw = (W - arrowW * (n - 1)) / n, padX = 32, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 24;
  const bs = 84;
  const { fs, o } = cardFit(ctx, s.items, { H, innerW, bs, lad: LADDER(n <= 3 ? 58 : 52, floor(ctx, "multi")), tk: 1.26 });
  const parts = [];
  s.items.forEach((it, i) => {
    parts.push(card(ctx, `${o.badge ? numBadge(ctx, String(i + 1), { size: bs, i, seed: seedOf(ctx, `p${i}`) }) : ""}<h3 style="font-size:${px(fs * 1.26)}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`,
      { tone: i % 2 ? 1 : 0, step: ctx.step(i + 1), style: `padding:${o.pad}px ${padX}px ${o.pad - 4}px` }));
    if (i < n - 1) parts.push(`<div class="dc-gap">${f.arrow({ w: 74, h: 46, seed: seedOf(ctx, `a${i}`), width: 4.5, rot: i % 2 ? 5 : -5, cls: "flow" })}</div>`);
  });
  const cols = Array.from({ length: n }, () => "minmax(0, 1fr)").join(` ${arrowW}px `);
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-proc" style="grid-template-columns:${cols}">${parts.join("")}</div>`);
}

function stats(s, ctx) {
  const f = F(ctx), d = derive(ctx.theme);
  const n = s.items.length, gap = n >= 4 ? 34 : 50;
  const cw = (W - gap * (n - 1)) / n, pad = n >= 4 ? 32 : 44, innerW = cw - 2 * pad;
  const H = room(s, ctx) - 24;
  const longest = s.items.reduce((m, it) => Math.max(m, numLen(ctx, it.value, 0.6)), 1);
  const vz = Math.round(Math.max(56, Math.min(reading(ctx) ? 150 : 170, innerW / (longest * 0.6))));
  const flowerH = 120;
  const fs = pick(LADDER(52, floor(ctx)), (z) => 2 * CARD_PAD + flowerH + vz * 1.1 + 20 + Math.max(...s.items.map((it) => textH(ctx, it.label, z, innerW, "body", 1.28))) <= H);
  const cells = s.items.map((it, i) => card(ctx,
    `<div class="dc-stat-top">${i % 2 ? f.fmn({ w: 92, h: 116, seed: seedOf(ctx, `sf${i}`), cls: "flow" }) : f.daisy({ size: 104, petals: 11 + i, seed: seedOf(ctx, `sf${i}`), cls: "flow" })}</div><p class="dc-stat" style="font-size:${px(vz)};color:${liftTone(d.fills[i % 3] === d.accent2 ? ctx.theme.palette.accent : d.fills[i % 3], d.stocks[i % 2 ? 1 : 0], 3.2).hex}">${ctx.esc(it.value)}</p><p class="dc-statlab" style="font-size:${px(fs)}">${ctx.inline(it.label)}</p>`,
    { tone: i % 2 ? 1 : 0, step: ctx.step(i + 1), cls: "dc-statcard", style: `padding-left:${pad}px;padding-right:${pad}px` },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-row" style="gap:${gap}px">${cells}</div>`);
}

// ---------------------------------------------------------------- numbers and charts

function bignumber(s, ctx) {
  const f = F(ctx);
  const rightW = 460, gap = 60, lw = W - rightW - gap;
  const H = room(s, ctx, { title: false, kick: true });
  const chars = numLen(ctx, s.number, 0.58);
  const nz = Math.round(Math.min(380, lw / (chars * 0.58), H * 0.55));
  const lz = pick(LADDER(72, floor(ctx)), (z) => textH(ctx, s.label, z, lw, "display", 1.14) <= H - nz * 1.0 - 80);
  const sd = seedOf(ctx, "big");
  const left = `<div class="dc-big-l">${kicker(s, ctx)}<p class="dc-num" style="font-size:${px(nz)}">${ctx.esc(s.number)}</p>${f.pencil({ w: Math.min(lw * 0.8, nz * chars * 0.5), h: 46, seed: sd, width: 9, cls: "flow dc-num-ul" })}<p class="dc-biglab" style="font-size:${px(lz)}">${ctx.inline(s.label)}</p></div>`;
  const art = `<div class="dc-big-r">${f.stem({ w: 280, h: Math.min(620, H - 60), petals: 13, seed: sd + 1, cls: "flow" })}${f.fmn({ w: 160, h: 200, seed: sd + 2, cls: "flow" })}</div>`;
  return frame(s, ctx, `<div class="dc-big" style="grid-template-columns:minmax(0,1fr) ${rightW}px;gap:${gap}px">${left}${art}</div>`);
}

function chart(kind, s, ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const H = room(s, ctx) - 24;
  const tall = Math.max(300, Math.min(660, H - 2 * 40));
  // marks keep 3:1 on the chart's card (with headroom for its grain): the accent lifted to 3.2:1, and the
  // other bars lifted by the chart against the card's stock
  const bar = liftTone(p.accent, d.stocks[0], 3.2).hex;
  const colors = kind === "bars"
    ? { bar: mix(d.leaf, d.cardInk, 0.2), highlight: bar, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks[0] }
    : { line: bar, dot: d.cardInk, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks[0] };
  const svg = ctx.chart[kind](s.data, { width: 1560, height: tall, colors, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: 30, title: s.title, ...(kind === "bars" && s.data.some((x) => x && x.highlight) ? { highlight: s.data.findIndex((x) => x && x.highlight) } : {}), ...(kind === "line" ? { values: s.data.length > 6 ? "ends" : "all" } : {}) });
  return frame(s, ctx, `${h2(s, ctx)}${card(ctx, svg, { cls: "dc-chart" })}`);
}

// ---------------------------------------------------------------- timeline

function timeline(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length, gap = 30;
  const cw = (W - gap * (n - 1)) / n;
  const chainH = 130;
  const H = room(s, ctx) - chainH - 20;
  const whenZ = pick(LADDER(n <= 4 ? 88 : 72, floor(ctx)), (z) => s.items.every((it) => lines(it.when, z, cw, emFor(ctx, "display")) <= 2));
  const whenH = Math.max(...s.items.map((it) => textH(ctx, it.when, whenZ, cw, "display", 1.06)));
  const fs = pick(LADDER(60, floor(ctx, "multi")), (z) => whenH + Math.max(...s.items.map((it) => textH(ctx, it.what, z, cw - 8, "body", 1.3))) <= H);
  const spare = H - whenH - Math.max(...s.items.map((it) => textH(ctx, it.what, fs, cw - 8, "body", 1.3)));
  const m = Math.round(Math.max(8, Math.min(140, spare * 0.42)));
  const stops = s.items.map((_, i) => cw / 2 + i * (cw + gap));
  const chain = daisyChain({ w: W, h: chainH, stops, petal: d.petal, centre: d.centre, line: d.line, graphiteC: d.graphite, seed: seedOf(ctx, "tl"), size: Math.min(110, cw * 0.4), cls: "flow dc-chain" });
  const whens = s.items.map((it, i) => `<p class="dc-when" style="font-size:${px(whenZ)}"${ctx.step(i + 1)}>${ctx.esc(it.when)}</p>`).join("");
  const whats = s.items.map((it, i) => `<p class="dc-what" style="font-size:${px(fs)}"${ctx.step(i + 1)}>${ctx.inline(it.what)}</p>`).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-tl"><div class="dc-tl-row" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${whens}</div><div style="margin:${m}px 0 ${m}px">${chain}</div><div class="dc-tl-row dc-tl-what" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${whats}</div></div>`);
}

// ---------------------------------------------------------------- the signature: schedule

// Own limits: 3 to 6 slots (the engine caps the timeline fallback at 6), a short time, a short slot title
// and an optional note, each a line on the lesson plan.
export const SCHEDULE = { min: 3, max: 6, when: 12, what: [6, 9], note: [10, 16] };
function schedule(s, ctx) {
  const d = derive(ctx.theme), f = F(ctx);
  const at = `slide ${ctx.index}: schedule`;
  const rd = reading(ctx);
  const items = s.items;
  if (!Array.isArray(items) || items.length < SCHEDULE.min) throw new DeckError(`${at}: at least ${SCHEDULE.min} time slots, got ${Array.isArray(items) ? items.length : 0}`);
  if (items.length > SCHEDULE.max) throw new DeckError(`${at}: at most ${SCHEDULE.max} time slots, got ${items.length}`);
  const wMax = SCHEDULE.what[rd ? 1 : 0], nMax = SCHEDULE.note[rd ? 1 : 0];
  items.forEach((it, j) => {
    if (String(it.when).length > SCHEDULE.when) throw new DeckError(`${at}: slot ${j + 1}: the time is at most ${SCHEDULE.when} characters, got ${String(it.when).length}`);
    if (words(it.what) > wMax) throw new DeckError(`${at}: slot ${j + 1}: the slot title is at most ${wMax} words in ${rd ? "reading" : "speaker"} density, got ${words(it.what)}`);
    if (it.note !== undefined && (typeof it.note !== "string" || !it.note.trim())) throw new DeckError(`${at}: slot ${j + 1}: note must be a line of text`);
    if (words(it.note) > nMax) throw new DeckError(`${at}: slot ${j + 1}: the note is at most ${nMax} words in ${rd ? "reading" : "speaker"} density, got ${words(it.note)}`);
  });
  const n = items.length;
  const H = room(s, ctx) - 24;
  const padY = 16, padX = 48;
  const rowH = (H - 2 * padY) / n;
  const hasNotes = items.some((it) => it.note);
  const longest = items.reduce((m, it) => Math.max(m, String(it.when).length), 1);
  const dotW = 64;
  const geo = (tz, split = 0.44) => {
    const timeW = Math.max(150, Math.ceil(longest * emFor(ctx, "display") * tz * 1.04) + 28);
    const rest = W - 2 * padX - timeW - dotW;
    const whatW = hasNotes ? Math.round(rest * split) : rest;
    const noteW = hasNotes ? rest - whatW - 40 : 0;
    return { timeW, whatW, noteW, split };
  };
  const fits = (tz, nz, split) => {
    const g = geo(tz, split);
    return items.every((it) => {
      const th = textH(ctx, it.what, tz, g.whatW, "display", 1.1);
      const nh = it.note ? textH(ctx, it.note, nz, g.noteW, "body", 1.3) : 0;
      return Math.max(th, nh, tz * 1.1) + 14 <= rowH && lines(it.what, tz, g.whatW, emFor(ctx, "display")) <= 3;
    });
  };
  // the column split between slot titles and notes follows the content: the largest title size wins,
  // then the largest note size
  const SPLITS = [0.44, 0.5, 0.38, 0.56, 0.32, 0.62, 0.26];
  const top = Math.round((rd ? 0.86 : 1) * (n <= 3 ? 76 : n === 4 ? 68 : 60));
  // every title size, split and note size that fits; the best keeps both columns large (a note is never
  // set larger than its slot title)
  let tz = floor(ctx), nz = floor(ctx), split = 0.44, score = -1;
  for (const t of LADDER(top, floor(ctx))) {
    for (const sp of hasNotes ? SPLITS : [1]) {
      const nn = hasNotes ? LADDER(Math.min(44, t), floor(ctx)).find((v) => fits(t, v, sp)) : t;
      if (nn === undefined || !fits(t, nn, sp)) continue;
      // reward fewer wrapped notes, so short slot titles hand their spare width to the notes
      const g = geo(t, sp);
      const wraps = hasNotes ? items.reduce((a, it) => a + Math.max(0, lines(it.note, nn, g.noteW, emFor(ctx, "body")) - 1), 0) : 0;
      const sc = hasNotes ? t * 0.7 + nn - wraps * 1.5 : t;
      if (sc > score) { score = sc; tz = t; nz = nn; split = sp; }
    }
  }
  if (!fits(tz, nz, split)) throw new DeckError(`${at}: the slots do not fit on the plan at ${floor(ctx)} px; shorten the notes or use fewer slots`);
  const g = geo(tz, split);
  const cols = `${g.timeW}px ${dotW}px ${hasNotes ? `${g.whatW}px minmax(0,1fr)` : "minmax(0,1fr)"}`;
  const hiFill = d.accent2;
  const rows = items.map((it, i) => {
    const hi = !!it.highlight;
    const dot = `<div class="dc-sdot${hi ? " on" : ""}" style="border-color:${d.line};background:${hi ? hiFill : d.paper}"></div>`;
    return `<li class="dc-slot${hi ? " hi" : ""}"${ctx.step(i + 1)} style="grid-template-columns:${cols}"><p class="dc-time" style="font-size:${px(tz)}">${ctx.esc(it.when)}</p><div class="dc-sdotc">${dot}</div><p class="dc-what-t" style="font-size:${px(tz)}">${hi ? `<span class="dc-hl">${ctx.inline(it.what)}</span>` : ctx.inline(it.what)}</p>${hasNotes ? `<p class="dc-note" style="font-size:${px(nz)}">${it.note ? ctx.inline(it.note) : ""}</p>` : ""}</li>`;
  }).join("");
  const spine = `<div class="dc-spine" style="left:${px(padX + g.timeW + dotW / 2 - 1.5)};border-color:${mix(d.accent2, d.line, 0.1)}"></div>`;
  const sd = seedOf(ctx, "sched");
  const corner = f.daisy({ size: 120, petals: 13, seed: sd, x: W - 70, y: -96, rot: 14, name: "corner daisy" });
  const sheet = `<div class="dc-card dc-plan" style="background-color:${d.paper};padding:${padY}px ${padX}px">${spine}<ol class="dc-slots">${rows}</ol></div>`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-plan-wrap">${sheet}${corner}</div>`);
}

// ---------------------------------------------------------------- quote, image, team

// an open-quote mark drawn as two inked teardrops, an ornament in its own row above the quote
function quoteMark(ctx) {
  const d = derive(ctx.theme), c = d.cardAccent;
  const drop = (x) => `<path d="M${x + 22} 4C${x + 8} 10 ${x} 24 ${x} 40C${x} 52 ${x + 8} 60 ${x + 19} 60C${x + 30} 60 ${x + 37} 52 ${x + 37} 43C${x + 37} 33 ${x + 30} 27 ${x + 21} 27C${x + 19} 27 ${x + 17} 27 ${x + 15} 28C${x + 16} 20 ${x + 21} 13 ${x + 27} 9Z" fill="${c}"/>`;
  return `<svg class="dc-orn flow dc-qmark" data-ornament data-ornament-name="quote mark" aria-hidden="true" width="92" height="64" viewBox="0 0 92 64">${drop(2)}${drop(50)}</svg>`;
}

function quote(s, ctx) {
  const f = F(ctx);
  const cw = 1380, innerW = cw - 2 * 100;
  const H = room(s, ctx, { title: false }) - 2 * 56 - 110 - (s.who ? 76 : 0);
  const z = pick(LADDER(reading(ctx) ? 72 : 80, 32), (v) => textH(ctx, s.text, v, innerW, "display", 1.18) <= H);
  const who = s.who ? `<p class="dc-who">${ctx.esc(s.who)}</p>` : "";
  const sd = seedOf(ctx, "q");
  const inner = `${quoteMark(ctx)}<blockquote style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>${who}`;
  return frame(s, ctx, `<div class="dc-quote"><div class="dc-q-side">${f.stem({ w: 150, h: 420, petals: 11, seed: sd, cls: "flow" })}</div>${card(ctx, inner, { tone: 1, style: `width:${cw}px` })}<div class="dc-q-side">${f.lav({ w: 70, h: 300, seed: sd + 1, cls: "flow" })}${f.star({ size: 60, seed: sd + 2, cls: "flow" })}</div></div>`);
}

function image(s, ctx) {
  const f = F(ctx), d = derive(ctx.theme);
  const cap = !!s.caption;
  const sideW = cap ? 460 : 0, gap = cap ? 60 : 0;
  const H = room(s, ctx, { title: false });
  const iw = cap ? W - sideW - gap - 20 : Math.min(W - 60, 1480), ih = H - 30;
  const sd = seedOf(ctx, "img");
  const tape = gingham({ w: 220, h: 46, color: d.gingham.check, cloth: d.gingham.cloth, line: d.line, seed: sd, check: 14, x: 30, y: -22, rot: -6, name: "tape" });
  const fig = `<figure class="dc-photo" style="width:${iw}px;height:${ih}px;background:${d.paper}"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}" style="width:${iw - 36}px;height:${ih - 36}px">${tape}</figure>`;
  const capZ = cap ? pick(LADDER(44, floor(ctx)), (z) => textH(ctx, s.caption, z, sideW, "body", 1.32) <= H - 300) : 0;
  const side = cap ? `<div class="dc-img-side">${f.fmn({ w: 170, h: 210, seed: sd + 1, cls: "flow" })}${f.arrow({ w: 130, h: 70, seed: sd + 2, flip: true, rot: -10, cls: "flow" })}<p class="dc-caption" style="font-size:${px(capZ)}">${ctx.inline(s.caption)}</p></div>` : "";
  return frame(s, ctx, `<div class="dc-image" style="grid-template-columns:${iw}px ${cap ? `${sideW}px` : ""};gap:${gap}px">${fig}${side}</div>`);
}

function team(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length;
  const perRow = n <= 3 ? n : n === 4 ? 4 : 3, rows = Math.ceil(n / perRow);
  const gx = 48, gy = 40;
  const cw = (W - gx * (perRow - 1)) / perRow;
  const H = (room(s, ctx) - (rows - 1) * gy) / rows;
  const tall = rows === 1;
  const face = Math.round(tall ? Math.min(cw * 0.74, H - 220, 380) : Math.min(210, H - 10));
  const textW = tall ? cw - 20 : cw - face - 32;
  const fs = pick(LADDER(50, floor(ctx)), (z) => s.items.every((it) => (tall ? face + 26 : 0) + textH(ctx, it.name, z * 1.25, textW, "display", 1.1) + 8 + textH(ctx, it.role, z, textW, "body", 1.28) <= (tall ? H : Math.max(H, face))));
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const cells = s.items.map((it, i) => {
    const seed = seedOf(ctx, `f${i}`);
    const pic = it.photo
      ? `<div class="dc-face" style="width:${px(face)};height:${px(face)};border-color:${d.fills[i % 3]}"><img src="${ctx.img(it.photo)}" alt=""></div>`
      : badgePlate(ctx, `<span class="dc-initials" style="font-size:${px(face * 0.24)}">${ctx.esc(initials(it.name))}</span>`, { size: face, fill: d.fills[i % 3], seed, cls: "dc-facebadge" });
    return `<div class="dc-person ${tall ? "tall" : ""}">${pic}<div class="dc-person-t"><h3 style="font-size:${px(fs * 1.25)}">${ctx.esc(it.name)}</h3><p style="font-size:${px(fs)}">${ctx.esc(it.role)}</p></div></div>`;
  }).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="dc-team" style="grid-template-columns:repeat(${perRow},minmax(0,1fr));grid-template-rows:${tall ? "auto" : `repeat(${rows},minmax(0,1fr))`};gap:${gy}px ${gx}px">${cells}</div>`);
}

export const layouts = {
  title: cover,
  agenda, section, statement, bullets, columns, bignumber, stats,
  bars: (s, ctx) => chart("bars", s, ctx),
  line: (s, ctx) => chart("line", s, ctx),
  timeline, process, comparison, quote, image, team,
  closing,
  schedule,
};
// re-exported for tests
export { rng };
