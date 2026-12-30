// cut-and-tape-zine-deck: the style contract, tones in every palette, ornaments, the taped-cards' own
// limits, speaker size floors, escaping, rotations, determinism, the demos and the story templates; plus
// one Chrome test that reads the computed font sizes. The full Chrome check runs live in chrome-*.test.mjs.
//   node --test tests/style.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import style, { PALETTES, derive } from "../scripts/style.mjs";
import { TAPED_LIMITS, RANSOM_MAX, FLOORS, lines, longestRun, pieces } from "../scripts/layouts.mjs";
import { buildDeck, checkStyle, checkStyleCss, resolveTheme } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { ROOT, FIX, T, chrome } from "./helpers.mjs";

const themeOf = (palette, extra = {}) => resolveTheme({ style: { palette, ...extra } }, style).theme;
const slidesOf = (html) => html.split('<section class="slide"').slice(1).filter((sl) => /^[^>]*data-layout="/.test(sl));
const layoutOf = (sl) => /^[^>]*data-layout="([^"]+)"/.exec(sl)[1];

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and taped-cards falls back to columns", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.equal(typeof style.layouts["taped-cards"], "function");
  assert.deepEqual(style.signature, { "taped-cards": { fallback: "columns" } });
  const names = Object.keys(style.palettes);
  assert.ok(names.length >= 4);
  const nf = Object.keys(style.fonts).length;
  assert.ok(nf >= 2 && nf <= 3);
  // muted print palettes first: the default is first and light, the one dark palette is last
  assert.equal(names[0], style.defaults.palette);
  assert.equal(style.palettes[names[0]].dark, false);
  assert.equal(style.palettes[names.at(-1)].dark, true);
  assert.equal(names.filter((n) => style.palettes[n].dark).length, 1);
  for (const f of Object.values(style.fonts)) for (const slot of ["display", "body", "mono"]) {
    assert.ok(existsSync(join(ROOT, f[slot].file)), f[slot].file);
    const lic = join(ROOT, "assets/fonts", `OFL-${f[slot].file.split("/").pop().replace(/(-Bold)?\.woff2$/, "")}.txt`);
    assert.ok(existsSync(lic), lic);
  }
});

test("every palette's tones read: card ink, muted, accents, ransom letters, text on the accent", () => {
  const check = (name, t, p) => {
    for (const st of Object.values(t.stocks)) {
      assert.ok(contrast(t.cardInk, st) >= 7, `${name}: card ink on ${st}`);
      assert.ok(contrast(t.cardMuted, st) >= 4.5, `${name}: card muted on ${st}`);
      assert.ok(contrast(t.cardAccent, st) >= 4.5, `${name}: card accent on ${st}`);
      assert.ok(contrast(t.cardAccentBig, st) >= 3, `${name}: big accent on ${st}`);
    }
    assert.ok(contrast(p.ink, p.ground) >= 7, `${name}: ink on ground`);
    assert.ok(contrast(t.groundMuted, p.ground) >= 4.5, `${name}: muted on ground`);
    assert.ok(contrast(t.accentGround, p.ground) >= 4.5, `${name}: accent text on ground`);
    assert.ok(contrast(t.onAccent, p.accent) >= 4.5, `${name}: text on the accent`);
    assert.ok(t.ransom.length >= 3, `${name}: at least three ransom stocks`);
    for (const s of t.ransom) assert.ok(contrast(s.fg, s.bg) >= 4.5, `${name}: ransom ${s.fg} on ${s.bg}`);
  };
  for (const name of Object.keys(PALETTES)) check(name, derive(themeOf(name)), PALETTES[name]);
  for (const accent of ["#1F2A44", "#F4F1B8"]) {
    const th = themeOf("newsprint", { palette: { name: "newsprint", accent } });
    check(`accent ${accent}`, derive(th), th.palette);
  }
});

test("the kraft scrap shifts with the palette and always stands off its ground", () => {
  const scraps = new Set();
  for (const name of Object.keys(PALETTES)) {
    const p = PALETTES[name], t = derive(themeOf(name));
    scraps.add(t.scrap);
    assert.ok(contrast(t.scrap, p.ground) >= 1.3, `${name}: scrap ${t.scrap} on ${p.ground}`);
  }
  assert.equal(scraps.size, Object.keys(PALETTES).length, "every palette has its own scrap tone");
});

