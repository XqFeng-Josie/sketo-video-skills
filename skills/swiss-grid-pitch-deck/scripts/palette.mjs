// Deck colours: the Swiss defaults (one accent on white) or a custom palette from deck.json.
//
//   resolvePalette(deck) -> { tokens, errors, warnings }
//
// tokens: bg (slide), ink (text, chart line), soft (secondary text), line (the heavy rules),
// bar (non-highlighted chart bars), accent. With no `palette`, tokens are exactly the
// original hard-coded values, so accent-only decks build byte-for-byte as before.

export const DEFAULT_ACCENT = "#E5322D";
export const LEGACY = { bg: "#FFFFFF", ink: "#0B0B0B", soft: "#5E5E5E", line: "#0B0B0B", bar: "#D8D8D8" };
export const PALETTE_KEYS = ["bg", "ink", "accent", "surface", "muted", "rule", "accent2", "onAccent"];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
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

/** Move `fg` toward `toward` until it reaches `min` contrast against `bg`. */
function reach(fg, toward, bg, min) {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = mix(fg, toward, t);
    if (contrast(c, bg) >= min) return c;
  }
  return normHex(toward);
}

/** Fill in the roles the user left out and map them onto this deck's tokens. */
export function derive(p, fallbackAccent = DEFAULT_ACCENT) {
  const bg = normHex(p.bg), ink = normHex(p.ink), accent = normHex(p.accent ?? fallbackAccent);
  const dark = lum(bg) < 0.18;
  // Secondary text: ink blended toward the background, then pulled back until it reads at 4.5:1.
  const soft = reach(p.muted ? normHex(p.muted) : mix(ink, bg, 0.42), ink, bg, 4.6);
  // Swiss rules are heavy and solid: by default they are the ink itself.
  const line = p.rule ? normHex(p.rule) : ink;
  // Non-highlighted bars: the surface step if given, else a light step from bg toward ink.
  const bar = p.surface ? normHex(p.surface) : mix(bg, ink, dark ? 0.22 : 0.16);
  return { bg, ink, soft, line, bar, accent, dark };
}

export function resolvePalette(d) {
  const errors = [], warnings = [];
  const accent = d?.accent ?? DEFAULT_ACCENT;
  if (d?.palette === undefined) return { tokens: { ...LEGACY, accent }, errors, warnings };
  const p = d.palette;
  if (!p || typeof p !== "object" || Array.isArray(p)) return { tokens: null, errors: ['palette must be an object like { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }'], warnings };
  for (const k of Object.keys(p)) if (!PALETTE_KEYS.includes(k)) errors.push(`palette.${k} is not a palette role; use ${PALETTE_KEYS.join(", ")}`);
  for (const k of ["bg", "ink"]) if (p[k] === undefined) errors.push(`palette.${k} is required (a hex colour like #rrggbb)`);
  for (const k of PALETTE_KEYS) if (p[k] !== undefined && !HEX.test(String(p[k]))) errors.push(`palette.${k} must be a hex colour like #rrggbb (got ${JSON.stringify(p[k])})`);
  if (errors.length) return { tokens: null, errors, warnings };

  const t = derive(p, accent);
  const ink = contrast(t.ink, t.bg);
  if (ink < 4.5) errors.push(`palette.ink ${t.ink} on palette.bg ${t.bg} has contrast ${r2(ink)}:1; text needs at least 4.5:1 (7:1 is better). ${t.dark ? "Lighten the ink or darken the background." : "Darken the ink or lighten the background."}`);
  else if (ink < 7) warnings.push(`palette.ink on palette.bg is ${r2(ink)}:1; slides read best at 7:1 or more`);
  if (p.muted && t.soft !== normHex(p.muted)) warnings.push(`palette.muted ${normHex(p.muted)} is under 4.5:1 on the background; using ${t.soft}`);
  const acc = contrast(t.accent, t.bg);
  if (acc < 3) warnings.push(`palette.accent ${t.accent} is faint on the background (${r2(acc)}:1); kickers, numbers and the big figure are set in it, so pick a colour of at least 3:1`);
  if (contrast(t.bar, t.bg) < 1.2) warnings.push(`palette.surface ${t.bar} is almost the background colour; plain chart bars will be hard to see`);
  const { dark, ...tokens } = t;
  return { tokens: errors.length ? null : tokens, errors, warnings };
}
