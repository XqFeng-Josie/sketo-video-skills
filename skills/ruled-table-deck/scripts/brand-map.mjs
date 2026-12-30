// brand.json support for ruled-table-deck (skills/_shared/README.md, "brand"). The deck engine calls the
// style's brand() hook itself; this file states the level for skills:check and gives the same mapping:
// ground, ink (lifted to 7:1 when needed), accent, accent2, a muted tone and a paper, plus every brand font
// slot that has a file the licence lets the deck embed.
import { brand } from "./style.mjs";

export const BRAND_SUPPORT = "full";

/** What the user could have typed in deck.json: style.palette with every colour. */
export function fromBrand(b) {
  return { palette: brand(b).palette };
}
