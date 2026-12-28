// The skill's own checks. Pure functions, so each one has a fixture in test/ that makes it fail.
// Each returns { errors: [], warnings: [] }; render.mjs stops with exit 3 on any error.
import { checkCollisions, checkMinType, checkOverflow, checkSafeArea } from "./sketo-lint/checks.mjs";
import { contrast, deltaEok } from "./sketo-lint/color.mjs";
import { GITHUB_GREENS } from "./palettes.mjs";
import { numbersIn, untraced } from "./facts.mjs";
import { scanText } from "./secrets.mjs";
import { openPairs } from "./spec.mjs";

const out = () => ({ errors: [], warnings: [] });
export const merge = (...rs) => ({ errors: rs.flatMap((x) => x.errors), warnings: rs.flatMap((x) => x.warnings) });

/** The words the user or agent wrote in film.json, with where they are. */
export function specWords(spec) {
  const w = [];
  (spec.scenes ?? []).forEach((sc, i) => { for (const k of ["kicker", "headline", "name", "line", "colophon"]) if (typeof sc[k] === "string") w.push({ where: `scenes[${i}].${k} (${sc.plate})`, text: sc[k] }); });
  (spec.moments ?? []).forEach((m, i) => w.push({ where: `moments[${i}].text`, text: m.text, moment: true }));
  return w;
}

/** 1. Facts: every number in the spec's words resolves to history.json, stars.json or the user's moments. */
export function checkWords(spec, table) {
  const r = out();
  for (const { where, text, moment } of specWords(spec)) {
    if (moment) continue;   // a moment is the user's own fact, marked as theirs on screen
    const bad = untraced(text, table);
    if (bad.length) r.errors.push(`facts: ${where} says "${text}", but ${bad.map((b) => `"${b}"`).join(", ")} ${bad.length > 1 ? "are" : "is"} not in the repository's facts. Use a number from the fact sheet (history.json / stars.json), or write the words without it.`);
  }
  return r;
}

/** 1b. Traced: every on-screen string with a digit carries its source (the plates tag each one). */
export function checkTraced(items, where = "") {
  const r = out();
  for (const it of items.filter((x) => x.kind === "text" && /\d/.test(x.text))) if (!it.src) r.errors.push(`facts: ${where}"${it.text}" shows a number with no source.`);
  return r;
}

/** 2. Stars: the plate needs GitHub's weekly data or the user's typed points; typed points are marked. */
export function checkStars(spec, stars) {
  const r = out(), wants = (spec.scenes ?? []).some((s) => s.plate === "stars");
  if (!wants) return r;
  if (!stars) r.errors.push(`stars: the film has a stars scene but no stars file. Run read-stars.mjs owner/repo (GitHub, through gh), or type the numbers: read-stars.mjs --given "YYYY-MM-DD=N,...". Otherwise remove the stars scene. Stars are never estimated.`);
  else if (stars.source === "github" && !(Array.isArray(stars.weeks) && stars.weeks.length)) r.errors.push(`stars: ${spec.stars} has no weekly counts; read it again with read-stars.mjs.`);
  else if (stars.source === "given" && !(Array.isArray(stars.points) && stars.points.length >= 2)) r.errors.push(`stars: typed stars need at least two points (a start and an end) to draw a line.`);
  else if (!["github", "given"].includes(stars.source)) r.errors.push(`stars: ${spec.stars} is not from read-stars.mjs (source must be "github" or "given").`);
  return r;
}
/** 2b. Typed stars on screen say "given by you" in the running head and the source line. */
export function checkGivenMarked(items, stars, where = "") {
  const r = out();
  if (stars?.source !== "given") return r;
  const ts = items.filter((x) => x.kind === "text");
  const head = ts.some((x) => x.role === "head" && /given by you/i.test(x.text)), src = ts.some((x) => x.role === "source" && /given by you/i.test(x.text));
  if (!head || !src) r.errors.push(`stars: ${where}the stars were typed by the user, but the ${!head ? "running head" : "source line"} does not say "given by you".`);
  return r;
}

/** 3. Identities: possible duplicates are shown and decided before render, never merged silently. */
export function checkIdentities(histories, spec) {
  const r = out();
  for (const [key, h] of Object.entries(histories)) {
    const pairs = openPairs(h, spec);
    if (pairs.length) r.errors.push(`identities: ${pairs.length} name pair${pairs.length > 1 ? "s" : ""} in ${key === "main" ? spec.history : key} may be the same person. Show them to the user, then add their answer to film.json: "aliases": { "${pairs[0].name}": "${pairs[0].same}" } to merge, or "keepSeparate": [["${pairs[0].name}", "${pairs[0].same}"]] to keep apart.\n${pairs.map((m) => `    - "${m.name}" and "${m.same}": ${m.why}`).join("\n")}`);
  }
  const names = new Set(Object.values(histories).flatMap((h) => h.people.list.map((p) => p.name)));
  for (const [from, to] of Object.entries(spec.aliases ?? {})) if (!names.has(from)) r.warnings.push(`identities: aliases names "${from}", who is not in the history.`); else if (!names.has(to)) r.warnings.push(`identities: "${from}" merges into "${to}", who has no commits under that name; the credits will show "${to}".`);
  return r;
}

