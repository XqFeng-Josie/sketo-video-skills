// Checks that prove a rendered film keeps its promises: cuts on the beat, one shared line, readable words,
// text on the beat, every text's tone as the contrast code decides it, and text inside the safe area.
// Pure functions except detectCuts (ffmpeg). Each returns a list of error strings; empty means pass.
import { spawnSync } from "node:child_process";
import { frameAt } from "./sketo-lint/media.mjs";
import { regionBox } from "./pictures.mjs";
import { stageFor, stageOfLine } from "./geometry.mjs";
import { contrast, deltaEok, toHex, parseHex } from "./sketo-lint/color.mjs";
import { FPS } from "./render.mjs";
import { barIndices } from "./rhythm.mjs";
import { MIN_RATIO } from "./contrast.mjs";

const ARC_ROWS = [3, 4, 5, 6, 7, 8]; // distances (px, along the outward normal) above the edge that must still be paper
const ARC_DELTA_E = 6;
const CUT_MIN = 0.005; // mean absolute grey difference (0-1) in the picture region for a hard cut
const CUT_RATIO = 4; // and this many times the median of the frames around it
const WORDS_MAX_W = 0.7;
const WORDS_MIN_CONTRAST = 4.5;

/**
 * Every planned cut (frame number) lies within 1 frame of round(beat x fps) of some beat. Cuts listed
 * in flashCuts (the flash run, which splits one beat evenly) may also sit on a half or quarter beat.
 */
export function checkPlannedCuts(cutFrames, beats, fps = FPS, { flashCuts = [] } = {}) {
  const errors = [];
  const grid = beats.map((b) => Math.round(b * fps));
  const plain = grid;
  const fine = [...grid];
  for (let i = 0; i + 1 < beats.length; i++) for (const q of [0.25, 0.5, 0.75]) fine.push(Math.round((beats[i] + q * (beats[i + 1] - beats[i])) * fps));
  for (const f of cutFrames) {
    const grid = flashCuts.includes(f) ? fine : plain;
    let best = null;
    for (const g of grid) if (best === null || Math.abs(g - f) < Math.abs(best - f)) best = g;
    if (best === null || Math.abs(best - f) > 1) {
      errors.push(`cut at frame ${f} (${(f / fps).toFixed(3)} s) is ${best === null ? "off the grid" : `${Math.abs(best - f)} frames from the nearest beat (frame ${best})`}`);
    }
  }
  return errors;
}

/**
 * Frames (first frame of the new shot) where the encoded film jumps. Only the picture region under the
 * line is measured (region = { x, y, w, h }, from regionBox), because the shared paper above it dilutes
 * a whole-frame mean. A frame counts when its mean absolute grey difference from the one before is over
 * 0.005 and over 4x the median of the two differences on each side.
 */
