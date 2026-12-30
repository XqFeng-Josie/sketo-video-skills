import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePeriod, parseNumber, buildTable, periodLabel } from "./race-data.mjs";
import { parseCsv } from "./aggregate.mjs";

test("periods: years, quarters, months and days in the common spellings", () => {
  assert.deepEqual(parsePeriod("1998"), { kind: "year", y: 1998, m: 1, d: 1 });
  assert.equal(parsePeriod("2024-Q3").kind, "quarter");
  assert.equal(parsePeriod("Q3 2024").m, 7);
  assert.equal(parsePeriod("2024 q1").m, 1);
  assert.deepEqual(parsePeriod("2024-03"), { kind: "month", y: 2024, m: 3, d: 1 });
  assert.deepEqual(parsePeriod("2024/3"), { kind: "month", y: 2024, m: 3, d: 1 });
  assert.deepEqual(parsePeriod("Mar 2024"), { kind: "month", y: 2024, m: 3, d: 1 });
  assert.deepEqual(parsePeriod("September 2024"), { kind: "month", y: 2024, m: 9, d: 1 });
  assert.deepEqual(parsePeriod("2024-03-15"), { kind: "day", y: 2024, m: 3, d: 15 });
  assert.deepEqual(parsePeriod("2024.3.5"), { kind: "day", y: 2024, m: 3, d: 5 });
  assert.deepEqual(parsePeriod("2024-03-15T10:00:00Z"), { kind: "day", y: 2024, m: 3, d: 15 });
  assert.equal(parsePeriod("2024-02-30"), null, "not a real date");
  assert.equal(parsePeriod("3/15/2024"), null, "ambiguous without dateOrder");
  assert.deepEqual(parsePeriod("3/15/2024", "mdy"), { kind: "day", y: 2024, m: 3, d: 15 });
  assert.deepEqual(parsePeriod("15/3/2024", "dmy"), { kind: "day", y: 2024, m: 3, d: 15 });
  assert.equal(parsePeriod("soon"), null);
});

test("period labels follow the locale", () => {
  assert.equal(periodLabel({ kind: "year", y: 1998, m: 1, d: 1 }, "en-US"), "1998");
  assert.equal(periodLabel({ kind: "month", y: 2024, m: 3, d: 1 }, "en-US"), "Mar 2024");
  assert.equal(periodLabel({ kind: "quarter", y: 2024, m: 7, d: 1 }, "en-US"), "Q3 2024");
  assert.equal(periodLabel({ kind: "day", y: 2024, m: 3, d: 15 }, "en-GB"), "15 Mar 2024");
  assert.equal(periodLabel({ kind: "month", y: 2024, m: 3, d: 1 }, "zh-CN"), "2024年3月");
  assert.equal(periodLabel({ kind: "quarter", y: 2024, m: 7, d: 1 }, "zh-CN"), "2024年第3季度");
});

test("numbers: grouping, currency signs, percent, parentheses; blanks are missing", () => {
  assert.equal(parseNumber("1,234.5"), 1234.5);
  assert.equal(parseNumber(" $12,000 "), 12000);
  assert.equal(parseNumber("€3.5"), 3.5);
  assert.equal(parseNumber("12%"), 12);
  assert.equal(parseNumber("(40)"), -40);
  assert.equal(parseNumber("1.234,5", ","), 1234.5);
  assert.equal(parseNumber(""), null);
  assert.equal(parseNumber("NA"), null);
  assert.equal(parseNumber("n/a"), null);
  assert.ok(Number.isNaN(parseNumber("lots")));
});

const LONG = `Month,Region,Sales
2024-01,North,100
2024-01,South,80
2024-02,North,120
2024-02,South,150
2024-03,North,130
2024-03,South,140
2024-03,West,90
`;
test("long format: one row per period and entity", () => {
  const t = buildTable(parseCsv(LONG), { date: "Month", name: "Region", value: "Sales" });
  assert.deepEqual(t.errors, []);
  assert.equal(t.kind, "month");
  assert.deepEqual(t.periods.map((p) => p.label), ["Jan 2024", "Feb 2024", "Mar 2024"]);
  assert.deepEqual(t.entities.map((e) => e.name), ["North", "South", "West"]);
  assert.deepEqual(t.values, [[100, 80, null], [120, 150, null], [130, 140, 90]]);
  assert.equal(t.decimals, 0);
});

