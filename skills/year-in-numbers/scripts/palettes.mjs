// Palettes, type voices, WCAG contrast and custom colours.
// Browser-safe (no Node imports): render.mjs inlines this file into the stage page.

// A palette has two schemes: `main` for most cards and `alt` (an inverse ground) for the cover,
// the quote and the transitions between them. Tokens:
//   ground  background            ink     main text (≥ 7:1)
//   muted   small second text (≥ 4.5:1, every small line uses it)
//   accent  big numerals, the peak bar, the first ring part (≥ 3:1: large text and marks only)
//   accent2 second chart colour (≥ 3:1)       mark  ordinary bars and ring parts (≥ 3:1)
//   soft    empty calendar cells, ring track, chart tracks (no text on it)
// `series` (race mode): bar and line colours, muted, picked so neighbours stay apart for colour-blind viewers.
export const SCHEME_TOKENS = ["ground", "ink", "muted", "accent", "accent2", "mark", "soft"];

// Type voices: the numeral face, the display face for titles, and the Chinese display face.
// `stretch` uses Archivo's width axis; `cjk` picks the bundled Noto Serif SC or Noto Sans SC.
export const TYPES = {
  editorial: { label: "Editorial serif (Newsreader and Fraunces)", num: { family: "Newsreader", weight: 360 }, display: { family: "Fraunces", weight: 420 }, cjk: "serif" },
  elegant: { label: "Elegant hairline serif (Instrument Serif)", num: { family: "Instrument Serif", weight: 400 }, display: { family: "Instrument Serif", weight: 400 }, cjk: "serif" },
  grotesk: { label: "Condensed grotesk (Archivo)", num: { family: "Archivo", weight: 780, stretch: "semi-condensed" }, display: { family: "Archivo", weight: 760, stretch: "semi-condensed" }, cjk: "sans" },
  poster: { label: "Wide poster grotesk (Archivo Expanded)", num: { family: "Archivo", weight: 860, stretch: "expanded" }, display: { family: "Archivo", weight: 820, stretch: "semi-expanded" }, cjk: "sans" },
};

export const PALETTES = {
  paper: {
    label: "Editorial paper", type: "editorial", grain: "paper",
    feel: "warm newsprint, vermilion and deep green on paper; a data-journalism feature",
    main: { ground: "#f3eee4", ink: "#1a1814", muted: "#5e584e", accent: "#b8381f", accent2: "#2f5f57", mark: "#8a8376", soft: "#e2dbcd" },
    alt: { ground: "#1d1a16", ink: "#f3eee4", muted: "#aaa397", accent: "#ec7a5f", accent2: "#86b8ac", mark: "#7a7368", soft: "#302c26" },
    series: ["#b8381f", "#2f5f57", "#d4a03c", "#7d9cc4", "#8a4f80", "#9aa86e", "#ebb09a", "#3a3530"],
  },
  ink: {
    label: "Ink and champagne (dark)", type: "elegant", grain: "fine",
    feel: "near-black ink, champagne numerals, hairline serif; quiet and premium",
    main: { ground: "#101114", ink: "#ece6d9", muted: "#9a958a", accent: "#cfac70", accent2: "#8aa5bd", mark: "#6b675f", soft: "#212227" },
    alt: { ground: "#ebe5d8", ink: "#121316", muted: "#5c574d", accent: "#7e5f26", accent2: "#3f5c75", mark: "#7c7468", soft: "#dad3c4" },
    series: ["#cfac70", "#8aa5bd", "#c27b62", "#efe8d6", "#6f8f5a", "#b8a0d8", "#5f6f9f"],
  },
  mixtape: {
    label: "Mixtape (warm retro)", type: "grotesk", grain: "paper",
    feel: "cassette cream, burnt orange and teal, condensed grotesk; warm and a little retro",
    main: { ground: "#f1e3c8", ink: "#2b1b13", muted: "#6a5444", accent: "#bf4a19", accent2: "#2c6c66", mark: "#93734f", soft: "#e2cfac" },
    alt: { ground: "#24524d", ink: "#f8eedb", muted: "#cfe0d8", accent: "#f4b860", accent2: "#f39a72", mark: "#7fa79e", soft: "#2e615b" },
    series: ["#bf4a19", "#2c6c66", "#e0a83e", "#4f4a7a", "#c07a9a", "#8fae6a", "#86b9cc", "#5a3a26"],
  },
  duo: {
    label: "Two-ink forest and blush", type: "poster", grain: "riso",
    feel: "two inks only, forest green on blush pink, wide poster numerals; bold and graphic",
    main: { ground: "#f5d6c8", ink: "#163d2e", muted: "#3c5a4c", accent: "#163d2e", accent2: "#3f6b58", mark: "#6c8070", soft: "#e6bba9" },
    alt: { ground: "#163d2e", ink: "#f5d6c8", muted: "#d8bdb0", accent: "#f5d6c8", accent2: "#b49c8f", mark: "#8a8e7c", soft: "#204c3a" },
    // the two inks (forest, and blush printed at full density) alternating, in clear lightness steps; lines use the first four
    series: ["#122f24", "#8e4030", "#4f826a", "#cf8a70", "#9cbfaa", "#5c2a20"], maxLines: 4,
  },
};

