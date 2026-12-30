// pinned-paper-deck: the style contract, the tones in every palette, the demos, and (with Chrome) the
// conformance decks in every palette through the full export and checks.
//   node --test tests/style.test.mjs              (Chrome tests skip without Chrome)
//   PP_FAST=1 node --test tests/style.test.mjs    (only the default palette in Chrome)
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, mkdtempSync, rmSync, writeFileSync, copyFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import style from "../scripts/style.mjs";
import { derive } from "../scripts/tones.mjs";
import { checkStyle, buildDeck, resolveTheme } from "../scripts/deck/build.mjs";
import { LAYOUTS, normalize, validate } from "../scripts/deck/schema.mjs";
import { contrast } from "../scripts/sketo-lint/color.mjs";
import { findChrome } from "../scripts/chrome.mjs";
import { safetyPin, pushpin, paperclip, tape, handArrow, handUnderline } from "../scripts/ornaments.mjs";

const ROOT = resolve(import.meta.dirname, "..");
const FIX = join(ROOT, "tests/fixtures");

test("style module has all 17 layouts, >= 4 palettes, 2-3 font pairings, every signature has a common fallback", () => {
  assert.deepEqual(checkStyle(style), []);
  for (const l of LAYOUTS) assert.equal(typeof style.layouts[l], "function", l);
  assert.ok(Object.keys(style.palettes).length >= 4);
  const nf = Object.keys(style.fonts).length;
  assert.ok(nf >= 2 && nf <= 3);
  assert.deepEqual(Object.keys(style.signature).sort(), ["note-wall", "pinned-card"]);
  for (const [, sig] of Object.entries(style.signature)) assert.ok(LAYOUTS.includes(sig.fallback));
  assert.equal(style.signature["note-wall"].fallback, "columns");
  assert.equal(style.signature["pinned-card"].fallback, "statement");
  // muted first: the default palette is the first, and it is not dark
  assert.equal(Object.keys(style.palettes)[0], style.defaults.palette);
  assert.ok(Object.values(style.palettes).some((p) => p.dark) && Object.values(style.palettes).some((p) => !p.dark));
});

test("every palette's text tones read on the board and on every card stock", () => {
  for (const name of Object.keys(style.palettes)) {
    const { theme } = resolveTheme({ style: { palette: name } }, style);
    const d = derive(theme);
    const p = theme.palette;
    assert.ok(contrast(p.ink, p.ground) >= 4.5, `${name}: ink on board`);
    assert.ok(contrast(d.boardMuted, p.ground) >= 4.5, `${name}: muted on board`);
    assert.ok(contrast(d.handBoard, p.ground) >= 4.5, `${name}: hand notes on board`);
    for (const [k, c] of Object.entries(d.stocks)) {
      assert.ok(contrast(d.cardInk, c) >= 7, `${name}: card ink on ${k}`);
      assert.ok(contrast(d.cardMuted, c) >= 4.5, `${name}: card muted on ${k}`);
      assert.ok(contrast(d.cardAccent, c) >= 4.5, `${name}: card accent on ${k}`);
    }
  }
});

test("ornaments are real SVG elements marked data-ornament, with no gradients or filters", () => {
  for (const svg of [safetyPin({ pierce: true }), safetyPin(), pushpin(), paperclip(), tape(), handArrow(), handUnderline()]) {
    assert.match(svg, /^<svg class="pp-orn[^"]*" data-ornament/);
    assert.doesNotMatch(svg, /Gradient|filter=|<filter/);
  }
  assert.notEqual(tape({ seed: 1 }), tape({ seed: 2 }), "tape tears are seeded");
});

