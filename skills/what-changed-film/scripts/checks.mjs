// The checks on the drawn film. Pure: they take measurements, never a browser. Each returns plain sentences.
const hit = (a, b, m = 0) => a.x0 < b.x1 - m && b.x0 < a.x1 - m && a.y0 < b.y1 - m && b.y0 < a.y1 - m;
/** One sampled moment: words against the frame, each other and the pieces; pieces against the frame. A piece counts once
 *  it has come to rest, so things may fly in and out. rest: a Map kept between calls. */
export function layoutProblems({ text, pieces, moving, clocks = [] }, W, H, t, rest = new Map()) {
  const bad = [], S = Math.min(W, H), sec = `${t.toFixed(1)} s`, still = pieces.filter((p) => { const q = rest.get(p.id), d = q ? Math.max(Math.abs(p.x0 - q.x0), Math.abs(p.x1 - q.x1), Math.abs(p.y0 - q.y0), Math.abs(p.y1 - q.y1)) : 99; return d < 5 && !moving; });
  rest.clear(); for (const p of pieces) rest.set(p.id, p);
  for (const x of text) {
    if (x.x0 < W * 0.03 || x.x1 > W * 0.985 || x.y0 < H * 0.03 || x.y1 > H * 0.975) bad.push(`"${x.text}" is cut off or too close to the edge (${sec})`);
    if (x.size < S * 0.031) bad.push(`"${x.text}" is set at ${x.size} px; at least ${Math.ceil(S * 0.031)} is readable`);
    for (const y of text) if (x !== y && x.text < y.text && (x.layer === y.layer || !moving) && x.settled && y.settled && hit(x, y, 6)) bad.push(`"${x.text}" lies on "${y.text}" (${sec})`);
    if (x.settled) for (const p of still) if (hit(x, p, 14)) bad.push(`"${x.text}" lies on ${p.name} (${sec})`);
  }
  for (const c of clocks) if (!/^\d+(\.\d+)?$/.test(c.shown) || c.shown > c.value + c.lead + 1e-6 || c.value - c.shown > c.slack) bad.push(`a clock shows ${c.shown || "nothing"} when ${c.value.toFixed(1)} has passed (${sec})`);
  for (const p of still) if (p.x0 < -4 || p.x1 > W + 4 || p.y0 < -4 || p.y1 > H + 4) bad.push(`${p.name} runs out of the frame (${sec})`);
  return bad;
}
/** Each headline must be on screen long enough to read, and no stretch may go without one. */
export function wordProblems(words, dur, need, clear = {}) {
  const bad = [], hs = words.filter((w) => w.role === "headline" || w.role === "end").map((w) => [w.t[0], Math.min(w.t[1], dur), w]).sort((a, b) => a[0] - b[0]);
  for (const [a, b, w] of hs) { const n = need(w.text), have = b - Math.max(0, a); if (have < n - 0.05 && !clear[w.text]) bad.push(`"${w.text.replace(/`/g, "")}" is on screen for ${have.toFixed(1)} s; reading it takes ${n.toFixed(1)} s`); }
  let end = 0; for (const [a, b] of hs) { if (a - end > 0.7) bad.push(`no headline from ${end.toFixed(1)} s to ${a.toFixed(1)} s`); end = Math.max(end, b); }
  return bad;
}
/** How much of the wall has something on it, 0 to 1. */
export function covered(grid) { const s = [...grid].sort((a, b) => a - b), mid = s[s.length >> 1]; let n = 0; for (const v of grid) if (Math.abs(v - mid) > 14) n++; return n / grid.length; }
/** frames: [{ t, c }], every frame of the film. One or two thin frames are a quick cut; three in a row, or one with nothing at all, are a hole. */
export function emptyProblems(frames, { thin = 0.045, none = 0.01, most = 2 } = {}) {
  const bad = []; let from = -1, low = 1;
  for (let i = 0; i <= frames.length; i++) {
    const c = frames[i]?.c ?? 1; if (c < thin) { if (from < 0) from = i; low = Math.min(low, c); continue; }
    if (from >= 0 && (i - from > most || low < none)) bad.push(`the picture is almost empty at ${frames[from].t.toFixed(1)} s, for ${i - from} ${i - from > 1 ? "frames" : "frame"} (${(low * 100).toFixed(1)}% covered)`);
    from = -1; low = 1;
  }
  return bad;
}
/** frames: [{ t, grid }], a coarse grey picture each. A still hold changes nothing. */
export function pictureProblems(frames, endStart, { still = 2.6, endStill = 5 } = {}) {
  const bad = []; let from = 0;
  for (let i = 1; i <= frames.length; i++) {
    const a = frames[i - 1], b = frames[i]; let ch = 99; if (b) { ch = 0; for (let j = 0; j < a.grid.length; j++) ch = Math.max(ch, Math.abs(a.grid[j] - b.grid[j])); }
    if (ch > 9) { const len = a.t - frames[from].t, lim = frames[from].t >= endStart - 0.1 ? endStill : still; if (len > lim) bad.push(`nothing moves for ${len.toFixed(1)} s from ${frames[from].t.toFixed(1)} s`); from = i; }
  }
  return bad;
}
/** Grey grid from an RGBA frame whose first row is the bottom one. Cells are averaged on a sparse lattice. */
export function toGrid(px, W, H, cols = 48, rows = Math.round((48 * H) / W)) { const g = new Uint8Array(cols * rows); for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let s = 0, n = 0; for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) { const x = Math.floor(((c + (i + 0.5) / 5) * W) / cols), y = Math.floor(((r + (j + 0.5) / 5) * H) / rows), k = ((H - 1 - y) * W + x) * 4; s += 0.3 * px[k] + 0.59 * px[k + 1] + 0.11 * px[k + 2]; n++; } g[r * cols + c] = s / n; } return g; }
export function filmProblems(info, { W, H, dur, frames, sound }) {
  const bad = [], v = info.streams?.find((s) => s.codec_type === "video"), a = info.streams?.find((s) => s.codec_type === "audio"); if (!v) return ["the film has no picture"];
  if (v.width !== W || v.height !== H) bad.push(`the film is ${v.width}x${v.height}, not ${W}x${H}`); if (+v.nb_read_packets !== frames && +v.nb_frames !== frames) bad.push(`the film has ${v.nb_frames} frames, not ${frames}`); if (Math.abs(+info.format.duration - dur) > 0.15) bad.push(`the film lasts ${(+info.format.duration).toFixed(2)} s, not ${dur.toFixed(2)} s`); if (sound && !a) bad.push("the film has no sound"); if (v.pix_fmt !== "yuv420p") bad.push(`the film is ${v.pix_fmt}, which some players can't show`); return bad;
}
