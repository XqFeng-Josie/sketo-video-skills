// A brand.json, dark and very light accent overrides (the conformance deck has bar and line slides, and
// the square-index fixtures count in cells, so D10 judges the marks), a cross palette x pairing run, and
// the family's speaker floors read from computed styles in Chrome. Chrome runs skip without Chrome.
//   node --test tests/chrome-variants.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildDeck } from "../scripts/deck/build.mjs";
import { FLOORS } from "../scripts/layouts.mjs";
import { FIX, T, chrome, cli, cliWith, style } from "./helpers.mjs";

test("conformance-speaker.json and the speaker square-indexes pass under a brand.json (Chrome)", T, async () => {
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    const logs = await cli(join(FIX, fixture), ["--brand", join(FIX, "brand-larkfield/brand.json")]);
    assert.ok(logs.some((l) => /brand/i.test(l)), "the brand is loaded");
  }
});

test("a brand with a wide display face (Syne) passes on both conformance decks and the speaker square-indexes (Chrome)", T, async () => {
  for (const fixture of ["conformance-speaker.json", "conformance.json", "signatures-speaker.json"]) {
    const logs = await cli(join(FIX, fixture), ["--brand", join(FIX, "brand-wide/brand.json")]);
    assert.ok(logs.some((l) => /Wideworks/.test(l)), "the brand is loaded");
  }
});

for (const [name, accent] of [["dark", "#1F2A44"], ["very light", "#F4F1B8"]]) {
  test(`conformance-speaker.json and the speaker square-indexes pass with a ${name} accent override (Chrome)`, T, async () => {
    await cliWith("conformance-speaker.json", (d) => { d.accent = accent; }, ["--brand", "none"]);
    await cliWith("signatures-speaker.json", (d) => { d.accent = accent; }, ["--brand", "none"]);
  });
}

test("a cross run: oxide with the drafting fonts on the reading deck, cobalt with drafting on the speaker square-indexes (Chrome)", T, async () => {
  await cli(join(FIX, "conformance.json"), ["--palette", "oxide", "--fonts", "drafting", "--brand", "none"]);
  await cli(join(FIX, "signatures-speaker.json"), ["--palette", "cobalt", "--fonts", "drafting", "--brand", "none"]);
});

// The family's speaker floors, read from computed styles at the schema maxima.
const SELECTORS = {
  body: [".gp-lede", ".gp-say", ".gp-list li p", ".gp-statl", ".gp-q", ".gp-who", ".gp-cap", ".gp-contact p", ".gp-rows .gp-d", ".gp-inote"],
  card: [".gp-cb", ".gp-what", ".gp-half li p"],
  label: [".gp-card h3", ".gp-half h3", ".gp-ilab .gp-d", ".gp-when", ".gp-name", ".gp-ival"],
  role: [".gp-role"],
};
test("in Chrome the speaker fixtures compute every type size at or above the family's floors, in every pairing (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const dir = mkdtempSync(join(tmpdir(), "gp-floor-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    const problems = [], seen = new Set();
    for (const fonts of Object.keys(style.fonts)) {
      for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
        const { htmlPath } = await buildDeck({ deckPath: join(FIX, fixture), style, out: join(dir, `${fonts}-${fixture}`), brand: false, fonts });
        await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
        await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
        const res = await s.evaluate(`(() => { const sel = ${JSON.stringify(SELECTORS)}, out = [];
          for (const [kind, list] of Object.entries(sel)) for (const q of list) for (const el of document.querySelectorAll(".deck > .slide " + q)) {
            out.push({ q, kind, i: el.closest(".slide").dataset.index, z: parseFloat(getComputedStyle(el).fontSize) });
          } return out; })()`);
        for (const r of res) { seen.add(r.q); if (r.z < FLOORS[r.kind] - 0.01) problems.push(`${fixture} (${fonts}) slide ${r.i}: ${r.q} is ${r.z} px, below the ${r.kind} floor ${FLOORS[r.kind]}`); }
      }
    }
    assert.deepEqual(problems, []);
    for (const list of Object.values(SELECTORS)) for (const q of list) assert.ok(seen.has(q), `measured ${q}`);
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
