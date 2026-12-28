// Everything that can be checked without Chrome: reading reel.json, the timing, the looks and the checks themselves.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkCuts, checkFlash, checkSharp, checkSound, checkType, flashing } from "../scripts/checks.mjs";
import { contrast, inkOn, LOOKS, markOn, apart, resolveLook } from "../scripts/looks.mjs";
import { cuts, plan } from "../scripts/plan.mjs";
import { count, parts, SCORE, typing } from "../scripts/score.mjs";
import { check, gather, RULES } from "../scripts/spec.mjs";

const dir = mkdtempSync(join(tmpdir(), "showreel-core-")); for (let i = 1; i <= 14; i++) writeFileSync(join(dir, `p${i}.jpg`), "x"); writeFileSync(join(dir, "film.mp4"), "x"); writeFileSync(join(dir, "notes.txt"), "x"); process.on("exit", () => rmSync(dir, { recursive: true, force: true }));
const ids = (n, from = 1) => Array.from({ length: n }, (_, i) => `p${i + from}`), round = Object.fromEntries(ids(5).map((id) => [id, { at: [0.5, 0.5], r: 0.1 }]));
const ALL = [
  { scene: "match", pieces: ids(5) }, { scene: "statement", text: "Made by hand", small: ["studio", "2026"] }, { scene: "ask", text: "make a poster|for our party", who: "the brief" },
  { scene: "ring", text: "One brief,|six posters", pieces: ids(6) }, { scene: "window", pieces: ids(3) }, { scene: "full", pieces: ["film"], word: "Films" }, { scene: "pile", pieces: ids(6), word: "Books" }, { scene: "columns", pieces: ids(12), word: "Posters" },
  { scene: "list", text: "Identity|Print|Web", pieces: ids(3) }, { scene: "contact", pieces: ids(12), picks: ["p2", "p5"] }, { scene: "compare", pieces: ids(2) }, { scene: "scroll", pieces: ["p1"], word: "Sites" },
  { scene: "collage", sets: [{ text: "from paper", pieces: ids(3) }, { text: "and glue", pieces: ids(4, 4) }] }, { scene: "wall", pieces: "all", text: "Fourteen pieces" }, { scene: "name", pieces: ids(6) }, { scene: "end", text: "Say hello", link: "kiln.example" },
];
const reel = (over = {}) => ({ name: "Studio Kiln", folder: ".", pieces: round, scenes: ALL, ...over }), errs = (over) => check(reel(over), dir).errors.join("\n");

