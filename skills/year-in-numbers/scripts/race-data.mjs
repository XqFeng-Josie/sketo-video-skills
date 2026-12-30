// Race data: a CSV (long or wide) → a table of periods × entities. Every value comes from the file;
// the only numbers made here are sums/means of rows in one period (when asked), running totals
// (when asked) and straight-line values for periods or cells the file leaves empty between two
// known values, which are reported.
import { daysIn } from "./numbers.mjs";

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const KINDS = ["day", "month", "quarter", "year"]; // fine → coarse
const ok = (y, m, d) => y >= 1000 && y <= 9999 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(y, m);

/**
 * A period from a date cell: { kind: year|quarter|month|day, y, m, d } (m, d = the period's first day),
 * or null. order: "mdy" or "dmy" for 3/15/2024-style dates (ambiguous otherwise).
 */
export function parsePeriod(s, order) {
  const v = String(s ?? "").trim();
  let m;
  if ((m = /^(\d{4})$/.exec(v))) return { kind: "year", y: +m[1], m: 1, d: 1 };
  if ((m = /^(\d{4})\s*[-/ ]?\s*Q([1-4])$/i.exec(v)) || (m = /^Q([1-4])\s*[-/ ]?\s*(\d{4})$/i.exec(v))) {
    const [y, q] = /^Q/i.test(v) ? [+m[2], +m[1]] : [+m[1], +m[2]];
    return { kind: "quarter", y, m: q * 3 - 2, d: 1 };
  }
  if ((m = /^(\d{4})[-/.](\d{1,2})$/.exec(v))) return ok(+m[1], +m[2], 1) ? { kind: "month", y: +m[1], m: +m[2], d: 1 } : null;
  if ((m = /^([A-Za-z]{3,9})\.?[\s-]+(\d{4})$/.exec(v))) {
    const i = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    const full = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"][i];
    if (i < 0 || (m[1].length > 3 && !full.startsWith(m[1].toLowerCase()))) return null;
    return { kind: "month", y: +m[2], m: i + 1, d: 1 };
  }
  if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[ T].*)?$/.exec(v))) return ok(+m[1], +m[2], +m[3]) ? { kind: "day", y: +m[1], m: +m[2], d: +m[3] } : null;
  if ((m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(v)) && order) {
    const [mo, d] = order === "mdy" ? [+m[1], +m[2]] : [+m[2], +m[1]];
    return ok(+m[3], mo, d) ? { kind: "day", y: +m[3], m: mo, d } : null;
  }
  return null;
}

