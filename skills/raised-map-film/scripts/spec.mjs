// map.json -> a checked plan, or a list of everything that has to be fixed, in plain words.
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { LOOKS, resolveLook } from "./looks.mjs";
import { TUNES } from "./calm.mjs";
import { SHEETS } from "./stage.mjs";
import { FORMS, NATURAL, lacks } from "./endings.mjs";
import { LAYOUTS, logoOf } from "./sheet.mjs";
import { TRACKS } from "./tracks.mjs";
import { guess as near, letters, slug } from "./words.mjs";

const TOP = ["story", "title", "logo", "format", "layout", "look", "tune", "song", "units", "land", "places", "tracks", "moments", "credit"], LAND = ["at", "width", "up", "height", "smooth", "show", "names", "imagined", "picture", "low", "high", "sea", "edge", "tall"];
// what each moment takes. Words: the most letters that still read well where they stand.
export const MOMENTS = {
  open: { keys: ["line"], text: { line: 44 } },
  pin: { keys: ["at", "flag", "small", "color", "keep"], need: ["at", "flag"], text: { flag: 26, small: 34 } },
  runs: { keys: ["near", "within", "flag", "small", "at"], need: ["near"], text: { flag: 26, small: 34 } },
  people: { keys: ["at", "names", "places"], need: ["names"] },
  route: { keys: ["track", "from", "to", "stops", "bead", "profile", "color"], need: ["track"] },
  routes: { keys: ["list"], need: ["list"] },
  back: { keys: ["to", "track", "flag", "small"], text: { flag: 26, small: 34 } },
  walks: { keys: ["list"], need: ["list"] },
  string: { keys: ["from", "to", "name", "flag", "small", "color"], need: ["from", "to"], text: { name: 18, flag: 26, small: 34 } },
  end: { keys: ["line", "form"], need: ["line"], text: { line: 52 } },
};
const ALWAYS = ["do", "seconds", "light"], STOP = ["at", "flag", "small", "light", "rest", "keep"], WALK = ["track", "flag", "color"], WAY = ["track", "flag", "small", "color"];
export const LIGHTS = ["day", "dawn", "dusk", "night", "storm"];
/** The story shapes: what each must have. How it closes by itself is in endings.mjs. */
export const STORIES = {
  invite: { needs: [["people"], "the people who come: a \"people\" moment"], closes: "the last ones arrive and the closing line answers the opening one" },
  climb: { needs: [["route"], "the way up: a \"route\" moment"], closes: "a last look back from the summit, with the way below it" },
  race: { needs: [["route"], "the course: a \"route\" moment, with \"bead\": true"], closes: "the finish, with the whole course in the picture" },
  year: { needs: [["walks"], "the walks: a \"walks\" moment with at least three of them"], closes: "the last walk joins the ends and the last stamp fills the row" },
  two: { needs: [["string"], "the line between the places: a \"string\" moment"], closes: "the threads are tied together" },
  plan: { needs: [["route"], "the way through the plan: a \"route\" moment"], closes: "the last place on the way" },
};

const MONTHS = ["January", "February", "March", "April", "June", "July", "August", "September", "October", "November", "December"], MANY = 8;
/** Many flags on one land: whole month names would hide it. */
const brief = (list, warns) => { const cut = (s) => (typeof s === "string" && MONTHS.some((m) => m.toLowerCase() === s.trim().toLowerCase()) ? s.trim().slice(0, 3) : s), now = list.map((x) => (x && list.length >= MANY && x.flag ? { ...x, flag: cut(x.flag) } : x)), i = now.findIndex((x, k) => x?.flag !== list[k]?.flag); if (i >= 0) warns.push(`${list.length} flags on one land would hide it, so "${list[i].flag}" became "${now[i].flag}", and the other months likewise`); return now; };
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v), isNum = (v) => typeof v === "number" && Number.isFinite(v);

