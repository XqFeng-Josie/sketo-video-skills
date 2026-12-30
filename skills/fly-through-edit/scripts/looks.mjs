// How the words look. The pictures are the user's and are never tinted. Five looks, or one of these with changes.
//   label: the small tab that names a shot · ink and paper: the two colors a big word may take, whichever reads better
export const LOOKS = {
  plain: { about: "a clear modern sans; white name tabs with square corners", font: "geist", paper: "#FFFFFF", ink: "#111112", label: { bg: "#FFFFFF", ink: "#111112", round: 0 } },
  museum: { about: "a book serif; warm white cards like the labels beside a painting", font: "newsreader", paper: "#FBF9F3", ink: "#1D1A17", label: { bg: "#FBF9F3", ink: "#1D1A17", round: 0.04 } },
  billboard: { about: "tall poster capitals; mustard tabs with navy type", font: "anton", paper: "#FFF8E6", ink: "#14284A", label: { bg: "#F2B632", ink: "#14284A", round: 0 } },
  sunday: { about: "round, easy-going letters with big o's; brick red tabs with round ends", font: "righteous", paper: "#FFF9EC", ink: "#2B2140", label: { bg: "#CF3A26", ink: "#FFFFFF", round: 0.5 } },
  marquee: { about: "wide, heavy type; bottle green tabs with pale pink type", font: "archivo", paper: "#FFFFFF", ink: "#0F2B26", label: { bg: "#123F37", ink: "#FFD3E1", round: 0.18 } },
};
export const FONTS = {
  geist: { file: "Geist.woff2", weight: 700, ls: -0.05, small: 600, range: "100 900" },
  newsreader: { file: "Newsreader.woff2", weight: 500, ls: -0.03, small: 500, range: "200 800" },
  anton: { file: "Anton.woff2", weight: 400, ls: 0, upper: true, small: 600, smallFont: "geist", range: "400" },
  righteous: { file: "Righteous.woff2", weight: 400, ls: -0.015, small: 600, smallFont: "geist", range: "400" },
  archivo: { file: "Archivo.woff2", weight: 800, ls: -0.035, stretch: "expanded", small: 600, range: "100 900", stretchRange: "62% 125%" },
};
export const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
export const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** "plain", or { base, font, paper, ink, labelColor, labelInk, labelSize }. Returns { look, errors }. */
export function resolveLook(v = "plain") {
  const own = v && typeof v === "object" ? v : {}, base = typeof v === "string" ? v : own.base ?? "plain", errors = []; if (!Object.hasOwn(LOOKS, base)) return { errors: [`look "${base}" is not one of ${Object.keys(LOOKS).join(", ")}`] }; const look = { ...structuredClone(LOOKS[base]), name: base }; look.label.size = 1;
  for (const [k, x] of Object.entries(own)) {
    if (k === "base") continue; look.name = `${base}, with your changes`;
    if (k === "font") { if (typeof x === "string" && Object.hasOwn(FONTS, x)) look.font = x; else if (typeof x === "string" && /\.(woff2?|ttf|otf)$/i.test(x)) look.fontFile = x; else errors.push(`look.font must be one of ${Object.keys(FONTS).join(", ")}, or a .woff2, .ttf or .otf file you may use`); }
    else if (k === "labelSize") { if (Number.isFinite(x) && x >= 0.7 && x <= 2) look.label.size = x; else errors.push("look.labelSize must be between 0.7 and 2; 1 is the usual size"); }
    else if (!["paper", "ink", "labelColor", "labelInk"].includes(k)) errors.push(`look.${k} is not a setting (use base, font, paper, ink, labelColor, labelInk, labelSize)`); else if (!isHex(x)) errors.push(`look.${k} must be a #rrggbb color`); else if (k === "labelColor") { look.label.bg = x; if (!own.labelInk) look.label.ink = contrast("#FFFFFF", x) > contrast("#111112", x) ? "#FFFFFF" : "#111112"; } else if (k === "labelInk") look.label.ink = x; else look[k] = x;
  }
  if (!errors.length && contrast(look.label.bg, look.label.ink) < 4) errors.push(`look: the name tabs are hard to read (${contrast(look.label.bg, look.label.ink).toFixed(1)}:1, needs 4:1). Choose a lighter or darker color`); return { look, errors };
}
