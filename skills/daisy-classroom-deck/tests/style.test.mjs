// daisy-classroom-deck: the style contract, the tones in every palette, the ornaments, the schedule
// limits, escaping, the demos and determinism. No Chrome needed; the Chrome runs are in chrome-*.test.mjs.
//   node --test tests/style.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import style from "../scripts/style.mjs";
import { derive, onFill } from "../scripts/tones.mjs";
import { checkStyle, buildDeck, resolveTheme } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { daisy, daisyStem, forgetMeNot, lavender, leaf, badge, ruledPaper, gingham, pencilLine, pencilArrow, doodleStar, doodleTick, petals, daisyChain } from "../scripts/ornaments.mjs";
import { SCHEDULE, FLOORS } from "../scripts/layouts.mjs";
import { ROOT, FIX, PALETTES, FONTS, withDeck } from "./helpers.mjs";

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and schedule falls back to timeline", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(PALETTES.length >= 4);
  assert.ok(FONTS.length >= 2 && FONTS.length <= 3);
  assert.deepEqual(Object.keys(style.signature), ["schedule"]);
  assert.equal(style.signature.schedule.fallback, "timeline");
  assert.equal(typeof style.layouts.schedule, "function");
  // muted first: the default is the first palette and light; the bright primary-school one is last
  assert.equal(PALETTES[0], style.defaults.palette);
  assert.equal(style.palettes[PALETTES[0]].dark, false);
  assert.equal(PALETTES.at(-1), "crayon");
  assert.ok(Object.values(style.palettes).some((p) => p.dark));
  assert.deepEqual(FLOORS, { single: 32, multi: 26 });
});

test("every palette's text tones read on the ground, on every card stock and on every badge fill", () => {
  for (const name of PALETTES) {
    const { theme } = resolveTheme({ style: { palette: name } }, style);
    const d = derive(theme), p = theme.palette;
    assert.ok(contrast(p.ink, p.ground) >= 7, `${name}: ink on ground`);
    assert.ok(contrast(d.muted, p.ground) >= 4.5, `${name}: muted on ground`);
    assert.ok(contrast(d.accentText, p.ground) >= 4.5, `${name}: accent text on ground`);
    assert.ok(contrast(d.accentDisplay, p.ground) >= 3, `${name}: accent display on ground`);
    for (const [k, c] of d.stocks.entries()) {
      assert.ok(contrast(d.cardInk, c) >= 7, `${name}: card ink on stock ${k}`);
      assert.ok(contrast(d.cardMuted, c) >= 4.5, `${name}: card muted on stock ${k}`);
      assert.ok(contrast(d.cardAccent, c) >= 4.5, `${name}: card accent on stock ${k}`);
    }
    for (const f of d.fills) assert.ok(contrast(onFill(p, f), f) >= 4.5, `${name}: text on badge ${f}`);
  }
});

test("ornaments are real SVG elements marked data-ornament, seeded, with no gradients, filters or ids", () => {
  const c = { petal: "#FFFFFF", centre: "#E2AF3A", line: "#333333", leafC: "#7E9A6B", color: "#7F9EC0", eyeC: "#E2AF3A" };
  const all = [daisy(c), daisyStem(c), forgetMeNot(c), lavender(c), leaf({ ...c, color: "#7E9A6B" }), badge({ ...c, ribbons: true }), ruledPaper(c), gingham(c), pencilLine(), pencilArrow(), doodleStar({ fill: "#E2AF3A" }), doodleTick(), petals(c), daisyChain({ ...c, stops: [100, 400] })];
  for (const svg of all) {
    assert.match(svg, /^<svg class="dc-orn[^"]*" data-ornament data-ornament-name="/);
    assert.doesNotMatch(svg, /Gradient|filter|feTurbulence|\sid="|url\(#/);
  }
  assert.doesNotMatch(badge({ ...c, art: true }), /data-ornament/, "a badge that holds text is art, not an ornament");
  assert.equal(daisy({ ...c, seed: 4 }), daisy({ ...c, seed: 4 }));
  assert.notEqual(daisy({ ...c, seed: 4 }), daisy({ ...c, seed: 5 }));
});

