import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { stageFor } from "../scripts/geometry.mjs";
import { PALETTES } from "../scripts/palettes.mjs";
import { blank, fillRect, encodePng, imageSize } from "../scripts/sketo-lint/png.mjs";
import { focusPoint, placeIn, pictureChecks, topBandCrop, prepPhoto, readRgba, pickClipIn, extractClip, tileGrid, tileGridFilter, coverBox, regionBox } from "../scripts/pictures.mjs";

const has = (cmd, args) => spawnSync(cmd, args, { stdio: "ignore" }).status === 0;
const ffmpeg = has("ffmpeg", ["-version"]);
const tmp = () => mkdtempSync(join(tmpdir(), "pic-"));

test("focus finds the busy corner", () => {
  const img = blank(400, 300, [128, 128, 128]);
  for (let y = 150; y < 300; y += 10) for (let x = 200; x < 400; x += 10) {
    if (((x / 10 + y / 10) & 1) === 0) fillRect(img, x, y, 10, 10, [0, 0, 0]);
  }
  const [fx, fy] = focusPoint(img, 400, 300);
  assert.ok(fx > 0.55 && fy > 0.55, `got ${fx}, ${fy}`);
});

test("a flat image focuses on the centre", () => {
  assert.deepEqual(focusPoint(blank(64, 64, [90, 90, 90]), 64, 64), [0.5, 0.5]);
});

test("portrait photo in 16:9 covers without stretch", () => {
  const s = stageFor("16:9", "arc");
  const p = placeIn(s, 1080, 1920, { focus: [0.5, 0.3] });
  assert.ok(p.scale * 1080 >= s.W - 1e-9);
  assert.ok(p.scale * 1920 >= s.H - s.crestY);
  assert.ok(Math.abs(p.upscale - 1920 / 1080) < 0.01);
  assert.ok(p.x <= 0 && p.x + 1080 * p.scale >= s.W - 1e-9);
  assert.ok(p.y <= s.crestY && p.y + 1920 * p.scale >= s.H - 1e-9);
});

test("porthole covers the circle's box", () => {
  const s = stageFor("16:9", "porthole");
  const p = placeIn(s, 4000, 3000, { focus: [0.9, 0.9] });
  assert.ok(p.x <= s.cx - s.R + 1e-9 && p.x + 4000 * p.scale >= s.cx + s.R - 1e-9);
  assert.ok(p.y <= s.crestY + 1e-9 && p.y + 3000 * p.scale >= s.crestY + 2 * s.R - 1e-9);
});

test("a 600 px image fails at 2.5x and the error names the file", () => {
  const s = stageFor("16:9", "arc");
  const p = placeIn(s, 600, 400, { file: "tiny.jpg" });
  const { errors } = pictureChecks(s, PALETTES.chalk, p, null);
  assert.equal(errors.length, 1);
  assert.match(errors[0].message, /tiny\.jpg/);
});

test("upscale between 1.5 and 2.5 only warns; a big photo is clean", () => {
  const s = stageFor("16:9", "arc");
  const mid = pictureChecks(s, PALETTES.chalk, placeIn(s, 1000, 600, { file: "m.jpg" }), null);
  assert.equal(mid.errors.length, 0);
  assert.equal(mid.warnings.length, 1);
  const big = pictureChecks(s, PALETTES.chalk, placeIn(s, 4000, 3000), null);
  assert.deepEqual(big, { warnings: [], errors: [] });
});

test("white photo on chalk warns about the arc", () => {
  const s = stageFor("16:9", "arc");
  const p = placeIn(s, 4000, 3000, { file: "snow.jpg" });
  const band = blank(64, 8, [250, 250, 250]);
  const { warnings } = pictureChecks(s, PALETTES.chalk, p, band);
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].edge, "rule");
  const dark = pictureChecks(s, PALETTES.chalk, p, blank(64, 8, [40, 50, 60]));
  assert.equal(dark.warnings.length, 0);
});

test("topBandCrop stays inside the source image", () => {
  for (const shape of ["arc", "porthole", "horizon"]) {
    const s = stageFor("16:9", shape);
    const p = placeIn(s, 3000, 2000, { focus: [0.5, 0.2] });
    const c = topBandCrop(s, p);
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 3000 && c.y + c.h <= 2000, shape);
    assert.ok(c.w > 0 && c.h > 0);
  }
});

