// Four rooms. Each has its own material, light and lettering; the wall of colored boards is the ruler in all of them.

/** Paint pots every thing can use. A look mixes its own where it needs to. */
export const POTS = {
  white: "#EEEBE4", cream: "#FBE9C8", sand: "#F0C474", yellow: "#FFC21E", gold: "#F5AE1B", orange: "#E98945", red: "#D9382B", pink: "#F0A0A4", brown: "#9C4D2A", wood: "#DDA76C", skin: "#E2AE84", tan: "#B97A50", deep: "#7A4A34", hair: "#4A2C24", fair: "#D9A548", grey: "#A7AAB4", stone: "#DFCBA9", steel: "#5284AD", iron: "#96573A", dark: "#2E2430", glass: "#CFE1EC", silver: "#BEC5CF",
  navy: "#2F4675", blue: "#2F62C8", sea: "#3C6E9E", sky: "#9CC6E6", belly: "#C6DAE4", green: "#5E9A5B", leaf: "#8DB65A", moss: "#6F7F4A", copper: "#7DBCA1", teal: "#2F8C8A", plum: "#7A4A78", lilac: "#B29AD6", snow: "#F4F6FB", rock: "#8A93CC", clay: "#C96F4A", rice: "#FBF3E0",
};
export const PAINTS = Object.keys(POTS);

