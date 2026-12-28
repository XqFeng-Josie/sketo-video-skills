// Quick tests: no Blender, no Chrome.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LETTERS, before, fades, readingTime } from "../scripts/checks.mjs";
import { areaOf, box, contours, ellipse, insideOf, lengthOf, oval, ovalAt, parsePath, placer, rng, spine, through, walk } from "../scripts/geo.mjs";
import { layered, letter, strokes } from "../scripts/letters.mjs";
import { LOOKS, NAMES } from "../scripts/looks.mjs";
import { MOTIFS, motif } from "../scripts/motifs.mjs";
import { Film, camera } from "../scripts/blend/scene.mjs";
import { LONG, pick, work } from "../scripts/needle.mjs";
import { FIELDS, STITCHES, sew } from "../scripts/parts.mjs";
import { clock, covered, shapeOf, shots } from "../scripts/plan.mjs";
import { CLEAR, check, slug, stands } from "../scripts/spec.mjs";
import { ENDS, HOOPS, VIEW, stage } from "../scripts/stage.mjs";
import { Cloth, across, chain, fill, knots, split } from "../scripts/stitches.mjs";
import { GRID, STORIES } from "../scripts/stories.mjs";
import { contrast, isHex } from "../scripts/sketo-lint/color.mjs";

const sheep = () => ({ title: "Year of the Sheep", story: "greeting", look: "vermilion", steps: [{ motif: "sheep", as: "main" }, { motif: "lamb", as: "beside" }, { words: "Year of the Sheep" }] });
const problems = (o) => check(o).errors.join("\n");

test("paths: lines, curves, arcs and closing", () => {
  const [sq] = parsePath("M0 0h10v10H0z"); assert.equal(sq.closed, true); assert.equal(Math.abs(areaOf(sq.pts)), 100);
  const [c] = parsePath("M50,0 A50,50 0 1 1 -50,0 A50,50 0 1 1 50,0 Z"); assert.ok(Math.abs(Math.abs(areaOf(c.pts)) - Math.PI * 2500) < 40);
  assert.equal(parsePath("M0 0L1 1M5 5L6 6").length, 2); assert.throws(() => parsePath("L1 1 2")); assert.throws(() => parsePath("M0 0 C1 1 2"));
});
test("a line that is given several threads takes one, and doesn't fail", () => { for (const stitch of ["back", "split", "running", "couch", "stem", "chain", "blanket"]) { const cloth = new Cloth({ w: 6, h: 6 }); sew(cloth, { stitch, thread: ["stone", "snow"], tie: "gold", line: [[-30, 0], [0, 10], [30, 0]] }, placer({ size: 3 })); assert.ok(cloth.sewn.length > 3 && cloth.sewn.every((q) => typeof q.thread === "string"), stitch); } });
test("inside, walking and the middle line of a stroke", () => {
  const ring = insideOf([ellipse(0, 0, 10), ellipse(0, 0, 5)]); assert.equal(ring(7, 0), true); assert.equal(ring(2, 0), false);
  const w = walk([[0, 0], [10, 0]], 1); assert.equal(w.length, 11); assert.ok(Math.abs(w[3][0] - 3) < 1e-9);
  const bar = spine([[[0, 0], [4, 0], [4, 0.5], [0, 0.5]]], 60); assert.ok(bar.length >= 1); assert.ok(Math.max(...bar.map((l) => lengthOf(l.pts))) > 3);
  const a = new Float32Array(400); for (let y = 5; y < 15; y++) for (let x = 5; x < 15; x++) a[y * 20 + x] = 1; assert.ok(Math.abs(Math.abs(areaOf(contours(a, 20, 20, 0.5, (x, y) => [x, y])[0])) - 100) < 6);
  assert.ok(ovalAt(...oval(6, 4)[17], 6, 4) > 0.999 && ovalAt(...oval(6, 4)[17], 6, 4) < 1.001);
});
test("chance is the same every time", () => { const a = rng("x"), b = rng("x"); for (let i = 0; i < 20; i++) assert.equal(a(), b()); assert.notEqual(rng("x")(), rng("y")()); });

