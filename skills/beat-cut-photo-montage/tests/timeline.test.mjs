import test from "node:test";
import assert from "node:assert/strict";
import { planCuts } from "../scripts/rhythm.mjs";
import { bedBeats } from "../scripts/sound.mjs";
import { buildTimeline } from "../scripts/timeline.mjs";

const FPS = 30;

// A planned film on the "pulse" bed (120 BPM: a bar is 2 s, 60 frames).
function film(length = 20, rhythm = "build") {
  const { beats, downbeats, beatsPerBar } = bedBeats("pulse", length);
  const plan = planCuts({ beats, downbeats, beatsPerBar, length, rhythm, fps: FPS });
  assert.deepEqual(plan.errors, []);
  return { ...plan, beats, downbeats, beatsPerBar };
}

function timeline(f, extra = {}) {
  return buildTimeline({ shots: f.shots, downbeats: f.downbeats, beats: f.beats, fps: FPS, ...extra });
}

const section = (t, name) => t.sections.find((s) => s.name === name);
const role = (t, r) => t.texts.filter((x) => x.role === r);
const downbeatFrames = (f) => new Set(f.downbeats.map((d) => Math.round(d * FPS)));

test("sections cover the film in order: title, body, flash, end", () => {
  const f = film();
  const t = timeline(f, { words: ["a", "b", "c"] });
  assert.deepEqual(t.errors, []);
  assert.deepEqual(t.sections.map((s) => s.name), ["title", "body", "flash", "end"]);
  assert.equal(t.sections[0].startFrame, 0);
  assert.equal(t.sections.at(-1).endFrame, f.totalFrames);
  t.sections.slice(1).forEach((s, k) => assert.equal(s.startFrame, t.sections[k].endFrame));
  assert.deepEqual(t.sections.flatMap((s) => s.shotIdx), f.shots.map((s) => s.i));
  assert.deepEqual(section(t, "title").shotIdx, [0]);
  assert.ok(section(t, "body").shotIdx.every((i) => ["slow", "fast"].includes(f.shots[i].kind)));
  assert.ok(section(t, "flash").shotIdx.every((i) => f.shots[i].kind === "flash"));
  assert.deepEqual(section(t, "end").shotIdx, [f.shots.length - 1]);
});

test("title only on the hold", () => {
  const f = film();
  const t = timeline(f, { title: "Lisbon in May", words: ["one", "two", "three"], captions: f.shots.map(() => "Tram 28") });
  assert.deepEqual(t.errors, []);
  const titles = role(t, "title");
  assert.equal(titles.length, 1);
  const hold = f.shots[0];
  assert.deepEqual(
    { text: titles[0].text, startFrame: titles[0].startFrame, endFrame: titles[0].endFrame, shotIdx: titles[0].shotIdx, section: titles[0].section },
    { text: "Lisbon in May", startFrame: hold.startFrame, endFrame: hold.endFrame, shotIdx: [0], section: "title" },
  );
  // Nothing else shows during the title hold.
  const others = t.texts.filter((x) => x.role !== "title");
  assert.ok(others.every((x) => x.startFrame >= hold.endFrame && !x.shotIdx.includes(0)));
  // No title given: no title text.
  assert.equal(role(timeline(f, { words: ["a", "b"] }), "title").length, 0);
});

