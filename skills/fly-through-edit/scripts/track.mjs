// The film's sound: music made for its length, air rushing past on every flight, and the clips' own sound where it is wanted.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { clipTime } from "./plan.mjs";
import { compose, mix, SR, writeWav } from "./sound.mjs";

/** How busy the music is under each shot: quiet at the start, full in the middle, open at the end. */
export function sections(P, loop) {
  const n = P.shots.length, top = P.shots.findIndex((s) => s.drop), peak = top > 0 ? top : Math.max(1, Math.round(n * 0.55)); return P.shots.map((s, i) => ({ from: s.land, to: s.land + s.beats, energy: i === 0 ? 0 : i === n - 1 ? (loop ? 1 : 2) : i === peak - 1 && n > 4 ? 1 : i >= peak ? 3 : 2 }));
}
export function events(P, loop) {
  const l = P.moves.map((m) => ({ b: m.from, k: m.kind === "back" ? "close" : "open", d: m.d })), top = P.shots.find((s) => s.drop && s.land); if (top) l.push({ b: top.land, k: "drop" }); for (const s of P.shots) if (s.word && s.land && !s.drop) l.push({ b: s.land, k: "land" }); if (P.shots[0].word) l.push({ b: 0, k: "land" });
  const last = P.shots.at(-1); l.push({ b: loop ? Math.max(last.land + 1, Math.floor(P.moves.at(-1).from) - 1) : Math.max(last.land + 1, P.beats - Math.max(3, Math.min(4, Math.floor(last.beats / 2)))), k: "end" }); return l;
}
const run = (a) => spawnSync("ffmpeg", ["-y", "-nostdin", "-v", "error", ...a], { encoding: "utf8", maxBuffer: 1 << 26 });
export function soundtrack({ P, S, time, dur, song, dir }) {
  const own = join(dir, "own.wav"); writeWav(compose({ track: S.track, seconds: dur, beatTime: time, beats: P.beats, sections: sections(P, S.loop), events: events(P, S.loop), song: Boolean(song) }), own); const clips = P.shots.map((s, i) => ({ s, i })).filter(({ s }) => s.kind === "clip" && s.sound > 0 && s.hasSound); if (!clips.length) return mix({ dir, ownWav: own, song, dur });
  const args = ["-i", own], f = [], names = ["[0:a]"]; for (const [k, { s, i }] of clips.entries()) {
    const at = clipTime(P, i, time), a = Math.max(0, at.start), z = Math.min(dur, at.end), len = z - a, tempo = []; let v = Math.min(4, Math.max(0.25, at.speed)); while (v > 2) { tempo.push("atempo=2"); v /= 2; } while (v < 0.5) { tempo.push("atempo=0.5"); v /= 0.5; } tempo.push(`atempo=${v.toFixed(5)}`);
    const into = Math.min(0.6, len / 3), out = Math.min(0.7, len / 3); args.push("-ss", String(s.from), "-t", String(s.to - s.from), "-i", s.file); f.push(`[${k + 1}:a:0]aresample=${SR},aformat=channel_layouts=stereo,${tempo.join(",")},loudnorm=I=-20:TP=-3,aresample=${SR},apad,atrim=0:${len.toFixed(3)},afade=t=in:d=${into.toFixed(2)},afade=t=out:st=${(len - out).toFixed(3)}:d=${out.toFixed(2)},volume=${s.sound},adelay=${Math.round(a * 1000)}:all=1[c${k}]`); names.push(`[c${k}]`);
  }
  const both = join(dir, "both.wav"), r = run([...args, "-filter_complex", `${f.join(";")};${names.join("")}amix=inputs=${names.length}:normalize=0:duration=first[o]`, "-map", "[o]", "-c:a", "pcm_f32le", both]); if (r.status) throw new Error(`the clips' sound couldn't be used: ${r.stderr.trim().split("\n").at(-1)}`); return mix({ dir, ownWav: both, song, dur });
}
