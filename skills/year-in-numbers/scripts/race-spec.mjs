// race.json: validation, defaults, the model the stage draws, entity colours and the checks that
// need no browser (colour-blind separation of neighbours, note reading time).
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parseCsv } from "./aggregate.mjs";
import { buildTable, parsePeriod, bucket } from "./race-data.mjs";
import { PALETTES, resolvePalette, hex, contrast, mix } from "./palettes.mjs";
import { worstDelta } from "./cvd.mjs";
import { deltaEok } from "./color.mjs";
import { segments, stepAt, positionsAt, timeOf, totalSeconds } from "./race-model.mjs";

// side: left/right margin; top/bottom: kept clear (9:16 keeps clear of the app's buttons)
export const RACE_FORMATS = {
  "16:9": { w: 1920, h: 1080, top: 76, bottom: 64, side: 104, file: "16x9", label: "16:9 video", phone: 844 },
  "9:16": { w: 1080, h: 1920, top: 210, bottom: 300, side: 76, file: "9x16", label: "9:16 video", phone: 390 },
};
export const SAME_MIN = 6;         // ΔEok (normal vision) between any two entities on screen in the same frame
export const CVD_MIN = 6;
export const LINE_MIN = 12;        // ΔEok (normal vision) between any two lines: thin marks need more than bars          // ΔEok between neighbouring bars, in every vision type (palette-advisor's floor)
export const PHONE_PX = 11;        // smallest size, in phone points, of names, values, the counter and notes
export const PHONE_PX_MINOR = 9;   // axis labels, the source line and the legend
const LIMITS = { title: 70, subtitle: 120, source: 140, name: 40, note: 140 };
const KEYS = ["data", "columns", "period", "combine", "cumulative", "missing", "decimal", "dateOrder", "chart", "title", "subtitle", "source", "name",
  "top", "others", "value", "lang", "locale", "palette", "colors", "type", "series", "entityColors", "colorBy", "labels", "notes",
  "secondsPerStep", "duration", "intro", "outro", "formats", "poster", "scale", "music"];

/** Seconds a note needs on screen: 1.2 s to notice, then about 4 words (or 9 Chinese characters) a second. */
export function readTime(text, lang = "en") {
  const s = String(text);
  if (/^zh/i.test(lang)) return Math.max(2, 1.2 + [...s.replace(/\s/g, "")].length / 9);
  return Math.max(2.2, 1.2 + s.trim().split(/\s+/).length / 4);
}

