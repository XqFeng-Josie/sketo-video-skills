import test from "node:test";
import assert from "node:assert/strict";
import { planCuts, assignPictures, keyOf, FALLBACK_MOTIFS } from "../scripts/rhythm.mjs";

// A perfect grid: beats every 60/bpm s from 0, a downbeat every 4 beats.
function grid(bpm, seconds) {
  const p = 60 / bpm;
  const beats = [];
  for (let k = 0; k * p <= seconds + 1e-9; k++) beats.push(k * p);
  return { beats, downbeats: beats.filter((_, k) => k % 4 === 0) };
}

const flashFrames = (plan) => plan.shots.filter((s) => s.kind === "flash").map((s) => s.endFrame - s.startFrame);

test("build at 120 BPM, 20 s", () => {
  const { beats, downbeats } = grid(120, 24);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.deepEqual(plan.errors, []);
  const first = plan.shots[0];
  const last = plan.shots.at(-1);
  assert.equal(first.kind, "hold");
  assert.equal(first.end - first.start, 2.0);
  assert.equal(last.kind, "end");
  assert.equal(last.end - last.start, 2.0);
  assert.equal(plan.totalFrames, 600);
  assert.ok(plan.shots.some((s) => s.kind === "flash"));
  // Kinds run in order: hold, slow…, fast…, flash…, end.
  const order = ["hold", "slow", "fast", "flash", "end"];
  const ranks = plan.shots.map((s) => order.indexOf(s.kind));
  assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b));
  // Every cut sits on a beat; the only off-beat cuts are inside the flash run, on its ½-beat grid.
  const beatFrames = new Set(beats.map((b) => Math.round(b * 30)));
  const halfFrames = new Set(beats.slice(1).map((b, k) => Math.round(((beats[k] + b) / 2) * 30)));
  assert.equal(plan.cutFrames.length, plan.shots.length - 1);
  plan.shots.slice(1).forEach((s, k) => {
    const f = plan.cutFrames[k];
    assert.equal(f, s.startFrame);
    const inFlash = s.kind === "flash" && plan.shots[k].kind === "flash";
    assert.ok(beatFrames.has(f) || (inFlash && halfFrames.has(f)), `cut ${f} (${s.kind}) is off the beat`);
  });
  // Section boundaries are downbeats.
  const downFrames = new Set(downbeats.map((b) => Math.round(b * 30)));
  plan.shots.slice(1).forEach((s, k) => {
    if (s.kind !== plan.shots[k].kind) assert.ok(downFrames.has(s.startFrame), `${s.kind} starts off a downbeat`);
  });
  // 20 s → a 2-bar flash run of ½-beat flashes (16 shots).
  assert.equal(plan.shots.filter((s) => s.kind === "flash").length, 16);
});

test("cuts follow a drifting song's beats, not a fixed period", () => {
  const beats = [];
  let t = 0;
  for (let k = 0; k < 60; k++) { beats.push(+t.toFixed(4)); t += 0.5 + (k % 3) * 0.013; }
  const downbeats = beats.filter((_, k) => k % 4 === 0);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.deepEqual(plan.errors, []);
  const beatFrames = new Set(beats.map((b) => Math.round(b * 30)));
  for (const s of plan.shots) if (s.kind !== "flash") assert.ok(beatFrames.has(s.startFrame));
  assert.ok(downbeats.includes(plan.shots.at(-1).end), "the film ends on a downbeat");
});

test("flashes are never under 3 frames at 170 BPM", () => {
  const { beats, downbeats } = grid(170, 30);
  for (const rhythm of ["build", "steady", "two-part"]) {
    const plan = planCuts({ beats, downbeats, length: rhythm === "two-part" ? 28 : 20, rhythm });
    assert.deepEqual(plan.errors, []);
    const f = flashFrames(plan);
    assert.ok(f.length > 0);
    assert.ok(f.every((n) => n >= 3), `${rhythm}: ${f}`);
  }
});

