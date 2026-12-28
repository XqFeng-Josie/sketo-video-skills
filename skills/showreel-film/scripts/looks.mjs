// The looks. Each one is a typeface, a set of flat grounds and one mark (the small shape that runs through the whole film).
// No gradients, no glows: the work is the picture, the rest is flat color and type.
//   grounds: plain (sentences) · deep (the typed brief) · flood (the turning ring) · a…d (one per kind of work) · end
export const LOOKS = {
  signal: { about: "white, cobalt and loud flat colors; a cobalt square", font: "geist", mark: "square", accent: "#1F4BFF", paper: "#FFFFFF", ink: "#121213",
    grounds: { plain: "#FFFFFF", deep: "#0C0C0D", flood: "#1F4BFF", a: "#0A7D4D", b: "#FF4B1F", c: "#FFA3BF", d: "#9AD1FF", e: "#FFC400", end: "#F1F0EC" } },
  gallery: { about: "cool stone, indigo and celadon with a serif; a vermilion dot", font: "newsreader", mark: "dot", accent: "#E03C27", paper: "#EEF0EC", ink: "#17191B",
    grounds: { plain: "#E3E6E1", deep: "#1C2A44", flood: "#24406B", a: "#7E9A93", b: "#C6D3CF", c: "#E8C08A", d: "#B9C4D6", e: "#2F5D62", end: "#EEF0EC" } },
  billboard: { about: "screen-print mustard, red, teal and navy with tall capitals; a quarter circle", font: "anton", mark: "quarter", accent: "#D9361E", paper: "#F4F1E4", ink: "#14284A",
    grounds: { plain: "#F2B632", deep: "#14284A", flood: "#D9361E", a: "#23766F", b: "#EFA58F", c: "#CFDACB", d: "#D9361E", e: "#F2B632", end: "#E7EBDC" } },
  afterdark: { about: "bottle green, wine, plum and ink blue, dark in every scene, with wide type; a pink leaf", font: "archivo", mark: "leaf", accent: "#FF9EC4", paper: "#F3ECE2", ink: "#14181A",
    grounds: { plain: "#123F37", deep: "#1A1430", flood: "#6B1A3A", a: "#43205A", b: "#1C3C82", c: "#0F5560", d: "#123F37", e: "#8F3220", end: "#1A1430" } },
  sorbet: { about: "butter, lilac, mint and sky with a soft fat serif; a tomato dot", font: "caprasimo", mark: "dot", accent: "#EE4B35", paper: "#FFFDF6", ink: "#2B2140",
    grounds: { plain: "#FFE28C", deep: "#2B2140", flood: "#CDB8F4", a: "#BCE3C6", b: "#FFC1A6", c: "#B9DCF3", d: "#FFE28C", e: "#F7B4CF", end: "#FFFDF6" } },
  whitecube: { about: "white, black and greys so only the work has color; an orange square", font: "instrument", mark: "square", accent: "#FF5A1F", paper: "#FFFFFF", ink: "#0E0E0E",
    grounds: { plain: "#FFFFFF", deep: "#101010", flood: "#D9D9D6", a: "#EDEDEA", b: "#101010", c: "#FFFFFF", d: "#C9C9C5", e: "#F5F5F3", end: "#FFFFFF" } },
};
// file, how it is set for big words, and for small notes. em: about how wide a letter is, for breaking lines.
export const FONTS = {
  geist: { em: 0.53, file: "Geist.woff2", weight: 600, ls: -0.045, lh: 1.06, small: 500, range: "100 900" },
  newsreader: { em: 0.45, file: "Newsreader.woff2", weight: 500, ls: -0.03, lh: 1.02, small: 500, range: "200 800" },
  anton: { em: 0.42, file: "Anton.woff2", weight: 400, ls: -0.005, lh: 1.12, upper: true, small: 400, range: "400", smallFont: "geist", smallWeight: 600 },
  archivo: { em: 0.64, file: "Archivo.woff2", weight: 750, ls: -0.035, lh: 1.04, stretch: "expanded", small: 550, range: "100 900", stretchRange: "62% 125%" },
  caprasimo: { em: 0.56, file: "Caprasimo.woff2", weight: 400, ls: -0.02, lh: 1.08, small: 400, range: "400", smallFont: "geist", smallWeight: 600 },
  instrument: { em: 0.5, file: "InstrumentSans.woff2", weight: 600, ls: -0.045, lh: 1.04, small: 500, range: "400 700", stretchRange: "75% 100%" },
};
/** The mark's four corners (top left, top right, bottom right, bottom left), as a share of its size. */
export const MARKS = { square: [0, 0, 0, 0], dot: [0.5, 0.5, 0.5, 0.5], quarter: [1, 0, 0, 0], leaf: [0.5, 0, 0.5, 0] };

