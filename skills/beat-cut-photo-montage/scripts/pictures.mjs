// Pictures for the montage: photos and clips in, a placement under the shared line out.
// Pixels from user files come through ffmpeg (never decoded in JS at full size).
import { spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { imageSize } from "./sketo-lint/png.mjs";
import { hexToOklch, pixelOklch } from "./sketo-lint/color.mjs";
import { grayThumbs } from "./sketo-lint/media.mjs";
import { MontageError } from "./spec.mjs";
import { stageFor } from "./geometry.mjs";

export const PHOTO_EXT = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff"];
export const CLIP_EXT = [".mp4", ".mov", ".m4v", ".webm"];
const MAX_SIDE = 3840;
const UPSCALE_WARN = 1.5;
const UPSCALE_ERROR = 2.5;
const EDGE_MIN_DL = 8;
const BAND_FRACTION = 0.04;

function run(cmd, args) {
  return new Promise((resolve) => {
    let p;
    try { p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { resolve({ code: -1, stdout: Buffer.alloc(0), stderr: String(e.message) }); return; }
    const out = [], err = [];
    p.stdout.on("data", (d) => out.push(d));
    p.stderr.on("data", (d) => err.push(d));
    p.on("error", (e) => resolve({ code: -1, stdout: Buffer.alloc(0), stderr: e.code === "ENOENT" ? `${cmd} was not found on PATH` : String(e.message) }));
    p.on("close", (code) => resolve({ code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString("utf8") }));
  });
}
const lastLine = (s) => s.trim().split("\n").pop();

/**
 * Convert any supported photo to a PNG no larger than 3840 px on the long side.
 * HEIC/HEIF: phones store them as a grid of 512 px tiles, and ffmpeg 7 decodes only the first tile.
 * On macOS sips converts them (whole image, rotation applied); elsewhere (or when sips fails) the tile
 * grid ffprobe reports is stitched back together with xstack. useSips: tests force the ffmpeg path.
 */
export async function prepPhoto(file, tmpDir, { useSips = process.platform === "darwin" } = {}) {
  if (!existsSync(file)) throw new MontageError(`Cannot read ${file}: no such file. Check the path.`);
  const ext = extname(file).toLowerCase();
  if (!PHOTO_EXT.includes(ext)) throw new MontageError(`${file} is not a supported photo (${ext || "no extension"}). Use JPG, PNG, WebP, HEIC, HEIF or TIFF.`);
  mkdirSync(tmpDir, { recursive: true });
  const out = join(tmpDir, `${basename(file, ext)}-${Math.abs(hash(file))}.png`);
  const vf = `scale=w='min(${MAX_SIDE},iw)':h='min(${MAX_SIDE},ih)':force_original_aspect_ratio=decrease:flags=lanczos`;
  const heif = [".heic", ".heif"].includes(ext);
  // sips -Z also enlarges, so it is only passed for a photo over MAX_SIDE.
  const sips = async () => {
    const g = await run("sips", ["-g", "pixelWidth", "-g", "pixelHeight", file]);
    const dims = [...g.stdout.toString("utf8").matchAll(/pixel(?:Width|Height): (\d+)/g)].map((m) => Number(m[1]));
    const fit = dims.length === 2 && Math.max(...dims) > MAX_SIDE ? ["-Z", String(MAX_SIDE)] : [];
    return run("sips", ["-s", "format", "png", ...fit, file, "--out", out]);
  };
  let r = null, why = "";
  if (heif && useSips) {
    r = await sips();
    if (r.code !== 0) why = `sips: ${lastLine(r.stderr)}`;
  }
  if (!r || r.code !== 0) {
    let pre = [], filter;
    if (heif) {
      const grid = await tileGrid(file);
      filter = grid ? ["-filter_complex", `${tileGridFilter(grid)},${vf}`] : ["-vf", vf];
    } else {
      // JPEG: apply the EXIF orientation ourselves, so the result does not depend on the ffmpeg build.
      const jpeg = [".jpg", ".jpeg"].includes(ext);
      const turn = jpeg ? ORIENT_FILTER[exifOrientation(file)] : null;
      if (jpeg) pre = ["-noautorotate"];
      filter = ["-vf", turn ? `${turn},${vf}` : vf];
    }
    r = await run("ffmpeg", ["-v", "error", "-y", ...pre, "-i", file, "-frames:v", "1", "-update", "1", ...filter, out]);
    why = [why, lastLine(r.stderr)].filter(Boolean).join("; ");
    if (r.code !== 0 && useSips && !heif) {
      r = await sips();
      if (r.code !== 0) why = `${why}; sips: ${lastLine(r.stderr)}`;
    }
  }
  if (r.code !== 0 || !existsSync(out)) throw new MontageError(`Cannot read ${file}: ${why || "unreadable image"}. Try re-saving it as JPG or PNG.`);
  let size;
  try { size = imageSize(readFileSync(out)); } catch { throw new MontageError(`Cannot read ${file}: the converted image is unreadable.`); }
  return { path: out, w: size.width, h: size.height };
}

/** The HEIF tile grid ffprobe reports ({ tiles: [{ stream, x, y }], width, height, x, y, rotation }), or null. */
export async function tileGrid(file) {
  const r = await run("ffprobe", ["-v", "error", "-show_stream_groups", "-of", "json", file]);
  if (r.code !== 0) return null;
  let j;
  try { j = JSON.parse(r.stdout.toString("utf8")); } catch { return null; }
  const g = (j.stream_groups ?? []).find((x) => x.type === "Tile Grid");
  const c = g?.components?.[0];
  if (!c?.subcomponents?.length) return null;
  const rot = (c.side_data_list ?? []).find((s) => s.rotation !== undefined)?.rotation ?? 0;
  return {
    tiles: c.subcomponents.map((t) => ({ stream: t.stream_index, x: t.tile_horizontal_offset, y: t.tile_vertical_offset })),
    width: c.width, height: c.height, x: c.horizontal_offset ?? 0, y: c.vertical_offset ?? 0, rotation: rot,
  };
}

/** filter_complex that stitches a tile grid, crops it to the picture and applies its rotation. */
export function tileGridFilter(grid) {
  const ins = grid.tiles.map((t) => `[0:${t.stream}]`).join("");
  const stack = grid.tiles.length > 1 ? `xstack=inputs=${grid.tiles.length}:layout=${grid.tiles.map((t) => `${t.x}_${t.y}`).join("|")}` : "null";
  // ffprobe's rotation is counter-clockwise degrees (display matrix); turn the pixels to match.
  const turn = { 90: "transpose=2", 180: "hflip,vflip", 270: "transpose=1" }[((Math.round(grid.rotation / 90) * 90) % 360 + 360) % 360];
  return `${ins}${stack},format=rgb24,crop=${grid.width}:${grid.height}:${grid.x}:${grid.y}${turn ? `,${turn}` : ""}`;
}
const ORIENT_FILTER = { 2: "hflip", 3: "hflip,vflip", 4: "vflip", 5: "transpose=0", 6: "transpose=1", 7: "transpose=3", 8: "transpose=2" };

/** EXIF Orientation (1-8) of a JPEG, 1 when absent or unreadable. */
export function exifOrientation(file) {
  try {
    const b = readFileSync(file);
    if (b[0] !== 0xff || b[1] !== 0xd8) return 1;
    let o = 2;
    while (o + 4 < b.length && b[o] === 0xff) {
      const marker = b[o + 1], len = b.readUInt16BE(o + 2);
      if (marker === 0xe1 && b.toString("latin1", o + 4, o + 10) === "Exif\0\0") {
        const t = o + 10, le = b.toString("latin1", t, t + 2) === "II";
        const u16 = (p) => (le ? b.readUInt16LE(p) : b.readUInt16BE(p));
        const u32 = (p) => (le ? b.readUInt32LE(p) : b.readUInt32BE(p));
        const ifd = t + u32(t + 4), n = u16(ifd);
        for (let i = 0; i < n; i++) if (u16(ifd + 2 + i * 12) === 0x0112) { const v = u16(ifd + 2 + i * 12 + 8); return v >= 1 && v <= 8 ? v : 1; }
        return 1;
      }
      if (marker === 0xda) break;
      o += 2 + len;
    }
  } catch { /* fall through */ }
  return 1;
}
function hash(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

/**
 * RGBA pixels of a user image or the first frame of a clip, scaled to w x h.
 * crop = { x, y, w, h } in source pixels, optional.
 */
export async function readRgba(path, { w, h, crop } = {}) {
  const vf = [crop ? `crop=${Math.max(1, Math.round(crop.w))}:${Math.max(1, Math.round(crop.h))}:${Math.round(crop.x)}:${Math.round(crop.y)}` : null, `scale=${w}:${h}:flags=area`].filter(Boolean).join(",");
  const r = await run("ffmpeg", ["-v", "error", "-i", path, "-frames:v", "1", "-vf", vf, "-f", "rawvideo", "-pix_fmt", "rgba", "-"]);
  if (r.code !== 0 || r.stdout.length < w * h * 4) throw new MontageError(`Cannot read ${path}: ${lastLine(r.stderr) || "ffmpeg returned no pixels"}.`);
  return { width: w, height: h, data: new Uint8Array(r.stdout.buffer, r.stdout.byteOffset, w * h * 4) };
}

/** Where the eye goes: Sobel edge energy plus local contrast, blurred, pulled toward the centre. [fx, fy] in 0-1. */
export function focusPoint(rgba, w, h) {
  const data = rgba.data ?? rgba;
  const step = w > 64 ? w / 64 : 1; // downscale to 64 wide by sampling
  const gw = Math.max(3, Math.round(w / step)), gh = Math.max(3, Math.round(h / step));
  const g = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const sx = Math.min(w - 1, Math.floor(x * step)), sy = Math.min(h - 1, Math.floor(y * step));
    const o = (sy * w + sx) * 4;
    g[y * gw + x] = (0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2]) / 255;
  }
  const at = (x, y) => g[Math.min(gh - 1, Math.max(0, y)) * gw + Math.min(gw - 1, Math.max(0, x))];
  const e = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const gx = -at(x - 1, y - 1) - 2 * at(x - 1, y) - at(x - 1, y + 1) + at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1);
    const gy = -at(x - 1, y - 1) - 2 * at(x, y - 1) - at(x + 1, y - 1) + at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1);
    let m = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) m += at(x + i, y + j);
    m /= 9;
    let v = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v += (at(x + i, y + j) - m) ** 2;
    e[y * gw + x] = Math.hypot(gx, gy) + Math.sqrt(v / 9);
  }
  const rad = 3, b = new Float32Array(gw * gh);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    let s = 0, n = 0;
    for (let j = -rad; j <= rad; j++) for (let i = -rad; i <= rad; i++) {
      const xx = x + i, yy = y + j;
      if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
      s += e[yy * gw + xx]; n++;
    }
    b[y * gw + x] = s / n;
  }
  let best = 0, bi = -1;
  const maxD = Math.hypot(0.5, 0.5);
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    const d = Math.hypot((x + 0.5) / gw - 0.5, (y + 0.5) / gh - 0.5) / maxD;
    const s = b[y * gw + x] * (1 - 0.8 * d); // weighted 0.8 toward the centre
    if (s > best) { best = s; bi = y * gw + x; }
  }
  if (bi < 0) return [0.5, 0.5];
  return [((bi % gw) + 0.5) / gw, (Math.floor(bi / gw) + 0.5) / gh];
}

