// montage.json: read it and check it. validate() never throws.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { FORMATS, SHAPES } from "./geometry.mjs";
import { PALETTES, ROLES } from "./palettes.mjs";
import { STYLES, FONTS, LAYOUTS, LAYOUT_SLOTS } from "./styles.mjs";

export const DEFAULTS = {
  formats: ["16:9", "9:16"],
  frame: "arc",
  palette: "chalk",
  style: "editorial",
  rhythm: "auto",
  fill: "library",
  sfx: "auto",
  layouts: "auto",
};

export const RHYTHMS = ["build", "steady", "two-part", "auto"];
export const BEDS = ["soft", "walk", "pulse", "drive"];
export const LENGTH_MAX = 60; // hard maximum, seconds
export const LENGTH_SOFT = [10, 30];

const HEX = /^#[0-9a-f]{6}$/i;
const LIBRARY_JSON = resolve(import.meta.dirname, "../assets/library.json");
let libraryIds = null;
/** Motif ids in assets/library.json (read once). */
export function libraryMotifs() {
  libraryIds ??= JSON.parse(readFileSync(LIBRARY_JSON, "utf8")).map((m) => m.id);
  return libraryIds;
}

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** The library ids closest to `id` by spelling, nearest first. */
export function nearestMotifs(id, n = 3) {
  return libraryMotifs().map((m) => [m, editDistance(id, m)]).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])).slice(0, n).map((x) => x[0]);
}
const LATIN_BAD = /[\p{L}\p{M}]/u;
const isObj = (v) => v && typeof v === "object" && !Array.isArray(v);
const isNum = (v) => typeof v === "number" && Number.isFinite(v);

// A word is Latin if every letter is in a Latin script; digits, punctuation and spaces are fine.
function nonLatin(str) {
  for (const ch of str) if (LATIN_BAD.test(ch) && !/\p{Script=Latin}|\p{M}/u.test(ch)) return ch;
  return null;
}

export class MontageError extends Error {
  constructor(message, code = 1) {
    super(message);
    this.name = "MontageError";
    this.code = code;
  }
}

export function readMontage(file) {
  const path = resolve(file);
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch {
    throw new MontageError(`Cannot read ${path}: no such file. Check the path to montage.json.`);
  }
  let json;
  try {
    json = JSON.parse(text);
  } catch (e) {
    throw new MontageError(`${path} is not valid JSON: ${e.message}`);
  }
  const spec = { ...DEFAULTS, ...json };
  if (spec.title === undefined && typeof spec.topic === "string") spec.title = spec.topic; // the title defaults to the topic
  return { spec, dir: dirname(path), raw: json };
}

