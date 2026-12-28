// FFmpeg side: probing, picking a sharp freeze frame, the footage filter graph (edit, fit, camera,
// shake), sampling footage for the contrast check, beat onsets, and the audio mix with loudness.
import { spawnSync } from "node:child_process";

export function hasTool(name) { return spawnSync(name, ["-version"], { stdio: "ignore" }).status === 0; }

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { maxBuffer: 1 << 30, ...opts });
  if (r.status !== 0) throw new Error(`${cmd} failed: ${(r.stderr ?? "").toString().split("\n").slice(-6).join("\n")}`);
  return r;
}

export function probe(file) {
  const r = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:stream_tags=rotate:stream_side_data=rotation:format=duration", "-of", "json", file]);
  const j = JSON.parse(r.stdout.toString());
  const v = j.streams.find((s) => s.codec_type === "video");
  if (!v) throw new Error(`${file} has no video stream`);
  const [n, d] = String(v.r_frame_rate).split("/").map(Number);
  let { width, height } = v;
  const rot = Math.abs(Number(v.tags?.rotate ?? v.side_data_list?.find((x) => x.rotation !== undefined)?.rotation ?? 0));
  if (rot === 90 || rot === 270) [width, height] = [height, width];
  return { width, height, fps: d ? n / d : 30, duration: Number(j.format.duration), audio: j.streams.some((s) => s.codec_type === "audio") };
}

/** Gray frames (w×h) from start for dur seconds at the source rate, as Uint8Arrays. */
export function grayFrames(file, start, dur, w = 240) {
  const r = run("ffmpeg", ["-v", "error", "-ss", String(Math.max(0, start)), "-i", file, "-t", String(dur), "-vf", `scale=${w}:-2,format=gray`, "-f", "rawvideo", "-"]);
  const buf = r.stdout;
  const h = guessHeight(file, w);
  const size = w * h, frames = [];
  for (let o = 0; o + size <= buf.length; o += size) frames.push(buf.subarray(o, o + size));
  return { frames, w, h };
}
const hCache = new Map();
function guessHeight(file, w) {
  if (!hCache.has(file + w)) { const p = probe(file); hCache.set(file + w, Math.round((w * p.height) / p.width / 2) * 2); }
  return hCache.get(file + w);
}

/** Sharpness: variance of a 4-neighbour Laplacian. */
export function sharpness(px, w, h) {
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x, l = 4 * px[i] - px[i - 1] - px[i + 1] - px[i - w] - px[i + w];
    sum += l; sq += l * l; n++;
  }
  const m = sum / n;
  return sq / n - m * m;
}

/** The sharpest frame within ±win of s (closer frames slightly preferred). Returns { time, gain }. */
export function sharpestNear(file, s, fps, win = 0.2) {
  const start = Math.max(0, s - win);
  const { frames, w, h } = grayFrames(file, start, win * 2 + 1 / fps);
  if (!frames.length) return { time: s, gain: 1 };
  const scores = frames.map((f, i) => { const t = start + i / fps; return { t, v: sharpness(f, w, h), d: Math.abs(t - s) }; });
  const atS = scores.reduce((b, x) => (x.d < b.d ? x : b));
  const best = scores.reduce((b, x) => (x.v * (1 - (0.35 * x.d) / win) > b.v * (1 - (0.35 * b.d) / win) ? x : b));
  return { time: +best.t.toFixed(3), gain: atS.v > 0 ? best.v / atS.v : 1 };
}

// ---------- footage graph ----------
const padBand = (v, rect, ground) => `pad=${v.W}:${v.H}:0:${rect.y}:color=${ground.replace("#", "0x")}`;
const fitFilter = (v, rect, ground, pad = true) => (rect.band
  ? `scale=${v.W}:${rect.h}:flags=lanczos,setsar=1${pad ? "," + padBand(v, rect, ground) : ""}`
  : `scale=${Math.ceil(rect.w)}:${Math.ceil(rect.h)}:flags=lanczos,setsar=1,crop=${v.W}:${v.H}:${Math.round(-rect.x)}:${Math.round(-rect.y)}`);

