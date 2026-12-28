#!/usr/bin/env node
// Flip-board film: film.json -> MP4 per format (with synthesised mechanism sound) + a poster JPG.
//   node scripts/flipboard.mjs film.json --out <folder> [--formats 16:9,9:16] [--check] [--draft]
//        [--stills 2.5,8.0] [--brand <path|name>]
// Exit codes: 0 ok, 1 bad input (every problem listed), 2 a tool is missing (Chrome, FFmpeg),
// 3 a quality check failed (settle, type size, contrast, fill, sound sync).
import { readFile, writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { findChrome, launch } from './chrome.mjs';
import { serve } from './server.mjs';
import { mix, wav, roomTone, SR } from './clack.mjs';
import { FORMATS, normalize } from './spec.mjs';
import { planScene } from '../assets/mechanics.mjs';
import { checkSettle, checkTypeSize, checkContrast, checkFill, checkSoundSync } from './checks.mjs';
import { loadBrand, withBrand, BrandError } from './brand.mjs';
import { BRAND_SUPPORT, fromBrand } from './brand-map.mjs';
import { lint } from './sketo-lint/lint.mjs';
import { loudness, hasFfmpeg } from './sketo-lint/media.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ASSETS = join(HERE, '..', 'assets');
const TARGET_LUFS = -14;
const tagOf = (f) => f.replace(':', 'x');

function fail(code, msg) { console.error(msg); process.exit(code); }

const { positionals, values: a } = parseArgs({ allowPositionals: true, options: {
  out: { type: 'string' }, formats: { type: 'string' }, check: { type: 'boolean' }, draft: { type: 'boolean' },
  stills: { type: 'string' }, brand: { type: 'string' }, help: { type: 'boolean', short: 'h' },
} });
if (a.help || !positionals[0]) { console.log('usage: node scripts/flipboard.mjs film.json --out <folder> [--formats 16:9,9:16] [--check] [--draft] [--stills t1,t2] [--brand path]'); process.exit(a.help ? 0 : 1); }

const specPath = resolve(positionals[0]);
let raw;
try { raw = JSON.parse(await readFile(specPath, 'utf8')); } catch (e) { fail(1, `could not read ${positionals[0]}: ${e.message}`); }
// brand.json: the brand accent becomes the palette accent; the spec's own fields win
let brand = null;
try { brand = await loadBrand({ spec: raw, specDir: dirname(specPath), flag: a.brand, skill: { paper: '#F2EDE1', lightOnly: true } }); }
catch (e) { if (e instanceof BrandError) fail(e.code ?? 1, e.message); throw e; }
const spec = brand && BRAND_SUPPORT !== 'none' ? withBrand(raw, fromBrand(brand)) : raw;
delete spec.brand;
const { film, problems, warnings } = normalize(spec, dirname(specPath));
for (const w of warnings ?? []) console.log('note: ' + w);
if (problems.length) fail(1, `film.json has ${problems.length} problem${problems.length > 1 ? 's' : ''}:\n- ` + problems.join('\n- '));
if (a.formats) { film.formats = a.formats.split(','); for (const f of film.formats) if (!FORMATS[f]) fail(1, `format "${f}" is not one of ${Object.keys(FORMATS).join(', ')}`); }

// settle is a property of the plan: check it before opening Chrome
const quality = [];
for (const f of film.formats) {
  const [W, H] = FORMATS[f];
  const plans = film.scenes.map((s) => planScene(s, { W, H, speed: film.speed }));
  for (const e of checkSettle(plans)) if (!quality.includes(e)) quality.push(e);
  const total = plans.reduce((x, p) => x + p.duration, 0);
  if (total > 120) fail(1, `the film would run ${total.toFixed(1)} s; keep it under 120 s (fewer pages or shorter holds)`);
}
if (quality.length) fail(3, 'Checks failed:\n- ' + quality.join('\n- '));
if (a.check && !a.stills) {
  // a dry run without Chrome: input and timing only
  const [W, H] = FORMATS[film.formats[0]];
  const plans = film.scenes.map((s) => planScene(s, { W, H, speed: film.speed }));
  let o = 0;
  plans.forEach((p, i) => { console.log(`scene ${i + 1} (${film.scenes[i].look}${film.scenes[i].template ? ', ' + film.scenes[i].template : ''}) at ${o.toFixed(1)} s: ` + p.pages.map((g, k) => `page ${k + 1} ${(o + g.start).toFixed(1)}-${(o + g.settle).toFixed(1)} s`).join(', ')); o += p.duration; });
  console.log(`ok: ${film.scenes.length} scene(s), ${o.toFixed(1)} s, palette ${film.paletteName}, camera ${film.camera}, speed ${film.speed}. Type size and contrast are checked when it renders (add --stills to render them).`);
  process.exit(0);
}

const chrome = findChrome(); if (!chrome) fail(2, 'Chrome, Chromium or Edge was not found. Install Google Chrome or set CHROME_PATH.');
if (!a.check && !(await hasFfmpeg())) fail(2, 'FFmpeg was not found on PATH. Install it (macOS: brew install ffmpeg; Windows: winget install ffmpeg).');

const out = resolve(a.out ?? join(dirname(specPath), 'out')); await mkdir(out, { recursive: true });
const profile = await mkdtemp(join(tmpdir(), 'flipboard-chrome-'));
const host = await serve(ASSETS);
const browser = await launch({ chrome, profile, width: 1280, height: 800, scale: 1 });
const S = browser.session, errs = []; await S.send('Runtime.enable');
S.on('Runtime.exceptionThrown', (e) => errs.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text));
S.on('Runtime.consoleAPICalled', (e) => { if (e.type === 'error') errs.push(e.args.map((x) => x.value ?? x.description).join(' ')); });
const ev = async (x) => { const r = await S.evaluate(x); if (errs.length) throw Error(errs.join('\n')); return r; };
const jpg = async (q = 0.95) => Buffer.from((await ev(`fb.capture(${q})`)).split(',')[1], 'base64');

