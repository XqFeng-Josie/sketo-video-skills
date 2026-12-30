// capsule-tag-deck ornaments: soft UI pieces drawn as flat SVG with a solid pressed shadow under each
// shape (no gradients, no filters): capsules, a toggle switch, a slider, a ring, skeleton chips and dots.
// Every ornament is one real <svg data-ornament> element, so the deck checks keep it off the text.
import { mixRgb } from "./sketo-lint/color.mjs";
import { tones } from "./palettes.mjs";

const r1 = (v) => Math.round(v * 10) / 10;

function kit(theme) {
  const t = tones(theme);
  const sw = t.outline ? 3 : 0;
  const stroke = sw ? ` stroke="${t.line}" stroke-width="${sw}"` : "";
  const drop = t.outline ? t.line : t.shade;
  const dy = t.outline ? 7 : 9;
  // a capsule (pill) with its pressed shadow, rotated about its centre
  const capsule = (x, y, w, h, fill, rot = 0) => {
    const cx = r1(x + w / 2), cy = r1(y + h / 2);
    return `<g transform="rotate(${rot} ${cx} ${cy})"><rect x="${x}" y="${y + dy}" width="${w}" height="${h}" rx="${h / 2}" fill="${drop}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"${stroke}/></g>`;
  };
  const disc = (cx, cy, r, fill) => `<circle cx="${cx}" cy="${cy + dy * 0.8}" r="${r}" fill="${drop}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}"${stroke}/>`;
  const ring = (cx, cy, r, color, w) => `<circle cx="${cx}" cy="${cy + dy * 0.6}" r="${r}" fill="none" stroke="${drop}" stroke-width="${w}"/><circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="${w}"/>`;
  // a toggle switch, on: the track in the accent, the knob at the right end with a soft crescent of shade
  const toggle = (x, y, w, h, on = true, rot = 0) => {
    const k = h / 2 - Math.max(8, h * 0.09), kx = on ? x + w - h / 2 : x + h / 2, ky = y + h / 2;
    const cx = r1(x + w / 2), cy = r1(y + h / 2);
    return `<g transform="rotate(${rot} ${cx} ${cy})"><rect x="${x}" y="${y + dy}" width="${w}" height="${h}" rx="${h / 2}" fill="${drop}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${on ? t.accent : t.track}"${stroke}/>` +
      `<circle cx="${kx}" cy="${ky + 5}" r="${k}" fill="${mixRgb(on ? t.accent : t.track, "#000000", 0.22)}"/><circle cx="${kx}" cy="${ky}" r="${k}" fill="${t.paper}"${stroke}/>` +
      `<path d="M ${r1(kx - k * 0.55)} ${r1(ky - k * 0.45)} A ${r1(k * 0.72)} ${r1(k * 0.72)} 0 0 1 ${r1(kx + k * 0.2)} ${r1(ky - k * 0.7)}" fill="none" stroke="${mixRgb(t.paper, t.ink, 0.1)}" stroke-width="${r1(k * 0.14)}" stroke-linecap="round"/></g>`;
  };
  // a slider: a thin track, the filled part in the accent and a knob ringed in the line tone
  const slider = (x, y, w, at, rot = 0) => {
    const kx = r1(x + w * at), cx = r1(x + w / 2);
    return `<g transform="rotate(${rot} ${cx} ${y})"><rect x="${x}" y="${y - 8}" width="${w}" height="16" rx="8" fill="${t.track}"${stroke}/><rect x="${x}" y="${y - 8}" width="${r1(w * at)}" height="16" rx="8" fill="${t.accent}"/>` +
      `<circle cx="${kx}" cy="${y + 6}" r="30" fill="${drop}"/><circle cx="${kx}" cy="${y}" r="30" fill="${t.paper}" stroke="${t.outline ? t.line : mixRgb(t.paper, t.ink, 0.22)}" stroke-width="${t.outline ? 3 : 5}"/><circle cx="${kx}" cy="${y}" r="9" fill="${t.accent}"/></g>`;
  };
  // a skeleton chip: a capsule holding a status dot and two rounded bars where words would be
  const chip = (x, y, w, h, fill, rot = 0) => {
    const cx = r1(x + w / 2), cy = r1(y + h / 2), r = h * 0.2, bar = mixRgb(fill, t.ink, t.dark ? 0.3 : 0.2);
    const bx = x + h * 0.5 + r * 2 + h * 0.22;
    return `<g transform="rotate(${rot} ${cx} ${cy})"><rect x="${x}" y="${y + dy}" width="${w}" height="${h}" rx="${h / 2}" fill="${drop}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="${fill}"${stroke}/>` +
      `<circle cx="${r1(x + h * 0.5 + r)}" cy="${cy}" r="${r1(r)}" fill="${t.accent}"/>` +
      `<rect x="${r1(bx)}" y="${r1(cy - h * 0.09)}" width="${r1((w - (bx - x) - h * 0.45) * 0.62)}" height="${r1(h * 0.18)}" rx="${r1(h * 0.09)}" fill="${bar}"/>` +
      `<rect x="${r1(bx + (w - (bx - x) - h * 0.45) * 0.68)}" y="${r1(cy - h * 0.09)}" width="${r1((w - (bx - x) - h * 0.45) * 0.32)}" height="${r1(h * 0.18)}" rx="${r1(h * 0.09)}" fill="${bar}"/></g>`;
  };
  const dots = (x, y, gap, r, colors) => colors.map((c, i) => `<circle cx="${x + i * gap}" cy="${y}" r="${r}" fill="${c}"${stroke}/>`).join("");
  return { t, capsule, disc, ring, toggle, slider, chip, dots };
}

