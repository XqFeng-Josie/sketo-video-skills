// The CSS of ruled-table-deck. Every selector sits under .deck (the overview and presenter copy .deck).
// Rules: heavy (6 px ink) at the top and foot of every table, a mid rule (3 px) under column heads,
// hairlines (2 px, ink toward the ground) between rows. Sizes that depend on the text are set inline by
// the layouts; this sheet holds line heights, colours, rules and the grid.
import { tones, weightsFor } from "./palettes.mjs";

export function css(theme) {
  const t = tones(theme);
  const w = weightsFor(theme.fonts.display.family);
  return `
.deck { --rt-paper: ${t.paper}; --rt-tint: ${t.tint}; --rt-hair: ${t.hair}; --rt-acc: ${t.accentText}; --rt-acc-big: ${t.accentBig};
  --rt-acc-tint: ${t.accentTint}; --rt-acc-big-tint: ${t.accentBigTint}; --rt-muted: ${t.muted}; --rt-muted-tint: ${t.mutedTint}; --rt-muted-paper: ${t.mutedPaper};
  --rt-on-acc: ${t.onAccent}; --rt-bar: ${t.bar}; --rt-mark: ${t.mark}; --rt-dw: ${w.big}; --rt-tw: ${w.term}; --rt-track: ${w.track}em;
  font-family: var(--font-body); color: var(--ink); -webkit-font-smoothing: antialiased; font-kerning: normal; }
.deck .slide { background: var(--ground); }
:where(.deck .rt) :where(h1, h2, h3, p, ol, ul, li, figure, figcaption, blockquote, hr) { margin: 0; padding: 0; }
:where(.deck .rt) :where(ol, ul) { list-style: none; }
.deck .rt { position: absolute; inset: 0; }
.deck .rt strong { font-weight: 600; }
.deck .rt em { font-style: normal; color: var(--rt-acc); }
.deck .rt :is(.rt-h1, .rt-h2, .rt-say-t, .rt-big-l, .rt-ag-t) em { color: var(--rt-acc-big); }
.deck .rt-crop { position: absolute; }
.deck .rt-crop.tl { left: 30px; top: 30px; }
.deck .rt-crop.tr { right: 30px; top: 30px; transform: scaleX(-1); }
.deck .rt-crop.bl { left: 30px; bottom: 30px; transform: scaleY(-1); }
.deck .rt-crop.br { right: 30px; bottom: 30px; transform: scale(-1, -1); }

/* the sheet */
.deck .rt-frame { position: absolute; inset: var(--safe-y) var(--safe-x); display: flex; flex-direction: column; }
.deck .rt-run { display: flex; justify-content: space-between; gap: 48px; padding-bottom: 14px; border-bottom: 2px solid var(--rt-hair);
  font-family: var(--font-mono); font-size: 20px; line-height: 1.3; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-muted); white-space: nowrap; }
.deck .rt-run-r { color: var(--ink); }
.deck .rt-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; margin-top: calc(40px * var(--scale)); }
.deck .rt-main > * { flex: none; }
.deck .rt-main > .rt-fill { flex: 1 1 auto; min-height: 0; }
.deck .rt-body { margin-top: calc(22px * var(--scale)); max-width: 1500px; font-size: 24px; line-height: 1.42; color: var(--ink); }
.deck .rt-fn { margin-top: calc(18px * var(--scale)); max-width: 1500px; font-size: 20px; line-height: 1.35; color: var(--rt-muted); }
.deck .rt-foot { margin-top: calc(28px * var(--scale)); display: flex; justify-content: space-between; align-items: baseline; gap: 48px; padding-top: 14px; border-top: 2px solid var(--rt-hair);
  font-family: var(--font-mono); font-size: 20px; line-height: 1.3; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-muted); }
.deck .rt-foot-l { min-width: 0; }
.deck .rt-pg { white-space: nowrap; color: var(--ink); font-variant-numeric: tabular-nums; }

/* rules and type */
.deck .rt-heavy { border: 0; height: 6px; background: var(--ink); flex: none; }
.deck .rt-hair { border: 0; height: 2px; background: var(--rt-hair); flex: none; }
.deck .rt-head { display: flex; flex-direction: column; margin-bottom: calc(34px * var(--scale)); }
.deck .rt-kicker { font-family: var(--font-mono); font-size: 24px; line-height: 1.25; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-acc); margin-bottom: 14px; }
.deck .rt-h1, .deck .rt-h2, .deck .rt-say-t, .deck .rt-big-n, .deck .rt-big-l, .deck .rt-sec-n, .deck .rt-stat-v, .deck .rt-ag-t, .deck .rt-ag-n, .deck .rt-step-n, .deck .rt-tl-w, .deck .rt-br-v, .deck .rt-ix-no {
  font-family: var(--font-display); font-weight: var(--rt-dw); letter-spacing: var(--rt-track); font-variant-numeric: lining-nums; }
.deck .rt-cell-h, .deck .rt-ix-t, .deck .rt-cmp-head .rt-cmp-c, .deck .rt-name { font-family: var(--font-display); font-weight: var(--rt-tw); letter-spacing: calc(var(--rt-track) / 2); }
.deck .rt-h1 { line-height: 1.08; text-wrap: balance; } /* descenders clear the next line's capitals (D11) */
.deck .rt-h2 { line-height: 1.06; text-wrap: balance; }
.deck .acc { color: var(--rt-acc); }
.deck .acc-big { color: var(--rt-acc-big); }
.deck .mut { color: var(--rt-muted); }
.deck .rt-lede { line-height: 1.32; color: var(--ink); max-width: 1320px; }

/* cover and closing: the title stands on a heavy rule, the lede and contents under it */
.deck .rt-cover { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: flex-end; }
.deck .rt-cover .rt-kicker { margin-bottom: calc(22px * var(--scale)); }
.deck .rt-cover .rt-heavy { margin: calc(34px * var(--scale)) 0; }
.deck .rt-cover-low { display: grid; grid-template-columns: minmax(0, 1fr); gap: 72px; align-items: start; }
.deck .rt-cover-low.has-con { grid-template-columns: minmax(0, 1fr) 560px; }
.deck .rt-cover-low.has-contact { grid-template-columns: minmax(0, 900px) minmax(0, 1fr); }
.deck .rt-con-h { font-family: var(--font-mono); font-size: 24px; line-height: 1.3; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-muted); padding-bottom: 12px; border-bottom: 2px solid var(--rt-hair); }
.deck .rt-con li { display: grid; grid-template-columns: 80px minmax(0, 1fr) 90px; gap: 16px; align-items: baseline; padding: 10px 0; border-bottom: 2px solid var(--rt-hair); }
.deck .rt-con-n, .deck .rt-con-p { font-family: var(--font-mono); font-size: 24px; line-height: 1.25; }
.deck .rt-con-p { text-align: right; color: var(--rt-muted); white-space: nowrap; }
.deck .rt-con-t { line-height: 1.25; }
.deck .rt-contact-t { font-family: var(--font-mono); font-size: 28px; line-height: 1.35; color: var(--ink); overflow-wrap: anywhere; margin-top: 10px; }

/* section */
.deck .rt-sec { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: flex-end; }
.deck .rt-sec-top { display: flex; align-items: flex-end; gap: 64px; }
.deck .rt-sec-n { line-height: .9; white-space: nowrap; flex: none; }
.deck .rt-sec-t { min-width: 0; padding-bottom: .1em; }
.deck .rt-sec-t .rt-h1 { line-height: 1.02; }
.deck .rt-sec .rt-heavy { margin: calc(30px * var(--scale)) 0; }
.deck .rt-sec-meta { display: flex; justify-content: space-between; font-family: var(--font-mono); font-size: 24px; line-height: 1.25; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-muted); }

/* statement and quote: a margin column under a heavy rule */
.deck .rt-say { flex: 1 1 auto; display: flex; flex-direction: column; }
.deck .rt-say-grid { display: grid; grid-template-columns: 320px minmax(0, 1fr); gap: 64px; padding-top: calc(48px * var(--scale)); }
.deck .rt-say-aside { display: flex; flex-direction: column; align-items: flex-start; gap: 22px; }
.deck .rt-tab { display: block; width: 96px; height: 14px; background: var(--accent); }
.deck .rt-say-t { line-height: 1.14; text-wrap: pretty; }
.deck .rt-q .rt-say-t { line-height: 1.18; }
.deck .rt-q-who { margin-top: calc(26px * var(--scale)); padding-top: calc(26px * var(--scale)); border-top: 2px solid var(--rt-hair); font-family: var(--font-mono); font-size: 24px; line-height: 1.3; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-muted); }
.deck .rt-qm { display: block; }

/* ruled lists: agenda, bullets, bars */
.deck .rt-list { display: flex; flex-direction: column; border-top: 6px solid var(--ink); border-bottom: 6px solid var(--ink); }
.deck .rt-list > li { flex: 1 1 auto; display: grid; align-content: center; align-items: baseline; gap: 40px; padding: calc(14px * var(--scale)) 0; }
.deck .rt-list > li + li { border-top: 2px solid var(--rt-hair); }
.deck .rt-ag > li { grid-template-columns: 150px minmax(0, 1fr); }
.deck .rt-ag.has-p > li { grid-template-columns: 150px minmax(0, 1fr) 160px; }
.deck .rt-ag-n { line-height: 1.08; }
.deck .rt-ag-t { line-height: 1.08; text-wrap: balance; }
.deck .rt-ag-p { font-family: var(--font-mono); font-size: 24px; text-align: right; color: var(--rt-muted); }
.deck .rt-bl > li { grid-template-columns: 120px minmax(0, 1fr); gap: 32px; }
.deck .rt-bl-n { font-family: var(--font-mono); font-size: 26px; letter-spacing: .04em; }
.deck .rt-bl-t { line-height: 1.3; text-wrap: pretty; }
.deck .rt-br > li { grid-template-columns: var(--labw) minmax(0, 1fr) var(--valw); align-items: center; gap: 36px; padding: 0; }
.deck .rt-br-l { line-height: 1.15; }
.deck .rt-br-track { display: flex; align-items: center; height: 100%; border-left: 2px solid var(--ink); }
.deck .rt-br-bar { display: block; min-width: 4px; background: var(--rt-bar); }
.deck .rt-br li.is-top .rt-br-bar { background: var(--rt-mark); }
.deck .rt-br-v { line-height: 1; text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums lining-nums; }

/* ruled grid: columns, process, stats */
.deck .rt-grid { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); column-gap: var(--gap); border-top: 6px solid var(--ink); border-bottom: 6px solid var(--ink); padding: calc(30px * var(--scale)) 0; }
.deck .rt-cell { position: relative; display: flex; flex-direction: column; min-width: 0; }
.deck .rt-grid:not(.is-process) .rt-cell + .rt-cell::before { content: ""; position: absolute; left: calc(var(--gap) / -2 - 1px); top: calc(-30px * var(--scale)); bottom: calc(-30px * var(--scale)); width: 2px; background: var(--rt-hair); }
.deck .rt-cell-l { font-family: var(--font-mono); font-size: 24px; line-height: 1.25; letter-spacing: .06em; margin-bottom: calc(18px * var(--scale)); }
.deck .rt-cell-h { line-height: 1.1; }
.deck .rt-cell .rt-hair { margin: calc(20px * var(--scale)) 0; }
.deck .rt-cell-b { line-height: 1.36; color: var(--ink); }
.deck .rt-grid.is-process { border-top: 0; }
.deck .rt-step-rule { position: absolute; left: 0; right: 0; top: calc(-30px * var(--scale)); height: 6px; background: var(--ink); }
.deck .rt-arrow { position: absolute; right: -52px; top: -11px; }
.deck .rt-step-n { line-height: .95; margin-bottom: calc(20px * var(--scale)); }
.deck .rt-grid.is-process .rt-cell-h { margin-top: auto; }
.deck .rt-stat-v { line-height: 1; white-space: nowrap; font-variant-numeric: tabular-nums lining-nums; }
.deck .rt-stats .rt-cell { justify-content: flex-start; }
.deck .rt-stats .rt-cell-b { margin-top: auto; }
.deck .rt-stats .rt-hair { margin-top: auto; }

/* charts */
.deck .rt-chart { border-top: 6px solid var(--ink); padding-top: 24px; display: flex; align-items: flex-end; }
.deck .rt-chart svg { display: block; width: 100%; height: auto; overflow: visible; }

/* timeline: dates over a heavy rule with ticks, the events under it */
.deck .rt-tl { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); grid-template-rows: auto auto auto; align-content: center; }
.deck .rt-tl li { display: grid; grid-row: span 3; grid-template-rows: subgrid; min-width: 0; }
.deck .rt-tl-w { align-self: end; line-height: 1.04; padding: 0 40px calc(24px * var(--scale)) 0; }
.deck .rt-tl-r { position: relative; display: block; height: 6px; background: var(--ink); }
.deck .rt-tl-r i { position: absolute; left: 0; top: -14px; width: 6px; height: 34px; background: var(--accent); }
.deck .rt-tl-t { align-self: start; line-height: 1.34; padding: calc(28px * var(--scale)) 40px 0 0; }

/* comparison: a two-column ruled table, the chosen side on a tint */
.deck .rt-cmp { display: flex; flex-direction: column; border-top: 6px solid var(--ink); border-bottom: 6px solid var(--ink); }
.deck .rt-cmp-row { display: grid; grid-template-columns: 1fr 1fr; }
.deck .rt-cmp-head { border-bottom: 3px solid var(--ink); }
.deck .rt-cmp-head .rt-cmp-c { line-height: 1.08; padding: calc(22px * var(--scale)) var(--cpx); }
.deck .rt-cmp-rows { flex: 1 1 auto; display: flex; flex-direction: column; }
.deck .rt-cmp-rows .rt-cmp-row { flex: 1 1 auto; }
.deck .rt-cmp-rows .rt-cmp-row + .rt-cmp-row .rt-cmp-c { border-top: 2px solid var(--rt-hair); }
.deck .rt-cmp-c { display: flex; align-items: baseline; gap: 16px; padding: var(--cpy) var(--cpx); line-height: 1.32; min-width: 0; }
.deck .rt-cmp-rows .rt-cmp-c { align-items: center; }
.deck .rt-cmp-c.is-pick { background: var(--rt-tint); --rt-acc: var(--rt-acc-tint); --rt-acc-big: var(--rt-acc-big-tint); }
.deck .rt-cmp-head .rt-cmp-c.is-pick.acc { color: var(--rt-acc-tint); }
.deck .rt-cmp-head .rt-cmp-c.is-pick.acc-big { color: var(--rt-acc-big-tint); }
.deck .rt-cmp-k { flex: none; width: 28px; font-family: var(--font-mono); font-size: 30px; line-height: 1; }
.deck .rt-cmp-k.mut { color: var(--rt-muted); }

/* image: a plate with its caption in the margin */
.deck .rt-img { display: grid; grid-template-columns: minmax(0, 1fr); gap: 56px; }
.deck .rt-img.has-cap { grid-template-columns: minmax(0, 1fr) 480px; }
.deck .rt-img-f { position: relative; min-height: 0; border: 2px solid var(--ink); background: var(--rt-paper); }
.deck .rt-img-f img { position: absolute; inset: 10px; width: calc(100% - 20px); height: calc(100% - 20px); object-fit: cover; display: block; }
.deck .rt-img-cap { display: flex; flex-direction: column; }
.deck .rt-img-cap .rt-kicker { margin-bottom: calc(20px * var(--scale)); }
.deck .rt-img-cap .rt-heavy { margin-bottom: calc(24px * var(--scale)); }
.deck .rt-img-t { line-height: 1.36; }

/* team */
.deck .rt-team { display: grid; grid-template-columns: repeat(var(--c), minmax(0, 1fr)); column-gap: var(--gap); row-gap: calc(40px * var(--scale)); align-content: stretch; }
.deck .rt-person { display: flex; gap: 32px; align-items: flex-start; border-top: 6px solid var(--ink); padding-top: calc(22px * var(--scale)); min-width: 0; }
.deck .rt-team.is-stacked .rt-person { flex-direction: column; gap: calc(24px * var(--scale)); }
.deck .rt-face-w { flex: none; display: block; }
.deck .rt-face { display: block; width: 100%; height: 100%; object-fit: cover; }
.deck .rt-ini { display: grid; place-items: center; box-sizing: border-box; border: 2px solid var(--ink); background: var(--rt-tint); color: var(--rt-acc-big-tint); font-family: var(--font-display); font-weight: var(--rt-dw); letter-spacing: var(--rt-track); }
.deck .rt-name { line-height: 1.1; }
.deck .rt-role { line-height: 1.3; color: var(--rt-muted); margin-top: 10px; }

/* the big number */
.deck .rt.is-big .rt-main { justify-content: flex-end; }
.deck .rt-big { display: flex; flex-direction: column; }
.deck .rt-big .rt-kicker { margin-bottom: calc(18px * var(--scale)); }
.deck .rt-big-n { line-height: 1; padding-top: .12em; white-space: nowrap; }
.deck .rt-big .rt-heavy { margin: calc(36px * var(--scale)) 0; }
.deck .rt-big-l { line-height: 1.12; max-width: 1240px; text-wrap: balance; }

/* the index table */
.deck .rt-ix { display: flex; flex-direction: column; border-top: 6px solid var(--ink); border-bottom: 6px solid var(--ink); }
.deck .rt-ix-row { display: grid; grid-template-columns: var(--cols); column-gap: var(--gap); align-content: center; align-items: baseline; padding: var(--pady) 0; }
.deck .rt-ix-head { padding: 12px 0; border-bottom: 3px solid var(--ink); font-family: var(--font-mono); font-size: 24px; line-height: 1.3; letter-spacing: .08em; text-transform: uppercase; color: var(--rt-muted); }
.deck .rt-ix-rows { flex: 1 1 auto; display: flex; flex-direction: column; }
.deck .rt-ix-rows .rt-ix-row { flex: 1 1 auto; }
.deck .rt-ix-rows .rt-ix-row + .rt-ix-row { border-top: 2px solid var(--rt-hair); }
.deck .rt-ix-no { line-height: 1.12; white-space: nowrap; }
.deck .rt-ix-t { line-height: 1.12; }
.deck .rt-ix-d { line-height: 1.36; }
.deck .rt-ix-m { font-family: var(--font-mono); font-size: 24px; line-height: 1.3; text-align: right; color: var(--rt-muted); overflow-wrap: anywhere; }
.deck .rt-ix-row.is-mark { background: var(--rt-tint); margin: 0 -24px; padding-left: 24px; padding-right: 24px; --rt-acc: var(--rt-acc-tint); --rt-acc-big: var(--rt-acc-big-tint); }
.deck .rt-ix-row.is-mark .rt-ix-m { color: var(--rt-muted-tint); }
.deck .rt-ix-row.is-mark .acc { color: var(--rt-acc-tint); }
.deck .rt-ix-row.is-mark .acc-big { color: var(--rt-acc-big-tint); }
${/bodoni/i.test(theme.fonts.display.family) ? `/* a high-contrast Didone: below poster sizes use a text optical size, so the hairlines hold */
.deck :is(.rt-h2, .rt-ix-t, .rt-ix-no, .rt-cell-h, .rt-name, .rt-cmp-head .rt-cmp-c, .rt-ag-t, .rt-ag-n, .rt-tl-w, .rt-br-v, .rt-stat-v, .rt-step-n, .rt-say-t, .rt-big-l, .rt-ini) { font-optical-sizing: none; font-variation-settings: "opsz" 18; }
` : ""}@media (prefers-reduced-motion: reduce) { .deck .rt * { transition: none !important; animation: none !important; } }
`;
}
