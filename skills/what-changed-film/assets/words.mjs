// The words on screen: broken into balanced lines, sized to fit, drawn on a 2D canvas over the picture.
import { seg, ease } from "./engine.mjs";
import { SANS, MONO } from "./engine.mjs";
import { groups, best, splits } from "./breaks.mjs";

export function createWords({ W, H, pal, lang, keep = [] }) {
  const P = H > W, m = document.createElement("canvas").getContext("2d"), zh = lang === "zh";
  const problems = [], clean = (t) => t.replace(/`/g, "").replace(/\s+/g, " ");
  const font = (size, hot, small) => `${hot || !small ? 800 : 700} ${size}px ${hot ? MONO : SANS}`, ls = (size, hot, small) => size * (hot ? -0.05 : zh ? 0 : small ? -0.005 : -0.022);
  const wide = (s, size, hot, small) => { m.font = font(size, hot, small); m.letterSpacing = ls(size, hot, small) + "px"; return m.measureText(s).width; };
  // typed (marked) text: a full stop, an apostrophe or a space doesn't take a whole letter's room
  const THIN = /[ .,:;'’!|]/, runs = (s, size) => { const o = []; let x = 0, cur = ""; const flush = () => { if (cur) { o.push({ s: cur, x }); x += wide(cur, size, true); cur = ""; } }; for (const c of s) { if (!THIN.test(c)) { cur += c; continue; } flush(); if (c === " ") { x += wide(c, size, true) - 0.24 * size; continue; } o.push({ s: c, x: x - 0.15 * size }); x += wide(c, size, true) - 0.3 * size; } flush(); return { o, w: x }; };
  const uw = (u, size, small) => (u.hot ? runs(u.s, size).w : wide(u.s, size, false, small));
  function lay(gs, b, size, small) {
    const cut = [0, ...b.cuts, gs.length], sp = wide(" ", size, false, small);
    return cut.slice(1).map((e, i) => { const cur = []; let x = 0; gs.slice(cut[i], e).forEach((g, j) => g.us.forEach((u, k) => { if ((j || k) && u.sp) x += sp; if (u.hot) for (const r of runs(u.s, size).o) cur.push({ s: r.s, hot: true, x: x + r.x }); else cur.push({ s: u.s, hot: false, x }); x += uw(u, size, small); })); return { cur, x, text: gs.slice(cut[i], e).map((g, j) => (j && g.sp ? " " : "") + g.text).join("") }; });
  }
  /** The best mix of size and line breaks: a slightly smaller line that breaks well beats a larger one that splits a phrase. */
  function set(text, { width, max, min, rows, small = false, step = 2, big = P ? 42 : 60, fits = () => true }) {
    const gs = groups(text, keep); let win = null;
    for (let size = max; size >= min; size -= step) { const lost = big * (1 - size / max) + (rows > 3 ? 40 * Math.max(0, 0.72 - size / max) : 0); if (win && lost >= win.c) break; const b = best(gs, { width: (g) => g.us.reduce((n, u, i) => n + (i && u.sp ? wide(" ", size, false, small) : 0) + uw(u, size, small), 0), space: wide(" ", size, false, small), max: width, rows }); if (b && b.cost + lost < (win?.c ?? 1e9) - 1e-9) { const lines = lay(gs, b, size, small); if (fits({ size, lines })) win = { c: b.cost + lost, size, lines }; } }
    if (!win) return null; const bad = splits(text, win.lines.map((l) => l.text), keep); for (const x of bad) problems.push(`"${clean(text)}" splits "${x}" over two lines; shorten the line, or place the break yourself with \\n`); return { size: win.size, lines: win.lines };
  }
  const S = P ? { x: 64, w: 952, top: 170, max: zh ? 112 : 124, min: zh ? 84 : 88, rows: 3 } : { x: 100, w: 1720, top: zh ? 74 : 64, max: zh ? 128 : 146, min: zh ? 96 : 104, rows: 2 };
  const LH = zh ? 1.2 : 1.0;
  /** One size for every headline, so the voice stays even. */
  function layout(words, { capY, endBox }) {
    const heads = words.filter((w) => w.role === "headline"); let size = S.max;
    for (const w of heads) { const f = set(w.text, { width: S.w, max: S.max, min: S.min, rows: S.rows }); if (!f) problems.push(`"${clean(w.text)}" doesn't fit in ${S.rows} lines; shorten it`); else size = Math.min(size, f.size); }
    for (const w of heads) { const f = set(w.text, { width: S.w, max: size, min: S.min * 0.5, rows: 9 }); Object.assign(w, { size: f.size, lines: f.lines, x: S.x, y: S.top, lh: LH }); }
    for (const w of words) if (w.role === "caption") Object.assign(w, one(w.text, 48, S.x, capY));
    const by = Object.fromEntries(["end", "note", "ref"].map((r) => [r, words.find((w) => w.role === r)])), B = endBox;
    const lhE = zh ? 1.2 : 0.96, n = by.note && (set(by.note.text, { width: B.w, max: 52, min: 44, rows: 3, small: true }) ?? (problems.push(`the note "${clean(by.note.text)}" is too long; shorten it`), set(by.note.text, { width: B.w, max: 40, min: 12, rows: 9, small: true })));
    const r = set(by.ref.text, { width: B.w, max: 38, min: 34, rows: 2, small: true }) ?? set(by.ref.text, { width: B.w, max: 34, min: 14, rows: 5, small: true });
    const hn = n ? n.lines.length * n.size * 1.12 + 44 : 0, hr = r.lines.length * r.size * 1.2 + 34; let end = set(by.end.text, { width: B.w, max: B.max, min: 76, rows: 4, step: 4, big: 24, fits: (e) => e.lines.length * e.size * lhE + hn + hr <= B.h });
    if (!end) { problems.push(`the end card's words don't fit; shorten say.end${n ? " or say.note" : ""}`); end = set(by.end.text, { width: B.w, max: 60, min: 20, rows: 9 }); }
    const he = end.lines.length * end.size * lhE, total = he + hn + hr; let y = B.center ? B.y + Math.max(0, (B.h - total) / 2) : B.y;
    Object.assign(by.end, { ...end, x: B.x, y, lh: lhE }); y += he; if (n) { Object.assign(by.note, { ...n, x: B.x + 4, y: y + 44, lh: 1.12, small: true }); y += hn; } Object.assign(by.ref, { ...r, x: B.x + 4, y: y + 34, lh: 1.2, small: true });
    return { headBottom: Math.max(...heads.map((w) => w.y + w.lines.length * w.size * LH + w.size * 0.12)) };
  }
  const one = (text, size, x, y) => ({ size, lines: [{ cur: [{ s: text, hot: false, x: 0 }], x: wide(text, size, false, true) }], x, y, lh: 1.2, small: true });
  const vis = (w, t) => t >= w.t[0] && t < w.t[1];
  /** clip: layer -> [y0, y1] of the picture that belongs to it, or null. */
  function draw(g, words, t, clip) {
    g.textBaseline = "alphabetic";
    for (const w of words) {
      if (!vis(w, t)) continue; if (w.live) { const s = w.live(t); w.lines = [{ cur: [{ s, hot: false, x: 0 }], x: wide(s, w.size, false, true) }]; }
      const c = clip(w.layer); if (!c) continue;
      w.lines.forEach((l, i) => {
        const [a, b] = w.t, still = a < 0 || w.layer !== "a" && w.role === "headline" || w.live, k = still ? 1 : ease.out5(seg(t, a + i * 0.08, a + 0.5 + i * 0.08)), o = w.wiped || b > 1e8 ? 0 : ease.in(seg(t, b - 0.16, b)), base = w.y + i * w.size * w.lh, dy = ((1 - k) * 1.15 - o * 1.15) * w.size;
        for (const [y0, y1] of c) { const cy0 = Math.max(y0, base - w.size * 0.1), cy1 = Math.min(y1, base + w.size * 1.16); if (cy1 <= cy0) continue; g.save(); g.beginPath(); g.rect(0, cy0, W, cy1 - cy0); g.clip(); for (const p of l.cur) { g.font = font(w.size, p.hot, w.small); g.letterSpacing = ls(w.size, p.hot, w.small) + "px"; g.fillStyle = p.hot ? pal.accent : pal.ink; g.fillText(p.s, w.x + p.x, base + w.size * 0.86 + dy); } g.restore(); }
      });
    }
  }
  const boxes = (words, t) => words.filter((w) => vis(w, t) && w.lines).map((w) => ({ text: clean(w.live ? w.live(t) : w.text), role: w.role, layer: w.layer, size: Math.round(w.size), settled: (w.t[0] < 0 || t > w.t[0] + 0.6) && t < w.t[1] - 0.17, x0: w.x, x1: w.x + Math.max(...w.lines.map((l) => l.x)), y0: w.y + w.size * 0.12, y1: w.y + (w.lines.length - 1) * w.size * w.lh + w.size * (w.small ? 0.98 : 1.06) }));
  return { layout, draw, boxes, problems, one, S };
}
