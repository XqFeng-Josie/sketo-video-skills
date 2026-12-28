// Gathers everything about the land: heights, water, names, tracks, all placed on the sheet.
import { execFileSync } from "node:child_process";
import { basename } from "node:path";
import { calm, least, plane, readLand } from "./land.mjs";
import { chain, halves, readMap, readRoutes, tongueOf, trail } from "./osm.mjs";
import { Grid, blur, clamp, distance } from "./grid.mjs";
import { seaMask } from "./print.mjs";
import { imagine, fromPicture } from "./imagine.mjs";
import { guess, nearest } from "./words.mjs";
import { readTrack, through } from "./tracks.mjs";

export class NeedsFixing extends Error { constructor(list) { super(list.join("\n")); this.list = list; } }
const EMPTY = () => ({ peaks: [], places: [], coast: [], water: [], rivers: [], roads: [], runs: [], lifts: [], trails: [], woods: [], routes: {} });
const kmOf = (p) => { let s = 0; for (let i = 1; i < p.length; i++) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return s; };

const WIDE = 9.7 / 6.3, box = (q) => [0, 1].map((k) => [Math.min(...q.map((p) => p[k])), Math.max(...q.map((p) => p[k]))]);
/** Places the story needs in the picture, as [latitude, longitude]: what is listed, and room for the ski runs. */
export const storyPoints = (S, tracks = []) => { const at = (p) => (typeof p === "string" ? S.places[p] : p), list = [...Object.values(S.places), ...Object.values(S.tracks).flatMap((t) => [...(t.points ?? []), t.from, t.to]).map(at), ...tracks]; for (const m of S.moments) if (m.do === "runs" && Array.isArray(at(m.near))) { const P = plane(at(m.near), 0), r = (m.within ?? 2.5) * 0.7; list.push(...[[r, 0], [-r, 0], [0, r], [0, -r]].map((q) => P.from(q))); } return list.filter(Array.isArray); };
/** The highest ground of the land that was asked for: a tall sheet must not cut off the mountain. */
export async function highest(S, cache) { const km = [S.land.width, S.land.width / WIDE], P = plane(S.land.at, S.land.up), { h } = await readLand({ at: S.land.at, up: S.land.up, km }, 220, cache); let k = 0; h.d.forEach((v, i) => { if (v > h.d[k]) k = i; }); return P.from([((k % h.w) / (h.w - 1) - 0.5) * km[0], (0.5 - Math.floor(k / h.w) / (h.h - 1)) * km[1]]); }
/** The rectangle the sheet shows. A width is meant for a wide sheet; on a square or tall one the same land is turned into a frame that has the story in its middle. */
export function framing(S, sheet, points) {
  const [mw, mh] = sheet.win, shape = mw / mh, cut = (S.format ?? "16:9") !== "16:9", own = cut && S.land.tall, up = own?.up ?? S.land.up, of = (at, w) => { const P = plane(at, up); return { at, up, km: [w, w / shape], P, wider: (k) => of(at, k) }; }; if (own?.at) return of(own.at, own.width);
  if (S.land.at) {
    const w = S.land.width * Math.sqrt(shape / WIDE); if (!cut || !points.length) return of(S.land.at, w); const all = [...points, ...(S.high ? [S.high] : [])]; let best = null; // turned a little, a story that is wider than deep fills a tall sheet
    for (let off = -40; off <= 40; off += 10) { const u = up + (own?.up != null ? 0 : off), P = plane(S.land.at, u), [x, y] = box(all.map((p) => P.to(p))), W = clamp(Math.max((x[1] - x[0]) / 0.78, ((y[1] - y[0]) / 0.62) * shape), w * 0.6, w * 1.9), bad = W * (1 + Math.abs(off) / 160); if (!best || bad < best.bad - 1e-9) best = { bad, u, W, at: P.from([(x[0] + x[1]) / 2, (y[0] + y[1]) / 2 + (W / shape) * 0.07]) }; }
    const P = plane(best.at, best.u); const around = (w) => ({ at: best.at, up: best.u, km: [w, w / shape], P, moved: true, wider: around }); return around(best.W); }
  const P0 = plane([0, 1].map((k) => (Math.min(...points.map((p) => p[k])) + Math.max(...points.map((p) => p[k]))) / 2), up), [x, y] = box(points.map((p) => P0.to(p))), w = Math.max((x[1] - x[0]) / 0.7, ((y[1] - y[0]) / 0.66) * shape, 4); return of(P0.from([(x[0] + x[1]) / 2, (y[0] + y[1]) / 2]), w);
}

