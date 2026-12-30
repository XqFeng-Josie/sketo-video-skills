// The camera, on paper. Nothing here draws: it says where each picture lies on the screen at a moment of a flight.
// A placement { scale, turn, a, to } puts the picture's point `a` on the screen point `to`, scaled and turned about it.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
export const mix = (a, b, u) => a + (b - a) * u;
/** The next picture is this much larger than the opening it is first seen through. */
export const FULL = 1.42;
const RAD = Math.PI / 180;

/** How far into the opening the camera is, 0 to 1 (as a share of the zoom's exponent): it leaves gently and is fast when it passes the edge. */
export const ease = (x) => { x = clamp(x); return 0.55 * x * x * x * (x * (6 * x - 15) + 10) + 0.45 * x ** 2.4; };

/** screen point -> picture point, as { a, b, x, y }: px = a*sx - b*sy + x, py = b*sx + a*sy + y */
export function inverse({ scale, turn, a, to }) { const c = Math.cos(-turn * RAD) / scale, s = Math.sin(-turn * RAD) / scale; return { a: c, b: s, x: a[0] - c * to[0] + s * to[1], y: a[1] - s * to[0] - c * to[1] }; }
export const apply = (m, [x, y]) => [m.a * x - m.b * y + m.x, m.b * x + m.a * y + m.y];

/**
 * One moment of a flight through an opening.
 *   t 0…1 · z1 how many times closer the camera ends up · p the opening's middle, in picture points · k how large the
 *   next picture is when it is first seen (1 = it fills the screen) · roll degrees · drift the slow push-in that never stops
 * Returns the picture being left (`out`) and the one inside the opening (`next`).
 */
export function flight({ t, z1, p, k, roll = 0, drift = 1, W, H }) {
  const e = ease(t), z = z1 ** e * drift, u = 1 - 1 / z, C = [W / 2, H / 2], to = [mix(p[0], C[0], u), mix(p[1], C[1], u)];
  const x = k * z, home = smooth((t - 0.45) / 0.55); let w = (x ** -4 + 1) ** (-1 / 4); w = Math.min(x, mix(w, 1, home)); // grows with the opening, then settles at full size
  const turned = smooth(Math.log(Math.max(1, z)) / Math.log(Math.max(1.5, 1 / k))), rot = -roll * turned; // the roll is over by the time the next picture fills the screen
  return { z, e, out: { scale: z, turn: rot, a: p, to }, next: { scale: w, turn: (roll + rot) * (1 - home), a: C, to: [mix(to[0], C[0], home), mix(to[1], C[1], home)] } };
}

/** How much of the other picture is seen in the opening at film frame x, 0 to 1. Flying in, it comes up over `peek` frames before the camera sets off; backing out, it is gone when the camera has landed. */
export const opened = ({ kind, f0, f1 }, x, peek) => (kind === "in" ? smooth((x - f0 + peek) / (peek + 0.16 * (f1 - f0))) : smooth((f1 - x) / Math.min(peek, 0.45 * (f1 - f0))));

/** The part of a source picture that is shown: [across, down, closer]. Always the format's shape, always inside the picture. */
export function cover([w, h], [W, H], [fx = 0.5, fy = 0.5, zoom = 1] = []) {
  const k = Math.min(w / W, h / H) / Math.max(1, zoom), cw = W * k, ch = H * k; return { x: clamp(fx * w - cw / 2, 0, w - cw), y: clamp(fy * h - ch / 2, 0, h - ch), w: cw, h: ch };
}
/** Between two crops; the zoom changes evenly to the eye. */
export function view(a, b, u) {
  if (u <= 0) return a; if (u >= 1) return b; const w = a.w * (b.w / a.w) ** u, same = Math.abs(a.w - b.w) < 1e-6, v = same ? u : (w - a.w) / (b.w - a.w), h = (w * a.h) / a.w;
  return { x: mix(a.x, b.x, v), y: mix(a.y, b.y, v), w, h };
}

/**
 * Which second of a clip is shown at film second t. It plays at one speed and slows to a stop on `to`, the picture the
 * camera leaves through, `stop` seconds after the flight begins at `go`. With `wait` it stands still at first (the camera
 * is still backing out of it) and gets going over `wake` seconds.
 */
export function rate({ from, to, start, go, stop, wait = 0, wake = 0 }) {
  const a = start + wait, b = a + wake, c = Math.max(b, go), d = c + stop, sum = wake / 2 + (c - b) + stop / 2, speed = (to - from) / Math.max(1e-6, sum);
  const f = (t) => { if (t <= a) return from; if (t >= d) return to; let s = 0; if (t < b) return from + (speed * (t - a) ** 2) / (2 * wake); s += wake / 2; if (t < c) return from + speed * (s + t - b); s += c - b; const u = t - c; return from + speed * (s + u - (u * u) / (2 * stop)); };
  f.speed = speed; return f;
}
