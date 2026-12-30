#!/usr/bin/env node
// Build a code talk deck from deck.json.
//
//   node build.mjs <deck.json> <output folder> [--no-export]
//
// Reads the code excerpts named in deck.json from the user's files (paths are relative to
// deck.json), highlights them, and writes deck.html: one self-contained file (fonts embedded,
// works offline) with token morphs between code steps, a typed terminal and a diagram. Then,
// with local headless Chrome, it checks every slide for text or code that doesn't fit and
// exports slides/slide-NN.png and deck.pdf. No network, no npm packages; writes only to the
// output folder. Exit codes: 0 ok, 1 bad input, 2 Chrome missing (deck.html is still
// written), 3 something doesn't fit (it says what; shorten it and run again).

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { highlight, langFor } from "./highlight.mjs";
import { LEGACY, extraCss, resolvePalette, rootCss } from "./palette.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const font = (f) => readFileSync(resolve(HERE, "../assets/fonts", f)).toString("base64");
const LAYOUTS = ["title", "statement", "code", "terminal", "diagram", "points", "closing"];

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

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// *emphasis* and `code` in short texts; everything else is escaped.
const inline = (s) => esc(s).replace(/`([^`]+)`/g, "<code>$1</code>").replace(/\*([^*]+)\*/g, "<em>$1</em>");
const nwords = (s) => String(s ?? "").trim().split(/\s+/).filter(Boolean).length;
const str = (v) => typeof v === "string" && v.trim() !== "";
const two = (n) => String(n).padStart(2, "0");

/* ---------- code excerpts ---------- */
function parseRanges(spec, max, at, e) {
  const out = [];
  for (const part of String(spec).split(",").map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) { e.push(`${at}: lines "${spec}" should look like "12-30" or "12-20, 40-44"`); return null; }
    const a = +m[1], b = +(m[2] ?? m[1]);
    if (a < 1 || b < a || (max && b > max)) { e.push(`${at}: lines ${part} is outside the file (it has ${max} lines)`); return null; }
    if (out.length && a <= out.at(-1)[1]) { e.push(`${at}: line ranges must go upward without overlapping`); return null; }
    out.push([a, b]);
  }
  if (!out.length) { e.push(`${at}: lines is empty`); return null; }
  return out;
}

const fileCache = new Map();
function readSource(base, file, at, e) {
  const p = resolve(base, file);
  if (!fileCache.has(p)) {
    if (!existsSync(p) || !statSync(p).isFile()) { e.push(`${at}: can't find the file ${file} (paths are relative to deck.json)`); return null; }
    if (statSync(p).size > 2 * 1024 * 1024) { e.push(`${at}: ${file} is over 2 MB; copy the part you need into a smaller file`); return null; }
    const buf = readFileSync(p);
    if (buf.subarray(0, 8192).includes(0)) { e.push(`${at}: ${file} is not a text file`); return null; }
    fileCache.set(p, buf.toString("utf8").replace(/\r\n/g, "\n"));
  }
  return fileCache.get(p);
}

