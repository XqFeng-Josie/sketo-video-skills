import { test } from "node:test";
import assert from "node:assert/strict";
import { segments, stepAt, timeOf, valuesAt, orderAt, positionsAt, frameState, formatValue, totalSeconds, niceTicks, tickText, widestValueTexts } from "./race-model.mjs";

const M = (over = {}) => ({
  labels: ["2000", "2001", "2002"],
  entities: [{ name: "A" }, { name: "B" }, { name: "C" }],
  values: [[10, 5, 1], [10, 20, 2], [12, 30, null]],
  top: 2, others: false, tau: 0.5, scale: "dynamic",
  timeline: { intro: 1, step: 2, outro: 3, holds: [] },
  fmt: { locale: "en-US", decimals: 0 },
  ...over,
});

test("the timeline: an intro hold, one step per period, holds at notes, an outro", () => {
  const m = M({ timeline: { intro: 1, step: 2, outro: 3, holds: [{ at: 1, seconds: 1.5 }] } });
  assert.equal(totalSeconds(m), 1 + 2 + 1.5 + 2 + 3);
  assert.equal(stepAt(m, 0), 0);
  assert.equal(stepAt(m, 1), 0);
  assert.equal(stepAt(m, 2), 0.5);
  assert.equal(stepAt(m, 3), 1);
  assert.equal(stepAt(m, 4), 1, "held at 2001");
  assert.equal(stepAt(m, 4.5), 1);
  assert.equal(stepAt(m, 5.5), 1.5);
  assert.equal(stepAt(m, 6.5), 2);
  assert.equal(stepAt(m, 99), 2);
  assert.equal(timeOf(m, 1), 3);
  assert.equal(timeOf(m, 2), 6.5);
  assert.equal(segments(m).length, 5);
});

test("values move on a straight line between periods; an absent value stays absent until the next known one", () => {
  const m = M();
  assert.deepEqual(valuesAt(m, 0.5), [10, 12.5, 1.5]);
  assert.deepEqual(valuesAt(m, 1.5), [11, 25, null]);
  assert.deepEqual(valuesAt(m, 2), [12, 30, null]);
});

test("order: largest first, ties by entity order, absent left out", () => {
  assert.deepEqual(orderAt(M(), 0), [0, 1, 2]);
  assert.deepEqual(orderAt(M(), 2), [1, 0]);
  const tie = M({ values: [[5, 5, 5], [5, 5, 5], [5, 5, 5]] });
  assert.deepEqual(orderAt(tie, 1), [0, 1, 2]);
});

test("positions: settled ranks when nothing changed in the last tau seconds; a swap glides through in between", () => {
  const m = M();
  const settled = positionsAt(m, 1); // T=1 → s=0, nothing before
  assert.deepEqual(settled, [0, 1, 2]);
  // A and B cross at s where 10 = 5 + 15s → s = 1/3 → T = 1 + 2/3
  const crossT = 1 + 2 / 3;
  const mid = positionsAt(m, crossT + 0.25);
  assert.ok(mid[0] > 0 && mid[0] < 1, `A gliding down: ${mid[0]}`);
  assert.ok(mid[1] > 0 && mid[1] < 1, `B gliding up: ${mid[1]}`);
  assert.ok(Math.abs(mid[0] + mid[1] - 1) < 1e-9, "they stay one slot apart in sum");
  const after = positionsAt(m, crossT + 0.51);
  assert.deepEqual(after.slice(0, 2), [1, 0]);
  assert.equal(after[2], 2, "rank past top is capped at top (just below the list)");
});

test("frame state: bars with values, widths against the scale, others, the counter label", () => {
  const m = M({ others: true, top: 1 });
  const f = frameState(m, 1); // s = 0
  assert.equal(f.label, "2000");
  assert.equal(f.max, 10, "dynamic scale is the largest bar or the others bar");
  assert.deepEqual(f.bars.map((b) => [b.e, b.value, b.pos]), [[0, 10, 0], [1, 5, 1], [2, 1, 1]]);
  assert.deepEqual([f.others.value, f.others.count], [6, 2]);
  const end = frameState(m, 99);
  assert.equal(end.label, "2002");
  assert.equal(end.bars.find((b) => b.e === 1).value, 30);
  assert.equal(end.others.value, 12);
  assert.equal(end.max, 30);
  const fixed = frameState(M({ scale: "fixed" }), 1);
  assert.equal(fixed.max, 30);
});

test("value formatting: locale grouping, decimals, compact, prefix/suffix and currency", () => {
  assert.equal(formatValue(1234567.25, { locale: "en-US", decimals: 0 }), "1,234,567");
  assert.equal(formatValue(1234.5, { locale: "de-DE", decimals: 1 }), "1.234,5");
  assert.equal(formatValue(1234567, { locale: "en-US", compact: true }), "1.2M");
  assert.equal(formatValue(950, { locale: "en-US", compact: true }), "950");
  assert.equal(formatValue(12.5, { locale: "en-US", decimals: 1, prefix: "$", suffix: " bn" }), "$12.5 bn");
  assert.equal(formatValue(1200, { locale: "en-GB", currency: "GBP", decimals: 0 }), "£1,200");
});

test("axis ticks: compact labels keep enough decimals to differ (1B, 1.2B, 1.4B)", () => {
  const fmt = { locale: "en-US", compact: true, decimals: 1 };
  const ticks = niceTicks(1.45e9).map((v) => tickText(v, 1.45e9, fmt));
  assert.equal(new Set(ticks).size, ticks.length, ticks.join(" "));
  assert.equal(ticks[0], "0");
  const big = [1e9, 1.2e9, 1.4e9].map((v) => tickText(v, 1.5e9, fmt, 2e8));
  assert.deepEqual(big, ["1B", "1.2B", "1.4B"]);
  assert.deepEqual([0, 2500, 5000].map((v) => tickText(v, 6000, { locale: "en-US", prefix: "$" }, 2500)), ["$0", "$2,500", "$5,000"]);
});

test("the widest value label is found among every value the race can show, not just the largest", () => {
  const fmt = { locale: "en-US", compact: true, decimals: 1 };
  const texts = widestValueTexts([[709.7e6, 5e6], [1.4e9, 2e6]], fmt);
  assert.ok(texts.includes("709.7M"));
  assert.ok(texts.some((t) => /^\d{3}\.\dM$/.test(t)));
});
