// The film's sound. Its own part is made here: a low room tone, paper under every cut, the marker, one landing.
// With the user's song the tone goes, the paper stays quietly on top, and the cuts already sit on the song's beats.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { track, writeWav, SR } from "./synth.mjs";
import { analyze, decode } from "./beat.mjs";

const TAU = Math.PI * 2, run = (a) => spawnSync("ffmpeg", ["-y", "-nostdin", ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
/** How the film's sound is stored, and the loudest it may get once it is (dBFS, true peak). */
export const AAC = ["-c:a", "aac", "-b:a", "192k"], PEAK = -1.2;
export function loudness(file, cutArgs = []) { const r = run(["-hide_banner", ...cutArgs, "-i", file, "-vn", "-af", "ebur128=peak=true", "-f", "null", "-"]), end = (r.stderr ?? "").split("Summary:").at(-1), v = (k) => { const m = end.match(new RegExp(`${k}:\\s+(-?[\\d.]+|-inf)`)); return m && m[1] !== "-inf" ? +m[1] : null; }; return { I: v("I"), peak: v("Peak") }; }

export function own(ev, dur, file, { loop = false, song = false } = {}) {
  const tr = track(dur); let s = 77; const n = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff - 1), land = ev.find((e) => e.k === "land")?.t ?? dur, away = ev.find((e) => e.k === "pull")?.t ?? dur;
  // room tone: low notes that beat against each other; it leans in as the cuts run, stays under the held page and leaves as the camera does
  if (!song) { let a = 0; tr.add(0, (x) => { a += (n() - a) * 0.012; const rise = loop ? 0.8 : 0.45 + 0.55 * Math.min(1, x / land), gone = x > away ? Math.exp(-(x - away) * 1.1) : 1; return (Math.sin(TAU * 49 * x) * 0.6 + Math.sin(TAU * 73.4 * x + Math.sin(TAU * 0.31 * x)) * 0.32 + Math.sin(TAU * 98.3 * x) * 0.14 + Math.sin(TAU * 147.2 * x + 0.8 * Math.sin(TAU * 0.23 * x)) * 0.1 + Math.sin(TAU * 220.6 * x) * 0.035 * (1 + Math.sin(TAU * 0.4 * x)) + a * 2.6) * rise * gone; }, dur, 0.24); }
  const flick = (t, g, f) => { let lp = 0, hp = 0, pr = 0; const pan = n() * 0.3; tr.add(t, (x) => { const w = n(); lp += (w - lp) * f; hp = lp - pr; pr = lp; return (hp * 1.6 + lp * 0.5) * Math.exp(-x * 95) * Math.min(1, x * 1600); }, 0.06, g, pan); };
  const page = (t, len, g) => { let lp = 0, q = 0; tr.add(t, (x) => { const u = x / len, e = Math.sin(Math.PI * Math.min(1, u)) ** 1.5 * (0.55 + 0.45 * Math.sin(u * 23 + Math.sin(u * 61))); lp += (n() - lp) * (0.18 + 0.3 * u); q += (lp - q) * 0.05; return (lp - q) * e; }, len, g); };
  const thud = (t, g) => { let ph = 0; tr.add(t, (x) => { ph += (TAU * (44 + 70 * Math.exp(-x * 30))) / SR; return Math.sin(ph) * Math.exp(-x * 5.5) * Math.min(1, x * 300); }, 0.9, g); };
  for (const e of ev) {
    if (e.k === "cut") flick(e.t, 0.62 + (0.2 * ((e.n * 7) % 3)) / 2 + 0.06 * Math.max(0, e.frames - 2), 0.32 + (0.18 * ((e.n * 5) % 4)) / 3);
    if (e.k === "stop") { flick(e.t, 1.15, 0.42); thud(e.t, 0.26); }
    if (e.k === "mark") { let lp = 0, v1 = 0; tr.add(e.t, (x) => { const u = x / e.len, g = Math.sin(Math.PI * Math.min(1, u)) ** 0.7, w = 0.11 + 0.05 * u; lp += w * v1; const h = n() - lp - 0.35 * v1; v1 += w * h; return v1 * g * (0.7 + 0.3 * Math.sin(TAU * 71 * x)); }, e.len, 0.7); }
    if (e.k === "land") { flick(e.t, 1.4, 0.4); thud(e.t, 0.7); }
    if (e.k === "pull") page(e.t, Math.min(e.len, 1.5), 0.8);
  }
  writeWav(tr, file, { peak: 0.72, fade: loop ? 0.01 : 0.5 });
}

/** The song's beats. Refuses a song without a steady pulse rather than cutting against it. */
export function listen(file) { const a = analyze(decode(file)); return { beats: a.beats, downbeats: a.downbeats, strong: [...a.drops, ...a.sections.map((s) => s.start ?? s.t ?? s)].filter((t) => typeof t === "number"), bpm: a.bpm, steady: a.steady, end: a.duration ?? a.beats.at(-1) }; }
/** Where to start the song so the film lands `landBeat` beats later on the strongest bar line that leaves room for the ending. */
export function placeSong(song, landBeat, tail, start = null) {
  const { beats, downbeats, strong, end } = song, near = (list, t) => list.some((x) => Math.abs(x - t) < 0.09), nearest = (t) => beats.reduce((b, x, i) => (Math.abs(x - t) < Math.abs(beats[b] - t) ? i : b), 0);
  if (start != null) { const i = nearest(start); if (i + landBeat < beats.length && beats[i + landBeat] + tail <= end + 0.4) return i; return { error: `the song is too short after ${start} s: the film needs ${(beats[Math.min(beats.length - 1, landBeat)] - beats[0] + tail).toFixed(1)} s` }; }
  let best = null; for (let j = landBeat; j < beats.length; j++) { if (beats[j] + tail > end + 0.2) break; const score = (near(strong, beats[j]) ? 2 : 0) + (near(downbeats, beats[j]) ? 1 : 0) - (j - landBeat) * 0.002; if (!best || score > best.score) best = { score, i: j - landBeat }; }
  return best ? best.i : { error: `the song is too short: the film needs ${(landBeat * (60 / song.bpm) + tail).toFixed(1)} s of it` };
}

/** Lays the parts together and sets the level: -14 LUFS with a song, -16 without. */
export function mix({ dir, ownWav, song, dur, loop }) {
  const out = join(dir, "sound.wav"), want = song ? -14 : -16, raw = join(dir, "raw.wav");
  if (song) {
    const seg = ["-ss", song.at.toFixed(4), "-t", dur.toFixed(4)], L = loudness(song.file, seg), up = Math.max(-24, Math.min(24, -16 - (L.I ?? -16))), fade = loop ? "afade=t=in:d=0.012,afade=t=out:st=" + (dur - 0.012).toFixed(3) + ":d=0.012" : `afade=t=in:d=0.02,afade=t=out:st=${Math.max(0, dur - 1.6).toFixed(3)}:d=1.6:curve=qsin`;
    const r = run(["-v", "error", ...seg, "-i", song.file, "-i", ownWav, "-filter_complex", `[0:a]aresample=44100,aformat=channel_layouts=stereo,volume=${up.toFixed(2)}dB,${fade}[m];[1:a]volume=-11dB[p];[m][p]amix=inputs=2:normalize=0:duration=longest[o]`, "-map", "[o]", "-t", dur.toFixed(4), raw]); if (r.status) throw new Error(`FFmpeg couldn't mix the song: ${r.stderr.trim().split("\n").at(-1)}`);
  } else run(["-v", "error", "-i", ownWav, raw]);
  // the limiter takes a little away and the encoder lets sharp hits jump back over it, so measure what will really be heard and correct both
  const heard = join(dir, "heard.m4a"); let gain = 0, top = song ? 0.7 : 0.5;
  for (let k = 0; k < 8; k++) {
    const r = run(["-v", "error", "-i", raw, "-af", `volume=${gain.toFixed(2)}dB,aresample=48000,alimiter=limit=${top.toFixed(3)}:attack=2:release=60:level=disabled`, "-ar", "48000", out]); if (r.status) throw new Error(`FFmpeg couldn't write the sound: ${r.stderr.trim().split("\n").at(-1)}`);
    run(["-v", "error", "-i", out, ...AAC, heard]); const L = loudness(heard); if (L.I == null) break;
    const over = L.peak - PEAK, off = want - L.I; if (over <= 0 && Math.abs(off) < 0.4) break;
    if (over > 0) top = Math.max(0.2, top * 10 ** (-(over + 0.3) / 20)); if (Math.abs(off) >= 0.4) gain = Math.min(30, gain + off);
  }
  return { file: out, want };
}
