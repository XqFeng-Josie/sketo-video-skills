// film.json -> a checked, complete spec. Every problem is listed at once, in plain words.
import { existsSync } from "node:fs"; import { resolve, basename } from "node:path";
import { LOOKS } from "./looks.mjs"; import { isHex } from "./sketo-lint/color.mjs";

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920] };
export const STORIES = ["fix", "speed", "feature", "security"];
export const SCENES = ["check", "result", "cards", "steps", "race"], CAUSES = ["sort", "copies", "steps", "flip"];
export const hasCJK = (s) => /[⺀-鿿豈-﫿＀-￯　-ヿ가-힯]/.test(s);
const len = (s) => [...s].reduce((n, c) => n + (hasCJK(c) ? 2 : 1), 0);
export const plainText = (s) => String(s).replace(/`/g, "");

// words the audience doesn't know. The film explains in everyday words; the code strip is the only code.
const JARGON = /(?<![\w`])([KMGT]iB|APIs?|regex\w*|regexp|async\w*|await|mutex|threads?|multi-?threaded|null|undefined|booleans?|refactor\w*|endpoints?|payloads?|(de)?seriali[sz]\w*|pars(e|er|ers|ed|es|ing)|callbacks?|middleware|repo(sitory)?|commits?|pull requests?|merged?|runtime|compil(e|er|ed|es|ing)|dependenc(y|ies)|stdin|stdout|stderr|JSON|YAML|HTTP|DOM|SQL|UTF-?8|unicode|integers?|arrays?|pointers?|segfault|stack ?trace|heap|garbage collect\w*|iterat\w+|initiali[sz]\w*|instantiat\w*|deprecat\w*|latency|throughput|O\(\w+\)|CLI|SDK|PRs?|CI|ENV|args?|params?|parameters?|boundary conditions?|edge cases?|race conditions?|memoi[sz]\w*|debounc\w*|escap(e|ed|ing) (characters?|sequences?))(?![\w])/;
const JARGON_ZH = /(正则|线程|序列化|回调|空指针|重构|接口|异步|中间件|参数|编译|字符串|布尔|数组|指针|仓库|合并请求|运行时|哈希|内存泄漏|边界条件|竞态|防抖|转义|渲染管线)/;
const CODEY = /(\w+\(\)|\w+::\w+|->|=>|\b[a-z]+_[a-z_]+\b|\b(?!iPhone|iPad|iOS|macOS|iCloud|iMessage|eBay|tvOS|watchOS)[a-z]+[A-Z]\w+\b)/;
export function jargon(s, skip = []) { let t = s; for (const k of skip) if (k) t = t.split(k).join(" "); const m = t.match(JARGON) ?? t.match(JARGON_ZH) ?? t.match(CODEY); return m ? m[0] : null; }

const SAY = { open: "what someone is doing", problem: "what went wrong", cause: "why", fix: "what the change does", after: "the same moment, working", end: "what it means, as a sentence that stands on its own", note: "where it applies" };

