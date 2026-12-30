// The layouts of pinned-paper-deck: all 17 common layouts plus the signature note-wall and pinned-card.
// Cards are paper on the board, each held by one fixing (safety pin, pushpin, paperclip or tape) that
// sits in the card's top padding, never over its text. Rotations and choices are seeded from the deck
// title and slide number, so a rebuild gives the same wall.
//
// Fill: cards stretch over the room a slide has, and type is sized to the content. Each layout knows its
// geometry (1920 x 1080, the safe area, the running head and footer), estimates how text wraps at a
// candidate size (greedy word wrap with per-face character widths) and takes the largest size from a
// ladder that fits. Short content is set large; the maximum content the schema allows still fits.
import { DeckError } from "./deck/build.mjs";
import { advancesWidth, faceEm, longestRun, advancesFn, wrapLines, contactPieces, longestContactRun, symbolWidth } from "./deck/measure.mjs";
import { safetyPin, pushpin, paperclip, tape, handArrow, handUnderline, handMark, handQuote, thread, rng, hash, grainPaths } from "./ornaments.mjs";
import { derive } from "./tones.mjs";
import { HANDS } from "./palettes.mjs";

const R = (ctx, salt = 0) => rng(hash(`${ctx.deck.title}|${ctx.index}|${salt}`));
const deg = (r, max) => ((r() * 2 - 1) * max).toFixed(2);
const px = (n) => `${Math.round(n)}px`;
const words = (t) => (String(t ?? "").trim() ? String(t).trim().split(/\s+/).length : 0);

// ---------------------------------------------------------------- measuring

const plain = (t) => String(t ?? "").replace(/\*\*?([^*]+)\*\*?/g, "$1");
// average advance per character (em) by face: display bold, body, hand, mono
const EM = { display: 0.55, body: 0.52, hand: 0.42, mono: 0.62 };
const emFor = (ctx, face) => {
  // a brand face: the average the build measured in Chrome (deck/faces.mjs; a wide fallback without it)
  if (face !== "hand" && ctx.theme.fonts[face]?.brand) return brandEm(ctx.theme.fonts[face]);
  if (face === "hand") return EM.hand / (HANDS[ctx.theme.fonts.name]?.size ?? 1) * (ctx.theme.fonts.name === "marker" ? 1.18 : 1);
  if (ctx.theme.fonts.name === "marker" && face !== "mono") return EM[face] * 1.1;
  return EM[face];
};
// A brand face's average (em) also carries the face, so wraps measure it glyph by glyph with the advances
// the build measured in Chrome (deck/faces.mjs); arithmetic on it still sees the plain average.
const brandEm = (font, upper = false) => Object.assign(new Number(faceEm(font, { upper })), { font, upper });
/** The floor of a headline ladder: lower for a brand display face, which may be much wider than the style's own. */
const hfloor = (ctx, own) => (ctx.theme.fonts.display.brand ? 48 : own);
/** A numeral's length in characters of the style's own average `own` (em): its measured width over `own` for a brand display face. */
const numLen = (ctx, text, own) => (ctx.theme.fonts.display.brand ? advancesWidth(String(text), { font: ctx.theme.fonts.display }) / own : emW(text, own) / own);
/** Width in em of `text` for a face of average advance `em`: a symbol counts at least at the stand-in's
 *  advance (the engine's one rule, deck/measure.mjs symbolAdvance), so ★ № ✓ never count at the average. */
function emW(text, em) { return symbolWidth(String(text ?? ""), { em: +em }); }
/** Lines a text takes at a size in a width (greedy wrap, breaking where Chrome does, with a little slack); 99 if a run is wider than the box. */
export function lines(text, size, width, em) {
  const n = em?.font ? wrapLines(plain(text).trim(), { max: width * 0.92, width: advancesFn({ font: em.font, size, upper: em.upper }) }) : wrapLines(plain(text).trim(), { max: width * 0.92, width: (t) => emW(t, em) * size, space: em * size * 0.5 });
  return n === Infinity ? 99 : n;
}
const textH = (ctx, text, size, width, face = "body", lh = 1.3) => lines(text, size, width, emFor(ctx, face)) * size * lh;
const pick = (ladder, ok) => ladder.find(ok) ?? ladder[ladder.length - 1];
const LADDER = (max, min = 24) => { const out = []; for (let v = max; v >= min; v -= v > 60 ? 6 : v > 36 ? 3 : 2) out.push(v); if (out[out.length - 1] !== min) out.push(min); return out; };

const W = 1728;            // frame width
const H2 = (ctx) => (ctx.theme.density === "reading" ? 62 : 74);

