// The CSS of campaign-placard-deck, built per theme from the derived inks (tones.mjs). Flat colour only:
// no gradients, no grain, no filters, no blurred shadows. The one hard offset under hero type is a
// text-shadow on an aria-hidden copy marked as lettered art, so the checks measure the real headline
// against it (it stays in the text-free background) and the copy is never read as a second text.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { tones, toneVars } from "./tones.mjs";
import { BRUSH, MARKS } from "./palettes.mjs";
import { setOf, weightOf } from "./fit.mjs";

const DIR = resolve(import.meta.dirname, "..");
const cache = new Map();
const b64 = (file) => { if (!cache.has(file)) cache.set(file, readFileSync(resolve(DIR, file)).toString("base64")); return cache.get(file); };

export function css(theme) {
  const t = tones(theme);
  const s = setOf(theme);
  const d = theme.fonts.display;
  const own = !d.brand && d.family === "Archivo";
  const wdth = own && s.display.wdth ? `font-variation-settings: "wdth" ${s.display.wdth};` : "";
  const sub = own && s.display.sub ? `font-variation-settings: "wdth" ${s.display.sub};` : "";
  const dw = weightOf(theme, "display");
  const track = d.brand ? 0 : s.display.track;
  // a *phrase* in display type: another ink when one reads (on the ground, and on the offset when the
  // line carries one), else a thick underline in the headline's own ink
  const em = (sel, ink) => (ink ? `${sel} { color: ${ink}; }` : `${sel} { text-decoration: underline; text-decoration-thickness: .08em; text-underline-offset: .1em; }`);
  // the marks a bundled face lacks, borrowed from Archivo for the faces this theme really uses
  const used = new Set(["Caveat Brush", ...["display", "body", "mono"].map((k) => theme.fonts[k]).filter((f) => f && !f.brand).map((f) => f.family)]);
  const marks = MARKS.filter(([fam]) => used.has(fam)).map(([fam, wt, file, range]) => `@font-face { font-family: "${fam}"; src: url(data:font/woff2;base64,${b64(file)}) format("woff2"); font-weight: ${wt}; font-style: normal; font-display: block; unicode-range: ${range}; }\n`).join("");
  return `${marks}@font-face { font-family: "${BRUSH.family}"; src: url(data:font/woff2;base64,${b64(BRUSH.file)}) format("woff2"); font-weight: ${BRUSH.weight}; font-style: normal; font-display: block; }
.deck { ${toneVars(t)}
  font-family: var(--font-body); font-weight: ${weightOf(theme, "body")}; color: var(--cp-text); -webkit-font-smoothing: antialiased; font-variant-numeric: lining-nums; }
.deck .slide { background: var(--cp-paper); color: var(--cp-text); }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck blockquote, .deck dl, .deck dt, .deck dd { margin: 0; padding: 0; font-weight: inherit; }
.deck ol, .deck ul { list-style: none; }
.deck strong { font-weight: ${weightOf(theme, "bold")}; }
.deck em { font-style: normal; }

/* grounds: the cream paper and the placard field */
.deck .cp-g { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; }
.deck .cp-g-paper { background: var(--cp-paper); color: var(--cp-text); }
.deck .cp-g-field { background: var(--cp-field); color: var(--cp-on-field); }
.deck .cp-abs { position: absolute; box-sizing: border-box; }
.deck .cp-frame { position: absolute; left: 48px; top: 48px; width: 1824px; height: 984px; box-sizing: border-box; border: 6px solid var(--cp-frame); pointer-events: none; }
.deck .cp-pf { position: absolute; box-sizing: border-box; background: var(--cp-field); color: var(--cp-on-field); }
.deck .cp-pi { position: absolute; box-sizing: border-box; background: var(--cp-text); color: var(--cp-paper); }

/* type */
.deck .cp-d { font-family: var(--font-display); font-weight: ${dw}; ${wdth} text-transform: uppercase; letter-spacing: ${track}em; font-synthesis: none; }
.deck .cp-d.cp-sub { ${sub} }
.deck .cp-d.cp-p { color: var(--cp-head); }
.deck .cp-d.cp-f { color: var(--cp-type); }
.deck .cp-d.cp-i { color: var(--cp-text); }
.deck .cp-d.cp-o { color: var(--cp-on-field); }
${em(".deck .cp-d.cp-p em", t.em)}
${em(".deck .cp-d.cp-f em", t.fieldEm)}
${em(".deck .cp-hero .cp-d.cp-p em", t.emOff)}
${em(".deck .cp-hero .cp-d.cp-f em", t.fieldEmOff)}
.deck .cp-d strong { font-weight: inherit; }
.deck .cp-hero { position: absolute; }
.deck .cp-hero > .cp-d { position: relative; }
.deck .cp-hero > .cp-copy { position: absolute; left: 0; top: 0; width: 100%; pointer-events: none; user-select: none; }
.deck .cp-copy, .deck .cp-copy * { color: transparent !important; text-decoration-color: transparent !important; }
/* in print the copy is left out and its one flat shadow goes on the headline itself, so a PDF's text
   layer holds the headline and its shadow, not a third, invisible copy */
@media print {
  .deck .cp-hero > .cp-copy { display: none; }
  .deck .cp-hero > :not(.cp-copy) { text-shadow: var(--cp-o) var(--cp-o) 0 var(--cp-oc); }
}
.deck .cp-b { line-height: 1.3; }
.deck .cp-bold { font-weight: ${weightOf(theme, "bold")}; line-height: 1.22; }
.deck .cp-soft { color: var(--cp-soft); }
.deck .cp-m { font-family: var(--font-mono); font-weight: ${s.mono.wght}; letter-spacing: ${s.mono.track}em; text-transform: uppercase; line-height: 1.2; white-space: nowrap; }
.deck .cp-brush { text-wrap: balance; font-family: "${BRUSH.family}", ${BRUSH.fallback}; font-weight: 400; text-transform: lowercase; transform-origin: 0 50%; }
.deck .cp-brush.cp-p { color: var(--cp-text); }
.deck .cp-brush.cp-f { color: var(--cp-brush); }
.deck .cp-pill { border: 4px solid currentColor; border-radius: 999px; padding: 6px 24px 8px; box-sizing: border-box; }
.deck .cp-b, .deck .cp-bold, .deck .cp-say { text-wrap: pretty; }
.deck .cp-bal { text-wrap: balance; }

/* the foot: footer at the left, the page at the right */
.deck .cp-foot { position: absolute; left: 96px; width: 1728px; top: 1012px; display: flex; justify-content: space-between; gap: 48px; font-size: 22px; color: var(--cp-soft); }
.deck .cp-g-field .cp-foot, .deck .cp-foot.cp-on-f { color: var(--cp-on-field); }
.deck .cp-note { position: absolute; line-height: 1.3; }

/* rules */
.deck .cp-rule { position: absolute; height: 6px; background: currentColor; }
.deck .cp-vrule { position: absolute; width: 6px; background: currentColor; }

/* rows: agenda, bullets, comparison */
.deck .cp-row { position: absolute; box-sizing: border-box; border-top: 6px solid currentColor; display: flex; align-items: center; }
.deck .cp-row.cp-last { border-bottom: 6px solid currentColor; }
.deck .cp-num { line-height: 1; white-space: nowrap; flex: none; }
.deck .cp-dl { justify-content: space-between; gap: 32px; }
.deck .cp-dl dt { flex: 1 1 auto; min-width: 0; }
.deck .cp-dl dd { flex: none; white-space: nowrap; line-height: 1; }
.deck .cp-or { position: absolute; display: flex; align-items: center; justify-content: center; background: var(--cp-text); color: var(--cp-paper); transform: rotate(-6deg); }

/* planks (columns), steps (process), tiles (stats) */
.deck .cp-plank, .deck .cp-step, .deck .cp-tile { position: absolute; box-sizing: border-box; display: flex; flex-direction: column; }
.deck .cp-plank .cp-n, .deck .cp-step .cp-n { line-height: .86; white-space: nowrap; }
.deck .cp-tile .cp-v { white-space: nowrap; }

/* bars */
.deck .cp-bar { position: absolute; }
.deck .cp-bar .cp-lab { display: flex; justify-content: space-between; align-items: baseline; gap: 24px; }
.deck .cp-bar .cp-lab b { white-space: nowrap; line-height: 1; }
.deck .cp-track { background: var(--cp-track); position: relative; }
.deck .cp-fill { position: absolute; left: 0; top: 0; bottom: 0; }
.deck .cp-chart { position: absolute; }
.deck .cp-chart svg { display: block; }

/* timeline */
.deck .cp-road { position: absolute; background: var(--cp-field); }
.deck .cp-stop { position: absolute; background: var(--cp-text); }
.deck .cp-when { white-space: nowrap; line-height: 1; }

/* quote, image, team */
.deck .cp-photo { position: absolute; box-sizing: border-box; border: 14px solid var(--cp-paper); background: var(--cp-paper); overflow: hidden; }
.deck .cp-photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.deck .cp-button { position: absolute; box-sizing: border-box; border-radius: 50%; border: 6px solid var(--cp-text); background: var(--cp-field); display: flex; align-items: center; justify-content: center; overflow: hidden; }
.deck .cp-button img { width: 100%; height: 100%; object-fit: cover; display: block; }
.deck .cp-button .cp-d { line-height: 1; }

/* the ribbon */
.deck .cp-ribbon { position: absolute; left: 0; width: 1920px; display: flex; align-items: center; justify-content: space-between; box-sizing: border-box; }
.deck .cp-ribbon .cp-m { flex: none; }
.deck .cp-star { flex: none; display: block; }
`;
}