test("wide format: a column per entity", () => {
  const csv = "Year,Oslo,Bergen,Tromsø\n2001,10.5,8,\n2002,11,9.25,3\n";
  const t = buildTable(parseCsv(csv), { date: "Year" });
  assert.deepEqual(t.errors, []);
  assert.deepEqual(t.entities.map((e) => e.name), ["Oslo", "Bergen", "Tromsø"]);
  assert.deepEqual(t.values, [[10.5, 8, null], [11, 9.25, 3]]);
  assert.equal(t.decimals, 2);
});

test("rows are sorted by date; missing periods in a regular series are filled by interpolation, and reported", () => {
  const csv = "Year,A,B\n2003,30,5\n2000,0,2\n2001,10,3\n";
  const t = buildTable(parseCsv(csv), { date: "Year" });
  assert.deepEqual(t.periods.map((p) => p.label), ["2000", "2001", "2002", "2003"]);
  assert.deepEqual(t.values[2], [20, 4]);
  assert.match(t.notes.join(" "), /2002/);
});

test("gaps inside an entity's run are interpolated; before its first and after its last value it is absent", () => {
  const csv = "Year,A,B\n2000,1,\n2001,,10\n2002,3,20\n2003,4,\n";
  const t = buildTable(parseCsv(csv), { date: "Year" });
  assert.deepEqual(t.values.map((r) => r[0]), [1, 2, 3, 4]);
  assert.deepEqual(t.values.map((r) => r[1]), [null, 10, 20, null]);
  const z = buildTable(parseCsv(csv), { date: "Year", missing: "zero" });
  assert.deepEqual(z.values.map((r) => r[1]), [0, 10, 20, 0]);
});

test("transactions: bucket by period and add up; cumulative running totals", () => {
  const csv = "Date,Store,Amount\n2024-01-03,Leeds,10\n2024-01-20,Leeds,5\n2024-02-02,York,7\n2024-02-09,Leeds,1\n";
  const dup = buildTable(parseCsv(csv), { date: "Date", name: "Store", value: "Amount", period: "month" });
  assert.match(dup.errors.join(" "), /twice|combine/);
  const t = buildTable(parseCsv(csv), { date: "Date", name: "Store", value: "Amount", period: "month", combine: "sum" });
  assert.deepEqual(t.errors, []);
  assert.deepEqual(t.values, [[15, null], [1, 7]]);
  const c = buildTable(parseCsv(csv), { date: "Date", name: "Store", value: "Amount", period: "month", combine: "sum", cumulative: true });
  assert.deepEqual(c.values, [[15, null], [16, 7]]);
});

test("groups come from a column and must not change for one entity", () => {
  const csv = "Year,Country,Continent,Pop\n2000,Chad,Africa,8\n2000,Peru,Americas,26\n2001,Chad,Africa,9\n2001,Peru,Americas,26.5\n";
  const t = buildTable(parseCsv(csv), { date: "Year", name: "Country", value: "Pop", group: "Continent" });
  assert.deepEqual(t.entities.map((e) => e.group), ["Africa", "Americas"]);
  const bad = buildTable(parseCsv(csv.replace("2001,Chad,Africa", "2001,Chad,Asia")), { date: "Year", name: "Country", value: "Pop", group: "Continent" });
  assert.match(bad.errors.join(" "), /Chad/);
});

test("every problem is listed with its row: unknown columns, bad dates, bad numbers, mixed period kinds, negatives", () => {
  const rows = parseCsv("Month,Region,Sales\n2024-01,North,abc\n2024-13,South,4\n2024,West,5\n2024-02,East,-3\n");
  const t = buildTable(rows, { date: "Month", name: "Region", value: "Sales" });
  const all = t.errors.join("\n");
  assert.match(all, /row 2.*abc/);
  assert.match(all, /row 3.*2024-13/);
  assert.match(all, /mix|kinds/);
  assert.match(all, /negative/);
  const cols = buildTable(rows, { date: "When", name: "Region", value: "Sales" });
  assert.match(cols.errors.join(" "), /no column "When".*Month, Region, Sales/);
});

test("needs at least two periods to race", () => {
  const t = buildTable(parseCsv("Year,A,B\n2000,1,2\n"), { date: "Year" });
  assert.match(t.errors.join(" "), /two periods/);
});
