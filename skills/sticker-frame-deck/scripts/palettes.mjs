// Palettes and font pairings for sticker-frame-deck. Muted first, the one loud palette last.
// frame is the thick border around every slide; ground is the page inside it (all slide text sits on
// it); paper is the card stock; ink the type; accent, accent2 and accent3 the three sticker inks
// (accent also the display accent); muted the quiet text on the page.
export const PALETTES = {
  sage: { frame: "#8C9A76", ground: "#F2EDE1", paper: "#FFFDF7", ink: "#24271F", accent: "#C0603F", accent2: "#DDAE4A", accent3: "#7D98AC", muted: "#5B5F55", dark: false },
  clay: { frame: "#B76A4E", ground: "#F4EBE0", paper: "#FFFBF4", ink: "#2B211C", accent: "#2F6662", accent2: "#E3BF65", accent3: "#D79C8B", muted: "#66574D", dark: false },
  harbour: { frame: "#34465F", ground: "#EDEAE2", paper: "#FFFDF8", ink: "#1E2431", accent: "#D2684A", accent2: "#A9C2CC", accent3: "#E5C266", muted: "#565C69", dark: false },
  cocoa: { frame: "#CFAA62", ground: "#2C2723", paper: "#3A332D", ink: "#F3EBDD", accent: "#E0815E", accent2: "#93B6A1", accent3: "#E7CD8C", muted: "#BBAF9F", dark: true },
  pop: { frame: "#E9573C", ground: "#FFF3DA", paper: "#FFFFFF", ink: "#151515", accent: "#2E5AD0", accent2: "#FFC53A", accent3: "#F29BC0", muted: "#4A4A4A", dark: false },
};

const F = (family, file, weight, fallback) => ({ family, file: `assets/fonts/${file}`, weight, fallback });

export const FONTS = {
  bricolage: {
    display: F("Bricolage Grotesque", "BricolageGrotesque.woff2", "200 800", "Helvetica Neue, Arial, sans-serif"),
    body: F("Instrument Sans", "InstrumentSans.woff2", "400 700", "Helvetica Neue, Arial, sans-serif"),
  },
  archivo: {
    display: F("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
    body: F("Archivo", "Archivo.woff2", "100 900", "Helvetica Neue, Arial, sans-serif"),
  },
  serif: {
    display: F("Young Serif", "YoungSerif.woff2", "400", "Georgia, serif"),
    body: F("Instrument Sans", "InstrumentSans.woff2", "400 700", "Helvetica Neue, Arial, sans-serif"),
  },
};
