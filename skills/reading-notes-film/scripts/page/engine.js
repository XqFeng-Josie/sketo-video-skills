// Reading notes film: the renderer. A book lies open on a desk, filmed from straight above.
// Pages are typeset here with the bundled book faces (justified, indents, running heads, folios);
// marks are drawn onto each page as a hand makes them: graphite that catches the paper's tooth, a
// chisel highlighter that pools at its edges, handwriting along a real font's strokes. renderAt(t)
// is a pure function of t (marks are replayed from seeded dabs), so any frame renders in any order.
// report() returns the geometry of every page, mark and note for the planner and the checks.
import { smooth, strokeWidths, handStroke, markStrokes } from "./pen.mjs";

const S = window.SCENE;
const canvas = document.querySelector("canvas");
canvas.width = S.width; canvas.height = S.height;
const ctx = canvas.getContext("2d");
const A = "../../assets/";

// ---------- helpers ----------
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hashStr = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
const easeInOut = (u) => { u = clamp(u); return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2; };
const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
const mix = (a, b, t) => { const A2 = hex(a), B = hex(b); return "#" + A2.map((v, i) => Math.round(v * (1 - t) + B[i] * t).toString(16).padStart(2, "0")).join(""); };
function noise1(seed) { const r = rng(seed), v = Array.from({ length: 64 }, () => r() * 2 - 1); return (x) => { const i = Math.floor(x), f = x - i, a = v[((i % 64) + 64) % 64], b = v[(((i + 1) % 64) + 64) % 64]; return a + (b - a) * ease(f); }; }
const norm = (s) => String(s).replace(/[\s\u00a0]+/g, " ").trim();
const CJK_RE = /[　-〿㐀-鿿豈-﫿＀-￯‘-”…—]/;
const isHan = (c) => /[㐀-鿿豈-﫿]/.test(c);

const P = S.palette;
const PW = S.page?.w ?? 1100, PH = S.page?.h ?? 1700;

// ---------- fonts ----------
const FACES = {
  garamond: { roman: "RN Garamond", italic: "RN Garamond", italicStyle: "italic", size: 31, leading: 41.5 },
  newsreader: { roman: "RN News", italic: "RN NewsIt", italicStyle: "normal", size: 30, leading: 41 },
  song: { roman: "RN Song", italic: "RN Song", italicStyle: "normal", size: 38, leading: 66 },
};
const face = FACES[S.face ?? "garamond"];
const latin = S.face === "song" ? FACES.garamond : face; // running heads, numerals and stamps in Latin
const fontStr = (f, size, italic = false, weight = 400) => `${italic && f.italicStyle === "italic" ? "italic " : ""}${weight} ${size}px "${italic ? f.italic : f.roman}"`;
const song = (size) => `400 ${size}px "RN Song"`;

async function loadFonts() {
  const list = [
    ["RN Garamond", "fonts/EBGaramond.woff2", {}],
    ["RN Garamond", "fonts/EBGaramond-Italic.woff2", { style: "italic" }],
    ["RN News", "fonts/Newsreader-Text-Regular.ttf", {}],
    ["RN NewsIt", "fonts/Newsreader-Text-Italic.ttf", {}],
    ["RN Mono", "fonts/CourierPrime-Regular.ttf", {}],
  ];
  for (const [fam, file, d] of list) { const f = new FontFace(fam, `url(${A}${file})`, d); await f.load(); document.fonts.add(f); }
  const need = new Set([...JSON.stringify(S)].map((c) => c.codePointAt(0)).filter((c) => c > 0x2e80));
  if (need.size) {
    const man = await (await fetch(`${A}fonts/song-400/manifest.json`)).json();
    for (const chunk of man) {
      const hit = chunk.cps.filter((c) => need.has(c));
      if (!hit.length) continue;
      const f = new FontFace("RN Song", `url(${A}fonts/song-400/${chunk.file})`, { unicodeRange: hit.map((c) => `U+${c.toString(16)}`).join(",") });
      await f.load(); document.fonts.add(f);
    }
  }
}
const strokes = {};
async function loadStrokes() {
  const hands = new Set(["caveat"]);
  for (const sp of S.spreads) for (const pg of [sp.left, sp.right]) for (const m of pg?.marks ?? []) if (m.type === "note") hands.add(m.hand ?? S.hand ?? "caveat");
  for (const h of hands) strokes[h] = await (await fetch(`${A}strokes/${h}.json`)).json();
}

// ---------- measuring ----------
const mctx = document.createElement("canvas").getContext("2d");
function measure(text, font, caps = false) { mctx.font = font; mctx.fontVariantCaps = caps ? "all-small-caps" : "normal"; mctx.letterSpacing = "0px"; return mctx.measureText(text).width; }

// Words of a paragraph. _underscores_ mark italics, as in Project Gutenberg texts.
function wordsOf(para) {
  const out = []; let italic = false;
  for (const raw of para.split(/\s+/).filter(Boolean)) {
    let w = raw, it = italic;
    if (w.startsWith("_")) { it = true; w = w.slice(1); }
    let close = false;
    if (/_[^\w]*$/.test(w)) { close = true; w = w.replace(/_([^\w]*)$/, "$1"); }
    out.push({ text: w, italic: it || close });
    italic = it && !close;
  }
  return out;
}

// Minimum-raggedness justification (a light Knuth–Plass without hyphenation). `avoid` holds word
// indexes a line must not start with (the quote's last word: a one-word last line of a passage) and
// a one-word last line of the paragraph is penalised the same way.
function breakLines(words, widths, space, firstWidth, width, ragged = false, avoid = new Set()) {
  const n = words.length, best = new Array(n + 1).fill(Infinity), prev = new Array(n + 1).fill(0);
  best[0] = 0;
  for (let j = 1; j <= n; j++) {
    let sum = 0;
    for (let i = j - 1; i >= 0; i--) {
      sum += widths[i];
      const W = i === 0 ? firstWidth : width, gaps = j - i - 1, natural = sum + gaps * space;
      if (natural > W + gaps * space * 0.22) { if (i < j - 1) break; }
      let bad;
      if (j === n) bad = natural > W ? 1e6 : (j - i === 1 && n > 2) ? 3000 : natural < W * 0.22 && j - i < 3 ? 900 : 0;
      else if (gaps === 0) bad = 5000;
      else if (ragged) bad = natural > W ? 1e6 : (((W - natural) / W) * 14) ** 2;
      else { const r = (W - natural) / (gaps * space * (W >= natural ? 0.9 : 0.25)); bad = r < -1 ? 1e6 : 100 * Math.abs(r) ** 3; }
      if (avoid.has(i) && i > 0) bad += 2600;
      const cost = best[i] + (bad + 10) ** 2;
      if (cost < best[j]) { best[j] = cost; prev[j] = i; }
    }
  }
  const lines = []; let j = n;
  while (j > 0) { lines.unshift([prev[j], j]); j = prev[j]; }
  return lines;
}

// Focus mode: the lines around the reader's passage are not the book's text. They are soft, light
// word shapes in the type's own rhythm, so nothing but the quote can be read.
function greekLine(seed, x0, width, y, size, last = false, indent = 0) {
  const r = rng(seed), words = [];
  let x = x0 + indent; const end = x0 + width * (last ? 0.3 + r() * 0.45 : 1), sp = size * 0.27;
  while (x < end - size * 0.8) {
    const w = size * (0.45 + r() * r() * 3.2);
    if (x + w > end) { if (end - x > size * 0.8) words.push({ x, w: end - x, tall: r() < 0.35 }); break; }
    words.push({ x, w, tall: r() < 0.35 }); x += w + sp;
  }
  if (!last && words.length > 1) { // justify the shapes to the measure
    const slack = x0 + width - (words.at(-1).x + words.at(-1).w), k = slack / (words.length - 1);
    words.forEach((wd, i) => { wd.x += k * i; });
  }
  return { y, greek: words, size };
}

// ---------- horizontal pages (Latin) ----------
function marginsFor(page) { return { top: 196, bottom: 250, inner: 150, outer: 280, ...(page.margins ?? {}) }; }

function layoutTextPage(page, side) {
  const f = face, size = page.size ?? f.size, lead = page.leading ?? f.leading;
  const m = marginsFor(page);
  const x0 = side === "left" ? m.outer : m.inner, width = PW - m.inner - m.outer;
  const items = [];
  let top = m.top + size * 0.8;
  if (page.chapter) {
    // a chapter opening: sunk, with the number (or book) in spaced small caps and the title in italic
    top = m.top + 200;
    if (page.chapter.num) items.push({ kind: "chapnum", text: page.chapter.num, x: x0 + width / 2, y: m.top + 20, font: fontStr(f, size * 0.95), caps: true, spacing: size * 0.22 });
    items.push({ kind: "chaptitle", text: page.chapter.title, x: x0 + width / 2, y: m.top + 92, font: fontStr(f, size * 1.45, true), fit: width });
    if (page.chapter.author) items.push({ kind: "chapauthor", text: page.chapter.author, x: x0 + width / 2, y: m.top + 140, font: fontStr(f, size * 0.85), caps: true, spacing: size * 0.18 });
  }
  const maxY = PH - m.bottom;
  const rows = Math.floor((maxY - top) / lead) + 1;
  const space = measure(" ", fontStr(f, size));
  const anchors = (page.follow ? [{ quote: page.follow.quote }] : page.marks ?? []).filter((k) => k.quote).map((k) => norm(k.quote));
  // Lay out every paragraph, unbounded; then choose which rows show.
  const all = []; let flat = "";
  const paras = page.paras ?? [];
  paras.forEach((para, pi) => {
    const words = wordsOf(para);
    const indent = (pi === 0 && (page.chapter || page.noIndent)) || page.ragged && pi === 0 ? 0 : size * 1.3;
    const widths = words.map((w) => measure(w.text, fontStr(f, size, w.italic)));
    if (flat) flat += "\n";
    let pos = flat.length;
    const offs = words.map((w) => { const o = pos; pos += w.text.length + 1; return o; });
    const ptext = words.map((w) => w.text).join(" ");
    // words to keep off the start of a line: the last word of each quote in this paragraph
    const avoid = new Set();
    for (const q of anchors) {
      const a = ptext.indexOf(q); if (a < 0) continue;
      const b = a + q.length; const last = offs.findIndex((o, k) => o - flat.length <= b - 1 && o - flat.length + words[k].text.length >= b);
      if (last > 0) avoid.add(last);
    }
    flat += ptext;
    const br = breakLines(words, widths, space, width - indent, width, page.ragged, avoid);
    br.forEach(([a, b], li) => {
      const W = li === 0 ? width - indent : width, sx = x0 + (li === 0 ? indent : 0);
      const sum = widths.slice(a, b).reduce((s, v) => s + v, 0), gaps = b - a - 1, last = b === words.length;
      const gap = last || gaps === 0 || page.ragged ? space : (W - sum) / gaps;
      let x = sx; const line = { words: [], para: pi, lastOfPara: last, firstOfPara: li === 0 };
      for (let k = a; k < b; k++) { line.words.push({ text: words[k].text, italic: words[k].italic, x, w: widths[k], start: offs[k], end: offs[k] + words[k].text.length, size }); x += widths[k] + gap; }
      all.push(line);
    });
  });
  // Which line holds the anchor quote's start?
  let anchorLine = 0;
  if (anchors.length) {
    const a = norm(flat).indexOf(anchors[0]);
    if (a >= 0) { const at = mapNormIndex(flat, a); anchorLine = Math.max(0, all.findIndex((l) => l.words.some((w) => w.end > at))); }
  }
  const lines = [];
  if (page.focus) {
    // filler above and below the passage paragraph(s); the passage starts its own paragraph
    const want = Math.round(rows * (page.anchorAt ?? 0.36));
    const before = Math.max(0, Math.min(want, rows - all.length));
    let y = top;
    const sd = hashStr(page.head ?? "") + (page.folio ?? 0);
    for (let i = 0; i < before; i++) { lines.push({ ...greekLine(sd + i * 7, x0, width, y, size, i === before - 1, i === 0 && !page.chapter ? 0 : 0), filler: true }); y += lead; }
    for (const l of all) { if (lines.length >= rows) { l.y = y; l.off = true; y += lead; continue; } l.y = y; lines.push(l); y += lead; }
    let first = true;
    while (lines.length < rows) { lines.push({ ...greekLine(sd + lines.length * 13, x0, width, y, size, false, first ? size * 1.3 : 0), filler: true }); first = false; y += lead; }
  } else {
    const want = Math.round(rows * (page.anchorAt ?? 0.3));
    let s = page.window === false ? 0 : Math.max(0, Math.min(anchorLine - want, all.length - rows));
    if (page.window === false) s = 0;
    let stop = Infinity;
    if (page.follow) {
      // the facing page of a passage page: the text just after it (or just before), never the same lines
      const base = Math.max(0, Math.min(anchorLine - want, all.length - rows));
      if (page.follow.dir === "after") s = base + rows;
      else { stop = base; s = Math.max(0, base - rows); }
    }
    let y = top;
    all.forEach((l, i) => { l.y = top + (i - s) * lead; if (i < s || i >= s + rows || i >= stop) l.off = true; else lines.push(l); });
    if (page.follow) for (const l of all) l.off = l.off || !lines.includes(l); // nothing on this page is a quote
    void y;
  }
  if (page.end) { const lastY = lines.at(-1)?.y ?? top; items.push({ kind: "end", text: page.end, x: x0 + width / 2, y: lastY + lead * 1.6, font: fontStr(f, size * 0.9), caps: true, spacing: size * 0.3 }); }
  return { kind: "text", lines, all, items, flat, size, lead, x0, width, m, top, rows, block: { x0, y0: (page.chapter ? m.top - 20 : top - size), x1: x0 + width, y1: maxY + 8 } };
}
// index in the original string for an index in its whitespace-normalised form
function mapNormIndex(s, ni) { let n = 0, i = 0, sp = false; const t = s.replace(/^\s+/, ""); const lead = s.length - t.length; for (; i < t.length && n < ni; i++) { const ws = /\s/.test(t[i]); if (ws) { if (!sp) n++; sp = true; } else { n++; sp = false; } } return i + lead; }