test("signature layouts render, the wall takes 3-6 cards, and a long margin note is refused", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pp-sig-"));
  try {
    const { html } = await buildDeck({ deckPath: join(FIX, "signatures.json"), style, brand: false });
    assert.match(html, /data-layout="note-wall"/);
    assert.match(html, /data-layout="pinned-card"/);
    assert.match(html, /class="pp-wall"/);
    const bad = JSON.parse(readFileSync(join(FIX, "signatures.json"), "utf8"));
    bad.slides[1].margin = "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen";
    const p = join(dir, "bad.json");
    writeFileSync(p, JSON.stringify(bad));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), /at most 14 words/);
    // the wall takes 3 to 6 cards: items plus extra
    const six = JSON.parse(readFileSync(join(FIX, "signatures.json"), "utf8"));
    six.slides[1].extra = [{ title: "Phone first", body: "Drivers answer calls, not apps." }, { title: "Friday rush", body: "Most slips land on Friday." }];
    for (const it of six.slides[1].items) it.body = it.body.split(" ").slice(0, 12).join(" ");
    writeFileSync(p, JSON.stringify(six));
    const { html: h6 } = await buildDeck({ deckPath: p, style, brand: false });
    assert.equal((h6.match(/data-layout="note-wall"[\s\S]*?<aside/)[0].match(/class="pp-card /g) ?? []).length, 6);
    six.slides[1].extra.push({ title: "One more", body: "Seven is too many." });
    writeFileSync(p, JSON.stringify(six));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), /3 to 6 cards/);
    six.slides[1].items = six.slides[1].items.slice(0, 1); six.slides[1].extra = [{ title: "Only two", body: "Too few for a wall." }];
    writeFileSync(p, JSON.stringify(six));
    await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), /3 to 6 cards/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the note wall refuses content past its own limits", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pp-wall-"));
  try {
    const base = JSON.parse(readFileSync(join(FIX, "signatures-speaker.json"), "utf8"));
    const p = join(dir, "deck.json");
    const tryWall = async (mut, re, density = "speaker") => {
      const d = JSON.parse(JSON.stringify(base));
      d.style.density = density;
      for (const sl of d.slides) delete sl.body;
      mut(d.slides[2], d.slides[1]);
      writeFileSync(p, JSON.stringify(d));
      await assert.rejects(buildDeck({ deckPath: p, style, brand: false }), re);
    };
    // slide 3 is a six-card wall, slide 2 a three-card wall
    await tryWall((six) => { six.extra[0].title = "one two three four five"; }, /title at most 4 words with 6 cards/);
    await tryWall((six) => { six.extra[0].body = Array(13).fill("word").join(" "); }, /body at most 12 words with 6 cards/);
    await tryWall((six) => { six.margin = Array(9).fill("word").join(" "); }, /margin note is at most 8 words/);
    await tryWall((six, three) => { three.items[0].body = Array(41).fill("word").join(" "); }, /body at most 40 words with 3 cards/, "reading");
    await tryWall((six) => { six.extra = "not cards"; }, /extra must be an array/);
    await tryWall((six) => { six.extra[0].title = 42; }, /needs a title and a body, both text/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("text with HTML-special characters is escaped through every layout and signature field", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pp-esc-"));
  try {
    const bad = `<i>&"'`;
    const skip = new Set(["layout", "src", "photo", "alt"]);
    const poison = (v, k) => {
      if (typeof v === "string" && !skip.has(k)) { const r = v.replace(/^\S+/, bad); return r.length <= v.length || v.length < bad.length ? r : bad; } // same length, so the limits still hold
      if (Array.isArray(v)) return v.map((x) => poison(x));
      if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, typeof x === "number" ? x : poison(x, kk)]));
      return v;
    };
    const deck = JSON.parse(readFileSync(join(FIX, "conformance-speaker.json"), "utf8"));
    const sigs = JSON.parse(readFileSync(join(FIX, "signatures-speaker.json"), "utf8")).slides.filter((sl) => style.signature[sl.layout]);
    deck.title = `${bad} deck`;
    deck.footer = `${bad} footer`;
    deck.slides = [...deck.slides, ...sigs].map((sl) => poison(sl));
    const p = join(dir, "deck.json");
    writeFileSync(p, JSON.stringify(deck));
    copyFileSync(join(FIX, "photo.jpg"), join(dir, "photo.jpg"));
    const { html } = await buildDeck({ deckPath: p, style, brand: false });
    assert.ok(!html.includes(bad), "no raw <i>&\"' anywhere in the page");
    assert.ok(!/<i>/.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), "no <i> element made from user text");
    assert.ok(html.includes("&lt;i&gt;&amp;"), "the text is shown escaped");
    for (const l of [...LAYOUTS, ...Object.keys(style.signature)]) assert.match(html, new RegExp(`data-layout="${l}"`), l);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("each demo deck.json validates", () => {
  const ex = join(ROOT, "examples");
  const dirs = readdirSync(ex).filter((d) => /^\d\d$/.test(d));
  assert.ok(dirs.length >= 3, "three demos");
  for (const d of dirs) {
    const deck = normalize(JSON.parse(readFileSync(join(ex, d, "deck.json"), "utf8")));
    const { errors } = validate(deck, { style });
    assert.deepEqual(errors, [], d);
    assert.ok(deck.slides.length >= 10, `${d}: at least 10 slides`);
  }
});

