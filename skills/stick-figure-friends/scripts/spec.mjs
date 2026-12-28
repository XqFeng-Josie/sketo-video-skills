// doodle.json: check it (every problem listed at once) and fill in the defaults.
import { existsSync } from "node:fs";
import { resolve, dirname, extname } from "node:path";

export const FORMATS = { "9:16": [1080, 1920], "3:4": [1080, 1440], "4:5": [1080, 1350], "1:1": [1080, 1080], "16:9": [1920, 1080] };
export const FRIENDS = ["stick", "snowy", "rio", "poppy", "bun", "miso", "puddle"];
// the accessory library, by slot (assets/cast.js draws them)
export const ITEMS = {
  head: ["beanie", "santa", "cap", "straw", "beret", "party", "flower-crown", "headphones"], hair: ["bow"], face: ["glasses"],
  neck: ["scarf", "collar"], body: ["raincoat", "backpack"], hands: ["mittens"], hold: ["umbrella", "balloon", "lollipop"],
  feet: ["boots", "sneakers", "mary-janes", "socks"],
};
// templates: what each needs to stand or sit on
export const TEMPLATES = { dance: ["ledge"], celebrate: ["ledge"], adventure: ["ledge"], daydream: ["ledge"], cosy: ["ledge", "cup"], fishing: ["ledge"] };
export const SEATED = new Set(["daydream", "cosy", "fishing"]);
export const GAGS = ["double-take", "slip", "hat-chase", "umbrella-flip", "balloon-lift", "sneeze", "stretch-yawn", "trip-roll", "sit-miss", "dream-pop", "nod-off", "bath-sneeze", "star-catch", "fish-nibble"];
export const MOODS = ["bouncy", "dreamy"];
const PHOTO_EXT = [".jpg", ".jpeg", ".png", ".webp"];
const AUDIO_EXT = [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".aiff", ".aif"];
// a friend's height as a share of the frame's height
const BASE_SIZE = { "9:16": 0.27, "3:4": 0.31, "4:5": 0.33, "1:1": 0.35, "16:9": 0.44 };
const TPL_SIZE = { dance: 1, celebrate: 1, adventure: 1, daydream: 1, cosy: 1, fishing: 1 };
// where the handwritten words may sit (share of height): clear of the platform's top and bottom chrome
const WORDS_ZONE = { "9:16": [0.08, 0.66], "3:4": [0.07, 0.7], "4:5": [0.07, 0.72], "1:1": [0.07, 0.72], "16:9": [0.07, 0.68] };
const WORDS_SIZE = { "9:16": 0.095, "3:4": 0.09, "4:5": 0.085, "1:1": 0.08, "16:9": 0.05 }; // share of width

export const isCJK = (s) => /[぀-ヿ㐀-鿿豈-﫿]/.test(s);
const inUnit = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number" && v >= 0 && v <= 1);
const isHex = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

// "wear": { slot: "item" | { item, color } | "none" }
function checkWear(w, n, errors) {
  if (w == null) return;
  if (typeof w !== "object" || Array.isArray(w)) { errors.push(`${n} must be an object of slot: item, e.g. { "head": "santa" }`); return; }
  for (const [slot, v] of Object.entries(w)) {
    if (!ITEMS[slot]) { errors.push(`${n}.${slot}: unknown slot (slots: ${Object.keys(ITEMS).join(", ")})`); continue; }
    if (v === "none" || v === null) continue;
    const item = typeof v === "string" ? v : v && v.item;
    if (!ITEMS[slot].includes(item)) errors.push(`${n}.${slot}: "${item}" is not one of ${ITEMS[slot].join(", ")} (or "none")`);
    if (v && typeof v === "object" && v.color != null && !isHex(v.color)) errors.push(`${n}.${slot}.color must be a #rrggbb colour`);
  }
}

