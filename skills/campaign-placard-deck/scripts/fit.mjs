// Text measuring for campaign-placard-deck: advance widths of the bundled faces at the settings the style
// uses (metrics.mjs, from tools/make-metrics.py), line estimates that break where Chrome does
// (deck/measure.mjs), and display leading from the glyph ink of the characters a headline really has.
// A brand face has no table: it is fitted with the advances the build measured in Chrome
// (deck/faces.mjs; a wide fallback without Chrome) at the weight the style sets it in.
//
// Roles: display (capitals, the heavy face), sub (the same face a little narrower, for card titles and
// names), body, bold, mono (capitals, tracked), brush (lower case).
import { METRICS, INK, KERN } from "./metrics.mjs";
import { wordsOf, pieces, advancesWidth, symbolAdvance, faceHas } from "./deck/measure.mjs";
import { SETS, BRUSH, MARKS } from "./palettes.mjs";

const ROOT = new URL("../", import.meta.url);

export const plain = (t) => String(t ?? "").replace(/\*\*(?=\S)([^*]+?)(?<=\S)\*\*/g, "$1").replace(/\*(?=\S)([^*]+?)(?<=\S)\*/g, "$1");

// An unknown character in a bundled table counts as this share of the size.
const AVG = { display: 0.95, sub: 0.88, body: 0.62, bold: 0.66, mono: 0.6, brush: 0.5 };
const NBSP = " ";

export const setOf = (theme) => SETS[theme.fonts.name] ?? SETS.placard;
const isDisp = (role) => role === "display" || role === "sub";
const fontOf = (theme, role) => (isDisp(role) ? theme.fonts.display : role === "mono" ? theme.fonts.mono ?? theme.fonts.body : role === "brush" ? null : theme.fonts.body);

/** The CSS weight a role is set in: the pairing's, or for a brand face the heaviest weight it declares. */
export function weightOf(theme, role) {
  const s = setOf(theme);
  const f = fontOf(theme, role);
  if (f?.brand) {
    const ws = String(f.weight ?? "400").split(/\s+/).map(Number).filter(Number.isFinite);
    const max = Math.max(...ws, 100);
    return isDisp(role) ? max : role === "bold" ? Math.min(max, 700) : Math.min(max, 400) || max;
  }
  return isDisp(role) ? s.display.wght : role === "bold" ? s.bold.wght : role === "mono" ? s.mono.wght : role === "brush" ? 400 : s.body.wght;
}

/** The key of the bundled table for a role, or null (a brand face). */
function tableKey(theme, role) {
  if (role === "brush") return "Caveat Brush/400";
  const f = fontOf(theme, role);
  if (!f || f.brand) return null;
  if (f.family === "Archivo") return role === "display" ? `Archivo/${setOf(theme).display.wght}/${setOf(theme).display.wdth ?? 100}` : role === "sub" ? `Archivo/${setOf(theme).display.wght}/${setOf(theme).display.sub ?? 100}` : role === "bold" ? "Archivo/700/100" : "Archivo/400/100";
  if (f.family === "DM Mono") return "DM Mono/500";
  if (f.family === "Caprasimo") return "Caprasimo/400";
  return null;
}

export const isUpper = (role) => isDisp(role) || role === "mono";
const shown = (role, t) => (isUpper(role) ? String(t).toUpperCase() : role === "brush" ? String(t).toLowerCase() : String(t));
// a brand display face is set with no tracking (css.mjs), so it is measured with none
const trackOf = (theme, role) => (isDisp(role) ? (theme.fonts.display?.brand ? 0 : setOf(theme).display.track) : role === "mono" ? setOf(theme).mono.track : 0);

// the characters a role's bundled face draws: its own cmap, plus the marks its Archivo companion draws in
// the companion's unicode-range (MARKS, declared under the face's family by css.mjs)
const inRange = (range, cp) => range.split(/,\s*/).some((r) => { const [a, b] = r.replace(/^U\+/i, "").split("-").map((h) => parseInt(h, 16)); return cp >= a && cp <= (b ?? a); });
const HAS = new Map();
function hasOf(theme, role) {
  const f = role === "brush" ? BRUSH : fontOf(theme, role);
  if (!f?.file || f.brand) return null;
  const key = `${f.family}|${f.file}`;
  if (!HAS.has(key)) {
    const own = faceHas(new URL(f.file, ROOT));
    const marks = MARKS.filter(([family]) => family === f.family).map(([, , file, range]) => [faceHas(new URL(file, ROOT)), range]);
    HAS.set(key, (ch) => own(ch) || marks.some(([has, range]) => inRange(range, ch.codePointAt(0)) && has(ch)));
  }
  return HAS.get(key);
}