test("ornaments are real SVG elements marked data-ornament: no gradients, filters, noise or URLs", () => {
  for (const palette of Object.keys(PALETTES)) {
    const ctx = { theme: themeOf(palette), index: 3 };
    for (const [name, fn] of Object.entries(style.ornaments)) {
      const svg = fn(ctx);
      assert.match(svg, /^<svg class="cz-orn[^"]*" data-ornament data-ornament-name="/, name);
      assert.doesNotMatch(svg, /Gradient|filter|feTurbulence|https?:|xmlns|<image/, name);
    }
  }
});

test("style CSS targets .deck descendants only, with no filter and no gradient, in every palette and pairing", () => {
  for (const palette of Object.keys(PALETTES)) {
    for (const fonts of Object.keys(style.fonts)) {
      for (const density of ["speaker", "reading"]) {
        const css = style.css(themeOf(palette, { fonts, density }));
        assert.deepEqual(checkStyleCss(css), [], `${palette}/${fonts}`);
        assert.doesNotMatch(css, /filter\s*:|gradient\(|feTurbulence/, `${palette}/${fonts}`);
      }
    }
  }
});

test("the wrap estimate breaks after hyphens, slashes and dashes, the way Chrome does", () => {
  assert.deepEqual(pieces("twenty-minute"), ["twenty-", "minute"]);
  assert.deepEqual(pieces("co-op/print-shop"), ["co-", "op/", "print-", "shop"]);
  assert.equal(longestRun("A co-op/print-shop zine"), 6);
  // a compound wider than the box is not a word that cannot fit: it wraps at its hyphen
  assert.ok(lines("Three bands, twenty-minute changeovers", 38, 302, 0.6) < 99);
  assert.equal(lines("Extraordinarily", 60, 302, 0.6), 99);
  assert.equal(lines("one two", 20, 1000, 0.5), 1);
});

test("the closing contact breaks only after its @ (or a / or a comma, or a dot when the domain cannot fit at the floor), every run unbreakable, and keeps 26 px or more in speaker density", async () => {
  for (const fx of ["conformance-speaker.json", "signatures-speaker.json"]) {
    const { html } = await buildDeck({ deckPath: join(FIX, fx), style, brand: false });
    const m = /<p class="cz-contact" style="font-size:(\d+)px">(.*?)<\/p>/.exec(html);
    assert.ok(m, fx);
    assert.ok(+m[1] >= FLOORS.card, `${fx}: contact at ${m[1]} px`);
    // ctx.contact: each run sits in a no-wrap span (never broken at a hyphen or a dot), with <wbr> only after @ / ,
    assert.equal(m[2].replace(/<span style="white-space:nowrap">[^<]*<\/span>/g, "").replace(/<wbr>| /g, ""), "", `${fx}: a run outside a no-wrap span`);
    for (const part of m[2].split("<wbr>").slice(0, -1)) assert.match(part.replace(/<[^>]+>/g, ""), /[@/,.]$/, `${fx}: break after "${part}"`);
  }
});

// ---------------------------------------------------------------- taped-cards limits

const sigDeck = () => JSON.parse(readFileSync(join(FIX, "signatures-speaker.json"), "utf8"));
async function rejects(mutate, re, { slide = 1, reading = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "cz-reject-"));
  try {
    const d = reading ? JSON.parse(readFileSync(join(FIX, "signatures-reading.json"), "utf8")) : sigDeck();
    mutate(d.slides[slide], d);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(d));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), (e) => { assert.match(e.message, re); assert.match(e.message, new RegExp(`^slide ${slide + 1}: taped-cards: `, "m")); return true; });
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

