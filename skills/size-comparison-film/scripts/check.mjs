// Looks a plan over before anything is drawn: is every word whole, clear of everything else, large enough and there long
// enough? Does everything stand at one scale? Each problem says when, what, and what to do about it.
import { meet, rects, TYPE } from "./label.mjs";
import { reach } from "./item.mjs";
import { rodBox } from "./stories/common.mjs";

const at = (t) => `${t.toFixed(1)} s`;
/** The words on the wall at one moment, as rectangles [x0, z0, x1, z1] in the picture. */
export function wordsAt(plan, type, t) {
  const { set } = plan, z = plan.view(t).z, out = [], along = plan.wall.along;
  for (const { l, i, at: pose } of plan.labels) { const p = pose(t); if (p.k > 0.12 && p.foot < set.high + 0.3) out.push({ kind: "label", i, k: p.k, foot: p.foot, x: p.x, name: plan.things[i].item.words.name, rects: rects(l, p.k, p.x, p.foot) }); }
  for (const s of plan.signs ?? []) { const p = s.at(t); if (p.k > 0.12) out.push({ kind: "sign", i: s.i, k: p.k, x: p.x, foot: p.z, name: plan.things[s.i].item.words.name, rects: s.list.map((q) => [p.x + q.x * p.k, p.z + (q.y + q.low) * p.k, p.x + (q.x + q.w) * p.k, p.z + (q.y + q.top) * p.k, q]) }); }
  for (const kind of ["title", "line"]) { const w = plan[kind]; if (!w || t < w.from || (w.to != null && t > w.to)) continue; const u = Math.min(1, (t - w.from) / 0.3), x0 = w.align === "center" ? w.x - w.w / 2 : w.x; out.push({ kind, k: u, name: w.text.replaceAll("|", " "), rects: [[x0, w.mid - w.h / 2, x0 + w.w, w.mid + w.h / 2, { size: w.size }]] }); }
  const cap = type.cap * TYPE.mark * set.type; plan.wall.edges.forEach((e, n) => { const top = e.at * z, low = n ? plan.wall.edges[n - 1].at * z : 0, l = type.line(e.mark, TYPE.mark * set.type), w = l.x1 - l.x0; if (along) { const x = along(t) + top; if (x < set.right && top - low > cap * 2.8) out.push({ kind: "mark", name: e.mark, k: 1, rects: [[x - 0.035 - w, set.high - 0.1 - cap, x - 0.035, set.high - 0.1, { size: TYPE.mark * set.type }]] }); } else if (top < set.high && (!n || top - low > cap + 0.12) && top - set.line > cap + plan.seam + 0.03) { const gap = Math.min(0.045, Math.max(plan.seam, (top - set.line - cap) / 2)); out.push({ kind: "mark", name: e.mark, k: 1, rects: [[set.right - 0.1 - w, top - gap - cap, set.right - 0.1, top - gap, { size: TYPE.mark * set.type }]] }); } });
  return out;
}
/** Where the things are at one moment. */
const thingsAt = (plan, t) => plan.things.map((p, i) => ({ i, o: p.item.o, shown: !p.show || p.show(t), lift: p.lift?.(t) ?? 0, ...p.place(t) })).filter((p) => p.shown && p.size > 0.004);
/** Whether a rectangle is behind a thing, and by how much of its area. */
export const hidden = (q, p, room = 0) => { const a = (q[1] - p.lift) / p.size, b = (q[3] - p.lift) / p.size; if (b < 0 || a > 1) return 0; const r = reach(p.o, Math.max(0, a), Math.min(1, b)); if (!r) return 0; const w = Math.min(q[2], p.x + r[1] * p.size + room) - Math.max(q[0], p.x + r[0] * p.size - room), h = Math.min(q[3], p.lift + p.size) - Math.max(q[1], p.lift); return w > 0 && h > 0 ? (w * h) / ((q[2] - q[0]) * (q[3] - q[1])) : 0; };
/** Whether some words have finished coming or going. */
function settled(plan, w, t) { if (w.kind === "mark") return true; if (w.kind === "title" || w.kind === "line") return t > plan[w.kind].from + 0.3 && (plan[w.kind].to == null || t < plan[w.kind].to); const at = w.kind === "label" ? plan.labels.find((q) => q.i === w.i).at : plan.signs.find((q) => q.i === w.i).at, a = at(Math.max(0, t - 0.1)).k, b = at(t + 0.1).k; return Math.abs(a - w.k) < 0.05 * w.k && Math.abs(b - w.k) < 0.05 * w.k; }
export const LEAST = { px: 20, label: 0.8, end: 1.7 };

