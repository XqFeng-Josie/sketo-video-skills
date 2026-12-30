// film.json → a checked, normalised spec. validate() lists every problem (exit 1); nothing is guessed silently.
import { readFileSync } from "node:fs";
import { LIMITS, checkLimits, countUnits, isCjk, short } from "./limits.mjs";
import { resolvePalette } from "./palettes.mjs";

export const TEMPLATES = ["one-book", "study", "book-club", "one-line", "year"];
export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080] };
export const DEFAULT_FORMAT = { "one-book": "16:9", study: "16:9", "book-club": "16:9", "one-line": "9:16", year: "4:5" };
export const MARKS = ["underline", "highlight", "bracket", "circle", "wavy", "dots", "sideline"];
export const NOTE_MAX = { en: 90, zh: 30 };

const PD = JSON.parse(readFileSync(new URL("../assets/public-domain.json", import.meta.url), "utf8"));
const STROKES = {
  caveat: new Set(Object.keys(JSON.parse(readFileSync(new URL("../assets/strokes/caveat.json", import.meta.url), "utf8")))),
  "lxgw-wenkai": new Set(Object.keys(JSON.parse(readFileSync(new URL("../assets/strokes/lxgw-wenkai.json", import.meta.url), "utf8")))),
};
const HAND_MAP = "’‘“”–—…×";
const ACCENTS = new Set(["0301", "0300", "0302", "030C", "0303", "0304", "0308", "030A", "0327"]);

const tkey = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^(the|a|an)\s+/, "").replace(/[^\p{L}\p{N}]+/gu, "");
const lastName = (a) => tkey(String(a ?? "").split(/[\s,]+/).filter(Boolean).at(-1));

/** Is this book on the bundled public-domain list? Returns the entry or null. */
export function publicDomainEntry(book) {
  const t = tkey(book?.title), a = String(book?.author ?? "");
  for (const w of PD.works) {
    const titles = [w.title, ...(w.aliases ?? [])].map(tkey);
    if (!titles.includes(t)) continue;
    const zh = /[㐀-鿿]/.test(w.author);
    const sameAuthor = zh ? (a.includes(w.author) || (!!a.trim() && w.author.includes(a.trim()))) : (lastName(a) === lastName(w.author) || tkey(a).includes(lastName(w.author)));
    if (!sameAuthor) continue;
    // a translation counts only when it is the listed one (or the original language)
    if (w.translation && (!book.translator || !tkey(w.translation).includes(lastName(book.translator)))) continue;
    if (book.translator && !w.translation && !zh && !/[㐀-鿿]/.test(book.title)) continue;
    return w;
  }
  return null;
}

/** Characters a hand can't write (after quotes/dashes mapping and accents written as strokes). */
export function missingHandChars(text, hand) {
  const set = STROKES[hand] ?? STROKES.caveat, out = new Set();
  for (const ch of String(text)) {
    if (/\s/.test(ch) || set.has(ch)) continue;
    if (hand !== "lxgw-wenkai" && HAND_MAP.includes(ch)) continue;
    const d = ch.normalize("NFD");
    if (hand !== "lxgw-wenkai" && d.length === 2 && set.has(d[0]) && ACCENTS.has(d.codePointAt(1).toString(16).toUpperCase().padStart(4, "0"))) continue;
    out.add(ch);
  }
  return [...out];
}

const str = (v) => typeof v === "string" && v.trim().length > 0;

