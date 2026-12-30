// From a plan to a scene: puts everything the plan speaks of on the set, one value a frame.
import { clamp, smooth } from "./blend/scene.mjs";
import { reach } from "./item.mjs";
import { dice } from "./kit/soft.mjs";
import { lathe } from "./kit/hard.mjs";
import { extra, meet, rects, TYPE } from "./label.mjs";
import { count } from "./ruler.mjs";
import { behind, Stage, STEP, WALL } from "./stage.mjs";
import { spring } from "./stories/common.mjs";

/** Wooden flames under a rocket, and a cloud of cotton balls that rolls out and stays. */
function liftOff(stage, plan, look) {
  const { fire } = plan, p = plan.things[fire.i], q = p.item, set = plan.set, size = p.place(fire.at).size, x = p.place(fire.at).x, wide = Math.min(0.2, Math.max(0.05, reach(q.o, 0, 0.06) ? (reach(q.o, 0, 0.06)[1] - reach(q.o, 0, 0.06)[0]) * size : 0.08)), on = (t) => clamp((t - fire.at) / 0.25), drop = (k) => [[0, -1], [0.16 * k, -0.62], [0.42 * k, -0.28], [0.5 * k, -0.08], [0.4 * k, 0], [0, 0]];
  for (const [n, paint, r, long, y] of [["a", "orange", 1, 1, 0], ["b", "yellow", 0.62, 0.66, -0.012]]) { const m = lathe([{ profile: drop(1), sides: 40, round: 0.05 }]); stage.film.mesh(`flame.${n}`, { positions: m.verts, faces: m.faces, sides: m.sides, smooth: m.smooth, material: stage.paint(paint), loc: (t) => [p.place(t).x, y, (p.lift(t) ?? 0) + 0.004], scale: (t) => { const f = on(t) * (1 + 0.12 * Math.sin(t * 43 + r * 5) + 0.07 * Math.sin(t * 71)); return [Math.max(1e-4, wide * r * on(t)), Math.max(1e-4, wide * r * on(t)), Math.max(1e-4, wide * 2.6 * long * f)]; }, show: (t) => t > fire.at && p.lift(t) < set.high + 0.5 }); }
  const roll = dice(7), balls = Array.from({ length: 46 }, (_, i) => { const side = i % 2 ? 1 : -1, far = 0.05 + 0.62 * roll() ** 0.8, r = (0.05 + 0.085 * roll()) * (1.15 - 0.5 * far), born = fire.at + 0.05 + 0.75 * roll() + far * 0.35; return { side, far, r, born, y: -0.16 + 0.42 * roll(), up: 0.35 * roll() * (1 - far * 0.9), slow: 0.9 + 0.7 * roll() }; }), white = stage.film.material("cotton", { color: look.smoke ?? "#F6F3EE", rough: 0.95, spec: 0.1, bump: { scale: 5, strength: 0.35, distance: 0.03 } });
  balls.forEach((b, i) => { const u = (t) => 1 - Math.exp(-Math.max(0, t - b.born) / b.slow), s = (t) => Math.max(1e-4, b.r * Math.min(1, u(t) * 1.6)); stage.film.add({ id: `smoke${i}`, kind: "ball", radius: 1, material: white, loc: (t) => [x + b.side * b.far * u(t) * 1.25, b.y, s(t) * 0.8 + b.up * u(t) * 0.5], scale: (t) => [s(t) * 1.12, s(t) * 1.12, s(t)], show: (t) => t > b.born }); });
}

/** The camera's values, remembered: many tracks ask for the same moment. */
const once = (f) => { const m = new Map(); return (t) => { let v = m.get(t); if (!v) m.set(t, (v = f(t))); return v; }; };

