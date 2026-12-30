#!/usr/bin/env node
// Render a bar chart race (or a line race) from race.json and its CSV: an MP4 per format
// (1920×1080 16:9 and 1080×1920 9:16), a poster frame each, a check sheet and race-data.json.
// Usage: node race.mjs <race.json> [--out=<folder>] [--stills] [--draft] [--format=16:9|9:16]
//   --stills  checks, posters and check sheets only (fast; look at them before the videos)
//   --draft   videos at half size and 15 fps, for a quick motion check
// Exit codes: 0 ok, 1 bad input, 2 missing tool, 3 a check failed (each problem is named), 4 render failed.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { findChrome, launch } from "./chrome.mjs";
import { TYPES as VOICES } from "./palettes.mjs";
import { stageFonts } from "./fonts.mjs";
import { loadRace, colorProblems, noteProblems, sampleTimes, RACE_FORMATS, modelFor as modelForFormat } from "./race-spec.mjs";
import { totalSeconds, timeOf } from "./race-model.mjs";
import { checkBarsFrame, checkLineFrame, collisions, readability, checkVideo, emptyBands } from "./race-check.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith("--"));
const opt = (k) => args.find((a) => a.startsWith(`--${k}=`))?.slice(k.length + 3);
const fail = (code, msg) => { console.error(msg); process.exit(code); };
if (!file) fail(1, "Usage: node race.mjs <race.json> [--out=<folder>] [--stills] [--draft] [--format=16:9|9:16]");

const r = loadRace(file);
if (r.errors.length) fail(1, `race.json needs fixing:\n- ${r.errors.join("\n- ")}`);
for (const w of r.warnings) console.warn(`Warning: ${w}`);
for (const n of r.notes) console.log(`Data: ${n}`);
const { spec, model, palette, baseDir } = r;
const stillsOnly = args.includes("--stills"), draft = args.includes("--draft");
const out = resolve(opt("out") ?? join(baseDir, "out"));
const formats = opt("format") ? [opt("format")] : spec.formats;
if (formats.some((f) => !RACE_FORMATS[f])) fail(1, `--format must be 16:9 or 9:16`);
const raw = JSON.parse(readFileSync(file, "utf8"));
const musicPath = spec.music ? resolve(baseDir, spec.music) : null;

const modelFor = (f) => modelForFormat(r, f);

// checks that need no browser
const problems = [];
for (const f of formats) for (const p of colorProblems(modelFor(f), spec)) problems.push(`${f}: ${p}`);
problems.push(...noteProblems(model));
const dedupe = (list) => [...new Set(list)];

if (spawnSync("ffmpeg", ["-version"]).status !== 0) fail(2, "FFmpeg is needed. macOS: brew install ffmpeg · Windows: winget install ffmpeg · Linux: your package manager.");
const chrome = findChrome();
if (!chrome) fail(2, "Google Chrome, Chromium or Edge is needed. Install Chrome, or set CHROME_PATH.");

