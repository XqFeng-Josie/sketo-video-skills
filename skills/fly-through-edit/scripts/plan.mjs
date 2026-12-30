// When everything happens, in beats. The camera lands on a new picture on a whole beat, always.
import { rate } from "../assets/geometry.mjs";
export const FPS = 30, FLIGHT = 0.8; // seconds a flight takes unless a shot says otherwise
const READ = 24; // letters a second, for the names: a glance, not a careful read

export function plan(S, fpb) {
  const bs = fpb / FPS, n = S.shots.length, f0 = Math.max(1, Math.round((FLIGHT / bs) * 10) / 10); let land = 0; const shots = S.shots.map((s) => ({ ...s })), moves = [];
  for (const [i, s] of shots.entries()) {
    const last = i === n - 1; let b = s.beats; if (b == null) { const read = Math.max(s.word ? 1.1 + (s.word.length + (s.small?.length ?? 0)) / READ : 0, s.label ? 0.7 + (s.label.length + (s.sub?.length ?? 0)) / READ : 0, 1.35) + FLIGHT; b = Math.max(3, Math.ceil(read / bs - 0.15)); if (s.kind === "clip" && s.to != null) b = Math.max(3, Math.round((s.to - s.from) / bs)); if (last && !S.loop) b = Math.max(b + 1, 6); }
    s.beats = b; s.land = land; land += b;
  }
  for (const [i, s] of shots.entries()) { const last = i === n - 1; if (last && !S.loop) continue; const to = last ? 0 : i + 1, back = !last && !!shots[i + 1].in, d = Math.min((last ? s : shots[i + 1]).flight ?? f0, s.beats - 0.8), at = s.land + s.beats; moves.push({ i, to, kind: back ? "back" : "in", from: at - d, land: at, d, loop: last }); }
  for (const s of shots) if (s.kind === "clip" && s.to == null) s.to = Math.min(s.seconds, s.from + (s.beats + 0.6) * bs);
  return { shots, moves, beats: land, bs };
}
export const STOP = 0.55; // a clip has come to rest this far into the flight out of it
/** Which second of clip i is on screen at film second t. `.seen` is the same for the end of a loop, where the first shot comes back. */
export function clipTime(P, i, time) {
  const s = P.shots[i], into = P.moves.find((m) => m.to === i), out = P.moves.find((m) => m.i === i), end = time(P.beats), lead = into ? time(into.land) - time(into.from) : 0, start = i ? time(into.from) : -lead, back = into?.kind === "back" ? lead : 0;
  let go = end, stop = 0; if (out?.kind === "in") { const g = time(out.from), D = time(out.land) - g; go = g; stop = STOP * D; if (s.hold) { stop = 0.3; go = Math.max(start + lead + 0.1, g - s.hold * P.bs - 0.3); } } else if (out) go = time(out.land);
  const f = rate({ from: s.from, to: s.to, start, go, stop, wait: back * 0.55, wake: back * 0.45 }), at = (t) => f(t); at.speed = f.speed; at.seen = (t) => f(t - end); at.start = start; at.end = out ? time(out.land) : end; return at;
}
