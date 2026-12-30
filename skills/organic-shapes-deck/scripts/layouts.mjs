// The layouts of organic-shapes-deck: all 17 common layouts plus the signature blob-feature.
//
// Shapes are grained blobs, pebbles, sprouts and pen lines (ornaments.mjs). A blob that holds text is
// plain art (no data-ornament) inside a box marked data-plate, and its text sits in the largest
// rectangle that fits inside the blob and its offset outline (innerRect), so words never leave the shape.
// Ornaments (data-ornament) always sit in their own grid cell or row, never over a text box.
//
// Fill: each layout knows its geometry (1920 x 1080, the safe area, the footer), estimates how text wraps
// at a candidate size (greedy word wrap with per-face character widths) and takes the largest size from a
// ladder that fits. Short content is set large; the maximum content the schema allows still fits.
// Every choice of shape, colour and offset is seeded from the deck title and slide number.
import { DeckError } from "./deck/build.mjs";
import { advancesWidth, faceEm, symbolWidth, advancesFn, wrapContact, wrapLines } from "./deck/measure.mjs";
import { blob, blobArt, blobShape, innerRect, ring, squiggle, underline, spark, sprout, pebbles, dots, arrow, grain, brush, rng, hash, mix } from "./ornaments.mjs";
import { derive, onFill } from "./tones.mjs";
import { liftTone } from "./sketo-lint/color.mjs";

const R = (ctx, salt = 0) => rng(hash(`${ctx.deck.title}|${ctx.index}|${salt}`));
const px = (n) => `${Math.round(n)}px`;
const words = (t) => (String(t ?? "").trim() ? String(t).trim().split(/\s+/).length : 0);
const plain = (t) => String(t ?? "").replace(/\*\*?([^*]+)\*\*?/g, "$1");

// ---------------------------------------------------------------- measuring

// average advance per character (em) by face and pairing
const EM = {
  pebble: { display: 0.51, body: 0.49, caps: 0.74 },
  soft: { display: 0.52, body: 0.49, caps: 0.74 },
  bouncy: { display: 0.5, body: 0.49, caps: 0.74 },
};
// a brand face: the average the build measured in Chrome (deck/faces.mjs; a wide fallback without it)
const emFor = (ctx, face) => (ctx.theme.fonts[face]?.brand ? brandEm(ctx.theme.fonts[face], face === "caps") : (EM[ctx.theme.fonts.name] ?? EM.pebble)[face]);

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
const textH = (ctx, text, size, width, face = "body", lh = 1.28) => lines(text, size, width, emFor(ctx, face)) * size * lh;
const pick = (ladder, ok) => ladder.find(ok) ?? ladder[ladder.length - 1];
const LADDER = (max, min = 24) => { const out = []; for (let v = max; v >= min; v -= v > 80 ? 6 : v > 40 ? 3 : 2) out.push(v); if (out[out.length - 1] !== min) out.push(min); return out; };

const W = 1696;                 // frame width (1920 less the safe area)
const reading = (ctx) => ctx.theme.density === "reading";
// The family's speaker floors at the schema maxima: single-column bodies and labels 32 px, bodies of
// multi-item layouts (columns, process, comparison, timeline) 26 px. Reading density goes down to 24.
export const FLOORS = { single: 32, multi: 26 };
const floor = (ctx, kind = "single") => (reading(ctx) ? 24 : FLOORS[kind]);
const H2 = (ctx) => (reading(ctx) ? 66 : 84);
const h2Size = (s, ctx) => (String(s.title ?? "").length > 40 ? Math.round(H2(ctx) * 0.84) : H2(ctx));

function footH(s, ctx) {
  const fn = s.footnote ? textH(ctx, s.footnote, 20, 1100, "body", 1.3) : 26;
  return Math.max(26, fn) + 24;
}
/** The room left in the main area of a slide, after the footer, body, kicker and headline. */
function room(s, ctx, { title = true, kick = false } = {}) {
  let h = 1080 - 2 * 72 - footH(s, ctx);
  if (s.body && reading(ctx)) h -= 26 + textH(ctx, s.body, 26, 1500, "body", 1.36);
  if (kick && s.kicker) h -= 30 + 24;
  if (title && s.title) h -= h2Size(s, ctx) * 1.06 * lines(s.title, h2Size(s, ctx), 1560, emFor(ctx, "display")) + 40;
  return h * 0.97;
}

// ---------------------------------------------------------------- frame and texture

const paperCache = new Map();
function paperTex(ctx) {
  const p = ctx.theme.palette;
  const k = `${p.ground}|${p.ink}`;
  if (!paperCache.has(k)) paperCache.set(k, grain([[0, 0], [1920, 0], [1920, 1080], [0, 1080]], p.ground, { seed: 7, density: 0.7, ink: p.ink, shade: 0.15, margin: 0, fibres: 70000 }));
  return `<svg class="os-tex" aria-hidden="true" width="1920" height="1080" viewBox="0 0 1920 1080">${paperCache.get(k)}</svg>`;
}
const cardTexCache = new Map();
function cardTex(ctx) {
  const k = ctx.theme.palette.ink;
  if (!cardTexCache.has(k)) cardTexCache.set(k, grain([[0, 0], [900, 0], [900, 600], [0, 600]], "#C8B8A0", { seed: 3, density: 1.4, ink: ctx.theme.palette.ink, shade: 0.4, margin: 0, fibres: 60000 }));
  return `<svg class="os-ctex" aria-hidden="true" viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice">${cardTexCache.get(k)}</svg>`;
}

