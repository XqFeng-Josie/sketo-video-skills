// What is on the land: peaks, water, roads, ski runs, trails and names from OpenStreetMap, through the Overpass API.
// One request for one map, kept in the user's folder. Only the rectangle's coordinates are sent, and the name of a trail if one is asked for.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NetworkError, plane } from "./land.mjs";

export const SERVERS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"], CREDIT = "© OpenStreetMap contributors", RIGHTS = "openstreetmap.org/copyright";

/** South, west, north, east of everything the sheet shows. */
export function bounds(frame, grow = 1.02) {
  const P = plane(frame.at, frame.up), [W, H] = frame.km, a = [];
  for (let k = 0; k <= 8; k++) for (const [x, y] of [[k / 8 - 0.5, 0.5], [k / 8 - 0.5, -0.5], [0.5, k / 8 - 0.5], [-0.5, k / 8 - 0.5]]) a.push(P.from([x * W * grow, y * H * grow]));
  return [Math.min(...a.map((p) => p[0])), Math.min(...a.map((p) => p[1])), Math.max(...a.map((p) => p[0])), Math.max(...a.map((p) => p[1]))];
}

/** The question for one map: less detail the wider it is, so that a country costs the server no more than a valley. */
export function question(frame, extras = [], trails = []) {
  const b = `(${bounds(frame).map((v) => v.toFixed(5)).join(",")})`, km = Math.max(...frame.km), known = km > 70 ? '["wikidata"]' : "", q = [];
  q.push(`node["natural"~"^(peak|volcano)$"]["name"]${km > 25 ? '["ele"]' : ""}${known}${b}`, `node["place"~"^(${km > 160 ? "city" : km > 70 ? "city|town" : km > 30 ? "city|town|village" : "city|town|village|hamlet|suburb"})$"]["name"]${b}`);
  q.push(`way["natural"="coastline"]${b}`, `way["natural"="water"]${km > 30 ? '["name"]' : ""}${known}${b}`, `relation["natural"="water"]["name"]${known}${b}`, `way["waterway"="${km > 40 ? "river" : "river"}"]${km > 160 ? '["name"]' : ""}${b}`);
  if (km <= 14) q.push(`way["waterway"="stream"]["name"]${b}`);
  if (km <= 90) q.push(`way["highway"~"^(motorway|trunk|primary${km <= 40 ? "|secondary" : ""}${km <= 14 ? "|tertiary" : ""})$"]${b}`);
  if (extras.includes("runs")) q.push(`way["piste:type"="downhill"]${b}`, `way["aerialway"~"^(cable_car|gondola|chair_lift|mixed_lift)$"]${b}`);
  if (extras.includes("trails")) q.push(`way["highway"~"^(path|track|bridleway|footway)$"]["name"]${b}`);
  if (extras.includes("woods") && km <= 60) q.push(`way["natural"="wood"]${b}`, `way["landuse"="forest"]${b}`);
  for (const t of trails) { const n = t.replace(/["\\]/g, ""); q.push(`relation["route"]["name"="${n}"]${b}`, `way["highway"]["name"="${n}"]${b}`); }
  return `[out:json][timeout:90][maxsize:268435456];(${q.map((s) => `${s};`).join("")});out geom qt;`;
}

/** Which signed routes cross this land, for walking, cycling and skiing, and which huts, passes and stations stand on it. Their lines are cut off at its edge, so that a way across a continent is no larger than one round a lake. */
export const routesQuestion = (frame) => { const b = bounds(frame, 1).map((v) => v.toFixed(5)).join(","); return `[out:json][timeout:90][maxsize:268435456];(relation["type"="route"]["route"~"^(hiking|foot|walking|running|bicycle|mtb|ski|piste)$"]["name"](${b});relation["type"="route"]["piste:type"~"^(nordic|skitour|hike)$"]["name"](${b}););out geom(${b}) qt;(nwr["tourism"~"^(alpine_hut|wilderness_hut|camp_site|viewpoint)$"]["name"](${b});nwr["natural"="saddle"]["name"](${b});nwr["railway"="station"]["name"](${b}););out center 600;`; };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const readMap = async (frame, { extras = [], trails = [], tongue = null, cache, log = () => {} }) => sort(await ask(question(frame, extras, trails), cache, log, "what is on this land"), tongue);
export const readRoutes = async (frame, { cache, log = () => {} }) => signed(await ask(routesQuestion(frame), cache, log, "the signed routes here"), frame);
/** Huts, camps, passes, viewpoints and stations with a name, from the same answer. */
export const readSpots = async (frame, { cache, log = () => {} }) => spots(await ask(routesQuestion(frame), cache, log, "the signed routes here"));
export const spots = ({ elements = [] }) => elements.filter((e) => e.tags?.name && e.tags.type !== "route" && (e.center ?? e).lat != null).map((e) => { const c = e.center ?? e, t = e.tags; return { name: t.name, at: [c.lat, c.lon], ele: metres(t.ele), kind: t.natural === "saddle" ? "pass" : t.railway ? "station" : /hut/.test(t.tourism) ? "hut" : t.tourism === "camp_site" ? "camp" : "view" }; });
async function ask(q, cache, log, what) {
  const file = join(cache, `osm-${createHash("sha256").update(q).digest("hex").slice(0, 12)}.json`); mkdirSync(cache, { recursive: true });
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8"));
  const said = [];
  for (const [k, url] of SERVERS.entries()) {
    log(k ? `Asking a second server, ${new URL(url).host}` : `Asking OpenStreetMap (${new URL(url).host}) for ${what}`);
    for (let go = 0; go < 2; go++) {
      try {
        const r = await fetch(url, { method: "POST", headers: { "user-agent": "raised-map-film/1.0", "content-type": "application/x-www-form-urlencoded" }, body: `data=${encodeURIComponent(q)}`, signal: AbortSignal.timeout(120000) }), text = await r.text();
        if (r.status === 429 || r.status === 504) { said.push(`${new URL(url).host} is busy`); if (!go) await wait(8000); continue; }
        if (!r.ok) { said.push(`${new URL(url).host} answered ${r.status}`); break; }
        const data = JSON.parse(text); if (/runtime error|timed out/i.test(data.remark ?? "")) { said.push(`${new URL(url).host} gave up: the area is too large`); break; }
        writeFileSync(file, JSON.stringify({ elements: data.elements })); return data;
      } catch (e) { said.push(`${new URL(url).host}: ${e.name === "TimeoutError" ? "no answer in two minutes" : e.message}`); break; }
    }
  }
  throw new NetworkError(`OpenStreetMap couldn't be asked (${[...new Set(said)].join("; ")}). These servers are run by volunteers and are sometimes full: wait a minute and run this again. The land itself is already kept.`);
}

const line = (g) => (g ?? []).filter(Boolean).map((p) => [p.lat, p.lon]), metres = (v) => { const n = parseFloat(String(v ?? "").replace(",", ".")); return Number.isFinite(n) ? (/ft|'/.test(v) ? n * 0.3048 : n) : null; };
/** A line that was cut off at the edge comes with gaps: each piece by itself. */
const pieces = (g) => { const out = [[]]; for (const p of g ?? []) if (p) out.at(-1).push([p.lat, p.lon]); else if (out.at(-1).length) out.push([]); return out.filter((l) => l.length > 1); };
const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-7 && Math.abs(a[1] - b[1]) < 1e-7;
/** Joins pieces that share an end. Rings come out closed. */
/** Only shores that close: half of one would be filled straight across the land. */
const whole = (m) => chain(m.filter((x) => x.geometry).map((x) => line(x.geometry))).filter((r) => r.length > 3 && same(r[0], r.at(-1)));
export function chain(parts) {
  const left = parts.filter((p) => p.length > 1).map((p) => [...p]), out = [];
  while (left.length) {
    let c = left.shift();
    for (let hit = true; hit;) { hit = false; for (let i = 0; i < left.length; i++) { const p = left[i]; if (same(c.at(-1), p[0])) c = [...c, ...p.slice(1)]; else if (same(c.at(-1), p.at(-1))) c = [...c, ...p.reverse().slice(1)]; else if (same(c[0], p.at(-1))) c = [...p, ...c.slice(1)]; else if (same(c[0], p[0])) c = [...p.reverse(), ...c.slice(1)]; else continue; left.splice(i, 1); hit = true; break; } }
    out.push(c);
  }
  return out;
}

const LATIN = /^[\u0000-\u024f\u1e00-\u1eff\s'’.,()/–-]+$/, SCRIPT = { zh: /\p{Script=Han}/u, ja: /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u, ko: /\p{Script=Hangul}/u };
/** The language of the names, from the words of the film: null for those written in Latin letters. */
export const tongueOf = (text) => (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text) ? "ja" : SCRIPT.ko.test(text) ? "ko" : SCRIPT.zh.test(text) ? "zh" : null);
/** Both halves of "Merano - Meran". */
export const halves = (s) => String(s ?? "").split(/\s+[-–—]\s+|\s*\/\s*/).filter(Boolean);
/** One name for one place, in the language of the film where the map has it, and one half of a double name. own: as the map says it. */
export function named(t, tongue) {
  if (!t.name) return { name: undefined }; const en = t["name:en"], own = tongue ? t[`name:${tongue}-Hans`] ?? t[`name:${tongue}`] ?? t.name : LATIN.test(t.name) ? t.name : en ?? t["int_name"] ?? t.name, parts = halves(own), pick = parts.length > 1 ? (tongue && parts.find((p) => SCRIPT[tongue].test(p))) || parts.find((p) => p === en) || parts[0] : own;
  return { name: pick, own: t.name, also: en };
}

/** Overpass elements, sorted into what the map draws. All places are [latitude, longitude]. */
export function sort({ elements = [] }, tongue = null) {
  const M = { peaks: [], places: [], coast: [], water: [], rivers: [], roads: [], runs: [], lifts: [], trails: [], woods: [], routes: {} };
  for (const e of elements) {
    const t = e.tags ?? {}, g = line(e.geometry);
    if (e.type === "node") { const at = [e.lat, e.lon]; if (t.place) M.places.push({ ...named(t, tongue), kind: t.place, people: Number(t.population) || 0, at }); else if (t.name) M.peaks.push({ ...named(t, tongue), ele: metres(t.ele), at, known: Boolean(t.wikidata) }); continue; }
    if (e.type === "relation") {
      if (t.natural === "water") M.water.push({ ...named(t, tongue), rings: whole(e.members.filter((m) => m.role !== "inner")), holes: whole(e.members.filter((m) => m.role === "inner")) });
      else if (t.route) (M.routes[t.name] ??= []).push(...e.members.filter((m) => m.type === "way" && !/alternat|excursion|approach|connection/.test(m.role)).flatMap((m) => pieces(m.geometry)));
      continue;
    }
    if (g.length < 2) continue;
    if (t.natural === "coastline") M.coast.push(g);
    else if (t.natural === "water") M.water.push({ ...named(t, tongue), rings: [g], holes: [] });
    else if (t.waterway) M.rivers.push({ name: named(t, tongue).name, small: t.waterway === "stream", line: g });
    else if (t["piste:type"]) { if (t.area !== "yes" && !same(g[0], g.at(-1))) M.runs.push({ name: t["piste:name"] ?? t.name, level: t["piste:difficulty"] ?? "", line: g }); }
    else if (t.aerialway) M.lifts.push({ name: t.name, line: g });
    else if (t.natural === "wood" || t.landuse === "forest") M.woods.push(g);
    else if (t.highway) { if (/^(motorway|trunk|primary|secondary|tertiary)$/.test(t.highway)) M.roads.push({ kind: t.highway, ref: t.ref, line: g }); else if (t.highway !== "footway" || WAYMARK.test(t.name ?? "")) M.trails.push({ name: t.name, kind: t.highway, line: g }); if (t.name && !/^(motorway|trunk|primary|secondary|tertiary)$/.test(t.highway)) (M.routes[t.name] ??= []).push(g); } // in a town every alley is a footway with a name
  }
  M.coast = chain(M.coast); M.peaks.sort((a, b) => (b.ele ?? 0) - (a.ele ?? 0)); return M;
}

/** The signed routes with their length on this sheet, longest first. Parts of one route that are mapped by themselves count together. */
export function signed({ elements = [] }, frame) {
  const P = plane(frame.at, frame.up), [w, h] = frame.km, on = ([x, y]) => Math.abs(x) <= w / 2 && Math.abs(y) <= h / 2, all = new Map();
  for (const e of elements) { const t = e.tags ?? {}; if (e.type !== "relation" || !t.name) continue; const r = all.get(t.name) ?? { name: t.name, kind: t.route ?? "ski", km: 0 }, had = new Set(); for (const m of e.members ?? []) { if (m.type !== "way" || (m.ref != null && had.has(m.ref))) continue; had.add(m.ref); for (const l of pieces(m.geometry)) { const q = l.map((p) => P.to(p)); for (let i = 1; i < q.length; i++) if (on(q[i]) && on(q[i - 1])) r.km += Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); } } all.set(t.name, r); }
  return [...all.values()].filter((r) => r.km > 0.2).sort((a, b) => b.km - a.km);
}
const STREET = /\b(lane|road|street|drive|avenue|close|court|walk|alley|passage|steps|place|row|gardens?|parade|esplanade|promenade|mews|rue|ruelle|vicolo|calle|callej[oó]n|track)\b|(gasse|stra(ß|ss)e)$/i, WAYMARK = /\b(trail|path|loop|steig|sentiero|sentier|sendero|camino|senda)\b|(steig|weg|pfad)$|[步古栈]道/i;
/** Small paths with a name of their own, longest first: no lanes and no farm tracks. */
export const paths = (M) => { const all = new Map(); for (const t of M.trails) if (t.name && t.kind !== "track" && !STREET.test(t.name)) all.set(t.name, (all.get(t.name) ?? 0) + t.line.reduce((s, p, i) => s + (i ? apart(t.line[i - 1], p) : 0), 0)); return [...all].sort((a, b) => b[1] - a[1]).map(([n]) => n); };
const apart = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos((a[0] * Math.PI) / 180)) * 111.2;
/** A named trail (or several that meet) as one line, from the end nearest to `from` to the end nearest to `to`. Side branches are left out. */
export function trail(map, name, from, to) {
  const parts = [name].flat().flatMap((n) => map.routes[n] ?? []); if (!parts.length) return null;
  const key = (p) => `${p[0].toFixed(6)},${p[1].toFixed(6)}`, next = new Map(), put = (a, b) => { const k = key(a); if (!next.has(k)) next.set(k, { p: a, to: [] }); next.get(k).to.push([key(b), apart(a, b)]); };
  for (const l of parts) for (let i = 1; i < l.length; i++) { put(l[i - 1], l[i]); put(l[i], l[i - 1]); }
  const all = [...next.entries()], near = (at) => all.reduce((b, [k, v]) => { const d = apart(v.p, at); return d < b[1] ? [k, d] : b; }, [null, Infinity])[0];
  // pieces that don't quite meet, such as at a bridge with another name, are joined where they come closest
  const part = new Map(); let many = 0; for (const [k0] of all) { if (part.has(k0)) continue; const a = [k0]; part.set(k0, many); for (let k; (k = a.pop());) for (const [q] of next.get(k).to) if (!part.has(q)) { part.set(q, many); a.push(q); } many++; }
  const ends = all.filter(([, v]) => v.to.length === 1), joins = []; for (const [k, v] of ends) { let far = null, own = null; for (const [q, w] of all) { if (q === k || Math.abs(v.p[0] - w.p[0]) > 0.009) continue; const d = apart(v.p, w.p); if (d > 0.9) continue; if (part.get(q) !== part.get(k)) { if (!far || d < far[1]) far = [q, d]; } else if (w.to.length === 1 && (!own || d < own[1])) own = [q, d]; } for (const j of [far, own]) if (j) joins.push([k, ...j]); }
  for (const [k, q, d] of joins) { next.get(k).to.push([q, d * 3]); next.get(q).to.push([k, d * 3]); }
  const walk = (a) => { const far = new Map([[a, 0]]), back = new Map(), open = new Set([a]), done = new Set(); while (open.size) { let k = null, d = Infinity; for (const q of open) { const v = far.get(q); if (v < d) { d = v; k = q; } } open.delete(k); done.add(k); for (const [q, w] of next.get(k).to) if (!done.has(q) && d + w < (far.get(q) ?? Infinity)) { far.set(q, d + w); back.set(q, k); open.add(q); } } return { far, back }; };
  const a = from ? near(from) : ends[0]?.[0] ?? all[0][0], W = walk(a), b = to ? near(to) : [...W.far].reduce((m, x) => (x[1] > m[1] ? x : m))[0]; if (!W.far.has(b)) return null;
  const out = []; for (let k = b; k; k = W.back.get(k)) out.push(next.get(k).p); return out.reverse();
}
