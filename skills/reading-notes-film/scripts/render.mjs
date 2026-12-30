#!/usr/bin/env node
// film.json → the film: checks, layout, timing, frames, sound, MP4, poster, contact sheet, quality report.
//   node render.mjs film.json [--out DIR] [--format 9:16] [--preview] [--check] [--at 3,8.5] [--no-lint]
//   --check    measure and check only (no frames)       --preview  contact sheet and stills only (fast)
//   --at       extra stills at these times              --format   one of the spec's formats
// Exit codes: 0 ok, 1 bad input (every problem listed), 2 missing tool (Chrome, FFmpeg), 3 a check failed.
import { readFileSync, writeFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { resolve, join, extname, sep, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { launch, findChrome } from "./chrome.mjs";
import { validate, FORMATS } from "./spec.mjs";
import { compose } from "./compose.mjs";
import { plan } from "./plan.mjs";
import { checkPages, checkCredit, checkFraming } from "./checks.mjs";
import { foleyTrack, addClip, addBed, wavBytes, peak, SR } from "./foley.mjs";
import { BRAND_SUPPORT, fromBrand } from "./brand-map.mjs";
import { loadBrand, withBrand, BrandError } from "./brand.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const has = (n) => args.includes(n);
const file = args.find((a, i) => !a.startsWith("--") && !["--out", "--format", "--at"].includes(args[i - 1]));
const die = (code, msg) => { console.error(msg); process.exit(code); };
if (!file || !existsSync(file)) die(1, "Usage: node render.mjs film.json [--out DIR] [--format 16:9] [--preview] [--check] [--at 3,8]");
const specDir = dirname(resolve(file));
let raw;
try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { die(1, `Can't read ${file}: ${e.message}`); }
try {
  const b = await loadBrand({ spec: raw, specDir, flag: opt("--brand"), skill: { paper: "#F5F0E4", lightOnly: true } });
  if (b && BRAND_SUPPORT !== "none") raw = withBrand(raw, fromBrand(b));
} catch (e) { if (e instanceof BrandError) die(e.code, e.message); throw e; }
const { spec, problems, warnings } = validate(raw);
for (const w of warnings) console.log(`note: ${w}`);
if (problems.length) die(1, `film.json needs fixing:\n- ${problems.join("\n- ")}`);
for (const b of spec.books.filter((x) => x.passages.length)) console.log(`${b.title}: ${b.mode} mode (${b.modeWhy})`);

const outDir = resolve(opt("--out") ?? specDir);
mkdirSync(outDir, { recursive: true });
const formats = opt("--format") ? [opt("--format")] : spec.formats;
for (const f of formats) if (!FORMATS[f]) die(1, `unknown format ${f}`);
const chrome = findChrome();
if (!chrome) die(2, "Chrome, Chromium or Edge is needed (or set CHROME_PATH).");
const needVideo = !has("--check") && !has("--preview");
if (needVideo && spawnSync("ffmpeg", ["-version"]).status !== 0) die(2, "FFmpeg is needed for the video. macOS: brew install ffmpeg · Windows: winget install ffmpeg · Linux: your package manager. (--preview works without it.)");

// narration made by voice.mjs, if any
const voicePath = join(outDir, "audio", "voice.json");
const voice = spec.narration && existsSync(voicePath) ? JSON.parse(readFileSync(voicePath, "utf8")) : null;
if (spec.narration && !voice) console.log("note: narration is set but audio/voice.json is missing; run voice.mjs first. Rendering without the voice.");

// a tiny server for the page, its assets and the scene
let sceneJs = "";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".ttf": "font/ttf", ".woff2": "font/woff2" };
const server = createServer((req, res) => {
  try {
    const url = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (url === "/scripts/page/scene.js") { res.setHeader("Content-Type", "text/javascript"); res.end(sceneJs); return; }
    const path = resolve(ROOT, "." + url);
    if (!path.startsWith(ROOT + sep) || !existsSync(path)) { res.writeHead(404).end(); return; }
    res.setHeader("Content-Type", MIME[extname(path)] ?? "application/octet-stream");
    res.end(readFileSync(path));
  } catch { res.writeHead(500).end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const profile = mkdtempSync(join(tmpdir(), "sketo-rnf-"));
let browser = null;
const cleanup = () => { try { browser?.close(); } catch { /* gone */ } server.close(); try { rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 }); } catch { /* Chrome may still be closing; the OS cleans its temp folder */ } };

async function load(scene) {
  sceneJs = `window.SCENE=${JSON.stringify(scene)};`;
  await browser.session.send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/scripts/page/index.html?${Date.now()}` });
  for (let i = 0; ; i++) {
    await new Promise((r) => setTimeout(r, 100));
    let s;
    try { s = await browser.session.evaluate("({r:window.ready,e:window.sceneError})"); } catch { continue; }
    if (s?.e) throw new Error(s.e);
    if (s?.r) break;
    if (i > 900) throw new Error("the page did not get ready in 90 s");
  }
}
const grab = async (t, q = 0.92) => Buffer.from(await browser.session.evaluate(`(()=>{scene.renderAt(${t});return document.querySelector('canvas').toDataURL('image/jpeg',${q}).split(',')[1]})()`), "base64");

const summary = { film: spec.name, outputs: [], checks: [], warnings };
let exit = 0;
try {
  for (const format of formats) {
    const [W, H] = FORMATS[format];
    if (!browser) browser = await launch({ chrome, profile, width: W, height: H, scale: 1 });
    await browser.session.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
    const composed = compose(spec, format);
    const base = { width: W, height: H, fps: spec.fps, palette: spec.palette, face: spec.face, setting: spec.setting, tool: spec.tool === "highlighter" ? "pencil" : spec.tool, hand: spec.hand, spreads: composed.spreads, camera: [{ t: 0, x: 0, y: 850, z: 0.5 }], duration: 1, noRender: true };
    await load(base);
    const report = await browser.session.evaluate("scene.report()");
    const pc = checkPages(report), credit = checkCredit({ books: composed.books, spreads: composed.spreads, credit: composed.credit });
    const planned = plan({ spec, format, composed, report, voice });
    const framing = checkFraming(planned);
    const tag = `${spec.name}-${format.replace(":", "x")}`;
    writeFileSync(join(outDir, `${tag}.plan.json`), JSON.stringify({ format, duration: planned.duration, beats: composed.beats, camera: planned.camera, turns: planned.turns, framing: planned.framing.map((f) => ({ passage: f.passage, t: +f.t.toFixed(2), zoom: +f.cam.z.toFixed(3), typePx: f.size ? Math.round(f.size * f.cam.z) : null, note: !!f.note })), modes: spec.books.filter((b) => b.passages.length).map((b) => ({ title: b.title, mode: b.mode, why: b.modeWhy })) }, null, 1));
    const input = [...pc.input, ...credit], layout = [...pc.layout, ...framing];
    summary.checks.push({ format, input, layout });
    if (input.length) { console.error(`${format}: input problems:\n- ${input.join("\n- ")}`); exit = Math.max(exit, 1); continue; }
    if (layout.length) { console.error(`${format}: checks failed:\n- ${layout.join("\n- ")}`); exit = Math.max(exit, 3); continue; }
    console.log(`${format}: checks passed (${report.pages.length} pages, ${planned.duration.toFixed(1)} s)`);
    if (has("--check")) continue;

    const scene = { ...base, noRender: false, spreads: planned.spreads, camera: planned.camera, turns: planned.turns, credit: planned.credit, duration: planned.duration, still: planned.duration - 0.2 };
    await load(scene);
    // determinism: the same frame twice, with other frames between
    const mid = planned.framing[0]?.t ?? planned.duration / 2;
    const a1 = await grab(mid, 0.9); await grab(planned.duration * 0.8, 0.9); await grab(0.2, 0.9); const a2 = await grab(mid, 0.9);
    if (!a1.equals(a2)) { console.error(`${format}: frame ${mid.toFixed(2)} s differs between two renders (determinism)`); exit = Math.max(exit, 3); continue; }
    // contact sheet: a still from the middle of every beat, plus the end
    const times = [...planned.shots.map((s) => s.t), ...planned.turns.slice(0, 1).map((tr) => (tr.t0 + tr.t1) / 2)].sort((x, y) => x - y);
    const cols = Math.min(4, times.length), rows = Math.ceil(times.length / cols), tw = format === "16:9" ? 480 : 270, th = Math.round(tw * H / W);
    const sheet = await browser.session.evaluate(`(()=>{const c=document.createElement('canvas');c.width=${cols * (tw + 12) + 12};c.height=${rows * (th + 12) + 12};const g=c.getContext('2d');g.fillStyle='#EEEAE2';g.fillRect(0,0,c.width,c.height);const src=document.querySelector('canvas');${JSON.stringify(times)}.forEach((t,i)=>{scene.renderAt(t);g.drawImage(src,12+(i%${cols})*(${tw}+12),12+Math.floor(i/${cols})*(${th}+12),${tw},${th});});return c.toDataURL('image/jpeg',0.86).split(',')[1]})()`);
    writeFileSync(join(outDir, `${tag}-sheet.jpg`), Buffer.from(sheet, "base64"));
    const poster = await grab(planned.duration - 0.25, 0.9);
    writeFileSync(join(outDir, `${tag}-end.jpg`), poster);
    const ats = (opt("--at") ?? "").split(",").filter(Boolean).map(Number);
    if (ats.length) mkdirSync(join(outDir, "check"), { recursive: true });
    for (const t of ats) writeFileSync(join(outDir, "check", `${tag}-${t.toFixed(2)}s.jpg`), await grab(t));
    const out = { format, sheet: `${tag}-sheet.jpg`, end: `${tag}-end.jpg`, duration: planned.duration };
    if (needVideo) {
      out.video = `${tag}.mp4`;
      await renderVideo({ planned, spec, tag, W, H });
      console.log(`wrote ${out.video} (${planned.duration.toFixed(1)} s)`);
    }
    summary.outputs.push(out);
  }
} catch (e) {
  console.error(e.message);
  exit = Math.max(exit, e.code === 2 ? 2 : 3);
} finally { cleanup(); }

if (!has("--no-lint") && summary.outputs.some((o) => o.video) && exit === 0) {
  const { lint } = await import("./sketo-lint/lint.mjs");
  const r = await lint({ outDir, title: `${spec.books[0]?.title ?? "Reading notes"} — reading notes film`, outputs: summary.outputs.filter((o) => o.video).map((o) => ({ file: o.video, platform: o.format === "9:16" ? "instagram-reels" : o.format === "16:9" ? "default" : "instagram-feed", probes: [], finalHold: 2.4 })), taste: { defaultGround: spec.palette.desk } });
  summary.lint = r.verdict;
  console.log(`quality report: quality-report.md (shared lint: ${r.verdict}; it reports only)`);
}
writeFileSync(join(outDir, "render-summary.json"), JSON.stringify(summary, null, 1));
process.exit(exit);

async function renderVideo({ planned, spec, tag, W, H }) {
  const fps = spec.fps, frames = Math.round(planned.duration * fps);
  const tmp = mkdtempSync(join(tmpdir(), "rnf-audio-"));
  try {
    const audio = buildAudio(planned, spec, tmp);
    const vf = join(tmp, "video.mp4");
    const ff = spawn("nice", ["-n", "10", "ffmpeg", "-y", "-loglevel", "error", "-f", "image2pipe", "-vcodec", "mjpeg", "-framerate", String(fps), "-i", "pipe:0", "-c:v", "libx264", "-preset", "slow", "-tune", "film", "-crf", "27", "-pix_fmt", "yuv420p", "-movflags", "+faststart", vf], { stdio: ["pipe", "ignore", "inherit"] });
    const done = once(ff, "close");
    for (let f = 0; f < frames; f++) {
      const buf = await grab(f / fps, 0.9);
      if (!ff.stdin.write(buf)) await once(ff.stdin, "drain");
      if (f % 150 === 0) process.stdout.write(`  frame ${f}/${frames}\n`);
    }
    ff.stdin.end();
    const [c] = await done;
    if (c !== 0) throw new Error("ffmpeg failed while encoding the frames");
    const final = join(outDir, `${tag}.mp4`);
    const mux = audio
      ? ["-y", "-loglevel", "error", "-i", vf, "-i", audio, "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", final]
      : ["-y", "-loglevel", "error", "-i", vf, "-c", "copy", "-movflags", "+faststart", final];
    const m = spawnSync("ffmpeg", mux, { stdio: ["ignore", "ignore", "inherit"] });
    if (m.status !== 0) throw new Error("ffmpeg failed while adding the sound");
  } finally { rmSync(tmp, { recursive: true, force: true }); }
}

// Sound: paper foley (default), narration clips, the user's music; normalised to -14 LUFS, peaks under -1 dBTP.
function buildAudio(planned, spec, tmp) {
  if (spec.sound === "none" && !planned.voiceAt.length && !spec.music) return null;
  const track = spec.sound === "paper" ? foleyTrack(planned.sounds, planned.duration) : foleyTrack([], planned.duration);
  const decode = (f, ch) => {
    const r = spawnSync("ffmpeg", ["-v", "error", "-i", f, "-f", "f32le", "-ac", String(ch), "-ar", String(SR), "-"], { maxBuffer: 1 << 30 });
    if (r.status !== 0) throw Object.assign(new Error(`can't read ${f}`), { code: 1 });
    return new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length / 4);
  };
  const duck = [];
  for (const v of planned.voiceAt) {
    const pcm = decode(resolve(outDir, v.file), 1);
    addClip(track, pcm, v.t, 0.9);
    duck.push([v.t, v.t + pcm.length / SR]);
  }
  if (spec.music) {
    const mf = resolve(specDir, spec.music);
    if (!existsSync(mf)) throw Object.assign(new Error(`music file not found: ${spec.music}`), { code: 1 });
    const st = decode(mf, 2), L = new Float32Array(st.length / 2), R = new Float32Array(st.length / 2);
    for (let i = 0; i < L.length; i++) { L[i] = st[2 * i]; R[i] = st[2 * i + 1]; }
    addBed(track, { L, R }, { gain: spec.sound === "paper" ? 0.22 : 0.4, duck });
  }
  const p = peak(track) || 1;
  const pre = join(tmp, "mix.wav");
  writeFileSync(pre, wavBytes(track, 0.5 / p));
  // measure, set the loudness with a plain gain and a peak limiter, and measure again: paper sounds are
  // spiky, so the limiter takes some loudness back; a second or third pass lands within 0.3 LU of -14
  const measure = (f) => { const e = spawnSync("ffmpeg", ["-hide_banner", "-i", f, "-af", "loudnorm=I=-14:TP=-1.5:print_format=json", "-f", "null", "-"], { encoding: "utf8" }).stderr; return Number(JSON.parse(e.slice(e.lastIndexOf("{"), e.lastIndexOf("}") + 1)).input_i); };
  let src = pre, outWav = pre;
  for (let pass = 0; pass < 4; pass++) {
    const I = measure(src);
    if (pass > 0 && Math.abs(I + 14) <= 0.3) break;
    outWav = join(tmp, `mix-${pass}.wav`);
    const r = spawnSync("ffmpeg", ["-y", "-v", "error", "-i", src, "-af", `volume=${(-14 - I).toFixed(2)}dB,alimiter=limit=0.7:attack=2:release=60:level=false`, outWav]);
    if (r.status !== 0) throw new Error("ffmpeg failed while levelling the sound");
    src = outWav;
  }
  return outWav;
}
void readdirSync; void basename;