// the quiet blob in a corner, half off the slide (art, not an ornament: text may pass over it)
const CORNERS = [{ left: 1380, top: -220 }, { left: 1440, top: 640 }, { left: -260, top: 700 }, { left: -240, top: -260 }];
function ghost(ctx, at) {
  const d = derive(ctx.theme), r = R(ctx, 3);
  const c = CORNERS[at ?? Math.floor(r() * 2)];
  return `<div class="os-ghost" style="left:${c.left}px;top:${c.top}px">${blobArt({ w: 720, h: 620, profile: ["cloud", "potato", "bean"][Math.floor(r() * 3)], fill: d.ghost, ink: ctx.theme.palette.ink, seed: hash(`${ctx.index}g`), grainDensity: 2.5, shade: 0.3, name: "ghost" })}</div>`;
}

function frame(s, ctx, inner, { cls = "", ghostAt = null } = {}) {
  const body = s.body && reading(ctx) ? `<p class="os-body">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="os-fn">${ctx.esc(s.footnote)}</p>` : `<p class="os-fn os-deckname">${ctx.esc(ctx.deck.title)}</p>`;
  const ft = ctx.deck.footer ? `<span class="os-footer">${ctx.esc(ctx.deck.footer)}</span>` : "";
  const foot = `<footer class="os-foot" data-role="footnote">${fn}${ft}<span class="os-page">${String(ctx.index).padStart(2, "0")} / ${String(ctx.total).padStart(2, "0")}</span></footer>`;
  return `${paperTex(ctx)}${ghostAt === false ? "" : ghostAt !== null ? ghost(ctx, ghostAt) : ""}<div class="os ${cls}"><div class="os-main">${inner}</div>${body}${foot}</div>`;
}

const kicker = (s, ctx) => (s.kicker ? `<p class="os-kicker">${ctx.esc(s.kicker)}</p>` : "");
const h2 = (s, ctx) => (s.title ? `<h2 class="os-h2" style="font-size:${px(h2Size(s, ctx))}">${ctx.inline(s.title)}</h2>` : "");

// ---------------------------------------------------------------- shapes that hold text

/**
 * A grained blob that holds text: a box marked data-plate with the blob drawn in it and the text in the
 * largest rectangle inside the shape (also a plate, and clipping, so a spill fails the checks).
 * fit(rect) returns the inner HTML for a rectangle { w, h }.
 */
function blobPlate(ctx, { w, h, profile = "potato", fill, seed, outline = false, aspect, pad = 14, cls = "", fit, style = "" }) {
  const d = derive(ctx.theme);
  let shape;
  const art = blobArt({ w, h, profile, fill, ink: d.line, seed, outline, shapeOut: (sh) => (shape = sh), name: "plate" });
  const r = innerRect(shape.poly, aspect ?? (w / h) * 1.05, pad, shape.outlinePoly);
  const ink = onFill(ctx.theme.palette, fill);
  return `<div class="os-plate ${cls}" data-plate style="width:${px(w)};height:${px(h)};--on:${ink};${style}">${art}<div class="os-in" data-plate style="left:${px(r.x)};top:${px(r.y)};width:${px(r.w)};height:${px(r.h)}">${fit(r, ink)}</div></div>`;
}

// a small pebble badge holding a number
function badge(ctx, text, { size = 92, fill, seed, cls = "" }) {
  return blobPlate(ctx, { w: size * 1.18, h: size, profile: "pebble", fill, seed, pad: 2, aspect: 1.3, cls: `os-badge ${cls}`, fit: () => `<span style="font-size:${px(size * 0.42)}">${ctx.esc(text)}</span>` });
}

// ---------------------------------------------------------------- cards

const RADII = ["58px 72px 50px 80px / 66px 52px 76px 56px", "76px 54px 70px 48px / 52px 70px 50px 74px", "50px 80px 60px 64px / 72px 56px 64px 52px", "68px 60px 82px 54px / 58px 76px 54px 70px"];
/** A paper card with an organic radius, grain, an optional offset outline, and a clipping text area. */
function card(ctx, inner, { i = 0, tone = 0, outline = false, cls = "", step = "", style = "" } = {}) {
  const d = derive(ctx.theme);
  return `<div class="os-card ${outline ? "os-out" : ""} ${cls}" style="background-color:${d.stocks[tone % 4]};border-radius:${RADII[i % 4]};${style}"${step}>${cardTex(ctx)}<div class="os-ct">${inner}</div></div>`;
}
// card body height: badge, title, body
function cardH(ctx, it, z, innerW, { badgeH = 0, tk = 1.36, pt = 44, pb = 40 } = {}) {
  return pt + pb + 10 + (badgeH ? badgeH + 18 : 0) + (it.title ? textH(ctx, it.title, z * tk, innerW, "display", 1.08) + 12 : 0) + textH(ctx, it.body, z, innerW, "body", 1.3);
}

// ---------------------------------------------------------------- title, closing

