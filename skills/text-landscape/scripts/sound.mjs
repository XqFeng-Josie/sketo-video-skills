// Sound. The music is the bed: the user's own track, cut on whole beats, or (without one) a quiet bed composed
// here in code. Over it, a light layer of foley made from noise (no samples): the friend's soft steps and
// landings on paper, slate or stone, a word's clacks when it lands on letters, a scrape when it is pushed, a
// tock when it clicks into place, a creak and crack when a sentence breaks off, the pencil's scribble. The mix
// is levelled to -14 LUFS with the true peak under -1 dBTP, measured again after AAC encoding.
import { spawnSync } from "node:child_process";
import { track, writeWav as writeTrack, SR } from "./synth.mjs";

export { SR };
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function biquad(x, type, f, q = 0.7) {
  const w = (2 * Math.PI * f) / SR, cs = Math.cos(w), sn = Math.sin(w), al = sn / (2 * q);
  let b0, b1, b2, a0, a1, a2;
  if (type === "bp") { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else if (type === "lp") { b0 = (1 - cs) / 2; b1 = 1 - cs; b2 = (1 - cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  else { b0 = (1 + cs) / 2; b1 = -(1 + cs); b2 = (1 + cs) / 2; a0 = 1 + al; a1 = -2 * cs; a2 = 1 - al; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) { const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; x[i] = y; }
  return x;
}

/** decode a stretch of a file to stereo float at SR */
export function decodeWindow(file, start, duration) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, start)), "-i", file, "-t", String(duration), "-f", "f32le", "-ac", "2", "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
  if (r.status !== 0) return null;
  const f = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, Math.floor(r.stdout.length / 4));
  const L = new Float32Array(Math.ceil(duration * SR)), R = new Float32Array(L.length), off = Math.max(0, Math.round(-start * SR));
  for (let i = 0; i + off < L.length && i < f.length / 2; i++) { L[i + off] = f[i * 2]; R[i + off] = f[i * 2 + 1]; }
  return { L, R };
}

// ---------------------------------------------------------------- the quiet bed (no user track)
// A felt-piano-like pluck and a soft low pad on four chords, 110 BPM, sparse: one note per beat, a chord on each
// downbeat. Its beats are known exactly, so the story lands on them as it would on the user's track.
export const BED_BPM = 110;
export function composeBed(seconds, { seed = 5, bpm = BED_BPM } = {}) {
  const N = Math.ceil(seconds * SR), L = new Float32Array(N), R = new Float32Array(N), r = rng(seed), spb = 60 / bpm;
  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const chords = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]]; // Am7, Fmaj7, C, G
  const melody = [76, 72, 74, 71, 72, 69, 71, 67, 69, 72, 71, 74, 76, 74, 72, 71];
  const put = (t, f, dur, g, pan, bright = 1) => {
    const i0 = Math.round(t * SR), n = Math.round(dur * SR);
    for (let i = 0; i < n && i0 + i < N; i++) {
      const s = i / SR, env = Math.min(1, s / 0.006) * Math.exp(-s * (2.2 + f / 900));
      const v = (Math.sin(2 * Math.PI * f * s) + 0.32 * bright * Math.sin(4 * Math.PI * f * s) * Math.exp(-s * 6) + 0.12 * bright * Math.sin(6 * Math.PI * f * s) * Math.exp(-s * 11)) * env * g;
      L[i0 + i] += v * (1 - pan * 0.5); R[i0 + i] += v * (1 + pan * 0.5);
    }
  };
  const nb = Math.ceil(seconds / spb) + 1;
  for (let k = 0; k < nb; k++) {
    const t = k * spb, ch = chords[Math.floor(k / 4) % 4];
    if (k % 4 === 0) { ch.forEach((m, j) => put(t + j * 0.018, mtof(m - 12), 3.2, 0.16, -0.3 + j * 0.2, 0.6)); put(t, mtof(ch[0] - 24), 3.4, 0.22, 0, 0.3); }
    const m = melody[k % melody.length] - (Math.floor(k / 16) % 2 ? 0 : 0);
    if (k % 4 !== 3 || r() < 0.5) put(t + (r() - 0.5) * 0.006, mtof(m), 1.6, 0.12 * (k % 2 ? 0.75 : 1), 0.25, 1);
  }
  // a soft room
  for (const [d, g] of [[0.031, 0.25], [0.047, 0.2], [0.073, 0.14], [0.113, 0.1]]) { const o = Math.round(d * SR); for (let i = N - 1; i >= o; i--) { L[i] += R[i - o] * g * 0.5; R[i] += L[i - o] * g * 0.5; } }
  biquad(L, "lp", 5200); biquad(R, "lp", 5200);
  const beats = []; for (let k = 0; k < nb; k++) beats.push(+(k * spb).toFixed(4));
  return { L, R, beats, downbeats: beats.filter((_, i) => i % 4 === 0), bpm };
}

