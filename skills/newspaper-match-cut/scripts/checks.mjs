// The quality checks. Each returns { id, ok, warn?, detail }; a failed one makes the build exit 3.
import { spawnSync } from "node:child_process";
import { contrast } from "./looks.mjs";

export const GRID = (W, H) => (W >= H ? [Math.round((12 * W) / H), 12] : [12, Math.round((12 * H) / W)]); // cells a twelfth of the short side: larger than a letter, smaller than a headline
export const FLASH = { share: 0.25, aim: 0.215 }; // the most of the picture that may flash more than three times in a second
const lin = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });

/** Share of the picture that flashes more than 3 times within a second. frames: brightness grids (relative luminance), one per frame. */
export function flashing(frames, fps = 30) {
  const n = frames.length, cells = frames[0]?.length ?? 0, hits = Array.from({ length: n }, () => new Uint8Array(cells));
  for (let c = 0; c < cells; c++) { let dir = 0; for (let i = 1; i < n; i++) { let lo = Infinity, hi = -Infinity; for (let j = Math.max(0, i - 3); j < i; j++) { lo = Math.min(lo, frames[j][c]); hi = Math.max(hi, frames[j][c]); } const v = frames[i][c];
    if (dir <= 0 && v - lo >= 0.1 && lo < 0.8) { hits[i][c] = 1; dir = 1; } else if (dir >= 0 && hi - v >= 0.1 && v < 0.8) { hits[i][c] = 1; dir = -1; } } }
  let share = 0, at = 0; const sum = new Uint16Array(cells);
  for (let i = 0; i < n; i++) { let over = 0; for (let c = 0; c < cells; c++) { sum[c] += hits[i][c]; if (i >= fps) sum[c] -= hits[i - fps][c]; if (sum[c] > 6) over++; } if (over / cells > share) { share = over / cells; at = i / fps; } }
  return { share, at };
}
/** Brightness grids of a finished film: made linear at a quarter of its size first, so print isn't counted darker than it is. */
export function filmGrids(file, [gw, gh], [W, H]) {
  const w = Math.round(W / 4), h = Math.round(H / 4), r = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-vf", `scale=${w}:${h}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 2 ** 31 - 1 }), px = r.stdout ?? Buffer.alloc(0), size = w * h * 3, out = [];
  const cell = new Uint16Array(w * h), n = new Float64Array(gw * gh); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = Math.floor((y * gh) / h) * gw + Math.floor((x * gw) / w); cell[y * w + x] = c; n[c]++; }
  for (let o = 0; o + size <= px.length; o += size) { const g = new Float64Array(gw * gh); for (let i = 0; i < cell.length; i++) g[cell[i]] += 0.2126 * lin[px[o + i * 3]] + 0.7152 * lin[px[o + i * 3 + 1]] + 0.0722 * lin[px[o + i * 3 + 2]]; for (let i = 0; i < g.length; i++) g[i] /= n[i]; out.push(g); }
  return out;
}