function cover(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx), p = ctx.theme.palette;
  const side = 640, gap = 56, textW = W - side - gap;
  const H = room(s, ctx, { title: false, kick: true });
  const z = pick(LADDER(reading(ctx) ? 190 : 236, hfloor(ctx, 64)), (v) => {
    const n = lines(s.title, v, textW, emFor(ctx, "display"));
    const sub = s.subtitle ? 44 + textH(ctx, s.subtitle, Math.max(floor(ctx), Math.min(48, v * 0.3)), textW * 0.9, "body", 1.3) : 0;
    return n <= 3 && n * v * 1.0 + sub <= H - 10;
  });
  const sz = Math.max(floor(ctx), Math.min(48, z * 0.3));
  const hero = `<h1 class="os-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>`;
  const sub = s.subtitle ? `<p class="os-lede" style="font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>` : "";
  const seed = hash(`${ctx.deck.title}|cover`);
  const cluster = `<div class="os-cluster">
    ${dots({ w: 240, h: 90, colors: d.shapes, ink: d.line, seed: seed + 1, x: 330, y: 10 })}
    ${blob({ w: 470, h: 400, profile: "bean", fill: p.accent, ink: d.line, seed, outline: true, x: 110, y: 120, name: "cover blob" })}
    ${blob({ w: 260, h: 230, profile: "potato", fill: d.tint, ink: d.line, seed: seed + 2, x: 20, y: 440, rot: -6, name: "cover pebble" })}
    ${sprout({ w: 190, h: 250, leaf: d.accent2, soil: d.tint, ink: d.line, seed: seed + 3, x: 380, y: 450 })}
    ${squiggle({ w: 170, h: 46, color: d.line, seed: seed + 4, x: 40, y: 50, rot: -8 })}
  </div>`;
  return frame(s, ctx, `<div class="os-cover" style="grid-template-columns:minmax(0,1fr) ${side}px;gap:${gap}px"><div class="os-cover-t">${kicker(s, ctx)}${hero}${sub}</div>${cluster}</div>`, { ghostAt: false });
}


/**
 * The closing contact, set through ctx.contact: it breaks at a space or after @ / , only (never at a hyphen
 * or a dot). The largest size from 36 px down to 24 px at which it takes at most 2 lines of 1500 px, and the
 * lines it takes there (a bold face: 10% over the style's average); none fits: a DeckError naming the slide.
 */
