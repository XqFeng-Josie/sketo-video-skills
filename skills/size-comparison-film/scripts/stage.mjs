// The set. Camera, floor, wall and light never move: whatever is compared is scaled and slid under the camera. So the
// light is the same round a grain of rice and round a mountain, and sizes are true to each other in every picture,
// because everything that is measured stands on one line, square to the lens.
import { Film } from "./blend/scene.mjs";
import { grain, laid, wool } from "./grain.mjs";
import { lathe } from "./kit/hard.mjs";
import { POTS } from "./looks.mjs";
import { decodePng, encodePng } from "./sketo-lint/png.mjs";

const HEX = /^#[0-9a-f]{6}$/i, LENS = 70, POTS_OF = (look) => ({ ...POTS, ...look.pots });
/** W × H: the plane things stand on, in units. foot: how much of it lies below the floor line. tall, wide: how large a thing may get. top: a strip at the upper edge without words or things, where a phone lays its buttons; the floor below is deep for the same reason. */
export const SETS = {
  "16:9": { size: [1920, 1080], W: 3.5556, H: 2, foot: 0.22, tall: 1.14, wide: 2.05, small: 0.46, lineup: 0.64, type: 1, at: 0.4, lead: 0.62, beside: 1.0 },
  "9:16": { size: [1080, 1920], W: 2.1, H: 3.7333, foot: 0.84, top: 0.44, tall: 1.75, wide: 1.5, small: 0.56, lineup: 0.7, type: 0.9, at: 0.24, lead: 0.34, beside: 0.72 },
  "1:1": { size: [1440, 1440], W: 2.45, H: 2.45, foot: 0.3, tall: 1.4, wide: 1.7, small: 0.52, lineup: 0.66, type: 0.88, at: 0.3, lead: 0.42, beside: 0.8 },
};
export const setOf = (format) => { const s = SETS[format], dist = (Math.max(s.W, s.H) * LENS) / 36, eye = s.H / 2 - s.foot; return { ...s, format, dist, eye, line: (eye * 1.15) / (dist + 1.15), left: -s.W / 2, right: s.W / 2, low: -s.foot, high: s.H - s.foot, roof: s.H - s.foot - (s.top ?? 0), px: s.size[1] / s.H }; };
export const WALL = 1.15, STEP = 0.015;
/** Where something y behind the things has to be, to be seen at (x, z) on their plane. And how much bigger it has to be. */
export const behind = (set, x, z, y) => { const k = (set.dist + y) / set.dist; return [x * k, set.eye + (z - set.eye) * k, k]; };

/** A running stitch: short threads in a row, or those of them that `of` picks. */
function stitches(of = () => true) { const list = []; for (let x = -3; x < 3; x += 0.092) if (of(x)) list.push({ profile: [[0, -0.026], [0.0062, -0.022], [0.0062, 0.022], [0, 0.026]], at: [x, -0.002, 0], lean: [0, 90, 0], sides: 10, round: 0.003 }); return lathe(list); }

const grainOf = (g, size = 1) => (g && g[1] ? { bump: { scale: g[0] * size, strength: g[1], distance: g[2] } } : {});

