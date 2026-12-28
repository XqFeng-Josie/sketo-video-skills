// A soft, code-composed bed for the glide edit: a warm pad, a pluck on every photo (each half-beat),
// a soft kick and a shaker, through a small comb-filter room. No samples. Uses _shared/synth's track
// and writeWav (a byte-identical copy of skills/_shared/synth.mjs).
import { SR, track, writeWav } from "./synth.mjs";

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// Fmaj9 - Am7 - Dm9 - Bbmaj7(#11): bright, open, a little wistful.
const CHORDS = [
  [53, 60, 64, 67, 69, 72],
  [57, 60, 64, 67, 71, 72],
  [50, 57, 60, 64, 65, 69],
  [46, 57, 62, 65, 69, 76],
];

export function compose(file, { bpm = 115, beats = null, length = 12, pre = 0.5, seed = 3 } = {}) {
  const beat = 60 / bpm;
  const grid = beats ?? Array.from({ length: Math.ceil((length + 2) / beat) + 2 }, (_, k) => pre + k * beat);
  const tr = track(length + 2.5);
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

  // pad: detuned sine stacks with slow attack, one chord per bar
  const pad = (t, notes, dur) => {
    for (const m of notes) for (const det of [-0.07, 0.06]) {
      const f = hz(m + det);
      let ph = rnd() * 6.28;
      tr.add(t, (x) => {
        ph += (2 * Math.PI * f) / SR;
        const env = Math.min(1, x / 0.6) * Math.min(1, Math.max(0, (dur + 0.8 - x) / 0.8));
        return (Math.sin(ph) + 0.18 * Math.sin(2 * ph)) * env;
      }, dur + 0.8, 0.028, det > 0 ? 0.35 : -0.35);
    }
  };
  // pluck: one per photo, a soft mallet tone
  const pluck = (t, m, g, pan) => {
    const f = hz(m);
    tr.add(t, (x) => {
      const env = Math.exp(-x * 5.5) * Math.min(1, x * 400);
      return (Math.sin(2 * Math.PI * f * x) + 0.35 * Math.sin(4 * Math.PI * f * x) * Math.exp(-x * 9) + 0.08 * Math.sin(6 * Math.PI * f * x) * Math.exp(-x * 14)) * env;
    }, 1.2, g, pan);
  };
  const kick = (t, g = 0.55) => { let ph = 0; tr.add(t, (x) => { const f = 42 + 60 * Math.exp(-x * 30); ph += (2 * Math.PI * f) / SR; return Math.sin(ph) * Math.exp(-x * 9); }, 0.5, g); };
  const shaker = (t, g) => { let lp = 0, prev = 0; tr.add(t, (x) => { const n = rnd() * 2 - 1; const hp = n - prev; prev = n; lp += (hp - lp) * 0.6; return lp * Math.exp(-x * 45) * Math.min(1, x * 300); }, 0.12, g, 0.25); };

  for (let k = 0; k < grid.length; k++) {
    const t = grid[k], next = grid[k + 1] ?? t + beat;
    if (t > length + 1) break;
    const bar = Math.floor(k / 4), ch = CHORDS[bar % 4];
    if (k % 4 === 0) pad(t - 0.05, ch, 4 * beat);
    const arp = [ch[3] + 12, ch[4] + 12, ch[5] + 12, ch[4] + 12, ch[3] + 12, ch[2] + 12, ch[4] + 12, ch[5] + 12];
    pluck(t, arp[(k * 2) % 8], 0.09, -0.3);
    pluck((t + next) / 2, arp[(k * 2 + 1) % 8], 0.07, 0.3);
    if (k % 2 === 0) kick(t);
    shaker((t + next) / 2, 0.05);
    shaker(t, 0.025);
  }
  // final chord rings out under the last photo
  const last = grid.filter((t) => t <= length - 1.2).at(-1) ?? length - 1.2;
  pad(last + beat, CHORDS[0].map((m) => m), 2.2);

  // a small room: two feedback combs and an allpass, mixed in
  for (const ch of [tr.L, tr.R]) {
    const wet = new Float32Array(ch.length);
    for (const [d, fb] of [[Math.round(0.0297 * SR), 0.78], [Math.round(0.0371 * SR), 0.74], [Math.round(0.0411 * SR), 0.72]]) {
      const buf = new Float32Array(d); let i = 0, lp = 0;
      for (let n = 0; n < ch.length; n++) { const y = buf[i]; lp = lp * 0.4 + y * 0.6; buf[i] = ch[n] + lp * fb; wet[n] += y; i = (i + 1) % d; }
    }
    for (let n = 0; n < ch.length; n++) ch[n] = ch[n] * 0.8 + wet[n] * 0.12;
  }
  writeWav(tr, file, { peak: 0.85, fade: 1.2 });
  return { beats: grid, bpm };
}
