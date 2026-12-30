// Every layout check with a fixture that makes it fail. The fixtures are page reports in the
// renderer's own format (tests/fixtures/reports/*.json); render.test.mjs drives the real renderer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { checkPages, checkCredit, checkFraming } from "../scripts/checks.mjs";

const rep = (n) => JSON.parse(readFileSync(new URL(`./fixtures/reports/${n}.json`, import.meta.url), "utf8"));

test("a clean page passes", () => {
  const r = checkPages(rep("clean"));
  assert.deepEqual(r, { layout: [], input: [] });
});

test("widow: a passage whose last line holds one word fails", () => {
  const r = checkPages(rep("widow"));
  assert.equal(r.layout.length, 1);
  assert.match(r.layout[0], /p1-mark ends on a widow \(its last line holds one word\)/);
});

test("widow in Chinese: a last line of two characters fails", () => {
  assert.match(checkPages(rep("widow-zh")).layout[0], /ends on a widow \(its last line holds 2 characters\)/);
});

test("margin notes: collisions with the type, another note, a flag, and the page edge all fail", () => {
  const msgs = checkPages(rep("collisions")).layout.join("\n");
  assert.match(msgs, /note p1-note .* collides with the text line/);
  assert.match(msgs, /notes p1-note and p2-note collide/);
  assert.match(msgs, /note p2-note .* collides with a paper flag/);
  assert.match(msgs, /note p3-note .* runs off the page/);
});

test("a quote that is not on its page, or runs off it, fails", () => {
  const msgs = checkPages(rep("off-page")).layout.join("\n");
  assert.match(msgs, /the quote for p1-mark is not on its page/);
  assert.match(msgs, /the quote for p2-mark runs off the page/);
});

test("characters the hand can't write are an input problem", () => {
  assert.match(checkPages(rep("missing-chars")).input[0], /can't write: ★/);
});

test("credit: the colophon must carry every quoted book's title and author", () => {
  const spreads = [{ left: { kind: "blank" }, right: { kind: "colophon", lines: [{ text: "These notes were made in" }, { text: "Walden" }] } }];
  const out = checkCredit({ books: [{ title: "Walden", author: "Henry David Thoreau", passages: [{}] }], spreads });
  assert.deepEqual(out, ["the credit is missing the author of “Walden” (Henry David Thoreau)"]);
  assert.deepEqual(checkCredit({ books: [{ title: "Walden", author: "Henry David Thoreau", passages: [{}] }], spreads: [], credit: { text: "Henry David Thoreau, Walden" } }), []);
  assert.ok(checkCredit({ books: [{ title: "Walden", author: "", passages: [{}] }], spreads: [], credit: null }).some((m) => /no colophon or credit/.test(m)));
});

test("framing: a passage outside the shot, or type too small, fails", () => {
  const planned = { W: 1080, H: 1920, untimed: ["p3-note"], framing: [
    { passage: "p1", t: 5, cam: { x: 550, y: 800, z: 1 }, box: { x0: 100, x1: 700, y0: 700, y1: 800 }, size: 36 },
    { passage: "p2", t: 9, cam: { x: 550, y: 800, z: 1 }, box: { x0: -400, x1: 300, y0: 700, y1: 800 }, size: 36 },
    { passage: "p3", t: 14, cam: { x: 550, y: 800, z: 0.6 }, box: { x0: 200, x1: 700, y0: 700, y1: 800 }, size: 36 },
  ] };
  const out = checkFraming(planned);
  assert.equal(out.length, 3);
  assert.match(out[0], /p2: the passage is not wholly in frame/);
  assert.match(out[1], /p3: the passage's type is 22 px/);
  assert.match(out[2], /marks never drawn: p3-note/);
});
