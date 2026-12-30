import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { STYLES, FONTS, LAYOUTS, fontsOf } from "../scripts/styles.mjs";
import { PALETTES } from "../scripts/palettes.mjs";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { findChrome } from "../scripts/chrome.mjs";
import { openStage } from "../scripts/render.mjs";

const FONT_DIR = join(import.meta.dirname, "../assets/fonts");

test("every style names files that exist in assets/fonts", () => {
  for (const file of Object.values(FONTS)) assert.ok(existsSync(join(FONT_DIR, file)), file);
  assert.equal(Object.keys(FONTS).length, 8); // 7 families + the Fraunces italic face
  for (const [n, st] of Object.entries(STYLES)) {
    for (const role of ["display", "caption"]) {
      assert.equal(FONTS[st[role].family], st[role].file, `${n}.${role}`);
      assert.ok(existsSync(join(FONT_DIR, st[role].file)), `${n}.${role}`);
    }
  }
  for (const f of Object.values(FONTS)) assert.ok(existsSync(join(FONT_DIR, `OFL-${f.replace(".woff2", "").replace("-Italic", "")}.txt`)), f);
});

test("style default layouts match the spec table", () => {
  const L = (n) => Object.values(STYLES[n].layouts).join(" / ");
  assert.deepEqual(Object.keys(STYLES), ["editorial", "poster", "minimal", "warm"]);
  assert.equal(L("editorial"), "word / full / full / line");
  assert.equal(L("poster"), "word / split / full / full");
  assert.equal(L("minimal"), "full / full / full / full");
  assert.equal(L("warm"), "word / full / full / porthole"); // ruling 2026-12-05: porthole only on the end
  for (const st of Object.values(STYLES)) for (const v of Object.values(st.layouts)) assert.ok(LAYOUTS.includes(v));
});

test("palettes carry no font", () => {
  for (const p of Object.values(PALETTES)) assert.equal("font" in p, false);
});

test("fontsOf: an explicit or brand font replaces display only", () => {
  const a = fontsOf({}, "poster");
  assert.equal(a.display.family, "Archivo");
  assert.equal(a.caption.family, "Archivo");
  const b = fontsOf({ font: "EB Garamond" }, "warm");
  assert.equal(b.display.family, "EB Garamond");
  assert.equal(b.caption.family, "Inter Tight");
  assert.throws(() => fontsOf({ font: { family: "Zed", file: "nope.woff2" } }, "warm", "."), /nope\.woff2 not found/);
});

test("poster is condensed, others are normal width; warm has an italic anchor face", () => {
  assert.ok(STYLES.poster.display.stretch < 100);
  for (const n of ["editorial", "minimal", "warm"]) assert.equal(STYLES[n].display.stretch, 100);
  assert.equal(fontsOf({}, "poster").display.stretch, 75);
  assert.equal(fontsOf({ font: "Archivo" }, "poster").display.stretch, 100);
  assert.equal(STYLES.warm.display.italicAnchor, true);
  assert.ok(existsSync(join(FONT_DIR, STYLES.warm.display.italicFile)));
});

test("the stage applies font-stretch: a condensed Archivo phrase is narrower", { skip: findChrome() ? false : "Chrome not found", timeout: 60_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-stretch-"));
  const page = await openStage(join(work, "chrome"), 1920, 1080);
  try {
    const w = async (stretch) => (await page.session.evaluate(`measure(${JSON.stringify({ font: "Archivo", stretch, texts: ["Slow down today"] })})`)).widths[0];
    const wide = await w(100);
    const narrow = await w(75);
    assert.ok(narrow < wide * 0.95, `75% (${narrow}) should be narrower than 100% (${wide})`);
  } finally {
    await page.close?.();
    rmSync(work, { recursive: true, force: true });
  }
});
