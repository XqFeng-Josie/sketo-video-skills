// sticky-note-wall-deck: a workshop wall of square sticky notes in muted yellow, pink, blue and green, on
// a whiteboard, cork, a painted wall or a felt board, with marker doodles and dot-vote stickers. Notes
// are written in a marker hand; headings are a clean sans. Adapted from the "Scatterbrain" template of
// beautiful-html-templates (MIT, see NOTICE.md) and re-implemented on the Sketo deck engine with its own
// drawings, palettes, type and layouts.
import { resolve } from "node:path";
import { PALETTES, FONTS } from "./palettes.mjs";
import { stickyNote, circle, underline, arrow, tick, star, dots, wallCss } from "./ornaments.mjs";
import { layouts } from "./layouts.mjs";
import { derive } from "./tones.mjs";
import { fromBrand } from "./brand-map.mjs";

const DIR = resolve(import.meta.dirname, "..");

// the hand's weights: Shantell Sans has a weight axis; Patrick Hand and Excalifont come in one weight
const HAND_W = { marker: [500, 700], felt: [400, 400], sketch: [400, 400] };

const wallCache = new Map();
function wall(d, p) {
  const k = `${d.wall}|${p.ground}|${p.ink}`;
  if (!wallCache.has(k)) wallCache.set(k, wallCss(d.wall, p.ground));
  return wallCache.get(k);
}

