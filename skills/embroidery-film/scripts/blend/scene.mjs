// sketo-shared blend 1.0.0 sha256:0236eaf89a88847b7f8d238f910457028de67bca014d71cdedd78b69504ba59a: copied from skills/_shared; edit there and re-sync
// A film as plain data: shapes, surfaces, lights and a camera, one value a frame. Everything about
// how a picture looks and moves is worked out here; blend/player.py only draws what it is given.
// Units are the scene's own; z is up; times are seconds.
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
/** Starts and stops without a jolt. */
export const smooth = (t) => { const x = clamp(t); return x * x * x * (x * (x * 6 - 15) + 10); };
export const between = (t, a, b, ease = smooth) => ease(clamp((t - a) / (b - a)));
export const mix = (a, b, k) => (Array.isArray(a) ? a.map((v, i) => mix(v, b[i], k)) : a + (b - a) * k);

/** A value that passes through [time, value] pairs and holds at both ends. */
export function keys(list, ease = smooth) {
  list.forEach(([t], i) => { if (i && !(t > list[i - 1][0])) throw new Error(`Keys must be in order: ${list[i - 1][0]} s is followed by ${t} s`); });
  return (t) => {
    if (t <= list[0][0]) return list[0][1];
    for (let i = 1; i < list.length; i++) if (t < list[i][0]) return mix(list[i - 1][1], list[i][1], ease((t - list[i - 1][0]) / (list[i][0] - list[i - 1][0])));
    return list.at(-1)[1];
  };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };

/** Where a point lands on the picture: x and y from 0 to 1 (left to right, top to bottom), and how far away it is. */
export function camera({ loc, look, lens = 50, roll = 0 }, [w, h]) {
  const f = unit(sub(look, loc)); let r = unit(cross(f, [0, 0, 1])), u = cross(r, f);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll), r0 = r; r = r0.map((v, i) => v * c + u[i] * s); u = u.map((v, i) => v * c - r0[i] * s); }
  const half = 18 / lens, hw = w >= h ? half : (half * w) / h, hh = w >= h ? (half * h) / w : half;
  return (p) => { const d = sub(p, loc), far = dot(d, f); return { x: 0.5 + dot(d, r) / far / hw / 2, y: 0.5 - dot(d, u) / far / hh / 2, far, behind: far <= 0 }; };
}

const round = (v) => (Array.isArray(v) ? v.map(round) : typeof v === "number" ? +v.toFixed(6) : v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const f32 = (a) => Buffer.from(a instanceof Float32Array ? a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength) : new Float32Array(a).buffer);

export class Film {
  constructor({ fps = 24, seconds, size = [1920, 1080], samples = 16, world = { color: "#dfe6ee", strength: 0.5 }, exposure = 0 }) {
    if (!(seconds > 0)) throw new Error("A film needs its length in seconds");
    Object.assign(this, { fps, size, samples, exposure, seconds, frames: Math.round(seconds * fps), materials: {}, objects: [], lights: [], files: new Map(), view: null });
    this.world = { color: this.track(world.color), strength: this.track(world.strength) };
  }

  /** A value for every frame. Give a function of the time in seconds, or something that never changes. */
  track(v) {
    if (typeof v !== "function") return v;
    const f = Array.from({ length: this.frames }, (_, n) => round(v(n / this.fps)));
    f.forEach((x, n) => { if ([x].flat(3).some((q) => typeof q === "number" ? !Number.isFinite(q) : q === undefined)) throw new Error(`A track is not a number at frame ${n}`); });
    return f.every((x) => same(x, f[0])) ? f[0] : { f };
  }

