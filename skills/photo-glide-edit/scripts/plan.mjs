// Timeline, framing, pair-aware order and the overlap score for the glide edit. Pure functions, no I/O.
//
// The model, measured from the reference edit:
// - every photo has a peak time; photos peak one step apart (reference: 0.25 s, i.e. a 0.5 s clip on
//   each of two tracks, the second track offset by half a clip);
// - a photo is seen from the previous peak to the next one, its opacity rising 0 -> 1 -> 0, and the
//   neighbours' ramps are complementary, so the frame is always a two-photo double exposure that is
//   clean for an instant at each peak;
// - every photo glides the same way at the same screen speed: 0.363 of the frame width over its life,
//   which is 0.0243 W per frame at the reference's 30 fps and 0.25 s step, at a 1.336x cover zoom.

export const FPS = 30;
export const FORMATS = { "9:16": [1080, 1920], "4:5": [1080, 1350], "3:4": [1080, 1440], "1:1": [1080, 1080], "16:9": [1920, 1080] };
export const REF = { step: 0.25, travel: 0.363, zoom: 1.3364, wPerFrame: 0.0243 };
export const LEAD = 0.8; // the opening photo has the screen to itself
export const HOLD = 2.1; // the last photo holds, easing to a stop, with the caption
export const DIP = 0.3; // then dips to black
export const TAIL = HOLD + DIP;
export const ECHO_MAX = 10.5; // the echo variant is capped at about 10 s (owner, 2026-12-20)

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/**
 * Peak times. beats: the music's beat times on the film clock (seconds), or null for a fixed tempo.
 * arc: "steady" (every photo one step apart, the reference) or "ramp" (the first and last few photos
 * slow to whole beats). The step is the beat subdivision nearest the reference's 0.25 s. With few
 * photos the film would be too short at that pace, so it slows to the next coarser subdivision (one
 * photo per beat at most); with many it goes finer. Photos are never repeated to fill time.
 */
export function peakTimes(n, { beats = null, bpm = 105, arc = "steady", rampPhotos = 3, lead = LEAD, tail = TAIL, minLength = 7, maxLength = 24 } = {}) {
  const beatLen = beats && beats.length > 1 ? median(diff(beats)) : 60 / bpm;
  let div = [1, 2, 4].reduce((b, d) => (Math.abs(beatLen / d - REF.step) < Math.abs(beatLen / b - REF.step) ? d : b), 1);
  const span = (d) => (n - 1) * (beatLen / d) + lead + tail;
  while (div > 1 && span(div) < minLength) div /= 2;
  while (div < 4 && span(div) > maxLength) div *= 2;
  const grid = (k) => {
    const bi = Math.floor(k / div), f = (k % div) / div;
    if (!beats) return lead + (k / div) * beatLen;
    const b0 = beats[bi] ?? beats.at(-1) + (bi - beats.length + 1) * beatLen;
    const b1 = beats[bi + 1] ?? b0 + beatLen;
    return b0 + f * (b1 - b0);
  };
  const steps = [];
  for (let i = 0; i < n; i++) {
    let w = 1;
    if (arc === "ramp") {
      const e = Math.min(i, n - 1 - i);
      if (e < rampPhotos) w = Math.max(1, Math.round([div, div * 0.75, div / 2][e] ?? 1));
    }
    steps.push(w);
  }
  const peaks = [];
  let k = 0;
  for (let i = 0; i < n; i++) { peaks.push(grid(k)); k += steps[i]; }
  return { peaks, div, beatLen, step: beatLen / div, length: peaks[n - 1] + tail };
}

/** How many photos the echo variant can take within ECHO_MAX at a given step. */
export function echoCapacity(step, { lead = LEAD, tail = TAIL, max = ECHO_MAX } = {}) {
  return Math.max(2, Math.floor((max - lead - tail) / step + 1));
}

// The echo: each photo carries one trailing ghost of itself, a little behind it along its glide and at
// most 35% of its weight. Two full copies of every photo,
// crossing at 50/50, read as a doubled dog with ghost legs, with a third photo arriving.
export const ECHO = { lag: 0.22, weight: 0.32, rise: 0.12 };

/**
 * The copies of photo i on screen at time t: the photo itself, and for the echo variant a trailing ghost.
 * Each copy is { u: where along its glide (share of the life, as transformAt's u), w: its share of the
 * photo's opacity }. The shares add to 1.
 */
