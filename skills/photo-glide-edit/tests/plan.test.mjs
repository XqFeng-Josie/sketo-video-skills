// node --test tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { peakTimes, opacity, frame, frameEnd, transformAt, copiesAt, ECHO, glideDir, echoCapacity, spread, overlapScore, gradeOverlap, orderPhotos, brightPair, setKind, FORMATS, REF, LEAD, ECHO_MAX } from "../scripts/plan.mjs";

test("the film opens on a whole photo at frame 0", () => {
  const { peaks } = peakTimes(12);
  assert.equal(opacity(0, 0, peaks), 1);
});

test("neighbouring photos' opacities are complementary between the first and last peak", () => {
  const { peaks } = peakTimes(20);
  for (let t = peaks[0]; t <= peaks.at(-1); t += 0.0137) {
    let s = 0;
    for (let i = 0; i < peaks.length; i++) s += opacity(i, t, peaks);
    assert.ok(Math.abs(s - 1) < 1e-9, `sum ${s} at ${t}`);
  }
});

test("a photo is clean (alone at full opacity) exactly at its peak", () => {
  const { peaks } = peakTimes(10);
  for (let i = 1; i < 9; i++) {
    assert.equal(opacity(i, peaks[i], peaks), 1);
    assert.equal(opacity(i - 1, peaks[i], peaks), 0);
    assert.equal(opacity(i + 1, peaks[i], peaks), 0);
  }
});

test("each photo is on screen for two steps (0.5 s at the reference's 0.25 s step)", () => {
  const beats = Array.from({ length: 60 }, (_, k) => LEAD + k * 0.5); // 120 BPM: half-beat = 0.25 s
  const { peaks, step } = peakTimes(24, { beats });
  assert.ok(Math.abs(step - REF.step) < 1e-9);
  const i = 10, on = [];
  for (let t = 0; t < 12; t += 0.001) if (opacity(i, t, peaks) > 0) on.push(t);
  assert.ok(Math.abs(on.at(-1) - on[0] - 0.5) < 0.004, `visible for ${on.at(-1) - on[0]}`);
});

test("the step is the half-beat at 90-160 BPM and follows a drifting beat grid", () => {
  const beats = Array.from({ length: 40 }, (_, k) => 0.8 + k * 0.52 + (k % 3) * 0.01);
  const { peaks, div } = peakTimes(30, { beats });
  assert.equal(div, 2);
  for (let k = 0; k < 28; k += 2) assert.ok(Math.abs(peaks[k] - beats[k / 2]) < 1e-9);
});

test("few photos slow to one photo per beat, never faster than the beat, and are never repeated", () => {
  for (const n of [8, 10, 12]) {
    const p = peakTimes(n);
    assert.ok(p.length >= 7, `${n} photos: ${p.length} s`);
    assert.equal(p.div, 1);
    assert.equal(p.peaks.length, n);
  }
  assert.equal(peakTimes(30).div, 2); // enough photos: the reference's half-beat
});

test("the echo variant stays within about 10 s", () => {
  for (const bpm of [80, 105, 120, 140]) {
    const step = peakTimes(40, { bpm, minLength: 0, maxLength: 10.5 }).step;
    const k = echoCapacity(step);
    const p = peakTimes(k, { bpm, minLength: 7, maxLength: 10.5 });
    assert.ok(p.length <= ECHO_MAX + 1e-9, `${bpm} BPM: ${p.length} s`);
  }
});

test("spread keeps the first and the last and never repeats", () => {
  const s = spread(24, 9);
  assert.equal(s[0], 0); assert.equal(s.at(-1), 23); assert.equal(new Set(s).size, 9);
  assert.deepEqual(spread(5, 9), [0, 1, 2, 3, 4]);
});

