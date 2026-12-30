// gallery-essay-deck: the style contract, tones in every palette and under accent overrides and brand
// grounds, the CSS, the wrap estimate, the wall label's own limits and rendering, speaker size floors,
// escaping, determinism, the demos and the story templates; plus one Chrome test that reads the computed
// font sizes. The full Chrome check runs live in chrome-*.test.mjs.
//   node --test tests/style.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import style, { PALETTES, FONTS, tones } from "../scripts/style.mjs";
import { FLOORS, WALL_LABEL_LIMITS } from "../scripts/layouts.mjs";
import { lineCount, runW } from "../scripts/fit.mjs";
import { buildDeck, checkStyle, checkStyleCss, resolveTheme } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { ROOT, FIX, T, chrome } from "./helpers.mjs";

const themeOf = (palette, extra = {}) => resolveTheme({ style: { palette, ...extra } }, style).theme;
const slidesOf = (html) => html.split('<section class="slide"').slice(1).filter((sl) => /^[^>]*data-layout="/.test(sl));
const layoutOf = (sl) => /^[^>]*data-layout="([^"]+)"/.exec(sl)[1];

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and wall-label falls back to quote", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.equal(typeof style.layouts["wall-label"], "function");
  assert.deepEqual(style.signature, { "wall-label": { fallback: "quote" } });
  const names = Object.keys(style.palettes);
  assert.ok(names.length >= 4);
  const nf = Object.keys(style.fonts).length;
  assert.ok(nf >= 2 && nf <= 3);
  // muted first: walnut leads and is the default (owner ruling), navy (the original) is kept, vermilion is last
  assert.equal(names[0], "walnut");
  assert.equal(style.defaults.palette, "walnut");
  assert.ok(names.includes("navy"));
  assert.equal(names.at(-1), "vermilion");
  assert.equal(style.defaults.fonts, "gallery");
  assert.equal(FONTS.gallery.display.family, "Newsreader");
  for (const f of Object.values(style.fonts)) {
    // the display face is a real italic file, never a roman slanted by the browser
    assert.equal(f.display.style, "italic");
    assert.match(f.display.file, /Italic\.woff2$/);
    assert.ok(f.mono, "every pairing has the typed mono");
    for (const slot of ["display", "body", "mono"]) {
      assert.ok(existsSync(join(ROOT, f[slot].file)), f[slot].file);
      assert.ok(f[slot].file.endsWith(".woff2"), f[slot].file);
      const base = f[slot].file.split("/").pop().replace(/(-Italic|-Regular)?\.woff2$/, "");
      assert.ok(existsSync(join(ROOT, "assets/fonts", `OFL-${base}.txt`)), `OFL text for ${base}`);
    }
  }
});

test("every palette's tones read, and so do accent overrides (dark and very light) and white and dark brand grounds", () => {
  const check = (name, t, inkMin = 7) => {
    assert.ok(contrast(t.ink, t.ground) >= inkMin, `${name}: ink on the field ${contrast(t.ink, t.ground).toFixed(2)}`);
    assert.ok(contrast(t.text, t.ground) >= 4.5, `${name}: quiet text`);
    assert.ok(contrast(t.acc, t.ground) >= 4.5, `${name}: typed labels in the accent`);
    assert.ok(contrast(t.accDisplay, t.ground) >= 3, `${name}: accent display numerals`);
    assert.ok(contrast(t.mark, t.ground) >= 3, `${name}: bar marks`);
    assert.ok(contrast(t.markHi, t.ground) >= 3, `${name}: the highlighted bar and the line`);
    assert.ok(contrast(t.rule, t.ground) >= 1.8, `${name}: hairlines show`);
    assert.ok(contrast(t.frame, t.ground) >= 2.5, `${name}: the frame shows`);
  };
  for (const name of Object.keys(PALETTES)) check(name, tones(themeOf(name)), name === "vermilion" ? 5.5 : 7);
  for (const accent of ["#1F2A44", "#F4F1B8", "#A9532C"]) check(`accent ${accent}`, tones(themeOf("walnut", { palette: { name: "walnut", accent } })));
  check("white ground", tones(themeOf("walnut", { palette: { name: "walnut", ground: "#FFFFFF", ink: "#111111", accent: "#0057B8", muted: "#444444" } })));
  check("dark ground", tones(themeOf("walnut", { palette: { name: "walnut", ground: "#1B1D22", ink: "#F2EFE8", accent: "#C99B44", dark: true } })));
});

