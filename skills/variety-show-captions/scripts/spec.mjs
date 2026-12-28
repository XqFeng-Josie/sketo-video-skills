// The spec the agent writes (captions.json): validation, defaults, SRT import and caption timing.
import { PACKS, PACK_IDS, fontFor } from "./packs.mjs";
import { resolvePalette, paletteProblems } from "./palettes.mjs";
import { DEFAULT_SIZE, SIZES } from "./layout.mjs";
import { mapSource } from "./timeline.mjs";

export const TYPES = ["pop", "whisper", "marks", "vertical", "badge", "burst", "ticket", "stamp", "nametag", "callout", "stars", "pin", "subtitle", "sticker", "bug", "sparkle", "focus"];
export const STICKERS = ["battery", "meter", "heart", "sweat", "anger", "bulb", "check", "cross", "arrow"];
const NEEDS_TEXT = new Set(["pop", "whisper", "vertical", "badge", "burst", "ticket", "stamp", "nametag", "callout", "pin", "subtitle", "bug"]);
export const GAGS = new Set(["burst"]);
const FONTS = ["bold", "round", "impact", "slant", "brush", "latin"];
const FILLS = ["a", "b", "c", "paper", "ink"];

/** SRT or VTT text to cues [{ start, end, text }]. */
export function parseSubtitles(text) {
  const cues = [];
  const ts = (s) => { const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s); return m ? (+(m[1] ?? 0)) * 3600 + +m[2] * 60 + +m[3] + +`0.${m[4]}` : null; };
  for (const block of String(text).replace(/\r/g, "").split(/\n\s*\n/)) {
    const lines = block.split("\n").filter((l) => l.trim() && !/^WEBVTT/.test(l));
    const i = lines.findIndex((l) => l.includes("-->"));
    if (i < 0) continue;
    const [a, b] = lines[i].split("-->");
    const start = ts(a), end = ts(b);
    const body = lines.slice(i + 1).join(" ").replace(/<[^>]+>/g, "").trim();
    if (start !== null && end !== null && end > start && body) cues.push({ start, end, text: body });
  }
  return cues;
}

/** Seconds a caption must stay on screen to be read: 0.25 s + 0.2 s per Chinese char, 0.3 s per English word. */
export function readTime(cap) {
  const txt = [cap.kicker, cap.text, cap.sub, cap.label].filter(Boolean).join("");
  const cjk = [...txt].filter((c) => /[㐀-鿿]/.test(c)).length;
  const words = txt.replace(/[㐀-鿿]/g, " ").split(/\s+/).filter((w) => /[A-Za-z0-9]/.test(w)).length;
  const need = 0.25 + cjk * 0.2 + words * 0.3;
  if (["marks", "burst", "sticker", "stamp"].includes(cap.type) && [...(cap.text ?? "")].length <= 3) return Math.max(0.8, need);
  return need;
}