function contactFit(s, ctx) {
  const em = emFor(ctx, "body");
  const width = (z) => (t) => (em?.font ? advancesWidth(t, { font: em.font, size: z, weight: 800, tracking: 0.02 }) : symbolWidth(t, { em: em * 1.1 + 0.02, weight: 800 }) * z);
  for (let z = 36; z >= 24; z -= 2) {
    const n = wrapContact(String(s.contact).trim(), { max: 1500 * 0.93, width: width(z) });
    if (n <= 2) return { z, n };
  }
  throw new DeckError(`slide ${ctx.index} (closing): the contact "${s.contact}" does not fit in 2 lines even at 24 px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
}

function closing(s, ctx) {
  const cf = s.contact ? contactFit(s, ctx) : null;
  const d = derive(ctx.theme), r = R(ctx);
  const H = room(s, ctx, { title: false }) - (cf ? Math.max(90, 30 + cf.n * cf.z * 1.3 + 12) : 0) - (s.subtitle ? 80 : 0);
  const bw = 1180, bh = Math.min(620, H);
  const plate = blobPlate(ctx, {
    w: bw, h: bh, profile: "cloud", fill: d.tint, seed: hash(`${ctx.deck.title}|close`), outline: true, pad: 16,
    fit: (rc) => {
      const z = pick(LADDER(170, 48), (v) => textH(ctx, s.title, v, rc.w, "display", 1.02) <= rc.h * 0.96 && lines(s.title, v, rc.w, emFor(ctx, "display")) <= 3);
      return `<h1 class="os-hero" style="font-size:${px(z)};color:var(--on)">${ctx.inline(s.title)}</h1>`;
    },
  });
  const sub = s.subtitle ? `<p class="os-close-sub">${ctx.inline(s.subtitle)}</p>` : "";
  const contact = s.contact ? `<p class="os-contact" style="font-size:${px(cf.z)}">${ctx.contact(s.contact)}</p>` : "";
  const seed = hash(`${ctx.deck.title}|close-o`);
  return frame(s, ctx, `<div class="os-close"><div class="os-close-row">${sprout({ w: 180, h: 240, leaf: d.accent2, soil: ctx.theme.palette.accent, ink: d.line, seed, cls: "flow" })}${plate}${pebbles({ w: 180, h: 160, colors: d.shapes, ink: d.line, seed: seed + 1, cls: "flow" })}</div>${sub}${contact}</div>`, { ghostAt: false });
}

// ---------------------------------------------------------------- agenda, section, statement

function agenda(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const leftW = 520, gap = 72, textW = W - leftW - gap - 120;
  const H = room(s, ctx, { title: false });
  const n = s.items.length;
  const fs = pick(LADDER(n <= 5 ? 72 : 60, floor(ctx)), (z) => s.items.reduce((a, t) => a + Math.max(textH(ctx, t, z, textW, "body", 1.2), z * 1.9), 0) + (n - 1) * Math.max(16, z * 0.42) <= H - 20);
  // spread the height left over into the gaps between rows
  const used = s.items.reduce((a, t) => a + Math.max(textH(ctx, t, fs, textW, "body", 1.2), fs * 1.9), 0);
  const agap = Math.max(Math.max(16, fs * 0.42), Math.min(fs * 1.1, (H - 40 - used) / Math.max(1, n - 1)));
  const bs = Math.max(64, Math.min(104, fs * 1.8));
  const rows = s.items.map((t, i) => `<li style="grid-template-columns:${px(bs * 1.18)} minmax(0,1fr)">${badge(ctx, String(i + 1), { size: bs, fill: d.shapes[i % 3], seed: hash(`${ctx.index}b${i}`) })}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const title = s.title ?? "Agenda";
  const left = `<div class="os-agenda-l">${kicker(s, ctx)}<h2 class="os-h2" style="font-size:${px(H2(ctx) * 1.28)}">${ctx.esc(title)}</h2>${underline({ w: 300, h: 34, color: ctx.theme.palette.accent, seed: hash(`${ctx.index}u`), cls: "flow" })}${sprout({ w: 200, h: 270, leaf: d.accent2, soil: d.tint, ink: d.line, seed: hash(`${ctx.index}s`), cls: "flow os-agenda-sprout" })}</div>`;
  return frame(s, ctx, `<div class="os-agenda" style="grid-template-columns:${leftW}px minmax(0,1fr);gap:${gap}px">${left}<ol class="os-agenda-list" style="gap:${px(agap)}">${rows}</ol></div>`);
}

function section(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const numW = 560, gap = 72, textW = W - numW - gap;
  const H = room(s, ctx, { title: false, kick: true });
  const z = pick(LADDER(176, hfloor(ctx, 72)), (v) => lines(s.title, v, textW, emFor(ctx, "display")) <= 3 && lines(s.title, v, textW, emFor(ctx, "display")) * v * 1.02 <= H - 80);
  const seed = hash(`${ctx.deck.title}|${ctx.index}|sec`);
  const left = s.number
    ? blobPlate(ctx, {
      w: numW, h: Math.min(520, H), profile: ["potato", "bean", "kidney"][ctx.index % 3], fill: ctx.theme.palette.accent, seed, outline: true, pad: 10,
      fit: (rc) => `<p class="os-secnum" style="font-size:${px(Math.min(rc.h * 0.92, rc.w / (String(s.number).length * (ctx.theme.fonts.display.brand ? faceEm(ctx.theme.fonts.display, { text: String(s.number) }) : symbolWidth(String(s.number), { em: 0.62 }) / [...String(s.number)].length))))}">${ctx.esc(s.number)}</p>`,
    })
    : `<div class="os-sec-art">${sprout({ w: 330, h: 440, leaf: d.accent2, soil: ctx.theme.palette.accent, ink: d.line, seed, cls: "flow" })}</div>`;
  const right = `<div>${kicker(s, ctx)}<h1 class="os-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${underline({ w: 420, h: 38, color: ctx.theme.palette.accent, seed: seed + 1, stroke: 10, cls: "flow os-sec-ul" })}</div>`;
  return frame(s, ctx, `<div class="os-section" style="grid-template-columns:${numW}px minmax(0,1fr);gap:${gap}px">${left}${right}</div>`, { ghostAt: 1 });
}

function statement(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const textW = W - 300;
  const H = room(s, ctx, { title: false, kick: true }) - 90;
  const z = pick(LADDER(124, 44), (v) => textH(ctx, s.text, v, textW, "display", 1.1) <= H);
  const seed = hash(`${ctx.index}|st`);
  const decor = `<div class="os-st-decor">${spark({ size: 96, color: ctx.theme.palette.accent, seed, cls: "flow" })}${dots({ w: 200, h: 90, colors: d.shapes, ink: d.line, seed: seed + 1, cls: "flow" })}${pebbles({ w: 190, h: 170, colors: d.shapes, ink: d.line, seed: seed + 2, cls: "flow" })}</div>`;
  return frame(s, ctx, `<div class="os-state"><div class="os-state-t">${kicker(s, ctx)}<p class="os-say" style="font-size:${px(z)}">${ctx.inline(s.text)}</p>${squiggle({ w: 300, h: 56, color: ctx.theme.palette.accent, seed: seed + 3, stroke: 8, cls: "flow os-say-ul" })}</div>${decor}</div>`, { ghostAt: 0 });
}

// ---------------------------------------------------------------- the signature: blob-feature

export const BLOB_FEATURE = { text: [16, 22], support: [24, 32] };
function blobFeature(s, ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const at = `slide ${ctx.index}: blob-feature`;
  const rd = reading(ctx);
  const tMax = BLOB_FEATURE.text[rd ? 1 : 0], sMax = BLOB_FEATURE.support[rd ? 1 : 0];
  if (typeof s.text !== "string" || !s.text.trim()) throw new DeckError(`${at}: text (the key message) is required`);
  if (words(s.text) > tMax) throw new DeckError(`${at}: the key message is at most ${tMax} words in ${rd ? "reading" : "speaker"} density, got ${words(s.text)}`);
  if (s.support !== undefined && (typeof s.support !== "string" || !s.support.trim())) throw new DeckError(`${at}: support must be a line of text`);
  if (words(s.support) > sMax) throw new DeckError(`${at}: the supporting line is at most ${sMax} words, got ${words(s.support)}`);
  const sideW = s.support ? 470 : 300, gap = 40;
  const bw = W - sideW - gap;
  const H = room(s, ctx, { title: false, kick: true });
  const bh = Math.min(820, H);
  const seed = hash(`${ctx.deck.title}|${ctx.index}|feature`);
  const fill = d.tint;
  const plate = blobPlate(ctx, {
    w: bw, h: bh, profile: ["kidney", "potato", "pebble"][ctx.index % 3], fill, seed, outline: true, pad: 20, aspect: (bw / bh) * 1.12,
    fit: (rc, ink) => {
      const z = pick(LADDER(rd ? 104 : 120, 40), (v) => textH(ctx, s.text, v, rc.w, "display", 1.04) <= rc.h * 0.96);
      return `<p class="os-feature" style="font-size:${px(z)};--em:${liftEm(ctx, fill)}">${ctx.inline(s.text)}</p>`;
    },
  });
  const sz = s.support ? pick(LADDER(rd ? 36 : 44, floor(ctx)), (v) => textH(ctx, s.support, v, sideW, "body", 1.3) <= H - 330) : 0;
  const side = s.support
    ? `<div class="os-feature-side">${pebbles({ w: 170, h: 150, colors: d.shapes, ink: d.line, seed: seed + 1, cls: "flow" })}${arrow({ w: 170, h: 96, color: d.line, seed: seed + 2, flip: true, rot: 8, cls: "flow" })}<p class="os-support" style="font-size:${px(sz)}">${ctx.inline(s.support)}</p></div>`
    : `<div class="os-feature-side">${sprout({ w: 220, h: 290, leaf: d.accent2, soil: p.accent, ink: d.line, seed: seed + 3, cls: "flow" })}${pebbles({ w: 170, h: 150, colors: d.shapes, ink: d.line, seed: seed + 1, cls: "flow" })}</div>`;
  return frame(s, ctx, `${kicker(s, ctx)}<div class="os-featurebox" style="grid-template-columns:${bw}px ${sideW}px;gap:${gap}px">${plate}${side}</div>`, { ghostAt: false });
}
// the colour of **bold** words inside a blob: the accent itself, moved along its own hue (darker on a
// light blob, lighter on a dark one) until it reads at 4.6:1 on the blob's fill
function liftEm(ctx, fill) {
  return liftTone(ctx.theme.palette.accent, fill, 4.6).hex;
}

// ---------------------------------------------------------------- lists

const dotMark = (ctx, i, size) => {
  const d = derive(ctx.theme);
  return blob({ w: size, h: size * 0.86, profile: "pebble", fill: d.shapes[i % 3], ink: d.line, seed: hash(`${ctx.index}m${i}`), grainDensity: 24, cls: "flow os-mark", name: "bullet pebble" });
};

function bullets(s, ctx) {
  const d = derive(ctx.theme);
  const decoW = 250, gap = 40;
  const H = room(s, ctx) - 30;
  const innerW = W - decoW - gap - 2 * 64 - 70;
  const n = s.items.length;
  const fs = pick(LADDER(n <= 4 ? 64 : 56, floor(ctx)), (z) => 60 + 56 + s.items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.24), 0) + (n - 1) * Math.max(14, z * 0.55) <= H);
  const mk = Math.max(26, fs * 0.72);
  const items = s.items.map((t, i) => `<li${ctx.step(i + 1)} style="grid-template-columns:${px(mk + 26)} minmax(0,1fr)">${dotMark(ctx, i, mk)}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const sheet = card(ctx, `<ul class="os-list" style="gap:${px(Math.max(14, fs * 0.55))}">${items}</ul>`, { i: ctx.index, tone: 0, outline: true, cls: "os-sheet" });
  const seed = hash(`${ctx.index}|bl`);
  const deco = `<div class="os-deco">${ring({ w: 150, h: 130, color: d.line, seed, cls: "flow" })}${sprout({ w: 200, h: 270, leaf: d.accent2, soil: ctx.theme.palette.accent, ink: d.line, seed: seed + 1, cls: "flow" })}</div>`;
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-split" style="grid-template-columns:minmax(0,1fr) ${decoW}px;gap:${gap}px">${sheet}${deco}</div>`);
}

