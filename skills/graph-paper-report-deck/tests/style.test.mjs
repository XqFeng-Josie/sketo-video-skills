// graph-paper-report-deck: the style contract, the one-ink tones in every palette and under overrides,
// the 40 px grid, the square-index limits and cell counting, the line estimates, the speaker size floors,
// escaping, determinism, the demos and the story templates. The Chrome runs are in tests/chrome-*.test.mjs.
//   node --test tests/style.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import style, { PALETTES, tones } from "../scripts/style.mjs";
import { INDEX, FLOORS, cellScale, cardGrid, scanSteps, splitNumber, percentOf, initials } from "../scripts/layouts.mjs";
import { lineCount, measure } from "../scripts/measure.mjs";
import { buildDeck, checkStyle, checkStyleCss, resolveTheme } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { ROOT, FIX } from "./helpers.mjs";

const themeOf = (palette, extra = {}) => resolveTheme({ style: { palette, ...extra } }, style).theme;
const slidesOf = (html) => html.split('<section class="slide"').slice(1).filter((sl) => /^[^>]*data-layout="/.test(sl));
const layoutOf = (sl) => /^[^>]*data-layout="([^"]+)"/.exec(sl)[1];
const NAMES = Object.keys(PALETTES);

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and square-index falls back to bars", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.equal(typeof style.layouts["square-index"], "function");
  assert.deepEqual(style.signature, { "square-index": { fallback: "bars" } });
  assert.ok(NAMES.length >= 4);
  const nf = Object.keys(style.fonts).length;
  assert.ok(nf >= 2 && nf <= 3);
  // Pine is the default; Indigo Riso stays an option; the loud cobalt is last
  assert.equal(NAMES[0], "pine");
  assert.equal(style.defaults.palette, "pine");
  assert.ok(NAMES.includes("indigo"));
  assert.equal(NAMES.at(-1), "cobalt");
  for (const [name, f] of Object.entries(style.fonts)) for (const slot of ["display", "body", "mono"]) assert.ok(existsSync(join(ROOT, f[slot].file)), `${name} ${slot}`);
  for (const file of readdirSync(join(ROOT, "assets/fonts")).filter((x) => x.endsWith(".woff2"))) {
    const stem = file.replace(/(-Regular)?\.woff2$/, "");
    assert.ok(existsSync(join(ROOT, "assets/fonts", `OFL-${stem}.txt`)), `OFL text for ${file}`);
  }
  assert.deepEqual(FLOORS, { body: 32, card: 26, label: 32, role: 24 });
});

test("every palette is one ink on paper: type, blocks and cells in the ink, a pale tint, all readable", () => {
  for (const name of NAMES) {
    const p = PALETTES[name];
    assert.equal(p.ink, p.accent, `${name}: one ink`);
    assert.equal(p.dark, false);
    const t = tones(themeOf(name));
    assert.equal(t.text, p.ink.toUpperCase(), `${name}: the type is the ink, unlifted`);
    assert.equal(t.block, p.accent.toUpperCase(), `${name}: the blocks are the ink, unlifted`);
    assert.ok(contrast(t.text, t.paper) >= 4.5 && contrast(t.text, t.tint) >= 4.5, `${name}: type on paper and tint`);
    assert.ok(contrast(t.soft, t.paper) >= 4.5 && contrast(t.soft, t.tint) >= 4.5, `${name}: soft type`);
    assert.ok(contrast(t.onBlock, t.block) >= 4.5, `${name}: type on a block`);
    assert.equal(t.onBlock, t.paper, `${name}: blocks carry paper-coloured type`);
    assert.ok(contrast(t.block, t.paper) >= 3, `${name}: cells and bars`);
  }
});

test("accent overrides and a brand keep type at 4.5:1 and cells, bars and blocks at 3:1", async () => {
  const themes = [];
  for (const accent of ["#1F2A44", "#F4F1B8", "#FF00AA", "#7A1F35", "#FFFFFF"]) for (const name of NAMES) themes.push([`${name} ${accent}`, resolveTheme({ style: { palette: { name, accent } } }, style).theme]);
  const { theme: branded } = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: join(FIX, "brand-larkfield/brand.json") });
  assert.equal(branded.palette.accent.toUpperCase(), "#A9532C");
  themes.push(["brand", branded]);
  for (const [label, th] of themes) {
    const t = tones(th);
    assert.ok(contrast(t.block, t.paper) >= 3, `${label}: block on paper`);
    assert.ok(contrast(t.onBlock, t.block) >= 4.5, `${label}: type on a block`);
    for (const bg of [t.paper, t.tint]) {
      assert.ok(contrast(t.text, bg) >= 4.5, `${label}: type`);
      assert.ok(contrast(t.soft, bg) >= 4.5, `${label}: soft type`);
    }
  }
});

