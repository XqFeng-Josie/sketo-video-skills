// Builds fixture decks with --no-export (no Chrome needed) and checks the page counter: clear of the engraved art, readable on every ground.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { art, PRESETS } from "./engrave.mjs";
import { COUNTER, STOPS, contrast } from "./grounds.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const BUILD = join(HERE, "build.mjs");

function build(deck) {
  const dir = mkdtempSync(join(tmpdir(), "advent-"));
  writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
  const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
  let html = null;
  try { html = readFileSync(join(dir, "out", "deck.html"), "utf8"); } catch { /* no page */ }
  rmSync(dir, { recursive: true, force: true });
  return { code: r.status, stderr: r.stderr, html };
}

// The counter "N / M": right 56 px, 40 px from the bottom (or the top), about 70 × 20 px on a 1920 × 1080 slide.
const BOTTOM = [1790, 1016, 76, 26], TOP = [1790, 38, 76, 26];
const hits = (b, c) => c[0] < b[0] + b[2] && b[0] < c[0] + c[2] && c[1] < b[1] + b[3] && b[1] < c[1] + c[3];

test("every art preset leaves the counter's spot clear, at the bottom or at the top", () => {
  for (const [layout, presets] of Object.entries(PRESETS)) for (const p of presets) {
    if (p === "none") continue;
    const { boxes } = art(layout, p, "cream", 7);
    assert.ok(!boxes.some((b) => hits(b, BOTTOM)) || !boxes.some((b) => hits(b, TOP)), `${layout}/${p} covers both corners`);
  }
});

test("slides whose art covers the bottom-right corner put the counter at the top", () => {
  // On timeline/quote/thanks/closing slides the 'corners' and 'star' sprigs were drawn over "4 / 7".
  const deck = { title: "A year of *bread*", slides: [
    { layout: "bignumber", number: "120", headline: "People came to our *classes*" },
    { layout: "timeline", title: "Four *moments*", items: [{ when: "March", what: "We turned five" }, { when: "June", what: "Classes began" }] },
    { layout: "title", title: "Hello *there*", art: "spray-low" },
    { layout: "closing", title: "Happy *holidays*" },
  ] };
  const { code, html, stderr } = build(deck);
  assert.equal(code, 0, stderr);
  const tags = [...html.matchAll(/<section class="slide[^"]*" data-i="(\d)"([^>]*)>/g)].map((m) => [Number(m[1]), / data-count="top"/.test(m[2])]);
  assert.deepEqual(tags, [[0, false], [1, true], [2, true], [3, true]]);
  assert.match(html, /#count\.top\{[^}]*top:40px/);
  assert.match(html, /dataset\.count === "top" \? " top"/);
});

test("the page counter reads at 4.5:1 or better on every ground, at every stop of its gradient", () => {
  // One grey-brown rgba(120,110,90,.75) for every ground was about 2:1 on evergreen and brick.
  const low = [];
  for (const [g, stops] of Object.entries(STOPS)) for (const bg of stops) {
    const c = contrast(COUNTER[g], bg);
    if (c < 4.5) low.push(`${g} ${bg}: ${c.toFixed(2)}:1`);
  }
  assert.deepEqual(low, []);
});

test("the built deck colours the counter for the ground of the slide it sits on", () => {
  const deck = { title: "A year of *bread*", slides: [
    { layout: "title", title: "Hello *there*" },
    { layout: "bignumber", number: "120", headline: "People came to our *classes*" },
    { layout: "closing", title: "Happy *holidays*", ground: "brick" },
  ] };
  const { code, html, stderr } = build(deck);
  assert.equal(code, 0, stderr);
  for (const [g, stops] of Object.entries(STOPS)) {
    assert.ok(html.includes(`#count.on-${g}{color:${COUNTER[g]}}`), `counter colour for ${g}`);
    assert.ok(html.includes(`.g-${g}{--bg:radial-gradient(`) && stops.every((c) => html.includes(c)), `ground ${g} uses its stops`);
  }
  assert.match(html, /\$\("count"\)\.className = /);
});
