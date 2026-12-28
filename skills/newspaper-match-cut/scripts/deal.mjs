// Deals the lines out over the papers: which paper prints which line, in what type and tint, on what day.
import { LOOKS, mix } from "./looks.mjs";
import { READABLE, reading } from "./spec.mjs";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"], MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"], DAYS_ZH = "日一二三四五六";
export const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0, 2166136261);
export const printed = (d, zh) => (zh ? `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日　星期${DAYS_ZH[d.getUTCDay()]}` : `${DAYS[d.getUTCDay()]}, ${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`);
export const RUN = { front: 52, clipping: 52, stop: 94, loop: 54 }; // fast pages a film of the usual length needs
export const BRAKE = 6; // the last pages of a run that slows down

/** S (checked spec) -> { pages, acts }: pages to print, and acts of page numbers between the holds. */
export function deal(S, fast = RUN[S.ending]) {
  const film = hash(`${S.name}/${S.phrase}`), pages = [], opens = S.sheet, rest = opens ? S.lines.slice(1) : S.lines;
  // the author's order, cut at the holds
  const gaps = [[]], holds = []; for (const l of rest) if (l.hold && opens) { holds.push(l); gaps.push([]); } else gaps.at(-1).push(l);
  const need = Math.ceil(fast / gaps.length), pool = rest.filter((l) => !(l.hold && opens)), again = (() => { let k = film % pool.length; const step = [7, 11, 13, 17, 19, 23].find((s) => pool.length % s) ?? 1; return () => pool[(k = (k + step) % pool.length)]; })();
  const filled = gaps.map((g, i) => { // a short stretch is topped up with lines from elsewhere, set afresh in another paper
    if (gaps.length === 1) { const out = [...g]; while (out.length < need) out.push(...g.slice(0, need - out.length)); return out; }
    const own = new Set(g.map((l) => l.id)), extra = []; let tries = 0; while (g.length + extra.length < need && tries++ < 400) { const l = again(); if (!own.has(l.id) && !extra.slice(-6).some((x) => x.id === l.id)) extra.push(l); }
    return i === gaps.length - 1 ? [...extra, ...g] : [...g, ...extra]; });
  let set = film % 8, prev = -1, n = 0; const total = filled.reduce((a, g) => a + g.length, 0) + holds.length + 1;
  const print = (l, extra = {}) => {
    const i = n++; set = (set + 3) % 8; if (set === prev) set = (set + 1) % 8; if (i % 8 === 7) set = (set + 1) % 8; prev = set;
    const r = hash(`${film}:${i}`), big = l.kind === "head" || l.kind === "banner" || l.kind === "quote", hold = Boolean(extra.hold), u = total > 1 ? i / total : 0;
    const year = S.years ? Math.round(S.years[0] + (S.years[1] - S.years[0]) * u) : 1931 + (r % 95), d = new Date(Date.UTC(year, (r >>> 7) % 12, 1 + ((r >>> 11) % 28)));
    const tint = (S.years && S.look.name === "archive" ? LOOKS.newsprint : S.look).papers[(i * 2) % 5]; // a run through the years starts on yellowed paper and ends on fresh
    pages.push({ at: i + (film % 311), line: l.id, kind: l.kind, text: l.text, set, seed: 1 + (r % 99991), italic: big && !hold && i % 7 === 4, light: big && !hold && i % 5 === 3, low: i % 2 === 1, date: printed(d, S.zh), tint: S.years ? mix(LOOKS.archive.papers[(i * 2) % 5], tint, Math.min(1, u * 1.15)) : tint, ...extra });
    return pages.length - 1;
  };
  const open = opens ? print(S.lines[0]) : null;
  const acts = filled.map((g, i) => ({ pages: g.map((l) => print(l)), hold: holds[i] ? { page: print(holds[i], { hold: true }), read: reading(holds[i].text) } : null }));
  let last = null;
  if (S.last) {
    const l = S.last, base = { at: n + 2 + (film % 311), line: null, text: l.headline, deck: l.deck ?? undefined, name: l.name ?? undefined, date: l.date, seed: 1 + (film % 9973), last: true, tint: (S.years && S.look.name === "archive" ? LOOKS.newsprint : S.look).papers[0] };
    pages.push(S.ending === "clipping" ? { ...base, kind: "cut", set: 3, sheet: true, caption: l.caption } : S.ending === "front" ? { ...base, kind: "banner", set: 0, front: true, sheet: true, caption: l.caption ?? "" } : { ...base, kind: "banner", set: prev === 3 ? 0 : 3 });
    last = { page: pages.length - 1, read: reading(l.headline) };
  }
  return { pages, open, acts, last, slowReadable: !opens || S.lines.slice(-2).every((l) => READABLE.includes(l.kind)) };
}
