// What is printed on the sheet: tints by height, contour lines, water, roads, names. A flat picture, as big as the land.
import { Grid, blur, chance, clamp, distance, lerp, noise, resize } from "./grid.mjs";
import { hexToOklab, mixOk, oklabToLinear, parseHex } from "./sketo-lint/color.mjs";
import { stack } from "./fonts.mjs";

const gam = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.max(0, v) ** (1 / 2.4) - 0.055) * 255;
/** Colors at 1024 places along a list of [place, color], mixed evenly to the eye. */
export function tints(stops, n = 1024) {
  const out = new Float32Array(n * 3), lab = stops.map(([p, c]) => [p, hexToOklab(c)]);
  for (let i = 0; i < n; i++) { const t = i / (n - 1); let k = 0; while (k < lab.length - 2 && t > lab[k + 1][0]) k++; const [p, a] = lab[k], [q, b] = lab[Math.min(k + 1, lab.length - 1)], f = clamp((t - p) / (q - p || 1)); out.set(oklabToLinear([0, 1, 2].map((j) => lerp(a[j], b[j], f))).map(gam), i * 3); }
  return out;
}
/** A round distance between contour lines: about `want` of them from bottom to top. */
export const step = (range, want) => { const r = range / want, p = 10 ** Math.floor(Math.log10(r)); return [1, 2, 2.5, 5, 10].map((m) => m * p).find((v) => v >= r * 0.8) ?? 10 * p; };

/**
 * The picture under everything else, as RGBA. L: { h, lo, hi, sea, coast } where h is in metres, `sea` is 1 on water and
 * `coast` how far each point is from the shore, all on the same grid.
 */
export function ground(L, look, w) {
  const h = Math.round((w * (L.h.h - 1)) / (L.h.w - 1)), z = resize(L.h, w, h), P = look.print, lut = tints(P.land), n = lut.length / 3, out = new Uint8ClampedArray(w * h * 4), px = w / L.h.w;
  const sea = L.sea && resize(blur(L.sea, 0.8), w, h), coast = L.coast && resize(L.coast, w, h), slut = P.sea && tints(P.sea), range = L.hi - L.lo || 1, S = L.step ?? step(range, P.lines ?? 34), major = S * 5, u = w / 4400;
  const ink = parseHex(P.ink), inkHigh = parseHex(P.inkHigh ?? P.ink), rock = P.rock && parseHex(P.rock), wave = P.wave && parseHex(P.wave), grain = noise(7), kmPer = L.kmPerPoint / px, steepOf = 1 / (kmPer * 1000), dusk = P.shade ?? 0;
  const wideA = (P.thin ?? 0.5) * 1.15 * u, wideB = (P.bold ?? 1.1) * 1.3 * u, aA = P.thinInk ?? 0.4, aB = P.boldInk ?? 0.75;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) {
    const v = z.d[k], a = z.d[i ? k - 1 : k], b = z.d[i < w - 1 ? k + 1 : k], c = z.d[j ? k - w : k], d = z.d[j < h - 1 ? k + w : k], gx = (b - a) / 2, gy = (d - c) / 2, g = Math.hypot(gx, gy) + 1e-6, wet = sea ? clamp((sea.d[k] - 0.5) * 6 + 0.5) : 0, o = k * 4;
    let r, G, B;
    const t = clamp((v - L.lo) / range), q = Math.min(n - 1, (t * (n - 1)) | 0) * 3; r = lut[q]; G = lut[q + 1]; B = lut[q + 2];
    if (wet < 1) {
      if (dusk) { const l = 1 + dusk * clamp((gx * 0.75 + gy * 0.6) * steepOf * 1.3, -0.8, 0.55); r *= l; G *= l; B *= l; }
      if (rock) { let f = clamp((g * steepOf - (P.steep ?? 0.8)) / 0.7) * clamp((t - (P.rockFrom ?? 0.25)) / 0.15) * (P.rockInk ?? 0.7); if (f > 0) f *= 0.8 + 0.35 * grain(i / 26 / u, j / 26 / u, 2); r += (rock[0] - r) * f; G += (rock[1] - G) * f; B += (rock[2] - B) * f; }
      if (aB) { // lines keep one width however steep the ground, and fade where it is so flat that they would smear
        const flat = clamp(g * steepOf * 26); const e = Math.abs(((v / S + 0.5) % 1 + 1) % 1 - 0.5) * S / g, m = Math.abs(((v / major + 0.5) % 1 + 1) % 1 - 0.5) * major / g, tight = clamp((S / g) / (5 * u) - 0.35), f = Math.max(clamp(wideA + 0.5 - e) * aA * tight, clamp(wideB + 0.5 - m) * aB) * flat, hi = clamp((t - (P.inkAt ?? 0.55)) / 0.15);
        r += (lerp(ink[0], inkHigh[0], hi) - r) * f; G += (lerp(ink[1], inkHigh[1], hi) - G) * f; B += (lerp(ink[2], inkHigh[2], hi) - B) * f;
      }
    }
    if (wet > 0 && slut) {
      const off = coast ? coast.d[k] * px : 999, deep = clamp(off / (w * (P.shelf ?? 0.16))) ** 0.7, s = Math.min(n - 1, (deep * (n - 1)) | 0) * 3; let sr = slut[s], sg = slut[s + 1], sb = slut[s + 2];
      if (wave) { const x = off / (13 * u), ring = Math.sqrt(Math.max(0, x)) * 1.9, e = Math.abs((ring % 1) - 0.5) * 2, near = 1 / (1.9 * 0.5 / Math.sqrt(Math.max(x, 0.3)) / (13 * u)), f = clamp(1.1 * u + 0.5 - (1 - e) * 0.5 * near) * clamp(1 - x / (P.waves ?? 22)) * (P.waveInk ?? 0.6); sr += (wave[0] - sr) * f; sg += (wave[1] - sg) * f; sb += (wave[2] - sb) * f; }
      r += (sr - r) * wet; G += (sg - G) * wet; B += (sb - B) * wet;
    }
    if (sea && P.shore) { const e = Math.abs(sea.d[k] - 0.5), gs = Math.hypot(sea.d[i < w - 1 ? k + 1 : k] - sea.d[i ? k - 1 : k], sea.d[j < h - 1 ? k + w : k] - sea.d[j ? k - w : k]) / 2 + 1e-5, f = clamp(1.7 * u + 0.5 - e / gs), c2 = L.shoreInk ??= parseHex(P.shore); r += (c2[0] - r) * f; G += (c2[1] - G) * f; B += (c2[2] - B) * f; }
    out[o] = r; out[o + 1] = G; out[o + 2] = B; out[o + 3] = 255;
  }
  return { w, h, pixels: out, step: S };
}