/** Validate and fill defaults. Returns { spec, errors } (errors are exit-1 problems, all listed). */
export function normalizeSpec(raw) {
  const errors = [];
  const s = structuredClone(raw ?? {});
  if (typeof s.video !== "string" || !s.video) errors.push('"video" is required: the path of the user\'s video, relative to the spec');
  s.pack ??= "pets";
  if (!PACKS[s.pack]) errors.push(`pack "${s.pack}" is not one of: ${PACK_IDS.join(", ")}`);
  s.lang ??= "zh";
  if (!["zh", "en"].includes(s.lang)) errors.push('lang must be "zh" or "en"');
  const { palette, errors: pe } = resolvePalette(s.palette);
  errors.push(...pe);
  if (palette) errors.push(...paletteProblems(palette));
  s.formats ??= ["source"];
  for (const f of s.formats) if (f !== "source" && !SIZES[f]) errors.push(`format "${f}" must be "source" or one of ${Object.keys(SIZES).join(", ")}`);
  if (!["none", "consented", "unknown"].includes(s.people)) errors.push('"people" is required: "none" (no people in the video), "consented" (the people shown agreed to be captioned) or "unknown" (ask the user first)');
  else if (s.people === "unknown") errors.push('people is "unknown": ask the user whether the people in the video agree to be captioned, then set "consented", or cut them out of the edit and set "none"');
  if (s.focus && !(Array.isArray(s.focus) && s.focus.length === 2 && s.focus.every((v) => v >= 0 && v <= 1))) errors.push("focus must be [x, y] fractions of the source frame");
  s.focus ??= [0.5, 0.5];
  s.source ??= "";
  if (s.music && typeof s.music.file !== "string") errors.push('music must be {"file": "song.mp3", "gain": 0.5}');

  // SRT/VTT import becomes subtitle captions (source times)
  s.captions ??= [];
  if (!Array.isArray(s.captions)) { errors.push("captions must be a list"); s.captions = []; }
  if (s.bug) s.captions.unshift({ type: "bug", text: s.bug.text, ep: s.bug.ep, t: 0, dur: 1e6 });

  s.captions.forEach((c, i) => {
    const at = `captions[${i}] (${c.type ?? "?"}${c.text ? ` "${c.text}"` : ""})`;
    if (!TYPES.includes(c.type)) { errors.push(`${at}: type must be one of ${TYPES.join(", ")}`); return; }
    if (NEEDS_TEXT.has(c.type) && !(typeof c.text === "string" && c.text.trim())) errors.push(`${at}: needs "text"`);
    if (c.at === undefined && c.t === undefined && c.type !== "bug") errors.push(`${at}: needs "at" (source seconds) or "t" (output seconds)`);
    if (c.font && !FONTS.includes(c.font)) errors.push(`${at}: font must be one of ${FONTS.join(", ")}`);
    for (const k of ["fill", "fill2", "textFill", "rim"]) if (c[k] && !FILLS.includes(c[k])) errors.push(`${at}: ${k} must be one of ${FILLS.join(", ")}`);
    if (c.type === "callout" && !(c.ax >= 0 && c.ax <= 1 && c.ay >= 0 && c.ay <= 1)) errors.push(`${at}: needs "ax", "ay" (where it points, as fractions of the source frame)`);
    if (c.type === "stars" && !(Number.isInteger(c.score) && c.score >= 0 && c.score <= (c.of ?? 5))) errors.push(`${at}: needs an integer "score" from 0 to "of" (default 5), taken from the user`);
    if (c.type === "sticker" && !STICKERS.includes(c.kind)) errors.push(`${at}: kind must be one of ${STICKERS.join(", ")}`);
    if (c.type === "marks" && c.marks !== undefined && !(Array.isArray(c.marks) && c.marks.length >= 1 && c.marks.length <= 5)) errors.push(`${at}: marks must list 1–5 marks`);
    if ((c.x !== undefined) !== (c.y !== undefined)) errors.push(`${at}: give both x and y, or neither (auto placement)`);
    if (c.x !== undefined && !(c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1)) errors.push(`${at}: x and y are fractions of the frame (0–1)`);
    if (c.dur !== undefined && !(c.dur > 0)) errors.push(`${at}: dur must be positive`);
  });
  for (const [i, m] of (s.camera ?? []).entries()) {
    if (!["punch", "push", "shake"].includes(m.type)) errors.push(`camera[${i}]: type must be punch, push or shake`);
    if (m.at === undefined && m.t === undefined) errors.push(`camera[${i}]: needs "at" (source seconds) or "t"`);
    if (m.type === "shake" && PACKS[s.pack]?.noShake) errors.push(`camera[${i}]: the ${s.pack} pack keeps the picture steady (no shake); remove it or change pack`);
  }
  for (const [i, a] of (s.avoid ?? []).entries()) if (!(Array.isArray(a.box) && a.box.length === 4)) errors.push(`avoid[${i}]: box must be [x, y, w, h] fractions of the source frame`);
  return { spec: { ...s, paletteResolved: palette }, errors };
}

/** Defaults that depend on the pack and language: font, size, duration. */
export function captionDefaults(c, spec) {
  const out = { ...c };
  out.font = fontFor(c, spec.pack, spec.lang);
  out.sizeSet = c.size !== undefined;
  // Latin lines read smaller than Chinese at the same px size: English whispers and subtitles get 25 % more
  out.size ??= (DEFAULT_SIZE[c.type] ?? 100) * (out.font === "latin" && ["whisper", "subtitle", "callout"].includes(c.type) ? 1.25 : 1);
  if (c.type === "marks") {
    out.marks ??= [{ dx: -0.2, dy: 0.04, r: -0.2 }, { dx: 0, dy: -0.08, s: 1.15 }, { dx: 0.2, dy: 0.02, r: 0.2 }];
    out.c ??= c.text ?? "?";
  }
  out.dur ??= Math.max(c.type === "burst" ? 1.0 : 1.2, readTime(out) + 0.3);
  return out;
}

/** Output start/end for every caption, given the timeline. Captions not shown by the edit are dropped with a note. */
export function timeCaptions(spec, pieces, total) {
  const notes = [];
  const caps = [];
  for (const c0 of spec.captions) {
    const c = captionDefaults(c0, spec);
    let t0 = c.t ?? (c.at !== undefined ? mapSource(pieces, c.at) : 0);
    if (t0 === null) { notes.push(`caption "${c.text ?? c.type}" at ${c.at}s is cut by the edit; skipped`); continue; }
    t0 += c.delay ?? 0;
    const t1 = c.type === "bug" ? total : Math.min(total, t0 + c.dur);
    caps.push({ ...c, t0, t1, dur: t1 - t0 });
  }
  return { caps, notes };
}
