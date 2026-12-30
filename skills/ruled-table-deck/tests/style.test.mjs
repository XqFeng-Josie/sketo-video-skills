// ruled-table-deck: the style contract, its tones in every palette, the index table's own limits, the
// demos, a deterministic build, and (with Chrome) every fixture through runCli with the full export and
// checks: both conformance decks and both signature decks in every palette, every font pairing, two
// brands, a dark and a very light accent override, and non-default palette x font pairing runs.
//   node --test skills/ruled-table-deck/tests/          (the Chrome tests skip without Chrome)
//   RT_FAST=1 node --test skills/ruled-table-deck/tests/ (only the default palette in Chrome)
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { tones } from "../scripts/palettes.mjs";
import { INDEX_LIMITS, SPEAKER_MIN, SPEAKER_CARD_MIN } from "../scripts/layouts.mjs";
import { textWidth, lineCount, fitSize } from "../scripts/measure.mjs";
import { cropMarks, quoteMark, arrowHead } from "../scripts/ornaments.mjs";
import { buildDeck, checkStyle, checkStyleCss, resolveTheme, runCli } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { findChrome } from "../scripts/chrome.mjs";
import { BRAND_SUPPORT, fromBrand } from "../scripts/brand-map.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const FIX = join(ROOT, "tests/fixtures");
const EX = join(ROOT, "examples");
const PALETTES = Object.keys(style.palettes);
const FONTS = Object.keys(style.fonts);

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and the index table falls back to columns", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(PALETTES.length >= 4);
  assert.ok(FONTS.length >= 2 && FONTS.length <= 3);
  assert.deepEqual(Object.keys(style.signature), ["index-table"]);
  assert.equal(style.signature["index-table"].fallback, "columns");
  for (const [name, sig] of Object.entries(style.signature)) {
    assert.ok(LAYOUTS.includes(sig.fallback), name);
    assert.equal(typeof style.layouts[name], "function", name);
  }
  assert.equal(BRAND_SUPPORT, "full");
});

test("muted palettes come first, the default is light, and every tone the style draws text in reads", () => {
  assert.equal(PALETTES[0], style.defaults.palette);
  assert.equal(style.palettes[PALETTES[0]].dark, false);
  assert.ok(PALETTES.some((n) => style.palettes[n].dark), "a dark palette");
  for (const name of PALETTES) {
    const { theme } = resolveTheme({ style: { palette: name } }, style);
    const p = theme.palette, t = tones(theme);
    assert.ok(contrast(p.ink, p.ground) >= 7, `${name}: ink on ground`);
    assert.ok(contrast(p.ink, t.tint) >= 7, `${name}: ink on the marked row`);
    assert.ok(contrast(t.muted, p.ground) >= 4.5, `${name}: muted on ground`);
    assert.ok(contrast(t.mutedTint, t.tint) >= 4.5, `${name}: muted on the marked row`);
    assert.ok(contrast(t.accentText, p.ground) >= 4.5, `${name}: accent text on ground`);
    assert.ok(contrast(t.accentTint, t.tint) >= 4.5, `${name}: accent text on the marked row`);
    assert.ok(contrast(t.accentBig, p.ground) >= 3, `${name}: accent display on ground`);
    assert.ok(contrast(t.accentBigTint, t.tint) >= 3, `${name}: accent display on the marked row`);
    if (p.dark) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.ground.slice(i, i + 2), 16));
      assert.ok(!(b > r + 12 && b > g), `${name}: a dark ground must not be navy`);
    }
  }
});

test("every font file is a woff2 shipped with its OFL text, and the metrics cover every bundled face", async () => {
  const files = readdirSync(join(ROOT, "assets/fonts"));
  const { METRICS } = await import("../scripts/metrics.mjs");
  for (const pair of Object.values(style.fonts)) {
    for (const f of Object.values(pair)) {
      assert.ok(existsSync(join(ROOT, f.file)), f.file);
      assert.ok(files.includes(`OFL-${f.family.replace(/\s+/g, "")}.txt`), `OFL text for ${f.family}`);
      assert.ok(METRICS[f.family], `metrics for ${f.family}`);
    }
  }
});