test("the photo covers the frame for its whole life, in every format and orientation", () => {
  const photos = [[6000, 4000], [4000, 6000], [3000, 3000], [5000, 2000], [1200, 1800]];
  const foci = [[0.5, 0.5], [0.05, 0.1], [0.95, 0.9], [0.2, 0.7]];
  for (const [W, H] of Object.values(FORMATS)) for (const [w, h] of photos) for (const focus of foci) for (const d0 of [[1, 0], [-1, 0], [0, -1]]) {
    const dir = glideDir(d0, { w, h }, W, H);
    const travel = dir[0] ? 0.363 : 0.22;
    const { peaks } = peakTimes(5);
    for (const i of [0, 2, 4]) for (let t = 0; t <= peaks[i] + 3; t += 0.01) {
      const range = i === 0 ? [-0.25, 0.5] : i === 4 ? [-0.5, 0.25] : [-0.5, 0.5];
      const fr = { ...frame({ w, h, focus, faces: false }, W, H, { dir, travel, range, centerAt: i === 0 ? -0.15 : i === 4 ? 0.2 : 0 }), dir };
      if (opacity(i, t, peaks) <= 0) continue;
      const { o, z } = transformAt(i, t, peaks, fr);
      const slackX = (w * z - W) / 2 + 1e-6, slackY = (h * z - H) / 2 + 1e-6;
      assert.ok(Math.abs(o[0]) <= slackX && Math.abs(o[1]) <= slackY, `edge shows: ${w}x${h} in ${W}x${H}, dir ${dir}, focus ${focus}, t ${t.toFixed(2)}`);
    }
  }
});

test("the glide is linear: the same screen speed through the whole life of a middle photo", () => {
  const [W, H] = FORMATS["9:16"];
  const fr = { ...frame({ w: 6000, h: 4000, focus: [0.5, 0.5] }, W, H, { dir: [1, 0] }), dir: [1, 0] };
  const { peaks } = peakTimes(12, { bpm: 120, minLength: 0 });
  const speeds = [];
  for (let t = peaks[4] + 0.01; t < peaks[6] - 0.04; t += 1 / 30) speeds.push(transformAt(5, t + 1 / 30, peaks, fr).o[0] - transformAt(5, t, peaks, fr).o[0]);
  assert.ok(Math.max(...speeds) - Math.min(...speeds) < 1e-6);
  // 0.363 W over a 0.5 s life at 30 fps is the reference's 0.0243 W a frame
  assert.ok(Math.abs(speeds[0] / W - REF.wPerFrame) < 0.0005, `${speeds[0] / W}`);
});

test("portrait photos glide vertically in a landscape frame, and keep the whole width (no face crop)", () => {
  const [W, H] = FORMATS["16:9"];
  assert.deepEqual(glideDir([1, 0], { w: 4000, h: 6000 }, W, H), [0, -1]);
  assert.deepEqual(glideDir([1, 0], { w: 6000, h: 4000 }, W, H), [1, 0]);
  assert.deepEqual(glideDir([1, 0], { w: 4000, h: 6000 }, 1080, 1920), [1, 0]);
  const fr = frame({ w: 4000, h: 6000, focus: [0.5, 0.3], faces: true, box: [0.4, 0.2, 0.6, 0.4] }, W, H, { dir: [0, -1] });
  assert.ok(fr.cover < 1.05, `zoom over cover ${fr.cover}`);
  const side = frame({ w: 4000, h: 6000, focus: [0.5, 0.3], faces: true, box: [0.4, 0.2, 0.6, 0.4] }, W, H, { dir: [1, 0] });
  assert.ok(side.z > fr.z * 1.3, "a sideways glide would have to zoom far in");
});

test("the subject is centred at its peak when the photo has room", () => {
  const fr = frame({ w: 6000, h: 4000, focus: [0.3, 0.5], faces: false }, 1080, 1920, { dir: [1, 0] });
  const sx = 1080 / 2 + fr.o0[0] + (0.3 - 0.5) * 6000 * fr.z;
  assert.ok(Math.abs(sx - 540) < 1, `subject at ${sx}`);
});

// ---- ordering and the overlap score ----
const W0 = 1080, H0 = 1920;
const flat = (v) => Array(144).fill(v);
const photo = (o) => ({ w: 6000, h: 4000, faces: false, faceList: [], focus: [0.5, 0.5], box: [0.4, 0.4, 0.6, 0.6], salient: 0.2, busy: flat(0.2), lab: [50, 0, 0], ...o });
const fr = (p) => ({ ...frame(p, W0, H0, { dir: [1, 0] }), dir: [1, 0], push: 0 });

test("a big face over clutter fails; the same face over a calm sky passes", () => {
  const face = photo({ faces: true, faceList: [{ x: 0.5, y: 0.45, s: 0.12, sy: 0.18, q: 40 }], box: [0.4, 0.3, 0.6, 0.6] });
  const clutter = photo({ busy: flat(0.95) }), sky = photo({ busy: flat(0.03) });
  const bad = overlapScore(face, fr(face), clutter, fr(clutter), W0, H0);
  const good = overlapScore(face, fr(face), sky, fr(sky), W0, H0);
  assert.equal(gradeOverlap(bad).level, "fail");
  assert.equal(gradeOverlap(good).level, "ok");
});

