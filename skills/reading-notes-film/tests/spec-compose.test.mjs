import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validate, publicDomainEntry, missingHandChars } from "../scripts/spec.mjs";
import { compose } from "../scripts/compose.mjs";
import { plan, view, inside } from "../scripts/plan.mjs";
import { resolvePalette, PALETTES } from "../scripts/palettes.mjs";
import { loadBrand, withBrand } from "../scripts/brand.mjs";
import { BRAND_SUPPORT, fromBrand } from "../scripts/brand-map.mjs";

const spec = (n) => JSON.parse(readFileSync(new URL(`./fixtures/specs/${n}.json`, import.meta.url), "utf8"));
const BRANDS = join(import.meta.dirname, "..", "..", "_shared", "test", "fixtures", "brands");

test("every bundled palette passes its own contrast checks; a weak custom one fails", () => {
  for (const k of Object.keys(PALETTES)) assert.deepEqual(resolvePalette(k).problems, [], k);
  const bad = resolvePalette({ paper: "#F4EFE6", ink: "#9A9A9A" });
  assert.ok(bad.problems.some((p) => /book's type/.test(p)));
  assert.ok(resolvePalette("neon").problems[0].includes("unknown palette"));
});

test("public-domain list: title and author must both match; a translation must be the listed one", () => {
  assert.ok(publicDomainEntry({ title: "Walden", author: "Henry David Thoreau" }));
  assert.ok(publicDomainEntry({ title: "Moby Dick", author: "Melville" }));
  assert.equal(publicDomainEntry({ title: "Walden", author: "Someone Else" }), null);
  assert.equal(publicDomainEntry({ title: "Meditations", author: "Marcus Aurelius" }), null, "no translator given: a modern translation may be in copyright");
  assert.ok(publicDomainEntry({ title: "Meditations", author: "Marcus Aurelius", translator: "Meric Casaubon" }));
  assert.ok(publicDomainEntry({ title: "浮生六记", author: "沈复" }));
});

test("focus mode is the default for books not known to be public domain; full mode needs PD and context", () => {
  const r = validate({ book: { title: "The Quiet Year", author: "Mara Ellison" }, passages: [{ text: "A." }, { text: "B." }, { text: "C." }] });
  assert.equal(r.spec.books[0].mode, "focus");
  const pd = validate({ book: { title: "Walden", author: "Henry David Thoreau" }, passages: [{ text: "To be awake is to be alive.", context: "Moral reform is the effort to throw off sleep. To be awake is to be alive. I have never yet met a man." }] });
  assert.equal(pd.spec.books[0].mode, "full");
  const stated = validate({ mode: "full", book: { title: "My Grandmother's Diary", author: "Ada Brook", publicDomain: true }, passages: [{ text: "x y z.", context: "a x y z. b" }] });
  assert.deepEqual(stated.problems, []);
  assert.equal(stated.spec.books[0].pd, "stated");
});

test("defaults: Chinese gets vermilion, Song type, the WenKai hand, vertical for classics and horizontal otherwise", () => {
  const v = validate(spec("zh-vertical")).spec, h = validate(spec("zh-horizontal")).spec;
  assert.equal(v.lang, "zh"); assert.equal(v.setting, "vertical"); assert.equal(v.face, "song"); assert.equal(v.hand, "lxgw-wenkai"); assert.equal(v.palette.key, "vermilion");
  assert.equal(h.setting, "horizontal");
  assert.equal(v.name, "reading-notes-zh");
  assert.equal(validate(spec("year")).spec.name, "read-in-2026");
});

test("hand coverage: accents are written, curly quotes mapped, a star is not", () => {
  assert.deepEqual(missingHandChars("ça — “yes” café", "caveat"), []);
  assert.deepEqual(missingHandChars("★", "caveat"), ["★"]);
  assert.deepEqual(missingHandChars("页", "lxgw-wenkai"), ["页"]);
});

test("compose: one-book opens on the title page, a book-club card spread, ends on the colophon", () => {
  const s = validate(JSON.parse(readFileSync(new URL("./fixtures/specs/book-club.json", import.meta.url), "utf8"))).spec;
  const wide = compose(s, "16:9"), tall = compose(s, "9:16");
  assert.equal(wide.spreads[0].right.kind, "title");
  assert.equal(wide.spreads.at(-1).right.kind, "colophon");
  assert.equal(wide.beats[0].type, "open");
  assert.ok(wide.beats.some((b) => b.type === "card"));
  assert.ok(tall.spreads[1].right.marks.some((m) => m.type === "card"), "portrait: the card lies on the right page");
  const col = wide.spreads.at(-1).right.lines.map((l) => l.text).join(" ");
  assert.match(col, /Persuasion/); assert.match(col, /Jane Austen/); assert.match(col, /Larkhill Reading Circle/);
  const notes = wide.spreads.flatMap((sp) => [sp.left, sp.right]).flatMap((p) => p.marks ?? []).filter((m) => m.type === "note");
  assert.deepEqual(notes.map((n) => n.text), ["Q1. Why a letter and not a word?", "Q2. Eight and a half years - who changed?"]);
});

test("compose: folios rise through the book, versos even and rectos odd", () => {
  const s = validate({ book: { title: "Walden", author: "Henry David Thoreau" }, passages: [{ text: "One.", page: 113 }, { text: "Two." }, { text: "Three." }, { text: "Four.", page: 40 }] }).spec;
  const c = compose(s, "16:9");
  const folios = c.spreads.slice(1, -1).flatMap((sp) => [sp.left, sp.right]).filter((p) => p.passage).map((p) => p.folio);
  for (let i = 1; i < folios.length; i++) assert.ok(folios[i] > folios[i - 1], folios.join(","));
});

// A stand-in for the page renderer's report: every passage on its page at a fixed place.
function fakeReport(composed) {
  const pages = [];
  composed.spreads.forEach((sp, si) => ["left", "right"].forEach((side) => {
    const p = sp[side]; if (!p) return;
    const off = side === "left" ? -1100 : 0;
    pages.push({ spread: si, side, kind: p.kind, size: 31, lines: [], tabs: [], marks: (p.marks ?? []).map((m) => {
      const box = m.type === "note" ? { x0: 860, x1: 1060, y0: 600, y1: 700 } : { x0: 280, x1: 820, y0: 600, y1: 760 };
      return { id: m.id, type: m.type, passage: m.passage, natural: 2, box, world: { x0: box.x0 + off, x1: box.x1 + off, y0: box.y0, y1: box.y1 } };
    }) });
  }));
  return { pages };
}

test("plan: beats in order, turns between spreads, every mark timed, the passage in frame at a readable size", () => {
  const s = validate({ book: { title: "Walden", author: "Henry David Thoreau" }, reader: { name: "Ines Varga" }, passages: [{ text: "Time is but the stream I go a-fishing in.", note: "yes" }, { text: "To be awake is to be alive." }, { text: "Simplicity, simplicity, simplicity!" }] }).spec;
  for (const f of ["16:9", "9:16", "4:5"]) {
    const c = compose(s, f), p = plan({ spec: s, format: f, composed: c, report: fakeReport(c) });
    assert.deepEqual(p.untimed, [], f);
    assert.equal(p.turns.length, c.spreads.length - 1, f);
    for (let i = 1; i < p.camera.length; i++) assert.ok(p.camera[i].t > p.camera[i - 1].t, `${f}: camera keys in time order`);
    for (const fr of p.framing.filter((x) => !x.note)) {
      assert.ok(inside(fr.box, view(fr.cam, p.W, p.H), 14), `${f}: ${fr.passage} in frame`);
      assert.ok(fr.size * fr.cam.z >= 0.026 * Math.min(p.W, p.H), `${f}: type size`);
    }
    assert.ok(p.duration > 15 && p.duration < 60, `${f}: ${p.duration}`);
    assert.ok(p.sounds.some((x) => x.kind === "turn") && p.sounds.some((x) => x.kind === "write"));
  }
});

test("plan: narration stretches a passage to its clip", () => {
  const s = validate({ book: { title: "Walden", author: "Henry David Thoreau" }, passages: [{ text: "To be awake is to be alive." }] }).spec;
  const c = compose(s, "16:9"), r = fakeReport(c);
  const a = plan({ spec: s, format: "16:9", composed: c, report: r });
  const b = plan({ spec: s, format: "16:9", composed: compose(s, "16:9"), report: r, voice: { clips: [{ id: "p1", file: "audio/p1.mp3", duration: 9 }] } });
  assert.ok(b.duration > a.duration + 4);
  assert.equal(b.voiceAt[0].id, "p1");
});

test("brand.json maps to a palette that passes the palette checks", async () => {
  assert.equal(BRAND_SUPPORT, "accent");
  for (const name of ["larkfield", "saas-blue", "acid-lime"]) {
    const b = await loadBrand({ flag: join(BRANDS, name, "brand.json"), skill: { paper: "#F5F0E4", lightOnly: true }, log: () => {} });
    const s = withBrand({}, fromBrand(b));
    assert.deepEqual(resolvePalette(s.palette).problems, [], name);
  }
  const b = await loadBrand({ flag: join(BRANDS, "larkfield", "brand.json"), log: () => {} });
  assert.equal(withBrand({ palette: "lamplight" }, fromBrand(b)).palette, "lamplight", "the user's palette wins");
});