function css(theme) {
  const d = derive(theme), p = theme.palette;
  const [hw, hb] = HAND_W[theme.fonts.name] ?? [400, 400];
  const handIsOwn = theme.fonts.body.family === FONTS[theme.fonts.name]?.body.family;
  return `
.deck { --sn-ink: ${d.noteInk}; --sn-muted: ${d.noteMuted}; --sn-accent: ${d.noteAccent}; --sn-wall-ink: ${d.ink}; --sn-wall-muted: ${d.muted};
  --sn-hw: ${handIsOwn ? hw : 400}; --sn-hb: ${handIsOwn ? hb : 700};
  font-family: var(--font-body); color: var(--sn-wall-ink); }
.deck .slide { background: ${wall(d, p)}; }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
.deck em { font-style: italic; }
.deck .sn-orn { position: absolute; overflow: visible; transform-origin: 50% 50%; }
.deck .sn-orn.flow { position: relative; left: auto !important; top: auto !important; flex: none; display: block; }

/* frame */
.deck .sn { position: absolute; left: var(--safe-x); right: var(--safe-x); top: var(--safe-y); bottom: var(--safe-y); display: flex; flex-direction: column; }
.deck .sn-main { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.deck .sn-body { flex: none; margin-top: 24px; font-family: var(--font-display); font-size: 26px; line-height: 1.36; max-width: 1500px; color: var(--sn-wall-ink); }
.deck .sn-foot { flex: none; margin-top: 26px; display: flex; align-items: flex-end; gap: 40px; font-family: var(--font-display); font-size: 20px; line-height: 1.3; color: var(--sn-wall-muted); font-weight: 600; }
.deck .sn-fn { max-width: 1100px; font-weight: 500; }
.deck .sn-deckname { font-weight: 700; letter-spacing: .02em; }
.deck .sn-footer { margin-left: auto; white-space: nowrap; }
.deck .sn-page { white-space: nowrap; letter-spacing: .12em; font-weight: 800; margin-left: auto; }
.deck .sn-footer + .sn-page { margin-left: 0; }

/* type */
.deck .sn-kicker { flex: none; font-family: var(--font-body); font-weight: var(--sn-hb); line-height: 1.2; color: var(--accent-text); margin-bottom: 14px; }
.deck .sn-h2, .deck .sn-hero, .deck .sn-h3, .deck .sn-num, .deck .sn-secnum, .deck .sn-stat, .deck .sn-num-big, .deck .sn-when, .deck .sn-name, .deck .sn-who, .deck .sn-contact, .deck .sn-qmark { font-family: var(--font-display); }
.deck .sn-h2 { flex: none; font-weight: 800; letter-spacing: -.02em; line-height: 1.04; color: var(--sn-wall-ink); margin-bottom: 34px; max-width: 1600px; text-wrap: balance; }
.deck .sn-hero { font-weight: 800; letter-spacing: -.025em; line-height: 1.02; text-wrap: balance; }
.deck .sn-h3 { font-weight: 800; letter-spacing: -.01em; line-height: 1.1; }
.deck .sn-hand-b { font-family: var(--font-body); font-weight: var(--sn-hb); letter-spacing: 0; }
.deck .sn-hand { font-family: var(--font-body); font-weight: var(--sn-hw); line-height: 1.18; text-wrap: pretty; }
.deck .sn-label { font-family: var(--font-body); font-weight: var(--sn-hb); line-height: 1.1; color: var(--accent-text); }
.deck .sn-wall { color: var(--sn-wall-ink); }
.deck strong { font-weight: inherit; color: var(--accent-text); }
.deck .sn-note strong { color: var(--sn-accent); }
.deck .sn-hand strong { font-weight: var(--sn-hb); }

/* notes */
.deck .sn-note { position: relative; flex: none; color: var(--sn-ink); transform-origin: 50% 40%; }
.deck .sn-note > .sn-paper { position: absolute; left: 0; top: 0; overflow: visible; }
.deck .sn-nt { position: absolute; inset: 0; box-sizing: border-box; display: flex; flex-direction: column; justify-content: flex-start; }
.deck .sn-nt.mid { justify-content: center; }
.deck .sn-nt.c { align-items: center; text-align: center; }
.deck .sn-note .sn-votes { position: absolute; }
.deck .sn-ul { margin: 6px 0 14px; }
.deck .sn-num { font-weight: 800; line-height: 1; margin-bottom: 10px; }
.deck .sn-side { display: flex; flex-direction: column; align-items: center; justify-content: space-around; align-self: stretch; }
.deck .sn-deco-row { display: flex; align-items: center; gap: 40px; margin-top: 46px; padding-left: 30px; }

/* title, closing */
.deck .sn-cover { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .sn-cover-side { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; gap: 30px; }
.deck .sn-close { flex: 1; min-height: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 30px; }
.deck .sn-close-row { display: flex; align-items: center; justify-content: center; gap: 46px; }
.deck .sn-close-sub { text-align: center; max-width: 1400px; }
.deck .sn-contact { font-size: 36px; font-weight: 800; letter-spacing: .01em; color: var(--accent-text); text-align: center; overflow-wrap: anywhere; max-width: 1500px; }

/* agenda, section, statement */
.deck .sn-agenda { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .sn-agenda-l { display: flex; flex-direction: column; align-items: flex-start; }
.deck .sn-agenda-l .sn-h2 { margin-bottom: 12px; }
.deck .sn-agenda-arrow { margin-top: 60px; margin-left: 120px; }
.deck .sn-grid { display: grid; align-content: center; justify-items: center; align-items: center; }
.deck .sn-section { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .sn-secnum { font-weight: 800; line-height: .9; letter-spacing: -.04em; text-align: center; }
.deck .sn-sec-ul { margin-top: 30px; }
.deck .sn-state { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .sn-say { line-height: 1.16; }

/* lists */
.deck .sn-split { flex: 1; min-height: 0; display: grid; align-items: start; }
.deck .sn-list { display: flex; flex-direction: column; }
.deck .sn-list li { display: grid; align-items: start; }
.deck .sn-vs { flex: 1; min-height: 0; display: grid; align-items: start; }
.deck .sn-vs-mid { display: flex; align-items: center; justify-content: center; align-self: center; }

/* rows of notes */
.deck .sn-row { flex: 1; min-height: 0; display: grid; align-items: start; justify-items: center; }
.deck .sn-gap { display: flex; align-items: center; justify-content: center; align-self: center; }

/* stats, big number, charts */
.deck .sn-stats { align-items: center; }
.deck .sn-stat { font-weight: 800; letter-spacing: -.03em; line-height: 1; white-space: nowrap; }
.deck .sn-big { flex: 1; min-height: 0; display: grid; align-items: center; }
.deck .sn-num-big { font-weight: 800; letter-spacing: -.04em; line-height: .95; white-space: nowrap; }
.deck .sn-big-r { display: flex; flex-direction: column; align-items: flex-start; gap: 34px; }
.deck .sn-big-r .sn-kicker { margin-bottom: 0; }
.deck .sn-chart svg { width: 100%; height: auto; display: block; }

/* timeline */
.deck .sn-tl { flex: 1; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.deck .sn-tl .sn-row { flex: none; }
.deck .sn-tl-line { position: relative; flex: none; margin-top: 16px; }
.deck .sn-tl-dots { left: 0; top: 0; }
.deck .sn-when { font-weight: 800; line-height: 1.05; }

/* quote, image, team */
.deck .sn-quote { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
.deck .sn-qmark { font-weight: 800; line-height: 1; }
.deck .sn-who { margin-top: 30px; font-size: 32px; font-weight: 700; letter-spacing: .02em; color: var(--sn-muted); }
.deck .sn-image { flex: 1; min-height: 0; display: grid; align-items: center; justify-content: center; }
.deck .sn-photo { position: relative; background: #FBFAF6; padding: 18px; box-sizing: border-box; box-shadow: 0 2px 3px rgba(30,20,10,.18), 0 14px 26px -14px rgba(30,20,10,.45); transform: rotate(-.6deg); }
.deck .sn-photo img { display: block; object-fit: cover; }
.deck .sn-img-side { display: flex; flex-direction: column; align-items: flex-start; gap: 30px; justify-content: center; }
.deck .sn-team { flex: 1; min-height: 0; display: grid; align-items: center; justify-items: center; }
.deck .sn-person { display: flex; align-items: center; gap: 28px; min-width: 0; }
.deck .sn-person.tall { flex-direction: column; text-align: center; gap: 24px; }
.deck .sn-person-t { min-width: 0; }
.deck .sn-name { font-weight: 800; line-height: 1.08; margin-bottom: 8px; }
.deck .sn-face { position: relative; flex: none; }
.deck .sn-face img { display: block; object-fit: cover; border-radius: 50%; }
.deck .sn-initials .sn-dotart { position: absolute; left: 0; top: 0; }
.deck .sn-initials span { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-family: var(--font-display); font-weight: 800; letter-spacing: -.01em; }

/* note-board */
.deck .sn-board { flex: none; margin: auto 0; display: flex; justify-content: center; align-items: flex-start; }
.deck .sn-group { display: flex; flex-direction: column; align-items: flex-start; }
.deck .sn-gnotes { display: grid; justify-items: center; align-items: start; }
.deck .sn-take { display: flex; align-items: flex-start; gap: 14px; margin-top: 22px; }
.deck .sn-take .sn-orn { margin-top: 2px; }
`;
}