function layoutTitlePage(page) {
  return { kind: "title", lines: [], items: [], flat: [page.title, page.subtitle, page.author].filter(Boolean).join("\n"), block: { x0: 150, y0: 300, x1: PW - 150, y1: PH - 250 } };
}

function layoutContentsPage(page, side) {
  const f = latin.roman === "RN Song" ? FACES.garamond : face, m = { top: 250, inner: 170, outer: 210, ...(page.margins ?? {}) };
  const x0 = side === "left" ? m.outer : m.inner, width = PW - m.inner - m.outer;
  const lines = [], items = [];
  let flat = "";
  items.push({ kind: "ctitle", text: page.title, x: x0, y: m.top + 40, font: fontStr(f, 92, true) });
  items.push({ kind: "csub", text: page.subtitle ?? "", x: x0, y: m.top + 112, font: fontStr(f, 30), caps: true, spacing: 6 });
  const n = page.entries.length, avail = PH - m.top - 260 - 200;
  const pitch = page.pitch ?? Math.min(112, avail / Math.max(1, n)), size = page.size ?? Math.min(46, pitch * 0.42);
  let y = m.top + 260;
  page.entries.forEach((e, i) => {
    flat += (flat ? "\n" : "") + e.title;
    const s = flat.length - e.title.length;
    const font = fontStr(f, size), w = measure(e.title, font);
    lines.push({ y, words: [{ text: e.title, x: x0 + 70, w, start: s, end: s + e.title.length, size }], num: e.num ?? String(i + 1), folio: e.folio, author: e.author, pitch });
    y += pitch;
  });
  return { kind: "contents", lines, items, flat, size, x0, width, m, cface: f, block: { x0, y0: m.top - 40, x1: x0 + width, y1: y } };
}