test("flashes fall back to a longer subdivision when they would be under 3 frames", () => {
  // ½ beat at 400 BPM is 2.25 frames, so flashes go to 1 beat.
  const { beats, downbeats } = grid(400, 30);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.deepEqual(plan.errors, []);
  const f = flashFrames(plan);
  assert.ok(f.every((n) => n >= 3), String(f));
  assert.equal(f.length, 8); // 2 bars of 1-beat flashes
});

test("¼-beat flashes under 100 BPM", () => {
  const { beats, downbeats } = grid(90, 30);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.deepEqual(plan.errors, []);
  assert.equal(plan.shots.filter((s) => s.kind === "flash").length, 32); // 2 bars × 4 beats × 4
  assert.ok(flashFrames(plan).every((n) => n >= 3));
});

test("planCuts places no text: shots carry no word", () => {
  const { beats, downbeats } = grid(120, 24);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.deepEqual(plan.errors, []);
  for (const s of plan.shots) assert.equal("word" in s, false);
});

test("rhythm auto picks by length", () => {
  const { beats, downbeats } = grid(120, 45);
  const kinds = (length) => new Set(planCuts({ beats, downbeats, length, rhythm: "auto" }).shots.map((s) => s.kind));
  assert.ok(!kinds(12).has("fast")); // steady
  const twoPart = planCuts({ beats, downbeats, length: 40, rhythm: "auto" });
  const slow = twoPart.shots.filter((s) => s.kind === "slow");
  assert.ok(slow.every((s) => s.end - s.start === 2.0)); // 4-beat cuts
  assert.ok(kinds(20).has("fast") && kinds(20).has("slow")); // build
});

test("a song too short for the film is an error, not a throw", () => {
  const { beats, downbeats } = grid(120, 3);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.equal(plan.errors.length, 1);
  assert.deepEqual(plan.shots, []);
});

function build30() {
  const { beats, downbeats } = grid(120, 34);
  return planCuts({ beats, downbeats, length: 30, rhythm: "build" }).shots;
}

