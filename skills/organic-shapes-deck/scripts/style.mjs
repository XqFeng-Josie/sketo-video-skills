// organic-shapes-deck: warm paper, grained blobs and pebbles, sprouts and pen-drawn squiggles, a friendly
// rounded display face. Adapted from the "Playful" template of beautiful-html-templates (MIT, see
// NOTICE.md) and re-implemented on the Sketo deck engine with its own shapes, palettes and layouts.
import { resolve } from "node:path";
import { PALETTES, FONTS } from "./palettes.mjs";
import { blob, ring, squiggle, underline, spark, sprout, pebbles, dots, arrow } from "./ornaments.mjs";
import { layouts } from "./layouts.mjs";
import { derive } from "./tones.mjs";
import { fromBrand } from "./brand-map.mjs";

const DIR = resolve(import.meta.dirname, "..");

function css(theme) {
  const d = derive(theme);
  const soft = theme.fonts.name === "soft" && theme.fonts.display.family === "Fraunces";
  const disp = soft ? `font-variation-settings: "SOFT" 100, "WONK" 0, "opsz" 96;` : "";
  const dw = soft ? 560 : 600, dwb = soft ? 680 : 700;
  const sh = d.dark ? "0,0,0" : "60,40,20";
  return `
.deck { --os-paper: ${d.paper}; --os-card-ink: ${d.cardInk}; --os-card-muted: ${d.cardMuted}; --os-card-accent: ${d.cardAccent};
  --os-muted: ${d.muted}; --os-accent-display: ${d.accentDisplay}; --os-line: ${d.line};
  font-family: var(--font-body); color: var(--ink); }
.deck .slide { background: var(--ground); }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
.deck strong { font-weight: 800; }
.deck em { font-style: italic; }
.deck .os-tex { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; pointer-events: none; }
.deck .os-ghost { position: absolute; pointer-events: none; }
.deck .os-ghost svg { display: block; }
.deck .os-orn { position: absolute; overflow: visible; transform-origin: 50% 50%; }
.deck .os-orn.flow { position: relative; left: auto !important; top: auto !important; flex: none; display: block; }

/* frame */
.deck .os { position: absolute; left: var(--safe-x); right: var(--safe-x); top: var(--safe-y); bottom: var(--safe-y); display: flex; flex-direction: column; }
.deck .os-main { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.deck .os-body { flex: none; margin-top: 26px; font-size: 26px; line-height: 1.36; max-width: 1500px; color: var(--ink); }
.deck .os-foot { flex: none; margin-top: 24px; display: flex; align-items: flex-end; gap: 40px; font-size: 20px; line-height: 1.3; color: var(--os-muted); font-weight: 600; }
.deck .os-fn { max-width: 1100px; font-weight: 500; }
.deck .os-deckname { font-weight: 700; letter-spacing: .02em; }
.deck .os-footer { margin-left: auto; white-space: nowrap; }
.deck .os-page { white-space: nowrap; letter-spacing: .12em; font-weight: 800; margin-left: auto; }
.deck .os-footer + .os-page { margin-left: 0; }

/* type */
.deck .os-kicker { flex: none; font-family: var(--font-body); font-weight: 800; font-size: 26px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent-text); line-height: 1.2; margin-bottom: 24px; }
.deck[data-density="reading"] .os-kicker { font-size: 24px; }
.deck .os-hero, .deck .os-h2, .deck .os-say, .deck .os-feature, .deck h3, .deck .os-stat, .deck .os-num, .deck .os-secnum, .deck .os-biglab, .deck .os-when, .deck blockquote, .deck .os-badge span, .deck .os-initials {
  font-family: var(--font-display); ${disp} }
.deck .os-hero { font-weight: ${dwb}; letter-spacing: -.03em; line-height: 1.0; color: var(--ink); text-wrap: balance; }
.deck .os-h2 { flex: none; font-weight: ${dw}; letter-spacing: -.02em; line-height: 1.06; color: var(--ink); margin-bottom: 40px; max-width: 1600px; text-wrap: balance; }
.deck h3 { font-weight: ${dw}; letter-spacing: -.015em; line-height: 1.08; margin-bottom: 12px; }
.deck .os-hero strong, .deck .os-h2 strong, .deck .os-say strong { color: var(--os-accent-display); font-weight: inherit; }

/* plates: blobs that hold text */
.deck .os-plate { position: relative; flex: none; }
.deck .os-plate > svg { position: absolute; left: 0; top: 0; }
.deck .os-in { position: absolute; overflow: hidden; display: flex; align-items: center; justify-content: center; text-align: center; color: var(--on); }
.deck .os-badge { margin-bottom: 18px; }
.deck .os-badge span { font-weight: ${dwb}; line-height: 1; letter-spacing: -.02em; color: var(--on); }

/* cards */
.deck .os-card { position: relative; isolation: isolate; overflow: hidden; color: var(--os-card-ink); padding: 44px 48px 40px; box-sizing: border-box; display: flex; flex-direction: column; min-width: 0; box-shadow: 0 14px 26px -18px rgba(${sh},${d.dark ? ".8" : ".38"}); }
.deck .os-card.os-out { overflow: visible; box-shadow: 10px 12px 0 -2px var(--ground), 10px 12px 0 1px var(--os-line); }
.deck .os-ctex { position: absolute; left: 0; top: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; opacity: ${d.dark ? ".5" : ".55"}; border-radius: inherit; }
.deck .os-ct { flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: inherit; align-items: inherit; padding-bottom: 6px; }
.deck .os-card p, .deck .os-card li { line-height: 1.3; }
.deck .os-card h3 { color: var(--os-card-ink); }

/* title */
.deck .os-cover { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: center; }
.deck .os-cover-t { align-self: center; }
.deck .os-lede { margin-top: 40px; line-height: 1.3; max-width: 960px; color: var(--ink); font-weight: 500; }
.deck .os-cluster { position: relative; height: 720px; align-self: center; }

/* closing */
.deck .os-close { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 30px; }
.deck .os-close-row { display: flex; align-items: flex-end; justify-content: center; gap: 24px; }
.deck .os-close-sub { font-size: 40px; line-height: 1.3; text-align: center; max-width: 1300px; font-weight: 500; }
.deck .os-contact { font-size: 36px; font-weight: 800; letter-spacing: .02em; color: var(--accent-text); text-align: center; overflow-wrap: anywhere; max-width: 1500px; }

/* agenda */
.deck .os-agenda { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .os-agenda-l { display: flex; flex-direction: column; align-items: flex-start; }
.deck .os-agenda-l .os-h2 { margin-bottom: 18px; }
.deck .os-agenda-sprout { margin-top: 40px; margin-left: 60px; }
.deck .os-agenda-list { display: flex; flex-direction: column; }
.deck .os-agenda-list li { display: grid; align-items: center; gap: 30px; }
.deck .os-agenda-list li .os-badge { margin: 0; }
.deck .os-agenda-list li p { line-height: 1.2; font-weight: 600; }

/* section */
.deck .os-section { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .os-secnum { font-weight: ${dwb}; line-height: .9; letter-spacing: -.04em; color: var(--on); }
.deck .os-sec-art { display: flex; justify-content: center; }
.deck .os-sec-ul { margin-top: 34px; }

/* statement */
.deck .os-state { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0,1fr) 240px; gap: 60px; align-items: center; }
.deck .os-say { font-weight: ${dw}; letter-spacing: -.02em; line-height: 1.1; color: var(--ink); text-wrap: pretty; }
.deck .os-say-ul { margin-top: 36px; }
.deck .os-st-decor { display: flex; flex-direction: column; align-items: center; gap: 46px; }

/* blob-feature */
.deck .os-featurebox { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .os-feature { font-weight: ${dw}; letter-spacing: -.02em; line-height: 1.04; text-wrap: balance; color: var(--on); }
.deck .os-feature strong { color: var(--em); font-weight: ${dwb}; }
.deck .os-feature-side { display: flex; flex-direction: column; align-items: flex-start; gap: 34px; align-self: stretch; justify-content: center; }
.deck .os-support { line-height: 1.3; font-weight: 500; color: var(--ink); }

/* lists */
.deck .os-split { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 14px; }
.deck .os-sheet { padding: 56px 64px 52px; justify-content: center; }
.deck .os-list { display: flex; flex-direction: column; }
.deck .os-list li { display: grid; align-items: start; }
.deck .os-list li p { line-height: 1.24; }
.deck .os-mark { margin-top: .18em; }
.deck .os-deco { display: flex; flex-direction: column; align-items: center; justify-content: space-around; }
.deck .os-vs { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 14px; }
.deck .os-vs .os-card { padding: 50px 56px 46px; }
.deck .os-vs h3 { margin-bottom: 26px; }
.deck .os-vs-mid { display: flex; align-items: center; justify-content: center; }

/* rows of cards */
.deck .os-row { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0,1fr); grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 14px; }
.deck .os-proc { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 14px; }
.deck .os-row .os-ct, .deck .os-proc .os-ct, .deck .os-vs .os-ct { justify-content: center; }
.deck .os-gap { display: flex; align-items: center; justify-content: center; }

/* stats */
.deck .os-stats { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .os-statcell { display: flex; flex-direction: column; align-items: center; gap: 26px; }
.deck .os-stat { font-weight: ${dwb}; letter-spacing: -.03em; line-height: 1; white-space: nowrap; color: var(--on); }
.deck .os-statlab { text-align: center; line-height: 1.26; font-weight: 600; color: var(--ink); max-width: 100%; }

/* big number */
.deck .os-big { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .os-num { font-weight: ${dwb}; letter-spacing: -.04em; line-height: .95; white-space: nowrap; color: var(--on); }
.deck .os-big-r { display: flex; flex-direction: column; align-items: flex-start; }
.deck .os-biglab { font-weight: ${dw}; line-height: 1.12; letter-spacing: -.01em; color: var(--ink); margin-bottom: 26px; }
.deck .os-big-dots { margin-top: 50px; }

/* charts */
.deck .os-chart { flex: 1; min-height: 0; padding: 40px 48px 30px; justify-content: flex-end; margin-bottom: 14px; }
.deck .os-chart .os-ct > svg { width: 100%; height: auto; display: block; }

/* timeline */
.deck .os-tl { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.deck .os-tl-row { display: grid; align-items: end; }
.deck .os-tl-what { align-items: start; }
.deck .os-tl-path { position: relative; display: block; margin: 10px 0 16px; }
.deck .os-when { font-weight: ${dwb}; line-height: 1.05; color: var(--os-accent-display); text-align: center; }
.deck .os-what { line-height: 1.28; text-align: center; color: var(--ink); font-weight: 500; }

/* quote */
.deck .os-quote { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; padding-bottom: 14px; }
.deck .os-quote .os-card { padding: 56px 110px 54px; justify-content: center; max-height: 100%; }
.deck .os-qmarks { display: flex; gap: 8px; margin-bottom: 26px; }
.deck .os-quote blockquote { font-weight: ${soft ? 480 : 500}; letter-spacing: -.015em; line-height: 1.16; }
.deck .os-who { margin-top: 32px; font-size: 34px; font-weight: 800; letter-spacing: .04em; color: var(--os-card-accent); }

/* image */
.deck .os-image { flex: 1; min-height: 0; display: grid; align-items: center; justify-content: center; }
.deck .os-photo { position: relative; }
.deck .os-photo img { display: block; object-fit: cover; position: relative; }
.deck .os-img-out { left: 0; top: 0; }
.deck .os-img-side { display: flex; flex-direction: column; align-items: flex-start; gap: 30px; justify-content: center; }
.deck .os-caption { line-height: 1.3; font-weight: 500; color: var(--ink); }

/* team */
.deck .os-team { flex: 1; min-height: 0; display: grid; align-items: center; padding-bottom: 10px; }
.deck .os-person { display: flex; align-items: center; gap: 32px; min-width: 0; }
.deck .os-person.tall { flex-direction: column; text-align: center; gap: 26px; }
.deck .os-person-t { min-width: 0; }
.deck .os-person h3 { margin-bottom: 8px; color: var(--ink); }
.deck .os-person p { line-height: 1.26; color: var(--os-muted); font-weight: 600; }
.deck .os-face { position: relative; flex: none; }
.deck .os-face img { display: block; object-fit: cover; }
.deck .os-initials { font-weight: ${dwb}; letter-spacing: -.02em; color: var(--on); line-height: 1; }
`;
}