// ---------- Chinese, horizontal (modern setting) ----------
const NO_START = "，。、；：？！）」』》〉”’…—·%";
const NO_END = "（「『《〈“‘";
function layoutCjkPage(page, side) {
  const size = page.size ?? 38, lead = page.leading ?? size * 1.75;
  const m = marginsFor({ margins: { top: 200, bottom: 250, inner: 150, outer: 270, ...(page.margins ?? {}) } });
  const x0 = side === "left" ? m.outer : m.inner, width = PW - m.inner - m.outer;
  const cap = Math.floor(width / size), items = [];
  let top = m.top + size;
  if (page.chapter) {
    top = m.top + 230;
    items.push({ kind: "zchap", text: page.chapter.title, x: x0 + width / 2, y: m.top + 80, size: size * 1.45 });
    if (page.chapter.author) items.push({ kind: "zchapa", text: page.chapter.author, x: x0 + width / 2, y: m.top + 150, size: size * 0.8 });
  }
  const maxY = PH - m.bottom, rows = Math.floor((maxY - top) / lead) + 1;
  const all = []; let flat = "";
  for (const [pi, para] of (page.paras ?? []).entries()) {
    if (flat) flat += "\n";
    // units: a Han character or punctuation is one cell; a Latin word or number is one unit of its width
    const units = [];
    for (const m2 of para.matchAll(/[A-Za-z0-9][A-Za-z0-9'’.\-]*|\s+|./gsu)) {
      const t = m2[0]; if (/^\s+$/.test(t)) continue;
      const w = /^[A-Za-z0-9]/.test(t) ? measure(t, fontStr(FACES.garamond, size * 1.05)) + size * 0.25 : size;
      units.push({ t, w, start: flat.length + m2.index, end: flat.length + m2.index + t.length });
    }
    flat += para;
    let caps = [];
    const lay = () => {
      const out = []; let cur = [], cw = 0, li = 0;
      const capW = () => (caps[li] ?? cap) * size - (li === 0 && pi >= 0 ? 0 : 0);
      for (let k = 0; k < units.length; k++) {
        const u = units[k], indent = out.length === 0 && cur.length === 0 ? size * 2 : 0;
        if (cw + u.w + indent > capW() + 0.5 && cur.length) {
          if (NO_START.includes(u.t)) { cur.push(u); cw += u.w; continue; } // hang it at the line's end
          if (NO_END.includes(cur.at(-1).t)) { const moved = cur.pop(); cw -= moved.w; out.push(cur); cur = [moved]; cw = moved.w; li++; }
          else { out.push(cur); cur = []; cw = 0; li++; }
        }
        cur.push(u); cw += u.w + indent;
      }
      if (cur.length) out.push(cur);
      return out;
    };
    let br = lay();
    // no one- or two-character last line: pull a character down from the line above
    for (let tries = 0; tries < 3 && br.length > 1 && br.at(-1).filter((u) => !NO_START.includes(u.t)).length <= 2; tries++) { caps[br.length - 2] = (caps[br.length - 2] ?? cap) - 1; br = lay(); }
    br.forEach((us, li) => {
      const indent = li === 0 ? size * 2 : 0, last = li === br.length - 1;
      const hang = us.length > 1 && NO_START.includes(us.at(-1).t) && us.reduce((s, u) => s + u.w, 0) + indent > width + 1 ? us.at(-1) : null;
      const body = hang ? us.slice(0, -1) : us;
      const sum = body.reduce((s, u) => s + u.w, 0);
      const gap = last ? 0 : Math.max(0, (width - indent - sum) / Math.max(1, body.length - 1));
      let x = x0 + indent; const line = { words: [], para: pi, lastOfPara: last, cjk: true };
      for (const u of us) { line.words.push({ text: u.t, x, w: u.w, start: u.start, end: u.end, size, latin: /^[A-Za-z0-9]/.test(u.t) }); x += u.w + (u === hang ? 0 : gap); }
      all.push(line);
    });
  }
  const anchors = (page.marks ?? []).filter((k) => k.quote).map((k) => k.quote);
  let anchorLine = 0;
  if (anchors.length) { const a = flat.indexOf(anchors[0]); if (a >= 0) anchorLine = Math.max(0, all.findIndex((l) => l.words.some((w) => w.end > a))); }
  const lines = [];
  if (page.focus) {
    const want = Math.round(rows * (page.anchorAt ?? 0.36)), before = Math.max(0, Math.min(want, rows - all.length));
    let y = top; const sd = hashStr(page.head ?? "z");
    for (let i = 0; i < before; i++) { lines.push({ ...cjkGreek(sd + i, x0, width, y, size, i === before - 1), filler: true }); y += lead; }
    for (const l of all) { l.y = y; if (lines.length >= rows) l.off = true; else lines.push(l); y += lead; }
    let first = true;
    while (lines.length < rows) { lines.push({ ...cjkGreek(sd + lines.length * 5, x0, width, y, size, false, first ? size * 2 : 0), filler: true }); first = false; y += lead; }
  } else {
    const s = Math.max(0, Math.min(anchorLine - Math.round(rows * (page.anchorAt ?? 0.3)), all.length - rows));
    all.forEach((l, i) => { l.y = top + (i - s) * lead; if (i < s || i >= s + rows) l.off = true; else lines.push(l); });
  }
  return { kind: "cjk", lines, all, items, flat, size, lead, x0, width, m, top, rows, block: { x0, y0: top - size, x1: x0 + width, y1: maxY + 8 } };
}
function cjkGreek(seed, x0, width, y, size, last = false, indent = 0) {
  const r = rng(seed), words = []; let x = x0 + indent; const end = x0 + width * (last ? 0.3 + r() * 0.5 : 1);
  while (x < end - size) { const n = 2 + Math.floor(r() * 9), w = Math.min(n * size, end - x); words.push({ x, w: w - size * 0.5, tall: false, cjk: true }); x += w; }
  return { y, greek: words, size };
}

// ---------- Chinese, vertical (竖排) ----------
const VERT = { "，": "︐", "。": "︒", "、": "︑", "：": "︓", "；": "︔", "「": "﹁", "」": "﹂", "『": "﹃", "』": "﹄", "《": "︽", "》": "︾", "（": "︵", "）": "︶", "“": "﹁", "”": "﹂", "‘": "﹃", "’": "﹄", "！": "︕", "？": "︖", "—": "︱", "…": "︙" };
function layoutVerticalPage(page, side) {
  const size = page.size ?? 50, pitchX = page.pitchX ?? 86, pitchY = size * 1.08;
  const frameTop = page.frameTop ?? 400;
  const frame = { x: 150, y: frameTop, w: PW - 300, h: PH - frameTop - 190 };
  const cols = Math.floor(frame.w / pitchX), rows = Math.floor((frame.h - 30) / pitchY);
  const colW = frame.w / cols;
  // lay out unbounded columns, then pick the window that shows the quote
  const all = []; let flat = "", col = 0, row = 0, colsUsed = 0;
  (page.paras ?? []).forEach((para, pi) => {
    if (pi > 0) { flat += "\n"; col++; }
    const chars = [...para], startRow = page.noIndent && pi === 0 ? 0 : 2;
    // columns of this paragraph; caps[k] shortens column k (to keep a last column from holding one character)
    const caps = [];
    const lay = () => {
      const out = []; let c = 0, r = startRow;
      for (const ch of chars) {
        const cap = caps[c] ?? rows;
        if (r >= cap && !(VERT[ch] && "，。、：；」』》）”’！？".includes(ch))) { c++; r = 0; }
        out.push({ ch, c, r }); r++;
      }
      return out;
    };
    let placed = lay();
    for (let tries = 0; tries < 3; tries++) {
      const lastC = placed.at(-1)?.c ?? 0;
      if (lastC === 0 || placed.filter((p) => p.c === lastC && !VERT[p.ch]).length > 1) break;
      caps[lastC - 1] = (caps[lastC - 1] ?? rows) - 1; placed = lay();
    }
    for (const p of placed) {
      all.push({ ch: VERT[p.ch] ?? p.ch, raw: p.ch, col: col + p.c, row: p.r, start: flat.length, end: flat.length + 1, punct: !!VERT[p.ch], para: pi });
      flat += p.ch;
    }
    col += placed.at(-1)?.c ?? 0;
    colsUsed = col + 1;
  });
  const quote = (page.marks ?? []).find((k) => k.quote)?.quote;
  let firstCol = 0;
  const qa = quote ? flat.indexOf(quote) : -1;
  if (!page.focus && qa >= 0) { const qc = all.find((c) => c.end > qa).col; firstCol = Math.max(0, Math.min(qc - Math.round(cols * (page.anchorAt ?? 0.25)), colsUsed - cols)); }
  let shift = 0;
  const filler = [];
  if (page.focus) {
    // filler columns to the right (read first) and the left of the passage
    const want = Math.round(cols * (page.anchorAt ?? 0.3)), used = colsUsed;
    shift = Math.max(0, Math.min(want, cols - used));
    const r = rng(hashStr(page.head ?? "v"));
    for (let c = 0; c < cols; c++) {
      if (c >= shift && c < shift + used) continue;
      const lastBefore = c === shift - 1, startAfter = c === shift + used;
      const top = startAfter ? 2 : 0, len = lastBefore ? 3 + Math.floor(r() * (rows - 5)) : rows;
      let y = top; const segs = [];
      while (y < len) { const n = 2 + Math.floor(r() * 8); segs.push([y, Math.min(len, y + n)]); y += n + 1; }
      filler.push({ col: c, segs });
    }
  }
  const cells = [];
  for (const c of all) {
    const cc = c.col - firstCol + shift;
    const x = frame.x + frame.w - (cc + 0.5) * colW, y = frame.y + 18 + (c.row + 0.5) * pitchY;
    const off = cc < 0 || cc >= cols;
    cells.push({ ...c, x, y, off });
  }
  return { kind: "vertical", cells: cells.filter((c) => !c.off), allCells: cells, filler, flat, size, frame, cols, rows, pitchY, colW, block: { x0: frame.x - 14, y0: frame.y - 14, x1: frame.x + frame.w + 14, y1: frame.y + frame.h + 14 } };
}

function layoutPage(page, side) {
  if (!page) return null;
  if (page.kind === "contents") return layoutContentsPage(page, side);
  if (page.kind === "vertical") return layoutVerticalPage(page, side);
  if (page.kind === "cjk") return layoutCjkPage(page, side);
  if (page.kind === "title") return layoutTitlePage(page);
  if (page.kind === "filler") return layoutTextPage({ ...page, paras: [], focus: true, marks: [] }, side);
  if (page.kind === "blank" || page.kind === "colophon") return { kind: page.kind, lines: [], items: [], flat: (page.lines ?? []).map((l) => l.text).join("\n"), block: { x0: 150, y0: 300, x1: PW - 150, y1: PH - 200 } };
  return layoutTextPage(page, side);
}

// Where a quote sits on a laid-out page: one segment per line [x0, x1, baseline]. Segments carry
// `off` when the line is outside the page's visible rows.
function findSegments(L, quote, { all = false } = {}) {
  const flat = L.flat;
  let a = -1, b = -1;
  if (L.kind === "vertical" || L.kind === "cjk") { a = flat.indexOf(quote); b = a + quote.length; }
  else { const na = norm(flat).indexOf(norm(quote)); if (na >= 0) { a = mapNormIndex(flat, na); b = mapNormIndex(flat, na + norm(quote).length); } }
  if (a < 0) return null;
  if (L.kind === "vertical") return (all ? L.allCells : L.allCells).filter((c) => c.end > a && c.start < b);
  const segs = [];
  for (const line of L.all ?? L.lines) {
    if (line.greek) continue;
    let x0 = null, x1 = null, n = 0;
    for (const w of line.words) {
      if (w.end <= a || w.start >= b) continue;
      n++;
      let xa = w.x, xb = w.x + w.w;
      if (!line.cjk && !w.latin) {
        const font = fontStr(face, w.size, w.italic);
        const from = Math.max(0, a - w.start), to = Math.min(w.text.length, b - w.start);
        xa = w.x + (from ? measure(w.text.slice(0, from), font) : 0); xb = w.x + (to < w.text.length ? measure(w.text.slice(0, to), font) : w.w);
      }
      x0 = x0 === null ? xa : Math.min(x0, xa); x1 = x1 === null ? xb : Math.max(x1, xb);
    }
    if (x0 !== null) segs.push({ x0, x1, y: line.y, size: line.words[0].size, words: n, off: !!line.off, cjk: !!line.cjk });
  }
  return segs;
}

// ---------- paper ----------
const LR = S.layerRes ?? 2;
let tooth = null; const TS = 512;
function makeTooth() {
  const r = rng(77), g = (n) => { const v = new Float32Array(n * n); for (let i = 0; i < v.length; i++) v[i] = r(); return v; };
  const c1 = 64, c2 = 128, a = g(c1), b = g(c2), out = new Float32Array(TS * TS);
  const samp = (v, n, x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, at = (i, j) => v[((j % n + n) % n) * n + ((i % n + n) % n)]; const top = at(xi, yi) * (1 - fx) + at(xi + 1, yi) * fx, bot = at(xi, yi + 1) * (1 - fx) + at(xi + 1, yi + 1) * fx; return top * (1 - fy) + bot * fy; };
  for (let y = 0; y < TS; y++) for (let x = 0; x < TS; x++) out[y * TS + x] = clamp(0.45 * samp(a, c1, x * c1 / TS * 1.0, y * c1 / TS * 0.7) + 0.35 * samp(b, c2, x * c2 / TS, y * c2 / TS) + 0.2 * r());
  return out;
}
const toothAt = (x, y) => tooth[((y | 0) & (TS - 1)) * TS + ((x | 0) & (TS - 1))];

let grainPattern = null, deskPattern = null;
function makePatterns() {
  const r = rng(9), c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d"), d = g.createImageData(512, 512);
  for (let i = 0; i < d.data.length; i += 4) { const t = tooth[(i / 4) | 0]; const v = 128 + (t - 0.5) * 70 + (r() - 0.5) * 24; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  for (let n = 0; n < 260; n++) { const x = r() * 512, y = r() * 512, len = 6 + r() * 26, a = r() * Math.PI * 2; g.strokeStyle = r() < 0.6 ? "rgba(60,50,40,0.22)" : "rgba(255,255,255,0.35)"; g.lineWidth = 0.6 + r(); g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len / 2 + (r() - 0.5) * 8, y + Math.sin(a) * len / 2, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); }
  grainPattern = ctx.createPattern(c, "repeat");
  const dc = document.createElement("canvas"); dc.width = dc.height = 256;
  const dg = dc.getContext("2d"); dg.fillStyle = "#808080"; dg.fillRect(0, 0, 256, 256);
  if (P.deskTexture === "felt") {
    for (let n = 0; n < 5000; n++) { dg.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.04 + r() * 0.07})`; const x = r() * 256, y = r() * 256, a = r() * Math.PI; dg.fillRect(x, y, 1, 1); dg.save(); dg.translate(x, y); dg.rotate(a); dg.fillRect(0, 0, 3 + r() * 5, 0.6); dg.restore(); }
  } else if (P.deskTexture === "wood") {
    for (let y = 0; y < 256; y++) { const v = Math.sin(y * 0.21 + Math.sin(y * 0.031) * 4) * 0.5 + 0.5; dg.fillStyle = `rgba(0,0,0,${0.03 + v * 0.07})`; dg.fillRect(0, y, 256, 1); }
    for (let n = 0; n < 700; n++) { dg.fillStyle = `rgba(0,0,0,${r() * 0.06})`; dg.fillRect(r() * 256, r() * 256, 6 + r() * 30, 0.8); }
  } else {
    for (let y = 0; y < 256; y += 3) { dg.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.05 + r() * 0.09})`; dg.fillRect(0, y, 256, 1.4 + r()); }
    for (let x = 0; x < 256; x += 3) { dg.fillStyle = `rgba(${r() < 0.5 ? "0,0,0" : "255,255,255"},${0.04 + r() * 0.08})`; dg.fillRect(x, 0, 1.3 + r(), 256); }
    for (let n = 0; n < 900; n++) { dg.fillStyle = `rgba(0,0,0,${r() * 0.08})`; dg.fillRect(r() * 256, r() * 256, 1 + r() * 4, 1); }
  }
  deskPattern = ctx.createPattern(dc, "repeat");
}

// ---------- marks: preparation into timed dabs ----------
const PACE = 8.5; // ems of handwriting per second

