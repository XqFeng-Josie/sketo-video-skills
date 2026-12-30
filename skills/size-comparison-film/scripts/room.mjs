// The room a film is set in: one of the looks, with the user's own colors and letters in it.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Type } from "./letters.mjs";
import { LOOKS } from "./looks.mjs";
export const FONTS = join(dirname(fileURLToPath(import.meta.url)), "..", "assets", "fonts");
export function room(film) {
  const own = LOOKS[film.look], c = film.colors ?? {}, look = { ...own, ...(c.boards ? { boards: c.boards } : {}), ...(c.ink ? { ink: c.ink } : {}), ...(c.line ? { say: c.line } : {}), ...(c.floor ? { floor: c.floor } : {}), ...(c.accent ? { paints: { ...own.paints, accent: { color: c.accent } }, rod: "accent", pin: "accent" } : {}) };
  const type = new Type([film.fontFile ?? join(FONTS, `${own.font}.ttf`), join(FONTS, "NotoSansSC-800.ttf")]); type.track = film.fontFile ? 0 : own.track ?? 0; return { look, type };
}
