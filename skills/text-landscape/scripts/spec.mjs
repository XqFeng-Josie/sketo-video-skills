// landscape.json: check it (every problem listed at once) and fill in the defaults.
import { existsSync } from "node:fs";
import { resolve, extname } from "node:path";
import { LOOKS, TEXTURES, MEDIA, customLook } from "./looks.mjs";

export const FORMATS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080] };
export const TEMPLATES = ["carry", "letgo", "bridge"];
export const FRIENDS = ["scout", "poppy", "bun", "pip", "mochi"];
export const DEFAULT_FRIEND = { carry: "scout", letgo: "poppy", bridge: "bun" };
export const INKS = ["underline", "circle", "none"];
const AUDIO = [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".aiff", ".aif"];
export const isCJK = (s) => /[㐀-鿿豈-﫿]/.test(s);
const words = (s) => s.trim().split(/\s+/).filter(Boolean);
const hex = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);

/** the strongest short sentence, when the user gave none: the shortest of 3-8 words (4-12 字), last one wins ties */
export function pickKeep(text, zh) {
  const sents = zh ? text.split(/(?<=[。！？])/).map((s) => s.trim()).filter(Boolean) : text.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter(Boolean);
  const ok = sents.filter((s) => (zh ? [...s].length >= 4 && [...s].length <= 12 : words(s).length >= 3 && words(s).length <= 8));
  return (ok.length ? ok : sents).reduce((m, s) => (!m || [...s].length <= [...m].length ? s : m), null);
}

