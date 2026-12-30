// Fill, measured in Chrome: on the demos and on short-content fixtures in both densities, the stats,
// columns and process blocks leave no big empty band above or below them, and a column's hairlines never run far
// past its text (the review's "quiet must not mean empty" findings). Every pairing for the fixtures.
//   node --test tests/chrome-craft.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import style from "../scripts/style.mjs";
import { buildDeck } from "../scripts/deck/build.mjs";
import { launch, removeProfileSync } from "../scripts/chrome.mjs";
import { ROOT, FIX, T, chrome } from "./helpers.mjs";

const BAND = 180, INSIDE = 90;
// per stats/columns slide: the empty band between the head and the block, between the block and what
// follows (notes or the pin note), and inside the block under its tallest text
const PROBE = `(() => [...document.querySelectorAll('.deck > .slide')].filter((sl) => ['stats', 'columns', 'process'].includes(sl.dataset.layout)).map((sl) => {
  const r = (e) => e.getBoundingClientRect();
  const grid = sl.querySelector('.ge-grid'), g = r(grid);
  const head = sl.querySelector('.ge-h2');
  const textBottom = Math.max(...[...grid.querySelectorAll('p, h3')].map((e) => r(e).bottom));
  const below = [...sl.querySelectorAll('.ge-notes, .ge-pin')].map((e) => r(e).top).filter((y) => y > g.bottom);
  return { slide: +sl.dataset.index, layout: sl.dataset.layout, above: head ? g.top - r(head).bottom : 0, below: (below.length ? Math.min(...below) : 1080) - g.bottom, inside: g.bottom - textBottom };
}))()`;

async function measure(s, htmlPath) {
  await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
  await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
  return s.evaluate(PROBE);
}
const judge = (where, rows) => {
  assert.ok(rows.length, `${where}: stats, columns or process slides found`);
  for (const m of rows) {
    const at = `${where} slide ${m.slide} (${m.layout})`;
    assert.ok(m.above <= BAND, `${at}: ${Math.round(m.above)} px empty above the block`);
    assert.ok(m.below <= BAND, `${at}: ${Math.round(m.below)} px empty below the block`);
    assert.ok(m.inside <= INSIDE, `${at}: the hairlines run ${Math.round(m.inside)} px past the text`);
  }
};

test("stats, columns and process fill their room on the demos and the short fixtures, in every pairing (Chrome)", T, async () => {
  const dir = mkdtempSync(join(tmpdir(), "ge-craft-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    for (const x of ["01", "02", "03"]) judge(`demo ${x}`, await measure(s, join(ROOT, "examples", x, "deck.html")));
    for (const fonts of Object.keys(style.fonts)) {
      for (const f of ["fill-speaker.json", "fill-reading.json"]) {
        const { htmlPath } = await buildDeck({ deckPath: join(FIX, f), style, out: join(dir, `${fonts}-${f}`), brand: false, fonts });
        judge(`${fonts} ${f}`, await measure(s, htmlPath));
      }
    }
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
