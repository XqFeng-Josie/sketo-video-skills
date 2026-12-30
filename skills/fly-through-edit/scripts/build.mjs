#!/usr/bin/env node
// fly-through-edit: fly.json -> the film.
//   node scripts/build.mjs fly.json --out out/ [--preview | --draft] [--at 12.5]
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { checkEncoder, checkFilm, checkFlash, checkJoins, checkLoop, checkOpenings, checkSharp, checkSound, checkSpeed, checkStill, checkWords, filmGrids, GRID, light, report } from "./checks.mjs";
import { prepare, read } from "./film.mjs";
import { FPS } from "./plan.mjs";
import { AAC, loudness } from "./sound.mjs";
import { esc, stop } from "./studio.mjs";
import { soundtrack } from "./track.mjs";

const argv = process.argv.slice(2), flag = (k) => argv.includes(`--${k}`), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; }, input = argv.find((a, i) => !a.startsWith("--") && !["--out", "--at"].includes(argv[i - 1])); if (!input) stop(1, "usage: node scripts/build.mjs fly.json --out out/ [--preview | --draft] [--at 12.5]");
const t0 = Date.now(), S = read(input), out = resolve(opt("out") ?? join(dirname(resolve(input)), "out")), draft = flag("draft"), small = draft || flag("preview"); mkdirSync(out, { recursive: true });
const { P, T, W, H, total, fpb, time, song, found, moves, speeds, dur } = await prepare(S, small ? 0.5 : 1), base = `${S.slug}-${S.format.replace(":", "x")}`, tall = S.H > S.W; if (dur > 120) stop(1, `the film would run ${Math.round(dur)} s. Keep it under 120: take shots out, or give them fewer beats`);
moves.forEach((m, n) => (m.found = found.moves[n])); const checks = [checkOpenings(moves, S.shots), checkWords(found.shots, S.shots, Math.min(W, H), moves), checkSharp(found.shots, S.shots), checkSpeed(speeds, S.shots)];
const meta = [`${S.shots.length} shots, ${moves.length} flights, ${P.beats} beats, ${dur.toFixed(1)} s, ${W}×${H} at ${FPS} frames a second${S.loop ? ", a loop" : ""}`, `Look: ${S.look.name}`, song ? `Sound: your song from ${song.at.toFixed(1)} s, ${song.bpm.toFixed(0)} bpm, with air on the flights` : `Sound: "${S.track}", made for this film, ${((60 * FPS) / fpb).toFixed(0)} bpm`];
const px = (f, n) => T.px(`stage.frame(${f}, ${n}, "/px")`), still = (buf, to, w) => spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "-", "-vf", `vflip${w ? `,scale=${w}:-2` : ""}`, "-frames:v", "1", "-q:v", "2", to], { input: buf });
const done = (files) => { writeFileSync(join(out, small ? "preview-report.md" : "quality-report.md"), report(S.name, meta, checks, files)); for (const c of checks) console.log(`${c.ok ? (c.warn ? "warn" : "ok  ") : "FAIL"} ${c.id}: ${c.detail}`); console.log(`${files.map((f) => join(out, f)).join("\n")}\n${Math.round((Date.now() - t0) / 1000)} s`); process.exit(checks.every((c) => c.ok) ? 0 : 3); };

if (opt("at") != null) { const f = Math.min(total - 1, Math.max(0, Math.round(+opt("at") * FPS))), to = `${base}-at-${opt("at")}.jpg`; still(await px(f, 0), join(out, to)); console.log(join(out, to)); process.exit(0); }
if (flag("preview")) { // every opening, and the flight through it in six pictures
  let html = `<h1 style="font-size:26px;margin:0">${esc(S.name)}: ${meta[0]}</h1>`; const w = tall ? 190 : 330; for (const [n, m] of moves.entries()) {
    const s = S.shots[m.kind === "back" ? m.to : m.i], D = m.f1 - m.f0, at = [m.f0 - 11, m.f0 + D * 0.3, m.f0 + D * 0.55, m.f0 + D * 0.75, m.f0 + D * 0.9, m.f1 + 5].map((f) => Math.max(0, Math.round(f))), pics = [`<figure style="width:${w}px"><img width="${w}" src="/tmp/m${n}.jpg">opening${m.found.bad ? ": not found" : `, ${(m.found.area * 100).toFixed(1)}% of the frame`}</figure>`]; writeFileSync(join(T.tmp, `m${n}.jpg`), await T.px(`stage.mark(${n}, "/px")`));
    if (!m.found.bad) for (const [k, f] of at.entries()) { still(await px(Math.min(f, total - 1), 5), join(T.tmp, `m${n}-${k}.jpg`), w * 1.5); pics.push(`<figure><img width="${w}" src="/tmp/m${n}-${k}.jpg">${(f / FPS).toFixed(1)} s</figure>`); } html += `<h2>${n + 1}. ${esc(S.shots[m.i].id)} ${m.kind === "back" ? "is inside" : "into"} ${esc(S.shots[m.to].id)} <span style="font-weight:400;color:#777">lands at ${(m.f1 / FPS).toFixed(1)} s, beat ${m.land}</span></h2><div class="row">${pics.join("")}</div>`;
  } const f = `${base}-preview.jpg`; await T.sheet(html, w * 7 + 110, join(out, f)); done([f]);
}

