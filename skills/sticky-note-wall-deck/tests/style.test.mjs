// sticky-note-wall-deck: the style contract, the tones in every palette, the ornaments, the note-board
// limits, escaping, the demos, determinism, and (with Chrome) every fixture through the full export and
// checks plus the speaker size floors.
//   node --test tests/style.test.mjs                                   (Chrome tests skip without Chrome)
//   SN_FAST=1 node --test tests/style.test.mjs                         (only the default palette in Chrome)
//   node --test --test-name-pattern="Chrome" tests/style.test.mjs      (one chunk)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdtempSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { pathToFileURL } from "node:url";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { derive } from "../scripts/tones.mjs";
import { checkStyle, buildDeck, resolveTheme, runCli } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { findChrome } from "../scripts/chrome.mjs";
import { stickyNote, noteArt, circle, underline, arrow, tick, star, dots, wallTile, curlOf, WALLS } from "../scripts/ornaments.mjs";
import { createHash } from "node:crypto";
import { NOTE_BOARD, FLOORS, noteBox } from "../scripts/layouts.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const FIX = join(ROOT, "tests/fixtures");
const PALETTES = Object.keys(style.palettes);
const FONTS = Object.keys(style.fonts);

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, and note-board falls back to columns", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(PALETTES.length >= 4);
  assert.ok(FONTS.length >= 2 && FONTS.length <= 3);
  assert.deepEqual(Object.keys(style.signature), ["note-board"]);
  assert.equal(style.signature["note-board"].fallback, "columns");
  assert.equal(typeof style.layouts["note-board"], "function");
  // muted first: the default palette is the first and light; the loud one is last
  assert.equal(PALETTES[0], style.defaults.palette);
  assert.equal(PALETTES.at(-1), "studio");
  assert.ok(Object.values(style.palettes).some((p) => p.dark));
});

test("every palette's text tones read on the wall and on every note stock", () => {
  for (const name of PALETTES) {
    const { theme } = resolveTheme({ style: { palette: name } }, style);
    const d = derive(theme), p = theme.palette;
    assert.ok(contrast(d.ink, p.ground) >= 7, `${name}: ink on wall`);
    assert.ok(contrast(d.muted, p.ground) >= 4.5, `${name}: muted on wall`);
    assert.ok(contrast(d.accentText, p.ground) >= 4.5, `${name}: accent text on wall`);
    assert.ok(contrast(d.accent2Text, p.ground) >= 4.5, `${name}: second marker text on wall`);
    for (const c of [...d.notes, d.paper]) {
      assert.ok(contrast(d.noteInk, c) >= 7, `${name}: note ink on ${c}`);
      assert.ok(contrast(d.noteMuted, c) >= 4.5, `${name}: note muted on ${c}`);
      assert.ok(contrast(d.noteAccent, c) >= 4.5, `${name}: note accent on ${c}`);
      assert.ok(contrast(d.note2, c) >= 4.5, `${name}: second note accent on ${c}`);
    }
  }
});

test("vote dots, bullet dots and wall markers keep 3:1 in every palette, under a very light and a dark accent", () => {
  for (const name of PALETTES) for (const accent of [null, "#F4F0C8", "#1E1B2E", "#FFFFFF"]) {
    const { theme } = resolveTheme({ style: { palette: accent ? { name, accent } : name } }, style);
    const d = derive(theme), g = theme.palette.ground, at = `${name} ${accent ?? "own accent"}`;
    for (const c of [d.noteRed, d.noteBlue, ...d.noteDots]) for (const st of [...d.notes, d.paper]) assert.ok(contrast(c, st) >= 3, `${at}: ${c} on note ${st}`);
    for (const c of [d.red, d.blue, ...d.dots]) assert.ok(contrast(c, g) >= 3, `${at}: ${c} on the wall`);
  }
});

