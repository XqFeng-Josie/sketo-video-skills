// sketo-shared lint-media 1.0.0 sha256:5fccf65b0998f9defb275fb1ef996822b7a48b08c2106997c85cab65982412df: copied from skills/_shared; edit there and re-sync
// The lint's only subprocesses: ffmpeg and ffprobe on PATH, for video frames (C1 on video), frozen
// frames (C6), loudness (C7) and file facts (C11). Image-only skills don't load this module, and the
// sync leaves it out of their copy unless they list "lint-media".
import { spawn } from "node:child_process";
import { extname } from "node:path";

function run(cmd, args, { maxBytes = 512 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    let p;
    try { p = spawn(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { reject(e); return; }
    const out = [], err = [];
    let n = 0;
    p.stdout.on("data", (d) => { n += d.length; if (n <= maxBytes) out.push(d); });
    p.stderr.on("data", (d) => err.push(d));
    p.on("error", (e) => reject(e.code === "ENOENT" ? new Error(`${cmd} was not found on PATH; install FFmpeg to check video and audio`) : e));
    p.on("close", (code) => resolve({ code, stdout: Buffer.concat(out), stderr: Buffer.concat(err).toString("utf8") }));
  });
}

/** Is ffmpeg (and ffprobe) available? */
export async function hasFfmpeg() {
  try { return (await run("ffmpeg", ["-hide_banner", "-version"])).code === 0 && (await run("ffprobe", ["-hide_banner", "-version"])).code === 0; } catch { return false; }
}

/** Duration, size, fps, codec, audio of a video or audio file. */
export async function probeMedia(path) {
  const r = await run("ffprobe", ["-v", "error", "-show_streams", "-show_format", "-of", "json", path]);
  if (r.code !== 0) throw new Error(`ffprobe couldn't read ${path}: ${r.stderr.trim().split("\n").pop()}`);
  const j = JSON.parse(r.stdout.toString("utf8"));
  const v = j.streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic), a = j.streams.find((s) => s.codec_type === "audio");
  const rate = (s) => { const [x, y] = String(s ?? "0/1").split("/").map(Number); return y ? Math.round((x / y) * 1000) / 1000 : null; };
  const ext = extname(path).slice(1).toLowerCase();
  return {
    kind: v ? "video" : "audio",
    container: ext === "m4v" || ext === "mov" ? "mp4" : ext,
    width: v?.width ?? null,
    height: v?.height ?? null,
    fps: v ? rate(v.avg_frame_rate) || rate(v.r_frame_rate) : null,
    codec: v?.codec_name ?? a?.codec_name ?? null,
    duration: Number(j.format?.duration ?? v?.duration ?? a?.duration) || null,
    hasAudio: !!a,
  };
}

/** One decoded frame (or a still image ffmpeg can read: JPEG, WebP) as RGBA. t in seconds; null for an image. */
export async function frameAt(path, t = null, { width, height } = {}) {
  const size = width && height ? { width, height } : await probeMedia(path);
  const args = ["-v", "error", ...(t != null ? ["-ss", String(t)] : []), "-i", path, "-frames:v", "1", "-f", "rawvideo", "-pix_fmt", "rgba", "-"];
  const r = await run("ffmpeg", args);
  if (r.code !== 0 || !r.stdout.length) throw new Error(`ffmpeg couldn't decode ${path}${t != null ? ` at ${t} s` : ""}: ${r.stderr.trim().split("\n").pop()}`);
  const w = size.width, h = size.height;
  if (r.stdout.length < w * h * 4) throw new Error(`ffmpeg returned a short frame for ${path}`);
  return { width: w, height: h, data: new Uint8Array(r.stdout.buffer, r.stdout.byteOffset, w * h * 4) };
}

/** Small grey thumbnails every 1/fps s, for the stillness test: [{ t, px }]. */
export async function grayThumbs(path, { fps = 4, w = 64, h = 36 } = {}) {
  const r = await run("ffmpeg", ["-v", "error", "-i", path, "-vf", `fps=${fps},scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]);
  if (r.code !== 0) throw new Error(`ffmpeg couldn't sample ${path}: ${r.stderr.trim().split("\n").pop()}`);
  const n = Math.floor(r.stdout.length / (w * h)), out = [];
  for (let i = 0; i < n; i++) out.push({ t: i / fps, px: r.stdout.subarray(i * w * h, (i + 1) * w * h) });
  return out;
}

/** ffmpeg freezedetect runs: [[start, end]] of at least `d` seconds. */
export async function freezeRuns(path, { noise = 0.003, d = 2.5 } = {}) {
  const r = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-vf", `freezedetect=n=${noise}:d=${d}`, "-map", "0:v:0", "-f", "null", "-"]);
  const starts = [...r.stderr.matchAll(/freeze_start:\s*([\d.]+)/g)].map((m) => +m[1]);
  const ends = [...r.stderr.matchAll(/freeze_end:\s*([\d.]+)/g)].map((m) => +m[1]);
  return starts.map((s, i) => [s, ends[i] ?? null]);
}

/** EBU R128 integrated loudness (LUFS) and true peak (dBTP). */
export async function loudness(path) {
  const r = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-map", "0:a:0", "-af", "ebur128=peak=true", "-f", "null", "-"]);
  const tail = r.stderr.slice(r.stderr.lastIndexOf("Summary:"));
  const I = /I:\s*(-?[\d.]+|-inf)\s*LUFS/.exec(tail), TP = /Peak:\s*(-?[\d.]+|-inf)\s*dBFS/.exec(tail);
  if (!I) throw new Error(`ffmpeg couldn't measure loudness of ${path}`);
  const num = (m) => (m ? (m[1] === "-inf" ? -Infinity : +m[1]) : null);
  return { integrated: num(I), truePeak: num(TP) };
}
