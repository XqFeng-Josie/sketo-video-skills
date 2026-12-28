#!/usr/bin/env node
// film.json -> MP4 films (16:9 1920x1080, 9:16 1080x1920, 30 fps, H.264), a poster per format,
// render.json (every number on screen with its source, every check) and quality-report.md.
// Silent by default; "music": "file.mp3" mixes the user's own track under it (-14 LUFS).
//
// Usage: node render.mjs film.json [--out dir] [--formats 16:9,9:16] [--stills] [--brand path|name] [--no-lint]
//   --stills  renders each scene's finished frame and a contact sheet, no video (fast: look first).
// Exit: 0 ok, 1 bad input (every problem listed), 2 missing Chrome/FFmpeg, 3 a check failed (named).
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { findChrome, launch } from "./chrome.mjs";
import { BrandError, loadBrand, withBrand } from "./brand.mjs";
import { BRAND_SUPPORT, fromBrand } from "./brand-map.mjs";
import { resolvePalette } from "./palettes.mjs";
import { factTable } from "./facts.mjs";
import { validateSpec } from "./spec.mjs";
import { checkFill, checkFlags, checkGivenMarked, checkIdentities, checkLayout, checkLookalike, checkNoGithubText, checkSecrets, checkStars, checkTraced, checkWords, merge, SAFE, specWords } from "./checks.mjs";
import { lint, loadPlatforms } from "./sketo-lint/lint.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const skill = resolve(here, "..");
const SIZES = { "16:9": [1920, 1080], "9:16": [1080, 1920] };
const FPS = 30;
const tag = (f) => f.replace(":", "x");

const { positionals, values: a } = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, formats: { type: "string" }, stills: { type: "boolean", default: false }, brand: { type: "string" }, "no-lint": { type: "boolean", default: false }, quality: { type: "string", default: "23" } } });
const die = (code, msg) => { console.error(msg); process.exit(code); };
const specPath = positionals[0];
if (!specPath || !existsSync(specPath)) die(1, "Usage: node render.mjs film.json [--out dir] [--formats 16:9,9:16] [--stills] [--brand path|name]");
const specDir = dirname(resolve(specPath));
let spec;
try { spec = JSON.parse(readFileSync(specPath, "utf8")); } catch (e) { die(1, `film.json is not valid JSON: ${e.message}`); }
const problems = validateSpec(spec);
const at = (p) => resolve(specDir, p);
const readJson = (p, what) => { if (!existsSync(at(p))) { problems.push(`${what} ${p} was not found (paths are relative to film.json)`); return null; } try { return JSON.parse(readFileSync(at(p), "utf8")); } catch (e) { problems.push(`${what} ${p} is not valid JSON`); return null; } };
const histories = {};
if (typeof spec.history === "string") histories.main = readJson(spec.history, "history");
for (const [k, p] of Object.entries(spec.histories ?? {})) histories[k] = readJson(p, `histories.${k}`);
for (const [k, h] of Object.entries(histories)) if (h && h.schema !== "sketo.repo-history/1") problems.push(`${k === "main" ? spec.history : spec.histories[k]} is not a history.json from read-history.mjs`);
const stars = spec.stars ? readJson(spec.stars, "stars") : null;
const musicPath = spec.music ? at(spec.music) : null;
if (musicPath && !existsSync(musicPath)) problems.push(`music ${spec.music} was not found`);
let brand = null;
try { brand = await loadBrand({ spec, specDir, flag: a.brand, skill: { paper: "#F2EEE3", lightOnly: true } }); }
catch (e) { if (e instanceof BrandError) die(e.code ?? 1, e.message); throw e; }
if (brand && BRAND_SUPPORT !== "none") spec = withBrand(spec, fromBrand(brand));
const { palette, notes: palNotes, problems: palProblems } = resolvePalette(spec.palette ?? "moss");
problems.push(...palProblems);
if (problems.length) die(1, `film.json has ${problems.length} problem${problems.length > 1 ? "s" : ""}:\n- ${problems.join("\n- ")}`);
for (const n of palNotes) console.log(`palette: ${n}`);
const formats = (a.formats ? a.formats.split(",") : spec.formats ?? ["16:9", "9:16"]).map((x) => x.trim());
for (const f of formats) if (!SIZES[f]) die(1, `format ${f} is not 16:9 or 9:16`);