function comparison(s, ctx) {
  const d = derive(ctx.theme);
  const mid = 120;
  const H = room(s, ctx) - 30;
  const cw = (W - mid) / 2, innerW = cw - 2 * 56 - 56;
  const need = (z) => Math.max(...["left", "right"].map((k) => 56 + 50 + textH(ctx, s[k].title, z * 1.36, innerW + 56, "display", 1.06) + 26 + s[k].items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.24), 0) + (s[k].items.length - 1) * Math.max(12, z * 0.5)));
  const fs = pick(LADDER(54, floor(ctx, "multi")), (z) => need(z) <= H);
  const mk = Math.max(24, fs * 0.66);
  const side = (k, i) => {
    const c = s[k];
    const items = c.items.map((t, j) => `<li style="grid-template-columns:${px(mk + 22)} minmax(0,1fr)">${dotMark(ctx, i * 2 + 1 + j * 0, mk)}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
    return card(ctx, `<h3 style="font-size:${px(fs * 1.36)}">${ctx.inline(c.title)}</h3><ul class="os-list" style="gap:${px(Math.max(12, fs * 0.5))}">${items}</ul>`, { i: ctx.index + i, tone: i ? 3 : 0, outline: i === 1 });
  };
  const seed = hash(`${ctx.index}|vs`);
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-vs" style="grid-template-columns:minmax(0,1fr) ${mid}px minmax(0,1fr)">${side("left", 0)}<div class="os-vs-mid">${spark({ size: 88, color: ctx.theme.palette.accent, seed, cls: "flow" })}</div>${side("right", 1)}</div>`);
}

// ---------------------------------------------------------------- rows of cards

