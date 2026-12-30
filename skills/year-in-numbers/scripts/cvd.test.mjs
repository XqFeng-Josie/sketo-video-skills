import test from "node:test";
import assert from "node:assert/strict";
import { simulate, CVD_TYPES, separation } from "./cvd.mjs";
import { deltaEok } from "./color.mjs";

test("greys are unchanged by every simulation", () => {
  for (const t of CVD_TYPES) for (const g of ["#000000", "#808080", "#FFFFFF"]) assert.ok(deltaEok(simulate(g, t), g) < 1, `${t} ${g}`);
});

test("red and green collapse for deutans and protans, not for tritans", () => {
  const r = "#D03A2F", g = "#3E9A3A";
  assert.ok(deltaEok(simulate(r, "deuteranopia"), simulate(g, "deuteranopia")) < deltaEok(r, g) / 3);
  assert.ok(deltaEok(simulate(r, "protanopia"), simulate(g, "protanopia")) < deltaEok(r, g) / 1.5);
  assert.ok(deltaEok(simulate(r, "tritanopia"), simulate(g, "tritanopia")) > deltaEok(r, g) / 2);
});

test("blue and yellow-green confuse tritans", () => {
  assert.ok(deltaEok(simulate("#3A6FD0", "tritanopia"), simulate("#3E9A8A", "tritanopia")) < deltaEok("#3A6FD0", "#3E9A8A"));
});

test("separation reports the closest pair under each vision type", () => {
  const s = separation(["#D03A2F", "#3E9A3A", "#2A4FA8"]);
  assert.deepEqual(Object.keys(s).sort(), ["deuteranopia", "normal", "protanopia", "tritanopia"]);
  assert.ok(s.deuteranopia.min < s.normal.min);
  assert.deepEqual(s.deuteranopia.pair.sort(), [0, 1]);
});
