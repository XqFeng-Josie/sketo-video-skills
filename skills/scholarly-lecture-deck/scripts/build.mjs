#!/usr/bin/env node
// Build a scholarly lecture deck from deck.json.
//
//   node build.mjs <deck.json> <output folder> [--no-export]
//
// Writes deck.html: one self-contained file (EB Garamond, JetBrains Mono and KaTeX fonts
// embedded, math typeset at build time, works offline, arrow keys to present). Then, with
// local headless Chrome, it downscales figures, checks that every slide fits at a readable
// size (sidenotes included), and exports slides/slide-NN.png and deck.pdf.
// No network and no npm packages; writes only inside the output folder.
// Exit codes: 0 ok, 1 bad input, 2 Chrome missing (deck.html is still written),
// 3 slides that only fit below the readable minimum (shorten them and run again).

import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { resolvePalette } from "./palette.mjs";

const W = 1920;
const H = 1080;
const HERE = dirname(fileURLToPath(import.meta.url));
const ASSETS = resolve(HERE, "../assets");
// Unmodified KaTeX 0.16.11; assets/katex/package.json marks the folder CommonJS so require() works
// even inside a project whose package.json sets "type": "module".
const katex = createRequire(import.meta.url)(join(ASSETS, "katex/katex.min.js"));

function fail(code, msg) {
  console.error(msg);
  process.exit(code);
}

function findChrome() {
  return (
    [
      process.env.CHROME_PATH,
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      "/Applications/Chromium.app/Contents/MacOS/Chromium",
      "/usr/bin/google-chrome",
      "/usr/bin/google-chrome-stable",
      "/usr/bin/chromium",
      "/usr/bin/chromium-browser",
      "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    ]
      .filter(Boolean)
      .find((p) => existsSync(p)) ?? null
  );
}


const run = promisify(execFile);
let profiles = 0;
/**
 * Run headless Chrome with its own throwaway profile inside the output folder. Chrome sometimes
 * exits with an error after it has done its work (or fails when several start at once), so the
 * result is judged by ok(stdout), with up to three tries. Returns stdout, or null.
 */
async function chromeRun(bin, args, outDir, ok, timeout) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const profile = join(outDir, `.chrome-${process.pid}-${profiles++}`);
    let out = "";
    try {
      out = (await run(bin, [`--user-data-dir=${profile}`, ...args], { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024, timeout })).stdout;
    } catch (e) {
      out = e.stdout ?? "";
    }
    rmSync(profile, { recursive: true, force: true });
    if (ok(out)) return out;
  }
  return null;
}

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// ---------------------------------------------------------------- layouts and limits

// Word limits per field. Math ($...$) counts as one word.
const SPEC = {
  title: { req: ["title"], opt: ["kicker", "subtitle", "speaker", "affiliation", "date", "venue", "abstract"], words: { title: 14, kicker: 8, subtitle: 32, speaker: 10, affiliation: 14, date: 6, venue: 12, abstract: 90 } },
  section: { req: ["name", "title"], opt: ["lede"], words: { name: 4, title: 16, lede: 40 } },
  text: { req: ["title", "body"], opt: ["sidenotes", "marginnote"], words: { title: 16, body: 110, marginnote: 45 } },
  figure: { req: ["title", "image", "alt", "caption"], opt: ["id", "body", "sidenotes", "wide"], words: { title: 16, body: 50, caption: 45, alt: 40 } },
  equation: { req: ["title", "equations"], opt: ["intro", "where", "sidenotes", "marginnote"], words: { title: 16, intro: 50, where: 60, marginnote: 45 } },
  table: { req: ["title", "columns", "rows", "caption"], opt: ["id", "align", "highlight", "note", "sidenotes"], words: { title: 16, caption: 45, note: 40 } },
  theorem: { req: ["title", "kind", "statement"], opt: ["id", "name", "proof", "proofLabel", "sidenotes", "marginnote"], words: { title: 16, name: 6, statement: 60, proof: 70, proofLabel: 3, marginnote: 45 } },
  list: { req: ["title", "items"], opt: ["intro", "numbered", "sidenotes", "marginnote"], words: { title: 16, intro: 35, marginnote: 45 } },
  quote: { req: ["text", "source"], opt: ["title", "context"], words: { title: 16, text: 55, source: 16, context: 45 } },
  references: { req: [], opt: ["title", "perSlide"], words: { title: 6 } },
  closing: { req: ["title"], opt: ["text", "contact"], words: { title: 10, text: 35, contact: 16 } },
};
const COMMON = ["layout", "label", "notes"];
const KINDS = ["definition", "theorem", "lemma", "proposition", "corollary", "claim", "conjecture", "example", "remark", "axiom"];
const UPRIGHT = new Set(["definition", "example", "remark"]);
const IMG = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".svg": "image/svg+xml" };

const words = (s) => String(s ?? "").replace(/\$[^$]*\$/g, " M ").replace(/\[\^\d+\]|\[@[^\]]*\]|\{(?:eq|fig|tab|thm):[\w-]+\}/g, " ").trim().split(/\s+/).filter(Boolean).length;
const isStr = (v) => typeof v === "string" && v.trim() !== "";
const paras = (v) => (Array.isArray(v) ? v : [v]);

// ---------------------------------------------------------------- references and BibTeX

const LATEX_ACCENTS = { '"': "\u0308", "'": "\u0301", "`": "\u0300", "^": "\u0302", "~": "\u0303", "=": "\u0304", ".": "\u0307", u: "\u0306", v: "\u030C", H: "\u030B", c: "\u0327", k: "\u0328", r: "\u030A" };
const LATEX_SYMBOLS = { ss: "ß", o: "ø", O: "Ø", ae: "æ", AE: "Æ", oe: "œ", OE: "Œ", aa: "å", AA: "Å", l: "ł", L: "Ł", i: "ı", j: "ȷ" };

