// The looks: what the sheet is printed like, what it lies on, how the light falls, what the cords and pins are made of.
import { existsSync } from "node:fs";
import { extname, resolve } from "node:path";
import { contrast, deltaEok, isHex } from "./sketo-lint/color.mjs";
import { FACES } from "./fonts.mjs";

const bumpy = { scale: 9, strength: 0.25, distance: 0.01 };
export const LOOKS = {
  winter: {
    says: "snow white and blue shade on a slate table, low winter sun, an old-style serif", tune: "snow", layouts: ["below", "side", "side-right"],
    type: { title: "instrument", text: "instrument", map: "sans", water: "instrument", flag: "instrument", size: 1.1, italic: true },
    print: { land: [[0, "#a8c5cd"], [0.14, "#bad0d7"], [0.32, "#cad7dd"], [0.44, "#d1dbe0"], [0.7, "#d7dde1"], [1, "#dadfe2"]], sea: [[0, "#c3d8e3"], [1, "#7fa6bd"]], wave: "#6f94aa", shore: "#4e7086", ink: "#4f7a97", inkHigh: "#5f93bb", thinInk: 0.5, boldInk: 0.85, shade: 0.35, rock: "#7d8186", steep: 0.85, rockFrom: 0.35, rockInk: 0.75, wood: "#7f9d95", woodInk: 0.4, lake: "#a9cbdf", river: "#5f94b5", road: "#ffffff", roadEdge: "#7b8a92", trail: "#5f6d74", lift: "#3b4a53", name: "#22303a", waterName: "#2f6a8c", halo: "#eef3f3" },
    sheet: "#f5f3ec", ink: "#22303a", accent: "#c2352b", quiet: "#6d7d85", frame: "#4a5d68",
    table: { color: "#53798f", rough: 0.9, spec: 0.2, bump: bumpy, vary: { scale: 3, amount: 0.05 } },
    sun: { from: [-6, -0.9, 3.7], color: "#fff1e0", energy: 2.7, angle: 0.012 }, sky: { color: "#bccde2", strength: 0.77 },
    cords: ["#c2352b", "#2a62b8", "#2f7a4b", "#e08a1e", "#7a4a9e", "#1f2328"], pins: ["#c8402e", "#2f6db5", "#e2a11f", "#3c8a5d", "#8a4f9c", "#ef7d4e", "#2b3942", "#5fb0c4"], levels: { novice: 2, easy: 2, intermediate: 1, advanced: 5, expert: 5 },
    flag: { paper: "#fbfaf5", ink: "#22303a", small: "#5c6b73" }, slip: { paper: "#c2352b", ink: "#fdf8ef" },
  },
  atlas: {
    says: "a school atlas: green lowland, yellow hills, brown and white heights, blue sea, on pale green school linoleum", tune: "trail", layouts: ["top", "inside"],
    type: { title: "garamond", weight: 600, text: "garamond", map: "garamond", water: "garamond", flag: "garamond", flagWeight: 600, size: 1.0, italic: true },
    print: { land: [[0, "#8dbb83"], [0.08, "#a9ca8b"], [0.22, "#d9dc98"], [0.38, "#f0d88d"], [0.55, "#dfae68"], [0.74, "#bd8152"], [0.88, "#a87457"], [0.95, "#e9ddd2"], [1, "#fbf8f4"]], sea: [[0, "#b9dcea"], [0.25, "#93c6df"], [1, "#5b9cc6"]], wave: "#f4fafc", waveInk: 0.75, waves: 16, shore: "#2f6b93", ink: "#7a4d2c", inkHigh: "#6b4330", thinInk: 0.3, boldInk: 0.6, shade: 0.3, lake: "#7fb9d8", river: "#3f86b4", riverWide: 1.1, road: "#87796a", roadWide: 0.3, trail: "#7a4d2c", lift: "#4a3a30", name: "#2a211b", waterName: "#1f5f8c", halo: "#f7f1dc" },
    sheet: "#f7f4ea", ink: "#2a211b", accent: "#1f5f8c", quiet: "#7a6f62", frame: "#2a211b",
    table: { color: "#97b09d", rough: 0.55, spec: 0.35, coat: 0.08, coatRough: 0.4, bump: { scale: 6, strength: 0.12, distance: 0.01 }, vary: { scale: 4, amount: 0.07 } },
    sun: { from: [-4.6, -1.6, 3.6], color: "#fff3df", energy: 3.0, angle: 0.02 }, sky: { color: "#dfe3e6", strength: 0.54 },
    cords: ["#c8231f", "#1b4f8a", "#f4efe2", "#2a211b", "#e59a1c", "#2f7a4b"], pins: ["#c8231f", "#1b5a96", "#f0b429", "#2f7a4b", "#7a3f7d", "#e8743b", "#2a211b", "#58a7b8"], levels: { novice: 5, easy: 5, intermediate: 1, advanced: 3, expert: 3 },
    flag: { paper: "#fdfbf3", ink: "#2a211b", small: "#6f6153" }, slip: { paper: "#1f5f8c", ink: "#fbf8ee" },
  },
  plaster: {
    says: "a white plaster block with cobalt lines on a pale grey bench, clear light from the right, a plain grotesque", tune: "felt", layouts: ["side", "side-right", "below"], edge: 0, tall: 1.05,
    type: { title: "geist", weight: 500, text: "geist", map: "geist", water: "geist", flag: "geist", flagWeight: 500, size: 0.82, track: -0.035, italic: false },
    print: { land: [[0, "#e9e8e4"], [1, "#eeedea"]], sea: [[0, "#cfdaf2"], [1, "#9db4e6"]], wave: "#2747b5", waveInk: 0.35, waves: 9, shore: "#2747b5", ink: "#2747b5", thinInk: 0.3, boldInk: 0.72, thin: 0.4, bold: 0.8, lake: "#b9c9ee", river: "#4c6bd0", road: "#c9c8c3", trail: "#8f97b5", lift: "#2747b5", name: "#1d2f7a", waterName: "#2747b5", halo: "#f4f3f0" },
    sheet: "#f6f5f2", ink: "#1b2c78", accent: "#1f3fc4", quiet: "#6c749a", frame: "#1f3fc4",
    table: { color: "#c4c6c9", rough: 0.85, spec: 0.2, bump: bumpy, vary: { scale: 2, amount: 0.03 } },
    sun: { from: [5.8, -1.2, 2.9], color: "#fff8ee", energy: 2.65, angle: 0.015 }, sky: { color: "#dbe3f0", strength: 0.62 },
    cords: ["#1f3fc4", "#f0b400", "#e4572e", "#12a08a", "#8f97b5", "#1b2c78"], pins: ["#1f3fc4", "#f0b400", "#e4572e", "#12a08a", "#7d5bd0", "#1b2c78", "#f08fb0", "#5fa8e0"], levels: { novice: 3, easy: 3, intermediate: 0, advanced: 5, expert: 5 },
    flag: { paper: "#fdfdfb", ink: "#1b2c78", small: "#5d668f" }, slip: { paper: "#1f3fc4", ink: "#ffffff" },
  },
  chart: {
    says: "a sea chart: buff land, pale blue shallows, white deep water, magenta marks, on a navy cloth", tune: "waltz", layouts: ["inside", "top"],
    type: { title: "bodoni", weight: 500, text: "bodoni", map: "newsreader", water: "newsreader", flag: "newsreader", flagWeight: 560, size: 0.92, track: -0.01, italic: true },
    print: { land: [[0, "#f0dca6"], [0.5, "#ead094"], [1, "#e0bf7d"]], sea: [[0, "#a4d2e4"], [0.16, "#c3e2ec"], [0.4, "#e3f0f2"], [1, "#f6f7f2"]], shelf: 0.2, wave: "#5aa0be", waveInk: 0.42, waves: 7, shore: "#3b3a34", ink: "#a3814a", thinInk: 0.45, boldInk: 0.75, shade: 0.35, lake: "#a4d2e4", river: "#5aa0be", road: "#a3814a", trail: "#8a7347", lift: "#5b5444", name: "#2b2a28", waterName: "#2d6f8f", halo: "#f7ecc9" },
    sheet: "#f7f6ef", ink: "#26282c", accent: "#b3176f", quiet: "#6f7076", frame: "#26282c",
    table: { color: "#2b4c6b", rough: 0.95, spec: 0.1, sheen: 0.12, sheenRough: 0.5, bump: { scale: 160, strength: 0.4, distance: 0.01 }, vary: { scale: 5, amount: 0.06 } },
    sun: { from: [4.6, -1.8, 3.4], color: "#fff4e4", energy: 2.9, angle: 0.02 }, sky: { color: "#cfdbe8", strength: 0.54 },
    cords: ["#b3176f", "#17568a", "#26282c", "#d9801f", "#2c7d5b", "#7f3fa0"], pins: ["#b3176f", "#17568a", "#e0a020", "#2c7d5b", "#26282c", "#e2603a", "#7f3fa0", "#5fb0c4"], levels: { novice: 4, easy: 4, intermediate: 1, advanced: 2, expert: 2 },
    flag: { paper: "#fdfcf6", ink: "#26282c", small: "#6b6c70" }, slip: { paper: "#b3176f", ink: "#fff9f2" },
  },
  desert: {
    says: "sand, ochre and red rock in a low evening sun, turquoise cords, a soft fat serif, on a sky blue table", tune: "trail", layouts: ["side", "side-right"],
    type: { title: "caprasimo", text: "caprasimo", map: "bricolage", water: "bricolage", flag: "bricolage", flagWeight: 600, size: 0.86, track: -0.01, italic: false },
    print: { land: [[0, "#f1d6a2"], [0.18, "#ecc184"], [0.34, "#dd9a5f"], [0.42, "#e8b57c"], [0.56, "#cd7448"], [0.66, "#dd9264"], [0.8, "#b3523a"], [1, "#d98c66"]], sea: [[0, "#8fc7c4"], [1, "#3f8f96"]], wave: "#2b7a80", shore: "#1f5c62", ink: "#8b4a2c", inkHigh: "#7a3324", thinInk: 0.32, boldInk: 0.62, shade: 0.3, lake: "#7cc0bf", river: "#3f9298", road: "#fbeed2", roadEdge: "#a9683f", trail: "#7a3f28", lift: "#4b2a22", name: "#3b1f1a", waterName: "#1f6f75", halo: "#f7e0b8" },
    edge: 0,
    sheet: "#f8e9cb", ink: "#3f1f24", accent: "#0d6e76", quiet: "#8c6554", frame: "#8b4a2c",
    table: { color: "#a3bccb", rough: 0.9, spec: 0.2, bump: bumpy, vary: { scale: 3, amount: 0.07 } },
    sun: { from: [6, -1.8, 3.4], color: "#ffe2bd", energy: 3.9, angle: 0.012 }, sky: { color: "#c9bfd6", strength: 0.58 },
    cords: ["#0f8b95", "#f9f0dc", "#3f1f24", "#f0b429", "#c4321f", "#3f6f3a"], pins: ["#0f8b95", "#f0b429", "#c4321f", "#f6efdf", "#3f6f3a", "#3f1f24", "#e58ba0", "#3a5fa8"], levels: { novice: 5, easy: 5, intermediate: 0, advanced: 2, expert: 2 },
    flag: { paper: "#fdf5e2", ink: "#3f1f24", small: "#86604f" }, slip: { paper: "#0d6e76", ink: "#fdf3dc" },
  },
  evening: {
    says: "a map after dark: deep blue slopes, moonlit snow, thin gold lines and lamps where people are", tune: "felt", layouts: ["below"], lamps: true,
    type: { title: "newsreader", weight: 400, text: "newsreader", map: "newsreader", water: "newsreader", flag: "newsreader", flagWeight: 520, size: 1.0, track: -0.02, italic: true },
    print: { land: [[0, "#2c5a72"], [0.2, "#34687f"], [0.42, "#4d8296"], [0.6, "#86adb9"], [0.75, "#c3d6da"], [1, "#eef3f3"]], sea: [[0, "#22485f"], [1, "#142f45"]], wave: "#7fb0c2", waveInk: 0.4, shore: "#d9b978", ink: "#e2c27f", inkHigh: "#54788c", thinInk: 0.3, boldInk: 0.6, inkAt: 0.5, shade: 0.25, wood: "#1f4a5c", woodInk: 0.4, lake: "#1b3f57", river: "#6fa9bf", road: "#e2c27f", trail: "#d9c79a", lift: "#f1e4c0", name: "#f4ead0", waterName: "#a9d3e0" },
    sheet: "#1f4359", ink: "#f6ecd4", accent: "#f5bd55", quiet: "#a9bcc2", frame: "#e2c27f",
    table: { color: "#1b2540", rough: 0.75, spec: 0.3, bump: bumpy, vary: { scale: 3, amount: 0.08 } },
    sun: { from: [-4.8, -1.4, 3.7], color: "#dbe4f6", energy: 3.0, angle: 0.02 }, sky: { color: "#8c9dbb", strength: 0.6 },
    cords: ["#f5bd55", "#f4ead0", "#ef7f5a", "#8fd0d8", "#d98fc0", "#9fd08a"], pins: ["#ffb84a", "#ff8a5c", "#ffe08a", "#8fe0e0", "#ffa3c0", "#c6f08a", "#ffd0a0", "#a9c8ff"], levels: { novice: 5, easy: 5, intermediate: 3, advanced: 1, expert: 1 },
    flag: { paper: "#fbf1d9", ink: "#1d3142", small: "#5f6d74" }, slip: { paper: "#f5bd55", ink: "#22303f" },
  },
  layers: {
    says: "stacked colored card, one sheet for every step of height, deep teal to butter, on a lilac table", tune: "spring", layouts: ["inside", "below"], form: "layers", edge: 0,
    type: { title: "bricolage", weight: 700, text: "bricolage", map: "bricolage", water: "bricolage", flag: "bricolage", flagWeight: 600, size: 0.9, track: -0.03, italic: false },
    print: { land: [[0, "#1f7f78"], [0.25, "#4fa583"], [0.5, "#a9c97f"], [0.75, "#f0d77c"], [1, "#fdf4d8"]], sea: [[0, "#9fd0d6"], [1, "#8ac2cb"]], ink: "#0f3d48", thinInk: 0, boldInk: 0, lake: "#9fd0d6", river: "#1c7285", road: "#0f3d48", trail: "#0f3d48", lift: "#0f3d48", name: "#0f3d48", waterName: "#1c6474" },
    sheet: "#faf9f3", ink: "#0f3d48", accent: "#d2452f", quiet: "#5f7f80", frame: "#0f3d48",
    table: { color: "#b9afd6", rough: 0.92, spec: 0.15, bump: bumpy, vary: { scale: 3, amount: 0.04 } },
    sun: { from: [-4.4, -1.9, 4.0], color: "#fff5e6", energy: 2.65, angle: 0.02 }, sky: { color: "#e6e6ea", strength: 0.51 },
    cords: ["#d2452f", "#0f3d48", "#f0a020", "#7a3fa0", "#fbf6e6", "#2f6fc0"], pins: ["#d2452f", "#0f3d48", "#f0a020", "#7a3fa0", "#fbf6e6", "#2f6fc0", "#e874a0", "#3f8f5f"], levels: { novice: 4, easy: 4, intermediate: 5, advanced: 1, expert: 1 },
    flag: { paper: "#fffdf4", ink: "#0f3d48", small: "#527072" }, slip: { paper: "#d2452f", ink: "#fffaf0" },
  },
  field: {
    says: "a walker's map: white paper, fresh green valleys, brown contour lines, yellow roads, on pale oak", tune: "trail", layouts: ["side", "side-right", "below"],
    type: { title: "archivo", weight: 640, text: "archivo", map: "figtree", water: "figtree", flag: "archivo", flagWeight: 600, size: 0.8, track: -0.035, italic: false },
    print: { land: [[0, "#cfe2b4"], [0.2, "#dfeac6"], [0.45, "#eaebd9"], [0.75, "#e4e4dc"], [1, "#e2e5e4"]], sea: [[0, "#c5e4f0"], [1, "#a4d1e6"]], wave: "#5aa7c9", waveInk: 0.45, waves: 6, shore: "#2f86ad", ink: "#b8662d", inkHigh: "#a35a33", thinInk: 0.5, boldInk: 0.85, shade: 0.28, rock: "#b3a99c", rockInk: 0.28, steep: 1, wood: "#a9cf93", woodInk: 0.6, lake: "#a4d1e6", river: "#3f97c0", road: "#ffd24a", roadEdge: "#8a7a4a", trail: "#2f7a3f", lift: "#4a4a4a", name: "#23281f", waterName: "#1f7199", halo: "#fbfbf2" },
    sheet: "#fcfbf5", ink: "#23281f", accent: "#d4006a", quiet: "#73786c", frame: "#23281f",
    table: { color: "#c9a173", wood: ["#d8b487", "#b98c5c", "#8f6640"], rough: 0.6, spec: 0.3, bump: { scale: 40, strength: 0.06, distance: 0.01 } },
    sun: { from: [-5.2, -1.6, 3.6], color: "#fff0d8", energy: 2.1, angle: 0.016 }, sky: { color: "#cbdcf2", strength: 0.7 },
    cords: ["#d4006a", "#0a6fb5", "#f08a00", "#5a2f8f", "#23281f", "#1f8a4c"], pins: ["#d4006a", "#0a6fb5", "#f08a00", "#1f8a4c", "#5a2f8f", "#23281f", "#e8c400", "#3fb0b0"], levels: { novice: 5, easy: 5, intermediate: 1, advanced: 4, expert: 4 },
    flag: { paper: "#fffefa", ink: "#23281f", small: "#666c5e" }, slip: { paper: "#d4006a", ink: "#ffffff" },
  },
};

