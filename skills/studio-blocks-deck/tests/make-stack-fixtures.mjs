// Writes tests/fixtures/stacked.json and stacked-reading.json: stacked-blocks with 3, 4 and 5 blocks at the
// signature's own limits (labels 4 words, lines 12 / 18 words, 10 with 5 blocks in speaker, title 10 words), with every common extra.
//   node tests/make-stack-fixtures.mjs tests/fixtures
import { writeFileSync } from "node:fs";
const W = "Studio teams sketch fast prototypes then review every launch with partners before shipping clear brand systems across print web and motion".split(" ");
const w = (n, off = 0) => { const out = []; for (let i = 0; i < n; i++) out.push(W[(i + off) % W.length]); const t = out.join(" "); return t[0].toUpperCase() + t.slice(1); };
const block = (i, line) => ({ title: w(4, i * 3), body: w(line, i * 5) + "." });
const deck = (reading) => {
  const L = reading ? 18 : 12, L5 = reading ? 18 : 10;
  const base = (items, extra) => ({ layout: "stacked-blocks", kicker: w(6, 2), title: w(10, items.length), items, ...(extra ? { extra } : {}), footnote: w(20, 3) + ".", ...(reading ? { body: w(60, 1) + "." } : {}), steps: true });
  return {
    title: `Stacked blocks at the limits, ${reading ? "reading" : "speaker"}`, lang: "en", footer: "Figures are illustrative.", brand: false,
    style: { density: reading ? "reading" : "speaker" },
    slides: [
      base([block(0, L), block(1, L), block(2, L)]),
      base([block(0, L), block(1, L), block(2, L), block(3, L)]),
      base([block(0, L5), block(1, L5), block(2, L5), block(3, L5)], [block(4, L5)]),
      { ...base([block(5, L), block(6, L)], [block(7, L)]), kicker: undefined, footnote: undefined, steps: undefined },
    ],
  };
};
const dir = process.argv[2];
writeFileSync(`${dir}/stacked.json`, JSON.stringify(deck(false), null, 2) + "\n");
writeFileSync(`${dir}/stacked-reading.json`, JSON.stringify(deck(true), null, 2) + "\n");