/** Numbers along the bold lines, set where the slope is even, so the map reads like a map. */
export function heights(L, look, w, S, many = 26) {
  const h = Math.round((w * (L.h.h - 1)) / (L.h.w - 1)), z = blur(L.h, 2), out = [], major = S * 5, sx = w / (z.w - 1);
  for (let j = 14; j < z.h - 14; j += 5) for (let i = 14; i < z.w - 14; i += 5) {
    const k = j * z.w + i, v = z.d[k], near = Math.round(v / major) * major, gx = (z.d[k + 1] - z.d[k - 1]) / 2, gy = (z.d[k + z.w] - z.d[k - z.w]) / 2, g = Math.hypot(gx, gy); if (near <= L.lo || (L.sea && L.sea.d[k] > 0.1) || Math.abs(v - near) > g * 1.5 || g < 1e-3) continue;
    const ang = Math.atan2(gx, -gy), up = ang > Math.PI / 2 ? ang - Math.PI : ang < -Math.PI / 2 ? ang + Math.PI : ang, slope = g / (L.kmPerPoint * 1000); if (Math.abs(up) > 1.1 || slope > 0.75 || slope < 0.02) continue;
    const kx = (z.d[k + 6] ?? v) - 2 * v + (z.d[k - 6] ?? v), bend = Math.abs(kx) / (g * 6), d = (near - v) / g; out.push({ v: near, at: [(i + (gx / g) * d) * sx, (j + (gy / g) * d) * sx], turn: up, bend });
  }
  out.sort((a, b) => a.bend - b.bend); const kept = []; for (const o of out) { if (kept.length >= many) break; if (kept.every((q) => Math.hypot(q.at[0] - o.at[0], q.at[1] - o.at[1]) > w / 9)) kept.push(o); } return kept;
}

