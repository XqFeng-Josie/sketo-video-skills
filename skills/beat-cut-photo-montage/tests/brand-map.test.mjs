import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome } from "../scripts/chrome.mjs";
import { loadBrand, logoFor, readBrand, withBrand } from "../scripts/brand.mjs";
import { BRAND_SUPPORT, fromBrand } from "../scripts/brand-map.mjs";
import { contrast, parseHex } from "../scripts/sketo-lint/color.mjs";
import { PALETTES, ROLES } from "../scripts/palettes.mjs";
import { DEFAULTS, validate } from "../scripts/spec.mjs";
import { STYLES } from "../scripts/styles.mjs";
import { clearLogo, logoBox, logoBoxes, PLATFORM } from "../scripts/render.mjs";
import { stageFor, FORMATS, SHAPES } from "../scripts/geometry.mjs";

const FIX = join(import.meta.dirname, "..", "..", "_shared", "test", "fixtures", "brands");
const BUILD = join(import.meta.dirname, "..", "scripts", "build.mjs");
const SKILL = { paper: PALETTES.chalk.ground, lightOnly: false };
const load = (name) => loadBrand({ flag: join(FIX, name, "brand.json"), skill: SKILL, log: () => {} });
const spec = (extra) => ({ ...DEFAULTS, shots: [{ motif: "moon" }], ...extra });

const has = (cmd) => spawnSync(cmd, ["-version"], { stdio: "ignore" }).status === 0;
const skip = !findChrome() ? "Chrome not found" : !has("ffmpeg") ? "ffmpeg not found" : false;

test("the skill supports brand fully", () => assert.equal(BRAND_SUPPORT, "full"));

for (const name of ["larkfield", "saas-blue", "acid-lime"]) {
  test(`${name}: fromBrand gives a valid spec with ink readable on the ground`, async () => {
    const b = await load(name);
    const m = fromBrand(b);
    assert.deepEqual(Object.keys(m.palette).sort(), [...ROLES].sort());
    const { errors } = validate(spec(m));
    assert.deepEqual(errors, []);
    assert.ok(contrast(m.palette.ink, m.palette.ground) >= 4.5, `ink ${m.palette.ink} on ${m.palette.ground}`);
    assert.equal(m.palette.ground, b.roles.ground);
    assert.equal(m.palette.accent, b.roles.accent);
    if (m.logo) assert.ok(existsSync(m.logo));
  });
}

test("a font with a file and a known licence is passed on; unknown licence or no file keeps the palette serif", async () => {
  assert.equal((await load("acid-lime")).fonts.display.usable, false);
  assert.equal(fromBrand(await load("acid-lime")).font, undefined);
  assert.equal(fromBrand(await load("larkfield")).font, undefined);
  const raw = JSON.parse(readFileSync(join(FIX, "acid-lime", "brand.json"), "utf8"));
  raw.fonts.display.licence = "OFL-1.1";
  const { brand } = readBrand(raw, join(FIX, "acid-lime"), SKILL);
  const m = fromBrand(brand);
  assert.deepEqual(m.font, { family: "Volt Sans", file: join(FIX, "acid-lime", "fonts", "Placeholder.ttf") });
  assert.deepEqual(validate(spec(m)).errors, []);
});

test("mid is the brand's second accent when there is one, else the accent halfway to the ground", async () => {
  const b = await load("saas-blue");
  const m = fromBrand(b).palette;
  assert.equal(m.mid, b.roles.accent2 ?? m.mid);
  if (!b.roles.accent2) assert.notEqual(m.mid, m.accent);
});

test("a palette the user typed wins over the brand, the logo still comes from it", async () => {
  const b = await load("larkfield");
  const merged = withBrand({ palette: "sage" }, fromBrand(b));
  assert.equal(merged.palette, "sage");
  assert.equal(merged.logo, logoFor(b, {}).file);
});

test("onDark picks the white logo when the ground is dark", async () => {
  const b = await load("larkfield");
  assert.match(logoFor(b, { onDark: true }).file, /primary-white\.svg$/);
});

