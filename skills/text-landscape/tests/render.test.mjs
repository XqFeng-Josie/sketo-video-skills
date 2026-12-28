// End to end with Chrome (skipped without Chrome or FFmpeg): previews of each template on the composed bed, and
// a spec with problems. Previews paint the poster and contact sheet and run every check except loudness/file.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { findChrome } from "../scripts/chrome.mjs";

const here = dirname(fileURLToPath(import.meta.url)), render = join(here, "../scripts/render.mjs");
const skip = (!findChrome() || spawnSync("ffmpeg", ["-version"]).status !== 0) && "no Chrome or FFmpeg";
const run = (f) => { const out = mkdtempSync(join(tmpdir(), "tl-test-")); const r = spawnSync("node", [render, join(here, "fixtures", f), "--out", out, "--preview"], { encoding: "utf8", timeout: 240000 }); return { ...r, out }; };

for (const [f, fmt, extra] of [["carry.json", "9x16", ["stairs"]], ["letgo-zh.json", "4x5", []], ["bridge-zh.json", "9x16", ["bridge"]], ["bridge-en.json", "9x16", ["bridge", "words"]]]) {
  test(`preview ${f}: poster, sheet, resolved spec and a passing report`, { skip, timeout: 240000 }, () => {
    const r = run(f);
    try {
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const name = JSON.parse(readFileSync(join(here, "fixtures", f), "utf8")).name;
      for (const x of [`${name}-${fmt}-poster.png`, `${name}-${fmt}-poster.jpg`, `${name}-${fmt}-sheet.jpg`, `${name}.resolved.json`, "landscape.json", "quality-report.md"]) assert.ok(existsSync(join(r.out, x)), x);
      const rep = JSON.parse(readFileSync(join(r.out, "quality-report.json"), "utf8")), ids = rep.checks.map((c) => c.id);
      for (const k of ["setting", "footing", "limbs", "poster", "kept", "contrast", "story", "beats", ...extra.filter((e) => e !== "stairs")]) assert.ok(ids.includes(k), k);
      assert.ok(rep.checks.every((c) => c.ok), JSON.stringify(rep.checks.filter((c) => !c.ok)));
      const res = JSON.parse(readFileSync(join(r.out, `${name}.resolved.json`), "utf8"));
      assert.ok(res.phases.some((p) => p.phase === "reveal") && res.phases.some((p) => p.phase === "approach"));
    } finally { rmSync(r.out, { recursive: true, force: true }); }
  });
}

test("a spec with problems stops with exit 1 and lists them", { skip, timeout: 60000 }, () => {
  const r = run("bad.json");
  try { assert.equal(r.status, 1, r.stdout + r.stderr); assert.match(r.stderr, /needs 35/); assert.match(r.stderr, /key/); }
  finally { rmSync(r.out, { recursive: true, force: true }); }
});
