// Where a line on screen may break. Pure: the page passes a measuring function, the tests pass a simple one.
// Never inside a marked or quoted phrase, a phrase the scene shows, or between a number and its unit; best after a sentence,
// a colon or a comma. "\n" in the text always breaks.
const isC = (c) => /[⺀-鿿豈-﫿＀-￯　-ヿ]/.test(c), CLOSE = /^[，。！？、：；）》」』”’…,.!?:;)]/;
const words2 = typeof Intl !== "undefined" && Intl.Segmenter ? new Intl.Segmenter("zh", { granularity: "word" }) : null;
const SMALL = /^(a|an|the|of|to|in|on|at|by|for|from|with|and|or|but|as|is|are|was|were|not|no|its|it|that|this|than|per|only|just|now)$/i;
const JOIN = /^(and|or|but|to|of|in|on|at|by|for|from|with|than|then|now|so|because|when|while|that|is|are|was|were|has|had|can|will)$/i;
const MONTH = /^(January|February|March|April|May|June|July|August|September|October|November|December)$/;
const NUM = /^[~≈$£€¥+-]?\d+([.,:]\d+)*$/, UNIT_C = /^(秒|毫秒|分钟|分|小时|天|年|月|日|倍|次|个|张|份|行|条|人|兆|万|亿|%|％)/;
const bare = (s) => s.replace(/^[("“‘「『《]+|[)"”’」』》,.;:!?，。；：！？、…]+$/g, "");

/** Text -> units: { s, hot, sp (a space before it), glue (belongs to the one before), nl (a forced break before it) }. */
export function units(text) {
  const out = []; let sp = false, nl = false, open = false;
  String(text).split("`").forEach((part, i) => {
    const hot = i % 2 === 1; if (!part) return;
    if (hot) { out.push({ s: part, hot, sp, nl, glue: open && !sp && !nl }); sp = nl = false; open = true; return; }
    for (const w of part.match(/\n|[^\S\n]+|\S+/g) ?? []) {
      if (w === "\n") { nl = true; sp = false; open = false; continue; } if (/^\s/.test(w)) { if (!nl) sp = true; continue; }
      const bits = [...w].some(isC) ? (words2 ? [...words2.segment(w)].map((y) => y.segment) : [...w]) : [w];
      bits.forEach((s, j) => { const first = j === 0; out.push({ s, hot: false, sp: first && sp, nl: first && nl, glue: first ? open && !sp && !nl && !(isC(s[0]) && !CLOSE.test(s)) : CLOSE.test(s) }); sp = nl = false; open = true; });
    }
  });
  return out;
}
/** Units that move together. keep: phrases the scene shows, such as "un' ora fa". */
export function groups(text, keep = []) {
  const us = units(text); let plain = ""; for (const u of us) { if (u.nl) plain += "\n"; else if (u.sp) plain += " "; u.at = plain.length; plain += u.s; u.end = plain.length; }
  const hold = []; const add = (a, b) => { if (b > a) hold.push([a, b]); };
  for (const k of keep) { const p = String(k ?? "").replace(/`/g, ""); if (!/\s/.test(p) || p.length > 24) continue; for (let i = plain.indexOf(p); i >= 0; i = plain.indexOf(p, i + 1)) add(i, i + p.length); }
  for (const m of plain.matchAll(/(?<![\p{L}\p{N}])(?:"[^"\n]{1,28}"|'[^'\n]{1,28}'(?![\p{L}\p{N}])|“[^”\n]{1,28}”|‘[^’\n]{1,28}’(?![\p{L}\p{N}])|「[^」\n]{1,16}」|『[^』\n]{1,16}』|《[^》\n]{1,16}》)/gu)) add(m.index, m.index + m[0].length);
  us.forEach((u, i) => { const p = us[i - 1]; if (!p || u.nl || u.glue) return; const a = bare(p.s), b = bare(u.s), ended = a !== p.s && /[^\p{L}\p{N}%]$/u.test(p.s); if (ended) return;
    if (NUM.test(a) && ((/^[\p{L}%]/u.test(b) && !isC(b[0]) && !SMALL.test(b)) || UNIT_C.test(b) || MONTH.test(b))) add(p.at, u.end); if (MONTH.test(a) && NUM.test(b)) add(p.at, u.end);
    /* "note 1", "to 12": a number that has no unit after it belongs to the word before it */ const nx = us[i + 1], own = nx && !nx.nl && bare(u.s) === u.s ? bare(nx.s) : ""; if (!isC(p.s.at(-1)) && /\p{L}$/u.test(a) && NUM.test(b) && (!own || SMALL.test(own))) add(p.at, u.end); });
  const out = []; us.forEach((u, i) => { const inside = i && !u.nl && (u.glue || hold.some(([a, b]) => u.at > a && u.at < b)); if (inside) out.at(-1).us.push(u); else out.push({ us: [u], sp: u.sp, nl: u.nl }); });
  for (const g of out) g.text = g.us.map((u, i) => (i && u.sp ? " " : "") + u.s).join(""); return out;
}
/** How bad a break between two groups is. */
export function cost(prev, next) {
  const a = prev.us.at(-1).s, b = bare(next.us[0].s); if (/[.!?。！？…]["”’」』)]?$/.test(a)) return 0; if (/[:;：；]$/.test(a)) return 0.6; if (/[,，、]$/.test(a)) return 1;
  const x = bare(a); if (/^of$/i.test(b)) return 6; if (SMALL.test(x) || (/^to$/i.test(b) && NUM.test(x))) return 7; return JOIN.test(b) ? 3 : 4;
}
/** The best way to set the groups in at most `rows` lines. width(group) in pixels; space: the width of a space. null: it doesn't fit. */
export function best(gs, { width, space, max, rows }) {
  const w = gs.map(width), n = gs.length; let win = null; const forced = gs.map((g) => g.nl);
  const line = (a, b) => { let x = 0; for (let i = a; i < b; i++) x += w[i] + (i > a && gs[i].sp ? space : 0); return x; };
  const go = (from, cuts, xs, c) => {
    if (cuts.length + 1 > rows) return; if (win && c > win.c) return;
    for (let to = from + 1; to <= n; to++) {
      const x = line(from, to); if (x > max) break;
      if (to === n) { const all = [...xs, x], M = Math.max(...all); let k = c + cuts.length * 0.4; if (all.length > 1) { for (const v of all) k += 2.2 * ((M - v) / M) ** 2; if (from === n - 1 && all.at(-1) < M * 0.4 && gs[from].us.length === 1) k += 1.5; } if (!win || k < win.c - 1e-9) win = { c: k, cuts: [...cuts], xs: all }; }
      else { let k = forced[to] ? 0 : cost(gs[to - 1], gs[to]); if (!forced[to] && from === 0 && to === 1 && k > 1 && (x < max * 0.45 || gs[0].text.length <= 7)) k += 5; if (from > 0 && to === from + 1 && k > 1 && gs[from].text.length <= 7) k += 4; go(to, [...cuts, to], [...xs, x], c + k); if (forced[to]) break; }
    }
  };
  go(0, [], [], 0); return win && { cost: win.c, cuts: win.cuts, widths: win.xs };
}
/** The same choice as text, for a given number of characters a line. Used by the tests and by nothing else that matters. */
export function breakText(text, { max = 24, rows = 3, keep = [] } = {}) { const gs = groups(text, keep), b = best(gs, { width: (g) => g.text.length, space: 1, max, rows }); if (!b) return null; const cut = [0, ...b.cuts, gs.length]; return cut.slice(1).map((e, i) => gs.slice(cut[i], e).map((g, j) => (j && g.sp ? " " : "") + g.text).join("")); }
/** What was split that shouldn't be. rows: the lines as they stand on screen. A break the author wrote with \n is theirs. */
export function splits(text, rows, keep = []) {
  const gs = groups(text, keep), flat = (s) => s.replace(/\s+/g, ""), ends = new Set(); let n = 0; for (const r of rows.slice(0, -1)) { n += flat(r).length; ends.add(n); }
  const bad = []; let at = 0; for (const g of gs) { const a = at, b = a + flat(g.text).length; for (const e of ends) if (e > a && e < b) bad.push(g.text); at = b; } return [...new Set(bad)];
}
/** Phrases on the film's cards, which a headline may repeat. */
export function phrases(spec) { const s = spec.scene ?? {}, o = []; for (const k of ["input", "before", "after", "what"]) for (const v of [s[k]].flat()) if (typeof v === "string") o.push(v.replace(/\n/g, " ")); if (spec.cause?.what) o.push(spec.cause.what); return o; }