test("text with HTML-special characters is escaped through every layout and every schedule field", async () => {
  const bad = `<i>&"'`;
  const skip = new Set(["layout", "src", "photo", "alt"]);
  const poison = (v, k) => {
    if (typeof v === "string" && !skip.has(k)) { const r = v.replace(/^\S+/, bad); return r.length <= v.length || v.length < bad.length ? r : bad; }
    if (Array.isArray(v)) return v.map((x) => poison(x));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, typeof x === "number" || typeof x === "boolean" ? x : poison(x, kk)]));
    return v;
  };
  await withDeck("conformance-speaker.json", (deck) => {
    const sig = JSON.parse(readFileSync(join(FIX, "signatures-speaker.json"), "utf8")).slides[1];
    deck.title = `${bad} deck`;
    deck.footer = `${bad} footer`;
    deck.slides = [...deck.slides, sig].map((sl) => poison(sl));
  }, async (p) => {
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    assert.ok(!html.includes(bad), "no raw <i>&\"' anywhere in the page");
    assert.ok(!/<i>/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "no <i> element made from user text");
    assert.ok(html.includes("&lt;i&gt;&amp;"), "the text is shown escaped");
    for (const l of [...LAYOUTS]) assert.match(html, new RegExp(`data-layout="${l}"`), l);
    for (const cls of ["dc-time", "dc-what-t", "dc-note"]) assert.match(html, new RegExp(`class="${cls}"[^>]*>&lt;i&gt;&amp;`), `schedule ${cls} escaped`);
  });
});

const n = (k) => Array.from({ length: k }, (_, i) => `word${i}`).join(" ");
async function rejects(mut, re, density = "speaker") {
  await withDeck(`signatures-${density}.json`, (deck) => mut(deck.slides[1]), async (p) => {
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), re);
  });
}

test("schedule refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(SCHEDULE, { min: 3, max: 6, when: 12, what: [6, 9], note: [10, 16] });
  await rejects((s) => { s.items = s.items.slice(0, 2); }, /slide 2: schedule: at least 3 time slots, got 2/);
  await rejects((s) => { s.items[0].when = "9:00 to 10:30am"; }, /slide 2: schedule: slot 1: the time is at most 12 characters, got 15/);
  await rejects((s) => { s.items[1].what = n(7); }, /slide 2: schedule: slot 2: the slot title is at most 6 words in speaker density, got 7/);
  await rejects((s) => { s.items[1].what = n(10); }, /slide 2: schedule: slot 2: the slot title is at most 9 words in reading density, got 10/, "reading");
  await rejects((s) => { s.items[2].note = n(11); }, /slide 2: schedule: slot 3: the note is at most 10 words in speaker density, got 11/);
  await rejects((s) => { s.items[2].note = n(17); }, /slide 2: schedule: slot 3: the note is at most 16 words in reading density, got 17/, "reading");
  await rejects((s) => { s.items[3].note = 42; }, /slide 2: schedule: slot 4: note must be a line of text/);
  // past six the engine's timeline limit (the fallback) refuses it first, naming the slide too
  await rejects((s) => { s.items.push({ when: "4:00", what: "Tidy up" }); }, /slide 2: timeline: items: at most 6 items, got 7/);
  await rejects((s) => { delete s.items[0].what; }, /slide 2: timeline: item 1: what is required/);
});

test("the schedule refuses slots that cannot fit at the floor, rather than shrinking them", async () => {
  // a long unbreakable run cannot wrap into the title column at 32 px (hyphens would be break points)
  await rejects((s) => { s.items[0].what = "Supercalifragilisticexpialidociousandantidisestablishmentarianism"; }, /slide 2: schedule: the slots do not fit on the plan at 32 px/);
  // the same words joined by hyphens break where Chrome breaks them, so they fit
  await withDeck("signatures-speaker.json", (deck) => { deck.slides[1].items[0].what = "Super-cali-fragilistic-expiali-docious"; }, async (p) => { await buildDeck({ deckPath: p, style, brand: false }); });
});

