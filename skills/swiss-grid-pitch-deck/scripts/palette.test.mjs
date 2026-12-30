import { test } from "node:test";
import assert from "node:assert/strict";
import { LEGACY, DEFAULT_ACCENT, contrast, resolvePalette } from "./palette.mjs";

test("no palette: the original hard-coded tokens, unchanged", () => {
  assert.deepEqual(LEGACY, { bg: "#FFFFFF", ink: "#0B0B0B", soft: "#5E5E5E", line: "#0B0B0B", bar: "#D8D8D8" });
  assert.deepEqual(resolvePalette({}), { tokens: { ...LEGACY, accent: DEFAULT_ACCENT }, errors: [], warnings: [] });
  assert.equal(DEFAULT_ACCENT, "#E5322D");
});

test("accent only: legacy tokens with that accent, as given", () => {
  const r = resolvePalette({ accent: "#1F6F5C" });
  assert.deepEqual(r.tokens, { ...LEGACY, accent: "#1F6F5C" });
  assert.deepEqual(r.errors, []);
});

test("a custom palette maps onto every token", () => {
  const r = resolvePalette({ palette: { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D" } });
  assert.deepEqual(r.errors, []);
  const t = r.tokens;
  assert.equal(t.bg, "#f7f3ec");
  assert.equal(t.ink, "#1f1b16");
  assert.equal(t.accent, "#c8553d");
  assert.equal(t.line, t.ink, "Swiss rules default to solid ink");
  assert.ok(contrast(t.soft, t.bg) >= 4.5, "muted text reaches 4.5:1");
  assert.ok(contrast(t.bar, t.bg) > 1.2 && contrast(t.bar, t.bg) < 2.5, "plain bars are a light step");
});

test("given roles are used; surface becomes the plain bars, rule the rules", () => {
  const t = resolvePalette({ palette: { bg: "#ffffff", ink: "#111111", accent: "#0050c8", muted: "#555555", rule: "#999999", surface: "#cccccc" } }).tokens;
  assert.equal(t.soft, "#555555");
  assert.equal(t.line, "#999999");
  assert.equal(t.bar, "#cccccc");
});

test("palette.accent falls back to the deck accent, then the default", () => {
  assert.equal(resolvePalette({ accent: "#123456", palette: { bg: "#ffffff", ink: "#000000" } }).tokens.accent, "#123456");
  assert.equal(resolvePalette({ palette: { bg: "#ffffff", ink: "#000000" } }).tokens.accent, "#e5322d");
});

test("dark backgrounds work: muted is lifted, bars step up from the background", () => {
  const t = resolvePalette({ palette: { bg: "#111418", ink: "#EEF0F2", accent: "#F2B33D" } }).tokens;
  assert.ok(contrast(t.soft, t.bg) >= 4.5);
  assert.ok(contrast(t.bar, t.bg) > 1.2);
});

test("muted that is too faint is tuned up to 4.5:1 with a warning", () => {
  const r = resolvePalette({ palette: { bg: "#ffffff", ink: "#111111", muted: "#dddddd" } });
  assert.ok(contrast(r.tokens.soft, "#ffffff") >= 4.5);
  assert.match(r.warnings.join("\n"), /palette\.muted/);
});

test("contrast floors: ink under 4.5 is an error with the ratio, under 7 a warning", () => {
  const bad = resolvePalette({ palette: { bg: "#ffffff", ink: "#aaaaaa" } });
  assert.equal(bad.tokens, null);
  assert.match(bad.errors.join("\n"), /contrast 2\.32:1.*at least 4\.5:1/);
  const meh = resolvePalette({ palette: { bg: "#ffffff", ink: "#666666" } });
  assert.deepEqual(meh.errors, []);
  assert.match(meh.warnings.join("\n"), /7:1/);
});

test("a faint accent is a warning", () => {
  const r = resolvePalette({ palette: { bg: "#ffffff", ink: "#111111", accent: "#ffd84a" } });
  assert.deepEqual(r.errors, []);
  assert.match(r.warnings.join("\n"), /palette\.accent #ffd84a is faint/);
});

test("validation: unknown keys, missing bg/ink, bad hex, wrong type", () => {
  assert.match(resolvePalette({ palette: { bg: "#fff", ink: "#000", text: "#111" } }).errors.join(), /palette\.text is not a palette role/);
  assert.match(resolvePalette({ palette: { ink: "#000" } }).errors.join(), /palette\.bg is required/);
  assert.match(resolvePalette({ palette: { bg: "white", ink: "#000" } }).errors.join(), /palette\.bg must be a hex colour/);
  assert.match(resolvePalette({ palette: "warm" }).errors.join(), /palette must be an object/);
  assert.deepEqual(resolvePalette({ palette: { bg: "#fff", ink: "#000", accent: "#c00", surface: "#eee", muted: "#555", rule: "#000", accent2: "#06c", onAccent: "#fff" } }).errors, []);
});
