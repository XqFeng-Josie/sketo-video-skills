// The deck contract's wide brand (skills/_shared/README.md, "deck"): a brand whose display face is Syne
// (tests/fixtures/brand-wide, OFL) over both conformance decks, with the export and every check passing.
// The build measures the brand face in Chrome (deck/faces.mjs), so the type is fitted to its real widths,
// and every display headline prints the number of lines its layout fitted (data-fit-lines) in Syne too.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import style from "../scripts/style.mjs";
import { runCli } from "../scripts/deck/build.mjs";
import { findChrome, launch, removeProfileSync } from "../scripts/chrome.mjs";

const FIX = resolve(import.meta.dirname, "fixtures");
const T = { skip: !findChrome() && "Chrome not found", timeout: 540000 };

// [slide, text, lines fitted, lines printed] for every display element with data-fit-lines
async function printedLines(html) {
  const dir = mkdtempSync(join(tmpdir(), "cp-wide-lines-"));
  const b = await launch({ chrome: findChrome(), profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    await s.send("Page.navigate", { url: pathToFileURL(html).href });
    await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
    return await s.evaluate(`[...document.querySelectorAll(".deck > .slide [data-fit-lines]")].map((el) => {
      const lh = parseFloat(getComputedStyle(el).lineHeight), sc = el.closest(".slide").getBoundingClientRect().width / 1920;
      return [el.closest(".slide").dataset.index, el.textContent.slice(0, 30), +el.dataset.fitLines, Math.round(el.getBoundingClientRect().height / (lh * sc))];
    })`);
  } finally { b.close(); removeProfileSync(b.proc, dir); rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); }
}

for (const fixture of ["conformance-speaker.json", "conformance.json"]) {
  test(`${fixture} passes every check under the wide brand (Syne) (Chrome)`, T, async () => {
    const out = mkdtempSync(join(tmpdir(), "campaign-placard-deck-wide-"));
    const logs = [];
    const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
    try {
      const code = await runCli(style, [join(FIX, fixture), out, "--brand", join(FIX, "brand-wide/brand.json")], io);
      assert.equal(code, 0, logs.join("\n"));
    assert.ok(!logs.some((l) => /was not measured/.test(l)), "the brand face is measured in Chrome");
    assert.match(readFileSync(join(out, "deck.html"), "utf8"), /font-family: "Syne"/, "the brand display face is used");
      const lines = await printedLines(join(out, "deck.html"));
      assert.ok(lines.length > 10, `compared ${lines.length} display line counts`);
      assert.deepEqual(lines.filter(([, , want, got]) => want !== got).map(([i, t, want, got]) => `slide ${i}: "${t}" was fitted as ${want} line(s) and prints ${got}`), []);
    } finally { rmSync(out, { recursive: true, force: true, maxRetries: 3 }); }
  });
}
