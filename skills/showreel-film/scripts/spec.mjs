// reel.json -> a checked reel, or a list of everything that has to be fixed, in plain words.
import { existsSync, readdirSync, statSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { FONTS, resolveLook } from "./looks.mjs";
import { count, parts, SCORE, VIA } from "./score.mjs";

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080] };
export const STILLS = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".heic", ".heif", ".tif", ".tiff", ".svg", ".bmp"], CLIPS = [".mp4", ".mov", ".m4v", ".webm", ".mkv", ".gif"];
const TOP = ["name", "tag", "format", "look", "track", "music", "folder", "pieces", "scenes", "notes", "poster"], PIECE = ["file", "title", "at", "r", "start"];
// what each scene takes: fields, how many pieces, how much text
export const RULES = {
  match: { keys: ["step"], n: [3, 8] }, statement: { keys: ["text", "small"], words: 9, lines: 3 }, ask: { keys: ["text", "who"], chars: 64, lines: 4 },
  ring: { keys: ["text"], n: [3, 9], words: 10, lines: 3, optional: true }, window: { keys: ["step"], n: [2, 7] }, full: { keys: ["word"], n: [1, 1] }, pile: { keys: ["word"], n: [3, 12] }, columns: { keys: ["word"], n: [6, 40] },
  list: { keys: ["text"], n: [2, 7], chars: 120, lines: 7 }, contact: { keys: ["picks"], n: [8, 48] }, compare: { keys: ["labels"], n: [2, 2] }, scroll: { keys: ["word"], n: [1, 3] },
  collage: { keys: ["sets"] }, wall: { keys: ["text"], n: [12, 200], words: 8, lines: 2, optional: true }, name: { keys: ["text"], n: [0, 16] }, end: { keys: ["text", "link", "credit", "logo"], chars: 60, lines: 3 },
};
const near = (w, list) => { const d = (a, b) => { const m = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) m[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; }; const best = [...list].map((x) => [d(String(w).toLowerCase(), x.toLowerCase()), x]).sort((a, b) => a[0] - b[0])[0]; return best && best[0] <= Math.max(2, best[1].length / 3) ? ` Did you mean "${best[1]}"?` : ""; };
export const kindOf = (f) => { const e = extname(f).toLowerCase(); return STILLS.includes(e) ? "still" : CLIPS.includes(e) ? "clip" : null; };

/** Every picture and clip in a folder, by name without its ending. */
/** Breaks a sentence where it can be set largest and reads best. For lines the user has not broken with |. */
export function wrap(text, { w, h, max, most, em = 0.53, lh = 1.06, stack = false }) { // stack: upright films like short lines, one above the other
  const ps = /[\u3040-\u30ff\u3400-\u9fff]/.test(text) ? [...new Intl.Segmenter("zh", { granularity: "word" }).segment(text)].map((x) => x.segment).reduce((a, x) => (a.length && /^[\s\p{P}]+$/u.test(x) ? [...a.slice(0, -1), a.at(-1) + x] : [...a, x]), []) : parts(text), wide = (l) => [...l.trimEnd()].reduce((n, c) => n + (c.codePointAt(0) > 0x2e7f ? 1 / em : 1), 0), N = ps.length; let best = null;
  const go = (from, lines) => {
    if (from === N) { const n = lines.length, size = Math.min(max, h / (n * lh), ...lines.map((l) => w / (wide(l) * em))); let score = size * (stack ? 0.88 : 0.8) ** (n - 1); lines.forEach((l, i) => { const s = l.trimEnd(); if (i < n - 1) score *= /[,.:;?!、，。：；？！]$/.test(s) ? 1.08 : /(^| )(a|an|the|of|to|in|on|for|and|or|our|my|at|by|with|is)$/i.test(s) ? 0.9 : 1; if (/[.?!。？！] ?[^\s\d]/.test(s)) score *= 0.8; if (n > 1 && !/\s/.test(s) && ps.length > n) score *= wide(l) < 4 ? 0.85 : stack ? 0.96 : 0.92; }); if (!best || score > best.score + 1e-9) best = { score, lines: lines.map((l) => l.trimEnd()) }; return; }
    if (lines.length < most) for (let to = lines.length === most - 1 ? N : from + 1; to <= N; to++) go(to, [...lines, ps.slice(from, to).join("")]);
  };
  go(0, []); return best?.lines ?? [text];
}
const plain = (s) => s.normalize("NFKD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC").replace(/[øØæÆœŒßđĐłŁðÐþÞı]/g, (c) => ({ ø: "o", æ: "ae", œ: "oe", ß: "ss", đ: "d", ł: "l", ð: "d", þ: "th", ı: "i" })[c.toLowerCase()]);
/** The room a sentence has in each scene: the same numbers as in assets/scenes.js. */
const ROOM = (W, H) => { const tall = H > W * 1.1, wide = W > H * 1.2, U = Math.min(W, H) / 1080; return { statement: { w: W * 0.8, h: H * (tall ? 0.5 : 0.62), max: tall ? W * 0.21 : wide ? 250 * U : 190 * U, most: 3 }, ask: { w: W * 0.8, h: H * 0.52, max: tall ? W * 0.14 : 168 * U, most: 4 }, ring: { w: W * (wide ? 0.46 : 0.8), h: H * (wide ? 0.6 : 0.26), max: tall ? W * 0.115 : 122 * U, most: 3 }, end: { w: W * 0.72, h: H * 0.36, max: tall ? W * 0.17 : 190 * U, most: 3 } }; };

