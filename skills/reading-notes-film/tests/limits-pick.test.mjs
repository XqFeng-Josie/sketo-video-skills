import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { countUnits, trimPassage, checkLimits, LIMITS } from "../scripts/limits.mjs";
import { scorePassage, shortlist, choose, similarity } from "../scripts/pick.mjs";
import { parseKindle } from "../scripts/importers.mjs";

const long = "I went to the woods because I wished to live deliberately, to front only the essential facts of life, and see if I could not learn what it had to teach, and not, when I came to die, discover that I had not lived. I did not wish to live what was not life, living is so dear; nor did I wish to practise resignation, unless it was quite necessary. I wanted to live deep and suck out all the marrow of life.";

test("countUnits: words for Latin text, 字 for Chinese", () => {
  assert.deepEqual(countUnits("To be awake is to be alive."), { n: 7, unit: "words", cjk: false });
  assert.equal(countUnits("余忆童稚时，能张目对日，明察秋毫。").n, 14);
  assert.equal(countUnits("读 Walden 的夏天").n, 5);
});

test("trimPassage cuts at the last sentence end under the cap", () => {
  const t = trimPassage(long);
  assert.equal(t.trimmed, true);
  assert.ok(t.to <= LIMITS.passageWords);
  assert.match(t.text, /discover that I had not lived\.$/);
});

test("trimPassage falls back to a clause break with an ellipsis", () => {
  const run = Array.from({ length: 30 }, (_, i) => `word${i} word${i}b`).join(" ").replace("word20 ", "word20, ") + ".";
  const t = trimPassage(run, 50);
  assert.match(t.text, /word20…$/);
  const zh = trimPassage("天".repeat(60) + "，" + "地".repeat(60) + "。");
  assert.ok(zh.to <= 100 && zh.text.endsWith("……"));
});

test("checkLimits names every problem: long passage, too many per book, film total, missing credit", () => {
  const p = (n) => ({ text: Array(n).fill("word").join(" ") + "." });
  assert.deepEqual(checkLimits([{ title: "Walden", author: "Thoreau", passages: [p(20), p(30)] }]), []);
  const probs = checkLimits([
    { title: "Walden", author: "Thoreau", passages: [p(61), ...Array(7).fill(p(40))] },
    { title: "", author: "", passages: [p(10)] },
  ]);
  assert.ok(probs.some((m) => /passage 1 .* 61 words; the cap is 60/.test(m)));
  assert.ok(probs.some((m) => /8 passages; at most 7/.test(m)));
  assert.ok(probs.some((m) => /quotes 351 words in all/.test(m)));
  assert.ok(probs.some((m) => /no title/.test(m)));
  assert.ok(probs.some((m) => /no author/.test(m)));
  assert.ok(checkLimits([{ title: "浮生六记", author: "沈复", passages: [{ text: "字".repeat(101) }] }])[0].includes("101 字"));
});

test("scorePassage favours notes, whole sentences and a readable length", () => {
  const a = scorePassage({ text: "If a man does not keep pace with his companions, perhaps it is because he hears a different drummer.", note: "for Theo" });
  const b = scorePassage({ text: "deliberately" });
  assert.ok(a.score > b.score + 5);
  assert.ok(a.why.includes("has your note"));
});

test("shortlist drops near-duplicates and keeps ids", () => {
  const book = { passages: [
    { id: "p1", text: "Simplicity, simplicity, simplicity! I say, let your affairs be as two or three.", location: { start: 10 } },
    { id: "p2", text: "Simplicity, simplicity, simplicity! I say, let your affairs be as two or three, and not a hundred.", location: { start: 900 } },
    { id: "p3", text: "Time is but the stream I go a-fishing in.", note: "yes", location: { start: 500 } },
  ] };
  const s = shortlist(book, 5);
  assert.equal(s[0].id, "p3");
  assert.equal(s.length, 2);
  assert.ok(similarity(book.passages[0].text, book.passages[1].text) > 0.5);
});

test("choose trims over-long passages and reports it", () => {
  const notes = parseKindle(readFileSync(new URL("./fixtures/imports/kindle-en.txt", import.meta.url), "utf8").replaceAll("{BOM}", "\uFEFF"));
  notes.books[0].passages[0].text = long;
  const r = choose(notes, [notes.books[0].passages[0].id]);
  assert.ok(r.passages[0].text.split(" ").length <= 60);
  assert.match(r.messages[0], /trimmed from 83 to 44/);
  assert.throws(() => choose(notes, ["b9-p9"]), /no passage b9-p9/);
});
