#!/usr/bin/env node
// Looks through a folder of finished work before the film is planned.
//   node scripts/look.mjs work/ --out look/                 numbered sheets of every piece, what each one suits, and strips of the clips
//   node scripts/look.mjs work/ --out look/ --piece fox     one piece large, with a grid, to read "at" and "r" from
//   node scripts/look.mjs reel.json --out look/ --marks     every "at" and "r" in reel.json drawn on its piece
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join, resolve } from "node:path";
import { probe } from "./pieces.mjs";
import { check, gather } from "./spec.mjs";
import { stop, studio, tools } from "./studio.mjs";

const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; }, input = argv.find((a, i) => !a.startsWith("--") && !["--out", "--piece"].includes(argv[i - 1]));
if (!input) stop(1, "usage: node scripts/look.mjs work/ --out look/ [--piece name]   or   node scripts/look.mjs reel.json --out look/ --marks");
if (!existsSync(input)) stop(1, `${input} not found`);
let list; const isDir = statSync(input).isDirectory();
if (isDir) list = [...gather(resolve(input)).pieces.values()];
else { let raw; try { raw = JSON.parse(readFileSync(input, "utf8")); } catch (e) { stop(1, `${input} is not valid JSON: ${e.message}`); } const { errors, S } = check(raw, dirname(resolve(input))); if (errors.length) stop(1, `${input} needs fixing:\n${errors.map((e) => `- ${e}`).join("\n")}`); list = S.pieces; const at = new Map(S.scenes.flatMap((s) => s.p.pieces.filter((q) => q.r || (s.type === "window")).map((q) => [q.id, q]))); list = list.filter((p) => at.has(p.id)).map((p) => ({ ...p, at: at.get(p.id).at, r: at.get(p.id).r })); if (!list.length) stop(1, "no piece in a match or window scene, so there is nothing to mark"); }
if (!list.length) stop(1, `no pictures or clips in ${input}`);
const only = opt("piece"); if (only) { list = list.filter((p) => p.id === only); if (!list.length) stop(1, `there is no piece "${only}" in ${input}`); }
tools(); const out = resolve(opt("out") ?? "look"); mkdirSync(out, { recursive: true });
const T = await studio(), made = await T.prepare(list, { seconds: () => 0.2, max: 1600, wide: 1600 });