test("fewer pictures than shots repeat only in flashes", () => {
  const shots = build30();
  const pics = [{ photo: "a.jpg" }, { photo: "b.jpg" }, { photo: "c.jpg" }];
  const r = assignPictures(shots, pics, { fill: "library" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.sources.length, shots.length);
  r.sources.forEach((s, k) => { if (s.repeat) assert.equal(shots[k].kind, "flash"); });
  assert.ok(r.sources.some((s) => s.repeat));
  assert.ok(r.warnings.some((w) => /repeat/.test(w)));
  assert.deepEqual(r.sources.slice(0, 3).map((s) => s.ref), pics);
});

test("pictures enough for every non-flash shot: in order, flashes use the rest first", () => {
  const shots = build30();
  const nonFlash = shots.filter((s) => s.kind !== "flash").length;
  const pics = Array.from({ length: nonFlash + 2 }, (_, k) => ({ photo: `${k}.jpg` }));
  const r = assignPictures(shots, pics, { fill: "none" });
  assert.deepEqual(r.errors, []);
  const nf = r.sources.filter((_, k) => shots[k].kind !== "flash");
  assert.deepEqual(nf.map((s) => s.ref), pics.slice(0, nonFlash));
  const fl = r.sources.filter((_, k) => shots[k].kind === "flash");
  assert.deepEqual(fl.slice(0, 2).map((s) => [s.ref, s.repeat]), [[pics[nonFlash], false], [pics[nonFlash + 1], false]]);
  assert.ok(fl.slice(2).every((s) => s.repeat));
});

test("over 2× short", () => {
  const shots = build30();
  const nonFlash = shots.filter((s) => s.kind !== "flash").length;
  const pics = [{ photo: "a.jpg" }, { photo: "b.jpg" }];
  const none = assignPictures(shots, pics, { fill: "none" });
  assert.equal(none.errors.length, 1);
  assert.match(none.errors[0], new RegExp(`needs ${nonFlash} pictures`));
  const lib = assignPictures(shots, pics, { fill: "library" });
  assert.deepEqual(lib.errors, []);
  const motifs = lib.sources.filter((s) => s.ref.motif).map((s) => s.ref.motif);
  assert.equal(motifs.length, nonFlash - 2);
  assert.deepEqual(motifs.slice(0, 6), [...FALLBACK_MOTIFS, "moon"]);
  assert.deepEqual(FALLBACK_MOTIFS, ["moon", "hill", "sea", "sun", "globe"]);
  assert.ok(lib.warnings.some((w) => /library/.test(w)));
});

// By file or motif, not by object: a photo listed twice is still the same photo.
const noAdjacent = (sources) =>
  sources.slice(1).forEach((s, k) => assert.notEqual(keyOf(s.ref), keyOf(sources[k].ref), `shots ${k} and ${k + 1} share a picture`));

test("within 2× short: pictures cycle across non-flash shots, never adjacent, with one warning", () => {
  const shots = build30();
  const nonFlash = shots.filter((s) => s.kind !== "flash").length;
  for (const fill of ["none", "library"]) {
    for (const count of [Math.ceil(nonFlash / 2), nonFlash - 1, nonFlash]) {
      const pics = Array.from({ length: count }, (_, k) => ({ photo: `${k}.jpg` }));
      const r = assignPictures(shots, pics, { fill });
      assert.deepEqual(r.errors, []);
      assert.ok(r.sources.every((s) => !s.ref.motif), "no fill motifs within 2×");
      noAdjacent(r.sources);
      const nf = r.sources.filter((_, k) => shots[k].kind !== "flash");
      assert.deepEqual(nf.map((s) => s.ref), nf.map((_, k) => pics[k % count]), "cycled in order");
      assert.deepEqual(nf.map((s) => s.repeat), nf.map((_, k) => k >= count));
      assert.ok(r.sources.every((s) => s.repeat === false || pics.includes(s.ref)));
      if (count < nonFlash) {
        assert.equal(r.warnings.length, 1);
        assert.match(r.warnings[0], new RegExp(`${nonFlash} pictures would avoid repeats`));
      }
    }
  }
});

test("the same picture is never on two adjacent shots when flashes cycle", () => {
  const shots = build30();
  const nonFlash = shots.filter((s) => s.kind !== "flash").length;
  for (const count of [3, nonFlash, nonFlash + 1]) {
    const pics = Array.from({ length: count }, (_, k) => ({ photo: `${k}.jpg` }));
    noAdjacent(assignPictures(shots, pics, { fill: "library" }).sources);
  }
});

test("the same photo or motif listed twice (separate entries) is never on adjacent shots", () => {
  const shots = build30();
  const nonFlash = shots.filter((s) => s.kind !== "flash").length;
  const cases = [
    [{ photo: "a.jpg" }, { photo: "a.jpg" }, { photo: "b.jpg" }, { photo: "c.jpg" }],
    [{ motif: "moon" }, { motif: "sun" }, { motif: "moon", seed: 3 }, { motif: "sea" }],
    [{ photo: "a.jpg", hold: true }, { photo: "b.jpg" }, { photo: "c.jpg" }, { photo: "a.jpg" }],
    Array.from({ length: nonFlash }, (_, k) => ({ photo: `${k % 5}.jpg` })),
  ];
  for (const pics of cases) {
    const r = assignPictures(shots, pics, { fill: "library" });
    assert.deepEqual(r.errors, []);
    noAdjacent(r.sources);
    // repeat marks a file or motif of the user's already shown (library fill motifs never)
    const seen = new Set();
    for (const s of r.sources) {
      if (!pics.includes(s.ref)) { assert.equal(s.repeat, false); continue; }
      assert.equal(s.repeat, seen.has(keyOf(s.ref)));
      seen.add(keyOf(s.ref));
    }
  }
});

test("more than two held pictures: a warning that only the first two are held", () => {
  const shots = build30();
  const pics = [{ photo: "a.jpg", hold: true }, { photo: "b.jpg", hold: true }, { photo: "c.jpg", hold: true }, { photo: "d.jpg" }];
  const r = assignPictures(shots, pics, { fill: "library" });
  assert.equal(r.sources[0].ref, pics[0]);
  assert.equal(r.sources.at(-1).ref, pics[1]);
  assert.ok(r.warnings.some((w) => /3 pictures have "hold": true, but only the first two/.test(w)), r.warnings.join("; "));
  assert.ok(!assignPictures(shots, pics.slice(1), { fill: "library" }).warnings.some((w) => /hold/.test(w)));
});

test("no pictures at all with library fill", () => {
  const shots = build30();
  const r = assignPictures(shots, [], { fill: "library" });
  assert.deepEqual(r.errors, []);
  assert.ok(r.sources.every((s) => s.ref.motif && !s.repeat));
});

test("hold: true puts the first held picture on the opening hold and the second on the end", () => {
  const shots = build30();
  const nonFlash = shots.filter((s) => s.kind !== "flash").length;
  const pics = Array.from({ length: nonFlash }, (_, k) => ({ photo: `${k}.jpg` }));
  pics[2].hold = true;
  pics[5].hold = true;
  const r = assignPictures(shots, pics, { fill: "none" });
  assert.deepEqual(r.errors, []);
  assert.equal(shots[0].kind, "hold");
  assert.equal(shots.at(-1).kind, "end");
  assert.equal(r.sources[0].ref, pics[2]);
  assert.equal(r.sources.at(-1).ref, pics[5]);
  const middle = r.sources.filter((_, k) => k > 0 && k < shots.length - 1 && shots[k].kind !== "flash").map((s) => s.ref);
  assert.deepEqual(middle, pics.filter((_, k) => k !== 2 && k !== 5), "the others keep their order");
  assert.equal(r.sources[0].repeat, false);
  assert.equal(r.sources.at(-1).repeat, false);
});

test("one held picture opens and ends the film", () => {
  const shots = build30();
  const pics = [{ photo: "a.jpg" }, { photo: "b.jpg" }, { photo: "c.jpg", hold: true }];
  const r = assignPictures(shots, pics, { fill: "library" });
  assert.deepEqual(r.errors, []);
  assert.equal(r.sources[0].ref, pics[2]);
  assert.equal(r.sources.at(-1).ref, pics[2]);
  assert.equal(r.sources.at(-1).repeat, true);
  assert.deepEqual(r.sources.slice(1, 3).map((s) => s.ref), [pics[0], pics[1]], "the others follow in order");
  // repeat marks exactly the pictures already shown
  const seen = new Set();
  for (const s of r.sources) { assert.equal(s.repeat, seen.has(s.ref)); seen.add(s.ref); }
});

test("no held pictures: order unchanged", () => {
  const shots = build30();
  const pics = [{ photo: "a.jpg" }, { photo: "b.jpg", hold: false }, { photo: "c.jpg" }];
  const r = assignPictures(shots, pics, { fill: "library" });
  assert.deepEqual(r.sources.slice(0, 3).map((s) => s.ref), pics);
});

test("with one downbeat to go on, the bar length is the beatsPerBar given (3 for a waltz)", () => {
  const beats = Array.from({ length: 60 }, (_, k) => k * 0.5);
  const waltz = planCuts({ beats, downbeats: [0], beatsPerBar: 3, length: 10, rhythm: "steady" });
  assert.deepEqual(waltz.errors, []);
  // every section starts on a downbeat: a multiple of 3 beats (1.5 s)
  for (const sh of waltz.shots.filter((x) => x.kind !== "slow" && x.kind !== "flash")) assert.ok(Math.abs(sh.start / 1.5 - Math.round(sh.start / 1.5)) < 1e-9, `${sh.kind} at ${sh.start}`);
  assert.ok(Math.abs(waltz.totalFrames / 30 / 1.5 - Math.round(waltz.totalFrames / 30 / 1.5)) < 1e-9, "ends on a waltz bar");
});
