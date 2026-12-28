// The beat map. With the user's track: find its beats and bars (shared beat module), nudge each beat onto the
// strum or hit it belongs to (live playing drifts), pick the downbeat that is story beat 0, and give the story a
// clock in beats. Without one: the quiet bed composed in sound.mjs, whose beats are exact. A very fast track is
// counted in half time and a very slow one in double time, so a beat is always 0.4-0.8 s.
import { spawnSync } from "node:child_process";
import { decode, analyze, SR as BSR } from "./beat.mjs";
import { composeBed, BED_BPM } from "./sound.mjs";

/** onset times (s): rises in short-time energy, 5 ms hops (as photo-doodle-friend's track.mjs) */
export function onsets(x, sr = BSR) {
  const hop = Math.round(sr * 0.005), E = [];
  for (let i = 0; i + hop <= x.length; i += hop) { let s = 0; for (let k = 0; k < hop; k++) s += x[i + k] * x[i + k]; E.push(Math.log(1e-9 + s / hop)); }
  const O = E.map((e, i) => { let m = -Infinity; for (let j = Math.max(0, i - 6); j < i; j++) m = Math.max(m, E[j]); return i ? Math.max(0, e - m) : 0; });
  const sorted = [...O].sort((a, b) => a - b), thr = sorted[Math.floor(sorted.length * 0.98)] * 0.6, out = [];
  for (let i = 1; i < O.length - 1; i++) if (O[i] >= thr && O[i] >= O[i - 1] && O[i] >= O[i + 1]) { const t = i * 0.005; if (!out.length || t - out[out.length - 1].t > 0.06) out.push({ t, s: O[i] }); else if (O[i] > out[out.length - 1].s) out[out.length - 1] = { t, s: O[i] }; }
  return out;
}
/** move each beat to the strongest onset within ±win s, unless that makes the gaps uneven */
export function snapBeats(beats, ons, win = 0.12) {
  const out = beats.map((t) => { let best = null; for (const o of ons) if (Math.abs(o.t - t) <= win && (!best || o.s > best.s)) best = o; return best ? +best.t.toFixed(4) : t; });
  const iv = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b), med = iv[iv.length >> 1];
  for (let i = 1; i < out.length - 1; i++) { const a = out[i] - out[i - 1], b = out[i + 1] - out[i]; if (a < med * 0.8 || b < med * 0.8 || a > med * 1.2 || b > med * 1.2) out[i] = beats[i]; }
  for (let i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) out[i] = beats[i];
  return out;
}
export const confidence = (beats, ons, tol = 0.07) => (beats.length ? beats.filter((t) => ons.some((o) => Math.abs(o.t - t) <= tol)).length / beats.length : 0);
export function duration(file) { const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }); return +r.stdout.trim(); }

/** the music's beats (seconds in the source) and downbeats; { error } if it has no usable pulse */
export function analyseMusic(file) {
  let x, a;
  try { x = decode(file); a = analyze(x, { beatsPerBar: 4 }); } catch (e) { return { error: `the track has no beat the film can follow (${e.message})` }; }
  const ons = onsets(x);
  let beats = snapBeats(a.beats, ons), down = a.downbeats.map((t) => beats[a.beats.findIndex((b) => Math.abs(b - t) < 1e-3)] ?? t);
  const per = 60 / a.bpm; let mode = "as played";
  if (per < 0.4) { const keep = new Set(down); const k0 = beats.findIndex((t) => keep.has(t)); beats = beats.filter((_, i) => (i - k0) % 2 === 0); down = beats.filter((_, i) => i % 4 === 0); mode = "half time"; }
  else if (per > 0.8) { const nb = []; beats.forEach((t, i) => { nb.push(t); if (i < beats.length - 1) nb.push((t + beats[i + 1]) / 2); }); beats = nb; down = a.downbeats.slice(); mode = "double time"; }
  return { file, beats, downbeats: down, bpm: 60 / median(beats.slice(1).map((t, i) => t - beats[i])), confidence: confidence(beats, ons), onsets: ons.map((o) => o.t), duration: duration(file), sections: a.sections, mode, steady: a.steady };
}
const median = (v) => { const s = [...v].sort((p, q) => p - q); return s[s.length >> 1]; };

/** the composed bed as a beat source (60 s, cut later) */
export function bedMusic() { const bed = composeBed(64); return { bed, beats: bed.beats, downbeats: bed.downbeats, bpm: BED_BPM, confidence: 1, onsets: bed.beats, duration: 64, mode: "composed", composed: true }; }

/**
 * A clock for the story: story beat 0 is downbeat `bar` (or the one nearest `start` s); the film starts one
 * beat earlier (the preroll). beatAt(t) gives the story beat at film time t; timeOfBeat(b) the film time.
 */
export function clock(music, { start = null, bar = null, preroll = 1 } = {}) {
  const BT = music.beats, D = music.downbeats;
  let d0;
  if (bar != null) d0 = D[Math.max(0, Math.min(D.length - 1, bar))];
  else if (start != null) d0 = D.reduce((m, t) => (Math.abs(t - start) < Math.abs(m - start) ? t : m), D[0]);
  else d0 = D.find((t) => BT.indexOf(t) >= preroll && t > 0.25) ?? D[0];
  const i0 = BT.indexOf(d0), per = 60 / music.bpm;
  const timeOfSrc = (b) => { const k = b + i0; if (k <= 0) return BT[0] + k * per; if (k >= BT.length - 1) return BT.at(-1) + (k - BT.length + 1) * per; const j = Math.floor(k); return BT[j] + (k - j) * (BT[j + 1] - BT[j]); };
  const beatOfSrc = (m) => {
    if (m <= BT[0]) return (m - BT[0]) / per - i0; if (m >= BT.at(-1)) return BT.length - 1 + (m - BT.at(-1)) / per - i0;
    let lo = 0, hi = BT.length - 1; while (hi - lo > 1) { const k = (lo + hi) >> 1; if (BT[k] <= m) lo = k; else hi = k; }
    return lo + (m - BT[lo]) / (BT[hi] - BT[lo]) - i0;
  };
  const m0 = timeOfSrc(-preroll);
  return { m0, i0, d0, beatAt: (t) => beatOfSrc(m0 + t), timeOfBeat: (b) => timeOfSrc(b) - m0, srcOfBeat: timeOfSrc, bpm: music.bpm, isDown: (b) => Math.abs(b / 4 - Math.round(b / 4)) < 1e-6 };
}
