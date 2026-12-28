// node --test tests/
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { check } from "../scripts/spec.mjs";
import { checkInput, checkFraming, checkOverlap, checkCaption, checkMotion, checkLight, checkTiming } from "../scripts/checks.mjs";
import { lookFor, LOOKS, VARIANTS } from "../scripts/looks.mjs";

const dir = mkdtempSync(join(tmpdir(), "pge-test-"));
mkdirSync(join(dir, "p"));
for (let i = 1; i <= 12; i++) writeFileSync(join(dir, "p", `${String(i).padStart(2, "0")}-x.jpg`), "x");
writeFileSync(join(dir, "song.m4a"), "x");
after(() => rmSync(dir, { recursive: true, force: true }));

test("a minimal spec gets the defaults", () => {
  const { errors, spec } = check({ photos: "p" }, dir);
  assert.deepEqual(errors, []);
  assert.equal(spec.format, "9:16"); assert.equal(spec.variant, "glide"); assert.equal(spec.look, "golden");
  assert.equal(spec.music, "built-in"); assert.equal(spec.order, "auto"); assert.equal(spec.ends, "black");
  assert.equal(spec.photos.length, 12);
});

test("every problem is listed at once", () => {
  const { errors } = check({ photos: ["01-x.jpg"].map((f) => join("p", f)), format: "2:1", variant: "spin", look: "neon", end: "nope.jpg", caption: "x".repeat(40), music: { file: "missing.mp3" } }, dir);
  assert.ok(errors.length >= 6, errors.join("\n"));
  assert.ok(errors.some((e) => /needs 8 to 60/.test(e)));
});

test("photos are never listed twice", () => {
  const f = join("p", "01-x.jpg");
  const { errors } = check({ photos: Array(9).fill(f) }, dir);
  assert.ok(errors.some((e) => /never repeated/.test(e)));
});

test("a Chinese caption is held to 14 characters", () => {
  assert.equal(check({ photos: "p", caption: "夏天慢慢地过去了" }, dir).errors.length, 0);
  assert.ok(check({ photos: "p", caption: "夏天慢慢地过去了夏天慢慢地过去了" }, dir).errors.length);
});

test("custom looks take only known knobs in range", () => {
  assert.equal(check({ photos: "p", look: { base: "rose", swirl: 0.03, light: "#FFCCAA" } }, dir).errors.length, 0);
  assert.ok(check({ photos: "p", look: { swirl: 1 } }, dir).errors.length);
  assert.ok(check({ photos: "p", look: { glitter: 1 } }, dir).errors.length);
});

test("music can be a file, built-in or none", () => {
  assert.equal(check({ photos: "p", music: { file: "song.m4a", start: 12 } }, dir).errors.length, 0);
  assert.equal(check({ photos: "p", music: "none" }, dir).spec.music, "none");
});

test("every look and variant resolves; the swirl is on and subtle by default", () => {
  for (const k of Object.keys(LOOKS)) { const l = lookFor(k); assert.equal(l.groundLin.length, 3); assert.ok(l.swirl > 0 && l.swirl <= 0.06); }
  assert.ok(VARIANTS.flash.flash && VARIANTS.echo.echo);
});

test("the pearl look no longer lifts its blacks above the others", () => {
  assert.ok(LOOKS.pearl.lift <= LOOKS.golden.lift && LOOKS.pearl.curve <= LOOKS.golden.curve);
});

test("overlap: a big face over clutter fails, other trouble warns, and a night set says so", () => {
  const base = { total: 1, colour: 0.2, face: 0, faceBusy: 0, faceSize: 0, faces: 0, subject: 0, bright: 0, bigFace: false };
  assert.equal(checkOverlap([{ ...base, pair: ["a", "b"] }]).ok, true);
  const f = checkOverlap([{ ...base, pair: ["a", "b"], bigFace: true, faceSize: 0.2, faceBusy: 0.8 }]);
  assert.equal(f.ok, false);
  const w = checkOverlap([{ ...base, pair: ["lantern", "ramen"], subject: 0.9 }], { night: true });
  assert.equal(w.ok, true); assert.equal(w.warn, true); assert.match(w.detail, /night set/);
});

test("input: more than 2x enlargement fails, near-duplicates warn", () => {
  assert.equal(checkInput({ count: 10, blowups: [{ file: "a", k: 2.4 }] }).ok, false);
  assert.equal(checkInput({ count: 10, blowups: [{ file: "a", k: 1 }], dupes: [["a", "b"]] }).warn, true);
});

test("framing fails when a face is cut", () => {
  assert.equal(checkFraming([{ file: "a", faces: true, inside: -0.02 }]).ok, false);
  assert.equal(checkFraming([{ file: "a", faces: true, inside: 0.1 }]).ok, true);
});

test("caption: contrast and safe area", () => {
  assert.equal(checkCaption({ ratio: 5, box: [0.2, 0.7, 0.8, 0.76], text: "x", shade: 1 }, "9:16").ok, true);
  assert.equal(checkCaption({ ratio: 2, box: [0.2, 0.7, 0.8, 0.76], text: "x", shade: 3 }, "9:16").ok, false);
  assert.equal(checkCaption({ ratio: 5, box: [0.2, 0.8, 0.8, 0.86], text: "x", shade: 1 }, "9:16").ok, false);
});

test("motion and light grades", () => {
  assert.equal(checkMotion({ n: 50, ratio: 1.01, speed: 22.8, plan: 22.6, jitterMed: 0.1, jitter95: 0.8, cross: 0.05 }).ok, true);
  assert.equal(checkMotion({ n: 50, ratio: 1.2, speed: 27, plan: 22.6, jitterMed: 0.1, jitter95: 0.8, cross: 0.05 }).ok, false);
  assert.equal(checkLight([{ t: 1, clip: 0.09, p2: 10, milky: false }]).ok, false);
  assert.equal(checkLight([{ t: 1, clip: 0.04, p2: 10, milky: false }]).warn, true);
  assert.equal(checkLight([{ t: 1, clip: 0.1, p2: 10, milky: false, brief: true }]).warn, true); // a flash burst
  assert.equal(checkLight([{ t: 1, clip: 0, p2: 80, milky: true }]).warn, true);
});

test("timing: peaks on the grid pass, a peak off the grid fails", () => {
  assert.equal(checkTiming({ peaks: [0.8, 1.1], grid: [0.8, 1.1, 1.4], step: 0.3, music: "x" }).ok, true);
  assert.equal(checkTiming({ peaks: [0.8, 1.2], grid: [0.8, 1.1, 1.4], step: 0.3, music: "x" }).ok, false);
});
