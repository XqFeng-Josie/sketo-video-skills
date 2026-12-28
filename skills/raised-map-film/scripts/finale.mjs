// The things that close a film, as paper, string and ink: the slip, the summit's flag, the bib, the row of stamps, the knot and its tag.
import { camera } from "./blend/scene.mjs";
import { add, clamp, cross, even, len, lerp, paced, smooth, spaced, sub, unit } from "./stage.mjs";
import { contrast } from "./sketo-lint/color.mjs";
import { stack } from "./fonts.mjs";
import { chance } from "./grid.mjs";
import { named } from "./sheet.mjs";
import { pieces, unfold } from "./arrive.mjs";

const TAU = Math.PI * 2;
/** Ink that comes line by line, from left to right: a picture that is dark where it is written first. rows: [x0, x1, y0, y1] in pixels. */
export async function inkMask(studio, w, h, rows) {
  const k = Math.min(1, 1400 / w), long = rows.reduce((s, r) => s + r[1] - r[0], 0), m = []; let done = 0; for (const [x0, x1, y0, y1] of rows) { const n = Math.ceil(((x1 - x0) * k) / 3); for (let i = 0; i < n; i++) { const g = Math.round(((done + ((i + 0.5) / n) * (x1 - x0)) / long) * 235); m.push({ do: "rect", box: [(x0 + (i / n) * (x1 - x0)) * k, y0 * k, ((x1 - x0) / n) * k + 1, (y1 - y0) * k], color: `rgb(${g},${g},${g})` }); } done += x1 - x0; } return (await studio.picture({ w: Math.round(w * k), h: Math.round(h * k), ground: "#ffffff", marks: m })).png;
}

/** Seen from far away a cord gets thin. While the camera draws back it swells a little, so the way stays the clearest thing on the sheet. A thread that is lifted at the end (last) moves in the same way. */
export function swell(film, F, sheet, colorOf) {
  const see = camera(F.see(F.seconds - 0.5), sheet.size), ref = Math.min(sheet.size[1], sheet.size[0] * 1.25) / sheet.size[1];
  F.cords.forEach((q, i) => {
    const goal = q.last ?? q.points, mid = goal[goal.length >> 1], px = Math.hypot(see([mid[0], mid[1], mid[2] + 1]).y - see(mid).y), k = clamp((0.0084 * ref) / (2 * q.r * px), 1, 2.4); if (!(k > 1.1) && !q.last) return;
    const p0 = even(q.points, Math.max(0.03, q.r * 1.3)), p1 = q.last ? spaced(q.last, p0.length) : p0, n = q.last ? 12 : 8, ring = (p, r, up) => { const out = []; p.forEach((c, j) => { const t = unit(sub(p[Math.min(p.length - 1, j + 1)], p[Math.max(0, j - 1)])), s = unit(cross(t, [0, 0, 1])), u = cross(s, t); for (let a = 0; a < n; a++) out.push(...add(add([c[0], c[1], c[2] + up], s, Math.cos((a / n) * TAU) * r), u, Math.sin((a / n) * TAU) * r)); }); return out; }, faces = []; for (let j = 0; j < p0.length - 1; j++) for (let a = 0; a < n; a++) { const b = (a + 1) % n; faces.push(j * n + a, j * n + b, (j + 1) * n + b, (j + 1) * n + a); }
    const id = `swell${i}`, raw = (name, v) => film.file(name, Buffer.from(new Float32Array(v).buffer)); film.add({ id, kind: "mesh", sides: 4, verts: raw(`${id}.f32`, ring(p0, q.r * (q.last ? 1 : 0.8), 0)), faces: film.file(`${id}.u32`, Buffer.from(new Uint32Array(faces).buffer)), shapes: [{ verts: raw(`${id}.s0.f32`, ring(p1, q.r * k, q.r * (k - 1) * 0.7)), amount: film.track((t) => { const [a, b] = q.last ? F.ending.up : F.draw; return smooth((t - a) / (b - a)); }) }], material: `cord${colorOf(q.color)}`, show: (t) => t >= F.draw[0] });
  });
}