export async function detectCuts(mp4, region = null) {
  const crop = region ? `crop=${Math.round(region.w)}:${Math.round(region.h)}:${Math.round(region.x)}:${Math.round(region.y)},` : "";
  const w = 64, h = 36;
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", mp4, "-vf", `fps=${FPS},${crop}scale=${w}:${h}:flags=area,format=gray`, "-f", "rawvideo", "-"], { maxBuffer: 1 << 29 });
  if (r.status !== 0) throw new Error(`ffmpeg couldn't sample ${mp4}: ${String(r.stderr).trim().split("\n").pop()}`);
  const px = r.stdout, n = Math.floor(px.length / (w * h));
  const d = [0];
  for (let i = 1; i < n; i++) {
    let s = 0;
    for (let k = 0; k < w * h; k++) s += Math.abs(px[i * w * h + k] - px[(i - 1) * w * h + k]);
    d.push(s / (w * h) / 255);
  }
  const med = (v) => { const s = [...v].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const cuts = [];
  for (let i = 1; i < d.length; i++) {
    if (d[i] <= CUT_MIN) continue;
    const around = [d[i - 2], d[i - 1], d[i + 1], d[i + 2]].filter((v) => v !== undefined);
    if (d[i] > CUT_RATIO * med(around)) cuts.push(i);
  }
  return cuts;
}

/**
 * Every detected cut is within 1 frame of a planned one. Planned cuts that were not detected are fine.
 * inside: [startFrame, endFrame) ranges of clip shots. A clip may jump on its own (an edit inside it, a
 * camera flash), which the user cannot fix, so a jump strictly inside one (more than 1 frame from either
 * end) is not judged; the clip's own boundaries still are.
 */
export function checkEncodedCuts(detected, planned, fps = FPS, { inside = [] } = {}) {
  const errors = [];
  for (const f of detected) {
    if (inside.some(([a, b]) => f > a + 1 && f < b - 1)) continue;
    if (!planned.some((p) => Math.abs(p - f) <= 1)) errors.push(`the film jumps at frame ${f} (${(f / fps).toFixed(3)} s) where no cut was planned`);
  }
  return errors;
}

const toHexPx = (data, i) => toHex([data[i], data[i + 1], data[i + 2]]);

/** Sample columns where the line is checked: 9 across the frame, or along the top half of a porthole. */
export function arcColumns(stage) {
  const xs = [];
  if (stage.shape === "porthole") for (let i = 0; i < 9; i++) xs.push(stage.cx - 0.9 * stage.R + (1.8 * stage.R * i) / 8);
  else for (let i = 1; i <= 9; i++) xs.push((stage.W * i) / 10);
  return xs.map(Math.round);
}

/**
 * Outward unit normal of the line at column x (pointing to the paper): straight up for the horizon,
 * away from the circle's centre for the arc and the porthole.
 */
export function edgeNormal(stage, x) {
  const y = stage.edgeAt(x);
  if (y == null) return null;
  if (!Number.isFinite(stage.R)) return [0, -1];
  const nx = x - stage.cx, ny = y - stage.cy, len = Math.hypot(nx, ny) || 1;
  return [nx / len, ny / len];
}

/**
 * Nothing spills over the shared line: at 9 columns, the points 3 ... 8 px out from the edge along its
 * normal are paper (within dE 6 of the ground). Measured along the normal, not straight up, because
 * where the porthole slopes a point 3 px straight up is only ~1.3 px from the edge, inside the encoder's
 * colour blur. boxes: probe items [{x0,y0,x1,y1}] of the words and eyebrow; a sample point inside one is skipped.
 */
export function checkArc(rgba, W, H, stage, groundHex, boxes = [], where = "") {
  const errors = [];
  const { data } = rgba;
  const at = where ? `${where}: ` : "";
  for (const x0 of arcColumns(stage)) {
    const edge = stage.edgeAt(x0);
    if (edge == null) continue;
    const [nx, ny] = edgeNormal(stage, x0);
    for (const d of ARC_ROWS) {
      const x = Math.round(x0 + d * nx), y = Math.round(edge + d * ny);
      if (y < 0 || y >= H || x < 0 || x >= W) continue;
      if (boxes.some((b) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1)) continue;
      const de = deltaEok(toHexPx(data, (y * W + x) * 4), groundHex);
      if (de > ARC_DELTA_E) {
        errors.push(`${at}picture crosses the line at x=${x0}: ${d} px out from the edge is dE ${de.toFixed(1)} from the paper (limit ${ARC_DELTA_E})`);
        break;
      }
    }
  }
  return errors;
}

const cssToHex = (c) => {
  const m = /rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/.exec(c ?? "");
  if (m) return toHex([+m[1], +m[2], +m[3]]);
  return parseHex(c) ? toHex(parseHex(c)) : null;
};

/**
 * The phrase is at most 0.70 W wide and reads against the paper (contrast >= 4.5). The safe area is
 * checkTextSafe's. groundHex null: text over pictures, whose contrast is checked per span (checkTextContrast).
 */
export function checkWords(items, stage, groundHex, where = "") {
  const errors = [];
  const at = where ? `${where}: ` : "";
  for (const it of items.filter((i) => i.kind === "text")) {
    const w = it.x1 - it.x0;
    const name = `"${it.text}"`;
    if (w > WORDS_MAX_W * stage.W + 0.5) errors.push(`${at}${name} is ${Math.round(w)} px wide, over ${Math.round(WORDS_MAX_W * stage.W)} px (0.70 of the width)`);
    const fg = cssToHex(it.fg);
    if (fg && groundHex) {
      const c = contrast(fg, groundHex);
      if (c < WORDS_MIN_CONTRAST) errors.push(`${at}${name} has contrast ${c.toFixed(2)}:1 on the paper, under ${WORDS_MIN_CONTRAST}`);
    }
  }
  return errors;
}

const when = (f, fps) => `frame ${f} (${(f / fps).toFixed(2)} s)`;

/**
 * Text on the beat, on exact frames: every anchor starts within 1 frame of a downbeat (round(beat x fps)
 * of a bar's first beat, on the planner's own bars), and every caption sits on a shot of 2 beats or more
 * (beats whose frame falls in [startFrame, endFrame)).
 * texts: [{ role, text, startFrame, endFrame }]; beats: seconds; downbeats: seconds (default: every
 * beatsPerBar-th beat from the first).
 */
export function checkTextTiming(texts, beats, fps = FPS, { downbeats, beatsPerBar = 4 } = {}) {
  const errors = [];
  const beatFrames = beats.map((b) => Math.round(b * fps));
  const bars = barIndices(beats, downbeats ?? [beats[0]], beatsPerBar).bars.map((k) => beatFrames[k]);
  for (const t of texts) {
    if (t.role === "anchor") {
      let best = null;
      for (const d of bars) if (best === null || Math.abs(d - t.startFrame) < Math.abs(best - t.startFrame)) best = d;
      if (best === null || Math.abs(best - t.startFrame) > 1) {
        errors.push(`${when(t.startFrame, fps)}: anchor "${t.text}" starts ${best === null ? "with no downbeat" : `${Math.abs(best - t.startFrame)} frames from the nearest downbeat (frame ${best})`}; phrases change on a downbeat`);
      }
    } else if (t.role === "caption") {
      const n = beatFrames.filter((f) => f >= t.startFrame && f < t.endFrame).length;
      if (n < 2) errors.push(`${when(t.startFrame, fps)}: caption "${t.text}" sits on a shot of ${n} beat${n === 1 ? "" : "s"} (frames ${t.startFrame}-${t.endFrame}); captions need 2 or more`);
    }
  }
  return errors;
}

const sameHex = (a, b) => a != null && b != null && cssToHex(a)?.toLowerCase() === cssToHex(b)?.toLowerCase();
const pct = (v) => `${Math.round(v * 100)}%`;

/**
 * What the page drew matches the contrast decision, and it reads. For every probe frame (shot k), read back
 * from the DOM (render's probe.drawn, stage.js drawn()):
 *   - the shown section's dim must be shotDims[k], in dimFill (contrast.mjs dimColour; else pal[layer]);
 *   - each text on screen must be drawn in pal[tone.fill], with a plate exactly when tone.plate;
 *   - the contrast of what was drawn (its fill, plate and the drawn dim), measured with ratioOf on the
 *     samples the tone was decided on, must reach MIN_RATIO for its role.
 * Every judged span must also reach MIN_RATIO over all its shots at shotDims (ratioOf).
 * texts: [{ role, text, startFrame }]; tones: render's tones by text index (judged false: a word cut out of
 * the picture, not judged); probes: [{ t, shot, drawn: { dim: { opacity, fill }, texts: [{ i, fill, plate }] } }];
 * ratioOf(i, tone, shotDims, shot?) (render.mjs toneMeter).
 */
export function checkTextContrast({ texts, tones, shotDims = [], probes = [], pal, layer, dimFill = null, ratioOf, fps = FPS }) {
  const errors = [];
  const keyOf = (fill) => ["ink", "ground"].find((k) => sameHex(fill, pal[k])) ?? null;
  for (const p of probes) {
    if (!p.drawn) continue;
    const k = p.shot, at = when(Math.round(p.t * fps), fps);
    const dim = p.drawn.dim?.opacity ?? 0, want = shotDims[k] ?? 0;
    if (Math.abs(dim - want) > 1e-6) errors.push(`${at}: shot ${k}'s picture is dimmed ${pct(dim)} but the contrast decision is ${pct(want)}`);
    else if (dim > 0 && !sameHex(p.drawn.dim.fill, dimFill ?? pal[layer])) errors.push(`${at}: shot ${k}'s dim is drawn in ${p.drawn.dim.fill}, not the dim colour ${dimFill ?? pal[layer]}`);
    for (const d of p.drawn.texts ?? []) {
      const t = texts[d.i], tone = tones[d.i];
      if (!t || !tone?.judged) continue;
      const name = `${t.role} "${t.text}"`;
      const fill = keyOf(d.fill);
      if (fill !== tone.fill) errors.push(`${at}: ${name} is drawn in ${d.fill} but the contrast decision is ${tone.fill} (${pal[tone.fill]})`);
      if (d.plate !== Boolean(tone.plate)) errors.push(`${at}: ${name} is drawn ${d.plate ? "on" : "without"} a plate but the contrast decision is ${tone.plate ? "a plate" : "no plate"}`);
      if (!fill) continue;
      const dims = []; dims[k] = dim;
      const r = ratioOf(d.i, { fill, plate: d.plate }, dims, k);
      if (r != null && r < MIN_RATIO[t.role]) errors.push(`${at}: ${name} as drawn reads at ${r.toFixed(2)}:1, under ${MIN_RATIO[t.role]}:1 (10th percentile)`);
    }
  }
  texts.forEach((t, i) => {
    const tone = tones[i];
    if (!tone?.judged) return;
    const r = ratioOf(i, tone, shotDims);
    if (r != null && r < MIN_RATIO[t.role]) errors.push(`${when(t.startFrame, fps)}: ${t.role} "${t.text}" reads at ${r.toFixed(2)}:1 over its shots, under ${MIN_RATIO[t.role]}:1 (10th percentile)`);
  });
  return errors;
}

/**
 * The end-hold logo as drawn matches its decision and reads, when it sits over a picture (logo.tone.judged).
 * On every probe that shows it (render's probe.drawn.logo: { href, plate }): it must be drawn from the decided
 * file, with a plate exactly when the decision has one, and its dominant colour, drawn with that plate under
 * the drawn dim, measured on the samples it was decided on (ratioOf), must reach MIN_RATIO.logo (3:1).
 * The decision must also reach it over all its shots at shotDims, and some probe must show the logo.
 * logo: { tone (render's logoTone), url (the decided file's URL), colours ({ [url]: hex }), ratioOf(colour, plate, dims, shot?) (render.mjs logoMeter) }.
 */
export function checkLogoContrast({ probes = [], logo, shotDims = [], fps = FPS }) {
  const errors = [];
  if (!logo?.tone?.judged) return errors;
  const min = MIN_RATIO.logo;
  let seen = false;
  for (const p of probes) {
    const d = p.drawn?.logo;
    if (!d) continue;
    seen = true;
    const k = p.shot, at = when(Math.round(p.t * fps), fps);
    if (d.href !== logo.url) errors.push(`${at}: the logo is drawn from ${d.href} but the contrast decision is ${logo.tone.file}`);
    if (d.plate !== Boolean(logo.tone.plate)) errors.push(`${at}: the logo is drawn ${d.plate ? "on" : "without"} a plate but the contrast decision is ${logo.tone.plate ? "a plate" : "no plate"}`);
    const colour = logo.colours?.[d.href];
    if (!colour) continue;
    const dims = []; dims[k] = p.drawn.dim?.opacity ?? 0;
    const r = logo.ratioOf(colour, d.plate, dims, k);
    if (r != null && r < min) errors.push(`${at}: the logo as drawn reads at ${r.toFixed(2)}:1, under ${min}:1 (10th percentile)`);
  }
  if (!seen) errors.push("the logo is decided for the end shot but no probe of it shows the logo");
  const r = logo.ratioOf(logo.tone.colour, Boolean(logo.tone.plate), shotDims);
  if (r != null && r < min) errors.push(`the logo reads at ${r.toFixed(2)}:1 over the end shot, under ${min}:1 (10th percentile)`);
  return errors;
}

/**
 * Every text the probe found on screen, every word title's glyph box (one per line of a stacked knockout) and
 * the logo's plate stay inside the safe area of the
 * section it is shown in. probes: [{ t (s), shot, items, glyphs? ([{ text, x0, y0, x1, y1 }]) }] (render's probes); layoutBoxes: { [section]: layoutBox }; sections:
 * [{ name, shotIdx }].
 */
export function checkTextSafe(probes, layoutBoxes, { sections = [], fps = FPS } = {}) {
  const errors = [];
  const sectionOf = [];
  for (const sec of sections) for (const i of sec.shotIdx) sectionOf[i] = sec;
  for (const p of probes) {
    const sec = sectionOf[p.shot];
    const safe = sec && layoutBoxes[sec.name]?.safe;
    if (!safe) continue;
    // the probe's texts and a word title's glyph boxes (its letters are the picture's clip, not a text the probe sees)
    // and the logo's ground plate (a box item named logo-plate), which must not reach into a platform's clear band
    const plates = p.items.filter((x) => x.kind === "box" && x.name === "logo-plate").map((x) => ({ ...x, text: "the logo plate" }));
    for (const it of [...p.items.filter((x) => x.kind === "text"), ...(p.glyphs ?? []), ...plates]) {
      const off = [];
      if (it.x0 < safe.x0 - 0.5) off.push(`left by ${Math.round(safe.x0 - it.x0)} px`);
      if (it.x1 > safe.x1 + 0.5) off.push(`right by ${Math.round(it.x1 - safe.x1)} px`);
      if (it.y0 < safe.y0 - 0.5) off.push(`top by ${Math.round(safe.y0 - it.y0)} px`);
      if (it.y1 > safe.y1 + 0.5) off.push(`bottom by ${Math.round(it.y1 - safe.y1)} px`);
      if (off.length) errors.push(`${when(Math.round(p.t * fps), fps)}: ${it.kind === "box" ? it.text : `"${it.text}"`} leaves the ${sec.name} section's safe area (${off.join(", ")})`);
    }
  }
  return errors;
}

/** The shots whose first frames checkArc samples: those of line and porthole sections, with their stage. */
export function lineShots(r, format) {
  const sectionOf = [];
  for (const sec of r.sections ?? []) for (const i of sec.shotIdx) sectionOf[i] = sec;
  const out = [];
  for (const [k, sh] of r.plan.shots.entries()) {
    const line = sectionOf[k] && r.layoutBoxes?.[sectionOf[k].name]?.line;
    if (line) out.push({ k, sh, stage: stageOfLine(format, line) });
  }
  return out;
}

/**
 * All the film's own checks: planned cuts on the beat, encoded cuts match the plan, the line on the
 * first frame of every shot of a line or porthole section (+1, clear of the encoder's blend), the words
 * on every probe, text on the beat, what the page drew against the contrast decision (checkTextContrast)
 * (and, over a picture, the logo's: checkLogoContrast) and text inside the safe area. r is render()'s result
 * (r.clipShots: indices of the clip shots, whose own jumps are not judged); timing: { downbeats, beatsPerBar };
 * contrast: { pal, layer, dimFill, ratioOf, logo? (checkLogoContrast's) }.
 * Returns [{ check, where, message }].
 */
export async function checkFilm({ r, stage, groundHex, beats, format, fps = FPS, timing = {}, contrast = null }) {
  const out = [];
  const add = (check, where, list) => { for (const message of list) out.push({ check, where, message }); };
  add("cuts-on-beat", format, checkPlannedCuts(r.cutFrames, beats, fps, { flashCuts: r.plan.shots.filter((s) => s.kind === "flash").map((s) => s.startFrame) }));
  const inside = (r.clipShots ?? []).map((k) => [r.plan.shots[k].startFrame, r.plan.shots[k].endFrame]);
  add("cuts-encoded", format, checkEncodedCuts(await detectCuts(r.mp4, regionBox(stage)), r.cutFrames, fps, { inside }));
  const boxesOf = new Map(r.probes.map((p) => [p.shot, p.items.filter((i) => i.kind === "text")]));
  // The line only holds in line and porthole sections; full, split and word pictures fill their regions.
  for (const { k, sh, stage: st } of lineShots(r, format)) {
    const f = Math.min(sh.startFrame + 1, sh.endFrame - 1);
    const where = `${format} frame ${f} (${(f / fps).toFixed(2)} s, shot ${k})`;
    const rgba = await frameAt(r.mp4, f / fps - 0.001, { width: st.W, height: st.H });
    add("line", where, checkArc(rgba, st.W, st.H, st, groundHex, boxesOf.get(k) ?? [], ""));
  }
  for (const p of r.probes) add("words", `${format} ${when(Math.round(p.t * fps), fps)}`, checkWords(p.items, stage, p.layout && !["line", "porthole"].includes(p.layout) ? null : groundHex, ""));
  if (r.texts) add("text-timing", format, checkTextTiming(r.texts, beats, fps, timing));
  if (r.texts && r.tones && contrast) {
    const { logo, ...rest } = contrast;
    add("text-contrast", format, checkTextContrast({ texts: r.texts, tones: r.tones, shotDims: r.shotDims ?? [], probes: r.probes, fps, ...rest }));
    if (logo) add("logo-contrast", format, checkLogoContrast({ probes: r.probes, logo, shotDims: r.shotDims ?? [], fps }));
  }
  if (r.layoutBoxes) add("text-safe", format, checkTextSafe(r.probes, r.layoutBoxes, { sections: r.sections, fps }));
  return out;
}
