// The film's sound: five composed tracks and the foley, measured, because nobody can listen in a test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { compose, listen, loudness, mix, placeSong, SR, TRACKS, writeWav } from "../scripts/sound.mjs";

const NAMES = Object.keys(TRACKS), MUSIC = NAMES.filter((n) => n !== "none");
const EDGES = [[0, 1], [5, 0], [9, 1], [13, 3], [22, 2], [28, 3], [37, 2], [43, 3], [51, 3], [57, 0], [64]];

/** A film like a real one: ten sections and something to hear on nearly every beat, stretched to `seconds`. */
function plan(track, seconds = 32, over = {}) {
  const spb = TRACKS[track].framesPerBeat / 30, beats = Math.floor(seconds / spb + 1e-6), at = (b) => Math.round((b * beats) / 64), S = EDGES.map(([b]) => at(b)), ev = [];
  const run = (n, from, step, k, more = {}) => { for (let i = 0; i < n; i++) ev.push({ b: from + i * step, k, i, ...more }); };
  run(S[1], 0, 1, "cut"); ev.push({ b: S[1], k: "open", d: 0.5 }, { b: S[1] + 1.5, k: "tick" }, { b: S[2] - 0.75, k: "fly", d: 0.6 }, { b: S[2] - 0.1, k: "land" });
  run(18, S[2] + 0.1, 0.15, "key"); ev.push({ b: S[3] - 1, k: "enter" }, { b: S[3] - 0.95, k: "blocks", d: 0.9 }, { b: S[3], k: "drop" });
  run(5, S[3] + 3, 1, "turn"); ev.push({ b: S[4], k: "close", d: 0.8 }); run(4, S[4] + 1, 1, "pop"); run(4, S[5], 2, "word"); run(8, S[5] + 2, 0.25, "throw"); run(8, S[6], 0.5, "hop");
  ev.push({ b: S[7], k: "run", d: 3.5 }, { b: S[7] + 4, k: "sweep", d: 1 }, { b: S[7] + 5.5, k: "scroll", d: 1 }); run(5, S[8], 0.5, "letter"); ev.push({ b: S[9] + 3, k: "end" });
  return { track, seconds, beats, beatTime: (b) => b * spb, sections: EDGES.slice(0, -1).map(([, energy], i) => ({ from: S[i], to: S[i + 1], energy })), events: ev, ...over };
}
const hash = ({ L, R }) => createHash("sha256").update(new Uint8Array(L.buffer, L.byteOffset, L.byteLength)).update(new Uint8Array(R.buffer, R.byteOffset, R.byteLength)).digest("hex");
const db = (v) => 20 * Math.log10(v + 1e-9);
const rms = ({ L, R }, t0, t1) => { let s = 0; const a = Math.round(t0 * SR), z = Math.min(L.length, Math.round(t1 * SR)); for (let i = a; i < z; i++) s += L[i] ** 2 + R[i] ** 2; return Math.sqrt(s / (2 * Math.max(1, z - a))); };
const peak = ({ L, R }, t0 = 0, t1 = 1e9) => { let m = 0; for (let i = Math.round(t0 * SR), z = Math.min(L.length, Math.round(t1 * SR)); i < z; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); return m; };
/** When a hit near `t` starts: the first sample that reaches a tenth of the hit's own peak. */
const onset = (x, t) => { const top = peak(x, t - 0.02, t + 0.03) * 0.1; for (let i = Math.max(0, Math.round((t - 0.02) * SR)); i < x.L.length; i++) if (Math.max(Math.abs(x.L[i]), Math.abs(x.R[i])) >= top) return i / SR; return Infinity; };
// processor time, not the clock: the machine may be busy with something else
const made = new Map(), song32 = (track) => { if (!made.has(track)) { const t0 = process.cpuUsage(), x = compose(plan(track)), t = process.cpuUsage(t0); made.set(track, { x, ms: (t.user + t.system) / 1000 }); } return made.get(track); };
const plain = new Map(), bare = (track) => { if (!plain.has(track)) { const p = plan(track, 32, { events: [] }); plain.set(track, { p, x: compose(p) }); } return plain.get(track); };
const within = (fn) => { const dir = mkdtempSync(join(tmpdir(), "showreel-sound-")); try { return fn(dir); } finally { rmSync(dir, { recursive: true, force: true }); } };

