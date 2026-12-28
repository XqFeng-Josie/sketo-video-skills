import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
import { bestCut, feasible, find, grade, propose, settle } from "../scripts/match.mjs";
import { guessDensity, region, withWords } from "../scripts/shots.mjs";
import { bestOrder, onMenu } from "../scripts/make.mjs";
import { screen, patches } from "./helpers.mjs";

const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
const A = screen("list", { rects: [...patches(900, 480, 300, 200, 11)], texts: [["Orders today", 60, 60, 34], ["Harbour map", 900, 440, 22]] });
const B = screen("map", { rects: [...patches(200, 150, 900, 600, 11)], texts: [["Harbour map", 200, 60, 40]] });
const C = screen("table", { texts: Array.from({ length: 12 }, (_, i) => [`Row ${i} of many`, 200, 150 + i * 50, 18]) });

test("a thumbnail is found inside the full view, at the right size and place", () => {
  const f = find(A, [900, 480, 300, 200], B); assert.ok(f.v > 0.9, "alike " + f.v); assert.ok(near(f.b, [200, 150, 900, 600], 3), String(f.b));
  const p = propose(A, B, 1920, 1080)[0]; assert.equal(grade(p.score), "strong"); assert.ok(Math.abs(p.to[2] / p.from[2] - 3) < 0.03);
});
test("two screens with nothing in common score weak, never strong", () => { for (const m of propose(A, C, 1920, 1080)) assert.notEqual(grade(m.score), "strong", m.what); });
test("the same words on otherwise different screens are a weak cut", () => {
  const a = screen("a", { rects: patches(500, 300, 700, 500, 3), texts: [["Tobi", 300, 400, 16]] }), b = screen("b", { rects: patches(500, 100, 800, 700, 8), texts: [["Tobi", 300, 300, 34]] }), c = bestCut(a, b, [300, 400, 35, 20], [300, 300, 75, 42], 1920, 1080); assert.equal(grade(c.score), "weak", "score " + c.score);
});
test("a screen that only changes a little is a strong match on itself", () => {
  const rects = patches(200, 150, 900, 600, 5), a = screen("a", { rects }), b = screen("b", { rects: [...rects, [300, 200, 120, 40, [200, 20, 90]]] }), p = propose(a, b, 1920, 1080)[0]; assert.equal(grade(p.score), "strong"); assert.ok(Math.abs(p.to[2] / p.from[2] - 1) < 0.01);
});
test("an ordinary screenshot can't hold a 3x match, and says how big it would have to be", () => {
  const a = { ...A, density: 1, px: [1440, 900] }, f = feasible(a, B, [900, 480, 300, 200], [200, 150, 900, 600], 1920, 1080); assert.match(f.needs.join(" "), /"list" needs a [\d.]+x screenshot \(this one is 1x\)/);
});
test("regions by number, by words and by box; wrong ones are explained", () => {
  assert.deepEqual(region(A, [1, 2, 30, 40], "m"), [1, 2, 30, 40]); assert.equal(region(A, "text:harbour map", "m")[0], 900); assert.throws(() => region(A, "#99", "m"), /has no region #99/); assert.throws(() => region(A, "text:Invoices", "m"), /not found/); assert.throws(() => region(A, [1400, 0, 200, 40], "m"), /reaches outside/); assert.ok(region(A, "#1", "m"));
});
test("screen sizes are guessed: laptop 2x, phone 3x, small 1x", () => { assert.deepEqual([[2880, 1800], [1440, 900], [1170, 2532], [750, 1334], [390, 844]].map((p) => guessDensity(...p)), [2, 1, 3, 2, 1]); });
test("the suggested order avoids the weakest cut", () => { const s = { "0.1": 0.1, "0.2": 0.8, "1.2": 0.7 }; assert.deepEqual(bestOrder(3, (a, b) => s[`${Math.min(a, b)}.${Math.max(a, b)}`]), [0, 2, 1]); });
test("masking by a sign covers the lines with that sign, not everything", () => { const s = { id: "a", texts: ["Mara", "mara@larkfield.example", "Total 12"].map((t) => ({ t, x: 0, y: 0, w: 9, h: 9 })) }; assert.deepEqual(withWords(s, "text:@").map((t) => t.t), ["mara@larkfield.example"]); assert.equal(withWords(s, "text:mara")[0].t, "Mara"); assert.equal(withWords(s, "text:mara").length, 2); });

test("a chosen match is laid exactly, on the screenshots' own pixels", { skip: spawnSync("ffmpeg", ["-version"]).status !== 0 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "ota-")), save = (id, x, y, w) => { const W = 2880, H = 1800, d = Buffer.alloc(W * H * 3, 255); for (const [px, py, pw, ph, c] of patches(x * 2, y * 2, w * 2, w * 1.2, 11, 12)) for (let j = Math.round(py); j < py + ph; j++) for (let i = Math.round(px); i < px + pw; i++) for (let q = 0; q < 3; q++) d[(j * W + i) * 3 + q] = c[q]; const file = join(dir, id + ".png"); spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", `${W}x${H}`, "-i", "-", file], { input: d }); return { id, file, clip: null, density: 2, size: [1440, 900] }; };
  const a = save("a", 100, 100, 300), b = save("b", 500, 200, 600), r = settle(a, [100, 100, 300, 180], b, [501.3, 198.9, 597.6, 358.6]); r.b.forEach((v, i) => assert.ok(Math.abs(v - [500, 200, 600, 360][i]) < 0.5, `${r.b}`));
});
test("a menu that stays put on every screen isn't taken for something two screens share", () => {
  const box = [40, 200, 200, 120], page = (id, menu, seed) => screen(id, { rects: [...(menu ? patches(...box, 5) : []), ...patches(500, 200, 700, 500, seed)], texts: [] }), all = [page("a", true, 21), page("b", true, 22), page("c", true, 23)];
  assert.equal(onMenu(all, 1, { from: box, to: box }), true); assert.equal(onMenu([all[0], all[1], page("c", false, 23)], 1, { from: box, to: box }), false); assert.equal(onMenu(all, 1, { from: box, to: [500, 200, 700, 420] }), false);
});
