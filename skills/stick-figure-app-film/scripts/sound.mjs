// The film's sound, all made in code: a small plucked tune that tiptoes, runs and stops dead for each joke, and a sound for every hit.
// It reads the story's own list of events, so a sound can never drift away from what is on screen.
import { SR, track, writeWav } from "./synth.mjs";
import { rmSync } from "node:fs"; import { spawnSync } from "node:child_process";

const { sin, exp, PI, min, max, pow } = Math, TAU = 2 * PI, hz = (m) => 440 * 2 ** ((m - 69) / 12);

/** Every sound the film can make. `n` is the track, `rnd` a seeded noise source. */
export function kit(tr, rnd) {
  const K = {};
  K.pluck = (at, m, g = 0.3, pan = 0, len = 0.5) => { const f = hz(m), k = 5 + f / 160; tr.add(at, (x) => { let v = 0; for (let h = 1; h <= 6; h++) v += (sin(TAU * f * h * x * (1 + 0.0004 * h * h)) * exp(-x * k * (0.7 + 0.45 * h))) / pow(h, 1.15); return (v + (x < 0.005 ? rnd() * 0.25 : 0)) * min(1, x / 0.0015); }, len, g, pan); };
  K.mallet = (at, m, g = 0.25, pan = 0) => { const f = hz(m); tr.add(at, (x) => (sin(TAU * f * x) * exp(-x * 9) + 0.35 * sin(TAU * f * 3.93 * x) * exp(-x * 34) + 0.12 * sin(TAU * f * 9.2 * x) * exp(-x * 70)) * min(1, x / 0.001), 0.7, g, pan); };
  K.bass = (at, m, g = 0.34, len = 0.26) => { const f = hz(m); tr.add(at, (x) => (sin(TAU * f * x) + 0.35 * sin(TAU * 2 * f * x) + 0.12 * sin(TAU * 3 * f * x)) * exp(-x * 9) * min(1, x / 0.004), len, g); };
  const brush = (at, g = 0.1, len = 0.07, pan = 0.25) => { let p = 0; tr.add(at, (x) => { const n = rnd(), v = n - p; p = n; return v * exp((-x * 3.9) / len); }, len, g, pan); };
  K.brush = (at, d = 0.07, g = 0.1) => brush(at, g, d);
  K.kick = (at, g = 0.6, f0 = 130) => { let ph = 0; tr.add(at, (x) => { ph += (TAU * (44 + f0 * exp(-x * 34))) / SR; return sin(ph) * exp(-x * 11); }, 0.4, g); };
  K.thud = (at, g = 0.8, low = 48) => { let ph = 0, lp = 0; tr.add(at, (x) => { ph += (TAU * (low + 90 * exp(-x * 40))) / SR; lp += (rnd() - lp) * 0.16; return sin(ph) * exp(-x * 8.5) + lp * 1.1 * exp(-x * 22); }, 0.55, g); };
  K.slap = (at, g = 0.5, pan = 0) => { let lp = 0, p = 0; tr.add(at, (x) => { const n = rnd(), hp = n - p; p = n; lp += (hp - lp) * 0.55; return lp * exp(-x * 34) * (x < 0.02 ? 1.3 : 1); }, 0.2, g, pan); };
  K.whoosh = (at, d, g = 0.3, up = true, pan = 0) => { let a = 0, b = 0; tr.add(at, (x) => { const u = x / d, c = 0.03 + 0.26 * (up ? u : 1 - u); a += (rnd() - a) * c; b += (a - b) * c; return (a - b) * 4.2 * sin(PI * min(1, u)) ** 1.6; }, d, g, pan); };
  K.slide = (at, d, f0, f1, g = 0.16, vib = 0, wave = 0.12) => { let ph = 0; tr.add(at, (x) => { const u = x / d, f = f0 * pow(f1 / f0, u) * (1 + vib * sin(TAU * 7 * x)); ph += (TAU * f) / SR; return (sin(ph) + wave * sin(3 * ph) + 0.08 * sin(2 * ph)) * min(1, x / 0.02) * min(1, max(0, d - x) / 0.04); }, d, g); };
  K.boing = (at, f0, g = 0.35, d = 0.6, rate = 13) => { let ph = 0; tr.add(at, (x) => { ph += (TAU * f0 * (1 + 0.32 * exp(-x * 4) * sin(TAU * rate * x))) / SR; return (sin(ph) + 0.4 * sin(2.01 * ph) + 0.2 * sin(3.02 * ph)) * exp(-x * 6.5) * min(1, x / 0.002); }, d, g); };
  K.pop = (at, g = 0.4, f = 420) => { let ph = 0; tr.add(at, (x) => { ph += (TAU * f * (1 + 23.4 * x)) / SR; return sin(ph) * exp(-x * 38); }, 0.14, g); };
  K.ting = (at, g = 0.16, f = 2093) => tr.add(at, (x) => (sin(TAU * f * x) + 0.5 * sin(TAU * f * 2.76 * x) * exp(-x * 6)) * exp(-x * 5) * min(1, x / 0.001), 0.9, g, 0.15);
  K.creak = (at, d, g = 0.14) => { let ph = 0, ph2 = 0; tr.add(at, (x) => { const u = x / d; ph += (TAU * (150 + 230 * u * u)) / SR; ph2 += (TAU * (17 + 26 * u)) / SR; const s = ph % TAU; return (s / PI - 1) * 0.5 * (0.55 + 0.45 * sin(ph2)) * min(1, x / 0.05) * min(1, max(0, d - x) / 0.01) * (0.4 + 0.6 * u); }, max(0.02, d), g); };
  K.step = (at, g = 0.12, i = 0) => K.mallet(at, 74 + (i % 2) * 3, g, i % 2 ? 0.2 : -0.2);
  // a rasp in, a whistle out
  K.snore = (at, d, g = 0.1, inward = true) => { let lp = 0, ph = 0; tr.add(at, (x) => { const u = x / d, e = sin(PI * u) ** 1.3; lp += (rnd() - lp) * 0.1; ph += (TAU * (inward ? 74 + 26 * u : 880 - 260 * u)) / SR; return inward ? (lp * 3 + 0.6 * sin(ph)) * e * (0.45 + 0.55 * Math.abs(sin(TAU * 13 * x))) * 1.5 : (0.55 * sin(ph) + lp * 0.5) * e; }, d, g); };
  K.giggle = (at, g = 0.12) => [0, 0.075, 0.15, 0.23].forEach((d, i) => { let ph = 0; tr.add(at + d, (x) => { ph += (TAU * (620 - i * 46) * (1 + 0.5 * exp(-x * 30))) / SR; return (sin(ph) + 0.35 * sin(2 * ph) + 0.18 * sin(3 * ph)) * exp(-x * 30) * min(1, x / 0.004); }, 0.12, g * (1 - i * 0.13), 0.1); });
  K.straw = (at, g = 0.3) => { for (let i = 0; i < 26; i++) brush(at + 0.02 * i + 0.012 * rnd(), g * (0.5 - 0.016 * i), 0.05, rnd() * 0.5); };
  K.tick = (at, g = 0.3) => { K.mallet(at, 91, g * 0.7); K.mallet(at + 0.05, 96, g * 0.5); brush(at, g * 0.7, 0.03); };
  return K;
}

