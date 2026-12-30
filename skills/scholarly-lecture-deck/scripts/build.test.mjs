import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = join(dirname(fileURLToPath(import.meta.url)), "build.mjs");

const DECK = {
  title: "Static risk scanning for agent skills",
  speaker: "Sketo team",
  references: [{ id: "b10", type: "article", author: "Bessey, Al", title: "A few billion lines of code later", journal: "CACM", year: "2010" }],
  slides: [
    { layout: "title", title: "Static risk scanning", abstract: "A scanner reads every skill." },
    { layout: "section", name: "The rule", title: "The verdict is a maximum" },
    { layout: "equation", title: "The verdict is the worst finding", equations: [{ tex: "\\lambda(P)=\\max F(P)", id: "v" }], where: "{eq:v} has no weights [@b10]." },
    { layout: "table", title: "Most packages pass", columns: ["Level", "Share"], rows: [["pass", "81%"], ["warn", "16%"]], caption: "Verdicts.", highlight: 1 },
    { layout: "theorem", kind: "theorem", title: "Adding files only makes it worse", statement: "If $P \\subseteq Q$ then $\\lambda(P) \\le \\lambda(Q)$." },
    { layout: "references" },
    { layout: "closing", title: "Questions?" },
  ],
};

function build(deck) {
  const dir = mkdtempSync(join(tmpdir(), "scholarly-"));
  writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
  const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
  let html = null;
  try { html = readFileSync(join(dir, "out", "deck.html"), "utf8"); } catch {}
  rmSync(dir, { recursive: true, force: true });
  return { code: r.status, stderr: r.stderr, html };
}
// Embedded fonts depend on whether pyftsubset is installed, so the snapshot hashes the page without them.
const hash = (html) => createHash("sha256").update(html.replace(/base64,[A-Za-z0-9+/=]+/g, "base64,")).digest("hex");

// Hashes of the pages built by the version before custom palettes existed.
const BEFORE = {
  default: "ce3b74fe302c82aac8f1b45a2baadca7da8d35a9719c37c199d12542c2fb0bc4",
  accent: "38270cab07592819e39eb0d197b8af223ff5746a9c58fbbdc2006b2c4d696dbf",
  white: "2d2cbdfc2cf2f5cb823573f39cbf9cd403808e9b03884691f830dcf176ca1fcb",
};

test("decks without a palette build exactly as before", () => {
  assert.equal(hash(build(DECK).html), BEFORE.default);
  assert.equal(hash(build({ ...DECK, accent: "#8A2B1F" }).html), BEFORE.accent);
  assert.equal(hash(build({ ...DECK, paper: "white" }).html), BEFORE.white);
});

test("a custom palette builds and paints the page in its colours", () => {
  const r = build({ ...DECK, palette: { bg: "#EEF1EC", ink: "#17221C", accent: "#2C6A49" } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.html, /--paper: #eef1ec; --paper-2: #[0-9a-f]{6}; --ink: #17221c;/);
  assert.match(r.html, /--accent: #2c6a49;/);
  assert.doesNotMatch(r.html, /#fbf8ef|#16130f/);
});

test("a dark palette builds without the paper grain", () => {
  const r = build({ ...DECK, palette: { bg: "#171513", ink: "#EFE8DC", accent: "#E8775F" } });
  assert.equal(r.code, 0, r.stderr);
  assert.doesNotMatch(r.html, /feTurbulence/);
});

test("bad palettes stop the build with exit 1 and a clear message", () => {
  const low = build({ ...DECK, palette: { bg: "#ffffff", ink: "#aaaaaa" } });
  assert.equal(low.code, 1);
  assert.match(low.stderr, /contrast 2\.32:1; text needs at least 4\.5:1/);
  const unk = build({ ...DECK, palette: { bg: "#ffffff", ink: "#111111", paperish: "#eeeeee" } });
  assert.equal(unk.code, 1);
  assert.match(unk.stderr, /unknown key "paperish"/);
});
