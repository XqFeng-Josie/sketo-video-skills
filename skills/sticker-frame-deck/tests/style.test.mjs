// sticker-frame-deck: the style module meets the deck contract; the stickers are real ornaments whose
// peeled flaps never cover their own word or icon; sticker-card enforces its own limits; builds are
// deterministic; the demos validate; and (Chrome) both shared conformance decks, the sticker-card
// decks at their limits, every font pairing, a brand and two accent overrides pass every check.
// Run: node --test skills/sticker-frame-deck/tests/style.test.mjs  (the Chrome tests skip without Chrome)
import test, { describe } from "node:test";
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import style, { tones, measure, STICKER_CARD } from "../scripts/style.mjs";
import { kind, KINDS, ICON_NAMES, stickerGeometry, overlaps, burst, wavy, circle, roundRect, arrow, MAX_PEEL } from "../scripts/ornaments.mjs";
import { findChrome, launch, removeProfileSync } from "../scripts/chrome.mjs";
import { buildDeck, checkStyle, checkStyleCss, contactHtml, DeckError } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { exportDeck } from "../scripts/deck/export.mjs";
import { checkDeck } from "../scripts/deck/check.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";

const FX = new URL("./fixtures/", import.meta.url).pathname;
const EX = new URL("../examples/", import.meta.url).pathname;
const skip = findChrome() ? false : "Chrome not installed";

test("style module has all 17 layouts, at least 4 palettes, 2-3 font pairings and sticker-card with a statement fallback", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(Object.keys(style.palettes).length >= 4);
  const pairs = Object.keys(style.fonts).length;
  assert.ok(pairs >= 2 && pairs <= 3);
  assert.deepEqual(style.signature, { "sticker-card": { fallback: "statement" } });
  assert.equal(typeof style.layouts["sticker-card"], "function");
});

test("muted palettes come first, the loud one last, and every palette reads", () => {
  const names = Object.keys(style.palettes);
  assert.equal(style.defaults.palette, names[0]);
  assert.equal(style.palettes[names[0]].dark, false);
  assert.equal(names[names.length - 1], "pop", "the loud palette goes last");
  for (const [n, p] of Object.entries(style.palettes)) {
    assert.ok(contrast(p.ink, p.ground) >= 7, `${n}: ink on the page`);
    assert.ok(contrast(p.ink, p.paper) >= 7, `${n}: ink on the cards`);
    assert.ok(contrast(p.muted, p.ground) >= 4.5, `${n}: muted on the page`);
    assert.ok(contrast(p.frame, p.ground) >= 1.4, `${n}: the frame stands off the page`);
    const t = tones({ palette: { ...p, name: n }, accentText: p.accent });
    assert.ok(contrast(t.onFrame, p.frame) >= 4.5, `${n}: footer on the frame`);
  }
});

test("every sticker is a real ornament: svg, data-ornament, free of its plate, no filter, id, gradient or URL", () => {
  for (const k of KINDS) {
    for (const peel of [undefined, { angle: 40, depth: 0.12 }]) {
      const svg = kind(k, 180, { color: "#C0603F", peel, seed: 3, icon: ["burst", "badge", "dot", "bubble"].includes(k) ? "star" : undefined });
      assert.match(svg, /^<svg [^>]*data-ornament[^>]*data-ornament-name="[^"]+"[^>]*data-plate="free"/, k);
      assert.ok(!/filter|feTurbulence|Gradient|clipPath|\sid=|https?:|xmlns/.test(svg), `${k}: flat shapes only`);
    }
  }
  for (const name of Object.keys(style.ornaments)) {
    const svg = style.ornaments[name]({ theme: { palette: style.palettes.sage } });
    assert.match(svg, /^<svg [^>]*data-ornament/, name);
  }
  assert.ok(ICON_NAMES.length >= 6);
});

test("stickers are deterministic for a seed", () => {
  const a = kind("burst", 220, { color: "#7D98AC", text: "NEW", size: 44, seed: 7, rot: 6, peel: { angle: 30, depth: 0.12 } });
  const b = kind("burst", 220, { color: "#7D98AC", text: "NEW", size: 44, seed: 7, rot: 6, peel: { angle: 30, depth: 0.12 } });
  assert.equal(a, b);
});