test("taped cards refuse content past their own limits, naming the slide", async () => {
  assert.deepEqual(TAPED_LIMITS, { min: 3, max: 5, title: 5, line: [14, 22], titleFive: 4, lineFive: [10, 16], maxTilt: 3 });
  await rejects((s) => { s.items = s.items.slice(0, 2); delete s.extra; }, /3 to 5 cards \(items plus extra\), got 2/);
  await rejects((s) => { s.extra.push({ title: "One more", body: "A sixth card that will not fit." }); }, /3 to 5 cards \(items plus extra\), got 6/);
  await rejects((s) => { s.extra = "not a list"; }, /extra must be an array of \{ title, body \} cards/);
  await rejects((s) => { s.extra[0] = { title: "No line" }; }, /card 5 needs a title and a body/);
  await rejects((s) => { s.extra[0] = "just text"; }, /card 5 needs a title and a body/);
  // five cards: titles at most 4 words and lines at most 10 (speaker) / 16 (reading)
  await rejects((s) => { s.items[1].title = "Two riso drum passes again"; }, /card 2 title at most 4 words with 5 cards, got 5/);
  await rejects((s) => { s.extra[0].body = "one two three four five six seven eight nine ten eleven"; }, /card 5 line at most 10 words with 5 cards, got 11/);
  await rejects((s) => { s.extra[0].body = Array(17).fill("word").join(" "); }, /card 5 line at most 16 words with 5 cards, got 17/, { reading: true });
  // three or four cards: titles at most 5 words and lines at most 14 (speaker) / 22 (reading)
  await rejects((s) => { s.items[0].title = "One two three four five six"; }, /card 1 title at most 5 words with 4 cards, got 6/, { slide: 2 });
  await rejects((s) => { s.items[2].body = Array(15).fill("word").join(" "); }, /card 3 line at most 14 words with 3 cards, got 15/, { slide: 3 });
  await rejects((s) => { s.items[2].body = Array(23).fill("word").join(" "); }, /card 3 line at most 22 words with 3 cards, got 23/, { slide: 3, reading: true });
});

test("taped cards are checked against their columns fallback: at most 4 items", () => {
  const d = sigDeck();
  d.slides[1].items = [...d.slides[1].items, { title: "Fifth item", body: "Too many items in the fallback." }];
  delete d.slides[1].extra;
  const { errors } = validate(normalize(d), { style });
  assert.ok(errors.some((e) => /slide 2: columns: items: at most 4 items, got 5/.test(e)), errors.join("\n"));
});

