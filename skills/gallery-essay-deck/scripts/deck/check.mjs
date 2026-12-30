// sketo-shared deck 1.4.1 sha256:dcb66e41e92dad3692889077e86870ce15704f75e5da4754bd2e8188f83598a9: copied from skills/_shared; edit there and re-sync
// The deck checks: the shared lint (contrast on the exact text-free background, overflow, text
// collisions, the style's safe area, fonts) plus the deck's own checks, judged on what exportDeck
// measured. A failing deck exits 3 and the report names the slide.
//
//   import { exportDeck } from "./deck/export.mjs";
//   import { checkDeck } from "./deck/check.mjs";
//   const ex = await exportDeck({ html: result.htmlPath, out });
//   const report = await checkDeck({ out, probes: ex.probes, style, deck: result });   // result: buildDeck's
//   process.exitCode = report.verdict === "fail" ? 3 : 0;
//
// Deck checks (ids beside lint's C1-C12):
//   D1 placeholders in visible text: lorem ipsum, TODO/TBD/XXX, {{…}}, [Your name]-style prompts
//      (notes may say anything)
//   D2 the PDF has one page per slide, and every page whose slide shows text draws text (no raster)
//   D3 nothing loads from the network (src, srcset, url(), @import, poster, data, link href, requests);
//      an <a href> out of the deck is only a warning
//   D4 every declared @font-face loaded          D5 ornaments: data-ornament="overlap" may cover at most
//   8% of a text box and no glyph ink; any other ornament over text fails
//   D6 minimum type at 1920×1080: 24 px, or 18 px inside [data-role="footnote"]
//   D7 runtime smoke test: → from slide 1 reaches the last slide's last step, one step per press
//   D8 every image loaded                        D9 no text clipped by its box or the slide
//   D10 chart marks (data-mark) reach 3:1 against the ground under them
//   D11 display line clearance: stacked lines of display type (48 px and up, rotated text within its own
//   element) keep their glyph ink apart; closer than 0.08 em is a taste note
// Lettered art (data-lint="art" with text, e.g. overprint copies) is held to the safe area (C4), the
// slide (D9; data-bleed opts out of both), the minimum type (D6) and other lettered art (C3; copies that
// share a data-art-group may overprint each other).
// Importing this module registers the export and checks as runCli's after-build step (skipped with
// --no-export; exit 2 when Chrome is missing, deck.html is still written).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { join, resolve } from "node:path";
import { findChrome } from "../chrome.mjs";
import { lint } from "../sketo-lint/lint.mjs";
import { renderMarkdown, writeReports } from "../sketo-lint/report.mjs";
import { decodePng } from "../sketo-lint/png.mjs";
import { contrast } from "../sketo-lint/color.mjs";
import { addAfterBuild } from "./build.mjs";
import { STAGE, exportDeck, meet, ornamentHits, removeProbes } from "./export.mjs";

export const MIN_TYPE = { body: 24, footnote: 18 };
export const OVERLAP_MAX = 0.08;
// a chart mark (bar, line, dot) carries data: 3:1 against the ground it is drawn on (WCAG 1.4.11)
export const MARK_MIN = 3;
// D11: glyph ink of one display line may come no closer than this to the next line's (px; below 0 is overlap)
export const INK_MIN = -0.5;
// D11 taste note: stacked display lines whose ink comes closer than this share of the larger size (a
// comma at a line end reads as an accent on the capital below); a warning, never a failure
export const INK_CLOSE_EM = 0.08;
// Known placeholders only, so ordinary writing passes ("[sic]", "[the volunteers]", "[Smith 2020]", "[1]",
// "option a small team"): lorem ipsum; TODO, TBD and XXX as words; {{…}} template slots; and a bracket that
// starts with a prompt word ("[Your name]", "[Insert chart]", "[Company]", "[Date]", "[Presentation Title]").
export const PROMPT_WORDS = ["your", "insert", "add", "enter", "type", "company", "client", "brand", "product", "date", "name", "title", "subtitle", "headline",
  "presentation", "author", "speaker", "presenter", "email", "e-mail", "phone", "address", "website", "url", "logo", "image", "photo", "picture", "chart",
  "graph", "quote", "number", "amount", "placeholder", "text", "here", "tbd", "todo", "xxx", "标题", "名称", "姓名", "日期", "公司", "título", "nombre", "titre", "nom"];
export const PLACEHOLDERS = [
  /\blorem\s+ipsum\b/i,
  /\b(?:TODO|TBD|tbd|XXX)\b/,
  /\{\{[^{}]*\}\}/,
  new RegExp(String.raw`\[\s*(?:${PROMPT_WORDS.join("|")})(?![\p{L}\p{N}])[^\]]*\]`, "iu"),
];
export const DECK_CHECKS = {
  D1: "Placeholders", D2: "PDF pages", D3: "No external URLs", D4: "Fonts declared and loaded", D5: "Ornaments over text",
  D6: "Minimum type (deck)", D7: "Runtime smoke test", D8: "Images loaded", D9: "Clipped text", D10: "Chart mark contrast", D11: "Display line clearance",
};