/** The room left in the main area of a slide, after the running head, footer, body and headline. */
function room(s, ctx, { title = true } = {}) {
  let h = 1018 - 113;
  if (s.footnote || ctx.deck.footer) h -= 18 + Math.max(24, textH(ctx, s.footnote ?? "", 20, 1180, "body", 1.3));
  if (s.body && ctx.theme.density === "reading") h -= 22 + textH(ctx, s.body, 24, 1500, "body", 1.38);
  if (title && s.title) h -= h2Size(s, ctx) * 1.04 * lines(s.title, h2Size(s, ctx), 1500, emFor(ctx, "display")) + Math.round(H2(ctx) * 0.5);
  return h * 0.97; // a little slack: the wrap estimate is close, not exact
}
const h2Size = (s, ctx) => (String(s.title ?? "").length > 46 ? Math.round(H2(ctx) * 0.84) : H2(ctx));

// ---------------------------------------------------------------- frame and texture

// the little pin glyph in the running head (not an ornament: a 34 x 14 mark beside the deck title)
const MARK = `<svg viewBox="0 0 34 14" aria-hidden="true"><path d="M3 7 H24" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M7 3 L3 7 L7 11" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="28" cy="7" r="4" fill="none" stroke="currentColor" stroke-width="2"/></svg>`;

// The paper texture, drawn inline so nothing depends on ids (the overview and presenter copies strip
// them): the board's fibres and flecks as five paths in one SVG per slide, and each card's own fibres
// in an SVG behind its content, cut to the card ("slice"). Vector, so the PDF stays small and sharp.
const texCache = new Map();
function tex(dark) {
  if (!texCache.has(dark)) texCache.set(dark, {
    board: grainPaths({ seed: 11, dark, flecks: 2 }),
    card: grainPaths({ width: 900, height: 600, seed: 5, density: 0.6, flecks: 2 }),
  });
  return texCache.get(dark);
}
const texture = (ctx) => `<svg class="pp-tex" aria-hidden="true" width="1920" height="1080" viewBox="0 0 1920 1080">${tex(!!ctx.theme.palette.dark).board}</svg>`;

function frame(s, ctx, inner, cls = "") {
  const top = `<header class="pp-top" data-role="footnote"><span class="pp-brand">${MARK}<span>${ctx.esc(ctx.deck.title)}</span></span><span>${String(ctx.index).padStart(2, "0")} / ${String(ctx.total).padStart(2, "0")}</span></header>`;
  const body = s.body && ctx.theme.density === "reading" ? `<p class="pp-body">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="pp-fn">${ctx.esc(s.footnote)}</p>` : "<span></span>";
  const ft = ctx.deck.footer ? `<span class="pp-footer">${ctx.esc(ctx.deck.footer)}</span>` : "";
  const foot = s.footnote || ft ? `<footer class="pp-foot" data-role="footnote">${fn}${ft}</footer>` : "";
  return `${texture(ctx)}<div class="pp ${cls}">${top}<div class="pp-main">${inner}</div>${body}${foot}</div>`;
}

const kicker = (s, ctx) => (s.kicker ? `<p class="pp-kicker">${ctx.esc(s.kicker)}</p>` : "");
const h2 = (s, ctx) => (s.title ? `<h2 class="pp-h2" style="font-size:${px(h2Size(s, ctx))}">${ctx.inline(s.title)}</h2>` : "");

// ---------------------------------------------------------------- fixings and cards

const PIN_TOP = (len) => 8 - 21 * (len / 300); // puts the pierced arm 8 px below the card's top edge
const PAD_TOP = { pin: 70, pushpin: 54, pushpins: 54, tape: 50, tapes: 54, clip: 82, none: 40 };
function fixing(kind, ctx, r, { len = 210, side = "left" } = {}) {
  const d = derive(ctx.theme);
  switch (kind) {
    case "pin": {
      const x = side === "left" ? 18 + r() * 26 : `calc(100% - ${len * 1.1 + 18 + Math.round(r() * 26)}px)`;
      return safetyPin({ length: len, metal: d.metal, pierce: true, x, y: PIN_TOP(len), rot: deg(r, 3.5), flip: r() > 0.5 });
    }
    case "pushpin": return pushpin({ size: 54, color: r() > 0.35 ? d.pin1 : d.pin2, x: "calc(50% - 27px)", y: -17 });
    case "pushpins": return pushpin({ size: 52, color: d.pin1, x: 22, y: -15 }) + pushpin({ size: 52, color: d.pin1, x: "calc(100% - 74px)", y: -15 });
    case "tape": return tape({ width: 184, height: 46, color: d.tape, x: `calc(50% - 92px)`, y: -23, rot: deg(r, 5), seed: Math.floor(r() * 1e6) });
    case "tapes": return tape({ width: 156, height: 44, color: d.tape, x: -44, y: -6, rot: -38 + r() * 6, seed: Math.floor(r() * 1e6) }) +
      tape({ width: 156, height: 44, color: d.tape, x: "calc(100% - 112px)", y: -6, rot: 38 - r() * 6, seed: Math.floor(r() * 1e6) });
    case "clip": return paperclip({ length: 92, metal: d.metal, x: `calc(100% - ${90 + Math.round(r() * 40)}px)`, y: -22, rot: deg(r, 4) });
    default: return "";
  }
}

