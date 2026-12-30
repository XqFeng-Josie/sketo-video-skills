// pinned-paper-deck: paper cards pinned to a flat coloured board with safety pins, pushpins, clips and
// tape, handwritten margin notes, a strong grotesk and mono labels. Adapted from the "Pin & Paper"
// template of beautiful-html-templates (MIT, see NOTICE.md) and re-implemented on the Sketo deck engine.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { contrast, liftTone } from "./sketo-lint/color.mjs";
import { PALETTES, FONTS, HANDS } from "./palettes.mjs";
import { mix, safetyPin, pushpin, paperclip, tape, handArrow, handUnderline } from "./ornaments.mjs";
import { layouts } from "./layouts.mjs";
import { derive } from "./tones.mjs";
import { fromBrand } from "./brand-map.mjs";

const DIR = resolve(import.meta.dirname, "..");

// ---------------------------------------------------------------- CSS

const b64 = new Map();
const dataFont = (file) => {
  if (!b64.has(file)) b64.set(file, readFileSync(resolve(DIR, file)).toString("base64"));
  return `url(data:font/woff2;base64,${b64.get(file)}) format("woff2")`;
};

function css(theme) {
  const d = derive(theme);
  const hand = HANDS[theme.fonts.name] ?? HANDS.field;
  const S = d.stocks;
  const sh = d.dark ? "0,0,0" : "40,28,12";
  return `
@font-face { font-family: "${hand.family}"; src: ${dataFont(hand.file)}; font-weight: ${hand.weight}; font-style: normal; font-display: block; }
.deck { --pp-paper: ${S.paper}; --pp-paper2: ${S.paper2}; --pp-paper3: ${S.paper3}; --pp-kraft: ${S.kraft};
  --pp-card-ink: ${d.cardInk}; --pp-card-muted: ${d.cardMuted}; --pp-card-accent: ${d.cardAccent}; --pp-board-muted: ${d.boardMuted};
  --pp-hand-board: ${d.handBoard}; --pp-accent-display: ${d.accentDisplay}; --pp-hand: "${hand.family}", cursive; --pp-hand-k: ${hand.size}; --pp-hand-lead: ${hand.lead ?? 0};
  --pp-shadow: 0 16px 22px -12px rgba(${sh},${d.dark ? ".72" : ".45"}); --pp-edge: rgba(${sh},${d.dark ? ".35" : ".16"});
  font-family: var(--font-body); color: var(--ink); }
.deck .slide { background: var(--ground); }
.deck .pp-tex { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; pointer-events: none; }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
.deck .pp-orn { position: absolute; transform-origin: 50% 50%; overflow: visible; }
.deck .pp-orn.flow { position: relative; left: auto !important; top: auto !important; flex: none; }

/* frame */
.deck .pp { position: absolute; left: var(--safe-x); right: var(--safe-x); top: var(--safe-y); bottom: calc(var(--safe-y) + 6px); display: flex; flex-direction: column; }
.deck .pp-top, .deck .pp-foot { display: flex; justify-content: space-between; align-items: baseline; gap: 40px; font-family: var(--font-mono); font-weight: 500; font-size: 18px; letter-spacing: .14em; text-transform: uppercase; color: var(--pp-board-muted); line-height: 1.25; }
.deck .pp-top { flex: none; margin-bottom: 34px; }
.deck .pp-brand { display: flex; align-items: center; gap: 14px; color: var(--ink); }
.deck .pp-brand svg { width: 34px; height: 14px; flex: none; }
.deck .pp-foot { flex: none; margin-top: 18px; align-items: flex-end; }
.deck .pp-fn { font-family: var(--font-body); font-size: 20px; letter-spacing: 0; text-transform: none; line-height: 1.3; max-width: 1180px; color: var(--pp-board-muted); }
.deck .pp-footer { white-space: nowrap; margin-left: auto; }
.deck .pp-main { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.deck .pp-body { flex: none; margin-top: 22px; font-size: 24px; line-height: 1.38; max-width: 1500px; color: var(--ink); }

/* type */
.deck .pp-kicker { font-family: var(--font-mono); font-weight: 500; font-size: 28px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent-text); line-height: 1.2; margin-bottom: 28px; }
.deck[data-density="reading"] .pp-kicker { font-size: 24px; }
.deck .pp-hero { font-family: var(--font-display); font-weight: 700; letter-spacing: -.04em; line-height: 1.0; color: var(--ink); text-wrap: balance; }
.deck .pp-h2 { flex: none; font-family: var(--font-display); font-weight: 700; letter-spacing: -.03em; line-height: 1.04; color: var(--ink); margin-bottom: ${theme.density === "reading" ? 31 : 37}px; max-width: 1500px; text-wrap: balance; }
.deck .pp-hand { font-family: var(--pp-hand); font-weight: 700; line-height: calc(1 + var(--pp-hand-lead)); }
.deck strong { font-weight: 700; }
.deck em { font-style: italic; }

/* cards */
.deck .pp-card { position: relative; isolation: isolate; background: var(--pp-paper); color: var(--pp-card-ink); border-radius: 3px; padding: var(--pt, 56px) 44px 28px; box-shadow: var(--pp-shadow); outline: 1px solid var(--pp-edge); outline-offset: -1px; transform: rotate(var(--r, 0deg)); box-sizing: border-box; display: flex; flex-direction: column; min-width: 0; max-height: 100%; }
/* the card's text area clips, so text that runs past its card fails the deck's clipping check (D9) in any palette */
.deck .pp-ct { flex: 1 1 auto; min-height: 0; overflow: hidden; padding: 0 4px 12px; margin: 0 -4px; /* a 4 px inset each side for hand swashes, without moving the text */ /* room for glyphs that hang below their line box */ display: flex; flex-direction: column; justify-content: inherit; align-items: inherit; text-align: inherit; }
.deck .pp-ctex { position: absolute; left: 0; top: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
.deck .pp-card.t2 { background-color: var(--pp-paper2); } .deck .pp-card.t3 { background-color: var(--pp-paper3); } .deck .pp-card.tk { background-color: var(--pp-kraft); }
.deck .pp-card .pp-label { font-family: var(--font-mono); font-weight: 500; font-size: 24px; letter-spacing: .14em; text-transform: uppercase; color: var(--pp-card-accent); line-height: 1.2; margin-bottom: 12px; }
.deck .pp-card h3 { font-family: var(--font-display); font-weight: 700; letter-spacing: -.02em; line-height: 1.06; margin-bottom: 14px; }
.deck .pp-card p, .deck .pp-card li { line-height: 1.32; }
.deck .pp-card .pp-quiet { color: var(--pp-card-muted); }
.deck .pp-card p.pp-corner { margin-top: auto; align-self: flex-end; color: var(--pp-card-accent); opacity: .9; line-height: 1.4; padding-top: 4px; }

/* title & closing: the hero on the board, a cluster of pinned items beside it */
.deck .pp-cover { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: center; }
.deck .pp-cover .pp-lede { margin-top: 36px; line-height: 1.25; max-width: 1000px; color: var(--ink); }
.deck .pp-cluster { display: flex; flex-direction: column; align-items: stretch; gap: 34px; }
.deck .pp-cluster .pp-tagcard { align-self: flex-start; padding: 48px 40px 30px; margin-left: 40px; }
.deck .pp-tag { font-family: var(--font-mono); font-weight: 500; font-size: 30px; letter-spacing: .12em; text-transform: uppercase; color: var(--pp-card-ink); line-height: 1.25; }
.deck .pp-cluster .pp-hero-card { min-height: 360px; padding-left: 52px; padding-right: 52px; padding-bottom: 52px; justify-content: center; }
.deck .pp-cluster > .pp-orn.flow { align-self: flex-end; margin-right: 20px; }
.deck .pp-cluster.loose { align-items: center; justify-content: center; gap: 40px; }
.deck .pp-cluster.loose > .pp-orn.flow { align-self: center; margin: 0; }
.deck .pp-contact { font-family: var(--font-mono); font-weight: 500; letter-spacing: .02em; line-height: 1.35; overflow-wrap: anywhere; }

/* agenda: an index card with a red header rule and blue ruled lines */
.deck .pp-agenda { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); gap: 64px; align-items: stretch; }
.deck .pp-agenda-h { align-self: start; }
.deck .pp-index { padding-left: 52px; padding-right: 52px; justify-content: center; }
.deck .pp-index .pp-redline { position: absolute; left: 0; right: 0; top: calc(var(--pt) - 6px); height: 0; border-top: 2px solid ${mix(theme.palette.accent, S.paper, 0.35)}; }
.deck .pp-index li { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: baseline; border-bottom: 1.5px solid ${mix(S.paper, "#5C7FA8", 0.32)}; }
.deck .pp-index li .pp-hand { color: var(--pp-card-accent); line-height: 1.1; }
.deck .pp-index li p { line-height: 1.2; font-weight: 500; }

/* section */
.deck .pp-section { flex: 1; display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 80px; align-items: center; }
.deck .pp-bignum { font-family: var(--pp-hand); font-weight: 700; font-size: calc(460px * var(--pp-hand-k)); line-height: .8; color: var(--pp-accent-display); }
.deck .pp-section .pp-hero { margin-bottom: 22px; }

/* statement, pinned card */
.deck .pp-state { flex: 1; display: flex; flex-direction: column; justify-content: center; max-width: 1600px; }
.deck .pp-say { font-family: var(--font-display); font-weight: 500; letter-spacing: -.025em; line-height: 1.12; color: var(--ink); text-wrap: pretty; }
.deck .pp-state .pp-underline { margin-top: 30px; }
.deck .pp-pinned { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); gap: 56px; align-items: center; padding: 10px 0 28px; }
.deck .pp-bigcard { padding: 96px 72px 72px; min-height: 66%; justify-content: center; }
.deck .pp-bigcard .pp-say { color: var(--pp-card-ink); }
.deck .pp-bigcard .pp-kicker { color: var(--pp-card-accent); }
.deck .pp-margin { display: flex; flex-direction: column; gap: 30px; }
.deck .pp-margin .pp-hand { font-size: calc(66px * var(--pp-hand-k)); color: var(--pp-hand-board); transform: rotate(-3deg); line-height: calc(1.02 + var(--pp-hand-lead)); }

/* rows of cards: they stretch over the room left */
.deck .pp-row { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); align-items: stretch; padding: 14px 0 34px; }
.deck .pp-statcard { justify-content: center; }
.deck .pp-stat { font-family: var(--font-display); font-weight: 700; letter-spacing: -.04em; line-height: 1; white-space: nowrap; }
.deck .pp-statcard .pp-underline { margin: 10px 0 22px -6px; }

/* bullets */
.deck .pp-sheet { flex: 1; min-height: 0; padding: 76px 64px 48px; justify-content: center; margin-bottom: 32px; }
.deck .pp-list { display: flex; flex-direction: column; gap: calc(var(--mk, 16px) * 1.4); }
.deck .pp-list li { display: grid; grid-template-columns: calc(var(--mk, 14px) * 3.6) minmax(0, 1fr); align-items: start; }
.deck .pp-list li p { line-height: 1.22; }
.deck .pp-mark { margin-top: .3em; width: calc(var(--mk, 14px) * 2.6); height: auto; }

/* comparison */
.deck .pp-vs { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: minmax(0, 1fr); gap: 64px; align-items: stretch; padding: 14px 0 34px; }
.deck .pp-vs .pp-card { padding-left: 48px; padding-right: 48px; }
.deck .pp-vs .pp-card h3 { margin-bottom: 26px; }

/* big number */
.deck .pp-big { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); gap: 64px; align-items: center; }
.deck .pp-num { font-family: var(--font-display); font-weight: 700; letter-spacing: -.05em; line-height: .9; color: var(--ink); white-space: nowrap; }
.deck .pp-big .pp-underline { margin-top: 18px; }
.deck .pp-labelcard { min-height: 400px; justify-content: center; padding-left: 52px; padding-right: 52px; padding-bottom: 50px; }
.deck .pp-card.pp-labelcard p { font-family: var(--font-display); font-weight: 500; line-height: 1.14; letter-spacing: -.01em; }

/* charts */
.deck .pp-chart { flex: 1; min-height: 0; padding: 54px 40px 26px; justify-content: flex-end; margin-bottom: 30px; }
.deck .pp-chart .pp-ct > svg { width: 100%; height: auto; display: block; }

/* timeline: tags hung on a thread */
.deck .pp-tl { flex: 1; min-height: 0; position: relative; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); padding-top: 48px; padding-bottom: 34px; align-items: stretch; }
.deck .pp-tl .pp-thread { position: absolute; left: -96px; top: 10px; }
.deck .pp-card p.pp-when { font-family: var(--pp-hand); font-weight: 700; color: var(--pp-card-accent); line-height: 1.1; margin-bottom: 12px; }

/* process */
.deck .pp-proc { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: stretch; padding: 14px 0 34px; }
.deck .pp-proc .pp-gap { display: flex; align-items: center; justify-content: center; }
.deck .pp-card p.pp-step-n { font-family: var(--pp-hand); font-weight: 700; line-height: 1.1; color: var(--pp-card-accent); margin-bottom: 8px; }

/* quote */
.deck .pp-quote { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
.deck .pp-quote .pp-card { min-height: 70%; max-height: 100%; padding: 60px 120px 54px; justify-content: center; }
.deck .pp-qmark { flex: none; margin: 0 0 22px; }
.deck .pp-quote blockquote { font-family: var(--font-display); font-weight: 500; letter-spacing: -.02em; line-height: 1.16; }
.deck .pp-who { margin-top: 34px; font-size: calc(56px * var(--pp-hand-k)); color: var(--pp-card-accent); }

/* image */
.deck .pp-photo { flex: 1; min-height: 0; display: flex; justify-content: center; padding-top: 22px; }
.deck .pp-print { position: relative; height: 100%; width: 1360px; max-width: 100%; display: flex; flex-direction: column; background: ${mix(S.paper, "#FFFFFF", 0.6)}; padding: 22px 22px 18px; box-sizing: border-box; box-shadow: var(--pp-shadow); transform: rotate(-.8deg); }
.deck .pp-print img { flex: 1; min-height: 0; width: 100%; object-fit: cover; display: block; }
.deck .pp-print figcaption { flex: none; padding-top: 14px; font-family: var(--pp-hand); font-weight: 700; font-size: calc(46px * var(--pp-hand-k)); line-height: 1.05; color: ${d.cardInk}; }

/* team */
.deck .pp-team { flex: 1; min-height: 0; display: grid; padding: 14px 0 34px; }
.deck .pp-person { padding: 50px 30px 32px; justify-content: center; }
.deck .pp-person .pp-ct { display: grid; grid-template-columns: var(--face) minmax(0, 1fr); gap: 30px; align-items: center; }
.deck .pp-person.tall { align-items: center; text-align: center; padding: 60px 40px 40px; }
.deck .pp-person.tall .pp-ct { display: flex; flex-direction: column; flex: 0 1 auto; gap: 30px; }
.deck .pp-person h3 { margin-bottom: 8px; }
.deck .pp-face { border-radius: 50%; object-fit: cover; display: block; flex: none; }
.deck .pp-initials { border-radius: 50%; display: flex; align-items: center; justify-content: center; flex: none; background: ${mix(S.paper, d.pin2, 0.22)}; font-family: var(--font-display); font-weight: 700; letter-spacing: -.03em; color: var(--pp-card-ink); }

/* note wall */
.deck .pp-wall { flex: 1; min-height: 0; display: grid; align-items: stretch; padding: 14px 0 34px; }
.deck .pp-wall .pp-card { padding-left: 36px; padding-right: 36px; padding-bottom: 36px; }
.deck .pp-wall .pp-card h3 { font-family: var(--pp-hand); letter-spacing: 0; line-height: 1.12; margin-bottom: 12px; }
.deck .pp-wall-note { flex: none; display: flex; align-items: flex-start; justify-content: flex-end; gap: 18px; margin: 16px 0 18px; }
.deck .pp-wall-note .pp-hand { color: var(--pp-hand-board); transform: rotate(-2deg); max-width: 1100px; flex: 0 1 auto; text-wrap: balance; }
`;
}

// ---------------------------------------------------------------- ornaments (contract form)

const ornaments = {
  "safety-pin": (ctx) => safetyPin({ metal: derive(ctx.theme).metal }),
  pushpin: (ctx) => pushpin({ color: derive(ctx.theme).pin1 }),
  paperclip: (ctx) => paperclip({ metal: derive(ctx.theme).metal }),
  tape: (ctx) => tape({ color: derive(ctx.theme).tape, seed: ctx.index }),
  "hand-arrow": (ctx) => handArrow({ color: derive(ctx.theme).handBoard, seed: ctx.index }),
  "hand-underline": (ctx) => handUnderline({ color: ctx.theme.palette.accent, seed: ctx.index }),
};

export default {
  id: "pinned-paper-deck",
  name: "Pinned paper deck",
  dir: DIR,
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "butter", fonts: "field" },
  safeArea: { x: 96, y: 56 },
  css,
  layouts,
  signature: { "note-wall": { fallback: "columns" }, "pinned-card": { fallback: "statement" } },
  ornaments,
  brand: fromBrand,
};
