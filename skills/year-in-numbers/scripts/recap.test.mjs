// node --test skills/year-in-numbers/scripts/recap.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { validate, normalize, FORMATS, cardName } from "./recap.mjs";
import { RUNNER } from "./fixtures.mjs";

const clone = (o) => JSON.parse(JSON.stringify(o));
const errs = (over) => validate({ ...clone(RUNNER), ...over });
const withCard = (i, patch) => { const r = clone(RUNNER); r.cards[i] = { ...r.cards[i], ...patch }; return validate(r); };

test("a good recap has no errors and becomes cover + cards + summary", () => {
  assert.deepEqual(validate(RUNNER), []);
  const n = normalize(RUNNER);
  assert.equal(n.cards[0].type, "cover");
  assert.equal(n.cards.at(-1).type, "summary");
  assert.equal(n.cards.length, RUNNER.cards.length + 2);
  assert.equal(n.cards[0].scheme, "alt");
  assert.equal(n.cards.find((c) => c.type === "quote").scheme, "alt");
  assert.ok(n.seconds >= 20 && n.seconds <= 34, `total ${n.seconds}s`);
  let t = 0;
  for (const c of n.cards) { assert.equal(c.start, t); t += c.seconds; }
  assert.ok(n.cards.every((c, i) => c.file === `${String(i + 1).padStart(2, "0")}-${c.type}`));
});

test("required fields and language are checked", () => {
  assert.ok(errs({ period: undefined }).some((e) => /period/.test(e)));
  assert.ok(errs({ title: "" }).some((e) => /title/.test(e)));
  assert.ok(errs({ lang: "fr" }).some((e) => /lang/.test(e)));
  assert.ok(errs({ cards: [] }).some((e) => /cards/.test(e)));
  assert.ok(errs({ cards: Array(9).fill(RUNNER.cards[0]) }).some((e) => /8/.test(e)));
  assert.ok(errs({ music: "song.txt" }).some((e) => /music/.test(e)));
});

test("errors name the card and the field", () => {
  const e = withCard(3, { items: Array(7).fill({ name: "x", value: 1 }) });
  assert.ok(e.some((x) => /cards\[3\]/.test(x) && /top/.test(x) && /3 to 5/.test(x)), e.join("\n"));
  const s = withCard(1, { points: [{ label: "1", value: "lots" }, { label: "2", value: 3 }, { label: "3", value: 4 }] });
  assert.ok(s.some((x) => /cards\[1\]/.test(x) && /points\[0\]\.value/.test(x)), s.join("\n"));
  assert.ok(withCard(0, { type: "pie" }).some((x) => /pie/.test(x)));
});

test("a card without data is an error that says to leave it out (numbers are never filled in)", () => {
  const e = withCard(1, { points: [] });
  assert.ok(e.some((x) => /leave the card out/.test(x)), e.join("\n"));
  assert.ok(withCard(0, { value: undefined }).some((x) => /leave the card out/.test(x)));
});

test("top lists give values for all items or none", () => {
  assert.ok(withCard(3, { items: [{ name: "a", value: 3 }, { name: "b" }, { name: "c", value: 1 }] }).some((x) => /all items or none/.test(x)));
  assert.deepEqual(withCard(3, { items: [{ name: "a" }, { name: "b" }, { name: "c" }] }), []);
});

test("calendar dates must be real dates in one year", () => {
  assert.ok(withCard(2, { days: ["2026-02-30"] }).some((x) => /2026-02-30/.test(x)));
  assert.ok(withCard(2, { days: ["2025-12-31", "2026-01-01"] }).some((x) => /one year/.test(x)));
  assert.deepEqual(withCard(2, { days: { "2026-05-01": 5, "2026-05-02": 0, "2026-05-03": 12.5 } }), []);
});

test("text that is too long is caught before rendering", () => {
  assert.ok(withCard(6, { text: "word ".repeat(40) }).some((x) => /cards\[6\]/.test(x) && /text/.test(x)));
  assert.ok(validate({ ...clone(RUNNER), lang: "zh", title: "这是一个非常非常非常长的中文标题需要更短一些" }).some((x) => /title/.test(x)));
});

test("derived figures come only from the user's numbers", () => {
  const n = normalize(RUNNER);
  const series = n.cards.find((c) => c.type === "series");
  assert.equal(series.headline.value, 2040.6);
  assert.equal(series.peak, 7);
  const ratio = n.cards.find((c) => c.type === "ratio");
  assert.deepEqual(ratio.shares, [60, 40]);
  const cal = n.cards.find((c) => c.type === "calendar");
  assert.equal(cal.model.active, 4);
  assert.equal(cal.model.streak, 3);
  const sum = n.cards.at(-1);
  assert.ok(sum.items.length >= 2 && sum.items.length <= 6);
  assert.equal(sum.items[0].text, "2,040.6");
  assert.equal(sum.items[0].label, "Kilometres run");
});

test("cards can stay off the summary; a series headline can be the last value", () => {
  const r = clone(RUNNER);
  r.cards[0].inSummary = false;
  r.cards[1].headline = "last";
  const n = normalize(r);
  assert.ok(!n.cards.at(-1).items.some((x) => x.label === "Kilometres run"));
  assert.equal(n.cards.find((c) => c.type === "series").headline.value, 112.6);
});

test("formats: a 9:16 story with safe zones, two carousel sizes and a square", () => {
  assert.deepEqual([FORMATS.story.w, FORMATS.story.h], [1080, 1920]);
  assert.deepEqual([FORMATS.xhs.w, FORMATS.xhs.h], [1080, 1440]);
  assert.deepEqual([FORMATS.ig.w, FORMATS.ig.h], [1080, 1350]);
  assert.deepEqual([FORMATS.square.w, FORMATS.square.h], [1080, 1080]);
  assert.ok(FORMATS.story.top >= 200 && FORMATS.story.bottom >= 300);
});

test("cardName gives a readable handle for messages", () => {
  const n = normalize(RUNNER);
  assert.equal(cardName(n.cards[4]), 'card 5 (top: "Longest runs")');
});