test("five tracks and none, each with a whole number of frames a beat and a plain line about it", () => {
  assert.deepEqual(NAMES, ["house", "broken", "mallets", "march", "drift", "none"]); assert.equal(TRACKS.house.framesPerBeat, 14);
  for (const n of NAMES) { assert.ok(Number.isInteger(TRACKS[n].framesPerBeat), n); assert.ok(TRACKS[n].about.length > 20 && !TRACKS[n].about.includes("\n"), n); }
  assert.throws(() => compose({ ...plan("house"), track: "polka" }), /polka.*house/s);
});

for (const n of NAMES) test(`${n}: 32 s come out whole, unclipped, centred, quick to make and silent at the end`, () => {
  const { x, ms } = song32(n); assert.ok(x.L instanceof Float32Array && x.R instanceof Float32Array); assert.equal(x.L.length, 32 * SR); assert.equal(x.R.length, 32 * SR);
  let bad = 0, sum = 0; for (const c of [x.L, x.R]) for (const v of c) { if (!(Math.abs(v) < 0.98)) bad++; sum += v; } assert.equal(bad, 0, "NaN or clipped samples"); assert.ok(Math.abs(sum / (64 * SR)) < 5e-4, "DC");
  assert.ok(peak(x) > 0.5, "too quiet to be the film's sound"); assert.ok(peak(x, 31.95) < 1e-4, "still sounding in the last 50 ms"); assert.ok(ms < 8000, `${ms.toFixed(0)} ms`);
});

test("full sections are louder than light ones, and light ones louder than the held ones", () => {
  for (const n of MUSIC) { const { p, x } = bare(n), of = (e) => db(Math.sqrt(p.sections.slice(0, -1).filter((s) => s.energy === e).map((s) => rms(x, p.beatTime(s.from), p.beatTime(s.to)) ** 2).reduce((a, b, _, l) => a + b / l.length, 0))); assert.ok(of(3) > of(1) + 1.5, `${n}: ${of(3).toFixed(1)} against ${of(1).toFixed(1)} dB`); assert.ok(of(1) > of(0) + 1.5, `${n}: ${of(1).toFixed(1)} against ${of(0).toFixed(1)} dB`); }
});

test("every hit starts within 5 ms of its beat, on an even grid and on a real song's uneven one", () => {
  const t = (j) => j * 0.47 + 0.02 * Math.sin(j * 1.7) + 0.0004 * j * j, even = (b) => b * 0.5, uneven = (b) => t(Math.floor(b)) + (t(Math.floor(b) + 1) - t(Math.floor(b))) * (b % 1), kinds = ["cut", "word", "tick", "throw", "enter", "key", "land", "drop"];
  for (const beatTime of [even, uneven]) for (const [track, song] of [["none", false], ["house", true]]) {
    const events = kinds.flatMap((k, j) => [0, 1, 2].map((i) => ({ b: 1 + (j * 3 + i) * 3 + (i % 2) * 0.5, k, i }))), x = compose({ track, song, seconds: beatTime(76), beatTime, beats: 76, sections: [{ from: 0, to: 76, energy: 2 }], events });
    for (const e of events) { const off = (onset(x, beatTime(e.b)) - beatTime(e.b)) * 1000; assert.ok(Math.abs(off) <= 5, `${k(e)} starts ${off.toFixed(1)} ms off`); }
  }
  function k(e) { return `${e.k} ${e.i}`; }
});

