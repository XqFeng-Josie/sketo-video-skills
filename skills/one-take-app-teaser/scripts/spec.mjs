// teaser.json: what it may say, and plain words when something is wrong.
import { LOOKS, PALETTES, contrast } from "./looks.mjs";
export class SpecError extends Error { constructor(list) { super(list.join("\n")); this.list = list; } }

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "1:1": [1080, 1080] };
const TOP = ["name", "line", "wordsFrom", "format", "look", "palette", "brand", "music", "musicStart", "seconds", "shots", "allow", "file"];
const SHOT = ["id", "page", "image", "video", "width", "height", "density", "root", "do", "hide", "wait", "start", "length", "show", "match", "mask"];
const isRegion = (r) => (Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] > 0 && r[3] > 0) || (typeof r === "string" && (/^#\d+$/.test(r) || /^text:\S/.test(r)));
const REGION = 'a number from the sheet ("#12"), "text:words on the screen", or [x, y, width, height]';

/** Checks and fills in defaults. Throws SpecError with every problem at once. */
export function readSpec(raw) {
  const e = [], s = { ...raw }, need = (ok, m) => { if (!ok) e.push(m); };
  need(raw && typeof raw === "object" && !Array.isArray(raw), "teaser.json must be an object"); if (e.length) throw new SpecError(e);
  for (const k of Object.keys(raw)) need(TOP.includes(k), `"${k}" is not a field; the fields are ${TOP.join(", ")}`);
  const wide = (t) => [...t].reduce((n, c) => n + (/[⺀-￯]/.test(c) ? 2 : 1), 0);
  need(typeof s.name === "string" && s.name.trim() && wide(s.name) <= 26, '"name" is required: the product\'s name, up to 26 letters (13 Chinese characters)');
  need(s.line == null || (typeof s.line === "string" && s.line.trim() && wide(s.line) <= 48), '"line" is one short line, up to 48 letters (24 Chinese characters)');
  const w = (s.wordsFrom = { name: "user", line: "user", ...(raw.wordsFrom ?? {}) }); for (const k of ["name", "line"]) need(["user", "interface"].includes(w[k]), `wordsFrom.${k} is "user" (they gave you these words) or "interface" (they are on one of the screens)`);
  s.format ??= "16:9"; need(FORMATS[s.format], `"format" is one of ${Object.keys(FORMATS).join(", ")}`);
  s.look ??= "glide"; need(LOOKS[s.look], `"look" is one of ${Object.keys(LOOKS).join(", ")}`);
  s.palette ??= "product"; const p = s.palette;
  if (typeof p === "string") need(p === "product" || PALETTES[p], `"palette" is "product", ${Object.keys(PALETTES).join(", ")}, or {"ground": "#rrggbb", "ink": "#rrggbb"}`);
  else { const hx = (c) => /^#[0-9a-f]{6}$/i.test(c ?? ""); need(hx(p?.ground) && (p.ink == null || hx(p.ink)), '"palette" needs "ground" (and "ink", if you give it) as #rrggbb'); if (hx(p?.ground) && hx(p.ink)) need(contrast(p.ground, p.ink) >= 4.5, `the palette's ink on its ground is only ${contrast(p.ground, p.ink).toFixed(1)}:1; it needs 4.5:1`); }
  s.music ??= "built-in"; need(s.music === false || typeof s.music === "string", '"music" is "built-in", false, or the path of a track');
  need(s.musicStart == null || s.musicStart >= 0, '"musicStart" is a number of seconds');
  need(s.seconds == null || (s.seconds >= 7 && s.seconds <= 20), '"seconds" is between 7 and 20');
  s.allow ??= []; need(Array.isArray(s.allow) && s.allow.every((a) => typeof a === "string"), '"allow" is a list of the findings the user said may stay, e.g. ["names"]');
  need(Array.isArray(s.shots) && s.shots.length >= 2 && s.shots.length <= 9, '"shots" needs 2 to 9 screens (3 to 7 work best)');
  const seen = new Set();
  s.shots = (Array.isArray(s.shots) ? s.shots : []).map((q0, i) => {
    const q = { ...q0 }, at = q.id ? `shot "${q.id}"` : `shot ${i + 1}`; q.id ??= "screen-" + (i + 1);
    for (const k of Object.keys(q0)) need(SHOT.includes(k), `${at}: "${k}" is not a field; the fields are ${SHOT.join(", ")}`);
    need(/^[\w-]{1,40}$/.test(q.id), `${at}: "id" may use letters, digits, - and _`); need(!seen.has(q.id), `${at}: two shots are called "${q.id}"`); seen.add(q.id);
    need([q.page, q.image, q.video].filter(Boolean).length === 1, `${at}: give exactly one of "page", "image" or "video"`);
    if (q.page) need(!/^(file|javascript|data|chrome):/i.test(q.page), `${at}: "page" is an http(s) address or the path of a local HTML file`);
    for (const [k, a, b] of [["width", 280, 3000], ["height", 280, 3000], ["density", 1, 6], ["start", 0, 36000], ["length", 0.4, 8], ["wait", 0, 20000]]) need(q[k] == null || (Number.isFinite(q[k]) && q[k] >= a && q[k] <= b), `${at}: "${k}" is a number from ${a} to ${b}`);
    need(q.show == null || isRegion(q.show), `${at}: "show" is ${REGION}`);
    need(q.match == null || (i > 0 && q.match && isRegion(q.match.from) && isRegion(q.match.to)), i ? `${at}: "match" is {"from": region on the screen before, "to": the same thing on this screen}; a region is ${REGION}` : `${at}: the first shot has nothing before it to match`);
    need(q.mask == null || (Array.isArray(q.mask) && q.mask.every(isRegion)), `${at}: "mask" is a list of regions; a region is ${REGION}`);
    need(q.do == null || (Array.isArray(q.do) && q.do.every((d) => d && (typeof d.click === "string" || Number.isFinite(d.scroll) || Number.isFinite(d.wait)))), `${at}: "do" is a list of {"click": "words or selector"}, {"scroll": px} or {"wait": ms}`);
    return q;
  });
  if (e.length) throw new SpecError(e); return s;
}
/** Bigger than this and a laptop screenshot is fine for any match; smaller and only same-size matches work. */
export const file = (s) => s.file ?? (s.name.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "teaser");
