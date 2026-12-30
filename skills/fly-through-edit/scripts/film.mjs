// fly.json -> everything the stage needs: the beat, the plan in film frames, the clips' pictures, the openings.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { cover } from "../assets/geometry.mjs";
import { FONTS } from "./looks.mjs";
import { frames, probe, readable, several } from "./media.mjs";
import { clipTime, FPS, plan } from "./plan.mjs";
import { listen, placeSong, TRACKS } from "./sound.mjs";
import { check } from "./spec.mjs";
import { stop, studio, tools } from "./studio.mjs";

export function read(input) {
  if (!existsSync(input)) stop(1, `${input} not found`); let raw; try { raw = JSON.parse(readFileSync(input, "utf8")); } catch (e) { stop(1, `${input} is not valid JSON: ${e.message}`); } tools(); const seen = new Map(), look = (f) => { if (!seen.has(f)) seen.set(f, probe(f)); return seen.get(f); };
  const { errors, warns, S } = check(raw, dirname(resolve(input)), look); if (errors.length) stop(1, `${input} needs fixing:\n${errors.map((e) => `- ${e}`).join("\n")}`); for (const w of warns) console.log(`note: ${w}`); return S;
}
/** scale: 1 for the film, smaller for a quick draft. */
export async function prepare(S, scale = 1) {
  // the beat: the built-in track's, or the song's own
  let fpb = TRACKS[S.track].framesPerBeat, song = null, bf = null, P;
  if (S.music) {
    let a; try { a = listen(S.music.file); } catch (e) { stop(3, `music: ${e.message}`); } fpb = (60 / a.bpm) * FPS; if (fpb < 10.5) { fpb *= 2; a.beats = a.beats.filter((_, i) => i % 2 === 0); a.bpm /= 2; } P = plan(S, fpb); const drop = P.shots.find((s) => s.drop)?.land ?? P.moves[Math.min(1, P.moves.length - 1)].land, at = placeSong(a, drop, P.beats, S.music.start); if (at.error) stop(1, `music: ${at.error}`);
    const last = a.beats.length - 1, t = (n) => a.beats[Math.min(last, at.i + n)] + Math.max(0, at.i + n - last) * (60 / a.bpm); bf = Array.from({ length: P.beats + 3 }, (_, n) => Math.round((t(n) - a.beats[at.i]) * FPS)); song = { file: S.music.file, at: a.beats[at.i], bpm: a.bpm };
  } else P = plan(S, fpb);
  const frameOf = (b) => { if (!bf) return Math.round(b * fpb * 1000) / 1000; const i = Math.max(0, Math.min(bf.length - 2, Math.floor(b))); return bf[i] + (b - i) * (bf[i + 1] - bf[i]); }, time = (b) => frameOf(b) / FPS, total = Math.round(frameOf(P.beats)), W = 2 * Math.round((S.W * scale) / 2), H = 2 * Math.round((S.H * scale) / 2);
  const files = {}, T = await studio({ W, H, files }), f = FONTS[S.look.font], font = S.look.fontFile ? { weight: 600, ls: -0.02, small: 500, range: "100 900" } : f, faces = [["big", "/font/big", { weight: font.range, ...(font.stretchRange ? { stretch: font.stretchRange } : {}) }]], fonts = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/fonts"); files["/font/big"] = S.look.fontFile ?? join(fonts, f.file); if (font.smallFont) { files["/font/small"] = join(fonts, FONTS[font.smallFont].file); faces.push(["small", "/font/small", { weight: FONTS[font.smallFont].range }]); }
  const moves = P.moves.map((m) => ({ ...m, roll: P.shots[m.kind === "back" ? m.to : m.i].roll, f0: frameOf(m.from), f1: Math.round(frameOf(m.land)) })), speeds = [], jobs = P.shots.map((s, i) => async () => {
    const o = { kind: s.kind, w: s.w, h: s.h, focus: s.focus, leave: s.leave, in: s.in, out: s.out, word: s.word, small: s.small, at: s.at, size: s.size, color: s.color, label: s.label, sub: s.sub, corner: s.corner }; if (s.kind === "photo") { const u = `/src/${i}`; files[u] = readable(s.file, T.tmp, i); return { ...o, url: u }; }
    const at = clipTime(P, i, time); speeds.push({ i, speed: at.speed }); const a = cover([s.w, s.h], [W, H], s.focus), b = cover([s.w, s.h], [W, H], s.leave ?? s.focus), dir = join(T.tmp, `clip-${i}`); mkdirSync(dir); let g; try { g = await frames(s, dir, Math.min(3840, (1.35 * W * s.w) / Math.min(a.w, b.w)), at.speed); } catch (e) { stop(3, e.message); }
    const pic = (t) => Math.max(0, Math.min(g.n - 1, Math.round((t - s.from) * g.fps))), f0 = Math.max(0, Math.floor(at.start * FPS)), f1 = Math.ceil(at.end * FPS) + 1, pick = [{ f0, i: Array.from({ length: f1 - f0 + 1 }, (_, k) => pic(at((f0 + k) / FPS))) }]; if (S.loop && i === 0) { const z = Math.floor(moves.at(-1).f0) - 12; pick.push({ f0: z, i: Array.from({ length: total - z + 2 }, (_, k) => pic(at.seen((z + k) / FPS))) }); } return { ...o, url: `/tmp/clip-${i}`, count: g.n, pick };
  }), shots = await several(jobs);
  const film = { W, H, fps: FPS, total, loop: S.loop, look: { paper: S.look.paper, ink: S.look.ink, label: S.look.label }, font, faces, shots, moves }; await T.size(W, H); await T.go("/stage.html", "!!window.stage"); let found; try { found = await T.call("stage.setup", film); } catch (e) { stop(3, `the stage could not be set up: ${e.message}`); } if (!found) stop(3, "the stage could not be set up");
  for (const [i, s] of P.shots.entries()) { const own = Math.min(cover([s.w, s.h], [S.W, S.H], s.focus).w, cover([s.w, s.h], [S.W, S.H], s.leave ?? s.focus).w) / S.W; found.shots[i].fine = scale < 1 ? own : Math.min(own, found.shots[i].fine); } // the file's own points to one of the film's
  return { P, T, W, H, total, fpb, time, song, found, moves, speeds, dur: total / FPS };
}