/** The period that contains p at a coarser kind. */
export function bucket(p, kind) {
  if (kind === "year") return { kind, y: p.y, m: 1, d: 1 };
  if (kind === "quarter") return { kind, y: p.y, m: Math.floor((p.m - 1) / 3) * 3 + 1, d: 1 };
  if (kind === "month") return { kind, y: p.y, m: p.m, d: 1 };
  return { ...p, kind };
}
const keyOf = (p) => Date.UTC(p.y, p.m - 1, p.d);
const isoOf = (p) => `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
/** The next period of a regular kind. */
function nextOf(p) {
  if (p.kind === "year") return { ...p, y: p.y + 1 };
  const step = p.kind === "quarter" ? 3 : 1, m = p.m + step;
  return m > 12 ? { ...p, y: p.y + 1, m: m - 12 } : { ...p, m };
}

/** How a period is named on screen in a locale ("Mar 2024", "2024年3月", "Q3 2024"). */
export function periodLabel(p, locale = "en-US") {
  const zh = /^zh/i.test(locale), date = new Date(keyOf(p));
  if (p.kind === "year") return String(p.y);
  if (p.kind === "quarter") { const q = (p.m + 2) / 3; return zh ? `${p.y}年第${q}季度` : `Q${q} ${p.y}`; }
  if (zh) return p.kind === "month" ? `${p.y}年${p.m}月` : `${p.y}年${p.m}月${p.d}日`;
  const o = p.kind === "month" ? { month: "short", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" };
  return new Intl.DateTimeFormat(locale, { ...o, timeZone: "UTC" }).format(date);
}

/** A number cell: 1,234.5 · $12,000 · 12% · (40) → −40. Blank/NA → null; anything else → NaN. */
export function parseNumber(s, decimal = ".") {
  let v = String(s ?? "").trim();
  if (v === "" || /^(na|n\/a|nan|null|none|-|—|–)$/i.test(v)) return null;
  const neg = /^\(.*\)$/.test(v);
  v = v.replace(/^\(|\)$/g, "").replace(/[\s $€£¥₹%]/g, "");
  v = decimal === "," ? v.replace(/\./g, "").replace(",", ".") : v.replace(/,/g, "");
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(v)) return NaN;
  return (neg ? -1 : 1) * Number(v);
}
const decimalsOf = (s) => { const m = /[.,](\d+)\s*%?\)?$/.exec(String(s).trim()); return m && !/,\d{3}$/.test(String(s).trim()) ? Math.min(2, m[1].length) : 0; };

/**
 * rows: from parseCsv. cols: { date, name?, value?, group?, include?: [wide columns], period?, combine?: sum|mean|max|last,
 *   cumulative?, missing?: gap|zero, decimal?, dateOrder?, locale? }.
 * Long format when name and value are given, else wide (every other column is an entity).
 * Returns { kind, periods: [{ iso, label }], entities: [{ name, group }], values[period][entity] (null = absent),
 *   decimals, notes: [what was filled or combined], errors }.
 */
export function buildTable(rows, cols = {}) {
  const errors = [], notes = [];
  const { date, name, value, group, period, combine, cumulative = false, missing = "gap", decimal = ".", dateOrder, locale = "en-US" } = cols;
  const fail = () => ({ kind: null, periods: [], entities: [], values: [], decimals: 0, notes, errors });
  if (!rows.length) { errors.push("the CSV has no rows under its header"); return fail(); }
  const head = Object.keys(rows[0]);
  for (const [k, c] of [["date", date], ["name", name], ["value", value], ["group", group]])
    if (c !== undefined && !head.includes(c)) errors.push(`no column "${c}" (${k}); the columns are ${head.join(", ")}`);
  if (!date) errors.push(`columns.date is required; the columns are ${head.join(", ")}`);
  if ((name === undefined) !== (value === undefined)) errors.push("long format needs both columns.name and columns.value (wide format: neither)");
  if (period !== undefined && !KINDS.includes(period)) errors.push(`period "${period}": use ${KINDS.join(", ")}`);
  if (combine !== undefined && !["sum", "mean", "max", "last"].includes(combine)) errors.push(`combine "${combine}": use sum, mean, max or last`);
  if (!["gap", "zero"].includes(missing)) errors.push(`missing "${missing}": use gap or zero`);
  if (errors.length) return fail();

  const long = name !== undefined;
  const entityCols = long ? [] : (cols.include ?? head.filter((h) => h !== date && h !== group && h.trim() !== ""));
  for (const c of entityCols) if (!head.includes(c)) errors.push(`include: no column "${c}"`);
  // cells: [periodKey, entityName, value, rowNo]
  const cells = [], kinds = new Set(), groups = new Map();
  let decimals = 0;
  rows.forEach((r, i) => {
    const row = i + 2;
    const p0 = parsePeriod(r[date], dateOrder);
    if (!p0) { errors.push(`row ${row}: "${r[date]}" in ${date} is not a date (use 2024, 2024-Q3, 2024-03, Mar 2024 or 2024-03-15${dateOrder ? "" : "; for 3/15/2024 set dateOrder"})`); return; }
    kinds.add(p0.kind);
    const push = (ent, raw) => {
      const v = parseNumber(raw, decimal);
      if (Number.isNaN(v)) { errors.push(`row ${row}: "${raw}" for ${ent} is not a number`); return; }
      if (v === null) return;
      if (v < 0) { errors.push(`row ${row}: ${ent} is negative (${raw}); a race draws bars from zero, so values must be 0 or more`); return; }
      decimals = Math.max(decimals, decimalsOf(raw));
      cells.push([p0, ent, v, row]);
    };
    if (long) {
      const ent = String(r[name]).trim();
      if (!ent) { errors.push(`row ${row}: the ${name} cell is empty`); return; }
      if (group) {
        const g = String(r[group]).trim(), was = groups.get(ent);
        if (was !== undefined && was !== g) errors.push(`row ${row}: ${ent} is in ${group} "${g}" here but "${was}" above; an entity keeps one group`);
        else groups.set(ent, g);
      }
      push(ent, r[value]);
    } else for (const c of entityCols) push(c, r[c]);
  });
  if (kinds.size > 1) {
    const ordered = KINDS.filter((k) => kinds.has(k));
    if (!period) errors.push(`the dates mix kinds (${ordered.join(", ")}); make them one kind, or set period to "${ordered[ordered.length - 1]}" to group them`);
  }
  if (errors.length) return fail();
  const finest = KINDS.find((k) => kinds.has(k));
  const kind = period ?? [...kinds][0];
  if (KINDS.indexOf(kind) < KINDS.indexOf(KINDS.find((k) => kinds.has(k) && KINDS.indexOf(k) >= KINDS.indexOf(finest)))) {
    errors.push(`period "${kind}" is finer than the dates in the file (${[...kinds].join(", ")})`);
    return fail();
  }

  // group cells by (period, entity)
  const ents = [], entIdx = new Map(), slot = new Map();
  for (const [p0, ent, v, row] of cells) {
    const p = bucket(p0, kind), k = keyOf(p);
    if (!entIdx.has(ent)) { entIdx.set(ent, ents.length); ents.push(ent); }
    const id = `${k}|${ent}`;
    const s = slot.get(id);
    if (s) {
      if (!combine) { errors.push(`row ${row}: ${ent} appears twice for ${periodLabel(p, locale)} (also row ${s.rows[0]}); set combine to "sum", "mean", "max" or "last"`); continue; }
      s.vals.push(v); s.rows.push(row);
    } else slot.set(id, { p, k, ent, vals: [v], rows: [row] });
  }
  if (!long && cols.include) for (const c of cols.include) if (!entIdx.has(c)) { entIdx.set(c, ents.length); ents.push(c); }
  if (errors.length) return fail();
  if (combine && [...slot.values()].some((s) => s.vals.length > 1)) notes.push(`rows in the same ${kind} were combined (${combine})`);
  if (combine === "mean") decimals = Math.max(decimals, 1);

  // the periods, sorted; regular kinds get missing periods filled in
  const byKey = new Map();
  for (const s of slot.values()) byKey.set(s.k, s.p);
  let periods = [...byKey.entries()].sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  if (kind !== "day" && periods.length) {
    const full = [periods[0]], last = keyOf(periods[periods.length - 1]);
    while (keyOf(full[full.length - 1]) < last) full.push(nextOf(full[full.length - 1]));
    const gaps = full.filter((p) => !byKey.has(keyOf(p)));
    if (gaps.length) notes.push(`no rows for ${gaps.slice(0, 6).map((p) => periodLabel(p, locale)).join(", ")}${gaps.length > 6 ? ` and ${gaps.length - 6} more` : ""}; values there are drawn on a straight line between the periods around them`);
    periods = full;
  }
  if (periods.length < 2) { errors.push("the data needs at least two periods (dates) to race"); return fail(); }
  const pIdx = new Map(periods.map((p, i) => [keyOf(p), i]));
  const values = periods.map(() => ents.map(() => null));
  for (const s of slot.values()) {
    const vs = s.vals, v = combine === "mean" ? vs.reduce((a, b) => a + b, 0) / vs.length : combine === "max" ? Math.max(...vs) : combine === "last" ? vs[vs.length - 1] : vs.reduce((a, b) => a + b, 0);
    values[pIdx.get(s.k)][entIdx.get(s.ent)] = Math.round(v * 1e9) / 1e9;
  }
  // fill: straight line between known values; absent outside an entity's run (or zero if asked)
  let filled = 0;
  for (let e = 0; e < ents.length; e++) {
    const known = values.map((r, i) => (r[e] === null ? -1 : i)).filter((i) => i >= 0);
    for (let k = 0; k + 1 < known.length; k++) {
      const a = known[k], b = known[k + 1];
      for (let i = a + 1; i < b; i++) { values[i][e] = Math.round((values[a][e] + ((values[b][e] - values[a][e]) * (i - a)) / (b - a)) * 1e9) / 1e9; filled++; }
    }
    if (missing === "zero") for (const r of values) if (r[e] === null) r[e] = 0;
  }
  if (filled) notes.push(`${filled} empty cell${filled > 1 ? "s" : ""} between two known values ${filled > 1 ? "were" : "was"} drawn on a straight line`);
  if (cumulative) {
    for (let e = 0; e < ents.length; e++) { let run = null; for (const r of values) { if (r[e] !== null) run = Math.round(((run ?? 0) + r[e]) * 1e9) / 1e9; r[e] = run; } }
    notes.push("values are running totals (cumulative)");
  }
  return {
    kind, periods: periods.map((p) => ({ iso: isoOf(p), label: periodLabel(p, locale) })),
    entities: ents.map((n) => ({ name: n, group: groups.get(n) ?? null })), values, decimals, notes, errors,
  };
}
