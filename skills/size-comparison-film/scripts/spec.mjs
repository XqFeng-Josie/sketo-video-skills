// Reads film.json: finds every problem at once, in plain words, and picks the story the numbers call for.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LOOKS } from "./looks.mjs";
import { contrast, isHex } from "./sketo-lint/color.mjs";
import { TUNES } from "./sound.mjs";
import { SETS } from "./stage.mjs";
import { figures, metres, metric } from "./units.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."), THINGS = join(ROOT, "assets", "things");
export const STORY_NAMES = ["climb", "line-up", "beside"], ENDINGS = { climb: ["stay", "pin", "back"], "line-up": ["stay", "lift-off"], beside: ["stay", "together"] };
export const FIGURES = ["woman", "man", "child", "wheelchair"];
export class SpecError extends Error { constructor(list) { super(list.join("\n")); this.list = list; } }

let known = null; /** The ready models: what each is called and how big it really is. */
export function catalogue() { return (known ??= Object.fromEntries(readdirSync(THINGS).filter((f) => f.endsWith(".json")).sort().map((f) => { const { parts, ...about } = JSON.parse(readFileSync(join(THINGS, f), "utf8")); return [f.slice(0, -5), about]; }))); }

const FIELDS = { film: ["title", "story", "look", "format", "units", "second", "things", "beside", "end", "logo", "brand", "words", "music", "fps", "seed", "order", "colors", "font"], thing: ["name", "model", "picture", "height", "length", "about", "says", "metric", "imperial", "source", "beat", "hold", "move", "turn", "you", "paint", "lay"], end: ["kind", "line", "on"], beside: ["name", "model", "picture", "height", "length", "about", "source", "says", "metric", "imperial", "paint", "turn"] };
const near = (word, list) => { const d = (a, b) => { const m = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; }; const best = list.map((w) => [d(word.toLowerCase(), w), w]).sort((a, b) => a[0] - b[0])[0]; return best && best[0] <= Math.max(2, word.length / 3) ? ` Did you mean "${best[1]}"?` : ""; };

