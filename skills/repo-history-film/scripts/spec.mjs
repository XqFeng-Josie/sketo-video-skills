#!/usr/bin/env node
// history.json (+ stars.json) -> film.json, the spec the agent edits and render.mjs renders.
// Picks the story template's scenes and lengths, writes default words (numbers only from the facts),
// and prints a fact sheet: totals, span, and the possible duplicate identities to confirm.
//
// Usage: node spec.mjs <history.json> [--stars stars.json] [--team team.json] [--template anniversary]
//          [--palette moss] [--formats 16:9,9:16] [--name slug] [--out film.json]
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { PALETTE_NAMES } from "./palettes.mjs";

export const SCHEMA = "sketo.repo-history-film/1";
export const TEMPLATES = ["anniversary", "year-in-review", "milestone", "farewell", "feature"];
export const PLATES = ["title", "gridWeeks", "grid", "stars", "releases", "credits", "end"];
export const FORMATS = ["16:9", "9:16"];
const fmt = (n) => Number(n).toLocaleString("en-US");
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen", "twenty"];

/** Seconds for the credits: long enough to read the roll, within the template's cap. */
export function creditSeconds(people, cap) { return Math.max(6, Math.min(cap, Math.round(3 + people / 6))); }   // the roll reads about 6-8 names a second

/**
 * Build the scenes for a template. h = history.json, stars = stars.json or null, team = an
 * unfiltered history of the same period (for a person's year: the credits are the people they worked with).
 */
export function buildSpec(h, stars, { template = "anniversary", palette, formats = ["16:9", "9:16"], name, team = null, historyPath = "history.json", starsPath = null, teamPath = null } = {}) {
  const years = Object.keys(h.commits.byYear), nY = years.length;
  const repo = h.repo.name, last = years.at(-1);
  const rel = h.releases.total.value, people = h.people.total.value;
  const s = [];
  const grid = (yrs, secs, extra = {}) => s.push({ plate: "grid", years: yrs.map(Number), seconds: secs, ...extra });
  const whole = Math.floor((Date.parse(h.span.last.value) - Date.parse(h.span.first.value)) / (365.2425 * 864e5));
  const author = h.read.filters.author, since = h.read.filters.since;
  switch (template) {
    case "anniversary": {
      s.push({ plate: "title", seconds: 4.5, kicker: whole >= 2 ? `${cap(WORDS[whole] ?? String(whole))} years of` : "The story of" });
      if (nY >= 5) { s.push({ plate: "gridWeeks", seconds: 8 }); grid(years.slice(-2), 7, { kicker: "The last two years, day by day" }); }
      else grid(years.slice(-2), 9);
      if (stars) s.push({ plate: "stars", seconds: 7 });
      if (rel >= 2) s.push({ plate: "releases", seconds: 6 });
      s.push({ plate: "credits", seconds: creditSeconds(people, 10) });
      s.push({ plate: "end", seconds: 4.5, line: "Thank you to everyone who wrote it." });
      break;
    }
    case "year-in-review": {
      const yr = since ? since.slice(0, 4) : last;
      s.push({ plate: "title", seconds: 4, kicker: author ? `${author}'s year in` : `The year in`, name: repo });
      grid([yr], 9, author ? { kicker: `${author} in ${repo}` } : {});
      if (rel >= 3) s.push({ plate: "releases", seconds: 5 });   // one or two releases are already flagged on the day grid
      if (stars) s.push({ plate: "stars", seconds: 6, since: `${yr}-01-01`, until: `${yr}-12-31` });
      if (team || !author) s.push({ plate: "credits", seconds: creditSeconds((team ?? h).people.total.value, 10), ...(team ? { history: "team", headline: `Everyone who committed in ${yr}` } : {}), kicker: `${repo}, ${yr}` });
      s.push({ plate: "end", seconds: 4, line: author ? `Here's to the next one.` : `Thank you, everyone.` });
      break;
    }
    case "milestone": {
      if (!stars) throw new Error("the milestone template needs stars: run read-stars.mjs (GitHub) or type them with --given");
      s.push({ plate: "title", seconds: 4, kicker: "Thank you for", name: `${fmt(stars.source === "given" ? stars.total.value : roundBelow(stars.total.value))} stars` });
      s.push({ plate: "stars", seconds: 9 });
      if (nY >= 5) s.push({ plate: "gridWeeks", seconds: 7 }); else grid(years.slice(-2), 7);
      s.push({ plate: "credits", seconds: creditSeconds(people, 30) });
      s.push({ plate: "end", seconds: 5, line: "Thank you for every star." });
      break;
    }
    case "farewell": {
      if (!author) throw new Error("the farewell template needs a history read with --author \"Name\"");
      s.push({ plate: "title", seconds: 5, kicker: "Thank you,", name: author });
      if (nY >= 5) { s.push({ plate: "gridWeeks", seconds: 8, kicker: `${author} in ${repo}` }); grid(years.slice(-2), 7); }
      else grid(years.slice(-2), 9, { kicker: `${author} in ${repo}` });
      if (rel >= 1) s.push({ plate: "releases", seconds: 6 });
      s.push({ plate: "end", seconds: 6, kicker: repo, line: `${fmt(h.commits.total.value)} commits. Thank you.` });
      break;
    }
    case "feature": {
      const path = h.read.filters.path;
      s.push({ plate: "title", seconds: 5, kicker: "The story of", name: path ?? repo });
      if (nY >= 5) s.push({ plate: "gridWeeks", seconds: 8 }); grid(years.slice(-2), nY >= 5 ? 7 : 9);
      if (rel >= 2) s.push({ plate: "releases", seconds: 6 });
      s.push({ plate: "credits", seconds: creditSeconds(people, 10), kicker: path ? `${repo} / ${path}` : repo });
      s.push({ plate: "end", seconds: 5, line: "Thank you to everyone who built it." });
      break;
    }
    default: throw new Error(`template must be one of ${TEMPLATES.join(", ")}`);
  }
  const spec = {
    schema: SCHEMA, name: name ?? `${slug(repo)}-${template}`, template, ...(palette ? { palette } : {}), formats,
    history: historyPath, ...(teamPath ? { histories: { team: teamPath } } : {}), stars: starsPath,
    aliases: {}, keepSeparate: [], exclude: [], moments: [], credits: { order: "first-commit" },
    music: null, scenes: s,
  };
  return spec;
}
const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
const slug = (x) => String(x).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "repo";
function roundBelow(n) { const r = [200000, 150000, 100000, 75000, 50000, 40000, 30000, 25000, 20000, 15000, 10000, 5000, 2500, 2000, 1000, 500, 250, 100]; return r.find((x) => x <= n) ?? n; }