test("measure: widths follow the face, unknown faces are measured wide, and fitSize respects lines and height", () => {
  const serif = { family: "Newsreader", weight: 400 }, mono = { family: "IBM Plex Mono", weight: 400 };
  assert.ok(Math.abs(textWidth("mmmmmmmmmm", mono, 100) - 10 * 60 * 1.05) < 1, "a mono face is 0.6 em a letter");
  assert.ok(textWidth("Index", serif, 100) < textWidth("Index", { family: "Unknown Brand Sans", weight: 400 }, 100), "an unknown face is measured wide");
  assert.equal(lineCount("one two three", serif, 40, 10_000), 1);
  assert.ok(lineCount("a ".repeat(200), serif, 40, 300) > 5);
  const z = fitSize("A heading of seven words set large", serif, { width: 800, max: 120, min: 24, maxLines: 2 });
  assert.ok(lineCount("A heading of seven words set large", serif, z, 800) <= 2 && z < 120 && z > 24);
  assert.equal(fitSize("word ".repeat(80), serif, { width: 400, max: 60, min: 30, height: 100 }), 30, "falls back to the minimum");
});

test("ornaments are real SVG elements marked data-ornament, with no gradients or filters; the CSS is scoped and filter-free", async () => {
  const theme = resolveTheme({}, style).theme;
  for (const svg of [cropMarks(theme), quoteMark(theme), arrowHead(theme)]) {
    assert.match(svg, /^<svg class="rt-[a-z]+[^"]*" data-ornament/);
    assert.doesNotMatch(svg, /Gradient|filter|feTurbulence|https?:/);
  }
  assert.equal(cropMarks(theme).match(/<svg /g).length, 4, "one small mark per corner, never a full-stage SVG");
  for (const palette of PALETTES) {
    const r = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, palette, brand: false });
    const css = style.css(r.theme);
    assert.deepEqual(checkStyleCss(css), [], palette);
    assert.doesNotMatch(css, /filter\s*:|gradient\(/, palette);
  }
});

test("the signature fixtures validate and cover 3 to 8 rows at the index table's limits, in both densities", () => {
  for (const [f, density] of [["signatures-speaker.json", "speaker"], ["signatures-reading.json", "reading"]]) {
    const d = JSON.parse(readFileSync(join(FIX, f), "utf8"));
    assert.deepEqual(validate(normalize(d), { style }).errors, [], f);
    const tables = d.slides.filter((s) => s.layout === "index-table");
    const counts = tables.map((s) => s.items.length + (s.extra?.length ?? 0));
    const [lo, hi] = INDEX_LIMITS.rows[density];
    for (let n = lo; n <= hi; n++) assert.ok(counts.includes(n), `${f}: ${n} rows`);
    assert.ok(Math.max(...counts) === hi, `${f}: no more than ${hi} rows`);
    const lim = INDEX_LIMITS.body[density];
    const atMax = tables.some((s) => { const rows = [...s.items, ...(s.extra ?? [])]; const cap = lim[Object.keys(lim).map(Number).find((k) => rows.length <= k)]; return rows.every((r) => r.body.split(" ").length === cap); });
    assert.ok(atMax, `${f}: a table with every description at its limit`);
    assert.ok(tables.some((s) => s.mark) && tables.some((s) => s.labels) && tables.some((s) => s.items.some((r) => r.meta)) && tables.some((s) => s.items.every((r) => !r.meta)));
  }
});

