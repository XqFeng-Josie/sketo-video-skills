#!/usr/bin/env node
// Add up a CSV/TSV log so the recap's numbers are computed, never estimated.
// Usage: node aggregate.mjs <file.csv> --date=<column> [--value=<column> | --count] [--category=<column>] [--name=<column>] [--year=2026]
// Prints JSON: rows, year, sum, months[12], activeDays, days{date: value}, longestStreak, bestDay, bestMonth,
// categories[{name, count, sum}], top[5]. Exit 1 on bad input.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { longestStreak, daysIn } from "./numbers.mjs";

/** Rows as objects keyed by the header. Handles quotes, "" escapes, commas or tabs. */
export function parseCsv(text) {
  const raw = String(text), src = raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw; // drop a byte-order mark
  const firstLine = src.split(/\r?\n/, 1)[0];
  const sep = (firstLine.match(/\t/g) ?? []).length > (firstLine.match(/,/g) ?? []).length ? "\t" : ",";
  const rows = [];
  let row = [], cell = "", q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') q = false; else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") { if (ch === "\r" && src[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += ch;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  const data = rows.filter((r) => r.some((c) => c.trim() !== ""));
  const head = (data.shift() ?? []).map((h) => h.trim());
  return data.map((r) => Object.fromEntries(head.map((h, k) => [h, (r[k] ?? "").trim()])));
}

const round = (v) => Math.round(v * 1e6) / 1e6;
function isoDate(s) {
  const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(String(s).trim());
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return null;
  return `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function aggregate(rows, { date, value, count = false, category, name, year } = {}) {
  if (!rows.length) throw new Error("the file has no rows under its header");
  const cols = Object.keys(rows[0]);
  for (const [k, c] of [["date", date], ["value", value], ["category", category], ["name", name]])
    if (c !== undefined && !cols.includes(c)) throw new Error(`no column "${c}" for --${k}; the columns are ${cols.join(", ")}`);
  if (!date) throw new Error(`--date is required; the columns are ${cols.join(", ")}`);
  const useCount = count || !value;
  const recs = rows.map((r, i) => {
    const d = isoDate(r[date]);
    if (!d) throw new Error(`row ${i + 2}: "${r[date]}" is not a date (use YYYY-MM-DD)`);
    let v = 1;
    if (!useCount) {
      const s = String(r[value]).replace(/[,\s]/g, "");
      v = Number(s);
      if (s === "" || !Number.isFinite(v)) throw new Error(`row ${i + 2}: "${r[value]}" in ${value} is not a number`);
    }
    return { date: d, value: v, category: category ? r[category] : undefined, name: name ? r[name] : undefined };
  });
  const years = [...new Set(recs.map((r) => +r.date.slice(0, 4)))];
  const y = year ?? (years.length === 1 ? years[0] : Math.max(...years));
  const inYear = recs.filter((r) => +r.date.slice(0, 4) === y);
  const months = Array.from({ length: 12 }, (_, k) => ({ month: k + 1, value: 0 }));
  const days = {}, cats = new Map();
  for (const r of inYear) {
    months[+r.date.slice(5, 7) - 1].value += r.value;
    days[r.date] = (days[r.date] ?? 0) + r.value;
    if (category) { const c = cats.get(r.category) ?? { name: r.category, count: 0, sum: 0 }; c.count++; c.sum += r.value; cats.set(r.category, c); }
  }
  months.forEach((m) => (m.value = round(m.value)));
  for (const k of Object.keys(days)) days[k] = round(days[k]);
  const sortedDays = Object.keys(days).sort();
  const bestDay = sortedDays.reduce((b, d) => (!b || days[d] > b.value ? { date: d, value: days[d] } : b), null);
  const bestMonth = months.reduce((b, m) => (m.value > b.value ? m : b), months[0]);
  return {
    rows: inYear.length, skippedOtherYears: recs.length - inYear.length, year: y, measure: useCount ? "rows counted" : `sum of ${value}`,
    sum: round(inYear.reduce((a, r) => a + r.value, 0)), months, activeDays: sortedDays.length, longestStreak: longestStreak(sortedDays),
    bestDay, bestMonth: { month: bestMonth.month, value: bestMonth.value },
    categories: [...cats.values()].map((c) => ({ ...c, sum: round(c.sum) })).sort((a, b) => (useCount ? b.count - a.count : b.sum - a.sum) || a.name.localeCompare(b.name)),
    top: useCount ? [] : [...inYear].sort((a, b) => b.value - a.value).slice(0, 5).map((r) => ({ date: r.date, value: r.value, ...(name ? { name: r.name } : {}) })),
    days: Object.fromEntries(sortedDays.map((d) => [d, days[d]])),
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const file = args.find((a) => !a.startsWith("--"));
  const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
  try {
    if (!file) throw new Error("Usage: node aggregate.mjs <file.csv> --date=<column> [--value=<column> | --count] [--category=<column>] [--name=<column>] [--year=2026]");
    const out = aggregate(parseCsv(readFileSync(file, "utf8")), {
      date: opt("date"), value: opt("value"), count: args.includes("--count"), category: opt("category"), name: opt("name"), year: opt("year") ? Number(opt("year")) : undefined,
    });
    console.log(JSON.stringify(out, null, 1));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
