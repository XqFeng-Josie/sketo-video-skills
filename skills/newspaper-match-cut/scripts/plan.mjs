// The cut: which page is on screen at every frame, where the camera is, and what makes a sound.
//   front, clipping  marker, run-up, fast pages with a few holds, the brake, the last page held close, then the slow pull-back
//   stop             fast pages from the first frame, then dead still on the last page while the camera keeps leaning in
//   loop             fast pages only; the end meets the start
export const FPS = 30;
const OPEN = 24, RUNUP = [7, 5, 4, 3, 3], BRAKE = [3, 3, 4, 5, 7, 9], CLOSE = { front: 36, clipping: 36, stop: 40 }, PULL = 66, REST = 48;
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x)), io = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2), glide = (x) => 1 - (1 - x) ** 3 * (1 + 3 * x); // glide: off gently, long settle
/** Shares `frames` out by weight; no page gets fewer than its weight's whole frames as long as frames >= the sum. */
export function spread(weights, frames) { const all = weights.reduce((a, b) => a + b, 0), out = []; let acc = 0, at = 0; for (const w of weights) { acc += w; const to = Math.round((acc / all) * frames); out.push(to - at); at = to; } return out; }

/** beat(n) = frame of the n-th beat after the film's first (0 -> 0), or null without music. */
export function cut({ ending, open, acts, last, pace = 2, beat = null }) {
  const seg = [], ev = []; let f = 0, b = 0; const put = (page, len, what) => { seg.push({ page, from: f, to: f + len, what }); f += len; };
  const until = (len, least = len) => { if (!beat) return len; while (beat(b) < f + least - 0.5) b++; return Math.round(beat(b)) - f; }; // up to the first beat that leaves room for it
  if (open != null) put(open, until(OPEN), "open");
  acts.forEach((a, i) => {
    const slow = open != null, w = a.pages.map((_, k) => Math.max(pace, slow && i === 0 ? RUNUP[k] ?? 0 : 0, slow && i === acts.length - 1 ? BRAKE[k - a.pages.length + BRAKE.length] ?? 0 : 0));
    let len = until(w.reduce((x, y) => x + y, 0)); if (beat && ending === "loop") { while (b % 4) b++; len = Math.round(beat(b)) - f; }
    spread(w, len).forEach((n, k) => put(a.pages[k], n, "fast"));
    if (a.hold) put(a.hold.page, until(a.hold.read, a.hold.read * 0.85), "hold");
  });
  const land = f, landBeat = b;
  if (last) { const near = until(Math.max(CLOSE[ending], last.read)); put(last.page, near + (ending === "stop" ? 0 : PULL + REST), "last"); return { seg, total: f, land, landBeat, away: ending === "stop" ? null : land + near }; }
  return { seg, total: f, land: null, landBeat, away: null };
}
/** The camera and the stroke for every frame. rest: where the last sheet comes to lie {x, y, z, rot}. */
export function film(c, { ending, box, rest }) {
  const C = [box.x + box.w / 2, box.y], last = c.land == null ? null : c.seg.at(-1), frames = [], ev = [], close = last ? (c.away ?? c.total) - last.from : 0;
  for (const s of c.seg) for (let i = s.from; i < s.to; i++) {
    let z, x = C[0], y = C[1], rot = 0, prog = 1, dof = 1, vig = 1;
    if (!last) z = 1.02 + 0.02 * Math.sin((i / c.total) * Math.PI * 2);
    else {
      z = 1 + (ending === "stop" ? 0.05 : 0.08) * Math.min(1, i / last.from);    // the push runs under the cuts…
      if (s === last) z *= 1 + 0.04 * Math.min(1, (i - s.from) / close);          // …and is all that moves once they stop
      if (s.what === "open") prog = io(clamp((i - 5) / 11));
      if (c.away != null && i >= c.away) { const e = glide(clamp((i - c.away) / PULL)), drift = 1 + 0.018 * clamp((i - c.away) / (PULL + REST)); z = Math.exp(Math.log(z) * (1 - e) + Math.log(rest.z) * e) * drift; x += (rest.x - x) * e; y += (rest.y - y) * e; rot = rest.rot * e; dof = 1 - 0.92 * e; vig = 1 - 0.35 * e; }
    }
    frames.push({ i, page: s.page, x, y, z, rot, prog, dof, vig, fast: s.what === "fast" });
  }
  if (c.seg[0].what === "open") ev.push({ k: "mark", t: 5 / FPS, len: 11 / FPS });
  c.seg.slice(1).forEach((s, i) => ev.push({ k: s === last ? "land" : s.what === "hold" ? "stop" : "cut", t: s.from / FPS, n: i, frames: s.to - s.from }));
  if (c.away != null) ev.push({ k: "pull", t: c.away / FPS, len: PULL / FPS });
  return { frames, ev, dur: c.total / FPS };
}
