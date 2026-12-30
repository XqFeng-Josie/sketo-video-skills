// fly.json -> a checked film, or a list of everything that has to be fixed, in plain words.
import { existsSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { resolveLook } from "./looks.mjs";
import { TRACKS } from "./sound.mjs";

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080] };
export const STILLS = [".jpg", ".jpeg", ".png", ".webp", ".avif", ".heic", ".heif", ".tif", ".tiff", ".bmp"], CLIPS = [".mp4", ".mov", ".m4v", ".webm", ".mkv", ".gif"];
const TOP = ["name", "format", "look", "track", "music", "loop", "folder", "shots", "poster", "notes"], SHOT = ["file", "from", "to", "beats", "flight", "hold", "focus", "leave", "out", "in", "word", "small", "at", "size", "color", "label", "sub", "corner", "roll", "sound", "drop"], KINDS = ["at", "ellipse", "box", "shape", "letter"];
/** Letters with a closed inside, the roomiest first. */
export const CLOSED = "oO0QDpbdqgeaPBR469A8";
const num = Number.isFinite, unit = (l, n) => Array.isArray(l) && l.length >= n && l.slice(0, n).every((v) => num(v) && v >= 0 && v <= 1), slug = (s) => String(s).toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "film";

function opening(o, where, word, errors) {
  if (!o || typeof o !== "object" || Array.isArray(o)) { errors.push(`${where} must say where the opening is, for example { "at": [0.5, 0.4] }`); return null; }
  const kinds = KINDS.filter((k) => k in o), more = Object.keys(o).filter((k) => !KINDS.includes(k) && !["tol", "round", "turn", "nth", "grow", "smooth", "snap"].includes(k)); if (more.length) errors.push(`${where}: "${more.join('", "')}" is not a setting`);
  if (kinds.length !== 1) { errors.push(`${where} needs exactly one of at, ellipse, box, shape, letter`); return null; } const k = kinds[0], v = o[k], bad = (m) => errors.push(`${where}.${k} ${m}`), share = "in shares of the picture, between 0 and 1";
  if (k === "at" && !unit(v, 2)) bad(`must be [across, down] ${share}`); if (k === "ellipse" && !(unit(v, 4) && v[2] > 0 && v[3] > 0 && (v[4] == null || num(v[4])))) bad(`must be [middle across, middle down, half width, half height, turn in degrees] ${share}`);
  if (k === "box" && !(unit(v, 4) && v[2] > v[0] && v[3] > v[1])) bad(`must be [left, top, right, bottom] ${share}`); if (k === "shape" && !(Array.isArray(v) && v.length >= 3 && v.every((p) => unit(p, 2)))) bad(`must be a list of at least three [across, down] corners ${share}`);
  if (k === "letter") { const text = String(word ?? "").replaceAll("|", " "), nth = o.nth ?? 1; if (typeof v !== "string" || [...v].length !== 1) bad(`must be one letter of the word`); else if (!word) bad(`needs a "word" on the shot`); else if (/[ -~]/.test(v) && !CLOSED.includes(v)) bad(`"${v}" has no closed inside. These have one: ${[...CLOSED].join(" ")}`); else if ([...text].filter((c) => c === v).length < nth) bad(`can't be found: there is no ${nth > 1 ? `${nth}. ` : ""}"${v}" in "${word}"`); return { nth, ...o }; }
  return { ...o };
}

