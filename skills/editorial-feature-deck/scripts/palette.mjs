// Colour tokens for the deck: the default paper-and-ink look with one accent, or a custom palette
// { bg, ink, accent?, surface?, muted?, rule?, accent2?, onAccent? } from deck.json.
// Missing roles are derived from the given ones and checked against WCAG contrast floors.

export const DEFAULT_ACCENT = "#1444DF";
export const PALETTE_KEYS = ["bg", "ink", "accent", "surface", "muted", "rule", "accent2", "onAccent"];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;
export const normHex = (h) => {
  const s = String(h).trim().toLowerCase();
  return s.length === 4 ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : s;
};
export const rgb = (h) => [1, 3, 5].map((k) => parseInt(normHex(h).slice(k, k + 2), 16));
const toHex = (c) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;
export const lum = (h) => {
  const [r, g, b] = rgb(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
export const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return toHex(p.map((v, i) => v + (q[i] - v) * t)); };
const isDark = (h) => lum(h) < 0.18;
const round = (v) => Math.round(v * 100) / 100;

/** Move `fg` toward `toward` until it reaches `min` contrast against every colour in `against`. */
export function reach(fg, toward, against, min) {
  for (let t = 0; t <= 1.0001; t += 0.02) {
    const c = mix(fg, toward, t);
    if (against.every((b) => contrast(c, b) >= min)) return c;
  }
  return normHex(toward);
}

/**
 * The tokens the stylesheet uses, exactly as the deck has always written them (so accent-only decks
 * build byte for byte as before). Colour strings go straight into CSS; *Rgb tokens are "r,g,b" for rgba().
 */
export function legacyTokens(accent = DEFAULT_ACCENT) {
  // On the dark spread the accent is lifted until it reads on ink.
  const l = lum(accent);
  return {
    paper: "#f6f5f1", plate: "#ebe8e0", ink: "#0e0f12", inkSoft: "#585c68", lineStrong: "#cfccc2", line: "#e4e2db",
    accent, accentLift: l < 0.18 ? `color-mix(in srgb, ${accent} 55%, white)` : accent,
    body: "#24262c", card: "#fbfaf7",
    night: "var(--ink)", nightInk: "var(--paper)", nightSoft: "#9a9ca3", nightRule: "#3a3c42", nightCap: "#a3a5ac", nightNote: "#e9e7e0",
    lightRgb: "246,245,241", lightHi: "#fff", photoInk: "var(--paper)", plateRgb: "14,15,18", scrimRgb: "10,11,14",
    grain: ".45  0 0 0 0 .42  0 0 0 0 .36", extra: "",
  };
}

/** Tokens for a custom palette (already validated). */
function customTokens(p) {
  const bg = normHex(p.bg), ink = normHex(p.ink), dark = isDark(bg);
  const surface = p.surface ? normHex(p.surface) : mix(bg, "#ffffff", dark ? 0.05 : 0.45);
  const plate = mix(bg, ink, dark ? 0.08 : 0.05);
  const inkSoft = reach(p.muted ? normHex(p.muted) : mix(bg, ink, 0.62), ink, [bg, surface, plate], 4.6);
  const lineStrong = p.rule ? normHex(p.rule) : mix(bg, ink, dark ? 0.24 : 0.18);
  const line = mix(bg, ink, dark ? 0.13 : 0.09);
  const body = reach(mix(ink, bg, 0.1), ink, [bg, surface], 7);
  const accent = reach(normHex(p.accent), ink, [bg, surface], 3);
  // Dark spreads: ink as the page on a light palette; a deeper step of the page on a dark one.
  const night = dark ? mix(bg, "#000000", 0.45) : ink;
  const nightInk = dark ? ink : bg;
  const nightSoft = reach(mix(night, nightInk, 0.55), nightInk, [night], 4.6);
  const nightCap = reach(mix(night, nightInk, 0.6), nightInk, [night], 4.6);
  const nightRule = mix(night, nightInk, 0.2);
  const nightNote = mix(nightInk, night, 0.06);
  const accentLift = reach(accent, nightInk, [night], 4.5);
  // Type over photos: the light end of the palette (lifted toward white) on a shade from the dark end.
  const [lo, hi] = lum(bg) < lum(ink) ? [bg, ink] : [ink, bg];
  const light = mix(hi, "#ffffff", 0.5), shade = mix(lo, "#000000", 0.6);
  const g = rgb(mix(ink, bg, 0.35)).map((v) => +(v / 255).toFixed(2));
  // Dark text on bright photos must stay dark whichever way round the palette is.
  const extra = [
    `.fb.fb-ink .fb-text, .fb.head-ink .head, .fb.head-ink .head .wm, .fb.foot-ink .folio, .fb.foot-ink .folio .pg, .fb.fb-ink .cap, .fb.fb-ink .cap code { color:${lo}; } .fb.head-ink .rule { background:${lo}; } .fb.fb-ink .cap b { color:${reach(accent, lo, [light], 3)}; }`,
    `.l-cover .ink { color:${lo} !important; } .l-cover .on-img.ink code { color:${lo}; }`,
    dark ? `.slide::after { mix-blend-mode:screen; opacity:.3; }` : "",
  ].filter(Boolean).join("\n");
  return {
    paper: bg, plate, ink, inkSoft, lineStrong, line, accent, accentLift, body, card: surface,
    night, nightInk, nightSoft, nightRule, nightCap, nightNote,
    lightRgb: rgb(light).join(","), lightHi: mix(light, "#ffffff", 0.6), photoInk: light, plateRgb: rgb(shade).join(","), scrimRgb: rgb(mix(shade, "#000000", 0.2)).join(","),
    grain: `${g[0]}  0 0 0 0 ${g[1]}  0 0 0 0 ${g[2]}`, extra: `\n${extra}`,
    dark,
  };
}

/** Resolve deck.json's colours to tokens. Returns { tokens, errors, warnings, custom }. */
export function resolveColours(d = {}) {
  const errors = [], warnings = [];
  const accent = d.accent ?? DEFAULT_ACCENT;
  const p = d.palette;
  if (p === undefined) return { tokens: legacyTokens(accent), errors, warnings, custom: false };
  if (!p || typeof p !== "object" || Array.isArray(p)) {
    errors.push('palette must be an object like { "bg": "#F7F3EC", "ink": "#1F1B16", "accent": "#C8553D" }');
    return { tokens: null, errors, warnings, custom: true };
  }
  for (const k of Object.keys(p)) if (!PALETTE_KEYS.includes(k)) errors.push(`palette.${k} isn't a palette role; use ${PALETTE_KEYS.join(", ")}`);
  for (const k of ["bg", "ink"]) if (p[k] === undefined) errors.push(`palette.${k} is required (a hex colour like #rrggbb)`);
  for (const k of PALETTE_KEYS) if (p[k] !== undefined && !HEX.test(String(p[k]))) errors.push(`palette.${k} must be a hex colour like #rrggbb (got ${JSON.stringify(p[k])})`);
  if (errors.length) return { tokens: null, errors, warnings, custom: true };
  const full = { ...p, accent: p.accent ?? accent };
  const bg = normHex(full.bg), ink = normHex(full.ink);
  const r = contrast(ink, bg);
  if (r < 4.5) {
    errors.push(`palette.ink ${ink} on palette.bg ${bg} has contrast ${round(r)}:1; text needs at least 4.5:1 (7:1 is better). Darken the ink or lighten the background${isDark(bg) ? " (or, on a dark background, lighten the ink)" : ""}.`);
    return { tokens: null, errors, warnings, custom: true };
  }
  if (r < 7) warnings.push(`palette.ink on palette.bg is ${round(r)}:1; long reads are easier at 7:1 or more`);
  const t = customTokens(full);
  const a = normHex(full.accent);
  if (t.accent !== a) warnings.push(`palette.accent ${a} is faint on the background (${round(contrast(a, bg))}:1); it was moved toward the ink to ${t.accent} so it reads at 3:1`);
  if (p.muted && t.inkSoft !== normHex(p.muted)) warnings.push(`palette.muted ${normHex(p.muted)} is under 4.5:1 on the page; it was adjusted to ${t.inkSoft}`);
  if (p.surface && contrast(ink, t.card) < 4.5) warnings.push(`palette.ink on palette.surface is only ${round(contrast(ink, t.card))}:1; the closing card may be hard to read`);
  if (p.onAccent && contrast(normHex(p.onAccent), t.accent) < 4.5) warnings.push(`palette.onAccent ${normHex(p.onAccent)} on the accent is ${round(contrast(normHex(p.onAccent), t.accent))}:1, under 4.5:1 (this deck sets no text on the accent, so it is unused)`);
  return { tokens: t, errors, warnings, custom: true };
}
