// cut.json: check it (every problem listed at once) and fill in the defaults.
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { resolveLook } from "./looks.mjs";

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "4:5": [1080, 1350], "1:1": [1080, 1080] };
export const ENDINGS = ["front", "clipping", "stop", "loop"];
export const DESKS = ["town", "work", "love", "sport", "home"];
export const KINDS = ["banner", "head", "deck", "quote", "body", "letter", "fix", "ad", "stars", "weather", "review", "tv", "clue"];
export const READABLE = ["banner", "head", "deck", "quote"]; // set large enough to be read whole
const PHOTO = [".jpg", ".jpeg", ".png", ".webp"], AUDIO = [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".aiff", ".aif"];
// Films get passed on without their caption, so nothing here may look like a real paper's page.
const REAL = ["new york times", "ny times", "washington post", "wall street journal", "usa today", "los angeles times", "la times", "boston globe", "chicago tribune", "new york post", "daily news", "new york daily news", "san francisco chronicle", "miami herald", "the guardian", "the times", "sunday times", "the telegraph", "daily telegraph", "daily mail", "mail on sunday", "daily mirror", "daily express", "the sun", "the independent", "evening standard", "financial times", "the economist", "the observer", "the irish times", "the scotsman", "the globe and mail", "toronto star", "sydney morning herald", "the australian", "the hindu", "times of india", "hindustan times", "straits times", "south china morning post", "japan times", "le monde", "le figaro", "liberation", "der spiegel", "die zeit", "bild", "frankfurter allgemeine", "suddeutsche zeitung", "el pais", "el mundo", "corriere della sera", "la repubblica", "international herald tribune", "the onion", "associated press", "reuters", "bbc news", "cnn", "fox news", "bloomberg",
  "人民日报", "光明日报", "新华日报", "解放军报", "参考消息", "环球时报", "中国日报", "经济日报", "南方周末", "南方都市报", "新京报", "北京晚报", "北京日报", "文汇报", "解放日报", "新民晚报", "羊城晚报", "扬子晚报", "钱江晚报", "广州日报", "明报", "大公报", "苹果日报", "联合报", "中国时报", "自由时报", "新华社", "央视新闻"];