test("taped cards render every card, tilt at most 3°, alternate tapes and reveal in steps", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const s = slidesOf(html);
  const cards = (sl) => (sl.match(/class="cz-card /g) ?? []).length;
  assert.deepEqual([cards(s[1]), cards(s[2]), cards(s[3])], [5, 4, 3]);
  assert.equal((s[2].match(/data-step="\d"/g) ?? []).length, 4);
  for (const sl of s.slice(1, 4)) {
    assert.match(sl, /data-ornament-name="masking tape"/);
    assert.match(sl, /data-ornament-name="washi tape"/);
  }
});

test("every card, strip and print in every fixture tilts at most 3°", async () => {
  for (const f of ["conformance-speaker.json", "conformance.json", "signatures-speaker.json", "signatures-reading.json"]) {
    const { html } = await buildDeck({ deckPath: join(FIX, f), style, brand: false });
    const tilts = [...html.matchAll(/--r:(-?[\d.]+)deg/g)].map((m) => Math.abs(+m[1]));
    assert.ok(tilts.length >= 10, f);
    for (const a of tilts) assert.ok(a <= TAPED_LIMITS.maxTilt, `${f}: ${a}°`);
  }
});

test("short kickers on covers and taped cards become a ransom label of real text; long ones stay mono", async () => {
  assert.equal(RANSOM_MAX, 18);
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const s = slidesOf(html);
  assert.match(s[0], /<span class="cz-ransom " aria-label="Issue 04">/);
  assert.equal((s[0].match(/class="cz-rl"/g) ?? []).length, 7);
  assert.match(s[1], /aria-label="Five cards"/);
  assert.doesNotMatch(s[3], /cz-ransom/);
  assert.match(s[3], /<p class="cz-kicker ">House rules we print by, always<\/p>/);
  // never in body text: only covers, sections and taped cards ever set one
  const conf = await buildDeck({ deckPath: join(FIX, "conformance-speaker.json"), style, brand: false });
  for (const sl of slidesOf(conf.html)) if (/cz-ransom/.test(sl)) assert.ok(["title", "section", "taped-cards"].includes(layoutOf(sl)), layoutOf(sl));
});

test("the halftone band is a strict ornament (never allowed over text) and sits only in its own zones", async () => {
  for (const f of ["conformance-speaker.json", "conformance.json", "signatures-speaker.json"]) {
    const { html } = await buildDeck({ deckPath: join(FIX, f), style, brand: false });
    const bands = [...html.matchAll(/<svg class="cz-orn cz-halftone[^"]*" data-ornament([^ ]*) /g)];
    assert.ok(bands.length >= 2, f);
    for (const b of bands) assert.equal(b[1], "", `${f}: halftone marked ${b[1]}`);
  }
});

// The family's speaker floors at the schema maxima: single-column body >= 32 px, multi-item card bodies >= 26,
// item titles and signature labels >= 32, team roles >= 24. Sizes are set inline, so the HTML holds them.
const INLINE = [
  ["bullets", /class="cz-list" style="--fs:(\d+)px/, FLOORS.body],
  ["agenda", /class="cz-strips" style="[^"]*--fs:(\d+)px/, FLOORS.body],
  ["statement", /class="cz-say" style="font-size:(\d+)px/, FLOORS.body],
  ["quote", /<blockquote style="font-size:(\d+)px/, FLOORS.body],
  ["image", /class="cz-cap" style="font-size:(\d+)px/, FLOORS.body],
  ["bignumber", /class="cz-biglabel" style="font-size:(\d+)px/, FLOORS.body],
  ["title", /class="cz-lede" style="font-size:(\d+)px/, FLOORS.body],
  ["stats", /class="cz-row" style="[^"]*--fs:(\d+)px/, FLOORS.body],
  ["columns", /class="cz-row" style="[^"]*--fs:(\d+)px/, FLOORS.card],
  ["process", /class="cz-proc" style="[^"]*--fs:(\d+)px/, FLOORS.card],
  ["comparison", /class="cz-vs" style="[^"]*--fs:(\d+)px/, FLOORS.card],
  ["timeline", /class="cz-tl" style="[^"]*--fs:(\d+)px/, FLOORS.card],
  ["team", /class="cz-team" style="[^"]*--name:(\d+)px/, FLOORS.label],
  ["team", /class="cz-team" style="[^"]*--fs:(\d+)px/, FLOORS.role],
  ["taped-cards", /class="cz-taped" style="[^"]*--fs:(\d+)px/, FLOORS.body],
];
test("speaker density keeps the family's type floors at the limits, in every palette and pairing", async () => {
  assert.deepEqual(FLOORS, { body: 32, card: 26, label: 32, role: 24 });
  for (const fixture of ["conformance-speaker.json", "signatures-speaker.json"]) {
    for (const palette of Object.keys(PALETTES)) {
      for (const fonts of Object.keys(style.fonts)) {
        const { html } = await buildDeck({ deckPath: join(FIX, fixture), style, brand: false, palette, fonts });
        for (const sl of slidesOf(html)) {
          const layout = layoutOf(sl);
          for (const [name, re, min] of INLINE) {
            if (layout !== name) continue;
            const m = re.exec(sl);
            assert.ok(m, `${fixture} ${layout}: size found (${re})`);
            assert.ok(+m[1] >= min, `${fixture} ${palette}/${fonts} ${layout}: ${m[1]} px < ${min}`);
          }
          for (const m of sl.matchAll(/<h3 style="font-size:(\d+)px/g)) assert.ok(+m[1] >= FLOORS.label, `${fixture} ${palette}/${fonts} ${layout}: item title ${m[1]} px`);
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
      { layout: "title", kicker: '<i>&"', title: "Short kicker" },
      { layout: "agenda", items: [`A ${X}`, `B ${X}`] },
      { layout: "section", number: N, kicker: '<i>&"', title: `S ${X}` },
      { layout: "statement", kicker: `K ${X}`, text: `S ${X}` },
      { layout: "bullets", title: `B ${X}`, items: [`I ${X}`, `J ${X}`] },
      { layout: "columns", title: `C ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "bignumber", kicker: `K ${X}`, number: N, label: `L ${X}` },
      { layout: "stats", title: `S ${X}`, items: [{ value: N, label: `L ${X}` }, { value: "2", label: `M ${X}` }] },
      { layout: "bars", title: `B ${X}`, unit: '<&"', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "line", title: `L ${X}`, unit: '<&"', data: [{ label: '<b>&"', value: 3 }, { label: "two", value: 5 }] },
      { layout: "timeline", title: `T ${X}`, items: [{ when: '<b>&"', what: `W ${X}` }, { when: "Q2", what: `V ${X}` }] },
      { layout: "process", title: `P ${X}`, items: [{ title: `T ${X}`, body: `B ${X}` }, { title: `U ${X}`, body: `C ${X}` }] },
      { layout: "comparison", title: `C ${X}`, left: { title: `L ${X}`, items: [`I ${X}`] }, right: { title: `R ${X}`, items: [`J ${X}`] } },
      { layout: "quote", text: `Q ${X}`, who: `W ${X}` },
      { layout: "image", src: "photo.jpg", alt: `A ${X}`, caption: `C ${X}` },
      { layout: "team", title: `T ${X}`, items: [{ name: `N ${X}`, role: `R ${X}` }, { name: "Ann Lee", role: "Editor" }] },
      { layout: "taped-cards", kicker: '<i>&"', title: `T ${X}`, items: [{ title: `A ${X}`, body: `B ${X}` }, { title: `C ${X}`, body: `D ${X}` }], extra: [{ title: `E ${X}`, body: `F ${X}` }] },
      { layout: "closing", title: `C ${X}`, subtitle: `S ${X}`, contact: `M ${X}` },
    ],
  };
  const dir = mkdtempSync(join(tmpdir(), "cz-esc-"));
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

test("the three demos validate: 10-14 slides, taped cards, most layouts, different palettes and both densities", () => {
  const ex = join(ROOT, "examples");
  const dirs = readdirSync(ex).filter((x) => /^\d\d$/.test(x));
  assert.deepEqual(dirs, ["01", "02", "03"]);
  const palettes = new Set(), densities = new Set();
  for (const x of dirs) {
    const deck = normalize(JSON.parse(readFileSync(join(ex, x, "deck.json"), "utf8")));
    const { errors } = validate(deck, { style });
    assert.deepEqual(errors, [], x);
    assert.ok(deck.slides.length >= 10 && deck.slides.length <= 14, `${x}: ${deck.slides.length} slides`);
    assert.ok(deck.slides.some((s) => s.layout === "taped-cards"), `${x}: uses taped cards`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 9, `${x}: uses most layouts`);
    palettes.add(deck.style?.palette ?? style.defaults.palette);
    densities.add(deck.style?.density ?? "speaker");
    for (const f of ["prompt.md", "meta.json", "deck.html", "deck.pdf", "contact-sheet.jpg"]) assert.ok(existsSync(join(ex, x, f)), `${x}/${f}`);
    assert.ok(readdirSync(join(ex, x, "slides")).length === deck.slides.length, `${x}: one PNG per slide`);
  }
  assert.equal(palettes.size, 3);
  assert.deepEqual([...densities].sort(), ["reading", "speaker"]);
  assert.ok(existsSync(join(ex, "card.jpg")) && existsSync(join(ex, "card.mp4")));
});

test("the three story templates validate and build", async () => {
  const dir = join(ROOT, "templates");
  const files = readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  assert.deepEqual(files, ["community-report.json", "launch-a-zine.json", "workshop-recap.json"]);
  for (const f of files) {
    const { errors } = validate(normalize(JSON.parse(readFileSync(join(dir, f), "utf8"))), { style });
    assert.deepEqual(errors, [], f);
    await buildDeck({ deckPath: join(dir, f), style, brand: false });
  }
});

// ---------------------------------------------------------------- Chrome: computed font sizes

const COMPUTED = [
  ["bullets", ".cz-list p", FLOORS.body], ["agenda", ".cz-strip p", FLOORS.body], ["statement", ".cz-say", FLOORS.body],
  ["quote", "blockquote", FLOORS.body], ["image", ".cz-cap", FLOORS.body], ["bignumber", ".cz-biglabel", FLOORS.body],
  ["title", ".cz-lede", FLOORS.body], ["stats", ".cz-statl", FLOORS.body],
  ["columns", ".cz-cb", FLOORS.card], ["process", ".cz-cb", FLOORS.card], ["comparison", ".cz-vs-list p", FLOORS.card], ["timeline", ".cz-cb", FLOORS.card],
  ["columns", "h3", FLOORS.label], ["process", "h3", FLOORS.label], ["comparison", "h3", FLOORS.label], ["team", "h3", FLOORS.label], ["team", ".cz-role", FLOORS.role],
  ["taped-cards", "h3", FLOORS.label], ["taped-cards", ".cz-line", FLOORS.body],
];
test("in Chrome, the speaker fixtures compute every type size at or above the family's floors, in every pairing (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const { pathToFileURL } = await import("node:url");
  const dir = mkdtempSync(join(tmpdir(), "cz-size-"));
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

test("a symbol counts at least the engine stand-in's advance (★ 1.04 em), never the style's flat average", async () => {
  const m = await import("../scripts/layouts.mjs");
  assert.equal(m.lines("★★★★★★★★★★", 100, 1000, 0.5), 99, "10 stars at 1.04 em run past 950 px");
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