test("a peel stays shallow and never folds over a sticker's word or icon, at any angle and rotation", () => {
  const shapes = {
    burst: burst(240), badge: wavy(220), dot: circle(140), label: roundRect(300, 110, 22),
    bubble: roundRect(280, 170, 70, { x: -50, w: 60, len: 70, lean: -50 }), arrow: arrow(300, 160),
  };
  const contents = [
    { text: "No.\n1", size: 46 }, { text: "Fewer alarms", size: 40, textW: 230 }, { text: "-20%", size: 40 },
    { icon: "smile", iconSize: 100 }, { icon: "check", iconSize: 70 },
  ];
  let peeled = 0;
  for (const [name, shape] of Object.entries(shapes)) {
    for (const c of contents) {
      for (let angle = 0; angle < 360; angle += 15) {
        for (const rot of [-9, 0, 8]) {
          const g = stickerGeometry({ shape, rot, peel: { angle, depth: 0.5 }, ...c });
          if (!g.flap) continue;
          peeled++;
          for (const b of g.boxes) assert.ok(!overlaps(g.flap, b), `${name} ${JSON.stringify(c)} peel ${angle}° rot ${rot}°: flap covers the content`);
          // never deeper than MAX_PEEL of the sticker's size
          const depth = Math.max(...g.flap.map(([x, y]) => -(x * g.fold.ux + y * g.fold.uy - g.fold.h)));
          assert.ok(depth <= MAX_PEEL * g.span + 1, `${name} peel depth ${depth.toFixed(1)} > ${(MAX_PEEL * g.span).toFixed(1)}`);
        }
      }
    }
  }
  assert.ok(peeled > 100, `peels happened (${peeled})`);
});