test("a small face in a crowd over clutter only warns", () => {
  const crowd = photo({ faces: true, faceList: [{ x: 0.5, y: 0.5, s: 0.02, sy: 0.03, q: 20 }] });
  const clutter = photo({ busy: flat(1) });
  const s = overlapScore(crowd, fr(crowd), clutter, fr(clutter), W0, H0);
  assert.notEqual(gradeOverlap(s).level, "fail");
});

test("a clear subject over another photo's subject is caught (a lantern over a bowl of ramen)", () => {
  const lantern = photo({ salient: 0.9, box: [0.3, 0.25, 0.62, 0.75], busy: flat(0.1) });
  const ramen = photo({ salient: 0.9, box: [0.38, 0.3, 0.7, 0.7], busy: flat(0.3) });
  const s = overlapScore(lantern, fr(lantern), ramen, fr(ramen), W0, H0);
  assert.equal(gradeOverlap(s).level, "warn");
  assert.ok(s.subject > 0.8);
});

test("two bright, pale photos in a row score as bright; a pale and a rich one don't", () => {
  const pale = photo({ lab: [84, 1, 3] }), rich = photo({ lab: [45, 20, 30] });
  assert.ok(brightPair(pale, pale) > 0.6);
  assert.ok(brightPair(pale, rich) < 0.1);
});

test("ordering keeps the first and last, and splits up a run of white-on-white photos", () => {
  const ps = [photo({ lab: [55, 10, 20] }), photo({ lab: [85, 0, 2] }), photo({ lab: [86, 0, 1] }), photo({ lab: [84, 1, 2] }), photo({ lab: [48, 15, 25] }), photo({ lab: [50, 12, 30] }), photo({ lab: [45, 18, 20] }), photo({ lab: [40, 10, 10] })];
  const frames = ps.map(fr);
  const o = orderPhotos(ps, frames, W0, H0);
  assert.equal(o[0], 0); assert.equal(o.at(-1), 7); assert.equal(new Set(o).size, 8);
  for (let i = 0; i + 1 < o.length; i++) assert.ok(!(brightPair(ps[o[i]], ps[o[i + 1]]) > 0.6), `bright pair at ${i}: ${o}`);
});

test("ordering avoids a failing pair when the set allows it", () => {
  const face = photo({ faces: true, faceList: [{ x: 0.5, y: 0.45, s: 0.12, sy: 0.18, q: 40 }], box: [0.4, 0.3, 0.6, 0.6] });
  const ps = [photo({}), photo({}), face, photo({ busy: flat(0.95) }), photo({}), photo({})];
  const o = orderPhotos(ps, ps.map(fr), W0, H0);
  for (let i = 0; i + 1 < o.length; i++) assert.notEqual(gradeOverlap(overlapScore(ps[o[i]], fr(ps[o[i]]), ps[o[i + 1]], fr(ps[o[i + 1]]), W0, H0)).level, "fail", `${o}`);
});

test("night and street sets are recognised", () => {
  assert.ok(setKind([photo({ lab: [22, 0, -5] }), photo({ lab: [30, 5, 0] })]).night);
  assert.ok(!setKind([photo({ lab: [65, 0, 0] })]).night);
});

test("the held last photo keeps its face in view through the hold, where the poster is taken", () => {
  const [W, H] = FORMATS["4:5"];
  const p = { w: 2400, h: 3600, faces: true, focus: [0.82, 0.3], faceList: [{ x: 0.82, y: 0.3, s: 0.1, sy: 0.07, q: 60 }], box: [0.74, 0.24, 0.9, 0.4] };
  const fr = frameEnd(p, W, H, { dir: [1, 0], centerAt: 0.2, range: [-0.5, 0.25] });
  assert.equal(fr.flipped, true); // gliding right would push her out: it glides left instead
  const { peaks } = peakTimes(12, { minLength: 0 });
  const i = peaks.length - 1;
  for (const t of [peaks[i], peaks[i] + 1, peaks[i] + 1.95]) {
    const { o, z } = transformAt(i, t, peaks, fr);
    const x1 = W / 2 + o[0] + (0.82 + 0.05 - 0.5) * p.w * z;
    assert.ok(x1 < W && x1 > 0, `face's right edge at ${x1.toFixed(0)} px at ${t.toFixed(2)} s`);
  }
});

