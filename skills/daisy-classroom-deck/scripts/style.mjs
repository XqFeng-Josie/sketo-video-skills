// daisy-classroom-deck: a friendly classroom and workshop deck. Warm paper, paper cards with a pen edge,
// ruled lines, scalloped badges and hand-drawn daisies, wildflowers, gingham and pencil marks. Adapted
// from the "Daisy Days" template of beautiful-html-templates (MIT, see NOTICE.md) and re-implemented on
// the Sketo deck engine with its own flowers, palettes, type and layouts.
import { resolve } from "node:path";
import { PALETTES, FONTS } from "./palettes.mjs";
import { daisy, daisyStem, forgetMeNot, lavender, leaf, badge, gingham, pencilLine, doodleStar, doodleTick } from "./ornaments.mjs";
import { layouts } from "./layouts.mjs";
import { derive } from "./tones.mjs";
import { fromBrand } from "./brand-map.mjs";

const DIR = resolve(import.meta.dirname, "..");

function css(theme) {
  const d = derive(theme);
  const sh = d.dark ? "0,0,0" : "70,60,40";
  // Nunito reads light at 600; the notebook pairing sets its display type heavier
  const dw = theme.fonts.display.family === "Nunito" ? 800 : 600;
  const edge = mix2(d.line, d.paper);
  return `
.deck { --dc-paper: ${d.paper}; --dc-card-ink: ${d.cardInk}; --dc-card-muted: ${d.cardMuted}; --dc-card-accent: ${d.cardAccent};
  --dc-muted: ${d.muted}; --dc-accent-display: ${d.accentDisplay}; --dc-line: ${d.line}; --dc-rule: ${d.rule}; --dc-edge: ${edge}; --dc-hl: ${d.highlight};
  font-family: var(--font-body); color: var(--ink); }
.deck .slide { background: var(--ground); }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
.deck strong { font-weight: 700; }
.deck em { font-style: italic; }
.deck .dc-tex { position: absolute; left: 0; top: 0; pointer-events: none; }
.deck .dc-orn { position: absolute; overflow: visible; transform-origin: 50% 50%; }
.deck .dc-orn.flow { position: relative; left: auto !important; top: auto !important; flex: none; display: block; }

/* frame */
.deck .dc { position: absolute; left: var(--safe-x); right: var(--safe-x); top: var(--safe-y); bottom: var(--safe-y); display: flex; flex-direction: column; }
.deck .dc.dc-banded { top: calc(var(--safe-y) + 20px); }
.deck .dc-main { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.deck .dc-body { flex: none; margin-top: 26px; font-size: 26px; line-height: 1.38; max-width: 1500px; color: var(--ink); }
.deck .dc-foot { flex: none; margin-top: 24px; display: flex; align-items: flex-end; gap: 40px; font-size: 22px; line-height: 1.3; color: var(--dc-muted); }
.deck .dc-fn { max-width: 1100px; }
.deck .dc-deckname { font-weight: 600; }
.deck .dc-footer { margin-left: auto; white-space: nowrap; }
.deck .dc-page { white-space: nowrap; letter-spacing: .1em; font-weight: 700; margin-left: auto; }
.deck .dc-footer + .dc-page { margin-left: 0; }

/* type */
.deck .dc-kicker { flex: none; font-weight: 600; font-size: 28px; letter-spacing: .14em; text-transform: uppercase; color: var(--accent-text); line-height: 1.2; margin-bottom: 22px; }
.deck[data-density="reading"] .dc-kicker { font-size: 24px; }
.deck .dc-hero, .deck .dc-h2, .deck .dc-say, .deck h3, .deck .dc-num, .deck .dc-stat, .deck .dc-secnum, .deck .dc-bnum, .deck .dc-biglab, .deck .dc-when, .deck .dc-time, .deck .dc-what-t, .deck blockquote, .deck .dc-initials {
  font-family: var(--font-display); }
.deck .dc-hero { font-weight: ${dw}; letter-spacing: -.015em; line-height: 1.02; color: var(--ink); text-wrap: balance; }
.deck .dc-center { text-align: center; }
.deck .dc-h2 { flex: none; font-weight: ${dw}; letter-spacing: -.01em; line-height: 1.06; color: var(--ink); margin-bottom: 36px; max-width: 1500px; text-wrap: balance; }
.deck h3 { font-weight: ${dw}; line-height: 1.1; margin-bottom: 12px; }
.deck .dc-hero strong, .deck .dc-h2 strong, .deck .dc-say strong { color: var(--dc-accent-display); font-weight: inherit; }
.deck .dc-ul { margin-top: 10px; }

/* badges that hold text */
.deck .dc-badge { position: relative; flex: none; }
.deck .dc-badge > svg { position: absolute; left: 0; top: 0; }
.deck .dc-bin { position: absolute; overflow: hidden; display: flex; align-items: center; justify-content: center; text-align: center; color: var(--on); }
.deck .dc-bnum, .deck .dc-secnum, .deck .dc-initials { font-weight: 600; line-height: 1; color: var(--on); }

/* cards */
.deck .dc-card { position: relative; overflow: hidden; color: var(--dc-card-ink); padding: 44px 48px 40px; box-sizing: border-box; display: flex; flex-direction: column; min-width: 0;
  border: 2.5px solid var(--dc-edge); border-radius: 22px; box-shadow: 8px 9px 0 rgba(${sh},${d.dark ? ".45" : ".10"}); }
.deck .dc-tab { position: absolute; left: 0; right: 0; top: 0; height: 14px; }
.deck .dc-ct { flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; justify-content: center; padding-bottom: 4px; }
/* cards in a row share one top line, so badges and titles line up across the row */
.deck .dc-row .dc-ct, .deck .dc-proc .dc-ct { justify-content: flex-start; }
.deck .dc-row .dc-statcard .dc-ct { justify-content: center; }
.deck .dc-card p, .deck .dc-card li { line-height: 1.32; }
.deck .dc-card h3 { color: var(--dc-card-ink); }
.deck .dc-card .dc-badge { margin-bottom: 18px; }

/* ruled lists */
.deck .dc-ruled > li { border-bottom: 2px solid var(--dc-rule); }
.deck .dc-ruled > li:last-child { border-bottom-color: transparent; }

/* title, closing */
.deck .dc-cover { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: center; }
.deck .dc-lede { margin-top: 34px; line-height: 1.32; max-width: 980px; color: var(--ink); }
.deck .dc-cluster { position: relative; height: 760px; align-self: center; }
.deck .dc-close { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 26px; }
.deck .dc-close-row { display: flex; align-items: flex-end; justify-content: center; gap: 18px; margin-bottom: 10px; }
.deck .dc-close-sub { font-size: 40px; line-height: 1.3; text-align: center; max-width: 1300px; }
.deck .dc-contact { font-size: 36px; font-weight: 600; color: var(--accent-text); text-align: center; overflow-wrap: anywhere; max-width: 1500px; }

/* agenda */
.deck .dc-agenda { flex: 1; min-height: 0; display: grid; align-items: stretch; }
.deck .dc-agenda-l { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; }
.deck .dc-agenda-l .dc-h2 { margin-bottom: 10px; }
.deck .dc-agenda-art { display: flex; align-items: flex-end; gap: 10px; margin-top: 30px; margin-left: 30px; }
.deck .dc-agenda-list { display: flex; flex-direction: column; justify-content: space-evenly; }
.deck .dc-agenda-list li { display: grid; align-items: center; gap: 36px; flex: 1 1 0; min-height: 0; padding: 10px 0; }
.deck .dc-agenda-list li p { line-height: 1.22; }

/* section */
.deck .dc-section { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .dc-sec-art { display: flex; align-items: flex-end; justify-content: center; gap: 10px; }

/* statement */
.deck .dc-state { flex: 1; min-height: 0; display: grid; gap: 60px; align-items: center; }
.deck .dc-say { font-weight: ${dw}; line-height: 1.12; color: var(--ink); text-wrap: pretty; }
.deck .dc-st-deco { display: flex; flex-direction: column; align-items: center; gap: 30px; }

/* lists */
.deck .dc-split { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 12px; }
.deck .dc-sheet { padding: 40px 56px; }
.deck .dc-list { display: flex; flex-direction: column; }
.deck .dc-sheet .dc-list { flex: 1; justify-content: space-evenly; }
.deck .dc-list li { display: grid; align-items: center; padding: 12px 0; }
.deck .dc-sheet .dc-list li { flex: 1 1 auto; }
.deck .dc-list li p { line-height: 1.26; }
.deck .dc-deco { display: flex; flex-direction: column; align-items: center; justify-content: space-around; }
.deck .dc-vs { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 12px; }
.deck .dc-vs h3 { margin-bottom: 18px; }
.deck .dc-vs .dc-ct { justify-content: flex-start; }
.deck .dc-vs .dc-list { flex: 1; justify-content: space-evenly; }
.deck .dc-vs-mid { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 30px; }

/* rows of cards */
.deck .dc-row { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0,1fr); grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 12px; }
.deck .dc-proc { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0,1fr); align-items: stretch; padding-bottom: 12px; }
.deck .dc-gap { display: flex; align-items: center; justify-content: center; }
.deck .dc-statcard .dc-ct { align-items: center; text-align: center; }
.deck .dc-stat-top { height: 120px; display: flex; align-items: center; justify-content: center; margin-bottom: 10px; }
.deck .dc-stat { font-weight: 600; letter-spacing: -.02em; line-height: 1.05; white-space: nowrap; margin-bottom: 18px; }
.deck .dc-statlab { line-height: 1.28; color: var(--dc-card-ink); }

/* big number */
.deck .dc-big { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .dc-big-l { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; }
.deck .dc-num { font-weight: 600; letter-spacing: -.03em; line-height: .95; white-space: nowrap; color: var(--dc-accent-display); }
.deck .dc-num-ul { margin: 6px 0 30px; }
.deck .dc-biglab { font-weight: 500; line-height: 1.14; color: var(--ink); max-width: 1200px; }
.deck .dc-big-r { display: flex; align-items: flex-end; justify-content: center; gap: 6px; align-self: end; }

/* charts */
.deck .dc-chart { flex: 1; min-height: 0; padding: 36px 48px 28px; margin-bottom: 12px; }
.deck .dc-chart .dc-ct { justify-content: flex-end; }
.deck .dc-chart .dc-ct > svg { width: 100%; height: auto; display: block; }

/* timeline */
.deck .dc-tl { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.deck .dc-tl-row { display: grid; align-items: end; }
.deck .dc-tl-what { align-items: start; }
.deck .dc-when { font-weight: 600; line-height: 1.06; color: var(--dc-accent-display); text-align: center; }
.deck .dc-what { line-height: 1.3; text-align: center; color: var(--ink); }

/* schedule */
.deck .dc-plan-wrap { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; padding-bottom: 12px; }
.deck .dc-plan { flex: 1; min-height: 0; }
.deck .dc-spine { position: absolute; top: 0; bottom: 0; border-left: 3px solid; }
.deck .dc-slots { flex: 1; min-height: 0; display: flex; flex-direction: column; position: relative; }
.deck .dc-slot { flex: 1 1 0; min-height: 0; display: grid; align-items: center; column-gap: 0; border-bottom: 2px solid var(--dc-rule); padding: 6px 0; }
.deck .dc-slot:last-child { border-bottom-color: transparent; }
.deck .dc-time { font-weight: 600; line-height: 1.1; color: var(--dc-card-accent); white-space: nowrap; }
.deck .dc-sdotc { display: flex; justify-content: center; }
.deck .dc-sdot { width: 26px; height: 26px; border-radius: 50%; border: 3px solid; box-sizing: border-box; }
.deck .dc-sdot.on { width: 34px; height: 34px; }
.deck .dc-what-t { font-weight: 600; line-height: 1.1; color: var(--dc-card-ink); padding-left: 8px; }
.deck .dc-hl { background: var(--dc-hl); padding: 0 .14em; margin: 0 -.06em; border-radius: .12em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.deck .dc-note { line-height: 1.3; color: var(--dc-card-muted); padding-left: 40px; }

/* quote */
.deck .dc-quote { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; }
.deck .dc-quote .dc-card { padding: 50px 100px 56px; max-height: 100%; }
.deck .dc-q-side { display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 20px; align-self: stretch; padding-bottom: 20px; }
.deck .dc-qmark { margin-bottom: 26px; }
.deck .dc-quote blockquote { font-weight: 500; line-height: 1.18; }
.deck .dc-who { margin-top: 30px; font-size: 34px; font-weight: 600; color: var(--dc-card-accent); }

/* image */
.deck .dc-image { flex: 1; min-height: 0; display: grid; align-items: center; justify-content: center; }
.deck .dc-photo { position: relative; box-sizing: border-box; padding: 18px; border: 2.5px solid var(--dc-edge); border-radius: 10px; box-shadow: 8px 9px 0 rgba(${sh},${d.dark ? ".45" : ".10"}); }
.deck .dc-photo img { display: block; object-fit: cover; border-radius: 4px; }
.deck .dc-img-side { display: flex; flex-direction: column; align-items: flex-start; gap: 26px; justify-content: center; }
.deck .dc-caption { line-height: 1.32; color: var(--ink); }

/* team */
.deck .dc-team { flex: 1; min-height: 0; display: grid; align-items: center; align-content: center; padding-bottom: 10px; }
.deck .dc-person.tall { align-self: start; }
.deck .dc-person { display: flex; align-items: center; gap: 32px; min-width: 0; }
.deck .dc-person.tall { flex-direction: column; text-align: center; gap: 24px; }
.deck .dc-person-t { min-width: 0; }
.deck .dc-person h3 { margin-bottom: 8px; color: var(--ink); }
.deck .dc-person p { line-height: 1.28; color: var(--dc-muted); }
.deck .dc-face { flex: none; border-radius: 50%; overflow: hidden; border: 8px solid; box-sizing: border-box; }
.deck .dc-face img { display: block; width: 100%; height: 100%; object-fit: cover; }
`;
}
// the card edge: the pen line softened toward the paper
function mix2(a, b) {
  const h = (x) => [1, 3, 5].map((k) => parseInt(x.slice(k, k + 2), 16));
  const A = h(a), B = h(b);
  return "#" + A.map((v, k) => Math.round(v + (B[k] - v) * 0.45).toString(16).padStart(2, "0")).join("");
}

