// Turn every shot in teaser.json into one shape: a PNG (or recording frames), its size in the page's own
// pixels, its density, every line of text, and numbered regions. Kept in <out>/.work, so the film is made
// from exactly what inspect.mjs showed.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { blocks as findBlocks, ground, loadRgb, probe, ToolError } from "./image.mjs";
import { ocrTool, readText } from "./ocr.mjs";
import { capture } from "./page.mjs";
import { SpecError } from "./spec.mjs";

const area = (b) => b[2] * b[3];
export const iou = (a, b) => { const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); if (w <= 0 || h <= 0) return 0; return (w * h) / (area(a) + area(b) - w * h); };
const norm = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Pixels per page pixel in a screenshot nobody told us about: phones are 3x or 2x, laptops 2x. */
export function guessDensity(w, h) { return h / w > 1.5 ? (w >= 960 ? 3 : w >= 640 ? 2 : 1) : w >= 2200 ? 2 : 1; }

/** Numbered regions: big things first, no near-duplicates. */
export function number(blocks, texts, [w, h]) {
  const keep = []; const clip = (b) => { const x = Math.max(0, b[0]), y = Math.max(0, b[1]); return [x, y, Math.min(w, b[0] + b[2]) - x, Math.min(h, b[1] + b[3]) - y].map((v) => +v.toFixed(2)); };
  for (const b of blocks.map(clip).filter((b) => area(b) > 0.0012 * w * h && area(b) < 0.8 * w * h && b[2] > 14 && b[3] > 10).sort((p, q) => area(q) - area(p))) if (!keep.some((k) => iou(k, b) > 0.82)) keep.push(b);
  const label = (b) => texts.filter((t) => t.x + t.w / 2 > b[0] && t.x + t.w / 2 < b[0] + b[2] && t.y + t.h / 2 > b[1] && t.y + t.h / 2 < b[1] + b[3]).sort((p, q) => q.h - p.h || p.y - q.y).slice(0, 2).map((t) => t.t).join(" / ").slice(0, 60);
  return keep.slice(0, 48).sort((p, q) => Math.round(p[1] / 40) - Math.round(q[1] / 40) || p[0] - q[0]).map((box, i) => ({ n: i + 1, box, label: label(box) }));
}

/** Lines containing the words after "text:", the exact ones first. "text:@" and other signs are looked up as they are. */
export function withWords(shot, r) {
  const raw = r.replace(/^text:/, "").toLowerCase(), want = norm(raw), all = shot.texts.filter((q) => (want && /^[\p{L}\p{N}\s]+$/u.test(raw.trim()) ? norm(q.t).includes(want) : q.t.toLowerCase().includes(raw.trim()) || (want && norm(q.t).includes(want))));
  return all.sort((p, q) => (norm(q.t) === want) - (norm(p.t) === want));
}
/** A region from the spec: "#12", "text:Best time", or [x, y, w, h] in page pixels. */
export function region(shot, r, where) {
  const [w, h] = shot.size;
  if (Array.isArray(r)) { if (r[0] < -1 || r[1] < -1 || r[0] + r[2] > w + 1 || r[1] + r[3] > h + 1) throw new SpecError([`${where}: [${r}] reaches outside "${shot.id}" (${w} x ${h})`]); return r; }
  if (/^#\d+$/.test(r)) { const b = shot.regions.find((q) => q.n === +r.slice(1)); if (!b) throw new SpecError([`${where}: "${shot.id}" has no region ${r}; its numbers are 1-${shot.regions.length} on the sheet`]); return b.box; }
  const t = withWords(shot, r)[0];
  if (!t) throw new SpecError([`${where}: the words "${r.replace(/^text:/, "")}" were not found in "${shot.id}"${shot.textsFrom === "none" ? " (no text recognition on this computer; use a number or a box)" : ""}`]);
  return [t.x, t.y, t.w, t.h];
}

const hash = (...p) => { const h = createHash("sha256"); for (const x of p) h.update(typeof x === "string" ? x : JSON.stringify(x)); return h.digest("hex").slice(0, 16); };
const ff = (args) => { const r = spawnSync("ffmpeg", ["-v", "error", "-y", ...args], { encoding: "utf8" }); if (r.error?.code === "ENOENT") throw new ToolError("ffmpeg was not found. Install FFmpeg (with ffprobe) and run this again."); if (r.status) throw new Error(r.stderr.trim().split("\n")[0] || "ffmpeg failed"); };

/** Cover boxes with the colour round them and a quiet bar, the way an interface shows a placeholder. */
function maskFilter(boxes, rgb, density) {
  const k = rgb.w / 1, hex = (c) => "0x" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""), f = [];
  for (const { px, share } of boxes) {
    const [x, y, w, h] = share.map((v, i) => Math.round(v * (i % 2 ? rgb.h : k))), ring = { d: [] };
    for (let j = Math.max(0, y - 3); j < Math.min(rgb.h, y + h + 3); j++) for (let i = Math.max(0, x - 3); i < Math.min(rgb.w, x + w + 3); i++) if (i < x || j < y || i >= x + w || j >= y + h) { const o = (j * rgb.w + i) * 3; ring.d.push(rgb.d[o], rgb.d[o + 1], rgb.d[o + 2]); }
    const bg = ring.d.length ? ground(ring) : [255, 255, 255], ink = (bg[0] * 0.3 + bg[1] * 0.59 + bg[2] * 0.11) > 128 ? 0 : 255, bar = bg.map((v) => v + (ink - v) * 0.16), pad = Math.round(1.5 * density), [X, Y, Wd, Ht] = px;
    f.push(`drawbox=x=${Math.max(0, X - pad)}:y=${Math.max(0, Y - pad)}:w=${Wd + 2 * pad}:h=${Ht + 2 * pad}:color=${hex(bg)}:t=fill`, `drawbox=x=${X}:y=${Math.round(Y + Ht * 0.22)}:w=${Wd}:h=${Math.max(2, Math.round(Ht * 0.56))}:color=${hex(bar)}:t=fill`);
  }
  return f.join(",");
}

