// organic-shapes-deck: the style contract, the tones in every palette, the ornaments, the blob-feature
// limits, the demos, determinism, and (with Chrome) every fixture through the full export and checks.
//   node --test tests/style.test.mjs              (Chrome tests skip without Chrome)
//   OS_FAST=1 node --test tests/style.test.mjs    (only the default palette in Chrome)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdtempSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { derive, onFill } from "../scripts/tones.mjs";
import { checkStyle, buildDeck, resolveTheme, runCli } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { findChrome } from "../scripts/chrome.mjs";
import { blob, blobArt, blobShape, innerRect, inside, PROFILES, outlineOffsetFor, ring, squiggle, underline, spark, sprout, pebbles, dots, arrow } from "../scripts/ornaments.mjs";
import { BLOB_FEATURE, FLOORS } from "../scripts/layouts.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const FIX = join(ROOT, "tests/fixtures");
const PALETTES = Object.keys(style.palettes);
const FONTS = Object.keys(style.fonts);

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and blob-feature falls back to statement", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(PALETTES.length >= 4);
  assert.ok(FONTS.length >= 2 && FONTS.length <= 3);
  assert.deepEqual(Object.keys(style.signature), ["blob-feature"]);
  assert.equal(style.signature["blob-feature"].fallback, "statement");
  assert.equal(typeof style.layouts["blob-feature"], "function");
  // muted first: the default palette is the first and light; the loud one is last
  assert.equal(PALETTES[0], style.defaults.palette);
  assert.equal(PALETTES.at(-1), "marigold");
  assert.ok(Object.values(style.palettes).some((p) => p.dark));
});

test("every palette's text tones read on the ground, on every card stock and on every shape colour", () => {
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
    for (const f of d.shapes) assert.ok(contrast(onFill(p, f), f) >= 4.5, `${name}: text on shape ${f}`);
  }
});

test("ornaments are real SVG elements marked data-ornament, seeded, with no gradients, filters or ids", () => {
  const all = [blob({ outline: true }), ring(), squiggle({ pair: true }), underline(), spark(), sprout(), pebbles(), pebbles({ stack: false }), dots(), arrow()];
  for (const svg of all) {
    assert.match(svg, /^<svg class="os-orn[^"]*" data-ornament data-ornament-name="/);
    assert.doesNotMatch(svg, /Gradient|filter|feTurbulence|\sid="|url\(#/);
  }
  assert.doesNotMatch(blobArt({}), /data-ornament/, "plates are art, not ornaments");
  assert.equal(blob({ seed: 4 }), blob({ seed: 4 }));
  assert.notEqual(blob({ seed: 4 }), blob({ seed: 5 }));
});

test("a blob's text rectangle stays inside the blob and its offset outline", () => {
  for (const profile of ["pebble", "bean", "potato", "cloud", "kidney"]) {
    const sh = blobShape({ profile, x0: 0, y0: 0, w: 1000, h: 640, seed: 3 });
    const off = sh.poly.map(([x, y]) => [x + 40, y + 30]);
    const r = innerRect(sh.poly, 1.8, 10, off);
    assert.ok(r.w > 300, `${profile}: a usable rectangle (${Math.round(r.w)} px)`);
    for (const [x, y] of [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]]) {
      assert.ok(inside(sh.poly, x, y) && inside(off, x, y), `${profile}: corner ${x},${y}`);
    }
  }
});

test("innerRect results stay inside the blob and its pen outline by the exact test, at every profile, seed, size, aspect and pad", () => {
  let n = 0;
  const bad = [];
  for (const profile of Object.keys(PROFILES)) for (const seed of [1, 7, 42]) for (const [w, h] of [[1180, 800], [420, 360], [96, 82]]) for (const aspect of [1, 2.2]) for (const pad of [0, 12]) {
    const sh = blobShape({ profile, x0: 4, y0: 4, w, h, seed });
    const off = outlineOffsetFor(w, h);
    const ring = (seed + w) % 2 ? sh.poly.map(([x, y]) => [x + off[0], y + off[1]]) : null; // half the cases with an outline
    const r = innerRect(sh.poly, aspect, pad, ring);
    if (r.w < 1) continue;
    n++;
    const polys = ring ? [sh.poly, ring] : [sh.poly];
    const step = 0.5;
    for (let x = r.x; x <= r.x + r.w + 1e-9; x += step) for (const y of [r.y, r.y + r.h]) for (const P of polys) if (!inside(P, x, y)) bad.push(`${profile}/${seed}/${w}x${h}/a${aspect}/p${pad}: ${x.toFixed(1)},${y.toFixed(1)}`);
    for (let y = r.y; y <= r.y + r.h + 1e-9; y += step) for (const x of [r.x, r.x + r.w]) for (const P of polys) if (!inside(P, x, y)) bad.push(`${profile}/${seed}/${w}x${h}/a${aspect}/p${pad}: ${x.toFixed(1)},${y.toFixed(1)}`);
  }
  assert.ok(n >= 150, `rectangles checked: ${n}`);
  assert.deepEqual(bad.slice(0, 10), []);
});

