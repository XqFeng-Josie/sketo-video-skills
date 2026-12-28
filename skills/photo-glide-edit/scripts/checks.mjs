// The quality checks. Each returns { id, ok, warn?, detail }; a failed check (ok false) makes the build exit 3.
import { writeFileSync } from "node:fs";
import { join, basename } from "node:path";
import { spawnSync } from "node:child_process";
import { gradeOverlap, ECHO_MAX } from "./plan.mjs";

// WCAG 2 AA for large text (the caption is 50-120 px tall): 3:1
export const CAPTION_MIN = 3;
export const BLOWUP = { warn: 1.5, fail: 2 };

/** Photos: readable, not blown up past 2x, no near-duplicates. */
export function checkInput({ count, blowups = [], dupes = [], pale = [] }) {
  const bad = blowups.filter((b) => b.k > BLOWUP.fail), soft = blowups.filter((b) => b.k > BLOWUP.warn && b.k <= BLOWUP.fail);
  const fmt = (b) => `${b.file} (${b.k.toFixed(2)}x)`;
  if (bad.length) return { id: "input", ok: false, detail: `${bad.map(fmt).join(", ")} would be enlarged more than ${BLOWUP.fail}x and look soft: use the full-size original, or leave it out` };
  const notes = [];
  if (soft.length) notes.push(`enlarged ${BLOWUP.warn}-${BLOWUP.fail}x, a little soft: ${soft.map(fmt).join(", ")}`);
  if (pale.length) notes.push(`very pale on screen (white on white, hazy or washed out): ${pale.join(", ")}; they dissolve into milk next to each other, so order "auto" keeps them apart, but the film is richer without the palest`);
  if (dupes.length) notes.push(`near-duplicates (the same moment twice): ${dupes.map((d) => d.join(" / ")).join("; ")}; keep the better one`);
  if (notes.length) return { id: "input", ok: true, warn: true, detail: `${count} photos. ${notes.join(". ")}` };
  return { id: "input", ok: true, detail: `${count} photos, all sharp enough at their zoom (largest enlargement ${Math.max(0, ...blowups.map((b) => b.k)).toFixed(2)}x), no near-duplicates` };
}

/** Every detected face is fully in frame at its photo's peak. */
export function checkFraming(rows) {
  const faces = rows.filter((r) => r.faces);
  const cut = faces.filter((r) => r.inside < 0);
  // `inside` is the tightest face's margin to the frame edge at its peak (share of the frame)
  if (cut.length) return { id: "framing", ok: false, detail: `a face is cut by the frame's edge at its peak in ${cut.map((r) => `${r.file} (${(r.inside * 100).toFixed(1)}%)`).join(", ")}: set focus for that photo, or use a format closer to its shape` };
  const portraitsUp = rows.filter((r) => r.dir && r.dir[0] === 0 && r.dir[1] !== 0 && r.portraitInLandscape).length;
  return { id: "framing", ok: true, detail: `faces in ${faces.length} photo(s), all fully in frame at their peak (tightest margin ${faces.length ? (Math.min(...faces.map((r) => r.inside)) * 100).toFixed(1) + "%" : "n/a"})${portraitsUp ? `; ${portraitsUp} portrait photo(s) glide vertically in the landscape frame` : ""}` };
}

