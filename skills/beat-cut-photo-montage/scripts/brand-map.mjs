// brand.json -> montage.json fields. fromBrand returns what the user could have typed in the spec, so the
// skill's own checks still run: a 5-role palette, a brand font file, a logo path.
import { fontFor, logoFor, textTone } from "./brand.mjs";
import { mixOk } from "./sketo-lint/color.mjs";

export const BRAND_SUPPORT = "full";

export function fromBrand(b) {
  const r = b.roles;
  const ink = textTone(b, r.ink, r.ground, { min: 4.5, name: "ink", use: "the words", groundName: "ground" });
  const font = fontFor(b, "display");
  const logo = logoFor(b, {});
  return {
    palette: {
      ground: r.ground,
      ink,
      shade: mixOk(ink, r.ground, 0.7),
      mid: r.accent2 ?? mixOk(r.accent, r.ground, 0.5),
      accent: r.accent,
    },
    ...(font?.file ? { font: { family: font.family, file: font.file } } : {}),
    ...(logo ? { logo: logo.file } : {}),
  };
}
