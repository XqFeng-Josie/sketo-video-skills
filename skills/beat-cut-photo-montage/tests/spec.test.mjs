import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validate, DEFAULTS, readMontage, MontageError } from "../scripts/spec.mjs";
import { PALETTES } from "../scripts/palettes.mjs";
import { FONTS } from "../scripts/styles.mjs";

const base = () => ({ topic: "Bakery", words: ["There's", "more", "in every", "loaf."], shots: [{ photo: "a.jpg" }, { motif: "moon" }] });

test("a minimal spec is valid", () => {
  const r = validate(base());
  assert.deepEqual(r.errors, []);
});

test("rejects a shot with two sources", () => {
  const s = base();
  s.shots[0] = { photo: "a.jpg", motif: "moon" };
  assert.ok(validate(s).errors.some((e) => /exactly one/.test(e)));
});

test("rejects a shot with no source", () => {
  const s = base();
  s.shots[0] = { focus: [0.5, 0.5] };
  assert.ok(validate(s).errors.some((e) => /exactly one/.test(e)));
});

test("rejects non-Latin words", () => {
  const s = base();
  s.words = ["更多"];
  assert.ok(validate(s).errors.some((e) => /Latin/.test(e)));
});

test("accepts Latin with digits, accents and punctuation", () => {
  const s = base();
  s.words = ["Café", "no. 5", "— 2016!"];
  assert.deepEqual(validate(s).errors, []);
});

test("rejects length 61, accepts 60, warns outside 10-30", () => {
  const a = { ...base(), length: 61 };
  assert.ok(validate(a).errors.some((e) => /length/.test(e)));
  const b = { ...base(), length: 60 };
  const rb = validate(b);
  assert.deepEqual(rb.errors, []);
  assert.ok(rb.warnings.some((w) => /length/.test(w)));
});

test("defaults formats to 16:9 and 9:16", () => {
  assert.deepEqual(DEFAULTS.formats, ["16:9", "9:16"]);
  assert.equal(DEFAULTS.frame, "arc");
  assert.equal(DEFAULTS.palette, "chalk");
});

test("accepts a full palette object with 5 hex roles", () => {
  const s = { ...base(), palette: { ground: "#eee8dc", ink: "#2b2a28", shade: "#b9ad9a", mid: "#c98a6b", accent: "#a2452f" } };
  assert.deepEqual(validate(s).errors, []);
  s.palette = { ground: "#eee8dc", ink: "#2b2a28", shade: "#b9ad9a", mid: "#c98a6b" };
  assert.ok(validate(s).errors.some((e) => /palette/.test(e)));
  s.palette = { ground: "#eee8dc", ink: "#2b2a28", shade: "#b9ad9a", mid: "#c98a6b", accent: "red" };
  assert.ok(validate(s).errors.some((e) => /palette/.test(e)));
  s.palette = "mauve";
  assert.ok(validate(s).errors.some((e) => /palette/.test(e)));
});

test("rejects bad enums and ranges, never throws", () => {
  const s = { ...base(), formats: ["3:2"], frame: "oval", rhythm: "wild", fill: "x", font: "Comic", audio: { bed: "loud" } };
  s.shots.push({ photo: "b.jpg", focus: [2, 0], zoom: 0.5, hold: "yes" });
  const e = validate(s).errors.join("\n");
  for (const k of ["formats", "frame", "rhythm", "fill", "font", "bed", "focus", "zoom", "hold"]) assert.match(e, new RegExp(k));
  assert.doesNotThrow(() => validate(null));
  assert.doesNotThrow(() => validate("x"));
  assert.ok(validate(null).errors.length > 0);
});

test("audio takes song or bed, not both", () => {
  assert.ok(validate({ ...base(), audio: { song: "a.mp3", bed: "soft" } }).errors.some((e) => /audio/.test(e)));
  assert.deepEqual(validate({ ...base(), audio: { song: "a.mp3" } }).errors, []);
});

test("palettes have 5 roles and carry no font", () => {
  for (const [n, p] of Object.entries(PALETTES)) {
    for (const k of ["ground", "ink", "shade", "mid", "accent"]) assert.match(p[k], /^#[0-9a-f]{6}$/i, `${n}.${k}`);
    assert.equal(p.font, undefined, n);
    assert.equal(typeof p.dark, "boolean");
  }
  assert.equal(PALETTES.night.dark, true);
  assert.equal(PALETTES.chalk.dark, false);
});

test("readMontage reads a file and returns its folder", () => {
  const d = mkdtempSync(join(tmpdir(), "mont-"));
  writeFileSync(join(d, "montage.json"), JSON.stringify(base()));
  const { spec, dir } = readMontage(join(d, "montage.json"));
  assert.equal(dir, d);
  assert.deepEqual(spec.formats, ["16:9", "9:16"]);
  assert.equal(spec.shots.length, 2);
});

test("readMontage throws MontageError (code 1) for a missing file or bad JSON", () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-spec-"));
  assert.throws(() => readMontage(join(dir, "nope.json")), (e) => e instanceof MontageError && e.code === 1 && /no such file/.test(e.message));
  const bad = join(dir, "bad.json");
  writeFileSync(bad, "{ not json");
  assert.throws(() => readMontage(bad), (e) => e instanceof MontageError && e.code === 1 && /not valid JSON/.test(e.message));
});

test("unknown style is an error naming the four styles", () => {
  const e = validate({ ...base(), style: "loud" }).errors.join(" ");
  for (const k of ["editorial", "poster", "minimal", "warm"]) assert.match(e, new RegExp(k));
  assert.deepEqual(validate({ ...base(), style: "warm" }).errors, []);
});

test("layouts object rejects an unknown key or layout", () => {
  assert.ok(validate({ ...base(), layouts: { intro: "full" } }).errors.some((e) => /intro/.test(e)));
  assert.ok(validate({ ...base(), layouts: { body: "carousel" } }).errors.some((e) => /carousel/.test(e)));
  assert.deepEqual(validate({ ...base(), layouts: { title: "word", end: "line" } }).errors, []);
  assert.deepEqual(validate({ ...base(), layouts: "auto" }).errors, []);
});

test("caption over 5 words is an error; 1-5 Latin words pass", () => {
  const s = base();
  s.shots[0].caption = "one two three four five six";
  assert.ok(validate(s).errors.some((e) => /caption/.test(e) && /5 words/.test(e)));
  s.shots[0].caption = "Tram 28, Alfama";
  assert.deepEqual(validate(s).errors, []);
  s.shots[0].caption = "";
  assert.ok(validate(s).errors.some((e) => /caption/.test(e)));
});

test("title defaults to topic; cta must be text", () => {
  const d = mkdtempSync(join(tmpdir(), "mont-"));
  writeFileSync(join(d, "montage.json"), JSON.stringify(base()));
  assert.equal(readMontage(join(d, "montage.json")).spec.title, "Bakery");
  assert.equal(readMontage(join(d, "montage.json")).spec.style, "editorial");
  assert.ok(validate({ ...base(), cta: 5 }).errors.some((e) => /cta/.test(e)));
  assert.deepEqual(validate({ ...base(), cta: "Join at club.org" }).errors, []);
});

test("layouts: word only for the title and the end", () => {
  const r = validate({ topic: "T", layouts: { body: "word", end: "word" }, shots: [{ motif: "moon" }] });
  assert.equal(r.errors.length, 1, r.errors.join("; "));
  assert.match(r.errors[0], /layouts\.body "word" is for the title and the end only/);
});
