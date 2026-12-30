// The CSS of studio-blocks-deck. Every selector sits under .deck (the overview and presenter copy .deck).
// Colours that depend on the palette (text on each block, the cross block, the slab shades) come from
// tones.mjs, so a brand or an accent override always keeps its text readable. Flat fills only: no
// gradients, no blur, no CSS filter.
import { tones } from "./tones.mjs";
import { DISPLAY, WIDEST } from "./palettes.mjs";

export const displayOf = (theme) => (theme.fonts?.name && DISPLAY[theme.fonts.name] && !theme.fonts.display?.field ? DISPLAY[theme.fonts.name] : WIDEST);

export function css(theme) {
  const t = tones(theme);
  const d = displayOf(theme);
  const vars = Object.keys(t.blocks).map((k) => `--k-${k}: ${t.blocks[k]}; --on-${k}: ${t.text[k]}; --sh-${k}: ${t.shade[k]};`).join(" ");
  const kinds = Object.keys(t.blocks).map((k) => `.deck .k-${k} { background: var(--k-${k}); color: var(--on-${k}); }\n.deck .sh-${k} { background: var(--sh-${k}); }`).join("\n");
  return `
.deck { ${vars} --paper-t: ${t.paper}; --lab: ${t.labelOnPaper}; --dw: ${d.weight}; --dl: ${d.light}; --dlead: ${d.lead};
  font-family: var(--font-body); color: var(--ink); -webkit-font-smoothing: antialiased; }
.deck .slide { background: var(--ground); }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
${kinds}

/* blocks: flat, hard-edged, no text; panels: blocks that hold text (plates that clip) */
.deck .blk { position: absolute; display: block; }
.deck .pl { position: absolute; box-sizing: border-box; overflow: hidden; display: flex; flex-direction: column; min-width: 0; }
.deck .free { position: absolute; box-sizing: border-box; display: flex; flex-direction: column; }
.deck .grp { display: block; }
.deck .end { justify-content: flex-end; }
.deck .between { justify-content: space-between; }
.deck .mid { justify-content: center; }
.deck .row { display: flex; align-items: baseline; gap: 22px; }
.deck .push { margin-top: auto; }

/* type */
.deck .d { font-family: var(--font-display); font-weight: var(--dw); line-height: var(--dlead); letter-spacing: -.03em; font-optical-sizing: auto; }
.deck .d em { font-style: normal; font-weight: var(--dl); }
.deck .n { font-family: var(--font-display); font-weight: var(--dw); line-height: .84; letter-spacing: -.035em; font-variant-numeric: lining-nums; white-space: nowrap; }
.deck .t { font-family: var(--font-body); font-weight: 400; line-height: 1.3; }
.deck .t em { font-style: normal; font-weight: 600; }
.deck .t strong { font-weight: 650; }
.deck .m { font-family: var(--font-mono); font-weight: 500; font-size: 24px; line-height: 1.2; text-transform: uppercase; letter-spacing: .08em; }
.deck .chip { display: inline-block; align-self: flex-start; background: var(--k-i); color: var(--on-i); padding: 7px 14px 6px; white-space: nowrap; }
.deck .lab { color: var(--lab); }
.deck .muted { color: var(--muted); }
/* **bold** on the ground or the cross block: a band of the cross colour under the words; in panels a heavy rule */
.deck strong { font-weight: inherit; text-decoration: underline; text-decoration-thickness: .1em; text-underline-offset: .12em; text-decoration-skip-ink: none; }
.deck .free strong { text-decoration: none; background: var(--k-x); color: var(--on-x); padding: 0 .08em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.deck .d strong { text-decoration-thickness: .07em; text-underline-offset: .08em; }

/* chrome: running head and page on top, footnote and footer at the foot */
.deck .sb-top, .deck .sb-foot { position: absolute; left: 72px; right: 72px; display: flex; justify-content: space-between; align-items: baseline; gap: 40px; color: var(--ink); }
.deck .sb-top { top: 52px; }
.deck .sb-foot { bottom: 46px; }
.deck .sb-run, .deck .sb-pg, .deck .sb-ft { font-family: var(--font-mono); font-weight: 500; font-size: 20px; line-height: 1.2; text-transform: uppercase; letter-spacing: .08em; white-space: nowrap; }
.deck .sb-run { overflow: hidden; text-overflow: clip; max-width: 1200px; }
.deck .sb-fn { font-family: var(--font-body); font-size: 20px; line-height: 1.25; max-width: 1180px; }
.deck .sb-body { position: absolute; left: 72px; width: 1560px; font-family: var(--font-body); font-size: 24px; line-height: 1.36; color: var(--ink); }

/* media */
.deck .ph { position: absolute; overflow: hidden; background: var(--k-i); }
.deck .ph img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.deck .face { display: block; object-fit: cover; }
.deck .orn { position: absolute; display: block; }
.deck .chart { display: block; }
`;
}
