// Deck colours: the built-in warm-dark theme (tinted by one accent), or a custom palette.
//
//   resolvePalette(deck) -> { tokens, errors, warnings }
//
// tokens are the CSS custom properties the deck uses (bg, bg2, bg3, term, line, line2, fg, soft,
// mute, num, com, punct, type, str, fn, lit, kw, hi, bar, tint, stroke) plus outer (the page
// around the stage), grain and, for custom palettes, onStroke. With no "palette" object the
// tokens are exactly the ones the deck has always used, so accent-only decks build unchanged.

export const DEFAULT_ACCENT = "#1444DF";
export const KEYS = ["bg", "ink", "accent", "surface", "muted", "rule", "accent2", "onAccent"];

// The legacy theme, as literal CSS values.
export const LEGACY = {
  bg: "#13120f", bg2: "#1a1915", bg3: "#201f1a", term: "#0f0e0c", line: "#2c2a24", line2: "#3a372f",
  fg: "#ece8de", soft: "#a29d91", mute: "#7a756b", num: "#5a564e", com: "#8a8477", punct: "#8f8a7f",
  type: "#d4cfc3", str: "#d9b27a", fn: "#a6c9b2", lit: "#e8906f", kw: "#8aa0f8", outer: "#0b0a08",
};

// The paper grain: white noise for dark grounds (the legacy one), dark noise for light grounds.
const grain = (v) => `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${v}  0 0 0 0 ${v}  0 0 0 0 ${v}  0 0 0 1.4 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>")`;
export const GRAIN = grain(1);
const GRAIN_DARK = grain(0);

/* ---------- colour maths ---------- */
const HEX6 = /^#[0-9a-fA-F]{6}$/;
const HEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
export const normHex = (h) => {
  const s = String(h).trim().toLowerCase();
  return s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
};
const rgb = (h) => [1, 3, 5].map((k) => parseInt(normHex(h).slice(k, k + 2), 16));
const toHex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
export const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return toHex(p.map((v, i) => v + (q[i] - v) * t)); };
const round2 = (x) => Math.round(x * 100) / 100;

/** Move `fg` toward `toward` until it reaches `min` contrast against every colour in `against`. */
function reach(fg, toward, against, min) {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = mix(fg, toward, t);
    if (against.every((b) => contrast(c, b) >= min)) return c;
  }
  return normHex(toward);
}

