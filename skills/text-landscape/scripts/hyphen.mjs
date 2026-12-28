// Liang hyphenation with the TeX US English patterns (assets/hyphen/hyph-en-us.tex, Gerard D.C. Kuiken,
// all-permissive licence, bundled unmodified). makeHyphenator is self-contained so the page can use the
// same code (render.mjs sends its source to Chrome).
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

/** Read the \patterns{...} and \hyphenation{...} lists from a TeX pattern file. */
export function readTexPatterns(file = resolve(here, "../assets/hyphen/hyph-en-us.tex")) {
  const src = readFileSync(file, "utf8").split("\n").map((l) => l.replace(/%.*$/, "")).join("\n");
  const grab = (cmd) => { const i = src.indexOf(`\\${cmd}{`); if (i < 0) return []; const j = src.indexOf("}", i); return src.slice(i + cmd.length + 2, j).split(/\s+/).filter(Boolean); };
  return { patterns: grab("patterns"), exceptions: grab("hyphenation") };
}

/**
 * Returns hyphenate(word) -> array of break offsets (a break at k means word.slice(0, k) + "-").
 * Keeps at least `left` letters before and `right` letters after a break (TeX's 2 and 3).
 */
export function makeHyphenator({ patterns, exceptions }, { left = 2, right = 3 } = {}) {
  const tree = {};
  for (const p of patterns) {
    const letters = p.replace(/[0-9]/g, ""), points = [];
    let k = 0;
    for (const ch of p) { if (/[0-9]/.test(ch)) points[k] = +ch; else k++; }
    const pts = []; for (let i = 0; i <= letters.length; i++) pts.push(points[i] || 0);
    let node = tree;
    for (const ch of letters) node = node[ch] || (node[ch] = {});
    node._ = pts;
  }
  const exc = new Map(exceptions.map((e) => { const w = e.replace(/-/g, ""), b = []; let k = 0; for (const ch of e) { if (ch === "-") b.push(k); else k++; } return [w, b]; }));
  return function hyphenate(word) {
    const m = /^([^A-Za-z]*)([A-Za-z]+)([^A-Za-z]*)$/.exec(word);
    if (!m) return [];                       // mixed tokens (numbers, URLs, apostrophes inside) are never broken
    const pre = m[1].length, core = m[2], lower = core.toLowerCase();
    if (core.length < left + right) return [];
    let breaks;
    if (exc.has(lower)) breaks = exc.get(lower);
    else {
      const w = `.${lower}.`, pts = new Array(w.length + 1).fill(0);
      for (let i = 0; i < w.length; i++) {
        let node = tree;
        for (let j = i; j < w.length; j++) {
          node = node[w[j]]; if (!node) break;
          if (node._) node._.forEach((v, q) => { if (v > pts[i + q]) pts[i + q] = v; });
        }
      }
      breaks = [];
      for (let k = 1; k < core.length; k++) if (pts[k + 1] % 2 === 1) breaks.push(k);
    }
    return breaks.filter((k) => k >= left && core.length - k >= right).map((k) => k + pre);
  };
}

let cached = null;
export function hyphenator() { if (!cached) cached = makeHyphenator(readTexPatterns()); return cached; }
