// node build.mjs piece.json --out out [--flat | --preview | --at 7.5 | --draft] [--size 720]
// Sews a piece, sets it on its stage, checks it, and draws a flat pattern, a sheet of stills, a small film to see it move, or the film.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { encode, findRenderer, measure, render, setup, sheet } from "./blend/render.mjs";
import { loudness, soundtrack } from "./calm.mjs";
import { after, before, unseen } from "./checks.mjs";
import { oval } from "./geo.mjs";
import { clock as timing, covered, sewAll, shots } from "./plan.mjs";
import { check } from "./spec.mjs";
import { HOOPS, stage } from "./stage.mjs";
import { NoChrome, drawFlat, openStudio } from "./studio.mjs";

export class PieceError extends Error {}
class NoTool extends Error {}
const time = (s) => (s < 90 ? `${Math.max(1, Math.round(s))} seconds` : s < 5400 ? `${Math.round(s / 60)} minutes` : `${(s / 3600).toFixed(1)} hours`), list = (l) => l.map((e) => `- ${e}`).join("\n");

/** Reads piece.json; paths in it are relative to the file. */
export function load(file) {
  if (!existsSync(file)) throw new PieceError(`There is no ${file}.`); let raw; try { raw = JSON.parse(readFileSync(file, "utf8")); } catch (e) { throw new PieceError(`${file} isn't valid JSON: ${e.message}`); }
  const r = check(raw, dirname(resolve(file))); if (r.errors.length) throw new PieceError(`${file} needs fixing:\n${list(r.errors)}`); return r;
}

const KIND = [[/kai|楷/i, "written with a brush"], [/song|ming|myung|serif|宋|明/i, "a book face with thick and thin strokes"], [/hei|gothic|ping|sans|黑/i, "plain, all strokes of one width"], [/round|maru|yuan|圆/i, "plain and rounded"]];
/** Which typeface of this computer Chinese, Japanese or Korean words were sewn in, in a sentence. */
export const typefaces = (plan) => plan.texts.filter((t) => t.typeface).map((t) => { const k = KIND.find(([r]) => r.test(t.typeface))?.[1]; return `"${t.text}" is sewn in ${t.typeface}, a typeface of this computer${k ? ` (${k})` : ""}.`; });
/** Everything about the film that is known before a picture is drawn. */
export async function make(S, studio, { samples, bare = false /* where everything is, without the thread itself: ready in a moment */ } = {}) {
  const plan = await sewAll(S, studio), clock = timing(plan.steps, { seconds: S.seconds, needle: S.needle, hold: S.end !== "table" ? 4 : S.steps.some((s) => s.last) ? 3 : 3.7 }), arrive = S.end === "wall" ? 1.1 : S.end === "frame" ? 1.0 : S.end === "table" ? 0.4 : 1.2;
  const view = shots(plan.steps, { format: S.format, seconds: clock.seconds, out: clock.out, close: clock.close, end: S.end, size: S.size, jobs: clock.jobs }), film = stage({ look: S.look, format: S.format, size: S.size, seconds: clock.seconds, end: S.end, close: clock.close, sewn: bare ? [] : plan.steps.flatMap((s) => s.sewn), drawn: covered(plan.drawn, plan.steps), jobs: clock.jobs, patch: plan.patch, pins: clock.close + 0.25, seed: S.slug, view, samples });
  return { S, plan, clock, film, end: clock.close + arrive, ...before(film, S, plan, clock) };
}
/** What can be heard: a moment for everything that happens in the picture. */
export function moments(m) {
  const { plan, clock, S } = m, W = HOOPS[S.format][0], out = clock.jobs.map((j) => ({ t: j.from + 0.62, kind: "needle", gain: 0.9 })); for (const s of plan.steps) { const d = s.to - Math.max(s.from, clock.jobs.at(-1)?.to ?? 0); if (s.kind === "lights") out.push({ t: s.from + 0.25, kind: "lamp" }); if (d > 0.4) out.push({ t: s.to - d, kind: "stitches", d, gain: s.kind === "words" ? 0.7 : 0.55, pan: (0.5 * s.box.cx) / W }); }
  out.push({ t: clock.close + 0.12, kind: "snip" }); if (S.end === "wall" || S.end === "frame") out.push({ t: clock.close + 1.02, kind: "hoop" }); if (S.end === "jacket" || S.end === "tote") out.push({ t: clock.close + 0.9, kind: "set", gain: 0.7 }); return out.filter((q) => q.t < clock.seconds - 0.1);
}