// film it
const snd = (() => { try { return soundtrack({ P, S, time, dur, song, dir: T.tmp }); } catch (e) { return stop(3, e.message); } })(), name = `${base}${draft ? "-draft" : ""}.mp4`, to = join(out, name);
const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-framerate", String(FPS), "-blocksize", String(W * H * 4), "-i", "-", "-i", snd.file, "-map", "0:v", "-map", "1:a", "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", draft ? "veryfast" : "medium", "-crf", draft ? "23" : "20", "-maxrate", "16M", "-bufsize", "32M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", ...AAC, "-t", dur.toFixed(4), "-movflags", "+faststart", to], { stdio: ["pipe", "ignore", "pipe"] }); let grumbles = ""; ff.stderr.on("data", (d) => { grumbles += String(d).split("\n").filter((l) => l.trim() && !l.startsWith("Truncating packet")).join("\n"); });
for (let f = 0; f < total; f++) { const buf = await px(f, draft ? 8 : 0); if (!ff.stdin.write(buf)) await once(ff.stdin, "drain"); if (f && f % 150 === 0) console.log(`${f} of ${total} frames, ${Math.round((Date.now() - t0) / 1000)} s`); } ff.stdin.end(); const [code] = await once(ff, "close"); if (code) stop(3, `FFmpeg couldn't write the film: ${grumbles.trim()}`);
const files = [name]; if (!draft) { // the poster shows one world inside another: the first flight with a good-sized opening, just before it speeds up (earlier when there are words, which would be cut off)
  const good = moves.filter((m) => !m.found.bad), m = S.poster ? moves[S.poster.move] ?? good[0] : good.slice().sort((a, b) => Math.abs(a.found.area - 0.05) - Math.abs(b.found.area - 0.05))[0], worded = S.shots[m.i].word || S.shots[m.to].word, t = S.poster?.t ?? (m.kind === "back" ? (worded ? 0.8 : 0.66) : worded ? 0.2 : 0.36); still(await px(Math.round(m.f0 + (m.f1 - m.f0) * t), 1), join(out, `${base}-poster.jpg`)); files.push(`${base}-poster.jpg`); }
spawnSync("ffmpeg", ["-y", "-v", "error", "-i", to, "-vf", `fps=2,scale=${tall ? 200 : 380}:-2,tile=${tall ? 10 : 6}x${Math.ceil(Math.ceil(dur * 2) / (tall ? 10 : 6))}:color=white`, "-frames:v", "1", "-q:v", "3", join(out, `${base}-sheet.jpg`)]); files.push(`${base}-sheet.jpg`);
const grids = filmGrids(to, GRID(W, H), [W, H]); checks.push(checkFilm(grids.length, total, dur), checkJoins(grids, moves), ...(S.loop ? [checkLoop(grids, moves)] : []), checkFlash(grids.map(light)), checkStill(grids), checkSound(loudness(to), snd.want), checkEncoder(to, snd.file));
if (!draft) { writeFileSync(join(out, "fly.resolved.json"), JSON.stringify({ name: S.name, format: S.format, look: S.look.name, seconds: +dur.toFixed(2), beats: P.beats, bpm: +((60 * FPS) / fpb).toFixed(2), loop: S.loop, shots: P.shots.map((s) => ({ file: s.id, lands: +time(s.land).toFixed(3), beats: s.beats, ...(s.kind === "clip" ? { from: s.from, to: +s.to.toFixed(2), speed: +(speeds.find((x) => x.i === s.i)?.speed ?? 1).toFixed(2) } : {}) })), flights: moves.map((m) => ({ from: S.shots[m.i].id, to: S.shots[m.to].id, starts: +(m.f0 / FPS).toFixed(3), lands: +(m.f1 / FPS).toFixed(3), closer: m.found.bad ? null : +m.found.z1.toFixed(1) })) }, null, 1)); files.push("fly.resolved.json"); } done(files);
