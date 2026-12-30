// brand.json → the film's palette. The brand's ground becomes the paper (kept light), its ink the type,
// its accent the pencil and pen, a pale mix of the accent the highlighter. fromBrand returns what the
// user could have typed as a custom palette, so the palette's own contrast checks still run.
import { textTone } from "./brand.mjs";
import { mixOk, contrast } from "./sketo-lint/color.mjs";

export const BRAND_SUPPORT = "accent";

export function fromBrand(b) {
  const r = b.roles;
  const paper = r.ground;
  const ink = textTone(b, r.ink, paper, { min: 7, name: "ink", use: "the book's type", groundName: "ground" });
  const mark = textTone(b, r.accent, paper, { min: 3, name: "accent", use: "pencil marks", groundName: "ground" });
  const pen = textTone(b, r.accent, paper, { min: 4.5, name: "accent", use: "notes in pen", groundName: "ground" });
  let highlight = mixOk(r.accent2 ?? r.accent, "#FFFFFF", 0.6);
  for (let i = 0; i < 6 && contrast(ink, mixOk(paper, highlight, 0.62)) < 7; i++) highlight = mixOk(highlight, "#FFFFFF", 0.4);
  const desk = mixOk(paper, ink, 0.14);
  return { palette: { base: "pencil", name: b.name ?? "Brand", paper, ink, mark, pen, highlight, desk, creditInk: ink } };
}