test("the index table refuses rows and fields past its own limits, naming the slide", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rt-limits-"));
  try {
    const base = JSON.parse(readFileSync(join(FIX, "signatures-speaker.json"), "utf8"));
    const p = join(dir, "deck.json");
    const tryTable = async (mut, re, density = "speaker") => {
      const d = JSON.parse(JSON.stringify(base));
      d.style.density = density;
      for (const sl of d.slides) delete sl.body;
      mut(d.slides[1], d.slides[4]); // slide 2: three rows; slide 5: seven rows
      writeFileSync(p, JSON.stringify(d));
      await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), re);
    };
    const words = (n) => Array(n).fill("word").join(" ");
    await tryTable((three) => { three.items = three.items.slice(0, 2); }, /slide 2: index-table: 3 to 7 rows \(items plus extra\) in speaker density, got 2/);
    await tryTable((three, seven) => { seven.extra.push({ title: "Eighth", body: "One row too many." }); }, /slide 5: index-table: 3 to 7 rows \(items plus extra\) in speaker density, got 8/);
    await tryTable((three, seven) => { seven.extra.push({ title: "Eighth", body: "Fits." }, { title: "Ninth", body: "Too many." }); }, /slide 5: index-table: 3 to 8 rows \(items plus extra\) in reading density, got 9/, "reading");
    await tryTable((three) => { three.extra = "not rows"; }, /extra must be an array of rows/);
    await tryTable((three) => { three.extra = [{ title: words(7), body: "Short." }]; }, /row 4: title at most 6 words with 4 rows, got 7/); // items are held to 6 by the columns fallback already
    await tryTable((three, seven) => { seven.extra[0].title = words(4); }, /slide 5: index-table: row 5: title at most 3 words with 7 rows, got 4/);
    await tryTable((three) => { three.items[2].body = words(13); }, /row 3: body at most 12 words with 3 rows, got 13/);
    await tryTable((three, seven) => { seven.items[1].body = words(7); }, /row 2: body at most 6 words with 7 rows, got 7/);
    await tryTable((three, seven) => { seven.items[1].body = words(11); }, /row 2: body at most 10 words with 7 rows, got 11/, "reading");
    await tryTable((three) => { three.items[0].body = words(25); }, /row 1: body at most 24 words with 3 rows, got 25/, "reading");
    await tryTable((three) => { three.items[0].meta = "x".repeat(25); }, /meta at most 24 characters, got 25/);
    await tryTable((three) => { three.items[0].no = "12345"; }, /no at most 4 characters, got 5/);
    await tryTable((three) => { three.mark = 4; }, /mark must be a row number from 1 to 3, got 4/);
    await tryTable((three) => { three.mark = "2"; }, /mark must be a row number/);
    await tryTable((three) => { three.labels = { size: "Size" }; }, /labels\.size is not a column/);
    await tryTable((three) => { three.labels = { meta: "A heading far too long" }; }, /labels\.meta must be text of at most 18 characters/);
    await tryTable((three) => { three.labels = ["No."]; }, /labels must be an object/);
    await tryTable((three, seven) => { seven.extra[1] = { title: "No description" }; }, /row 6 needs a title and a body, both text/);
    // the columns fallback's own limits still apply to items: five items is a schema error
    await tryTable((three) => { three.items.push({ title: "Fifth", body: "One more." }, { title: "Sixth", body: "And another." }); }, /slide 2: columns: items: at most 4 items, got 5/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("each demo validates, has 10-14 slides and the index table; together they use both densities and three palettes", () => {
  const dirs = readdirSync(EX).filter((d) => /^\d\d$/.test(d));
  assert.equal(dirs.length, 3, "three demos");
  const densities = new Set(), palettes = new Set();
  for (const d of dirs) {
    for (const f of ["prompt.md", "deck.json", "deck.html", "deck.pdf", "contact-sheet.jpg", "meta.json"]) assert.ok(existsSync(join(EX, d, f)), `${d}/${f}`);
    const raw = JSON.parse(readFileSync(join(EX, d, "deck.json"), "utf8"));
    const deck = normalize(raw);
    assert.deepEqual(validate(deck, { style }).errors, [], d);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `${d}: ${deck.slides.length} slides`);
    assert.ok(deck.slides.some((s) => s.layout === "index-table"), `${d}: an index table`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 9, `${d}: most layouts`);
    densities.add(deck.style?.density ?? "speaker");
    palettes.add(typeof deck.style?.palette === "string" ? deck.style.palette : style.defaults.palette);
  }
  assert.deepEqual([...densities].sort(), ["reading", "speaker"]);
  assert.equal(palettes.size, 3);
  assert.ok(existsSync(join(EX, "card.jpg")) && existsSync(join(EX, "card.mp4")));
});

// the sizes an index table at its limits is set in, per slide: { rows, term, desc } (px, from the inline sizes)
function indexSizes(html) {
  return html.split("<section").slice(1).filter((sec) => sec.includes("rt-ix-row")).map((sec) => ({
    rows: (sec.match(/class="rt-ix-t"/g) ?? []).length,
    term: Math.min(...[...sec.matchAll(/rt-ix-t" style="font-size:(\d+)px/g)].map((m) => +m[1])),
    desc: Math.min(...[...sec.matchAll(/rt-ix-d" style="font-size:(\d+)px/g)].map((m) => +m[1])),
  }));
}

test("in speaker density an index table at its limits keeps terms at 40 px and descriptions at 32 px, in every pairing and with a brand font", async () => {
  assert.deepEqual(SPEAKER_MIN, { term: 40, body: 32 });
  const runs = [...FONTS.map((fonts) => ({ fonts, brand: false })), { brand: join(FIX, "brand-fennwick", "brand.json") }];
  for (const opts of runs) {
    const r = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, ...opts });
    const sizes = indexSizes(r.html);
    assert.equal(sizes.length, 6);
    for (const z of sizes) {
      assert.ok(z.term >= 40, `${opts.fonts ?? "brand"}: ${z.rows} rows, term ${z.term} px`);
      assert.ok(z.desc >= 32, `${opts.fonts ?? "brand"}: ${z.rows} rows, description ${z.desc} px`);
    }
  }
  const reading = indexSizes((await buildDeck({ deckPath: join(FIX, "signatures-reading.json"), style, brand: false })).html);
  for (const z of reading) assert.ok(z.term >= 24 && z.desc >= 24, `reading: ${z.rows} rows`);
});