// ---------------------------------------------------------------- foley
const MAT = { paper: { tap: 1700, q: 1.1, body: 210, decay: 70 }, slate: { tap: 2600, q: 1.6, body: 260, decay: 85 }, stone: { tap: 2300, q: 2.0, body: 180, decay: 60 } };

export function foley(tr, events, { material = "paper", seed = 3, gain = 1 } = {}) {
  const N = tr.N, L = tr.L, R = tr.R, r = rng(seed), m = MAT[material] || MAT.paper;
  const put = (t, x, g, pan = 0) => { const i0 = Math.round(t * SR); for (let i = 0; i < x.length && i0 + i < N; i++) if (i0 + i >= 0) { L[i0 + i] += x[i] * g * gain * (1 - pan * 0.6); R[i0 + i] += x[i] * g * gain * (1 + pan * 0.6); } };
  const buf = (s) => new Float32Array(Math.round(s * SR));
  const tap = (f, decay, onset = 0.003) => { const n = buf(0.09); for (let i = 0; i < n.length; i++) { const s = i / SR; n[i] = (r() * 2 - 1) * Math.min(1, s / onset) * Math.exp(-s * decay); } biquad(n, "bp", f, m.q); return biquad(n, "lp", 6000); };
  const body = (f, d, decay) => { const n = buf(d); for (let i = 0; i < n.length; i++) { const s = i / SR; n[i] = Math.sin(2 * Math.PI * f * (1 - 0.2 * s) * s) * Math.exp(-s * decay) * Math.min(1, s / 0.003); } return n; };
  for (const e of events) {
    const pan = ((e.x ?? 0.5) - 0.5) * 1.2, k = e.e ?? 0.5;
    if (e.kind === "step") put(e.t, tap(m.tap * (0.85 + r() * 0.3), m.decay * 1.4), 0.05 * k, pan);
    else if (e.kind === "land") { put(e.t, tap(m.tap * 0.8, m.decay), 0.12 * k, pan); put(e.t, body(m.body * 0.6, 0.14, 30), 0.1 * k, pan); }
    else if (e.kind === "lift") put(e.t, body(m.body * 1.4, 0.08, 40), 0.05 * k, pan);
    else if (e.kind === "clack") { put(e.t, tap(m.tap * (1.1 + r() * 0.4), m.decay * 0.9), 0.3 * k, pan); put(e.t, body(m.body * (1.2 + r() * 0.5), 0.1, 40), 0.12 * k, pan); }
    else if (e.kind === "thud") { put(e.t, body(m.body * 0.45, 0.4, 12), 0.36 * k, pan); put(e.t, tap(m.tap * 0.6, m.decay * 0.7), 0.16 * k, pan); }
    else if (e.kind === "tock") { put(e.t, body(880, 0.12, 45), 0.16 * k, pan); put(e.t, tap(m.tap * 1.3, m.decay), 0.14 * k, pan); }
    else if (e.kind === "crack" || e.kind === "creak") {
      const n = buf(e.kind === "crack" ? 0.35 : 0.5);
      for (let i = 0; i < n.length; i++) { const s = i / SR; n[i] = (r() * 2 - 1) * Math.exp(-s * (e.kind === "crack" ? 18 : 7)) * (r() < 0.3 ? 1.6 : 0.6) * (e.kind === "creak" ? 0.5 + 0.5 * Math.sin(s * 140) : 1); }
      biquad(n, "bp", m.tap * (e.kind === "crack" ? 0.9 : 0.45), 0.9); put(e.t, n, (e.kind === "crack" ? 0.26 : 0.14) * k, pan); if (e.kind === "crack") put(e.t, body(m.body * 0.5, 0.3, 16), 0.2 * k, pan);
    } else if (e.kind === "scrape" || e.kind === "scribble") {
      const d = e.d ?? 0.4, n = buf(d + 0.1), scr = e.kind === "scribble";
      for (let i = 0; i < n.length; i++) { const s = i / SR, env = Math.min(1, s / 0.04, Math.max(0, (d + 0.1 - s) / 0.12)); n[i] = (r() * 2 - 1) * env * (scr ? 0.55 + 0.45 * Math.abs(Math.sin(s * 23)) : 0.7 + 0.3 * Math.sin(s * 90) * Math.sin(s * 23)); }
      biquad(n, "bp", scr ? 3800 : m.tap * 0.55, scr ? 1.2 : 0.8); biquad(n, "lp", scr ? 7000 : 3500); put(e.t, n, (scr ? 0.06 : 0.2) * k, pan);
    } else if (e.kind === "whoosh") {
      const d = e.d ?? 0.5, n = buf(d);
      for (let i = 0; i < n.length; i++) { const s = i / SR; n[i] = (r() * 2 - 1) * Math.sin((Math.PI * s) / d) ** 2; }
      biquad(n, "bp", 900, 0.7); put(e.t, n, 0.08 * k, pan);
    }
  }
}

