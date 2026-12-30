// Tests for studio-blocks-deck: the style contract, palettes and tones, the stacked-blocks signature and
// its own limits, determinism, the brand map, the demo and template decks, and (Chrome; skipped when it
// is missing) every check through runCli with exports on, for: both conformance decks and the
// stacked-blocks decks in every palette, every other font pairing, a cross palette x font run, two
// brands and a dark and a very light accent override.
//   node --test skills/studio-blocks-deck/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import style from "../scripts/style.mjs";
import { tones } from "../scripts/tones.mjs";
import { STACK_LIMITS } from "../scripts/layouts.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { buildDeck, checkStyle, checkStyleCss, runCli } from "../scripts/deck/build.mjs";
import { findChrome } from "../scripts/chrome.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { BRAND_SUPPORT, fromBrand } from "../scripts/brand-map.mjs";

const here = import.meta.dirname;
const skill = resolve(here, "..");
const fixture = (f) => join(here, "fixtures", f);
const chrome = (() => { try { return findChrome(); } catch { return null; } })();
const quiet = (sink) => ({ log() {}, error: (m) => sink.push(m) });

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, every signature has a common fallback", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(Object.keys(style.palettes).length >= 4);
  const n = Object.keys(style.fonts).length;
  assert.ok(n >= 2 && n <= 3, `font pairings: ${n}`);
  assert.deepEqual(Object.keys(style.signature), ["stacked-blocks"]);
  assert.equal(style.signature["stacked-blocks"].fallback, "columns");
  for (const [name, sig] of Object.entries(style.signature)) {
    assert.ok(LAYOUTS.includes(sig.fallback), `${name} falls back to a common layout`);
    assert.equal(typeof style.layouts[name], "function");
  }
});

test("palettes: muted ones first, the loud one last and never the default, ink and muted read, no navy dark", () => {
  const names = Object.keys(style.palettes);
  assert.equal(names[0], style.defaults.palette);
  assert.equal(names.at(-1), "pop");
  assert.notEqual(style.defaults.palette, "pop");
  assert.ok(Object.values(style.palettes).some((p) => p.dark), "a dark palette");
  for (const [n, p] of Object.entries(style.palettes)) {
    assert.ok(contrast(p.ink, p.ground) >= 7, `${n}: ink on ground`);
    assert.ok(contrast(p.ink, p.paper) >= 7, `${n}: ink on paper`);
    assert.ok(contrast(p.muted, p.ground) >= 4.5, `${n}: muted on ground`);
    assert.ok(/^#[0-9A-F]{6}$/.test(p.block3) && /^#[0-9A-F]{6}$/.test(p.block4), `${n}: block3 and block4`);
    if (p.dark) {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(p.ground.slice(i, i + 2), 16));
      assert.ok(!(b > r + 12 && b > g), `${n}: a dark ground must not be navy`);
    }
  }
});

test("tones: text on every block reads, and the ink reads on the cross block, for any palette or accent", () => {
  const accents = [null, "#1F2A44", "#F4F1B8", "#E5322D", "#2F5BD3", "#C8FF2E", "#777777"];
  for (const [name, pal] of Object.entries(style.palettes)) {
    for (const accent of accents) {
      const palette = { ...pal, name, ...(accent ? { accent } : {}) };
      const t = tones({ palette, accentText: palette.accent, fonts: {}, scale: 1 });
      for (const [k, bg] of Object.entries(t.blocks)) assert.ok(contrast(t.text[k], bg) >= 4.5, `${name} ${accent}: text on ${k} ${bg}`);
      assert.ok(contrast(palette.ink, t.blocks.x) >= 4.5, `${name} ${accent}: ink on the cross block`);
      assert.ok(contrast(t.labelOnPaper, t.paper) >= 4.5, `${name} ${accent}: accent labels on paper`);
    }
  }
});

