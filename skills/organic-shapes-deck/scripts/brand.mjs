// sketo-shared brand 1.0.0 sha256:c5747967475e9b1bb16077612354bb8932486c3c8e2ab010664f30926189ec85: copied from skills/_shared; edit there and re-sync
// brand.mjs, reader version 1.0.0 (semver of this reader; the file format is "sketo.brand/1").
// Finds, checks and normalises a shared brand.json so a skill can map it onto its own palette input.
//
//   const b = await loadBrand({ spec, specDir, flag });   // null when no brand applies
//   b.roles = { ground, ink, accent, accent2, supports, onAccent }, b.logo, b.fonts, b.voice, b.legal ...
//
// Lookup order: (1) --brand <path|name> or "brand" in the spec ("brand": false turns it off; a bare name
// means the user library; a skill whose spec already uses "brand" for its own block passes specKey); (2) brand.json or brand/brand.json in the spec's folder and each parent up to
// the first folder with .git, or the home folder; (3) the user library, ~/.config/sketo/brands/<name>/
// (XDG_CONFIG_HOME honoured), only when a name is given; (4) none.
// No dependencies; the only environment variable read is XDG_CONFIG_HOME.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { contrast, hexToOklch, liftTone, mixRgb, worstDelta } from "./sketo-lint/color.mjs";
import { decodePng } from "./sketo-lint/png.mjs";

export const READER_VERSION = "1.0.0";
export const SCHEMA = "sketo.brand/1";
export const ROLES = ["primary", "ground", "accent", "support"];
export const POLICIES = ["adjust-text", "exact"];
export const LICENCES = ["OFL-1.1", "Apache-2.0", "commercial", "unknown"];
export const OUTPUT_KINDS = ["ads", "print", "video", "web", "social"];
export const SUPPORT_LEVELS = ["full", "accent", "logo", "none"];
/** Paper the fallbacks mix toward when a skill doesn't name its own (flat-explainer-film's paper). */
export const DEFAULT_PAPER = "#F6F2EA";

const KNOWN = new Set(["schema", "name", "fullName", "updated", "locale", "web", "colours", "colors", "colourPolicy", "fonts", "logo", "voice", "rules", "legal", "source"]);
// brand-guidelines-book input fields: other skills ignore them without a note.
const BOOK_ONLY = new Set(["look", "palette", "format", "sections", "mission", "principles", "imagery", "applications", "place", "edition", "lockups", "$schema"]);
const HEX6 = /^#[0-9A-Fa-f]{6}$/;
const FONT_EXT = [".woff2", ".woff", ".ttf", ".otf"];
const LOGO_EXT = [".svg", ".png"];
const BARE_NAME = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

/** A brand problem. `problems` lists every issue found; `code` is the exit code the skill should use (1). */
export class BrandError extends Error {
  constructor(problems, code = 1) {
    const list = Array.isArray(problems) ? problems : [problems];
    super(list.length === 1 ? list[0] : `brand.json has ${list.length} problems:\n${list.map((p) => `  - ${p}`).join("\n")}`);
    this.problems = list;
    this.code = code;
  }
}

const str = (v) => typeof v === "string" && v.trim().length > 0;
const clean = (v) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");
const strings = (v, at, bad) => {
  if (v === undefined) return [];
  if (!Array.isArray(v) || !v.every((x) => typeof x === "string")) { bad(`${at}: a list of short texts`); return []; }
  return v.map(clean).filter(Boolean);
};
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

// ---------------------------------------------------------------- lookup

/** The user library folder: $XDG_CONFIG_HOME/sketo/brands, else ~/.config/sketo/brands. */
export function libraryDir({ home = homedir(), xdgConfigHome = process.env.XDG_CONFIG_HOME } = {}) {
  return join(xdgConfigHome && isAbsolute(xdgConfigHome) ? xdgConfigHome : join(home, ".config"), "sketo", "brands");
}

