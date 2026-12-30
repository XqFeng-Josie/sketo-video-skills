// daisy-classroom-deck in Chrome, part 3: every non-default font pairing, a brand, a dark and a very light
// accent override, a cross palette x font run, and the family's speaker size floors read from computed
// styles at the schema maxima.
//   node --test tests/chrome-variants.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import style from "../scripts/style.mjs";
import { buildDeck } from "../scripts/deck/build.mjs";
import { FLOORS } from "../scripts/layouts.mjs";
import { FIX, FONTS, T, chrome, cli, withDeck } from "./helpers.mjs";

for (const fonts of FONTS.filter((f) => f !== style.defaults.fonts)) {
  for (const fixture of ["conformance.json", "conformance-speaker.json", "signatures-speaker.json", "signatures-reading.json"]) {
    test(`${fixture} passes with the ${fonts} fonts (Chrome)`, T, () => cli([join(FIX, fixture), "--fonts", fonts, "--brand", "none"]));
  }
}
test("conformance-speaker.json and the schedule pass under a brand.json (Chrome)", T, async () => {
  await cli([join(FIX, "conformance-speaker.json"), "--brand", join(FIX, "brand-larkfield/brand.json")]);
  await cli([join(FIX, "signatures-speaker.json"), "--brand", join(FIX, "brand-larkfield/brand.json")]);
});
test("a cross run: a non-default palette with a non-default font pairing, on conformance and the schedule (Chrome)", T, async () => {
  await cli([join(FIX, "conformance.json"), "--palette", "chalk", "--fonts", "notebook", "--brand", "none"]);
  await cli([join(FIX, "signatures-reading.json"), "--palette", "chalkboard", "--fonts", "workshop", "--brand", "none"]);
});
for (const [name, accent] of [["dark", "#1E1B2E"], ["very light", "#F4F0C8"]]) {
  test(`conformance-speaker.json and the schedule pass with a ${name} accent override (Chrome)`, T, async () => {
    for (const fx of ["conformance-speaker.json", "signatures-speaker.json"]) {
      await withDeck(fx, (deck) => { deck.accent = accent; }, (p) => cli([p, "--brand", "none"]));
    }
  });
}

// The family's speaker floors, read from computed styles in Chrome at the schema maxima.
const FLOOR_SELECTORS = {
  single: [".dc-sheet .dc-list li p", ".dc-say", ".dc-quote blockquote", ".dc-biglab", ".dc-statlab", ".dc-agenda-list li p", ".dc-when", ".dc-person h3", ".dc-lede", ".dc-caption", ".dc-hero", ".dc-h2", ".dc-card h3", ".dc-who", ".dc-time", ".dc-what-t", ".dc-note", ".dc-close-sub"],
  multi: [".dc-row .dc-card p:not(.dc-stat):not(.dc-statlab)", ".dc-proc .dc-card p", ".dc-vs .dc-list li p", ".dc-what"],
  role: [".dc-person p"],
};
const FL = { ...FLOORS, role: 24 };
test("speaker floors hold at the schema maxima in every pairing and under a brand: 32 px single-column text and labels, 26 px multi-item bodies, 24 px roles (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const dir = mkdtempSync(join(tmpdir(), "dc-floor-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    const problems = [], seen = new Set();
    for (const [k, deckPath] of [join(FIX, "conformance-speaker.json"), join(FIX, "signatures-speaker.json")].entries()) {
      // every pairing, plus a brand build (brand type is measured wider, so its fit differs)
      for (const [fonts, brand] of [...FONTS.map((f) => [f, false]), [undefined, join(FIX, "brand-larkfield/brand.json")]]) {
        const out = join(dir, `d${k}-${fonts ?? "brand"}`);
        const { htmlPath } = await buildDeck({ deckPath, style, out, brand, fonts });
        await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
        await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
        const res = await s.evaluate(`(() => { const sel = ${JSON.stringify(FLOOR_SELECTORS)}, fl = ${JSON.stringify(FL)}, out = [];
          for (const [kind, list] of Object.entries(sel)) for (const q of list) for (const el of document.querySelectorAll(".deck > .slide " + q)) {
            if (!el.textContent.trim()) continue;
            const z = parseFloat(getComputedStyle(el).fontSize), i = el.closest(".slide").dataset.index;
            out.push({ q, i, z, ok: z >= fl[kind] - 0.01, kind });
          } return out; })()`);
        for (const r of res) { seen.add(r.q); if (!r.ok) problems.push(`${deckPath} (${fonts ?? "brand"}) slide ${r.i}: ${r.q} is ${r.z} px, below the ${r.kind} floor`); }
      }
    }
    assert.deepEqual(problems, []);
    for (const q of [".dc-sheet .dc-list li p", ".dc-say", ".dc-row .dc-card p:not(.dc-stat):not(.dc-statlab)", ".dc-proc .dc-card p", ".dc-vs .dc-list li p", ".dc-what", ".dc-statlab", ".dc-agenda-list li p", ".dc-time", ".dc-what-t", ".dc-note", ".dc-person p", ".dc-biglab"]) assert.ok(seen.has(q), `measured ${q}`);
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
