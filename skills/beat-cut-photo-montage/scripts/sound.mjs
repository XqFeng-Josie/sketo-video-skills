// Sound for the montage: beats from a song or a built-in bed, and the soundtrack WAV.
// Beat grids are relative to the clip start; beats[0] === 0 and downbeats[0] === 0 (planCuts relies on it).
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { decode, analyze, suggest } from "./beat.mjs";
import { SR, track, addBeat, writeWav } from "./synth.mjs";
import { MontageError } from "./spec.mjs";
import { planCuts } from "./rhythm.mjs";

export const BEDS = { soft: 96, walk: 110, pulse: 120, drive: 128 };
const FPS = 30;
const BEATS_PER_BAR = 4;

/** Beats of a built-in bed: an exact grid from 0, a downbeat every 4th beat, covering length plus one bar. */
export function bedBeats(name, length) {
  const bpm = BEDS[name];
  if (!bpm) throw new MontageError(`Unknown bed "${name}". Use one of: ${Object.keys(BEDS).join(", ")}.`);
  const period = 60 / bpm;
  const n = Math.ceil((length + period * BEATS_PER_BAR) / period) + 1;
  const beats = Array.from({ length: n }, (_, k) => (k * 60) / bpm);
  return { bpm, beats, downbeats: beats.filter((_, k) => k % BEATS_PER_BAR === 0), beatsPerBar: BEATS_PER_BAR };
}

/**
 * Beats of a song clip of `length` seconds, relative to the clip start (a downbeat). The clip is the
 * window, among those that start on a downbeat and leave length plus one bar of song, whose flash run
 * (where planCuts puts it for this length and rhythm) lands on the busiest bars (highest intensity, a
 * drop counts extra); a two-part film also gains when its fast half starts on a hit. Ties go to the
 * window beat.mjs's suggest() prefers. Returns beatsPerBar too: always 4 for now, since analyze() is called with its 4/4 default.
 */
export function songBeats(file, length, { rhythm = "auto" } = {}) {
  let x;
  try {
    x = decode(file);
  } catch (e) {
    throw new MontageError(`Cannot read the song ${file}: ${e.message}`);
  }
  const a = analyze(x);
  if (a.duration < length) {
    throw new MontageError(`The song is ${a.duration.toFixed(1)} s long but the film needs ${length} s. Pick a longer song or shorten the film.`);
  }
  if (!a.steady || !a.downbeats.length) {
    throw new MontageError("The song has no steady beat to cut to. Pick a song with a clear beat or use a built-in bed.");
  }
  const s = suggest(a, length);
  const wanted = s ? s.start : a.downbeats[0];
  // planCuts ends the film on the downbeat nearest `length`, so it can run up to one bar longer:
  // the window must leave length plus one bar of song.
  const period = 60 / a.bpm;
  const bar = period * a.beatsPerBar;
  const need = length + bar;
  const fits = a.downbeats.filter((d) => d + need <= a.duration + 1e-6);
  if (!fits.length) {
    throw new MontageError(`No bar-aligned window fits: the film needs ${length} s plus up to one bar (${need.toFixed(1)} s) but the song is ${a.duration.toFixed(1)} s long. Pick a longer song or shorten the film.`);
  }
  let best = null;
  for (const start of fits) {
    const w = windowBeats(a, start, need);
    const score = Math.round(flashScore(a, start, planCuts({ ...w, beatsPerBar: a.beatsPerBar, length, rhythm, fps: FPS })) * 20) / 20; // 0.05 steps: near-equal windows fall to the tie-break
    const gap = Math.abs(start - wanted);
    if (!best || score > best.score || (score === best.score && gap < best.gap)) best = { start, score, gap, w };
  }
  const { start, w } = best;
  return { bpm: a.bpm, beatsPerBar: a.beatsPerBar, ...w, clip: { start, end: start + length } };
}

// Beats and downbeats from `start` (a downbeat) on the clip clock, extended (only strictly past the
// analysed end of the song, never inside it) to cover `need` seconds.
function windowBeats(a, start, need) {
  const period = 60 / a.bpm, bar = period * a.beatsPerBar;
  const end = a.duration - start; // analysed end of the song, on the clip clock
  const beats = a.beats.filter((t) => t >= start - 1e-6).map((t) => t - start);
  beats[0] = 0;
  const downbeats = a.downbeats.filter((t) => t >= start - 1e-6).map((t) => t - start);
  downbeats[0] = 0;
  const extend = (arr, step, until) => {
    if (arr.at(-1) >= until) return;
    let t = Math.max(arr.at(-1) + step, end + 1e-3);
    while (arr.at(-1) < until) { arr.push(t); t += step; }
  };
  extend(beats, period, need);
  extend(downbeats, bar, need);
  return { beats, downbeats };
}

// How well a window's plan lands: the mean intensity of the song's bars under the flash run, +0.25 when
// a drop falls in it; two-part: +0.25 when the fast half (fast cuts, else the flash run) starts on a drop
// or a jump in intensity of 0.2 or more.
function flashScore(a, start, plan) {
  if (plan.errors.length) return -Infinity;
  const flash = plan.shots.filter((sh) => sh.kind === "flash");
  if (!flash.length) return 0;
  const from = start + flash[0].start - 0.05, to = start + flash.at(-1).end - 0.05;
  const under = a.bars.filter((b) => b.t >= from && b.t < to);
  if (!under.length) return 0;
  let score = under.reduce((sum, b) => sum + b.intensity, 0) / under.length;
  if (a.drops.some((d) => d >= from && d < to)) score += 0.25;
  if (plan.shape === "two-part") {
    const t = start + (plan.shots.find((sh) => sh.kind === "fast") ?? flash[0]).start;
    const k = a.bars.findIndex((b) => Math.abs(b.t - t) < 0.05);
    if (a.drops.some((d) => Math.abs(d - t) < 0.05) || (k > 0 && a.bars[k].intensity - a.bars[k - 1].intensity >= 0.2)) score += 0.25;
  }
  return score;
}

