// Quality checks. Each returns { id, ok, warn?, detail }. A failed check makes the render exit 3; the report
// says what to change.
import { polyOf } from "./terrain.mjs";

const lum = (hex) => { const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const q = (v, p) => { if (!v.length) return 0; const s = [...v].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor((s.length - 1) * p))]; };

// ---------------------------------------------------------------- geometry
function segHitsPoly(a, b, poly) {
  // a segment crosses a convex polygon if either end is inside or it crosses an edge
  const inside = (p) => { let s = 0; for (let i = 0; i < poly.length; i++) { const [x0, y0] = poly[i], [x1, y1] = poly[(i + 1) % poly.length]; const c = (x1 - x0) * (p[1] - y0) - (y1 - y0) * (p[0] - x0); if (c !== 0) { if (s === 0) s = Math.sign(c); else if (Math.sign(c) !== s) return false; } } return true; };
  if (inside(a) || inside(b)) return true;
  const cr = (o, p, r) => (p[0] - o[0]) * (r[1] - o[1]) - (p[1] - o[1]) * (r[0] - o[0]);
  for (let i = 0; i < poly.length; i++) { const c = poly[i], d = poly[(i + 1) % poly.length]; if (cr(a, b, c) * cr(a, b, d) < 0 && cr(c, d, a) * cr(c, d, b) < 0) return true; }
  return false;
}
/** shrink a convex polygon toward its centre by `d` px (so a foot resting on a letter's top does not count) */
export function shrink(poly, d) { const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length, cy = poly.reduce((s, p) => s + p[1], 0) / poly.length; return poly.map(([x, y]) => { const L = Math.hypot(x - cx, y - cy) || 1, k = Math.max(0, (L - d) / L); return [cx + (x - cx) * k, cy + (y - cy) * k]; }); }

export class Hulls {
  constructor(glyphs, skip = new Set(), cell = 48) {
    this.cell = cell; this.map = new Map(); this.polys = [];
    glyphs.forEach((g, i) => { if (skip.has(i)) return; this.addPoly(shrink(polyOf(g), 1.6), i); });
  }
  addPoly(p, id, map = this.map) { const xs = p.map((v) => v[0]), ys = p.map((v) => v[1]); const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; const e = { p, id, box }; for (let gx = Math.floor(box[0] / this.cell); gx <= Math.floor(box[2] / this.cell); gx++) for (let gy = Math.floor(box[1] / this.cell); gy <= Math.floor(box[3] / this.cell); gy++) { const k = gx * 100000 + gy; if (!map.has(k)) map.set(k, []); map.get(k).push(e); } }
  /** ids of letters a polyline crosses */
  hits(line, extra = []) {
    const out = new Set();
    for (let i = 0; i < line.length - 1; i++) {
      const a = line[i], b = line[i + 1], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
      const seen = new Set();
      for (let gx = Math.floor(x0 / this.cell); gx <= Math.floor(x1 / this.cell); gx++) for (let gy = Math.floor(y0 / this.cell); gy <= Math.floor(y1 / this.cell); gy++) for (const e of this.map.get(gx * 100000 + gy) || []) {
        if (seen.has(e)) continue; seen.add(e);
        if (e.box[0] > x1 || e.box[2] < x0 || e.box[1] > y1 || e.box[3] < y0) continue;
        if (segHitsPoly(a, b, e.p)) out.add(e.id);
      }
      for (const e of extra) if (segHitsPoly(a, b, e.p)) out.add(e.id);
    }
    return out;
  }
}

// ---------------------------------------------------------------- the friend in the world
export function checkFooting(errs) {
  if (!errs.length) return { id: "footing", ok: true, warn: true, detail: "no standing frames to measure" };
  const p95 = q(errs, 0.95), med = q(errs, 0.5);
  return { id: "footing", ok: p95 <= 3, detail: `stance foot to the letter top under it: median ${med.toFixed(1)} px, 95th percentile ${p95.toFixed(1)} px over ${errs.length} frames (needs ≤ 3 px)` };
}

/** the friend's drawn ink against the letters' ink: none on the poster or in the reveal; elsewhere at most one
 *  drawing may graze, and only while the friend is moving; a carried or falling word never covers the friend */
