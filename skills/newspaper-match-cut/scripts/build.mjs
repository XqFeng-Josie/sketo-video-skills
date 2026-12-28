#!/usr/bin/env node
// newspaper-match-cut: cut.json -> the film.
//   node scripts/build.mjs cut.json --out out/ [--preview]
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { check, READABLE } from "./spec.mjs";
import { deal, hash, RUN } from "./deal.mjs";
import { cut, film, FPS } from "./plan.mjs";
import { AAC, listen, loudness, mix, own, placeSong } from "./sound.mjs";
import { checkBeats, checkFilm, checkFlash, checkLock, checkRead, checkSound, checkType, FLASH, filmGrids, flashing, GRID, report } from "./checks.mjs";

const ASSETS = resolve(dirname(fileURLToPath(import.meta.url)), "../assets"), argv = process.argv.slice(2), flag = (k) => argv.includes(`--${k}`), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; };
const stop = (code, m) => { console.error(m); process.exit(code); }, read = (f) => JSON.parse(readFileSync(join(ASSETS, f), "utf8"));
const input = argv.find((a, i) => !a.startsWith("--") && argv[i - 1] !== "--out");
if (!input) stop(1, "usage: node scripts/build.mjs cut.json --out out/ [--preview]");
if (!existsSync(input)) stop(1, `${input} not found`);
let raw; try { raw = JSON.parse(readFileSync(input, "utf8")); } catch (e) { stop(1, `${input} is not valid JSON: ${e.message}`); }
const { errors, warns, S } = check(raw, dirname(resolve(input)));
if (errors.length) stop(1, `${input} needs fixing:\n${errors.map((e) => `- ${e}`).join("\n")}`);
for (const w of warns) console.log(`note: ${w}`);
if (Number(process.versions.node.split(".")[0]) < 22) stop(2, `Node.js 22 or newer is needed (this is ${process.version}): https://nodejs.org`);
for (const t of ["ffmpeg", "ffprobe"]) if (spawnSync(t, ["-version"]).status !== 0) stop(2, `${t} was not found. Install FFmpeg: brew install ffmpeg (macOS), winget install ffmpeg (Windows)`);
const chrome = findChrome() ?? stop(2, "Chrome was not found. Install Google Chrome, or set CHROME_PATH");
const out = resolve(opt("out") ?? join(dirname(resolve(input)), "out")); mkdirSync(out, { recursive: true });
const { W, H } = S, base = `${S.name}-${S.format.replace(":", "x")}`, tall = H > W, checks = [], t0 = Date.now();

// 1. the cut: how many pages, which line where; with a song, every turn on one of its beats
const FIXED = { front: 24 + 36 + 66 + 48 + 70, clipping: 24 + 36 + 66 + 48 + 70, stop: 40, loop: 0 };
let fast = RUN[S.ending]; if (S.seconds) fast = Math.max(20, Math.round((S.seconds * FPS - FIXED[S.ending] - (S.sheet ? S.lines.filter((l) => l.hold).length * 30 : 0)) / S.pace)); else if (S.pace > 2) fast = Math.round((fast * 2) / S.pace);
const D = deal(S, fast), spec = { ending: S.ending, open: D.open, acts: D.acts, last: D.last, pace: S.pace }; let C, song = null;
if (S.music) {
  let a; try { a = listen(S.music.file); } catch (e) { stop(3, `music: ${e.message}`); }
  const step = (60 / a.bpm) * FPS; C = cut({ ...spec, beat: (n) => n * step }); let i = 0, beat;
  for (let k = 0; k < 3; k++) { const p = placeSong(a, C.landBeat, (C.total - (C.land ?? C.total)) / FPS, S.music.start); if (p?.error) stop(1, `music: ${p.error}. Use a longer song, or set "seconds" lower`); i = p; beat = (n) => (a.beats[i + n] != null ? (a.beats[i + n] - a.beats[i]) * FPS : (a.beats.at(-1) - a.beats[i]) * FPS + (i + n - a.beats.length + 1) * step); C = cut({ ...spec, beat }); }
  song = { file: S.music.file, at: a.beats[i], bpm: a.bpm }; checks.push(checkBeats(C, beat, a.bpm));
} else C = cut(spec);

