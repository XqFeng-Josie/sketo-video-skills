// The layouts of cut-and-tape-zine-deck: all 17 common layouts plus the signature taped-cards.
// Paper cards are taped onto a newsprint or kraft ground at small angles (never more than 3°); tape sits
// in a card's top padding, never over its text. Headlines are a heavy condensed face printed with a flat
// off-register second colour; labels are typewriter mono; short kickers on covers become a ransom-note
// label. The halftone band and kraft scraps live in ornament zones the layouts keep free of text.
// Rotations, tapes and tears are seeded from the deck title and slide number, so a rebuild is identical.
//
// Fill: cards stretch over the room a slide has, and type is sized to the content. Each layout knows its
// geometry (1920 x 1080, the safe area, the running head and footer), estimates how text wraps at a
// candidate size (greedy word wrap with per-face character widths) and takes the largest size from a
// ladder that fits. Ladders stop at the family's speaker floors (32 px single-column body, 26 px card
// bodies, 32 px item titles), so the most the schema allows still sets at or above them.
import { advancesWidth, faceEm, longestRun as sharedLongestRun, pieces, symbolWidth, advancesFn, wrapLines } from "./deck/measure.mjs";
import { DeckError } from "./deck/build.mjs";
import { maskingTape, washiTape, tornStrip, kraftScrap, halftoneBand, ransomLabel, cutArrow, kraftTexture, newsprintTexture, rng, hash } from "./ornaments.mjs";
import { derive } from "./tones.mjs";
import { DISPLAY } from "./palettes.mjs";

const R = (ctx, salt = 0) => rng(hash(`${ctx.deck.title}|${ctx.index}|${salt}`));
const tilt = (r, max = 1.6) => +((r() * 2 - 1) * max).toFixed(2);
const px = (n) => `${Math.round(n)}px`;
const words = (t) => (String(t ?? "").trim() ? String(t).trim().split(/\s+/).length : 0);
const speaker = (ctx) => ctx.theme.density !== "reading";

// ---------------------------------------------------------------- measuring

const plain = (t) => String(t ?? "").replace(/\*\*?([^*]+)\*\*?/g, "$1");
// average advance per character (em) for each face as this style sets it (measured on the woff2s, plus a margin)
const EM_DISPLAY = { Anton: 0.47, "Big Shoulders Display": 0.5 };
const EM_BODY = { Archivo: 0.49, "Work Sans": 0.6 };
const isMono = (f) => /mono|courier/i.test(f ?? "");
/** Average advance per character (em) of a face as this style sets it; display is set in capitals. */
export const emFor = (ctx, face) => {
  // a brand face: the average the build measured in Chrome (deck/faces.mjs), in capitals for display
  const bf = ctx.theme.fonts[face];
  if (bf?.brand) return brandEm(bf, face === "display");
  if (face === "mono") return 0.63;
  const fam = ctx.theme.fonts[face]?.family;
  if (face === "display") {
    if (fam === "Archivo") return ctx.theme.fonts.name === "pressroom" ? 0.47 : 0.68; // condensed by the wdth axis only in pressroom
    return EM_DISPLAY[fam] ?? 0.84; // an unknown face in capitals: the wide fallback
  }
  return EM_BODY[fam] ?? (isMono(fam) ? 0.64 : 0.58);
};

/** The pieces a word can break into, the way Chrome breaks it: after a hyphen, a slash or a dash (deck/measure.mjs). */
export { pieces };
/** The longest unbreakable run of a text, in characters. */
export const longestRun = (text) => sharedLongestRun(plain(text));

// A brand face's average (em) also carries the face, so wraps measure it glyph by glyph with the advances
// the build measured in Chrome (deck/faces.mjs); arithmetic on it still sees the plain average.
const brandEm = (font, upper = false) => Object.assign(new Number(faceEm(font, { upper })), { font, upper });
/** A numeral's length in characters of the style's own average `own` (em): its measured width over `own` for a brand display face. */
const numLen = (ctx, text, own) => (ctx.theme.fonts.display.brand ? advancesWidth(String(text), { font: ctx.theme.fonts.display }) / own : symbolWidth(String(text), { em: own }) / own);
/** Lines a text takes at a size in a width (greedy wrap on words, breaking after - / and dashes, with a little slack); 99 if a run is wider than the box. */
export function lines(text, size, width, em) {
  const n = em?.font ? wrapLines(plain(text).trim(), { max: width * 0.95, width: advancesFn({ font: em.font, size, upper: em.upper }) }) : wrapLines(plain(text).trim(), { max: width * 0.95, width: (w) => symbolWidth(w, { em: +em }) * size, space: em * size * 0.5 });
  return n === Infinity ? 99 : n;
}
const textH = (ctx, text, size, width, face = "body", lh = 1.28) => lines(text, size, width, emFor(ctx, face)) * size * lh;
const pick = (ladder, ok) => ladder.find(ok) ?? ladder[ladder.length - 1];
export const LADDER = (max, min) => { const out = []; for (let v = max; v > min; v -= v > 80 ? 8 : v > 48 ? 4 : 2) out.push(v); out.push(min); return out; };

/** The family's speaker floors; reading density only keeps the engine's 24 px minimum. */
export const FLOORS = { body: 32, card: 26, label: 32, role: 24 };
const floor = (ctx, kind) => (speaker(ctx) ? FLOORS[kind] : 24);
const sc = (ctx, v) => (speaker(ctx) ? v : Math.round(v * 0.82));

const SX = 96, SY = 52, W = 1728;
const HEAD = 26 + 28;
const H2 = (ctx) => (speaker(ctx) ? 84 : 68);
const h2Size = (s, ctx) => Math.round((plain(s.title ?? "").length > 34 ? H2(ctx) * 0.84 : H2(ctx)) * (s.__h2k ?? 1));