mkdirSync(out, { recursive: true });
const stageDir = join(out, ".race-stage");
mkdirSync(join(stageDir, "fonts"), { recursive: true });
const textAll = JSON.stringify({ spec, labels: model.labels, entities: model.entities, notes: model.notes });
const { faces, missing } = stageFonts(join(stageDir, "fonts"), textAll, spec.zh);
if (missing.length) console.warn(`Note: ${missing.slice(0, 12).join("")} are not in the bundled Chinese fonts; your system font draws them.`);
const strip = (f) => readFileSync(join(here, f), "utf8").replace(/^export \{[^}]*\};?\s*$/gm, "").replace(/^export /gm, "");
const engine = [strip("numbers.mjs"), strip("race-model.mjs"), readFileSync(join(here, "stage-base.js"), "utf8"), readFileSync(join(here, "race-stage.js"), "utf8")].join("\n");
const voice = VOICES[palette.type];
const page = (f, m) => {
  const F = RACE_FORMATS[f];
  const data = { w: F.w, h: F.h, fmt: F, recap: { zh: spec.zh }, pal: palette, type: voice,
    race: { model: m, title: spec.title, subtitle: spec.subtitle, source: spec.source, name: spec.name, colorBy: spec.colorBy } };
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${faces.join("\n")}
html, body { margin: 0; background: #000; overflow: hidden; } canvas { display: block; width: ${F.w}px; height: ${F.h}px; }
</style></head><body><canvas id="stage"></canvas>
<script id="data" type="application/json">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
<script>${engine}</script></body></html>`;
};
const total = totalSeconds(model);
const posterT = () => {
  if (!raw.poster || raw.poster === "end") return total;
  const i = model.labels.indexOf(raw.poster) >= 0 ? model.labels.indexOf(raw.poster) : null;
  return i === null ? total : Math.min(total, timeOf(model, i) + model.tau + 0.05);
};

const profile = join(out, `.chrome-race-${process.pid}`);
mkdirSync(profile, { recursive: true });
let failure = null;
const written = [];
let session, close;
try {
  ({ session, close } = await launch({ chrome, profile, width: 1920, height: 1920, scale: 1 }));
  await session.send("Page.enable");
  const open = async (f) => {
    const F = RACE_FORMATS[f], html = join(stageDir, `${F.file}.html`);
    writeFileSync(html, page(f, modelFor(f)));
    await session.send("Emulation.setDeviceMetricsOverride", { width: F.w, height: F.h, deviceScaleFactor: 1, mobile: false });
    const loaded = new Promise((ok) => { const off = session.on("Page.loadEventFired", () => { off(); ok(); }); });
    await session.send("Page.navigate", { url: pathToFileURL(html).href });
    await loaded;
    await session.evaluate("window.__race.ready");
  };
  const shot = async (quality = 92) => Buffer.from((await session.send("Page.captureScreenshot", { format: "jpeg", quality, optimizeForSpeed: true })).data, "base64");

  // 1. checks at every format: fit, phone-size text, and sampled frames against the data
  for (const f of formats) {
    const F = RACE_FORMATS[f], m = modelFor(f);
    await open(f);
    const lay = await session.evaluate("window.__race.layout()");
    problems.push(...lay.problems.map((p) => `${f}: ${p}`), ...readability(lay.fonts, F).map((p) => `${f}: ${p}`), ...emptyBands(lay.blocks, F.h * 0.1, f));
    let times = sampleTimes(m, 3).filter((T) => T >= m.timeline.intro);
    if (times.length > 90) times = times.filter((_, i) => i % Math.ceil(times.length / 90) === 0);
    times.push(total);
    for (const T of [...new Set(times)]) {
      const pr = await session.evaluate(`window.__race.probe(${T})`);
      problems.push(...(m.chart === "line" ? checkLineFrame(m, pr) : checkBarsFrame(m, pr)).map((p) => `${f}: ${p}`));
      problems.push(...collisions(pr.texts, pr.safe, `${f} at ${pr.label}`));
    }
  }
  const list = dedupe(problems);
  if (list.length) throw Object.assign(new Error(`Some checks failed:\n- ${list.slice(0, 16).join("\n- ")}${list.length > 16 ? `\n- … and ${list.length - 16} more` : ""}`), { code: 3 });

  // 2. posters and check sheets
  for (const f of formats) {
    const F = RACE_FORMATS[f], m = modelFor(f);
    await open(f);
    await session.evaluate(`window.__race.draw(${posterT()})`);
    writeFileSync(join(out, `poster-${F.file}.jpg`), await shot(92)); written.push(`poster-${F.file}.jpg`);
    const ts = Array.from({ length: 8 }, (_, i) => m.timeline.intro + ((total - m.timeline.intro) * (i + 0.5)) / 8);
    ts[7] = total;
    for (const [i, T] of ts.entries()) { await session.evaluate(`window.__race.draw(${T})`); writeFileSync(join(stageDir, `sheet-${i}.jpg`), await shot(85)); }
    const cols = WIDE(f) ? 4 : 8, tw = WIDE(f) ? 640 : 300;
    const sheet = join(out, `check-${F.file}.jpg`);
    const rr = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", join(stageDir, "sheet-%d.jpg"), "-vf", `scale=${tw}:-1,pad=iw+16:ih+16:8:8:color=0xdddddd,tile=${cols}x${8 / cols}`, "-frames:v", "1", "-q:v", "3", sheet], { encoding: "utf8" });
    if (rr.status !== 0) throw new Error(`check sheet failed: ${rr.stderr.slice(-400)}`);
    written.push(`check-${F.file}.jpg`);
  }
  writeFileSync(join(out, "race-data.json"), JSON.stringify({
    chart: model.chart, periods: model.labels, entities: model.entities.map((e) => ({ name: e.name, label: e.label, color: e.color, group: e.group ?? undefined })),
    values: model.values, notes: model.notes.map((n) => ({ at: n.label, text: n.text, from: +n.start.toFixed(2), to: +n.end.toFixed(2) })),
    seconds: +total.toFixed(3), secondsPerStep: +model.timeline.step.toFixed(3), source: spec.source,
  }, null, 1));
  written.push("race-data.json");

  // 3. the videos
  if (!stillsOnly) {
    const fps = draft ? 15 : 30, frames = Math.round(total * fps);
    for (const f of formats) {
      const F = RACE_FORMATS[f], k = draft ? 0.5 : 1;
      await open(f);
      const tmp = join(stageDir, `${F.file}.mp4`), target = join(out, `race-${F.file}.mp4`);
      const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(fps), "-i", "-",
        ...(draft ? ["-vf", `scale=${F.w * k}:${F.h * k}:flags=lanczos`] : []),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", String(fps), ...(draft ? ["-crf", "26", "-preset", "veryfast"] : ["-crf", "23", "-preset", "slow", "-tune", "animation", "-maxrate", "4M", "-bufsize", "8M"]), tmp], { stdio: ["pipe", "inherit", "inherit"] });
      const done = new Promise((ok, no) => ff.on("close", (c) => (c === 0 ? ok() : no(new Error(`ffmpeg exited ${c} while encoding ${f}`)))));
      let last = null;
      for (let i = 0; i < frames; i++) {
        const changed = await session.evaluate(`window.__race.frame(${(i / fps).toFixed(4)}, ${i === 0})`);
        if (changed || !last) last = await shot(94);
        if (!ff.stdin.write(last)) await new Promise((ok) => ff.stdin.once("drain", ok));
      }
      ff.stdin.end();
      await done;
      const secs = (frames / fps).toFixed(3);
      const mux = musicPath
        ? ["-y", "-v", "error", "-i", tmp, "-i", musicPath, "-filter_complex", `[1:a]atrim=0:${secs},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.6,afade=t=out:st=${Math.max(0, frames / fps - 1.8).toFixed(2)}:d=1.8,volume=0.9[a]`,
          "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-t", secs, "-movflags", "+faststart", target]
        : ["-y", "-v", "error", "-i", tmp, "-c:v", "copy", "-an", "-movflags", "+faststart", target];
      const rr = spawnSync("ffmpeg", mux, { encoding: "utf8" });
      if (rr.status !== 0) throw new Error(`mux failed: ${rr.stderr.slice(-600)}`);
      const pr = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,codec_type,width,height:format=duration", "-of", "json", target], { encoding: "utf8" }).stdout || "{}");
      const vp = checkVideo(pr, { w: F.w * k, h: F.h * k, seconds: frames / fps, fps, name: `race-${F.file}.mp4` });
      if (vp.length) throw Object.assign(new Error(`The video check failed:\n- ${vp.join("\n- ")}`), { code: 3 });
      written.push(`race-${F.file}.mp4`);
    }
  }
} catch (e) {
  failure = e;
} finally {
  try { close?.(); } catch {}
  await new Promise((ok) => setTimeout(ok, 400));
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  rmSync(stageDir, { recursive: true, force: true });
}
function WIDE(f) { return RACE_FORMATS[f].w > RACE_FORMATS[f].h; }
if (failure) fail(failure.code ?? 4, failure.message);
console.log(`Wrote ${written.length} files to ${out}: ${written.join(", ")}`);
console.log(`Race: ${model.labels.length} periods (${model.labels[0]} to ${model.labels[model.labels.length - 1]}), ${model.entities.length} ${model.chart === "line" ? "lines" : "entities"}, ${total.toFixed(1)} s${stillsOnly ? "; stills only (no video). Look at the check sheets, then run without --stills." : musicPath ? ", with your music" : ", silent"}.`);