test("every card rotation is at most 3 degrees, and a build is byte-for-byte deterministic", async () => {
  const decks = [join(FIX, "conformance.json"), join(FIX, "conformance-speaker.json"), join(FIX, "signatures-speaker.json"), join(FIX, "signatures-reading.json"),
    ...["01", "02", "03"].map((d) => join(ROOT, "examples", d, "deck.json"))];
  for (const deckPath of decks) {
    for (const palette of Object.keys(style.palettes)) {
      const { html } = await buildDeck({ deckPath, style, brand: false, palette });
      const rots = [...html.matchAll(/--r:(-?[\d.]+)deg/g)].map((m) => Number(m[1]));
      assert.ok(rots.length > 0, deckPath);
      for (const v of rots) assert.ok(Math.abs(v) <= 3, `${deckPath} ${palette}: --r ${v}deg`);
    }
  }
  const a = await buildDeck({ deckPath: decks[4], style, brand: false });
  const b = await buildDeck({ deckPath: decks[4], style, brand: false });
  assert.equal(a.html, b.html);
});

const chrome = findChrome();
const palettes = process.env.PP_FAST ? [style.defaults.palette] : Object.keys(style.palettes);

async function cli(args) {
  const { runCli } = await import("../scripts/deck/build.mjs");
  const out = mkdtempSync(join(tmpdir(), "pp-cli-"));
  const logs = [];
  const io = { log: (m) => logs.push(m), error: (m) => logs.push(m) };
  try {
    const code = await runCli(style, [args[0], out, ...args.slice(1)], io);
    assert.equal(code, 0, logs.join("\n"));
    assert.ok(existsSync(join(out, "deck.pdf")));
  } finally { rmSync(out, { recursive: true, force: true }); }
}
const T = { skip: !chrome && "Chrome not found", timeout: 600000 };