test("prepPhoto converts a PNG and readRgba reads a crop", { skip: !ffmpeg }, async () => {
  const d = tmp();
  const img = blank(200, 100, [10, 200, 30]);
  fillRect(img, 100, 0, 100, 100, [200, 10, 10]);
  writeFileSync(join(d, "a.png"), encodePng(img));
  const out = await prepPhoto(join(d, "a.png"), join(d, "out"));
  assert.equal(out.w, 200);
  assert.equal(out.h, 100);
  const px = await readRgba(out.path, { w: 4, h: 4, crop: { x: 100, y: 0, w: 100, h: 100 } });
  assert.equal(px.data[0], 200);
});

test("an unreadable photo is a MontageError naming the file", async () => {
  const d = tmp();
  writeFileSync(join(d, "bad.jpg"), "not an image");
  await assert.rejects(() => prepPhoto(join(d, "bad.jpg"), join(d, "o")), (e) => e.name === "MontageError" && e.message.includes("bad.jpg") && e.code === 1);
  await assert.rejects(() => prepPhoto(join(d, "x.gif"), join(d, "o")), /x\.gif/);
});

const hasSips = process.platform === "darwin" && has("sips", ["--help"]);
test("HEIC converts", { skip: !(ffmpeg && hasSips) && "needs sips (macOS) to build a HEIC fixture" }, async (t) => {
  const d = tmp();
  writeFileSync(join(d, "a.png"), encodePng(blank(64, 48, [90, 120, 200])));
  const r = spawnSync("sips", ["-s", "format", "heic", join(d, "a.png"), "--out", join(d, "a.heic")]);
  if (r.status !== 0) return t.skip("sips could not write a HEIC fixture");
  const out = await prepPhoto(join(d, "a.heic"), join(d, "o"));
  assert.equal(out.w, 64);
  assert.equal(out.h, 48);
});

// Phone HEICs are grids of 512 px tiles; ffmpeg 7 alone decodes only the first tile. A 2400x4267
// portrait (red top quarter, blue below) must come out whole (scaled to 3840 tall) and upright,
// through sips and through the ffmpeg tile stitch used where there is no sips.
test("a large tiled HEIC converts whole and upright, with sips and with the ffmpeg stitch", { skip: !(ffmpeg && hasSips) && "needs sips (macOS) to build a HEIC fixture", timeout: 60_000 }, async (t) => {
  const d = tmp();
  const img = blank(2400, 4267, [20, 20, 200]);
  fillRect(img, 0, 0, 2400, 1000, [200, 20, 20]);
  writeFileSync(join(d, "big.png"), encodePng(img));
  const r = spawnSync("sips", ["-s", "format", "heic", join(d, "big.png"), "--out", join(d, "big.heic")]);
  if (r.status !== 0) return t.skip("sips could not write a HEIC fixture");
  const grid = await tileGrid(join(d, "big.heic"));
  assert.ok(grid && grid.tiles.length > 1, "the fixture is a tile grid");
  for (const useSips of [true, false]) {
    const out = await prepPhoto(join(d, "big.heic"), join(d, `o-${useSips}`), { useSips });
    assert.equal(out.h, 3840, `useSips ${useSips}: height`);
    assert.ok(Math.abs(out.w - 2160) <= 1, `useSips ${useSips}: width ${out.w}`);
    const top = await readRgba(out.path, { w: 1, h: 1, crop: { x: 0, y: 0, w: out.w, h: 600 } });
    const bottom = await readRgba(out.path, { w: 1, h: 1, crop: { x: 0, y: 3000, w: out.w, h: 600 } });
    assert.ok(top.data[0] > 150 && top.data[2] < 80, `useSips ${useSips}: top is red`);
    assert.ok(bottom.data[2] > 150 && bottom.data[0] < 80, `useSips ${useSips}: bottom is blue`);
  }
});

test("tileGridFilter stitches, crops and turns a tile grid", () => {
  const grid = { tiles: [{ stream: 0, x: 0, y: 0 }, { stream: 1, x: 512, y: 0 }], width: 1000, height: 400, x: 0, y: 0, rotation: 0 };
  assert.equal(tileGridFilter(grid), "[0:0][0:1]xstack=inputs=2:layout=0_0|512_0,format=rgb24,crop=1000:400:0:0");
  assert.match(tileGridFilter({ ...grid, rotation: -90 }), /,transpose=1$/);
  assert.match(tileGridFilter({ ...grid, rotation: 90 }), /,transpose=2$/);
  assert.match(tileGridFilter({ ...grid, rotation: 180 }), /,hflip,vflip$/);
});