// 2. photograph the pages
const mine = S.zh ? read("desks/zh.json") : { ...read("desks/corners.json"), ...read(`desks/${S.desk}.json`) }, bank = { ...mine }; if (!S.zh && S.desk !== "town") { const t = read("desks/town.json").body, at = hash(S.name + S.phrase) % t.length; bank.body = [...mine.body, ...[...t.slice(at), ...t.slice(0, at)].slice(0, 30)]; } // some town news in every paper, a different stretch of it for each film
if (S.neighbors.length) bank.heads = S.neighbors.length >= 8 ? S.neighbors : [...S.neighbors, ...S.neighbors, ...bank.heads];
let faces = ""; if (S.zh) {
  const range = (l) => { const s = [...l].sort((a, b) => a - b), o = []; for (let i = 0; i < s.length; i++) { let j = i; while (s[j + 1] === s[j] + 1) j++; o.push(j > i ? `U+${s[i].toString(16)}-${s[j].toString(16)}` : `U+${s[i].toString(16)}`); i = j; } return o.join(","); };
  for (const [fam, dir] of [["song", "song-400"], ["songb", "song-900"], ["heib", "hei-900"]]) for (const m of read(`fonts/${dir}/manifest.json`)) faces += `@font-face{font-family:${fam};src:url(fonts/${dir}/${m.file});unicode-range:${range(m.cps)}}\n`;
}
const said = [S.phrase, ...D.pages.flatMap((p) => [p.text, p.deck, p.caption, p.name, p.date]), ...S.neighbors].filter(Boolean).join(""), can = S.zh ? new Set(read("fonts/song-900/manifest.json").flatMap((m) => m.cps)) : null, lost = [...new Set(said)].filter((c) => (can ? !can.has(c.codePointAt(0)) && c !== "|" : !/[ -~¡-ſ‘’“”–—…•·£€|]/.test(c)));
if (lost.length) stop(1, `${input}: the typefaces have no ${lost.map((c) => `"${c}"`).join(" ")}. ${S.zh ? "Use common simplified characters" : "Write the lines in Latin letters (a Chinese phrase switches to Chinese type)"}, without emoji`);
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" }, tmp = mkdtempSync(join(tmpdir(), "newspaper-cut-")); let take = null;
const srv = createServer((q, r) => {
  const u = decodeURIComponent(new URL(q.url, "http://x").pathname); if (q.method === "POST") { const c = []; q.on("data", (d) => c.push(d)); q.on("end", () => { take = Buffer.concat(c); r.writeHead(204); r.end(); }); return; }
  const p = u.includes("..") ? "" : u === "/photo" ? S.last?.photo : u.startsWith("/shot/") ? join(tmp, u.slice(6)) : join(ASSETS, u); if (!p || !existsSync(p)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "content-type": TYPES[extname(p).toLowerCase()] ?? "application/octet-stream" }); createReadStream(p).pipe(r);
});
srv.listen(0, "127.0.0.1"); await once(srv, "listening"); const site = `http://127.0.0.1:${srv.address().port}`; let br = null; process.on("exit", () => { try { removeProfileSync(br?.proc, tmp); } catch {} });
try { br = await launch({ chrome, profile: join(tmp, "chrome"), width: W, height: H, scale: 1, startSeconds: 60, extraArgs: [...(process.platform === "darwin" ? ["--use-angle=metal"] : []), "--ignore-gpu-blocklist"] }); } catch (e) { stop(2, `Chrome didn't start: ${e.message}`); }
const X = br.session; await X.send("Page.enable"); await X.send("Runtime.enable"); const call = (fn, ...a) => X.evaluate(`${fn}(${a.map((v) => JSON.stringify(v ?? null)).join(", ")})`);
const go = async (u, ready) => { await X.send("Page.navigate", { url: site + u }); for (let i = 0; i < 300; i++) { if (await X.evaluate(ready).catch(() => false)) return; await new Promise((r) => setTimeout(r, 50)); } stop(3, `${u} didn't start in Chrome`); };
const size = (w, h) => X.send("Emulation.setDeviceMetricsOverride", { width: Math.round(w), height: Math.round(h), deviceScaleFactor: 1, mobile: false }), snap = async (to, format = "png") => writeFileSync(to, Buffer.from((await X.send("Page.captureScreenshot", { format, ...(format === "jpeg" ? { quality: 88 } : {}) })).data, "base64"));
await go("/pages.html", "!!window.pages"); await size(W, H);
if (!(await call("pages.init", { words: S.words, bank, zh: S.zh, faces, photo: S.last?.photo ? "/photo" : null, text: said + JSON.stringify(bank), loop: S.look.stroke === "ring" }))) stop(3, "a typeface didn't load");
const aim = await call("pages.aim", D.pages); // the phrase's width: nearly half the picture, less for a short phrase so its type doesn't grow past the lines around it
const wide = Math.min((tall ? 0.72 : W === H ? 0.6 : 0.46) * W, aim.em * (tall ? 0.115 : S.zh ? 0.112 : 0.128) * Math.min(W, H)), box = { w: wide, x: (W - wide) / 2, y: H * 0.5 }, view = { ...box, W, H, pad: W * 0.018 };
for (const p of D.pages) if (p.sheet) p.px = await call("pages.size", { ...p, px: 0 }, p.kind === "cut" ? 74 : 104, p.kind === "cut" ? 578 : 1090, p.kind === "cut" ? 452 : (wide * 1180) / (1.05 * W)); else if (p.last) p.px = undefined;
const shots = [], sets = []; let fsum = 0, fn = 0;
for (const [i, p] of D.pages.entries()) {
  let v = view, w = W, h = H, sheet = null; if (p.sheet) { const m = await call("pages.show", p, view), full = p.kind === "cut" ? m.page[3] : 1600 * m.k; w = Math.round(m.page[2]); h = Math.round(full); await size(w, h); v = { ...view, x: box.x - m.page[0], y: box.y - m.page[1] }; sheet = [0, 0, w, h]; }
  const m = await call("pages.show", p, v); await snap(join(tmp, `${i}.png`)); if (p.sheet) await size(W, H);
  shots.push({ src: `/shot/${i}.png`, ax: v.x + v.w / 2, ay: v.y, k: m.k, seed: (p.seed % 997) * 1.37, sheet, foot: m.foot, paper: p.tint }); if (!p.sheet) { fsum += m.fs; fn++; }
  sets.push({ seen: m.seen, off: m.off, dx: m.x - v.x, dy: m.y - v.y, dw: m.w - v.w, cut: p.sheet ? 0 : m.cut, display: READABLE.includes(p.kind), line: p.line, slow: Boolean(p.hold || p.last), where: p.line == null ? "last" : `lines[${p.line}]`, text: p.text });
}
const lastShot = shots[D.last?.page ?? 0]; if (S.ending === "clipping") { await size(W * 1.1, H * 1.1); await call("pages.under", 7 + (lastShot.seed | 0), W * 1.1, H * 1.1); await snap(join(tmp, "under.png")); await size(W, H); shots.push({ src: "/shot/under.png", ax: 0, ay: 0, k: 1, seed: 1 }); lastShot.under = shots.length - 1; }
checks.push(checkLock(sets, W), checkRead(sets), checkType(fsum / fn, W, H, S.look));

