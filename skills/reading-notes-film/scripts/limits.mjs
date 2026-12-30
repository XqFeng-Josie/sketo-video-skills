// Copyright guards: how much of a book a film may quote. These are built in, not advice.
// A passage is at most 60 words (or 100 字 for Chinese and Japanese text), a film shows at most
// 7 passages from one book and at most 300 quoted words (500 字) in all. Every book quoted is
// credited by title and author.

export const LIMITS = { passageWords: 60, passageChars: 100, perBook: 7, filmWords: 300, filmChars: 500 };

const CJK = /[㐀-鿿豈-﫿぀-ヿ]/u;
const CJK_G = /[㐀-鿿豈-﫿぀-ヿ]/gu;
export const isCjk = (s) => (String(s).match(CJK_G)?.length ?? 0) > String(s).replace(/\s/g, "").length * 0.3;

/** Words in Latin text; in CJK text, characters (punctuation and spaces not counted, Latin words count as one each). */
export function countUnits(text) {
  const s = String(text ?? "");
  if (isCjk(s)) {
    const han = s.match(CJK_G)?.length ?? 0;
    const latin = s.replace(CJK_G, " ").match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)*/g)?.length ?? 0;
    return { n: han + latin, unit: "字", cjk: true };
  }
  return { n: s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length, unit: "words", cjk: false };
}

export const capFor = (text) => (isCjk(text) ? LIMITS.passageChars : LIMITS.passageWords);

/**
 * Trim a passage to the cap at the last sentence end that fits, else the last clause break, else a
 * word boundary, and mark the cut with an ellipsis. Returns { text, trimmed, from, to }.
 */
export function trimPassage(text, cap = capFor(text)) {
  const s = String(text).replace(/\s+/g, isCjk(text) ? "" : " ").trim();
  const before = countUnits(s);
  if (before.n <= cap) return { text: s, trimmed: false, from: before.n, to: before.n };
  // candidate cut points with their quality: 3 sentence, 2 clause, 1 word/char
  const cjk = before.cjk;
  const cuts = [];
  const sentence = cjk ? /[。！？…][」』”’）]*/gu : /[.!?…]['"’”)\]]*(?=\s)/gu;
  const clause = cjk ? /[，；：、]/gu : /[,;:—–](?=\s|$)|\s[—–]\s/gu;
  for (const m of s.matchAll(sentence)) cuts.push({ at: m.index + m[0].length, q: 3 });
  for (const m of s.matchAll(clause)) cuts.push({ at: m.index, q: 2 });
  if (cjk) for (let i = 1; i < s.length; i++) cuts.push({ at: i, q: 1 });
  else for (const m of s.matchAll(/\s/g)) cuts.push({ at: m.index, q: 1 });
  const fits = cuts.filter((c) => countUnits(s.slice(0, c.at)).n <= cap && countUnits(s.slice(0, c.at)).n >= Math.min(cap * 0.4, 8));
  const best = fits.sort((a, b) => b.q - a.q || b.at - a.at)[0] ?? { at: s.length, q: 0 };
  let out = s.slice(0, best.at).trim().replace(/[,;:—–，；：、\s]+$/u, "");
  if (best.q < 3) out += cjk ? "……" : "…";
  return { text: out, trimmed: true, from: before.n, to: countUnits(out).n };
}

/**
 * Check a film's passages against the caps. books: [{ title, author, passages: [{ text }] }].
 * Returns a list of problems (empty when fine), each naming the passage.
 */
export function checkLimits(books) {
  const problems = [];
  let words = 0, chars = 0;
  for (const b of books) {
    const name = `“${b.title ?? "?"}”`;
    if (!String(b.title ?? "").trim()) problems.push("a book has no title: every book quoted must be credited by title and author");
    if (!String(b.author ?? "").trim()) problems.push(`${name} has no author: every book quoted must be credited by title and author`);
    if (b.passages.length > LIMITS.perBook) problems.push(`${name} has ${b.passages.length} passages; at most ${LIMITS.perBook} per book`);
    b.passages.forEach((p, i) => {
      const u = countUnits(p.text), cap = u.cjk ? LIMITS.passageChars : LIMITS.passageWords;
      if (u.n > cap) problems.push(`${name} passage ${i + 1} (“${short(p.text)}”) is ${u.n} ${u.unit}; the cap is ${cap}. Trim it at a sentence end (pick.mjs --choose does this) and tell the user`);
      if (u.cjk) chars += u.n; else words += u.n;
    });
  }
  if (words > LIMITS.filmWords) problems.push(`the film quotes ${words} words in all; the cap is ${LIMITS.filmWords}. Drop or shorten passages`);
  if (chars > LIMITS.filmChars) problems.push(`the film quotes ${chars} 字 in all; the cap is ${LIMITS.filmChars}. Drop or shorten passages`);
  return problems;
}

export const short = (s, n = 36) => { const t = String(s).replace(/\s+/g, " "); return t.length > n ? t.slice(0, n) + "…" : t; };