/** The height of the main area: the stage less the safe area, running head, footer and reading body. */
function mainH(s, ctx) {
  let h = 1080 - 2 * SY - HEAD;
  if (s.footnote || ctx.deck.footer) h -= 16 + Math.max(26, textH(ctx, s.footnote ?? "", 20, 1150, "body", 1.3));
  if (s.body && !speaker(ctx)) h -= 20 + textH(ctx, s.body, 24, 1600, "body", 1.38);
  return h;
}
/** The room under the headline (and kicker) in the main area, with a little slack for the estimate. */
function room(s, ctx, { title = true, kick = false, slack = 0.97 } = {}) {
  let h = mainH(s, ctx);
  if (kick && s.kicker) h -= 24 * 1.25 + 14;
  if (title && s.title) { const z = h2Size(s, ctx); h -= lines(s.title, z, 1640, emFor(ctx, "display")) * z * 0.98 + 34; }
  return h * slack; // a little slack: the wrap estimate is close, not exact
}

// ---------------------------------------------------------------- frame

// Texture, drawn inline as vector paths so the PDF stays vector and small (a CSS data-URI tile is
// rasterised into every page): the ground's toner specks or kraft fibres per slide, and each card stock's
// own specks behind its content, cut to the card ("slice"). Cached per tone.
const texCache = new Map();
const cached = (key, make) => { if (!texCache.has(key)) texCache.set(key, make()); return texCache.get(key); };
function groundTex(ctx) {
  const p = ctx.theme.palette, d = derive(ctx.theme);
  const paths = p.grain === "kraft"
    ? cached(`gk${p.ground}`, () => kraftTexture({ width: 1920, height: 1080, color: p.ground, seed: 21, strength: 0.9, density: 0.25 }))
    : cached(`gn${p.ink}${d.dark}`, () => newsprintTexture({ width: 1920, height: 1080, ink: p.ink, dark: d.dark, seed: 22, density: 0.4 }));
  return `<svg class="cz-tex" aria-hidden="true" width="1920" height="1080" viewBox="0 0 1920 1080">${paths}</svg>`;
}
function cardTex(ctx, stock) {
  const d = derive(ctx.theme);
  const paths = stock === "kraft"
    ? cached(`ck${d.stocks.kraft}`, () => kraftTexture({ width: 600, height: 400, color: d.stocks.kraft, seed: 24, strength: 0.75, density: 0.35 }))
    : cached(`cn${d.cardInk}`, () => newsprintTexture({ width: 600, height: 400, ink: d.cardInk, seed: 23, strength: 0.6, density: 0.45 }));
  return `<svg class="cz-ctex" aria-hidden="true" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice">${paths}</svg>`;
}

function frame(s, ctx, inner, { deco = "", cls = "" } = {}) {
  const pad = (n) => String(n).padStart(2, "0");
  const head = `<header class="cz-head" data-role="footnote"><span class="cz-dt">${ctx.esc(ctx.deck.title)}</span><span>No. ${pad(ctx.index)} / ${pad(ctx.total)}</span></header>`;
  const body = s.body && !speaker(ctx) ? `<p class="cz-body">${ctx.inline(s.body)}</p>` : "";
  const fn = s.footnote ? `<p class="cz-fn">${ctx.esc(s.footnote)}</p>` : "<span></span>";
  const ft = ctx.deck.footer ? `<span class="cz-footer">${ctx.esc(ctx.deck.footer)}</span>` : "";
  const foot = s.footnote || ft ? `<footer class="cz-foot" data-role="footnote">${fn}${ft}</footer>` : "";
  return `${groundTex(ctx)}${deco}<div class="cz ${cls}">${head}<div class="cz-main">${inner}</div>${body}${foot}</div>`;
}

const kickerP = (s, ctx, cls = "") => (s.kicker ? `<p class="cz-kicker ${cls}">${ctx.esc(s.kicker)}</p>` : "");
const h2 = (s, ctx) => (s.title ? `<h2 class="cz-h2" style="font-size:${px(h2Size(s, ctx))}">${ctx.inline(s.title)}</h2>` : "");

/** The ransom-note kicker: only for short kickers (at most 18 characters); a longer one is set in mono. */
export const RANSOM_MAX = 18;
function ransomKicker(s, ctx, size) {
  if (!s.kicker) return "";
  if ([...String(s.kicker)].length > RANSOM_MAX) return kickerP(s, ctx);
  const d = derive(ctx.theme);
  const f = ctx.theme.fonts;
  const q = (fam) => `'${fam}'`;
  const dw = DISPLAY[f.name]?.weight ?? 700;
  const faces = [
    { family: q(f.display.family), weight: dw, upper: true, k: 1.06 },
    { family: q(f.body.family), weight: 800, upper: true, k: 0.9 },
    { family: q((f.mono ?? f.body).family), weight: 700, lower: true, alwaysLower: true, k: 1 },
    { family: q(f.body.family), weight: 800, lower: true, k: 0.92 },
  ];
  return `<div class="cz-ransom-wrap">${ransomLabel(s.kicker, { esc: ctx.esc, stocks: d.ransom, faces, size, seed: hash(`${ctx.deck.title}|${ctx.index}`) })}</div>`;
}

// ---------------------------------------------------------------- tape and cards

const PAD_TOP = { masking: 60, washi: 54, corners: 80, none: 40 };
function tapeFor(kind, ctx, r, i = 0) {
  const d = derive(ctx.theme), dark = d.dark;
  const seed = Math.floor(r() * 1e6);
  switch (kind) {
    case "masking": return maskingTape({ width: 170, height: 46, color: d.tape, x: `calc(50% - 93px)`, y: -30, rot: tilt(r, 4), seed, dark });
    case "washi": {
      const w = d.washi[i % d.washi.length];
      const pattern = ["stripe", "dots", "grid", "check"][Math.floor(r() * 4)];
      return washiTape({ width: 184, height: 36, color: w.base, ink: w.ink, pattern, x: `calc(50% - 100px)`, y: -24, rot: tilt(r, 4), seed, dark });
    }
    case "corners": return maskingTape({ width: 124, height: 40, color: d.tape, x: -54, y: -14, rot: -32 + tilt(r, 3), seed, dark }) +
      maskingTape({ width: 124, height: 40, color: d.tape, x: "calc(100% - 86px)", y: -14, rot: 32 + tilt(r, 3), seed: seed + 1, dark });
    default: return "";
  }
}

