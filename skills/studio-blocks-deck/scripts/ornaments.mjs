// Ornaments of studio-blocks-deck, drawn in code. They are real elements marked data-ornament, so the
// deck checks can see them, and they never sit over text.

const r = (n) => Math.round(n * 10) / 10;

/** A pair of quotation marks built from blocks: a square head and a wedge tail each, flat ink. */
export function quoteMark({ x, y, size, cls = "k-i" }) {
  const u = size / 10;
  const mark = (ox) => `<rect x="${r(ox)}" y="0" width="${r(4 * u)}" height="${r(4 * u)}"/><polygon points="${r(ox + 4 * u)},${r(4 * u)} ${r(ox + 4 * u)},${r(5.2 * u)} ${r(ox + 0.6 * u)},${r(8 * u)} ${r(ox + 1.4 * u)},${r(4 * u)}"/>`;
  return `<svg class="orn" data-ornament data-ornament-name="quote" aria-hidden="true" viewBox="0 0 ${r(10 * u)} ${r(8 * u)}" width="${r(10 * u)}" height="${r(8 * u)}" style="left: ${r(x)}px; top: ${r(y)}px"><g style="fill: var(--${cls})">${mark(0)}${mark(5.4 * u)}</g></svg>`;
}

/** A row of small offset squares: the studio's "stack" mark, used as a sign-off beside closing type. */
export function stackMark({ x, y, size }) {
  const u = size / 6;
  const sq = (i, k) => `<rect x="${r(i * u)}" y="${r(i * u)}" width="${r(3 * u)}" height="${r(3 * u)}" style="fill: var(--k-${k})"/>`;
  return `<svg class="orn" data-ornament data-ornament-name="stack" aria-hidden="true" viewBox="0 0 ${r(6 * u)} ${r(6 * u)}" width="${r(6 * u)}" height="${r(6 * u)}" style="left: ${r(x)}px; top: ${r(y)}px">${sq(0, "a")}${sq(1.5, "c")}${sq(3, "b")}</svg>`;
}

export const ornaments = {
  quote: () => quoteMark({ x: 0, y: 0, size: 200 }),
  stack: () => stackMark({ x: 0, y: 0, size: 120 }),
};
