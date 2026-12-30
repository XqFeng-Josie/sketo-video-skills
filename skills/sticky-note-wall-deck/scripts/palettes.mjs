// Palettes and font pairings for sticky-note-wall-deck. Muted first; the one loud palette is last.
// ground is the wall the notes go on (`wall` says which: a whiteboard, cork, a painted wall or a felt
// board), ink the headings and marker lines, accent the red marker, accent2 the second marker, muted
// the quiet text. yellow, pink, blue and green are the four sticky-note stocks: muted versions of the
// classic colours, never neon. noteInk is the marker ink written on a note (notes stay light on every
// wall, so it stays dark even on the dark felt board).
export const PALETTES = {
  whiteboard: {
    ground: "#E9EAE6", paper: "#F6F6F2", ink: "#23262A", accent: "#B3412E", accent2: "#2C5A86", muted: "#565B62", dark: false,
    yellow: "#EEDA8E", pink: "#EBC2B6", blue: "#BCD1DC", green: "#C7D8AE", noteInk: "#27241F", wall: "board",
  },
  cork: {
    ground: "#C09B70", paper: "#F4EBDD", ink: "#241B14", accent: "#8C2E1D", accent2: "#21505B", muted: "#3C2C1F", dark: false,
    yellow: "#EFD98C", pink: "#EBBFB1", blue: "#C2D5DA", green: "#CCDAB0", noteInk: "#27221C", wall: "cork",
  },
  plaster: {
    ground: "#DCD5CA", paper: "#F3EFE8", ink: "#2A2623", accent: "#A6432C", accent2: "#3B6A5A", muted: "#5C544D", dark: false,
    yellow: "#ECD489", pink: "#E5B8AE", blue: "#B7CBD5", green: "#C1D2A5", noteInk: "#29251F", wall: "wall",
  },
  slate: {
    ground: "#2B3130", paper: "#39403D", ink: "#ECE8DF", accent: "#E2A46D", accent2: "#9BC1C5", muted: "#B4B7AF", dark: true,
    yellow: "#E2CE86", pink: "#DCB2A7", blue: "#B0C5CE", green: "#BACCA1", noteInk: "#24221F", wall: "felt",
  },
  studio: {
    ground: "#F3F0E8", paper: "#FBFAF6", ink: "#1F1D1B", accent: "#CF412B", accent2: "#1E63A6", muted: "#55514B", dark: false,
    yellow: "#F6DB5F", pink: "#F2ADBD", blue: "#A2CCEA", green: "#ACDA9B", noteInk: "#1F1D1B", wall: "wall",
  },
};

export const NOTE_COLOURS = ["yellow", "pink", "blue", "green"];

const F = (family, file, weight, fallback, extra = {}) => ({ family, file: `assets/fonts/${file}`, weight, fallback, ...extra });
const SANS = "Helvetica Neue, Arial, sans-serif";
const HAND = "Comic Sans MS, Chalkboard SE, cursive";

// display: the clean sans for headings and labels; body: the marker hand written on the notes.
export const FONTS = {
  marker: {
    display: F("Figtree", "Figtree.woff2", "300 900", SANS),
    body: F("Shantell Sans", "ShantellSans.woff2", "300 800", HAND),
  },
  felt: {
    display: F("Instrument Sans", "InstrumentSans.woff2", "400 700", SANS),
    body: F("Patrick Hand", "PatrickHand.woff2", "400", HAND),
  },
  sketch: {
    display: F("DM Sans", "DMSans.woff2", "100 1000", SANS),
    body: F("Excalifont", "Excalifont-Latin.woff2", "400", HAND),
  },
};
