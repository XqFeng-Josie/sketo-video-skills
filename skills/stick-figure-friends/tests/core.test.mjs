// Spec, timeline and the checks, without Chrome. Each check has a fixture that fails it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check } from "../scripts/spec.mjs";
import { planStory, planLoop, loopBars, landingError } from "../scripts/plan.mjs";
import { checkSize, checkWordsClear, checkLimbs, checkFeet, checkSmooth, checkProps, checkLegibility, checkBeats, checkSafeArea, checkLoudness, checkSeam, checkStage, LEGIBLE, PROPS } from "../scripts/checks.mjs";
import { snapBeats, beatConfidence, writeWav } from "../scripts/track.mjs";
import { edgeCrispness } from "../scripts/ledges.mjs";

const tmp = () => mkdtempSync(join(tmpdir(), "pdf-test-"));
const hasFF = spawnSync("ffmpeg", ["-version"]).status === 0;
const photoDir = () => { const d = tmp(); writeFileSync(join(d, "p.jpg"), "x"); return d; };

test("spec: every problem is listed at once", () => {
  const d = photoDir();
  const { errors } = check({ format: "3:2", friend: "pip", wear: { head: "crown" }, scenes: [{ photo: "missing.jpg", template: "surf" }, { photo: "p.jpg", template: "dance", stage: [[2, 0]] }, { photo: "p.jpg", template: "dance", cup: { c: [0.5, 0.5], rx: 0.1, ry: 0.05 } }, { photo: "p.jpg", template: "adventure", stage: [[0, 0.5], [1, 0.5]], gags: ["moonwalk"] }] }, d);
  for (const k of ["format", "friend", "crown", "missing.jpg", "surf", "scenes[1].stage", "cup is only", "moonwalk"]) assert.ok(errors.some((e) => e.includes(k)), `${k} not reported: ${errors.join(" | ")}`);
  rmSync(d, { recursive: true });
});
test("spec: two friends, accessories by slot, a Santa hat on anyone", () => {
  const d = photoDir();
  const ok = check({ friends: ["rio", { name: "poppy", wear: { head: "santa", hold: { item: "balloon", color: "#D2473F" }, feet: "none" } }], scenes: [{ photo: "p.jpg", template: "adventure", stage: [[0, 0.5], [1, 0.5]], words: "oops" }] }, d);
  assert.deepEqual(ok.errors, []); assert.equal(ok.spec.friends.length, 2); assert.equal(ok.spec.friends[1].wear.head, "santa");
  assert.equal(ok.spec.scenes[0].xs.length, 2); assert.deepEqual(ok.spec.scenes[0].facings, [1, -1]);
  const bad = check({ friends: ["rio", "poppy", "bun"], scenes: [{ photo: "p.jpg", template: "dance", stage: [[0, 0.5], [1, 0.5]] }] }, d);
  assert.ok(bad.errors.some((e) => e.includes("one or two")), bad.errors.join(" | "));
  const slot = check({ friend: "bun", wear: { tail: "bow" }, scenes: [{ photo: "p.jpg", template: "dance", stage: [[0, 0.5], [1, 0.5]] }] }, d);
  assert.ok(slot.errors.some((e) => e.includes("unknown slot")), slot.errors.join(" | "));
  rmSync(d, { recursive: true });
});
test("spec: notes, ink and weight", () => {
  const d = photoDir();
  const ok = check({ friend: "poppy", weight: "bold", scenes: [{ photo: "p.jpg", template: "dance", notes: "staff", ink: "dark", stage: [[0, 0.5], [1, 0.5]] }] }, d);
  assert.deepEqual(ok.errors, []); assert.equal(ok.spec.weight, "bold"); assert.equal(ok.spec.scenes[0].notes, "staff"); assert.equal(ok.spec.scenes[0].ink, "dark");
  const bad = check({ weight: "heavy", scenes: [{ photo: "p.jpg", template: "dance", notes: "choir", ink: "chalk", stage: [[0, 0.5], [1, 0.5]] }] }, d);
  for (const k of ["weight", "notes", "ink"]) assert.ok(bad.errors.some((e) => e.includes(k)), `${k}: ${bad.errors.join(" | ")}`);
  rmSync(d, { recursive: true });
});
test("spec: words length and lines", () => {
  const d = photoDir();
  const { errors } = check({ scenes: [{ photo: "p.jpg", template: "dance", stage: [[0, 0.5], [1, 0.5]], words: ["one", "two", "three"] }] }, d);
  assert.ok(errors.some((e) => e.includes("at most 2")));
  const r2 = check({ scenes: [{ photo: "p.jpg", template: "dance", stage: [[0, 0.5], [1, 0.5]], words: "这一行中文太长了真的太长了啊" }] }, d);
  assert.ok(r2.errors.some((e) => e.includes("keep each line to 10")));
  rmSync(d, { recursive: true });
});
test("spec: defaults (loop for one scene, auto ink, Chinese font)", () => {
  const d = photoDir();
  const { errors, spec } = check({ scenes: [{ photo: "p.jpg", template: "daydream", stage: [[0, 0.5], [1, 0.5]], words: "发会儿呆" }] }, d);
  assert.deepEqual(errors, []);
  assert.equal(spec.mode, "loop"); assert.equal(spec.scenes[0].ink, "auto"); assert.equal(spec.scenes[0].words.font, "zh"); assert.deepEqual(spec.size, [1080, 1920]); assert.equal(spec.friends[0].key, "stick");
  rmSync(d, { recursive: true });
});