// 3. where the last sheet comes to lie, and the light on it
let rest = null; if (S.sheet) {
  const [, , sw, sh] = lastShot.sheet, cutting = S.ending === "clipping", z = cutting ? Math.min((H * (tall ? 0.8 : 0.9)) / sh, (W * (tall ? 0.86 : 0.8)) / sw) : Math.min(((tall ? 0.93 : W === H ? 0.84 : 0.62) * W) / sw, lastShot.foot ? Math.max((0.46 * W) / sw, (H * (0.97 - (tall ? 0.1 : 0.07))) / lastShot.foot) : 9), /* the photo and its caption stay in the picture */ rot = cutting ? 0.03 : -0.022;
  rest = { z, rot, x: W / 2 + (lastShot.ax - sw / 2) * z, y: cutting ? H / 2 + (lastShot.ay - sh / 2) * z : (tall ? 0.1 : 0.07) * H + lastShot.ay * z };
}
const F = film(C, { ending: S.ending, box, rest });
await go("/stage.html", "!!window.stage"); await size(W, H); const ok = await call("stage.setup", { W, H, pages: shots, look: { ...S.look, paper: S.look.papers[0] }, phrase: { w: box.w, fs: fsum / fn } }); if (ok !== "ok") stop(2, `Chrome can't draw the film here: ${ok}`);
const draw = async (f) => { take = null; await X.evaluate(`stage.frame(${JSON.stringify(f)}, "/px")`); return take; }, still = (px, to, vf = "vflip") => spawnSync("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-i", "-", "-vf", vf, "-frames:v", "1", "-q:v", "2", to], { input: px });
// foresee the flashing from each page's brightness, and let the print around the phrase fade until it's calm enough
const G = GRID(W, H), first = new Map(); for (const f of F.frames) if (!first.has(f.page)) first.set(f.page, f); let calm = 0;
for (const v of [0, 0.1, 0.2, 0.3]) { calm = v; await call("stage.calm", v); const by = new Map(); for (const [p, f] of first) by.set(p, await call("stage.grid", { ...f, prog: 1 }, ...G)); const seen = flashing(F.frames.map((f) => by.get(f.page))); if (seen.share <= FLASH.aim) break; }

