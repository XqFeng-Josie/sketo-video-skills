#!/usr/bin/env node
// The code-drawn library: load the motifs, write assets/library.json, draw review sheets.
//   node scripts/library.mjs index
//     writes assets/library.json: [{ id, group, tags, mood, tone }], sorted by group then id.
//   node scripts/library.mjs sheet <group|all> [--frame arc|porthole|horizon|all] [--out dir]
//     one JPEG per group (and frame shape): each motif in the 4 palettes at 16:9 and 9:16, t = 0.5,
//     labelled. Written to <dir>/<group>.jpg (arc) or <dir>/<group>-<frame>.jpg; dir defaults to .library/ in the skill.
// Exit codes: 0 ok; 1 bad input (unknown group or frame, no Chrome).
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { stageFor, SHAPES } from "./geometry.mjs";
import { PALETTES } from "./palettes.mjs";
import { loadMotifs, motifFiles, MOTIF_DIR } from "./motifs.mjs";
import { openStage } from "./render.mjs";
import { layoutBox } from "./layouts.mjs";

export { loadMotifs, motifFiles, MOTIF_DIR };

const HERE = import.meta.dirname;
export const SKILL_DIR = join(HERE, "..");
export const LIBRARY_JSON = join(SKILL_DIR, "assets", "library.json");
export const SHEET_DIR = join(SKILL_DIR, ".library");
export const SHEET_FORMATS = ["16:9", "9:16"];
export const SHEET_T = 0.5;
const TILE_H = { "16:9": 225, "9:16": 320 }; // sheet tile heights in px

/** The library index: one entry per motif, sorted by group then id. */
export function libraryIndex(defs = loadMotifs().list()) {
  return [...defs] // a plain array of this realm (the motifs live in a vm sandbox)
    .map(({ id, group, tags, mood, tone }) => ({ id, group, tags: [...tags], mood, tone }))
    .sort((a, b) => a.group.localeCompare(b.group) || a.id.localeCompare(b.id));
}

export const indexText = (entries = libraryIndex()) => `[\n${entries.map((e) => `  ${JSON.stringify(e)}`).join(",\n")}\n]\n`;

export function writeIndex() {
  const entries = libraryIndex();
  writeFileSync(LIBRARY_JSON, indexText(entries));
  return entries;
}

export const readLibrary = () => JSON.parse(readFileSync(LIBRARY_JSON, "utf8"));

/**
 * Draw one motif on the stage page and capture it. session: an open stage page (render.mjs
 * openStage). Returns the image bytes (png or jpeg), scaled by `scale`.
 */
export async function renderMotif(session, { id, palette = "chalk", format = "16:9", frame = "arc", t = SHEET_T, seed = 1, grain = true, type = "png", scale = 1 }) {
  const st = stageFor(format, frame);
  const pal = PALETTES[palette];
  await session.send("Emulation.setDeviceMetricsOverride", { width: st.W, height: st.H, deviceScaleFactor: 1, mobile: false });
  const F = 100;
  const layout = frame === "porthole" ? "porthole" : "line";
  const setup = {
    W: st.W, H: st.H, pal, grain,
    sections: [{ name: "body", startFrame: 0, endFrame: F, shotIdx: [0], layout }],
    layoutBoxes: { body: layoutBox(format, layout, frame) },
    shots: [{ i: 0, startFrame: 0, endFrame: F, kind: "hold" }],
    sources: [{ kind: "motif", id, seed, edge: null, r: 0 }],
  };
  await session.evaluate(`setup(${JSON.stringify(setup)})`);
  await session.evaluate(`frame(${Math.round(t * F)})`);
  const shot = await session.send("Page.captureScreenshot", { format: type, ...(type === "jpeg" ? { quality: 90 } : {}), clip: { x: 0, y: 0, width: st.W, height: st.H, scale } });
  return Buffer.from(shot.data, "base64");
}

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");