/** Rock, as the drawers of mountain maps do it: short strokes down every slope steeper than about 42 degrees, closer together on the side away from the light. The slope is measured, the strokes are drawn. */
export function cliffs(L, look, w, up = 1) {
  const P = look.print, h = Math.round((w * (L.h.h - 1)) / (L.h.w - 1)), z = blur(L.h, 1.3), sx = w / (z.w - 1), run = L.kmPerPoint * 1000 * up, u = w / 4400, r = chance(17), from = P.cragFrom ?? 0.9, color = P.crag ?? P.name, out = []; if (P.cragInk === 0) return out;
  const fall = (x, y) => { const a = x / sx, b = y / sx, gx = (z.at(a + 1, b) - z.at(a - 1, b)) / 2, gy = (z.at(a, b + 1) - z.at(a, b - 1)) / 2; return [gx / run, gy / run]; }, wet = (x, y) => L.sea && L.sea.at(x / sx, y / sx) > 0.3;
  for (let j = 0; j < h; j += 13 * u) for (let i = 0; i < w; i += 13 * u) {
    let x = i + r() * 13 * u, y = j + r() * 13 * u; const [a, b] = fall(x, y), s = Math.hypot(a, b), much = r(); if (s < from || wet(x, y)) continue; const lit = (a * 0.75 + b * 0.6) / s; if (much > clamp((s - from) / 0.55, 0.12, 1) * (lit > 0.2 ? 0.34 : lit > -0.3 ? 0.6 : 0.95)) continue;
    const line = [[x, y]], long = (5 + r() * 13) | 0, bend = (r() - 0.5) * 0.5; for (let k = 0; k < long; k++) { const [p, q] = fall(x, y), g = Math.hypot(p, q); if (g < from * 0.82) break; x -= ((p + q * bend) / g) * 5 * u; y -= ((q - p * bend) / g) * 5 * u; line.push([x, y]); } if (line.length > 2) out.push({ do: "line", at: line, color, width: (1.3 + r() * 2.1) * u, alpha: (0.22 + r() * 0.34) * (P.cragInk ?? 1) });
  }
  return out;
}