// Cut tick: a 40 ms band-passed noise burst.
function addTick(tr, t, gain = 0.5) {
  let s = 12345, lp = 0, lp2 = 0;
  tr.add(t, (x) => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = (s / 0x7fffffff) * 2 - 1;
    lp += (n - lp) * 0.55; // low-pass, then subtract a slower one: a band
    lp2 += (n - lp2) * 0.08;
    return (lp - lp2) * Math.exp(-x * 90) * Math.min(1, x * 1000);
  }, 0.04, gain, 0.1);
}

// Riser: a one-bar noise swell that brightens and ends on the cut.
function addRiser(tr, t, bar, gain = 0.4) {
  let s = 777, lp = 0;
  tr.add(t, (x) => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const n = (s / 0x7fffffff) * 2 - 1;
    const p = x / bar;
    lp += (n - lp) * (0.03 + 0.6 * p * p);
    return lp * p * p * (1 - Math.exp(-(1 - p) * 60));
  }, bar, gain);
}

function addEffects(tr, plan, bar) {
  for (const f of plan.cutFrames) addTick(tr, f / FPS);
  const flash = plan.shots.find((sh) => sh.kind === "flash");
  if (flash) {
    const len = Math.min(bar, flash.start);
    addRiser(tr, flash.start - len, len);
  }
}

const ffmpeg = (args) => execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { stdio: ["ignore", "ignore", "pipe"] });

export const TARGET_LUFS = -14;
// -2.5 dBTP on the WAV leaves room for the AAC encode, which adds up to ~1.5 dB of overshoot; the film must stay at or under -1 dBTP.
export const TARGET_TP = -2.5;

/**
 * Level-match src to -14 LUFS integrated with a plain gain (measured with loudnorm's analysis pass), then
 * a limiter at -2.5 dBTP run at 4x the sample rate so inter-sample peaks are caught. The music is only
 * level-shifted and its peaks limited; it is never compressed dynamically. Length is kept.
 */
function normalise(src, out, total) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", src, "-af", "loudnorm=print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`loudness measurement failed: ${r.stderr.trim().split("\n").pop()}`);
  let m;
  try { const j = r.stderr.slice(r.stderr.lastIndexOf("{")); m = JSON.parse(j.slice(0, j.lastIndexOf("}") + 1)); } catch { throw new Error("loudness measurement gave no numbers"); }
  const lufs = Number(m.input_i);
  if (!Number.isFinite(lufs) || lufs < -69) throw new MontageError("The soundtrack is silent, so it cannot be level-matched. Pick a song with sound, or use a built-in bed.");
  const gain = TARGET_LUFS - lufs;
  const ceiling = 10 ** ((TARGET_TP - 0.5) / 20); // the limiter overshoots its ceiling by a few tenths of a dB
  const af = `volume=${gain.toFixed(3)}dB,aresample=${SR * 4},alimiter=limit=${ceiling.toFixed(4)}:level=false:attack=2:release=60,aresample=${SR}:async=1,apad=whole_dur=${total.toFixed(4)}`;
  ffmpeg(["-i", src, "-af", af, "-t", total.toFixed(4), "-ar", String(SR), "-ac", "2", out]);
}

/**
 * Write the film's soundtrack as a WAV, level-matched to -14 LUFS integrated / -2.5 dBTP (so the AAC film stays under -1 dBTP).
 * audio: { bed: "pulse" } or { file, clip: {start, end}, bpm, beatsPerBar } (from songBeats; they size the riser's bar).
 */
export function writeSoundtrack({ plan, audio, sfx, out }) {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-snd-"));
  try {
    const raw = writeRaw({ plan, audio, sfx, out: join(dir, "raw.wav"), dir });
    normalise(raw, out, plan.totalFrames / FPS);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

/** One bar of the soundtrack in seconds (the riser's length): a bed's 4 beats, or the song's own bar (3 beats in a waltz). */
export function barSeconds(audio) {
  return (60 / (audio.bpm ?? BEDS[audio.bed])) * (audio.beatsPerBar ?? BEATS_PER_BAR);
}

function writeRaw({ plan, audio, sfx, out, dir }) {
  const total = plan.totalFrames / FPS;
  const tr = track(total);
  const bar = barSeconds(audio);
  if (audio.bed) {
    const { beats } = bedBeats(audio.bed, total);
    addBeat(tr, beats, { burst: [] });
    if (sfx !== false) addEffects(tr, plan, bar);
    writeWav(tr, out, { fade: 1 });
    return out;
  }
  {
    const dur = total; // always the planned film length; apad fills any song shortfall with silence
    const fade = `afade=t=out:st=${Math.max(0, dur - 1).toFixed(3)}:d=1`;
    const base = ["-ss", String(audio.clip.start), "-i", audio.file];
    if (sfx === true) {
      const fx = join(dir, "fx.wav");
      const ftr = track(total);
      addEffects(ftr, plan, bar);
      writeWav(ftr, fx, { fade: 0 });
      ffmpeg([...base, "-i", fx, "-filter_complex", `[0:a]apad,${fade},aresample=${SR}[a];[1:a]aresample=${SR}[b];[a][b]amix=inputs=2:duration=first:normalize=0`, "-t", String(dur), "-ar", String(SR), "-ac", "2", out]);
    } else {
      ffmpeg([...base, "-af", `apad,${fade},aresample=${SR}`, "-t", String(dur), "-ar", String(SR), "-ac", "2", out]);
    }
  }
  return out;
}