/**
 * Which brand.json applies, without reading it. Returns { path, origin } or null.
 * origin: "flag" | "spec" | "project" | "library". Throws BrandError when a named or given file is missing.
 */
export function findBrand({ spec, specDir = process.cwd(), flag, cwd = process.cwd(), specKey = "brand", home = homedir(), xdgConfigHome = process.env.XDG_CONFIG_HOME } = {}) {
  const lib = (name) => {
    const dir = libraryDir({ home, xdgConfigHome });
    const p = join(dir, name, "brand.json");
    if (existsSync(p)) return p;
    const have = existsSync(dir) ? readdirSync(dir).filter((n) => existsSync(join(dir, n, "brand.json"))) : [];
    throw new BrandError(`no brand named "${name}" in ${dir}${have.length ? ` (saved brands: ${have.join(", ")})` : " (no brands saved yet)"}`);
  };
  const file = (p, base, what) => {
    const abs = resolve(base, p);
    const f = existsSync(abs) && statSync(abs).isDirectory() ? join(abs, "brand.json") : abs;
    if (!existsSync(f)) throw new BrandError(`${what}: "${p}" not found (looked for ${f})`);
    return f;
  };
  const pick = (v, base, origin) => {
    if (v === false || v === "none") return { off: true };
    if (!str(v)) throw new BrandError(`${origin === "flag" ? "--brand" : '"brand"'}: give a path to brand.json, a saved brand's name, or false`);
    if (BARE_NAME.test(v) && !v.endsWith(".json") && !existsSync(resolve(base, v))) return { path: lib(v), origin: "library" };
    return { path: file(v, base, origin === "flag" ? "--brand" : '"brand"'), origin };
  };
  // 1. explicit: the flag beats the spec
  if (flag !== undefined && flag !== null) { const r = pick(flag, cwd, "flag"); return r.off ? null : r; }
  // An object under the key is the skill's own brand block (e.g. { name, tagline }), not a file reference.
  const ref = spec?.[specKey];
  if (ref !== undefined && ref !== null && (typeof ref !== "object" || Array.isArray(ref))) { const r = pick(ref, specDir, "spec"); return r.off ? null : r; }
  // 2. project: the spec's folder and its parents, up to the repository root or the home folder
  let dir = resolve(specDir);
  const stop = resolve(home);
  for (;;) {
    for (const rel of ["brand.json", join("brand", "brand.json")]) {
      const p = join(dir, rel);
      if (existsSync(p) && statSync(p).isFile()) return { path: p, origin: "project" };
    }
    if (dir === stop || existsSync(join(dir, ".git"))) break;
    const up = dirname(dir);
    if (up === dir) break;
    dir = up;
  }
  // 3. the user library is used only when named (above); 4. none
  return null;
}

/**
 * Find, read, check and normalise. Returns the brand or null. Throws BrandError listing every problem.
 * skill: { paper, lightOnly } tunes the fallbacks (a missing ground mixes 90% toward `paper`; a dark ground
 * on a light-only skill becomes a light ground with the brand colours as accents).
 */
