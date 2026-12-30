#!/usr/bin/env node
// Shows the pictures and clips with a ruler over them, and marks openings the camera could fly through.
//   node scripts/look.mjs photos/ clip.mp4 … --out look/ [--times 6] [--from 2 --to 5] [--at 3.5,4]
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { candidates } from "../assets/opening.mjs";
import { moments, probe, readable, several, still } from "./media.mjs";
import { CLIPS, STILLS } from "./spec.mjs";
import { esc, stop, studio } from "./studio.mjs";

const argv = process.argv.slice(2), opt = (k) => { const i = argv.indexOf(`--${k}`); return i < 0 ? undefined : argv[i + 1]; }, given = argv.filter((a, i) => !a.startsWith("--") && !["--out", "--at", "--times", "--from", "--to"].includes(argv[i - 1])); if (!given.length) stop(1, "usage: node scripts/look.mjs <pictures, clips or folders> --out look/ [--times 6] [--from 2 --to 5] [--at 3.5,4]");
const out = resolve(opt("out") ?? "look"), known = [...STILLS, ...CLIPS], files = given.flatMap((g) => { if (!existsSync(g)) stop(1, `${g} not found`); return statSync(g).isDirectory() ? readdirSync(g).filter((f) => !f.startsWith(".") && known.includes(extname(f).toLowerCase())).sort().map((f) => join(g, f)) : [g]; }); if (!files.length) stop(1, "no pictures or clips were found there"); mkdirSync(out, { recursive: true });
const T = await studio(), sheets = [], pages = [];
/** One picture with a ruler, and its openings numbered. */
async function tile(file, p, t, w, n) {
  const jpg = join(T.tmp, `l${n}.jpg`); if (!(await still(p, file, t, 1200, jpg))) return null; const h = Math.round((w * p.h) / p.w), iw = 300, ih = Math.max(2, Math.round((iw * p.h) / p.w)), raw = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-i", jpg, "-vf", `scale=${iw}:${ih}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgba", "-"], { maxBuffer: 1 << 28 }).stdout, l = raw?.length === iw * ih * 4 ? candidates({ d: raw, w: iw, h: ih }, 3) : [], k = w / iw;
  const ring = l.map((c, i) => { let d = ""; for (let y = 1; y < ih - 1; y++) for (let x = 1; x < iw - 1; x++) { const o = y * iw + x; if (c.mask[o] && !(c.mask[o - 1] && c.mask[o + 1] && c.mask[o - iw] && c.mask[o + iw])) d += `M${(x * k).toFixed(1)} ${(y * k).toFixed(1)}h${k.toFixed(1)}v${k.toFixed(1)}h-${k.toFixed(1)}z`; } const [u, v] = c.at; return `<path d="${d}" fill="#ff0096"/><circle cx="${u * w}" cy="${v * h}" r="15" fill="#ff0096"/><text x="${u * w}" y="${v * h + 6}" text-anchor="middle" font-size="18" font-weight="700" fill="#fff">${i + 1}</text>`; }).join("");
  const rule = Array.from({ length: 9 }, (_, i) => { const q = (i + 1) / 10, bold = i === 4 ? 0.75 : 0.42; return `<path d="M${q * w} 0V${h}M0 ${q * h}H${w}" stroke="#fff" stroke-opacity="${bold}"/><path d="M${q * w + 1} 0V${h}M0 ${q * h + 1}H${w}" stroke="#000" stroke-opacity="${bold * 0.6}"/><g font-size="15" font-weight="700" fill="#fff" stroke="#000" stroke-width="3" paint-order="stroke"><text x="${q * w + 3}" y="15">.${i + 1}</text><text x="3" y="${q * h - 4}">.${i + 1}</text></g>`; }).join("");
  const words = l.map((c, i) => `${i + 1}: "at": [${c.at.join(", ")}]`).join(" &nbsp; "); return { l, html: `<figure style="width:${w}px"><svg width="${w}" height="${h}" style="display:block"><image href="/tmp/l${n}.jpg" width="${w}" height="${h}"/>${rule}${ring}</svg><div style="font-size:15px">${t != null && p.seconds ? `<b>${t.toFixed(1)} s</b> &nbsp; ` : ""}${words || '<span style="color:#888">no clear one-color opening; mark one with "box", "ellipse" or "shape"</span>'}</div></figure>` };
}
let n = 0; const flush = async () => { if (!pages.length) return; const to = join(out, `look-${sheets.length + 1}.jpg`); await T.sheet(pages.splice(0).join(""), 1900, to); sheets.push(to); };
for (const [i, f] of files.entries()) {
  const p = probe(f); if (!p) { console.log(`${basename(f)}: can't be opened`); continue; } let src = f; try { src = readable(f, T.tmp, i); } catch (e) { console.log(e.message); continue; } const clip = p.seconds > 0, at = clip ? (() => { try { return moments(p.seconds, { at: opt("at"), from: opt("from"), to: opt("to"), times: opt("times") }); } catch (e) { return stop(1, `${basename(f)}: ${e.message}`); } })() : [null], m = at.length, one = clip && m === 1, tall = p.h > p.w, w = m === 1 ? (one ? 1400 : tall ? 620 : 910) : tall ? 290 : 600;
  const tiles = (await several(at.map((t) => { const k = n++; return () => tile(src, p, t, w, k); }))).filter(Boolean); console.log(`${basename(f)}: ${p.w}×${p.h}${clip ? `, ${p.seconds.toFixed(1)} s, ${p.fps.toFixed(0)} pictures a second${p.sound ? ", with sound" : ""}${p.hdr ? ", HDR" : ""}` : ""}${!clip && tiles[0]?.l.length ? `; openings: ${tiles[0].l.map((c, k) => `${k + 1} at [${c.at.join(", ")}]`).join(", ")}` : ""}`);
  const html = `<div style="${clip ? "" : "display:inline-block;margin-right:14px;"}vertical-align:top"><h2>${esc(basename(f))} <span style="font-weight:400;color:#777">${p.w}×${p.h}${clip ? `, ${p.seconds.toFixed(1)} s` : ""}</span></h2><div class="row">${tiles.map((t) => t.html).join("")}</div></div>`; pages.push(html); if (pages.length >= (clip ? 2 : 4)) await flush();
} await flush(); console.log(sheets.join("\n")); process.exit(0);
