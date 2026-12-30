// capsule-tag-deck CSS: soft modern UI. Rounded cards with a pressed shadow, pill chips for labels and
// numbers, capsule bars and tracks. Flat colour only (no gradients, no filters).
import { tones, face, body as bodyFace } from "./palettes.mjs";

export function css(theme) {
  const t = tones(theme);
  const f = face(theme), b = bodyFace(theme);
  const ring = t.outline ? `border: 3px solid var(--line);` : `border: 2px solid var(--line);`;
  const press = t.outline ? `box-shadow: 0 8px 0 var(--shade);` : `box-shadow: 0 10px 0 var(--shade);`;
  const soft = theme.fonts.display.family === "Fraunces" ? `font-variation-settings: "opsz" 120;` : "";
  return `
.deck { --paper2: ${t.paper}; --ink2: ${t.ink}; --line: ${t.line}; --shade: ${t.shade}; --track: ${t.track}; --on-accent: ${t.onAccent};
  --accent-g: ${t.accentGround}; --accent-p: ${t.accentPaper}; --accent-big: ${t.accentBig}; --muted-g: ${t.mutedGround}; --muted-p: ${t.mutedPaper}; --soft: ${t.soft}; --mark: ${t.mark};
  ${t.tints.map((c, i) => `--t${i}: ${c};`).join(" ")}
  --dw: ${f.w}; --bw: ${b.w}; --bs: ${b.strong}; font-family: var(--font-body); font-weight: var(--bw); color: var(--ink2); }
.deck .slide { background: var(--ground); }
:where(.deck .ct) :where(h1, h2, h3, p, ol, ul, li, figure, blockquote, figcaption) { margin: 0; padding: 0; }
:where(.deck .ct) :where(ol, ul) { list-style: none; }
.deck .ct strong { font-weight: var(--bs); }
.deck .ct :is(.ct-h1, .ct-h2, .ct-h3, .ct-cloud-t, .ct-stmt-t, .ct-q, .ct-cmp-h, .ct-name, .ct-agenda-h, .ct-arow-t) strong { font-weight: 800; color: var(--accent-big); }
.deck .ct em { font-style: normal; background: var(--t4); border-radius: 0.4em; padding: 0 0.18em; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.deck .ct { position: absolute; inset: 0; }
.deck .ct-frame { position: absolute; inset: var(--safe-y) var(--safe-x); display: flex; flex-direction: column; gap: calc(30px * var(--scale)); }
.deck .ct-main { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; justify-content: center; }
.deck .ct-main > * { flex: 1 1 auto; min-height: 0; }
.deck .ct.is-hero .ct-main > *, .deck .ct.is-sec .ct-main > *, .deck .ct.is-big .ct-main > *, .deck .ct.is-cloud .ct-main > * { flex: 0 0 auto; }

/* type */
.deck .ct-h1, .deck .ct-h2, .deck .ct-h3, .deck .ct-cloud-t, .deck .ct-stmt-t, .deck .ct-q, .deck .ct-cmp-h, .deck .ct-name, .deck .ct-big-n, .deck .ct-stat-v, .deck .ct-srow-v, .deck .ct-sec-n span, .deck .ct-num, .deck .ct-tag, .deck .ct-disc, .deck .ct-when, .deck .ct-bar-val, .deck .ct-arow-t, .deck .ct-ini, .deck .ct-pill.is-w3, .deck .ct-pill.is-w2 {
  font-family: var(--font-display); font-weight: var(--dw); ${soft} }
.deck .ct-h1 { line-height: 1.04; letter-spacing: -0.015em; color: var(--ink2); text-wrap: balance; }
.deck .ct-h2 { line-height: 1.08; letter-spacing: -0.01em; color: var(--ink2); text-wrap: balance; }
.deck .ct-head { display: flex; flex-direction: column; align-items: flex-start; gap: 18px; }
.deck .ct-kicker { display: inline-flex; align-items: center; gap: 14px; align-self: flex-start; font-size: max(24px, calc(26px * var(--scale))); font-weight: var(--bs); line-height: 1.25; letter-spacing: .01em;
  color: var(--ink2); background: var(--t0); border-radius: 999px; padding: 11px 28px 11px 20px; ${t.outline ? "border: 2.5px solid var(--line);" : ""} }
.deck .ct-dot { flex: none; width: 14px; height: 14px; border-radius: 50%; background: var(--accent); }
.deck .ct-lede { line-height: 1.35; color: var(--muted-g); max-width: 1150px; text-wrap: pretty; }
.deck .ct-body { font-size: 26px; line-height: 1.45; color: var(--ink2); max-width: 1560px; }
.deck .ct-fn { font-size: 22px; line-height: 1.35; color: var(--muted-g); max-width: 1560px; }
.deck .ct.is-hero .ct-body, .deck .ct.is-hero .ct-fn, .deck .ct.is-orn .ct-body, .deck .ct.is-orn .ct-fn { max-width: 1150px; }
.deck .ct-foot { margin-top: auto; flex: none; display: flex; align-items: center; gap: 24px; height: 32px; font-size: 22px; line-height: 1.2; color: var(--muted-g); }
.deck .ct-foot-l { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.deck .ct-prog { flex: none; width: 150px; height: 12px; border-radius: 999px; background: var(--track); overflow: hidden; ${t.outline ? "outline: 2px solid var(--line);" : ""} }
.deck .ct-prog i { display: block; height: 100%; border-radius: 999px; background: var(--accent); }
.deck .ct-count { flex: none; font-variant-numeric: tabular-nums; font-weight: var(--bs); }

/* cards and chips */
.deck .ct-card { position: relative; background: var(--paper2); border-radius: 44px; ${ring} ${press} }
.deck .ct-card.is-tint { background: var(--tint, var(--t0)); }
.deck .ct-num { flex: none; display: grid; place-items: center; width: var(--chip, 72px); height: var(--chip, 72px); border-radius: 50%; background: var(--tint, var(--t0)); color: var(--ink2);
  font-size: max(24px, calc(var(--chip, 72px) * 0.4)); line-height: 1; ${t.outline ? "border: 2.5px solid var(--line);" : ""} }
.deck .ct-tag { align-self: flex-start; font-size: max(24px, calc(30px * var(--scale))); line-height: 1.2; padding: 10px 24px; border-radius: 999px; background: var(--paper2); color: var(--ink2); ${t.outline ? "border: 2.5px solid var(--line);" : ""} }
.deck .ct-tag.is-accent { background: var(--accent); color: var(--on-accent); }
.deck .ct-disc { flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--paper2); color: var(--ink2); line-height: 1; letter-spacing: -0.02em; ${t.outline ? "border: 3px solid var(--line); box-sizing: border-box;" : ""} }
.deck .ct-disc.is-accent { background: var(--accent); color: var(--on-accent); }
.deck .ct-col:not(.is-tint) .ct-disc:not(.is-accent) { background: var(--t0); }

/* hero: title and closing */
.deck .ct-hero { display: flex; flex-direction: column; align-items: flex-start; gap: calc(30px * var(--scale)); max-width: 1150px; }
.deck .ct-cluster { position: absolute; right: 110px; top: 130px; }
.deck .ct.is-closing .ct-cluster { top: 120px; }
.deck .ct-contact { font-size: max(24px, calc(32px * var(--scale))); font-weight: var(--bs); line-height: 1.3; color: var(--on-accent); background: var(--accent); border-radius: 999px; padding: 16px 36px; }

/* section */
.deck .ct-sec { display: flex; align-items: center; gap: 80px; }
.deck .ct-sec-n { flex: none; display: grid; place-items: center; border-radius: 999px; background: var(--accent); ${t.outline ? "border: 3px solid var(--line);" : ""} ${press} }
.deck .ct-sec-n span { line-height: 1; color: var(--on-accent); letter-spacing: -0.02em; }
.deck .ct-sec-t { display: flex; flex-direction: column; align-items: flex-start; gap: 26px; min-width: 0; }
.deck .ct-strip { position: absolute; right: 96px; bottom: 128px; }
.deck .ct-strip-in { position: static; display: block; }

/* agenda */
.deck .ct-agenda { display: grid; grid-template-columns: 500px minmax(0, 1fr); gap: 72px; align-items: stretch; }
.deck .ct-agenda-l { display: flex; flex-direction: column; justify-content: space-between; padding: 10px 0 20px; }
.deck .ct-agenda-h { line-height: 1; }
.deck .ct-arows { display: flex; flex-direction: column; justify-content: center; gap: var(--gap); }
.deck .ct-arow { display: flex; align-items: center; gap: 28px; padding: var(--pady) 40px var(--pady) var(--pady); border-radius: 999px; background: var(--paper2); ${ring} }
.deck .ct-arow-t { font-size: var(--fs); line-height: 1.15; min-width: 0; }

/* bullets */
.deck .ct-rows { display: flex; flex-direction: column; gap: var(--gap); }
.deck .ct-row { flex: 1 1 0; display: flex; align-items: center; gap: 36px; padding: var(--pady) 44px; border-radius: 40px; max-height: 220px; }
.deck .ct-row-t { font-size: var(--fs); line-height: 1.3; min-width: 0; text-wrap: pretty; }

/* columns, process, stats */
.deck .ct-cols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: var(--gap); align-items: stretch; max-height: 760px; }
.deck .ct-col { display: flex; flex-direction: column; gap: calc(22px * var(--scale)); padding: var(--pad); min-width: 0; }
.deck .ct-col-w { margin-top: auto; display: flex; flex-direction: column; gap: calc(18px * var(--scale)); }
.deck .ct-h3 { font-size: var(--h3); line-height: 1.1; color: var(--ink2); }
.deck .ct-txt { font-size: var(--fs); line-height: 1.38; color: var(--ink2); }
.deck .ct-arrow { position: absolute; right: -76px; top: 50%; margin-top: -40px; z-index: 1; }
.deck .ct-stat { display: flex; flex-direction: column; justify-content: center; gap: calc(30px * var(--scale)); padding: var(--pad); min-width: 0; }
.deck .ct-stat-v { line-height: 1; color: var(--accent-p); white-space: nowrap; letter-spacing: -0.02em; }
.deck .ct-stat-l { font-size: var(--fs); line-height: 1.3; color: var(--ink2); }
.deck .ct-srows { display: flex; flex-direction: column; gap: var(--gap); max-height: 760px; }
.deck .ct-srow { flex: 1 1 0; display: grid; grid-template-columns: var(--chipw) minmax(0, 1fr); align-items: center; gap: 48px; padding: var(--pady) var(--padx); border-radius: 999px; }
.deck .ct-srow-v { justify-self: stretch; text-align: center; line-height: 1.3; letter-spacing: -0.02em; white-space: nowrap; border-radius: 999px; background: var(--tint, var(--t0)); color: var(--ink2); ${t.outline ? "border: 2.5px solid var(--line);" : ""} }
.deck .ct-srow-w { display: flex; flex-direction: column; gap: 14px; padding-right: 32px; min-width: 0; }
.deck .ct-meter { display: block; height: 20px; max-width: 520px; border-radius: 999px; background: var(--track); overflow: hidden; ${t.outline ? "outline: 2px solid var(--line);" : ""} }
.deck .ct-meter i { display: block; height: 100%; border-radius: 999px; background: var(--mark); }

/* big number */
.deck .ct-big { display: flex; flex-direction: column; align-items: flex-start; gap: calc(36px * var(--scale)); }
.deck .ct-big-row { display: flex; flex-direction: column; align-items: flex-start; gap: calc(36px * var(--scale)); }
.deck .ct-big.is-side .ct-big-row { flex-direction: row; align-items: center; gap: 80px; }
.deck .ct-big-pill { flex: none; display: grid; place-items: center; border-radius: 999px; background: var(--accent); ${t.outline ? "border: 3px solid var(--line);" : ""} ${press} }
.deck .ct-big-n { line-height: 1; color: var(--on-accent); letter-spacing: -0.02em; white-space: nowrap; }
.deck .ct-big-l { line-height: 1.25; color: var(--ink2); max-width: 1500px; text-wrap: pretty; }

/* statement and quote */
.deck .ct-stmt { display: flex; flex-direction: column; justify-content: center; gap: calc(30px * var(--scale)); }
.deck .ct-stmt-top { display: flex; align-items: center; justify-content: space-between; gap: 40px; min-height: 84px; }
.deck .ct-chipmark { margin-left: auto; }
.deck .ct-stmt-t { line-height: 1.14; letter-spacing: -0.01em; text-wrap: pretty; margin: auto 0; }
.deck .ct-quote { display: flex; flex-direction: column; justify-content: center; gap: calc(30px * var(--scale)); }
.deck .ct-qmark { position: absolute; left: 60px; top: 66px; }
.deck .ct-q { line-height: 1.3; font-weight: calc(var(--dw) - 180); text-wrap: pretty; }
.deck .ct-who { display: inline-flex; align-items: center; gap: 14px; align-self: flex-start; font-size: max(24px, calc(30px * var(--scale))); font-weight: var(--bs); line-height: 1.25; background: var(--t1); color: var(--ink2); border-radius: 999px; padding: 12px 30px 12px 20px; ${t.outline ? "border: 2.5px solid var(--line);" : ""} }

/* comparison */
.deck .ct-cmp { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 40px; }
.deck .ct-cmp-c { display: flex; flex-direction: column; gap: calc(28px * var(--scale)); padding: var(--pad); }
.deck .ct-cmp-c.is-pick { background: var(--t0); }
.deck .ct-cmp-h { line-height: 1.1; }
.deck .ct-cmp-l { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; gap: calc(0.6 * var(--fs)); font-size: var(--fs); line-height: 1.32; }
.deck .ct-cmp-l li { display: flex; gap: 22px; align-items: baseline; }
.deck .ct-mark { flex: none; width: 30px; height: 30px; border-radius: 50%; border: 4px solid var(--muted-p); transform: translateY(4px); box-sizing: border-box; }
.deck .is-pick .ct-mark { border: 0; background: var(--accent); }

/* bars and charts */
.deck .ct-bars { display: grid; grid-template-rows: repeat(var(--rows), minmax(0, 1fr)); align-content: stretch; max-height: 800px; }
.deck .ct-bar-row { display: grid; grid-template-columns: var(--labw) minmax(0, 1fr) var(--valw); gap: 32px; align-items: center; }
.deck .ct-bar-lab { font-size: var(--lab); font-weight: var(--bs); line-height: 1.15; text-align: right; }
.deck .ct-bar-track { position: relative; height: var(--bar); border-radius: 999px; background: var(--track); ${t.outline ? "border: 2.5px solid var(--line); box-sizing: border-box;" : ""} }
.deck .ct-bar-track i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 999px; background: var(--soft); }
.deck .ct-bar-track i.is-top { background: var(--mark); }
.deck .ct-bar-val { font-size: var(--val); line-height: 1; white-space: nowrap; }
.deck .ct-chart { display: flex; align-items: center; justify-content: center; }
.deck .ct-chart svg { display: block; width: 100%; height: auto; overflow: visible; }

/* timeline */
.deck .ct-tl { position: relative; display: flex; flex-direction: column; justify-content: center; }
.deck .ct-tl-link { position: absolute; left: 50%; height: 16px; border-radius: 999px; background: var(--t0); ${t.outline ? "outline: 2px solid var(--line);" : ""} }
.deck .ct-tl-cols { display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); gap: var(--gap); align-items: stretch; }
.deck .ct-tl-cols li { position: relative; display: flex; flex-direction: column; align-items: center; gap: 24px; min-width: 0; }
.deck .ct-tl-node { position: relative; z-index: 1; flex: none; width: 64px; height: 64px; border-radius: 50%; background: var(--paper2); border: 10px solid var(--accent); box-sizing: border-box; margin-bottom: 6px; }
.deck .ct-tl-node.is-last { background: var(--accent); }
.deck .ct-tl-card { align-self: stretch; flex: 1 1 auto; display: flex; flex-direction: column; padding: var(--pad); }
.deck .ct-when { position: relative; z-index: 1; line-height: 1.2; padding: 10px 28px; border-radius: 999px; background: var(--tint, var(--t0)); color: var(--ink2); white-space: nowrap; ${t.outline ? "border: 2.5px solid var(--line);" : ""} }
.deck .ct-what { font-size: var(--fs); line-height: 1.3; }

/* image */
.deck .ct-img { display: grid; grid-template-columns: minmax(0, 1fr); gap: 40px; }
.deck .ct-img.has-cap { grid-template-columns: minmax(0, 1fr) 540px; }
.deck .ct-photo { position: relative; min-height: 0; border-radius: 44px; overflow: hidden; background: var(--track); ${t.outline ? "border: 3px solid var(--line);" : ""} ${press} }
.deck .ct-photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; display: block; }
.deck .ct-cap { display: flex; align-items: flex-end; }
.deck .ct-cap-t { line-height: 1.36; text-wrap: pretty; }

/* team */
.deck .ct-team { display: grid; grid-template-columns: repeat(var(--c), minmax(0, 1fr)); gap: var(--gap); align-content: stretch; max-height: 780px; }
.deck .ct-member { display: flex; align-items: center; gap: 36px; padding: var(--pad); min-width: 0; }
.deck .ct-team.is-vert .ct-member { flex-direction: column; align-items: flex-start; justify-content: space-between; }
.deck .ct-face { flex: none; width: var(--av); height: var(--av); border-radius: 50%; object-fit: cover; }
.deck .ct-ini { display: grid; place-items: center; background: var(--tint, var(--t0)); color: var(--ink2); line-height: 1; ${t.outline ? "border: 3px solid var(--line); box-sizing: border-box;" : ""} }
.deck .ct-member-w { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.deck .ct-name { font-size: var(--name); line-height: 1.1; }
.deck .ct-role { font-size: var(--role); line-height: 1.3; color: var(--muted-p); }

/* tag cloud */
.deck .ct-cloud { display: flex; flex-direction: column; align-items: center; gap: var(--bg); }
.deck .ct-band { display: flex; flex-direction: column; align-items: center; gap: var(--gy); max-width: 1728px; }
.deck .ct-band-row { display: flex; justify-content: center; align-items: center; gap: var(--gx); }
.deck .ct-cloud-h { display: flex; flex-direction: column; align-items: center; gap: 18px; max-width: 1440px; text-align: center; }
.deck .ct-cloud-h .ct-kicker { align-self: center; }
.deck .ct-cloud-t { line-height: 1.06; letter-spacing: -0.015em; text-wrap: balance; }
.deck .ct-pill { display: block; flex: none; white-space: nowrap; line-height: 1.2; border-radius: 999px; transform: translateY(var(--y)) rotate(var(--r)); color: var(--ink2); }
.deck .ct-pill.is-w3 { background: var(--accent); color: var(--on-accent); ${t.outline ? "border: 3px solid var(--line);" : ""} ${press} }
.deck .ct-pill.is-w2 { background: var(--tint); ${t.outline ? "border: 3px solid var(--line);" : ""} box-shadow: 0 8px 0 var(--shade); }
.deck .ct-pill.is-w1 { background: var(--paper2); font-weight: var(--bs); ${t.outline ? "border: 3px solid var(--line);" : "border: 2.5px solid var(--line);"} }
@media (prefers-reduced-motion: reduce) { .deck .ct * { transition: none !important; animation: none !important; } }
`;
}