function columns(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length, gap = n >= 4 ? 36 : 48;
  const cw = (W - gap * (n - 1)) / n, padX = n >= 4 ? 36 : 48, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 24;
  const bs = n >= 4 ? 76 : 88;
  const fits = (z, b) => Math.max(...s.items.map((it) => cardH(ctx, it, z, innerW, { badgeH: b ? bs : 0 }))) <= H;
  const lad = LADDER(n <= 2 ? 64 : n === 3 ? 58 : 48, floor(ctx, "multi"));
  let fs = pick(lad, (z) => fits(z, true));
  const withBadge = fits(fs, true);
  // one more measured rung: the wrap estimate is cautious, so try the next size up with the card's full width
  const up = lad[lad.indexOf(fs) - 1];
  if (up && Math.max(...s.items.map((it) => cardH(ctx, it, up, innerW * 1.07, { badgeH: withBadge ? bs : 0 }))) <= H) fs = up;
  const cards = s.items.map((it, i) => card(ctx,
    `${withBadge ? badge(ctx, String(i + 1).padStart(2, "0"), { size: bs, fill: d.shapes[i % 3], seed: hash(`${ctx.index}c${i}`) }) : ""}<h3 style="font-size:${px(fs * 1.36)}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`,
    { i: i + ctx.index, tone: i % 4, outline: i % 2 === 1, step: ctx.step(i + 1), style: `padding-left:${padX}px;padding-right:${padX}px` },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-row" style="gap:${gap}px">${cards}</div>`);
}

function process(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length, arrowW = 90;
  const cw = (W - arrowW * (n - 1)) / n, padX = 34, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 24;
  const bs = 80;
  // a brand display face is measured with no slack: its cards keep a line of room
  const slack = ctx.theme.fonts.display.brand ? 1.06 : 1;
  const fitsK = (z, k) => Math.max(...s.items.map((it) => cardH(ctx, it, z, innerW, { badgeH: bs, tk: k }) * slack)) <= H && s.items.every((it) => lines(it.title, z * k, innerW, emFor(ctx, "display")) <= 3);
  const fits = (z) => fitsK(z, 1.3);
  const lad = LADDER(n <= 3 ? 56 : 50, floor(ctx, "multi"));
  let fs = pick(lad, fits);
  // at the floor, smaller step titles leave the bodies their room
  const tk = fits(fs) ? 1.3 : [1.2, 1.1].find((k) => fitsK(fs, k)) ?? 1.1;
  const up = lad[lad.indexOf(fs) - 1]; // one more measured rung, as in columns (not for a brand face, measured with no slack)
  if (up && !ctx.theme.fonts.display.brand && s.items.every((it) => lines(it.title, up * 1.3, innerW, emFor(ctx, "display")) <= 3) && Math.max(...s.items.map((it) => cardH(ctx, it, up, innerW * 1.07, { badgeH: bs, tk: 1.3 }))) <= H) fs = up;
  const parts = [];
  s.items.forEach((it, i) => {
    parts.push(card(ctx, `${badge(ctx, String(i + 1), { size: bs, fill: d.shapes[i % 3], seed: hash(`${ctx.index}p${i}`) })}<h3 style="font-size:${px(fs * tk)}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`,
      { i: i + ctx.index, tone: (i + 1) % 4, step: ctx.step(i + 1), style: `padding-left:${padX}px;padding-right:${padX}px` }));
    if (i < n - 1) parts.push(`<div class="os-gap">${arrow({ w: 80, h: 56, color: d.line, seed: hash(`${ctx.index}a${i}`), stroke: 4.5, rot: i % 2 ? 6 : -6, cls: "flow" })}</div>`);
  });
  const cols = Array.from({ length: n }, () => "minmax(0, 1fr)").join(` ${arrowW}px `);
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-proc" style="grid-template-columns:${cols}">${parts.join("")}</div>`);
}

function stats(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length, gap = n >= 4 ? 36 : 56;
  const cw = (W - gap * (n - 1)) / n;
  const H = room(s, ctx) - 10;
  const fs = pick(LADDER(48, floor(ctx)), (z) => Math.max(...s.items.map((it) => textH(ctx, it.label, z, cw - 20, "body", 1.26))) <= H * 0.34);
  const labH = Math.max(...s.items.map((it) => textH(ctx, it.label, fs, cw - 20, "body", 1.26)));
  const bh = Math.min(cw * (n <= 2 ? 0.8 : 1.02), H - labH - 34, 600);
  const longest = s.items.reduce((m, it) => Math.max(m, numLen(ctx, it.value, 0.56)), 1);
  const cells = s.items.map((it, i) => {
    const plate = blobPlate(ctx, {
      w: cw, h: bh, profile: ["potato", "pebble", "bean", "cloud"][i % 4], fill: d.shapes[i % 3], seed: hash(`${ctx.deck.title}|${ctx.index}|st${i}`), outline: i % 2 === 0, pad: 6, aspect: Math.max(1.3, longest * 0.5),
      fit: (rc) => `<p class="os-stat" style="font-size:${px(Math.max(48, Math.min(rc.h * 0.92, rc.w / (longest * 0.56))))}">${ctx.esc(it.value)}</p>`,
    });
    return `<div class="os-statcell"${ctx.step(i + 1)}>${plate}<p class="os-statlab" style="font-size:${px(fs)}">${ctx.inline(it.label)}</p></div>`;
  }).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-stats" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${cells}</div>`);
}

// ---------------------------------------------------------------- numbers and charts

function bignumber(s, ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const rightW = 640, gap = 64, bw = W - rightW - gap;
  const H = room(s, ctx, { title: false });
  const chars = String(s.number).length;
  const seed = hash(`${ctx.deck.title}|${ctx.index}|big`);
  const plate = blobPlate(ctx, {
    w: bw, h: Math.min(H, 780), profile: "potato", fill: p.accent, seed, outline: true, pad: 10, aspect: Math.max(1.4, chars * 0.55),
    fit: (rc) => `<p class="os-num" style="font-size:${px(Math.min(rc.h * 0.95, rc.w / (numLen(ctx, s.number, 0.6) * 0.6)))}">${ctx.esc(s.number)}</p>`,
  });
  const lz = pick(LADDER(72, 32), (z) => textH(ctx, s.label, z, rightW, "display", 1.12) <= H - 300 - (s.kicker ? 60 : 0));
  const right = `<div class="os-big-r">${kicker(s, ctx)}<p class="os-biglab" style="font-size:${px(lz)}">${ctx.inline(s.label)}</p>${underline({ w: 340, h: 36, color: p.accent, seed: seed + 1, stroke: 9, cls: "flow" })}${dots({ w: 240, h: 90, colors: d.shapes, ink: d.line, seed: seed + 2, cls: "flow os-big-dots" })}</div>`;
  return frame(s, ctx, `<div class="os-big" style="grid-template-columns:${bw}px minmax(0,1fr);gap:${gap}px">${plate}${right}</div>`, { ghostAt: false });
}

function chart(kind, s, ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const H = room(s, ctx) - 30;
  const tall = Math.max(300, Math.min(660, H - 100));
  const colors = kind === "bars"
    ? { bar: d.accent2 === p.accent ? d.cardInk : mix(d.accent2, d.cardInk, 0.15), highlight: p.accent, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks[0] }
    : { line: p.accent, dot: d.cardInk, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks[0] };
  const svg = ctx.chart[kind](s.data, { width: 1560, height: tall, colors, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: 30, title: s.title, ...(kind === "bars" && s.data.some((x) => x && x.highlight) ? { highlight: s.data.findIndex((x) => x && x.highlight) } : {}), ...(kind === "line" ? { values: s.data.length > 6 ? "ends" : "all" } : {}) });
  return frame(s, ctx, `${h2(s, ctx)}${card(ctx, svg, { i: ctx.index, tone: 0, outline: true, cls: "os-chart" })}`);
}

// ---------------------------------------------------------------- timeline

function timeline(s, ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const n = s.items.length, gap = 28;
  const cw = (W - gap * (n - 1)) / n;
  const H = room(s, ctx) - 110 - 20;
  const whenZ = pick(LADDER(n <= 4 ? 96 : 80, floor(ctx)), (z) => s.items.every((it) => lines(it.when, z, cw, emFor(ctx, "display")) <= 2));
  const whenH = Math.max(...s.items.map((it) => textH(ctx, it.when, whenZ, cw, "display", 1.05)));
  const fs = pick(LADDER(64, floor(ctx, "multi")), (z) => whenH + Math.max(...s.items.map((it) => textH(ctx, it.what, z, cw - 8, "body", 1.28))) <= H);
  // the height left over goes around the path, so the timeline spans the stage
  const spare = H - whenH - Math.max(...s.items.map((it) => textH(ctx, it.what, fs, cw - 8, "body", 1.28)));
  const m = Math.round(Math.max(10, Math.min(130, spare * 0.45)));
  // the path: one pen line across with a grained pebble at each stop, an ornament in its own row
  const seed = hash(`${ctx.deck.title}|${ctx.index}|tl`);
  const r = rng(seed);
  const pts = [];
  for (let k = 0; k <= 120; k++) { const t = k / 120; pts.push([10 + t * (W - 20), 55 + Math.sin(t * Math.PI * (n - 0.5) + 0.4) * 14 + (r() - 0.5) * 0.8]); }
  let path = `<path d="${brush(pts, { w: 5, seed, taper: 0.04 })}" fill="${d.line}"/>`;
  s.items.forEach((_, i) => {
    const cx = cw / 2 + i * (cw + gap), cy = 55 + Math.sin(((cx - 10) / (W - 20)) * Math.PI * (n - 0.5) + 0.4) * 14;
    const sh = blobShape({ profile: "pebble", x0: cx - 30, y0: cy - 26, w: 60, h: 52, seed: seed + i, wobble: 0.06 });
    const c = d.shapes[i % 3];
    path += `<path d="${sh.d}" fill="${c}"/>` + grain(sh.poly, c, { seed: seed + i, density: 24, ink: p.ink, margin: 2 });
  });
  const line = `<svg class="os-orn os-tl-path" data-ornament data-ornament-name="timeline path" aria-hidden="true" style="margin:${m}px 0 ${m + 6}px" width="${W}" height="110" viewBox="0 0 ${W} 110">${path}</svg>`;
  const whens = s.items.map((it, i) => `<p class="os-when" style="font-size:${px(whenZ)}"${ctx.step(i + 1)}>${ctx.esc(it.when)}</p>`).join("");
  const whats = s.items.map((it, i) => `<p class="os-what" style="font-size:${px(fs)}"${ctx.step(i + 1)}>${ctx.inline(it.what)}</p>`).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-tl"><div class="os-tl-row" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${whens}</div>${line}<div class="os-tl-row os-tl-what" style="grid-template-columns:repeat(${n},minmax(0,1fr));gap:${gap}px">${whats}</div></div>`);
}

// ---------------------------------------------------------------- quote, image, team

function quoteMarks(ctx) {
  const d = derive(ctx.theme), p = ctx.theme.palette;
  const one = (k) => blob({ w: 54, h: 70, profile: "drop", fill: p.accent, ink: d.line, seed: hash(`${ctx.index}q${k}`), grainDensity: 20, rot: 200 + k * 6, cls: "flow", name: "quote mark" });
  return `<div class="os-qmarks">${one(0)}${one(1)}</div>`;
}
function quote(s, ctx) {
  const d = derive(ctx.theme);
  const cw = 1520, innerW = cw - 2 * 110;
  const H = room(s, ctx, { title: false }) - 70 - 100 - 30 - (s.who ? 76 : 0);
  const z = pick(LADDER(84, 32), (v) => textH(ctx, s.text, v, innerW, "display", 1.16) <= H);
  const who = s.who ? `<p class="os-who">${ctx.esc(s.who)}</p>` : "";
  const inner = `${quoteMarks(ctx)}<blockquote style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>${who}`;
  return frame(s, ctx, `<div class="os-quote">${card(ctx, inner, { i: ctx.index, tone: 3, outline: true, style: `width:${cw}px` })}</div>`, { ghostAt: 2 });
}

function image(s, ctx) {
  const d = derive(ctx.theme);
  const cap = !!s.caption;
  const sideW = cap ? 440 : 0, gap = cap ? 56 : 0;
  const H = room(s, ctx, { title: false });
  const iw = cap ? W - sideW - gap : Math.min(W, 1500), ih = H;
  const seed = hash(`${ctx.deck.title}|${ctx.index}|img`);
  const sh = blobShape({ profile: "potato", x0: 0, y0: 0, w: iw - 22, h: ih - 20, seed, wobble: 0.03 });
  const n = sh.poly.length, st = Math.floor(rng(seed)() * n);
  const trace = [];
  for (let k = 0; k <= Math.floor(n * 0.84); k++) { const q = sh.poly[(st + k) % n]; trace.push([q[0] + 18, q[1] + 16]); }
  const outline = `<svg class="os-orn os-img-out" data-ornament data-ornament-name="photo outline" aria-hidden="true" width="${iw}" height="${ih}" viewBox="0 0 ${iw} ${ih}"><path d="${brush(trace, { w: 4, seed, taper: 0.06 })}" fill="${d.line}"/></svg>`;
  const fig = `<figure class="os-photo" style="width:${iw}px;height:${ih}px">${outline}<img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}" style="width:${iw - 22}px;height:${ih - 20}px;clip-path:path('${sh.d}')"></figure>`;
  const capZ = cap ? pick(LADDER(44, floor(ctx)), (z) => textH(ctx, s.caption, z, sideW, "body", 1.3) <= H - 330) : 0;
  const side = cap ? `<div class="os-img-side">${sprout({ w: 190, h: 250, leaf: d.accent2, soil: ctx.theme.palette.accent, ink: d.line, seed: seed + 1, cls: "flow" })}${arrow({ w: 150, h: 84, color: d.line, seed: seed + 2, flip: true, rot: 12, cls: "flow" })}<p class="os-caption" style="font-size:${px(capZ)}">${ctx.inline(s.caption)}</p></div>` : "";
  return frame(s, ctx, `<div class="os-image" style="grid-template-columns:${iw}px ${cap ? `${sideW}px` : ""};gap:${gap}px">${fig}${side}</div>`, { ghostAt: false });
}

function team(s, ctx) {
  const d = derive(ctx.theme);
  const n = s.items.length;
  const perRow = n <= 3 ? n : n === 4 ? 4 : 3, rows = Math.ceil(n / perRow);
  const gx = 48, gy = 40;
  const cw = (W - gx * (perRow - 1)) / perRow;
  const H = (room(s, ctx) - (rows - 1) * gy) / rows;
  const tall = rows === 1;
  const face = tall ? Math.min(cw * 0.7, H - 190, 360) : Math.min(210, H - 10);
  const textW = tall ? cw - 20 : cw - face - 32;
  const fs = pick(LADDER(44, floor(ctx)), (z) => s.items.every((it) => (tall ? face + 26 : 0) + textH(ctx, it.name, z * 1.3, textW, "display", 1.08) + 8 + textH(ctx, it.role, z, textW, "body", 1.26) <= (tall ? H : Math.max(H, face))));
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const cells = s.items.map((it, i) => {
    const seed = hash(`${ctx.deck.title}|${ctx.index}|f${i}`);
    let pic;
    if (it.photo) {
      const sh = blobShape({ profile: ["pebble", "potato", "bean"][i % 3], x0: 0, y0: 0, w: face, h: face * 0.94, seed, wobble: 0.04 });
      pic = `<div class="os-face" style="width:${px(face)};height:${px(face * 0.94)}"><img src="${ctx.img(it.photo)}" alt="" style="width:${px(face)};height:${px(face * 0.94)};clip-path:path('${sh.d}')"></div>`;
    } else {
      pic = blobPlate(ctx, { w: face, h: face * 0.94, profile: ["pebble", "potato", "bean"][i % 3], fill: d.shapes[i % 3], seed, pad: 4, aspect: 1.3, cls: "os-face", fit: () => `<span class="os-initials" style="font-size:${px(face * 0.3)}">${ctx.esc(initials(it.name))}</span>` });
    }
    return `<div class="os-person ${tall ? "tall" : ""}">${pic}<div class="os-person-t"><h3 style="font-size:${px(fs * 1.3)}">${ctx.esc(it.name)}</h3><p style="font-size:${px(fs)}">${ctx.esc(it.role)}</p></div></div>`;
  }).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="os-team" style="grid-template-columns:repeat(${perRow},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr));gap:${gy}px ${gx}px">${cells}</div>`);
}

export const layouts = {
  title: cover,
  agenda, section, statement, bullets, columns, bignumber, stats,
  bars: (s, ctx) => chart("bars", s, ctx),
  line: (s, ctx) => chart("line", s, ctx),
  timeline, process, comparison, quote, image, team,
  closing,
  "blob-feature": blobFeature,
};