/** Width in px of `text` (plain, no markup) in `role` at `size` px. */
export function measure(theme, role, text, size) {
  const t = shown(role, text).replace(/ /g, " ");
  const key = tableKey(theme, role);
  const table = key ? METRICS[key] : null;
  const track = trackOf(theme, role);
  if (!table) return advancesWidth(t, { font: fontOf(theme, role), size, weight: weightOf(theme, role), tracking: track });
  const kern = KERN[key];
  let em = 0, n = 0, prev = "";
  // a character outside the table, or one the face lacks (drawn by the engine's stand-in), counts at the
  // wider of the role's average and the stand-in's advance (deck/measure.mjs symbolAdvance)
  const opts = { table, em: AVG[role], has: hasOf(theme, role), weight: weightOf(theme, role) };
  for (const ch of t) { em += symbolAdvance(ch, opts) + (kern?.[prev + ch] ?? 0); prev = ch; n++; }
  return (em + track * n) * size * 1.02;
}

/** The kerning (px) between two characters of a role at `size`, as measure() counts it. */
export function kernPx(theme, role, a, b, size) {
  const key = tableKey(theme, role);
  const k = key && KERN[key];
  if (!k || !a || !b) return 0;
  return (k[shown(role, a) + shown(role, b)] ?? 0) * size * 1.02;
}

/** Runs of `text`: { text, bold, em }, `**bold**` and `*em*` flagged. */
export function runsOf(text) {
  const out = [];
  const re = /\*\*(?=\S)([^*]+?)(?<=\S)\*\*|\*(?=\S)([^*]+?)(?<=\S)\*/g;
  let at = 0, m;
  const s = String(text ?? "");
  while ((m = re.exec(s))) {
    if (m.index > at) out.push({ text: s.slice(at, m.index), bold: false, em: false });
    out.push(m[1] !== undefined ? { text: m[1], bold: true, em: false } : { text: m[2], bold: false, em: true });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ text: s.slice(at), bold: false, em: false });
  return out;
}

/** The text as Chrome will wrap it (markup gone; bold body runs measured bold), with a width function. */
function prepared(theme, text, role, size) {
  const chars = [];
  for (const r of runsOf(text)) for (const ch of r.text) chars.push([ch, r.bold && role === "body" ? "bold" : role]);
  const str = chars.map((c) => c[0]).join("");
  const adv = new Map();
  const one = (ch, r) => { const k = r + ch; if (!adv.has(k)) adv.set(k, measure(theme, r, ch, size)); return adv.get(k); };
  const w = new Map();
  let word = [];
  const flush = () => {
    if (!word.length) return;
    const ws = word.map((c) => c[0]).join("");
    let at = 0;
    for (const p of pieces(ws)) {
      const n = [...p].length;
      const pw = word.slice(at, at + n).reduce((a, [ch, r], i, arr) => a + one(ch, r) + (i && arr[i - 1][1] === r ? kernPx(theme, r, arr[i - 1][0], ch, size) : 0), 0);
      at += n;
      w.set(p, Math.max(w.get(p) ?? 0, pw));
    }
    word = [];
  };
  for (const c of chars) { if (/[ \t\n\r\f]/.test(c[0])) flush(); else word.push(c); }
  flush();
  const space = measure(theme, role, " ", size);
  const last = (p) => [...p].pop(), first = (p) => [...p][0];
  // the space between two words, with the kerning of the space against the letters either side
  const gap = (a, b) => space + kernPx(theme, role, last(a), " ", size) + kernPx(theme, role, " ", first(b), size);
  return { str, width: (p) => w.get(p) ?? measure(theme, role, p, size), space, gap };
}

/** Greedy lines of prepared text in `max` px, as Chrome breaks them: [{ text, w }], or null when a piece is wider. */
function greedy(p, max) {
  const out = [];
  let cur = null;
  for (const word of wordsOf(p.str.trim())) {
    const ps = pieces(word);
    for (let k = 0; k < ps.length; k++) {
      const pc = ps[k], pw = p.width(pc);
      if (pw > max) return null;
      if (!cur) { cur = { text: pc, w: pw, end: pc }; continue; }
      const g = k === 0 ? p.gap(cur.end, pc) : 0;
      if (cur.w + g + pw <= max) { cur.text += (k === 0 ? " " : "") + pc; cur.w += g + pw; cur.end = pc; }
      else { out.push(cur); cur = { text: pc, w: pw, end: pc }; }
    }
  }
  if (cur) out.push(cur);
  return out;
}

