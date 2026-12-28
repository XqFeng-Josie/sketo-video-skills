// sketo-shared calm 1.0.0 sha256:99b612f056ed2e118bb1318cc8cef4085e05cca9dfbf607498422d13ca1c7202: copied from skills/_shared; edit there and re-sync
// Quiet music for a short film, composed in code so that it comes home on the film's closing moment, and small sounds
// for what happens in the picture (paper, thread, pins, a pencil). No samples, no loops, nothing to license.
import { spawnSync } from "node:child_process";
import { rmSync, writeFileSync } from "node:fs";

export const SR = 48000;
export const TUNES = {
  felt: { bar: 3, beats: 4, key: 65, about: "Felt piano, slow and close, with soft strings underneath. For anything tender: names, thanks, a story told quietly." },
  waltz: { bar: 2.1, beats: 3, key: 62, about: "A small music box over plucked strings, in three. For weddings, birthdays and invitations." },
  trail: { bar: 2.4, beats: 4, key: 67, about: "A picked nylon guitar with a warm bass and a light shaker. For trips, walks, moving house, setting out." },
  snow: { bar: 3.1, beats: 4, key: 63, about: "Vibraphone and soft bells over long low notes, wide and cool. For winter, evenings, high places." },
  spring: { bar: 2.5, beats: 4, key: 67, about: "Bright plucked strings on five notes, a woodblock and a soft drum. For New Year, spring and good news." },
  none: { bar: 3, beats: 4, key: 65, about: "No music, only the sounds of what happens in the picture." },
};
/** What can sound at a moment { t, kind, d }. `d` is how long it goes on, in seconds, for the ones that last. */
export const KINDS = {
  paper: "a sheet slides or turns (lasts d)", open: "an envelope is opened (lasts d)", set: "a card or tag is laid on a table", press: "a plate presses into thick paper",
  pencil: "a pencil ticks a box", write: "a pencil or nib writes (lasts d)", seal: "wax or a rubber stamp is pressed down", pin: "a pin goes into the map", flag: "a small paper flag is stuck in",
  cord: "a cord is drawn over paper (lasts d)", rise: "paper stretches and rises (lasts d)", needle: "a needle goes through taut cloth and the thread follows",
  stitches: "many stitches, one after another (lasts d)", snip: "scissors cut a thread", hoop: "a wooden hoop or frame is put down", wind: "soft air (lasts d)", bell: "one small bell, in tune with the music", lamp: "a light is switched on",
};

// ---- the bench: notes, seeded chance, filters
const { sin, cos, exp, tanh, min, max, abs, floor, ceil, round, PI } = Math, TAU = PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12), clamp = (v, a, z) => min(z, max(a, v)), dB = (v) => 10 ** (v / 20);
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h | 0; };
/** Seeded numbers from -1 to 1. */
const chance = (s) => () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2147483648 - 1; };
const make = (d, fn) => { const x = new Float32Array(ceil(d * SR)); for (let i = 0; i < x.length; i++) x[i] = fn(i / SR); return x; };
const shape = (x, fn) => { for (let i = 0; i < x.length; i++) x[i] *= fn(i / SR); return x; };
const add = (x, y, g = 1, at = 0) => { const o = round(at * SR); for (let i = 0, z = min(y.length, x.length - o); i < z; i++) x[i + o] += y[i] * g; return x; };
const hiss = (n, d) => make(d, () => n() * 1.7);
const bend = (d, f, env) => { let p = 0; return make(d, (t) => { p += (TAU * f(t)) / SR; return sin(p) * env(t); }); };
function eq(x, kind, f) {
  const w = (TAU * min(f, SR * 0.45)) / SR, c = cos(w), al = sin(w) / Math.SQRT2, a0 = 1 + al, a1 = (-2 * c) / a0, a2 = (1 - al) / a0, b1 = (kind === "low" ? 1 - c : -(1 + c)) / a0, b0 = abs(b1) / 2;
  let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b0 * v - a2 * y; x[i] = y; }
  return x;
}
const band = (x, lo, hi) => eq(eq(x, "high", lo), "low", hi);
const swell = (t, d, a = 0.2, r = 0.35) => min(1, t / (d * a)) * clamp((d - t) / (d * r), 0, 1);

