#!/usr/bin/env node
// what-changed-film: film.json -> the film (MP4), its cover, a contact sheet and a report.
//   node scripts/render.mjs film.json [--out DIR] [--preview] [--brand PATH|NAME] [--format 16:9|9:16]
//   node scripts/render.mjs --tools        is everything installed?
// --preview: no film; the key moments on one sheet plus every check on the words, the sources and the layout.
// Exit codes: 0 ok, 1 something in film.json (every problem listed), 2 a tool is missing, 3 a check on the picture failed,
// 4 a security fix that isn't shown as released: ask the user.
import { createServer } from "node:http"; import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process"; import { once } from "node:events"; import { tmpdir } from "node:os"; import { dirname, extname, join, resolve } from "node:path"; import { fileURLToPath } from "node:url";
import { launch, findChrome, removeProfileSync } from "./chrome.mjs"; import { loadBrand, withBrand, BrandError } from "./brand.mjs"; import { fromBrand } from "./brand-map.mjs";
import { check, FORMATS } from "./spec.mjs"; import { readChange, GitError } from "./git.mjs"; import { trace, securityGate } from "./trace.mjs"; import { LOOKS, customLook, lookProblems } from "./looks.mjs";
import { FPS, strings, niceDate, reading } from "./plan.mjs"; import { sound } from "./sound.mjs"; import { layoutProblems, wordProblems, pictureProblems, emptyProblems, covered, toGrid, filmProblems } from "./checks.mjs"; import { report } from "./report.mjs";

const ASSETS = resolve(dirname(fileURLToPath(import.meta.url)), "../assets"), argv = process.argv.slice(2), flag = (k) => argv.includes(`--${k}`), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; };
const fail = (code, lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(code); };
if (!flag("tools") && (!argv[0] || argv[0].startsWith("--"))) fail(1, "usage: node scripts/render.mjs film.json [--out DIR] [--preview] [--brand PATH|NAME] [--format 16:9|9:16]");
if (+process.versions.node.split(".")[0] < 22) fail(2, `Node.js 22 or newer is needed (this is ${process.version}).`);
for (const [t, how] of [["git", "Install Git."], ["ffmpeg", "Install FFmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg)."], ["ffprobe", "It comes with FFmpeg."]]) if (spawnSync(t, [t === "git" ? "--version" : "-version"]).status !== 0) fail(2, `${t} wasn't found. ${how}`);
const chrome = findChrome(); if (!chrome) fail(2, "Google Chrome, Chromium or Edge wasn't found. Install one, or set CHROME_PATH.");
if (flag("tools")) { console.log("Everything is installed: Node.js, Git, FFmpeg, Chrome."); process.exit(0); }

// 1. the spec, the brand, the change
const file = resolve(argv[0]); let raw; try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { fail(1, `${argv[0]} can't be read: ${e.message}`); }
let brand = null; try { brand = await loadBrand({ spec: raw, specDir: dirname(file), flag: opt("brand"), skill: { paper: "#FAFAF7", lightOnly: true } }); } catch (e) { if (e instanceof BrandError) fail(e.code ?? 1, e.message); throw e; }
if (brand) raw = withBrand(raw, fromBrand(brand)); if (opt("format")) raw.format = opt("format");
const { errors, spec } = check(raw, dirname(file)); if (errors.length) fail(1, [`${argv[0]} has ${errors.length} problem(s):`, ...errors.map((x) => `- ${x}`)]);
let change; try { change = readChange(spec.repo, raw.change); } catch (e) { if (e instanceof GitError) fail(1, e.message); throw e; }
const gate = securityGate(spec, change); if (!gate.ok) fail(4, gate.lines);
const { bad, rows } = trace(spec, change); if (bad.length) fail(1, [`${bad.length} thing(s) on screen can't be traced to the change:`, ...bad.map((x) => `- ${x}`)]);
const own = raw.palette ? customLook(raw.palette) : null, pal = own?.pal ?? LOOKS[spec.look], lp = lookProblems(pal); if (lp.length) fail(1, ["These colours don't work here:", ...lp.map((x) => `- ${x}`)]);
if (spec.hero === null && spec.scene.show === "race") spec.hero = String(spec.scene.new).length <= 6 ? String(spec.scene.new) : null;
if (spec.scene.show === "race" && !spec.heroUnit) spec.heroUnit = strings(spec.lang).units[spec.scene.unit] ?? spec.scene.unit;
const ref = strings(spec.lang).ref(spec.project, change.short, niceDate(change.date, spec.lang)), out = resolve(opt("out") ?? join(dirname(file), `${spec.name}-out`)); mkdirSync(out, { recursive: true });

