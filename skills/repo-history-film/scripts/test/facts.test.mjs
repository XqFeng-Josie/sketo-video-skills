import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { factTable, mergedPeople, numbersIn, untraced } from "../facts.mjs";

const h = JSON.parse(readFileSync(new URL("fixtures/quillmark.history.json", import.meta.url)));
const stars = JSON.parse(readFileSync(new URL("fixtures/quillmark.stars.json", import.meta.url)));

test("numbersIn normalises thousands, k and spelled-out numbers", () => {
  assert.deepEqual(numbersIn("6,186 commits"), ["6186"]);
  assert.deepEqual(numbersIn("10k stars"), ["10000"]);
  assert.deepEqual(numbersIn("release 1.7.1"), ["1.7.1"]);
  assert.deepEqual(numbersIn("Seventeen years of express"), ["17"]);
  assert.deepEqual(numbersIn("twenty-one releases"), ["21"]);
  assert.deepEqual(numbersIn("The first commit"), []);
});

test("the table holds the repo's numbers with their sources", () => {
  const t = factTable({ main: h }, stars);
  assert.ok(t.get(String(h.commits.total.value)).includes("rev-list"));
  assert.ok(t.has("2023") && t.has("2026"));
  assert.ok(t.has("2.0.0"));
  assert.equal(t.get("3200"), "given by you");
  assert.ok(t.has("3"), "years spanned (2023 to 2026)");
});

test("an invented number is untraced (fixture: a spec claiming 6,200 commits)", () => {
  const t = factTable({ main: h }, null);
  assert.deepEqual(untraced("6,200 commits in three years", t), ["6200"]);
  assert.deepEqual(untraced(`${h.commits.total.value.toLocaleString("en-US")} commits`, t), []);
});

test("merged people count follows aliases and exclusions", () => {
  assert.equal(mergedPeople(h, {}), 4);
  assert.equal(mergedPeople(h, { aliases: { adal: "Ada Lindqvist" } }), 3);
  assert.equal(mergedPeople(h, { aliases: { adal: "Ada Lindqvist" }, exclude: ["Priya Natarajan"] }), 2);
  assert.ok(factTable({ main: h }, null, [], { aliases: { adal: "Ada Lindqvist" } }).has("3"));
});

test("stars gained in a year are facts (the sum of that year's weekly counts)", () => {
  const gh = { source: "github", read: "2026-12-13", weeks: [["2025-12-28", 5], ["2026-01-04", 1234], ["2026-02-01", 2345]], total: { value: 3584, src: "gh" } };
  const t = factTable({ main: h }, gh);
  assert.match(t.get("3579"), /weeks starting in 2026/);
});
