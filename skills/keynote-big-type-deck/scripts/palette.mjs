// Colours for the deck: the fixed house look (near-black "dark" slides, paper-white "paper"
// slides, one accent), or a custom palette { bg, ink, accent, ... } mapped onto both grounds.
//
// A light bg becomes the paper ground and a dark ground is derived from the ink; a dark bg
// becomes the dark ground and a paper ground is derived from the ink. Either way both grounds
// keep readable text, a muted tone at 4.5:1 or more, and an accent at 3:1 or more.

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const DEFAULT_ACCENT = "#1444DF";
export const KEYS = ["bg", "ink", "accent", "surface", "muted", "rule", "accent2", "onAccent"];

export const normHex = (h) => {
  const s = String(h).trim().toLowerCase();
  return s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
};
const rgb = (h) => [1, 3, 5].map((k) => parseInt(normHex(h).slice(k, k + 2), 16));
const toHex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
export const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return toHex(p.map((v, i) => v + (q[i] - v) * t)); };
const isDark = (h) => lum(h) < 0.18;
const r2 = (x) => Math.round(x * 100) / 100;

/** Move `fg` toward `toward` until it reaches `min` contrast against every colour in `against`. */
export function reach(fg, toward, against, min) {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = mix(fg, toward, t);
    if (against.every((b) => contrast(c, b) >= min)) return c;
  }
  return normHex(toward);
}
/** Mix `from` toward `to` just until `test` holds. */
function until(from, to, test) {
  for (let t = 0; t <= 1.0001; t += 0.02) { const c = mix(from, to, t); if (test(c)) return c; }
  return normHex(to);
}
/** The first step from the ground toward the text that reaches `min` (a faint, decorative tone). */
const faint = (ground, text, min) => until(ground, text, (c) => contrast(c, ground) >= min);

/** The house look: exactly the colours the deck has always used, with the accent swapped in. */
export function legacyTokens(accent = DEFAULT_ACCENT) {
  return {
    paper: "#f6f5f1", ink: "#0e0f12", inkSoft: "#585c68", muPaper: "#b6b3aa",
    night: "#0c0d10", chalk: "#f3f1ea", chalkSoft: "#8a8d97", muNight: "#4b4e58",
    accent, accentOnDark: `color-mix(in srgb, ${accent} 62%, #ffffff)`,
    page: "#050506", scrimRgb: "8,9,12", chalkRgb: "243,241,234",
  };
}

const rgbList = (h) => rgb(h).join(",");

/**
 * Resolve the deck's colours from deck.json fields `accent` and `palette`.
 * Returns { tokens, errors, warnings, custom }.
 */
export function resolvePalette(d = {}) {
  const errors = [], warnings = [];
  const p = d.palette;
  if (p === undefined) return { tokens: legacyTokens(d.accent ?? DEFAULT_ACCENT), errors, warnings, custom: false };
  if (!p || typeof p !== "object" || Array.isArray(p)) return { tokens: null, errors: ['palette must be an object like { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }'], warnings, custom: true };
  for (const k of Object.keys(p)) if (!KEYS.includes(k)) errors.push(`palette has an unknown key "${k}"; use ${KEYS.join(", ")}`);
  for (const k of ["bg", "ink"]) if (p[k] === undefined) errors.push(`palette.${k} is required (a hex colour like #rrggbb)`);
  for (const k of KEYS) if (p[k] !== undefined && !HEX.test(String(p[k]))) errors.push(`palette.${k} must be a hex colour like #rrggbb (got ${JSON.stringify(p[k])})`);
  if (errors.length) return { tokens: null, errors, warnings, custom: true };

  const bg = normHex(p.bg), ink = normHex(p.ink);
  const accentIn = normHex(p.accent ?? d.accent ?? DEFAULT_ACCENT);
  const ratio = r2(contrast(ink, bg));
  const dark = isDark(bg);
  if (ratio < 4.5) {
    errors.push(`palette.ink ${ink} on palette.bg ${bg} has contrast ${ratio}:1; text needs at least 4.5:1 (7:1 is better). ${dark ? "Lighten the ink or darken the background" : "Darken the ink or lighten the background"}, or ask palette-advisor for a tested palette.`);
    return { tokens: null, errors, warnings, custom: true };
  }
  if (ratio < 7) warnings.push(`palette.ink on palette.bg is ${ratio}:1; big type reads best at 7:1 or more`);
  if (p.surface !== undefined || p.rule !== undefined) warnings.push("palette.surface and palette.rule are accepted but unused: this style has no cards or hairlines on its slides");

  // The two grounds. The given bg/ink own one; the other is derived from them.
  let night, chalk, paper, pInk;
  if (dark) {
    night = bg; chalk = ink;
    paper = until(ink, "#ffffff", (c) => lum(c) >= 0.86);
    pInk = until(bg, "#000000", (c) => lum(c) <= 0.008);
  } else {
    paper = bg; pInk = ink;
    night = until(ink, "#000000", (c) => lum(c) <= 0.008);
    chalk = until(bg, "#ffffff", (c) => lum(c) >= 0.86);
  }
  const mutedIn = p.muted ? normHex(p.muted) : null;
  const soft = (ground, text, given) => {
    const c = reach(given ?? mix(ground, text, 0.6), text, [ground], 4.6);
    if (given && c !== given) warnings.push(`palette.muted ${given} is under 4.5:1 on the background; it was adjusted to ${c}`);
    return c;
  };
  const inkSoft = soft(paper, pInk, dark ? null : mutedIn);
  const chalkSoft = soft(night, chalk, dark ? mutedIn : null);

  // Accents: the given accent on the main ground, accent2 (or a derived step) on the other.
  const fitAccent = (c, ground, text, label) => {
    const out = reach(c, text, [ground], 3);
    if (out !== c) warnings.push(`${label} ${c} is faint on the background (${r2(contrast(c, ground))}:1); it was adjusted to ${out}`);
    return out;
  };
  const a2 = p.accent2 ? normHex(p.accent2) : null;
  let accent, accentOnDark;
  if (dark) {
    accentOnDark = fitAccent(accentIn, night, chalk, "palette.accent");
    accent = a2 ? fitAccent(a2, paper, pInk, "palette.accent2") : reach(accentIn, pInk, [paper], 3.6);
  } else {
    accent = fitAccent(accentIn, paper, pInk, "palette.accent");
    accentOnDark = a2 ? fitAccent(a2, night, chalk, "palette.accent2") : reach(mix(accentIn, chalk, 0.3), chalk, [night], 3.6);
  }
  if (p.onAccent !== undefined && contrast(normHex(p.onAccent), accentIn) < 4.5) warnings.push(`palette.onAccent ${normHex(p.onAccent)} on the accent is ${r2(contrast(normHex(p.onAccent), accentIn))}:1 (under 4.5:1); this style sets no text on the accent, so it is unused`);

  return {
    tokens: {
      paper, ink: pInk, inkSoft, muPaper: faint(paper, pInk, 1.9),
      night, chalk, chalkSoft, muNight: faint(night, chalk, 2.2),
      accent, accentOnDark,
      page: mix(night, "#000000", 0.5), scrimRgb: rgbList(night), chalkRgb: rgbList(chalk),
    },
    errors, warnings, custom: true,
  };
}
