// The three slide grounds and the page counter's colour on each.
// Each ground is a radial gradient; STOPS are its colour stops (centre, middle, edge). The
// counter sits in a corner, so it is checked against every stop (see build.test.mjs).

export const STOPS = {
  cream: ["#f7f2e7", "#F4EEE1", "#ebe3d1"],
  evergreen: ["#24432f", "#1F3A2E", "#152a20"],
  brick: ["#a44a3d", "#933e32", "#7a3027"],
};

// "N / M", top or bottom right of a slide: a quiet folio, but at least 4.5:1 on its ground
// (a single grey-brown for all three was about 2:1 on evergreen and brick).
export const COUNTER = {
  cream: "#6b5d45",
  evergreen: "#c2b796",
  brick: "#f3e3cb",
};

const parse = (c) => {
  const h = /^#([0-9a-f]{6})$/i.exec(c);
  if (h) return [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16)).concat(1);
  const m = /^rgba?\(([^)]+)\)$/.exec(c);
  if (!m) throw new Error(`unknown colour ${c}`);
  const [r, g, b, a = 1] = m[1].split(",").map(Number);
  return [r, g, b, a];
};
const lum = ([r, g, b]) => {
  const l = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * l(r) + 0.7152 * l(g) + 0.0722 * l(b);
};

// WCAG contrast of a (possibly translucent) foreground over an opaque background.
export function contrast(fg, bg) {
  const [r, g, b, a] = parse(fg), B = parse(bg);
  const mix = [r, g, b].map((v, i) => v * a + B[i] * (1 - a));
  const [x, y] = [lum(mix), lum(B)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