test("ornaments are real SVG elements marked data-ornament, seeded, with no gradients, filters or ids", () => {
  const all = [stickyNote(), circle(), underline({ double: true }), arrow(), tick(), star(), dots()];
  for (const svg of all) {
    assert.match(svg, /^<svg class="sn-orn[^"]*" data-ornament data-ornament-name="/);
    assert.doesNotMatch(svg, /Gradient|filter|feTurbulence|\sid="|url\(#/);
  }
  assert.doesNotMatch(noteArt({ w: 300, h: 300, color: "#EEDA8E" }), /data-ornament/, "a note that holds text is art inside its own ornament wrapper");
  assert.doesNotMatch(dots({ ornament: false }), /data-ornament/);
  assert.equal(stickyNote({ seed: 4 }), stickyNote({ seed: 4 }));
  assert.notEqual(stickyNote({ seed: 4 }), stickyNote({ seed: 5 }));
  for (const k of ["board", "cork", "wall", "felt"]) {
    assert.doesNotMatch(wallTile(k), /Gradient|filter|feTurbulence/, k);
    assert.ok(existsSync(join(ROOT, "assets/walls", `${k}.png`)), `${k}: pre-rendered tile`);
  }
});

test("the committed wall PNGs were rendered from the current wallTile() drawings (else run scripts/tools/gen-walls.mjs)", () => {
  const source = JSON.parse(readFileSync(join(ROOT, "assets/walls/SOURCE.json"), "utf8"));
  for (const k of WALLS) assert.equal(createHash("sha256").update(wallTile(k)).digest("hex"), source[k], k);
});

test("a note's text box keeps clear of the adhesive strip and the curled edge", () => {
  for (const [w, h] of [[240, 240], [400, 600], [1400, 760]]) for (const curl of ["both", "left", "right", "flat"]) {
    const b = noteBox(w, h, curl, 7);
    assert.ok(b.top >= curlOf(w, h, curl, 7).strip + 12, `${w}x${h} ${curl}: below the strip`);
    assert.ok(b.bottom >= curlOf(w, h, curl, 7).depth * 0.45, `${w}x${h} ${curl}: above the curl`);
    assert.ok(b.bottom >= 20 && b.side >= 20, `${w}x${h} ${curl}: margins`);
    assert.ok(b.w > 0 && b.h > 0);
  }
});

test("text with HTML-special characters is escaped through every layout and every note-board field", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sn-esc-"));
  try {
    const deck = JSON.parse(readFileSync(join(FIX, "conformance-speaker.json"), "utf8"));
    const bad = `<i>&"'`;
    const skip = new Set(["layout", "src", "photo", "alt"]);
    const poison = (v, k) => {
      if (typeof v === "string" && !skip.has(k)) { const r = v.replace(/^\S+/, bad); return r.length <= v.length || v.length < bad.length ? r : bad; }
      if (Array.isArray(v)) return v.map((x) => poison(x));
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, typeof x === "number" ? x : poison(x, kk)]));
      return v;
    };
    deck.title = `${bad} deck`;
    deck.footer = `${bad} footer`;
    deck.slides = deck.slides.map((sl) => poison(sl));
    deck.slides.push({ layout: "note-board", kicker: `${bad} kick`, title: `${bad} board`, footnote: `${bad} note`, items: [
      { title: `${bad} label`, body: `${bad} takeaway`, notes: [`${bad} one`, { text: `${bad} two`, votes: 2 }] },
      { title: `${bad} other`, body: `${bad} so`, notes: [`${bad} three`, `${bad} four`] },
    ] });
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    assert.ok(!html.includes(bad), "no raw <i>&\"' anywhere in the page");
    assert.ok(!/<i>/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "no <i> element made from user text");
    assert.ok(html.includes("&lt;i&gt;&amp;"), "the text is shown escaped");
    for (const f of ["label", "takeaway", "one", "two", "board", "kick"]) assert.ok(html.includes(`&lt;i&gt;&amp;&quot;&#39; ${f}`) || html.includes(`&lt;i&gt;&amp;&quot;' ${f}`), `note-board ${f} escaped`);
    for (const l of [...LAYOUTS, "note-board"]) assert.match(html, new RegExp(`data-layout="${l}"`), l);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

async function rejects(mut, re, density = "speaker") {
  const dir = mkdtempSync(join(tmpdir(), "sn-rej-"));
  try {
    const deck = JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
    mut(deck.slides[1]);
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), re);
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
const n = (k) => Array.from({ length: k }, (_, i) => `word${i}`).join(" ");

