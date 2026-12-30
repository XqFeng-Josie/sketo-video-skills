import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { area } from "../scripts/kit/hard.mjs";
import { make } from "../scripts/kit/make.mjs";
import { crossing, merge } from "../scripts/kit/merge.mjs";
import { Type } from "../scripts/letters.mjs";
import { LOOKS } from "../scripts/looks.mjs";
import { load } from "../scripts/load.mjs";
import { readSpec } from "../scripts/spec.mjs";
import { inspectThing, readThing } from "../scripts/thing.mjs";

const SET = new URL("../assets/things/", import.meta.url), FONTS = new URL("../assets/fonts/", import.meta.url).pathname, ball = (c, r = 0.2) => ({ kind: "ball", c, r }), of = (...parts) => ({ name: "X", parts });
test("every ready model is sound: nothing hangs in the air, nothing is inside out", () => { for (const f of readdirSync(SET).filter((f) => f.endsWith(".json"))) { const t = JSON.parse(readFileSync(new URL(f, SET), "utf8")); assert.deepEqual(readThing(t), [], f); const m = make(t, { fine: 0.6 }), r = inspectThing(t, m); assert.deepEqual(r.bad, [], f); assert.ok(m.box[0][2] > -1e-3 && Math.abs(m.box[1][2] - 1) < 1e-3, `${f} stands on the floor and is one high`); } });
test("a model that is written wrongly gets told what and where", () => {
  for (const [t, says] of [[{}, /at least one part/], [{ parts: [{ paint: "red", shapes: [ball([0, 0, 0.5])] }] }, /"name"/], [of({ paint: "red" }), /exactly one of/], [of({ shapes: [ball([0, 0, 0.5])] }), /no "paint"/], [of({ paint: "mauve", shapes: [ball([0, 0, 0.5])] }), /no paint "mauve"/], [of({ paint: "red", shapes: [{ kind: "blob" }] }), /no shape "blob"/], [of({ paint: "red", shapes: [{ kind: "ball", c: [0, 0] }] }), /a ball needs/], [of({ paint: "red", shapes: [{ kind: "limb", p: [[0, 0, 0, 1]] }] }), /a limb needs/], [of({ paint: "red", shapes: [{ kind: "box", c: [0, 0, 0] }] }), /a box needs/], [of({ paint: "red", shapes: [{ kind: "drum", a: [0, 0, 0] }] }), /a drum needs/], [of({ paint: "red", on: "body", shapes: [ball([0, 0, 0.5])] }), /not the name of an earlier part/]]) assert.match(readThing(t).join("\n"), says);
  const look = (t) => { const r = inspectThing(t, make(t)); return [...r.bad, ...r.notes].join("\n"); };
  assert.match(look(of({ paint: "red", shapes: [ball([0, 0, 0.2])] }, { paint: "blue", name: "moon", shapes: [ball([0, 0, 1], 0.1)] })), /"moon" touches nothing/); assert.match(look(of({ paint: "red", shapes: [ball([0, 0, 0.5])] })), /Only one part/);
  assert.match(look(of({ paint: "red", shapes: [{ kind: "limb", p: [[0, 0, 0.05, 0.05], [0.9, 0, 0.9, 0.25]] }] }, { paint: "dark", shapes: [ball([1, -0.2, 1], 0.05)] })), /fall over/); assert.match(look(of({ paint: "red", shapes: [{ kind: "box", c: [0, 0, 0.1], size: [1, 0.2, 0.2] }] }, { paint: "dark", shapes: [ball([0.4, -0.1, 0.05], 0.05)] })), /Measure it by "length"/);
});
test("the letters: all signs a label needs, English and Chinese, in every look", () => { for (const [k, l] of Object.entries(LOOKS)) { const type = new Type([`${FONTS}${l.font}.ttf`, `${FONTS}NotoSansSC-800.ttf`]); assert.deepEqual(type.missing("ABCXYZabcxyz0123456789.,:;!?&’'\"()-–/% ½ éüñøç 多高长大小米公里埃菲尔铁塔"), [], k); assert.deepEqual(type.missing("😀"), ["😀"]); } });
test("Chinese letters are sawn whole: every spot of the front covered once, nothing beside it, in every look", () => { // one in twelve once came out torn
  const type = new Type([`${FONTS}NotoSansSC-800.ttf`]), N = 40;
  for (const { round } of Object.values(LOOKS)) for (const size of [0.084, 0.165]) for (const ch of "流雨第敏鹿画把要吧通温盖曹鲸珠穆朗玛峰彝唆骏嫂努弦阵恤乳偷谓渭贯僧墅") {
    const l = type.line(ch, size), { verts: v, faces: f } = type.solid(ch, size, { round, align: "left" }).mesh, front = [], edges = l.rings.flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length]])); let whole = 0, on = 0, wrong = 0;
    for (let i = 0; i < f.length; i += 3) { const p = [f[i] * 3, f[i + 1] * 3, f[i + 2] * 3]; if (p.every((k) => v[k + 1] === 0)) front.push(p.map((k) => [v[k] + l.x0, v[k + 2]])); }
    for (let j = 0; j < N; j++) { const y = l.y0 + ((j + 0.6173) / N) * (l.y1 - l.y0), cuts = edges.filter(([a, b]) => a[1] <= y !== b[1] <= y).map(([a, b]) => a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])), near = front.filter((t) => Math.min(t[0][1], t[1][1], t[2][1]) <= y && Math.max(t[0][1], t[1][1], t[2][1]) >= y);
      for (let i = 0; i < N; i++) { const x = l.x0 + ((i + 0.2917) / N) * (l.x1 - l.x0), side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]), hits = near.filter(([a, b, c]) => { const s = [side(a, b), side(b, c), side(c, a)]; return s.every((q) => q > 0) || s.every((q) => q < 0); }).length, inn = cuts.filter((q) => q > x).length % 2; whole += inn; on += hits ? 1 : 0; if (hits > 1 || (hits && !inn)) wrong++; } }
    const rim = l.rings.reduce((s, r) => s + r.reduce((t, p, i) => { const q = r[(i + 1) % r.length]; return t + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0), 0) * Math.min(round, 0.009), least = 1 - (rim * 1.15) / Math.abs(l.rings.reduce((s, r) => s + area(r), 0));
    assert.ok(wrong <= whole * 0.02, `${ch} at ${size}, edge ${round}: ${wrong} of ${whole} spots are wrong`); assert.ok(on / whole > least - 0.06, `${ch} at ${size}, edge ${round}: only ${(on / whole).toFixed(2)} is there`);
  }
});
test("strokes laid over each other are joined without losing any", () => { const f = new Type([`${FONTS}NotoSansSC-800.ttf`]).fonts[0], big = (ch) => f.glyph(ch).rings.reduce((s, r) => s + area(r), 0); for (const [ch, size] of [["流", 0.4601], ["鸟", 0.4156], ["有", 0.4606], ["错", 0.5479], ["营", 0.5309]]) assert.ok(Math.abs(Math.abs(big(ch)) - size) < 0.004, `${ch} ${big(ch)}`); });
/** How a part looks from where the viewer stands: { long, wide } of its outline, along and across the way it runs. */
function seen(m, turn, part) {
  const a = (turn * Math.PI) / 180, p = []; for (let i = 0; i < part.verts.length; i += 3) p.push([part.verts[i] * Math.cos(a) - part.verts[i + 1] * Math.sin(a), part.verts[i + 2]]);
  const mx = p.reduce((s, q) => s + q[0], 0) / p.length, mz = p.reduce((s, q) => s + q[1], 0) / p.length; let xx = 0, xz = 0, zz = 0; for (const [x, z] of p) { xx += (x - mx) ** 2; xz += (x - mx) * (z - mz); zz += (z - mz) ** 2; }
  const t = 0.5 * Math.atan2(2 * xz, xx - zz), span = (c, s) => { let lo = 9, hi = -9; for (const [x, z] of p) { const v = x * c + z * s; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; }; return { long: span(Math.cos(t), Math.sin(t)), wide: span(-Math.sin(t), Math.cos(t)) };
}
test("the Triceratops' frill is a broad shield from where the viewer stands, not a disc on edge", () => {
  const t = JSON.parse(readFileSync(new URL("triceratops.json", SET), "utf8")), m = make(t, { fine: 0.6 }), f = m.parts.find((p) => p.paint === "orange"), { long, wide } = seen(m, t.turn, f), tall = m.box[1][2];
  assert.ok(wide / long > 0.45, `${wide.toFixed(2)} wide and ${long.toFixed(2)} long: a stick`); assert.ok(wide * long > 0.1 * tall, `only ${(wide * long).toFixed(3)} of it shows`);
});
test("a part can have a color of its own", () => { assert.deepEqual(readThing(of({ paint: "#BDD5C2", shapes: [ball([0, 0, 0.5])] })), []); assert.match(readThing(of({ paint: "#BDD", shapes: [ball([0, 0, 0.5])] })).join(), /or a color such as/); });
test("the model in the instructions passes the check it teaches", () => { const doc = readFileSync(new URL("../references/new-model.md", import.meta.url), "utf8"), t = JSON.parse(doc.match(/```json\n([\s\S]+?)```/)[1]); assert.deepEqual(readThing(t), []); const r = inspectThing(t, make(t)); assert.deepEqual([...r.bad, ...r.notes], []); });
test("measured by its length: a whale lies down, a person is shown by height and the film says so", async () => {
  const one = async (model, size) => { const q = readSpec({ story: "line-up", things: [{ name: "A", model, length: size, source: "x" }, { name: "B", model: "ocean-liner", length: "30 m", source: "x" }, { name: "C", model: "ocean-liner", length: "36 m", source: "x" }] }, "."), r = await load(q); return { it: r.items[0], notes: q.notes.join("\n") }; };
  const whale = await one("whale", "25 m"); assert.equal(whale.it.way, "length"); assert.ok(whale.it.o.left + whale.it.o.right > 1.5, "longer than high");
  const tower = await one("tower", "20 m"); assert.equal(tower.it.way, "height"); assert.match(tower.notes, /height/);
});
test("a logo whose strokes overlap is cut as one piece, with its true holes", () => {
  const sq = (x, y, w, h = w) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], sizes = (rings) => merge(rings).map((r) => +area(r).toFixed(6)).sort((a, b) => b - a);
  assert.deepEqual(sizes([sq(0, 0, 2), sq(1, 1, 2)]), [7]); assert.deepEqual(sizes([sq(0, 0, 2), sq(2, 0, 2)]), [8]); assert.deepEqual(sizes([sq(0, 0, 5, 1), sq(4, 0, 1, 5), sq(0, 4, 5, 1), sq(0, 0, 1, 5)]), [25, -9]);
  assert.equal(crossing([sq(0, 0, 5), sq(1, 1, 2)]), false, "a hole is not an overlap"); assert.equal(crossing([sq(0, 0, 2), sq(1, 1, 2)]), true);
});
