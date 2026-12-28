// The palettes: four light, muted palettes plus custom (and brand.json at the accent level).
// ground = paper, ink = text and lines, muted = captions and source lines, mark = the red-pencil mark,
// ramp = the five cell tones (0 = no commits, 4 = the busiest), line = the star curve.
// The greens are olive and moss on paper, deliberately not GitHub's mint ramp (see checkLookalike).
import { contrast, deltaEok, hexToOklch, isHex, lch, liftTone, normHex, worstDelta } from "./sketo-lint/color.mjs";

export const PALETTES = {
  moss: {
    label: "Moss", ground: "#F2EEE3", ink: "#22261E", muted: "#55574C", mark: "#963D22",
    ramp: ["#E5E1D2", "#CDD5AA", "#9FB27A", "#6A8851", "#3B5733"], line: "#2F4628",
  },
  inkblue: {
    label: "Ink blue", ground: "#F1F0EA", ink: "#1A2233", muted: "#4E5565", mark: "#A3462A",
    ramp: ["#E2E2DD", "#C6D0DE", "#8FA6C5", "#55749D", "#243F69"], line: "#243F69",
  },
  terracotta: {
    label: "Terracotta", ground: "#F4EDE2", ink: "#2B211C", muted: "#5D534B", mark: "#2A5565",
    ramp: ["#E8DFD1", "#EBC8AA", "#D89B74", "#B6654A", "#7F3B28"], line: "#7F3B28",
  },
  graphite: {
    label: "Graphite", ground: "#F3F2EE", ink: "#161616", muted: "#4F4E4A", mark: "#AF3A24",
    ramp: ["#E4E3DE", "#CBCAC4", "#9D9C96", "#64635E", "#2A2A28"], line: "#2A2A28",
  },
};
export const DEFAULT_PALETTE = "moss";
export const PALETTE_NAMES = Object.keys(PALETTES);

// GitHub's published contribution colours (light and dark themes), for the look-alike guard only.
export const GITHUB_GREENS = ["#9BE9A8", "#40C463", "#30A14E", "#216E39", "#0E4429", "#006D32", "#26A641", "#39D353"];

const TEXT_MIN = 5;   // captions and source lines are 28 px: WCAG 4.5:1, with headroom for paper grain

/**
 * A palette from the spec: a name, or a custom object { base, accent, ground?, ink?, mark? }.
 * Custom: the accent becomes ramp step 4; steps 1-3 run toward the paper in OKLCH at fixed lightness
 * steps; text tones are lifted until they read; the mark is picked to stand apart from the ramp.
 * Returns { palette, notes, problems }.
 */
export function resolvePalette(p = DEFAULT_PALETTE) {
  const notes = [], problems = [];
  if (typeof p === "string") {
    if (!PALETTES[p]) return { palette: null, notes, problems: [`palette "${p}" is not one of ${PALETTE_NAMES.join(", ")} (or give a custom object)`] };
    return { palette: { name: p, ...PALETTES[p] }, notes, problems };
  }
  if (!p || typeof p !== "object") return { palette: null, notes, problems: ["palette must be a name or an object { base, accent }"] };
  const base = PALETTES[p.base ?? DEFAULT_PALETTE];
  if (!base) problems.push(`palette.base "${p.base}" is not one of ${PALETTE_NAMES.join(", ")}`);
  for (const k of ["accent", "ground", "ink", "mark", "muted"]) if (p[k] != null && !isHex(p[k])) problems.push(`palette.${k} "${p[k]}" is not a #rrggbb colour`);
  if (problems.length) return { palette: null, notes, problems };
  const out = { name: "custom", label: "Custom", ...base, ramp: [...base.ramp] };
  if (p.ground) {
    const [L, C, h] = hexToOklch(p.ground);
    if (L < 0.86) { out.ground = lch(0.95, Math.min(C, 0.03), h); notes.push(`palette.ground ${p.ground} is too dark for this light skill; the paper is ${out.ground}`); }
    else out.ground = normHex(p.ground);
    out.ramp[0] = lch(hexToOklch(out.ground)[0] - 0.045, Math.min(hexToOklch(out.ground)[1], 0.02), hexToOklch(out.ground)[2]);
  }
  if (p.ink) out.ink = normHex(p.ink);
  if (p.accent) {
    let [L, C, h] = hexToOklch(p.accent);
    if (L > 0.62) { notes.push(`palette.accent ${p.accent} is light; the busiest step is darkened so the scale reads`); L = 0.5; }
    out.ramp[4] = lch(L, C, h);
    const g = hexToOklch(out.ground)[0], steps = [0.88, 0.76, 0.63];
    for (let i = 1; i <= 3; i++) out.ramp[i] = lch(Math.max(L + 0.04, Math.min(g - 0.06, steps[i - 1] - (0.62 - L) * 0.15 * i)), C * (0.1 + 0.22 * i), h);
    out.line = lch(Math.min(L, 0.42), C, h);
    // the mark must differ from the ramp: the hue opposite the accent, unless the user gave one
    if (!p.mark) { const cand = [lch(0.48, 0.15, 35), lch(0.42, 0.09, 220), lch(0.45, 0.13, 300)]; out.mark = cand.map((c) => [c, Math.min(...out.ramp.slice(1).map((r) => deltaEok(r, c)))]).sort((a, b) => b[1] - a[1])[0][0]; }
  }
  if (p.mark) out.mark = normHex(p.mark);
  if (p.muted) out.muted = normHex(p.muted);
  for (const k of ["ink", "muted", "mark"]) {
    const need = k === "ink" ? 7 : TEXT_MIN;
    if (contrast(out[k], out.ground) < need) { const lifted = liftTone(out[k], out.ground, need); notes.push(`${k} ${out[k]} measured ${contrast(out[k], out.ground).toFixed(1)}:1 on the paper; lifted to ${lifted}`); out[k] = lifted; }
  }
  for (let i = 1; i < 5; i++) if (worstDelta(out.ramp[i - 1], out.ramp[i]) < 4) notes.push(`ramp steps ${i - 1} and ${i} are close for colour-blind viewers`);
  return { palette: out, notes, problems };
}