test("over the user's song there is only foley: nothing between the events, no tuned notes, silence without events", () => {
  const p = plan("house", 32, { song: true, events: [{ b: 4, k: "cut", i: 0 }, { b: 12, k: "drop" }, { b: 24, k: "throw", i: 1 }, { b: 40, k: "hop", i: 3 }, { b: 48, k: "letter", i: 2 }] }), x = compose(p), t = p.beatTime;
  assert.equal(peak(compose({ ...p, events: [] })), 0); for (const [a, z] of [[0, 3.9], [8, 11.9], [17, 23.9], [28, 39.9], [52, 60]]) assert.ok(db(peak(x, t(a), t(z))) < -50, `beats ${a}-${z}: ${db(peak(x, t(a), t(z))).toFixed(0)} dB`);
  assert.equal(hash(x), hash(compose({ ...p, track: "drift" })), "the foley over a song doesn't depend on the track");
});

test("the same film gives the same samples, whatever was composed before it", () => { for (const n of ["mallets", "broken"]) assert.equal(hash(compose(plan(n))), hash(song32(n).x), n); });

test("events nobody knows are ignored, and so are missing numbers and beats outside the film", () => {
  const p = plan("house", 16), h = hash(compose(p)); assert.equal(hash(compose({ ...p, events: [...p.events, { b: 3, k: "sneeze" }, { b: 7, k: "constructor" }, { b: 9 }] })), h);
  const kinds = [...new Set(plan("house").events.map((e) => e.k))]; assert.ok(kinds.length === 20); for (const n of ["house", "none"]) { const x = compose({ ...plan(n, 16), events: kinds.flatMap((k, i) => [{ b: i, k }, { b: 500, k }, { b: -3, k }]) }); assert.ok(x.L.every(Number.isFinite) && peak(x) < 0.98, n); }
});

test("every kind of event can be heard", () => {
  const kinds = ["cut", "word", "key", "enter", "pop", "throw", "turn", "fly", "land", "tick", "open", "close", "blocks", "run", "hop", "sweep", "scroll", "letter", "drop", "end"], at = (i) => (1 + i * 3) / 2;
  for (const song of [false, true]) { const x = compose({ track: "none", song, seconds: 32, beatTime: (b) => b / 2, beats: 64, sections: [{ from: 0, to: 64, energy: 2 }], events: kinds.map((k, i) => ({ b: 1 + i * 3, k, i: 1, d: 1 })) }); kinds.forEach((k, i) => { const v = peak(x, at(i) - 0.01, at(i) + 0.6); assert.ok(v > 0.05, `${k}${song ? " over a song" : ""}: ${v.toFixed(3)}`); }); }
});

test("the music doesn't loop: bars of the full sections differ from each other", () => {
  for (const n of MUSIC) { const { p, x } = bare(n), full = p.sections.filter((s) => s.energy === 3), bar = (b) => x.L.subarray(Math.round(p.beatTime(b) * SR), Math.round(p.beatTime(b) * SR) + Math.round(p.beatTime(4) * SR));
    for (let i = 1; i < full.length; i++) { const a = bar(full[i - 1].from), c = bar(full[i].from); let ac = 0, aa = 0, cc = 0; for (let j = 0; j < Math.min(a.length, c.length); j++) { ac += a[j] * c[j]; aa += a[j] ** 2; cc += c[j] ** 2; } assert.ok(ac / Math.sqrt(aa * cc) < 0.9, `${n}: sections ${i - 1} and ${i} are ${(ac / Math.sqrt(aa * cc)).toFixed(2)} alike`); } }
});

test("a song with uneven beats: the music follows them and still ends in silence", () => {
  const t = (j) => j * 0.49 + 0.03 * Math.sin(j * 0.9), beatTime = (b) => t(Math.floor(b)) + (t(Math.floor(b) + 1) - t(Math.floor(b))) * (b % 1);
  for (const n of MUSIC) { const x = compose({ ...plan(n), beats: 64, seconds: 31.4, beatTime, sections: EDGES.slice(0, -1).map(([from, energy], i) => ({ from, to: EDGES[i + 1][0], energy })) }); assert.equal(x.L.length, Math.round(31.4 * SR)); assert.ok(peak(x) > 0.5 && peak(x) < 0.98 && x.L.every(Number.isFinite)); assert.ok(peak(x, 31.35) < 1e-4, n); }
});