export function copiesAt(i, t, peaks, fr, { echo = false } = {}) {
  const { u } = transformAt(i, t, peaks, fr);
  if (!echo) return [{ u, w: 1 }];
  // the ghost breathes: gone at the photo's clean peak, full a little either side of it, and absent from
  // the opener's rest and the held ending, so the first frame and the poster are clean
  // ...and only while the photo dominates the frame, so a crossfade stays two photos, not four layers
  const n = peaks.length;
  let w = ECHO.weight * smooth(0, ECHO.rise, Math.abs(u)) * smooth(0.55, 0.8, opacity(i, t, peaks));
  if ((i === 0 && u < 0) || (i === n - 1 && u > 0)) w = 0;
  return w > 0 ? [{ u, w: 1 - w }, { u: u - ECHO.lag, w }] : [{ u, w: 1 }];
}

/** Pick k of n photos spread evenly through the user's order, always keeping the first and the last. */
export function spread(n, k) {
  if (k >= n) return [...Array(n).keys()];
  return Array.from({ length: k }, (_, i) => Math.round((i * (n - 1)) / (k - 1)));
}

/**
 * Opacity of photo i at time t: ramps between neighbouring peaks (complementary). The first photo is on
 * screen, whole, from the first frame; the last holds from its peak for `hold` s and dips out over
 * `fadeOut` s. `ease` mixes in a smoothstep (0 = linear; the reference is close to 0.3).
 */
export function opacity(i, t, peaks, { hold = HOLD, fadeOut = DIP, ease = 0.3 } = {}) {
  const n = peaks.length, T = peaks[i];
  const prev = i > 0 ? peaks[i - 1] : T - (peaks[1] - peaks[0]);
  const shape = (x) => { x = clamp(x, 0, 1); return (1 - ease) * x + ease * x * x * (3 - 2 * x); };
  if (t <= T) return i === 0 ? 1 : t <= prev ? 0 : shape((t - prev) / (T - prev));
  if (i === n - 1) return t <= T + hold ? 1 : 1 - shape((t - T - hold) / fadeOut);
  const next = peaks[i + 1];
  return t >= next ? 0 : 1 - shape((t - T) / (next - T));
}

/**
 * The direction a photo glides. Horizontal variants glide a portrait photo vertically in a landscape
 * frame (owner, 2026-12-20): a sideways glide would need 1.8-2.2x cover and crop a face to a mouth and nose.
 */
export function glideDir(variantDir, photo, W, H) {
  if (variantDir[0] !== 0 && W > H && photo.h > photo.w * 1.05) return [0, -1];
  return variantDir;
}

/**
 * Framing of one photo for a W x H frame.
 * photo: { w, h, focus: [fx, fy] (0-1), box: [x0, y0, x1, y1] (0-1) or null, faces: bool }
 * motion: { dir: [dx, dy] unit, travel (share of the frame side it moves along), push (zoom gain over the
 *   life, push-in variant) }
 * Returns the zoom z (frame px per photo px) and the photo-centre offset at the peak, o0 (px from the
 * frame centre), chosen so the subject sits near the frame centre at its peak and the photo covers the
 * frame for its whole life; and how far the subject box is inside the frame at the peak (`inside`).
 */