const plain = (s) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Marks what the story uses (told) or has in its words (read), and gives it the name used there: "Bolzano" where the map says "Bolzano - Bozen". */
export function mentioned(S, places) {
  const words = (keys, first) => { const texts = [...first]; for (const m of S.moments) for (const x of [m, ...(m.stops ?? []), ...(m.list ?? [])]) for (const k of keys) if (typeof x[k] === "string") texts.push(x[k]); return ` ${plain(texts.join(" . ")).replace(/[^\p{L}\p{N}]+/gu, " ")} `; }, has = (text, q) => (/[⺀-￯]/.test(q) ? text.includes(q) : q.length > 2 && text.includes(` ${q.replace(/[^\p{L}\p{N}]+/gu, " ")} `)), keys = Object.keys(S.places).map(plain), read = words(["line", "flag", "small", "name"], [S.title]), used = words(["at", "from", "to", "near"], []);
  for (const p of places) { if (!p.name) continue; const n = [p.name, p.own, p.also, ...halves(p.own)].find((x) => { if (!x) return false; const q = plain(x); return keys.includes(q) || has(read, q) || has(used, q); }); if (n) Object.assign(p, { name: n, told: true, read: has(read, plain(n)) }); }
}
/** The heights for a frame, which is made wider where they lie too far apart for its size. */
export async function landOf(frame, w, cache, log) { const got = await readLand(frame, w, cache, log); if (got.points >= least(got) - 1) return { ...got, frame }; const need = (got.metres * least(got)) / 1000, wide = frame.wider(need); return { ...(await readLand(wide, w, cache, log)), frame: wide, was: frame.km[0], need: S16(need, frame) }; }
/** A width for a tall or square sheet, told as that of a wide one. */
const S16 = (w, f) => (f.moved ? w : w * Math.sqrt(WIDE / (f.km[0] / f.km[1])));
export async function load(S, sheet, cache, { points = 1800, log = () => {} } = {}) {
  const bad = [], warns = [], [mw, mh] = sheet.win; let frame, map = EMPTY(), h, metres = 0, credits = [], km, toKm, sea = null;
  const raw = {}; for (const [k, t] of Object.entries(S.tracks)) if (t.file) { try { raw[k] = readTrack(t.file); } catch (e) { bad.push(`tracks.${k}: ${basename(t.file)} can't be read: ${e.message}`); } }
  if (bad.length) throw new NeedsFixing(bad);
  if (S.imagined) {
    const W = S.land.picture ? fromPicture(S.land, points, mw / mh, execFileSync) : imagine(S.land.imagined, points, mw / mh); if (W.errors?.length) throw new NeedsFixing(W.errors);
    ({ h, sea, km } = W); map = { ...map, ...W.map, words: W.map.words?.map((w) => ({ ...w })) }; frame = { km }; toKm = ([a, b]) => [(a / 100 - 0.5) * km[0], (0.5 - b / 100) * km[1]];
  } else {
    const trails = Object.values(S.tracks).filter((t) => t.trail), asked = { extras: S.land.show, trails: trails.flatMap((t) => t.trail), tongue: tongueOf(S.title), cache, log }, known = Object.values(raw).flat();
    if (trails.length && S.format !== "16:9" && S.land.at && !S.land.tall?.at) { // how far a mapped trail swings out is only known from the map, so the wide sheet is read first
      const wide = await readMap(framing({ ...S, format: "16:9" }, { win: [WIDE, 1] }, []), asked), dir = (r) => (typeof r === "string" ? S.places[r] : r); for (const t of trails) if (dir(t.from) && dir(t.to)) known.push(...(trail(wide, t.trail, dir(t.from), dir(t.to)) ?? [])); }
    const got = await landOf(framing(S, sheet, storyPoints(S, known)), points, cache, log); frame = got.frame; if (got.was) warns.push(`the heights of this land are known every ${Math.round(got.metres)} m, so a sheet ${got.was.toFixed(1)} km wide would show ${Math.round((got.was * 1000) / got.metres)} of them and smooth lumps instead of rock. It is now ${frame.km[0].toFixed(1)} km wide, the least that looks like land. Choose the cut yourself with land.at and a land.width of ${Math.ceil(got.need * 10) / 10} or more`); km = frame.km; const P = frame.P; if (frame.moved) warns.push(`the land was given for a wide sheet. For ${S.format} it is framed around the story instead: "tall": { "at": [${frame.at.map((v) => v.toFixed(4)).join(", ")}], "width": ${km[0].toFixed(1)}, "up": ${Math.round(frame.up)} } inside "land" is what I used; put it there and change it if you want another cut`); toKm = (p) => P.to(p);
    metres = got.metres; credits = got.credits; const own = (km[0] * 1000) / (points - 1); h = calm(got.h, Math.max(got.sharp ? 0.8 : 1.1, (metres / own) * (got.sharp ? 0.36 : 0.8)) * S.land.smooth);
    if (S.land.names || trails.length || S.land.show.length) { map = await readMap(frame, asked); credits.unshift("© OpenStreetMap contributors"); }
    const cell = ([x, y]) => [(x / km[0] + 0.5) * (h.w - 1), (0.5 - y / km[1]) * (h.h - 1)]; sea = seaMask(got.h, map.coast.map((l) => l.map((p) => cell(P.to(p)))));
    // a place can be called by its name on the map
    for (const l of [map.places, map.water, map.peaks]) mentioned(S, l); const named = [...map.places, ...map.peaks, ...map.water.filter((w) => w.name).map((w) => ({ ...w, at: w.rings[0]?.[0] }))]; map.find = (n) => [(x) => [x.name], (x) => [x.own, x.also, ...halves(x.own)]].map((of) => named.find((x) => x.at && of(x).some((s) => s?.toLowerCase() === n.toLowerCase()))).find(Boolean)?.at; map.known = named.map((x) => x.name);
  }
  if (S.imagined) { const named = [...map.places, ...map.peaks, ...(map.words ?? [])]; map.find = (n) => named.find((x) => x.name.toLowerCase() === n.toLowerCase())?.at; map.known = named.map((x) => x.name); }
  const k = mw / km[0], scene = (p) => { const [x, y] = toKm(p); return [x * k, y * k]; }, inside = ([x, y], m = 0.25) => Math.abs(x) < mw / 2 - m && Math.abs(y) < mh / 2 - m;
  const where = (ref, what) => { const p = typeof ref === "string" ? S.places[ref] ?? map.find?.(ref) : ref; if (typeof p === "string") return where(p, what); if (!p) { bad.push(`${what}: there is no place called "${ref}".${guess(ref, [...Object.keys(S.places), ...(map.known ?? [])])} Give it in "places"`); return [0, 0]; } const q = scene(p); if (!inside(q)) bad.push(`${what}: "${typeof ref === "string" ? ref : ref.join(", ")}" lies outside the sheet or on its very edge. Move land.at, or make land.width larger${S.format === "16:9" ? "" : " (for this format: land.tall)"}`); return q; };
  const tracks = {}; for (const [id, t] of Object.entries(S.tracks)) {
    let p; if (t.file) p = raw[id].map(scene); else if (t.points) { const q = t.points.map((x, i) => where(x, `tracks.${id}, place ${i + 1}`)); p = t.straight ? q : through(q); } else { const dir = (r) => (typeof r === "string" ? S.places[r] ?? map.find?.(r) : r), l = trail(map, t.trail, dir(t.from), dir(t.to)), lost = [t.trail].flat().filter((n) => !map.routes[n]?.length); if (lost.length) { const all = [...(await readRoutes(frame, { cache, log })).map((r) => r.name), ...Object.keys(map.routes)], like = [...new Set(lost.flatMap((n) => nearest(n, all)))]; bad.push(`tracks.${id}: OpenStreetMap has no trail called ${lost.map((n) => `"${n}"`).join(" or ")} on this sheet. ${like.length ? `Nearest names: ${like.map((n) => `"${n}"`).join(", ")}. Write one exactly like that` : `place.mjs prints the names there are${all.length ? `, for example "${all[0]}"` : ""}. Without one, give a list of places`}`); continue; } if (!l) { bad.push(`tracks.${id}: the pieces of "${[t.trail].flat().join(", ")}" don't meet between "from" and "to" on this sheet. Move one of them, or add the name of the trail that joins them`); continue; } p = l.map(scene); }
    if (t.reverse) p = p.reverse(); const out = p.filter((q) => !inside(q, 0.02)).length; if (out > p.length * 0.02) bad.push(`tracks.${id} runs off the sheet. ${!S.land.at ? "Give land.at and a larger land.width" : S.format === "16:9" ? "Make land.width larger, or leave out land.at and land.width to have the land fitted around it" : "Give a wider cut in land.tall"}`); tracks[id] = p.filter((q) => inside(q, 0.02));
  }
  const dry = sea ? Grid.from(h.w, h.h, (i, j) => (sea.d[j * h.w + i] > 0.5 ? 0 : Math.max(0.5, h.d[j * h.w + i]))) : h, [, hi] = dry.range(), lo = sea ? 0 : dry.share(0.015), coast = sea && distance(h.w, h.h, (q) => sea.d[q] < 0.5), unit = S.units === "ft" ? 3.28084 : 1;
  if (bad.length) throw new NeedsFixing(bad);
  // a name on the water moves off the shore if it was put too near
  if (sea) for (const w of (map.words ?? []).filter((q) => q.kind === "water")) { const [x0, y0] = scene(w.at), a = Math.max(...w.name.split("|").map((l) => l.length)) * 0.052 + 0.08, b = 0.13 * w.name.split("|").length, wet = (x, y) => [-1, -0.5, 0, 0.5, 1].every((i) => [-1, 0, 1].every((j) => { const p = [x + i * a, y + j * b]; return inside(p, 0.12) && sea.uv(p[0] / mw + 0.5, 0.5 - p[1] / mh) > 0.5; })); let best = null; for (let i = -24; i <= 24; i++) for (let j = -24; j <= 24; j++) { const x = x0 + i * 0.1, y = y0 + j * 0.1, d = Math.hypot(i, j); if ((!best || d < best.d) && wet(x, y)) best = { d, x, y }; } if (best?.d) w.at = S.imagined ? [(best.x / mw + 0.5) * 100, (0.5 - best.y / mh) * 100] : w.at; }
  const spots = [...Object.values(S.places), ...S.moments.flatMap((m) => [m.at, m.near, m.from, m.to]), ...(map.words ?? []).map((w) => w.at)].map((p) => (typeof p === "string" ? map.find?.(p) : p)).filter(Array.isArray).map(scene);
  /** The town a place lies in, for the pin that stands there. */
  const REACH = { city: 9, town: 4, village: 2, hamlet: 1 }, called = (ref) => { const q = where(ref, "a place"), own = typeof ref === "string" ? map.known?.find((n) => plain(n) === plain(ref)) : null; return own ?? map.places.map((p) => ({ p, far: Math.hypot(...scene(p.at).map((v, i) => v - q[i])) / k })).filter(({ p, far }) => S.imagined ? far < km[0] * 0.04 : far < (REACH[p.kind] ?? 0) + km[0] * 0.012).sort((a, b) => (b.p.told ? 1 : 0) - (a.p.told ? 1 : 0) || b.p.people - a.p.people || a.far - b.far)[0]?.p.name ?? null; };
  return { called, spots, lines: Object.values(tracks), frame: { at: frame.at, up: frame.up, km: frame.km }, km, k, map, tracks, scene, where: (r) => where(r, "a place"), inside, metres, credits, warns, unit, L: { h: dry, lo, hi, sea, coast, km, kmPerPoint: km[0] / (h.w - 1) }, stats: (p) => ({ km: kmOf(p) / k }) };
}
export { chain, blur };
