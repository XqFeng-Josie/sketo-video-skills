// When things happen inside each scene, in beats from the scene's first beat. The picture (assets/scenes.js) and the
// sound (plan.mjs) both read these numbers, so a word and its thump can never drift apart. Runs in Node and in Chrome.
const SIGN = "[\\u3005\\u3040-\\u30ff\\u3400-\\u9fff]", PART = new RegExp(`[「『（《“‘]?${SIGN}[、。，！？：；…」』）》”’]*\\s*|(?:(?!${SIGN})\\S)+\\s*`, "gu"), ONE = new RegExp(SIGN, "u");
/** The pieces a line comes in by: words, or single signs in Chinese and Japanese, which have no spaces. */
export const parts = (s) => s.trim().match(PART) ?? [];
/** How much there is to read, in words. Two signs count as one word. */
export const count = (s) => Math.ceil(parts(s).reduce((n, w) => n + (ONE.test(w) ? 0.5 : 1), 0));
/** How fast the parts of a line follow each other: 1 for words, about twice as fast for signs. */
export const pace = (s) => count(s) / Math.max(1, parts(s).length);
const up = Math.ceil, range = (n) => Array.from({ length: n }, (_, i) => i);

/** Typing: each word goes down in a burst of a few frames, with a breath after it, so the film never rests on half a word. */
export function typing(lines, fpb) {
  const at = []; let t = 0;
  for (const [i, l] of lines.entries()) { if (i) t += 0.22; for (const w of parts(l)) { const n = [...w].length, frames = Math.min(5, up(n * 0.8)); for (let k = 0; k < n; k++) at.push(t + Math.floor((k * frames) / n) / fpb); t += frames / fpb + 0.16; } }
  return { at, end: at.at(-1) ?? 0 };
}
const words = (p) => p.lines.flatMap(parts), read = (p) => count(p.lines.join(" "));