export function check(raw, dir) {
  const errors = [], warns = [], no = (m) => errors.push(m), S = {};
  if (!isObj(raw)) return { errors: ["the file must hold one { … } with a story, a title, a land and moments"], warns, S };
  const known = (o, list, where) => { for (const k of Object.keys(o)) if (!list.includes(k) && !k.startsWith("//")) no(`${where}: "${k}" is not a setting.${near(k, list) || ` It takes ${list.join(", ")}`}`); };
  known(raw, TOP, "map.json"); const imagined = Boolean(raw.land?.imagined || raw.land?.picture);
  const spot = (v, where) => {
    if (typeof v === "string" && v.trim()) return v; if (Array.isArray(v) && v.length === 2 && v.every(isNum)) {
      if (imagined && v.some((x) => x < 0 || x > 100)) no(`${where}: on a made-up land a place is [across, down], both from 0 to 100`); else if (!imagined && (Math.abs(v[0]) > 90 || Math.abs(v[1]) > 180)) no(`${where}: [${v}] is not [latitude, longitude]`); return v; }
    no(`${where} must be ${imagined ? "[across, down] from 0 to 100" : "[latitude, longitude]"}, or the name of a place`); return null;
  };
  // the words and the look
  if (typeof raw.title !== "string" || !raw.title.trim()) no("\"title\" is missing: the name of the place, printed large on the sheet"); else if (letters(raw.title) > 24) no(`"title" has ${letters(raw.title)} letters; 24 at most, so that it can stand large`);
  S.title = String(raw.title ?? "").trim(); S.slug = slug(S.title); S.format = raw.format ?? "16:9"; if (!SHEETS[S.format]) { no(`format "${S.format}" is not one of ${Object.keys(SHEETS).join(", ")}`); S.format = "16:9"; }
  if (raw.layout != null && !LAYOUTS[raw.layout]) no(`layout "${raw.layout}" is not one of ${Object.keys(LAYOUTS).join(", ")}`); else if (raw.layout && SHEETS[S.format] && !SHEETS[S.format][raw.layout]) no(`layout "${raw.layout}" is for wide sheets; for ${S.format} there are ${Object.keys(SHEETS[S.format]).filter((k) => k !== "size").join(", ")}`); S.layout = raw.layout ?? null;
  if (raw.logo != null) { const f = resolve(dir, String(raw.logo)); if (!existsSync(f)) no(`the logo ${raw.logo} isn't there`); else try { logoOf(f); S.logo = f; } catch (e) { no(`the logo ${raw.logo} can't be used: ${e.message}`); } }
  S.story = raw.story; if (!STORIES[raw.story]) no(`"story" must be one of ${Object.keys(STORIES).join(", ")}: it says what the film needs so that it has an ending`);
  const lk = resolveLook(raw.look ?? "winter", dir); errors.push(...lk.errors.map((e) => e + (e.includes("is not a look") ? near(raw.look?.base ?? raw.look, Object.keys(LOOKS)) : ""))); S.look = lk.look; warns.push(...(lk.warns ?? []));
  S.tune = raw.tune ?? lk.look?.tune ?? "trail"; if (!TUNES[S.tune]) no(`tune "${S.tune}" is not one of ${Object.keys(TUNES).join(", ")}`);
  if (raw.song != null) { const s = typeof raw.song === "string" ? { file: raw.song } : raw.song; if (!isObj(s) || typeof s.file !== "string") no("\"song\" must be a file, or { \"file\": …, \"start\": seconds }"); else if (!existsSync(resolve(dir, s.file))) no(`the song ${s.file} isn't there`); else S.song = { file: resolve(dir, s.file), start: s.start ?? 0 }; }
  S.units = raw.units ?? "m"; if (!["m", "ft"].includes(S.units)) no("\"units\" is \"m\" or \"ft\""); S.credit = raw.credit ? String(raw.credit) : ""; if (letters(S.credit) > 70) no("\"credit\" is longer than 70 letters");
  // the land
  const L = isObj(raw.land) ? raw.land : {}; if (raw.land != null && !isObj(raw.land)) no("\"land\" must be { … }"); known(L, LAND, "land"); S.land = { ...L, up: L.up ?? 0, height: L.height ?? 1, smooth: L.smooth ?? 1, show: L.show ?? [], names: L.names ?? true }; S.imagined = imagined;
  if (!imagined) { if (L.at != null) { if (!Array.isArray(L.at)) no("land.at must be [latitude, longitude]: the middle of the sheet"); else spot(L.at, "land.at"); } if (L.width != null && !(isNum(L.width) && L.width >= 2 && L.width <= 2500)) no("land.width is how many kilometres the sheet is across, from 2 to 2500"); if (Boolean(L.at) !== Boolean(L.width)) no("land needs both \"at\" and \"width\", or neither (then it is fitted around the places and tracks)"); }
  if (L.tall != null && !imagined) { if (!isObj(L.tall) || !Array.isArray(L.tall.at) || !(isNum(L.tall.width) && L.tall.width >= 2)) no("land.tall is { \"at\": [latitude, longitude], \"width\": kilometres, \"up\": … }: the cut for 9:16, 4:5 and 1:1"); else { spot(L.tall.at, "land.tall.at"); known(L.tall, ["at", "width", "up"], "land.tall"); } }
  if (imagined && L.picture) { if (!existsSync(resolve(dir, L.picture))) no(`land.picture: ${L.picture} isn't there`); else S.land.picture = resolve(dir, L.picture); }
  for (const [k, lo, hi, what] of [["height", 0.3, 2, "how tall the land stands; 1 is usual"], ["smooth", 0, 4, "how much the land is smoothed; 1 is usual"], ["up", -360, 360, "the compass direction at the top of the sheet"], ["edge", 0, 0.4, "how wide the land flattens towards the frame; 0 cuts it like a block"]]) if (!(k === "edge" && S.land.edge == null) && !(isNum(S.land[k]) && S.land[k] >= lo && S.land[k] <= hi)) no(`land.${k} is a number from ${lo} to ${hi}: ${what}`);
  if (!Array.isArray(S.land.show) || S.land.show.some((x) => !["runs", "trails", "woods"].includes(x))) { no("land.show is a list with any of \"runs\", \"trails\", \"woods\""); S.land.show = []; }
  // places and tracks
  S.places = {}; for (const [k, v] of Object.entries(isObj(raw.places) ? raw.places : {})) S.places[k] = spot(v, `places.${k}`);
  S.tracks = {}; for (const [k, v] of Object.entries(isObj(raw.tracks) ? raw.tracks : {})) {
    const t = typeof v === "string" ? { file: v } : Array.isArray(v) ? { points: v } : v, w = `tracks.${k}`; if (!isObj(t)) { no(`${w} must be a file, a list of places, or { "trail": "its name" }`); continue; } known(t, ["file", "points", "trail", "from", "to", "reverse", "straight"], w);
    if (t.file) { const f = resolve(dir, t.file), x = extname(f).toLowerCase(); if (!TRACKS.includes(x)) no(`${w}: ${t.file} must be a GPX, KML or GeoJSON file`); else if (!existsSync(f)) no(`${w}: ${t.file} isn't there`); S.tracks[k] = { ...t, file: f }; }
    else if (t.points) { if (!Array.isArray(t.points) || t.points.length < 2) no(`${w} needs at least two places`); else S.tracks[k] = { ...t, points: t.points.map((p, i) => spot(p, `${w}, place ${i + 1}`)) }; }
    else if (t.trail) { if (imagined) no(`${w}: a made-up land has no mapped trails; give a list of places`); S.tracks[k] = { ...t, from: t.from && spot(t.from, `${w}.from`), to: t.to && spot(t.to, `${w}.to`) }; } else no(`${w} needs "file", "points" or "trail"`);
  }
  // the moments
  const M = Array.isArray(raw.moments) ? raw.moments : []; if (!M.length) no("\"moments\" is missing: the list of what happens, from \"open\" to \"end\""); S.moments = [];
  const words = (o, k, max, where) => { if (o[k] == null) return; if (typeof o[k] !== "string") return no(`${where}: "${k}" must be text`); if (letters(o[k]) > max) no(`${where}: "${o[k]}" has ${letters(o[k])} letters; "${k}" takes ${max}, so that it can be read at a glance`); };
  const track = (id, where) => { if (id != null && !S.tracks[id]) no(`${where}: there is no track "${id}".${near(id, Object.keys(S.tracks))} Add it to "tracks"`); };
  M.forEach((m, i) => {
    const w = `moments[${i}]`; if (!isObj(m) || !MOMENTS[m.do]) return no(`${w}: "do" must be one of ${Object.keys(MOMENTS).join(", ")}.${m?.do ? near(m.do, Object.keys(MOMENTS)) : ""}`); const R = MOMENTS[m.do], W = `${w} ${m.do}`; known(m, [...ALWAYS, ...R.keys], W);
    for (const k of R.need ?? []) if (m[k] == null) no(`${W} needs "${k}"`); for (const [k, n] of Object.entries(R.text ?? {})) words(m, k, n, W); if (m.seconds != null && !(isNum(m.seconds) && m.seconds >= 0.8 && m.seconds <= 20)) no(`${W}: "seconds" is from 0.8 to 20`); if (m.light != null && !LIGHTS.includes(m.light)) no(`${W}: light "${m.light}" is not one of ${LIGHTS.join(", ")}`);
    for (const k of ["at", "near", "from", "to"]) if (m[k] != null) spot(m[k], `${W}.${k}`); track(m.track, W);
    if (m.do === "people" && (!Array.isArray(m.names) || !m.names.length || m.names.some((n) => typeof n !== "string" || letters(n) > 12))) no(`${W}: "names" is a list of first names, 12 letters each at most`);
    if (m.do === "route") for (const [k, s] of (m.stops ?? []).entries()) { if (!isObj(s)) { no(`${W}: stop ${k + 1} must be { "at": …, "flag": … }`); continue; } known(s, STOP, `${W}, stop ${k + 1}`); if (s.at != null) spot(s.at, `${W}, stop ${k + 1}`); else no(`${W}: stop ${k + 1} needs "at"`); words(s, "flag", 26, `${W}, stop ${k + 1}`); words(s, "small", 34, `${W}, stop ${k + 1}`); if (s.light != null && !LIGHTS.includes(s.light)) no(`${W}, stop ${k + 1}: light "${s.light}" is not one of ${LIGHTS.join(", ")}`); }
    if (m.do === "walks") { if (!Array.isArray(m.list) || m.list.length < 3 || m.list.length > 16) no(`${W}: "list" holds 3 to 16 walks`); else m.list.forEach((x, k) => { if (!isObj(x)) return no(`${W}: walk ${k + 1} must be { "track": …, "flag": … }`); known(x, WALK, `${W}, walk ${k + 1}`); track(x.track, `${W}, walk ${k + 1}`); words(x, "flag", 14, `${W}, walk ${k + 1}`); }); }
    if (m.do === "routes") { if (!Array.isArray(m.list) || m.list.length < 2 || m.list.length > 8) no(`${W}: "list" holds 2 to 8 routes`); else m.list.forEach((x, k) => { const at = `${W}, route ${k + 1}`; if (!isObj(x)) return no(`${at} must be { "track": …, "flag": … }`); known(x, WAY, at); track(x.track, at); words(x, "flag", 26, at); words(x, "small", 34, at); }); }
    if (m.do === "end" && m.form != null && !FORMS[m.form]) no(`${W}: form "${m.form}" is not one of ${Object.keys(FORMS).join(", ")}`);
    if (m.do === "runs" && !S.land.show.includes("runs")) S.land.show = [...S.land.show, "runs"]; const said = (x, at) => { if (!isObj(x) || x.flag || typeof x.small !== "string" || !x.small.trim()) return x; if (letters(x.small) > 26) { no(`${at}: there is a "small" line but no "flag" to hang it on. Say the main thing in "flag"`); return x; } warns.push(`${at}: "${x.small}" stood alone, so it is the flag now`); const { small, ...rest } = x; return { ...rest, flag: small }; }, many = (l, what) => l.map((x, k) => said(x, `${W}, ${what} ${k + 1}`));
    S.moments.push({ ...(R.keys.includes("flag") ? said(m, W) : m), ...(Array.isArray(m.stops) ? { stops: many(m.stops, "stop") } : {}), ...(Array.isArray(m.list) ? { list: m.do === "walks" ? brief(m.list, warns) : many(m.list, "route") } : {}) });
  });
  if (M.length) {
    const kinds = M.map((m) => m?.do); if (kinds[0] !== "open") no("the first moment must be \"open\": the flat map, with the line that starts the story"); if (kinds.at(-1) !== "end") no("the last moment must be \"end\": the whole sheet, with the line that closes what the first one opened"); if (kinds.filter((k) => k === "open").length > 1 || kinds.filter((k) => k === "end").length > 1) no("\"open\" and \"end\" come once each");
    if (kinds.length < 3) no("nothing happens between the opening and the end"); const [list, say] = STORIES[raw.story]?.needs ?? []; if (list && !list.some((k) => kinds.includes(k))) no(`a "${raw.story}" story needs ${say}`); if (raw.story === "climb" && kinds.includes("back") && kinds.indexOf("back") < kinds.indexOf("route")) no("\"back\" comes after \"route\": first up, then home");
    const o = M[0]?.line, e = M.at(-1)?.line; if (o && e && o.trim().toLowerCase() === e.trim().toLowerCase()) no("the closing line repeats the opening one: it has to answer it"); if (kinds[0] === "open" && !o) warns.push("the opening has no line, so nothing is asked that the end could answer");
  }
  const last = S.moments.at(-1) ?? {}, natural = NATURAL[raw.story] ?? "slip", why = last.form && FORMS[last.form] ? lacks(last.form, M) : null; if (why) no(`end: ${why}`); S.end = { ...last, form: FORMS[last.form] ? last.form : lacks(natural, M) ? "slip" : natural };
  if (!imagined && !L.at && !Object.keys(S.tracks).length && Object.values(S.places).filter(Array.isArray).length < 2) no("say where the land is: \"land\": { \"at\": [latitude, longitude], \"width\": kilometres }, or give a track or two places");
  return { errors, warns, S };
}
