import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "../scripts/build.mjs";
import { inspect } from "../scripts/check.mjs";
import { words } from "../scripts/item.mjs";
import { label } from "../scripts/label.mjs";
import { load } from "../scripts/load.mjs";
import { LOOKS } from "../scripts/looks.mjs";
import { plan } from "../scripts/plan.mjs";
import { room } from "../scripts/room.mjs";
import { readSpec } from "../scripts/spec.mjs";
import { ALL, FORMATS, LISTS } from "./lists.mjs";

const rooms = {}, told = async (raw) => { const q = readSpec(raw, "."), { items, you } = await load(q), { type } = (rooms[q.film.look] ??= room(q.film)); return { p: plan(q.film, items, type, you), type, items, you }; };
const same = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} and ${b}`);

test("every kind of list is told cleanly in every format it is for", async (t) => { for (const [k, raw] of Object.entries(LISTS)) for (const format of FORMATS[k] ?? ALL) await t.test(`${k} ${format}`, async () => { const { p, type } = await told({ ...raw, format, look: { names: "plywood" }[k] ?? "blocks" }); assert.deepEqual(inspect(p, type), []); assert.ok(p.seconds > 6 && p.seconds < 34, `${p.seconds} s`); }); });
test("the other looks tell the three stories too", async (t) => { for (const look of ["felt", "glaze", "plywood"]) for (const k of ["climb", "row", "beside"]) await t.test(`${k} ${look}`, async () => { const { p, type } = await told({ ...LISTS[k], look }); assert.deepEqual(inspect(p, type), []); }); });
test("true scale: at every moment everything stands at one scale, and at its real size", async () => {
  for (const k of ["climb", "back", "row", "beside", "lengths"]) { const { p, items, you } = await told(LISTS[k]), all = you ? [...items, you] : items; for (let t = 0; t < p.seconds; t += 0.21) { const { z } = p.view(t); p.things.forEach((q, i) => same(q.place(t).size / (p.things[i].item.h * z), 1, 1e-6, `${k}: ${p.things[i].item.name} at ${t.toFixed(2)} s`)); } for (const q of all) same(q.way === "height" ? q.h : q.h * (q.span[1] - q.span[0]), q.metres, q.metres * 1e-6, `${k}: ${q.name}`); }
});
test("the ruler: every board's edge is at the height its number says", async () => { const { p } = await told(LISTS.climb); for (const e of p.wall.edges) if (e.mark) { const m = e.mark.replace(/,/g, "").match(/^([\d.]+) (mm|cm|m|km)$/); assert.ok(m, e.mark); same(e.at, Number(m[1]) * { mm: 0.001, cm: 0.01, m: 1, km: 1000 }[m[2]], e.at * 1e-9, e.mark); } });
test("one move without a cut: the view never jumps", async () => { for (const k of ["climb", "back", "row", "beside", "lengths"]) { const { p } = await told(LISTS[k]); let was = p.view(0); for (let n = 1; n < p.seconds * 24; n++) { const now = p.view(n / 24); assert.ok(Math.abs(Math.log(now.z / was.z)) < 0.45, `${k}: the scale jumps at ${(n / 24).toFixed(2)} s`); assert.ok(Math.abs(now.m - was.m) * Math.min(now.z, was.z) < 0.6, `${k}: the view jumps at ${(n / 24).toFixed(2)} s`); was = now; } } });
test("the endings do what they say", async () => {
  const back = (await told(LISTS.back)).p; same(back.view(back.seconds).z / back.view(0.9).z, 1, 0.35, "back at the first thing"); const up = (await told(LISTS.row)).p; assert.ok(up.things.at(-1).lift(up.seconds - 0.1) > 1, "the last rocket has left"); assert.ok(up.cover < up.fire.at, "the cover shows everybody before the start"); const pin = (await told(LISTS.climb)).p; assert.ok(pin.pin.show(pin.seconds - 0.1)); assert.equal(pin.things[pin.pin.i].item.name, "You"); const all = (await told(LISTS.beside)).p, s = all.things.filter((q) => { const c = q.place(all.seconds - 0.1); return c.x > all.set.left && c.x < all.set.right; }); assert.equal(s.length, all.things.length, "everybody is in the last picture");
});
test("metric or imperial first, the other one second, a range as a range, about as about", async () => {
  const m = (await told(LISTS.climb)).items.find((q) => q.name === "You").words, i = (await told(LISTS.imperial)).items.find((q) => q.name === "You").words, d = (await told(LISTS.beside)).items; assert.equal(m.number, "1.7 m"); assert.equal(m.also, "5 ft 7 in"); assert.equal(i.number, "5 ft 6 in"); assert.match(i.also, /1\.68 m|1\.7 m/); assert.match(d[1].words.number, /^8.+9 m$/); assert.equal(d[2].words.about, "about"); assert.equal((await told(LISTS.chinese)).items[0].words.also || null, null);
});

// ---- each check, with a plan that fails it
const spoilt = async (key, spoil) => { const { p, type } = await told(LISTS[key]), q = { ...p, labels: p.labels.map((l) => ({ ...l })), things: p.things.map((t) => ({ ...t })) }; spoil(q); return inspect(q, type).join("\n"); }, moved = (l, f) => { const at = l.at; l.at = (t) => ({ ...at(t), ...f(at(t)) }); };
test("the checks find what is wrong with a plan", async () => {
  for (const [what, key, spoil, says] of [
    ["words outside", "climb", (q) => q.labels.forEach((l) => moved(l, (a) => ({ x: a.x + 1.5 }))), /runs out of the picture/], ["words behind the floor", "climb", (q) => q.labels.forEach((l) => moved(l, () => ({ foot: 0.01 }))), /sinks behind the floor/],
    ["words behind a thing", "climb", (q) => moved(q.labels[4], (a) => ({ foot: a.foot - 0.5 })), /is behind Giraffe/], ["words on each other", "row", (q) => q.labels.forEach((l) => moved(l, () => ({ x: 0, foot: 1.2 }))), /lie on each other/], ["small words", "row", (q) => q.labels.forEach((l) => moved(l, (a) => ({ k: a.k * 0.3 }))), /pixels tall/],
    ["words too short", "climb", (q) => { const l = q.labels[2], at = l.at; let from = 0; while (at(from).k < 0.5) from += 0.05; l.at = (t) => ({ ...at(t), k: t > from + 0.2 ? 0 : at(t).k }); }, /"Banana" can be read for .* only/], ["another scale", "climb", (q) => { const p = q.things[4].place; q.things[4].place = (t) => { const a = p(t); return { ...a, size: a.size * 1.2 }; }; }, /Giraffe stands at another scale/],
    ["a wrong size", "climb", (q) => { q.things[4].item = { ...q.things[4].item, metres: 6 }; }, /Giraffe is drawn 5\.5.* and should be 6/], ["nothing there", "climb", (q) => q.things.forEach((o) => { o.show = () => false; }), /nothing in the picture/], ["too long", "climb", (q) => { q.seconds = 36; }, /would run 36 s/], ["a note of the story", "climb", (q) => { q.notes = ["There is no room for the title"]; }, /There is no room for the title\./],
    ["a second unit that is never large enough", "climb", (q) => moved(q.labels[4], (a) => ({ k: Math.min(a.k, 0.68) })), /The "18 ft" of Giraffe is never large enough/], ["an \"about\" that is never shown", "beside", (q) => { const n = q.labels.findIndex((l) => l.i === 2); moved(q.labels[n], (a) => ({ k: Math.min(a.k, 0.68) })); q.labels[n].l = { ...q.labels[n].l, parts: q.labels[n].l.parts.map((r) => (r.id === "about" ? { ...r, extra: true } : r)) }; }, /The "about" of Tyrannosaurus rex is never large enough/],
    ["words in the measuring rod", "beside", (q) => moved(q.labels.find((l) => l.i === 1), (a) => ({ foot: a.foot - 0.35 })), /runs into the measuring rod of Triceratops/],
    ["a hurried title", "climb", (q) => { q.title.to = 1; }, /The title .* can be read for .* only/], ["a name that doesn't fit", "climb", (q) => { q.labels[0].l = { ...q.labels[0].l, over: 1.3 }; }, /too long for the picture/],
  ]) assert.match(await spoilt(key, spoil), says, what);
});
test("coming together: nobody passes through anybody, and a small one that came last stays at the companion's feet", async () => {
  for (const format of ALL) {
    const { p } = await told({ ...LISTS.beside, format }), from = p.stops.at(-2).leave; let least = 9;
    for (let t = from + 0.5; t < p.seconds; t += 0.04) { const all = p.things.map((q) => ({ o: q.item.o, n: q.item.name, ...q.place(t) })); all.forEach((a, i) => all.slice(i + 1).forEach((b) => { if (a.x - a.o.left * a.size > b.x + b.o.right * b.size || b.x - b.o.left * b.size > a.x + a.o.right * a.size) return; const [f, r] = a.y < b.y ? [a, b] : [b, a]; least = Math.min(least, r.y - r.o.front * r.size - (f.y + f.o.back * f.size)); assert.ok(r.y - r.o.front * r.size - (f.y + f.o.back * f.size) > -0.012, `${format} ${t.toFixed(2)} s: ${f.n} and ${r.n} by ${r.y - r.o.front * r.size - (f.y + f.o.back * f.size)}`); })); }
    const [you, hen] = [p.things.at(-1), p.things.at(-2)].map((q) => ({ o: q.item.o, ...q.place(p.seconds - 0.2) })); assert.ok(hen.x - hen.o.left * hen.size - (you.x + you.o.right * you.size) < 0.06, `${format}: beside the companion`);
  }
});
test("a label says \"about\" and its second unit whole or not at all, also under the number when there is no room beside it", async () => {
  for (const k of ["climb", "beside", "row", "imperial"]) for (const format of ALL) { const { p } = await told({ ...LISTS[k], format }); for (const l of p.labels) for (const s of p.stops) { const { k: size } = l.at((s.arrive + 0.3 + s.leave) / 2); if (l.l.parts.some((r) => r.extra)) assert.ok(size <= 0.681 || size >= 0.8, `${k} ${format} ${l.i}: ${size}`); } }
});

test("a length says that it is one, in the user's language and only once", () => {
  const q = { name: "T. rex", length: "12 m", way: "length", about: true }, w = words(q, { units: "metric" }); assert.deepEqual([w.about, w.number, w.long, w.also], ["about", "12 m", "long", "39 ft"]);
  assert.equal(words({ ...q, way: "height", length: undefined, height: "12 m" }, { units: "metric" }).long, ""); assert.equal(words({ ...q, metric: "12 m long" }, { units: "metric" }).long, "");
  const cn = words({ ...q, name: "霸王龙" }, { units: "metric" }); assert.deepEqual([cn.about, cn.long], ["长约", ""]);
  const texts = (o) => label(room({ look: "blocks", format: "16:9" }).type, { name: q.name, ...w }, o).parts.map((p) => p.text); assert.ok(texts({}).includes("long, 39 ft")); assert.ok(texts({ stack: true }).includes("long") && texts({ stack: true }).includes("39 ft"));
});

test("before a lift-off the number of the rocket that leaves can be read, and hold is obeyed", async () => {
  const leaves = async (more) => { const things = LISTS.row.things.map((t, i, a) => (i === a.length - 1 ? { ...t, ...more } : t)), { p } = await told({ ...LISTS.row, things }), up = p.things.findIndex((t) => t.lift(p.seconds) > 1); let t = p.stops.at(-1).arrive; const from = t; while (p.things[up].lift(t) < 0.02) t += 0.02; return t - from; };
  const usual = await leaves({}), long = await leaves({ beat: "long" }), own = await leaves({ hold: 4 }); assert.ok(usual > 2.2, `${usual}`); assert.ok(long > usual + 0.5); assert.ok(own > 4);
});

test("the cover of `beside`: the companion can be made out, the thing towers over it, its label is whole and nothing moves", async () => {
  for (const format of ALL) {
    const { p } = await told({ ...LISTS.school, format }), t = p.cover, { set } = p, me = p.things.at(-1), at = p.stops.find((s) => t > s.arrive && t < s.leave); assert.ok(at && at.i >= 0, `${format}: ${t} s is on the way`);
    const it = p.things[at.i], a = it.place(t), b = me.place(t), wide = (it.item.o.left + it.item.o.right) * a.size, l = p.labels.find((q) => q.i === at.i), w = l.at(t), long = it.item.h * (it.item.o.left + it.item.o.right);
    assert.ok(b.size >= 0.1 * Math.min(set.W, set.H), `${format}: the companion is ${b.size.toFixed(2)} tall beside ${it.item.name}`); assert.ok(Math.max(a.size, wide) > 2.5 * b.size, `${format}: ${it.item.name} is no larger than that`);
    assert.ok(a.x - it.item.o.left * a.size > set.left && a.x + it.item.o.right * a.size < set.right, `${format}: ${it.item.name} is cut`); assert.ok(w.k > 0.79 && Math.abs(w.x) + (l.l.wide / 2) * w.k < set.W / 2, `${format}: its label is cut`);
    same(p.view(t + 0.04).z / p.view(t - 0.04).z, 1, 0.004, `${format}: the view rests`); assert.ok(p.things.slice(0, -1).every((q) => long >= q.item.h * (q.item.o.left + q.item.o.right) || b.size / p.view(t).z * p.view(p.stops.find((s) => s.i === p.things.indexOf(q)).arrive).z < 0.1 * Math.min(set.W, set.H)), `${format}: there is a larger thing that would do`);
  }
});
test("the cover of `beside` stays the last picture when nothing towers over the companion, or when everybody comes together", async () => {
  const small = { ...LISTS.school, things: LISTS.close.things.slice(0, 2).concat(LISTS.school.things.at(-1)) }; for (const raw of [small, LISTS.beside]) { const { p } = await told(raw); same(p.cover, p.seconds - 0.4, 1e-9, "the last picture"); }
});
test("felt: the stitches right behind the closing line sink into the wall, the others stay", async () => {
  const { p, type } = await told({ ...LISTS.school, look: "felt" }), { film, set } = build(p, { look: LOOKS.felt, set: p.set, type, samples: 1 }), n = film.frames - 3, of = (o, k, m) => (o[k]?.f ? o[k].f[m] : o[k]), line = p.line, high = type.cap * line.size, rows = line.text.split("|").map((s, k) => { const l = type.line(s.trim(), line.size), z = line.mid + line.h / 2 - line.size * (type.cap + k * line.lead); return { x0: line.x, x1: line.x + l.x1 - l.x0, z0: z - 0.2 * high, z1: z + high }; });
  let under = 0, open = 0; for (const o of film.objects.filter((q) => /thread/.test(q.id) && of(q, "show", n))) {
    const [, y, z] = of(o, "loc", n), back = set.dist / (set.dist + 1.15), v = film.files.get(o.verts), f = new Float32Array(v.buffer, v.byteOffset, v.byteLength / 4), zs = set.eye + (z - set.eye) * back, sunk = y - of(film.objects.find((q) => q.id === o.id.replace(/\.thread.*/, "")), "loc", n)[1] + 0.15; if (zs > set.high) continue;
    for (let i = 0; i < f.length; i += 3) { const x = f[i] * back, hit = rows.some((r) => x > r.x0 + 0.03 && x < r.x1 - 0.03 && zs > r.z0 && zs < r.z1); if (hit) { under++; assert.ok(sunk > 0.008, `a stitch at ${x.toFixed(2)} lies behind the words`); } else if (!rows.some((r) => x > r.x0 - 0.12 && x < r.x1 + 0.12)) { open++; assert.ok(sunk < 0.001, `a stitch at ${x.toFixed(2)} is gone though nothing covers it`); } }
  }
  assert.ok(under > 100 && open > 100, `${under} points behind the words, ${open} beside them`);
});