// ---------------------------------------------------------------- blob plates, as the layouts draw them

// Sample a path of M/C/Z commands (the blob outlines blobShape writes) into a polygon.
function pathPoly(d) {
  const nums = d.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const pts = [[nums[0], nums[1]]];
  for (let k = 2; k + 5 < nums.length; k += 6) {
    const [a, b, c] = [[nums[k], nums[k + 1]], [nums[k + 2], nums[k + 3]], [nums[k + 4], nums[k + 5]]];
    const p0 = pts[pts.length - 1];
    for (let j = 1; j <= 16; j++) {
      const t = j / 16, u = 1 - t;
      pts.push([0, 1].map((q) => u * u * u * p0[q] + 3 * u * u * t * a[q] + 3 * u * t * t * b[q] + t * t * t * c[q]));
    }
  }
  return pts;
}
/** Every blob plate in a built deck: its fill outline, its pen outline's offset, and its text rectangle. */
function platesOf(html) {
  const out = [];
  for (const m of html.matchAll(/<div class="os-plate[^"]*" data-plate style="width:(\d+)px;height:(\d+)px;[^"]*">(<svg[\s\S]*?<\/svg>)<div class="os-in" data-plate style="left:(\d+)px;top:(\d+)px;width:(\d+)px;height:(\d+)px">/g)) {
    const svg = m[3];
    const fill = /<path d="(M[^"]+)" fill=/.exec(svg)[1];
    const off = /data-outline="(-?[\d.]+),(-?[\d.]+)"/.exec(svg);
    out.push({ poly: pathPoly(fill), off: off ? [Number(off[1]), Number(off[2])] : null, profile: /data-shape="([^"]+)"/.exec(svg)?.[1], r: { x: +m[4], y: +m[5], w: +m[6], h: +m[7] } });
  }
  return out;
}