// centerAt: where in its glide (u, -0.5..0.5 of the life) the subject should be centred. 0 is the peak.
// range: the part of the glide the photo is actually seen over. A middle photo glides its whole life
// [-0.5, 0.5]; the opener starts a quarter in [-0.25, 0.5] and the held last photo eases to a stop a
// quarter past its peak [-0.5, 0.25] (transformAt), which leaves room to keep its subject in view.
export function frame(photo, W, H, { dir = [1, 0], travel = REF.travel, push = 0, margin = 0.012, zoomCap = 1.45, centerAt = 0, range = [-0.5, 0.5] } = {}) {
  const along = dir[0] !== 0 ? W : H;
  const T = travel * along;
  const span = range[1] - range[0];
  const cover = Math.max(W / photo.w, H / photo.h);
  const need = Math.max(cover, (W + Math.abs(dir[0]) * T * span) / photo.w, (H + Math.abs(dir[1]) * T * span) / photo.h) * (1 + margin);
  const fx = photo.focus?.[0] ?? 0.5, fy = photo.focus?.[1] ?? 0.5;
  const targetY = photo.faces ? 0.42 : 0.5;
  const box = photo.box ?? [fx - 0.08, fy - 0.08, fx + 0.08, fy + 0.08];
  // the offset at the peak may sit anywhere that keeps the frame covered at both ends of the range
  const lim = (S, F, d) => { const s0 = (S - F) / 2, a = d * T * range[0], b = d * T * range[1]; return [-s0 - Math.min(a, b), s0 - Math.max(a, b)]; };
  let best = null;
  for (let z = need; z <= need * zoomCap + 1e-9; z *= 1.02) {
    const Sw = photo.w * z, Sh = photo.h * z;
    const [ax0, ax1] = lim(Sw, W, dir[0]), [ay0, ay1] = lim(Sh, H, dir[1]);
    const ox = clamp((0.5 - fx) * Sw - dir[0] * T * centerAt, ax0, ax1);
    const oy = clamp((0.5 - fy) * Sh + (targetY - 0.5) * H - dir[1] * T * centerAt, ay0, ay1);
    const rx = ox + dir[0] * T * centerAt, ry = oy + dir[1] * T * centerAt; // where it rests
    const bx0 = W / 2 + rx + (box[0] - 0.5) * Sw, bx1 = W / 2 + rx + (box[2] - 0.5) * Sw;
    const by0 = H / 2 + ry + (box[1] - 0.5) * Sh, by1 = H / 2 + ry + (box[3] - 0.5) * Sh;
    const inside = Math.min(bx0 / W, 1 - bx1 / W, by0 / H, 1 - by1 / H);
    const off = Math.hypot((bx0 + bx1) / 2 / W - 0.5, (by0 + by1) / 2 / H - targetY);
    let faceInside = 1;
    for (const f of photo.faceList || []) {
      // a face must be in view wherever the photo is clearly seen: from its peak to where it rests
      let m = 1;
      for (const u of [0, centerAt]) {
        const qx = ox + dir[0] * T * u, qy = oy + dir[1] * T * u;
        const fx0 = W / 2 + qx + (f.x - f.s / 2 - 0.5) * Sw, fx1 = W / 2 + qx + (f.x + f.s / 2 - 0.5) * Sw;
        const fy0 = H / 2 + qy + (f.y - (f.sy ?? f.s) / 2 - 0.5) * Sh, fy1 = H / 2 + qy + (f.y + (f.sy ?? f.s) / 2 - 0.5) * Sh;
        m = Math.min(m, fx0 / W, 1 - fx1 / W, fy0 / H, 1 - fy1 / H);
      }
      faceInside = Math.min(faceInside, m);
    }
    const cand = { z, o0: [ox, oy], inside, faceInside, off, T, cover: z / cover, need, range };
    if (inside >= 0.04 && off < 0.12 && faceInside >= 0.02) return cand;
    const score = Math.min(inside, faceInside < 1 ? faceInside : inside);
    if (!best || score > best.score + 0.02) best = { ...cand, score };
    if (push > 0) break;
  }
  return best;
}

/**
 * Transform of photo i at time t: centre offset (px) and zoom. The glide is linear over the photo's life
 * [prev peak, next peak] and passes o0 at the peak. The held last photo eases to a stop; the opening one
 * runs the same curve mirrored, so the film starts on a whole photo already in motion.
 */
export function transformAt(i, t, peaks, fr, { dir = fr.dir ?? [1, 0], push = fr.push ?? 0 } = {}) {
  const n = peaks.length, T = peaks[i];
  const prev = i > 0 ? peaks[i - 1] : T - (peaks[1] - peaks[0]);
  const next = i < n - 1 ? peaks[i + 1] : T + (T - prev);
  const life = next - prev;
  let u = (t - T) / life;
  // the ends ease out at the same speed they glide at: u = r(1 - e^(-dt / (r life))) has slope 1/life at 0
  const r1 = fr.range ? fr.range[1] : 0.5, r0 = fr.range ? -fr.range[0] : 0.5;
  if (i === n - 1 && t > T) u = r1 * (1 - Math.exp(-(t - T) / (r1 * life)));
  if (i === 0 && t < T) u = -r0 * (1 - Math.exp(-(T - t) / (r0 * life)));
  const o = [fr.o0[0] + dir[0] * fr.T * u, fr.o0[1] + dir[1] * fr.T * u];
  const z = fr.z * (1 + push * (u + 0.5));
  return { o, z, u, v: [dir[0] * fr.T / life, dir[1] * fr.T / life] };
}

