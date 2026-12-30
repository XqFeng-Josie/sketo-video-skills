import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync, spawnSync } from "node:child_process";
import { bedBeats, songBeats, writeSoundtrack, barSeconds, BEDS } from "../scripts/sound.mjs";
import { planCuts } from "../scripts/rhythm.mjs";
import { MontageError } from "../scripts/spec.mjs";
import { track, addBeat, writeWav } from "../scripts/synth.mjs";

const dir = mkdtempSync(join(tmpdir(), "bcpm-sound-"));
const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
const skip = hasFfmpeg ? false : "ffmpeg not installed";

// 16 s at 110 BPM, written by synth (nothing binary is committed).
const songFile = join(dir, "song110.wav");
{
  const tr = track(16);
  const p = 60 / 110;
  addBeat(tr, Array.from({ length: Math.floor(16 / p) }, (_, k) => k * p));
  writeWav(tr, songFile);
}
const noiseFile = join(dir, "noise.wav");
{
  // Seeded (mulberry32), so the noise and the verdict are the same on every run.
  let a = 1;
  const rand = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const tr = track(12);
  for (let i = 0; i < tr.N; i++) { tr.L[i] = rand() - 0.5; tr.R[i] = rand() - 0.5; }
  writeWav(tr, noiseFile);
}

test("bed beats are exact", () => {
  const b = bedBeats("pulse", 10);
  assert.equal(b.beats[3], 1.5);
  assert.equal(b.beats[0], 0);
  assert.equal(b.downbeats[0], 0);
  assert.equal(b.downbeats[1], 2);
  assert.ok(b.beats.at(-1) >= 10 + 2);
  assert.equal(bedBeats("soft", 10).bpm, BEDS.soft);
});

test("song beats found and the clip starts on a downbeat", { skip }, () => {
  const r = songBeats(songFile, 8);
  assert.ok(Math.abs(r.bpm - 110) <= 1, `bpm ${r.bpm}`);
  assert.equal(r.beats[0], 0);
  assert.equal(r.downbeats[0], 0);
  assert.equal(r.clip.end - r.clip.start, 8);
  assert.ok(r.beats.at(-1) >= 8 + 4 * (60 / r.bpm) - 1e-6);
});

// 40 s at 120 BPM with one loud section, 26-30 s (a second kit layer, a hat burst, a noise wash; a drop
// at 26 s). Whatever the length and rhythm, the clip is chosen so the flash run lands on those bars.
const loudFile = join(dir, "loud.wav");
{
  const tr = track(40);
  addBeat(tr, Array.from({ length: 80 }, (_, k) => k * 0.5));
  addBeat(tr, Array.from({ length: 8 }, (_, k) => 26 + k * 0.5), { burst: Array.from({ length: 32 }, (_, k) => 26 + k * 0.125) });
  let r = 9;
  tr.add(26, () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5, 4, 0.5);
  writeWav(tr, loudFile);
}

test("the song clip puts the flash run on the busiest bars", { skip, timeout: 60_000 }, () => {
  for (const [rhythm, length] of [["steady", 10], ["steady", 24], ["build", 20], ["two-part", 24]]) {
    const s = songBeats(loudFile, length, { rhythm });
    const plan = planCuts({ beats: s.beats, downbeats: s.downbeats, length, rhythm });
    assert.deepEqual(plan.errors, []);
    const flash = plan.shots.filter((sh) => sh.kind === "flash");
    const from = s.clip.start + flash[0].start, to = s.clip.start + flash.at(-1).end;
    assert.ok(from >= 25.9 && to <= 30.1, `${rhythm} ${length} s: flash run at ${from.toFixed(2)}-${to.toFixed(2)} s, clip from ${s.clip.start.toFixed(2)} s`);
    assert.equal(s.downbeats[0], 0);
    assert.equal(s.beatsPerBar, 4);
  }
});

