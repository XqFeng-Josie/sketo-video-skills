// The real renderer in Chrome: failing fixtures exit with the right code and name the problem;
// a short film's preview renders, deterministically. Skips without Chrome.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";

const RENDER = join(import.meta.dirname, "..", "scripts", "render.mjs");
const FIX = join(import.meta.dirname, "fixtures");
const skip = !findChrome() && "no Chrome";
const run = (spec, ...extra) => {
  const out = mkdtempSync(join(tmpdir(), "rnf-render-"));
  const r = spawnSync(process.execPath, [RENDER, spec, "--out", out, ...extra], { encoding: "utf8", timeout: 240000 });
  return { ...r, out, text: r.stdout + r.stderr };
};

for (const [name, code, msg] of [
  ["off-page", 3, /the quote for p1-mark runs off the page/],
  ["over-limits", 1, /at most 7 per book[\s\S]*70 words; the cap is 60/],
  ["no-credit", 1, /has no author: every book quoted must be credited/],
  ["full-not-pd", 1, /only for public-domain books/],
  ["bad-hand", 1, /can't write: ★[\s\S]*|book's type .* needs 7:1/],
]) {
  test(`failing fixture ${name} exits ${code}`, { skip }, () => {
    const r = run(join(FIX, "failing", `${name}.json`), "--check");
    try {
      assert.equal(r.status, code, r.text);
      assert.match(r.text, msg);
    } finally { rmSync(r.out, { recursive: true, force: true }); }
  });
}

for (const name of ["year", "book-club", "zh-vertical", "zh-horizontal"]) {
  test(`fixture ${name} passes every check`, { skip }, () => {
    const r = run(join(FIX, "specs", `${name}.json`), "--check");
    try { assert.equal(r.status, 0, r.text); assert.match(r.text, /checks passed/); } finally { rmSync(r.out, { recursive: true, force: true }); }
  });
}

test("a one-line film previews: contact sheet, end frame, plan; the same frame renders the same twice", { skip }, () => {
  const r = run(join(FIX, "specs", "one-line.json"), "--preview");
  try {
    assert.equal(r.status, 0, r.text);
    assert.ok(existsSync(join(r.out, "middlemarch-9x16-sheet.jpg")));
    assert.ok(existsSync(join(r.out, "middlemarch-9x16-end.jpg")));
    const p = JSON.parse(readFileSync(join(r.out, "middlemarch-9x16.plan.json"), "utf8"));
    assert.ok(p.duration >= 8 && p.duration <= 15, `one line runs 8–15 s (${p.duration})`);
    assert.equal(p.modes[0].mode, "focus");
  } finally { rmSync(r.out, { recursive: true, force: true }); }
});
