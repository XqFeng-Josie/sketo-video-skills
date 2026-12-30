import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { findChrome } from "./chrome.mjs";

const BUILD = join(dirname(fileURLToPath(import.meta.url)), "build.mjs");
const chrome = findChrome();
const DECK = {
  title: "Tidepool · Seed 2026",
  footer: "Confidential",
  slides: [
    { layout: "title", kicker: "Seed round, 2026", title: "Water data for every building", subtitle: "Find leaks before the bill does." },
    { layout: "bars", title: "Revenue doubled every quarter", unit: "$", data: [{ label: "Q1", value: 12000 }, { label: "Q2", value: 25000 }, { label: "Q3", value: 51000 }] },
    { layout: "line", title: "Buildings live", data: [{ label: "Jan", value: 4 }, { label: "Feb", value: 9 }, { label: "Mar", value: 41 }] },
    { layout: "closing", title: "Raising $2.5M", contact: "maria@tidepool.example" },
  ],
};
const run = (deck, env = {}) => {
  const dir = mkdtempSync(join(tmpdir(), "swiss-x-"));
  writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
  const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out")], { encoding: "utf8", env: { ...process.env, ...env }, timeout: 180000 });
  return { ...r, dir, out: join(dir, "out") };
};
const pngSize = (f) => { const b = readFileSync(f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test("exports one 1920x1080 PNG per slide and a PDF with one page per slide", { skip: !chrome && "Chrome not installed" }, () => {
  const r = run(DECK);
  assert.equal(r.status, 0, r.stderr);
  const pngs = readdirSync(join(r.out, "slides")).sort();
  assert.deepEqual(pngs, ["slide-01.png", "slide-02.png", "slide-03.png", "slide-04.png"]);
  for (const f of pngs) assert.deepEqual(pngSize(join(r.out, "slides", f)), [1920, 1080]);
  const pdf = readFileSync(join(r.out, "deck.pdf"), "latin1");
  assert.equal((pdf.match(/\/Type\s*\/Page[^s]/g) ?? []).length, 4);
  assert.match(pdf, /\/MediaBox\s*\[\s*0 0 1440 810\s*\]/);
  rmSync(r.dir, { recursive: true, force: true });
});

test("a Chrome that won't run: deck.html is still written, exit 2 with a plain message (no stack trace)", () => {
  const r = run(DECK, { CHROME_PATH: "/usr/bin/false" });
  assert.equal(r.status, 2, r.stderr);
  assert.ok(existsSync(join(r.out, "deck.html")));
  assert.match(r.stderr, /Chrome/);
  assert.doesNotMatch(r.stderr, /at .*build\.mjs:\d+/);
  rmSync(r.dir, { recursive: true, force: true });
});

test("slide PNGs are taken after the slide's fade-in: a white deck's corner pixel is pure white", { skip: !chrome && "Chrome not installed" }, async () => {
  const r = run(DECK);
  assert.equal(r.status, 0, r.stderr);
  // read the corner pixel back through Chrome (a canvas), so the test needs no PNG decoder
  const { launch } = await import("./chrome.mjs");
  const b = await launch({ chrome, profile: join(r.dir, "p"), width: 200, height: 200, scale: 1, url: "file://" + join(r.out, "slides", "slide-02.png") });
  try {
    await new Promise((ok) => setTimeout(ok, 500));
    const px = await b.session.evaluate(`new Promise((ok) => { const i = document.querySelector("img"); const go = () => { const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext("2d"); x.drawImage(i, 0, 0); ok([...x.getImageData(5, 5, 1, 1).data]); }; i.complete ? go() : i.onload = go; })`);
    assert.deepEqual(px.slice(0, 3), [255, 255, 255]);
  } finally {
    const exited = new Promise((ok) => b.proc.once("exit", ok));
    b.close();
    await exited;
    rmSync(r.dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
});
