// Caption palettes: flat printed colour, no gradients. Each caption has a warm "paper" rim and a dark
// "ink" line, so legibility over footage never depends on the fill. a = main fill, b = second fill
// (badges, bursts' text, episode chip), c = third (tickets, stickers), rayA/rayB = sunburst freeze,
// ground = letterbox bands. Pure module, also inlined into the stage page.

export const PALETTES = {
  "cream-soda": { name: "奶油汽水 Cream soda", ink: "#2B211B", paper: "#FFF8EA", a: "#F4C34A", b: "#E5603F", c: "#8CC7B0", rayA: "#F6D58A", rayB: "#F2B9A0", ground: "#F3EAD8" },
  "tomato-press": { name: "番茄报纸 Tomato press", ink: "#1F1B17", paper: "#F6F1E7", a: "#E2492F", b: "#2E4E9A", c: "#F1D9A0", rayA: "#EFC9B8", rayB: "#F5E7CC", ground: "#EEE7DB" },
  "mint-soda": { name: "薄荷苏打 Mint soda", ink: "#182A3A", paper: "#F7FBF6", a: "#93D6BA", b: "#3B6CCF", c: "#F5CB62", rayA: "#BFE6D3", rayB: "#E9F1C9", ground: "#E5F0EA" },
  "peach-oolong": { name: "蜜桃乌龙 Peach oolong", ink: "#3A1D2C", paper: "#FFF6F0", a: "#F5A68C", b: "#8D3C6E", c: "#F6D67C", rayA: "#F7C7B4", rayB: "#F3DDB7", ground: "#F6E7DF" },
  "matcha-latte": { name: "抹茶拿铁 Matcha latte", ink: "#262E1F", paper: "#FBF8EE", a: "#AFC685", b: "#C4663B", c: "#EAD9A2", rayA: "#D7E0BC", rayB: "#EFE2BE", ground: "#ECEEDF" },
  // Opt-in, louder: the saturated primaries of TV variety packages, still flat (no gradients, no glow).
  classic: { name: "原色综艺 Classic (loud, opt-in)", ink: "#1A1430", paper: "#FFFFFF", a: "#FFD400", b: "#FF3D7F", c: "#22C7F0", rayA: "#FFE45C", rayB: "#FF8DB4", ground: "#FFF3B0", loud: true },
};
export const PALETTE_IDS = Object.keys(PALETTES);
export const MAIN_PALETTES = PALETTE_IDS.filter((id) => !PALETTES[id].loud);
const KEYS = ["ink", "paper", "a", "b", "c", "rayA", "rayB", "ground"];

// ---------- colour maths ----------
export function parseHex(h) {
  const m = /^#([0-9a-f]{6})$/i.exec(String(h).trim());
  return m ? [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)) : null;
}
export const isHex = (h) => parseHex(h) !== null;
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("").toUpperCase();
export function mix(a, b, k) { const p = parseHex(a), q = parseHex(b); return toHex(p.map((v, i) => v + (q[i] - v) * k)); }
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export function luminance(h) { const [r, g, b] = parseHex(h); return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b); }
export function contrast(a, b) { const la = luminance(a), lb = luminance(b); return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05); }
/** CIE L* (0-100) from relative luminance; used to compare caption rims with footage. */
export const lstar = (Y) => (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y);

/** Custom palette from one brand colour (and optionally a second): fills from the brand, warm neutrals. */
export function customPalette({ brand, second } = {}) {
  const ink = mix(brand, "#000000", 0.82), paper = mix(brand, "#FFFDF6", 0.94);
  return { name: "自定义 Custom", ink, paper, a: brand, b: second ?? mix(brand, "#1B1B1B", 0.45), c: mix(brand, "#F6E3B0", 0.7), rayA: mix(brand, "#FFFFFF", 0.62), rayB: mix(brand, "#FFF4DC", 0.85), ground: mix(brand, "#F4EEE4", 0.88) };
}

/** Resolve a spec's palette (id, {brand, second} or a full object). Returns { palette, errors }. */
export function resolvePalette(p) {
  if (p === undefined || p === null) return { palette: PALETTES["cream-soda"], errors: [] };
  if (typeof p === "string") return PALETTES[p] ? { palette: PALETTES[p], errors: [] } : { palette: null, errors: [`palette "${p}" is not one of: ${PALETTE_IDS.join(", ")} (or {"brand": "#RRGGBB"})`] };
  if (typeof p === "object" && p.brand) {
    const errs = [p.brand, p.second].filter((c) => c !== undefined && !isHex(c)).map((c) => `palette colour ${JSON.stringify(c)} must be #RRGGBB`);
    return errs.length ? { palette: null, errors: errs } : { palette: customPalette(p), errors: [] };
  }
  if (typeof p === "object") {
    const errs = KEYS.filter((k) => !isHex(p[k])).map((k) => `palette.${k} must be #RRGGBB`);
    return errs.length ? { palette: null, errors: errs } : { palette: { name: "自定义 Custom", ...p }, errors: [] };
  }
  return { palette: null, errors: ["palette must be a preset id, {\"brand\": \"#RRGGBB\"} or a full colour object"] };
}

/** Palette-level checks: the paper rim and the ink line must separate, fills must read against ink. */
export function paletteProblems(P) {
  const out = [];
  if (contrast(P.paper, P.ink) < 7) out.push(`paper ${P.paper} and ink ${P.ink} are too close (${contrast(P.paper, P.ink).toFixed(1)}:1, need 7:1): the outline would blur`);
  for (const k of ["a", "b", "c"]) if (contrast(P[k], P.ink) < 2.2 && contrast(P[k], P.paper) < 2.2) out.push(`fill ${k} ${P[k]} is too close to both ink and paper`);
  return out;
}
