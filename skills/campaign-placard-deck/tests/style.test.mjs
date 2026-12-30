// campaign-placard-deck: the style contract, the inks in every palette and under overrides, the offset
// as hidden art, the placard limits and fallback, the line estimates, the speaker size floors, escaping,
// determinism, the demos and the story templates. The Chrome runs are in tests/chrome-*.test.mjs.
//   node --test tests/style.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import style, { PALETTES, tones } from "../scripts/style.mjs";
import { PLACARD, FLOORS, splitNumber, initials, pairOf } from "../scripts/layouts.mjs";
import { lineCount, measure, leadFor, offsetPx } from "../scripts/fit.mjs";
import { DISPLAY_MIN } from "../scripts/tones.mjs";
import { buildDeck, checkStyle, checkStyleCss, resolveTheme } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { ROOT, FIX } from "./helpers.mjs";

const themeOf = (palette, extra = {}) => resolveTheme({ style: { palette, ...extra } }, style).theme;
const slidesOf = (html) => html.split('<section class="slide"').slice(1).filter((sl) => /^[^>]*data-layout="/.test(sl));
const layoutOf = (sl) => /^[^>]*data-layout="([^"]+)"/.exec(sl)[1];
const NAMES = Object.keys(PALETTES);

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and placard falls back to statement", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.equal(typeof style.layouts.placard, "function");
  assert.deepEqual(style.signature, { placard: { fallback: "statement" } });
  assert.ok(NAMES.length >= 4);
  const nf = Object.keys(style.fonts).length;
  assert.ok(nf >= 2 && nf <= 3);
  // Mustard (inverted) is the default; the loud cobalt is last
  assert.equal(NAMES[0], "mustard");
  assert.equal(style.defaults.palette, "mustard");
  assert.equal(NAMES.at(-1), "cobalt");
  for (const [name, f] of Object.entries(style.fonts)) for (const slot of ["display", "body", "mono"]) assert.ok(existsSync(join(ROOT, f[slot].file)), `${name} ${slot}`);
  assert.ok(existsSync(join(ROOT, "assets/fonts/CaveatBrush.woff2")));
  for (const file of readdirSync(join(ROOT, "assets/fonts")).filter((x) => x.endsWith(".woff2"))) {
    const stem = file.replace(/(-Medium|-Regular|-Heavy)?\.woff2$/, "").replace(/^ArchivoMarks$/, "Archivo");
    assert.ok(existsSync(join(ROOT, "assets/fonts", `OFL-${stem}.txt`)), `OFL text for ${file}`);
  }
  assert.deepEqual(FLOORS, { body: 32, card: 26, label: 32, role: 24 });
});

test("every palette's inks read: type on paper and field, display type, the offset under it, the brush, the marks", () => {
  for (const name of NAMES) {
    const t = tones(themeOf(name));
    assert.ok(contrast(t.text, t.paper) >= 4.5 && contrast(t.soft, t.paper) >= 4.5, `${name}: type on paper`);
    assert.ok(contrast(t.onField, t.field) >= 4.5, `${name}: small type on the field`);
    assert.ok(contrast(t.type, t.field) >= DISPLAY_MIN, `${name}: display type on the field`);
    assert.ok(contrast(t.head, t.paper) >= DISPLAY_MIN, `${name}: display type on paper`);
    assert.ok(contrast(t.brush, t.field) >= DISPLAY_MIN, `${name}: the brush on the field`);
    assert.ok(contrast(t.mark, t.paper) >= 3 && contrast(t.markOnTrack, t.track) >= 3 && contrast(t.text, t.track) >= 3, `${name}: bars`);
    assert.ok(contrast(t.markOnField, t.field) >= 3, `${name}: stars on the ribbon`);
    // every bundled palette prints its one offset on both grounds
    assert.ok(t.off && contrast(t.type, t.off) >= DISPLAY_MIN, `${name}: the field offset sits 3:1 under the type`);
    assert.ok(t.paperOff && contrast(t.head, t.paperOff) >= DISPLAY_MIN, `${name}: the paper offset sits 3:1 under the headline`);
    for (const [em, off, g] of [[t.em, null, t.paper], [t.emOff, t.paperOff, t.paper], [t.fieldEm, null, t.field], [t.fieldEmOff, t.off, t.field]]) {
      if (!em) continue;
      assert.ok(contrast(em, g) >= DISPLAY_MIN && (!off || contrast(em, off) >= DISPLAY_MIN), `${name}: emphasis ${em}`);
    }
  }
  // Mustard is inverted: dark type on the mustard field, with a red misregistration
  const m = tones(themeOf("mustard"));
  assert.equal(m.type, PALETTES.mustard.accent2.toUpperCase());
  assert.ok(contrast(m.type, "#000000") < contrast(m.type, "#FFFFFF"), "dark type on the mustard field");
  assert.ok(m.off && contrast(m.off, m.field) < 3, "a red offset, not a second dark");
});