const HEX = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i;
export function hex(v) {
  const m = HEX.exec(String(v ?? "").trim());
  if (!m) return null;
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join("") : m[1];
  return `#${h.toLowerCase()}`;
}
const rgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16));
const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [x, y] = [lum(hex(a)), lum(hex(b))].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
export function mix(a, b, k) {
  const A = rgb(hex(a)), B = rgb(hex(b));
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;
}
const dist = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));

// [token, minimum contrast with the ground, what it's for]
const RULES = [
  ["ink", 7, "titles and labels"], ["muted", 4.5, "small text (notes, axis labels, credits)"],
  ["accent", 3, "big numerals and highlight marks"], ["accent2", 3, "second chart colour"], ["mark", 3, "bars and ring parts"],
];
/** Every contrast problem of one scheme, as sentences that name the pair. */
export function schemeProblems(s) {
  const out = [];
  for (const [k, min, use] of RULES) {
    const c = contrast(s[k], s.ground);
    if (c < min) out.push(`${k} on ground is ${c.toFixed(2)}:1, needs ≥ ${min}:1 for ${use}`);
  }
  const sc = contrast(s.soft, s.ground);
  if (sc < 1.06 || sc > 2.2) out.push(`soft on ground is ${sc.toFixed(2)}:1; empty cells need a faint but visible tone (1.06-2.2:1)`);
  if (dist(s.accent, s.mark) < 60) out.push("accent and mark are too alike: the highlighted bar wouldn't stand out");
  return out;
}

/** The lightest mix of `from` towards `to` that keeps `min` contrast on `ground`. */
function fade(from, to, ground, min) {
  let best = from;
  for (let k = 0; k <= 0.95; k += 0.01) { const m = mix(from, to, k); if (contrast(m, ground) >= min) best = m; else break; }
  return best;
}
/** Push a colour away from the ground (towards ink) until it reaches `min`. */
function lift(c, ink, ground, min) {
  for (let k = 0; k <= 1; k += 0.02) { const m = mix(c, ink, k); if (contrast(m, ground) >= min) return m; }
  return ink;
}
function derive(ground, ink, accent) {
  const isDark = contrast(ground, "#000000") < contrast(ground, "#ffffff");
  const a = contrast(accent, ground) >= 3 ? accent : lift(accent, ink, ground, 3);
  const a2 = lift(mix(a, isDark ? "#7fa8c0" : "#2f5f73", 0.55), ink, ground, 3);
  let mark = fade(ink, ground, ground, 3.1);
  if (dist(a, mark) < 60) mark = fade(mix(ink, a2, 0.5), ground, ground, 3.1);
  return {
    ground, ink, muted: fade(ink, ground, ground, 4.7), accent: a, accent2: a2, mark,
    soft: mix(ground, ink, isDark ? 0.1 : 0.08),
  };
}

/**
 * The palette for a recap: { palette: { label, type, grain, main, alt }, errors, warnings }.
 * recap.palette: a palette id or "custom" (needs colors.ground, colors.ink, colors.accent).
 * recap.colors: with a named palette, overrides of main-scheme tokens. recap.type: a TYPES id.
 */
export function resolvePalette(recap) {
  const errors = [], warnings = [];
  const id = recap.palette ?? "paper";
  const colors = recap.colors ?? {};
  if (colors && (typeof colors !== "object" || Array.isArray(colors))) return { palette: null, errors: ["colors must be an object like { \"accent\": \"#b8381f\" }"], warnings };
  const given = {};
  for (const [k, v] of Object.entries(colors)) {
    if (!SCHEME_TOKENS.includes(k)) { errors.push(`colors.${k}: colour names are ${SCHEME_TOKENS.join(", ")}`); continue; }
    const h = hex(v);
    if (!h) errors.push(`colors.${k} "${v}" is not a hex colour like #1a2b3c`);
    else given[k] = h;
  }
  if (recap.type !== undefined && !TYPES[recap.type]) errors.push(`type "${recap.type}" is not one of ${Object.keys(TYPES).join(", ")}`);
  let pal;
  if (id === "custom") {
    for (const k of ["ground", "ink", "accent"]) if (!given[k] && !errors.some((e) => e.startsWith(`colors.${k}`))) errors.push(`a custom palette needs colors.${k}`);
    if (errors.length) return { palette: null, errors, warnings };
    const main = { ...derive(given.ground, given.ink, given.accent), ...given };
    const alt = derive(given.ink, given.ground, contrast(given.accent, given.ink) >= 3 ? given.accent : lift(given.accent, given.ground, given.ink, 3));
    pal = { label: "Custom", type: "editorial", grain: "paper", main, alt };
  } else {
    if (!PALETTES[id]) return { palette: null, errors: [`palette "${id}" is not one of ${Object.keys(PALETTES).join(", ")} (or "custom")`], warnings };
    if (errors.length) return { palette: null, errors, warnings };
    const base = PALETTES[id];
    pal = { label: base.label, type: base.type, grain: base.grain, main: { ...base.main, ...given }, alt: { ...base.alt } };
    if (given.accent && contrast(given.accent, pal.alt.ground) >= 3) pal.alt.accent = given.accent;
  }
  if (recap.type) pal.type = recap.type;
  for (const s of ["main", "alt"]) for (const p of schemeProblems(pal[s])) warnings.push(`${s === "main" ? "" : "inverse cards: "}${p}`);
  return { palette: pal, errors, warnings };
}