/** What a piece is good for, from its shape. */
const suits = (P, p) => { const k = P.w / P.h; if (P.cut) return "cut-out: collage"; if (P.long) return "long page: scroll"; if (k < 0.92) return "upright: ring, columns, pile"; if (k < 1.2) return "square: ring, columns, pile, wall"; return p.kind === "clip" ? "wide clip: full, window" : "wide: full, window, pile, wall"; };
const rows = list.map((p, i) => { const P = made[i], v = p.kind === "clip" ? probe(p.file) : null, [w, h] = v ? [v.w, v.h] : P.from; return { p, P, i, w, h, secs: v?.seconds, light: P.grid.reduce((a, b) => a + b, 0) / 144, use: suits(P, p), small: Math.max(w, h) < 1000 }; });
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
/** One piece with rulers from 0 to 1 along its top and left edge; a grid and a circle when it is shown large. */
const plate = (r, bw, bh, big) => {
  const k = Math.min(bw / r.w, bh / r.h), w = Math.round(r.w * k), h = Math.round(r.h * k), [bx, by, cw, ch] = r.P.box, m = 32, t = Array.from({ length: big ? 21 : 11 }, (_, i) => i / (big ? 20 : 10));
  const lines = big ? t.map((v) => `<path d="M${m + v * w} ${m}V${m + h}M${m} ${m + v * h}H${m + w}" stroke="#fff" stroke-opacity=".55" stroke-width="1"/><path d="M${m + v * w + 1} ${m}V${m + h}M${m} ${m + v * h + 1}H${m + w}" stroke="#000" stroke-opacity=".35" stroke-width="1"/>`).join("") : "";
  const nums = t.map((v, i) => (i % 2 && (!big || w < 700) ? "" : `<text x="${m + v * w}" y="${m - 7}" text-anchor="middle">${+v.toFixed(2)}</text><text x="${m - 5}" y="${m + v * h + 4}" text-anchor="end">${+v.toFixed(2)}</text>`) + `<path d="M${m + v * w} ${m - 5}v5M${m - 5} ${m + v * h}h5" stroke="#888"/>`).join("");
  const at = r.p.at && !isDir ? `<g fill="none" stroke-width="3"><circle cx="${m + r.p.at[0] * w}" cy="${m + r.p.at[1] * h}" r="${r.p.r ? r.p.r * w : 14}" stroke="#ff2bd6"/><path d="M${m + r.p.at[0] * w - 7} ${m + r.p.at[1] * h}h14m-7 -7v14" stroke="#ff2bd6"/></g>` : "";
  return `<svg width="${w + m + 8}" height="${h + m + 6}" font-family="system-ui" font-size="${big ? 11 : 10}" fill="#666" style="display:block"><image href="${T.site}${r.P.thumb}" x="${m + bx * w}" y="${m + by * h}" width="${cw * w}" height="${ch * h}" preserveAspectRatio="none"/>${big ? `<image href="${T.site}${r.p.kind === "clip" ? r.P.thumb : r.P.full}" x="${m + bx * w}" y="${m + by * h}" width="${cw * w}" height="${ch * h}" preserveAspectRatio="none"/>` : ""}${isDir ? lines : ""}${nums}${at}</svg>`;
};
const head = (r, n) => `<b>${n}. ${esc(r.p.id)}</b> ${r.w}×${r.h}${r.secs ? `, ${r.secs.toFixed(1)} s` : ""}`, files = [];
if (only || !isDir) { const big = only && isDir, cell = rows.map((r, n) => `<figure>${plate(r, big ? 1500 : 560, big ? 1500 : 520, true)}<figcaption>${head(r, n + 1)}${r.p.at && !isDir ? ` at [${r.p.at.map((v) => +v.toFixed(3)).join(", ")}]${r.p.r ? ` r ${r.p.r}` : ""}` : ""}</figcaption></figure>`), f = only ? `${only}.jpg` : "marks.jpg"; await T.sheet(`<div style="display:flex;flex-wrap:wrap;gap:18px 14px">${cell.join("")}</div>`, big ? 1580 : 1840, join(out, f)); files.push(f); }
else for (let s = 0; s * 24 < rows.length; s++) { const f = `sheet-${s + 1}.jpg`; await T.sheet(`<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:16px 10px">${rows.slice(s * 24, s * 24 + 24).map((r, k) => `<figure style="font-size:12.5px;overflow-wrap:anywhere">${plate(r, 256, 262, false)}<figcaption style="padding-left:32px">${head(r, s * 24 + k + 1)}<br><span style="color:#777">${r.use}${r.small ? "; small file" : ""}</span></figcaption></figure>`).join("")}</div>`, 1840, join(out, f)); files.push(f); }
// Clips: twelve moments of each, and where it moves, to choose "start" from.
const clips = isDir ? rows.filter((r) => r.secs) : [];
if (clips.length) {
  const strip = (r, k) => {
    const N = 12, f = `strip-${k}.jpg`, h = 118, w = Math.max(40, Math.round((h * r.w) / r.h)), one = Math.min(w, 128), go = (...a) => spawnSync("ffmpeg", ["-y", "-v", "error", ...a], { maxBuffer: 1 << 28 }); go("-i", r.p.file, "-vf", `select='isnan(prev_selected_t)+gte(t-prev_selected_t,${(r.secs / N - 0.005).toFixed(3)})',scale=${w}:${h},crop=${one}:${h},tile=${N}x1`, "-fps_mode", "passthrough", "-frames:v", "1", "-q:v", "3", join(T.tmp, f));
    const g = go("-i", r.p.file, "-vf", "fps=6,scale=48:48,format=gray", "-f", "rawvideo", "-").stdout ?? Buffer.alloc(0), m = []; for (let i = 2304; i + 2304 <= g.length; i += 2304) { let d = 0; for (let j = 0; j < 2304; j++) d += Math.abs(g[i + j] - g[i + j - 2304]); m.push(d / 2304); }
    const top = Math.max(1, ...m), W = one * N, bar = m.map((v, i) => { const y = 26 * Math.sqrt(v / top); return `<rect x="${(i / m.length) * W}" y="${(28 - y).toFixed(1)}" width="${(W / m.length + 0.3).toFixed(2)}" height="${y.toFixed(1)}" fill="#1f4bff"/>`; }).join(""), sec = Array.from({ length: N }, (_, i) => `<text x="${i * one + 3}" y="43">${((i * r.secs) / N).toFixed(1)}</text>`).join("");
    return `<figure><figcaption>${head(r, r.i + 1)}</figcaption><img src="/tmp/${f}" width="${W}" height="${h}"><svg width="${W}" height="48" font-family="system-ui" font-size="12" fill="#555" style="display:block">${bar}<path d="M0 28H${W}" stroke="#bbb"/>${sec}</svg></figure>`;
  };
  for (let s = 0; s * 10 < clips.length; s++) { const f = `clips-${s + 1}.jpg`; await T.sheet(`<div style="margin-bottom:12px;color:#777">Seconds below; the blue line is how much moves.</div><div style="display:grid;gap:14px">${clips.slice(s * 10, s * 10 + 10).map((r, k) => strip(r, s * 10 + k)).join("")}</div>`, 1580, join(out, f)); files.push(f); }
}
if (!only && isDir) { const n = (re) => rows.filter((r) => re.test(r.use)).length, w = Math.max(...rows.map((r) => r.p.id.length)); for (const r of rows) console.log(`${r.p.id.padEnd(w)}  ${`${r.w}×${r.h}`.padEnd(10)} ${r.secs ? `${r.secs.toFixed(1)} s`.padEnd(7) : "still  "} ${r.light < 0.3 ? "dark  " : r.light > 0.7 ? "light " : "middle"}  ${r.use}${r.small ? "; small file" : ""}`); console.log(`\n${rows.length} pieces: ${n(/^upright/)} upright, ${n(/^square/)} square, ${n(/^wide/)} wide, ${n(/^cut/)} cut-outs, ${n(/^long/)} long pages; ${rows.filter((r) => r.secs).length} are clips`); }
for (const f of files) console.log(join(out, basename(f))); process.exit(0);
