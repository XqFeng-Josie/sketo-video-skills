// Line-up by length: every thing lies on its own shelf with one end at the same line, and the wall is a ruler of upright boards.
import { clamp, smooth } from "../blend/scene.mjs";
import { route } from "../camera.mjs";
import { TYPE } from "../label.mjs";
import { ruler } from "../ruler.mjs";
import { breaks, drop, fit, held, longer, spring } from "./common.mjs";

const THICK = 0.032, CLEAR = 0.045, LEFT = 0.2;
/** Name over number, beside the end of the thing. */
const sign = (type, w, k) => { const a = TYPE.name * 0.95 * k, b = TYPE.number * 0.66 * k, c = TYPE.also * 0.8 * k, list = []; let x = 0; const put = (id, text, size, y, gap) => { if (!text) return; const l = type.line(text, size); list.push({ id, text, size, x, y, w: l.x1 - l.x0, low: Math.min(0, l.y0), top: l.y1 }); x += l.x1 - l.x0 + gap; }; put("about", w.about, c, 0, 0.045 * k); put("number", w.number, b, 0, 0.06 * k); put("also", w.also, c, 0, 0); const wide = x; x = 0; put("name", w.name, a, type.cap * b + 0.055 * k, 0); return { list, w: Math.max(wide, x), h: type.cap * (a + b) + 0.055 * k }; };
const solve = (items, set, type, keep = 0) => { const x0 = set.left + LEFT, x1 = set.right - 0.1, high = set.roof - 0.24 - keep, sum = items.reduce((s, q) => s + q.h, 0); let best = null; for (let k = 1; k > 0.4; k -= 0.05) { const signs = items.map((q) => sign(type, q.words, k)); let z = Math.min(...items.map((q, i) => (x1 - x0 - 0.12 - signs[i].w) / q.metres)); const rows = (v) => items.reduce((s, q, i) => s + Math.max(q.h * v, signs[i].h) + THICK + CLEAR, 0); while (rows(z) > high && z > 0.2 / sum) z *= 0.985; if (rows(z) <= high && (!best || z > best.z * 1.06)) best = { z, k, signs }; } return best; };
/** The scale at which the things fit on shelves, 0 when they don't. */
export const shelfScale = (items, set, type) => solve(items, set, type)?.z ?? 0;

