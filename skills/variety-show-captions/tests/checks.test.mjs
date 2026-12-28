// Every check has a fixture that makes it fail (and a passing case).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkReadTime, checkDensity, checkNumbers, checkGlyphs, checkBoxes, checkContrast, checkLoudness, checkSource } from "../scripts/checks.mjs";
import { variants } from "../scripts/layout.mjs";
import { lstar, luminance } from "../scripts/palettes.mjs";

const fx = (n) => JSON.parse(readFileSync(new URL(`./fixtures/${n}`, import.meta.url), "utf8"));
const cap = (o) => ({ type: "pop", text: "今日份快乐", t0: 0, t1: 2, dur: 2, font: "bold", ...o });

test("read time fails a 5-char caption shown for 0.6 s", () => {
  assert.equal(checkReadTime([cap({ dur: 0.6, t1: 0.6 })]).length, 1);
  assert.equal(checkReadTime([cap()]).length, 0);
});
test("density fails four captions at once in 9:16 and two bursts 1 s apart in the pets pack", () => {
  const four = [0, 1, 2, 3].map((i) => cap({ text: `字${i}` }));
  assert.ok(checkDensity(four, "pets", "portrait").some((m) => m.includes("4 captions")));
  const gags = [cap({ type: "burst", t0: 1, t1: 2 }), cap({ type: "burst", t0: 2, t1: 3 })];
  assert.ok(checkDensity(gags, "pets", "portrait").some((m) => m.includes("big gags")));
  assert.equal(checkDensity(gags, "game", "portrait").filter((m) => m.includes("big gags")).length, 1, "game allows 2 s, 1 s still fails");
  assert.equal(checkDensity([cap()], "pets", "portrait").length, 0);
});
test("numbers fail a price the user never gave (fixture: invented-price.json)", () => {
  const f = fx("invented-price.json");
  assert.equal(checkNumbers(f.captions, f.source).length, 2, "the ¥39 price and the 5-star score");
  assert.equal(checkNumbers([cap({ text: "只要29" })], "今天29块").length, 0);
  assert.equal(checkNumbers([cap({ type: "bug", text: "EP.03" })], "").length, 0, "episode labels are exempt");
});
test("glyphs fail a character the font lacks and suggest one that has it", () => {
  const coverage = { bold: new Set([..."今日份快乐"].map((c) => c.codePointAt(0))), round: new Set([..."今日份快乐囧"].map((c) => c.codePointAt(0))) };
  const out = checkGlyphs([cap({ text: "今日份囧" })], coverage);
  assert.equal(out.length, 1); assert.match(out[0], /"囧".*round/);
  assert.equal(checkGlyphs([cap()], coverage).length, 0);
});
test("boxes: outside the safe frame, collisions, and covering the subject (fixture: crowded-boxes.json)", () => {
  const v = variants(["9:16"], { width: 1080, height: 1920 })[0];
  const f = fx("crowded-boxes.json");
  const boxes = f.boxes.map((b) => ({ cap: cap(b.cap), box: b.box }));
  const out = checkBoxes(boxes, v, f.avoid);
  assert.ok(out.some((m) => m.startsWith("safe area")), "a caption under the like/share rail");
  assert.ok(out.some((m) => m.startsWith("collision")));
  assert.ok(out.some((m) => m.startsWith("covers subject")));
  assert.equal(checkBoxes([{ cap: cap(), box: [200, 1200, 600, 200] }], v, []).length, 0);
});
test("covers subject fails even a small corner overlap (fixture: small-overlap.json)", () => {
  const v = variants(["9:16"], { width: 1080, height: 1920 })[0];
  const f = fx("small-overlap.json");
  const out = checkBoxes(f.boxes.map((b) => ({ cap: cap(b.cap), box: b.box })), v, f.avoid);
  assert.ok(out.some((m) => m.startsWith("covers subject")), out.join("\n"));
  assert.equal(checkBoxes(f.clear.map((b) => ({ cap: cap(b.cap), box: b.box })), v, f.avoid).filter((m) => m.startsWith("covers")).length, 0);
});
test("contrast fails a cream rim over white footage and passes it over a dark scene", () => {
  const rim = "#FFF8EA", Lrim = lstar(luminance(rim));
  assert.equal(checkContrast([{ cap: cap(), rim, L: Array(100).fill(Lrim - 3) }]).length, 1);
  assert.equal(checkContrast([{ cap: cap(), rim, L: Array(100).fill(30) }]).length, 0);
});
test("loudness must land within 1 LU of -14", () => {
  assert.equal(checkLoudness(-19.6).length, 1);
  assert.equal(checkLoudness(-14.3).length, 0);
  assert.equal(checkLoudness(NaN).length, 1);
});
test("low-resolution sources are flagged unless accepted", () => {
  assert.equal(checkSource({ width: 608, height: 1080 }, false).problems.length, 1);
  assert.equal(checkSource({ width: 608, height: 1080 }, true).warnings.length, 1);
  assert.equal(checkSource({ width: 1080, height: 1920 }, false).problems.length, 0);
});
