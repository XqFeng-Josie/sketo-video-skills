// The user's own song: find its beats, nudge each beat onto the strum or hit it belongs to (live
// playing drifts), and either use the whole track as it is or cut a loop of whole bars from it.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { decode, analyze, SR } from "./beat.mjs";

/** onset times (s): rises in short-time energy, 5 ms hops */
export function onsets(x, sr = SR) {
  const hop = Math.round(sr * 0.005), E = [];
  for (let i = 0; i + hop <= x.length; i += hop) { let s = 0; for (let k = 0; k < hop; k++) s += x[i + k] * x[i + k]; E.push(Math.log(1e-9 + s / hop)); }
  const O = E.map((e, i) => { let m = -Infinity; for (let j = Math.max(0, i - 6); j < i; j++) m = Math.max(m, E[j]); return i ? Math.max(0, e - m) : 0; });
  const sorted = [...O].sort((a, b) => a - b), thr = sorted[Math.floor(sorted.length * 0.98)] * 0.6;
  const out = [];
  for (let i = 1; i < O.length - 1; i++) if (O[i] >= thr && O[i] >= O[i - 1] && O[i] >= O[i + 1]) { const t = i * 0.005; if (!out.length || t - out[out.length - 1].t > 0.06) out.push({ t, s: O[i] }); else if (O[i] > out[out.length - 1].s) out[out.length - 1] = { t, s: O[i] }; }
  return out;
}

/** move each beat to the strongest onset within ±win s; keep the beat where that would make the gaps uneven */
export function snapBeats(beats, ons, win = 0.12) {
  const out = beats.map((t) => { let best = null; for (const o of ons) if (Math.abs(o.t - t) <= win && (!best || o.s > best.s)) best = o; return best ? +best.t.toFixed(4) : t; });
  const iv = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b), med = iv[iv.length >> 1];
  for (let i = 1; i < out.length - 1; i++) { const a = out[i] - out[i - 1], b = out[i + 1] - out[i]; if (a < med * 0.8 || b < med * 0.8 || a > med * 1.2 || b > med * 1.2) out[i] = beats[i]; }
  for (let i = 1; i < out.length; i++) if (out[i] <= out[i - 1]) out[i] = beats[i];
  return out;
}

/** share of beats with an onset within tol s: how sure we are of the beat */
export function beatConfidence(beats, ons, tol = 0.07) { if (!beats.length) return 0; return beats.filter((t) => ons.some((o) => Math.abs(o.t - t) <= tol)).length / beats.length; }

export function loudness(file) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
  const s = r.stderr || "", sum = s.slice(s.lastIndexOf("Summary:"));
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(sum), P = /Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(sum);
  return { I: I ? +I[1] : null, TP: P ? +P[1] : null };
}
export function duration(file) { const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }); return +r.stdout.trim(); }

/** analyse a whole track: beats snapped to onsets, downbeats, confidence */
export function analyseTrack(file) {
  const x = decode(file), a = analyze(x, { beatsPerBar: 4 }), ons = onsets(x);
  const beats = snapBeats(a.beats, ons);
  const down = a.downbeats.map((t) => beats[a.beats.findIndex((b) => Math.abs(b - t) < 1e-3)] ?? t);
  return { bpm: a.bpm, beats, rawBeats: a.beats, downbeats: down, bars: a.bars, onsets: ons, confidence: beatConfidence(beats, ons), duration: duration(file) };
}

/**
 * Cut `bars` whole bars, downbeat to downbeat, starting at the strongest stretch (or `start`), fold the
 * overhang over the start (equal-power, 90 ms), and fit the length to whole frames of the film (30 a second).
 * Writes a 44.1 kHz stereo WAV. Returns the loop's beats (from 0, end point included).
 */
export function cutLoop(file, an, bars, out, { start = null, fps = 30 } = {}) {
  const D = an.downbeats; if (D.length < bars + 1) return { error: `the song has ${D.length - 1} whole bars; a loop needs ${bars}` };
  let s = 0;
  if (start != null) s = D.reduce((bi, t, i) => (Math.abs(t - start) < Math.abs(D[bi] - start) ? i : bi), 0);
  else { let best = -1; for (let i = 0; i + bars < D.length; i++) { const win = an.bars.slice(i, i + bars), m = win.reduce((a, b) => a + (b.intensity ?? 0), 0) / bars - (win[0]?.intensity < 0.05 ? 1 : 0); if (m > best) { best = m; s = i; } } }
  if (s + bars >= D.length) s = D.length - 1 - bars;
  const t0 = D[s], t1 = D[s + bars], dur = t1 - t0, X = 0.09, R = 44100;
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(t0), "-t", String(dur + X), "-i", file, "-f", "f32le", "-ac", "2", "-ar", String(R), "-"], { maxBuffer: 1 << 28 });
  const pcm = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length / 4);
  const N = Math.round(dur * R), XN = Math.round(X * R), L = new Float32Array(N), Rr = new Float32Array(N);
  for (let i = 0; i < N; i++) { L[i] = pcm[i * 2] || 0; Rr[i] = pcm[i * 2 + 1] || 0; }
  for (let i = 0; i < XN; i++) { const t = i / XN, fi = Math.sin((t * Math.PI) / 2), fo = Math.cos((t * Math.PI) / 2); L[i] = L[i] * fi + (pcm[(N + i) * 2] || 0) * fo; Rr[i] = Rr[i] * fi + (pcm[(N + i) * 2 + 1] || 0) * fo; }
  const tmp = out.replace(/\.wav$/, ".raw.wav"); writeWav(tmp, L, Rr, R);
  // fit the loop to whole frames: at most a fraction of a percent of speed (a few cents of pitch)
  const drawn = Math.round(dur * fps) / fps, k = dur / drawn;
  spawnSync("ffmpeg", ["-v", "error", "-y", "-i", tmp, "-af", `asetrate=${R}*${k.toFixed(6)},aresample=${R}`, out]);
  spawnSync("rm", ["-f", tmp]);
  const beats = an.beats.filter((t) => t >= t0 - 0.02 && t <= t1 + 0.02).map((t) => +(((t - t0) / dur) * drawn).toFixed(4));
  beats[0] = 0; beats[beats.length - 1] = +drawn.toFixed(4);
  return { file: out, start: t0, end: t1, seconds: drawn, beats, stretch: +k.toFixed(5) };
}

export function writeWav(file, L, R, sr = 44100, gain = 1) {
  const N = L.length, buf = Buffer.alloc(44 + N * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * gain)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * gain)) * 32767), 46 + i * 4); }
  writeFileSync(file, buf);
}
