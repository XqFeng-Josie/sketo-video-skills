import { test } from "node:test";
import assert from "node:assert/strict";
import { PALETTES, MAIN_PALETTES, resolvePalette, paletteProblems, contrast } from "../scripts/palettes.mjs";
import { validateEdit, buildTimeline, totalOf, mapSource, sourceAt } from "../scripts/timeline.mjs";
import { normalizeSpec, readTime, parseSubtitles, timeCaptions } from "../scripts/spec.mjs";
import { aspectOf, variants, fitRect, mapBox, autoPlace, estimateBox, safeRect } from "../scripts/layout.mjs";
import { PACKS, PACK_IDS, fontFor } from "../scripts/packs.mjs";
import { synth, mixCues, cuesFor, wav, RATE } from "../scripts/sound.mjs";
import { sharpness, onsets, snap, zoomExpr, shakeExprs } from "../scripts/media.mjs";

const base = { video: "v.mp4", people: "none" };

test("five main palettes plus the opt-in classic, all pass the palette check", () => {
  assert.equal(MAIN_PALETTES.length, 5);
  assert.ok(PALETTES.classic.loud);
  for (const id of Object.keys(PALETTES)) assert.deepEqual(paletteProblems(PALETTES[id]), [], id);
});
test("custom palette from a brand colour; bad colours are input errors", () => {
  const { palette, errors } = resolvePalette({ brand: "#2F6FD0" });
  assert.deepEqual(errors, []);
  assert.ok(contrast(palette.paper, palette.ink) > 7);
  assert.equal(resolvePalette({ brand: "blue" }).errors.length, 1);
  assert.equal(resolvePalette("neon").errors.length, 1);
});
test("palette check fails a palette whose rim and line blur together", () => {
  const p = { ...PALETTES["cream-soda"], ink: "#CFC3B0" };
  assert.ok(paletteProblems(p).some((m) => m.includes("too close")));
});

test("timeline: play, slow motion, freeze and rewind map to output time", () => {
  const edit = [{ from: 0, to: 2 }, { freeze: 2, hold: 1 }, { from: 2, to: 3, speed: 0.5 }, { rewind: [2, 3], speed: 2 }];
  assert.deepEqual(validateEdit(edit, 10), []);
  const p = buildTimeline(edit, 30);
  assert.equal(totalOf(p), 2 + 1 + 2 + 0.5);
  assert.equal(mapSource(p, 1), 1);
  assert.equal(mapSource(p, 2), 2, "a freeze at s comes before the play that starts at s");
  assert.equal(mapSource(p, 2.5), 4);
  assert.equal(sourceAt(p, 2.5), 2);
  assert.ok(Math.abs(sourceAt(p, 5.25) - 2.5) < 1e-9, "rewind plays backwards");
  assert.equal(mapSource(p, 9), null, "cut by the edit");
});
test("edit validation lists every bad piece", () => {
  const errs = validateEdit([{ from: 3, to: 2 }, { freeze: 99, hold: 9 }, { rewind: [1, 9] }, { foo: 1 }], 10);
  assert.equal(errs.length, 5);
});

test("spec: people must be stated, unknown means ask first", () => {
  assert.ok(normalizeSpec({ video: "v.mp4" }).errors.some((e) => e.includes('"people" is required')));
  assert.ok(normalizeSpec({ ...base, people: "unknown" }).errors.some((e) => e.includes("ask the user")));
  assert.deepEqual(normalizeSpec(base).errors, []);
});
test("spec: every caption problem is listed", () => {
  const { errors } = normalizeSpec({ ...base, captions: [{ type: "pop" }, { type: "nope", at: 1 }, { type: "stars", at: 1, score: 9 }, { type: "callout", at: 1, text: "x" }, { type: "sticker", at: 1, kind: "cat" }] });
  assert.ok(errors.length >= 5, errors.join("\n"));
});
test("spec: no shake in the unboxing pack", () => {
  assert.ok(normalizeSpec({ ...base, pack: "unboxing", camera: [{ type: "shake", at: 1 }] }).errors.some((e) => e.includes("no shake")));
});
test("read time: 0.25 s + 0.2 s per Chinese char, 0.3 s per English word, floor for marks", () => {
  assert.equal(readTime({ type: "pop", text: "今日份快乐" }), 0.25 + 5 * 0.2);
  assert.equal(readTime({ type: "pop", text: "wait for it" }), 0.25 + 3 * 0.3);
  assert.equal(readTime({ type: "marks", text: "?" }), 0.8);
});
test("subtitles: SRT and VTT parse", () => {
  const cues = parseSubtitles("1\n00:00:01,000 --> 00:00:02,500\n你好\n\n2\n00:00:03.000 --> 00:00:04.000\n<i>再见</i>\n");
  assert.deepEqual(cues, [{ start: 1, end: 2.5, text: "你好" }, { start: 3, end: 4, text: "再见" }]);
});
test("captions get pack fonts, default sizes and durations; bug spans the video", () => {
  const { spec } = normalizeSpec({ ...base, pack: "game", bug: { text: "游戏日记" }, captions: [{ type: "pop", at: 1, text: "名场面" }] });
  const p = buildTimeline([{ from: 0, to: 5 }], 30);
  const { caps } = timeCaptions(spec, p, totalOf(p));
  assert.equal(caps[0].type, "bug"); assert.equal(caps[0].t1, 5);
  assert.equal(caps[1].font, "impact");
  assert.ok(caps[1].dur >= readTime(caps[1]));
  assert.equal(fontFor({ type: "pop" }, "pets", "en"), "latin");
});
test("every pack has rhythm, density and sounds", () => {
  for (const id of PACK_IDS) { const p = PACKS[id]; assert.ok(p.spring.length === 2 && p.stagger > 0 && p.gagGap > 0 && p.maxOnScreen.portrait > 0, id); }
  assert.equal(PACK_IDS.length, 6);
});

