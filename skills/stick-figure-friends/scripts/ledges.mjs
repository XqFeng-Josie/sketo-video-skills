// Find places in a photo where a doodle can stand or sit: long, near-level edges (ledges, rails,
// rims, horizons, table and book tops). Pure Node; FFmpeg decodes the photo. Phase-1 prototype.
import { spawnSync } from "node:child_process";

export function decodeGray(file, width = 640) {
  const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file], { encoding: "utf8" });
  const [w0, h0] = probe.stdout.trim().split(",").map(Number);
  const W = width, H = Math.round((h0 / w0) * W);
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${W}:${H}:flags=area`, "-f", "rawvideo", "-pix_fmt", "gray", "-"], { maxBuffer: 1 << 26 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}`);
  return { W, H, g: Float32Array.from(r.stdout) };
}

function blur(g, W, H) {
  const k = [1, 4, 6, 4, 1], t = new Float32Array(W * H), o = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let i = -2; i <= 2; i++) { const xx = x + i; if (xx >= 0 && xx < W) { s += g[y * W + xx] * k[i + 2]; n += k[i + 2]; } } t[y * W + x] = s / n; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0, n = 0; for (let i = -2; i <= 2; i++) { const yy = y + i; if (yy >= 0 && yy < H) { s += t[yy * W + x] * k[i + 2]; n += k[i + 2]; } } o[y * W + x] = s / n; }
  return o;
}

/** Returns candidate stages, best first: { kind, pts: [[u,v]...] in 0..1 photo coords, len, strength, score, angle } */
export function findLedges(file, { maxCount = 6, minLen = 0.12 } = {}) {
  const { W, H, g: raw } = decodeGray(file);
  const g = blur(raw, W, H);
  const gy = new Float32Array(W * H), gx = new Float32Array(W * H);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const i = y * W + x;
    gy[i] = (g[i + W - 1] + 2 * g[i + W] + g[i + W + 1]) - (g[i - W - 1] + 2 * g[i - W] + g[i - W + 1]);
    gx[i] = (g[i - W + 1] + 2 * g[i + 1] + g[i + W + 1]) - (g[i - W - 1] + 2 * g[i - 1] + g[i + W - 1]);
  }
  // threshold from the distribution of vertical gradient
  const mags = [];
  for (let i = 0; i < W * H; i += 7) mags.push(Math.abs(gy[i]));
  mags.sort((a, b) => a - b);
  const thr = Math.max(24, mags[Math.floor(mags.length * 0.9)]);
  // Hough on near-level edge pixels
  const angs = []; for (let a = -18; a <= 18; a += 1) angs.push((a * Math.PI) / 180);
  const R = Math.ceil(Math.hypot(W, H)), acc = new Float32Array(angs.length * 2 * R);
  for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) {
    const i = y * W + x, m = Math.abs(gy[i]);
    if (m < thr || m < 1.4 * Math.abs(gx[i])) continue;
    for (let k = 0; k < angs.length; k++) {
      // line: y = x*tan(a) + c  ->  rho as intercept at x = 0, quantised
      const c = Math.round(y - x * Math.tan(angs[k]));
      if (c > -R && c < R) acc[k * 2 * R + c + R] += m / 255;
    }
  }
  const peaks = [];
  for (let k = 0; k < angs.length; k++) for (let c = -R + 1; c < R - 1; c++) {
    const v = acc[k * 2 * R + c + R];
    if (v > W * 0.05) peaks.push({ k, c, v });
  }
  peaks.sort((a, b) => b.v - a.v);
  const out = [];
  for (const p of peaks.slice(0, 400)) {
    if (out.length >= maxCount * 3) break;
    const tan = Math.tan(angs[p.k]);
    // trace the real edge within +-4 px of the line; split into runs
    const runs = []; let cur = null, gap = 0;
    for (let x = 2; x < W - 2; x++) {
      const yl = x * tan + p.c; if (yl < 3 || yl > H - 4) { if (cur) { runs.push(cur); cur = null; } continue; }
      let best = 0, by = 0;
      for (let d = -4; d <= 4; d++) { const yy = Math.round(yl + d); if (yy < 2 || yy >= H - 2) continue; const m = Math.abs(gy[yy * W + x]); if (m > best) { best = m; by = yy; } }
      if (best >= thr * 0.8) { if (!cur) cur = { pts: [], s: 0 }; cur.pts.push([x, by]); cur.s += best; gap = 0; }
      else if (cur) { gap++; if (gap > 8) { runs.push(cur); cur = null; gap = 0; } }
    }
    if (cur) runs.push(cur);
    for (const r of runs) {
      const len = (r.pts[r.pts.length - 1][0] - r.pts[0][0]) / W;
      if (len < minLen) continue;
      // smooth y with a running median, keep every 8 px
      const ys = r.pts.map((q) => q[1]), sm = ys.map((_, i) => { const w = ys.slice(Math.max(0, i - 4), i + 5).sort((a, b) => a - b); return w[w.length >> 1]; });
      const pts = r.pts.filter((_, i) => i % 8 === 0 || i === r.pts.length - 1).map((q, j, arr) => { const i = r.pts.indexOf(q); return [q[0] / W, sm[i] / H]; });
      const strength = r.s / r.pts.length / 255;
      const mid = pts[pts.length >> 1][1];
      // stages a little below the top read best; a horizon that spans the frame is its own kind
      const kind = len > 0.8 && Math.abs(angs[p.k]) < 0.05 ? "horizon" : "ledge";
      const score = len * Math.min(1, strength * 1.5) * (mid > 0.12 ? 1 : 0.5) * (kind === "horizon" ? 1.1 : 1);
      // non-maximum suppression: skip if close to one we have
      const near = out.find((o) => Math.abs(o.mid - mid) < 0.025 && Math.min(o.x1, pts[pts.length - 1][0]) - Math.max(o.x0, pts[0][0]) > 0);
      if (near) continue;
      out.push({ kind, pts, len: +len.toFixed(3), strength: +strength.toFixed(3), score: +score.toFixed(3), angle: +((angs[p.k] * 180) / Math.PI).toFixed(0), mid, x0: pts[0][0], x1: pts[pts.length - 1][0] });
    }
  }
  // a soft horizon (sea, fog, plain) is low-contrast but consistent across the whole width:
  // the signed vertical gradient summed along a row (and slight tilts) peaks there.
  const rowsH = [];
  for (let k = 0; k < angs.length; k += 1) {
    if (Math.abs(angs[k]) > 0.06) continue;
    const tan = Math.tan(angs[k]);
    for (let c = Math.round(H * 0.08); c < H * 0.85; c++) {
      let s = 0, n = 0, agree = 0;
      for (let x = 4; x < W - 4; x += 2) { const y = Math.round(c + (x - W / 2) * tan); if (y < 2 || y >= H - 2) continue; const v = gy[y * W + x]; s += v; n++; if (Math.abs(v) > 6) agree += Math.sign(v); }
      if (n < W * 0.4) continue;
      const v = Math.abs(s / n) * (Math.abs(agree) / n);
      rowsH.push({ v, c, tan });
    }
  }
  rowsH.sort((a, b) => b.v - a.v);
  const picked = [];
  for (const r of rowsH) { if (picked.length >= 3 || r.v < 2.5) break; if (!picked.some((q) => Math.abs(q.c - r.c) < H * 0.05)) picked.push(r); }
  for (const bestH of picked) {
    const pts = []; for (let x = 0; x <= W; x += W / 16) pts.push([x / W, (bestH.c + (x - W / 2) * bestH.tan) / H]);
    if (!out.some((o) => o.kind === "horizon" && Math.abs(o.mid - pts[8][1]) < 0.03)) out.push({ kind: "horizon", soft: true, pts, len: 1, strength: +(bestH.v / 40).toFixed(3), score: +(0.6 + Math.min(0.4, bestH.v / 40)).toFixed(3), angle: +((Math.atan(bestH.tan) * 180) / Math.PI).toFixed(0), mid: pts[8][1], x0: 0, x1: 1 });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, maxCount).map(({ mid, x0, x1, ...o }) => o);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const res = findLedges(process.argv[2], { maxCount: +(process.argv[3] || 6) });
  console.log(JSON.stringify(res));
}

