// Ornaments for bold-block-grid-deck, drawn in code as flat, hard-edged SVG (no gradients, no filters).
// Every ornament is a real <svg data-ornament> element so the deck checks can see it. Colours come from
// the panel it sits in: --o1 (the mark) and --o2 (the second tone), set by the panel's CSS class.
//
//   quilt  a block of square tiles: solid, empty, half-square triangles, half bars and inset squares,
//          picked by a seeded generator so each slide gets its own but repeatable pattern
//   stamp  the 2x2 diagonal block mark, a small identity tag
//   hatch  thick diagonal stripes that fill an empty panel with texture
//   arrow  a heavy block arrow
//   quotes two square-cut quotation marks
//   ticks  a measuring rule: long and short ticks with a heavy end block

const r2 = (v) => Math.round(v * 100) / 100;

function rng(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// fill: the svg covers its box (CSS sizes it) and is cropped, never stretched.
const svg = (name, w, h, body, { cls = "", fill = false } = {}) =>
  `<svg class="orn orn-${name}${cls ? ` ${cls}` : ""}" data-ornament data-ornament-name="${name}" viewBox="0 0 ${r2(w)} ${r2(h)}" width="${r2(w)}" height="${r2(h)}"${fill ? ' preserveAspectRatio="xMidYMid slice"' : ""} aria-hidden="true">${body}</svg>`;

/** A quilt of cols x rows square tiles of `cell` px. */
export function quilt({ cols = 5, rows = 5, cell = 56, seed = 1, cls = "", fill = false } = {}) {
  const rand = rng(seed * 7919 + cols * 31 + rows);
  let body = "";
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const X = x * cell, Y = y * cell, c = cell;
      const k = rand();
      const tone = rand() < 0.28 ? "o2" : "o1";
      if ((x + y) % 2 === 0 && k < 0.42) body += `<rect class="${tone}" x="${X}" y="${Y}" width="${c}" height="${c}"/>`;
      else if (k < 0.58) {
        const rot = Math.floor(rand() * 4);
        const pts = [[[X, Y], [X + c, Y], [X, Y + c]], [[X, Y], [X + c, Y], [X + c, Y + c]], [[X + c, Y], [X + c, Y + c], [X, Y + c]], [[X, Y], [X + c, Y + c], [X, Y + c]]][rot];
        body += `<polygon class="${tone}" points="${pts.map((p) => p.join(",")).join(" ")}"/>`;
      } else if (k < 0.7) {
        const v = rand() < 0.5;
        body += v ? `<rect class="${tone}" x="${X}" y="${Y}" width="${c / 2}" height="${c}"/>` : `<rect class="${tone}" x="${X}" y="${Y + c / 2}" width="${c}" height="${c / 2}"/>`;
      } else if (k < 0.8) body += `<rect class="${tone}" x="${X + c / 4}" y="${Y + c / 4}" width="${c / 2}" height="${c / 2}"/>`;
    }
  }
  return svg("quilt", cols * cell, rows * cell, body, { cls, fill });
}

/** The 2x2 diagonal block mark. */
export function stamp({ size = 56, cls = "" } = {}) {
  const h = size / 2;
  return svg("stamp", size, size, `<rect class="o1" x="0" y="0" width="${h}" height="${h}"/><rect class="o1" x="${h}" y="${h}" width="${h}" height="${h}"/>`, { cls });
}

/** Diagonal stripes over w x h px: stripe and gap in px. */
export function hatch({ w = 400, h = 300, stripe = 14, gap = 22, cls = "", fill = true } = {}) {
  const step = stripe + gap;
  let body = "";
  for (let s = -h; s < w + h; s += step) body += `<polygon class="o1" points="${r2(s)},${h} ${r2(s + stripe)},${h} ${r2(s + stripe + h)},0 ${r2(s + h)},0"/>`;
  return svg("hatch", w, h, body, { cls, fill }); // the svg viewport clips the stripes
}

/** A heavy block arrow pointing right, `size` px wide. */
export function arrow({ size = 120, cls = "" } = {}) {
  const w = size, h = size * 0.62, t = h * 0.3;
  const body = `<polygon class="o1" points="0,${r2(h / 2 - t / 2)} ${r2(w - h / 2)},${r2(h / 2 - t / 2)} ${r2(w - h / 2)},0 ${w},${r2(h / 2)} ${r2(w - h / 2)},${r2(h)} ${r2(w - h / 2)},${r2(h / 2 + t / 2)} 0,${r2(h / 2 + t / 2)}"/>`;
  return svg("arrow", w, h, body, { cls });
}

/** Two square-cut quotation marks, `size` px wide. */
export function quotes({ size = 200, cls = "" } = {}) {
  const u = size / 10, h = u * 7;
  const mark = (x) => `<rect class="o1" x="${x}" y="0" width="${u * 4}" height="${u * 4}"/><polygon class="o1" points="${x + u * 2},${u * 4} ${x + u * 4},${u * 4} ${x + u * 2.4},${h} ${x + u * 0.6},${h}"/>`;
  return svg("quotes", size, h, mark(0) + mark(u * 6), { cls });
}

/** A measuring rule, w px long. */
export function ticks({ w = 520, h = 60, n = 24, cls = "" } = {}) {
  const step = (w - 24) / n;
  let body = `<rect class="o1" x="0" y="${h - 6}" width="${w}" height="6"/><rect class="o2" x="${w - 24}" y="0" width="24" height="${h}"/>`;
  for (let i = 0; i < n; i++) {
    const x = r2(i * step), tall = i % 4 === 0;
    body += `<rect class="o1" x="${x}" y="${tall ? 0 : h * 0.45}" width="5" height="${tall ? h : h * 0.55}"/>`;
  }
  return svg("ticks", w, h, body, { cls });
}

// The style contract's ornaments: (ctx) -> svg, seeded by the slide number.
export const ornaments = {
  quilt: (ctx) => quilt({ seed: ctx.index }),
  stamp: () => stamp(),
  hatch: () => hatch(),
  arrow: () => arrow(),
  quotes: () => quotes(),
  ticks: () => ticks(),
};