test("a reel with all sixteen scenes is accepted, and every scene type is covered here", () => { const { errors, S } = check(reel(), dir); assert.deepEqual(errors, []); assert.equal(S.scenes.length, 16); assert.deepEqual(new Set(ALL.map((s) => s.scene)), new Set(Object.keys(RULES))); assert.deepEqual(Object.keys(SCORE).sort(), Object.keys(RULES).sort()); });
test("a folder gives every picture and clip its name, and leaves other files alone", () => { const { pieces } = gather(dir); assert.equal(pieces.size, 15); assert.equal(pieces.get("film").kind, "clip"); assert.ok(!pieces.has("notes")); assert.deepEqual([...pieces.keys()].slice(1, 4), ["p1", "p2", "p3"]); });
test("every problem is named in one go, with a guess at what was meant", () => {
  const e = errs({ look: "neon", formt: "16:9", scenes: [{ scene: "mach", pieces: ids(3) }, { scene: "ring", pieces: ["p1", "p2", "pp3"] }, { scene: "statement", text: "a b c d e f g h i j k" }, { scene: "full", pieces: ["film"], word: "Extraordinarily long" }, { scene: "end", text: "Hi" }] });
  for (const w of ['look "neon"', 'Did you mean "format"?', 'Did you mean "match"?', 'Did you mean "p3"?', "9 at most", "14 letters"]) assert.ok(e.includes(w), `${w}\n${e}`);
});
test("match needs the round thing on every picture", () => assert.match(errs({ pieces: {} }), /"p1" needs "at" and "r"/));
test("the film ends on the end scene, and nothing comes after it", () => { assert.match(errs({ scenes: ALL.slice(0, 5) }), /last scene must be "end"/); assert.match(errs({ scenes: [ALL[15], ...ALL.slice(0, 3)] }), /only be the last/); });
test("a name splits into rows, keeps & with its word, and is refused when it can't fit", () => {
  const rows = (name, text) => check(reel({ name, scenes: [...ALL.slice(0, 2), { scene: "name", ...(text ? { text } : {}) }, ALL[15]] }), dir); assert.deepEqual(rows("Studio Kiln").S.scenes[2].p.rows, ["Studio", "Kiln"]); assert.deepEqual(rows("Miso & Co").S.scenes[2].p.rows, ["Miso", "&Co"]); assert.deepEqual(rows("sketo").S.scenes[2].p.rows, ["sketo"]);
  assert.match(rows("Northern Letterpress Works").errors.join(), /16 at most/); assert.deepEqual(rows("Northern Letterpress Works", "Northern|Press").errors, []);
});
test('"poster-*" picks by name, and a contact sheet always holds its picks', () => { const { S } = check(reel({ scenes: [{ scene: "columns", pieces: ["p1*"] }, { scene: "contact", pieces: "all", picks: ["p13", "p14"] }, ALL[15]] }), dir); assert.deepEqual(S.scenes[0].p.pieces.map((q) => q.id), ["p1", "p10", "p11", "p12", "p13", "p14"]); assert.equal(S.scenes[1].p.picks.length, 2); });

test("scenes follow each other without a gap and the film ends on a full bar", () => { for (const f of [13, 14, 16.4, 20]) { const P = plan(check(reel(), dir).S.scenes, f); assert.deepEqual(P.errors, []); let b = 0; for (const s of P.scenes) { assert.equal(s.from, b); b += s.L; } assert.equal(P.beats % 4, 0); assert.equal(b, P.beats); } });
test("every sound falls inside the film, in order, and inside its own scene", () => { const P = plan(check(reel(), dir).S.scenes, 14); let was = -1; for (const e of P.events) { assert.ok(Number.isFinite(e.b) && e.b >= 0 && e.b < P.beats, JSON.stringify(e)); assert.ok(e.b >= was - 1e-9); was = e.b; } });
test("a scene too short for what is in it is refused, with the length it needs", () => { const l = structuredClone(ALL); l[0].beats = 2; l[3].beats = 5; const P = plan(check(reel({ scenes: l }), dir).S.scenes, 14); assert.equal(P.errors.length, 2); assert.match(P.errors[0], /give it 3 or more/); });
test("a quick match of three still hands over on a whole beat, and its last picture holds", () => { const P = plan(check(reel({ scenes: [{ scene: "match", pieces: ids(3), step: 0.5 }, ...ALL.slice(1)] }), dir).S.scenes, 14); assert.equal(P.scenes[0].L, 2); assert.equal(SCORE.match.t(P.scenes[0].p, 2).step, 0.5); assert.ok(P.scenes.every((s) => s.from % 1 === 0)); });
test("the biggest scene is where the music comes in", () => { const P = plan(check(reel(), dir).S.scenes, 14); assert.equal(P.scenes.find((s) => s.from === P.drop).type, "ring"); });
test("typing never rests on half a word", () => { const { at } = typing(["for our night market"], 14), text = "for our night market", gaps = at.slice(1).map((t, i) => ({ gap: (t - at[i]) * 14, after: text[i] })); for (const g of gaps) if (g.gap > 1.01) assert.equal(g.after, " ", JSON.stringify(g)); for (const w of text.split(" ")) assert.ok(w.length); });

