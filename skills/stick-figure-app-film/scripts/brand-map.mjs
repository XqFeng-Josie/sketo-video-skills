// stick-figure-app-film: how a shared brand.json maps onto film.json. Only his clothes take the brand's accent; the page keeps its own
// colours and the name keeps the page's own type.
export const BRAND_SUPPORT = "accent";
export function fromBrand(b) { return { colour: b.roles.accent }; }