export class Stage {
  constructor({ look, set, fps = 24, seconds, samples = 8, type }) {
    Object.assign(this, { look, set, type });
    const l = look.light; this.film = new Film({ fps, seconds, size: set.size, samples, world: { color: l.sky, strength: l.skyPower }, exposure: l.exposure ?? 0 }); this.grains = new Map();
    this.film.cameraBy(() => ({ loc: [0, -set.dist, set.eye], look: [0, 0, set.eye], lens: LENS }));
    const away = l.way.map((v) => -v * 6); this.film.light({ type: "sun", loc: away, look: [0, 0, 0], energy: l.power, color: l.sun, angle: l.soft });
    for (const f of [l.fill ?? []].flat()) this.film.light({ type: "area", loc: f.at, look: f.look ?? [0, 0, 0.5], energy: f.power, color: f.color, size: f.size ?? 3, shadow: f.shadow });
    this.film.material("floor", { color: look.floor, ...look.ground, ...grainOf(look.grain.floor), ...this.wood(look.floor, "floor") }); this.slab("floor", [40, 40, 1], { along: "x", part: "floor", loc: [0, 12, -1], material: "floor" });
    this.film.material("ink", { color: look.ink, ...look.letter, ...this.wood(look.ink, "letter") }); this.film.material("say", { color: look.say, ...look.letter, ...this.wood(look.say, "letter") });
  }
  /** Bare wood: the grain of one tone as a picture. */
  wood(color, part) { const f = this.look.wool?.[part]; if (f) { if (!this.grains.has("wool")) { this.film.file("wool.png", wool()); this.grains.set("wool", true); } return { height: { image: "wool.png", strength: f.strength, distance: f.distance } }; } const w = this.look.wood?.[part]; if (!w) return {}; const name = `wood-${part}-${color.slice(1)}.png`; if (!this.grains.has(name)) { this.film.file(name, grain(color, { depth: w.depth, rings: w.rings, seed: 1 + (parseInt(color.slice(1), 16) % 89) })); this.grains.set(name, true); } return { image: name }; }
  /** A box; of bare wood, it lies on its grain. */
  slab(id, [w, d, h], { along = "x", part, bevel, turned = 0, ...o }) {
    const g = this.look.wood?.[part] ?? this.look.wool?.[part]; if (!g) return this.film.add({ id, kind: "box", size: [w, d, h], ...(bevel ? { bevel } : {}), ...o });
    const v = [-w / 2, w / 2].flatMap((x) => [-d / 2, d / 2].flatMap((y) => [0, h].flatMap((z) => [x, y, z]))), f = [0, 4, 5, 1, 4, 6, 7, 5, 6, 2, 3, 7, 2, 0, 1, 3, 1, 5, 7, 3, 0, 2, 6, 4], flat = part === "floor" ? Float32Array.from({ length: 16 }, (_, i) => (i % 2 ? v[Math.floor(i / 2) * 3 + 1] : v[Math.floor(i / 2) * 3]) / g.size) : laid(v, { along, size: g.size, shift: turned });
    return this.film.mesh(id, { positions: v, faces: f, sides: 4, uv: flat, smooth: false, ...(bevel ? { bevel } : {}), ...o });
  }
  /** A pot of paint on a thing; the grain keeps its size on small and on large parts. */
  paint(name, size = 1) {
    const step = Math.max(-5, Math.min(5, Math.round(Math.log2(size)))), id = `${name}@${step}`; if (this.film.materials[id]) return id;
    const { look } = this, own = look.paints?.[name], color = own?.color ?? (typeof own === "string" ? own : null) ?? POTS_OF(look)[name] ?? (HEX.test(name) ? name : null); if (!color) throw new Error(`There is no paint called "${name}"`);
    return this.film.material(id, { color, ...look.toy, ...(look.toy.vary ? { vary: { ...look.toy.vary, scale: look.toy.vary.scale * 2 ** step } } : {}), ...(typeof own === "object" ? own : {}), ...grainOf(look.grain.toy, 2 ** step), ...this.wood(color, "toy") });
  }
  /** A thing at height 1 on a root that carries it. tracks: loc, rot, scale, show; joints move by themselves. */
  thing(id, made, tracks, { joint = () => 0, paint } = {}) {
    this.film.add({ id, kind: "group", ...tracks });
    made.parts.forEach((p, k) => {
      const j = p.joint, v = j ? Float32Array.from(p.verts, (x, i) => x - j.at[i % 3]) : p.verts, name = `${id}.${k}`, box = [0, 1, 2].map((a) => { let lo = 1e9, hi = -1e9; for (let i = a; i < v.length; i += 3) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); } return hi - lo; });
      const spin = j ? (t) => { const r = [0, 0, 0], a = j.axis.findIndex((q) => Math.abs(q) > 0.5); r[a] = (j.axis[a] * joint(j, t) * Math.PI) / 180; return r; } : null;
      this.film.mesh(name, { positions: v, faces: p.faces, sides: p.sides, smooth: p.smooth, material: p.image ? this.print(p.image) : p.color ? this.ink(p.color) : this.paint(paint?.[p.paint] ?? p.paint, Math.max(...box)), parent: id, ...(p.uv ? { uv: p.uv } : (this.look.wood ?? this.look.wool)?.toy ? { uv: laid(v, { size: (this.look.wood ?? this.look.wool).toy.size, shift: k * 0.137 + 0.05 }) } : {}), ...(j ? { loc: j.at, rot: spin } : {}) });
    });
    return id;
  }
  /** A picture on a thing. Where it is clear, the thing shows through. */
  print({ name, data, alpha }) {
    const id = `print:${name}`; if (this.film.materials[id]) return id; const { toy } = this.look, m = { rough: Math.max(0.35, toy.rough), spec: 0.3, ...(toy.coat ? { coat: toy.coat * 0.5, coatRough: toy.coatRough } : {}) }; this.film.file(name, Buffer.from(data));
    if (alpha) { const p = decodePng(Buffer.from(data)), q = new Uint8Array(p.data.length); for (let i = 0; i < q.length; i += 4) { q[i] = q[i + 1] = q[i + 2] = p.data[i + 3]; q[i + 3] = 255; } this.film.file(`clear-${name}`, encodePng({ width: p.width, height: p.height, data: q })); m.alpha = `clear-${name}`; } return this.film.material(id, { image: name, ...m });
  }
  ink(color, extra = {}) { const id = `ink${color}`; return this.film.materials[id] ? id : this.film.material(id, { color, ...this.look.letter, ...extra }); }
  words(id, text, size, { material = "ink", align = "center", thick = this.look.thick, parent, ...tracks } = {}) {
    const { mesh, box } = this.type.solid(text, size, { thick, align, round: this.look.round });
    this.film.mesh(id, { positions: mesh.verts, faces: mesh.faces, sides: 3, smooth: true, material, ...(this.look.wool?.letter ? { uv: laid(mesh.verts, { size: this.look.wool.letter.size }) } : {}), ...(parent ? { parent } : {}), ...tracks }); return box;
  }
  /** One colored board of the wall; top(t) is the height at which its edge is seen, deep how many boards stand in front of it. along: the ruler lies on its side. */
  board(id, color, { top, deep, show, along, zero, at = WALL, duck }) {
    const m = `wall${color}`; if (!this.film.materials[m]) this.film.material(m, { color, ...this.look.wall, ...grainOf(this.look.grain.wall), ...this.wood(color, "wall") });
    const high = 9, edge = this.look.edge ?? 0.006; const turned = (Number(id.replace(/\D/g, "")) * 0.377) % 1; if (along) return void this.slab(id, [18, 0.3, high], { along: "z", part: "wall", turned, bevel: edge, material: m, loc: (t) => { const y = at + STEP * deep(t), x = behind(this.set, Math.min(zero(t) + top(t), this.set.right + 2), 0, y)[0]; return [x - 9, y + 0.15, -1]; }, show });
    const loc = (t) => { const y = at + STEP * deep(t), z = behind(this.set, 0, Math.min(top(t), this.set.high + 2), y)[1]; return [0, y + 0.15, z - high]; }; this.slab(id, [18, 0.3, high], { along: "x", part: "wall", turned, bevel: edge, material: m, loc, show });
    if (this.look.stitch) { if (!this.film.materials.thread) this.film.material("thread", { color: this.look.stitch, rough: 0.9, spec: 0.1 }); const seen = (t) => show(t) && top(t) > 0.075, row = (name, c, sink = () => 0) => this.film.mesh(name, { positions: c.verts, faces: c.faces, sides: 3, smooth: true, material: "thread", loc: (t) => { const p = loc(t); return [0, p[1] - 0.15 + sink(t), p[2] + high - 0.045]; }, show: seen });
      if (!duck) row(`${id}.thread`, this.stitches ??= stitches()); else { // the stitches behind words on the wall sink into the felt while the words stand there
        const sets = new Map(); for (let x = -3; x < 3; x += 0.092) { const key = duck.map((d) => (x > d.from && x < d.to ? 1 : 0)).join(""); sets.set(key, [...(sets.get(key) ?? []), x]); }
        for (const [key, xs] of sets) row(`${id}.thread.${key}`, stitches((x) => xs.includes(x)), (t) => 0.014 * Math.max(0, ...duck.map((d, i) => (key[i] === "1" ? d.k(t) : 0))));
      } }
  }
  /** A map pin with its tip on the floor; it keeps its size on the picture while the view widens. */
  pin(id, plan, p) {
    const R = 0.1, L = 0.4, prof = [[0, 0], [0.0025, 0.002]]; for (let k = 1; k < 14; k++) prof.push([0.0025 + (R * Math.cos(-0.95) - 0.0025) * (k / 14) ** 1.12, 0.002 + (L + R * Math.sin(-0.95) - 0.002) * (k / 14)]); for (let k = 0; k <= 22; k++) { const a = -0.95 + ((Math.PI / 2 + 0.95) * k) / 22; prof.push([Math.max(0, R * Math.cos(a)), L + R * Math.sin(a)]); }
    const body = lathe([{ profile: prof, sides: 72, round: 0 }]), eye = lathe([{ profile: Array.from({ length: 13 }, (_, k) => { const a = -Math.PI / 2 + (Math.PI * k) / 12; return [Math.max(0, 0.036 * Math.cos(a)), 0.036 * Math.sin(a)]; }), sides: 40, round: 0, at: [0, -R * 0.74, L] }]), place = (t) => plan.things[p.i].place(t);
    this.film.add({ id, kind: "group", loc: (t) => [place(t).x, 0, Math.max(0.0, p.z(t, place(t).size))], scale: (t) => { const q = p.squash(t); return [p.size * (1 + q), p.size * (1 + q), p.size * (1 - q)]; }, show: p.show });
    for (const [n, m, paint] of [["body", body, this.look.pin ?? "red"], ["eye", eye, "white"]]) this.film.mesh(`${id}.${n}`, { positions: m.verts, faces: m.faces, sides: m.sides, smooth: m.smooth, material: this.paint(paint), parent: id });
  }
}