// ---- instruments: (note, how hard 0 to 1, how long, chance) → sound
const PLAY = {
  // overtones a little stretched, the hammer soft, two strings a hair apart
  piano(m, v, d, n) {
    const f = hz(m), ring = 1.7 * 2 ** ((60 - m) / 24), x = new Float32Array(ceil(d * SR));
    for (let h = 1; h <= 9 && f * h < 8000; h++) {
      const w = TAU * f * h * Math.sqrt(1 + 0.0004 * h * h), a = (sin(h * PI * 0.13) / (h * sin(PI * 0.13))) * exp(-(h - 1) * (0.7 - 0.35 * v)) * 0.4, tau = ring / (1 + 0.42 * (h - 1));
      for (let i = 0; i < x.length; i++) { const t = i / SR; x[i] += (sin(w * 0.9998 * t) + sin(w * 1.0003 * t + 0.4)) * 0.5 * a * exp(-t / tau); }
    }
    add(x, shape(eq(hiss(n, 0.06), "low", 800), (t) => exp(-t / 0.008)), 0.06);
    return shape(x, (t) => min(1, t / 0.003) * clamp((d - t) / 0.3, 0, 1) * (0.45 + 0.55 * v));
  },
  // a plucked string: a burst of noise going round a loop that dulls it a little every time
  string(m, v, d, n, { tone = 0.5, warm = 1800, bridge = 0.18 } = {}) {
    tone = clamp(tone - (m - 57) * 0.014, 0.1, tone); // high strings would die at once otherwise
    const f = hz(m), size = SR / f - tone, N = floor(size), part = size - N, x = new Float32Array(ceil(d * SR)), loop = eq(make((N + 2) / SR, () => n()), "low", warm + 3200 * v);
    const at = max(1, round(N * bridge)), src = loop.slice(); for (let i = 0; i < loop.length; i++) loop[i] = src[i] - src[(i + at) % loop.length] * 0.9;
    let avg = 0; for (const s of loop) avg += s / loop.length; for (let i = 0; i < loop.length; i++) loop[i] -= avg;
    const lose = 0.5 ** (1 / (f * 1.1 * 2 ** ((60 - m) / 30))); let last = 0, old = 0;
    const line = new Float32Array(x.length + N + 3); line.set(loop.subarray(0, N + 1));
    for (let i = 0; i < x.length; i++) { const p = line[i + 1] * (1 - part) + line[i] * part; last = (p * (1 - tone) + old * tone) * lose; old = p; x[i] = line[i]; if (i + N + 1 < line.length) line[i + N + 1] = i < 1 ? line[N + 1] || last : last; }
    let top = 1e-6; for (const s of x) top = max(top, abs(s));
    return shape(eq(x, "high", 60), (t) => (0.5 / top) * min(1, t / 0.002) * clamp((d - t) / 0.12, 0, 1) * (0.4 + 0.6 * v));
  },
  guitar(m, v, d, n) { return add(PLAY.string(m, v, d, n, { warm: 1500 }), shape(band(hiss(n, 0.03), 180, 1400), (t) => exp(-t / 0.006)), 0.05 * v); },
  zither(m, v, d, n) { return PLAY.string(m, v, d, n, { tone: 0.32, warm: 3400, bridge: 0.09 }); },
  pluck(m, v, d, n) { return PLAY.string(m, v, min(d, 0.7), n, { warm: 900 }); },
  // a small steel comb: nearly a plain tone, a high ring that is gone at once
  box(m, v, d) { const w = TAU * hz(m); return make(d, (t) => (sin(w * t) * exp(-t / 0.7) + 0.22 * v * sin(6.27 * w * t) * exp(-t / 0.05) + 0.3 * sin(2 * w * t) * exp(-t / 0.22)) * min(1, t / 0.001) * clamp((d - t) / 0.2, 0, 1) * 0.34 * (0.4 + 0.6 * v)); },
  vibes(m, v, d) { const w = TAU * hz(m); return make(d, (t) => (sin(w * t) * exp(-t / 1.7) + 0.16 * v * sin(3.99 * w * t) * exp(-t / 0.3)) * (1 + 0.16 * sin(TAU * 4.1 * t)) * min(1, t / 0.002) * clamp((d - t) / 0.3, 0, 1) * 0.36 * (0.4 + 0.6 * v)); },
  bell(m, v, d) { const w = TAU * hz(m); return make(d, (t) => (sin(w * t) * exp(-t / 1.1) + 0.3 * sin(2.76 * w * t) * exp(-t / 0.4) + 0.12 * sin(5.4 * w * t) * exp(-t / 0.12)) * min(1, t / 0.0015) * clamp((d - t) / 0.3, 0, 1) * 0.26 * (0.4 + 0.6 * v)); },
  bass(m, v, d) { const w = TAU * hz(m); return make(d, (t) => (sin(w * t) + 0.35 * sin(2 * w * t) * exp(-t / 0.5) + 0.12 * sin(3 * w * t) * exp(-t / 0.2)) * min(1, t / 0.012) * exp(-t / 1.4) * clamp((d - t) / 0.15, 0, 1) * 0.5 * (0.4 + 0.6 * v)); },
  // bowed strings a long way off: a few voices, each drifting on its own
  strings(m, v, d, n) {
    const f = hz(m), x = new Float32Array(ceil(d * SR));
    for (let k = 0; k < 3; k++) { const off = 1 + 0.0022 * n(), rate = 4.6 + 0.7 * n(), ph = PI * n(); let p = ph; for (let i = 0; i < x.length; i++) { const t = i / SR; p += (TAU * f * off * (1 + 0.0016 * sin(TAU * rate * t + ph))) / SR; x[i] += (sin(p) + 0.42 * sin(2 * p) + 0.2 * sin(3 * p) + 0.09 * sin(4 * p)) * 0.11; } }
    return shape(eq(x, "low", 2200), (t) => min(1, t / 0.7) ** 1.5 * clamp((d - t) / 0.9, 0, 1) * (0.4 + 0.6 * v));
  },
  shaker(m, v, d, n) { return shape(band(hiss(n, 0.1), 4200, 9500), (t) => sin(PI * min(1, t / 0.1)) ** 2 * 0.16 * v); },
  block(m, v) { const f = hz(m); return make(0.16, (t) => (sin(TAU * f * t) * exp(-t / 0.024) + 0.4 * sin(TAU * f * 1.51 * t) * exp(-t / 0.012)) * min(1, t / 0.0005) * 0.3 * v); },
  drum(m, v, d, n) { return add(bend(0.7, (t) => 68 + 60 * exp(-t / 0.03), (t) => exp(-t / 0.16) * 0.75 * v), shape(band(hiss(n, 0.06), 160, 900), (t) => exp(-t / 0.012)), 0.2 * v); },
};

