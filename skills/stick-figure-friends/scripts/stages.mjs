#!/usr/bin/env node
// Where can the friend stand? Lists the photo's near-level edges and horizons, best first, and writes
// <photo>-stages.jpg: the photo with a 0.05 coordinate grid and each candidate numbered.
//   node scripts/stages.mjs photo.jpg [--out DIR]
// Look at the image, pick a candidate (or read a stage or cup off the grid yourself) and put its
// points into doodle.json as "stage": [[u, v], ...]. u runs left to right, v top to bottom, both 0..1.
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, existsSync } from "node:fs";
import { join, dirname, resolve, basename, extname } from "node:path";
import { tmpdir } from "node:os";
import { pathToFileURL, fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { launch, findChrome, removeProfileSync } from "./chrome.mjs";
import { findLedges } from "./ledges.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 ? args[i + 1] : d; };
const photo = args[0] && resolve(args[0]);
if (!photo || !existsSync(photo)) { console.error("usage: node scripts/stages.mjs photo.jpg [--out DIR]"); process.exit(1); }
if (spawnSync("ffmpeg", ["-version"]).status !== 0) { console.error("ffmpeg wasn't found. Install FFmpeg."); process.exit(2); }
const cands = findLedges(photo, { maxCount: 8 }).map((c) => ({ kind: c.kind, score: c.score, angle: c.angle, pts: c.pts.filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 8)) === 0 || i === a.length - 1).map(([u, v]) => [+u.toFixed(3), +v.toFixed(3)]) }));
const outDir = resolve(opt("out", dirname(photo))), img = join(outDir, `${basename(photo, extname(photo))}-stages.jpg`);
mkdirSync(outDir, { recursive: true });
const chrome = findChrome();
if (chrome) {
  const profile = mkdtempSync(join(tmpdir(), "pdf-chrome-"));
  const br = await launch({ chrome, profile, width: 800, height: 600, scale: 1, url: pathToFileURL(join(here, "../assets/stage.html")).href, extraArgs: ["--allow-file-access-from-files"] });
  try {
    for (let i = 0; i < 100; i++) { if (await br.session.evaluate("typeof PDF !== 'undefined'")) break; await new Promise((r) => setTimeout(r, 100)); }
    const ext = extname(photo).slice(1).toLowerCase(), url = `data:image/${ext === "jpg" ? "jpeg" : ext};base64,${readFileSync(photo).toString("base64")}`;
    writeFileSync(img, Buffer.from(await br.session.evaluate(`PDF.overlay(${JSON.stringify(url)}, ${JSON.stringify(cands)}, 1400)`), "base64"));
  } finally { try { br.close(); } catch {} try { removeProfileSync(br.proc, profile); } catch {} }
}
console.log(JSON.stringify({ photo, overlay: chrome ? img : null, candidates: cands.map((c, i) => Object.assign({ n: i + 1 }, c)) }, null, 1));