/** Read and check race.json and its CSV. Returns { errors, warnings, notes, spec, table, model, palette, baseDir }. */
export function loadRace(file) {
  const errors = [], warnings = [];
  let raw;
  try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { return { errors: [`can't read ${file}: ${e.message}`], warnings }; }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["race.json must be an object"], warnings };
  const baseDir = resolve(dirname(file));
  for (const k of Object.keys(raw)) if (!KEYS.includes(k)) errors.push(`unknown field "${k}" (fields: ${KEYS.join(", ")})`);
  const str = (k, req) => {
    const v = raw[k];
    if (v === undefined || v === null || v === "") { if (req) errors.push(`${k} is required${k === "source" ? ' (where the data comes from, e.g. "Company sales export, 2022-2025" or "Fictional data")' : ""}`); return ""; }
    if (typeof v !== "string") { errors.push(`${k} must be text`); return ""; }
    if (v.length > LIMITS[k]) errors.push(`${k} is ${v.length} characters; keep it under ${LIMITS[k]}`);
    return v.trim();
  };
  const spec = { title: str("title", true), subtitle: str("subtitle"), source: str("source", true), name: str("name") };
  spec.chart = raw.chart ?? "bars";
  if (!["bars", "line"].includes(spec.chart)) errors.push(`chart "${spec.chart}": use "bars" (bar chart race) or "line" (line race)`);
  spec.lang = raw.lang ?? "en";
  if (!/^(en|zh)(-.*)?$/i.test(spec.lang)) errors.push(`lang "${spec.lang}": use "en" or "zh"`);
  spec.zh = /^zh/i.test(spec.lang);
  spec.locale = raw.locale ?? (spec.zh ? "zh-CN" : "en-US");
  try { new Intl.NumberFormat(spec.locale); } catch { errors.push(`locale "${spec.locale}" is not a locale like en-US, en-GB, de-DE`); spec.locale = "en-US"; }
  spec.formats = raw.formats ?? ["16:9", "9:16"];
  if (!Array.isArray(spec.formats) || !spec.formats.length || spec.formats.some((f) => !RACE_FORMATS[f])) { errors.push(`formats ${JSON.stringify(raw.formats)}: a list of "16:9" and/or "9:16"`); spec.formats = ["16:9"]; }
  spec.palette = raw.palette ?? "paper";
  const pal = resolvePalette({ palette: spec.palette, colors: raw.colors, type: raw.type });
  errors.push(...pal.errors); warnings.push(...pal.warnings);
  spec.colorBy = raw.colorBy ?? "entity";
  if (!["entity", "group"].includes(spec.colorBy)) errors.push(`colorBy "${spec.colorBy}": use "entity" or "group"`);
  if (spec.colorBy === "group" && !raw.columns?.group) errors.push(`colorBy "group" needs columns.group (the column that holds each entity's group)`);
  const series = raw.series ?? PALETTES[spec.palette]?.series ?? PALETTES.paper.series;
  if (!Array.isArray(series) || series.length < 2 || series.some((c) => !hex(c))) errors.push("series must be a list of at least two hex colours");
  spec.ownSeries = raw.series !== undefined;
  spec.series = Array.isArray(series) ? series.map(hex).filter(Boolean) : PALETTES.paper.series;
  spec.entityColors = {};
  for (const [k, v] of Object.entries(raw.entityColors ?? {})) { const h = hex(v); if (!h) errors.push(`entityColors.${k} "${v}" is not a hex colour`); else spec.entityColors[k] = h; }
  const num = (k, lo, hi, def) => {
    const v = raw[k];
    if (v === undefined) return def;
    if (typeof v !== "number" || !Number.isFinite(v) || v < lo || v > hi) { errors.push(`${k} must be a number from ${lo} to ${hi}`); return def; }
    return v;
  };
  const topMax = spec.chart === "line" ? 8 : 15, okTop = (v) => Number.isInteger(v) && v >= 2 && v <= topMax;
  // top: a number for both formats, or { "16:9": 10, "9:16": 8 }; bars default to 10 on 16:9 and 8 on 9:16
  spec.topBy = { "16:9": spec.chart === "line" ? 6 : 10, "9:16": spec.chart === "line" ? 6 : 8 };
  if (raw.top !== undefined) {
    if (typeof raw.top === "number") { if (!okTop(raw.top)) errors.push(`top must be a whole number from 2 to ${topMax}`); else spec.topBy = { "16:9": raw.top, "9:16": raw.top }; }
    else if (raw.top && typeof raw.top === "object") for (const [f, v] of Object.entries(raw.top)) {
      if (!RACE_FORMATS[f]) errors.push(`top: "${f}" is not a format (16:9, 9:16)`); else if (!okTop(v)) errors.push(`top["${f}"] must be a whole number from 2 to ${topMax}`); else spec.topBy[f] = v;
    } else errors.push(`top must be a number or { "16:9": 10, "9:16": 8 }`);
  }
  spec.top = Math.max(...spec.formats.map((f) => spec.topBy[f]));
  spec.others = raw.others === true;
  if (spec.others && spec.chart === "line") errors.push("others works with bars only");
  const intro = num("intro", 0, 5, 1.2), outro = num("outro", 0.5, 10, 3);
  spec.music = raw.music ?? null;
  if (spec.music && !existsSync(resolve(baseDir, spec.music))) errors.push(`music file ${spec.music} was not found (paths are relative to race.json)`);
  spec.scale = raw.scale ?? (spec.chart === "line" ? "fixed" : "dynamic");
  if (!["dynamic", "fixed"].includes(spec.scale)) errors.push(`scale "${spec.scale}": use "dynamic" (the longest bar fills the width) or "fixed" (one scale for the whole film)`);
  const v = raw.value ?? {};
  if (typeof v !== "object" || Array.isArray(v)) errors.push('value must be an object like { "prefix": "$", "decimals": 0 }');
  if (v.decimals !== undefined && !(Number.isInteger(v.decimals) && v.decimals >= 0 && v.decimals <= 3)) errors.push("value.decimals must be 0-3");
  if (v.currency !== undefined && !/^[A-Z]{3}$/.test(v.currency)) errors.push(`value.currency "${v.currency}": a three-letter code like USD, EUR, GBP`);
  const labels = raw.labels ?? {};

  // the data
  if (!raw.data || typeof raw.data !== "string") errors.push("data is required: the CSV file, relative to race.json");
  const cols = raw.columns ?? {};
  if (typeof cols !== "object" || !cols.date) errors.push('columns.date is required, e.g. "columns": { "date": "Month", "name": "Region", "value": "Sales" } (long) or { "date": "Year" } (wide)');
  const dataPath = raw.data ? resolve(baseDir, raw.data) : null;
  let table = null;
  if (dataPath && !existsSync(dataPath)) errors.push(`data file ${raw.data} was not found (paths are relative to race.json)`);
  else if (dataPath && cols.date) {
    table = buildTable(parseCsv(readFileSync(dataPath, "utf8")), { ...cols, period: raw.period, combine: raw.combine, cumulative: raw.cumulative === true, missing: raw.missing, decimal: raw.decimal, dateOrder: raw.dateOrder, locale: spec.locale });
    errors.push(...table.errors.map((e) => `${raw.data}: ${e}`));
    if (table.errors.length) table = null;
  }
  for (const k of Object.keys(labels)) if (table && !table.entities.some((e) => e.name === k)) errors.push(`labels: "${k}" is not a name in the data`);
  for (const k of Object.keys(spec.entityColors)) if (table && !table.entities.some((e) => e.name === k)) errors.push(`entityColors: "${k}" is not a name in the data`);

  // notes: a date in the data, a short text
  const notes = [];
  for (const [i, n] of (raw.notes ?? []).entries()) {
    if (!n || typeof n.text !== "string" || !n.text.trim()) { errors.push(`notes[${i}] needs text`); continue; }
    if (n.text.length > LIMITS.note) errors.push(`notes[${i}] is ${n.text.length} characters; keep it under ${LIMITS.note}`);
    const p = parsePeriod(n.date, raw.dateOrder);
    const at = p && table ? table.periods.findIndex((q) => q.iso === isoOf(bucket(p, table.kind))) : -1;
    if (table && at < 0) { errors.push(`notes[${i}]: date "${n.date}" is not a period in the data (${table.periods[0].label} to ${table.periods[table.periods.length - 1].label})`); continue; }
    if (n.pause !== undefined && !(typeof n.pause === "number" && n.pause >= 0 && n.pause <= 6)) errors.push(`notes[${i}].pause must be 0-6 seconds`);
    if (n.seconds !== undefined && !(typeof n.seconds === "number" && n.seconds > 0 && n.seconds <= 12)) errors.push(`notes[${i}].seconds must be 1-12`);
    notes.push({ at, text: n.text.trim(), pause: n.pause ?? 0, seconds: n.seconds ?? 0, date: n.date });
  }
  if (errors.length || !table) return { errors, warnings, spec };

  // entities shown: bars rank all; a line race draws a fixed set (the largest at their peak)
  const nE = table.entities.length;
  let keep = table.entities.map((_, e) => e);
  if (spec.chart === "line") {
    const peak = (e) => Math.max(...table.values.map((r) => r[e] ?? 0));
    let n = spec.top;
    const cap = raw.series ? null : PALETTES[spec.palette]?.maxLines;
    if (cap && n > cap && keep.length > cap) { warnings.push(`the ${PALETTES[spec.palette].label} palette has two inks, so a line race shows at most ${cap} lines (the ${cap} largest); for more lines use paper or mixtape`); n = cap; }
    keep = keep.sort((a, b) => peak(b) - peak(a) || a - b).slice(0, n).sort((a, b) => a - b);
  }
  const top = Math.min(spec.top, spec.chart === "line" ? keep.length : nE);
  if (spec.others && nE <= top) warnings.push("others is on but every entity fits in the top list; no others bar is drawn");
  const n = table.periods.length;
  const holds = notes.filter((x) => x.pause > 0).map((x) => ({ at: x.at, seconds: x.pause }));
  const holdSum = holds.reduce((a, h) => a + h.seconds, 0);
  let step;
  if (raw.secondsPerStep !== undefined) step = num("secondsPerStep", 0.08, 6, 1);
  else if (raw.duration !== undefined) {
    const d = num("duration", 6, 180, 30);
    step = (d - intro - outro - holdSum) / (n - 1);
    if (step < 0.08) errors.push(`duration ${d} s is too short for ${n} periods; it needs at least ${(intro + outro + holdSum + 0.08 * (n - 1)).toFixed(0)} s`);
  } else step = Math.min(2, Math.max(0.15, 24 / (n - 1)));
  const fmt = { locale: spec.locale, decimals: v.decimals ?? (v.compact ? 1 : table.decimals), compact: v.compact === true, prefix: v.prefix ?? "", suffix: v.suffix ?? "", currency: v.currency ?? null };
  const model = {
    chart: spec.chart, kind: table.kind,
    labels: table.periods.map((p) => p.label), isos: table.periods.map((p) => p.iso),
    entities: keep.map((e) => ({ name: table.entities[e].name, label: labels[table.entities[e].name] ?? table.entities[e].name, group: table.entities[e].group })),
    values: table.values.map((r) => keep.map((e) => r[e])),
    top, others: spec.others && spec.chart === "bars" && nE > top, scale: spec.scale,
    tau: Math.min(0.6, Math.max(0.25, step * 0.8)),
    timeline: { intro, step, outro, holds }, fmt,
    notes: [],
  };
  if (spec.scale === "fixed") model.fixedMax = Math.max(...model.values.flat().filter((x) => x !== null));
  // notes: on screen from their date until they've been read (or the next note)
  model.notes = notes.sort((a, b) => a.at - b.at).map((x) => {
    const start = x.at === 0 ? 0.2 : timeOf(model, x.at);
    return { at: x.at, label: model.labels[x.at], text: x.text, start, need: Math.max(x.seconds, readTime(x.text, spec.lang)) };
  });
  model.notes.forEach((x, i) => { const next = model.notes[i + 1]; x.end = Math.min(next ? next.start : Infinity, totalSeconds(model), x.start + x.need + 1.5); });
  if (errors.length) return { errors, warnings, spec };
  colorEntities(model, spec);
  return { errors, warnings, notes: table.notes, spec, table, model, palette: pal.palette, baseDir };
}
const isoOf = (p) => `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;

/** Sample times across the race (several per step, every step boundary). */
export function sampleTimes(m, perStep = 6) {
  const out = [];
  for (const g of segments(m)) {
    const k = g.s0 === g.s1 ? 1 : perStep;
    for (let i = 0; i < k; i++) out.push(g.T0 + ((g.T1 - g.T0) * i) / k);
  }
  out.push(totalSeconds(m));
  return out;
}
/** Pairs that sit next to each other at some sampled time (with the first time); fills `near` (how often each pair is within 3 rows) and `covis` (pairs on screen together). */
function neighbours(m, near, covis) {
  const seen = new Map();
  for (const T of sampleTimes(m)) {
    const pos = positionsAt(m, T), s = stepAt(m, T);
    const vis = pos.map((p, e) => [p, e]).filter(([p, e]) => p < m.top - 0.02 && m.values[Math.round(s)]?.[e] !== null).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < vis.length; i++) {
      const [a, b] = [vis[i - 1][1], vis[i][1]].sort((x, y) => x - y), k = `${a}|${b}`;
      if (!seen.has(k)) seen.set(k, { a, b, label: m.labels[Math.floor(s + 1e-9)] });
    }
    if (covis) for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
      const [a, b] = [vis[i][1], vis[j][1]].sort((x, y) => x - y), k = `${a}|${b}`;
      if (!covis.has(k)) covis.set(k, { a, b, label: m.labels[Math.floor(s + 1e-9)] });
    }
    if (near) for (let i = 0; i < vis.length; i++) for (let j = i + 1; j <= i + 3 && j < vis.length; j++) {
      const a = vis[i][1], b = vis[j][1], w = 1 / (j - i);
      near[a][b] = (near[a][b] ?? 0) + w; near[b][a] = (near[b][a] ?? 0) + w;
    }
  }
  return [...seen.values()];
}

/**
 * Give each entity one colour for the whole film. Bars: neighbours get colours far apart for every
 * vision type (an entity is coloured when it first enters the list). Lines: every pair far apart.
 * Groups: one colour per group. entityColors wins.
 */
export function colorEntities(m, spec) {
  const base = spec.series, fixed = spec.entityColors ?? {}, P = PALETTES[spec.palette]?.main ?? PALETTES.paper.main;
  // when the series colours run out, tints of them (lighter and darker) step in
  const lineCap = m.chart === "line" && !spec.ownSeries ? PALETTES[spec.palette]?.maxLines : null;
  // lines take the series itself when it has enough colours (tints of a line read as the same line)
  const pool = lineCap ? base.slice(0, lineCap) : m.chart === "line" && base.length >= m.entities.length ? [...base] : [...base, ...[0.42, 0.25, 0.6].flatMap((k) => base.map((c) => mix(c, P.ground, k))), ...[0.38, 0.6].flatMap((k) => base.map((c) => mix(c, P.ink, k)))], used = pool.map(() => 0);
  if (spec.colorBy === "group") {
    const groups = [...new Set(m.entities.map((e) => e.group))];
    m.groups = groups.map((g, i) => ({ name: g, color: base[i % base.length] }));
    for (const e of m.entities) e.color = fixed[e.name] ?? m.groups.find((g) => g.name === e.group).color;
    return;
  }
  const adj = m.entities.map(() => new Set()), near = m.entities.map(() => ({})), together = m.entities.map(() => new Set()), covis = new Map();
  if (m.chart === "line") m.entities.forEach((_, i) => m.entities.forEach((__, j) => { if (i !== j) { adj[i].add(j); together[i].add(j); } }));
  else {
    for (const { a, b } of neighbours(m, near, covis)) { adj[a].add(b); adj[b].add(a); }
    for (const { a, b } of covis.values()) { together[a].add(b); together[b].add(a); }
  }
  // colour in order of first appearance in the list
  const first = m.entities.map(() => Infinity);
  for (const T of sampleTimes(m, 2)) positionsAt(m, T).forEach((p, e) => { if (p < m.top && first[e] === Infinity) first[e] = T; });
  const order = m.entities.map((_, e) => e).sort((a, b) => first[a] - first[b] || a - b);
  const pick = (e) => {
    const nb = [...adj[e]].map((j) => m.entities[j].color).filter(Boolean);
    let best = 0, bestScore = -Infinity, bestBad = true;
    // hard: far from direct neighbours (colour-blind) and from anything on screen at the same time;
    // soft: not the colour of entities often nearby, untinted, least used
    const nearSame = (c) => Object.entries(near[e]).reduce((a, [j, w]) => a + (m.entities[j].color === c ? w : 0), 0);
    const most = Math.max(1e-9, ...Object.values(near[e]));
    const seen = [...together[e]].map((j) => m.entities[j].color).filter(Boolean);
    pool.forEach((c, i) => {
      const d = nb.length ? Math.min(...nb.map((x) => worstDelta(c, x))) : 99;
      const dn = seen.length ? Math.min(...seen.map((x) => deltaEok(c, x))) : 99;
      const tint = i >= base.length ? 40 : 0, faint = contrast(c, P.ground) < 1.4 ? 2000 : 0;
      // lines all cross each other, so they take the most separated colours; bars only need enough
      const sep = m.chart === "line" ? Math.min(d, 40) * 10 : d >= CVD_MIN + 4 ? 100 : d * 10;
      const bad = d < CVD_MIN || dn < SAME_MIN;
      const score = sep - (bad ? 1000 + (CVD_MIN - Math.min(d, CVD_MIN)) * 50 : 0) + Math.min(dn, 20) - (nearSame(c) / most) * 40 - used[i] * 55 - tint - faint - i * 0.5;
      if (score > bestScore) { bestScore = score; best = i; bestBad = bad; }
    });
    return { best, bad: bestBad };
  };
  const conflicted = (e) => [...adj[e]].some((j) => worstDelta(m.entities[e].color, m.entities[j].color) < CVD_MIN) || [...together[e]].some((j) => deltaEok(m.entities[e].color, m.entities[j].color) < SAME_MIN);
  const attempt = (ord) => {
    used.fill(0);
    for (const ent of m.entities) ent.color = fixed[ent.name] ?? null;
    for (const e of ord) {
      if (m.entities[e].color) continue;
      const { best } = pick(e);
      m.entities[e].color = pool[best]; used[best]++;
    }
    // repair: an entity coloured early didn't know its later neighbours; recolour any still in conflict
    for (let pass = 0; pass < 6; pass++) {
      let changed = false;
      for (const e of ord) {
        if (fixed[m.entities[e].name] || !conflicted(e)) continue;
        const was = m.entities[e].color, wi = pool.indexOf(was);
        m.entities[e].color = null; if (wi >= 0) used[wi]--;
        const { best } = pick(e);
        m.entities[e].color = pool[best]; used[best]++;
        if (pool[best] !== was) changed = true;
      }
      if (!changed) break;
    }
    return m.entities.filter((_, e) => conflicted(e)).length;
  };
  // first-appearance order; if conflicts remain, a few other orders (fixed seed, so the result is repeatable)
  let bestColors = null, bestBad = Infinity, ord = order, seed = 11;
  for (let t = 0; t < 12 && bestBad > 0; t++) {
    const bad = attempt(ord);
    if (bad < bestBad) { bestBad = bad; bestColors = m.entities.map((x) => x.color); }
    ord = [...order].map((e) => [((seed = (seed * 16807) % 2147483647) / 2147483647), e]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
  }
  m.entities.forEach((x, i) => { x.color = bestColors[i]; });
  // lines in close tones (a two-ink palette) also get dash patterns, so they stay apart at phone size
  if (m.chart === "line") {
    let close = Infinity;
    m.entities.forEach((a, i) => m.entities.forEach((b, j) => { if (j > i) close = Math.min(close, deltaEok(a.color, b.color)); }));
    if (close < 15) m.entities.forEach((e, i) => { e.dash = DASHES[i % DASHES.length]; });
  }
}
const DASHES = [[], [16, 9], [3, 8], [26, 8, 3, 8], [9, 9], [2, 5]];

/** Neighbouring bars (or any two lines, or groups) whose colours colour-blind viewers can't tell apart. */
export function colorProblems(m, spec) {
  const out = [], P = PALETTES[spec.palette]?.main;
  const own = (...es) => es.some((e) => spec.entityColors?.[m.entities[e].name]) || !!spec.ownSeries;
  const fix = (...es) => (own(...es) ? "change entityColors" : `use a palette with more colours (paper or mixtape) or show fewer bars (top)`);
  const name = (e) => m.entities[e].label;
  if (spec.colorBy === "group") {
    const gs = m.groups;
    for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
      const d = worstDelta(gs[i].color, gs[j].color);
      if (d < CVD_MIN) out.push(`groups ${gs[i].name} and ${gs[j].name} have colours colour-blind viewers can't tell apart (ΔE ${d.toFixed(1)} < ${CVD_MIN}); change series or use fewer groups`);
    }
    return out;
  }
  if (m.chart !== "line") {
    const covis = new Map();
    neighbours(m, null, covis);
    for (const { a, b, label } of covis.values()) {
      const d = deltaEok(m.entities[a].color, m.entities[b].color);
      if (d < SAME_MIN) out.push(`${name(a)} and ${name(b)} are on screen together (${label}) in the same or nearly the same colour (${m.entities[a].color} vs ${m.entities[b].color}, ΔE ${d.toFixed(1)} < ${SAME_MIN}); ${fix(a, b)}`);
    }
  }
  if (m.chart === "line") m.entities.forEach((ea, a) => m.entities.forEach((eb, b) => {
    if (b <= a) return;
    const d = deltaEok(ea.color, eb.color);
    if (d < LINE_MIN) out.push(`${name(a)} and ${name(b)} are lines in colours too close to tell apart (${ea.color} vs ${eb.color}, ΔE ${d.toFixed(1)} < ${LINE_MIN}); change entityColors or draw fewer lines (top)`);
  }));
  const pairs = m.chart === "line"
    ? m.entities.flatMap((_, a) => m.entities.map((__, b) => ({ a, b, label: null })).filter((p) => p.b > a))
    : neighbours(m);
  for (const { a, b, label } of pairs) {
    const ca = m.entities[a].color, cb = m.entities[b].color, d = worstDelta(ca, cb);
    if (d < CVD_MIN) out.push(`${name(a)} and ${name(b)}${label ? ` sit next to each other (${label})` : " are both drawn"} but colour-blind viewers can't tell their colours apart (${ca} vs ${cb}, ΔE ${d.toFixed(2)} < ${CVD_MIN}); ${m.chart === "line" ? "change entityColors or draw fewer lines (top)" : fix(a, b)}`);
  }
  if (P) for (const e of m.entities) if (contrast(e.color, P.ground) < 1.4) out.push(`${e.label}'s colour ${e.color} is too faint on the ground (${contrast(e.color, P.ground).toFixed(2)}:1, needs ≥ 1.4:1)`);
  return out;
}

/** Notes that aren't on screen long enough to read. */
export function noteProblems(m) {
  return m.notes.filter((x) => x.end - x.start < x.need - 1e-6).map((x) =>
    `the note at ${x.label} ("${x.text.slice(0, 40)}${x.text.length > 40 ? "…" : ""}") is on screen ${(x.end - x.start).toFixed(1)} s but needs ${x.need.toFixed(1)} s to read; give it a pause, shorten it, move it, or slow the race (secondsPerStep)`);
}

/** Bars (or lines) shown at a format. */
export function topFor(r, f) { return Math.min(r.spec.topBy[f], r.model.entities.length); }
/** The model for one format: its own top (and Others when anything is left over). */
export function modelFor(r, f) {
  const top = topFor(r, f);
  if (top === r.model.top) return r.model;
  return { ...r.model, top, others: !!r.spec.others && r.model.chart === "bars" && r.model.entities.length > top };
}