test("short films and films that end at full tilt still get a last chord", () => {
  for (const n of MUSIC) for (const [beats, sections] of [[8, [{ from: 0, to: 8, energy: 3 }]], ...(n === "house" ? [[22, [{ from: 0, to: 6, energy: 2 }, { from: 6, to: 22, energy: 3 }]]] : [])]) { const spb = TRACKS[n].framesPerBeat / 30, x = compose({ track: n, seconds: beats * spb, beats, beatTime: (b) => b * spb, sections, events: [] }); assert.ok(peak(x) > 0.5 && x.L.every(Number.isFinite), n); assert.ok(db(rms(x, (beats - 2) * spb, (beats - 1.5) * spb)) > -45, `${n}: nothing rings at the end`); assert.ok(peak(x, beats * spb - 0.05) < 1e-4, n); }
});

test("a song is started so its strongest bar line lands on the drop; one that is too short is refused in plain words", () => {
  const beats = Array.from({ length: 120 }, (_, i) => +(0.3 + i * 0.5).toFixed(4)), song = { beats, downbeats: beats.filter((_, i) => i % 4 === 2), strong: [beats[66]], bpm: 120, steady: true, end: 60.6 };
  assert.deepEqual(placeSong(song, 13, 50), { i: 53 }); const early = placeSong({ ...song, strong: [] }, 13, 50); assert.equal((early.i + 13) % 4, 2, "with no drop in reach it takes a bar line"); assert.ok(early.i + 50 < beats.length);
  assert.deepEqual(placeSong(song, 13, 50, 10.2), { i: 20 }, "a start the user chose is kept, on the nearest beat");
  for (const r of [placeSong(song, 13, 130), placeSong(song, 13, 64, 45)]) { assert.equal(r.i, undefined); assert.match(r.error, /too short/); assert.match(r.error, /\d+(\.\d+)? s/); assert.doesNotMatch(r.error, /undefined|NaN|Error/); }
});

test("the beats of a finished track can be found again, and a wav survives the round trip", () => within((dir) => {
  const f = join(dir, "house.wav"); writeWav(song32("house").x, f); const b = readFileSync(f); assert.equal(b.toString("latin1", 0, 4), "RIFF"); assert.equal(b.readUInt32LE(24), SR); assert.equal(b.readUInt16LE(22), 2);
  const s = listen(f); assert.ok(Math.abs(s.bpm - 1800 / 14) < 2, `${s.bpm} bpm`); assert.ok(s.beats.length > 40 && s.downbeats.length > 10 && Array.isArray(s.strong) && s.end > 31);
}));

for (const n of NAMES) test(`${n}: the finished sound measures what it promises after encoding`, () => within((dir) => {
  const own = join(dir, "own.wav"); writeWav(song32(n).x, own); const r = mix({ dir, ownWav: own, dur: 32 }), L = loudness(join(dir, "heard.m4a"));
  if (n !== "none") assert.equal(r.want, -14); assert.ok(Math.abs(L.I - r.want) <= 1, `${L.I} LUFS`); assert.ok(L.peak <= -0.8, `${L.peak} dBTP`); assert.ok(Math.abs(loudness(r.file).I - r.want) <= 1);
}));

test("over a song the song leads: same loudness, and it starts where it was told to", () => within((dir) => {
  const song = join(dir, "song.wav"), own = join(dir, "own.wav"); writeWav(song32("broken").x, song); writeWav(compose(plan("house", 16, { song: true })), own);
  const r = mix({ dir, ownWav: own, song: { file: song, at: 4 }, dur: 16 }), L = loudness(join(dir, "heard.m4a")); assert.equal(r.want, -14); assert.ok(Math.abs(L.I + 14) <= 1, `${L.I} LUFS`); assert.ok(L.peak <= -0.8, `${L.peak} dBTP`);
  assert.throws(() => mix({ dir, ownWav: own, song: { file: join(dir, "gone.mp3"), at: 0 }, dur: 4 }), /song/);
}));
