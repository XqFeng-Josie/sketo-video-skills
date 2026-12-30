// size-comparison-film: how a shared brand.json maps onto film.json. The wall is painted in the brand's colors, lifted until dark
// words can be read on them; the pin, the rods and the closing line take the accent; the logo goes on whatever has a place for one.
import { fontFor, logoFor } from "./brand.mjs";
import { contrast, deltaEok, hexToOklch, lch, liftTone } from "./sketo-lint/color.mjs";

export const BRAND_SUPPORT = "full";
/** Wall colors out of a few brand colors: the same hues, light enough, and never two alike next to each other. */
export function wall(colors) {
  const seen = [], tones = []; for (const c of colors.filter(Boolean)) { const [L, C, h] = hexToOklch(c); if (seen.some((s) => deltaEok(s, c) < 6)) continue; seen.push(c); tones.push([Math.min(0.88, Math.max(0.77, L)), Math.min(C, 0.115), h]); }
  const out = []; for (const [dl, k] of [[0, 1], [0.075, 0.55], [-0.045, 0.85]]) for (const [L, C, h] of tones) { const hex = lch(Math.min(0.93, Math.max(0.74, L + dl)), C * k, h); if (out.length < 8 && out.every((o) => deltaEok(o, hex) > 4)) out.push(hex); }
  for (let i = 1; i < out.length; i++) if (deltaEok(out[i], out[i - 1]) < 9) { const j = out.findIndex((o, n) => n > i && deltaEok(o, out[i - 1]) > 9); if (j > 0) [out[i], out[j]] = [out[j], out[i]]; } return out;
}
/** An ink that can be read on all of them. */
export const readable = (color, boards, min) => { let c = color; for (let k = 0; k < 4; k++) for (const b of boards) if (contrast(c, b) < min) c = liftTone(c, b, min).hex; return boards.every((b) => contrast(c, b) >= min - 0.05) ? c : null; };
export function fromBrand(b) {
  const r = b.roles, boards = wall([r.accent, r.accent2, ...(r.supports ?? []), r.primary, ...b.colours.map((c) => c.hex)]), ink = readable(r.ink, boards, 4.5) ?? "#1E1B22", font = fontFor(b, "display"), logo = logoFor(b, { needVector: true });
  if (font?.file && !/\.ttf$/i.test(font.file)) b.notes.push(`${font.family} is not a .ttf file, so the look's own letters are used.`);
  return { ...(boards.length >= 4 ? { colors: { boards, ink, accent: r.accent, line: readable(r.accent, boards, 3) ?? ink } } : { colors: { accent: r.accent } }), ...(font?.file && /\.ttf$/i.test(font.file) ? { font: font.file } : {}), ...(logo ? { logo: logo.file } : {}) };
}