const TUNES = [
  { root: 0, ride: [36, 41, 43], run: [36, 43], line: [76, 79, 84, 84, 81, 79, 77, 81, 84, 86, 84, 81], tag: [79, 76, 77, 79, 81, 79, 72], sneak: [48, 55, 51, 50, 48, 55, 56, 55] },
  { root: -3, ride: [36, 45, 41, 43], run: [36, 45], line: [79, 76, 79, 81, 79, 76, 74, 76, 77, 79, 83, 86], tag: [76, 79, 81, 79, 76, 74, 72], sneak: [48, 51, 54, 55, 54, 51, 48, 47] },
  { root: 2, ride: [36, 38, 43, 43], run: [41, 43], line: [72, 76, 79, 76, 81, 79, 76, 74, 77, 81, 79, 83], tag: [72, 74, 76, 79, 77, 74, 72], sneak: [48, 48, 55, 54, 53, 51, 50, 47] },
];
const Q = 0.25, onGrid = (t) => Math.ceil(t / Q - 0.02) * Q;

/** The music under one stretch of the story. */
function mood(K, T, { t0, t1, mood: m }) {
  const r = T.root, go = (step, fn) => { for (let k = 0, at = onGrid(t0); at < t1 - 0.02; k++, at = onGrid(t0) + k * step) fn(at, k, (at - t0) / (t1 - t0)); }, beat = (at, k, bars, g) => { const c = bars[Math.floor(k / 4) % bars.length] + r; if (k % 2 === 0) { K.bass(at, c, 0.36 * g); K.kick(at, 0.34 * g); } else { K.pluck(at, c + 19, 0.17 * g, -0.25, 0.2); K.pluck(at, c + 24 + (c % 12 === 9 ? 3 : 4), 0.15 * g, 0.25, 0.2); K.brush(at, 0.07, 0.11 * g); } K.brush(at + 0.125, 0.06, 0.05 * g); };
  if (m === "sneak") go(Q, (at, k) => { K.pluck(at, T.sneak[k % 8] + r, 0.34, -0.1); K.pluck(at + 0.004, T.sneak[k % 8] + 12 + r, 0.12, 0.15); if (k % 2) K.brush(at, 0.06, 0.05); });
  if (m === "lullaby") go(Q * 2, (at, k) => { K.bass(at, [48, 55, 52, 55][k % 4] + r - 12, 0.26, 0.5); K.pluck(at, [72, 67, 76, 67, 74, 71, 72, 67][k % 8] + r, 0.17, 0.1, 0.9); K.mallet(at + Q, [64, 67, 64, 67][k % 4] + r, 0.07, -0.2); });
  if (m === "run") go(Q, (at, k) => { beat(at, k, T.run, 0.9); K.pluck(at, T.line[(k * 2) % 12] + r, 0.26, 0.05, 0.3); if (k % 2) K.pluck(at + 0.125, T.line[(k * 2 + 1) % 12] + r, 0.2, 0.05, 0.3); });
  if (m === "ride") go(Q, (at, k) => { beat(at, k, T.ride, 1); K.pluck(at, T.line[k % 12] + r, 0.27 * (k % 4 === 0 ? 1.2 : 1), 0.05, 0.42); if (k % 4 === 2) K.pluck(at + 0.125, T.line[(k + 1) % 12] + r, 0.2, 0.05, 0.3); });
  if (m === "work") go(Q, (at, k) => { K.bass(at, [36, 43][k % 2] + r, 0.34); if (k % 2) K.brush(at, 0.07, 0.09); else { K.pluck(at, 60 + r, 0.16, -0.2, 0.2); K.pluck(at, 67 + r, 0.14, 0.2, 0.2); } });
  if (m === "stairs") go(Q, (at, k) => { K.bass(at, [36, 38, 40, 41, 43, 45, 47, 48][k % 8] + r, 0.32); K.pluck(at, [72, 74, 76, 77, 79, 81, 83, 84][k % 8] + r, 0.24, 0.1, 0.3); K.brush(at + 0.125, 0.06, 0.06); });
  if (m === "friends") go(Q, (at, k, u) => { K.pluck(at, [60, 64, 67, 71, 72, 71, 67, 64][k % 8] + r, 0.2 + 0.05 * u, k % 2 ? 0.15 : -0.15, 0.6); if (k % 2 === 0) K.bass(at, [48, 41, 43, 43][(k / 2) % 4] + r - 12, 0.26); });
  if (m === "tag") { const start = onGrid(t0 + 0.7), at = [0, 1, 1.5, 2, 3, 4, 5].map((q) => start + q * Q); at.forEach((t, i) => { if (t > t1 - 0.5) return; K.pluck(t, T.tag[i] + r, 0.26, 0.08, 0.7); K.mallet(t, T.tag[i] - 12 + r, 0.1, -0.15); if (i < 6) { K.bass(t, [48, 55, 52, 53, 55, 55][i] - 12 + r, 0.3); K.brush(t + 0.125, 0.06, 0.06); } }); for (const n of [36, 48, 55, 64, 72, 76]) K.pluck(min(at[6], t1 - 0.6), n + r, 0.24, (n - 56) / 80, 1); }
}

