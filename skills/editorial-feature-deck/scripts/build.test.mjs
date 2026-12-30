import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BUILD = join(dirname(fileURLToPath(import.meta.url)), "build.mjs");

// A deck without photos, so the build is the same on every machine.
const DECK = {
  title: "The recipe is the product", publication: "Harbour Weekly", issue: "Issue 01 · November 2026", footer: "A test feature",
  slides: [
    { layout: "cover", kicker: "The cover story", title: "The recipe is the product.", standfirst: "The work first.", byline: "By Ana" },
    { layout: "opening", title: "Start with the *finished* work", body: ["Every feature in this deck starts with the thing itself, and only then explains the method that made it. Readers see the result first, then follow the steps back.", "The second paragraph carries on with `code` and a little *italic* to check how emphasis renders in the body text."] },
    { layout: "pullquote", text: "See great work.\nTake the recipe.\n*Make your own.*", who: "Ana Ribeiro", note: "Editor, Harbour Weekly" },
    { layout: "facts", title: "The hard details", body: "A short body paragraph for the facts slide.", listTitle: "In short", items: ["Six slides at least", { text: "Fonts embedded", tag: "offline" }, "One accent colour"], terms: [{ word: "Recipe", note: "the method" }, { word: "*Work*", note: "the result" }], footnote: { title: "A footnote", text: "Small print under the list." } },
    { layout: "closing", title: "Take the *recipe.*", text: "Thanks for reading this test.", signature: "Harbour", card: { title: "The recipe", label: "No. 1", subtitle: "A card on the closing slide", rows: [{ label: "Fonts", value: "Fraunces, Geist" }], steps: ["See the work", "Read the `method`", "Make your own"], foot: ["Harbour", "2026"] } },
  ],
};

function build(deck) {
  const dir = mkdtempSync(join(tmpdir(), "efd-"));
  try {
    writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
    let html = null;
    try { html = readFileSync(join(dir, "out", "deck.html"), "utf8"); } catch {}
    return { code: r.status, stderr: r.stderr, html };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const sha = (s) => createHash("sha256").update(s).digest("hex");

// Hashes updated: the only change is the full-bleed shade script (reach()).
test("decks without a palette build exactly as before the palette upgrade", () => {
  const plain = build(DECK);
  assert.equal(plain.code, 0, plain.stderr);
  assert.equal(sha(plain.html), "bdfabd98c2b1659837743eafdac9f183de2bdb9113881fdaeecaf7ab35ebc812");
  const { publication, issue, footer, ...rest } = DECK;
  const accented = build({ ...rest, accent: "#B23F2A" });
  assert.equal(accented.code, 0, accented.stderr);
  assert.equal(sha(accented.html), "969cf9082a13dbedc89f2fef50b1bc5a82f07d9e84fdf2cf39412eb92d653b15");
});

test("a custom palette builds and its colours reach the stylesheet", () => {
  const r = build({ ...DECK, palette: { bg: "#F7F3EC", ink: "#1F1B16", accent: "#C8553D", surface: "#FFFDF8" } });
  assert.equal(r.code, 0, r.stderr);
  assert.match(r.html, /--paper:#f7f3ec; [^}]*--ink:#1f1b16;[^}]*--accent:#c8553d;/);
  assert.match(r.html, /\.cl \.card \{[^}]*background:#fffdf8;/);
  assert.doesNotMatch(r.html, /--paper:#f6f5f1/);
  const dark = build({ ...DECK, palette: { bg: "#14171C", ink: "#ECE6DA", accent: "#E8A33D" } });
  assert.equal(dark.code, 0, dark.stderr);
  assert.match(dark.html, /--paper:#14171c;/);
});

test("palette problems stop the build with exit code 1 and say what to fix", () => {
  const low = build({ ...DECK, palette: { bg: "#FFFFFF", ink: "#AAAAAA" } });
  assert.equal(low.code, 1);
  assert.match(low.stderr, /contrast 2\.32:1; text needs at least 4\.5:1/);
  const unknown = build({ ...DECK, palette: { bg: "#FFFFFF", ink: "#111111", paper: "#EEEEEE" } });
  assert.equal(unknown.code, 1);
  assert.match(unknown.stderr, /palette\.paper isn't a palette role/);
  const warn = build({ ...DECK, palette: { bg: "#FFFFFF", ink: "#666666" } });
  assert.equal(warn.code, 0);
  assert.match(warn.stderr, /warning: palette\.ink on palette\.bg is 5\.74:1/);
});

// On a full-bleed slide with a long headline, text and caption, the caption sat
// below the strong part of the shade (fixed at 38% of the slide) and read at about 2:1 on a bright
// photo. The shade now reaches past the end of the words, measured in the browser.
test("a full-bleed shade reaches past the words it sits behind", { skip: !process.env.CHROME_PATH && "set CHROME_PATH to render" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "efd-fb-"));
  try {
    const img = join(dir, "bright.png");
    spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=0xd0d0c8:s=2400x1350", "-vf", "noise=alls=30:allf=t", "-frames:v", "1", img]);
    const deck = { title: "Full bleed", slides: [
      { layout: "cover", title: "A cover" },
      { layout: "fullbleed", textAt: "top-left", title: "Up at six, and the rock was ours that morning", text: "Preikestolen sits 604 m above Lysefjord, a four-hour return hike. By day the top is packed. At six we had it almost to ourselves.", image: { src: "bright.png", caption: "Preikestolen above the Lysefjord, busy with hikers later in the day, seen from the ridge on the way back down to the car park." } },
      { layout: "pullquote", text: "Start early." },
      { layout: "closing", title: "The end" },
    ] };
    writeFileSync(join(dir, "deck.json"), JSON.stringify(deck));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "deck.json"), join(dir, "out"), "--no-export"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const dom = spawnSync(process.env.CHROME_PATH, ["--headless=new", "--disable-gpu", `--user-data-dir=${join(dir, "prof")}`, "--window-size=1920,1080", "--virtual-time-budget=4000", "--dump-dom", `file://${join(dir, "out", "deck.html")}?still#2`], { encoding: "utf8", timeout: 90000, maxBuffer: 64 * 1024 * 1024 }).stdout;
    const sec = /<section class="slide l-fullbleed[^>]*>/.exec(dom)?.[0] ?? "";
    const reach = parseFloat(/--reach:\s*([\d.]+)%/.exec(sec)?.[1] ?? "0");
    const capBottom = parseFloat(/data-cap-bottom="([\d.]+)"/.exec(sec)?.[1] ?? "100");
    assert.ok(reach >= capBottom && reach > 38, `shade reaches ${reach}% of the slide; the caption ends at ${capBottom}%`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