const pass = (id, extra = {}) => ({ id, status: "pass", ...extra });
const fail = (id, where, message, fix, extra = {}) => ({ id, status: "fail", where, message, fix, ...extra });
const q = (t) => `"${String(t ?? "").replace(/\s+/g, " ").trim().slice(0, 60)}"`;
const r1 = (v) => Math.round(v * 10) / 10;

// ---------------------------------------------------------------- PDF facts

/** The objects of a PDF: number -> { dict, stream (raw bytes) }. Enough for Chrome's (Skia) PDFs. */
export function pdfObjects(buf) {
  const s = buf.toString("latin1");
  const objs = new Map();
  const re = /(\d+)\s+\d+\s+obj\b/g;
  let m;
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length;
    const endobj = s.indexOf("endobj", start);
    const st = /\bstream\r?\n/g;
    st.lastIndex = start;
    const sm = st.exec(s);
    if (sm && (endobj < 0 || sm.index < endobj)) {
      const dict = s.slice(start, sm.index);
      const ds = sm.index + sm[0].length;
      const len = /\/Length\s+(\d+)\b(?!\s+\d+\s+R)/.exec(dict);
      const de = len ? ds + Number(len[1]) : s.indexOf("endstream", ds);
      objs.set(Number(m[1]), { dict, stream: buf.subarray(ds, de) });
      const after = s.indexOf("endobj", de);
      re.lastIndex = after < 0 ? de : after;
    } else {
      objs.set(Number(m[1]), { dict: s.slice(start, endobj < 0 ? undefined : endobj), stream: null });
      if (endobj < 0) break;
      re.lastIndex = endobj;
    }
  }
  return objs;
}
const refOf = (dict, key) => { const m = new RegExp(`/${key}\\s+(\\d+)\\s+\\d+\\s+R`).exec(dict); return m ? Number(m[1]) : null; };
const refsIn = (text) => [...String(text).matchAll(/(\d+)\s+\d+\s+R/g)].map((m) => Number(m[1]));
function decodeStream(o) {
  if (!o?.stream) return "";
  if (/\/FlateDecode/.test(o.dict)) { try { return inflateSync(o.stream).toString("latin1"); } catch { return ""; } }
  return o.stream.toString("latin1");
}
// the inline dictionary after /Key (balanced << >>), or the dictionary of the object it refers to
function subDict(objs, dict, key) {
  const r = refOf(dict, key);
  if (r != null && new RegExp(`/${key}\\s+\\d+\\s+\\d+\\s+R`).test(dict)) return objs.get(r)?.dict ?? "";
  const i = dict.search(new RegExp(`/${key}\\s*<<`));
  if (i < 0) return "";
  let k = dict.indexOf("<<", i), depth = 0;
  for (let j = k; j < dict.length - 1; j++) {
    if (dict[j] === "<" && dict[j + 1] === "<") { depth++; j++; }
    else if (dict[j] === ">" && dict[j + 1] === ">") { depth--; j++; if (!depth) return dict.slice(k + 2, j - 1); }
  }
  return dict.slice(k + 2);
}
const TEXT_OP = /\bT[jJ]\b/;
// does this page (or form XObject) draw text, in its content or in the forms it paints?
function drawsText(objs, dict, contents, seen) {
  if (contents.some((n) => TEXT_OP.test(decodeStream(objs.get(n))))) return true;
  const res = subDict(objs, dict, "Resources");
  for (const n of refsIn(subDict(objs, res, "XObject"))) {
    if (seen.has(n)) continue;
    seen.add(n);
    const o = objs.get(n);
    if (o && /\/Subtype\s*\/Form/.test(o.dict) && drawsText(objs, o.dict, [n], seen)) return true;
  }
  return false;
}

/**
 * Pages (in page-tree order) and, per page, whether it draws text (Tj/TJ operators in its content
 * streams or the form XObjects it paints). { pages, text: any page, pageText: [bool] }.
 */
