// The engine's glyph fixture (tests/fixtures/glyphs.json, copied from skills/_shared/test/fixtures/deck:
// ✓ → № ≈ ₹ ₩ ₺ · in titles, kickers, cards, stats, a chart and body) in every font pairing, through runCli
// with the export and every check. C10 is exact (Chrome reports the fonts that drew each text), so a
// character no bundled face has fails unless the engine's stand-in draws it (skills/_shared/README.md).
//   node --test tests/chrome-glyphs.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { runCli } from "../scripts/deck/build.mjs";
import { findChrome } from "../scripts/chrome.mjs";

const FIX = resolve(import.meta.dirname, "fixtures");
const T = { skip: !findChrome() && "Chrome not found", timeout: 540000 };

for (const fonts of Object.keys(style.fonts)) {
  test(`glyphs.json draws every character in the ${fonts} fonts, every check passing (Chrome)`, T, async () => {
    const out = mkdtempSync(join(tmpdir(), `${style.id}-glyphs-`));
    const logs = [];
    const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
    try {
      const code = await runCli(style, [join(FIX, "glyphs.json"), out, "--fonts", fonts, "--brand", "none"], io);
      assert.equal(code, 0, logs.join("\n"));
    } finally { rmSync(out, { recursive: true, force: true, maxRetries: 3 }); }
  });
}
