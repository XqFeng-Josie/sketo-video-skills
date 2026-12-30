// Colour-vision-deficiency simulation (Machado, Oliveira & Fernandes 2009, severity 1.0,
// applied in linear sRGB) and a separation report for chart series.
import { hexToLinear, linearToHex, deltaEok, hexToOklab } from "./color.mjs";

const M = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};
export const CVD_TYPES = Object.keys(M);

/** How a colour looks to someone with the given (full) deficiency. */
export function simulate(hex, type) {
  const m = M[type];
  if (!m) return hex;
  const l = hexToLinear(hex);
  return linearToHex(m.map((row) => row[0] * l[0] + row[1] * l[1] + row[2] * l[2]));
}

/** For a list of colours: per vision type, the smallest ΔEok between any two and which pair it is. */
export function separation(colors) {
  const out = {};
  for (const t of ["normal", ...CVD_TYPES]) {
    const sim = colors.map((c) => (t === "normal" ? c : simulate(c, t)));
    let min = Infinity, pair = [0, 0];
    for (let i = 0; i < sim.length; i++) for (let j = i + 1; j < sim.length; j++) {
      const d = deltaEok(sim[i], sim[j]);
      if (d < min) { min = d; pair = [i, j]; }
    }
    out[t] = { min, pair };
  }
  return out;
}

const VISIONS = ["normal", ...CVD_TYPES];
const labCache = new Map();
/** OKLab of a colour as seen with normal vision and each deficiency (cached). */
export function visionLabs(hex) {
  let v = labCache.get(hex);
  if (!v) { v = VISIONS.map((t) => hexToOklab(t === "normal" ? hex : simulate(hex, t))); labCache.set(hex, v); }
  return v;
}
/** Smallest ΔEok between two colours across all four visions. */
export function worstDelta(a, b) {
  const p = visionLabs(a), q = visionLabs(b);
  let m = Infinity;
  for (let i = 0; i < 4; i++) m = Math.min(m, 100 * Math.hypot(p[i][0] - q[i][0], p[i][1] - q[i][1], p[i][2] - q[i][2]));
  return m;
}
