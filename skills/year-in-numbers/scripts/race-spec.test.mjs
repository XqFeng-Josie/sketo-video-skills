import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadRace, readTime, colorProblems, noteProblems, RACE_FORMATS, topFor, modelFor } from "./race-spec.mjs";
import { PALETTES } from "./palettes.mjs";
import { worstDelta } from "./cvd.mjs";
import { contrast } from "./palettes.mjs";
import { frameState, timeOf, totalSeconds } from "./race-model.mjs";

const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
const SALES = ["Month,Region,Sales"];
const regions = { North: 100, South: 90, East: 70, West: 60, Central: 40 };
for (let m = 1; m <= 12; m++) for (const [r, b] of Object.entries(regions)) SALES.push(`2025-${String(m).padStart(2, "0")},${r},${b + m * (r === "Central" ? 9 : r === "West" ? 6 : 2)}`);
function setup(spec, csv = SALES.join("\n")) {
  const d = mkdtempSync(join(tmpdir(), "yin-race-"));
  dirs.push(d);
  writeFileSync(join(d, "sales.csv"), csv);
  const file = join(d, "race.json");
  writeFileSync(file, JSON.stringify({ data: "sales.csv", columns: { date: "Month", name: "Region", value: "Sales" }, title: "Sales by region", source: "Fictional sales export", ...spec }));
  return file;
}