/** The user's own colors: hex, enough of them, and words that can be read on every board. */
function colors(c, look, say) {
  for (const k of Object.keys(c)) if (!["boards", "ink", "line", "accent", "floor"].includes(k)) say(`"colors" has "${k}". It can have boards, ink, line, accent and floor.`); const own = LOOKS[look] ?? LOOKS.blocks, boards = c.boards ?? own.boards;
  if (!Array.isArray(boards) || boards.length < 4) return say(`"colors.boards" needs at least four colors, so that two boards next to each other are never alike.`); const bad = [...boards, c.ink, c.line, c.accent, c.floor].filter((v) => v !== undefined && !isHex(v)); if (bad.length) return say(`"colors": ${bad.join(", ")} ${bad.length > 1 ? "are" : "is"} not a color like "#F0A099".`);
  for (const [name, v, min] of [["ink", c.ink ?? own.ink, 4.5], ["line", c.line ?? own.say, 2.4]]) { const low = boards.map((b) => [contrast(v, b), b]).sort((a, b) => a[0] - b[0])[0]; if (low[0] < min) say(`"colors.${name}" ${v} is hard to read on the board ${low[1]}: ${low[0].toFixed(1)} to 1, and it needs ${min}. Take a darker ${name} or a lighter board.`); }
}
/** Everything the film needs to know about its things, without building them. Throws a SpecError that lists every problem. */
export function readSpec(raw, dir = ".") {
  const bad = [], notes = [], film = { format: "16:9", units: "metric", look: "blocks", fps: 24, ...raw }, say = (m) => bad.push(m), extra = (o, kind, where) => { for (const k of Object.keys(o)) if (!FIELDS[kind].includes(k)) say(`${where} has "${k}", which this skill doesn't know.${near(k, FIELDS[kind])}`); };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new SpecError(["film.json has to be one object: { \"things\": [ … ] }"]); extra(raw, "film", "film.json");
  if (!SETS[film.format]) say(`"format" is "${film.format}". It can be ${Object.keys(SETS).join(", ")}.`); if (!["metric", "imperial"].includes(film.units)) say(`"units" is "${film.units}". It can be "metric" or "imperial": the one that is shown large.`);
  if (!LOOKS[film.look]) say(`There is no look called "${film.look}". There are ${Object.keys(LOOKS).join(", ")}.${near(String(film.look), Object.keys(LOOKS))}`); if (film.music !== undefined && film.music !== false && !TUNES.includes(film.music)) say(`"music" is "${film.music}". It can be ${TUNES.join(", ")}, or false for the knocks alone.`);
  if (film.story !== undefined && !STORY_NAMES.includes(film.story)) say(`"story" is "${film.story}". It can be ${STORY_NAMES.join(", ")}, or left out.`); if (film.title !== undefined && (typeof film.title !== "string" || film.title.split("|").length > 3 || film.title.length > 60)) say(`"title" has to be a line of up to 60 letters, broken with | into at most three rows.`);
  const set = catalogue(), one = (t, where, kind) => {
    if (!t || typeof t !== "object") { say(`${where} has to be an object with a name and a size.`); return null; } extra(t, kind, where); const q = { ...t }, own = t.model && !/[/\\.]/.test(t.model) ? set[t.model] : null;
    if (t.model && t.picture) say(`${where} has both "model" and "picture". Use one.`); if (!t.model && !t.picture) { say(`${where} has nothing to show: give "model" (one of the set, or your own .json) or "picture" (a photo or logo of yours).`); return null; }
    if (t.model && !own) { const f = resolve(dir, t.model); if (/\.json$/.test(t.model) && existsSync(f)) q.file = f; else if (/\.json$/.test(t.model)) say(`${where}: there is no file ${t.model}.`); else say(`${where}: the set has no model "${t.model}".${near(t.model, Object.keys(set))} "node scripts/film.mjs --things" lists them; "references/new-model.md" says how to write one.`); } else if (own) q.file = join(THINGS, `${t.model}.json`);
    if (t.picture) { const f = resolve(dir, t.picture); if (!existsSync(f)) say(`${where}: there is no file ${t.picture}.`); else if (![".png", ".jpg", ".jpeg", ".svg", ".webp"].includes(extname(f).toLowerCase())) say(`${where}: ${basename(f)} is not a picture this skill reads. Use PNG, JPG, WebP or SVG.`); else q.picture = f; }
    q.name = t.name ?? (t.length !== undefined ? own?.lies?.name : null) ?? own?.name; if (!q.name || typeof q.name !== "string") say(`${where} needs a "name".`); if (t.height !== undefined && t.length !== undefined) say(`${where} (${q.name}) has a height and a length. Give the one that should be measured.`);
    if (t.height === undefined && t.length === undefined) { if (own?.size?.height !== undefined || own?.size?.length !== undefined) { if (own.size.height !== undefined) q.height = own.size.height; else q.length = own.size.length; q.about ??= own.size.about; q.source ??= own.size.source; q.fromSet = true; } else { say(`${where} (${q.name ?? "no name"}) has no size. Give "height" or "length", and a "source" if you looked it up.`); return q; } }
    q.way = q.height !== undefined ? "height" : "length"; const v = [q[q.way]].flat(); try { const m = v.map((x) => metres(x, `the ${q.way} of ${q.name}`)); if (v.length > 2) say(`The ${q.way} of ${q.name} is a list of ${v.length}. A range is two numbers.`); if (m.length === 2 && !(m[1] > m[0])) say(`The range for ${q.name} has to go from small to large.`); q.metres = m.reduce((a, b) => a + b, 0) / m.length; q.digits = figures(v[0]); } catch (e) { say(e.message[0].toUpperCase() + e.message.slice(1) + "."); }
    if (t.beat !== undefined && !["quick", "normal", "long"].includes(t.beat)) say(`${where} (${q.name}): "beat" can be "quick", "normal" or "long".`); for (const k of ["hold", "move"]) if (t[k] !== undefined && !(t[k] >= (k === "move" ? 0.5 : 0) && t[k] <= 6)) say(`${where} (${q.name}): "${k}" is a number of seconds from ${k === "move" ? 0.5 : 0} to 6.`);
    if (own?.size?.[q.way] !== undefined && !q.fromSet && q.metres) { const usual = [own.size[q.way]].flat().map((x) => metres(x)), r = q.metres / (usual.reduce((a, b) => a + b, 0) / usual.length); if (r > 1.35 || r < 0.74) notes.push(`${q.name} is ${by(r > 1 ? r : 1 / r)} times ${r > 1 ? "larger" : "smaller"} than the ${own.name.toLowerCase()} the set knows (${[own.size[q.way]].flat().join(" to ")}). Right, or a slip?`); }
    if (!q.source && kind === "thing") notes.push(`${q.name}: no source for its size. Put where the number comes from into "source", or "the user" if they gave it.`); return q;
  };
  if (!Array.isArray(film.things) || film.things.length < (film.beside ? 1 : 2)) { say(`"things" needs at least ${film.beside ? "one thing" : "three things"} with a name and a size.`); throw new SpecError(bad); }
  let things = film.things.map((t, i) => one(t, `Thing ${i + 1}`, "thing")).filter(Boolean); const you = film.beside ? one(film.beside, `"beside"`, "beside") : null;
  if (film.logo) { const f = resolve(dir, film.logo); if (!existsSync(f)) say(`There is no file ${film.logo} for "logo".`); else if (![".svg", ".png"].includes(extname(f).toLowerCase())) say(`"logo" has to be an SVG or a PNG with a clear ground.`); film.logoFile = f; }
  if (film.font) { const f = resolve(dir, film.font); if (!existsSync(f)) say(`There is no file ${film.font} for "font".`); else if (!/\.ttf$/i.test(f)) say(`"font" has to be a .ttf file: the letters are cut out of its outlines.`); film.fontFile = f; }
  if (film.fps !== 24 && film.fps !== 30) say(`"fps" can be 24 or 30.`); if (film.beside && raw.story && raw.story !== "beside") say(`"beside" belongs to the story "beside". Leave "story" out, or put ${film.beside.name ?? "it"} in the list.`);
  if (film.colors) colors(film.colors, film.look, say); if (bad.length) throw new SpecError(bad);
  const twice = things.map((t) => t.name).filter((x, i, a) => a.indexOf(x) !== i); if (twice.length) say(`Two things are called "${twice[0]}". Give each its own name.`);
  const pick = choose(things, you, film.story); if (!raw.story) notes.push(`Story: ${pick.story}, because ${pick.why}.`); film.story = pick.story; if (pick.problem) say(pick.problem);
  if (film.story !== "beside" && film.order !== "as given") { const sorted = [...things].sort((a, b) => a.metres - b.metres); if (sorted.some((t, i) => t !== things[i])) notes.push("Put in order from small to large."); things = sorted; }
  if (film.end) { extra(film.end, "end", `"end"`); film.end = { kind: "stay", ...film.end }; if (film.end.kind === "back" && !film.end.line && film.title) { film.end.line = film.title; notes.push("No closing line was given, so the title comes back at the end."); } const can = ENDINGS[film.story]; if (!can.includes(film.end.kind)) say(`The ending "${film.end.kind}" doesn't go with the story "${film.story}". It can be ${can.join(", ")}.`); if (film.end.on && !things.some((t) => t.name === film.end.on)) say(`"end.on" is "${film.end.on}", and nothing in the list is called that.`); if (film.end.line && film.end.line.length > 60) say(`"end.line" has ${film.end.line.length} letters. Up to 60 can be read.`); if (film.end.kind === "pin" && !film.end.on && !things.some((t) => t.you)) say(`The ending "pin" needs somebody to point at: mark one thing with "you": true, or name it in "end.on".`); } else film.end = { kind: "stay" };
  if (bad.length) throw new SpecError(bad); return { film: { ...film, things }, things, you, notes };
}

