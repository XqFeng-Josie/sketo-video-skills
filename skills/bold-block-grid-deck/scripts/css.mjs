// The CSS of bold-block-grid-deck. Every selector sits under .deck (the overview and presenter copy .deck).
// Colours that depend on the palette (text on the ink panels and on the field, small accent labels on
// paper) are worked out here so a brand or an accent override always keeps its text readable.
import { contrast, liftTone } from "./sketo-lint/color.mjs";
import { DISPLAY } from "./palettes.mjs";

// The readable one of the candidates on bg: the first with 4.5:1, else the strongest.
export function onColour(bg, candidates) {
  for (const c of candidates) if (contrast(c, bg) >= 4.5) return c;
  return candidates.reduce((a, b) => (contrast(b, bg) > contrast(a, bg) ? b : a));
}

export function tones(theme) {
  const p = theme.palette;
  const paper = p.paper ?? p.ground;
  const light = p.dark ? p.ink : paper, dark = p.dark ? paper : p.ink;
  const onField = onColour(p.accent, contrast(dark, p.accent) >= contrast(light, p.accent) ? [dark, light, "#FFFFFF", "#000000"] : [light, dark, "#FFFFFF", "#000000"]);
  const onInk = onColour(p.ink, [paper, p.ground, p.dark ? "#000000" : "#FFFFFF"]);
  return {
    paper,
    rule: p.dark ? p.ground : p.ink,
    onField,
    onInk,
    label: liftTone(p.accent, paper, 4.5).hex, // accent-coloured small text on a paper panel
    mutedInk: onColour(p.ink, [mix(onInk, p.ink, 0.25), onInk]), // quieter text on an ink panel
  };
}

function mix(a, b, t) {
  const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const [A, B] = [h(a), h(b)];
  return "#" + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("").toUpperCase();
}

