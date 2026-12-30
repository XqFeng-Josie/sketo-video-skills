// recap.json: validation, derived figures, the card sequence and the timeline.
// Every number drawn comes from recap.json; this file only adds up, ranks and counts what is there.
import { resolvePalette } from "./palettes.mjs";
import { numberPlan, formatWith, percents, calendarModel, daysIn } from "./numbers.mjs";

export const TYPES = ["stat", "stats", "series", "top", "ratio", "calendar", "quote"];
export const SECONDS = { cover: 2.8, stat: 2.8, stats: 3.4, series: 3.8, top: 4.4, ratio: 3.4, calendar: 3.8, quote: 3.6, summary: 4.4 };
export const MAX_CARDS = 8;

// width × height; top/bottom: the band kept clear of the app's own buttons (stories) or a margin
export const FORMATS = {
  story: { w: 1080, h: 1920, top: 230, bottom: 330, label: "9:16 story" },
  xhs: { w: 1080, h: 1440, top: 96, bottom: 96, label: "3:4 carousel" },
  ig: { w: 1080, h: 1350, top: 90, bottom: 90, label: "4:5 carousel" },
  square: { w: 1080, h: 1080, top: 80, bottom: 80, label: "1:1 summary" },
};

// [max characters for spaced scripts, max for Chinese]; the stage's fit check is the real limit.
const LIMITS = {
  period: [14, 10], title: [42, 16], subtitle: [64, 26], name: [32, 20], label: [44, 16], unit: [12, 6], note: [90, 40],
  itemName: [44, 18], detail: [44, 22], pointLabel: [6, 4], text: [150, 64], source: [50, 26], partName: [24, 10], itemLabel: [30, 12],
};
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const realDate = (s) => { const m = ISO.exec(s); return !!m && +m[2] >= 1 && +m[2] <= 12 && +m[3] >= 1 && +m[3] <= daysIn(+m[1], +m[2]); };
const isNum = (v) => typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e12;
const zhOf = (lang) => /^zh/i.test(lang || "");