export function gather(d) { const pieces = new Map(), twice = []; for (const f of readdirSync(d).sort((a, b) => a.localeCompare(b, "en", { numeric: true }))) if (!f.startsWith(".") && kindOf(f)) { const id = basename(f, extname(f)); if (pieces.has(id)) twice.push(f); else pieces.set(id, { id, file: join(d, f), kind: kindOf(f) }); } return { pieces, twice }; }

export function check(raw, dir) {
  const errors = [], warns = [], bad = (m) => errors.push(m); if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["the file must hold one JSON object"], warns };
  for (const k of Object.keys(raw)) if (!TOP.includes(k)) bad(`"${k}" is not a setting.${near(k, TOP)}`);
  const name = typeof raw.name === "string" ? raw.name.trim() : ""; if (!name) bad('name is missing: whose reel is it? ("Studio Kiln")'); else if ([...name].length > 28) bad(`name is ${[...name].length} characters long; 28 at most`);
  const format = raw.format ?? "16:9"; if (!FORMATS[format]) bad(`format "${format}" is not one of ${Object.keys(FORMATS).join(", ")}`);
  const L = resolveLook(raw.look); errors.push(...(L.errors ?? [])); if (L.look?.fontFile) { L.look.fontFile = resolve(dir, L.look.fontFile); if (!existsSync(L.look.fontFile)) bad(`look.font: ${raw.look.font} not found`); }
  let music = null; if (raw.music != null) { const m = typeof raw.music === "string" ? { file: raw.music } : raw.music, f = m.file && resolve(dir, m.file); if (!f || !existsSync(f)) bad(`music: ${m.file ?? "file"} not found`); else if (m.start != null && !(m.start >= 0)) bad("music.start must be a number of seconds"); else music = { file: f, start: m.start ?? null }; }

  // the pieces: everything in the folder, plus what is said about each
  let pieces = new Map(); if (raw.folder != null) { const d = resolve(dir, raw.folder); if (!existsSync(d) || !statSync(d).isDirectory()) bad(`folder: ${raw.folder} not found`); else { const g = gather(d); pieces = g.pieces; for (const f of g.twice) warns.push(`two files are called ${basename(f, extname(f))}; ${f} was left out`); } }
  for (const [id, v] of Object.entries(raw.pieces ?? {})) {
    const o = typeof v === "string" ? { file: v } : v ?? {}; for (const k of Object.keys(o)) if (!PIECE.includes(k)) bad(`pieces.${id}.${k} is not a setting.${near(k, PIECE)}`);
    const was = pieces.get(id), file = o.file ? resolve(dir, o.file) : was?.file; if (!file) { bad(`pieces.${id}: no file given, and no such file in the folder.${near(id, pieces.keys())}`); continue; }
    if (!existsSync(file)) { bad(`pieces.${id}: ${o.file} not found`); continue; } if (!kindOf(file)) { bad(`pieces.${id}: ${basename(file)} is not a picture or clip this can read (${[...STILLS, ...CLIPS].join(" ")})`); continue; }
    if (o.at != null && !(Array.isArray(o.at) && o.at.length === 2 && o.at.every((x) => x >= 0 && x <= 1))) bad(`pieces.${id}.at must be two numbers from 0 to 1: how far across, how far down`); if (o.r != null && !(o.r > 0.002 && o.r <= 0.5)) bad(`pieces.${id}.r must be the radius of the round thing as a share of the picture's width (0.002 to 0.5)`); if (o.start != null && !(o.start >= 0)) bad(`pieces.${id}.start must be a number of seconds`);
    pieces.set(id, { id, file, kind: kindOf(file), title: o.title, at: o.at, r: o.r, start: o.start });
  }
  if (!pieces.size) bad('no pieces: point "folder" at the finished work'); const ids = [...pieces.keys()], use = new Map();
  const spread = (l) => (Array.isArray(l) ? l.flatMap((v) => { if (typeof v !== "string" || !v.includes("*")) return [v]; const re = new RegExp(`^${v.split("*").map((x) => x.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`), m = ids.filter((id) => re.test(id)); return m.length ? m : [v]; }) : l); // "poster-*": every piece whose name fits
  const pick = (v, where) => { const o = typeof v === "string" ? { id: v } : v ?? {}; if (!pieces.has(o.id)) { bad(`${where}: there is no piece "${o.id}".${near(o.id, ids)}`); return null; } const P = pieces.get(o.id); use.set(o.id, (use.get(o.id) ?? 0) + 1); return { id: o.id, title: o.title ?? P.title ?? "", at: o.at ?? P.at ?? [0.5, 0.5], r: o.r ?? P.r, start: o.start ?? P.start ?? 0 }; };

  const [FW, FH] = FORMATS[format] ?? FORMATS["16:9"], scenes = [], list = raw.scenes; if (!Array.isArray(list) || list.length < 3) bad("scenes: at least 3 are needed, and the last one is \"end\""); else list.forEach((s, i) => {
    const w = `scenes[${i}]`, type = s?.scene; if (!RULES[type]) { bad(`${w}: "${type}" is not a scene.${near(type ?? "", Object.keys(RULES))} Use ${Object.keys(RULES).join(", ")}`); return; }
    const R = RULES[type], ok = ["scene", "beats", "via", "ground", ...(R.n ? ["pieces"] : []), ...R.keys]; for (const k of Object.keys(s)) if (!ok.includes(k)) bad(`${w} (${type}): "${k}" is not one of its settings.${near(k, ok)}`);
    const p = { lines: [], pieces: [] }; if (s.ground != null) { if (!(s.ground in (L.look?.grounds ?? {})) && !/^#[0-9a-f]{6}$/i.test(s.ground)) bad(`${w}: ground must be one of ${Object.keys(L.look?.grounds ?? {}).join(", ")}, or a #rrggbb color`); else p.ground = s.ground; }
    const text = s.text ?? (type === "name" ? name.replace(/ ([&+]) /g, "|$1").replace(/ +/g, "|") : null); if (R.keys.includes("text")) {
      if (typeof text !== "string" || !text.trim()) { if (!R.optional) bad(`${w} (${type}): text is missing`); } else { const room = ROOM(FW, FH)[type], font = FONTS[L.look?.font] ?? {}, lines = room && !text.includes("|") && count(text) <= 20 ? wrap(text.trim(), { ...room, em: font.em, lh: font.lh, stack: FH > FW }) : text.split("|").map((l) => l.trim()).filter(Boolean); p.lines = type === "wall" ? lines.map((l) => l.replace(/[,;，；]$/, "")) : lines; if (R.lines && lines.length > R.lines) bad(`${w} (${type}): ${lines.length} lines; ${R.lines} at most`); if (R.words && count(lines.join(" ")) > R.words) bad(`${w} (${type}): "${text}" has ${count(lines.join(" "))} words; ${R.words} at most, or nobody can read it in time`); if (R.chars && lines.join("").length > R.chars) bad(`${w} (${type}): the text is ${lines.join("").length} characters; ${R.chars} at most`); }
    }
    if (R.n) { let all = s.pieces === "all" ? ids : spread(s.pieces) ?? (type === "name" ? [] : null); if (type === "contact" && Array.isArray(all) && all.length > R.n[1] && Array.isArray(s.picks)) { const must = s.picks.map((v) => v?.id ?? v), rest = all.filter((v) => !must.includes(v?.id ?? v)).slice(0, R.n[1] - must.length); all = all.filter((v) => must.includes(v?.id ?? v) || rest.includes(v)); } if (!Array.isArray(all)) bad(`${w} (${type}): pieces is missing (a list of names${R.n[1] >= 12 ? ', or "all"' : ""})`); else { p.pieces = all.slice(0, R.n[1]).map((v, j) => pick(v, `${w}.pieces[${j}]`)).filter(Boolean); if (all.length < R.n[0]) bad(`${w} (${type}): ${all.length} piece${all.length === 1 ? "" : "s"}; it needs ${R.n[0]}${R.n[1] > R.n[0] ? ` to ${R.n[1]}` : ""}`); else if (all.length > R.n[1] && s.pieces !== "all" && !s.pieces.some((v) => String(v).includes("*"))) bad(`${w} (${type}): ${all.length} pieces; ${R.n[1]} at most`); } }
    if (type === "match") { p.step = s.step ?? 1; if (![0.5, 1, 2].includes(p.step)) bad(`${w}: step must be 0.5, 1 or 2 beats a picture`); for (const q of p.pieces) if (!q.r) { bad(`${w} (match): piece "${q.id}" needs "at" and "r": the middle and the radius of the round thing it is matched on`); } }
    if (type === "window") { p.step = s.step ?? (p.pieces.length > 4 ? 1 : 2); if (![1, 1.5, 2, 3].includes(p.step)) bad(`${w}: step must be 1, 1.5, 2 or 3 beats a picture`); }
    if (type === "statement" && s.small != null) { if (!Array.isArray(s.small) || s.small.length !== 2 || s.small.some((x) => typeof x !== "string" || x.length > 24)) bad(`${w}: small must be two short notes, one for each side of the mark (["studio kiln", "2026"])`); else p.small = s.small; }
    if (type === "ask" && s.who != null) p.who = String(s.who).slice(0, 40);
    if (R.keys.includes("word") && s.word != null) { if (typeof s.word !== "string" || !s.word.trim() || [...s.word].length > 14) bad(`${w}: word must be one short word (14 letters at most)`); else p.word = s.word.trim(); }
    if (type === "list" && p.pieces.length && p.lines.length < 2) bad(`${w} (list): give 2 to 7 short lines, split by |`);
    if (type === "contact") { const picks = s.picks ?? []; if (!Array.isArray(picks) || picks.length < 2 || picks.length > 6) bad(`${w} (contact): picks must name 2 to 6 of its pieces; the last one opens up`); else p.picks = picks.map((v) => { const k = p.pieces.findIndex((q) => q.id === (v.id ?? v)); if (k < 0) bad(`${w} (contact): picked "${v.id ?? v}" is not among its pieces.${near(v.id ?? v, p.pieces.map((q) => q.id))}`); return k; }); p.picks ??= []; }
    if (type === "compare") p.labels = Array.isArray(s.labels) && s.labels.length === 2 ? s.labels.map(String) : ["Before", "After"];
    if (type === "collage") { const sets = s.sets; if (!Array.isArray(sets) || !sets.length || sets.length > 4) { bad(`${w} (collage): sets must hold 1 to 4 of { "text": "…", "pieces": [2 to 6 names] }`); p.sets = []; } else p.sets = sets.map((t, j) => { if (typeof t?.text !== "string" || !t.text.trim() || count(t.text) > 5) bad(`${w}.sets[${j}]: text must be 1 to 5 words`); if (!Array.isArray(t?.pieces) || t.pieces.length < 2 || t.pieces.length > 6) bad(`${w}.sets[${j}]: 2 to 6 pieces`); return { text: String(t?.text ?? "").trim(), pieces: (t?.pieces ?? []).map((v, k) => pick(v, `${w}.sets[${j}].pieces[${k}]`)).filter(Boolean) }; }); }
    if (type === "name") { p.rows = p.lines; p.letters = p.rows.reduce((n, r) => n + [...r].length, 0); if (p.letters > 16) bad(`${w} (name): ${p.letters} letters; 16 at most. Give a shorter form with "text"`); else if (p.rows.some((r) => r.includes(" "))) bad(`${w} (name): split words with | so each gets its own row`); if (p.pieces.length && p.pieces.length < 4) bad(`${w} (name): give at least 4 pieces to show in its columns, or none`); }
    if (type === "end") { for (const [k, most] of [["link", 60], ["credit", 110]]) if (s[k] != null) { if (String(s[k]).length > most) bad(`${w}: ${k} is too long (${most} characters at most)`); p[k] = String(s[k]); } if (s.logo != null) p.logoId = pick(s.logo, `${w}.logo`)?.id; if (i !== list.length - 1) bad(`${w}: "end" can only be the last scene`); }
    if (s.via != null && !(s.via in VIA)) bad(`${w}: via must be one of ${Object.keys(VIA).join(", ")}`); if (s.beats != null && !(s.beats > 0 && s.beats <= 24 && s.beats % 1 === 0)) bad(`${w}: beats must be a whole number up to 24`);
    scenes.push({ type, p, via: s.via, beats: s.beats, i });
  });
  if (scenes.length && list.at(-1)?.scene !== "end" && !errors.length) bad('the last scene must be "end": a line and where to find you');
  for (const [id, n] of use) if (n > 4) warns.push(`"${id}" is in ${n} scenes; people notice the third time`); if (!errors.length && pieces.size < 8) warns.push(`only ${pieces.size} pieces: keep it to a short reel (4 or 5 scenes), or the same work comes round too often`);
  const slug = plain(name || "reel").replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").toLowerCase() || "reel";
  return { errors, warns, S: errors.length ? null : { name, slug, tag: raw.tag ? String(raw.tag) : "", format, W: FORMATS[format][0], H: FORMATS[format][1], look: L.look, track: raw.track ?? "house", music, pieces: [...pieces.values()].filter((p) => use.has(p.id)), left: ids.filter((id) => !use.has(id)), scenes, notes: raw.notes !== false, poster: raw.poster ?? null } };
}