export function pdfInfo(buf) {
  const objs = pdfObjects(buf);
  const order = [];
  const catalog = [...objs.values()].find((o) => /\/Type\s*\/Catalog\b/.test(o.dict));
  const walk = (n, depth = 0) => {
    const o = objs.get(n);
    if (!o || depth > 32) return;
    if (/\/Type\s*\/Pages\b/.test(o.dict)) { const k = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict); for (const c of refsIn(k ? k[1] : "")) walk(c, depth + 1); }
    else if (/\/Type\s*\/Page(?![s\w])/.test(o.dict)) order.push(n);
  };
  const root = catalog ? refOf(catalog.dict, "Pages") : null;
  if (root != null) walk(root);
  if (!order.length) for (const [n, o] of objs) if (/\/Type\s*\/Page(?![s\w])/.test(o.dict)) order.push(n);
  const pageText = order.map((n) => {
    const d = objs.get(n).dict;
    const arr = /\/Contents\s*\[([^\]]*)\]/.exec(d);
    const contents = arr ? refsIn(arr[1]) : [refOf(d, "Contents")].filter((x) => x != null);
    return drawsText(objs, d, contents, new Set());
  });
  return { pages: order.length, text: pageText.some(Boolean), pageText };
}

// ---------------------------------------------------------------- external URLs in the file

const NET = String.raw`(?:https?:)?\/\/[^\s"'<>)]+`;
const LOADS = [
  new RegExp(String.raw`\b(?:src|srcset|poster|data|xlink:href)\s*=\s*["']?\s*` + NET, "gi"),
  new RegExp(String.raw`<(?:link|image|use|script|iframe|embed|object|source|track|video|audio)\b[^>]*?\bhref\s*=\s*["']?\s*` + NET, "gi"),
  new RegExp(String.raw`url\(\s*["']?\s*` + NET, "gi"),
  new RegExp(String.raw`@import\s+(?:url\()?\s*["']?\s*` + NET, "gi"),
];
const LINKS = new RegExp(String.raw`<(?:a|area)\b[^>]*?\bhref\s*=\s*["']?\s*` + NET, "gi");
const grab = (re, html) => [...String(html).matchAll(re)].map((m) => m[0].replace(/^<\w+\b[^>]*?(?=\bhref)/, "").slice(0, 120));
/** URLs in deck.html that would load something from the network (a deck must work offline). */
export function externalRefs(html) {
  const out = new Set();
  for (const re of LOADS) for (const r of grab(re, html)) out.add(r);
  return [...out];
}
/** Links out of the deck (<a href> to the network): allowed, reported as a warning. */
export const externalLinks = (html) => [...new Set(grab(LINKS, html))];

// ---------------------------------------------------------------- glyph ink under an overlap ornament

/**
 * Pixels of glyph ink that an ornament covers inside rect. noorn: the slide with ornaments hidden;
 * bare: the same without text; full: the slide as drawn. Ink is where noorn and bare differ strongly
 * (solid glyph pixels, not anti-aliased edges); covered ink is ink that the ornament changed in full.
 */
export function coveredInk(full, noorn, bare, rect, { ink = 96, change = 40 } = {}) {
  const x0 = Math.max(0, Math.floor(rect.x0)), y0 = Math.max(0, Math.floor(rect.y0));
  const x1 = Math.min(full.width, Math.ceil(rect.x1)), y1 = Math.min(full.height, Math.ceil(rect.y1));
  const d = (a, b, o) => Math.max(Math.abs(a.data[o] - b.data[o]), Math.abs(a.data[o + 1] - b.data[o + 1]), Math.abs(a.data[o + 2] - b.data[o + 2]));
  let n = 0, inkN = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const o = (y * full.width + x) * 4;
    if (d(noorn, bare, o) < ink) continue;
    inkN++;
    if (d(full, noorn, o) >= change) n++;
  }
  return { covered: n, ink: inkN };
}

// ---------------------------------------------------------------- chart marks against their ground

const hex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
/** The median pixel (by brightness) of img inside rect, as [r, g, b], or null for an empty rect. */
export function medianColor(img, rect) {
  const x0 = Math.max(0, Math.floor(rect.x0)), y0 = Math.max(0, Math.floor(rect.y0));
  const x1 = Math.min(img.width, Math.ceil(rect.x1)), y1 = Math.min(img.height, Math.ceil(rect.y1));
  const px = [];
  const stride = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000)));
  for (let y = y0; y < y1; y += stride) for (let x = x0; x < x1; x += stride) { const o = (y * img.width + x) * 4; px.push([img.data[o], img.data[o + 1], img.data[o + 2]]); }
  if (!px.length) return null;
  px.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
  return px[px.length >> 1];
}

/**
 * D10: every chart mark against the ground under it (marks and text hidden). A mark's colour is its
 * computed paint, blended by its alpha over that ground; a mark painted some other way (a pattern) is
 * read from the slide. Marks are grown by 4 px, so a flat line still has a ground to sample.
 */
