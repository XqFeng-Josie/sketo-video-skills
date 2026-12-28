// Pictures as numbers. FFmpeg decodes and scales; everything after that is plain JavaScript.
import { spawnSync } from "node:child_process";

export class ToolError extends Error {}
const run = (cmd, args, max = 1 << 30) => {
  const r = spawnSync(cmd, args, { maxBuffer: max });
  if (r.error?.code === "ENOENT") throw new ToolError(`${cmd} was not found. Install FFmpeg (with ffprobe) and run this again.`);
  return r;
};

/** Pixel size (and, for a recording, fps and length) of a picture or video. */
export function probe(file) {
  const r = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,nb_frames,duration:format=duration:stream_side_data=rotation", "-of", "json", file]);
  if (r.status) throw new Error(`${file} can't be read as a picture or video`);
  const j = JSON.parse(r.stdout), s = j.streams?.[0]; if (!s) throw new Error(`${file} has no picture in it`);
  const [a, b] = (s.r_frame_rate ?? "0/1").split("/").map(Number), turned = Math.abs(s.side_data_list?.[0]?.rotation ?? 0) % 180 === 90;
  return { w: turned ? s.height : s.width, h: turned ? s.width : s.height, fps: b ? a / b : 0, seconds: Number(s.duration ?? j.format?.duration ?? 0) };
}

