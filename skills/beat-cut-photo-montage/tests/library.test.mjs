import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { stageFor, SHAPES } from "../scripts/geometry.mjs";
import { PALETTES } from "../scripts/palettes.mjs";
import { loadMotifs, motifFiles, libraryIndex, readLibrary, renderMotif, indexText, LIBRARY_JSON } from "../scripts/library.mjs";
import { openStage } from "../scripts/render.mjs";
import { FALLBACK_MOTIFS } from "../scripts/rhythm.mjs";
import { validate } from "../scripts/spec.mjs";
import { decodePng } from "../scripts/sketo-lint/png.mjs";
import { hexToOklch, pixelOklch } from "../scripts/sketo-lint/color.mjs";

const skip = findChrome() ? false : "Chrome not found";
const GROUPS = ["nature", "food", "city", "work", "music", "sport", "learning", "celebration"];
const HERE = import.meta.dirname;

test("every motif has a valid def and unique id", () => {
  const defs = loadMotifs().list(); // add() throws on a bad def or a repeated id
  const ids = defs.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of FALLBACK_MOTIFS) assert.ok(ids.includes(id), `fallback ${id} is drawn`);
  for (const d of defs) {
    assert.match(d.id, /^[a-z][a-z0-9-]*$/);
    assert.ok(d.tags.length >= 3, `${d.id} has tags`);
    assert.ok(["calm", "bright", "warm", "bold"].includes(d.mood));
    assert.ok(["light", "dark"].includes(d.tone));
  }
});

test("a bad def or a repeated id is refused", () => {
  const M = loadMotifs();
  assert.throws(() => M.add({ id: "moon", group: "nature", tags: ["x"], mood: "calm", tone: "light", draw: () => "" }), /registered twice/);
  assert.throws(() => M.add({ id: "Bad id", group: "nature", tags: ["x"], mood: "loud", tone: "light", draw: () => "" }), /bad id, mood/);
});

test("every motif belongs to one of the 8 groups, in its own group file", () => {
  assert.deepEqual(motifFiles().slice(1).map((f) => f.replace(/\.js$/, "")).sort(), [...GROUPS].sort());
  for (const f of motifFiles().slice(1)) {
    const group = f.replace(/\.js$/, "");
    const src = readFileSync(join(HERE, "../scripts/motifs", f), "utf8");
    for (const [, g] of src.matchAll(/group: "([^"]+)"/g)) assert.equal(g, group, `motifs/${f} registers a motif in group "${g}"`);
  }
});

test("library meets the shipping floor (≥ 36 motifs, ≥ 4 per group, the 5 fallbacks)", () => {
  const defs = loadMotifs().list();
  assert.ok(defs.length >= 36, `${defs.length} motifs, need 36`);
  for (const g of GROUPS) { const n = defs.filter((d) => d.group === g).length; assert.ok(n >= 4, `group ${g} has ${n} motifs, needs 4`); }
  for (const id of FALLBACK_MOTIFS) assert.ok(defs.some((d) => d.id === id), `fallback ${id}`);
});

test("library.json matches the motifs", () => {
  assert.deepEqual(readLibrary(), libraryIndex());
  assert.equal(readFileSync(LIBRARY_JSON, "utf8"), indexText(), "library.json is written by `node scripts/library.mjs index`");
});

test("stage.html loads every motif file", () => {
  const html = readFileSync(join(HERE, "../scripts/stage.html"), "utf8");
  for (const f of motifFiles()) assert.ok(html.includes(`<script src="motifs/${f}"></script>`), `stage.html loads motifs/${f}`);
});

test("a motif id not in the library is an input error naming the nearest ids", () => {
  const r = validate({ shots: [{ motif: "mooon" }] });
  const e = r.errors.find((x) => /mooon/.test(x));
  assert.ok(e, r.errors.join("\n"));
  assert.match(e, /shots\[0\]\.motif "mooon" is not in the library.*Nearest: moon\b/);
  assert.deepEqual(validate({ shots: [{ motif: "globe" }] }).errors, []);
});

