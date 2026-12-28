// Little loops composed in code: plucked ukulele (Karplus-Strong), glockenspiel and kalimba
// (modal), a plucked bass, brushes. Everything lands on a beat grid and the loop wraps its own
// tail back to the start, so the film loops without a click. Phase-1 prototype; Node built-ins only.
import { writeFileSync } from "node:fs";

export const SR = 44100;
const TAU = Math.PI * 2;
const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
const NOTE = (n) => { const m = /^([A-G])(#|b)?(-?\d)$/.exec(n); const base = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }[m[1]] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0); return 12 * (+m[3] + 1) + base; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function buffers(sec) { const N = Math.ceil(sec * SR); return { N, L: new Float32Array(N), R: new Float32Array(N) }; }
function place(B, t, mono, gain, pan) { const i0 = Math.round(t * SR), gl = gain * Math.cos((pan + 1) * Math.PI / 4) * 1.414, gr = gain * Math.sin((pan + 1) * Math.PI / 4) * 1.414;
  for (let i = 0; i < mono.length; i++) { const k = i0 + i; if (k < 0 || k >= B.N) continue; B.L[k] += mono[i] * gl; B.R[k] += mono[i] * gr; } }
// biquad band-pass / low-pass, in place
function biquad(x, type, f, q) { const w = TAU * f / SR, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q); let b0, b1, b2; const a0 = 1 + a, a1 = -2 * c, a2 = 1 - a;
  if (type === "lp") { b0 = (1 - c) / 2; b1 = 1 - c; b2 = (1 - c) / 2; } else if (type === "hp") { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = (1 + c) / 2; } else { b0 = a; b1 = 0; b2 = -a; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const out = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const y = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; out[i] = y; } return out; }

// ---- instruments ----
// Karplus-Strong with a fractional delay, a pick-position comb on the excitation and a soft body
export function pluck(f, dur, { bright = 0.55, decay = 0.996, seed = 1, body = true } = {}) {
  const r = rng(seed), n = Math.round(dur * SR), D = SR / f, Di = Math.floor(D), fr = D - Di;
  const buf = new Float32Array(Di + 2); let lp = 0;
  for (let i = 0; i < buf.length; i++) { lp += ((r() * 2 - 1) - lp) * bright; buf[i] = lp; }
  const pick = Math.max(1, Math.round(Di * 0.18)); for (let i = buf.length - 1; i >= pick; i--) buf[i] -= buf[i - pick] * 0.9;
  const out = new Float32Array(n); let idx = 0, prev = 0;
  for (let i = 0; i < n; i++) {
    const a = buf[idx % buf.length], b = buf[(idx + 1) % buf.length];
    const v = a * (1 - fr) + b * fr; out[i] = v;
    const nv = (v + prev) * 0.5 * decay; prev = v; buf[idx % buf.length] = nv; idx++;
  }
  if (!body) return out;
  const b1 = biquad(out, "bp", 280, 2.2), b2 = biquad(out, "bp", 560, 3);
  for (let i = 0; i < n; i++) out[i] = out[i] * 0.75 + b1[i] * 0.5 + b2[i] * 0.3;
  return biquad(out, "hp", 110, 0.7);
}
// glockenspiel: free bar modes, a hard mallet click
export function glock(f, dur = 1.6, vel = 1) {
  const n = Math.round(dur * SR), out = new Float32Array(n), modes = [[1, 1, 2.0], [2.756, 0.32, 5.5], [5.404, 0.1, 12], [8.933, 0.04, 22]], r = rng(Math.round(f));
  for (let i = 0; i < n; i++) { const t = i / SR; let v = 0; for (const [m, a, k] of modes) v += a * Math.sin(TAU * f * m * t) * Math.exp(-t * k * (0.8 + 0.4 * vel)); out[i] = v * Math.min(1, t * 3000) * vel + (t < 0.003 ? (r() * 2 - 1) * 0.25 * vel * (1 - t / 0.003) : 0); }
  return out;
}
// kalimba: tine fundamental plus a bright inharmonic overtone that dies fast
export function kalimba(f, dur = 1.4, vel = 1) {
  const n = Math.round(dur * SR), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; out[i] = vel * Math.min(1, t * 900) * (Math.sin(TAU * f * t) * Math.exp(-t * 3.2) + 0.28 * Math.sin(TAU * f * 5.93 * t) * Math.exp(-t * 26) + 0.12 * Math.sin(TAU * f * 2 * t) * Math.exp(-t * 6)); }
  return out;
}
function brush(dur = 0.22, seed = 3, swish = false) { const r = rng(seed), n = Math.round(dur * SR), x = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = i / SR; const env = swish ? Math.sin(Math.PI * Math.min(1, t / dur)) ** 2 : Math.exp(-t * 26) * Math.min(1, t * 2000); x[i] = (r() * 2 - 1) * env; }
  return biquad(biquad(x, "bp", swish ? 5200 : 3800, 0.8), "hp", 1500, 0.7); }
