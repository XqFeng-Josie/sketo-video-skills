// Reads the user's files: what each one is, and copies the film can use. Originals are only ever read.
import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";
const run = (cmd, a) => spawnSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 26 }), RAW = [".heic", ".heif", ".tif", ".tiff"];

export function probe(file) {
  const r = run("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,width,height,avg_frame_rate,duration,color_transfer,color_space:format=duration:stream_side_data=rotation:stream_tags=rotate", "-of", "json", file]); let j; try { j = JSON.parse(r.stdout); } catch { return null; } const s = j.streams?.find((x) => x.codec_type === "video" && x.width); if (!s) return null;
  const turn = Math.abs(s.side_data_list?.find((d) => d.rotation != null)?.rotation ?? 0) % 180 === 90, [a, b] = String(s.avg_frame_rate ?? "0/1").split("/").map(Number), photo = [...RAW, ".jpg", ".jpeg", ".png", ".webp", ".avif", ".bmp"].includes(extname(file).toLowerCase());
  return { w: turn ? s.height : s.width, h: turn ? s.width : s.height, seconds: photo ? 0 : +(s.duration ?? j.format?.duration ?? 0) || +(j.format?.duration ?? 0) || 0, fps: a && b ? a / b : 30, sound: j.streams.some((x) => x.codec_type === "audio"), hdr: ["smpte2084", "arib-std-b67"].includes(s.color_transfer), space: s.color_space };
}
/** Pictures Chrome can't open are turned into PNG first. */
export function readable(file, tmp, i) { if (!RAW.includes(extname(file).toLowerCase())) return file; const to = join(tmp, `in-${i}.png`); let r = process.platform === "darwin" ? run("sips", ["-s", "format", "png", file, "--out", to]) : { status: 1 }; if (r.status) r = run("ffmpeg", ["-y", "-v", "error", "-i", file, "-frames:v", "1", to]); if (r.status) throw new Error(`${file} can't be opened. Save it as JPG or PNG`); return to; }
// Video is stored with one set of color weights and JPEG with another; without saying so, greens and reds shift. By way of RGB is much the quickest.
const weights = (p) => (p.space && !["unknown", "reserved", "gbr"].includes(p.space) ? "auto" : p.h >= 720 || p.w >= 1280 ? "bt709" : "bt601"), jpeg = (p, size) => `scale=${size}:flags=lanczos:in_color_matrix=${weights(p)},format=gbrp,scale=out_color_matrix=bt601:out_range=pc,format=yuvj444p`;
const later = (a) => new Promise((ok) => { const c = spawn("ffmpeg", ["-y", "-v", "error", "-nostdin", ...a], { stdio: ["ignore", "ignore", "pipe"] }); let err = ""; c.stderr.on("data", (d) => { err += d; }); c.on("error", (e) => ok({ status: 1, err: e.message })); c.on("close", (status) => ok({ status, err: err.trim() })); });
/** Runs the jobs, `most` at a time, and keeps their order. */
export async function several(jobs, most = 4) { const out = [], todo = jobs.map((j, i) => [j, i]); await Promise.all(Array.from({ length: Math.min(most, todo.length) }, async () => { for (let t; (t = todo.shift()); ) out[t[1]] = await t[0](); })); return out; }
/** How many of a clip's pictures a second are of use when it plays at `speed`: a 60-a-second clip in a 30-a-second film needs every other one. */
export function useful(fps, speed, film = 30) { let f = Math.min(120, Math.max(5, fps || 30)); while ((f / 2) * speed >= film * 0.98) f /= 2; return f; }
/** The stretch of a clip the film uses, as numbered pictures. */
export async function frames(s, dir, wide, speed = 1) {
  mkdirSync(dir, { recursive: true }); const fps = useful(s.fps, speed), r = await later(["-ss", String(Math.max(0, s.from)), "-t", String(s.to - s.from + 1.5 / fps), "-i", s.file, "-an", "-vf", `fps=${fps},${jpeg(s, `'min(${2 * Math.round(wide / 2)},iw)':-2`)}`, "-q:v", "2", join(dir, "%05d.jpg")]), n = readdirSync(dir).filter((f) => f.endsWith(".jpg")).length;
  if (r.status || !n) throw new Error(`no pictures could be read from ${s.file} between ${s.from} and ${s.to} s${r.err ? `: ${r.err.split("\n").at(-1)}` : ""}`); return { n, fps };
}
/** One picture of a file at second t (nothing for a photo), `w` wide, as a JPEG. */
export const still = async (p, file, t, w, to) => !(await later([...(t ? ["-ss", String(t)] : []), "-i", file, "-frames:v", "1", "-vf", jpeg(p, `${w}:-2`), "-q:v", "2", to])).status;
/** Which seconds of a clip to look at: spread over all of it, over a stretch (from, to), or the ones named in `at` ("3, 4.5"). */
export function moments(seconds, { at, from, to, times } = {}) {
  const num = (v, k) => { const n = Number(v); if (!Number.isFinite(n) || n < 0) throw new Error(`"--${k}" must be in seconds, for example --${k} 3.5`); if (n > seconds) throw new Error(`"--${k} ${v}": the clip is only ${seconds.toFixed(1)} s long`); return n; }; if (at != null) return String(at).split(",").map((v) => num(v.trim() || "?", "at"));
  const n = Math.min(24, Math.max(2, Math.round(Number(times ?? 6)) || 6)); if (from == null && to == null) return Array.from({ length: n }, (_, k) => +((seconds * (k + 0.5)) / n).toFixed(3)); const a = num(from ?? 0, "from"), b = to == null ? Math.max(a, seconds - 0.05) : num(to, "to"); if (b <= a) throw new Error('"--to" must come after "--from"'); return Array.from({ length: n }, (_, k) => +(a + ((b - a) * k) / (n - 1)).toFixed(3));
}
