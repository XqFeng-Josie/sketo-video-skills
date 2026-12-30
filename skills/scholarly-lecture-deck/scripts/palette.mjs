// Colour tokens for the deck: the two built-in papers (cream, white) with one accent, or a
// custom palette { bg, ink, accent?, surface?, muted?, rule?, accent2?, onAccent? }.
// Contrast is WCAG 2 relative luminance. Self-contained: no imports from other skills.

export const DEFAULT_ACCENT = "#1444DF";
export const PALETTE_KEYS = ["bg", "ink", "accent", "surface", "muted", "rule", "accent2", "onAccent"];

// The cream paper's grain: warm brown noise at 9% alpha, multiplied over the paper.
const CREAM_GRAIN = "0 0 0 0 .45  0 0 0 0 .40  0 0 0 0 .32  0 0 0 .09 0";

const HEX = /^#[0-9a-f]{6}$/i;
const HEX_LOOSE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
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
const r2 = (x) => Math.round(x * 100) / 100;

/** Move `fg` toward `toward` until it reaches `min` contrast against every colour in `against`. */
export function reach(fg, toward, against, min) {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = mix(fg, toward, t);
    if (against.every((b) => contrast(c, b) >= min)) return c;
  }
  return normHex(toward);
}

/** The tokens the deck had before custom palettes: exact strings, so old decks build byte for byte. */
export function legacyTokens(accent = DEFAULT_ACCENT, paper = "cream") {
  const white = paper === "white";
  return {
    paper: white ? "#ffffff" : "#fbf8ef",
    paper2: white ? "#f4f4f2" : "#f3eedf",
    ink: "#16130f",
    soft: "#57524a",
    faint: "#948d80",
    line: white ? "#deded8" : "#dcd4c3",
    accent,
    wash: `${accent}14`,
    wm: `${accent}17`,
    grain: white ? null : CREAM_GRAIN,
  };
}

/**
 * Resolve the deck's colours. Returns { tokens, errors, warnings, custom }.
 * Without `palette`, tokens are legacyTokens(deck.accent, deck.paper). With a palette object,
 * every role is derived from it and `paper` is ignored (a warning says so).
 */
export function resolvePalette(d = {}) {
  const errors = [], warnings = [];
  const deckAccent = typeof d.accent === "string" && HEX.test(d.accent) ? d.accent : undefined;
  if (d.palette === undefined) return { tokens: legacyTokens(deckAccent ?? DEFAULT_ACCENT, d.paper), errors, warnings, custom: false };
  const p = d.palette;
  if (!p || typeof p !== "object" || Array.isArray(p)) return { tokens: null, errors: ['palette must be an object like { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }'], warnings, custom: true };
  for (const k of Object.keys(p)) if (!PALETTE_KEYS.includes(k)) errors.push(`palette: unknown key "${k}" (allowed: ${PALETTE_KEYS.join(", ")})`);
  for (const k of ["bg", "ink"]) if (p[k] === undefined) errors.push(`palette.${k} is required (a hex colour like #rrggbb)`);
  for (const k of PALETTE_KEYS) if (p[k] !== undefined && !HEX_LOOSE.test(String(p[k]))) errors.push(`palette.${k} must be a hex colour like #rrggbb (got ${JSON.stringify(p[k])})`);
  if (errors.length) return { tokens: null, errors, warnings, custom: true };

  const bg = normHex(p.bg), ink = normHex(p.ink);
  const inkRatio = contrast(ink, bg);
  if (inkRatio < 4.5) {
    const fix = lum(bg) < 0.18 ? "lighten the ink or darken the background" : "darken the ink or lighten the background";
    errors.push(`palette.ink ${ink} on palette.bg ${bg} has contrast ${r2(inkRatio)}:1; text needs at least 4.5:1 (7:1 is better). ${fix[0].toUpperCase()}${fix.slice(1)}, e.g. ink ${reach(ink, lum(bg) < 0.18 ? "#ffffff" : "#000000", [bg], 7)}.`);
    return { tokens: null, errors, warnings, custom: true };
  }
  if (inkRatio < 7) warnings.push(`palette.ink on palette.bg is ${r2(inkRatio)}:1; projected text reads better at 7:1 or more`);
  if (d.paper !== undefined) warnings.push(`paper "${d.paper}" is ignored because a custom palette is set (palette.bg is the paper)`);

  const dark = lum(bg) < 0.18;
  const paper2 = p.surface ? normHex(p.surface) : mix(bg, ink, dark ? 0.07 : 0.045);
  let soft = p.muted ? normHex(p.muted) : mix(bg, ink, 0.72);
  const softTuned = reach(soft, ink, [bg, paper2], 4.6);
  if (p.muted && softTuned !== soft) warnings.push(`palette.muted ${soft} is under 4.5:1 on the background; adjusted to ${softTuned}`);
  soft = softTuned;
  const faint = reach(mix(bg, ink, 0.45), ink, [bg], 3);
  const line = p.rule ? normHex(p.rule) : mix(bg, ink, dark ? 0.22 : 0.15);
  // The accent sets small text (section numbers, citations, labels), so it must read as text.
  const given = normHex(p.accent ?? deckAccent ?? DEFAULT_ACCENT);
  const accent = reach(given, ink, [bg, paper2], 4.5);
  if (accent !== given) warnings.push(`palette.accent ${given} is too faint on the background (${r2(contrast(given, bg))}:1); the deck uses ${accent} so accent text reads at 4.5:1`);
  // onAccent and accent2 are accepted so any palette plugs in; this design never fills an area
  // with the accent behind text and uses a single accent, so they are validated but not drawn.
  const g = rgb(mix(bg, ink, 0.6)).map((v) => r2(v / 255));
  return {
    tokens: {
      paper: bg,
      paper2,
      ink,
      soft,
      faint,
      line,
      accent,
      wash: `${accent}${dark ? "29" : "14"}`,
      wm: `${accent}${dark ? "24" : "17"}`,
      // Light papers keep a faint grain tinted from their own ink; dark papers have none (multiply would vanish).
      grain: dark ? null : `0 0 0 0 ${g[0]}  0 0 0 0 ${g[1]}  0 0 0 0 ${g[2]}  0 0 0 .07 0`,
    },
    errors,
    warnings,
    custom: true,
  };
}