const svg = (name, w, h, cls, inner) =>
  `<svg class="ct-orn ${cls}" data-ornament data-ornament-name="${name}" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">${inner}</svg>`;

/** The title cluster: floating capsules, a toggle, a slider, a ring and dots in a 480 x 760 box. */
export function cluster(theme, variant = 0) {
  const { t, capsule, disc, ring, toggle, slider, chip, dots } = kit(theme);
  const [a, b, c, d, e] = t.tints;
  const inner = variant === 0
    ? capsule(70, 40, 340, 138, a, -12) + ring(400, 270, 52, t.accent2, 14) + toggle(40, 300, 250, 124, true, 0) +
      chip(150, 486, 300, 92, t.paper, 7) + disc(78, 520, 38, c) + slider(70, 662, 330, 0.62, -4) + dots(330, 736, 30, 8, [t.accent, d, e])
    : capsule(120, 60, 300, 120, b, 10) + disc(80, 110, 46, t.accent) + chip(30, 250, 330, 96, t.paper, -6) +
      ring(400, 340, 46, t.accent2, 13) + toggle(130, 420, 230, 114, true, 0) + capsule(40, 590, 220, 92, d, -8) + capsule(290, 610, 150, 92, e, 12) + dots(120, 736, 30, 8, [a, t.accent, c]);
  return svg(`cluster-${variant}`, 480, 760, "ct-cluster", inner);
}

/** A low strip for section slides: a toggle, a chip, a ring and dots, 520 x 140. */
export function strip(theme) {
  const { t, toggle, chip, ring, dots } = kit(theme);
  return svg("strip", 520, 140, "ct-strip", toggle(10, 22, 170, 86, true) + chip(210, 30, 210, 70, t.tints[0], -4) + ring(474, 64, 30, t.accent2, 11) + dots(232, 128, 22, 6, [t.accent, t.tints[2], t.tints[3]]));
}

/** A small skeleton chip with a dot, for the corner of statement cards: 260 x 84. */
export function chipMark(theme) {
  const { t, chip } = kit(theme);
  return svg("chip", 260, 84, "ct-chipmark", chip(6, 6, 246, 64, t.tints[0], 0));
}

/** The quote mark: two soft drops, 150 x 120. */
export function quoteMark(theme) {
  const t = tones(theme);
  const fill = t.accent, drop = t.outline ? t.line : t.shade;
  const one = (x, y, f) => `<circle cx="${x + 30}" cy="${y + 30}" r="30" fill="${f}"/><path d="M ${x + 2} ${y + 36} C ${x + 2} ${y + 70}, ${x + 22} ${y + 92}, ${x + 50} ${y + 100} C ${x + 34} ${y + 86}, ${x + 30} ${y + 72}, ${x + 32} ${y + 58} Z" fill="${f}"/>`;
  return svg("quote", 150, 120, "ct-qmark", one(6, 12, drop) + one(80, 12, drop) + one(6, 4, fill) + one(80, 4, fill));
}

/** A round arrow button between process cards: 72 x 72. */
export function arrowButton(theme) {
  const t = tones(theme);
  const stroke = t.outline ? ` stroke="${t.line}" stroke-width="3"` : "";
  return svg("arrow", 72, 80, "ct-arrow", `<circle cx="36" cy="44" r="32" fill="${t.outline ? t.line : t.shade}"/><circle cx="36" cy="36" r="32" fill="${t.paper}"${stroke}/><path d="M 22 36 H 48 M 38 25 L 50 36 L 38 47" fill="none" stroke="${t.accent}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
}

export const ORNAMENTS = {
  cluster: (ctx) => cluster(ctx.theme, 0),
  "cluster-b": (ctx) => cluster(ctx.theme, 1),
  strip: (ctx) => strip(ctx.theme),
  chip: (ctx) => chipMark(ctx.theme),
  quote: (ctx) => quoteMark(ctx.theme),
  arrow: (ctx) => arrowButton(ctx.theme),
};