/** Turns what OpenStreetMap knows into marks for the canvas. px([lat, lon]) gives a place on the picture. */
export function marks(map, { px, w, h, look, km, unit = 1, skip = [] }) {
  const P = look.print, out = [], u = w / 4400, tallUp = clamp(w / h > 1 ? 1 : 1 + (1 - w / h) * 1.3, 1, 1.55), inside = ([x, y], m = 0) => x > m && y > m && x < w - m && y < h - m, T = look.type, line = (l, o) => { const q = l.map(px); if (q.some((p) => inside(p, -200))) out.push({ do: "line", at: q, ...o }); };
  if (P.wood) for (const l of map.woods) out.push({ do: "area", rings: [l.map(px)], color: P.wood, alpha: P.woodInk ?? 0.5 });
  if (P.lake) for (const l of map.water) { const rings = [...l.rings, ...l.holes].map((r) => r.map(px)); if (rings.some((r) => r.some((p) => inside(p)))) out.push({ do: "area", rings, color: P.lake, edge: P.river, width: 1.6 * u }); }
  if (P.river) for (const r of map.rivers) line(r.line, { color: P.river, width: (r.small ? 1.7 : 3.1) * u * (P.riverWide ?? 1), alpha: r.small ? 0.75 : 0.9 });
  if (P.road) for (const pass of [0, 1]) for (const r of map.roads) { const W = { motorway: 11, trunk: 9.5, primary: 8.5, secondary: 6, tertiary: 4.4 }[r.kind] * u; if (P.roadEdge) line(r.line, pass ? { color: P.road, width: W * 0.62 } : { color: P.roadEdge, width: W }); else if (pass) line(r.line, { color: P.road, width: W * (P.roadWide ?? 0.5) }); }
  if (P.trail) for (const t of map.trails) line(t.line, { color: P.trail, width: 2.4 * u, dash: [9 * u, 8 * u], alpha: 0.8 });
  if (P.lift) { for (const l of map.lifts) { line(l.line, { color: P.lift, width: 2.4 * u }); for (const p of [l.line[0], l.line.at(-1)].map(px)) if (inside(p)) out.push({ do: "dot", at: p, r: 6 * u, color: P.lift }); } for (const r of map.runs) line(r.line, { color: P.lift, width: 1.5 * u, dash: [5 * u, 7 * u], alpha: 0.45 }); }
  const names = [], halo = P.halo, put = (o) => names.push({ do: "name", halo, ...o });
  const big = { city: 84, town: 62, village: 46, hamlet: 36, suburb: 34 }, folk = { city: 1e5, town: 8000, village: 700, hamlet: 60, suburb: 40 }, many = (p) => p.people || folk[p.kind] || 0; // first the towns the story speaks of, then the largest
  for (const p of [...map.places].sort((a, b) => (b.told ? 1 : 0) - (a.told ? 1 : 0) || many(b) - many(a)).slice(0, 24)) { const at = px(p.at); if (!inside(at, 40 * u) || skip.includes(p.name)) continue; put({ text: p.name, at, must: p.read, size: Math.max(p.told ? 70 : 0, big[p.kind] ?? 40) * u * tallUp, font: stack(T.map), weight: p.told || p.kind === "city" || p.kind === "town" ? 600 : 500, color: P.name, mark: "town", ground: P.halo ?? "#ffffff", r: (p.kind === "city" ? 15 : 11) * u, gap: 24 * u, clear: 80 * u }); }
  for (const p of [...map.peaks].sort((a, b) => (b.told ? 1 : 0) - (a.told ? 1 : 0)).slice(0, tallUp > 1 ? 14 : 22)) { const at = px(p.at); if (!inside(at, 60 * u) || skip.includes(p.name)) continue; put({ text: p.ele ? `${p.name}\n${Math.round(p.ele * unit).toLocaleString("en").replace(",", " ")}` : p.name, at, must: p.read, size: (p.told ? 46 : 33) * u * tallUp, font: stack(T.map), weight: 500, color: P.name, mark: "peak", r: 9.5 * u, gap: 19 * u }); }
  // lakes: those of the story first, then the largest, a few of them and each with room around it
  const lakes = map.water.filter((x) => x.name && x.rings.flat().length).map((l) => { const r = l.rings.flat().map(px), X = r.map((p) => p[0]), Y = r.map((p) => p[1]); return { l, at: [(Math.min(...X) + Math.max(...X)) / 2, (Math.min(...Y) + Math.max(...Y)) / 2], wide: Math.max(...X) - Math.min(...X), text: l.name.replace(/\s*[(（][^)）]*[)）]\s*/g, "") }; }).filter(({ l, at, wide, text }) => inside(at, 60 * u) && !skip.includes(l.name) && (l.told || wide > Math.max(km > 60 ? 80 : 44, text.length * 5.5) * u)).sort((a, b) => (b.l.told ? 1 : 0) - (a.l.told ? 1 : 0) || b.wide - a.wide).slice(0, 6), called = new Set();
  for (const { l, at, wide, text } of lakes) { if (called.has(text)) continue; called.add(text); const size = (l.told ? 60 : 50) * u * tallUp; put({ text, at, must: l.read, over: wide > text.length * size * 0.8, gap: Math.min(wide / 2, 60 * u) + 14 * u, clear: Math.min(wide / 2, 60 * u) + 74 * u, pad: 0.55, size, font: stack(T.water ?? T.map), italic: !/[⺀-￯]/.test(text), color: P.waterName ?? P.river }); }
  const long = {}; for (const r of map.rivers) if (r.name) { const q = r.line.map(px); for (let i = 1; i < q.length; i++) if (inside(q[i])) long[r.name] = (long[r.name] ?? 0) + Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); }
  const seenRiver = new Set(); for (const r of [...map.rivers].filter((x) => x.name).sort((a, b) => b.line.length - a.line.length)) { if (seenRiver.has(r.name)) continue; const at = px(r.line[Math.floor(r.line.length / 2)]); if (!inside(at, 90 * u) || !(long[r.name] > w * (km > 100 ? 0.3 : km > 40 ? 0.14 : 0.05))) continue; seenRiver.add(r.name); put({ text: r.name, at, gap: 14 * u, size: 34 * u, font: stack(T.water ?? T.map), italic: true, color: P.waterName ?? P.river }); if (seenRiver.size > (km > 60 ? 12 : 9)) break; }
  return [...out, ...names];
}

