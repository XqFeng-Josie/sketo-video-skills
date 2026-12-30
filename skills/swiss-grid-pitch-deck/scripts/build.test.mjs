import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = join(dirname(fileURLToPath(import.meta.url)), "build.mjs");
const FIXTURE = {
  title: "Tidepool · Seed 2026",
  footer: "Confidential",
  lang: "en",
  slides: [
    { layout: "title", kicker: "Seed round, 2026", title: "Water data for every building", subtitle: "Find leaks before the bill does." },
    { layout: "statement", kicker: "The problem", text: "Buildings lose a fifth of their water to leaks nobody sees.", note: "Source: city audit, 2025." },
    { layout: "bignumber", kicker: "Insight", number: "21%", label: "of metered water never reaches a tap", note: "Average across 400 buildings." },
    { layout: "columns", title: "How it works", items: [{ title: "Clip on", body: "A sensor on the main pipe." }, { title: "Listen", body: "Acoustic models spot leaks." }, { title: "Alert", body: "Facilities get a ticket." }] },
    { layout: "bars", title: "Revenue doubled every quarter", unit: "$", data: [{ label: "Q1", value: 12000 }, { label: "Q2", value: 25000 }, { label: "Q3", value: 51000 }], note: "Recurring revenue." },
    { layout: "line", title: "Buildings live", data: [{ label: "Jan", value: 4 }, { label: "Feb", value: 9 }, { label: "Mar", value: 20 }, { label: "Apr", value: 41 }] },
    { layout: "list", title: "Why now", items: ["Sensors got cheap", "Water prices rose 30%", "Insurers now ask for monitoring"] },
    { layout: "quote", text: "We found a leak that had run for six years.", who: "Facilities lead, Harbor Group" },
    { layout: "timeline", title: "The plan", items: [{ when: "Q1", what: "Hire two engineers" }, { when: "Q2", what: "Launch in Boston" }, { when: "Q4", what: "1,000 buildings" }] },
    { layout: "closing", title: "Raising $2.5M", contact: "maria@tidepool.example" },
  ],
};

function build(deck) {
  const dir = mkdtempSync(join(tmpdir(), "swiss-"));
  writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
  const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
  let html = null;
  try { html = readFileSync(join(dir, "out", "deck.html"), "utf8"); } catch {}
  return { code: r.status, stderr: r.stderr, html };
}
const sha = (s) => createHash("sha256").update(s).digest("hex");

// Hashes of deck.html built from FIXTURE (custom palettes must not change these). Updated when
// the charts gained headroom for their value labels; nothing else in the file changed.
test("default and accent-only decks build byte-for-byte as before", () => {
  assert.equal(sha(build(FIXTURE).html), "93583848c6032622fec2b38e83d0cf7b292e8aa983cc8cfcd40f51100b19537b");
  assert.equal(sha(build({ ...FIXTURE, accent: "#1F6F5C" }).html), "d9eb1947b10dd49ea7b8cb5bb8d3de34087a37791e25510f2f483fdede845747");
});

test("a custom palette reaches the CSS", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#111418", ink: "#EEF0F2", accent: "#F2B33D", surface: "#2a2f36" } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.html, /--accent: #f2b33d; --ink: #eef0f2; --soft: #[0-9a-f]{6}; --line: #eef0f2; --bg: #111418;/);
  assert.match(r.html, /\.chart \.bar \{ fill: #2a2f36; \}/);
});

test("an unreadable palette stops the build with exit 1 and the measured ratio", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#ffffff", ink: "#bbbbbb", accent: "#c00000" } });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /palette\.ink #bbbbbb on palette\.bg #ffffff has contrast 1\.\d+:1/);
});

test("unknown palette keys stop the build", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#ffffff", ink: "#000000", primary: "#c00000" } });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /palette\.primary is not a palette role/);
});

test("warnings are printed but the deck is built", () => {
  const r = build({ ...FIXTURE, palette: { bg: "#ffffff", ink: "#666666", accent: "#c00000" } });
  assert.equal(r.code, 0);
  assert.match(r.stderr, /warning: .*7:1/);
});

test("chart value labels sit inside the chart, clear of the headline (the tallest bar's and the line's end label)", () => {
  const { html } = build(FIXTURE);
  const svgs = [...html.matchAll(/<svg class="chart" viewBox="0 (-?[\d.]+) [\d.]+ [\d.]+"[^>]*>([\s\S]*?)<\/svg>/g)];
  assert.equal(svgs.length, 2);
  for (const [, top, body] of svgs) {
    const ys = [...body.matchAll(/<text x="[\d.-]+" y="([\d.-]+)" class="val"/g)].map((m) => +m[1]);
    assert.ok(ys.length > 0);
    // a 34 px label needs its baseline at least 34 px below the top of the viewBox, plus 12 px of air
    for (const y of ys) assert.ok(y - 34 - 12 >= +top, `label baseline at ${y} is too close to the chart's top (${top})`);
  }
});

test("chart labels in millions keep two decimals, so they match the headline ($1.24M, not $1.2M)", () => {
  const deck = { ...FIXTURE, slides: [FIXTURE.slides[0], { layout: "bars", title: "Revenue grew 36% to $1.24M", unit: "$", data: [{ label: "Q2", value: 910000 }, { label: "Q3", value: 1240000 }] }, { layout: "line", title: "ARR", unit: "$", data: [{ label: "Q1", value: 1e6 }, { label: "Q2", value: 2500000 }] }, FIXTURE.slides.at(-1)] };
  const { html, code } = build(deck);
  assert.equal(code, 0);
  assert.match(html, />\$1\.24M</);
  assert.match(html, />\$910k</);
  assert.match(html, />\$2\.5M</);
});
