// The looks: five close paper tints (pages alternate, as real stacks do), ink, stroke and table.
export const LOOKS = {
  newsprint: { papers: ["#EBE8E0", "#EDE8DC", "#E9E8E3", "#EEE7DD", "#E8E9E2"], ink: "#191715", mark: "#FCE43A", stroke: "marker", desk: "#B9B2A6" },
  salmon: { papers: ["#F6DFD0", "#F7E1D0", "#F3DCCD", "#F8E3D6", "#F4DED3"], ink: "#211714", mark: "#8FE0C6", stroke: "marker", desk: "#A9AFA6" },
  morning: { papers: ["#EDF0F1", "#EAEEF1", "#F0F1EF", "#E9EDEC", "#EEF0F3"], ink: "#14181D", mark: "#8ED2FA", stroke: "marker", desk: "#AEB9C0" },
  blush: { papers: ["#F4EEE9", "#F5EDEA", "#F2EDE6", "#F6EFEB", "#F3ECEA"], ink: "#1E1719", mark: "#FFB3CC", stroke: "marker", desk: "#CDB9B8" },
  archive: { papers: ["#E9DCBE", "#E6D8B7", "#EBDFC5", "#E4D7BA", "#EADBB9"], ink: "#2A2018", mark: "#FFC056", stroke: "marker", desk: "#8C7D69" },
  pencil: { papers: ["#F0EFEA", "#F1EFE8", "#EEEEEA", "#F2F0EB", "#EDEEE9"], ink: "#1B1B1C", mark: "#D63A2C", stroke: "ring", desk: "#BFC2BD" },
};
export const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), hex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return hex(p.map((v, i) => v + (q[i] - v) * t)); };
export const lum = (h) => { const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

/** "salmon", or { paper, ink, mark, stroke, desk } on top of one ("base"). Returns { look, errors }. */
export function resolveLook(v = "newsprint") {
  const own = v && typeof v === "object" ? v : {}, base = typeof v === "string" ? v : own.base ?? "newsprint", errors = [];
  if (!LOOKS[base]) return { errors: [`look "${base}" is not one of ${Object.keys(LOOKS).join(", ")}`] };
  const look = { name: typeof v === "string" ? base : "custom", ...LOOKS[base] };
  for (const [k, x] of Object.entries(own)) {
    if (k === "base") continue;
    if (!["paper", "ink", "mark", "desk", "stroke"].includes(k)) { errors.push(`look.${k} is not a setting (use base, paper, ink, mark, desk, stroke)`); continue; }
    if (k === "stroke") { if (!["marker", "ring"].includes(x)) errors.push('look.stroke must be "marker" or "ring"'); else look.stroke = x; continue; }
    if (!isHex(x)) { errors.push(`look.${k} must be a #rrggbb colour`); continue; }
    if (k === "paper") look.papers = ["#FFFFFF", "#F6E9D2", "#E6EEF4", "#F7E4DA", "#E9F2E4"].map((t) => mix(x, t, 0.08)); else look[k] = x;
  }
  if (errors.length) return { errors };
  const dark = look.papers.find((p) => lum(p) < 0.55), weak = look.papers.find((p) => contrast(look.ink, p) < 9);
  if (dark) errors.push(`look: the paper is too dark (${dark}). Newsprint is pale; pick a light tint`);
  else if (weak) errors.push(`look: the ink is too faint on the paper (${contrast(look.ink, weak).toFixed(1)}:1, needs 9:1)`);
  if (look.stroke === "marker" && contrast(look.ink, look.mark) < 7) errors.push(`look: the phrase is hard to read under that marker (${contrast(look.ink, look.mark).toFixed(1)}:1, needs 7:1). Pick a lighter marker colour`);
  if (look.stroke === "ring" && contrast(look.papers[0], look.mark) < 3) errors.push(`look: the pencil is too faint on the paper (${contrast(look.papers[0], look.mark).toFixed(1)}:1, needs 3:1)`);
  return { look, errors };
}