/** foley plus music into a stereo track; the music fades in fast and out over the last beats */
export function mix({ duration, music, events, material, foleyGain = 1, fadeOut = 1.6 }) {
  const tr = track(duration);
  foley(tr, events, { material, gain: foleyGain });
  if (music) {
    const fin = 0.06;
    for (let i = 0; i < tr.N; i++) { const s = i / SR, env = Math.max(0, Math.min(1, s / fin, (duration - s) / fadeOut)); tr.L[i] += (music.L[i] ?? 0) * env; tr.R[i] += (music.R[i] ?? 0) * env; }
  }
  return tr;
}

export function writeMix(tr, file) { writeTrack(tr, file, { peak: 0.9, fade: 0.05 }); }

/** integrated loudness and true peak of a file (after encoding, too) */
export function measure(file) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "loudnorm=I=-14:TP=-1:print_format=json", "-f", "null", "-"], { encoding: "utf8" });
  const e = r.stderr || "", i = e.lastIndexOf("{"), j = e.lastIndexOf("}");
  try { const o = JSON.parse(e.slice(i, j + 1)); return { I: Number(o.input_i), TP: Number(o.input_tp), raw: o }; } catch { return null; }
}

/** two-pass loudnorm (measured, then linear) to `target` LUFS with a true-peak ceiling */
export function level(inWav, outWav, { target = -14, tp = -1.6 } = {}) {
  const m = measure(inWav); if (!m) return null; const o = m.raw;
  spawnSync("nice", ["-n", "10", "ffmpeg", "-y", "-v", "error", "-i", inWav, "-af", `loudnorm=I=${target}:TP=${tp}:LRA=11:measured_I=${o.input_i}:measured_TP=${o.input_tp}:measured_LRA=${o.input_lra}:measured_thresh=${o.input_thresh}:offset=${o.target_offset}:linear=true`, "-ar", "48000", outWav]);
  return measure(outWav);
}
