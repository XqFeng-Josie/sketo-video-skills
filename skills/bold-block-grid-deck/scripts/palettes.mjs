// Palettes and font pairings for bold-block-grid-deck.
//
// A slide is a block grid: panels of paper, ink and one field colour (the accent), separated by thick
// rules. ground is the passe-partout around the grid; the rules are ink on light palettes and the
// ground on the dark one. Muted palettes come first; "acid" (lemon on putty, after the source template)
// is one option, never the default.

export const palettes = {
  bone: { ground: "#E6E1D6", paper: "#F4F1EA", ink: "#1C1B18", accent: "#E0703F", accent2: "#2F5A4C", muted: "#5E594F", dark: false },
  concrete: { ground: "#D6D6D1", paper: "#EEEEEA", ink: "#16181A", accent: "#8FB2CF", accent2: "#C25A3C", muted: "#54585B", dark: false },
  sage: { ground: "#DCE0D3", paper: "#F1F2EB", ink: "#1A201B", accent: "#C7B26A", accent2: "#5E7D63", muted: "#535A51", dark: false },
  night: { ground: "#121211", paper: "#262522", ink: "#EEEBE3", accent: "#D6AE4E", accent2: "#7FA0B8", muted: "#ABA699", dark: true },
  acid: { ground: "#E9E9E4", paper: "#F5F4EF", ink: "#0A0A0A", accent: "#E6FF3D", accent2: "#0A0A0A", muted: "#585854", dark: false },
};

// Heavy grotesk display + mono labels. Files are relative to the skill folder; each has its OFL text.
const f = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });
export const fonts = {
  grotesk: {
    display: f("Space Grotesk", "SpaceGrotesk.woff2", "300 700", "Helvetica Neue, Arial, sans-serif"),
    body: f("Space Grotesk", "SpaceGrotesk.woff2", "300 700", "Helvetica Neue, Arial, sans-serif"),
    mono: f("JetBrains Mono", "JetBrainsMono.woff2", "100 800", "Menlo, monospace"),
  },
  archivo: {
    display: f("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    body: f("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    mono: f("IBM Plex Mono", "IBMPlexMono-Regular.woff2", "400", "Menlo, monospace"),
  },
  tight: {
    display: f("Inter Tight", "InterTight.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    body: f("Inter Tight", "InterTight.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    mono: f("JetBrains Mono", "JetBrainsMono.woff2", "100 800", "Menlo, monospace"),
  },
};

// Display weight and width per pairing: Space Grotesk tops out at 700; Archivo and Inter Tight go heavier.
export const DISPLAY = {
  // em: average width of a caps letter (display) and of a figure (num), measured in Chrome on real text.
  grotesk: { weight: 700, em: 0.55, num: 0.57 },
  archivo: { weight: 800, em: 0.62, num: 0.61 },
  tight: { weight: 800, em: 0.57, num: 0.58 },
};