/** A picture as RGB bytes at a given width. */
export function loadRgb(file, width, { at } = {}) {
  const p = probe(file), w = Math.min(width, p.w), h = Math.max(1, Math.round((p.h * w) / p.w));
  const r = run("ffmpeg", ["-v", "error", ...(at ? ["-ss", String(at)] : []), "-i", file, "-frames:v", "1", "-vf", `scale=${w}:${h}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  if (r.status || r.stdout.length < w * h * 3) throw new Error(`${file} can't be decoded: ${String(r.stderr).trim().split("\n")[0]}`);
  return { w, h, d: new Uint8Array(r.stdout.buffer, r.stdout.byteOffset, w * h * 3) };
}

/** Frames n0..n0+count-1 of a film in grey, full size. */
export function filmFrames(file, n0, count, fps, w, h) {
  const r = run("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, (n0 - 0.5) / fps)), "-i", file, "-frames:v", String(count), "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
  const f = []; for (let i = 0; i < count && (i + 1) * w * h <= r.stdout.length; i++) f.push({ w, h, d: Float32Array.from(r.stdout.subarray(i * w * h, (i + 1) * w * h)) });
  return f;
}

export const grey = (im) => { const d = new Float32Array(im.w * im.h); for (let i = 0; i < d.length; i++) d[i] = 0.299 * im.d[i * 3] + 0.587 * im.d[i * 3 + 1] + 0.114 * im.d[i * 3 + 2]; return { w: im.w, h: im.h, d }; };

/** One part of a picture in grey, r in its own pixels, at most `most` pixels wide. */
export function loadPart(file, r, most = 1400) {
  const [x, y, w, h] = r.map(Math.round), k = Math.min(1, most / w), W = Math.max(8, Math.round(w * k)), H = Math.max(8, Math.round(h * k));
  const q = run("ffmpeg", ["-v", "error", "-i", file, "-frames:v", "1", "-vf", `crop=${w}:${h}:${x}:${y}:exact=1,scale=${W}:${H}:flags=area`, "-f", "rawvideo", "-pix_fmt", "gray", "-"]);
  if (q.status || q.stdout.length < W * H) throw new Error(`${file} can't be decoded: ${String(q.stderr).trim().split("\n")[0]}`);
  return { w: W, h: H, d: Float32Array.from(q.stdout.subarray(0, W * H)) };
}

/** Half-size versions of a picture (channels 1 or 3), each pixel the mean of four. */
export function pyramid(im, ch = 3, levels = 6) {
  const out = [im];
  for (let l = 1; l < levels && out[l - 1].w > 8 && out[l - 1].h > 8; l++) {
    const p = out[l - 1], w = p.w >> 1, h = p.h >> 1, d = new Float32Array(w * h * ch);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) { const i = (y * 2 * p.w + x * 2) * ch + c; d[(y * w + x) * ch + c] = (p.d[i] + p.d[i + ch] + p.d[i + p.w * ch] + p.d[i + p.w * ch + ch]) / 4; }
    out.push({ w, h, d });
  }
  return out;
}

/** Read a pyramid at (x, y) in level-0 pixels, where one output sample covers `step` pixels. Returns null outside. */
export function sampler(pyr, ch, step) {
  const l = Math.max(0, Math.min(pyr.length - 1, Math.round(Math.log2(Math.max(1, step))))), p = pyr[l], k = 1 / 2 ** l;
  return (x, y, out, o) => {
    if (x < 0 || y < 0 || x >= pyr[0].w || y >= pyr[0].h) return false;
    const u = Math.max(0, Math.min(p.w - 1.001, x * k - 0.5)), v = Math.max(0, Math.min(p.h - 1.001, y * k - 0.5)), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
    for (let c = 0; c < ch; c++) { const q = (j * p.w + i) * ch + c; out[o + c] = (p.d[q] * (1 - a) + p.d[q + ch] * a) * (1 - b) + (p.d[q + p.w * ch] * (1 - a) + p.d[q + p.w * ch + ch] * a) * b; }
    return true;
  };
}

/** Resample a box of a picture to n x m samples (channels ch). */
export function patch(pyr, [x, y, w, h], n, m, ch = 1) {
  const s = sampler(pyr, ch, Math.min(w / n, h / m)), d = new Float32Array(n * m * ch);
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (!s(Math.max(0, Math.min(pyr[0].w - 0.01, x + ((i + 0.5) * w) / n)), Math.max(0, Math.min(pyr[0].h - 0.01, y + ((j + 0.5) * h) / m)), d, (j * n + i) * ch)) return null;
  return d;
}

/** How alike two equal-sized patches are, -1..1 (normalised cross-correlation). */
export function ncc(a, b) {
  let ma = 0, mb = 0; const n = a.length; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n;
  let ab = 0, aa = 0, bb = 0; for (let i = 0; i < n; i++) { const p = a[i] - ma, q = b[i] - mb; ab += p * q; aa += p * p; bb += q * q; }
  return aa < 1e-3 * n || bb < 1e-3 * n ? 0 : ab / Math.sqrt(aa * bb);
}

/** The commonest colour of a picture (4 bits a channel), as [r, g, b]. */
export function ground(im) {
  const n = new Map(); for (let i = 0; i + 2 < im.d.length; i += 3) { const k = ((im.d[i] >> 4) << 8) | ((im.d[i + 1] >> 4) << 4) | (im.d[i + 2] >> 4), v = n.get(k) ?? [0, 0, 0, 0]; v[0]++; v[1] += im.d[i]; v[2] += im.d[i + 1]; v[3] += im.d[i + 2]; n.set(k, v); }
  const [c, r, g, b] = [...n.values()].sort((p, q) => q[0] - p[0])[0]; return [r / c, g / c, b / c];
}

/** Boxes round the separate things in a screenshot, found from its edges: [x, y, w, h] in the picture's own pixels. */
export function blocks(im, grows = [3, 8]) {
  const g = grey(im), { w, h } = g, edge = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; edge[i] = Math.abs(g.d[i + 1] - g.d[i - 1]) + Math.abs(g.d[i + w] - g.d[i - w]) > 14 ? 1 : 0; }
  const out = [];
  for (const r of grows) {
    // grow the edges by r pixels, one direction at a time
    const a = new Uint8Array(w * h), m = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) { let run = -1e9; for (let x = 0; x < w; x++) { if (edge[y * w + x]) run = x; if (x - run <= r) a[y * w + x] = 1; } run = 1e9; for (let x = w - 1; x >= 0; x--) { if (edge[y * w + x]) run = x; if (run - x <= r) a[y * w + x] = 1; } }
    for (let x = 0; x < w; x++) { let run = -1e9; for (let y = 0; y < h; y++) { if (a[y * w + x]) run = y; if (y - run <= r) m[y * w + x] = 1; } run = 1e9; for (let y = h - 1; y >= 0; y--) { if (a[y * w + x]) run = y; if (run - y <= r) m[y * w + x] = 1; } }
    const seen = new Uint8Array(w * h), st = new Int32Array(w * h);
    for (let i = 0; i < m.length; i++) if (m[i] && !seen[i]) {
      let n = 0, x0 = w, y0 = h, x1 = 0, y1 = 0; st[n++] = i; seen[i] = 1;
      while (n) { const j = st[--n], x = j % w, y = (j / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const q of [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w]) if (q >= 0 && q < m.length && m[q] && !seen[q]) { seen[q] = 1; st[n++] = q; } }
      const b = [x0 + r, y0 + r, x1 - x0 + 1 - 2 * r, y1 - y0 + 1 - 2 * r]; if (b[2] > 10 && b[3] > 8) out.push(b);
    }
  }
  return out;
}
