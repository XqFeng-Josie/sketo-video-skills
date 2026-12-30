// node --test skills/year-in-numbers/scripts/numbers.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { numberPlan, formatWith, countAt, percents, longestStreak, calendarModel, layoutLines, monthName, splitNumeral } from "./numbers.mjs";

test("numbers keep the decimals they were given and group thousands", () => {
  assert.equal(formatWith(12480, numberPlan(12480, {})), "12,480");
  assert.equal(formatWith(4.5, numberPlan(4.5, {})), "4.5");
  assert.equal(formatWith(3.14159, numberPlan(3.14159, {})), "3.14");
  assert.equal(formatWith(1234.5, numberPlan(1234.5, { decimals: 0 })), "1,235");
  assert.equal(formatWith(2026, numberPlan(2026, { group: false })), "2026");
});

test("compact numbers use K/M in English and 万/亿 in Chinese, fixed by the final value", () => {
  const en = numberPlan(128400, { compact: true, lang: "en" });
  assert.equal(formatWith(128400, en), "128.4K");
  assert.equal(formatWith(5000, en), "5.0K"); // counting up keeps the same unit and decimals
  const zh = numberPlan(128400, { compact: true, lang: "zh" });
  assert.equal(formatWith(128400, zh), "12.8万");
  assert.equal(formatWith(3200000, numberPlan(3200000, { compact: true, lang: "en" })), "3.2M");
});

test("count-up reaches the exact value and never overshoots", () => {
  const p = numberPlan(52, {});
  assert.equal(countAt(52, 1, p), 52);
  assert.equal(countAt(52, 0, p), 0);
  for (let k = 0; k <= 1; k += 0.05) assert.ok(countAt(52, k, p) <= 52);
  assert.equal(countAt(4.5, 1, numberPlan(4.5, {})), 4.5);
});

test("splitNumeral marks digits for fixed-width slots", () => {
  assert.deepEqual(splitNumeral("1,204.5").map((p) => p.digit), [true, false, true, true, true, false, true]);
});

test("percents sum to exactly 100 (largest remainder)", () => {
  assert.deepEqual(percents([1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(percents([31, 21]), [60, 40]);
  assert.equal(percents([7, 13, 5, 2]).reduce((a, b) => a + b), 100);
});

test("the longest streak counts consecutive days", () => {
  assert.equal(longestStreak(["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-05"]), 3);
  assert.equal(longestStreak(["2026-02-28", "2026-03-01"]), 2);
  assert.equal(longestStreak(["2026-06-01"]), 1);
});

test("a calendar of one month is a month grid; spread over months it's a year of month strips", () => {
  const m = calendarModel({ "2026-10-03": 1, "2026-10-04": 3, "2026-10-20": 6 });
  assert.equal(m.mode, "month");
  assert.equal(m.year, 2026);
  assert.equal(m.month, 10);
  assert.equal(m.days, 31);
  assert.equal(m.firstWeekday, 3); // 1 Oct 2026 is a Thursday (Mon = 0)
  assert.equal(m.active, 3);
  assert.equal(m.level["2026-10-20"], 4);
  assert.ok(m.level["2026-10-03"] >= 1 && m.level["2026-10-03"] < 4);
  const y = calendarModel(["2026-01-02", "2026-07-09"]);
  assert.equal(y.mode, "year");
  assert.equal(y.active, 2);
  assert.equal(y.level["2026-07-09"], 4); // a list of dates: every active day is full strength
});

test("month names in both languages", () => {
  assert.equal(monthName(8, "en"), "Aug");
  assert.equal(monthName(8, "zh"), "8月");
  assert.equal(monthName(8, "en", "letter"), "A");
});

test("layoutLines breaks evenly and respects CJK punctuation", () => {
  const m = (s) => s.length * 10;
  assert.deepEqual(layoutLines("one two three four", { measure: m, maxW: 100, maxLines: 2 }), ["one two", "three four"]);
  assert.equal(layoutLines("a very long title that cannot fit", { measure: m, maxW: 50, maxLines: 2 }), null);
  const zh = layoutLines("我们一起读完了这本书，", { measure: m, maxW: 60, maxLines: 2, cjk: true });
  assert.ok(zh.every((l) => !/^[，。]/.test(l)), zh.join("|"));
  assert.deepEqual(layoutLines("十月，画了很多橘色", { measure: m, maxW: 70, maxLines: 2, cjk: true }), ["十月，", "画了很多橘色"]);
  assert.deepEqual(layoutLines("A year\non foot", { measure: m, maxW: 100, maxLines: 2 }), ["A year", "on foot"]);
});
