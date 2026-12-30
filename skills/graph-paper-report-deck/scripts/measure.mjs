// Text measuring for graph-paper-report-deck: advance widths of the bundled faces at the settings the
// style uses (metrics.mjs, from tools/make-metrics.py), and line estimates that break where Chrome does
// (deck/measure.mjs). In a display role, a `*highlighted*` phrase is one ink block that never breaks
// (an inline-block with 0.12 em of padding each side), so its words are glued and its padding counted;
// `**bold**` is measured in the bold face. A brand face has no table: it is fitted with the advances the
// build measured in Chrome (deck/faces.mjs; a wide fallback without Chrome).
import { METRICS } from "./metrics.mjs";
import { wrapLines, wordsOf, pieces, advancesWidth, symbolAdvance, faceHas } from "./deck/measure.mjs";
import { SETS } from "./palettes.mjs";

export const plain = (t) => String(t ?? "").replace(/\*\*(?=\S)([^*]+?)(?<=\S)\*\*/g, "$1").replace(/\*(?=\S)([^*]+?)(?<=\S)\*/g, "$1");

const ROOT = new URL("../", import.meta.url);

// An unknown character in a bundled table counts as this share of the size.
const AVG = { display: 0.68, strong: 0.72, body: 0.6, bold: 0.64, mono: 0.7 };
const SLOT = { display: "display", strong: "display", body: "body", bold: "body", mono: "mono" };
const NBSP = "\u00A0";
// stand-ins that measure as the character they hold but give the wrap no break after it
const HOLD = { "-": "\u2011", "/": "\u2215", "–": "\uE001", "—": "\uE002" };
const HELD = Object.fromEntries(Object.entries(HOLD).map(([k, v]) => [v, k]));
/** The horizontal padding of a highlight block, each side (em). */
export const EM_PAD = 0.12;

export const setOf = (theme) => SETS[theme.fonts.name] ?? SETS.report;

function face(theme, role) {
  const f = theme.fonts[SLOT[role]] ?? theme.fonts.body;
  const s = setOf(theme);
  const wght = role === "display" ? s.display.wght : role === "strong" ? s.strong.wght : role === "bold" ? s.bold.wght : role === "mono" ? s.mono.wght : s.body.wght;
  const track = role === "display" || role === "strong" ? s.display.track : role === "mono" ? s.mono.track : 0;
  return { font: f, table: METRICS[`${f.family}/${wght}`] ?? null, track, upper: role === "mono", wght };
}

/** Width in px of `text` (plain, no markup) in `role` at `size` px. */
export function measure(theme, role, text, size) {
  const f = face(theme, role);
  const t = f.upper ? String(text).toUpperCase() : String(text);
  // a brand face: the advances the build measured
  if (!f.table) return advancesWidth([...t].map((c) => (c === NBSP ? " " : HELD[c] ?? c)).join(""), { font: f.font, size, tracking: f.track });
  let em = 0, n = 0;
  // a character outside the table, or one the face lacks (drawn by the engine's stand-in), counts at the
  // wider of the role's average and the stand-in's advance (deck/measure.mjs symbolAdvance)
  const opts = { table: f.table, em: AVG[role], has: f.font.file && !f.font.brand ? faceHas(new URL(f.font.file, ROOT)) : null, weight: f.wght };
  for (const c of t) { const ch = c === NBSP ? " " : HELD[c] ?? c; em += symbolAdvance(ch, opts); n++; }
  return (em + f.track * n) * size * 1.02;
}

/** Runs of `text`: { text, role, em } with `*em*` flagged and `**bold**` in the bold role. */
export function runsOf(text, role) {
  const bold = role === "display" ? "strong" : role === "body" ? "bold" : role;
  const out = [];
  const re = /\*\*(?=\S)([^*]+?)(?<=\S)\*\*|\*(?=\S)([^*]+?)(?<=\S)\*/g;
  let at = 0, m;
  const s = String(text ?? "");
  while ((m = re.exec(s))) {
    if (m.index > at) out.push({ text: s.slice(at, m.index), role, em: false });
    out.push(m[1] !== undefined ? { text: m[1], role: bold, em: false } : { text: m[2], role, em: true });
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push({ text: s.slice(at), role, em: false });
  return out;
}

/**
 * The text as Chrome will wrap it, with a width function for its pieces. In a display role a
 * highlighted run is glued (no-break spaces) and its first and last characters carry the block's padding.
 */
function prepared(theme, text, role, size) {
  const glue = role === "display" || role === "strong";
  const rs = runsOf(text, role);
  // a headline with a highlight is set word by word (layouts.mjs, disp): no break inside a word
  const whole = glue && rs.some((r) => r.em);
  const chars = []; // [ch, role, extra px]
  for (const r of rs) {
    let tx = r.em && glue ? r.text.replace(/ /g, NBSP) : r.text;
    if (whole) tx = tx.replace(/[-/–—]/g, (c) => HOLD[c]);
    const cs = [...tx];
    cs.forEach((ch, i) => {
      let extra = 0;
      if (r.em && glue) { if (i === 0) extra += EM_PAD * size; if (i === cs.length - 1) extra += EM_PAD * size; }
      chars.push([ch, r.role, extra]);
    });
  }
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
      const pw = word.slice(at, at + n).reduce((a, [ch, r, x]) => a + one(ch, r) + x, 0);
      at += n;
      w.set(p, Math.max(w.get(p) ?? 0, pw));
    }
    word = [];
  };
  for (const c of chars) { if (/[ \t\n\r\f]/.test(c[0])) flush(); else word.push(c); }
  flush();
  return { str, width: (p) => w.get(p) ?? measure(theme, role, p, size), space: measure(theme, role, " ", size) };
}

/** Lines greedy wrap gives `text` (with markup) at `size` in `width` px; 99 if a piece is wider than the line. */
export function lineCount(theme, role, text, size, width) {
  if (!plain(text).trim()) return 0;
  const p = prepared(theme, text, role, size);
  const n = wrapLines(p.str.trim(), { max: width * 0.97, width: p.width, space: p.space });
  return n === Infinity ? 99 : n;
}

/** The width of the widest line of `text` when it wraps in `width` px (greedy, as lineCount). */
export function widestLine(theme, role, text, size, width) {
  const p = prepared(theme, text, role, size);
  let best = 0, x = 0;
  for (const word of wordsOf(p.str.trim())) {
    pieces(word).forEach((pc, k) => {
      const pw = p.width(pc), gap = k === 0 && x > 0 ? p.space : 0;
      if (x === 0) x = pw;
      else if (x + gap + pw <= width * 0.97) x += gap + pw;
      else { best = Math.max(best, x); x = pw; }
    });
  }
  return Math.max(best, x);
}

/** The width of one unbroken line of `text` (with markup). */
export function lineWidth(theme, role, text, size) {
  return widestLine(theme, role, text, size, 1e9);
}

/** Height in px of a block: lines × size × line height. */
export const blockH = (theme, role, text, size, width, lh) => (text ? lineCount(theme, role, text, size, width) * size * lh : 0);

/** A size ladder from max down to min (both included). */
export function ladder(max, min) {
  const out = [];
  for (let v = Math.round(max); v > min; v -= v > 160 ? 8 : v > 90 ? 4 : 2) out.push(v);
  out.push(Math.round(min));
  return out;
}

/** The first size on the ladder for which ok(size) holds, else the floor. */
export const fitSize = (max, min, ok) => ladder(max, min).find(ok) ?? Math.round(min);
