// The film's sound, made in code: a small tune, and a knock for every thing that arrives, deeper the bigger it is.
// The knocks are of the room's own material. They come from the plan, so they can't drift away from the picture.
import { spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import { SR, TUNES as ALL, compose, loudness, writeWav } from "./calm.mjs";
import { dice } from "./kit/soft.mjs";

export const TUNES = Object.keys(ALL).filter((k) => k !== "none");
const { sin, exp, PI, min, max } = Math, TAU = 2 * PI;
/** How each material answers a knock: [how much higher than the ground note, how loud, how fast it dies], and the click before it. */
const RING = {
  wood: { modes: [[1, 1, 26], [2.71, 0.5, 42], [5.15, 0.22, 70]], click: 0.35, low: 0.3 },
  wool: { modes: [[1, 1, 30], [1.6, 0.25, 46]], click: 0.1, low: 0.75 },
  china: { modes: [[2, 0.7, 13], [5.4, 0.42, 17], [8.9, 0.2, 24]], click: 0.22, low: 0.22 },
  plywood: { modes: [[1, 0.9, 38], [2.2, 0.6, 52], [3.9, 0.35, 74], [6.6, 0.12, 90]], click: 0.5, low: 0.22 },
};
export const MATERIALS = Object.keys(RING);
function put(out, t, d, g, pan, fn) { const a = ((pan + 1) * PI) / 4, L = Math.cos(a) * Math.SQRT2 * g, R = sin(a) * Math.SQRT2 * g, o = Math.round(t * SR), n = min(Math.round(d * SR), out[0].length - o); for (let i = 0; i < n; i++) { if (o + i < 0) { fn(i / SR); continue; } const v = fn(i / SR); out[0][o + i] += v * L; out[1][o + i] += v * R; } }
/** big: 0 the smallest thing of the film, 1 the largest. */
export function knock(out, r, { t, big = 0, gain = 1, pan = 0, of = "wood" }) {
  const k = RING[of] ?? RING.wood, f = 760 * 0.16 ** big, long = 0.22 + 0.5 * big; let lp = 0, ph = 0;
  put(out, t, long, 0.3 * gain, pan, (x) => { let v = 0; for (const [h, a, die] of k.modes) if (f * h < 9000) v += a * sin(TAU * f * h * x) * exp(-x * die * (1.25 - 0.75 * big)); const n = r() * 2 - 1; lp += (n - lp) * 0.35; ph += (TAU * (46 + 60 * exp(-x * 38))) / SR; return (v * 0.55 + lp * k.click * exp(-x * 190) * 2 + sin(ph) * (k.low + 0.75 * big) * exp(-x * (16 - 8 * big)) * min(1, x / 0.004)) * min(1, x / 0.0012) * min(1, max(0, long - x) / 0.03); });
}
/** A rocket: low noise that swells and moves away. */
const rumble = (out, r, { t, d, gain = 1 }) => { let a = 0, b = 0, c = 0; put(out, t, d, 0.55 * gain, 0.35, (x) => { const u = x / d, n = r() * 2 - 1; a += (n - a) * 0.05; b += (a - b) * 0.09; c += (n - c) * 0.012; return (b * 2.6 + c * 4.2) * min(1, x / 0.5) * (1 - u) ** 1.3 * (0.86 + 0.14 * sin(TAU * 11 * x + 3 * sin(TAU * 2.3 * x))); }); };

const ff = (...a) => { const r = spawnSync("ffmpeg", ["-y", "-nostdin", "-hide_banner", "-loglevel", "error", ...a], { encoding: "utf8", maxBuffer: 1 << 26 }); if (r.error || r.status) throw new Error(`FFmpeg couldn't make the sound: ${r.error?.message ?? r.stderr.slice(-300)}`); };
/** Writes a WAV at -16 LUFS. music: a tune's name, or false for the knocks alone. */
export function soundtrack(file, plan, { music, of = "wood", seed = "film" }) {
  const { seconds, moments, tune: end } = plan, tune = music === false ? "none" : music, c = compose({ seconds, end: min(end + 0.4, seconds - 1), tune, seed, moments: moments.filter((m) => ["wind", "bell"].includes(m.kind)).map((m) => ({ ...m, gain: (m.gain ?? 1) * 0.8 })) }), out = [c.L, c.R], r = dice(11);
  if (tune === "none") for (const x of out) for (let i = 0; i < x.length; i++) x[i] *= 0.25;
  for (const m of [...moments].sort((a, b) => a.t - b.t)) { if (m.kind === "knock") knock(out, r, { ...m, of }); if (m.kind === "pin") knock(out, r, { ...m, big: 0.05, gain: (m.gain ?? 1) * 0.7, of }); if (m.kind === "set") knock(out, r, { ...m, big: 0.5, of }); if (m.kind === "step") knock(out, r, { ...m, big: 0.22, gain: (m.gain ?? 1) * 0.42, of }); if (m.kind === "rumble") rumble(out, r, m); }
  const n = c.L.length, tail = Math.round(0.35 * SR); for (const x of out) for (let i = 0; i < tail; i++) x[n - 1 - i] *= i / tail;
  let top = 0; for (const x of out) for (const v of x) top = max(top, Math.abs(v)); for (const x of out) for (let i = 0; i < n; i++) x[i] *= 0.85 / top;
  const raw = `${file}.raw.wav`; writeWav({ L: c.L, R: c.R }, raw); const first = loudness(raw), want = tune === "none" ? min(-20, (first.I ?? -20) + 6) : -16; let g = want - (first.I ?? -16), heard = first; for (let k = 0; k < 5; k++) { ff("-i", raw, "-af", `volume=${g.toFixed(2)}dB,aresample=192000,alimiter=limit=0.74:attack=2:release=80:level=disabled,aresample=${SR}`, "-c:a", "pcm_s16le", file); heard = loudness(file); if (Math.abs(want - heard.I) < 0.3) break; g += want - heard.I; } rmSync(raw, { force: true }); return heard;
}

/** Frames and sound to an MP4. The fast AAC coder, without intensity stereo: the default one leaves noises after hard knocks. */
export function encode(frames, wav, file, fps) { ff("-framerate", String(fps), "-i", `${frames}/%05d.png`, "-i", wav, "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-maxrate", "5M", "-bufsize", "10M", "-threads", "4", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-c:a", "aac", "-aac_coder", "fast", "-aac_is", "0", "-b:a", "320k", "-movflags", "+faststart", file); return file; }
const pcm = (file) => { const r = spawnSync("ffmpeg", ["-nostdin", "-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"], { maxBuffer: 1 << 28 }); if (r.status) throw new Error(`FFmpeg couldn't read the sound of ${file}`); return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~3))); };
/** Compares the sound in the film with the sound that went in: nowhere may the difference be as loud as what is heard around it. Returns the smallest distance in dB. */
export function same(wav, mp4) {
  const a = pcm(wav), b = pcm(mp4), w = Math.round(0.005 * SR), near = Math.round(0.02 * SR); let shift = 0, best = Infinity; for (let s = -2100; s <= 2100; s += 1) { let e = 0; for (let i = 60000; i < 64000; i += 7) { const q = (b[i + s] ?? 0) - a[i]; e += q * q; } if (e < best) { best = e; shift = s; } }
  let worst = Infinity, at = 0; const n = min(a.length, b.length - shift) - near, own = new Float64Array(a.length + 1); for (let i = 0; i < a.length; i++) own[i + 1] = own[i] + a[i] * a[i]; for (let i = near; i + w < n; i += w) { let e = 0; for (let k = 0; k < w; k++) { const q = (b[i + k + shift] ?? 0) - a[i + k]; e += q * q; } const err = e / w; if (err < 1e-9) continue; const heard = (own[i + w + near] - own[i - near]) / (w + 2 * near), d = 10 * Math.log10((heard + 1e-12) / err); if (d < worst) { worst = d; at = i / SR; } } return { margin: worst, at, shift };
}
