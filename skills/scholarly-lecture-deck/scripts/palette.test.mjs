import { test } from "node:test";
import assert from "node:assert/strict";
import { contrast, legacyTokens, resolvePalette } from "./palette.mjs";

const CREAM = { paper: "#fbf8ef", paper2: "#f3eedf", ink: "#16130f", soft: "#57524a", faint: "#948d80", line: "#dcd4c3", accent: "#1444DF", wash: "#1444DF14", wm: "#1444DF17", grain: "0 0 0 0 .45  0 0 0 0 .40  0 0 0 0 .32  0 0 0 .09 0" };

test("no palette gives exactly the old cream tokens (snapshot)", () => {
  const r = resolvePalette({});
  assert.deepEqual(r.errors, []);
  assert.deepEqual(r.warnings, []);
  assert.deepEqual(r.tokens, CREAM);
});

test("accent-only and white paper keep the old tokens and case", () => {
  assert.deepEqual(resolvePalette({ accent: "#8A2B1F" }).tokens, { ...CREAM, accent: "#8A2B1F", wash: "#8A2B1F14", wm: "#8A2B1F17" });
  assert.deepEqual(resolvePalette({ paper: "white" }).tokens, { ...CREAM, paper: "#ffffff", paper2: "#f4f4f2", line: "#deded8", grain: null });
  assert.deepEqual(resolvePalette({ paper: "cream", accent: "#2F6B3A" }).tokens, legacyTokens("#2F6B3A", "cream"));
});

test("a custom palette is completed from bg, ink and accent", () => {
  const r = resolvePalette({ palette: { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D" } });
  assert.deepEqual(r.errors, []);
  const t = r.tokens;
  assert.equal(t.paper, "#f7f3ec");
  assert.equal(t.ink, "#1f1b16");
  assert.ok(contrast(t.soft, t.paper) >= 4.5 && contrast(t.soft, t.paper2) >= 4.5);
  assert.ok(contrast(t.faint, t.paper) >= 3);
  assert.ok(contrast(t.accent, t.paper) >= 4.5);
  assert.match(t.wash, /^#[0-9a-f]{6}14$/);
  assert.ok(t.grain, "light papers keep the grain");
  assert.notEqual(t.paper2, t.paper);
});

test("given roles are used; muted is tuned up to 4.5:1", () => {
  const r = resolvePalette({ palette: { bg: "#ffffff", ink: "#111111", surface: "#eeeeee", rule: "#cccccc", muted: "#bbbbbb", accent: "#1444DF", accent2: "#aa3300", onAccent: "#ffffff" } });
  assert.deepEqual(r.errors, []);
  assert.equal(r.tokens.paper2, "#eeeeee");
  assert.equal(r.tokens.line, "#cccccc");
  assert.ok(contrast(r.tokens.soft, "#ffffff") >= 4.5 && contrast(r.tokens.soft, "#eeeeee") >= 4.5);
  assert.ok(r.warnings.some((w) => /muted/.test(w)));
});

test("deck.accent fills a palette without an accent; a faint accent is darkened with a warning", () => {
  assert.equal(resolvePalette({ accent: "#2F6B3A", palette: { bg: "#ffffff", ink: "#111111" } }).tokens.accent, "#2f6b3a");
  const r = resolvePalette({ palette: { bg: "#ffffff", ink: "#111111", accent: "#ffd84a" } });
  assert.ok(contrast(r.tokens.accent, "#ffffff") >= 4.5);
  assert.ok(r.warnings.some((w) => /accent/.test(w)));
});

test("a dark background flips the derivation and drops the grain", () => {
  const t = resolvePalette({ palette: { bg: "#171513", ink: "#EFE8DC", accent: "#E8775F" } }).tokens;
  assert.equal(t.grain, null);
  assert.ok(contrast(t.soft, t.paper) >= 4.5);
  assert.ok(contrast(t.accent, t.paper) >= 4.5);
});

test("validation: unknown keys, bad hex, missing roles, wrong type", () => {
  assert.match(resolvePalette({ palette: { bg: "#fff", ink: "#000", text: "#111" } }).errors.join(), /unknown key "text"/);
  assert.match(resolvePalette({ palette: { bg: "white", ink: "#000" } }).errors.join(), /palette\.bg must be a hex/);
  assert.match(resolvePalette({ palette: { ink: "#000" } }).errors.join(), /palette\.bg is required/);
  assert.match(resolvePalette({ palette: "dark" }).errors.join(), /palette must be an object/);
});

test("contrast floors: ink under 4.5 is an error with the ratio, under 7 a warning", () => {
  const bad = resolvePalette({ palette: { bg: "#ffffff", ink: "#999999" } });
  assert.equal(bad.tokens, null);
  assert.match(bad.errors[0], /2\.85:1.*at least 4\.5:1.*Darken the ink/);
  const meh = resolvePalette({ palette: { bg: "#ffffff", ink: "#666666" } });
  assert.deepEqual(meh.errors, []);
  assert.ok(meh.warnings.some((w) => /7:1/.test(w)));
});

test("paper is ignored (with a warning) when a palette is set", () => {
  const r = resolvePalette({ paper: "white", palette: { bg: "#F7F3EC", ink: "#1F1B16" } });
  assert.equal(r.tokens.paper, "#f7f3ec");
  assert.ok(r.warnings.some((w) => /paper "white" is ignored/.test(w)));
});