/** Everything wrong with a plan. rest: what is seen while the picture rests; the rest of the time only the grossest faults count. */
export function inspect(plan, type) {
  const { set, seconds, stops } = plan, bad = [], once = new Set(), add = (key, text) => { if (!once.has(key)) { once.add(key); bad.push(text); } }, short = set.px;
  let bare = 0; const resting = (t) => stops.some((s) => t >= s.arrive + 0.28 && t <= s.leave - 0.02), whole = new Map();
  for (let n = 0, all = Math.round(seconds * 12); n < all; n++) {
    const t = n / 12, list = wordsAt(plan, type, t), things = thingsAt(plan, t), rest = resting(t);
    if (!things.some((p) => p.x - p.o.left * p.size < set.right - 0.1 && p.x + p.o.right * p.size > set.left + 0.1 && Math.max(Math.min(p.size, set.high), (p.o.left + p.o.right) * p.size) * set.px > 60 && p.lift < set.high * 0.8) && t > 0.35 && !(plan.fire && t > plan.fire.go)) { if (++bare > 3) add("empty", `At ${at(t)} there is nothing in the picture.`); } else bare = 0;
    for (const w of list) {
      const key = `${w.kind}/${w.name}`, still = settled(plan, w, t), box = [Math.min(...w.rects.map((r) => r[0])), Math.min(...w.rects.map((r) => r[1])), Math.max(...w.rects.map((r) => r[2])), Math.max(...w.rects.map((r) => r[3]))], inside = box[0] > set.left + 0.02 && box[2] < set.right - 0.02 && box[3] < set.high - 0.015 && box[1] > 0;
      let clear = inside; if (rest && still && w.kind !== "mark") {
        const gone = box[2] < set.left + 0.02 || box[0] > set.right - 0.02; if (!inside && !gone) add(`${key}/out`, `At ${at(t)} "${w.name}" runs out of the picture.`);
        if (box[1] < set.line - 0.004 && !plan.wall.along) { clear = false; add(`${key}/floor`, `At ${at(t)} "${w.name}" sinks behind the floor.`); }
        for (const r of w.rects) for (const p of things) if (!(plan.fire && p.lift > 0 && t > plan.fire.go) && hidden(r, p, 0.004) > 0.03) { clear = false; add(`${key}/behind`, `At ${at(t)} "${r[4]?.text ?? w.name}" (${w.name}) is behind ${plan.things[p.i].item.words.name}.`); }
        for (const { i, show, z } of plan.rods) if (!z && show(t)) { const c = plan.things[i].place(t), bar = rodBox(plan.things[i].item, c.size, c.x); if (w.rects.some((r) => meet(r, bar, -0.002))) { clear = false; add(`${key}/rod`, `At ${at(t)} "${w.name}" runs into the measuring rod of ${plan.things[i].item.words.name}.`); } }
        for (const o of list) if (o !== w && (o.kind === "mark" || list.indexOf(o) < list.indexOf(w))) for (const a of w.rects) for (const b of o.rects) if (meet(a, b, 0.004)) { clear = false; add([key, o.kind + o.name].sort().join("|"), `At ${at(t)} "${a[4]?.text ?? w.name}" (${w.name}) and "${b[4]?.text ?? o.name}" (${o.name}) lie on each other.`); }
        for (const r of w.rects) { const px = r[4].size * w.k * type.cap * short; if (px < LEAST.px * (r[4].extra || ["also", "about", "long"].includes(r[4].id) ? 0.7 : 1)) add(`${key}/small`, `At ${at(t)} "${r[4].text ?? w.name}" (${w.name}) is only ${Math.round(px)} pixels tall.`); }
      } else if (!rest && w.kind === "label") for (const o of list) if (o.kind === "label" && list.indexOf(o) < list.indexOf(w) && w.k > 0.5 && o.k > 0.35) { const hit = w.rects.some((a) => o.rects.some((b) => meet(a, b, -0.05))); if (hit) add([key, o.name, "way"].join("|"), `On the way, at ${at(t)}, "${w.name}" runs over "${o.name}".`); }
      if (clear && w.k > (w.kind === "label" || w.kind === "sign" ? 0.32 : 0.95)) { whole.set(key, (whole.get(key) ?? 0) + 1 / 12); for (const r of w.rects) if (r[4].id === "about" || r[4].id === "also") whole.set(`${key}/${r[4].id}`, (whole.get(`${key}/${r[4].id}`) ?? 0) + 1 / 12); }
    }
  }
  const last = plan.view(seconds - 1 / 24), scale = plan.things.map((p) => [p.item, p.place(seconds - 1 / 24).size / p.item.h]); for (const [q, s] of scale) if (Math.abs(s / last.z - 1) > 1e-4) add(`scale/${q.words.name}`, `${q.words.name} stands at another scale than the rest: ${(s / last.z).toFixed(3)} times.`);
  for (const p of plan.things) { const q = p.item, real = q.way === "height" ? q.h : q.h * (q.span[1] - q.span[0]); if (Math.abs(real / q.metres - 1) > 0.002) add(`true/${q.words.name}`, `${q.words.name} is drawn ${real.toPrecision(4)} m ${q.way === "height" ? "tall" : "long"} and should be ${q.metres.toPrecision(4)} m.`); }
  for (const { i } of [...plan.labels, ...(plan.signs ?? [])]) { const name = plan.things[i].item.words.name, s = Math.max(whole.get(`label/${name}`) ?? 0, whole.get(`sign/${name}`) ?? 0), need = LEAST.label + Math.max(0, name.length - 14) * 0.02; if (s < need - 0.05) add(`time/${name}`, `"${name}" can be read for ${s.toFixed(1)} s only. It needs ${need.toFixed(1)} s: give it "hold" or a longer "beat".`); }
  for (const { i } of [...plan.labels, ...(plan.signs ?? [])]) { const w = plan.things[i].item.words; for (const id of ["about", "also"]) if (w[id] && Math.max(whole.get(`label/${w.name}/${id}`) ?? 0, whole.get(`sign/${w.name}/${id}`) ?? 0) < 0.55) add(`${id}/${w.name}`, `The "${w[id]}" of ${w.name} is never large enough to read. Give the film more room: a shorter name, another "format"${id === "also" ? ', or "second": false' : ""}.`); }
  for (const kind of ["title", "line"]) if (plan[kind]) { const text = plan[kind].text.replaceAll("|", " "), s = whole.get(`${kind}/${text}`) ?? 0, need = Math.min(3, (kind === "line" ? 1.3 : 1) + text.length * 0.02); if (s < need) add(`time/${kind}`, `The ${kind === "line" ? "closing line" : "title"} "${text}" can be read for ${s.toFixed(1)} s only and needs ${need.toFixed(1)} s. Make it shorter.`); if (plan[kind].over > 1.02) add(`fit/${kind}`, `The ${kind === "line" ? "closing line" : "title"} "${text}" doesn't fit. Make it shorter, or break it with |.`); }
  for (const { l, i } of plan.labels) if (l.over > 1.02) add(`fit/${i}`, `The name "${plan.things[i].item.words.name}" is too long for the picture. Make it shorter.`);
  for (const s of plan.notes ?? []) add(s, `${s}.`);
  if (seconds > 34) add("long", `The film would run ${Math.round(seconds)} s. Leave things out, or give some of them "beat": "quick".`);
  return bad;
}

