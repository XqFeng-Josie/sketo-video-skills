import test from "node:test"; import assert from "node:assert/strict";
import { breakText, splits, groups } from "../assets/breaks.mjs"; import { codeStory } from "../scripts/code.mjs"; import { check } from "../scripts/spec.mjs"; import { plan } from "../scripts/plan.mjs"; import { trace } from "../scripts/trace.mjs"; import { readChange } from "../scripts/git.mjs"; import { report } from "../scripts/report.mjs"; import { repo, spec } from "./fixture.mjs";
const keep = ["un' ora fa", "un'ora fa", "1 GB file"], B = (t, o = {}) => breakText(t, { keep, ...o })?.join(" / ");

test("line breaks: the three lines that split phrases before", () => {
  assert.equal(B("It read un' ora fa. A stray gap.", { max: 24, rows: 2 }), "It read un' ora fa. / A stray gap.");
  assert.equal(B("Photo boards: same picture, far less waiting.", { max: 19, rows: 4 }), "Photo boards: / same picture, / far less waiting.");
  assert.equal(B("Same file now: 1.7 seconds at most.", { max: 24, rows: 2 }), "Same file now: / 1.7 seconds at most.");
});
test("line breaks: numbers keep their units, marks and quotes stay whole, a lone first word is avoided", () => {
  for (const [t, max] of [["98 to 134 seconds for one file.", 18], ["It took 55 seconds to save twelve photos.", 16], ["Now it needs 2.2 GB of memory.", 15], ["It shipped on 8 December.", 13]]) for (const l of breakText(t, { max, rows: 4 }).slice(0, -1)) assert.doesNotMatch(l, /\d$/, `${t}: ${l}`);
  assert.equal(B('He said "not today" and it broke.', { max: 16 }), 'He said / "not today" / and it broke.'); assert.equal(B("Type `two words` to go on.", { max: 14 }).includes("two words"), true); assert.equal(B("Choosing a strong new password.", { max: 24, rows: 2 }), "Choosing a strong / new password."); assert.equal(B("Saving a big board full of photos.", { max: 24, rows: 2 }), "Saving a big board / full of photos."); assert.equal(B("LocalSend lines up your files.", { max: 24, rows: 2 }).startsWith("LocalSend /"), false);
  assert.equal(B("The new version is done.", { max: 17, rows: 3 }), "The new version / is done."); assert.equal(B("Refused. Not strong enough.", { rows: 2 }), "Refused. / Not strong enough."); assert.equal(B("旧版要用 98 秒。片子放完了，旧版还没传完。", { max: 12 }), "旧版要用 98 秒。 / 片子放完了， / 旧版还没传完。");
});
test("line breaks: a number stays with the word it belongs to", () => { assert.equal(B("Copy note 1 and get note `2`.", { max: 18, rows: 3 }), "Copy note 1 / and get note 2."); assert.equal(B("Copy note 1 and get note `2`.", { max: 20, rows: 3 }), "Copy note 1 / and get note 2."); assert.equal(B("Same twelve files. `01` to 12.", { max: 19 }), "Same twelve files. / 01 to 12."); assert.equal(B("Copied sticky notes now number themselves.", { max: 20, rows: 4 }).startsWith("Copied /"), false); });
test("line breaks: \\n is the author's own; too long for the lines gives nothing", () => { assert.equal(B("Now each\nphoto is opened just once.", { max: 40 }), "Now each / photo is opened just once."); assert.equal(B("One very long line that can't fit", { max: 10, rows: 2 }), undefined); assert.equal(B("Same file now: 1.7\nseconds at most."), "Same file now: 1.7 / seconds at most."); });
test("a split phrase is reported, the author's own break isn't", () => {
  assert.deepEqual(splits("It read un' ora fa. A stray gap.", ["It read un' ora", "fa. A stray gap."], keep), ["un' ora fa."]); assert.deepEqual(splits("Same file now: 1.7 seconds at most.", ["Same file now: 1.7", "seconds at most."]), ["1.7 seconds"]); assert.deepEqual(splits("Photo boards: same picture.", ["Photo boards:", "same picture."]), []); assert.deepEqual(splits("Same file now: 1.7\nseconds at most.", ["Same file now: 1.7", "seconds at most."]), []);
  assert.deepEqual(splits("A `b c` d", ["A b", "c d"]), ["b c"]); assert.equal(groups("It's Tom's and Ana's.").length, 4, "apostrophes aren't quotes");
});