test("style CSS targets .deck descendants only, with no filter, gradient or pattern ids, in every palette, pairing and density", () => {
  for (const palette of NAMES) for (const fonts of Object.keys(style.fonts)) for (const density of ["speaker", "reading"]) {
    const css = style.css(themeOf(palette, { fonts, density }));
    assert.deepEqual(checkStyleCss(css), [], `${palette}/${fonts}`);
    assert.doesNotMatch(css, /filter\s*:|gradient\(|feTurbulence|https?:|url\(#/, `${palette}/${fonts}`);
  }
});

test("everything sits on the 40 px grid: the grid is one path, cards and steps snap, no SVG ids anywhere", async () => {
  for (const n of [1, 2, 3, 4]) {
    const { cw, g, used } = cardGrid(n);
    assert.equal(cw % 40, 0, `${n} cards: width`);
    assert.equal(g % 40, 0, `${n} cards: gutter`);
    const { widths, xs } = cardGrid(n);
    assert.equal(xs[n - 1] + widths[n - 1], 1800, `${n} cards end on the right margin`);
    for (const x of xs) assert.equal(x % 40, 0);
    for (const v of widths) assert.equal(v % 40, 0);
  }
  for (const [w, h] of [[320, 520], [240, 840], [640, 240], [480, 320]]) for (const seed of [1, 2, 3, 4]) {
    const steps = scanSteps(w, h, seed);
    assert.equal(steps.reduce((a, s) => a + s.h, 0), h, `${w}x${h}: the steps fill the column`);
    for (const s of steps) { assert.equal(s.h % 40, 0); assert.equal(s.w % 40, 0); assert.ok(s.w >= 80 && s.w <= w); }
  }
  const { html } = await buildDeck({ deckPath: join(ROOT, "examples/01/deck.json"), style, brand: false });
  const main = html.slice(html.indexOf("<main"));
  assert.doesNotMatch(main, /\sid="/, "no ids: the overview copies the slides with ids removed");
  for (const sl of slidesOf(html)) {
    assert.equal((sl.match(/class="gp-grid"/g) ?? []).length, 1, "one grid per slide");
    // absolutely placed blocks start on grid lines
    for (const m of sl.matchAll(/class="gp-(?:card|blk|cell|half)[^"]*"[^>]*style="left:(\d+)px;top:(\d+)px;width:(\d+)px;height:(\d+)px/g)) {
      for (const v of m.slice(1, 5)) assert.equal(+v % 40, 0, `${layoutOf(sl)}: ${m[0].slice(0, 80)}`);
    }
  }
});

test("line estimates break where Chrome does, and a highlighted phrase is one unbreakable block", () => {
  const th = themeOf("pine");
  const w = measure(th, "body", "community-", 40) + 4;
  assert.ok(lineCount(th, "body", "community-supported", 40, w / 0.97) <= 2);
  assert.equal(lineCount(th, "body", "Extraordinarily", 60, 100), 99);
  // "one street" highlighted never breaks between its words; the plain words do
  const plain = lineCount(th, "display", "one street", 100, measure(th, "display", "street", 100) * 1.3);
  const marked = lineCount(th, "display", "*one street*", 100, measure(th, "display", "street", 100) * 1.3);
  assert.equal(plain, 2);
  assert.equal(marked, 99);
  // a headline with a highlight is set word by word: a hyphenated word no longer breaks at its hyphen
  const ww = measure(th, "display", "long-", 100) * 1.1;
  assert.ok(lineCount(th, "display", "long-term plan", 100, ww) < lineCount(th, "display", "long-term *plan*", 100, ww));
});

test("numbers: percentages draw a waffle, signs and units split; initials skip honorifics", () => {
  assert.equal(percentOf("37%"), 37);
  assert.equal(percentOf("100%"), 100);
  assert.equal(percentOf("140%"), null);
  assert.equal(percentOf("52 °C"), null);
  assert.deepEqual(splitNumber("£84k"), { pre: "£", core: "84", post: "k" });
  assert.deepEqual(splitNumber("62%"), { pre: "", core: "62", post: "%" });
  assert.equal(initials("Dr Lena Ortiz"), "LO");
});

test("the cover never shows the slide count: with no agenda and no sections it has no numeral block", async () => {
  const dir = mkdtempSync(join(tmpdir(), "gp-cover-"));
  try {
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify({ title: "T", lang: "en", slides: [{ layout: "title", title: "A plain cover" }, { layout: "statement", text: "One" }, { layout: "closing", title: "End" }] }));
    const cover = slidesOf((await buildDeck({ deckPath: p, style, brand: false })).html)[0];
    assert.doesNotMatch(cover, /gp-edition|Pages|>03</);
    assert.match(cover, /scanline column/);
    const { html } = await buildDeck({ deckPath: join(ROOT, "examples/01/deck.json"), style, brand: false });
    assert.match(slidesOf(html)[0], /gp-edition[\s\S]*>Parts<[\s\S]*>03</, "a deck with parts counts them");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ---------------------------------------------------------------- square-index

test("cell counting: `of` gives one cell a unit; else whole numbers up to 16, else a round step", () => {
  assert.deepEqual(cellScale([11, 9, 8], 12), { cells: 12, per: 1 });
  assert.deepEqual(cellScale([6, 5, 4], undefined), { cells: 10, per: 1 });
  assert.deepEqual(cellScale([14, 3], undefined), { cells: 14, per: 1 });
  assert.deepEqual(cellScale([342.5, 118, 64], undefined), { cells: 10, per: 50 });
  assert.deepEqual(cellScale([34, 22, 18], undefined), { cells: 10, per: 5 });
  assert.deepEqual(cellScale([0.42, 0.3], undefined), { cells: 10, per: 0.05 });
  for (const vals of [[1, 2], [99, 3], [1234, 70], [0.5, 2.5], [17, 3], [16000, 200]]) {
    const { cells, per } = cellScale(vals);
    assert.ok(cells >= 10 && cells <= INDEX.cells, `${vals}: ${cells} cells`);
    assert.ok(Math.max(...vals) / per <= cells + 1e-9, `${vals}: fits`);
  }
});

const sigDeck = (density = "speaker") => JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
async function rejects(mutate, re, { slide = 2, density = "speaker" } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gp-reject-"));
  try {
    const d = sigDeck(density);
    mutate(d.slides[slide], d);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), (e) => { assert.match(e.message, re); assert.match(e.message, new RegExp(`^slide ${slide + 1}: square-index: `, "m")); return true; });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("square-index refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(INDEX, { min: 2, max: [6, 5], note: 6, cells: 16, title: 10 });
  await rejects((s) => { s.data.push({ label: "Seventh", value: 1 }); }, /2 to 6 rows in speaker density, got 7/);
  await rejects((s) => { s.data.push({ label: "Sixth", value: 1 }); }, /2 to 5 rows in reading density, got 6/, { density: "reading" });
  await rejects((s) => { s.title = "one two three four five six seven eight nine ten eleven"; }, /the headline is at most 10 words, got 11/);
  await rejects((s) => { s.data[1].note = "one two three four five six seven"; }, /row 2: note is at most 6 words/);
  await rejects((s) => { s.data[0].value = -1; }, /row 1: value must be a number of 0 or more/);
  await rejects((s) => { s.of = 17; }, /of must be a whole number from 2 to 16, got 17/);
  await rejects((s) => { s.of = 12; }, /row 1: value 15 is more than of \(12\)/);
});

test("square-index is checked against its bars fallback: 2 to 8 points, labels of 16 characters", () => {
  const d = sigDeck();
  d.slides[2].data[0].label = "Seventeen letters";
  const { errors } = validate(normalize(d), { style });
  assert.ok(errors.some((e) => /slide 3: bars: data point 1: label at most 16 characters, got 17/.test(e)), errors.join("\n"));
});

test("the fixtures sit exactly at the square-index limits", () => {
  for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
    const s = sigDeck(density).slides[2];
    const w = (t) => t.replace(/\*/g, "").split(/\s+/).length;
    assert.equal(w(s.title), INDEX.title);
    assert.equal(s.data.length, INDEX.max[k]);
    assert.equal(s.of, INDEX.cells);
    for (const d of s.data) { assert.equal(d.label.length, 16); assert.equal(w(d.note), INDEX.note); }
  }
});

test("square-index counts in cells on the grid: filled cells are data marks, a fraction fills part of one", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const sl = slidesOf(html)[3]; // "What shops borrow next", of 12
  const rows = [...sl.matchAll(/<svg class="gp-cells"[^>]*style="left:(\d+)px;top:(\d+)px" width="(\d+)" height="(\d+)"[^>]*>([\s\S]*?)<\/svg>/g)];
  assert.equal(rows.length, 5);
  const filled = rows.map((r) => [...r[5].matchAll(/data-mark="bar"/g)].length);
  assert.deepEqual(filled, [11, 9, 8, 6, 6]);
  for (const r of rows) {
    assert.equal(+r[1] % 40, 0); assert.equal(+r[2] % 40, 0);
    assert.equal(+r[3], 12 * +r[4], "12 cells a row");
  }
  const part = /<rect x="(\d+)" y="\d+" width="([\d.]+)" height="(\d+)" fill="#[0-9A-F]{6}" data-mark="bar"\/>(?![\s\S]*data-mark)/.exec(rows[4][5]);
  assert.ok(+part[2] < +part[3] * 0.6 && +part[2] > +part[3] * 0.4, "5.5: half of the sixth cell");
  assert.match(sl, /Each square = one, out of 12/);
  assert.match(sl, /data-ornament="scanline column"|data-ornament-name="scanline column"/);
});

// ---------------------------------------------------------------- floors

// The family's speaker floors at the schema maxima: single-column text >= 32 px, card bodies >= 26,
// content labels (card titles, dates, values, row titles) >= 32, team roles >= 24. Sizes are set inline,
// so the HTML holds them. Optional fields are checked where a slide has them.
const INLINE = [
  ["title", /class="gp-lede" style="[^"]*font-size:(\d+)px/, FLOORS.body, "optional"],
  ["agenda", /<p class="gp-d" style="font-size:(\d+)px/, FLOORS.body],
  ["statement", /class="gp-d gp-say" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["bullets", /<p style="font-size:(\d+)px/, FLOORS.body],
  ["bignumber", /class="gp-lede[^"]*" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["stats", /class="gp-statl" style="font-size:(\d+)px/, FLOORS.label],
  ["quote", /class="gp-d gp-q" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["quote", /class="gp-who" style="font-size:(\d+)px/, FLOORS.body, "optional"],
  ["image", /class="gp-d gp-cap" style="[^"]*font-size:(\d+)px/, FLOORS.body, "optional"],
  ["closing", /class="gp-lede" style="[^"]*font-size:(\d+)px/, FLOORS.body, "optional"],
  ["closing", /class="gp-blk gp-ink gp-contact"[^>]*><p style="font-size:(\d+)px/, FLOORS.body, "optional"],
  ["columns", /class="gp-cb" style="font-size:(\d+)px/, FLOORS.card],
  ["process", /class="gp-cb" style="font-size:(\d+)px/, FLOORS.card],
  ["timeline", /class="gp-what" style="font-size:(\d+)px/, FLOORS.card],
  ["timeline", /class="gp-d gp-when" style="font-size:(\d+)px/, FLOORS.label],
  ["comparison", /<li[^>]*><p style="font-size:(\d+)px/, FLOORS.card],
  ["columns", /<h3 class="gp-d" style="font-size:(\d+)px/, FLOORS.label],
  ["process", /<h3 class="gp-d" style="font-size:(\d+)px/, FLOORS.label],
  ["comparison", /<h3 class="gp-d" style="font-size:(\d+)px/, FLOORS.label],
  ["team", /<h3 class="gp-d" style="font-size:(\d+)px/, FLOORS.label],
  ["team", /class="gp-role" style="font-size:(\d+)px/, FLOORS.role],
  ["square-index", /class="gp-ilab"[^>]*><p class="gp-d" style="font-size:(\d+)px/, FLOORS.label],
  ["square-index", /class="gp-inote" style="font-size:(\d+)px/, FLOORS.body, "optional"],
  ["square-index", /class="gp-d gp-ival" style="[^"]*font-size:(\d+)px/, FLOORS.label],
];
test("speaker density keeps the family's type floors at the limits, in every palette and pairing", async () => {
  const decks = [join(FIX, "conformance-speaker.json"), join(FIX, "signatures-speaker.json"), join(ROOT, "examples/01/deck.json")];
  for (const deckPath of decks) {
    for (const palette of NAMES) for (const fonts of Object.keys(style.fonts)) {
      const { html } = await buildDeck({ deckPath, style, brand: false, palette, fonts });
      for (const sl of slidesOf(html)) {
        const layout = layoutOf(sl);
        for (const [name, re, min, optional] of INLINE) {
          if (layout !== name) continue;
          const all = [...sl.matchAll(new RegExp(re.source, "g"))];
          assert.ok(all.length || optional, `${deckPath} ${layout}: size found (${re})`);
          for (const m of all) assert.ok(+m[1] >= min, `${deckPath} ${palette}/${fonts} ${layout}: ${m[1]} px < ${min}`);
        }
        // the cover's contents strip, where there is one
        for (const m of sl.matchAll(/class="gp-celltext" style="font-size:(\d+)px/g)) assert.ok(+m[1] >= FLOORS.label, `contents strip ${m[1]} px`);
      }
    }
  }
});

// ---------------------------------------------------------------- escaping, determinism

test("every layout and square-index field is escaped: <, & and quotes never reach the page raw", async () => {
  const X = '<b>x</b> & "q"';
  const N = '<&">';
  const d = {
    title: `Deck ${X}`, footer: `Foot ${X}`, lang: "en", style: { density: "reading" },
    slides: [
      { layout: "title", kicker: `K ${X}`, title: `T ${X} *hi ${X}*`, subtitle: `S ${X}`, footnote: `F ${X}`, body: `B ${X}` },
      { layout: "title", title: "No contents" },
      { layout: "agenda", items: [`A ${X}`, `B ${X}`] },
      { layout: "section", number: N, kicker: '<i>&"', title: `S ${X}` },
      { layout: "statement", kicker: `K ${X}`, text: `S ${X} *em ${X}*` },
      { layout: "bullets", title: `B ${X}`, items: [`I ${X}`, `J ${X}`] },
      { layout: "columns", title: `C ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "bignumber", kicker: `K ${X}`, number: N, label: `L ${X}` },
      { layout: "bignumber", number: "40%", label: `L ${X}` },
      { layout: "stats", title: `S ${X}`, items: [{ value: N, label: `L ${X}` }, { value: "2", label: `M ${X}` }] },
      { layout: "bars", title: `B ${X}`, unit: '<&"word', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "line", title: `L ${X}`, unit: '<&"word', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "timeline", title: `T ${X}`, items: [{ when: '<b>&"', what: `W ${X}` }, { when: "Q2", what: `V ${X}` }] },
      { layout: "process", title: `P ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "comparison", title: `C ${X}`, left: { title: `L ${X}`, items: [`I ${X}`] }, right: { title: `R ${X}`, items: [`J ${X}`] } },
      { layout: "quote", text: `Q ${X}`, who: `W ${X}, role ${X}` },
      { layout: "image", src: "photo.jpg", alt: `A ${X}`, caption: `C ${X}` },
      { layout: "team", title: `T ${X}`, items: [{ name: `N ${X}`, role: `R ${X}` }, { name: "Ann Lee", role: "Editor" }] },
      { layout: "square-index", kicker: '<i>&"', title: `T <b>x</b> & "q"`, unit: '<&"', data: [{ label: '<b>&"', value: 3, note: `N ${X}` }, { label: "two", value: 5 }], footnote: `F ${X}` },
      { layout: "closing", title: `C ${X}`, subtitle: `S ${X}`, contact: `M ${X}` },
    ],
  };
  const dir = mkdtempSync(join(tmpdir(), "gp-esc-"));
  try {
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    const pages = slidesOf(html);
    assert.equal(pages.length, d.slides.length);
    for (const sl of pages) {
      const body = sl.replace(/<aside class="notes"[\s\S]*?<\/aside>/, "");
      assert.doesNotMatch(body, /<b>x|<i>&|<b>&|<&"/, layoutOf(sl));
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

test("the three demos validate: 10-14 slides, square-index, most layouts, different palettes and both densities", () => {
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
    assert.ok(deck.slides.some((s) => s.layout === "square-index"), `${x}: uses square-index`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 10, `${x}: uses most layouts`);
    palettes.add(raw.style.palette); densities.add(raw.style.density ?? "speaker"); fonts.add(raw.style.fonts);
    for (const f of ["prompt.md", "meta.json", "deck.html", "deck.pdf", "contact-sheet.jpg", "cover.png"]) assert.ok(existsSync(join(ex, x, f)), `${x}/${f}`);
    assert.equal(readdirSync(join(ex, x, "slides")).length, deck.slides.length, `${x}: one PNG per slide`);
    assert.ok(readFileSync(join(ex, x, "deck.pdf")).length <= 2.5 * 1024 * 1024, `${x}: PDF at most 2.5 MB`);
  }
  assert.equal(palettes.size, 3);
  assert.ok(palettes.has("pine"), "the default palette is shown");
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
    assert.ok(d.slides.some((s) => s.layout === "square-index"), `${f}: uses square-index`);
    await buildDeck({ deckPath: join(dir, f), style, brand: false });
  }
});
