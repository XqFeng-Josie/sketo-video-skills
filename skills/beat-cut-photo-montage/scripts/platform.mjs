// The lint platform of each format and the share of the frame it keeps free of text (sketo-lint/platforms.json).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { FORMATS, safeArea } from "./geometry.mjs";

// platforms.json has no YouTube profile, so 16:9 uses the 5% default margin.
export const PLATFORM = { "16:9": "default", "9:16": "instagram-reels", "4:5": "instagram-feed" };
let platforms = null;

/** The insets { top, right, bottom, left } (shares of the frame) the format's lint platform keeps free of text. */
export function insetsOf(format) {
  platforms ??= JSON.parse(readFileSync(join(import.meta.dirname, "sketo-lint", "platforms.json"), "utf8"));
  const name = platforms.aliases[PLATFORM[format]] ?? PLATFORM[format];
  return platforms.profiles[name]?.insets ?? { top: 0.05, right: 0.05, bottom: 0.05, left: 0.05 };
}

/** The top inset (share of H) that the format's lint platform keeps free of text and logos. */
export const topInset = (format) => insetsOf(format).top;

/**
 * Where text may sit in a format: the 5% safe area, shrunk to the platform's insets where they are larger
 * (9:16: the top 14% and bottom 35% Reels and Stories keep clear). Pixels, rounded inward.
 */
export function textArea(format) {
  const [W, H] = FORMATS[format];
  const s = safeArea(format), i = insetsOf(format);
  return {
    x0: Math.max(s.x0, Math.ceil(i.left * W)),
    y0: Math.max(s.y0, Math.ceil(i.top * H)),
    x1: Math.min(s.x1, Math.floor((1 - i.right) * W)),
    y1: Math.min(s.y1, Math.floor((1 - i.bottom) * H)),
  };
}
