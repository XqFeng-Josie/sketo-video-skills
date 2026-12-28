#!/usr/bin/env node
// stick-figure-friends: doodle.json -> a film (MP4 with music), a poster (its last frame), a contact
// sheet and a quality report.
//   node scripts/build.mjs doodle.json [--out DIR] [--preview]
// Exit codes: 0 ok, 1 bad spec (every problem listed), 2 missing tool, 3 a quality check failed.
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join, dirname, resolve, extname } from "node:path";
import { tmpdir } from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL, fileURLToPath } from "node:url";
import { launch, findChrome, removeProfileSync } from "./chrome.mjs";
import { check, FONT_FILES, moodFor, SEATED } from "./spec.mjs";
import { planStory, planLoop, loopBars, FPS } from "./plan.mjs";
import { analyseTrack, cutLoop, loudness, writeWav } from "./track.mjs";
import { compose } from "./music.mjs";
import { edgeCrispness } from "./ledges.mjs";
import { runChecks, writeReport, LEGIBLE } from "./checks.mjs";

const here = dirname(fileURLToPath(import.meta.url)), root = resolve(here, "..");
const WORDS_CLUTTER = 0.12; // the most of the words' box that may lie on strong photo edges before automatic placement moves them
const args = process.argv.slice(2), flag = (k) => args.includes(`--${k}`), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const fail = (code, lines) => { for (const l of [].concat(lines)) console.error(l); process.exit(code); };
if (!args[0] || args[0].startsWith("--")) fail(1, "usage: node scripts/build.mjs doodle.json [--out DIR] [--preview]");

// 1. tools
if (+process.versions.node.split(".")[0] < 22) fail(2, `Node.js 22 or newer is needed (this is ${process.version}).`);
for (const t of ["ffmpeg", "ffprobe"]) if (spawnSync(t, ["-version"]).status !== 0) fail(2, `${t} wasn't found. Install FFmpeg (macOS: brew install ffmpeg; Windows: winget install ffmpeg).`);
const chrome = findChrome(); if (!chrome) fail(2, "Google Chrome, Chromium or Edge wasn't found. Install one, or set CHROME_PATH.");

// 2. spec
const specFile = resolve(args[0]); let raw;
try { raw = JSON.parse(readFileSync(specFile, "utf8")); } catch (e) { fail(1, `${args[0]}: ${e.message}`); }
const { errors, spec } = check(raw, dirname(specFile));
if (errors.length) fail(1, ["doodle.json has problems:", ...errors.map((e) => `  - ${e}`)]);
const out = resolve(opt("out", join(dirname(specFile), "doodle-out"))); mkdirSync(out, { recursive: true });
const name = spec.name.replace(/[^a-z0-9-]+/gi, "-").toLowerCase(), fmt = spec.format.replace(":", "x"), base = join(out, `${name}-${fmt}`);
const work = mkdtempSync(join(tmpdir(), "pdf-work-"));
const log = (...a) => console.log(...a);