// every check passes: the maximum-content decks (common layouts and the signatures) in every palette
for (const fixture of ["conformance.json", "conformance-speaker.json", "signatures-speaker.json", "signatures-reading.json"]) {
  for (const palette of palettes) {
    test(`${fixture} builds and passes every check in ${palette} (Chrome)`, T, () => cli([join(FIX, fixture), "--palette", palette, "--brand", "none"]));
  }
  test(`${fixture} passes with the marker fonts (Chrome)`, T, () => cli([join(FIX, fixture), "--fonts", "marker", "--brand", "none"]));
}
test("conformance-speaker.json passes under a brand.json (Chrome)", T, () => cli([join(FIX, "conformance-speaker.json"), "--brand", join(FIX, "brand-larkfield/brand.json")]));
for (const [name, accent] of [["dark", "#1E1B2E"], ["very light", "#F4F0C8"]]) {
  test(`conformance-speaker.json passes with a ${name} accent override (Chrome)`, T, async () => {
    const dir = mkdtempSync(join(tmpdir(), "pp-accent-"));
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

// The layout probe: in the browser, no card covers board text (running head, headline, footer,
// footnote, body, margin notes, cover type) and no card's text area holds more than it shows.
const PROBE = `(() => {
  const out = [];
  const inset = 3;
  const poly = (el) => {
    const k = document.querySelector(".deck").getBoundingClientRect().width / 1920; // the stage's scale to the window
    const r = el.getBoundingClientRect(), w = (el.offsetWidth - 2 * inset) * k, h = (el.offsetHeight - 2 * inset) * k;
    const m = new DOMMatrix(getComputedStyle(el).transform === "none" ? undefined : getComputedStyle(el).transform);
    const a = Math.atan2(m.b, m.a), cx = r.left + r.width / 2, cy = r.top + r.height / 2, c = Math.cos(a), s = Math.sin(a);
    return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => [cx + x * c - y * s, cy + x * s + y * c]);
  };
  const sep = (P, Q) => {
    for (const S of [P, Q]) for (let i = 0; i < S.length; i++) {
      const [x1, y1] = S[i], [x2, y2] = S[(i + 1) % S.length], nx = y2 - y1, ny = x1 - x2;
      const pr = (T) => T.map(([x, y]) => x * nx + y * ny);
      const a = pr(P), b = pr(Q);
      if (Math.max(...a) <= Math.min(...b) || Math.max(...b) <= Math.min(...a)) return true;
    }
    return false;
  };
  const SEL = ".pp-top, .pp-h2, .pp-fn, .pp-footer, .pp-body, .pp-margin .pp-hand, .pp-wall-note .pp-hand, .pp-hero, .pp-lede, .pp-say, .pp-kicker, .pp-num, .pp-bignum";
  for (const sl of document.querySelectorAll(".deck > .slide")) {
    const i = sl.dataset.index;
    const cards = [...sl.querySelectorAll(".pp-card")];
    for (const c of cards) {
      const t = c.querySelector(".pp-ct");
      if (t && t.scrollHeight > t.clientHeight + 1) out.push("slide " + i + ": a card holds more than it shows (" + t.scrollHeight + " > " + t.clientHeight + ")");
      if (t && t.scrollWidth > t.clientWidth + 1) out.push("slide " + i + ": a card's text is wider than the card (" + t.scrollWidth + " > " + t.clientWidth + ")");
    }
    const lines = [];
    for (const e of sl.querySelectorAll(SEL)) {
      if (e.closest(".pp-card")) continue;
      const rg = document.createRange(); rg.selectNodeContents(e);
      for (const q of rg.getClientRects()) if (q.width > 1 && q.height > 1) lines.push({ q, what: e.className });
    }
    for (const c of cards) {
      const P = poly(c);
      for (const { q, what } of lines) {
        const R = [[q.left, q.top], [q.right, q.top], [q.right, q.bottom], [q.left, q.bottom]];
        if (!sep(P, R)) out.push("slide " + i + ": a card covers board text (" + what + ")");
      }
    }
  }
  return out;
})()`;

test("layout probe: cards never cover board text or hold more than they show, in conformance, signatures and the demos (Chrome)", T, async () => {
  const { launch, removeProfileSync } = await import("../scripts/chrome.mjs");
  const dir = mkdtempSync(join(tmpdir(), "pp-probe-"));
  const b = await launch({ chrome, profile: join(dir, "profile"), width: 1920, height: 1080, scale: 1 });
  try {
    const s = b.session;
    await s.send("Page.enable");
    const decks = [join(FIX, "conformance.json"), join(FIX, "conformance-speaker.json"), join(FIX, "signatures-speaker.json"), join(FIX, "signatures-reading.json"),
      ...["01", "02", "03"].map((d) => join(ROOT, "examples", d, "deck.json"))];
    const problems = [];
    for (const [k, deckPath] of decks.entries()) {
      for (const fonts of ["field", "marker"]) {
        const out = join(dir, `d${k}-${fonts}`);
        const { htmlPath } = await buildDeck({ deckPath, style, out, brand: false, palette: "butter", fonts });
        await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
        await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 30); })(); })`);
        await s.evaluate("document.fonts.ready.then(() => true)");
        for (const p of await s.evaluate(PROBE)) problems.push(`${deckPath} (${fonts}): ${p}`);
      }
    }
    assert.deepEqual(problems, []);
  } finally { b.session.close(); removeProfileSync(b.proc, dir); }
});
