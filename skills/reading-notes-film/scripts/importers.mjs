// Readers' highlight exports → one normal form:
//   { books: [{ id, title, author, source, kind: "book"|"article", truncated, passages: [{ id, text, note,
//     location, page, chapter, added, colour, tags }] }], warnings: [] }
// Formats: Kindle "My Clippings.txt" (any locale), Readwise CSV, Glasp CSV, Apple Books (rows read from its
// SQLite stores by applebooks.mjs), WeChat Read (微信读书) text export, and plain text. Pure functions.

// ---------- shared ----------
const clean = (s) => String(s ?? "").replace(/^\uFEFF/, "").replace(/\u00a0/g, " ").trim();
const key = (s) => clean(s).toLowerCase().replace(/[\s\p{P}]+/gu, " ").trim();

/** "Thoreau, Henry David" → "Henry David Thoreau"; "A; B" → "A & B". */
export function normAuthor(a) {
  const parts = clean(a).split(/\s*;\s*/).filter(Boolean).map((p) => {
    const m = p.match(/^([^,]+),\s*([^,]+)$/);
    return m && !/\b(jr|sr|ii|iii)\.?$/i.test(m[2]) ? `${m[2]} ${m[1]}` : p;
  });
  return parts.join(" & ");
}

/** RFC 4180 CSV: quoted fields, doubled quotes, newlines inside quotes, CRLF. Returns rows of strings. */
export function parseCsv(text) {
  const s = String(text).replace(/^\uFEFF/, "");
  const rows = []; let row = [], f = "", q = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { f += '"'; i++; } else q = false; }
      else f += c;
    } else if (c === '"' && f === "") q = true;
    else if (c === ",") { row.push(f); f = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      row.push(f); f = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else f += c;
  }
  if (f !== "" || row.length) { row.push(f); if (row.length > 1 || row[0] !== "") rows.push(row); }
  return rows;
}

// Tolerant header matching: lower-case, punctuation and spaces dropped, then aliases.
const ALIASES = {
  text: ["highlight", "highlights", "text", "quote", "highlighttext", "highlightedtext", "content", "selectedtext", "excerpt"],
  title: ["booktitle", "title", "book", "documenttitle", "source title", "sourcetitle", "pagetitle"],
  author: ["bookauthor", "author", "authors", "creator", "byline"],
  note: ["note", "notes", "comment", "comments", "annotation", "highlightnote", "yournote", "thought"],
  colour: ["color", "colour", "highlightcolor", "highlightcolour"],
  tags: ["tags", "tag", "highlighttags", "labels"],
  location: ["location", "loc", "position", "page", "highlightlocation"],
  locationType: ["locationtype", "loctype"],
  added: ["highlightedat", "createdat", "date", "addedat", "added", "created", "highlighteddate", "datecreated", "updatedat"],
  url: ["url", "sourceurl", "link", "pageurl", "highlighturl"],
  asin: ["amazonbookid", "asin", "bookid"],
};
export function mapHeaders(header) {
  const norm = header.map((h) => clean(h).toLowerCase().replace(/[^a-z0-9]/g, ""));
  const out = {};
  for (const [field, names] of Object.entries(ALIASES)) {
    const want = names.map((n) => n.replace(/[^a-z0-9]/g, ""));
    const i = norm.findIndex((h) => want.includes(h));
    if (i >= 0) out[field] = i;
  }
  return out;
}

function group(items, source, warnings = []) {
  const books = new Map();
  for (const it of items) {
    const k = `${key(it.title)}|${key(it.author)}`;
    if (!books.has(k)) books.set(k, { title: clean(it.title) || "Untitled", author: normAuthor(it.author), source, kind: it.kind ?? "book", truncated: false, passages: [] });
    const b = books.get(k);
    if (it.truncated) { b.truncated = true; continue; }
    if (!clean(it.text)) continue;
    b.passages.push({ text: clean(it.text), note: clean(it.note) || null, location: it.location ?? null, page: it.page ?? null, chapter: it.chapter ?? null, added: it.added ?? null, colour: it.colour ?? null, tags: it.tags ?? [] });
  }
  return finish([...books.values()], warnings);
}

/** Number books b1… and passages b1-p1…, sort passages by location, drop near-identical repeats. */
export function finish(books, warnings = []) {
  books.forEach((b, i) => {
    b.id = `b${i + 1}`;
    const seen = new Set();
    b.passages = b.passages.filter((p) => { const k = key(p.text); if (seen.has(k)) return false; seen.add(k); return true; });
    if (b.passages.every((p) => p.location?.start != null)) b.passages.sort((x, y) => x.location.start - y.location.start);
    b.passages.forEach((p, j) => { p.id = `${b.id}-p${j + 1}`; });
    if (b.truncated) warnings.push(`“${b.title}”: Kindle stopped exporting highlights for this book (the publisher's clipping limit). Only what was saved before the limit is here.`);
  });
  return { books: books.filter((b) => b.passages.length || b.truncated), warnings };
}