export function checkOverlap(list, rig) {
  const T = 8, hit = list.filter((o) => o.letters + o.piece > T), bad = [];
  const fixed = hit.filter((o) => o.reveal || o.poster), still = hit.filter((o) => !o.reveal && !o.moving), moving = hit.filter((o) => !o.reveal && o.moving);
  const where = (o) => `${o.t.toFixed(2)} s (${o.letters + o.piece} px${o.piece > T ? ", the moving word" : ""}${o.at ? ` at ${o.at.map(Math.round).join(",")}` : ""})`;
  if (fixed.length) bad.push(`the friend's ink covers letters in the reveal or the poster: ${fixed.slice(0, 3).map(where).join("; ")}`);
  if (still.length) bad.push(`the friend's ink covers letters while it stands, sits or holds still: ${still.slice(0, 3).map(where).join("; ")}`);
  if (moving.length > 1) bad.push(`the friend's ink grazes letters in ${moving.length} moving drawings (one allowed): ${moving.slice(0, 3).map(where).join("; ")}`);
  if (rig.count) bad.push(`${rig.count} drawing(s) with a limb lying on the body outline (first at ${rig.issues[0].t}s: ${rig.issues[0].limb} ${rig.issues[0].issue})`);
  const detail = bad.length ? `${bad.join("; ")}. A bug in a pose or a spot: report it` : `measured in pixels over ${list.length} drawings: nothing covers a letter in the reveal or the poster${moving.length ? `; one moving drawing grazes a letter at ${where(moving[0])}` : ""}; no limb lies along the body`;
  return { id: "limbs", ok: !bad.length, detail };
}
/** the poster has no band of empty paper wider than 12% of the frame at any edge */
export function checkBands(b, cut = null) {
  const bad = Object.entries(b).filter(([, v]) => v > 0.12).map(([k, v]) => `${k} ${Math.round(v * 100)}%`);
  if (cut) return { id: "poster", ok: false, detail: `the frame's ${cut} edge cuts the friend off in the poster` };
  return { id: "poster", ok: !bad.length, detail: bad.length ? `the poster has a band of empty paper: ${bad.join(", ")} (12% at most)` : `no empty band at any edge (top ${Math.round(b.top * 100)}%, bottom ${Math.round(b.bottom * 100)}%, left ${Math.round(b.left * 100)}%, right ${Math.round(b.right * 100)}%)` };
}

