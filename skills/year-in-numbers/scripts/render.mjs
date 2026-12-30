#!/usr/bin/env node
// Render a year-in-numbers recap from recap.json: a 9:16 story video (H.264), its poster frame,
// a 3:4 and a 4:5 carousel, a 1:1 summary card and a contact sheet.
// Usage: node render.mjs <recap.json> [--out=<folder>] [--stills] [--draft]
//   --stills  only the images and the contact sheet (fast; look at them before the video)
//   --draft   the video at half size and 15 fps, for a quick motion check
// Exit codes: 0 ok, 1 bad input, 2 missing tool, 3 a check failed (names the card), 4 render failed.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findChrome, launch } from "./chrome.mjs";
import { FORMATS, cardName, normalize, validate } from "./recap.mjs";
import { TYPES as VOICES, resolvePalette } from "./palettes.mjs";
import { stageFonts } from "./fonts.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const fail = (code, msg) => { console.error(msg); process.exit(code); };
if (!file) fail(1, "Usage: node render.mjs <recap.json> [--out=<folder>] [--stills] [--draft]");

let raw;
try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { fail(1, `Can't read ${file}: ${e.message}`); }
const errors = validate(raw);
if (errors.length) fail(1, `recap.json needs fixing:\n- ${errors.join("\n- ")}`);
const baseDir = resolve(dirname(file));
const recap = normalize(raw);
const musicPath = recap.music ? resolve(baseDir, recap.music) : null;
if (musicPath && !existsSync(musicPath)) fail(1, `music file ${recap.music} was not found (paths are relative to recap.json)`);
const { palette, warnings } = resolvePalette(raw);
for (const w of warnings) console.warn(`Warning: ${w}`);
const stillsOnly = args.includes("--stills"), draft = args.includes("--draft");
const out = resolve(opt("out") ?? join(baseDir, "out"));

if (spawnSync("ffmpeg", ["-version"]).status !== 0) fail(2, "FFmpeg is needed. macOS: brew install ffmpeg · Windows: winget install ffmpeg · Linux: your package manager.");
const chrome = findChrome();
if (!chrome) fail(2, "Google Chrome, Chromium or Edge is needed. Install Chrome, or set CHROME_PATH.");

mkdirSync(out, { recursive: true });
const stageDir = join(out, ".stage");
mkdirSync(join(stageDir, "fonts"), { recursive: true });

// ---- fonts: the Latin families, and for Chinese only the character chunks the recap uses ----
const { faces, missing } = stageFonts(join(stageDir, "fonts"), JSON.stringify(recap), recap.zh);
if (missing.length) console.warn(`Note: ${missing.slice(0, 12).join("")} are not in the bundled Chinese fonts; your system font draws them.`);

const strip = (f) => readFileSync(join(here, f), "utf8").replace(/^export \{[^}]*\};?\s*$/gm, "").replace(/^export /gm, "");
const engine = [strip("numbers.mjs"), ...["stage-base.js", "stage.js"].map((f) => readFileSync(join(here, f), "utf8"))].join("\n");
const voice = VOICES[palette.type], paletteLabel = palette.label + " · " + voice.label;
const page = (w, h, fmt) => `<!doctype html><html><head><meta charset="utf-8"><style>
${faces.join("\n")}
html, body { margin: 0; background: #000; overflow: hidden; } canvas { display: block; width: ${w}px; height: ${h}px; }
</style></head><body><canvas id="stage"></canvas>
<script id="data" type="application/json">${JSON.stringify({ w, h, fmt, formats: FORMATS, recap, pal: palette, type: voice, paletteLabel }).replace(/</g, "\\u003c")}</script>
<script>${engine}</script></body></html>`;