test("every font file is a woff2 shipped with its OFL text", () => {
  const files = readdirSync(join(skill, "assets/fonts"));
  for (const pair of Object.values(style.fonts)) {
    for (const f of Object.values(pair)) {
      assert.ok(f.file.endsWith(".woff2") && existsSync(join(skill, f.file)), f.file);
      const stem = f.file.split("/").pop().replace(/(-[A-Za-z]+)?\.woff2$/, "");
      assert.ok(files.includes(`OFL-${stem}.txt`), `OFL text for ${f.family} (OFL-${stem}.txt)`);
    }
  }
});

test("style CSS is accepted (no main.deck, no ids), with no filter and no gradient, in every palette", async () => {
  for (const palette of Object.keys(style.palettes)) {
    const r = await buildDeck({ deckPath: fixture("conformance-speaker.json"), style, palette, brand: "none" });
    assert.equal(r.slides, 17);
    const css = style.css(r.theme);
    assert.deepEqual(checkStyleCss(css), []);
    assert.ok(!/filter\s*:/.test(css), "no CSS filter");
    assert.ok(!/gradient\(/.test(css) && !/gradient\(/.test(r.html.replace(/<script[\s\S]*?<\/script>/g, "")), "no gradients");
    assert.ok(!/feTurbulence/.test(r.html), "no feTurbulence");
  }
});

test("the stacked-blocks fixtures cover 3, 4 and 5 blocks at the signature's limits in both densities", () => {
  for (const [f, line] of [["stacked.json", STACK_LIMITS.line[0]], ["stacked-reading.json", STACK_LIMITS.line[1]]]) {
    const d = JSON.parse(readFileSync(fixture(f), "utf8"));
    assert.deepEqual(validate(normalize(d), { style }).errors, [], f);
    const counts = new Set(d.slides.map((x) => x.items.length + (x.extra?.length ?? 0)));
    for (const n of [3, 4, 5]) assert.ok(counts.has(n), `${f}: ${n} blocks`);
    for (const x of d.slides) {
      const blocks = [...x.items, ...(x.extra ?? [])];
      const max = blocks.length === 5 && line === STACK_LIMITS.line[0] ? STACK_LIMITS.line5 : line;
      assert.ok(blocks.every((b) => b.title.split(" ").length === STACK_LIMITS.label && b.body.split(" ").length === max), `${f}: every block at the limits`);
    }
    assert.ok(d.slides.some((x) => x.title.split(" ").length === STACK_LIMITS.title), `${f}: a title at the limit`);
  }
});

const ctxFor = (density = "speaker") => ({
  theme: { palette: { ...style.palettes.clay, name: "clay" }, accentText: "#000000", density, scale: density === "reading" ? 0.8 : 1, fonts: { name: "studio" } },
  esc: (x) => String(x), inline: (x) => String(x), step: () => "", img: (x) => x, index: 3, total: 9, deck: { title: "T" }, layout: "stacked-blocks", ornament: () => "",
});
const blk = (title = "Brand system", body = "Type, colour and motion rules in one place.") => ({ title, body });
const stack = (items, extra) => ({ layout: "stacked-blocks", title: "How the studio is built", items, ...(extra ? { extra } : {}) });
const many = (n, word = "word") => Array(n).fill(word).join(" ");

test("stacked-blocks renders 3 to 5 blocks and rejects every limit of its own, naming the slide", () => {
  const ctx = ctxFor();
  for (const [items, extra, n] of [[[blk(), blk(), blk()], null, 3], [[blk(), blk(), blk(), blk()], null, 4], [[blk(), blk(), blk(), blk()], [blk()], 5], [[blk(), blk()], [blk()], 3]]) {
    const html = style.layouts["stacked-blocks"](stack(items, extra), ctx);
    assert.equal((html.match(/class="pl /g) ?? []).length, n);
  }
  const rejects = (s, re, c = ctx) => assert.throws(() => style.layouts["stacked-blocks"](s, c), (e) => e.name === "DeckError" && /^slide 3: stacked-blocks: /.test(e.message) && re.test(e.message));
  rejects(stack([blk(), blk()]), /3 to 5 blocks .* got 2/);
  rejects(stack([blk(), blk(), blk(), blk()], [blk(), blk()]), /extra must be an array of at most 1/);
  rejects(stack([blk(), blk(), blk()], blk()), /extra must be an array/);
  rejects({ ...stack([blk(), blk(), blk()]), title: many(STACK_LIMITS.title + 1) }, /title at most 10 words, got 11/);
  rejects(stack([blk(), blk(many(STACK_LIMITS.label + 1)), blk()]), /block 2 label \(title\) at most 4 words, got 5/);
  rejects(stack([blk(), blk(), blk("Edge", many(STACK_LIMITS.line[0] + 1))]), /block 3 line \(body\) at most 12 words, got 13/);
  rejects(stack([blk(), blk(), blk("Edge", many(STACK_LIMITS.line[1] + 1))]), /block 3 line \(body\) at most 18 words, got 19/, ctxFor("reading"));
  rejects(stack([blk(), blk(), blk(), blk()], [blk("Edge", many(STACK_LIMITS.line5 + 1))]), /block 5 line \(body\) at most 10 words with 5 blocks, got 11/);
  assert.doesNotThrow(() => style.layouts["stacked-blocks"](stack([blk(), blk(), blk(), blk()], [blk("Edge", many(STACK_LIMITS.line5))]), ctxFor()));
  assert.doesNotThrow(() => style.layouts["stacked-blocks"](stack([blk(), blk(), blk(), blk()], [blk("Edge", many(STACK_LIMITS.line[1]))]), ctxFor("reading")));
  assert.doesNotThrow(() => style.layouts["stacked-blocks"](stack([blk(), blk(), blk("Edge", many(STACK_LIMITS.line[1]))]), ctxFor("reading")));
  rejects(stack([blk(), { title: "No body" }, blk()]), /block 2 needs a title and a body/);
  // under the engine, the slide validates against its columns fallback
  const v = validate(normalize({ title: "x", slides: [stack([blk(), blk(), blk()]), stack([blk(), blk(), blk()]), stack([blk(), blk(), blk()])] }), { style });
  assert.deepEqual(v.errors, []);
});

// The family's size floors, for speaker density at the schema maxima (the conformance and stacked decks)
const FLOORS = {
  single: { min: 32, layouts: { bullets: /<p class="t"[^>]*font-size: (\d+)px/g, statement: /<p class="d"[^>]*font-size: (\d+)px/g, quote: /<blockquote class="d"[^>]*font-size: (\d+)px/g, bignumber: /<p class="t"[^>]*font-size: (\d+)px/g, image: /<p class="t"[^>]*font-size: (\d+)px/g, "stacked-blocks": /<p class="t"[^>]*font-size: (\d+)px/g } },
  card: { min: 26, layouts: { columns: /<p class="t"[^>]*font-size: (\d+)px/g, process: /<p class="t"[^>]*font-size: (\d+)px/g, comparison: /<li class="t"[^>]*font-size: (\d+)px/g } },
  label: { min: 32, layouts: { columns: /<h3 class="d"[^>]*font-size: (\d+)px/g, process: /<h3 class="d"[^>]*font-size: (\d+)px/g, comparison: /<h3 class="d"[^>]*font-size: (\d+)px/g, "stacked-blocks": /<h3 class="d"[^>]*font-size: (\d+)px/g } },
};

test("speaker density at the limits keeps the family's size floors, in every font pairing", async () => {
  for (const fonts of Object.keys(style.fonts)) {
    for (const f of ["conformance-speaker.json", "stacked.json"]) {
      const r = await buildDeck({ deckPath: fixture(f), style, fonts, brand: "none" });
      const slides = r.html.split('<section class="slide"').slice(1).filter((x) => /^[^>]*data-layout="/.test(x));
      const seen = new Set();
      for (const sl of slides) {
        const layout = /data-layout="([^"]+)"/.exec(sl)[1];
        const html = sl.split("<aside")[0];
        for (const [kind, { min, layouts }] of Object.entries(FLOORS)) {
          const re = layouts[layout];
          if (!re) continue;
          const sizes = [...html.matchAll(re)].map((m) => +m[1]);
          assert.ok(sizes.length, `${fonts} ${f} ${layout}: ${kind} sizes found`);
          assert.ok(Math.min(...sizes) >= min, `${fonts} ${f} ${layout}: ${kind} ${Math.min(...sizes)} px < ${min} px`);
          seen.add(`${layout}/${kind}`);
        }
      }
      if (f === "stacked.json") assert.ok(seen.has("stacked-blocks/single") && seen.has("stacked-blocks/label"));
      else assert.equal(seen.size, 11, `${fonts}: every floored layout measured (${[...seen].join(", ")})`);
    }
  }
});

test("two builds of the same deck are byte-identical", async () => {
  for (const f of ["conformance.json", "stacked.json"]) {
    const a = await buildDeck({ deckPath: fixture(f), style, brand: "none" });
    const b = await buildDeck({ deckPath: fixture(f), style, brand: "none" });
    assert.equal(a.html, b.html, f);
  }
});

test("brand-map agrees with sketo.json and maps a brand to a full palette", () => {
  const meta = JSON.parse(readFileSync(join(skill, "sketo.json"), "utf8"));
  assert.equal(meta.brandSupport, BRAND_SUPPORT);
  const b = { roles: { ground: "#F4F1EA", ink: "#1D1D1B", accent: "#E5322D", accent2: "#2C5F8A", supports: [], onAccent: "#FFFFFF" }, notes: [], fixes: [] };
  const m = fromBrand(b);
  assert.equal(m.palette.accent, "#E5322D");
  assert.equal(m.palette.accent2, "#2C5F8A");
  assert.equal(m.palette.ground, "#F4F1EA");
  assert.match(m.palette.paper, /^#[0-9A-F]{6}$/);
  assert.ok(contrast(m.palette.muted, m.palette.ground) >= 4.5);
});

const decks = [
  ...readdirSync(join(skill, "examples")).filter((d) => /^\d\d$/.test(d)).map((d) => join(skill, "examples", d, "deck.json")),
  ...(existsSync(join(skill, "templates")) ? readdirSync(join(skill, "templates")).filter((f) => f.endsWith(".json")).map((f) => join(skill, "templates", f)) : []),
];

test("three demos and three story templates validate with no warnings and build; demos are 10-14 slides and use stacked-blocks", async () => {
  const demos = decks.filter((p) => p.includes("examples"));
  assert.equal(demos.length, 3, "exactly three demos");
  assert.ok(decks.filter((p) => p.includes("templates")).length >= 3, "three story templates");
  for (const p of decks) {
    const d = JSON.parse(readFileSync(p, "utf8"));
    const v = validate(normalize(d), { style });
    assert.deepEqual(v.errors, [], p);
    assert.deepEqual(v.warnings, [], p);
    await buildDeck({ deckPath: p, style, brand: "none" }); // the signature's own limits are checked at render
    if (p.includes("examples")) {
      assert.ok(d.slides.length >= 10 && d.slides.length <= 14, `${p}: 10-14 slides, got ${d.slides.length}`);
      assert.ok(d.slides.some((s) => s.layout === "stacked-blocks"), `${p}: uses stacked-blocks`);
      assert.ok(new Set(d.slides.map((s) => s.layout)).size >= 9, `${p}: uses most layouts`);
      for (const f of ["prompt.md", "deck.html", "deck.pdf", "contact-sheet.jpg", "meta.json"]) assert.ok(existsSync(join(p, "..", f)), `${p}: ${f}`);
    }
  }
  const styles = demos.map((p) => JSON.parse(readFileSync(p, "utf8")).style ?? {});
  assert.equal(new Set(styles.map((s) => s.palette)).size, 3, "demos use different palettes");
  assert.equal(new Set(styles.map((s) => s.density ?? "speaker")).size, 2, "demos use both densities");
  assert.ok(existsSync(join(skill, "examples/card.jpg")) && existsSync(join(skill, "examples/card.mp4")), "card.jpg and card.mp4");
});

// ---------------------------------------------------------------- Chrome: every check through runCli

const runs = [];
const conf = ["conformance.json", "conformance-speaker.json"];
const stacks = ["stacked.json", "stacked-reading.json"];
for (const palette of Object.keys(style.palettes)) for (const deck of [...conf, ...stacks]) runs.push({ deck, palette });
for (const fonts of Object.keys(style.fonts).filter((f) => f !== style.defaults.fonts)) for (const deck of [...conf, ...stacks]) runs.push({ deck, fonts });
for (const [palette, fonts] of [["night", "syne"], ["fig", "serif"]]) for (const deck of ["conformance.json", "stacked.json"]) runs.push({ deck, palette, fonts });
for (const name of ["saas-blue", "acid-lime"]) runs.push({ deck: "conformance.json", brand: fixture(`brands/${name}/brand.json`), label: `brand ${name}` });
for (const accent of ["#1F2A44", "#F4F1B8"]) runs.push({ deck: "conformance.json", accent, label: `accent ${accent}` });

for (const r of runs) {
  const name = `${r.deck} passes every check${r.palette ? ` in palette ${r.palette}` : ""}${r.fonts ? ` with fonts ${r.fonts}` : ""}${r.label ? ` with ${r.label}` : ""}`;
  test(name, { skip: !chrome && "Chrome not found", timeout: 300_000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "studio-blocks-"));
    const msgs = [];
    try {
      let deckPath = fixture(r.deck);
      if (r.accent) {
        const d = JSON.parse(readFileSync(deckPath, "utf8"));
        d.accent = r.accent;
        deckPath = join(dir, "deck.json");
        writeFileSync(deckPath, JSON.stringify(d));
        copyFileSync(fixture("photo.jpg"), join(dir, "photo.jpg"));
      }
      const out = join(dir, "out");
      const argv = [deckPath, out, ...(r.palette ? ["--palette", r.palette] : []), ...(r.fonts ? ["--fonts", r.fonts] : []), "--brand", r.brand ?? "none"];
      const code = await runCli(style, argv, quiet(msgs));
      const report = existsSync(join(out, "quality-report.md")) ? readFileSync(join(out, "quality-report.md"), "utf8") : "";
      assert.equal(code, 0, `${msgs.join("\n")}\n${report.split("\n").filter((l) => /fail|✗/i.test(l)).slice(0, 40).join("\n")}`);
      if (r.brand) assert.match(readFileSync(join(out, "deck.html"), "utf8"), r.brand.includes("saas") ? /#2F5BD3/i : /#C8FF2E/i, "the brand accent is used");
      if (r.accent) assert.ok(readFileSync(join(out, "deck.html"), "utf8").toUpperCase().includes(r.accent), "the accent override is used");
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test("a symbol counts at least the engine stand-in's advance (★ 1.04 em), never the style's flat average", async () => {
  const m = await import("../scripts/fit.mjs");
  assert.equal(m.wrapLines("★★★★★★★★★★", 100, 1000, 0.5), Infinity, "10 stars at 1.04 em run past 950 px");
  assert.equal(m.wrapLines("abcdefghij", 100, 1000, 0.5), 1);
});

test("the closing contact goes through ctx.contact (never broken at a hyphen) and refuses, naming the slide, what cannot fit at the floor", async () => {
  const { resolveTheme, contactHtml, esc, inline, initials, DeckError } = await import("../scripts/deck/build.mjs");
  const { theme } = resolveTheme({ slides: [] }, style);
  const ctx = { theme, esc, inline, contact: contactHtml, initials, index: 9, total: 9, deck: { title: "T", slides: [] }, layout: "closing", chart: { fmt: String }, img: (x) => x, ornament: () => "", step: () => "", textWidth: () => 0 };
  const close = (contact) => style.layouts.closing({ layout: "closing", title: "Thanks", contact }, ctx);
  assert.ok(close("hello@north-harbour-tool-library-and-repair-cafe.example.org").includes('<span style="white-space:nowrap">north-harbour-tool-library-and-repair-cafe.example.org</span>'));
  assert.throws(() => close(`hello@${"north-harbour-".repeat(9)}example.org`), (e) => e instanceof DeckError && /^slide 9 \(closing\): the contact/.test(e.message));
});