// 2. the stage: a local page draws each frame and posts its pixels back
const TYPES = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2" }; let take = null; const key = Math.random().toString(36).slice(2);
const pages = { "/plan.mjs": join(ASSETS, "../scripts/plan.mjs") };
const srv = createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (q.method === "POST" && u === `/px/${key}`) { const c = []; q.on("data", (d) => c.push(d)); q.on("end", () => { take = Buffer.concat(c); r.writeHead(204); r.end(); }); return; }
  const p = u === "/assets/plan.mjs" ? pages["/plan.mjs"] : u.startsWith("/assets/") && !u.includes("..") ? join(ASSETS, u.slice(8)) : null; if (!p || !existsSync(p)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" }); createReadStream(p).pipe(r);
});
srv.listen(0, "127.0.0.1"); await once(srv, "listening"); const base = `http://127.0.0.1:${srv.address().port}`;
const profile = mkdtempSync(join(tmpdir(), "wcf-")), gl = process.platform === "darwin" ? ["--use-angle=metal"] : []; let br = null; process.on("exit", () => { try { removeProfileSync(br?.proc, profile); } catch {} });
const failed = [], made = [];
for (const format of spec.formats) await film(format);
br?.close(); srv.close();
writeFileSync(join(out, "report.md"), report({ spec, change, rows, made, gate, notes: own?.notes ?? [], ref, preview: flag("preview") }));
if (failed.length) fail(3, [`${failed.length} check(s) failed:`, ...failed.map((x) => `- ${x}`)]);
console.log(`Every check passed.\n${made.flatMap((m) => m.files).concat(join(out, "report.md")).join("\n")}`); setTimeout(() => process.exit(0), 200);

