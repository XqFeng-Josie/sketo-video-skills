// Writes tests/fixtures/signatures-speaker.json and signatures-reading.json: the index table at every row
// count it takes (3 to 7 rows in speaker, 3 to 8 in reading), each at its own word limits, with and without the meta column, a
// marked row and custom column heads.
//   node tests/make-fixtures.mjs tests/fixtures
import { writeFileSync } from "node:fs";
import { INDEX_LIMITS } from "../scripts/layouts.mjs";

const W = "Readings arrive every minute and the team reviews each anomaly before customers see it so most leaks are fixed within a working day".split(" ");
const w = (n, off = 0) => { const out = []; for (let i = 0; i < n; i++) out.push(W[(i + off) % W.length]); const t = out.join(" "); return t[0].toUpperCase() + t.slice(1); };
const cap = (table, n) => table[Object.keys(table).map(Number).find((k) => n <= k)];
const META = ["Ref. 2026-114-A/88", "SKU 4471-0093-22-B", "Q3 2026, all regions", "$1,142,500 per year"];

function deck(density) {
  const reading = density === "reading";
  const lim = INDEX_LIMITS.body[density];
  const row = (n, j, { meta = true, no } = {}) => ({
    title: w(cap(INDEX_LIMITS.term[density], n), j * 3),
    body: w(cap(lim, n), j * 5) + ".",
    ...(meta ? { meta: META[j % META.length] } : {}),
    ...(no ? { no } : {}),
  });
  const table = (n, opts = {}, extra = {}) => {
    const rows = Array.from({ length: n }, (_, j) => row(n, j, opts));
    return { layout: "index-table", kicker: w(6, n), title: w(10, n * 2), items: rows.slice(0, 4), ...(n > 4 ? { extra: rows.slice(4) } : {}),
      footnote: w(20, 3) + ".", ...(reading ? { body: w(60, 1) + "." } : {}), steps: true, ...extra };
  };
  return {
    title: `Index table limits, ${density}`, lang: "en", footer: "Figures are illustrative.", brand: false,
    style: { density },
    slides: [
      { layout: "title", title: "Index tables at their limits", subtitle: "Every row count, every column, every field at its maximum." },
      table(3),
      table(4, {}, { mark: 2, labels: { no: "Item", title: "Material", body: "How it is used", meta: "Supplier" } }),
      table(6, { meta: false }, { mark: 6 }),
      table(INDEX_LIMITS.rows[density][1]), // the most rows the density takes
      table(7, {}, { mark: 1 }),
      table(5, { no: "A.12" }),
      { layout: "closing", title: "End of the index", contact: "index@example.com" },
    ],
  };
}

const dir = process.argv[2];
for (const d of ["speaker", "reading"]) writeFileSync(`${dir}/signatures-${d}.json`, JSON.stringify(deck(d), null, 2) + "\n");