/**
 * A paper card taped to the ground: stock (paper, tint or kraft), rotation (clamped to 3°), a tape (its
 * top padding follows), an optional torn bottom edge, and content in a clipping text area.
 */
function card(inner, { ctx, r, stock = "paper", rot = 0, tape = "masking", torn = false, cls = "", step = "", style = "", i = 0 } = {}) {
  const d = derive(ctx.theme);
  const a = Math.max(-3, Math.min(3, rot));
  const tear = torn ? tornStrip({ width: 600, depth: 14, color: d.stocks[stock], seed: Math.floor(r() * 1e6), dark: d.dark, stretch: true, name: "torn edge", cls: "cz-torn-b" }) : "";
  return `<div class="cz-card cz-${stock} ${cls}" style="--r:${a}deg;--pt:${PAD_TOP[tape]}px;${style}"${step}>${cardTex(ctx, stock)}${tapeFor(tape, ctx, r, i)}<div class="cz-ct">${inner}</div>${tear}</div>`;
}
const STOCKS = ["paper", "kraft", "tint"];
const TAPES = ["masking", "washi"];

// ---------------------------------------------------------------- title, closing

function cover(s, ctx, { closing = false } = {}) {
  const d = derive(ctx.theme), r = R(ctx);
  const side = 520, gap = 72, textW = W - side - gap;
  const H = mainH(s, ctx) - 10;
  const sub = s.subtitle;
  const contact = closing ? s.contact : null;
  const ransom = s.kicker && [...String(s.kicker)].length <= RANSOM_MAX;
  const kH = s.kicker ? (ransom ? sc(ctx, 64) + 40 : 46) : 0;
  const subZ = sub ? pick(LADDER(sc(ctx, 44), floor(ctx, "body")), (z) => textH(ctx, sub, z, Math.min(textW, 1080) - 96, "body", 1.26) <= 260) : 0;
  const subH = sub ? textH(ctx, sub, subZ, Math.min(textW, 1080) - 96, "body", 1.26) + 60 + 40 + 44 : 0;
  // the contact card: an address breaks only after its @ (or a path's / or a comma: ctx.contact), never at
  // a hyphen or a dot. It sits in the right column under the halftone band when it fits there whole;
  // else it runs wide in the left column under the lede; a domain too long even there may break after a
  // dot (never inside a word); and one too long for that at the floor is a DeckError naming the slide.
  const CEM = 0.63; // the mono face's advance (em); a symbol counts at least the stand-in's (symbolAdvance)
  const cRuns = (dots) => String(contact ?? "").split(/[\s,]+/).flatMap((w) => w.split(dots ? /(?<=[@/.])/ : /(?<=[@/])/));
  const cFits = (inner, maxLines, dots) => (z) => Math.max(...cRuns(dots).map((w) => symbolWidth(w, { em: CEM }) * z)) <= inner - 14 &&
    lines(String(contact).replace(dots ? /([@/.])(?=\S)/g : /([@/])(?=\S)/g, "$1 "), z, inner, CEM) <= maxLines;
  const ladder = [40, 38, 36, 34, 32, 30, 28, floor(ctx, "card")];
  const wideW = Math.min(textW, 1080) - 96;
  let cz = 0, place = null, dots = false;
  if (contact) {
    cz = ladder.find(cFits(side - 96, 4, false));
    if (cz) place = "side";
    else {
      place = "wide";
      cz = ladder.find(cFits(wideW, 2, false));
      if (!cz) { dots = true; cz = ladder.find(cFits(wideW, 3, true)); }
      if (!cz) throw new DeckError(`slide ${ctx.index} (closing): the contact "${contact}" does not fit its card even at ${ladder[ladder.length - 1]} px; it breaks only at a space or after @ / , (never at a hyphen), so shorten it or add a space`);
    }
  }
  const cLines = place === "wide" ? lines(String(contact).replace(dots ? /([@/.])(?=\S)/g : /([@/])(?=\S)/g, "$1 "), cz, wideW, CEM) : 0;
  const wideH = place === "wide" ? PAD_TOP.corners + cLines * cz * 1.35 + 8 + 44 + 40 : 0;
  // a wide brand face may need the ladder to run lower to hold the headline in three lines
  const heroZ = pick(LADDER(sc(ctx, 210), ctx.theme.fonts.display.brand ? 48 : 64), (z) => {
    const n = lines(s.title, z, textW, emFor(ctx, "display"));
    return n <= 3 && n * z * 0.96 + subH + wideH + kH <= H;
  });
  const hero = `<h1 class="cz-hero" style="font-size:${px(heroZ)}">${ctx.inline(s.title)}</h1>`;
  const subCard = sub ? card(`<p class="cz-lede" style="font-size:${px(subZ)}">${ctx.inline(sub)}</p>`, { ctx, r, stock: "paper", rot: tilt(r, 1.2), tape: "washi", cls: "cz-subcard", i: 0 }) : "";
  const kick = ransom ? ransomKicker(s, ctx, sc(ctx, 60)) : kickerP(s, ctx);
  const addr = !contact ? "" : !dots ? ctx.contact(contact) : String(contact).replace(/([@/,.])(?=\S)/g, "$1\u0001").split("\u0001")
    .map((seg) => seg.split(/ (?=\S)/).map((w) => `<span style="white-space:nowrap">${ctx.esc(w)}</span>`).join(" ")).join("<wbr>");
  const contactCard = (cls) => card(`<p class="cz-contact" style="font-size:${px(cz)}">${addr}</p>`, { ctx, r, stock: "kraft", rot: tilt(r, 1.6), tape: "corners", cls });
  // the right column: an ornament collage (halftone band, kraft scrap, tape), or the contact card under the band
  let right = halftoneBand({ width: side, height: 220, ink: d.halftone.ink, offset: d.halftone.offset, cell: 15, dir: closing ? "left" : "right", seed: hash(`${ctx.deck.title}h${ctx.index}`), cls: "flow" });
  if (place === "side") {
    right += contactCard("cz-contactcard");
  } else {
    right += `<div class="cz-collage">${kraftScrap({ width: side - 120, height: 250, color: d.scrap, torn: [false, true, true, false], rot: 3 + tilt(r, 1.5), x: 40, y: 10, seed: hash(`${ctx.deck.title}s`), dark: d.dark })}` +
      washiTape({ width: 260, height: 38, color: d.washi[0].base, ink: d.washi[0].ink, pattern: "stripe", x: 10, y: 0, rot: -6, seed: ctx.index + 3, dark: d.dark }) +
      maskingTape({ width: 170, height: 48, color: d.tape, x: side - 220, y: 220, rot: 18, seed: ctx.index + 5, dark: d.dark }) + `</div>`;
  }
  const wide = place === "wide" ? contactCard("cz-contactcard cz-contactwide") : "";
  const top = tornStrip({ width: 1920, depth: 30, color: d.paper, seed: hash(`${ctx.deck.title}t`), dark: d.dark, cls: "cz-toptear" });
  return frame(s, ctx, `<div class="cz-cover" style="grid-template-columns:minmax(0,1fr) ${side}px;gap:${gap}px"><div class="cz-cover-l">${kick}${hero}${subCard}${wide}</div><div class="cz-cover-r">${right}</div></div>`, { deco: top, cls: "is-cover" });
}