// len: how long the scene runs unless told otherwise · min: the shortest it can be · energy: how full the music is (0 to 3)
// t: named moments · ev: what is heard
export const SCORE = {
  match: { energy: 1, len: (p) => p.pieces.length * p.step, min: (p) => p.pieces.length * 0.5,
    t: (p, L) => { const s = Math.min(p.step, L / p.pieces.length); return { step: s, pop: L - s / 2 }; },
    ev: (p, L, t) => [...p.pieces.map((_, i) => ({ b: i * t.step, k: "cut", i })), { b: t.pop, k: "land" }] },
  statement: { energy: 1, len: (p) => Math.max(3, up((p.small ? 1 : 0) + read(p) * 0.5 + 1.25)), min: (p) => (p.small ? 1 : 0) + read(p) * 0.25 + 1,
    t: (p, L) => { const from = p.small ? 1 : 0, n = words(p).length, step = Math.min((0.5 * read(p)) / n, (L - from - 1) / n); return { from, step, dot: from + 0.25, out: L - 0.75 }; },
    ev: (p, L, t) => [...words(p).map((_, i) => ({ b: t.from + i * t.step, k: "word", i })), { b: t.dot, k: "fly", d: 0.6 }, { b: t.dot + 0.6, k: "land" }] },
  ask: { energy: 0, len: (p, f) => up(0.55 + typing(p.lines, f).end + 1.1), min: (p, f) => up(0.55 + typing(p.lines, f).end + 0.6),
    t: (p, L, f) => ({ from: 0.55, ...typing(p.lines, f), enter: L - 1 }),
    ev: (p, L, t) => [...t.at.filter((_, i) => i % 2 === 0).map((x) => ({ b: t.from + x, k: "key" })), { b: t.enter, k: "enter" }] },
  ring: { energy: 3, len: (p) => (p.lines.length ? Math.max(3, up(read(p) * 0.25 + 2.2)) : 0) + p.pieces.length, min: (p) => (p.lines.length ? 2 : 0) + p.pieces.length,
    t: (p, L) => { const n = p.pieces.length, lead = p.lines.length ? L - n : 0; return { lead, step: 1 }; },
    ev: (p, L, t) => [...p.lines.map((_, i) => ({ b: 0.5 + i * 0.5, k: "word", i })), ...(t.lead ? [{ b: 0, k: "drop" }] : []), ...range(p.pieces.length - 1).map((i) => ({ b: t.lead + 0.5 + i, k: "turn", i }))] },
  window: { energy: 2, len: (p) => p.pieces.length * p.step, min: (p) => p.pieces.length,
    t: (p, L) => { const s = L / p.pieces.length; return { step: s, d: Math.min(0.8, s * 0.62) }; },
    ev: (p, L, t) => range(p.pieces.length - 1).flatMap((i) => [{ b: (i + 1) * t.step - t.d, k: "open", d: t.d }, { b: (i + 1) * t.step, k: "cut", i }]) },
  full: { energy: 3, len: (p) => (p.word ? 2 : 1), min: () => 1, t: (p, L) => ({ tick: Math.min(0.5, L / 2) }), ev: (p, L, t) => [{ b: 0, k: "word", i: 0 }, ...(p.word ? [{ b: t.tick, k: "tick" }] : [])] },
  pile: { energy: 3, len: (p) => Math.max(2, up(p.pieces.length * 0.25 + 0.25)), min: (p) => Math.max(1, p.pieces.length * 0.2),
    t: (p, L) => ({ step: Math.min(0.25, (L - 0.25) / p.pieces.length), tick: L >= 2 ? 1 : 0.5 }),
    ev: (p, L, t) => [...p.pieces.map((_, i) => ({ b: i * t.step, k: "throw", i })), ...(p.word ? [{ b: t.tick, k: "tick" }] : [])] },
  columns: { energy: 3, len: () => 3, min: () => 2, t: () => ({ tick: 0.5 }), ev: (p, L, t) => [{ b: 0, k: "word", i: 1 }, { b: 0, k: "run", d: L }, ...(p.word ? [{ b: t.tick, k: "tick" }] : [])] },
  list: { energy: 2, len: (p) => p.lines.length + 1, min: (p) => p.lines.length * 0.5 + 0.5, t: (p, L) => ({ step: Math.min(1, (L - 0.5) / p.lines.length) }), ev: (p, L, t) => p.lines.map((_, i) => ({ b: i * t.step, k: "hop", i })) },
  contact: { energy: 2, len: (p) => up(1.5 + p.picks.length * 0.5 + 1.75), min: (p) => up(1 + p.picks.length * 0.5 + 1.25),
    t: (p, L) => { const from = L - 1.75 - p.picks.length * 0.5; return { from, step: 0.5, zoom: L - 1.75, full: L - 1 }; },
    ev: (p, L, t) => [{ b: 0, k: "run", d: t.from }, ...p.picks.map((_, i) => ({ b: t.from + i * 0.5, k: "hop", i })), { b: t.zoom, k: "open", d: 0.75 }, { b: t.full, k: "cut", i: 5 }] },
  compare: { energy: 2, len: () => 4, min: () => 3, t: (p, L) => ({ a: L < 4 ? 0.25 : 0.5, b: L / 2, c: L / 2 + Math.min(1, L / 4) }), ev: (p, L, t) => [{ b: 0, k: "word", i: 0 }, { b: t.a, k: "sweep", d: 0.9 }, { b: t.b, k: "sweep", d: 0.8 }, { b: t.c, k: "sweep", d: 0.7 }] },
  scroll: { energy: 2, len: (p) => Math.max(3, p.pieces.length * 2), min: (p) => p.pieces.length * 1.5, t: (p, L) => ({ step: L / p.pieces.length, tick: 0.5 }), ev: (p, L, t) => [...p.pieces.flatMap((_, i) => [{ b: i * t.step, k: "throw", i }, { b: i * t.step + 0.4, k: "scroll", d: t.step - 0.5 }]), ...(p.word ? [{ b: t.tick, k: "tick" }] : [])] },
  collage: { energy: 2, len: (p) => p.sets.length * 2, min: (p) => p.sets.length * 1.5, t: (p, L) => ({ step: L / p.sets.length }), ev: (p, L, t) => p.sets.flatMap((s, i) => [{ b: i * t.step, k: "word", i }, ...s.pieces.map((_, j) => ({ b: i * t.step + j * Math.min(0.5, (t.step - 0.25) / s.pieces.length), k: "pop", i: j }))]) },
  wall: { energy: 3, len: (p) => (p.lines.length ? 4 + p.lines.length * 2 : 4), min: (p) => (p.lines.length ? 4 + p.lines.length * 1.5 : 3),
    t: (p, L) => { const n = p.lines.length, open = 3.6, s = n ? (L - 4) / n : 0; return { back: n ? 3.4 : L - 0.4, open, text: 4, step: s }; },
    ev: (p, L, t) => [{ b: 0, k: "drop" }, { b: 0, k: "run", d: t.back }, ...p.lines.flatMap((l, i) => parts(l).map((_, k) => ({ b: t.text + i * t.step + k * 0.25 * pace(l), k: "word", i: i + k })))] },
  name: { energy: 3, len: (p) => { const s = p.letters > 6 ? 0.25 : 0.5; return up(p.letters * s + (p.pieces.length ? 4 : 2)); }, min: (p) => up(p.letters * 0.25 + (p.pieces.length ? 3 : 1.5)),
    t: (p, L) => { const s = Math.min(p.letters > 6 ? 0.25 : 0.5, (L - (p.pieces.length ? 3 : 1.5)) / p.letters), eye = Math.ceil(p.letters * s * 2) / 2, swap = L - (p.pieces.length ? 3 : 1); return { step: s, eye, swap, out: L - 1 }; },
    ev: (p, L, t) => [...range(p.letters).map((i) => ({ b: i * t.step, k: "letter", i })), { b: t.eye, k: "land" }, ...(p.pieces.length ? range(4).map((i) => ({ b: t.swap + i * 0.5, k: "cut", i })) : []), { b: t.out, k: "close", d: 0.9 }] },
  end: { energy: 0, len: (p, f) => (f >= 18 ? Math.max(5, up(0.6 + typing(p.lines, f).end + 3)) : Math.max(6, up(0.6 + typing(p.lines, f).end + 4))), min: (p, f) => up(0.6 + typing(p.lines, f).end + 2.5),
    t: (p, L, f) => { const y = typing(p.lines, f); return { from: 0.6, ...y, link: Math.ceil((0.6 + y.end + 0.4) * 2) / 2 }; },
    ev: (p, L, t) => [...t.at.filter((_, i) => i % 2 === 0).map((x) => ({ b: t.from + x, k: "key" })), { b: t.link, k: "end" }] },
};
/** How long the change from one scene to the next takes, ending on the beat. */
export const VIA = { cut: 0, open: 0.75, close: 1, blocks: 1, reveal: 1 };