/** The box a picture must cover: under the line (porthole: the circle's box). */
export function regionBox(stage) {
  if (stage.shape === "porthole") return { x: stage.cx - stage.R, y: stage.crestY, w: 2 * stage.R, h: 2 * stage.R };
  return { x: 0, y: stage.crestY, w: stage.W, h: stage.H - stage.crestY };
}

/**
 * Cover the region with a w x h picture. Returns the top-left (x, y) in frame pixels, the
 * scale from source pixels to frame pixels, and upscale (the same number: >1 means enlarging).
 */
export function placeIn(stage, w, h, opts = {}) {
  return placeInBox(regionBox(stage), w, h, { ...opts, target: [stage.cx, stage.crestY + 0.25 * (stage.H - stage.crestY)] });
}

/**
 * Cover `box` ({ x, y, w, h }, frame pixels) with a w x h picture, its focus point as near `target`
 * (default: the box's centre) as the cover allows. Same result shape as placeIn.
 */
export function placeInBox(box, w, h, { focus = [0.5, 0.5], zoom = 1, file, target } = {}) {
  const scale = Math.max(box.w / w, box.h / h) * Math.max(1, zoom);
  const dw = w * scale, dh = h * scale;
  const [tx, ty] = target ?? [box.x + box.w / 2, box.y + box.h / 2];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const x = clamp(tx - focus[0] * dw, box.x + box.w - dw, box.x);
  const y = clamp(ty - focus[1] * dh, box.y + box.h - dh, box.y);
  return { x, y, scale, upscale: scale, w, h, file };
}