/** One note on its own: a name from PLAY, a MIDI note, how hard (0 to 1), how long. */
export const voice = (name, m, v = 0.6, d = 1.5) => PLAY[name](m, v, d, chance(hash(name + m)));

// ---- the composer. Degrees are steps of the major scale, counted from the key note.
const MAJOR = [0, 2, 4, 5, 7, 9, 11], FIVE = [0, 2, 4, 7, 9], CHORDS = { I: [0, 4, 7], ii: [2, 5, 9], iii: [4, 7, 11], IV: [5, 9, 12], V: [7, 11, 14], vi: [9, 12, 16] };
const WAYS = [["I", "vi", "IV", "V"], ["I", "iii", "IV", "ii"], ["I", "V", "vi", "IV"], ["vi", "IV", "I", "V"], ["IV", "I", "ii", "vi"]];
/** Rhythms for one bar, in beats, for four and for three. A question and its longer answer share one film-wide choice. */
const FIGURES = { 4: [[0, 1, 1.5, 2], [0, 0.5, 1, 2.5], [0, 1.5, 2, 3], [0.5, 1, 2, 2.5], [0, 2, 2.5, 3]], 3: [[0, 1, 2], [0, 1.5, 2], [0, 0.5, 1, 2], [0, 2, 2.5]] }, ANSWERS = { 4: [[0, 2], [0, 1.5], [0, 1, 2]], 3: [[0, 2], [0], [0, 1]] };