// The family's speaker floors at the schema maxima: single-column body text 32 px, card bodies (columns,
// process, comparison) 26 px, labels (stats, bars, team roles) 32 px. [layout, class, floor]
const FLOORS = [
  ["bullets", "rt-bl-t", 32], ["timeline", "rt-tl-t", 32], ["statement", "rt-say-t", 32], ["quote", "rt-say-t", 32],
  ["image", "rt-img-t", 32], ["title", "rt-lede", 32], ["closing", "rt-lede", 32],
  ["columns", "rt-cell-b", 26], ["process", "rt-cell-b", 26], ["comparison", "rt-cmp-t", 26],
  ["stats", "rt-cell-b", 32], ["bars", "rt-br-l", 32], ["team", "rt-role", 32],
];
function layoutSizes(html) {
  const out = {};
  for (const sec of html.split(/<section class="slide" data-layout=/).slice(1)) {
    const lay = /^"([^"]+)"/.exec(sec)[1];
    for (const m of sec.matchAll(/class="([^"]*)"[^>]*style="[^"]*font-size:(\d+)px/g)) {
      const key = `${lay} ${m[1].split(" ")[0]}`;
      out[key] = Math.min(out[key] ?? Infinity, +m[2]);
    }
  }
  return out;
}

test("speaker floors hold at the schema maxima for every layout in conformance-speaker, in every pairing and with a brand font", async () => {
  assert.equal(SPEAKER_CARD_MIN, 26);
  const runs = [...FONTS.map((fonts) => ({ fonts, brand: false })), { brand: join(FIX, "brand-fennwick", "brand.json") }];
  for (const opts of runs) {
    const z = layoutSizes((await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, ...opts })).html);
    for (const [lay, cls, floor] of FLOORS) {
      const got = z[`${lay} ${cls}`];
      assert.ok(Number.isFinite(got), `${lay} .${cls} rendered`);
      assert.ok(got >= floor, `${opts.fonts ?? "brand"}: ${lay} .${cls} is ${got} px, floor ${floor}`);
    }
  }
});

test("a comparison whose items cannot fit at 26 px in speaker density is refused, naming the slide", async () => {
  const dir = mkdtempSync(join(tmpdir(), "rt-cmp-"));
  try {
    const d = JSON.parse(readFileSync(join(FIX, "conformance-speaker.json"), "utf8"));
    const i = d.slides.findIndex((x) => x.layout === "comparison");
    const long = "Extraordinarily comprehensive internationalisation responsibilities overwhelmingly characterise interdepartmental administrative counterproductiveness nowadays unquestionably everywhere";
    for (const side of ["left", "right"]) d.slides[i][side].items = Array(5).fill(long);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), new RegExp(`slide ${i + 1}: comparison: in speaker density the items do not fit at 26 px`));
    d.style.density = "reading";
    writeFileSync(p, JSON.stringify(d));
    await buildDeck({ deckPath: p, style, brand: false }); // reading density sets it smaller instead
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a build is byte-for-byte deterministic", async () => {
  for (const deckPath of [join(FIX, "signatures-speaker.json"), join(FIX, "conformance.json")]) {
    const a = await buildDeck({ deckPath, style, brand: false });
    const b = await buildDeck({ deckPath, style, brand: false });
    assert.equal(a.html, b.html, deckPath);
  }
});

test("fromBrand maps a brand to a full palette the style can draw with", async () => {
  const { loadBrand } = await import("../scripts/brand.mjs");
  for (const name of ["brand-larkfield", "brand-fennwick"]) {
    const b = await loadBrand({ flag: join(FIX, name, "brand.json"), log: () => {} });
    const m = fromBrand(b);
    assert.equal(m.palette.accent.toUpperCase(), b.roles.accent.toUpperCase());
    assert.ok(contrast(m.palette.ink, m.palette.ground) >= 7, `${name}: ink`);
    assert.ok(contrast(m.palette.muted, m.palette.ground) >= 4.5, `${name}: muted`);
  }
});

// ---------------------------------------------------------------- Chrome: every check, through runCli