test("every blob plate the layouts draw keeps its text rectangle inside the blob and its pen outline", async () => {
  const decks = [join(FIX, "conformance-speaker.json"), join(FIX, "conformance.json"), join(FIX, "signatures-speaker.json"), join(FIX, "signatures-reading.json"), ...["01", "02", "03"].map((d) => join(ROOT, "examples", d, "deck.json"))];
  const dir = mkdtempSync(join(tmpdir(), "os-plates-"));
  let count = 0, outlined = 0;
  try {
    for (const deckPath of decks) {
      // several seeds: the shapes are seeded from the deck title, so each deck is also built under other titles
      for (const title of [null, "Plates A", "Another deck, same words", "Q3 review"]) {
        const deck = JSON.parse(readFileSync(deckPath, "utf8"));
        if (title) deck.title = title;
        const p = join(dir, "deck.json");
        writeFileSync(p, JSON.stringify(deck));
        copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
        const { html } = await buildDeck({ deckPath: p, style, brand: false });
        for (const { poly, off, r } of platesOf(html)) {
          count++;
          const polys = [poly];
          if (off) { outlined++; polys.push(poly.map(([x, y]) => [x + off[0], y + off[1]])); }
          for (let k = 0; k <= 10; k++) {
            const t = k / 10;
            for (const [x, y] of [[r.x + r.w * t, r.y], [r.x + r.w * t, r.y + r.h], [r.x, r.y + r.h * t], [r.x + r.w, r.y + r.h * t]]) {
              for (const P of polys) assert.ok(inside(P, x, y), `${deckPath} (${title ?? "own title"}): text rectangle point ${x},${y} outside a plate`);
            }
          }
        }
      }
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.ok(count > 100, `plates checked: ${count}`);
  assert.ok(outlined > 30, `plates with a pen outline: ${outlined}`);
});

test("text with HTML-special characters is escaped through every layout", async () => {
  const dir = mkdtempSync(join(tmpdir(), "os-esc-"));
  try {
    const deck = JSON.parse(readFileSync(join(FIX, "conformance-speaker.json"), "utf8"));
    const bad = `<i>&"'`;
    const skip = new Set(["layout", "src", "photo", "alt"]);
    const poison = (v, k) => {
      if (typeof v === "string" && !skip.has(k)) { const r = v.replace(/^\S+/, bad); return r.length <= v.length || v.length < bad.length ? r : bad; } // same length, so the limits still hold
      if (Array.isArray(v)) return v.map((x) => poison(x));
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, typeof x === "number" ? x : poison(x, kk)]));
      return v;
    };
    deck.title = `${bad} deck`;
    deck.footer = `${bad} footer`;
    deck.slides = deck.slides.map((sl) => poison(sl));
    deck.slides.push({ layout: "blob-feature", kicker: `${bad} kick`, text: `${bad} the key message`, support: `${bad} the supporting line` });
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    assert.ok(!html.includes(bad), "no raw <i>&\"' anywhere in the page");
    assert.ok(!/<i>/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "no <i> element made from user text");
    assert.ok(html.includes("&lt;i&gt;&amp;"), "the text is shown escaped");
    for (const l of [...LAYOUTS, "blob-feature"]) assert.match(html, new RegExp(`data-layout="${l}"`), l);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

async function rejects(mut, re, density = "speaker") {
  const dir = mkdtempSync(join(tmpdir(), "os-rej-"));
  try {
    const deck = JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
    mut(deck.slides[1]);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), re);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const n = (k) => Array.from({ length: k }, (_, i) => `word${i}`).join(" ");

test("blob-feature refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(BLOB_FEATURE, { text: [16, 22], support: [24, 32] });
  await rejects((s) => { s.text = n(17); }, /slide 2: blob-feature: the key message is at most 16 words in speaker density, got 17/);
  await rejects((s) => { s.text = n(23); }, /slide 2: blob-feature: the key message is at most 22 words in reading density, got 23/, "reading");
  await rejects((s) => { s.support = n(25); }, /slide 2: blob-feature: the supporting line is at most 24 words, got 25/);
  await rejects((s) => { s.support = n(33); }, /slide 2: blob-feature: the supporting line is at most 32 words, got 33/, "reading");
  await rejects((s) => { s.support = 42; }, /slide 2: blob-feature: support must be a line of text/);
  await rejects((s) => { delete s.text; }, /slide 2: statement: text is required/);
});

test("the signature fixtures sit exactly at the blob-feature limits", () => {
  for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
    const deck = JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
    const s = deck.slides[1];
    assert.equal(s.text.split(/\s+/).length, BLOB_FEATURE.text[k], density);
    assert.equal(s.support.split(/\s+/).length, BLOB_FEATURE.support[k], density);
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
    assert.ok(deck.slides.some((s) => s.layout === "blob-feature"), `${d}: uses blob-feature`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 10, `${d}: uses most layouts`);
    palettes.add(raw.style.palette); densities.add(raw.style.density);
    for (const f of ["prompt.md", "deck.html", "deck.pdf", "contact-sheet.jpg", "meta.json"]) assert.ok(existsSync(join(ex, d, f)), `${d}/${f}`);
    assert.ok(readFileSync(join(ex, d, "deck.pdf")).length <= 2.5 * 1024 * 1024, `${d}: PDF at most 2.5 MB`);
  }
  assert.equal(palettes.size, 3, "different palettes");
  assert.equal(densities.size, 2, "both densities");
});

test("a build is byte-for-byte deterministic", async () => {
  for (const deckPath of [join(ROOT, "examples/01/deck.json"), join(FIX, "signatures-reading.json")]) {
    const a = await buildDeck({ deckPath, style, brand: false });
    const b = await buildDeck({ deckPath, style, brand: false });
    assert.equal(a.html, b.html, deckPath);
  }
});

// ---------------------------------------------------------------- Chrome: every check passes

const chrome = findChrome();
const T = { skip: !chrome && "Chrome not found", timeout: 600000 };
const palettes = process.env.OS_FAST ? [style.defaults.palette] : PALETTES;