test("the signature fixtures sit exactly at the schedule limits", () => {
  for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
    const deck = JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
    const items = deck.slides[1].items;
    assert.equal(items.length, SCHEDULE.max, density);
    for (const it of items) {
      assert.equal(it.when.length, SCHEDULE.when, `${density}: ${it.when}`);
      assert.equal(it.what.split(/\s+/).length, SCHEDULE.what[k], `${density}: ${it.what}`);
      assert.equal(it.note.split(/\s+/).length, SCHEDULE.note[k], `${density}: ${it.note}`);
    }
  }
});

test("each demo deck.json validates, has 10-14 slides and uses the signature", () => {
  const ex = join(ROOT, "examples");
  const dirs = readdirSync(ex).filter((d) => /^\d\d$/.test(d));
  assert.equal(dirs.length, 3, "three demos");
  const palettes = new Set(), densities = new Set();
  for (const d of dirs) {
    const raw = JSON.parse(readFileSync(join(ex, d, "deck.json"), "utf8"));
    const deck = normalize(raw);
    const { errors } = validate(deck, { style });
    assert.deepEqual(errors, [], d);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `${d}: 10-14 slides`);
    assert.ok(deck.slides.some((s) => s.layout === "schedule"), `${d}: uses schedule`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 10, `${d}: uses most layouts`);
    palettes.add(raw.style.palette); densities.add(raw.style.density);
    for (const f of ["prompt.md", "deck.html", "deck.pdf", "contact-sheet.jpg", "meta.json"]) assert.ok(existsSync(join(ex, d, f)), `${d}/${f}`);
    assert.ok(readdirSync(join(ex, d, "slides")).length === deck.slides.length, `${d}: a PNG per slide`);
    assert.ok(readFileSync(join(ex, d, "deck.pdf")).length <= 2.5 * 1024 * 1024, `${d}: PDF at most 2.5 MB`);
  }
  assert.equal(palettes.size, 3, "different palettes");
  assert.equal(densities.size, 2, "both densities");
  for (const f of ["card.jpg", "card.mp4", "ornaments.jpg"]) assert.ok(existsSync(join(ex, f)), f);
});

test("a build is byte-for-byte deterministic", async () => {
  for (const deckPath of [join(ROOT, "examples/01/deck.json"), join(FIX, "signatures-reading.json"), join(FIX, "conformance.json")]) {
    const a = await buildDeck({ deckPath, style, brand: false });
    const b = await buildDeck({ deckPath, style, brand: false });
    assert.equal(a.html, b.html, deckPath);
  }
});

test("a symbol counts at least the engine stand-in's advance (★ 1.04 em), never the style's flat average", async () => {
  const m = await import("../scripts/layouts.mjs");
  assert.equal(m.lines("★★★★★★★★★★", 100, 1000, 0.5), 99, "10 stars at 1.04 em run past 930 px");
  assert.equal(m.lines("abcdefghij", 100, 1000, 0.5), 1);
});

test("the closing contact goes through ctx.contact (never broken at a hyphen) and refuses, naming the slide, what cannot fit at the floor", async () => {
  const { resolveTheme, contactHtml, esc, inline, initials, DeckError } = await import("../scripts/deck/build.mjs");
  const { theme } = resolveTheme({ slides: [] }, style);
  const ctx = { theme, esc, inline, contact: contactHtml, initials, index: 9, total: 9, deck: { title: "T", slides: [] }, layout: "closing", chart: { fmt: String }, img: (x) => x, ornament: () => "", step: () => "", textWidth: () => 0 };
  const close = (contact) => style.layouts.closing({ layout: "closing", title: "Thanks", contact }, ctx);
  assert.ok(close("hello@north-harbour-tool-library-and-repair-cafe.example.org").includes('<span style="white-space:nowrap">north-harbour-tool-library-and-repair-cafe.example.org</span>'));
  assert.throws(() => close(`hello@${"north-harbour-".repeat(9)}example.org`), (e) => e instanceof DeckError && /^slide 9 \(closing\): the contact/.test(e.message));
});
