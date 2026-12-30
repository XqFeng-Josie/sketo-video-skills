// The film's sound, composed in code on the film's own beats: five pieces of music, and a small dry noise for
// everything that happens in the picture (air rushing past, a landing, paper). No samples and no loops. With the
// user's own song the music stays out and only the noises are laid over it, quietly.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { analyze, decode } from "./beat.mjs";

export const SR = 48000;
export const TRACKS = {
  house: { framesPerBeat: 14, about: "Dry house at 129 bpm: a tight kick, claps, an off-beat bass and short clipped chords. Quick and clean; the default." },
  broken: { framesPerBeat: 14, about: "Swung two-step at 129 bpm: warm electric piano, a round sub bass and a kick that skips. Relaxed but moving." },
  mallets: { framesPerBeat: 16, about: "Marimba and vibraphone patterns at 112 bpm with woodblocks, handclaps and a plucked bass. No drum kit; light and curious." },
  march: { framesPerBeat: 15, about: "Big toms, stomps, claps and brass-like stabs at 120 bpm. For bold posters, sport and big type." },
  drift: { framesPerBeat: 20, about: "Slow and wide at 90 bpm: long pads, soft piano notes and a quiet pulse. For photography and calm work." },
  none: { framesPerBeat: 14, about: "No music, only the noises of what happens in the picture." },
};

// ---- the bench: notes, seeded noise, filters
const { sin, exp, tanh, min, max, abs, floor, ceil, round, PI } = Math, TAU = PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (v, a, z) => min(z, max(a, v)), dB = (v) => 10 ** (v / 20);
const seed = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };
const noise = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; };
const make = (d, fn) => { const x = new Float32Array(ceil(d * SR)); for (let i = 0; i < x.length; i++) x[i] = fn(i / SR, i); return x; };
const hiss = (n, d, g = 1.7) => make(d, () => n() * g);
const shape = (x, fn) => { for (let i = 0; i < x.length; i++) x[i] *= fn(i / SR); return x; };
const add = (x, y, g = 1, at = 0) => { const o = round(at * SR); for (let i = 0, z = min(y.length, x.length - o); i < z; i++) x[i + o] += y[i] * g; return x; };
/** A sine whose pitch moves: `f` and `env` are functions of time. */
const bend = (d, f, env) => { let p = 0; return make(d, (t) => { p += (TAU * f(t)) / SR; return sin(p) * env(t); }); };
/** Second-order "low" or "high" pass, in place. */
function eq(x, kind, f) {
  const w = (TAU * min(f, SR * 0.45)) / SR, c = Math.cos(w), al = sin(w) / Math.SQRT2, a0 = 1 + al, a1 = (-2 * c) / a0, a2 = (1 - al) / a0, b1 = (kind === "low" ? 1 - c : -(1 + c)) / a0, b0 = abs(b1) / 2; let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b0 * v - a2 * y; x[i] = y; }
  return x;
}
const band = (x, lo, hi) => eq(eq(x, "high", lo), "low", hi);
/** A filter whose corner moves with time (`cut` in Hz); in place. */
function move(x, cut, q = 0.8, kind = "low") {
  let a = 0, b = 0, g = 0, k = 1 / q, d = 0; for (let i = 0; i < x.length; i++) { if (i % 16 === 0) { g = Math.tan((PI * clamp(cut(i / SR), 20, 18000)) / SR); d = 1 / (1 + g * (g + k)); } const h = (x[i] - (g + k) * a - b) * d, m = g * h + a; a = g * h + m; const l = g * m + b; b = g * m + l; x[i] = kind === "low" ? l : m * k; }
  return x;
}
/** Saw waves come from tables with only the overtones that fit under 18 kHz, so high notes stay clean. */
const tables = []; function saw(x, f, g, ph = 0, pure = false) {
  const k = pure ? 0 : clamp(floor(Math.log2(18000 / f)), 0, 9); if (!tables[k]) { const T = (tables[k] = new Float32Array(2049)); for (let h = 1; h <= 2 ** k; h++) for (let i = 0; i <= 2048; i++) T[i] += (sin((TAU * h * i) / 2048) / h) * 0.55; }
  const T = tables[k], st = (f * 2048) / SR; let p = (((ph % 1) + 1) % 1) * 2048; for (let i = 0; i < x.length; i++) { const j = p | 0; x[i] += (T[j] + (T[j + 1] - T[j]) * (p - j)) * g; p += st; if (p >= 2048) p -= 2048; } return x;
}
/** Adds a plain sine, read from the same tables. */
const sine = (x, f, g) => saw(x, f, g / 0.55, 0, true);
/** One sound for both ears, swaying a little between them: `depth` deep, `f` times a second, the right ear `lag` behind. */
const sway = (x, depth, f, lag) => [0, lag].map((ph) => shape(x.slice(), (t) => 1 + depth * sin(TAU * f * t + ph)));