function pencilPath(points, t0, t1, opts, out) {
  const lens = [0];
  for (let i = 1; i < points.length; i++) lens.push(lens[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const L = lens.at(-1) || 1, step = 0.45, n = Math.max(2, Math.ceil(L / step));
  if (L < 8) { opts = { ...opts, taper: false, pressure: 1 }; if (L < 2) { const p = points[0]; points = [[p[0] - 1.6, p[1], p[2]], [p[0] + 1.6, p[1] + 0.6, p[2]]]; lens[1] = 3.3; lens.length = 2; } }
  const wander = noise1(opts.seed ?? 1);
  let k = 1;
  for (let i = 0; i <= n; i++) {
    const d = (i / n) * L;
    while (k < lens.length - 1 && lens[k] < d) k++;
    const a = points[k - 1], b = points[k], r = (d - lens[k - 1]) / (lens[k] - lens[k - 1] || 1);
    const u = i / n;
    const attack = opts.taper === false ? 1 : clamp(u * L / (opts.attack ?? 10)) ** 0.6, lift = opts.taper === false ? 1 : clamp((1 - u) * L / (opts.lift ?? 24)) ** 0.8;
    const pressure = clamp((opts.pressure ?? 0.8) * (0.82 + 0.18 * wander(u * L / 60)) * (0.35 + 0.65 * attack) * (0.25 + 0.75 * lift), 0.05, 1);
    const w = (b[2] ?? opts.width ?? 3) * (0.75 + 0.25 * pressure);
    out.push({ t: t0 + (t1 - t0) * easeStroke(u, opts.flick), kind: "graphite", x: a[0] + (b[0] - a[0]) * r, y: a[1] + (b[1] - a[1]) * r, w, p: pressure, colour: opts.colour });
  }
}
const easeStroke = (u, flick) => flick ? 1 - (1 - u) ** 1.6 : u < 0.08 ? (u / 0.08) ** 2 * 0.08 : u;

function penPath(points, widths, t0, t1, colour, out) {
  const lens = [0];
  for (let i = 1; i < points.length; i++) lens.push(lens[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  const L = lens.at(-1) || 1;
  for (let i = 1; i < points.length; i++) out.push({ t: t0 + (t1 - t0) * (lens[i] / L), kind: "ink", x0: points[i - 1][0], y0: points[i - 1][1], x1: points[i][0], y1: points[i][1], w0: widths[i - 1], w1: widths[i], colour });
  if (points.length === 1) out.push({ t: t0, kind: "ink", x0: points[0][0], y0: points[0][1], x1: points[0][0] + 0.01, y1: points[0][1], w0: widths[0], w1: widths[0], colour });
}
// a mark in the chosen tool: graphite flakes for pencil, a smooth line for pen
function toolPath(tool, pts, t0, t1, opts, out) {
  if (tool === "pen") penPath(pts, pts.map((p, i) => (opts.width ?? 2.6) * 0.8 * (0.85 + 0.15 * Math.sin(i / pts.length * Math.PI))), t0, t1, opts.colour, out);
  else pencilPath(pts, t0, t1, opts, out);
}

function underlinePoints(seg, r, wavy = false) {
  const y = seg.y + seg.size * (seg.cjk ? 0.32 : 0.2), x0 = seg.x0 - 4 - r() * 6, x1 = seg.x1 + 4 + r() * 10;
  const climb = -(1 + r() * 3), bow = (r() - 0.3) * 3, pts = [];
  const N = Math.max(8, Math.round((x1 - x0) / (wavy ? 4 : 14)));
  for (let i = 0; i <= N; i++) { const u = i / N, x = x0 + (x1 - x0) * u; pts.push([x, y + climb * u + bow * Math.sin(u * Math.PI) + (r() - 0.5) * 0.5 + (wavy ? Math.sin((x - x0) / seg.size * Math.PI * 2.2) * seg.size * 0.07 : 0)]); }
  return pts;
}

const boxes = new Map(); // page key -> placed note/tab/card boxes, for collision avoidance
function prepareMarks(spreadIndex, side, page, L, key) {
  const dabs = [], bands = [], extra = [], geo = [];
  boxes.set(key, []);
  // tabs and cards first: notes are placed around them
  for (const m of page.marks ?? []) if (m.type === "tab") { const box = side === "left" ? { x0: -(m.out ?? 50), x1: m.over ?? 70 } : { x0: PW - (m.over ?? 70), x1: PW + (m.out ?? 50) }; boxes.get(key).push({ ...box, y0: m.y, y1: m.y + (m.h ?? 58), kind: "tab", id: m.id }); }
  for (const [mi, m] of (page.marks ?? []).entries()) {
    const r = rng(hashStr(`${spreadIndex}${side}${mi}${m.type}${m.quote ?? m.text ?? ""}`));
    const tool = m.tool ?? S.tool ?? "pencil";
    const colour = m.colour ?? (tool === "pen" ? P.pen : P.mark);
    const g = { id: m.id ?? `${key}-${mi}`, type: m.type, passage: m.passage ?? null };
    geo.push(g);
    const t0 = m.t0 ?? 0;
    if (m.quote && m.type !== "note") {
      const segs = findSegments(L, m.quote);
      if (!segs || !segs.length) { g.found = false; continue; }
      g.found = true;
      if (L.kind === "vertical") {
        g.cells = segs.length; g.off = segs.some((c) => c.off);
        g.box = bbox(segs.filter((c) => !c.off).map((c) => ({ x0: c.x - L.colW / 2, x1: c.x + L.colW / 2, y0: c.y - L.pitchY / 2, y1: c.y + L.pitchY / 2 })));
        g.lastCol = segs.filter((c) => !c.punct && c.col === segs.at(-1).col).length;
      } else {
        g.segs = segs.map(({ x0, x1, y, size, words, off }) => ({ x0, x1, y, size, words, off }));
        g.off = segs.some((s) => s.off);
        g.box = bbox(segs.filter((s) => !s.off).map((s) => ({ x0: s.x0, x1: s.x1, y0: s.y - s.size * 0.8, y1: s.y + s.size * 0.3 })));
      }
      const vis = L.kind === "vertical" ? segs.filter((c) => !c.off) : segs.filter((s) => !s.off);
      if (!vis.length) continue;
      if (m.type === "underline" || m.type === "highlight" || m.type === "wavy") {
        const total = vis.reduce((s, q) => s + (q.x1 - q.x0), 0);
        let t = t0;
        const dur = (m.t1 ?? t0 + total / 420) - t0;
        vis.forEach((q, gi) => {
          const d = dur * (q.x1 - q.x0) / total * 0.92, gap = dur * 0.08 / Math.max(1, vis.length - 1);
          if (m.type === "highlight") bands.push({ x0: q.x0 - 5 - r() * 4, x1: q.x1 + 3 + r() * 6, y: q.y, size: q.size, cjk: q.cjk, t0: t, t1: t + d, seed: mi * 97 + gi, colour: m.colour ?? P.highlight, tilt: (r() - 0.5) * 2.2 });
          else toolPath(tool, underlinePoints(q, r, m.type === "wavy"), t, t + d, { seed: mi * 31 + gi, width: m.width ?? 3.2, pressure: m.pressure ?? 0.85, colour }, dabs);
          t += d + gap;
        });
        g.natural = total / 420;
      } else if (m.type === "bracket") {
        const top = vis[0].y - vis[0].size * 0.85, bot = vis.at(-1).y + vis.at(-1).size * 0.3;
        const leftSide = (m.side ?? "outer") === "outer" ? side === "left" : side !== "left";
        const x = leftSide ? L.x0 - 30 : L.x0 + L.width + 30, hook = leftSide ? 14 : -14;
        const pts = [[x + hook, top - 2], [x + 2 * Math.sign(hook) * 0.1, top + 6]];
        for (let i = 1; i <= 10; i++) pts.push([x + (r() - 0.5) * 1.5 + Math.sin(i / 10 * Math.PI) * -1.5, top + 6 + (bot - top - 12) * i / 10]);
        pts.push([x + hook, bot + 2]);
        toolPath(tool, pts, t0, m.t1 ?? t0 + 0.6, { seed: mi + 5, width: 3.4, pressure: 0.9, colour }, dabs);
        g.markBox = { x0: Math.min(x, x + hook) - 4, x1: Math.max(x, x + hook) + 4, y0: top - 4, y1: bot + 4 };
        boxes.get(key).push({ ...g.markBox, kind: "bracket", id: g.id });
        g.natural = 0.6;
      } else if (m.type === "circle") {
        const q = vis[0];
        const cx = (q.x0 + q.x1) / 2, cy = q.y - q.size * 0.3, rx = (q.x1 - q.x0) / 2 + 14, ry = q.size * 0.75;
        const pts = [], a0 = -2.4 + r() * 0.3, turns = 1.12;
        for (let i = 0; i <= 64; i++) { const a = a0 + (i / 64) * Math.PI * 2 * turns, k = 1 + (i / 64) * 0.06; pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k - (i / 64) * 3]); }
        toolPath(tool, pts, t0, m.t1 ?? t0 + 0.7, { seed: mi + 9, width: 3, pressure: 0.85, colour, flick: true }, dabs);
        g.natural = 0.7;
      } else if (m.type === "tick") {
        const q = vis[0], x = (m.x ?? L.x0 - 10), y = q.y - q.size * 0.3, s = m.size ?? 30;
        toolPath(tool, [[x - s * 0.5, y - s * 0.05], [x - s * 0.15, y + s * 0.35], [x + s * 0.65, y - s * 0.6]], t0, m.t1 ?? t0 + 0.3, { seed: mi + 3, width: 3.6, pressure: 0.95, colour, flick: true, attack: 3, lift: 10 }, dabs);
        g.natural = 0.3;
      } else if (m.type === "dots") {
        const per = ((m.t1 ?? t0 + vis.length * 0.12) - t0) / vis.length;
        vis.forEach((c, i) => {
          if (c.punct) return;
          const cx = c.x + L.colW * 0.36, cy = c.y + (r() - 0.5) * 3, rr = L.size * (0.12 + r() * 0.02), pts = [];
          for (let j = 0; j <= 14; j++) { const a = -2 + (j / 14) * Math.PI * 2.15; pts.push([cx + Math.cos(a) * rr * (1 + j / 60), cy + Math.sin(a) * rr]); }
          penPath(pts, pts.map((_, j) => 2.2 + Math.sin(j / 14 * Math.PI) * 1.4), t0 + i * per, t0 + i * per + per * 0.8, colour, dabs);
        });
        g.natural = vis.length * 0.12;
      } else if (m.type === "sideline") {
        const cols = new Map(); for (const c of vis) { if (!cols.has(c.x)) cols.set(c.x, []); cols.get(c.x).push(c); }
        let t = t0; const per = ((m.t1 ?? t0 + vis.length * 0.05) - t0) / vis.length;
        for (const [x, cs] of cols) {
          const y0 = cs[0].y - L.pitchY * 0.5, y1 = cs.at(-1).y + L.pitchY * 0.5, pts = [];
          for (let y = y0; y <= y1; y += 3) pts.push([x + L.colW * 0.4 + Math.sin((y - y0) / 9) * 4, y]);
          penPath(pts, pts.map(() => 2.4), t, t + per * cs.length, colour, dabs); t += per * cs.length;
        }
        g.natural = vis.length * 0.05;
      }
    } else if (m.type === "arrow") {
      const [a, b] = [m.from, m.to];
      const mid = [(a[0] + b[0]) / 2 + (m.bend ?? 30), (a[1] + b[1]) / 2 - (m.bend ?? 30) * 0.4], pts = [];
      for (let i = 0; i <= 24; i++) { const u = i / 24; pts.push([(1 - u) ** 2 * a[0] + 2 * (1 - u) * u * mid[0] + u * u * b[0], (1 - u) ** 2 * a[1] + 2 * (1 - u) * u * mid[1] + u * u * b[1]]); }
      const t1 = m.t1 ?? t0 + 0.5;
      toolPath(tool, pts, t0, t1 - 0.25, { seed: mi + 11, width: 2.8, pressure: 0.8, colour }, dabs);
      const ang = Math.atan2(b[1] - pts[21][1], b[0] - pts[21][0]), hl = 18;
      toolPath(tool, [[b[0] - Math.cos(ang - 0.5) * hl, b[1] - Math.sin(ang - 0.5) * hl], b, [b[0] - Math.cos(ang + 0.5) * hl, b[1] - Math.sin(ang + 0.5) * hl]], t1 - 0.2, t1, { seed: mi + 12, width: 2.8, pressure: 0.85, colour, attack: 3, lift: 6 }, dabs);
      g.natural = 0.5;
    } else if (m.type === "note") {
      writeNote(m, mi, colour, dabs, L, side, key, g, tool);
    } else if (m.type === "tab") {
      extra.push({ kind: "tab", ...m });
    } else if (m.type === "card") {
      extra.push({ kind: "card", ...m });
      g.box = { x0: m.x - 10, y0: m.y - 10, x1: m.x + (m.w ?? 560) + 20, y1: m.y + (m.h ?? 820) + 20 };
      boxes.get(key).push({ ...g.box, kind: "card", id: g.id });
    } else if (m.type === "signature") {
      writeNote({ ...m, text: m.text }, mi, colour, dabs, L, side, key, g, tool);
    }
  }
  dabs.sort((a, b) => a.t - b.t);
  return { dabs, bands, extra, geo };
}
const bbox = (bs) => bs.length ? { x0: Math.min(...bs.map((b) => b.x0)), y0: Math.min(...bs.map((b) => b.y0)), x1: Math.max(...bs.map((b) => b.x1)), y1: Math.max(...bs.map((b) => b.y1)) } : null;
const hit = (a, b, pad = 0) => a && b && a.x0 < b.x1 + pad && b.x0 < a.x1 + pad && a.y0 < b.y1 + pad && b.y0 < a.y1 + pad;

// Handwriting: each glyph's strokes from the hand's stroke data, wrapped to the note's width.
const HAND_MAP = { "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-", "…": "...", "×": "x" };
function glyphsFor(hand, ch, handName) {
  if (hand[ch]) return [{ g: hand[ch], ch }];
  if (handName !== "lxgw-wenkai" && HAND_MAP[ch]) return [...HAND_MAP[ch]].map((c) => ({ g: hand[c], ch: c, stretch: ch === "—" ? 2 : 1 }));
  const d = ch.normalize("NFD");
  if (d.length > 1 && hand[d[0]]) return [{ g: hand[d[0]], ch: d[0], accent: d.codePointAt(1).toString(16).toUpperCase().padStart(4, "0") }];
  return [{ g: null, ch }];
}
function writeNote(m, mi, colour, dabs, L, side, key, geo, tool) {
  const handName = m.hand ?? S.hand ?? "caveat", hand = strokes[handName], size = m.size ?? (handName === "lxgw-wenkai" ? 46 : 46), k = size / 1000, vertical = !!m.vertical;
  const r = rng(hashStr(m.text) + mi);
  const rot = ((m.rotate ?? -2) * Math.PI) / 180, cos = Math.cos(rot), sin = Math.sin(rot);
  const missing = new Set();
  // 1. where it may go
  let ox = m.x, oy = m.y, maxW = m.w, place = m.place ?? "margin";
  const textual = L.kind === "text" || L.kind === "cjk";
  const anchorSeg = m.anchor && L.kind !== "vertical" ? (findSegments(L, m.anchor) ?? []).find((s) => !s.off) : null;
  if (textual && ox === undefined) {
    if (place === "foot") { ox = L.x0; oy = (L.lines.at(-1)?.y ?? L.block.y1) + 70; maxW = maxW ?? L.width; }
    else if (place === "head") { ox = L.x0; oy = 40; maxW = maxW ?? L.width; }
    else {
      const gap = 44, x0 = side === "right" ? L.x0 + L.width + gap : 36, x1 = side === "right" ? PW - 36 : L.x0 - gap;
      ox = x0; maxW = maxW ?? (x1 - x0);
      oy = (anchorSeg ? anchorSeg.y - anchorSeg.size * 0.75 : L.block.y0) + (m.dy ?? 0);
    }
  } else if (L.kind === "vertical" && ox === undefined) {
    // 眉批: written down from the head margin, in columns from the quote's column leftwards
    const cells = (findSegments(L, m.anchor ?? m.quote ?? "") ?? []).filter((c) => !c.off);
    ox = (cells[0]?.x ?? L.frame.x + L.frame.w - L.colW / 2) + size * 0.5; oy = 40; m.h = m.h ?? L.frame.y - 80;
  }
  if (L.kind === "contents" && m.anchorEntry != null && L.lines[m.anchorEntry]) { ox = m.x ?? L.x0 + L.width + 26; oy = L.lines[m.anchorEntry].y - 70 + (m.dy ?? 0); maxW = maxW ?? PW - ox - 30; }
  ox = ox ?? 0; oy = oy ?? 0; maxW = maxW ?? 240;
  // 2. set the characters
  const pitch = m.pitch ?? size * (vertical ? 1.3 : 0.98);
  const placed = []; let cx = 0, cy = 0;
  if (vertical) {
    for (const ch of m.text) { if (ch === "\n") { cx -= pitch; cy = 0; continue; } placed.push({ ...glyphsFor(hand, ch, handName)[0], ch, x: cx - size / 2, y: cy + size * 0.88, s: 1 + (r() - 0.5) * 0.08 }); cy += size * 1.02; if (cy + size * 1.02 > (m.h ?? 400)) { cx -= pitch; cy = 0; } }
  } else {
    const cjkNote = handName === "lxgw-wenkai";
    const tokens = cjkNote ? [...m.text].map((c) => (c === " " ? null : c)).filter((c) => c !== null) : m.text.split(/ +/);
    for (const [wi, w] of tokens.entries()) {
      const parts = w.split("\n");
      parts.forEach((part, pi) => {
        if (pi > 0) { cx = 0; cy += pitch; }
        const gl = [...part].flatMap((ch) => glyphsFor(hand, ch, handName));
        const ww = gl.reduce((s, q) => s + (q.g?.w ?? 400) * k * (q.stretch ?? 1), 0);
        if (cx > 0 && cx + ww > maxW && !(cjkNote && NO_START.includes(part))) { cx = 0; cy += pitch; }
        for (const q of gl) { placed.push({ ...q, x: cx, y: cy, s: 1 + (r() - 0.5) * 0.06, dy: (r() - 0.5) * size * 0.04 }); cx += (q.g?.w ?? 400) * k * (q.stretch ?? 1) * (0.96 + r() * 0.06); }
        if (!cjkNote && (wi < tokens.length - 1 || pi < parts.length - 1)) cx += size * 0.26;
      });
    }
  }
  // 3. its box; step around other notes, tabs and the card on this page
  const local = bbox(placed.map((p) => vertical ? { x0: p.x, x1: p.x + size, y0: p.y - size * 0.9, y1: p.y + size * 0.2 } : { x0: p.x, x1: p.x + (p.g?.w ?? 400) * k * (p.stretch ?? 1), y0: p.y - size * 0.72, y1: p.y + size * 0.3 })) ?? { x0: 0, y0: 0, x1: 1, y1: 1 };
  const boxAt = (X, Y) => ({ x0: X + local.x0 - 6, x1: X + local.x1 + 6, y0: Y + local.y0 - 6, y1: Y + local.y1 + 6 });
  if (m.x === undefined && textual && place === "margin") {
    const others = boxes.get(key) ?? [];
    for (let tries = 0; tries < 40; tries++) {
      const b = boxAt(ox, oy), clash = others.find((o) => o.kind !== "bracket" && hit(o, b, 10));
      if (!clash) break;
      oy = clash.y1 + 16 - local.y0;
    }
    if (boxAt(ox, oy).y1 > PH - 30) oy = Math.max(30 - local.y0, PH - 30 - local.y1);
  }
  const box = boxAt(ox, oy);
  boxes.get(key)?.push({ ...box, kind: "note", id: geo.id });
  geo.box = box; geo.note = true; geo.place = place; geo.text = m.text;
  // 4. strokes, timed
  const local2 = [];
  let clock = 0;
  const pace = m.pace ?? PACE, ink = tool === "pen" || handName === "lxgw-wenkai";
  for (const p of placed) {
    const gph = p.g;
    if (!gph) { if (p.ch.trim()) missing.add(p.ch); clock += 0.12; continue; }
    const hr = rng(Math.round(p.x * 131 + p.y * 977) ^ p.ch.codePointAt(0));
    const sts = gph.s.map((st) => st.p);
    if (p.accent) { const top = Math.min(...gph.s.flatMap((st) => st.p.map((q) => q[1]))), wt = gph.s[0]?.p[0]?.[2] ?? 60; sts.push(...markStrokes(p.accent, (gph.w ?? 400) / 2, top, wt)); }
    for (const stp of sts) {
      let pts = stp.map((q) => {
        const lx = p.x + q[0] * k * p.s * (p.stretch ?? 1), ly = p.y + (p.dy ?? 0) + q[1] * k * p.s;
        return [ox + lx * cos - ly * sin, oy + lx * sin + ly * cos, q[2] * k];
      });
      if (handName === "lxgw-wenkai") pts = handStroke(pts, hr, size * 1.6);
      pts = smooth(pts, 3);
      const lens = [0]; for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      const dur = Math.max(0.04, lens.at(-1) / (size * pace));
      local2.push({ pts, lens, a: clock, b: clock + dur });
      clock += dur + 0.03;
    }
    clock += 0.02;
  }
  geo.natural = clock; geo.missing = [...missing];
  const t0 = m.t0 ?? 0, scale = m.t1 != null && clock > 0 ? (m.t1 - t0) / clock : 1;
  for (const s of local2) {
    const a = t0 + s.a * scale, b = t0 + s.b * scale;
    if (ink) {
      const widths = strokeWidths(s.pts, s.lens, { clip: false, nib: 0.55, han: handName === "lxgw-wenkai", size }).map((w) => w * (handName === "lxgw-wenkai" ? 1 : 0.9));
      penPath(s.pts, widths, a, b, colour, dabs);
    } else {
      pencilPath(s.pts.map((q) => [q[0], q[1], Math.max(3, q[2] * 0.85)]), a, b, { seed: Math.round(s.pts[0][0] * 7 + s.pts[0][1]), pressure: m.pressure ?? 0.95, colour, attack: 2, lift: 4 }, dabs);
    }
  }
}

// ---------- mark layers ----------
const layers = new Map();
function layerFor(key) {
  if (!layers.has(key)) { const c = document.createElement("canvas"); c.width = Math.round(PW * LR); c.height = Math.round(PH * LR); layers.set(key, { canvas: c, ctx: c.getContext("2d"), drawn: 0, last: -1 }); }
  return layers.get(key);
}
function drawDab(g, d, r) {
  if (d.kind === "graphite") {
    const px = d.x * LR, py = d.y * LR, w = d.w * LR, n = Math.ceil(w * 2.2);
    g.fillStyle = d.colour;
    for (let i = 0; i < n; i++) {
      const ox = (r() - 0.5) * w * 0.9, oy = (r() - 0.5) * w, x = px + ox, y = py + oy;
      const edge = 1 - Math.abs(oy) / (w * 0.5);
      const t = toothAt(x, y), keep = d.p * (0.4 + 0.85 * t) * (0.6 + 0.4 * edge);
      if (r() > keep) continue;
      g.globalAlpha = 0.5 + 0.48 * d.p * t;
      g.fillRect(x, y, 1.25, 1.25);
    }
    g.globalAlpha = 1;
  } else if (d.kind === "ink") {
    g.strokeStyle = d.colour; g.lineCap = "round"; g.lineJoin = "round"; g.globalAlpha = 0.9;
    g.lineWidth = ((d.w0 + d.w1) / 2) * LR;
    g.beginPath(); g.moveTo(d.x0 * LR, d.y0 * LR); g.lineTo(d.x1 * LR, d.y1 * LR); g.stroke();
    g.globalAlpha = 1;
  }
}
function updateLayer(key, dabs, T) {
  const L = layerFor(key);
  if (T < L.last) { L.ctx.clearRect(0, 0, L.canvas.width, L.canvas.height); L.drawn = 0; }
  L.last = T;
  while (L.drawn < dabs.length && dabs[L.drawn].t <= T) { drawDab(L.ctx, dabs[L.drawn], rng(L.drawn * 2654435761 + 17)); L.drawn++; }
  return L.canvas;
}

// ---------- highlighter ----------
function drawBand(g, b, T) {
  const u = clamp((T - b.t0) / (b.t1 - b.t0));
  if (u <= 0) return;
  const r = rng(b.seed), top = b.y - b.size * (b.cjk ? 0.86 : 0.74), bot = b.y + b.size * (b.cjk ? 0.3 : 0.24), h = bot - top;
  const xHead = b.x0 + (b.x1 - b.x0) * easeStroke(u), slant = h * 0.35;
  const tilt = (x) => (x - b.x0) * b.tilt / 400;
  const wob = noise1(b.seed), edge = noise1(b.seed + 1);
  g.save();
  g.globalCompositeOperation = "multiply";
  const N = 22;
  for (let i = 0; i < N; i++) {
    const v = i / (N - 1), y0 = top + v * h;
    const edgeBoost = v < 0.12 || v > 0.88 ? 0.12 : 0;
    g.fillStyle = rgba(b.colour, 0.42 + edgeBoost + (r() - 0.5) * 0.06);
    g.beginPath();
    const xs = b.x0 + slant * (1 - v), xe = xHead + (u >= 1 ? slant * (1 - v) - slant * 0.5 : 0);
    const steps = Math.max(2, Math.round((xe - xs) / 12));
    for (let s = 0; s <= steps; s++) { const x = xs + (xe - xs) * s / steps; const y = y0 + tilt(x) + wob(x / 40) * 1.2 + (i === 0 ? edge(x / 9) * 0.9 : 0); s === 0 ? g.moveTo(x, y) : g.lineTo(x, y); }
    for (let s = steps; s >= 0; s--) { const x = xs + (xe - xs) * s / steps; const y = y0 + h / (N - 1) + 0.6 + tilt(x) + wob(x / 40) * 1.2 + (i === N - 1 ? edge(x / 9 + 50) * 0.9 : 0); g.lineTo(x, y); }
    g.closePath(); g.globalAlpha = 0.55; g.fill();
  }
  g.globalAlpha = 0.5;
  g.fillStyle = rgba(b.colour, 0.35);
  g.beginPath(); g.moveTo(b.x0 + slant, top + tilt(b.x0)); g.lineTo(b.x0 + slant + 5, top + tilt(b.x0)); g.lineTo(b.x0 + 5, bot + tilt(b.x0)); g.lineTo(b.x0, bot + tilt(b.x0)); g.fill();
  if (u >= 1) { const xe = xHead; g.beginPath(); g.moveTo(xe + slant * 0.5 - 4, top + tilt(xe)); g.lineTo(xe + slant * 0.5, top + tilt(xe)); g.lineTo(xe - slant * 0.5, bot + tilt(xe)); g.lineTo(xe - slant * 0.5 - 4, bot + tilt(xe)); g.fill(); }
  g.restore();
}

// ---------- drawing a page ----------
function drawPaper(g, w = PW, h = PH) {
  g.fillStyle = P.paper; g.fillRect(0, 0, w, h);
  g.save(); g.globalCompositeOperation = "overlay"; g.globalAlpha = 0.16;
  grainPattern.setTransform(new DOMMatrix().scale(0.5)); g.fillStyle = grainPattern; g.fillRect(0, 0, w, h); g.restore();
}
function spaced(g, text, x, y, spacing, align = "center") {
  g.letterSpacing = `${spacing}px`;
  const w = g.measureText(text).width - spacing;
  g.textAlign = "left";
  g.fillText(text, align === "center" ? x - w / 2 : align === "right" ? x - w : x, y);
  g.letterSpacing = "0px";
}
function drawGreek(g, line, res) {
  // soft, light word shapes, as type looks far out of focus: no letters at all
  const s = line.size, r = rng(Math.round(line.y * 7 + (line.greek[0]?.x ?? 0)));
  g.save(); g.filter = `blur(${Math.max(0.8, s * 0.15 * res)}px)`;
  const a = P.filler ?? 0.09;
  for (const w of line.greek) {
    if (w.cjk) { for (let x = w.x; x < w.x + w.w - s * 0.5; x += s) { g.fillStyle = rgba(P.ink, a * (0.75 + r() * 0.5)); g.fillRect(x + s * 0.1, line.y - s * 0.74, s * 0.8, s * 0.8); } continue; }
    // a word: an x-height band with a few ascender and descender bumps
    g.fillStyle = rgba(P.ink, a + (r() - 0.5) * 0.025);
    g.fillRect(w.x, line.y - s * 0.4, w.w, s * 0.4);
    const bumps = Math.round(w.w / s * 1.2 * r());
    for (let i = 0; i < bumps; i++) { const bx = w.x + r() * (w.w - s * 0.12); const up = r() < 0.7; g.fillRect(bx, up ? line.y - s * 0.66 : line.y, s * 0.11, s * 0.24); }
  }
  g.restore();
}
function romanYear(y) { const n = Number(y); if (!Number.isFinite(n) || n <= 0) return String(y ?? ""); const T = [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]]; let v = n, o = ""; for (const [k, s] of T) while (v >= k) { o += s; v -= k; } return o; }

function drawType(g, page, L, side, res) {
  g.fillStyle = P.ink; g.textBaseline = "alphabetic"; g.textAlign = "left";
  if (L.kind === "text" || L.kind === "cjk") {
    for (const line of L.lines) {
      if (line.greek) { drawGreek(g, line, res); continue; }
      g.fillStyle = P.ink;
      for (const w of line.words) {
        if (L.kind === "cjk") { if (w.latin) { g.font = fontStr(FACES.garamond, w.size * 1.05); g.fillText(w.text, w.x + w.size * 0.12, line.y); } else { g.font = song(w.size); g.fillText(w.text, w.x, line.y); } }
        else { g.font = fontStr(face, w.size, w.italic); g.fillText(w.text, w.x, line.y); }
      }
    }
    for (const it of L.items) {
      if (it.kind === "zchap" || it.kind === "zchapa") { g.font = song(it.size); g.fillStyle = it.kind === "zchapa" ? rgba(P.ink, 0.78) : P.ink; g.textAlign = "center"; g.fillText(it.text, it.x, it.y); g.textAlign = "left"; continue; }
      g.font = it.font; g.fontVariantCaps = it.caps ? "all-small-caps" : "normal"; g.fillStyle = P.ink;
      if (it.fit) { const w = g.measureText(it.text).width; if (w > it.fit) g.font = it.font.replace(/([\d.]+)px/, (_, n) => `${(Number(n) * it.fit / w).toFixed(1)}px`); }
      spaced(g, it.text, it.x, it.y, it.spacing ?? 0, "center");
    }
    g.fontVariantCaps = "normal";
    const headY = (L.m?.top ?? 196) - 66;
    if (page.head && !page.chapter) {
      if (L.kind === "cjk") { g.font = song(24); g.fillStyle = rgba(P.ink, 0.8); g.textAlign = "center"; g.fillText(page.head, L.x0 + L.width / 2, headY); g.textAlign = "left"; }
      else { g.font = fontStr(latin, 25); g.fontVariantCaps = "all-small-caps"; g.fillStyle = rgba(P.ink, 0.86); spaced(g, page.head, L.x0 + L.width / 2, headY, 4.5); g.fontVariantCaps = "normal"; }
      g.font = fontStr(latin, 27); g.fillStyle = rgba(P.ink, 0.86);
      const fo = String(page.folio ?? ""); g.fillText(fo, side === "left" ? L.x0 : L.x0 + L.width - g.measureText(fo).width, headY);
    } else if (page.folio) {
      g.font = fontStr(latin, 26); g.fillStyle = rgba(P.ink, 0.86); g.textAlign = "center"; g.fillText(String(page.folio), L.x0 + L.width / 2, PH - L.m.bottom + 96); g.textAlign = "left";
    }
  } else if (L.kind === "title") {
    g.textAlign = "center"; g.fillStyle = P.ink;
    if (S.face === "song" && S.setting === "vertical") {
      // a title label (题签): the title down a ruled slip, the author beside it
      const t = [...page.title], fs = Math.min(110, 900 / t.length), h = t.length * fs * 1.12 + 90, x = PW / 2 + 40, y = 330;
      g.strokeStyle = rgba(P.ink, 0.8); g.lineWidth = 3; g.strokeRect(x - fs * 0.85, y, fs * 1.7, h); g.lineWidth = 1.2; g.strokeRect(x - fs * 0.85 + 8, y + 8, fs * 1.7 - 16, h - 16);
      g.font = song(fs); g.textBaseline = "middle"; t.forEach((c, i) => g.fillText(VERT[c] ?? c, x, y + 45 + (i + 0.5) * fs * 1.12));
      g.font = song(40); g.fillStyle = rgba(P.ink, 0.85); [...(page.author ?? "")].forEach((c, i) => g.fillText(c, x - fs * 1.6, y + 80 + i * 50));
      if (page.subtitle) { g.font = song(30); [...page.subtitle].forEach((c, i) => g.fillText(VERT[c] ?? c, x - fs * 2.4, y + 80 + i * 38)); }
      g.textBaseline = "alphabetic";
    } else if (S.face === "song") {
      g.font = song(Math.min(104, 800 / [...page.title].length)); g.fillText(page.title, PW / 2, 640);
      if (page.subtitle) { g.font = song(36); g.fillStyle = rgba(P.ink, 0.8); g.fillText(page.subtitle, PW / 2, 730); }
      g.fillStyle = P.ink; g.font = song(40); g.fillText(page.author ?? "", PW / 2, 900);
      if (page.translator) { g.font = song(30); g.fillText(page.translator, PW / 2, 960); }
    } else {
      g.font = fontStr(latin, 30); g.fontVariantCaps = "all-small-caps"; spaced(g, page.kicker ?? "", PW / 2, 470, 7);
      g.fontVariantCaps = "normal"; g.textAlign = "center";
      let ts = 132; g.font = fontStr(latin, ts); while (g.measureText(page.title).width > 760 && ts > 60) { ts -= 4; g.font = fontStr(latin, ts); }
      g.fillText(page.title, PW / 2, 640);
      if (page.subtitle) { g.font = fontStr(latin, 46, true); g.fillStyle = rgba(P.ink, 0.86); g.fillText(page.subtitle, PW / 2, 730); }
      g.strokeStyle = rgba(P.ink, 0.55); g.lineWidth = 1.5; g.beginPath(); g.moveTo(PW / 2 - 50, 800); g.lineTo(PW / 2 + 50, 800); g.stroke();
      g.fillStyle = P.ink; g.font = fontStr(latin, 36); g.fontVariantCaps = "all-small-caps"; spaced(g, `by ${page.author ?? ""}`.trim(), PW / 2, 880, 5);
      if (page.translator) { g.fontVariantCaps = "normal"; g.font = fontStr(latin, 32, true); g.textAlign = "center"; g.fillText(page.translator, PW / 2, 936); }
      g.fontVariantCaps = "all-small-caps"; g.font = fontStr(latin, 30); if (page.year) spaced(g, romanYear(page.year), PW / 2, PH - 300, 8);
      g.fontVariantCaps = "normal";
    }
    g.textAlign = "left";
  } else if (L.kind === "contents") {
    const cf = L.cface;
    for (const it of L.items) { g.font = it.font; g.fontVariantCaps = it.caps ? "all-small-caps" : "normal"; spaced(g, it.text, it.x, it.y, it.spacing ?? 0, "left"); }
    g.fontVariantCaps = "normal";
    const right = L.x0 + L.width;
    for (const line of L.lines) {
      const w = line.words[0], aSize = Math.max(22, w.size * 0.66);
      g.font = fontStr(cf, aSize); g.fillStyle = rgba(P.ink, 0.7); g.fontVariantCaps = "all-small-caps";
      g.fillText(line.num, L.x0, line.y); g.fontVariantCaps = "normal";
      g.fillStyle = P.ink; g.font = fontStr(cf, w.size); g.fillText(w.text, w.x, line.y);
      g.font = fontStr(cf, aSize, true); g.fillStyle = rgba(P.ink, 0.78); g.fillText(line.author, w.x, line.y + w.size * 0.9);
      g.font = fontStr(cf, aSize * 1.06); g.fontVariantCaps = "all-small-caps"; g.letterSpacing = "2px";
      const fw = g.measureText(line.folio).width; g.fillStyle = P.ink; g.fillText(line.folio, right - fw, line.y); g.letterSpacing = "0px"; g.fontVariantCaps = "normal";
      g.fillStyle = rgba(P.ink, 0.45);
      for (let x = w.x + w.w + 18; x < right - fw - 16; x += 15) { g.beginPath(); g.arc(x, line.y - 4, 1.7, 0, Math.PI * 2); g.fill(); }
    }
  } else if (L.kind === "vertical") {
    const f = L.frame;
    g.strokeStyle = rgba(P.ink, 0.75); g.lineWidth = 4; g.strokeRect(f.x - 14, f.y - 14, f.w + 28, f.h + 28);
    g.lineWidth = 1.4; g.strokeRect(f.x - 4, f.y - 4, f.w + 8, f.h + 8);
    g.strokeStyle = rgba(P.ink, 0.28); g.lineWidth = 1.2;
    for (let c = 1; c < L.cols; c++) { const x = f.x + c * L.colW; g.beginPath(); g.moveTo(x, f.y - 4); g.lineTo(x, f.y + f.h + 4); g.stroke(); }
    // filler columns: soft vertical strokes
    g.save(); g.filter = `blur(${Math.max(0.8, L.size * 0.12 * res)}px)`;
    for (const fc of L.filler) {
      const x = f.x + f.w - (fc.col + 0.5) * L.colW;
      for (const [a, b] of fc.segs) { g.fillStyle = rgba(P.ink, P.filler ?? 0.09); g.beginPath(); g.roundRect(x - L.size * 0.31, f.y + 18 + a * L.pitchY + L.size * 0.12, L.size * 0.62, (b - a) * L.pitchY - L.size * 0.24, L.size * 0.25); g.fill(); }
    }
    g.restore();
    g.fillStyle = P.ink; g.font = song(L.size); g.textAlign = "center"; g.textBaseline = "middle";
    for (const c of L.cells) g.fillText(c.ch, c.x, c.y + (c.punct ? 0 : 2));
    g.font = song(26); g.fillStyle = rgba(P.ink, 0.8);
    const hx = side === "left" ? f.x - 70 : f.x + f.w + 70; let hy = f.y + 20;
    for (const ch of page.head ?? "") { g.fillText(VERT[ch] ?? ch, hx, hy); hy += 32; }
    g.fillText(String(page.folio ?? ""), hx, f.y + f.h - 10);
    g.textBaseline = "alphabetic"; g.textAlign = "left";
  } else if (L.kind === "colophon") {
    g.textAlign = "center"; g.fillStyle = P.ink;
    let y = page.y ?? 640;
    for (const ln of page.lines) {
      if (ln.zh) g.font = song(ln.size ?? 32); else { g.font = fontStr(latin, ln.size ?? 32, ln.italic); g.fontVariantCaps = ln.caps ? "all-small-caps" : "normal"; }
      let fs = ln.size ?? 32; while (g.measureText(ln.text).width > PW - 300 && fs > 18) { fs -= 2; g.font = ln.zh ? song(fs) : fontStr(latin, fs, ln.italic); }
      g.fillStyle = ln.dim ? rgba(P.ink, 0.8) : P.ink;
      spaced(g, ln.text, PW / 2, y, ln.spacing ?? 0, "center"); y += ln.gap ?? 52;
    }
    g.fontVariantCaps = "normal";
    const ry = (page.y ?? 640) - 110;
    g.strokeStyle = rgba(P.ink, 0.6); g.lineWidth = 1.5; g.beginPath(); g.moveTo(PW / 2 - 60, ry); g.lineTo(PW / 2 + 60, ry); g.stroke();
    g.beginPath(); g.arc(PW / 2, ry, 5, 0, Math.PI * 2); g.fillStyle = P.paper; g.fill(); g.stroke();
    g.textAlign = "left";
  }
}

// Paper flags at the fore-edge and a library card tucked into the book.
function drawExtras(g, extras, side, T, layer) {
  for (const e of extras) {
    if (e.kind === "tab" && layer === "over") {
      const over = e.over ?? 70, out = e.out ?? 50, h = e.h ?? 58, y = e.y, edge = side === "left" ? 0 : PW + 8;
      const x = side === "left" ? -out : edge - over, w = out + over;
      const a = clamp((T - (e.t0 ?? -1)) / 0.35); if (a <= 0) continue;
      g.save(); g.globalAlpha = ease(a);
      g.fillStyle = "rgba(40,30,20,0.18)"; g.beginPath(); g.roundRect(x + 2, y + 3, w, h, 4); g.fill();
      g.fillStyle = rgba(e.colour, 0.36); g.fillRect(side === "left" ? 0 : edge - over, y, over, h);
      g.fillStyle = rgba(e.colour, 0.95); g.beginPath(); g.roundRect(side === "left" ? -out : edge, y, out, h, side === "left" ? [4, 0, 0, 4] : [0, 4, 4, 0]); g.fill();
      g.fillStyle = "rgba(255,255,255,0.25)"; g.fillRect(x, y + 1.5, w, 1.6);
      g.restore();
    }
    if (e.kind === "card" && layer === "over") {
      const a = clamp((T - (e.t0 ?? -1)) / 0.6);
      if (a <= 0) continue;
      g.save(); g.translate(e.x, e.y + (1 - ease(a)) * 140); g.rotate((e.rotate ?? -3) * Math.PI / 180); g.globalAlpha = ease(a);
      const w = e.w ?? 560, h = e.h ?? 820, ink = P.cardInk ?? "#6E4A3A";
      g.save(); g.filter = "blur(14px)"; g.fillStyle = "rgba(40,30,20,0.22)"; g.fillRect(10, 16, w, h); g.restore();
      g.fillStyle = P.card ?? "#EADFC3"; g.fillRect(0, 0, w, h);
      g.save(); g.globalCompositeOperation = "overlay"; g.globalAlpha = 0.28; grainPattern.setTransform(new DOMMatrix().scale(0.5)); g.fillStyle = grainPattern; g.fillRect(0, 0, w, h); g.restore();
      g.fillStyle = ink;
      g.font = fontStr(FACES.garamond, 30); g.fontVariantCaps = "all-small-caps"; spaced(g, e.library ?? "", w / 2, 62, 4); g.fontVariantCaps = "normal";
      g.font = fontStr(FACES.garamond, 24, true); spaced(g, "This book is due on the last date stamped below", w / 2, 98, 0);
      g.fillStyle = rgba(ink, 0.7); g.fillRect(28, 122, w - 56, 2.5); g.fillRect(28, 128, w - 56, 1);
      g.font = fontStr(FACES.garamond, 22); g.fontVariantCaps = "all-small-caps"; g.fillStyle = ink;
      spaced(g, "Date due", 28 + (w - 56) * 0.22, 160, 3); spaced(g, "Borrower", 28 + (w - 56) * 0.7, 160, 3); g.fontVariantCaps = "normal";
      for (let y = 180; y < h - 30; y += 56) { g.fillStyle = rgba(ink, 0.35); g.fillRect(28, y, w - 56, 1.4); }
      g.fillStyle = rgba(ink, 0.35); g.fillRect(28 + (w - 56) * 0.44, 140, 1.4, h - 170);
      (e.stamps ?? []).forEach((s, i) => {
        const st = clamp((T - (e.stampAt?.[i] ?? -1)) / 0.12); if (st <= 0) return;
        const r = rng(i + 41), y = 180 + 56 * i + 40;
        g.save(); g.translate(28 + (w - 56) * 0.22, y); g.rotate((r() - 0.5) * 0.06); g.scale(1 + (1 - st) * 0.15, 1 + (1 - st) * 0.15);
        g.font = `400 30px "RN Mono"`; g.fillStyle = rgba(P.stamp ?? "#5B4A7A", (0.78 + r() * 0.15) * st); g.textAlign = "center"; g.fillText(s, (r() - 0.5) * 10, 0); g.restore();
      });
      if (e.memo) {
        const st = clamp((T - (e.memoAt ?? -1)) / 0.12);
        if (st > 0) {
          const y = 180 + 56 * Math.max(0, (e.stamps ?? []).length - 1) + 40;
          g.save(); g.translate(28 + (w - 56) * 0.72, y); g.rotate(-0.035); g.globalAlpha *= st;
          g.font = `400 21px "RN Mono"`; g.fillStyle = rgba(P.stamp ?? "#5B4A7A", 0.85); g.textAlign = "center";
          const [a2, ...rest] = e.memo.split(" · "); g.fillText(a2.toUpperCase(), 0, -12); g.fillText(rest.join(" · ").toUpperCase(), 0, 14);
          g.strokeStyle = rgba(P.stamp ?? "#5B4A7A", 0.7); g.lineWidth = 2; g.strokeRect(-128, -40, 256, 64);
          g.restore();
        }
      }
      g.restore();
    }
  }
}

// ---------- the book ----------
const spreads = [];
function prepare() {
  S.spreads.forEach((sp, si) => {
    const out = {};
    for (const side of ["left", "right"]) {
      const page = sp[side];
      if (!page) { out[side] = null; continue; }
      const L = layoutPage(page, side), key = `${si}-${side}`;
      out[side] = { page, L, marks: prepareMarks(si, side, page, L, key), key };
    }
    spreads.push(out);
  });
}

// The page base (paper and type) is drawn once per resolution; marks go over it each time they change.
const baseCache = new Map();
function pageBase(P2, res) {
  const key = `${P2?.key ?? "none"}@${res.toFixed(2)}`;
  if (baseCache.has(key)) return baseCache.get(key);
  const c = document.createElement("canvas"); c.width = Math.ceil(PW * res); c.height = Math.ceil(PH * res);
  const g = c.getContext("2d"); g.setTransform(res, 0, 0, res, 0, 0);
  drawPaper(g);
  if (P2) drawType(g, P2.page, P2.L, P2.key.endsWith("left") ? "left" : "right", res);
  baseCache.set(key, c);
  if (baseCache.size > 14) baseCache.delete(baseCache.keys().next().value);
  return c;
}
const pageImgCache = new Map();
function signature(P2, T) {
  if (!P2) return "none";
  const d = P2.marks.dabs; let lo = 0, hi = d.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (d[m].t <= T) lo = m + 1; else hi = m; }
  return lo + ":" + P2.marks.bands.map((b) => Math.round(clamp((T - b.t0) / (b.t1 - b.t0)) * 400)).join(",");
}
function pageImage(spreadIdx, side, T, res) {
  const P2 = spreads[spreadIdx]?.[side];
  const key = `${spreadIdx}-${side}-${res.toFixed(2)}`, sig = signature(P2, T);
  const hitc = pageImgCache.get(key);
  if (hitc && hitc.sig === sig) return hitc.c;
  const c = hitc?.c ?? document.createElement("canvas");
  c.width = Math.ceil(PW * res); c.height = Math.ceil(PH * res);
  const g = c.getContext("2d"); g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(pageBase(P2, res), 0, 0);
  if (P2) {
    g.setTransform(res, 0, 0, res, 0, 0);
    for (const b of P2.marks.bands) drawBand(g, b, T);
    const layer = updateLayer(P2.key, P2.marks.dabs, T);
    g.save(); g.globalCompositeOperation = "multiply"; g.drawImage(layer, 0, 0, PW, PH); g.restore();
  }
  pageImgCache.delete(key); pageImgCache.set(key, { c, sig });
  if (pageImgCache.size > 8) pageImgCache.delete(pageImgCache.keys().next().value);
  return c;
}

