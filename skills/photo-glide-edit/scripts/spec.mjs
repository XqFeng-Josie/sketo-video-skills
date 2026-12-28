// glide.json: check it (every problem listed at once) and fill in the defaults.
import { existsSync, readdirSync, statSync } from "node:fs";
import { resolve, extname, basename, join } from "node:path";
import { FORMATS } from "./plan.mjs";
import { LOOKS, VARIANTS, KNOBS } from "./looks.mjs";

export const PHOTO_EXT = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".tif", ".tiff"];
export const AUDIO_EXT = [".mp3", ".wav", ".m4a", ".aac", ".flac", ".ogg", ".aiff", ".aif", ".opus"];
export const MIN_PHOTOS = 8, MAX_PHOTOS = 60;
export const isCJK = (s) => /[぀-ヿ㐀-鿿豈-﫿＀-￯]/.test(s);
const isHex = (v) => typeof v === "string" && /^#[0-9a-fA-F]{6}$/.test(v);
const inUnit = (p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === "number" && v >= 0 && v <= 1);

/** The photos a spec names: a folder (sorted by file name) or a list of files. */
export function listPhotos(photos, baseDir) {
  if (typeof photos === "string") {
    const dir = resolve(baseDir, photos);
    if (!existsSync(dir) || !statSync(dir).isDirectory()) return { error: `photos: folder not found: ${photos}` };
    const files = readdirSync(dir).filter((f) => !f.startsWith(".") && PHOTO_EXT.includes(extname(f).toLowerCase())).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
    return { files: files.map((f) => join(dir, f)) };
  }
  if (Array.isArray(photos)) return { files: photos.map((f) => resolve(baseDir, String(f))) };
  return { error: "photos: give a folder or a list of files" };
}

export function check(raw, baseDir = ".") {
  const errors = [];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { errors: ["the spec is not a JSON object"] };
  const format = raw.format ?? "9:16";
  if (!FORMATS[format]) errors.push(`format "${format}" is not one of ${Object.keys(FORMATS).join(", ")}`);
  const variant = raw.variant ?? "glide";
  if (!VARIANTS[variant]) errors.push(`variant "${variant}" is not one of ${Object.keys(VARIANTS).join(", ")}`);
  let look = raw.look ?? "golden", custom = null;
  if (typeof look === "object" && look) {
    custom = { ...look }; look = custom.base ?? "golden"; delete custom.base;
    for (const [k, v] of Object.entries(custom)) {
      if (["light", "bloom", "ground"].includes(k)) { if (!isHex(v)) errors.push(`look.${k} must be a #rrggbb colour`); }
      else if (KNOBS[k]) { if (typeof v !== "number" || v < KNOBS[k][0] || v > KNOBS[k][1]) errors.push(`look.${k} must be a number from ${KNOBS[k][0]} to ${KNOBS[k][1]}`); }
      else errors.push(`look.${k} is not a look setting (light, bloom, ground, ${Object.keys(KNOBS).join(", ")})`);
    }
  }
  if (!LOOKS[look]) errors.push(`look "${look}" is not one of ${Object.keys(LOOKS).join(", ")}`);

  // photos
  const L = listPhotos(raw.photos, baseDir);
  let files = [];
  if (raw.photos == null) errors.push("photos is missing: a folder of photos, or a list of files");
  else if (L.error) errors.push(L.error);
  else {
    files = L.files;
    for (const f of files) {
      if (!existsSync(f)) errors.push(`photo not found: ${basename(f)}`);
      else if (!PHOTO_EXT.includes(extname(f).toLowerCase())) errors.push(`${basename(f)} is not a photo (${PHOTO_EXT.join(" ")})`);
    }
    if (files.length < MIN_PHOTOS) errors.push(`${files.length} photos; the edit needs ${MIN_PHOTOS} to ${MAX_PHOTOS}. With fewer, add photos from the same day rather than repeating any`);
    if (files.length > MAX_PHOTOS) errors.push(`${files.length} photos; the edit takes at most ${MAX_PHOTOS}. Pick the best ${MAX_PHOTOS}`);
    const names = files.map((f) => basename(f)), dup = names.filter((n, i) => names.indexOf(n) !== i);
    if (dup.length) errors.push(`the same photo is listed twice: ${[...new Set(dup)].join(", ")}. Photos are never repeated`);
  }
  const names = new Set(files.map((f) => basename(f)));
  const named = (k, v) => { if (v != null && !names.has(v)) errors.push(`${k}: "${v}" is not one of the photos`); };
  named("open", raw.open); named("end", raw.end);
  if (raw.focus != null) {
    if (typeof raw.focus !== "object" || Array.isArray(raw.focus)) errors.push('focus must be an object: { "photo.jpg": [x, y] } (0-1 across the photo)');
    else for (const [k, v] of Object.entries(raw.focus)) { named(`focus["${k}"]`, k); if (!inUnit(v)) errors.push(`focus["${k}"] must be [x, y], each 0-1`); }
  }
  const order = raw.order ?? "auto";
  if (!["auto", "story"].includes(order)) errors.push('order must be "auto" (fix bad overlaps, keep the story) or "story" (exactly as given)');
  const ends = raw.ends ?? "black";
  if (!["black", "light"].includes(ends)) errors.push('ends must be "black" or "light"');

  // music: { file, start } | "built-in" | "none"
  let music = raw.music ?? "built-in";
  if (typeof music === "string" && !["built-in", "none"].includes(music)) music = { file: music };
  if (typeof music === "object" && music) {
    if (!music.file) errors.push('music: give { "file": "song.m4a" }, "built-in" or "none"');
    else if (!existsSync(resolve(baseDir, music.file))) errors.push(`music.file not found: ${music.file}`);
    else if (!AUDIO_EXT.includes(extname(music.file).toLowerCase())) errors.push(`music.file must be audio (${AUDIO_EXT.join(" ")})`);
    if (music.start != null && !(typeof music.start === "number" && music.start >= 0)) errors.push("music.start must be seconds into the song (0 or more)");
  }

  // caption: one short line on the held last photo
  let caption = raw.caption ?? null;
  if (caption != null) {
    if (typeof caption !== "string" || !caption.trim()) errors.push("caption must be a line of text");
    else {
      caption = caption.trim();
      const max = isCJK(caption) ? 14 : 28;
      if ([...caption].length > max) errors.push(`caption "${caption}" is ${[...caption].length} characters; keep it to ${max} so it stays large on one line`);
      if (/\n/.test(caption)) errors.push("caption is one line");
    }
  }
  if (raw.captionColor != null && !isHex(raw.captionColor)) errors.push("captionColor must be a #rrggbb colour");
  if (errors.length) return { errors };
  const nm = String(raw.name || "glide").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "glide";
  return {
    errors: [],
    spec: {
      name: nm, format, size: FORMATS[format], variant, look, custom, order, ends,
      photos: files, open: raw.open ?? null, end: raw.end ?? null,
      focus: raw.focus ? Object.fromEntries(Object.entries(raw.focus)) : {},
      music: typeof music === "object" ? { file: resolve(baseDir, music.file), start: music.start ?? null } : music,
      caption, captionColor: raw.captionColor ?? null,
    },
  };
}
