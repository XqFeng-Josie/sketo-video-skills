#!/usr/bin/env node
// film.json to a finished film: reads the list, picks the story, looks the plan over, draws it, adds the sound, checks the result.
//   node film.mjs film.json [--out folder] [--check] [--at 1.5,8] [--preview] [--fine] [--brand brand.json | none]
//   node film.mjs --things [sheet.jpg]      node film.mjs --tools
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, linkSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { findRenderer, measure, render, setup, sheet } from "./blend/render.mjs";
import { BrandError, brandLine, loadBrand, withBrand } from "./brand.mjs";
import { fromBrand } from "./brand-map.mjs";
import { build } from "./build.mjs";
import { inspect } from "./check.mjs";
import { load } from "./load.mjs";
import { plan, STORIES } from "./plan.mjs";
import { room } from "./room.mjs";
import { encode, same, soundtrack } from "./sound.mjs";
import { catalogue, readSpec, SpecError } from "./spec.mjs";

const say = (...t) => console.log(t.join("\n")), stop = (code, ...t) => { console.error(t.join("\n")); process.exit(code); };
const USE = "use: node film.mjs film.json [--out folder] [--check] [--at 1.5,8] [--preview] [--fine] [--brand brand.json | none]\n     node film.mjs --things [sheet.jpg]\n     node film.mjs --tools";
const time = (s) => (s < 100 ? `${Math.round(s / 5) * 5 || 5} seconds` : `${Math.round(s / 60)} minutes`), SAMPLES = 5, QUICK = 3, list = (a) => a.map((x) => `  - ${x}`);
/** How long one full picture took here last time, in seconds. */
const PACE = join(tmpdir(), "sketo-size-comparison", "pace.json"), pace = () => { try { return JSON.parse(readFileSync(PACE, "utf8")).seconds; } catch { return 1.3; } };

let a; try { a = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, check: { type: "boolean" }, at: { type: "string" }, preview: { type: "boolean" }, fine: { type: "boolean" }, brand: { type: "string" }, things: { type: "boolean" }, tools: { type: "boolean" }, help: { type: "boolean" } } }); } catch (e) { stop(1, e.message, USE); }
const v = a.values, has = (x) => !spawnSync(x, ["-version"], { stdio: "ignore" }).error;
if (v.help) { say(USE); process.exit(0); }
if (v.tools) { const b = findRenderer(), f = has("ffmpeg") && has("ffprobe"); say(`${b ? "found" : "missing"}: Blender${b ? ` (${b.path})` : ""}`, `${f ? "found" : "missing"}: FFmpeg with ffprobe`); if (!b) say("", setup()); if (!f) say("", "FFmpeg: https://ffmpeg.org/download.html, or: brew install ffmpeg"); process.exit(b && f ? 0 : 2); }
if (v.things) {
  const all = Object.entries(catalogue()); for (const [k, t] of all) say(`${k.padEnd(16)} ${t.name}${t.size ? `: ${t.size.about ? "about " : ""}${[t.size.height ?? t.size.length].flat().join(" to ")} ${t.size.height ? "tall" : "long"}. ${t.size.source}` : ": no size of its own, give one"}`);
  if (a.positionals[0]) { const { portraits } = await import("./thing.mjs"); await portraits(all.map(([k]) => k), resolve(a.positionals[0]), { log: say }); say("", resolve(a.positionals[0])); } process.exit(0);
}
const file = a.positionals[0] && resolve(a.positionals[0]); if (!file) stop(1, USE); if (!existsSync(file)) stop(1, `There is no file ${file}`);
let raw; try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { stop(1, `${file} is not valid JSON: ${e.message}`); }
const dir = dirname(file), out = resolve(v.out ?? join(dir, "out")), began = Date.now();
let at = null; if (v.at) { at = v.at.split(",").map(Number); if (at.some((t) => !Number.isFinite(t) || t < 0)) stop(1, "--at is a list of seconds, like 1.5,8"); }

let spec, brand = null; try {
  brand = await loadBrand({ spec: raw, specDir: dir, flag: v.brand, log: () => {} }); const { brand: _, ...own } = raw; spec = readSpec(brand ? withBrand(own, fromBrand(brand)) : own, dir); if (brand) spec.notes.unshift(brandLine(brand).replace(/^b/, "B"), ...brand.notes, ...brand.fixes);
} catch (e) { if (e instanceof SpecError) stop(1, `film.json has ${e.list.length === 1 ? "a problem" : `${e.list.length} problems`}:`, ...list(e.list)); if (e instanceof BrandError) stop(1, e.message); throw e; }