// 3. music and timeline
let audio = null, plan, musicNote, beatInfo = {}; const adjust = [];
if (spec.music.file) {
  const an = analyseTrack(spec.music.file);
  beatInfo = { bpm: +an.bpm.toFixed(1), confidence: +an.confidence.toFixed(2), onsets: an.onsets.map((o) => o.t) };
  if (spec.mode === "loop" || spec.music.use === "loop") {
    const bars = spec.music.bars ?? loopBars((60 / an.bpm) * 4);
    const cut = cutLoop(spec.music.file, an, bars, join(work, "loop.wav"), { start: spec.music.start, fps: FPS });
    if (cut.error) fail(1, cut.error);
    audio = cut.file; plan = planLoop({ beats: cut.beats, duration: cut.seconds });
    musicNote = `your track, a ${bars}-bar loop from ${cut.start.toFixed(2)} s to ${cut.end.toFixed(2)} s (speed fitted to the frame grid by ${((cut.stretch - 1) * 100).toFixed(2)}%)`;
    beatInfo.onsets = an.onsets.map((o) => o.t - cut.start).filter((t) => t >= 0 && t <= cut.seconds);
  } else {
    plan = planStory({ beats: an.beats, downbeats: an.downbeats, duration: an.duration, scenes: spec.scenes });
    audio = spec.music.file; musicNote = `your track, whole (${an.duration.toFixed(1)} s)`;
  }
  const L = loudness(audio); beatInfo.loudnessIn = L;
  if (L.I != null && Math.abs(L.I + 14) > 1) { const g = (-14 - L.I).toFixed(2), lv = join(work, "level.wav"); spawnSync("ffmpeg", ["-v", "error", "-y", "-i", audio, "-af", `volume=${g}dB,alimiter=limit=0.89`, "-ar", "44100", lv]); audio = lv; musicNote += `, level set to -14 LUFS (${g} dB)`; }
} else if (spec.music.mood !== "none") {
  const mood = spec.music.mood === "auto" ? moodFor(spec.scenes.map((s) => s.template)) : spec.music.mood;
  const loop = spec.mode === "loop";
  const bars = spec.music.bars ?? (loop ? 6 : spec.scenes.reduce((a, s, i) => a + (s.bars ?? (spec.scenes.length === 1 ? 10 : i === 0 || i === spec.scenes.length - 1 ? 5 : 4)), 0));
  const song = compose(mood, { bars, ending: !loop });
  audio = join(work, "composed.wav"); writeWav(audio, song.L, song.R, 44100);
  const L = loudness(audio); if (L.I != null) writeWav(audio, song.L, song.R, 44100, 10 ** ((-14 - L.I) / 20));
  plan = loop ? planLoop({ beats: song.beats, duration: song.seconds }) : planStory({ beats: song.beats.slice(0, -1), downbeats: song.downbeats, duration: song.seconds, scenes: spec.scenes });
  musicNote = `a ${mood} loop composed in code (${song.bpm} BPM, ${bars} bars${loop ? "" : ", with an ending"})`;
} else {
  const beats = []; for (let t = 0; t <= 20; t += 0.5) beats.push(t);
  plan = spec.mode === "loop" ? planLoop({ beats: beats.slice(0, 17), duration: 8 }) : planStory({ beats, downbeats: beats.filter((_, i) => i % 4 === 0), duration: Math.min(20, 5 + spec.scenes.length * 5), scenes: spec.scenes });
  musicNote = "no music (silent)";
}
if (plan.error) fail(1, plan.error);

// 3b. is a stage a soft horizon (sea, fog, a plain) rather than something to stand on?
const stageInfo = spec.scenes.map((sc) => {
  if (sc.cup) return null;
  const us = sc.stage.map((p) => p[0]), span = Math.max(...us) - Math.min(...us), crisp = edgeCrispness(sc.photo, sc.stage);
  return { softHorizon: span >= 0.5 && crisp != null && crisp < 0.4, crisp, seated: SEATED.has(sc.template), template: sc.template };
});