function diff(a) { const d = []; for (let i = 1; i < a.length; i++) d.push(a[i] - a[i - 1]); return d; }
export function median(a) { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; }

// ---------- pair-aware ordering and the overlap score ----------
// Every frame is a double exposure of two photos, so the order decides what lies over what. At the middle
// of each crossfade photo A sits a quarter of its glide past its peak and B a quarter before. Scored:
// - colour: distance of the mean Lab colours (a warm beach over a blue night reads as a mistake);
// - bright: two very bright, pale photos in a row dissolve into milk (white walls over white walls);
// - face: a face over a busy area of the other photo (a face over strawberries or foliage), by size;
// - faces: two faces on top of each other;
// - subject: the main subject of a photo without faces (a lantern, a pedestrian, a bowl) over a busy
//   area of the other, or over the other's subject (a lantern over a bowl of ramen).
// Lower is better.

export const LIMITS = {
  face: 0.45,    // face over clutter (warn; FAIL when the face is big)
  bigFace: 0.12, // a face at least this share of the frame width is "big"
  clutter: 0.7,  // ...and FAILS over busyness at least this (foliage, a crowd, a shop front)
  sureFace: 30,  // ...if pico is sure it is a face (people facing the camera score 60-350; profiles, pets and odd textures less)
  faces: 0.5,    // face on face (warn)
  subject: 0.8,  // a subject over clutter or over another subject (warn)
  bright: 0.5,   // two bright, pale photos in a row (warn)
};

export function placeAt(p, fr, u) {
  return { o: [fr.o0[0] + fr.dir[0] * fr.T * u, fr.o0[1] + fr.dir[1] * fr.T * u], z: fr.z * (1 + (fr.push || 0) * (u + 0.5)), w: p.w, h: p.h };
}
const toScreen = (pl, x, y, W, H) => [W / 2 + pl.o[0] + (x - 0.5) * pl.w * pl.z, H / 2 + pl.o[1] + (y - 0.5) * pl.h * pl.z];
const toPhoto = (pl, sx, sy, W, H) => [(sx - W / 2 - pl.o[0]) / (pl.w * pl.z) + 0.5, (sy - H / 2 - pl.o[1]) / (pl.h * pl.z) + 0.5];

function busyAt(p, x, y) {
  if (x < 0 || y < 0 || x >= 1 || y >= 1) return 0;
  return p.busy[Math.floor(y * 12) * 12 + Math.floor(x * 12)];
}