const by = (r) => (r >= 100 ? Math.round(r).toLocaleString("en-US") : r >= 10 ? Math.round(r) : +r.toFixed(2));
/** Things of the set that would close a gap between two sizes. */
const between = (a, b) => Object.values(catalogue()).filter((t) => t.size).map((t) => ({ name: t.name, m: metres([t.size.height ?? t.size.length].flat()[0]) })).filter((t) => t.m > a * 2 && t.m < b / 2).sort((p, q) => Math.abs(Math.log(p.m / Math.sqrt(a * b))) - Math.abs(Math.log(q.m / Math.sqrt(a * b)))).slice(0, 2).map((t) => `${t.name} (${metric(t.m)})`);
/** The story for a list, why, and what has to change when none of them fits. */
export function choose(things, you, wanted) {
  const s = [...things].sort((a, b) => a.metres - b.metres), r = s.slice(1).map((t, i) => t.metres / s[i].metres), all = s.at(-1).metres / s[0].metres, big = Math.max(...r), tight = Math.min(...r), at = r.indexOf(big), close = r.indexOf(tight), pair = (i) => `${s[i].name} and ${s[i + 1].name}`;
  const story = wanted ?? (you ? "beside" : all <= 14 && (tight < 1.5 || [...r].sort((a, b) => a - b)[Math.floor(r.length / 2)] < 2.6) ? "line-up" : "climb"), why = you ? "one companion stands next to every thing" : story === "line-up" ? `the largest is only ${by(all)} times the smallest` : `the largest is ${by(all)} times the smallest`; let problem = null;
  if (story === "beside") {
    if (!you) problem = `The story "beside" needs its companion: "beside": { "name": "You", "model": "woman", "height": "1.7 m" }.`; else { const far = things.map((t) => [t, Math.max(t.metres / you.metres, you.metres / t.metres)]).sort((a, b) => b[1] - a[1])[0]; if (far[1] > 40) problem = `${far[0].name} is ${by(far[1])} times ${far[0].metres > you.metres ? "larger" : "smaller"} than ${you.name}: in one picture the smaller one is a speck. Leave ${far[0].name} out, choose a companion nearer to its size, or tell the list as a climb.`; }
    if (things.length > 9) problem ??= `${things.length} things are too many to stand beside. Up to 9 fit into half a minute; the best films have 5 or 6.`; return { story, why, problem };
  }
  if (things.length < 3 && !problem) problem = `${things.length} things are too few for a film. Give three or more, or put one of them "beside" the other.`; if (things.length > 14) problem ??= `${things.length} things are too many: the film would run for over half a minute and nobody remembers them. Keep the 6 to 10 that surprise the most, 14 at most.`;
  if (story === "line-up" && !problem) { if (all > 14) problem = `${s.at(-1).name} is ${by(all)} times ${s[0].name}. Side by side at one scale ${s[0].name} would be too small to see. ${big > 3.2 ? `The gap is between ${pair(at)}: leave out what is on one side of it, or tell the list as a climb.` : `Leave out the smallest or the largest, or tell the list as a climb.`}`; else if (things.length > 10) problem = `${things.length} things don't fit side by side with names one can read. Up to 10 do; choose the ones that surprise the most.`; }
  if (story === "climb" && !problem) {
    if (big > 40) { const b = between(s[at].metres, s[at + 1].metres); problem = `Between ${pair(at)} lies a gap of ${by(big)} times: next to ${s[at + 1].name}, ${s[at].name} is a speck, so nobody sees the jump. Put something in between${b.length ? `, for example ${b.join(" or ")}` : ""}.`; }
    else if (tight < 1.5) problem = `${pair(close)} are nearly the same size (${by(tight)} times), while the whole list spans ${by(all)} times. In a climb nobody would see that difference. Leave one of them out, or compare the near-equal ones in a film of their own as a line-up.`;
  }
  return { story, why, problem };
}