export function validate(input) {
  const errors = [];
  const warnings = [];
  if (!isObj(input)) return { errors: ["montage.json must be a JSON object"], warnings };
  const s = { ...DEFAULTS, ...input };

  if (input.topic !== undefined && typeof input.topic !== "string") errors.push("topic must be a string");

  if (!Array.isArray(s.formats) || !s.formats.length || s.formats.some((f) => !FORMATS[f])) {
    errors.push(`formats must be a non-empty list of ${Object.keys(FORMATS).join(", ")}`);
  }
  if (!SHAPES.includes(s.frame)) errors.push(`frame must be one of ${SHAPES.join(", ")}`);

  if (typeof s.palette === "string") {
    if (!PALETTES[s.palette]) errors.push(`palette "${s.palette}" is not one of ${Object.keys(PALETTES).join(", ")}`);
  } else if (isObj(s.palette)) {
    const keys = Object.keys(s.palette);
    const bad = ROLES.filter((r) => !HEX.test(s.palette[r] ?? ""));
    if (bad.length || keys.length !== ROLES.length) {
      errors.push(`palette object needs exactly ${ROLES.join(", ")} as #rrggbb hex (problem: ${bad.length ? bad.join(", ") : "extra roles"})`);
    }
  } else errors.push("palette must be a name or an object with 5 hex roles");

  const checkText = (label, v) => {
    if (typeof v !== "string" || !v.trim()) return errors.push(`${label} must be non-empty text`);
    const bad = nonLatin(v);
    if (bad) errors.push(`${label} "${v}" has "${bad}", which is not Latin script; v1 sets Latin words only`);
  };
  if (isObj(input.font)) {
    // A brand font: { family, file }, set by brand.json or typed by hand.
    if (typeof input.font.family !== "string" || !input.font.family.trim() || typeof input.font.file !== "string" || !input.font.file) errors.push("font as an object needs family and file");
  } else if (input.font !== undefined && !FONTS[input.font]) errors.push(`font "${input.font}" is not one of ${Object.keys(FONTS).join(", ")}`);
  if (!STYLES[s.style]) errors.push(`style "${s.style}" is not one of ${Object.keys(STYLES).join(", ")}`);
  if (input.title !== undefined) checkText("title", input.title);
  if (input.cta !== undefined) checkText("cta", input.cta);
  if (s.layouts !== "auto" && s.layouts !== undefined) {
    if (!isObj(s.layouts)) errors.push('layouts must be "auto" or an object of title, body, flash, end');
    else {
      for (const [k, v] of Object.entries(s.layouts)) {
        if (!LAYOUT_SLOTS.includes(k)) errors.push(`layouts.${k} is not a section; use ${LAYOUT_SLOTS.join(", ")}`);
        else if (!LAYOUTS.includes(v)) errors.push(`layouts.${k} "${v}" is not one of ${LAYOUTS.join(", ")}`);
        else if (v === "word" && !["title", "end"].includes(k)) errors.push(`layouts.${k} "word" is for the title and the end only (a word cut out of the picture); use full, line, porthole or split for the ${k}`);
      }
    }
  }
  if (!RHYTHMS.includes(s.rhythm)) errors.push(`rhythm must be one of ${RHYTHMS.join(", ")}`);
  if (!["library", "none"].includes(s.fill)) errors.push('fill must be "library" or "none"');

  if (input.audio !== undefined) {
    const a = input.audio;
    if (!isObj(a)) errors.push("audio must be {song} or {bed}");
    else {
      const n = ["song", "bed"].filter((k) => a[k] !== undefined).length;
      if (n !== 1 || Object.keys(a).length !== 1) errors.push("audio needs exactly one of song or bed");
      else if (a.song !== undefined && typeof a.song !== "string") errors.push("audio.song must be a file path");
      else if (a.bed !== undefined && !BEDS.includes(a.bed)) errors.push(`audio.bed must be one of ${BEDS.join(", ")}`);
    }
  }
  if (input.sfx !== undefined && !["auto", "on", "off", true, false].includes(input.sfx)) errors.push("sfx must be auto, on or off");

  if (input.length !== undefined) {
    if (!isNum(input.length) || input.length <= 0) errors.push("length must be a positive number of seconds");
    else if (input.length > LENGTH_MAX) errors.push(`length ${input.length} is over the ${LENGTH_MAX} s maximum`);
    else if (input.length < LENGTH_SOFT[0] || input.length > LENGTH_SOFT[1]) {
      warnings.push(`length ${input.length} s is outside the usual ${LENGTH_SOFT[0]}-${LENGTH_SOFT[1]} s`);
    }
  }

  if (input.words !== undefined) {
    if (!Array.isArray(input.words)) errors.push("words must be a list of phrases");
    else input.words.forEach((w, i) => checkText(`words[${i}]`, w));
  }
  if (input.endLine !== undefined) checkText("endLine", input.endLine);
  if (input.logo !== undefined && typeof input.logo !== "string") errors.push("logo must be a file path");
  if (input.brand !== undefined && typeof input.brand !== "string" && input.brand !== false) errors.push("brand must be a file path, a brand name, or false");

  if (!Array.isArray(input.shots) || !input.shots.length) errors.push("shots must be a non-empty list");
  else {
    input.shots.forEach((sh, i) => {
      const at = `shots[${i}]`;
      if (!isObj(sh)) return errors.push(`${at} must be an object`);
      const srcs = ["photo", "clip", "motif"].filter((k) => sh[k] !== undefined);
      if (srcs.length !== 1) errors.push(`${at} needs exactly one of photo, clip or motif (has ${srcs.length})`);
      for (const k of srcs) if (typeof sh[k] !== "string" || !sh[k]) errors.push(`${at}.${k} must be a non-empty string`);
      if (typeof sh.motif === "string" && sh.motif && !libraryMotifs().includes(sh.motif)) {
        errors.push(`${at}.motif "${sh.motif}" is not in the library (assets/library.json). Nearest: ${nearestMotifs(sh.motif).join(", ")}.`);
      }
      if (sh.focus !== undefined && !(Array.isArray(sh.focus) && sh.focus.length === 2 && sh.focus.every((v) => isNum(v) && v >= 0 && v <= 1))) {
        errors.push(`${at}.focus must be [x, y] with both between 0 and 1`);
      }
      if (sh.zoom !== undefined && !(isNum(sh.zoom) && sh.zoom >= 1 && sh.zoom <= 4)) errors.push(`${at}.zoom must be a number from 1 to 4`);
      if (sh.in !== undefined && !(isNum(sh.in) && sh.in >= 0)) errors.push(`${at}.in must be seconds, 0 or more`);
      if (sh.in !== undefined && sh.clip === undefined) errors.push(`${at}.in only applies to a clip`);
      if (sh.hold !== undefined && typeof sh.hold !== "boolean") errors.push(`${at}.hold must be true or false`);
      if (sh.seed !== undefined && !Number.isInteger(sh.seed)) errors.push(`${at}.seed must be an integer`);
      if (sh.caption !== undefined) {
        checkText(`${at}.caption`, sh.caption);
        if (typeof sh.caption === "string" && sh.caption.trim().split(/\s+/).length > 5) errors.push(`${at}.caption "${sh.caption}" has more than 5 words; captions are 1 to 5 words`);
      }
      if (sh.edge !== undefined && sh.edge !== "rule") errors.push(`${at}.edge must be "rule"`);
    });
  }
  return { errors, warnings };
}