test("accent overrides and a brand keep every ink readable, and drop the offset rather than print one that would not read", async () => {
  const themes = [];
  for (const accent of ["#1F2A44", "#F4F1B8", "#FF00AA", "#7A1F35", "#FFFFFF", "#000000"]) for (const name of NAMES) themes.push([`${name} ${accent}`, resolveTheme({ style: { palette: { name, accent } } }, style).theme]);
  const { theme: branded } = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: join(FIX, "brand-larkfield/brand.json") });
  assert.equal(branded.palette.accent.toUpperCase(), "#A9532C");
  themes.push(["brand", branded]);
  for (const [label, th] of themes) {
    const t = tones(th);
    assert.ok(contrast(t.text, t.paper) >= 4.5, `${label}: type`);
    assert.ok(contrast(t.onField, t.field) >= 4.5, `${label}: small type on the field`);
    assert.ok(contrast(t.type, t.field) >= DISPLAY_MIN, `${label}: display on the field`);
    assert.ok(contrast(t.head, t.paper) >= DISPLAY_MIN, `${label}: display on paper`);
    assert.ok(contrast(t.brush, t.field) >= DISPLAY_MIN, `${label}: brush`);
    assert.ok(contrast(t.mark, t.paper) >= 3 && contrast(t.markOnTrack, t.track) >= 3, `${label}: marks`);
    if (t.off) assert.ok(contrast(t.type, t.off) >= DISPLAY_MIN, `${label}: offset`);
    if (t.paperOff) assert.ok(contrast(t.head, t.paperOff) >= DISPLAY_MIN, `${label}: paper offset`);
  }
  // the palette's own extra inks belong to its field: an override derives them again
  const o = tones(resolveTheme({ style: { palette: { name: "mustard", accent: "#1F2A44" } } }, style).theme);
  assert.notEqual(o.brush, PALETTES.mustard.brush.toUpperCase());
});