  /** keys: [[time, { loc, look, lens, fstop, roll, focus }], …]. What a key leaves out carries on from the one before. */
  camera(list, ease = smooth) {
    let last = { lens: 50, fstop: 0, roll: 0 };
    const full = list.map(([t, k]) => [t, (last = { ...last, ...k })]), get = (name) => keys(full.map(([t, k]) => [t, k[name]]), ease);
    const parts = Object.fromEntries(["loc", "look", "lens", "fstop", "roll"].map((n) => [n, get(n)]));
    this.see = (t) => Object.fromEntries(Object.entries(parts).map(([n, f]) => [n, f(t)]));
    this.view = Object.fromEntries(Object.keys(parts).map((n) => [n, this.track(parts[n])]));
    if (full.every(([, k]) => k.focus != null)) this.view.focus = this.track(get("focus"));
    return this;
  }
  /** Any camera at all: a function of the time that gives { loc, look, lens, fstop, roll }. */
  cameraBy(fn) {
    this.see = (t) => ({ lens: 50, fstop: 0, roll: 0, ...fn(t) });
    this.view = Object.fromEntries(["loc", "look", "lens", "fstop", "roll"].map((n) => [n, this.track((t) => this.see(t)[n])]));
    return this;
  }
  project(point, t) { return camera(this.see(t), this.size)(point); }

  /**
   * How well some words can be read. box: their four corners in the scene, clockwise from the top left (or a function
   * of the time that gives them). Tells for how long they are whole on screen and at least `min` of the picture's
   * height tall, from when, and how tall they get. `inset` keeps them off the very edge.
   */
  reads({ box, min = 0.018, inset = 0.015, from = 0, to = this.seconds }) {
    const seen = [];
    let height = 0;
    for (let n = Math.round(from * this.fps), end = Math.min(this.frames, Math.round(to * this.fps)); n < end; n++) {
      const t = n / this.fps, q = (typeof box === "function" ? box(t) : box).map((p) => this.project(p, t)), tall = (Math.hypot((q[0].x - q[3].x) * this.size[0], (q[0].y - q[3].y) * this.size[1]) + Math.hypot((q[1].x - q[2].x) * this.size[0], (q[1].y - q[2].y) * this.size[1])) / 2 / this.size[1];
      if (q.some((p) => p.behind || p.x < inset || p.x > 1 - inset || p.y < inset || p.y > 1 - inset)) continue;
      height = Math.max(height, tall);
      if (tall >= min) seen.push(n);
    }
    return { seconds: seen.length / this.fps, from: seen.length ? seen[0] / this.fps : null, to: seen.length ? (seen.at(-1) + 1) / this.fps : null, height };
  }

  material(name, m) { this.materials[name] = { ...m, ...(m.color ? { color: this.track(m.color) } : {}), ...(m.over ? { over: { ...m.over, amount: this.track(m.over.amount) } } : {}), ...(m.glow ? { glow: { ...m.glow, strength: this.track(m.glow.strength) } } : {}) }; return name; }
  file(name, data) { this.files.set(name, data); return name; }
  light(l) { this.lights.push(Object.fromEntries(Object.entries(l).map(([k, v]) => [k, this.track(v)]))); return this; }