test("layout: aspects, variants and band fit for landscape into 9:16", () => {
  assert.equal(aspectOf(1920, 1080), "16:9");
  assert.equal(aspectOf(720, 1280), "9:16");
  const vs = variants(["source", "9:16", "9:16"], { width: 1920, height: 1080 });
  assert.deepEqual(vs.map((v) => [v.aspect, v.fit]), [["16:9", "cover"], ["9:16", "band"]]);
  const r = fitRect(vs[1], { width: 1920, height: 1080 });
  assert.equal(r.w, 1080); assert.equal(r.h, 608); assert.ok(r.y > 600);
  assert.deepEqual(mapBox([0, 0, 1, 1], r), [0, r.y, 1080, 608]);
});
test("auto placement keeps clear of avoid boxes and other captions", () => {
  const v = variants(["source"], { width: 1080, height: 1920 })[0];
  const caps = [{ type: "pop", text: "今日份快乐", size: 150, t0: 0, t1: 2 }];
  const avoid = [{ t0: 0, t1: 2, box: [0, 1150, 1080, 450] }];
  const [p] = autoPlace(caps, v, avoid);
  const b = estimateBox(p, p.x * v.W, p.y * v.H);
  assert.ok(b[1] + b[3] < 1150 || b[1] > 1600, `placed at ${p.y}`);
  const s = safeRect(v); assert.ok(b[0] >= s[0] && b[0] + b[2] <= s[0] + s[2]);
});

test("sound: every effect synthesises, cues follow captions and edit pieces", () => {
  for (const t of ["ding", "boing", "pop", "whoosh", "stamp", "hit", "sparkle", "rewind", "tick"]) assert.ok(synth(t).length > 100, t);
  const pieces = buildTimeline([{ from: 0, to: 1 }, { freeze: 1, hold: 1 }, { rewind: [0, 1] }], 30);
  const cues = cuesFor([{ type: "marks", t0: 0.2, marks: [{}, {}, {}] }, { type: "stars", t0: 0.5, score: 4 }], pieces);
  assert.equal(cues.filter((c) => c.type === "ding").length, 7);
  assert.ok(cues.some((c) => c.type === "hit") && cues.some((c) => c.type === "rewind"));
  const buf = wav(mixCues(cues, 3));
  assert.equal(buf.readUInt32LE(24), RATE);
});

test("media: sharpness ranks an edge above a flat frame; onsets find clicks; snapping", () => {
  const w = 32, h = 32, flat = new Uint8Array(w * h).fill(128), edge = new Uint8Array(w * h).map((_, i) => ((i % w) > 16 ? 255 : 0));
  assert.ok(sharpness(edge, w, h) > sharpness(flat, w, h));
  const rate = 22050, s = new Float32Array(rate * 3);
  for (const t of [0.5, 1.25, 2.0]) for (let i = 0; i < 400; i++) s[Math.round(t * rate) + i] = Math.sin(i) * Math.exp(-i / 80);
  const on = onsets(s, rate);
  assert.equal(on.length, 3);
  assert.ok(Math.abs(on[1] - 1.25) < 0.05);
  assert.equal(snap(1.2, on), on[1]);
  assert.equal(snap(1.7, on), 1.7);
});
test("media: camera expressions", () => {
  assert.equal(zoomExpr([], 30), "1");
  assert.match(zoomExpr([{ type: "punch", t0: 1, t1: 1.3, scale: 1.3 }], 30), /between\(on,30\.00,39\.00\)/);
  assert.equal(shakeExprs([], { W: 1080, H: 1920 }), null);
  assert.ok(shakeExprs([{ t0: 1, t1: 1.5, amp: 20 }], { W: 1080, H: 1920 }).pad >= 22);
});
