#!/usr/bin/env node
// one-take-app-teaser: teaser.json -> the film (MP4), its cover, a contact sheet and a report.
//   node scripts/render.mjs teaser.json [--out DIR] [--check | --preview] [--brand PATH|NAME] [--fresh]
//   node scripts/render.mjs --tools       is everything here that this computer needs?
// --check: plan the camera and check it, no pictures. --preview: also the contact sheet, no film.
// --fresh: capture the pages again. Screens are kept in DIR/.work.
// Exit codes: 0 ok, 1 bad spec or pictures (every problem listed), 2 missing tool, 3 a check failed.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { analyze, decode } from "./beat.mjs";
import { BrandError, fontFor, loadBrand, withBrand } from "./brand.mjs";
import { fromBrand } from "./brand-map.mjs";
import { findChrome } from "./chrome.mjs";
import { probe, ToolError } from "./image.mjs";
import { contrast, LOOKS } from "./looks.mjs";
import { make } from "./make.mjs";
import { grade } from "./match.mjs";
import { measureCuts } from "./measure.mjs";
import { ocrTool } from "./ocr.mjs";
import { openStage } from "./film.mjs";
import { prepare } from "./shots.mjs";
import { compose } from "./sound.mjs";
import { file as fileName, readSpec, SpecError } from "./spec.mjs";

const args = process.argv.slice(2), flag = (n) => args.includes("--" + n), opt = (n) => { const i = args.findIndex((a) => a === "--" + n || a.startsWith(`--${n}=`)); return i < 0 ? null : args[i].includes("=") ? args[i].slice(n.length + 3) : args[i + 1]; };
const fail = (code, lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(code); }, log = (...a) => console.log(...a);
const has = (c) => { const r = spawnSync(c, ["-version"]); return !r.error && r.status === 0; };
const missing = [!has("ffmpeg") && "FFmpeg", !has("ffprobe") && "ffprobe", !findChrome() && "Google Chrome, Chromium or Edge (or set CHROME_PATH)"].filter(Boolean);
if (missing.length) fail(2, `missing: ${missing.join(", ")}`);
if (flag("tools")) { log(`ok: Node ${process.version}, FFmpeg, Chrome. Reading words in screenshots: ${{ vision: "macOS text recognition", tesseract: "Tesseract" }[ocrTool()] ?? "not available (install Tesseract, or give page addresses); without it the checks for cut text and private data only work on pages"}`); process.exit(0); }
const specFile = args.find((a, i) => !a.startsWith("--") && !["--out", "--brand"].includes(args[i - 1])); if (!specFile || !existsSync(specFile)) fail(1, specFile ? `${specFile} doesn't exist` : "usage: node scripts/render.mjs teaser.json [--out DIR] [--check | --preview] [--brand PATH] [--fresh] | --tools");