/* ---------- the legacy accent rule (kept exactly) ---------- */
function legacyAccent(accent) {
  const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const m = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const l = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ct = (a, b) => { const [x, y] = [l(a), l(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const bg = [0x13, 0x12, 0x0f], a = h(accent);
  let t = 0.45, kw = m(a, [255, 255, 255], t);
  while (ct(kw, bg) < 6 && t < 0.95) { t += 0.05; kw = m(a, [255, 255, 255], t); }
  let bar = m(a, [255, 255, 255], 0.15);
  if (ct(bar, bg) < 3) bar = m(a, [255, 255, 255], 0.4);
  return { hi: toHex(kw), bar: toHex(bar), tint: `rgba(${a.join(",")},.11)`, stroke: accent };
}

export function legacyTokens(accent = DEFAULT_ACCENT) {
  return { ...LEGACY, ...legacyAccent(accent), arrow: legacyAccent(accent).hi, grain: GRAIN };
}

// Syntax hue families (string amber, function sage, literal coral, keyword blue) for each ground.
const SYNTAX = {
  dark: { str: "#d9b27a", fn: "#a6c9b2", lit: "#e8906f", kw: "#8aa0f8" },
  light: { str: "#8a5a12", fn: "#2f6b4a", lit: "#b0452a", kw: "#3446b8" },
};

/** Complete a custom palette into deck tokens. Every text colour clears 4.5:1 on every panel. */
export function customTokens(p) {
  const bg = normHex(p.bg), ink = normHex(p.ink), accent = normHex(p.accent);
  const dark = lum(bg) < 0.18;
  const bg2 = p.surface ? normHex(p.surface) : dark ? mix(bg, "#ffffff", 0.03) : mix(bg, "#ffffff", 0.55);
  const bg3 = dark ? mix(bg2, "#ffffff", 0.025) : mix(bg2, ink, 0.025);
  const term = dark ? mix(bg, "#000000", 0.22) : mix(bg, ink, 0.04);
  const grounds = [bg, bg2, bg3, term];
  const line = p.rule ? normHex(p.rule) : mix(bg, ink, dark ? 0.13 : 0.14);
  const line2 = mix(bg, ink, dark ? 0.2 : 0.24);
  const soft = p.muted ? reach(normHex(p.muted), ink, grounds, 4.6) : reach(mix(bg, ink, 0.66), ink, grounds, 5.5);
  const mute = reach(mix(bg, ink, 0.48), ink, grounds, 4.6);
  const num = reach(mix(bg, ink, 0.32), ink, [bg2], 3);
  const com = reach(mix(bg, ink, 0.56), ink, grounds, 4.6);
  const punct = reach(mix(bg, ink, 0.6), ink, grounds, 4.6);
  const type = reach(mix(ink, bg, 0.14), ink, grounds, 7);
  const base = SYNTAX[dark ? "dark" : "light"];
  const syn = (c) => reach(c, ink, grounds, 4.6);
  const kw = syn(p.accent2 ? normHex(p.accent2) : base.kw);
  const hi = reach(accent, ink, grounds, 4.6);
  const bar = reach(accent, ink, [bg2], 3);
  // Title words partly sit on the brushstroke and partly on the ground, so the stand-in must read on both.
  const onStroke = p.onAccent ? normHex(p.onAccent) : [ink, "#ffffff", "#000000"].map(normHex).filter((c) => contrast(c, bg) >= 4.5).sort((a, b) => contrast(b, accent) - contrast(a, accent))[0] ?? ink;
  // If no readable colour works over the stroke, paint the stroke fainter until the ink reads on it.
  let strokeOpacity = 0;
  if (contrast(ink, accent) < 3 && contrast(onStroke, accent) < 3) {
    strokeOpacity = 0.85;
    while (strokeOpacity > 0.3 && contrast(ink, mix(bg, accent, strokeOpacity)) < 3) strokeOpacity -= 0.05;
    strokeOpacity = round2(strokeOpacity);
  }
  return {
    bg, bg2, bg3, term, line, line2, fg: ink, soft, mute, num, com, punct, type,
    str: syn(base.str), fn: syn(base.fn), lit: syn(base.lit), kw,
    outer: dark ? mix(bg, "#000000", 0.4) : mix(bg, ink, 0.1),
    hi, bar, tint: `rgba(${rgb(accent).join(",")},${dark ? ".11" : ".10"})`, stroke: accent, arrow: hi,
    grain: dark ? GRAIN : GRAIN_DARK, onStroke, strokeOpacity, dark,
  };
}

/** Resolve the deck's colours from its "accent" and optional "palette" object. */
export function resolvePalette(d) {
  const errors = [], warnings = [];
  const p = d?.palette;
  if (p === undefined) return { tokens: legacyTokens(d?.accent ?? DEFAULT_ACCENT), errors, warnings };
  if (!p || typeof p !== "object" || Array.isArray(p)) return { tokens: null, errors: ['deck: palette must be an object like { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }'], warnings };
  for (const k of Object.keys(p)) if (!KEYS.includes(k)) errors.push(`deck: palette.${k} is not a palette role; use ${KEYS.join(", ")}`);
  for (const k of ["bg", "ink"]) if (p[k] === undefined) errors.push(`deck: palette.${k} is required (a hex colour like #1F1B16)`);
  for (const k of KEYS) if (p[k] !== undefined && !HEX.test(String(p[k]))) errors.push(`deck: palette.${k} must be a hex colour like #1F1B16 (got ${JSON.stringify(p[k])})`);
  const accent = p.accent ?? d.accent ?? DEFAULT_ACCENT;
  if (p.accent === undefined && d.accent !== undefined && !HEX6.test(d.accent)) return { tokens: null, errors, warnings };
  if (errors.length) return { tokens: null, errors, warnings };
  const r = round2(contrast(p.ink, p.bg));
  if (r < 4.5) {
    const lighter = lum(normHex(p.bg)) >= 0.18;
    errors.push(`deck: palette.ink ${normHex(p.ink)} on palette.bg ${normHex(p.bg)} has contrast ${r}:1; text needs at least 4.5:1 (7:1 is better). ${lighter ? "Darken the ink or lighten the background" : "Lighten the ink or darken the background"}, or ask palette-advisor for a tested palette.`);
    return { tokens: null, errors, warnings };
  }
  if (r < 7) warnings.push(`palette.ink on palette.bg is ${r}:1; code and long lines read better at 7:1 or more`);
  const t = customTokens({ ...p, accent });
  const ra = round2(contrast(normHex(accent), t.bg));
  if (ra < 3) warnings.push(`palette accent ${normHex(accent)} is faint on the background (${ra}:1); the brushstroke stays as given, while text and arrows use ${t.hi}`);
  if (p.muted !== undefined && t.soft !== normHex(p.muted)) warnings.push(`palette.muted ${normHex(p.muted)} is under 4.5:1 on the panels; it was adjusted to ${t.soft}`);
  if (p.onAccent !== undefined && contrast(t.onStroke, normHex(accent)) < 4.5) warnings.push(`palette.onAccent ${normHex(p.onAccent)} is only ${round2(contrast(t.onStroke, normHex(accent)))}:1 on the accent`);
  if (t.strokeOpacity) warnings.push(`the title words don't read on the accent ${normHex(accent)} as a full brushstroke, so it is drawn at ${Math.round(t.strokeOpacity * 100)}%; a deeper accent gives a bolder stroke`);
  return { tokens: t, errors, warnings };
}

const ORDER = ["bg", "bg2", "bg3", "term", "line", "line2", "fg", "soft", "mute", "num", "com", "punct", "type", "str", "fn", "lit", "kw", "hi", "bar", "tint", "stroke", "arrow", "grain"];
/** The :root rule (byte-for-byte the legacy one for legacy tokens). */
export const rootCss = (t) => `:root{${ORDER.map((k) => `--${k}:${t[k]}`).join(";")}}`;

/**
 * Extra CSS for custom palettes only, for title words that sit on the brushstroke when the ink
 * doesn't read on the accent: a stand-in text colour, or failing that a fainter stroke.
 */
export function extraCss(t, ink = t.fg) {
  if (!t.onStroke) return "";
  if (t.strokeOpacity) return `.stroke svg{opacity:${t.strokeOpacity}}`;
  return contrast(ink, t.stroke) < 3 ? `.stroke{color:${t.onStroke}}` : "";
}
