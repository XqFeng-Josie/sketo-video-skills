// Stage geometry for the three frame shapes. Pure functions, no I/O.
// Every shot in a film shares one stage, so the frame line holds on every cut.

export const FORMATS = { "16:9": [1920, 1080], "9:16": [1080, 1920], "4:5": [1080, 1350] };
export const SHAPES = ["arc", "porthole", "horizon"];

// Arc: part of a very large circle. 16:9 is fixed by the design (R = 1.09 W, crest 0.60 H);
// the portrait formats use a tighter circle and a lower crest so the words keep their room.
const ARC = {
  "16:9": { r: 1.09, crest: 0.6 },
  "9:16": { r: 1.3, crest: 0.62 },
  "4:5": { r: 1.2, crest: 0.6 },
};
const HORIZON = 0.62; // straight line at 62% of the height
const MARGIN = 0.05; // safe area: the frame minus 5% on every side
const GAP = 0.04; // baseline sits this fraction of H above the crest
const PORTHOLE_R = 0.42; // porthole radius, at most this fraction of W

// Fit rule for the words: the longest of four two-word phrases at 0.70 W is about
// 12 glyphs at ~0.46 em each, so the font size is ~0.127 W; one line needs 1.2 x that.
export const WORD_FIT = { emPerW: 0.127, lineHeight: 1.2 };
// The endLine (eyebrow) on the end shot: its baseline sits `rise` phrase sizes above the phrase's,
// and it is `share` of the phrase size (stage.js and render.mjs use these numbers).
export const ENDLINE = { rise: 1.1, share: 0.38 };

const r6 = (v) => Math.round(v * 1e6) / 1e6;

/** The safe area of a format: the frame minus 5% on every side. Shared by stageFor and layouts.mjs. */
export function safeArea(format) {
  const dims = FORMATS[format];
  if (!dims) throw new Error(`unknown format "${format}"`);
  const [W, H] = dims;
  return { x0: Math.round(W * MARGIN), y0: Math.round(H * MARGIN), x1: Math.round(W * (1 - MARGIN)), y1: Math.round(H * (1 - MARGIN)) };
}

export function stageFor(format, shape = "arc") {
  const dims = FORMATS[format];
  if (!dims) throw new Error(`unknown format "${format}"`);
  if (!SHAPES.includes(shape)) throw new Error(`unknown frame shape "${shape}"`);
  const [W, H] = dims;
  const safe = safeArea(format);
  const gap = Math.round(H * GAP);
  const cx = W / 2;
  let cy, R, crestY, edgeAt, belowPath;

  if (shape === "arc") {
    R = ARC[format].r * W;
    crestY = Math.round(ARC[format].crest * H);
    cy = crestY + R;
    edgeAt = (x) => (Math.abs(x - cx) > R ? null : r6(cy - Math.sqrt(R * R - (x - cx) ** 2)));
    belowPath = `M0 ${r6(edgeAt(0))}A${r6(R)} ${r6(R)} 0 0 1 ${W} ${r6(edgeAt(W))}L${W} ${H}L0 ${H}Z`;
  } else if (shape === "horizon") {
    R = Infinity;
    crestY = Math.round(HORIZON * H);
    cy = crestY;
    edgeAt = () => crestY;
    belowPath = `M0 ${crestY}L${W} ${crestY}L${W} ${H}L0 ${H}Z`;
  } else {
    // Full circle, centred in the space left under the words. The room above the phrase baseline is
    // always kept for an endLine too (its rise plus one eyebrow em), film or not, so one porthole per
    // format serves every film and the library sheets; only 16:9 is short enough for it to shrink R.
    // Since the layouts revision the end hold also stacks a cta, so the room is the larger of that and the
    // end block at its smallest likely make-up: the phrase at 80% of its rule, an endLine and a cta (their
    // size rules, 5.5% and 4.5% of the short side), each line 1.4 of its size apart, the last 1.1.
    const short = Math.min(W, H);
    const endStack = 0.8 * WORD_FIT.emPerW * W * 1.4 + 0.055 * short * 1.4 + 0.045 * short * 1.1;
    const need = Math.ceil(Math.max(WORD_FIT.emPerW * W * Math.max(WORD_FIT.lineHeight, ENDLINE.rise + ENDLINE.share), endStack));
    const minCrest = safe.y0 + need + gap;
    const room = safe.y1 - minCrest;
    R = Math.min(PORTHOLE_R * W, Math.floor(room / 2));
    crestY = Math.round(minCrest + (room - 2 * R) / 2);
    cy = crestY + R;
    edgeAt = (x) => (Math.abs(x - cx) > R ? null : r6(cy - Math.sqrt(R * R - (x - cx) ** 2)));
    belowPath = `M${r6(cx - R)} ${cy}A${R} ${R} 0 1 1 ${r6(cx + R)} ${cy}A${R} ${R} 0 1 1 ${r6(cx - R)} ${cy}Z`;
  }

  return { W, H, shape, cx, cy, R, crestY, belowPath, edgeAt, baselineY: crestY - gap, safe };
}

const SIDE_R = 0.4; // a side porthole's radius, share of H
/**
 * The porthole of a landscape end hold: the circle on the right half, centred vertically, R about 0.40 H
 * (inside the safe area), so the end block can sit beside it in the left half rather than over a small
 * circle in a frame of paper. Same fields as stageFor, plus side: true.
 */
export function sidePorthole(format) {
  const [W, H] = FORMATS[format];
  const safe = safeArea(format);
  const pad = Math.round(H * GAP);
  const R = Math.floor(Math.min(SIDE_R * H, (safe.x1 - W / 2 - pad) / 2, (safe.y1 - safe.y0) / 2));
  const cx = Math.round((W / 2 + pad + safe.x1) / 2), cy = Math.round(H / 2), crestY = cy - R;
  const edgeAt = (x) => (Math.abs(x - cx) > R ? null : r6(cy - Math.sqrt(R * R - (x - cx) ** 2)));
  const belowPath = `M${r6(cx - R)} ${cy}A${R} ${R} 0 1 1 ${r6(cx + R)} ${cy}A${R} ${R} 0 1 1 ${r6(cx - R)} ${cy}Z`;
  return { W, H, shape: "porthole", cx, cy, R, crestY, belowPath, edgeAt, baselineY: crestY - pad, safe, side: true };
}

/** The stage of a layoutBox line: the side porthole when the line says so, else stageFor its shape. */
export const stageOfLine = (format, line) => (line.side ? sidePorthole(format) : stageFor(format, line.shape));
