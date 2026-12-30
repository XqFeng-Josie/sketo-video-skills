import { test } from "node:test";
import assert from "node:assert/strict";
import { GRAIN, contrast, customTokens, extraCss, legacyTokens, resolvePalette, rootCss } from "./palette.mjs";

const LIGHT = { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D" };
const DARK = { bg: "#0F1A1C", ink: "#E6EFEA", accent: "#E0A458" };
const TEXT = ["fg", "soft", "mute", "com", "punct", "type", "str", "fn", "lit", "kw", "hi"];
const GROUNDS = ["bg", "bg2", "bg3", "term"];

test("no palette: the legacy tokens, unchanged (snapshot)", () => {
  const { tokens, errors, warnings } = resolvePalette({});
  assert.deepEqual(errors, []);
  assert.deepEqual(warnings, []);
  assert.deepEqual(tokens, {
    bg: "#13120f", bg2: "#1a1915", bg3: "#201f1a", term: "#0f0e0c", line: "#2c2a24", line2: "#3a372f",
    fg: "#ece8de", soft: "#a29d91", mute: "#7a756b", num: "#5a564e", com: "#8a8477", punct: "#8f8a7f",
    type: "#d4cfc3", str: "#d9b27a", fn: "#a6c9b2", lit: "#e8906f", kw: "#8aa0f8", outer: "#0b0a08",
    hi: "#7e98ed", bar: "#3760e4", tint: "rgba(20,68,223,.11)", stroke: "#1444DF", arrow: "#7e98ed", grain: GRAIN,
  });
  assert.equal(extraCss(tokens), "");
});

test("accent only: the legacy accent rule (snapshot)", () => {
  const { tokens } = resolvePalette({ accent: "#C8553D" });
  assert.deepEqual(tokens, legacyTokens("#C8553D"));
  assert.deepEqual({ hi: tokens.hi, bar: tokens.bar, tint: tokens.tint, stroke: tokens.stroke }, { hi: "#e1a294", bar: "#d06f5a", tint: "rgba(200,85,61,.11)", stroke: "#C8553D" });
  assert.equal(tokens.bg, "#13120f");
  assert.ok(rootCss(tokens).startsWith(":root{--bg:#13120f;--bg2:#1a1915;"));
  assert.ok(rootCss(tokens).includes(`--stroke:#C8553D;--arrow:${tokens.hi};--grain:url(`));
});

test("a custom palette is accepted and completed, light and dark", () => {
  for (const p of [LIGHT, DARK, { ...LIGHT, surface: "#FFFDF8", muted: "#6A6158", rule: "#DDD5C8", accent2: "#2B5D8A", onAccent: "#FFFFFF" }]) {
    const { tokens, errors } = resolvePalette({ palette: p });
    assert.deepEqual(errors, [], JSON.stringify(p));
    assert.equal(tokens.bg, p.bg.toLowerCase());
    assert.equal(tokens.fg, p.ink.toLowerCase());
    assert.equal(tokens.stroke, p.accent.toLowerCase());
  }
  const t = resolvePalette({ palette: { ...LIGHT, surface: "#FFFDF8", rule: "#DDD5C8" } }).tokens;
  assert.equal(t.bg2, "#fffdf8");
  assert.equal(t.line, "#ddd5c8");
  assert.equal(resolvePalette({ palette: DARK }).tokens.dark, true);
  assert.equal(resolvePalette({ palette: LIGHT }).tokens.dark, false);
});

test("accent falls back to the deck accent, then the default", () => {
  assert.equal(resolvePalette({ accent: "#2B5D8A", palette: { bg: LIGHT.bg, ink: LIGHT.ink } }).tokens.stroke, "#2b5d8a");
  assert.equal(resolvePalette({ palette: { bg: LIGHT.bg, ink: LIGHT.ink } }).tokens.stroke, "#1444df");
});

test("bad palettes are refused with clear messages", () => {
  assert.match(resolvePalette({ palette: { ...LIGHT, paper: "#ffffff" } }).errors.join(), /palette\.paper is not a palette role/);
  assert.match(resolvePalette({ palette: { ink: "#111111" } }).errors.join(), /palette\.bg is required/);
  assert.match(resolvePalette({ palette: { ...LIGHT, accent: "red" } }).errors.join(), /palette\.accent must be a hex colour/);
  assert.match(resolvePalette({ palette: "dark" }).errors.join(), /palette must be an object/);
  const low = resolvePalette({ palette: { bg: "#F7F3EC", ink: "#A8A29A", accent: "#C8553D" } });
  assert.match(low.errors.join(), /contrast 2\.\d+:1; text needs at least 4\.5:1.*Darken the ink/);
  assert.equal(low.tokens, null);
});

test("warnings: ink under 7:1, a faint accent, a muted that had to move", () => {
  assert.match(resolvePalette({ palette: { bg: "#F7F3EC", ink: "#5E5850", accent: "#C8553D" } }).warnings.join(), /7:1/);
  assert.match(resolvePalette({ palette: { ...LIGHT, accent: "#F2D9A8" } }).warnings.join(), /faint/);
  assert.match(resolvePalette({ palette: { ...LIGHT, muted: "#D8D0C4" } }).warnings.join(), /muted .* adjusted/);
  assert.deepEqual(resolvePalette({ palette: LIGHT }).warnings, []);
});

test("contrast floors: every text and syntax colour reads on every panel", () => {
  const cases = [LIGHT, DARK, { bg: "#FFFFFF", ink: "#000000", accent: "#FFD400" }, { bg: "#000000", ink: "#FFFFFF", accent: "#0000AA", accent2: "#111133" }, { bg: "#EAF2FF", ink: "#0B1E3A", accent: "#7FB0FF", muted: "#C0CCE0" }];
  for (const p of cases) {
    const t = customTokens(p);
    for (const k of TEXT) for (const g of GROUNDS) assert.ok(contrast(t[k], t[g]) >= 4.5, `${JSON.stringify(p)}: ${k} ${t[k]} on ${g} ${t[g]} is ${contrast(t[k], t[g]).toFixed(2)}`);
    assert.ok(contrast(t.type, t.bg2) >= 7, `type on bg2 ${JSON.stringify(p)}`);
    assert.ok(contrast(t.bar, t.bg2) >= 3, `bar ${JSON.stringify(p)}`);
    assert.ok(contrast(t.num, t.bg2) >= 3, `line numbers ${JSON.stringify(p)}`);
    // chip labels: bg-coloured text on fg, lit, fn and hi
    for (const k of ["fg", "lit", "fn", "hi"]) assert.ok(contrast(t.bg, t[k]) >= 4.5, `chip ${k} ${JSON.stringify(p)}`);
  }
});

test("title words on the brushstroke switch colour when the ink can't read on the accent", () => {
  const t = customTokens({ bg: "#FFFFFF", ink: "#555555", accent: "#6A6A6A" });
  assert.ok(contrast(t.onStroke, t.bg) >= 4.5 && contrast(t.onStroke, t.stroke) >= 3);
  assert.equal(extraCss(t), `.stroke{color:${t.onStroke}}`);
  // a bright accent under light ink on a dark ground: no colour works, so the stroke is fainter
  const f = resolvePalette({ palette: { bg: "#0F1A1C", ink: "#E6EFEA", accent: "#E0A458" } });
  assert.ok(f.tokens.strokeOpacity > 0 && f.tokens.strokeOpacity < 1);
  assert.equal(extraCss(f.tokens), `.stroke svg{opacity:${f.tokens.strokeOpacity}}`);
  assert.match(f.warnings.join(), /drawn at \d+%/);
  assert.equal(extraCss(customTokens(LIGHT)), "");
});