test("anchor changes only on downbeats and each phrase holds ≥ 1 bar", () => {
  const f = film();
  const body = section(timeline(f), "body");
  const bar = 4 * (f.beats[1] - f.beats[0]) * FPS;
  const downs = downbeatFrames(f);
  for (const n of [2, 3, 4, 5, 7]) {
    const words = Array.from({ length: n }, (_, k) => `phrase ${k + 1}`);
    const t = timeline(f, { words });
    assert.deepEqual(t.errors, [], `n=${n}`);
    const bodyPhrases = role(t, "anchor").filter((x) => x.section !== "end");
    assert.equal(bodyPhrases.length, n - 1, `n=${n}`);
    assert.deepEqual(bodyPhrases.map((x) => x.text), words.slice(0, -1));
    assert.equal(bodyPhrases[0].startFrame, body.startFrame, "phrase 1 starts the body");
    bodyPhrases.forEach((x, k) => {
      assert.ok(downs.has(x.startFrame), `phrase ${k + 1} of ${n} starts off a downbeat (${x.startFrame})`);
      assert.ok(x.endFrame - x.startFrame >= bar, `phrase ${k + 1} of ${n} is shorter than a bar`);
      if (k) assert.equal(x.startFrame, bodyPhrases[k - 1].endFrame, "phrases follow one another");
      // Every shot under the phrase lies inside its span.
      assert.ok(x.shotIdx.length > 0);
      for (const i of x.shotIdx) assert.ok(f.shots[i].startFrame >= x.startFrame && f.shots[i].endFrame <= x.endFrame);
    });
  }
  // Evenly spread over the body and flash bars together (6 + 2): 3 phrases aim at bars 0, 2.67 and 5.33,
  // so they start on bars 0, 3 and 5.
  const t = timeline(f, { words: ["a", "b", "c", "d"] });
  const starts = role(t, "anchor").filter((x) => x.section !== "end").map((x) => x.startFrame);
  assert.deepEqual(starts, [body.startFrame, body.startFrame + 3 * bar, body.startFrame + 5 * bar]);
});

test("phrases spread over the body and the flash run: the last body phrase no longer holds the whole flash run", () => {
  const f = film();
  const bar = 4 * (f.beats[1] - f.beats[0]) * FPS;
  // 4 phrases over 6 body bars + 2 flash bars: one every 2 bars, the fourth starting on the flash run.
  const t = timeline(f, { words: ["first", "second", "third", "fourth", "topic"] });
  assert.deepEqual(t.errors, []);
  const body = section(t, "body"), flash = section(t, "flash");
  const phrases = role(t, "anchor").filter((x) => x.section !== "end");
  assert.deepEqual(phrases.map((x) => x.startFrame), [0, 2, 4, 6].map((k) => body.startFrame + k * bar));
  assert.equal(phrases.at(-1).startFrame, flash.startFrame, "the fourth phrase changes on the flash run's first downbeat");
  assert.equal(phrases.at(-1).endFrame, flash.endFrame, "and runs to the end hold");
  const covering = phrases.filter((x) => x.startFrame < flash.endFrame && x.endFrame > flash.startFrame);
  assert.deepEqual(covering.map((x) => x.text), ["fourth"]);
  for (const i of flash.shotIdx) assert.ok(covering[0].shotIdx.includes(i));
  // The third phrase ends where the body ends: it does not hold through the flash run.
  assert.equal(phrases[2].endFrame, body.endFrame);
  // Three phrases: the last one starts in the body (bar 5 of 8) and runs on into the flash run.
  const three = role(timeline(f, { words: ["a", "b", "c", "d"] }), "anchor").filter((x) => x.section !== "end");
  assert.ok(three.at(-1).startFrame < flash.startFrame && three.at(-1).endFrame === flash.endFrame);
});

test("end carries the last phrase, endLine, cta", () => {
  const f = film();
  const t = timeline(f, { words: ["first", "second", "Lisbon"], endLine: "Five days in May", cta: "More on the blog" });
  assert.deepEqual(t.errors, []);
  const end = section(t, "end");
  const last = f.shots.at(-1);
  const onEnd = t.texts.filter((x) => x.section === "end");
  assert.deepEqual(
    onEnd.map((x) => [x.role, x.text]).sort(),
    [["anchor", "Lisbon"], ["cta", "More on the blog"], ["endLine", "Five days in May"]],
  );
  for (const x of onEnd) {
    assert.equal(x.startFrame, last.startFrame);
    assert.equal(x.endFrame, last.endFrame);
    assert.equal(x.endFrame, end.endFrame);
    assert.deepEqual(x.shotIdx, [last.i]);
  }
  // Absent endLine and cta are simply absent.
  const bare = timeline(f, { words: ["a", "b"] });
  assert.equal(role(bare, "endLine").length + role(bare, "cta").length, 0);
});

