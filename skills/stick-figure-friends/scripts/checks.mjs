// The quality checks. Each returns { id, ok, warn?, detail }; a failed hard check makes the build exit 3.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { landingError, FPS } from "./plan.mjs";
import { loudness } from "./track.mjs";

// WCAG contrast of the drawn line (median of its pixels) against the photo just around it
export const LEGIBLE = { line: 1.9, text: 2.6, busyLine: 1.75 };
// a planted foot may not move more than this between frames (px); a joint may not jump (units in a frame)
export const MOTION = { slidePx: 1.2, popUnits: 3.5 };
// props may put at most this share of their ink on strong edges in the photo (fail; warn at half)
export const PROPS = { share: 0.14, clipped: 0.02 };

export function checkLimbs(motion) {
  if (!motion.issueCount) return { id: "limbs", ok: true, detail: "every arm sits clear of the body in every frame" };
  const first = motion.issues.slice(0, 4).map((i) => `${i.t}s scene ${i.scene} ${i.friend} (${i.clip}) ${i.limb} ${i.issue}`).join("; ");
  return { id: "limbs", ok: false, detail: `${motion.issueCount} frame(s) have an arm lying on the body outline, so the friend reads as missing it: ${first}. This is a pose bug, not the spec; report it` };
}

export function checkFeet(motion, limit = MOTION.slidePx) {
  if (motion.sinkCount) { const first = motion.sinks.slice(0, 3).map((s) => `${s.t}s scene ${s.scene} ${s.friend} (${s.clip}) ${s.units} units below`).join("; ");
    return { id: "feet", ok: false, detail: `in a standing scene the feet go below the edge in ${motion.sinkCount} frame(s), so the friend looks sunk into the stage: ${first}. This is a motion bug; report it` }; }
  if (motion.slideMax <= limit) return { id: "feet", ok: true, detail: `planted feet stay put (largest move between frames ${motion.slideMax.toFixed(2)} px)` };
  const first = motion.slides.slice(0, 3).map((s) => `${s.t}s scene ${s.scene} ${s.friend} (${s.clip}) ${s.px} px`).join("; ");
  return { id: "feet", ok: false, detail: `a planted foot slides (largest ${motion.slideMax.toFixed(1)} px between frames; ${limit} allowed): ${first}. This is a motion bug; report it` };
}

export function checkSmooth(motion) {
  if (!motion.pops.length) return { id: "smooth", ok: true, detail: `no pops: no joint jumps in one frame (fastest ${motion.popMax.toFixed(1)} units a frame)` };
  const first = motion.pops.slice(0, 3).map((p) => `${p.t}s scene ${p.scene} ${p.friend} (${p.clip}) ${p.joint} ${p.units} units`).join("; ");
  return { id: "smooth", ok: false, detail: `${motion.pops.length} pop(s), where a joint jumps in one frame far more than around it: ${first}. This is a motion bug; report it` };
}

export function checkLegibility(measures, limits = LEGIBLE, templates = []) {
  const bad = [], seen = [];
  for (const m of measures) for (const role of ["line", "text"]) { if (m[role] == null) continue; const busy = m[role + "Busy"], who = role === "line" ? "friend" : "words";
    seen.push(`scene ${m.scene} ${who} ${m[role]}:1 (busy ${busy}:1)`);
    if (m[role] < limits[role]) bad.push(`scene ${m.scene}: the ${role === "line" ? "friend's line" : "handwritten words"} ${m[role]}:1 (needs ${limits[role]}:1)`); }
  // a friend lost in busy detail (flowers, leaves) fails even when its average contrast is fine
  // (a filled friend reads by its filled shape, not thin lines among the detail, so the busy test is for hollow friends)
  for (const m of measures) if (m.lineBusy != null && m.lineBusy < LEGIBLE.busyLine && templates[m.scene - 1] !== "cosy" && !m.filled) bad.push(`scene ${m.scene}: the friend is lost in busy detail behind it (${m.lineBusy}:1 against its strongest parts, needs ${LEGIBLE.busyLine}:1); put it in front of something calm (sky, a wall, a plain backrest, water)`);
  const busyLine = measures.filter((m) => m.lineBusy != null && m.lineBusy < 2.0 && templates[m.scene - 1] !== "cosy" && !m.filled).map((m) => `scene ${m.scene} (${m.lineBusy}:1)`);
  if (bad.length) return { id: "legibility", ok: false, detail: `${bad.join("; ")}. Set ink to "white" or "dark" (whichever stands out from the photo there), move x to a calmer part of the photo, or set wordsAt to the other end` };
  const busyText = measures.filter((m) => m.textBusy != null && m.textBusy < 3.0).map((m) => `scene ${m.scene} (${m.textBusy}:1)`);
  if (busyText.length) return { id: "legibility", ok: true, warn: true, detail: `${seen.join(", ")}. The words sit over busy detail (leaves, slats, buildings) in ${busyText.join(", ")}: set wordsAt to a calm patch of sky, water or wall (e.g. [0.07, 0.4]) clear of the friends` };
  if (busyLine.length) return { id: "legibility", ok: true, warn: true, detail: `${seen.join(", ")}. The friend stands in front of a busy patch in ${busyLine.join(", ")}: it reads, but it would read better in front of something calm (sky, wall, hedge, water). Move x, or pick another stage` };
  return { id: "legibility", ok: true, detail: seen.join(", ") || "nothing to measure" };
}