// ---- drums. Every voice takes a noise source first, seeded by its own name and settings.
const V = {
  kick(n, lo = 47, hi = 165, d = 0.3, dull = 0) { const x = bend(d + 0.12, (t) => lo + (hi - lo) * exp(-t / 0.028), (t) => exp(-t / (d * 0.42))); add(x, shape(eq(hiss(n, 0.03), "low", 4200), (t) => exp(-t / 0.0035)), 0.35); for (let i = 0; i < x.length; i++) x[i] = tanh(x[i] * 1.7); return dull ? eq(x, "low", dull) : x; },
  clap(n, take = 0, spread = 1) { const o = [0, 0.011 + 0.002 * take, 0.021 + 0.0015 * take].map((v) => v * spread), last = 0.028 * spread; return band(shape(hiss(n, 0.28), (t) => { let e = 0; for (const s of o) if (t >= s) e += exp(-(t - s) / 0.0045); return e * 0.5 + (t >= last ? exp(-(t - last) / 0.055) : 0); }), 900, 5200 - 300 * take); },
  hat(n, d = 0.03) { return eq(eq(shape(hiss(n, d * 6), (t) => exp(-t / d) * 0.55), "high", 7600), "high", 7600); },
  shaker(n, d = 0.09) { return shape(band(hiss(n, d), 5000, 10500), (t) => sin(PI * min(1, t / d)) ** 2 * 0.4); },
  // a tambourine: a few small brass discs, each with its own pitch, and the skin's short rattle
  jingle(n) { const f = [5230, 6410, 7280, 8860, 10170].map((x) => x * (1 + 0.01 * n())); return add(make(0.16, (t) => { let y = 0; for (const x of f) y += sin(TAU * x * t); return y * 0.09 * exp(-t / 0.03) * (0.6 + 0.4 * sin(TAU * 61 * t)); }), shape(band(hiss(n, 0.12), 5200, 11000), (t) => exp(-t / 0.02)), 0.5); },
  rim(n, f = 1750) { return make(0.06, (t) => (sin(TAU * f * t) + 0.6 * sin(TAU * f * 1.52 * t)) * exp(-t / 0.009) * 0.6); },
  snare(n, take = 0) { const x = band(shape(hiss(n, 0.24), (t) => exp(-t / 0.05)), 700, 6200); add(x, bend(0.18, (t) => 182 + 90 * exp(-t / 0.012), (t) => exp(-t / 0.035)), 0.55); return add(x, V.rim(n, 1500 + take * 60), 0.5); },
  tom(n, f, d = 0.34, skin = 0.3) { const x = bend(d * 2, (t) => f * (1 + 0.55 * exp(-t / 0.03)), (t) => exp(-t / (d * 0.5))); add(x, bend(d, (t) => f * 1.59, (t) => exp(-t / (d * 0.14))), 0.28); return add(x, shape(band(hiss(n, 0.08), 300, 3200), (t) => exp(-t / 0.012)), skin); },
  // many boots on a wooden floor: one low body, and leather landing a few milliseconds apart on each side
  stomp(n) { const low = bend(0.4, (t) => 52 + 60 * exp(-t / 0.03), (t) => exp(-t / 0.095)); return [0, 1].map((c) => { const x = low.slice(); for (let i = 0; i < 5; i++) add(x, shape(band(hiss(n, 0.12), 110, 900 + i * 260), (t) => exp(-t / 0.022)), 0.42, i ? 0.004 * i + 0.003 * (n() + 1) : 0); return x; }); },
  crowd(n, take = 0) { return [0, 1].map((c) => add(add(V.clap(n, take, 1.1), V.clap(n, take + 1, 1.5), 0.6), V.clap(n, take, 0.6), 0.4)); },
  heel(n) { return add(bend(0.2, (t) => 62 + 34 * exp(-t / 0.02), (t) => exp(-t / 0.05)), shape(band(hiss(n, 0.05), 140, 900), (t) => exp(-t / 0.009)), 0.4); },
  block(n, f = 880, v = 1) { return add(make(0.14, (t) => (sin(TAU * f * t) * exp(-t / 0.024) + 0.45 * sin(TAU * f * 1.51 * t) * exp(-t / 0.013) + 0.2 * v * sin(TAU * f * 2.6 * t) * exp(-t / 0.006)) * min(1, t / 0.0004)), shape(band(hiss(n, 0.02), 900, 5200), (t) => exp(-t / 0.002)), 0.3 * v); },
  // ---- pitched
  bass(n, m, d = 0.2, cut = 520) { const f = hz(m), x = new Float32Array(ceil((d + 0.06) * SR)); saw(x, f, 0.5); saw(x, f * 1.004, 0.5, 0.16); eq(x, "low", cut); for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] = tanh((x[i] + sin(TAU * f * t)) * min(1, t / 0.004) * (t < d ? 1 : exp(-(t - d) / 0.012)) * exp(-t / 0.5) * 1.1) * 0.8; } return x; },
  // a sine pushed until its second and third overtones speak, so it survives on a phone
  sub(n, m, d, from = m) { const f0 = hz(from), f1 = hz(m); let p = 0; return make(d + 0.12, (t) => { p += (TAU * (f1 + (f0 - f1) * exp(-t / 0.03))) / SR; const e = min(1, t / 0.005) * (t < d ? 1 : exp(-(t - d) / 0.025)) * (0.35 + 0.65 * exp(-t / 0.5)); return (tanh(sin(p) * 1.7 * e + 0.22 * e) - tanh(0.22 * e)) * 0.95 + 0.14 * sin(2 * p) * e * exp(-t / 0.12); }); },
  upright(n, m, d = 0.5) { const f = hz(m), H = [1, 2, 3, 4, 5, 6, 7].map((h) => [h, (sin(h * PI * 0.22) / h) * 1.35, 0.62 / (1 + 0.55 * (h - 1))]); const x = make(d + 0.1, (t) => { let y = 0; const p = TAU * f * (t - 0.0012 * exp(-t / 0.02)); for (const [h, a, tau] of H) y += a * sin(p * h) * exp(-t / tau); return y * min(1, t / 0.003) * (t < d ? 1 : exp(-(t - d) / 0.03)); }); return add(x, shape(band(hiss(n, 0.05), 120, 1100), (t) => exp(-t / 0.008)), 0.22); },
  stab(n, ms, d = 0.17, cut = 2400) { return [-0.0035, 0.0035].map((dt, c) => { const x = new Float32Array(ceil(d * 4 * SR)); ms.forEach((m, i) => { saw(x, hz(m) * (1 + dt), 1, (i + c * 2) / TAU); sine(x, hz(m + 12), 0.35); }); return shape(eq(x, "low", cut), (t) => min(1, t / 0.002) * exp(-t / d) * 0.3); }); },
  pluck(n, m, d = 0.22, b = 2.2) { const w = TAU * hz(m); return make(d * 4, (t) => (sin(w * t + b * exp(-t / 0.03) * sin(w * 4 * t)) + 0.3 * sin(w * 2 * t) * exp(-t / 0.08)) * min(1, t / 0.0015) * exp(-t / d) * 0.5); },
  pad(n, ms, d, cut = 1100, a = 0.35, r = 0.25) { return [-1, 1].map((s, c) => { const x = new Float32Array(ceil(d * SR)); ms.forEach((m, i) => { saw(x, hz(m) * (1 + s * 0.003), 0.8, (i * 1.3 + c) / TAU); saw(x, hz(m) * (1 - s * 0.0012), 0.35, (i * 2.1 + c * 3) / TAU); sine(x, hz(m), 0.6); }); eq(x, "high", 110); return shape(move(x, (t) => cut * (0.8 + 0.2 * sin(TAU * 0.13 * t + s) + 0.25 * min(1, t / d)), 0.7), (t) => min(1, t / a) * clamp((d - t) / r, 0, 1) * 0.13); }); },
  // electric piano: a struck bar (two sines, one bending the other) and a short bright tine; the two sides sway
  keys(n, m, d, v = 0.7) { const w = TAU * hz(m), ring = 1.5 * 2 ** ((60 - m) / 26); return sway(eq(eq(make(d + 0.3, (t) => { const e = min(1, t / 0.0015) * exp(-t / ring) * (t < d ? 1 : exp(-(t - d) / 0.07)); return (sin(w * 1.0004 * t + v * 1.5 * exp(-t / 0.4) * sin(w * t)) + 0.3 * sin(w * t + (t < 0.4 ? 0.5 * v * exp(-t / 0.07) * sin(14 * w * t) : 0))) * e * 0.34; }), "low", 3600), "high", 120), 0.2, 4.3, PI); },
  organ(n, m, d = 0.1) { const w = TAU * hz(m); return eq(make(d + 0.08, (t) => (sin(w * t) + 0.6 * sin(2 * w * t) + 0.35 * sin(3 * w * t) + 0.12 * sin(4 * w * t)) * min(1, t / 0.003) * (t < d ? 1 : exp(-(t - d) / 0.02)) * 0.3), "low", 3000); },
  marimba(n, m, v = 0.8) { const w = TAU * hz(m), r = 0.3 * 2 ** ((60 - m) / 20); return add(make(min(1.4, r * 4.5), (t) => (sin(w * t) * exp(-t / r) + 0.26 * v * sin(3.93 * w * t) * exp(-t / (r * 0.2)) + 0.07 * v * sin(9.2 * w * t) * exp(-t / 0.014)) * min(1, t / 0.0007) * 0.55), shape(eq(hiss(n, 0.03), "low", 1700), (t) => exp(-t / 0.004)), 0.16 * v); },
  vibes(n, m, d = 1.6, v = 0.6) { const w = TAU * hz(m); return sway(make(d + 0.3, (t) => (sin(w * t) * exp(-t / 1.5) + 0.2 * v * sin(3.99 * w * t) * exp(-t / 0.35) + (t < 0.4 ? 0.05 * v * sin(9.9 * w * t) * exp(-t / 0.05) : 0)) * min(1, t / 0.0012) * (t < d ? 1 : exp(-(t - d) / 0.08)) * 0.42), 0.24, 4.7, 1.2); },
  // felt piano: ten slightly stretched overtones, soft hammer, two strings a hair apart
  piano(n, m, v = 0.6, d = 2.2) {
    const f = hz(m), r = 1.5 * 2 ** ((60 - m) / 24), P = []; for (let h = 1; h <= 10 && f * h < 9000; h++) P.push([h * Math.sqrt(1 + 0.0004 * h * h), (sin(h * PI * 0.13) / (h * sin(PI * 0.13))) * exp(-(h - 1) * (0.62 - 0.3 * v)), r / (1 + 0.42 * (h - 1))]);
    const knock = add(shape(eq(hiss(n, 0.06), "low", 900), (t) => exp(-t / 0.007)), bend(0.06, () => 96, (t) => exp(-t / 0.014)), 0.6);
    return [0.99985, 1.00025].map((u) => { const x = new Float32Array(ceil(d * SR)); for (const [h, a, tau] of P) { const w = TAU * f * h * u, k = 2 * Math.cos(w / SR), q = exp(-1 / (tau * SR)); let y1 = 0, y2 = -sin(w / SR), e = a * 0.42; for (let i = 0, z = min(x.length, tau * 8 * SR); i < z; i++) { x[i] += y1 * e; const y = k * y1 - y2; y2 = y1; y1 = y; e *= q; } } return add(shape(x, (t) => min(1, t / 0.002) * clamp((d - t) / 0.2, 0, 1)), knock, 0.1); });
  },
  // brass out of saws: each note scoops up into pitch and the tone opens a moment after the attack
  brass(n, ms, d, top = 2600, a = 0.012) { return [-1, 1].map((s, c) => { const L = d + 0.2, x = new Float32Array(ceil(L * SR)); ms.forEach((m, i) => { for (const [u, g] of [[1 + s * 0.0035, 0.8], [1 - s * 0.0021, 0.5]]) saw(x, hz(m) * u, g, (i * 1.7 + c) / TAU); }); return shape(move(eq(x, "high", 70), (t) => 320 + top * min(1, t / (a * 2)) * (0.42 + 0.58 * exp(-t / 0.16)) * (t < d ? 1 : exp(-(t - d) / 0.05)), 0.9), (t) => min(1, t / a) * (0.7 + 0.3 * exp(-t / 0.2)) * (t < d ? 1 : exp(-(t - d) / 0.045)) * 0.2); }); },
  // ---- what the picture sounds like
  boom(n, d = 1.4) { return bend(d, (t) => 38 + 70 * exp(-t / 0.05), (t) => exp(-t / (d * 0.26)) * min(1, t / 0.001)); },
  click(n, f = 2600, d = 0.004) { return add(make(0.05, (t) => sin(TAU * f * t) * exp(-t / d) * 0.7), shape(eq(hiss(n, 0.02), "high", 3000), (t) => exp(-t / 0.002)), 0.35); },
  key(n, take = 0) { const f = 1750 + 300 * n(), g = 195 + 25 * n(), x = make(0.06, (t) => 0.35 * sin(TAU * f * t) * exp(-t / 0.005) + 0.5 * sin(TAU * g * t) * exp(-t / 0.012)); add(x, shape(band(hiss(n, 0.04), 1800, 7000), (t) => exp(-t / 0.004)), 0.5); return add(x, shape(band(hiss(n, 0.02), 2500, 6000), (t) => exp(-t / 0.0025)), 0.12, 0.034); },
  enter(n) { const x = make(0.2, (t) => 0.8 * sin(TAU * 148 * t) * exp(-t / 0.024) + 0.3 * sin(TAU * 1240 * t) * exp(-t / 0.007)); add(x, shape(band(hiss(n, 0.08), 500, 5200), (t) => exp(-t / 0.009)), 0.75); return add(x, shape(band(hiss(n, 0.05), 1500, 6000), (t) => exp(-t / 0.005)), 0.35, 0.062); },
  // two curtains, 45 ms apart, in a small metal body whose pitch goes up with every picture
  shutter(n, step = 0) { const u = 2 ** (step / 12), x = shape(band(hiss(n, 0.13), 1300 * u, min(8000, 6200 * u)), (t) => exp(-t / 0.006) + (t > 0.045 ? 0.7 * exp(-(t - 0.045) / 0.008) : 0)); add(x, make(0.05, (t) => sin(TAU * 1180 * u * t) * exp(-t / 0.006)), 0.32); return add(x, make(0.05, (t) => sin(TAU * 1480 * u * t) * exp(-t / 0.005)), 0.22, 0.045); },
  pop(n, f = 420, up = 2.4, d = 0.07) { return add(bend(d * 1.2, (t) => f * (1 + (up - 1) * min(1, t / d)), (t) => sin(PI * min(1, t / d)) ** 0.6 * 0.7), shape(band(hiss(n, 0.012), 900, 4200), (t) => exp(-t / 0.002)), 0.3); },
  slap(n, take = 0) { const x = shape(band(hiss(n, 0.18), 350 + take * 40, 3800 - take * 350), (t) => exp(-t / (0.011 + 0.0015 * take))); add(x, bend(0.16, (t) => 62 + (140 + take * 9) * exp(-t / 0.05), (t) => exp(-t / 0.03)), 0.55); return add(x, shape(band(hiss(n, 0.05), 1800, 6500), (t) => sin(PI * min(1, t / 0.05)) * 0.5), 0.3, 0.05); },
  stamp(n, m = 36, light = 0) { const f = hz(m), x = light ? new Float32Array(ceil(0.24 * SR)) : bend(0.34, (t) => f + 145 * exp(-t / 0.024), (t) => exp(-t / 0.1)); for (let i = 0; i < x.length; i++) x[i] = tanh(x[i] * 1.6) * 0.9; add(x, shape(band(hiss(n, 0.22), 250, 2600), (t) => exp(-t / 0.018)), light ? 0.62 : 0.72); return add(x, bend(0.1, (t) => 210 + 120 * exp(-t / 0.01), (t) => exp(-t / 0.02)), 0.4); },
  // a pencil tick: the point touches, a short stroke down, a longer one up
  tick(n) { const x = shape(band(hiss(n, 0.15), 2400, 7600), (t) => 0.9 * exp(-t / 0.0045) + 0.45 * exp(-(((t - 0.02) / 0.012) ** 2)) + 0.8 * exp(-(((t - 0.076) / 0.026) ** 2))); return add(x, make(0.04, (t) => sin(TAU * 620 * t) * exp(-t / 0.006)), 0.4); },
  land(n, f = 1046) { const x = V.block(n, f, 0.8); return add(add(new Float32Array(ceil(0.16 * SR)), x, 0.9), bend(0.14, (t) => 92 + 70 * exp(-t / 0.012), (t) => exp(-t / 0.03)), 0.7); },
  /** Air: noise in a band that slides from `lo` to `hi`, loudest at `peak` of the way. */
  air(n, d, lo, hi, peak = 0.6, q = 1.1) { return [0, 1].map(() => shape(eq(move(hiss(n, d), (t) => lo * (hi / lo) ** (t / d), q, "band"), "low", 9000), (t) => { const u = min(1, t / d), c = lo * (hi / lo) ** u; return (u < peak ? (u / peak) ** 2 : ((1 - u) / (1 - peak)) ** 1.4) * (1200 / c) ** 0.3; })); },
  /** Many small things in a row: tiles laid, cards riffled, a wheel turning. `rate` per second, eased from `r0` to `r1`; `f` picks each one's pitch. */
  grains(n, d, r0, r1, lo, hi, len = 0.012, body = 0) { const out = [0, 1].map(() => new Float32Array(ceil((d + 0.1) * SR))); for (let t = 0, i = 0; t < d; i++) { const u = t / d, f = lo * (hi / lo) ** clamp(u + 0.16 * n(), 0, 1), g = (0.7 + 0.3 * n()) * min(1, 4 * (1 - u) + 0.25), p = 0.5 + 0.38 * n(), x = shape(band(hiss(n, len * 3), f * 0.6, min(9000, f * 1.9)), (s) => exp(-s / (len * 0.35))); if (body) add(x, make(len * 3, (s) => sin(TAU * f * 0.5 * s) * exp(-s / (len * 0.8))), body); add(out[0], x, g * (1 - p) * 1.4, t); add(out[1], x, g * p * 1.4, t); t += (1 / (r0 + (r1 - r0) * u)) * (1 + 0.18 * n()); } return out; },
};