/** probe(file) -> { w, h, seconds, fps, sound }; given in so the tests need no real media. */
export function check(raw, dir, probe) {
  const errors = [], warns = []; if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["the file must hold one { … } object"], warns };
  for (const k of Object.keys(raw)) if (!TOP.includes(k)) errors.push(`"${k}" is not a setting (use ${TOP.join(", ")})`);
  const format = raw.format ?? "16:9"; if (!Object.hasOwn(FORMATS, format)) errors.push(`format "${format}" is not one of ${Object.keys(FORMATS).join(", ")}`); const { look, errors: le } = resolveLook(raw.look); errors.push(...le); if (look?.fontFile) { look.fontFile = resolve(dir, look.fontFile); if (!existsSync(look.fontFile)) errors.push(`look.font: ${look.fontFile} not found`); }
  const track = raw.track ?? "house"; if (!Object.hasOwn(TRACKS, track)) errors.push(`track "${track}" is not one of ${Object.keys(TRACKS).join(", ")}`); let music = null; if (raw.music != null) { const m = typeof raw.music === "string" ? { file: raw.music } : raw.music, f = m?.file && resolve(dir, m.file); if (!f || !existsSync(f)) errors.push(`music: ${m?.file ?? "a file"} not found`); else music = { file: f, start: num(m.start) ? m.start : null }; }
  const list = Array.isArray(raw.shots) ? raw.shots : []; if (list.length < 2) errors.push(`"shots" needs at least two pictures or clips`); if (list.length > 24) errors.push(`${list.length} shots are too many for one film; keep it to 24, and 5 to 12 is best`); const W = FORMATS[format]?.[0] ?? 1920, H = FORMATS[format]?.[1] ?? 1080, loop = raw.loop === true;
  const shots = list.map((s, i) => {
    const me = `shots[${i}]`, last = i === list.length - 1; if (!s || typeof s !== "object") { errors.push(`${me} must be an object with a "file"`); return null; } for (const k of Object.keys(s)) if (!SHOT.includes(k)) errors.push(`${me}: "${k}" is not a setting (use ${SHOT.join(", ")})`);
    const o = { i, id: basename(String(s.file ?? me)), word: s.word ? String(s.word) : null, small: s.small ? String(s.small) : null, label: s.label ? String(s.label) : null, sub: s.sub ? String(s.sub) : null, at: s.at ?? [0.5, 0.5], size: s.size ?? null, color: s.color ?? null, corner: s.corner ?? "bottom-left", hold: s.hold ?? 0, sound: s.sound === true ? 1 : s.sound || 0, drop: s.drop === true, roll: s.roll ?? null, beats: s.beats ?? null, flight: s.flight ?? null };
    if (s.word != null && !o.word?.trim()) errors.push(`${me}.word is empty`); if (o.small && !o.word) errors.push(`${me}.small goes under a "word"; for a line of its own use "label"`); if (o.sub && !o.label) errors.push(`${me}.sub goes under a "label"`); if (o.word && o.word.split("|").length > 3) errors.push(`${me}.word: at most three lines`);
    if (!["bottom-left", "bottom-right", "top-left", "top-right"].includes(o.corner)) errors.push(`${me}.corner must be bottom-left, bottom-right, top-left or top-right`);
    if (!unit(o.at, 2)) errors.push(`${me}.at must be [across, down], each between 0 and 1`); if (o.size != null && !(num(o.size) && o.size > 0.05 && o.size <= 1)) errors.push(`${me}.size is the word's width as a share of the frame, 0.05 to 1`); if (o.color && !/^#[0-9a-f]{6}$/i.test(o.color)) errors.push(`${me}.color must be a #rrggbb color`);
    for (const [k, a, b] of [["beats", 2, 40], ["flight", 0.8, 4], ["hold", 0, 12], ["roll", -40, 40], ["sound", 0, 1]]) if (o[k] != null && !(num(o[k]) && o[k] >= a && o[k] <= b)) errors.push(`${me}.${k} must be between ${a} and ${b}`); if (num(o.beats) && !Number.isInteger(o.beats)) errors.push(`${me}.beats must be a whole number, so the camera lands on the beat`);
    for (const k of ["focus", "leave"]) if (s[k] != null) { if (!unit(s[k], 2) || (s[k][2] != null && !(num(s[k][2]) && s[k][2] >= 1 && s[k][2] <= 6))) errors.push(`${me}.${k} must be [across, down, closer]: the first two between 0 and 1, closer from 1 (the whole picture) to 6`); else o[k] = s[k]; }
    // the file
    const f = s.file && resolve(dir, raw.folder ?? ".", s.file), ext = extname(String(s.file ?? "")).toLowerCase(); o.file = f; o.kind = CLIPS.includes(ext) ? "clip" : "photo"; if (!s.file) errors.push(`${me} has no "file"`); else if (!existsSync(f)) errors.push(`${me}: ${s.file} not found (looked in ${resolve(dir, raw.folder ?? ".")})`); else if (!CLIPS.includes(ext) && !STILLS.includes(ext)) errors.push(`${me}: ${s.file} is not a picture or a clip this can open`);
    else { const p = probe(f); if (!p) errors.push(`${me}: ${s.file} can't be opened`); else { Object.assign(o, { w: p.w, h: p.h, seconds: p.seconds, fps: p.fps, hasSound: p.sound, hdr: p.hdr }); if (o.kind === "clip") { o.from = s.from ?? 0; o.to = s.to ?? null; if (!num(o.from) || o.from < 0 || o.from >= p.seconds) errors.push(`${me}.from: ${s.file} is ${p.seconds.toFixed(1)} s long`); if (o.to != null && (!num(o.to) || o.to > p.seconds + 0.05)) errors.push(`${me}.to: ${s.file} is only ${p.seconds.toFixed(1)} s long`); else if (o.to != null && o.to - o.from < 0.3) errors.push(`${me}: "to" must come at least 0.3 s after "from"`); } if (o.hdr) warns.push(`${s.file} is an HDR clip: its colors will look flat here. Export it as SDR (Rec. 709) first if you can`); } }
    if (o.kind === "photo") for (const k of ["from", "to", "sound"]) if (s[k] != null) errors.push(`${me}.${k} is for clips; ${s.file} is a picture`); if (o.sound && o.hasSound === false) warns.push(`${s.file} has no sound to use`);
    // the way on
    const next = list[i + 1], back = next && next.in != null; if (s.in != null) { if (!i) errors.push(`${me}.in: the first shot has nothing before it`); else o.in = opening(s.in, `${me}.in`, o.word, errors); }
    if (s.out != null) { if (last && !loop) warns.push(`${me}.out is not used: the last shot isn't left. Set "loop": true to fly back to the first`); else if (back) errors.push(`${me}: "out" and the next shot's "in" are two ways to do the same change; keep one`); else o.out = opening(s.out, `${me}.out`, o.word, errors); }
    else if (!back && (!last || loop)) { const c = o.word && [...CLOSED].find((ch) => o.word.includes(ch)); if (c) o.out = { letter: c, nth: 1 }; else if (o.word) errors.push(`${me}: the word "${o.word}" has no closed letter to fly through (${[...CLOSED].join(" ")}). Give the shot an "out", or use another word`); else errors.push(last ? `${me}: "loop" needs an opening ("out") in the last shot too` : `${me} needs an opening to leave through: "out", or a "word" with an o in it, or an "in" on the next shot`); }
    return o;
  });
  if (raw.poster != null && !(typeof raw.poster === "object" && num(raw.poster.move))) errors.push(`poster must be { "move": 0, "t": 0.4 }: which flight, and how far into it`);
  return { errors, warns, S: { name: String(raw.name ?? "Fly-through"), slug: slug(raw.name ?? "fly-through"), format, W, H, look, track, music, loop, notes: raw.notes ?? null, poster: raw.poster ?? null, shots } };
}