/** Piecewise zoom expression (on = output frame index) from punch and push moves (output times). */
export function zoomExpr(moves, fps) {
  const parts = [];
  for (const m of moves) {
    const a = (m.t0 * fps).toFixed(2), b = (m.t1 * fps).toFixed(2), len = ((m.t1 - m.t0) * fps).toFixed(2);
    if (m.type === "push") parts.push(`if(between(on,${a},${b}),${m.from ?? 1}+(${m.to ?? 1.12}-${m.from ?? 1})*((on-${a})/${len}),0)`);
    if (m.type === "punch") {
      const inF = (0.14 * fps).toFixed(2), outF = (0.22 * fps).toFixed(2), sc = m.scale ?? 1.3;
      // fast ease-out in (0.14 s), hold, ease back over the last 0.22 s
      parts.push(`if(between(on,${a},${b}),1+(${sc}-1)*min(1,1-pow(1-min(1,(on-${a})/${inF}),3))*min(1,(${b}-on)/${outF}),0)`);
    }
  }
  return parts.length ? `max(1,${parts.join("+")})` : "1";
}
export function focusExpr(moves, fps, axis) {
  let e = "0.5";
  for (const m of [...moves].reverse()) {
    const f = m.focus?.[axis] ?? 0.5;
    e = `if(between(on,${(m.t0 * fps).toFixed(2)},${(m.t1 * fps).toFixed(2)}),${f},${e})`;
  }
  return e;
}
/** Whole-frame shake (after the overlay, so captions shake too): decaying sines, deterministic. */
export function shakeExprs(shakes, v) {
  if (!shakes.length) return null;
  const amp = Math.max(...shakes.map((s) => s.amp ?? 24)) * (Math.min(v.W, v.H) / 1080);
  const term = (s, f, ph) => `between(t,${s.t0.toFixed(3)},${s.t1.toFixed(3)})*${((s.amp ?? 24) * (Math.min(v.W, v.H) / 1080)).toFixed(1)}*exp(-5.5*(t-${s.t0.toFixed(3)}))*sin(${f}*(t-${s.t0.toFixed(3)})+${ph})`;
  const dx = shakes.map((s) => term(s, 97, 0.3)).join("+"), dy = shakes.map((s) => term(s, 83, 1.7)).join("+");
  const m = Math.ceil(amp) + 2;
  return { pad: m, x: `${m}+(${dx})`, y: `${m}+(${dy})` };
}

/**
 * FFmpeg inputs and filter graph for one variant: one input per piece (seeked), fitted, concatenated,
 * then camera zoom. Returns { inputs: [...args], graph, out: label }.
 */
export function footageGraph({ file, pieces, v, rect, ground, fps, camera, srcFps }) {
  const inputs = [], chains = [];
  pieces.forEach((p, i) => {
    if (p.kind === "freeze") inputs.push("-ss", p.src0.toFixed(3), "-t", (2 / srcFps + 0.05).toFixed(3), "-i", file);
    else inputs.push("-ss", p.src0.toFixed(3), "-t", (p.src1 - p.src0 + 0.05).toFixed(3), "-i", file);
    // band outputs are padded after the camera, so a zoom stays inside the picture band
    const fit = fitFilter(v, rect, ground, false);
    // fps before tpad, and pad by frame count: webm inputs often report no frame rate, which breaks
    // duration-based padding; every piece must give exactly p.frames frames to stay in sync with the captions
    let c = `[${i}:v]setpts=PTS-STARTPTS`;
    if (p.kind === "freeze") c += `,trim=end_frame=1,${fit}`;
    else if (p.kind === "rewind") c += `,reverse,setpts=PTS/${p.speed},${fit},hue=s=0.6,eq=contrast=1.06`;
    else c += `,setpts=PTS/${p.speed},${fit}`;
    c += `,fps=${fps},tpad=stop_mode=clone:stop=${p.frames + 2},trim=end_frame=${p.frames},setpts=PTS-STARTPTS,format=yuv420p[p${i}]`;
    chains.push(c);
  });
  let graph = chains.join(";") + ";" + pieces.map((_, i) => `[p${i}]`).join("") + `concat=n=${pieces.length}:v=1:a=0[cat]`;
  const zooms = camera.filter((m) => m.type === "punch" || m.type === "push");
  const fw = v.W, fh = rect.band ? rect.h : v.H, pad = rect.band ? `,${padBand(v, rect, ground)}` : "";
  if (zooms.length) {
    graph += `;[cat]scale=${fw * 2}:${fh * 2}:flags=lanczos,zoompan=z='${zoomExpr(zooms, fps)}':x='(iw-iw/zoom)*${focusExpr(zooms, fps, 0)}':y='(ih-ih/zoom)*${focusExpr(zooms, fps, 1)}':d=1:s=${fw}x${fh}:fps=${fps}${pad}[foot]`;
  } else graph += `;[cat]${pad ? pad.slice(1) : "null"}[foot]`;
  return { inputs, graph, out: "foot" };
}