// ---- five tunes. A chord is its bass note and the notes above it. Full and groove sections go round A, C and B, so
// neighbours never share a progression; `pedal` carries a build, `turn` the last beat before a change, `hold` a held
// section, `rest` the wait before the last chord. `part` writes one section; `stab`, `pluck` and `end` are the tune's
// own instruments, which the picture's events borrow, so a big word or a hop is in key with the bar it falls in.
const ch = (r, ...n) => ({ r, n }), up = (ms, k) => ms.map((m) => m + k), pick = (l, i) => l[((i % l.length) + l.length) % l.length];
/** Steps of a sixteenth inside a bar that starts at `b`, the off ones late by `swing` beats. */
const step = (b, s, swing = 0) => b + s / 4 + (s % 2 ? swing : 0);

const TUNES = {
  house: {
    per: 2, first: 1, level: { kick: 0.5, drum: 1.7, bass: 0.72, music: 1.75, fx: 1.15, wet: 0.95 }, room: { d: 1.5, tau: 0.255, lo: 260, hi: 6800 }, duck: 0.62,
    A: [ch(36, 58, 63, 67, 74), ch(32, 55, 60, 63, 70), ch(29, 56, 60, 63, 67), ch(31, 53, 58, 62, 65)], B: [ch(29, 56, 60, 63, 67), ch(31, 58, 62, 65, 67), ch(32, 55, 60, 63, 70), ch(34, 56, 60, 65, 72)], C: [ch(32, 55, 60, 63, 70), ch(31, 55, 58, 63, 70), ch(29, 56, 60, 63, 67), ch(36, 58, 63, 67, 70)],
    pedal: ch(36, 58, 63, 67, 74), turn: ch(31, 59, 62, 65, 71), hold: ch(36, 60, 67, 70, 74), rest: ch(32, 60, 63, 67, 70), last: ch(36, 55, 60, 63, 67, 74),
    stab: (M, ms, b, g, cut = 2600, d = 0.13) => M.on("music", M.v("stab", up(ms, 12), d, round(cut)), b, g, 0, 0.38), pluck: (M, m, b, g, pan = 0) => M.on("music", M.v("pluck", m, 0.2, 1.8), b, g, pan, 0.5),
    part(M, s) {
      const { on, v } = M, stab = (c, b, g, cut, d) => this.stab(M, c.n, b, g, cut, d), kick = (b, g = 1) => M.kick(v("kick"), b, 0.95 * g, g), hat = (b, g = 0.5, d = 0.03) => on("drum", v("hat", d), b, g, 0.18), clap = (b, g = 0.6, i = 0) => on("drum", v("clap", i % 4), b, g, 0, 0.12);
      if (!s.energy) { on("music", v("pad", s.chord.n, s.sec + 0.1, 1350, s.last ? 0.06 : 0.05), s.from, 0.26, 0, 0.6); const m = s.last ? [79, 74, 72] : [75, 79, 82]; if (s.len >= 3) m.forEach((x, i) => on("music", v("pluck", x, 0.3, 1.6), s.from + 1 + i / 2, 0.27, 0.2 * (i - 1), 0.7)); if (s.len >= 5) on("music", v("pluck", 74, 0.35, 1.4), s.from + 3.5, 0.13, 0, 0.8); return; }
      for (let k = 0; k < s.len; k++) {
        const b = s.from + k, c = M.chord(b), odd = k % 2, bar = floor(k / 4);
        if (k === s.fill) { if (s.up) { kick(b, 0.7); [0, 0.5, 0.625, 0.75, 0.875].forEach((o, i) => i && clap(b + o, 0.16 + 0.08 * i, i)); stab(c, b, 0.4, 1800); } else { kick(b, 0.9); c.n.concat(up(c.n, -12)).slice(0, 8).sort((a, z) => z - a).forEach((m, i) => on("music", v("pluck", m + 12, 0.2, 2.2), b + i / 8, 0.36, i % 2 ? 0.35 : -0.35, 0.5)); } continue; }
        if (s.energy === 1 && (s.first || !s.up)) { // the opening: one chord, one kick and one bass note a beat, a little brighter each time
          kick(b); stab(c, b, s.first ? 0.6 : 0.45, 1500 + 420 * min(k, 6), 0.16); on("bass", v("bass", c.r, 0.3), b, 0.55); if (k) hat(b + 0.5); if (k > 1) for (const o of [0.25, 0.75]) on("drum", v("shaker"), b + o, 0.6, o < 0.5 ? -0.3 : 0.3); if (k % 4 === 3) clap(b, 0.45);
        } else if (s.energy === 1) { // the build: the same bass note under a kick heard through a wall, both opening up
          const u = k / max(1, s.len - 1); M.kick(v("kick", 47, 165, 0.3, round(190 + 240 * u)), b, 0.7, 0.5); for (const o of odd ? [0.5, 0.75] : [0.5]) on("bass", v("bass", c.r, 0.12, round(200 + 420 * u)), b + o, 0.5); for (let i = 0; i < 4; i++) hat(b + i / 4, 0.08 + 0.26 * u + (i === 2 ? 0.06 : 0), round((0.012 + 0.02 * u) * 1000) / 1000); if (odd) stab(c, b + 0.5, 0.16 + 0.12 * u, 900 + 900 * u);
        } else if (s.energy === 2 && s.take % 2 === 0) { // floating: a pad, a running line and the bass on the beat
          M.kick(v("kick", 47, 165, 0.3, 240), b, 0.8, 0.5); on("bass", v("bass", c.r, 0.32, 280), b, 0.5); hat(b + 0.5, 0.4, 0.035); if (odd) on("drum", v("rim", 1750), b, 0.32, 0.1, 0.2);
          if (k % 2 === 0) on("music", v("pad", up(c.n, 0), M.secs(b, min(2, s.to - b)) + 0.12, 1000, 0.09), b, 0.6, 0, 0.5); for (let i = 0; i < 4; i++) { const j = k * 4 + i, l = c.n.concat(up(c.n, 12)); on("music", v("pluck", l[[0, 2, 3, 5, 6, 5, 3, 1][j % 8]] + 12, 0.16, 1.4), b + i / 4, 0.18 + 0.01 * (j % 8), 0.55 * sin(j * 1.7), 0.5); }
        } else if (s.energy === 2) { // dry and hand-made: the bass in octaves, a wooden tick between
          kick(b, 0.85); if (odd) clap(b, 0.42, k); for (const o of [0, 0.5]) { on("bass", v("bass", c.r + (o ? 12 : 0), 0.09, 700), b + o, 0.55); on("drum", v("rim", 1500 + ((k * 2 + o * 2) % 3) * 260), b + o + 0.25, 0.28, o ? -0.5 : 0.5); } on("music", v("pluck", pick(up(c.n, 12), k * 3), 0.1, 3), b + 0.5, 0.36, odd ? 0.4 : -0.4, 0.3); stab(c, b + (odd ? 0.75 : 0.5), 0.22, 1700, 0.1);
        } else { // the full groove; the chords answer the bass in three different ways
          const w = s.take % 3, late = k % 4 === 3 && bar % 2; kick(b); if (late) kick(b + 0.75, 0.6); if (odd) clap(b, 0.62, k); hat(b + 0.5, k % 4 === 3 ? 0.42 : 0.55, k % 4 === 3 ? 0.075 : 0.035); for (const o of [0.25, 0.75]) on("drum", v("shaker"), b + o + 0.02, 0.55, -0.3);
          for (const [o, i, d] of odd ? [[0.25, 12, 0.1], [0.5, 0, 0.16], [0.75, 7, 0.1]] : [[0, 0, 0.18], [0.75, w === 1 ? 7 : 0, 0.12]]) on("bass", v("bass", c.r + i, d), b + o, 0.62);
          for (const [o, g] of [[[[0.5, 1]], [[0, 0.7], [0.75, 0.95]]], [[[0.25, 0.8], [0.75, 1]], [[0.5, 1]]], [[[0.5, 0.9], [0.75, 0.6]], [[0.25, 0.9], [0.75, 0.9]]]][w][odd]) stab(c, b + o, 0.42 * g, 2600 + 250 * bar, 0.12);
          if (k % 4 === 0) stab(c, b, 0.6, 3600, 0.24); if (w || bar) for (let i = 0; i < 4; i++) if ((k * 4 + i) % 3 !== 2) on("music", v("pluck", pick(up(c.n, 24), k * 4 + i + w), 0.1, 2), b + i / 4, 0.1, 0.6 * sin(i * 2 + k), 0.4);
        }
      }
    },
    end(M, b) { const { on, v } = M, c = this.last; M.kick(v("kick"), b, 0.8, 0.5); on("bass", v("sub", c.r, 0.9), b, 0.5, 0, 0.1, 1); on("music", v("stab", c.n.slice(0, 5), 0.34, 2200), b, 0.4, 0, 0.6, 1); [0, 1, 2, 3, 4].forEach((i) => on("music", v("pluck", c.n[i] + 12, 0.75, 0.9), b + i * 0.03, 0.2, 0.18 * (i - 2), 0.7, 1)); },
  },

  broken: {
    per: 2, level: { kick: 0.62, drum: 1.5, bass: 0.64, music: 1.15, fx: 1.1, wet: 0.9 }, room: { d: 1.5, tau: 0.27, lo: 240, hi: 5600 }, duck: 0.4, swing: 0.045, push: 1.4,
    A: [ch(38, 53, 57, 60, 64), ch(34, 53, 57, 60, 62), ch(31, 53, 58, 62, 69), ch(33, 55, 59, 62, 64)], B: [ch(31, 53, 58, 62, 69), ch(36, 52, 58, 62, 69), ch(29, 52, 57, 60, 67), ch(34, 50, 57, 60, 65)], C: [ch(34, 53, 57, 60, 62), ch(33, 52, 55, 60, 67), ch(31, 53, 58, 62, 65), ch(36, 53, 58, 62, 67)],
    pedal: ch(33, 55, 60, 62, 67), turn: ch(33, 55, 61, 64, 69), hold: ch(34, 57, 60, 62, 65), rest: ch(31, 53, 58, 62, 69), last: ch(38, 53, 57, 60, 64, 69),
    stab: (M, ms, b, g, cut, d = 0.2) => ms.forEach((m, i) => M.on("music", M.v("keys", m + 12, d, 0.95), b + i * 0.006, g * 0.62, 0.12 * (i - 1.5), 0.35)), pluck: (M, m, b, g, pan = 0) => M.on("music", M.v("keys", m, 0.35, 0.9), b, g * 1.05, pan, 0.5),
    part(M, s) {
      const { on, v } = M, sw = this.swing, comp = (c, b, d, g, vel = 0.7) => c.n.forEach((m, i) => on("music", v("keys", m, round(M.secs(b, d) * 50) / 50, vel), b + i * 0.007, g * (i === 3 ? 0.36 : 0.32), 0.14 * (i - 1.5), 0.28)), snare = (b, g, i = 0) => { on("drum", v("snare", i % 4), b, g, 0, 0.12); if (g > 0.3) on("drum", v("clap", i % 4), b, g * 0.55, 0.05, 0.2); }, hat = (b, g, d = 0.022) => on("drum", v("hat", d), b, g, 0.22), kick = (b, g = 1) => M.kick(v("kick", 49, 140, 0.24), b, 0.95 * g, g);
      if (!s.energy) { comp(s.chord, s.from, s.len, 0.72, 0.5); on("bass", v("sub", s.chord.r, min(1.2, s.sec)), s.from, 0.3); if (s.len >= 4) { this.pluck(M, 77, s.from + 1.75, 0.24, 0.2); this.pluck(M, 74, step(s.from, 9, sw), 0.24, -0.1); this.pluck(M, 72, s.from + 3, 0.2, 0.1); } if (!s.last) for (let k = 1; k < s.len; k++) on("drum", v("rim", 1650), step(s.from, k * 4 - 2), 0.14, 0.3, 0.4); return; }
      for (let bar = 0; bar * 4 < s.len; bar++) {
        const B = s.from + bar * 4, w = bar + s.n, q = (i) => step(B, i, sw), full = s.energy === 3, stop = s.fill >= 0 ? s.from + s.fill : s.to, dr = (b, fn) => b < stop - 1e-6 && fn(b), light = s.energy === 1, rise = s.up && !s.first ? (bar * 4 + 2) / s.len : 0;
        // the electric piano leans on the chord that is coming, a sixteenth or two early
        for (const [i, d, g] of pick(light ? [[[0, 1.5, 1], [7, 1.2, 0.8]], [[0, 1.2, 0.95], [6, 0.4, 0.6], [11, 0.8, 0.8]]] : [[[0, 1.1, 1], [7, 0.7, 0.9], [13, 0.35, 0.75]], [[0, 0.3, 0.9], [3, 0.35, 0.7], [7, 1.2, 1]], [[2, 0.35, 0.85], [7, 1, 1], [14, 0.35, 0.8]]], w)) dr(q(i), (b) => comp(M.chord(b + 0.3), b, d, (full ? 1.05 : light ? 0.78 : 0.95) * g, full ? 0.8 : 0.62));
        if (light) for (const [i, d] of [[0, 1.4], [8, 1.2]]) dr(q(i), (b) => on("bass", v("sub", M.chord(b).r, round(M.secs(b, d) * 50) / 50), b, 0.3));
        else for (const [i, n, d, g] of pick([[[0, 0, 0.7, 1], [3, 12, 0.16, 0.6], [7, 0, 0.6, 0.95], [11, 7, 0.2, 0.7], [14, 0, 0.3, 0.8]], [[0, 0, 0.45, 1], [6, 12, 0.16, 0.6], [7, 0, 0.75, 1], [13, 7, 0.22, 0.75], [15, 12, 0.14, 0.55]]], w)) dr(q(i), (b) => { const r = M.chord(b + 0.3).r; on("bass", v("sub", r + n, round(M.secs(b, d) * 50) / 50, i === 7 ? r + 5 : r + n), b, 0.6 * g); });
        if (light) { for (const i of [0, 8]) dr(q(i), (b) => M.kick(v("kick", 49, 140, 0.24, rise ? 420 : 900), b, 0.62, 0.6)); for (const i of [4, 12]) dr(q(i), (b) => on("drum", v("rim", 1600), b, 0.4, 0.1, 0.3)); for (const i of [2, 6, 10, 14, 15]) dr(q(i), (b) => hat(b, 0.26 + 0.2 * rise)); continue; }
        for (const i of pick([[0, 10], [0, 7, 10], [0, 3, 10, 15]], w)) dr(q(i), (b) => kick(b, i % 2 ? 0.7 : 1)); for (const i of [4, 12]) dr(q(i), (b) => (full ? snare(b, 0.62, bar + i) : (on("drum", v("rim", 1600), b, 0.5, 0, 0.25), on("drum", v("clap", bar % 4), b, 0.24, 0, 0.3))));
        for (const [i, g] of [[2, 0.5], [3, 0.16], [6, 0.46], [7, 0.2], [10, 0.5], [11, 0.17], [14, 0.46], [15, 0.24]]) dr(q(i), (b) => hat(b, g * (full ? 1 : 0.75), full && i === 14 && bar % 2 ? 0.08 : i % 2 ? 0.014 : 0.024)); for (let i = 0; i < 16; i++) dr(q(i), (b) => on("drum", v("shaker"), b, i % 4 === 2 ? 0.34 : 0.17, -0.35));
        if (full) { for (const i of [9, 15]) dr(q(i), (b) => on("drum", v("snare", 2), b, 0.12, -0.1)); for (const [i, n] of pick([[[9, 2], [10, 3], [13, 1], [14, 2]], [[2, 3], [3, 2], [6, 3], [9, 1]], [[5, 1], [6, 2], [9, 3], [10, 2]]], w)) dr(q(i), (b) => on("music", v("organ", M.chord(b + 0.3).n[n] + 12, 0.09), b, 0.2, i % 2 ? 0.3 : -0.25, 0.55)); }
      }
      if (s.fill >= 0) { const b = s.from + s.fill, c = M.chord(b); comp(c, b, 0.3, 0.8, 0.9); if (s.up) { kick(b, 0.8); [2, 3].forEach((i, j) => snare(step(b, i, sw), 0.2 + 0.18 * j, i)); on("drum", v("snare", 1), b + 0.625, 0.2); on("bass", v("sub", c.r + 12, 0.1), step(b, 2), 0.4); on("bass", v("sub", c.r + 7, 0.1), step(b, 3, sw), 0.4); } else { kick(b, 0.9); [3, 2, 1, 0].forEach((n, i) => this.pluck(M, c.n[n] + 12, step(b, i, sw), 0.3, 0.3 - 0.2 * i)); } }
    },
    end(M, b) { const { on, v } = M, c = this.last; M.kick(v("kick", 49, 140, 0.24), b, 0.7, 0.4); on("bass", v("sub", c.r, 1.1), b, 0.45, 0, 0, 1); c.n.forEach((m, i) => on("music", v("keys", m, 2.4, 0.65), b + i * 0.045, 0.36, 0.14 * (i - 2), 0.5, 1)); on("music", v("keys", 76, 2, 0.8), b + 0.5, 0.16, 0.2, 0.7, 1); },
  },

  mallets: {
    per: 4, level: { kick: 0.8, drum: 2.2, bass: 0.72, music: 0.76, fx: 0.95, wet: 0.9 }, room: { d: 1.2, tau: 0.21, lo: 220, hi: 6200 }, duck: 0.12,
    A: [ch(31, 55, 59, 62, 64, 69), ch(40, 55, 59, 62, 64, 71), ch(36, 55, 59, 62, 64, 69), ch(38, 57, 59, 62, 64, 69)], B: [ch(40, 55, 59, 62, 64, 69), ch(35, 54, 59, 62, 66, 69), ch(36, 55, 59, 62, 64, 71), ch(38, 54, 57, 62, 66, 69)], C: [ch(33, 55, 60, 64, 67, 71), ch(35, 55, 59, 62, 67, 71), ch(36, 55, 59, 62, 64, 67), ch(38, 55, 57, 62, 67, 69)],
    pedal: ch(38, 57, 59, 62, 64, 69), turn: ch(38, 54, 57, 62, 66, 69), hold: ch(36, 59, 62, 64, 66), rest: ch(36, 55, 59, 62, 66), last: ch(31, 55, 59, 62, 69, 71),
    stab: (M, ms, b, g) => ms.slice(0, 4).forEach((m, i) => { M.on("music", M.v("marimba", m + 12, 1), b, g * 0.6, 0.2 * (i - 1.5), 0.25); if (i % 2) M.on("music", M.v("vibes", m + 12, 0.5), b, g * 0.4, 0.1, 0.4); }), pluck: (M, m, b, g, pan = 0) => M.on("music", M.v("marimba", m, 1), b, g * 1.3, pan, 0.4),
    part(M, s) {
      const { on, v } = M, mar = (m, b, g, pan) => on("music", v("marimba", m, g > 0.5 ? 0.95 : 0.65), b, g, pan, 0.2), vib = (m, b, d, g) => on("music", v("vibes", m, round(M.secs(b, d) * 20) / 20), b, g, 0.1, 0.45), block = (f, b, g, pan = 0.3) => on("drum", v("block", f), b, g, pan, 0.25);
      if (!s.energy) { s.chord.n.forEach((m, i) => on("music", v("vibes", m, min(3, s.sec), 0.4), s.from + i * 0.05, 0.25, 0.16 * (i - 1.5), 0.6)); if (s.len >= 3) [[1.5, 74], [2, 78], [3, 76]].forEach(([o, m]) => o < s.len - 0.5 && mar(m, s.from + o, 0.26, 0.2)); if (!s.last) for (let k = 1; k < s.len; k++) block(k % 2 ? 740 : 988, s.from + k, 0.16); return; }
      const full = s.energy === 3, light = s.energy === 1, stop = s.fill >= 0 ? s.from + s.fill : s.to;
      for (let bar = 0; bar * 4 < s.len; bar++) for (let i = 0; i < 16; i++) {
        const b = step(s.from + bar * 4, i), w = bar + s.n; if (b >= stop - 1e-6) break; const c = M.chord(b), n = c.n, u = (b - s.from) / s.len, hum = 0.92 + 0.08 * sin(i * 2.3 + bar);
        // two players share the sixteenths: one plays threes against the four, the other fills the gaps; they swap octaves every bar
        const p1 = pick([[0, 3, 6, 8, 11, 14], [0, 3, 5, 8, 10, 13], [0, 2, 5, 8, 11, 13]], w).indexOf(i), p2 = pick([[2, 5, 7, 10, 13, 15], [2, 6, 7, 11, 12, 15], [3, 6, 7, 10, 14, 15]], w).indexOf(i);
        if (p1 >= 0) mar(pick(n, [0, 2, 3, 1, 4, 2][p1]) + (light ? (!s.first && s.up ? 0 : 12) : w % 2 ? 12 : 0), b, (i ? 0.52 : 0.68) * hum * (light ? 0.95 : 1), -0.32); if (p2 >= 0 && !(light && s.first && bar === 0)) mar(pick(n, [3, 4, 1, 2, 4, 3][p2] + bar) + (light || w % 2 ? 0 : 12), b, (light ? 0.26 + 0.2 * u : w % 2 ? 0.42 : 0.34) * hum, 0.32);
        if (i % 4 === 2) block(i % 8 === 2 ? 988 : 740, b, light ? 0.3 : 0.38); if (!light && [3, 7, 10, 15].includes(i)) block(1318, b, 0.13, -0.4); if (!light) on("drum", v("shaker", i % 4 === 2 ? 0.09 : 0.06), b, (i % 4 === 2 ? 0.46 : 0.2) * (full ? 1 : 0.7), -0.3);
        if (i === 0 || (!light && i === 8)) M.kick(v("heel"), b, light ? 0.6 : 0.95, light ? 0.3 : 0.8);
        for (const [j, k, d, g] of light ? [[0, 0, 1.2, 0.8]] : pick([[[0, 0, 0.9, 1], [6, 7, 0.4, 0.75], [8, 0, 0.6, 0.9], [11, 12, 0.3, 0.6], [14, 7, 0.4, 0.75]], [[0, 0, 0.6, 1], [3, 0, 0.5, 0.75], [6, 12, 0.4, 0.75], [10, 7, 0.7, 0.9], [14, 12, 0.3, 0.6]]], w)) if (j === i) on("bass", v("upright", c.r + k, round(M.secs(b, d) * 20) / 20), b, 0.6 * g);
        if (!light && pick(full ? [[4, 7, 12], [4, 12, 14, 15], [4, 10, 12]] : [[4, 12], [4, 11, 12]], w).includes(i)) on("drum", v("crowd", i % 3), b, (i % 8 === 4 ? 0.4 : 0.22) * (full ? 1.15 : 0.75), 0, 0.2);
        if (full) { const m = pick([[[0, 4, 2], [6, 2, 1], [10, 3, 1.5]], [[2, 3, 1], [6, 4, 1.5], [12, 1, 1]], [[0, 2, 1.5], [7, 4, 1], [11, 3, 1.25]]], w).find((x) => x[0] === i); if (m) vib(n[m[1]] + 12, b, m[2], 0.33); if (i % 8 === 0) mar(n[0] - 12, b, 0.62, -0.1); }
      }
      if (s.fill >= 0) { const b = s.from + s.fill, c = M.chord(b); if (s.up) { [0, 1, 2, 3].forEach((i) => mar(pick(c.n, i) + 12, step(b, i), 0.36 + 0.09 * i, 0.2 * (i - 1.5))); [0.5, 0.75, 0.875].forEach((o, i) => block([740, 988, 1318][i], b + o, 0.3 + 0.1 * i)); on("drum", v("crowd", 1), b + 0.75, 0.3, 0, 0.2); on("bass", v("upright", c.r, 0.4), b, 0.55); } else { [4, 3, 2, 1, 0].forEach((n, i) => mar(c.n[n] + 12, b + i * 0.125, 0.5 - 0.05 * i, 0.3 - 0.15 * i)); on("bass", v("upright", c.r, 0.6), b, 0.55); } }
    },
    end(M, b) { const { on, v } = M, c = this.last; on("bass", v("upright", c.r, 1.8), b, 0.8, 0, 0, 1); M.kick(v("heel"), b, 0.8, 0.2); c.n.forEach((m, i) => { on("music", v("marimba", m, 0.8), b + i * 0.05, 0.55, 0.2 * (i - 2), 0.4, 1); on("music", v("vibes", m, 2.6, 0.5), b + i * 0.05, 0.3, 0.1, 0.6, 1); }); on("music", v("vibes", 83, 2, 0.6), b + 0.75, 0.16, 0.2, 0.7, 1); on("drum", v("block", 988), b + 0.75, 0.16, 0.3, 0.4, 1); },
  },

  march: {
    per: 2, level: { kick: 0.82, drum: 0.95, bass: 1.35, music: 2.7, fx: 0.88, wet: 0.95 }, room: { d: 1.9, tau: 0.34, lo: 200, hi: 5200 }, duck: 0.35, push: 1.35,
    A: [ch(28, 52, 59, 64, 67), ch(31, 55, 59, 62, 67), ch(33, 52, 57, 61, 69), ch(36, 55, 60, 64, 67)], B: [ch(36, 55, 60, 64, 67), ch(38, 54, 57, 62, 69), ch(28, 55, 59, 64, 71), ch(35, 54, 59, 62, 66)], C: [ch(33, 52, 57, 60, 64), ch(36, 55, 60, 64, 67), ch(31, 55, 59, 62, 67), ch(38, 54, 57, 62, 69)],
    pedal: ch(28, 52, 59, 64, 71), turn: ch(35, 54, 59, 64, 66), hold: ch(28, 52, 59, 64), rest: ch(36, 52, 59, 62, 67), last: ch(28, 52, 59, 64, 71, 76),
    stab: (M, ms, b, g, cut = 2600, d = 0.16) => { M.on("music", M.v("brass", [ms[0] - 12, ...ms], d, round(cut)), b, g * 0.95, 0, 0.35); }, pluck: (M, m, b, g, pan = 0) => M.on("music", M.v("brass", [m - 12, m], 0.09, 2400, 0.006), b, g * 0.95, pan, 0.4),
    part(M, s) {
      const { on, v } = M, stomp = (b, g = 1) => M.kick(v("stomp"), b, 0.95 * g, g), claps = (b, g, i = 0) => on("drum", v("crowd", i % 3), b, g, 0, 0.25), tom = (k, b, g) => on("drum", v("tom", [82.4, 123.5, 164.8][k], [0.27, 0.22, 0.17][k], 0.55), b, g, [-0.12, 0.2, -0.35][k], 0.16), hit = (c, b, d, g, cut) => on("music", v("brass", c.n, round(M.secs(b, d) * 50) / 50, cut), b, g, 0, 0.3), low = (r, b, d, g, cut = 700) => on("bass", v("brass", [r, r + 12], round(M.secs(b, d) * 50) / 50, cut, 0.008), b, g);
      if (!s.energy) { on("music", v("pad", s.chord.n, s.sec + 0.1, 620, 0.35, 0.3), s.from, 0.3, 0, 0.5); if (!s.last) on("bass", v("sub", s.chord.r + 12, min(2, s.sec)), s.from, 0.14); for (let k = 0; k < s.len; k += 2) for (const [o, g] of [[0, 0.36], [0.5, 0.2]]) if (!s.last || k) tom(0, s.from + k + o, g * (s.last ? 0.7 : 1)); return; }
      const full = s.energy === 3, light = s.energy === 1, stop = s.fill >= 0 ? s.from + s.fill : s.to;
      for (let bar = 0; bar * 4 < s.len; bar++) for (let i = 0; i < 16; i++) {
        const b = step(s.from + bar * 4, i), w = bar + s.n; if (b >= stop - 1e-6) break; const c = M.chord(b), u = (b - s.from) / s.len;
        if (light) { if (i % 4 === 0) stomp(b, i % 8 ? 0.7 : 0.95); if (i === 12 || (i === 4 && !s.first)) claps(b, 0.45, bar); if ([6, 7, 14].includes(i)) tom(i === 7 ? 1 : 0, b, 0.36 + 0.2 * u); if (s.first ? i % 4 === 0 : i % 8 === 0) { low(c.r, b, 0.7, 0.62, 500 + 500 * u); if (s.first) hit(c, b, 0.22, 0.42, 1100 + 1100 * u); } if (s.up && !s.first && i % 2) tom(2, b, 0.1 + 0.16 * u); continue; }
        // toms run in sixteenths; the accents move from bar to bar and the rest is played soft
        const acc = pick([[0, 3, 6, 8, 11, 14], [0, 3, 6, 10, 12, 14], [0, 2, 6, 8, 11, 13]], w), a = acc.includes(i); tom(a ? (i % 8 === 0 ? 0 : i % 4 === 2 ? 1 : 0) : 2, b, a ? 0.42 : full ? 0.13 : 0.1); if (i % 8 === 0 || (full && i === 10)) stomp(b, i === 10 ? 0.7 : 1);
        if (i % 8 === 4) claps(b, full ? 1.05 : 0.8, bar); if (i % 4 === 2 || (full && i % 2 === 0)) on("drum", v("jingle"), b, i % 4 === 2 ? 0.42 : 0.2, 0.3, 0.15); if (full && i === 15 && bar % 2) claps(b, 0.3, 1);
        for (const [j, d] of full ? [[0, 0.6], [3, 0.4], [6, 0.35], [8, 0.6], [11, 0.4], [14, 0.35]] : [[0, 0.9], [6, 0.4], [8, 0.9], [14, 0.4]]) if (j === i) low(c.r + (j % 8 === 6 && w % 2 ? 7 : 0), b, d, full ? 0.72 : 0.62, full ? 950 : 700);
        if (full) { const m = pick([[[0, 0.5, 1], [3, 0.22, 0.8], [6, 0.9, 1], [14, 0.3, 0.8]], [[0, 0.22, 0.9], [2, 0.22, 0.8], [6, 0.5, 1], [8, 0.9, 1]], [[0, 0.9, 1], [6, 0.22, 0.8], [8, 0.22, 0.8], [11, 0.9, 1]]], w).find((x) => x[0] === i); if (m) hit(c, b, m[1], 0.5 * m[2], 4200 + 400 * (bar % 2)); if (i % 8 === 0 || i === 6) on("music", v("brass", [c.n[pick([[3, 2, 1], [2, 1, 3], [3, 1, 2]], w)[i === 6 ? 1 : i / 4]]], round(M.secs(b, i === 6 ? 0.45 : 1.4) * 50) / 50, 1500, 0.05), b, 0.4, 0.25, 0.55); }
        else if ([4, 7, 12].includes(i) && (w % 2 || i !== 7)) hit(c, b, 0.16, 0.34, 1700);
      }
      if (s.fill >= 0) { const b = s.from + s.fill, c = M.chord(b); hit(c, b, 0.3, 0.5, 2600); stomp(b, 0.9); low(c.r, b, 0.4, 0.6); (s.up ? [2, 3, 4, 5, 6, 7] : [2, 4, 6]).forEach((i, j) => tom(s.up ? 2 - floor(j / 2) : j === 2 ? 0 : 1, b + i / 8, 0.3 + 0.07 * j)); if (s.up) claps(b + 0.75, 0.4, 2); }
    },
    end(M, b) { const { on, v } = M, c = this.last; M.kick(v("stomp"), b, 1, 0.3); on("drum", v("tom", 82.4, 0.6), b, 0.6, 0, 0.3, 1); on("drum", v("crowd", 0), b, 0.5, 0, 0.4, 1); on("music", v("brass", [40, ...c.n], 0.85, 2400), b, 0.5, 0, 0.6, 1); on("music", v("pad", c.n.slice(0, 4), 2.4, 700, 0.02, 1.8), b, 0.5, 0, 0.5, 1); on("bass", v("sub", c.r + 12, 1), b, 0.13, 0, 0, 1); },
  },

  drift: {
    per: 4, level: { kick: 0.6, drum: 2.4, bass: 0.6, music: 0.78, fx: 0.75, wet: 0.7 }, room: { d: 3, tau: 0.62, lo: 200, hi: 4600 }, duck: 0.3, tape: 8200,
    A: [ch(29, 57, 60, 64, 67, 72), ch(40, 55, 60, 64, 67, 74), ch(38, 53, 57, 60, 67, 69), ch(34, 53, 57, 60, 62, 69)], B: [ch(31, 53, 58, 62, 65, 67), ch(33, 55, 60, 64, 67, 72), ch(34, 53, 57, 62, 65, 69), ch(36, 53, 58, 60, 65, 67)], C: [ch(34, 53, 57, 62, 65, 69), ch(33, 53, 57, 60, 65, 72), ch(31, 53, 58, 62, 65, 67), ch(36, 55, 58, 60, 65, 67)],
    pedal: ch(36, 53, 58, 60, 65, 67), turn: ch(36, 55, 58, 60, 64, 67), hold: ch(34, 57, 60, 62, 65), rest: ch(34, 53, 57, 60, 62), last: ch(29, 53, 57, 60, 67, 72),
    stab: (M, ms, b, g) => ms.slice(0, 5).forEach((m, i) => M.on("music", M.v("piano", m + (i > 2 ? 12 : 0), 0.75, 1.6), b + i * 0.012, g * 0.5, 0.16 * (i - 2), 0.45)), pluck: (M, m, b, g, pan = 0) => M.on("music", M.v("piano", m, 0.7, 1.4), b, g * 1.05, pan, 0.55),
    part(M, s) {
      const { on, v } = M, note = (m, b, g, pan = 0) => on("music", v("piano", m, g > 0.4 ? 0.65 : 0.45), b, g, pan, 0.42), full = s.energy === 3, light = s.energy === 1;
      for (let k = 0; k < s.len; k += 4) { const b = s.from + k, L = min(4, s.to - b), c = s.energy ? M.chord(b) : s.chord, held = s.energy ? L : k ? 0 : s.len; if (held) { on("music", v("pad", c.n, round((M.secs(b, held) + 0.5) * 20) / 20, full ? 1250 : light || !s.energy ? 720 : 950, k || !s.energy ? 0.4 : 0.12, 0.6), b, [0.42, 0.42, 0.62, 0.72][s.energy], 0, 0.35); if (full) on("music", v("pad", [c.n[2] + 12, c.n[4] + 12], round((M.secs(b, held) + 0.4) * 20) / 20, 1700, 0.5, 0.6), b, 0.3, 0, 0.6); } }
      if (!s.energy) { if (!s.last) on("bass", v("sub", s.chord.r, min(3, s.sec)), s.from, 0.3); [[0, 77], [1.5, 72], [2.5, 74]].forEach(([o, m], i) => o < s.len - 0.5 && note(m, s.from + o, 0.42 - 0.06 * i, 0.2 - 0.2 * i)); return; }
      for (let i = 0; i < s.len * 4; i++) {
        const b = step(s.from, i), k = i % 16, w = floor(i / 16) + s.n, c = M.chord(b), u = i / (s.len * 4), out = s.fill >= 0 && b >= s.from + s.fill;
        // the piano: broken chords, slow in the light parts, in sixteenths with gaps in the full ones
        const line = light ? [0, 3, 6, 10, 14] : full ? pick([[0, 2, 3, 5, 6, 8, 10, 11, 13, 14], [0, 1, 3, 4, 6, 8, 9, 11, 12, 14]], w) : pick([[0, 3, 4, 6, 10, 12, 14], [0, 2, 6, 7, 10, 12, 15]], w), j = line.indexOf(k); if (j >= 0) note(pick(c.n, pick([[0, 2, 4, 3, 1], [4, 2, 3, 1, 0], [1, 3, 4, 2, 4]], w)[j % 5]) + (j % 3 === 1 || full ? 12 : 0), b, (k ? 0.36 : 0.5) * (full ? 0.92 : 1), 0.4 * sin(i * 1.3)); if (k === 0) note(c.r + 12, b, 0.42, -0.1);
        if (k === 0 || (full && k === 10)) on("bass", v("sub", c.r < 33 ? c.r + 12 : c.r, round(M.secs(b, k ? 1.2 : 2.2) * 20) / 20), b, k ? 0.42 : 0.5);
        if (!out && (light ? k === 0 : full ? k % 4 === 0 : k % 8 === 0)) M.kick(v("kick", 43, 96, 0.26, 340), b, light ? 0.6 : 0.9, light ? 0.3 : 0.8); if (!light && !out && k % 4 === 2) on("drum", v("shaker", 0.12), b, full ? 0.4 : 0.26, -0.25, 0.2); if (!light && k % 8 === 4) { on("drum", v("rim", 1180), b, 0.24, 0.15, 0.6); if (full) on("drum", v("clap", 1), b, 0.24, 0, 0.6); } if (full && k % 2) on("drum", v("shaker", 0.07), b, 0.13, 0.3); if (out && s.up && i % 4 > 1) on("drum", v("shaker", 0.12), b, 0.2 + 0.2 * u, 0.2, 0.3);
      }
    },
    end(M, b) { const { on, v } = M, c = this.last; on("bass", v("sub", 41, 1.8), b, 0.4, 0, 0, 1); on("music", v("pad", c.n, 3.4, 850, 0.05, 2.6), b, 0.7, 0, 0.5, 1); [41, ...c.n].forEach((m, i) => on("music", v("piano", m, 0.6, 3.6), b + i * 0.035, 0.42, 0.14 * (i - 2.5), 0.55, 1)); on("music", v("piano", 79, 0.5, 3), b + 0.75, 0.24, 0.2, 0.7, 1); },
  },

  // the noises alone still want a note or two for hops and letters: one quiet, open chord on wood
  none: { per: 4, level: { kick: 0, drum: 1, bass: 0.6, music: 1, fx: 1.15, wet: 0.7 }, room: { d: 0.9, tau: 0.15, lo: 300, hi: 6000 }, duck: 0, push: 1.4, A: [ch(36, 60, 63, 67, 70)], stab: (M, ms, b, g) => ms.slice(0, 3).forEach((m, i) => M.on("music", M.v("marimba", m, 0.6), b, g * 0.75, 0.2 * (i - 1), 0.3)), pluck: (M, m, b, g, pan = 0) => M.on("music", M.v("block", round(hz(m)), 0.7), b, g * 1.3, pan, 0.4) },
};
for (const t of Object.values(TUNES)) for (const k of ["B", "C"]) t[k] ??= t.A;
for (const k of ["pedal", "turn", "hold", "rest"]) TUNES.none[k] = TUNES.none.A[0];