export function build(plan, { look, set = plan.set, type, fps = plan.fps ?? 24, samples = 8 }) {
  const stage = new Stage({ look: plan.way ? { ...look, light: { ...look.light, way: plan.way } } : look, set, fps, seconds: plan.seconds, samples, type }), film = stage.film, view = once(plan.view), { edges, kind } = plan.wall, colors = look.boards, along = plan.wall.along, WALL_AT = plan.wallAt ?? WALL;
  const deep = kind === "even" ? (i) => i : (i, t) => i - count(edges, 1 / view(t).z), zeroAt = (t) => (along ? along(t) : 0);
  // ---- the wall
  const seenAt = (i, t) => edges[i].at * view(t).z, low = (i, t) => (i ? seenAt(i - 1, t) : 0);
  // felt is stitched along its edges: where words stand on the wall, the seam behind them steps back
  const said = look.stitch && !along ? [plan.title, plan.line].filter(Boolean).flatMap((w) => w.text.split("|").map((s, n) => { const l = type.line(s.trim(), w.size), long = l.x1 - l.x0, x0 = w.align === "center" ? w.x - long / 2 : w.x, z = w.mid + w.h / 2 - w.size * (type.cap + n * w.lead), high = type.cap * w.size; return { x0, x1: x0 + long, low: z - 0.3 * high, top: z + high + 0.02, on: w.from + n * 0.09, off: w.to ?? 1e9 }; })) : [];
  const duckOf = (i) => { const wall = behind(set, 0, 0, WALL_AT)[2], seam = (t) => seenAt(i, t) - 0.045, list = said.map((r) => ({ from: r.x0 * wall - 0.05, to: r.x1 * wall + 0.05, k: (t) => { const z = seam(t), near = smooth((Math.min(z - r.low, r.top - z) + 0.02) / 0.02); return near * smooth((t - r.on + 0.02) / 0.15) * (1 - smooth((t - r.off - 0.2) / 0.15)); } })), frames = Math.ceil(plan.seconds * fps); return list.some((d) => { for (let n = 0; n <= frames; n++) if (d.k(n / fps) > 0) return true; return false; }) ? list : undefined; };
  edges.forEach((e, i) => stage.board(`board${i}`, colors[((i % colors.length) + colors.length) % colors.length], { along: !!along, at: WALL_AT, zero: zeroAt, top: (t) => seenAt(i, t), deep: (t) => deep(i, t), duck: said.length ? duckOf(i) : undefined, show: (t) => seenAt(i, t) > -0.2 && low(i, t) < (along ? set.W : set.H) + 0.4 }));
  const beside = (x, t) => { let i = edges.findIndex((e) => zeroAt(t) + e.at * view(t).z > x + 0.004); if (i < 0) i = edges.length - 1; return WALL_AT + STEP * deep(i, t); }; // upright boards lie deeper to the right
  const words = plan.labels, front = (s, t) => { if (along) return WALL_AT; let i = edges.findIndex((e) => e.at * view(t).z >= s - 1e-6); if (i < 0) i = edges.length - 1; return WALL_AT + STEP * deep(i, t); };
  edges.forEach((e, i) => { // each number hangs from its edge, and shrinks away before it meets the board below
    const size = TYPE.mark * set.type, cap = type.cap * size; if (along ? plan.wall.names === false : false) return;
    if (along) { const y0 = set.high - 0.1, g = (t) => clamp((seenAt(i, t) - low(i, t) - cap * 2.6) / 0.05) * (zeroAt(t) + seenAt(i, t) < set.right + 0.01 ? 1 : 0); stage.words(`mark${i}`, e.mark, size, { align: "right", thick: 0.006, loc: (t) => { const y = WALL_AT + STEP * deep(i, t) - 0.004, [X, Z] = behind(set, zeroAt(t) + seenAt(i, t) - 0.035, y0 - cap, y); return [X, y, Z]; }, scale: (t) => Math.max(0.001, g(t) * behind(set, 0, 0, WALL_AT)[2]), show: (t) => g(t) > 0.05 }); return; }
    const free = (t) => seenAt(i, t) - set.line - cap, gap = (t) => clamp(free(t) / 2, plan.seam, 0.045), grow = (t, least) => Math.min(clamp((seenAt(i, t) - low(i, t) - cap - (i ? 0.075 : 0) - least) / 0.045), clamp((free(t) - plan.seam - 0.01 - least) / 0.02));
    let least = 0; for (let k = 0; k < 40; k++) { if (!plan.stops.some((q) => [q.arrive + 0.3, q.leave - 0.05].some((t) => { const v = grow(t, least); return v > 0.05 && v < 0.98; }))) break; least += 0.004; } // while the picture rests a number is all there or not at all
    const l = type.line(e.mark, size), w = l.x1 - l.x0, frames = Math.ceil(plan.seconds * fps) + 1, met = Array.from({ length: frames }, (_, n) => { const t = n / fps, top = seenAt(i, t) - gap(t); if (top < 0 || top > set.high + 0.3) return 0; const box = [set.right - 0.1 - w, top - cap, set.right - 0.1, top]; return words.some((q) => { const p = q.at(t); return p.k > 0.1 && rects(q.l, p.k, p.x, p.foot).some((r) => meet(r, box, 0.003)); }) ? 1 : 0; });
    const wide = met.map((_, n) => Math.max(...met.slice(Math.max(0, n - 2), n + 3))), clear = (t) => { const n = Math.round(t * fps); let sum = 0; for (let k = -2; k <= 2; k++) sum += wide[clamp(n + k, 0, frames - 1)]; return 1 - sum / 5; }, g = once((t) => grow(t, least) * clear(t)); // it ducks when a label slides over it
     stage.words(`mark${i}`, e.mark, size, { align: "right", thick: 0.006, loc: (t) => { const k = g(t), y = WALL_AT + STEP * deep(i, t) - 0.004, [X, Z] = behind(set, set.right - 0.1, Math.min(3, seenAt(i, t) - gap(t) - cap * k), y); return [X, y, Z]; }, scale: (t) => Math.max(0.001, g(t) * behind(set, 0, 0, WALL_AT + STEP * deep(i, t))[2]), show: (t) => g(t) > 0.05 && seenAt(i, t) < set.high + 0.35 });
  });
  // ---- the things
  plan.things.forEach((p, i) => {
    const q = p.item, at = once((t) => ({ y: 0, ...p.place(t) })), far = once((t) => (set.dist + at(t).y) / set.dist), sq = (t) => p.squash?.(t) ?? 0;
    const show = (t) => { const v = at(t); return !(p.show && !p.show(t)) && v.size * set.px > 0.6 && v.x - q.o.left * v.size * 1.05 < set.right + 0.5 && v.x + q.o.right * v.size * 1.05 > set.left - 0.6; };
    stage.thing(`thing${i}`, q.made, { loc: (t) => [at(t).x * far(t), at(t).y, p.lift?.(t) ?? 0], rot: (t) => [0, p.lean?.(t) ?? 0 + 0, (((q.turn ?? 0) + (p.turn?.(t) ?? 0)) * Math.PI) / 180], scale: (t) => { const s = Math.max(1e-6, at(t).size * far(t)), k = sq(t); return k ? [s * (1 + k * 0.5), s * (1 + k * 0.5), s * (1 - k)] : [s, s, s]; }, show }, { paint: q.paint, joint: (j, t) => (j.spin ? p.roll?.(t, j) ?? 0 : j.wave ? j.wave[0] * Math.sin(2 * Math.PI * j.wave[1] * (t - (p.since ?? 0))) * (p.waves ? p.waves(t) : 1) : 0) });
  });
  // ---- shelves, and the signs beside what lies on them
  for (const r of plan.shelves ?? []) film.add({ id: `shelf${r.i}`, kind: "box", size: [r.wide, WALL_AT + 0.05, r.thick], bevel: 0.006, material: stage.paint(look.shelf ?? "wood", 2), loc: (t) => { const [x, z] = r.loc(t); return [x, WALL_AT / 2 - 0.025, z]; }, show: r.show });
  for (const s of plan.signs ?? []) {
    const id = `sign${s.i}`, pose = once(s.at), y = once((t) => beside(pose(t).x, t) - 0.008);
    film.add({ id, kind: "group", loc: (t) => { const p = pose(t), [X, Z] = behind(set, p.x, p.z, y(t)); return [X, y(t), Z]; }, scale: (t) => Math.max(0.001, pose(t).k * behind(set, 0, 0, y(t))[2]) }); for (const p of s.list) stage.words(`${id}.${p.id}`, p.text, p.size, { align: "left", thick: look.thick * 0.8, parent: id, loc: [p.x, 0, p.y], show: (t) => pose(t).k > 0.03 });
  }
  // ---- measuring rods over the things that are measured by their length
  const bar = `rod${look.rod ?? "red"}`; for (const r of plan.rods ?? []) {
    const p = plan.things[r.i], q = p.item, at = once((t) => ({ y: 0, ...p.place(t) })), h = 0.024, id = `rod${r.i}`, size = (t) => clamp(at(t).size * (q.o.left + q.o.right) * 0.6, 0.02, 1), z = (t) => (r.z ? r.z(t) : (q.rodAt ?? 1) * at(t).size + 0.03 + 0.05 * size(t)), grow = (t) => (r.grow ? clamp(r.grow(t), 0.0001, 1) : 1), m = stage.paint(look.rod ?? "red");
    const x0 = (t) => at(t).x + q.span[0] * at(t).size, long = (t) => Math.max(1e-4, (q.span[1] - q.span[0]) * at(t).size), seen = (t) => (r.show?.(t) ?? true) && long(t) > 0.05 && x0(t) < set.right + 0.3 && x0(t) + long(t) > set.left - 0.3 && grow(t) > 0.01;
    film.add({ id: `${id}.bar`, kind: "box", size: [1, 0.02, h], bevel: 0.004, material: m, loc: (t) => [x0(t) + (long(t) * grow(t)) / 2, 0, z(t) + (0.05 * size(t) - h / 2) * 1], scale: (t) => [long(t) * grow(t), 1, Math.max(0.3, size(t))], show: seen });
    for (const [s, n] of [[0, "a"], [1, "b"]]) film.add({ id: `${id}.${n}`, kind: "box", size: [0.018, 0.024, 0.1], bevel: 0.004, material: m, loc: (t) => [x0(t) + long(t) * grow(t) * s + (s ? -1 : 1) * 0.009 * size(t), 0, z(t)], scale: (t) => [Math.max(0.3, size(t)), 1, Math.max(0.3, size(t))], show: seen });
  }
  // ---- labels
  for (const { l, i, at } of plan.labels) {
    const id = `label${i}`, pose = once(at), y = once((t) => front(pose(t).foot + l.low * pose(t).k - 0.03, t) - 0.012), k = (t) => pose(t).k;
    film.add({ id, kind: "group", loc: (t) => { const p = pose(t), [X, Z] = behind(set, p.x, p.foot, y(t)); return [X, y(t), Z]; }, scale: (t) => Math.max(0.001, k(t) * behind(set, 0, 0, y(t))[2]) });
    for (const p of l.parts) {
      const v = (t) => extra(k(t)), visible = (t) => k(t) > 0.04 && pose(t).foot < 4 && Math.abs(pose(t).x) < set.W;
      stage.words(`${id}.${p.id}`, p.text, p.size, { thick: p.extra ? look.thick * 0.6 : look.thick, parent: id, loc: (t) => { const s = Math.max(1e-3, k(t)), own = (front(pose(t).foot + (p.y + p.low) * s - 0.03, t) - 0.012 - y(t)) / s; return [p.id === "number" && !p.still ? p.x * v(t) : p.x, own, p.y]; }, ...(p.extra ? { scale: (t) => Math.max(0.001, v(t)) } : {}), show: (t) => visible(t) && (!p.extra || v(t) > 0.02) });
    }
  }
  // ---- words on the wall
  for (const [id, w] of [["title", plan.title], ["line", plan.line]]) if (w) {
    const top = w.mid + w.h / 2, grow = (t) => (t < w.from ? 0 : spring(t - w.from, 0.13, 2.8)) * (w.to == null || t < w.to ? 1 : 1 - smooth((t - w.to) / 0.35)); w.text.split("|").forEach((s, n, all) => {
      const z = top - w.size * (type.cap + n * w.lead), yy = (t) => (along ? beside(w.align === "center" ? w.x - w.w / 2 : w.x, t) : front(z - w.size * 0.2, t)) - 0.012, g = (t) => (t < w.from ? 0 : spring(t - w.from - n * 0.09, 0.13, 2.8)) * (w.to == null || t < w.to ? 1 : 1 - smooth((t - w.to) / 0.35)); stage.words(`${id}${n}`, s.trim(), w.size, { material: id === "title" ? "ink" : "say", align: w.align, thick: look.thick * 1.25, loc: (t) => { const y = yy(t), [X, Z] = behind(set, w.x, z, y); return [X, y, Z]; }, scale: (t) => Math.max(0.001, g(t) * behind(set, 0, 0, yy(t))[2]), show: (t) => g(t) > 0.01 });
    });
  }
  if (plan.pin) stage.pin("pin", plan, plan.pin);
  if (plan.fire) liftOff(stage, plan, look);
  return stage;
}
