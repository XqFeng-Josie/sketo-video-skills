// The parts that need no browser: the input checks, the deal, the timeline, the flash meter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { check, curl, KINDS, realPaper } from "../scripts/spec.mjs";
import { contrast, LOOKS, resolveLook } from "../scripts/looks.mjs";
import { deal, printed } from "../scripts/deal.mjs";
import { cut, film, spread } from "../scripts/plan.mjs";
import { flashing, FLASH } from "../scripts/checks.mjs";
import { placeSong } from "../scripts/sound.mjs";

const lines = (n, holds = []) => Array.from({ length: n }, (_, i) => ({ as: KINDS[i % KINDS.length], text: `Number ${i} says {} and leaves`, ...(holds.includes(i) ? { hold: true } : {}) }));
const good = (over = {}) => ({ phrase: "she said yes", lines: lines(44, [13, 26]), last: { headline: "‘{}’|and so did he" }, ...over });
const errs = (over) => check(good(over)).errors.join("\n");

test("a plain spec passes, with sensible defaults", () => {
  const r = check(good()); assert.deepEqual(r.errors, []); assert.equal(r.S.format, "16:9"); assert.equal(r.S.ending, "front"); assert.equal(r.S.look.name, "newsprint"); assert.equal(r.S.name, "she-said-yes");
});
test("every problem is listed at once, by the line it is on", () => {
  const l = lines(44); l[3].text = "no phrase here"; l[9].as = "poem"; l[5].hold = true; const e = errs({ lines: l, format: "2:1", look: "neon" });
  for (const want of ["lines[3].text needs {} exactly once", 'lines[9].as "poem"', "lines[5] can't hold", 'format "2:1"', 'look "neon"']) assert.ok(e.includes(want), `${want}\n${e}`);
});
test("the phrase is marked, never typed out as well", () => { const l = lines(44); l[2].text = "She said yes when he said {}"; assert.match(errs({ lines: l }), /spells the phrase out/); });
test("a phrase too long to read in a flash is refused", () => { assert.match(errs({ phrase: "this is a very long phrase that nobody could read" }), /fifteenth of a second/); });
test("real newspapers are refused in mastheads and in lines; invented ones pass", () => {
  assert.match(errs({ last: { headline: "‘{}’", name: "The New York Times" } }), /real newspaper/); assert.match(errs({ last: { headline: "‘{}’", name: "Daily News" } }), /real newspaper/); assert.match(errs({ last: { headline: "‘{}’", name: "人民日报" } }), /real newspaper/);
  const l = lines(44); l[2].text = "The Wall Street Journal reports {} again"; assert.match(errs({ lines: l }), /real news outlet/);
  assert.equal(realPaper("The Daily Shrug", true), null); assert.equal(realPaper("Out in the sun, he said"), null);
  for (const f of ["town", "work", "love", "sport", "home", "zh"]) for (const n of JSON.parse(readFileSync(new URL(`../assets/desks/${f}.json`, import.meta.url))).names) assert.equal(realPaper(n, true), null, n);
});
test("a third of one kind, too few kinds, repeats and crowded holds are refused", () => {
  assert.match(errs({ lines: lines(44).map((l) => ({ ...l, as: "head" })) }), /at least 6/); const l = lines(44); l[20].text = l[4].text; assert.match(errs({ lines: l }), /lines\[20\] repeats lines\[4\]/);
  assert.match(errs({ lines: lines(44, [13, 14]) }), /too close together/); assert.match(errs({ lines: lines(44, [40]) }), /too near the end/);
});
test("quotes are set as printed ones", () => { assert.equal(curl(`"It's fine," he said... 'yes'`), "“It’s fine,” he said… ‘yes’"); });
test("every look reads: ink on paper 9:1, ink on marker 7:1; a dark or faint one is refused", () => {
  for (const k of Object.keys(LOOKS)) assert.deepEqual(resolveLook(k).errors, [], k); assert.ok(Object.keys(LOOKS).length >= 4);
  assert.match(resolveLook({ paper: "#222222" }).errors.join(), /too dark/); assert.match(resolveLook({ mark: "#3A2A9A" }).errors.join(), /hard to read/); assert.match(resolveLook({ ink: "#999999" }).errors.join(), /too faint/);
  assert.ok(contrast(LOOKS.newsprint.ink, LOOKS.newsprint.mark) > 10);
});
test("pages that follow each other never share a paper, and the days are real days", () => {
  const { S } = check(good()), D = deal(S), order = [D.open, ...D.acts.flatMap((a) => [...a.pages, ...(a.hold ? [a.hold.page] : [])])];
  for (let i = 1; i < order.length; i++) assert.notEqual(D.pages[order[i]].set, D.pages[order[i - 1]].set, `pages ${i - 1} and ${i}`);
  assert.equal(printed(new Date(Date.UTC(2027, 0, 1))), "Friday, January 1, 2027"); assert.equal(printed(new Date(Date.UTC(2026, 11, 31)), true), "2026年12月31日　星期四");
});
test("the author's closing lines are the ones that get read as the film slows down", () => { const { S } = check(good()), D = deal(S), tail = D.acts.at(-1).pages.slice(-6).map((p) => D.pages[p].line); assert.deepEqual(tail, [38, 39, 40, 41, 42, 43]); });
test("years run forward from the first to the last", () => { const { S } = check(good({ years: [1926, 2026] })), D = deal(S), y = D.pages.filter((p) => !p.last).map((p) => +p.date.match(/\d{4}/)[0]); assert.ok(y[0] <= 1927 && y.at(-1) >= 2024); for (let i = 1; i < y.length; i++) assert.ok(y[i] >= y[i - 1]); });
test("spread keeps every page at its least length and fills the time exactly", () => { for (const f of [40, 47, 63]) { const s = spread(Array(20).fill(2), f); assert.equal(s.reduce((a, b) => a + b), f); assert.ok(Math.min(...s) >= 2); } });
test("front: the cuts slow down, the last page is held close, then the camera leaves gently", () => {
  const { S } = check(good()), D = deal(S), c = cut({ ending: "front", ...D }), f = film(c, { ending: "front", box: { x: 518, y: 540, w: 884 }, rest: { x: 900, y: 300, z: 0.6, rot: -0.02 } }), fast = c.seg.filter((s) => s.what === "fast");
  assert.deepEqual(fast.slice(-6).map((s) => s.to - s.from), [3, 3, 4, 5, 7, 9]); assert.ok(c.away - c.land >= 36);
  for (let i = c.land; i < c.away; i++) { assert.equal(f.frames[i].x, 960); assert.equal(f.frames[i].y, 540); } for (let i = 1; i < f.frames.length; i++) assert.ok(Math.abs(Math.log(f.frames[i].z / f.frames[i - 1].z)) < 0.02);
});
test("stop: full speed to the last cut, then one page for over a second while the camera leans in", () => {
  const { S } = check(good({ ending: "stop", lines: lines(44) })), D = deal(S), c = cut({ ending: "stop", ...D }), f = film(c, { ending: "stop", box: { x: 518, y: 540, w: 884 } });
  assert.ok(c.seg.slice(0, -1).every((s) => s.to - s.from === 2)); assert.ok(c.total - c.land >= 40); assert.ok(f.frames.at(-1).z / f.frames[c.land].z > 1.03);
});
test("with a song every turn falls on a beat", () => {
  const { S } = check(good()), D = deal(S), step = 15.55, c = cut({ ending: "front", ...D, beat: (n) => n * step }), near = (f) => Math.abs(f - Math.round(f / step) * step);
  for (const s of c.seg.filter((s, i) => i && (s.what !== "fast" || c.seg[i - 1].what !== "fast"))) assert.ok(near(s.from) <= 0.51, `${s.what} at ${s.from}`); assert.ok(c.seg.every((s) => s.to - s.from >= 2));
});
test("the song starts so the landing meets its strongest bar line, and a short song is refused", () => {
  const beats = Array.from({ length: 80 }, (_, i) => 0.2 + i * 0.5), song = { beats, downbeats: beats.filter((_, i) => i % 4 === 0), strong: [beats[40]], bpm: 120, end: 40.5 };
  assert.equal(placeSong(song, 20, 4), 20); assert.match(placeSong({ ...song, beats: beats.slice(0, 12), end: 6 }, 20, 4).error, /too short/);
});
test("the flash meter: a still picture is calm, a strobe is not, small flicker is counted by its size", () => {
  const still = Array.from({ length: 60 }, () => Array(100).fill(0.8)), strobe = still.map((g, i) => g.map(() => (i % 4 < 2 ? 0.8 : 0.3))), corner = still.map((g, i) => g.map((v, c) => (c < 10 && i % 4 < 2 ? 0.3 : v)));
  assert.equal(flashing(still).share, 0); assert.equal(flashing(strobe).share, 1); assert.ok(Math.abs(flashing(corner).share - 0.1) < 1e-9); assert.ok(FLASH.share <= 0.25);
});