// ---- foley: one small, dry, tactile sound for everything that happens. `F.note` picks from the chord sounding at
// that beat, so tuned ones sit in the music; over the user's own song nobody knows the key, so there they are only wood.
const wave = (i, n) => { const k = i % (2 * n - 2); return k < n ? k : 2 * n - 2 - k; }, STEPS = [0, 2, 4, 7, 9, 12, 14, 16];
const FOLEY = {
  cut(F, e) { F.fx(F.v("shutter", STEPS[wave(e.i, 8)]), e.b, 0.9, (e.i % 2 ? -1 : 1) * 0.25, 0.12); if (F.energy(e.b) > 1) F.stab(e.b, 0.42, e.i, 1700 + 300 * wave(e.i, 6)); },
  word(F, e) { const run = e.gap < 0.45 || (F.music && !F.energy(e.b)), low = F.low(e.b); F.fx(F.v("stamp", F.root(e.b), low && !run ? 0 : 1), e.b, run ? 0.62 : 0.85, run ? 0.3 * (e.i % 2 ? 1 : -1) : 0, 0.1); F.stab(e.b, run ? 0.3 : 0.48, e.i, 2200); },
  key(F, e) { F.fx(F.v("key", e.i % 7), e.b, 0.42 + 0.1 * ((e.i * 5) % 3), -0.35 + 0.7 * ((e.i % 19) / 19), 0.04); },
  enter(F, e) { F.fx(F.v("enter"), e.b, 1, 0.1, 0.1); },
  pop(F, e) { F.fx(F.v("pop", round(hz(F.note(e.b, e.i) - 12)), 2, 0.06), e.b, 0.72, [-0.4, 0.3, -0.1, 0.45][e.i % 4], 0.25); },
  throw(F, e) { F.fx(F.v("slap", e.i % 4), e.b, e.gap < 0.45 ? 0.62 : 0.85, [-0.5, 0.3, -0.1, 0.5][e.i % 4], 0.08); },
  turn(F, e) { F.fx(F.v("air", F.secs(e.b, 0.5) + 0.08, 480, 3200, 0.6), e.b, 0.42, 0.5 - 0.25 * (e.i % 5)); F.fx(F.v("click", 1900, 0.006), e.b + 0.5, 0.6, 0.1, 0.15); },
  fly(F, e) { const d = F.secs(e.b, e.d), n = hz(F.note(e.b, 2)); F.fx(F.v("air", d + 0.03, 700, 3000, 0.55, 2.4), e.b, 0.5, -0.2, 0.15); if (!F.song) F.fx(F.v("pop", round(n / 2), 1.5, d), e.b, 0.09, 0.1, 0.4); },
  land(F, e) { F.fx(F.v("land", F.song ? 1046 : round(hz(F.note(e.b, 1) + 12))), e.b, 0.85, 0.1, 0.18); },
  tick(F, e) { F.fx(F.v("tick"), e.b, 1, -0.2, 0.08); },
  open(F, e) { F.fx(F.v("air", F.secs(e.b, e.d) + 0.05, 420, 4000, 0.86), e.b, 0.62, 0, 0.12); F.fx(F.v("slap", 1), e.b + e.d, 0.6, 0, 0.12); if (F.low(e.b + e.d)) F.fx(F.v("boom", 0.8), e.b + e.d, 0.42); },
  close(F, e) { const d = F.secs(e.b, e.d); F.fx(F.v("air", d + 0.04, 4200, 340, 0.3), e.b, 0.6, 0, 0.1); F.fx(F.v("pop", round(hz(F.note(e.b + e.d, 2))), 0.5, 0.09), e.b + max(0, e.d - 0.1), 0.5, 0, 0.25); },
  blocks(F, e) { F.fx(F.v("grains", F.secs(e.b, e.d), 34, 58, 700, 2300, 0.016, 0.7), e.b, 0.85, 0, 0.14); },
  run(F, e) { const d = F.secs(e.b, e.d); F.fx(F.v("air", d, 4200, 300, 0.12), e.b, 0.5, 0, 0.15); F.fx(F.v("grains", d * 0.94, 26, 9, 2400, 1000, 0.018, 0.12), e.b, 0.5, 0, 0.1); },
  hop(F, e) { if (F.song) F.fx(F.v("block", [760, 880, 820, 940][e.i % 4], 0.6), e.b, 0.7, e.i % 2 ? 0.2 : -0.2, 0.15); else { F.fx(F.v("click", 1500, 0.004), e.b, 0.28, 0, 0.1); F.pluck(F.note(e.b, e.i), e.b, 0.38, e.i % 2 ? 0.22 : -0.22); } },
  sweep(F, e) { const d = F.secs(e.b, e.d); F.fx(F.v("air", d + 0.04, 900, 3200, 0.55, 1.8), e.b, 0.42, -0.3, 0.08); F.fx(F.v("grains", d * 0.9, 60, 70, 900, 1500, 0.007), e.b, 0.3, 0.2); F.fx(F.v("click", 1300, 0.006), e.b + e.d, 0.4, 0.3, 0.1); },
  scroll(F, e) { const d = F.secs(e.b, e.d); F.fx(F.v("grains", d * 0.92, 32, 13, 1500, 1100, 0.009, 0.9), e.b, 0.75, 0.2, 0.06); F.fx(F.v("air", d, 900, 500, 0.3), e.b, 0.22); },
  letter(F, e) { F.fx(F.v("stamp", F.root(e.b), F.low(e.b) ? 0 : 1), e.b, 0.75, -0.3 + 0.15 * (e.i % 5), 0.12); if (F.song) F.fx(F.v("slap", e.i % 4), e.b, 0.4); else F.stab(e.b, 0.66, e.i, 1700 + 380 * min(e.i, 6)); },
  drop(F, e) { if (F.low(e.b)) F.booms.push(F.at(e.b)); if (!F.song) F.fx(F.v("boom", 1.2), e.b, 0.7); F.fx(F.v("stamp", F.root(e.b), 1), e.b, 0.85, 0, 0.2); F.fx(F.v("slap", 0), e.b, 0.5, -0.2, 0.2); F.fx(F.v("air", 0.55, 5200, 700, 0.04), e.b, 0.3, 0, 0.2); F.stab(e.b, 0.7, 1, 3600, 0.26); },
  end(F, e) { if (F.track === "none" || F.song) { F.fx(F.v("land", 880), e.b, 0.5, 0, 0.3); if (!F.song) F.fx(F.v("boom", 0.8), e.b, 0.3); } },
};
const LONG = { fly: 0.6, open: 0.75, close: 0.8, blocks: 0.9, run: 3, sweep: 0.9, scroll: 1 };