/** Source-pixel rectangle of the strip just under the crest (about 4% of H tall, across the edge's span). */
export function topBandCrop(stage, placed) {
  const bandH = BAND_FRACTION * stage.H;
  let x0 = Infinity, x1 = -Infinity;
  const lo = stage.shape === "porthole" ? Math.floor(stage.cx - stage.R) : 0;
  const hi = stage.shape === "porthole" ? Math.ceil(stage.cx + stage.R) : stage.W;
  for (let x = lo; x <= hi; x++) {
    const ey = stage.edgeAt(x);
    if (ey != null && ey <= stage.crestY + bandH) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
  }
  if (!isFinite(x0)) { x0 = 0; x1 = stage.W; }
  const sx = Math.max(0, (x0 - placed.x) / placed.scale), sy = Math.max(0, (stage.crestY - placed.y) / placed.scale);
  const sw = Math.min(placed.w - sx, (x1 - x0) / placed.scale), sh = Math.min(placed.h - sy, bandH / placed.scale);
  return { x: Math.round(sx), y: Math.round(sy), w: Math.max(1, Math.round(sw)), h: Math.max(1, Math.round(sh)) };
}

/** Warnings and errors for a placed picture. rgbaTopBand: the strip from topBandCrop, as RGBA. */
export function pictureChecks(stage, pal, placed, rgbaTopBand) {
  const warnings = [], errors = [];
  const name = placed.file ?? "the picture";
  const up = placed.upscale;
  if (up > UPSCALE_ERROR) errors.push({ code: "upscale", value: up, file: placed.file, message: `${name} is too small: it would be enlarged ${up.toFixed(1)}x to fill the frame (limit ${UPSCALE_ERROR}x). Use a larger photo.` });
  else if (up > UPSCALE_WARN) warnings.push({ code: "upscale", value: up, file: placed.file, message: `${name} is enlarged ${up.toFixed(1)}x and may look soft. A larger photo would be sharper.` });
  if (rgbaTopBand) {
    const d = rgbaTopBand.data, n = d.length / 4;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += pixelOklch(d[i], d[i + 1], d[i + 2])[0];
    const dL = Math.abs((sum / n) * 100 - hexToOklch(pal.ground)[0] * 100);
    if (dL < EDGE_MIN_DL) warnings.push({ code: "edge-blends", value: dL, edge: "rule", file: placed.file, message: `The top of ${name} is nearly the same lightness as the paper (difference ${dL.toFixed(1)}), so the ${stage.shape === "horizon" ? "line" : stage.shape} will not read. Pick a darker crop, a darker palette, or another picture.` });
  }
  return { warnings, errors };
}