/** moves land on beats: every beat falls within half a frame of a frame; for user tracks, the beats sit on the music's hits */
export function checkBeats({ beats, onsets, fps = FPS, userTrack, confidenceMin = 0.6 }) {
  const err = landingError(beats, fps), half = 1 / (2 * fps) + 1e-6;
  if (err > half) return { id: "beats", ok: false, detail: `a key pose lands ${Math.round(err * 1000)} ms off its beat (half a frame, ${Math.round(half * 1000)} ms, is the most allowed)` };
  if (userTrack && onsets && onsets.length) {
    const inner = beats.filter((t) => t > 0.3 && t < beats[beats.length - 1] - 0.3);
    const near = inner.filter((t) => onsets.some((o) => Math.abs(o - t) <= 0.07)).length / Math.max(1, inner.length);
    if (near < confidenceMin) return { id: "beats", ok: false, detail: `only ${Math.round(near * 100)}% of the beats sit on a hit in the song (needs ${Math.round(confidenceMin * 100)}%): the beat finder isn't sure of this track. Try music.start on a steady part, or a song with a clearer pulse` };
    return { id: "beats", ok: true, detail: `moves land within ${Math.round(err * 1000)} ms of each beat; ${Math.round(near * 100)}% of beats sit on a hit in the song` };
  }
  return { id: "beats", ok: true, detail: `moves land within ${Math.round(err * 1000)} ms of each beat` };
}

export function checkSafeArea(boxes, [W, H], format) {
  const bottom = { "9:16": 0.8, "3:4": 0.88, "4:5": 0.9, "1:1": 0.92, "16:9": 0.9 }[format], bad = [];
  boxes.forEach((b, i) => { if (!b) return; if (b.x0 < W * 0.04 || b.x1 > W * 0.96 || b.y0 < H * 0.04 || b.y1 > H * bottom) bad.push(`scene ${i + 1} (${Math.round(b.x0)},${Math.round(b.y0)})–(${Math.round(b.x1)},${Math.round(b.y1)})`); });
  if (bad.length) return { id: "text-fit", ok: false, detail: `the handwritten words run out of the safe area in ${bad.join("; ")}: shorten them or split them over two lines` };
  return { id: "text-fit", ok: true, detail: "the handwritten words sit inside the safe area" };
}

