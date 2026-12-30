// Writes the placard fixtures at their limits (tests/fixtures/signatures-{speaker,reading}.json).
//   node tests/make-fixtures.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { PLACARD } from "../scripts/layouts.mjs";

const POOL = "Every branch stays open on Sundays and late on weeknights so working families can borrow, study and print when they are free".split(" ");
const n = (k, off = 0) => Array.from({ length: k }, (_, i) => POOL[(i + off) % POOL.length]).join(" ");
for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
  const full = {
    layout: "placard", kicker: "bring a neighbour on the day", text: "Seven days. One vote. Every branch.",
    points: [n(PLACARD.pointWords[k], 0), n(PLACARD.pointWords[k], 3)],
    ribbon: "Vote yes on Measure Four, keep libraries opened",
    footnote: n(20, 1), ...(k ? { body: n(60, 2) } : {}),
  };
  const deck = {
    title: "Placard limits",
    lang: "en",
    style: { density },
    footer: "Westbrook Library Levy fixture",
    brand: false,
    slides: [
      { layout: "title", title: "Placards at their limits", subtitle: "Every field at its maximum." },
      full,
      { layout: "placard", kicker: "bring a neighbour", text: "Seven days. One vote.", points: ["Polls open 7 am to 8 pm. Drop boxes at all six branches from 12 October.", "Not registered? Any branch desk signs you up until 18 October."], ribbon: "Yes on 4 · Vote 2 November" },
      { layout: "placard", text: "Yes" },
      { layout: "placard", text: "Extraordinarily unconventional", kicker: "no ribbon here", points: ["One point only."] },
      { layout: "placard", text: "Six words that will not stack", ribbon: "Short line" },
      { ...full, kicker: undefined },
      { layout: "closing", title: "Done", contact: "team@example.com" },
    ],
  };
  writeFileSync(join(import.meta.dirname, "fixtures", `signatures-${density}.json`), JSON.stringify(deck, null, 2) + "\n");
}
console.log("wrote signatures-speaker.json and signatures-reading.json");
