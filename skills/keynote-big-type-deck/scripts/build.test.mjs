import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = fileURLToPath(new URL("./build.mjs", import.meta.url));
const DECK = {
  title: "Stop sharing prompts. Share recipes.",
  mark: "sketo",
  slides: [
    { layout: "title", text: "Stop sharing prompts.\n~Share~ *recipes.*", byline: "Maya Chen", notes: "Morning." },
    { layout: "statement", ground: "paper", text: "A recipe ships the whole {kitchen.}", notes: "Kitchen." },
    { layout: "stack", items: ["Pass.", "Warn.", "Block."], tag: "Block never publishes", note: "No override.", notes: "Three." },
    { layout: "closing", big: "sketo", text: "~Then~ {share it back.}", notes: "Thanks." },
  ],
};
// sha256 of deck.html for DECK (and with accent #C2410C) as built before custom palettes existed.
const BASELINE = {
  none: "6df1132534a3f3482dbbc075d1b7395f7896e13ccb983d5eba5db4353ae78062",
  accent: "545b14064de0fe5795947ec54f03c0fb541ca2edddbde4624d729fa2a2039722",
};

function build(deck) {
  const dir = mkdtempSync(join(tmpdir(), "keynote-test-"));
  writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
  const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
  let html = null;
  try { html = readFileSync(join(dir, "out", "deck.html"), "utf8"); } catch { /* no output */ }
  rmSync(dir, { recursive: true, force: true });
  return { ...r, html };
}
const sha = (s) => createHash("sha256").update(s).digest("hex");

test("decks without a custom palette build byte-for-byte as before", () => {
  assert.equal(sha(build(DECK).html), BASELINE.none);
  assert.equal(sha(build({ ...DECK, accent: "#C2410C" }).html), BASELINE.accent);
});

test("a custom palette builds and sets its colours", () => {
  const r = build({ ...DECK, palette: { bg: "#10202B", ink: "#EAF2F0", accent: "#F2B544" } });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.html, /--night: #10202b; --chalk: #eaf2f0;/);
  assert.match(r.html, /--accent-on-dark: #f2b544;/);
});

test("a bad palette fails with exit 1 and names the problem", () => {
  const r = build({ ...DECK, palette: { bg: "#FFFFFF", ink: "#BBBBBB", tint: "#000000" } });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /unknown key "tint"/);
  const low = build({ ...DECK, palette: { bg: "#FFFFFF", ink: "#BBBBBB" } });
  assert.equal(low.status, 1);
  assert.match(low.stderr, /contrast 1\.92:1/);
});

test("warnings go to stderr and the build still succeeds", () => {
  const r = build({ ...DECK, palette: { bg: "#FFFFFF", ink: "#111111", accent: "#FFE066" } });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /warning: palette\.accent/);
});
