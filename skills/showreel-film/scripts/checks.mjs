// The quality checks. Each returns { id, ok, warn?, detail }; a failed one makes the build exit 3.
import { spawnSync } from "node:child_process";

export const GRID = (W, H) => (W >= H ? [Math.round((12 * W) / H), 12] : [12, Math.round((12 * H) / W)]);
export const FLASH = 0.25; // the most of the picture that may flash more than three times in a second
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
/** Brightness grids of a finished film. */
export function filmGrids(file, [gw, gh], [W, H]) {
  const w = Math.round(W / 4), h = Math.round(H / 4), r = spawnSync("ffmpeg", ["-v", "error", "-nostdin", "-i", file, "-vf", `scale=${w}:${h}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: 2 ** 31 - 1 }), px = r.stdout ?? Buffer.alloc(0), size = w * h * 3, out = [];
  const cell = new Uint16Array(w * h), n = new Float64Array(gw * gh); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = Math.floor((y * gh) / h) * gw + Math.floor((x * gw) / w); cell[y * w + x] = c; n[c]++; }
  for (let o = 0; o + size <= px.length; o += size) { const g = new Float64Array(gw * gh * 3); for (let i = 0; i < cell.length; i++) for (let k = 0; k < 3; k++) g[cell[i] * 3 + k] += lin[px[o + i * 3 + k]]; for (let i = 0; i < n.length; i++) for (let k = 0; k < 3; k++) g[i * 3 + k] /= n[i]; out.push(g); }
  return out;
}
export const light = (g) => Float64Array.from({ length: g.length / 3 }, (_, i) => 0.2126 * g[i * 3] + 0.7152 * g[i * 3 + 1] + 0.0722 * g[i * 3 + 2]);

export function checkFlash(frames) {
  const { share, at } = flashing(frames), pc = `${Math.round(share * 100)}%`; return share <= FLASH ? { id: "flashing", ok: true, detail: `at most ${pc} of the picture flashes more than three times in a second (limit ${FLASH * 100}%)` } : { id: "flashing", ok: false, detail: `${pc} of the picture flashes more than three times in a second around ${at.toFixed(1)} s (limit ${FLASH * 100}%). Use a longer "step" there, or put pieces of similar brightness side by side` };
}
/** Every hard cut must be the biggest change of picture within two frames either side of its beat. */
export function checkCuts(grids, list) {
  const diff = (f) => { const a = grids[f - 1], b = grids[f]; if (!a || !b) return 0; let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(Math.sqrt(a[i]) - Math.sqrt(b[i])); return s / a.length; }; const off = []; let seen = 0;
  for (const c of list) { const d = [-2, -1, 0, 1, 2].map((k) => diff(c.f + k)), top = Math.max(...d); if (top < 0.03) continue; seen++; if (d[2] < top * 0.98) off.push(`${c.what} (${d.indexOf(top) - 2} frames)`); }
  return off.length ? { id: "cuts", ok: false, detail: `${off.length} of ${seen} cuts miss their beat: ${off.slice(0, 5).join(", ")}. This is a bug in the skill; report it` } : { id: "cuts", ok: true, detail: `all ${seen} cuts fall exactly on the frame of their beat` };
}
export function checkSharp(enlarged, pieces) {
  const l = Object.entries(enlarged).map(([i, k]) => ({ id: pieces[i].id, k })).filter((x) => x.k > 1.5).sort((a, b) => b.k - a.k), bad = l.filter((x) => x.k > 3), say = (a) => a.slice(0, 6).map((x) => `${x.id} ×${x.k.toFixed(1)}`).join(", ");
  if (bad.length) return { id: "sharp", ok: false, detail: `enlarged so much that it will look blurred: ${say(bad)}. Use a larger file, or give it a smaller part (pile, columns, wall, collage)` }; return { id: "sharp", ok: true, warn: l.length > 0, detail: l.length ? `a little soft, because the file is smaller than its place: ${say(l)}` : "every piece is shown at its own size or smaller" };
}
export function checkType(sizes, S) { const small = sizes.filter((x) => x.size < S * 0.055), n = sizes.length; return { id: "type", ok: true, warn: small.length > 0, detail: small.length ? `small for a phone: ${small.map((x) => `scenes[${x.i}] ${Math.round(x.size)} px`).join(", ")}. Shorten the line, or split it with |` : `all ${n} lines of big type are at least ${Math.round(Math.min(...sizes.map((x) => x.size)))} px and fit inside the frame` }; }
export function checkSound({ I, peak }, want) { const ok = I != null && Math.abs(I - want) <= 1.6 && peak <= -0.8; return { id: "sound", ok, detail: I == null ? "no sound was measured" : `${I} LUFS, peak ${peak} dBFS (target ${want} ±1.5 LUFS, peak below -0.8)` }; }
export function checkFilm(n, want, dur) { return n === want ? { id: "film", ok: true, detail: `${n} frames, ${dur.toFixed(1)} s, none missing` } : { id: "film", ok: false, detail: `the film has ${n} frames, ${want} were drawn. Build it again` }; }
export const report = (title, meta, checks, files) => `# Quality report: ${title}\n\n${meta.map((m) => `- ${m}`).join("\n")}\n\n| Check | Result | Detail |\n|---|---|---|\n${checks.map((c) => `| ${c.id} | ${c.ok ? (c.warn ? "warn" : "pass") : "FAIL"} | ${c.detail.replace(/\|/g, "\\|")} |`).join("\n")}\n\nFiles:\n${files.map((f) => `- ${f}`).join("\n")}\n`;
