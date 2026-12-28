// what-changed-film: how a shared brand.json maps onto film.json. The brand's accent marks what is new, and the wall
// after the change is a pale tint of it; the paper, the type and the layout stay the skill's own.
export const BRAND_SUPPORT = "accent";
export function fromBrand(b) {
  return { palette: { accent: b.roles.accent } };
}