test("type reads on every ground of every look, and the mark can always be seen", () => { for (const [n, l] of Object.entries(LOOKS)) { assert.deepEqual(resolveLook(n).errors, [], n); for (const [g, c] of Object.entries(l.grounds)) { assert.ok(contrast(inkOn(l, c), c) >= 4, `${n} ${g}`); assert.ok(apart(markOn(l, c), c) >= 0.15, `${n} ${g}: the mark is lost`); } } });
test("own colors are used where they read and refused where they don't", () => { const a = resolveLook({ base: "signal", accent: "#0B6E4F" }); assert.deepEqual(a.errors, []); assert.equal(a.look.grounds.flood, "#0B6E4F"); assert.match(resolveLook({ base: "signal", grounds: { a: "#808080" }, ink: "#777777", paper: "#999999" }).errors.join(), /hard to read/); assert.match(resolveLook({ accent: "red" }).errors.join(), /#rrggbb/); });

const flat = (v, n = 100) => new Float64Array(n).fill(v);
test("flashing: ten flashes a second are caught, a steady fade and slow cuts are not", () => {
  assert.equal(flashing(Array.from({ length: 60 }, (_, i) => flat(i % 3 === 0 ? 0.9 : 0.1))).share, 1); assert.equal(flashing(Array.from({ length: 60 }, (_, i) => flat(i / 60))).share, 0); assert.equal(flashing(Array.from({ length: 90 }, (_, i) => flat(Math.floor(i / 14) % 2 ? 0.8 : 0.1))).share, 0);
  const half = Array.from({ length: 60 }, (_, i) => { const f = flat(0.1); if (i % 3 === 0) for (let c = 0; c < 20; c++) f[c] = 0.9; return f; }); assert.ok(Math.abs(flashing(half).share - 0.2) < 1e-9); assert.ok(checkFlash(half).ok);
});
test("cuts: a change one frame late is caught", () => { const g = (at) => Array.from({ length: 20 }, (_, i) => flat(i < at ? 0.1 : 0.8, 300)); assert.ok(checkCuts(g(10), [{ f: 10, what: "a" }]).ok); assert.ok(!checkCuts(g(11), [{ f: 10, what: "a" }]).ok); });
test("cuts are listed for the plain cuts, the match and the collage", () => { const P = plan(check(reel(), dir).S.scenes, 14), l = cuts(P, (b) => Math.round(b * 14)); assert.ok(l.filter((c) => c.what.includes("picture")).length === 4); assert.ok(l.every((c) => Number.isInteger(c.f))); });
test("soft pictures are a warning, blurred ones a failure; quiet or clipping sound fails", () => { const p = [{ id: "a" }, { id: "b" }]; assert.ok(checkSharp({ 0: 1.2 }, p).ok); const w = checkSharp({ 0: 2 }, p); assert.ok(w.ok && w.warn); const f = checkSharp({ 1: 3.4 }, p); assert.ok(!f.ok && f.detail.includes("b ×3.4")); assert.ok(checkSound({ I: -14.2, peak: -1.5 }, -14).ok); assert.ok(!checkSound({ I: -20, peak: -1.5 }, -14).ok); assert.ok(!checkSound({ I: -14, peak: 0 }, -14).ok); assert.ok(checkType([{ i: 0, size: 40 }], 1080).warn); });

test("the line beside the ring stays long enough to be read", () => { const lead = (text) => { const p = { lines: text.split("|"), pieces: ids(5) }; return SCORE.ring.t(p, SCORE.ring.len(p)).lead; }; assert.equal(lead("Six posters"), 3); assert.equal(lead("One zine,|three cover cats"), 4); assert.equal(lead("one two three four five six seven eight nine ten"), 5); });
test("Chinese and Japanese lines come in sign by sign and get time to be read", () => {
  assert.deepEqual(parts("做一张新年海报，要热闹"), ["做", "一", "张", "新", "年", "海", "报，", "要", "热", "闹"]); assert.deepEqual(parts("Say hello"), ["Say ", "hello"]); assert.deepEqual(parts("2026 作品"), ["2026 ", "作", "品"]); assert.equal(count("把日子印在纸上"), 4); assert.equal(count("made by hand"), 3);
  const p = { lines: ["做一张新年海报，要热闹一点"] }, L = SCORE.ask.len(p, 14), t = SCORE.ask.t(p, L, 14); assert.equal(t.at.length, 13); assert.ok(t.from + t.end <= t.enter, "all of it is typed before return is pressed"); assert.ok(L >= 5, `${L} beats`);
  assert.ok(SCORE.statement.len({ lines: ["把日子印在纸上"], small: ["a", "b"] }) >= 4); assert.deepEqual(SCORE.statement.t({ lines: ["made by hand"] }, 4).step, 0.5);
});
test("a slow film never turns over in tiles", () => { const l = [ALL[0], { scene: "window", pieces: ids(3) }, { scene: "columns", pieces: ids(8) }, ...ALL.slice(-2)], via = (f) => plan(check(reel({ scenes: l }), dir).S.scenes, f).scenes.map((s) => s.via); assert.ok(via(14).includes("blocks")); assert.ok(!via(20).includes("blocks")); });
test("a clip can start at another second in each scene", () => { const l = structuredClone(ALL), k = l.findIndex((s) => s.scene === "window"); assert.ok(k > 0); l[k].pieces = [{ id: "film", start: 7 }, ...ids(2)]; l[k + 1].pieces = ["film"]; l[k + 1].scene = "full"; const { S, errors } = check(reel({ scenes: l, pieces: { ...round, film: { start: 3 } } }), dir); assert.deepEqual(errors, []); assert.equal(S.scenes[k].p.pieces[0].start, 7); assert.equal(S.scenes[k + 1].p.pieces[0].start, 3); });
test("names with accents and other alphabets make clean file names", () => { for (const [name, slug] of [["Mika Sørensen", "mika-sorensen"], ["Hana Dvořáková", "hana-dvorakova"], ["Café Größe & Co.", "cafe-grosse-co"], ["林夏", "林夏"], ["ガラス", "ガラス"], ["!!!", "reel"]]) assert.equal(check(reel({ name }), dir).S.slug, slug); });
test("a film asked for dark is dark in every scene", async () => {
  const { LOOKS, lum } = await import("../scripts/looks.mjs"); for (const [k, v] of Object.entries(LOOKS.afterdark.grounds)) assert.ok(lum(v) < 0.12, `${k} ${v} is ${lum(v).toFixed(2)} bright`);
});
test("long lines are broken where they read best, and the user's own breaks are kept", () => {
  const lines = (format, scene, text, look) => { const l = structuredClone(ALL), k = l.findIndex((s) => s.scene === scene); l[k].text = text; const { S, errors } = check(reel({ scenes: l, format, look }), dir); assert.deepEqual(errors, []); return S.scenes[k].p.lines; };
  assert.deepEqual(lines("16:9", "statement", "Look closer"), ["Look closer"]); assert.deepEqual(lines("16:9", "statement", "One thing, made well"), ["One thing,", "made well"]); assert.deepEqual(lines("16:9", "end", "Got a cat with ambitions? Say hello"), ["Got a cat with ambitions?", "Say hello"]);
  const t = lines("9:16", "statement", "Sixteen posters, 1936 to 1943", "billboard"); assert.ok(t.length >= 2 && Math.max(...t.map((l) => l.length)) <= 16, t.join(" / ")); assert.deepEqual(lines("9:16", "end", "Come see them|in person"), ["Come see them", "in person"]); assert.deepEqual(lines("9:16", "ask", "帮我做一张新年海报，要热闹一点").join(""), "帮我做一张新年海报，要热闹一点"); assert.ok(lines("9:16", "ask", "帮我做一张新年海报，要热闹一点").length > 1);
});