const profiles = []; let stageOpen = null; process.on("SIGINT", () => { stageOpen?.close(); process.exit(130); }); process.on("SIGTERM", () => { stageOpen?.close(); process.exit(143); });
try {
  const dir = dirname(resolve(specFile)); let raw; try { raw = JSON.parse(readFileSync(specFile, "utf8")); } catch (e) { fail(1, `${specFile} isn't valid JSON: ${e.message}`); }
  const brand = await loadBrand({ spec: raw, specDir: dir, flag: opt("brand"), skill: { paper: "#FFFFFF", lightOnly: true } }); const { brand: _b, ...own } = raw; void _b;
  const spec = readSpec(brand ? withBrand(own, fromBrand(brand)) : own), out = resolve(opt("out") ?? "out"), work = join(out, ".work"), base = fileName(spec); mkdirSync(work, { recursive: true });
  const shots = await prepare(spec, dir, work, { fresh: flag("fresh"), log });

  // the user's own track: cuts fall on its beats
  let clock = null, track = null, beats = null;
  if (spec.music && spec.music !== "built-in") { track = resolve(dir, spec.music); if (!existsSync(track)) throw new SpecError([`"music": ${spec.music} doesn't exist`]); const a = analyze(decode(track)), b = a.beats.filter((t) => t >= (spec.musicStart ?? a.beats[0] ?? 0) - 0.02); if (b.length > 12) { const gap = (b.at(-1) - b[0]) / (b.length - 1), k = gap < 0.38 ? 2 : 1, half = gap > 0.7; beats = half ? b.flatMap((t, i) => (i + 1 < b.length ? [t, (t + b[i + 1]) / 2] : [t])) : b.filter((_, i) => i % k === 0); const t0 = beats[0]; clock = (n) => Math.round(((beats[n] ?? beats.at(-1) + (n - beats.length + 1) * 0.5) - t0) * 60) / 60; } }
  const made = make(spec, shots, work, { log, clock }), { st, lint, stage, band, end, cuts, seconds } = made, facts = [];
  for (const n of stage.notes) log(n);
  log(`${seconds.toFixed(1)} s, ${stage.W} x ${stage.H}, look ${spec.look}, band ${band.ground} (${band.name})`);
  cuts.forEach((c, k) => { if (k) log(`  ${st.shots[k].from.toFixed(1)} s  ${shots[k - 1].id} > ${shots[k].id}  on ${c.what}${c.state ? ", the same screen changing" : `, ${Math.round(c.score * 100)}% of the picture carries (${grade(c.score)})`}`); });
  const errors = [...lint.errors], warn = [...lint.notes]; let words = [], measured = null, sound = null;

  if (!flag("check")) {
    const font = brand ? fontFor(brand, "display", { output: "video" }) : null; stageOpen = await openStage(made, shots, { profile: join(work, ".chrome-" + process.pid), fontFile: font?.file ?? null }); words = stageOpen.words;
    const U = Math.min(stage.W, stage.H), m = 0.03 * U; words.forEach((w, i) => { if (w.box[0] < m || w.box[2] > stage.W - m || w.box[3] > stage.H - 0.012 * U || w.box[1] < stage.H - end.bandH + 0.012 * U) errors.push({ check: "words", text: `the closing ${i ? "line" : "name"} "${w.text}" doesn't fit its band. Shorten it.` }); if (w.size < 0.029 * U) errors.push({ check: "words", text: `the closing ${i ? "line" : "name"} comes out ${w.size.toFixed(0)} px, too small. Shorten the words.` }); });
    if (words.length > 1 && stage.W > stage.H && words[1].box[0] - words[0].box[2] < 0.03 * U) errors.push({ check: "words", text: "the closing name and line touch. Shorten the line." });
    if (contrast(band.ground, band.ink) < 4.5) errors.push({ check: "words", text: `the closing words have only ${contrast(band.ground, band.ink).toFixed(1)}:1 contrast on their band` });
    // contact sheet: a picture every half second, the time under it
    const n = Math.floor(seconds / 0.5 + 1e-6) + 1, tmp = join(work, "sheet"); rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp);
    for (let i = 0; i < n; i++) await stageOpen.still(Math.round(i * 0.5 * st.fps), join(tmp, `${String(i).padStart(3, "0")}.png`), 480 / stage.W);
    const cols = stage.W > stage.H ? 5 : 7, sh = spawnSync("ffmpeg", ["-v", "error", "-y", "-i", join(tmp, "%03d.png"), "-vf", `tile=${cols}x${Math.ceil(n / cols)}:padding=10:margin=10:color=0xffffff`, "-frames:v", "1", "-q:v", "3", join(out, `${base}-sheet.jpg`)], { encoding: "utf8" }); if (sh.status) throw new Error(sh.stderr); rmSync(tmp, { recursive: true, force: true });
    // the two pictures either side of every cut
    const cutDir = join(out, "cuts"); mkdirSync(cutDir, { recursive: true }); for (const [i, s] of st.shots.slice(1).entries()) { const f = Math.round(s.from * st.fps); await stageOpen.still(f - 1, join(cutDir, `${i + 1}-before.jpg`), 0.5); await stageOpen.still(f, join(cutDir, `${i + 1}-after.jpg`), 0.5); }
    await stageOpen.still(st.N - 1, join(out, `${base}-cover.png`));
    facts.push(`${base}-sheet.jpg (a picture every half second, ${cols} in a row)`, `${base}-cover.png`, "cuts/ (the picture before and after every cut)");
    if (!flag("preview") && !errors.length) {
      const wav = join(work, "sound.wav"), cutTimes = st.shots.slice(1).filter((s) => !s.state).map((s) => s.from), stop = Math.round(film(st) * 2) / 2;
      if (!track) { compose(st, { bed: made.look.bed, cuts: cutTimes, stop, out: wav, seconds, music: spec.music !== false }); sound = spec.music === false ? "air only, no music" : "built-in, composed in code"; }
      else { const air = join(work, "air.wav"); compose(st, { bed: made.look.bed, cuts: cutTimes, stop, out: air, seconds, music: false }); const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-ss", String(beats?.[0] ?? spec.musicStart ?? 0), "-t", String(seconds), "-i", track, "-i", air, "-filter_complex", `[0:a]aresample=44100,aformat=channel_layouts=stereo,loudnorm=I=-16:TP=-2,aresample=44100,apad,atrim=0:${seconds},afade=t=out:st=${seconds - 1.2}:d=1.2[m];[1:a]volume=0.16[a];[m][a]amix=inputs=2:normalize=0[o]`, "-map", "[o]", "-c:a", "pcm_s16le", wav], { encoding: "utf8" }); if (r.status) throw new Error("the music can't be read: " + r.stderr.split("\n")[0]); sound = `${spec.music}, cuts on its beats`; if (!clock) warn.push("no steady beat was found in the music, so the cuts follow the clock instead"); }
      const mp4 = join(out, `${base}.mp4`); log("rendering"); await stageOpen.film(mp4, wav); rmSync(wav, { force: true });
      measured = measureCuts(mp4, st); for (const c of measured) if (c.ok === false) errors.push({ check: "measured", t: c.t, text: `${c.t.toFixed(1)} s, ${c.cut}: in the finished film the picture is ${c.stepPx} px off even motion at the cut` }); else if (c.ok === null) warn.push(`${c.t.toFixed(1)} s, ${c.cut}: the matched part changes too much to be measured in the finished film; the camera plan says ${lint.cuts.find((q) => q.cut === c.cut)?.stepPx} px`);
      const p = probe(mp4); if (p.w !== stage.W || p.h !== stage.H || Math.abs(p.seconds - seconds) > 0.1) errors.push({ check: "file", text: `the film came out ${p.w} x ${p.h}, ${p.seconds.toFixed(1)} s` }); facts.unshift(`${base}.mp4`);
    }
    stageOpen.close(); stageOpen = null;
  }
  const report = { name: spec.name, line: spec.line ?? null, wordsFrom: spec.wordsFrom, format: spec.format, size: [stage.W, stage.H], seconds, look: spec.look, band, brand: brand?.name ?? null, sound, shots: shots.map((s, k) => ({ id: s.id, from: s.src, px: s.px, density: +s.density.toFixed(2), start: st.shots[k].from, closest: lint.sharp[k].closest, wordsRead: s.textsFrom, masked: s.masks.length })), cuts: cuts.slice(1).map((c, i) => ({ ...lint.cuts[i], on: c.what, from: c.from, to: c.to, carries: +c.score.toFixed(2), grade: c.state ? "same screen" : grade(c.score), measuredStepPx: measured?.[i].stepPx ?? null, sameInFilm: measured?.[i].same ?? null })), endHold: lint.hold, words, errors, notes: [...stage.notes, ...warn] };
  writeFileSync(join(out, "report.json"), JSON.stringify(report, null, 1));
  const md = [`# ${spec.name}: how it was made`, "", `${seconds.toFixed(1)} s, ${stage.W} x ${stage.H}, 60 pictures a second. Look: ${spec.look}. Closing band: ${band.ground}. Sound: ${sound ?? "not made yet"}.`, "", "| Starts | Screen | From | Pixels | Closest zoom (1 = every pixel) |", "|---|---|---|---|---|", ...report.shots.map((s) => `| ${s.start.toFixed(1)} s | ${s.id} | ${s.from} | ${s.px.join(" x ")} | ${s.closest} |`), "", "| Cut | On | Picture that carries across | Step planned | Step in the film |", "|---|---|---|---|---|", ...report.cuts.map((c) => `| ${c.t.toFixed(1)} s ${c.cut} | ${c.on} | ${c.grade === "same screen" ? "same screen" : `${Math.round(c.carries * 100)}% (${c.grade})`} | ${c.stepPx} px | ${c.measuredStepPx ?? "-"}${c.measuredStepPx == null ? "" : " px"} |`), "", `On-screen words: name "${spec.name}" (from the ${spec.wordsFrom.name})${spec.line ? `, line "${spec.line}" (from the ${spec.wordsFrom.line})` : ""}. Everything else on screen is the interface.`, "", errors.length ? "## Problems" : "All checks passed.", ...errors.map((e) => `- ${e.check}: ${e.text}`), ...(report.notes.length ? ["", "## Notes", ...report.notes.map((n) => `- ${n}`)] : []), ""].join("\n"); writeFileSync(join(out, "report.md"), md);
  if (resolve(specFile) !== join(out, "teaser.json") && !flag("check")) copyFileSync(specFile, join(out, "teaser.json"));
  for (const n of warn) log("note: " + n); if (facts.length) log(`in ${out}: ${facts.join(", ")}, report.md`);
  if (errors.length) fail(3, [`${errors.length} check${errors.length > 1 ? "s" : ""} failed:`, ...errors.map((e) => `  ${e.check}: ${e.text}`)]);
  log("all checks passed"); process.exit(0);
} catch (e) {
  stageOpen?.close(); for (const p of profiles) rmSync(p, { recursive: true, force: true });
  if (e instanceof SpecError) fail(1, e.list); if (e instanceof BrandError) fail(e.code ?? 1, e.message); if (e instanceof ToolError) fail(2, e.message); if (process.env.OTA_DEBUG) throw e; fail(1, e.message);
}
/** When the camera has come to rest. */
function film(st) { return st.shots.at(-1).from + Math.max(1.4, Math.min(2, (st.N / st.fps - st.shots.at(-1).from) * 0.5)); }
