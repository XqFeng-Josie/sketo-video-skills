// Synthesised mechanism sound, no samples. Every sound is placed on a mechanical event from the
// render page (a flap landing, a letter pressed, a prism detent, a plate striking), so the density of
// the clatter follows the number of flaps actually falling.
//   flap   : the falling half-flap slapping the stop: a 3-4 ms broadband tick (edge), a short damped
//            plastic body mode (1.1-1.9 kHz) and a faint housing knock (~230 Hz)
//   motor  : the stepper under a running column: a quiet buzz at the step rate with harmonics
//   press  : a plastic tab pushed into felt: a soft, low, muffled tock
//   detent : a prism locking into its 120-degree stop: a dull knock
//   clank  : an enamel-on-steel plate hitting the board: a knock plus inharmonic ring
export const SR = 48000;
import { rng } from '../assets/mechanics.mjs';

const lp = (x, a) => { let y = 0; for (let i = 0; i < x.length; i++) { y += a * (x[i] - y); x[i] = y; } return x; };
const hp = (x, a) => { let y = 0, px = 0; for (let i = 0; i < x.length; i++) { const v = x[i]; y = a * (y + v - px); px = v; x[i] = y; } return x; };

export function voice(kind, r) {
  const n = (s) => new Float32Array(Math.round(s * SR));
  const nz = (len) => { const x = n(len); for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1; return x; };
  let x;
  if (kind === 'flap') {
    x = n(0.05); const tick = hp(nz(0.006), 0.6), f1 = 1100 + r() * 800, f2 = f1 * (2.3 + r() * 0.3), fk = 210 + r() * 50;
    for (let i = 0; i < x.length; i++) {
      const t = i / SR;
      x[i] = (i < tick.length ? tick[i] * Math.exp(-t / 0.0012) * 0.9 : 0)
        + Math.sin(2 * Math.PI * f1 * t) * Math.exp(-t / 0.0035) * 0.45
        + Math.sin(2 * Math.PI * f2 * t) * Math.exp(-t / 0.0018) * 0.18
        + Math.sin(2 * Math.PI * fk * t) * Math.exp(-t / 0.012) * 0.16;
    }
  } else if (kind === 'press') {
    x = lp(nz(0.07), 0.08); const f = 320 + r() * 80;
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (x[i] * 2.2 + Math.sin(2 * Math.PI * f * t) * 0.5) * Math.exp(-t / 0.012) * Math.min(1, t / 0.0015); }
  } else if (kind === 'detent') {
    x = lp(nz(0.09), 0.12); const f = 150 + r() * 30;
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (x[i] * 1.5 + Math.sin(2 * Math.PI * f * t) * 0.7) * Math.exp(-t / 0.02); }
  } else if (kind === 'clank') {
    x = n(0.6); const k = lp(nz(0.02), 0.3), base = 520 + r() * 60, parts = [1, 2.76, 5.4, 8.93];
    for (let i = 0; i < x.length; i++) { const t = i / SR; let v = i < k.length ? k[i] * 1.4 * Math.exp(-t / 0.004) : 0; parts.forEach((p, j) => { v += Math.sin(2 * Math.PI * base * p * t + j) * Math.exp(-t / (0.16 / (1 + j))) * (0.32 / (1 + j)); }); x[i] = v; }
  } else if (kind === 'pull') {
    // a plastic tab drawn out of the felt: a short dry scrape, higher and softer than the press
    x = hp(nz(0.045), 0.35); const f = 900 + r() * 300;
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (x[i] * 0.7 + Math.sin(2 * Math.PI * f * t) * 0.15) * Math.exp(-t / 0.012) * Math.min(1, t / 0.004); }
  } else if (kind === 'lift') {
    // a drop plate pushed back up to its catch: a light latch click and a short steel tick
    x = n(0.12); const k = hp(nz(0.01), 0.5), base = 1400 + r() * 200;
    for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = (i < k.length ? k[i] * Math.exp(-t / 0.002) * 0.8 : 0) + Math.sin(2 * Math.PI * base * t) * Math.exp(-t / 0.03) * 0.25; }
  } else x = n(0.01);
  return x;
}