async function film(format) {
  const [W, H] = FORMATS[format], tag = `${spec.name}-${format.replace(":", "x")}`, name = (s) => join(out, `${tag}${s}`), files = [], F = [], add = (l) => { for (const x of l) { const k = x.replace(/ \([\d.]+ s\)$/, ""); if (!seen.has(k)) { seen.add(k); F.push(x); } } }, seen = new Set();
  br?.close(); br = await launch({ chrome, profile: join(profile, format.replace(":", "x")), width: W, height: H, scale: 1, startSeconds: 60, extraArgs: [...gl, "--ignore-gpu-blocklist"] });
  const X = br.session; await X.send("Page.enable"); await X.send("Runtime.enable"); await X.send("Page.navigate", { url: `${base}/assets/stage.html` });
  let up = false; for (let i = 0; i < 300 && !up; i++) { up = await X.evaluate("!!window.stage").catch(() => false); if (!up) await new Promise((r) => setTimeout(r, 100)); } if (!up) fail(2, "The page that draws the film didn't start. Chrome may be too old, or its graphics are switched off.");
  const { repo, sources, ...shown } = spec, info = await X.evaluate(`stage.setup(${JSON.stringify({ spec: shown, ref, pal, W, H, samples: Number(opt("samples") ?? 12) })})`);
  if (info.missing.length) add([`the bundled Chinese type has no ${info.missing.join(" ")}; use other characters`]); add(info.problems);
  const need = (s) => reading(s, spec.lang), words = info.words.filter((w) => !(w.role === "headline" && w.t[0] === info.T.up)); add(wordProblems(words, info.dur, need));
  if (info.dur > 62) add([`the film would last ${Math.round(info.dur)} s; shorten the lines`]);
  const n = Math.round(info.dur * FPS), grids = [], thin = [], rest = new Map(), shot = async (at) => { const t = Math.round(at * FPS) / FPS; take = null; const ok = await X.evaluate(`stage.frame(${t}, "/px/${key}")`); if (!ok || take?.length !== W * H * 4) fail(3, `the frame at ${t.toFixed(2)} s couldn't be drawn`); return take; }, look = async (t) => add(layoutProblems(await X.evaluate(`stage.boxes(${t})`), W, H, t, rest));
  const T = info.T, still = (px, to) => { const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "-", "-vf", "vflip", "-frames:v", "1", "-q:v", "2", to], { input: px }); if (r.status) fail(2, String(r.stderr)); };
  const sheet = (list, cols, to, w) => { const tmp = mkdtempSync(join(tmpdir(), "wcf-sheet-")); list.forEach((p, i) => still(p, join(tmp, `${String(i).padStart(3, "0")}.jpg`))); spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-i", join(tmp, "%03d.jpg"), "-vf", `scale=${w}:-2,tile=${cols}x${Math.ceil(list.length / cols)}:padding=8:margin=8:color=white`, "-frames:v", "1", "-q:v", "3", to]); rmSync(tmp, { recursive: true, force: true }); files.push(to); };
  if (opt("at")) { for (const t of opt("at").split(",").map(Number)) { still(await shot(Math.min(t, info.dur - 1 / FPS)), name(`-at-${t.toFixed(2)}.jpg`)); } made.push({ format, dur: info.dur, files, T }); return; }
  for (let f = 0; f < n; f += 5) await look(f / FPS);
  if (flag("preview")) {
    const mid = (a, b) => (a + b) / 2, ts = [0.6, T.problem - 0.2, T.problem + 1.2, ...(spec.cause ? [mid(T.cause, T.strip), T.strip - 0.4] : []), T.zoom + 0.1, T.up - 0.4, T.sweep - 0.3, mid(T.sweep, T.swept), T.end - 0.2, T.end + 0.4, info.dur - 0.05], px = []; for (const t of ts) px.push(await shot(Math.max(0, t)));
    sheet(px, W > H ? 3 : 6, name("-preview.jpg"), W > H ? 640 : 360); made.push({ format, dur: info.dur, files, T }); failed.push(...F.map((x) => `${format}: ${x}`)); return;
  }
  const wav = join(profile, `${tag}.wav`); if (spec.sound) sound(info.sfx, info.dur, wav);
  const mp4 = name(".mp4"), ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-framerate", String(FPS), "-i", "-", ...(spec.sound ? ["-i", wav] : []), "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-threads", "4", "-fflags", "+bitexact", "-flags:v", "+bitexact", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", ...(spec.sound ? ["-af", "loudnorm=I=-18:TP=-3:LRA=11,aresample=48000", "-c:a", "aac", "-b:a", "192k", "-flags:a", "+bitexact", "-t", info.dur.toFixed(3)] : []), "-movflags", "+faststart", mp4], { stdio: ["pipe", "inherit", "inherit"] }); let died = null; ff.stdin.on("error", () => {}); const closed = once(ff, "close").then(([c]) => { died = c; });
  const every = [], t0 = Date.now(); let last = null;
  for (let f = 0; f < n; f++) { const px = await shot(f / FPS); if (died !== null) fail(2, "FFmpeg stopped before the film was done."); if (!ff.stdin.write(px)) await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), closed]); const grid = toGrid(px, W, H); thin.push({ t: f / FPS, c: covered(grid) }); if (f % 6 === 0) grids.push({ t: f / FPS, grid }); if (f % 15 === 0) every.push(px); if (every.length > 90) every.length = 90; last = px; if (f && f % 150 === 0) console.log(`${tag}: ${f} of ${n} frames, ${Math.round((Date.now() - t0) / 1000)} s`); }
  ff.stdin.end(); await closed; if (died) fail(2, "FFmpeg couldn't write the film.");
  files.push(mp4); still(last, name("-cover.jpg")); files.push(name("-cover.jpg")); sheet(every, W > H ? 6 : 10, name("-sheet.jpg"), W > H ? 480 : 240);
  add([...emptyProblems(thin), ...pictureProblems(grids, T.end)]); const pr = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", mp4], { encoding: "utf8" }).stdout || "{}"); add(filmProblems(pr, { W, H, dur: info.dur, frames: n, sound: spec.sound }));
  console.log(`${tag}: ${n} frames in ${Math.round((Date.now() - t0) / 1000)} s`); made.push({ format, dur: info.dur, files, T }); failed.push(...F.map((x) => `${format}: ${x}`));
}
