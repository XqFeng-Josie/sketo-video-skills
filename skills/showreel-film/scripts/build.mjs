#!/usr/bin/env node
// showreel-film: reel.json -> the film.
//   node scripts/build.mjs reel.json --out out/ [--preview] [--scene 3] [--at 17.5]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { dirname, join, resolve } from "node:path";
import { check } from "./spec.mjs";
import { cuts, FPS, plan } from "./plan.mjs";
import { SCORE } from "./score.mjs";
import { AAC, compose, listen, loudness, mix, placeSong, TRACKS, writeWav } from "./sound.mjs";
import { checkCuts, checkFilm, checkFlash, checkSharp, checkSound, checkType, filmGrids, GRID, light, report } from "./checks.mjs";
import { stop, studio, tools } from "./studio.mjs";

const argv = process.argv.slice(2), flag = (k) => argv.includes(`--${k}`), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; }, input = argv.find((a, i) => !a.startsWith("--") && !["--out", "--scene", "--at"].includes(argv[i - 1]));
if (!input) stop(1, "usage: node scripts/build.mjs reel.json --out out/ [--preview] [--scene 3] [--at 17.5]");
if (!existsSync(input)) stop(1, `${input} not found`);
let raw; try { raw = JSON.parse(readFileSync(input, "utf8")); } catch (e) { stop(1, `${input} is not valid JSON: ${e.message}`); }
const fix = (l) => stop(1, `${input} needs fixing:\n${l.map((e) => `- ${e}`).join("\n")}`), { errors, warns, S } = check(raw, dirname(resolve(input))); if (S && !TRACKS[S.track]) errors.push(`track "${S.track}" is not one of ${Object.keys(TRACKS).join(", ")}`);
if (errors.length) fix(errors); for (const w of warns) console.log(`note: ${w}`); tools();
const out = resolve(opt("out") ?? join(dirname(resolve(input)), "out")), { W, H } = S, base = `${S.slug}-${S.format.replace(":", "x")}`, tall = H > W, checks = [], t0 = Date.now(); mkdirSync(out, { recursive: true });

// 1. the beat: the built-in track's, or the song's own
let fpb = TRACKS[S.track].framesPerBeat, song = null, a = null; if (S.music) { try { a = listen(S.music.file); } catch (e) { stop(3, `music: ${e.message}`); } fpb = (60 / a.bpm) * FPS; if (fpb < 10.5) { fpb *= 2; a.beats = a.beats.filter((_, i) => i % 2 === 0); a.bpm /= 2; } }
const P = plan(S.scenes, fpb); if (P.errors.length) fix(P.errors); let beatFrames = null;
if (a) { const at = placeSong(a, P.drop, P.beats, S.music.start); if (at.error) stop(1, `music: ${at.error}`); const last = a.beats.length - 1, t = (n) => a.beats[Math.min(last, at.i + n)] + Math.max(0, at.i + n - last) * (60 / a.bpm); beatFrames = Array.from({ length: P.beats + 2 }, (_, n) => Math.round((t(n) - a.beats[at.i]) * FPS)); song = { file: S.music.file, at: a.beats[at.i], bpm: a.bpm }; }
const frameOf = (b) => { if (!beatFrames) return Math.round(b * fpb); const i = Math.min(beatFrames.length - 2, Math.floor(b)); return Math.round(beatFrames[i] + (b - i) * (beatFrames[i + 1] - beatFrames[i])); }, total = frameOf(P.beats), dur = total / FPS, beatTime = (b) => (beatFrames ? frameOf(b) : b * fpb) / FPS;
if (dur > 90) stop(1, `the film would run ${Math.round(dur)} s. Keep it under 90: take out a scene`); if (dur > 50 || dur < 11) console.log(`note: the film runs ${dur.toFixed(0)} s; 20 to 35 s suits most showreels`);