function thump(dur = 0.18) { const n = Math.round(dur * SR), x = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / SR; const f = 48 + 60 * Math.exp(-t * 30); ph += TAU * f / SR; x[i] = Math.sin(ph) * Math.exp(-t * 18); } return x; }
function slide(f0, f1, dur = 0.28) { const n = Math.round(dur * SR), x = new Float32Array(n); let ph = 0; for (let i = 0; i < n; i++) { const t = i / dur / SR; const f = f0 * (f1 / f0) ** (t ** 0.6); ph += TAU * f / SR; x[i] = (Math.sin(ph) + 0.15 * Math.sin(2 * ph)) * Math.sin(Math.PI * t) ** 0.7 * (1 + 0.04 * Math.sin(TAU * 6 * t * dur)); } return x; }

// tiny room: Schroeder combs + allpasses
function room(B, mix = 0.14) {
  const out = [B.L, B.R].map((ch, c) => { const y = new Float32Array(ch.length); const combs = [1557, 1617, 1491, 1422].map((d) => ({ d: d + c * 23, b: new Float32Array(d + c * 23), i: 0 }));
    for (let i = 0; i < ch.length; i++) { let s = 0; for (const cb of combs) { const o = cb.b[cb.i]; cb.b[cb.i] = ch[i] + o * 0.78; cb.i = (cb.i + 1) % cb.d; s += o; } y[i] = s * 0.25; }
    for (const d of [225, 556]) { const b = new Float32Array(d); let j = 0; for (let i = 0; i < y.length; i++) { const bo = b[j]; const v = -y[i] * 0.5 + bo; b[j] = y[i] + bo * 0.5; y[i] = v; j = (j + 1) % d; } }
    return y; });
  for (let i = 0; i < B.N; i++) { B.L[i] += out[0][i] * mix; B.R[i] += out[1][i] * mix; }
}