// Faces of `a` (placed at pa) over the busy parts of `b` (placed at pb). Returns the worst size-weighted
// busyness, the busyness under the worst face, and that face's width on screen (share of W).
function faceOver(a, pa, b, pb, W, H) {
  let worst = 0, busy = 0, size = 0, q = 0;
  for (const f of a.faceList || []) {
    const r = f.s * 0.6; let s = 0, n = 0;
    for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
      const [sx, sy] = toScreen(pa, f.x + (i / 2) * r, f.y + (j / 2) * r * (a.w / a.h), W, H);
      if (sx < 0 || sy < 0 || sx > W || sy > H) continue;
      const [bx, by] = toPhoto(pb, sx, sy, W, H);
      s += busyAt(b, bx, by); n++;
    }
    if (!n) continue;
    const share = (f.s * a.w * pa.z) / W;
    const v = (s / n) * Math.min(1, share / 0.15);
    if (v > worst) { worst = v; busy = s / n; size = share; q = f.q ?? 100; }
  }
  return { v: worst, busy, size, q };
}
function faceOnFace(a, pa, b, pb, W, H) {
  let hit = 0;
  for (const f of a.faceList || []) for (const g of b.faceList || []) {
    const [ax, ay] = toScreen(pa, f.x, f.y, W, H), [bx, by] = toScreen(pb, g.x, g.y, W, H);
    const ra = f.s * a.w * pa.z / 2, rb = g.s * b.w * pb.z / 2;
    const d = Math.hypot(ax - bx, ay - by);
    if (d < ra + rb) hit = Math.max(hit, 1 - d / (ra + rb));
  }
  return hit;
}
// screen rectangle of a photo's subject box, clipped to the frame
function subjectRect(p, pl, W, H) {
  const [x0, y0] = toScreen(pl, p.box[0], p.box[1], W, H), [x1, y1] = toScreen(pl, p.box[2], p.box[3], W, H);
  return [clamp(x0, 0, W), clamp(y0, 0, H), clamp(x1, 0, W), clamp(y1, 0, H)];
}
// The subject of `a` (no faces) over the busy parts of `b`, and over b's own subject. A subject counts
// for as much as it stands out (`a.salient`, 0-1) and by its size on screen.
function subjectOver(a, pa, b, pb, W, H) {
  if (a.faces || !a.box) return 0;
  const r = subjectRect(a, pa, W, H), area = Math.max(0, r[2] - r[0]) * Math.max(0, r[3] - r[1]);
  if (area <= 0) return 0;
  let s = 0, n = 0;
  for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) {
    const sx = r[0] + ((i + 0.5) / 5) * (r[2] - r[0]), sy = r[1] + ((j + 0.5) / 5) * (r[3] - r[1]);
    const [bx, by] = toPhoto(pb, sx, sy, W, H); s += busyAt(b, bx, by); n++;
  }
  let clash = 0;
  if (b.box && !b.faces) {
    const q = subjectRect(b, pb, W, H);
    const ix = Math.max(0, Math.min(r[2], q[2]) - Math.max(r[0], q[0])), iy = Math.max(0, Math.min(r[3], q[3]) - Math.max(r[1], q[1]));
    const qa = Math.max(1, (q[2] - q[0]) * (q[3] - q[1]));
    clash = (ix * iy) / Math.min(area, qa) * Math.min(a.salient ?? 0.5, b.salient ?? 0.5);
  }
  const sizeK = Math.min(1, Math.sqrt(area / (W * H)) / 0.35);
  return Math.max((s / n) * (a.salient ?? 0.5) * sizeK, clash);
}
// How pale the part of a photo on screen is: its mean lightness (L*) and how little it varies, sampled
// where the photo sits (a white dome cropped out of a deep blue sea is pale, though the photo isn't).
export function paleness(p, pl, W, H) {
  if (!p.lgrid || !pl) return smooth(60, 76, p.lab[0]) * (1 - smooth(25, 45, Math.hypot(p.lab[1], p.lab[2])) * 0.5);
  const v = [];
  for (let j = 0; j < 10; j++) for (let i = 0; i < 6; i++) {
    const [x, y] = toPhoto(pl, ((i + 0.5) / 6) * W, ((j + 0.5) / 10) * H, W, H);
    if (x < 0 || y < 0 || x >= 1 || y >= 1) continue;
    v.push(p.lgrid[Math.floor(y * 12) * 12 + Math.floor(x * 12)]);
  }
  if (!v.length) return 0;
  const m = v.reduce((a, b) => a + b, 0) / v.length, sd = Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length);
  return smooth(62, 80, m) * (1 - 0.6 * smooth(14, 26, sd));
}
// two bright, pale photos in a row (as they sit on screen when they cross)
export function brightPair(a, b, pa = null, pb = null, W = 0, H = 0) {
  return Math.min(paleness(a, pa, W, H), paleness(b, pb, W, H));
}

export function overlapScore(a, fa, b, fb, W, H) {
  const pa = placeAt(a, fa, 0.25), pb = placeAt(b, fb, -0.25);
  const dE = Math.hypot(a.lab[0] - b.lab[0], a.lab[1] - b.lab[1], a.lab[2] - b.lab[2]);
  const colour = Math.min(1, dE / 45);
  const fA = faceOver(a, pa, b, pb, W, H), fB = faceOver(b, pb, a, pa, W, H);
  const f = fA.v >= fB.v ? fA : fB;
  const faces = faceOnFace(a, pa, b, pb, W, H);
  const subject = Math.max(subjectOver(a, pa, b, pb, W, H), subjectOver(b, pb, a, pa, W, H));
  const bright = brightPair(a, b, pa, pb, W, H);
  const bigFace = f.size >= LIMITS.bigFace && f.busy >= LIMITS.clutter && f.q >= LIMITS.sureFace;
  // two very bright photos side by side is ruled out wherever the set allows (owner, 2026-12-20)
  const total = colour + 2.5 * f.v + 1.5 * faces + 1.6 * subject + 2.5 * bright + (bright > LIMITS.bright ? 4 : 0) + (bigFace ? 10 : 0);
  return { total, colour, face: f.v, faceBusy: f.busy, faceSize: f.size, bigFace, faces, subject, bright };
}

