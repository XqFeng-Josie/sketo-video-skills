// daisy-classroom-deck in Chrome, part 1: both shared conformance decks in every palette, through the
// full export and every check (runCli exit 0).
//   node --test tests/chrome-conformance.test.mjs          (skips without Chrome)
//   DC_FAST=1 node --test tests/chrome-conformance.test.mjs (default palette only)
import { test } from "node:test";
import { join } from "node:path";
import { FIX, T, palettesUnderTest, cli } from "./helpers.mjs";

for (const fixture of ["conformance.json", "conformance-speaker.json"]) {
  for (const palette of palettesUnderTest) {
    test(`${fixture} passes every check in ${palette} (Chrome)`, T, () => cli([join(FIX, fixture), "--palette", palette, "--brand", "none"]));
  }
}