export function css(theme) {
  const t = tones(theme);
  const d = DISPLAY[theme.fonts?.name] ?? DISPLAY.grotesk;
  const dw = theme.fonts?.display && theme.fonts.name && DISPLAY[theme.fonts.name] ? d.weight : 700;
  const swatch = contrast(theme.palette.ink, theme.palette.accent) >= 4.5 && !theme.palette.dark;
  return `
.deck { --rule: ${t.rule}; --on-field: ${t.onField}; --on-ink: ${t.onInk}; --label: ${t.label}; --muted-ink: ${t.mutedInk}; --dw: ${dw};
  font-family: var(--font-body); color: var(--ink); -webkit-font-smoothing: antialiased; }
.deck .slide { background: var(--ground); }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }

/* the frame: a block grid on thick rules, inside a passe-partout of ground */
.deck .frame { position: absolute; inset: 40px; background: var(--rule); padding: 10px; display: grid; grid-template-rows: minmax(0, 1fr) 76px; gap: 10px; }
.deck .frame.has-body { grid-template-rows: minmax(0, 1fr) 140px 76px; }
.deck .main { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); grid-template-rows: repeat(6, minmax(0, 1fr)); gap: 10px; min-height: 0; }
.deck .nest { display: grid; gap: 10px; min-height: 0; min-width: 0; }
.deck .cell { position: relative; min-width: 0; min-height: 0; overflow: hidden; padding: 28px 32px; display: flex; flex-direction: column; box-sizing: border-box; }
.deck .paper { background: var(--paper); color: var(--ink); --o1: var(--ink); --o2: var(--accent); }
.deck .ink { background: var(--ink); color: var(--on-ink); --o1: var(--accent); --o2: var(--on-ink); }
.deck .field { background: var(--accent); color: var(--on-field); --o1: var(--on-field); --o2: var(--paper); }
.deck .ground { background: var(--ground); color: var(--ink); --o1: var(--ink); --o2: var(--accent); }
.deck[data-dark] .ink { --o2: var(--ground); }
.deck .end { justify-content: flex-end; }
.deck .between { justify-content: space-between; }
.deck .center { justify-content: center; align-items: center; }
.deck .bare { padding: 0; }

/* ornaments */
.deck .orn { display: block; flex: none; }
.deck .orn .o1 { fill: var(--o1); }
.deck .orn .o2 { fill: var(--o2); }
.deck .orn.fill { position: absolute; inset: 0; width: 100%; height: 100%; }
.deck .orn.corner { position: absolute; right: 28px; top: 28px; }
.deck .orn.corner-b { position: absolute; right: 28px; bottom: 28px; }

/* type */
.deck .disp { font-family: var(--font-display); font-weight: var(--dw); text-transform: uppercase; line-height: .94; letter-spacing: -.02em; }
.deck .num { font-family: var(--font-display); font-weight: var(--dw); line-height: .86; letter-spacing: -.04em; font-variant-numeric: tabular-nums; }
.deck .say { font-family: var(--font-display); font-weight: 600; line-height: 1.12; letter-spacing: -.012em; }
.deck .txt { font-family: var(--font-body); font-weight: 400; line-height: 1.32; }
.deck .lab { font-family: var(--font-mono); font-weight: 400; font-size: 24px; line-height: 1.25; text-transform: uppercase; letter-spacing: .1em; }
.deck .paper .lab.hi { color: var(--label); }
.deck .ink .lab { color: var(--on-ink); }
.deck .muted { color: var(--muted); }
.deck .ink .muted { color: var(--muted-ink); }
.deck .field .muted { color: var(--on-field); }
.deck .gap-s { margin-top: 12px; }
.deck .gap-m { margin-top: 22px; }
.deck .push { margin-top: auto; }
/* **bold**: a field-colour swatch behind ink on paper panels when ink reads on the field colour; elsewhere
   (and on the field and ink panels) a heavy underline, so the text keeps one colour for its contrast */
.deck strong { font-weight: inherit; text-decoration: underline; text-decoration-thickness: .14em; text-underline-offset: .1em; text-decoration-skip-ink: none; text-decoration-color: var(--accent); }
.deck .field strong { text-decoration-color: currentColor; }
.deck .disp strong, .deck .disp em { text-decoration-thickness: .075em; text-underline-offset: .05em; } /* tight caps leading: keep the bar in the gap above the next line */
${swatch ? `.deck .paper strong { text-decoration: none; background: var(--accent); padding: 0 .12em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }` : ""}
.deck em { font-style: normal; text-decoration: underline; text-decoration-thickness: .09em; text-underline-offset: .12em; text-decoration-color: var(--accent); }
.deck .field em { text-decoration-color: currentColor; }

/* bottom bands: the reading body and the foot (footnote or running head, footer, page) */
.deck .band { display: grid; grid-template-columns: minmax(0, 1fr); }
.deck .band .cell { padding: 20px 32px; justify-content: center; }
.deck .band .txt { font-size: 24px; line-height: 1.38; }
.deck .foot { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; min-height: 0; }
.deck .foot .cell { padding: 12px 24px; justify-content: center; }
.deck .foot .fn { font-family: var(--font-body); font-size: 19px; line-height: 1.26; }
.deck .foot .run { font-family: var(--font-mono); font-size: 18px; line-height: 1.25; text-transform: uppercase; letter-spacing: .1em; white-space: nowrap; }
.deck .foot .pg { font-family: var(--font-mono); font-size: 22px; letter-spacing: .04em; white-space: nowrap; font-variant-numeric: tabular-nums; }

/* lists */
.deck .item { display: flex; gap: 22px; align-items: flex-start; }
.deck .item .lab { flex: none; padding-top: .3em; }
.deck .ticks li { position: relative; padding-left: 34px; }
.deck .ticks li + li { margin-top: 16px; }
.deck .ticks li > span.sq { position: absolute; left: 0; top: .42em; width: 14px; height: 14px; background: currentColor; }

/* media */
.deck .photo { background: var(--ink); }
.deck .photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.deck .face { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; }
.deck .mono-block { display: flex; align-items: flex-end; justify-content: flex-start; aspect-ratio: 1; width: 100%; padding: 14px 16px; box-sizing: border-box; }
.deck .chart { display: block; }
`;
}
