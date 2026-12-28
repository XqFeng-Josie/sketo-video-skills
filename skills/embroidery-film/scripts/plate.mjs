// node plate.mjs [names…] [--look garden] [--size 4] [--out motifs.png]: draws motifs flat, side by side, to choose from.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { placer } from "./geo.mjs";
import { LOOKS } from "./looks.mjs";
import { MOTIFS, motif } from "./motifs.mjs";
import { sew } from "./parts.mjs";
import { Cloth } from "./stitches.mjs";
import { NoChrome, drawFlat, openStudio } from "./studio.mjs";

const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, look = val("--look", "garden"), size = Number(val("--size", 4)), out = resolve(val("--out", "motifs.png")), names = args.length ? args : Object.keys(MOTIFS), L = LOOKS[look], odd = names.filter((n) => !MOTIFS[n]);
if (!L || odd.length || !(size > 0)) { console.error(!L ? `There is no look "${look}". There are ${Object.keys(LOOKS).join(", ")}.` : odd.length ? `There is no motif ${odd.join(", ")}. There are ${Object.keys(MOTIFS).join(", ")}.` : "--size must be a number, in units."); process.exit(1); }
try {
  const studio = await openStudio(); try {
    const half = size * 0.6, pictures = names.map((n) => { const cloth = new Cloth({ w: size * 1.6, h: size * 1.6, weight: L.weight ?? 1, seed: n }); for (const p of motif(n, { size }, n).parts) sew(cloth, p, placer({ size })); return { title: n, sewn: cloth.sewn, cloth: L.cloth.color, colors: (t) => L.threads[{ soft: L.soft, words: L.words }[t] ?? t] ?? t, view: { x0: -half, x1: half, y0: -half, y1: half }, w: names.length > 8 ? 230 : 420 }; });
    writeFileSync(out, await drawFlat(studio, pictures, { across: names.length > 8 ? 8 : 4 })); console.log(out);
  } finally { studio.close(); }
} catch (e) { console.error(e.message); process.exit(e instanceof NoChrome ? 2 : 3); }