test("the riser's bar follows the song's beats per bar", () => {
  assert.equal(barSeconds({ bed: "pulse" }), 2);
  assert.equal(barSeconds({ bpm: 120, beatsPerBar: 4 }), 2);
  assert.equal(barSeconds({ bpm: 120, beatsPerBar: 3 }), 1.5);
  assert.equal(bedBeats("pulse", 10).beatsPerBar, 4);
});

test("white noise is refused with code 1", { skip }, () => {
  assert.throws(() => songBeats(noiseFile, 8), (e) => e instanceof MontageError && e.code === 1 && /steady beat/.test(e.message));
});

test("song shorter than length is refused", { skip }, () => {
  assert.throws(() => songBeats(songFile, 20), (e) => e instanceof MontageError && e.code === 1 && /16\.\d s/.test(e.message) && /20 s/.test(e.message));
});

function wavSeconds(file) {
  return Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file]).toString());
}

test("soundtrack length equals plan length within one frame (bed and song)", { skip }, () => {
  const { beats, downbeats } = bedBeats("pulse", 20);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  assert.deepEqual(plan.errors, []);
  const want = plan.totalFrames / 30;
  const bed = writeSoundtrack({ plan, audio: { bed: "pulse" }, sfx: true, out: join(dir, "bed.wav") });
  assert.ok(Math.abs(wavSeconds(bed) - want) <= 1 / 30, `bed ${wavSeconds(bed)} vs ${want}`);

  const s = songBeats(songFile, 8);
  const sp = planCuts({ beats: s.beats, downbeats: s.downbeats, length: 8, rhythm: "steady" });
  assert.deepEqual(sp.errors, []);
  const swant = sp.totalFrames / 30;
  for (const sfx of [false, true]) {
    const out = writeSoundtrack({ plan: sp, audio: { file: songFile, clip: { start: s.clip.start, end: s.clip.start + swant }, bpm: s.bpm }, sfx, out: join(dir, `song-${sfx}.wav`) });
    assert.ok(Math.abs(wavSeconds(out) - swant) <= 1 / 30, `song sfx=${sfx} ${wavSeconds(out)} vs ${swant}`);
  }
});

test("a song barely longer than length plus the plan overrun still yields a WAV of the plan length", { skip }, () => {
  const short = join(dir, "song110-short.wav");
  const tr = track(12.6);
  const p = 60 / 110;
  addBeat(tr, Array.from({ length: Math.floor(12.6 / p) }, (_, k) => k * p));
  writeWav(tr, short);
  const s = songBeats(short, 8);
  const sp = planCuts({ beats: s.beats, downbeats: s.downbeats, length: 8, rhythm: "steady" });
  assert.deepEqual(sp.errors, []);
  const want = sp.totalFrames / 30;
  for (const sfx of [false, true]) {
    const out = writeSoundtrack({ plan: sp, audio: { file: short, clip: s.clip, bpm: s.bpm }, sfx, out: join(dir, `short-${sfx}.wav`) });
    assert.ok(Math.abs(wavSeconds(out) - want) <= 1 / 30, `sfx=${sfx} ${wavSeconds(out)} vs ${want}`);
  }
  // Too short for length plus one bar: refused, naming both durations.
  assert.throws(() => songBeats(songFile, 14), (e) => e instanceof MontageError && e.code === 1 && /14 s/.test(e.message) && /16\.0 s/.test(e.message));
});

