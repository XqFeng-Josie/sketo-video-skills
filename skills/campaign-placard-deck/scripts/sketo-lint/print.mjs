// sketo-shared lint 1.1.2 sha256:ae2ee1aeb6d4808637fd0a4fc85195773dc97e1380650434ab96f6163af15cf3: copied from skills/_shared; edit there and re-sync
// Print-compliance layer: STUB. The spec schedules it for step 10 (with book-cover-wrap,
// product-label-sheet, printable-calendar and season-sports-pack), after the platform calibration.
// This file fixes the names and the result shape so skills and tests can be written against them.
//
// Planned checks (spec section 4), each returning lint results { id, status, value, limit, where, message, fix }:
//   P1 bleed       art reaches the bleed edge; edge pixels sampled; a plain paper edge only if declared
//   P2 live area   all text and logos inside the safe margin
//   P3 resolution  placed images at an effective 300 DPI or more (240-299 warns)
//   P4 type        at least 7 pt; hairlines at least 0.25 pt
//   P5 colour      RGB colours outside an approximate coated-CMYK gamut (a precomputed OKLCH lightness x hue
//                  -> max-chroma table, about 10 KB, built offline) listed with dE and the nearest safe colour;
//                  rich-black and four-colour small-text notes; files stay RGB, never converted (no Ghostscript)
//   P6 PDF         TrimBox/BleedBox set and fonts embedded; a font with embed: false is never embedded
// Profiles live in print.json (trim, bleed, safe margin, min DPI, colour note, file rules, source URL and
// date checked). Amazon A+ and Etsy figures must be re-verified before they are used.

export const PRINT_CHECKS = {
  P1: "Bleed", P2: "Live area", P3: "Resolution", P4: "Type and hairlines", P5: "Colour gamut", P6: "PDF boxes and fonts",
};

/** Not implemented yet: every print check reports "skip" so a skill can already call it. */
export function checkPrint({ where = "print" } = {}) {
  return Object.keys(PRINT_CHECKS).map((id) => ({ id, status: "skip", where, note: "the print layer is scheduled for step 10 of the platform plan" }));
}
