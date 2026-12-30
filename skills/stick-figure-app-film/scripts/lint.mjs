// Looks at the finished film itself: empty or frozen stretches, the right size and length, sound at the right level, a closing picture
// with air around it. Each check answers with the second it is about.
import { spawnSync } from "node:child_process";
const run = (cmd, args) => { const r = spawnSync(cmd, args, { maxBuffer: 1 << 28 }); if (r.status !== 0) throw new Error(`${cmd}: ${String(r.stderr ?? r.error).trim().split("\n").at(-1)}`); return r.stdout; };
export const LIMITS = { empty: 2.2, same: 0.12, frozen: 1.25, rim: 7, loud: [-17.2, -14.8], peak: -0.9 };

export function facts(file) { const j = JSON.parse(run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", file])), v = j.streams.find((s) => s.codec_type === "video"), a = j.streams.find((s) => s.codec_type === "audio"), [n, d] = (v?.avg_frame_rate ?? "0/1").split("/").map(Number); return { w: v?.width, h: v?.height, fps: n / d, seconds: Number(j.format.duration), sound: Boolean(a), bytes: Number(j.format.size) }; }
/** small grey pictures of the film, eight a second */
function greys(file, w = 96, h = 54, fps = 8) { const b = run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-an", "-vf", `fps=${fps},scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]), n = Math.floor(b.length / (w * h)); return Array.from({ length: n }, (_, i) => ({ t: i / fps, p: b.subarray(i * w * h, (i + 1) * w * h) })); }
const spread = (p) => { let s = 0, q = 0; for (const v of p) { s += v; q += v * v; } return Math.sqrt(Math.max(0, q / p.length - (s / p.length) ** 2)); };

export function lintFilm(file, want, loud = null) {
  const bad = [], F = facts(file), L = LIMITS; if (F.w !== want.w || F.h !== want.h) bad.push(`the film is ${F.w} x ${F.h}, not ${want.w} x ${want.h}`); if (Math.abs(F.seconds - want.seconds) > 0.12) bad.push(`the film is ${F.seconds.toFixed(2)} s long, not ${want.seconds} s`); if (want.sound !== F.sound) bad.push(want.sound ? "the film has no sound" : "the film has a sound track although none was asked for");
  const G = greys(file); let empty = null, still = 0, from = 0, was = null; for (const g of G) { if (spread(g.p) < L.empty) empty ??= g.t; if (was) { let d = 0; for (let i = 0; i < g.p.length; i++) d += Math.abs(g.p[i] - was[i]); if (d / g.p.length < L.same) { if (!still) from = g.t; still += 1 / 8; if (still > L.frozen) { bad.push(`the picture stands still from ${from.toFixed(1)} s`); still = -1e9; } } else still = 0; } was = g.p; } if (empty != null) bad.push(`the picture is empty at ${empty.toFixed(1)} s`);
  if (loud) { if (loud.I < L.loud[0] || loud.I > L.loud[1]) bad.push(`the sound is at ${loud.I} LUFS; it should be near -16`); if (loud.peak > L.peak) bad.push(`the sound peaks at ${loud.peak} dB`); }
  return { bad, facts: F };
}
/** The closing picture is the cover: nothing may touch its rim. */
export function lintCover(file) { const w = 240, h = 240, b = run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]), rim = []; for (let i = 0; i < w; i++) rim.push(b[i], b[(h - 1) * w + i]); for (let i = 0; i < h; i++) rim.push(b[i * w], b[i * w + w - 1]); const bad = []; if (spread(b) < 6) bad.push("the cover is empty"); if (spread(rim) > LIMITS.rim) bad.push("something touches the edge of the cover"); return bad; }

/** Both channels of a file's sound, one after the other sample by sample, at 48 kHz. */
const samples = (file) => { const b = run("ffmpeg", ["-hide_banner", "-loglevel", "error", "-i", file, "-vn", "-ac", "2", "-ar", "48000", "-f", "f32le", "-"]); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~7))); };
/** An encoder can add clicks that were never in the sound. Compares the film with the WAV it was made from, in steps of 5 ms:
 *  nowhere may the difference be as loud as the sound within 20 ms of it. Below -60 dB nobody hears it. */
export function lintSound(film, wav) {
  const a = samples(film), b = samples(wav), W = 480, near = 4, n = Math.floor(Math.min(a.length, b.length) / W) - 10, err = new Float64Array(Math.max(0, n)), snd = new Float64Array(Math.max(0, n)), dB = (v) => 10 * Math.log10(v + 1e-12), bad = []; if (n < 1) return { bad: ["the film's sound is empty"], worst: null, at: null };
  for (let i = 0; i < n; i++) { let e = 0, q = 0; for (let k = i * W; k < (i + 1) * W; k++) { const d = a[k] - b[k]; e += d * d; q += b[k] * b[k]; } err[i] = e / W; snd[i] = q / W; }
  let worst = -Infinity, at = 0; for (let i = 0; i < n; i++) { if (dB(err[i]) < -60) continue; let loud = 0; for (let k = Math.max(0, i - near); k <= Math.min(n - 1, i + near); k++) loud = Math.max(loud, snd[k]); const r = dB(err[i]) - dB(loud); if (r > worst) { worst = r; at = (i * W) / 96000; } }
  if (worst >= 0) bad.push(`the encoder added a noise at ${at.toFixed(2)} s that is not in the sound (${worst.toFixed(0)} dB over what plays there); update FFmpeg, or use "sound": "off" and add your own`);
  return { bad, worst: worst === -Infinity ? null : +worst.toFixed(1), at: worst === -Infinity ? null : +at.toFixed(2) };
}