/** 4. Look-alike guard: the cells stay clear of GitHub's greens; "GitHub" appears only in a source line. */
export const LOOKALIKE_DE = 5;   // OKLab ΔE x100; moss's nearest step is 7.2, GitHub's own steps sit 1.7-14 apart
export function checkLookalike(palette) {
  const r = out();
  const close = palette.ramp.slice(1).map((c, i) => ({ c, i: i + 1, d: Math.min(...GITHUB_GREENS.map((g) => deltaEok(c, g))) })).filter((x) => x.d < LOOKALIKE_DE);
  if (close.length >= 2 || close.some((x) => x.d < 2.5)) r.errors.push(`look-alike: ${close.length} cell tones (${close.map((x) => `step ${x.i} ${x.c}`).join(", ")}) are within ΔE ${LOOKALIKE_DE} of GitHub's contribution greens. The film must not look like a GitHub screenshot: use moss or another palette, or an accent with a different hue or depth.`);
  else if (close.length) r.warnings.push(`look-alike: cell tone ${close[0].c} is close to one of GitHub's greens.`);
  return r;
}
export function checkNoGithubText(items, where = "") {
  const r = out();
  for (const it of items.filter((x) => x.kind === "text" && x.role !== "source" && /git\s?hub|octocat/i.test(x.text))) r.errors.push(`look-alike: ${where}"${it.text}" names GitHub outside the source line; nothing on a plate may suggest GitHub made it.`);
  return r;
}

/** 6. Secrets: every string that reaches the screen is scanned. */
export function checkSecrets(strings) {
  const r = out();
  for (const s of strings) for (const h of scanText(s.text ?? s)) r.errors.push(`secrets: ${s.where ? s.where + " " : ""}contains what looks like a ${h.rule} (${h.match}); take it out.`);
  return r;
}

/** 5. Layout: fit, collisions, safe areas and type size (the shared lint checks, run on the probe before encoding), and text contrast on the paper. */
export const SAFE = {
  "16:9": { label: "16:9 frame", insets: { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 } },
  "9:16": { label: "9:16 Reels/Shorts/TikTok text area", insets: { top: 0.12, right: 0.06, bottom: 0.22, left: 0.06 } },
};
export const MIN_TYPE = { headline: 0.04, numeral: 0.05, title: 0.05 };
export function checkLayout(items, { W, H, fmt, ground, where = "" }) {
  const r = out(), profile = { id: fmt, keepouts: [], ...SAFE[fmt] };
  const fails = [
    ...checkOverflow({ items, where }),
    ...checkCollisions({ items, where }),
    ...checkSafeArea({ items, W, H, profile, where }),
    ...checkMinType({ items, W, H, minType: MIN_TYPE, floor: 0.026, where }),
  ].filter((c) => c.status === "fail");
  for (const f of fails) r.errors.push(`${f.id === "C2" ? "fit" : f.id === "C3" ? "collision" : f.id === "C4" ? "safe area" : "type size"}: ${f.message}`);
  // text tone against the paper (the pixel measurement on the rendered film follows in quality-report.md)
  for (const t of items.filter((x) => x.kind === "text" && x.fg)) {
    const need = t.size >= 0.03 * Math.min(W, H) ? 3 : 4.5, k = contrast(t.fg, ground);
    if (k < need) r.errors.push(`contrast: ${where}"${t.text}" is ${k.toFixed(1)}:1 on the paper (needs ${need}:1); use a darker ink or another palette.`);
  }
  return r;
}
export { numbersIn };

/** 7. Release flags: every release (or group of releases) has its label, and labels keep a clear gap. */
export const FLAG_GAP = 12;
export function checkFlags(items, where = "") {
  const r = out();
  const m = items.find((x) => x.kind === "meta" && x.name === "flags");
  if (m && m.placed < m.total) r.errors.push(`crowding: ${where}${m.total - m.placed} release flag${m.total - m.placed > 1 ? "s have" : " has"} no room for a label.`);
  const fl = items.filter((x) => x.kind === "meta" && x.name === "flag");
  for (let i = 0; i < fl.length; i++) for (let j = i + 1; j < fl.length; j++) {
    const a = fl[i], b = fl[j];
    const dx = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1), dy = Math.max(a.y0, b.y0) - Math.min(a.y1, b.y1);
    if (dx < FLAG_GAP && dy < FLAG_GAP) r.errors.push(`crowding: ${where}two release labels sit ${Math.max(0, Math.round(Math.max(dx, dy)))} px apart (at least ${FLAG_GAP} px).`);
  }
  return r;
}

/** 8. Fill: a chart plate's drawing and labels span at least this share of the room it was given. */
export const MIN_FILL = 0.5;
export function checkFill(items, where = "") {
  const r = out();
  const c = items.find((x) => x.kind === "meta" && x.name === "content");
  if (!c) return r;
  const inside = items.filter((x) => (x.kind === "text" || x.kind === "art" || (x.kind === "meta" && x.name === "flag")) && x.y1 > c.y0 - 4 && x.y0 < c.y1 + 4 && x.x1 > c.x0 && x.x0 < c.x1);
  if (!inside.length) return r;
  const span = Math.min(c.y1, Math.max(...inside.map((x) => x.y1))) - Math.max(c.y0, Math.min(...inside.map((x) => x.y0)));
  const share = span / (c.y1 - c.y0);
  if (share < MIN_FILL) r.errors.push(`empty space: ${where}the chart and its labels fill ${Math.round(share * 100)}% of the plate's height (at least ${Math.round(MIN_FILL * 100)}%).`);
  return r;
}