export function check(spec, baseDir = ".") {
  const errors = [], at = (p) => resolve(baseDir, p);
  if (!spec || typeof spec !== "object") return { errors: ["the spec is not a JSON object"] };
  const format = spec.format ?? "9:16";
  if (!FORMATS[format]) errors.push(`format "${format}" is not one of ${Object.keys(FORMATS).join(", ")}`);
  // one friend or two: "friend": "bun", or "friends": ["rio", { "name": "poppy", "wear": {...} }]
  const rawFriends = spec.friends ?? [spec.friend ?? "stick"];
  const friends = [];
  if (!Array.isArray(rawFriends) || rawFriends.length < 1 || rawFriends.length > 2) errors.push("friends: give one or two friends");
  else rawFriends.forEach((f, i) => { const name = typeof f === "string" ? f : f && f.name; const n = spec.friends ? `friends[${i}]` : "friend";
    if (!FRIENDS.includes(name)) errors.push(`${n} "${name}" is not one of ${FRIENDS.join(", ")}`);
    const wear = typeof f === "object" && f ? f.wear : rawFriends.length === 1 ? spec.wear : null; checkWear(wear, typeof f === "object" && f ? `${n}.wear` : "wear", errors);
    friends.push({ key: name, wear: wear || null }); });
  const scenes = spec.scenes;
  if (!Array.isArray(scenes) || scenes.length < 1 || scenes.length > 4) errors.push("scenes: give 1 to 4 scenes (one photo each)");
  const mode = spec.mode ?? (Array.isArray(scenes) && scenes.length > 1 ? "story" : spec.music?.file && spec.music?.use === "full" ? "story" : "loop");
  if (!["story", "loop"].includes(mode)) errors.push(`mode "${mode}" must be "story" or "loop"`);
  if (mode === "loop" && Array.isArray(scenes) && scenes.length !== 1) errors.push('mode "loop" takes exactly one scene; use "story" for several photos');
  const music = spec.music ?? {};
  if (music.file) { if (!existsSync(at(music.file))) errors.push(`music.file not found: ${music.file}`); else if (!AUDIO_EXT.includes(extname(music.file).toLowerCase())) errors.push(`music.file must be audio (${AUDIO_EXT.join(" ")})`); }
  else if (music.mood && ![...MOODS, "auto", "none"].includes(music.mood)) errors.push(`music.mood "${music.mood}" is not one of ${[...MOODS, "auto", "none"].join(", ")}`);
  if (music.use && !["full", "loop"].includes(music.use)) errors.push('music.use must be "full" or "loop"');
  if (spec.weight != null && !["regular", "bold"].includes(spec.weight)) errors.push('weight must be "regular" or "bold"');
  (scenes || []).forEach((sc, i) => {
    const n = `scenes[${i}]`;
    if (!sc.photo) errors.push(`${n}.photo is missing`); else if (!existsSync(at(sc.photo))) errors.push(`${n}.photo not found: ${sc.photo}`); else if (!PHOTO_EXT.includes(extname(sc.photo).toLowerCase())) errors.push(`${n}.photo must be JPG, PNG or WebP (convert HEIC first)`);
    const need = TEMPLATES[sc.template];
    if (!need) errors.push(`${n}.template "${sc.template}" is not one of ${Object.keys(TEMPLATES).join(", ")}`);
    if (need && sc.cup != null) {
      if (!need.includes("cup")) errors.push(`${n}: a cup is only a stage for the cosy template (a bath)`);
      const c = sc.cup; if (!c || !inUnit(c.c) || !(c.rx > 0 && c.rx < 0.5) || !(c.ry > 0 && c.ry < 0.5)) errors.push(`${n}.cup needs c [u,v], rx and ry (photo shares) for the liquid's ellipse`);
    } else if (need) {
      if (!Array.isArray(sc.stage) || sc.stage.length < 2 || !sc.stage.every(inUnit)) errors.push(`${n}.stage needs 2 or more [u,v] points in 0..1 (run scripts/stages.mjs on the photo)${need.includes("cup") ? ", or give a cup for a bath" : ""}`);
    }
    const xs = Array.isArray(sc.x) ? sc.x : sc.x == null ? [] : [sc.x];
    if (xs.some((x) => !(typeof x === "number" && x >= 0.05 && x <= 0.95))) errors.push(`${n}.x must be between 0.05 and 0.95 (one per friend)`);
    const fs = Array.isArray(sc.facing) ? sc.facing : sc.facing == null ? [] : [sc.facing];
    if (fs.some((f) => f !== 1 && f !== -1)) errors.push(`${n}.facing must be 1 (right) or -1 (left), one per friend`);
    if (sc.size != null && !(sc.size >= 0.08 && sc.size <= 0.6)) errors.push(`${n}.size must be between 0.08 and 0.6 (share of the frame height)`);
    if (sc.zoom != null && !(sc.zoom >= 1 && sc.zoom <= 3)) errors.push(`${n}.zoom must be between 1 and 3`);
    if (sc.focus != null && !inUnit(sc.focus)) errors.push(`${n}.focus must be [u,v] in 0..1`);
    if (sc.ink != null && !["auto", "white", "dark"].includes(sc.ink) && !isHex(sc.ink)) errors.push(`${n}.ink must be auto, white, dark or a #rrggbb colour`);
    if (sc.bars != null && !(Number.isInteger(sc.bars) && sc.bars >= 2 && sc.bars <= 16)) errors.push(`${n}.bars must be a whole number from 2 to 16`);
    if (sc.gags != null) { if (!Array.isArray(sc.gags)) errors.push(`${n}.gags must be a list of gag names`); else for (const g of sc.gags) if (!GAGS.includes(g)) errors.push(`${n}.gags: "${g}" is not one of ${GAGS.join(", ")}`); }
    if (sc.words != null) {
      const lines = Array.isArray(sc.words) ? sc.words : String(sc.words).split("\n");
      if (lines.length > 2) errors.push(`${n}.words: at most 2 lines`);
      for (const l of lines) { const max = isCJK(l) ? 10 : 22; if ([...l].length > max) errors.push(`${n}.words "${l}" is ${[...l].length} characters; keep each line to ${max} so it stays large`); }
    }
    if (sc.wordsAt != null && !["top", "bottom", "auto"].includes(sc.wordsAt) && !inUnit(sc.wordsAt)) errors.push(`${n}.wordsAt must be top, bottom, auto or [x, y] (shares of the frame, the words' top-left; top-right with wordsAlign "right")`);
    if (sc.fill != null && !["auto", "paper", "none"].includes(sc.fill)) errors.push(`${n}.fill must be auto, paper or none`);
    if (sc.notes != null && !["pop", "staff"].includes(sc.notes)) errors.push(`${n}.notes must be "pop" or "staff"`);
    if (sc.dream != null && !["heart", "star"].includes(sc.dream)) errors.push(`${n}.dream must be "heart" or "star"`);
    if (sc.wordsAlign != null && !["left", "right", "center"].includes(sc.wordsAlign)) errors.push(`${n}.wordsAlign must be left, right or center`);
    if (sc.wordsInk != null && !isHex(sc.wordsInk)) errors.push(`${n}.wordsInk must be a #rrggbb colour`);
  });
  if (errors.length) return { errors };
  const [W, H] = FORMATS[format];
  const out = { name: spec.name || "doodle", format, size: [W, H], friends, mode, font: spec.font ?? "pen", weight: spec.weight ?? "regular",
    music: { file: music.file ? at(music.file) : null, mood: music.file ? null : (music.mood ?? "auto"), use: music.use ?? (mode === "loop" ? "loop" : "full"), bars: music.bars ?? null, start: music.start ?? null },
    scenes: scenes.map((sc, i) => {
      const lines = sc.words == null ? null : (Array.isArray(sc.words) ? sc.words : String(sc.words).split("\n"));
      const [topY, botY] = WORDS_ZONE[format], cjk = lines && lines.some(isCJK);
      const xs0 = Array.isArray(sc.x) ? sc.x : sc.x != null ? [sc.x] : [0.4];
      const xs = friends.length > 1 && xs0.length < 2 ? [Math.min(xs0[0], 0.62), Math.min(0.9, Math.min(xs0[0], 0.62) + 0.26)] : xs0.slice(0, friends.length);
      const fs0 = Array.isArray(sc.facing) ? sc.facing : sc.facing != null ? [sc.facing] : [];
      const facings = friends.map((_, k) => fs0[k] ?? (friends.length > 1 ? (k === 0 ? 1 : -1) : 1));
      return {
        photo: at(sc.photo), template: sc.template, stage: sc.stage ?? [], cup: sc.cup ?? null, xs, facings,
        focus: sc.focus ?? [0.5, 0.5], zoom: sc.zoom ?? 1, sizeShare: sc.size ?? +(BASE_SIZE[format] * TPL_SIZE[sc.template]).toFixed(3), sizeGiven: sc.size != null,
        ink: sc.ink ?? "auto", fill: sc.fill ?? "auto", gags: sc.gags ?? null, notes: sc.notes ?? "pop", dream: sc.dream ?? "heart", bars: sc.bars ?? null,
        words: lines && { lines, font: cjk ? "zh" : ({ pen: "pen", scrawl: "scrawl", round: "round" }[spec.font ?? "pen"] ?? "pen"), sizeShare: WORDS_SIZE[format] * (cjk ? 0.95 : 1), topY, botY,
          at: Array.isArray(sc.wordsAt) ? sc.wordsAt : [sc.wordsAlign === "right" ? 0.93 : sc.wordsAlign === "center" ? 0.5 : 0.07, sc.wordsAt === "bottom" ? botY : topY], align: sc.wordsAlign ?? "left", rot: sc.wordsRot ?? (i % 2 ? 2 : -3), leading: cjk ? 1.25 : 0.98 },
        wordsAuto: lines ? (sc.wordsAt ?? "auto") === "auto" : false, wordsPlaced: Array.isArray(sc.wordsAt), wordsInkGiven: sc.wordsInk ?? null,
      };
    }),
  };
  return { errors: [], spec: out };
}

export const FONT_FILES = { pen: "NanumPenScript-Latin.ttf", scrawl: "ReenieBeanie.ttf", round: "Gaegu-Bold-Latin.ttf", zh: "LongCang-GB1.ttf" };
export const moodFor = (templates) => (templates.some((t) => ["dance", "celebrate", "adventure"].includes(t)) ? "bouncy" : "dreamy");
export { dirname };
