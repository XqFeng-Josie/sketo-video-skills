// What the stories share: values that change from stop to stop, labels that keep clear, words on the wall, small physics.
import { clamp, mix, smooth } from "../blend/scene.mjs";
import { between, label, meet, rects, TYPE } from "../label.mjs";
import { reach } from "../item.mjs";

export const BEATS = { quick: 0.5, normal: 0.75, long: 1.4 };
/** Seconds a line of words needs on top of the usual ones when it is a long one. */
export const longer = (text) => Math.max(0, (text ?? "").length - 22) * 0.028;
/** 0 to 1, once a little too far. */
export const spring = (t, soft = 0.16, rate = 3.2) => (t <= 0 ? 0 : 1 - Math.exp(-t / soft) * Math.cos(Math.PI * rate * t));
/** Let go above the floor so that it lands at `land`: how high it still is, in units, with one small bounce. */
export function drop(t, land, from = 1.9) { const q = t - land, g = 10.4; if (q < 0) return Math.min(from, 0.5 * g * ((Math.sqrt((2 * from) / g) - 0) ** 2 - (Math.sqrt((2 * from) / g) + q) ** 2) >= 0 && q > -Math.sqrt((2 * from) / g) ? from - 0.5 * g * (Math.sqrt((2 * from) / g) + q) ** 2 : from); const b = 0.5 * g * 0.2 * q - 0.5 * g * q * q; return Math.max(0, b); }
/** A little wobble after a knock, in radians. */
export const wobble = (t, by = 0.05, soft = 2.6, rate = 1.7) => (t < 0 ? 0 : by * Math.exp(-t * soft) * Math.sin(2 * Math.PI * rate * t));

/** One value a stop, held while it rests and changed while it moves. A stop without a value takes its neighbor's. */
export function held(stops, values, ease = smooth) {
  const v = values.map((x, i) => x ?? values.slice(i).find((q) => q != null) ?? [...values.slice(0, i)].reverse().find((q) => q != null)); if (v.some((x) => x == null)) return () => null;
  return (t) => { for (let i = stops.length - 1; i >= 0; i--) if (t >= stops[i].arrive || i === 0) { if (i === stops.length - 1) return v[i]; const u = ease(clamp((t - stops[i].leave) / (stops[i + 1].arrive - stops[i].leave))); return mix(v[i], v[i + 1], u); } };
}
/** Whether something is shown at each stop. It folds away as a move begins; `comes`: it is already there when it slides in. */
export function shown(stops, on, comes = () => false) {
  return (t) => { let i = 0; while (i < stops.length - 1 && t >= stops[i + 1].arrive) i++; if (i === stops.length - 1 || t < stops[i].leave) return on[i] ? 1 : 0; const a = on[i], b = on[i + 1]; if (a && b) return 1; if (a) return 1 - smooth((t - stops[i].leave) / 0.3); if (b) return comes(i + 1) ? 1 : Math.max(0, spring(t - stops[i + 1].arrive + 0.16, 0.1, 2.6)); return 0; };
}

/** Lengths of a move that widens the view by this factor. */
export const span = (ratio) => clamp(0.66 + 0.1 * Math.abs(Math.log2(ratio)), 0.78, 1.7);