// ---- the songs ----
const UKE = { C: ["G4", "C4", "E4", "C5"], Am: ["A4", "C4", "E4", "A4"], F: ["A4", "C4", "F4", "A4"], G: ["G4", "D4", "G4", "B4"], Dm: ["A4", "D4", "F4", "A4"], Em: ["G4", "E4", "G4", "B4"], G7: ["G4", "D4", "F4", "B4"] };
const BASS = { C: ["C3", "G2"], Am: ["A2", "E2"], F: ["F2", "C3"], G: ["G2", "D3"], Dm: ["D3", "A2"], Em: ["E2", "B2"], G7: ["G2", "D3"] };
export const SONGS = {
  // bouncy: island strum, glockenspiel tune, brushes, a slide whistle into the loop point
  bouncy: { bpm: 120, bars: 4, swing: 0.035, chords: ["C", "Am", "F", "G"], strum: [[0, "D"], [1, "D"], [1.5, "U"], [2.5, "U"], [3, "D"], [3.5, "U"]],
    lead: "glock", tune: [[0, "E6", 1], [0.5, "G6", 0.7], [1, "A6", 1], [2, "G6", 0.8], [2.5, "E6", 0.6], [3, "D6", 0.8],
      [4, "C6", 1], [4.5, "E6", 0.7], [5, "D6", 0.9], [6, "C6", 0.8], [7, "A5", 0.7],
      [8, "A5", 1], [8.5, "C6", 0.7], [9, "F6", 1], [10, "E6", 0.8], [10.5, "D6", 0.6], [11, "C6", 0.8],
      [12, "D6", 1], [12.5, "E6", 0.6], [13, "G6", 1], [14, "B5", 0.8], [14.5, "D6", 0.7]], whistle: [[15, "G5", "C6"]] },
  // dreamy: kalimba arpeggios, slower, no drums, soft bass
  dreamy: { bpm: 96, bars: 4, swing: 0, chords: ["F", "C", "Dm", "C"], strum: [[0, "D"], [2, "D"]], ukeGain: 0.35,
    lead: "kalimba", tune: [[0, "A5", 1], [0.5, "C6", 0.7], [1, "F6", 0.8], [1.5, "C6", 0.6], [2, "E6", 0.9], [3, "C6", 0.6], [4, "G5", 1], [4.5, "C6", 0.7], [5, "E6", 0.8], [5.5, "G6", 0.6], [6, "E6", 0.8], [7, "D6", 0.6],
      [8, "F5", 1], [8.5, "A5", 0.7], [9, "D6", 0.8], [9.5, "F6", 0.6], [10, "E6", 0.9], [11, "D6", 0.6], [12, "E6", 1], [13, "G6", 0.7], [14, "C6", 0.8], [15, "E6", 0.5]], brushes: false },
};

