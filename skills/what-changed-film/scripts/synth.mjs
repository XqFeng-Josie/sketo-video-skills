// sketo-shared synth 1.0.0 sha256:4022e939d095c199e27dd685a256d9a318052cdc006609c3191ce791a154bfef: copied from skills/_shared; edit there and re-sync
// synth: shared self-made sound (module "synth"). Edit here, then run skills:sync-shared.
// Self-made sound, no samples: a dry drum beat for posters without music, and short pitched
// "thocks" on every landing (the poster's own sound effects). Writes 16-bit stereo WAV.
import { writeFileSync } from "node:fs";

export const SR = 44100;

function rng(seed = 7) {
  let s = seed;
  return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
}

/** A stereo buffer with an add() that places a voice at time t. */
export function track(duration) {
  const N = Math.ceil(duration * SR);
  const L = new Float32Array(N), R = new Float32Array(N);
  const add = (t, fn, len, gain = 1, pan = 0) => {
    const i0 = Math.round(t * SR);
    for (let i = 0; i < len * SR && i0 + i < N; i++) {
      if (i0 + i < 0) continue;
      const v = fn(i / SR) * gain;
      L[i0 + i] += v * (1 - pan);
      R[i0 + i] += v * (1 + pan);
    }
  };
  return { N, L, R, add };
}

/**
 * The built-in beat. beats: seconds of every beat on the film clock (beat 0 = first landing).
 * Kick on every beat, a soft clap on 2 and 4 (counted from beat 0), hats on the 8ths, a muted
 * bass on the off-beats, and a 16th hat roll through the burst.
 */
export function addBeat(tr, beats, { burst = [] } = {}) {
  const noise = rng(7);
  const kick = (t) => { let ph = 0; tr.add(t, (x) => { const f = 45 + 95 * Math.exp(-x * 28); ph += (2 * Math.PI * f) / SR; return Math.sin(ph) * Math.exp(-x * 7) + (x < 0.004 ? noise() * 0.3 : 0); }, 0.45, 0.9); };
  const clap = (t) => { let lp = 0, prev = 0; tr.add(t, (x) => { const n = noise(); const hp = n - prev; prev = n; lp += (hp - lp) * 0.5; return lp * Math.exp(-x * 30) * (x < 0.03 ? 0.6 + 0.4 * Math.sin(x * 900) : 1); }, 0.25, 0.35); };
  const hat = (t, g = 0.12) => { let prev = 0; tr.add(t, (x) => { const n = noise(); const v = n - prev; prev = n; return v * Math.exp(-x * 90); }, 0.06, g, 0.3); };
  const bass = (t, f) => { let ph = 0; tr.add(t, (x) => { ph += (2 * Math.PI * f) / SR; return (Math.sin(ph) + 0.3 * Math.sin(2 * ph)) * Math.exp(-x * 5) * Math.min(1, x * 200); }, 0.35, 0.28); };
  const notes = [55, 55, 65.41, 49];
  const dur = tr.N / SR;
  for (let k = 0; k < beats.length; k++) {
    const t = beats[k];
    if (t > dur) break;
    const next = beats[k + 1] ?? t + (beats[1] - beats[0]);
    kick(t);
    if (k % 2 === 1) clap(t);
    hat((t + next) / 2);
    if (k >= 0) bass((t + next) / 2, notes[Math.floor(Math.max(0, k) / 4) % 4]);
  }
  for (const t of burst) hat(t, 0.2);
}

/** Landing sounds: each form type has its own pitch; letters tick, info lines knock. */
export function addSfx(tr, ev, gain = 1) {
  const thock = (t, f, g) => tr.add(t, (x) => (Math.sin(2 * Math.PI * f * x) + 0.4 * Math.sin(2 * Math.PI * f * 2.7 * x)) * Math.exp(-x * 38), 0.15, g * gain, -0.2);
  const pitch = { pie: 660, rect: 440, tri: 880, line: 990, ring: 740 };
  for (const s of ev.landings) thock(s.t, pitch[s.k] ?? 600, 0.3);
  ev.mono.forEach((t, i) => thock(t, [523, 587, 659, 784, 880][i % 5], 0.22));
  for (const t of ev.letters) thock(t, 1320, 0.16);
  for (const t of ev.info) thock(t, 520, 0.18);
}

/** Normalise to a peak of `peak` with a soft clip, fade the last `fade` seconds, write a WAV. */
export function writeWav(tr, file, { peak = 0.89, fade = 0.6 } = {}) {
  const { N, L, R } = tr;
  let m = 1e-6;
  for (let i = 0; i < N; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
  const g = peak / m, fN = Math.round(fade * SR);
  const buf = Buffer.alloc(44 + N * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    const f = i > N - fN ? (N - i) / fN : 1;
    buf.writeInt16LE(Math.round(Math.tanh(L[i] * g) * 32000 * f), 44 + i * 4);
    buf.writeInt16LE(Math.round(Math.tanh(R[i] * g) * 32000 * f), 46 + i * 4);
  }
  writeFileSync(file, buf);
}