const grid = (n, spb = 0.5, t0 = 0.5) => Array.from({ length: n }, (_, i) => +(t0 + i * spb).toFixed(3));
test("plan: story scenes start on downbeats, later scenes arrive, earlier ones leave", () => {
  const beats = grid(56), downbeats = beats.filter((_, i) => i % 4 === 0);
  const p = planStory({ beats, downbeats, duration: 28.5, scenes: [{ template: "adventure" }, { template: "dance" }, { template: "cosy" }] });
  assert.ok(!p.error, p.error);
  assert.equal(p.scenes[0].d0, 0); assert.equal(p.scenes[2].d1, Math.ceil(28.5 * 30));
  for (const s of p.scenes.slice(1)) assert.equal((s.b0 - p.firstBeat) % 4, 0);
  assert.deepEqual(p.scenes.map((s) => [s.enter, s.exit]), [[false, true], [true, true], [true, false]]);
});
test("plan: too many bars asked for is refused", () => {
  const beats = grid(20), downbeats = beats.filter((_, i) => i % 4 === 0);
  const p = planStory({ beats, downbeats, duration: 11, scenes: [{ bars: 8, template: "dance" }, { bars: 8, template: "adventure" }] });
  assert.ok(p.error && p.error.includes("bars"));
});
test("plan: a loop is whole bars; 6–12 s loops of an even number of bars", () => {
  assert.ok(planLoop({ beats: grid(15, 0.5, 0), duration: 7 }).error);
  assert.ok(!planLoop({ beats: grid(17, 0.5, 0), duration: 8 }).error);
  const n = loopBars(2.07); assert.ok(n % 2 === 0 && n * 2.07 >= 6 && n * 2.07 <= 12.5);
});