export function markChecks(sl, at) {
  const marks = sl.measure.marks ?? [];
  if (!marks.length || !sl.nomark) return [pass("D10", { where: at })];
  const ground = decodePng(readFileSync(sl.nomark));
  let full = null;
  const worst = new Map();
  for (const mk of marks) {
    const box = { x0: mk.x0 - 4, y0: mk.y0 - 4, x1: mk.x1 + 4, y1: mk.y1 + 4 };
    const g = medianColor(ground, box);
    if (!g) continue;
    let c = mk.color;
    if (!c) { full = full ?? decodePng(readFileSync(sl.pngAbs)); c = medianColor(full, mk); if (!c) continue; }
    const a = mk.color ? Math.max(0, Math.min(1, mk.alpha ?? 1)) : 1;
    const drawn = c.map((v, k) => v * a + g[k] * (1 - a));
    const ratio = contrast(hex(drawn), hex(g));
    const w = worst.get(mk.kind);
    if (!w || ratio < w.ratio) worst.set(mk.kind, { ratio, fg: hex(drawn), bg: hex(g) });
  }
  const out = [];
  const name = { bar: "bars", line: "line", dot: "dots" };
  for (const [kind, w] of worst) if (w.ratio < MARK_MIN - 0.005) out.push(fail("D10", `${at} chart ${kind}`, `${at}: the chart ${name[kind] ?? kind + " marks"} ${kind === "line" ? "is" : "are"} ${r1(w.ratio)}:1 against ${kind === "line" ? "its" : "their"} ground (${w.fg} on ${w.bg}); data marks need ${MARK_MIN}:1`, "draw marks in theme.accentMark, or lift the colour with ctx.chart.markTone(colour, surface), or pass colors.surface", { value: r1(w.ratio), limit: MARK_MIN }));
  if (out.length) return out;
  const least = Math.min(...[...worst.values()].map((w) => w.ratio));
  return [pass("D10", { where: at, value: Number.isFinite(least) ? `${r1(least)}:1` : null })];
}

// ---------------------------------------------------------------- the deck checks

function slideChecks(sl, at, imgs) {
  const out = [];
  const m = sl.measure;
  // D1 placeholders
  const hits = new Set();
  for (const re of PLACEHOLDERS) { const h = re.exec(m.visibleText); if (h) hits.add(h[0]); }
  out.push(...(hits.size ? [...hits].map((h) => fail("D1", `${at} ${q(h)}`, `${at}: placeholder text ${q(h)} is on the slide; write the real content`, "replace it with the real words")) : [pass("D1", { where: at })]));
  // D5 ornaments
  const orn = [];
  let decoded = null;
  for (const h of ornamentHits(m)) {
    const pct = r1(h.share * 100);
    if (!h.o.overlap) { orn.push(fail("D5", `${at} ${q(h.t.text)}`, `${at}: the ${h.o.name} ornament covers ${q(h.t.text)} (${pct}% of its box); move it, or mark it data-ornament="overlap" if it may touch text`, "move the ornament off the text", { value: pct, limit: 0 })); continue; }
    if (h.share > OVERLAP_MAX) { orn.push(fail("D5", `${at} ${q(h.t.text)}`, `${at}: the ${h.o.name} ornament covers ${pct}% of ${q(h.t.text)}'s box, more than the ${OVERLAP_MAX * 100}% an overlap ornament may`, "move the ornament so it only grazes the text", { value: pct, limit: OVERLAP_MAX * 100 })); continue; }
    if (!sl.noorn || !sl.bare) continue;
    decoded = decoded ?? { full: decodePng(readFileSync(sl.pngAbs)), noorn: decodePng(readFileSync(sl.noorn)), bare: decodePng(readFileSync(sl.bare)) };
    const c = coveredInk(decoded.full, decoded.noorn, decoded.bare, h.rect);
    if (c.covered >= 6) orn.push(fail("D5", `${at} ${q(h.t.text)}`, `${at}: the ${h.o.name} ornament covers glyph ink of ${q(h.t.text)} (${c.covered} px); an overlap ornament may touch the text box but never the letters`, "move the ornament off the letters", { value: c.covered, limit: 0 }));
  }
  out.push(...(orn.length ? orn : [pass("D5", { where: at })]));
  // D6 minimum type
  const small = [];
  let least = null;
  for (const t of m.texts) {
    const need = t.footnote ? MIN_TYPE.footnote : MIN_TYPE.body;
    if (!least || t.size < least.size) least = t;
    if (t.size + 0.01 < need) small.push(fail("D6", `${at} ${q(t.text)}`, `${at}: ${q(t.text)} is set at ${r1(t.size)} px, below the ${need} px minimum for ${t.footnote ? "a footnote" : "slide text"} at 1920×1080`, "make the type larger (shorten the text if it then does not fit)", { value: r1(t.size), limit: need }));
  }
  out.push(...(small.length ? small : [pass("D6", { where: at, value: least ? `${r1(least.size)} px` : null })]));
  // D8 images
  const bad = imgs.filter((i) => !i.ok);
  out.push(...(bad.length ? bad.map((i) => fail("D8", `${at} image`, `${at}: an image did not load (${i.src}…)`, "check the image file")) : [pass("D8", { where: at })]));
  // D9 clipped
  const clip = m.texts.filter((t) => t.clippedBy && !t.spilled).map((t) => fail("D9", `${at} ${q(t.text)}`, t.clippedBy === "slide" ? `${at}: ${q(t.text)} runs off the slide; shorten it` : `${at}: ${q(t.text)} is cut off by its box (${t.clippedBy}); shorten it`, "shorten the text"));
  out.push(...(clip.length ? clip : [pass("D9", { where: at })]));
  // D10 chart marks
  out.push(...markChecks(sl, at));
  return out;
}