const states = [];
// Turn a { file, lines, lang, label } or { text, lang, label, trimmed } into a code state.
function codeState(src, base, at, e) {
  if (!src || typeof src !== "object") { e.push(`${at}: needs "source": { "file", "lines" } or "code": { "text", "lang" }`); return null; }
  let text, lang, rows, label, range;
  if (src.file !== undefined) {
    if (!str(src.file)) { e.push(`${at}: source.file must be a path`); return null; }
    text = readSource(base, src.file, at, e);
    if (text === null) return null;
    lang = langFor(src.lang ?? src.file);
    const all = highlight(text.replace(/\n$/, ""), lang);
    const ranges = src.lines !== undefined ? parseRanges(src.lines, all.length, at, e) : [[1, all.length]];
    if (!ranges) return null;
    rows = [];
    ranges.forEach(([a, b], k) => {
      if (k > 0) rows.push({ gap: true });
      for (let n = a; n <= b; n++) rows.push({ n, toks: all[n - 1] });
    });
    label = src.label ?? src.file;
    range = ranges.map(([a, b]) => (a === b ? `L${a}` : `L${a}–${b}`)).join(" · ");
  } else if (src.text !== undefined) {
    if (typeof src.text !== "string" || !src.text.trim()) { e.push(`${at}: code.text is empty`); return null; }
    lang = langFor(src.lang ?? src.label ?? "text");
    rows = highlight(src.text.replace(/\n+$/, ""), lang).map((toks, i) => ({ n: i + 1, toks }));
    label = src.label ?? "";
    range = src.trimmed ? "trimmed" : "";
  } else { e.push(`${at}: source needs "file" (or use "code" with "text")`); return null; }
  if (rows.length > 14) { e.push(`${at}: ${rows.length} code rows; a slide holds at most 14 (choose fewer lines, or split across steps)`); return null; }
  if (src.trimmed && src.file !== undefined) range += " · trimmed";
  // Dedent by the smallest indentation of the shown lines.
  if (src.dedent !== false) {
    const ind = rows.filter((r) => !r.gap && r.toks.some((t) => t.c !== "ws")).map((r) => (r.toks[0]?.c === "ws" ? r.toks[0].t.length : /^ */.exec(r.toks[0]?.t ?? "")[0].length));
    const min = ind.length ? Math.min(...ind) : 0;
    if (min > 0) rows.forEach((r) => { if (r.gap) return; let left = min; r.toks = r.toks.map((t) => { if (!left) return t; const m = /^ */.exec(t.t)[0].length; const cut = Math.min(m, left); left = m === t.t.length ? left - cut : 0; return { ...t, t: t.t.slice(cut) }; }).filter((t) => t.t); });
  }
  const html = rows.map((r) => r.gap
    ? `<div class="ln gap"><span class="num"></span><span class="src"><span class="elide">⋯</span></span></div>`
    : `<div class="ln"><span class="num">${r.n}</span><span class="src">${r.toks.map((t) => (t.c === "ws" ? esc(t.t) : `<span class="t k-${t.c}" data-c="${t.c}">${esc(t.t)}</span>`)).join("")}</span></div>`).join("");
  const id = `cs-${states.length + 1}`;
  states.push({ id, html, range, label, wrap: !!src.wrap });
  return { id, rows: rows.map((r) => (r.gap ? null : r.n)), label };
}

function parseFocus(spec, rows, at, e) {
  if (spec === undefined || spec === null || spec === "") return [];
  const out = [];
  for (const part of String(spec).split(",").map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(part);
    if (!m) { e.push(`${at}: focus "${spec}" should look like "12" or "12-14, 20"`); return []; }
    for (let n = +m[1]; n <= +(m[2] ?? m[1]); n++) {
      const idx = rows.indexOf(n);
      if (idx < 0) { e.push(`${at}: focus line ${n} isn't in the excerpt (use the line numbers shown on the slide)`); return []; }
      out.push(idx + 1);
    }
  }
  return out;
}

/* ---------- validation ---------- */
function limit(e, at, name, v, { words, chars, req }) {
  if (v === undefined || v === null || v === "") { if (req) e.push(`${at}: ${name} is required`); return; }
  if (typeof v !== "string") return e.push(`${at}: ${name} must be text`);
  if (words && nwords(v) > words) e.push(`${at}: ${name} has ${nwords(v)} words; keep it to ${words}`);
  if (chars && v.length > chars) e.push(`${at}: ${name} has ${v.length} characters; keep it to ${chars}`);
}

