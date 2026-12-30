// node --test skills/year-in-numbers/scripts/palettes.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { PALETTES, TYPES, SCHEME_TOKENS, contrast, resolvePalette, schemeProblems } from "./palettes.mjs";

test("at least four named palettes, each with a main and an alt scheme and a type voice", () => {
  const ids = Object.keys(PALETTES);
  assert.ok(ids.length >= 4, `${ids.length} palettes`);
  for (const id of ids) {
    const p = PALETTES[id];
    assert.ok(p.label && p.feel, `${id} has a label and a feel`);
    assert.ok(TYPES[p.type], `${id} type ${p.type}`);
    for (const s of ["main", "alt"]) for (const k of SCHEME_TOKENS) assert.match(p[s][k], /^#[0-9a-f]{6}$/, `${id}.${s}.${k}`);
  }
});

test("every scheme of every palette passes contrast for every text size and mark", () => {
  for (const [id, p] of Object.entries(PALETTES))
    for (const s of ["main", "alt"]) assert.deepEqual(schemeProblems(p[s]), [], `${id}.${s}`);
});

test("schemeProblems names the weak pair", () => {
  const weak = { ...PALETTES.paper.main, muted: "#c9c2b5" };
  const probs = schemeProblems(weak);
  assert.ok(probs.some((x) => /muted/.test(x)), probs.join("; "));
});

test("contrast follows WCAG", () => {
  assert.equal(Math.round(contrast("#000000", "#ffffff")), 21);
  assert.equal(contrast("#777777", "#777777"), 1);
});

test("a named palette resolves; a wrong name lists the choices", () => {
  const ok = resolvePalette({ palette: "ink" });
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.palette.main.ground, PALETTES.ink.main.ground);
  assert.equal(ok.palette.type, PALETTES.ink.type);
  const bad = resolvePalette({ palette: "neon" });
  assert.match(bad.errors[0], /neon/);
  assert.match(bad.errors[0], /paper/);
});

test("the type voice can be overridden and is validated", () => {
  assert.equal(resolvePalette({ palette: "paper", type: "poster" }).palette.type, "poster");
  assert.match(resolvePalette({ palette: "paper", type: "comic" }).errors[0], /comic/);
});

test("custom colours derive a full palette that passes, and bad hex is an error", () => {
  const r = resolvePalette({ palette: "custom", colors: { ground: "#FAF7F0", ink: "#1B1B1B", accent: "#0B6E4F" } });
  assert.deepEqual(r.errors, []);
  for (const s of ["main", "alt"]) for (const k of SCHEME_TOKENS) assert.match(r.palette[s][k], /^#[0-9a-f]{6}$/, `${s}.${k}`);
  assert.deepEqual(schemeProblems(r.palette.main), []);
  assert.deepEqual(r.warnings, []);
  assert.match(resolvePalette({ palette: "custom", colors: { ground: "beige", ink: "#111111", accent: "#aa0000" } }).errors[0], /ground/);
  assert.match(resolvePalette({ palette: "custom", colors: { ink: "#111111" } }).errors[0], /ground/);
});

test("custom colours with poor contrast warn and name the pair", () => {
  const w = resolvePalette({ palette: "custom", colors: { ground: "#ffffff", ink: "#bbbbbb", accent: "#ffee00" } });
  assert.deepEqual(w.errors, []);
  assert.ok(w.warnings.some((x) => /ink/.test(x)), w.warnings.join("; "));
  assert.ok(w.warnings.some((x) => /accent/.test(x)), w.warnings.join("; "));
});

test("an accent override on a named palette keeps the rest", () => {
  const a = resolvePalette({ palette: "paper", colors: { accent: "#1F5FA8" } });
  assert.equal(a.palette.main.accent, "#1f5fa8");
  assert.equal(a.palette.main.ground, PALETTES.paper.main.ground);
});
