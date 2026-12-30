// The four visual styles, the bundled fonts and which font each text role is set in.
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const LAYOUTS = ["full", "line", "porthole", "word", "split"];
export const LAYOUT_SLOTS = ["title", "body", "flash", "end"];

const FONT_DIR = resolve(import.meta.dirname, "../assets/fonts");

// family name -> file in assets/fonts
export const FONTS = {
  "Instrument Serif": "InstrumentSerif.woff2",
  Fraunces: "Fraunces.woff2",
  "Fraunces Italic": "Fraunces-Italic.woff2", // the italic face of Fraunces (same CSS family, font-style italic)
  Newsreader: "Newsreader.woff2",
  "EB Garamond": "EBGaramond.woff2",
  Archivo: "Archivo.woff2",
  "Inter Tight": "InterTight.woff2",
  Geist: "Geist.woff2",
};

// `word`: the face of a title cut out of the picture (the knockout), at the family's heaviest weight
// (every variable face here goes to 900), so the picture shows through wide strokes.
// Archivo has a wdth axis (62-125): poster sets it at 75 (condensed). Fraunces italics are a separate file, loaded as Fraunces italic.
export const STYLES = {
  editorial: {
    display: { family: "Instrument Serif", file: FONTS["Instrument Serif"], weight: 400, stretch: 100, case: "as-is", italicAnchor: false },
    word: { family: "Fraunces", file: FONTS.Fraunces, weight: 900, stretch: 100 },
    caption: { family: "Inter Tight", file: FONTS["Inter Tight"], weight: 500, smallCaps: true },
    align: "center", plate: "underline", rise: 0.02,
    layouts: { title: "word", body: "full", flash: "full", end: "line" },
  },
  poster: {
    display: { family: "Archivo", file: FONTS.Archivo, weight: 800, stretch: 75, case: "upper", italicAnchor: false },
    word: { family: "Archivo", file: FONTS.Archivo, weight: 900, stretch: 75 },
    caption: { family: "Archivo", file: FONTS.Archivo, weight: 400 },
    align: "left", plate: "bar", rise: 0,
    layouts: { title: "word", body: "split", flash: "full", end: "full" },
  },
  minimal: {
    display: { family: "Geist", file: FONTS.Geist, weight: 300, stretch: 100, case: "as-is", italicAnchor: false },
    word: { family: "Geist", file: FONTS.Geist, weight: 900, stretch: 100 },
    caption: { family: "Geist", file: FONTS.Geist, weight: 400 },
    align: "left", plate: "none", rise: 0,
    layouts: { title: "full", body: "full", flash: "full", end: "full" },
  },
  warm: {
    display: { family: "Fraunces", file: FONTS.Fraunces, weight: 400, stretch: 100, case: "as-is", italicAnchor: true, italicFile: FONTS["Fraunces Italic"] },
    word: { family: "Fraunces", file: FONTS.Fraunces, weight: 900, stretch: 100 },
    caption: { family: "Inter Tight", file: FONTS["Inter Tight"], weight: 500 },
    align: "center", plate: "label", rise: 0.02,
    layouts: { title: "word", body: "full", flash: "full", end: "porthole" }, // porthole only on the end: a porthole body left the frame empty
  },
};

const bundled = (family) => ({ family, file: FONTS[family], url: pathToFileURL(resolve(FONT_DIR, FONTS[family])).href });
const DISPLAY_STRETCH = 100;

/**
 * The faces a film is set in. A hand-typed `font` (a bundled name or {family, file}) or a brand font replaces `display` only.
 * style: a name in STYLES or a style object. dir: the folder a font file path is relative to.
 * Throws a plain Error when a font file is missing; the caller turns it into an input error.
 */
export function fontsOf(spec, style, dir = ".") {
  const st = typeof style === "string" ? STYLES[style] : style;
  const caption = bundled(st.caption.family);
  const f = spec.font;
  if (f && typeof f === "object") {
    const file = resolve(dir, f.file);
    if (!existsSync(file)) throw new Error(`font file ${f.file} not found (font ${f.family}). Check the path or drop "font".`);
    return { display: { family: `Brand ${f.family.replace(/["\\]/g, "")}`, file, url: pathToFileURL(file).href, brand: true, stretch: DISPLAY_STRETCH }, caption };
  }
  // The style's width applies only to its own face; a hand-picked bundled font stays at normal width.
  return { display: { ...bundled(f ?? st.display.family), stretch: f ? DISPLAY_STRETCH : st.display.stretch }, caption };
}