const meta = [`Phrase: ${S.phrase}`, `${D.pages.length} pages by ${new Set(D.pages.map((p) => p.set)).size} papers; ${new Set(D.pages.filter((p) => p.line != null).map((p) => p.line)).size} of your ${S.lines.length} lines, ${S.pace} frames a page at full speed`, `Look: ${S.look.name}; ending: ${S.ending}; ${F.dur.toFixed(1)} s, ${W}×${H}`, song ? `Sound: your song from ${song.at.toFixed(1)} s, ${song.bpm.toFixed(0)} bpm, with quiet paper on every cut` : "Sound: made for the film: a low room tone, paper on every cut, the marker, one landing"];
const finish = (files) => { writeFileSync(join(out, "quality-report.md"), report(S.name, meta, checks, files)); for (const c of checks) console.log(`${c.ok ? (c.warn ? "warn" : "ok  ") : "FAIL"} ${c.id}: ${c.detail}`); console.log(`${files.map((f) => join(out, f)).join("\n")}\n${Math.round((Date.now() - t0) / 1000)} s`); process.exit(checks.every((c) => c.ok) ? 0 : 3); };
const stills = C.land == null ? [0, 0.25, 0.5, 0.75].map((u) => Math.floor(u * C.total)) : [C.land + 2, ...(C.away == null ? [C.total - 1] : [C.away + 18, C.away + 34, C.total - 1])];