function deckChecks({ probes, pdf, html, warn }) {
  const out = [];
  // D2 PDF pages
  if (!pdf || !existsSync(pdf)) out.push(fail("D2", "deck.pdf", "deck.pdf was not written", "export again"));
  else {
    const info = pdfInfo(readFileSync(pdf));
    if (info.pages !== probes.total) out.push(fail("D2", "deck.pdf", `deck.pdf has ${info.pages} pages for ${probes.total} slides; a slide must fit one 1920×1080 page`, "find the slide that runs past its page", { value: info.pages, limit: probes.total }));
    else {
      const flat = probes.slides.filter((sl, k) => sl.measure.texts.length && !info.pageText[k]);
      for (const sl of flat) out.push(fail("D2", `slide ${sl.index}`, `slide ${sl.index}: page ${sl.index} of deck.pdf has no selectable text (Chrome rasterises text under a CSS filter when printing)`, "drop CSS filter (drop-shadow, blur) on text and its containers; use box-shadow or an SVG shadow"));
      if (!flat.length) out.push(pass("D2", { where: "deck.pdf", value: `${info.pages} pages` }));
    }
  }
  // D3 external URLs
  const refs = [...externalRefs(readFileSync(html, "utf8")), ...probes.requests];

  out.push(...(refs.length ? [...new Set(refs)].slice(0, 10).map((r) => fail("D3", "deck.html", `deck.html loads from the network (${r}); a deck must work offline`, "inline the file or drop it")) : [pass("D3", { where: "deck.html" })]));
  for (const l of externalLinks(readFileSync(html, "utf8")).slice(0, 10)) warn({ file: "deck.html", rule: "D3", message: `a link leaves the deck (${l}); it only works online` });
  // D4 fonts
  const families = new Map();
  for (const f of probes.fonts) {
    const e = families.get(f.family) ?? { family: f.family, ok: true, why: [] };
    if (f.status !== "loaded") { e.ok = false; e.why.push(`${f.weight} ${f.style} is ${f.status}`); }
    if (!f.check) { e.ok = false; e.why.push("document.fonts.check is false"); }
    families.set(f.family, e);
  }
  const badF = [...families.values()].filter((f) => !f.ok);
  out.push(...(badF.length ? badF.map((f) => fail("D4", `font ${f.family}`, `the font ${f.family} declared in deck.html did not load (${f.why.join("; ")})`, "check the woff2 file")) : [pass("D4", { where: "deck.html", value: `${families.size} famil${families.size === 1 ? "y" : "ies"}` })]));
  // D7 smoke test
  const sm = probes.smoke;
  const last = sm.maxSteps.at(-1);
  const smokeFail = [];
  if (sm.start.slide !== 1 || sm.start.step !== 0) smokeFail.push(`it did not start at slide 1 (got slide ${sm.start.slide} step ${sm.start.step})`);
  let prev = sm.start;
  sm.states.forEach((st, k) => {
    const want = prev.step < sm.maxSteps[prev.slide - 1] ? { slide: prev.slide, step: prev.step + 1 } : { slide: prev.slide + 1, step: 0 };
    if (smokeFail.length < 3 && (st.slide !== want.slide || st.step !== want.step)) smokeFail.push(`press ${k + 1} went to slide ${st.slide} step ${st.step}, expected slide ${want.slide} step ${want.step}`);
    prev = st;
  });
  const end = sm.states.at(-1) ?? sm.start;
  if (end.slide !== sm.total || end.step !== last) smokeFail.push(`${sm.presses} presses of → ended at slide ${end.slide} step ${end.step}, not the last slide's last step (slide ${sm.total} step ${last})`);
  if (sm.after.slide !== end.slide || sm.after.step !== end.step) smokeFail.push("→ past the end moved the deck");
  for (const e of probes.errors.slice(0, 3)) smokeFail.push(`the page threw: ${e}`);
  out.push(...(smokeFail.length ? smokeFail.map((m) => fail("D7", "deck.html", `runtime smoke test: ${m}`, "fix the slide's data-step numbering or the runtime")) : [pass("D7", { where: "deck.html", value: `${sm.presses} presses` })]));
  return out;
}

/**
 * C3 for decks: two texts collide when a line quad of one meets a line quad of the other in a piece
 * wider and taller than 2 px (lint's padding); a text collides with art marked data-lint="art" that is
 * not data-under. Quads follow rotation, so tilted notes side by side are compared as drawn.
 */