/** Turns the film's sections into musical ones: short neighbours at the same level join, long ones split every eight beats. */
function phrases(sections, stop) {
  const out = []; for (const x of [...sections].sort((a, b) => a.from - b.from)) {
    const from = max(0, x.from), to = min(stop, x.to), energy = clamp(round(x.energy) || 0, 0, 3), l = out.at(-1); if (!(to > from)) continue;
    if (l && l.energy === energy && (!energy || to - from < 4 || (l.to - l.from < 6 && to - l.from <= 9))) l.to = to; else out.push({ from, to, energy });
  }
  if (!out.length) out.push({ from: 0, to: stop, energy: 2 }); out[0].from = 0; out.at(-1).to = stop; out.forEach((s, i) => i && (out[i - 1].to = s.from));
  return out.flatMap((s) => { const l = []; while (s.energy && s.to - s.from >= 13) { l.push({ ...s, to: s.from + 8 }); s = { ...s, from: s.from + 8 }; } return [...l, s]; });
}

/** Places every note and noise on its own set of tracks. Nothing here is mixed yet. */
function score({ track, seconds, beatTime, beats, sections = [], events = [], song = false }) {
  let tune = Object.hasOwn(TUNES, track) ? TUNES[track] : null; if (!tune) throw new Error(`there is no track called "${track}": use ${Object.keys(TRACKS).join(", ")}`);
  if (song) tune = TUNES.none; const N = round(seconds * SR), bus = Object.fromEntries(["kick", "drum", "bass", "music", "fx", "send"].map((k) => [k, [new Float32Array(N), new Float32Array(N)]])), kicks = [], booms = [], memo = new Map(), music = !song && track !== "none";
  const last = beatTime(beats) - beatTime(beats - 1), at = (b) => (b > beats ? beatTime(beats) + (b - beats) * last : b < 0 ? beatTime(0) + b * last : beatTime(b)), secs = (b, d) => max(0.02, at(b + d) - at(b));
  // each voice is made once, from noise seeded by its own name, so no sound depends on what was made before it
  const v = (name, ...a) => { const k = name + JSON.stringify(a); let x = memo.get(k); if (!x) { x = V[name](noise(seed(k)), ...a); for (const c of Array.isArray(x) ? x : [x]) { const f = min(c.length, 240); for (let i = 0; i < f; i++) c[c.length - 1 - i] *= i / f; } memo.set(k, x); } return x; };
  const lay = (to, x, i0, gl, gr) => { const [xl, xr] = Array.isArray(x) ? x : [x, x], [L, R] = bus[to]; for (let i = max(0, -i0), z = min(xl.length, N - i0); i < z; i++) { L[i0 + i] += xl[i] * gl; R[i0 + i] += xr[i] * gr; } };
  const put = (to, x, b, g = 1, pan = 0, send = 0) => { const i0 = round(at(b) * SR), a = ((clamp(pan, -1, 1) + 1) * PI) / 4, l = Math.cos(a) * 1.4142 * g, r = sin(a) * 1.4142 * g; lay(to, x, i0, l, r); if (send) lay("send", x, i0, l * send, r * send); };

  // where the last chord goes: on the film's `end`, or on a bar line that leaves it room to ring
  const list = events.filter((e) => e && Number.isFinite(e.b) && e.b >= 0 && e.b < beats && Object.hasOwn(FOLEY, e.k)).sort((a, b) => a.b - b.b), lastFrom = sections.reduce((m, s) => max(m, s.from), 0), tail = min(4, max(1, floor(beats / 3)));
  const stop = list.findLast((e) => e.k === "end")?.b ?? [0, 1, 2].map((k) => beats - tail + k).find((b) => k4(b - lastFrom) && b <= beats - 2) ?? beats - tail, S = phrases(sections, max(stop, 0.5));
  let n = 0; S.forEach((s, i) => {
    const next = S[i + 1]?.energy ?? 0; Object.assign(s, { len: s.to - s.from, sec: secs(s.from, s.to - s.from), first: !i, last: i === S.length - 1, up: next > s.energy || (next === s.energy && !!next), n: s.energy > 1 ? n++ : 0, take: S.slice(0, i).filter((o) => o.energy === s.energy).length });
    s.fill = s.energy && s.len >= 4 && (next !== s.energy || s.len % 4 === 1 || s.len >= 8) ? ceil(s.len) - 1 : -1;
    s.per = s.energy === 1 && s.first ? (tune.first ?? tune.per) : tune.per; s.chord = s.last ? tune.rest : tune.hold; s.chords = !s.energy ? [s.chord] : s.energy === 1 ? (s.first ? tune.A : s.up ? [tune.pedal] : tune.B) : [tune.A, tune.C, tune.B][s.n % 3];
  });
  const where = (b) => S.findLast((s) => b >= s.from - 1e-6) ?? S[0], chord = (b) => { if (b >= stop && tune.last) return tune.last; const s = where(b), k = b - s.from + 1e-6; return s.fill >= 0 && k >= s.fill ? tune.turn : pick(s.chords, floor(k / s.per)); };
  let to = stop; const M = { v, secs, chord, on: (b0, x, b, g, pan, send, always) => { if (always || (b >= 0 && b < to - 1e-6)) put(b0, x, b, g, pan, send); }, kick: (x, b, g, duck = g) => { if (b < to - 1e-6 || b === stop) { put("kick", x, b, g); kicks.push([at(b), duck]); } } };
  if (music) {
    for (const s of S) { to = s.to; tune.part(M, s); }
    to = stop; for (const [i, s] of S.entries()) { const next = S[i + 1]; if (next?.energy > 1 && next.energy > s.energy && s.len >= 2) { const d = min(2, s.len / 2); put("fx", v("air", secs(s.to - d, d), 320, 5200, 0.94), s.to - d, 0.26, 0, 0.1); } if (next && next.energy < s.energy - 1) put("fx", v("air", 0.7, 3600, 260, 0.08), next.from, 0.24, 0, 0.3); }
    tune.end(M, stop);
  }
  const heard = [...kicks], low = (b) => !song && !heard.some(([t]) => abs(t - at(b)) < 0.045) && !booms.some((t) => abs(t - at(b)) < 0.12);
  // of two chord notes a semitone apart only the lower one is lent out: the other, turned an octave up, would rub against it
  const clean = (b) => { const { n } = song ? TUNES.none.A[0] : chord(b); return n.filter((m) => !n.some((o) => (m - o + 120) % 12 === 1)); };
  const F = { v, at, secs, track, song, music, low, booms, energy: (b) => (music ? where(b).energy : 0), root: (b) => { const r = song ? 36 : chord(b).r; return r < 33 ? r + 12 : r; },
    note: (b, i) => { const l = [...new Set(clean(b).map((m) => 72 + (m % 12)))].sort((x, y) => x - y); return pick(l, wave(i, l.length + 3)) + 12 * floor(wave(i, l.length + 3) / l.length); },
    fx: (x, b, g, pan, send) => put("fx", x, b, g, pan, send), pluck: (m, b, g, pan) => tune.pluck(M, m, b, g, pan),
    // the chord under a landing, one inversion higher each time
    stab: (b, g, i = 0, cut = 2400, d) => { if (song) return; to = Infinity; const c = clean(b).slice(0, 4), k = wave(i, 4); tune.stab(M, c.map((m, j) => (j < k ? m + 12 : m)).sort((x, y) => x - y), b, g, cut, d); to = stop; } };
  const seen = {}; to = Infinity; for (const e of list) { const p = (seen[e.k] ??= { n: 0, b: -9 }); FOLEY[e.k](F, { ...e, i: Number.isFinite(e.i) ? max(0, floor(e.i)) : p.n, d: e.d > 0 ? e.d : (LONG[e.k] ?? 0), gap: e.b - p.b }); p.n++; p.b = e.b; }
  return { N, bus, kicks, S, at, stop, list, tune, music };
}
const k4 = (d) => d > 0 && abs(d % 4) < 1e-6;