/** One still of the source at time s, fitted like the variant (for freeze panels and contrast samples). */
export function stillFitted(file, s, v, rect, ground, outFile) {
  run("ffmpeg", ["-v", "error", "-y", "-ss", s.toFixed(3), "-i", file, "-frames:v", "1", "-vf", fitFilter(v, rect, ground), "-q:v", "2", outFile]);
}

/** L* values of an RGB still (w×h raw) inside a pixel box, subsampled. */
export function lstarSamples(rgb, w, h, box, step = 3) {
  const out = [];
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const x0 = Math.max(0, Math.floor(box[0])), y0 = Math.max(0, Math.floor(box[1])), x1 = Math.min(w, Math.ceil(box[0] + box[2])), y1 = Math.min(h, Math.ceil(box[1] + box[3]));
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
    const i = (y * w + x) * 3, Y = 0.2126 * lin(rgb[i]) + 0.7152 * lin(rgb[i + 1]) + 0.0722 * lin(rgb[i + 2]);
    out.push(Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y);
  }
  return out;
}
export function rawRGB(jpg, w, h) { return run("ffmpeg", ["-v", "error", "-i", jpg, "-vf", `scale=${w}:${h}`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]).stdout; }

// ---------- audio ----------
/** Mono float samples of a file at `rate`. */
export function decodeAudio(file, rate = 22050, start = 0, dur = null) {
  const args = ["-v", "error", "-ss", String(start), "-i", file];
  if (dur) args.push("-t", String(dur));
  args.push("-ac", "1", "-ar", String(rate), "-f", "f32le", "-");
  const b = run("ffmpeg", args).stdout;
  return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.length / 4));
}

/** Onsets (seconds) by spectral-energy flux peaks: good enough to land captions on hits of the music. */
export function onsets(samples, rate = 22050, hop = 512, minGap = 0.22) {
  const n = Math.floor(samples.length / hop) - 1, env = new Float32Array(n);
  for (let i = 0; i < n; i++) { let e = 0; for (let j = 0; j < hop * 2 && i * hop + j < samples.length; j++) { const s = samples[i * hop + j]; e += s * s; } env[i] = Math.sqrt(e / (hop * 2)); }
  const flux = new Float32Array(n);
  for (let i = 1; i < n; i++) flux[i] = Math.max(0, env[i] - env[i - 1]);
  const out = [], win = Math.round((0.5 * rate) / hop);
  for (let i = 1; i < n - 1; i++) {
    let m = 0, c = 0;
    for (let k = Math.max(0, i - win); k < Math.min(n, i + win); k++) { m += flux[k]; c++; }
    m /= c;
    if (flux[i] > flux[i - 1] && flux[i] >= flux[i + 1] && flux[i] > m * 1.8 + 1e-4) {
      const t = (i * hop) / rate;
      if (!out.length || t - out[out.length - 1] >= minGap) out.push(+t.toFixed(3));
    }
  }
  return out;
}
/** Snap a time to the nearest onset within tol. */
export const snap = (t, beats, tol = 0.25) => { let b = null; for (const x of beats) if (Math.abs(x - t) <= tol && (b === null || Math.abs(x - t) < Math.abs(b - t))) b = x; return b ?? t; };

/** Integrated loudness (LUFS) and true peak of a file. */
export function measureLoudness(file) {
  const r = spawnSync("ffmpeg", ["-v", "info", "-nostats", "-i", file, "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json", "-f", "null", "-"], { maxBuffer: 1 << 28 });
  const txt = r.stderr.toString(), j = txt.slice(txt.lastIndexOf("{"), txt.lastIndexOf("}") + 1);
  try { return JSON.parse(j); } catch { return null; }
}
export { run };
