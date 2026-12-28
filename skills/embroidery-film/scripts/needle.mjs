// The needle at work on the first few stitches: up through the cloth, over, down again, and the thread drawn after it.
import { clamp, lerp } from "./geo.mjs";

const RISE = 0.26, SINK = 0.7; // the swing between them gets the most time: turning over is what the eye has to follow
export const LONG = 1.92; // the point is at 0, the eye at EYE along the shaft
const EYE = 1.82, ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((q) => q / l); };
const UP = unit([-0.62, 0.3, -0.72]), DOWN = UP.map((v) => -v); // from the point to the eye, coming up and going down
const SIDE = (() => { const s = [0.3, -0.85, 0.1], d = s[0] * UP[0] + s[1] * UP[1] + s[2] * UP[2]; return unit(s.map((v, i) => v - d * UP[i])); })();

/** Which stitches it is seen making: the first few that are long enough to follow with the eye. */
export const pick = (sewn, count = 2) => { const from = (min) => sewn.slice(0, 24).flatMap((q, i) => (q.len > min && q.len < 1.9 && q.kind !== "knot" ? [i] : [])).slice(0, count), lists = [0.13, 0.07, 0.045].map(from); return lists.find((l) => l.length === count) ?? []; }; // shorter ones where there is nothing else, as in small letters

/** jobs: [{ a, b, pts, from, to }], one after another. Returns where the needle is and how the thread runs at any time. */
export function work(jobs) {
  const at = (t) => { let i = 0; while (i < jobs.length - 1 && t >= jobs[i + 1].from) i++; const j = jobs[i]; return { j, i, k: clamp((t - j.from) / (j.to - j.from)) }; }, first = jobs[0].from, last = jobs.at(-1).to;
  const pose = (t) => { // the point's place, and the way the shaft runs from it
    const { j, k } = at(t), rise = ease(k / RISE), over = ease((k - RISE) / (SINK - RISE)), sink = ease((k - SINK) / (0.97 - SINK)), top = [j.a[0] - UP[0] * (EYE + 0.24), j.a[1] - UP[1] * (EYE + 0.24), -UP[2] * (EYE + 0.24)], above = [j.b[0] + DOWN[0] * 0.16, j.b[1] + DOWN[1] * 0.16, 0.16];
    if (k < RISE) return { tip: mix([j.a[0], j.a[1], -0.06], top, rise), dir: UP };
    if (k < SINK) { const dir = turn(over), eye0 = add(top, UP, EYE), eye1 = add(above, DOWN, EYE), eye = mix(eye0, eye1, over); eye[2] += 0.5 * Math.sin(Math.PI * over); return { tip: over < 1 ? add(eye, dir, -EYE) : above, dir }; }
    return { tip: add(above, DOWN, -(EYE + 0.5) * sink), dir: DOWN };
  };
  const show = (t) => t >= first && t < last, loc = (t) => pose(t).tip, rot = (t) => { const [x, y, z] = pose(t).dir; return [0, Math.acos(clamp(z, -1, 1)), Math.atan2(y, x)]; };
  /** n points of thread from where the last stitch ended to the eye. */
  const thread = (t, n) => {
    const { j, k } = at(t), { tip, dir } = pose(t), eye = add(tip, dir, EYE), in0 = [j.a[0], j.a[1], -0.03], tight = ease((k - 0.78) / 0.21);
    if (eye[2] < 0 && k < 0.5) return line(in0, [j.a[0] + 0.01, j.a[1], -0.3], n);
    if (eye[2] > 0) { const far = Math.hypot(eye[0] - j.a[0], eye[1] - j.a[1], eye[2]), sag = far * 0.24, c1 = [j.a[0] + (eye[0] - j.a[0]) * 0.1 - 0.12 * far, j.a[1] + (eye[1] - j.a[1]) * 0.1 + 0.1 * far, 0.32 * far], c2 = [lerp(j.a[0], eye[0], 0.72), lerp(j.a[1], eye[1], 0.72) + 0.05 * far, Math.max(0.04, eye[2] - sag)]; return bezier(in0, c1, c2, eye, n); }
    const h = lerp(0.72, 0, tight), rest = along(j.pts, n), m = mix(j.a, j.b, 0.5), loop = bezier(in0, [m[0] - 0.5 * h - 0.1, m[1] + 0.55 * h, h * 1.1], [m[0] + 0.35 * h, m[1] + 0.5 * h, h], [j.b[0], j.b[1], -0.04], n); return loop.map((p, i) => mix(p, rest[i], tight));
  };
  return { first, last, show, loc, rot, thread, pose };
}
const add = (p, d, s) => [p[0] + d[0] * s, p[1] + d[1] * s, p[2] + d[2] * s], line = (a, b, n) => Array.from({ length: n }, (_, i) => mix(a, b, i / (n - 1)));
const bezier = (a, b, c, d, n) => Array.from({ length: n }, (_, i) => { const t = i / (n - 1), u = 1 - t; return a.map((_, k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]); });
function along(p, n) { const s = [0]; for (let i = 1; i < p.length; i++) s.push(s[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1], p[i][2] - p[i - 1][2])); let j = 1; return Array.from({ length: n }, (_, i) => { const d = (s.at(-1) * i) / (n - 1); while (j < p.length - 1 && s[j] < d) j++; return mix(p[j - 1], p[j], clamp((d - s[j - 1]) / (s[j] - s[j - 1] || 1))); }); }
/** Turns over with its side toward the viewer. */
const turn = (k) => UP.map((v, i) => v * Math.cos(k * Math.PI) + SIDE[i] * Math.sin(k * Math.PI));

/** Adds needle and thread to a film. The thread is one tube that takes a new shape every frame. */
export function addNeedle(film, jobs, { material, radius, needleShape }) {
  const w = work(jobs), n = 26, m = 7, f0 = Math.max(0, Math.ceil(w.first * film.fps)), f1 = Math.floor(w.last * film.fps); if (f1 <= f0) return w; needleShape(film, "needle", { loc: w.loc, rot: w.rot, show: (t) => w.show(t) });
  const tube = (t) => { const p = w.thread(t, n), out = p.map((q, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)], d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), s = unit(Math.abs(d[2]) > 0.95 ? [d[1] * 0 + 1, 0, 0] : [-d[1], d[0], 0]), u = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]]; return { q, s, u }; }); return (_, __, i, j) => { const { q, s, u } = out[i], a = (-j / (m - 1)) * Math.PI * 2, c = Math.cos(a) * radius, z = Math.sin(a) * radius; return [q[0] + s[0] * c + u[0] * z, q[1] + s[1] * c + u[1] * z, q[2] + s[2] * c + u[2] * z]; }; };
  const frames = Array.from({ length: f1 - f0 + 1 }, (_, i) => f0 + i); film.grid("thread", { nx: n, ny: m, at: tube(f0 / film.fps), material, show: (t) => t >= f0 / film.fps - 1e-6 && t <= f1 / film.fps + 1e-6, shapes: frames.slice(1).map((f) => ({ at: tube(f / film.fps), amount: (t) => (Math.abs(t * film.fps - f) < 0.5 ? 1 : 0) })) }); return w;
}
