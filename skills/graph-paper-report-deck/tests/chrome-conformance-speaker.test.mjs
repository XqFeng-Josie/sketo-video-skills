// conformance-speaker.json (the shared conformance deck, every limit at its speaker maximum) through runCli
// with the export and every check, in every palette. Chrome runs skip without Chrome.
//   node --test tests/chrome-conformance-speaker.test.mjs     (GP_FAST=1: only the default palette)
import { test } from "node:test";
import { join } from "node:path";
import { FIX, T, PALETTE_NAMES, cli } from "./helpers.mjs";

for (const palette of PALETTE_NAMES) {
  test(`conformance-speaker.json passes every check in ${palette} (Chrome)`, T, () => cli(join(FIX, "conformance-speaker.json"), ["--palette", palette, "--brand", "none"]));
}