// ---------------------------------------------------------------- agenda, section, statement

function agenda(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const leftW = 500, gap = 72, rowW = W - leftW - gap;
  const H = mainH(s, ctx) - 20;
  const n = s.items.length, rowGap = 16;
  const numW = 118, innerW = rowW - numW - 2 * 34;
  const fs = pick(LADDER(sc(ctx, 56), floor(ctx, "body")), (z) => s.items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.2) + 2 * 18, 0) + (n - 1) * rowGap <= H);
  const rows = s.items.map((t, i) => `<li class="cz-strip ${i % 3 === 1 ? "cz-kraft" : i % 3 === 2 ? "cz-tint" : "cz-paper"}" style="--r:${(i % 2 ? 1 : -1) * (0.3 + r() * 0.5)}deg"><span class="cz-strip-n" style="font-size:${px(Math.max(fs * 1.4, 44))}">${String(i + 1).padStart(2, "0")}</span><p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const left = `<div class="cz-agenda-l"><h2 class="cz-h2 cz-agenda-h" style="font-size:${px(sc(ctx, 132))}">In this issue</h2>${halftoneBand({ width: leftW, height: 200, ink: d.halftone.ink, offset: d.halftone.offset, cell: 14, dir: "up", seed: ctx.index + 11, cls: "flow" })}</div>`;
  return frame(s, ctx, `<div class="cz-agenda" style="grid-template-columns:${leftW}px minmax(0,1fr);gap:${gap}px">${left}<ol class="cz-strips" style="gap:${rowGap}px;--fs:${px(fs)}">${rows}</ol></div>`);
}

function section(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const panelW = 620, gap = 88, textW = W - panelW - gap;
  const H = mainH(s, ctx) - 200; // the halftone band keeps the bottom of the text column
  const ransom = s.kicker && [...String(s.kicker)].length <= RANSOM_MAX;
  const kH = s.kicker ? (ransom ? sc(ctx, 64) + 40 : 46) : 0;
  const z = pick(LADDER(sc(ctx, 180), 64), (v) => { const n = lines(s.title, v, textW, emFor(ctx, "display")); return n <= 3 && n * v * 0.96 + kH <= H; });
  const num = s.number ? String(s.number) : String(ctx.index).padStart(2, "0");
  const nz = Math.min(sc(ctx, 380), Math.floor((panelW - 120) / (num.length * (ctx.theme.fonts.display.brand ? faceEm(ctx.theme.fonts.display, { text: num, upper: true }) : symbolWidth(num, { em: 0.56 }) / [...num].length))));
  const panel = card(`<p class="cz-secnum" style="font-size:${px(nz)}">${ctx.esc(num)}</p>`, { ctx, r, stock: "kraft", rot: -1.4 + tilt(r, 0.6), tape: "corners", cls: "cz-secpanel" });
  const kick = ransom ? ransomKicker(s, ctx, sc(ctx, 56)) : kickerP(s, ctx);
  const right = `<div class="cz-sec-r"><div>${kick}<h1 class="cz-hero" style="font-size:${px(z)}">${ctx.inline(s.title)}</h1></div>${halftoneBand({ width: textW, height: 150, ink: d.halftone.ink, offset: d.halftone.offset, cell: 13, dir: "left", seed: ctx.index + 21, cls: "flow" })}</div>`;
  const top = tornStrip({ width: 1920, depth: 30, color: d.paper, seed: hash(`${ctx.deck.title}t${ctx.index}`), dark: d.dark, cls: "cz-toptear" });
  return frame(s, ctx, `<div class="cz-section" style="grid-template-columns:${panelW}px minmax(0,1fr);gap:${gap}px">${panel}${right}</div>`, { deco: top, cls: "is-cover" });
}

function statement(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const side = 200, cw = W - side - 40, innerW = cw - 2 * 80;
  const H = mainH(s, ctx) - 50 - PAD_TOP.corners - 70 - (s.kicker ? 24 * 1.25 + 24 : 0);
  const z = pick(LADDER(sc(ctx, 116), floor(ctx, "body")), (v) => textH(ctx, s.text, v, innerW, "display", 1.02) <= H);
  const inner = `${kickerP(s, ctx, "on-card")}<p class="cz-say" style="font-size:${px(z)}">${ctx.inline(s.text)}</p>`;
  const big = card(inner, { ctx, r, stock: "paper", rot: -0.8 + tilt(r, 0.5), tape: "corners", torn: true, cls: "cz-bigcard" });
  const band = halftoneBand({ width: side, height: 420, ink: d.halftone.ink, offset: d.halftone.offset, cell: 13, dir: "up", seed: ctx.index + 31, cls: "flow" });
  return frame(s, ctx, `<div class="cz-statement" style="grid-template-columns:minmax(0,1fr) ${side}px">${big}<div class="cz-side">${band}</div></div>`);
}

// ---------------------------------------------------------------- lists

function bullets(s, ctx) {
  const r = R(ctx);
  const H = room(s, ctx) - 30 - 60 - 50;
  const innerW = W - 2 * 72 - 96;
  const n = s.items.length;
  const fs = pick(LADDER(sc(ctx, 52), floor(ctx, "body")), (z) => s.items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.22), 0) + (n - 1) * Math.max(16, z * 0.6) <= H);
  const items = s.items.map((t, i) => `<li${ctx.step(i + 1)}><span class="cz-chip" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span><p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
  const sheet = card(`<ul class="cz-list" style="--fs:${px(fs)}">${items}</ul>`, { ctx, r, stock: "paper", rot: -0.5 + tilt(r, 0.3), tape: "washi", torn: true, cls: "cz-sheet" });
  return frame(s, ctx, `${h2(s, ctx)}${sheet}`);
}

