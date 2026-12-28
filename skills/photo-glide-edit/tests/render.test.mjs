// node --test tests/render.test.mjs  (needs Chrome and FFmpeg; skipped without them)
// Renders a draft film from 8 synthetic photos and reads the report back.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findChrome } from "../scripts/chrome.mjs";

const here = dirname(fileURLToPath(import.meta.url)), render = join(here, "..", "scripts", "render.mjs");
const ready = !!findChrome() && spawnSync("ffmpeg", ["-version"]).status === 0;

function photos(dir, n) {
  mkdirSync(dir, { recursive: true });
  // non-repeating test images (fractal zooms, noise under a gradient), large enough to glide without enlarging
  for (let i = 0; i < n; i++) {
    const size = i % 3 === 2 ? "2400x3600" : "3600x2400";
    const src = i % 2 ? `mandelbrot=size=${size}:start_scale=${0.5 + i * 0.4}` : `gradients=size=${size}:seed=${i + 1},noise=alls=40:allf=t`;
    spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", src, "-frames:v", "1", join(dir, `${String(i + 1).padStart(2, "0")}.jpg`)]);
  }
}

test("a draft film renders, with poster, sheet, edit.json and a report", { skip: !ready && "needs Chrome and FFmpeg", timeout: 600000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "pge-render-"));
  try {
    photos(join(dir, "p"), 8);
    writeFileSync(join(dir, "glide.json"), JSON.stringify({ name: "t", photos: "p", format: "16:9", caption: "A test day", order: "story" }));
    const r = spawnSync("node", [render, join(dir, "glide.json"), "--out", join(dir, "out"), "--draft"], { encoding: "utf8" });
    assert.ok([0, 3].includes(r.status), r.stderr + r.stdout);
    for (const f of ["t-16x9-draft.mp4", "t-16x9-draft-poster.jpg", "t-16x9-draft-sheet.jpg", "edit.json", "quality-report.md"]) assert.ok(existsSync(join(dir, "out", f)), f);
    const e = JSON.parse(readFileSync(join(dir, "out", "edit.json"), "utf8"));
    assert.equal(e.photos.length, 8);
    // 8 photos: one per beat, never repeated
    assert.equal(new Set(e.photos.map((p) => p.file)).size, 8);
    // portrait photos glide vertically in the 16:9 film
    for (const p of e.photos) assert.deepEqual(p.dir, p.h > p.w ? [0, -1] : [1, 0]);
    const rep = readFileSync(join(dir, "out", "quality-report.md"), "utf8");
    assert.match(rep, /\| motion \| (pass|warn) \|/);
    assert.ok(!rep.includes(dir), "the report has no absolute paths");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a bad spec exits 1 and lists every problem", { skip: !ready && "needs Chrome and FFmpeg" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "pge-bad-"));
  try {
    photos(join(dir, "p"), 3);
    writeFileSync(join(dir, "glide.json"), JSON.stringify({ photos: "p", variant: "spin" }));
    const r = spawnSync("node", [render, join(dir, "glide.json")], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /needs 8 to 60/); assert.match(r.stderr, /variant "spin"/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
