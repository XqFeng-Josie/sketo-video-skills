import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fromBrand, BRAND_SUPPORT, readable, wall } from "../scripts/brand-map.mjs";
import * as brandMap from "../scripts/brand-map.mjs";
import { checkBrandMap } from "../scripts/brand.mjs";
import { LOOKS } from "../scripts/looks.mjs";
import { contrast, deltaEok } from "../scripts/sketo-lint/color.mjs";
import { catalogue, choose, readSpec, SpecError } from "../scripts/spec.mjs";
import { asWritten, imperial, metres, metric } from "../scripts/units.mjs";
import { LISTS } from "./lists.mjs";

const list = LISTS.climb, refuse = (raw, ...parts) => { let e; try { readSpec(raw, "."); } catch (x) { e = x; } assert.ok(e instanceof SpecError, `should be refused: ${parts[0]}`); const all = e.list.join("\n"); for (const p of parts) assert.match(all, p); return e.list; };

test("sizes are read in every way people write them, and kept in the unit they were typed in", () => {
  for (const [s, m] of [["7 mm", 0.007], ["1.7 m", 1.7], ["1,80 m", 1.8], ["8,849 m", 8849], ["12 km", 12000], ["5 ft 6 in", 1.6764], ["5'6\"", 1.6764], ["98 ft", 29.8704], ["7.5 in", 0.1905], [1.7, 1.7]]) assert.ok(Math.abs(metres(s) - m) < 1e-6, `${s} is ${metres(s)}`);
  assert.throws(() => metres("tall")); assert.throws(() => metres("-3 m")); assert.throws(() => metres("5 bananas")); assert.equal(typeof asWritten, "function"); assert.match(imperial(1.7), /5 ft 7 in/); assert.match(metric(0.007), /7 mm/);
});
test("the numbers choose the story", () => {
  for (const [k, s] of [["climb", "climb"], ["back", "climb"], ["row", "line-up"], ["close", "line-up"], ["lengths", "line-up"], ["beside", "beside"], ["three", "climb"]]) { const { story, ...raw } = LISTS[k], q = readSpec(raw); assert.equal(q.film.story, s, k); assert.ok(q.notes.some((n) => n.startsWith("Story: ")), "the report says why"); void story; }
});
test("a list that fits no story gets an answer about what to change", () => {
  refuse({ things: [{ name: "Rice", model: "rice", height: "7 mm" }, { name: "You", model: "man", height: "1.8 m" }, { name: "Tower", model: "tower", height: "330 m" }] }, /gap of 257 times/, /Put something in between, for example/);
  refuse({ things: [{ name: "Rice", model: "rice", height: "7 mm" }, { name: "Falcon", model: "falcon", height: "7 cm" }, { name: "SLS", model: "sls", height: "7.35 cm" }, { name: "You", model: "man", height: "1.8 m" }] }, /Falcon and SLS are nearly the same size \(1\.05 times\)/);
  refuse({ story: "line-up", things: [{ name: "Cat", model: "cat", height: "40 cm" }, { name: "Bus", model: "bus", height: "4.4 m" }, { name: "Tower", model: "tower", height: "330 m" }] }, /825 times Cat/, /as a climb/);
  refuse({ beside: { name: "Cat", model: "cat", height: "40 cm" }, things: [{ name: "Tower", model: "tower", height: "400 m" }] }, /1,000 times larger than Cat/, /speck/);
  refuse({ things: Array.from({ length: 15 }, (_, i) => ({ name: `T${i}`, model: "rice", height: `${2 ** i} mm` })) }, /15 things are too many/);
  refuse({ things: [{ name: "Cat", model: "cat", height: "40 cm" }, { name: "Bus", model: "bus", height: "4.4 m" }] }, /2 things are too few/); assert.equal(choose(readSpec(list).things, null).story, "climb");
});
test("every problem is listed at once, in plain words", () => {
  const l = refuse({ look: "wood", format: "4:3", units: "feet", fps: 60, tittle: "x", music: "techno", things: [{ name: "Cat", model: "kat", height: "40 cm" }, { model: "bus", height: "4 m", length: "11 m" }, { name: "X", height: "1 m" }, { name: "Y", model: "child" }, { name: "Z", picture: "no.png", height: "tall", beat: "slow" }] }, /no look called "wood"/, /"format" is "4:3"/, /"units" is "feet"/, /"fps"/, /"tittle".*Did you mean "title"/, /"music" is "techno"/, /no model "kat".*Did you mean "cat"/, /a height and a length/, /nothing to show/, /\(Y\) has no size/, /no file no\.png/, /height of Z/, /"beat"/);
  assert.ok(l.length >= 13); refuse({ things: [] }, /at least three things/); refuse([], /one object/); refuse({ ...list, end: { kind: "lift-off" } }, /"lift-off" doesn't go with the story "climb"/); refuse({ ...list, end: { kind: "stay", on: "Moon" } }, /nothing in the list is called that/);
  refuse({ ...LISTS.three, end: { kind: "pin" } }, /needs somebody to point at/); refuse({ ...list, things: [...list.things, list.things[0]] }, /Two things are called/); refuse({ ...list, logo: "none.svg" }, /no file none\.svg/); refuse({ ...list, font: "none.ttf" }, /no file none\.ttf/); refuse({ ...LISTS.beside, story: "climb" }, /"beside" belongs to the story/);
});
test("a size without a source is a note, a size far from the known one is a question, and the set's own size brings its source", () => {
  const q = readSpec({ things: [{ name: "Cat", model: "cat", height: "40 cm" }, { model: "giraffe" }, { name: "Tower", model: "tower", height: "33 m", source: "a slip" }] }); assert.ok(q.notes.some((n) => /^Cat: no source/.test(n))); assert.ok(q.notes.some((n) => /Tower is 10 times smaller than the eiffel tower/i.test(n))); assert.ok(q.things[1].source.length > 10); assert.equal(q.things[1].name, "Giraffe");
  for (const [k, t] of Object.entries(catalogue())) if (t.size) { assert.ok(t.size.source?.length > 12, `${k} has a size and no source`); assert.match(t.size.source, /20\d\d/, `${k}: when was it looked up?`); }
});
test("words can be read on every board, in every look, with the user's own colors and with a brand's", () => {
  for (const [k, l] of Object.entries(LOOKS)) { assert.ok(l.boards.length >= 6, k); for (const b of l.boards) { assert.ok(contrast(l.ink, b) >= 4.5, `${k}: ink on ${b} is ${contrast(l.ink, b).toFixed(2)}`); assert.ok(contrast(l.say, b) >= 2.4, `${k}: the closing line on ${b} is ${contrast(l.say, b).toFixed(2)}`); } l.boards.forEach((b, i) => assert.ok(deltaEok(b, l.boards[(i + 1) % l.boards.length]) > 5, `${k}: boards ${i} and ${i + 1} are too alike`)); }
  refuse({ ...list, colors: { boards: ["#fff", "#000"] } }, /at least four/); refuse({ ...list, colors: { ink: "#EEEEEE" } }, /hard to read/); refuse({ ...list, colors: { ink: "blue", wall: 1 } }, /"wall"/, /not a color/);
  for (const set of [["#2B4BE0", "#F2B705"], ["#0A7B5C", "#F4EDE0", "#E88D67"], ["#111111", "#E4002B", "#7A3CC8"]]) { const w = wall(set); assert.ok(w.length >= 4); for (const b of w) assert.ok(contrast(readable(set[0], w, 4.5), b) > 4.4); }
});
test("a brand.json maps to the wall, the accent, the letters and the logo", () => {
  assert.equal(BRAND_SUPPORT, "full"); assert.doesNotThrow(() => checkBrandMap(brandMap)); const dir = mkdtempSync(join(tmpdir(), "size-brand-")); writeFileSync(join(dir, "logo.svg"), "<svg/>");
  const m = fromBrand({ name: "X", notes: [], colours: [{ hex: "#2B4BE0" }, { hex: "#F2B705" }], roles: { ink: "#101430", accent: "#2B4BE0", accent2: "#F2B705", primary: "#2B4BE0", supports: [] }, fonts: {}, logos: {} }); assert.ok(m.colors.boards.length >= 4); assert.equal(m.colors.accent, "#2B4BE0"); assert.ok(readSpec({ ...list, ...m }));
});

test("a film that goes back to its start ends on its title when nobody wrote a closing line", () => {
  const back = (more) => readSpec({ ...LISTS.climb, title: "One title,|two uses", end: { kind: "back", ...more } }, ".");
  assert.equal(back().film.end.line, "One title,|two uses"); assert.ok(back().notes.some((n) => /title comes back/.test(n)));
  assert.equal(back({ line: "Small again." }).film.end.line, "Small again.");
  assert.equal(readSpec({ ...LISTS.climb, title: "One title", end: { kind: "stay" } }, ".").film.end.line, undefined);
});