export function shelf(film, items, set, type) {
  const n = items.length, end = film.end ?? {}, x0 = set.left + LEFT, keep = end.line && set.format !== "16:9" ? 0.42 * set.type : 0, high = set.roof - 0.24 - keep, notes = [], long = items.map((q) => q.metres), best = solve(items, set, type, keep) ?? solve(items, set, type), { signs } = best, row = (i, z) => Math.max(items[i].h * z, signs[i].h) + CLEAR;
  // each stop is as large as the longest and the pile of shelves so far allow
  const z = items.map((_, j) => { if (j === n - 1) return best.z; let v = Math.min(...items.slice(0, j + 1).map((q, i) => (set.right - 0.1 - x0 - 0.12 - signs[i].w) / q.metres), best.z * 3.2); while (items.slice(0, j + 1).reduce((s, _, i) => s + row(i, v) + THICK, 0) > high * 0.94 && v > best.z) v *= 0.98; return Math.max(v, best.z); });
  let now = 0; const stops = items.map((q, i) => { const arrive = i ? now + (q.move ?? 1.1) : 0; now = arrive + (i ? q.hold ?? { quick: 0.45, normal: 0.75, long: 1.5 }[q.beat ?? "normal"] : film.title ? 2.4 + longer(film.title) : 1.35); return { i, z: z[i], m: 0, arrive, leave: now }; });
  const T0 = stops.at(-1).arrive, seconds = T0 + (end.line ? 3.8 + longer(end.line) : 3.1); stops.at(-1).leave = seconds; const zoom = route(stops, seconds, { still: 0.01 }), view = (t) => { const v = zoom(t).z; return { z: v, m: -x0 / v }; };
  const base = items.map((_, i) => held(stops, stops.map((s, j) => (j < i ? 0 : items.slice(i + 1, j + 1).reduce((b, _, k) => b + THICK + row(i + 1 + k, z[j]), 0))), (u) => smooth(clamp(u / 0.62)))), slide = (i, t) => { if (!i) return 0; const land = stops[i].arrive - 0.1, u = clamp((t - (land - 0.72)) / 0.72); if (u <= 0) return set.W + 0.4; if (u < 1) return (set.W + 0.4) * (1 - u ** 1.7 * (1.6 - 0.6 * u)); const q = t - land; return Math.max(0, 0.22 * q - 1.9 * q * q); };
  const place = (i, t) => { const v = view(t).z, size = items[i].h * v; return { size, x: x0 + slide(i, t) - items[i].span[0] * size, y: 0 }; }, rise = (i, t) => base[i](t) + (i ? 0 : drop(t, 0.27)), moments = [{ t: 0.27, kind: "pin", gain: 1.5 }]; items.forEach((q, i) => { if (i) moments.push({ t: stops[i].arrive - 0.8, kind: "wind", d: 0.7, gain: 0.6 }, { t: stops[i].arrive - 0.1, kind: "knock", big: i / (n - 1), gain: 1.6 }); });
  const deep = Math.max(0.17, Math.max(...items.map((q) => q.o.back * q.h)) * z[n - 1] * 1.5 + 0.05);
  const at = (i, t) => { const v = view(t).z, top = rise(i, t) + THICK; return { x: x0 + items[i].metres * v + 0.12, z: top + 0.022 + (Math.max(0, set.eye - top) * deep) / (set.dist + deep) + Math.max(0, (Math.min(items[i].h * v, 9) - signs[i].h) / 2), k: spring(t - (i ? stops[i].arrive - 0.05 : 0.42), 0.11, 2.8) }; };
  // the closing line goes where the shelves leave the wall free
  let line = null; if (end.line) { const t = seconds - 0.1, tops = items.map((_, i) => base[i](t)); let room = null; { const low = tops[0] + THICK + Math.max(items[0].h * view(t).z, signs[0].h) + 0.07, top = set.roof - 0.1, a = x0 + 0.05; if (top - low > 0.16) for (const rows of breaks(end.line)) { const f = fit(type, rows.join("|"), [a, low, set.right - 0.14, top - TYPE.mark * set.type - 0.06], TYPE.end * set.type); if (f.over <= 1.02 && (!room || f.size > room.f.size * 1.05)) room = { f, x: a, mid: low + f.h / 2 + 0.04 }; } } for (let k = 0; k < n; k++) { const a = Math.max(...items.slice(0, k + 1).map((_, i) => at(i, t).x + signs[i].w)) + 0.2, lo = tops[k] + THICK + 0.04, hi = set.high - 0.24; for (let j = 0; j <= k; j++) { const top = j ? tops[j - 1] - 0.04 : hi, low = tops[k] + THICK + 0.04; if (j < k) continue; if (set.right - 0.14 - a < 0.7 || top - low < 0.16) continue; for (const rows of breaks(end.line)) { const f = fit(type, rows.join("|"), [a, low, set.right - 0.14, top], TYPE.end * set.type); if (f.over <= 1.02 && (!room || f.size > room.f.size * 1.05)) room = { f, x: a, mid: (low + top) / 2 }; } } } if (room) line = { ...room.f, x: room.x, mid: room.mid, from: T0 + 1.0, to: null }; else notes.push("There is no room for the closing line beside these shelves"); }
  return {
    kind: "shelf", seconds, view, stops, moments, tune: T0, notes, cover: seconds - 0.4, wallAt: deep, way: [0.5, 0.9, -0.5],
    wall: { ...ruler("even", Math.min(...long), (set.W * 1.02) / z[n - 1], film.units, (set.right - x0) / z[n - 1], (set.right - x0) / Math.max(...z)), along: () => x0 },
    things: items.map((q, i) => ({ item: q, place: (t) => place(i, t), show: (t) => slide(i, t) < set.W, lift: (t) => rise(i, t) + THICK, since: stops[i].arrive })),
    shelves: items.map((q, i) => ({ i, thick: THICK, wide: set.W + 0.3, loc: (t) => [slide(i, t), rise(i, t)], show: (t) => i === 0 || slide(i, t) < set.W + 0.3 })),
    signs: signs.map((s, i) => ({ ...s, i, at: (t) => at(i, t) })),
    labels: [], rods: [], title: film.title ? { words: film.title, x: x0 + 0.05, mid: 1.15, from: 0.5, to: stops[0].leave - 0.1 } : null, line, pin: null,
  };
}
