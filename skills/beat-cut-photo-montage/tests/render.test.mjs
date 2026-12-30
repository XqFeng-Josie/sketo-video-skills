import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { bedBeats } from "../scripts/sound.mjs";
import { planCuts } from "../scripts/rhythm.mjs";
import { render, prepare, fitWords, facesOf, fontsOf, slugOf, motifIds, openStage, pictureMask } from "../scripts/render.mjs";
import { layoutBox } from "../scripts/layouts.mjs";
import { STYLES } from "../scripts/styles.mjs";
import { DEFAULTS } from "../scripts/spec.mjs";
import { dimColour } from "../scripts/contrast.mjs";
import { PALETTES } from "../scripts/palettes.mjs";
import { readRgba } from "../scripts/pictures.mjs";

const BUILD = join(import.meta.dirname, "..", "scripts", "build.mjs");

const has = (cmd) => spawnSync(cmd, ["-version"], { stdio: "ignore" }).status === 0;
const skip = !findChrome() ? "Chrome not found" : !has("ffmpeg") || !has("ffprobe") ? "ffmpeg/ffprobe not found" : false;

const probe = (file, args) => JSON.parse(execFileSync("ffprobe", ["-v", "error", "-of", "json", ...args, file], { encoding: "utf8" }));

test("slugOf makes kebab-case names, montage by default", () => {
  assert.equal(slugOf("Bakery 10th birthday!"), "bakery-10th-birthday");
  assert.equal(slugOf("Café Été"), "cafe-ete");
  assert.equal(slugOf(undefined), "montage");
  assert.equal(slugOf("···"), "montage");
  const long = slugOf("A very long topic ".repeat(30));
  assert.ok(long.length <= 60, `${long.length} chars`);
  assert.match(long, /^a-very-long-topic-a-very-long-topic-a-very-long-topic(-a-very)?$/, long);
  assert.equal(slugOf("x".repeat(300)), "x".repeat(60));
});

