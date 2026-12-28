// brand.json (sketo.brand/1) -> this skill's own spec field. fromBrand returns what the user could have
// typed in film.json, so the palette code (light paper only, a derived cell ramp, lifted text tones)
// still runs; the spec's own fields win. The brand accent becomes the busiest cell tone and the star line.
export const BRAND_SUPPORT = "accent";

export function fromBrand(b) {
  const r = b.roles;
  const palette = { base: "moss", accent: r.accent ?? r.ink };
  if (r.ground) palette.ground = r.ground;
  if (r.ink && r.ink !== palette.accent) palette.ink = r.ink;
  return { palette };
}