/** Start time (s) of the window whose motion is calm but alive: mean frame difference 0.01-0.08, nearest 0.03. */
export async function pickClipIn(file, seconds) {
  const fps = 4;
  let thumbs;
  try { thumbs = await grayThumbs(file, { fps }); } catch (e) { throw new MontageError(`Cannot read ${file}: ${e.message}`); }
  const diffs = [];
  for (let i = 1; i < thumbs.length; i++) {
    let s = 0;
    const a = thumbs[i - 1].px, b = thumbs[i].px;
    for (let k = 0; k < a.length; k++) s += Math.abs(a[k] - b[k]);
    diffs.push(s / a.length / 255);
  }
  const win = Math.max(1, Math.ceil(seconds * fps) - 1);
  let best = 0, bestGap = Infinity;
  for (let s = 0; s + win <= diffs.length; s++) {
    let m = 0;
    for (let k = 0; k < win; k++) m += diffs[s + k];
    m /= win;
    if (m < 0.01 || m > 0.08) continue;
    const gap = Math.abs(m - 0.03);
    if (gap < bestGap - 1e-12) { bestGap = gap; best = s / fps; }
  }
  return best;
}

const PUSH_HEADROOM = 1.04; // the stage pushes in by at most 4% across a shot

/**
 * The box (frame pixels) a clip's frames must cover in every requested format: each format's picture
 * region x zoom x the 4% push-in headroom; the widest and the tallest of them. Covering this box covers
 * each format's own box, since the cover scale is max(w/iw, h/ih).
 * regions: the picture regions ({ w, h }) the clip fills, one per format; default: under the line of `frame`.
 */