// ---- the mix
/** In-place Fourier transform; the size is a power of two. The inverse is the same thing with its two halves swapped. */
const turns = new Map(); function fft(re, im) {
  const n = re.length; if (!turns.has(n)) { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos((TAU * i) / n); s[i] = -sin((TAU * i) / n); } turns.set(n, [c, s]); } const [c, s] = turns.get(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0, h = len >> 1, st = n / len; i < n; i += len) for (let k = 0, w = 0; k < h; k++, w += st) { const a = i + k, b = a + h, tr = re[b] * c[w] - im[b] * s[w], ti = re[b] * s[w] + im[b] * c[w]; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; }
}
/** The room: seeded noise dying away, a different one for each ear, applied in long blocks. Dense from the start, so it never rings. */
function reverb([L, R], { d, tau, lo, hi }) {
  const n = noise(seed("room")), size = 1 << 18, M = ceil(d * SR), H = [0, 1].map(() => { const x = shape(band(hiss(n, d), lo, hi), (t) => (t < 0.012 ? 0 : exp(-t / tau) * min(1, (d - t) / 0.1))), dark = shape(eq(x.slice(), "low", hi * 0.35), (t) => 1 - exp(-t / tau)); for (let i = 0; i < x.length; i++) x[i] = x[i] * exp(-i / SR / (tau * 1.5)) + dark[i] * 0.7; let e = 0; for (const v of x) e += v * v; const re = new Float64Array(size), im = new Float64Array(size); x.forEach((v, i) => (re[i] = v / Math.sqrt(e))); fft(re, im); return [re, im]; });
  const out = [new Float32Array(L.length), new Float32Array(L.length)], hop = size - M;
  for (let o = 0; o < L.length; o += hop) { // both ears travel in one transform, as its real and imaginary parts
    const re = new Float64Array(size), im = new Float64Array(size), m = min(hop, L.length - o); let any = 0; for (let i = 0; i < m; i++) any = max(any, abs((re[i] = L[o + i])), abs((im[i] = R[o + i]))); if (any === 0) continue; fft(re, im); const pr = new Float64Array(size), pi = new Float64Array(size), [[ar, ai], [br, bi]] = H;
    for (let k = 0; k < size; k++) { const j = (size - k) & (size - 1), lr = (re[k] + re[j]) / 2, li = (im[k] - im[j]) / 2, rr = (im[k] + im[j]) / 2, ri = (re[j] - re[k]) / 2, xr = lr * ar[k] - li * ai[k], xi = lr * ai[k] + li * ar[k], yr = rr * br[k] - ri * bi[k], yi = rr * bi[k] + ri * br[k]; pr[k] = xr - yi; pi[k] = xi + yr; }
    fft(pi, pr); for (let i = 0; i < size && o + i < L.length; i++) { out[0][o + i] += pr[i] / size; out[1][o + i] += pi[i] / size; }
  }
  return out;
}
/** A gain that moves in straight lines between [seconds, value] points. */
function curve(N, points) { const y = new Float32Array(N); let k = 0; for (let i = 0; i < N; i++) { const t = i / SR; while (k < points.length - 1 && points[k + 1][0] <= t) k++; const [a, u] = points[k], [b, w] = points[k + 1] ?? [Infinity, u]; y[i] = t <= a || b === Infinity ? u : u + ((w - u) * (t - a)) / (b - a); } return y; }