/** The places a label may stand in, from the best to the worst: a little up or down, a little to the side, then smaller. */
export function settle({ l, x: want, foot, edges, set, avoid = [], k = 1, small = 0.34, far = 8, right = set.right - 0.08, left = set.left + 0.08, ends = true, wall = [] }) {
  const ups = [...Array.from({ length: 141 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.006), ...Array.from({ length: 24 }, (_, i) => 0.44 + i * 0.03)]; let best = null;
  for (let size = k; size >= small - 1e-9; size -= 0.03) {
    if (between(l, size)) continue;
    const half = ((size < 0.7 ? l.small : l.wide) * size) / 2, x = typeof want === "function" ? want(size) : want; for (const side of Array.from({ length: far + 1 }, (_, i) => i).flatMap((i) => (i ? [-i, i] : [0]))) {
      const at = side === 0 ? Math.min(right - half, Math.max(left + half, x)) : x + side * 0.055; if (at - half < left - 1e-6 || at + half > right + 1e-6) continue;
      for (const up of ups) {
        if (up < -l.over_ * 0.5 * size) continue; const r = rects(l, size, at, foot + up); if (r.some((q) => q[3] > set.roof - 0.075 || q[1] < set.line + 0.012) || r.some((q) => avoid.some((o) => (typeof o === "function" ? o(q) : meet(q, o, 0.025))))) continue;
        const cut = ends ? r.filter((q) => edges.some((s) => s > q[1] - 0.016 * size && s < q[3] + 0.008 * size)).length : 0, bad = cut * 3 + Math.abs(up) * 2 + Math.max(0, up - 0.3) * 9 + Math.abs(at - x) * 1.5 + (k - size) * 6; if (!best || bad < best.bad - 1e-9) best = { bad, k: size, dx: at - x, up, cut };
        if (!cut && !side && size === k) break;
      }
    }
    if (best && best.bad < (k - size + 0.03) * 6) break;
  }
  return best;
}
/** The best place for the newest thing's label. If it would be too small for its "about" and its second unit there, these go under and before the number instead. */
export function place(l, stacked, ask) {
  const wide = settle({ l, ...ask(l) }); if (wide && wide.k > 0.8 && !wide.cut) return { ...wide, l }; const tall = stacked && settle({ l: stacked, ...ask(stacked) }), worth = (p, whole) => (p ? p.k * (whole ? 1 : 0.55) - (p.cut ? 0.25 : 0) - Math.abs(p.dx) * 0.1 : -1); return worth(tall, true) > worth(wide, wide?.k > 0.8 || !l.parts.some((p) => p.extra)) ? { ...tall, l: stacked } : wide && { ...wide, l };
}
/** A test for settle: is this rectangle behind a thing of height h that stands at x? Labels hang on the wall, so the thing would hide them. */
export const hides = (o, h, x, room = 0.035) => (q) => { const z0 = q[1] / h, z1 = q[3] / h; if (z0 > 1.02) return false; const r = reach(o, z0, z1); return !!r && q[0] < x + r[1] * h + room && q[2] > x + r[0] * h - room; };

/** The measuring rod over a thing that is as tall as size and stands at x, as a rectangle. */
export const rodBox = (q, size, x) => { const z = (q.rodAt ?? 1) * size; return [x + q.span[0] * size, z + 0.005, x + q.span[1] * size, z + 0.03 + 0.1 * clamp(size * (q.o.left + q.o.right) * 0.6, 0.02, 1)]; };

/** Lines of a title or of a closing sentence, fitted into a box: [x0, z0, x1, z1]. */
export function fit(type, text, room, size, { align = "left" } = {}) {
  const lines = text.split("|").map((s) => s.trim()); let q = size; const wide = () => Math.max(...lines.map((s) => { const l = type.line(s, q); return l.x1 - l.x0; })), lead = 0.98; while ((wide() > room[2] - room[0] || q * (type.cap + (lines.length - 1) * lead) > room[3] - room[1]) && q > size * 0.4) q *= 0.98;
  const w = wide(), h = q * (type.cap + (lines.length - 1) * lead); return { text, size: q, lead, w, h, align, over: Math.max(w / (room[2] - room[0]), h / (room[3] - room[1])) };
}
/** Every sensible way to break a line into up to three rows. A line that has its own breaks keeps them. */
export function breaks(text) {
  if (text.includes("|")) return [text.split("|").map((s) => s.trim())]; const cjk = /[\u3400-\u9fff]/.test(text), w = cjk && !text.includes(" ") ? [...text] : text.split(/ +/), glue = cjk && !text.includes(" ") ? "" : " ", out = [[text]];
  const row = (a, b) => w.slice(a, b).join(glue), stray = (r) => r.some((x) => [...x].length < 3 || /^[,.!?;:，。！？；：]/.test(x)); for (let i = 1; i < w.length; i++) { const two = [row(0, i), row(i)]; if (!stray(two)) out.push(two); if (w.length < 5) continue; for (let j = i + 1; j < w.length; j++) { const three = [row(0, i), row(i, j), row(j)]; if (!stray(three)) out.push(three); } } return out;
}
/** Room for some words above everything that stands in the picture: the largest type first, then the place nearest to where they would like to be. taken: rectangles [x0, z0, x1, z1]. */
export function clear(type, text, size, set, taken, { x: wantX = set.left + 0.14, mid: wantZ = 0.95, right = set.right - 0.14 } = {}) {
  const lead = 0.98, ways = breaks(text).map((rows) => { const w = Math.max(...rows.map((s) => { const l = type.line(s, 1); return l.x1 - l.x0; })); return { rows, w, h: type.cap + (rows.length - 1) * lead }; }), top = set.roof - 0.12; let best = null;
  for (let a = set.left + 0.14; a < right - 0.4; a += 0.05) for (let b = right; b > a + 0.4; b -= 0.1) {
    const low = Math.max(set.line + 0.1, ...taken.map((r) => (r[0] < b + 0.05 && r[2] > a - 0.05 ? r[3] + 0.09 : 0))); if (top - low < 0.1) continue;
    for (const v of ways) { const q = Math.min(size, (b - a) / v.w, (top - low) / v.h); if (q < size * 0.42) continue; const h = v.h * q, mid = Math.min(top - h / 2, Math.max(low + h / 2, wantZ)), score = q / size - 0.05 * (v.rows.length - 1) - 0.09 * Math.abs(mid - wantZ) - 0.11 * Math.abs(a - wantX); if (!best || score > best.score + 1e-9) best = { score, text: v.rows.join("|"), size: q, lead, w: v.w * q, h, x: a, mid, align: "left", over: 1 }; }
  }
  return best;
}
/** How much of the right edge the numbers of the wall need. */
export const margin = (type, wall, set, hi = Infinity) => 0.1 + 0.07 + Math.max(0, ...wall.edges.filter((e) => e.at < hi).map((e) => { const l = type.line(e.mark, TYPE.mark * set.type); return l.x1 - l.x0; }));
/** The numbers on the wall at one scale, as rectangles: in a narrow picture a label may stand between two of them. */
export const numbers = (type, wall, set, z) => { const cap = type.cap * TYPE.mark * set.type; return wall.edges.flatMap((e, i) => { const top = e.at * z, low = i ? wall.edges[i - 1].at * z : 0; if (top > set.high + 0.1 || top - low < cap + 0.1) return []; const l = type.line(e.mark, TYPE.mark * set.type); return [[set.right - 0.14 - (l.x1 - l.x0), top - 0.06 - cap, set.right, top - 0.03]]; }); };
export const makeLabel = (type, item, set, o = {}) => label(type, item.words, { scale: set.type, wide: Math.min(2.15, set.W - 0.35), ...o });