/** A paper card: tone (t2, t3, tk kraft), rotation, one fixing (its top padding follows) and content. */
function card(inner, { tone = "", rot = 0, fix = "none", ctx, r, len, side, cls = "", step = "", style = "" } = {}) {
  const orn = fix === "none" ? "" : fixing(fix, ctx, r, { len, side });
  const grain = `<svg class="pp-ctex" aria-hidden="true" viewBox="0 0 900 600" preserveAspectRatio="xMidYMid slice">${tex(false).card}</svg>`;
  return `<div class="pp-card ${tone} ${cls}" style="--r:${rot}deg;--pt:${PAD_TOP[fix]}px;${style}"${step}>${grain}${orn}<div class="pp-ct">${inner}</div></div>`;
}
const TONES = ["", "t2", "t3"];

// One column card's height at a body size: the label, the title, the body, an optional footer.
function colCardH(ctx, it, b, innerW, { label = true, titleFace = "display", titleK = 1.42, foot = 0, pt = 70, pb = 40 } = {}) {
  const t = Math.round(b * titleK);
  return pt + pb + 12 + 8 + (label ? 40 : 0) + (it.title ? textH(ctx, it.title, t, innerW, titleFace, titleFace === "hand" ? 1.14 : 1.06) + 14 : 0) + textH(ctx, it.body, b, innerW, "body", 1.32) + foot;
}

// ---------------------------------------------------------------- title, closing

function cover(s, ctx, { closing = false } = {}) {
  const d = derive(ctx.theme), r = R(ctx);
  const reading = ctx.theme.density === "reading";
  // the contact's mono advances at z px (a brand mono glyph by glyph); a long unbreakable run (a hyphenated
  // domain) widens the closing's card, up to 1000 px, so it fits whole at 24 px
  const mono = emFor(ctx, "mono");
  const cw = (z) => (mono?.font ? advancesFn({ font: mono.font, size: z, upper: mono.upper }) : (t) => emW(t, mono) * z);
  const need = closing && s.contact ? Math.ceil(longestContactRun(String(s.contact), cw(24)) / 0.92) + 2 * 52 : 0;
  const side = Math.min(1000, Math.max(700, need)), gap = 64, textW = W - side - gap;
  const H = room(s, ctx, { title: false });
  const sub = closing ? s.subtitle : null;
  const heroSize = pick(LADDER(reading ? 170 : 200, hfloor(ctx, 64)), (z) => {
    const n = lines(s.title, z, textW, emFor(ctx, "display"));
    const subH = sub ? 40 + textH(ctx, sub, Math.min(48, z * 0.34), textW, "body", 1.25) : 0;
    return n <= 3 && n * z * 1.0 + subH + (s.kicker && !(closing ? s.contact : s.subtitle) ? 60 : 0) <= H - 20;
  });
  const hero = `<h1 class="pp-hero" style="font-size:${px(heroSize)}">${ctx.inline(s.title)}</h1>`;
  const lede = sub ? `<p class="pp-lede" style="font-size:${px(Math.max(28, Math.min(48, heroSize * 0.34)))}">${ctx.inline(sub)}</p>` : "";
  const mainText = closing ? s.contact : s.subtitle;
  // the cluster: a small kraft tag (the kicker), the main pinned card (subtitle or contact), a loose pin
  const items = [];
  const tagText = s.kicker && mainText ? s.kicker : null;
  if (tagText) items.push(card(`<p class="pp-tag">${ctx.esc(tagText)}</p>`, { ctx, r, fix: "pushpin", tone: "tk", rot: (1.4 + r() * 1.4).toFixed(2), cls: "pp-tagcard" }));
  if (mainText) {
    const innerW = side - 2 * 52;
    // the contact breaks only at spaces and after @ / , (ctx.contact), never at a hyphen or a dot. An address
    // kept whole at 28 px or more wins; failing that it may break after its @ / or , down to 24 px; past
    // that the build fails naming the slide.
    const fits = (split) => (z) => wrapLines(String(mainText), { max: innerW * 0.92, width: cw(z), split }) <= 3;
    const CONTACT = [40, 36, 34, 32, 30, 28, 26, 24];
    const fs = closing
      ? CONTACT.filter((z) => z >= 28).find(fits((w) => [w])) ?? CONTACT.find(fits(contactPieces))
      : pick(LADDER(50, 28), (z) => textH(ctx, mainText, z, innerW, "body", 1.26) <= Math.min(H - 300, 420));
    if (fs === undefined) throw new DeckError(`slide ${ctx.index}: closing: the contact "${mainText}" does not fit its card even at 24 px; shorten it`);
    const inner = closing ? `<p class="pp-contact" style="font-size:${px(fs)}">${ctx.contact(mainText)}</p>` : `<p style="font-size:${px(fs)};line-height:1.26">${ctx.inline(mainText)}</p>`;
    items.push(card(inner, { ctx, r, fix: closing ? "tapes" : "pin", len: 260, tone: closing ? "t2" : "", rot: (-1.8 + r() * 0.9).toFixed(2), cls: "pp-hero-card" }));
  }
  // the loose pin joins the cluster only when there is room for it under the cards
  const clusterH = (tagText ? 150 : 0) + (mainText ? 460 : 0);
  const loose = clusterH + 34 + 110 <= H ? safetyPin({ length: 300, metal: d.metal, rot: -14 + r() * 10, cls: "flow" }) : "";
  const cluster = items.length
    ? `<div class="pp-cluster">${items.join("")}${loose}</div>`
    : `<div class="pp-cluster loose">${safetyPin({ length: 340, metal: d.metal, rot: -16, cls: "flow" })}${tape({ width: 230, height: 56, color: d.tape, rot: 8, seed: ctx.index, cls: "flow" })}${pushpin({ size: 80, color: d.pin1, cls: "flow" })}${paperclip({ length: 150, metal: d.metal, rot: 18, cls: "flow" })}</div>`;
  const textKicker = s.kicker && !tagText ? kicker(s, ctx) : "";
  return frame(s, ctx, `<div class="pp-cover" style="grid-template-columns:minmax(0,1fr) ${side}px;gap:${gap}px"><div>${textKicker}${hero}${lede}</div>${cluster}</div>`);
}

