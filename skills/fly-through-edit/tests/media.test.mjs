import test from "node:test";
import assert from "node:assert/strict";
import { moments, several, useful } from "../scripts/media.mjs";
test("a clip gives only the pictures the film can show", () => {
  assert.equal(useful(60, 1), 30); assert.equal(useful(59.94, 1), 29.97); assert.equal(useful(30, 1), 30); assert.equal(useful(24, 1), 24); assert.equal(useful(60, 0.5), 60); // slow motion uses all of them
  assert.equal(useful(120, 1), 30); assert.equal(useful(30, 2), 15); assert.equal(useful(0, 1), 30);
});
test("jobs run a few at a time and come back in order", async () => { let on = 0, most = 0; const r = await several([30, 5, 12, 1, 8].map((ms, i) => async () => { most = Math.max(most, ++on); await new Promise((ok) => setTimeout(ok, ms)); on--; return i; }), 2); assert.deepEqual(r, [0, 1, 2, 3, 4]); assert.equal(most, 2); });

test("which moments of a clip to look at: spread over all of it, over a stretch, or named ones", () => {
  assert.deepEqual(moments(12, {}), [1, 3, 5, 7, 9, 11]); assert.deepEqual(moments(12, { from: 4, to: 6, times: 3 }), [4, 5, 6]); assert.deepEqual(moments(12, { at: "3, 4.5" }), [3, 4.5]);
  assert.deepEqual(moments(12, { from: 10, times: 2 }), [10, 11.95]); assert.equal(moments(12, { times: 99 }).length, 24); assert.throws(() => moments(12, { at: "x" }), /seconds/); assert.throws(() => moments(12, { from: 6, to: 5 }), /"--to"/); assert.throws(() => moments(12, { at: "14" }), /12.0 s long/);
});