/** the friend stands on something real wherever its feet land, and stays in the frame */
export function checkStage(stageInfo, contacts, motion) {
  const bad = [];
  (stageInfo || []).forEach((r, i) => { if (r && r.softHorizon) bad.push(`scene ${i + 1}: the stage is a soft horizon (sea, fog, a plain): a friend there would hover over the water. Seat or stand it on something real: a rock, a pier, the sand's edge, a wall top, a bench`); });
  const air = contacts.filter((c) => c.strength < 18), off = contacts.filter((c) => c.strength >= 18 && Math.abs(c.offset) > 8);
  const xs = (L) => [...new Set(L.map((c) => `scene ${c.scene} x ${c.x}${c.seat ? " (seat)" : ""}`))].slice(0, 4).join(", ");
  if (air.length) bad.push(`nothing in the photo changes under the friend's ${air[0].seat ? "seat" : "feet"} at ${xs(air)} (it would stand in mid-air): put the stage on the top edge of something solid, and only as far along it as the edge runs (the friend walks the stage's whole length)`);
  if (off.length) bad.push(`the friend's feet sit off the edge in the photo at ${xs(off)} (${off[0].offset} px): read the stage again off the stages image, following the edge where it bends`);
  for (const b of motion.bounds || []) bad.push(`scene ${b.scene} at ${b.t}s: the friend's ${b.what}; ${b.what.includes("top") ? "move focus up (a smaller v) or zoom out" : "move x away from that side, or end the stage short of the frame's edge"}`);
  if (bad.length) return { id: "stage", ok: false, detail: [...new Set(bad)].join("; ") };
  return { id: "stage", ok: true, detail: `every foot and seat lands on a real edge (${contacts.length} spots checked) and the friend stays in the frame` };
}

/** props lie in clear space: little of their ink falls on strong edges in the photo */
export function checkProps(props, limit = PROPS.share) {
  // effects cut off by the frame's edge (a thought cloud, notes, sparkles half outside the picture)
  const cut = props.filter((p) => (p.clipped || 0) > PROPS.clipped);
  if (cut.length) return { id: "props", ok: false, detail: `an effect (thought cloud, notes, sparkles, a star or a flying hat) is cut off by the frame's edge: ${cut.map((p) => `scene ${p.scene} ${Math.round(p.clipped * 100)}% of its ink outside at ${p.clippedAt}s`).join(", ")}. Move x away from that edge, or crop with more room around the friend` };
  const bad = props.filter((p) => p.worst > limit), warn = props.filter((p) => p.worst > limit / 2 && p.worst <= limit);
  const fmt = (p) => `scene ${p.scene} ${Math.round(p.worst * 100)}% at ${p.at}s`;
  if (bad.length) return { id: "props", ok: false, detail: `a prop (staff, thought cloud, balloon, umbrella, a flying hat) crosses objects in the photo: ${bad.map(fmt).join(", ")} of its ink lies on strong edges (${Math.round(limit * 100)}% allowed). Set x and facing so it lies in clear sky or wall` };
  if (warn.length) return { id: "props", ok: true, warn: true, detail: `props touch some detail in ${warn.map(fmt).join(", ")}; they read, but clearer space would be better` };
  return { id: "props", ok: true, detail: `props lie in clear space (${props.map((p) => `scene ${p.scene} ${Math.round(p.worst * 100)}%`).join(", ")} on edges at worst)` };
}

/** the words stay clear of the friends' heads: a head under the words for more than a moment warns */
export function checkWordsClear(motion) {
  const bad = (motion.words || []).filter((w) => w && w.hits / Math.max(1, w.frames) > 0.05);
  if (!bad.length) return { id: "words-clear", ok: true, detail: "the words stay clear of the friends' heads" };
  return { id: "words-clear", ok: true, warn: true, detail: `the words cross a friend's head in ${bad.map((w) => `scene ${w.scene} (${Math.round((w.hits / w.frames) * 100)}% of the time, first at ${w.t}s)`).join(", ")}: put them on the other side or at the bottom with wordsAt, or move the friend with x or focus` };
}

/** the friends are big enough to read in a phone's feed: a friend's height at least 16% of the frame's */
export function checkSize(sizes, min = 0.16) {
  const small = sizes.flatMap((row, i) => row.map((v, k) => ({ scene: i + 1, k, v }))).filter((x) => x.v < min);
  const all = sizes.map((row, i) => `scene ${i + 1} ${row.map((v) => Math.round(v * 100) + "%").join(" and ")}`).join(", ");
  if (small.length) return { id: "size", ok: true, warn: true, detail: `${all} of the frame's height. Small in ${[...new Set(small.map((x) => "scene " + x.scene))].join(", ")}: aim for 20–25% (raise size, or zoom in on the stage) as long as the stage and the headroom allow` };
  return { id: "size", ok: true, detail: `${all} of the frame's height` };
}

