// Writes tests/fixtures/mosaic.json and mosaic-reading.json: every mosaic tile count at the mosaic limits.
//   node tests/make-mosaic-fixtures.mjs tests/fixtures
import { writeFileSync } from "node:fs";
const W = "Pilot sites recovered their cost within the first quarter and kept every alert quiet enough for night shifts across all four regions".split(" ");
const w = (n, off = 0) => { const out = []; for (let i = 0; i < n; i++) out.push(W[(i + off) % W.length]); const t = out.join(" "); return t[0].toUpperCase() + t.slice(1); };
const item = (i, value, body) => ({ title: w(6, i * 3), body: w(body, i * 5) + ".", ...(value ? { value } : {}) });
const deck = (reading) => {
  const B = reading ? 24 : 16;
  const base = (n, items, statement) => ({ layout: "mosaic", kicker: w(6, n), title: w(10, n * 2), items, ...(statement ? { statement: w(16, 7) + "." } : {}), footnote: w(20, 3) + ".", ...(reading ? { body: w(60, 1) + "." } : {}), steps: true });
  return {
    title: `Mosaic limits, ${reading ? "reading" : "speaker"}`, lang: "en", footer: "Figures are illustrative.", brand: false,
    style: { density: reading ? "reading" : "speaker" },
    slides: [
      base(3, [item(0, "$1,142.5", B), item(1, "99.71%", B)]),
      base(3, [item(0, "$1,142.5", B)], true),
      base(4, [item(0, "$142,500", B), item(1, null, B), item(2, "12,345.6", B)]),
      base(5, [item(0, "$1,142.5", B), item(1, "88.8888%", B), item(2, null, B), item(3, "1,000.00", B)]),
      base(5, [item(0, "$142,500", B), item(1, null, B), item(2, "7x", B)], true),
      base(6, [item(0, "$1,142.5", B), item(1, "99.71%", B), item(2, null, B), item(3, "$30,000K", B)], true),
      base(6, [item(0, null, B), item(1, null, B), item(2, null, B), item(3, null, B)], true),
    ],
  };
};
const dir = process.argv[2];
writeFileSync(`${dir}/mosaic.json`, JSON.stringify(deck(false), null, 2) + "\n");
writeFileSync(`${dir}/mosaic-reading.json`, JSON.stringify(deck(true), null, 2) + "\n");