test("captions only on shots ≥ 2 beats", () => {
  const f = film();
  const captions = f.shots.map((s) => `Shot ${s.i}`);
  const t = timeline(f, { words: ["a", "b"], captions });
  assert.deepEqual(t.errors, []);
  const caps = role(t, "caption");
  const period = f.beats[1] - f.beats[0];
  const beatsLong = (s) => Math.round((s.end - s.start) / period);
  const body = section(t, "body");
  const expected = f.shots.filter((s) => body.shotIdx.includes(s.i) && beatsLong(s) >= 2).map((s) => s.i);
  assert.ok(expected.length > 0);
  assert.deepEqual(caps.map((x) => x.shotIdx[0]), expected);
  for (const x of caps) {
    const s = f.shots[x.shotIdx[0]];
    assert.equal(x.text, `Shot ${s.i}`);
    assert.equal(x.startFrame, s.startFrame);
    assert.equal(x.endFrame, s.endFrame);
    assert.equal(x.section, "body");
  }
  // Fast (1-beat) and flash shots never carry one.
  assert.ok(caps.every((x) => !["fast", "flash"].includes(f.shots[x.shotIdx[0]].kind)));
  // Missing captions are skipped.
  const sparse = f.shots.map((s, k) => (k === 1 ? "Only this" : undefined));
  assert.deepEqual(role(timeline(f, { captions: sparse }), "caption").map((x) => x.text), ["Only this"]);
});

test("6 phrases in a 10 s steady film → error naming 6 and the bar count (body and flash bars)", () => {
  const f = film(10, "steady");
  const tl = timeline(f);
  const body = section(tl, "body"), flash = section(tl, "flash");
  const bars = f.downbeats.filter((d) => {
    const fr = Math.round(d * FPS);
    return fr >= body.startFrame && fr < flash.endFrame;
  }).length;
  assert.ok(bars + 1 < 6);
  const t = timeline(f, { words: ["a", "b", "c", "d", "e", "f"] });
  assert.equal(t.errors.length, 1);
  assert.match(t.errors[0], /\b6 phrases\b/);
  assert.match(t.errors[0], new RegExp(`\\b${bars} body and flash bars\\b`));
  // At the limit (body and flash bars + 1) it fits.
  const fits = timeline(f, { words: Array.from({ length: bars + 1 }, (_, k) => `p${k}`) });
  assert.deepEqual(fits.errors, []);
});

test("1 phrase → anchor only on end", () => {
  const f = film();
  const t = timeline(f, { title: "Spring", words: ["Lisbon"] });
  assert.deepEqual(t.errors, []);
  const anchors = role(t, "anchor");
  assert.equal(anchors.length, 1);
  assert.equal(anchors[0].text, "Lisbon");
  assert.equal(anchors[0].section, "end");
  // No phrases at all: no anchor.
  assert.equal(role(timeline(f, {}), "anchor").length, 0);
});

// A drifting song: beats speed up across the film, and the downbeats stop short at 8 s, so the bars
// after it are continued along the beat grid (as planCuts does), not at a fixed period. In 3/4 the
// bar is 3 beats, which a single given downbeat cannot measure: beatsPerBar carries it.
test("drifting beats and an odd bar: phrases change on the planner's bars (barIndices), in frames", async () => {
  const { barIndices } = await import("../scripts/rhythm.mjs");
  const beats = [];
  for (let t = 0, p = 0.55; t < 24; t += p, p *= 0.993) beats.push(Math.round(t * 1000) / 1000);
  const downbeats = [0];
  const beatsPerBar = 3;
  const plan = planCuts({ beats, downbeats, beatsPerBar, length: 20, rhythm: "build", fps: FPS });
  assert.deepEqual(plan.errors, []);
  const t = buildTimeline({ shots: plan.shots, downbeats, beats, beatsPerBar, fps: FPS, words: ["one", "two", "three", "four"] });
  assert.deepEqual(t.errors, []);
  const bars = new Set(barIndices(beats, downbeats, beatsPerBar).bars.map((k) => Math.round(beats[k] * FPS)));
  const anchors = t.texts.filter((x) => x.role === "anchor" && x.section === "body");
  assert.equal(anchors.length, 3);
  for (const a of anchors) assert.ok(bars.has(a.startFrame), `${a.text} starts on frame ${a.startFrame}, not a bar`);
  // In 3/4 at least one phrase starts on a bar that a 4-beat grid would miss.
  const four = new Set(barIndices(beats, downbeats, 4).bars.map((k) => Math.round(beats[k] * FPS)));
  assert.ok(anchors.some((a) => !four.has(a.startFrame)), "beatsPerBar is used");
});
