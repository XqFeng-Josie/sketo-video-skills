#!/usr/bin/env node
// Choose the passages for a film from notes.json (made by import.mjs).
//   node pick.mjs notes.json                          list the books
//   node pick.mjs notes.json --book "Walden" [--n 12]  a scored shortlist with ids
//   node pick.mjs notes.json --choose b1-p4,b1-p9,… --into film.json   put those passages into the film spec
//     (over-long passages are trimmed at a sentence end with an ellipsis and reported)
//   node pick.mjs notes.json --swap b1-p9=b1-p12 --into film.json      swap one passage for another
// Exit codes: 0 ok, 1 bad input.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { countUnits, trimPassage, LIMITS, short, isCjk } from "./limits.mjs";

const shingles = (s) => {
  const t = String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, isCjk(s) ? "" : " ").trim();
  const units = isCjk(s) ? [...t] : t.split(" ");
  const out = new Set();
  for (let i = 0; i + 2 < units.length + 1; i++) out.add(units.slice(i, i + (isCjk(s) ? 3 : 2)).join(" "));
  return out;
};
export const similarity = (a, b) => { const A = shingles(a), B = shingles(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };

/** Score one passage; returns { score, why[] }. */
export function scorePassage(p) {
  const why = [];
  let s = 0;
  const u = countUnits(p.text), cjk = u.cjk;
  if (p.note) { s += 3; why.push("has your note"); }
  const lo = cjk ? 20 : 12, hi = cjk ? 80 : 50, cap = cjk ? LIMITS.passageChars : LIMITS.passageWords;
  if (u.n >= lo && u.n <= hi) { s += 2; why.push(`${u.n} ${u.unit}`); }
  else if (u.n < (cjk ? 8 : 6)) { s -= 2; why.push("very short"); }
  else if (u.n < lo) { s += 1; why.push(`${u.n} ${u.unit}, short`); }
  else if (u.n > cap) { s -= 1; why.push(`long (${u.n} ${u.unit}, will be trimmed)`); }
  const t = p.text.trim();
  const whole = cjk ? /[。！？」』”]$/.test(t) : /^[“"'‘(]?[A-Z0-9]/.test(t) && /[.!?…]["”’)]?$/.test(t);
  if (whole) { s += 1.5; why.push("whole sentence"); }
  const fav = /fav|favou?rite|best|love|★|⭐|重要|最爱|喜欢/i;
  if ((p.tags ?? []).some((x) => fav.test(x)) || (p.colour && /pink|red|orange|purple/i.test(p.colour))) { s += 1.5; why.push("tagged/coloured as a favourite"); }
  return { score: s, why };
}

/** A shortlist: best first, near-duplicates dropped, spread across the book by location. */
export function shortlist(book, n = 12) {
  const scored = book.passages.map((p, i) => ({ p, i, ...scorePassage(p) }));
  const span = Math.max(1, ...book.passages.map((p) => p.location?.start ?? 0)) - Math.min(...book.passages.map((p) => p.location?.start ?? 0));
  const chosen = [];
  const pool = [...scored];
  while (chosen.length < n && pool.length) {
    for (const c of pool) {
      c.adj = c.score;
      for (const k of chosen) {
        if (similarity(c.p.text, k.p.text) > 0.5) c.adj -= 100;
        const d = Math.abs((c.p.location?.start ?? c.i) - (k.p.location?.start ?? k.i)) / span;
        if (d < 0.04) c.adj -= 1.2;
      }
    }
    pool.sort((a, b) => b.adj - a.adj || a.i - b.i);
    const best = pool.shift();
    if (best.adj < -50) break;
    chosen.push(best);
  }
  return chosen.map((c) => ({ id: c.p.id, score: Math.round(c.score * 10) / 10, why: c.why, text: c.p.text, note: c.p.note, location: c.p.location?.start ?? null }));
}

/** Passages for the spec from chosen ids (trimmed to the cap). Returns { passages, notes[] } */
export function choose(notes, ids) {
  const all = new Map(notes.books.flatMap((b) => b.passages.map((p) => [p.id, { p, b }])));
  const out = [], messages = [];
  for (const id of ids) {
    const hit = all.get(id);
    if (!hit) throw new Error(`no passage ${id} in notes.json`);
    const t = trimPassage(hit.p.text);
    if (t.trimmed) messages.push(`${id} trimmed from ${t.from} to ${t.to} ${countUnits(t.text).unit} (the cap): “${short(t.text, 60)}”`);
    out.push({ id, text: t.text, ...(hit.p.note ? { note: hit.p.note } : {}), ...(hit.p.page ? { page: hit.p.page } : {}), ...(hit.p.chapter ? { chapter: hit.p.chapter } : {}), _book: hit.b });
  }
  return { passages: out, messages };
}

const bookOf = (notes, q) => {
  const k = String(q).toLowerCase();
  return notes.books.find((b) => b.id === q) ?? notes.books.find((b) => b.title.toLowerCase() === k) ?? notes.books.find((b) => b.title.toLowerCase().includes(k));
};

if (process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname)) {
  const args = process.argv.slice(2);
  const opt = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
  const file = args[0];
  const fail = (m) => { console.error(m); process.exit(1); };
  if (!file || !existsSync(file)) fail("Usage: node pick.mjs notes.json [--book TITLE] [--n 12] [--choose ids --into film.json] [--swap old=new --into film.json]");
  const notes = JSON.parse(readFileSync(file, "utf8"));
  const into = opt("--into");
  if (opt("--choose") || opt("--swap")) {
    if (!into) fail("--choose and --swap need --into film.json");
    const spec = existsSync(into) ? JSON.parse(readFileSync(into, "utf8")) : {};
    let ids;
    if (opt("--swap")) {
      const [from, to] = opt("--swap").split("=");
      ids = (spec.passages ?? []).map((p) => (p.id === from ? to : p.id));
      if (!ids.includes(to)) fail(`${from} is not in ${into}`);
    } else ids = opt("--choose").split(",").map((s) => s.trim()).filter(Boolean);
    let r;
    try { r = choose(notes, ids); } catch (e) { fail(e.message); }
    const books = [...new Set(r.passages.map((p) => p._book))];
    const old = new Map((spec.passages ?? []).map((p) => [p.id, p]));
    spec.passages = r.passages.map(({ _book, ...p }) => ({ ...(old.get(p.id) ?? {}), ...p }));
    if (books.length === 1 && !spec.book) spec.book = { title: books[0].title, author: books[0].author };
    writeFileSync(into, JSON.stringify(spec, null, 2) + "\n");
    for (const m of r.messages) console.log(m);
    console.log(`${into}: ${spec.passages.length} passages${books.length === 1 ? ` from “${books[0].title}”` : ` from ${books.length} books`}.`);
  } else if (opt("--book")) {
    const b = bookOf(notes, opt("--book"));
    if (!b) fail(`no book matching “${opt("--book")}”. Books: ${notes.books.map((x) => x.title).join(" · ")}`);
    console.log(`${b.title} — ${b.author} (${b.passages.length} highlights${b.truncated ? ", Kindle clipping limit reached" : ""})`);
    for (const s of shortlist(b, Number(opt("--n") ?? 12))) console.log(`${s.id}  [${s.score}] ${s.why.join(", ")}\n    “${short(s.text, 140)}”${s.note ? `\n    note: ${short(s.note, 80)}` : ""}`);
  } else {
    for (const b of notes.books) console.log(`${b.id}  ${b.title} — ${b.author || "?"}  (${b.passages.length}${b.kind === "article" ? ", article" : ""})`);
  }
}