// ---------- camera ----------
function camAt(t) {
  const keys = S.camera;
  if (t <= keys[0].t) return keys[0];
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) {
      const a = keys[i - 1], b = keys[i], u = (b.ease === "linear" ? clamp : easeInOut)((t - a.t) / (b.t - a.t || 1));
      return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, z: Math.exp(Math.log(a.z) + (Math.log(b.z) - Math.log(a.z)) * u), rot: (a.rot ?? 0) + ((b.rot ?? 0) - (a.rot ?? 0)) * u };
    }
  }
  return keys.at(-1);
}

// ---------- sheets ----------
const N_STRIPS = 200, CAM_D = 5200;
const restAngle = (s) => 0.7 * Math.exp(-s / 80) - 0.03;
function sheetAngles(u) {
  const tip = easeInOut(clamp(u * 1.25)), root = easeInOut(clamp((u - 0.1) / 0.9));
  const out = [];
  for (let i = 0; i < N_STRIPS; i++) {
    const s = ((i + 0.5) / N_STRIPS) * PW, r = restAngle(s), w = root + (tip - root) * (s / PW) ** 1.6;
    out.push(r + (Math.PI - 2 * r) * w);
  }
  return out;
}
function sheetPoints(angles) {
  const ds = PW / N_STRIPS; let x = 0, z = 0; const pts = [[0, 0]];
  for (const th of angles) { x += Math.cos(th) * ds; z += Math.sin(th) * ds; pts.push([x, z]); }
  return pts;
}
function drawSheet(g, angles, front, back, res, cam) {
  const pts = sheetPoints(angles), ds = PW / N_STRIPS;
  const proj = (x, y, z) => { const k = CAM_D / (CAM_D - z); return [cam.x + (x - cam.x) * k, cam.y + (y - cam.y) * k]; };
  const Lx = -0.16, Lz = 0.98;
  for (let i = 0; i < N_STRIPS; i++) {
    const th = angles[i], facing = Math.cos(th) >= 0, img = facing ? front : back;
    const za = pts[i][1], zb = pts[i + 1][1];
    const [ax, ay0] = proj(pts[i][0], 0, za), [, ay1] = proj(pts[i][0], PH, za);
    const [bx, by0] = proj(pts[i + 1][0], 0, zb), [, by1] = proj(pts[i + 1][0], PH, zb);
    const left = Math.min(ax, bx), w = Math.abs(bx - ax), top = (ay0 + by0) / 2, h = (ay1 + by1) / 2 - top;
    if (img) {
      const sx = facing ? i * ds : PW - (i + 1) * ds;
      g.drawImage(img, sx * res, 0, ds * res, PH * res, left - 0.25, top, w + 0.5, h);
    }
    const nx = -Math.sin(th) * (facing ? 1 : -1), nz = Math.cos(th) * (facing ? 1 : -1);
    const lit = clamp((nx * Lx + nz * Lz) / Math.hypot(Lx, Lz));
    const s = (i + 0.5) / N_STRIPS * PW, occl = Math.max(0, 1 - s / 55) ** 2 * 0.22;
    const dark = clamp((1 - lit) * 0.75 + occl - 0.015, 0, 0.55);
    if (dark > 0.004) { g.fillStyle = `rgba(42,30,18,${dark})`; g.fillRect(left, top, w, h); }
  }
}
function sheetShadow(g, angles, cam) {
  const pts = sheetPoints(angles), maxZ = Math.max(...pts.map((p) => p[1]));
  if (maxZ < 60) return;
  g.save();
  g.filter = `blur(${Math.max(2, (16 + maxZ * 0.05) * cam.z)}px)`;
  g.fillStyle = `rgba(30,20,10,${clamp(0.07 + maxZ / 4000, 0, 0.22)})`;
  g.beginPath(); g.moveTo(0, 6);
  for (const p of pts) g.lineTo(p[0] + p[1] * 0.22, 6 + p[1] * 0.08);
  for (let i = pts.length - 1; i >= 0; i--) g.lineTo(pts[i][0] + pts[i][1] * 0.22, PH + 6 + pts[i][1] * 0.08);
  g.closePath(); g.fill(); g.restore();
}