export function validate(r) {
  const e = [];
  if (!r || typeof r !== "object" || Array.isArray(r)) return ["recap.json must be an object"];
  const lang = r.lang ?? "en";
  if (!/^(en|zh)(-.*)?$/i.test(lang)) e.push(`lang "${lang}": use "en" or "zh" (Simplified Chinese)`);
  const zh = zhOf(lang);
  const str = (v, path, kind, required = true) => {
    if (v === undefined || v === null || v === "") { if (required) e.push(`${path} is required`); return false; }
    if (typeof v !== "string") { e.push(`${path} must be text`); return false; }
    const n = [...v.trim()].length, max = LIMITS[kind][zh ? 1 : 0];
    if (n > max) e.push(`${path} is ${n} characters; keep it to ${max} or fewer`);
    return true;
  };
  str(r.period, "period", "period");
  str(r.title, "title", "title");
  str(r.subtitle, "subtitle", "subtitle", false);
  str(r.name, "name", "name", false);
  e.push(...resolvePalette(r).errors);
  if (r.music !== undefined && (typeof r.music !== "string" || !/\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(r.music))) e.push("music must be the path of an audio file (.mp3, .m4a, .aac, .wav, .ogg or .flac)");
  if (!Array.isArray(r.cards) || r.cards.length < 1) { e.push("cards must list at least one card"); return e; }
  if (r.cards.length > MAX_CARDS) e.push(`cards has ${r.cards.length} cards; keep it to ${MAX_CARDS} (the cover and summary are added)`);
  r.cards.forEach((c, i) => {
    const at = `cards[${i}] (${c?.type ?? "?"}${typeof c?.label === "string" ? ` "${c.label}"` : ""})`;
    const empty = (what) => e.push(`${at}: ${what}; if there's no data for it, leave the card out`);
    if (!c || typeof c !== "object") { e.push(`cards[${i}] must be an object`); return; }
    if (!TYPES.includes(c.type)) { e.push(`${at}: type "${c.type}" is not one of ${TYPES.join(", ")}`); return; }
    if (c.seconds !== undefined && !(isNum(c.seconds) && c.seconds >= 2 && c.seconds <= 7)) e.push(`${at}: seconds must be between 2 and 7`);
    if (c.type !== "quote") str(c.label, `${at}: label`, "label", c.type !== "stats");
    if (c.unit !== undefined) str(c.unit, `${at}: unit`, "unit", false);
    if (c.note !== undefined) str(c.note, `${at}: note`, "note", false);
    const fmt = (o, p) => {
      if (o.decimals !== undefined && !(Number.isInteger(o.decimals) && o.decimals >= 0 && o.decimals <= 2)) e.push(`${at}: ${p}decimals must be 0, 1 or 2`);
    };
    const list = (v, key, lo, hi) => {
      if (!Array.isArray(v) || v.length === 0) { empty(`${key} is empty`); return null; }
      if (v.length < lo || v.length > hi) { e.push(`${at}: ${key} needs ${lo} to ${hi} entries (has ${v.length})`); return null; }
      return v;
    };
    const value = (v, path, { min = 0 } = {}) => {
      if (v === undefined || v === null) return void empty(`${path} has no value`);
      if (!isNum(v)) return void e.push(`${at}: ${path} must be a number (not ${JSON.stringify(v)})`);
      if (min !== null && v < min) e.push(`${at}: ${path} must be ${min} or more`);
    };
    switch (c.type) {
      case "stat": value(c.value, "value", { min: null }); fmt(c, ""); break;
      case "stats": list(c.items, "items", 2, 4)?.forEach((it, k) => { str(it?.label, `${at}: items[${k}].label`, "itemLabel"); value(it?.value, `items[${k}].value`, { min: null }); if (it?.unit !== undefined) str(it.unit, `${at}: items[${k}].unit`, "unit"); fmt(it ?? {}, `items[${k}].`); }); break;
      case "series": {
        list(c.points, "points", 3, 31)?.forEach((p, k) => { str(p?.label, `${at}: points[${k}].label`, "pointLabel"); value(p?.value, `points[${k}].value`); });
        if (c.headline !== undefined && !["total", "last", "peak", "average", "none"].includes(c.headline)) e.push(`${at}: headline must be total, last, peak, average or none`);
        if (c.chart !== undefined && !["auto", "bars", "line"].includes(c.chart)) e.push(`${at}: chart must be auto, bars or line`);
        if (c.headlineLabel !== undefined) str(c.headlineLabel, `${at}: headlineLabel`, "itemLabel", false);
        fmt(c, ""); break;
      }
      case "top": {
        const items = list(c.items, "items", 3, 5);
        items?.forEach((it, k) => { str(it?.name, `${at}: items[${k}].name`, "itemName"); str(it?.detail, `${at}: items[${k}].detail`, "detail", false); if (it?.value !== undefined) value(it.value, `items[${k}].value`); });
        if (items && items.some((it) => it?.value !== undefined) && !items.every((it) => it?.value !== undefined)) e.push(`${at}: give a value for all items or none`);
        fmt(c, ""); break;
      }
      case "ratio": {
        if (c.parts !== undefined) list(c.parts, "parts", 2, 4)?.forEach((p, k) => { str(p?.name, `${at}: parts[${k}].name`, "partName"); value(p?.value, `parts[${k}].value`); });
        else if (c.value !== undefined || c.of !== undefined) {
          value(c.value, "value"); value(c.of, "of");
          if (isNum(c.value) && isNum(c.of) && !(c.of > 0 && c.value <= c.of)) e.push(`${at}: value must be between 0 and of`);
        } else empty("give parts (2-4 shares) or value + of");
        if (Array.isArray(c.parts) && c.parts.length && !(c.parts.reduce((a, p) => a + (isNum(p?.value) ? p.value : 0), 0) > 0)) e.push(`${at}: the parts add up to 0`);
        fmt(c, ""); break;
      }
      case "calendar": {
        const d = c.days;
        const dates = Array.isArray(d) ? d : d && typeof d === "object" ? Object.keys(d) : null;
        if (!dates || !dates.length) { empty("days is empty (a list of YYYY-MM-DD dates, or { date: value })"); break; }
        const bad = dates.filter((x) => typeof x !== "string" || !realDate(x));
        if (bad.length) { e.push(`${at}: ${bad.slice(0, 3).join(", ")} ${bad.length > 1 ? "are not real dates" : "is not a real date"} (use YYYY-MM-DD)`); break; }
        if (new Set(dates.map((x) => x.slice(0, 4))).size > 1) e.push(`${at}: days must all be in one year`);
        if (!Array.isArray(d)) for (const [k, v] of Object.entries(d)) if (!isNum(v) || v < 0) e.push(`${at}: days["${k}"] must be a number 0 or more`);
        const active = Array.isArray(d) ? d.length : Object.values(d).filter((v) => v > 0).length;
        if (!active) empty("no day has a value above 0");
        break;
      }
      case "quote": str(c.text, `${at}: text`, "text"); str(c.source, `${at}: source`, "source", false); break;
    }
  });
  return e;
}