// ---------------------------------------------------------------- setting
/** No chopped words: every word whole, or broken at a line end with a visible hyphen. */
export function checkWords(glyphs) {
  const bad = [], groups = new Map();
  glyphs.forEach((g) => { if (g.role !== "terrain" || g.token == null) return; const k = `${g.block}|${g.word}`; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
  for (const gs of groups.values()) {
    const byLine = new Map(); gs.forEach((g) => { if (!byLine.has(g.line)) byLine.set(g.line, []); byLine.get(g.line).push(g); });
    const pieces = [...byLine.entries()].sort((a, b) => a[0] - b[0]).map(([, a]) => a.sort((p, r) => p.left - r.left));
    let text = "";
    pieces.forEach((p, i) => { const last = i === pieces.length - 1, hy = p.at(-1).hyphen; if (!last && !hy) bad.push(`"${gs[0].token}" is split across lines without a hyphen`); if (last && hy) bad.push(`"${gs[0].token}" ends with a hyphen and never continues`); text += p.filter((g) => !g.hyphen).map((g) => g.ch).join(""); });
    if (text !== gs[0].token.replace(/\s/g, "")) bad.push(`"${gs[0].token}" is set as "${text}"`);
  }
  return { id: "words", ok: !bad.length, detail: bad.length ? `${bad.length} chopped word(s): ${[...new Set(bad)].slice(0, 4).join("; ")}` : `${groups.size} words, all whole or hyphenated at a break` };
}
/** justified spacing in range, few lone words, the text fits */
export function checkSetting(report, { zh = false, stairs = null } = {}) {
  const bad = []; let singles = 0, n = 0;
  if (zh) {
    const NO_START = new Set([..."，。、；：！？）」』》〉”’…"]), NO_END = new Set([..."（「『《〈“‘"]);
    for (const l of report.lines) { if (!l.han || l.natural || l.empty) continue; n++; if (NO_START.has(l.first)) bad.push(`a line starts with "${l.first}"`); if (NO_END.has(l.end)) bad.push(`a line ends with "${l.end}"`); if (!l.last && (l.step > 1.16 || l.step < 0.98)) bad.push(`characters spaced ${l.step.toFixed(2)} em on a line`); if (l.last && l.chars === 1) singles++; }
    if (singles) bad.push("a single character alone on the last line");
  } else {
    for (const l of report.lines) {
      if (l.empty || l.natural || l.han) continue; n++;
      if (l.rag || l.last) continue;
      if (l.single) singles++;
      else if (l.gap > 2.4) bad.push(`word spaces of ${l.gap.toFixed(1)}× on a line ${Math.round(l.x1 - l.x0)} px wide`);
      else if (l.gap < 0.7) bad.push(`word spaces squeezed to ${l.gap.toFixed(2)}×`);
      if (l.track > 0.13) bad.push(`letterspacing ${l.track.toFixed(2)} em`);
    }
    if (singles > Math.max(1, n * 0.04)) bad.push(`${singles} lines hold a single word`);
  }
  if (report.overflow) bad.push("the text does not fit the landform");
  if (stairs) for (const s of stairs) bad.push(s);
  return { id: "setting", ok: !bad.length, detail: bad.length ? [...new Set(bad)].slice(0, 5).join("; ") : `${n} lines in range${zh ? " (kinsoku kept)" : ` (${singles} single-word)`}` };
}

// ---------------------------------------------------------------- the kept sentence and the ink
export function checkKept({ kept, others, cam, W, H, zoomPx, pal, inkHits }) {
  const bad = [];
  if (!kept.length) bad.push("no kept sentence in the last frame");
  const [cx, cy, z] = cam, X = (x) => (x - cx) * z + W / 2, Y = (y) => (y - cy) * z + H / 2, m = Math.min(W, H) * 0.035;
  for (const k of kept) if (X(k.x) < m || X(k.x) > W - m || Y(k.y) < m || Y(k.y) > H - m) { bad.push("the kept sentence runs out of the poster"); break; }
  outer: for (const k of kept) for (const o of others) if (Math.abs(k.x - o.x) < k.size * 0.42 && Math.abs(k.y - o.y) < k.size * 0.45) { bad.push(`"${o.ch}" sits on the kept sentence`); break outer; }
  if (zoomPx < 22) bad.push(`the kept sentence is ${zoomPx.toFixed(0)} px tall on the poster (needs 22)`);
  const c = contrast(pal.accent, pal.ground); if (c < 4.5) bad.push(`its colour is ${c.toFixed(1)}:1 on the ground (needs 4.5:1)`);
  if (inkHits) bad.push(`the friend's ${inkHits.kind} crosses ${inkHits.n} letter(s)`);
  return { id: "kept", ok: !bad.length, detail: bad.length ? bad.join("; ") : `${kept.length} characters whole, clear and in frame on the poster, ${zoomPx.toFixed(0)} px tall, ${c.toFixed(1)}:1${inkHits === 0 ? "; the ink stays clear of every letter" : ""}` };
}
export function checkContrast(pal, friendInk, media) {
  const need = { ink: 7, accent: 4.5, soft: 3 }, bad = [], got = [];
  for (const t of ["ink", "accent", "soft"]) { const r = contrast(pal[t], pal.ground); got.push(`${t} ${r.toFixed(1)}:1`); if (r < need[t]) bad.push(`${t} ${pal[t]} on ${pal.ground} is ${r.toFixed(1)}:1 (needs ${need[t]}:1)`); }
  const fr = contrast(friendInk, pal.ground); got.push(`friend ${fr.toFixed(1)}:1`); if (fr < 3) bad.push(`the friend's ${media} ${friendInk} is ${fr.toFixed(1)}:1 on the ground (needs 3:1)`);
  return { id: "contrast", ok: !bad.length, detail: bad.length ? bad.join("; ") : got.join(", ") };
}

// ---------------------------------------------------------------- the story and the beat
export function checkStory(D, needs) {
  const bad = [];
  for (const [k, n] of Object.entries(needs)) if ((D.story[k] ?? 0) < n) bad.push(`${k}: ${D.story[k] ?? 0} (needs ${n})`);
  if (D.story.failed) bad.push(D.story.failed);
  const arc = [...new Set(D.phases.map((p) => p.phase))].join(" → ");
  return { id: "story", ok: !bad.length, detail: bad.length ? `physics didn't land the story: ${bad.join("; ")}` : `${arc} (${D.phases.length} acts)` };
}
export function checkBeats({ landings, keys, clock, FPS, music }) {
  const per = 60 / clock.bpm, bad = [], errs = [];
  for (const L of landings) { const b = Math.round(L.b * 2) / 2, t = clock.timeOfBeat(b); const e = Math.abs(L.t - t); errs.push(e); if (e > 1 / FPS + 1e-3) bad.push(`a landing at ${L.t.toFixed(2)} s is ${Math.round(e * 1000)} ms off its beat`); }
  const turns = keys.filter((k) => k.kind === "turn"), strong = (b) => Math.abs(b / 2 - Math.round(b / 2)) < 1e-6;
  const off = turns.filter((k) => !strong(k.b)), onBeat = keys.filter((k) => Math.abs(k.b - Math.round(k.b * 2) / 2) > 1e-6);
  if (off.length) bad.push(`the turn is not on a strong beat (beat ${off.map((k) => k.b.toFixed(2)).join(", ")})`);
  if (onBeat.length) bad.push(`${onBeat.length} key moment(s) fall between beats`);
  const conf = music.composed ? null : music.confidence;
  if (conf != null && conf < 0.55) bad.push(`only ${Math.round(conf * 100)}% of the beats sit on a hit in the track: its pulse is unclear; try music.start on a steadier part`);
  const worst = errs.length ? Math.max(...errs) : 0;
  return { id: "beats", ok: !bad.length, detail: bad.length ? bad.slice(0, 3).join("; ") : `${landings.length ? `${landings.length} landings within ${Math.round(worst * 1000)} ms of a beat (one frame is ${Math.round(1000 / FPS)} ms); ` : ""}${keys.length} key moves on beats; ${turns.length} turn(s) on the bar's strong beats${conf != null ? `; ${Math.round(conf * 100)}% of beats sit on a hit (${music.mode})` : " (composed bed)"}` };
}
export function checkBridge(B) {
  if (!B) return null;
  return { id: "bridge", ok: !!B.ok, detail: B.ok ? `the sentence landed across the gap on try ${B.tries} (${B.note})` : `the sentence did not land across the gap in ${B.tries} tries: ${B.note}` };
}

// ---------------------------------------------------------------- sound and file
export function checkLoudness(m) {
  if (!m) return { id: "loudness", ok: false, detail: "loudness could not be measured" };
  const bad = []; if (Math.abs(m.I + 14) > 1) bad.push(`${m.I.toFixed(1)} LUFS (target -14 ± 1)`); if (m.TP > -1) bad.push(`true peak ${m.TP.toFixed(1)} dBTP (max -1)`);
  return { id: "loudness", ok: !bad.length, detail: bad.length ? bad.join("; ") : `${m.I.toFixed(1)} LUFS, true peak ${m.TP.toFixed(1)} dBTP (after AAC)` };
}
export function checkFile(probe, { W, H, duration, fps, bytes }) {
  if (!probe) return { id: "file", ok: false, detail: "ffprobe could not read the film" };
  const v = probe.streams.find((s) => s.codec_type === "video"), a = probe.streams.find((s) => s.codec_type === "audio"), bad = [];
  if (!v || v.width !== W || v.height !== H) bad.push(`video is ${v?.width}×${v?.height}, not ${W}×${H}`);
  const d = Number(probe.format?.duration); if (Math.abs(d - duration) > 0.2) bad.push(`duration ${d.toFixed(2)} s, not ${duration.toFixed(2)} s`);
  const [n, dd] = (v?.r_frame_rate || "0/1").split("/").map(Number); if (Math.abs(n / dd - fps) > 0.01) bad.push(`${(n / dd).toFixed(2)} fps`);
  if (!a) bad.push("no sound");
  const mbps = (bytes * 8) / d / 1e6;
  return { id: "file", ok: !bad.length, detail: bad.length ? bad.join("; ") : `${W}×${H}, ${d.toFixed(2)} s, ${fps} fps, H.264 + AAC, ${(bytes / 1e6).toFixed(1)} MB (${mbps.toFixed(1)} Mbit/s)` };
}

export const HOW_TO_FIX = {
  footing: "A bug in a spot or a walk: report it.",
  limbs: "A bug in a pose or a spot: report it. As a workaround, try another friend.",
  words: "A bug in the line breaker: report it.",
  setting: "Shorten very long words, use a shorter or longer text, or another format.",
  kept: "Use a shorter kept sentence, or another format or look.",
  contrast: "Darken the ink or lighten the ground in colors (custom look), or pick another look.",
  story: "Try another seed, or (Carry) another slipStep; a very short key word may roll too far.",
  beats: "Set music.start to a steadier part of the track, or leave the music out to use the composed bed.",
  bridge: "Use a shorter kept sentence or a longer text, or another format.",
  credit: "Report it; leave the credit out and put it in the caption instead.",
  poster: "A bug in the layout for this text and format: report it; another format may fill better.",
  loudness: "Render again; if it persists, the track may be heavily clipped.",
  file: "Check that FFmpeg finished; render again.",
};