/** The whole soundtrack as { L, R }. The same input always gives the same samples. */
export function compose(film) {
  const { N, bus, kicks, S, at, stop, list, tune, music } = score(film), { level } = tune, wet = reverb(bus.send, tune.room), [L, R] = [new Float32Array(N), new Float32Array(N)];
  // everything pitched steps back for a moment under each kick, sliding down over the 5 ms before it so the step can't click
  const duck = new Float32Array(N).fill(1), ease = round(0.005 * SR); for (const [t, g] of kicks) for (let i0 = round(t * SR), i = max(0, i0 - ease), z = min(N, i0 + 0.4 * SR); i < z; i++) duck[i] = min(duck[i], 1 - tune.duck * g * (i < i0 ? 1 - (i0 - i) / ease : exp(-(i - i0) / SR / 0.075)));
  const by = (levels) => curve(N, !music ? [[0, 1]] : [...S.flatMap((s, i) => [[i ? at(s.from) - 0.02 : 0, levels[S[i - 1]?.energy ?? s.energy]], [at(s.from), levels[s.energy]]]), [at(stop), levels[4]]]), room = by([0.6, 0.95, 0.9, 1, 0.75]), near = by([0.62, 0.85, 1.05, 1, 0.6]);
  // a breath in before a big moment: the music drops away for the last quarter beat, so the landing has room
  const gap = new Float32Array(N).fill(1); if (music) for (const e of list) if (e.k === "drop" && e.b >= 2 && e.b < stop) { const a = round(at(e.b - 0.25) * SR), z = min(N, round(at(e.b) * SR)); for (let i = max(0, a); i < z; i++) gap[i] = min(gap[i], max(0.22, 1 - (i - a) / (0.03 * SR)), 1); }
  if (tune.tape) for (const c of bus.music) { eq(c, "low", tune.tape); const src = c.slice(); for (let i = 0; i < N; i++) { const p = i - (2.5 + 1.1 * sin((TAU * 0.61 * i) / SR) + 0.7 * sin((TAU * 0.23 * i) / SR)) * 0.001 * SR, j = floor(p); c[i] = j < 1 ? src[i] : src[j] + (src[j + 1] - src[j]) * (p - j); } } // slow, small drift in pitch, like tape
  [L, R].forEach((o, c) => { const { kick, drum, bass, music: mu, fx } = bus; for (let i = 0; i < N; i++) { const d = duck[i], g = gap[i]; o[i] = kick[c][i] * level.kick + (drum[c][i] * level.drum + bass[c][i] * d * level.bass + mu[c][i] * (0.35 + 0.65 * d) * level.music) * g + fx[c][i] * level.fx * near[i] + wet[c][i] * room[i] * (0.4 + 0.6 * d) * level.wet * (0.4 + 0.6 * g); } eq(o, "high", 28); });
  // the low end is the same in both ears: what differs between them is only kept above 140 Hz. Then a soft ceiling rounds
  // the tallest hits, a little more in the tunes with the tallest ones, so the limiter at the end has less to do
  const side = L.map((v, i) => (v - R[i]) / 2), mid = L.map((v, i) => (v + R[i]) / 2); eq(side, "high", 140); const push = 0.62 * (tune.push ?? 1); let top = 0; for (let i = 0; i < N; i++) { L[i] = tanh((mid[i] + side[i]) * push); R[i] = tanh((mid[i] - side[i]) * push); } eq(L, "high", 8); eq(R, "high", 8); for (let i = 0; i < N; i++) top = max(top, abs(L[i]), abs(R[i]));
  const still = 0.06 * SR, fade = clamp(0.55 * (N / SR - at(stop)), 0.15, 1.6) * SR, g = top > 1e-6 ? 0.8 / top : 0; for (let i = 0; i < N; i++) { const u = clamp((N - still - i) / fade, 0, 1), e = g * u * u * (3 - 2 * u); L[i] *= e; R[i] *= e; }
  return { L, R };
}

