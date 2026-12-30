// graph-paper-report-deck: a trend report printed in one ink on cream paper, with the 40 px graph-paper
// grid visible behind every slide and used as the layout system. A light display serif sets headlines
// and numbers, a plain grotesque the text, a typewriter mono the running heads and labels. Colour comes in
// solid ink blocks with paper type, a pale tint of the ink and 2 px outlined boxes; a highlighted phrase
// in a headline sits in an ink block. A stair-stepped scanline column is the one ornament. The signature,
// square-index, is a ranked list whose values are counted in squares on the page's own grid.
// Adapted from the "Cobalt Grid" template of beautiful-html-templates (MIT, see NOTICE.md) and
// re-implemented on the Sketo deck engine; nothing is copied.
import { resolve } from "node:path";
import { PALETTES, FONTS, SETS, PALETTE_LABELS } from "./palettes.mjs";
import { layouts } from "./layouts.mjs";
import { tones, toneVars } from "./tones.mjs";
import { fromBrand } from "./brand-map.mjs";

export { PALETTES, FONTS, SETS, PALETTE_LABELS, tones };
const DIR = resolve(import.meta.dirname, "..");

function css(theme) {
  const t = tones(theme);
  const set = SETS[theme.fonts.name] ?? SETS.report;
  const d = set.display;
  const dvs = d.opsz ? `font-variation-settings: "opsz" ${d.opsz};` : "";
  return `
.deck { ${toneVars(t)} --hl-bg: var(--gp-block); --hl-fg: var(--gp-on);
  font-family: var(--font-body); font-weight: ${set.body.wght}; -webkit-font-smoothing: antialiased; }
.deck .slide { background: var(--gp-paper); color: var(--gp-text); }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck blockquote { margin: 0; padding: 0; font-weight: inherit; }
.deck ol, .deck ul { list-style: none; }

/* the page: graph paper, the scanline column, cells */
.deck .gp-grid { position: absolute; left: 0; top: 0; }
.deck .gp-grid path { fill: none; stroke: var(--gp-text); stroke-width: 1; opacity: .12; }
.deck .gp-scan { position: absolute; }
.deck .gp-scan path { fill: none; stroke: var(--gp-block); stroke-width: 4; }
.deck .gp-cells { position: absolute; overflow: visible; }
.deck .gp-off { fill: none; stroke: var(--gp-text); stroke-width: 2; opacity: .4; }

/* running head and foot */
.deck .gp-head, .deck .gp-foot { position: absolute; left: 120px; width: 1680px; height: 40px; display: flex; justify-content: space-between; align-items: center; gap: 40px;
  font-family: var(--font-mono); font-weight: ${set.mono.wght}; letter-spacing: ${set.mono.track}em; text-transform: uppercase; white-space: nowrap; box-sizing: border-box; }
.deck .gp-head { top: 40px; border-bottom: 2px solid var(--gp-text); font-size: 24px; }
.deck .gp-foot { top: 1000px; border-top: 2px solid var(--gp-text); font-size: 22px; }
.deck .gp-mono { font-family: var(--font-mono); font-weight: ${set.mono.wght}; letter-spacing: ${set.mono.track}em; text-transform: uppercase; line-height: 1.2; white-space: nowrap; }
.deck .gp-kick { position: absolute; }
.deck .gp-note { position: absolute; line-height: 1.3; color: var(--gp-soft); }
.deck .gp-body { position: absolute; line-height: 1.3; }
.deck .gp-abs { position: absolute; }

/* type */
.deck .gp-d { font-family: var(--font-display); font-weight: ${d.wght}; ${dvs} letter-spacing: ${d.track}em; line-height: ${d.lead}; }
.deck .slide > .gp-d { position: absolute; }
.deck h1.gp-d, .deck h2.gp-d, .deck h3.gp-d { text-wrap: balance; }
.deck .gp-d strong { font-weight: ${set.strong.wght}; }
.deck .gp-w { display: inline-block; }
.deck .gp-d em { display: inline-block; font-style: normal; white-space: nowrap; background: var(--hl-bg); color: var(--hl-fg);
  padding: 0 .12em ${set.em.pb}em; line-height: ${set.em.lh}; margin-bottom: ${set.em.mb}em; letter-spacing: inherit; }
.deck em { font-style: normal; text-decoration: underline; text-decoration-thickness: .08em; text-underline-offset: .2em; }
.deck .gp-d em { text-decoration: none; }
.deck strong { font-weight: ${set.bold.wght}; }
.deck .gp-lede { position: absolute; line-height: 1.28; }
.deck .gp-lede, .deck .gp-cb, .deck .gp-what, .deck .gp-statl, .deck .gp-body, .deck .gp-list li p, .deck .gp-half li p { text-wrap: pretty; }
.deck .gp-say { text-wrap: pretty; }
.deck .gp-unit { font-size: .6em; margin: 0 .04em; }

/* blocks: ink, tint, box */
.deck .gp-ink { background: var(--gp-block); color: var(--gp-on); --hl-bg: var(--gp-on); --hl-fg: var(--gp-block); }
.deck .gp-tint { background: var(--gp-tint); color: var(--gp-text); }
.deck .gp-box { background: var(--gp-paper); color: var(--gp-text); border: 2px solid var(--gp-text); }
.deck .gp-blk, .deck .gp-card, .deck .gp-cell { position: absolute; box-sizing: border-box; display: flex; flex-direction: column; }
.deck .gp-blk { padding: 28px 32px 32px; }
.deck .gp-tag { line-height: 1.2; }
.deck .gp-num { line-height: .9; white-space: nowrap; margin-top: 14px; font-variant-numeric: lining-nums; }
.deck .gp-end { margin-top: auto; }
.deck .gp-col .gp-num + .gp-tag { margin-top: 18px; }
.deck .gp-cell + .gp-cell { border-left: 0; }
.deck .gp-celltext { margin-top: 10px; line-height: 1.15; }

/* rows: agenda, bullets */
.deck .gp-rows, .deck .gp-list { position: absolute; border-bottom: 2px solid var(--gp-text); box-sizing: border-box; }
.deck .gp-rows li, .deck .gp-list li { position: absolute; left: 0; right: 0; border-top: 2px solid var(--gp-text); box-sizing: border-box; display: flex; align-items: center; }
.deck .gp-rows li .gp-rn { width: 120px; flex: none; }
.deck .gp-list li { align-items: flex-start; }
.deck .gp-list li p { line-height: 1.3; box-sizing: border-box; }
.deck .gp-chip { flex: none; width: 80px; height: 40px; margin: 0 40px 0 0; display: flex; align-items: center; justify-content: center; align-self: center; }

/* cards */
.deck .gp-card h3 { margin: 18px 0 16px; }
.deck .gp-cb { line-height: 1.3; }
.deck .gp-step { width: 80px; height: 80px; display: flex; align-items: center; justify-content: center; flex: none; }
.deck .gp-step .gp-d { line-height: 1; }
.deck .gp-inv { background: var(--gp-on); color: var(--gp-block); }
.deck .gp-arrow { position: absolute; height: 40px; }
.deck .gp-arrow::after { content: ""; position: absolute; left: 10px; right: 10px; top: 19px; height: 2px; background: var(--gp-text); }
.deck .gp-val { line-height: 1; white-space: nowrap; font-variant-numeric: lining-nums; }
.deck .gp-statl { line-height: 1.3; }
.deck .gp-stat .gp-val { margin-top: auto; }
.deck .gp-big { line-height: 1; white-space: nowrap; letter-spacing: -.03em; font-variant-numeric: lining-nums; }
.deck .gp-tintbox { background: var(--gp-tint); padding: 24px 32px; box-sizing: border-box; display: flex; align-items: center; }

/* charts */
.deck .gp-chart { position: absolute; }
.deck .gp-chart svg { display: block; }
.deck .gp-cuts { fill: none; stroke: var(--gp-paper); stroke-width: 4; }
.deck .gp-right { text-align: right; }

/* timeline */
.deck .gp-stop { position: absolute; }
.deck .gp-when { white-space: nowrap; display: flex; align-items: flex-end; font-variant-numeric: lining-nums; }
.deck .gp-what { line-height: 1.3; }

/* comparison */
.deck .gp-half { position: absolute; box-sizing: border-box; }
.deck .gp-half h3 { box-sizing: border-box; }
.deck .gp-half ul { position: absolute; left: 0; right: 0; top: 0; bottom: 0; }
.deck .gp-half li { position: absolute; left: 36px; right: 36px; border-top: 2px solid currentColor; box-sizing: border-box; display: flex; align-items: center; }
.deck .gp-half li p { line-height: 1.3; }

/* quote, image, team, closing */
.deck .gp-qm { align-items: center; justify-content: center; padding: 0; }
.deck .gp-qm path { fill: var(--gp-on); }
.deck .gp-q { position: absolute; text-wrap: pretty; }
.deck .gp-name { margin-top: 14px; white-space: nowrap; }
.deck .gp-who { margin-top: 8px; line-height: 1.25; color: var(--gp-soft); }
.deck .gp-photo { position: absolute; box-sizing: border-box; border: 2px solid var(--gp-text); overflow: hidden; background: var(--gp-tint); }
.deck .gp-photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.deck .gp-person { align-items: flex-start; }
.deck .gp-side { flex-direction: row; align-items: center; gap: 32px; }
.deck .gp-face { display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none; margin-bottom: 28px; }
.deck .gp-side .gp-face { margin-bottom: 0; }
.deck .gp-face img { display: block; width: 100%; height: 100%; object-fit: cover; }
.deck .gp-who-t { min-width: 0; display: flex; flex-direction: column; }
.deck .gp-person h3 { margin: 0 0 10px; line-height: ${d.lead}; }
.deck .gp-role { line-height: 1.25; color: var(--gp-soft); }
.deck .gp-contact { justify-content: center; padding: 0 40px; }
.deck .gp-contact p { white-space: nowrap; line-height: 1.2; }

/* square-index */
.deck .gp-index { position: absolute; border-bottom: 2px solid var(--gp-text); box-sizing: border-box; pointer-events: none; }
.deck .gp-irow { position: absolute; left: 120px; border-top: 2px solid var(--gp-text); box-sizing: border-box; display: flex; align-items: center; }
.deck .gp-irow .gp-rn { width: 80px; flex: none; align-self: center; }
.deck .gp-hirow .gp-ilab .gp-d { font-weight: ${set.strong.wght}; }
.deck .gp-ilab { display: flex; flex-direction: column; justify-content: center; }
.deck .gp-ilab .gp-d { line-height: ${d.lead}; }
/* display type set small (row and card titles, names) a touch heavier, so its hairlines hold */
.deck .gp-ilab .gp-d, .deck .gp-card h3, .deck .gp-half h3, .deck .gp-name { font-weight: ${Math.min(d.wght + 60, 420)}; }
.deck .gp-inote { margin-top: 2px; line-height: 1.15; color: var(--gp-soft); }
.deck .gp-ival { position: absolute; white-space: nowrap; font-variant-numeric: lining-nums; }
`;
}

export default {
  id: "graph-paper-report-deck",
  name: "Graph-paper report deck",
  dir: DIR,
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "pine", fonts: "report" },
  safeArea: { x: 96, y: 32 },
  css,
  layouts,
  signature: { "square-index": { fallback: "bars" } },
  brand: fromBrand,
};