test("note-board refuses content past its own limits, naming the slide", async () => {
  assert.deepEqual(NOTE_BOARD, { groups: [2, 3], perGroup: [1, 4], notes: [4, 9], note: [8, 12], label: 4, takeaway: [10, 14], votes: 5, rot: 3 });
  await rejects((s) => { s.items = s.items.slice(0, 1); }, /slide 2: note-board: 2 to 3 groups \(items\), got 1/);
  await rejects((s) => { s.items[0].notes.push("one more", "and another"); }, /slide 2: note-board: group 1 has 1 to 4 notes, got 5/);
  await rejects((s) => { s.items[0].notes = []; }, /slide 2: note-board: group 1 has 1 to 4 notes, got 0/);
  await rejects((s) => { s.items[0].notes.push("one more"); }, /slide 2: note-board: 4 to 9 notes in all, got 10/);
  await rejects((s) => { s.items = [{ ...s.items[0], notes: ["a", "b"] }, { ...s.items[1], notes: ["c"] }]; }, /slide 2: note-board: 4 to 9 notes in all, got 3/);
  await rejects((s) => { s.items[1].notes[0] = n(9); }, /slide 2: note-board: group 2 note 1 at most 8 words in speaker density, got 9/);
  await rejects((s) => { s.items[1].notes[0] = n(13); }, /slide 2: note-board: group 2 note 1 at most 12 words in reading density, got 13/, "reading");
  await rejects((s) => { s.items[0].title = n(5); }, /slide 2: note-board: group 1 label \(title\) at most 4 words, got 5/);
  await rejects((s) => { s.items[2].body = n(11); }, /slide 2: note-board: group 3 takeaway \(body\) at most 10 words in speaker density, got 11/);
  await rejects((s) => { s.items[2].body = n(15); }, /slide 2: note-board: group 3 takeaway \(body\) at most 14 words in reading density, got 15/, "reading");
  await rejects((s) => { s.items[0].notes[0] = { text: "Hi", votes: 6 }; }, /slide 2: note-board: group 1 note 1 votes must be a whole number from 0 to 5, got 6/);
  await rejects((s) => { s.items[0].notes[0] = { votes: 2 }; }, /slide 2: note-board: group 1 note 1 must be text, or \{ text, votes \}/);
  await rejects((s) => { delete s.items[0].notes; }, /slide 2: note-board: group 1 needs notes/);
  await rejects((s) => { delete s.items[0].body; }, /slide 2: columns: item 1: body is required/);
});

test("the signature fixtures sit exactly at the note-board limits", () => {
  for (const [k, density] of [[0, "speaker"], [1, "reading"]]) {
    const deck = JSON.parse(readFileSync(join(FIX, `signatures-${density}.json`), "utf8"));
    const s = deck.slides[1];
    const notes = s.items.flatMap((g) => g.notes.map((x) => (typeof x === "string" ? x : x.text)));
    assert.equal(s.items.length, NOTE_BOARD.groups[1], density);
    assert.equal(notes.length, NOTE_BOARD.notes[1], density);
    assert.equal(Math.max(...notes.map((t) => t.split(/\s+/).length)), NOTE_BOARD.note[k], density);
    assert.equal(Math.max(...s.items.map((g) => g.title.split(/\s+/).length)), NOTE_BOARD.label, density);
    assert.equal(Math.max(...s.items.map((g) => g.body.split(/\s+/).length)), NOTE_BOARD.takeaway[k], density);
    assert.ok(deck.slides.some((sl) => sl.layout === "note-board" && sl.items.some((g) => g.notes.length === 4)), `${density}: a full group`);
    assert.ok(s.items.flatMap((g) => g.notes).some((x) => x.votes === NOTE_BOARD.votes), `${density}: a note with the most votes`);
  }
});

