// Lays the scenes on the beat, decides how each hands over to the next, and lists what is heard when.
import { SCORE, VIA } from "./score.mjs";
export const FPS = 30;

/** How a scene is entered when reel.json doesn't say. Mostly plain cuts; the big moves are kept for the turns of the story. */
function way(s, before, slow) {
  if (!before) return "cut"; if (before.type === "name") return "reveal";
  const tiles = slow ? "cut" : "blocks"; // too loud for a calm film
  if (before.type === "ask") return tiles; if (before.type === "ring" || before.type === "wall") return s.type === "name" ? "cut" : "close";
  if (s.type === "ring") return "open"; if (before.type === "window" && ["full", "pile", "columns", "scroll", "contact"].includes(s.type)) return tiles; return "cut";
}
/** scenes: from spec.check. Returns { scenes, beats, events, sections, drop, errors }. */
export function plan(scenes, fpb) {
  const errors = [], out = []; let b = 0;
  scenes.forEach((s, k) => { const R = SCORE[s.type], min = R.min(s.p, fpb), L = s.beats ?? Math.ceil(R.len(s.p, fpb) - 1e-6), /* whole beats, so every scene starts on one */ via = s.via ?? way(s, scenes[k - 1], fpb >= 18); if (L < min - 1e-6) errors.push(`scenes[${s.i}] (${s.type}): ${L} beats is too short for what is in it; give it ${Math.ceil(min)} or more, or take something out`); out.push({ type: s.type, p: s.p, i: s.i, via, from: b, L }); b += L; });
  const tail = out.at(-1), more = (4 - (b % 4)) % 4; tail.L += more; b += more; // the film ends on a full bar
  const events = [];
  for (const [k, s] of out.entries()) {
    const next = out[k + 1]; s.p.leave = Boolean(next && next.via === "cut"); const T = SCORE[s.type].t(s.p, s.L, fpb); for (const e of SCORE[s.type].ev(s.p, s.L, T, fpb)) if (e.b < s.L) events.push({ ...e, b: s.from + e.b });
    if (k) { if (s.via === "cut" || s.via === "reveal") events.push({ b: s.from, k: "fly", d: 0.48 }, { b: s.from + 0.48, k: "land" }); else events.push({ b: s.from - VIA[s.via], k: s.via, d: VIA[s.via] }); }
  }
  const sections = out.map((s) => ({ from: s.from, to: s.from + s.L, energy: SCORE[s.type].energy })), big = out.find((s) => SCORE[s.type].energy === 3 && s.from >= 4) ?? out[Math.min(1, out.length - 1)];
  return { scenes: out, beats: b, events: events.sort((x, y) => x.b - y.b), sections, drop: big.from, errors };
}
/** The frames where the picture changes at once, for the check that they really sit on the beat. */
export function cuts(P, frameOf) { const l = []; for (const [k, s] of P.scenes.entries()) { const T = SCORE[s.type].t(s.p, s.L, 14); if (k && s.via === "cut" && s.type !== "name") l.push({ b: s.from, what: `scenes[${s.i}]` }); if (s.type === "match") for (let i = 1; i < s.p.pieces.length; i++) l.push({ b: s.from + i * T.step, what: `scenes[${s.i}] picture ${i + 1}` }); if (s.type === "collage") for (let i = 1; i < s.p.sets.length; i++) l.push({ b: s.from + i * T.step, what: `scenes[${s.i}] set ${i + 1}` }); } return l.map((c) => ({ ...c, f: frameOf(c.b) })); }