/** Plain text from a BibTeX value: accents, escapes, dashes and braces. */
function delatex(s) {
  let t = String(s);
  t = t.replace(/\\([\"'`^~=.uvHckr])\s*\{?\\?([A-Za-z])\}?/g, (_, a, ch) => (ch + LATEX_ACCENTS[a]).normalize("NFC"));
  t = t.replace(/\\(ss|ae|AE|oe|OE|aa|AA|o|O|l|L|i|j)(?![A-Za-z])\s?/g, (_, k) => LATEX_SYMBOLS[k]);
  t = t.replace(/\\&/g, "&").replace(/\\%/g, "%").replace(/\\_/g, "_").replace(/\\#/g, "#").replace(/\\\$/g, "$");
  t = t.replace(/\\(?:textit|emph|textbf|textsc|texttt|mbox|url)\s*\{([^{}]*)\}/g, "$1");
  t = t.replace(/---/g, "—").replace(/--/g, "–").replace(/~/g, "\u00A0").replace(/``|''/g, '"');
  t = t.replace(/[{}]/g, "").replace(/\s+/g, " ").trim();
  return t;
}

/** A small BibTeX reader: @type{key, field = {..} | ".." | 123 | macro, ...}; @string macros; # joins. */
function parseBibtex(src, file) {
  const out = [];
  const macros = { jan: "January", feb: "February", mar: "March", apr: "April", may: "May", jun: "June", jul: "July", aug: "August", sep: "September", oct: "October", nov: "November", dec: "December" };
  let i = 0;
  const n = src.length;
  const err = (m) => fail(1, `${file}: ${m}`);
  const ws = () => { while (i < n && /\s/.test(src[i])) i++; };
  const braced = () => {
    let depth = 0, s = "";
    for (; i < n; i++) {
      const c = src[i];
      if (c === "{") { if (depth++ > 0) s += c; }
      else if (c === "}") { if (--depth === 0) { i++; return s; } s += c; }
      else s += c;
    }
    err("unbalanced braces");
  };
  const quoted = () => {
    let depth = 0, s = "";
    i++;
    for (; i < n; i++) {
      const c = src[i];
      if (c === "{") depth++;
      if (c === "}") depth--;
      if (c === '"' && depth === 0 && src[i - 1] !== "\\") { i++; return s; }
      s += c;
    }
    err("unterminated string");
  };
  const value = () => {
    let v = "";
    for (;;) {
      ws();
      if (src[i] === "{") v += braced();
      else if (src[i] === '"') v += quoted();
      else {
        const m = /^[\w:.-]+/.exec(src.slice(i));
        if (!m) err(`cannot read a value near "${src.slice(i, i + 30)}"`);
        i += m[0].length;
        v += macros[m[0].toLowerCase()] ?? m[0];
      }
      ws();
      if (src[i] === "#") { i++; continue; }
      return v;
    }
  };
  while (i < n) {
    const at = src.indexOf("@", i);
    if (at < 0) break;
    i = at + 1;
    const tm = /^\s*([A-Za-z]+)\s*([{(])/.exec(src.slice(i));
    if (!tm) continue;
    const type = tm[1].toLowerCase();
    i += tm[0].length;
    const close = tm[2] === "{" ? "}" : ")";
    if (type === "comment" || type === "preamble") { i--; if (src[i] === "{") braced(); continue; }
    if (type === "string") {
      ws();
      const m = /^[\w:.-]+/.exec(src.slice(i));
      if (!m) err("bad @string");
      i += m[0].length; ws();
      if (src[i] !== "=") err("bad @string");
      i++;
      macros[m[0].toLowerCase()] = value();
      ws(); if (src[i] === close) i++;
      continue;
    }
    ws();
    const km = /^[^,\s]+/.exec(src.slice(i));
    if (!km) err(`@${type} entry without a key`);
    const key = km[0];
    i += key.length; ws();
    const e = { id: key, type };
    while (i < n && src[i] === ",") {
      i++; ws();
      if (src[i] === close) break;
      const fm = /^([\w-]+)\s*=/.exec(src.slice(i));
      if (!fm) err(`entry ${key}: cannot read a field near "${src.slice(i, i + 30)}"`);
      i += fm[0].length;
      e[fm[1].toLowerCase()] = value();
      ws();
    }
    if (src[i] === close) i++;
    out.push(e);
  }
  return out;
}

const REF_FIELDS = ["id", "type", "author", "editor", "title", "year", "journal", "booktitle", "publisher", "institution", "school", "organization", "howpublished", "volume", "number", "pages", "edition", "series", "address", "doi", "url", "note", "month", "isbn", "eprint", "archiveprefix", "primaryclass", "urldate", "abstract", "keywords", "issn", "language", "file"];

/** Names from "Last, First and First Last and others" or an array. */
function names(v) {
  if (!v) return [];
  const list = Array.isArray(v) ? v.map(String) : String(v).split(/\s+and\s+/i);
  return list.map((a) => {
    const t = delatex(a).trim();
    if (/^others$/i.test(t)) return "et al.";
    const parts = t.split(",").map((x) => x.trim()).filter(Boolean);
    return parts.length >= 2 ? `${parts.slice(1).join(" ")} ${parts[0]}` : t;
  });
}
function joinNames(list) {
  if (list.includes("et al.")) list = list.filter((x) => x !== "et al.").concat("et al.");
  if (list.length > 6) list = [...list.slice(0, 6), "et al."];
  if (list.at(-1) === "et al.") return `${list.slice(0, -1).join(", ")} et al.`;
  return list.length <= 2 ? list.join(" and ") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`;
}

/** One reference as rich HTML (ACM-like: Authors. Year. Title. Venue …). */
function formatRef(r, rich) {
  const f = (k) => (r[k] === undefined || r[k] === null || r[k] === "" ? "" : delatex(r[k]));
  const t = (r.type || "misc").toLowerCase();
  const authors = joinNames(names(r.author).length ? names(r.author) : names(r.editor));
  const ed = !names(r.author).length && names(r.editor).length ? (names(r.editor).length > 1 ? " (Eds.)" : " (Ed.)") : "";
  const parts = [];
  if (authors) parts.push(`${rich(authors)}${ed}${/\.$/.test(authors + ed) ? "" : "."}`);
  parts.push(`${rich(f("year") || "n.d.")}.`);
  const title = f("title").replace(/\.$/, "");
  const em = (s) => `<i>${rich(s)}</i>`;
  const pages = f("pages").replace(/-+/g, "–");
  if (t === "book") {
    parts.push(`${em(title)}.`);
    const pub = [f("edition") && `${f("edition")} ed.`, f("publisher"), f("address")].filter(Boolean).join(", ");
    if (pub) parts.push(`${rich(pub)}.`);
  } else if (t === "article") {
    parts.push(`${rich(title)}.`);
    let v = f("journal") ? em(f("journal")) : "";
    const vn = [f("volume"), f("number")].filter(Boolean).join(", ");
    if (vn) v += ` ${rich(vn)}`;
    if (pages) v += `${v ? ", " : ""}${rich(pages)}`;
    if (v) parts.push(`${v}.`);
  } else if (t === "inproceedings" || t === "incollection" || t === "conference") {
    parts.push(`${rich(title)}.`);
    const b = f("booktitle");
    let v = b ? `In ${em(b)}` : "";
    const tail = [f("publisher") || f("organization"), pages].filter(Boolean).join(", ");
    if (tail) v += `${v ? ". " : ""}${rich(tail)}`;
    if (v) parts.push(`${v}.`);
  } else if (t === "techreport") {
    parts.push(`${rich(title)}.`);
    const v = [`Technical Report${f("number") ? ` ${f("number")}` : ""}`, f("institution")].filter(Boolean).join(". ");
    parts.push(`${rich(v)}.`);
  } else if (t === "phdthesis" || t === "mastersthesis" || t === "thesis") {
    parts.push(`${rich(title)}.`);
    parts.push(`${rich([t === "mastersthesis" ? "Master’s thesis" : "Ph.D. Dissertation", f("school") || f("institution")].filter(Boolean).join(". "))}.`);
  } else {
    parts.push(`${rich(title)}.`);
    const v = [f("howpublished") || f("publisher") || f("organization") || f("institution"), f("note")].filter(Boolean).join(". ");
    if (v) parts.push(`${rich(v)}.`);
  }
  if (t !== "misc" && t !== "online" && t !== "software" && f("note")) parts.push(`${rich(f("note"))}.`);
  if (f("eprint") && /arxiv/i.test(f("archiveprefix") || "arxiv")) parts.push(`<span class="ref-id">arXiv:${esc(f("eprint"))}</span>`);
  if (f("doi")) parts.push(`<span class="ref-id">doi:${esc(f("doi").replace(/^.*?doi\.org\//i, ""))}</span>`);
  else if (f("url")) parts.push(`<span class="ref-id">${esc(f("url"))}</span>`);
  return parts.join(" ");
}

// ---------------------------------------------------------------- validation

function validate(d, baseDir) {
  const e = [];
  if (!d || typeof d !== "object" || Array.isArray(d)) return { errors: ["deck.json must be an object"] };
  const deckKeys = ["title", "short", "speaker", "date", "lang", "accent", "paper", "palette", "references", "bibtex", "slides"];
  for (const k of Object.keys(d)) if (!deckKeys.includes(k)) e.push(`unknown deck field "${k}" (allowed: ${deckKeys.join(", ")})`);
  if (!isStr(d.title)) e.push("title is required (the talk title; it runs in the footer)");
  else if (!d.short && words(d.title) > 10) e.push(`title has ${words(d.title)} words; add "short" (≤ 8 words) for the running footer`);
  if (d.short && words(d.short) > 8) e.push("short must be ≤ 8 words");
  if (d.accent && !/^#[0-9a-fA-F]{6}$/.test(d.accent)) e.push("accent must be a hex colour like #1444DF");
  if (d.paper && !["cream", "white"].includes(d.paper)) e.push('paper must be "cream" or "white"');

  // References: deck.references (objects) and/or deck.bibtex (path or list of paths, relative to deck.json).
  let refs = [];
  if (d.references !== undefined) {
    if (!Array.isArray(d.references)) e.push("references must be a list");
    else refs.push(...d.references.map((r) => ({ ...r })));
  }
  for (const p of d.bibtex === undefined ? [] : Array.isArray(d.bibtex) ? d.bibtex : [d.bibtex]) {
    const file = resolve(baseDir, String(p));
    if (!existsSync(file)) { e.push(`bibtex file not found: ${p}`); continue; }
    refs.push(...parseBibtex(readFileSync(file, "utf8"), p));
  }
  const ids = new Set();
  refs.forEach((r, k) => {
    const at = `reference ${k + 1}${r && r.id ? ` (${r.id})` : ""}`;
    if (!r || typeof r !== "object") return e.push(`${at} must be an object`);
    if (!/^[\w:.\/-]+$/.test(String(r.id ?? ""))) e.push(`${at}: id is required (letters, digits, : . / - _)`);
    else if (ids.has(r.id)) e.push(`${at}: duplicate id`);
    ids.add(r.id);
    if (!isStr(r.title)) e.push(`${at}: title is required`);
    if (!r.author && !r.editor) e.push(`${at}: author is required (a person or an organisation)`);
    if (r.year === undefined || r.year === "") e.push(`${at}: year is required ("n.d." if undated)`);
    for (const key of Object.keys(r)) if (!REF_FIELDS.includes(key.toLowerCase())) e.push(`${at}: unknown field "${key}"`);
  });

  if (!Array.isArray(d.slides) || d.slides.length < 3 || d.slides.length > 40) return { errors: [...e, "slides must be a list of 3 to 40 slides"], refs };
  const anchors = { eq: new Set(), fig: new Set(), tab: new Set(), thm: new Set() };
  let hasRefsSlide = false;
  d.slides.forEach((s, i) => {
    if (!s || typeof s !== "object") return e.push(`slide ${i + 1} must be an object`);
    const at = `slide ${i + 1} (${s.layout})`;
    const spec = SPEC[s.layout];
    if (!spec) return e.push(`slide ${i + 1}: layout must be one of ${Object.keys(SPEC).join(", ")}`);
    for (const k of Object.keys(s)) if (![...COMMON, ...spec.req, ...spec.opt].includes(k)) e.push(`${at}: unknown field "${k}" (this layout takes ${[...spec.req, ...spec.opt].join(", ")})`);
    for (const k of spec.req) if (s[k] === undefined || s[k] === "" || (Array.isArray(s[k]) && !s[k].length)) e.push(`${at}: ${k} is required`);
    for (const [k, max] of Object.entries(spec.words)) {
      if (s[k] === undefined) continue;
      const n = paras(s[k]).reduce((a, p) => a + words(p), 0);
      if (n > max) e.push(`${at}: ${k} has ${n} words; the limit is ${max}`);
    }
    if (s.label !== undefined && words(s.label) > 5) e.push(`${at}: label must be ≤ 5 words`);
    if (s.body !== undefined && Array.isArray(s.body) && (s.body.length < 1 || s.body.length > 4)) e.push(`${at}: body takes 1 to 4 paragraphs`);
    if (s.sidenotes !== undefined) {
      if (!Array.isArray(s.sidenotes) || s.sidenotes.length < 1 || s.sidenotes.length > 4) e.push(`${at}: sidenotes takes 1 to 4 notes`);
      else s.sidenotes.forEach((t, k) => { if (!isStr(t)) e.push(`${at}: sidenote ${k + 1} must be text`); else if (words(t) > 45) e.push(`${at}: sidenote ${k + 1} has ${words(t)} words; the limit is 45`); });
      if (s.wide) e.push(`${at}: a wide figure spans the margin, so it can't have sidenotes`);
    }
    // Sidenote markers [^n] in the slide's own text must match its sidenotes.
    const own = JSON.stringify({ ...s, sidenotes: undefined });
    const marks = new Set([...own.matchAll(/\[\^(\d+)\]/g)].map((m) => +m[1]));
    const nNotes = Array.isArray(s.sidenotes) ? s.sidenotes.length : 0;
    for (const m of marks) if (m < 1 || m > nNotes) e.push(`${at}: marker [^${m}] has no sidenote ${m}`);
    for (let k = 1; k <= nNotes; k++) if (!marks.has(k)) e.push(`${at}: sidenote ${k} needs a [^${k}] marker in the slide text`);
    if (s.id !== undefined && !/^[\w-]+$/.test(String(s.id))) e.push(`${at}: id must be letters, digits, - or _`);
    if (s.layout === "figure") {
      if (isStr(s.image)) {
        const file = resolve(baseDir, s.image);
        if (!existsSync(file)) e.push(`${at}: image not found: ${s.image}`);
        else if (!IMG[extname(file).toLowerCase()]) e.push(`${at}: image must be PNG, JPEG, WebP, GIF or SVG`);
      }
      if (s.id) anchors.fig.add(s.id);
    }
    if (s.layout === "equation" && Array.isArray(s.equations)) {
      if (s.equations.length > 3) e.push(`${at}: equations takes 1 to 3 equations`);
      s.equations.forEach((q, k) => {
        if (!q || !isStr(q.tex)) e.push(`${at}: equation ${k + 1} needs tex`);
        for (const key of Object.keys(q ?? {})) if (!["tex", "id", "number"].includes(key)) e.push(`${at}: equation ${k + 1}: unknown field "${key}"`);
        if (q?.id) anchors.eq.add(q.id);
      });
    }
    if (s.layout === "table") {
      if (!Array.isArray(s.columns) || s.columns.length < 2 || s.columns.length > 5) e.push(`${at}: columns takes 2 to 5 headings`);
      if (!Array.isArray(s.rows) || s.rows.length < 1 || s.rows.length > 8) e.push(`${at}: rows takes 1 to 8 rows`);
      else s.rows.forEach((r, k) => {
        if (!Array.isArray(r) || r.length !== (s.columns?.length ?? 0)) e.push(`${at}: row ${k + 1} must have ${s.columns?.length} cells`);
        else r.forEach((c, j) => { if (words(c) > 14) e.push(`${at}: row ${k + 1}, cell ${j + 1} has ${words(c)} words; the limit is 14`); });
      });
      if (s.align !== undefined && (!Array.isArray(s.align) || s.align.length !== s.columns?.length || !s.align.every((a) => ["l", "c", "r"].includes(a)))) e.push(`${at}: align is one of "l", "c", "r" per column`);
      if (s.highlight !== undefined && !(Number.isInteger(s.highlight) && s.highlight >= 0 && s.highlight < (s.rows?.length ?? 0))) e.push(`${at}: highlight is a row index from 0`);
      if (s.id) anchors.tab.add(s.id);
    }
    if (s.layout === "theorem") {
      if (!KINDS.includes(s.kind)) e.push(`${at}: kind must be one of ${KINDS.join(", ")}`);
      if (s.id) anchors.thm.add(s.id);
    }
    if (s.layout === "list") {
      if (!Array.isArray(s.items) || s.items.length < 2 || s.items.length > 6) e.push(`${at}: items takes 2 to 6 items`);
      else s.items.forEach((it, k) => {
        const text = typeof it === "string" ? it : it?.text;
        if (!isStr(text)) e.push(`${at}: item ${k + 1} needs text (a string or { term, text })`);
        else if (words(text) > 30) e.push(`${at}: item ${k + 1} has ${words(text)} words; the limit is 30`);
        if (typeof it === "object" && it && it.term !== undefined && words(it.term) > 5) e.push(`${at}: item ${k + 1} term must be ≤ 5 words`);
      });
    }
    if (s.layout === "references") {
      hasRefsSlide = true;
      if (s.perSlide !== undefined && !(Number.isInteger(s.perSlide) && s.perSlide >= 2 && s.perSlide <= 10)) e.push(`${at}: perSlide is 2 to 10`);
    }
  });
  // Cross-references and citations.
  const all = JSON.stringify(d.slides);
  for (const m of all.matchAll(/\{(eq|fig|tab|thm):([\w-]+)\}/g)) if (!anchors[m[1]].has(m[2])) e.push(`{${m[1]}:${m[2]}} refers to no ${m[1] === "eq" ? "equation" : m[1] === "fig" ? "figure" : m[1] === "tab" ? "table" : "theorem"} with id "${m[2]}"`);
  const cited = [...all.matchAll(/\[@([^\]]+)\]/g)].flatMap((m) => m[1].split(/\s*[;,]\s*/).map((k) => k.replace(/^@/, "").trim()));
  if (cited.length && !refs.length) e.push(`the deck cites [@${cited[0]}] but there are no references. Citations only work with references the user supplied (deck.references or deck.bibtex); never invent them. Remove the citations or add the user's references.`);
  else for (const k of new Set(cited)) if (!ids.has(k)) e.push(`[@${k}] is not in the references`);
  if (refs.length && !hasRefsSlide) e.push('the deck has references but no { "layout": "references" } slide; add one (usually second to last)');
  if (hasRefsSlide && !refs.length) e.push("the references slide needs references (deck.references or deck.bibtex); without them, leave the slide out");
  return { errors: e, refs, cited };
}

// ---------------------------------------------------------------- inline text

function makeRich(ctx) {
  const mathErr = (tex, err) => ctx.errors.push(`${ctx.where}: cannot typeset $${tex}$: ${String(err.message || err).replace(/^KaTeX parse error: /, "")}`);
  const tex = (src, display) => {
    try {
      ctx.math = true;
      return katex.renderToString(src, { displayMode: display, throwOnError: true, output: "html", strict: "ignore", trust: false });
    } catch (err) {
      mathErr(src, err);
      return `<code>${esc(src)}</code>`;
    }
  };
  const smart = (s) =>
    s
      .replace(/---/g, "—")
      .replace(/--/g, "–")
      .replace(/\.\.\./g, "…")
      .replace(/(^|[\s(\[{—–\/])"/g, "$1“")
      .replace(/"/g, "”")
      .replace(/(^|[\s(\[{—–\/])'/g, "$1‘")
      .replace(/'/g, "’")
      // Keep a number with its unit, and initials with the name: "2 km", "6 weeks", "H. Rice".
      .replace(/(\d) (?=(?:km|cm|mm|m|kg|g|ms|s|min|h|MB|GB|KB|TB|°C|°F|K|%|px|pt|bits?|weeks?|days?|years?|months?|hours?|minutes?|seconds?|keys?|sensors?|loggers?)\b)/g, "$1\u00A0")
      .replace(/\b([A-Z]\.) (?=[A-Z])/g, "$1\u00A0");
  function rich(input) {
    const keep = [];
    const hold = (html) => `\u0001${keep.push(html) - 1}\u0002`;
    let s = String(input ?? "");
    s = s.replace(/\\\$/g, () => hold("$"));
    s = s.replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
    s = s.replace(/\$([^$]+)\$/g, (_, m) => hold(tex(m, false)));
    s = esc(smart(s)).replace(/&#39;/g, "’");
    s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>").replace(/\*([^*\s][^*]*)\*/g, "<i>$1</i>");
    s = s.replace(/\[@([^\]]+)\]/g, (_, list) => {
      const nums = list.split(/\s*[;,]\s*/).map((k) => k.replace(/^@/, "").trim()).map((k) => ctx.refNo.get(k));
      return `<span class="cites">[${nums.map((n) => `<a class="cite" href="#refs-${n}" data-ref="${n}">${n}</a>`).join(", ")}]</span>`;
    });
    s = s.replace(/\[\^(\d+)\]/g, (_, n) => `<sup class="sn" data-n="${n}">${n}</sup>`);
    s = s.replace(/\{(eq|fig|tab|thm):([\w-]+)\}/g, (_, kind, id) => {
      const v = ctx.labels[kind].get(id);
      return `<span class="xref">${kind === "eq" ? `(${v})` : esc(v)}</span>`;
    });
    s = s.replace(/ ([—–]) /g, "\u2009$1\u2009");
    return s.replace(/\u0001(\d+)\u0002/g, (_, k) => keep[+k]);
  }
  rich.display = (src) => tex(src, true);
  return rich;
}

// ---------------------------------------------------------------- slides

function numberDeck(d, refs, cited) {
  const labels = { eq: new Map(), fig: new Map(), tab: new Map(), thm: new Map() };
  const nums = [];
  let fig = 0, tab = 0, eq = 0, sec = 0;
  const thm = {};
  d.slides.forEach((s) => {
    const n = {};
    if (s.layout === "section") n.section = ++sec;
    if (s.layout === "figure") { n.figure = ++fig; if (s.id) labels.fig.set(s.id, `Figure ${fig}`); }
    if (s.layout === "table") { n.table = ++tab; if (s.id) labels.tab.set(s.id, `Table ${tab}`); }
    if (s.layout === "theorem") {
      const k = s.kind;
      thm[k] = (thm[k] ?? 0) + 1;
      n.theorem = thm[k];
      if (s.id) labels.thm.set(s.id, `${k[0].toUpperCase()}${k.slice(1)} ${thm[k]}`);
    }
    if (s.layout === "equation") n.eqs = s.equations.map((q) => (q.number === false ? null : ++eq)).map((v, k) => { if (s.equations[k].id && v) labels.eq.set(s.equations[k].id, v); return v; });
    nums.push(n);
  });
  // Citation numbers follow first appearance; uncited references follow in the order given.
  const order = [...new Set(cited)];
  for (const r of refs) if (!order.includes(r.id)) order.push(r.id);
  const refNo = new Map(order.map((id, k) => [id, k + 1]));
  const byId = new Map(refs.map((r) => [r.id, r]));
  return { labels, nums, refNo, ordered: order.map((id) => byId.get(id)) };
}

const fit = (max, min) => ` data-max="${max}" data-min="${min}"`;

function notesHtml(s, rich, extra = []) {
  const items = [...extra];
  if (s.marginnote) items.unshift(`<div class="mnote mn" data-anchor="top"${fit(31, 25)}>${rich(s.marginnote)}</div>`);
  (s.sidenotes ?? []).forEach((t, k) => items.push(`<div class="mnote sidenote" data-anchor="sn-${k + 1}"${fit(31, 25)}><span class="k">${k + 1}</span>${rich(t)}</div>`));
  return items.length ? `<aside class="margin">${items.join("")}</aside>` : "";
}

const headline = (t, rich, cls = "") => `<h1 class="headline ${cls}"${fit(86, 56)}>${rich(t)}</h1>`;
const para = (t, rich, cls = "body") => paras(t).map((p) => `<p class="${cls}"${fit(46, 33)}>${rich(p)}</p>`).join("");

function slideBody(s, n, rich, ctx) {
  switch (s.layout) {
    case "title": {
      const meta = [s.date ?? ctx.deck.date, s.venue].filter(Boolean).map(rich).join(" &nbsp;·&nbsp; ");
      const who = s.speaker ?? ctx.deck.speaker;
      return `<div class="title-main fit${s.abstract ? "" : " solo"}">${s.kicker ? `<p class="kicker">${rich(s.kicker)}</p>` : ""}<h1 class="t-title"${fit(132, 84)}>${rich(s.title)}</h1>${s.subtitle ? `<p class="t-sub"${fit(44, 34)}>${rich(s.subtitle)}</p>` : ""}<div class="t-by">${who ? `<p class="t-who">${rich(who)}</p>` : ""}${s.affiliation ? `<p class="t-aff">${rich(s.affiliation)}</p>` : ""}${meta ? `<p class="t-meta">${meta}</p>` : ""}</div></div>${s.abstract ? `<div class="vline"></div><aside class="margin abstract"><div class="mnote" data-anchor="top"${fit(30, 25)}><span class="ab">Abstract</span>${rich(s.abstract)}</div></aside>` : ""}`;
    }
    case "section":
      return `<div class="sec-main fit"><p class="sec-no">${n.section}</p><p class="sec-name">${rich(s.name)}</p><h1 class="sec-title"${fit(100, 68)}>${rich(s.title)}</h1>${s.lede ? `<p class="sec-lede"${fit(42, 34)}>${rich(s.lede)}</p>` : ""}</div>`;
    case "text":
      return `<div class="main fit">${headline(s.title, rich)}${para(s.body, rich)}</div>${notesHtml(s, rich)}`;
    case "figure": {
      const img = ctx.images.get(s.image);
      const cap = `<span class="cap-no">Figure ${n.figure}.</span> ${rich(s.caption)}`;
      if (s.wide) return `<div class="wide fit">${headline(s.title, rich)}${s.body ? para(s.body, rich) : ""}<figure class="fig" id="fig-${ctx.i}"><img src="${img}" alt="${esc(s.alt)}"></figure><p class="cap below"${fit(28, 24)}>${cap}</p></div>`;
      return `<div class="main fit">${headline(s.title, rich)}${s.body ? para(s.body, rich) : ""}<figure class="fig" id="fig-${ctx.i}"><img src="${img}" alt="${esc(s.alt)}"></figure></div>${notesHtml(s, rich, [`<div class="mnote cap" data-anchor="fig-${ctx.i}"${fit(30, 24)}>${cap}</div>`])}`;
    }
    case "equation": {
      const rows = s.equations.map((q, k) => `<div class="eqrow"${fit(56, 34)}><div class="eqbody hcheck">${rich.display(q.tex)}</div>${n.eqs[k] ? `<span class="eqno">(${n.eqs[k]})</span>` : ""}</div>`).join("");
      return `<div class="main fit">${headline(s.title, rich)}${s.intro ? para(s.intro, rich, "body intro") : ""}<div class="eqs">${rows}</div>${s.where ? para(s.where, rich, "body where") : ""}</div>${notesHtml(s, rich)}`;
    }
    case "table": {
      const numeric = s.columns.map((_, j) => s.rows.every((r) => /^[\s$€£¥+\-−–~≈<>]*[\d.,]+\s*(%|×|x|ms|s|MB|GB|KB|k|M|B)?\s*$/.test(String(r[j]))));
      const al = (j) => s.align?.[j] ?? (numeric[j] ? "r" : "l");
      const head = `<thead><tr>${s.columns.map((c, j) => `<th class="a-${al(j)}">${rich(c)}</th>`).join("")}</tr></thead>`;
      const body = `<tbody>${s.rows.map((r, k) => `<tr${k === s.highlight ? ' class="hi"' : ""}>${r.map((c, j) => `<td class="a-${al(j)}${numeric[j] ? " num" : ""}">${rich(String(c))}</td>`).join("")}</tr>`).join("")}</tbody>`;
      const cap = `<span class="cap-no">Table ${n.table}.</span> ${rich(s.caption)}`;
      return `<div class="main fit">${headline(s.title, rich)}<div class="tablewrap hcheck" id="tab-${ctx.i}"><table class="tbl"${fit(38, 25)}>${head}${body}</table></div>${s.note ? `<p class="tnote"${fit(30, 24)}>${rich(s.note)}</p>` : ""}</div>${notesHtml(s, rich, [`<div class="mnote cap" data-anchor="tab-${ctx.i}"${fit(30, 24)}>${cap}</div>`])}`;
    }
    case "theorem": {
      const kind = `${s.kind[0].toUpperCase()}${s.kind.slice(1)}`;
      const proof = s.proof ? `<p class="proof"${fit(40, 30)}><i>${esc(s.proofLabel ?? "Proof")}.</i> ${rich(s.proof)}<span class="qed">∎</span></p>` : "";
      return `<div class="main fit">${headline(s.title, rich)}<div class="thm ${UPRIGHT.has(s.kind) ? "upright" : ""}"><p class="thm-st"${fit(46, 33)}><span class="thm-lab">${kind} ${n.theorem}</span>${s.name ? ` <span class="thm-name">(${rich(s.name)})</span>` : ""}<span class="thm-dot">.</span> ${rich(s.statement)}</p>${proof}</div></div>${notesHtml(s, rich)}`;
    }
    case "list": {
      const items = s.items.map((it) => {
        const t = typeof it === "string" ? { text: it } : it;
        return `<li${fit(44, 31)}>${t.term ? `<b>${rich(t.term)}.</b> ` : ""}${rich(t.text)}</li>`;
      }).join("");
      return `<div class="main fit">${headline(s.title, rich)}${s.intro ? para(s.intro, rich, "body intro") : ""}<ol class="items ${s.numbered === false ? "plain" : ""}">${items}</ol></div>${notesHtml(s, rich)}`;
    }
    case "quote":
      return `<div class="main fit">${s.title ? headline(s.title, rich, "small") : ""}<blockquote class="bq" id="bq-${ctx.i}"${fit(64, 42)}>“${rich(s.text)}”</blockquote><p class="bq-src"${fit(32, 26)}>${rich(s.source)}</p></div>${s.context ? `<aside class="margin"><div class="mnote mn" data-anchor="bq-${ctx.i}"${fit(31, 25)}>${rich(s.context)}</div></aside>` : ""}`;
    case "references": {
      const list = ctx.refChunk.map((r) => `<li id="refs-${ctx.refNo.get(r.id)}"${fit(28, 23)}><span class="rn">[${ctx.refNo.get(r.id)}]</span>${formatRef(r, rich)}</li>`).join("");
      return `<div class="wide fit">${headline(s.title ?? "References", rich, "small")}<ol class="refs">${list}</ol></div>`;
    }
    case "closing":
      return `<div class="close-main fit"><h1 class="close-title"${fit(124, 80)}>${rich(s.title)}</h1>${s.text ? `<p class="close-text"${fit(42, 34)}>${rich(s.text)}</p>` : ""}${s.contact ? `<p class="close-contact">${rich(s.contact)}</p>` : ""}</div>`;
  }
  return "";
}


const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];
const BALANCED = new Set(["text", "figure", "equation", "table", "theorem", "list"]);
const CONTENT = new Set([...BALANCED, "quote"]);

/**
 * The lecture's outline: its section slides (two or more), or else the runs of slide labels
 * (3 to 12 of them). Returns { names, numerals, at[j] = index of the current entry, starts }.
 */
function outlineOf(expanded) {
  const secs = expanded.filter((x) => x.s.layout === "section");
  const at = [], starts = new Set();
  if (secs.length >= 2) {
    const names = [], numerals = [];
    let k = -1, fresh = false;
    expanded.forEach((x, j) => {
      if (x.s.layout === "section") { names.push(x.s.name); numerals.push(String(x.n.section)); k = names.length - 1; fresh = true; }
      else if (fresh && CONTENT.has(x.s.layout)) { starts.add(j); fresh = false; }
      at.push(k);
    });
    return { names, numerals, at, starts, kind: "sections" };
  }
  const names = [];
  let k = -1;
  expanded.forEach((x, j) => {
    const l = CONTENT.has(x.s.layout) ? x.s.label : undefined;
    if (l && names.at(-1) !== l) { names.push(l); k = names.length - 1; starts.add(j); }
    at.push(CONTENT.has(x.s.layout) ? k : -1);
  });
  if (names.length < 3 || names.length > 12) return { names: [], numerals: [], at: expanded.map(() => -1), starts: new Set(), kind: "none" };
  return { names, numerals: names.map((_, i) => ROMAN[i]), at, starts, kind: "labels" };
}

/** The contents list with the current entry marked; long outlines show only its neighbours. */
function tocHtml(o, k, rich, cls, reach) {
  const n = o.names.length;
  let lo = 0, hi = n - 1;
  if (n > 7) { lo = Math.max(0, Math.min(k - reach, n - 1 - 2 * reach)); hi = Math.min(n - 1, lo + 2 * reach); }
  const items = [];
  if (lo > 0) items.push('<li class="more" data-d="9"><span class="n"></span><span class="t">…</span></li>');
  for (let j = lo; j <= hi; j++) items.push(`<li class="${j === k ? "on" : ""}" data-d="${Math.abs(j - k)}"><span class="n">${esc(o.numerals[j])}</span><span class="t">${rich(o.names[j])}</span></li>`);
  if (hi < n - 1) items.push('<li class="more" data-d="9"><span class="n"></span><span class="t">…</span></li>');
  return `<div class="${cls}"><span class="toc-label">Contents</span><ol>${items.join("")}</ol></div>`;
}

/** Margin rule, ❧ under the headline, a balanced body block, contents, watermark and drop cap. */
function dress(body, s, j, o, rich) {
  const k = o.at[j];
  if (s.layout === "section") return k >= 0 ? body + tocHtml(o, k, rich, "contents", 3) : body;
  if (!CONTENT.has(s.layout) || (s.layout === "figure" && s.wide)) return body;
  if (BALANCED.has(s.layout)) {
    const h = body.indexOf("</h1>") + 5;
    const aside = body.indexOf('<aside class="margin">');
    const end = (aside < 0 ? body.length : aside) - "</div>".length;
    body = `${body.slice(0, h)}<div class="hrule" aria-hidden="true"><span>❧</span></div><div class="mbody">${body.slice(h, end)}</div>${body.slice(end)}`;
  }
  // Drop caps open sections; with a label outline (no section slides) only the first one gets one.
  if (o.starts.has(j) && (o.kind === "sections" || j === Math.min(...o.starts))) {
    const first = s.layout === "text" ? paras(s.body)[0] : s.layout === "figure" ? s.body && paras(s.body)[0] : s.layout === "equation" || s.layout === "list" ? s.intro : null;
    // Only a plain opening letter gets a drop cap: not math, code, a quote mark, a citation or a digit.
    if (typeof first === "string" && /^[A-Za-zÀ-ɏ]/.test(first.trim()) && words(first) >= 16) body = body.replace(/<p class="body( intro)?"/, (m) => m.replace('class="body', 'class="body dropcap'));
  }
  if (k < 0) return body;
  const extra = `${tocHtml(o, k, rich, "mnote toc-m", 2).replace('class="mnote toc-m"', 'class="mnote toc-m" data-anchor="bottom"')}<div class="wm" data-anchor="none" aria-hidden="true">${esc(o.numerals[k])}</div>`;
  const close = body.lastIndexOf("</aside>");
  return close >= 0 ? body.slice(0, close) + extra + body.slice(close) : `${body}<aside class="margin">${extra}</aside>`;
}

function deckHtml(d, refs, cited, images) {
  const { labels, nums, refNo, ordered } = numberDeck(d, refs, cited);
  const errors = [];
  const ctx = { deck: d, labels, refNo, images, errors, math: false };
  const rich = makeRich(ctx);
  // Expand references slides into pages of perSlide entries.
  const expanded = [];
  d.slides.forEach((s, i) => {
    if (s.layout !== "references") return expanded.push({ s, n: nums[i], src: i });
    const per = s.perSlide ?? 7;
    for (let k = 0; k < ordered.length; k += per) expanded.push({ s: k ? { ...s, title: `${s.title ?? "References"} (continued)` } : s, n: nums[i], src: i, chunk: ordered.slice(k, k + per) });
  });
  const refSlide = new Map();
  expanded.forEach((x, j) => x.chunk?.forEach((r) => refSlide.set(refNo.get(r.id), j + 1)));
  const total = expanded.length;
  const outline = outlineOf(expanded);
  let section = null;
  const html = expanded
    .map((x, j) => {
      const s = x.s;
      if (s.layout === "section") section = { no: x.n.section, name: s.name };
      ctx.where = `slide ${x.src + 1} (${s.layout})`;
      ctx.i = j + 1;
      ctx.refChunk = x.chunk ?? [];
      const body = dress(slideBody(s, x.n, rich, ctx), s, j, outline, rich);
      const head = s.layout === "title" || s.layout === "closing" || s.layout === "section" ? "" : `<header class="head"><span>${section ? `<b>${section.no}</b>${rich(section.name)}` : ""}</span><span>${s.label ? rich(s.label) : ""}</span></header>`;
      const foot = s.layout === "title" ? "" : `<footer class="foot"><span class="ft">${rich(d.short ?? d.title)}${d.speaker ? `<span class="sep">·</span>${rich(d.speaker)}` : ""}</span><span class="pg">${j + 1} / ${total}</span></footer>`;
      const notes = s.notes ? `<template class="speaker-notes">${esc(s.notes)}</template>` : "";
      return `<section class="slide l-${s.layout}" data-i="${j + 1}">${head}${body}${foot}${notes}</section>`;
    })
    .join("\n");
  if (errors.length) return { errors };
  return { html, total, math: ctx.math, refSlide: Object.fromEntries(refSlide) };
}

// ---------------------------------------------------------------- fonts and CSS

/** Subset the text fonts to what the deck uses, if pyftsubset is installed; otherwise embed whole. */
function fonts(text, work) {
  const files = { serif: "EBGaramond.ttf", italic: "EBGaramond-Italic.ttf", mono: "JetBrainsMono.ttf" };
  const chars = new Set([...text, ..." !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~‘’“”–—…·•∎§¶†‡❦❧☙×−≈≠≤≥→←αβγδελμπσΣΔ"]);
  const unicodes = [...chars].map((c) => c.codePointAt(0).toString(16)).filter((h) => h.length <= 5).join(",");
  const out = {};
  let subset = true;
  mkdirSync(work, { recursive: true });
  for (const [k, f] of Object.entries(files)) {
    const src = join(ASSETS, "fonts", f);
    const dst = join(work, f);
    if (subset) {
      try {
        execFileSync("pyftsubset", [src, `--unicodes=${unicodes}`, "--layout-features=*", "--notdef-outline", "--name-IDs=*", `--output-file=${dst}`], { stdio: "ignore", timeout: 120000 });
      } catch {
        subset = false;
      }
    }
    out[k] = readFileSync(subset && existsSync(dst) ? dst : src).toString("base64");
  }
  return out;
}

function katexCss() {
  const css = readFileSync(join(ASSETS, "katex/katex.min.css"), "utf8");
  return css.replace(/src:url\(fonts\/([\w-]+)\.woff2\) format\("woff2"\)(?:,url\([^)]*\) format\("[\w]+"\))*/g, (_, name) => `src:url(data:font/woff2;base64,${readFileSync(join(ASSETS, "katex/fonts", `${name}.woff2`)).toString("base64")}) format("woff2")`);
}

function css(t, f, math) {
  return `
@font-face { font-family: "EB Garamond"; src: url(data:font/ttf;base64,${f.serif}) format("truetype"); font-weight: 400 800; font-style: normal; }
@font-face { font-family: "EB Garamond"; src: url(data:font/ttf;base64,${f.italic}) format("truetype"); font-weight: 400 800; font-style: italic; }
@font-face { font-family: "JetBrains Mono"; src: url(data:font/ttf;base64,${f.mono}) format("truetype"); font-weight: 100 800; }
${math ? katexCss() : ""}
:root { --paper: ${t.paper}; --paper-2: ${t.paper2}; --ink: ${t.ink}; --soft: ${t.soft}; --faint: ${t.faint}; --line: ${t.line}; --accent: ${t.accent}; --wash: ${t.wash}; --wm: ${t.wm};
  --L: 120px; --M: 1060px; --G: 84px; --S: 536px; --top: 128px; --bot: 132px; }
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { height: 100%; background: #2a2723; overflow: hidden; }
body { font-family: "EB Garamond", Garamond, Georgia, serif; color: var(--ink); -webkit-font-smoothing: antialiased; font-feature-settings: "onum" 1, "pnum" 1, "liga" 1, "kern" 1; }
#stage { position: fixed; left: 50%; top: 50%; width: ${W}px; height: ${H}px; transform-origin: center center; }
.slide { position: absolute; inset: 0; background: var(--paper); overflow: hidden; visibility: hidden; }
.slide.active { visibility: visible; }
${t.grain === null ? "" : `.slide::before { content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .5; mix-blend-mode: multiply; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='300' height='300'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='${t.grain}'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>"); }`}
code { font-family: "JetBrains Mono", ui-monospace, Menlo, monospace; font-size: .8em; letter-spacing: -.01em; font-feature-settings: normal; }
i, em { font-style: italic; }
b { font-weight: 600; }
.head { position: absolute; left: var(--L); right: var(--L); top: 56px; display: flex; justify-content: space-between; align-items: baseline; font-size: 27px; letter-spacing: .09em; font-variant-caps: all-small-caps; color: var(--soft); }
.head b { font-feature-settings: "lnum" 1; font-weight: 500; color: var(--accent); letter-spacing: 0; margin-right: .65em; font-variant-caps: normal; font-size: 1.12em; }
.foot { position: absolute; left: var(--L); right: var(--L); bottom: 46px; display: flex; justify-content: space-between; align-items: baseline; font-size: 25px; color: var(--soft); border-top: 1px solid var(--line); padding-top: 14px; }
.foot .ft { font-style: italic; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 1500px; }
.foot .sep { margin: 0 .7em; color: var(--faint); font-style: normal; }
.foot .pg { font-variant-numeric: oldstyle-nums tabular-nums; letter-spacing: .04em; }
.main, .wide { position: absolute; left: var(--L); top: var(--top); bottom: var(--bot); display: flex; flex-direction: column; overflow: hidden; }
.main { width: var(--M); }
.wide { right: var(--L); }
.margin { position: absolute; left: calc(var(--L) + var(--M) + var(--G)); width: var(--S); top: var(--top); bottom: var(--bot); }
.headline { font-weight: 400; line-height: 1.07; letter-spacing: -.012em; text-wrap: balance; margin-bottom: .5em; hanging-punctuation: first; flex: none; }
.main .headline { margin-bottom: .22em; }
.hrule { flex: none; display: flex; align-items: center; gap: 18px; margin: 0 0 34px; color: var(--accent); font-size: 30px; line-height: 1; }
.hrule::before, .hrule::after { content: ""; width: 110px; height: 1px; background: var(--ink); opacity: .75; }
.mbody { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.main ~ .margin::before { content: ""; position: absolute; left: calc(var(--G) / -2); top: 0; bottom: 0; width: 1px; background: var(--line); }
.toc-m { color: var(--soft); }
.toc-label { display: block; font-variant-caps: all-small-caps; letter-spacing: .12em; font-size: 25px; color: var(--faint); margin-bottom: 10px; }
.toc-m ol { list-style: none; border-top: 1px solid var(--line); padding-top: 12px; }
.toc-m li { display: flex; gap: 14px; align-items: baseline; font-size: 25px; line-height: 1.6; font-variant-caps: all-small-caps; letter-spacing: .08em; color: var(--faint); }
.toc-m li .n { flex: none; width: 2.3em; text-align: right; font-style: italic; letter-spacing: 0; font-variant-caps: normal; font-feature-settings: "lnum" 1; }
.toc-m li.on { color: var(--ink); }
.toc-m li.on .n { color: var(--accent); }
.toc-m li.on .t { box-shadow: inset 0 -2px 0 var(--accent); }
.toc-m.short li:not([data-d="0"]):not([data-d="1"]) { display: none; }
.toc-m.gone { display: none; }
.wm { position: absolute; right: 0; padding-right: .2em; line-height: .78; font-style: italic; color: var(--wm); font-feature-settings: "lnum" 1; white-space: nowrap; pointer-events: none; text-align: right; }
.body.dropcap::first-letter { float: left; font-size: 3.15em; line-height: .8; padding: .07em .08em 0 0; color: var(--accent); font-weight: 500; }
.headline.small { margin-bottom: .45em; }
.body { line-height: 1.42; text-wrap: pretty; hanging-punctuation: first; flex: none; }
.body + .body { margin-top: .55em; }
.intro { margin-bottom: .7em; }
.where { margin-top: .7em; color: var(--ink); }
sup.sn { font-size: .6em; line-height: 0; vertical-align: .6em; color: var(--accent); font-feature-settings: "lnum" 1; margin-left: .05em; }
.mnote { position: absolute; left: 0; right: 0; line-height: 1.4; color: var(--soft); text-wrap: pretty; }
.mnote .k { color: var(--accent); font-feature-settings: "lnum" 1; font-size: .78em; vertical-align: .34em; margin-right: .32em; }
.mnote i, .mnote b { color: var(--ink); }
.cap { font-style: italic; }
.cap-no { font-style: normal; font-weight: 500; color: var(--ink); font-variant-caps: all-small-caps; letter-spacing: .08em; font-size: 1.06em; margin-right: .2em; }
.cap.below { margin-top: 18px; color: var(--soft); line-height: 1.4; flex: none; }
.cites { white-space: nowrap; color: var(--accent); }
a.cite { color: var(--accent); text-decoration: none; font-feature-settings: "lnum" 1; }
a.cite:hover { text-decoration: underline; text-underline-offset: 3px; }
.xref, .cap-no, .thm-lab, .sec-no, .eqno, .rn { white-space: nowrap; font-feature-settings: "lnum" 1, "pnum" 1; }
/* title */
.title-main { position: absolute; left: var(--L); top: 150px; bottom: 120px; width: 1110px; display: flex; flex-direction: column; justify-content: center; overflow: hidden; }
.title-main.solo { width: 1500px; }
.kicker { font-size: 30px; letter-spacing: .12em; font-variant-caps: all-small-caps; color: var(--soft); margin-bottom: 34px; }
.t-title { font-weight: 400; line-height: .99; letter-spacing: -.022em; text-wrap: balance; }
.t-sub { margin-top: .8em; font-style: italic; color: var(--soft); line-height: 1.3; text-wrap: balance; }
.t-by { margin-top: 72px; }
.t-who { font-size: 38px; line-height: 1.3; }
.t-aff { font-size: 32px; color: var(--soft); line-height: 1.35; }
.t-meta { margin-top: 14px; font-size: 28px; letter-spacing: .08em; font-variant-caps: all-small-caps; color: var(--soft); }
.vline { position: absolute; left: calc(var(--L) + var(--M) + var(--G) - 44px); top: 260px; bottom: 260px; width: 1px; background: var(--line); }
.margin.abstract { top: 250px; bottom: 200px; }
.ab { display: block; font-variant-caps: all-small-caps; letter-spacing: .1em; color: var(--ink); margin-bottom: 10px; }
/* section */
.sec-main { position: absolute; left: var(--L); width: calc(var(--M) + 40px); top: 120px; bottom: 150px; display: flex; flex-direction: column; justify-content: center; overflow: hidden; }
.sec-no { font-size: 320px; line-height: .8; font-style: italic; color: var(--accent); font-feature-settings: "lnum" 1; margin-left: -.04em; }
.sec-name { margin-top: 34px; font-size: 32px; letter-spacing: .12em; font-variant-caps: all-small-caps; color: var(--soft); display: flex; align-items: center; gap: 22px; }
.sec-name::after { content: ""; flex: 0 0 160px; height: 1px; background: var(--ink); opacity: .75; }
.sec-title::after { content: "❧"; display: block; font-size: 40px; line-height: 1; color: var(--accent); margin-top: 28px; }
.contents { position: absolute; left: calc(var(--L) + var(--M) + var(--G)); width: var(--S); top: 50%; transform: translateY(-50%); }
.contents::before { content: ""; position: absolute; left: calc(var(--G) / -2); top: -40px; bottom: -40px; width: 1px; background: var(--line); }
.contents ol { list-style: none; border-top: 1px solid var(--ink); }
.contents li { display: flex; gap: 22px; align-items: baseline; padding: 16px 0; border-bottom: 1px solid var(--line); font-size: 36px; line-height: 1.25; color: var(--faint); }
.contents li .n { flex: none; width: 1.6em; font-style: italic; font-feature-settings: "lnum" 1; }
.contents li.on { color: var(--ink); }
.contents li.on .n { color: var(--accent); }
.contents li.on .t::after { content: "\\00a0\\00a0←"; color: var(--accent); font-size: .8em; }
.sec-title { margin-top: 30px; font-weight: 400; line-height: 1.04; letter-spacing: -.016em; text-wrap: balance; }
.sec-lede { margin-top: .9em; font-style: italic; color: var(--soft); line-height: 1.35; text-wrap: pretty; max-width: 1150px; }
/* figure */
.fig { flex: 1 1 0; min-height: 200px; margin: 18px 7px 7px; display: flex; padding: 22px; border: 1px solid var(--ink); outline: 1px solid var(--ink); outline-offset: 6px; background: var(--paper-2); }
.fig img { width: 100%; height: 100%; min-height: 0; object-fit: contain; object-position: center; display: block; }
.wide .fig img { object-position: center top; }
/* equations */
.eqs { display: flex; flex-direction: column; gap: .3em; margin: .2em 0; flex: none; }
.eqrow { display: flex; align-items: center; gap: 24px; }
.eqbody { flex: 1; min-width: 0; overflow: hidden; display: flex; justify-content: center; }
.eqbody .katex-display { margin: .2em 0; }
.eqno { flex: none; width: 3.2em; text-align: right; font-size: .66em; color: var(--soft); font-feature-settings: "lnum" 1; }
.katex { font-size: 1.08em; color: var(--ink); }
.body .katex, .mnote .katex, li .katex, td .katex, .thm-st .katex, .proof .katex { font-size: 1em; }
/* table */
.tablewrap { flex: none; overflow: hidden; }
.tbl { border-collapse: collapse; width: 100%; }
.l-table .main .tablewrap { margin-top: .1em; }
.tbl th { font-weight: 400; font-variant-caps: all-small-caps; letter-spacing: .08em; color: var(--soft); font-size: .82em; padding: 0 .7em .35em 0; border-bottom: 1.5px solid var(--ink); vertical-align: bottom; }
.tbl td { padding: .36em .7em .36em 0; line-height: 1.28; border-bottom: 1px solid var(--line); vertical-align: baseline; }
.tbl tr:last-child td { border-bottom: 1.5px solid var(--ink); }
.tbl .a-r { text-align: right; } .tbl .a-c { text-align: center; } .tbl .a-l { text-align: left; }
.tbl th:last-child, .tbl td:last-child { padding-right: 0; }
.tbl td.num { font-feature-settings: "lnum" 1, "tnum" 1; }
.tbl tr.hi td { background: var(--wash); color: var(--ink); font-weight: 500; }
.tbl tr.hi td:first-child { box-shadow: inset 3px 0 0 var(--accent); padding-left: .5em; }
.tnote { margin-top: 16px; color: var(--soft); line-height: 1.4; flex: none; }
/* theorem */
.thm { border-left: 2px solid var(--accent); padding: .1em 0 .1em 36px; flex: none; }
.thm-st { line-height: 1.42; font-style: italic; text-wrap: pretty; }
.thm.upright .thm-st { font-style: normal; }
.thm-lab { font-style: normal; font-variant-caps: all-small-caps; letter-spacing: .07em; font-weight: 500; color: var(--accent); font-size: 1.08em; }
.thm-name { font-style: normal; color: var(--soft); }
.thm-dot { font-style: normal; }
.proof { margin-top: .8em; line-height: 1.42; color: var(--ink); text-wrap: pretty; }
.qed { margin-left: .4em; color: var(--soft); }
/* list */
.items { list-style: none; counter-reset: l; flex: none; }
.items li { counter-increment: l; position: relative; padding-left: 2em; line-height: 1.38; text-wrap: pretty; }
.items li + li { margin-top: .55em; }
.items li::before { content: counter(l, lower-roman) "."; position: absolute; left: 0; width: 1.55em; text-align: right; font-style: italic; color: var(--accent); }
.items.plain li::before { content: "–"; font-style: normal; }
.items li b { font-weight: 600; }
/* quote */
.bq { font-style: italic; line-height: 1.3; text-wrap: balance; text-indent: -.42em; padding-left: .42em; flex: none; margin-top: 40px; }
.bq-src { margin-top: 28px; color: var(--soft); flex: none; }
.l-quote .main { justify-content: center; }
/* references */
.refs { list-style: none; columns: 2; column-gap: 96px; }
.refs li { break-inside: avoid; position: relative; padding-left: 2.1em; line-height: 1.4; margin-bottom: .8em; text-wrap: pretty; transition: background .4s; }
.refs .rn { position: absolute; left: 0; color: var(--accent); font-feature-settings: "lnum" 1; }
.refs .ref-id { font-family: "JetBrains Mono", monospace; font-size: .74em; word-break: break-all; color: var(--soft); font-feature-settings: normal; }
.refs li.flash { background: var(--wash); box-shadow: 0 0 0 10px var(--wash); }
/* closing */
.close-main { position: absolute; left: var(--L); right: var(--L); top: 150px; bottom: 170px; display: flex; flex-direction: column; justify-content: center; overflow: hidden; }
.close-title { font-weight: 400; line-height: 1.02; letter-spacing: -.02em; text-wrap: balance; max-width: 1500px; }
.close-text { margin-top: .8em; font-style: italic; color: var(--soft); line-height: 1.35; max-width: 1200px; text-wrap: pretty; }
.close-contact { margin-top: 48px; font-size: 32px; letter-spacing: .06em; font-variant-caps: all-small-caps; color: var(--accent); }
/* motion */
html.anim .slide.active .main > *, html.anim .slide.active .wide > *, html.anim .slide.active .title-main > *, html.anim .slide.active .sec-main > *, html.anim .slide.active .close-main > * { animation: rise .8s cubic-bezier(.2,.7,.2,1) both; }
html.anim .slide.active .margin > *, html.anim .slide.active .contents { animation: fade .9s ease both; animation-delay: .45s; }
${Array.from({ length: 8 }, (_, k) => `html.anim .slide.active :is(.main, .wide, .title-main, .sec-main, .close-main) > :nth-child(${k + 2}) { animation-delay: ${(k + 1) * 0.11}s; }`).join("\n")}
@keyframes rise { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: none; } }
@keyframes fade { from { opacity: 0; } to { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { html.anim .slide * { animation: none !important; } }
@page { size: ${W}px ${H}px; margin: 0; }
@media print {
  html, body { background: var(--paper); overflow: visible; height: auto; }
  #stage { position: static; transform: none !important; width: ${W}px; height: auto; }
  .slide { position: relative; visibility: visible; width: ${W}px; height: ${H}px; break-after: page; }
  .slide::before { display: none; }
  html.anim .slide * { animation: none !important; }
}`;
}

// In-page runtime: stage scaling, navigation, sidenote placement and the readable-size fit check.
const JS = `
const W = ${W}, H = ${H};
const q = new URLSearchParams(location.search);
const exporting = q.has("slide") || q.has("still");
if (!exporting && !matchMedia("(prefers-reduced-motion: reduce)").matches) document.documentElement.classList.add("anim");
const slides = [...document.querySelectorAll(".slide")];
const stage = document.getElementById("stage");
const REFSLIDE = JSON.parse(document.getElementById("refslide").textContent);
function fitStage() { const s = Math.min(innerWidth / W, innerHeight / H); stage.style.transform = "translate(-50%, -50%) scale(" + s + ")"; }
let cur = 0;
function show(n, keepHash) {
  cur = Math.max(0, Math.min(slides.length - 1, n));
  slides.forEach((el, i) => el.classList.toggle("active", i === cur));
  if (!keepHash && location.hash !== "#" + (cur + 1)) history.replaceState(null, "", location.pathname + location.search + "#" + (cur + 1));
}
const fromHash = () => { const m = /^#(\\d+)$/.exec(location.hash); return m ? +m[1] - 1 : 0; };
addEventListener("resize", fitStage);
addEventListener("hashchange", () => show(fromHash(), true));
addEventListener("keydown", (e) => {
  if (["ArrowRight", "PageDown", " ", "Enter"].includes(e.key)) { e.preventDefault(); show(cur + 1); }
  else if (["ArrowLeft", "PageUp", "Backspace"].includes(e.key)) { e.preventDefault(); show(cur - 1); }
  else if (e.key === "Home") show(0);
  else if (e.key === "End") show(slides.length - 1);
});
document.addEventListener("click", (e) => {
  const a = e.target.closest("a.cite");
  if (a) {
    e.preventDefault();
    const n = a.dataset.ref;
    show((REFSLIDE[n] || slides.length) - 1);
    const li = document.getElementById("refs-" + n);
    if (li) { li.classList.remove("flash"); void li.offsetWidth; li.classList.add("flash"); setTimeout(() => li.classList.remove("flash"), 2400); }
    return;
  }
  if (e.target.closest("a")) return;
  show(cur + (e.clientX > innerWidth / 4 ? 1 : -1));
});
let tx = null;
document.addEventListener("touchstart", (e) => { tx = e.touches[0].clientX; }, { passive: true });
document.addEventListener("touchend", (e) => { if (tx === null) return; const dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) show(cur + (dx < 0 ? 1 : -1)); tx = null; });

// Sidenotes sit beside their marker, captions beside their figure or table; they never overlap.
function placeMargin(sl) {
  const aside = sl.querySelector(".margin");
  if (!aside) return true;
  const k = sl.getBoundingClientRect().width / W;
  const top0 = aside.getBoundingClientRect().top;
  const gap = 30;
  const kids = [...aside.children].filter((el) => !el.classList.contains("gone"));
  // The contents list sits at the foot of the margin; notes and captions go above it.
  let limit = aside.clientHeight;
  for (const el of kids.filter((e) => e.dataset.anchor === "bottom")) { limit -= el.offsetHeight; el.style.top = limit + "px"; limit -= gap + 14; }
  const items = kids.filter((e) => e.dataset.anchor !== "bottom" && e.dataset.anchor !== "none").map((el, i) => {
    const a = el.dataset.anchor;
    let want = 0;
    if (a && a !== "top") {
      const target = a.startsWith("sn-") ? sl.querySelector('sup.sn[data-n="' + a.slice(3) + '"]') : sl.querySelector("#" + a);
      if (target) want = (target.getBoundingClientRect().top - top0) / k - (a.startsWith("sn-") ? 10 : 4);
    }
    return { el, want: Math.max(0, want), h: el.offsetHeight, i };
  }).sort((x, y) => x.want - y.want || x.i - y.i);
  let y = 0;
  for (const it of items) { it.y = Math.max(it.want, y); y = it.y + it.h + gap; }
  let lim = limit;
  for (let i = items.length - 1; i >= 0; i--) { items[i].y = Math.min(items[i].y, lim - items[i].h); lim = items[i].y - gap; }
  items.forEach((it) => { it.el.style.top = it.y + "px"; });
  return limit >= 0 && (!items.length || items[0].y >= -1);
}
// When the body block is short, move it down towards the optical centre; the headline stays put.
function balance(sl) {
  const mb = sl.querySelector(".mbody");
  if (!mb) return;
  mb.style.paddingTop = "0px";
  const kids = [...mb.children];
  if (!kids.length || mb.querySelector(".fig")) return;
  const k = sl.getBoundingClientRect().width / W;
  const free = (mb.getBoundingClientRect().bottom - Math.max(...kids.map((c) => c.getBoundingClientRect().bottom))) / k;
  if (free > 90) mb.style.paddingTop = Math.round(Math.min(free * 0.42, 200)) + "px";
}
// The faint section numeral goes in the largest empty stretch of the margin, never under text;
// if there is no room for it at a useful size, it is left out on that slide.
function watermark(sl) {
  const wm = sl.querySelector(".wm");
  if (!wm) return;
  const aside = wm.parentElement, full = aside.clientHeight, pad = 44;
  const used = [...aside.children].filter((e) => e !== wm && !e.classList.contains("gone") && e.offsetHeight).map((e) => [e.offsetTop, e.offsetTop + e.offsetHeight]).sort((p, r) => p[0] - r[0]);
  let best = [0, 0], y = 0;
  for (const [t, b] of used) { if (t - y > best[1] - best[0]) best = [y, t]; y = Math.max(y, b); }
  if (full - y > best[1] - best[0]) best = [y, full];
  const room = best[1] - best[0] - 2 * pad;
  let size = Math.min(420, room / 0.8);
  wm.style.display = "";
  wm.style.fontSize = size + "px";
  if (wm.scrollWidth > aside.clientWidth) { size = size * aside.clientWidth / wm.scrollWidth; wm.style.fontSize = size + "px"; }
  if (size < 200) { wm.style.display = "none"; return; }
  wm.style.top = Math.round(best[0] + pad + (room - size * 0.8) / 2) + "px";
}
function mainBad(sl) {
  const bad = [];
  for (const b of sl.querySelectorAll(".fit")) if (b.scrollHeight > b.clientHeight + 1 || b.scrollWidth > b.clientWidth + 1) bad.push("main column");
  for (const el of sl.querySelectorAll(".hcheck, .headline")) if (el.scrollWidth > el.clientWidth + 1) bad.push(el.classList.contains("eqbody") ? "an equation is too wide" : el.classList.contains("tablewrap") ? "the table is too wide" : "a headline word is too long");
  return bad;
}
// Shrink a group of elements together, each from its own starting size, until ok() or all reach their minimum.
function shrink(els, ok) {
  if (!els.length) return ok();
  const start = els.map((el) => parseFloat(el.style.fontSize) || +el.dataset.max);
  for (let t = 1; ; t -= 0.02) {
    els.forEach((el, k) => { el.style.fontSize = Math.max(+el.dataset.min, Math.round(start[k] * t * 2) / 2) + "px"; });
    if (ok()) return true;
    if (els.every((el) => parseFloat(el.style.fontSize) <= +el.dataset.min)) return false;
  }
}
// Each equation shrinks on its own to fit the width, then the main column as a whole to fit the
// height, then the margin notes to fit beside their anchors. So one wide formula or one long
// note never shrinks the rest of the slide.
function layout(sl) {
  const all = [...sl.querySelectorAll("[data-max]")];
  all.forEach((el) => { el.style.fontSize = el.dataset.max + "px"; });
  const aside = sl.querySelector(".margin");
  const side = all.filter((el) => aside && aside.contains(el));
  const main = all.filter((el) => !side.includes(el));
  for (const row of sl.querySelectorAll(".eqrow")) { const b = row.querySelector(".eqbody"); shrink([row], () => b.scrollWidth <= b.clientWidth + 1); }
  shrink(main, () => !mainBad(sl).length);
  const bad = mainBad(sl);
  balance(sl);
  // The contents list gives way first: shorter, then gone; only then do the notes shrink.
  const toc = sl.querySelector(".toc-m");
  let ok = placeMargin(sl);
  if (!ok && toc) { toc.classList.add("short"); ok = placeMargin(sl); }
  if (!ok && toc) { toc.classList.add("gone"); ok = placeMargin(sl); }
  if (!ok && !shrink(side, () => placeMargin(sl))) bad.push("margin notes");
  watermark(sl);
  return bad;
}
fitStage();
show(((+q.get("slide")) || fromHash() + 1) - 1, q.has("slide"));
document.fonts.ready.then(() => {
  const report = [];
  slides.forEach((sl, i) => { const bad = layout(sl); if (bad.length) report.push((i + 1) + ":" + [...new Set(bad)].join("|")); });
  document.body.dataset.overflow = report.join(";");
  document.body.dataset.ready = "1";
});
addEventListener("beforeprint", () => slides.forEach((s) => s.classList.add("active")));
addEventListener("afterprint", () => show(cur, true));
`;

// ---------------------------------------------------------------- images

/** In-browser: decode each image and re-encode it at most 2000 px wide. */
const SHRINK = String.raw`
const JOBS = JSON.parse(document.getElementById("jobs").textContent);
(async () => {
  const out = [];
  for (const J of JOBS) out.push(await new Promise((ok) => {
    const im = new Image();
    im.onerror = () => ok({ error: true });
    im.onload = () => {
      const w = Math.min(J.max, im.naturalWidth), h = Math.round(im.naturalHeight * w / im.naturalWidth);
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, w, h);
      let alpha = false; const d = x.getImageData(0, 0, Math.min(w, 400), Math.min(h, 400)).data;
      for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { alpha = true; break; }
      ok({ w, h, data: c.toDataURL(alpha || J.png ? "image/png" : "image/jpeg", 0.88) });
    };
    im.src = J.src;
  }));
  const pre = document.createElement("pre"); pre.id = "o"; pre.textContent = JSON.stringify(out);
  document.body.replaceChildren(pre);
})();
`;

const NO_START = "deck.html is ready, but Chrome is installed and could not start, so there is no fit check, PNGs or PDF yet. If your agent runs commands in a sandbox, run this build command again with Chrome allowed (outside the sandbox).";

async function prepareImages(d, baseDir, outDir, chrome, state) {
  const map = new Map();
  const list = [...new Set(d.slides.filter((s) => s.layout === "figure").map((s) => s.image))];
  if (!list.length) return map;
  const dir = join(outDir, "assets");
  mkdirSync(dir, { recursive: true });
  const jobs = [];
  const used = new Set();
  for (const src of list) {
    const from = resolve(baseDir, src);
    const ext = extname(from).toLowerCase();
    let stem = basename(from, extname(from)).replace(/[^\w-]/g, "-").slice(0, 40) || "figure";
    while (used.has(stem)) stem += "-x";
    used.add(stem);
    if (ext === ".svg" || ext === ".gif" || !chrome) {
      copyFileSync(from, join(dir, stem + ext));
      map.set(src, `data:${IMG[ext]};base64,${readFileSync(from).toString("base64")}`);
    } else jobs.push({ src, stem, job: { src: pathToFileURL(from).href, max: 2000, png: ext === ".png" } });
  }
  if (jobs.length) {
    const page = join(outDir, ".images.html");
    writeFileSync(page, `<!doctype html><meta charset="utf-8"><body><script type="application/json" id="jobs">${JSON.stringify(jobs.map((j) => j.job)).replace(/</g, "\\u003c")}</script><script>${SHRINK}</script>`);
    const dom = await chromeRun(chrome, ["--headless=new", "--disable-gpu", "--allow-file-access-from-files", `--virtual-time-budget=${15000 + jobs.length * 4000}`, "--dump-dom", pathToFileURL(page).href], outDir, (o) => o.includes('<pre id="o">'), 300000);
    if (dom === null) {
      // Chrome didn't start: embed the figures as they are and report it after deck.html is written.
      state.broken = true;
      rmSync(page, { force: true });
      for (const j of jobs) {
        const from = resolve(baseDir, j.src), ext = extname(from).toLowerCase();
        copyFileSync(from, join(dir, j.stem + ext));
        map.set(j.src, `data:${IMG[ext]};base64,${readFileSync(from).toString("base64")}`);
      }
      return map;
    }
    rmSync(page, { force: true });
    const m = /<pre id="o">([\s\S]*?)<\/pre>/.exec(dom);
    if (!m) fail(1, "Chrome could not read the figures; check they are PNG, JPEG or WebP files.");
    const res = JSON.parse(m[1].replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"));
    res.forEach((r, k) => {
      const j = jobs[k];
      if (r.error) fail(1, `cannot decode image ${j.src}; export it as PNG or JPEG.`);
      const isPng = r.data.startsWith("data:image/png");
      writeFileSync(join(dir, `${j.stem}.${isPng ? "png" : "jpg"}`), Buffer.from(r.data.split(",")[1], "base64"));
      map.set(j.src, r.data);
    });
  }
  return map;
}

// ---------------------------------------------------------------- main

async function main() {
  const args = process.argv.slice(2);
  const noExport = args.includes("--no-export");
  const [input, out] = args.filter((a) => !a.startsWith("--"));
  if (!input || !out) fail(1, "usage: node build.mjs <deck.json> <output folder> [--no-export]");
  let d;
  try {
    d = JSON.parse(readFileSync(input, "utf8"));
  } catch (e) {
    fail(1, `cannot read ${input}: ${e.message}`);
  }
  const baseDir = dirname(resolve(input));
  const { errors, refs, cited } = validate(d, baseDir);
  const colours = resolvePalette(d);
  if (d && typeof d === "object" && !Array.isArray(d)) errors.push(...colours.errors);
  for (const w of colours.warnings) console.error(`warning: ${w}`);
  if (errors.length) fail(1, `deck.json has problems:\n- ${errors.join("\n- ")}`);

  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  const chrome = noExport ? null : findChrome();
  const state = { broken: false };
  const images = await prepareImages(d, baseDir, outDir, chrome, state);
  const built = deckHtml(d, refs, cited ?? [], images);
  if (built.errors) fail(1, `deck.json has problems:\n- ${built.errors.join("\n- ")}`);
  const work = join(outDir, ".fonts");
  const f = fonts(JSON.stringify(d) + JSON.stringify(refs), work);
  rmSync(work, { recursive: true, force: true });
  const htmlPath = join(outDir, "deck.html");
  writeFileSync(
    htmlPath,
    `<!doctype html><html lang="${esc(d.lang ?? "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.title)}</title><style>${css(colours.tokens, f, built.math)}</style></head><body><div id="stage">${built.html}</div><script type="application/json" id="refslide">${JSON.stringify(built.refSlide)}</script><script>${JS}</script></body></html>`,
  );
  console.log(`deck.html (${built.total} slides${built.math ? ", math typeset with KaTeX" : ""})`);
  if (noExport) return;
  if (!chrome) fail(2, "deck.html is ready, but the fit check, PNGs and PDF need Google Chrome or Chromium. Install Chrome from https://www.google.com/chrome/ or set CHROME_PATH, then run again.");

  const url = pathToFileURL(htmlPath).href;
  const flags = ["--headless=new", "--disable-gpu", "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=6000", `--window-size=${W},${H}`];
  if (state.broken) fail(2, NO_START);
  const dom = await chromeRun(chrome, [...flags, "--dump-dom", `${url}?still`], outDir, (o) => /data-ready="1"/.test(o), 120000);
  if (dom === null) fail(2, NO_START);
  const over = /data-overflow="([^"]*)"/.exec(dom)?.[1] ?? "";

  // Images from an earlier, longer build would otherwise linger.
  rmSync(join(outDir, "slides"), { recursive: true, force: true });
  mkdirSync(join(outDir, "slides"), { recursive: true });
  // Four Chrome processes at a time; each one renders one slide.
  // Three Chrome processes at a time; each one renders one slide.
  const queue = Array.from({ length: built.total }, (_, k) => k + 1);
  const missing = [];
  await Promise.all(Array.from({ length: 3 }, async () => {
    for (let i = queue.shift(); i; i = queue.shift()) {
      const png = join(outDir, "slides", `slide-${String(i).padStart(2, "0")}.png`);
      const ok = () => existsSync(png);
      if ((await chromeRun(chrome, [...flags, `--screenshot=${png}`, `${url}?slide=${i}`], outDir, ok, 90000)) === null) missing.push(i);
    }
  }));
  if (missing.length) fail(2, `Chrome could not render slide ${missing.sort((a, b) => a - b).join(", ")}. deck.html is ready; run the build again.`);
  console.log(`slides/slide-01.png … slide-${String(built.total).padStart(2, "0")}.png`);
  const pdf = join(outDir, "deck.pdf");
  rmSync(pdf, { force: true });
  if ((await chromeRun(chrome, ["--headless=new", "--disable-gpu", "--virtual-time-budget=6000", "--no-pdf-header-footer", `--print-to-pdf=${pdf}`, `${url}?still`], outDir, () => existsSync(pdf), 180000)) === null) fail(2, "Chrome could not write deck.pdf. deck.html and the PNGs are ready; run the build again.");
  console.log("deck.pdf");

  if (over) {
    const lines = over.split(";").map((x) => {
      const [n, what] = x.split(":");
      return `- slide ${n}: ${what.split("|").join(", ")} doesn't fit even at the smallest readable size`;
    });
    fail(3, `Some slides don't fit. Shorten them (fewer words, rows or notes, or split the slide) and run again:\n${lines.join("\n")}`);
  }
  console.log(`Done: ${outDir}`);
}

main();
