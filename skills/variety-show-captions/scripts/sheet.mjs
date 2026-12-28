#!/usr/bin/env node
// Contact sheet of the user's video with a timestamp on every frame, so the agent can see the footage,
// propose caption moments and mark the subject (avoid boxes). Also prints the video's facts as JSON.
//   node sheet.mjs video.mp4 [--every 0.5] [--from 0] [--to END] [--out sheet.jpg]
import { existsSync } from "node:fs";
import { dirname, join, resolve, basename, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { hasTool, probe, run } from "./media.mjs";
import { aspectOf } from "./layout.mjs";

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? Number(args[i + 1]) : d; };
const file = args.find((a) => !a.startsWith("--") && !/^[\d.]+$/.test(a));
if (!file || !existsSync(file)) { console.error("usage: node sheet.mjs video.mp4 [--every 0.5] [--from S] [--to S] [--out sheet.jpg]"); process.exit(1); }
if (!hasTool("ffmpeg")) { console.error("FFmpeg is not installed: https://ffmpeg.org/download.html"); process.exit(2); }
const p = probe(file);
const from = opt("--from", 0), to = Math.min(p.duration, opt("--to", p.duration));
let every = opt("--every", 0.5);
const maxFrames = 48;
if ((to - from) / every > maxFrames) every = Math.ceil(((to - from) / maxFrames) * 10) / 10;
const portrait = p.height > p.width, cols = portrait ? 8 : 6, n = Math.max(1, Math.floor((to - from) / every)), rows = Math.ceil(n / cols);
const outI = args.indexOf("--out");
const out = outI >= 0 ? resolve(args[outI + 1]) : join(dirname(resolve(file)), `${basename(file, extname(file))}-sheet.jpg`);
const font = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts", "Archivo.ttf");
const w = portrait ? 220 : 320;
const F = from.toFixed(3);
const label = `%{eif\\:trunc(t+${F})\\:d}.%{eif\\:mod(trunc((t+${F})*10)\\,10)\\:d}s`;
const vf = `fps=1/${every},scale=${w}:-2,drawtext=fontfile='${font}':text='${label}':x=6:y=6:fontsize=${portrait ? 22 : 24}:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=4,tile=${cols}x${rows}:padding=4:color=white`;
run("ffmpeg", ["-y", "-v", "error", "-ss", String(from), "-t", String(to - from), "-i", file, "-vf", vf, "-frames:v", "1", "-q:v", "4", out]);
const lowRes = Math.min(p.width, p.height) < 720;
console.log(JSON.stringify({ sheet: out, every, from, to: +to.toFixed(2), duration: +p.duration.toFixed(2), width: p.width, height: p.height, aspect: aspectOf(p.width, p.height), fps: +p.fps.toFixed(2), audio: p.audio, lowRes, ...(lowRes ? { lowResNote: "short side under 720 px: ask for a sharper file, or set \"allowLowRes\": true if the user accepts soft footage" } : {}) }, null, 2));
