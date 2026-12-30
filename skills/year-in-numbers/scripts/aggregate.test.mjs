// node --test skills/year-in-numbers/scripts/aggregate.test.mjs
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseCsv, aggregate } from "./aggregate.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const dirs = [];
after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));

const CSV = `Date,Distance (km),Type,Name
2026-01-01,5.2,Road,New year jog
2026-01-02,8,Trail,"Ridge, east side"
2026-01-03,10.5,Road,Tempo
2026-02-14,21.1,Road,Half
2026-02-14,3,Road,Cool-down
2026/3/9,12,Trail,Hills
`;

test("parseCsv handles quotes, commas inside quotes and a header", () => {
  const rows = parseCsv(CSV);
  assert.equal(rows.length, 6);
  assert.equal(rows[1].Name, "Ridge, east side");
  assert.equal(rows[0]["Distance (km)"], "5.2");
  assert.equal(parseCsv("a\tb\n1\t2\n")[0].b, "2");
});

test("aggregate sums by month and day, finds streaks, bests and categories", () => {
  const a = aggregate(parseCsv(CSV), { date: "Date", value: "Distance (km)", category: "Type", name: "Name" });
  assert.equal(a.year, 2026);
  assert.equal(a.rows, 6);
  assert.equal(a.sum, 59.8);
  assert.equal(a.months[0].value, 23.7);
  assert.equal(a.months[1].value, 24.1);
  assert.equal(a.months[2].value, 12);
  assert.equal(a.months[11].value, 0);
  assert.equal(a.activeDays, 5);
  assert.equal(a.days["2026-02-14"], 24.1);
  assert.equal(a.longestStreak, 3);
  assert.deepEqual(a.bestDay, { date: "2026-02-14", value: 24.1 });
  assert.equal(a.bestMonth.month, 2);
  assert.deepEqual(a.categories[0], { name: "Road", count: 4, sum: 39.8 });
  assert.equal(a.top[0].name, "Half");
});

test("--count counts rows instead of summing", () => {
  const a = aggregate(parseCsv(CSV), { date: "Date", count: true });
  assert.equal(a.sum, 6);
  assert.equal(a.months[0].value, 3);
  assert.equal(a.days["2026-02-14"], 2);
});

test("bad dates and numbers name the row; a missing column lists the columns", () => {
  assert.throws(() => aggregate(parseCsv("Date,km\n2026-13-01,4\n"), { date: "Date", value: "km" }), /row 2.*2026-13-01/);
  assert.throws(() => aggregate(parseCsv("Date,km\n2026-01-01,lots\n"), { date: "Date", value: "km" }), /row 2.*lots/);
  assert.throws(() => aggregate(parseCsv("Date,km\n2026-01-01,4\n"), { date: "When", value: "km" }), /Date, km/);
});

test("the CLI prints JSON and exits 1 on bad input", () => {
  const d = mkdtempSync(join(tmpdir(), "yin-agg-")); dirs.push(d);
  writeFileSync(join(d, "runs.csv"), CSV);
  const ok = spawnSync(process.execPath, [join(here, "aggregate.mjs"), join(d, "runs.csv"), "--date=Date", "--value=Distance (km)"], { encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(JSON.parse(ok.stdout).sum, 59.8);
  const bad = spawnSync(process.execPath, [join(here, "aggregate.mjs"), join(d, "runs.csv"), "--date=Nope"], { encoding: "utf8" });
  assert.equal(bad.status, 1);
});
