import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { deflateSync } from "node:zlib";
import { join } from "node:path";
import { after, test } from "node:test";
import { fileURLToPath } from "node:url";
import { findRenderer } from "../scripts/blend/render.mjs";
import { above, terrace } from "../scripts/cards.mjs";
import { entrances, fall, outside, pieces, unfold } from "../scripts/arrive.mjs";
import { answer, checkCrowd, checkEnd, checkEnters, checkStops, checkWords, cutTexts, cutTimes, seen } from "../scripts/checks.mjs";
import { FORMS, NATURAL } from "../scripts/endings.mjs";
import { flagBox, pose } from "../scripts/flags.mjs";
import { Grid } from "../scripts/grid.mjs";
import { imagine, sweep } from "../scripts/imagine.mjs";
import { header, nameOf, piece } from "../scripts/dem30.mjs";
import { least, plane, zoomFor } from "../scripts/land.mjs";
import { framing, load } from "../scripts/load.mjs";
import { LOOKS, resolveLook } from "../scripts/looks.mjs";
import { halves, paths, question, signed, sort, spots, tongueOf, trail } from "../scripts/osm.mjs";
import { seaMask, step } from "../scripts/print.mjs";
import { STORIES, check } from "../scripts/spec.mjs";
import { long, thin } from "../scripts/runs.mjs";
import { LAYOUTS, corner, gauge, named, sheetOf } from "../scripts/sheet.mjs";
import { SHEETS, camera, lay, relief, sheetFor, standing, wind } from "../scripts/stage.mjs";
import { tell } from "../scripts/story.mjs";
import { parseTrack, through } from "../scripts/tracks.mjs";
import { edges, hidden, open as clear, shaded, stand } from "../scripts/view.mjs";
import { breaks, isTime, nearest, reading, sense, unbroken } from "../scripts/words.mjs";

const dir = mkdtempSync(join(tmpdir(), "map-test-")); after(() => rmSync(dir, { recursive: true, force: true }));
const LAND = { imagined: { seed: 3, peaks: [{ name: "High", at: [66, 30], height: 2400 }, { name: "Low", at: [34, 44], height: 1500 }] } };
const good = (extra = {}) => ({ story: "plan", title: "An island", land: LAND, places: { a: [40, 60], b: [52, 48], c: [64, 34] }, tracks: { way: ["a", "b", "c"], one: ["a", "b"], two: ["b", "c"], three: ["c", "a"] }, moments: [{ do: "open", line: "Where do we start?" }, { do: "route", track: "way", stops: [{ at: "a", flag: "Here" }, { at: "c", flag: "There", small: "In the end" }] }, { do: "end", line: "Here, as it turned out." }], ...extra });
const errors = (extra) => check(good(extra), dir).errors.join("\n"), wide = (text) => text.length * 0.5, ruler = { measure: async (l) => l.map((q) => ({ width: q.text.length * 0.5 })) };

/* ---------- map.json ---------- */

