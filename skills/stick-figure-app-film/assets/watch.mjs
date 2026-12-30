// Watches a told story without drawing it: is he inside the picture, is he big enough to read, does anything jump, float, sit on
// something else, streak past for too long or stand still? The film command runs this before it spends time on pictures.
import { clamp, lerp } from "./tools.mjs";
export const LIMITS = { small: 0.27, smallShare: 0.24, out: 0.22, jump: 66, streak: 1.05, still: 1.1, face: 0.35, float: 0.2 };

/** The view at a second: what part of the page the camera shows. */
export function viewAt(S, at) { const c = S.camera(at), w = c[2] * S.q, h = (w * S.format.size[1]) / S.format.size[0]; return { cx: c[0], cy: c[1], w, h, x: c[0] - w / 2, y: c[1] - h / 2 }; }
/** Points that tell where he is: feet, seat, neck, head, hands. */
export function bodyAt(S, at) { const fg = S.figure(at), k = S.skel(fg), u = (p) => S.unit(fg, p); return { fg, feet: [u([fg.pose.fLx, -fg.pose.fLy]), u([fg.pose.fRx, -fg.pose.fRy])], head: u(k.headC), top: u([k.headC[0], k.headC[1] - 16]), hands: (k.hands ?? []).map(u), hip: u([fg.pose.px, fg.pose.py]) }; }

export function watch(S, limits = {}) {
  const L = { ...LIMITS, ...limits }, HZ = 60, n = Math.floor(S.seconds * HZ), out = [], add = (t, kind, text) => { const p = out.find((q) => q.kind === kind && Math.abs(q.to - t) < 0.12); if (p) { p.to = t; p.n++; } else out.push({ kind, t, to: t, n: 1, text }); };
  const jumps = S.acts.filter((a) => a.jump).map((a) => a.t), near = (t, l, d = 0.03) => l.some((x) => Math.abs(x - t) < d); let was = null, small = 0, seen = 0, fast = 0, longest = 0, fastAt = 0, still = 0, stillAt = 0, face = 0, air = 0; const size = [];
  const lands = () => S.stage.blocks; const wall = S.end?.t.wall ?? 1e9;
  for (let i = 0; i <= n; i++) {
    const at = i / HZ, v = viewAt(S, at), b = bodyAt(S, at), p = S.pointer(at), px = 1080 / Math.min(v.h, v.w); // px: 1080-line pixels per unit
    const all = [...b.feet.flat(), ...b.head, ...p.p, p.rot, v.cx, v.cy, v.w]; if (all.some((x) => !Number.isFinite(x))) { add(at, "broken", "a place is not a number"); continue; }
    const hidden = b.fg.behind, tall = Math.abs(Math.max(b.feet[0][1], b.feet[1][1]) - b.top[1]) / v.h, share = (S.TALL ?? 150) / (v.w * 0.5625); if (!(S.end && at > wall)) { seen++; size.push(share); if (share < L.small) small++; }
    // inside the picture
    const o = Math.max(v.x - b.head[0] + 24, b.head[0] - v.x - v.w + 24, v.y - b.head[1] + 24, b.head[1] - v.y - v.h + 24) / v.h; if (o > 0 && !hidden) add(at, "out", "his head leaves the picture"); const po = Math.max(v.x - p.p[0], p.p[0] - v.x - v.w, v.y - p.p[1], p.p[1] - v.y - v.h) / v.h; if (at > 0.3 && po > 0.02 && !p.hide) add(at, "hand out", "the pointer leaves the picture");
    if (was) {
      const d = Math.hypot(b.hip[0] - was.b.hip[0], b.hip[1] - was.b.hip[1]), dp = Math.hypot(p.p[0] - was.p.p[0], p.p[1] - was.p.p[1]), cut = near(at, jumps); if (d > L.jump && !cut) add(at, "jump", `he jumps ${Math.round(d)} units in one frame`); if (dp > L.jump * 1.95 && !cut) add(at, "hand jump", `the pointer jumps ${Math.round(dp)} units in one frame`);
      const pace = (Math.hypot(v.cx - was.v.cx, v.cy - was.v.cy) / v.w) * HZ; if (pace > 1.35) { if (!fast) fastAt = at; fast += 1 / HZ; longest = Math.max(longest, fast); if (fast > L.streak) add(fastAt, "streak", "the page only streaks past for more than a second"); } else fast = 0;
      const move = (d + dp + Math.hypot(v.cx - was.v.cx, v.cy - was.v.cy) + Math.abs(b.head[0] - was.b.head[0]) + Math.abs(b.hands.flat().reduce((a, x, j) => a + Math.abs(x - (was.b.hands.flat()[j] ?? x)), 0))) * px * HZ; if (move < 26) { if (!still) stillAt = at; still += 1 / HZ; if (still > L.still && at < S.seconds - 0.05) add(stillAt, "still", "nothing moves"); } else still = 0;
      // the hand over his face
      const hx = Math.hypot(p.p[0] - b.head[0], p.p[1] - b.head[1]); if (hx < 34 * S.f && !p.under && !hidden && b.fg.hat === undefined) { face += 1 / HZ; if (face > L.face) add(at, "face", "the hand covers his face"); } else face = 0;
      // something has to hold him up when he is not flying
      const vy = ((b.fg.root[1] - was.b.fg.root[1]) * HZ), low = Math.max(b.feet[0][1], b.feet[1][1], b.hip[1] + 6), fx = b.hip[0]; let held = Math.abs(b.fg.root[1] - S.stage.floor) < 6 || b.fg.grip || hidden || b.fg.hat > 0 || at > wall - 0.6 || b.fg.held; if (!held) { if (Math.abs(low - S.stage.floor) < 8 * S.f) held = true; else for (const q of lands()) { const c = S.block(q.id, at); if (c.gone) continue; const l = S.ledge(q.id, fx, at); if (Math.abs(l[0] - fx) < 40 * S.f && Math.min(Math.abs(l[1] - low), Math.abs(l[1] - b.fg.root[1])) < 11 * S.f) { held = true; break; } } } const acc = was.vy == null ? 0 : Math.abs(vy - was.vy) * HZ; if (!held && Math.abs(vy) < 60 && acc < 500) { air += 1 / HZ; if (air > L.float) add(at, "floats", "nothing holds him up"); } else air = 0; b.vy = vy;
    }
    was = { b, p, v, vy: b.vy };
  }
  for (const m of S.marks) if (m.kind === "bang" && Array.isArray(m.at)) { const at = m.t + 0.1, v = viewAt(S, at), [x, y] = m.at, r = 30 * S.f; if (x - r / 2 < v.x || x + r / 2 > v.x + v.w || y - r < v.y || y + r / 2 > v.y + v.h) out.push({ kind: "mark out", t: at, to: at, n: 1, text: "the ! is cut by the edge of the picture" }); }
  if (small / Math.max(1, seen) > L.smallShare) out.push({ kind: "small", t: 0, to: S.seconds, n: small, text: `he is small for ${Math.round((100 * small) / seen)}% of the story` });
  return { problems: out.filter((q) => (q.kind === "hand out" ? q.n > 22 : q.n > 1) || !/^(out|hand out|face)$/.test(q.kind)), size: { least: Math.min(...size), median: size.sort((a, b) => a - b)[size.length >> 1], small: small / Math.max(1, seen) }, streak: longest };
}