/** The piece as notes: { t, m, d, g, pan, voice, part, strong }. Its last bar line is the closing moment. */
export function score({ seconds, end, tune = "felt", seed = "film" }) {
  const T = TUNES[tune]; if (!T) throw new Error(`There is no tune called "${tune}". There are: ${Object.keys(TUNES).join(", ")}`);
  if (!(end > 1.5) || end > seconds - 0.8) throw new Error(`The closing moment is at ${end} s in a film of ${seconds} s. It needs at least 1.5 s before it and 0.8 s after it, for the music to come home and ring out`);
  const n = chance(hash(`${tune}/${seed}`)), pick = (l) => l[floor(((n() + 1) / 2) * l.length * 0.9999)], key = T.key + round(n() * 2.4), last = 1.12; // the last bar holds back a little
  const N = max(1, round(end / T.bar - (last - 1))), bar = end / (N - 1 + last), bars = Array.from({ length: N + 1 }, (_, i) => (i === N ? end : i * bar)), length = (i) => (i >= N ? bar : bars[i + 1] - bars[i]);
  const way = [...pick(WAYS), ...pick(WAYS)], names = Array.from({ length: N }, (_, i) => (i === 0 ? "I" : i === N - 1 ? "V" : i === N - 2 ? (way[(i - 1) % 8] === "IV" ? "ii" : "IV") : way[i % 8]));
  for (let i = 1; i < N; i++) if (names[i] === names[i - 1]) names[i] = names[i] === "vi" ? "IV" : "vi";
  names.push("I");
  const chord = names.map((c) => CHORDS[c].map((s) => key + s)), chordAt = (t) => chord[max(0, bars.findLastIndex((b) => b <= t + 1e-6))];
  // it grows until about three quarters of the way, breathes in just before the end, and is full when it comes home
  const power = (i) => (i >= N ? 0.85 : i === N - 1 && N > 2 ? 0.5 : 0.4 + 0.6 * min(1, i / max(1, 0.7 * (N - 1)))), notes = [];
  const play = (part, voice, t, m, d, g, pan = 0, strong = false) => { if (t >= 0 && t < seconds - 0.05) notes.push({ part, voice, t, m, d: min(d, seconds - t), g, pan, strong }); };
  const human = () => 0.004 * (n() + 1), B = T.beats;
  if (tune !== "none") {
    for (let i = 0; i < N; i++) {
      const at = (b) => bars[i] + (b / B) * length(i), c = chord[i], p = power(i), root = c[0] > key + 5 ? c[0] - 24 : c[0] - 12, tones = [root, c[2] - 12, c[0], c[1], c[2]], beat = length(i) / B;
      if (tune === "felt") { play("bass", "piano", at(0), root - 12 < 33 ? root : root - 12, length(i) * 1.1, 0.42 * p + 0.1, -0.2); [0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((b, k) => { if (i || k % 2) play("chord", "piano", at(b) + human(), tones[[1, 2, 3, 2, 4, 3, 2][k]], beat * 2.2, 0.16 + 0.12 * p + 0.03 * n(), -0.15 + 0.06 * k); }); if (i > 1) c.forEach((m, k) => play("pad", "strings", at(0) - (i > 2 ? 0.25 : 0), m - (k ? 0 : 12), length(i) + 0.7, 0.36 * p, 0.35 * (k - 1))); }
      if (tune === "waltz") { play("bass", "pluck", at(0), root, beat * 2, 0.6 * p + 0.15, -0.1); for (const b of [1, 2]) c.forEach((m, k) => play("chord", "pluck", at(b) + human() + 0.008 * k, m, beat * 1.4, 0.26 * p + 0.08, 0.2 + 0.1 * k)); if (i > 1) c.slice(0, 2).forEach((m, k) => play("pad", "strings", at(0) - 0.2, m, length(i) + 0.6, 0.3 * p, k ? 0.4 : -0.4)); }
      if (tune === "trail") { play("bass", "bass", at(0), root - 12 < 33 ? root : root - 12, beat * 2.4, 0.5 * p + 0.1); [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((b, k) => play("chord", "guitar", at(b) + human(), tones[[0, 2, 3, 2, 1, 4, 3, 2][k]], beat * 2.4, 0.3 + 0.2 * p + 0.05 * n(), -0.3)); if (i > 1 && i < N - 1) for (let b = 0; b < 4; b += 0.5) play("beat", "shaker", at(b) + (b % 1 ? 0.012 : 0), 60, 0.1, (b % 1 ? 0.8 : 0.45) * p, 0.4); }
      if (tune === "snow") { play("bass", "bass", at(0), root - 12 < 33 ? root : root - 12, length(i), 0.42 * p + 0.1); c.forEach((m, k) => play("pad", "strings", at(0) - (i ? 0.3 : 0), m - (k === 2 ? 12 : 0), length(i) + 0.9, 0.42 * p + 0.1, 0.4 * (k - 1))); [0, 1, 2, 3].forEach((b, k) => play("chord", "vibes", at(b + (k % 2 ? 0.5 : 0)) + human(), tones[[2, 3, 4, 3][k]] + (k === 2 ? 0 : 0), beat * 2.6, 0.2 + 0.12 * p, 0.5 * (k % 2 ? 1 : -1))); if (i % 2 && i < N - 1) play("sparkle", "bell", at(3.5), c[2] + 12, 1.6, 0.18 * p, 0.55); }
      if (tune === "spring") { play("bass", "bass", at(0), root - 12 < 33 ? root : root - 12, beat * 1.8, 0.45 * p + 0.1); if (i) play("beat", "drum", at(0), 45, 0.7, 0.5 * p, -0.1); if (i > 1) for (const b of i % 2 ? [1, 2.5, 3] : [1, 3]) play("beat", "block", at(b), b === 3 ? 79 : 84, 0.2, 0.55 * p, 0.45); [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].forEach((b, k) => { if (k % 2 === 0 || p > 0.6) play("chord", "zither", at(b) + human(), tones[[1, 2, 3, 4, 2, 3, 4, 3][k]], beat * 1.8, 0.16 + 0.14 * p, -0.35); }); if (i > 2) c.slice(0, 2).forEach((m) => play("pad", "strings", at(0) - 0.25, m, length(i) + 0.7, 0.28 * p)); }
    }
    // the tune: it steps along the scale, stands on chord notes on the strong beats, and its answers stay longer than its questions
    const scale = tune === "spring" ? FIVE : MAJOR, voice = { felt: "piano", waltz: "box", trail: "guitar", snow: "vibes", spring: "zither" }[tune], top = key + 12, inKey = (m) => scale.includes((((m - key) % 12) + 12) % 12);
    const ask = pick(FIGURES[B]), reply = pick(ANSWERS[B]), from = N > 3 ? 1 : 0; let now = top + pick([4, 7, 0]), way2 = -1;
    for (let i = from; i < N; i++) {
      const c = chord[i].map((m) => ((m % 12) + 12) % 12), turn = (i - from) % 2 || i === N - 1, figure = turn ? reply : ask;
      figure.forEach((b, k) => {
        const strong = b % 1 === 0 && (B === 3 ? b === 0 : b % 2 === 0), near = [];
        for (let m = top - 5; m <= top + 12; m++) { const pc = ((m % 12) + 12) % 12, own = c.includes(pc); if (strong ? own : inKey(m) && (own || !c.includes((pc + 11) % 12))) near.push(m); }
        const aim = now + way2 * (k % 3 === 2 ? 3 : 2) + (n() > 0.6 ? 1 : 0); near.sort((a, z) => abs(a - aim) + (a === now ? 1.6 : 0) - abs(z - aim) - (z === now ? 1.6 : 0)); now = near[0];
        if (now > top + 8) way2 = -1; if (now < top - 1) way2 = 1; if (n() > 0.55) way2 = -way2;
        const t = bars[i] + (b / B) * length(i), until = k + 1 < figure.length ? figure[k + 1] : B;
        play("lead", voice, t + (strong ? 0 : human()), now, ((until - b) / B) * length(i) * 1.5 + 0.5, (strong ? 0.62 : 0.48) * (0.55 + 0.45 * power(i)), 0.12, strong);
        if (tune === "spring" && k === 0 && !turn) { const g = [...scale].map((s) => key + 12 + s).filter((m) => m < now).at(-1); if (g) play("grace", voice, max(0, t - 0.07), g, 0.3, 0.22, 0.12); }
      });
    }
    // home: the chord is spread upward from the closing moment and left to ring
    const ring = min(4.5, seconds - end), chordVoice = { felt: "piano", waltz: "box", trail: "guitar", snow: "vibes", spring: "zither" }[tune], home = key % 12;
    play("bass", { felt: "piano", waltz: "pluck" }[tune] ?? "bass", end, key - 12 - (key > 60 ? 12 : 0), ring, 0.55); [0, 7, 12, 16, 19].forEach((s, k) => play("home", chordVoice, end + 0.055 * k, key - 12 + s + (tune === "waltz" ? 12 : 0), ring, 0.42 - 0.03 * k, 0.12 * (k - 2)));
    if (home >= 0) play("lead", voice, end, now > top + 5 ? top + 12 : top, ring, 0.6, 0.12, true); [0, 4, 7].forEach((s, k) => play("pad", "strings", end - 0.3, key + s - (k === 2 ? 12 : 0), min(ring + 0.3, 3.8), 0.42, 0.4 * (k - 1)));
    if (tune === "snow" || tune === "waltz") play("sparkle", "bell", end + 0.42, key + 24, min(ring, 2.5), 0.2, 0.4);
  }
  return { key, bars, names, notes: notes.sort((a, b) => a.t - b.t), chordAt, end };
}

// ---- what happens in the picture. Each gets seeded chance, its length and the chord sounding at that moment.
const rub = (n, d, lo, hi, rate, depth) => { const x = band(hiss(n, d), lo, hi); let v = 0; return shape(x, (t) => { v += (n() - v) * 0.002; return swell(t, d, 0.15, 0.3) * (1 - depth + depth * (0.5 + 0.5 * sin(TAU * rate * t + 6 * v))); }); };
/** Fibres giving way: very short ticks at uneven times. */
const crackle = (n, d, rate, lo, hi) => { const x = new Float32Array(ceil((d + 0.05) * SR)); for (let t = 0; t < d; t += ((1 + 0.8 * n()) / rate) * (0.6 + 0.8 * abs(t / d - 0.45))) add(x, shape(band(hiss(n, 0.02), lo, hi), (s) => exp(-s / (0.0018 + 0.0014 * (n() + 1)))), 0.35 + 0.3 * n(), t); return x; };
const tap = (n, f, d, body = 0.5) => add(bend(d * 5, (t) => f * (1 + 0.5 * exp(-t / 0.01)), (t) => exp(-t / d)), shape(band(hiss(n, 0.04), 400, 3800), (t) => exp(-t / 0.004)), body);
const onto = (d) => new Float32Array(ceil((d + 0.3) * SR));
const SOUND = {
  paper: (n, d) => add(shape(rub(n, d, 900, 5200, 5, 0.5), () => 0.34), crackle(n, d * 0.9, 16, 1500, 6000), 0.4),
  open: (n, d) => add(add(add(onto(d), rub(n, d, 700, 4200, 7, 0.6), 0.3), crackle(n, d * 0.8, 34, 1200, 5200), 0.6), tap(n, 150, 0.02, 0.4), 0.4, d * 0.85),
  set: (n) => add(add(onto(0.4), tap(n, 128, 0.022, 0.5), 0.75), rub(n, 0.12, 1200, 5000, 9, 0.3), 0.25),
  press: (n) => { const x = add(onto(1), bend(0.6, (t) => 44 + 70 * exp(-t / 0.03), (t) => exp(-t / 0.11)), 0.95); add(x, shape(band(hiss(n, 0.4), 160, 1500), (t) => exp(-t / 0.05)), 0.4); return add(x, crackle(n, 0.45, 26, 500, 2400), 0.35, 0.05); },
  pencil: (n) => { const x = onto(0.4); add(x, shape(band(hiss(n, 0.14), 1900, 6800), (t) => sin(PI * min(1, t / 0.12)) ** 1.5), 0.55); return add(x, shape(band(hiss(n, 0.26), 2300, 7600), (t) => sin(PI * min(1, t / 0.24)) ** 1.2), 0.6, 0.17); },
  write: (n, d) => { const x = onto(d); for (let t = 0; t < d - 0.1; ) { const s = 0.07 + 0.05 * (n() + 1); add(x, shape(band(hiss(n, s), 1700 + 500 * n(), 6200), (u) => sin(PI * min(1, u / s)) ** 1.3), 0.38 + 0.12 * n(), t); t += s * (0.9 + 0.25 * (n() + 1)); } return x; },
  seal: (n) => add(add(onto(0.6), bend(0.4, (t) => 72 + 40 * exp(-t / 0.02), (t) => exp(-t / 0.06)), 0.8), shape(band(hiss(n, 0.3), 200, 1300), (t) => exp(-t / 0.05)), 0.45),
  pin: (n) => add(add(onto(0.3), tap(n, 235, 0.02, 0.7), 0.8), make(0.1, (t) => sin(TAU * 2950 * t) * exp(-t / 0.014)), 0.1),
  flag: (n) => add(add(onto(0.2), tap(n, 330, 0.012, 0.6), 0.55), rub(n, 0.14, 2000, 7000, 24, 0.7), 0.22, 0.02),
  cord: (n, d) => shape(rub(n, d, 420, 2300, 9, 0.45), () => 0.3),
  rise: (n, d) => add(add(onto(d), shape(rub(n, d, 90, 420, 1.3, 0.4), () => 1), 0.6), crackle(n, d, 22, 500, 2800), 0.55),
  needle: (n) => { const x = add(onto(0.5), tap(n, 410, 0.012, 0.9), 0.6); return add(x, shape(band(hiss(n, 0.26), 1400, 5200), (t) => swell(t, 0.26, 0.3, 0.6) * (0.7 + 0.3 * sin(TAU * 38 * t))), 0.3, 0.05); },
  stitches: (n, d) => { const x = onto(d); for (let t = 0; t < d; t += 0.115 * (1 + 0.3 * n())) add(add(x, tap(n, 390 + 60 * n(), 0.009, 0.9), 0.3 + 0.08 * n(), t), shape(band(hiss(n, 0.07), 1800, 5600), (u) => sin(PI * min(1, u / 0.07))), 0.12, t + 0.02); return x; },
  snip: (n) => { const x = onto(0.4), blade = (g, t) => { add(x, make(0.09, (u) => (sin(TAU * 3150 * u) + 0.6 * sin(TAU * 4720 * u)) * exp(-u / 0.012)), 0.16 * g, t); add(x, shape(band(hiss(n, 0.05), 2500, 8000), (u) => exp(-u / 0.008)), 0.5 * g, t); }; add(x, shape(band(hiss(n, 0.12), 3000, 8000), (t) => sin(PI * min(1, t / 0.12))), 0.16); blade(1, 0.11); return x; },
  hoop: (n) => add(add(onto(0.5), tap(n, 185, 0.03, 0.4), 0.8), tap(n, 560, 0.012, 0.3), 0.3, 0.004),
  wind: (n, d) => shape(add(rub(n, d, 260, 900, 0.31, 0.6), rub(n, d, 700, 1900, 0.47, 0.8), 0.35), () => 0.5),
  bell: (n, d, chord) => PLAY.bell(chord[0] + 24, 0.8, 1.8),
  lamp: (n) => add(add(onto(0.2), tap(n, 900, 0.004, 0.8), 0.45), tap(n, 620, 0.005, 0.6), 0.3, 0.045),
};

// ---- the mix
const turns = new Map();
/** In-place Fourier transform; the size is a power of two. The inverse is the same thing with its two halves swapped. */
function fft(re, im) {
  const n = re.length;
  if (!turns.has(n)) turns.set(n, [Float64Array.from({ length: n / 2 }, (_, i) => cos((TAU * i) / n)), Float64Array.from({ length: n / 2 }, (_, i) => -sin((TAU * i) / n))]);
  const [c, s] = turns.get(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0, h = len >> 1, st = n / len; i < n; i += len) for (let k = 0, w = 0; k < h; k++, w += st) { const a = i + k, b = a + h, tr = re[b] * c[w] - im[b] * s[w], ti = re[b] * s[w] + im[b] * c[w]; re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti; }
}
/** The room: noise dying away, different for each ear. */
function room([L, R], tau, hi) {
  const n = chance(hash("room")), size = 1 << 18, d = tau * 5, M = ceil(d * SR), hop = size - M, out = [new Float32Array(L.length), new Float32Array(L.length)];
  const H = [0, 1].map(() => { const x = shape(band(hiss(n, d), 180, hi), (t) => (t < 0.014 ? 0 : exp(-t / tau) * min(1, (d - t) / 0.1))); let e = 0; for (const v of x) e += v * v; const re = new Float64Array(size), im = new Float64Array(size); x.forEach((v, i) => (re[i] = v / Math.sqrt(e))); fft(re, im); return [re, im]; });
  [L, R].forEach((src, ear) => { const [hr, hi2] = H[ear]; for (let o = 0; o < src.length; o += hop) { const re = new Float64Array(size), im = new Float64Array(size), m = min(hop, src.length - o); for (let i = 0; i < m; i++) re[i] = src[o + i]; fft(re, im); const pr = new Float64Array(size), pi = new Float64Array(size); for (let k = 0; k < size; k++) { pr[k] = re[k] * hr[k] - im[k] * hi2[k]; pi[k] = re[k] * hi2[k] + im[k] * hr[k]; } fft(pi, pr); for (let i = 0; i < size && o + i < src.length; i++) out[ear][o + i] += pr[i] / size; } });
  return out;
}

/** How loud each part is on its own, in dB. */
const PLACE = { lead: -17, home: -18, chord: -22.5, bass: -21.5, pad: -26, beat: -32, sparkle: -30, grace: -27 };

/** The whole soundtrack as { L, R }. The same film always gets the same samples. */
export function compose({ seconds, end, tune = "felt", seed = "film", moments = [] }) {
  const S = score({ seconds, end, tune, seed }), N = round(seconds * SR), music = [new Float32Array(N), new Float32Array(N)], near = [new Float32Array(N), new Float32Array(N)], send = [new Float32Array(N), new Float32Array(N)];
  const put = (bus, x, t, g, pan, wet) => { const a = ((pan + 1) * PI) / 4, ears = [cos(a) * Math.SQRT2 * g, sin(a) * Math.SQRT2 * g]; ears.forEach((e, c) => { add(bus[c], x, e, t); add(send[c], x, e * wet, t); }); };
  const kept = new Map(), buses = {}, parts = {};
  for (const v of S.notes) {
    const id = [v.voice, v.m, v.d.toFixed(2), v.g.toFixed(1)].join("/"), wet = { strings: 0.9, vibes: 0.7, box: 0.6, bell: 0.8, bass: 0.1, drum: 0.3, shaker: 0.15 }[v.voice] ?? 0.45;
    if (!kept.has(id)) kept.set(id, PLAY[v.voice](v.m, clamp(v.g, 0.05, 1), max(0.12, v.d), chance(hash(id))));
    const [L, R] = (buses[v.part] ??= Object.assign([new Float32Array(N), new Float32Array(N)], { wet })), a = ((v.pan + 1) * PI) / 4; add(L, kept.get(id), cos(a) * Math.SQRT2, v.t); add(R, kept.get(id), sin(a) * Math.SQRT2, v.t);
  }
  // every part is brought to its place under the melody, whatever the notes happen to be
  for (const [part, bus] of Object.entries(buses)) {
    let e = 0, k = 1; for (let i = 0; i < N; i++) { const p = (bus[0][i] ** 2 + bus[1][i] ** 2) / 2; if (p > 1e-7) { e += p; k++; } }
    const own = 10 * Math.log10(e / k + 1e-12), want = PLACE[part] ?? -26, g = dB(clamp(want - own, -30, 30)); parts[part] = own + 20 * Math.log10(g);
    bus.forEach((x, c) => { add(music[c], x, g); add(send[c], x, g * bus.wet); });
  }
  moments.forEach((e, i) => { if (!SOUND[e.kind]) throw new Error(`There is no sound called "${e.kind}". There are: ${Object.keys(SOUND).join(", ")}`); if (!(e.t >= 0) || e.t >= seconds) return; const n = chance(hash(`${e.kind}/${i}/${seed}`)); put(near, SOUND[e.kind](n, clamp(e.d ?? 1, 0.15, seconds - e.t), S.chordAt(e.t)), e.t, (e.gain ?? 1) * (tune === "none" ? 0.9 : 0.5), e.pan ?? 0.25 * n(), 0.22); });
  const wet = room(send, tune === "snow" ? 0.55 : 0.38, 5200), out = [0, 1].map((c) => { const x = new Float32Array(N); for (let i = 0; i < N; i++) x[i] = music[c][i] * 0.7 + near[c][i] + wet[c][i] * 0.42; return eq(x, "high", 32); });
  let top = 0; for (const x of out) for (const v of x) top = max(top, abs(v));
  const g = top > 1e-6 ? 0.8 / top : 0, fade = min(1.6, 0.6 * (seconds - end)); for (const x of out) for (let i = 0; i < N; i++) { const u = clamp((N - 0.04 * SR - i) / (fade * SR), 0, 1); x[i] = tanh(x[i] * g * u * u * (3 - 2 * u)); }
  return { L: out[0], R: out[1], parts };
}

export function writeWav({ L, R }, file) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 4, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(round(clamp(L[i], -1, 1) * 32767), 44 + i * 4); b.writeInt16LE(round(clamp(R[i], -1, 1) * 32767), 46 + i * 4); }
  writeFileSync(file, b); return file;
}