// 2. the pieces, and the stage
const every = (s) => [...s.p.pieces, ...(s.p.sets ?? []).flatMap((x) => x.pieces)], shown = [...S.pieces], key = (q, p) => (p.kind === "clip" && q.start !== (p.start ?? 0) ? `${q.id}@${q.start}` : q.id);
for (const s of P.scenes) for (const q of every(s)) { const p = S.pieces.find((x) => x.id === q.id), k = key(q, p); if (!shown.some((x) => x.id === k)) shown.push({ ...p, id: k, start: q.start }); q.id = k; q.start = 0; } // a clip that starts elsewhere in this scene is prepared once more
const T = await studio({ W, H, font: S.look.fontFile }), spb = fpb / FPS, id = new Map(shown.map((p, i) => [p.id, i])), need = shown.map(() => 0);
for (const s of P.scenes) for (const q of every(s)) need[id.get(q.id)] = Math.max(need[id.get(q.id)], s.L * spb + 0.3);
const pieces = await T.prepare(shown, { fps: FPS, seconds: (i) => need[i], max: tall ? 2400 : 2560 });
for (const s of P.scenes) { for (const q of every(s)) { q.i = id.get(q.id); const { box } = pieces[q.i]; q.at = [(q.at[0] - box[0]) / box[2], (q.at[1] - box[1]) / box[3]].map((v) => Math.min(1, Math.max(0, v))); if (q.r) q.r /= box[2]; } if (s.p.logoId) s.p.logo = id.get(s.p.logoId); }
const bright = (q) => pieces[q.i].grid.reduce((x, y) => x + y, 0); for (const s of P.scenes) if (s.type === "pile") s.p.pieces.sort((x, y) => bright(x) - bright(y)); // dark to light, so quick prints don't flicker
const film = { W, H, fps: FPS, fpb, spb, beatFrames, look: S.look, name: S.name, tag: S.tag, notes: S.notes, pieces, scenes: P.scenes };
await T.go("/stage.html", "!!window.stage"); await T.size(W, H); try { await T.call("stage.setup", film); } catch (e) { stop(2, `Chrome can't draw the film here: ${e.message}`); }
const px = (f, n) => T.px(`stage.frame(${f}, ${n}, "/px")`), still = (buf, to, w) => spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "-", "-vf", `vflip${w ? `,scale=${w}:-2` : ""}`, "-frames:v", "1", "-q:v", "2", to], { input: buf });
const named = (s) => `scenes[${s.i}] ${s.type}`, clock = (b) => `${beatTime(b).toFixed(1)} s`, done = (files) => { checks.push(checkType(sizes, Math.min(W, H)), checkSharp(enlarged, shown)); writeFileSync(join(out, "quality-report.md"), report(S.name, meta, checks, files)); for (const c of checks) console.log(`${c.ok ? (c.warn ? "warn" : "ok  ") : "FAIL"} ${c.id}: ${c.detail}`); console.log(`${files.map((f) => join(out, f)).join("\n")}\n${Math.round((Date.now() - t0) / 1000)} s`); process.exit(checks.every((c) => c.ok) ? 0 : 3); };
const sizes = await T.call("stage.sizes"), meta = [`${P.scenes.length} scenes, ${P.beats} beats, ${dur.toFixed(1)} s, ${W}×${H} at ${FPS} frames a second`, `${S.pieces.length} pieces used${S.left.length ? `; ${S.left.length} left out: ${S.left.slice(0, 12).join(", ")}${S.left.length > 12 ? "…" : ""}` : ""}`, `Look: ${S.look.name}; mark: ${S.look.mark}`, song ? `Sound: your song from ${song.at.toFixed(1)} s, ${song.bpm.toFixed(0)} bpm, with quiet touches on what moves` : `Sound: "${S.track}", made for this film, ${((60 * FPS) / fpb).toFixed(0)} bpm`]; let enlarged = {};
const grab = async (list, dir) => { const o = []; for (const [k, b] of list.entries()) { const to = `${dir}-${k}.jpg`; still(await px(frameOf(b), 1), join(T.tmp, to), 640); o.push({ to, b }); } enlarged = await T.call("stage.enlarged"); return o; }, wide = tall ? 170 : W === H || S.format === "4:5" ? 220 : 300;