/** Every problem with a spec, as plain sentences (exit 1). */
export function validateSpec(spec) {
  const p = [];
  if (!spec || typeof spec !== "object") return ["film.json is not a JSON object"];
  if (spec.schema && spec.schema !== SCHEMA) p.push(`schema should be "${SCHEMA}"`);
  if (typeof spec.history !== "string") p.push(`"history" must be the path to history.json (from read-history.mjs)`);
  if (spec.template && !TEMPLATES.includes(spec.template)) p.push(`template "${spec.template}" is not one of ${TEMPLATES.join(", ")}`);
  if (typeof spec.palette === "string" && !PALETTE_NAMES.includes(spec.palette)) p.push(`palette "${spec.palette}" is not one of ${PALETTE_NAMES.join(", ")} (or a custom object { "base": "moss", "accent": "#hex" })`);
  const formats = spec.formats ?? ["16:9", "9:16"];
  if (!Array.isArray(formats) || !formats.length || formats.some((f) => !FORMATS.includes(f))) p.push(`formats must be a list of ${FORMATS.join(" and ")}`);
  if (!Array.isArray(spec.scenes) || !spec.scenes.length) p.push(`"scenes" must list at least one scene`);
  else spec.scenes.forEach((sc, i) => {
    const w = `scenes[${i}]`;
    if (!PLATES.includes(sc.plate)) p.push(`${w}.plate "${sc.plate}" is not one of ${PLATES.join(", ")}`);
    if (!(sc.seconds >= 2 && sc.seconds <= 40)) p.push(`${w}.seconds must be 2-40 (got ${sc.seconds})`);
    if (sc.plate === "grid" && sc.years && (!Array.isArray(sc.years) || sc.years.length > 2)) p.push(`${w}.years: a day grid shows one or two years (use gridWeeks for the whole history)`);
    for (const k of ["kicker", "headline", "name", "line", "colophon"]) if (sc[k] != null && typeof sc[k] !== "string") p.push(`${w}.${k} must be text`);
    for (const [k, max] of [["kicker", 60], ["headline", 70], ["name", 40], ["line", 90], ["colophon", 90]]) if (typeof sc[k] === "string" && sc[k].length > max) p.push(`${w}.${k} is ${sc[k].length} characters; keep it under ${max}`);
    if (sc.history && !(spec.histories && spec.histories[sc.history])) p.push(`${w}.history "${sc.history}" is not in "histories"`);
  });
  const total = (spec.scenes ?? []).reduce((a, s) => a + (s.seconds ?? 0), 0);
  if (total > 120) p.push(`the film is ${total} s; keep it at 120 s or less`);
  if (spec.aliases && (typeof spec.aliases !== "object" || Array.isArray(spec.aliases))) p.push(`aliases must map a name to the name it merges into: { "sharkdp": "David Peter" }`);
  if (spec.keepSeparate && !Array.isArray(spec.keepSeparate)) p.push(`keepSeparate must be a list of [name, name] pairs`);
  if (spec.exclude && !Array.isArray(spec.exclude)) p.push(`exclude must be a list of names`);
  for (const [i, m] of (spec.moments ?? []).entries()) if (!/^\d{4}-\d{2}-\d{2}$/.test(m?.date ?? "") || typeof m?.text !== "string" || m.text.length > 70) p.push(`moments[${i}] needs { "date": "YYYY-MM-DD", "text": "under 70 characters" }`);
  if (spec.credits?.order && !["first-commit", "most-commits"].includes(spec.credits.order)) p.push(`credits.order is "first-commit" (default) or "most-commits"`);
  if (spec.music != null && typeof spec.music !== "string") p.push(`music must be a path to an audio file you have the rights to, or null`);
  return p;
}