async function cli(args) {
  const out = mkdtempSync(join(tmpdir(), "os-cli-"));
  const logs = [];
  const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
  try {
    const code = await runCli(style, [args[0], out, ...args.slice(1)], io);
    assert.equal(code, 0, logs.join("\n"));
    assert.ok(existsSync(join(out, "deck.pdf")));
  } finally { rmSync(out, { recursive: true, force: true }); }
}

for (const fixture of ["conformance.json", "conformance-speaker.json", "signatures-speaker.json", "signatures-reading.json"]) {
  for (const palette of palettes) {
    test(`${fixture} passes every check in ${palette} (Chrome)`, T, () => cli([join(FIX, fixture), "--palette", palette, "--brand", "none"]));
  }
  for (const fonts of FONTS.filter((f) => f !== style.defaults.fonts)) {
    test(`${fixture} passes with the ${fonts} fonts (Chrome)`, T, () => cli([join(FIX, fixture), "--fonts", fonts, "--brand", "none"]));
  }
}
test("conformance-speaker.json passes under a brand.json (Chrome)", T, () => cli([join(FIX, "conformance-speaker.json"), "--brand", join(FIX, "brand-larkfield/brand.json")]));
test("a cross run: oat palette with the soft fonts, on conformance and signatures (Chrome)", T, async () => {
  await cli([join(FIX, "conformance.json"), "--palette", "oat", "--fonts", "soft", "--brand", "none"]);
  await cli([join(FIX, "signatures-reading.json"), "--palette", "blush", "--fonts", "bouncy", "--brand", "none"]);
});
for (const [name, accent] of [["dark", "#1E1B2E"], ["very light", "#F4F0C8"]]) {
  test(`conformance-speaker.json passes with a ${name} accent override (Chrome)`, T, async () => {
    const dir = mkdtempSync(join(tmpdir(), "os-accent-"));
    try {
      const deck = JSON.parse(readFileSync(join(FIX, "conformance-speaker.json"), "utf8"));
      deck.accent = accent;
      const p = join(dir, "deck.json");
      writeFileSync(p, JSON.stringify(deck));
      copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
      await cli([p, "--brand", "none"]);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

// The family's speaker floors, read from computed styles in Chrome at the schema maxima.
const FLOOR_SELECTORS = {
  single: [".os-sheet .os-list li p", ".os-say", ".os-feature", ".os-support", ".os-quote blockquote", ".os-biglab", ".os-statlab", ".os-agenda-list li p", ".os-when", ".os-person h3", ".os-person p", ".os-lede", ".os-caption", ".os-hero", ".os-h2", ".os-card h3", ".os-who"],
  multi: [".os-row .os-card p", ".os-proc .os-card p", ".os-vs .os-list li p", ".os-what"],
};
test("speaker floors hold at the schema maxima: 32 px single-column text and labels, 26 px multi-item bodies (Chrome)", T, async () => {
  assert.deepEqual(FLOORS, { single: 32, multi: 26 });
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const dir = mkdtempSync(join(tmpdir(), "os-floor-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    const problems = [], seen = new Set();
    for (const [k, deckPath] of [join(FIX, "conformance-speaker.json"), join(FIX, "signatures-speaker.json")].entries()) {
      for (const fonts of FONTS) {
        const out = join(dir, `d${k}-${fonts}`);
        const { htmlPath } = await buildDeck({ deckPath, style, out, brand: false, fonts });
        await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
        await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
        const res = await s.evaluate(`(() => { const sel = ${JSON.stringify(FLOOR_SELECTORS)}, fl = ${JSON.stringify(FLOORS)}, out = [];
          for (const [kind, list] of Object.entries(sel)) for (const q of list) for (const el of document.querySelectorAll(".deck > .slide " + q)) {
            const z = parseFloat(getComputedStyle(el).fontSize), i = el.closest(".slide").dataset.index;
            out.push({ q, i, z, ok: z >= fl[kind] - 0.01, kind });
          } return out; })()`);
        for (const r of res) { seen.add(r.q); if (!r.ok) problems.push(`${deckPath} (${fonts}) slide ${r.i}: ${r.q} is ${r.z} px, below the ${r.kind} floor`); }
      }
    }
    assert.deepEqual(problems, []);
    for (const q of [".os-sheet .os-list li p", ".os-feature", ".os-support", ".os-row .os-card p", ".os-proc .os-card p", ".os-vs .os-list li p", ".os-what", ".os-statlab", ".os-agenda-list li p"]) assert.ok(seen.has(q), `measured ${q}`);
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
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
