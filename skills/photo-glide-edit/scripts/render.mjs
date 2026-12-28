#!/usr/bin/env node
// photo-glide-edit: glide.json -> the glide edit (MP4 with music), a poster (the held last frame with the
// caption), a contact sheet (a frame every 0.5 s), edit.json (the resolved edit) and a quality report.
//   node scripts/render.mjs glide.json [--out DIR] [--preview] [--draft] [--stills 1.2,3.4]
// --preview: no film; every photo at its peak on one sheet, the poster, and every check that needs no film.
// --draft: half size, for a quick look at the motion. --stills: frames at those times only.
// Exit codes: 0 ok, 1 bad spec or photos (every problem listed), 2 missing tool, 3 a quality check failed.
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { basename, extname, join, resolve, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { launch, findChrome, removeProfileSync } from "./chrome.mjs";
import { decode, analyze, suggest } from "./beat.mjs";
import { check } from "./spec.mjs";
import { FPS, LEAD, HOLD, DIP, paleness, placeAt, peakTimes, echoCapacity, copiesAt, ECHO, spread, opacity, frame, frameEnd, glideDir, transformAt, orderPhotos, overlapScore, setKind } from "./plan.mjs";
import { VARIANTS, lookFor } from "./looks.mjs";
import { compose } from "./music.mjs";
import { checkInput, checkFraming, checkOverlap, checkTiming, checkMotion, checkLight, checkCaption, checkLoudness, checkFile, measureMotion, frameStats, loudness, runReport, CAPTION_MIN } from "./checks.mjs";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, ".."), ASSETS = join(root, "assets");
const argv = process.argv.slice(2), flag = (k) => argv.includes(`--${k}`), opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : d; };
const fail = (code, lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(code); };
const log = (...a) => console.log(...a);
if (!argv[0] || argv[0].startsWith("--")) fail(1, "usage: node scripts/render.mjs glide.json [--out DIR] [--preview] [--draft]");

// 1. tools
if (+process.versions.node.split(".")[0] < 22) fail(2, `Node.js 22 or newer is needed (this is ${process.version}).`);
for (const t of ["ffmpeg", "ffprobe"]) if (spawnSync(t, ["-version"]).status !== 0) fail(2, `${t} wasn't found. Install FFmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg).`);
const chrome = findChrome(); if (!chrome) fail(2, "Google Chrome, Chromium or Edge wasn't found. Install one, or set CHROME_PATH.");

// 2. spec
const specFile = resolve(argv[0]); let raw;
try { raw = JSON.parse(readFileSync(specFile, "utf8")); } catch (e) { fail(1, `${argv[0]}: ${e.message}`); }
const { errors, spec } = check(raw, dirname(specFile));
if (errors.length) fail(1, ["glide.json has problems:", ...errors.map((e) => `  - ${e}`)]);
const preview = flag("preview"), draft = flag("draft");
const out = resolve(opt("out", join(dirname(specFile), "glide-out"))); mkdirSync(out, { recursive: true });
const fmt = spec.format.replace(":", "x"), base = join(out, `${spec.name}-${fmt}${draft ? "-draft" : ""}`);
const [W0, H0] = spec.size, k2 = draft ? 0.5 : 1;
const W = Math.round((W0 * k2) / 2) * 2, H = Math.round((H0 * k2) / 2) * 2;
const variant = VARIANTS[spec.variant];
const look = lookFor(spec.look, { fade: spec.ends, custom: spec.custom });
const work = mkdtempSync(join(tmpdir(), "pge-work-"));
mkdirSync(join(work, "src"), { recursive: true }); mkdirSync(join(work, "tex"), { recursive: true });
const notes = [];