test("a big but doubtful face (a pet, a profile) over clutter warns instead of failing", () => {
  const pet = photo({ faces: true, faceList: [{ x: 0.5, y: 0.45, s: 0.12, sy: 0.18, q: 22 }], box: [0.4, 0.3, 0.6, 0.6] });
  const clutter = photo({ busy: flat(0.95) });
  assert.equal(gradeOverlap(overlapScore(pet, fr(pet), clutter, fr(clutter), W0, H0)).level, "warn");
});

// every moment where a photo shows more than two copies, or a trailing copy above 35% of its weight
function echoTrouble(photoOf, n, echo) {
  const [W, H] = FORMATS["1:1"];
  const { peaks } = peakTimes(n, { minLength: 7, maxLength: 10.5 });
  const frames = Array.from({ length: n }, (_, i) => {
    const r = i === 0 ? [-0.25, 0.5] : i === n - 1 ? [-0.5, 0.25] : [-0.5, 0.5];
    return { ...frame({ w: 6000, h: 4000, focus: [0.5, 0.5] }, W, H, { dir: [1, 0], range: [r[0] - (echo ? ECHO.lag : 0), r[1]] }), dir: [1, 0] };
  });
  const bad = [];
  for (let t = 0; t < peaks[n - 1] + 2.4; t += 1 / 30) {
    const shown = new Map();
    for (let i = 0; i < n; i++) {
      const a = opacity(i, t, peaks); if (a <= 1e-4) continue;
      for (const c of copiesAt(i, t, peaks, frames[i], { echo })) if (c.w * a > 0.02) {
        const k = photoOf(i), ws = shown.get(k) ?? []; ws.push(c.w * a); shown.set(k, ws);
      }
    }
    for (const [k, ws] of shown) {
      const sum = ws.reduce((x, y) => x + y, 0);
      if (ws.length > 2 || (ws.length === 2 && Math.min(...ws) / sum > 0.35 + 1e-9)) bad.push(`photo ${k} at ${t.toFixed(2)} s: ${ws.map((w) => w.toFixed(2)).join(" + ")}`);
    }
  }
  return { bad, peaks, frames };
}

test("echo: never more than two copies of one photo on screen, the trailing one at 35% or less", () => {
  const { bad, peaks, frames } = echoTrouble((i) => i, 8, true);
  assert.deepEqual(bad, []);
  // an echo of every photo twice, as two layers, is what this guards against: it crosses at 50/50
  assert.ok(echoTrouble((i) => Math.floor(i / 2), 16, false).bad.length > 0);
  // a crossfade never stacks more than three layers (two photos, at most one ghost)
  for (let t = peaks[0]; t < peaks[7]; t += 1 / 30) {
    let layersOn = 0;
    for (let i = 0; i < 8; i++) { const a = opacity(i, t, peaks); if (a > 0.02) layersOn += copiesAt(i, t, peaks, frames[i], { echo: true }).filter((c) => c.w * a > 0.02).length; }
    assert.ok(layersOn <= 3, `${layersOn} layers at ${t.toFixed(2)} s`);
  }
  // the opener, every photo's clean peak and the held ending (the poster) have no ghost
  for (const [i, t] of [[0, 0], [3, peaks[3]], [7, peaks[7] + 2]]) assert.equal(copiesAt(i, t, peaks, frames[i], { echo: true }).length, 1, `photo ${i} at ${t}`);
  // the ghost stays inside the photo's cover, so no edge ever shows
  const [W] = FORMATS["1:1"];
  for (const i of [0, 3, 7]) for (let t = 0; t <= peaks[i] + 2.4; t += 0.02) {
    if (opacity(i, t, peaks) <= 0) continue;
    const tf = transformAt(i, t, peaks, frames[i]);
    for (const c of copiesAt(i, t, peaks, frames[i], { echo: true })) {
      const x = tf.o[0] + (c.u - tf.u) * frames[i].T;
      assert.ok(Math.abs(x) <= (6000 * tf.z - W) / 2 + 1e-6, `photo ${i}'s ghost shows an edge at ${t.toFixed(2)} s`);
    }
  }
});

test("echo with few photos slows to one per beat and never repeats a photo", () => {
  const p = peakTimes(8, { minLength: 7, maxLength: 10.5 });
  assert.equal(p.div, 1); assert.equal(p.peaks.length, 8); assert.ok(p.length >= 7 && p.length <= 10.5);
});