const profile = join(out, `.chrome-yin-${process.pid}`);
mkdirSync(profile, { recursive: true });
let failure = null;
const written = [];
let session, close;
try {
  ({ session, close } = await launch({ chrome, profile, width: 1080, height: 1920, scale: 1 }));
  await session.send("Page.enable");
  let openAt = "";
  const open = async (w, h, fmt) => {
    const key = `${w}x${h}`;
    if (key === openAt) return;
    const html = join(stageDir, `${key}.html`);
    writeFileSync(html, page(w, h, fmt));
    await session.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    const loaded = new Promise((ok) => { const off = session.on("Page.loadEventFired", () => { off(); ok(); }); });
    await session.send("Page.navigate", { url: pathToFileURL(html).href });
    await loaded;
    await session.evaluate("window.__stage.ready");
    openAt = key;
  };
  const shoot = async (path, quality = 92) => {
    const shot = await session.send("Page.captureScreenshot", { format: "jpeg", quality });
    writeFileSync(path, Buffer.from(shot.data, "base64"));
    written.push(path);
  };
  const last = recap.cards.length - 1;
  const plan = [["story", recap.cards.map((_, i) => i)], ["xhs", recap.cards.map((_, i) => i)], ["ig", recap.cards.map((_, i) => i)], ["square", [last]]];

  // fit checks at every format before anything is written
  const problems = [];
  for (const [key, idx] of plan) {
    const F = FORMATS[key];
    await open(F.w, F.h, F);
    for (const i of idx) for (const p of await session.evaluate(`window.__stage.check(${i})`)) problems.push(`${cardName(recap.cards[i])} at ${F.label}: ${p}`);
  }
  if (problems.length) throw Object.assign(new Error(`Some cards don't fit:\n- ${problems.join("\n- ")}`), { code: 3 });

  // the stills
  for (const [key, dir] of [["xhs", "carousel-3x4"], ["ig", "carousel-4x5"]]) {
    const F = FORMATS[key];
    await open(F.w, F.h, F);
    mkdirSync(join(out, dir), { recursive: true });
    for (const c of recap.cards) { await session.evaluate(`window.__stage.still(${c.index})`); await shoot(join(out, dir, `${c.file}.jpg`)); }
  }
  await open(FORMATS.square.w, FORMATS.square.h, FORMATS.square);
  await session.evaluate(`window.__stage.still(${last})`); await shoot(join(out, "summary-1x1.jpg"));
  await open(FORMATS.story.w, FORMATS.story.h, FORMATS.story);
  await session.evaluate("window.__stage.still(0)"); await shoot(join(out, "poster-9x16.jpg"));
  if (stillsOnly) {
    mkdirSync(join(out, "story-stills"), { recursive: true });
    for (const c of recap.cards) { await session.evaluate(`window.__stage.still(${c.index})`); await shoot(join(out, "story-stills", `${c.file}.jpg`), 85); }
  }
  // the contact sheet
  const rows = Math.ceil((recap.cards.length + 1) / 5), sw = 2360, sh = 190 + rows * (560 + 90) + 30;
  await open(sw, sh, FORMATS.xhs);
  await session.evaluate("window.__stage.sheet()"); await shoot(join(out, "contact-sheet.jpg"), 88);

  // the story video
  if (!stillsOnly) {
    const F = FORMATS.story, fps = draft ? 15 : 30, k = draft ? 0.5 : 1;
    await open(F.w, F.h, F);
    const frames = Math.round(recap.seconds * fps);
    const tmp = join(stageDir, "story.mp4"), target = join(out, "story-9x16.mp4");
    const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-",
      ...(draft ? ["-vf", `scale=${F.w * k}:${F.h * k}:flags=lanczos`] : []),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(fps), ...(draft ? ["-crf", "24", "-preset", "veryfast"] : ["-crf", "18", "-preset", "slow", "-tune", "animation", "-maxrate", "9M", "-bufsize", "18M"]), tmp], { stdio: ["pipe", "inherit", "inherit"] });
    const done = new Promise((ok, no) => ff.on("close", (c) => (c === 0 ? ok() : no(new Error(`ffmpeg exited ${c} while encoding the story`)))));
    let lastShot = null;
    for (let f = 0; f < frames; f++) {
      const changed = await session.evaluate(`window.__stage.frame(${(f / fps).toFixed(4)}, ${f === 0})`);
      if (changed || !lastShot) lastShot = Buffer.from((await session.send("Page.captureScreenshot", { format: "jpeg", quality: 95, optimizeForSpeed: true })).data, "base64");
      if (!ff.stdin.write(lastShot)) await new Promise((ok) => ff.stdin.once("drain", ok));
    }
    ff.stdin.end();
    await done;
    const secs = (frames / fps).toFixed(3);
    const mux = musicPath
      ? ["-y", "-v", "error", "-i", tmp, "-i", musicPath, "-filter_complex", `[1:a]atrim=0:${secs},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0, frames / fps - 1.8).toFixed(2)}:d=1.8,volume=0.9[a]`,
        "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-t", secs, "-movflags", "+faststart", target]
      : ["-y", "-v", "error", "-i", tmp, "-c:v", "copy", "-an", "-movflags", "+faststart", target];
    const r = spawnSync("ffmpeg", mux, { encoding: "utf8" });
    if (r.status !== 0) throw new Error(`mux failed: ${r.stderr.slice(-600)}`);
    written.push(target);
  }
} catch (e) {
  failure = e;
} finally {
  try { close?.(); } catch {}
  await new Promise((ok) => setTimeout(ok, 400));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  rmSync(stageDir, { recursive: true, force: true });
}
if (failure) fail(failure.code ?? 4, failure.message);
console.log(`Wrote ${written.length} files to ${out}`);
console.log(stillsOnly ? "Stills only (no video). Look at contact-sheet.jpg, then run without --stills." : `Story: ${recap.seconds.toFixed(1)} s, ${musicPath ? "with your music" : "silent"}.`);
