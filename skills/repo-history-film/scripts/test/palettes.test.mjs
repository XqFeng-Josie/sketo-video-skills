import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, worstDelta } from "../sketo-lint/color.mjs";
import { PALETTES, resolvePalette } from "../palettes.mjs";
import { BRAND_SUPPORT, fromBrand } from "../brand-map.mjs";
import { loadBrand } from "../brand.mjs";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

test("four light palettes: text reads on the paper, cell steps stay apart", () => {
  assert.ok(Object.keys(PALETTES).length >= 4);
  for (const [k, p] of Object.entries(PALETTES)) {
    assert.ok(contrast(p.ink, p.ground) >= 7, `${k} ink`);
    assert.ok(contrast(p.muted, p.ground) >= 5, `${k} muted`);
    assert.ok(contrast(p.mark, p.ground) >= 5, `${k} mark`);
    for (let i = 1; i < 5; i++) assert.ok(worstDelta(p.ramp[i - 1], p.ramp[i]) >= 4, `${k} ramp ${i}`);
  }
});

test("custom: the accent becomes the busiest step; a dark ground is lifted; bad input is listed", () => {
  const { palette, notes } = resolvePalette({ base: "inkblue", accent: "#7A2E5A", ground: "#1A1A1A" });
  assert.equal(palette.ramp[4], "#7A2E5A");
  assert.ok(notes.some((n) => /too dark/.test(n)));
  assert.ok(contrast(palette.muted, palette.ground) >= 5);
  assert.equal(resolvePalette({ accent: "red" }).problems.length, 1);
  assert.equal(resolvePalette("neon").problems.length, 1);
});

test("brand.json maps to the accent level and through the palette code", async () => {
  assert.equal(BRAND_SUPPORT, "accent");
  const dir = new URL("../../../_shared/test/fixtures/brands/", import.meta.url);
  let n = 0;
  for (const name of ["larkfield", "saas-blue", "acid-lime"]) {
    const f = fileURLToPath(new URL(`${name}/brand.json`, dir)); if (!existsSync(f)) continue;   // the fixtures live in the repo's skills/_shared
    const b = await loadBrand({ spec: {}, flag: f, skill: { paper: "#F2EEE3", lightOnly: true }, log: () => {} });
    const { palette, problems } = resolvePalette(fromBrand(b).palette);
    assert.deepEqual(problems, [], name);
    assert.ok(contrast(palette.ink, palette.ground) >= 7, name);
    n++;
  }
  if (!n) { const b = { roles: { accent: "#2B5D8A", ink: "#1B1B1B", ground: "#FAF7F0" } }; assert.ok(resolvePalette(fromBrand(b).palette).palette); }
});
