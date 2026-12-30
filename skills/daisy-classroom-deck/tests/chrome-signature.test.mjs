// daisy-classroom-deck in Chrome, part 2: the schedule fixtures at their limits in both densities and
// every palette.
//   node --test tests/chrome-signature.test.mjs
import { test } from "node:test";
import { join } from "node:path";
import { FIX, T, palettesUnderTest, cli } from "./helpers.mjs";

for (const fixture of ["signatures-speaker.json", "signatures-reading.json"]) {
  for (const palette of palettesUnderTest) {
    test(`${fixture} passes every check in ${palette} (Chrome)`, T, () => cli([join(FIX, fixture), "--palette", palette, "--brand", "none"]));
  }
}