test("a minimal spec: defaults for chart, top, formats, palette, timing and number format", () => {
  const r = loadRace(setup({}));
  assert.deepEqual(r.errors, []);
  const m = r.model;
  assert.equal(r.spec.chart, "bars");
  assert.equal(m.top, 5, "top is at most the number of entities");
  assert.deepEqual(r.spec.formats, ["16:9", "9:16"]);
  assert.equal(r.spec.palette, "paper");
  assert.equal(m.labels[0], "Jan 2025");
  assert.ok(m.timeline.step > 0.5 && m.timeline.step <= 2.5, String(m.timeline.step));
  assert.equal(m.fmt.decimals, 0);
  const total = totalSeconds(m);
  assert.ok(total > 15 && total < 45, String(total));
  assert.ok(m.entities.every((e) => /^#[0-9a-f]{6}$/.test(e.color)));
});

test("every problem in a spec is listed at once (exit 1)", () => {
  const r = loadRace(setup({ title: "", source: undefined, chart: "pie", top: 50, palette: "neon", formats: ["4:3"], notes: [{ date: "2031-01", text: "x" }] }));
  const all = r.errors.join("\n");
  for (const re of [/title/, /source/, /chart "pie"/, /top/, /neon/, /4:3/, /2031-01/]) assert.match(all, re);
  const missing = loadRace(setup({ data: "nope.csv" }));
  assert.match(missing.errors.join(" "), /nope\.csv/);
});

test("final frame equals the last row of the data exactly", () => {
  const r = loadRace(setup({}));
  const end = frameState(r.model, totalSeconds(r.model));
  const last = r.table.values[r.table.values.length - 1];
  for (const b of end.bars) assert.equal(b.value, last[b.e]);
});

test("palette series colours: muted, visible on the ground, and each palette has at least six", () => {
  for (const [id, p] of Object.entries(PALETTES)) {
    assert.ok(p.series.length >= 6, id);
    for (const c of p.series) assert.ok(contrast(c, p.main.ground) >= 1.4, `${id} ${c} is too faint on its ground`);
  }
});

test("colours: neighbours in the race are always told apart, also with colour-blind vision; each entity keeps one colour", () => {
  for (const palette of ["paper", "mixtape", "duo", "ink"]) {
    const r = loadRace(setup({ palette }));
    assert.deepEqual(r.errors, [], palette);
    assert.deepEqual(colorProblems(r.model, r.spec), [], palette);
  }
});

test("CVD check fails red/green neighbours given by the user, naming the pair", () => {
  const r = loadRace(setup({ entityColors: { North: "#b5524a", South: "#7a8a3a" } }));
  const p = colorProblems(r.model, r.spec);
  assert.ok(p.length > 0);
  assert.match(p.join("\n"), /North.*South|South.*North/);
  assert.match(p.join("\n"), /colour-blind|tell apart/);
});

test("group colours: one colour per group, groups must differ", () => {
  const csv = ["Year,Country,Continent,Pop"];
  [["Chad", "Africa"], ["Mali", "Africa"], ["Peru", "Americas"], ["Chile", "Americas"], ["Laos", "Asia"]].forEach(([c, g], i) => { for (let y = 2000; y < 2004; y++) csv.push(`${y},${c},${g},${10 + i * 3 + (y - 2000) * (i + 1)}`); });
  const r = loadRace(setup({ columns: { date: "Year", name: "Country", value: "Pop", group: "Continent" }, colorBy: "group" }, csv.join("\n")));
  assert.deepEqual(r.errors, []);
  const byName = Object.fromEntries(r.model.entities.map((e) => [e.name, e.color]));
  assert.equal(byName.Chad, byName.Mali);
  assert.notEqual(byName.Chad, byName.Peru);
  assert.deepEqual(r.model.groups.map((g) => g.name), ["Africa", "Americas", "Asia"]);
  assert.deepEqual(colorProblems(r.model, r.spec), []);
  const nogroup = loadRace(setup({ colorBy: "group" }));
  assert.match(nogroup.errors.join(" "), /group/);
});

test("line race: a fixed set of lines, every pair distinguishable", () => {
  const r = loadRace(setup({ chart: "line", top: 4 }));
  assert.deepEqual(r.errors, []);
  assert.equal(r.model.entities.length, 4);
  assert.equal(r.model.scale, "fixed");
  assert.deepEqual(colorProblems(r.model, r.spec), []);
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) assert.ok(worstDelta(r.model.entities[i].color, r.model.entities[j].color) >= 6);
});

test("reading time grows with the words; notes that can't be read in time fail with the date", () => {
  assert.ok(readTime("A new store opens in Leeds") >= 2.2);
  assert.ok(readTime("one two three four five six seven eight nine ten eleven twelve thirteen fourteen") > readTime("short note"));
  assert.ok(readTime("约克新店开业，销量翻倍", "zh") >= 2);
  const ok = loadRace(setup({ notes: [{ date: "2025-03", text: "Spring sale" }, { date: "2025-09", text: "New store in Leeds" }] }));
  assert.deepEqual(noteProblems(ok.model), []);
  const clash = loadRace(setup({ secondsPerStep: 0.5, notes: [{ date: "2025-03", text: "Spring sale starts across all regions with a new catalogue" }, { date: "2025-04", text: "Leeds store opens" }] }));
  const p = noteProblems(clash.model);
  assert.equal(p.length, 1);
  assert.match(p[0], /Mar 2025/);
  assert.match(p[0], /pause|secondsPerStep/);
});

test("a note's pause holds the race at its date", () => {
  const r = loadRace(setup({ notes: [{ date: "2025-06", text: "Half year", pause: 1.5 }] }));
  const t6 = timeOf(r.model, 5);
  assert.equal(frameState(r.model, t6 + 1).label, "Jun 2025");
  assert.equal(frameState(r.model, t6 + 1).s, 5);
});

test("formats: exact sizes and safe areas", () => {
  assert.deepEqual([RACE_FORMATS["16:9"].w, RACE_FORMATS["16:9"].h], [1920, 1080]);
  assert.deepEqual([RACE_FORMATS["9:16"].w, RACE_FORMATS["9:16"].h], [1080, 1920]);
});

test("duration picks the step length; others adds a bar; labels rename entities; value format comes from spec", () => {
  const r = loadRace(setup({ duration: 30, top: 3, others: true, labels: { Central: "Central region" }, value: { prefix: "$", compact: true }, locale: "en-GB" }));
  assert.deepEqual(r.errors, []);
  assert.ok(Math.abs(totalSeconds(r.model) - 30) < 0.01, String(totalSeconds(r.model)));
  assert.equal(r.model.others, true);
  assert.equal(r.model.entities.find((e) => e.name === "Central").label, "Central region");
  assert.deepEqual(r.model.fmt, { locale: "en-GB", decimals: 1, compact: true, prefix: "$", suffix: "", currency: null });
});

test("top can differ per format: { \"16:9\": 10, \"9:16\": 8 }; a number applies to both; default 10 and 8", () => {
  const csv = ["Year,Name,V"];
  for (let y = 2000; y < 2003; y++) for (let i = 0; i < 14; i++) csv.push(`${y},N${i},${i * 10 + y - 2000}`);
  const per = loadRace(setup({ columns: { date: "Year", name: "Name", value: "V" }, top: { "16:9": 12, "9:16": 7 } }, csv.join("\n")));
  assert.deepEqual(per.errors, []);
  assert.deepEqual([topFor(per, "16:9"), topFor(per, "9:16")], [12, 7]);
  const both = loadRace(setup({ columns: { date: "Year", name: "Name", value: "V" }, top: 9 }, csv.join("\n")));
  assert.deepEqual([topFor(both, "16:9"), topFor(both, "9:16")], [9, 9]);
  const def = loadRace(setup({ columns: { date: "Year", name: "Name", value: "V" } }, csv.join("\n")));
  assert.deepEqual([topFor(def, "16:9"), topFor(def, "9:16")], [10, 8]);
  const bad = loadRace(setup({ top: { "16:9": 40 } }));
  assert.match(bad.errors.join(" "), /top/);
});

test("two entities on screen together never share a colour: a failing fixture names them", () => {
  // North and Central are never neighbours but always both on screen (top 5 of 5)
  const r = loadRace(setup({ entityColors: { North: "#2f5f57", Central: "#30605a" } }));
  const p = colorProblems(r.model, r.spec);
  assert.match(p.join("\n"), /North and Central are on screen together .*same colour/);
});

test("22 entities, top 10: every pair on screen together gets clearly different colours (tints before repeats)", () => {
  const csv = ["Year,Name,V"];
  let seed = 3; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 1960; y < 2024; y++) for (let i = 0; i < 22; i++) csv.push(`${y},C${i},${Math.round((50 + i * 7) * (1 + (y - 1960) * (0.01 + (i % 5) * 0.008)) * (0.95 + rnd() * 0.1))}`);
  for (const palette of ["mixtape", "paper", "ink"]) {
    const r = loadRace(setup({ columns: { date: "Year", name: "Name", value: "V" }, palette }, csv.join("\n")));
    assert.deepEqual(r.errors, []);
    assert.deepEqual(colorProblems(r.model, r.spec), [], palette);
  }
  // the two-ink palette may run out with this many; then the advice is a fuller palette or fewer bars, not entityColors
  const duo = loadRace(setup({ columns: { date: "Year", name: "Name", value: "V" }, palette: "duo" }, csv.join("\n")));
  for (const p of colorProblems(duo.model, duo.spec)) assert.match(p, /paper or mixtape|fewer bars/);
});

test("a two-ink palette draws at most four lines and says so", () => {
  const r = loadRace(setup({ chart: "line", palette: "duo" }));
  assert.equal(r.model.entities.length, 4);
  assert.match(r.warnings.join(" "), /two inks.*at most 4 lines/);
  assert.deepEqual(colorProblems(r.model, r.spec), []);
});

test("lines need clearly different colours even for normal vision: two blush lines fail", () => {
  const r = loadRace(setup({ chart: "line", top: 5, entityColors: { North: "#cf8a70", South: "#d99a82" } }));
  assert.match(colorProblems(r.model, r.spec).join("\n"), /North and South are lines in colours too close/);
  const own = loadRace(setup({ chart: "line", top: 5, palette: "duo", series: ["#122f24", "#8e4030", "#4f826a", "#cf8a70", "#5c2a20"] }));
  assert.match(colorProblems(own.model, own.spec).join("\n"), /colour-blind/, "a dark rose next to a dark forest line fails");
});