// --- checks, each with a failing fixture ---
test("check limbs: fails on an arm lying on the body", () => {
  assert.equal(checkLimbs({ issueCount: 0, issues: [] }).ok, true);
  const r = checkLimbs({ issueCount: 1, issues: [{ t: 2, scene: 1, friend: "bun", clip: "slip", limb: "left arm", issue: "runs along the outline" }] }); assert.equal(r.ok, false); assert.ok(r.detail.includes("left arm"));
});
test("check feet and smooth: fail on a planted foot that slides, and on a pop", () => {
  assert.equal(checkFeet({ slideMax: 0.3, slides: [] }).ok, true);
  const f = checkFeet({ slideMax: 6, slides: [{ t: 3, scene: 1, friend: "rio", clip: "walk", px: 6 }] }); assert.equal(f.ok, false); assert.ok(f.detail.includes("walk"));
  const sunk = checkFeet({ slideMax: 0.2, slides: [], sinkCount: 12, sinks: [{ t: 22.5, scene: 1, friend: "poppy", clip: "bump", units: -18 }] }); assert.equal(sunk.ok, false); assert.ok(sunk.detail.includes("below the edge"));
  assert.equal(checkSmooth({ pops: [], popMax: 2 }).ok, true);
  assert.equal(checkSmooth({ pops: [{ t: 1, scene: 1, friend: "rio", clip: "slip", joint: "head", units: 12 }], popMax: 12 }).ok, false);
});
test("check props: fails when a prop lies across objects, warns when it touches them", () => {
  assert.equal(checkProps([{ scene: 1, worst: 0.02, at: 1 }]).ok, true);
  assert.equal(checkProps([{ scene: 1, worst: PROPS.share * 0.7, at: 1 }]).warn, true);
  assert.equal(checkProps([{ scene: 1, worst: PROPS.share + 0.1, at: 1 }]).ok, false);
});
test("check legibility: fails on a pale line on a pale photo", () => {
  assert.equal(checkLegibility([{ scene: 1, line: 3.1, text: 4 }]).ok, true);
  const r = checkLegibility([{ scene: 1, line: LEGIBLE.line - 0.3, text: 1.2 }]); assert.equal(r.ok, false); assert.ok(r.detail.includes("friend") && r.detail.includes("words"));
});
test("check beats: every beat lands within half a frame; fails when the beats miss the music's hits", () => {
  const beats = grid(16);
  assert.equal(checkBeats({ beats, fps: 30 }).ok, true);
  assert.ok(checkBeats({ beats: beats.map((t) => t + 0.013), fps: 30 }).detail.includes("ms"));
  const onsets = beats.map((t) => t + 0.004);
  assert.equal(checkBeats({ beats, onsets, userTrack: true }).ok, true);
  assert.equal(checkBeats({ beats, onsets: beats.map((t) => t + 0.2), userTrack: true }).ok, false);
});
test("snap: beats move onto nearby hits but never make the gaps uneven", () => {
  const beats = grid(8), ons = beats.map((t, i) => ({ t: t + (i === 3 ? 0.05 : 0.01), s: 1 })).concat([{ t: beats[5] + 0.11, s: 9 }]);
  const out = snapBeats(beats, ons);
  assert.ok(Math.abs(out[3] - (beats[3] + 0.05)) < 1e-6);
  assert.ok(Math.abs(out[5] - beats[5]) < 0.12);
  assert.ok(beatConfidence(out, ons) > 0.8);
});
test("check text fit: fails when a line runs off the frame", () => {
  assert.equal(checkSafeArea([{ x0: 80, y0: 150, x1: 700, y1: 400 }], [1080, 1920], "9:16").ok, true);
  assert.equal(checkSafeArea([{ x0: 80, y0: 150, x1: 1070, y1: 400 }], [1080, 1920], "9:16").ok, false);
  assert.equal(checkSafeArea([{ x0: 80, y0: 1700, x1: 700, y1: 1880 }], [1080, 1920], "9:16").ok, false);
});
test("check loudness: fails far from -14 LUFS", { skip: !hasFF }, () => {
  const d = tmp(), N = 44100 * 3, L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = R[i] = 0.02 * Math.sin((2 * Math.PI * 440 * i) / 44100);
  writeWav(join(d, "quiet.wav"), L, R); assert.equal(checkLoudness(join(d, "quiet.wav")).ok, false);
  rmSync(d, { recursive: true });
});
test("check loop seam: fails on a click at the loop point", { skip: !hasFF }, () => {
  const d = tmp(), N = 44100 * 2, L = new Float32Array(N), R = new Float32Array(N);
  for (let i = 0; i < N; i++) L[i] = R[i] = 0.3 * Math.sin((2 * Math.PI * 2 * i) / N); // two whole cycles: seamless
  writeWav(join(d, "ok.wav"), L, R); assert.equal(checkSeam(join(d, "ok.wav")).ok, true);
  for (let i = 0; i < N; i++) L[i] = R[i] = 0.3 * (i / N); // a ramp: jumps back at the seam
  writeWav(join(d, "click.wav"), L, R); assert.equal(checkSeam(join(d, "click.wav")).ok, false);
  rmSync(d, { recursive: true });
});
test("landing error is at most half a frame at 30 fps", () => { assert.ok(landingError(grid(40, 0.517, 0.13)) <= 1 / 60 + 1e-9); });
test("check stage: fails on a soft horizon, nothing under a foot, a foot off the edge, or leaving the frame", () => {
  const good = [{ scene: 1, x: 400, strength: 60, offset: 0 }], none = { bounds: [] };
  assert.equal(checkStage([{ softHorizon: false, seated: false }], good, none).ok, true);
  assert.equal(checkStage([{ softHorizon: true, seated: true }], good, none).ok, false); // nobody sits on the sea's line either
  assert.equal(checkStage([{ softHorizon: true, seated: false }], good, none).ok, false);
  assert.equal(checkStage([null], [{ scene: 1, x: 900, strength: 6, offset: 0 }], none).ok, false);
  assert.equal(checkStage([null], [{ scene: 1, x: 400, strength: 60, offset: 20 }], none).ok, false);
  assert.equal(checkStage([null], good, { bounds: [{ t: 3, scene: 1, what: "head cut off at the top" }] }).ok, false);
});
test("check legibility: a busy patch behind the friend warns (not for a cup bath)", () => {
  const r = checkLegibility([{ scene: 1, line: 4, lineBusy: 1.85 }], LEGIBLE, ["dance"]); assert.equal(r.ok, true); assert.equal(r.warn, true);
  assert.ok(!checkLegibility([{ scene: 1, line: 4, lineBusy: 1.3 }], LEGIBLE, ["cosy"]).warn);
});
test("check size: warns when a friend is under 16% of the frame's height", () => {
  assert.ok(!checkSize([[0.22]]).warn); assert.ok(checkSize([[0.22, 0.12]]).warn); assert.ok(checkSize([[0.1]]).detail.includes("10%"));
});
test("check words-clear: warns when a head sits under the words", () => {
  assert.ok(!checkWordsClear({ words: [{ scene: 1, frames: 100, hits: 2, t: 1 }] }).warn); assert.ok(checkWordsClear({ words: [{ scene: 1, frames: 100, hits: 40, t: 1 }] }).warn);
});
test("check legibility: a friend lost in busy flowers fails, except in a cup", () => {
  const m = [{ scene: 1, line: 5, lineBusy: 1.6, text: null }];
  assert.equal(checkLegibility(m, undefined, ["daydream"]).ok, false); assert.equal(checkLegibility(m, undefined, ["cosy"]).ok, true);
});
// a red roof against a blue sky can be as bright as the sky: crispness is measured in colour, so it is a
// crisp edge; the same edge blurred into a soft horizon is not
test("edge crispness: an equally bright red-on-blue edge is crisp; a blurred one is soft", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, () => {
  const d = tmp(), a = join(d, "roof.png"), b = join(d, "soft.png");
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x0080FF:s=1200x800,drawbox=y=400:w=1200:h=400:color=0xE63C1E:t=fill", "-frames:v", "1", a]);
  spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=0x0080FF:s=1200x800,drawbox=y=400:w=1200:h=400:color=0xE63C1E:t=fill,gblur=sigma=14", "-frames:v", "1", b]);
  const pts = [[0.1, 0.5], [0.5, 0.5], [0.9, 0.5]];
  assert.ok(edgeCrispness(a, pts) > 0.8, "crisp"); assert.ok(edgeCrispness(b, pts) < 0.4, "soft");
  rmSync(d, { recursive: true, force: true });
});

test("check props: an effect cut off by the frame's edge fails", () => {
  const ok = checkProps([{ scene: 1, worst: 0.02, share: 0.01, at: 3, clipped: 0, clippedAt: 0 }]); assert.equal(ok.ok, true);
  const cut = checkProps([{ scene: 1, worst: 0.02, share: 0.01, at: 3, clipped: 0.3, clippedAt: 19.4 }]); assert.equal(cut.ok, false); assert.ok(cut.detail.includes("cut off"), cut.detail);
});
