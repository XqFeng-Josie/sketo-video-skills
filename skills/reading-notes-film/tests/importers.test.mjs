import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { parseKindle, parseReadwise, parseGlasp, parseWeread, parsePlain, parseAppleRows, parseCsv, detect, merge, normAuthor, splitTitle, mapHeaders } from "../scripts/importers.mjs";
import { readAppleBooks } from "../scripts/applebooks.mjs";

// Kindle puts a byte-order mark before every entry; the fixtures spell it {BOM} so the files stay plain text.
const fx = (n) => readFileSync(new URL(`./fixtures/imports/${n}`, import.meta.url), "utf8").replaceAll("{BOM}", "\uFEFF");

test("Kindle (English): groups by book, flips 'Last, First', keeps the newest of an extended highlight", () => {
  const r = parseKindle(fx("kindle-en.txt"));
  const walden = r.books.find((b) => b.title === "Walden");
  assert.equal(walden.author, "Henry David Thoreau");
  assert.equal(walden.passages.length, 5, "bookmark dropped, stale extended highlight dropped");
  const deliberately = walden.passages.find((p) => p.text.startsWith("I went to the woods"));
  assert.match(deliberately.text, /discover that I had not lived\.$/);
  assert.equal(deliberately.note, "the whole book in one line");
  assert.deepEqual(deliberately.location, { start: 1702, end: 1704 });
  assert.equal(deliberately.page, 113);
  assert.equal(deliberately.added, "2026-01-06T06:13:02");
  const chairs = walden.passages.find((p) => p.text.includes("three chairs"));
  assert.deepEqual(chairs.location, { start: 2802, end: 2805 }, "old short end location 2802-05");
  assert.equal(walden.passages.find((p) => p.text.includes("drummer")).note, "for Theo");
  assert.deepEqual(walden.passages.map((p) => p.id), ["b1-p1", "b1-p2", "b1-p3", "b1-p4", "b1-p5"]);
});

test("Kindle: the clipping-limit notice marks the book truncated and warns; orphan notes are reported", () => {
  const r = parseKindle(fx("kindle-en.txt"));
  const modern = r.books.find((b) => b.title.startsWith("The Secret Garden"));
  assert.equal(modern.truncated, true);
  assert.equal(modern.passages.length, 1);
  assert.ok(r.warnings.some((w) => /clipping limit/.test(w)));
  assert.ok(r.warnings.some((w) => /a stray note/.test(w)));
});

test("Kindle (Chinese locale): BOM, nested author brackets, 上午/下午 times, notes and bookmarks", () => {
  const r = parseKindle(fx("kindle-zh.txt"));
  assert.equal(r.books.length, 1);
  const b = r.books[0];
  assert.equal(b.title, "瓦尔登湖");
  assert.equal(b.author, "梭罗");
  assert.equal(b.passages.length, 2);
  assert.equal(b.passages[0].added, "2026-01-03T21:04:11");
  assert.equal(b.passages[0].page, 88);
  assert.equal(b.passages[1].note, "这一句就是全书");
});

test("Kindle (German locale): Markierung, Notiz, Position", () => {
  const r = parseKindle(fx("kindle-de.txt"));
  assert.equal(r.books[0].author, "Franz Kafka");
  assert.equal(r.books[0].passages[0].note, "der berühmte erste Satz");
  assert.deepEqual(r.books[0].passages[0].location, { start: 60, end: 61 });
});

test("splitTitle and normAuthor", () => {
  assert.deepEqual(splitTitle("Meditations (Penguin Classics) (Marcus Aurelius)"), { title: "Meditations (Penguin Classics)", author: "Marcus Aurelius" });
  assert.deepEqual(splitTitle("No author here"), { title: "No author here", author: "" });
  assert.equal(normAuthor("Austen, Jane;Brontë, Emily"), "Jane Austen & Emily Brontë");
  assert.equal(normAuthor("Martin Luther King, Jr."), "Martin Luther King, Jr.");
});

test("CSV parser: quoted commas, doubled quotes, newlines in quotes, CRLF", () => {
  const rows = parseCsv('a,b,c\r\n"x, y","say ""hi""","two\r\nlines"\r\n');
  assert.deepEqual(rows, [["a", "b", "c"], ["x, y", 'say "hi"', "two\r\nlines"]]);
});

test("Readwise CSV: books grouped, multi-line notes kept, articles flagged", () => {
  const r = parseReadwise(fx("readwise.csv"));
  const jane = r.books.find((b) => b.title === "Jane Eyre");
  assert.equal(jane.passages.length, 2);
  assert.match(jane.passages[0].note, /said it out loud\s+on the bus/);
  assert.equal(jane.passages[0].colour, "pink");
  assert.deepEqual(r.books.find((b) => b.title === "Wuthering Heights").passages[0].tags, ["favorite"]);
  const art = r.books.find((b) => b.title === "How We Read Online");
  assert.equal(art.kind, "article");
  assert.ok(r.warnings.some((w) => /web article/.test(w)));
});

test("Header matching is tolerant (case, spaces, other names)", () => {
  assert.deepEqual(mapHeaders(["Highlighted Text", "TITLE", "Authors", "My Note"]), { text: 0, title: 1, author: 2 });
  assert.equal(mapHeaders(["quote", "Book", "creator", "Comment"]).note, 3);
});