export const LOOKS = {
  blocks: {
    title: "Painted wooden toys", about: "Glossy painted wood in a playroom, a wall of colored boards, clear morning sun from the left.",
    font: "BricolageGrotesque-800", ink: "#2B2140", say: "#C20D07", tune: "spring", of: "wood",
    floor: "#EBE2D7", boards: ["#F0A099", "#C0ADE0", "#F4CB6C", "#ADD19A", "#8AC8C3", "#F4B085", "#F1ADB6", "#9ABFE4"],
    toy: { rough: 0.36, spec: 0.5, coat: 0.28, coatRough: 0.22 }, wall: { rough: 0.6, spec: 0.3, coat: 0.08 }, ground: { rough: 0.55, spec: 0.35, coat: 0.08 }, letter: { rough: 0.45, spec: 0.4, coat: 0.2 },
    paints: { silver: { metal: 0.45, rough: 0.34 }, rock: { rough: 0.8, coat: 0, spec: 0.2 }, snow: { rough: 0.85, coat: 0, spec: 0.2 } },
    grain: { toy: [18, 0.05, 0.01], wall: [160, 0.05, 0.02] }, round: 0.0032, thick: 0.022,
    light: { sky: "#E6EEFF", skyPower: 0.62, sun: "#FFEFD8", power: 2.7, soft: 0.07, way: [0.62, 0.8, -0.95] },
  },
  felt: {
    title: "Wool felt", about: "Soft toys of felted wool, a wall of felt with stitched edges, the even light of a cloudy day.",
    font: "Caprasimo", ink: "#2F2C2A", say: "#901816", tune: "felt", of: "wool", stitch: "#FBF6EC",
    floor: "#D9DCD6", boards: ["#E3B23C", "#8FB0A2", "#D98880", "#AFC0D9", "#C9B27C", "#9C8FB5", "#E0A87E", "#8DA9C4"],
    pots: { white: "#F1ECE2", cream: "#F0DDBB", yellow: "#EDB72F", gold: "#D99A2B", orange: "#D8743C", red: "#BE3A34", brown: "#8A4B33", teal: "#2F7F7C", leaf: "#7FA04F", moss: "#5F6E42", lilac: "#A48BC4", plum: "#6B4569", clay: "#B45C3F", navy: "#33456B", dark: "#332C33", steel: "#5B7F9E", silver: "#AEB4BC", snow: "#EFEEEA", rock: "#7F88B2", glass: "#C3D3DA", iron: "#86503A" },
    toy: { rough: 1, spec: 0.08, sheen: 0.55, sheenRough: 0.55, vary: { scale: 5, amount: 0.07 } }, wall: { rough: 1, spec: 0.05, sheen: 0.35, sheenRough: 0.6 }, ground: { rough: 1, spec: 0.05, sheen: 0.3, sheenRough: 0.6 }, letter: { rough: 1, spec: 0.06, sheen: 0.4, sheenRough: 0.6 },
    wool: { toy: { size: 0.62, strength: 0.75, distance: 0.012 }, wall: { size: 0.8, strength: 0.6, distance: 0.012 }, floor: { size: 0.8, strength: 0.5, distance: 0.012 }, letter: { size: 0.5, strength: 0.6, distance: 0.008 } }, grain: {}, edge: 0.018, round: 0.0085, thick: 0.034,
    light: { sky: "#F4F3F0", skyPower: 0.98, sun: "#FFF7EC", power: 1.35, soft: 0.75, way: [0.42, 0.75, -1.05] },
  },
  glaze: {
    title: "Glazed china", about: "Shiny glazed china in front of a glazed wall, in crisp midday sun that the floor gives back.",
    font: "Archivo-Narrow-800", ink: "#101F3D", say: "#A40300", tune: "waltz", of: "china",
    floor: "#F3F4F2", boards: ["#7FC4C1", "#F2C14E", "#8FB3E2", "#EE9C8C", "#A9D08E", "#F3B7C5", "#BFAEE6", "#E8D27A"],
    pots: { white: "#DBDFE0", cream: "#F6E7C6", orange: "#EB7A3A", red: "#CF2F26", teal: "#12757E", leaf: "#5E9E4C", lilac: "#8F7CC9", rock: "#6E8CC4", navy: "#1F3A78", dark: "#1E2130", steel: "#3E74A8", iron: "#8C4A30", brown: "#874022", snow: "#FFFFFF", glass: "#BFDDEB", silver: "#C9D1D8", clay: "#C25F3A", wood: "#D29A58", grey: "#9AA2AE" },
    toy: { rough: 0.16, spec: 0.6, coat: 1, coatRough: 0.035 }, wall: { rough: 0.22, spec: 0.5, coat: 0.7, coatRough: 0.06 }, ground: { rough: 0.36, spec: 0.5, coat: 0.55, coatRough: 0.19 }, letter: { rough: 0.3, spec: 0.3, coat: 0.25, coatRough: 0.1 },
    paints: { silver: { metal: 0.6, rough: 0.18 }, rock: { rough: 0.35, coat: 0.5, coatRough: 0.12 }, snow: { rough: 0.35, coat: 0.5, coatRough: 0.12 } },
    grain: { wall: [26, 0.035, 0.05], toy: [5, 0.05, 0.02] }, edge: 0.014, round: 0.0055, thick: 0.02, bounce: true,
    light: { sky: "#EAF2F8", skyPower: 0.62, sun: "#FFF6E4", power: 2.75, soft: 0.02, way: [0.72, 0.8, -0.96], fill: [-0.2, 1.1].map((z) => ({ at: [-10.5, -1.5, z], look: [0, 0, 0.8], power: 230, color: "#FFFFFF", size: 1.5, shadow: { jitter: true } })) /* two lamps, far off to the side: the streak on round things. Nearer to the front they burn out flat faces, larger ones make them grainy */ },
  },
  plywood: {
    title: "Bare plywood", about: "Laser-cut toys of bare birch, cherry and walnut, stained boards with their grain, low evening sun from the right.",
    font: "BigShoulders-800", track: 0.008, ink: "#2C211B", say: "#8E2A17", tune: "trail", of: "plywood",
    floor: "#D9C3A0", boards: ["#8FC2B7", "#EDB568", "#D99A8D", "#A9BCDA", "#C3CB88", "#E6A08A", "#90B7CB", "#E6CD82"],
    pots: Object.fromEntries(Object.entries({ birch: ["white", "cream", "snow", "rice", "belly", "glass", "sky", "stone"], maple: ["sand", "yellow", "gold", "wood", "fair", "skin"], oak: ["grey", "silver", "copper", "leaf", "lilac", "tan"], cherry: ["orange", "red", "pink", "clay", "iron"], ash: ["steel", "blue", "sea", "rock", "teal", "green"], walnut: ["brown", "deep", "hair", "moss", "plum", "navy"], ebony: ["dark"] }).flatMap(([w, list]) => list.map((p) => [p, { birch: "#F2DDB6", maple: "#E2B679", oak: "#C99F69", cherry: "#B96A42", ash: "#A78A68", walnut: "#6F4A33", ebony: "#33251F" }[w]]))),
    toy: { rough: 0.62, spec: 0.25 }, wall: { rough: 0.7, spec: 0.2 }, ground: { rough: 0.7, spec: 0.2 }, letter: { rough: 0.75, spec: 0.15 },
    wood: { toy: { depth: 0.34, size: 1.1 }, wall: { depth: 0.13, size: 2.0, rings: 15 }, floor: { depth: 0.2, size: 3 } }, grain: {}, edge: 0.004, round: 0.0018, thick: 0.013, rod: "dark",
    light: { sky: "#E3EAF6", skyPower: 0.7, sun: "#FFDDB0", power: 3, soft: 0.05, way: [-0.98, 0.8, -0.92] },
  },
};
