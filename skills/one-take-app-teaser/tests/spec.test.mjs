import { test } from "node:test";
import assert from "node:assert/strict";
import { file, readSpec, SpecError } from "../scripts/spec.mjs";
import { bandColours, contrast, LOOKS, PALETTES, productColour } from "../scripts/looks.mjs";
import { BRAND_SUPPORT, fromBrand } from "../scripts/brand-map.mjs";
import { readFileSync } from "node:fs";

const ok = () => ({ name: "Larkfield", shots: [{ image: "a.png" }, { image: "b.png" }] });
const problems = (s) => { try { readSpec(s); } catch (e) { assert.ok(e instanceof SpecError, e.stack); return e.list; } return []; };

test("a short spec gets sensible defaults", () => {
  const s = readSpec(ok()); assert.equal(s.format, "16:9"); assert.equal(s.look, "glide"); assert.equal(s.palette, "product"); assert.deepEqual(s.shots.map((q) => q.id), ["screen-1", "screen-2"]); assert.equal(file(s), "larkfield");
});
test("every problem is listed at once, in plain words", () => {
  const p = problems({ line: "", format: "4:3", look: "neon", colour: 1, shots: [{ image: "a.png", page: "b" }, { image: "c", match: { from: "card" } }, { video: "v.mp4", length: 40, mask: "x" }] }).join("\n");
  for (const m of [/"name" is required/, /"line"/, /16:9, 9:16, 1:1/, /glide, level, low, drift/, /"colour" is not a field/, /exactly one of/, /"match" is/, /from 0.4 to 8/, /"mask" is a list/]) assert.match(p, m);
});
test("limits: one screen, ten screens, long words, Chinese counted double", () => {
  assert.match(problems({ ...ok(), shots: [{ image: "a" }] })[0], /2 to 9/); assert.match(problems({ ...ok(), shots: Array(10).fill(0).map((_, i) => ({ image: i + ".png" })) })[0], /2 to 9/);
  assert.match(problems({ ...ok(), name: "A name that is far too long for a band" })[0], /26 letters/); assert.equal(problems({ ...ok(), name: "一二三四五六七八九十一二三" }).length, 0); assert.equal(problems({ ...ok(), name: "一二三四五六七八九十一二三四" }).length, 1);
});
test("the first shot can't have a match, two shots can't share a name, file:// pages are refused", () => {
  assert.match(problems({ ...ok(), shots: [{ image: "a", match: { from: "#1", to: "#1" } }, { image: "b" }] })[0], /nothing before it/);
  assert.match(problems({ ...ok(), shots: [{ id: "a", image: "a" }, { id: "a", image: "b" }] })[0], /two shots are called/); assert.match(problems({ ...ok(), shots: [{ page: "file:///etc/x.html" }, { image: "b" }] })[0], /http/);
});
test("a faint palette is refused, the built-in ones all read", () => {
  assert.match(problems({ ...ok(), palette: { ground: "#cccccc", ink: "#ffffff" } })[0], /4.5:1/); for (const [n, p] of Object.entries(PALETTES)) assert.ok(contrast(p.ground, p.ink) >= 4.5, n); assert.ok(Object.keys(LOOKS).length >= 4);
});
test("the band takes the product's own strongest colour, and stays readable", () => {
  const d = new Uint8Array(300 * 100 * 3).fill(250); for (let i = 0; i < 3000; i++) d.set([179, 18, 110], i * 3); const im = { d };
  assert.equal(productColour([im]), "#b3126e"); assert.equal(bandColours("product", [im]).ink, "#ffffff"); assert.equal(bandColours("product", [{ d: new Uint8Array(3000).fill(240) }]).name, "deep");
  for (const g of ["#777777", "#ff8800", "#3366ff", "#22aa66"]) { const b = bandColours({ ground: g }, []); assert.ok(contrast(b.ground, b.ink) >= 4.5, g + b.ink); }
});
test("brand.json maps to the closing band and matches sketo.json", () => {
  const j = JSON.parse(readFileSync(new URL("../sketo.json", import.meta.url))); assert.equal(j.brandSupport, BRAND_SUPPORT);
  const s = readSpec({ ...ok(), ...fromBrand({ roles: { accent: "#1d5a45", onAccent: "#ffffff" } }) }); assert.equal(s.palette.ground, "#1d5a45");
});
