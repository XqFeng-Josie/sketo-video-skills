// A checked spec → the book's spreads (pages, marks) and the beats of the film, before timing.
// The planner (plan.mjs) times the beats and moves the camera once the page renderer has measured
// where every mark landed.
import { TAB_COLOURS } from "./palettes.mjs";
import { countUnits } from "./limits.mjs";

const ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"];
const ZH_NUM = (n) => { const d = "〇一二三四五六七八九"; if (n < 10) return d[n]; if (n < 20) return "十" + (n % 10 ? d[n % 10] : ""); if (n < 100) return d[Math.floor(n / 10)] + "十" + (n % 10 ? d[n % 10] : ""); return String(n).split("").map((c) => d[c]).join(""); };
const ZH_YEAR = (y) => String(y).split("").map((c) => "〇一二三四五六七八九"[c]).join("");
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const COUNT_EN = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const plural = (n, w) => `${COUNT_EN[n] ?? n} ${w}${n === 1 ? "" : "s"}`;

export const PORTRAIT = (f) => f !== "16:9";

/** Folios for a passage page: from the reader's page number when known, else spread evenly. */
let lastFolio = 0;
function folioFor(p, i, n, side) {
  if (i === 0) lastFolio = 0;
  let f = Math.max(Number(p.page) || 14 + Math.round((i + 0.5) * (240 / Math.max(1, n))), lastFolio + 1);
  if (side === "left" && f % 2) f += 1; if (side === "right" && !(f % 2)) f += 1;
  lastFolio = f;
  return f;
}

/** The marks for one passage, by tool and variety (the agent can set "mark" per passage). */
function passageMarks(spec, p, i, id, side, tabSlot) {
  const zh = spec.lang === "zh", vertical = zh && spec.setting === "vertical";
  const words = countUnits(p.text).n;
  const out = [];
  let main = p.mark;
  if (!main) {
    if (vertical) main = words <= 24 ? "dots" : "sideline";
    else if (spec.tool === "highlighter") main = "highlight";
    else if (spec.template === "study") main = "bracket";
    else main = zh ? (i % 2 ? "wavy" : "underline") : (i % 3 === 1 && words > 28 ? "bracket" : "underline");
  }
  out.push({ id: `${id}-mark`, type: main, quote: p.text, passage: id, ...(spec.tool === "pen" && !vertical ? { tool: "pen" } : {}) });
  if (main === "bracket" && !vertical) {
    // a bracket marks the whole passage; the pencil also underlines its first clause
    const first = (p.text.match(zh ? /^[^，。；：！？]+[，。；：！？]?/ : /^[^,;:.!?—]+[,;:.!?—]?/)?.[0] ?? "").trim();
    if (first && first.length < p.text.length * 0.7 && first.split(/\s+/).length >= 3) out.push({ id: `${id}-under`, type: "underline", quote: first, passage: id });
  }
  if (p.word && !vertical) out.push({ id: `${id}-word`, type: spec.tool === "highlighter" ? "underline" : "circle", quote: p.word, passage: id, ...(spec.tool === "highlighter" ? { double: true } : {}) });
  if (p.note) {
    const numbered = spec.template === "study" ? `${i + 1}. ` : "";
    out.push({ id: `${id}-note`, type: "note", text: numbered + p.note, anchor: firstWords(p.text, zh), passage: id, ...(spec.tool === "pen" || vertical ? { tool: "pen" } : {}), rotate: [-3, 2, -1.5, 3, -2][i % 5], ...(vertical ? { vertical: true } : {}) });
  }
  if (!vertical && spec.tabs !== false) {
    const cols = TAB_COLOURS[spec.palette.key] ?? TAB_COLOURS.pencil;
    out.push({ id: `${id}-tab`, type: "tab", y: [300, 820, 560, 1120][tabSlot % 4], colour: cols[i % cols.length], passage: id });
  }
  return out;
}
const firstWords = (t, zh) => (zh ? [...t].slice(0, 4).join("") : t.split(/\s+/).slice(0, 3).join(" "));

