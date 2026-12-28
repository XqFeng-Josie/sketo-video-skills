// Looks: a ground with real texture, one ink for the type, one accent for the kept sentence and the key word,
// and the friend's own medium (a doodler's pen on the page: ballpoint in a book, chalk on slate, a red china
// marker on newsprint, indigo on rice paper, red chalk on limestone). Light grounds except slate.
export const LOOKS = {
  book: {
    name: "Book page", ground: "#EFE8DA", ink: "#27221F", soft: "#6F6557", accent: "#8B3325", shade: "#6E6250", texture: "paper", face: "garamond", inkGrain: 0.16, material: "paper",
    shadow: { dx: 0.8, dy: 1.3, blur: 1.6, alpha: 0.2, tight: 0.22 },
    friend: { medium: "ballpoint", media: { ink: "#26386F", accent: "#8B3325", weight: 1.9 } },
  },
  slate: {
    name: "Slate & chalk", ground: "#2F3436", ink: "#CFCABD", soft: "#9A9B95", accent: "#E9D08A", shade: "#0D0F10", texture: "slate", chalk: true, flat: true, face: "worksans", inkGrain: 0.08, material: "slate",
    shadow: { dx: 0, dy: 0, blur: 1, alpha: 0, tight: 0 },
    friend: { medium: "chalk", media: { ink: "#F7F3EA", accent: "#E9D08A", weight: 1.55 } },
  },
  newsprint: {
    name: "Newsprint & china marker", ground: "#E4DED0", ink: "#1D1B19", soft: "#615C53", accent: "#B2352B", shade: "#5D574D", texture: "newsprint", face: "newsreader", inkGrain: 0.22, material: "paper",
    shadow: { dx: 0.6, dy: 1.0, blur: 1.2, alpha: 0.16, tight: 0.2 },
    friend: { medium: "crayon", media: { ink: "#2D4C8C", accent: "#B2352B", weight: 1.25 } },
  },
  ricepaper: {
    name: "Rice paper, ink & indigo", ground: "#F2ECDF", ink: "#1E1B19", soft: "#71685B", accent: "#B23A2A", shade: "#6F6452", texture: "paper", face: "song", inkGrain: 0.18, material: "paper",
    shadow: { dx: 0.8, dy: 1.3, blur: 1.8, alpha: 0.22, tight: 0.24 },
    friend: { medium: "ballpoint", media: { ink: "#2C4A6E", accent: "#B23A2A", weight: 2.0, soft: 0.7 } },
  },
  limestone: {
    name: "Limestone, slate ink & red", ground: "#E1DCD0", ink: "#323942", soft: "#5F6873", accent: "#9A4A33", shade: "#5E574C", texture: "stone", face: "garamond", inkGrain: 0.2, material: "stone",
    shadow: { dx: 1.0, dy: 1.6, blur: 2.0, alpha: 0.26, tight: 0.3 },
    friend: { medium: "pencil", media: { ink: "#2A2D33", accent: "#9A4A33", weight: 1.3 } },
  },
};

export const TEXTURES = ["paper", "stone", "slate", "newsprint"];
export const MEDIA = ["ballpoint", "chalk", "crayon", "pencil", "gel"];

/** A custom look: { ground, ink, accent?, soft?, texture?, friendInk?, medium? } on top of the closest built-in. */
export function customLook(c) {
  const lum = (hex) => { const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  const dark = lum(c.ground) < 0.2, texture = c.texture || (dark ? "slate" : "paper");
  const base = texture === "slate" ? LOOKS.slate : texture === "stone" ? LOOKS.limestone : texture === "newsprint" ? LOOKS.newsprint : LOOKS.book;
  const medium = c.medium || (dark ? "chalk" : "ballpoint");
  return {
    ...base, name: "Custom", ground: c.ground, ink: c.ink, accent: c.accent || base.accent, soft: c.soft || base.soft, texture,
    chalk: texture === "slate", flat: texture === "slate", material: texture === "stone" ? "stone" : texture === "slate" ? "slate" : "paper",
    friend: { medium, media: { ...base.friend.media, ink: c.friendInk || (dark ? "#F7F3EA" : base.friend.media.ink), accent: c.accent || base.friend.media.accent } },
  };
}
