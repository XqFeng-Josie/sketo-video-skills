import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildSpec, creditSeconds, openPairs, validateSpec } from "../spec.mjs";

const h = JSON.parse(readFileSync(new URL("fixtures/quillmark.history.json", import.meta.url)));
const stars = JSON.parse(readFileSync(new URL("fixtures/quillmark.stars.json", import.meta.url)));
const secs = (s) => s.scenes.reduce((a, x) => a + x.seconds, 0);
// a long history, as read-history would give for a 9-year repo (only the fields buildSpec reads)
const long = { ...h, commits: { ...h.commits, byYear: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [String(2018 + i), 100 + i])) }, people: { ...h.people, total: { value: 129 } }, releases: { ...h.releases, total: { value: 28 } } };

test("anniversary: title → week grid → day grids → stars → releases → credits → end, about 45 s", () => {
  const s = buildSpec(long, { ...stars, source: "github", weeks: [["2020-01-05", 3]] });
  assert.deepEqual(s.scenes.map((x) => x.plate), ["title", "gridWeeks", "grid", "stars", "releases", "credits", "end"]);
  assert.ok(secs(s) >= 40 && secs(s) <= 50, `${secs(s)} s`);
  assert.deepEqual(s.scenes[2].years, [2025, 2026]);
  assert.deepEqual(validateSpec(s), []);
});

test("a short history opens on the day grid; no stars means no star plate", () => {
  const s = buildSpec(h, null);
  assert.deepEqual(s.scenes.map((x) => x.plate), ["title", "grid", "releases", "credits", "end"]);
});

test("year in review is about 30 s and asks the person's team for the credits", () => {
  const person = { ...h, read: { ...h.read, filters: { since: "2026-01-01", until: "2026-12-31", author: "Priya Natarajan", path: null } } };
  const s = buildSpec(person, null, { template: "year-in-review", team: h, teamPath: "team.json" });
  assert.ok(secs(s) >= 24 && secs(s) <= 34, `${secs(s)} s`);
  assert.equal(s.scenes.find((x) => x.plate === "credits").history, "team");
  assert.deepEqual(validateSpec(s), []);
});

test("milestone needs stars; farewell needs an author", () => {
  assert.throws(() => buildSpec(h, null, { template: "milestone" }), /needs stars/);
  assert.throws(() => buildSpec(h, null, { template: "farewell" }), /--author/);
  const m = buildSpec(h, stars, { template: "milestone" });
  assert.equal(m.scenes[0].name, "3,200 stars");
});

test("validateSpec lists every problem (fixture: a broken spec)", () => {
  const p = validateSpec({ history: 3, palette: "neon", formats: ["4:3"], scenes: [{ plate: "pie", seconds: 99 }, { plate: "grid", seconds: 5, years: [2020, 2021, 2022] }], moments: [{ date: "May 2024", text: "x" }] });
  for (const re of [/history/, /palette "neon"/, /formats/, /plate "pie"/, /seconds/, /one or two years/, /moments\[0\]/]) assert.ok(p.some((x) => re.test(x)), `${re} in\n${p.join("\n")}`);
});

test("pairs are offered once and disappear once decided", () => {
  assert.equal(openPairs(h, {}).length, 1);
  assert.equal(openPairs(h, { exclude: ["adal"] }).length, 0);
  assert.equal(creditSeconds(3, 10), 6);
  assert.equal(creditSeconds(500, 10), 10);
});