/**
 * How crisp the change in light across the stage is: for each point, the biggest two-row step over the
 * change across ±2% of the height. Near 1 is a sharp edge (a rail, a wall top); low is a soft horizon
 * (sea, fog), which can only be sat on.
 */
// How crisp the light change across an edge is: the biggest 2-row step over the whole change across
// ±2% of the height, measured in colour (a red roof against a blue sky can be equally bright).
export function decodeRGB(file, width = 640) {
  const probe = spawnSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", file], { encoding: "utf8" });
  const [w0, h0] = probe.stdout.trim().split(",").map(Number);
  const W = width, H = Math.round((h0 / w0) * W);
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${W}:${H}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 1 << 27 });
  if (r.status !== 0) throw new Error(`ffmpeg could not read ${file}`);
  return { W, H, c: Uint8Array.from(r.stdout) };
}
export function edgeCrispness(file, pts) {
  const { W, H, c } = decodeRGB(file, 800), R = Math.round(H * 0.02), ws = [];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / Math.sqrt(3);
  for (const [u, v] of pts) {
    const x = Math.round(u * (W - 1)), y0 = Math.round(v * (H - 1)), prof = [];
    for (let y = y0 - R; y <= y0 + R; y++) { const s = [0, 0, 0]; let n = 0; for (let dx = -6; dx <= 6; dx++) { const xx = x + dx, yy = Math.min(H - 1, Math.max(0, y)); if (xx < 0 || xx >= W) continue; const i = (yy * W + xx) * 3; s[0] += c[i]; s[1] += c[i + 1]; s[2] += c[i + 2]; n++; } prof.push(s.map((q) => q / n)); }
    let total = 0, step = 0; for (let i = 0; i < prof.length; i++) for (let j = i + 1; j < prof.length; j++) total = Math.max(total, dist(prof[i], prof[j]));
    for (let i = 2; i < prof.length; i++) step = Math.max(step, dist(prof[i], prof[i - 2]));
    if (total < 12) continue; ws.push(step / total);
  }
  ws.sort((p, q) => p - q); return ws.length ? ws[ws.length >> 1] : null;
}