const { film } = spec; let items, you, look, type; try { ({ look, type } = room(film)); ({ items, you } = await load(spec)); } catch (e) { stop(1, e.message); }
const text = [film.title, film.end?.line, film.words?.about, ...[...items, ...(you ? [you] : [])].flatMap((q) => Object.values(q.words))].filter(Boolean).join(""), gone = type.missing(text.replaceAll("|", "")); if (gone.length) stop(1, `These letters are in none of the skill's fonts: ${gone.join(" ")}. Use other words, or give a "font" (.ttf) that has them.`);
let p; try { p = plan(film, items, type, you); } catch (e) { stop(1, "This list can't be told:", ...list([e.message])); }
const bad = inspect(p, type), frames = Math.round(p.seconds * p.fps), all = you ? [you, ...items] : items;
say(`Story: ${STORIES[film.story]}${p.kind === "shelf" ? " (on shelves, because these are lengths)" : ""}`, `Look: ${film.look}, ${look.title.toLowerCase()}. ${film.format}, ${p.seconds.toFixed(1)} s`, "", ...all.map((q) => `  ${q.words.name}: ${q.words.about ? `${q.words.about} ` : ""}${q.words.number}${q.words.also ? ` (${q.words.also})` : ""}, ${q.way === "height" ? "tall" : "long"}; ${q.drawn}; ${q.source ?? "NO SOURCE"}`), "", ...spec.notes.map((n) => `note: ${n}`));
if (bad.length) stop(3, "", `${bad.length === 1 ? "One thing" : `${bad.length} things`} to put right before it is drawn:`, ...list(bad));
const each = pace(), estimate = (n, k) => 8 + n * each * k; if (v.check) { say("The plan is clean.", `The cover is the picture at ${p.cover.toFixed(1)} s.`, `Drawing it takes about ${time(estimate(frames, 1))} here, a preview about ${time(estimate(frames / 2, 0.24))}.`); process.exit(0); }
const missing = [!findRenderer() && setup(), !(has("ffmpeg") && has("ffprobe")) && "FFmpeg with ffprobe is missing: https://ffmpeg.org/download.html, or: brew install ffmpeg"].filter(Boolean); if (missing.length) stop(2, ...missing);