// ---------- frame ----------
const VERSO = sheetAngles(1), RECTO = sheetAngles(0);
let lastNeed = null;
function renderAt(T) {
  const cam = camAt(T);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = P.desk; ctx.fillRect(0, 0, S.width, S.height);
  const z = cam.z;
  ctx.setTransform(z, 0, 0, z, S.width / 2 - cam.x * z, S.height / 2 - cam.y * z);
  if (cam.rot) { ctx.translate(cam.x, cam.y); ctx.rotate(cam.rot * Math.PI / 180); ctx.translate(-cam.x, -cam.y); }
  const base = ctx.getTransform();
  const R = 2.2 * Math.max(S.width, S.height) / z;
  ctx.save(); ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = 0.5; deskPattern.setTransform(new DOMMatrix().scale(0.6)); ctx.fillStyle = deskPattern; ctx.fillRect(cam.x - R, cam.y - R, 2 * R, 2 * R); ctx.restore();
  const turn = (S.turns ?? []).find((tr) => T >= tr.t0 && T < tr.t1);
  let idx = S.start ?? 0;
  for (const tr of S.turns ?? []) if (T >= tr.t1) idx = tr.to;
  if (turn) idx = turn.from;
  const sp = spreads[idx], next = turn ? spreads[turn.to] : null;
  ctx.save(); ctx.filter = `blur(${Math.max(2, 30 * z)}px)`; ctx.fillStyle = "rgba(40,28,16,0.34)"; ctx.fillRect(-PW - 10, 22, 2 * PW + 40, PH + 14); ctx.restore();
  ctx.fillStyle = P.cover ?? mix(P.desk, "#000000", 0.28); ctx.beginPath(); ctx.roundRect(-PW - 26, -14, 2 * PW + 52, PH + 30, 8); ctx.fill();
  for (let i = 0; i < 12; i++) {
    const o = 20 - i * 1.7, c = i % 2 ? mix(P.paper, "#000000", 0.07) : mix(P.paper, "#ffffff", 0.1);
    ctx.fillStyle = c; ctx.fillRect(-PW - o, -o * 0.15, 2 * PW + 2 * o, PH + o * 0.55);
  }
  const res = Math.min(2.4, Math.ceil(z * 1.05 * 10) / 10);
  const extras = (s, side, layer) => { if (!s) return; ctx.setTransform(base); if (side === "left") ctx.translate(-PW, 0); drawExtras(ctx, s.marks.extra, side, T, layer); };
  ctx.setTransform(base);
  drawSheet(ctx, VERSO, null, pageImage(idx, "left", T, res), res, cam);
  if (turn) {
    const u = (T - turn.t0) / (turn.t1 - turn.t0), ang = sheetAngles(u);
    drawSheet(ctx, RECTO, pageImage(turn.to, "right", T, res), null, res, cam);
    sheetShadow(ctx, ang, cam);
    drawSheet(ctx, ang, pageImage(idx, "right", T, res), pageImage(turn.to, "left", T, res), res, cam);
  } else drawSheet(ctx, RECTO, pageImage(idx, "right", T, res), null, res, cam);
  extras(sp?.left, "left", "over"); if (!turn) extras(sp?.right, "right", "over");
  ctx.setTransform(base);
  if (P.lamp) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const gr = ctx.createRadialGradient(S.width * P.lamp.x, S.height * P.lamp.y, 0, S.width * P.lamp.x, S.height * P.lamp.y, Math.hypot(S.width, S.height) * 0.8);
    gr.addColorStop(0, "rgba(255,214,150,0.10)"); gr.addColorStop(0.6, "rgba(120,80,40,0.02)"); gr.addColorStop(1, "rgba(70,45,20,0.18)");
    ctx.fillStyle = gr; ctx.fillRect(0, 0, S.width, S.height);
  }
  if (S.credit && T >= (S.credit.t0 ?? 0)) drawCredit(T);
  lastNeed = null;
}
function drawCredit(T) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const C = S.credit, a = ease((T - (C.t0 ?? 0)) / 0.6) * (C.t1 != null ? 1 - ease((T - C.t1) / 0.5) : 1);
  if (a <= 0) return;
  const align = C.align ?? "center", cx = C.x ?? S.width / 2;
  ctx.globalAlpha = a; ctx.fillStyle = P.creditInk ?? P.ink;
  const fs = C.size ?? 34, zh = /[㐀-鿿]/.test(C.text), by = S.height - (C.bottom ?? 70);
  ctx.font = zh ? song(fs) : fontStr(latin, fs, true); ctx.textAlign = align;
  const lines = C.text.split("\n");
  lines.forEach((ln, i) => ctx.fillText(ln, cx, by - (lines.length - 1 - i) * fs * 1.15));
  if (C.sub) { ctx.font = zh ? song(fs * 0.6) : fontStr(latin, fs * 0.62); ctx.fontVariantCaps = zh ? "normal" : "all-small-caps"; spaced(ctx, C.sub, cx, by + fs * 1.05, zh ? 2 : 4, align); ctx.fontVariantCaps = "normal"; }
  ctx.globalAlpha = 1; ctx.textAlign = "left";
}

