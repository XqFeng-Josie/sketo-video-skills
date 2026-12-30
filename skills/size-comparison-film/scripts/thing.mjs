#!/usr/bin/env node
// Looks a new model over and draws it: node thing.mjs my-thing.json [--out picture.jpg] [--look blocks] [--logo logo.svg]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { findRenderer, render, setup } from "./blend/render.mjs";
import { outline } from "./item.mjs";
import { KINDS } from "./kit/soft.mjs";
import { make, WAYS } from "./kit/make.mjs";
import { readLogo } from "./logo.mjs";
import { LOOKS, PAINTS } from "./looks.mjs";
import { room } from "./room.mjs";
import { setOf, Stage } from "./stage.mjs";

const SET = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "things");
const near3 = (v, n) => Array.isArray(v) && v.length === n && v.every(Number.isFinite);
/** What is wrong with the file itself, before anything is built. */
export function readThing(t) {
  const bad = []; if (!t || typeof t !== "object" || !Array.isArray(t.parts) || !t.parts.length) return ['A model is { "name": "…", "parts": [ … ] } with at least one part.']; if (!t.name) bad.push('The model needs a "name".');
  t.parts.forEach((p, i) => {
    const at = `Part ${i + 1}${p.name ? ` (${p.name})` : ""}`, ways = WAYS.filter((w) => p[w] !== undefined); if (ways.length !== 1) return void bad.push(`${at} needs exactly one of ${WAYS.join(", ")}; it has ${ways.length ? ways.join(" and ") : "none"}.`);
    if (ways[0] !== "mark" && ways[0] !== "carved") { if (!p.paint) bad.push(`${at} has no "paint".`); else if (!PAINTS.includes(p.paint) && !/^#[0-9a-f]{6}$/i.test(p.paint)) bad.push(`${at}: there is no paint "${p.paint}". There are ${PAINTS.join(", ")}; or a color such as "#BDD5C2".`); }
    if (ways[0] === "shapes") for (const [k, list] of [["shapes", p.shapes], ["cut", p.cut ?? []]]) list.forEach?.((s, j) => {
      const w = `${at}, ${k === "cut" ? "cut" : "shape"} ${j + 1}`; if (!KINDS.includes(s.kind)) return void bad.push(`${w}: there is no shape "${s.kind}". There are ${KINDS.join(", ")}.`);
      if (s.kind === "ball" && !(near3(s.c, 3) && (Number.isFinite(s.r) || near3(s.r, 3)))) bad.push(`${w}: a ball needs "c": [x, y, z] and "r": a number or [rx, ry, rz].`); if (s.kind === "limb" && !(Array.isArray(s.p) && s.p.length > 1 && s.p.every((q) => near3(q, 4)))) bad.push(`${w}: a limb needs "p": two or more [x, y, z, radius].`);
      if (s.kind === "box" && !(near3(s.c, 3) && near3(s.size, 3))) bad.push(`${w}: a box needs "c": [x, y, z] and "size": [w, d, h].`); if (s.kind === "drum" && !(near3(s.a, 3) && near3(s.b, 3) && Number.isFinite(s.r))) bad.push(`${w}: a drum needs "a", "b": [x, y, z] and "r".`); if (s.kind === "shield" && !(near3(s.c, 3) && near3(s.size, 3))) bad.push(`${w}: a shield needs "c": [x, y, z] and "size": [wide, up, down].`);
    }); if (p.on && !t.parts.slice(0, i).some((q) => q.name === p.on)) bad.push(`${at}: "on": "${p.on}" is not the name of an earlier part.`);
  }); return bad;
}
const volume = (m) => { let v = 0; const p = m.verts, f = m.faces, tri = (a, b, c) => { a *= 3; b *= 3; c *= 3; v += (p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c])) / 6; }; for (let i = 0; i < f.length; i += m.sides) { tri(f[i], f[i + 1], f[i + 2]); if (m.sides === 4) tri(f[i], f[i + 2], f[i + 3]); } return v; };
/** Points all over a part's skin, close enough to feel where it touches another part. a: how much skin a point stands for. */
function skinOf(p, put) { const v = p.verts, f = p.faces, tri = (a, b, c) => { a *= 3; b *= 3; c *= 3; const e = Math.max(Math.hypot(v[a] - v[b], v[a + 1] - v[b + 1], v[a + 2] - v[b + 2]), Math.hypot(v[b] - v[c], v[b + 1] - v[c + 1], v[b + 2] - v[c + 2]), Math.hypot(v[a] - v[c], v[a + 1] - v[c + 1], v[a + 2] - v[c + 2])), n = Math.max(1, Math.min(400, Math.ceil(e / 0.018))), w = Math.hypot((v[b + 1] - v[a + 1]) * (v[c + 2] - v[a + 2]) - (v[b + 2] - v[a + 2]) * (v[c + 1] - v[a + 1]), (v[b + 2] - v[a + 2]) * (v[c] - v[a]) - (v[b] - v[a]) * (v[c + 2] - v[a + 2]), (v[b] - v[a]) * (v[c + 1] - v[a + 1]) - (v[b + 1] - v[a + 1]) * (v[c] - v[a])) / ((n + 1) * (n + 2)); for (let i = 0; i <= n; i++) for (let j = 0; j <= n - i; j++) { const s = i / n, t = j / n; put(v[a] + (v[b] - v[a]) * s + (v[c] - v[a]) * t, v[a + 1] + (v[b + 1] - v[a + 1]) * s + (v[c + 1] - v[a + 1]) * t, v[a + 2] + (v[b + 2] - v[a + 2]) * s + (v[c + 2] - v[a + 2]) * t, w); } }; for (let i = 0; i < f.length; i += p.sides) { tri(f[i], f[i + 1], f[i + 2]); if (p.sides === 4) tri(f[i], f[i + 2], f[i + 3]); } }
/** What is wrong with the thing that came out: { bad, notes }. */
export function inspectThing(t, m) {
  const bad = [], notes = [], w = m.box[1][0] - m.box[0][0], d = m.box[1][1] - m.box[0][1], names = m.parts.map((p, i) => `the ${p.paint ?? "colored"} part${p.name ? ` "${p.name}"` : ` number ${i + 1}`}`), faces = m.parts.reduce((n, p) => n + p.faces.length / p.sides, 0);
  let sum = 0, all = 0; const cells = m.parts.map((p) => { const s = new Set(); skinOf(p, (x, y, z, a) => { sum += x * a; all += a; s.add(((Math.floor(x * 50) + 500) * 1000 + Math.floor(y * 50) + 500) * 1000 + Math.floor(z * 50) + 500); }); return s; }), box = m.parts.map((p) => { const b = [9, 9, 9, -9, -9, -9]; p.verts.forEach((x, i) => { b[i % 3] = Math.min(b[i % 3], x); b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], x); }); return b; });
  if (m.parts.length > 1) { // what doesn't touch the rest hangs in the air
    const group = m.parts.map((_, i) => i), root = (i) => (group[i] === i ? i : (group[i] = root(group[i]))); for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { if (root(i) === root(j) || [0, 1, 2].some((k) => box[i][k] > box[j][k + 3] + 0.03 || box[j][k] > box[i][k + 3] + 0.03)) continue; const [a, b] = cells[i].size < cells[j].size ? [cells[i], cells[j]] : [cells[j], cells[i]]; let hit = [0, 1, 2].every((k) => box[i][k] >= box[j][k] && box[i][k + 3] <= box[j][k + 3]) || [0, 1, 2].every((k) => box[j][k] >= box[i][k] && box[j][k + 3] <= box[i][k + 3]); if (!hit) for (const c of a) { for (const x of [-1e6, 0, 1e6]) for (const y of [-1000, 0, 1000]) if (b.has(c + x + y - 1) || b.has(c + x + y) || b.has(c + x + y + 1)) { hit = true; break; } if (hit) break; } if (hit) group[root(i)] = root(j); }
    const size = {}; group.forEach((_, i) => { size[root(i)] = (size[root(i)] ?? 0) + cells[i].size; }); const main = Object.entries(size).sort((a, b) => b[1] - a[1])[0][0]; group.forEach((_, i) => { if (String(root(i)) !== main) bad.push(`${names[i][0].toUpperCase()}${names[i].slice(1)} touches nothing: it hangs in the air at a height of ${box[i][2].toFixed(2)}.`); });
  }
  m.parts.forEach((p, i) => { const q = volume(p), b = box[i], full = (b[3] - b[0]) * (b[4] - b[1]) * (b[5] - b[2]); if (p.image) return; if (!p.faces.length) bad.push(`${names[i]} is empty: its cuts take all of it away, or its patch lies nowhere.`); else if (q < -1e-9) bad.push(`${names[i]} is inside out: write its outline the other way round.`); else if (Math.min(b[3] - b[0], b[5] - b[2]) < 0.004 && full > 0) notes.push(`${names[i]} is thinner than 1/250 of the height and will flicker or vanish.`); });
  const foot = []; m.parts.forEach((p) => { for (let i = 0; i < p.verts.length; i += 3) if (p.verts[i + 2] < 0.015) foot.push(p.verts[i]); }); const mid = sum / all, [lo, hi] = minmax(foot); if (!t.parts.some((p) => p.carved) && (mid < lo - 0.03 || mid > hi + 0.03)) notes.push("Its weight is not over its feet, so it looks as if it would fall over. Move the feet under it, or give it a stand.");
  if (w > 2.2) notes.push(`It is ${w.toFixed(1)} times as wide as it is tall. Measure it by "length", so that the film uses the longer side.`); if (d > 1.6) notes.push(`It is ${d.toFixed(1)} times as deep as it is tall: from the front that isn't seen, and it may stand into the wall.`); if (faces > 900000) notes.push(`${Math.round(faces / 1000)} thousand faces are more than anyone sees and make drawing slow. Lower "fine".`); if (m.parts.length < 2) notes.push("Only one part and one color. Two or three small things that people know it by make it a toy instead of a lump.");
  return { bad, notes, wide: w, deep: d, faces };
}
const minmax = (a) => { let lo = 9, hi = -9; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };

