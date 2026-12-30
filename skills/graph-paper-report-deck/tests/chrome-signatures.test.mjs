// The square-index fixtures at their limits (both densities) through runCli with the export and every
// check, in every palette. Chrome runs skip without Chrome.
//   node --test tests/chrome-signatures.test.mjs     (GP_FAST=1: only the default palette)
import { test } from "node:test";
import { join } from "node:path";
import { FIX, T, PALETTE_NAMES, cli } from "./helpers.mjs";

for (const fixture of ["signatures-speaker.json", "signatures-reading.json"]) {
  for (const palette of PALETTE_NAMES) {
    test(`${fixture} passes every check in ${palette} (Chrome)`, T, () => cli(join(FIX, fixture), ["--palette", palette, "--brand", "none"]));
  }
}
