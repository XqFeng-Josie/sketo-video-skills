// Tests for the bold-block-grid-deck style: the style contract, the conformance decks in every palette
// (Chrome; skipped when Chrome is missing) and the demo and template decks.
//   node --test skills/bold-block-grid-deck/tests/
import { test } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import style from "../scripts/style.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { buildDeck, checkStyle, runCli } from "../scripts/deck/build.mjs";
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
  assert.ok(Object.keys(style.signature).length >= 1);
  for (const [name, sig] of Object.entries(style.signature)) {
    assert.ok(LAYOUTS.includes(sig.fallback), `${name} falls back to a common layout`);
    assert.equal(typeof style.layouts[name], "function");
  }
  assert.equal(style.signature.mosaic.fallback, "columns");
});

test("palettes: muted ones first, the acid one is not the default, ink reads on ground and paper", () => {
  const names = Object.keys(style.palettes);
  assert.notEqual(style.defaults.palette, "acid");
  assert.equal(names[0], style.defaults.palette);
  assert.ok(names.indexOf("acid") > 0);
  assert.ok(Object.values(style.palettes).some((p) => p.dark), "a dark palette");
  for (const [n, p] of Object.entries(style.palettes)) {
    assert.ok(contrast(p.ink, p.ground) >= 7, `${n}: ink on ground`);
    assert.ok(contrast(p.ink, p.paper) >= 7, `${n}: ink on paper`);
    assert.ok(contrast(p.muted, p.paper) >= 4.5, `${n}: muted on paper`);
  }
});

test("every font file is a woff2 shipped with its OFL text", () => {
  const files = readdirSync(join(skill, "assets/fonts"));
  for (const pair of Object.values(style.fonts)) {
    for (const f of Object.values(pair)) {
      assert.ok(existsSync(join(skill, f.file)), f.file);
      const fam = f.family.replace(/\s+/g, "");
      assert.ok(files.includes(`OFL-${fam}.txt`), `OFL text for ${f.family}`);
    }
  }
});

test("style CSS is accepted (no main.deck, no ids) and the text on a field reads", async () => {
  const out = mkdtempSync(join(tmpdir(), "bbg-"));
  try {
    for (const palette of Object.keys(style.palettes)) {
      const r = await buildDeck({ deckPath: fixture("conformance-speaker.json"), style, out, palette });
      assert.equal(r.slides, 17);
    }
    // an accent too dark for ink text: the field switches its text to the light tone
    const css = style.css({ palette: { ...style.palettes.bone, accent: "#1F3A93", name: "bone" }, accentText: "#1F3A93", density: "speaker", scale: 1, safeArea: style.safeArea, fonts: {} });
    assert.match(css, /--on-field: #F/i);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("the mosaic fixtures cover 3, 4, 5 and 6 tiles at the mosaic limits in both densities", () => {
  for (const f of ["mosaic.json", "mosaic-reading.json"]) {
    const d = JSON.parse(readFileSync(fixture(f), "utf8"));
    assert.deepEqual(validate(d, { style }).errors, [], f);
    const counts = new Set(d.slides.map((x) => 1 + x.items.length + (x.statement ? 1 : 0)));
    for (const n of [3, 4, 5, 6]) assert.ok(counts.has(n), `${f}: ${n} tiles`);
    assert.ok(d.slides.every((x) => x.items.some((i) => i.value) || x === d.slides.at(-1)), `${f}: a hero value`);
  }
});

test("mosaic renders 3 to 6 tiles and refuses fewer; under columns it validates", async () => {
  const s = (items, extra = {}) => ({ layout: "mosaic", title: "Numbers that moved", items, ...extra });
  const it = (i, value) => ({ title: `Tile ${i}`, body: "A short line of body text.", ...(value ? { value } : {}) });
  const ctx = { theme: { palette: { ...style.palettes.bone, name: "bone" }, accentText: "#000000", density: "speaker", scale: 1 }, esc: (x) => String(x), inline: (x) => String(x), step: () => "", index: 2, total: 9, deck: { title: "T" }, layout: "mosaic", ornament: () => "" };
  for (let n = 2; n <= 4; n++) {
    const html = style.layouts.mosaic(s(Array.from({ length: n }, (_, i) => it(i, i === 0 ? "41%" : null))), ctx);
    assert.equal((html.match(/class="cell[^"]*\btile\b/g) ?? []).length, n + 1);
  }
  const six = style.layouts.mosaic(s([it(1, "12M"), it(2), it(3, "3x"), it(4)], { statement: "Small teams ship faster." }), ctx);
  assert.equal((six.match(/class="cell[^"]*\btile\b/g) ?? []).length, 6);
  assert.throws(() => style.layouts.mosaic(s([it(1)]), ctx), /at least/);
  assert.throws(() => style.layouts.mosaic(s([it(1), it(2), it(3), it(4)], { statement: "One two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen" }), ctx), /statement at most 16/);
  assert.throws(() => style.layouts.mosaic(s([it(1, "123456789"), it(2)]), ctx), /value at most 8/);
  assert.throws(() => style.layouts.mosaic(s([it(1), { title: "Long", body: Array(17).fill("word").join(" ") }]), ctx), /body at most 16/);
  assert.throws(() => style.layouts.mosaic({ ...s([it(1), it(2)]), title: Array(11).fill("word").join(" ") }, ctx), /title at most 10/);
  const v = validate(normalize({ title: "x", slides: [s([it(1), it(2)]), s([it(1), it(2)]), s([it(1), it(2)])] }), { style });
  assert.deepEqual(v.errors, []);
});