const plain = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
/** a real paper or agency named in a masthead (exact, with or without "The"), or anywhere in a line */
export function realPaper(text, masthead = false) {
  const t = plain(text), bare = (x) => x.replace(/^the /, "");
  if (masthead) return REAL.find((r) => bare(plain(r)) === bare(t) || (/[一-鿿]/.test(r) && t.includes(r))) ?? null;
  return REAL.find((r) => (/[一-鿿]/.test(r) ? t.includes(r) : r.split(" ").length > 1 && !["the sun", "the times", "the observer", "the independent", "daily news", "the australian", "the hindu"].includes(r) && ` ${t} `.includes(` ${plain(r)} `))) ?? null;
}
export const isCJK = (s) => /[㐀-鿿豈-﫿]/.test(s);
/** straight quotes become printed ones; three dots become an ellipsis */
export const curl = (s) => s.replace(/(^|[\s([{—–|‘“])"/g, "$1“").replace(/"/g, "”").replace(/(^|[\s([{—–|“])'(?=\S)/g, "$1‘").replace(/'/g, "’").replace(/\.\.\./g, "…").replace(/ -- /g, " — ").replace(/[ \t]+/g, " ").trim();
const count = (s) => s.split("{}").length - 1, words = (s) => (isCJK(s) ? [...s.replace(/[^\p{L}\p{N}]/gu, "")].length / 2 : s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length);
/** frames needed to read what is around the phrase; the phrase itself is known by then */
export const reading = (text) => Math.round(14 + 3.2 * words(text.replace("{}", " ")));
export const slugOf = (s) => plain(s).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
const longDate = (d, zh) => (zh ? `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日` : d.toLocaleDateString("en-US", { weekday: "long", year: "numeric", month: "long", day: "numeric" }));

export function check(spec, dir = ".") {
  const errors = [], warns = [], at = (p) => resolve(dir, p), bad = (m) => errors.push(m);
  if (!spec || typeof spec !== "object" || Array.isArray(spec)) return { errors: ["cut.json must hold one JSON object"], warns };
  const known = ["name", "phrase", "format", "look", "ending", "desk", "lines", "last", "neighbors", "years", "seconds", "pace", "music"]; for (const k of Object.keys(spec)) if (!known.includes(k)) bad(`"${k}" is not a setting (settings: ${known.join(", ")})`);
  const phrase = typeof spec.phrase === "string" ? curl(spec.phrase).replace(/^[“‘"']+|[”’"'.,]+$/g, "") : "", zh = isCJK(phrase), chars = [...phrase].length, parts = zh ? [phrase] : phrase.split(/\s+/).filter(Boolean);
  if (!phrase) bad('phrase is missing: the words every page shares, e.g. "she said yes"');
  else if (zh ? chars < 2 || chars > 9 : chars < 4 || chars > 26 || parts.length > 6) bad(`phrase "${phrase}" is ${zh ? `${chars} characters (2 to 9 work)` : `${parts.length} word(s), ${chars} characters (up to 6 words and 4 to 26 characters work)`}: it has to be read in a fifteenth of a second`);
  if (/[{}|]/.test(phrase)) bad("phrase can't hold { } or |");
  const format = spec.format ?? "16:9", ending = spec.ending ?? "front", desk = spec.desk ?? "town", sheet = ending === "front" || ending === "clipping";
  if (!FORMATS[format]) bad(`format "${format}" is not one of ${Object.keys(FORMATS).join(", ")}`);
  if (!ENDINGS.includes(ending)) bad(`ending "${ending}" is not one of ${ENDINGS.join(", ")}`);
  if (!DESKS.includes(desk)) bad(`desk "${desk}" is not one of ${DESKS.join(", ")}`);
  const L = resolveLook(spec.look); errors.push(...L.errors);
  if (spec.years != null && !(Array.isArray(spec.years) && spec.years.length === 2 && spec.years.every((y) => Number.isInteger(y) && y >= 1800 && y <= 2100) && spec.years[0] < spec.years[1])) bad('years must be [from, to], e.g. [1926, 2026]');
  const pace = spec.pace ?? 2; if (!Number.isInteger(pace) || pace < 2 || pace > 6) bad("pace is frames a page: 2 (about 15 pages a second) to 6. One frame a page would flicker");
  if (spec.seconds != null && !(spec.seconds >= 3 && spec.seconds <= 30)) bad("seconds must be between 3 and 30");

  // a sentence with the phrase in it exactly once
  const text = (t, n, max) => {
    if (typeof t !== "string" || !t.trim()) { bad(`${n} is empty`); return ""; }
    const s = curl(t), c = count(s); if (c !== 1) bad(`${n} needs {} exactly once, where the phrase goes: "${t}"`);
    if (c === 1 && phrase && plain(s.replace("{}", " | ")).includes(plain(phrase))) bad(`${n} also spells the phrase out; write it only as {}: "${t}"`);
    const len = [...s.replace("{}", "")].length; if (len > max) bad(`${n} has ${len} characters around the phrase (${max} at most): "${t.slice(0, 60)}…"`);
    const r = realPaper(s); if (r) bad(`${n} names a real news outlet (${r}); use an invented one`); return s;
  };
  const lines = [], raw = Array.isArray(spec.lines) ? spec.lines : [];
  if (raw.length < 24) bad(`lines: ${raw.length} given; write at least 24, better 40 to 56`); else if (raw.length > 120) bad(`lines: ${raw.length} given; 120 is the most`); else if (raw.length < 36) warns.push(`only ${raw.length} lines: some come round twice. 40 or more reads richer`);
  raw.forEach((l, i) => {
    const n = `lines[${i}]`; if (!l || typeof l !== "object") return bad(`${n} must be { "as": "head", "text": "…{}…" }`);
    for (const k of Object.keys(l)) if (!["as", "text", "hold"].includes(k)) bad(`${n}.${k} is not a setting (use as, text, hold)`);
    if (!KINDS.includes(l.as)) bad(`${n}.as "${l.as}" is not one of ${KINDS.join(", ")}`);
    const big = READABLE.includes(l.as), s = text(l.text, `${n}.text`, zh ? (big ? 30 : 60) : big ? 72 : 150);
    if (l.hold != null && typeof l.hold !== "boolean") bad(`${n}.hold is true or left out`);
    if (l.hold === true) { if (!big) bad(`${n} can't hold: "${l.as}" is small print and won't be read whole. Hold a ${READABLE.join(", ")}`); if (sheet && i === 0) bad(`${n} can't hold: the film already opens on it`); }
    lines.push({ id: i, kind: l.as, text: s, hold: l.hold === true });
  });
  const seen = new Map(); lines.forEach((l) => { const k = plain(l.text.replace("{}", "")); if (k && seen.has(k)) bad(`lines[${l.id}] repeats lines[${seen.get(k)}]`); seen.set(k, l.id); });
  if (lines.length >= 24) {
    const by = {}; for (const l of lines) by[l.kind] = (by[l.kind] ?? 0) + 1; const kinds = Object.keys(by), top = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
    if (kinds.length < 6) bad(`lines use ${kinds.length} kinds of page (${kinds.join(", ")}); use at least 6 so the pages don't look alike`);
    if (top[1] / lines.length > 0.34) bad(`${top[1]} of ${lines.length} lines are "${top[0]}"; keep any kind under a third`);
    const holds = lines.filter((l) => l.hold);
    if (!sheet && holds.length) warns.push(`"hold" does nothing with the ${ending} ending, which never pauses`);
    if (sheet) { if (holds.length > 4) bad(`${holds.length} lines hold; 2 or 3 is right, 4 the most`); if (!holds.length) warns.push('no line holds: give 2 or 3 of the best headlines "hold": true so people can read them');
      for (const [a, b] of holds.slice(1).map((h, i) => [holds[i], h])) if (b.id - a.id < 5) bad(`lines[${a.id}] and lines[${b.id}] hold too close together; leave 5 or more lines between them`);
      if (holds.length && holds.at(-1).id > lines.length - 8) bad(`lines[${holds.at(-1).id}] holds too near the end; the film slows down over the last 6 lines by itself`); }
    const starts = {}; for (const l of lines) { const s = l.text.replace(/^[“‘]/, "").slice(0, 2) === "{}" ? "start" : "other"; starts[s] = (starts[s] ?? 0) + 1; } if ((starts.start ?? 0) / lines.length > 0.45) warns.push("many lines start with the phrase; put it in the middle and at the end more often");
  }
  // the page the film rests on
  const last = spec.last ?? null; let L2 = null;
  if (ending === "loop") { if (last) warns.push('"last" does nothing with the loop ending'); }
  else if (!last || typeof last !== "object") bad(`last is missing: the page the film ends on, { "headline": "‘{}’|says everyone" }`);
  else {
    for (const k of Object.keys(last)) if (!["headline", "deck", "name", "date", "photo", "caption"].includes(k)) bad(`last.${k} is not a setting (use headline, deck, name, date, photo, caption)`);
    const h = text(last.headline, "last.headline", zh ? 24 : 64), rows = h.split("|"); if (rows.length > 3) bad("last.headline has more than 3 lines");
    const row = rows.find((r) => r.includes("{}")) ?? "", beside = words(row.replace("{}", " ")); if (h && beside > 0) warns.push(`last.headline: the phrase shares its line with other words. Put it on its own line with | so it stays centred: "${h}"`);
    if (last.name) { const r = realPaper(last.name, true); if (r) bad(`last.name "${last.name}" is a real newspaper. Invent one`); if ([...last.name].length > 30) bad("last.name is too long for a masthead (30 characters at most)"); }
    if (last.photo) { if (ending === "stop") warns.push("the stop ending shows no photo"); if (!existsSync(at(last.photo))) bad(`last.photo not found: ${last.photo}`); else if (!PHOTO.includes(extname(last.photo).toLowerCase())) bad("last.photo must be JPG, PNG or WebP (convert HEIC first)"); }
    if (last.caption && !last.photo) warns.push("last.caption needs a photo");
    L2 = { headline: h, deck: last.deck ? curl(last.deck) : null, name: last.name ? curl(last.name) : null, date: last.date ?? longDate(new Date(), zh), photo: last.photo && ending !== "stop" ? at(last.photo) : null, caption: last.caption ? curl(last.caption) : null };
  }
  const neighbors = spec.neighbors ?? []; if (!Array.isArray(neighbors) || neighbors.some((x) => typeof x !== "string" || !x.trim())) bad("neighbors must be a list of short headlines"); else neighbors.forEach((x, i) => { if ([...x].length > 70) bad(`neighbors[${i}] is longer than 70 characters`); const r = realPaper(x); if (r) bad(`neighbors[${i}] names a real news outlet (${r})`); });
  const music = spec.music ?? null; if (music) { if (typeof music !== "object" || !music.file) bad('music must be { "file": "song.m4a" }'); else if (!existsSync(at(music.file))) bad(`music.file not found: ${music.file}`); else if (!AUDIO.includes(extname(music.file).toLowerCase())) bad(`music.file must be audio (${AUDIO.join(" ")})`); if (music.start != null && !(music.start >= 0)) bad("music.start is a time in seconds"); }
  if (errors.length) return { errors, warns };
  const [W, H] = FORMATS[format];
  return { errors, warns, S: { name: slugOf(spec.name ?? phrase) || "newspaper-cut", phrase, words: parts, zh, format, W, H, ending, sheet, desk: zh ? "zh" : desk, look: L.look, years: spec.years ?? null, seconds: spec.seconds ?? null, pace, lines, last: L2, neighbors: neighbors.map(curl), music: music ? { file: at(music.file), start: music.start ?? null } : null } };
}
