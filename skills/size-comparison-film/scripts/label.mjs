// A label: the name, and under it the number with a small "about" before it and the other system of units behind it.
export const TYPE = { number: 0.31, name: 0.165, also: 0.15, gap: 0.055, over: 0.115, mark: 0.095, small: 0.46, title: 0.2, end: 0.235 };

/** Breaks a line at the space nearest to its middle. */
export function halve(text) { const at = [...text.matchAll(/ /g)].map((m) => m.index); if (!at.length) { const c = [...text]; return /[\u3400-\u9fff]/.test(text) && c.length > 6 ? [c.slice(0, Math.ceil(c.length / 2)).join(""), c.slice(Math.ceil(c.length / 2)).join("")] : null; } const i = at.sort((a, b) => Math.abs(a - text.length / 2) - Math.abs(b - text.length / 2))[0]; return [text.slice(0, i), text.slice(i + 1)]; }

/** Lays out one label at full size round (0, 0), the middle of its foot. wide: how much room there is. */
export function label(type, { name, number, also: other, about, long }, { scale = 1, wide = 2.2, names = wide, sizes = TYPE, stack = false } = {}) {
  const q = Object.fromEntries(Object.entries(sizes).map(([k, v]) => [k, v * scale])), box = (text, size) => { const l = type.line(text, size); return { w: l.x1 - l.x0, low: Math.min(0, l.y0), top: l.y1, x0: l.x0 }; };
  let lines = [name], size = q.name; const width = () => Math.max(...lines.map((s) => box(s, size).w));
  if (width() > names) { const two = halve(name); if (two) lines = two; while (width() > wide && size > q.name * 0.72) size *= 0.97; }
  const over = width() / wide, parts = []; // over 1: too long, the check says so
  const also = !long || (stack && other) ? other : other ? `${long}, ${other}` : long, tail = long && stack && other ? long : ""; // stacked, "long" stands right behind the number
  let numberSize = q.number, n = box(number, numberSize); const gap = 0.07 * scale, a = about ? box(about, q.also) : null, b = also ? box(also, q.also) : null, below = stack && other && b ? b : null, e = tail ? box(tail, q.also) : null, more = (e ? e.w + gap : 0) + (b && !below ? b.w + gap : 0), full = (a ? a.w + gap : 0) + n.w + more;
  if (full > wide) { const f = Math.max(0.7, wide / full); numberSize *= f; n = box(number, numberSize); } const all = (a ? a.w + gap : 0) + n.w + more, y0 = below ? below.top + q.gap * 0.9 : 0; let x = -all / 2;
  if (a) { parts.push({ id: "about", text: about, size: q.also, x: x + a.w / 2, y: y0, w: a.w, low: a.low, top: a.top, extra: !stack }); x += a.w + gap; }
  parts.push({ id: "number", text: number, size: numberSize, x: x + n.w / 2, y: y0, w: n.w, low: n.low, top: n.top, still: stack }); x += n.w + gap;
  if (e) parts.push({ id: "long", text: tail, size: q.also, x: x + e.w / 2, y: y0, w: e.w, low: e.low, top: e.top });
  if (below) parts.push({ id: "also", text: also, size: q.also, x: 0, y: 0, w: b.w, low: b.low, top: b.top }); else if (b) parts.push({ id: "also", text: also, size: q.also, x: x + b.w / 2, y: 0, w: b.w, low: b.low, top: b.top, extra: !stack });
  const cap = Math.max(n.top, type.cap * numberSize), lead = size * 1.02; let y = y0 + cap + q.gap;
  lines.slice().reverse().forEach((s, i) => { const l = box(s, size); if (i === 0) y -= l.low * 0.9; parts.push({ id: lines.length > 1 ? `name${lines.length - i}` : "name", text: s, size, x: 0, y, w: l.w, low: l.low, top: l.top }); y += lead; });
  return { parts, over, wide: Math.max(all, width(), below?.w ?? 0), small: stack ? Math.max(all, width(), below?.w ?? 0) : Math.max(n.w, width()), high: y - lead + type.cap * size, low: Math.min(0, n.low), over_: q.over };
}
/** The part of the label that shows its second unit: gone when it is small. A label never rests in between, where it would be a scrap. */
export const between = (l, k) => k > 0.68 && k < 0.81 && l.parts.some((p) => p.extra);
export const extra = (k) => { const v = Math.min(1, Math.max(0, (k - 0.68) / 0.13)); return v * v * (3 - 2 * v); };
/** Where every line of a label is, as [x0, z0, x1, z1, part], with its foot at (x, foot) and drawn at size k. */
export const rects = (l, k, x, foot) => { const v = extra(k); return l.parts.filter((p) => !p.extra || v > 0.5).map((p) => { const dx = p.id === "number" && !p.still ? p.x * v : p.x; return [x + (dx - p.w / 2) * k, foot + (p.y + p.low) * k, x + (dx + p.w / 2) * k, foot + (p.y + p.top) * k, p]; }); };
export const meet = (a, b, room = 0) => a[0] < b[2] + room && b[0] < a[2] + room && a[1] < b[3] + room && b[1] < a[3] + room;
