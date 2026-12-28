// The edit: an ordered list of pieces cut from the source, turned into an output timeline.
//   { "from": 2, "to": 5 }                     play (optional "speed": 0.5 = slow motion, max 4)
//   { "freeze": 4.3, "hold": 1.2 }             hold one frame ("style": "panel" (default) or "plain")
//   { "rewind": [4.0, 5.2], "speed": 2 }       play that stretch backwards (综艺倒带), then carry on
// Times in captions and camera moves are source seconds ("at"); mapSource() turns them into output time.

export const MIN_PIECE = 1 / 30;

export function validateEdit(edit, duration) {
  const errs = [];
  if (!Array.isArray(edit) || !edit.length) return ["edit must be a non-empty list of pieces"];
  edit.forEach((p, i) => {
    const at = `edit[${i}]`, inRange = (v) => typeof v === "number" && v >= 0 && v <= duration + 1e-6;
    if ("freeze" in p) {
      if (!inRange(p.freeze)) errs.push(`${at}.freeze must be a time inside the video (0–${duration.toFixed(2)} s)`);
      if (!(p.hold > 0.2 && p.hold <= 4)) errs.push(`${at}.hold must be 0.2–4 s`);
      if (p.style && !["panel", "plain"].includes(p.style)) errs.push(`${at}.style must be "panel" or "plain"`);
    } else if ("rewind" in p) {
      const [a, b] = p.rewind ?? [];
      if (!inRange(a) || !inRange(b) || b - a < 0.2) errs.push(`${at}.rewind must be [from, to] inside the video, at least 0.2 s long`);
      else if (b - a > 4) errs.push(`${at}.rewind is longer than 4 s; rewind a short moment`);
      if (p.speed !== undefined && !(p.speed >= 1 && p.speed <= 4)) errs.push(`${at}.speed for a rewind must be 1–4`);
    } else if ("from" in p) {
      if (!inRange(p.from) || !inRange(p.to) || p.to - p.from < MIN_PIECE) errs.push(`${at} must have 0 ≤ from < to ≤ ${duration.toFixed(2)}`);
      if (p.speed !== undefined && !(p.speed >= 0.25 && p.speed <= 4)) errs.push(`${at}.speed must be 0.25–4`);
    } else errs.push(`${at} must be a play {from, to}, a freeze {freeze, hold} or a rewind {rewind: [from, to]}`);
  });
  return errs;
}

/** Pieces with output times. Frame counts are rounded per piece so footage and captions stay in sync. */
export function buildTimeline(edit, fps) {
  let out = 0;
  return edit.map((p) => {
    let kind, src0, src1, speed, dur;
    if ("freeze" in p) { kind = "freeze"; src0 = src1 = p.freeze; speed = 0; dur = p.hold; }
    else if ("rewind" in p) { kind = "rewind"; [src0, src1] = p.rewind; speed = p.speed ?? 2; dur = (src1 - src0) / speed; }
    else { kind = "play"; src0 = p.from; src1 = p.to; speed = p.speed ?? 1; dur = (src1 - src0) / speed; }
    const frames = Math.max(1, Math.round(dur * fps));
    const piece = { kind, src0, src1, speed, out0: out, out1: out + frames / fps, frames, style: p.style ?? "panel" };
    out = piece.out1;
    return piece;
  });
}
export const totalOf = (pieces) => (pieces.length ? pieces[pieces.length - 1].out1 : 0);

/** Output time of source time s: the earliest piece that shows it (a freeze at s beats the play after it). */
export function mapSource(pieces, s) {
  let best = null;
  for (const p of pieces) {
    let t = null;
    if (p.kind === "freeze" && Math.abs(p.src0 - s) < 0.02) t = p.out0;
    else if (p.kind === "play" && s >= p.src0 - 1e-6 && s < p.src1) t = p.out0 + (s - p.src0) / p.speed;
    else if (p.kind === "rewind" && s >= p.src0 && s <= p.src1) t = p.out0 + (p.src1 - s) / p.speed;
    if (t !== null && (best === null || t < best)) best = t;
  }
  return best;
}

/** Source time shown at output time t (for contrast sampling and sheets). */
export function sourceAt(pieces, t) {
  const p = pieces.find((q) => t >= q.out0 && t < q.out1) ?? pieces[pieces.length - 1];
  const u = Math.min(t, p.out1) - p.out0;
  if (p.kind === "freeze") return p.src0;
  if (p.kind === "rewind") return Math.max(p.src0, p.src1 - u * p.speed);
  return Math.min(p.src1, p.src0 + u * p.speed);
}