// A minimal EXIF APP1 segment with Orientation = o, spliced after the JPEG's SOI.
function withOrientation(jpeg, o) {
  const tiff = Buffer.from([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 1, 0, 0x12, 1, 3, 0, 1, 0, 0, 0, o, 0, 0, 0, 0, 0, 0, 0]);
  const body = Buffer.concat([Buffer.from("Exif\0\0"), tiff]);
  const seg = Buffer.concat([Buffer.from([0xff, 0xe1, (body.length + 2) >> 8, (body.length + 2) & 255]), body]);
  return Buffer.concat([jpeg.subarray(0, 2), seg, jpeg.subarray(2)]);
}

test("a portrait phone photo (EXIF orientation 6) comes out upright", { skip: !ffmpeg && "needs ffmpeg" }, async () => {
  const d = tmp();
  // landscape 200x100: left half red, right half blue; orientation 6 = rotate 90 clockwise, so red ends up on top
  const img = blank(200, 100, [200, 20, 20]);
  fillRect(img, 100, 0, 100, 100, [20, 20, 200]);
  writeFileSync(join(d, "a.png"), encodePng(img));
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-i", join(d, "a.png"), "-q:v", "1", "-pix_fmt", "yuvj444p", join(d, "a.jpg")]).status, 0);
  writeFileSync(join(d, "p.jpg"), withOrientation(readFileSync(join(d, "a.jpg")), 6));
  const out = await prepPhoto(join(d, "p.jpg"), join(d, "o"));
  assert.equal(out.w, 100);
  assert.equal(out.h, 200);
  const top = await readRgba(out.path, { w: 1, h: 1, crop: { x: 0, y: 0, w: 100, h: 50 } });
  const bottom = await readRgba(out.path, { w: 1, h: 1, crop: { x: 0, y: 150, w: 100, h: 50 } });
  assert.ok(top.data[0] > 150 && top.data[2] < 80, "top is red");
  assert.ok(bottom.data[2] > 150 && bottom.data[0] < 80, "bottom is blue");
  // orientation 1 leaves it landscape
  writeFileSync(join(d, "l.jpg"), withOrientation(readFileSync(join(d, "a.jpg")), 1));
  assert.equal((await prepPhoto(join(d, "l.jpg"), join(d, "o"))).w, 200);
});

test("extractClip ignores frames left in a reused directory", { skip: !ffmpeg && "needs ffmpeg" }, async () => {
  const d = tmp();
  const clip = join(d, "c.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=160x90:r=30:d=2", "-pix_fmt", "yuv420p", clip]).status, 0);
  const a = await extractClip(clip, 0, 2, 30, join(d, "f"));
  assert.equal(a.short, false);
  const b = await extractClip(clip, 1.5, 2, 30, join(d, "f"));
  assert.equal(b.short, true);
  assert.equal(readdirSync(join(d, "f")).length, 60);
});

test("coverBox is the widest and tallest picture region of the formats, times zoom and the 4% push-in", () => {
  const a = regionBox(stageFor("16:9", "arc")), p = regionBox(stageFor("9:16", "arc"));
  assert.deepEqual(coverBox(["16:9"], "arc"), { w: Math.ceil(a.w * 1.04), h: Math.ceil(a.h * 1.04) });
  assert.deepEqual(coverBox(["16:9", "9:16"], "arc", 1.5), { w: Math.ceil(Math.max(a.w, p.w) * 1.56), h: Math.ceil(Math.max(a.h, p.h) * 1.56) });
});