// ornaments in contract form, for previews and other tools
const ornaments = {
  "sticky note": (ctx) => { const d = derive(ctx.theme); return stickyNote({ color: d.notes[ctx.index % 4], seed: ctx.index, shadow: d.shadow, shadowAlpha: d.shadowAlpha }); },
  circle: (ctx) => circle({ color: derive(ctx.theme).red, seed: ctx.index }),
  underline: (ctx) => underline({ color: derive(ctx.theme).red, seed: ctx.index }),
  arrow: (ctx) => arrow({ color: derive(ctx.theme).line, seed: ctx.index }),
  tick: (ctx) => tick({ color: derive(ctx.theme).blue, seed: ctx.index }),
  star: (ctx) => star({ color: derive(ctx.theme).red, seed: ctx.index }),
  dots: (ctx) => dots({ colors: derive(ctx.theme).dots, seed: ctx.index }),
};

export default {
  id: "sticky-note-wall-deck",
  name: "Sticky-note wall deck",
  dir: DIR,
  transition: "fade",
  palettes: PALETTES,
  fonts: FONTS,
  defaults: { palette: "whiteboard", fonts: "marker" },
  safeArea: { x: 112, y: 72 },
  css,
  layouts,
  signature: { "note-board": { fallback: "columns" } },
  ornaments,
  brand: fromBrand,
};