export function check(raw, dir) {
  const E = [], e = (m) => E.push(m), S = { ...raw };
  const str = (v, path, max, { need = true } = {}) => { if (v === undefined || v === null || v === "") { if (need) e(`${path} is missing`); return null; } if (typeof v !== "string") { e(`${path} must be text`); return null; } if (max && len(plainText(v)) > max) e(`${path} is too long (${len(plainText(v))} of ${max}; a Chinese character counts as 2): "${v.slice(0, 40)}…"`); return v; };
  const known = ["repo", "change", "project", "story", "look", "palette", "format", "lang", "scene", "cause", "code", "say", "hero", "heroUnit", "sources", "security", "name", "sound", "brand"];
  for (const k of Object.keys(raw)) if (!known.includes(k)) e(`"${k}" isn't a field of film.json (fields: ${known.join(", ")})`);
  S.repo = raw.repo ? resolve(dir, raw.repo) : null; if (!S.repo) e('"repo" is missing: the folder of the repository'); else if (!existsSync(S.repo)) e(`repo: ${raw.repo} doesn't exist`);
  str(raw.change, "change", 200);
  str(raw.project, "project", 36);
  if (!STORIES.includes(raw.story)) e(`story must be one of ${STORIES.join(", ")}`);
  S.look = raw.look ?? "butter"; if (!LOOKS[S.look]) e(`look must be one of ${Object.keys(LOOKS).join(", ")}`);
  if (raw.palette !== undefined) { if (typeof raw.palette !== "object" || !raw.palette) e("palette must be { accent, ground?, ink? }"); else { for (const [k, v] of Object.entries(raw.palette)) if (!["accent", "ground", "ink"].includes(k)) e(`palette.${k} isn't known (accent, ground, ink)`); else if (!isHex(v)) e(`palette.${k} must be a colour like "#2F5D6B"`); if (!raw.palette.accent) e("palette.accent is missing"); } }
  S.formats = [].concat(raw.format ?? "16:9"); for (const f of S.formats) if (!FORMATS[f]) e(`format must be "16:9" or "9:16" (or both in a list), not ${JSON.stringify(f)}`);
  const say = raw.say ?? {}; if (!raw.say) e('"say" is missing: the lines on screen');
  for (const k of Object.keys(say)) if (!SAY[k]) e(`say.${k} isn't known (${Object.keys(SAY).join(", ")})`);
  const race = raw.scene?.show === "race";
  S.say = {}; for (const k of Object.keys(SAY)) { if (k === "cause" && !raw.cause) { if (say.cause) e('say.cause has nothing to stand on: add a "cause" scene, or fold the reason into say.fix'); continue; } S.say[k] = str(say[k], `say.${k} (${SAY[k]})`, k === "note" ? 84 : k === "end" ? 56 : 58, { need: k !== "note" }); }
  S.lang = raw.lang ?? (hasCJK(Object.values(S.say).join("")) ? "zh" : "en"); if (!["en", "zh"].includes(S.lang)) e('lang must be "en" or "zh"');

  // scenes
  const list = (v, path, min, max, ml) => { if (!Array.isArray(v) || v.length < min || v.length > max) { e(`${path} must be a list of ${min} to ${max}`); return []; } v.forEach((x, i) => str(typeof x === "object" && x ? x.text ?? x.name : x, `${path}[${i}]`, ml)); return v; };
  const scene = (s, path, kinds) => {
    if (!s || !kinds.includes(s.show)) { e(`${path}.show must be one of ${kinds.join(", ")}`); return s; }
    if (s.show === "check") { str(s.input, `${path}.input`, 30); const c = list(s.checks, `${path}.checks`, 1, 4, 18); if (c.length && !c.some((x) => (x?.ok !== false) !== (x?.after !== false))) e(`${path}.checks: at least one must change. "ok": false = it fails before; "after": false = it is refused now`); }
    if (s.show === "result") { str(s.input, `${path}.input`, 60); str(s.before, `${path}.before`, 60, { need: false }); str(s.after, `${path}.after`, 60); str(s.inputLabel, `${path}.inputLabel`, 26); str(s.outputLabel, `${path}.outputLabel`, 26); if (s.before === s.after) e(`${path}: before and after are the same, so there is nothing to see`); for (const k of ["input", "before", "after"]) if (String(s[k] ?? "").split("\n").length > 3) e(`${path}.${k}: at most 3 lines`); }
    if (s.show === "cards") { const b = list(s.before, `${path}.before`, 1, 5, 12), a = list(s.after, `${path}.after`, 1, 5, 12); if (a.length < b.length) e(`${path}: after has fewer cards than before; show what is added or changed`); if (JSON.stringify(a) === JSON.stringify(b)) e(`${path}: before and after are the same, so there is nothing to see`); }
    if (s.show === "steps") { const b = list(s.before, `${path}.before`, 1, 4, 22), a = path === "scene" ? list(s.after, `${path}.after`, 1, 4, 22) : []; if (s.bad !== undefined && !(Number.isInteger(s.bad) && s.bad >= 1 && s.bad <= b.length)) e(`${path}.bad is the number of the step that goes wrong (1 to ${b.length})`); if (path === "scene" && JSON.stringify(a) === JSON.stringify(b)) e(`${path}: before and after are the same, so there is nothing to see`); }
    if (s.show === "race") {
      str(s.what, `${path}.what (the thing being worked on, e.g. "1 GB file")`, 16);
      for (const k of ["old", "new"]) if (typeof s[k] !== "number" || !(s[k] > 0)) e(`${path}.${k} must be a measured number from the change or the user`);
      if (s.new >= s.old) e(`${path}: the new number isn't smaller than the old one, so this isn't a speed-up`);
      if (!s.unit) e(`${path}.unit is missing ("s", "ms", "min", "h", or an amount such as "GB")`); else if (!TIME[s.unit] && len(s.unit) > 6) e(`${path}.unit is too long`);
      if (s.unit && /iB$/.test(s.unit)) e(`${path}.unit: write GB, MB or KB; "${s.unit}" means nothing to this audience`);
    }
    if (s.show === "sort") { if (typeof s.items !== "string" && !Array.isArray(s.items)) e(`${path}.items must be text (its characters are sorted) or a list of words`); const it = [...(s.items ?? [])]; if (typeof s.items === "string" ? it.length > 18 : it.length > 6) e(`${path}.items: at most 18 characters or 6 words`); if (Array.isArray(s.items)) it.forEach((x, i) => str(x, `${path}.items[${i}]`, 8)); const b = list(s.boxes, `${path}.boxes`, 2, 4, 16); if (b.some((x) => !x || typeof x.name !== "string" || !("takes" in x))) e(`${path}.boxes: each needs "name" and "takes" (the items it accepts)`); else { const odd = it.filter((c) => c !== " " && !b.some((x) => [...x.takes].includes(c))); if (new Set(odd).size !== 1) e(`${path}: exactly one item must fit no box; now ${odd.length ? `these don't: ${[...new Set(odd)].join(" ")}` : "every item fits"}`); } }
    if (s.show === "copies") { str(s.what, `${path}.what`, 16); }
    if (s.show === "flip") { const f = list(s.front, `${path}.front`, 2, 10, 5); const b = Array.isArray(s.back) ? s.back : [...(s.back ?? "")]; if (b.length !== f.length) e(`${path}: front has ${f.length} tiles and back has ${b.length}; they must match`); }
    return s;
  };
  S.scene = scene(raw.scene, "scene", SCENES); if (raw.cause) S.cause = scene(raw.cause, "cause", CAUSES);
  if (raw.story === "speed" && !race) e('a speed story needs scene.show "race" with two measured numbers. No numbers in the change? Ask the user for them, or tell it as a fix.');
  if (race && raw.story !== "speed") e('scene "race" belongs to story "speed"');

  // the line of code
  const c = raw.code; if (!c || typeof c.line !== "string") e('"code" is missing: { "line": the changed line, word for word, "new": the part to drop in }');
  else { S.code = { ...c, line: c.line.trim() }; const part = c.new ?? c.gone; if (c.new && c.gone) e("code: give new or gone, not both"); if (typeof part !== "string" || !part) e('code.new is missing: the part of the line that is new (or "gone" for a part that was taken out)'); else { if (!S.code.line.includes(part)) e(`code: "${part}" isn't in the line`); if (!part.trim()) e(`code: a space can't be seen on screen. Take the line as it is after the change, and as "new" the letters on both sides of the space, so the film shows the gap close (or open)`); if (part.length > 32) e(`code.${c.new ? "new" : "gone"} is ${part.length} characters; pick the 32 or fewer that matter`); } if (S.code.line.length > 200) e(`code.line is ${S.code.line.length} characters; pick a shorter changed line (up to 200)`); }

  S.hero = raw.hero === undefined ? null : str(raw.hero, "hero", 6, { need: false }); if (S.hero && hasCJK(S.hero)) e("hero is a solid piece: Latin letters, digits and symbols only (leave it out for a tick)");
  S.heroUnit = raw.heroUnit === undefined ? null : str(raw.heroUnit, "heroUnit", 14, { need: false });
  S.sound = raw.sound !== false; S.sources = raw.sources ?? {};
  // the accent colour means new, so it can't sit on what was wrong before
  const was = [raw.scene?.before, raw.cause?.before].flat().filter((x) => typeof x === "string"), is = [raw.scene?.after, raw.scene?.input, raw.code?.new, raw.code?.line].flat().filter((x) => typeof x === "string");
  for (const [k, v] of Object.entries(S.say)) for (const [, m] of (v ?? "").matchAll(/`([^`]+)`/g)) if (was.some((x) => x.includes(m)) && !is.some((x) => x.includes(m))) e(`say.${k}: "${m}" is how it was before. Backticks give the colour of what is new; take them off, or use quotation marks`);
  // plain language
  const skip = [raw.project, S.hero, raw.scene?.input, raw.scene?.before, raw.scene?.after].filter((x) => typeof x === "string" && x.length);
  const labels = []; const push = (p, v) => typeof v === "string" && labels.push([p, v]);
  for (const [k, v] of Object.entries(S.say)) push(`say.${k}`, v);
  for (const [p, s] of [["scene", raw.scene], ["cause", raw.cause]]) if (s) { for (const k of ["what", "unit", "inputLabel", "outputLabel"]) push(`${p}.${k}`, s[k]); for (const x of s.checks ?? []) push(`${p}.checks`, x.text); for (const x of s.boxes ?? []) push(`${p}.boxes`, x?.name); if (s.show === "steps") for (const x of [...(s.before ?? []), ...(s.after ?? [])]) push(`${p} step`, x); }
  for (const [p, v] of labels) { const j = jargon(plainText(v), skip), pp = plainText(v).match(/(?<![.。])[.,;:!?。，；：！？、]{2,}/)?.[0]; if (pp && !/^(\.\.\.|[!?！？]+)$/.test(pp)) e(`${p}: "${pp}" puts two punctuation marks side by side. Reword it: "Copy note 1 and get note 2."`); if (j) e(`${p}: "${j}" is a programmer's word. Say what it means to the person using the software.`); if (((v.match(/`/g) ?? []).length) % 2) e(`${p}: a backtick is missing its partner`); }
  S.name = (raw.name ?? `${raw.project ?? basename(S.repo ?? "film")}-${raw.story ?? ""}`).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "").slice(0, 60) || "film";
  return { errors: E, spec: S };
}
export const TIME = { ms: 0.001, s: 1, min: 60, h: 3600 };
