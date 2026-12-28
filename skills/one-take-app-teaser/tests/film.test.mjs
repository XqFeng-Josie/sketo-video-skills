import { test } from "node:test";
import assert from "node:assert/strict";
import { magnification, outside, plan } from "../scripts/camera.mjs";
import { continuity, cutText, lint, textFindings } from "../scripts/checks.mjs";
import { closing, direct, framings, stageFor } from "../scripts/direct.mjs";
import { LOOKS } from "../scripts/looks.mjs";
import { bestCut, content } from "../scripts/match.mjs";
import { readSpec, SpecError } from "../scripts/spec.mjs";
import { screen, patches } from "./helpers.mjs";

const small = (id, o = {}) => screen(id, { rects: patches(900, 480, 300, 200, 11), texts: [["Orders today", 60, 60, 34], ["Harbour map", 900, 440, 22], ...Array.from({ length: 7 }, (_, i) => [`Order ${i} from the quay`, 60, 170 + i * 70, 18])], ...o }), big = (id, o = {}) => screen(id, { rects: patches(200, 150, 900, 600, 11), texts: [["Harbour map", 200, 60, 40]], ...o });
const cut = (A, B) => { const from = [900, 480, 300, 200], to = [200, 150, 900, 600], [a, b] = A.regionFlip ? [to, from] : [from, to], c = bestCut(A, B, a, b, 1920, 1080); return { from: a, to: b, what: "map", score: c.score }; };
const film = (over = {}, look = "glide", make = {}) => { const shots = [small("list", make), big("map", make), small("again", make)], spec = readSpec({ name: "Quay", look, shots: shots.map((s) => ({ id: s.id, image: s.id })), ...over }), stage = stageFor(spec, shots); shots[1].regionFlip = true; const cuts = [null, cut(shots[0], shots[1]), cut(shots[1], shots[2])], d = direct(spec, shots, cuts, LOOKS[look], { stage, regionOf: (s, r) => r }); return { shots, spec, stage, cuts, ...d, lint: lint(d.st, { cuts, visible: (k, q) => ({ content: content(shots[k], q) }), end: d.end }) }; };

