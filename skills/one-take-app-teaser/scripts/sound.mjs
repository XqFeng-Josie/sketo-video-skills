// The film's sound, made from the film's own camera: air that rises and falls with the speed of the
// picture and leans to the side it moves, over a short composed bed with a low note on every cut.
import { SR, addBeat, track, writeWav } from "./synth.mjs";
import { apply, edgeFlow, inv, matrix, shotAt } from "./camera.mjs";

const hz = (m) => 440 * 2 ** ((m - 69) / 12), TAU = 2 * Math.PI;
const BEDS = {
  pluck: { drums: 0.33, step: 0.25, figure: [0, 2, 1, 3, 2, 4, 1, 3], roots: [38, 38, 43, 47, 45, 38], chords: [[62, 66, 69, 74, 78], [62, 67, 71, 74, 79], [59, 66, 71, 74, 78], [61, 64, 69, 73, 76], [62, 66, 69, 74, 78]] },
  pulse: { drums: 0.26, step: 0.25, figure: [0, 0, 2, 0, 1, 0, 3, 2], roots: [45, 41, 48, 43, 45], chords: [[57, 60, 64, 69, 72], [57, 60, 65, 69, 72], [55, 60, 64, 67, 72], [55, 59, 62, 67, 71]] },
  drive: { drums: 0.5, step: 0.25, figure: [0, 3, 1, 4, 2, 3, 0, 4], roots: [40, 36, 43, 38, 40], chords: [[64, 67, 71, 76, 79], [64, 67, 72, 76, 79], [62, 67, 71, 74, 79], [62, 66, 69, 74, 78]] },
  still: { drums: 0, step: 1, figure: [2, 4, 3, 1], roots: [41, 38, 46, 36, 41], chords: [[65, 69, 72, 76, 81], [65, 69, 74, 77, 81], [65, 70, 74, 77, 82], [64, 67, 72, 76, 79]] },
};

/** How fast the picture moves and to which side, frame by frame (shares of the frame width). */
export function motion(st) {
  const flow = [], side = [];
  for (let f = 0; f < st.N - 1; f++) { const k = shotAt(st, f); flow.push(edgeFlow(st, f, k) / st.W); const p = apply(inv(matrix(st, f, k)), st.W / 2, st.H / 2), q = apply(matrix(st, f + 1, k), ...p); side.push((q[0] - st.W / 2) / st.W); }
  return { flow, side };
}

/** Writes the built-in bed plus air. `music: false` in the spec writes the air alone. */
export function compose(st, { bed, cuts, stop, out, air = 1, music = true, seconds }) {
  const B = BEDS[bed], tr = track(seconds), { flow, side } = motion(st), top = Math.max(...flow, 1e-9), at = (a, t) => { const x = Math.min(a.length - 1.001, Math.max(0, t * st.fps)), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); };
  let s = 7; const noise = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1, lo = [0, 0], bd = [0, 0]; let amp = 0;
  for (let i = 0; i < tr.N; i++) {
    const t = i / SR, v = at(flow, t) / top; amp += (v ** 1.5 - amp) * 0.0006; const w = 2 * Math.sin((Math.PI * (220 + 1700 * v)) / SR), pan = Math.max(-0.6, Math.min(0.6, -at(side, t) * 30));
    for (const c of [0, 1]) { lo[c] += w * bd[c]; const hi = noise() - lo[c] - 0.9 * bd[c]; bd[c] += w * hi; (c ? tr.R : tr.L)[i] += bd[c] * amp * 0.2 * air * (1 + (c ? pan : -pan)); }
  }
  if (music) {
    const pluck = (t, m, g, len = 1.1, pan = 0) => { const f = hz(m); tr.add(t, (x) => (Math.sin(TAU * f * x) * Math.exp(-x * 4.2) + 0.28 * Math.sin(TAU * f * 3.98 * x) * Math.exp(-x * 22) + 0.1 * Math.sin(TAU * f * 9.1 * x) * Math.exp(-x * 60)) * Math.min(1, x * 900), len, g, pan); };
    const blip = (t, m, g, len = 0.32, pan = 0) => { const f = hz(m); tr.add(t, (x) => (Math.sin(TAU * f * x) + 0.4 * Math.sin(TAU * f * 3 * x) * Math.exp(-x * 30)) * Math.exp(-x * 13) * Math.min(1, x * 900), len, g, pan); };
    const pad = (t, m, g, len, pan = 0) => { const f = hz(m); tr.add(t, (x) => (Math.sin(TAU * f * x) + 0.5 * Math.sin(TAU * f * 1.003 * x) + 0.2 * Math.sin(TAU * f * 2 * x)) * Math.min(1, x / 0.7) * Math.min(1, Math.max(0, (len - x) / 0.9)), len, g, pan); };
    const low = (t, m, g, len = 1.6) => { const f = hz(m); tr.add(t, (x) => (Math.sin(TAU * f * x) + 0.35 * Math.sin(2 * TAU * f * x)) * Math.exp(-x * 2.6) * Math.min(1, x * 300), len, g); };
    const hit = { pluck, pulse: blip, drive: pluck, still: pluck }[bed], marks = [0, ...cuts], chord = (t) => B.chords[(marks.filter((c) => c <= t + 1e-6).length - 1) % B.chords.length];
    for (let t = 0, n = 0; t < stop - 1e-6; t += B.step, n++) { const ch = chord(t); hit(t, ch[B.figure[n % B.figure.length]], (n % 4 === 0 ? 0.26 : 0.15) * (bed === "still" ? 1.1 : 1), bed === "pulse" ? 0.32 : 1.1, n % 2 ? 0.25 : -0.25); }
    if (bed === "still") marks.forEach((t, i) => { const len = (marks[i + 1] ?? seconds) - t + 0.8; for (const [j, m] of B.chords[i % B.chords.length].slice(0, 3).entries()) pad(t, m - 12, 0.07, Math.min(len, seconds - t), (j - 1) * 0.3); });
    if (B.drums) { const beats = []; for (let t = cuts[0] ?? 0; t < stop - 1e-6; t += 0.5) beats.push(t); const d = track(seconds); addBeat(d, beats); for (let i = 0; i < tr.N; i++) { tr.L[i] += d.L[i] * B.drums; tr.R[i] += d.R[i] * B.drums; } }
    low(0, B.roots[0], 0.4); cuts.forEach((t, i) => low(t, B.roots[(i + 1) % B.roots.length], 0.5));
    const end = B.chords[0], r = B.roots[0]; for (const [i, m] of [r + 24, end[2], end[3], end[4], r + 43].entries()) pluck(stop + i * 0.03, m, 0.22, 2.4, (i % 2 ? 1 : -1) * 0.2); low(stop, r, 0.5, 2.2);
  }
  writeWav(tr, out, { peak: 0.8, fade: 0.9 });
}