export function collisions(m, at) {
  const out = [];
  const ts = m.texts, quads = (t) => t.quads ?? [[[t.x0, t.y0], [t.x1, t.y0], [t.x1, t.y1], [t.x0, t.y1]]];
  const hit = (a, b) => { const r = meet(a, b); return r.piece && r.piece.w > 2 && r.piece.h > 2; };
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    if (hit(quads(ts[i]), quads(ts[j]))) out.push(fail("C3", `${at} ${q(ts[i].text)}`, `${at}: ${q(ts[i].text)} overlaps ${q(ts[j].text)}; move or shorten one`, "move or shorten one of them"));
  }
  for (const t of ts) for (const a of (m.arts ?? []).filter((x) => x.kind === "art" && !x.under && !(t.inArt ?? []).includes(x.id))) {
    if (hit(quads(t), [a.quad])) out.push(fail("C3", `${at} ${q(t.text)}`, `${at}: ${q(t.text)} collides with the ${a.name ?? "artwork"}; move the text or mark the art as under text`, "move the text, or mark the art data-under if it is meant to sit behind"));
  }
  return out.length ? out : [pass("C3", { where: at })];
}

/**
 * D11: stacked display lines keep their ink apart. m.ink (export.mjs) holds, per pair of lines one above
 * the other, the smallest vertical gap between the ink of characters that overlap horizontally.
 */
export function inkChecks(m, at) {
  const ink = m.ink ?? [];
  const bad = ink.filter((g) => g.gap < INK_MIN);
  if (bad.length) return bad.map((g) => fail("D11", `${at} ${q(g.upper)}`, `${at}: the ink of ${g.at} touches across display lines (${r1(-g.gap)} px of overlap${g.upper === g.lower ? ` in ${q(g.upper)}` : `, ${q(g.upper)} over ${q(g.lower)}`}); open the leading, or set the lines smaller`, "open the line height, or ladder the size down", { value: g.gap, limit: INK_MIN }));
  const least = ink.length ? Math.min(...ink.map((g) => g.gap)) : null;
  return [pass("D11", { where: at, value: least === null ? null : `${r1(least)} px` })];
}

/**
 * D11 taste notes: pairs of display lines whose ink clears (no failure) but comes closer than
 * INK_CLOSE_EM of the larger size. file: the slide PNG the note names.
 */
export function inkNotes(m, at, file) {
  return (m.ink ?? []).filter((g) => g.gap >= INK_MIN && g.size > 0 && g.gap < INK_CLOSE_EM * g.size).map((g) => ({
    file, rule: "D11",
    message: `${at}: the ink of ${g.at} comes within ${r1(Math.max(0, g.gap))} px (${(Math.max(0, g.gap) / g.size).toFixed(2)} em) across display lines${g.upper === g.lower ? ` in ${q(g.upper)}` : `, ${q(g.upper)} over ${q(g.lower)}`}${g.turned ? " (rotated)" : ""}; at least ${INK_CLOSE_EM} em reads cleanly, so open the leading a little`,
  }));
}

/**
 * Lettered art (data-lint="art" holding text, measured by its glyph ink, else its text's line boxes): C4 when it leaves the
 * style's safe area, D9 when it leaves the slide (data-bleed opts out of both), D6 when it is set under
 * the minimum type, C3 when two lettered arts meet (unless they share a data-art-group, or one holds the
 * other). Returns failures only.
 */
