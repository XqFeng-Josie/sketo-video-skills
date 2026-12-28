// End-to-end exit codes of render.mjs --check on a tiny generated video (needs FFmpeg and Chrome).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";

const RENDER = new URL("../scripts/render.mjs", import.meta.url).pathname;
const ok = spawnSync("ffmpeg", ["-version"]).status === 0 && findChrome();

function fixtureDir(w, h, src = "testsrc2") {
  const d = mkdtempSync(join(tmpdir(), "vsc-test-"));
  spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", src === "testsrc2" ? `testsrc2=size=${w}x${h}:rate=30:duration=3` : `color=c=0x334455:size=${w}x${h}:rate=30:duration=3`, "-f", "lavfi", "-i", "sine=frequency=440:duration=3", "-shortest", "-pix_fmt", "yuv420p", join(d, "clip.mp4")]);
  return d;
}
const runSpec = (d, spec, extra = []) => { writeFileSync(join(d, "captions.json"), JSON.stringify(spec)); return spawnSync("node", [RENDER, join(d, "captions.json"), "--check", ...extra], { encoding: "utf8" }); };

test("exit 1 lists every input problem (no people answer, missing text)", { skip: !ok }, () => {
  const d = fixtureDir(720, 1280);
  const r = runSpec(d, { video: "clip.mp4", captions: [{ type: "pop", at: 1 }] });
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /people/); assert.match(r.stderr, /needs "text"/);
  rmSync(d, { recursive: true, force: true });
});
test("exit 3 for a low-resolution source unless the user accepted it", { skip: !ok }, () => {
  const d = fixtureDir(320, 568, "plain");
  const spec = { video: "clip.mp4", people: "none", captions: [{ type: "pop", at: 0.5, text: "今日份快乐" }] };
  const r = runSpec(d, spec);
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /low resolution/);
  const r2 = runSpec(d, { ...spec, allowLowRes: true });
  assert.equal(r2.status, 0, r2.stderr);
  rmSync(d, { recursive: true, force: true });
});
test("exit 3 names a caption placed under the platform buttons", { skip: !ok }, () => {
  const d = fixtureDir(720, 1280);
  const r = runSpec(d, { video: "clip.mp4", people: "none", captions: [{ type: "pop", at: 0.5, text: "今日份快乐", x: 0.85, y: 0.92 }] });
  assert.equal(r.status, 3, r.stderr);
  assert.match(r.stderr, /safe area \(9:16\): pop "今日份快乐"/);
  rmSync(d, { recursive: true, force: true });
});

test("a landscape clip checks clean as 16:9 plus a 9:16 band version", { skip: !ok }, () => {
  const d = fixtureDir(1280, 720, "plain");
  const r = runSpec(d, { video: "clip.mp4", people: "none", formats: ["source", "9:16"], captions: [{ type: "pop", at: 0.5, text: "今日份快乐", x: 0.5, y: 0.72 }, { type: "marks", at: 1.5, x: 0.5, y: 0.35 }] });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /checks passed for 16:9, 9:16/);
  rmSync(d, { recursive: true, force: true });
});