/** Grade one crossfade: "fail" (a big face over clutter), "warn" (anything else over its limit) or "ok". */
export function gradeOverlap(s) {
  if (s.bigFace) return { level: "fail", why: `a face (${Math.round(s.faceSize * 100)}% of the frame width) lands over busy detail (${s.faceBusy.toFixed(2)})` };
  const why = [];
  if (s.face > LIMITS.face) why.push(`a face over busy detail (${s.face.toFixed(2)})`);
  if (s.faces > LIMITS.faces) why.push(`two faces on top of each other (${s.faces.toFixed(2)})`);
  if (s.subject > LIMITS.subject) why.push(`a subject over busy detail or over the other photo's subject (${s.subject.toFixed(2)})`);
  if (s.bright > LIMITS.bright) why.push(`two bright, pale photos dissolve into each other (${s.bright.toFixed(2)})`);
  return why.length ? { level: "warn", why: why.join("; ") } : { level: "ok", why: "" };
}

/** A night set (mostly dark photos) or a street set (busy everywhere): busy overlaps can't all be avoided. */
export function setKind(photos) {
  const L = photos.reduce((s, p) => s + p.lab[0], 0) / photos.length;
  const busy = photos.reduce((s, p) => s + p.busy.reduce((a, b) => a + b, 0) / p.busy.length, 0) / photos.length;
  return { night: L < 36, street: busy > 0.8, meanL: L, meanBusy: busy };
}

/**
 * Order the photos so neighbours overlap well while keeping the user's story. Starts from the user's order
 * and applies 2-opt moves (segment reversals, which include swaps of neighbours) that lower the summed
 * overlap cost plus a penalty for moving a photo from where the user put it (`keep` per place moved, as
 * a share of the film). The first and last photos never move. A pair that would fail costs 10, so the
 * order avoids it whenever the set allows.
 */
export function orderPhotos(photos, frames, W, H, { keep = 6, pairCost = null } = {}) {
  const n = photos.length;
  if (n < 4) return [...Array(n).keys()];
  const C = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 0 : pairCost ? pairCost(i, j) : overlapScore(photos[i], frames[i], photos[j], frames[j], W, H).total)));
  const cost = (o) => o.slice(1).reduce((s, k, i) => s + C[o[i]][k], 0) + keep * o.reduce((s, k, i) => s + Math.abs(k - i), 0) / n;
  let order = [...Array(n).keys()], improved = true, guard = 0, best = cost(order);
  while (improved && guard++ < 80) {
    improved = false;
    for (let i = 1; i < n - 2; i++) for (let j = i + 1; j < n - 1; j++) {
      const o2 = [...order.slice(0, i), ...order.slice(i, j + 1).reverse(), ...order.slice(j + 1)];
      const c2 = cost(o2);
      if (c2 < best - 1e-9) { order = o2; best = c2; improved = true; }
    }
    // also try moving one photo elsewhere (or-opt), which a reversal can't do cheaply
    for (let i = 1; i < n - 1; i++) for (let j = 1; j < n - 1; j++) {
      if (i === j) continue;
      const o2 = [...order]; const [x] = o2.splice(i, 1); o2.splice(j, 0, x);
      const c2 = cost(o2);
      if (c2 < best - 1e-9) { order = o2; best = c2; improved = true; }
    }
  }
  return order;
}

/**
 * Framing for the opener or the held last photo. They ease to a stop, so a reversed glide hardly shows:
 * when the subject can't stay in view gliding the usual way (a face at the photo's edge, on the side the
 * glide pushes out of the frame), the photo glides the other way instead.
 */
export function frameEnd(photo, W, H, opts) {
  const a = frame(photo, W, H, opts);
  const ok = (f) => Math.min(f.inside, f.faceInside);
  if (ok(a) >= 0.02 || opts.dir[0] === 0 && opts.dir[1] === 0) return { ...a, dir: opts.dir, flipped: false };
  const d2 = [-opts.dir[0], -opts.dir[1]];
  const b = frame(photo, W, H, { ...opts, dir: d2 });
  return ok(b) > ok(a) + 0.02 ? { ...b, dir: d2, flipped: true } : { ...a, dir: opts.dir, flipped: false };
}