const report = { film: film.name, palette: film.paletteName, camera: film.camera, speed: film.speed, outputs: [], formats: {}, checks: {}, warnings };
const lintOutputs = [];
let exit = 0;
try {
  for (const fmt of film.formats) {
    const [W, H] = FORMATS[fmt], tag = tagOf(fmt), t0 = Date.now();
    await S.send('Page.navigate', { url: `${host.url}/stage.html?w=${W}&h=${H}` });
    for (let i = 0; i < 300 && !(await ev('!!window.fbReady')); i++) await new Promise((r) => setTimeout(r, 100));
    const opts = { palette: film.palette, camera: film.camera, speed: film.speed, fps: film.fps };
    // pass 1: lay out every scene, measure, check
    const info = [], fails = [];
    for (const [si, sc] of film.scenes.entries()) {
      const r = await ev(`fb.init(${JSON.stringify(sc)}, ${JSON.stringify(opts)})`);
      const where = `[${fmt}] scene ${si + 1}: `;
      fails.push(...checkTypeSize(r.measures, W, H, where), ...checkContrast(r.measures, where), ...checkFill(r.measures).map((m) => where + m));
      info.push(r);
    }
    report.formats[fmt] = { scenes: info.map((r) => ({ look: r.look, seconds: +r.duration.toFixed(2), pages: r.pages.length, sounds: r.events.length, minCapPx: Math.min(...r.measures.items.map((i) => i.capPx)) })) };
    if (fails.length) { report.checks[fmt] = fails; throw Object.assign(Error('Checks failed:\n- ' + fails.join('\n- ')), { exit: 3 }); }
    const total = info.reduce((x, r) => x + r.duration, 0), offs = []; let acc = 0; for (const r of info) { offs.push(acc); acc += r.duration; }
    // stills on request (review), then the poster: the settled end of the chosen scene
    if (a.stills) for (const ts of a.stills.split(',').map(Number)) {
      let si = offs.findLastIndex((o) => o <= ts); if (si < 0) si = 0;
      await ev(`fb.init(${JSON.stringify(film.scenes[si])}, ${JSON.stringify(opts)})`); await ev(`fb.frame(${ts - offs[si]})`);
      const name = `stills/${film.name}-${tag}-t${ts.toFixed(2)}.jpg`; await mkdir(join(out, 'stills'), { recursive: true }); await writeFile(join(out, name), await jpg(0.92)); console.log('still', name);
    }
    if (a.check) continue;
    const pi = Math.min(film.scenes.length - 1, Math.max(0, (film.poster?.scene ?? film.scenes.length) - 1));
    await ev(`fb.init(${JSON.stringify(film.scenes[pi])}, ${JSON.stringify(opts)})`); await ev(`fb.frame(${info[pi].duration - 0.05})`);
    const poster = `${film.name}-${tag}.jpg`; await writeFile(join(out, poster), await jpg(0.92)); report.outputs.push(poster);
    // pass 2: frames into FFmpeg
    const fps = film.fps, file = join(out, `${film.name}-${tag}.mp4`), silent = join(out, `.${film.name}-${tag}-silent.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-framerate', String(fps), '-i', 'pipe:0', '-c:v', 'libx264', '-preset', 'medium', '-crf', a.draft ? '28' : '21', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', film.sound === 'off' ? file : silent], { stdio: ['pipe', 'ignore', 'inherit'] });
    let ffErr = null; ff.stdin.on('error', (e) => (ffErr = e)); const done = once(ff, 'close');
    const events = [], bursts = [], holds = [];
    let frameNo = 0;
    for (const [si, sc] of film.scenes.entries()) {
      const r = await ev(`fb.init(${JSON.stringify(sc)}, ${JSON.stringify(opts)})`), o = offs[si];
      for (const e of r.events) events.push({ ...e, t: e.t + o });
      r.pages.forEach((p, k) => { if (p.first != null && p.changed) bursts.push(p.first + o); const nx = r.pages[k + 1]; if (!p.tick || !p.interval) holds.push([p.settle + o, (nx ? nx.start : r.duration) + o]); });
      const n = Math.round((o + r.duration) * fps) - frameNo;
      for (let f = 0; f < n; f++, frameNo++) {
        if (ffErr) throw ffErr;
        await ev(`fb.frame(${(frameNo / fps - o).toFixed(5)})`);
        if (!ff.stdin.write(await jpg(0.95))) await once(ff.stdin, 'drain');
        if (frameNo % (fps * 5) === 0) console.log(`[${fmt}] frame ${frameNo}/${Math.round(total * fps)}`);
      }
    }
    ff.stdin.end(); const [code] = await done; if (code !== 0) throw Error('FFmpeg failed while encoding: ' + code);
    report.formats[fmt].seconds = +(frameNo / fps).toFixed(2);
    if (film.sound !== 'off') {
      // mechanism sound from the same events; measured and levelled until it reads -14 LUFS, true peak <= -1 dBTP
      const w = join(out, `.${film.name}-${tag}.wav`), rt = join(out, `.${film.name}-${tag}-room.wav`); await writeFile(w, wav(mix(events, frameNo / fps, { room: false }))); await writeFile(rt, wav(roomTone(frameNo / fps)));
      let gainDb = 0, ceil = 0.6, L = null;
      for (let pass = 0; pass < 12; pass++) {
        // the flap ticks are broadband: a gentle low-pass keeps the AAC encoder from overshooting the limiter
        const fx = `[1:a]lowpass=f=15000,aecho=0.9:0.55:37|61|89:0.16|0.11|0.07,acompressor=threshold=-26dB:ratio=3:attack=2:release=90,volume=${gainDb.toFixed(2)}dB,alimiter=limit=${ceil.toFixed(3)}:attack=0.5:release=30:level=false[m];[2:a]anull[r];[m][r]amix=inputs=2:normalize=0:duration=first[a]`;
        const mux = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-i', silent, '-i', w, '-i', rt, '-filter_complex', fx, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', file], { stdio: ['ignore', 'ignore', 'inherit'] });
        const [mc] = await once(mux, 'close'); if (mc !== 0) throw Error('FFmpeg could not add the sound: ' + mc);
        L = await loudness(file);
        const okI = Math.abs(L.integrated - TARGET_LUFS) <= 0.5, okP = L.truePeak <= -1.0;
        if (okI && okP) break;
        if (!okP) ceil *= Math.pow(10, (-1.4 - L.truePeak) / 20);
        if (!okI) gainDb = Math.min(60, gainDb + Math.max(-10, Math.min(10, TARGET_LUFS - L.integrated)));
      }
      await rm(silent, { force: true }); await rm(w, { force: true }); await rm(rt, { force: true });
      report.formats[fmt].loudness = { integrated: L.integrated, truePeak: L.truePeak, gainDb: +gainDb.toFixed(2), sounds: events.length };
      console.log(`[${fmt}] sound: ${events.length} mechanical events, ${L.integrated.toFixed(1)} LUFS, true peak ${L.truePeak.toFixed(1)} dBTP`);
      // sound sync, measured on the encoded file
      const pcm = await decodeAudio(file), sync = checkSoundSync(pcm, SR, bursts, fps, holds);
      report.checks[fmt] = { soundSync: { bursts: sync.bursts, errors: sync.errors } };
      if (sync.errors.length) throw Object.assign(Error('Checks failed:\n- ' + sync.errors.map((e) => `[${fmt}] ${e}`).join('\n- ')), { exit: 3 });
    }
    report.outputs.push(`${film.name}-${tag}.mp4`);
    report.formats[fmt].renderSeconds = +((Date.now() - t0) / 1000).toFixed(1);
    console.log(`[${fmt}] ${film.name}-${tag}.mp4 (${(frameNo / fps).toFixed(1)} s) in ${report.formats[fmt].renderSeconds} s`);
    // shared lint: reports only in this release; the skill's own checks are the gate
    const last = info.at(-1);
    lintOutputs.push({ file: `${film.name}-${tag}.mp4`, platform: fmt === '9:16' ? 'instagram-reels' : fmt === '16:9' ? 'youtube' : 'instagram-feed', frame: { w: W, h: H },
      probes: [{ t: Math.max(0, frameNo / fps - 0.3), items: last.measures.items.filter((i) => i.role !== 'flap').map((i) => ({ kind: 'text', text: i.text, role: i.role === 'header' ? 'headline' : 'label', x0: i.x0, y0: i.y0, x1: i.x1, y1: i.y1, size: i.capPx / 0.72, lines: 1, fg: i.fg })), style: {} }],
      finalHold: Math.max(1, last.pages.at(-1).hold - 0.2) });
  }
  if (!a.check && !a.draft && lintOutputs.length) try {
    const r = await lint({ outDir: out, title: film.title ?? film.name, brand, outputs: lintOutputs, minType: { headline: 0.02, label: 0.012 }, taste: { allow: [{ rule: 'T4', why: 'the flaps fall faster than a frame: motion blur is the camera seeing it' }] } });
    report.lint = r.verdict; console.log(`quality-report.md: ${r.verdict}`);
  } catch (e) { report.lint = `not run: ${e.message}`; }
} catch (e) {
  exit = e.exit ?? 1; if (!e.exit) console.error(e.stack); else console.error(e.message);
} finally {
  browser.close(); await host.close(); await rm(profile, { recursive: true, force: true }).catch(() => {});
}
if (!a.check) { await writeFile(join(out, 'film.json'), JSON.stringify(raw, null, 2) + '\n'); await writeFile(join(out, 'render.json'), JSON.stringify(report, null, 2) + '\n'); }
process.exit(exit);

function decodeAudio(file) {
  return new Promise((ok, no) => {
    const p = spawn('ffmpeg', ['-v', 'error', '-i', file, '-map', '0:a:0', '-ac', '1', '-ar', String(SR), '-f', 'f32le', 'pipe:1'], { stdio: ['ignore', 'pipe', 'inherit'] });
    const bufs = []; p.stdout.on('data', (d) => bufs.push(d)); p.on('error', no);
    p.on('close', (c) => { if (c) return no(Error('ffmpeg could not decode the audio')); const b = Buffer.concat(bufs); ok(new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4))); });
  });
}