test("Glasp CSV: a page with no author is an article; a book page with an author is a book", () => {
  const r = parseGlasp(fx("glasp.csv"));
  assert.equal(r.books.find((b) => b.title === "Pride and Prejudice").kind, "book");
  assert.equal(r.books.find((b) => b.title === "On Slow Reading").kind, "article");
});

test("WeChat Read: chapters, >> quotes, thoughts after a quote and dated thoughts before one; 点评 and [插图] skipped", () => {
  const r = parseWeread(fx("weread.txt"));
  assert.equal(r.books.length, 1);
  const b = r.books[0];
  assert.equal(b.title, "浮生六记");
  assert.equal(b.author, "沈复");
  assert.equal(b.passages.length, 3);
  assert.equal(b.passages[1].chapter, "卷二 闲情记趣");
  assert.equal(b.passages[1].note, "看得真细，我小时候也这样");
  assert.equal(b.passages[2].text, "神游其中，怡然自得。");
  assert.equal(b.passages[2].note, "想做一个这样的大人");
  assert.ok(!b.passages.some((p) => /书评/.test(p.text)));
});

test("Plain text: blank-line blocks, — and -- notes, quotes stripped", () => {
  const r = parsePlain(fx("plain.txt"), { title: "Frankenstein", author: "Mary Shelley" });
  const p = r.books[0].passages;
  assert.equal(p.length, 3);
  assert.equal(p[0].text, "Nothing is so painful to the human mind as a great and sudden change.");
  assert.equal(p[0].note, "Mary Shelley, and she would know");
  assert.equal(p[2].note, "the saddest line");
});

test("detect picks the format", () => {
  assert.equal(detect(fx("kindle-en.txt")), "kindle");
  assert.equal(detect(fx("kindle-zh.txt")), "kindle");
  assert.equal(detect(fx("readwise.csv"), "readwise.csv"), "readwise");
  assert.equal(detect(fx("glasp.csv"), "export.csv"), "glasp");
  assert.equal(detect(fx("weread.txt")), "weread");
  assert.equal(detect(fx("plain.txt")), "plain");
});

test("merge joins the same book from two sources", () => {
  const a = parsePlain("To be awake is to be alive.", { title: "Walden", author: "Henry David Thoreau" });
  const m = merge([parseKindle(fx("kindle-en.txt")), a]);
  assert.equal(m.books.find((b) => b.title === "Walden").passages.length, 6);
});

test("Apple Books rows: colours from styles, dates from Core Data time, sorted by CFI", () => {
  const r = parseAppleRows([
    { text: "Second", note: null, style: 3, location: "epubcfi(/6/14[c2]!/4/2,/1:0,/1:5)", created: 789000000, title: "Emma", author: "Jane Austen" },
    { text: "First", note: "hm", style: 4, location: "epubcfi(/6/8[c1]!/4/2,/1:0,/1:5)", created: 788000000, title: "Emma", author: "Jane Austen" },
  ]);
  const p = r.books[0].passages;
  assert.deepEqual(p.map((x) => x.text), ["First", "Second"]);
  assert.equal(p[0].colour, "pink");
  assert.equal(p[0].added, "2025-12-21T08:53:20");
});

test("Apple Books: reads real SQLite stores with the sqlite3 CLI (read-only)", { skip: spawnSync("sqlite3", ["-version"]).status !== 0 && "no sqlite3" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "rnf-apple-"));
  try {
    const ann = join(dir, "AEAnnotation_v1.sqlite"), lib = join(dir, "BKLibrary-1.sqlite");
    spawnSync("sqlite3", [ann, `CREATE TABLE ZAEANNOTATION (Z_PK INTEGER PRIMARY KEY, ZANNOTATIONSELECTEDTEXT TEXT, ZANNOTATIONNOTE TEXT, ZANNOTATIONASSETID TEXT, ZANNOTATIONDELETED INTEGER, ZANNOTATIONSTYLE INTEGER, ZANNOTATIONLOCATION TEXT, ZANNOTATIONCREATIONDATE REAL);
      INSERT INTO ZAEANNOTATION VALUES (1,'It was the best of times, it was the worst of times.','opening','A1',0,3,'epubcfi(/6/4!/4/2,/1:0,/1:50)',788000000);
      INSERT INTO ZAEANNOTATION VALUES (2,'deleted one','','A1',1,3,'epubcfi(/6/6!/4/2,/1:0,/1:9)',788000100);
      INSERT INTO ZAEANNOTATION VALUES (3,'','','A1',0,3,'epubcfi(/6/8!/4/2,/1:0,/1:9)',788000200);`]);
    spawnSync("sqlite3", [lib, `CREATE TABLE ZBKLIBRARYASSET (Z_PK INTEGER PRIMARY KEY, ZASSETID TEXT, ZTITLE TEXT, ZAUTHOR TEXT);
      INSERT INTO ZBKLIBRARYASSET VALUES (1,'A1','A Tale of Two Cities','Charles Dickens');`]);
    const rows = readAppleBooks({ annotations: ann, library: lib });
    assert.equal(rows.length, 1);
    const r = parseAppleRows(rows);
    assert.equal(r.books[0].title, "A Tale of Two Cities");
    assert.equal(r.books[0].passages[0].note, "opening");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