export function artBounds(m, at, safeArea = { x: 0, y: 0 }) {
  const out = [];
  const glyphs = (m.arts ?? []).filter((a) => a.glyphs && a.textQuads?.length);
  const sx = safeArea?.x ?? 0, sy = safeArea?.y ?? 0, tol = 2;
  // judged by its glyph ink when the export could measure it (a giant quotation mark's line box is far
  // taller than its ink), else by its text's line boxes
  const shape = (a) => (a.inkBox ? [[[a.inkBox.x0, a.inkBox.y0], [a.inkBox.x1, a.inkBox.y0], [a.inkBox.x1, a.inkBox.y1], [a.inkBox.x0, a.inkBox.y1]]] : a.textQuads);
  for (const a of glyphs) {
    const pts = shape(a).flat();
    if (!a.bleed) {
      if (pts.some(([x, y]) => x < -tol || y < -tol || x > STAGE.width + tol || y > STAGE.height + tol)) out.push(fail("D9", `${at} ${q(a.text)}`, `${at}: the lettered ${a.name ?? "art"} ${q(a.text)} runs off the slide; set it smaller or mark it data-bleed if it is meant to bleed`, "set it smaller"));
      else if (pts.some(([x, y]) => x < sx - tol || y < sy - tol || x > STAGE.width - sx + tol || y > STAGE.height - sy + tol)) out.push(fail("C4", `${at} ${q(a.text)}`, `${at}: the lettered ${a.name ?? "art"} ${q(a.text)} leaves the safe area (${sx}×${sy} px)`, "keep it inside the safe area"));
    }
    if (a.size + 0.01 < MIN_TYPE.body) out.push(fail("D6", `${at} ${q(a.text)}`, `${at}: the lettered ${a.name ?? "art"} ${q(a.text)} is set at ${r1(a.size)} px, below the ${MIN_TYPE.body} px minimum`, "make it larger", { value: r1(a.size), limit: MIN_TYPE.body }));
  }
  for (let i = 0; i < glyphs.length; i++) for (let j = i + 1; j < glyphs.length; j++) {
    const a = glyphs[i], b = glyphs[j];
    if (a.group && a.group === b.group) continue;
    if ((a.inArt ?? []).includes(b.id) || (b.inArt ?? []).includes(a.id)) continue;
    const r = meet(shape(a), shape(b));
    if (r.piece && r.piece.w > 2 && r.piece.h > 2) out.push(fail("C3", `${at} ${q(a.text)}`, `${at}: the lettered ${a.name ?? "art"} ${q(a.text)} overlaps ${q(b.text)}; give overprint copies one data-art-group, or move one`, "move one, or group the copies"));
  }
  return out;
}

/** Is point p inside the convex polygon poly, allowing tol px outside its edges? */
export function insidePoly(p, poly, tol = 2) {
  const area2 = poly.reduce((a, [x0, y0], i) => { const [x1, y1] = poly[(i + 1) % poly.length]; return a + x0 * y1 - x1 * y0; }, 0);
  const sign = Math.sign(area2) || 1;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    if ((sign * ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax))) / len < -tol) return false;
  }
  return true;
}

/**
 * C2 for decks: text stays inside its plate (its card or panel: see export.mjs plateOf), every corner
 * of every line quad within the plate's quad, 2 px tolerance, rotation included. Catches text that
 * spills out of a card onto the board in any palette.
 */
export function plateSpills(m, at) {
  const out = [];
  for (const t of m.texts) {
    if (!t.plate || !t.quads) continue;
    const shapes = t.plate.self ? [t.plate.self] : t.quads; // a painted text element: its own box
    if (shapes.every((q) => q.every((p) => insidePoly(p, t.plate.quad)))) continue;
    t.spilled = true;
    out.push(fail("C2", `${at} ${q(t.text)}`, `${at}: ${q(t.text)} runs outside its panel (${t.plate.name})`, "shorten the text, or let the card grow", { within: t.plate.name }));
  }
  return out;
}

/** A lint platforms table whose only profile is the style's safe area. */
export function deckPlatforms(safeArea = { x: 0, y: 0 }) {
  const x = safeArea.x / STAGE.width, y = safeArea.y / STAGE.height;
  return { default: "deck", aliases: {}, profiles: { deck: { label: `the style's safe area (${safeArea.x}×${safeArea.y} px)`, category: "generic", insets: { top: y, right: x, bottom: y, left: x }, keepouts: [] } } };
}

/**
 * Check an exported deck. out: the output folder; probes: exportDeck's probes; style: the style module
 * (its safeArea); deck: buildDeck's result (theme.brand, htmlPath) or null. Writes quality-report.md and
 * .json in out (write: false to skip) and returns the report ({ verdict: "pass"|"warn"|"fail", outputs, … }).
 */