// ---- checks before anything is drawn ----
const table = factTable(histories, stars, spec.moments, spec);
const people = Object.values(histories).flatMap((h) => h.people.list.map((p) => ({ where: "a contributor name", text: p.name })));
let pre = merge(
  checkWords(spec, table),
  checkSecrets([...specWords(spec), ...people, ...Object.values(histories).map((h) => ({ where: "the repo name", text: h.repo.name }))]),
  checkIdentities(histories, spec),
  checkStars(spec, stars),
  checkLookalike(palette),
);
const outDir = resolve(a.out ?? specDir);
mkdirSync(outDir, { recursive: true });
const name = spec.name ?? "repo-history";
const report = { skill: "repo-history-film", spec: relative(outDir, resolve(specPath)), name, palette: { name: palette.name, ...palette }, paletteNotes: palNotes, brand: brand ? brand.name : null, formats: {}, numbers: [], checks: { errors: [], warnings: [] } };
const finish = (code) => { report.checks = { errors: [...report.checks.errors], warnings: [...report.checks.warnings] }; writeFileSync(join(outDir, "render.json"), JSON.stringify(report, null, 1) + "\n"); process.exit(code); };
if (pre.errors.length) { report.checks = pre; console.error(`Stopped before rendering, ${pre.errors.length} check${pre.errors.length > 1 ? "s" : ""} failed:\n- ${pre.errors.join("\n- ")}`); finish(3); }
for (const w of pre.warnings) console.log(`warning: ${w}`);

const chrome = findChrome();
if (!chrome) die(2, "Chrome, Chromium or Edge is needed (or set CHROME_PATH).");
if (!a.stills && spawnSync("ffmpeg", ["-version"]).status !== 0) die(2, "FFmpeg is needed for the films (macOS: brew install ffmpeg; Windows: winget install ffmpeg). --stills works without it.");

