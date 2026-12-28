// End to end in Chrome (skipped without it): spec.mjs -> render.mjs --stills on the fixture repo.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome } from "../chrome.mjs";

const script = (f) => fileURLToPath(new URL(`../${f}`, import.meta.url));
const fixture = (f) => fileURLToPath(new URL(`fixtures/${f}`, import.meta.url));
const skip = !findChrome() ? "Chrome not found" : false;

test("stills render for both formats, every number has a source, and an open identity pair stops it", { skip, timeout: 240000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "rhf-render-"));
  try {
    for (const f of ["quillmark.history.json", "quillmark.stars.json"]) copyFileSync(fixture(f), join(dir, f));
    const sp = spawnSync(process.execPath, [script("spec.mjs"), "quillmark.history.json", "--stars", "quillmark.stars.json", "--palette", "terracotta", "--out", "film.json"], { cwd: dir, encoding: "utf8" });
    assert.equal(sp.status, 0, sp.stderr);
    assert.match(sp.stdout, /Possibly the same person/);
    const stop = spawnSync(process.execPath, [script("render.mjs"), "film.json", "--stills"], { cwd: dir, encoding: "utf8" });
    assert.equal(stop.status, 3);
    assert.match(stop.stderr, /identities/);
    const spec = JSON.parse(readFileSync(join(dir, "film.json"), "utf8"));
    spec.aliases = { adal: "Ada Lindqvist" };
    writeFileSync(join(dir, "film.json"), JSON.stringify(spec));
    const r = spawnSync(process.execPath, [script("render.mjs"), "film.json", "--stills"], { cwd: dir, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr + r.stdout);
    assert.equal(readdirSync(join(dir, "stills-16x9")).length, spec.scenes.length);
    assert.equal(readdirSync(join(dir, "stills-9x16")).length, spec.scenes.length);
    const rep = JSON.parse(readFileSync(join(dir, "render.json"), "utf8"));
    assert.ok(rep.numbers.length > 20);
    assert.ok(rep.numbers.every((n) => n.src));
    assert.deepEqual(rep.checks.errors, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