// ornaments in contract form, for previews and other tools
const ornaments = {
  daisy: (ctx) => { const d = derive(ctx.theme); return daisy({ petal: d.petal, centre: d.centre, line: d.line, seed: ctx.index }); },
  "daisy-stem": (ctx) => { const d = derive(ctx.theme); return daisyStem({ petal: d.petal, centre: d.centre, leafC: d.leaf, line: d.line, seed: ctx.index }); },
  "forget-me-not": (ctx) => { const d = derive(ctx.theme); return forgetMeNot({ color: d.wild, eyeC: d.centre, leafC: d.leaf, line: d.line, seed: ctx.index }); },
  lavender: (ctx) => { const d = derive(ctx.theme); return lavender({ color: d.wild2, leafC: d.leaf, line: d.line, seed: ctx.index }); },
  leaf: (ctx) => { const d = derive(ctx.theme); return leaf({ color: d.leaf, line: d.line, seed: ctx.index }); },
  badge: (ctx) => { const d = derive(ctx.theme); return badge({ color: ctx.theme.palette.accent, line: d.line, seed: ctx.index, ribbons: true, ribbonC: d.accent2 }); },
  gingham: (ctx) => { const d = derive(ctx.theme); return gingham({ color: d.gingham.check, cloth: d.gingham.cloth, line: d.line, seed: ctx.index }); },
  "pencil-line": (ctx) => pencilLine({ color: derive(ctx.theme).graphite, seed: ctx.index }),
  "doodle-star": (ctx) => { const d = derive(ctx.theme); return doodleStar({ color: d.line, fill: d.accent2, seed: ctx.index }); },
  tick: (ctx) => doodleTick({ color: ctx.theme.palette.accent, seed: ctx.index }),
};

export default {
  id: "daisy-classroom-deck",
  name: "Daisy classroom deck",
  dir: DIR,
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "buttercup", fonts: "classroom" },
  safeArea: { x: 112, y: 72 },
  css,
  layouts,
  signature: { schedule: { fallback: "timeline" } },
  ornaments,
  brand: fromBrand,
};