/** Lines greedy wrap gives `text` (with markup) at `size` in `width` px; 99 if a piece is wider than the line. */
export function lineCount(theme, role, text, size, width) {
  if (!plain(text).trim()) return 0;
  const ls = greedy(prepared(theme, text, role, size), width * 0.97);
  return ls ? ls.length : 99;
}

/** The width of the widest line of `text` when it wraps in `width` px (greedy, as lineCount). */
export function widestLine(theme, role, text, size, width) {
  const ls = greedy(prepared(theme, text, role, size), width * 0.97) ?? greedy(prepared(theme, text, role, size), 1e9);
  return Math.max(0, ...ls.map((l) => l.w));
}

/** The width of one unbroken line of `text` (with markup). */
export const lineWidth = (theme, role, text, size) => widestLine(theme, role, text, size, 1e9);

/** A size ladder from max down to min (both included). */
export function ladder(max, min) {
  const out = [];
  for (let v = Math.round(max); v > min; v -= v > 160 ? 8 : v > 90 ? 4 : 2) out.push(v);
  out.push(Math.round(min));
  return out;
}

/** The first size on the ladder for which ok(size) holds, else the floor. */
export const fitSize = (max, min, ok) => ladder(max, min).find(ok) ?? Math.round(min);

// ---------------------------------------------------------------- leading from the glyph ink

/** The hard offset of hero type at `size` px: one flat misregistration, never more than 12 px. */
export const offsetPx = (size) => Math.max(3, Math.min(12, Math.round(size * 0.045)));

const BASE_LEAD = { "Archivo/900/125": 0.9, "Caprasimo/400": 0.96, "Caveat Brush/400": 1.02 };

/**
 * The line height (em) that keeps stacked lines of `text` apart: the highest ink top and the lowest ink
 * bottom among the characters it really has (capitals for display), plus 0.05 em of air and the offset
 * when the lines carry one. A brand face has no ink table: 1.12 em, which clears the caps and figures of
 * ordinary faces.
 */
export function leadFor(theme, role, text, { offset = 0, size = 100 } = {}) {
  const key = tableKey(theme, role === "sub" ? "display" : role);
  const ink = key ? INK[key] : null;
  const extra = offset ? offsetPx(size) / size : 0;
  if (!ink) return Math.round((1.12 + extra) * 100) / 100;
  const t = [...shown(role, plain(text))].filter((c) => c.trim());
  let top = role === "brush" ? 0.69 : 0.7, bot = role === "brush" ? -0.26 : -0.02;
  for (const c of t) { const g = ink[c]; if (g) { top = Math.max(top, g[1]); bot = Math.min(bot, g[0]); } }
  return Math.max(BASE_LEAD[key] ?? 1, Math.ceil((top - bot + 0.05 + extra) * 100) / 100);
}

/** Where the cap tops of a display line sit below its line box top (em), and where the baseline sits. */
export function capOff(theme, lead) {
  const key = tableKey(theme, "display");
  const f = key ? (key.startsWith("Caprasimo") ? [0.918, 0.229, 0.7] : [0.878, 0.21, 0.7]) : [0.95, 0.25, 0.72];
  const [a, d, c] = f;
  return { cap: (lead - (a + d)) / 2 + a - c, base: (lead - (a + d)) / 2 + a };
}

/** Height in px of a block: lines × size × line height. */
export const blockH = (theme, role, text, size, width, lh) => (plain(text).trim() ? lineCount(theme, role, text, size, width) * size * lh : 0);

export const words = (t) => plain(t).trim().split(/\s+/).filter(Boolean).length;

/** The lines greedy wrap gives `text` at `size` in `width` px, as plain strings (as lineCount breaks them). */
export function linesOf(theme, role, text, size, width) {
  const p = prepared(theme, text, role, size);
  return (greedy(p, width * 0.97) ?? greedy(p, 1e9)).map((l) => l.text);
}

/**
 * The width to give an element whose lines were fitted in `w` px: the estimate wraps at 97% of `w` with
 * advances 2% wide (3% for a measured brand face), so the element is set exactly that narrow and Chrome
 * breaks where the estimate did (kerning, across spaces too, is in the estimate).
 */
export function drawWidth(theme, role, w) {
  const f = role === "display" || role === "sub" ? theme.fonts.display : theme.fonts.body;
  // exact to the hundredth of a pixel, with half a pixel to spare for sub-pixel rounding
  return Math.round((w * 0.97 / (f?.brand ? 1.03 : 1.02) + 0.5) * 100) / 100;
}