/**
 * Prepare every shot. Pages are captured once; `fresh` captures them again.
 * Each result: {id, kind, file, px, size, density, texts, textsFrom, regions, masks, clip?}.
 */
export async function prepare(spec, dir, work, { fresh = false, log = () => {} } = {}) {
  mkdirSync(work, { recursive: true });
  const out = [], todo = [];
  spec.shots.forEach((s) => {
    const src = s.page ?? s.image ?? s.video, kind = s.page ? "page" : s.image ? "image" : "video", local = kind !== "page" ? resolve(dir, src) : null;
    if (local && !existsSync(local)) throw new SpecError([`${s.id}: ${src} doesn't exist`]);
    const html = kind === "page" && !/^https?:/.test(src) ? resolve(dir, src.split(/[?#]/)[0]) : null, stamp = html && existsSync(html) ? [statSync(html).mtimeMs] : local ? [statSync(local).size, statSync(local).mtimeMs] : [], key = hash(kind, src, stamp, [s.width, s.height, s.density ?? (kind === "page" ? (s.width < 600 ? 8 : 5) : null), s.do, s.hide, s.wait, s.start, s.length, s.root]);
    const file = join(work, `${s.id}.png`), meta = join(work, `${s.id}.json`); let m = null;
    if (!fresh && existsSync(meta) && existsSync(file)) { m = JSON.parse(readFileSync(meta)); if (m.key !== key) m = null; }
    out.push({ s, kind, src, local, key, file, meta, m }); if (!m && kind === "page") todo.push(out.at(-1));
  });
  if (todo.length) {
    log(`capturing ${todo.length} screen${todo.length > 1 ? "s" : ""} at ${[...new Set(todo.map((t) => t.s.density ?? (t.s.width < 600 ? 8 : 5)))].join("/")}x`);
    const got = await capture(todo.map((t) => ({ ...t.s, width: t.s.width ?? 1440, height: t.s.height ?? 900, density: t.s.density ?? (t.s.width < 600 ? 8 : 5), file: t.file })), { profile: join(work, ".chrome-" + process.pid), dir });
    todo.forEach((t, i) => { const w = t.s.width ?? 1440, h = t.s.height ?? 900, p = probe(t.file); t.m = { key: t.key, px: [p.w, p.h], size: [w, h], density: p.w / w, texts: got[i].texts, textsFrom: "page", blocks: got[i].blocks, title: got[i].title, pictures: got[i].pictures }; });
  }
  for (const t of out) {
    if (t.m) { if (t.m.blocks) finish(t); continue; }
    const p = probe(t.local); let clip = null;
    if (t.kind === "video") {
      const fps = Math.min(60, Math.round(p.fps) || 30), start = t.s.start ?? 0, length = Math.min(t.s.length ?? 3, p.seconds - start); if (!(length > 0.3)) throw new SpecError([`${t.s.id}: the recording is ${p.seconds.toFixed(1)} s long, so there is nothing at ${start} s`]);
      const folder = join(work, t.s.id + "-frames"); rmSync(folder, { recursive: true, force: true }); mkdirSync(folder);
      log(`reading ${length.toFixed(1)} s of ${t.src}`); ff(["-ss", String(start), "-i", t.local, "-t", String(length), "-vf", `fps=${fps}`, "-q:v", "2", join(folder, "%04d.jpg")]);
      const count = readdirSync(folder).length; clip = { folder, fps, count }; ff(["-i", join(folder, "0001.jpg"), t.file]);
    } else ff(["-i", t.local, "-frames:v", "1", t.file]);
    const d = t.s.width ? p.w / t.s.width : t.s.density ?? guessDensity(p.w, p.h), size = [p.w / d, p.h / d].map((v) => +v.toFixed(2));
    t.m = { key: t.key, px: [p.w, p.h], size, density: d, clip }; finish(t);
  }
  function finish(t) {
    const m = t.m, [w, h] = m.size;
    if (!m.texts || m.pictures) { // a screenshot, or a page that draws into canvases and pictures
      log(`reading the words in ${t.s.id}`); let r = readText(t.file) ?? null;
      if (r && m.clip) r = r.concat((readText(join(m.clip.folder, String(m.clip.count).padStart(4, "0") + ".jpg")) ?? []).filter((q) => !r.some((o) => o.t === q.t && Math.abs(o.x - q.x) < 0.01 && Math.abs(o.y - q.y) < 0.01)).map((q) => ({ ...q, last: true })));
      const found = (r ?? []).map((q) => ({ t: q.t, x: q.x * w, y: q.y * h, w: q.w * w, h: q.h * h, ...(q.last ? { last: true } : {}) })).map((q) => ({ ...q, x: +q.x.toFixed(2), y: +q.y.toFixed(2), w: +q.w.toFixed(2), h: +q.h.toFixed(2) }));
      if (!m.texts) { m.texts = found; m.textsFrom = r ? ocrTool() : "none"; } else m.texts = m.texts.concat(found.filter((q) => !m.texts.some((o) => iou([o.x, o.y, o.w, o.h], [q.x, q.y, q.w, q.h]) > 0.15 || (o.t.includes(q.t) && Math.abs(o.y - q.y) < 10 && q.x > o.x - 5 && q.x < o.x + o.w))));
    }
    if (!m.blocks) m.blocks = [t.file, ...(m.clip ? [join(m.clip.folder, String(m.clip.count).padStart(4, "0") + ".jpg")] : [])].flatMap((f) => { const im = loadRgb(f, 960), k = w / im.w; return findBlocks(im).map((b) => b.map((v) => +(v * k).toFixed(1))); });
    m.regions = number(m.blocks, m.texts, m.size); delete m.blocks; writeFileSync(t.meta, JSON.stringify(m));
  }
  // masks last, on copies, so changing a mask never needs a new capture
  return out.map((t) => {
    const shot = { id: t.s.id, kind: t.kind, show: t.s.show, src: t.src, file: t.file, clip: t.m.clip ?? null, ...Object.fromEntries(["px", "size", "density", "texts", "textsFrom", "regions", "title"].map((k) => [k, t.m[k]])) };
    const boxes = (t.s.mask ?? []).flatMap((r, i) => { if (typeof r === "string" && r.startsWith("text:")) { const all = withWords(shot, r); if (!all.length) region(shot, r, `${shot.id}.mask[${i}]`); return all.map((q) => [q.x, q.y, q.w, q.h]); } return [region(shot, r, `${shot.id}.mask[${i}]`)]; });
    shot.masks = boxes; if (!boxes.length) return shot;
    const key = hash(t.key, boxes), masked = join(work, `${shot.id}-masked-${key}.png`), rgb = loadRgb(t.file, 1200), f = maskFilter(boxes.map((b) => ({ px: b.map((v) => Math.round(v * shot.density)), share: b.map((v, i) => v / shot.size[i % 2]) })), rgb, shot.density);
    if (!existsSync(masked)) ff(["-i", t.file, "-vf", f, "-frames:v", "1", masked]);
    if (shot.clip) { const folder = join(work, `${shot.id}-frames-masked-${key}`); if (!existsSync(folder)) { mkdirSync(folder); ff(["-start_number", "1", "-i", join(shot.clip.folder, "%04d.jpg"), "-vf", f, "-q:v", "2", join(folder, "%04d.jpg")]); } shot.clip = { ...shot.clip, folder }; }
    shot.file = masked; shot.texts = shot.texts.filter((q) => !boxes.some((b) => iou(b, [q.x, q.y, q.w, q.h]) > 0.3 || (q.x + q.w / 2 > b[0] && q.x + q.w / 2 < b[0] + b[2] && q.y + q.h / 2 > b[1] && q.y + q.h / 2 < b[1] + b[3])));
    return shot;
  });
}