  /** kind: group, plane, box, slab, ball, rod (and mesh, strands, copies through the helpers below). */
  add(o) {
    if (o.id && this.objects.some((x) => x.id === o.id)) throw new Error(`Two things are called "${o.id}"`);
    this.objects.push(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, ["loc", "rot", "scale", "show"].includes(k) ? this.track(v) : v])));
    return o.id;
  }

  /** A sheet of nx × ny points; at(u, v) gives each its place, u left to right and v bottom to top, from 0 to 1. shapes: more places for the same points, each let in by `amount`. */
  grid(id, { nx, ny, at, shapes = [], ...rest }) {
    const fill = (fn) => { const a = new Float32Array(nx * ny * 3); for (let j = 0, k = 0; j < ny; j++) for (let i = 0; i < nx; i++, k += 3) a.set(fn(i / (nx - 1), 1 - j / (ny - 1), i, j), k); return a; };
    return this.add({ id, kind: "mesh", grid: [nx, ny], verts: this.file(`${id}.f32`, f32(fill(at))), ...(shapes.length ? { shapes: shapes.map((s, i) => ({ verts: this.file(`${id}.s${i}.f32`, f32(fill(s.at))), amount: this.track(s.amount) })) } : {}), ...rest });
  }
  /** Any mesh: positions and faces as flat lists, sides 3 or 4. */
  mesh(id, { positions, faces, sides = 3, uv, ...rest }) {
    return this.add({ id, kind: "mesh", sides, verts: this.file(`${id}.f32`, f32(positions)), faces: this.file(`${id}.u32`, Buffer.from(new Uint32Array(faces).buffer)), ...(uv ? { uv: this.file(`${id}.uv.f32`, f32(uv)) } : {}), ...rest });
  }
  /** Threads and lines: [{ material, points, radius, start, grow, thin }]. Each grows from its first point; `thin` narrows the ends. Without `start` and `grow` it is there from the first picture on. */
  strands(id, list, rest = {}) {
    const names = [...new Set(list.map((s) => s.material))], points = new Float32Array(list.reduce((n, s) => n + s.points.length * 3, 0)), meta = new Float32Array(list.length * 7);
    let at = 0;
    list.forEach((s, i) => { if (s.points.length < 2) throw new Error(`A strand in "${id}" has fewer than two points`); meta.set([names.indexOf(s.material), at, s.points.length, s.radius, (s.start ?? (s.grow ? 0 : -1)) * this.fps, (s.grow ?? 0) * this.fps, s.thin ?? 0], i * 7); for (const p of s.points) points.set(p, 3 * at++); });
    return this.add({ id, kind: "strands", materials: names, points: this.file(`${id}.points.f32`, f32(points)), meta: this.file(`${id}.meta.f32`, f32(meta)), ...rest });
  }
  /** Many of one small thing: [{ material, at, turn, size, start, grow }]. ring: [radius, thickness] of a tiny ring, or ball. */
  copies(id, list, { ring, ...rest } = {}) {
    const names = [...new Set(list.map((s) => s.material))], meta = new Float32Array(list.length * 10);
    list.forEach((s, i) => meta.set([names.indexOf(s.material), ...s.at, ...(s.turn ?? [0, 0, 0]), s.size, (s.start ?? (s.grow ? 0 : -1)) * this.fps, (s.grow ?? 0) * this.fps], i * 10));
    return this.add({ id, kind: "copies", of: ring ? { kind: "ring", major: ring[0], minor: ring[1] } : { kind: "ball", radius: 1 }, materials: names, meta: this.file(`${id}.meta.f32`, f32(meta)), ...rest });
  }

  /** Writes the scene's folder and returns its id: the same id means the same pictures. */
  save(folder) {
    if (!this.view) throw new Error("The film has no camera yet");
    const made = new Set();
    for (const o of this.objects) {
      for (const m of [o.material, ...(o.materials ?? [])]) if (m && !this.materials[m]) throw new Error(`"${o.id ?? o.kind}" is made of "${m}", which isn't one of the materials: ${Object.keys(this.materials).join(", ")}`);
      if (o.parent && !made.has(o.parent)) throw new Error(`"${o.id ?? o.kind}" hangs on "${o.parent}", which has to be added before it`);
      if (o.id) made.add(o.id);
    }
    for (const [name, m] of Object.entries(this.materials)) for (const f of [m.image, m.over?.image, m.over?.mask, m.height?.image, m.alpha]) if (f && !this.files.has(f)) throw new Error(`The material "${name}" uses the picture "${f}", which was never added`);
    const { fps, frames, size, samples, exposure, world, materials, objects, lights } = this;
    const json = JSON.stringify({ version: 1, fps, frames, size, samples, exposure, world, camera: this.view, materials, objects, lights });
    rmSync(folder, { recursive: true, force: true }); mkdirSync(folder, { recursive: true });
    const id = createHash("sha256").update(json);
    for (const [name, data] of this.files) { writeFileSync(join(folder, name), data); id.update(name).update(data); }
    const hex = id.digest("hex");
    writeFileSync(join(folder, "scene.json"), json); writeFileSync(join(folder, "scene.id"), hex);
    return hex;
  }
}