/** Draw the review sheet(s) for one group. Returns the paths written. */
export async function sheet(group, { frames = ["arc"], out = SHEET_DIR, seed = 1 } = {}) {
  const defs = loadMotifs().list().filter((d) => d.group === group).sort((a, b) => a.id.localeCompare(b.id));
  if (!defs.length) throw new Error(`no motifs in group "${group}"`);
  mkdirSync(out, { recursive: true });
  const work = mkdtempSync(join(tmpdir(), "bcpm-library-"));
  const page = await openStage(join(work, "chrome"), 1920, 1080);
  const written = [];
  try {
    for (const frame of frames) {
      const rows = [];
      for (const d of defs) {
        const tiles = [];
        for (const format of SHEET_FORMATS) for (const palette of Object.keys(PALETTES)) {
          const st = stageFor(format, frame);
          const scale = TILE_H[format] / st.H;
          const file = join(work, `${d.id}-${palette}-${format.replace(":", "x")}.jpg`);
          writeFileSync(file, await renderMotif(page.session, { id: d.id, palette, format, frame, seed, type: "jpeg", scale }));
          tiles.push(`<figure><img src="${pathToFileURL(file).href}" width="${Math.round(st.W * scale)}" height="${TILE_H[format]}"><figcaption>${esc(d.id)} · ${palette} · ${format}</figcaption></figure>`);
        }
        rows.push(`<section><h2>${esc(d.id)} <small>${esc(frame)} · ${d.tone} · ${d.mood} · ${esc(d.tags.join(", "))}</small></h2><div>${tiles.join("")}</div></section>`);
      }
      const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:24px;background:#fff;font:15px/1.3 -apple-system,Helvetica,sans-serif;color:#222;width:max-content}
h1{font-size:22px;margin:0 0 16px}h2{font-size:17px;margin:0 0 6px}small{font-weight:400;color:#777}
section{margin:0 0 18px}div{display:flex;gap:10px;align-items:flex-start}
figure{margin:0}img{display:block;outline:1px solid #ddd}figcaption{font-size:12px;color:#555;margin-top:3px}
</style><h1>${esc(group)} · ${esc(frame)} · t = ${SHEET_T}</h1>${rows.join("")}`;
      const htmlFile = join(work, `sheet-${frame}.html`);
      writeFileSync(htmlFile, html);
      const s = page.session;
      await s.send("Emulation.setDeviceMetricsOverride", { width: 800, height: 600, deviceScaleFactor: 1, mobile: false });
      const loaded = new Promise((r) => { const off = s.on("Page.loadEventFired", () => { off(); r(); }); });
      await s.send("Page.navigate", { url: pathToFileURL(htmlFile).href });
      await loaded;
      const size = await s.evaluate("({ w: document.body.scrollWidth, h: document.body.scrollHeight })");
      await s.send("Emulation.setDeviceMetricsOverride", { width: size.w, height: size.h, deviceScaleFactor: 1, mobile: false });
      const shot = await s.send("Page.captureScreenshot", { format: "jpeg", quality: 88, captureBeyondViewport: true, clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 } });
      const path = join(out, frame === "arc" ? `${group}.jpg` : `${group}-${frame}.jpg`);
      writeFileSync(path, Buffer.from(shot.data, "base64"));
      written.push(path);
      // back to the stage for the next frame shape
      const back = new Promise((r) => { const off = s.on("Page.loadEventFired", () => { off(); r(); }); });
      await s.send("Page.navigate", { url: pathToFileURL(join(HERE, "stage.html")).href });
      await back;
    }
  } finally {
    page.close();
    rmSync(work, { recursive: true, force: true });
  }
  return written;
}

const USAGE = "usage: node scripts/library.mjs index | sheet <group|all> [--frame arc|porthole|horizon|all] [--out dir]";

async function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === "index") {
    const entries = writeIndex();
    console.log(`${LIBRARY_JSON}: ${entries.length} motifs`);
    return 0;
  }
  if (cmd === "sheet") {
    let target = null, frame = "arc", out = SHEET_DIR;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "--frame") frame = rest[++i];
      else if (rest[i] === "--out") {
        const v = rest[++i];
        if (!v || v.startsWith("--")) { console.error(`error: --out needs a folder. ${USAGE}`); return 1; }
        out = resolve(v);
      }
      else if (!target) target = rest[i];
      else { console.error(USAGE); return 1; }
    }
    const groups = motifFiles().slice(1).map((f) => f.replace(/\.js$/, "")); // one file per group
    if (!target || (target !== "all" && !groups.includes(target))) {
      console.error(`error: ${target ? `no group "${target}"` : "name a group"}; groups: ${groups.join(", ")}, or all`);
      return 1;
    }
    if (frame !== "all" && !SHAPES.includes(frame)) {
      console.error(`error: --frame must be one of ${SHAPES.join(", ")} or all`);
      return 1;
    }
    const frames = frame === "all" ? SHAPES : [frame];
    const drawn = new Set(loadMotifs().list().map((d) => d.group));
    for (const g of target === "all" ? groups.filter((x) => drawn.has(x)) : [target]) for (const p of await sheet(g, { frames, out })) console.log(p);
    return 0;
  }
  console.error(USAGE);
  return 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (e) {
    console.error(`error: ${e.message}`);
    process.exitCode = 1;
  }
}