function comparison(s, ctx) {
  const r = R(ctx);
  const H = room(s, ctx) - 40 - PAD_TOP.masking - 40;
  const gap = 72, cw = (W - gap) / 2, innerW = cw - 2 * 48 - 52;
  const need = (z) => Math.max(...["left", "right"].map((k) => (lines(s[k].title, Math.round(z * 1.5), innerW + 52, emFor(ctx, "display")) > 3 ? Infinity : 0) + textH(ctx, s[k].title, Math.round(z * 1.5), innerW + 52, "display", 1.0) + 26 + s[k].items.reduce((a, t) => a + textH(ctx, t, z, innerW, "body", 1.24), 0) + (s[k].items.length - 1) * Math.max(14, z * 0.5)));
  const fs = pick(LADDER(sc(ctx, 48), floor(ctx, "card")), (z) => need(z) <= H);
  const side = (k, i) => {
    const c = s[k];
    const items = c.items.map((t) => `<li><span class="cz-mk" aria-hidden="true">${i ? "+" : "–"}</span><p style="font-size:${px(fs)}">${ctx.inline(t)}</p></li>`).join("");
    return card(`<h3 style="font-size:${px(Math.round(fs * 1.5))}">${ctx.inline(c.title)}</h3><ul class="cz-list cz-vs-list" style="--fs:${px(fs)}">${items}</ul>`, {
      ctx, r, stock: i ? "paper" : "kraft", rot: i ? 0.7 + r() * 0.6 : -0.9 - r() * 0.6, tape: i ? "masking" : "washi", i,
    });
  };
  return frame(s, ctx, `${h2(s, ctx)}<div class="cz-vs" style="gap:${gap}px;--fs:${px(fs)}">${side("left", 0)}${side("right", 1)}</div>`);
}

// ---------------------------------------------------------------- rows of cards

/** One card's text height: an optional mono label, the title in display caps, the body. */
function cardTextH(ctx, it, z, innerW, { label = true, tk = 1.35, body = "body", lh = 1.3 } = {}) {
  if (it.title && lines(it.title, Math.round(z * tk), innerW, emFor(ctx, "display")) > 3) return Infinity; // titles are headings: at most 3 lines
  return (label ? 24 * 1.3 + 12 : 0) + (it.title ? textH(ctx, it.title, Math.round(z * tk), innerW, "display", 1.0) + 16 : 0) + textH(ctx, it[body], z, innerW, "body", lh);
}