const CHORDS = { chord: [[0, 72], [0, 76], [0.01, 79]], win: [[0, 60], [0.085, 67], [0.165, 72]], sting: [[0, 63], [0, 69], [0.01, 75]], tada: [[0, 67], [0.09, 72], [0.18, 76], [0.18, 79]], wall: [[0, 48], [0.045, 55], [0.045, 52], [0.09, 60], [0.09, 64]] };
export const SOUNDS = ["pluck", "mallet", "bass", "brush", "kick", "thud", "slap", "whoosh", "slide", "boing", "pop", "ting", "creak", "step", "snore", "giggle", "straw", "tick", ...Object.keys(CHORDS)];

/** Puts a whole story on a stereo track. */
export function score({ seconds, seed = 1, sounds, music }) {
  const tr = track(seconds); let s = (seed * 7919 + 17) & 0x7fffffff; const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1, K = kit(tr, rnd), T = TUNES[seed % TUNES.length];
  for (const m of music) mood(K, T, m);
  for (const [t, kind, ...a] of sounds) { if (!SOUNDS.includes(kind)) throw new Error(`the story asks for a sound that does not exist: ${kind}`); if (t < 0 || t > seconds) continue; if (CHORDS[kind]) CHORDS[kind].forEach(([d, m], i) => K[kind === "sting" ? "pluck" : "mallet"](t + d, m + T.root, (a[0] ?? 0.3) * (1 - i * 0.1), i % 2 ? 0.25 : -0.15)); else K[kind](t, ...a); }
  return tr;
}

const ff = (...a) => { const r = spawnSync("ffmpeg", a, { encoding: "utf8", maxBuffer: 1 << 26 }); if (r.status) throw new Error(`ffmpeg could not make the sound: ${String(r.stderr).slice(-300)}`); return r.stderr; };
/** Loudness of a file: { I: LUFS, peak: dBFS }. */
export function loudness(file) { const s = ff("-hide_banner", "-nostats", "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-").split("Summary:").at(-1), get = (k) => Number(s.match(new RegExp(`${k}:\\s+(-?[\\d.]+)`))?.[1] ?? NaN); return { I: get("I"), peak: get("Peak") }; }

/** Writes the finished sound at -16 LUFS with peaks under -3 dB. */
export function soundtrack(file, story) {
  const raw = file + ".raw.wav"; writeWav(score(story), raw, { peak: 1.5, fade: 0.5 });
  let g = 0, L; for (let k = 0; k < 6; k++) { ff("-loglevel", "error", "-y", "-i", raw, "-af", `highpass=f=32,volume=${g.toFixed(2)}dB,aresample=192000,alimiter=limit=0.7:attack=2:release=70:level=disabled,aresample=48000`, "-c:a", "pcm_s16le", file); L = loudness(file); if (Math.abs(-16 - L.I) < 0.25) break; g += -16 - L.I; }
  rmSync(raw); return L;
}