test("stitches stay inside their shape, end in the cloth and lie over what came before", () => {
  const c = new Cloth({ w: 6, h: 6 }), disc = ellipse(0, 0, 1), inside = insideOf([ellipse(0, 0, 1.04)]);
  fill(c, [disc], { thread: "red", flow: { angle: 30 } }); c.settle(); const under = c.sewn.length; assert.ok(under > 40);
  for (const s of c.sewn) for (const [x, y] of [s.pts[0], s.pts.at(-1)]) assert.ok(inside(x, y));
  for (const s of c.sewn) assert.ok(s.pts[0][2] < 0.01 && s.pts.at(-1)[2] < 0.01, "ends go down into the cloth");
  split(c, [[-0.8, 0], [0.8, 0]], { thread: "ink" }); const top = c.sewn.slice(under); assert.ok(top.every((s) => Math.max(...s.pts.map((p) => p[2])) > 0.03), "a line over satin lies on top of it");
});
test("a stitch is never longer than its limit", () => { const c = new Cloth({ w: 8, h: 8 }); fill(c, [[[-3, -1], [3, -1], [3, 1], [-3, 1]]], { thread: "red", flow: { angle: 0 }, max: 1 }); assert.ok(c.sewn.every((s) => s.len <= 1.6)); });
test("satin fills the outside of a bend with short stitches", () => {
  const arc = (r, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI; return [Math.cos(a) * r, Math.sin(a) * r]; }), c = new Cloth({ w: 4, h: 4 }); across(c, [[...arc(0.6), ...arc(0.12).reverse()]], arc(0.36), { thread: "red", most: () => 0.4 });
  const ends = c.sewn.flatMap((s) => [s.pts[0], s.pts.at(-1)]).filter(([x, y]) => Math.hypot(x, y) > 0.55).map(([x, y]) => Math.atan2(y, x)).sort((p, q) => p - q), gaps = ends.slice(1).map((v, i) => (v - ends[i]) * 0.6); assert.ok(Math.max(...gaps.slice(3, -3)) < 0.06, `widest gap ${Math.max(...gaps.slice(3, -3))}`);
});
test("a ring is one stroke without a seam, and a ring with a stem is written in one go", () => {
  const ring = (rx, ry, turn, w) => [ellipse(0, 0, rx, ry, turn, 120), ellipse(0, 0, rx - w, ry - w * 0.8, turn, 120).reverse()], o = spine(ring(0.8, 1, 25, 0.34), 130); assert.equal(o.length, 1, `${o.length} pieces`); assert.ok(o[0].closed); assert.equal(strokes(o).length, 1);
  const outer = [[-0.6, 1.6], [-0.6, 0], ...Array.from({ length: 60 }, (_, i) => { const a = Math.PI + ((i + 1) / 61) * Math.PI * 1.5; return [Math.cos(a) * 0.6, Math.sin(a) * 0.6]; }), [0, 0.6], [-0.3, 0.6], [-0.3, 1.6]], hole = ellipse(0.02, 0, 0.3, 0.3, 0, 60).reverse(), all = strokes(spine([outer, hole], 130)); assert.equal(all.filter((l) => l.closed).length, 0); assert.ok(Math.max(...all.map((l) => lengthOf(l.pts))) > 3.2, all.map((l) => lengthOf(l.pts).toFixed(1)).join(" "));
});
test("the bar of an A goes under its legs, and the legs under their feet", () => {
  const s = (name, a, b, r, free) => ({ name, pts: Array.from({ length: 41 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 40, a[1] + ((b[1] - a[1]) * i) / 40]), r: Array(41).fill(r), closed: false, free }); const order = (l) => layered(l).map((q) => q.name), leg = s("leg", [0, 0.1], [0.5, 2], 0.1, [false, true]), leg2 = s("leg2", [1, 0.1], [0.5, 2], 0.1, [false, true]), bar = s("bar", [0.22, 0.8], [0.78, 0.8], 0.08, [false, false]), foot = s("foot", [-0.3, 0], [0.3, 0], 0.06, [true, true]);
  const o = order([foot, leg, bar, leg2]); assert.ok(o.indexOf("bar") < o.indexOf("leg") && o.indexOf("bar") < o.indexOf("leg2") && o.indexOf("leg") < o.indexOf("foot"), o.join(" "));
});
test("letters are written as a hand does: an S from its top, a bar from the left, an arch from its first foot", () => {
  const ribbon = (mid, r = 0.16) => { const n = mid.length, side = (s) => mid.map(([x, y], i) => { const [a, b] = [mid[Math.max(0, i - 1)], mid[Math.min(n - 1, i + 1)]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [x - (s * r * (b[1] - a[1])) / l, y + (s * r * (b[0] - a[0])) / l]; }); return [...side(1), ...side(-1).reverse()]; }, line = (f) => Array.from({ length: 60 }, (_, i) => f(i / 59));
  const S = line((k) => [1.7 - k + 0.5 * Math.sin(k * Math.PI * 2), 2 - 1.8 * k]), wide = through([[1.72, 0.85], [1.55, 1.2], [1.1, 1.4], [0.5, 1.2], [0.5, 0.8], [1.1, 0.5], [1.3, 0.1], [0.8, -0.2], [0.25, -0.05], [0, 0.3]], false, 12) /* its lower end lies far to the left, and little lower */, bar = line((k) => [1.6 * k, 1]), arch = line((k) => [0.8 - 0.8 * Math.cos(k * Math.PI), 1.4 * Math.sin(k * Math.PI)]);
  for (const [name, mid] of [["S", S], ["a wide s", wide], ["bar", bar], ["arch", arch]]) for (const way of [mid, [...mid].reverse()]) { const got = strokes(spine([ribbon(way)], 130)), [p] = got[0].pts; assert.equal(got.length, 1, name); assert.ok(Math.hypot(p[0] - mid[0][0], p[1] - mid[0][1]) < 0.4, `${name} begins at ${p.map((v) => v.toFixed(2))}, not ${mid[0].map((v) => v.toFixed(2))}`); }
});
test("no cloth shows through where a broad stroke turns into a thin one", () => { // the feet of a u in a script
  const u = [[.394,.41],[.483,.413],[.492,.402],[.454,.344],[.39,.21],[.362,.125],[.363,.091],[.371,.087],[.387,.093],[.425,.125],[.464,.175],[.517,.262],[.533,.265],[.542,.248],[.538,.213],[.526,.19],[.445,.071],[.371,.004],[.329,-.014],[.298,-.015],[.279,-.007],[.265,.006],[.251,.04],[.248,.089],[.167,.013],[.133,-.007],[.083,-.016],[.045,-.002],[.031,.013],[.02,.044],[.024,.133],[.066,.271],[.12,.375],[.137,.391],[.16,.399],[.24,.4],[.25,.39],[.182,.263],[.143,.163],[.131,.117],[.131,.087],[.137,.073],[.148,.069],[.171,.081],[.207,.121],[.335,.348],[.371,.393]].map((q) => q.map((v) => v * 3.6)), c = new Cloth({ w: 9, h: 9 }), inside = insideOf([u]); letter(c, [u], { thread: "snow", tall: 3.6 });
  const seg = c.sewn.map((s) => [s.pts[0], s.pts.at(-1)]), far = (x, y) => Math.min(...seg.map(([a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k); })); let all = 0, open = 0;
  for (let x = 0; x < 2; x += 0.008) for (let y = -0.05; y < 0.5; y += 0.008) if ([[0, 0], [0.03, 0], [-0.03, 0], [0, 0.03], [0, -0.03]].every(([p, q]) => inside(x + p, y + q))) { all++; if (far(x, y) > c.r * 1.2) open++; } assert.ok(all > 4000); assert.ok(open <= 2, `${open} of ${all} points are bare`);
});
test("knots keep their distance and chains stay on their line", () => {
  const c = new Cloth({ w: 4, h: 4 }); knots(c, [ellipse(0, 0, 0.6)], { thread: "snow" }); const m = c.sewn.map((s) => s.pts.at(-1)); assert.ok(m.length > 60); for (let i = 0; i < m.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(m[i][0] - m[j][0], m[i][1] - m[j][1]) > 0.03);
  const d = new Cloth({ w: 4, h: 4 }); chain(d, [[-1, 0], [1, 0]], { thread: "gold" }); assert.ok(d.sewn.every((s) => s.pts.every(([, y]) => Math.abs(y) < 0.1)));
});

test("every motif can be sewn in every look, small and large", () => {
  assert.ok(Object.keys(MOTIFS).length >= 40);
  for (const name of Object.keys(MOTIFS)) for (const size of [1.4, 5]) {
    const { parts } = motif(name, { size }, "t"), c = new Cloth({ w: 9, h: 9 }); for (const p of parts) { assert.ok(STITCHES[p.stitch], `${name}: ${p.stitch}`); for (const k of Object.keys(p)) assert.ok(FIELDS.has(k), `${name}: ${k}`); for (const t of [p.thread, p.outline].flat().filter(Boolean)) assert.ok(NAMES.includes(t) || t === "soft" || t === "words", `${name}: ${t}`); sew(c, p, placer({ size })); }
    assert.ok(c.sewn.length > 3, name); assert.ok(c.sewn.length < 5000, `${name} at ${size}: ${c.sewn.length}`); for (const s of c.sewn) for (const q of s.pts) assert.ok(q.every(Number.isFinite), name); const b = box([c.sewn.flatMap((s) => s.pts)]); assert.ok(Math.max(Math.abs(b.x0), Math.abs(b.x1), Math.abs(b.y0), Math.abs(b.y1)) < size * 0.72, `${name} leaves its box: ${b.x0}, ${b.x1}, ${b.y0}, ${b.y1}`);
  }
});
test("looks: all threads, and words that can be read", () => { assert.ok(Object.keys(LOOKS).length >= 6); for (const [n, l] of Object.entries(LOOKS)) { for (const t of NAMES) assert.ok(isHex(l.threads[t]), `${n}.${t}`); assert.ok(contrast(l.threads[l.words], l.cloth.color) >= 2, `${n}: words ${contrast(l.threads[l.words], l.cloth.color)}`); assert.ok(contrast(l.threads[l.soft], l.cloth.color) >= 1.5, `${n}: soft`); } });
test("for every ending the work lies where the plan has it while it is sewn: needle and camera go by that", () => {
  const first = (v) => v?.f?.[0] ?? v ?? [0, 0, 0];
  for (const end of Object.keys(ENDS)) { const view = () => ({ loc: [0, -3, 24], look: [0, 0, 0], lens: 50, fstop: 0, roll: 0 }), film = stage({ look: LOOKS.garden, format: "16:9", size: [1280, 720], seconds: 6, end, close: 3, sewn: [{ thread: "red", pts: [[0, 0, 0], [0.1, 0, 0.05], [0.2, 0, 0]], r: 0.02, start: 1, grow: 0.1 }], drawn: [], view, seed: "t", ...(end === "jacket" || end === "tote" ? { patch: shapeOf({}), pins: 3.2 } : {}) });
    const by = new Map(film.objects.filter((o) => o.id).map((o) => [o.id, o])), sewn = film.objects.filter((o) => /^sewn/.test(o.id ?? "")); assert.ok(sewn.length, end); let p = by.get(sewn[0].parent), at = [0, 0, 0]; while (p) { const l = first(p.loc); at = at.map((v, i) => v + l[i]); p = by.get(p.parent); } assert.ok(Math.hypot(...at) < 1e-6, `${end}: ${at}`); }
});
test("the camera crosses the cloth without whipping, and doesn't go in and out", () => {
  const one = (name, cx, w = 3, n = 300) => ({ name, kind: "motif", pace: 1, box: box([[[cx - w / 2, -1.5], [cx + w / 2, 1.5]]]), sewn: Array.from({ length: n }, (_, i) => { const x = cx - w / 2 + (w * i) / n; return { thread: "red", pts: [[x, -1.4, 0], [x, 0, 0.05], [x, 1.4, 0]], r: 0.02, len: 0.4, kind: "satin" }; }) });
  for (const cast of [[0, -4.4, 4.4], [0, -4.4, 4.4, -3, 3]]) { const steps = cast.map((x, i) => one(`s${i}`, x, i % 2 ? 2.2 : 3)), c = clock(steps, {}), see = shots(steps, { format: "16:9", seconds: c.seconds, out: c.out, close: c.close, end: "table", size: [1920, 1080], jobs: c.jobs }), at = (t) => { const v = see(t), d = Math.hypot(...v.loc.map((q, i) => q - v.look[i])); return [v.look[0], v.look[1], (d * 36) / 50]; }; let turns = 0, was = 0;
    for (let t = 0; t < c.seconds - 0.2; t += 0.1) { const a = at(t), b = at(t + 0.1), pan = (Math.hypot(b[0] - a[0], b[1] - a[1]) / a[2]) * 10, z = Math.log(b[2] / a[2]) * 10; assert.ok(pan < 0.6, `${pan.toFixed(2)} widths a second at ${t.toFixed(1)} s`); if (Math.abs(z) > 0.12 && Math.sign(z) !== was) { if (was) turns++; was = Math.sign(z); } } assert.ok(turns <= 2, `${turns} turns`); }
});
test("a drawing with the color of its cloth is noticed: a white lamb on linen, not on red", () => { const c = new Cloth({ w: 6, h: 6 }); for (const p of motif("lamb", { size: 4 }, "x").parts) sew(c, p, placer({ size: 4 })); assert.ok(fades(c.sewn, LOOKS.garden) > 0.6); assert.ok(fades(c.sewn, LOOKS.vermilion) < 0.2); });
test("stories: every shape has an ending and places in every format", () => { for (const [n, s] of Object.entries(STORIES)) { assert.ok(ENDS[s.end], n); for (const f of Object.keys(VIEW)) { assert.ok(s.slots[f]?.words, `${n} ${f}`); const [a, b] = HOOPS[f]; for (const q of Object.values(s.slots[f])) assert.ok(Math.abs(q.at[0]) < a && Math.abs(q.at[1]) < b, `${n} ${f}`); } } for (const g of Object.values(GRID)) for (let n = 3; n <= 12; n++) assert.ok(g(n) >= 1 && g(n) <= n); });

test("piece.json: a good one passes, a bad one lists everything at once", () => {
  const r = check(sheep()); assert.deepEqual(r.errors, []); assert.equal(r.S.slug, "year-of-the-sheep"); assert.equal(r.S.end, "table"); assert.equal(r.S.steps[2].thread, "gold");
  const e = problems({ story: "greeting", look: "red", format: "3:2", steps: [{ motif: "shep" }], colour: 1 }); assert.match(e, /"colour" is not a setting/); assert.match(e, /look: "red" is not one of/); assert.match(e, /format: "3:2"/);
  assert.match(problems({ ...sheep(), steps: [{ motif: "shep" }, { motif: "lamb", as: "beside" }, { words: "Hi" }] }), /no motif "shep"\. Did you mean "sheep"/);
  assert.match(problems({ ...sheep(), steps: sheep().steps.slice(0, 2) }), /ends with words/); assert.match(problems({ ...sheep(), steps: [sheep().steps[0], sheep().steps[2]] }), /needs company/); assert.match(problems({ ...sheep(), end: "jacket" }), /only for the story "patch"/); assert.match(problems({ ...sheep(), steps: [...sheep().steps, { words: "x", thread: "red", size: 1 }] }), /can't be read on this cloth/);
  assert.match(problems({ story: "words", steps: [{ words: "Hello" }] }), /closes with a plant/); assert.match(problems({ story: "sampler", squares: ["sun", "moon"] }), /3 to 12 squares/); assert.match(problems({ story: "patch", steps: [{ art: "nothing.svg" }] }), /no picture at/); assert.match(problems({ ...sheep(), font: "Comic" }), /neither one of/);
});
test("a house gets its smoke and its lights by itself, at the end", () => { const { S } = check({ story: "house", steps: [{ motif: "house" }, { words: "Ana" }] }); assert.deepEqual(S.steps.map((s) => s.part ?? s.motif ?? s.words), ["house", "Ana", "smoke", "lights"]); });
test("own colors and own font files", () => {
  const dir = mkdtempSync(join(tmpdir(), "piece-")); writeFileSync(join(dir, "mine.ttf"), "x"); const r = check({ ...sheep(), font: "mine.ttf", look: { base: "garden", cloth: "#1c6e5a", threads: { gold: "#ffd34d" }, words: "gold" } }, dir); assert.deepEqual(r.errors, []); assert.equal(r.S.look.cloth.color, "#1c6e5a"); assert.equal(r.S.look.threads.gold, "#ffd34d"); assert.match(r.S.steps[2].face.file, /mine\.ttf$/);
  assert.match(problems({ ...sheep(), look: { base: "garden", threads: { green: "#0f0" } } }), /not one of ink, snow/);
});
test("names for files", () => { assert.equal(slug("Year of the Sheep!"), "year-of-the-sheep"); assert.equal(slug("羊年大吉"), "羊年大吉"); assert.equal(slug("São José"), "sao-jose"); assert.equal(slug("!!!"), "piece"); });

const line = (n, x0, x1, y, len = 0.6) => Array.from({ length: n }, (_, i) => { const x = x0 + ((x1 - x0) * i) / n; return { thread: "red", r: 0.017, len, kind: "satin", pts: [[x, y, 0], [x, y + len / 2, 0.05], [x, y + len, 0]] }; });
const steps = () => [{ name: "a", kind: "motif", pace: 1, i: 0, sewn: line(200, -2, 2, 0), box: box([[[-2, 0], [2, 0.6]]]) }, { name: "b", kind: "motif", pace: 1, i: 1, sewn: line(300, -4, 4, 2), box: box([[[-4, 2], [4, 2.6]]]) }, { name: "c", kind: "words", pace: 1, i: 2, sewn: line(150, -3, 3, -3), box: box([[[-3, -3], [3, -2.4]]]) }];
test("time: in order, the needle first, and an ending", () => {
  const s = steps(), c = clock(s, {}); assert.equal(c.jobs.length, 2); assert.ok(c.seconds - c.close >= 3); const starts = s.flatMap((q) => q.sewn.map((v) => v.start)); for (let i = 1; i < starts.length; i++) assert.ok(starts[i] >= starts[i - 1] - 0.06, `stitch ${i}`); assert.ok(s.every((q) => q.to <= c.close + 1e-9));
  const at = clock(steps(), { seconds: 16 }); assert.ok(Math.abs(at.seconds - 16) < 0.1); assert.throws(() => clock(steps(), { seconds: 5 }), /too short/);
  const half = steps(); half[0].done = 0.5; clock(half, { needle: false }); assert.ok(half[0].sewn[10].start < 0 && half[0].sewn[190].start > 0);
});
test("a motif without a place takes the next free one", () => { const r = check({ title: "Mina", story: "name", steps: [{ words: "Mina" }, { motif: "rabbit" }, { motif: "garland", as: "over" }, { motif: "robin" }] }, "."); assert.deepEqual(r.errors, []); assert.deepEqual(r.S.steps.map((q) => q.slot), ["words", "left", "over", "right", "last"]); });
test("small words get a thread that stands out, in every look, and nothing thinner than satin", () => {
  for (const look of Object.keys(LOOKS)) { const r = check({ title: "Mina", story: "name", look, steps: [{ words: "Mina" }, { words: "14 March 2027" }] }); assert.deepEqual(r.errors, [], look); const { thread, face } = r.S.steps[1], c = LOOKS[look].threads[thread] ?? thread; assert.ok(stands(c, LOOKS[look].cloth) >= CLEAR.small, `${look}: ${thread} at ${stands(c, LOOKS[look].cloth).toFixed(1)}`); assert.equal(face.how, "satin"); }
  const small = (o) => problems({ title: "Mina", story: "name", steps: [{ words: "Mina" }, { words: "14 March 2027", ...o }] }); assert.match(small({ thread: "gold" }), /small words need 4\.5\)\. Take ink/); assert.match(small({ how: "back" }), /too small for a single line/); assert.match(small({ words: "14 March 🐑" }), /emoji/); assert.equal(small({ words: "No. 14 # 3 *" }), "");
});
test("a script only for a few warm words; names and longer lines get upright letters", () => {
  const face = (o) => check({ title: "x", ...o }).S.steps.find((s) => s.words).face.about, script = /script/, book = /upright book/; const say = (words) => face({ ...sheep(), steps: [...sheep().steps.slice(0, 2), { words }] });
  assert.match(say("Good night, Noor"), script); assert.match(say("Lunch is outside"), script); assert.match(say("Slow is fine, as long as it grows"), book); assert.match(say("Доброй ночи"), book); assert.match(face({ story: "name", steps: [{ words: "Wojciech" }] }), book); assert.match(face({ story: "house", steps: [{ motif: "house" }, { words: "Ana" }] }), book); assert.match(face({ story: "patch", steps: [{ words: "Sketo" }] }), /plain/); assert.match(face({ story: "name", font: "swing", steps: [{ words: "Mina" }] }), /leaning/);
});
test("one small thing is left for the wide picture", () => {
  const parts = (o) => check({ title: "x", ...o }).S.steps.map((s) => `${s.motif ?? s.grow ?? s.words}${s.last ? " last" : ""}`); assert.deepEqual(parts({ story: "greeting", steps: [{ motif: "sheep" }, { motif: "branch", as: "over" }, { motif: "blossoms", as: "over" }, { words: "Hi" }] }), ["sheep", "branch", "blossoms", "Hi", "blossoms last"]);
  assert.deepEqual(parts({ story: "words", steps: [{ words: "Hi" }, { grow: "daisy" }] }), ["Hi", "daisy", "daisy last"]); assert.deepEqual(parts({ story: "name", steps: [{ words: "Mina" }] }), ["Mina", "heart last"]); assert.deepEqual(parts({ story: "name", last: false, steps: [{ words: "Mina" }] }), ["Mina"]);
  assert.deepEqual(parts({ story: "name", steps: [{ words: "Mina" }, { motif: "star", at: [0, -3], size: 0.6, last: true }, { words: "14 March 2027" }] }), ["Mina", "14 March 2027", "star last"]); assert.match(check(sheep()).notes.join(" "), /"last": true/); assert.match(problems({ story: "name", steps: [{ words: "Mina", last: true }] }), /first step can't be the last act/);
  const s = [...steps(), { name: "heart", kind: "motif", last: true, pace: 1, i: 3, sewn: line(40, 3, 3.4, -3, 0.2), box: box([[[3, -3], [3.4, -2.8]]]) }], c = clock(s, {}), see = shots(s, { format: "16:9", seconds: c.seconds, out: c.out, close: c.close, end: "table", size: [1920, 1080], jobs: c.jobs }), far = (t) => see(t).loc[2]; assert.ok(s[3].from > c.out + 0.5 && s[3].sewn[0].start > c.out + 0.5); assert.equal(c.close, s[3].to); assert.ok(far(s[3].from) > far(c.seconds) * 0.9, `${(far(s[3].from) / far(c.seconds)).toFixed(2)} of the way back`);
});
test("no film finds itself longer than 23 seconds, and small pictures are sewn side by side", () => {
  const many = Array.from({ length: 9 }, (_, i) => ({ ...steps()[1], i, name: `s${i}`, sewn: line(700, -4, 4, 2) })), c = clock(many, {}); assert.ok(c.seconds <= 23, `${c.seconds} s`); assert.ok(clock(many, { seconds: 30 }).seconds > 29.5);
  const cells = Array.from({ length: 6 }, (_, i) => ({ ...steps()[1], i, cell: { x: i, y: 0, w: 1, h: 1 }, name: `c${i}`, sewn: line(120, i, i + 0.8, 0, 0.3) })); clock(cells, {}); for (let i = 2; i < 6; i++) { assert.ok(cells[i].from < cells[i - 1].to - 0.2, `${i}`); assert.ok(cells[i].from > cells[i - 1].from + 0.4); }
});
test("whatever is being sewn is in the picture, wherever it lies", () => { for (const [format, size, end] of [["16:9", [1920, 1080], "table"], ["9:16", [1080, 1920], "wall"], ["16:9", [1920, 1080], "frame"]]) {
  const [a, b] = HOOPS[format], spot = (x, y, w, n, i, pace = 0.7) => ({ name: `p${i}`, kind: "motif", pace, i, sewn: line(n, x - w / 2, x + w / 2, y, w * 0.6), box: box([[[x - w / 2, y], [x + w / 2, y + w * 0.6]]]) }), s = [spot(0.4, 0, a * 0.7, 300, 0), spot(a * 0.72, b * 0.45, 1.4, 120, 1), spot(-a * 0.78, -b * 0.35, 1.2, 14, 2), spot(a * 0.6, -b * 0.4, 1.8, 200, 3)], c = clock(s, {}), see = shots(s, { format, seconds: c.seconds, out: c.out, close: c.close, end, size, jobs: c.jobs });
  for (const q of s.slice(1)) for (const v of q.sewn) { const p = camera(see(v.start + 0.05), size)(v.pts[0]); assert.ok(p.x > 0.005 && p.x < 0.995 && p.y > 0.005 && p.y < 0.995, `${format} ${q.name}: ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`); } } });
test("small, thin and lonely work is found", () => {
  const b = (w, h) => ({ x0: -w / 2, y0: -h / 2, x1: w / 2, y1: h / 2, w, h, cx: 0, cy: 0 }), film = new Film({ fps: 24, seconds: 12 }).cameraBy(() => ({ loc: [0, -3, 24], look: [0, 0, 0] })), look = (t, plan = {}) => before(film, { end: "table", format: "16:9", size: [1920, 1080] }, { filled: 0.7, room: 1, steps: [{ name: "w", kind: "words", box: b(4, 1), sewn: [{ pts: [[0, 0, 0], [0.1, 0, 0]], len: 0.1, start: 1 }], from: 1, to: 3 }], texts: t ? [{ text: "Mina", box: b(4, 1), step: 0, ...t }] : [], ...plan }, { close: 4 }), said = (r) => r.faults.join(" ");
  assert.equal(said(look({ cap: 0.6, small: true, stroke: 0.1 })), ""); assert.match(said(look({ cap: 0.2, small: true, stroke: 0.1 })), /too small to read .* need 3\.2%/); assert.match(said(look({ cap: 0.4, stroke: 0.1 })), /need 4\.5%/); assert.match(said(look({ cap: 0.6, small: true, stroke: 0.03 })), /too thin to read/); assert.match(said(look({ cap: 0.6, stroke: 0.1, lacks: ["Ω"] })), /has Ω/);
  assert.match(said(look(null, { filled: 0.3, room: 1.3 })), /only 30% of the hoop.*1\.3 times/); assert.match(look(null, { filled: 0.52, room: 1 }).hints.join(" "), /already reaches the edge/); assert.ok(LETTERS.small > LETTERS.label);
});
test("the film begins in the middle of a stitch, with the needle in the picture", () => { const c = clock(steps(), {}), w = work(c.jobs); assert.ok(c.jobs[0].from < 0); assert.ok(w.show(0)); assert.ok(w.loc(0)[2] > 0.1, `tip at ${w.loc(0)}`); assert.ok(c.jobs[0].to > 0.5); });
test("a mouth lies on the face, not in it", () => { for (const name of ["lamb", "cat", "dog"]) { const size = 2.8, c = new Cloth({ w: 9, h: 9 }), out = []; for (const p of motif(name, { size }, "t").parts) { const from = c.sewn.length, was = c.top.slice(); sew(c, p, placer({ size })); if (p.stitch === "stem" && p.tag === "face") for (const q of c.sewn.slice(from)) for (const [x, y, z] of q.pts) out.push(z + q.r - was[Math.floor((y + c.h / 2) / c.cell) * c.nx + Math.floor((x + c.w / 2) / c.cell)]); } assert.ok(out.length > 6); assert.ok(out.filter((v) => v > 0.004).length > out.length * 0.94, `${name}: ${out.filter((v) => v <= 0.004).length} of ${out.length} points sink in`); } });
test("the way a bee came can be seen, in the small square of a sampler too", () => { for (const size of [1.2, 1.8, 3.6]) { const c = new Cloth({ w: 9, h: 9 }); for (const p of motif("bee", { size }, "t").parts.filter((q) => q.stitch === "running")) sew(c, p, placer({ size })); assert.ok(c.sewn.length >= 6, `${size}: ${c.sewn.length} stitches`); for (const q of c.sewn) { assert.ok(q.r >= c.r * 1.15 && q.r < c.r * 2, `${size}: ${q.r}`); assert.ok(Math.hypot(q.pts.at(-1)[0] - q.pts[0][0], q.pts.at(-1)[1] - q.pts[0][1]) > 0.095, `${size}: too short`); } } });
test("no knot stands apart from its fleece", () => { for (const name of ["sheep", "lamb"]) { const c = new Cloth({ w: 9, h: 9 }); for (const p of motif(name, { size: 4 }, "t").parts.filter((q) => q.stitch === "knots" && (q.puff ?? 0) >= 4)) { const from = c.sewn.length; sew(c, p, placer({ size: 4 })); const at = c.sewn.slice(from).map((q) => q.pts.at(-1)); if (at.length < 40) continue; for (const a of at) assert.ok(at.filter((b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.15).length > 2, `${name}: a knot alone at ${a}`); } } });
test("knots along an edge sit as close as those in the middle", () => { for (let k = 0; k < 40; k++) { const c = new Cloth({ w: 4, h: 4, seed: `e${k}` }), size = 0.05, space = size * 1.62, ring = Array.from({ length: 48 }, (_, i) => [Math.cos((i / 48) * 2 * Math.PI) * 0.36, Math.sin((i / 48) * 2 * Math.PI) * 0.21]); knots(c, [ring], { thread: "wool", size }); const at = c.sewn.map((q) => q.pts.at(-1)); assert.ok(at.length > 25); for (const a of at) { const d = at.filter((b) => b !== a).map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])).sort((x, y) => x - y); assert.ok(d[1] < space * 1.22, `seed ${k}: ${(d[1] / space).toFixed(2)} of a space away`); assert.ok(d[0] > space * 0.55, `seed ${k}: on top of each other, ${(d[0] / space).toFixed(2)}`); } } });
test("pencil lines go when thread covers them", () => { const s = steps(); clock(s, {}); const d = covered([{ pts: [[-2, 0], [2, 0.6]], step: 0 }, { pts: [[8, 8], [9, 9]], step: 0 }], s); assert.ok(d[0].gone > 1 && d[0].gone < s[1].to); assert.equal(d[1].gone, Infinity); });
for (const [format, size] of Object.entries({ "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080] })) test(`the camera moves without a jolt and ends on the whole piece (${format})`, () => {
  const s = steps(), c = clock(s, {}), see = shots(s, { format, seconds: c.seconds, close: c.close, end: "table", size, jobs: c.jobs }), n = Math.floor(c.seconds * 24), at = Array.from({ length: n }, (_, f) => see(f / 24)); let was = null;
  for (let f = 2; f < n; f++) for (const k of ["loc", "look"]) { const a = at[f][k].map((v, i) => v - 2 * at[f - 1][k][i] + at[f - 2][k][i]); assert.ok(Math.hypot(...a) < 0.05, `${k} at ${f / 24}`); } was = at.at(-1); assert.ok(Math.abs(was.look[0]) < 0.05); assert.ok(was.loc[2] > at[0].loc[2]);
});
test("the last push in comes to rest by itself, it doesn't stop from one picture to the next", () => { for (const end of ["table", "wall", "frame"]) {
  const s = steps(), c = clock(s, { hold: 4 }), see = shots(s, { format: "16:9", seconds: c.seconds, close: c.close, end, size: [1920, 1080], jobs: c.jobs }), at = (t) => { const p = camera(see(t), [1920, 1080])([4, 2.5, 0]); return [p.x * 1920, p.y * 1080]; }, d = 1 / 24, speed = (t) => { const a = at(t), b = at(t + d); return Math.hypot(b[0] - a[0], b[1] - a[1]) / d; };
  for (let t = c.seconds - 1.6; t < c.seconds - 3 * d; t += d) assert.ok(Math.abs(speed(t + d) - speed(t)) < 0.5, `${end}: from ${speed(t).toFixed(1)} to ${speed(t + d).toFixed(1)} pixels a second at ${t.toFixed(2)} of ${c.seconds.toFixed(2)}`);
} });
test("the last picture is measured whatever the length of the film", () => { const b = { x0: -3, y0: -1, x1: 3, y1: 1, w: 6, h: 2, cx: 0, cy: 0 }; for (let n = 240; n < 640; n += 3) for (const off of [0, 0.013]) { const seconds = n / 24 + off, film = new Film({ fps: 24, seconds }).cameraBy(() => ({ loc: [0, -4, 20], look: [0, 0, 0] })), { faults } = before(film, { end: "table", format: "16:9", size: [1920, 1080] }, { filled: 0.7, room: 1, steps: [{ name: "w", kind: "words", box: b, sewn: [{ pts: [[0, 0, 0], [0.1, 0, 0]], len: 0.1, start: 1 }], from: 1, to: 3 }], texts: [{ text: "Mina", box: b, cap: 0.9, step: 0 }] }, { close: 4, seconds }); assert.ok(!faults.some((f) => /last picture/.test(f)), `${seconds} s: ${faults.join(" ")}`); } });
test("a line of words is never cut while it is sewn", () => { const s = steps(), c = clock(s, {}), w = s[2], see = shots(s, { format: "16:9", seconds: c.seconds, close: c.close, end: "table", size: [1920, 1080], jobs: c.jobs }); for (let t = w.from + 0.25 * (w.to - w.from); t < w.to; t += 0.1) for (const x of [w.box.x0, w.box.x1]) { const p = camera(see(t), [1920, 1080])([x, w.box.cy, 0]); assert.ok(p.x > 0.02 && p.x < 0.98, `${x} at ${p.x.toFixed(3)}, ${t.toFixed(1)} s`); } });
test("the second line and the plant are seen together with the words above them", () => { for (const kind of ["words", "grow"]) { const s = [...steps(), { name: "d", kind, pace: 1, i: 3, sewn: line(120, -1, 1, -3.4), box: box([[[-1, -3.6], [1, -3.3]]]) }], c = clock(s, {}), see = shots(s, { format: "16:9", seconds: c.seconds, close: c.close, end: "table", size: [1920, 1080], jobs: c.jobs }); for (let t = s[3].from; t < s[3].to; t += 0.1) for (const [x, y] of [[-3, -2.4], [3, -2.4], [0, -3.6]]) { const p = camera(see(t), [1920, 1080])([x, y, 0]); assert.ok(p.x > 0.02 && p.x < 0.98 && p.y > 0.02 && p.y < 0.98, `${kind}: ${x}, ${y} at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}`); } } });
test("the needle is calm enough to follow with the eye", () => { const c = clock(steps(), {}), w = work(c.jobs); let most = 0, at = 0; for (let f = 0; f < w.last * 24 - 1; f++) { const a = w.pose(f / 24).dir, b = w.pose((f + 1) / 24).dir, d = (Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI; const seen = (t) => { const { tip, dir } = w.pose(t); return Math.max(tip[2], tip[2] + dir[2] * LONG) > 0; }; if (seen(f / 24) && seen((f + 1) / 24) && d > most) { most = d; at = f; } } assert.ok(most < 21, `${most.toFixed(0)} degrees in one frame, at ${(at / 24).toFixed(2)} s`); });
test("the needle comes up where the last stitch ended, goes down at the next, and its thread holds on", () => {
  const jobs = [{ a: [0, 0], b: [0.8, 0.1], pts: [[0, 0, 0], [0.4, 0.05, 0.05], [0.8, 0.1, 0]], from: 0, to: 0.86 }, { a: [0.03, -0.03], b: [0.8, 0.05], pts: [[0.03, -0.03, 0], [0.4, 0, 0.05], [0.8, 0.05, 0]], from: 0.86, to: 1.72 }], w = work(jobs); let last = null;
  for (let t = 0; t < 1.72; t += 1 / 48) { const { tip, dir } = w.pose(t); assert.ok(Math.abs(Math.hypot(...dir) - 1) < 1e-6); const p = w.thread(t, 20); assert.ok(p.flat().every(Number.isFinite)); assert.ok(Math.hypot(p[0][0] - (t < 0.86 ? 0 : 0.03), p[0][1] - (t < 0.86 ? 0 : -0.03)) < 0.02, "the thread stays where it came out"); if (last && Math.floor(t / 0.86) === last.k) assert.ok(Math.hypot(...tip.map((v, i) => v - last.tip[i])) < 1.1, `leap at ${t}`); last = { tip, k: Math.floor(t / 0.86) }; }
  const up = w.pose(0.26); assert.ok(up.tip[2] > 1); assert.ok(w.pose(0.85).tip[2] < -0.8); assert.ok(LONG > 1.5); assert.equal(pick(line(9, 0, 1, 0)).length, 2); const small = Array.from({ length: 9 }, () => ({ len: 0.1, kind: "satin", pts: [[0, 0, 0], [0.1, 0, 0]] })); assert.equal(pick(small).length, 2, "narrow letters get the needle too"); assert.equal(pick(small.map((q) => ({ ...q, len: 0.04 }))).length, 0);
});
test("reading time grows with the words", () => { assert.ok(readingTime("Mina") < readingTime("Slow is fine, as long as it grows")); assert.ok(readingTime("羊年大吉") >= 1.5); });

test("the report's table stays one table for a piece without words of its own", async () => {
  const { report } = await import("../scripts/build.mjs"), m = { S: { name: "A patch" }, plan: { texts: [] }, clock: { seconds: 13.2, close: 9.1 }, stitches: 1967, film: { size: [1920, 1080], fps: 24 } };
  const table = (facts) => { const lines = report({ ...m, facts }, { jumps: [], burnt: 0 }, null, [], "a-patch-16x9.mp4", 1080).split("\n"), from = lines.indexOf("|---|---|"); assert.ok(from > 0); return lines.slice(from + 1, lines.indexOf("", from + 1)); };
  assert.equal(table([]).length, 4); assert.match(table([])[0], /The ending/); const one = table([{ text: "Mina", seconds: 3, height: 0.05 }]); assert.equal(one.length, 5); assert.match(one[0], /"Mina" can be read/);
});