test("draw() stays within the style: role fills only, no gradients, shadow blur at most 6 px", () => {
  const M = loadMotifs();
  for (const d of M.list()) for (const [name, pal] of Object.entries(PALETTES)) for (const shape of SHAPES) for (const format of ["16:9", "9:16"]) {
    const st = stageFor(format, shape);
    const box = shape === "porthole" ? { x: st.cx - st.R, y: st.crestY, w: 2 * st.R, h: 2 * st.R } : { x: 0, y: st.crestY, w: st.W, h: st.H - st.crestY };
    const svg = d.draw({ stage: { ...st, R: shape === "horizon" ? null : st.R, box }, pal, seed: 3, t: 0.5 });
    const where = `${d.id} ${name} ${shape} ${format}`;
    assert.doesNotMatch(svg, /Gradient|NaN|undefined|Infinity/, where);
    const roles = new Set(["ground", "ink", "shade", "mid", "accent"].map((r) => pal[r].toLowerCase()));
    for (const [, c] of svg.matchAll(/(?:fill|stroke|flood-color)="(#[0-9a-fA-F]{6})"/g)) assert.ok(roles.has(c.toLowerCase()), `${where}: ${c} is not a palette role`);
    for (const [, b] of svg.matchAll(/stdDeviation="([\d.]+)"/g)) assert.ok(+b <= 6, `${where}: blur ${b}`);
    for (const [, o] of svg.matchAll(/flood-opacity="([\d.]+)"/g)) assert.equal(+o, pal.dark ? 0.5 : 0.18, `${where}: shadow opacity`);
    // the shadow filter must be in the markup and used (k.defs plus k.layer / k.group / k.cut)
    assert.match(svg, /<filter /, `${where}: no shadow filter (return k.defs + ...)`);
    assert.match(svg, /filter="url\(#/, `${where}: no layer uses the shadow`);
  }
});

// Every bit of motion goes through k.idle, which clamps it to 2% of H. With the idle budget set to 0,
// t must change nothing: a motif that moves by reading t itself (as the sea's swell once did, about
// 3-5% of H at 16:9) draws a different frame at t = 0 or 1 than at 0.5. A pixel diff can't make this
// call: block matching on the renders mistook legitimate rotation and periodic stripes (wheel, coin,
// pool) for 3-7% moves and could not tell the old sea from them.
test("idle motion only through k.idle (≤ 2% of H): with the budget at 0, t = 0 and 1 draw what t = 0.5 does", () => {
  const M = loadMotifs(); // a fresh sandbox: setting its budget touches no other test
  M.STYLE.idle = 0;
  for (const d of M.list()) for (const [name, pal] of Object.entries(PALETTES)) for (const shape of SHAPES) for (const format of ["16:9", "9:16"]) {
    const st = stageFor(format, shape);
    const box = shape === "porthole" ? { x: st.cx - st.R, y: st.crestY, w: 2 * st.R, h: 2 * st.R } : { x: 0, y: st.crestY, w: st.W, h: st.H - st.crestY };
    const at = (t) => d.draw({ stage: { ...st, R: shape === "horizon" ? null : st.R, box }, pal, seed: 3, t });
    const rest = at(0.5);
    for (const t of [0, 1]) assert.ok(at(t) === rest, `${d.id} ${name} ${shape} ${format}: moves at t = ${t} outside k.idle`);
  }
});

const cols = (st) => {
  const x0 = st.shape === "porthole" ? st.cx - 0.8 * st.R : 0.05 * st.W, x1 = st.shape === "porthole" ? st.cx + 0.8 * st.R : 0.95 * st.W;
  return Array.from({ length: 9 }, (_, i) => Math.round(x0 + ((x1 - x0) * i) / 8));
};
const rgbAt = (img, x, y) => { const i = (y * img.width + x) * 4; return [img.data[i], img.data[i + 1], img.data[i + 2]]; };
const hexRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

test("each motif's top edge is on the stage edge", { skip, timeout: 120_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-lib-edge-"));
  const page = await openStage(join(work, "chrome"), 1920, 1080);
  try {
    const st = stageFor("16:9", "arc");
    const g = hexRgb(PALETTES.chalk.ground);
    for (const d of loadMotifs().list()) {
      const img = decodePng(await renderMotif(page.session, { id: d.id, palette: "chalk", format: "16:9", frame: "arc", grain: false }));
      for (const x of cols(st)) {
        const e = st.edgeAt(x);
        let y = Math.floor(e - 10);
        while (y < st.H && rgbAt(img, x, y).every((v, i) => Math.abs(v - g[i]) <= 6)) y++;
        assert.ok(Math.abs(y - e) <= 3, `${d.id}: first non-ground pixel at x=${x} is row ${y}, edge at ${e.toFixed(1)}`);
      }
    }
  } finally {
    page.close();
    rmSync(work, { recursive: true, force: true });
  }
});

// ~4 min alone in the full suite (every file runs at once): the timeout leaves room for a busier machine.
test("the band under the line differs from the ground by ΔL ≥ 8 in every palette and shape; tone is honest", { skip, timeout: 900_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-lib-dl-"));
  const page = await openStage(join(work, "chrome"), 1920, 1080);
  try {
    for (const d of loadMotifs().list()) for (const [name, pal] of Object.entries(PALETTES)) for (const shape of SHAPES) {
      const st = stageFor("16:9", shape);
      const img = decodePng(await renderMotif(page.session, { id: d.id, palette: name, format: "16:9", frame: shape, grain: false }));
      const groundL = hexToOklch(pal.ground)[0] * 100;
      // the strip 4 px to 4% of H under the line, at 9 columns
      let sum = 0, n = 0;
      for (const x of cols(st)) for (let y = Math.ceil(st.edgeAt(x)) + 4; y < st.edgeAt(x) + 0.04 * st.H; y++) { sum += pixelOklch(...rgbAt(img, x, y))[0] * 100; n++; }
      const dL = Math.abs(sum / n - groundL);
      assert.ok(dL >= 8, `${d.id} ${name} ${shape}: ΔL ${dL.toFixed(1)} under the line`);
      if (name === "chalk" && shape === "arc") {
        // tone: the mass under the line in chalk, light when its mean L is 74 or more (see motifs/index.js)
        let s2 = 0, n2 = 0;
        for (let y = st.crestY + 2; y < st.H; y += 6) for (let x = 0; x < st.W; x += 6) if (y > st.edgeAt(x) + 2) { s2 += pixelOklch(...rgbAt(img, x, y))[0] * 100; n2++; }
        const L = s2 / n2;
        assert.equal(d.tone, L >= 74 ? "light" : "dark", `${d.id}: mean L under the line is ${L.toFixed(1)}`);
      }
    }
  } finally {
    page.close();
    rmSync(work, { recursive: true, force: true });
  }
});

test("library.mjs sheet --out writes the sheet to the given folder; --out needs a value", { skip, timeout: 600_000 }, async () => {
  const { spawnSync } = await import("node:child_process");
  const { existsSync } = await import("node:fs");
  const cli = join(HERE, "..", "scripts", "library.mjs");
  const out = mkdtempSync(join(tmpdir(), "bcpm-sheet-out-"));
  try {
    const r = spawnSync(process.execPath, [cli, "sheet", "nature", "--out", out], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(existsSync(join(out, "nature.jpg")), r.stdout);
    const bad = spawnSync(process.execPath, [cli, "sheet", "nature", "--out"], { encoding: "utf8" });
    assert.equal(bad.status, 1);
    assert.match(bad.stderr, /--out needs a folder/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