function passagePage(spec, book, p, i, n, side, extra = {}) {
  const zh = spec.lang === "zh", id = `p${i + 1}`;
  const full = book.mode === "full";
  const paras = full ? String(p.context).split(/\n\s*\n/).map((x) => x.replace(/\s+/g, zh ? "" : " ").trim()).filter(Boolean) : [String(p.text).trim()];
  const folio = folioFor(p, i, n, side);
  const head = side === "left" ? (p.chapter ? book.title : book.author) : (p.chapter || book.title);
  // portrait frames show one page at a time: a larger size and a wider outer margin for the notes
  const ts = spec.typeSize ?? (extra.portrait ? (zh ? (spec.setting === "vertical" ? 54 : 42) : 36) : null);
  const sz = ts && spec.template !== "one-line" ? { size: ts, leading: ts * (zh ? 1.75 : 1.34), ...(zh && spec.setting === "vertical" ? { pitchX: ts * 1.7 } : {}), ...(extra.portrait && !zh ? { margins: { inner: 120, outer: 300 } } : {}) } : {};
  delete extra.portrait;
  const base = { folio, paras, focus: !full, marks: passageMarks(spec, p, i, id, side, i), passage: id, ...sz, ...extra };
  if (zh && spec.setting === "vertical") return { kind: "vertical", head: `${book.title}${p.chapter ? " " + p.chapter : ""}`, ...base, folio: ZH_NUM(folio), paras: full ? paras : [String(p.text).trim()], noIndent: !full };
  if (zh) return { kind: "cjk", head: `《${book.title}》`, ...base };
  return { kind: "text", head, ...base, noIndent: !full };
}

function titlePage(spec, book) {
  return { kind: "title", title: book.title, subtitle: book.subtitle, author: book.author, year: book.year, translator: book.translator ? (spec.lang === "zh" ? `${book.translator} 译` : `translated by ${book.translator}`) : null, marks: [] };
}
function exLibris(spec) {
  if (!spec.reader?.name) return [];
  const zh = spec.lang === "zh";
  const when = spec.reader.when ?? "";
  return [{ id: "exlibris", type: "note", text: zh ? `${spec.reader.name}${when ? "\n" + when : ""}` : `${spec.reader.name}${when ? ", " + when : ""}`, x: zh && spec.setting === "vertical" ? 960 : 600, y: zh && spec.setting === "vertical" ? 200 : 210, w: 420, rotate: -3, size: zh ? 40 : 44, ...(zh && spec.setting === "vertical" ? { vertical: true, h: 520 } : {}), ...(zh ? { tool: "pen" } : {}) }];
}