test("a good file passes, and every look can be read", () => {
  assert.equal(errors(), ""); for (const k of Object.keys(LOOKS)) assert.deepEqual(resolveLook(k).errors, [], k); assert.ok(Object.keys(LOOKS).length >= 6);
});
test("a film without an ending is refused, and so is an end that repeats the opening", () => {
  assert.match(errors({ moments: good().moments.slice(0, 2) }), /last moment must be "end"/); assert.match(errors({ moments: [{ do: "open", line: "Same." }, good().moments[1], { do: "end", line: "same." }] }), /has to answer it/);
  assert.match(errors({ story: "climb", moments: [good().moments[0], { do: "pin", at: "a" }, good().moments[2]] }), /the way up/); { const c = check(good({ story: "climb" }), dir); assert.deepEqual(c.errors, []); assert.deepEqual(c.S.moments.map((m) => m.do), ["open", "route", "end"], "nobody said that they walked back the same way"); } for (const k of Object.keys(STORIES)) assert.ok(STORIES[k].closes);
});
test("a small line without a flag becomes the flag, and says so", () => {
  const c = check(good({ story: "climb", moments: [good().moments[0], { do: "route", track: "way", stops: [{ at: "a", small: "Friday, 9:00" }] }, { do: "back", small: "Down by three" }, good().moments[2]] }), dir); assert.deepEqual(c.errors, []); assert.deepEqual([c.S.moments[1].stops[0].flag, c.S.moments[1].stops[0].small, c.S.moments[2].flag, c.S.moments[2].small], ["Friday, 9:00", undefined, "Down by three", undefined]); assert.match([...c.warns, ...(c.notes ?? [])].join(), /Down by three/);
});
test("every problem is listed at once, with a guess at what was meant", () => {
  const e = errors({ title: "", look: "wintre", moments: [{ do: "open", line: "x".repeat(60) }, { do: "rout", track: "way" }, { do: "route", track: "wya" }, { do: "end", line: "Done." }] });
  for (const m of [/title/, /Did you mean "winter"/, /60 letters/, /Did you mean "route"/, /no track "wya"\. Did you mean "way"/]) assert.match(e, m);
});
test("places are checked for the kind of land they are on", () => {
  assert.match(errors({ places: { ...good().places, a: [45.3, -121.7] } }), /both from 0 to 100/); assert.match(errors({ land: { at: [95, 10], width: 20 }, places: { a: [1, 2], b: [1, 2], c: [1, 2] } }), /not \[latitude, longitude\]/);
});
test("own colors are taken, and refused when they can't be read", () => {
  assert.equal(resolveLook({ base: "field", accent: "#0a5cd8", cords: ["#0a5cd8"] }).look.slip.ink, "#ffffff"); assert.match(resolveLook({ base: "field", ink: "#dddddd" }).errors.join(), /can't be read/); assert.match(resolveLook({ paper: "#888888", table: "#868686", ink: "#000000" }).errors.join(), /disappears/);
});
test("words: Chinese counts double, lines break where told", () => {
  assert.deepEqual(breaks("One two|three"), [["One two", "three"]]); assert.ok(breaks("one two three", 2).length === 3); assert.deepEqual(breaks("Kilimanjaro", 3), [["Kilimanjaro"]]); const zh = breaks("从冬天出发，要走多久？", 3); assert.ok(zh.some((r) => r.join("|") === "从冬天出发，|要走多久？")); assert.ok(zh.flat().every((r) => !/^[，。？、！]/.test(r))); assert.ok(breaks("去 Mount Hood 滑雪", 2).some((r) => r.join("/") === "去 Mount Hood/滑雪")); assert.ok(reading("周六一起上山看日出好不好") > reading("Hi")); assert.match(errors({ title: "一二三四五六七八九十一二三" }), /26 letters/);
});

test("a break that was asked for is kept, and Chinese breaks between words", () => {
  for (const [t, a, b] of [["海拔四千六，|头疼还要往上走吗？", "海拔四千六，", "头疼还要往上走吗？"], ["走了。|两个海子，一个都没落下。", "走了。", "两个海子，一个都没落下。"]]) for (let rows = 1; rows <= 4; rows++) for (const r of breaks(t, rows)) assert.ok(r.some((_, i) => r.slice(0, i).join("") === a && r.slice(i).join("") === b), `${rows}: ${r.join(" / ")}`);
  const all = breaks("海拔四千六，头疼还要往上走吗？", 3); assert.ok(all.every((r) => !/头$/.test(r[0]) && !r.some((x) => /^[吗疼]/.test(x)) && !r.join("/").includes("四/千"))); assert.ok(all.flat().every((x) => (x.match(/\p{L}/gu) ?? []).length > 1)); assert.equal(unbroken("走了。|两个海子"), "走了。两个海子"); assert.equal(unbroken("Gone. | Both of us."), "Gone. Both of us.");
});

/* ---------- land ---------- */

test("the sharper height model is read piece by piece", () => {
  assert.equal(nameOf(46, 12), "Copernicus_DSM_COG_10_N46_00_E012_00_DEM"); assert.equal(nameOf(-34, -71), "Copernicus_DSM_COG_10_S34_00_W071_00_DEM");
  const tags = [[256, 3, [2]], [257, 3, [2]], [258, 3, [32]], [259, 3, [8]], [317, 3, [3]], [322, 3, [2]], [323, 3, [2]], [324, 4, [600]], [325, 4, [40]], [339, 3, [3]], [33550, 12, [0.5, 0.5, 0]], [33922, 12, [0, 0, 0, 12, 47, 0]], [34735, 3, [1, 1, 0, 1, 1025, 0, 1, 2]]], b = Buffer.alloc(700); b.write("II", 0, "latin1"); b.writeUInt16LE(42, 2); b.writeUInt32LE(8, 4); b.writeUInt16LE(tags.length, 8); let free = 300;
  tags.forEach(([id, type, v], i) => { const p = 10 + i * 12, size = { 3: 2, 4: 4, 12: 8 }[type]; b.writeUInt16LE(id, p); b.writeUInt16LE(type, p + 2); b.writeUInt32LE(v.length, p + 4); let at = p + 8; if (size * v.length > 4) { b.writeUInt32LE(free, at); at = free; free += size * v.length; } v.forEach((x, k) => (type === 3 ? b.writeUInt16LE(x, at + k * 2) : type === 4 ? b.writeUInt32LE(x, at + k * 4) : b.writeDoubleLE(x, at + k * 8))); });
  const h = header(b); assert.deepEqual([h.w, h.tw, h.at[0], h.long[0], h.from, h.step, h.predictor, h.half], [2, 2, 600, 40, [12, 47], [0.5, 0.5], 3, 0]); assert.throws(() => header(Buffer.from("MM not a tiff")), /not a TIFF/);
  const want = [1234.5, -7.25, 0, 2999.75], raw = Buffer.alloc(16); for (let j = 0; j < 2; j++) { const row = Buffer.alloc(8); for (let i = 0; i < 2; i++) { const q = Buffer.alloc(4); q.writeFloatBE(want[j * 2 + i]); for (let k = 0; k < 4; k++) row[k * 2 + i] = q[k]; } for (let i = 7; i > 0; i--) row[i] = (row[i] - row[i - 1]) & 255; row.copy(raw, j * 8); }
  assert.deepEqual([...piece(deflateSync(raw), h)], want); assert.ok(least({ metres: 30, sharp: true }) * 30 > 8000 && least({ metres: 30 }) > least({ metres: 10 }));
});

test("a date is never torn apart, and rows end where the sense pauses", () => {
  const all = breaks("Sterzing, Saturday 12 June 2027", 4); assert.ok(all.length > 1); for (const r of all) assert.ok(r.some((x) => x.includes("Saturday 12 June 2027")), r.join(" / ")); for (const [t, whole] of [["See you on Friday, May 4, 2027 then", "Friday, May 4, 2027"], ["Wir heiraten am Samstag, 12. Juni 2027", "Samstag, 12. Juni 2027"], ["After 71 miles we were back", "71 miles"], ["我们在2027年6月12日星期六结婚", "2027年6月12日星期六"], ["Sofia & Marco say yes", "Sofia & Marco"]]) for (const r of breaks(t, 3)) assert.ok(r.some((x) => x.includes(whole)), `${t}: ${r.join(" / ")}`);
  assert.ok(breaks("Sofia & Marco", 2).some((r) => r.join("/") === "Sofia/& Marco"), "a title that is nothing but two names may stand on two rows"); const best = (t, n) => breaks(t, n).filter((r) => r.length === n).sort((a, b) => sense(b) - sense(a))[0].join("/"); assert.equal(best("About seventy miles later, back at Sandown.", 2), "About seventy miles later,/back at Sandown."); assert.ok(!/ (the|a|of)\//.test(best("We walked to the end of the land", 2)));
});
test("distances from the middle are true, whichever way the sheet is turned", () => {
  for (const up of [0, 90, -14]) { const P = plane([45, 7], up), q = P.to([45.09, 7]); assert.ok(Math.abs(Math.hypot(...q) - 10) < 0.05); const back = P.from(q); assert.ok(Math.abs(back[0] - 45.09) < 1e-6 && Math.abs(back[1] - 7) < 1e-6); }
  const [x, y] = plane([45, 7], 90).to([45, 7.1]); assert.ok(y > 7 && Math.abs(x) < 0.1, "with east at the top, east is up"); assert.ok(zoomFor(5, 45) > zoomFor(200, 45));
});
test("tracks are read from GPX, KML and GeoJSON", () => {
  const p = [[45.1, 7.2], [45.2, 7.3]], same = (l) => assert.deepEqual(l.map((q) => q.slice(0, 2)), p);
  same(parseTrack('<gpx><trk><trkseg><trkpt lat="45.1" lon="7.2"><ele>900</ele></trkpt><trkpt lon="7.3" lat="45.2"/></trkseg></trk></gpx>', ".gpx")); same(parseTrack("<kml><LineString><coordinates>7.2,45.1,0 7.3,45.2,0</coordinates></LineString></kml>", ".kml")); same(parseTrack('{"type":"Feature","geometry":{"type":"LineString","coordinates":[[7.2,45.1],[7.3,45.2]]}}', ".geojson"));
  const c = through([[0, 0], [1, 1], [2, 0]]); assert.ok(c.length > 40); assert.deepEqual(c.at(-1), [2, 0]);
});
test("a trail in pieces is followed across small gaps, the short way round", () => {
  const a = [[45, 7], [45.01, 7], [45.02, 7]], b = [[45.024, 7], [45.03, 7], [45.04, 7]], side = [[45.01, 7], [45.01, 7.05]], t = trail({ routes: { T: [b, a, side] } }, "T", [45, 7], [45.04, 7]); assert.equal(t.length, 6); assert.deepEqual([t[0], t.at(-1)], [a[0], b[2]]);
  const ring = Array.from({ length: 41 }, (_, i) => [45 + 0.05 * Math.sin((i / 40) * 2 * Math.PI), 7 + 0.05 * Math.cos((i / 40) * 2 * Math.PI)]), cut = trail({ routes: { R: [ring.slice(0, 20), ring.slice(20, 40)] } }, "R", ring[38], ring[2]); assert.ok(cut.length < 8, "over the gap, not all the way round"); assert.equal(trail({ routes: {} }, "T"), null);
});
test("the question to OpenStreetMap holds coordinates and nothing else", () => { const q = question({ at: [45, 7], up: 0, km: [12, 8] }, ["runs"], ['A "b" trail']); assert.ok(q.includes("piste:type") && q.includes('"A b trail"')); assert.ok(!/title|Lena/.test(q)); });
test("signed routes come with their length on this sheet, longest first; lanes and tracks are left out", () => {
  const seg = (...p) => p.map(([lat, lon]) => ({ lat, lon })), rel = (name, route, ...g) => ({ type: "relation", tags: { type: "route", route, name }, members: g.map((geometry, ref) => ({ type: "way", ref, role: "", geometry })) }), frame = { at: [45, 7], up: 0, km: [20, 14] };
  const list = signed({ elements: [rel("Short Loop", "hiking", seg([45, 7], [45.01, 7])), rel("Coast Path", "hiking", seg([45, 7], [45.03, 7]), seg([45.03, 7], [45.05, 7])), rel("Coast Path", "hiking", seg([45, 7.02], [45.01, 7.02])), rel("Far Way", "bicycle", [...seg([45, 7.01]), null, ...seg([45.02, 7.01], [45.03, 7.01])])] }, frame);
  assert.deepEqual(list.map((r) => r.name), ["Coast Path", "Far Way", "Short Loop"]); assert.ok(Math.abs(list[0].km - 6.67) < 0.05, `${list[0].km}`); assert.ok(Math.abs(list[1].km - 1.11) < 0.03, "a piece that leaves the sheet is not bridged"); assert.equal(list[1].kind, "bicycle");
  const way = (name, highway) => ({ type: "way", tags: { name, highway }, geometry: seg([45, 7], [45.01, 7]) }), M = sort({ elements: [way("Skyline Trail", "path"), way("Iley Lane", "bridleway"), way("Quarry Track", "track"), way("Church Walk", "footway"), way("Lakes Trail", "footway")] }); assert.deepEqual(paths(M).sort(), ["Lakes Trail", "Skyline Trail"]);
});
test("a row isn't one word torn from its sentence", () => {
  assert.ok(sense(["Four summits.", "Which one", "is yours?"]) > sense(["Four summits.", "Which", "one is yours?"])); assert.ok(sense(["一个春天，", "刚刚好。"]) > sense(["一个", "春天，", "刚刚好。"])); assert.ok(sense(["Halfway,", "for good."]) === 1);
});
test("huts, passes and stations are read with their places", () => {
  const l = spots({ elements: [{ type: "way", center: { lat: 46.6122, lon: 12.2961 }, tags: { name: "Rifugio Auronzo", tourism: "alpine_hut", ele: "2333" } }, { type: "node", lat: 46.62, lon: 12.31, tags: { name: "Forcella", natural: "saddle" } }, { type: "relation", tags: { type: "route", route: "hiking", name: "Way 9" } }] }); assert.deepEqual(l.map((p) => [p.name, p.kind, p.at[0]]), [["Rifugio Auronzo", "hut", 46.6122], ["Forcella", "pass", 46.62]]); assert.equal(l[0].ele, 2333);
});
test("a trail that isn't there brings up the names that are nearest", () => {
  const names = ["Isle of Wight Coastal Path", "Tennyson Trail", "Bembridge Trail", "Red Squirrel Trail"]; assert.equal(nearest("Isle of Wight Coast Path", names)[0], names[0]); assert.equal(nearest("tenyson trail", names)[0], "Tennyson Trail"); assert.equal(nearest("Coastal Path", names)[0], names[0]); assert.deepEqual(nearest("Pacific Crest", names), []);
});
test("a name on the land is in the language of the film, and only one half of a double name", () => {
  const node = (tags) => ({ type: "node", lat: 45, lon: 7, tags }), name = (tags, tongue) => sort({ elements: [node({ place: "town", ...tags })] }, tongue).places[0].name;
  assert.equal(name({ name: "Merano - Meran" }), "Merano"); assert.equal(name({ name: "Klausen - Chiusa", "name:en": "Chiusa" }), "Chiusa"); assert.equal(name({ name: "亚丁村", "name:en": "Yading" }), "Yading"); assert.equal(name({ name: "Yading", "name:zh": "亚丁" }, "zh"), "亚丁"); assert.equal(name({ name: "Stoke-on-Trent" }), "Stoke-on-Trent");
  assert.deepEqual([tongueOf("稻城亚丁"), tongueOf("Mount Hood"), tongueOf("富士山へ")], ["zh", null, "ja"]); assert.deepEqual(halves("Merano - Meran"), ["Merano", "Meran"]);
});
test("an islet of a few steps across goes under, unless a peak was asked for on it", () => {
  const sea = Grid.from(100, 80, (i, j) => (Math.hypot(i - 40, j - 40) < 25 || Math.hypot(i - 90, j - 20) < 2.5 || Math.hypot(i - 90, j - 65) < 2.5 ? 0 : 1)), at = (g, x, y) => g.d[y * 100 + x], out = sweep(sea, [[90, 65]]); assert.deepEqual([at(out, 40, 40), at(out, 90, 20), at(out, 90, 65)], [0, 1, 0]);
});
test("the sea is on the right of a shore, and a gap in it doesn't drown the land", () => {
  const h = new Grid(80, 60).map(() => 5), ring = Array.from({ length: 65 }, (_, i) => [40 + 18 * Math.cos((i / 64) * 2 * Math.PI), 30 - 18 * Math.sin((i / 64) * 2 * Math.PI)]), at = (m, x, y) => m.d[y * 80 + x];
  for (const shore of [[ring], [ring.slice(0, 60)]]) { const m = seaMask(h, shore); assert.equal(at(m, 40, 30), 0); assert.equal(at(m, 5, 5), 1); assert.equal(at(m, 74, 55), 1); }
});
test("a spit thinner than a few points throws no land into the sea beside it", () => {
  const step = (l) => l.flatMap((p, i) => (i ? Array.from({ length: 12 }, (_, k) => [0, 1].map((q) => l[i - 1][q] + ((p[q] - l[i - 1][q]) * (k + 1)) / 12)) : [p]));
  for (const t of [0.8, 1.6, 2, 2.6, 3.4]) { const m = seaMask(new Grid(160, 60).map(() => 5), [step([[30, 62], [30, 30 + t], [50, 30 + t], [50, 30], [30, 30], [30, 16]]), step([[30, 9], [30, -2]])]); let wrong = 0; for (let y = 0; y < 60; y++) for (let x = 56; x < 160; x++) wrong += m.d[y * 160 + x] ? 0 : 1; assert.equal(wrong, 0, `spit ${t}`); assert.equal(m.d[50 * 160 + 8], 0); }
});
test("contour lines come at round distances", () => { for (const r of [90, 640, 2300, 8000]) { const s = step(r, 30); assert.ok(r / s > 9 && r / s < 45); assert.ok(/^[125]0*$|^250*$|^2\.5$/.test(String(s)), String(s)); } });
test("an invented land has its peaks where they were put, a shore around it, and is the same every time", () => {
  const a = imagine(LAND.imagined, 900, 1.5), b = imagine(LAND.imagined, 900, 1.5); assert.deepEqual(a.h.d.slice(270000, 270050), b.h.d.slice(270000, 270050)); assert.ok(Math.abs(a.h.range()[1] - 2400) < 200); for (const [i, p] of a.map.peaks.entries()) assert.ok(Math.hypot(p.at[0] - LAND.imagined.peaks[i].at[0], p.at[1] - LAND.imagined.peaks[i].at[1]) < 6); assert.equal(a.sea.d[0], 1);
  assert.match(imagine({ peaks: [{ at: [120, 3] }], lake: [] }, 200, 1.5).errors.join(), /"lake" is not a setting. Did you mean "lakes"/);
});

/* ---------- table ---------- */

const sheet = sheetFor("16:9"), hill = Grid.from(300, 195, (i, j) => 1000 * Math.exp(-((i - 150) ** 2 + (j - 97) ** 2) / 1800) + 25 * Math.sin(i / 3)), L = { h: hill, lo: 0, hi: 1000, km: [15, 15 / (9.7 / 6.3)] }, R = relief(L, sheet, { tall: 1.6, w: 600 });
test("a cord lies on the land: never in it, never far above it", () => { const p = lay(R, Array.from({ length: 50 }, (_, i) => [-4 + i * 0.16, Math.sin(i / 6)]), 0.024); for (const [x, y, z] of p) { const d = z - R.at(x, y); assert.ok(d > 0 && d < 0.2, `${d}`); } assert.equal(wind(p, 0.024).length, 3); });
test("card is cut into closed shapes, and dry land is at least one card high", () => {
  const { tops, rim } = above(hill, 500), ends = new Map(); assert.ok(tops.length); for (const [a, b] of rim) { ends.set(a.map((v) => v.toFixed(3)).join(), (ends.get(a.map((v) => v.toFixed(3)).join()) ?? 0) + 1); ends.set(b.map((v) => v.toFixed(3)).join(), (ends.get(b.map((v) => v.toFixed(3)).join()) ?? 0) - 1); } assert.ok([...ends.values()].every((v) => v === 0), "the outline closes");
  const sea = Grid.from(300, 195, (i) => (i < 100 ? 1 : 0)), T = terrace(relief({ ...L, sea }, sheet, { tall: 1.5, w: 400, edge: 0 }), 1.5, sea); assert.equal(T.at(-4.5, 0), 0); assert.ok(T.at(4.5, 2.5) >= T.dz - 1e-6);
});
test("the same land fits every format", () => { const S = check(good({ land: { at: [45, 7], width: 20 }, places: { a: [45, 7], b: [45.02, 7], c: [45.03, 7.02] } }), dir).S; for (const f of ["16:9", "9:16", "4:5", "1:1"]) { const s = sheetFor(f), { km } = framing({ ...S, format: f }, s, []); assert.ok(Math.abs(km[0] / km[1] - s.win[0] / s.win[1]) < 1e-6); assert.ok(Math.abs(km[0] * km[1] - 20 * (20 / (9.7 / 6.3))) < 1); } });

test("a tall sheet frames the story: it stands a little below the middle, so that peaks and flags have room, and fills most of the width", () => {
  const S = check(good({ land: { at: [45, 7], width: 40 }, places: { a: [45, 7.02], b: [45.03, 7.05], c: [45.06, 7.06] } }), dir).S, pts = Object.values(S.places);
  for (const f of ["9:16", "4:5", "1:1"]) { const s = sheetFor(f), F = framing({ ...S, format: f }, s, pts), P = plane(F.at, F.up), y = pts.map((p) => P.to(p)[1] / F.km[1]); assert.ok(F.moved, f); assert.ok(Math.abs((Math.max(...y) + Math.min(...y)) / 2 + 0.07) < 0.03, `${f}: ${y}`); assert.ok(y.every((v) => Math.abs(v) < 0.42)); }
  S.land.tall = { at: [45.01, 7], width: 9, up: 20 }; assert.deepEqual([framing({ ...S, format: "9:16" }, sheetFor("9:16"), pts).km[0], framing({ ...S, format: "9:16" }, sheetFor("9:16"), pts).up, Math.abs(framing(S, sheetFor("16:9"), pts).km[0] - 40) < 1], [9, 20, true]);
  S.land.tall = null; assert.ok(framing({ ...S, format: "1:1" }, { win: [8.2, 7.2] }, pts).moved, "a square film with a row of stamps is nearly as wide as a wide one, and is framed all the same"); assert.ok(!framing(S, { win: [7, 7] }, pts).moved);
});
test("ski runs that lie close together become one, and every color stays", () => {
  const run = (level, x, bend = 0, n = 40) => ({ level, line: Array.from({ length: n }, (_, i) => [x + bend * Math.sin(i / 6), 2 - i * 0.05]) }), out = thin([run(0, 0), run(0, 0.02), run(1, 0.03, 0.01), run(1, 0.8), run(2, 1.5), run(2, 2.4, 0, 4)], { gap: 0.06 }); assert.ok(out.length <= 4 && out.length >= 3, `${out.length}`); assert.deepEqual([...new Set(out.map((r) => r.level))].sort(), [0, 1, 2]);
  for (const [i, a] of out.entries()) for (const b of out.slice(i + 1)) { const near = a.line.filter((p) => b.line.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05)).length; assert.ok(near < a.line.length * 0.5, "no two runs side by side"); } assert.ok(long(out[0].line) > 0.45);
});
test("a lake is drawn only when its whole shore is known", () => {
  const way = (...p) => ({ role: "outer", geometry: p.map(([lat, lon]) => ({ lat, lon })) }), lake = (name, ...members) => ({ type: "relation", tags: { natural: "water", name }, members }), a = way([0, 0], [0, 1], [1, 1]), b = way([1, 1], [1, 0], [0, 0]), M = sort({ elements: [lake("Whole", a, b), lake("Half", a)] });
  assert.deepEqual(M.water.map((l) => [l.name, l.rings.length]), [["Whole", 1], ["Half", 0]]);
});

/* ---------- stories ---------- */

const people = { do: "people", at: "a", names: ["Mia", "Tom"], places: 4 }, STORY = {
  invite: [{ do: "pin", at: "a", flag: "The hut" }, people, { do: "people", names: ["Lena", "Sam"] }], climb: [{ do: "route", track: "way", stops: [{ at: "a", flag: "Camp" }, { at: "c", flag: "Top", light: "dawn" }] }, { do: "back", flag: "Home by six" }],
  race: [{ do: "route", track: "way", bead: true, profile: true, stops: [{ at: "b", flag: "The hill" }] }], year: [{ do: "walks", list: [{ track: "one", flag: "Jan" }, { track: "two", flag: "Feb" }, { track: "three", flag: "Mar" }] }], two: [{ do: "pin", at: "a", flag: "Her" }, { do: "string", from: "a", to: "b" }, { do: "pin", at: "c", flag: "Him" }, { do: "string", from: "c", to: "b" }, { do: "pin", at: "b", flag: "Halfway" }], plan: good().moments.slice(1, 2),
};
/** Everything up to the film plan, with made-up letter widths in place of Chrome. */
const film = async (extra, layout = "below") => { const { S, errors: e } = check(good(extra), dir); assert.deepEqual(e, []); const s = sheetOf(S, layout), W = await load(S, s, dir, { points: 400 }), T = relief(W.L, s, { tall: standing(W.L, W.k, S, s), w: 420 }), G = await gauge(S, ruler); if (layout === "inside") { s.corner = corner(G, { R: T, W, S, sheet: s }); assert.ok(s.corner, "there is room in the sea"); } const { T: words, F } = tell(S, W, T, s, wide, G); return { S, W, R: T, G, T: words, sheet: s, F }; };
const told = (story, format, end = {}) => ({ story, format, moments: [{ do: "open", line: "Who is coming?" }, ...STORY[story], { do: "end", line: "Everyone came.", ...end }] });
test("every story has an end that stays, a camera without jumps, and words that can be read", async () => {
  for (const story of Object.keys(STORY)) for (const format of ["16:9", "9:16"]) {
    const { S, R: T, T: words, sheet: s, F } = await film(told(story, format)), what = `${story} ${format}`; assert.equal(F.ending.form, NATURAL[story], what);
    assert.ok(F.seconds - F.end >= 2 && F.seconds - F.end < 5, `${what} holds its end for ${F.seconds - F.end}`); assert.ok(F.seconds > 8 && F.seconds < 30, `${what}: ${F.seconds}`);
    let old = F.see(0), v0 = null; for (let k = 1; k < F.seconds * 24; k++) { const c = F.see(k / 24), v = c.loc.map((x, i) => (x - old.loc[i]) * 24); assert.ok(Math.hypot(...v) < 19, `${what} rushes at ${k / 24}: ${Math.hypot(...v)}`); if (v0) assert.ok(Math.hypot(...v.map((x, i) => x - v0[i])) < 3, `${what} jerks at ${k / 24}`); assert.ok(c.loc[2] > T.at(c.loc[0], c.loc[1]) + 0.3, `${what} is in the ground`); old = c; v0 = v; }
    const read = checkWords(F, T, s, S, words); assert.ok(read.ok, `${what}: ${read.detail}`); assert.ok(checkCrowd(F, s).ok); assert.ok(checkEnd(F, T, s).ok);
  }
});
test("in the last picture flags are large enough to read, and stand clear of the title and the cord", async () => {
  for (const story of ["invite", "race", "year", "plan"]) for (const format of ["16:9", "9:16"]) {
    const { F, sheet: s } = await film(told(story, format)), t = F.seconds - 0.4, see = camera(F.see(t), s.size), ref = Math.min(s.size[1], s.size[0] * 1.25) / s.size[1]; let open = 0;
    for (const f of F.flags.filter((q) => q.paper && !q.end.shut)) { open++; const q = flagBox(f, t).map(see), em = ((q[3].y - q[0].y) * f.paper.rows[0].size) / f.paper.head; assert.ok(em > 0.019 * ref, `${story} ${format} ${f.flag}: ${em / ref}`); assert.ok(pose(f, t).fold > 0.99 || !f.small); } assert.ok(open >= (story === "race" ? 0 : 1), `${story} ${format}`);
  }
});
test("no two stories close the same way, except the two that hand over a slip", () => { assert.equal(new Set(Object.values(NATURAL)).size, 5); for (const f of Object.values(NATURAL)) assert.ok(FORMS[f]); });
test("a form that the story can't fill is refused, and its own one falls back to the slip", () => {
  assert.match(errors(told("plan", "16:9", { form: "stamps" })), /"stamps" needs a "walks" moment/); const one = (end = {}) => ({ story: "two", moments: [good().moments[0], { do: "string", from: "a", to: "c" }, { ...good().moments.at(-1), ...end }] }); assert.match(errors(one({ form: "knot" })), /two "string" moments that meet/); assert.equal(check(good(one()), dir).S.end.form, "slip"); assert.match(errors(told("plan", "16:9", { form: "banner" })), /not one of slip, summit/);
});
test("a flag hangs on the outer side of its cord", async () => { const { F } = await film(told("climb", "16:9")); const { sheet: s } = await film(told("climb", "16:9")); for (const f of F.flags.filter((q) => q.lean)) { const t = (f.read[0] + f.read[1]) / 2, see = camera(F.see(t), s.size), b = flagBox(f, t).map(see), cord = F.cords.filter((c) => c.when(0) < t).flatMap((c) => c.points.filter((_, i) => i % 5 === 0)).map(see), hit = cord.filter((p) => p.x > b[0].x && p.x < b[1].x && p.y > Math.max(b[0].y, b[1].y) && p.y < Math.min(b[2].y, b[3].y)).length; assert.ok(hit < cord.length * 0.04 + 1, `${f.flag}: ${hit} of ${cord.length}`); } });
test("several routes run one after the other, fast, and each gets its flag", async () => {
  const { F } = await film({ story: "plan", moments: [good().moments[0], { do: "route", track: "way" }, { do: "routes", list: [{ track: "two", flag: "Done" }, { track: "three", flag: "Done" }] }, good().moments.at(-1)] }); const got = F.flags.filter((f) => f.flag === "Done"); assert.equal(got.length, 2); assert.ok(got.every((f) => f.special)); assert.ok(got[1].t - got[0].t > 0.4 && got[1].t - got[0].t < 1.6); assert.match(errors({ moments: [good().moments[0], { do: "routes", list: [{ track: "way" }] }, good().moments.at(-1)] }), /2 to 8 routes/);
});
test("the title fits its place in every layout and format", async () => {
  for (const format of Object.keys(SHEETS)) for (const layout of Object.keys(SHEETS[format]).filter((k) => k !== "size")) {
    const { T, sheet: s } = await film({ format, layout }, layout), t = T.title; assert.equal(s.layout, layout); assert.ok(LAYOUTS[layout]); assert.ok(t.at[0] >= s.left && t.at[0] + t.w <= s.right + 1e-6, `${format} ${layout}: ${t.at[0]} + ${t.w}`); assert.ok(t.at[1] > s.low && t.at[1] + t.e * 0.74 <= s.high, `${format} ${layout}`); assert.equal(T.inland.length > 0, layout === "inside");
    if (T.slip) assert.ok(Math.abs(T.slip.at[0]) + T.slip.w / 2 < s.w && T.slip.at[1] - T.slip.h / 2 > s.low - 0.02, `${format} ${layout}: slip`);
  }
  assert.match(errors({ layout: "side", format: "9:16" }), /for wide sheets/); assert.match(errors({ layout: "sied" }), /not one of below, top/);
});
test("a line on the sheet that is too small asks for another layout, a flag doesn't", async () => {
  const { S, R, T, sheet, F } = await film(told("year", "1:1")), small = { ...T, opens: { ...T.opens, e: T.opens.e * 0.1, w: T.opens.w * 0.1 } }; assert.ok(!checkWords(F, R, sheet, S, T).sheet); const r = checkWords(F, R, sheet, S, small); assert.equal(r.ok, false); assert.equal(r.sheet, true);
});
test("a user's own logo takes the place of the title", async () => {
  writeFileSync(join(dir, "logo.svg"), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 30"><path d="M0 0h120v30H0z"/></svg>'); const { T } = await film({ logo: "logo.svg" }), m = T.marks.find((q) => q.do === "image"); assert.ok(Math.abs(m.box[2] / m.box[3] - 4) < 1e-6); assert.ok(!T.marks.some((q) => q.text === "An island")); assert.match(errors({ logo: "no.svg" }), /isn't there/); writeFileSync(join(dir, "bad.svg"), "<svg/>"); assert.match(errors({ logo: "bad.svg" }), /can't be used/);
});
test("a way that is hidden in the last picture is reported", async () => { const { F, R: T, sheet: s } = await film({}); assert.ok(!/hidden in the last/.test(checkEnd(F, T, s).detail)); const wall = { ...T, at: (x, y) => (y < -s.win[1] * 0.3 ? 3.9 : T.at(x, y)) }; assert.match(checkEnd({ ...F, printed: [], ending: { form: "slip" }, see: () => ({ loc: [0, -14, 3], look: [0, 0, 0], lens: 46 }) }, wall, s).detail, /hidden in the last picture.*place\.mjs/); });
test("what stands behind a hill counts as hidden", () => { const p = [0, 2.6, R.at(0, 2.6) + 0.1]; assert.ok(hidden(R, sheet, [0, -8, 1.2], p)); assert.ok(!hidden(R, sheet, [0, 2.6, 9], p)); assert.equal(typeof seen, "function"); });

test("the answer stands at least one and a half times as large as the opening line, in every story, format and layout", async () => {
  const long = { open: "Seventy this year. One walk a month.", end: "About seventy miles later,|back at Sandown." }, set = (story, format, o) => ({ ...told(story, format), moments: [{ do: "open", line: o.open }, ...STORY[story], { do: "end", line: o.end }] });
  for (const story of Object.keys(STORY)) for (const format of Object.keys(SHEETS)) for (const o of [{ open: "Who is coming?", end: "Everyone came." }, long]) for (const layout of story === "year" || story === "invite" ? Object.keys(SHEETS[format]).filter((k) => k !== "size" && k !== "inside") : ["below"]) {
    const { S, T, F, R: X, sheet: s } = await film(set(story, format, o), layout), k = answer(F, T, s); assert.ok(k >= 1.49, `${story} ${format} ${layout}, "${o.end}": ${k?.toFixed(2)}`); const read = checkWords(F, X, s, S, T); assert.ok(!read.sheet || layout !== "below", `${story} ${format} ${layout}: ${read.detail}`); // "below" is what every other layout falls back to
  }
});
test("a flag can be read at the moment it is the subject, its small line too", async () => {
  for (const story of ["invite", "climb", "race", "two"]) for (const format of ["16:9", "9:16"]) { const m = told(story, format), { F, R: X, S, T, sheet: s } = await film({ ...m, moments: m.moments.map((x) => (x.stops ? { ...x, stops: x.stops.map((q) => ({ ...q, small: "Slept until half past" })) } : x.flag ? { ...x, small: "Slept until half past" } : x)) }), r = checkWords(F, X, s, S, T); assert.ok(r.small >= (format === "9:16" ? 0.0224 : 0.028), `${story} ${format}: ${r.small}`); }
});
test("from eight walks on, month names are cut short, and flags that hide the land are reported", async () => {
  const months = ["January", "February", "March", "April", "May", "June", "July", "August", "September"], walks = (n) => ({ story: "year", moments: [{ do: "open", line: "One a month." }, { do: "walks", list: months.slice(0, n).map((flag, i) => ({ track: ["one", "two", "three"][i % 3], flag })) }, { do: "end", line: "All of them." }] });
  const many = check(good(walks(9)), dir); assert.deepEqual(many.S.moments[1].list.map((x) => x.flag), ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep"]); assert.match(many.warns.join(), /"January" became "Jan"/); assert.equal(check(good(walks(5)), dir).S.moments[1].list[0].flag, "January");
  const { F, R: X, W, sheet: s } = await film(told("year", "16:9")); assert.ok(!/of the land/.test(checkEnd(F, X, s, W).detail)); const big = { ...F, flags: F.flags.map((f) => ({ ...f, end: { ...f.end, grow: 7 } })) }; assert.match(checkEnd(big, X, s, W).detail, /flags cover \d+% of the land/);
});

test("what carries the closing line is never cut by the land, the picture or a flag", async () => {
  for (const story of Object.keys(STORY)) for (const format of ["16:9", "9:16"]) {
    const { F, R: X, W, T, sheet: s } = await film(told(story, format)), what = `${story} ${format}`, cam = F.see(F.seconds - 0.4), box = F.ending.box(); assert.ok(clear(X, s, cam.loc, box) > 0.995, what); assert.ok(box.map(camera(cam, s.size)).every((p) => p.x > 0 && p.x < 1 && p.y > 0 && p.y < 1), what); const e = checkEnd(F, X, s, W, T); assert.ok(e.ok, `${what}: ${e.detail}`); }
  const { F, R: X, W, T, sheet: s } = await film(told("race", "16:9")), wall = { ...X, at: (x, y) => (y < -s.win[1] * 0.3 ? 9 : X.at(x, y)) }, e = checkEnd(F, wall, s, W, T); assert.equal(e.ok, false); assert.match(e.detail, /only \d+% of the closing line's paper is in sight/);
});
test("a place is in sight when its flag is read, and the flag before it steps back", async () => {
  for (const format of ["16:9", "9:16"]) {
    const { F, R: X, sheet: s } = await film({ format, moments: [good().moments[0], { do: "route", track: "way", stops: [{ at: "a", flag: "Here", small: "On a Monday" }, { at: "b", flag: "Then here", small: "By the lake" }, { at: "c", flag: "There" }] }, good().moments[2]] }), f = F.flags.filter((q) => q.read && !q.sign);
    for (const q of f) { const cam = F.see((q.read[0] + q.read[1]) / 2); assert.ok(!hidden(X, s, cam.loc, [q.at[0], q.at[1], X.at(...q.at) + 0.14]), `${format} ${q.flag}`); }
    const [a, b] = f, t = (b.read[0] + b.read[1]) / 2, now = pose(a, t); assert.ok(a.nap || (now.fold > 0.99 && now.grow < 0.9), `${format}: "${a.flag}" still stands as it was`); assert.ok(pose(b, t).fold < 0.01);
  }
});

test("a text that runs over the edge of the picture is cut, one that is out of it isn't", () => {
  const cam = { at: [0, 0, 0], d: 10, az: 0, el: 60, lens: 46 }, box = (x, y, w = 1) => [{ what: "the title", box: [x, y, x + w, y + 0.4] }], what = (...a) => { const e = edges(box(...a), cam, [1920, 1080]); return e.cut.length ? "cut" : e.whole.length ? "in" : "out"; };
  assert.deepEqual([what(-0.5, 0), what(3.6, 0), what(8, 0), what(-9, 0, 18), what(0, -6), what(0, -40)], ["in", "cut", "out", "cut", "out", "out"]);
});
test("in the last picture every printed text is whole or out of the picture, and what can't be helped is refused", async () => {
  for (const story of Object.keys(STORY)) for (const format of ["16:9", "9:16"]) { const { F, sheet: s } = await film(told(story, format)); assert.ok(F.printed.length >= 1, `${story} ${format}`); assert.deepEqual(cutTexts(F, s), [], `${story} ${format}`); }
  const { F, R: X, W, T, sheet: s } = await film(told("two", "16:9"), "side-right"); assert.deepEqual(cutTexts(F, s), []); const see = camera(F.see(F.seconds - 0.4), s.size), from = see([0, 0, 0.05]), to = see([1, 0, 0.05]), x = (0.995 - from.x) / (to.x - from.x), e = checkEnd({ ...F, printed: [{ what: "the opening line", box: [x - 1, 0, x + 1, 0.3] }] }, X, s, W, T); assert.equal(e.ok, false); assert.match(e.detail, /cuts the opening line/);
});
test("the names of two stand once in the last picture: on the tag, or as the sheet's title", async () => {
  for (const layout of ["below", "side", "side-right"]) { const { F, sheet: s } = await film(told("two", "16:9"), layout), e = edges(F.printed, F.see(F.seconds - 0.4), s.size); assert.equal(Boolean(F.ending.title), !e.whole.includes("the title"), layout); }
});
test("both ends of a thread, and the pins they are tied to, are in the picture when it arrives", async () => {
  for (const format of ["16:9", "9:16"]) { const { F, sheet: s } = await film(told("two", format)), cords = F.cords.filter((c) => c.ends); assert.equal(cords.length, 2); for (const c of cords) { const f = F.flags.filter((q) => q.read && !q.sign), t = f.map((q) => q.read[1] - 0.3).find((v) => v > c.when(1)) ?? c.when(1), see = camera(F.see(Math.min(t, c.when(1) + 0.3)), s.size); for (const p of c.ends) { const q = see([p[0], p[1], p[2] + 0.1]); assert.ok(!q.behind && q.x > 0.01 && q.x < 0.99 && q.y > 0.01 && q.y < 0.99, `${format}: ${q.x.toFixed(2)}, ${q.y.toFixed(2)}`); } } }
});
const TALL = { story: "climb", format: "9:16", title: "Mount Rainier", places: { a: [50, 88], b: [52, 60], c: [54, 34] }, tracks: { way: ["a", "b", "c"] }, moments: [{ do: "open", line: "Who is coming?" }, { do: "route", track: "way", stops: [{ at: "a", flag: "Paradise", small: "Friday, 9:00" }, { at: "c", flag: "Summit" }] }, { do: "back", flag: "Paradise, 15:10", small: "Asleep in the car park" }, { do: "end", line: "Everyone came." }] };
test("no printed title is cut while the camera rests at a stop", async () => {
  const { F, sheet: s } = await film(TALL), r = checkStops(F, s); assert.ok(r.ok, r.detail); assert.ok(F.rests.length >= 4); assert.match(r.detail, /no printed title cut at a rest/);
  // the camera as it was, before it went out of the title's way
  const home = F.flags.find((f) => f.flag === "Paradise, 15:10"), was = F.plain.get(home.id); assert.ok(was, "this stop needs the camera to go out of the way"); const old = { ...F, see: () => ({ ...F.see(home.read[0]), ...stand(was) }), rests: F.rests.filter((q) => q.id === home.id) }, bad = checkStops(old, s); assert.equal(bad.ok, false); assert.match(bad.detail, /"Paradise, 15:10".*cuts.*the title/);
});
const START = { title: "Good place to start", land: { imagined: { seed: 4, width: 30, peaks: [{ name: "Mount Finished", at: [54, 34], height: 2600, wide: 1.15 }, { at: [24, 32], height: 1700 }, { at: [38, 22], height: 1500 }, { at: [74, 24], height: 2200 }, { at: [80, 52], height: 1600 }], lakes: [{ name: "Lake Second Thoughts", at: [50, 52] }], names: [{ name: "Blank Page Bay", at: [40, 69], kind: "water" }] } },
  places: { bay: [35, 59], draft: [29, 47], lake: [46, 49], summit: [52, 33], poster: [25, 31], film: [74, 22], web: [77, 47] }, tracks: { up: ["bay", "draft", "lake", "summit"], one: ["draft", "poster"], two: ["summit", "film"], three: ["lake", "web"] },
  moments: [{ do: "open", line: "Nothing here yet." }, { do: "route", track: "up", stops: [{ at: "bay", flag: "Blank Page Bay", small: "Population: one cursor" }, { at: "draft", flag: "First draft", small: "Bad. They always are." }, { at: "lake", flag: "Second look", small: "Fixed what everyone saw" }, { at: "summit", flag: "Signed it", small: "Don't touch it now", keep: true }] }, { do: "routes", list: [{ track: "one", flag: "Poster" }, { track: "two", flag: "Film" }, { track: "three", flag: "Web page" }] }, { do: "end", line: "Which one are you starting?" }] };
test("while the camera rests, an older flag is whole or folded to its bead", async () => {
  for (const format of ["16:9", "9:16", "1:1"]) { const { F, sheet: s } = await film({ ...START, format }), r = checkStops(F, s); assert.ok(r.ok, `${format}: ${r.detail}`); }
  const { F, sheet: s } = await film({ ...START, format: "16:9" }, "inside"), bay = F.flags.find((f) => f.flag === "Blank Page Bay"), rest = F.rests.find((r) => r.what === '"First draft"'), now = pose(bay, rest.from); assert.ok(now.open < 0.02 && now.pole < 0.05, `it has folded before the camera arrives: ${now.open}, ${now.pole}`);
  const flags = F.flags.map((f) => ({ ...f, nap: undefined })), bad = checkStops({ ...F, flags }, s); assert.equal(bad.ok, false); assert.match(bad.detail, /at "First draft".*cuts the flag "Blank Page Bay"/);
});
test("the ball on a pin stays in the picture while its flag is read", async () => {
  const bad = []; for (const [name, spec, layouts] of [["start", START, [undefined, "inside"]], ...Object.keys(STORY).map((k) => [k, null, [undefined]])]) for (const format of ["16:9", "9:16"]) for (const layout of layouts) {
    const { F, sheet: s } = await film(spec ? { ...spec, format } : told(name, format), layout); for (const f of F.flags) { if (!f.paper || !f.read || f.sign) continue; let out = 0; for (let t = f.read[0] + 0.1; t < f.read[1] - 0.1; t += 1 / 12) { const q = pose(f, t), y = camera(F.see(t), s.size)([...f.at, f.z + q.pole + 0.03 + 0.066 * (f.head ?? 1)]).y; if (y < 0) out += 1 / 12; } if (out > 0.3) bad.push(`${name} ${format} ${layout ?? ""} "${f.flag}" ${out.toFixed(1)} s`); }
  }
  assert.deepEqual(bad, []);
});
test("where the camera never rests, no flag stays cut for longer than about a second", async () => {
  const list = [["one", "Shanklin"], ["two", "Brighstone"], ["three", "Yarmouth"], ["four", "Newtown"], ["one", "Ryde"], ["three", "Cowes"]].map(([track, flag]) => ({ track, flag })), { F, sheet: s } = await film({ story: "year", format: "16:9", places: { a: [22, 60], b: [52, 48], c: [78, 34], d: [34, 40] }, tracks: { one: ["b", "c"], two: ["b", "a"], three: ["c", "b"], four: ["b", "d"] }, moments: [good().moments[0], { do: "walks", list }, good().moments[2]] }), r = checkStops(F, s);
  assert.ok(r.ok, r.detail); const bad = checkStops({ ...F, flags: F.flags.map((f) => ({ ...f, nap: undefined })) }, s); assert.equal(bad.ok, false); assert.match(bad.detail, /cuts the flag "[^"]+" for \d\.\d s/);
});
test("a pin comes down from above the picture, also where the camera looks from high up", async () => {
  const FPS = 24, films = [["tall", TALL]]; for (const story of Object.keys(STORY)) for (const format of ["16:9", "9:16"]) films.push([`${story} ${format}`, told(story, format)]);
  for (const [name, spec] of films) {
    const { F, sheet: s } = await film(spec), points = (f, t, z) => [...(f.paper && f.open == null ? flagBox(f, t) : []), [...f.at, f.z - 0.06], [...f.at, f.z + pose(f, t).pole + (f.sign ? 0 : 0.1)]].map((p) => camera(F.see(t), s.size)([p[0], p[1], p[2] + z])), first = (t) => Math.ceil(t * FPS - 1e-6) / FPS;
    if (name === "tall") assert.ok(F.flags.some((f) => !outside(points(f, first(f.t), 1.9), 0)), "the case that needs a higher start");
    for (const f of F.flags) { const d = fall(F, f, s.size), t0 = first(d.from), what = `${name} "${f.flag}"`; assert.ok(outside(points(f, t0, d.z(t0)), 0), `${what} is there from one picture to the next`);
      assert.ok(Math.abs(d.z(f.t + 0.3)) < 1e-9 && d.from <= f.t + 1e-9 && d.from > f.t - 0.6, `${what} lands when it did`); let n = 0; for (let t = t0; t < f.t + 0.3; t += 1 / FPS) { assert.ok(d.z(t) >= d.z(t + 1 / FPS)); if (!outside(points(f, t, d.z(t)), 0)) n++; } assert.ok(d.from > f.t - 1e-9 || n >= 4, `${what} is seen for ${n} pictures on its way`); }
  }
});
test("what has words and is there from one picture to the next is refused", async () => {
  for (const spec of [TALL, { ...START, format: "16:9" }, ...Object.keys(STORY).map((k) => told(k, "9:16"))]) { const made = await film(spec), r = checkEnters(made); assert.ok(r.ok, `${spec.title}: ${r.detail}`); assert.ok(entrances(made).length >= made.F.flags.filter((f) => f.paper).length); }
  const made = await film(TALL), { F } = made, down = { ...F, see: (t) => { const v = F.see(t); return { ...v, loc: [v.look[0], v.look[1] - 0.01, 40] }; } }, bad = checkEnters({ ...made, F: down }); assert.equal(bad.ok, false); assert.match(bad.detail, /"Paradise" at \d+\.\d s/);
});
test("what closes a film comes in from outside the picture, with its shadow, and never jumps", async () => {
  const FPS = 24, step = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p.x - b[i].x, p.y - b[i].y)));
  for (const story of Object.keys(STORY)) for (const format of ["16:9", "9:16", "4:5", "1:1"]) {
    const made = await film(told(story, format)), { F, sheet: s } = made, { last, stamps } = pieces(made), at = (q, t) => q.map(camera(F.see(t), s.size)), what = `${story} ${format}`;
    for (const [i, p] of [last, ...stamps].entries()) { if (!p) { assert.ok(F.ending.form === "summit" || F.ending.form === "stamps", what); continue; }
      const k = Math.round(p.t * FPS), end = Math.ceil(p.lands * FPS); assert.ok(!p.show((k - 1) / FPS) && p.show(k / FPS)); assert.ok(outside(at(p.corners(k / FPS), k / FPS), 0), `${what}: piece ${i} is there from one picture to the next`); assert.ok(outside(at(p.shade(k / FPS), k / FPS), 0), `${what}: the shadow of piece ${i}`);
      for (let n = k; n < end; n++) { const a = at(p.corners(n / FPS), n / FPS), b = at(p.corners((n + 1) / FPS), (n + 1) / FPS); if (!outside(b, 0)) assert.ok(step(a, b) < 0.13, `${what}: piece ${i} jumps by ${step(a, b).toFixed(2)}`); }
      if (!i && F.ending.box) { const a = p.corners(p.lands + 0.1), b = F.ending.box(), far = Math.min(...a.map((q) => Math.hypot(q[0] - b[0][0], q[1] - b[0][1]))); assert.ok(far < 0.08, `${what}: it lands ${far.toFixed(2)} from its place`); assert.ok(p.lands <= F.close + 0.12, `${what}: it lands too late`); } }
    if (F.ending.form === "summit") assert.ok(unfold(F.ending, F.ending.t) * F.ending.w <= 0.021, "the board begins no wider than its pole");
  }
});
test("no title and no flag stays cut for longer than about a second, however slowly the camera moves", async () => {
  // a thread begins at the edge of the land, right beside the title
  const { F, sheet: s } = await film({ story: "two", format: "16:9", title: "Sofia & Marco", places: { a: [22, 24], b: [52, 40], c: [88, 62] }, tracks: {}, moments: [good().moments[0], { do: "string", from: "a", to: "b", name: "Innsbruck", flag: "Her train" }, { do: "string", from: "c", to: "b", name: "Bolzano", flag: "His train" }, { do: "end", line: "Come to Sterzing." }] }, "side-right"), r = checkStops(F, s); assert.ok(r.ok, r.detail); assert.match(r.detail, /longest/);
  for (const q of cutTimes(F, s)) assert.ok(q.seconds <= 1.1 && !q.begins && !q.ends, `${q.what} ${q.seconds}`);
  // the same film with a camera that stays where the title is cut
  const see = F.see, t = Array.from({ length: 400 }, (_, i) => i / 20).find((t) => edges(F.texts, see(t), s.size).cut.includes("the title")); assert.ok(t != null); const bad = checkStops({ ...F, rests: [], see: (x) => see(x > t && x < t + 1.5 ? t : x) }, s); assert.equal(bad.ok, false); assert.match(bad.detail, /the title for 1\.\d s/);
});
test("a flag that will leave for good later can still fold before that", () => {
  const f = { pole: 0.9, yaw: 0, t: 1, nap: [4, 20], away: 9, paper: { w: 1, h: 0.4, head: 0.4, slim: 1 } }, at = (t) => pose(f, t); assert.equal(at(3).open, 1); for (const t of [5, 8, 12, 25]) assert.ok(at(t).open < 0.01 && at(t).pole < 0.05, `${t}: ${at(t).open}, ${at(t).pole}`);
});
test("a flag that is folded for good leaves no pin in the air, and an older one makes room at the same place", async () => {
  const stops = [{ at: "a", flag: "Start" }, { at: "b", flag: "Hut" }, { at: "c", flag: "Top" }]; const { F } = await film({ story: "climb", format: "9:16", moments: [good().moments[0], { do: "route", track: "way", stops }, { do: "back", flag: "Start again" }, good().moments[2]] }), [first] = F.flags.filter((f) => f.flag === "Start"), last = F.flags.find((f) => f.flag === "Start again");
  assert.ok(first.away < last.t && pose(first, last.read[0]).pole < 0.05, `${pose(first, last.read[0]).pole}`); for (const f of F.flags.filter((q) => q.paper && q.end.shut && !q.gone)) assert.ok(pose(f, F.seconds - 0.4).pole < 0.06, `${f.flag}: ${pose(f, F.seconds - 0.4).pole}`);
});
test("the closing board's letters stand upright in a tall picture, and the top of the way is seen below it", async () => {
  const { F, sheet: s } = await film(told("climb", "9:16")), see = camera(F.see(F.seconds - 0.4), s.size), [a, b, c, d] = F.ending.box().map(see), slant = (p, q) => Math.atan2(Math.abs(p.x - q.x) * s.size[0], Math.abs(p.y - q.y) * s.size[1]) * (180 / Math.PI); assert.ok(slant(a, d) < 4.5 && slant(b, c) < 4.5, `${slant(a, d)}, ${slant(b, c)}`); const top = see(F.route.pts.at(-1)); assert.ok(top.y > Math.max(c.y, d.y), "the board hangs above the summit");
});
test("a walk's flag stands in its middle for a month or a number, and at its end for a place", async () => {
  for (const s of ["Jan", "March", "3", "Week 2", "Saturday", "三月", "第2周", "Day 1", "2nd"]) assert.ok(isTime(s), s); for (const s of ["Yarmouth", "The Needles", "Marston", "Mayfield", "牛奶海", "Three Bridges"]) assert.ok(!isTime(s), s);
  const { F, W } = await film({ story: "year", moments: [good().moments[0], { do: "walks", list: [{ track: "one", flag: "Jan" }, { track: "two", flag: "Ventnor" }, { track: "three", flag: "Ryde" }] }, good().moments[2]] }), far = (f, p) => Math.hypot(f.at[0] - p[0], f.at[1] - p[1]), at = (name) => F.flags.find((f) => f.flag === name);
  assert.ok(far(at("Ventnor"), W.tracks.two.at(-1)) < 0.12); assert.ok(far(at("Ryde"), W.tracks.three.at(-1)) < 0.12); assert.ok(far(at("Jan"), W.tracks.one.at(-1)) > 0.3);
});
test("the names of a row of stamps have one size and stay inside their squares", async () => {
  const names = ["Freshwater Bay", "Ryde", "The Needles"], { G, sheet: s } = await film({ story: "year", moments: [good().moments[0], { do: "walks", list: names.map((flag, i) => ({ track: ["one", "two", "three"][i], flag })) }, good().moments[2]] }), n = named(G, s), { w, h } = s.cells[0];
  for (const k of ["place", "stamp"]) { assert.equal(typeof n[k].e, "number"); assert.equal(n[k].rows.length, 3); assert.ok(n[k].rows.flat().every((r) => r.length * 0.5 * n[k].e <= w), k); assert.ok(n[k].rows.every((r) => r.length * n[k].e * 1.04 < h)); } assert.equal(n.place.rows[0].length, 2, "a long name takes two lines"); assert.equal(n.place.rows[1].length, 1);
});
test("a paper lies in another one's shadow only where the sun says so", () => {
  const paper = (x, y, z = 1) => [[x, y, z], [x + 1, y, z], [x + 1, y, z - 0.4], [x, y, z - 0.4]], sun = [0, -0.6, 0.8]; assert.ok(shaded(paper(0, 0, 0.6), paper(0, -0.3, 1), sun) > 0.9); assert.equal(shaded(paper(0, 0), paper(0, 0.4), sun), 0); assert.equal(shaded(paper(0, 0), paper(3, -0.4), sun), 0);
});
test("the opening line is large enough to be read on a phone", async () => {
  for (const layout of ["below", "top"]) { const { T, sheet: s } = await film({ ...told("invite", "16:9"), moments: [{ do: "open", line: "Six beds, four taken." }, ...STORY.invite, { do: "end", line: "All six taken.|See you Friday night." }] }, layout); assert.ok(T.opens.e >= 0.3, `${layout}: ${T.opens.e}`); assert.ok(T.slip.e >= T.opens.e * 1.5, `${layout}: ${T.slip.e / T.opens.e}`); assert.equal(s.layout, layout); }
});

/* ---------- a real picture ---------- */

test("one real picture, from file to frame", { skip: !findRenderer() && "Blender isn't here" }, () => {
  const file = join(dir, "map.json"), run = (f, ...a) => spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/build.mjs", import.meta.url)), f, "--out", join(dir, "out"), ...a], { encoding: "utf8", timeout: 900000 }); writeFileSync(file, JSON.stringify(good({ look: "field" })));
  const r = run(file, "--at", "8", "--size", "480", "--samples", "4"); assert.equal(r.status, 0, r.stderr); const png = readFileSync(join(dir, "out", "an-island-16x9-at-8.png")); assert.equal(png.readUInt32BE(16), 480);
  // the whole way to a film: two and a half seconds of it, very small. It waits its turn if another film is being drawn on this machine
  const all = spawnSync(process.execPath, [fileURLToPath(new URL("../scripts/build.mjs", import.meta.url)), file, "--out", join(dir, "film"), "--size", "160", "--samples", "1"], { encoding: "utf8", timeout: 5400000, env: { ...process.env, RAISED_MAP_TEST_FRAMES: "60" } }); assert.equal(all.status, 0, all.stdout + all.stderr);
  for (const f of ["an-island-16x9.mp4", "an-island-16x9-poster.jpg", "an-island-16x9-sheet.jpg", "map.resolved.json", "quality-report.md"]) assert.ok(existsSync(join(dir, "film", f)), f); assert.match(readFileSync(join(dir, "film", "quality-report.md"), "utf8"), /\| picture \| pass \| 60 frames, no jumps/); assert.ok(!existsSync(join(dir, "film", "work")));
  writeFileSync(file, "{}"); const bad = run(file); assert.equal(bad.status, 1); assert.match(bad.stderr, /needs fixing/); assert.ok(!existsSync(join(dir, "out", "an-island-16x9.mp4")));
});