// ---------- Kindle "My Clippings.txt" ----------
const K_HIGHLIGHT = /highlight|标注|標註|标记|subrayado|surlignement|markierung|evidenziazione|destaque|ハイライト|markering|zvýraznění|выделение/i;
const K_NOTE = /\bnote\b|笔记|筆記|\bnota\b|notiz|メモ|notitie|заметка/i;
const K_BOOKMARK = /bookmark|书签|書籤|marcador|signet|lesezeichen|segnalibro|ブックマーク|bladwijzer|закладка/i;
const K_LOC = /(?:location|loc\.|位置\s*(?:no\.)?\s*#?|posición|emplacement|position|posizione|posição|positie|позиция)\s*#?\s*(\d+)(?:\s*-\s*(\d+))?/i;
const K_PAGE = /(?:page|第|página|seite|pagina|ページ|страница)\s*(\d+)/i;
const K_LIMIT = /clipping limit|剪贴限制|剪輯限制|límite de recortes|limite d.extraits|clip-limit|grenze für clippings/i;

function kindleDate(meta) {
  const part = meta.split("|").at(-1) ?? "";
  const zh = part.match(/(\d{4})年(\d{1,2})月(\d{1,2})日.*?(上午|下午)?\s*(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (zh) {
    let h = Number(zh[5]); if (zh[4] === "下午" && h < 12) h += 12; if (zh[4] === "上午" && h === 12) h = 0;
    return `${zh[1]}-${zh[2].padStart(2, "0")}-${zh[3].padStart(2, "0")}T${String(h).padStart(2, "0")}:${zh[6]}:${zh[7] ?? "00"}`;
  }
  const en = part.replace(/^[^,]*?(added on|añadido el|ajouté le|hinzugefügt am|aggiunto il)\s*/i, "").replace(/^\w+day,?\s*/i, "");
  const d = new Date(en.replace(/\s+/g, " ").trim());
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

function kindleLoc(meta) {
  const m = meta.match(K_LOC);
  if (!m) return null;
  const a = Number(m[1]);
  let b = m[2] ? Number(m[2]) : a;
  // old Kindles shorten the end: "1702-04" means 1702-1704
  if (m[2] && b < a) { const s = String(a); b = Number(s.slice(0, s.length - m[2].length) + m[2]); if (b < a) b += 10 ** m[2].length; }
  return { start: a, end: b };
}

/** "Title (Author)" with the author in the last balanced brackets, which may nest: "瓦尔登湖 (梭罗 (Thoreau))". */
export function splitTitle(line) {
  const s = line.replace(/\s+$/, "");
  const close = s.endsWith(")") ? ")" : s.endsWith("）") ? "）" : null;
  if (!close) return { title: s, author: "" };
  let depth = 0;
  for (let i = s.length - 1; i >= 0; i--) {
    if (s[i] === ")" || s[i] === "）") depth++;
    else if (s[i] === "(" || s[i] === "（") { depth--; if (depth === 0) { const author = s.slice(i + 1, -1).trim(); return { title: s.slice(0, i).trim() || s, author: author.replace(/\s*[(（][^()（）]*[)）]\s*$/, "").trim() || author }; } }
  }
  return { title: s, author: "" };
}

export function parseKindle(text) {
  const items = [], warnings = [], notes = [];
  const entries = String(text).replace(/\r\n?/g, "\n").split(/\n?={8,}\s*\n?/);
  for (const raw of entries) {
    const lines = raw.split("\n").map((l) => l.replace(/^\uFEFF/, ""));
    while (lines.length && !lines[0].trim()) lines.shift();
    if (lines.length < 2) continue;
    const titleLine = clean(lines[0]), meta = clean(lines[1]);
    const body = lines.slice(2).join("\n").trim();
    const { title, author } = splitTitle(titleLine);
    if (K_LIMIT.test(body)) { items.push({ title, author, truncated: true }); continue; }
    if (K_BOOKMARK.test(meta)) continue;
    const location = kindleLoc(meta), pm = meta.match(K_PAGE), page = pm ? Number(pm[1]) : null, added = kindleDate(meta);
    if (K_NOTE.test(meta) && !K_HIGHLIGHT.test(meta)) { notes.push({ title, author, text: body, location, added }); continue; }
    if (!K_HIGHLIGHT.test(meta) && !location) { warnings.push(`skipped a Kindle entry with an unknown kind: “${meta.slice(0, 50)}”`); continue; }
    items.push({ title, author, text: body, location, page, added });
  }
  // Dedupe: extending a highlight leaves the old entry behind; keep the newest of overlapping ranges in a book.
  const kept = [];
  for (const it of items) {
    if (it.truncated) { kept.push(it); continue; }
    const same = (o) => !o.truncated && key(o.title) === key(it.title) && o.location && it.location && o.location.start <= it.location.end && it.location.start <= o.location.end;
    const i = kept.findIndex(same);
    if (i < 0) { kept.push(it); continue; }
    const o = kept[i], newer = (it.added ?? "") >= (o.added ?? "");
    if (newer) kept[i] = it;
  }
  // Notes attach to the highlight whose range holds them (or ends just before them).
  for (const n of notes) {
    const h = kept.find((it) => !it.truncated && key(it.title) === key(n.title) && it.location && n.location && n.location.start >= it.location.start - 1 && n.location.start <= it.location.end + 1);
    if (h) h.note = h.note ? `${h.note} / ${n.text}` : n.text;
    else warnings.push(`a Kindle note in “${n.title}” has no highlight at location ${n.location?.start ?? "?"}; kept out (“${n.text.slice(0, 40)}”)`);
  }
  return group(kept, "kindle", warnings);
}

// ---------- Readwise and Glasp (CSV) ----------
function fromCsv(text, source) {
  const rows = parseCsv(text);
  if (!rows.length) return { books: [], warnings: [`the ${source} CSV is empty`] };
  const h = mapHeaders(rows[0]);
  if (h.text === undefined) throw new Error(`can't find the highlight column in the ${source} CSV (headers: ${rows[0].join(", ")})`);
  const warnings = [], items = [];
  const get = (r, f) => (h[f] === undefined ? "" : clean(r[h[f]]));
  for (const r of rows.slice(1)) {
    const locType = get(r, "locationType").toLowerCase(), loc = Number(get(r, "location"));
    const url = get(r, "url"), asin = get(r, "asin"), author = get(r, "author");
    // Readwise articles carry "order"/"offset" locations and no ASIN; Glasp rows are web pages unless they name an author.
    const article = source === "glasp" ? !!url && !author : (locType === "order" || locType === "offset" || (!!url && !asin && !author));
    items.push({
      title: get(r, "title") || url || "Untitled", author, text: get(r, "text"), note: get(r, "note"),
      colour: get(r, "colour") || null, tags: get(r, "tags").split(/[,;]\s*/).filter(Boolean),
      location: Number.isFinite(loc) && get(r, "location") ? { start: loc, end: loc } : null,
      page: locType === "page" && Number.isFinite(loc) ? loc : null,
      added: get(r, "added") || null, kind: article ? "article" : "book",
    });
  }
  const out = group(items, source, warnings);
  for (const b of out.books) if (b.kind === "article") out.warnings.push(`“${b.title}” looks like a web article, not a book; ask before using it`);
  return out;
}
export const parseReadwise = (text) => fromCsv(text, "readwise");
export const parseGlasp = (text) => fromCsv(text, "glasp");

// ---------- Apple Books (rows from applebooks.mjs) ----------
const APPLE_STYLE = { 0: "underline", 1: "green", 2: "blue", 3: "yellow", 4: "pink", 5: "purple" };
/** rows: [{ text, note, style, location, created, title, author }] as the sqlite3 query in applebooks.mjs returns them. */
export function parseAppleRows(rows) {
  const items = rows.map((r, i) => ({
    title: r.title || "Untitled", author: r.author || "", text: r.text, note: r.note,
    colour: APPLE_STYLE[r.style] ?? null, location: { start: cfiOrder(r.location, i), end: cfiOrder(r.location, i) },
    added: r.created != null ? new Date((Number(r.created) + 978307200) * 1000).toISOString().slice(0, 19) : null,
  }));
  return group(items, "apple-books");
}
// An EPUB CFI like epubcfi(/6/24[chap05]!/4/2/14,/1:0,/1:73) → a sortable number from its steps.
function cfiOrder(cfi, i) {
  const nums = String(cfi ?? "").match(/\d+/g)?.slice(0, 6).map(Number) ?? [];
  return nums.length ? nums.reduce((s, n, k) => s + n * 1000 ** (5 - k), 0) : i;
}

// ---------- WeChat Read (微信读书) text export ----------
export function parseWeread(text) {
  const lines = String(text).replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "").split("\n");
  let title = "", author = "", chapter = null, skip = false, pending = null, last = null, order = 0;
  const items = [];
  const push = (q) => { last = { title, author, text: q, chapter, location: { start: ++order, end: order } }; items.push(last); return last; };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim();
    if (!l) continue;
    if (!title) { const m = l.match(/^《(.+)》$/); if (m) { title = m[1]; continue; } }
    if (title && !author && !l.startsWith("◆") && !l.startsWith(">>") && !/^\d+\s*个笔记$/.test(l)) { author = l; continue; }
    if (/^\d+\s*个笔记$/.test(l) || /^--\s*来自微信读书/.test(l) || l === "[插图]") continue;
    const thought = l.match(/^◆\s*\d{4}\/\d{1,2}\/\d{1,2}\s*发表想法$/);
    if (thought) { pending = { text: "" }; last = null; continue; }
    if (l.startsWith("◆")) {
      chapter = l.replace(/^◆\s*/, "");
      skip = /^点评/.test(chapter);
      pending = null; last = null; continue;
    }
    if (skip) continue;
    if (l.startsWith(">>")) {
      const q = l.replace(/^>>\s*/, "").replace(/\[插图\]/g, "").trim();
      if (!q) continue;
      const it = push(q);
      if (pending?.text) { it.note = pending.text; pending = null; last = null; }
      continue;
    }
    if (pending) { pending.text += (pending.text ? " " : "") + l.replace(/^原文[:：]\s*/, ""); continue; }
    if (last) { last.note = (last.note ? last.note + " " : "") + l; }
  }
  return group(items, "weread");
}

// ---------- plain text ----------
/** Passages separated by blank lines; a line starting with — or -- (or "Note:") is the reader's note on the passage above. */
export function parsePlain(text, { title = "", author = "" } = {}) {
  const blocks = String(text).replace(/\r\n?/g, "\n").replace(/^\uFEFF/, "").split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const items = [];
  for (const b of blocks) {
    const lines = b.split("\n");
    const noteAt = lines.findIndex((l) => /^\s*(—|--|–|note:|笔记[:：]|想法[:：])\s*/i.test(l));
    const quote = (noteAt >= 0 ? lines.slice(0, noteAt) : lines).join(" ").replace(/^["“「]|["”」]$/g, "").trim();
    const note = noteAt >= 0 ? lines.slice(noteAt).join(" ").replace(/^\s*(—|--|–|note:|笔记[:：]|想法[:：])\s*/i, "").trim() : null;
    if (quote) items.push({ title, author, text: quote, note, location: { start: items.length + 1, end: items.length + 1 } });
    else if (note && items.length) items.at(-1).note = note;
  }
  return group(items, "plain");
}

// ---------- detection ----------
export function detect(text, name = "") {
  const s = String(text).slice(0, 20000), n = name.toLowerCase();
  if (/={10}/.test(s) && /\n- .*\|/.test(s.replace(/\uFEFF/g, ""))) return "kindle";
  if (/^\uFEFF?《.+》\s*$/m.test(s) && /^>>/m.test(s)) return "weread";
  if (n.endsWith(".csv") || /^\uFEFF?[^\n]*,[^\n]*,/.test(s)) {
    const head = parseCsv(s.split("\n")[0])[0] ?? [];
    const h = mapHeaders(head);
    if (h.text !== undefined) {
      const lower = head.join(",").toLowerCase();
      if (n.includes("glasp") || /glasp/.test(lower) || (h.url !== undefined && h.asin === undefined && !/book title/.test(lower))) return "glasp";
      return "readwise";
    }
  }
  return "plain";
}

export function parseAny(text, { name = "", format, title, author } = {}) {
  const f = format ?? detect(text, name);
  const out = f === "kindle" ? parseKindle(text) : f === "readwise" ? parseReadwise(text) : f === "glasp" ? parseGlasp(text) : f === "weread" ? parseWeread(text) : parsePlain(text, { title, author });
  return { format: f, ...out };
}

/** Merge several parsed sources into one list of books (same title and author → one book). */
export function merge(results) {
  const all = new Map(), warnings = [];
  for (const r of results) {
    warnings.push(...(r.warnings ?? []));
    for (const b of r.books) {
      const k = `${key(b.title)}|${key(b.author)}`;
      if (!all.has(k)) all.set(k, { ...b, passages: [] });
      const t = all.get(k);
      t.truncated ||= b.truncated;
      t.passages.push(...b.passages);
    }
  }
  const out = finish([...all.values()], []);
  return { books: out.books, warnings };
}
