// sketo-shared blend 1.0.0 sha256:c6efb76f9879aec3016669139e56be1fd502a493aff49f21ac6871b10fcb96e7: copied from skills/_shared; edit there and re-sync
// Finds Blender on this machine, has it draw a scene's frames, and makes a film of them with FFmpeg.
// Contacts nothing: when Blender is missing, setup() says what to type.
import { execFileSync, spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, writeFileSync, writeSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const VERSION = "5.3.1", PYTHON = "3.13";
const PLAYER = join(dirname(fileURLToPath(import.meta.url)), "player.py");
const name = (n) => `${String(n).padStart(5, "0")}.png`;

/** The three things it asks the environment for, and nothing else. */
const asked = () => ({ BLENDER_PATH: process.env.BLENDER_PATH, XDG_CACHE_HOME: process.env.XDG_CACHE_HOME, LOCALAPPDATA: process.env.LOCALAPPDATA });
/** Where the bpy package lives, once for every project: it takes about 760 MB. */
export const home = (env = asked(), platform = process.platform) => join(platform === "win32" ? env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local") : env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "sketo", `blender-${VERSION}`);
const python = (folder, platform = process.platform) => (platform === "win32" ? `${folder}\\Scripts\\python.exe` : join(folder, "bin", "python"));

function apps(platform = process.platform) {
  if (platform === "darwin") return ["/Applications/Blender.app/Contents/MacOS/Blender", join(homedir(), "Applications/Blender.app/Contents/MacOS/Blender")];
  if (platform === "win32") { const at = "C:\\Program Files\\Blender Foundation"; return existsSync(at) ? readdirSync(at).sort().reverse().map((d) => join(at, d, "blender.exe")) : []; }
  return ["/usr/bin/blender", "/usr/local/bin/blender", "/snap/bin/blender"];
}

/** BLENDER_PATH (the app, or a Python that has bpy), then our own bpy, then the app in its usual place. */
export function findRenderer(env = asked()) {
  const said = env.BLENDER_PATH;
  if (said) { if (!existsSync(said)) throw new Error(`BLENDER_PATH points to ${said}, and nothing is there`); return { path: said, kind: /^python/i.test(basename(said)) ? "bpy" : "app" }; }
  const own = python(home(env)); if (existsSync(own)) return { path: own, kind: "bpy" };
  const app = apps().find((p) => existsSync(p)); return app ? { path: app, kind: "app" } : null;
}

/** What to type when there is no Blender yet. */
export function setup(platform = process.platform, arch = process.arch) {
  const at = home(asked(), platform), py = python(at, platform);
  if (platform === "darwin" && arch === "x64") return `Blender isn't here yet, and its Python package has no build for Intel Macs.\nInstall the free app from https://www.blender.org/download/ (5.0 or newer) and run this again.`;
  return `Blender isn't here yet. This installs it as a Python package, once for every project (255 MB to download, about 760 MB on disk):\n\n  uv venv --python ${PYTHON} "${at}"\n  uv pip install --python "${py}" bpy==${VERSION}\n\nWithout uv: https://docs.astral.sh/uv/ has a one-line installer. If that version has left PyPI, add --extra-index-url https://download.blender.org/pypi/\nThe free Blender app (5.0 or newer, https://www.blender.org/download/) works too: install it, or set BLENDER_PATH to it.`;
}

/** Frames still to draw. Frames of an older version of the scene are thrown away first. */
export function todo(out, frames, id) {
  const mark = join(out, "scene.id"), mine = (f) => /^(half-)?\d{5}\.png$/.test(f);
  mkdirSync(out, { recursive: true });
  if (!existsSync(mark) || readFileSync(mark, "utf8") !== id) { for (const f of readdirSync(out)) if (mine(f)) rmSync(join(out, f)); writeFileSync(mark, id); }
  return Array.from({ length: frames }, (_, n) => n).filter((n) => !existsSync(join(out, name(n))));
}

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
/** Two lanes, so that a quick look never waits for a whole film. */
export const lane = (frames) => join(tmpdir(), `sketo-blender-${frames > 12 ? "film" : "still"}.lock`);
/** One Blender at a time in each lane: two films share the graphics chip and both take twice as long. */
export async function turn(file, log, wait = 2000) {
  for (let said = false; ; ) {
    try { const f = openSync(file, "wx"); writeSync(f, String(process.pid)); closeSync(f); break; } catch (e) { if (e.code !== "EEXIST") throw e; }
    let pid = 0; try { pid = Number(readFileSync(file, "utf8").trim() || 0); } catch { continue; }
    if (pid && !alive(pid)) { rmSync(file, { force: true }); continue; }
    if (!said) { log("Another film is being drawn on this machine. Waiting for it to finish."); said = true; }
    await new Promise((r) => setTimeout(r, wait));
  }
  const free = () => { try { if (readFileSync(file, "utf8") === String(process.pid)) rmSync(file); } catch { /* already gone */ } };
  process.once("exit", free);
  return () => { process.off("exit", free); free(); };
}

const time = (s) => (s < 90 ? `${Math.max(1, Math.round(s))} s` : `${Math.round(s / 60)} min`);

/**
 * Draws a saved scene. frames: which ones (default: all that are missing in `out`). scale 0.5 draws at half size.
 * Safe to stop and start again: it carries on where it was.
 */
export async function render(scene, { out, frames, scale = 1, samples = 0, log = console.log } = {}) {
  const tool = findRenderer();
  if (!tool) throw new Error(setup());
  const info = JSON.parse(readFileSync(join(scene, "scene.json"), "utf8")), id = `${readFileSync(join(scene, "scene.id"), "utf8")} ${scale} ${samples}`;
  const need = todo(out, info.frames, id), list = frames ? frames.filter((n) => need.includes(n)) : need;
  if (!list.length) return { drawn: 0, seconds: 0 };
  const free = await turn(lane(list.length), log), began = Date.now(), tail = [];
  try {
    await new Promise((ok, no) => {
      const args = [scene, "--out", out, "--frames", list.join(","), "--scale", String(scale), "--samples", String(samples)];
      const p = spawn(tool.path, tool.kind === "bpy" ? ["-W", "ignore", PLAYER, ...args] : ["-b", "--factory-startup", "-P", PLAYER, "--", ...args], { stdio: ["ignore", "pipe", "pipe"] });
      let rest = "", drawn = 0, done = false, first = 0;
      const stop = () => p.kill(); process.once("exit", stop);
      const read = (chunk) => {
        const lines = (rest + chunk).split("\n"); rest = lines.pop();
        for (const l of lines) {
          if (l.startsWith("@done")) done = true;
          else if (l.startsWith("@frame")) {
            drawn++; if (drawn === 1) first = Date.now();
            if (list.length > 12 && (drawn === 6 || drawn % 48 === 0)) log(`  ${drawn} of ${list.length} frames, about ${time(((Date.now() - first) / 1000 / (drawn - 1)) * (list.length - drawn))} left`);
          } else if (!l.startsWith("@") && l.trim()) { tail.push(l); if (tail.length > 30) tail.shift(); }
        }
      };
      p.stdout.setEncoding("utf8").on("data", read); p.stderr.setEncoding("utf8").on("data", read);
      p.on("error", no);
      p.on("close", (code) => { process.off("exit", stop); done && !code ? ok() : no(new Error(`Blender stopped after ${drawn} of ${list.length} frames (${code === null ? "killed" : `code ${code}`}).\n${tail.slice(-12).join("\n")}`)); });
    });
  } finally { free(); }
  return { drawn: list.length, seconds: (Date.now() - began) / 1000 };
}

/** One picture at a time in seconds, saved where you say. */
export async function still(scene, t, file, { scale = 1, samples = 0, log = console.log } = {}) {
  const info = JSON.parse(readFileSync(join(scene, "scene.json"), "utf8")), n = Math.min(info.frames - 1, Math.round(t * info.fps)), out = `${file}.frames`;
  await render(scene, { out, frames: [n], scale, samples, log });
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, readFileSync(join(out, name(n)))); rmSync(out, { recursive: true, force: true });
  return file;
}

const ffmpeg = (args, opt = {}) => execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", ...args], { maxBuffer: 1 << 28, ...opt });
/** Frames, and a WAV if there is one, to an MP4 that plays anywhere. */
export function encode(frames, file, { fps = 24, audio, crf = 18 } = {}) {
  mkdirSync(dirname(file), { recursive: true });
  ffmpeg(["-framerate", String(fps), "-i", join(frames, "%05d.png"), ...(audio ? ["-i", audio] : []), "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "slow", "-crf", String(crf), "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", ...(audio ? ["-c:a", "aac", "-b:a", "192k", "-aac_tns", "0", "-aac_pns", "0"] : []), "-movflags", "+faststart", file]);
  return file;
}
/** Two pictures a second on one sheet, to look a film over. */
export function sheet(film, file, { every = 0.5, across = 5, width = 384 } = {}) {
  const seconds = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", film], { encoding: "utf8" })), rows = Math.ceil(Math.max(1, Math.floor(seconds / every)) / across);
  ffmpeg(["-i", film, "-vf", `fps=${1 / every},scale=${width}:-2:out_color_matrix=bt601:out_range=pc,tile=${across}x${rows}:padding=4`, "-frames:v", "1", "-update", "1", file]); return file;
}

/** Which numbers stand out from both neighbours. moves[i] is how much the picture changed into frame i + 1. */
export const jumps = (moves) => moves.flatMap((v, i) => (i && i < moves.length - 1 && v > Math.max(moves[i - 1], moves[i + 1]) * 1.8 + 0.4 ? [i + 1] : []));
/** Measures a film: frames where the picture jumps, and how much of it is burnt out to white at worst. */
export function measure(film) {
  const w = 160, h = 90, raw = ffmpeg(["-i", film, "-vf", `scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"]), n = raw.length / (w * h), moves = []; let burnt = 0, at = 0;
  for (let f = 0; f < n; f++) {
    let d = 0, hot = 0; const a = f * w * h;
    for (let i = 0; i < w * h; i++) { if (f) d += Math.abs(raw[a + i] - raw[a + i - w * h]); if (raw[a + i] >= 253) hot++; }
    if (f) moves.push(d / (w * h)); if (hot / (w * h) > burnt) { burnt = hot / (w * h); at = f; }
  }
  return { frames: n, jumps: jumps(moves), burnt, burntAt: at };
}