export async function checkDeck({ out, probes, style, deck = null, write = true, keep = false } = {}) {
  try {
    const brand = deck?.theme?.brand ?? null;
    const pngAbs = (sl) => resolve(out, sl.png);
    const outputs = probes.slides.map((sl) => ({ file: sl.png, platform: "deck", probe: sl.items, style: sl.style, bg: sl.bg, frame: sl.frame }));
    const r = await lint({ outDir: out, title: probes.title, brand, outputs, platforms: deckPlatforms(style?.safeArea), minType: {}, write: false });
    // name the slide in every lint message
    r.outputs.forEach((o, k) => {
      const at = `slide ${probes.slides[k].index}`;
      for (const c of o.checks) {
        if (c.message) c.message = c.message.split(`${o.file}:`).join(`${at} (${o.file}):`);
        if (c.where) c.where = c.where.split(o.file).join(at);
      }
    });
    probes.slides.forEach((sl, k) => {
      const at = `slide ${sl.index}`;
      const o = r.outputs[k];
      o.slide = sl.index;
      // C3 by line quads (rotation-aware), in place of lint's box-against-box collisions
      o.checks = o.checks.filter((c) => c.id !== "C3");
      o.checks.push(...collisions(sl.measure, at));
      // C2 also covers text escaping its plate; a slide that fails it loses lint's C2 pass entry
      const spills = plateSpills(sl.measure, at);
      if (spills.length) o.checks = o.checks.filter((c) => !(c.id === "C2" && c.status === "pass")).concat(spills);
      o.checks.push(...slideChecks({ ...sl, pngAbs: pngAbs(sl) }, at, probes.images.filter((i) => i.slide === sl.index)));
      o.checks.push(...inkChecks(sl.measure, at));
      r.taste.push(...inkNotes(sl.measure, at, sl.png));
      // lettered art: its failures replace the pass entries of the checks they belong to
      const art = artBounds(sl.measure, at, style?.safeArea);
      const ids = new Set(art.map((c) => c.id));
      if (art.length) o.checks = o.checks.filter((c) => !(ids.has(c.id) && c.status === "pass")).concat(art);
    });
    const html = probes.html ?? deck?.htmlPath ?? join(out, "deck.html");
    const pdf = join(out, "deck.pdf");
    r.outputs.push({ file: "deck.html", kind: "deck", platform: null, checks: deckChecks({ probes, pdf, html, warn: (t) => r.taste.push(t) }) });
    for (const o of r.outputs) o.verdict = o.checks.some((c) => c.status === "fail") ? "fail" : "pass";
    const failed = r.outputs.some((o) => o.verdict === "fail");
    r.verdict = failed ? "fail" : r.taste.length ? "warn" : "pass";
    r.deck = { slides: probes.total, smoke: { presses: probes.smoke.presses, reached: probes.smoke.states.at(-1) ?? probes.smoke.start }, fonts: probes.fonts, checks: DECK_CHECKS, minType: MIN_TYPE, overlapMax: OVERLAP_MAX };
    if (write) {
      writeReports(out, r);
      writeFileSync(join(out, "quality-report.md"), reportMarkdown(r));
    }
    return r;
  } finally {
    if (!keep) removeProbes(probes);
  }
}

/** The Markdown report: lint's (deck failures are listed by message and id), plus a deck summary. */
export function reportMarkdown(r) {
  const L = [renderMarkdown(r).trimEnd(), "", "## Deck"];
  const d = r.deck;
  if (d) {
    const deckOut = r.outputs.find((o) => o.kind === "deck");
    const val = (id) => deckOut?.checks.find((c) => c.id === id && c.status === "pass")?.value;
    L.push(`- ${d.slides} slides; PDF: ${val("D2") ?? "needs a fix"}; smoke test: ${val("D7") ?? "needs a fix"}, reached slide ${d.smoke.reached.slide} step ${d.smoke.reached.step}.`);
    L.push(`- Fonts: ${[...new Set(d.fonts.map((f) => f.family))].join(", ") || "none declared"}.`);
    L.push(`- Minimum type ${d.minType.body} px (footnotes ${d.minType.footnote} px); overlap ornaments may cover ${d.overlapMax * 100}% of a text box and no glyph ink.`);
  }
  return L.join("\n") + "\n";
}

// ---------------------------------------------------------------- runCli wiring

/**
 * runCli's after-build step: export, then check. find: how to find Chrome (tests pass () => null).
 * Exit codes: 0 ok, 2 Chrome missing or failing to start (deck.html is written), 3 checks failed.
 */
export function exportStep({ find = findChrome } = {}) {
  return async ({ style, opts, out, result, io }) => {
    if (!opts.export) return 0;
    const chrome = find();
    if (!chrome) {
      io.error(`Chrome not found: ${result.htmlPath} is written, but no PDF, PNGs or checks. Install Google Chrome (or set CHROME_PATH) and build again, or pass --no-export.`);
      return 2;
    }
    let ex;
    try { ex = await exportDeck({ html: result.htmlPath, out, chrome }); } catch (e) {
      if (/Chrome (not found|couldn't be started|exited during start|didn't open|started but no tab)/.test(e.message)) { io.error(`export: ${e.message}; ${result.htmlPath} is written`); return 2; }
      io.error(`export failed: ${e.message}`);
      return 3;
    }
    const r = await checkDeck({ out, probes: ex.probes, style, deck: result });
    io.log(`wrote ${ex.pdf}, ${ex.pngs.length} slide PNGs, ${ex.contactSheet} and ${ex.cover}`);
    const fails = r.outputs.flatMap((o) => o.checks.filter((c) => c.status === "fail"));
    for (const c of fails) io.error(`${c.message} (${c.id})`);
    for (const t of r.taste.filter((x) => x.rule === "D3")) io.error(`warning: ${t.message}`);
    io.log(`checks: ${r.verdict}${fails.length ? ` (${fails.length} to fix)` : ""}; see ${join(out, "quality-report.md")}`);
    return r.verdict === "fail" ? 3 : 0;
  };
}

/** The default step, registered on import; tests may remove it and add their own exportStep. */
export const removeDefaultStep = addAfterBuild(exportStep());