const run = (args) => { const r = spawnSync("ffmpeg", ["-y", "-nostdin", "-hide_banner", ...args], { encoding: "utf8", maxBuffer: 1 << 26 }); if (r.error || r.status) throw new Error(`FFmpeg couldn't handle the sound: ${r.error?.message ?? r.stderr.trim().split("\n").at(-1)}`); return r.stderr; };
/** How loud a file is: I in LUFS, peak in dBFS. */
export function loudness(file, cut = []) { const s = run([...cut, "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]).split("Summary:").at(-1), get = (k) => { const m = s.match(new RegExp(`${k}:\\s+(-?[\\d.]+|-inf)`)); return m && m[1] !== "-inf" ? +m[1] : null; }; return { I: get("I"), peak: get("Peak") }; }

/**
 * Writes the film's sound to `file` (WAV) at a calm level, -16 LUFS. moments: [{ t, kind, d, gain, pan }]; end: the
 * second the story closes, where the music comes home. song: { file, start } uses the user's own music instead.
 */
export function soundtrack({ file, seconds, end, tune = "felt", seed = "film", moments = [], song = null, level = -16 }) {
  const raw = `${file}.raw.wav`; let input = ["-i", raw], filter = `volume=0dB`;
  if (song) {
    const start = song.start ?? 0, has = Number(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", song.file], { encoding: "utf8" }).stdout) || 0;
    if (has < start + seconds) throw new Error(`The song is too short: the film needs ${seconds} s from second ${start}, and the file has ${has.toFixed(1)} s`);
    const own = loudness(song.file, ["-ss", String(start), "-t", String(seconds)]).I ?? -16; input = ["-ss", String(start), "-t", String(seconds), "-i", song.file, "-i", raw];
    filter = `[0:a]aresample=${SR},aformat=channel_layouts=stereo,volume=${clamp(-18 - own, -24, 24).toFixed(2)}dB,afade=t=in:d=0.05,afade=t=out:st=${end}:d=${(seconds - end - 0.05).toFixed(3)}:curve=qsin[a];[1:a]volume=-9dB[b];[a][b]amix=inputs=2:normalize=0:duration=longest`; tune = "none";
  }
  writeWav(compose({ seconds, end, tune, seed, moments }), raw);
  const quiet = !song && tune === "none"; // a few taps in a silent film must not be blown up to the level of music
  const mixed = `${file}.mix.wav`; run([...input, song ? "-filter_complex" : "-af", filter, "-t", String(seconds), "-c:a", "pcm_f32le", mixed]);
  const first = loudness(mixed); let gain = quiet ? min(level - (first.I ?? level), -6 - (first.peak ?? -6)) : level - (first.I ?? level), heard;
  for (let k = 0; k < 4; k++) { run(["-i", mixed, "-af", `volume=${gain.toFixed(2)}dB,aresample=192000,alimiter=limit=0.84:attack=2:release=80:level=disabled,aresample=${SR}`, "-ar", String(SR), "-c:a", "pcm_s16le", file]); heard = loudness(file); if (quiet || heard.I == null || abs(level - heard.I) < 0.3) break; gain += level - heard.I; }
  rmSync(raw, { force: true }); rmSync(mixed, { force: true });
  return { file, ...heard };
}