// 3. photos: read every one (EXIF rotation applied), long side at most 4096
const src = [], unreadable = [];
for (const [i, f] of spec.photos.entries()) {
  const o = join(work, "src", `${String(i).padStart(3, "0")}.jpg`);
  let r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", f, "-vf", "scale='min(4096,iw)':'min(4096,ih)':force_original_aspect_ratio=decrease:flags=lanczos", "-q:v", "2", o]);
  if (r.status !== 0 && /\.(heic|heif)$/i.test(f) && spawnSync("sips", ["--help"]).status === 0) {
    const j = join(work, "src", `${i}-heic.jpg`);
    if (spawnSync("sips", ["-s", "format", "jpeg", f, "--out", j]).status === 0) r = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", j, "-vf", "scale='min(4096,iw)':'min(4096,ih)':force_original_aspect_ratio=decrease:flags=lanczos", "-q:v", "2", o]);
  }
  if (r.status !== 0) { unreadable.push(`${basename(f)}${/\.(heic|heif)$/i.test(f) ? " (HEIC: convert it to JPG first, e.g. sips -s format jpeg in.heic --out in.jpg)" : ""}`); continue; }
  const dims = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout.trim().split(",").map(Number);
  src.push({ file: basename(f), path: o, origLong: Math.max(...dims.filter((x) => x > 0), 1) });
}
if (unreadable.length) { rmSync(work, { recursive: true, force: true }); fail(1, ["These photos can't be read:", ...unreadable.map((u) => `  - ${u}`)]); }

// 4. the stage page, served from a loopback server (the page fetches photos and fonts)
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".json": "application/json" };
const server = createServer((req, res) => {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const p = u.startsWith("/w/") ? join(work, u.slice(3)) : join(ASSETS, u.slice(1));
  if ((!p.startsWith(work) && !p.startsWith(ASSETS)) || !existsSync(p) || statSync(p).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { "content-type": TYPES[extname(p)] ?? "application/octet-stream" });
  createReadStream(p).pipe(res);
});
server.listen(0, "127.0.0.1"); await once(server, "listening");
const url = `http://127.0.0.1:${server.address().port}`;
const profile = mkdtempSync(join(tmpdir(), "pge-chrome-"));
let browser = null;
const cleanup = () => { try { server.close(); } catch {} if (browser) { try { removeProfileSync(browser.proc, profile); } catch {} browser = null; } try { rmSync(work, { recursive: true, force: true }); } catch {} };
process.on("exit", cleanup); process.on("SIGINT", () => process.exit(130)); process.on("SIGTERM", () => process.exit(143));