function colophon(spec, books) {
  const zh = spec.lang === "zh";
  const n = books.reduce((s, b) => s + b.passages.length, 0);
  const tool = spec.tool === "highlighter" ? "highlighter" : spec.tool === "pen" ? "ink" : "pencil";
  const who = spec.reader?.name, when = spec.reader?.when;
  let lines;
  if (spec.template === "year") {
    lines = zh ? [
      { text: "这些笔记写在", zh: true, size: 40, gap: 110 },
      { text: `${ZH_NUM(books.length)}本书里`, zh: true, size: 96, gap: 90 },
      { text: `${who ?? ""}的${ZH_YEAR(spec.year)}年`, zh: true, size: 38, gap: 90, dim: true },
      ...books.map((b) => ({ text: `《${b.title}》 ${b.author}`, zh: true, size: 28, gap: 44, dim: true })),
    ] : [
      { text: "These notes were made in", italic: true, size: 44, gap: 120 },
      { text: `${COUNT_EN[books.length] ?? books.length} books`, size: 118, gap: 88 },
      { text: `the reading year of ${who ?? "a reader"}, ${spec.year}`, italic: true, size: 40, gap: 92 },
      ...books.map((b) => ({ text: `${b.title} · ${b.author}${b.translator ? ` (tr. ${b.translator})` : ""}`, caps: true, spacing: 2.5, size: 31, gap: 48, dim: true })),
    ];
  } else if (spec.template === "book-club") {
    const b = books[0], c = spec.club;
    lines = [
      { text: "Read it with us", italic: true, size: 46, gap: 120 },
      { text: b.title, size: 120, gap: 90 },
      { text: `by ${b.author}${b.year ? ` · ${b.year}` : ""}`, caps: true, spacing: 4, size: 36, gap: b.translator ? 52 : 150 },
      ...(b.translator ? [{ text: `translated by ${b.translator}`, italic: true, size: 32, gap: 120 }] : []),
      { text: c.name, caps: true, spacing: 5, size: 38, gap: 64 },
      { text: c.when, italic: true, size: 44, gap: 58 },
      ...(c.where ? [{ text: c.where, italic: true, size: 36, gap: 52, dim: true }] : []),
    ];
  } else {
    const b = books[0];
    lines = zh ? [
      { text: "这些笔记写在", zh: true, size: 40, gap: 130 },
      { text: `《${b.title}》`, zh: true, size: 100, gap: 96 },
      { text: `${b.author} 著${b.translator ? ` · ${b.translator} 译` : ""}`, zh: true, size: 38, gap: 160 },
      { text: `${ZH_NUM(n)}处${spec.setting === "vertical" ? "圈点" : "划线"}`, zh: true, size: 36, gap: 60, dim: true },
      ...(who ? [{ text: `${who}${when ? " " + when : ""}`, zh: true, size: 36, dim: true }] : []),
    ] : [
      { text: "These notes were made in", italic: true, size: 44, gap: 120 },
      { text: b.title, size: 128, gap: b.subtitle ? 92 : 100 },
      ...(b.subtitle ? [{ text: b.subtitle, italic: true, size: 46, gap: 84 }] : []),
      { text: `by ${b.author}${b.year ? ` · ${b.year}` : ""}`, caps: true, spacing: 4, size: 38, gap: b.translator ? 56 : 190 },
      ...(b.translator ? [{ text: `translated by ${b.translator}`, italic: true, size: 34, gap: 150 }] : []),
      { text: `${plural(n, "passage")}, marked in ${tool}`, italic: true, size: 40, gap: 62, dim: true },
      ...(who ? [{ text: `by ${who}${when ? ", " + when : ""}`, italic: true, size: 40, dim: true }] : []),
    ];
  }
  const total = lines.reduce((s, l) => s + (l.gap ?? 52), 0);
  const y = Math.max(420, Math.round((1700 - total) / 2) + 60);
  const sign = spec.reader?.initials ? [{ id: "signature", type: "signature", text: zh ? spec.reader.initials : `- ${spec.reader.initials}`, x: 610, y: Math.min(1500, y + total + 90), w: 360, rotate: -4, size: zh ? 52 : 64, ...(zh ? { tool: "pen" } : {}) }] : [];
  return { kind: "colophon", y, lines, marks: sign };
}

/** Two passages from the same stretch of text: the second starts within about 700 characters after the first. */
function sameStretch(a, b2) {
  const n = (t) => String(t ?? "").replace(/_/g, "").replace(/\s+/g, " ");
  const ctx = n(a.context), i = ctx.indexOf(n(a.text)), j = ctx.indexOf(n(b2.text));
  return i >= 0 && j > i && j - (i + n(a.text).length) < 700;
}

