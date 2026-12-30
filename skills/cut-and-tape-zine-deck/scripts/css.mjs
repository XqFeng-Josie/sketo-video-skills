// The stylesheet of cut-and-tape-zine-deck, built per theme. Every rule targets .deck descendants (the
// overview and presenter copies reuse it); no filters, no gradients. Texture is inline vector specks and
// fibres (layouts.mjs), so the PDF stays vector and small.
import { derive } from "./tones.mjs";
import { DISPLAY } from "./palettes.mjs";

export function css(theme) {
  const d = derive(theme);
  const p = theme.palette;
  const disp = DISPLAY[theme.fonts.name] ?? { weight: 700, wdth: null, track: "0" };
  const brandDisplay = theme.fonts.display.family !== ({ cutup: "Anton", broadsheet: "Big Shoulders Display", pressroom: "Archivo" })[theme.fonts.name];
  const dw = brandDisplay ? 700 : disp.weight;
  const wdth = !brandDisplay && disp.wdth ? `font-variation-settings: "wdth" ${disp.wdth};` : "";
  const sh = d.dark ? "0,0,0" : "40,28,12";
  const shadow = `6px 7px 0 rgba(${sh},${d.dark ? ".5" : ".16"})`;
  const reading = theme.density === "reading";
  return `
.deck { --cz-paper: ${d.stocks.paper}; --cz-tint: ${d.stocks.tint}; --cz-kraft: ${d.stocks.kraft};
  --cz-card-ink: ${d.cardInk}; --cz-card-muted: ${d.cardMuted}; --cz-card-accent: ${d.cardAccent}; --cz-card-accent-big: ${d.cardAccentBig};
  --cz-ground-muted: ${d.groundMuted}; --cz-accent-ground: ${d.accentGround}; --cz-accent-big: ${d.accentBig}; --cz-on-accent: ${d.onAccent};
  --cz-offset: ${d.offset}; --cz-shadow: ${shadow};
  font-family: var(--font-body); color: var(--ink); }
.deck .slide { background: var(--ground); }
.deck .cz-tex { position: absolute; left: 0; top: 0; width: 1920px; height: 1080px; pointer-events: none; }
.deck .cz-ctex { position: absolute; left: 0; top: 0; width: 100%; height: 100%; z-index: -1; pointer-events: none; }
.deck h1, .deck h2, .deck h3, .deck p, .deck ol, .deck ul, .deck li, .deck figure, .deck blockquote { margin: 0; padding: 0; }
.deck ol, .deck ul { list-style: none; }
.deck strong { font-weight: 800; }
.deck em { font-style: italic; }
.deck .cz-orn { position: absolute; transform-origin: 50% 50%; overflow: visible; pointer-events: none; }
.deck .cz-orn.flow { position: relative; flex: none; display: block; max-width: 100%; }
.deck .cz-toptear { left: 0; top: 0; width: 1920px; height: 44px; }

/* frame */
.deck .cz { position: absolute; left: var(--safe-x); right: var(--safe-x); top: var(--safe-y); bottom: var(--safe-y); display: flex; flex-direction: column; }
.deck .cz-head, .deck .cz-foot { display: flex; justify-content: space-between; align-items: baseline; gap: 40px; font-family: var(--font-mono); font-weight: 700; font-size: 20px; letter-spacing: .12em; text-transform: uppercase; color: var(--cz-ground-muted); line-height: 1.3; }
.deck .cz-head { flex: none; height: 26px; margin-bottom: 28px; }
.deck .cz-dt { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; max-width: 1300px; }
.deck .cz-foot { flex: none; margin-top: 16px; align-items: flex-end; }
.deck .cz-fn { font-family: var(--font-body); font-weight: 500; letter-spacing: 0; text-transform: none; max-width: 1150px; }
.deck .cz-footer { white-space: nowrap; margin-left: auto; }
.deck .cz-main { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; }
.deck .cz-body { flex: none; margin-top: 20px; font-size: 24px; line-height: 1.38; max-width: 1600px; color: var(--ink); }

/* type */
.deck .cz-kicker { font-family: var(--font-mono); font-weight: 700; font-size: 24px; letter-spacing: .12em; text-transform: uppercase; color: var(--cz-accent-ground); line-height: 1.25; margin-bottom: 14px; }
.deck .cz-kicker.on-card { color: var(--cz-card-accent); margin-bottom: 24px; }
.deck .cz-hero, .deck .cz-h2, .deck .cz-card h3, .deck .cz-secnum, .deck .cz-say, .deck .cz-stat, .deck .cz-stepn, .deck .cz-when, .deck .cz-num, .deck .cz-qmark, .deck .cz-strip-n, .deck .cz-initials, .deck .cz-mk {
  font-family: var(--font-display); font-weight: ${dw}; ${wdth} text-transform: uppercase; letter-spacing: ${brandDisplay ? "0" : disp.track}; }
.deck .cz-hero, .deck .cz-h2 { color: var(--ink); text-shadow: .045em .035em 0 var(--cz-offset); text-wrap: balance; }
.deck .cz-hero { line-height: .96; }
.deck .cz-h2 { flex: none; line-height: .98; margin-bottom: 34px; max-width: 1640px; }
.deck .cz-ransom-wrap { margin-bottom: 30px; }
.deck .cz-ransom { display: inline-flex; align-items: center; gap: 4px; line-height: 1; white-space: nowrap; }
.deck .cz-rl { display: inline-block; padding: .08em .14em .02em; min-width: .62em; text-align: center; line-height: 1.05; }
.deck .cz-rl-gap { display: inline-block; width: .35em; }

/* cards: paper taped to the ground; the text area clips, so a spill fails the deck's clipping check in any palette */
.deck .cz-card { position: relative; box-sizing: border-box; display: flex; flex-direction: column; min-width: 0; min-height: 0; padding: var(--pt, 60px) 40px 36px; color: var(--cz-card-ink); transform: rotate(var(--r, 0deg)); box-shadow: var(--cz-shadow); }
.deck .cz-paper { background: var(--cz-paper); }
.deck .cz-tint { background: var(--cz-tint); }
.deck .cz-kraft { background: var(--cz-kraft); }
.deck .cz-ct { flex: 1 1 auto; min-height: 0; overflow: hidden; display: flex; flex-direction: column; padding: 0 4px 8px; margin: 0 -4px; }
.deck .cz-card h3 { line-height: 1.0; margin-bottom: 16px; color: var(--cz-card-ink); }
.deck .cz-label { font-family: var(--font-mono); font-weight: 700; font-size: 24px; letter-spacing: .1em; text-transform: uppercase; color: var(--cz-card-accent); line-height: 1.3; margin-bottom: 12px; }
.deck .cz-cb, .deck .cz-line { line-height: 1.3; }
/* card rows: the content sits in the middle of the card's free height, not stranded at the top */
.deck .cz-row .cz-ct, .deck .cz-proc .cz-ct, .deck .cz-tl .cz-ct { justify-content: safe center; }
.deck .cz-torn-b { left: 0; top: calc(100% - 2px); width: 100%; height: 28px; }

/* title, closing */
.deck .cz-cover { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: center; }
.deck .cz-cover-l { display: flex; flex-direction: column; align-items: flex-start; justify-content: center; min-width: 0; }
.deck .cz-subcard { margin-top: 44px; max-width: 1080px; padding-left: 48px; padding-right: 48px; padding-bottom: 40px; }
.deck .cz-lede { line-height: 1.26; font-weight: 500; }
.deck .cz-cover-r { display: flex; flex-direction: column; gap: 56px; justify-content: center; min-width: 0; }
.deck .cz-collage { position: relative; height: 320px; }
.deck .cz-contactcard { padding-left: 48px; padding-right: 48px; padding-bottom: 44px; }
.deck .cz-contactwide { margin-top: 40px; max-width: 1080px; }
.deck .cz-contact { font-family: var(--font-mono); font-weight: 700; line-height: 1.35; overflow-wrap: break-word; }

/* agenda: strips of paper, each with its number */
.deck .cz-agenda { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
.deck .cz-agenda-l { display: flex; flex-direction: column; justify-content: space-between; min-width: 0; padding-bottom: 20px; }
.deck .cz-agenda-h { line-height: .9; }
.deck .cz-strips { display: flex; flex-direction: column; min-height: 0; padding: 4px 0 16px; }
.deck .cz-strip { flex: 1 1 auto; display: grid; grid-template-columns: 118px minmax(0, 1fr); align-items: center; padding: 18px 34px; box-sizing: border-box; box-shadow: var(--cz-shadow); transform: rotate(var(--r, 0deg)); color: var(--cz-card-ink); }
.deck .cz-strip p { line-height: 1.2; font-weight: 500; }
.deck .cz-strip-n { color: var(--cz-card-accent-big); line-height: 1; }

/* section */
.deck .cz-section { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: stretch; }
.deck .cz-secpanel { margin: 24px 0 36px; padding-left: 50px; padding-right: 50px; }
.deck .cz-secpanel .cz-ct { justify-content: center; align-items: center; }
.deck .cz-secnum { line-height: .9; color: var(--cz-card-ink); text-shadow: .035em .03em 0 var(--cz-offset); white-space: nowrap; }
.deck .cz-sec-r { display: flex; flex-direction: column; justify-content: space-between; min-width: 0; padding: 40px 0 10px; }

/* statement and quote: one big card, with the halftone band in its own column */
.deck .cz-statement, .deck .cz-quote { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); gap: 40px; padding: 30px 0 34px; }
.deck .cz-bigcard { padding-left: 80px; padding-right: 80px; padding-bottom: 60px; }
.deck .cz-bigcard .cz-ct, .deck .cz-qcard .cz-ct { justify-content: center; }
.deck .cz-say { line-height: 1.02; color: var(--cz-card-ink); }
.deck .cz-side { display: flex; align-items: flex-end; min-width: 0; }
.deck .cz-side.top { align-items: flex-start; }
.deck .cz-qcard { padding-left: 96px; padding-right: 96px; padding-bottom: 60px; }
.deck .cz-qmark { color: var(--cz-card-accent-big); line-height: .62; margin-bottom: .12em; }
.deck .cz-quote blockquote { font-weight: 500; line-height: 1.22; }
.deck .cz-who { margin-top: 30px; font-family: var(--font-mono); font-weight: 700; font-size: 28px; letter-spacing: .06em; color: var(--cz-card-accent); line-height: 1.3; }

/* lists */
.deck .cz-sheet { flex: 1; min-height: 0; padding-left: 72px; padding-right: 72px; padding-bottom: 50px; margin-bottom: 34px; }
.deck .cz-sheet .cz-ct { justify-content: center; }
.deck .cz-sheet .cz-list { flex: 0 1 auto; min-height: 0; max-height: 100%; }
.deck .cz-list { display: flex; flex-direction: column; gap: calc(var(--fs) * .6); }
.deck .cz-list li { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: start; }
.deck .cz-list p { line-height: 1.22; }
.deck .cz-chip { justify-self: start; margin-top: calc(var(--fs) * .14); font-family: var(--font-mono); font-weight: 700; font-size: 24px; line-height: 1.2; padding: 4px 10px; background: var(--accent); color: var(--cz-on-accent); transform: rotate(-2deg); }
.deck .cz-vs { flex: 1; min-height: 0; display: grid; grid-template-columns: 1fr 1fr; grid-template-rows: minmax(0, 1fr); padding: 10px 0 36px; }
.deck .cz-vs .cz-card { padding-left: 48px; padding-right: 48px; }
.deck .cz-vs .cz-ct { justify-content: center; }
.deck .cz-vs h3 { margin-bottom: 26px; }
.deck .cz-vs-list { gap: calc(var(--fs) * .5); }
.deck .cz-vs-list li { grid-template-columns: 52px minmax(0, 1fr); }
.deck .cz-mk { color: var(--cz-card-accent); font-size: calc(var(--fs) * 1.25); line-height: 1; }

/* rows of cards */
.deck .cz-row { flex: 1; min-height: 0; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); align-items: stretch; padding: 10px 0 36px; }
.deck .cz-stat { line-height: 1; white-space: nowrap; color: var(--cz-card-ink); text-shadow: .035em .03em 0 var(--cz-offset); margin-bottom: 28px; }
.deck .cz-statcard .cz-ct { justify-content: center; }
.deck .cz-statl { line-height: 1.28; }
.deck .cz-proc { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: stretch; padding: 10px 0 36px; }
.deck .cz-gap { display: flex; align-items: center; justify-content: center; }
.deck .cz-stepn { color: var(--cz-card-accent-big); line-height: 1; margin-bottom: 6px; }
.deck .cz-tl-wrap { flex: 1; min-height: 0; position: relative; display: flex; flex-direction: column; padding-top: 70px; }
.deck .cz-axis { left: 0; top: 4px; }
.deck .cz-tl { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: stretch; padding-bottom: 6px; }
.deck .cz-when { color: var(--cz-card-accent-big); line-height: 1; margin-bottom: 14px; }

/* the signature: taped cards */
.deck .cz-taped { flex: 1; min-height: 0; display: flex; flex-direction: column; padding: 6px 0 28px; }
.deck .cz-taped-row { flex: 1 1 0; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: stretch; }
.deck .cz-taped .cz-ct { justify-content: center; }
.deck .cz-taped h3 { margin-bottom: 16px; }
.deck .cz-taped .cz-line { line-height: 1.24; }

/* big number */
.deck .cz-big { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); align-items: center; }
.deck .cz-big-l { display: flex; flex-direction: column; gap: 28px; align-items: flex-start; min-width: 0; }
.deck .cz-num { line-height: .86; white-space: nowrap; color: var(--ink); text-shadow: .03em .025em 0 var(--cz-offset); }
.deck .cz-labelcard { min-height: 420px; padding-left: 56px; padding-right: 56px; padding-bottom: 56px; }
.deck .cz-labelcard .cz-ct { justify-content: center; }
.deck .cz-biglabel { font-weight: 600; line-height: 1.18; }

/* charts */
.deck .cz-chart { flex: 1; min-height: 0; margin-top: 22px; padding-left: 54px; padding-right: 54px; padding-bottom: 30px; margin-bottom: 34px; }
.deck .cz-chart .cz-ct { justify-content: flex-end; }
.deck .cz-chart .cz-ct > svg { width: 100%; height: auto; display: block; }

/* image */
.deck .cz-photo { flex: 1; min-height: 0; padding-top: 34px; display: flex; flex-direction: column; align-items: center; }
.deck .cz-print { position: relative; width: 1440px; max-width: 100%; flex: none; display: flex; padding: 20px; box-sizing: border-box; background: ${d.dark ? d.stocks.paper : "#FBFAF6"}; box-shadow: var(--cz-shadow); transform: rotate(var(--r, 0deg)); }
.deck .cz-print img { flex: 1; min-width: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.deck .cz-capcard { align-self: flex-end; max-width: 1100px; margin: -60px 60px 0 0; padding-left: 40px; padding-right: 40px; padding-bottom: 26px; z-index: 2; }
.deck .cz-cap { line-height: 1.24; font-weight: 500; }

/* team */
.deck .cz-team { flex: 1; min-height: 0; display: grid; padding: 10px 0 36px; }
.deck .cz-person .cz-ct { display: grid; grid-template-columns: var(--face) minmax(0, 1fr); gap: 32px; align-items: center; }
.deck .cz-person.tall .cz-ct { display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; gap: 30px; }
.deck .cz-face { object-fit: cover; display: block; flex: none; transform: rotate(-1.5deg); }
.deck .cz-initials { display: flex; align-items: center; justify-content: center; flex: none; background: var(--accent); color: var(--cz-on-accent); line-height: 1; transform: rotate(-1.5deg); }
.deck .cz-person h3 { margin-bottom: 10px; }
.deck .cz-role { color: var(--cz-card-muted); line-height: 1.26; }
${reading ? ".deck .cz-h2 { margin-bottom: 28px; }" : ""}
`;
}