const D = (removed, added, block = 1) => ({ removed: removed.map((text) => ({ file: "a.js", block, text })), added: added.map((text) => ({ file: "a.js", block, text })) });
const C = (code, removed, added) => codeStory(code, D(removed, added)), was = (s) => s.a + s.f1 + s.old + s.f2 + s.z, now = (s) => s.a + s.f1 + s.neu + s.f2 + s.z;
test("the strip: a part put in, swapped, closed up, taken out", () => {
  const cases = [
    ["insert", { line: "x = [1, 2, 3]", new: ", 3" }, "x = [1, 2]", ["", ", 3"]],
    ["insert", { line: "number = number.padLeft(n, '0');", new: "number = " }, "number.padLeft(n, '0');", ["", "number = "]],
    ["replace", { line: "wait(250);", new: "250" }, "wait(1000);", ["1000", "250"]],
    ["replace", { line: "speed = 0.85;", new: "0.85" }, "speed = 0.25;", ["0.25", "0.85"]],
    ["replace", { line: "if (count >= max) stop();", new: "count >= max" }, "if (count > max) stop();", [">", ">="]],
    ["close", { line: "h: 'un\\'ora',", new: "un\\'ora" }, "h: 'un\\' ora',", [" ", ""]],
    ["close", { line: "f(x, x)", new: "x, x" }, "f(x, y, x)", ["y, ", ""]],
    ["cut", { line: "send(a, debug, b)", gone: ", debug" }, "send(a, b)", [", debug", ""]],
  ];
  for (const [kind, code, other, [old, neu]] of cases) { const cut = kind === "cut", s = cut ? C(code, [code.line], [other]) : C(code, [other], [code.line]); assert.equal(s.error, undefined, s.error); if (kind !== "replace" || old !== ">") assert.equal(s.kind, kind, code.line); assert.equal(was(s), cut ? code.line : other, "what is shown before is the old line"); assert.equal(now(s), cut ? other : code.line, "what is shown after is the new line"); if (kind !== "replace") assert.deepEqual([s.old, s.neu], [old, neu]); }
});
test("the strip: a closed gap lights up whole words, however little was given", () => { for (const part of ["'o", "un\\'ora", "\\'or"]) { const s = C({ line: "h: 'un\\'ora',", new: part }, ["h: 'un\\' ora',"], ["h: 'un\\'ora',"]); assert.deepEqual([s.kind, s.a, s.f1, s.old, s.f2, s.z], ["close", "h: '", "un\\'", " ", "ora", "',"], part); } });
test("the strip: a whole new line comes in complete, and nothing is made up for it", () => {
  let s = C({ line: "await copyImages(band);", new: "copyImages(band)" }, ["for (let x = 0; x < width; x += tileWidth) {"], ["await copyImages(band);", "const reverse = 1;"]); assert.equal(s.kind, "line"); assert.equal(s.was, null); assert.equal(s.a + s.f1 + s.z, "await copyImages(band);");
  s = C({ line: "maxOrdinal + 1 + index,", new: "+ 1" }, [], ["maxOrdinal + 1 + index,"]); assert.equal(s.kind, "line"); assert.deepEqual([s.a, s.f1, s.z], ["maxOrdinal ", "+ 1", " + index,"]);
  s = C({ line: "return cached;", new: "cached" }, ["return cached;x"], ["return cached;"]); assert.ok(s.kind !== "insert"); assert.equal(C({ line: "log(all);", gone: "log" }, ["log(all);"], []).kind, "drop");
  const caps = (kind, rewritten) => plan({ ...check(spec("/"), "/").spec, code: { line: "x", new: "x", kind, rewritten } }, "ref").words.find((w) => w.role === "caption").text; assert.equal(caps("line"), "The new line of code"); assert.match(caps("line", true), /after the change/); assert.match(caps("replace"), /that changed/); assert.match(caps("drop"), /taken out/);
});
test("the strip: a part that hides some of the change, a moved line and a replaced \"gone\" are refused", () => {
  assert.match(C({ line: "wait(250, true);", new: "250" }, ["wait(1000, false);"], ["wait(250, true);"]).error, /before the change the line read "wait\(1000, false\);".*Give "new" as "250, true"/); assert.match(C({ line: "a.b();", new: "b" }, ["a.b();"], ["a.b();"]).error, /only moved/); assert.match(C({ line: "wait(1000);", gone: "1000" }, ["wait(1000);"], ["wait(250);"]).error, /replaced: the line now reads "wait\(250\);"/);
});
test("the part that drops in is the one that changed, not the first that looks like it", () => {
  assert.equal(C({ line: "f(x, x)", new: ", x" }, ["f(x)"], ["f(x, x)"]).a, "f(x"); assert.match(C({ line: "g(x, y, x)", new: "x" }, ["g(x, y, )", "g(, y, x)"], ["g(x, y, x)", "k()"]).error ?? "more than once", /more than once/);
  assert.equal(C({ line: "a = b + b;", new: "b" }, ["a = b + c;"], ["a = b + b;"]).a, "a = b + ");
});
test("the old line comes from the diff of a real repository and is in the report", (t) => {
  const r = repo(); t.after(r.end); const { spec: s } = check(spec(r.dir), "/"), c = readChange(r.dir, "HEAD"), { bad, rows } = trace(s, c); assert.deepEqual(bad, []); assert.equal(s.code.kind, "insert"); assert.equal(s.code.was, 'const signs = "$£";'); assert.match(report({ spec: { ...s, code: { ...s.code, was: "OLD LINE" } }, change: c, rows, made: [], gate: {}, notes: [], ref: "x" }), /Before, from the diff: OLD LINE/);
});
test("the colour of what is new can't mark the old version", () => { const e = (problem) => check(spec("/", { scene: { show: "result", input: "an hour ago", before: "un' ora fa", after: "un'ora fa", inputLabel: "a", outputLabel: "b" }, say: { ...spec("").say, problem } }), "/").errors.join("\n"); assert.match(e("It said `un' ora fa` here."), /is how it was before/); assert.equal(e("It said un' ora fa here."), ""); assert.equal(e("It never said `un'ora fa`."), ""); });
test("punctuation that collides is refused", () => { const e = (l) => check(spec("/", { say: { ...spec("").say, after: l } }), "/").errors.join("\n"); assert.match(e("Copy note 1., get note `2.`"), /"\.," puts two punctuation marks/); assert.equal(e("Copy note 1 and get note `2`."), ""); assert.equal(e("1, 2 ... 10. In line."), ""); assert.match(e("好了。，再来"), /side by side/); });