const T = (v) => (typeof v === "string" ? v.trim() : v);
const L = (zh) => (zh ? { days: "天", best: "最高", streak: "最长连续", streakUnit: "天", total: "合计", last: "最新", average: "平均", from: "起点", of: "/" } : { days: "days", best: "Best", streak: "Longest streak", streakUnit: "days", total: "Total", last: "Latest", average: "Average", from: "From", of: "of" });

/** A number with its fixed format: { value, text, plan }. */
function num(value, o, lang) {
  const plan = numberPlan(value, { decimals: o.decimals, compact: !!o.compact, lang });
  return { value, text: formatWith(value, plan), plan };
}

export const cardName = (c) => `card ${c.index + 1} (${c.type}${c.label ? `: "${c.label}"` : c.type === "quote" ? "" : ""})`;

/** The full card sequence with derived figures and timing. Assumes validate() passed. */
export function normalize(r) {
  const lang = /^zh/i.test(r.lang ?? "en") ? "zh" : "en", zh = lang === "zh", words = L(zh);
  const cards = [{ type: "cover", period: T(r.period), title: T(r.title), subtitle: T(r.subtitle) ?? "", name: T(r.name) ?? "" }];
  for (const raw of r.cards) {
    const c = { type: raw.type, label: T(raw.label) ?? "", unit: T(raw.unit) ?? "", note: T(raw.note) ?? "", inSummary: raw.inSummary !== false, seconds: raw.seconds };
    switch (raw.type) {
      case "stat": Object.assign(c, { number: num(raw.value, raw, lang) }); break;
      case "stats": c.items = raw.items.map((it) => ({ label: T(it.label), unit: T(it.unit) ?? "", number: num(it.value, it, lang) })); break;
      case "series": {
        const vals = raw.points.map((p) => p.value), sum = vals.reduce((a, b) => a + b, 0);
        const peak = vals.indexOf(Math.max(...vals));
        const kind = raw.headline ?? "total";
        const hv = { total: sum, last: vals.at(-1), peak: vals[peak], average: sum / vals.length }[kind];
        const places = Math.min(2, Math.max(...vals.map((v) => (String(v).split(".")[1] ?? "").length)));
        const decimals = raw.decimals ?? places, hd = raw.decimals ?? (kind === "average" ? Math.max(1, places) : places);
        const fix = (v) => Math.round(v * 10 ** hd) / 10 ** hd;
        Object.assign(c, {
          points: raw.points.map((p) => ({ label: T(p.label), value: p.value, number: num(p.value, { decimals, compact: raw.compact }, lang) })),
          peak, chart: raw.chart && raw.chart !== "auto" ? raw.chart : raw.points.length > 16 ? "line" : "bars",
          headline: kind === "none" ? null : { kind, word: T(raw.headlineLabel) || (words[kind] ?? ""), ...num(fix(hv), { decimals: hd, compact: raw.compact }, lang) },
          peakNumber: num(vals[peak], { decimals, compact: raw.compact }, lang),
          // for a level (followers, subscribers) the caption gives the starting point; otherwise the best period
          caption: kind === "last"
            ? { word: words.from, label: T(raw.points[0].label), number: num(vals[0], { decimals, compact: raw.compact }, lang) }
            : { word: words.best, label: T(raw.points[peak].label), number: num(vals[peak], { decimals, compact: raw.compact }, lang) },
        });
        break;
      }
      case "top": {
        const has = raw.items.every((it) => it.value !== undefined);
        c.items = raw.items.map((it) => ({ name: T(it.name), detail: T(it.detail) ?? "", value: has ? it.value : null, number: has ? num(it.value, raw, lang) : null }));
        c.max = has ? Math.max(...raw.items.map((it) => it.value)) : null;
        break;
      }
      case "ratio":
        if (raw.parts) {
          c.parts = raw.parts.map((p) => ({ name: T(p.name), value: p.value, number: num(p.value, raw, lang) }));
          c.shares = percents(raw.parts.map((p) => p.value));
          c.lead = c.shares.indexOf(Math.max(...c.shares));
        } else Object.assign(c, { number: num(raw.value, raw, lang), of: num(raw.of, raw, lang), share: raw.value / raw.of, ofWord: words.of });
        break;
      case "calendar": {
        c.model = calendarModel(raw.days);
        c.number = num(c.model.active, { decimals: 0 }, lang);
        c.unit = c.unit || words.days;
        c.caption = c.model.streak > 1 ? { word: words.streak, number: num(c.model.streak, { decimals: 0 }, lang), unit: words.streakUnit } : null;
        break;
      }
      case "quote": Object.assign(c, { text: T(raw.text), source: T(raw.source) ?? "" }); break;
    }
    cards.push(c);
  }
  // the summary: the headline numbers, in order, without repeats
  const items = [], seen = new Set();
  const add = (label, n, unit) => { const k = `${n.text}|${unit}`; if (n && !seen.has(k) && items.length < 6) { seen.add(k); items.push({ label, text: n.text, value: n.value, plan: n.plan, unit }); } };
  for (const c of cards) {
    if (!c.inSummary) continue;
    if (c.type === "stat") add(c.label, c.number, c.unit);
    if (c.type === "stats") c.items.forEach((it) => add(it.label, it.number, it.unit));
    if (c.type === "series" && c.headline && c.headline.kind !== "peak") add(c.label, c.headline, c.unit);
    if (c.type === "calendar") add(c.label, c.number, c.unit);
    if (c.type === "ratio" && c.number) add(c.label, c.number, c.unit);
    if (c.type === "ratio" && c.parts) { const s = c.shares[c.lead]; add(`${c.label} · ${c.parts[c.lead].name}`, { value: s, text: `${s}%`, plan: { div: 1, suffix: "%", decimals: 0, group: false } }, ""); }
  }
  cards.push({ type: "summary", period: T(r.period), title: T(r.title), name: T(r.name) ?? "", items });
  let t = 0;
  cards.forEach((c, i) => {
    c.index = i;
    c.file = `${String(i + 1).padStart(2, "0")}-${c.type}`;
    c.scheme = c.type === "cover" || c.type === "quote" ? "alt" : "main";
    c.seconds = c.seconds ?? SECONDS[c.type];
    c.start = t;
    t += c.seconds;
  });
  return { lang, zh, period: T(r.period), title: T(r.title), name: T(r.name) ?? "", music: r.music ?? null, cards, seconds: Math.round(t * 1000) / 1000 };
}
