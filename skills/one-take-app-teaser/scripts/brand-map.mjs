// one-take-app-teaser: how a shared brand.json maps onto teaser.json. The accent colours the closing band
// and its display face sets the closing words.
export const BRAND_SUPPORT = "accent";
export function fromBrand(b) {
  return { palette: { ground: b.roles.accent, ...(b.roles.onAccent ? { ink: b.roles.onAccent } : {}) } };
}
