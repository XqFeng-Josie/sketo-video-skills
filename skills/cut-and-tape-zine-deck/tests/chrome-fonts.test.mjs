// Every non-default font pairing on the conformance decks and the taped-cards fixtures, through runCli
// with the export and every check. Chrome runs skip without Chrome.
//   node --test tests/chrome-fonts.test.mjs
import { test } from "node:test";
import { join } from "node:path";
import style from "../scripts/style.mjs";
import { FIX, T, cli } from "./helpers.mjs";

const FIXTURES = ["conformance-speaker.json", "conformance.json", "signatures-speaker.json", "signatures-reading.json"];
for (const fonts of Object.keys(style.fonts).filter((f) => f !== style.defaults.fonts)) {
  for (const fixture of FIXTURES) {
    test(`${fixture} passes with the ${fonts} fonts (Chrome)`, T, () => cli(join(FIX, fixture), ["--fonts", fonts, "--brand", "none"]));
  }
}
