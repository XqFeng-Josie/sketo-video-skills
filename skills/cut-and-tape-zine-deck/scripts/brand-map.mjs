// brand.json support for cut-and-tape-zine-deck. The deck engine calls style.brand(b) itself; this file states
// the level for the site and gives the same mapping to anyone who wants it.
import style from "./style.mjs";

export const BRAND_SUPPORT = "full";

export function fromBrand(b) {
  return style.brand(b);
}