test("style CSS targets .deck descendants only, with no filter, gradient, blur or external url, in every palette, pairing and density", () => {
  for (const palette of NAMES) for (const fonts of Object.keys(style.fonts)) for (const density of ["speaker", "reading"]) {
    const css = style.css(themeOf(palette, { fonts, density }));
    assert.deepEqual(checkStyleCss(css), [], `${palette}/${fonts}`);
    assert.doesNotMatch(css, /filter\s*:|gradient\(|feTurbulence|https?:|url\(#|box-shadow/, `${palette}/${fonts}`);
    assert.match(css, /@font-face \{ font-family: "Caveat Brush"/);
  }
});

test("the offset is one hard copy: aria-hidden lettered art under the text, the same words, a flat shadow of at most 12 px", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "craft-speaker.json"), style, brand: false });
  const main = html.slice(html.indexOf("<main"));
  assert.doesNotMatch(main, /\sid="/, "no ids: the overview copies the slides with ids removed");
  const heroes = [...main.matchAll(/<div class="cp-hero"[^>]*><div class="([^"]*cp-copy[^"]*)"([^>]*)>([\s\S]*?)<\/div><(\w+) class="[^"]*"[^>]*>([\s\S]*?)<\/\4><\/div>/g)];
  assert.ok(heroes.length >= 8, `${heroes.length} offset headlines`);
  for (const m of heroes) {
    assert.match(m[2], /aria-hidden="true"/);
    assert.match(m[2], /data-lint="art"/);
    assert.match(m[2], /data-under/);
    assert.equal(m[3], m[5], "the copy holds the headline's words");
    const sh = /text-shadow:(\d+)px (\d+)px 0 var\(--cp-(?:paper-)?off\)/.exec(m[2]);
    assert.ok(sh && +sh[1] === +sh[2] && +sh[1] <= 12, "one flat offset, no blur, at most 12 px");
    assert.doesNotMatch(m[2], /,\s*\d+px \d+px/, "a single shadow, never a stack");
  }
  assert.equal(offsetPx(240), 11);
  assert.equal(offsetPx(1000), 12);
});

test("an offset never prints in an ink that would not read: with no offset ink the headline is flat", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-flat-"));
  try {
    // a mid-grey field: the grey headline on paper has no offset ink 3.2:1 from it, so paper headlines print flat
    const t = tones(resolveTheme({ style: { palette: { name: "brick", accent: "#808080" } } }, style).theme);
    assert.equal(t.paperOff, null);
    assert.ok(t.off && contrast(t.type, t.off) >= DISPLAY_MIN);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify({ title: "T", lang: "en", accent: "#808080", style: { palette: "brick" }, slides: [{ layout: "title", title: "Pressed" }, { layout: "placard", text: "Flat words" }, { layout: "closing", title: "End" }] }));
    const pages = slidesOf((await buildDeck({ deckPath: p, style, brand: false })).html);
    assert.match(pages[0], /cp-copy/, "the field keeps its offset");
    assert.doesNotMatch(pages[1], /cp-copy/, "paper headlines print flat");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("display leading comes from the characters a headline has, and opens for the offset", () => {
  const th = themeOf("mustard");
  const caps = leadFor(th, "display", "KEEP THE LIBRARIES OPEN");
  const accents = leadFor(th, "display", "ÉCOLE ÜBER");
  const tails = leadFor(th, "display", "JOIN THE QUEUE");
  const pressed = leadFor(th, "display", "JOIN THE QUEUE", { offset: true, size: 200 });
  assert.ok(caps >= 0.9 && caps < 1);
  assert.ok(accents > caps, "accented capitals open the leading");
  assert.ok(pressed > tails, "the offset opens the leading when tails come close");
  // line estimates break where Chrome does
  const w = measure(th, "body", "community-", 40) + 4;
  assert.ok(lineCount(th, "body", "community-supported", 40, w / 0.97) <= 2);
  assert.equal(lineCount(th, "body", "Extraordinarily", 60, 100), 99);
});

test("numbers split, comparison pairs read as label and value, initials skip honorifics", () => {
  assert.deepEqual(splitNumber("$1.40"), { pre: "$", core: "1.40", post: "" });
  assert.deepEqual(splitNumber("52¢"), { pre: "", core: "52", post: "¢" });
  assert.deepEqual(pairOf("Days open: Seven"), { k: "Days open", v: "Seven" });
  assert.deepEqual(pairOf("Teen nights: Mon – Thu"), { k: "Teen nights", v: "Mon – Thu" });
  assert.equal(pairOf("A sentence: with far too many words after the colon"), null);
  assert.equal(pairOf("No colon here"), null);
  assert.equal(initials("Dr Lena Ortiz"), "LO");
});

test("the cover never shows the slide count, and the footer is never reprinted as its title", async () => {
  const dir = mkdtempSync(join(tmpdir(), "cp-cover-"));
  try {
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify({ title: "A plain cover", footer: "Foot line", lang: "en", slides: [{ layout: "title", title: "A plain cover" }, { layout: "statement", text: "One" }, { layout: "closing", title: "End" }] }));
    const cover = slidesOf((await buildDeck({ deckPath: p, style, brand: false })).html)[0];
    assert.doesNotMatch(cover, />0?3</);
    assert.equal((cover.match(/A plain cover/g) ?? []).length, 2, "the title and its offset copy, not a repeat in the bar");
    assert.equal((cover.match(/Foot line/g) ?? []).length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- placard

const sigDeck = (density = "speaker") => JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
async function rejects(mutate, re, { slide = 1, density = "speaker" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "cp-reject-"));
  try {
    const d = sigDeck(density);
    mutate(d.slides[slide], d);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), (e) => { assert.match(e.message, re); assert.match(e.message, new RegExp(`^slide ${slide + 1}: placard: `, "m")); return true; });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("placard refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(PLACARD, { words: 6, points: 2, pointWords: [16, 24], ribbonWords: 8, ribbonChars: 48 });
  await rejects((s) => { s.text = "one two three four five six seven"; }, /the placard words are at most 6, got 7/);
  await rejects((s) => { s.points.push("A third point."); }, /at most 2 points, got 3/);
  await rejects((s) => { s.points[1] += " extra"; }, /point 2: at most 16 words in speaker density, got 17/);
  await rejects((s) => { s.points[0] += " extra"; }, /point 1: at most 24 words in reading density, got 25/, { density: "reading" });
  await rejects((s) => { s.ribbon = "one two three four five six seven eight nine"; }, /the ribbon is at most 8 words, got 9/);
  await rejects((s) => { s.ribbon = "x".repeat(49); }, /the ribbon is at most 48 characters, got 49/);
  await rejects((s) => { s.points = "one"; }, /points must be a list of short texts/);
});

test("placard is checked against its statement fallback: text of 25 words at most", () => {
  const d = sigDeck();
  d.slides[1].text = Array.from({ length: 26 }, () => "word").join(" ");
  const { errors } = validate(normalize(d), { style });
  assert.ok(errors.some((e) => /slide 2: statement: text at most 25 words, got 26/.test(e)), errors.join("\n"));
});

test("the fixtures sit exactly at the placard limits", () => {
  for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
    const s = sigDeck(density).slides[1];
    const w = (t) => t.trim().split(/\s+/).length;
    assert.equal(w(s.text), PLACARD.words);
    assert.equal(s.points.length, PLACARD.points);
    for (const p of s.points) assert.equal(w(p), PLACARD.pointWords[k]);
    assert.equal(w(s.ribbon), PLACARD.ribbonWords);
    assert.equal(w(s.kicker), 6);
  }
});

test("placard stacks a few words one a line with the offset, and the ribbon repeats only whole lines between stars", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const sl = slidesOf(html)[2]; // "Seven days. One vote."
  assert.match(sl, /Seven<br>days\.<br>One<br>vote\./);
  assert.match(sl, /cp-copy/);
  const rib = /<div class="cp-ribbon[\s\S]*?<\/div>/.exec(sl)[0];
  const lines = [...rib.matchAll(/<p class="cp-m"[^>]*>([^<]*)<\/p>/g)].map((m) => m[1]);
  const stars = (rib.match(/<svg class="cp-star"/g) ?? []).length;
  assert.ok(lines.length >= 1 && lines.every((l) => l === "Yes on 4 · Vote 2 November"));
  assert.equal(stars, lines.length + 1);
  // a placard with no ribbon and no deck footer has no ribbon; six words wrap instead of stacking
  const six = slidesOf(html)[5];
  assert.doesNotMatch(six, /<br>/);
});

// ---------------------------------------------------------------- floors

// The family's speaker floors at the schema maxima: single-column text >= 32 px, card bodies >= 26,
// content labels (card titles, dates, values) >= 32, team roles >= 24. Sizes are set inline.
const INLINE = [
  ["title", /<p class="cp-b cp-abs" style="[^"]*font-size:(\d+)px/, FLOORS.body, "optional"],
  ["agenda", /<p class="cp-bold" style="font-size:(\d+)px/, FLOORS.body],
  ["statement", /class="cp-say cp-d[^"]*"[^>]*style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["bullets", /<p class="cp-b" style="font-size:(\d+)px/, FLOORS.body],
  ["bignumber", /<p class="cp-bold cp-abs" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["stats", /<p class="cp-b" style="font-size:(\d+)px/, FLOORS.label],
  ["quote", /<blockquote class="cp-bold cp-abs" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["closing", /class="cp-b cp-pill cp-abs" style="[^"]*font-size:(\d+)px/, FLOORS.body, "optional"],
  ["columns", /<p class="cp-b" style="font-size:(\d+)px/, FLOORS.card],
  ["process", /<p class="cp-b" style="font-size:(\d+)px/, FLOORS.card],
  ["timeline", /<p class="cp-b" style="font-size:(\d+)px/, FLOORS.card],
  ["timeline", /cp-when" style="font-size:(\d+)px/, FLOORS.label],
  ["comparison", /class="cp-b" style="font-size:(\d+)px/, FLOORS.card],
  ["columns", /<h3 class="cp-d cp-sub[^"]*"[^>]*style="font-size:(\d+)px/, FLOORS.label],
  ["process", /<h3 class="cp-d cp-sub[^"]*"[^>]*style="font-size:(\d+)px/, FLOORS.label],
  ["team", /<h3 class="cp-d cp-sub[^"]*"[^>]*style="font-size:(\d+)px/, FLOORS.label],
  ["team", /<p class="cp-b cp-soft" style="font-size:(\d+)px/, FLOORS.role],
  ["bars", /<p class="cp-b" style="font-size:(\d+)px/, FLOORS.label, "optional"],
  ["placard", /<p class="cp-b cp-abs" style="[^"]*font-size:(\d+)px/, FLOORS.body, "optional"],
];
test("speaker density keeps the family's type floors at the limits, in every palette and pairing", async () => {
  const decks = [join(FIX, "conformance-speaker.json"), join(FIX, "signatures-speaker.json"), join(FIX, "craft-speaker.json"), join(ROOT, "examples/01/deck.json")];
  for (const deckPath of decks) {
    for (const palette of NAMES) for (const fonts of Object.keys(style.fonts)) {
      const { html } = await buildDeck({ deckPath, style, brand: false, palette, fonts });
      for (const sl of slidesOf(html)) {
        const layout = layoutOf(sl);
        const body = sl.replace(/<p[^>]*data-role="footnote"[\s\S]*?<\/p>/g, "");
        for (const [name, re, min, optional] of INLINE) {
          if (layout !== name) continue;
          const all = [...body.matchAll(new RegExp(re.source, "g"))];
          assert.ok(all.length || optional, `${deckPath} ${layout}: size found (${re})`);
          for (const m of all) assert.ok(+m[1] >= min, `${deckPath} ${palette}/${fonts} ${layout}: ${m[1]} px < ${min}`);
        }
      }
    }
  }
});

// ---------------------------------------------------------------- escaping, determinism

test("every layout and placard field is escaped: <, & and quotes never reach the page raw", async () => {
  const X = '<b>x</b> & "q"';
  const N = '<&">';
  const d = {
    title: `Deck ${X}`, footer: `Foot ${X}`, lang: "en", style: { density: "reading" },
    slides: [
      { layout: "title", kicker: `K ${X}`, title: `T ${X} *hi ${X}*`, subtitle: `S ${X}`, footnote: `F ${X}`, body: `B ${X}` },
      { layout: "title", title: "No kicker" },
      { layout: "agenda", items: [`A ${X}`, `B ${X}`] },
      { layout: "section", number: N, kicker: '<i>&"', title: `S ${X}` },
      { layout: "statement", kicker: `K ${X}`, text: `S ${X} *em ${X}*` },
      { layout: "bullets", title: `B ${X}`, items: [`I ${X}`, `J ${X}`] },
      { layout: "columns", title: `C ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "bignumber", kicker: `K ${X}`, number: N, label: `L ${X}` },
      { layout: "stats", title: `S ${X}`, items: [{ value: N, label: `L ${X}` }, { value: "2", label: `M ${X}` }] },
      { layout: "bars", title: `B ${X}`, unit: '<&"word', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "bars", title: `B ${X}`, unit: '<&"word', data: [{ label: '<b>&"', value: -3 }, { label: "two", value: 5 }] },
      { layout: "line", title: `L ${X}`, unit: '<&"word', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "timeline", title: `T ${X}`, items: [{ when: '<b>&"', what: `W ${X}` }, { when: "Q2", what: `V ${X}` }] },
      { layout: "process", title: `P ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "comparison", title: `C ${X}`, left: { title: `L ${X}`, items: [`I ${X}`] }, right: { title: `R ${X}`, items: [`J ${X}`] } },
      { layout: "comparison", title: `C ${X}`, left: { title: `L ${X}`, items: ['<b>: <&"'] }, right: { title: `R ${X}`, items: ['<i>: &"'] } },
      { layout: "quote", text: `Q ${X}`, who: `W ${X}, role ${X}` },
      { layout: "image", src: "photo.jpg", alt: `A ${X}`, caption: `C ${X}` },
      { layout: "team", title: `T ${X}`, items: [{ name: `N ${X}`, role: `R ${X}` }, { name: "Ann Lee", role: "Editor" }] },
      { layout: "placard", kicker: '<i>&"', text: `<b>x</b> & "q"`, points: [`P ${X}`], ribbon: '<b>&"' },
      { layout: "closing", title: `C ${X}`, subtitle: `S ${X}`, contact: `M ${X}` },
    ],
  };
  const dir = mkdtempSync(join(tmpdir(), "cp-esc-"));
  try {
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    const pages = slidesOf(html);
    assert.equal(pages.length, d.slides.length);
    for (const sl of pages) {
      const body = sl.replace(/<aside class="notes"[\s\S]*?<\/aside>/, "");
      assert.doesNotMatch(body, /<b>x|<i>&|<b>&|<&"|<b>:|<i>:/, layoutOf(sl));
    }
    assert.ok((html.match(/&lt;b&gt;x&lt;\/b&gt;/g) ?? []).length >= 30);
    assert.doesNotMatch(html.split("<main")[0], /<b>x/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a build is byte-for-byte deterministic", async () => {
  for (const deckPath of [join(FIX, "signatures-reading.json"), join(FIX, "conformance-speaker.json"), join(ROOT, "examples/01/deck.json")]) {
    const a = await buildDeck({ deckPath, style, brand: false });
    const b = await buildDeck({ deckPath, style, brand: false });
    assert.equal(a.html, b.html, deckPath);
  }
});

// ---------------------------------------------------------------- demos and templates

test("the three demos validate: 10-14 slides, placard, most layouts, different palettes and both densities", () => {
  const ex = join(ROOT, "examples");
  const dirs = readdirSync(ex).filter((x) => /^\d\d$/.test(x));
  assert.deepEqual(dirs, ["01", "02", "03"]);
  const palettes = new Set(), densities = new Set(), fonts = new Set();
  for (const x of dirs) {
    const raw = JSON.parse(readFileSync(join(ex, x, "deck.json"), "utf8"));
    const deck = normalize(raw);
    const { errors, warnings } = validate(deck, { style });
    assert.deepEqual(errors, [], x);
    assert.deepEqual(warnings, [], x);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `${x}: ${deck.slides.length} slides`);
    assert.ok(deck.slides.some((s) => s.layout === "placard"), `${x}: uses placard`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 10, `${x}: uses most layouts`);
    palettes.add(raw.style.palette); densities.add(raw.style.density ?? "speaker"); fonts.add(raw.style.fonts);
    for (const f of ["prompt.md", "meta.json", "deck.html", "deck.pdf", "contact-sheet.jpg", "cover.png"]) assert.ok(existsSync(join(ex, x, f)), `${x}/${f}`);
    assert.equal(readdirSync(join(ex, x, "slides")).length, deck.slides.length, `${x}: one PNG per slide`);
    assert.ok(readFileSync(join(ex, x, "deck.pdf")).length <= 2.5 * 1024 * 1024, `${x}: PDF at most 2.5 MB`);
  }
  assert.equal(palettes.size, 3);
  assert.ok(palettes.has("mustard"), "the default palette is shown");
  assert.equal(fonts.size, 2);
  assert.deepEqual([...densities].sort(), ["reading", "speaker"]);
  assert.ok(existsSync(join(ex, "card.jpg")) && existsSync(join(ex, "card.mp4")));
});

test("the three story templates validate and build", async () => {
  const dir = join(ROOT, "templates");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  assert.equal(files.length, 3);
  for (const f of files) {
    const d = JSON.parse(readFileSync(join(dir, f), "utf8"));
    const { errors, warnings } = validate(normalize(d), { style });
    assert.deepEqual(errors, [], f);
    assert.deepEqual(warnings, [], f);
    assert.ok(d.slides.some((s) => s.layout === "placard"), `${f}: uses placard`);
    await buildDeck({ deckPath: join(dir, f), style, brand: false });
  }
});
