#!/usr/bin/env node
// Variety-show captions: render the user's video with 综艺花字.
//   node render.mjs captions.json [--out DIR] [--check] [--draft] [--frames 0.5]
// Exit codes: 0 ok · 1 bad input (every problem listed) · 2 missing tool (FFmpeg / Chrome) · 3 a quality
// check failed (named). --check runs every check without rendering. --draft renders half size, fast.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, basename, extname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch, findChrome } from "./chrome.mjs";
import { normalizeSpec, timeCaptions, parseSubtitles } from "./spec.mjs";
import { PACKS, PACK_STICKER } from "./packs.mjs";
import { variants, fitRect, mapBox, autoPlace } from "./layout.mjs";
import { validateEdit, buildTimeline, totalOf, mapSource, sourceAt } from "./timeline.mjs";
import { checkReadTime, checkDensity, checkNumbers, checkGlyphs, checkBoxes, checkContrast, checkLoudness, checkSource } from "./checks.mjs";
import { hasTool, probe, sharpestNear, footageGraph, shakeExprs, stillFitted, lstarSamples, rawRGB, decodeAudio, onsets, snap, measureLoudness, run } from "./media.mjs";
import { cuesFor, mixCues, wav } from "./sound.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
// caption types that stay on the picture in the 9:16 band version of a landscape video
const IN_PICTURE = new Set(["marks", "callout", "sticker", "stamp", "sparkle", "focus"]);
const FONT_DIR = join(HERE, "..", "assets", "fonts");
const FONT_FACES = [["Douyin Sans", "DouyinSansBold.ttf"], ["ZCOOL KuaiLe", "ZCOOLKuaiLe-GB2312.woff2"], ["ZCOOL QingKe HuangYou", "ZCOOLQingKeHuangYou-GB2312.woff2"], ["Smiley Sans", "SmileySans-Oblique.woff2"], ["Ma Shan Zheng", "MaShanZheng-GB1.woff2"], ["Archivo", "Archivo.ttf"]];

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const specPath = args.find((a) => a.endsWith(".json"));
const fail = (code, lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(code); };
if (!specPath) fail(1, "usage: node render.mjs captions.json [--out DIR] [--check] [--draft]");
if (!existsSync(specPath)) fail(1, `spec not found: ${specPath}`);

let raw;
try { raw = JSON.parse(readFileSync(specPath, "utf8")); } catch (e) { fail(1, `spec is not valid JSON: ${e.message}`); }
const base = dirname(resolve(specPath));
const { spec, errors } = normalizeSpec(raw);
if (!hasTool("ffmpeg") || !hasTool("ffprobe")) fail(2, "FFmpeg (with ffprobe) is not installed: https://ffmpeg.org/download.html (macOS: brew install ffmpeg)");
const video = spec.video ? resolve(base, spec.video) : null;
if (video && !existsSync(video)) errors.push(`video not found: ${video}`);
if (spec.music && !existsSync(resolve(base, spec.music.file))) errors.push(`music not found: ${spec.music.file}`);
if (spec.subtitles && !existsSync(resolve(base, spec.subtitles))) errors.push(`subtitles file not found: ${spec.subtitles}`);
if (errors.length) fail(1, ["bad input:", ...errors.map((e) => `  - ${e}`)]);

const src = probe(video);
const fps = spec.fps ?? 30;
const draft = flag("--draft");
const outDir = resolve(base, opt("--out", spec.out ?? "out"));
const name = spec.name ?? basename(video, extname(video));
mkdirSync(outDir, { recursive: true });
// leftovers of an interrupted run (older than 10 minutes)
for (const n of readdirSync(outDir)) if (n.startsWith(".work-")) { try { if (Date.now() - statSync(join(outDir, n)).mtimeMs > 600000) rmSync(join(outDir, n), { recursive: true, force: true }); } catch {} }
const work = mkdtempSync(join(outDir, ".work-"));
const cleanup = () => { try { rmSync(work, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 }); } catch {} };
process.on("exit", cleanup);

// ---------- subtitles file → subtitle captions ----------
if (spec.subtitles) for (const c of parseSubtitles(readFileSync(resolve(base, spec.subtitles), "utf8"))) spec.captions.push({ type: "subtitle", text: c.text, at: c.start, dur: c.end - c.start });

