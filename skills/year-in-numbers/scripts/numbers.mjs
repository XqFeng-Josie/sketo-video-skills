// Number formatting, derived figures (shares, streaks, calendar levels) and line breaking.
// Browser-safe: render.mjs inlines this file (exports stripped) into the stage page, so the
// numbers drawn on the cards and the numbers checked in Node come from the same code.

const decimalsOf = (v) => { const s = String(v); const i = s.indexOf("."); return i < 0 || /e/i.test(s) ? 0 : Math.min(2, s.length - i - 1); };

/**
 * How a value is written, fixed by the final value so a count-up never changes shape.
 * opts: { decimals, compact, group (default true), lang }.
 */
function numberPlan(value, { decimals, compact = false, group = true, lang = "en" } = {}) {
  let div = 1, suffix = "";
  const a = Math.abs(value), zh = /^zh/i.test(lang);
  if (compact) {
    if (zh) { if (a >= 1e8) { div = 1e8; suffix = "亿"; } else if (a >= 1e4) { div = 1e4; suffix = "万"; } }
    else if (a >= 1e9) { div = 1e9; suffix = "B"; } else if (a >= 1e6) { div = 1e6; suffix = "M"; } else if (a >= 1e3) { div = 1e3; suffix = "K"; }
  }
  const d = decimals ?? (div > 1 ? 1 : decimalsOf(value));
  return { div, suffix, decimals: d, group };
}

function formatWith(v, plan) {
  const x = v / plan.div, neg = x < 0;
  const fixed = Math.abs(x).toFixed(plan.decimals);
  let [int, frac] = fixed.split(".");
  if (plan.group) int = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return `${neg ? "−" : ""}${int}${frac ? "." + frac : ""}${plan.suffix}`;
}

/** The value shown at progress k (0..1) of a count-up: rounded to what will be shown, exact at 1. */
function countAt(value, k, plan) {
  if (k >= 1) return value;
  const step = plan.div / 10 ** plan.decimals;
  return Math.round((value * Math.max(0, k)) / step) * step;
}

/** A formatted numeral as parts; digits get fixed-width slots (tabular figures in any font). */
function splitNumeral(str) { return [...str].map((ch) => ({ ch, digit: /[0-9]/.test(ch) })); }

/** Whole-number shares that add up to exactly 100 (largest remainder). */
function percents(values) {
  const sum = values.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return values.map(() => 0);
  const raw = values.map((v) => (v / sum) * 100), out = raw.map(Math.floor);
  let left = 100 - out.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) { if (left <= 0) break; out[i]++; left--; }
  return out;
}

const dayNum = (iso) => Math.round(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000);
/** The longest run of consecutive dates in a list of YYYY-MM-DD dates. */
function longestStreak(dates) {
  const ds = [...new Set(dates)].map(dayNum).sort((a, b) => a - b);
  let best = ds.length ? 1 : 0, run = 1;
  for (let i = 1; i < ds.length; i++) { run = ds[i] === ds[i - 1] + 1 ? run + 1 : 1; best = Math.max(best, run); }
  return best;
}

const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
/**
 * days: a list of YYYY-MM-DD dates, or { date: value }. All in one year.
 * Returns { mode: "month" | "year", year, month, days, firstWeekday (Mon = 0), active, level: { date: 1..4 }, streak }.
 */
function calendarModel(days) {
  const map = Array.isArray(days) ? Object.fromEntries(days.map((d) => [d, null])) : { ...days };
  const dates = Object.keys(map).filter((d) => map[d] === null || map[d] > 0).sort();
  const year = +dates[0].slice(0, 4), months = new Set(dates.map((d) => d.slice(0, 7)));
  const vals = dates.map((d) => map[d]).filter((v) => v !== null);
  const max = vals.length ? Math.max(...vals) : 0;
  const level = {};
  for (const d of dates) level[d] = map[d] === null || !max ? 4 : Math.min(4, Math.max(1, Math.ceil((4 * map[d]) / max)));
  const out = { mode: months.size === 1 ? "month" : "year", year, active: dates.length, level, streak: longestStreak(dates), valued: vals.length > 0 };
  if (out.mode === "month") {
    out.month = +dates[0].slice(5, 7);
    out.days = daysIn(year, out.month);
    out.firstWeekday = (new Date(Date.UTC(year, out.month - 1, 1)).getUTCDay() + 6) % 7;
  }
  return out;
}

const MONTHS_EN = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** 1-based month → "Aug" / "8月"; form "letter" → "A" / "8". */
function monthName(m, lang = "en", form = "short") {
  if (/^zh/i.test(lang)) return form === "letter" ? String(m) : `${m}月`;
  return form === "letter" ? MONTHS_EN[m - 1][0] : MONTHS_EN[m - 1];
}

const NO_START = /^[，。、；：！？）》」』”’,.;:!?)\]%]/;
/**
 * Break text into at most maxLines lines no wider than maxW, as evenly as possible.
 * measure(str) → width. CJK breaks between characters (never before closing punctuation).
 * Returns the lines, or null when it can't fit.
 */
function layoutLines(text, { measure, maxW, maxLines = 2, cjk = false }) {
  const str = String(text).trim();
  if (str.includes("\n")) { // the writer's own line breaks win when they fit
    const own = str.split(/\s*\n\s*/).filter(Boolean);
    return own.length <= maxLines && own.every((l) => measure(l) <= maxW) ? own : null;
  }
  if (measure(str) <= maxW) return [str];
  if (maxLines < 2) return null;
  // CJK: break between characters but keep runs of Latin letters/digits together
  const units = cjk ? str.match(/[A-Za-z0-9.,%'’\-]+\s*|\s+|./gu) : str.split(/\s+/);
  const join = (a) => (cjk ? a.join("").trim() : a.join(" "));
  let bestLines = null, bestScore = Infinity;
  const tryBreaks = (start, left, acc) => {
    if (left === 1) {
      const last = units.slice(start);
      if (!last.length) return;
      const line = join(last);
      if (cjk && NO_START.test(line)) return;
      const lines = [...acc, line], ws = lines.map(measure), w = Math.max(...ws);
      if (w > maxW) return;
      const mean = ws.reduce((a, b) => a + b, 0) / ws.length, sd = Math.sqrt(ws.reduce((a, b) => a + (b - mean) ** 2, 0) / ws.length);
      // no orphaned last word; in Chinese, prefer breaking after punctuation over splitting a phrase
      const soft = cjk ? lines.slice(0, -1).filter((l) => !/[，、。；：！？,;:!?·—]$/.test(l)).length * maxW * 0.3 : 0;
      const score = w + 0.5 * sd + soft + (ws[ws.length - 1] < mean * 0.35 ? maxW : 0);
      if (score < bestScore) { bestScore = score; bestLines = lines; }
      return;
    }
    for (let k = start + 1; k < units.length; k++) {
      const line = join(units.slice(start, k));
      if (cjk && NO_START.test(join(units.slice(k)))) continue;
      if (measure(line) > maxW) break;
      tryBreaks(k, left - 1, [...acc, line]);
    }
  };
  for (let n = 2; n <= maxLines && !bestLines; n++) tryBreaks(0, n, []);
  return bestLines;
}

export { numberPlan, formatWith, countAt, splitNumeral, percents, longestStreak, calendarModel, monthName, layoutLines, daysIn };