test("an exact colour policy that cannot reach 4.5 stops the build with exit 1 and the brand's message", () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-brand-exact-"));
  try {
    writeFileSync(join(dir, "montage.json"), JSON.stringify({ formats: ["16:9"], shots: [{ motif: "moon" }] }));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json"), "--brand", join(FIX, "bad", "exact-fails.json")], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /colourPolicy is "exact"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a brand film uses the brand ground above the line and puts the logo on the end shot only", { skip, timeout: 240_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-brand-test-"));
  try {
    cpSync(join(FIX, "larkfield"), join(dir, "brand"), { recursive: true });
    writeFileSync(join(dir, "montage.json"), JSON.stringify({ topic: "Brand film", formats: ["16:9"], length: 6, audio: { bed: "pulse" }, words: ["Fresh", "daily."], endLine: "Larkfield Bakehouse", shots: [{ motif: "moon" }] }));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json"), "--brand", join(dir, "brand", "brand.json")], { encoding: "utf8" });
    assert.match(r.stdout, /brand: Larkfield/);
    const out = join(dir, "out");
    const mp4 = join(out, "brand-film-16x9.mp4");
    assert.ok(existsSync(mp4), r.stdout + r.stderr);
    const resolved = JSON.parse(readFileSync(join(out, "montage.resolved.json"), "utf8"));
    assert.equal(resolved.palette.ground.toUpperCase(), "#F3EBDD");

    // Mean colour of a 16 x 16 patch at (x, y) of the frame at t seconds.
    const patch = (t, x, y) => {
      const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", mp4, "-frames:v", "1", "-vf", `crop=16:16:${x}:${y}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
      const m = [0, 0, 0];
      for (let i = 0; i < raw.length; i += 3) for (let c = 0; c < 3; c++) m[c] += raw[i + c] / (raw.length / 3);
      return m;
    };
    const near = (a, b, tol) => a.every((v, i) => Math.abs(v - b[i]) <= tol);
    const ground = parseHex("#F3EBDD");
    assert.ok(near(patch(0.5, 16, 16), ground, 10), "ground colour above the line, first shot");
    const end = resolved.plan.totalFrames / 30 - 0.2;
    assert.ok(near(patch(end, 16, 16), ground, 10), "ground colour above the line, end shot");
    // Logo box: centred, top safe edge (y 54), height 65 px, so its centre column is ink on the end shot only.
    const column = (t) => {
      const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", String(t), "-i", mp4, "-frames:v", "1", "-vf", "crop=240:60:840:56", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
      let dark = 0;
      for (let i = 0; i < raw.length; i += 3) if (raw[i] + raw[i + 1] + raw[i + 2] < 3 * 160) dark++;
      return dark;
    };
    assert.equal(column(0.5) < 20, true, "no logo on the first shot");
    assert.ok(column(end) > 150, "the logo is drawn on the end shot");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// ---- build-level: who wins, and what a brand may not break (--preview, one still per shot)
const baseSpec = { topic: "Pre", formats: ["16:9"], length: 10, audio: { bed: "pulse" }, words: ["Fresh", "daily."], endLine: "Larkfield Bakehouse", shots: [{ motif: "moon" }] };
function preview(spec, args = [], { brand = true } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-brand-build-"));
  try {
    if (brand) cpSync(join(FIX, "larkfield"), join(dir, "brand"), { recursive: true });
    writeFileSync(join(dir, "montage.json"), JSON.stringify(spec));
    const r = spawnSync(process.execPath, [BUILD, join(dir, "montage.json"), "--preview", ...args], { encoding: "utf8" });
    const file = join(dir, "out", "montage.resolved.json");
    return { r, resolved: existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : null, out: existsSync(join(dir, "out")) ? readdirSync(join(dir, "out")) : [] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("build: the brand fills the palette; a palette typed in montage.json wins", { skip, timeout: 120_000 }, () => {
  const a = preview(baseSpec);
  assert.match(a.r.stdout, /brand: Larkfield/);
  assert.equal(a.resolved.palette.ground.toUpperCase(), "#F3EBDD");
  const b = preview({ ...baseSpec, palette: "harbour" });
  assert.match(b.r.stdout, /brand: Larkfield/);
  assert.equal(b.resolved.palette.ground, PALETTES.harbour.ground);
});

test("build: --format overrides montage.json formats with a brand active", { skip, timeout: 120_000 }, () => {
  const x = preview({ ...baseSpec, formats: ["16:9", "9:16"] }, ["--format", "9:16"]);
  assert.match(x.r.stdout, /brand: Larkfield/);
  assert.deepEqual(x.resolved.formats, ["9:16"]);
  assert.deepEqual(x.out.filter((f) => f.endsWith("-sheet.jpg")), ["pre-9x16-sheet.jpg"]);
});

test('build: "brand": false turns a brand.json beside the spec off, the default palette stays', { skip, timeout: 120_000 }, () => {
  const x = preview({ ...baseSpec, brand: false });
  assert.doesNotMatch(x.r.stdout, /brand:/);
  assert.deepEqual(x.resolved.palette, { ...PALETTES.chalk });
  assert.equal(x.resolved.font, "Instrument Serif");
});

test("build: a hand-typed font file that is missing stops before rendering, naming the file", { skip, timeout: 120_000 }, () => {
  const x = preview({ ...baseSpec, font: { family: "Zed", file: "fonts/zed.woff2" } }, [], { brand: false });
  assert.equal(x.r.status, 1);
  assert.match(x.r.stderr, /fonts\/zed\.woff2 not found/);
  assert.deepEqual(x.out, []);
});

test("build: a brand font that cannot be used is named in one warning line", { skip, timeout: 120_000 }, () => {
  const x = preview({ ...baseSpec });
  assert.equal(x.r.stderr.split("\n").filter((l) => /brand font Fraunces is not used/.test(l)).length, 1);
});

test("the logo keeps off the words: in a porthole frame with an endLine it is placed clear of every end text in each format, or left off and warned", { skip, timeout: 120_000 }, () => {
  const x = preview({ ...baseSpec, frame: "porthole", formats: ["16:9", "9:16", "4:5"] });
  assert.equal(x.r.status, 0, x.r.stderr);
  assert.ok(x.resolved.outputs["9:16"].logo, "9:16 has room for the logo above the end text");
  for (const format of ["16:9", "9:16", "4:5"]) {
    const l = x.resolved.outputs[format].logo;
    const H = FORMATS[format][1];
    const warned = x.resolved.warnings.filter((w) => w.startsWith(`${format}: the logo is left off`));
    if (!l) { assert.equal(warned.length, 1, format); continue; }
    assert.equal(warned.length, 0, format);
    for (const t of x.resolved.texts.filter((t) => t.section === "end")) {
      const r = t.placed[format].rect;
      const apart = l.x >= r.x1 + 0.01 * H || l.x + l.w <= r.x0 - 0.01 * H || l.y >= r.y1 + 0.01 * H || l.y + l.h <= r.y0 - 0.01 * H;
      assert.ok(apart, `${format}: logo ${JSON.stringify(l)} touches "${t.text}" ${JSON.stringify(r)}`);
    }
  }
});

test("clearLogo takes the first box clear of the words by 1% of H, else none", () => {
  const big = { x: 800, y: 54, w: 320, h: 65 }, small = { x: 853, y: 54, w: 214, h: 43 };
  assert.equal(clearLogo([big, small], [{ x0: 700, y0: 200, x1: 1200, y1: 400 }], 1080), big);
  assert.equal(clearLogo([big, small], [{ x0: 700, y0: 115, x1: 1200, y1: 400 }], 1080), small);
  assert.equal(clearLogo([big, small], [{ x0: 700, y0: 60, x1: 1200, y1: 400 }], 1080), null);
});

test("logoBox never leaves the frame and shrinks with its share", () => {
  const st = stageFor("9:16", "porthole");
  const big = logoBox(st, { aspect: 3.75, share: 0.06 }), small = logoBox(st, { aspect: 3.75, share: 0.04 });
  assert.ok(small.h < big.h);
  for (const b of [big, small]) assert.ok(b.x >= 0 && b.x + b.w <= st.W && b.y === st.safe.y0);
});

test("the end-shot logo starts below the lint platform's top inset in every format (9:16: Reels keeps the top 14% clear)", () => {
  const P = JSON.parse(readFileSync(join(import.meta.dirname, "..", "scripts", "sketo-lint", "platforms.json"), "utf8"));
  for (const format of Object.keys(FORMATS)) {
    const name = P.aliases[PLATFORM[format]] ?? PLATFORM[format];
    const top = P.profiles[name].insets.top;
    for (const shape of SHAPES) {
      const st = stageFor(format, shape);
      for (const b of logoBoxes(st, format, { aspect: 2, minPx: 64 })) {
        assert.ok(b.y >= top * st.H, `${format} ${shape}: logo top ${b.y} px is inside the top ${top * 100}% (${top * st.H} px)`);
        assert.ok(b.x >= 0 && b.x + b.w <= st.W);
      }
    }
  }
});

// ---- the logo over a picture (a `full` end): judged like large text on its dominant colour
const DARK = ["0x5a1010", "0x103a10", "0x10105a", "0x4a3a08", "0x084a4a", "0x3a083a"]; // dark, but far enough apart that every cut shows
function logoFilm(dir, { onDark = true } = {}) {
  cpSync(join(FIX, "larkfield"), join(dir, "brand"), { recursive: true });
  if (!onDark) {
    const b = JSON.parse(readFileSync(join(dir, "brand", "brand.json"), "utf8"));
    delete b.logo.onDark;
    writeFileSync(join(dir, "brand", "brand.json"), JSON.stringify(b));
  }
  const shots = DARK.map((c, k) => {
    execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `color=c=${c}:s=2000x1200`, "-frames:v", "1", join(dir, `p${k}.png`)]);
    return { photo: `p${k}.png` };
  });
  // poster: word / split / full / full, so the end shot is a dark photo under the logo; chalk keeps the paper light
  writeFileSync(join(dir, "montage.json"), JSON.stringify({ topic: "Logo film", style: "poster", palette: "chalk", formats: ["16:9"], length: 10, audio: { bed: "pulse" }, words: ["Fresh", "daily."], endLine: "Larkfield Bakehouse", shots }));
  return join(dir, "montage.json");
}
const logoToneOf = (dir) => JSON.parse(readFileSync(join(dir, "out", "montage.resolved.json"), "utf8")).tones["16:9"].find((t) => t.role === "logo");

test("over a dark end picture the brand's on-dark logo is chosen; with no on-dark version it gets a ground plate", { skip, timeout: 240_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-logo-variant-"));
  try {
    const r = spawnSync(process.execPath, [BUILD, logoFilm(dir), "--brand", join(dir, "brand", "brand.json"), "--preview"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const t = logoToneOf(dir);
    assert.ok(t, "the logo's decision is recorded with the tones");
    assert.equal(t.judged, true);
    assert.match(t.file, /primary-white\.svg$/, JSON.stringify(t));
    assert.equal(t.plate, false);
    assert.ok(t.ok && t.ratio >= 3, JSON.stringify(t));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  const dir2 = mkdtempSync(join(tmpdir(), "bcpm-logo-plate-"));
  try {
    const r = spawnSync(process.execPath, [BUILD, logoFilm(dir2, { onDark: false }), "--brand", join(dir2, "brand", "brand.json"), "--preview"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const t = logoToneOf(dir2);
    assert.match(t.file, /primary\.svg$/);
    assert.equal(t.plate, true, JSON.stringify(t));
    assert.equal(t.shape, STYLES.poster.plate === "none" ? "bar" : STYLES.poster.plate);
    assert.ok(t.ok && t.ratio >= 3, JSON.stringify(t));
  } finally {
    rmSync(dir2, { recursive: true, force: true });
  }
});

test("9:16: a logo plate pads inward, staying below the top 14% that Reels keeps clear", { skip, timeout: 240_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-logo-plate-916-"));
  try {
    const r = spawnSync(process.execPath, [BUILD, logoFilm(dir, { onDark: false }), "--brand", join(dir, "brand", "brand.json"), "--preview", "--format", "9:16"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const res = JSON.parse(readFileSync(join(dir, "out", "montage.resolved.json"), "utf8"));
    const t = res.tones["9:16"].find((x) => x.role === "logo");
    assert.equal(t.plate, true, JSON.stringify(t));
    const l = res.outputs["9:16"].logo, py = Math.max(12, Math.round(0.12 * l.h));
    assert.ok(l.y - py >= Math.ceil(0.14 * 1920), `the plate's top ${l.y - py} px is below the top band (${Math.ceil(0.14 * 1920)} px)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("a rendered film with the logo on a plate over the end picture passes the read-back check and the lint (exit 0)", { skip, timeout: 400_000 }, () => {
  const dir = mkdtempSync(join(tmpdir(), "bcpm-logo-film-"));
  try {
    const r = spawnSync(process.execPath, [BUILD, logoFilm(dir, { onDark: false }), "--brand", join(dir, "brand", "brand.json")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.doesNotMatch(r.stderr, /logo-contrast/);
    const t = logoToneOf(dir);
    assert.equal(t.plate, true);
    // the plate is drawn: the logo's box on the end frame is mostly the paper, not the dark photo
    const res = JSON.parse(readFileSync(join(dir, "out", "montage.resolved.json"), "utf8"));
    const l = res.outputs["16:9"].logo, end = res.plan.totalFrames / 30 - 0.2;
    const raw = execFileSync("ffmpeg", ["-v", "error", "-ss", String(end), "-i", join(dir, "out", "logo-film-16x9.mp4"), "-frames:v", "1", "-vf", `crop=${l.w}:6:${l.x}:${l.y - 6}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
    let light = 0;
    for (let i = 0; i < raw.length; i += 3) if (raw[i] + raw[i + 1] + raw[i + 2] > 3 * 180) light++;
    assert.ok(light > 0.8 * (raw.length / 3), `the plate shows above the logo (${light} of ${raw.length / 3} px light)`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