/** Returns { spreads, beats, credit } for one format. */
export function compose(spec, format) {
  const portrait = PORTRAIT(format), zh = spec.lang === "zh";
  const spreads = [], beats = [];
  const blank = (extra = {}) => ({ kind: "blank", marks: [], ...extra });
  const filler = (book) => (zh && spec.setting === "vertical" ? { kind: "blank", marks: [] } : zh ? { kind: "cjk", focus: true, paras: [], marks: [], head: `《${book.title}》` } : { kind: "filler", head: book.title, marks: [] });
  let credit = null;

  if (spec.template === "one-line") {
    const b = spec.books[0], p = b.passages[0];
    const page = passagePage(spec, b, p, 0, 1, "right");
    if (page.kind === "text") Object.assign(page, { size: spec.typeSize ?? 54, leading: (spec.typeSize ?? 54) * 1.36, ragged: true, margins: { inner: 100, outer: 300, top: 230, bottom: 260 }, anchorAt: 0.3 });
    if (page.kind === "cjk") Object.assign(page, { size: spec.typeSize ?? 52, leading: (spec.typeSize ?? 52) * 1.8, margins: { inner: 100, outer: 300 }, anchorAt: 0.3 });
    if (page.kind === "vertical") Object.assign(page, { size: spec.typeSize ?? 60, pitchX: (spec.typeSize ?? 60) * 1.7 });
    page.marks = page.marks.filter((m) => m.type !== "tab").map((m) => (m.type === "note" ? { ...m, size: zh ? 50 : 56, rotate: -4 } : m));
    spreads.push({ left: blank(), right: page });
    beats.push({ type: "passage", spread: 0, side: "right", passage: "p1", hold: 1.6, solo: true, units: countUnits(p.text).n });
    credit = { text: zh ? `${b.author}《${b.title}》` : `${b.author}, ${b.title}`, sub: b.translator ? (zh ? `${b.translator} 译` : `translated by ${b.translator}`) : b.year ? (zh ? `${b.year}` : `first published ${b.year}`) : null, size: zh ? 44 : 50, bottom: format === "9:16" ? 120 : 64 };
    return { spreads, beats, credit, books: spec.books };
  }

  if (spec.template === "year") {
    const books = spec.books, fav = books.findIndex((b) => b.favourite);
    const entries = books.map((b, i) => ({ title: b.title, author: b.author, folio: b.month ? String(b.month).slice(0, 3) : "", num: ROMAN[i] ?? String(i + 1) }));
    const marks = books.map((b, i) => ({ id: `tick${i}`, type: "tick", quote: b.title, x: 128 }));
    if (fav >= 0) marks.push({ id: "fav", type: "circle", quote: books[fav].title }, ...(spec.favouriteNote ? [{ id: "favnote", type: "note", text: spec.favouriteNote, anchorEntry: fav, rotate: -5, size: 42 }] : []));
    const contents = { kind: "contents", title: zh ? `${spec.year}年读过的书` : `Read in ${spec.year}`, subtitle: zh ? `${books.length}本书 · ${spec.reader?.name ?? ""}的阅读年` : `${plural(books.length, "book")} · the reading year of ${spec.reader?.name ?? "a reader"}`, entries, marks, margins: { outer: 300 } };
    spreads.push({ left: blank(), right: contents });
    beats.push({ type: "contents", spread: 0, ticks: books.map((_, i) => `tick${i}`), fav: fav >= 0 ? "fav" : null, favNote: spec.favouriteNote ? "favnote" : null });
    // a year film shows at most `maxPassages` passages (default 6): the favourite and those with notes first
    let withP = books.map((b, i) => ({ b, i })).filter((x) => x.b.passages.length);
    const maxP = spec.maxPassages ?? 6;
    if (withP.length > maxP) {
      const rank = (x) => (x.b.favourite ? 0 : x.b.passages[0].note ? 1 : 2);
      const keep = new Set([...withP].sort((p, q) => rank(p) - rank(q) || p.i - q.i).slice(0, maxP).map((x) => x.i));
      withP = withP.filter((x) => keep.has(x.i));
    }
    let k = 0;
    const chapterFor = (b, i) => (zh ? { title: `《${b.title}》`, author: b.author } : { num: `${(ROMAN[i] ?? String(i + 1)).toUpperCase()}${b.month ? " · " + b.month : ""}`, title: b.title, author: b.author });
    while (k < withP.length) {
      const sp = { left: null, right: null }, si = spreads.length;
      const sides = ["left", "right"];
      for (const side of sides) {
        if (k >= withP.length) break;
        const { b, i } = withP[k];
        const pg = passagePage(spec, b, b.passages[0], k, withP.length, side, { chapter: chapterFor(b, i), anchorAt: 0.25, portrait });
        pg.marks = pg.marks.map((m) => ({ ...m, id: m.id.replace(/^p\d+/, `p${k + 1}`), passage: `p${k + 1}` }));
        pg.passage = `p${k + 1}`;
        sp[side] = pg; beats.push({ type: "passage", spread: si, side, passage: `p${k + 1}`, book: b.title, units: countUnits(b.passages[0].text).n });
        k++;
      }
      sp.left = sp.left ?? filler(withP[Math.min(k, withP.length) - 1].b); sp.right = sp.right ?? filler(withP[withP.length - 1].b);
      spreads.push(sp);
    }
    spreads.push({ left: blank(), right: colophon(spec, books) });
    beats.push({ type: "close", spread: spreads.length - 1 });
    return { spreads, beats, credit, books };
  }

  // one-book, study, book-club
  const b = spec.books[0], ps = b.passages;
  spreads.push({ left: blank(), right: { ...titlePage(spec, b), marks: exLibris(spec) } });
  beats.push({ type: "open", spread: 0 });
  let card = null;
  if (spec.template === "book-club") {
    const c = spec.club;
    card = { id: "card", type: "card", x: 150, y: 760, rotate: -4, w: 560, h: 760, library: c.library ?? c.name, stamps: c.stamps ?? [], memo: c.stamp ?? `${c.name.replace(/^the\s+/i, "")} · ${c.when}` };
    ps.forEach((p, i) => { const q = spec.questions?.[i]; if (q) p.note = `Q${i + 1}. ${q}`; });
  }
  let i = 0;
  while (i < ps.length) {
    const sp = { left: null, right: null }, si = spreads.length;
    const sides = card && i === 0 ? ["right"] : ["left", "right"];
    for (const side of sides) {
      if (i >= ps.length) break;
      const pg = passagePage(spec, b, ps[i], i, ps.length, side, { portrait });
      sp[side] = pg; beats.push({ type: "passage", spread: si, side, passage: `p${i + 1}`, units: countUnits(ps[i].text).n });
      i++;
      // in full-page mode, a next passage a few lines further on in the same text goes on the same page,
      // so facing pages never repeat a paragraph
      while (i < ps.length && b.mode === "full" && sameStretch(ps[i - 1], ps[i])) {
        const extra = passagePage(spec, b, ps[i], i, ps.length, side, { portrait });
        pg.marks.push(...extra.marks.filter((m) => m.type !== "tab"));
        beats.push({ type: "passage", spread: si, side, passage: `p${i + 1}`, units: countUnits(ps[i].text).n });
        i++;
      }
      if (spec.template === "book-club") pg.marks = pg.marks.map((m) => (m.type === "note" ? { ...m, tool: "pen" } : m));
    }
    // the facing page: in full-page mode the book's text running on from (or up to) the passage page
    const partner = (side) => {
      const other = sp[side === "left" ? "right" : "left"], p0 = ps[Number(other?.passage?.slice(1)) - 1];
      if (b.mode !== "full" || !p0?.context || other.kind !== "text") return filler(b);
      // too little text on that side (the passage opens a chapter, say): a blank page, as books have
      const ctx = String(p0.context).replace(/\s+/g, " "), at = ctx.indexOf(String(p0.text).replace(/\s+/g, " "));
      if (at < 0 || (side === "left" ? at : ctx.length - at - p0.text.length) < 1400) return blank();
      const paras = String(p0.context).split(/\n\s*\n/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
      return { kind: "text", head: side === "left" ? b.author : (p0.chapter || b.title), folio: other.folio + (side === "left" ? -1 : 1), paras, follow: { quote: p0.text, dir: side === "left" ? "before" : "after" }, marks: [], ...(other.size ? { size: other.size, leading: other.leading } : {}), ...(other.margins ? { margins: other.margins } : {}) };
    };
    if (card && si === 1) {
      // the card lies on the left page in a landscape frame; on the right page's foot when only one page shows
      if (portrait) sp.right.marks.push({ ...card, x: 420, y: 1060, w: 520, h: 600, rotate: 3 });
      else sp.left = { ...(sp.left ?? partner("left")), marks: [...(sp.left?.marks ?? []), card] };
      beats.splice(beats.length - 1, 0, { type: "card", spread: si });
    }
    sp.left = sp.left ?? partner("left"); sp.right = sp.right ?? partner("right");
    spreads.push(sp);
  }
  spreads.push({ left: blank(), right: colophon(spec, [b]) });
  beats.push({ type: "close", spread: spreads.length - 1 });
  return { spreads, beats, credit, books: [b] };
}
export { MONTHS };
