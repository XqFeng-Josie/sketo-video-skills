// capsule-tag-deck: the style contract, the tones in every palette, the tag-cloud's own limits, determinism,
// the demos, and (with Chrome) every fixture through runCli with the export and every check.
//   node --test tests/style.test.mjs              (Chrome runs skip without Chrome)
//   CT_FAST=1 node --test tests/style.test.mjs    (only the default palette in Chrome)
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style, { PALETTES, tones } from "../scripts/style.mjs";
import { ORNAMENTS } from "../scripts/ornaments.mjs";
import { TAG_LIMITS, TAG_FLOOR, planCloud } from "../scripts/layouts.mjs";
import { DeckError } from "../scripts/deck/build.mjs";
import { buildDeck, checkStyle, checkStyleCss, resolveTheme, runCli } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { findChrome } from "../scripts/chrome.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const FIX = join(ROOT, "tests/fixtures");
const themeOf = (palette, extra = {}) => resolveTheme({ style: { palette, ...extra } }, style).theme;

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and tag-cloud falls back to bullets", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(Object.keys(style.palettes).length >= 4);
  const nf = Object.keys(style.fonts).length;
  assert.ok(nf >= 2 && nf <= 3);
  assert.deepEqual(style.signature, { "tag-cloud": { fallback: "bullets" } });
  assert.equal(typeof style.layouts["tag-cloud"], "function");
  // calm first: the default is the first palette and light; the loud sherbet is last
  const names = Object.keys(style.palettes);
  assert.equal(names[0], style.defaults.palette);
  assert.equal(style.palettes[names[0]].dark, false);
  assert.equal(names[names.length - 1], "sherbet");
  assert.ok(Object.values(style.palettes).some((p) => p.dark));
});

test("every palette's tones read: ink, muted, accent text, pill tints and text on the accent", () => {
  for (const name of Object.keys(PALETTES)) {
    const t = tones(themeOf(name));
    const p = PALETTES[name];
    assert.ok(contrast(p.ink, p.ground) >= 7, `${name}: ink on ground`);
    assert.ok(contrast(t.ink, t.paper) >= 7, `${name}: ink on cards`);
    assert.ok(contrast(t.mutedGround, p.ground) >= 4.5, `${name}: muted on ground`);
    assert.ok(contrast(t.mutedPaper, t.paper) >= 4.5, `${name}: muted on cards`);
    assert.ok(contrast(t.accentPaper, t.paper) >= 4.5, `${name}: accent text on cards`);
    assert.ok(contrast(t.onAccent, p.accent) >= 4.5, `${name}: text on the accent`);
    assert.equal(t.tints.length, 5);
    for (const c of t.tints) assert.ok(contrast(t.ink, c) >= 7, `${name}: ink on tint ${c}`);
    if (p.dark) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.ground.slice(i, i + 2), 16));
      assert.ok(!(b > r + 12 && b > g), `${name}: a dark ground must not be navy`);
    }
  }
  // an accent override and a brand-like ground still give readable tints and chips
  for (const accent of ["#1F2A44", "#F4F1B8"]) {
    const t = tones(themeOf("oat", { palette: { name: "oat", accent } }));
    assert.ok(contrast(t.onAccent, accent) >= 4.5, `text on accent ${accent}`);
    assert.ok(contrast(t.accentPaper, t.paper) >= 4.5, `accent text ${accent} on cards`);
  }
});

test("ornaments are real SVG elements marked data-ornament: no gradients, filters, noise or URLs", () => {
  for (const palette of Object.keys(PALETTES)) {
    const ctx = { theme: themeOf(palette) };
    for (const [name, fn] of Object.entries(ORNAMENTS)) {
      const svg = fn(ctx);
      assert.match(svg, /^<svg class="ct-orn[^"]*" data-ornament data-ornament-name="/, name);
      assert.doesNotMatch(svg, /Gradient|filter|feTurbulence|https?:|xmlns/, name);
    }
  }
});