/** The fact sheet the agent shows the user before rendering. */
export function factSheet(h, stars, spec) {
  const L = [];
  const f = h.read.filters, filt = [f.author && `author ${f.author}`, f.path && `path ${f.path}`, f.since && `since ${f.since}`, f.until && `until ${f.until}`].filter(Boolean).join(", ");
  L.push(`${h.repo.name}${filt ? ` (${filt})` : ""}: ${fmt(h.commits.total.value)} commits from ${h.span.first.value} to ${h.span.last.value}, ${fmt(h.people.total.value)} ${h.people.total.value === 1 ? "person" : "people"}, ${fmt(h.releases.total.value)} releases (read ${h.read.at}, ${h.read.head}).`);
  if (h.commits.bots.value) L.push(`Bots left out of the credits: ${fmt(h.commits.bots.value)} commits (${h.commits.bots.names.slice(0, 4).join(", ")}).`);
  L.push(`Busiest year: ${h.commits.peakYear.year} with ${fmt(h.commits.peakYear.value)} commits.`);
  if (stars) L.push(stars.source === "given" ? `Stars: ${stars.points.length} points given by you, ending at ${fmt(stars.total.value)}.` : `Stars: ${fmt(stars.total.value)} on ${stars.read} (GitHub weekly counts, ${stars.weeks.length} weeks).`);
  else L.push("Stars: none (the star plate is left out; add them with read-stars.mjs or --given).");
  const pairs = openPairs(h, spec);
  if (pairs.length) {
    L.push(`\nPossibly the same person (${pairs.length}); ask the user, then add "aliases" or "keepSeparate" to film.json:`);
    for (const m of pairs) L.push(`  - "${m.name}" (${m.commits[0]} commits) and "${m.same}" (${m.commits[1]}): ${m.why}`);
  }
  L.push(`\nScenes (${spec.scenes.reduce((a, s) => a + s.seconds, 0)} s): ${spec.scenes.map((s) => `${s.plate} ${s.seconds}s`).join(" → ")}`);
  return L.join("\n");
}
/** maybeSame pairs the spec has not decided (aliases, keepSeparate or exclude). */
export function openPairs(h, spec) {
  const al = spec.aliases ?? {}, keep = spec.keepSeparate ?? [], ex = new Set((spec.exclude ?? []).map((x) => x.toLowerCase()));
  const same = (a, b) => (x) => Array.isArray(x) && x.length === 2 && ((x[0] === a && x[1] === b) || (x[0] === b && x[1] === a));
  const seen = new Set();
  return (h.people.maybeSame ?? []).filter((m) => { const k = [m.name, m.same].sort().join("\u0000"); if (seen.has(k)) return false; seen.add(k); return true; }).filter((m) => !(al[m.name] === m.same || al[m.same] === m.name || keep.some(same(m.name, m.same)) || ex.has(m.name.toLowerCase()) || ex.has(m.same.toLowerCase())));
}

// ---------- CLI ----------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { stars: { type: "string" }, team: { type: "string" }, template: { type: "string", default: "anniversary" }, palette: { type: "string" }, formats: { type: "string", default: "16:9,9:16" }, name: { type: "string" }, out: { type: "string" } } });
  const hp = positionals[0];
  if (!hp || !existsSync(hp)) { console.error("Usage: node spec.mjs <history.json> [--stars stars.json] [--team team.json] [--template anniversary|year-in-review|milestone|farewell|feature] [--palette moss|inkblue|terracotta|graphite] [--formats 16:9,9:16] [--name slug] [--out film.json]"); process.exit(1); }
  const out = resolve(values.out ?? "film.json"), base = dirname(out), rel = (p) => (p ? relative(base, resolve(p)) || basename(p) : null);
  const h = JSON.parse(readFileSync(hp, "utf8"));
  const stars = values.stars ? JSON.parse(readFileSync(values.stars, "utf8")) : null;
  const team = values.team ? JSON.parse(readFileSync(values.team, "utf8")) : null;
  let spec;
  let pal = values.palette;
  if (pal && pal.trim().startsWith("{")) { try { pal = JSON.parse(pal); } catch { console.error('--palette must be a name or JSON like \'{"base":"moss","accent":"#8E2C2C"}\''); process.exit(1); } }
  try { spec = buildSpec(h, stars, { template: values.template, palette: pal, formats: values.formats.split(",").map((x) => x.trim()), name: values.name, team, historyPath: rel(hp), starsPath: rel(values.stars), teamPath: rel(values.team) }); }
  catch (e) { console.error(e.message); process.exit(1); }
  const probs = validateSpec(spec);
  if (probs.length) { console.error(probs.join("\n")); process.exit(1); }
  writeFileSync(out, JSON.stringify(spec, null, 2) + "\n");
  console.log(factSheet(h, stars, spec));
  console.log(`\nwrote ${out}. Edit the words if you like (numbers must come from the facts), then: node render.mjs ${relative(process.cwd(), out)} --stills`);
}