// events: [{ t, kind, pan (-1..1), v, dur }]; returns { L, R } Float32Arrays
export function mix(events, seconds, { seed = 5, room = true } = {}) {
  const N = Math.round(seconds * SR), L = new Float32Array(N), R = new Float32Array(N), r = rng(seed);
  const put = (x, t, pan = 0, v = 1) => { const s0 = Math.round(t * SR), gl = Math.cos((pan + 1) * Math.PI / 4) * v, gr = Math.sin((pan + 1) * Math.PI / 4) * v; for (let j = 0; j < x.length; j++) { const k = s0 + j; if (k >= 0 && k < N) { L[k] += x[j] * gl; R[k] += x[j] * gr; } } };
  // motor bed under split-flap clatter: density of flaps in a 120 ms window drives a stepper buzz
  const flaps = events.filter((e) => e.kind === 'flap');
  if (flaps.length) {
    const win = 0.12, dens = new Float32Array(Math.ceil(seconds / 0.01));
    // the motor runs from the flap's release (a fall before it lands) until a little after
    for (const e of flaps) for (let k = Math.max(0, Math.floor((e.t - 0.05) / 0.01)); k < Math.min(dens.length, Math.ceil((e.t + win) / 0.01)); k++) dens[k] += 1;
    let ph = 0, env = 0; const mx = Math.max(1, ...dens);
    for (let i = 0; i < N; i++) {
      const d = dens[Math.min(dens.length - 1, Math.floor(i / SR / 0.01))] / mx; env += (Math.sqrt(d) - env) * 0.0008;
      ph += 2 * Math.PI * 96 / SR; const v = (Math.sin(ph) * 0.5 + Math.sin(ph * 2) * 0.3 + Math.sin(ph * 5) * 0.12 + (r() - 0.5) * 0.25) * env * 0.035;
      L[i] += v; R[i] += v;
    }
  }
  // a lone flap (a countdown tick, the last cells of a ripple) is heard close and clear; a full board's
  // clatter sums many quieter ones. Each flap's level follows how many fall around it.
  const ft = flaps.map((e) => e.t); let lo = 0, hi = 0;
  const near = flaps.map((e) => { while (ft[lo] < e.t - 0.15) lo++; while (hi < ft.length && ft[hi] <= e.t + 0.15) hi++; return hi - lo; });
  flaps.forEach((e, i) => { e.g = Math.min(3.2, Math.max(0.7, Math.sqrt(12 / Math.max(1, near[i])))); });
  for (const e of events) {
    if (e.kind === 'motor') { const n = Math.round(e.dur * SR), s0 = Math.round(e.t * SR); let ph = 0; for (let j = 0; j < n; j++) { const k = s0 + j; if (k >= N) break; const u = j / n, env = Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 0.5; ph += 2 * Math.PI * (70 + 40 * Math.sin(Math.PI * u)) / SR; const v = (Math.sin(ph) * 0.6 + Math.sin(ph * 3) * 0.2 + (r() - 0.5) * 0.15) * env * 0.12 * e.v; L[k] += v; R[k] += v; } continue; }
    put(voice(e.kind, r), e.t, e.pan ?? 0, (e.v ?? 1) * (e.kind === 'flap' ? 0.5 * (e.g ?? 1) : 1));
  }
  if (room) { let b = 0, c = 0; for (let i = 0; i < N; i++) { b += 0.03 * ((r() - 0.5) - b); c += 0.3 * (b - c); L[i] += c * 0.02; R[i] += c * 0.02; } }
  // soft limiter
  let pk = 0; for (let i = 0; i < N; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = pk > 0 ? 0.9 / pk : 1; for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * g * 1.6) / Math.tanh(1.6) * 0.9; R[i] = Math.tanh(R[i] * g * 1.6) / Math.tanh(1.6) * 0.9; }
  return { L, R };
}
export function wav({ L, R }) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22);
  b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[i])) * 32767), 46 + i * 4); }
  return b;
}

// the hall's air under everything, at a fixed low level: added after the mechanism is levelled, so
// levelling a sparse film (a countdown's single ticks) never turns the room into hiss
export function roomTone(seconds, { seed = 9 } = {}) {
  const N = Math.round(seconds * SR), L = new Float32Array(N), R = new Float32Array(N), r = rng(seed);
  let b = 0, c = 0, b2 = 0, c2 = 0;
  for (let i = 0; i < N; i++) { b += 0.03 * ((r() - 0.5) - b); c += 0.3 * (b - c); b2 += 0.03 * ((r() - 0.5) - b2); c2 += 0.3 * (b2 - c2); L[i] = c * 0.03; R[i] = c2 * 0.03; }
  return { L, R };
}