test("style CSS targets .deck descendants only, with no filter and no gradient, in every palette and pairing", () => {
  for (const palette of Object.keys(PALETTES)) {
    for (const fonts of Object.keys(style.fonts)) {
      const css = style.css(themeOf(palette, { fonts }));
      assert.deepEqual(checkStyleCss(css), [], `${palette}/${fonts}`);
      assert.doesNotMatch(css, /filter\s*:|gradient\(/, `${palette}/${fonts}`);
    }
  }
});

// ---------------------------------------------------------------- tag-cloud limits

const sigDeck = () => JSON.parse(readFileSync(join(FIX, "signatures-speaker.json"), "utf8"));
async function rejects(mutate, re) {
  const dir = mkdtempSync(join(tmpdir(), "ct-reject-"));
  try {
    const d = sigDeck();
    mutate(d.slides[1], d);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), (e) => { assert.match(e.message, re); assert.match(e.message, /^slide 2: tag-cloud: /m); return true; });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("the tag cloud refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(TAG_LIMITS, { min: 5, max: 12, words: 4, chars: 24, title: 10, heavy: 3 });
  await rejects((s) => { s.items = s.items.slice(0, 2); s.extra = s.extra.slice(0, 2); delete s.weights; }, /5 to 12 tags \(items plus extra\), got 4/);
  await rejects((s) => { s.extra.push("One more tag"); s.weights.push(1); }, /5 to 12 tags \(items plus extra\), got 13/);
  await rejects((s) => { s.extra[0] = "far too many words here"; }, /tag 7 at most 4 words, got 5/);
  await rejects((s) => { s.extra[1] = "Extraordinarily longwinded"; }, /tag 8 at most 24 characters, got 26/);
  await rejects((s) => { s.title = "one two three four five six seven eight nine ten eleven"; }, /headline is at most 10 words, got 11/);
  await rejects((s) => { s.weights = s.weights.slice(1); }, /weights must list one weight \(1, 2 or 3\) per tag, 12 in all/);
  await rejects((s) => { s.weights[4] = 4; }, /weight 5 must be 1, 2 or 3, got 4/);
  await rejects((s) => { s.weights = s.weights.map((w, i) => (i < 4 ? 3 : 1)); }, /at most 3 tags of weight 3, got 4/);
  await rejects((s) => { s.extra = "not a list"; }, /extra must be an array of short tags/);
  await rejects((s) => { s.extra[2] = 42; }, /tag 9 must be text/);
});

test("the tag cloud is checked against its bullets fallback: at most 6 items", () => {
  const d = sigDeck();
  d.slides[1].items = [...d.slides[1].items, "Seventh item"];
  const { errors } = validate(normalize(d), { style });
  assert.ok(errors.some((e) => /slide 2: bullets: items: at most 6 items, got 7/.test(e)), errors.join("\n"));
});

test("a tag cloud renders every tag as a pill with its weight, and steps reveal them in order", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const slide = (i) => html.split('<section class="slide"')[i];
  assert.equal((slide(2).match(/class="ct-pill /g) ?? []).length, 12);
  assert.equal((slide(2).match(/class="ct-pill is-w3"/g) ?? []).length, 3);
  assert.equal((slide(3).match(/data-step="\d"/g) ?? []).length, 5);
  // default weights: the first item heavy, the other items medium, extra tags light
  assert.equal((slide(4).match(/is-w3/g) ?? []).length, 1);
  assert.equal((slide(4).match(/is-w2/g) ?? []).length, 5);
  assert.equal((slide(4).match(/is-w1/g) ?? []).length, 6);
});

// The family's speaker floors at the schema maxima: single-column body >= 32 px, multi-item card bodies >= 26,
// item and signature labels >= 32 (kickers, footnotes and chips are exempt). The layouts set these sizes
// inline (style or custom property) and the CSS uses them as they are, so the HTML holds the computed sizes.
const FLOORS = [
  ["bullets", /class="ct-rows" style="[^"]*--fs:(\d+)px/, 32],
  ["agenda", /class="ct-agenda" style="[^"]*--fs:(\d+)px/, 32],
  ["statement", /class="ct-stmt-t" style="font-size:(\d+)px/, 32],
  ["quote", /class="ct-q" style="font-size:(\d+)px/, 32],
  ["image", /class="ct-cap-t" style="font-size:(\d+)px/, 32],
  ["columns", /class="ct-cols" style="[^"]*--fs:(\d+)px/, 26],
  ["process", /class="ct-cols is-proc" style="[^"]*--fs:(\d+)px/, 26],
  ["comparison", /class="ct-cmp" style="[^"]*--fs:(\d+)px/, 26],
  ["timeline", /class="ct-tl" style="[^"]*--fs:(\d+)px/, 26],
  ["stats", /class="ct-(?:srows|cols ct-stats)" style="[^"]*--fs:(\d+)px/, 32],
  ["team", /class="ct-team[^"]*" style="[^"]*--name:(\d+)px/, 32],
];
test("speaker density keeps the family's type floors at the limits, in every palette and pairing", async () => {
  assert.equal(TAG_FLOOR.speaker, 32);
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    for (const palette of Object.keys(PALETTES)) {
      for (const fonts of Object.keys(style.fonts)) {
        const { html } = await buildDeck({ deckPath: join(FIX, fixture), style, brand: false, palette, fonts });
        for (const sl of html.split('<section class="slide"').slice(1)) {
          const layout = /^[^>]*data-layout="([^"]+)"/.exec(sl)?.[1];
          if (!layout) continue; // a copy in the presenter view
          for (const [name, re, min] of FLOORS) {
            if (layout !== name) continue;
            const m = re.exec(sl);
            assert.ok(m, `${fixture} ${layout}: size found`);
            assert.ok(+m[1] >= min, `${fixture} ${palette}/${fonts} ${layout}: ${m[1]} px < ${min}`);
          }
          if (layout === "tag-cloud") {
            const sizes = [...sl.matchAll(/class="ct-pill [^"]*"[^>]*font-size:(\d+)px/g)].map((x) => +x[1]);
            assert.ok(sizes.length >= 5);
            for (const z of sizes) assert.ok(z >= 32, `${fixture} ${palette}/${fonts} tag at ${z} px`);
          }
        }
      }
    }
  }
});