export const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const lin = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
export const lum = (h) => { const [r, g, b] = lin(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const lab = (h) => { const [r, g, b] = lin(h), l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.6300 * b); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]; };
/** How different two colors look (0 = the same, about 1 = black and white). */
export const apart = (a, b) => Math.hypot(...lab(a).map((v, i) => v - lab(b)[i]));
/** The better of ink and paper on a ground. */
export const inkOn = (look, bg) => (contrast(look.ink, bg) >= contrast(look.paper, bg) ? look.ink : look.paper);
/** The mark keeps its color wherever it can be seen; on its own color it turns to paper or ink. */
export const markOn = (look, bg) => (apart(look.accent, bg) >= 0.2 ? look.accent : inkOn(look, bg));

/** "signal", or { base, accent, paper, ink, mark, grounds, font } on top of one. Returns { look, errors }. */
export function resolveLook(v = "signal") {
  const own = v && typeof v === "object" ? v : {}, base = typeof v === "string" ? v : own.base ?? "signal", errors = [];
  if (!LOOKS[base]) return { errors: [`look "${base}" is not one of ${Object.keys(LOOKS).join(", ")}`] };
  const look = { ...structuredClone(LOOKS[base]), name: Object.keys(own).some((k) => k !== "base") ? `${base}, with your changes` : base }, was = look.accent;
  for (const [k, x] of Object.entries(own)) {
    if (k === "base") continue;
    if (["accent", "paper", "ink"].includes(k)) { if (!isHex(x)) errors.push(`look.${k} must be a #rrggbb color`); else look[k] = x; }
    else if (k === "mark") { if (!MARKS[x]) errors.push(`look.mark must be one of ${Object.keys(MARKS).join(", ")}`); else look.mark = x; }
    else if (k === "grounds") for (const [g, c] of Object.entries(x ?? {})) { if (!(g in look.grounds)) errors.push(`look.grounds.${g} is not a ground (use ${Object.keys(look.grounds).join(", ")})`); else if (!isHex(c)) errors.push(`look.grounds.${g} must be a #rrggbb color`); else look.grounds[g] = c; }
    else if (k === "font") { if (typeof x === "string" && FONTS[x]) look.font = x; else if (typeof x === "string" && /\.(woff2?|ttf|otf)$/i.test(x)) look.fontFile = x; else errors.push(`look.font must be one of ${Object.keys(FONTS).join(", ")}, or a .woff2, .ttf or .otf file you may use`); }
    else errors.push(`look.${k} is not a setting (use base, accent, paper, ink, mark, grounds, font)`);
  }
  if (errors.length) return { errors };
  for (const [g, c] of Object.entries(look.grounds)) if (c === was && !own.grounds?.[g]) look.grounds[g] = look.accent; // a ground that was the accent stays the accent
  for (const [g, c] of Object.entries(look.grounds)) { const r = contrast(inkOn(look, c), c); if (r < 4) errors.push(`look: type on the "${g}" ground (${c}) is hard to read (${r.toFixed(1)}:1, needs 4:1). Make the ground lighter or darker`); }
  return { look, errors };
}