test("the soundtrack is level-matched to -14 LUFS, peak at most -2.5 dBTP (bed and song)", { skip }, () => {
  const measure = (file) => {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
    const tail = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
    return { lufs: +/I:\s*(-?[\d.]+)\s*LUFS/.exec(tail)[1], peak: +/Peak:\s*(-?[\d.]+)\s*dBFS/.exec(tail)[1] };
  };
  const { beats, downbeats } = bedBeats("pulse", 20);
  const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
  const bed = measure(writeSoundtrack({ plan, audio: { bed: "pulse" }, sfx: true, out: join(dir, "bed-loud.wav") }));
  assert.ok(Math.abs(bed.lufs + 14) <= 1, `bed ${bed.lufs} LUFS`);
  assert.ok(bed.peak <= -2.5, `bed peak ${bed.peak}`);
  const s = songBeats(songFile, 8);
  const sp = planCuts({ beats: s.beats, downbeats: s.downbeats, length: 8, rhythm: "steady" });
  const song = measure(writeSoundtrack({ plan: sp, audio: { file: songFile, clip: s.clip, bpm: s.bpm }, sfx: false, out: join(dir, "song-loud.wav") }));
  assert.ok(Math.abs(song.lufs + 14) <= 1, `song ${song.lufs} LUFS`);
});

test("every bed stays at or under -1 dBTP after the film's AAC encode (the lint's C7 limit)", { skip }, () => {
  // AAC at 192k adds up to ~1.5 dB of inter-sample overshoot to a limited WAV; walk with cut ticks was worst.
  const peakOf = (file) => {
    const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8" });
    return +/Peak:\s*(-?[\d.]+)\s*dBFS/.exec(r.stderr.slice(r.stderr.lastIndexOf("Summary:")))[1];
  };
  for (const bed of Object.keys(BEDS)) {
    const { beats, downbeats } = bedBeats(bed, 20);
    const plan = planCuts({ beats, downbeats, length: 20, rhythm: "build" });
    const wav = writeSoundtrack({ plan, audio: { bed }, sfx: true, out: join(dir, `tp-${bed}.wav`) });
    const m4a = join(dir, `tp-${bed}.m4a`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", wav, "-c:a", "aac", "-b:a", "192k", m4a]);
    const peak = peakOf(m4a);
    assert.ok(peak <= -1, `${bed}: encoded true peak ${peak} dBTP`);
  }
});

test("a silent song gets a named error, not an ffmpeg one", { skip }, () => {
  const quiet = join(dir, "silent.wav");
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-t", "12", quiet]);
  const { beats, downbeats } = bedBeats("pulse", 8);
  const plan = planCuts({ beats, downbeats, length: 8, rhythm: "steady" });
  assert.throws(() => writeSoundtrack({ plan, audio: { file: quiet, clip: { start: 0, end: 8 }, bpm: 120 }, sfx: false, out: join(dir, "silent-out.wav") }), (e) => e instanceof MontageError && /silent/.test(e.message));
});

test("the true-peak guard re-encodes only the audio of a hot film to -1.5 dBTP and leaves a quiet one alone", { skip }, async () => {
  const { guardTruePeak } = await import("../scripts/render.mjs");
  const { loudness } = await import("../scripts/sketo-lint/media.mjs");
  const make = (name, vol) => {
    const f = join(dir, name);
    // A full-scale square-ish tone (hot) or a quiet sine, with 2 s of video.
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "color=c=gray:s=320x180:r=30:d=2", "-f", "lavfi", "-i", `sine=f=997:r=48000:d=2,volume=${vol}`,
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-shortest", f]);
    return f;
  };
  const hot = make("hot.mp4", "17.5dB");
  const before = (await loudness(hot)).truePeak;
  assert.ok(before > -1, `fixture must be hot, got ${before}`);
  const g = await guardTruePeak(hot);
  assert.equal(g.adjusted, true);
  assert.ok(g.after <= -1, `after ${g.after}`);
  assert.ok((await loudness(hot)).truePeak <= -1);
  const vcodec = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=codec_name,nb_frames", "-of", "csv=p=0", hot], { encoding: "utf8" }).trim();
  assert.match(vcodec, /^h264,60$/, "video copied untouched");

  const quiet = make("quiet.mp4", "-20dB");
  const g2 = await guardTruePeak(quiet);
  assert.equal(g2.adjusted, false);
});