export function validate(raw) {
  const problems = [], warnings = [];
  const s = { ...raw };
  s.template = raw.template ?? "one-book";
  if (!TEMPLATES.includes(s.template)) problems.push(`template “${raw.template}” is not one of ${TEMPLATES.join(", ")}`);
  s.formats = [raw.formats ?? raw.format ?? DEFAULT_FORMAT[s.template] ?? "16:9"].flat();
  for (const f of s.formats) if (!FORMATS[f]) problems.push(`format “${f}” is not one of ${Object.keys(FORMATS).join(", ")}`);
  // each template has its own default look; Chinese defaults to rice paper and vermilion
  const zhGuess = raw.lang === "zh" || (raw.lang == null && isCjk(JSON.stringify(raw.passages ?? raw.books ?? "")));
  const PALETTE_FOR = { "one-book": "pencil", study: "redpencil", year: "redpencil", "one-line": "paperback", "book-club": "lamplight" };
  const { palette, problems: pp } = resolvePalette(raw.palette ?? (zhGuess ? "vermilion" : PALETTE_FOR[s.template] ?? "pencil"));
  s.palette = palette; problems.push(...pp);

  // books and passages, in one shape for every template
  let books;
  if (s.template === "year") {
    if (!Array.isArray(raw.books) || raw.books.length < 2) problems.push("the year template needs \"books\": at least 2 books read that year");
    if (raw.books?.length > 12) problems.push(`the year template takes at most 12 books (${raw.books.length} given); pick the year's best`);
    books = (raw.books ?? []).map((b) => ({ title: b.title, author: b.author, year: b.year, translator: b.translator, publicDomain: b.publicDomain, month: b.month, favourite: !!b.favourite, passages: b.passage ? [typeof b.passage === "string" ? { text: b.passage } : b.passage] : [] }));
    if (!books.some((b) => b.passages.length)) problems.push("the year template needs a passage for at least one book (\"passage\": {\"text\": …})");
    if (!Number.isFinite(Number(raw.year))) problems.push("the year template needs \"year\"");
  } else {
    if (!raw.book || !str(raw.book.title)) problems.push("\"book\": {\"title\", \"author\"} is required: every quote is credited");
    const ps = Array.isArray(raw.passages) ? raw.passages : [];
    books = [{ ...(raw.book ?? {}), passages: ps }];
    const want = { "one-line": [1, 1], "book-club": [1, 3], "one-book": [1, 7], study: [1, 7] }[s.template] ?? [1, 7];
    if (ps.length < want[0] || ps.length > want[1]) problems.push(`the ${s.template} template takes ${want[0] === want[1] ? want[0] : `${want[0]}–${want[1]}`} passage${want[1] > 1 ? "s" : ""} (${ps.length} given)`);
    if ((s.template === "one-book" || s.template === "study") && ps.length && ps.length < 3) warnings.push(`only ${ps.length} passage${ps.length > 1 ? "s" : ""}: a one-book film reads best with 3–7`);
  }
  books.forEach((b) => b.passages.forEach((p, i) => { if (!str(p?.text)) problems.push(`“${b.title ?? "?"}” passage ${i + 1} has no text`); }));
  problems.push(...checkLimits(books.filter((b) => b.passages.length || s.template !== "year").map((b) => ({ ...b, passages: b.passages.filter((p) => str(p?.text)) }))));
  if (s.template === "year") books.forEach((b) => { if (!str(b.title) || !str(b.author)) problems.push(`a book in the year list needs a title and an author (${b.title ?? "?"})`); });

  // language, setting, faces and hands
  const allText = books.flatMap((b) => b.passages.map((p) => p.text ?? "")).join(" ");
  s.lang = raw.lang ?? (isCjk(allText) ? "zh" : "en");
  if (!["en", "zh"].includes(s.lang)) problems.push(`lang “${s.lang}”: use en or zh`);
  const anyPd = books.some((b) => b.publicDomain === true || publicDomainEntry(b));
  s.setting = s.lang === "zh" ? (raw.setting ?? (anyPd ? "vertical" : "horizontal")) : "horizontal";
  if (s.lang === "zh" && !["vertical", "horizontal"].includes(s.setting)) problems.push(`setting “${s.setting}”: use vertical (竖排) or horizontal`);
  if (s.lang === "zh" && s.setting === "vertical" && s.template === "year") problems.push("the year template's contents page is set horizontally; use setting \"horizontal\" for a Chinese reading year");
  s.face = s.lang === "zh" ? "song" : (raw.face ?? "garamond");
  if (!["garamond", "newsreader", "song"].includes(s.face)) problems.push(`face “${raw.face}”: use garamond or newsreader`);
  s.hand = s.lang === "zh" ? "lxgw-wenkai" : "caveat";
  s.tool = raw.tool ?? (s.lang === "zh" && s.setting === "vertical" ? "pen" : s.template === "one-line" ? "highlighter" : "pencil");
  if (!["pencil", "highlighter", "pen"].includes(s.tool)) problems.push(`tool “${s.tool}”: use pencil, highlighter or pen`);

  // copyright mode, per book
  const modeReq = raw.mode ?? "auto";
  if (!["auto", "focus", "full"].includes(modeReq)) problems.push(`mode “${modeReq}”: use auto, focus or full`);
  for (const b of books) {
    const entry = publicDomainEntry(b), stated = b.publicDomain === true;
    const hasContext = b.passages.length > 0 && b.passages.every((p) => str(p.context));
    b.pd = entry ? "list" : stated ? "stated" : null;
    if (modeReq === "full" && !b.pd) problems.push(`full-page mode shows the book's own text around each passage, so it is only for public-domain books: “${b.title}” is not on the bundled list. If the user says their edition is public domain, set "publicDomain": true on the book; otherwise use focus mode`);
    b.mode = modeReq === "focus" || !b.pd ? "focus" : hasContext ? "full" : "focus";
    b.modeWhy = !b.pd ? "not known to be public domain: only the passage is real text" : modeReq === "focus" ? "focus mode was asked for" : hasContext ? `public domain (${b.pd === "list" ? "bundled list" : "stated by the user"}): the page shows the book's own text` : "public domain, but no surrounding text was given (run context.mjs with the book's text): focus mode";
    if (modeReq === "full" && b.pd && !hasContext) problems.push(`full-page mode for “${b.title}” needs each passage's surrounding text: run context.mjs with the book's plain text`);
    if (!b.year && entry && entry.published > 0) b.year = entry.published;
    b.passages.forEach((p, i) => {
      if (p.context && !String(p.context).replace(/_/g, "").replace(/\s+/g, " ").includes(String(p.text).replace(/\s+/g, " "))) problems.push(`“${b.title}” passage ${i + 1}: its context does not contain the passage word for word (“${short(p.text)}”)`);
      if (p.mark && !MARKS.includes(p.mark)) problems.push(`“${b.title}” passage ${i + 1}: mark “${p.mark}” is not one of ${MARKS.join(", ")}`);
      if (p.word && !String(p.text).includes(p.word)) problems.push(`“${b.title}” passage ${i + 1}: the word to circle (“${p.word}”) is not in the passage`);
      if (str(p.note)) {
        const n = [...p.note].length, max = NOTE_MAX[s.lang];
        if (n > max) problems.push(`“${b.title}” passage ${i + 1}: the margin note is ${n} characters; keep it to ${max} (a margin is narrow): “${short(p.note)}”`);
        const miss = missingHandChars(p.note, s.hand);
        if (miss.length) problems.push(`“${b.title}” passage ${i + 1}: the note uses characters the hand can't write: ${miss.join(" ")}. Reword it`);
      }
    });
  }
  s.books = books;
  s.reader = typeof raw.reader === "string" ? { name: raw.reader } : raw.reader ?? null;
  if (s.reader?.name && !s.reader.initials) s.reader.initials = s.lang === "zh" ? [...s.reader.name].slice(-2).join("") : s.reader.name.split(/\s+/).map((w) => w[0]).join(".") + ".";
  for (const t of [s.reader?.initials, s.reader?.name, s.reader?.when]) if (t) { const miss = missingHandChars(t, s.hand); if (miss.length) problems.push(`the reader's name uses characters the hand can't write: ${miss.join(" ")}`); }
  if (s.template === "book-club") {
    if (!raw.club || !str(raw.club.name) || !str(raw.club.when)) problems.push("the book-club template needs \"club\": {\"name\", \"when\"} (and optionally \"where\", \"library\", \"stamp\")");
    s.questions = raw.questions ?? [];
    if (!s.questions.length) warnings.push("no questions: the margins stay quiet. Add 1–3 \"questions\" for the club");
    s.questions.forEach((q, i) => { if ([...q].length > NOTE_MAX.en) problems.push(`question ${i + 1} is ${[...q].length} characters; keep it to ${NOTE_MAX.en}`); const miss = missingHandChars(q, s.hand); if (miss.length) problems.push(`question ${i + 1} uses characters the hand can't write: ${miss.join(" ")}`); });
  }
  s.sound = raw.sound ?? "paper";
  if (!["paper", "none"].includes(s.sound)) problems.push(`sound “${s.sound}”: use paper (soft page and pencil sounds, made locally) or none`);
  if (raw.typeSize != null && !(Number(raw.typeSize) >= 24 && Number(raw.typeSize) <= 90)) problems.push(`typeSize ${raw.typeSize}: use a number from 24 to 90 (book units; the default is about 31 for English, 38 for Chinese)`);
  s.typeSize = raw.typeSize != null ? Number(raw.typeSize) : null;
  if (raw.maxPassages != null && !(Number.isInteger(raw.maxPassages) && raw.maxPassages >= 2 && raw.maxPassages <= 12)) problems.push(`maxPassages ${raw.maxPassages}: a whole number from 2 to 12`);
  s.maxPassages = raw.maxPassages ?? null;
  if (s.template === "year") { const n = books.filter((b) => b.passages.length).length, m = s.maxPassages ?? 6; if (n > m) warnings.push(`the year film shows passages from ${m} of the ${n} books that have one (the favourite and those with notes first); the others are ticked on the contents page. Set "maxPassages" to change this (each passage adds about 8 s)`); }
  s.fps = raw.fps ?? 30;
  s.pace = raw.pace ?? "normal";
  if (!["slow", "normal", "brisk"].includes(s.pace)) problems.push(`pace “${s.pace}”: use slow, normal or brisk`);
  const latinName = (t) => String(t ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  s.name = raw.name ?? (s.template === "year" ? `read-in-${raw.year ?? "the-year"}` : latinName(books[0]?.title) || (s.lang === "zh" ? "reading-notes-zh" : "reading-notes")).slice(0, 40);
  if (!/^[a-z0-9][a-z0-9-]*$/i.test(s.name)) problems.push(`name “${s.name}” must be Latin letters, digits and dashes (it names the files)`);
  return { spec: s, problems, warnings };
}

export const quotedTotal = (spec) => spec.books.flatMap((b) => b.passages).reduce((acc, p) => { const u = countUnits(p.text); acc[u.cjk ? "zh" : "en"] += u.n; return acc; }, { en: 0, zh: 0 });
export { LIMITS };