let exitCode = 0;
try {
  browser = await launch({ chrome, profile, width: Math.min(W, 1600), height: Math.min(H, 1600), scale: 1 });
  const S = browser.session;
  const errs = []; await S.send("Runtime.enable");
  S.on("Runtime.exceptionThrown", (e) => errs.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text));
  await S.send("Page.navigate", { url: `${url}/stage.html` });
  for (let i = 0; i < 200 && !(await S.evaluate("!!(window.stage && window.stage.ready)")); i++) await new Promise((r) => setTimeout(r, 50));
  if (errs.length) throw new Error(errs.join("\n"));

  // 5. analyse every photo: faces (pico.js), saliency, real light, busyness, colour
  let info = [];
  for (const s of src) {
    const a = await S.evaluate(`stage.analyze(${JSON.stringify(`/w/src/${basename(s.path)}`)})`);
    const f = spec.focus[s.file];
    if (f) { a.focus = f; a.box = [f[0] - 0.12, f[1] - 0.12, f[0] + 0.12, f[1] + 0.12]; a.focusGiven = true; }
    info.push({ ...a, file: s.file, path: s.path, origLong: s.origLong });
  }
  if (errs.length) throw new Error(errs.join("\n"));

  // 6. opener and ending: the user's first and last, unless open/end name others
  const move = (name, toEnd) => { const i = info.findIndex((p) => p.file === name); if (i < 0) return; const [p] = info.splice(i, 1); if (toEnd) info.push(p); else info.unshift(p); };
  if (spec.open) move(spec.open, false);
  if (spec.end) move(spec.end, true);

  // 7. framing for one photo in this format and variant
  // the opener and the held last photo are framed for where they rest on screen, not their peak
  const restAt = (i, n) => (i === 0 ? -0.15 : i === n - 1 ? 0.2 : 0);
  const rangeOf = (i, n) => (i === 0 ? [-0.25, 0.5] : i === n - 1 ? [-0.5, 0.25] : [-0.5, 0.5]);
  const frameFor = (p, i, n = Infinity) => {
    const dir = glideDir(variant.dir(i), p, W, H);
    // the echo's ghost trails a little behind, so the photo must also cover the frame there
    const r = rangeOf(i, n), range = variant.echo ? [r[0] - ECHO.lag, r[1]] : r;
    const o = { dir, travel: variant.travel, push: variant.push, centerAt: variant.push ? 0 : restAt(i, n), range };
    const f = i === 0 || i === n - 1 ? frameEnd(p, W, H, o) : { ...frame(p, W, H, o), dir };
    return { push: variant.push, portraitInLandscape: W > H && p.h > p.w * 1.05, ...f };
  };

  // 8. pair-aware order (the first and last stay put)
  const userOrder = info.map((p) => p.file);
  if (spec.order === "auto") {
    const f0 = info.map((p, i) => frameFor(p, spec.variant === "alternate" ? i : 0));
    const ord = orderPhotos(info, f0, W, H);
    info = ord.map((k) => info[k]);
    const moved = info.filter((p, i) => p.file !== userOrder[i]).length;
    if (moved) notes.push(`order "auto" moved ${moved} of ${info.length} photos so neighbours overlap well (first and last kept)`);
  }

  // 9. echo: each photo trails one ghost of itself; the film is capped at about 10 s (owner, 2026-12-20)
  let bpm = 105, beats = null, music = null, musicNote = "none";
  const firstPass = peakTimes(info.length, { bpm });
  if (variant.echo) {
    const cap = echoCapacity(Math.min(firstPass.step, 60 / bpm / 2));
    if (info.length > cap) {
      const keep = spread(info.length, cap);
      notes.push(`echo is capped at about 10 s, so it uses ${cap} of the ${info.length} photos, spread through the set: ${info.filter((_, i) => !keep.includes(i)).map((p) => p.file).join(", ")} left out`);
      info = keep.map((k) => info[k]);
    }
  }
  const n = info.length;

  // 10. music and its beat grid
  if (spec.music && typeof spec.music === "object") {
    const an = analyze(decode(spec.music.file));
    bpm = an.bpm;
    const est = peakTimes(n, { bpm, arc: variant.arc, minLength: 7, maxLength: variant.echo ? 10.5 : 24 });
    let start = spec.music.start;
    if (start == null) { const s = suggest(an, est.length); start = s ? s.start : an.beats[0]; }
    // the window begins on a beat; the song plays from LEAD s before it, so the first photo is already
    // on screen with sound when the first beat lands
    let b0 = an.beats.findIndex((b) => b >= start - 1e-3); if (b0 < 0) b0 = 0;
    while (b0 < an.beats.length - 1 && an.beats[b0] < LEAD) b0++;
    start = an.beats[b0];
    beats = an.beats.slice(b0).map((b) => b - start + LEAD);
    const remain = an.duration - start + LEAD;
    music = { kind: "file", file: spec.music.file, offset: start - LEAD, remain };
    musicNote = `your track from ${(start - LEAD).toFixed(2)} s (${an.bpm.toFixed(1)} BPM; the first photo peaks on the beat at ${start.toFixed(2)} s)`;
  } else if (spec.music === "built-in") {
    const est = peakTimes(n, { bpm, arc: variant.arc, minLength: 7, maxLength: variant.echo ? 10.5 : 24 });
    beats = Array.from({ length: Math.ceil(est.length / (60 / bpm)) + 8 }, (_, k) => LEAD + (k * 60) / bpm);
    music = { kind: "built-in", file: join(work, "music.wav"), est };
    musicNote = `the built-in bed, composed in code (${bpm} BPM: a warm pad, a soft pluck on every photo, a soft kick and shaker)`;
  }
  const plan = peakTimes(n, { beats, bpm, arc: variant.arc, minLength: 7, maxLength: variant.echo ? 10.5 : 24 });
  const { peaks } = plan, length = plan.length;
  if (music?.kind === "file" && music.remain < length) notes.push(`the song runs out ${(length - music.remain).toFixed(1)} s before the film ends; pick an earlier music.start`);
  if (music?.kind === "built-in") compose(music.file, { bpm, beats, length });
  if (plan.div === 1) notes.push(`with ${n} photos the edit slows to one photo per beat (${plan.step.toFixed(3)} s), so the film isn't over too soon; no photo is repeated`);
  log(`photos ${n}, one every ${plan.step.toFixed(3)} s (beat/${plan.div}), ${length.toFixed(2)} s`);

  // 11. framing and the overlap check
  const frames = info.map((p, i) => frameFor(p, i, n));
  const overlaps = [];
  for (let i = 0; i + 1 < n; i++) {
    const sc = overlapScore(info[i], frames[i], info[i + 1], frames[i + 1], W, H);
    overlaps.push({ pair: [info[i].file, info[i + 1].file], ...Object.fromEntries(Object.entries(sc).map(([k, v]) => [k, typeof v === "number" ? +v.toFixed(3) : v])) });
  }
  const kind = setKind(info);
  // the photos at their drawn size (Lanczos), so the GPU samples them at about one texel per pixel
  const blowups = [];
  for (const [i, fr] of frames.entries()) {
    const p = info[i], tw = Math.round(p.w * fr.z * (1 + (variant.push || 0)));
    const o = join(work, "tex", `${basename(p.path, ".jpg")}-${tw}.jpg`);
    if (!existsSync(o)) {
      const r = spawnSync("nice", ["-n", "10", "ffmpeg", "-v", "error", "-y", "-i", p.path, "-vf", `scale=${tw}:-2:flags=lanczos`, "-q:v", "1", o]);
      if (r.status !== 0) throw new Error(`ffmpeg could not scale ${p.file}`);
    }
    fr.url = `/w/tex/${basename(o)}`;
    if (!p.echo) blowups.push({ file: p.file, k: (tw / (p.w / Math.max(p.w, p.h) * p.origLong)) / k2 });
  }
  const uniq = info.filter((p) => !p.echo), dupes = [];
  for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) {
    const a = uniq[i].thumb, b = uniq[j].thumb, ma = a.reduce((s, x) => s + x, 0) / 64, mb = b.reduce((s, x) => s + x, 0) / 64;
    let ab = 0, aa = 0, bb = 0; for (let k = 0; k < 64; k++) { ab += (a[k] - ma) * (b[k] - mb); aa += (a[k] - ma) ** 2; bb += (b[k] - mb) ** 2; }
    const r = ab / Math.sqrt(aa * bb + 1e-9), dE = Math.hypot(...uniq[i].lab.map((v, k) => v - uniq[j].lab[k]));
    if (r > 0.97 && dE < 6 && Math.abs(uniq[i].w / uniq[i].h - uniq[j].w / uniq[j].h) < 0.05) dupes.push([uniq[i].file, uniq[j].file]);
  }

  // 12. caption fonts (Instrument Serif; Noto Serif SC for Chinese, only the chunks the line needs)
  let caption = null;
  if (spec.caption) {
    const cjk = /[぀-ヿ㐀-鿿豈-﫿＀-￯]/.test(spec.caption);
    const fonts = [{ family: "Glide Serif", url: "/fonts/InstrumentSerif.woff2" }];
    if (cjk) {
      const need = new Set([...spec.caption].map((c) => c.codePointAt(0)).filter((c) => c > 0x7e));
      for (const ch of JSON.parse(readFileSync(join(ASSETS, "fonts", "serif-sc-400", "manifest.json"), "utf8"))) {
        const hit = ch.cps.filter((c) => need.has(c));
        if (hit.length) fonts.push({ family: "Glide Serif SC", url: `/fonts/serif-sc-400/${ch.file}`, range: hit.map((c) => `U+${c.toString(16)}`).join(",") });
      }
    }
    const S0 = { "9:16": [0.11, 0.74], "4:5": [0.085, 0.8], "3:4": [0.09, 0.78], "1:1": [0.08, 0.8], "16:9": [0.056, 0.8] }[spec.format];
    caption = { text: spec.caption, fonts, stack: cjk ? `"Glide Serif", "Glide Serif SC", serif` : `"Glide Serif", serif`, size: S0[0] * (cjk ? 0.9 : 1), y: S0[1], tracking: cjk ? 0.08 : 0.01, color: spec.captionColor || "#fbf6ee", shade: 1 };
  }
  await S.evaluate(`stage.init(${JSON.stringify({ W, H, look, photos: frames.map((f) => ({ url: f.url })), caption })})`);
  if (errs.length) throw new Error(errs.join("\n"));

  // 13. what each frame shows
  const lastPeak = peaks[n - 1];
  const downbeats = (beats ?? Array.from({ length: 200 }, (_, k) => LEAD + (k * 60) / bpm)).filter((_, k) => k % 4 === 0);
  const shaftOf = (p) => p.light.shaft ?? 0;
  const specAt = (t, fi) => {
    const layers = [];
    let lx = 0, ly = 0, lw = 0;
    for (let i = 0; i < n; i++) {
      const al = opacity(i, t, peaks);
      if (al <= 1e-4) continue;
      const fr = frames[i], p = info[i];
      const tf = transformAt(i, t, peaks, fr), t2 = transformAt(i, t + 1 / FPS, peaks, fr);
      const size = [p.w * tf.z, p.h * tf.z];
      const cp = copiesAt(i, t, peaks, fr, { echo: !!variant.echo });
      // the ghost (echo only): the same photo, trailing along its glide, as [dx, dy, weight]
      const ghost = cp.length > 1 ? [-fr.dir[0] * fr.T * ECHO.lag, -fr.dir[1] * fr.T * ECHO.lag, cp[1].w] : null;
      layers.push({ i, o: tf.o, size, v: [t2.o[0] - tf.o[0], t2.o[1] - tf.o[1]], dz: t2.z / tf.z - 1, a: al, g: ghost });
      // the light point moves with its photo; only photos with real light carry shafts
      const g = shaftOf(p);
      const sx = (W / 2 + tf.o[0] + (p.light.x - 0.5) * size[0]) / W, sy = (H / 2 + tf.o[1] + (p.light.y - 0.5) * size[1]) / H;
      lx += sx * al * g; ly += sy * al * g; lw += al * g;
    }
    const light = lw > 1e-4 ? [Math.min(1.25, Math.max(-0.25, lx / lw)), Math.min(1.25, Math.max(-0.25, ly / lw))] : [0.5, 0.2];
    let flash = 0;
    if (variant.flash) for (const d of downbeats) { const x = t - d; if (x > -2 / FPS && x < 0.6 && d < lastPeak + 0.01) flash = Math.max(flash, x < 0 ? ((x + 2 / FPS) * FPS) / 2 : Math.exp(-x / 0.12)); }
    const cap = caption ? Math.min(1, Math.max(0, (t - lastPeak) / 0.25)) * opacity(n - 1, t, peaks) : 0;
    const next = layers.length ? Math.max(...layers.map((l) => l.i)) + 1 : 0;
    return { layers, light, lightGain: Math.min(1, lw), flash, cap, frameNo: fi, shutter: look.shutter ?? 0.5, prefetch: next < n ? [next] : [] };
  };
  const posterT = lastPeak + HOLD - 0.15;

  // 14. the caption must read: measure on the held frame, raise the shade if it falls short
  let capResult = null;
  if (caption) {
    // the default place first, then the other calm bands; raise the shade only if no place reads
    const ys = { "9:16": [0.74, 0.66, 0.2], "4:5": [0.8, 0.72, 0.18], "3:4": [0.8, 0.72, 0.18], "1:1": [0.8, 0.72, 0.18], "16:9": [0.8, 0.72, 0.2] }[spec.format];
    let best = null;
    search: for (const shade of [1, 1.6, 2.3, 3]) for (const y of ys) {
      caption.shade = shade; caption.y = y;
      await S.evaluate(`stage.caption(${JSON.stringify(caption)})`);
      const m = await S.evaluate(`stage.captionContrast(${JSON.stringify(specAt(posterT, Math.round(posterT * FPS)))})`);
      const r = { ...m, text: caption.text, shade, y };
      if (!best || r.ratio > best.ratio) best = r;
      if (m && m.ratio >= CAPTION_MIN) break search;
    }
    if (best.ratio < CAPTION_MIN || caption.y !== best.y || caption.shade !== best.shade) { caption.y = best.y; caption.shade = best.shade; await S.evaluate(`stage.caption(${JSON.stringify(caption)})`); }
    capResult = best;
    if (best.y !== ys[0]) notes.push(`the caption moved to ${Math.round(best.y * 100)}% down the frame, where the held photo is calmer`);
  }

  const grab = async (q) => Buffer.from((await S.evaluate(`stage.capture(${q})`)).split(",")[1], "base64");
  const outputs = [];
  const rows = frames.map((f, i) => ({ file: info[i].file, echo: !!info[i].echo, w: info[i].w, h: info[i].h, faces: info[i].faces, faceList: info[i].faceList.map((d) => [d.x, d.y, d.s, d.q].map((v) => +v.toFixed(3))), focus: info[i].focus.map((v) => +v.toFixed(3)), focusGiven: !!info[i].focusGiven, light: { x: +info[i].light.x.toFixed(3), y: +info[i].light.y.toFixed(3), shaft: +shaftOf(info[i]).toFixed(2) }, dir: f.dir, portraitInLandscape: f.portraitInLandscape, pale: +paleness(info[i], placeAt(info[i], f, 0), W, H).toFixed(2), zoom: +f.z.toFixed(4), zoomOverCover: +f.cover.toFixed(3), inside: +f.faceInside.toFixed(3), peak: +peaks[i].toFixed(3) }));
  const checks = [checkInput({ count: uniq.length, blowups, dupes, pale: rows.filter((r) => !r.echo && r.pale >= 0.8).map((r) => r.file) }), checkFraming(rows.filter((r) => !r.echo)), checkOverlap(overlaps, kind)];
  const grid = [];
  if (beats) for (let k = 0; k < beats.length - 1; k++) for (let d = 0; d < plan.div; d++) grid.push(beats[k] + ((beats[k + 1] - beats[k]) * d) / plan.div);
  else for (let k = 0; k < 400; k++) grid.push(LEAD + k * plan.step);
  checks.push(checkTiming({ peaks, grid, step: plan.step, music: musicNote }));
  if (kind.night || kind.street) notes.push(`this reads as ${kind.night ? "a night" : "a street"} set: busy overlaps are reported as warnings, not failures`);

  if (opt("stills")) {
    // frames at the given times (seconds), e.g. --stills 1.2,3.4 (with --preview off): for a close look
    for (const ts of opt("stills").split(",")) {
      const t = Math.max(0, Math.min(length - 1 / FPS, Number(ts)));
      await S.evaluate(`stage.frame(${JSON.stringify(specAt(t, Math.round(t * FPS)))})`);
      const f = `${base}-still-${t.toFixed(2)}.jpg`; writeFileSync(f, await grab(0.95)); outputs.push(f);
    }
  } else if (preview) {
    // every photo at its peak, then the poster, on one sheet
    const dir = join(work, "pv"); mkdirSync(dir, { recursive: true });
    const ts = [...peaks.map((p, i) => (i === 0 ? 0 : p)).filter((_, i) => !info[i].echo), posterT];
    for (const [k, t] of ts.entries()) { await S.evaluate(`stage.frame(${JSON.stringify(specAt(t, Math.round(t * FPS)))})`); writeFileSync(join(dir, `${String(k).padStart(3, "0")}.jpg`), await grab(0.9)); }
    const cols = W > H ? 5 : 8, tw = W > H ? 360 : 200;
    spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", join(dir, "%03d.jpg"), "-vf", `scale=${tw}:-2,tile=${cols}x${Math.ceil(ts.length / cols)}:padding=6:color=white`, "-frames:v", "1", "-q:v", "3", `${base}-preview.jpg`]);
    outputs.push(`${base}-preview.jpg`);
    await S.evaluate(`stage.frame(${JSON.stringify(specAt(posterT, Math.round(posterT * FPS)))})`); writeFileSync(`${base}-poster.jpg`, await grab(0.95)); outputs.push(`${base}-poster.jpg`);
    checks.push(checkCaption(capResult, spec.format));
  } else {
    // 15. the film: every frame drawn in the page, piped to FFmpeg as JPEG
    const total = Math.round(length * FPS), silent = join(work, "silent.mp4");
    const ff = spawn("nice", ["-n", "10", "ffmpeg", "-y", "-v", "error", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(FPS), "-i", "pipe:0", "-c:v", "libx264", "-preset", "slow", "-tune", "film", "-crf", draft ? "24" : "20", "-maxrate", "11M", "-bufsize", "16M", "-pix_fmt", "yuv420p", "-movflags", "+faststart", silent], { stdio: ["pipe", "ignore", "inherit"] });
    let broken = null; ff.stdin.on("error", (e) => (broken = e)); const done = once(ff, "close");
    const t0 = Date.now();
    for (let fi = 0; fi < total; fi++) {
      if (broken) throw broken;
      await S.evaluate(`stage.frame(${JSON.stringify(specAt(fi / FPS, fi))})`);
      if (!ff.stdin.write(await grab(0.95))) await once(ff.stdin, "drain");
      if (fi % 90 === 0) log(`  frame ${fi + 1}/${total} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    ff.stdin.end(); const [code] = await done; if (code !== 0) throw new Error("FFmpeg could not encode the film");
    if (errs.length) throw new Error(errs.join("\n"));
    await S.evaluate(`stage.frame(${JSON.stringify(specAt(posterT, Math.round(posterT * FPS)))})`); writeFileSync(`${base}-poster.jpg`, await grab(0.95));

    // 16. sound: the song's window (or the built-in bed), faded, at -14 LUFS with the true peak at most -1.5 dBTP
    const mp4 = `${base}.mp4`;
    if (music) {
      const cut = join(work, "cut.wav");
      const inArgs = music.kind === "file" ? ["-ss", String(Math.max(0, music.offset)), "-t", String(length), "-i", music.file] : ["-i", music.file];
      spawnSync("ffmpeg", ["-v", "error", "-y", ...inArgs, "-af", `afade=t=in:d=${music.kind === "file" ? 0.25 : 0.02},afade=t=out:st=${(length - 1.1).toFixed(2)}:d=1.1,apad`, "-t", String(length), "-ar", "48000", "-ac", "2", cut]);
      const L = loudness(cut), gain = L.I != null ? -14 - L.I : 0, lev = join(work, "level.wav");
      spawnSync("ffmpeg", ["-v", "error", "-y", "-i", cut, "-af", `volume=${gain.toFixed(2)}dB,alimiter=limit=0.82:level=false`, "-ar", "48000", lev]);
      const r = spawnSync("nice", ["-n", "10", "ffmpeg", "-v", "error", "-y", "-i", silent, "-i", lev, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", String(length), "-movflags", "+faststart", mp4]);
      if (r.status !== 0) throw new Error("FFmpeg could not add the sound: " + String(r.stderr));
    } else spawnSync("cp", [silent, mp4]);
    outputs.push(mp4, `${base}-poster.jpg`);
    // contact sheet: a frame every 0.5 s
    const nS = Math.ceil(length / 0.5), cols = W > H ? 6 : 8;
    spawnSync("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", `fps=2,scale=${W > H ? 320 : 180}:-2,tile=${cols}x${Math.ceil(nS / cols)}:padding=4:color=white`, "-frames:v", "1", "-q:v", "3", `${base}-sheet.jpg`]);
    outputs.push(`${base}-sheet.jpg`);
    log(`wrote the film in ${((Date.now() - t0) / 1000).toFixed(0)} s; checking it`);

    // 17. checks on the encoded film
    const expect = (k) => {
      const t = k / FPS, t1 = (k + 1) / FPS;
      for (let i = 1; i < n - 1; i++) {
        if (opacity(i, t, peaks) < 0.9 || opacity(i, t1, peaks) < 0.9) continue;
        const fr = frames[i]; if (fr.dir[0] === 0 && fr.dir[1] === 0) return null;
        const a = transformAt(i, t, peaks, fr), b = transformAt(i, t1, peaks, fr);
        return { along: Math.hypot(b.o[0] - a.o[0], b.o[1] - a.o[1]), dir: fr.dir };
      }
      return null;
    };
    if (variant.push) checks.push({ id: "motion", ok: true, detail: "push-in variant: no sideways glide to measure" });
    else checks.push(checkMotion(measureMotion(mp4, expect, W)));
    const stats = frameStats(mp4, Array.from({ length: Math.floor((length - DIP - 0.05) / 0.5) + 1 }, (_, k) => k * 0.5));
    // a flash burst may whiten a frame for a tenth of a second; blown out means it stays that way
    for (const st of stats) if (st.clip > 0.06) {
      const around = frameStats(mp4, [Math.max(0, st.t - 0.2), Math.min(length - DIP - 0.05, st.t + 0.2)]);
      st.brief = around.some((a) => a.clip <= 0.06);
    }
    checks.push(checkLight(stats, { shafts: uniq.filter((p) => shaftOf(p) > 0.3).length, photos: uniq.length }));
    checks.push(checkCaption(capResult, spec.format));
    checks.push(checkLoudness(mp4, !!music));
    checks.push(checkFile(mp4, { variant: spec.variant, W, H }));
  }

  // 18. edit.json and the report
  const resolved = { name: spec.name, format: spec.format, size: [W, H], variant: spec.variant, look: spec.look, order: spec.order, music: musicNote, step: +plan.step.toFixed(4), length: +length.toFixed(3), peaks: peaks.map((p) => +p.toFixed(3)), photos: rows, overlaps, set: { night: kind.night, street: kind.street, meanL: +kind.meanL.toFixed(1), meanBusy: +kind.meanBusy.toFixed(2) }, caption: capResult, notes };
  writeFileSync(join(out, "edit.json"), JSON.stringify(resolved, null, 1));
  outputs.push(join(out, "edit.json"));
  runReport(out, { name: spec.name, checks, music: musicNote, outputs, notes, plan: { photos: uniq.length, order: spec.order === "auto" ? "auto order" : "your order", variant: spec.variant, look: spec.look, format: spec.format, step: plan.step, length } });
  for (const nt of notes) log(`note: ${nt}`);
  for (const c of checks) log(`${c.ok && !c.warn ? "ok  " : c.warn ? "warn" : "FAIL"} ${c.id}: ${c.detail}`);
  for (const f of outputs) log(`wrote ${f}`);
  log(`wrote ${join(out, "quality-report.md")}`);
  exitCode = checks.some((c) => !c.ok) ? 3 : 0;
} catch (e) {
  console.error(e.stack || e.message);
  exitCode = 1;
} finally {
  cleanup();
}
process.exit(exitCode);
