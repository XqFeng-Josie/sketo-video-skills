#!/usr/bin/env node
// Full-page mode, public-domain books only: find each passage in the book's plain text and give it
// the surrounding text, so the page shows the book's own words around the reader's mark.
//   node context.mjs film.json --text walden.txt [--book "Walden"]
// Writes passages[].context (and the book's exact spelling into passages[].text) back to film.json.
// The script reads a local file only; it never downloads. Exit codes: 0 ok, 1 bad input.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { publicDomainEntry } from "./spec.mjs";

const fold = (c) => ({ "’": "'", "‘": "'", "“": '"', "”": '"', "—": "-", "–": "-", "_": "" }[c] ?? c.toLowerCase());

/** The book text folded for matching, with a map back to the original indexes. */
export function foldText(s) {
  let out = "", map = [], space = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/\s/.test(c)) { if (!space && out) { out += " "; map.push(i); } space = true; continue; }
    const f = fold(c); if (!f) continue;
    space = false; out += f; map.push(i);
  }
  return { out, map };
}

/** Find a passage and return { context, text } or null. before/after: characters of context wanted. */
export function findContext(book, quote, { before = 2200, after = 3200 } = {}) {
  const B = foldText(book), Q = foldText(quote).out.trim();
  let at = B.out.indexOf(Q);
  if (at < 0) return null;
  const a = B.map[at], b = B.map[at + Q.length - 1] + 1;
  // widen to sentence starts and ends, then to paragraph edges if they are near
  let s = Math.max(0, a - before), e = Math.min(book.length, b + after);
  // start at a paragraph start if one is near enough, else at the next sentence start
  const ps = [...book.slice(Math.max(0, a - before * 1.4), a).matchAll(/\n\s*\n/g)].map((m) => Math.max(0, a - before * 1.4) + m.index + m[0].length);
  if (ps.length) s = ps[0];
  else { const k = book.slice(s, a).search(/[.!?]["”’]?\s+(?=[A-Z“"])/); if (k >= 0) s = s + k + book.slice(s + k).search(/[A-Z“"]/); }
  // end at a sentence end
  const endSent = book.slice(e).search(/[.!?]["”’]?(\s|$)/);
  if (endSent >= 0 && endSent < 400) e = e + endSent + 1;
  const clean = (t) => t.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean).join("\n\n");
  return { context: clean(book.slice(s, e)), text: book.slice(a, b).replace(/_/g, "").replace(/\s+/g, " ").trim() };
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const file = args[0], txt = opt("--text");
  if (!file || !existsSync(file) || !txt || !existsSync(txt)) { console.error("Usage: node context.mjs film.json --text book.txt [--book TITLE]"); process.exit(1); }
  const spec = JSON.parse(readFileSync(file, "utf8")), book = readFileSync(txt, "utf8").replace(/\r\n?/g, "\n");
  const target = spec.template === "year" ? (spec.books ?? []).find((b) => !opt("--book") || b.title === opt("--book")) : spec.book;
  if (!target) { console.error("no such book in film.json"); process.exit(1); }
  if (!(target.publicDomain === true || publicDomainEntry(target))) { console.error(`“${target.title}” is not on the public-domain list and the spec doesn't say it is public domain ("publicDomain": true). Full-page mode is for public-domain books only; leave it in focus mode.`); process.exit(1); }
  const ps = spec.template === "year" ? [target.passage].filter(Boolean) : spec.passages ?? [];
  let n = 0;
  for (const p of ps) {
    const r = findContext(book, p.text);
    if (!r) { console.log(`not found in the text, stays in focus mode: “${p.text.slice(0, 50)}…”`); continue; }
    if (r.text !== p.text) console.log(`spelling taken from the book: “${r.text.slice(0, 60)}…”`);
    p.text = r.text; p.context = r.context; n++;
  }
  writeFileSync(file, JSON.stringify(spec, null, 2) + "\n");
  console.log(`${file}: context for ${n} of ${ps.length} passage${ps.length === 1 ? "" : "s"} from ${txt}`);
}