const flat = (studio, m, o = {}) => { const [a, b] = m.plan.patch ? [3.4, 3.4] : HOOPS[m.S.format]; return drawFlat(studio, [{ sewn: m.plan.steps.flatMap((s) => s.sewn), colors: (t) => m.S.look.threads[t] ?? t, cloth: m.S.look.cloth.color, view: { x0: -a - 0.4, x1: a + 0.4, y0: -b - 0.4, y1: b + 0.4 }, w: m.S.format === "9:16" ? 760 : 1400, grid: true, ring: m.plan.patch ?? (["table", "wall"].includes(m.S.end) ? oval(a, b) : [[-a, -b], [a, -b], [a, b], [-a, b]]), ...o }]); };
/** The moments worth looking at: how it opens, each step half done, the last stitch, the end. */
export function looks({ plan, clock }, most = 12) { const all = [0, clock.jobs[1]?.from + 0.45, ...plan.steps.map((s) => s.from + (s.to - s.from) * 0.62), clock.close + 0.35, clock.seconds - 0.05].filter((t) => t >= 0).sort((a, b) => a - b), out = []; for (const t of all) if (!out.length || t - out.at(-1) > 0.4) out.push(t); while (out.length > most) { let k = 1, gap = 1e9; for (let i = 1; i < out.length - 2; i++) if (out[i + 1] - out[i - 1] < gap) { gap = out[i + 1] - out[i - 1]; k = i; } out.splice(k, 1); } return out; }
const contact = (studio, pics, w, h) => studio.run(async function (list, w, h) { const n = list.length, cols = h > w ? 6 : n > 9 ? 4 : 3, W = h > w ? 270 : 480, H = Math.round((W * h) / w), g = 10, bar = 24, rows = Math.ceil(n / cols), c = document.createElement("canvas"); c.width = cols * (W + g) + g; c.height = rows * (H + g + bar) + g; const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.fillStyle = "#222"; x.font = "600 15px system-ui"; for (const [i, p] of list.entries()) { const im = new Image(); im.src = p.url; await im.decode(); const X = g + (i % cols) * (W + g), Y = g + Math.floor(i / cols) * (H + g + bar); x.fillText(p.label, X, Y + 16); x.drawImage(im, X, Y + bar, W, H); } return c.toDataURL("image/png"); }, pics, w, h).then((u) => Buffer.from(u.split(",")[1], "base64"));