export function writeWav({ L, R }, file) {
  const n = L.length, b = Buffer.alloc(44 + n * 4); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(round(clamp(L[i], -1, 1) * 32767), 44 + i * 4); b.writeInt16LE(round(clamp(R[i], -1, 1) * 32767), 46 + i * 4); } writeFileSync(file, b);
}

// ---- the user's own song
/** Its beats, bar lines and the places where it lifts. `steady` is false when the pulse wanders: don't cut a film against that. */
export function listen(file) { const a = analyze(decode(file)), lifts = a.sections.filter((s, i) => s.level === "peak" && i).map((s) => s.start); return { beats: a.beats, downbeats: a.downbeats, strong: [...new Set([...a.drops, ...lifts])].sort((x, y) => x - y), bpm: a.bpm, steady: a.steady, end: a.duration ?? a.beats.at(-1) }; }
/** Where to start the song so its strongest bar line lands on the film's `dropBeat` with `beats` beats in reach: { i } into song.beats, or { error }. */
export function placeSong(song, dropBeat, beats, start = null) {
  const { beats: B, downbeats, strong = [], end } = song, near = (l, t) => l.some((x) => abs(x - t) < 0.09), fits = (i) => i >= 0 && i + beats < B.length && B[i + beats] <= end + 0.4, need = ((beats * 60) / song.bpm).toFixed(1);
  if (start != null) { const i = B.reduce((b, x, k) => (abs(x - start) < abs(B[b] - start) ? k : b), 0); return fits(i) ? { i } : { error: `the song is too short after ${start} s: the film needs ${need} s of it from there` }; }
  let best = null; for (let i = 0; fits(i); i++) { const t = B[i + round(dropBeat)], score = (near(strong, t) ? 2 : 0) + (near(downbeats, t) ? 1 : 0) - i * 0.002; if (!best || score > best.score) best = { score, i }; }
  return best ? { i: best.i } : { error: `the song is too short: the film needs ${need} s with a steady beat, and this has ${max(0, (B.at(-1) ?? 0) - (B[0] ?? 0)).toFixed(1)} s` };
}

// ---- the finished level
const run = (a) => spawnSync("ffmpeg", ["-y", "-nostdin", ...a], { encoding: "utf8", maxBuffer: 1 << 26 }), why = (r) => (r.error ? r.error.message : (r.stderr ?? "").trim().split("\n").at(-1));
/** How the film's sound is stored, and the loudest it may get once it is (dBFS, true peak). On short, dry hits two of
 * the tools in FFmpeg's encoder (noise shaping and noise substitution) can leave a crackle louder than the hit, so both are off, and so is its default coder, which can add clicks of its own. */
export const AAC = ["-aac_coder", "fast", "-c:a", "aac", "-b:a", "256k", "-aac_tns", "0", "-aac_pns", "0"], PEAK = -1.2;
export function loudness(file, cutArgs = []) { const r = run(["-hide_banner", ...cutArgs, "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]), end = (r.stderr ?? "").split("Summary:").at(-1), v = (k) => { const m = end.match(new RegExp(`${k}:\\s+(-?[\\d.]+|-inf)`)); return m && m[1] !== "-inf" ? +m[1] : null; }; return { I: v("I"), peak: v("Peak") }; }
/** Lays the parts together and sets the level: -14 LUFS as heard after encoding. */
export function mix({ dir, ownWav, song, dur }) {
  const out = join(dir, "sound.wav"), raw = join(dir, "raw.wav"), heard = join(dir, "heard.m4a"); let want = -14;
  if (song) { // the song is brought to a known level first, so the noises sit equally far under a quiet one and a loud one
    const seg = ["-ss", (song.at ?? 0).toFixed(4), "-t", dur.toFixed(4)], own = loudness(song.file, seg).I, lift = clamp(-16 - (own ?? -16), -24, 24);
    const r = run(["-v", "error", ...seg, "-i", song.file, "-i", ownWav, "-filter_complex", `[0:a]aresample=${SR},aformat=channel_layouts=stereo,volume=${lift.toFixed(2)}dB,afade=t=in:d=0.02,afade=t=out:st=${max(0, dur - 1.6).toFixed(3)}:d=1.6:curve=qsin[m];[1:a]volume=-9dB[p];[m][p]amix=inputs=2:normalize=0:duration=longest[o]`, "-map", "[o]", "-t", dur.toFixed(4), "-c:a", "pcm_f32le", raw]); if (r.status) throw new Error(`FFmpeg couldn't mix the song: ${why(r)}`);
  } else { const r = run(["-v", "error", "-i", ownWav, "-t", dur.toFixed(4), "-c:a", "pcm_f32le", raw]); if (r.status) throw new Error(`FFmpeg couldn't read the film's sound: ${why(r)}`); }
  // the limiter takes a little away and the encoder lets sharp hits jump back over it, so measure what will really be heard and correct both
  const first = loudness(raw).I; let gain = first == null ? 0 : clamp(want - first, -30, 30), top = 0.82;
  for (let k = 0; k < 8; k++) {
    const r = run(["-v", "error", "-i", raw, "-af", `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=${top.toFixed(3)}:attack=1.5:release=60:level=disabled,aresample=${SR}`, "-ar", String(SR), out]); if (r.status) throw new Error(`FFmpeg couldn't write the sound: ${why(r)}`);
    const e = run(["-v", "error", "-i", out, ...AAC, heard]); if (e.status) throw new Error(`FFmpeg couldn't encode the sound: ${why(e)}`); const h = loudness(heard); if (h.I == null) break;
    const over = h.peak - PEAK, off = want - h.I; if (over <= 0 && abs(off) < 0.3) break; if (over > 0) top = max(0.2, top * dB(-(over + 0.2))); if (abs(off) >= 0.3) gain = min(30, gain + off);
  }
  return { file: out, want };
}
