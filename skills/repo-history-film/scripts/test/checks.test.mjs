// Every check has a fixture that makes it fail, and a case that passes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { factTable } from "../facts.mjs";
import { resolvePalette } from "../palettes.mjs";
import { checkGivenMarked, checkIdentities, checkLayout, checkLookalike, checkNoGithubText, checkSecrets, checkStars, checkTraced, checkWords } from "../checks.mjs";

const h = JSON.parse(readFileSync(new URL("fixtures/quillmark.history.json", import.meta.url)));
const given = JSON.parse(readFileSync(new URL("fixtures/quillmark.stars.json", import.meta.url)));
const fx = (f) => JSON.parse(readFileSync(new URL(`fixtures/${f}`, import.meta.url)));

test("facts: a headline claiming 6,200 commits fails; the real count passes", () => {
  const t = factTable({ main: h }, null);
  const bad = checkWords(fx("spec-invented-number.json"), t);
  assert.equal(bad.errors.length, 1);
  assert.match(bad.errors[0], /"6200"/);
  assert.equal(checkWords({ scenes: [{ plate: "title", headline: `${h.commits.total.value} commits since 2023` }] }, t).errors.length, 0);
});

test("facts: an on-screen number without a source fails", () => {
  assert.equal(checkTraced([{ kind: "text", text: "1,213 commits", src: null }]).errors.length, 1);
  assert.equal(checkTraced([{ kind: "text", text: "1,213 commits", src: "git rev-list --count HEAD" }]).errors.length, 0);
});

test("stars: a stars scene with no stars file fails; typed points must be marked", () => {
  const spec = { stars: null, scenes: [{ plate: "stars", seconds: 6 }] };
  assert.match(checkStars(spec, null).errors[0], /never estimated/);
  assert.equal(checkStars(spec, given).errors.length, 0);
  const unmarked = fx("probe-given-unmarked.json");
  assert.equal(checkGivenMarked(unmarked, given).errors.length, 1);
  const marked = unmarked.map((x) => (x.role === "head" ? { ...x, text: "given by you" } : x.role === "source" ? { ...x, text: "Stars given by you (4 points)" } : x));
  assert.equal(checkGivenMarked(marked, given).errors.length, 0);
});

test("identities: an open maybe-same pair stops the render until the user decides", () => {
  const spec = { history: "quillmark.history.json" };
  const r = checkIdentities({ main: h }, spec);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /"adal" and "Ada Lindqvist"/);
  assert.equal(checkIdentities({ main: h }, { ...spec, aliases: { adal: "Ada Lindqvist" } }).errors.length, 0);
  assert.equal(checkIdentities({ main: h }, { ...spec, keepSeparate: [["Ada Lindqvist", "adal"]] }).errors.length, 0);
});

test("look-alike: a custom palette in GitHub's greens fails; the four palettes pass", () => {
  for (const name of ["moss", "inkblue", "terracotta", "graphite"]) assert.equal(checkLookalike(resolvePalette(name).palette).errors.length, 0, name);
  const { palette } = resolvePalette(fx("palette-github-greens.json"));
  assert.equal(checkLookalike(palette).errors.length, 1);
  assert.equal(checkNoGithubText([{ kind: "text", role: "kicker", text: "Made on GitHub" }]).errors.length, 1);
  assert.equal(checkNoGithubText([{ kind: "text", role: "source", text: "Source: GitHub API" }]).errors.length, 0);
});

test("secrets: a token in the words fails", () => {
  assert.equal(checkSecrets([{ where: "scenes[0].kicker", text: "ghp_abcdefghijklmnopqrstuvwxyz0123456789AB" }]).errors.length, 1);
  assert.equal(checkSecrets([{ text: "Thank you, everyone" }]).errors.length, 0);
});

test("layout: colliding labels, text in the 9:16 bottom band, small type and faint ink all fail", () => {
  const ground = "#F2EEE3";
  const base = { W: 1920, H: 1080, fmt: "16:9", ground };
  const r1 = checkLayout(fx("probe-release-labels-collide.json"), base);
  assert.ok(r1.errors.some((e) => e.startsWith("collision")), r1.errors.join("\n"));
  const r2 = checkLayout([{ kind: "text", text: "1.2.0", role: "label", x0: 100, y0: 1600, x1: 180, y1: 1630, size: 30, fg: "#22261E" }], { W: 1080, H: 1920, fmt: "9:16", ground });
  assert.ok(r2.errors.some((e) => e.startsWith("safe area")));
  const r3 = checkLayout([{ kind: "text", text: "tiny", role: "label", x0: 200, y0: 200, x1: 240, y1: 220, size: 20, fg: "#22261E" }], base);
  assert.ok(r3.errors.some((e) => e.startsWith("type size")));
  const r4 = checkLayout([{ kind: "text", text: "faint", role: "label", x0: 200, y0: 200, x1: 260, y1: 230, size: 30, fg: "#C9C4B6" }], base);
  assert.ok(r4.errors.some((e) => e.startsWith("contrast")));
  const r5 = checkLayout([{ kind: "box", name: "plate", x0: 48, y0: 48, x1: 1872, y1: 1032 }, { kind: "text", text: "a long headline", role: "headline", within: "plate", x0: 1700, y0: 200, x1: 1990, y1: 260, size: 60, fg: "#22261E" }], base);
  assert.ok(r5.errors.some((e) => e.startsWith("fit") || e.startsWith("safe area")));
  const ok = checkLayout([{ kind: "text", text: "2.0.0", role: "label", x0: 200, y0: 200, x1: 280, y1: 230, size: 30, fg: "#22261E" }], base);
  assert.equal(ok.errors.length, 0);
});

test("crowding and empty space on the release flags (fixture: three releases packed into the foot of a 9:16 plate)", async () => {
  const { checkFlags, checkFill } = await import("../checks.mjs");
  const items = fx("probe-flags-crowded.json");
  const c = checkFlags(items);
  assert.ok(c.errors.some((e) => /no room for a label/.test(e)), c.errors.join("\n"));
  assert.ok(c.errors.some((e) => /4 px apart/.test(e)), c.errors.join("\n"));
  const f = checkFill(items);
  assert.ok(f.errors.some((e) => /empty space/.test(e)), f.errors.join("\n"));
  // spread over the plate with clear gaps, everything placed: both pass
  const good = [
    { kind: "meta", name: "content", x0: 80, y0: 600, x1: 1000, y1: 1480 },
    { kind: "meta", name: "flags", placed: 2, total: 2 },
    { kind: "meta", name: "flag", x0: 330, y0: 640, x1: 640, y1: 730 },
    { kind: "meta", name: "flag", x0: 330, y0: 1300, x1: 640, y1: 1390 },
  ];
  assert.equal(checkFlags(good).errors.length, 0);
  assert.equal(checkFill(good).errors.length, 0);
});