export function coverBox(formats, frame, zoom = 1, regions = null) {
  let w = 0, h = 0;
  for (const b of regions ?? formats.map((f) => regionBox(stageFor(f, frame)))) {
    w = Math.max(w, b.w); h = Math.max(h, b.h);
  }
  const k = Math.max(1, zoom) * PUSH_HEADROOM;
  return { w: Math.ceil(w * k), h: Math.ceil(h * k) };
}

/**
 * Frames of a clip as JPEG files in dir, scaled down to just cover `cover` ({ w, h }, from coverBox; never
 * enlarged, at most 3840 px). Full-size PNGs of a 4K clip are ~10 MB each. Runs out: the last frame
 * repeats and short is true. have: the seconds of clip there were from inT.
 */
export async function extractClip(file, inT, seconds, fps, dir, { cover = null } = {}) {
  rmSync(dir, { recursive: true, force: true }); // never mix in frames from an earlier run
  mkdirSync(dir, { recursive: true });
  const want = Math.round(seconds * fps);
  const cap = `min(1,${MAX_SIDE}/max(iw,ih))`; // ffmpeg's min() takes two arguments
  const k = cover ? `min(${cap},max(${cover.w}/iw,${cover.h}/ih))` : cap;
  const vf = `fps=${fps},scale=w='ceil(iw*${k})':h='ceil(ih*${k})':flags=lanczos`;
  const r = await run("ffmpeg", ["-v", "error", "-y", "-ss", String(inT), "-t", String(seconds), "-i", file, "-vf", vf, "-q:v", "2", "-start_number", "0", join(dir, "f%05d.jpg")]);
  const got = readdirSync(dir).filter((f) => /^f\d+\.jpg$/.test(f)).sort();
  if (r.code !== 0 || !got.length) throw new MontageError(`Cannot read ${file}: ${lastLine(r.stderr) || "no frames at that start time"}.`);
  const frames = got.slice(0, want).map((f) => join(dir, f));
  const missing = want - frames.length;
  for (let i = frames.length; i < want; i++) {
    const p = join(dir, `f${String(i).padStart(5, "0")}.jpg`);
    copyFileSync(frames[frames.length - 1], p);
    frames.push(p);
  }
  return { frames, short: missing > 1, have: (want - Math.max(0, missing)) / fps };
}