// ---------- report: geometry for the planner and the checks ----------
// Page-local x becomes world x through the resting sheet's bow (the page rises out of the gutter).
function worldX(side, x) {
  const pts = sheetPoints(side === "left" ? VERSO : RECTO), s = side === "left" ? PW - x : x;
  const i = clamp(Math.floor(s / (PW / N_STRIPS)), 0, N_STRIPS - 1), f = s / (PW / N_STRIPS) - i;
  if (s < 0) return pts[0][0] + (side === "left" ? -s : s); if (s > PW) return pts[N_STRIPS][0] + (side === "left" ? -(s - PW) : s - PW);
  return pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f;
}
const toWorld = (side, b) => b && ({ x0: Math.min(worldX(side, b.x0), worldX(side, b.x1)), x1: Math.max(worldX(side, b.x0), worldX(side, b.x1)), y0: b.y0, y1: b.y1 });
function report() {
  const pages = [];
  spreads.forEach((sp, si) => {
    for (const side of ["left", "right"]) {
      const P2 = sp[side]; if (!P2) continue;
      const L = P2.L;
      const lineBoxes = (L.lines ?? []).filter((l) => (l.words?.length || l.greek?.length)).map((l) => {
        const ws = l.greek ?? l.words, x0 = Math.min(...ws.map((w) => w.x)), x1 = Math.max(...ws.map((w) => w.x + w.w)), s = l.size ?? l.words?.[0]?.size ?? 30;
        return { x0, x1, y0: l.y - s * 0.78, y1: l.y + s * 0.26, filler: !!l.greek, words: l.words?.length ?? 0, lastOfPara: !!l.lastOfPara };
      });
      if (L.kind === "vertical") for (const c of L.cells) lineBoxes.push({ x0: c.x - L.size / 2, x1: c.x + L.size / 2, y0: c.y - L.size / 2, y1: c.y + L.size / 2, words: 1 });
      if (L.kind === "contents") for (const l of L.lines) lineBoxes.push({ x0: L.x0, x1: L.x0 + L.width, y0: l.y - l.words[0].size * 0.8, y1: l.y + l.words[0].size * 1.2, words: 1 });
      pages.push({
        spread: si, side, key: P2.key, kind: L.kind, focus: !!P2.page.focus, size: L.size ?? null, block: L.block, worldBlock: toWorld(side, L.block),
        worldHead: P2.page.chapter && L.block ? toWorld(side, { x0: L.block.x0 + L.block.x1 * 0.0 + (L.block.x1 - L.block.x0) * 0.15, x1: L.block.x1 - (L.block.x1 - L.block.x0) * 0.15, y0: (L.m?.top ?? 196) - 20, y1: (L.m?.top ?? 196) + 150 }) : null,
        lines: lineBoxes, filler: { alpha: P.filler ?? 0.09, glyphs: false },
        overflowText: (L.all ?? []).filter((l) => l.off && !l.greek).length,
        marks: P2.marks.geo.map((g) => ({ ...g, world: toWorld(side, g.box), worldMark: toWorld(side, g.markBox) })),
        tabs: (P2.page.marks ?? []).filter((m) => m.type === "tab").map((m) => ({ y0: m.y, y1: m.y + (m.h ?? 58) })),
      });
    }
  });
  return { pages, PW, PH };
}

window.ready = false;
window.scene = { renderAt, report };
(async () => {
  tooth = makeTooth();
  await loadFonts(); await loadStrokes();
  makePatterns();
  prepare();
  window.scene.duration = S.duration;
  if (!S.noRender) renderAt(S.still ?? 0);
  window.ready = true;
})().catch((e) => { window.sceneError = e.message + "\n" + e.stack; document.getElementById("error").textContent = e.message; });
