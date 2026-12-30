import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, legacyTokens, resolvePalette } from "./palette.mjs";

const LIGHT = { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D" };
const DARK = { bg: "#10202B", ink: "#EAF2F0", accent: "#F2B544" };

test("no palette gives exactly the house colours (snapshot)", () => {
  const r = resolvePalette({});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.tokens, {
    paper: "#f6f5f1", ink: "#0e0f12", inkSoft: "#585c68", muPaper: "#b6b3aa",
    night: "#0c0d10", chalk: "#f3f1ea", chalkSoft: "#8a8d97", muNight: "#4b4e58",
    accent: "#1444DF", accentOnDark: "color-mix(in srgb, #1444DF 62%, #ffffff)",
    page: "#050506", scrimRgb: "8,9,12", chalkRgb: "243,241,234",
  });
});

test("accent only swaps just the accent, keeping its spelling", () => {
  const t = resolvePalette({ accent: "#C2410C" }).tokens;
  assert.deepEqual(t, legacyTokens("#C2410C"));
  assert.equal(t.accentOnDark, "color-mix(in srgb, #C2410C 62%, #ffffff)");
});

test("a light custom palette owns the paper ground and derives a dark one", () => {
  const r = resolvePalette({ palette: LIGHT });
  assert.deepEqual(r.errors, []);
  const t = r.tokens;
  assert.equal(t.paper, "#f7f3ec");
  assert.equal(t.ink, "#1f1b16");
  assert.equal(t.accent, "#c8553d");
  assert.ok(contrast(t.night, t.paper) > 12, "derived dark ground is dark");
  assert.ok(contrast(t.chalk, t.night) >= 7);
});

test("a dark custom palette owns the dark ground and derives a paper one", () => {
  const t = resolvePalette({ palette: DARK }).tokens;
  assert.equal(t.night, "#10202b");
  assert.equal(t.chalk, "#eaf2f0");
  assert.equal(t.accentOnDark, "#f2b544");
  assert.ok(contrast(t.ink, t.paper) >= 7);
});

test("every custom palette keeps both grounds readable", () => {
  for (const p of [LIGHT, DARK, { bg: "#FFFFFF", ink: "#333333", accent: "#FFD400" }, { bg: "#000000", ink: "#CCCCCC", accent: "#1A1A6E", muted: "#333333" }]) {
    const t = resolvePalette({ palette: p }).tokens;
    assert.ok(contrast(t.ink, t.paper) >= 4.5, "paper text");
    assert.ok(contrast(t.chalk, t.night) >= 4.5, "dark text");
    assert.ok(contrast(t.inkSoft, t.paper) >= 4.5, "paper muted");
    assert.ok(contrast(t.chalkSoft, t.night) >= 4.5, "dark muted");
    assert.ok(contrast(t.accent, t.paper) >= 3, "paper accent");
    assert.ok(contrast(t.accentOnDark, t.night) >= 3, "dark accent");
  }
});

test("accent falls back to deck.accent, then the default; accent2 sets the other ground", () => {
  assert.equal(resolvePalette({ accent: "#2D6A4F", palette: { bg: "#FFFFFF", ink: "#111111" } }).tokens.accent, "#2d6a4f");
  assert.equal(resolvePalette({ palette: { bg: "#FFFFFF", ink: "#111111" } }).tokens.accent, "#1444df");
  assert.equal(resolvePalette({ palette: { ...LIGHT, accent2: "#F2B544" } }).tokens.accentOnDark, "#f2b544");
});

test("faint accent and muted are adjusted with a warning", () => {
  const r = resolvePalette({ palette: { bg: "#FFFFFF", ink: "#111111", accent: "#FFE066", muted: "#DDDDDD" } });
  assert.deepEqual(r.errors, []);
  assert.ok(r.warnings.some((w) => /accent #ffe066 is faint/.test(w)));
  assert.ok(r.warnings.some((w) => /muted #dddddd/.test(w)));
  assert.ok(contrast(r.tokens.accent, "#ffffff") >= 3);
  assert.ok(contrast(r.tokens.inkSoft, "#ffffff") >= 4.5);
});

test("ink on bg: under 4.5 is an error with the ratio, under 7 a warning", () => {
  const bad = resolvePalette({ palette: { bg: "#FFFFFF", ink: "#AAAAAA" } });
  assert.equal(bad.tokens, null);
  assert.match(bad.errors[0], /2\.32:1.*Darken the ink/);
  const meh = resolvePalette({ palette: { bg: "#FFFFFF", ink: "#666666" } });
  assert.deepEqual(meh.errors, []);
  assert.ok(meh.warnings.some((w) => /7:1/.test(w)));
});

test("bad input: unknown keys, missing roles, bad hex, wrong type", () => {
  assert.match(resolvePalette({ palette: { ...LIGHT, background: "#fff" } }).errors.join(), /unknown key "background"/);
  assert.match(resolvePalette({ palette: { bg: "#FFFFFF" } }).errors.join(), /palette\.ink is required/);
  assert.match(resolvePalette({ palette: { ...LIGHT, accent: "red" } }).errors.join(), /palette\.accent must be a hex/);
  assert.match(resolvePalette({ palette: "dark" }).errors.join(), /palette must be an object/);
  assert.deepEqual(resolvePalette({ palette: { bg: "#fff", ink: "#000" } }).errors, []);
});

test("onAccent under 4.5:1 warns", () => {
  assert.ok(resolvePalette({ palette: { ...LIGHT, onAccent: "#D06050" } }).warnings.some((w) => /onAccent/.test(w)));
});
