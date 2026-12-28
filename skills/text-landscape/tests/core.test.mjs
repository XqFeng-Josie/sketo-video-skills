// Pure parts: the spec, the checks (each with a case that fails it), hyphenation, the rig in Node, the beat clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { check, pickKeep } from "../scripts/spec.mjs";
import * as C from "../scripts/checks.mjs";
import { readTexPatterns, makeHyphenator } from "../scripts/hyphen.mjs";
import { geometry, fitArms } from "../scripts/rig.mjs";
import { clock } from "../scripts/music.mjs";

const TEXT = "Some mornings the work is a hill, and I am the only one on it. Nothing moves for days. I sit with the page and it sits with me. Then one line comes right, a small thing, hardly a sentence, and I carry it a little further than yesterday. So I keep going.";

test("spec: defaults filled, the kept sentence and key word picked when not given", () => {
  const r = check({ text: TEXT });
  assert.deepEqual(r.errors, []);
  assert.equal(r.spec.template, "carry"); assert.equal(r.spec.friend, "scout"); assert.equal(r.spec.look, "book"); assert.equal(r.spec.format, "9:16");
  assert.ok(TEXT.includes(r.spec.keep)); assert.ok(r.spec.keep.includes(r.spec.key));
  assert.equal(pickKeep("一句很长很长很长很长很长很长的话。走过去。对岸在等。", true), "走过去。");
});
test("spec: every problem listed at once", () => {
  const r = check({ template: "carry", text: "too short", keep: "x", format: "16:9", friend: "bob", look: "neon", ink: "glow", music: { file: "nope.mp3" } });
  for (const k of ["needs 45", "format", "friend", "look", "ink", "music.file"]) assert.ok(r.errors.some((e) => e.includes(k)), k + "\n" + r.errors.join("\n"));
});
test("spec: letgo needs a key word; bridge takes none; 竖排 only for bridge; custom look needs colours", () => {
  assert.ok(check({ template: "letgo", text: TEXT, keep: "Set it down." }).errors.some((e) => e.startsWith("key")));
  assert.ok(check({ template: "bridge", text: TEXT, keep: "I keep going", key: "going" }).errors.some((e) => e.startsWith("key")));
  const zh = "每次走到这里我都会停下来脚下是空的对面看起来很远我数过很多次三步或者四步风从中间吹过去我把理由一个一个找出来摆在面前可是对岸的灯一直亮着有人在那边等我。走过去，就是对岸。";
  assert.ok(check({ template: "carry", text: zh, setting: "vertical" }).errors.some((e) => e.includes("竖排")));
  assert.equal(check({ template: "bridge", text: zh, keep: "走过去，就是对岸" }).spec.setting, "vertical");
  assert.ok(check({ text: TEXT, look: "custom", colors: { ground: "#fff" } }).errors.some((e) => e.includes("custom")));
});
test("words: a word split without a hyphen fails; a proper break passes", () => {
  const g = (ch, line, left, extra = {}) => ({ ch, line, left, base: 100 + line * 50, size: 40, block: "body", word: 1, token: "garden", role: "terrain", ...extra });
  const ok = [g("g", 0, 0), g("a", 0, 20), g("r", 0, 40), g("-", 0, 60, { hyphen: true }), g("d", 1, 0), g("e", 1, 20), g("n", 1, 40)];
  assert.ok(C.checkWords(ok).ok);
  const bad = [g("g", 0, 0), g("a", 0, 20), g("r", 0, 40), g("d", 1, 0), g("e", 1, 20), g("n", 1, 40)];
  assert.equal(C.checkWords(bad).ok, false);
});
test("setting: loose justification and Chinese kinsoku fail", () => {
  assert.equal(C.checkSetting({ lines: [{ x0: 0, x1: 300, gap: 3.1, words: 3 }] }).ok, false);
  assert.ok(C.checkSetting({ lines: [{ x0: 0, x1: 300, gap: 1.1, words: 3 }] }).ok);
  assert.equal(C.checkSetting({ lines: [{ han: true, first: "，", end: "了", step: 1, chars: 9 }] }, { zh: true }).ok, false);
  assert.ok(C.checkSetting({ lines: [{ han: true, first: "我", end: "。", step: 1.02, chars: 9 }] }, { zh: true }).ok);
});
test("footing, limbs, poster, beats, contrast, bridge, loudness: each fails on a bad case", () => {
  assert.equal(C.checkFooting([0, 0, 0, 9, 9, 9]).ok, false); assert.ok(C.checkFooting([0, 0.2, 1, 0]).ok);
  // limbs: pixels of the friend's ink on letters (any in the reveal or poster, any while still, more than one moving drawing)
  const o = (t, px, extra = {}) => ({ t, letters: px, piece: 0, at: [1, 1], moving: false, reveal: false, ...extra }), rig0 = { issues: [], count: 0 };
  assert.ok(C.checkOverlap([o(1, 0), o(2, 6), o(3, 40, { moving: true })], rig0).ok);
  assert.equal(C.checkOverlap([o(1, 11, { reveal: true })], rig0).ok, false);
  assert.equal(C.checkOverlap([o(1, 20)], rig0).ok, false);
  assert.equal(C.checkOverlap([o(1, 20, { moving: true }), o(2, 30, { moving: true })], rig0).ok, false);
  // poster: an empty band over 12% at an edge, or the friend cut by the frame
  assert.ok(C.checkBands({ top: 0.05, bottom: 0.1, left: 0.08, right: 0.08 }).ok);
  assert.equal(C.checkBands({ top: 0.35, bottom: 0.1, left: 0.08, right: 0.08 }).ok, false);
  assert.equal(C.checkBands({ top: 0.02, bottom: 0.1, left: 0.08, right: 0.08 }, "top").ok, false);
  const clk = { bpm: 120, timeOfBeat: (b) => (b + 1) * 0.5, isDown: () => true };
  assert.equal(C.checkBeats({ landings: [{ t: 1.6, b: 2 }], keys: [], clock: clk, FPS: 24, music: { composed: true } }).ok, false);
  assert.ok(C.checkBeats({ landings: [{ t: 1.51, b: 2 }], keys: [{ b: 4, kind: "turn" }], clock: clk, FPS: 24, music: { composed: true } }).ok);
  assert.equal(C.checkBeats({ landings: [], keys: [{ b: 3, kind: "turn" }], clock: clk, FPS: 24, music: { composed: true } }).ok, false);
  assert.equal(C.checkContrast({ ground: "#EFE8DA", ink: "#BBBBBB", accent: "#8B3325", soft: "#6F6557" }, "#26386F", "ballpoint").ok, false);
  assert.equal(C.checkBridge({ ok: false, tries: 6, note: "it fell into the gap" }).ok, false);
  assert.equal(C.checkLoudness({ I: -14.1, TP: -0.4 }).ok, false); assert.ok(C.checkLoudness({ I: -14.1, TP: -2 }).ok);
});
test("hulls: a segment through a letter is caught, one beside it is not", () => {
  const glyph = { x: 100, y: 100, a: 0, hull: [[-10, -20], [10, -20], [10, 20], [-10, 20]] };
  const H = new C.Hulls([glyph]);
  assert.equal(H.hits([[80, 100], [120, 100]]).size, 1);
  assert.equal(H.hits([[80, 60], [120, 60]]).size, 0);
});
test("hyphenation: Liang patterns break at proper points", () => {
  const hy = makeHyphenator(readTexPatterns());
  assert.deepEqual(hy("hyphenation").map(Number), [2, 6]);
});
test("rig in Node: an arm along the body is caught and fitted outward; hand targets stay", () => {
  for (const kind of ["scout", "poppy", "bun", "pip", "mochi"]) {
    const bad = { armL: [8, 4], armR: [8, 4] }, g = geometry(kind, bad, [0, 0], 1, 1);
    assert.ok(g.issues.length > 0, kind);
    const fit = fitArms(kind, bad);
    assert.equal(geometry(kind, fit, [0, 0], 1, 1).issues.length, 0, kind + " " + JSON.stringify(fit));
  }
});
test("clock: story beat 0 is a downbeat, the film starts one beat earlier", () => {
  const beats = Array.from({ length: 40 }, (_, i) => 0.3 + i * 0.5), music = { beats, downbeats: beats.filter((_, i) => i % 4 === 0), bpm: 120 };
  const c = clock(music);
  assert.ok(Math.abs(c.timeOfBeat(0) - 0.5) < 1e-6); assert.ok(Math.abs(c.beatAt(c.timeOfBeat(7.25)) - 7.25) < 1e-6);
  assert.ok(c.isDown(8) && !c.isDown(6));
});
