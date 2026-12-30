// Paper sounds made here, from noise and filters (no samples, no network): a pencil's scratch that
// follows each stroke, a felt highlighter's hush, a page lifting and settling, a paper flag peeled
// on, a card sliding, a rubber stamp. Plus the mix: narration clips and the user's music under it.
export const SR = 44100;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A biquad band-pass / low-pass, RBJ cookbook, run in place.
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
const noise = (n, r) => { const a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = r() * 2 - 1; return a; };

/** One sound event as a mono buffer. */
export function eventSound(ev, seed = 1) {
  const r = rng(seed), dur = Math.max(0.05, ev.t1 - ev.t0), n = Math.round((ev.kind === "turn" ? dur + 0.5 : ev.kind === "stamp" ? 0.5 : dur + 0.08) * SR);
  let x = noise(n, r);
  if (ev.kind === "write" || ev.kind === "tick") {
    // graphite on paper: bright, grainy, in bursts that follow the strokes (about 7 a second)
    biquad(x, "bp", ev.tool === "pen" ? 5200 : 3400, 0.9); biquad(x, "hp", 1400);
    const rate = 5 + r() * 4; let phase = r();
    for (let i = 0; i < n; i++) {
      const t = i / SR; phase += rate / SR * (0.7 + 0.6 * Math.sin(t * 2.3 + seed));
      const stroke = Math.max(0, Math.sin(phase * Math.PI * 2)) ** 0.6;
      const grain = 0.65 + 0.35 * (r() < 0.02 ? 1.8 : 1);
      const env = Math.min(1, t / 0.03, (dur - t) / 0.05 + 0.02);
      x[i] *= (ev.tool === "pen" ? 0.12 : 0.22) * stroke * grain * Math.max(0, env);
    }
  } else if (ev.kind === "felt") {
    biquad(x, "lp", 2600); biquad(x, "hp", 300);
    for (let i = 0; i < n; i++) { const t = i / SR, env = Math.min(1, t / 0.06, Math.max(0, (dur - t) / 0.08)); x[i] *= 0.14 * env * (0.85 + 0.15 * Math.sin(t * 31)); }
  } else if (ev.kind === "turn") {
    // the page lifts (a rising rustle with small crinkles) and settles (a soft low flop)
    const lo = noise(n, r); biquad(lo, "lp", 420); biquad(lo, "hp", 90);
    biquad(x, "bp", 2200, 0.5);
    for (let i = 0; i < n; i++) {
      const t = i / SR, u = t / dur;
      const swell = u < 1 ? Math.sin(Math.PI * Math.min(1, u)) ** 1.5 : 0;
      const crinkle = r() < 0.0009 * (0.3 + swell) ? 6 : 1;
      const flop = Math.exp(-Math.max(0, t - dur * 0.88) * 9) * (t > dur * 0.88 ? 1 : 0);
      x[i] = x[i] * 0.3 * swell * crinkle + lo[i] * 0.9 * flop;
    }
  } else if (ev.kind === "tab" || ev.kind === "slide") {
    biquad(x, "bp", ev.kind === "tab" ? 2800 : 1500, 0.6);
    for (let i = 0; i < n; i++) { const t = i / SR, u = t / dur; x[i] *= 0.16 * Math.sin(Math.PI * Math.min(1, u)) * (ev.kind === "tab" && u > 0.85 ? 2 : 1); }
  } else if (ev.kind === "stamp") {
    const body = new Float32Array(n);
    for (let i = 0; i < n; i++) { const t = i / SR; body[i] = Math.sin(2 * Math.PI * (95 - 30 * t) * t) * Math.exp(-t * 18) * 0.7; }
    biquad(x, "bp", 1800, 0.8);
    for (let i = 0; i < n; i++) { const t = i / SR; x[i] = x[i] * 0.5 * Math.exp(-t * 60) + body[i]; }
  }
  return x;
}

/** Mix events into a stereo track of `duration` seconds. Returns { L, R }. */
export function foleyTrack(sounds, duration) {
  const n = Math.ceil(duration * SR), L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(99);
  // a very quiet room: keeps the silence between sounds from sounding dead
  const room = noise(n, r); biquad(room, "lp", 900); biquad(room, "hp", 60);
  for (let i = 0; i < n; i++) { L[i] += room[i] * 0.004; R[i] += room[i] * 0.004; }
  sounds.forEach((ev, k) => {
    const x = eventSound(ev, k * 7919 + 13), at = Math.round(Math.max(0, ev.t0) * SR), pan = ev.kind === "turn" ? 0 : (rng(k)() - 0.5) * 0.4;
    for (let i = 0; i < x.length && at + i < n; i++) { L[at + i] += x[i] * (1 - pan); R[at + i] += x[i] * (1 + pan); }
  });
  return { L, R };
}

/** Add a mono clip (narration) at t, or a stereo bed (music) with fades, ducked under the voice. */
export function addClip(track, mono, t, gain = 1) { const at = Math.round(t * SR); for (let i = 0; i < mono.length && at + i < track.L.length; i++) { track.L[at + i] += mono[i] * gain; track.R[at + i] += mono[i] * gain; } }
export function addBed(track, { L: bl, R: br }, { gain = 0.25, duck = [], fadeIn = 1, fadeOut = 2.5 } = {}) {
  const n = track.L.length, dur = n / SR;
  for (let i = 0; i < n; i++) {
    const t = i / SR, j = i % bl.length;
    let g = gain * Math.min(1, t / fadeIn, (dur - t) / fadeOut);
    for (const [a, b] of duck) if (t > a - 0.3 && t < b + 0.4) { g *= 0.35; break; }
    track.L[i] += bl[j] * g; track.R[i] += br[j] * g;
  }
}

export function wavBytes({ L, R }, gain = 1) {
  const n = L.length, buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(L[i] * gain * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(R[i] * gain * 32767))), 46 + i * 4);
  }
  return buf;
}
export const peak = ({ L, R }) => { let p = 0; for (let i = 0; i < L.length; i++) p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); return p; };