if (opt("at") != null) { const b = +opt("at"), f = `${base}-beat-${b}.jpg`; still(await px(frameOf(b), 8), join(out, f)); console.log(join(out, f)); process.exit(0); }
if (opt("scene") != null) { // one scene, four stills a beat, to work on it
  const s = P.scenes[+opt("scene")]; if (!s) stop(1, `there is no scene ${opt("scene")}; they run from 0 to ${P.scenes.length - 1}`); const l = await grab(Array.from({ length: Math.ceil(s.L * 4) }, (_, k) => s.from + k / 4 + 0.05), "s"), f = `${base}-scene-${s.i}.jpg`;
  await T.sheet(`<h2 style="margin:0 0 10px">${named(s)}, beats ${s.from} to ${s.from + s.L}</h2><div style="display:flex;flex-wrap:wrap;gap:8px">${l.map((x) => `<figure><img width="${wide * 1.4}" src="/tmp/${x.to}">beat ${(x.b - s.from - 0.05).toFixed(2)}</figure>`).join("")}</div>`, 1800, join(out, f)); console.log(join(out, f)); process.exit(0);
}
if (flag("preview")) { // every scene, one still a beat
  const files = []; let html = "", n = 0, sheet = 1; const flush = async () => { if (!html) return; const f = `${base}-preview-${sheet++}.jpg`; await T.sheet(html, 1900, join(out, f)); files.push(f); html = ""; n = 0; }; const rows = [];
  for (const s of P.scenes) rows.push([s, await grab(Array.from({ length: Math.max(1, Math.floor(s.L)) }, (_, k) => s.from + k + 0.62), `v${s.i}`)]);
  for (const [s, l] of rows) { html += `<h3 style="margin:14px 0 6px">${named(s)}${s.p.lines.length ? `: ${s.p.lines.join(" / ").replace(/</g, "&lt;")}` : ""} <span style="font-weight:400">(${s.via === "cut" ? "" : `${s.via}, `}beats ${s.from} to ${s.from + s.L}, ${clock(s.from)})</span></h3><div style="display:flex;flex-wrap:wrap;gap:8px">${l.map((x) => `<img width="${wide}" src="/tmp/${x.to}">`).join("")}</div>`; n += Math.ceil(l.length / 6); if (n >= (tall ? 3 : 7)) await flush(); } await flush(); done(files);
}

// 3. film it
const raw_ = join(T.tmp, "own.wav"); writeWav(compose({ track: S.track, seconds: dur, beatTime, beats: P.beats, sections: P.sections, events: P.events, song: Boolean(song) }), raw_); const snd = mix({ dir: T.tmp, ownWav: raw_, song, dur }), name = `${base}.mp4`, to = join(out, name);
const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-framerate", String(FPS), "-blocksize", String(W * H * 4), "-i", "-", "-i", snd.file, "-map", "0:v", "-map", "1:a", "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-maxrate", "14M", "-bufsize", "28M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", ...AAC, "-t", dur.toFixed(4), "-movflags", "+faststart", to], { stdio: ["pipe", "ignore", "pipe"] }); let grumbles = ""; ff.stderr.on("data", (d) => { grumbles += String(d).split("\n").filter((l) => l.trim() && !l.startsWith("Truncating packet")).join("\n"); });
const star = P.scenes.find((s) => s.type === "name") ?? P.scenes.find((s) => ["ring", "wall", "collage", "contact"].includes(s.type)) ?? P.scenes[1], best = S.poster ?? star.from + (star.type === "name" && star.p.pieces.length ? SCORE.name.t(star.p, star.L, fpb).swap + 0.35 : star.L * 0.62), pf = Math.min(total - 1, frameOf(best));
for (let f = 0; f < total; f++) { const buf = await px(f, 8); if (f === pf) still(buf, join(out, `${base}-poster.jpg`)); if (!ff.stdin.write(buf)) await once(ff.stdin, "drain"); if (f && f % 150 === 0) console.log(`${f} of ${total} frames`); } ff.stdin.end(); const [code] = await once(ff, "close"); if (code) stop(3, `FFmpeg couldn't write the film: ${grumbles.trim()}`); enlarged = await T.call("stage.enlarged");
spawnSync("ffmpeg", ["-y", "-v", "error", "-i", to, "-vf", `fps=2,scale=${tall ? 200 : 380}:-2,tile=${tall ? 10 : 6}x${Math.ceil(Math.ceil(dur * 2) / (tall ? 10 : 6))}:color=white`, "-frames:v", "1", "-q:v", "3", join(out, `${base}-sheet.jpg`)]);
const grids = filmGrids(to, GRID(W, H), [W, H]); checks.push(checkFilm(grids.length, total, dur), checkCuts(grids, cuts(P, frameOf)), checkFlash(grids.map(light)), checkSound(loudness(to), snd.want));
writeFileSync(join(out, "reel.resolved.json"), JSON.stringify({ name: S.name, format: S.format, look: S.look, seconds: +dur.toFixed(2), beats: P.beats, bpm: +((60 * FPS) / fpb).toFixed(2), song: song && { at: +song.at.toFixed(3) }, scenes: P.scenes.map((s) => ({ scene: s.type, via: s.via, from: s.from, beats: s.L, at: +beatTime(s.from).toFixed(3), pieces: every(s).map((q) => q.id) })) }, null, 1)); done([name, `${base}-poster.jpg`, `${base}-sheet.jpg`, "reel.resolved.json"]);