/** A stamp's edge: small round bites, evenly spaced. */
export function perforated(w, h, r) {
  const out = [], edge = (ax, ay, bx, by) => { const l = Math.hypot(bx - ax, by - ay), n = Math.max(3, Math.round(l / (r * 3.3))), dx = (bx - ax) / l, dy = (by - ay) / l; out.push([ax, ay]); for (let i = 0; i < n; i++) { const c = ((i + 0.5) / n) * l; for (let a = 0; a <= 5; a++) { const f = Math.PI * (1 - a / 5), u = c + Math.cos(f) * r, v = Math.sin(f) * r; out.push([ax + dx * u - dy * v, ay + dy * u + dx * v]); } } }; const x = w / 2, y = h / 2; edge(-x, -y, x, -y); edge(x, -y, x, y); edge(x, y, -x, y); edge(-x, y, -x, -y); return out;
}

/** Swings and comes to rest. */
const settling = (t, t0) => { const a = t - t0; return a < 0 ? 0 : Math.exp(-2.6 * a) * Math.sin(8.5 * a); };

/** o: { S, T, F, sheet, studio, draft, fold, glow, imprint }. Adds what F.ending says. */
export async function finale(film, o) {
  const { S, T, F, sheet, studio, draft, fold, glow, tone, imprint, G } = o, L = S.look, E = F.ending, res = draft ? 260 : 480, bump = { scale: 60, strength: 0.08, distance: 0.01 }, r = chance(9), turns = (F.stamps ?? []).map(() => (r() - 0.5) * 0.09), come = pieces({ S, T, F, sheet, turns, fold }), last = come.last, night = contrast("#ffffff", L.sheet) > 3, soft = { rough: 0.9, spec: 0.12, bump, glow };
  const lines = (q, w, y0, color, k, align = "center", x = w / 2) => q.rows.map((text, i) => ({ do: "text", text, at: [x * k, (y0 + (0.74 + i * 1.05) * q.e) * k], size: q.e * k, align, ...G.face.line, track: (G.face.line.track ?? 0) * q.e * k, color })), print = async (id, w, h, ground, marks) => { film.file(`${id}.png`, (await studio.picture({ w: Math.round(w * res), h: Math.round(h * res), ground, marks: marks(res) })).png); film.material(id, { image: `${id}.png`, ...soft }); };
  const small = (w, h, k, color) => (imprint ? [{ do: "text", text: imprint, at: [w * 0.5 * k, (h - w * 0.034) * k], size: w * 0.034 * k, fit: w * 0.88 * k, align: "center", font: stack(L.type.map), weight: 450, color, alpha: 0.85 }] : []);
  film.material("twine", { color: "#e4dac4", rough: 0.9 }); const string = (id, list, start, d, parent) => film.strands(id, list.map(([material, points, radius = 0.012]) => ({ material, points, radius, start, grow: d })), { caps: true, round: 2, ...(parent ? { parent } : {}) });
  /** A paper that hangs from a point on two strings or one, is let down into its place and swings out. */
  const hang = (first, rope, outline, h, fore = 0.075) => { const down = last.lands - 0.12; film.add({ id: "last", kind: "group", loc: last.loc, rot: (t) => [settling(t, down) * 0.1, settling(t, down + 0.02) * 0.13, last.rot(t)[2]], show: last.show }); film.add({ id: "lastp", kind: "slab", outline, thick: 0.012, material: "last", parent: "last", loc: [0, -fore, -rope - h / 2], rot: [Math.PI / 2, 0, 0] }); string("lasts", first.map((p) => ["twine", p, 0.0095]), last.t - 1, 0.1, "last"); };

  if (E.form === "slip") {
    const q = T.slip; await print("slip", q.w, q.h, L.slip.paper, (k) => lines(q, q.w, (q.h - q.e * (0.95 + (q.rows.length - 1) * 1.05)) / 2, L.slip.ink, k));
    film.grid("slip", { nx: 41, ny: 13, material: "slip", at: (a, b) => { const e = Math.abs(a - 0.5) * 2; return [(a - 0.5) * q.w, (b - 0.5) * q.h, 0.022 * e ** 6 + 0.012 * (b > 0.5 ? (b - 0.5) * 2 : 0) ** 3 * e]; }, loc: last.loc, rot: last.rot, show: last.show });
  }
  if (E.form === "stamps" && T.slip) { // the last and largest stamp carries the closing line
    const q = T.slip, m = 0.085, ground = night ? L.flag.paper : L.sheet, k = res * 0.8; film.file("last.png", (await studio.picture({ w: Math.round(q.w * k), h: Math.round(q.h * k), ground, marks: [{ do: "rect", box: [m * k, m * k, (q.w - m * 2) * k, (q.h - m * 2) * k], color: L.slip.paper }, ...lines(q, q.w, (q.h - q.e * (0.95 + (q.rows.length - 1) * 1.05)) / 2, L.slip.ink, k)] })).png); film.material("last", { image: "last.png", ...soft });
    film.add({ id: "last", kind: "slab", outline: perforated(q.w, q.h, 0.034), thick: 0.008, material: "last", loc: last.loc, rot: last.rot, show: last.show });
  }
  if (E.form === "summit") {
    await print("last", E.w, E.h, tone(L.slip.paper), (k) => [...lines(E, E.w, E.pad * 0.85, L.slip.ink, k), ...small(E.w, E.h, k, L.slip.ink)]);
    film.add({ id: "lastg", kind: "group", loc: [...E.at, E.z], rot: [0, 0, E.yaw], scale: (t) => [unfold(E, t), 1, 1], show: (t) => t >= E.t }); // it comes with a wave in it and hangs flat by the time it is read, so that the letters stand upright: only its margins stay a little bent. In a tall picture it tips towards the reader, who looks down on it
    const rim = (v) => clamp((Math.abs(v - 0.5) - 0.455) / 0.045) ** 2, sheetAt = (a, b, wave) => { const u = E.x0 + a * E.w, x = Math.abs(u) / E.w; const y = -0.014 - rim(a) * 0.016 * E.w * (x > 0.1 ? 1 : 0) - rim(b) * 0.008 * E.w - wave * Math.sin(x * 4.1 + 0.5) * 0.05 * x * E.w, z = -0.03 - (1 - b) * E.h - wave * 0.04 * x * x * E.h, tip = (E.tip ?? 0) * (1 - wave); return [u, y * Math.cos(tip) + z * Math.sin(tip), z * Math.cos(tip) - y * Math.sin(tip)]; };
    film.grid("lastp", { nx: 61, ny: 31, material: "last", parent: "lastg", at: (a, b) => sheetAt(a, b, 0), shapes: [{ amount: (t) => 1 - smooth((t - E.t - 0.1) / 0.8), at: (a, b) => sheetAt(a, b, 1) }] });
  }
  if (E.form === "bib") {
    const { w, h, rope } = E, band = E.more * 0.86, hole = w * 0.014, x = w * 0.43, cut = w * 0.02, title = G.title.find((q) => q.r.length === 1); await print("last", w, h, tone(L.flag.paper), (k) => [{ do: "rect", box: [0, 0, w * k, band * k], color: L.accent }, ...(S.logo ? [] : [{ do: "text", text: S.title, at: [w * 0.5 * k, band * 0.72 * k], size: Math.min(band * 0.62, (w * 0.7) / title.w) * k, align: "center", ...G.face.title, track: (G.face.title.track ?? 0) * band * 0.62 * k, color: L.slip.ink }]), ...lines(E, w, band + E.pad * 0.72, L.ink, k), ...[-1, 1].flatMap((a) => [band * 0.5, h - w * 0.045].map((y) => ({ do: "dot", at: [(w / 2 + a * x) * k, y * k], r: hole * k, color: "#3a3f45" })))]);
    hang([-1, 1].map((a) => [[0, 0, 0.05], [a * x * 0.5, -0.05, -(rope + band * 0.5) * 0.46], [a * x, -0.094, -rope - band * 0.5]]), rope, [[-w / 2 + cut, -h / 2], [w / 2 - cut, -h / 2], [w / 2, -h / 2 + cut], [w / 2, h / 2 - cut], [w / 2 - cut, h / 2], [-w / 2 + cut, h / 2], [-w / 2, h / 2 - cut], [-w / 2, -h / 2 + cut]], h);
  }
  if (E.form === "knot") {
    const { w, h, rope } = E, c = h * 0.2, [a, b] = [E.ends?.[0]?.color ?? 0, E.ends?.[1]?.color ?? 1], C = o.colorOf, s = 0.36, loop = (side) => Array.from({ length: 41 }, (_, i) => { const f = (i / 40) * TAU, x = (s * (1 - Math.cos(f))) / 2; return [side * x, -0.03 - 0.05 * Math.sin(f / 2), Math.sin(f) * 0.13 * Math.sin(f / 2) ** 0.6 + x * 0.28]; }), tail = (side) => Array.from({ length: 21 }, (_, i) => { const f = i / 20; return [side * (0.2 * f + 0.04 * Math.sin(f * 5)), -0.04 - 0.05 * f, -0.3 * f ** 1.15]; });
    film.add({ id: "bow", kind: "group", loc: (t) => [...E.at, lerp(E.low, E.z, smooth((t - E.up[0]) / (E.up[1] - E.up[0])))], rot: [0, 0, E.yaw], show: (t) => t >= F.knot.t }); film.strands("bows", [[a, -1], [b, 1]].flatMap(([col, side]) => [[loop(side), 0.02], [tail(side), 0.02]].map(([p, rad], i) => ({ material: `cord${C(col)}`, points: p, radius: rad, start: F.knot.t + i * 0.12, grow: 0.5 }))), { caps: true, round: 2, parent: "bow" }); film.add({ kind: "ball", radius: 0.052, material: `cord${C(a)}`, parent: "bow", loc: [0, -0.035, 0], scale: [1, 0.8, 1.15] });
    const line = E.top + (E.title ? E.title.size * 1.12 : 0) + E.pad * 0.35; await print("last", w, h, tone(L.slip.paper), (k) => [{ do: "dot", at: [w * 0.5 * k, 0.085 * k], r: 0.034 * k, color: L.slip.ink, edge: L.slip.ink, width: 0.02 * k, alpha: 0.9 }, { do: "dot", at: [w * 0.5 * k, 0.085 * k], r: 0.022 * k, color: "#3a3f45" }, ...(E.head ? [{ do: "text", text: E.head, at: [w * 0.5 * k, 0.29 * k], size: 0.135 * k, fit: w * 0.8 * k, align: "center", font: stack(L.type.flag), weight: L.type.flagWeight, color: L.slip.ink }] : []), ...(E.title ? [{ do: "text", text: E.title.text, at: [w * 0.5 * k, (E.top + E.title.size * 0.86) * k], size: E.title.size * k, align: "center", ...G.face.title, track: (G.face.title.track ?? 0) * E.title.size * k, color: L.slip.ink }] : []), ...lines(E, w, line, L.slip.ink, k), ...small(w, h, k, L.slip.ink)]);
    hang([-1, 1].map((a) => [[a * 0.012, -0.03, 0], [a * 0.03, -E.fore * 0.6 - 0.02, -rope * 0.4], [a * 0.012, -E.fore - 0.02, -rope - 0.085]]), rope, [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c]], h, E.fore);
  }
  const names = F.stamps && named(G, sheet).stamp; for (const [i, q] of (F.stamps ?? []).entries()) {
    const cell = sheet.cells[i], { w, h } = cell, paper = L.cords[o.colorOf(q.color)], ink = contrast("#ffffff", paper) > contrast(L.ink, paper) ? "#ffffff" : L.ink, X = q.line.map((p) => p[0]), Y = q.line.map((p) => p[1]), m = w * 0.1, room = [w - m * 4, h * 0.4], span = Math.max((Math.max(...X) - Math.min(...X)) / room[0], (Math.max(...Y) - Math.min(...Y)) / room[1], 1e-6), cx = (Math.max(...X) + Math.min(...X)) / 2, cy = (Math.max(...Y) + Math.min(...Y)) / 2;
    film.file(`stamp${i}.png`, (await studio.picture({ w: Math.round(w * res * 0.8), h: Math.round(h * res * 0.8), ground: night ? L.flag.paper : L.sheet, marks: ((k) => [{ do: "rect", box: [m * k, m * k, (w - m * 2) * k, (h - m * 2) * k], color: paper }, { do: "line", at: q.line.map(([x, y]) => [(w / 2 + (x - cx) / span) * k, (h * 0.35 - (y - cy) / span) * k]), width: 0.03 * k, color: ink }, ...names.rows[i].map((text, n, l) => ({ do: "text", text, at: [(w / 2) * k, (h * 0.755 + names.e * (0.36 + (n - (l.length - 1) / 2) * 1.04)) * k], size: names.e * k, align: "center", font: stack(L.type.flag), weight: L.type.flagWeight, color: ink }))])(res * 0.8) })).png); film.material(`stamp${i}`, { image: `stamp${i}.png`, ...soft, ...(night ? {} : { glow: { image: true, strength: 0.09 } }) }); // stamps lie flat in the sun and need little of their own
    film.add({ id: `stamp${i}`, kind: "slab", outline: perforated(w, h, w * 0.028), thick: 0.007, material: `stamp${i}`, loc: come.stamps[i].loc, rot: come.stamps[i].rot, show: come.stamps[i].show });
  }
}
export { len, lerp, paced };