test("style CSS targets .deck descendants only, with no filter, gradient or shadow; italic only for the bundled italics", () => {
  for (const palette of Object.keys(PALETTES)) {
    for (const fonts of Object.keys(style.fonts)) {
      for (const density of ["speaker", "reading"]) {
        const css = style.css(themeOf(palette, { fonts, density }));
        assert.deepEqual(checkStyleCss(css), [], `${palette}/${fonts}`);
        assert.doesNotMatch(css, /filter\s*:|gradient\(|box-shadow|text-shadow|oblique|border-radius:\s*[1-9]\d*px/, `${palette}/${fonts}`);
        assert.match(css, /font-synthesis: none/);
        assert.match(css, /\.ge-d \{[^}]*font-style: italic/);
      }
    }
  }
  // a brand display face (no italic file) is set upright, never slanted
  const th = themeOf("walnut");
  const branded = { ...th, fonts: { ...th.fonts, display: { ...th.fonts.display, family: "Syne", brand: true, style: "normal" } } };
  const css = style.css(branded);
  assert.doesNotMatch(css, /font-style: italic/);
});

test("the wrap estimate breaks after hyphens, slashes and dashes, the way Chrome does", () => {
  const th = themeOf("walnut");
  assert.ok(lineCount(th, "body", "Weighbridge-and-sales-ledger records", 40, 300) < 99);
  assert.equal(lineCount(th, "body", "Weighbridgeandsalesledgerrecords", 40, 300), 99);
  assert.ok(runW(th, "body", "co-op/print-shop", 40) < runW(th, "body", "coopprintshop", 40));
  assert.equal(lineCount(th, "display", "one two", 20, 1000), 1);
  // the mono is monospaced
  assert.ok(Math.abs(runW(th, "mono", "iiii", 40) - runW(th, "mono", "MMMM", 40)) < 1);
});

// ---------------------------------------------------------------- wall-label

const sigDeck = (f = "signatures-speaker.json") => JSON.parse(readFileSync(join(FIX, f), "utf8"));
async function rejects(mutate, re, { slide = 1, file } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "ge-reject-"));
  try {
    const d = sigDeck(file);
    mutate(d.slides[slide], d);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), (e) => { assert.match(e.message, re); assert.match(e.message, new RegExp(`^slide ${slide + 1}: wall-label: `, "m")); return true; });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("wall-label refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(WALL_LABEL_LIMITS, { lines: 3, lineWords: 8, provenance: [20, 30], comment: 20 });
  await rejects((s) => { s.lines = "Saturday"; }, /lines must be a list of short texts/);
  await rejects((s) => { s.lines.push("One more line"); }, /at most 3 lines, got 4/);
  await rejects((s) => { s.lines[1] = "one two three four five six seven eight nine"; }, /line 2 at most 8 words, got 9/);
  await rejects((s) => { s.provenance = `${s.provenance} more`; }, /provenance at most 20 words, got 21/);
  await rejects((s) => { s.provenance = Array(31).fill("word").join(" "); }, /provenance at most 30 words, got 31/, { file: "signatures-reading.json" });
  await rejects((s) => { s.comment = Array(21).fill("word").join(" "); }, /comment at most 20 words, got 21/);
  await rejects((s) => { s.comment = 3; }, /comment must be text/);
  await rejects((s) => { s.who = "one two three four five six seven eight nine"; }, /who \(the object's name\) at most 8 words, got 9/);
});

test("wall-label is checked against its quote fallback: text at most 40 / 70 words", () => {
  const d = sigDeck();
  d.slides[1].text += " More.";
  const { errors } = validate(normalize(d), { style });
  assert.ok(errors.some((e) => /slide 2: quote: text at most 40 words, got 41/.test(e)), errors.join("\n"));
});

test("wall-label draws the framed object and the typed museum label beside it", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const s = slidesOf(html);
  assert.equal(layoutOf(s[1]), "wall-label");
  const fr = /class="ge-frame ge-object" style="left:96px;top:80px;width:(\d+)px;height:(\d+)px/.exec(s[1]);
  assert.ok(fr && +fr[1] >= 1000 && +fr[2] >= 800, "the frame is large");
  assert.match(s[1], /<p class="ge-kick"[^>]*>From the front page, 1931<\/p><p class="ge-d ge-say"/);
  assert.match(s[1], /<div class="ge-label"[^>]*><p class="ge-lname"[^>]*>Eastbrook Gazette, the flood issue of 1931<\/p>/);
  assert.equal((s[1].match(/class="ge-ltype"/g) ?? []).length, 3);
  assert.match(s[1], /class="ge-ltype ge-lprov"/);
  assert.match(s[1], /class="ge-d ge-lnote"/);
  // no pin note on the wall label: the label is its large form
  assert.doesNotMatch(s[1], /class="ge-pin"/);
  // a wall label with only the excerpt is one frame across the stage
  assert.match(s[4], /class="ge-frame ge-object" style="left:96px;top:80px;width:1728px/);
  assert.doesNotMatch(s[4], /ge-label/);
});

test("the bars slide marks every bar for D10 and highlights one in the accent", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: false });
  const sl = slidesOf(html).find((x) => layoutOf(x) === "bars");
  assert.equal((sl.match(/data-mark="bar"/g) ?? []).length, 8);
  const t = tones(themeOf("walnut"));
  assert.equal((sl.match(new RegExp(`fill="${t.markHi}" data-mark="bar"`, "g")) ?? []).length, 1);
  // the word unit is typed once over the chart, not on every bar
  assert.match(sl, /<p class="ge-kick"[^>]*>buildings<\/p>/);
});