export function compose(name = "bouncy", { seed = 1, master = 0.9, bars = null, ending = false } = {}) {
  const S = Object.assign({}, SONGS[name]); S.bars = bars ?? S.bars; const spb = 60 / S.bpm, beats = S.bars * 4, len = beats * spb + (ending ? 2.6 : 0);
  const B = buffers(len + 3.2);
  const sw = (b) => (b % 1 >= 0.5 - 1e-6 && b % 1 < 0.75 ? S.swing : 0); // swing the off-beat 8ths
  const T = (b) => b * spb + sw(b);
  let seedN = seed * 1000;
  for (let bar = 0; bar < S.bars; bar++) {
    const ch = S.chords[bar % S.chords.length];
    for (const [bb, dir] of S.strum) {
      const strings = UKE[ch].map(NOTE), order = dir === "D" ? [0, 1, 2, 3] : [3, 2, 1];
      order.forEach((si, k) => { const v = (dir === "D" ? 1 : 0.62) * (bb % 1 ? 0.85 : 1);
        place(B, T(bar * 4 + bb) + k * (dir === "D" ? 0.012 : 0.009), pluck(mtof(strings[si]), 1.2, { bright: dir === "D" ? 0.55 : 0.75, decay: 0.9965, seed: seedN++ }), 0.22 * v * (S.ukeGain ?? 1), -0.25); });
    }
    const [r1, r2] = BASS[ch].map(NOTE);
    place(B, T(bar * 4), biquad(pluck(mtof(r1), 0.9, { bright: 0.3, decay: 0.993, seed: seedN++, body: false }), "lp", 700, 0.7), 0.32, 0);
    place(B, T(bar * 4 + 2), biquad(pluck(mtof(r2), 0.9, { bright: 0.3, decay: 0.993, seed: seedN++, body: false }), "lp", 700, 0.7), 0.28, 0);
    if (S.brushes !== false) for (let b = 0; b < 4; b++) {
      if (b % 2 === 0) place(B, T(bar * 4 + b), thump(), 0.16, 0);
      else { place(B, T(bar * 4 + b), brush(0.25, seedN++), 0.22, 0.2); place(B, T(bar * 4 + b) - 0.12, brush(0.12, seedN++, true), 0.06, 0.2); }
      place(B, T(bar * 4 + b + 0.5), brush(0.06, seedN++), 0.07, 0.35);
    }
  }
  const TUNE = []; for (let r = 0; r < Math.ceil(S.bars / 4); r++) for (const [bb, n, vel] of SONGS[name].tune) if (bb + r * 16 < S.bars * 4) TUNE.push([bb + r * 16, n, vel]);
  for (const [bb, n, vel] of TUNE) place(B, T(bb), S.lead === "glock" ? glock(mtof(NOTE(n)), 1.6, vel) : kalimba(mtof(NOTE(n)), 1.6, vel), S.lead === "glock" ? 0.16 : 0.24, 0.25);
  if (S.lead === "glock") for (const [bb, n, vel] of TUNE) place(B, T(bb), kalimba(mtof(NOTE(n) - 12), 1.0, vel * 0.6), 0.08, -0.1);
  for (const [bb0, a, z] of SONGS[name].whistle || []) for (let r = 0; r < Math.ceil(S.bars / 4); r++) { const bb = bb0 + r * 16; if (ending && bb >= S.bars * 4 - 1) continue; if (bb < S.bars * 4) place(B, T(bb) - 0.06, slide(mtof(NOTE(a)), mtof(NOTE(z)), 0.42), 0.09, 0.1); }
  // an ending: one last strum of the home chord and a three-note bell, left to ring out
  if (ending) { const e = S.bars * 4, home = S.chords[0]; UKE[home].map(NOTE).forEach((m, k) => place(B, T(e) + k * 0.014, pluck(mtof(m), 2.4, { bright: 0.5, decay: 0.998, seed: seedN++ }), 0.24, -0.25));
    place(B, T(e), biquad(pluck(mtof(NOTE(BASS[home][0])), 2.0, { bright: 0.3, decay: 0.996, seed: seedN++, body: false }), "lp", 700, 0.7), 0.32, 0);
    [[0, 72], [0.5, 76], [1, 79]].forEach(([o, m]) => place(B, T(e + o), S.lead === "glock" ? glock(mtof(m + 12), 2.2, 0.8) : kalimba(mtof(m + 12), 2.2, 0.8), 0.16, 0.25)); }
  room(B, 0.12);
  B.L = biquad(B.L, "hp", 45, 0.7); B.R = biquad(B.R, "hp", 45, 0.7);
  // a loop wraps its tail into the start, so it is seamless; a piece with an ending keeps its tail
  const N = Math.round(len * SR), L = new Float32Array(N), R = new Float32Array(N);
  if (ending) { for (let i = 0; i < N; i++) { const f = i > N - 0.8 * SR ? (N - i) / (0.8 * SR) : 1; L[i] = B.L[i] * f; R[i] = B.R[i] * f; } }
  else for (let i = 0; i < B.N; i++) { L[i % N] += B.L[i]; R[i % N] += B.R[i]; }
  let peak = 1e-6; for (let i = 0; i < N; i++) peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
  const g = master / peak; for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * g * 1.1) / Math.tanh(1.1); R[i] = Math.tanh(R[i] * g * 1.1) / Math.tanh(1.1); }
  const beatTimes = []; for (let b = 0; b <= beats; b++) beatTimes.push(+(b * spb).toFixed(4));
  const downbeats = beatTimes.filter((_, i) => i % 4 === 0);
  return { L, R, N, seconds: N / SR, bpm: S.bpm, beats: beatTimes, downbeats };
}

export function writeWav16(file, { L, R, N }, gain = 1) {
  const buf = Buffer.alloc(44 + N * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i] * gain)) * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i] * gain)) * 32767), 46 + i * 4); }
  writeFileSync(file, buf);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const name = process.argv[2] || "bouncy", out = process.argv[3] || `${name}.wav`;
  const song = compose(name); writeWav16(out, song);
  // loudness to the repo target (-14 LUFS integrated), measured by FFmpeg's EBU R128 meter
  const { spawnSync } = await import("node:child_process");
  const m = /Summary:[\s\S]*?I:\s+(-?[\d.]+) LUFS/.exec(spawnSync("ffmpeg", ["-hide_banner", "-i", out, "-af", "ebur128", "-f", "null", "-"], { encoding: "utf8" }).stderr);
  if (m) { const gain = 10 ** ((-14 - +m[1]) / 20); writeWav16(out, song, gain); }
  console.log(JSON.stringify({ file: out, seconds: song.seconds, bpm: song.bpm, beats: song.beats }));
}
