#!/usr/bin/env node
// Read highlight exports into notes.json: books, passages, the reader's notes.
//   node import.mjs "My Clippings.txt" readwise.csv weread.txt --out notes.json
//   node import.mjs --apple-books --out notes.json          (macOS: reads Apple Books' own stores, read-only)
//   node import.mjs quotes.txt --title "Walden" --author "Henry David Thoreau" --out notes.json   (plain text)
// Formats are detected: Kindle My Clippings.txt, Readwise CSV, Glasp CSV, WeChat Read (微信读书) text, plain text.
// --format kindle|readwise|glasp|weread|plain forces one. Exit codes: 0 ok, 1 bad input, 2 missing tool.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { basename } from "node:path";
import { parseAny, parseAppleRows, merge } from "./importers.mjs";
import { readAppleBooks } from "./applebooks.mjs";

const args = process.argv.slice(2);
const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const flags = new Set(["--out", "--format", "--title", "--author"]);
const files = args.filter((a, i) => !a.startsWith("--") && !flags.has(args[i - 1]));
const fail = (code, m) => { console.error(m); process.exit(code); };
if (!files.length && !args.includes("--apple-books")) fail(1, "Usage: node import.mjs <export files…> [--apple-books] [--out notes.json] [--format kindle|readwise|glasp|weread|plain] [--title T --author A]");

const results = [];
for (const f of files) {
  if (!existsSync(f)) fail(1, `no such file: ${f}`);
  try {
    const r = parseAny(readFileSync(f, "utf8"), { name: basename(f), format: opt("--format"), title: opt("--title"), author: opt("--author") });
    console.log(`${f}: ${r.format}, ${r.books.length} book${r.books.length === 1 ? "" : "s"}, ${r.books.reduce((s, b) => s + b.passages.length, 0)} highlights`);
    results.push(r);
  } catch (e) { fail(1, `${f}: ${e.message}`); }
}
if (args.includes("--apple-books")) {
  try {
    const r = parseAppleRows(readAppleBooks());
    console.log(`Apple Books: ${r.books.length} books, ${r.books.reduce((s, b) => s + b.passages.length, 0)} highlights`);
    results.push(r);
  } catch (e) { fail(e.code ?? 1, e.message); }
}
const out = merge(results);
const plainNoTitle = out.books.some((b) => b.title === "Untitled");
const path = opt("--out") ?? "notes.json";
writeFileSync(path, JSON.stringify(out, null, 2) + "\n");
for (const w of out.warnings) console.log(`warning: ${w}`);
if (plainNoTitle) console.log("warning: some passages have no book title; pass --title and --author (every quote must be credited)");
console.log(`wrote ${path}: ${out.books.length} books. Next: node pick.mjs ${path} --book "<title>"`);