const work = join(tmpdir(), `repo-history-film-${process.pid}`);
mkdirSync(work, { recursive: true });
const font = (f) => pathToFileURL(join(skill, "assets/fonts", f)).href;
const page = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face { font-family: EBG; src: url(${font("EBGaramond.ttf")}); font-weight: 400 800; }
@font-face { font-family: EBG; src: url(${font("EBGaramond-Italic.ttf")}); font-style: italic; font-weight: 400 800; }
@font-face { font-family: GMono; src: url(${font("GeistMono.ttf")}); font-weight: 100 900; }
html,body{margin:0;background:#fff;overflow:hidden} canvas{display:block}
</style></head><body><canvas id="stage" width="1920" height="1080"></canvas>
<span style="font-family:EBG;position:absolute;opacity:0">a<i>a</i><b>a</b></span><span style="font-family:GMono;position:absolute;opacity:0">a</span>
<script src="${pathToFileURL(join(here, "plates.js")).href}"></script></body></html>`;
writeFileSync(join(work, "page.html"), page);

const { session, close } = await launch({ chrome, profile: join(work, "chrome"), width: 1920, height: 1920, scale: 1, extraArgs: ["--allow-file-access-from-files"] });
let code = 0;
try {
  await session.send("Page.enable");
  const loaded = new Promise((ok) => { const off = session.on("Page.loadEventFired", () => { off(); ok(); }); });
  await session.send("Page.navigate", { url: pathToFileURL(join(work, "page.html")).href });
  await loaded; await session.evaluate("window.__film.ready.then(() => true)");
  const shot = async (W, H, q = 92) => Buffer.from((await session.send("Page.captureScreenshot", { format: "jpeg", quality: q, clip: { x: 0, y: 0, width: W, height: H, scale: 1 } })).data, "base64");
  const lintOutputs = [];
  const errors = [], warnings = [...pre.warnings];
  const seen = new Set();
  const plans = {};
  for (const f of formats) {
    const [W, H] = SIZES[f];
    await session.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    const tl = await session.evaluate(`window.__film.setup(${JSON.stringify({ W, H, palette, histories, stars, spec })})`);
    plans[f] = tl;
    // probe each scene where it has settled (and the credits halfway through its roll)
    const probes = [];
    for (const [i, sc] of tl.scenes.entries()) {
      const times = [sc.start + sc.seconds - 0.2];
      if (sc.plate === "credits") times.unshift(sc.start + sc.seconds * 0.55);
      for (const t of times) {
        const p = await session.evaluate(`window.__film.probe(${t})`);
        const where = `${f} ${sc.plate} at ${t.toFixed(1)} s: `;
        const r = merge(checkLayout(p.items, { W, H, fmt: f, ground: palette.ground, where }), checkTraced(p.items, where), checkNoGithubText(p.items, where), sc.plate === "stars" ? checkGivenMarked(p.items, stars, where) : { errors: [], warnings: [] }, checkFlags(p.items, where), checkFill(p.items, where), checkSecrets(p.items.filter((x) => x.kind === "text").map((x) => ({ where, text: x.text }))));
        errors.push(...r.errors); warnings.push(...r.warnings);
        let bg = null;
        if (!a.stills && !a["no-lint"]) {
          // the same frame without text, so the contrast check measures each label against what is really behind it
          mkdirSync(join(outDir, ".rhf-probe"), { recursive: true });
          bg = `.rhf-probe/${tag(f)}-${probes.length}.png`;
          await session.evaluate(`window.__film.frame(${t}, true)`);
          writeFileSync(join(outDir, bg), Buffer.from((await session.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: W, height: H, scale: 1 } })).data, "base64"));
        }
        probes.push({ t: +t.toFixed(2), items: p.items.filter((x) => x.kind !== "meta").map(({ src, ...x }) => x), scene: i, plate: sc.plate, bg });
        for (const it of p.items) if (it.kind === "text" && /\d/.test(it.text) && !seen.has(it.text + "|" + it.src)) { seen.add(it.text + "|" + it.src); report.numbers.push({ text: it.text, src: it.src }); }
      }
    }
    report.formats[f] = { size: `${W}x${H}`, seconds: tl.total, scenes: tl.scenes };
    lintOutputs.push({ f, W, H, probes, tl });
  }
  report.checks = { errors, warnings };
  if (errors.length) { console.error(`${a.stills ? "Stills written so you can see it, but" : "Stopped before encoding,"} ${errors.length} check${errors.length > 1 ? "s" : ""} failed:\n- ${[...new Set(errors)].join("\n- ")}`); code = 3; }
  if (a.stills) {
    // one finished frame per scene and a contact sheet
    for (const o of lintOutputs) {
      const dir = join(outDir, `stills-${tag(o.f)}`); mkdirSync(dir, { recursive: true });
      await session.send("Emulation.setDeviceMetricsOverride", { width: o.W, height: o.H, deviceScaleFactor: 1, mobile: false });
      await session.evaluate(`window.__film.setup(${JSON.stringify({ W: o.W, H: o.H, palette, histories, stars, spec })}) && true`);
      for (const [i, sc] of o.tl.scenes.entries()) { await session.evaluate(`window.__film.frame(${sc.start + sc.seconds - 0.2})`); writeFileSync(join(dir, `${String(i + 1).padStart(2, "0")}-${sc.plate}.jpg`), await shot(o.W, o.H, 88)); }
      console.log(`wrote ${relative(process.cwd(), dir)}/ (${o.tl.scenes.length} stills)`);
    }
    if (!code) console.log("Look at the stills, then run again without --stills for the films.");
  } else if (!code) {
    for (const o of lintOutputs) {
      const { f, W, H, tl } = o;
      await session.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
      await session.evaluate(`window.__film.setup(${JSON.stringify({ W, H, palette, histories, stars, spec })}) && true`);
      const file = `${name}-${tag(f)}.mp4`, silent = join(work, `silent-${tag(f)}.mp4`), target = musicPath ? silent : join(outDir, file);
      const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "image2pipe", "-c:v", "mjpeg", "-framerate", String(FPS), "-i", "-", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", a.quality, "-preset", "medium", "-tune", "animation", "-movflags", "+faststart", target], { stdio: ["pipe", "inherit", "inherit"] });
      const done = new Promise((ok, no) => ff.on("close", (c) => (c === 0 ? ok() : no(new Error(`ffmpeg exited ${c}`)))));
      const frames = Math.round(tl.total * FPS);
      const t0 = Date.now();
      for (let fr = 0; fr < frames; fr++) {
        await session.evaluate(`window.__film.frame(${fr / FPS})`);
        const img = await shot(W, H);
        if (!ff.stdin.write(img)) await new Promise((ok) => ff.stdin.once("drain", ok));
        if (fr % 150 === 149) process.stdout.write(`  ${f}: ${fr + 1}/${frames} frames, ${Math.round((Date.now() - t0) / 1000)} s\n`);
      }
      ff.stdin.end(); await done;
      if (musicPath) {
        const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", silent, "-i", musicPath, "-filter_complex", `[1:a]atrim=0:${tl.total},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0.8,afade=t=out:st=${Math.max(0, tl.total - 2.5).toFixed(2)}:d=2.5,loudnorm=I=-14:TP=-1.5:LRA=11[a]`, "-map", "0:v", "-map", "[a]", "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-shortest", "-movflags", "+faststart", join(outDir, file)], { stdio: "inherit" });
        if (r.status !== 0) throw new Error("ffmpeg could not mix the music");
      }
      // poster: the first chart plate, finished
      const ps = tl.scenes.find((s) => s.plate !== "title") ?? tl.scenes[0];
      await session.evaluate(`window.__film.frame(${ps.start + ps.seconds - 0.2})`);
      writeFileSync(join(outDir, `${name}-${tag(f)}-poster.jpg`), await shot(W, H, 88));
      console.log(`wrote ${relative(process.cwd(), join(outDir, file))} (${tl.total.toFixed(1)} s, ${musicPath ? "with your music" : "silent"})`);
      const end = tl.scenes.at(-1);
      o.lint = { file, kind: "video", platform: `rhf-${tag(f)}`, frame: { w: W, h: H }, probes: o.probes.map(({ t, items, bg }) => ({ t, items, ...(bg ? { bg } : {}) })), finalHold: end.plate === "end" ? end.seconds * 0.45 : 0, motion: [] };
    }
  }
  close();
  if (!code && !a.stills && !a["no-lint"]) {
    const platforms = loadPlatforms();
    platforms.profiles["rhf-16x9"] = { ...platforms.profiles.default, label: SAFE["16:9"].label, category: "generic", insets: SAFE["16:9"].insets };
    platforms.profiles["rhf-9x16"] = { ...platforms.profiles["meta-stories-reels"], label: SAFE["9:16"].label, insets: SAFE["9:16"].insets };
    const facts = report.numbers.map((n) => n.text).concat([...table.keys()]);
    const r = await lint({ outDir, title: `${name} (repo-history-film)`, brand, facts, outputs: lintOutputs.map((o) => o.lint), platforms, minType: { headline: 0.04, label: 0.026 }, taste: { defaultGround: palette.ground } });
    report.lint = r.verdict;
    rmSync(join(outDir, ".rhf-probe"), { recursive: true, force: true });
    console.log(`quality-report.md: ${r.verdict}`);
    if (r.verdict === "fail") { code = 3; report.checks.errors.push("quality-report.md lists a failed check (see the file)"); }
  }
} catch (e) {
  close();
  console.error(e.stack ?? e.message); code = code || 1;
} finally {
  rmSync(join(outDir, ".rhf-probe"), { recursive: true, force: true });
  await new Promise((ok) => setTimeout(ok, 500));
  try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Chrome may still be writing its profile; the temp folder is the system's */ }
}
finish(code);