export async function main(argv, log = console.log) {
  const val = (k) => { const i = argv.indexOf(k); return i < 0 ? undefined : argv[i + 1]; }, has = (k) => argv.includes(k), file = argv.find((a, i) => !a.startsWith("--") && !["--out", "--at", "--size"].includes(argv[i - 1])), out = resolve(val("--out") ?? "out");
  if (!file) throw new PieceError("Say which file: node scripts/build.mjs piece.json --out out [--flat | --preview | --at 7.5 | --draft]"); const odd = argv.filter((a) => a.startsWith("--") && !["--out", "--at", "--size", "--flat", "--preview", "--draft"].includes(a)); if (odd.length) throw new PieceError(`${odd.join(", ")} isn't an option. There are --out, --flat, --preview, --at, --draft and --size.`); const size = has("--size") ? Number(val("--size")) : 1080; if (![720, 1080].includes(size)) throw new PieceError("--size is 1080 or 720: the shorter side of the film, in pixels.");
  const { S, notes } = load(file); if (!has("--flat")) { if (!findRenderer()) throw new NoTool(setup()); if (spawnSync("ffmpeg", ["-version"]).error) throw new NoTool("FFmpeg isn't here yet: brew install ffmpeg (macOS), winget install ffmpeg (Windows), or your system's package manager."); }
  const name = `${S.slug}-${S.format.replace(":", "x")}`, work = join(out, ".work", name); mkdirSync(work, { recursive: true }); const studio = await openStudio();
  try {
    const at = val("--at")?.split(",").map((t) => (t.trim() === "end" ? Infinity : Number(t))); if (has("--at") && !(at?.length && at.every((t) => t >= 0))) throw new PieceError("--at needs a second, for example --at 7.5, or --at end"); const quick = has("--preview"), draft = has("--draft"), m = await make(S, studio, { bare: has("--flat") }), { film, plan, clock } = m; mkdirSync(out, { recursive: true });
    const blind = unseen(film, plan.steps.filter((s) => !s.with)); for (const b of blind) notes.push(`${b} is sewn while the camera looks elsewhere; give that step "shot": "whole", or its neighbor.`);
    log(`${S.name}: ${clock.seconds.toFixed(1)} s, ${m.stitches.toLocaleString("en")} stitches, ${S.format}\n${plan.steps.map((s) => `  ${s.from.toFixed(1).padStart(5)} to ${s.to.toFixed(1).padStart(4)}  ${s.name}`).join("\n")}\n  ${clock.close.toFixed(1).padStart(5)}  the last stitch; then the end${typefaces(plan).map((l) => `\n${l}`).join("")}`);
    if (has("--flat")) { const p = join(out, `${name}-flat.png`); writeFileSync(p, await flat(studio, m)); log(`${p}\nThe grid is in units from the middle: "at" uses the same numbers.`); if (m.faults.length || m.hints.length || notes.length) log(list([...m.faults, ...m.hints, ...notes])); return m.faults.length ? 1 : 0; }
    if (m.faults.length) { writeFileSync(join(out, `${name}-flat.png`), await flat(studio, m)); if (!quick && !at) throw new PieceError(`${file} needs fixing (see ${name}-flat.png):\n${list(m.faults)}`); }
    const scene = join(work, quick ? "look" : "scene"), id = film.save(scene), shot = (t) => Math.min(film.frames - 1, Math.round(t * film.fps)), pic = (dir, n) => join(dir, `${String(n).padStart(5, "0")}.png`), said = [...m.faults, ...m.hints, ...notes];
    if (at || quick) {
      const ts = at ?? looks(m), dir = join(work, quick ? "stills" : "frames"), r = await render(scene, { out: dir, frames: [...new Set(ts.map(shot))], scale: quick ? 0.5 : 1, log }); if (r.drawn > 2) writeFileSync(join(work, "pace.json"), JSON.stringify({ frame: r.seconds / r.drawn, scale: quick ? 0.5 : 1 })); const files = [];
      if (quick) { const p = join(out, `${name}-preview.png`); writeFileSync(p, await contact(studio, ts.map((t) => ({ url: studio.file(pic(dir, shot(t))), label: `${t.toFixed(1)} s` })), ...S.size)); files.push(p); rmSync(dir, { recursive: true, force: true }); } else for (const t of ts) { const p = join(out, `${name}-at-${t === Infinity ? "end" : t}.png`); writeFileSync(p, readFileSync(pic(dir, shot(t)))); files.push(p); }
      log(files.join("\n")); if (said.length) log(list(said)); return m.faults.length ? 1 : 0;
    }

    const step = draft ? 2 : 1, fps = film.fps / step, count = Math.ceil(film.frames / step), kind = draft ? "draft" : size === 720 ? "720" : "picture", scale = draft ? 1 / 3 : size / 1080, end = `${name}${draft ? "-draft" : ""}`, frames = join(work, `${kind}-frames`), picture = join(work, `${kind}.mp4`), mark = `${picture}.id`, wav = join(work, "sound.wav"), poster = join(out, `${name}-poster.jpg`);
    if (!(existsSync(picture) && existsSync(mark) && readFileSync(mark, "utf8") === id)) { // the picture is drawn again only when something in it changed
      const pace = existsSync(join(work, "pace.json")) ? JSON.parse(readFileSync(join(work, "pace.json"), "utf8")) : null, cost = (s) => 0.6 + 1.8 * s ** 2, each = (pace ? (pace.frame * cost(scale)) / cost(pace.scale) : cost(scale)); log(`Drawing ${count} frames. That takes about ${time(count * each)}${pace ? "" : " on a laptop from the last few years"}. You can stop it and start again: it carries on where it was.`);
      const nth = Array.from({ length: count }, (_, i) => i * step), r = await render(scene, { out: frames, scale, log, ...(draft ? { frames: nth, samples: 8 } : {}) }); if (r.drawn > 24 && !draft) writeFileSync(join(work, "pace.json"), JSON.stringify({ frame: r.seconds / r.drawn, scale })); let from = frames; if (draft) { from = `${frames}-row`; mkdirSync(from, { recursive: true }); nth.forEach((n, i) => renameSync(pic(frames, n), pic(from, i))); } encode(from, picture, { fps, crf: 21 }); /* the weave is fine detail everywhere: 17 makes a file twice as large and looks the same */ if (draft) rmSync(from, { recursive: true, force: true }); if (!draft) spawnSync("ffmpeg", ["-v", "error", "-y", "-i", pic(frames, film.frames - 2), "-q:v", "2", poster]); writeFileSync(mark, id); rmSync(frames, { recursive: true, force: true });
    }
    const movie = join(out, `${end}.mp4`), tmp = join(work, "with-sound.mp4"); soundtrack({ file: wav, seconds: clock.seconds, end: Math.min(m.end, clock.seconds - 1.2), tune: S.tune, seed: S.slug, moments: moments(m), song: S.song }); const mux = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-y", "-i", picture, "-i", wav, "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-aac_tns", "0", "-aac_pns", "0", "-movflags", "+faststart", "-t", String(clock.seconds), tmp], { encoding: "utf8" }); if (mux.status) throw new Error(`FFmpeg couldn't join picture and sound: ${mux.stderr.trim()}`); renameSync(tmp, movie);
    sheet(movie, join(out, `${end}-sheet.jpg`), { every: Math.max(0.5, clock.seconds / 30), across: S.size[1] > S.size[0] ? 8 : 5, width: S.size[1] > S.size[0] ? 216 : 384 });
    const measured = measure(movie), loud = S.tune === "none" && !S.song ? null : loudness(movie), wrong = after({ measured, loud, seconds: clock.seconds, fps }); if (!draft) { writeFileSync(join(out, "piece.resolved.json"), JSON.stringify({ ...S, dir: undefined, steps: S.steps.map(({ face, ...q }) => ({ ...q, face: face?.about ?? face?.file })) }, (k, v) => (typeof v === "string" && isAbsolute(v) ? basename(v) : v), 1)); // nobody's folders in a file that may be passed on
      writeFileSync(join(out, "quality-report.md"), report(m, measured, loud, [...said, ...wrong], movie, size)); }
    log([movie, ...(draft ? [] : [poster, join(out, "quality-report.md")])].join("\n")); if (wrong.length || said.length) log(list([...said, ...wrong])); return wrong.length ? 3 : 0;
  } finally { studio.close(); }
}
export function report({ S, plan, clock, facts, stitches, film }, measured, loud, wrong, movie, size) {
  return `# ${S.name}\n\n${movie.split(/[\\/]/).at(-1)}: ${clock.seconds.toFixed(1)} s, ${film.size.map((v) => Math.round((v * size) / 1080)).join(" × ")}, ${film.fps} frames a second, ${stitches.toLocaleString("en")} stitches.\n\n| What was checked | Result |\n|---|---|\n${facts.map((f) => `| "${f.text}" can be read | whole on screen for ${f.seconds} s; capitals ${(f.height * 100).toFixed(1)}% of the picture's shorter side at the end |\n`).join("")}| The ending | last stitch at ${clock.close.toFixed(1)} s, then ${(clock.seconds - clock.close).toFixed(1)} s |\n| Jumps between frames | ${measured.jumps.length || "none"} |\n| Burnt-out white, at worst | ${(measured.burnt * 100).toFixed(1)}% of the picture |\n| Sound | ${loud ? `${loud.I} LUFS, peak ${loud.peak} dB` : "no music"} |\n\n${typefaces(plan).map((l) => `${l}\n\n`).join("")}${wrong.length ? `Still to look at:\n\n${list(wrong)}` : "Nothing was found wrong."}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(e.message); process.exit(e instanceof PieceError || e.mine ? 1 : e instanceof NoTool || e instanceof NoChrome ? 2 : 3); });