test("note-board rotations stay within 3 degrees", async () => {
  const { html } = await buildDeck({ deckPath: join(FIX, "signatures-speaker.json"), style, brand: false });
  const rots = [...html.matchAll(/class="sn-note[^"]*"[^>]*transform:rotate\((-?[\d.]+)deg\)/g)].map((m) => Math.abs(Number(m[1])));
  assert.ok(rots.length >= 20);
  assert.ok(Math.max(...rots) <= NOTE_BOARD.rot, `max ${Math.max(...rots)}`);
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
    assert.ok(deck.slides.some((s) => s.layout === "note-board"), `${d}: uses note-board`);
    assert.ok(new Set(deck.slides.map((s) => s.layout)).size >= 10, `${d}: uses most layouts`);
    palettes.add(raw.style.palette); densities.add(raw.style.density);
    for (const f of ["prompt.md", "deck.html", "deck.pdf", "contact-sheet.jpg", "meta.json"]) assert.ok(existsSync(join(ex, d, f)), `${d}/${f}`);
    assert.ok(readFileSync(join(ex, d, "deck.pdf")).length <= 2.5 * 1024 * 1024, `${d}: PDF at most 2.5 MB (the wall tile is a PNG, embedded once)`);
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
const palettes = process.env.SN_FAST ? [style.defaults.palette] : PALETTES;

async function cli(args) {
  const out = mkdtempSync(join(tmpdir(), "sn-cli-"));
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
    test(`Chrome: ${fixture} passes every check in ${palette}`, T, () => cli([join(FIX, fixture), "--palette", palette, "--brand", "none"]));
  }
  for (const fonts of FONTS.filter((f) => f !== style.defaults.fonts)) {
    test(`Chrome: ${fixture} passes with the ${fonts} fonts`, T, () => cli([join(FIX, fixture), "--fonts", fonts, "--brand", "none"]));
  }
}
test("Chrome: conformance-speaker.json passes under a brand.json, and the note-board too", T, async () => {
  await cli([join(FIX, "conformance-speaker.json"), "--brand", join(FIX, "brand-larkfield/brand.json")]);
  await cli([join(FIX, "signatures-speaker.json"), "--brand", join(FIX, "brand-larkfield/brand.json")]);
});
test("Chrome: a cross run of cork with the felt fonts and slate with the sketch fonts", T, async () => {
  await cli([join(FIX, "conformance.json"), "--palette", "cork", "--fonts", "felt", "--brand", "none"]);
  await cli([join(FIX, "signatures-reading.json"), "--palette", "slate", "--fonts", "sketch", "--brand", "none"]);
});
for (const [name, accent] of [["dark", "#1E1B2E"], ["very light", "#F4F0C8"]]) {
  test(`Chrome: conformance-speaker.json passes with a ${name} accent override, and the note-board too`, T, async () => {
    const dir = mkdtempSync(join(tmpdir(), "sn-accent-"));
    try {
      for (const f of ["conformance-speaker.json", "signatures-speaker.json"]) {
        const deck = JSON.parse(readFileSync(join(FIX, f), "utf8"));
        deck.accent = accent;
        const p = join(dir, f);
        writeFileSync(p, JSON.stringify(deck));
        copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
        await cli([p, "--brand", "none"]);
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
}

// The family's speaker floors, read from computed styles in Chrome at the schema maxima.
const FLOOR_SELECTORS = {
  single: [".sn-split .sn-list li p", ".sn-say", ".sn-quote blockquote", ".sn-big-r .sn-hand", ".sn-stats .sn-hand", ".sn-grid .sn-hand", ".sn-when", ".sn-name",
    ".sn-cover-side .sn-hand", ".sn-img-side .sn-hand", ".sn-hero", ".sn-h2", ".sn-row .sn-h3", ".sn-vs .sn-h3", ".sn-gnotes .sn-hand", ".sn-label", ".sn-take .sn-hand", ".sn-who"],
  multi: [".sn-row > .sn-note > .sn-nt > .sn-hand", ".sn-vs .sn-list li p"],
  role: [".sn-person .sn-hand"],
};
const FLOOR_PX = { ...FLOORS, role: 24 };
test("Chrome: speaker floors hold at the schema maxima: 32 px single-column text and labels, 26 px multi-item bodies, 24 px roles", T, async () => {
  assert.deepEqual(FLOORS, { single: 32, multi: 26 });
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const dir = mkdtempSync(join(tmpdir(), "sn-floor-"));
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
        const res = await s.evaluate(`(() => { const sel = ${JSON.stringify(FLOOR_SELECTORS)}, fl = ${JSON.stringify(FLOOR_PX)}, out = [];
          for (const [kind, list] of Object.entries(sel)) for (const q of list) for (const el of document.querySelectorAll(".deck > .slide " + q)) {
            const z = parseFloat(getComputedStyle(el).fontSize), i = el.closest(".slide").dataset.index;
            out.push({ q, i, z, ok: z >= fl[kind] - 0.01, kind });
          } return out; })()`);
        for (const r of res) { seen.add(r.q); if (!r.ok) problems.push(`${deckPath} (${fonts}) slide ${r.i}: ${r.q} is ${r.z} px, below the ${r.kind} floor`); }
      }
    }
    assert.deepEqual(problems, []);
    for (const q of Object.values(FLOOR_SELECTORS).flat()) assert.ok(seen.has(q), `measured ${q}`);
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