// ---------------------------------------------------------------- agenda, section, statement

function agenda(s, ctx) {
  const r = R(ctx);
  const H = room(s, ctx, { title: false });
  const leftW = 420, innerW = W - leftW - 64 - 2 * 52 - 96;
  const n = s.items.length;
  const fs = pick(LADDER(60, 26), (z) => 70 + 50 + s.items.reduce((a, t) => a + Math.max(textH(ctx, t, z, innerW, "body", 1.2), z * 1.65) + 2 * Math.max(12, z * 0.42) + 2, 0) <= H - 30);
  const rows = s.items.map((t, i) => `<li style="padding:${px(Math.max(12, fs * 0.42))} 0"><span class="pp-hand" style="font-size:${px(fs * 1.5)}">${i + 1}.</span><p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const inner = `<h2 class="pp-h2 pp-agenda-h" style="font-size:${px(H2(ctx) * 1.3)}">Agenda</h2>` +
    card(`<ol>${rows}</ol>`, { ctx, r, fix: "pushpin", rot: (-0.8 + r() * 0.5).toFixed(2), cls: "pp-index" }).replace('<div class="pp-ct">', '<div class="pp-redline" aria-hidden="true"></div><div class="pp-ct">');
  return frame(s, ctx, `<div class="pp-agenda" style="grid-template-columns:${leftW}px minmax(0,1fr)">${inner}</div>`);
}

function section(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const numW = s.number ? 520 : 420;
  const textW = W - numW - 80;
  const H = room(s, ctx, { title: false });
  const z = pick(LADDER(200, hfloor(ctx, 72)), (v) => lines(s.title, v, textW, emFor(ctx, "display")) <= 3 && lines(s.title, v, textW, emFor(ctx, "display")) * v <= H - 160);
  const num = s.number ? `<p class="pp-bignum">${ctx.esc(s.number)}</p>` : safetyPin({ length: 400, metal: d.metal, rot: -12, cls: "flow" });
  const right = `<div>${kicker(s, ctx)}<h1 class="pp-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1>${handUnderline({ width: 420, color: ctx.theme.palette.accent, seed: Math.floor(r() * 1e6), cls: "flow" })}</div>`;
  return frame(s, ctx, `<div class="pp-section">${num}${right}</div>`);
}

function statement(s, ctx) {
  const r = R(ctx);
  const H = room(s, ctx, { title: false }) - (s.kicker ? 70 : 0) - 80;
  const z = pick(LADDER(110, 40), (v) => textH(ctx, s.text, v, 1560, "display", 1.16) <= H);
  const inner = `<div class="pp-state">${kicker(s, ctx)}<p class="pp-say" style="font-size:${px(z)}">${ctx.inline(s.text)}</p>${handUnderline({ width: 360, color: ctx.theme.palette.accent, seed: Math.floor(r() * 1e6), cls: "flow" })}</div>`;
  return frame(s, ctx, inner);
}

function pinnedCard(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  if (s.margin !== undefined && (typeof s.margin !== "string" || words(s.margin) > 14)) throw new DeckError(`slide ${ctx.index}: pinned-card: margin is a short handwritten note, at most 14 words`);
  const sideW = 380, cardW = W - sideW - 56, innerW = cardW - 2 * 72;
  const H = room(s, ctx, { title: false }) - 38 - 168 - 30 - (s.kicker ? 62 : 0);
  const z = pick(LADDER(104, 36), (v) => textH(ctx, s.text, v, innerW, "display", 1.16) <= H);
  const big = card(`${kicker(s, ctx)}<p class="pp-say" style="font-size:${px(z)}">${ctx.inline(s.text)}</p>`, {
    ctx, r, rot: (-1.4 + r() * 0.6).toFixed(2), fix: "none", cls: "pp-bigcard",
    style: "--pt:96px",
  }).replace('<svg class="pp-ctex"', `${safetyPin({ length: 330, metal: d.metal, pierce: true, x: 44, y: 8 - 23, rot: deg(r, 2) })}<svg class="pp-ctex"`);
  const margin = s.margin
    ? `<div class="pp-margin">${handArrow({ width: 210, height: 116, color: d.handBoard, flip: true, rot: -14, seed: Math.floor(r() * 1e6), cls: "flow" })}<p class="pp-hand">${ctx.esc(s.margin)}</p></div>`
    : `<div class="pp-margin">${pushpin({ size: 72, color: d.pin1, cls: "flow" })}</div>`;
  return frame(s, ctx, `<div class="pp-pinned" style="grid-template-columns:minmax(0,1fr) ${sideW}px">${big}${margin}</div>`);
}

// ---------------------------------------------------------------- lists

function bullets(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const H = room(s, ctx) - 40;
  const innerW = W - 2 * 64 - 60;
  const n = s.items.length;
  const fs = pick(LADDER(62, 26), (z) => 76 + 48 + s.items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.22), 0) + (n - 1) * Math.max(14, z * 0.5) <= H);
  const items = s.items.map((t, i) => `<li${ctx.step(i + 1)}>${handMark(i % 2 ? "dash" : "tick", d.cardAccent, hash(`${ctx.index}${i}`))}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const sheet = card(`<ul class="pp-list" style="--mk:${px(fs * 0.36)}">${items}</ul>`, { ctx, r, fix: "pin", len: 260, rot: (-0.5 + r() * 0.4).toFixed(2), cls: "pp-sheet" });
  return frame(s, ctx, `${h2(s, ctx)}${sheet}`);
}

function comparison(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const H = room(s, ctx) - 48;
  const cw = (W - 64) / 2, innerW = cw - 2 * 48 - 50;
  const need = (z) => Math.max(...["left", "right"].map((k) => 82 + 44 + textH(ctx, s[k].title, z * 1.4, innerW + 50, "display", 1.06) + 24 + s[k].items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.24), 0) + (s[k].items.length - 1) * Math.max(12, z * 0.45)));
  const fs = pick(LADDER(52, 24), (z) => need(z) <= H);
  const side = (k, i) => {
    const c = s[k];
    const items = c.items.map((t, j) => `<li>${handMark(i ? "tick" : "dash", d.cardAccent, hash(`${ctx.index}${k}${j}`))}<p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
    return card(`<h3 style="font-size:${px(fs * 1.4)}">${ctx.inline(c.title)}</h3><ul class="pp-list" style="--mk:${px(fs * 0.36)};gap:${px(Math.max(12, fs * 0.45))}">${items}</ul>`, {
      ctx, r, tone: i ? "" : "t2", rot: (i ? 0.6 + r() * 0.5 : -0.8 - r() * 0.5).toFixed(2), fix: i ? "pin" : "clip", len: 220,
    });
  };
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-vs">${side("left", 0)}${side("right", 1)}</div>`);
}