export function checkLoudness(file) {
  if (!file) return { id: "loudness", ok: true, detail: "no sound" };
  const L = loudness(file);
  if (L.I == null) return { id: "loudness", ok: true, warn: true, detail: "could not measure" };
  const ok = Math.abs(L.I + 14) <= 1.2 && L.TP <= -0.9;
  return { id: "loudness", ok, detail: `${L.I} LUFS, peak ${L.TP} dBFS (target -14 ±1 LUFS, peak at most -1)` };
}

/** a loop's sound joins without a click: the last and first samples meet smoothly */
export function checkSeam(file) {
  const r = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "1", "-ar", "44100", "-"], { maxBuffer: 1 << 28 });
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length / 4); if (x.length < 100) return { id: "loop-seam", ok: true, warn: true, detail: "no audio to check" };
  let typ = 0; for (let i = 1; i < x.length; i += 7) typ = Math.max(typ, Math.abs(x[i] - x[i - 1]));
  const jump = Math.abs(x[0] - x[x.length - 1]);
  return { id: "loop-seam", ok: jump <= typ * 1.1 + 1e-4, detail: `the sound jumps ${jump.toFixed(4)} at the loop point (largest step inside: ${typ.toFixed(4)})` };
}

/** the handwritten words sit on a calm patch: little of their box on strong photo edges (leaves, slats, railings) */
export function checkWordsCalm(clutter = [], max = 0.12) {
  const bad = clutter.map((c, i) => ({ c, i })).filter((x) => x.c != null && x.c > max);
  if (!bad.length) return { id: "words-calm", ok: true, detail: clutter.some((c) => c != null) ? `the words sit on calm photo (${clutter.map((c, i) => c == null ? null : `scene ${i + 1} ${Math.round(c * 100)}%`).filter(Boolean).join(", ")} on strong edges)` : "no words" };
  return { id: "words-calm", ok: true, warn: true, detail: `the words sit on busy detail in ${bad.map((x) => `scene ${x.i + 1} (${Math.round(x.c * 100)}% of their box on strong edges)`).join(", ")} and there was no calm spot clear of the friend to move them to: put them on one line, shorten them, or set wordsAt to a calm patch of sky, water or wall` };
}

export function runChecks({ wordsClutter, wordsClutterMax, spec, plan, measures, boxes, motion, contacts, props, film, audio, beatInfo, userTrack, size, stageInfo, sizes }) {
  const checks = [checkSize(sizes || []), checkWordsClear(motion), checkWordsCalm(wordsClutter || [], wordsClutterMax), checkLimbs(motion), checkFeet(motion), checkSmooth(motion), checkStage(stageInfo, contacts, motion), checkProps(props), checkLegibility(measures, LEGIBLE, spec.scenes.map((s) => s.template)),
    checkBeats({ beats: plan.beats.filter((t) => t >= 0 && t <= plan.seconds), onsets: beatInfo.onsets, userTrack }), checkSafeArea(boxes, size, spec.format)];
  if (film) checks.push(checkLoudness(film));
  if (film && plan.loop && audio) checks.push(checkSeam(audio));
  return { checks };
}

export function writeReport(out, res, { name, music, outputs, plan }) {
  const scenes = (plan?.scenes || []).map((s, i) => `- Scene ${i + 1}: ${s.actors.map((a) => `${a.key}, ${a.clips.map((c) => c[0]).filter((n) => !["hold", "land"].includes(n)).join(" > ")}`).join("; ")}`);
  writeFileSync(join(out, "quality-report.json"), JSON.stringify(Object.assign({ name, music, outputs }, res), null, 1));
  const md = [`# Quality report: ${name}`, "", `Music: ${music}`, "", "What happens:", ...scenes, "", "| Check | Result | Detail |", "|---|---|---|", ...res.checks.map((c) => `| ${c.id} | ${c.ok && !c.warn ? "pass" : c.warn ? "warn" : "FAIL"} | ${c.detail.replace(/\|/g, "/")} |`), "", "Files:", ...outputs.map((f) => `- ${f}`), ""].join("\n");
  writeFileSync(join(out, "quality-report.md"), md);
}