function columns(s, ctx) {
  const r = R(ctx);
  const n = s.items.length, gap = n >= 4 ? 40 : 56;
  const cw = (W - gap * (n - 1)) / n, padX = n >= 4 ? 30 : 42, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 34 - 40 - 36;
  const fits = (z, tk, label = true) => Math.max(...s.items.map((it, i) => PAD_TOP[TAPES[i % 2]] + cardTextH(ctx, it, z, innerW, { tk, label }))) <= H;
  const fs = pick(LADDER(sc(ctx, 60), floor(ctx, "card")), (z) => fits(z, 1.35));
  // at the floor with no room left, the small "No." labels go first, then the titles step down
  const label = fits(fs, 1.35);
  const tk = label || fits(fs, 1.35, false) ? 1.35 : Math.max(floor(ctx, "label") / fs, 1.2);
  const cards = s.items.map((it, i) => card(
    `${label ? `<p class="cz-label">No. ${i + 1}</p>` : ""}<h3 style="font-size:${px(Math.round(fs * tk))}">${ctx.inline(it.title)}</h3><p class="cz-cb" style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`,
    { ctx, r, stock: STOCKS[i % 3], rot: (i % 2 ? 1 : -1) * (0.6 + r() * 0.9), tape: TAPES[i % 2], step: ctx.step(i + 1), style: `padding-left:${padX}px;padding-right:${padX}px`, i },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="cz-row" style="gap:${gap}px;--fs:${px(fs)}">${cards}</div>`);
}

function stats(s, ctx) {
  const r = R(ctx);
  const n = s.items.length, gap = 48;
  const cw = (W - gap * (n - 1)) / n, innerW = cw - 2 * 40;
  const H = room(s, ctx) - 34 - PAD_TOP.masking - 40;
  const longest = s.items.reduce((m, it) => Math.max(m, numLen(ctx, it.value, 0.56)), 1);
  const vz = Math.min(sc(ctx, n <= 2 ? 240 : 190), Math.floor(innerW / (longest * 0.56)));
  const fs = pick(LADDER(sc(ctx, 56), floor(ctx, "body")), (z) => Math.max(...s.items.map((it) => vz * 1.0 + 28 + textH(ctx, it.label, z, innerW, "body", 1.28))) <= H);
  const cards = s.items.map((it, i) => card(
    `<p class="cz-stat" style="font-size:${px(vz)}">${ctx.esc(it.value)}</p><p class="cz-statl" style="font-size:${px(fs)}">${ctx.inline(it.label)}</p>`,
    { ctx, r, stock: STOCKS[(i + 2) % 3], rot: (i % 2 ? 1 : -1) * (0.5 + r() * 1), tape: "masking", step: ctx.step(i + 1), cls: "cz-statcard", torn: i % 2 === 0 },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="cz-row" style="gap:${gap}px;--fs:${px(fs)}">${cards}</div>`);
}

function process(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const n = s.items.length, arrowW = 88;
  const cw = (W - arrowW * (n - 1)) / n, padX = 28, innerW = cw - 2 * padX;
  const H = room(s, ctx) - 34 - PAD_TOP.washi - 36;
  const fitsP = (z, nk, tk) => Math.max(...s.items.map((it) => z * nk + 10 + cardTextH(ctx, it, z, innerW, { label: false, tk }))) <= H && s.items.every((it) => lines(it.title, Math.round(z * tk), innerW, emFor(ctx, "display")) <= 3);
  const fs = pick(LADDER(sc(ctx, 56), floor(ctx, "card")), (z) => fitsP(z, 2.2, 1.35));
  const [nk, tk] = fitsP(fs, 2.2, 1.35) ? [2.2, 1.35] : [1.6, Math.max(floor(ctx, "label") / fs, 1.2)];
  // step titles stay within three lines: a wide (brand) face may take them down to the card floor
  const tz = pick(LADDER(Math.round(fs * tk), floor(ctx, "card")), (z) => s.items.every((it) => lines(it.title, z, innerW, emFor(ctx, "display")) <= 3));
  const parts = [];
  s.items.forEach((it, i) => {
    parts.push(card(`<p class="cz-stepn" style="font-size:${px(Math.max(48, fs * nk))}">${i + 1}</p><h3 style="font-size:${px(tz)}">${ctx.inline(it.title)}</h3><p class="cz-cb" style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`, {
      ctx, r, stock: STOCKS[i % 3], rot: (i % 2 ? 1 : -1) * (0.5 + r() * 0.8), tape: "washi", step: ctx.step(i + 1), style: `padding-left:${padX}px;padding-right:${padX}px`, i,
    }));
    if (i < n - 1) parts.push(`<div class="cz-gap">${cutArrow({ width: 72, height: 48, color: d.accent, seed: hash(`${ctx.index}a${i}`), dark: d.dark, cls: "flow" })}</div>`);
  });
  const cols = Array.from({ length: n }, () => "minmax(0, 1fr)").join(` ${arrowW}px `);
  return frame(s, ctx, `${h2(s, ctx)}<div class="cz-proc" style="grid-template-columns:${cols};--fs:${px(fs)}">${parts.join("")}</div>`);
}

function timeline(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const n = s.items.length, gap = 28;
  const cw = (W - gap * (n - 1)) / n, innerW = cw - 2 * 28;
  const H = room(s, ctx) - 70 - 40 - PAD_TOP.masking - 30;
  const longWhen = Math.max(...s.items.map((it) => longestRun(it.when)));
  const wk = (z) => Math.min(1.7, (innerW * 0.92) / (longWhen * emFor(ctx, "display") * z));
  const fs = pick(LADDER(sc(ctx, 56), floor(ctx, "card")), (z) => Math.max(...s.items.map((it) => textH(ctx, it.when, z * wk(z), innerW, "display", 1.0) + 14 + textH(ctx, it.what, z, innerW, "body", 1.28))) <= H);
  const k = wk(fs);
  const tags = s.items.map((it, i) => card(`<p class="cz-when" style="font-size:${px(Math.max(fs * k, Math.min(48, fs * 1.4)))}">${ctx.esc(it.when)}</p><p class="cz-cb" style="font-size:${px(fs)}">${ctx.inline(it.what)}</p>`, {
    ctx, r, stock: STOCKS[i % 3], rot: tilt(r, 1.5), tape: "masking", step: ctx.step(i + 1), style: `padding-left:28px;padding-right:28px${i % 2 ? ";margin-top:30px" : ";margin-bottom:30px"}`,
  })).join("");
  const axis = washiTape({ width: W - 16, height: 34, color: d.washi[0].base, ink: d.washi[0].ink, pattern: "stripe", seed: ctx.index + 41, dark: d.dark, cls: "cz-axis" });
  return frame(s, ctx, `${h2(s, ctx)}<div class="cz-tl-wrap">${axis}<div class="cz-tl" style="gap:${gap}px;grid-template-columns:repeat(${n}, minmax(0,1fr));--fs:${px(fs)}">${tags}</div></div>`);
}

// ---------------------------------------------------------------- the signature: taped cards

export const TAPED_LIMITS = { min: 3, max: 5, title: 5, line: [14, 22], titleFive: 4, lineFive: [10, 16], maxTilt: 3 };

function tapedCards(s, ctx) {
  const r = R(ctx, 3);
  const at = `slide ${ctx.index}: taped-cards`;
  const L = TAPED_LIMITS;
  if (s.extra !== undefined && !Array.isArray(s.extra)) throw new DeckError(`${at}: extra must be an array of { title, body } cards`);
  const all = [...(s.items ?? []), ...(s.extra ?? [])];
  if (all.length < L.min || all.length > L.max) throw new DeckError(`${at}: ${L.min} to ${L.max} cards (items plus extra), got ${all.length}`);
  const five = all.length === 5;
  const titleMax = five ? L.titleFive : L.title;
  const lineMax = (five ? L.lineFive : L.line)[speaker(ctx) ? 0 : 1];
  all.forEach((it, j) => {
    if (!it || typeof it !== "object" || typeof it.title !== "string" || typeof it.body !== "string" || !it.title.trim() || !it.body.trim()) throw new DeckError(`${at}: card ${j + 1} needs a title and a body (its short line), both text`);
    if (words(it.title) > titleMax) throw new DeckError(`${at}: card ${j + 1} title at most ${titleMax} words with ${all.length} cards, got ${words(it.title)}`);
    if (words(it.body) > lineMax) throw new DeckError(`${at}: card ${j + 1} line at most ${lineMax} words with ${all.length} cards, got ${words(it.body)}`);
  });
  const n = all.length;
  const rows = n === 3 ? [3] : n === 4 ? [2, 2] : [3, 2];
  const two = rows.length > 1;
  if (two) s = { ...s, __h2k: 0.86 }; // two rows of cards: a slightly smaller headline leaves them the room
  const gapX = 64, gapY = 32, dropMax = two ? 4 : 24, pb = two ? 22 : 36;
  const kz = sc(ctx, 40);
  const kickH = s.kicker ? ([...String(s.kicker)].length <= RANSOM_MAX ? kz * 1.15 + 30 : 44) : 0;
  const H = (room(s, ctx, { slack: 0.985 }) - kickH - 34 - (rows.length - 1) * gapY) / rows.length - dropMax;
  const perRow = rows[0];
  const cw = (W - gapX * (perRow - 1)) / perRow;
  const padX = perRow === 3 ? 40 : 52, innerW = cw - 2 * padX;
  const longWord = Math.max(...all.map((it) => longestRun(it.title)));
  const tkAt = (z) => Math.min(two ? 1.35 : 1.6, (innerW * 0.9) / (longWord * emFor(ctx, "display") * z));
  const need = (it, i, z) => PAD_TOP[TAPES[(i + 1) % 2]] + pb + cardTextH(ctx, it, z, innerW, { tk: tkAt(z), label: !two, lh: 1.24 });
  const fs = pick(LADDER(sc(ctx, two ? 58 : 64), floor(ctx, "body")), (z) => z * tkAt(z) >= floor(ctx, "label") && all.every((it, i) => need(it, i, z) <= H));
  const tk = tkAt(fs);
  if (fs * tk < floor(ctx, "label") || all.some((it, i) => need(it, i, fs) > H)) {
    throw new DeckError(`${at}: the cards do not fit at ${floor(ctx, "body")} px; shorten the titles or lines, or use fewer cards`);
  }
  const start = Math.floor(r() * 3);
  let k = 0;
  const rowHtml = rows.map((m) => {
    const cells = [];
    for (let j = 0; j < m; j++, k++) {
      const it = all[k], i = k;
      const rot = (i % 2 ? 1 : -1) * (0.9 + r() * 1.6); // 0.9..2.5 degrees, alternating
      const drop = Math.round(r() * dropMax);
      cells.push(card(`${two ? "" : `<p class="cz-label">No. ${i + 1}</p>`}<h3 style="font-size:${px(fs * tk)}">${ctx.inline(it.title)}</h3><p class="cz-line" style="font-size:${px(fs)}">${ctx.inline(it.body)}</p>`, {
        ctx, r, stock: STOCKS[(start + i) % 3], rot, tape: TAPES[(i + 1) % 2], torn: (start + i) % 3 === 1, step: ctx.step(i + 1), i,
        style: `padding-left:${padX}px;padding-right:${padX}px;padding-bottom:${pb}px;margin-top:${drop}px;margin-bottom:${dropMax - drop}px`,
      }));
    }
    const offset = m < perRow ? `padding:0 ${Math.round((cw + gapX) / 2)}px` : "";
    return `<div class="cz-taped-row" style="grid-template-columns:repeat(${m}, minmax(0,1fr));gap:${gapX}px;${offset}">${cells.join("")}</div>`;
  }).join("");
  const kick = s.kicker && [...String(s.kicker)].length <= RANSOM_MAX ? ransomKicker(s, ctx, kz) : kickerP(s, ctx);
  return frame(s, ctx, `${kick}${h2(s, ctx)}<div class="cz-taped" style="gap:${gapY}px;--fs:${px(fs)}">${rowHtml}</div>`);
}

// ---------------------------------------------------------------- numbers and charts

function bignumber(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const cardW = 700, gap = 72, numW = W - cardW - gap;
  const chars = numLen(ctx, s.number, 0.56);
  const nz = Math.min(sc(ctx, 440), Math.floor(numW / (chars * 0.56)));
  const H = mainH(s, ctx) - 40;
  const lz = pick(LADDER(sc(ctx, 64), floor(ctx, "body")), (z) => PAD_TOP.corners + 60 + textH(ctx, s.label, z, cardW - 2 * 56, "body", 1.18) <= Math.min(H, 600));
  const left = `<div class="cz-big-l">${kickerP(s, ctx)}<p class="cz-num" style="font-size:${px(nz)}">${ctx.esc(s.number)}</p>${halftoneBand({ width: Math.min(numW, 820), height: 120, ink: d.halftone.ink, offset: d.halftone.offset, cell: 12, dir: "right", seed: ctx.index + 51, cls: "flow" })}</div>`;
  const right = card(`<p class="cz-biglabel" style="font-size:${px(lz)}">${ctx.inline(s.label)}</p>`, { ctx, r, stock: "kraft", rot: 1.2 + r(), tape: "corners", torn: true, cls: "cz-labelcard" });
  return frame(s, ctx, `<div class="cz-big" style="grid-template-columns:minmax(0,1fr) ${cardW}px;gap:${gap}px">${left}${right}</div>`);
}

function chart(kind, s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const H = room(s, ctx) - 34 - 22 - PAD_TOP.corners - 40;
  const tall = Math.max(300, Math.min(660, H - 20));
  const colors = kind === "bars"
    ? { bar: d.cardInk, highlight: d.accent, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks.paper }
    : { line: d.cardInk, dot: d.accent, axis: d.cardMuted, label: d.cardInk, value: d.cardInk, surface: d.stocks.paper };
  const svg = ctx.chart[kind](s.data, { width: 1620, height: tall, colors, unit: s.unit ?? "", font: ctx.theme.fonts.body.family, fontSize: 30, title: s.title, ...(kind === "line" ? { values: s.data.length > 6 ? "ends" : "all" } : {}) });
  const box = card(svg, { ctx, r, stock: "paper", rot: -0.4 + r() * 0.3, tape: "corners", cls: "cz-chart" });
  return frame(s, ctx, `${h2(s, ctx)}${box}`);
}

// ---------------------------------------------------------------- quote, image, team

function quote(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const side = 200, cw = W - side - 40, innerW = cw - 2 * 96;
  const qz = sc(ctx, 220);
  const H = mainH(s, ctx) - 50 - PAD_TOP.corners - 60 - qz * 0.75 - (s.who ? 70 : 0);
  const z = pick(LADDER(sc(ctx, 72), floor(ctx, "body")), (v) => textH(ctx, s.text, v, innerW, "body", 1.22) <= H);
  const who = s.who ? `<p class="cz-who">— ${ctx.esc(s.who)}</p>` : "";
  const inner = `<p class="cz-qmark" aria-hidden="true" style="font-size:${px(qz)}">“</p><blockquote style="font-size:${px(z)}">${ctx.inline(s.text)}</blockquote>${who}`;
  const band = halftoneBand({ width: side, height: 380, ink: d.halftone.ink, offset: d.halftone.offset, cell: 13, dir: "down", seed: ctx.index + 61, cls: "flow" });
  return frame(s, ctx, `<div class="cz-quote" style="grid-template-columns:minmax(0,1fr) ${side}px">${card(inner, { ctx, r, stock: "paper", rot: -0.7 + tilt(r, 0.4), tape: "corners", cls: "cz-qcard" })}<div class="cz-side top">${band}</div></div>`);
}

function image(s, ctx) {
  const d = derive(ctx.theme), r = R(ctx);
  const H = mainH(s, ctx);
  const capZ = s.caption ? pick(LADDER(sc(ctx, 40), floor(ctx, "body")), (z) => textH(ctx, s.caption, z, 1100 - 80, "body", 1.24) <= 200) : 0;
  const capH = s.caption ? textH(ctx, s.caption, capZ, 1100 - 80, "body", 1.24) + 60 + 30 : 0;
  const photoH = Math.max(380, H - capH - 34 - 30);
  const tapes = maskingTape({ width: 150, height: 44, color: d.tape, x: -50, y: 0, rot: -34, seed: ctx.index + 71, dark: d.dark }) + maskingTape({ width: 150, height: 44, color: d.tape, x: "calc(100% - 116px)", y: 0, rot: 34, seed: ctx.index + 72, dark: d.dark });
  const cap = s.caption ? card(`<p class="cz-cap" style="font-size:${px(capZ)}">${ctx.inline(s.caption)}</p>`, { ctx, r, stock: "paper", rot: 1 + r() * 0.8, tape: "none", cls: "cz-capcard" }) : "";
  return frame(s, ctx, `<div class="cz-photo"><figure class="cz-print" style="height:${px(photoH)};--r:${(-0.8 + r() * 0.4).toFixed(2)}deg">${tapes}<img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></figure>${cap}</div>`);
}

function team(s, ctx) {
  const r = R(ctx);
  const n = s.items.length;
  const perRow = n <= 3 ? n : n === 4 ? 2 : 3, rows = Math.ceil(n / perRow);
  const tall = rows === 1;
  const gx = 52, gy = 52;
  const cw = (W - gx * (perRow - 1)) / perRow;
  const H = (room(s, ctx) - 40 - (rows - 1) * gy) / rows;
  let face = tall ? Math.min(260, H * 0.42) : Math.min(190, H - PAD_TOP.masking - 50);
  const innerOf = (f) => (tall ? cw - 84 : cw - 72 - f - 32);
  // beside the portrait, a long name in a wide (brand) face may need a smaller portrait to stay in three lines
  while (!tall && face > 110 && !s.items.every((it) => lines(it.name, floor(ctx, "label"), innerOf(face), emFor(ctx, "display")) <= 3)) face -= 10;
  const innerW = innerOf(face);
  const nameMin = floor(ctx, "label"), roleMin = floor(ctx, "role");
  const fs = pick(LADDER(sc(ctx, 40), roleMin), (z) => z * 1.4 >= nameMin && s.items.every((it) => lines(it.name, z * 1.4, innerW, emFor(ctx, "display")) <= 3 && (tall ? face + 30 : 0) + PAD_TOP.masking + 40 + textH(ctx, it.name, z * 1.4, innerW, "display", 1.0) + 10 + textH(ctx, it.role, z, innerW, "body", 1.26) <= H));
  const nz = Math.max(nameMin, Math.round(fs * 1.4));
  const initials = (name) => String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const cards = s.items.map((it, i) => card(
    `${it.photo ? `<img class="cz-face" src="${ctx.img(it.photo)}" alt="" style="width:${px(face)};height:${px(face)}">` : `<span class="cz-initials" aria-hidden="true" style="width:${px(face)};height:${px(face)};font-size:${px(face * 0.42)}">${ctx.esc(initials(it.name))}</span>`}<div class="cz-who-t"><h3 style="font-size:${px(nz)}">${ctx.esc(it.name)}</h3><p class="cz-role" style="font-size:${px(fs)}">${ctx.esc(it.role)}</p></div>`,
    { ctx, r, stock: STOCKS[i % 3], rot: tilt(r, 1.4), tape: "masking", cls: tall ? "cz-person tall" : "cz-person", style: `--face:${px(face)}` },
  )).join("");
  return frame(s, ctx, `${h2(s, ctx)}<div class="cz-team" style="grid-template-columns:repeat(${perRow}, minmax(0, 1fr));grid-template-rows:repeat(${rows}, minmax(0, 1fr));gap:${gy}px ${gx}px;--name:${px(nz)};--fs:${px(fs)}">${cards}</div>`);
}

export const layouts = {
  title: (s, ctx) => cover(s, ctx),
  agenda, section, statement, bullets, columns, bignumber, stats,
  bars: (s, ctx) => chart("bars", s, ctx),
  line: (s, ctx) => chart("line", s, ctx),
  timeline, process, comparison, quote, image, team,
  closing: (s, ctx) => cover(s, ctx, { closing: true }),
  "taped-cards": tapedCards,
};