// ---------------------------------------------------------------- rows of cards

function columns(s, ctx) {
  const r = R(ctx);
  const n = s.items.length, gap = n >= 4 ? 40 : 52;
  const cw = (W - gap * (n - 1)) / n, padX = n >= 4 ? 32 : 44, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 48;
  const numeral = ctx.theme.density === "reading" ? 0 : 1;
  const fits = (z, label, tk = 1.42) => Math.max(...s.items.map((it) => colCardH(ctx, it, z, innerW, { label, titleK: tk, foot: numeral ? z * 1.7 * 1.4 + 6 : 0 }))) <= H;
  const fs = pick(LADDER(n <= 2 ? 54 : n === 3 ? 50 : 42, 24), (z) => fits(z, true));
  // at the floor with no room left, the small "01" labels go first, then the titles step down
  const label = fits(fs, true);
  const tk = label || fits(fs, false) ? 1.42 : 1.2;
  const compact = !label && !fits(fs, false, 1.2); // last resort: a pushpin (less top padding) and narrower margins
  const cards = s.items.map((it, i) => card(
    `${label ? `<p class="pp-label">${String(i + 1).padStart(2, "0")}</p>` : ""}<h3 style="font-size:${px(fs * tk)}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>` +
    (numeral ? `<p class="pp-corner pp-hand" aria-hidden="true" style="font-size:${px(fs * 1.7)}">${i + 1}</p>` : ""),
    { ctx, r, tone: TONES[i % 3], rot: ((i % 2 ? 1 : -1) * (0.5 + r() * 0.8)).toFixed(2), fix: compact ? "pushpin" : "pin", len: 200, step: ctx.step(i + 1), style: `padding-left:${compact ? 24 : padX}px;padding-right:${compact ? 24 : padX}px` },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-row" style="gap:${gap}px">${cards}</div>`);
}

function stats(s, ctx) {
  const r = R(ctx);
  const n = s.items.length, gap = 48;
  const cw = (W - gap * (n - 1)) / n, innerW = cw - 2 * 40;
  const H = room(s, ctx) - 48;
  const longest = s.items.reduce((m, it) => Math.max(m, numLen(ctx, it.value, 0.6)), 1);
  const vz = Math.min(n <= 2 ? 260 : 200, Math.floor(innerW / (longest * 0.6)));
  const fs = pick(LADDER(50, 24), (z) => Math.max(...s.items.map((it) => 50 + 40 + vz + 40 + textH(ctx, it.label, z, innerW, "body", 1.28))) <= H);
  const cards = s.items.map((it, i) => card(
    `<p class="pp-stat" style="font-size:${px(vz)}">${ctx.esc(it.value)}</p>${handUnderline({ width: Math.min(innerW, vz * 1.6), color: ctx.theme.palette.accent, seed: hash(`${ctx.index}-${i}`), cls: "flow" })}<p style="font-size:${px(fs)}">${ctx.inline(it.label)}</p>`,
    { ctx, r, tone: TONES[(i + 1) % 3], rot: ((i % 2 ? 1 : -1) * (0.4 + r() * 0.9)).toFixed(2), fix: "tape", step: ctx.step(i + 1), cls: "pp-statcard" },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-row" style="gap:${gap}px">${cards}</div>`);
}

function process(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const n = s.items.length, arrowW = 84;
  const cw = (W - arrowW * (n - 1)) / n, padX = 30, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 48;
  const fitsP = (z, nk, tk) => Math.max(...s.items.map((it) => colCardH(ctx, it, z, innerW, { label: false, titleK: tk, pt: 50, foot: z * nk * 1.1 + 8 }))) <= H;
  const fs = pick(LADDER(46, 24), (z) => fitsP(z, 2.4, 1.36));
  const [nk, tk] = fitsP(fs, 2.4, 1.36) ? [2.4, 1.36] : [1.4, 1.2]; // at the floor: a smaller numeral and titles
  const parts = [];
  s.items.forEach((it, i) => {
    parts.push(card(`<p class="pp-step-n" style="font-size:${px(fs * nk)}">${i + 1}</p><h3 style="font-size:${px(fs * tk)}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`, {
      ctx, r, tone: TONES[i % 3], rot: ((i % 2 ? 1 : -1) * (0.4 + r() * 0.7)).toFixed(2), fix: "tape", step: ctx.step(i + 1), style: `padding-left:${padX}px;padding-right:${padX}px`,
    }));
    if (i < n - 1) parts.push(`<div class="pp-gap">${handArrow({ width: 74, height: 44, color: d.handBoard, rot: deg(r, 6), seed: hash(`${ctx.index}a${i}`), cls: "flow" })}</div>`);
  });
  const cols = Array.from({ length: n }, () => "minmax(0, 1fr)").join(` ${arrowW}px `);
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-proc" style="grid-template-columns:${cols}">${parts.join("")}</div>`);
}

function timeline(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const n = s.items.length, gap = 32;
  const cw = (W - gap * (n - 1)) / n, innerW = cw - 2 * 28;
  const H = room(s, ctx) - 60 - 40;
  const fs = pick(LADDER(48, 24), (z) => Math.max(...s.items.map((it) => 52 + 34 + z * 1.9 * 1.1 + 12 + textH(ctx, it.what, z, innerW, "body", 1.28))) <= H);
  const tags = s.items.map((it, i) => card(`<p class="pp-when" style="font-size:${px(fs * 1.9)}">${ctx.esc(it.when)}</p><p style="font-size:${px(fs)}">${ctx.inline(it.what)}</p>`, {
    ctx, r, tone: TONES[i % 3], rot: deg(r, 1.6), fix: "none", step: ctx.step(i + 1), style: `--pt:52px;padding-left:28px;padding-right:28px${i % 2 ? ";margin-top:40px" : ""}`,
  }).replace('<svg class="pp-ctex"', `${pushpin({ size: 48, color: i % 2 ? d.pin2 : d.pin1, x: "calc(50% - 24px)", y: -19 })}<svg class="pp-ctex"`)).join("");
  const line = thread({ width: 1920, color: d.dark ? "#B8A98E" : "#6B5A44", seed: ctx.index, sag: 14, cls: "pp-thread" });
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-tl" style="gap:${gap}px">${line}${tags}</div>`);
}

function noteWall(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx, 7);
  const reading = ctx.theme.density === "reading";
  const at = `slide ${ctx.index}: note-wall`;
  if (s.margin !== undefined && (typeof s.margin !== "string" || words(s.margin) > 14)) throw new DeckError(`${at}: margin is a short handwritten note, at most 14 words`);
  if (s.extra !== undefined && !Array.isArray(s.extra)) throw new DeckError(`${at}: extra must be an array of { title, body } cards`);
  const all = [...s.items, ...(s.extra ?? [])];
  if (all.length < 3 || all.length > 6) throw new DeckError(`${at}: 3 to 6 cards (items plus extra), got ${all.length}`);
  const big = all.length >= 5; // two rows of cards: shorter cards and a one-line margin note
  const bodyMax = big ? 12 : (reading ? 40 : 30), titleMax = big ? 4 : 6;
  if (big && s.margin && words(s.margin) > 8) throw new DeckError(`${at}: with ${all.length} cards the margin note is at most 8 words, got ${words(s.margin)}`);
  all.forEach((it, j) => {
    if (!it || typeof it !== "object" || typeof it.title !== "string" || typeof it.body !== "string" || !it.title.trim() || !it.body.trim()) throw new DeckError(`${at}: card ${j + 1} needs a title and a body, both text`);
    if (words(it.title) > titleMax) throw new DeckError(`${at}: card ${j + 1} title at most ${titleMax} words with ${all.length} cards, got ${words(it.title)}`);
    if (words(it.body) > bodyMax) throw new DeckError(`${at}: card ${j + 1} body at most ${bodyMax} words with ${all.length} cards, got ${words(it.body)}`);
  });
  const n = all.length, perRow = n <= 4 ? n : 3, rows = Math.ceil(n / perRow);
  const gapX = 52, gapY = rows > 1 ? 32 : 0;
  const cw = (W - gapX * (perRow - 1)) / perRow, innerW = cw - 2 * 36;
  const tk = rows > 1 || reading ? 1.6 : 2.0;
  const fixes = big ? ["tape", "pushpin", "pin", "pushpin"] : ["pin", "tape", "pushpin", "clip"];
  const tones = ["", "tk", "t2", "t3"];
  const start = Math.floor(r() * 4);
  const fixOf = (i) => fixes[(start + i) % 4];
  const hk = HANDS[ctx.theme.fonts.name]?.size ?? 1;
  const noteZ = Math.round((rows > 1 || reading ? 46 : 60) * hk);
  const noteH = s.margin ? Math.max(big ? 66 : 86, textH(ctx, s.margin, noteZ, 1100, "hand", 1.02 + (HANDS[ctx.theme.fonts.name]?.lead ?? 0))) + 22 : 0;
  const dropMax = rows > 1 ? 10 : reading ? 20 : 44;
  const H = (room(s, ctx) - noteH - 34 - (rows - 1) * gapY) / rows - dropMax;
  // a long single word in a title shrinks the title, not the whole wall
  const longWord = Math.max(...all.map((it) => longestRun(plain(it.title), (w) => emW(w, emFor(ctx, "hand")) / emFor(ctx, "hand"))));
  const tkAt = (z) => Math.min(tk, (innerW * 0.9) / (longWord * emFor(ctx, "hand") * z));
  const fs = pick(LADDER(rows > 1 ? 42 : 48, 24), (z) => all.every((it, i) => colCardH(ctx, it, z, innerW, { label: false, titleFace: "hand", titleK: tkAt(z), pt: PAD_TOP[fixOf(i)], pb: big ? 20 : 36 }) <= H));
  const cards = all.map((it, i) => {
    const drop = Math.round(r() * dropMax);
    return card(`<h3 style="font-size:${px(fs * tkAt(fs))}">${ctx.inline(it.title)}</h3><p style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`, {
      ctx, r, tone: tones[(start + i * 3) % 4], rot: ((i % 2 ? 1 : -1) * (1.1 + r() * 1.6)).toFixed(2), fix: fixOf(i), len: 200, side: i % 2 ? "right" : "left",
      step: ctx.step(i + 1), style: `margin-top:${drop}px${big ? ";padding-bottom:20px" : ""}`,
    });
  }).join("");
  const note = s.margin ? `<div class="pp-wall-note">${handArrow({ width: big ? 120 : 150, height: big ? 64 : 82, color: d.handBoard, flip: true, rot: -24, seed: Math.floor(r() * 1e6), cls: "flow" })}<p class="pp-hand" style="font-size:${px(noteZ)}">${ctx.esc(s.margin)}</p></div>` : "";
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-wall" style="grid-template-columns:repeat(${perRow}, minmax(0, 1fr));grid-template-rows:repeat(${rows}, minmax(0, 1fr));gap:${gapY}px ${gapX}px">${cards}</div>${note}`);
}

// ---------------------------------------------------------------- numbers and charts

function bignumber(s, ctx) {
  const r = R(ctx);
  const cardW = 720, numW = W - cardW - 64;
  const chars = numLen(ctx, s.number, 0.6);
  const nz = Math.min(460, Math.floor(numW / (chars * 0.6)));
  const H = room(s, ctx, { title: false });
  const lz = pick(LADDER(66, 30), (z) => 82 + 50 + textH(ctx, s.label, z, cardW - 2 * 52, "display", 1.14) <= Math.min(H, 560));
  const left = `<div>${kicker(s, ctx)}<p class="pp-num" style="font-size:${px(nz)}">${ctx.esc(s.number)}</p>${handUnderline({ width: Math.min(numW * 0.8, 560), color: ctx.theme.palette.accent, seed: Math.floor(r() * 1e6), cls: "flow" })}</div>`;
  const right = card(`<p style="font-size:${px(lz)}">${ctx.inline(s.label)}</p>`, { ctx, r, rot: (1 + r()).toFixed(2), fix: "clip", tone: "t2", cls: "pp-labelcard" });
  return frame(s, ctx, `<div class="pp-big" style="grid-template-columns:minmax(0,1fr) ${cardW}px">${left}${right}</div>`);
}

function chart(kind, s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const H = room(s, ctx) - 48;
  const tall = Math.max(300, Math.min(640, H - 54 - 40 - 20));
  const colors = kind === "bars"
    ? { bar: d.cardInk, highlight: ctx.theme.palette.accent, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks.paper }
    : { line: d.cardInk, dot: ctx.theme.palette.accent, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks.paper };
  const svg = ctx.chart[kind](s.data, { width: 1648, height: tall, colors, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: 30, title: s.title, ...(kind === "line" ? { values: s.data.length > 6 ? "ends" : "all" } : {}) });
  const box = card(svg, { ctx, r, rot: (-0.4 + r() * 0.3).toFixed(2), fix: "pushpins", cls: "pp-chart" });
  return frame(s, ctx, `${h2(s, ctx)}${box}`);
}

// ---------------------------------------------------------------- quote, image, team

function quote(s, ctx) {
  const r = R(ctx);
  const cw = 1600, innerW = cw - 2 * 120;
  const H = room(s, ctx, { title: false }) - 60 - 54 - 80 - (s.who ? 80 : 0);
  const z = pick(LADDER(86, 30), (v) => textH(ctx, s.text, v, innerW, "display", 1.18) <= H);
  const who = s.who ? `<p class="pp-who pp-hand">— ${ctx.esc(s.who)}</p>` : "";
  const inner = `${handQuote(derive(ctx.theme).cardAccent, ctx.index)}<blockquote style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>${who}`;
  return frame(s, ctx, `<div class="pp-quote">${card(inner, { ctx, r, rot: (-0.7 + r() * 0.5).toFixed(2), fix: "tapes", style: `width:${cw}px` })}</div>`);
}

function image(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const cap = s.caption ? `<figcaption>${ctx.inline(s.caption)}</figcaption>` : "";
  const tapes = tape({ width: 170, height: 44, color: d.tape, x: -58, y: 10, rot: -32, seed: Math.floor(r() * 1e6) }) + tape({ width: 170, height: 44, color: d.tape, x: "calc(100% - 112px)", y: 10, rot: 32, seed: Math.floor(r() * 1e6) });
  return frame(s, ctx, `<div class="pp-photo"><figure class="pp-print">${tapes}<img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}">${cap}</figure></div>`);
}

function team(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const n = s.items.length;
  const perRow = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / perRow);
  const tall = rows === 1;
  const gx = 48, gy = 52;
  const cw = (W - gx * (perRow - 1)) / perRow;
  const H = (room(s, ctx) - 48 - (rows - 1) * gy) / rows;
  const face = tall ? Math.min(240, H * 0.42) : Math.min(200, H - 100);
  const innerW = tall ? cw - 80 : cw - 60 - face - 30;
  const fs = pick(LADDER(46, 24), (z) => s.items.every((it) => (tall ? face + 30 + 60 : 80) + 14 + textH(ctx, it.name, z * 1.4, innerW, "display", 1.06) + 8 + textH(ctx, it.role, z, innerW, "body", 1.28) <= H));
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const cards = s.items.map((it, i) => card(
    `${it.photo ? `<img class="pp-face" src="${ctx.img(it.photo)}" alt="" style="width:${px(face)};height:${px(face)}">` : `<span class="pp-initials" aria-hidden="true" style="width:${px(face)};height:${px(face)};font-size:${px(face * 0.36)}">${ctx.esc(initials(it.name))}</span>`}<div><h3 style="font-size:${px(fs * 1.4)}">${ctx.esc(it.name)}</h3><p class="pp-quiet" style="font-size:${px(fs)}">${ctx.esc(it.role)}</p></div>`,
    { ctx, r, tone: TONES[i % 3], rot: deg(r, 1.4), fix: "pushpin", cls: tall ? "pp-person tall" : "pp-person", style: `--face:${px(face)}` },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="pp-team" style="grid-template-columns:repeat(${perRow}, minmax(0, 1fr));grid-template-rows:repeat(${rows}, minmax(0, 1fr));gap:${gy}px ${gx}px">${cards}</div>`);
}

const L = {
  title: (s, ctx) => cover(s, ctx),
  agenda, section, statement, bullets, columns, bignumber, stats,
  bars: (s, ctx) => chart("bars", s, ctx),
  line: (s, ctx) => chart("line", s, ctx),
  timeline, process, comparison, quote, image, team,
  closing: (s, ctx) => cover(s, ctx, { closing: true }),
  "note-wall": noteWall,
  "pinned-card": pinnedCard,
};
export const layouts = L;