// ---------- edit and timeline ----------
const edit = spec.edit ?? [{ from: 0, to: src.duration }];
const editErrors = validateEdit(edit, src.duration);
if (editErrors.length) fail(1, ["bad input:", ...editErrors.map((e) => `  - ${e}`)]);
const notes = [];
for (const p of edit) if ("freeze" in p && p.sharpen !== false) {
  const { time, gain } = sharpestNear(video, p.freeze, src.fps);
  if (Math.abs(time - p.freeze) > 1e-3 && gain > 1.15) { notes.push(`freeze at ${p.freeze}s moved to ${time}s, a sharper frame (${gain.toFixed(1)}× detail)`); p.freeze = time; }
}
const pieces = buildTimeline(edit, fps);
const total = totalOf(pieces);
const { caps: timed, notes: capNotes } = timeCaptions({ ...spec, captions: spec.captions.map((c) => (c.at !== undefined && edit.some((p) => "freeze" in p && Math.abs(p.freeze - c.at) < 0.25 && c.atFreeze !== false) ? { ...c, at: nearestFreeze(c.at) } : c)) }, pieces, total);
function nearestFreeze(s) { const f = edit.filter((p) => "freeze" in p).sort((a, b) => Math.abs(a.freeze - s) - Math.abs(b.freeze - s))[0]; return Math.abs(f.freeze - s) < 0.25 ? f.freeze : s; }
notes.push(...capNotes);
const pack = PACKS[spec.pack];

// music beats (shop pack, or "snapToBeats": true): captions land on hits of the music
if (spec.music && (pack.beats || spec.snapToBeats)) {
  const beats = onsets(decodeAudio(resolve(base, spec.music.file), 22050, spec.music.start ?? 0, total));
  for (const c of timed) if (c.type !== "bug") { const t = snap(c.t0, beats); c.t1 += t - c.t0; c.t0 = t; }
  notes.push(`snapped captions to ${beats.length} music onsets`);
}
const toOut = (m) => { const t0 = m.t ?? mapSource(pieces, m.at); return t0 === null ? null : { ...m, t0, t1: Math.min(total, t0 + (m.dur ?? 0.4)) }; };
const camera = (spec.camera ?? []).map(toOut).filter(Boolean);
const freezeTimes = pieces.filter((p) => p.kind === "freeze").map((p) => p.out0);

// ---------- input checks before any rendering ----------
const coverage = Object.fromEntries(Object.entries(JSON.parse(readFileSync(join(FONT_DIR, "coverage.json"), "utf8"))).map(([k, v]) => [k, new Set(v.ranges.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i)))]));
const problems = [], warnings = [];
const srcCheck = checkSource(src, spec.allowLowRes);
problems.push(...srcCheck.problems); warnings.push(...srcCheck.warnings);
problems.push(...checkReadTime(timed), ...checkNumbers(timed, spec.source), ...checkGlyphs(timed, coverage));