// A 4K clip used to come out as full-size PNGs (~10 MB a frame). Now: JPEGs just large enough to cover.
test("clip frames are JPEGs scaled to the cover the formats need, never enlarged", { skip: !ffmpeg && "needs ffmpeg", timeout: 60_000 }, async () => {
  const d = tmp();
  const clip = join(d, "4k.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=3840x2160:r=30:d=0.2", "-pix_fmt", "yuv420p", clip]).status, 0);
  const cover = coverBox(["16:9", "9:16"], "arc");
  const { frames } = await extractClip(clip, 0, 0.2, 30, join(d, "f"), { cover });
  assert.equal(frames.length, 6);
  for (const f of frames) assert.match(f, /\.jpg$/);
  const buf = readFileSync(frames[0]);
  assert.equal(buf[0], 0xff, "JPEG");
  assert.equal(buf[1], 0xd8, "JPEG");
  const size = imageSize(buf);
  const scale = Math.max(cover.w / 3840, cover.h / 2160);
  assert.ok(size.width <= Math.ceil(3840 * scale) + 1 && size.height <= Math.ceil(2160 * scale) + 1, `${size.width}x${size.height} no larger than needed`);
  assert.ok(size.width >= cover.w - 1 && size.height >= cover.h - 1, `${size.width}x${size.height} covers ${cover.w}x${cover.h}`);
  assert.ok(size.width < 3840, "scaled down");
  // A small clip is never enlarged.
  const small = join(d, "s.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=640x360:r=30:d=0.2", "-pix_fmt", "yuv420p", small]).status, 0);
  const s2 = imageSize(readFileSync((await extractClip(small, 0, 0.2, 30, join(d, "g"), { cover })).frames[0]));
  assert.deepEqual([s2.width, s2.height], [640, 360]);
});

test("short clip holds its last frame", { skip: !ffmpeg }, async () => {
  const d = tmp();
  const clip = join(d, "c.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc=s=160x90:r=30:d=1", "-pix_fmt", "yuv420p", clip]).status, 0);
  const r = await extractClip(clip, 0, 2, 30, join(d, "f"));
  assert.equal(r.frames.length, 60);
  assert.equal(r.short, true);
  assert.ok(Math.abs(r.have - 1) <= 1 / 30, `a 1 s clip has ${r.have} s`);
  assert.equal(readdirSync(join(d, "f")).length, 60);
  const ok = await extractClip(clip, 0, 0.5, 30, join(d, "g"));
  assert.equal(ok.frames.length, 15);
  assert.equal(ok.short, false);
});

test("pickClipIn skips a still clip (0) and a clip that never qualifies", { skip: !ffmpeg && "needs ffmpeg" }, async () => {
  const d = tmp();
  const still = join(d, "s.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "color=c=gray:s=160x90:r=30:d=3", "-pix_fmt", "yuv420p", still]).status, 0);
  assert.equal(await pickClipIn(still, 1), 0);
  // testsrc moves a lot per frame, so the mean difference is far above 0.08: nothing qualifies
  const wild = join(d, "w.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-f", "lavfi", "-i", "testsrc2=s=160x90:r=30:d=3", "-vf", "noise=alls=80:allf=t", "-pix_fmt", "yuv420p", wild]).status, 0);
  assert.equal(await pickClipIn(wild, 1), 0);
});

test("pickClipIn picks the window with motion in the 0.01-0.08 band", { skip: !ffmpeg && "needs ffmpeg" }, async () => {
  const d = tmp();
  // 2 s still, then 3 s of slow drift (small mean difference), then 2 s still
  const f = (name, src, vf) => assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", src, ...(vf ? ["-vf", vf] : []), "-pix_fmt", "yuv420p", join(d, name)]).status, 0);
  f("a.mp4", "color=c=gray:s=160x90:r=30:d=2");
  // A slowly moving sine wave (geq is deterministic; lavfi gradients is random even with a seed, which
  // made this test flaky). Its frame difference sits near the band's 0.03 target; the pick is 3.0 s.
  f("b.mp4", "color=c=gray:s=160x90:r=30:d=3,geq=lum='128+60*sin(X/9+T*0.6)':cb=128:cr=128", null);
  f("c.mp4", "color=c=gray:s=160x90:r=30:d=2");
  writeFileSync(join(d, "list.txt"), "file a.mp4\nfile b.mp4\nfile c.mp4\n");
  const out = join(d, "all.mp4");
  assert.equal(spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-i", join(d, "list.txt"), "-c", "copy", out]).status, 0);
  const t = await pickClipIn(out, 1);
  // the first 2 s are still (mean 0, below the band) and so are the last 2 s: the pick must sit inside the drifting section
  assert.ok(t >= 1.75 && t <= 4.25, `picked ${t}`);
});