// 4. the page
const dataUrl = (p) => { const e = extname(p).slice(1).toLowerCase(); const mime = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", ttf: "font/ttf" }[e]; return `data:${mime};base64,${readFileSync(p).toString("base64")}`; };
const [W, H] = spec.size;
const fontsUsed = new Set(spec.scenes.filter((s) => s.words).map((s) => s.words.font));
const film = {
  size: [W, H], fps: FPS, beats: plan.beats, loop: !!plan.loop, drawings: plan.drawings,
  fonts: Object.fromEntries([...fontsUsed].map((f) => [f, dataUrl(join(root, "assets/fonts", FONT_FILES[f]))])),
  scenes: spec.scenes.map((s, i) => Object.assign({}, s, plan.scenes[i], { photo: dataUrl(s.photo), sizePx: s.sizeShare * H, friends: spec.friends, weight: spec.weight,
    horizon: s.template === "fishing",
    words: s.words && Object.assign({}, s.words, { sizePx: s.words.sizeShare * W }) })),
};
const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
const br = await launch({ chrome, profile, width: Math.min(W, 1280), height: Math.min(H, 1280), scale: 1, url: pathToFileURL(join(root, "assets/stage.html")).href, extraArgs: ["--allow-file-access-from-files"] });
const ses = br.session;
const cleanup = () => { try { br.close(); } catch {} try { removeProfileSync(br.proc, profile); } catch {} try { rmSync(work, { recursive: true, force: true }); } catch {} };
let exitCode = 0;
try {
  for (let i = 0; i < 100; i++) { if (await ses.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
  let info = await ses.evaluate(`PDF.init(${JSON.stringify(film)})`);
  const arcErr = info.plan.map((p, i) => p.error && `scene ${i + 1}: ${p.error}`).filter(Boolean);
  if (arcErr.length) { cleanup(); fail(1, ["doodle.json has problems:", ...arcErr.map((e) => `  - ${e}`)]); }
  const grab = async (q = 0.93) => Buffer.from(await ses.evaluate(`PDF.grab('image/jpeg', ${q})`), "base64");
  // the stage settles onto the edge under the friend's home spot: where the photo changes most between
  // just above and just below, within 40 px of the stage as read
  { let moved = false;
    for (let i = 0; i < film.scenes.length; i++) { const sc = film.scenes[i]; if (sc.cup) continue; const x = info.plan[i].home;
      const c = await ses.evaluate(`PDF.contact(${i}, ${x})`); if (c.strength < 18 || Math.abs(c.offset) <= 3) continue;
      sc.stageShift = (sc.stageShift || 0) + c.offset * (H / 1920); moved = true; adjust.push(`scene ${i + 1}: stage settled ${Math.abs(c.offset)} px ${c.offset > 0 ? "lower" : "higher"}, onto the edge under the friend`); }
    if (moved) info = await ses.evaluate(`PDF.init(${JSON.stringify(film)})`); }
  // the frames that show each scene: its last frame (the closing pose), and one early in its steady part
  const hero = plan.scenes.map((sc, i) => Math.max(sc.d0, sc.d1 - 1 - (sc.exit ? Math.round(FPS * 2.2) : 0)));
  let measures = [];
  const measureAll = async () => { measures = []; for (let i = 0; i < hero.length; i++) measures.push(Object.assign({ scene: i + 1, frame: hero[i] }, await ses.evaluate(`PDF.measure(${hero[i]})`))); };
  await measureAll();
  // a friend whose hollow lines don't read against the photo (fill "auto"): give it the paper fill and measure again
  { let filled = false;
    film.scenes.forEach((sc, i) => { const m = measures[i]; if (sc.fill !== "auto" || sc.cup || m.line == null || m.filled) return;
      if (m.line < LEGIBLE.line || (m.lineBusy != null && m.lineBusy < LEGIBLE.busyLine)) { sc.fillAuto = "paper"; filled = true; adjust.push(`scene ${i + 1}: the friend's hollow lines didn't read (${m.line}:1, busy ${m.lineBusy}:1), so it gets a paper fill`); } });
    if (filled) { const before = measures; info = await ses.evaluate(`PDF.init(${JSON.stringify(film)})`); await measureAll();
      // keep the fill only where it reads better than the hollow lines did
      let back = false; film.scenes.forEach((sc, i) => { if (sc.fillAuto !== "paper") return; const o = before[i], m = measures[i];
        if (m.line < LEGIBLE.line && m.line < o.line) { delete sc.fillAuto; back = true; adjust.push(`scene ${i + 1}: the paper fill read no better, so the friend stays hollow`); } });
      if (back) { info = await ses.evaluate(`PDF.init(${JSON.stringify(film)})`); await measureAll(); } } }
  // words that don't read: try the other end of the frame (if placement is auto), then the other ink
  for (let pass = 0; pass < 2; pass++) {
    let changed = false;
    film.scenes.forEach((sc, i) => { const m = measures[i]; if (!sc.words || m.text == null || m.text >= LEGIBLE.text) return; const chosen = info.auto[i];
      if (pass === 0 && sc.wordsAuto) { sc.words.at = [sc.words.at[0], Math.abs(chosen.wordsAt[1] - sc.words.topY) < 1e-6 ? sc.words.botY : sc.words.topY]; sc.wordsFixed = true; sc.wordsAuto = false; changed = true; adjust.push(`scene ${i + 1}: words moved to the ${sc.words.at[1] === sc.words.topY ? "top" : "bottom"}`); }
      else if (!sc.wordsInkGiven) { sc.wordsInkGiven = chosen.wordsInk === "#FFFDF8" ? "#2E2624" : "#FFFDF8"; changed = true; adjust.push(`scene ${i + 1}: words written in ${sc.wordsInkGiven === "#2E2624" ? "dark" : "white"} ink to stand out`); } });
    if (!changed) break;
    info = await ses.evaluate(`PDF.init(${JSON.stringify(film)})`); await measureAll();
  }
  // words placed automatically that sit on busy texture (leaves, slats) move to the calmest band nearby; words
  // whose spot is calm, or that the spec placed, stay put
  const wordsClutter = [];
  { let moved = false;
    for (let i = 0; i < film.scenes.length; i++) { const sc = film.scenes[i]; if (!sc.words || sc.wordsPlaced) continue;
      const cl = await ses.evaluate(`PDF.wordsClutter(${i})`); wordsClutter[i] = +cl.toFixed(3); if (cl <= WORDS_CLUTTER) continue;
      const best = await ses.evaluate(`PDF.calmWords(${i})`); if (!best || best.cl > WORDS_CLUTTER) continue; // nowhere calm: they stay, and the check warns
      sc.words.at = best.at; sc.words.align = best.align; sc.wordsFixed = true; sc.wordsAuto = false; moved = true;
      adjust.push(`scene ${i + 1}: the words sat on busy detail (${Math.round(cl * 100)}% of their box on strong edges), so they moved to a calmer band (${Math.round(best.cl * 100)}%)`); }
    if (moved) { info = await ses.evaluate(`PDF.init(${JSON.stringify(film)})`); await measureAll(); }
    for (let i = 0; i < film.scenes.length; i++) if (film.scenes[i].words) wordsClutter[i] = +(await ses.evaluate(`PDF.wordsClutter(${i})`)).toFixed(3); }
  const boxes = []; for (let i = 0; i < spec.scenes.length; i++) boxes.push(await ses.evaluate(`PDF.textBox(${i})`));
  // the motion, every frame: limbs, planted feet, pops, where the feet touch, the frame's edges; props
  const motion = await ses.evaluate("PDF.motionCheck(1)");
  const contacts = [];
  for (const p of motion.plants.concat(motion.seats.map((q) => Object.assign({ seat: true }, q)))) { if (film.scenes[p.scene].cup) continue; contacts.push(Object.assign({ scene: p.scene + 1, x: p.x, seat: !!p.seat }, await ses.evaluate(`PDF.contact(${p.scene}, ${p.x})`))); }
  const props = await ses.evaluate(`PDF.propCheck(${Math.round(FPS / 2)})`);
  const outputs = [];
  if (flag("preview")) {
    // one strip per scene: eight moments across it
    for (let i = 0; i < plan.scenes.length; i++) { const sc = plan.scenes[i], ds = Array.from({ length: 8 }, (_, k) => Math.min(sc.d1 - 1, Math.round(sc.d0 + ((k + 0.5) / 8) * (sc.d1 - sc.d0))));
      const f = `${base}-preview-${i + 1}.jpg`; writeFileSync(f, Buffer.from(await ses.evaluate(`PDF.strip(${JSON.stringify(ds)}, 4)`), "base64")); outputs.push(f); }
  } else {
    // the film: every frame drawn, piped to FFmpeg, music laid under it
    const mp4 = `${base}.mp4`, a = ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-"];
    if (audio) a.push("-i", audio);
    a.push("-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart");
    if (audio) a.push("-c:a", "aac", "-b:a", "192k", "-t", String(plan.drawings / FPS));
    a.push(mp4);
    const ff = spawn("nice", ["-n", "10", "ffmpeg", ...a], { stdio: ["pipe", "inherit", "inherit"] });
    const t0 = Date.now();
    for (let d = 0; d < plan.drawings; d++) {
      await ses.evaluate(`PDF.draw(${d})`); const jpg = await grab(0.92);
      if (!ff.stdin.write(jpg)) await new Promise((r) => ff.stdin.once("drain", r));
      if (d % 90 === 0) log(`  frame ${d + 1}/${plan.drawings}  (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    }
    ff.stdin.end(); if (await new Promise((r) => ff.on("close", r))) throw new Error("FFmpeg could not write the film");
    outputs.push(mp4);
    // the poster is the film's last frame: the closing pose, held (a loop's poster is a third of the way in)
    const posterD = plan.loop ? Math.round(plan.drawings / 3) : plan.drawings - 1; await ses.evaluate(`PDF.draw(${posterD})`); writeFileSync(`${base}-poster.jpg`, await grab(0.95)); outputs.push(`${base}-poster.jpg`);
    const sheetEvery = 0.5, cols = W > H ? 6 : 8, n = Math.ceil(plan.drawings / FPS / sheetEvery);
    spawnSync("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", `fps=1/${sheetEvery},scale=${W > H ? 320 : 180}:-2,tile=${cols}x${Math.ceil(n / cols)}:padding=4:color=white`, "-frames:v", "1", "-q:v", "3", `${base}-sheet.jpg`]); outputs.push(`${base}-sheet.jpg`);
  }
  for (const a of adjust) log(`adjusted ${a}`);
  const resolved = { adjustments: adjust, measures, wordsClutter, plan: { frames: plan.drawings, fps: FPS, seconds: plan.seconds, loop: !!plan.loop, scenes: plan.scenes.map((s, i) => Object.assign({}, s, { actors: info.plan[i].actors })) }, chosen: info.auto, music: musicNote, beat: { bpm: beatInfo.bpm, confidence: beatInfo.confidence }, spec };
  writeFileSync(join(out, "doodle.resolved.json"), JSON.stringify(resolved, null, 1));
  const film0 = flag("preview") ? null : `${base}.mp4`;
  const res = runChecks({ wordsClutter, wordsClutterMax: WORDS_CLUTTER, spec, plan, measures, boxes, motion, contacts, props, film: film0, audio, beatInfo, userTrack: !!spec.music.file, size: [W, H], stageInfo, sizes: info.plan.map((p) => p.sizes) });
  writeReport(out, res, { name: spec.name, music: musicNote, outputs, plan: resolved.plan });
  for (const c of res.checks) log(`${c.ok && !c.warn ? "ok  " : c.warn ? "warn" : "FAIL"} ${c.id}: ${c.detail}`);
  for (const sc of resolved.plan.scenes) log(`scene: ${sc.actors.map((a) => `${a.key} (${a.ink === "#2E2624" ? "dark ink" : "white line"}${a.fill === "paper" ? ", paper fill" : ""}): ${a.clips.map((c) => c[0]).join(" > ")}`).join(" | ")}`);
  for (const f of outputs) log(`wrote ${f}`);
  log(`music: ${musicNote}`);
  exitCode = res.checks.some((c) => !c.ok && !c.warn) ? 3 : 0;
} catch (e) { console.error(e.stack || e.message); exitCode = 1; }
finally { cleanup(); }
process.exit(exitCode);