// ---------- per variant: place, measure, check ----------
const chrome = findChrome();
if (!chrome) fail(2, "Google Chrome, Chromium or Edge is needed to draw the captions: https://www.google.com/chrome/ (or set CHROME_PATH)");
const vars = variants(spec.formats, src, { draft, bandY: spec.bandY });
const profile = mkdtempSync(join(work, "prof-"));
const { session, close } = await launch({ chrome, profile, width: 1920, height: 1920, scale: 1, extraArgs: ["--allow-file-access-from-files"] });
const report = { spec: basename(specPath), video: { ...src, file: basename(video) }, pack: spec.pack, total: +total.toFixed(3), fps, notes, warnings, outputs: [] };
const plans = [];
try {
  await session.send("Page.enable");
  await session.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  for (const v of vars) {
    const rect = fitRect(v, src, spec.focus);
    const orient = v.H > v.W ? "portrait" : "landscape";
    problems.push(...checkDensity(timed, spec.pack, orient, freezeTimes).map((p) => `${p} (${v.aspect})`));
    const avoid = (spec.avoid ?? []).map((a) => ({ label: a.label ?? "the subject", t0: a.from !== undefined ? mapSource(pieces, a.from) ?? 0 : 0, t1: a.to !== undefined ? mapSource(pieces, a.to) ?? total : total, box: mapBox(a.box, rect) }));
    const mapped = timed.map((c, i) => mapCaption({ ...c, id: i }, v, rect));
    const items = autoPlace(mapped, v, avoid);
    const pcs = pieces.map((p, i) => ({ ...p }));
    for (const [i, p] of pcs.entries()) if (p.kind === "freeze" && p.style === "panel") {
      const f = join(work, `freeze-${v.aspect.replace(":", "x")}-${i}.jpg`);
      stillFitted(video, p.src0, v, rect, spec.paletteResolved.ground, f);
      Object.assign(p, { image: pathToFileURL(f).href, rect: { x: 0, y: rect.band ? rect.y : 0, w: v.W, h: rect.band ? rect.h : v.H }, at: spec.focus });
    }
    // band versions: a faint printed dot texture in the empty bands and a small pack sticker that steps
    // aside whenever a caption uses the bottom band
    const bands = rect.band ? { top: [0, rect.y], bottom: [rect.y + rect.h, v.H], deco: spec.bandSticker === false ? null : { kind: spec.bandSticker ?? PACK_STICKER[spec.pack], x: 0.84, y: (rect.y + rect.h + Math.min(v.H - 400 * v.k, rect.y + rect.h + 300 * v.k)) / 2 / v.H, size: 78 } } : null;
    const stageSpec = { bands, size: [v.W, v.H], palette: spec.paletteResolved, rhythm: { spring: pack.spring, stagger: pack.stagger, idle: pack.idle }, items, pieces: pcs, lang: spec.lang, safe: { right: 150 * v.k, top: 230 * v.k } };
    await openStage(stageSpec, v);
    const boxes = (await session.evaluate("window.__stage.boxes()")).map((b) => ({ cap: items.find((c) => c.id === b.id), box: b.box }));
    problems.push(...checkBoxes(boxes, v, avoid));
    problems.push(...checkContrast(contrastSamples(items, boxes, v, rect)).map((p) => `${p} (${v.aspect})`));
    plans.push({ v, rect, items, pcs, stageSpec, boxes });
  }
  const uniq = [...new Set(problems)];
  report.problems = uniq;
  if (uniq.length) {
    writeFileSync(join(outDir, `${name}-report.json`), JSON.stringify(report, null, 2));
    close(); await settle();
    fail(3, ["quality checks failed:", ...uniq.map((p) => `  - ${p}`), `(report: ${join(outDir, `${name}-report.json`)})`]);
  }
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const n of notes) console.log(`note: ${n}`);
  if (flag("--check")) { console.log(`checks passed for ${vars.map((v) => v.aspect).join(", ")} (${total.toFixed(2)} s)`); close(); await settle(); process.exit(0); }

  // ---------- render ----------
  const audioFile = buildAudio();
  for (const pl of plans) {
    const { v, rect, stageSpec } = pl;
    await openStage(stageSpec, v);
    const tag = v.aspect.replace(":", "x"), silent = join(work, `silent-${tag}.mp4`), outFile = join(outDir, `${name}-${tag}.mp4`);
    // pass 1: the footage alone (edit, fit, camera) to an intermediate file, so the caption pipe below
    // never waits on many seeked inputs
    const fg = footageGraph({ file: video, pieces, v, rect, ground: spec.paletteResolved.ground, fps, camera, srcFps: src.fps });
    const footFile = join(work, `footage-${tag}.mp4`);
    run("ffmpeg", ["-y", "-v", "error", ...fg.inputs, "-filter_complex", fg.graph, "-map", `[${fg.out}]`, "-c:v", "libx264", "-preset", "veryfast", "-crf", draft ? "24" : "14", "-pix_fmt", "yuv420p", "-r", String(fps), footFile]);
    // pass 2: caption layer (PNG with alpha on stdin) over the footage, then the shake
    const shakes = camera.filter((m) => m.type === "shake"), sh = shakeExprs(shakes, v);
    let graph = `[1:v]format=rgba[cap];[0:v][cap]overlay=format=auto:eof_action=repeat[comp]`;
    graph += sh ? `;[comp]scale=${v.W + sh.pad * 2}:${v.H + sh.pad * 2},crop=${v.W}:${v.H}:'${sh.x}':'${sh.y}',format=yuv420p[vout]` : ";[comp]format=yuv420p[vout]";
    const ffArgs = ["-y", "-v", "error", "-i", footFile, "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-", "-filter_complex", graph, "-map", "[vout]", "-c:v", "libx264", "-preset", draft ? "veryfast" : "medium", "-crf", draft ? "28" : String(spec.crf ?? 23), "-maxrate", draft ? "2M" : "4500k", "-bufsize", "9M", "-pix_fmt", "yuv420p", "-r", String(fps), "-frames:v", String(Math.round(total * fps)), silent];
    const ff = spawn("ffmpeg", ffArgs, { stdio: ["pipe", "inherit", "pipe"] });
    let ffErr = "", ffClosed = false; ff.stderr.on("data", (d) => (ffErr += d));
    ff.stdin.on("error", () => {}); ff.on("close", () => { ffClosed = true; ff.stdin.emit("drain"); });
    const done = new Promise((ok, no) => ff.on("close", (c) => (c === 0 ? ok() : no(new Error(`ffmpeg: ${ffErr.slice(-800)}`)))));
    const frames = Math.round(total * fps);
    let blank = null;
    const t0 = Date.now();
    for (let k = 0; k < frames && !ffClosed; k++) {
      const drew = await session.evaluate(`window.__stage.render(${(k / fps).toFixed(5)})`);
      let buf;
      if (!drew && blank) buf = blank;
      else {
        buf = Buffer.from((await session.send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true, clip: { x: 0, y: 0, width: v.W, height: v.H, scale: 1 } })).data, "base64");
        if (!drew) blank = buf;
      }
      if (!ff.stdin.write(buf)) await new Promise((ok) => ff.stdin.once("drain", ok));
      if (k % 60 === 0) process.stdout.write(`\r${v.aspect}: frame ${k}/${frames} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    ff.stdin.end(); await done; process.stdout.write("\n");
    run("ffmpeg", ["-y", "-v", "error", "-i", silent, "-i", audioFile, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", outFile]);
    rmSync(silent); rmSync(footFile);
    const poster = join(outDir, `${name}-${tag}.jpg`);
    const pt = posterTime(pl.items);
    run("ffmpeg", ["-y", "-v", "error", "-ss", pt.toFixed(3), "-i", outFile, "-frames:v", "1", "-q:v", "3", poster]);
    const sheet = join(outDir, `${name}-${tag}-sheet.jpg`);
    const n = 12, step = total / n;
    run("ffmpeg", ["-y", "-v", "error", "-i", outFile, "-vf", `fps=1/${step.toFixed(4)},scale=${v.W > v.H ? 480 : 270}:-2,tile=${v.W > v.H ? "4x3" : "6x2"}`, "-frames:v", "1", "-q:v", "4", sheet]);
    const loud = measureLoudness(outFile);
    const lp = checkLoudness(Number(loud?.input_i));
    report.outputs.push({ aspect: v.aspect, file: basename(outFile), poster: basename(poster), sheet: basename(sheet), size: [v.W, v.H], fit: v.fit, loudness: Number(loud?.input_i), truePeak: Number(loud?.input_tp) });
    report.problems.push(...lp);
    console.log(`wrote ${outFile}`);
  }
  // captions as SRT (text only) and the resolved spec, for editing and re-rendering
  writeFileSync(join(outDir, `${name}.srt`), srt(timed));
  writeFileSync(join(outDir, `${name}-resolved.json`), JSON.stringify({ ...raw, edit, _resolved: plans.map((p) => ({ aspect: p.v.aspect, captions: p.items.map(({ id, t0, t1, x, y, size, type, text }) => ({ id, type, text, t0: +t0.toFixed(3), t1: +t1.toFixed(3), x: +x.toFixed(3), y: +y.toFixed(3), size })) })) }, null, 2));
  writeFileSync(join(outDir, `${name}-report.json`), JSON.stringify(report, null, 2));
  close(); await settle();
  if (report.problems.length) fail(3, ["quality checks failed after render:", ...report.problems.map((p) => `  - ${p}`)]);
} catch (e) { close(); console.error(e.stack ?? String(e)); process.exit(e.exitCode ?? 1); }

// ---------- helpers ----------
/** Let Chrome exit before the work folder (with its profile) is removed. */
function settle() { return new Promise((ok) => setTimeout(ok, 1200)); }
async function openStage(stageSpec, v) {
  const faces = FONT_FACES.map(([f, file]) => `@font-face{font-family:"${f}";src:url("${pathToFileURL(join(FONT_DIR, file)).href}")${f === "Archivo" ? ";font-weight:100 900" : ""}}`).join("\n");
  const html = `<!doctype html><meta charset=utf-8><style>${faces}\nhtml,body{margin:0;background:transparent}canvas{display:block}</style><canvas id=c></canvas><script>window.SPEC=${JSON.stringify(stageSpec).replace(/</g, "\\u003c")}</script><script src="${pathToFileURL(join(HERE, "stage.js")).href}"></script>`;
  const page = join(work, "stage.html"); writeFileSync(page, html);
  await session.send("Emulation.setDeviceMetricsOverride", { width: v.W, height: v.H, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise((ok) => { const off = session.on("Page.loadEventFired", () => { off(); ok(); }); });
  await session.send("Page.navigate", { url: pathToFileURL(page).href });
  await loaded;
  await session.evaluate("window.__stage.ready");
}

/**
 * Caption coordinates for a variant. In the 9:16 band version of a landscape video, text captions move
 * into the empty band above or below the picture (the usual 横转竖 look) at full size; marks, callouts,
 * stickers and stamps stay on the picture, mapped into the band. A caption's "v" overrides all of this.
 */
function mapCaption(c, v, rect) {
  if (v.fit !== "band") return c.type === "callout" ? { ...c, axOut: (rect.x + c.ax * rect.w) / v.W, ayOut: (rect.y + c.ay * rect.h) / v.H } : { ...c };
  const o = { ...c };
  const safeTop = 230 * v.k, safeBot = v.H - 400 * v.k;
  const topY = (safeTop + rect.y) / 2 / v.H, botY = (rect.y + rect.h + safeBot) / 2 / v.H;
  if (c.type === "bug") Object.assign(o, { x: 0.075, y: 0.155 });
  else if (c.band === "top" || c.band === "bottom") o.y = c.band === "top" ? topY : botY;
  else if (c.x !== undefined && !IN_PICTURE.has(c.type)) {
    o.y = c.y < 0.5 ? topY : botY;
    o.x = ["whisper", "pin"].includes(c.type) ? 0.08 : 0.46 + (c.x - 0.5) * 0.3;
  } else if (c.x !== undefined) { o.y = (rect.y + c.y * rect.h) / v.H; o.size = c.size * 0.85; }
  if (c.type === "callout") { o.axOut = (rect.x + c.ax * rect.w) / v.W; o.ayOut = (rect.y + c.ay * rect.h) / v.H; }
  Object.assign(o, c.v ?? c.vertical916 ?? {});
  return o;
}

function contrastSamples(items, boxes, v, rect) {
  const out = [], cache = new Map(), w = Math.round(v.W / 4), h = Math.round(v.H / 4);
  for (const b of boxes) {
    const c = b.cap; if (!c || c.type === "bug") continue;
    const tm = c.t0 + Math.min(0.6, c.dur / 2), piece = pieces.find((p) => tm >= p.out0 && tm < p.out1);
    if (piece?.kind === "freeze" && piece.style === "panel") continue; // drawn on our own rays, not footage
    const s = +sourceAt(pieces, tm).toFixed(2);
    if (!cache.has(s)) { const f = join(work, `c-${v.aspect.replace(":", "x")}-${s}.jpg`); stillFitted(video, s, v, rect, spec.paletteResolved.ground, f); cache.set(s, rawRGB(f, w, h)); rmSync(f); }
    const rim = c.rim === "ink" ? spec.paletteResolved.ink : spec.paletteResolved.paper;
    // only footage pixels count: the plain ground of a 9:16 band is ours, and the ink line already separates it
    const fx0 = Math.max(b.box[0], rect.band ? 0 : -1e9), fy0 = Math.max(b.box[1], rect.band ? rect.y : -1e9);
    const fx1 = Math.min(b.box[0] + b.box[2], rect.band ? v.W : 1e9), fy1 = Math.min(b.box[1] + b.box[3], rect.band ? rect.y + rect.h : 1e9);
    if (fx1 <= fx0 || fy1 <= fy0 || (fx1 - fx0) * (fy1 - fy0) < b.box[2] * b.box[3] * 0.25) continue;
    out.push({ cap: c, rim, L: lstarSamples(cache.get(s), w, h, [fx0 / 4, fy0 / 4, (fx1 - fx0) / 4, (fy1 - fy0) / 4], 2) });
  }
  return out;
}

function posterTime(items) {
  const big = items.find((c) => ["pop", "burst", "ticket", "nametag"].includes(c.type)) ?? items.find((c) => c.type !== "bug");
  return big ? Math.min(total - 0.05, big.t0 + Math.min(1.0, big.dur * 0.6)) : total / 2;
}

function buildAudio() {
  const mixFile = join(work, "mix.wav"), sfxFile = join(work, "sfx.wav");
  writeFileSync(sfxFile, wav(mixCues(cuesFor(timed, pieces), total, 0.7 * pack.sfxGain * (spec.sfxGain ?? 1))));
  const inputs = [], chains = [];
  const AF = "aformat=sample_rates=48000:channel_layouts=stereo";
  if (src.audio && spec.footageAudio !== false) {
    pieces.forEach((p, i) => {
      const dur = (p.frames / fps).toFixed(4);
      if (p.kind === "freeze") { chains.push(`aevalsrc=0:c=stereo:s=48000:d=${dur}[a${i}]`); return; }
      inputs.push("-ss", p.src0.toFixed(3), "-t", (p.src1 - p.src0 + 0.05).toFixed(3), "-i", video);
      const k = inputs.filter((x) => x === "-i").length - 1;
      let c = `[${k}:a]${AF},asetpts=PTS-STARTPTS`;
      if (p.kind === "rewind") c += ",areverse";
      let sp = p.speed; while (sp > 2) { c += ",atempo=2"; sp /= 2; } while (sp < 0.5) { c += ",atempo=0.5"; sp /= 0.5; } if (Math.abs(sp - 1) > 1e-3) c += `,atempo=${sp.toFixed(4)}`;
      c += `,volume=${p.kind === "play" && p.speed === 1 ? spec.footageGain ?? 1 : 0.5},afade=t=in:d=0.02,apad,atrim=duration=${dur},asetpts=PTS-STARTPTS[a${i}]`;
      chains.push(c);
    });
    chains.push(pieces.map((_, i) => `[a${i}]`).join("") + `concat=n=${pieces.length}:v=0:a=1[foot]`);
  } else chains.push(`aevalsrc=0:c=stereo:s=48000:d=${total.toFixed(4)}[foot]`);
  const nIn = inputs.filter((x) => x === "-i").length;
  inputs.push("-i", sfxFile);
  chains.push(`[${nIn}:a]${AF}[sfx]`);
  let mixIn = "[foot][sfx]", n = 2;
  if (spec.music) {
    inputs.push("-ss", String(spec.music.start ?? 0), "-t", total.toFixed(3), "-i", resolve(base, spec.music.file));
    chains.push(`[${nIn + 1}:a]${AF},volume=${spec.music.gain ?? 0.5},afade=t=out:st=${Math.max(0, total - 1).toFixed(3)}:d=1[mus]`);
    mixIn += "[mus]"; n++;
  }
  chains.push(`${mixIn}amix=inputs=${n}:normalize=0:duration=first,atrim=duration=${total.toFixed(4)}[mix]`);
  run("ffmpeg", ["-y", "-v", "error", ...inputs, "-filter_complex", chains.join(";"), "-map", "[mix]", "-c:a", "pcm_s16le", mixFile]);
  // two-pass loudness normalisation to -14 LUFS, true peak -1.5 dBTP
  const m = measureLoudness(mixFile);
  const out = join(work, "audio.wav");
  const ln = m && Number.isFinite(+m.input_i) && +m.input_i > -70
    ? `loudnorm=I=-14:TP=-1.5:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`
    : "anull";
  run("ffmpeg", ["-y", "-v", "error", "-i", mixFile, "-af", `${ln},aresample=48000`, "-c:a", "pcm_s16le", out]);
  // loudnorm can't reach the target linearly when loud sound effects sit over quiet footage; then
  // trim the rest with plain gain into a peak limiter (at most two passes)
  let cur = out;
  for (let k = 0; k < 2; k++) {
    const mm = measureLoudness(cur), I = Number(mm?.input_i);
    if (!Number.isFinite(I) || I < -60 || Math.abs(I + 14) <= 0.5) break;
    const next = join(work, `audio-${k}.wav`);
    run("ffmpeg", ["-y", "-v", "error", "-i", cur, "-af", `volume=${(-14 - I).toFixed(2)}dB,alimiter=limit=0.84:level=false,aresample=48000`, "-c:a", "pcm_s16le", next]);
    cur = next;
  }
  return cur;
}

function srt(caps) {
  const f = (t) => { const ms = Math.round(t * 1000), h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000), s = Math.floor((ms % 60000) / 1000); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms % 1000).padStart(3, "0")}`; };
  return caps.filter((c) => c.text && c.type !== "bug").sort((a, b) => a.t0 - b.t0).map((c, i) => `${i + 1}\n${f(c.t0)} --> ${f(c.t1)}\n${[c.kicker, c.text, c.sub].filter(Boolean).join(" ")}\n`).join("\n");
}