export function checkFlash(frames, note = "") {
  const { share, at } = flashing(frames), pc = `${Math.round(share * 100)}%`;
  return share <= FLASH.share ? { id: "flashing", ok: true, detail: `at most ${pc} of the picture flashes more than three times in a second (limit ${FLASH.share * 100}%)${note}. Fast cutting can still bother some people: say so where you post it` }
    : { id: "flashing", ok: false, detail: `${pc} of the picture flashes more than three times in a second around ${at.toFixed(1)} s (limit ${FLASH.share * 100}%). Set "pace": 3, or use fewer banner and head lines in a row` };
}
export function checkLock(sets, W) {
  const worst = sets.reduce((a, b) => (b.off > a.off ? b : a), sets[0]), lim = W * 0.0026, move = Math.max(...sets.map((s) => Math.max(Math.abs(s.dx), Math.abs(s.dy), Math.abs(s.dw))));
  const gone = sets.filter((s) => s.seen === false); if (gone.length) return { id: "phrase-lock", ok: false, detail: `the phrase can't be seen on ${gone.length} page${gone.length > 1 ? "s" : ""} (${gone.slice(0, 4).map((s) => s.where).join(", ")}). Shorten those lines; if that doesn't help it is a bug in the skill` };
  if (move > 1.5) return { id: "phrase-lock", ok: false, detail: `the phrase moves by ${move.toFixed(1)} px between pages. This is a bug in the skill; report it` };
  return worst.off <= lim ? { id: "phrase-lock", ok: true, detail: `the phrase sits on the same spot at the same size on all ${sets.length} pages; its words line up within ${worst.off.toFixed(1)} px` }
    : { id: "phrase-lock", ok: true, warn: true, detail: `the phrase holds its place, but a word inside it is ${worst.off.toFixed(1)} px off on one page (its letters are too different between the typefaces). A longer or plainer phrase lines up better` };
}
export function checkRead(sets) {
  const slow = sets.filter((s) => s.slow && s.cut > 1), all = sets.filter((s) => s.display), cutOff = all.filter((s) => s.cut > 1), small = sets.filter((s) => !s.display), lost = small.filter((s) => s.cut > 1);
  if (slow.length) return { id: "readable", ok: false, detail: `a page people have time to read runs out of the picture: ${slow.map((s) => `${s.where} "${s.text}" (${Math.round(s.cut)} px)`).join("; ")}. Shorten it, or break it with | (the phrase on its own line)` };
  return { id: "readable", ok: true, warn: cutOff.length > all.length * 0.15, detail: `every held page and the last page read whole${cutOff.length ? `; ${cutOff.length} of ${all.length} fast headlines run out of the picture (${cutOff.slice(0, 4).map((s) => s.where).join(", ")}): shorten them or add |` : `, and so do all ${all.length} headlines`}; ${small.length - lost.length} of ${small.length} small-print sentences are whole in the picture${lost.length > small.length * 0.3 ? " (shorter ones fit more often)" : ""}` };
}
export function checkType(fs, W, H, look) {
  const share = fs / Math.min(W, H), ratio = contrast(look.ink, look.stroke === "marker" ? look.mark : look.papers[0]);
  return { id: "phrase-size", ok: true, warn: share < 0.075, detail: `the phrase is set at about ${Math.round(fs)} px (${(share * 100).toFixed(0)}% of the short side), ${ratio.toFixed(1)}:1 against ${look.stroke === "marker" ? "the marker" : "the paper"}${share < 0.075 ? ". That is small for a phone: a shorter phrase is set larger" : ""}` };
}
export function checkSound({ I, peak }, want) {
  const ok = I != null && Math.abs(I - want) <= 1.6 && peak <= -0.8; return { id: "sound", ok, detail: I == null ? "no sound was measured" : `${I} LUFS, peak ${peak} dBFS (target ${want} ±1.5 LUFS, peak below -0.8)` };
}
export function checkBeats(c, beat, bpm) {
  const marks = c.seg.filter((s, i) => i && (s.what !== "fast" || c.seg[i - 1].what !== "fast")).map((s) => s.from), grid = Array.from({ length: c.landBeat + 40 }, (_, n) => beat(n)).filter((x) => x != null), worst = Math.max(...marks.map((f) => Math.min(...grid.map((g) => Math.abs(g - f)))));
  return { id: "beats", ok: worst <= 0.75, detail: `${marks.length} turns (every hold, every restart, the landing) fall within ${Math.round((worst / 30) * 1000)} ms of a beat of the song (${bpm.toFixed(0)} bpm)` };
}
export function checkFilm(grids, frames, dur, total) {
  const black = grids.findIndex((g) => g.reduce((a, b) => a + b, 0) / g.length < 0.05);
  if (grids.length !== total) return { id: "film", ok: false, detail: `the film has ${grids.length} frames, ${total} were drawn. Build it again` };
  if (black >= 0) return { id: "film", ok: false, detail: `frame ${black} is black. Build it again` };
  return { id: "film", ok: true, detail: `${grids.length} frames, ${dur.toFixed(1)} s, no black or missing frame` };
}
export const report = (title, meta, checks, files) => `# Quality report: ${title}\n\n${meta.map((m) => `- ${m}`).join("\n")}\n\n| Check | Result | Detail |\n|---|---|---|\n${checks.map((c) => `| ${c.id} | ${c.ok ? (c.warn ? "warn" : "pass") : "FAIL"} | ${c.detail.replace(/\|/g, "\\|")} |`).join("\n")}\n\nFiles:\n${files.map((f) => `- ${f}`).join("\n")}\n`;