test("brand-map agrees with sketo.json and maps a brand to a full palette", () => {
  const meta = JSON.parse(readFileSync(join(skill, "sketo.json"), "utf8"));
  assert.equal(meta.brandSupport, BRAND_SUPPORT);
  const b = { roles: { ground: "#F4F1EA", ink: "#1D1D1B", accent: "#E5322D", accent2: "#2C5F8A", supports: [], onAccent: "#FFFFFF" }, notes: [], fixes: [] };
  const m = fromBrand(b);
  assert.equal(m.palette.accent, "#E5322D");
  assert.equal(m.palette.ground, "#F4F1EA");
  assert.match(m.palette.paper, /^#[0-9A-F]{6}$/);
});

const decks = [
  ...readdirSync(join(skill, "examples")).filter((d) => /^\d\d$/.test(d)).map((d) => join(skill, "examples", d, "deck.json")),
  ...(existsSync(join(skill, "templates")) ? readdirSync(join(skill, "templates")).filter((f) => f.endsWith(".json")).map((f) => join(skill, "templates", f)) : []),
];

test("each demo and template deck.json validates", () => {
  assert.ok(decks.filter((p) => p.includes("examples")).length >= 3, "three demos");
  assert.ok(decks.filter((p) => p.includes("templates")).length >= 3, "three story templates");
  for (const p of decks) {
    const d = JSON.parse(readFileSync(p, "utf8"));
    const v = validate(d, { style });
    assert.deepEqual(v.errors, [], p);
    assert.deepEqual(v.warnings, [], p);
    if (p.includes("examples")) {
      assert.ok(d.slides.length >= 10, `${p}: at least 10 slides`);
      assert.ok(d.slides.some((s) => s.layout === "mosaic"), `${p}: uses mosaic`);
    }
  }
  const pals = new Set(decks.filter((p) => p.includes("examples")).map((p) => JSON.parse(readFileSync(p, "utf8")).style?.palette));
  assert.ok(pals.size >= 3, "demos use different palettes");
});

// conformance decks (the 17 common layouts) and the mosaic decks (3, 4, 5 and 6 tiles at the mosaic limits,
// tests/fixtures/mosaic*.json), in every palette, plus the other font pairings
const runs = [];
const all = ["conformance.json", "conformance-speaker.json", "mosaic.json", "mosaic-reading.json"];
for (const palette of Object.keys(style.palettes)) for (const f of all) runs.push({ deck: f, palette });
for (const fonts of Object.keys(style.fonts)) if (fonts !== style.defaults.fonts) for (const f of ["conformance.json", "mosaic.json", "mosaic-reading.json"]) runs.push({ deck: f, palette: style.defaults.palette, fonts });

for (const r of runs) {
  test(`conformance ${r.deck} passes every check in palette ${r.palette}${r.fonts ? `, fonts ${r.fonts}` : ""}`, { skip: !chrome && "Chrome not found", timeout: 300_000 }, async () => {
    const out = mkdtempSync(join(tmpdir(), "bbg-conf-"));
    const msgs = [];
    try {
      const argv = [fixture(r.deck), out, "--palette", r.palette, ...(r.fonts ? ["--fonts", r.fonts] : [])];
      const code = await runCli(style, argv, quiet(msgs));
      const report = existsSync(join(out, "quality-report.md")) ? readFileSync(join(out, "quality-report.md"), "utf8") : "";
      assert.equal(code, 0, `${msgs.join("\n")}\n${report.split("\n").filter((l) => /fail|✗|FAIL/i.test(l)).slice(0, 40).join("\n")}`);
    } finally { rmSync(out, { recursive: true, force: true }); }
  });
}

// a brand.json, and a dark and a very light accent override (both decks hold bars and line slides, so
// the chart marks are checked against their panels too)
const brandAndAccents = [
  { name: "a brand.json", deck: "conformance-speaker.json", args: ["--brand", fixture("brand-larkfield/brand.json")] },
  ...[["dark", "#1E1B2E"], ["very light", "#F4F0C8"]].flatMap(([kind, accent]) => ["conformance-speaker.json", "mosaic.json"].map((deck) => ({ name: `a ${kind} accent override`, deck, accent }))),
];
for (const r of brandAndAccents) {
  test(`${r.deck} passes every check with ${r.name}`, { skip: !chrome && "Chrome not found", timeout: 300_000 }, async () => {
    const dir = mkdtempSync(join(tmpdir(), "bbg-var-"));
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
      const code = await runCli(style, [deckPath, out, ...(r.args ?? ["--brand", "none"])], quiet(msgs));
      const report = existsSync(join(out, "quality-report.md")) ? readFileSync(join(out, "quality-report.md"), "utf8") : "";
      assert.equal(code, 0, `${msgs.join("\n")}\n${report.split("\n").filter((l) => /fail|✗|FAIL/i.test(l)).slice(0, 40).join("\n")}`);
      if (r.args) assert.match(report + msgs.join("\n"), /Larkfield|brand/i);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

test("text with HTML-special characters is escaped through every layout and mosaic field", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bbg-esc-"));
  try {
    const bad = `<i>&"'`;
    const skip = new Set(["layout", "src", "photo", "alt"]);
    const poison = (v, k) => {
      if (typeof v === "string" && !skip.has(k)) { const r = v.replace(/^\S+/, bad); return r.length <= v.length || v.length < bad.length ? r : bad; } // same length, so the limits still hold
      if (Array.isArray(v)) return v.map((x) => poison(x));
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, typeof x === "number" ? x : poison(x, kk)]));
      return v;
    };
    const deck = JSON.parse(readFileSync(fixture("conformance-speaker.json"), "utf8"));
    const sigs = JSON.parse(readFileSync(fixture("mosaic.json"), "utf8")).slides.filter((sl) => style.signature[sl.layout]);
    deck.title = `${bad} deck`;
    deck.footer = `${bad} footer`;
    deck.slides = [...deck.slides, ...sigs].map((sl) => poison(sl));
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    copyFileSync(fixture("photo.jpg"), join(dir, "photo.jpg"));
    const { html } = await buildDeck({ deckPath: p, style, out: join(dir, "out"), brand: false, log() {} });
    assert.ok(!html.includes(bad), "no raw <i>&\"' anywhere in the page");
    assert.ok(!/<i>/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "no <i> element made from user text");
    assert.ok(html.includes("&lt;i&gt;&amp;"), "the text is shown escaped");
    for (const l of [...LAYOUTS, ...Object.keys(style.signature)]) assert.match(html, new RegExp(`data-layout="${l}"`), l);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a build is byte-for-byte deterministic", async () => {
  const dir = mkdtempSync(join(tmpdir(), "bbg-det-"));
  try {
    for (const f of ["conformance-speaker.json", "mosaic.json"]) {
      const a = await buildDeck({ deckPath: fixture(f), style, out: join(dir, "a"), brand: false, log() {} });
      const b = await buildDeck({ deckPath: fixture(f), style, out: join(dir, "b"), brand: false, log() {} });
      assert.ok(a.html === b.html, `${f}: two builds differ`);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
