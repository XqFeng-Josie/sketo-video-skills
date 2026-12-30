// Which story a list tells, and the plan for it: where everything stands, what the camera does, and when.
import { rects, TYPE } from "./label.mjs";
import { LOOKS } from "./looks.mjs";
import { beside } from "./stories/beside.mjs";
import { climb } from "./stories/climb.mjs";
import { clear, margin } from "./stories/common.mjs";
import { lineup, rowScale } from "./stories/lineup.mjs";
import { shelf, shelfScale } from "./stories/shelf.mjs";
import { setOf } from "./stage.mjs";

export const STORIES = { climb: "Climb: each thing makes the last one tiny", "line-up": "Line-up: things of nearly the same size, side by side", beside: "Beside you: one companion next to every thing" };
/** Everything in the picture between two moments, as rectangles. */
function taken(p, from, to) {
  const out = [], { set } = p; for (const t of [from, (from + to) / 2, to]) {
    for (const a of p.things) { if (a.show && !a.show(t)) continue; const c = a.place(t), lift = a.lift?.(t) ?? 0, o = a.item.o; if (lift > 0.5) continue; for (let b = 0; b < o.lo.length; b++) if (o.hi[b] > o.lo[b]) out.push([c.x + o.lo[b] * c.size, lift + (b / o.lo.length) * c.size, c.x + o.hi[b] * c.size, lift + ((b + 1) / o.lo.length) * c.size]); }
    for (const { l, at } of p.labels) { const q = at(t); if (q.k > 0.05) out.push(...rects(l, Math.max(q.k, 0.3), q.x, q.foot)); }
    for (const { i, show } of p.rods) if (show(t)) { const a = p.things[i], c = a.place(t); out.push([c.x + a.item.span[0] * c.size, 0, c.x + a.item.span[1] * c.size, c.size + 0.1]); }
    if (p.pin && p.pin.show(t)) { const c = p.things[p.pin.i].place(t); out.push([c.x - 0.12 * p.pin.size, 0, c.x + 0.12 * p.pin.size, c.size + 0.56 * p.pin.size]); } if (p.fire && t > p.fire.at) { const c = p.things[p.fire.i].place(t); out.push([c.x - 1, 0, c.x + 1, 0.42]); }
  }
  return out.filter((r) => r[2] > set.left && r[0] < set.right);
}
export function plan(film, items, type, you) {
  const set = setOf(film.format), long = items.every((q) => q.way === "length"), tell = { climb, "line-up": long && shelfScale(items, set, type) > rowScale(items, set) * 1.15 ? shelf : lineup, beside }[film.story], p = tell(film, items, set, type, you); p.things.forEach((t, i) => { t.item ??= items[i]; }); Object.assign(p, { set, fps: film.fps ?? 24, seam: LOOKS[film.look].stitch ? 0.036 : 0.014 }); // seam: how far below its edge a wall number starts at least p.notes ??= [];
  for (const [kind, size] of [["title", TYPE.title * 1.25], ["line", TYPE.end]]) { const w = p[kind]; if (!w || w.size) continue; const to = w.to ?? p.seconds - 0.05, from = Math.min(to, w.from + 0.3), r = clear(type, w.words, size * set.type, set, taken(p, from, to), { x: w.x, mid: w.mid, right: set.right - (p.wall.along ? 0.14 : margin(type, p.wall, set, set.high / p.view(to).z)) }); if (r) p[kind] = { ...w, ...r }; else { p.notes.push(`There is no room for ${kind === "line" ? "the closing line" : "the title"} "${w.words.replaceAll("|", " ")}". Make it shorter or leave it out`); p[kind] = null; } }
  return p;
}
