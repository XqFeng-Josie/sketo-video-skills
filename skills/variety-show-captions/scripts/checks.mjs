// Quality checks (exit 3 when any fails). Pure functions; each returns a list of problems (strings).
import { readTime, GAGS } from "./spec.mjs";
import { PACKS } from "./packs.mjs";
import { boxOverlap, boxInside, safeRect } from "./layout.mjs";
import { luminance, lstar } from "./palettes.mjs";

const label = (c) => `${c.type}${c.text ? ` "${c.text}"` : ""} at ${c.t0.toFixed(2)}s`;
const ON_TOP = new Set(["bug", "sparkle", "focus"]); // decorations that don't count as captions

/** Every caption stays up long enough to read. */
export function checkReadTime(caps) {
  return caps.filter((c) => !ON_TOP.has(c.type) && c.dur + 1e-3 < readTime(c))
    .map((c) => `read time: ${label(c)} is on screen ${c.dur.toFixed(2)} s, needs ${readTime(c).toFixed(2)} s (lengthen "dur" or shorten the text)`);
}

/** Not too many captions at once, and big gags spaced out, per pack. */
export function checkDensity(caps, packId, orient, freezeTimes = []) {
  const pack = PACKS[packId], out = [];
  const real = caps.filter((c) => !ON_TOP.has(c.type));
  const max = pack.maxOnScreen[orient];
  for (const c of real) {
    const mid = c.t0 + Math.min(0.6, c.dur / 2);
    const n = real.filter((o) => o.t0 <= mid && mid < o.t1).length;
    if (n > max) { out.push(`density: ${n} captions on screen at ${mid.toFixed(2)}s (the ${packId} pack allows ${max}); spread them out`); break; }
  }
  const gags = [...real.filter((c) => GAGS.has(c.type)).map((c) => c.t0), ...freezeTimes].sort((a, b) => a - b);
  for (let i = 1; i < gags.length; i++) if (gags[i] - gags[i - 1] < pack.gagGap - 0.2 && gags[i] - gags[i - 1] > 0.6) {
    out.push(`density: big gags (burst/freeze) at ${gags[i - 1].toFixed(2)}s and ${gags[i].toFixed(2)}s are closer than ${pack.gagGap}s for the ${packId} pack`);
  }
  return out;
}

/** Numbers on screen must come from the user's own words (spec.source). Labels like EP.03 and ticket stubs are exempt. */
export function checkNumbers(caps, source) {
  const have = new Set(String(source ?? "").match(/\d+(?:\.\d+)?/g) ?? []);
  const out = [];
  for (const c of caps) {
    if (c.type === "bug") continue;
    const texts = [c.text, c.kicker, c.sub, c.label].filter(Boolean).join(" ");
    for (const n of texts.match(/\d+(?:\.\d+)?/g) ?? []) if (!have.has(n)) out.push(`numbers: ${label(c)} shows "${n}", which isn't in the user's words ("source"); ask the user or drop it`);
    if (c.type === "stars" && !have.has(String(c.score))) out.push(`numbers: ${label(c)} gives ${c.score} stars, but the user never gave that score in "source"`);
  }
  return out;
}

/** Every character exists in its font. coverage: { fontKey: Set of code points }. */
export function checkGlyphs(caps, coverage) {
  const out = [];
  for (const c of caps) {
    const set = coverage[c.font];
    if (!set) continue;
    const chars = [...[c.text, c.kicker, c.sub, c.label, c.c, ...(c.marks ?? []).map((m) => m.c)].filter(Boolean).join("")].filter((ch) => !/\s/.test(ch));
    const missing = [...new Set(chars.filter((ch) => !set.has(ch.codePointAt(0))))];
    if (missing.length) {
      const alt = Object.keys(coverage).filter((f) => f !== c.font && missing.every((ch) => coverage[f].has(ch.codePointAt(0))));
      out.push(`glyphs: ${label(c)} uses ${missing.map((m) => `"${m}"`).join(" ")} missing from font "${c.font}"${alt.length ? `; fonts that have them: ${alt.join(", ")}` : "; reword it"}`);
    }
  }
  return out;
}

/**
 * Settled boxes from the stage: inside the safe frame, not overlapping captions on screen at the same
 * time, not covering avoid boxes (faces/subject). boxes: [{ cap, box: [x,y,w,h] }]; avoid: [{ t0, t1, box }].
 */
export function checkBoxes(boxes, v, avoid = []) {
  const out = [], safe = safeRect(v);
  for (const b of boxes) if (!boxInside(b.box, safe)) out.push(`safe area (${v.aspect}): ${label(b.cap)} reaches outside the safe frame (platform buttons and captions cover it); move it inward or make it smaller`);
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i], b = boxes[j];
    if (!(a.cap.t0 < b.cap.t1 && b.cap.t0 < a.cap.t1)) continue;
    const ov = boxOverlap(a.box, b.box), small = Math.min(a.box[2] * a.box[3], b.box[2] * b.box[3]);
    if (ov > small * 0.12) out.push(`collision (${v.aspect}): ${label(a.cap)} and ${label(b.cap)} overlap`);
  }
  for (const b of boxes) for (const a of avoid) {
    if (!(a.t0 < b.cap.t1 && b.cap.t0 < a.t1)) continue;
    // about 3 % of the smaller box: even a name tag touching a face reads as a mistake
    if (boxOverlap(b.box, a.box) > Math.min(a.box[2] * a.box[3], b.box[2] * b.box[3]) * 0.03) out.push(`covers subject (${v.aspect}): ${label(b.cap)} sits on ${a.label ?? "an avoid box"}; move it`);
  }
  return out;
}

/**
 * The caption's outer rim must stand out from the footage under it: ΔL* ≥ 12 for at least 60 % of the
 * sampled pixels. samples: [{ cap, L: [footage L* values], rim: "#RRGGBB" }].
 */
export function checkContrast(samples) {
  const out = [];
  for (const s of samples) {
    if (!s.L.length) continue;
    const Lr = lstar(luminance(s.rim));
    const ok = s.L.filter((l) => Math.abs(l - Lr) >= 12).length / s.L.length;
    if (ok < 0.6) out.push(`contrast: ${label(s.cap)}'s rim (${s.rim}) blends into the footage under it (${Math.round(ok * 100)}% of pixels stand out, need 60%); set "rim": "ink" on it or move it`);
  }
  return out;
}

/** Final loudness within 1 LU of the -14 LUFS target. */
export const checkLoudness = (I, target = -14) => (Number.isFinite(I) && Math.abs(I - target) <= 1 ? [] : [`loudness: the mix measures ${Number.isFinite(I) ? I.toFixed(1) : "?"} LUFS, target ${target}`]);

/** Low-resolution sources look soft at 1080p: flag them unless the user accepted it. */
export function checkSource(src, allowLowRes) {
  const short = Math.min(src.width, src.height);
  if (short >= 720) return { problems: [], warnings: [] };
  const msg = `low resolution: the video is ${src.width}×${src.height}; captions stay sharp but the footage will look soft at 1080p`;
  return allowLowRes ? { problems: [], warnings: [msg] } : { problems: [`${msg}. Ask the user for a sharper file, or set "allowLowRes": true if they accept it`], warnings: [] };
}