// ornaments in contract form, for previews and other tools
const ornaments = {
  blob: (ctx) => { const d = derive(ctx.theme); return blob({ fill: ctx.theme.palette.accent, ink: d.line, seed: ctx.index, outline: true }); },
  pebbles: (ctx) => { const d = derive(ctx.theme); return pebbles({ colors: d.shapes, ink: d.line, seed: ctx.index }); },
  sprout: (ctx) => { const d = derive(ctx.theme); return sprout({ leaf: d.accent2, soil: ctx.theme.palette.accent, ink: d.line, seed: ctx.index }); },
  squiggle: (ctx) => squiggle({ color: derive(ctx.theme).line, seed: ctx.index, pair: true }),
  ring: (ctx) => ring({ color: derive(ctx.theme).line, seed: ctx.index }),
  underline: (ctx) => underline({ color: ctx.theme.palette.accent, seed: ctx.index }),
  spark: (ctx) => spark({ color: ctx.theme.palette.accent, seed: ctx.index }),
  arrow: (ctx) => arrow({ color: derive(ctx.theme).line, seed: ctx.index }),
  dots: (ctx) => { const d = derive(ctx.theme); return dots({ colors: d.shapes, ink: d.line, seed: ctx.index }); },
};

export default {
  id: "organic-shapes-deck",
  name: "Organic shapes deck",
  dir: DIR,
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "clay", fonts: "pebble" },
  safeArea: { x: 112, y: 72 },
  css,
  layouts,
  signature: { "blob-feature": { fallback: "statement" } },
  ornaments,
  brand: fromBrand,
};
