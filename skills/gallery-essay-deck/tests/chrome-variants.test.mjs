// Cross palette x pairing runs, a brand.json and accent overrides (each with the bars and line slides,
// so D10 judges the marks), through runCli with the export and every check. Chrome runs skip without Chrome.
//   node --test tests/chrome-variants.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import style from "../scripts/style.mjs";
import { buildDeck } from "../scripts/deck/build.mjs";
import { FIX, T, cli, withAccent } from "./helpers.mjs";

for (const [palette, fonts] of [["vermilion", "salon"], ["navy", "atelier"]]) {
  for (const fixture of ["conformance-speaker.json", "signatures-reading.json"]) {
    test(`${fixture} passes in ${palette} with the ${fonts} fonts (Chrome)`, T, () => cli(join(FIX, fixture), ["--palette", palette, "--fonts", fonts, "--brand", "none"]));
  }
}
test("conformance-speaker.json and the speaker signatures pass under a brand.json (Chrome)", T, async () => {
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    const logs = await cli(join(FIX, fixture), ["--brand", join(FIX, "brand-larkfield/brand.json")]);
    assert.ok(logs.some((l) => /brand/i.test(l)), "the brand is loaded");
  }
  const { theme } = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: join(FIX, "brand-larkfield/brand.json") });
  assert.equal(theme.palette.accent.toUpperCase(), "#A9532C");
});
for (const [name, accent] of [["dark", "#1F2A44"], ["very light", "#F4F1B8"]]) {
  test(`conformance-speaker.json and the speaker signatures pass with a ${name} accent override (Chrome)`, T, async () => {
    await withAccent("conformance-speaker.json", accent, ["--brand", "none"]);
    await withAccent("signatures-speaker.json", accent, ["--brand", "none"]);
  });
}
