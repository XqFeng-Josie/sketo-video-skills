// Line-up: things of nearly the same size, set down one after another on one floor, all at one scale. The boards are all the same height.
import { clamp, smooth } from "../blend/scene.mjs";
import { route } from "../camera.mjs";
import { meet, rects, TYPE } from "../label.mjs";
import { ruler } from "../ruler.mjs";
import { BEATS, drop, held, hides, longer, makeLabel, margin, rodBox, settle, shown, spring, wobble } from "./common.mjs";

/** The scale at which a row on the floor fits, roughly: enough to choose between a row and shelves. */
export const rowScale = (items, set) => Math.min((set.W - 0.5) / items.reduce((s, q) => s + (q.o.left + q.o.right) * q.h * 1.12, 0), (set.roof - 0.5) / Math.max(...items.map((q) => q.h)));
export function lineup(film, items, set, type) {
  const n = items.length, rod = items.map((q) => (q.way === "length" ? 0.085 : 0)), end = film.end ?? {}, kind = end.kind ?? "stay", slimmer = { sizes: { ...TYPE, number: 0.215 }, names: 0.72 * set.type }, most = Math.max(...items.map((q) => q.h)), notes = [];
  // the last picture: as large as the tallest and the row of names allow. A name may reach over its lower neighbor, so the row is packed by what really touches
  const over = TYPE.over * set.type, side = 0.12, marks = margin(type, ruler("even", 1, most, film.units, most * 1.6), set) + 0.05, room = set.W - side - marks, high = set.roof - 0.1, middle = (q) => (q.o.right - q.o.left) / 2;
  let labels = null; const box = (i, k, v, x) => rects(labels[i], k, x + middle(items[i]) * items[i].h * v, items[i].h * v + over * k + rod[i]), pack = (k, v) => {
    const X = [], L = []; items.forEach((q, i) => { const here = q.h * v; let x = i ? X[i - 1] : 0; for (; ; x += 0.01) { const mine = box(i, k, v, x), hit = i && (x - q.o.left * here < X[i - 1] + items[i - 1].o.right * items[i - 1].h * v + 0.05 || items.slice(0, i).some((o, j) => (mine.some((r) => L[j].some((w) => meet(r, w, 0.05))) || mine.some(hides(o.o, o.h * v, X[j], 0.035)) || L[j].some(hides(q.o, here, x, 0.035)) || (rod[j] && mine.some((r) => meet(r, rodBox(o, o.h * v, X[j]), 0.02))) || (rod[i] && L[j].some((w) => meet(w, rodBox(q, here, x), 0.02)))))); if (!hit) { X.push(x); L.push(mine); break; } } });
    const left = Math.min(...items.map((q, i) => Math.min(X[i] - q.o.left * q.h * v, ...L[i].map((r) => r[0])))), right = Math.max(...items.map((q, i) => Math.max(X[i] + q.o.right * q.h * v, ...L[i].map((r) => r[2])))); return { X, left, right, wide: right - left };
  };
  const fitted = (k) => { let v = Math.min(...items.map((q, i) => (high - labels[i].high * k - over * k * 0.8 - rod[i]) / q.h)), p = pack(k, v), least = v * 0.15; while (p.wide > room) { if (v < least) return null; v *= Math.max(0.93, Math.min(0.985, (room / p.wide) ** 0.7)); p = pack(k, v); } return { k, z: v, ...p }; };
  const least = 21 / (TYPE.name * set.type * type.cap * set.px), tryAll = (o) => { labels = items.map((q) => makeLabel(type, q, set, { stack: true, ...o })); const ways = Array.from({ length: 20 }, (_, i) => set.lineup - i * 0.02).filter((k) => k >= least).map(fitted).filter(Boolean), best = Math.max(0, ...ways.map((w) => w.z)), way = ways.find((w) => w.z >= best * 0.94); return way ? { ...way, labels } : null; };
  const wide = tryAll({}), slim = wide && wide.k > 0.5 ? null : tryAll(slimmer), way = slim && (!wide || slim.k > wide.k * 1.1 || slim.z > wide.z * 1.15) ? slim : wide; if (!way) throw new Error(`These ${n} things and their names don't fit side by side in ${set.format}. ${set.format === "16:9" ? "" : "In 16:9 a row has most room. "}Shorten the names, take something out, or choose "glaze" or "plywood", whose letters are narrow.`);
  labels = way.labels; const { k: small, z } = way, each = n > 1 ? Math.min((room - way.wide) / (n - 1), 0.3) : 0, x0 = -((way.wide + each * (n - 1)) / 2) + (side - marks) / 2, X = way.X.map((x, i) => x - way.left + x0 + i * each), ends = items.map((q, i) => { const r = box(i, small, z, X[i]); return [Math.min(X[i] - q.o.left * q.h * z, ...r.map((v) => v[0])), Math.max(X[i] + q.o.right * q.h * z, ...r.map((v) => v[2]))]; }); // units in the last picture
  const pos = X.map((x) => x / z);
  // stops: always wide enough for everything so far
  const stops = []; let now = 0;
  items.forEach((q, i) => {
    const far = i === n - 1, tallest = Math.max(...items.slice(0, i + 1).map((v) => v.h)), left = Math.min(...ends.slice(0, i + 1).map((e) => e[0])) / z, right = Math.max(...ends.slice(0, i + 1).map((e) => e[1])) / z, zi = far ? z : Math.max(z, Math.min((set.tall * 0.94) / tallest, (room - (i ? 0.35 : 0)) / Math.max(1e-9, right - left + 0.0), z * 5)), w = (right - left) * zi;
    const m = far ? 0 : (left + right) / 2 - (i ? Math.min(0.25, (room - w) / 2) : film.title ? (set.format === "16:9" ? -0.55 : 0) : 0.1) / zi, step = i ? stops[i - 1].z / zi : 1; const arrive = i ? now + (q.move ?? clamp(0.72 + 0.35 * Math.log2(step), 0.72, 1.3)) : 0; now = arrive + (i ? q.hold ?? { quick: 0.35, normal: 0.6, long: 1.4 }[q.beat ?? "normal"] : film.title ? 2.5 + longer(film.title) : 1.25); stops.push({ i, z: zi, m, arrive, leave: now });
  });
  const wall = ruler("even", Math.min(...items.map((q) => q.h)), most, film.units, set.high / z, set.high / Math.max(...stops.map((s) => s.z))), land = stops.map((s, i) => (i ? s.arrive - 0.12 : 0.27)), T0 = stops.at(-1).arrive, moments = [], places = labels.map(() => []);
  // labels: the newest is large, the ones before it are small and never touch it
  stops.forEach((s, j) => {
    const next = stops[j + 1]?.z ?? s.z * 0.98, edges = [s.z, s.z * Math.exp(0.035 * Math.sign(next - s.z))].flatMap((q) => wall.edges.map((e) => e.at * q)), at = (i) => (pos[i] - s.m) * s.z, mid = (i) => at(i) + ((items[i].o.right - items[i].o.left) / 2) * items[i].h * s.z, size = (i) => items[i].h * s.z, others = items.slice(0, j + 1).map((q, i) => { const body = hides(q.o, size(i), at(i), 0.03), bar = rod[i] ? rodBox(q, size(i), at(i)) : null; return (r) => body(r) || (!!bar && meet(r, bar, 0.015)); }), big = Math.min(1, small * (j === n - 1 ? 1.25 : 1.55)), plain = (i) => rects(labels[i], small, mid(i), size(i) + over * small + rod[i]);
    const p = settle({ l: labels[j], x: mid(j), foot: size(j) + over * big + rod[j], edges, set, k: big, small: Math.max(least, small * 0.9), avoid: [...others.slice(0, j), ...Array.from({ length: j }, (_, i) => plain(i)).flat()], right: set.right - marks + 0.05 }) ?? { k: small, dx: 0, up: 0 }; places[j][j] = { ...p, dx: p.dx + mid(j) - at(j) };
    const taken = rects(labels[j], p.k, mid(j) + p.dx, size(j) + over * p.k + rod[j] + p.up);
    for (let i = j - 1; i >= 0; i--) { const q = settle({ l: labels[i], x: mid(i), foot: size(i) + over * small + rod[i], edges, set, k: small, small: Math.max(least, small * 0.8), avoid: [...others.filter((_, k) => k !== i), ...taken, ...Array.from({ length: i }, (_, k) => plain(k)).flat()], left: set.left + 0.05, right: set.right - 0.05 }) ?? { k: small, dx: 0, up: 0 }; places[i][j] = { ...q, dx: q.dx + mid(i) - at(i) }; taken.push(...rects(labels[i], q.k, mid(i) + q.dx, size(i) + over * small + rod[i] + q.up)); }
  });
  const lift = [0, 0], up = kind === "lift-off" ? Math.max(0, end.on ? items.findIndex((q) => q.name === end.on) : n - 1) : -1; let seconds, line = null, tune = T0, fire = null;
  // before it leaves it stands long enough for its number, which is what everybody waited for
  if (up >= 0) { const rest = items[up].hold ?? { quick: 1.35, normal: 2.1, long: 2.9 }[items[up].beat ?? "normal"]; fire = { i: up, at: T0 + rest, go: T0 + rest + 0.65 }; const rise = (t) => { const q = Math.max(0, t - fire.go); return 0.34 * q * q + 0.10 * q * q * q; }; fire.rise = rise; seconds = fire.go + 3.0 + (end.line ? 1.5 + longer(end.line) : 0.4); if (end.line) line = { from: fire.go + 2.1 }; tune = fire.go + 2.0; moments.push({ t: fire.at, kind: "rumble", d: 3.4, gain: 1.4 }); }
  else { seconds = T0 + (end.line ? 3.6 + longer(end.line) : 3.0); if (end.line) line = { from: T0 + 1.0 }; }
  stops.at(-1).leave = seconds; const view = route(stops, seconds, { still: up >= 0 ? 0.008 : 0.02 });
  items.forEach((q, i) => { const big = i / Math.max(1, n - 1); if (i) moments.push({ t: stops[i - 1].leave + 0.05, kind: "wind", d: 0.7, gain: 0.35 + 0.25 * big }); moments.push({ t: land[i], kind: i ? "knock" : "pin", big, gain: 1.6 }); });
  const place = (i, t) => { const { z: q, m } = view(t); return { size: items[i].h * q, x: (pos[i] - m) * q, y: 0 }; }, on = stops.map((_, j) => new Set(items.map((_, i) => i).filter((i) => i <= j)));
  return {
    kind: "line-up", seconds, view, stops, wall, moments, tune, notes, cover: up >= 0 ? fire.at - 0.15 : seconds - 0.4, fire,
    things: items.map((q, i) => ({ place: (t) => place(i, t), show: (t) => t > land[i] - 0.62, lift: (t) => Math.max(0, i ? fall(t, land[i], set.high + 0.1) : drop(t, 0.27)) + jump(items, i, land, t, stops) + (fire?.i === i ? fire.rise(t) : 0), lean: (t) => wobble(t - land[i], 0.018) + (fire?.i === i && t > fire.at && t < fire.go + 0.5 ? 0.0035 * Math.sin(t * 71) * smooth((t - fire.at) / 0.4) : 0), turn: (t) => (i ? 10 * Math.exp(-Math.max(0, t - land[i] + 0.35) * 2.2) : 0), since: land[i] })),
    labels: labels.map((l, i) => { const own = places[i], k = held(stops, stops.map((_, j) => own[j]?.k ?? null)), dx = held(stops, stops.map((_, j) => own[j]?.dx ?? null)), rise = held(stops, stops.map((_, j) => own[j]?.up ?? null)), pop = (t) => spring(t - land[i] - 0.06, 0.11, 2.8);
      return { l, i, at: (t) => { const p = place(i, t), s = k(t); return { x: p.x + dx(t), foot: p.size + over * s + rod[i] + rise(t), k: s * pop(t) * (fire?.i === i ? 1 - smooth((t - fire.at) / 0.35) : 1) }; } }; }),
    rods: items.flatMap((q, i) => (q.way === "length" ? [{ i, show: (t) => t > land[i], grow: (t) => smooth((t - land[i] - 0.08) / 0.4) * (fire?.i === i ? 1 - smooth((t - fire.at) / 0.3) : 1) }] : [])), title: film.title ? { words: film.title, x: set.format === "16:9" ? -0.2 : undefined, mid: set.format === "16:9" ? 0.95 : set.roof - 0.3, from: 0.5, to: stops[0].leave } : null, line: line ? { ...line, words: end.line, mid: set.roof - 0.3, to: null } : null, pin: null,
  };
}
/** Set down from above: slows a little before it touches, as a hand would. */
export function fall(t, land, from) { const d = 0.58, u = (t - land + d) / d; if (u <= 0) return from; if (u < 1) return from * (1 - u * u * (1.45 - 0.45 * u)); const q = t - land; return Math.max(0, 0.16 * q - 2.6 * q * q); }
/** The neighbors jump a little when a big one is put down. */
export function jump(items, i, land, t) { let v = 0; for (let j = i + 1; j < items.length; j++) { const q = t - land[j] - 0.02 * (j - i); if (q > 0 && q < 0.3) v += Math.max(0, (0.32 * q - 1.5 * q * q) * 0.8 ** (j - i - 1)) * clamp(items[j].h / items[i].h, 0.6, 1.4) * 0.8; } return v; }
