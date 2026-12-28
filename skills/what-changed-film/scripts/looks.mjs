import { contrast, hexToOklch, lch, parseHex } from "./sketo-lint/color.mjs";
// before = the wall while the old version runs; after = the wall once the new line has passed.
// One accent, only for what is new. No red accents: red reads as a warning, and new means better here.
export const LOOKS = {
  butter: { before: "#9FB0BD", after: "#F6D768", ink: "#1B1D20", accent: "#1F49C9", paper: "#FBFAF5", shadow: "#20242C", soft: "#D9DCDC" },
  mint: { before: "#9AB2AA", after: "#C4E8D6", ink: "#10231E", accent: "#94276A", paper: "#FAFBF7", shadow: "#17302A", soft: "#D3DCD7" },
  sky: { before: "#A2ABB7", after: "#C5DFF6", ink: "#111C2B", accent: "#A34300", paper: "#FAFBFC", shadow: "#1A2A42", soft: "#D4DAE2" },
  rose: { before: "#B3A7A9", after: "#F9D3CD", ink: "#2A1519", accent: "#1E6B52", paper: "#FDF9F7", shadow: "#3A2026", soft: "#E0D7D8" },
};
/** A look from one brand colour. The accent is darkened only if it can't be read on the wall and on paper. */
export function customLook({ accent, ground, ink }) {
  const [, C, h] = hexToOklch(accent), tint = C < 0.02 ? 0.004 : 0.055, after = ground ?? lch(0.9, tint, h), before = lch(0.755, C < 0.02 ? 0.003 : 0.018, h + 40), notes = [];
  let a = accent, [L] = hexToOklch(accent); while (Math.min(contrast(a, after), contrast(a, "#FAFAF7"), contrast(a, before) * 1.72) < 4.5 && L > 0.2) { L -= 0.01; a = lch(L, C, h); }
  if (a !== accent) notes.push(`the accent ${accent.toUpperCase()} was darkened to ${a} so it can be read on the light wall`);
  const k = ink ?? lch(0.2, Math.min(C, 0.03), h);
  return { pal: { before, after, ink: k, accent: a, paper: "#FAFAF7", shadow: lch(0.27, Math.min(C, 0.03), h), soft: lch(0.89, C < 0.02 ? 0.002 : 0.01, h) }, notes };
}
/** Everything that carries words, against what it lies on. */
export function lookProblems(p) {
  const bad = [], need = (a, b, n, what) => { const c = contrast(p[a], p[b]); if (c < n) bad.push(`${what}: contrast ${c.toFixed(1)}, needs ${n}`); };
  need("ink", "before", 4.5, "words on the wall before"); need("ink", "after", 4.5, "words on the wall after"); need("accent", "after", 3, "the accent on the wall after"); need("accent", "before", 2.6, "the accent on the wall before"); need("accent", "paper", 4.5, "the accent on paper"); need("ink", "paper", 7, "ink on paper");
  const [r, g, b] = parseHex(p.accent); if (r > 170 && g < 60 && b < 90) bad.push("the accent is a warning red; here the accent means new and better");
  return bad;
}