test("every content slide but the cover, closing and wall label carries the typed pin note and a page number", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: false });
  for (const sl of slidesOf(html)) {
    const l = layoutOf(sl);
    assert.match(sl, /<p class="ge-pin" data-role="footnote"[^>]*><span>Tidepool conformance deck<\/span><span>Figures are illustrative\.<\/span><\/p>/, l);
    if (l === "title" || l === "closing") assert.doesNotMatch(sl, /class="ge-num"/, l);
    else assert.match(sl, /class="ge-num" data-role="footnote"/, l);
  }
});

// The family's speaker floors at the schema maxima: single-column body >= 32 px, multi-item bodies >= 26,
// item titles, names and content labels >= 32, team roles >= 24. Sizes are set inline, so the HTML holds them.
const INLINE = [
  ["bullets", /<p class="ge-body" style="font-size:(\d+)px/, FLOORS.body],
  ["agenda", /<p class="ge-d" style="font-size:(\d+)px/, FLOORS.body],
  ["statement", /class="ge-d ge-say" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["quote", /class="ge-d ge-say" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["quote", /class="ge-who" style="[^"]*font-size:(\d+)px/, FLOORS.label],
  ["image", /class="ge-d ge-cap" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["bignumber", /class="ge-sub" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["title", /class="ge-sub" style="[^"]*font-size:(\d+)px/, FLOORS.body],
  ["stats", /<p class="ge-body" style="margin-top:16px;font-size:(\d+)px/, FLOORS.body],
  ["stats", /class="ge-d ge-sval" style="font-size:(\d+)px/, FLOORS.label],
  ["columns", /<p class="ge-body" style="font-size:(\d+)px/, FLOORS.card],
  ["process", /<p class="ge-body" style="font-size:(\d+)px/, FLOORS.card],
  ["timeline", /<p class="ge-body" style="font-size:(\d+)px/, FLOORS.card],
  ["timeline", /class="ge-d ge-when" style="[^"]*font-size:(\d+)px/, FLOORS.label],
  ["comparison", /<li[^>]*><p class="ge-body" style="font-size:(\d+)px/, FLOORS.card],
  ["closing", /class="ge-contact" style="[^"]*font-size:(\d+)px/, FLOORS.label],
  ["team", /class="ge-role" style="font-size:(\d+)px/, FLOORS.role],
  ["wall-label", /class="ge-d ge-say" style="font-size:(\d+)px/, FLOORS.body],
  ["wall-label", /class="ge-ltype[^"]*" style="font-size:(\d+)px/, FLOORS.label],
  ["wall-label", /class="ge-lname" style="font-size:(\d+)px/, FLOORS.label],
  ["wall-label", /class="ge-d ge-lnote" style="font-size:(\d+)px/, FLOORS.label],
];
test("speaker density keeps the family's type floors at the limits, in every palette and pairing", async () => {
  assert.deepEqual(FLOORS, { body: 32, card: 26, label: 32, role: 24 });
  const OPTIONAL = new Set(["wall-label"]); // not every wall label has every part
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    for (const palette of Object.keys(PALETTES)) {
      for (const fonts of Object.keys(style.fonts)) {
        const { html } = await buildDeck({ deckPath: join(FIX, fixture), style, brand: false, palette, fonts });
        for (const sl of slidesOf(html)) {
          const layout = layoutOf(sl);
          for (const [name, re, min] of INLINE) {
            if (layout !== name) continue;
            const all = [...sl.matchAll(new RegExp(re.source, "g"))];
            if (OPTIONAL.has(name) && !all.length) continue;
            assert.ok(all.length, `${fixture} ${layout}: size found (${re})`);
            for (const m of all) assert.ok(+m[1] >= min, `${fixture} ${palette}/${fonts} ${layout}: ${m[1]} px < ${min}`);
          }
          for (const m of sl.matchAll(/<h3 class="ge-d[^"]*" style="[^"]*font-size:(\d+)px/g)) assert.ok(+m[1] >= FLOORS.label, `${fixture} ${palette}/${fonts} ${layout}: item title ${m[1]} px`);
          for (const m of sl.matchAll(/class="ge-kick" style="[^"]*font-size:(\d+)px/g)) assert.ok(+m[1] >= FLOORS.label, `${fixture} ${palette}/${fonts} ${layout}: kicker ${m[1]} px`);
        }
      }
    }
  }
});

test("every layout and signature field is escaped: <, & and quotes never reach the page raw", async () => {
  const X = '<b>x</b> & "q"';
  const N = '<&">';
  const d = {
    title: `Deck ${X}`, footer: `Foot ${X}`, lang: "en", style: { density: "reading" },
    slides: [
      { layout: "title", kicker: `K ${X}`, title: `T ${X}`, subtitle: `S ${X}`, footnote: `F ${X}`, body: `B ${X}` },
      { layout: "agenda", items: [`A ${X}`, `B ${X}`] },
      { layout: "section", number: N, kicker: '<i>&"', title: `S ${X}` },
      { layout: "statement", kicker: `K ${X}`, text: `S ${X}` },
      { layout: "bullets", title: `B ${X}`, items: [`I ${X}`, `J ${X}`] },
      { layout: "columns", title: `C ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "bignumber", kicker: `K ${X}`, number: N, label: `L ${X}` },
      { layout: "stats", title: `S ${X}`, items: [{ value: N, label: `L ${X}` }, { value: "2", label: `M ${X}` }] },
      { layout: "stats", items: [{ value: N, label: `L ${X}` }, { value: "2", label: `M ${X}` }, { value: "3", label: `N ${X}` }, { value: "4", label: `O ${X}` }] },
      { layout: "bars", title: `B ${X}`, unit: '<&"', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "bars", title: `N ${X}`, unit: '<&"', data: [{ label: '<b>&"', value: -3 }, { label: "two", value: 5 }] },
      { layout: "line", title: `L ${X}`, unit: '<&"', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "timeline", title: `T ${X}`, items: [{ when: '<b>&"', what: `W ${X}` }, { when: "Q2", what: `V ${X}` }] },
      { layout: "process", title: `P ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "comparison", title: `C ${X}`, left: { title: `L ${X}`, items: [`I ${X}`] }, right: { title: `R ${X}`, items: [`J ${X}`] } },
      { layout: "quote", text: `Q ${X}`, who: `W ${X}` },
      { layout: "image", src: "photo.jpg", alt: `A ${X}`, caption: `C ${X}` },
      { layout: "team", title: `T ${X}`, items: [{ name: `N ${X}`, role: `R ${X}` }, { name: "Ann Lee", role: "Editor" }] },
      { layout: "wall-label", kicker: '<i>&"', text: `T ${X}`, who: `W ${X}`, lines: [`L ${X}`], provenance: `P ${X}`, comment: `C ${X}`, footnote: `F ${X}` },
      { layout: "closing", title: `C ${X}`, subtitle: `S ${X}`, contact: `M ${X}` },
    ],
  };
  const dir = mkdtempSync(join(tmpdir(), "ge-esc-"));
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
    assert.ok((html.match(/&lt;b&gt;x&lt;\/b&gt; &amp; (&quot;|&#34;)q(&quot;|&#34;)/g) ?? []).length >= 40);
    assert.doesNotMatch(html.split("<main")[0], /<b>x/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a build is byte-for-byte deterministic", async () => {
  for (const deckPath of [join(FIX, "signatures-reading.json"), join(FIX, "conformance-speaker.json")]) {
    const a = await buildDeck({ deckPath, style, brand: false });
    const b = await buildDeck({ deckPath, style, brand: false });
    assert.equal(a.html, b.html, deckPath);
  }
});

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** Every "Weekday D Month YYYY" in a deck's text names the right weekday. */
function checkWeekdays(text, where) {
  for (const m of text.matchAll(new RegExp(`(${WEEKDAYS.join("|")}),? (\\d{1,2}) (${MONTHS.join("|")}),? (\\d{4})`, "g"))) {
    const d = new Date(Date.UTC(+m[4], MONTHS.indexOf(m[3]), +m[2]));
    assert.equal(WEEKDAYS[d.getUTCDay()], m[1], `${where}: ${m[0]}`);
  }
}

test("the three demos validate: 10-14 slides, a wall label, most layouts, different palettes and pairings, both densities, true weekdays", () => {
  const ex = join(ROOT, "examples");
  const dirs = readdirSync(ex).filter((x) => /^\d\d$/.test(x));
  assert.deepEqual(dirs, ["01", "02", "03"]);
  const palettes = new Set(), fonts = new Set(), densities = new Set();
  for (const x of dirs) {
    const raw = readFileSync(join(ex, x, "deck.json"), "utf8");
    checkWeekdays(raw, x);
    const deck = normalize(JSON.parse(raw));
    const { errors } = validate(deck, { style });
    assert.deepEqual(errors, [], x);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `${x}: ${deck.slides.length} slides`);
    assert.ok(deck.slides.some((s) => s.layout === "wall-label"), `${x}: uses the wall label`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 9, `${x}: uses most layouts`);
    palettes.add(deck.style?.palette ?? style.defaults.palette);
    fonts.add(deck.style?.fonts ?? style.defaults.fonts);
    densities.add(deck.style?.density ?? "speaker");
    for (const f of ["prompt.md", "meta.json", "deck.html", "deck.pdf", "contact-sheet.jpg", "cover.png"]) assert.ok(existsSync(join(ex, x, f)), `${x}/${f}`);
    assert.ok(readdirSync(join(ex, x, "slides")).length === deck.slides.length, `${x}: one PNG per slide`);
  }
  assert.equal(palettes.size, 3);
  assert.ok(palettes.has("walnut"), "one demo shows the default");
  assert.ok(fonts.size >= 2);
  assert.deepEqual([...densities].sort(), ["reading", "speaker"]);
  assert.ok(existsSync(join(ex, "card.jpg")) && existsSync(join(ex, "card.mp4")));
});

test("the three story templates validate and build, with true weekdays", async () => {
  const dir = join(ROOT, "templates");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  assert.deepEqual(files, ["curator-talk.json", "founder-reflection.json", "research-reading.json"]);
  for (const f of files) {
    const raw = readFileSync(join(dir, f), "utf8");
    checkWeekdays(raw, f);
    const { errors } = validate(normalize(JSON.parse(raw)), { style });
    assert.deepEqual(errors, [], f);
    await buildDeck({ deckPath: join(dir, f), style, brand: false });
  }
});

// ---------------------------------------------------------------- Chrome: computed font sizes

const COMPUTED = [
  ["bullets", ".ge-rows .ge-body", FLOORS.body], ["agenda", ".ge-rows p.ge-d", FLOORS.body], ["statement", ".ge-say", FLOORS.body],
  ["quote", ".ge-say", FLOORS.body], ["quote", ".ge-who", FLOORS.label], ["image", ".ge-cap", FLOORS.body], ["bignumber", ".ge-sub", FLOORS.body],
  ["title", ".ge-sub", FLOORS.body], ["title", ".ge-kick", FLOORS.label], ["stats", ".ge-col .ge-body", FLOORS.body], ["stats", ".ge-sval", FLOORS.label],
  ["columns", ".ge-col .ge-body", FLOORS.card], ["process", ".ge-col .ge-body", FLOORS.card], ["comparison", ".ge-vs p", FLOORS.card], ["timeline", ".ge-col .ge-body", FLOORS.card],
  ["columns", "h3", FLOORS.label], ["process", "h3", FLOORS.label], ["comparison", "h3", FLOORS.label], ["team", "h3", FLOORS.label], ["team", ".ge-role", FLOORS.role],
  ["timeline", ".ge-when", FLOORS.label], ["closing", ".ge-contact", FLOORS.label],
  ["wall-label", ".ge-say", FLOORS.body], ["wall-label", ".ge-label p", FLOORS.label], ["wall-label", ".ge-kick", FLOORS.label],
];
test("in Chrome, the speaker fixtures compute every type size at or above the family's floors, in every pairing (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const { pathToFileURL } = await import("node:url");
  const dir = mkdtempSync(join(tmpdir(), "ge-size-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    for (const fonts of Object.keys(style.fonts)) {
      for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
        const { htmlPath } = await buildDeck({ deckPath: join(FIX, fixture), style, out: join(dir, `${fonts}-${fixture}`), brand: false, fonts });
        await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
        await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
        const got = await s.evaluate(`(() => ${JSON.stringify(COMPUTED)}.map(([lay, sel, floor]) => { const els = [...document.querySelectorAll('.deck > .slide[data-layout="' + lay + '"] ' + sel)]; return [lay, sel, floor, els.length ? Math.min(...els.map((e) => parseFloat(getComputedStyle(e).fontSize))) : null]; }))()`);
        const present = new Set(slidesOf(readFileSync(htmlPath, "utf8")).map(layoutOf));
        for (const [lay, sel, floor, px] of got) {
          if (!present.has(lay)) continue;
          assert.ok(px !== null && px >= floor, `${fonts} ${fixture}: ${lay} ${sel} computes ${px} px, floor ${floor}`);
        }
      }
    }
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
