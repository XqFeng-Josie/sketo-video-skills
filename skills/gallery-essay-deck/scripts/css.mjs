// The CSS of gallery-essay-deck, built per theme from the derived tones (tones.mjs). One flat field, no
// gradients, filters, shadows, panels or rounded corners; the only structure is 2 px hairlines. The
// display face is a real italic file (font-synthesis is off, so nothing is ever slanted by the browser;
// a brand display face is set upright, as it is drawn).
import { tones } from "./tones.mjs";
import { LH, MONO_TRACK, FIG_TRACK, DISPLAY_OPSZ, BODY_OPSZ, displayWeight } from "./fit.mjs";

export function css(theme) {
  const t = tones(theme);
  const lh = (min = 0) => +LH(theme, min).toFixed(3);
  const d = theme.fonts.display;
  const dw = displayWeight(theme);
  const dstyle = d.brand ? "normal" : d.style ?? "normal";
  const opsz = !d.brand && DISPLAY_OPSZ[d.family] ? `font-variation-settings: "opsz" ${DISPLAY_OPSZ[d.family]};` : "font-variation-settings: normal;";
  const b = theme.fonts.body;
  const bodyOpsz = !b.brand && BODY_OPSZ[b.family] ? `font-variation-settings: "opsz" ${BODY_OPSZ[b.family]};` : "";
  return `
.deck { --ge-ground: ${t.ground}; --ge-ink: ${t.ink}; --ge-text: ${t.text}; --ge-acc: ${t.acc}; --ge-acc-display: ${t.accDisplay};
  --ge-rule: ${t.rule}; --ge-frame: ${t.frame};
  font-family: var(--font-body); color: var(--ge-ink); font-synthesis: none; ${bodyOpsz} }
.deck .slide { background: var(--ge-ground); color: var(--ge-ink); }
.deck .slide > * { position: absolute; box-sizing: border-box; margin: 0; }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck blockquote, .deck figure { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
.deck strong { font-weight: 600; }

/* type: the italic display voice, the quiet grotesque, the typed mono */
.deck .ge-d { font-family: var(--font-display); font-weight: ${dw}; font-style: ${dstyle}; ${opsz} line-height: ${lh()}; letter-spacing: 0; color: var(--ge-ink); }
.deck .ge-d em, .deck .ge-d strong { font-style: ${dstyle}; font-weight: ${dw}; color: var(--ge-acc-display); }
.deck .ge-body, .deck .ge-sub { font-family: var(--font-body); font-weight: 400; line-height: 1.32; color: var(--ge-text); text-wrap: pretty; }
.deck .ge-sub { line-height: 1.34; color: var(--ge-ink); }
.deck .ge-body em, .deck .ge-sub em, .deck .ge-bodytext em { font-family: var(--font-display); font-style: ${dstyle}; font-weight: ${Math.max(dw, 400)}; ${opsz} }
.deck .ge-kick, .deck .ge-who, .deck .ge-contact, .deck .ge-ltype, .deck .ge-lname, .deck .ge-pin, .deck .ge-num { font-family: var(--font-mono); font-weight: 400; letter-spacing: ${MONO_TRACK}em; }
.deck .ge-kick { line-height: 1.3; color: var(--ge-acc); }
.deck .ge-accent { color: var(--ge-acc-display); }
.deck .ge-accent-sm { color: var(--ge-acc); }
.deck .ge-numeral { color: var(--ge-acc-display); white-space: nowrap; }
.deck .ge-numeral.ge-numeral-sm { color: var(--ge-acc); }

/* hairlines */
.deck .ge-rule { height: 0; border-top: 2px solid var(--ge-rule); }
.deck .ge-vrule { width: 0; border-left: 2px solid var(--ge-rule); }
.deck .ge-topline { border-top: 2px solid var(--ge-rule); }
.deck .ge-frame { border: 2px solid var(--ge-frame); }

/* the pin note and the page number */
.deck .ge-pin { line-height: 1.35; color: var(--ge-acc); display: flex; flex-direction: column; }
.deck .ge-num { line-height: 1.35; color: var(--ge-acc); text-align: right; }
.deck .ge-notes { display: flex; flex-direction: column; gap: 12px; }
.deck .ge-bodytext { font-size: 24px; line-height: 1.4; color: var(--ge-ink); }
.deck .ge-fn { font-size: 22px; line-height: 1.32; color: var(--ge-text); }

/* heads, heroes, statements and quotes */
.deck .ge-h2, .deck .ge-hero { text-wrap: balance; }
.deck .ge-say { text-wrap: pretty; }
.deck .ge-qmark { line-height: 1; text-align: center; overflow: visible; }
.deck .ge-who { line-height: 1.3; color: var(--ge-acc); }
.deck .ge-contact { line-height: 1.34; color: var(--ge-acc); }
.deck .ge-big { white-space: nowrap; line-height: 1; }
.deck .ge-big:not(.ge-accent) { letter-spacing: ${FIG_TRACK}em; }

/* ruled rows: agenda and bullets */
.deck .ge-rows { display: flex; flex-direction: column; }
.deck .ge-rows > li { flex: 1 1 auto; display: grid; align-items: center; border-top: 2px solid var(--ge-rule); }
.deck .ge-rows > li:last-child { border-bottom: 2px solid var(--ge-rule); }
.deck .ge-rows p { min-width: 0; }
.deck .ge-bul > li { align-items: baseline; }

/* columns, process, stats, timeline */
.deck .ge-grid { display: grid; }
.deck .ge-col { min-width: 0; display: flex; flex-direction: column; }
.deck .ge-topline > .ge-col + .ge-col { border-left: 2px solid var(--ge-rule); }
.deck .ge-stats > .ge-col:nth-child(odd) { border-left: 0; }
.deck .ge-stats > .ge-col:nth-child(even) { border-left: 2px solid var(--ge-rule); }
.deck .ge-stats > .ge-row2 { border-top: 2px solid var(--ge-rule); }
.deck .ge-col h3 { margin: 12px 0 24px; text-wrap: balance; }
/* columns and process: numeral, title and text share rows across the columns, so every text starts on one line */
.deck .ge-rows3 { grid-template-rows: auto auto 1fr; }
.deck .ge-col.ge-subgrid { display: grid; grid-row: span 3; grid-template-rows: subgrid; align-content: start; }
.deck .ge-stephead { position: relative; display: flex; align-items: center; }
.deck .ge-arrow { position: absolute; top: 50%; margin-top: -12px; overflow: visible; stroke: var(--ge-rule); }
.deck .ge-sval { white-space: nowrap; line-height: ${lh()}; letter-spacing: ${FIG_TRACK}em; }
.deck .ge-when { display: flex; align-items: flex-end; }
.deck .ge-dot { display: block; flex: none; border-radius: 50%; background: var(--ge-acc-display); }

/* comparison */
.deck .ge-vsrow { display: grid; grid-template-columns: 1fr 1fr; }
.deck .ge-side { min-width: 0; display: flex; flex-direction: column; }
.deck .ge-side + .ge-side { border-left: 2px solid var(--ge-rule); }
.deck .ge-side h3 { margin-bottom: 28px; text-wrap: balance; }
.deck .ge-vs li { border-top: 2px solid var(--ge-rule); }

/* charts */
.deck .ge-chart svg { display: block; }

/* image and team */
.deck .ge-mat { overflow: hidden; }
.deck .ge-mat img { display: block; width: 100%; height: 100%; object-fit: cover; }
.deck .ge-cap { text-wrap: pretty; }
.deck .ge-team { display: grid; }
.deck .ge-person { min-width: 0; display: flex; gap: 36px; align-items: center; }
.deck .ge-person.tall { flex-direction: column; align-items: flex-start; gap: 28px; }
.deck .ge-pt { min-width: 0; }
.deck .ge-pt h3 { margin-bottom: 10px; }
.deck .ge-role { line-height: 1.3; color: var(--ge-text); }
.deck .ge-portrait { flex: none; display: flex; align-items: center; justify-content: center; overflow: hidden; }
.deck .ge-portrait img { display: block; width: 100%; height: 100%; object-fit: cover; }

/* the wall label */
.deck .ge-object { display: flex; flex-direction: column; justify-content: center; }
.deck .ge-label { display: flex; flex-direction: column; }
.deck .ge-lname { line-height: 1.25; color: var(--ge-ink); }
.deck .ge-ltype { line-height: 1.36; color: var(--ge-ink); }
.deck .ge-lprov { color: var(--ge-acc); }
.deck .ge-lnote { color: var(--ge-ink); }
`;
}
