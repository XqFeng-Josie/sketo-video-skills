// Pen geometry shared by the browser renderer and the Node tests: smoothing, Chinese hand
// variation and line widths along a stroke. Pure functions, no DOM.
// Catmull-Rom through the skeleton points so curves stay round at large sizes.
export function smooth(pts, steps) {
  if (pts.length < 3) return pts;
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(pts.length - 1, i + 2)];
    for (let j = 0; j < steps; j++) {
      const t = j / steps;
      out.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (-a[k] + c[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (-a[k] + 3 * b[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  out.push(pts.at(-1));
  return out;
}

// Chinese by hand: horizontals climb a little to the right, each stroke lands slightly off the
// font's grid and comes out a touch longer or shorter. Deterministic per character position.
export function handStroke(pts, rand, size) {
  if (pts.length < 2) return pts;
  const a = pts[0], b = pts.at(-1), dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  const horizontal = Math.abs(dx) / len;
  const climb = (-0.035 - rand() * 0.05) * horizontal * horizontal; // radians, upward to the right
  const stretch = 1 + (rand() - 0.5) * 0.12;
  const ox = (rand() - 0.5) * size * 0.025, oy = (rand() - 0.5) * size * 0.025;
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, c = Math.cos(climb), s = Math.sin(climb);
  return pts.map((p) => {
    const x = (p[0] - mx) * stretch, y = (p[1] - my) * stretch;
    return [mx + x * c - y * s + ox, my + x * s + y * c + oy, p[2]];
  });
}

// Line widths along a stroke. Clip mode: wide enough to cover the outline it reveals.
// Pen mode: a pointed nib swells on downstrokes; a brush-like kai stroke presses in and lifts out.
export function strokeWidths(pts, lens, { clip, nib, han, size }) {
  const n = pts.length, total = lens.at(-1) || 1, w = new Array(n);
  for (let i = 0; i < n; i++) {
    const base = pts[i][2];
    if (clip) { w[i] = base * 1.45 + size * 0.03; continue; }
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1;
    if (han) {
      // A kai brush: pressed in at the head, fuller on verticals than horizontals, lifting out.
      const u = lens[i] / total;
      const head = u < 0.14 ? 1.18 - u * 1.3 : 1;
      const tail = u > 0.8 ? 1 - (u - 0.8) * 1.6 : 1;
      const vertical = Math.abs(dy) / d;
      w[i] = Math.max(1, base * 0.72 * head * tail * (0.82 + 0.3 * vertical));
      continue;
    }
    const down = Math.max(0, dy / d); // canvas y grows downward
    // A gentle swell only: hairlines thin enough to vanish would break the cursive joins apart.
    w[i] = Math.max(1.2, base * (nib ?? 0.5) * (0.95 + 0.75 * down * down));
  }
  // Soften jumps so the swell reads as pressure, not as kinks.
  for (let pass = 0; pass < 3; pass++) for (let i = 1; i < n - 1; i++) w[i] = (w[i - 1] + 2 * w[i] + w[i + 1]) / 4;
  return w;
}

// Accents written as pen strokes, in font units (y up is negative). cx: the letter's middle;
// top: the top of its ink; weight: the letter's average stroke width. Returns point lists.
export function markStrokes(mark, cx, top, weight) {
  const y = top - 105, w = weight, P = (x, yy) => [cx + x * 1.25, y + yy * 1.25, w];
  switch (mark) {
    case "0301": return [[P(45, -95), P(10, -45), P(-25, 0)]];
    case "0300": return [[P(-45, -95), P(-10, -45), P(25, 0)]];
    case "0302": return [[P(-60, 0), P(-28, -45), P(0, -85), P(28, -45), P(60, 0)]];
    case "030C": return [[P(-60, -85), P(-28, -42), P(0, 0), P(28, -42), P(60, -85)]];
    case "0303": return [[P(-75, -15), P(-48, -58), P(-15, -55), P(15, -25), P(48, -20), P(75, -62)]];
    case "0304": return [[P(-65, -30), P(0, -32), P(65, -34)]];
    case "0308": return [[P(-55, -35), P(-50, -37)], [P(50, -35), P(55, -37)]];
    case "030A": { const r = 52; return [Array.from({ length: 17 }, (_, i) => [cx + Math.cos((i / 16) * Math.PI * 2 - Math.PI / 2) * r, y - 30 + Math.sin((i / 16) * Math.PI * 2 - Math.PI / 2) * r, w * 0.6])]; }
    case "0327": return [[[cx + 5, 10, w], [cx + 40, 65, w], [cx + 12, 120, w], [cx - 40, 125, w]]];
    default: return [];
  }
}
