// Opens the user's files: what each one is, and a copy the film can use. Originals are only ever read.
import { spawnSync } from "node:child_process";
import { mkdirSync, readdirSync } from "node:fs";
import { extname, join } from "node:path";

export const LONGEST = 12; // seconds of a clip the film can use at most
const run = (cmd, a) => spawnSync(cmd, a, { encoding: "utf8", maxBuffer: 1 << 26 });
export function probe(file) {
  const r = run("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,nb_frames,duration,avg_frame_rate:format=duration:stream_side_data=rotation", "-of", "json", file]); let j; try { j = JSON.parse(r.stdout); } catch { return null; } const s = j.streams?.[0]; if (!s?.width) return null;
  const turn = Math.abs(s.side_data_list?.find((d) => d.rotation != null)?.rotation ?? 0) % 180 === 90; return { w: turn ? s.height : s.width, h: turn ? s.width : s.height, seconds: +(s.duration ?? j.format?.duration ?? 0) || 0 };
}
/** Files Chrome can't open are turned into PNG first. */
export function readable(p, tmp, i) { if (![".heic", ".heif", ".tif", ".tiff"].includes(extname(p.file).toLowerCase())) return p.file; const to = join(tmp, `in-${i}.png`); let r = run("ffmpeg", ["-y", "-v", "error", "-i", p.file, "-frames:v", "1", to]); if (r.status && process.platform === "darwin") r = run("sips", ["-s", "format", "png", p.file, "--out", to]); if (r.status) throw new Error(`${p.id}: FFmpeg can't open ${p.file}. Save it as JPG or PNG`); return to; }
/** The part of a clip the film needs, as one picture a frame. */
export function frames(p, tmp, i, fps, need, wide) {
  const dir = join(tmp, `clip-${i}`), info = probe(p.file); if (!info) throw new Error(`${p.id}: FFmpeg can't open ${p.file}`); mkdirSync(dir, { recursive: true }); const start = Math.min(p.start ?? 0, Math.max(0, info.seconds - 0.5));
  const r = run("ffmpeg", ["-y", "-v", "error", "-ss", String(start), "-t", String(Math.min(LONGEST, need)), "-i", p.file, "-vf", `fps=${fps},scale='min(${wide},iw)':-2:flags=lanczos`, "-q:v", "2", join(dir, "%04d.jpg")]); const n = readdirSync(dir).filter((f) => f.endsWith(".jpg")).length; if (r.status || !n) throw new Error(`${p.id}: no pictures could be read from ${p.file} at ${start} s`); return { dir, n };
}