function prepare(d, base) {
  const e = [];
  if (!d || typeof d !== "object") return { errors: ["deck.json must be an object"] };
  limit(e, "deck", "title", d.title, { req: true, chars: 90 });
  limit(e, "deck", "footer", d.footer, { chars: 70 });
  if (d.accent !== undefined && !/^#[0-9a-fA-F]{6}$/.test(d.accent)) e.push("deck: accent must be a hex colour like #1444DF");
  const pal = resolvePalette(d);
  e.push(...pal.errors);
  if (!Array.isArray(d.slides) || d.slides.length < 3 || d.slides.length > 24) return { errors: [...e, "slides must be a list of 3 to 24 slides"] };
  const cfg = [];
  d.slides.forEach((s, i) => {
    const at = `slide ${i + 1} (${s?.layout})`;
    if (!s || !LAYOUTS.includes(s.layout)) { e.push(`slide ${i + 1}: layout must be one of ${LAYOUTS.join(", ")}`); cfg.push({ layout: "x" }); return; }
    limit(e, at, "kicker", s.kicker, { words: 6, chars: 48 });
    const c = { layout: s.layout };
    switch (s.layout) {
      case "title":
        limit(e, at, "title", s.title, { req: true, words: 10, chars: 64 });
        limit(e, at, "subtitle", s.subtitle, { words: 30 });
        limit(e, at, "command", s.command, { chars: 44 });
        if (s.meta !== undefined && (!Array.isArray(s.meta) || s.meta.length > 2)) e.push(`${at}: meta is a list of at most 2 short strings`);
        else (s.meta ?? []).forEach((m) => limit(e, at, "meta item", m, { chars: 48 }));
        if (s.stroke !== undefined && (typeof s.stroke !== "string" || !String(s.title).includes(s.stroke))) e.push(`${at}: stroke must be a word or phrase from the title`);
        break;
      case "statement":
        limit(e, at, "text", s.text, { req: true, words: 18 });
        limit(e, at, "note", s.note, { words: 30 });
        break;
      case "points":
        limit(e, at, "title", s.title, { req: true, words: 10, chars: 60 });
        limit(e, at, "note", s.note, { words: 18 });
        if (!Array.isArray(s.items) || s.items.length < 2 || s.items.length > 4) e.push(`${at}: items needs 2 to 4 entries`);
        else s.items.forEach((it, k) => { limit(e, `${at} item ${k + 1}`, "title", it?.title, { req: true, words: 6, chars: 40 }); limit(e, `${at} item ${k + 1}`, "body", it?.body, { words: 26 }); });
        break;
      case "closing":
        limit(e, at, "title", s.title, { req: true, words: 6, chars: 40 });
        limit(e, at, "subtitle", s.subtitle, { words: 20, chars: 110 });
        limit(e, at, "command", s.command, { chars: 60 });
        if (s.links !== undefined && (!Array.isArray(s.links) || s.links.length > 3)) e.push(`${at}: links is a list of at most 3 strings`);
        else (s.links ?? []).forEach((m) => limit(e, at, "link", m, { chars: 56 }));
        if (s.stroke !== undefined && (typeof s.stroke !== "string" || !String(s.subtitle ?? "").includes(s.stroke))) e.push(`${at}: stroke must be a word or phrase from the subtitle`);
        break;
      case "code": {
        limit(e, at, "title", s.title, { req: true, words: 10, chars: 60 });
        limit(e, at, "note", s.note, { words: 18 });
        if (s.morph && cfg[i - 1]?.layout !== "code") e.push(`${at}: morph only works when the slide before is also a code slide`);
        c.morph = !!s.morph;
        const first = codeState(s.source ?? s.code, base, at, e);
        const steps = Array.isArray(s.steps) && s.steps.length ? s.steps : [{ focus: s.focus, note: s.note }];
        if (steps.length > 6) e.push(`${at}: at most 6 steps per slide`);
        let state = first;
        c.steps = steps.map((st, k) => {
          const sat = `${at} step ${k + 1}`;
          limit(e, sat, "note", st?.note, { words: 18 });
          if (st?.source || st?.code) state = codeState(st.source ?? st.code, base, sat, e) ?? state;
          if (!state) return { state: "", focus: [] };
          return { state: state.id, label: state.label, focus: parseFocus(st?.focus, state.rows, sat, e), note: st?.note ? inline(st.note) : s.note ? inline(s.note) : "" };
        });
        c.label = first?.label ?? "";
        if (s.aside !== undefined) {
          const a = s.aside;
          if (!a || typeof a !== "object") e.push(`${at}: aside must be an object`);
          else {
            limit(e, at, "aside.label", a.label, { chars: 32 });
            limit(e, at, "aside.sample", a.sample, { chars: 90 });
            limit(e, at, "aside.foot", a.foot, { words: 16 });
            if (a.chips !== undefined && (!Array.isArray(a.chips) || a.chips.length > 3)) e.push(`${at}: aside.chips is a list of at most 3`);
            else (a.chips ?? []).forEach((ch, k) => { limit(e, `${at} chip ${k + 1}`, "tag", ch?.tag, { req: true, chars: 8 }); limit(e, `${at} chip ${k + 1}`, "text", ch?.text, { chars: 32 }); if (ch?.tone !== undefined && !["warn", "ok", "accent"].includes(ch.tone)) e.push(`${at} chip ${k + 1}: tone is warn, ok or accent`); if (ch?.from !== undefined && !(Number.isInteger(ch.from) && ch.from >= 1 && ch.from <= steps.length)) e.push(`${at} chip ${k + 1}: from is a step number (1-${steps.length})`); });
          }
        }
        break;
      }
      case "terminal": {
        limit(e, at, "title", s.title, { req: true, words: 10, chars: 60 });
        limit(e, at, "note", s.note, { words: 18 });
        limit(e, at, "window", s.window, { chars: 30 });
        limit(e, at, "prompt", s.prompt, { chars: 3 });
        if (!Array.isArray(s.session) || s.session.length < 1 || s.session.length > 16) e.push(`${at}: session needs 1 to 16 rows`);
        else s.session.forEach((r, k) => {
          const kinds = ["cmd", "out", "comment", "gap"].filter((x) => r && r[x] !== undefined);
          if (kinds.length !== 1) return e.push(`${at} row ${k + 1}: use exactly one of cmd, out, comment or gap`);
          if (kinds[0] !== "gap") limit(e, `${at} row ${k + 1}`, kinds[0], r[kinds[0]], { req: true, chars: 160 });
          if (r.tone !== undefined && !["ok", "err", "warn", "dim"].includes(r.tone)) e.push(`${at} row ${k + 1}: tone is ok, err, warn or dim`);
        });
        if (s.side !== undefined) {
          if (!s.side || !Array.isArray(s.side.items) || s.side.items.length < 1 || s.side.items.length > 6) e.push(`${at}: side needs 1 to 6 items`);
          else { limit(e, at, "side.title", s.side.title, { chars: 40 }); s.side.items.forEach((t) => limit(e, at, "side item", t, { req: true, chars: 70 })); }
        }
        c.prompt = esc(s.prompt ?? "❯");
        c.term = (s.session ?? []).map((r) => r?.cmd !== undefined ? { k: "cmd", raw: String(r.cmd), h: esc(r.cmd) }
          : r?.comment !== undefined ? { k: "com", h: `<span class="dim">${esc(r.comment)}</span>` }
          : r?.gap !== undefined ? { k: "gap", h: "" }
          : { k: "out", h: r?.tone ? `<span class="${esc(r.tone)}">${esc(r.out)}</span>` : esc(r?.out) });
        break;
      }
      case "diagram": {
        limit(e, at, "title", s.title, { req: true, words: 10, chars: 60 });
        limit(e, at, "note", s.note, { words: 18 });
        if (!Array.isArray(s.lanes) || s.lanes.length < 1 || s.lanes.length > 3) { e.push(`${at}: lanes needs 1 to 3 lanes`); break; }
        const total = s.lanes.reduce((n, l) => n + (Array.isArray(l?.nodes) ? l.nodes.length : 0), 0);
        if (total < 2 || total > 8) e.push(`${at}: a diagram has 2 to 8 nodes in all (it has ${total})`);
        s.lanes.forEach((l, li) => {
          const lat = `${at} lane ${li + 1}`;
          if (!l || !Array.isArray(l.nodes) || !l.nodes.length) return e.push(`${lat}: needs nodes`);
          limit(e, lat, "label", l.label, { chars: 32 });
          limit(e, lat, "note", l.note, { chars: 70 });
          if (l.stack && (l.nodes.length !== 2 || (li !== 0 && li !== s.lanes.length - 1) || s.lanes.length === 1)) e.push(`${lat}: stack is for a first or last lane with exactly 2 nodes`);
          l.nodes.forEach((nd, k) => {
            const nat = `${lat} node ${k + 1}`;
            limit(e, nat, "title", nd?.title, { req: true, words: 3, chars: 22 });
            for (const [f, n, ch] of [["detail", 3, 26], ["fail", 2, 20]]) {
              if (nd?.[f] === undefined) continue;
              if (!Array.isArray(nd[f]) || nd[f].length > n) e.push(`${nat}: ${f} is a list of at most ${n} short lines`);
              else nd[f].forEach((t) => limit(e, nat, `${f} line`, t, { req: true, chars: ch }));
            }
          });
        });
        break;
      }
    }
    cfg.push(c);
  });
  return { errors: e, cfg, tokens: pal.tokens, warnings: pal.warnings };
}

/* ---------- diagram ---------- */
// Lays lanes out left to right on a 1720×640 canvas. Returns { svg, problems }.
function diagram(s, n) {
  const problems = [];
  const W = 1720, GAP = 48, H = 160;
  // With a stacked lane the main row sits low (the stack's top node is above it);
  // otherwise the row is centred, leaving room for lane notes above and refusals below.
  const stacked = s.lanes.some((l) => l.stack);
  const anyFail = s.lanes.some((l) => l.nodes.some((nd) => nd.fail?.length));
  const anyNote = s.lanes.some((l) => l.note && !l.stack);
  const rowY = stacked ? 320 : anyNote ? 220 : anyFail ? 170 : 230;
  const bottom = rowY + H + (anyFail ? 160 : 40);
  const cols = [];
  s.lanes.forEach((l, li) => (l.stack ? cols.push({ li, stack: true }) : l.nodes.forEach((nd, k) => cols.push({ li, k }))));
  const R = cols.filter((c) => !c.stack).length, S = cols.length - R;
  const w = Math.min(300, (W - (cols.length - 1) * GAP) / (R + 1.8 * S));
  const ws = Math.min(420, 1.8 * w);
  let x = (W - (R * w + S * ws + (cols.length - 1) * GAP)) / 2;
  const boxes = [];
  let d = 200;
  const boxSvg = (nd, bx, by, bw, delay) => {
    const avail = bw - 44;
    let tf = 26;
    while (tf > 20 && nd.title.length * tf * 0.56 > avail) tf -= 1;
    if (nd.title.length * tf * 0.56 > avail) problems.push(`slide ${n}: diagram node "${nd.title}" title is too long for this many nodes`);
    const det = nd.detail ?? [];
    let df = 17;
    const longest = Math.max(0, ...det.map((t) => t.length));
    while (df > 14 && longest * df * 0.6 > avail) df -= 1;
    if (longest * df * 0.6 > avail) problems.push(`slide ${n}: diagram node "${nd.title}" detail is too long (about ${Math.floor(avail / 8.4)} characters fit)`);
    const ac = nd.accent ? ` fill="var(--stroke)" fill-opacity=".14" stroke="var(--stroke)" stroke-width="1.5"` : ` fill="var(--bg2)" stroke="var(--line2)"`;
    return `<g class="box" style="--d:${delay}"><rect x="${bx}" y="${by}" width="${bw}" height="${H}" rx="10"${ac}/><text x="${bx + 22}" y="${by + 48}" font-size="${tf}" font-weight="600" fill="var(--fg)">${esc(nd.title)}</text>${det
      .map((t, k) => `<text class="m" x="${bx + 22}" y="${by + 88 + k * 26}" font-size="${df}" fill="${nd.accent ? "var(--type)" : "var(--soft)"}">${esc(t)}</text>`)
      .join("")}</g>`;
  };
  const failSvg = (nd, bx, bw, delay) => {
    if (!nd.fail?.length) return "";
    const cx = bx + Math.min(bw / 2, 99);
    return `<g class="fade" style="--d:${delay}"><path d="M${cx} ${rowY + H + 2} L${cx} ${rowY + H + 56}" stroke="var(--lit)" stroke-width="1.5" fill="none" marker-end="url(#ahr${n})"/>${nd.fail
      .map((t, k) => `<text class="m" x="${bx + 22}" y="${rowY + H + 92 + k * 24}" font-size="17" fill="var(--lit)">${esc(t)}</text>`)
      .join("")}</g>`;
  };
  const parts = [];
  const lanes = s.lanes.map(() => ({ x0: Infinity, x1: -Infinity }));
  const flow = []; // [x of right edge, x of next left edge] pairs for the horizontal arrows
  cols.forEach((c, ci) => {
    const l = s.lanes[c.li];
    const bw = c.stack ? ws : w;
    lanes[c.li].x0 = Math.min(lanes[c.li].x0, x);
    lanes[c.li].x1 = Math.max(lanes[c.li].x1, x + bw);
    if (c.stack) {
      const first = c.li === 0;
      const [a, b] = l.nodes;
      const top = first ? a : b, bottom = first ? b : a;
      parts.push(boxSvg(top, x, 80, bw, d), boxSvg(bottom, x, rowY, bw, d + 120), failSvg(bottom, x, bw, d + 700));
      const ax = x + bw / 2;
      parts.push(first
        ? `<path class="arrow" pathLength="1" style="--d:${d + 240}" d="M${ax} 242 L${ax} ${rowY - 6}" stroke="var(--arrow)" stroke-width="1.8" fill="none" marker-end="url(#ah${n})"/>`
        : `<path class="arrow" pathLength="1" style="--d:${d + 240}" d="M${ax} ${rowY - 2} L${ax} 246" stroke="var(--arrow)" stroke-width="1.8" fill="none" marker-end="url(#ah${n})"/>`);
      d += 300;
    } else {
      const nd = l.nodes[c.k];
      parts.push(boxSvg(nd, x, rowY, bw, d), failSvg(nd, x, bw, d + 700));
      d += 110;
    }
    if (ci < cols.length - 1) flow.push([x + bw + 2, x + bw + GAP - 6, d]);
    x += bw + GAP;
  });
  flow.forEach(([a, b, dl]) => parts.push(`<path class="arrow" pathLength="1" style="--d:${dl}" d="M${a} ${rowY + H / 2} L${b} ${rowY + H / 2}" stroke="var(--arrow)" stroke-width="1.8" fill="none" marker-end="url(#ah${n})"/>`));
  const bands = s.lanes.map((l, li) => {
    const { x0, x1 } = lanes[li];
    const lw = x1 - x0;
    if (l.label && l.label.length * 15 * 0.6 * 1.25 > lw + 10) problems.push(`slide ${n}: lane label "${l.label}" is too long for its lane`);
    if (l.note && !l.stack && l.note.length * 22 * 0.5 > lw - 40) problems.push(`slide ${n}: lane note "${l.note}" is too long for its lane`);
    return `${l.emphasis ? `<rect x="${x0 - 16}" y="62" width="${lw + 32}" height="${Math.max(bottom, stacked ? 622 : 0) - 62}" rx="12" fill="var(--bg2)" fill-opacity=".55" stroke="var(--line)" stroke-dasharray="4 6"/>` : ""}<line x1="${x0}" y1="34" x2="${x1}" y2="34" stroke="var(--line2)"/>${l.label ? `<text class="m" x="${x0}" y="18" font-size="15" letter-spacing="2.2" fill="var(--soft)">${esc(l.label.toUpperCase())}</text>` : ""}${l.note && !l.stack ? `<text x="${x0 + 12}" y="${stacked ? (l.emphasis ? 112 : 140) : rowY - 70}" font-size="22" fill="var(--mute)" font-style="italic">${esc(l.note)}</text>` : ""}`;
  });
  const svg = `<svg class="diagram" viewBox="0 0 1720 640" role="img" aria-label="${esc(s.title)}"><defs><marker id="ah${n}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="9" markerHeight="9" orient="auto"><path d="M1 1 L9 5 L1 9" fill="none" stroke="var(--arrow)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker><marker id="ahr${n}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M1 1 L9 5 L1 9" fill="none" stroke="var(--lit)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></marker></defs><g class="fade" style="--d:100">${bands.join("")}</g>${parts.join("")}</svg>`;
  return { svg, problems };
}

/* ---------- slides ---------- */
const STROKE = (h) => `<svg viewBox="0 0 600 74" preserveAspectRatio="none" aria-hidden="true"><path filter="url(#rough)" fill="var(--stroke)" d="M8 40 C 90 22, 220 18, 340 22 S 540 26, 594 30 L 590 52 C 470 58, 330 56, 210 58 S 60 64, 14 60 Z"/>${h ? `<path filter="url(#rough)" fill="var(--stroke)" opacity=".55" d="M40 56 C 180 50, 380 48, 560 50 L 556 62 C 380 64, 200 66, 44 66 Z"/>` : ""}</svg>`;
function withStroke(text, phrase) {
  const p = phrase ?? String(text).trim().split(/\s+/).pop();
  const i = text.lastIndexOf(p);
  if (!p || i < 0) return esc(text);
  return `${esc(text.slice(0, i))}<span class="stroke">${esc(p)}${STROKE(true)}</span>${esc(text.slice(i + p.length))}`;
}

function slideHtml(s, c, i, num, deck, problems) {
  const eyebrow = (d = 0) => `<div class="eyebrow rise" style="--d:${d}">${num ? `<b>${two(num)}</b>` : ""}${esc(s.kicker ?? "")}</div>`;
  const head = (noteHtml) => `${eyebrow()}<h2 class="rise" style="--d:80" data-fit="title (shorten it to one line)" data-max="76" data-min="56">${esc(s.title)}</h2><p class="note rise" style="--d:160" data-max="30" data-min="24">${noteHtml ? `<span>${noteHtml}</span>` : ""}</p>`;
  const footer = deck.footer && !["title", "closing"].includes(s.layout) ? `<div class="footer">${esc(deck.footer)}</div>` : "";
  let body = "";
  switch (s.layout) {
    case "title":
      body = `<div class="top rise"><span class="eyebrow">${esc(s.kicker ?? "")}</span></div><div class="tbox" data-box><h1 class="rise" style="--d:120" data-fit="title (fewer words)" data-max="178" data-min="110">${s.stroke === false ? esc(s.title) : withStroke(s.title, s.stroke)}</h1></div>${s.subtitle ? `<p class="sub rise" style="--d:260" data-check="subtitle (fewer words)">${inline(s.subtitle)}</p>` : ""}${s.command ? `<div class="cmd rise" style="--d:380" data-fit="command (shorter)" data-max="26" data-min="20"><span>$</span> ${esc(s.command)}</div>` : ""}${s.meta?.length ? `<div class="meta rise" style="--d:460">${s.meta.map((m) => `<span>${esc(m)}</span>`).join("")}</div>` : ""}`;
      break;
    case "statement":
      body = `${eyebrow()}<div class="sbox" data-box><p class="big rise" style="--d:100" data-fit="text (fewer words)" data-max="120" data-min="72">${inline(s.text)}</p>${s.note ? `<p class="lede rise" style="--d:240">${inline(s.note)}</p>` : ""}</div>`;
      break;
    case "points":
      body = `${head(s.note ? inline(s.note) : "")}<ol class="points rise" style="--d:220" data-check="points (shorter bodies or fewer items)">${s.items.map((it, k) => `<li><span class="pt-n">${two(k + 1)}</span><span class="pt-t">${inline(it.title)}</span><span class="pt-body">${inline(it.body ?? "")}</span></li>`).join("")}</ol>`;
      break;
    case "code": {
      const a = s.aside;
      const aside = a ? `<div class="aside" data-check="aside (shorter text)">${a.label ? `<div class="lbl">${esc(a.label)}</div>` : ""}${a.sample ? `<div class="sample">${esc(a.sample).replace(/==([^=]+)==/g, "<mark>$1</mark>")}</div>` : ""}${a.chips?.length ? `<div class="chips">${a.chips.map((ch) => `<span class="chip ${esc(ch.tone ?? "")}"${ch.from ? ` data-from="${ch.from}"` : ""}><b>${esc(ch.tag)}</b>${esc(ch.text ?? "")}</span>`).join("")}</div>` : ""}${a.foot ? `<p class="foot">${inline(a.foot)}</p>` : ""}</div>` : "";
      body = `${head("")}<div class="panel rise${a ? " has-aside" : ""}" style="--d:220"><div class="hdr"><span class="file">${esc(c.label)}</span><span class="range"></span></div><div class="codearea"><div class="code"></div></div>${aside}</div>`;
      break;
    }
    case "terminal":
      body = `${head(s.note ? inline(s.note) : "")}<div class="term rise${s.side ? " with-side" : ""}" style="--d:220"><div class="hdr"><span>${esc(s.window ?? "zsh")}</span><span>${esc(s.label ?? "")}</span></div><pre data-max="24" data-min="16"></pre></div>${s.side ? `<div class="side rise" style="--d:320" data-check="side list (shorter items)">${s.side.title ? `<h3>${esc(s.side.title)}</h3>` : ""}<ol>${s.side.items.map((t) => `<li>${esc(t)}</li>`).join("")}</ol></div>` : ""}`;
      break;
    case "diagram": {
      const g = diagram(s, i + 1);
      problems.push(...g.problems);
      body = `${head(s.note ? inline(s.note) : "")}${g.svg}`;
      break;
    }
    case "closing":
      body = `<div class="cbox" data-box><p class="big rise" data-fit="title (fewer words)" data-max="240" data-min="120">${esc(s.title)}</p>${s.subtitle ? `<p class="tag rise" style="--d:140" data-fit="subtitle (fewer words)" data-max="88" data-min="56">${s.stroke === false ? inline(s.subtitle) : withStroke(s.subtitle, s.stroke)}</p>` : ""}</div><div class="row rise" style="--d:300"><div class="cmd">${s.command ? `<span>$</span> ${esc(s.command)}` : ""}</div>${s.links?.length ? `<div class="links">${s.links.map((l) => esc(l)).join("<br>")}</div>` : ""}</div>`;
      break;
  }
  return `<section class="slide l-${s.layout}">${body}${footer}</section>`;
}


function deckHtml(d, cfg, problems, tokens) {
  const vars = rootCss(tokens);
  const fonts = `@font-face{font-family:"Geist";src:url(data:font/ttf;base64,${font("Geist.ttf")}) format("truetype");font-weight:100 900}@font-face{font-family:"Geist Mono";src:url(data:font/ttf;base64,${font("GeistMono.ttf")}) format("truetype");font-weight:100 900}`;
  // The page around the stage takes the palette's darkest step; custom palettes may add a rule or two.
  const css = readFileSync(resolve(HERE, "deck.css"), "utf8").replace(LEGACY.outer, tokens.outer) + extraCss(tokens);
  const js = readFileSync(resolve(HERE, "runtime.js"), "utf8");
  let num = 0;
  const body = d.slides.map((s, i) => slideHtml(s, cfg[i], i, ["title", "closing"].includes(s.layout) || d.numbers === false ? 0 : ++num, d, problems)).join("");
  const data = JSON.stringify({ slides: cfg }).replace(/</g, "\\u003c");
  const tpls = states.map((s) => `<template id="${s.id}" data-label="${esc(s.label)}" data-range="${esc(s.range)}"${s.wrap ? ' data-wrap="1"' : ""}>${s.html}</template>`).join("");
  return `<!doctype html><html lang="${esc(d.lang ?? "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(d.title)}</title><style>${fonts}${vars}${css}</style></head><body><div id="viewport"><div id="stage"><svg width="0" height="0" style="position:absolute" aria-hidden="true"><filter id="rough" x="-5%" y="-30%" width="110%" height="160%"><feTurbulence type="fractalNoise" baseFrequency="0.035 0.6" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="14"/></filter></svg>${body}<div id="ghosts"></div><div id="counter"></div></div></div>${tpls}<script>window.__DECK=${data};</script><script>${js}</script></body></html>`;
}

function main() {
  const args = process.argv.slice(2);
  const noExport = args.includes("--no-export");
  const [input, out] = args.filter((a) => !a.startsWith("--"));
  if (!input || !out) fail(1, "usage: node build.mjs <deck.json> <output folder> [--no-export]");
  let d;
  try {
    d = JSON.parse(readFileSync(input, "utf8"));
  } catch (err) {
    fail(1, `cannot read ${input}: ${err.message}`);
  }
  const { errors, cfg, tokens, warnings } = prepare(d, dirname(resolve(input)));
  if (errors.length) fail(1, `deck.json has problems:\n- ${errors.join("\n- ")}`);
  for (const w of warnings) console.error(`warning: ${w}`);

  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  const htmlPath = join(outDir, "deck.html");
  const problems = [];
  writeFileSync(htmlPath, deckHtml(d, cfg, problems, tokens));
  console.log(`deck.html (${d.slides.length} slides, ${states.length} code states)`);
  if (noExport) {
    if (problems.length) fail(3, `These don't fit. Shorten them and run again:\n- ${problems.join("\n- ")}`);
    return;
  }

  const chrome = findChrome();
  if (!chrome) fail(2, "deck.html is ready, but checking the fit and exporting PNGs and the PDF needs Google Chrome or Chromium. Install Chrome from https://www.google.com/chrome/ or set CHROME_PATH, then run again.");
  const url = pathToFileURL(htmlPath).href;
  // A private Chrome profile inside the output folder, so a running Chrome doesn't interfere.
  const profile = join(outDir, ".chrome-profile");
  // A fresh profile folder per launch: a Chrome that is still shutting down keeps its profile locked.
  let launch = 0;
  const base = ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check"];
  const flags = [...base, "--hide-scrollbars", "--force-device-scale-factor=1", "--virtual-time-budget=6000", "--window-size=1920,1080"];
  const run = (argv, opts) => {
    for (let tries = 1; ; tries++) {
      const { done, ...o } = opts;
      try {
        return execFileSync(chrome, [`--user-data-dir=${join(profile, String(++launch))}`, ...argv], { timeout: 180000, ...o });
      } catch (err) {
        // Chrome sometimes exits with an error after finishing its work; keep the result if it's there.
        if (done && done(err)) return err.stdout;
        if (tries >= 3) { rmSync(profile, { recursive: true, force: true }); fail(2, `Chrome failed while exporting (${err.message.split("\n")[0]}). Close other headless Chrome runs and try again.`); }
      }
    }
  };

  const dom = run([...flags, "--dump-dom", `${url}?fit`], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"], done: (err) => /data-ready="1"/.test(String(err.stdout ?? "")) });
  if (!/data-ready="1"/.test(dom)) problems.push("the deck did not finish loading in Chrome; run again, and if it repeats, report it");
  const over = /data-overflow="([^"]*)"/.exec(dom)?.[1] ?? "";
  if (over) problems.push(...over.replace(/&quot;/g, '"').replace(/&amp;/g, "&").split("|"));

  mkdirSync(join(outDir, "slides"), { recursive: true });
  rmSync(join(outDir, "deck.pdf"), { force: true });
  for (let i = 1; i <= d.slides.length; i++) {
    const png = join(outDir, "slides", `slide-${two(i)}.png`);
    rmSync(png, { force: true });
    run([...flags, `--screenshot=${png}`, `${url}?still#${i}`], { stdio: "ignore", done: () => existsSync(png) && statSync(png).size > 1000 });
  }
  console.log(`slides/slide-01.png … slide-${two(d.slides.length)}.png`);
  run([...base, "--virtual-time-budget=6000", "--no-pdf-header-footer", `--print-to-pdf=${join(outDir, "deck.pdf")}`, `${url}?still`], { stdio: "ignore", timeout: 240000, done: () => existsSync(join(outDir, "deck.pdf")) && statSync(join(outDir, "deck.pdf")).size > 1000 });
  rmSync(profile, { recursive: true, force: true });
  console.log("deck.pdf");

  if (problems.length) fail(3, `These don't fit at a readable size. Shorten them and run again:\n- ${[...new Set(problems)].join("\n- ")}`);
  console.log(`Done: ${outDir}`);
}

main();