test("tags, headline and extra are escaped: <, & and quotes never reach the page raw", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ct-esc-"));
  try {
    const d = sigDeck();
    const s = d.slides[1];
    s.title = 'Tags & <b>bold</b> "quoted" words';
    s.kicker = 'Kicker <i> & "q"';
    s.items[0] = "<img src=x>";
    s.items[1] = 'Fish & "chips"';
    s.extra[0] = "a<b & c>d";
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    const slide = html.split('<section class="slide"')[2];
    assert.doesNotMatch(slide, /<b>bold|<img src=x|<i> &|a<b /);
    assert.match(slide, /Tags &amp; &lt;b&gt;bold&lt;\/b&gt; (&quot;|&#34;)quoted(&quot;|&#34;)/);
    assert.match(slide, /&lt;img src=x&gt;/);
    assert.match(slide, /Fish &amp; (&quot;|&#34;)chips(&quot;|&#34;)/);
    assert.match(slide, /a&lt;b &amp; c&gt;d/);
    assert.match(slide, /Kicker &lt;i&gt; &amp; /);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a tag cloud that cannot fit its rows throws a DeckError naming the slide", () => {
  const tags = Array.from({ length: 12 }, (_, i) => `Tag number ${i + 1} here!!`);
  const weights = tags.map((_, i) => (i < 3 ? 3 : 2));
  const plan = (o) => planCloud({ tags, weights, titleH: 200, avail: 700, displayEm: 0.45, bodyEm: 0.48, floor: 32, at: "slide 9: tag-cloud", ...o });
  assert.ok(plan({}).k > 0, "fits on the full stage");
  assert.throws(() => plan({ avail: 300 }), (e) => e instanceof DeckError && /^slide 9: tag-cloud: the tags do not fit in two rows above and two below the headline at 32 px/.test(e.message));
  assert.throws(() => plan({ width: 900 }), (e) => e instanceof DeckError && /^slide 9: tag-cloud: the tags do not fit/.test(e.message));
});

test("a build is byte-for-byte deterministic", async () => {
  for (const deckPath of [join(FIX, "signatures-reading.json"), join(ROOT, "examples/01/deck.json")]) {
    const a = await buildDeck({ deckPath, style, brand: false });
    const b = await buildDeck({ deckPath, style, brand: false });
    assert.equal(a.html, b.html, deckPath);
  }
});

test("the three demos validate: 10-14 slides, the tag cloud, different palettes and both densities", () => {
  const ex = join(ROOT, "examples");
  const dirs = readdirSync(ex).filter((d) => /^\d\d$/.test(d));
  assert.deepEqual(dirs, ["01", "02", "03"]);
  const palettes = new Set(), densities = new Set();
  for (const d of dirs) {
    const raw = JSON.parse(readFileSync(join(ex, d, "deck.json"), "utf8"));
    const deck = normalize(raw);
    const { errors } = validate(deck, { style });
    assert.deepEqual(errors, [], d);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `${d}: ${deck.slides.length} slides`);
    assert.ok(deck.slides.some((s) => s.layout === "tag-cloud"), `${d}: uses the tag cloud`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 9, `${d}: uses most layouts`);
    palettes.add(deck.style?.palette ?? style.defaults.palette);
    densities.add(deck.style?.density ?? "speaker");
    for (const f of ["prompt.md", "meta.json", "deck.html", "deck.pdf", "contact-sheet.jpg"]) assert.ok(existsSync(join(ex, d, f)), `${d}/${f}`);
  }
  assert.equal(palettes.size, 3);
  assert.deepEqual([...densities].sort(), ["reading", "speaker"]);
  assert.ok(existsSync(join(ex, "card.jpg")) && existsSync(join(ex, "card.mp4")));
});

test("the three story templates validate and build", async () => {
  const dir = join(ROOT, "templates");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  assert.deepEqual(files, ["board-report.json", "meetup-talk.json", "research-readout.json"]);
  for (const f of files) {
    const { errors } = validate(normalize(JSON.parse(readFileSync(join(dir, f), "utf8"))), { style });
    assert.deepEqual(errors, [], f);
    await buildDeck({ deckPath: join(dir, f), style, brand: false });
  }
});

// ---------------------------------------------------------------- Chrome: runCli with export and every check

const chrome = findChrome();
const T = { skip: !chrome && "Chrome not found", timeout: 600000 };
const palettes = process.env.CT_FAST ? [style.defaults.palette] : Object.keys(PALETTES);

async function cli(deckPath, args = []) {
  const out = mkdtempSync(join(tmpdir(), "ct-cli-"));
  const logs = [];
  const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
  try {
    const code = await runCli(style, [deckPath, out, ...args], io);
    assert.equal(code, 0, logs.join("\n"));
    assert.ok(existsSync(join(out, "deck.pdf")));
    return logs;
  } finally { rmSync(out, { recursive: true, force: true }); }
}

/** A copy of a fixture with a top-level accent, next to its photo. */
async function withAccent(fixture, accent, args) {
  const dir = mkdtempSync(join(tmpdir(), "ct-accent-"));
  try {
    const d = JSON.parse(readFileSync(join(FIX, fixture), "utf8"));
    d.accent = accent;
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    await cli(p, args);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

const FIXTURES = ["conformance.json", "conformance-speaker.json", "signatures-speaker.json", "signatures-reading.json"];
for (const fixture of FIXTURES) {
  for (const palette of palettes) {
    test(`${fixture} passes every check in ${palette} (Chrome)`, T, () => cli(join(FIX, fixture), ["--palette", palette, "--brand", "none"]));
  }
  for (const fonts of Object.keys(style.fonts).filter((f) => f !== style.defaults.fonts)) {
    test(`${fixture} passes with the ${fonts} fonts (Chrome)`, T, () => cli(join(FIX, fixture), ["--fonts", fonts, "--brand", "none"]));
  }
}
for (const [palette, fonts] of [["evening", "rounded"], ["sherbet", "clean"]]) {
  for (const fixture of ["conformance-speaker.json", "signatures-reading.json"]) {
    test(`${fixture} passes in ${palette} with the ${fonts} fonts (Chrome)`, T, () => cli(join(FIX, fixture), ["--palette", palette, "--fonts", fonts, "--brand", "none"]));
  }
}
test("conformance-speaker.json and the signatures pass under a brand.json (Chrome)", T, async () => {
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    await cli(join(FIX, fixture), ["--brand", join(FIX, "brand-larkfield/brand.json")]);
  }
  const { theme } = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: join(FIX, "brand-larkfield/brand.json") });
  assert.equal(theme.palette.accent.toUpperCase(), "#A9532C");
});
for (const [name, accent] of [["dark", "#1F2A44"], ["very light", "#F4F1B8"]]) {
  test(`conformance-speaker.json and the signatures pass with a ${name} accent override (Chrome)`, T, async () => {
    await withAccent("conformance-speaker.json", accent, ["--brand", "none"]);
    await withAccent("signatures-speaker.json", accent, ["--brand", "none"]);
  });
}

test("a symbol counts at least the engine stand-in's advance (★ 1.04 em), never the style's flat average", async () => {
  const m = await import("../scripts/layouts.mjs");
  assert.equal(m.wrapCount("★★★★★★★★★★", 1000, 100, 0.5), 2, "10 stars at 1.04 em take 2 lines of 1000 px");
  assert.equal(m.wrapCount("abcdefghij", 1000, 100, 0.5), 1);
});

test("the closing contact goes through ctx.contact (never broken at a hyphen) and refuses, naming the slide, what cannot fit at the floor", async () => {
  const { resolveTheme, contactHtml, esc, inline, initials, DeckError } = await import("../scripts/deck/build.mjs");
  const { theme } = resolveTheme({ slides: [] }, style);
  const ctx = { theme, esc, inline, contact: contactHtml, initials, index: 9, total: 9, deck: { title: "T", slides: [] }, layout: "closing", chart: { fmt: String }, img: (x) => x, ornament: () => "", step: () => "", textWidth: () => 0 };
  const close = (contact) => style.layouts.closing({ layout: "closing", title: "Thanks", contact }, ctx);
  assert.ok(close("hello@north-harbour-tool-library-and-repair-cafe.example.org").includes('<span style="white-space:nowrap">north-harbour-tool-library-and-repair-cafe.example.org</span>'));
  assert.throws(() => close(`hello@${"north-harbour-".repeat(9)}example.org`), (e) => e instanceof DeckError && /^slide 9 \(closing\): the contact/.test(e.message));
});