mkdirSync(out, { recursive: true }); const work = join(out, ".work"), stage = build(p, { look, type, samples: SAMPLES }), scene = join(work, "scene"), ff = (...x) => { const r = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-y", ...x], { encoding: "utf8" }); if (r.status) stop(3, `FFmpeg stopped: ${r.stderr.slice(-300)}`); };
const jpg = (png, to) => ff("-i", png, "-vf", "scale=out_color_matrix=bt601:out_range=pc,format=yuvj444p", "-q:v", "2", "-update", "1", to), png = (d, n) => join(d, `${String(n).padStart(5, "0")}.png`); stage.film.save(scene);
if (at) { const ns = at.map((t) => Math.min(frames - 1, Math.round(t * p.fps))), d = join(work, "stills"); await render(scene, { out: d, frames: [...new Set(ns)], samples: 12, log: () => {} }); ns.forEach((n, i) => { const f = join(out, `still-${at[i].toFixed(2)}.jpg`); jpg(png(d, n), f); say(f); }); rmSync(d, { recursive: true, force: true }); process.exit(0); }

const base = ((film.title ?? items.at(-1).words.name).replaceAll("|", " ").normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase() || "film").slice(0, 48), small = !!v.preview, wav = join(work, "sound.wav");
const heard = soundtrack(wav, p, { music: film.music ?? look.tune, of: look.of, seed: film.seed ?? base });
if (small) {
  const d = join(work, "small"), ns = Array.from({ length: Math.ceil(frames / 2) }, (_, i) => i * 2); say(`Drawing a preview, about ${time(estimate(ns.length, 0.24))} …`); await render(scene, { out: d, frames: ns, scale: 1 / 3, samples: 3, log: say }); const e = join(work, "even"); rmSync(e, { recursive: true, force: true }); mkdirSync(e); ns.forEach((n, i) => copyFileSync(png(d, n), png(e, i)));
  const f = join(out, "preview.mp4"); encode(e, wav, f, p.fps / 2); sheet(f, join(out, "sheet.jpg"), film.format === "16:9" ? {} : { across: 9, width: 220 }); rmSync(work, { recursive: true, force: true }); say(f, join(out, "sheet.jpg")); process.exit(0);
}
const d = join(work, "frames"), way = (n) => { const a = p.view(Math.max(0, n - 1) / p.fps), b = p.view((n + 1) / p.fps); return (p.set.px * Math.max(Math.abs(a.m - b.m) * b.z, Math.abs(Math.log(b.z / a.z)))) / 2; }, still = [], moving = []; for (let n = 0; n < frames; n++) (v.fine || way(n) < 5 ? still : moving).push(n); // while the view moves more than 5 pixels a picture nobody sees the finer grain
  const samples = v.fine ? 12 : SAMPLES, k = v.fine ? 1.7 : 1, first = Date.now(); say(`Drawing ${frames} pictures, about ${time(estimate(frames, k))}. If it is stopped, the same command carries on.`);
const passes = [[join(work, "still"), still, samples], [join(work, "moving"), moving, QUICK]].filter((x) => x[1].length), r = { drawn: 0, seconds: 0 };
for (const [out, list, samples] of passes) { say(`  ${list.length} ${list === still ? "while the view rests" : "while it moves"}`); try { const q = await render(scene, { out, frames: list, samples, log: say }); r.drawn += q.drawn; r.seconds += q.seconds; } catch (e) { stop(3, e.message); } }
rmSync(d, { recursive: true, force: true }); mkdirSync(d, { recursive: true }); for (const [out, list] of passes) for (const n of list) linkSync(png(out, n), png(d, n));
 if (r.drawn > 60 && !v.fine) { mkdirSync(dirname(PACE), { recursive: true }); writeFileSync(PACE, JSON.stringify({ seconds: +(r.seconds / r.drawn).toFixed(3) })); }
const done = join(out, `${base}.mp4`), cover = join(out, "cover.jpg"); encode(d, wav, done, p.fps); const cv = join(work, "cover"), cn = Math.min(frames - 1, Math.round(p.cover * p.fps)); await render(scene, { out: cv, frames: [cn], samples: 24, log: () => {} }); jpg(png(cv, cn), cover); sheet(done, join(out, "sheet.jpg"), film.format === "16:9" ? {} : { across: 9, width: 220 });
// ---- the finished film
const wrong = [], m = measure(done), s = same(wav, done), probe = JSON.parse(spawnSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,duration", "-of", "json", done], { encoding: "utf8" }).stdout).streams, pic = probe.find((x) => x.codec_type === "video");
if (m.frames !== frames) wrong.push(`The film has ${m.frames} pictures and should have ${frames}.`); if (!probe.some((x) => x.codec_type === "audio")) wrong.push("The film has no sound."); if (s.margin < 10) wrong.push(`At ${s.at.toFixed(2)} s the encoder added a noise only ${s.margin.toFixed(1)} dB below the sound.`); if (m.burnt > 0.06) wrong.push(`At ${(m.burntAt / p.fps).toFixed(1)} s ${Math.round(m.burnt * 100)}% of the picture is pure white.`); if (heard.peak > -1) wrong.push(`The sound peaks at ${heard.peak} dB.`);
const things = all.map((q) => ({ name: q.words.name, shown: [q.words.about, q.words.number].filter(Boolean).join(" ") + (q.words.also ? ` (${q.words.also})` : ""), measured: q.way, metres: +q.metres.toPrecision(6), source: q.source ?? null, drawn: q.drawn }));
const drawnIn = Math.round((Date.now() - first) / 1000); writeFileSync(join(out, "report.json"), JSON.stringify({ title: film.title ?? null, story: film.story, told: p.kind, ending: film.end.kind, look: film.look, format: film.format, size: [pic.width, pic.height], fps: p.fps, seconds: +p.seconds.toFixed(2), units: film.units, brand: brand?.name ?? null, things, notes: spec.notes, sound: { music: film.music === false ? null : film.music ?? look.tune, loudness: heard.I, peak: heard.peak, encoderMargin: +s.margin.toFixed(1) }, drawn: { pictures: frames, seconds: drawnIn, each: +(r.seconds / Math.max(1, r.drawn)).toFixed(2) }, problems: wrong, files: [basename(done), "cover.jpg", "sheet.jpg"] }, null, 2) + "\n");
if (wrong.length) stop(3, `${done} is drawn, but:`, ...list(wrong)); rmSync(work, { recursive: true, force: true });
say("", `${done}: ${pic.width} x ${pic.height}, ${p.seconds.toFixed(1)} s, ${(readFileSync(done).length / 1e6).toFixed(1)} MB, ${heard.I} LUFS, drawn in ${time((Date.now() - began) / 1000)}`, cover, join(out, "sheet.jpg"), join(out, "report.json"));
