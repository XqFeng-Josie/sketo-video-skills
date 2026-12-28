// brand.json (sketo.brand/1) -> this skill's own spec fields. fromBrand returns what the user could have
// typed in film.json, so the palette code still runs; the spec's own fields win.
// The brand accent becomes the palette accent: the painted rule under the header, the accent flaps,
// the second tri-vision face and the enamel header plate. The housings stay light.
export const BRAND_SUPPORT = 'accent';

export function fromBrand(b) {
  const r = b.roles;
  return r.accent ? { palette: { base: 'ivory', accent: r.accent } } : {};
}