/** Which points of a field are sea, from the shore lines (land lies to their left) or, without them, from the heights. */
export function seaMask(h, shores) {
  const { w, h: H } = h, N = w * H;
  if (!shores.length) { const m = h.map((v) => (v <= 0.3 ? 1 : 0)), n = m.d.reduce((s, v) => s + v, 0); return n > N * 0.01 ? m : null; }
  const wall = new Uint8Array(N), seed = [], land = [], put = (x, y) => x >= 0 && y >= 0 && x < w && y < H && (wall[y * w + x] = 1);
  for (const l of shores) for (let q = 1; q < l.length; q++) { const [ax, ay] = l[q - 1], [bx, by] = l[q], len = Math.hypot(bx - ax, by - ay), m = Math.max(1, Math.ceil(len * 2)); if (Math.max(ax, bx) < -2 || Math.max(ay, by) < -2 || Math.min(ax, bx) > w + 2 || Math.min(ay, by) > H + 2) continue; for (let s = 0; s <= m; s++) { const x = lerp(ax, bx, s / m), y = lerp(ay, by, s / m); put(Math.round(x), Math.round(y)); if (len > 0.5 && s === m >> 1) { const nx = -(by - ay) / len, ny = (bx - ax) / len; seed.push([x, y, nx, ny]); land.push([x, y, -nx, -ny]); } } }
  // a marker that has to cross another shore to get where it is says nothing (a spit, a mole)
  // each piece between the shores is what most of its shore says; where a gap in the shore joined land and sea, the nearest shore decides
  const mark = new Uint8Array(N), id = new Int32Array(N).fill(-1), votes = [], cellOf = ([x, y]) => { const i = Math.round(x), j = Math.round(y); return i >= 0 && j >= 0 && i < w && j < H && !wall[j * w + i] ? j * w + i : -1; }, near4 = (k) => { const i = k % w; return [i ? k - 1 : -1, i < w - 1 ? k + 1 : -1, k - w, k + w].filter((q) => q >= 0 && q < N && !wall[q]); };
  for (let k = 0; k < N; k++) { if (wall[k] || id[k] >= 0) continue; const n = votes.length, a = [k]; id[k] = n; votes.push([0, 0]); for (let q; (q = a.pop()) !== undefined;) for (const r of near4(q)) if (id[r] < 0) { id[r] = n; a.push(r); } }
  const side = ([x, y, a, b]) => ([1.5, 2, 2.5].some((d) => cellOf([x + a * d, y + b * d]) < 0) ? -1 : cellOf([x + a * 2.5, y + b * 2.5])), says = [...land.map((p) => [side(p), 0]), ...seed.map((p) => [side(p), 1])].filter(([k]) => k >= 0); for (const [k, v] of says) votes[id[k]][v]++; const clear = votes.map(([a, b]) => (a + b === 0 ? 0 : b < (a + b) * 0.14 ? 2 : a < (a + b) * 0.14 ? 1 : 0)); for (let k = 0; k < N; k++) if (id[k] >= 0) mark[k] = clear[id[k]];
  const vote = [new Uint8Array(N), new Uint8Array(N)]; for (const [k, v] of says) vote[v][k] = 1; const against = (k, v) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const x = (k % w) + i, y = Math.floor(k / w) + j; if (x >= 0 && y >= 0 && x < w && y < H && vote[1 - v][y * w + x]) return true; } return false; }; // the two sides of one shore are five points apart
  let edge = []; for (const [k, v] of says) { if (mark[k] || against(k, v)) continue; mark[k] = v ? 1 : 2; edge.push(k); }
  while (edge.length) { const to = []; for (const k of edge) for (const q of near4(k)) if (!mark[q]) { mark[q] = mark[k]; to.push(q); } edge = to; }
  return h.map((v, k) => (mark[k] === 1 || (wall[k] && v <= 0.5) ? 1 : mark[k] ? 0 : v <= 0.3 ? 1 : 0));
}
export { Grid, distance, mixOk };
