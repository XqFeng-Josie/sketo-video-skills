// Paper, desk and marks. All light. A custom palette gives the same keys; contrast is checked.
import { contrast, isHex, normHex, mixRgb } from "./sketo-lint/color.mjs";

export const PALETTES = {
  pencil: { name: "Pencil on cream", desk: "#D8D2C6", paper: "#F5F0E4", ink: "#25221D", mark: "#55534E", pen: "#2F3B52", highlight: "#E9D98A", deskTexture: "linen", creditInk: "#2A2620" },
  redpencil: { name: "Red pencil on white", desk: "#CDD0CD", paper: "#F8F6F0", ink: "#1F1E1C", mark: "#B5392C", pen: "#A8352A", highlight: "#F0C9BE", deskTexture: "felt", creditInk: "#1F1E1C" },
  paperback: { name: "Paperback & highlighter", desk: "#D4BE9C", paper: "#EFE3C8", ink: "#2B251D", mark: "#4F4A42", pen: "#3D4A5C", highlight: "#F4D64E", deskTexture: "wood", creditInk: "#2B251D" },
  lamplight: { name: "Lamplight", desk: "#DCCAB0", paper: "#F6EAD3", ink: "#2A2018", mark: "#6B3F26", pen: "#6B3F26", highlight: "#F2B595", lamp: { x: 0.35, y: 0.25 }, card: "#E6D7B6", cardInk: "#6E4A3A", stamp: "#584A80", deskTexture: "wood", creditInk: "#2A2018" },
  vermilion: { name: "Rice paper & vermilion", desk: "#D6D1C5", paper: "#F3EEE1", ink: "#1E1B18", mark: "#B23B26", pen: "#B23B26", highlight: "#EFC2B0", deskTexture: "linen", creditInk: "#1E1B18" },
};
export const DEFAULT_PALETTE = "pencil";
export const TAB_COLOURS = { pencil: ["#C2AE8A", "#A9B59E", "#B9A3A0"], redpencil: ["#D9A59A", "#B8C2C9", "#E3CF9A"], paperback: ["#E6B94F", "#9FB5A0", "#D79A7E"], lamplight: ["#D9A98F", "#B7B48C", "#C9A2A8"], vermilion: ["#C9897A", "#A9B59E", "#D9C08F"] };

const KEYS = ["paper", "desk", "ink", "mark", "highlight", "pen"];

/** A highlighter band over paper, as it lands (multiplied at about 55%). */
export function bandOver(highlight, paper) { const m = mixRgb(paper, highlight, 0.62); return m; }

/** Resolve a palette name or custom object. Returns { palette, problems[] } (problems mean exit 1). */
export function resolvePalette(p) {
  const problems = [];
  let pal;
  if (p == null) pal = { ...PALETTES[DEFAULT_PALETTE], key: DEFAULT_PALETTE };
  else if (typeof p === "string") {
    if (!PALETTES[p]) return { palette: null, problems: [`unknown palette “${p}”; use ${Object.keys(PALETTES).join(", ")} or a custom object {${KEYS.join(", ")}}`] };
    pal = { ...PALETTES[p], key: p };
  } else if (typeof p === "object") {
    const base = PALETTES[p.base] ?? PALETTES[DEFAULT_PALETTE];
    pal = { ...base, name: p.name ?? "Custom", key: "custom" };
    for (const k of [...KEYS, "creditInk", "card", "cardInk", "stamp", "cover"]) {
      if (p[k] === undefined) continue;
      if (!isHex(p[k])) problems.push(`palette.${k} “${p[k]}” is not a #rrggbb colour`); else pal[k] = normHex(p[k]);
    }
    if (p.deskTexture) pal.deskTexture = p.deskTexture;
    if (p.mark && !p.pen) pal.pen = pal.mark;
  } else problems.push("palette must be a name or an object");
  if (!problems.length) problems.push(...paletteContrast(pal));
  return { palette: pal, problems };
}

export function paletteContrast(pal) {
  const out = [], c = (a, b) => contrast(a, b);
  const need = [
    ["ink", "paper", 7, "the book's type"],
    ["ink", bandOver(pal.highlight, pal.paper), 7, "type under the highlighter"],
    ["pen", "paper", 4.5, "notes in pen"],
    ["mark", "paper", 3, "pencil marks and notes"],
    ["creditInk", "desk", 4.5, "the credit on the desk"],
  ];
  for (const [fg, bg, min, what] of need) {
    const F = pal[fg] ?? pal.ink, B = pal[bg] ?? bg;
    const r = c(F, B);
    if (r < min) out.push(`palette: ${what} (${fg} ${F} on ${pal[bg] ? bg : "the highlighted paper"} ${B}) is ${r.toFixed(2)}:1; it needs ${min}:1`);
  }
  if (c(pal.paper, "#000000") < 12) out.push(`palette: the paper ${pal.paper} is too dark; this skill keeps light paper`);
  return out;
}