const chrome = (() => { try { return findChrome(); } catch { return null; } })();
const T = { skip: !chrome && "Chrome not found", timeout: 600_000, concurrency: false };
const palettes = process.env.RT_FAST ? [style.defaults.palette] : PALETTES;

async function cli(deckPath, args = []) {
  const out = mkdtempSync(join(tmpdir(), "rt-cli-"));
  const logs = [];
  const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
  try {
    const code = await runCli(style, [deckPath, out, ...args], io);
    assert.equal(code, 0, logs.join("\n"));
    assert.ok(existsSync(join(out, "deck.pdf")), "deck.pdf");
    return logs;
  } finally { rmSync(out, { recursive: true, force: true }); }
}

const DECKS = ["conformance.json", "conformance-speaker.json", "signatures-speaker.json", "signatures-reading.json"];
for (const fixture of DECKS) {
  for (const palette of palettes) test(`${fixture} passes every check in palette ${palette} (Chrome)`, T, () => cli(join(FIX, fixture), ["--palette", palette, "--brand", "none"]));
  for (const fonts of FONTS.filter((f) => f !== style.defaults.fonts)) test(`${fixture} passes every check with fonts ${fonts} (Chrome)`, T, () => cli(join(FIX, fixture), ["--fonts", fonts, "--brand", "none"]));
}
for (const [palette, fonts] of [["carbon", "modern"], ["ledger", "grotesk"], ["manila", "modern"]]) {
  for (const fixture of ["conformance.json", "signatures-speaker.json"]) {
    test(`${fixture} passes in palette ${palette} with fonts ${fonts} (Chrome)`, T, () => cli(join(FIX, fixture), ["--palette", palette, "--fonts", fonts, "--brand", "none"]));
  }
}
for (const name of ["brand-larkfield", "brand-fennwick"]) {
  for (const fixture of ["conformance-speaker.json", "signatures-reading.json"]) {
    test(`${fixture} passes under ${name} (Chrome)`, T, async () => {
      const logs = await cli(join(FIX, fixture), ["--brand", join(FIX, name, "brand.json")]);
      assert.ok(logs.some((l) => /brand: /.test(l)), "the brand is loaded");
    });
  }
}
for (const [kind, accent] of [["dark", "#1E1B2E"], ["very light", "#F2EFC4"]]) {
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    test(`${fixture} passes with a ${kind} accent override (Chrome)`, T, async () => {
      const dir = mkdtempSync(join(tmpdir(), "rt-accent-"));
      try {
        const d = JSON.parse(readFileSync(join(FIX, fixture), "utf8"));
        d.accent = accent;
        const p = join(dir, "deck.json");
        writeFileSync(p, JSON.stringify(d));
        copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
        await cli(p, ["--brand", "none"]);
      } finally { rmSync(dir, { recursive: true, force: true }); }
    });
  }
}

test("in Chrome the speaker signature fixture computes terms >= 40 px and descriptions >= 32 px, and conformance-speaker meets every speaker floor (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const { pathToFileURL } = await import("node:url");
  const dir = mkdtempSync(join(tmpdir(), "rt-size-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    for (const fonts of FONTS) {
      const { htmlPath } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, out: join(dir, fonts), brand: false, fonts });
      await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
      await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
      const got = await s.evaluate(`(() => { const px = (sel) => Math.min(...[...document.querySelectorAll(".deck > .slide " + sel)].map((e) => parseFloat(getComputedStyle(e).fontSize))); return { term: px(".rt-ix-t"), desc: px(".rt-ix-d") }; })()`);
      assert.ok(got.term >= 40 && got.desc >= 32, `${fonts}: ${JSON.stringify(got)}`);
      // and every speaker floor on the common layouts, at the schema maxima
      const conf = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, out: join(dir, `${fonts}-conf`), brand: false, fonts });
      await s.send("Page.navigate", { url: pathToFileURL(conf.htmlPath).href });
      await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
      const floors = await s.evaluate(`(() => ${JSON.stringify(FLOORS)}.map(([lay, cls, floor]) => { const els = [...document.querySelectorAll('.deck > .slide[data-layout="' + lay + '"] .' + cls)]; return [lay, cls, floor, els.length ? Math.min(...els.map((e) => parseFloat(getComputedStyle(e).fontSize))) : null]; }))()`);
      for (const [lay, cls, floor, px] of floors) assert.ok(px !== null && px >= floor, `${fonts}: ${lay} .${cls} computes ${px} px, floor ${floor}`);
    }
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