test("style CSS targets .deck descendants only and has no filter, in every palette and font pairing", async () => {
  for (const palette of Object.keys(style.palettes)) {
    for (const fonts of Object.keys(style.fonts)) {
      const r = await buildDeck({ deckPath: join(FX, "signatures-speaker.json"), style, palette, fonts, brand: "none" });
      const css = style.css(r.theme);
      assert.deepEqual(checkStyleCss(css), []);
      assert.ok(!/filter\s*:|feTurbulence|gradient\(/i.test(css), "no filter or gradient");
    }
  }
});

test("two builds of the same deck are byte-identical", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sticker-frame-det-"));
  try {
    const a = await buildDeck({ deckPath: join(FX, "conformance.json"), style, out: join(dir, "a"), brand: "none" });
    const b = await buildDeck({ deckPath: join(FX, "conformance.json"), style, out: join(dir, "b"), brand: "none" });
    assert.equal(readFileSync(a.htmlPath, "utf8"), readFileSync(b.htmlPath, "utf8"));
    const c = await buildDeck({ deckPath: join(FX, "signatures-reading.json"), style, out: join(dir, "c"), palette: "cocoa", brand: "none" });
    const d = await buildDeck({ deckPath: join(FX, "signatures-reading.json"), style, out: join(dir, "d"), palette: "cocoa", brand: "none" });
    assert.equal(readFileSync(c.htmlPath, "utf8"), readFileSync(d.htmlPath, "utf8"));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- sticker-card limits

const ctx = (density = "speaker") => ({
  theme: { palette: { ...style.palettes.sage, name: "sage" }, accentText: "#9A4A2F", density, scale: density === "reading" ? 0.8 : 1, fonts: style.fonts.bricolage },
  esc: (x) => String(x), inline: (x) => String(x), step: () => "", index: 4, total: 9, deck: { title: "T" }, layout: "sticker-card", chart: {}, img: (x) => x, ornament: () => "",
});
const card = (stickers, extra = {}) => style.layouts["sticker-card"]({ layout: "sticker-card", text: "Small fixes, found early, save the weekend.", stickers, ...extra }, ctx());

test("sticker-card renders 1 to 3 stickers with the speaker's words, and an icon burst by default", () => {
  assert.equal(STICKER_CARD.stickers[1], 3);
  const one = card(undefined);
  assert.equal((one.match(/data-ornament-name=/g) ?? []).length, 1);
  const three = card([{ shape: "burst", word: "New" }, { shape: "label", word: "Pilot result" }, { shape: "bubble", word: "Quiet nights" }]);
  assert.equal((three.match(/data-ornament-name=/g) ?? []).length, 3);
  for (const w of ["New", "Pilot result", "Quiet nights"]) assert.ok(three.includes(w), w);
  for (const k of ["burst", "badge", "dot", "label", "bubble", "arrow", "heart", "bolt"]) card([{ shape: k, ...(k === "label" ? { word: "Go" } : {}) }]);
});

test("sticker-card refuses what it cannot hold, naming the slide", () => {
  const no = (stickers, re) => assert.throws(() => card(stickers), (e) => /^slide 4: sticker-card/.test(e.message) && re.test(e.message), String(re));
  no([], /1 to 3 stickers, got 0/);
  no([{}, {}, {}, {}], /1 to 3 stickers, got 4/);
  no({ shape: "burst" }, /must be an array/);
  no(["burst"], /must be an object/);
  no([{ shape: "star" }], /shape "star" is not one of/);
  no([{ shape: "burst", word: "one two three" }], /at most 2 words, got 3/);
  no([{ shape: "label", word: "Thirteen chars" }], /at most 12 characters, got 14/);
  no([{ shape: "heart", word: "love" }], /carries no word/);
  no([{ shape: "burst", word: "New", icon: "star" }], /a word or an icon, not both/);
  no([{ shape: "label" }], /label sticker needs a word/);
  no([{ shape: "burst", icon: "rocket" }], /icon "rocket" is not one of/);
  no([{ shape: "arrow", icon: "star" }], /carries no icon/);
  no([{ shape: "dot", word: "Twelve" }], /dot sticker holds at most 5 characters/);
  no([{ shape: "badge", word: "Installation" }], /at most 9 characters; "Installation" has 12/);
  no([{ shape: "burst", word: "Unbelievable" }], /"Unbelievable" has 12/);
  no([{ shape: "burst", word: "" }], /word must be text/);
});

test("a symbol outside a face's table counts at least the engine stand-in's advance (★ 1.04 em, № 1.1 em, ✓ 0.88 em), never 0.6 em", () => {
  for (const fonts of Object.keys(style.fonts)) {
    const c = { ...ctx(), theme: { ...ctx().theme, fonts: style.fonts[fonts] } };
    for (const role of ["display", "body", "bold"]) {
      assert.ok(measure(c, role, "★★★★★", 100) >= 5 * 1.0 * 100, `${fonts} ${role} ★`);
      assert.ok(measure(c, role, "№", 100) >= 1.0 * 100, `${fonts} ${role} №`);
      assert.ok(measure(c, role, "✓", 100) >= 0.85 * 100, `${fonts} ${role} ✓`);
    }
  }
});

test("the closing contact breaks only where ctx.contact lets it, steps down to 24 px, then refuses naming the slide", () => {
  const close = (contact) => style.layouts.closing({ layout: "closing", title: "Thanks", contact }, { ...ctx(), layout: "closing", contact: contactHtml, index: 9 });
  const size = (html) => Number(html.match(/class="sf-contact" style="font-size:(\d+)px/)[1]);
  const html = close("hello@north-harbour-tool-library-and-repair-cafe.example.org");
  assert.ok(html.includes('<span style="white-space:nowrap">north-harbour-tool-library-and-repair-cafe.example.org</span>'));
  assert.equal(size(html), 32);
  // one unbreakable run too wide for 32 px steps the size down
  const long = `hello@${"north-harbour-".repeat(5)}example.org`;
  const z = size(close(long));
  assert.ok(z < 32 && z >= 24, String(z));
  assert.throws(() => close(`hello@${"north-harbour-".repeat(8)}example.org`), (e) => e instanceof DeckError && /^slide 9 \(closing\): the contact/.test(e.message));
});

test("under the engine, sticker-card validates against statement's limits", () => {
  const deck = { title: "T", slides: [{ layout: "title", title: "A" }, { layout: "sticker-card", text: Array(26).fill("word").join(" "), stickers: [{ shape: "dot" }] }, { layout: "closing", title: "B" }] };
  assert.match(validate(normalize(deck), { style }).errors.join("\n"), /slide 2: statement: text at most 25 words, got 26/);
  deck.slides[1].text = "Short and true.";
  assert.deepEqual(validate(normalize(deck), { style }).errors, []);
});

test("the sticker-card fixtures sit at the limits", () => {
  for (const [f, max] of [["signatures-speaker.json", 25], ["signatures-reading.json", 45]]) {
    const d = JSON.parse(readFileSync(join(FX, f), "utf8"));
    const sc = d.slides.filter((s) => s.layout === "sticker-card");
    assert.ok(sc.some((s) => s.text.split(/\s+/).length === max), `${f}: a ${max}-word statement`);
    assert.ok(sc.some((s) => s.stickers?.length === 3), `${f}: three stickers`);
    assert.ok(sc.some((s) => s.stickers?.some((k) => k.word?.length === 12)), `${f}: a 12-character word`);
    assert.ok(sc.some((s) => s.kicker && s.footnote), `${f}: kicker and footnote`);
    for (const k of KINDS) assert.ok(sc.some((s) => s.stickers?.some((x) => x.shape === k)), `${f}: shape ${k}`);
  }
});

test("words, kickers and alt text are escaped: <, & and \" never make a raw tag", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sticker-frame-esc-"));
  try {
    copyFileSync(join(FX, "photo.jpg"), join(dir, "photo.jpg"));
    const deck = {
      title: "Escapes", lang: "en", brand: false, slides: [
        { layout: "title", title: "Escapes", kicker: 'Hi <i>"x"</i> & y' },
        { layout: "sticker-card", kicker: 'A <b>"bold"</b> & co', text: "Plain words here.", stickers: [{ shape: "label", word: '<b>&"' }, { shape: "dot", word: "<&>" }, { shape: "bubble", word: '"a"&<b' }] },
        { layout: "image", src: "photo.jpg", alt: '<img src=x onerror="1"> & "q"', caption: "A caption." },
        { layout: "closing", title: "Done" },
      ],
    };
    writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
    const r = await buildDeck({ deckPath: join(dir, "deck.json"), style, out: join(dir, "out"), brand: "none" });
    for (const raw of ["<i>", "<b>", "<b ", "<img src=x", '"bold"</b>']) assert.ok(!r.html.includes(raw), `raw ${raw}`);
    for (const esc of ["&lt;b&gt;&amp;&quot;", "&lt;&amp;&gt;", "&quot;a&quot;&amp;&lt;b", "&lt;i&gt;", "&lt;img src=x"]) assert.ok(r.html.includes(esc), `escaped ${esc}`);
    // a newline inside a word is a space, the same on every shape
    const nl = style.layouts["sticker-card"]({ layout: "sticker-card", text: "Short.", stickers: [{ shape: "label", word: "Top\nask" }] }, ctx());
    const sp = style.layouts["sticker-card"]({ layout: "sticker-card", text: "Short.", stickers: [{ shape: "label", word: "Top ask" }] }, ctx());
    assert.equal(nl, sp);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------- demos

test("each demo validates in this style: 10-14 slides, sticker-card used, both densities and three palettes across them", () => {
  const densities = new Set(), palettes = new Set();
  for (const d of ["01", "02", "03"]) {
    const p = join(EX, d, "deck.json");
    assert.ok(existsSync(p), `examples/${d}/deck.json`);
    const deck = normalize(JSON.parse(readFileSync(p, "utf8")));
    const { errors } = validate(deck, { style });
    assert.deepEqual(errors, [], `examples/${d}`);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `examples/${d}: ${deck.slides.length} slides`);
    assert.ok(deck.slides.some((s) => s.layout === "sticker-card"), `examples/${d}: uses sticker-card`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 9, `examples/${d}: most layouts`);
    densities.add(deck.style?.density ?? "speaker");
    palettes.add(typeof deck.style?.palette === "string" ? deck.style.palette : deck.style?.palette?.name);
    for (const f of ["prompt.md", "deck.html", "deck.pdf", "contact-sheet.jpg", "meta.json"]) assert.ok(existsSync(join(EX, d, f)), `examples/${d}/${f}`);
  }
  assert.deepEqual([...densities].sort(), ["reading", "speaker"]);
  assert.equal(palettes.size, 3);
  assert.ok(existsSync(join(EX, "card.jpg")) && existsSync(join(EX, "card.mp4")));
});

// ---------------------------------------------------------------- Chrome: every check

const fails = (rep) => rep.outputs.flatMap((o) => o.checks.filter((c) => c.status === "fail").map((c) => c.message ?? c.id));

async function runChecks(deckFile, { palette, fonts, brand = "none", accent } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "sticker-frame-test-"));
  try {
    let deckPath = join(FX, deckFile);
    if (accent) {
      const d = JSON.parse(readFileSync(deckPath, "utf8"));
      d.accent = accent;
      deckPath = join(dir, "deck.json");
      writeFileSync(deckPath, JSON.stringify(d));
      copyFileSync(join(FX, "photo.jpg"), join(dir, "photo.jpg"));
    }
    const r = await buildDeck({ deckPath, style, out: join(dir, "out"), palette, fonts, brand });
    const ex = await exportDeck({ html: r.htmlPath, out: join(dir, "out") });
    const rep = await checkDeck({ out: join(dir, "out"), probes: ex.probes, style, deck: r });
    return { rep, failures: fails(rep), theme: r.theme };
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// ---------------------------------------------------------------- Chrome: speaker floors and sticker words

/** Open a built deck in Chrome, run `fn` (page source of a function of no arguments) on every slide, collect its results. */
async function probeDeck(htmlPath, fn) {
  const dir = mkdtempSync(join(tmpdir(), "sticker-frame-probe-"));
  let b = null;
  try {
    b = await launch({ chrome: findChrome(), profile: join(dir, "p"), width: 1920, height: 1080, scale: 1 });
    const s = b.session;
    await s.send("Page.enable");
    await s.send("Runtime.enable");
    const loaded = new Promise((r) => { const off = s.on("Page.loadEventFired", () => { off(); r(); }); });
    await s.send("Page.navigate", { url: "file://" + htmlPath });
    await loaded;
    await s.evaluate("new Promise((ok) => { (function w() { if (document.body.dataset.ready && window.deck) ok(true); else setTimeout(w, 20); })(); })");
    await s.evaluate("document.fonts.ready.then(() => true)");
    await s.evaluate("(window.deck.finalState(), true)");
    const total = await s.evaluate("window.deck.state().total");
    const out = [];
    for (let i = 1; i <= total; i++) {
      await s.evaluate(`(window.deck.go(${i}), true)`);
      out.push(...(await s.evaluate(`(${fn})(document.querySelectorAll(".deck > .slide")[${i - 1}], ${i})`)));
    }
    return out;
  } finally {
    if (b) { try { b.close(); } catch {} }
    removeProfileSync(b?.proc, join(dir, "p"));
    rmSync(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// the family's speaker floors at the schema maxima: single-column body and labels 32, card bodies 26,
// team roles 24; kickers, footnotes, chips (the number dots) and chart labels are exempt
const FLOORS = [
  [".sf-h1", 32], [".sf-h2", 32], [".sf-h3", 32], [".sf-lede", 32], [".sf-say", 32], [".sf-q", 32], [".sf-sc-t", 32],
  [".sf-ag-t", 32], [".sf-list li > span:not(.sf-anchor)", 32], [".sf-big-n", 32], [".sf-big-l", 32], [".sf-stat-v", 32], [".sf-statcard .sf-txt", 32],
  [".sf-when", 32], [".sf-name", 32], [".sf-cap", 32], [".sf-who", 32],
  [".sf-colcard .sf-txt", 26], [".sf-tlcard .sf-txt", 26], [".sf-cmp li", 26],
  [".sf-role", 24], ["[data-ornament] text", 32],
];
const SIZES = `(slide, i) => ${JSON.stringify(FLOORS)}.flatMap(([sel, min]) => [...slide.querySelectorAll(sel)].map((el) => ({ i, sel, min, px: parseFloat(getComputedStyle(el).fontSize) * (el instanceof SVGElement ? (el.getScreenCTM()?.a ? Math.hypot(el.getScreenCTM().a, el.getScreenCTM().b) : 1) : 1), text: (el.textContent || "").slice(0, 40) })))`;

describe("speaker type meets the family floors at the schema maxima (Chrome)", { skip, concurrency: 1 }, () => {
  for (const fonts of Object.keys(style.fonts)) {
    for (const deck of ["conformance-speaker.json", "signatures-speaker.json"]) {
      test(`${deck} with fonts ${fonts}`, { timeout: 180_000 }, async () => {
        const dir = mkdtempSync(join(tmpdir(), "sticker-frame-size-"));
        try {
          const r = await buildDeck({ deckPath: join(FX, deck), style, out: dir, fonts, brand: "none" });
          const got = await probeDeck(r.htmlPath, SIZES);
          assert.ok(got.length > (deck.startsWith("conformance") ? 40 : 10), `measured ${got.length} texts`);
          for (const [sel] of FLOORS.filter(([s]) => deck.startsWith("conformance") && !/sc-t|ornament/.test(s))) assert.ok(got.some((g) => g.sel === sel), `${deck}: nothing matched ${sel}`);
          const low = got.filter((g) => g.px < g.min - 0.01).map((g) => `slide ${g.i} ${g.sel} ${g.px.toFixed(1)} px < ${g.min}: ${g.text}`);
          assert.deepEqual(low, []);
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      });
    }
  }
});

// every sticker word sits inside its printed face: the corners of its glyph box (the text box less the
// line gap above and below) fall inside the face, mapped through both elements' screen transforms
const INSIDE = `(slide, i) => [...slide.querySelectorAll("svg[data-ornament] text")].map((t) => {
  const svg = t.closest("svg"), face = svg.querySelector("path.st-face");
  const b = t.getBBox(), inset = b.height * 0.14;
  const m = t.getScreenCTM(), back = face.getScreenCTM().inverse();
  const corners = [[b.x, b.y + inset], [b.x + b.width, b.y + inset], [b.x, b.y + b.height - inset], [b.x + b.width, b.y + b.height - inset]];
  const out = corners.filter(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(m).matrixTransform(back); return !face.isPointInFill(p); });
  return { i, word: t.textContent, name: svg.getAttribute("data-ornament-name"), outside: out.length };
})`;

describe("sticker words stay inside their faces (Chrome)", { skip, concurrency: 1 }, () => {
  for (const fonts of Object.keys(style.fonts)) {
    for (const deck of ["signatures-speaker.json", "signatures-reading.json"]) {
      test(`${deck} with fonts ${fonts}`, { timeout: 180_000 }, async () => {
        const dir = mkdtempSync(join(tmpdir(), "sticker-frame-bbox-"));
        try {
          const r = await buildDeck({ deckPath: join(FX, deck), style, out: dir, fonts, brand: "none" });
          const got = await probeDeck(r.htmlPath, INSIDE);
          assert.ok(got.length >= 7, `measured ${got.length} sticker words`);
          assert.deepEqual(got.filter((g) => g.outside).map((g) => `slide ${g.i} ${g.name} "${g.word}": ${g.outside} corner(s) outside`), []);
        } finally {
          rmSync(dir, { recursive: true, force: true });
        }
      });
    }
  }
});

describe("every check passes in Chrome", { skip, concurrency: 1 }, () => {
  const decks = ["conformance.json", "conformance-speaker.json", "signatures-speaker.json", "signatures-reading.json"];
  for (const palette of Object.keys(style.palettes)) {
    for (const deck of decks) {
      test(`${deck} in palette ${palette}`, { timeout: 300_000 }, async () => {
        const { rep, failures } = await runChecks(deck, { palette });
        assert.deepEqual(failures, []);
        assert.notEqual(rep.verdict, "fail");
      });
    }
  }
  for (const fonts of Object.keys(style.fonts).filter((f) => f !== style.defaults.fonts)) {
    for (const deck of decks) {
      test(`${deck} with fonts ${fonts}`, { timeout: 300_000 }, async () => {
        const { failures } = await runChecks(deck, { fonts });
        assert.deepEqual(failures, []);
      });
    }
  }
  // a non-default palette with a non-default font pairing
  for (const [palette, fonts, deck] of [["cocoa", "serif", "conformance.json"], ["harbour", "archivo", "signatures-reading.json"]]) {
    test(`${deck} in palette ${palette} with fonts ${fonts}`, { timeout: 300_000 }, async () => {
      const { failures } = await runChecks(deck, { palette, fonts });
      assert.deepEqual(failures, []);
    });
  }
  for (const name of ["saas-blue", "acid-lime"]) {
    test(`conformance.json with brand ${name}`, { timeout: 300_000 }, async () => {
      const { failures, theme } = await runChecks("conformance.json", { brand: join(FX, "brands", name, "brand.json") });
      assert.ok(theme.brand, "the brand is applied");
      assert.equal(theme.palette.accent.toUpperCase(), theme.brand.roles.accent.toUpperCase());
      assert.deepEqual(failures, []);
    });
  }
  for (const accent of ["#1F2A44", "#F4F1B8"]) {
    test(`conformance.json with accent ${accent}`, { timeout: 300_000 }, async () => {
      const { failures, theme } = await runChecks("conformance.json", { accent });
      assert.equal(theme.palette.accent.toUpperCase(), accent);
      assert.deepEqual(failures, []);
    });
  }
});