// A 2000x1200 photo covers the full 16:9 frame (0.96x) but the full 9:16 frame needs 1.6x.
test("picture checks run in every requested format and name the worst one", { skip: !has("ffmpeg") ? "ffmpeg not found" : !findChrome() && "Chrome not found", timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-picfmt-test-"));
  try {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=2000x1200", "-frames:v", "1", join(dir, "wide.png")]);
    const spec = { ...DEFAULTS, frame: "arc", length: 10, words: [], shots: [{ photo: "wide.png" }, { motif: "moon" }] };
    const one = await prepare({ ...spec, formats: ["16:9"] }, dir, { work: join(dir, "w1") });
    assert.deepEqual(one.errors, []);
    assert.deepEqual(one.warnings.filter((w) => /enlarged/.test(w)), []);
    const both = await prepare({ ...spec, formats: ["16:9", "9:16"] }, dir, { work: join(dir, "w2") });
    assert.deepEqual(both.errors, []);
    const up = both.warnings.filter((w) => /enlarged/.test(w));
    assert.equal(up.length, 1, both.warnings.join("; "));
    assert.match(up[0], /^9:16: wide\.png is enlarged 1\.6x/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a montage folder that cannot be written exits 1 with a message suggesting --out, not a stack", { skip: process.getuid?.() === 0 && "root can write anywhere" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-ro-test-"));
  try {
    writeFileSync(join(dir, "montage.json"), JSON.stringify({ topic: "RO", formats: ["16:9"], length: 10, shots: [{ motif: "moon" }] }));
    chmodSync(dir, 0o555);
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json")], { encoding: "utf8" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /^error: Cannot write the films to .*permission denied.*--out/m);
    assert.doesNotMatch(r.stderr, /\n\s+at /, "no stack trace");
  } finally {
    chmodSync(dir, 0o755);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the moon motif is registered", () => {
  assert.ok(motifIds().has("moon"));
});

test("renders a 6 s 16:9 film with one photo and the moon on the pulse bed", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-render-test-"));
  try {
    // A 1600x1000 photo: dark field with a bright block, so the edge reads against the paper.
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1600x1000", "-frames:v", "1", join(dir, "photo.png")]);
    const spec = {
      topic: "Render test",
      formats: ["16:9"],
      frame: "arc",
      palette: "chalk",
      rhythm: "auto",
      fill: "library",
      sfx: "auto",
      length: 6,
      audio: { bed: "pulse" },
      words: ["More", "here."],
      shots: [{ photo: "photo.png" }, { motif: "moon" }],
    };
    writeFileSync(join(dir, "montage.json"), JSON.stringify(spec));
    const out = join(dir, "out");
    const r = await render(spec, dir, { format: "16:9", out });

    // The planner's own answer for the same input.
    const plan = planCuts({ ...bedBeats("pulse", 6), length: 6, rhythm: "auto", fps: 30 });
    assert.deepEqual(plan.errors, []);
    assert.deepEqual(r.cutFrames, plan.cutFrames);

    assert.equal(r.mp4, join(out, "render-test-16x9.mp4"));
    assert.ok(existsSync(r.mp4), "mp4 written");
    assert.ok(existsSync(r.contactSheet), "contact sheet written");

    const v = probe(r.mp4, ["-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames,duration,width,height"]).streams[0];
    assert.equal(Number(v.nb_read_frames), plan.totalFrames);
    assert.ok(Math.abs(Number(v.duration) - plan.totalFrames / 30) <= 1 / 30, `duration ${v.duration} vs ${plan.totalFrames / 30}`);
    assert.equal(v.width, 1920);
    assert.equal(v.height, 1080);
    const a = probe(r.mp4, ["-select_streams", "a", "-show_entries", "stream=codec_type"]).streams;
    assert.equal(a.length, 1, "one audio stream");

    // The words are probed in the shared lint format, one phrase at a time, as typed, inside 0.70 W.
    const texts = r.probes.flatMap((p) => p.items.filter((it) => it.role === "headline").map((it) => it.text));
    assert.deepEqual([...new Set(texts)], ["More", "here."]);
    for (const p of r.probes) for (const it of p.items) assert.ok(it.x1 - it.x0 <= 0.7 * 1920 + 1);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// The size rule and the 0.70 W limit both scale with W, so a phrase shrinks by the same share in
// every format. 9:16: rule 137 px, phrases at most 756 px wide, floor 60% of the rule.
const FULL = { title: "full", body: "full", flash: "full", end: "full" };
const anchors = (words) => words.map((w, k) => ({ role: "anchor", text: w, shown: w, section: k < words.length - 1 ? "body" : "end" }));
const fit = (texts, formats, work, layouts = FULL) => fitWords({ faces: facesOf(STYLES.warm, fontsOf({}, "warm")), style: "warm", texts, layouts, formats, work });

test("a phrase too wide at the size rule shrinks every phrase, with a warning", { skip, timeout: 60_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-fit-test-"));
  try {
    const fits = await fit(anchors(["More", "Remarkable", "End"]), ["16:9", "9:16"], work);
    assert.deepEqual([fits.sizes["16:9"].anchor.size, fits.sizes["9:16"].anchor.size], [244, 137], "the size rule");
    assert.deepEqual(fits.warnings, []);
    const r = await fit(anchors(["More", "Extraordinary places", "End"]), ["9:16"], work);
    assert.deepEqual(r.errors, []);
    const s = r.sizes["9:16"].anchor.size;
    assert.ok(s < 137 && s >= 0.6 * 137, `9:16 size ${s}`);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0], /9:16: "Extraordinary places"/);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("a phrase, caption or endLine too wide even at 60% of the size is refused before rendering, naming it and the format", { skip, timeout: 60_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-fit-test-"));
  const work = join(dir, "work");
  mkdirSync(work);
  try {
    const long = "Extraordinarily wonderful little things";
    const spec = { ...DEFAULTS, formats: ["9:16"], length: 10, words: ["More", long, "End"], shots: [{ motif: "moon" }] };
    const ctx = await prepare(spec, dir, { work });
    assert.equal(ctx.errors.length, 1, ctx.errors.join("; "));
    assert.match(ctx.errors[0], new RegExp(`"${long}" is too wide for 9:16`));
    await assert.rejects(render(spec, dir, { format: "9:16", out: join(dir, "out") }), new RegExp(long));
    assert.ok(!existsSync(join(dir, "out", "montage-9x16.mp4")));

    const end = (endLine) => [{ role: "endLine", text: endLine, shown: endLine, section: "end" }];
    const e = await fit(end("Open every day from eight until late at 14 Hartley Street, Northfield"), ["9:16"], work);
    assert.equal(e.errors.length, 1, e.errors.join("; "));
    assert.match(e.errors[0], /endLine .* too wide for 9:16/);
    const mid = await fit(end("Open daily from eight until late, Hartley St"), ["9:16"], work);
    assert.deepEqual(mid.errors, []);
    const eb = mid.sizes["9:16"].endLine.size;
    assert.ok(eb < 59 && eb >= 0.6 * 59, `endLine shrinks within the floor (${eb} px)`);
    const cap = await fit([{ role: "caption", text: "Hartley Street market hall entrance", shown: "Hartley Street market hall entrance", section: "body" }, ...anchors(["a", "b"])], ["9:16"], work);
    assert.deepEqual(cap.errors, [], "a five-word caption fits");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Real widths (Chrome, the style's knockout face): a portrait title is a stack of lines at their own sizes.
test("9:16: a knockout title is stacked with real font widths, each line at its own size spanning ~85% of W unless capped to fit the box", { skip, timeout: 60_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-stack-test-"));
  try {
    const WORD = { title: "word", body: "full", flash: "full", end: "full" };
    const [W] = [1080];
    const box = layoutBox("9:16", "word", "arc", { slot: "title" }).text.title;
    for (const [style, title] of [["editorial", "48 hours in Lisbon"], ["poster", "RIVERSIDE RUNNERS"]]) {
      const texts = [{ role: "title", text: title, shown: title, section: "title" }];
      const r = await fitWords({ faces: facesOf(STYLES[style], fontsOf({}, style)), style, texts, layouts: WORD, formats: ["9:16"], work });
      assert.deepEqual(r.errors, [], style);
      const { lines, lineSizes } = r.sizes["9:16"].title;
      assert.ok(new Set(lineSizes).size > 1, `${style}: sizes ${lineSizes} differ`);
      assert.ok(!lines.some((l) => /^(in|a|of|the|&)$/i.test(l)), `${style}: ${lines.join(" / ")}`);
      const cap = Math.max(...lineSizes);
      const widths = lines.map((l, k) => (r.width("word", l) * lineSizes[k]) / 100);
      for (const [k, w] of widths.entries()) {
        assert.ok(w <= box.w + 1, `${style} "${lines[k]}" ${Math.round(w)} px fits the box`);
        if (lineSizes[k] < cap || lines.length === 2) assert.ok(Math.abs(w - 0.85 * W) <= 0.025 * W, `${style} "${lines[k]}" spans ${Math.round(w)} px, ~85% of W`);
      }
      assert.ok(widths.some((w) => w >= 0.83 * W), `${style}: the widest line spans ~85% of W`);
      if (style === "editorial") {
        assert.deepEqual(lines, ["48", "hours", "in Lisbon"], "the number stands alone, 'in' goes with Lisbon");
        let h = 0.85 * lineSizes[0] + 0.25 * lineSizes.at(-1);
        for (let k = 1; k < lineSizes.length; k++) h += 0.22 * lineSizes[k - 1] + 0.7 * lineSizes[k];
        assert.ok(h >= 0.9 * box.h && h <= box.h, `the stack fills the word box's height (${Math.round(h)} of ${box.h} px)`);
      }
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
});

test("Ctrl-C during the render exits 130, leaves no Chrome, work dir or half-written film, and keeps the last good film", { skip, timeout: 120_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-sig-test-"));
  const tmp = join(dir, "tmp"); // build's own temp dir lives here (TMPDIR)
  mkdirSync(tmp);
  try {
    writeFileSync(join(dir, "montage.json"), JSON.stringify({ topic: "Stop", formats: ["16:9"], length: 10, words: ["Stop", "now."], shots: [{ motif: "moon" }] }));
    mkdirSync(join(dir, "out"));
    writeFileSync(join(dir, "out", "stop-16x9.mp4"), "the last good film");
    const p = spawn(process.execPath, [BUILD, join(dir, "montage.json")], { env: { ...process.env, TMPDIR: tmp }, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    const exited = new Promise((res) => p.on("exit", (code, signal) => res({ code, signal })));
    await new Promise((res, rej) => {
      p.stdout.on("data", (d) => {
        out += d;
        if (/16:9: frame 1\//.test(out)) res();
      });
      p.on("exit", () => rej(new Error(`build ended before rendering: ${out}${err}`)));
    });
    assert.ok(readdirSync(tmp).some((f) => f.startsWith("bcpm-")), "work dir exists while rendering");
    p.kill("SIGINT");
    const { code } = await exited;
    assert.equal(code, 130, err);
    assert.deepEqual(readdirSync(tmp).filter((f) => f.startsWith("bcpm-")), [], "work dir removed");
    const films = readdirSync(join(dir, "out")).filter((f) => f.endsWith(".mp4"));
    assert.deepEqual(films, ["stop-16x9.mp4"], "no partial mp4");
    assert.equal(readFileSync(join(dir, "out", "stop-16x9.mp4"), "utf8"), "the last good film", "the earlier film is untouched");
    const chromes = spawnSync("pgrep", ["-f", tmp], { encoding: "utf8" }).stdout.trim();
    assert.equal(chromes, "", "no Chrome left running");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- layouts, styles and text on real renders (16:9, generated photos)
const COLOURS = ["0x2f4f6f", "0x8a3b2e", "0x3f6b3a", "0x5a4a7a", "0x7a6a2a", "0x2a6a6a"];
function photos(dir, n = 6, size = "2000x1200") {
  mkdirSync(join(dir, "photos"), { recursive: true });
  return COLOURS.slice(0, n).map((c, k) => {
    const f = `photos/p${k}.png`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${c}:s=${size}`, "-frames:v", "1", join(dir, f)]);
    return f;
  });
}
const film = (extra = {}, n = 6, dir) => ({
  ...DEFAULTS,
  topic: "Spring season", formats: ["16:9"], length: 10, audio: { bed: "pulse" },
  words: ["There's", "more to", "discover"], endLine: "Five days in May", cta: "More on the blog",
  shots: photos(dir, n).map((photo, k) => ({ photo, ...(k === 1 ? { caption: "Tram 28 · Alfama" } : {}) })),
  ...extra,
});
const rgbaOf = async (dir, jpg, name) => {
  const f = join(dir, name);
  writeFileSync(f, jpg);
  return (await readRgba(f, { w: 1920, h: 1080 })).data;
};

test("each style renders a 10 s preview with every layout it defaults to; montage.resolved.json lists sections, texts and tones", { skip, timeout: 600_000 }, () => {
  for (const style of Object.keys(STYLES)) {
    const dir = mkdtempSync(join(tmpdir(), `bcpm-style-${style}-`));
    try {
      writeFileSync(join(dir, "montage.json"), JSON.stringify(film({ style }, 6, dir)));
      const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json"), "--preview"], { encoding: "utf8" });
      assert.equal(r.status, 0, `${style}: ${r.stderr}`);
      assert.match(r.stdout, /^sections: title .* · body .* · flash .* · end /m);
      const res = JSON.parse(readFileSync(join(dir, "out", "montage.resolved.json"), "utf8"));
      assert.deepEqual(res.layouts, STYLES[style].layouts, style);
      assert.deepEqual(res.sections.map((s) => [s.name, s.layout]), Object.entries(STYLES[style].layouts), style);
      assert.deepEqual([...new Set(res.texts.map((t) => t.role))].sort(), ["anchor", "caption", "cta", "endLine", "title"], style);
      assert.equal(res.tones["16:9"].length, res.texts.length, style);
      for (const [i, t] of res.tones["16:9"].entries()) assert.ok(t.ok && ["ink", "ground"].includes(t.fill), `${style} ${res.texts[i].text}: ${JSON.stringify(t)}`);
      for (const t of res.texts) {
        const p = t.placed["16:9"];
        assert.ok(p.rect.x0 >= 96 && p.rect.x1 <= 1824 && p.rect.y0 >= 54 && p.rect.y1 <= 1026, `${style} "${t.text}" inside the safe area: ${JSON.stringify(p.rect)}`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("9:16: the word title's frame shows the picture in the bottom band, not the ground", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-band-test-"));
  try {
    const spec = film({ style: "editorial", formats: ["9:16"] }, 6, dir);
    const r = await render(spec, dir, { format: "9:16", out: join(dir, "out"), preview: true });
    const band = r.layoutBoxes.title.photoBand;
    assert.ok(band && band.y + band.h === 1920);
    const f = join(dir, "first.jpg");
    writeFileSync(f, r.stills[0]);
    const { data } = await readRgba(f, { w: 1080, h: 1920 });
    // the first photo is 0x2f4f6f: the band's middle rows read as that colour, far from any light paper
    let dark = 0, n = 0;
    for (let y = band.y + 20; y < 1900; y += 10) for (let x = 10; x < 1070; x += 10) {
      const i = (y * 1080 + x) * 4;
      n++;
      if (data[i] + data[i + 1] + data[i + 2] < 3 * 140) dark++;
    }
    assert.ok(dark > 0.95 * n, `the band is picture (${dark} of ${n} samples dark, the paper is light)`);
    // and no text sits in it
    for (const t of r.texts.filter((x) => x.section === "title")) assert.ok(t.rect.y1 <= band.y, JSON.stringify(t.rect));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("full layout fills the frame: no ground-coloured pixels in the first body frame's picture area", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-full-test-"));
  try {
    const spec = film({ style: "editorial" }, 6, dir);
    const r = await render(spec, dir, { format: "16:9", out: join(dir, "out"), preview: true });
    const body = r.sections.find((s) => s.name === "body");
    assert.equal(body.layout, "full");
    const k = body.shotIdx[0];
    const px = await rgbaOf(dir, r.stills[k], "body.jpg");
    const ground = PALETTES.chalk.ground.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
    // Outside the text on screen (and its plate), no pixel is the paper.
    const f = r.stillAt[k];
    const boxes = r.texts.filter((t) => f >= t.startFrame && f < t.endFrame).map((t, i) => {
      const pad = 0.4 * t.size;
      return { x0: t.rect.x0 - pad, y0: t.rect.y0 - pad, x1: t.rect.x1 + pad, y1: t.rect.y1 + pad };
    });
    let paper = 0, n = 0;
    for (let y = 0; y < 1080; y += 4) for (let x = 0; x < 1920; x += 4) {
      if (boxes.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) continue;
      const i = (y * 1920 + x) * 4;
      n++;
      if ([0, 1, 2].every((c) => Math.abs(px[i + c] - ground[c]) <= 12)) paper++;
    }
    assert.equal(paper, 0, `${paper} of ${n} sampled pixels are the paper`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("anchor text is present on a flash frame", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-flash-test-"));
  try {
    const r = await render(film({ style: "poster" }, 6, dir), dir, { format: "16:9", out: join(dir, "out"), preview: true });
    const flash = r.plan.shots.filter((s) => s.kind === "flash").map((s) => s.i);
    assert.ok(flash.length >= 2);
    const lastBody = r.texts.filter((t) => t.role === "anchor" && t.section === "body").at(-1);
    for (const k of flash) {
      const p = r.probes.find((x) => x.shot === k);
      assert.ok(p, `flash shot ${k} probed`);
      const heads = p.items.filter((i) => i.kind === "text" && i.role === "headline").map((i) => i.text);
      assert.deepEqual(heads, [lastBody.shown], `flash shot ${k}`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a long word title wraps to two lines, and a too-long one exits 1 naming it", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-title-test-"));
  try {
    const title = "Riverside Runners Spring Season";
    const ctx = await prepare(film({ title }, 6, dir), dir, { work: join(dir, "w") });
    assert.deepEqual(ctx.errors, []);
    assert.equal(ctx.layouts.title, "word");
    const fr = ctx.frames["16:9"];
    const i = ctx.texts.findIndex((t) => t.role === "title");
    assert.deepEqual(fr.placed[i].lines.map((l) => l.text), ["Riverside Runners", "Spring Season"]);
    assert.ok(fr.placed[i].glyph);
    const safe = fr.lbs.title.safe, rect = fr.placed[i].rect;
    assert.ok(rect.x0 >= safe.x0 && rect.x1 <= safe.x1 && rect.y0 >= safe.y0 && rect.y1 <= safe.y1, `letters inside the safe area: ${JSON.stringify(rect)}`);
    assert.equal(fr.tones[i].judged, false, "the word title is the picture: its contrast is not judged");

    const tooLong = "The Riverside Runners Club spring season opening weekend and the long race day";
    writeFileSync(join(dir, "montage.json"), JSON.stringify(film({ title: tooLong }, 6, dir)));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json"), "--preview"], { encoding: "utf8" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, new RegExp(`error: The title "${tooLong}" is too long for 16:9`));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("split with 4 photos shows two different pictures on one frame", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-split-test-"));
  try {
    const r = await render(film({ style: "poster" }, 4, dir), dir, { format: "16:9", out: join(dir, "out"), preview: true });
    const body = r.sections.find((s) => s.name === "body");
    assert.equal(body.layout, "split");
    const colours = COLOURS.slice(0, 4).map((c) => [1, 3, 5].map((k) => parseInt(c.slice(2 + k - 1, 2 + k + 1), 16)));
    const which = (px, x, y) => {
      const i = (y * 1920 + x) * 4;
      return colours.findIndex((c) => c.every((v, j) => Math.abs(px[i + j] - v) <= 14));
    };
    const halves = [];
    for (const k of body.shotIdx) {
      const px = await rgbaOf(dir, r.stills[k], `split-${k}.jpg`);
      const a = which(px, 150, 820), b = which(px, 1770, 820); // clear of the anchor and the caption
      assert.ok(a >= 0 && b >= 0, `shot ${k}: both halves are photos (${a}, ${b})`);
      assert.notEqual(a, b, `shot ${k}: two different pictures`);
      halves.push([a, b]);
    }
    // Every cut in the section changes at least one half (no dead beat on the first odd cut).
    for (let j = 1; j < halves.length; j++) assert.notDeepEqual(halves[j], halves[j - 1], `cut ${j} of the split section changes a half`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("text that no colour or plate makes readable is an input error naming the text and the shot", { skip, timeout: 240_000 }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-unreadable-test-"));
  try {
    // Ink and ground two dark greys: neither colour, nor the ground plate under the ink, reaches 3:1, and the
    // light one stays under 3:1 even over the near-black dim at 65%.
    const palette = { ground: "#333333", ink: "#2a2a2a", shade: "#3a3a3a", mid: "#444444", accent: "#555555" };
    const spec = film({ palette }, 6, dir);
    const ctx = await prepare(spec, dir, { work: join(dir, "w") });
    const bad = ctx.errors.filter((e) => /no colour or plate makes '.+' readable over shot \d+ \(photos\/p\d\.png\); choose another picture or move the text/.test(e));
    assert.ok(bad.length >= 1, ctx.errors.join("\n"));
    assert.ok(bad.some((e) => e.includes("'There's'")), bad.join("\n"));
    writeFileSync(join(dir, "montage.json"), JSON.stringify(spec));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json"), "--preview"], { encoding: "utf8" });
    assert.equal(r.status, 1, r.stderr);
    assert.match(r.stderr, /error: 16:9: no colour or plate makes/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// Our gate and the shared lint's C1 must agree: a busy real-photo film that passes our gate also passes C1.
const LISBON = join(import.meta.dirname, "..", "..", "..", "docs", "reference", "beat-cut-photo-montage", "demo-01-photos");
test("a busy Lisbon-photo film that passes our contrast gate also passes the shared lint's C1 (exit 0)", { skip: skip || (!existsSync(LISBON) && "Lisbon photos not found"), timeout: 400_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-c1-test-"));
  try {
    const shots = ["05-alfama-rooftops.jpg", "01-tram-28.jpg", "06-pastel-de-nata.jpg"].map((f, k) => ({ photo: join(LISBON, f), caption: ["Alfama", "Tram 28", "Pastéis de nata"][k] }));
    writeFileSync(join(dir, "montage.json"), JSON.stringify({
      topic: "48 hours in Lisbon", style: "editorial", formats: ["16:9"], palette: "harbour", length: 10,
      words: ["There's", "more to", "Lisbon"], endLine: "Five days in May", shots,
    }));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json")], { encoding: "utf8" });
    assert.doesNotMatch(r.stderr, /\(C1\)/, "no C1 failure");
    assert.equal(r.status, 0, r.stderr);
    const res = JSON.parse(readFileSync(join(dir, "out", "montage.resolved.json"), "utf8"));
    const anchors = res.texts.map((t, i) => [t, res.tones["16:9"][i]]).filter(([t]) => t.role === "anchor" && t.section === "body");
    assert.ok(anchors.some(([, o]) => !o.plate), "at least one body anchor reads without a plate");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("under a porthole only the circle is picture: the corners of its bounding box are paper", () => {
  const lb = layoutBox("16:9", "porthole");
  const L = lb.line, mask = pictureMask(lb);
  assert.equal(mask(L.cx, L.cy), true);
  assert.equal(mask(L.cx - L.R + 2, L.crestY + 2), false, "top-left corner of the bounding box");
  assert.equal(mask(L.cx + L.R - 2, L.cy + L.R - 2), false, "bottom-right corner");
  const arc = layoutBox("16:9", "line", "arc"), am = pictureMask(arc);
  assert.equal(am(5, arc.line.crestY + 5), false, "the arc dips at the sides: paper just under the crest height");
  assert.equal(am(arc.line.cx, arc.line.crestY + 5), true);
  assert.equal(pictureMask(layoutBox("16:9", "full")), null);
});

// B4 + B1 on the page: the shade is decided by the layout of the shot it is drawn on, and the dim by the shot.
test("the stage draws the shade only on full and split shots, and one dim per shot", { skip, timeout: 60_000 }, async () => {
  const work = mkdtempSync(join(tmpdir(), "bcpm-shade-test-"));
  const page = await openStage(join(work, "chrome"), 1920, 1080);
  try {
    const pal = PALETTES.harbour;
    const face = { family: STYLES.editorial.display.family, weight: 400, stretch: 100 };
    const lbs = { body: layoutBox("16:9", "full"), flash: layoutBox("16:9", "line") };
    const sections = [{ name: "body", startFrame: 0, endFrame: 30, shotIdx: [0], layout: "full" }, { name: "flash", startFrame: 30, endFrame: 60, shotIdx: [1], layout: "line" }];
    const shots = [{ i: 0, startFrame: 0, endFrame: 30, kind: "fast" }, { i: 1, startFrame: 30, endFrame: 60, kind: "flash" }];
    const sources = [{ kind: "motif", id: "moon", seed: 1, edge: null, r: 0 }, { kind: "motif", id: "sun", seed: 2, edge: null, r: 0 }];
    const text = { role: "anchor", text: "Lisbon", section: "body", startFrame: 0, endFrame: 60, face: "anchor", size: 200, anchor: "middle", lines: [{ text: "Lisbon", x: 960, y: 500 }], glyph: false, lint: "headline" };
    await page.session.evaluate(`setup(${JSON.stringify({
      W: 1920, H: 1080, pal, faces: { anchor: face }, style: { rise: 0 }, sections, layoutBoxes: lbs, shots, sources,
      texts: [text], tones: [{ fill: "ground", plate: false, shade: dimColour(pal) }], shotDims: [0.35, 0.15], layer: "ink", dimFill: dimColour(pal), grain: false,
    })})`);
    const at = async (f) => {
      await page.session.evaluate(`frame(${f})`);
      return page.session.evaluate(`(() => {
        const t = document.querySelector("#texts text");
        const g = [...document.querySelectorAll("#pictures > g")].find((x) => x.getAttribute("display") !== "none");
        const dim = [...g.querySelectorAll("rect")].find((r) => r.hasAttribute("opacity"));
        return { filter: t.getAttribute("filter"), dim: Number(dim.getAttribute("opacity")), fill: dim.getAttribute("fill") };
      })()`);
    };
    const body = await at(5), flash = await at(35);
    assert.match(body.filter ?? "", /url\(#shade-0\)/, "shade on the full shot");
    assert.equal(flash.filter, null, "no shade once the same span runs into the line section");
    assert.deepEqual([body.dim, body.fill], [0.35, dimColour(pal)], "the dim is drawn in the near-neutral dim colour");
    assert.equal(flash.dim, 0.15);
  } finally {
    page.close();
    rmSync(work, { recursive: true, force: true });
  }
});