if (flag("preview")) { // every page once, as it will look, with its line number; then the ending
  const cols = tall ? 6 : W === H ? 5 : 4, per = cols * (tall ? 2 : W === H ? 3 : 5), cards = [], files = []; let n = 0;
  for (const [p, f] of first) { const to = `p${n++}.jpg`; still(await draw({ ...f, prog: 1 }), join(tmp, to), "vflip,scale=640:-2"); const q = D.pages[p]; cards.push({ to, cap: q.last ? "last page" : `lines[${q.line}] ${q.kind}${q.hold ? ", held" : ""}` }); }
  for (const f of stills) still(await draw(F.frames[f]), join(tmp, `e${f}.jpg`), "vflip,scale=960:-2");
  const sheet = async (html, w, h, to) => { writeFileSync(join(tmp, "sheet.html"), `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:16px;background:#fff;font:15px system-ui;color:#222;display:grid;gap:12px}figure{margin:0}img{width:100%;display:block}figcaption{padding:4px 0}</style>${html}`); await size(w, h); await go("/shot/sheet.html", "[...document.images].length > 0 && [...document.images].every((i) => i.complete)"); const tallness = await X.evaluate("document.documentElement.scrollHeight"); await size(w, tallness); await snap(join(out, to), "jpeg"); files.push(to); };
  for (let i = 0; i < cards.length; i += per) await sheet(`<style>body{grid-template-columns:repeat(${cols},1fr)}</style>${cards.slice(i, i + per).map((c) => `<figure><img src="/shot/${c.to}"><figcaption>${c.cap}</figcaption></figure>`).join("")}`, 1800, 900, `${base}-pages-${i / per + 1}.jpg`);
  await sheet(`<style>body{grid-template-columns:repeat(${tall ? 4 : 2},1fr)}</style>${stills.map((f) => `<figure><img src="/shot/e${f}.jpg"><figcaption>${(f / FPS).toFixed(1)} s</figcaption></figure>`).join("")}`, 1800, 900, `${base}-ending.jpg`);
  finish(files);
}

// 4. film them
const ownWav = join(tmp, "own.wav"); own(F.ev, F.dur, ownWav, { loop: S.ending === "loop", song: Boolean(song) }); const snd = mix({ dir: tmp, ownWav, song, dur: F.dur, loop: S.ending === "loop" }), name = `${base}.mp4`, to = join(out, name);
const ff = spawn("ffmpeg", ["-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-framerate", String(FPS), "-blocksize", String(W * H * 4), "-i", "-", "-i", snd.file, "-map", "0:v", "-map", "1:a", "-vf", "vflip,scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-maxrate", "12M", "-bufsize", "24M", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", ...AAC, "-t", F.dur.toFixed(4), "-movflags", "+faststart", to], { stdio: ["pipe", "ignore", "pipe"] }); let grumbles = ""; ff.stderr.on("data", (d) => { grumbles += String(d).split("\n").filter((l) => l.trim() && !l.startsWith("Truncating packet")).join("\n"); });
let done = 0; for (const f of F.frames) { const px = await draw(f); if (f.i === stills.at(-1)) still(px, join(out, `${base}-poster.jpg`)); if (!ff.stdin.write(px)) await once(ff.stdin, "drain"); if (++done % 90 === 0) console.log(`${done} of ${F.frames.length} frames`); }
ff.stdin.end(); const [code] = await once(ff, "close"); if (code) stop(3, `FFmpeg couldn't write the film: ${grumbles.trim()}`);
if (S.ending === "loop") still(await draw(F.frames[0]), join(out, `${base}-poster.jpg`));
spawnSync("ffmpeg", ["-y", "-v", "error", "-i", to, "-vf", `fps=2,scale=${tall ? 240 : 420}:-2,tile=${tall ? 8 : 5}x${Math.ceil(Math.ceil(F.dur * 2) / (tall ? 8 : 5))}:color=white`, "-frames:v", "1", "-q:v", "3", join(out, `${base}-sheet.jpg`)]);
const grids = filmGrids(to, G, [W, H]); checks.push(checkFlash(grids, calm ? "; the print around the phrase was faded a little to get there" : ""), checkSound(loudness(to), snd.want), checkFilm(grids, F.frames.length, F.dur, C.total));
writeFileSync(join(out, "cut.resolved.json"), JSON.stringify({ name: S.name, phrase: S.phrase, format: S.format, look: S.look, ending: S.ending, seconds: +F.dur.toFixed(2), song: song && { at: +song.at.toFixed(3), bpm: +song.bpm.toFixed(2) }, segments: C.seg.map((s) => ({ t: +(s.from / FPS).toFixed(3), frames: s.to - s.from, what: s.what, line: D.pages[s.page].line, kind: D.pages[s.page].kind })) }, null, 1));
finish([name, `${base}-poster.jpg`, `${base}-sheet.jpg`, "cut.resolved.json"]);
