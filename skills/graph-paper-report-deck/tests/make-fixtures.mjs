// Writes the square-index fixtures at their limits (tests/fixtures/signatures-{speaker,reading}.json).
//   node tests/make-fixtures.mjs
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { INDEX } from "../scripts/layouts.mjs";

const POOL = "Repair counters keep shoppers coming back to the high street long after the sale closes and the shelves empty out".split(" ");
const n = (k, off = 0) => Array.from({ length: k }, (_, i) => POOL[(i + off) % POOL.length]).join(" ");
const LABELS = ["Repair counters!", "Tool libraries!!", "Quiet hours here", "Paper packaging!", "Rooms for hire!!", "Refill stations!"].map((l) => l.slice(0, 16));
for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
  const full = (of) => ({
    layout: "square-index", kicker: n(6, 2), title: n(INDEX.title - 1, 4) + " *next*", of,
    data: LABELS.slice(0, INDEX.max[k]).map((label, i) => ({ label, value: Math.max(0, of - 3 * i - 1), note: n(INDEX.note, i) })),
    footnote: n(20, 1), ...(k ? { body: n(60, 2) } : {}),
  });
  const deck = {
    title: "Square index limits",
    lang: "en",
    style: { density },
    footer: "Fixture",
    brand: false,
    slides: [
      { layout: "title", title: "Square indexes at their limits", subtitle: "Every field at its maximum." },
      { layout: "section", title: "Counted in grid squares" },
      full(INDEX.cells),
      { layout: "square-index", title: "What shops *borrow* next", kicker: "Five signals for 2027", of: 12, data: [
        { label: "Repair counters", value: 11, note: "Retailers fix what they sold." },
        { label: "Rooms by the hr", value: 9, note: "One room: café, studio, class." },
        { label: "Tool libraries", value: 8, note: "Borrowed drills, not bought ones." },
        { label: "Quiet hours", value: 6, note: "Lights and music down at night." },
        { label: "Paper packaging", value: 5.5, note: "Moulded pulp in place of foam." },
      ] },
      { layout: "square-index", title: "Yes", data: [{ label: "A", value: 2 }, { label: "Extraordinarily", value: 3 }] },
      { layout: "square-index", title: "Revenue by shop, *thousands*", unit: "£k", data: [
        { label: "Leeds", value: 342.5, highlight: true }, { label: "York", value: 118 }, { label: "Hull", value: 64 }, { label: "Bradford", value: 12.25 },
      ] },
      full(INDEX.cells),
      { layout: "closing", title: "Done", contact: "team@example.com" },
    ],
  };
  deck.slides[6] = { ...full(INDEX.cells), data: full(INDEX.cells).data.slice(0, 2), title: "Two rows with a long headline of ten words" };
  writeFileSync(join(import.meta.dirname, "fixtures", `signatures-${density}.json`), JSON.stringify(deck, null, 2) + "\n");
}
console.log("wrote signatures-speaker.json and signatures-reading.json");