export function check(raw, baseDir = ".") {
  const e = [], at = (p) => resolve(baseDir, p);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["the spec is not a JSON object"] };
  const template = raw.template ?? "carry";
  if (!TEMPLATES.includes(template)) e.push(`template "${template}" is not one of ${TEMPLATES.join(", ")}`);
  const text = typeof raw.text === "string" ? raw.text.replace(/\s+/g, " ").trim() : "";
  if (!text) e.push("text: give the user's own words");
  const zh = isCJK(text), lang = raw.lang ?? (zh ? "zh" : "en");
  if (!["en", "zh"].includes(lang)) e.push(`lang "${lang}" must be "en" or "zh" (other Latin-script text works as "en")`);
  const setting = raw.setting ?? (lang === "zh" && template === "bridge" ? "vertical" : "horizontal");
  if (!["horizontal", "vertical"].includes(setting)) e.push(`setting "${setting}" must be "horizontal" or "vertical"`);
  if (setting === "vertical" && lang !== "zh") e.push("setting \"vertical\" (竖排) is for Chinese text");
  if (setting === "vertical" && template !== "bridge") e.push(`竖排 is built for the bridge template; carry and letgo set Chinese 横排 (setting "horizontal")`);
  // amounts of text each landform needs (set once, the type sized to fill the page)
  const n = zh ? [...text.replace(/\s/g, "")].length : words(text).length;
  const lim = { carry: zh ? [80, 600] : [45, 320], letgo: zh ? [60, 600] : [35, 300], bridge: zh ? [50, 260] : [35, 260] }[template] || [1, 1e9];
  if (text && (n < lim[0] || n > lim[1])) e.push(`text is ${n} ${zh ? "字" : "words"}; ${template} needs ${lim[0]}–${lim[1]} (the text is set once and fills the page)`);
  let keep = typeof raw.keep === "string" ? raw.keep.replace(/\s+/g, " ").trim() : null;
  if (raw.keep != null && !keep) e.push("keep must be a sentence (a string)");
  if (!keep && text) keep = pickKeep(text, zh);
  const kn = keep ? (zh ? [...keep].length : keep.length) : 0, kw = keep ? words(keep).length : 0;
  const kmax = { carry: zh ? 12 : 38, letgo: zh ? 8 : 26, bridge: zh ? 12 : 34 }[template] ?? 40;
  if (keep && kn > kmax) e.push(`keep "${keep}" is ${kn} ${zh ? "字" : "characters"}; ${template} takes up to ${kmax}${template === "letgo" ? " (it is set large as a ledge)" : ""}`);
  if (keep && zh && kn < 3) e.push("keep: give at least 3 字");
  if (keep && !zh && kw < 2 && template !== "letgo") e.push("keep: give a sentence of at least 2 words");
  let key = typeof raw.key === "string" ? raw.key.trim() : null;
  if (template === "carry" && keep) {
    if (!key) { const ws = zh ? null : words(keep).map((w) => w.replace(/[^\p{L}\p{N}'’-]/gu, "")).filter(Boolean); key = zh ? [...keep.replace(/[，。！？、；：]$/u, "")].slice(-1)[0] : ws.sort((a, b) => b.length - a.length)[0]; }
    if (key && !keep.includes(key)) e.push(`key "${key}" must be part of keep "${keep}" (carry: the key word fell out of the kept sentence)`);
    if (key && (zh ? [...key].length > 4 : key.length > 14 || /\s/.test(key))) e.push(`key "${key}" is too long; carry lifts one word (${zh ? "1–4 字" : "up to 14 letters"})`);
  }
  if (template === "letgo") {
    if (!key) e.push("key: letgo needs the heavy word the friend pushes off the edge (a word from the text, e.g. \"worry\" or \"担心\")");
    else if (zh ? [...key].length > 4 : key.length > 14 || /\s/.test(key)) e.push(`key "${key}" is too long (${zh ? "1–4 字" : "one word, up to 14 letters"})`);
  }
  if (template === "bridge" && key) e.push("key: bridge has no key word (the kept sentence is the bridge)");
  const format = raw.format ?? "9:16";
  if (!FORMATS[format]) e.push(`format "${format}" is not one of ${Object.keys(FORMATS).join(", ")}`);
  const friend = raw.friend ?? DEFAULT_FRIEND[template] ?? "scout";
  if (!FRIENDS.includes(friend)) e.push(`friend "${friend}" is not one of ${FRIENDS.join(", ")}`);
  const defLook = template === "letgo" ? "slate" : template === "bridge" ? (lang === "zh" ? "ricepaper" : "limestone") : lang === "zh" ? "ricepaper" : "book";
  const lookName = raw.look ?? defLook;
  let look = null;
  if (lookName === "custom") {
    const c = raw.colors || {};
    if (!hex(c.ground) || !hex(c.ink)) e.push("look \"custom\" needs colors.ground and colors.ink as #rrggbb");
    for (const k of ["accent", "soft", "friendInk"]) if (c[k] != null && !hex(c[k])) e.push(`colors.${k} must be #rrggbb`);
    if (c.texture != null && !TEXTURES.includes(c.texture)) e.push(`colors.texture must be one of ${TEXTURES.join(", ")}`);
    if (c.medium != null && !MEDIA.includes(c.medium)) e.push(`colors.medium must be one of ${MEDIA.join(", ")}`);
    if (hex(c.ground) && hex(c.ink)) look = customLook(c);
  } else if (!LOOKS[lookName]) e.push(`look "${lookName}" is not one of ${Object.keys(LOOKS).join(", ")}, custom`);
  else look = { ...LOOKS[lookName] };
  if (look && lang === "zh") look.face = "song";
  else if (look && look.face === "song") look.face = "garamond"; // rice paper with Latin text: EB Garamond
  if (look && raw.face) { if (!["garamond", "newsreader", "worksans"].includes(raw.face) || lang === "zh") e.push(`face "${raw.face}" must be garamond, newsreader or worksans (Latin text only)`); else look.face = raw.face; }
  const credit = raw.credit == null ? null : String(raw.credit).trim();
  if (credit && [...credit].length > 60) e.push("credit: keep it to 60 characters");
  const music = raw.music ?? null;
  if (music != null) {
    if (typeof music !== "object" || !music.file) e.push("music must be { \"file\": \"song.mp3\" } (a track the user has the rights to), or left out for the composed bed");
    else if (!existsSync(at(music.file))) e.push(`music.file not found: ${music.file}`);
    else if (!AUDIO.includes(extname(music.file).toLowerCase())) e.push(`music.file must be audio (${AUDIO.join(" ")})`);
    if (music?.start != null && !(typeof music.start === "number" && music.start >= 0)) e.push("music.start must be seconds (a number)");
  }
  const ink = raw.ink ?? "underline";
  if (!INKS.includes(ink)) e.push(`ink "${ink}" must be one of ${INKS.join(", ")}`);
  if (raw.seed != null && !Number.isInteger(raw.seed)) e.push("seed must be a whole number");
  if (raw.slipStep != null && !(Number.isInteger(raw.slipStep) && raw.slipStep >= 1 && raw.slipStep <= 4)) e.push("slipStep must be 1–4");
  if (e.length) return { errors: e };
  const name = String(raw.name || "landscape").replace(/[^a-z0-9一-鿿-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase() || "landscape";
  const spec = { name, template, text, keep, key: template === "bridge" ? null : key, lang, setting, format, size: FORMATS[format], friend, look: lookName, colors: raw.colors ?? null, credit, ink, seed: raw.seed ?? 7, slipStep: raw.slipStep ?? null,
    music: music ? { file: at(music.file), start: music.start ?? null } : null };
  return { errors: [], spec, look, picked: { keep: raw.keep == null, key: raw.key == null && template === "carry" } };
}
