import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, legacyTokens, resolveColours } from "./palette.mjs";

const HEXRE = /^#[0-9a-f]{6}$/;

test("no palette: the deck's original tokens, unchanged", () => {
  const r = resolveColours({});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.equal(r.custom, false);
  assert.deepEqual(r.tokens, {
    paper: "#f6f5f1", plate: "#ebe8e0", ink: "#0e0f12", inkSoft: "#585c68", lineStrong: "#cfccc2", line: "#e4e2db",
    accent: "#1444DF", accentLift: "color-mix(in srgb, #1444DF 55%, white)",
    body: "#24262c", card: "#fbfaf7",
    night: "var(--ink)", nightInk: "var(--paper)", nightSoft: "#9a9ca3", nightRule: "#3a3c42", nightCap: "#a3a5ac", nightNote: "#e9e7e0",
    lightRgb: "246,245,241", lightHi: "#fff", photoInk: "var(--paper)", plateRgb: "14,15,18", scrimRgb: "10,11,14",
    grain: ".45  0 0 0 0 .42  0 0 0 0 .36", extra: "",
  });
});

test("accent only: same tokens with that accent; a light accent is not lifted", () => {
  assert.deepEqual(resolveColours({ accent: "#B23F2A" }).tokens, { ...legacyTokens(), accent: "#B23F2A", accentLift: "color-mix(in srgb, #B23F2A 55%, white)" });
  assert.equal(resolveColours({ accent: "#E8B83A" }).tokens.accentLift, "#E8B83A");
});

test("a custom palette is completed from bg, ink and accent", () => {
  const r = resolveColours({ palette: { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D" } });
  assert.deepEqual(r.errors, []);
  const t = r.tokens;
  assert.equal(t.paper, "#f7f3ec");
  assert.equal(t.ink, "#1f1b16");
  assert.equal(t.accent, "#c8553d");
  for (const k of ["plate", "inkSoft", "lineStrong", "line", "body", "card", "night", "nightInk", "nightSoft", "nightCap", "nightRule", "nightNote", "accentLift", "lightHi", "photoInk"]) assert.match(t[k], HEXRE, k);
  assert.equal(t.night, t.ink, "light palette: dark spreads are set on the ink");
  assert.ok(contrast(t.inkSoft, t.paper) >= 4.5 && contrast(t.inkSoft, t.card) >= 4.5 && contrast(t.inkSoft, t.plate) >= 4.5);
  assert.ok(contrast(t.body, t.paper) >= 7);
  assert.ok(contrast(t.nightSoft, t.night) >= 4.5 && contrast(t.nightCap, t.night) >= 4.5);
  assert.ok(contrast(t.accentLift, t.night) >= 4.5);
  assert.match(t.extra, /\.fb\.fb-ink/);
});

test("given roles are used; accent falls back to deck.accent", () => {
  const t = resolveColours({ accent: "#2B6764", palette: { bg: "#FFFFFF", ink: "#111111", surface: "#F0F0F0", muted: "#555555", rule: "#CCCCCC" } }).tokens;
  assert.equal(t.card, "#f0f0f0");
  assert.equal(t.inkSoft, "#555555");
  assert.equal(t.lineStrong, "#cccccc");
  assert.equal(t.accent, "#2b6764");
  assert.equal(resolveColours({ palette: { bg: "#FFFFFF", ink: "#111111" } }).tokens.accent, "#1444df");
});

test("a dark palette gets a deeper spread, light spread text and screen grain", () => {
  const t = resolveColours({ palette: { bg: "#14171C", ink: "#ECE6DA", accent: "#E8A33D" } }).tokens;
  assert.ok(t.dark);
  assert.equal(t.nightInk, "#ece6da");
  assert.ok(contrast(t.nightInk, t.night) >= 7);
  assert.ok(contrast(t.photoInk, `#${t.scrimRgb.split(",").map((v) => (+v).toString(16).padStart(2, "0")).join("")}`) >= 7);
  assert.match(t.extra, /mix-blend-mode:screen/);
  // Dark text over bright photos stays dark even though the palette's ink is light.
  assert.match(t.extra, /\.fb\.fb-ink \.fb-text[^{]*\{ color:#14171c; \}/);
});

test("bad, missing and unknown palette keys are errors that name the key", () => {
  assert.match(resolveColours({ palette: "warm" }).errors[0], /palette must be an object/);
  assert.match(resolveColours({ palette: { bg: "#fff", ink: "#000", tint: "#123456" } }).errors.join(), /palette\.tint isn't a palette role/);
  assert.match(resolveColours({ palette: { bg: "#fff" } }).errors.join(), /palette\.ink is required/);
  assert.match(resolveColours({ palette: { bg: "#fff", ink: "black" } }).errors.join(), /palette\.ink must be a hex colour/);
  assert.equal(resolveColours({ palette: { bg: "#fff", ink: "#000", accent2: "#123", onAccent: "#fff" } }).errors.length, 0);
});

test("contrast floors: ink under 4.5 is an error with the ratio; under 7 a warning; faint accent and muted are fixed", () => {
  const bad = resolveColours({ palette: { bg: "#FFFFFF", ink: "#999999" } });
  assert.match(bad.errors[0], /contrast 2\.85:1; text needs at least 4\.5:1/);
  assert.equal(bad.tokens, null);
  const meh = resolveColours({ palette: { bg: "#FFFFFF", ink: "#666666" } });
  assert.deepEqual(meh.errors, []);
  assert.match(meh.warnings.join(), /5\.74:1; long reads are easier at 7:1/);
  const faint = resolveColours({ palette: { bg: "#FFFFFF", ink: "#111111", accent: "#FFE066", muted: "#BBBBBB" } });
  assert.ok(contrast(faint.tokens.accent, "#ffffff") >= 3);
  assert.match(faint.warnings.join(), /palette\.accent #ffe066 is faint/);
  assert.match(faint.warnings.join(), /palette\.muted #bbbbbb is under 4\.5:1/);
  assert.ok(contrast(faint.tokens.inkSoft, "#ffffff") >= 4.5);
  assert.match(resolveColours({ palette: { bg: "#FFFFFF", ink: "#111111", accent: "#1444DF", onAccent: "#3355EE" } }).warnings.join(), /onAccent/);
});