export async function loadBrand({ spec, specDir, flag, cwd = process.cwd(), specKey = "brand", skill = {}, verbose = false, home, xdgConfigHome, log = (m) => console.log(m) } = {}) {
  const found = findBrand({ spec, specDir, flag, cwd, specKey, ...(home ? { home } : {}), ...(xdgConfigHome !== undefined ? { xdgConfigHome } : {}) });
  if (!found) return null;
  const bytes = readFileSync(found.path);
  let raw;
  try { raw = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")); } catch (e) { throw new BrandError(`${found.path} is not valid JSON (${e.message})`); }
  const r = readBrand(raw, dirname(found.path), skill);
  if (r.problems.length) throw new BrandError(r.problems.map((p) => `${p}`));
  const b = r.brand;
  b.source = { ...b.source, path: found.path, origin: found.origin, sha: sha256(bytes) };
  log(brandLine(b, cwd));
  if (verbose && r.unknown.length) log(`brand: ignored fields not in ${SCHEMA}: ${r.unknown.join(", ")}`);
  return b;
}

/** "brand: Larkfield (./brand.json, sketo.brand/1, sha 3f2a91)" */
export function brandLine(b, cwd = process.cwd()) {
  if (!b) return "brand: none (the skill's own palettes)";
  const rel = relative(cwd, b.source.path);
  const shown = !rel.startsWith("..") && !isAbsolute(rel) ? `.${sep}${rel}` : b.source.path;
  return `brand: ${b.name} (${shown}, ${b.schema}, sha ${b.source.sha.slice(0, 6)})`;
}

// ---------------------------------------------------------------- reading and checking

/**
 * Check and normalise a parsed brand.json. `dir` is the folder it lives in (paths are relative to it).
 * Returns { brand, problems, notes, unknown }; brand is null when there are problems.
 */
export function readBrand(raw, dir, skill = {}) {
  const problems = [], notes = [], unknown = [];
  const bad = (m) => problems.push(m);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { brand: null, problems: ["brand.json must be a JSON object"], notes, unknown };

  // ---- schema
  if (raw.schema === undefined) notes.push(`brand.json has no "schema"; read as ${SCHEMA}`);
  else if (typeof raw.schema === "string" && /^sketo\.brand\/(\d+)$/.test(raw.schema) && raw.schema !== SCHEMA) {
    const v = Number(raw.schema.split("/")[1]);
    return { brand: null, problems: [v > 1 ? "this skill reads brand.json version 1; re-export from brand-guidelines-book with --schema=1" : `schema: "${raw.schema}" is not a known version; use "${SCHEMA}"`], notes, unknown };
  } else if (raw.schema !== SCHEMA) bad(`schema: should be "${SCHEMA}"`);
  for (const k of Object.keys(raw)) if (!KNOWN.has(k) && !BOOK_ONLY.has(k)) unknown.push(k);

  const b = { schema: SCHEMA, dir, notes, fixes: [] };
  // ---- names
  if (!str(raw.name)) bad("name: the brand's name is required");
  else if (raw.name.length > 60) bad("name: keep it under 60 characters");
  b.name = clean(raw.name);
  for (const k of ["fullName", "web", "locale", "updated"]) if (raw[k] !== undefined && typeof raw[k] !== "string") bad(`${k}: should be text`);
  b.fullName = clean(raw.fullName) || b.name;
  b.web = clean(raw.web);
  b.locale = clean(raw.locale);
  if (b.locale && !/^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(b.locale)) bad(`locale: "${raw.locale}" should be a language tag like en-GB`);
  b.updated = clean(raw.updated);
  if (b.updated && !(/^\d{4}-\d{2}-\d{2}$/.test(b.updated) && !Number.isNaN(Date.parse(b.updated)))) bad(`updated: "${raw.updated}" should be a date like 2026-11-30`);

  // ---- colours
  if (raw.colours !== undefined && raw.colors !== undefined) notes.push('both "colours" and "colors" are set; "colours" is used');
  const cs = raw.colours ?? raw.colors;
  if (!Array.isArray(cs) || cs.length < 1 || cs.length > 7) bad("colours: give 1 to 7 colours, each { name, hex, role }");
  b.colours = [];
  (Array.isArray(cs) ? cs : []).forEach((c, i) => {
    const at = `colours[${i}]`;
    if (!c || typeof c !== "object" || Array.isArray(c)) return bad(`${at}: should be { "name", "hex", "role" }`);
    if (!HEX6.test(String(c.hex ?? ""))) return bad(`${at}.hex: "${c.hex ?? ""}" is not a colour like #3A2A1F`);
    if (c.role !== undefined && !ROLES.includes(c.role)) bad(`${at}.role: "${c.role}" should be one of ${ROLES.join(", ")}`);
    if (c.name !== undefined && typeof c.name !== "string") bad(`${at}.name: should be text`);
    if (c.pantone !== undefined && typeof c.pantone !== "string") bad(`${at}.pantone: should be text like "7592 C"`);
    if (c.cmyk !== undefined && !(typeof c.cmyk === "string" || (Array.isArray(c.cmyk) && c.cmyk.length === 4 && c.cmyk.every((v) => typeof v === "number" && v >= 0 && v <= 100)))) bad(`${at}.cmyk: four numbers from 0 to 100, or text`);
    b.colours.push({ name: clean(c.name) || `Colour ${i + 1}`, hex: c.hex.toUpperCase(), role: c.role, use: clean(c.use), pantone: clean(c.pantone), cmyk: c.cmyk ?? null });
  });
  const dup = b.colours.map((c) => c.hex).filter((h, i, a) => a.indexOf(h) !== i);
  if (dup.length) bad(`colours: ${[...new Set(dup)].join(", ")} appears twice`);
  for (const r of ["primary", "ground"]) if (b.colours.filter((c) => c.role === r).length > 1) bad(`colours: only one colour can have the role "${r}"`);

  // ---- policy
  b.policy = raw.colourPolicy ?? "adjust-text";
  if (!POLICIES.includes(b.policy)) bad(`colourPolicy: "${raw.colourPolicy}" should be "adjust-text" (default) or "exact"`);

  // ---- fonts
  b.fonts = {};
  if (raw.fonts !== undefined && (typeof raw.fonts !== "object" || Array.isArray(raw.fonts) || raw.fonts === null)) bad('fonts: an object like { "display": { "family", "file", "licence", "embed" } }');
  else for (const [slot, f] of Object.entries(raw.fonts ?? {})) b.fonts[slot] = readFont(f, `fonts.${slot}`, dir, bad, notes);

  // ---- logo
  b.logo = raw.logo === undefined ? null : readLogo(raw.logo, dir, bad, notes);

  // ---- voice and rules
  const V = raw.voice ?? {};
  if (typeof V !== "object" || Array.isArray(V)) bad("voice: an object with words, do, dont and avoidWords");
  b.voice = {
    words: Array.isArray(V.words) ? V.words.map((w, i) => { if (!str(w?.word)) bad(`voice.words[${i}].word is needed`); return { word: clean(w?.word), means: clean(w?.means), not: clean(w?.not) }; }) : (V.words === undefined ? [] : (bad("voice.words: a list of { word, means, not }"), [])),
    do: strings(V.do, "voice.do", bad),
    dont: strings(V.dont, "voice.dont", bad),
    avoidWords: strings(V.avoidWords, "voice.avoidWords", bad),
  };
  const R = raw.rules ?? {};
  b.rules = { do: strings(R.do, "rules.do", bad), dont: strings(R.dont, "rules.dont", bad) };

  // ---- legal
  const G = raw.legal ?? {};
  for (const k of ["copyright", "trademark", "disclaimer"]) if (G[k] !== undefined && typeof G[k] !== "string") bad(`legal.${k}: should be text`);
  b.legal = { copyright: clean(G.copyright), trademark: clean(G.trademark), disclaimer: clean(G.disclaimer), requiredOn: strings(G.requiredOn, "legal.requiredOn", bad) };
  for (const k of b.legal.requiredOn) if (!OUTPUT_KINDS.includes(k)) bad(`legal.requiredOn: "${k}" should be one of ${OUTPUT_KINDS.join(", ")}`);
  if (b.legal.requiredOn.length && !b.legal.copyright && !b.legal.trademark && !b.legal.disclaimer) bad("legal.requiredOn: lists output kinds but there is no copyright, trademark or disclaimer line to carry");

  // ---- source
  const S = raw.source ?? {};
  b.source = { schema: SCHEMA, tool: clean(S.tool), edition: clean(S.edition ?? raw.edition) };

  if (problems.length) return { brand: null, problems, notes, unknown };
  assignRoles(b.colours, notes);
  b.roles = resolveRoles(b, skill);
  return { brand: b, problems, notes, unknown };
}

function readFont(f, at, dir, bad, notes) {
  if (typeof f === "string") return { family: f, key: f, file: null, licence: "OFL-1.1", embed: true, usable: true, embedWeb: true };
  if (!f || typeof f !== "object") { bad(`${at}: { "family", "file", "licence", "embed" } or a bundled font key`); return null; }
  const family = clean(f.family ?? f.name);
  if (!family) bad(`${at}.family: the font's family name`);
  const out = { family, key: null, file: null, weight: f.weight ?? 400, licence: f.licence ?? null, embed: f.embed === true, usable: false, embedWeb: false };
  if (f.weight !== undefined && !(typeof f.weight === "number" && f.weight >= 1 && f.weight <= 1000)) bad(`${at}.weight: a number from 1 to 1000`);
  if (f.embed !== undefined && typeof f.embed !== "boolean") bad(`${at}.embed: true or false (may the font be embedded in web pages and PDFs)`);
  if (f.licence !== undefined && !LICENCES.includes(f.licence)) bad(`${at}.licence: "${f.licence}" should be one of ${LICENCES.join(", ")}`);
  if (f.file !== undefined) {
    if (!str(f.file)) { bad(`${at}.file: a path to the font file`); return out; }
    const p = resolve(dir, f.file);
    if (!FONT_EXT.includes(extname(p).toLowerCase())) bad(`${at}.file: "${f.file}" should be ${FONT_EXT.join(", ")}`);
    else if (!existsSync(p)) bad(`${at}.file: "${f.file}" not found next to brand.json`);
    out.file = p;
    if (f.licence === undefined) { out.licence = "unknown"; notes.push(`${at}: no licence given, so it is treated as "unknown"`); }
    out.usable = out.licence !== "unknown";
    out.embedWeb = out.usable && (out.licence === "OFL-1.1" || out.licence === "Apache-2.0" || out.embed);
    if (!out.usable) notes.push(`${family || at}: the licence is unknown, so skills use their own type instead`);
  } else if (str(f.key) || (family && /^[a-z0-9-]+$/.test(family))) {
    out.key = clean(f.key) || family;
    out.licence = "OFL-1.1"; out.usable = true; out.embedWeb = true;
  } else notes.push(`${family || at}: no font file, so skills use their own type instead`);
  return out;
}

function readLogo(L, dir, bad, notes) {
  if (!L || typeof L !== "object" || Array.isArray(L)) { bad('logo: { "primary": "logo/primary.svg", "onDark"?, "mark"?, "minSize"?, "clearSpace"? }'); return null; }
  const out = { primary: null, onDark: null, mark: null, alt: clean(L.alt), clearSpace: L.clearSpace ?? "auto", minSize: null, wordmark: null, kind: null, isFlat: null, colours: [], width: null, height: null };
  const file = (rel, at) => {
    if (!str(rel)) { bad(`${at}: a path to an SVG or PNG`); return null; }
    const p = resolve(dir, rel);
    if (!LOGO_EXT.includes(extname(p).toLowerCase())) { bad(`${at}: "${rel}" should be an SVG (preferred) or a PNG`); return null; }
    if (!existsSync(p)) { bad(`${at}: "${rel}" not found next to brand.json`); return null; }
    return p;
  };
  const primary = L.primary ?? L.file; // brand-guidelines-book input calls it "file"
  if (primary !== undefined) out.primary = file(primary, "logo.primary");
  if (L.onDark !== undefined) out.onDark = file(L.onDark, "logo.onDark");
  if (L.mark !== undefined) out.mark = file(L.mark, "logo.mark");
  if (L.wordmark) out.wordmark = { text: clean(L.wordmark.text), font: clean(L.wordmark.font) };
  if (primary === undefined && !L.wordmark) bad('logo.primary: the main logo file (SVG preferred, PNG accepted)');
  const cs = L.clearSpace;
  if (cs !== undefined && !(["auto", "cap-height", "quarter"].includes(cs) || (typeof cs === "object" && cs && ((typeof cs.units === "number" && cs.units > 0) || (typeof cs.share === "number" && cs.share > 0 && cs.share < 1))))) bad('logo.clearSpace: "auto", "cap-height", "quarter", { "units": n } or { "share": 0.25 }');
  if (L.minSize !== undefined) {
    const m = L.minSize;
    if (!m || typeof m !== "object" || !((typeof m.px === "number" && m.px > 0) || (typeof m.mm === "number" && m.mm > 0))) bad('logo.minSize: give a positive "px" (pixels on screen) and/or "mm" (print), e.g. { "px": 96, "mm": 25 }');
    else out.minSize = { px: m.px ?? null, mm: m.mm ?? null };
  }
  if (out.primary) Object.assign(out, analyseLogo(out.primary));
  if (out.kind === "png") notes.push("The logo is a bitmap (PNG); an SVG gives sharper output. Skills that need vector place the PNG no smaller than its minimum size.");
  return out;
}

/** Colours, flatness and size of a logo file (SVG or PNG). */
export function analyseLogo(path) {
  const ext = extname(path).toLowerCase();
  if (ext === ".svg") {
    const s = readFileSync(path, "utf8");
    const colours = new Set();
    for (const m of s.matchAll(/(?:fill|stroke|stop-color|color)\s*[:=]\s*["']?\s*(#[0-9a-fA-F]{3,6})\b/g)) {
      let h = m[1].toUpperCase();
      if (h.length === 4) h = "#" + [...h.slice(1)].map((c) => c + c).join("");
      if (h.length === 7) colours.add(h);
    }
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(s);
    const w = /<svg[^>]*\swidth\s*=\s*["']([\d.]+)/.exec(s), h = /<svg[^>]*\sheight\s*=\s*["']([\d.]+)/.exec(s);
    const gradient = /<(?:linearGradient|radialGradient|meshgradient)\b/i.test(s), raster = /<image\b/i.test(s), filter = /<filter\b/i.test(s);
    return { kind: "svg", colours: [...colours], isFlat: !gradient && !raster && !filter && colours.size <= 4, width: vb ? +vb[1] : w ? +w[1] : null, height: vb ? +vb[2] : h ? +h[1] : null };
  }
  const img = decodePng(path);
  const counts = new Map();
  let solid = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 128) continue;
    solid++;
    const k = ((img.data[i] >> 4) << 8) | ((img.data[i + 1] >> 4) << 4) | (img.data[i + 2] >> 4);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const cover4 = solid ? top.reduce((s, [, n]) => s + n, 0) / solid : 0;
  const hex = (k) => "#" + [(k >> 8) & 15, (k >> 4) & 15, k & 15].map((v) => (v * 17).toString(16).padStart(2, "0")).join("").toUpperCase();
  return { kind: "png", colours: top.map(([k]) => hex(k)), isFlat: solid > 0 && cover4 >= 0.85, coverage: solid / (img.width * img.height), width: img.width, height: img.height };
}

// ---------------------------------------------------------------- roles

/**
 * Fill missing roles. One colour, or colours neither light nor dark, become accents. A colour becomes
 * the ground only if it is light enough to be paper (OKLCH L >= 0.8) and the primary only if it is dark
 * enough for text (L <= 0.45); otherwise the fallbacks in resolveRoles apply.
 */
export function assignRoles(colours, notes = []) {
  const L = (h) => hexToOklch(h)[0], C = (h) => hexToOklch(h)[1];
  const free = () => colours.filter((c) => !c.role);
  const has = (r) => colours.some((c) => c.role === r);
  if (!has("ground")) { const c = free().filter((x) => L(x.hex) >= 0.8).sort((a, b) => L(b.hex) - L(a.hex))[0]; if (c) { c.role = "ground"; notes.push(`${c.name} is used as the ground (lightest colour).`); } }
  if (!has("primary")) { const c = free().filter((x) => L(x.hex) <= 0.45).sort((a, b) => L(a.hex) - L(b.hex))[0]; if (c) { c.role = "primary"; notes.push(`${c.name} is used as the primary (darkest colour).`); } }
  if (!has("accent") && free().length) free().sort((a, b) => C(b.hex) - C(a.hex))[0].role = "accent";
  for (const c of free()) c.role = "support";
  return colours;
}

/** The normalised roles every skill maps from: { ground, ink, accent, accent2, supports, onAccent }. */
export function resolveRoles(b, { paper = DEFAULT_PAPER, lightOnly = false } = {}) {
  const by = (r) => b.colours.filter((c) => c.role === r);
  const name = (hex) => b.colours.find((c) => c.hex === hex)?.name ?? hex;
  let ground = by("ground")[0]?.hex ?? null;
  const accents = by("accent").map((c) => c.hex), supports = by("support").map((c) => c.hex);
  let accent = accents[0] ?? supports[0] ?? by("primary")[0]?.hex ?? null;
  let accent2 = accents[1] ?? supports.find((h) => h !== accent) ?? null;
  if (ground && lightOnly && hexToOklch(ground)[0] < 0.6) {
    b.notes.push(`${name(ground)} ${ground} is a dark ground; this skill uses light grounds only, so a light paper is used and ${name(ground)} becomes an accent colour.`);
    accent2 = accent2 ?? ground;
    ground = null;
  }
  if (!ground) {
    ground = mixRgb(accent ?? "#888888", paper, 0.9);
    if (!b.notes.some((n) => n.includes("light paper is used"))) b.notes.push(`No ground colour was given; a paper mixed from ${accent ? name(accent) : "grey"} is used (${ground}).`);
  }
  let ink = by("primary")[0]?.hex ?? null;
  if (!ink) {
    ink = mixRgb(accent ?? "#333333", "#101418", 0.82);
    b.notes.push(`No primary (text) colour was given; a dark ink mixed from ${accent ? name(accent) : "grey"} is used (${ink}).`);
  }
  ink = textTone(b, ink, ground, { min: 4.5, name: name(ink), use: "body text", groundName: name(ground) });
  if (!accent) accent = ink;
  const pick = [ground, ink, "#FFFFFF", "#111111"].map((c) => ({ c, k: contrast(c, accent) }));
  const onAccent = (pick.find((p) => p.k >= 4.5 && (p.c === ground || p.c === ink)) ?? pick.sort((a, z) => z.k - a.k)[0]).c;
  if (accent && supports[0] && supports[0] !== accent && worstDelta(accent, supports[0]) < 8) b.notes.push(`${name(accent)} and ${name(supports[0])} are hard to tell apart for some colour-blind viewers; don't let colour alone carry meaning between them.`);
  return { ground, ink, accent, accent2, supports, onAccent, primary: by("primary")[0]?.hex ?? null };
}

// ---------------------------------------------------------------- contrast policy

/** OKLCH lightness 0-1 of a hex colour, for brand maps that choose between roles. */
export const lightness = (hex) => hexToOklch(hex)[0];

/** Contrast a text role needs: 7 for long reading, 3 for large text (>= 3% of the short side), else 4.5. */
export function contrastNeed({ size, W, H, longRead = false } = {}) {
  if (longRead) return 7;
  return size != null && W && H && size >= 0.03 * Math.min(W, H) ? 3 : 4.5;
}

/**
 * A text tone that passes `min`:1 on `bg`. With colourPolicy "adjust-text" the tone moves in OKLCH lightness
 * at the same hue and the move is recorded in b.fixes; with "exact" a BrandError (exit 1) names the pair.
 * Fills, fields, the logo and large accents should use brand hexes directly, not this.
 */
export function textTone(b, fg, bg, { min = 4.5, name, use = "small text", groundName } = {}) {
  const k = contrast(fg, bg);
  if (k >= min) return fg.toUpperCase();
  const nm = name ?? b?.colours?.find((c) => c.hex === fg.toUpperCase())?.name ?? fg;
  const gn = groundName ?? b?.colours?.find((c) => c.hex === bg.toUpperCase())?.name ?? bg;
  if (b?.policy === "exact") throw new BrandError(`${nm} ${fg} on ${gn} ${bg} is ${k.toFixed(2)}:1, but ${use} needs ${min}:1. colourPolicy is "exact", so nothing is adjusted: choose another pair or set colourPolicy to "adjust-text".`);
  const t = liftTone(fg, bg, min);
  const fix = `${nm} ${fg.toUpperCase()} used as ${t.hex} for ${use} on ${gn} (${t.ratio.toFixed(1)}:1)`;
  if (b && !b.fixes.includes(fix)) b.fixes.push(fix);
  return t.hex;
}

// ---------------------------------------------------------------- fallbacks a skill asks for

/** The brand font for a slot, or null with a note when the skill should use its own type. output: raster|video|web|pdf. */
export function fontFor(b, slot, { output = "raster" } = {}) {
  const f = b?.fonts?.[slot];
  if (!f) return null;
  if (!f.usable) return null;
  if ((output === "web" || output === "pdf") && f.file && !f.embedWeb) {
    const n = `${f.family} may not be embedded in ${output === "web" ? "web pages" : "PDFs"} (licence ${f.licence}, embed false); the skill's own type is used there.`;
    if (!b.notes.includes(n)) b.notes.push(n);
    return null;
  }
  return f;
}

/** Which logo file to place: { file, kind, minPx, note }. needVector: the skill draws or morphs the logo as a vector. */
export function logoFor(b, { onDark = false, mark = false, needVector = false } = {}) {
  const L = b?.logo;
  if (!L) return null;
  const file = (mark && L.mark) || (onDark && L.onDark) || L.primary;
  if (!file) return null;
  const kind = extname(file).toLowerCase() === ".svg" ? "svg" : "png";
  const minPx = L.minSize?.px ?? null;
  const note = needVector && kind !== "svg" ? `The logo is a PNG; it is placed as an image no smaller than ${minPx ?? "its own"} px instead of drawn as a vector.` : null;
  return { file, kind, minPx, note };
}

/**
 * Merge what fromBrand(b) returned under the user's spec. Spec fields beat brand.json field by field:
 * an explicit "palette": "sage" keeps the skill's palette while the logo and legal lines still come from
 * the brand. Plain objects merge key by key; anything else the spec sets wins whole.
 */
export function withBrand(spec, mapped) {
  const plain = (v) => v && typeof v === "object" && !Array.isArray(v);
  const out = { ...(mapped ?? {}) };
  for (const [k, v] of Object.entries(spec ?? {})) {
    if (v === undefined) continue;
    out[k] = plain(v) && plain(out[k]) ? withBrand(v, out[k]) : v;
  }
  return out;
}

/** Check a skill's scripts/brand-map.mjs module: BRAND_SUPPORT and fromBrand. Returns problems. */
export function checkBrandMap(mod) {
  const out = [];
  if (!SUPPORT_LEVELS.includes(mod?.BRAND_SUPPORT)) out.push(`BRAND_SUPPORT must be one of ${SUPPORT_LEVELS.join(", ")}`);
  if (mod?.BRAND_SUPPORT !== "none" && typeof mod?.fromBrand !== "function") out.push("fromBrand(b) must be exported unless BRAND_SUPPORT is \"none\"");
  return out;
}