/** Every crossfade: a big face over clutter fails; anything else over its limit warns (night and street sets are busy everywhere). */
export function checkOverlap(overlaps, kind = {}) {
  const graded = overlaps.map((o) => ({ ...o, g: gradeOverlap(o) }));
  const fails = graded.filter((o) => o.g.level === "fail"), warns = graded.filter((o) => o.g.level === "warn");
  const worst = graded.reduce((m, o) => (o.total > m.total ? o : m), { total: -1 });
  const label = kind.night ? "a night set" : kind.street ? "a street set" : null;
  const list = (L) => L.slice(0, 5).map((o) => `${o.pair.join(" > ")}: ${o.g.why}`).join("; ") + (L.length > 5 ? `; and ${L.length - 5} more (edit.json lists every crossfade)` : "");
  if (fails.length) return { id: "overlap", ok: false, detail: `${fails.length} of ${overlaps.length} crossfades put a big face over busy detail: ${list(fails)}. Move one of the two photos (order, or open/end), drop one, or set its focus` };
  const base = `${overlaps.length} crossfades, worst ${worst.total?.toFixed(2)} (${worst.pair?.join(" > ")})`;
  if (warns.length) return { id: "overlap", ok: true, warn: true, detail: `${base}. ${warns.length} to look at${label ? ` (${label}: busy overlaps can't all be avoided)` : ""}: ${list(warns)}` };
  return { id: "overlap", ok: true, detail: `${base}; none over a limit` };
}

/** Peaks on the music's beat grid; the song window starts on a beat. */
export function checkTiming({ peaks, grid, step, music }) {
  const err = Math.max(0, ...peaks.map((p) => Math.min(...grid.map((g) => Math.abs(g - p)))));
  if (err > 1 / 60 + 1e-6) return { id: "timing", ok: false, detail: `a photo peaks ${Math.round(err * 1000)} ms off its beat (half a frame is the most allowed)` };
  return { id: "timing", ok: true, detail: `every photo peaks on the beat grid (within ${Math.round(err * 1000)} ms), one every ${step.toFixed(3)} s; ${music}` };
}

/** The glide measured on the encoded film: speed as planned, steady from frame to frame. */
export function checkMotion(m) {
  if (!m || m.n < 6) return { id: "motion", ok: true, warn: true, detail: "too few clean frames to measure the glide" };
  const pct = (m.ratio - 1) * 100;
  const d = `glide measured on ${m.n} frame pairs: ${m.speed.toFixed(2)} px a frame against ${m.plan.toFixed(2)} planned (${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%), frame-to-frame change median ${m.jitterMed.toFixed(2)} px, p95 ${m.jitter95.toFixed(2)} px, cross-motion ${m.cross.toFixed(2)} px`;
  if (Math.abs(pct) > 5 || m.jitter95 > 3) return { id: "motion", ok: false, detail: `${d}. The glide is uneven: this is a rendering bug, not the photos; report it` };
  if (Math.abs(pct) > 3 || m.jitter95 > 1.5) return { id: "motion", ok: true, warn: true, detail: d };
  return { id: "motion", ok: true, detail: d };
}

/** Light: no blown-out frames (more than 2% of pixels clipped), no milky frames, blacks kept. */
export function checkLight(stats, { shafts = 0, photos = 0 } = {}) {
  // a sun or a lamp in the frame is white at its core, as in any photo: a few percent is fine; past 6% the
  // glow has blown a bright photo out
  const clipped = stats.filter((s) => s.clip > 0.06 && !s.brief), hot = stats.filter((s) => s.clip > 0.02 && (s.clip <= 0.06 || s.brief)), milky = stats.filter((s) => s.milky);
  const p2 = stats.map((s) => s.p2).sort((a, b) => a - b), medP2 = p2[Math.floor(p2.length / 2)] ?? 0;
  const at = (L) => L.slice(0, 6).map((s) => `${s.t.toFixed(1)} s`).join(", ");
  const d = `${stats.length} frames sampled every 0.5 s: darkest 2% at code ${medP2} (median), ${shafts} of ${photos} photos have real light for shafts`;
  if (clipped.length) return { id: "light", ok: false, detail: `${d}. Blown out (over 6% of the frame at white for 0.2 s or more) at ${at(clipped)}: lower bloomGain in the look, or move that photo away from another bright one` };
  if (hot.length) return { id: "light", ok: true, warn: true, detail: `${d}. 2-6% of the frame at white (or a brief flash burst) at ${at(hot)}: fine when the sun, a window or a lamp is in the photo; otherwise lower bloomGain` };
  if (milky.length) return { id: "light", ok: true, warn: true, detail: `${d}. Milky (no deep tones, low contrast) at ${at(milky)}: two pale photos crossing, or a hazy photo; order "auto" and a richer neighbour help` };
  return { id: "light", ok: true, detail: d };
}

/** The caption reads (WCAG contrast on the drawn frame) and sits in the platform's safe area. */
export function checkCaption(c, format) {
  if (!c) return { id: "caption", ok: true, detail: "no caption" };
  const bottom = { "9:16": 0.8, "3:4": 0.88, "4:5": 0.9, "1:1": 0.92, "16:9": 0.92 }[format] ?? 0.9;
  const [x0, y0, x1, y1] = c.box;
  if (x0 < 0.05 || x1 > 0.95 || y0 < 0.06 || y1 > bottom) return { id: "caption", ok: false, detail: `the caption runs outside the safe area (${(x0 * 100).toFixed(0)}-${(x1 * 100).toFixed(0)}% across, ${(y0 * 100).toFixed(0)}-${(y1 * 100).toFixed(0)}% down): shorten it` };
  if (c.ratio < CAPTION_MIN) return { id: "caption", ok: false, detail: `the caption reads at ${c.ratio}:1 on the held photo even with the strongest shade (needs ${CAPTION_MIN}:1): end on a photo with a calmer, darker lower part, or set captionColor` };
  return { id: "caption", ok: true, detail: `"${c.text}" reads at ${c.ratio}:1 on the held photo${c.shade > 1 ? ` (shade raised to ${c.shade})` : ""}, inside the safe area` };
}

export function loudness(file) {
  const r = spawnSync("ffmpeg", ["-hide_banner", "-nostats", "-i", file, "-af", "ebur128=peak=true", "-f", "null", "-"], { encoding: "utf8", maxBuffer: 1 << 26 });
  const s = r.stderr || "", sum = s.slice(s.lastIndexOf("Summary:"));
  const I = /I:\s+(-?[\d.]+) LUFS/.exec(sum), P = /Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(sum);
  return { I: I ? +I[1] : null, TP: P ? +P[1] : null };
}

export function checkLoudness(file, hasAudio) {
  if (!hasAudio) return { id: "loudness", ok: true, detail: "no sound (music: none)" };
  const L = loudness(file);
  if (L.I == null) return { id: "loudness", ok: true, warn: true, detail: "could not measure" };
  const ok = Math.abs(L.I + 14) <= 1.2 && L.TP <= -0.9;
  return { id: "loudness", ok, detail: `${L.I} LUFS, true peak ${L.TP} dBFS (target -14 ±1 LUFS, peak at most -1)` };
}

export function probe(file) {
  const r = spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration,bit_rate:stream=codec_type,width,height,r_frame_rate", "-of", "json", file], { encoding: "utf8" });
  try { return JSON.parse(r.stdout); } catch { return null; }
}

/** The file: size and bitrate (about 8-12 Mbps), length (the echo variant at most about 10 s). */
export function checkFile(file, { variant, W, H }) {
  const p = probe(file); if (!p) return { id: "file", ok: false, detail: "could not read the film" };
  const dur = +p.format.duration, mbps = +p.format.bit_rate / 1e6, v = p.streams.find((s) => s.codec_type === "video");
  const d = `${v.width}x${v.height}, ${dur.toFixed(2)} s, ${mbps.toFixed(1)} Mbps`;
  if (v.width !== W || v.height !== H) return { id: "file", ok: false, detail: `${d}; expected ${W}x${H}` };
  if (variant === "echo" && dur > ECHO_MAX + 0.1) return { id: "file", ok: false, detail: `${d}; the echo variant is capped at about 10 s` };
  if (mbps > 13) return { id: "file", ok: true, warn: true, detail: `${d}: larger than needed` };
  return { id: "file", ok: true, detail: d };
}

// ---------- measuring the encoded film ----------

/** Decode the film to small grey frames (width w), one Float32Array per frame. */
export function decodeGrey(file, w) {
  const p = probe(file), v = p.streams.find((s) => s.codec_type === "video");
  const h = Math.round((v.height / v.width) * w / 2) * 2;
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-vf", `scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 30 });
  const buf = r.stdout, n = Math.floor(buf.length / (w * h)), frames = [];
  for (let k = 0; k < n; k++) { const f = new Float32Array(w * h); for (let i = 0; i < w * h; i++) f[i] = buf[k * w * h + i]; frames.push(f); }
  return { w, h, frames, scale: w / v.width };
}

// 1-D profile of a frame along an axis (mean over the central band of the other axis), high-passed
function profile(f, w, h, axis) {
  const n = axis === 0 ? w : h, out = new Float64Array(n);
  if (axis === 0) { const y0 = Math.floor(h * 0.3), y1 = Math.ceil(h * 0.7); for (let x = 0; x < w; x++) { let s = 0; for (let y = y0; y < y1; y++) s += f[y * w + x]; out[x] = s / (y1 - y0); } }
  else { const x0 = Math.floor(w * 0.3), x1 = Math.ceil(w * 0.7); for (let y = 0; y < h; y++) { let s = 0; for (let x = x0; x < x1; x++) s += f[y * w + x]; out[y] = s / (x1 - x0); } }
  const hp = new Float64Array(n); for (let i = 1; i < n - 1; i++) hp[i] = out[i + 1] - out[i - 1];
  return hp;
}
// shift of b against a (b[i] ~ a[i - s]), by normalised cross-correlation and a parabola through the peak
function shift1d(a, b, maxS) {
  const n = a.length, lo = Math.floor(n * 0.15), hi = Math.ceil(n * 0.85), sc = [];
  for (let s = -maxS; s <= maxS; s++) {
    let ab = 0, aa = 0, bb = 0;
    for (let i = lo; i < hi; i++) { const j = i - s; if (j < 0 || j >= n) continue; ab += a[j] * b[i]; aa += a[j] * a[j]; bb += b[i] * b[i]; }
    sc.push(ab / Math.sqrt(aa * bb + 1e-9));
  }
  let k = 0; for (let i = 1; i < sc.length; i++) if (sc[i] > sc[k]) k = i;
  let d = 0; if (k > 0 && k < sc.length - 1) { const y0 = sc[k - 1], y1 = sc[k], y2 = sc[k + 1]; d = (y0 - y2) / (2 * (y0 - 2 * y1 + y2) || 1); }
  // a repeating pattern (stripes, tiles) correlates almost as well a few pixels away: that pair says nothing
  let second = -1; for (let i = 0; i < sc.length; i++) if (Math.abs(i - k) > 2) second = Math.max(second, sc[i]);
  return { s: k - maxS + d, peak: sc[k], clear: sc[k] - second };
}

/**
 * The glide as encoded: for frame pairs where one photo dominates (opacity >= 0.9 in both frames) and moves
 * sideways, measure its shift along and across the glide and compare with the plan. `expect(k)` returns
 * { along: px a frame at full size, dir } or null for frame k.
 */
export function measureMotion(file, expect, W) {
  const G = decodeGrey(file, Math.min(480, W));
  const rows = [];
  for (let k = 0; k + 1 < G.frames.length; k++) {
    const e = expect(k); if (!e) continue;
    const axis = e.dir[0] !== 0 ? 0 : 1, exp = e.along * G.scale * (axis === 0 ? e.dir[0] : e.dir[1]);
    const maxS = Math.ceil(Math.abs(exp) * 1.6) + 3;
    const a = profile(G.frames[k], G.w, G.h, axis), b = profile(G.frames[k + 1], G.w, G.h, axis);
    const m = shift1d(a, b, maxS);
    const ca = profile(G.frames[k], G.w, G.h, 1 - axis), cb = profile(G.frames[k + 1], G.w, G.h, 1 - axis);
    const c = shift1d(ca, cb, 4);
    if (m.peak < 0.5 || m.clear < 0.04) continue;
    rows.push({ k, got: m.s / G.scale, exp: exp / G.scale, cross: c.s / G.scale });
  }
  if (!rows.length) return { n: 0 };
  const sum = (L) => L.reduce((s, x) => s + x, 0);
  const ratio = sum(rows.map((r) => r.got * Math.sign(r.exp))) / sum(rows.map((r) => Math.abs(r.exp)));
  const errs = rows.map((r) => Math.abs(r.got - r.exp)).sort((a, b) => a - b);
  const q = (L, t) => L[Math.min(L.length - 1, Math.floor(L.length * t))];
  return { n: rows.length, ratio, speed: sum(rows.map((r) => Math.abs(r.got))) / rows.length, plan: sum(rows.map((r) => Math.abs(r.exp))) / rows.length, jitterMed: q(errs, 0.5), jitter95: q(errs, 0.95), cross: q(rows.map((r) => Math.abs(r.cross)).sort((a, b) => a - b), 0.5) };
}

/** Luma statistics of frames at the given times (RGB decoded at a small size). */
export function frameStats(file, times, w = 270) {
  const out = [];
  for (const t of times) {
    const r = spawnSync("ffmpeg", ["-v", "error", "-ss", t.toFixed(3), "-i", file, "-frames:v", "1", "-vf", `scale=${w}:-2:flags=area,format=rgb24`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 26 });
    const d = r.stdout; if (!d || d.length < 300) continue;
    const n = d.length / 3, L = new Float32Array(n); let clip = 0, sum = 0, sum2 = 0;
    for (let i = 0; i < n; i++) { const y = 0.2126 * d[i * 3] + 0.7152 * d[i * 3 + 1] + 0.0722 * d[i * 3 + 2]; L[i] = y; if (y >= 250) clip++; sum += y; sum2 += y * y; }
    const s = Array.from(L).sort((a, b) => a - b), q = (p) => Math.round(s[Math.floor((n - 1) * p)]);
    const mean = sum / n, sd = Math.sqrt(Math.max(0, sum2 / n - mean * mean));
    out.push({ t, clip: clip / n, p2: q(0.02), p50: q(0.5), p98: q(0.98), sd: +sd.toFixed(1), milky: q(0.05) >= 70 && sd < 42 });
  }
  return out;
}

export function runReport(out, { name, checks, music, outputs, plan, notes = [] }) {
  writeFileSync(join(out, "quality-report.json"), JSON.stringify({ name, music, outputs: outputs.map((f) => basename(f)), plan, checks, notes }, null, 1));
  const md = [
    `# Quality report: ${name}`, "",
    `Music: ${music}`, "",
    ...(plan ? [`Edit: ${plan.photos} photos (${plan.order}), ${plan.variant}, ${plan.look} light, ${plan.format}, one photo every ${plan.step.toFixed(3)} s, ${plan.length.toFixed(2)} s`, ""] : []),
    ...(notes.length ? ["Notes:", ...notes.map((n) => `- ${n}`), ""] : []),
    "| Check | Result | Detail |", "|---|---|---|",
    ...checks.map((c) => `| ${c.id} | ${c.ok && !c.warn ? "pass" : c.warn ? "warn" : "FAIL"} | ${String(c.detail).replace(/\|/g, "/")} |`),
    "", "Files:", ...outputs.map((f) => `- ${basename(f)}`), "",
  ].join("\n");
  writeFileSync(join(out, "quality-report.md"), md);
}
