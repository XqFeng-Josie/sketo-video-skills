// Looks (the colour of the light and the grade) and variants (how the photos move).
// Four light looks plus custom; `dusk` is the one dark option, for night sets.

const lin = (hex) => {
  const v = hex.replace("#", "");
  return [0, 2, 4].map((k) => { const c = parseInt(v.slice(k, k + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
};

// The 丁达尔悬焦 soft-focus light, measured on the reference: a tone curve on
// sRGB codes 16->25, 48->62, 80->97, 112->125, 144->152, 176->175, 208->200, 240->220, saturation -8%,
// and a glow out of the bright areas. Ours keeps the curve's shape (lift the low end, hold down the top)
// at a gentler strength so blacks stay deep (`curve` 0-1 mixes it in), and adds the glow only in the
// highlights. Shafts come only from real light in the photo (stage.js, lightPoint).
const BASE = {
  thr: 0.42, density: 0.9, decay: 0.962, weight: 0.03, rayGain: 1.0, bloomGain: 0.55, hiThr: 0.4,
  swirl: 0.035, defocus: 0.25, lift: 0.012, white: 0.975, shoulder: 4, curve: 0.15, blackPull: 0.9, sat: 1.0, grain: 0.018, shutter: 0.5,
};
// custom numeric knobs a spec may set, with their ranges
export const KNOBS = {
  bloomGain: [0, 1.2], blackPull: [0, 1], lift: [0, 0.06], white: [0.85, 1], rayGain: [0, 3], swirl: [0, 0.12], defocus: [0, 0.6], curve: [0, 1], sat: [0.7, 1.2], grain: [0, 0.04], shutter: [0, 1],
};

export const LOOKS = {
  // warm late-afternoon light, the reference's own colour (default)
  golden: { ...BASE, light: "#FFC98A", bloom: "#FFE3C0", ground: "#F4E9D8", shadow: [0.012, 0.004, -0.008], high: [0.03, 0.01, -0.03], sat: 1.04 },
  // clean, slightly cool morning light: the same floor as the others, only the light is cooler
  pearl: { ...BASE, light: "#F1F4F6", bloom: "#EAF0F6", ground: "#EEF0EE", shadow: [-0.008, 0.0, 0.012], high: [-0.006, 0.002, 0.012], sat: 0.98, curve: 0.1 },
  // pink dusk
  rose: { ...BASE, light: "#FFB2B4", bloom: "#FFCCD2", ground: "#F3E3E0", shadow: [0.03, -0.01, 0.024], high: [0.052, -0.016, 0.014], sat: 0.98 },
  // green daylight through leaves
  sage: { ...BASE, light: "#E6F0C4", bloom: "#E6F0DC", ground: "#E9EEE4", shadow: [-0.006, 0.012, 0.008], high: [-0.014, 0.012, -0.016], sat: 0.96 },
  // the one dark option: blue hour, for night sets
  dusk: { ...BASE, light: "#B8C8FF", bloom: "#C4CEF0", ground: "#0C0E14", shadow: [-0.006, 0.004, 0.024], high: [-0.01, 0.0, 0.018], lift: 0.01, sat: 1.0, curve: 0.1 },
};

export function lookFor(name, { fade = "black", custom = null } = {}) {
  const L = { ...LOOKS[name], ...(custom || {}) };
  const ground = fade === "black" ? "#000000" : L.ground;
  return {
    ...L, name,
    groundLin: lin(ground),
    rayTint: lin(L.light),
    bloomTint: lin(L.bloom),
    shadowTint: L.shadow,
    highTint: L.high,
  };
}

// dir: unit direction of the glide for photo i (screen space, y down). Horizontal variants glide portrait
// photos vertically in a landscape frame (plan.mjs, glideDir).
export const VARIANTS = {
  glide: { dir: () => [1, 0], travel: 0.363, push: 0, arc: "steady", about: "every photo glides left to right: the reference" },
  alternate: { dir: (i) => (i % 2 ? [-1, 0] : [1, 0]), travel: 0.363, push: 0, arc: "steady", about: "neighbours glide in opposite directions, so the ghosts cross" },
  rise: { dir: () => [0, -1], travel: 0.22, push: 0, arc: "steady", about: "photos float upward" },
  push: { dir: () => [0, 0], travel: 0, push: 0.14, arc: "steady", about: "no slide: a push-in through the stack" },
  ramp: { dir: () => [1, 0], travel: 0.363, push: 0, arc: "ramp", about: "the glide, with the first and last photos slowed to whole beats" },
  echo: { dir: () => [1, 0], travel: 0.363, push: 0, arc: "steady", echo: true, about: "every photo trails one faint ghost of itself (at most 35%); capped at about 10 s" },
  flash: { dir: () => [1, 0], travel: 0.363, push: 0, arc: "steady", flash: true, about: "the glide with a burst of the photo's own light on every bar" },
};
