// node trace.mjs drawing.svg [--look garden] [--out drawing.json]: turns the shapes of an SVG into parts to sew, as a first draft to improve by hand.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { areaOf, box, clamp, lengthOf, simplify } from "./geo.mjs";
import { LOOKS } from "./looks.mjs";
import { NoChrome, openStudio } from "./studio.mjs";

const r1 = (v) => Math.round(v * 10) / 10, rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** The thread of a look that comes closest to a color. */
export function nearest(hex, look) { const c = rgb(hex); return Object.entries(look.threads).map(([k, h]) => { const t = rgb(h), m = (c[0] + t[0]) / 2; return [k, Math.sqrt((2 + m / 256) * (c[0] - t[0]) ** 2 + 4 * (c[1] - t[1]) ** 2 + (2 + (255 - m) / 256) * (c[2] - t[2]) ** 2)]; }).sort((a, b) => a[1] - b[1])[0]; }

/** A first choice of stitch for a shape in a box 100 wide: polys (outer edge first, then holes) or an open line with its width. */
export function stitchFor({ polys, line, width = 1 }) {
  if (line) return { stitch: "stem", line, ...(width > 1.6 ? { rows: Math.min(5, Math.round(width / 1.3)) } : {}), size: 0.6 };
  const poly = polys.length > 1 ? polys : polys[0], b = box(polys), p = polys[0]; let xx = 0, yy = 0, xy = 0; for (const [x, y] of p) { xx += (x - b.cx) ** 2; yy += (y - b.cy) ** 2; xy += (x - b.cx) * (y - b.cy); }
  const axis = (0.5 * Math.atan2(2 * xy, xx - yy) * 180) / Math.PI, wide = (2 * Math.abs(areaOf(p))) / (lengthOf(p, true) || 1), long = Math.max(b.w, b.h), slim = long > wide * 3.2;
  if (long < 4.5) return { stitch: "satin", poly, dir: 0, puff: 1 }; // an eye, a dot, a button
  if (wide < 13) return { stitch: "satin", poly, dir: Math.round(slim ? axis + 90 : axis), puff: r1(clamp(wide * 0.22, 0.6, 3)) }; // threads across a narrow shape, along a compact one
  return { stitch: "fill", poly, dir: Math.round(axis), puff: 2 };
}

/** Every visible shape of an SVG, in order, as { color, polys } or { color, line, width }, in a box 100 wide with its middle at 0,0. */
export async function readShapes(studio, svg) {
  const list = await studio.run(function (text) {
    const doc = new DOMParser().parseFromString(text, "image/svg+xml"), root = doc.documentElement; if (root.nodeName !== "svg") throw new Error("this isn't an SVG file");
    for (const e of [...doc.querySelectorAll("script, foreignObject, image, style[href], animate, set, iframe")]) e.remove(); for (const e of [root, ...root.querySelectorAll("*")]) for (const a of [...e.attributes]) if (/^on/i.test(a.name) || (/href$/i.test(a.name) && !a.value.startsWith("#"))) e.removeAttribute(a.name); // only its shapes are wanted
    document.body.append(document.adoptNode(root)); const hex = (c) => { const m = c.match(/[\d.]+/g); return !m || (m.length > 3 && +m[3] < 0.1) || c === "none" ? null : "#" + m.slice(0, 3).map((v) => Math.round(+v).toString(16).padStart(2, "0")).join(""); }, out = [];
    for (const el of root.querySelectorAll("path, rect, circle, ellipse, polygon, polyline, line")) {
      if (el.closest("defs, clipPath, mask, symbol, pattern, marker")) continue; const s = getComputedStyle(el); if (s.display === "none" || s.visibility === "hidden" || +s.opacity < 0.1) continue; const L = el.getTotalLength(), m = el.getCTM(); if (!(L > 0)) continue; const n = Math.min(1200, Math.max(48, Math.round(L * 2))), step = L / n, runs = [[]]; let was = null;
      for (let i = 0; i <= n; i++) { const p = el.getPointAtLength(i * step); if (was && Math.hypot(p.x - was.x, p.y - was.y) > step * 2.5) runs.push([]); runs.at(-1).push([m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f]); was = p; }
      const lines = runs.filter((q) => q.length > 2), fill = s.fill.startsWith("url") ? "#888888" : hex(s.fill), stroke = s.stroke.startsWith("url") ? "#888888" : hex(s.stroke), k = Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)), open = /^(line|polyline)$/.test(el.nodeName); if (fill && !open) out.push({ color: fill, polys: lines }); if (stroke) for (const line of lines) out.push({ color: stroke, line, width: parseFloat(s.strokeWidth) * k }); }
    root.remove(); return out;
  }, svg); if (!list.length) throw new Error("there are no shapes in it; convert text to outlines and try again");
  const b = box(list.flatMap((s) => s.polys ?? [s.line])), k = 96 / Math.max(b.w, b.h), put = (p, close) => { const q = simplify(p.map(([x, y]) => [(x - b.cx) * k, (y - b.cy) * k]), 0.22); if (close && q.length > 3 && Math.hypot(q[0][0] - q.at(-1)[0], q[0][1] - q.at(-1)[1]) < 0.5) q.pop(); return q.map((v) => v.map(r1)); };
  return list.map((s) => (s.polys ? { color: s.color, polys: s.polys.map((p) => put(p, true)).filter((p) => p.length > 2 && Math.abs(areaOf(p)) > 0.6).sort((p, q) => Math.abs(areaOf(q)) - Math.abs(areaOf(p))) } : { color: s.color, line: put(s.line), width: s.width * k })).filter((s) => (s.polys ? s.polys.length : s.line.length > 1));
}

export async function trace(studio, svg, look) { return (await readShapes(studio, svg)).map((s) => { const { stitch, ...rest } = stitchFor(s), [thread, off] = nearest(s.color, look); return { part: { stitch, thread, ...rest }, color: s.color, off }; }); }

async function main(args) {
  const val = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; }, name = val("--look", "garden"), out = resolve(val("--out", "drawing.json")), [file] = args, look = LOOKS[name]; if (!look || !file || !existsSync(file)) { console.error(!look ? `There is no look "${name}". There are ${Object.keys(LOOKS).join(", ")}.` : file ? `There is no ${file}.` : "Say which drawing: node scripts/trace.mjs drawing.svg --look garden --out drawing.json"); return 1; }
  const studio = await openStudio(); try {
    const list = await trace(studio, readFileSync(file, "utf8"), look); if (list.length > 60) console.log(`${list.length} shapes are a lot for a needle. Under 25 looks better: merge or drop the small ones.`); writeFileSync(out, `{ "parts": [\n${list.map((q) => `  ${JSON.stringify(q.part)}`).join(",\n")}\n] }\n`);
    console.log(`${out}\n${list.map((q, i) => `  ${String(i).padStart(2)}  ${q.part.stitch.padEnd(6)} ${q.part.thread.padEnd(6)} was ${q.color}${q.off > 110 ? "  (no thread comes close: give a color of its own)" : ""}`).join("\n")}\nIt is a first draft. In piece.json: { "parts": "${out.split(/[\\/]/).at(-1)}", "as": "main" }. Then give the large shapes a direction and several threads: references/drawing.md says how.`); return 0;
  } finally { studio.close(); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main(process.argv.slice(2)).then((c) => process.exit(c), (e) => { console.error(`This drawing can't be read: ${e.message.split("\n")[0]}`); process.exit(e instanceof NoChrome ? 2 : 3); });