/** Draws models on the set, one picture each. shots: [{ made, turn, tall }]. */
async function draw(shots, file, { look: name = "blocks", scale = 0.4, samples = 8, across = 3, log = () => {} } = {}) {
  const { look, type } = room({ look: name }), set = setOf("16:9"), st = new Stage({ look, set, fps: 1, seconds: shots.length, samples, type }); [0.35, 0.95, 1.5, 9].forEach((top, i) => st.board(`b${i}`, look.boards[i], { top: () => top, deep: () => i, show: true }));
  shots.forEach((s, i) => { const w = s.made.box[1][0] - s.made.box[0][0], h = s.tall ?? Math.min(set.tall * 1.12, (set.wide * 1.25) / w), o = outline(s.made, s.turn); st.thing(`t${i}`, s.made, { loc: [((o.left - o.right) / 2) * h, 0, 0], rot: [0, 0, (s.turn * Math.PI) / 180], scale: h, show: (t) => Math.round(t) === i }); if (s.name) st.words(`n${i}`, s.name, 0.1, { loc: [0, 1.1, set.high + 0.02], show: (t) => Math.round(t) === i }); });
  const dir = mkdtempSync(join(tmpdir(), "sketo-size-")); try { st.film.save(join(dir, "scene")); await render(join(dir, "scene"), { out: join(dir, "f"), scale, samples, log }); mkdirSync(dirname(file), { recursive: true }); const r = spawnSync("ffmpeg", ["-v", "error", "-y", "-framerate", "1", "-i", join(dir, "f", "%05d.png"), "-vf", `tile=${Math.min(across, shots.length)}x${Math.ceil(shots.length / across)}:padding=4,scale=out_color_matrix=bt601:out_range=pc,format=yuvj444p`, "-frames:v", "1", "-q:v", "2", "-update", "1", file], { encoding: "utf8" }); if (r.status) throw new Error(`FFmpeg stopped: ${r.stderr.slice(-200)}`); } finally { rmSync(dir, { recursive: true, force: true }); }
  return file;
}
/** Every ready model on one sheet. */
export const portraits = (names, file, o = {}) => draw(names.map((n) => { const t = JSON.parse(readFileSync(join(SET, `${n}.json`), "utf8")); return { made: make(t), turn: t.turn ?? 0, name: n }; }), file, { across: 6, scale: 0.2, samples: 5, ...o });

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const stop = (c, ...t) => { console.error(t.join("\n")); process.exit(c); }, a = parseArgs({ allowPositionals: true, options: { out: { type: "string" }, look: { type: "string" }, logo: { type: "string" }, check: { type: "boolean" } } }), f = a.positionals[0] && resolve(a.positionals[0]); if (!f || !existsSync(f)) stop(1, f ? `There is no file ${f}` : "use: node thing.mjs my-thing.json [--out picture.jpg] [--look blocks] [--logo logo.svg] [--check]"); if (a.values.look && !LOOKS[a.values.look]) stop(1, `There is no look "${a.values.look}": ${Object.keys(LOOKS).join(", ")}`);
  let t; try { t = JSON.parse(readFileSync(f, "utf8")); } catch (e) { stop(1, `${basename(f)} is not valid JSON: ${e.message}`); } const wrong = readThing(t); if (wrong.length) stop(1, `${basename(f)}:`, ...wrong.map((x) => `  - ${x}`)); let m; try { m = make(t, { logo: a.values.logo ? readLogo(resolve(a.values.logo)) : undefined }); } catch (e) { stop(1, `${basename(f)}: ${e.message}`); }
  const r = inspectThing(t, m); console.log(`${t.name}: ${m.parts.length} parts, ${Math.round(r.faces / 1000)} thousand faces, ${r.wide.toFixed(2)} wide and ${r.deep.toFixed(2)} deep at a height of 1`); r.notes.forEach((n) => console.log(`note: ${n}`)); if (r.bad.length) console.error(`To put right:\n${r.bad.map((x) => `  - ${x}`).join("\n")}`);
  if (!a.values.check) { if (!findRenderer()) stop(2, setup()); const turn = t.turn ?? 0, out = resolve(a.values.out ?? f.replace(/\.json$/i, ".jpg")); await draw([{ made: m, turn }, { made: m, turn: 0 }, { made: m, turn: 90 }, { made: m, turn: turn + 60 }, { made: m, turn: turn - 50 }, { made: m, turn, tall: 0.12 }], out, { look: a.values.look }); console.log(`${out}: as in the film, from the front, from the side, turned both ways, and small`); } process.exit(r.bad.length ? 3 : 0);
}
