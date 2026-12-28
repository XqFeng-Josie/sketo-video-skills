// Looks: how the camera behaves, the face of the closing words, and the sound under it. Palettes colour
// the closing band only; the product's own colours are never changed.
export const PALETTES = {
  signal: { ground: "#b3126e", ink: "#ffffff" }, shoal: { ground: "#b2d6e6", ink: "#10242e" }, chart: { ground: "#f3e4b2", ink: "#10242e" }, deep: { ground: "#10242e", ink: "#ffffff" },
  bottle: { ground: "#1d5a45", ink: "#f3efe6" }, marigold: { ground: "#f0a51f", ink: "#17181d" }, rose: { ground: "#e98ba2", ink: "#1b2745" }, chalk: { ground: "#eceef1", ink: "#17181d" },
};
const sans = { family: "Instrument Sans", weight: 660, line: 540, track: -0.017, stretch: "normal" };
export const LOOKS = {
  // tilt: how far the camera leans; open: the lean of the first frame; push: how much it creeps in while there is something to read
  glide: { tilt: 1, open: [15, 21, 7], push: 0.055, face: sans, bed: "pluck", about: "opens leaning over the screen and settles flat; plucked notes" },
  level: { tilt: 0, open: [0, 0, 0], push: 0.075, face: { family: "Geist", weight: 640, line: 480, track: -0.03, stretch: "normal" }, bed: "pulse", about: "no lean at all: for tables, code and small type; a dry pulse" },
  low: { tilt: 1.7, open: [22, 34, 11], push: 0.055, face: { family: "Archivo", weight: 760, line: 520, track: -0.03, stretch: "expanded" }, bed: "drive", about: "flies in low over the screen; a stronger beat and wide type" },
  drift: { tilt: 0.7, open: [-9, 13, -4], push: 0.045, pace: 1.25, face: { family: "Newsreader", weight: 520, line: 420, track: -0.02, stretch: "normal" }, bed: "still", about: "slower and longer on each screen; soft held chords and a serif name" },
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lum = (h) => { const [r, g, b] = rgb(h).map((v) => lin(v / 255)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hex = (c) => "#" + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("");
const inkFor = (g, dark = "#14181d") => (contrast(g, "#ffffff") >= 4.5 ? "#ffffff" : contrast(g, dark) >= 4.5 ? dark : contrast(g, "#ffffff") > contrast(g, "#000000") ? "#ffffff" : "#000000");

/** The strongest flat colour the product itself uses: saturated, and used in more than a speck. */
export function productColour(pics) {
  const n = new Map();
  for (const im of pics) for (let i = 0; i + 2 < im.d.length; i += 12) { const r = im.d[i], g = im.d[i + 1], b = im.d[i + 2], hi = Math.max(r, g, b), lo = Math.min(r, g, b); if (hi - lo < 70 || hi < 70 || r !== im.d[i + 3] || g !== im.d[i + 4] || b !== im.d[i + 5]) continue;   // flat colour only: buttons and marks, not photos
     const k = `${r >> 5}.${g >> 5}.${b >> 5}`, v = n.get(k) ?? [0, 0, 0, 0]; v[0]++; v[1] += r; v[2] += g; v[3] += b; n.set(k, v); }
  const total = pics.reduce((s, im) => s + im.d.length / 12, 0), best = [...n.values()].filter((v) => v[0] > total * 0.0006).map((v) => { const c = [v[1] / v[0], v[2] / v[0], v[3] / v[0]], s = Math.max(...c) - Math.min(...c); return { c, w: Math.min(v[0] / total, 0.05) ** 0.35 * s }; }).sort((a, b) => b.w - a.w)[0];
  return best ? hex(best.c) : null;
}
/** The band's two colours: a palette name, "product", or {ground, ink}. */
export function bandColours(palette, pics) {
  if (palette && typeof palette === "object") return { name: "custom", ground: palette.ground, ink: palette.ink ?? inkFor(palette.ground) };
  if (palette && palette !== "product") return { name: palette, ...PALETTES[palette] };
  const g = productColour(pics); return g ? { name: "product", ground: g, ink: inkFor(g) } : { name: "deep", ...PALETTES.deep };
}
