// Climb: every thing makes the one before it tiny. One board of the wall for every power of ten.
import { smooth } from "../blend/scene.mjs";
import { route } from "../camera.mjs";
import { ruler } from "../ruler.mjs";
import { rects, TYPE } from "../label.mjs";
import { BEATS, drop, held, hides, longer, makeLabel, margin, numbers, place as hang, settle, shown, span, spring, wobble } from "./common.mjs";

export function climb(film, items, set, type) {
  const n = items.length, end = film.end ?? {}, wall = ruler("tens", items[0].h, items.at(-1).h, film.units), labels = items.map((q) => makeLabel(type, q, set)), wideLabels = [...labels], stacked = items.map((q) => makeLabel(type, q, set, { stack: true })), marks = margin(type, wall, set, items.at(-1).h * 3);
  const rod = (i) => (items[i].way === "length" ? 0.13 : 0), tall = items.map((q, i) => Math.min(set.tall - rod(i) * 0.7, set.wide / (q.o.left + q.o.right)) * (!i && set.format !== "16:9" && (film.title || (end.kind === "back" && end.line)) ? 0.66 : 1));
  const slim = set.format !== "16:9"; let stops, places;
  const lay = () => {
    const z = tall.map((v, i) => v / items[i].h), x = [0], at = items.map((q, i) => { if (!i) return film.title ? set.at * 1.3 : set.at * 0.6; const left = set.left + 0.4 + set.lead * 0.55; return Math.min(set.right - 0.1 - q.o.right * tall[i], Math.max(set.at, left + q.o.left * tall[i] * 0.8)); });
    for (let i = 1; i < n; i++) { const p = items[i - 1], small = tall[i] * (p.h / items[i].h), foot = Math.min(1, small + 0.3), r = Math.max(...items[i].o.lo.slice(0, Math.ceil(48 * Math.min(1, foot / tall[i]))).map((v) => (v > 5 ? 0 : -v))); let gap = set.lead * (r > 0.6 ? 0.55 : 1) + r * tall[i] + p.o.right * small; gap = Math.min(Math.max(gap, ((set.right - at[i - 1] + 0.06) * z[i]) / z[i - 1] + items[i].o.left * tall[i]), at[i] - (set.left + 0.36)); x[i] = x[i - 1] + gap / z[i]; }
    return { z, x, at, m: x.map((v, i) => v - at[i] / z[i]) };
  };
  const times = (L) => {
    const out = []; let now = 0;
    for (let i = 0; i < n; i++) {
      const arrive = i ? now + (items[i].move ?? (i === n - 1 ? 1.65 : span(items[i].h / items[i - 1].h))) : 0, wait = i === 0 ? (film.title ? 2.5 + longer(film.title) : 1.3) : items[i].hold ?? BEATS[items[i].beat] ?? BEATS[beat(items, i)];
      now = arrive + wait; out.push({ i, z: L.z[i], m: L.m[i], arrive, leave: now });
    }
    return out;
  };
  places = labels.map(() => []); const stopAt = (j) => { // where the label of the newest thing goes, and the small one of the thing before it
    const L = lay(), z = L.z[j], edges = [z, z * Math.exp(-0.035)].flatMap((v) => wall.edges.map((e) => e.at * v)), size = (i) => items[i].h * z, at = (i) => (L.x[i] - L.m[j]) * z;
    const own = hang(wideLabels[j], stacked[j], () => ({ x: at(j), foot: size(j) + TYPE.over * set.type + rod(j), edges, set, right: slim ? set.right - 0.08 : set.right - marks, small: slim ? 0.66 : 0.8, avoid: [...(j < n - 1 ? [hides(items[j + 1].o, size(j + 1), at(j + 1), 0.02)] : []), ...(slim ? numbers(type, wall, set, z) : [])] })), small = j ? settle({ l: labels[j - 1], x: at(j - 1), foot: size(j - 1) + TYPE.over * set.type * set.small + rod(j - 1) * 0.6, edges, set, k: set.small, small: set.small * 0.7, avoid: [hides(items[j].o, size(j), at(j)), ...(own ? rects(own.l, own.k, at(j) + own.dx, size(j) + TYPE.over * set.type * own.k + rod(j) + own.up) : [])] }) : null; return { own, small, cut: own ? own.cut : 9 };
  };
  items.forEach((_, j) => { const full = tall[j]; let best = null; for (let k = 0; k < 14; k++) { tall[j] = full - 0.014 * k; const r = stopAt(j); if (!best || r.cut < best.r.cut) best = { r, tall: tall[j] }; if (!r.cut) break; } tall[j] = best.tall; places[j][j] = best.r.own ?? { k: 0.8, dx: 0, up: 0 }; labels[j] = best.r.own?.l ?? labels[j]; if (j) places[j - 1][j] = best.r.small ?? { k: 0.3, dx: 0, up: 0, hidden: true }; });
  stops = times(lay());
  const L = lay(), top = stops.at(-1), on = stops.map((_, j) => new Set([j - 1, j])), moments = [{ t: 0.27, kind: "pin", gain: 1.8 }, { t: 0.46, kind: "pin", gain: 0.7 }]; let seconds, line = null, pin = null, tune = null, back = null;
  const you = Math.max(0, items.findIndex((q) => (end.on ? q.name === end.on : q.you))), T0 = top.arrive, kind = end.kind ?? "stay";
  if (kind === "pin") { // a look back down the row: closer to one of them, the pin comes down, and up again
    const it = items[you], zoom = Math.min(tall[you], set.tall * 0.86) / it.h, across = set.format === "16:9" ? -0.25 : -0.3; top.leave = T0 + 1.45; const down = { i: you, z: zoom, m: L.x[you] - across / zoom, arrive: top.leave + 1.5 }; down.leave = down.arrive + 1.45; const up = { i: n - 1, z: top.z, m: top.m, arrive: down.leave + 1.5 };
    const pinned = () => { const l = labels[you], size = it.h * zoom, right = it.o.right * size, foot = size * 0.62, others = items.map((q, i) => (i === you ? null : hides(q.o, q.h * zoom, across + (L.x[i] - L.x[you]) * zoom))).filter(Boolean), p = settle({ l, x: (k) => across + right + 0.12 + ((k < 0.7 ? l.small : l.wide) * k) / 2, foot, edges: wall.edges.map((e) => e.at * zoom), set, k: 0.84, small: 0.45, right: set.right - marks, avoid: [...others, [across - 0.14 * set.type, size, across + 0.14 * set.type, set.high], hides(it.o, size, across)] }); return p ? { ...p, foot, x: across + right + 0.12 + ((p.k < 0.7 ? l.small : l.wide) * p.k) / 2 + p.dx - across } : { k: 0.5, dx: 0, up: 0, hidden: true }; }; stops.push(down, up); on.push(new Set([you]), new Set([n - 1])); labels.forEach((_, i) => { places[i][n] = i === you ? pinned() : null; places[i][n + 1] = i === n - 1 ? places[i][n - 1] : null; });
    const land = down.arrive + 0.12; seconds = up.arrive + (end.line ? 2.5 + longer(end.line) : 1.5); up.leave = seconds; if (end.line) line = { from: up.arrive - 0.35 }; moments.push({ t: land, kind: "pin", gain: 1.5 }, { t: land, kind: "set", gain: 0.9 }, { t: land + 0.12, kind: "bell", gain: 0.6 }); tune = up.arrive;
    pin = { i: you, size: set.type, z: (t, s) => { const q = t - land; return s * 1.0 + 0.03 + (q < 0 ? 2.4 * Math.min(1, -q / 0.34) : 0.06 * Math.exp(-q * 7) * Math.abs(Math.sin(q * 17))); }, squash: (t) => 0.16 * Math.exp(-Math.max(0, t - land) * 9) * (t >= land), show: (t) => t > land - 0.34, foot: up.arrive };
  } else if (kind === "back") {
    const far = Math.log2(top.z ? stops[0].z / top.z : 2); top.leave = T0 + 1.5; const down = { i: 0, z: stops[0].z, m: stops[0].m, arrive: top.leave + Math.min(3.6, Math.max(1.7, 1.1 + 0.13 * far)) }; seconds = down.arrive + (end.line ? 2.9 + longer(end.line) : 1.9); down.leave = seconds; stops.push(down); on.push(new Set([0])); labels.forEach((_, i) => { places[i][n] = i ? null : places[0][0]; }); if (end.line) line = { from: down.arrive + 0.25 }; tune = down.arrive; back = down.arrive;
    moments.push({ t: top.leave, kind: "wind", d: down.arrive - top.leave, gain: 1.1 }, { t: down.arrive - 0.06, kind: "pin", gain: 1.5 });
  } else { seconds = T0 + (end.line ? 3.4 + longer(end.line) : 2.6); top.leave = seconds; if (end.line) { line = { from: T0 + 0.95 }; on[n - 1] = new Set([n - 1]); } tune = T0; }
  const view = route(stops, seconds, { calm: kind === "stay" ? -1.2 : 0 }), lo = Math.log(items[0].h), range = Math.log(items.at(-1).h) - lo;
  items.forEach((q, i) => { if (!i) return; const big = (Math.log(q.h) - lo) / range, go = stops[i - 1].leave, d = stops[i].arrive - go; moments.push({ t: go + 0.05, kind: "wind", d: d * 1.05, gain: 0.4 + 0.5 * big }, { t: stops[i].arrive - 0.1, kind: "knock", big, gain: 1.7 - 0.3 * big }); });
  const place = (i, t) => { const { z, m } = view(t); return { size: items[i].h * z, x: (L.x[i] - m) * z, y: 0 }; };
  return {
    kind: "climb", seconds, view, stops, wall, moments, tune, cover: kind === "back" ? T0 + 0.9 : seconds - 0.4,
    things: items.map((q, i) => ({ place: (t) => place(i, t), lift: i ? () => 0 : (t) => drop(t, 0.265), lean: (t) => (i ? 0 : wobble(t - 0.27, 0.13)) + (back && !i ? wobble(t - back + 0.05, 0.08) : 0), turn: (t) => (i ? 16 * Math.exp(-Math.max(0, t - stops[i].arrive + 0.9) * 1.6) : 0), since: stops[i].arrive })),
    labels: labels.map((l, i) => { const own = places[i], k = held(stops, stops.map((_, j) => own[j]?.k ?? null)), dx = held(stops, stops.map((_, j) => own[j]?.dx ?? null)), up = held(stops, stops.map((_, j) => own[j]?.up ?? null)), seen = shown(stops, on.map((s, j) => s.has(i) && !own[j]?.hidden), (j) => j === i && i > 0), over = TYPE.over * set.type; const beside = pin && i === you;
      return { l, i, at: (t) => { const p = place(i, t), size = k(t), v = seen(t) * (i ? 1 : spring(t - 0.4, 0.09, 3.2)); if (beside && t > stops[n - 1].leave) { const b = own[n]; return { x: p.x + b.x, foot: b.foot + b.up, k: b.k * v }; } return { x: p.x + dx(t), foot: p.size + over * size + up(t) + rod(i) * (size > 0.7 ? 1 : 0.6), k: Math.max(0, size * v) }; } }; }),
    rods: items.flatMap((q, i) => (q.way === "length" ? [{ i, show: () => true }] : [])),
    title: film.title ? { words: film.title, mid: 0.95, from: 0.5, to: stops[0].leave } : null,
    line: line ? { ...line, words: end.line, mid: pin ? 0.8 : kind === "back" ? 0.95 : 1.15, to: null } : null, pin,
  };
}
/** Short where nothing surprises, long where the jump is the biggest of them all. */
export function beat(items, i) { const r = items.map((q, k) => (k ? q.h / items[k - 1].h : 0)), big = Math.max(...r.slice(1, -1)); return r[i] >= 6 && r[i] === big ? "long" : r[i] < 4 ? "quick" : "normal"; }