for (const look of Object.keys(LOOKS)) test(`${look}: no jump at any cut, nothing enlarged, no dead stretch`, () => {
  const f = film({}, look); for (const c of f.lint.cuts) { assert.ok(c.gapPx <= 1, `gap ${c.gapPx}`); assert.ok(c.stepPx <= 1, `step ${c.stepPx}`); } assert.deepEqual(f.lint.errors.filter((e) => ["continuity", "soft", "still", "end hold", "too fast", "edge"].includes(e.check)), []); assert.ok(f.seconds >= 7 && f.seconds <= 15, "seconds " + f.seconds);
});
for (const format of ["9:16", "1:1"]) test(`${format} films work from dense captures`, () => { const f = film({ format, }, "glide", { density: 6 }); assert.deepEqual(f.lint.errors.filter((e) => ["continuity", "soft", "edge"].includes(e.check)), []); assert.ok(f.end.bandH > 180); });
test("ordinary laptop screenshots in 9:16 get the band all the time instead of a tiny strip or blur", () => {
  const shots = [small("a", { density: 2 }), big("b", { density: 2 })], s = stageFor(readSpec({ name: "Q", format: "9:16", shots: [{ image: "a" }, { image: "b" }] }), shots); assert.ok(s.always >= 0.16 && s.always <= 0.32 || s.W < 1080, JSON.stringify(s)); assert.ok(s.notes.length);
});
test("small screenshots make a smaller film, and tiny ones are refused with the size they'd need", () => {
  const at = (density) => stageFor(readSpec({ name: "Q", shots: [{ image: "a" }, { image: "b" }] }), [small("a", { density }), big("b", { density })]); assert.equal(at(1).W, 1440); assert.match(at(1).notes[0], /too small for a sharp 1920/); assert.throws(() => at(0.5), (e) => e instanceof SpecError && /720 x 450 pixels/.test(e.message));
});
test("the camera seeks frames that don't cut through words", () => {
  const s = small("list"), [v] = framings(s, [60, 60, 400, 560], 1920, 1080), left = v.at[0] - 960 / v.z, top = v.at[1] - 540 / v.z; for (const t of s.texts.slice(2)) { assert.ok(left <= t.x || left >= t.x + t.w); assert.ok(top <= t.y || top >= t.y + t.h); }
});
test("the closing view ends between two lines of text", () => {
  const s = small("list"), c = closing(s, 1920, 1080, "16:9"), y = c.y0 + c.vh; for (const t of s.texts) assert.ok(y <= t.y + 0.5 || y >= t.y + t.h - 0.5, `${t.t} is cut at ${y}`);
});
// failing cases, one for each check
const still = (keys, shots = [small("a")], more = {}) => plan({ size: [1920, 1080], fps: 60, seconds: 6, settle: 5.5, keys, shots: shots.map((s, i) => ({ id: s.id, scale: s.density, from: i * 3, to: i < shots.length - 1 ? 3 : 1e6, size: s.size, texts: s.texts, match: i ? { from: [900, 480, 300, 200], to: [200, 150, 900, 600] } : null })), ...more });
const names = (st, cuts = [null], shots = [small("a")]) => lint(st, { cuts, visible: (k, q) => ({ content: content(shots[k], q) }), end: {} }).errors.map((e) => e.check);
test("lint: a heading cut by the edge while the camera rests", () => { const st = still([{ t: 0, shot: "a", at: [590, 300], z: 2, dwell: 1 }, { t: 6, shot: "a", at: [592, 300], z: 2.02, dwell: 1 }]); assert.ok(cutText(st).some((c) => c.text === "Orders today" && c.edge === "left")); assert.ok(textFindings(st).findings.length); });
test("lint: a camera that stands still, and a frame with nothing in it", () => { const e = names(still([{ t: 0, shot: "a", at: [600, 780], z: 4, dwell: 2 }, { t: 3.5, shot: "a", at: [600, 780], z: 4, dwell: 2 }, { t: 5.5, shot: "a", at: [720, 450], z: 1.34 }])); assert.ok(e.includes("still"), e.join()); assert.ok(e.includes("empty"), e.join()); });
test("lint: type too small to read", () => { const s = (id) => screen(id, { size: [4000, 2500], texts: Array.from({ length: 30 }, (_, i) => [`A line of small words ${i}`, 1500, 60 + i * 70, 16]) }), two = [s("a"), s("b")]; assert.ok(names(still([{ t: 0, shot: "a", at: [2000, 1250], z: 0.5 }, { t: 5.5, shot: "b", at: [1990, 1250], z: 0.51 }], two), [null, { score: 1, state: true }], two).includes("small type")); });
test("lint: a weak match, a soft picture and a jump are all named", () => {
  const shots = [small("a", { density: 1 }), big("b", { density: 1 })], st = still([{ t: 0, shot: "a", at: [1050, 580], z: 3 }, { t: 3, shot: "b", at: [650, 450], z: 1.6 }, { t: 5.5, shot: "b", at: [720, 450], z: 1.34 }], shots); let e = names(st, [null, { score: 0.05, what: "x" }], shots); assert.ok(e.includes("weak match")); assert.ok(e.includes("soft"));
  st.shots[1].O = [st.shots[1].O[0] + 5, st.shots[1].O[1]]; e = names(st, [null, { score: 0.5 }], shots); assert.ok(e.includes("continuity")); assert.ok(continuity(st)[0].gapPx > 1);
});

test("a camera that leans over a small screenshot leans less rather than look past its edges or its pixels", () => {
  const film = (lean) => plan({ size: [1920, 1080], fps: 60, seconds: 4, settle: 3, shots: [{ id: "a", scale: 2, from: 0, to: 1e6, size: [1440, 900], open: false, state: false, match: null, texts: [] }], keys: [{ t: 0, shot: "a", at: [600, 400], z: 1.7, yaw: 22 * lean, pitch: 34 * lean, roll: 11 * lean }, { t: 2, shot: "a", at: [700, 450], z: 1.8, dwell: 1 }, { t: 3, shot: "a", at: [700, 450], z: 1.8 }] });
  const st = film(1); assert.ok(outside(st, 0, 0) < 2, `${outside(st, 0, 0).toFixed(1)} px past the edge`); assert.ok(magnification(st, 0, 0) < 1.25 * 2, magnification(st, 0, 0).toFixed(2)); assert.ok(st.ang.some((a) => Math.abs(a[0]) > 0.02), "it still leans");
});
test("a view with a bare strip along one side loses to one without", () => {
  const s = screen("a", { rects: patches(200, 300, 1000, 560, 5) }); for (const f of framings(s, [600, 320, 200, 100], 1920, 1080).slice(0, 3)) assert.ok((300 - (f.at[1] - 540 / f.z)) / (1080 / f.z) < 0.27, `bare above: ${((300 - (f.at[1] - 540 / f.z)) / (1080 / f.z)).toFixed(2)}`);
});
