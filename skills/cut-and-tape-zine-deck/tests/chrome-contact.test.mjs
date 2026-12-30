// The closing contact never breaks at a hyphen: "hello@north-harbour-tool-library-and-repair-cafe.example.org"
// (60 characters, the schema limit) may break after the @ (or at a space, / or ,), so a reader never copies
// "north-harbour-" / "tool-…". Built in the style's own type and under the wide brand (Syne, measured in
// Chrome), then each character of the domain
// is placed in Chrome: no line may end at one of its hyphens. Chrome runs skip without Chrome.
//   node --test tests/chrome-contact.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import style from "../scripts/style.mjs";
import { buildDeck } from "../scripts/deck/build.mjs";
import { findChrome, launch, removeProfileSync } from "../scripts/chrome.mjs";

const FIX = resolve(import.meta.dirname, "fixtures");
const chrome = findChrome();
const T = { skip: !chrome && "Chrome not found", timeout: 540000 };
const RUN = "north-harbour-tool-library-and-repair-cafe.example.org";

// the characters of the run after which a line ends, on the last slide (the closing): null when absent
async function breaksOf(html) {
  const tmp = mkdtempSync(join(tmpdir(), `${style.id}-contact-chrome-`));
  const profile = join(tmp, "profile");
  let b = null;
  try {
    b = await launch({ chrome, profile, width: 1920, height: 1080, scale: 1 });
    const s = b.session;
    await s.send("Page.enable");
    const loaded = new Promise((r) => { const off = s.on("Page.loadEventFired", () => { off(); r(); }); });
    await s.send("Page.navigate", { url: pathToFileURL(html).href });
    await loaded;
    return await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() {
      if (!(document.body && document.body.dataset.ready && window.deck)) { if (Date.now() - t0 < 15000) return setTimeout(w, 20); return ok(-1); }
      document.fonts.ready.then(() => {
        const slides = document.querySelectorAll(".deck > .slide"), sl = slides[slides.length - 1];
        window.deck.go(slides.length);
        const nodes = [], walker = document.createTreeWalker(sl, NodeFilter.SHOW_TEXT);
        let n, all = "";
        while ((n = walker.nextNode())) { if (n.parentElement.closest("aside.notes")) continue; nodes.push([n, all.length]); all += n.data; }
        const at = all.indexOf(${JSON.stringify(RUN)});
        if (at < 0) return ok(null);
        const end = at + ${RUN.length};
        const pos = (i) => { for (let k = nodes.length - 1; k >= 0; k--) if (nodes[k][1] <= i) return [nodes[k][0], i - nodes[k][1]]; };
        // a new line drops a whole line (30 px or more); the cards are turned up to 3°, so neighbouring
        // characters on one line differ by a pixel or so, which is not a break
        const r = document.createRange(), bottoms = [];
        for (let i = at; i < end; i++) {
          const [n0, o0] = pos(i);
          r.setStart(n0, o0); r.setEnd(n0, o0 + 1);
          const q = [...r.getClientRects()].find((x) => x.width > 0);
          bottoms.push(q ? q.bottom : null);
        }
        const breaks = [];
        for (let i = 1; i < bottoms.length; i++) if (bottoms[i] !== null && bottoms[i - 1] !== null && Math.abs(bottoms[i] - bottoms[i - 1]) > 12) breaks.push(all[at + i - 1]);
        ok(breaks);
      });
    })(); })`);
  } finally {
    if (b) { try { b.close(); } catch {} }
    removeProfileSync(b?.proc, profile);
    rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
  }
}

const CASES = [["conformance-speaker.json", "none", "its own type"], ["conformance-speaker.json", "wide", "the wide brand"], ["conformance.json", "wide", "the wide brand"]];
for (const [fixture, brand, label] of CASES) {
  test(`${fixture}: the hyphenated contact address never breaks at a hyphen in ${label} (Chrome)`, T, async () => {
    const out = mkdtempSync(join(tmpdir(), `${style.id}-contact-`));
    try {
      const r = await buildDeck({ deckPath: join(FIX, fixture), style, out, brand: brand === "wide" ? join(FIX, "brand-wide/brand.json") : "none" });
      const breaks = await breaksOf(r.htmlPath);
      assert.ok(breaks !== null && breaks !== -1, `the closing does not show ${RUN}`);
      assert.deepEqual(breaks.filter((c) => c === "-"), [], `"${RUN}" breaks after a hyphen`);
    } finally { rmSync(out, { recursive: true, force: true, maxRetries: 3 }); }
  });
}