const CUSTOM = ["base", "paper", "ink", "accent", "table", "land", "sea", "cords", "font"];
/** A look by name, or { base, … } with someone's own colors and typeface. Everything that has to be read is checked. */
export function resolveLook(v, dir = ".") {
  const errors = [], o = typeof v === "string" ? { base: v } : v ?? {}, base = LOOKS[o.base ?? "winter"]; if (!base) return { errors: [`"${o.base}" is not a look. There are ${Object.keys(LOOKS).join(", ")}`], look: { ...structuredClone(LOOKS.winter), name: "winter" } };
  const L = { ...structuredClone(base), name: o.base ?? "winter" }; for (const k of Object.keys(o)) if (!CUSTOM.includes(k)) errors.push(`look: "${k}" is not a setting. It takes ${CUSTOM.join(", ")}`);
  const hex = (x, w) => { if (isHex(x)) return true; errors.push(`look.${w}: "${x}" is not a color like #1f5f8c`); return false; };
  if (o.paper && hex(o.paper, "paper")) L.sheet = o.paper; if (o.ink && hex(o.ink, "ink")) { L.ink = L.frame = o.ink; L.flag.ink = o.ink; } if (o.table && hex(o.table, "table")) L.table.color = o.table;
  if (o.accent && hex(o.accent, "accent")) { L.accent = L.slip.paper = L.cords[0] = L.pins[0] = o.accent; L.slip.ink = contrast("#ffffff", o.accent) >= contrast("#1b1b1b", o.accent) ? "#ffffff" : "#1b1b1b"; }
  if (o.land) { if (!Array.isArray(o.land) || o.land.length < 2) errors.push("look.land is a list of two or more colors, from the valleys to the tops"); else if (o.land.every((c, i) => hex(c, `land[${i}]`))) L.print.land = o.land.map((c, i) => [i / (o.land.length - 1), c]); }
  if (o.sea && hex(o.sea, "sea")) { L.print.sea = [[0, o.sea], [1, o.sea]]; L.print.lake = o.sea; } if (o.cords) { if (!Array.isArray(o.cords)) errors.push("look.cords is a list of colors"); else o.cords.forEach((c, i) => hex(c, `cords[${i}]`) && (L.cords[i] = c)); }
  if (o.font) { if (FACES[o.font]) L.type = { ...L.type, title: o.font, text: o.font, flag: o.font }; else { const f = resolve(dir, o.font); if (![".ttf", ".otf", ".woff", ".woff2"].includes(extname(f).toLowerCase()) || !existsSync(f)) errors.push(`look.font: "${o.font}" is neither a font file that exists nor one of ${Object.keys(FACES).join(", ")}`); else { L.type = { ...L.type, title: "Own", text: "Own", flag: "Own", weight: undefined, flagWeight: undefined }; L.own = { family: "Own", file: f }; } } }
  for (const [a, b, min, what] of [[L.ink, L.sheet, 4.5, "the ink on the paper"], [L.accent, L.sheet, 3, "the accent on the paper"], [L.flag.ink, L.flag.paper, 4.5, "the ink on the flags"], [L.slip.ink, L.slip.paper, 4, "the words on the closing slip"]]) if (contrast(a, b) < min) errors.push(`look: ${what} can't be read (${a} on ${b}, ${contrast(a, b).toFixed(1)}:1, at least ${min}:1)`);
  if (deltaEok(L.sheet, L.table.color) < 10) errors.push(`look: the paper ${L.sheet} and the table ${L.table.color} are so alike that the sheet disappears`);
  return { errors, look: L };
}
/** The typefaces a look needs. */
export const facesOf = (L) => [...new Set([L.type.title, L.type.text, L.type.map, L.type.water, L.type.flag])].filter((f) => FACES[f]).concat(L.own ? [L.own] : []);
