// The deck contract's wide brand (skills/_shared/README.md, "deck"): a brand whose display face is Syne
// (tests/fixtures/brand-wide, OFL) over both conformance decks, with the export and every check passing.
// The build measures the brand face in Chrome (deck/faces.mjs), so the type is fitted to its real widths.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { runCli } from "../scripts/deck/build.mjs";
import { findChrome } from "../scripts/chrome.mjs";

const FIX = resolve(import.meta.dirname, "fixtures");
const T = { skip: !findChrome() && "Chrome not found", timeout: 540000 };

for (const fixture of ["conformance-speaker.json", "conformance.json"]) {
  test(`${fixture} passes every check under the wide brand (Syne) (Chrome)`, T, async () => {
    const out = mkdtempSync(join(tmpdir(), "gallery-essay-deck-wide-"));
    const logs = [];
    const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
    try {
      const code = await runCli(style, [join(FIX, fixture), out, "--brand", join(FIX, "brand-wide/brand.json")], io);
      assert.equal(code, 0, logs.join("\n"));
    assert.ok(!logs.some((l) => /was not measured/.test(l)), "the brand face is measured in Chrome");
    const html = readFileSync(join(out, "deck.html"), "utf8");
    assert.match(html, /font-family: "Syne"/, "the brand display face is used");
    // item titles may step under 32 px for a wide face, never under the card floor
    const floor = fixture === "conformance.json" ? 24 : 26;
    const sizes = [...html.matchAll(/<h3 class="ge-d[^"]*" style="[^"]*font-size:(\d+)px/g)].map((m) => +m[1]);
    assert.ok(sizes.length > 0, "item titles found");
    for (const z of sizes) assert.ok(z >= floor, `item title at ${z} px under the wide brand, floor ${floor}`);
    } finally { rmSync(out, { recursive: true, force: true, maxRetries: 3 }); }
  });
}
