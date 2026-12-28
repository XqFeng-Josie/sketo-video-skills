// The place the work lies in: cloth in its hoop, a table, a wall, a jacket, a frame, and the few things on a sewing table.
import { TAU, box, ellipse, headings, lerp, oval, ovalAt, rng, simplify, through, walk } from "./geo.mjs";
import { addNeedle } from "./needle.mjs";
import { contrast } from "./sketo-lint/color.mjs";
import { cloth as weave, grain, hex, mixHex, plaster, twist, wood } from "./weave.mjs";
import { Film, between, keys, smooth } from "./blend/scene.mjs";

const TURN = 0.13; // how far a thread runs while its two plies go round once
const LONG = [0.09, 0.15, 0.25, 0.42, 0.7, 1.2, 2.4, 6, 16];
const lay = (film, name, s, extra = {}) => { film.file(`${name}.png`, s.color); film.file(`${name}-h.png`, s.height); return film.material(name, { image: `${name}.png`, height: { image: `${name}-h.png`, strength: s.strength, distance: s.distance }, map: { by: "object", scale: 1 / s.tile }, rough: s.rough, spec: 0.12, sheen: s.sheen ?? 0, sheenRough: s.sheenRough ?? 0.5, ...extra }); };

/** A closed line swept round by a closed outline [[outward, up], …]: hoops, rims, handles. */
export function ring(film, id, line, profile, o) { const n = line.length, h = headings(line, true), m = profile.length, area = line.reduce((s, q, i) => s + q[0] * line[(i + 1) % n][1] - line[(i + 1) % n][0] * q[1], 0) > 0 ? 1 : -1; return film.grid(id, { nx: n + 1, ny: m + 1, at: (u, v, i, j) => { const [x, y] = line[i % n], [hx, hy] = h[i % n], [d, z] = profile[(m - j) % m]; return [x + hy * d * area, y - hx * d * area, z]; }, ...o }); }
/** A turned thing: profile [[along, radius], …], lying along x. */
export function turned(film, id, profile, o) { return film.grid(id, { nx: 49, ny: profile.length, at: (u, v, i, j) => { const [x, r] = profile[profile.length - 1 - j], a = -u * TAU; return [x, Math.cos(a) * r, Math.sin(a) * r]; }, ...o }); }
const rounded = (w, h, r, n = 4) => { const p = []; for (const [cx, cy, a0] of [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 90], [-w / 2 + r, -h / 2 + r, 180], [w / 2 - r, -h / 2 + r, 270]]) for (let i = 0; i <= n; i++) { const a = ((a0 + (90 * i) / n) * Math.PI) / 180; p.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } return p; };
const METAL = { brass: { color: "#c79a4b", metal: 0.85, rough: 0.34, spec: 0.5 }, steel: { color: "#d3d6d9", metal: 0.7, rough: 0.2, spec: 0.8 }, copper: { color: "#b5714a", metal: 0.85, rough: 0.38, spec: 0.5 } };

/** Threads as the player wants them: a material for each color and length, so that the twist has its true size on all. */
export function threads(film, id, sewn, look, extra = {}) {
  const list = sewn.map((s) => ({ material: threadMaterial(film, s.thread, s.len, look), points: s.pts, radius: s.r, thin: s.thin ?? 0.3, start: s.start ?? -1, grow: s.grow ?? 0 }));
  if (list.length) film.strands(id, list, { round: 2, ...extra }); return id;
}
function threadMaterial(film, thread, len, look) {
  const s = { thread, len }; let k = LONG.findIndex((v) => s.len <= v * 1.3); if (k < 0) k = LONG.length - 1; const shine = look.shine ?? 0.45, name = `${s.thread}.${k}`; if (!film.materials[name]) film.material(name, { color: look.threads[s.thread] ?? s.thread, rough: s.thread === "gold" && look.metal ? 0.36 : lerp(0.72, 0.38, shine), spec: lerp(0.15, 0.5, shine), sheen: 0.4, sheenRough: 0.35, vary: { scale: 9, amount: 0.09 }, height: { image: "twist.png", strength: 0.62, distance: 0.011 }, map: { scale: [Math.max(1, LONG[k] / TURN), 1, 1] } });
  return name;
}
const strand = (pts, thread, r, o = {}) => ({ pts, thread, r, thin: 0, len: pts.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1], p[2] - pts[i - 1][2]) : 0), 0), ...o });
const at3 = (pts, z) => pts.map(([x, y], i) => [x, y, typeof z === "function" ? z(i / (pts.length - 1)) : z]);

// ---- small things from a sewing table

function scissors(film, { at, turn = 0, open = 0.12, z = 0.06, metal = "brass", size = 1 }) {
  film.add({ id: "scissors", kind: "group", loc: [at[0], at[1], z], rot: [0, 0, turn], scale: size });
  for (const [k, s] of [[0, 1], [1, -1]]) {
    const g = `scissors${k}`; film.add({ id: g, kind: "group", parent: "scissors", rot: [0, 0, s * open], loc: [0, 0, k * 0.055] });
    film.add({ id: `${g}b`, kind: "slab", parent: g, outline: through([[0.02 * s, 1.95], [0.14 * s, 1.1], [0.17 * s, 0.2], [0.12 * s, -0.12], [-0.1 * s, -0.12], [-0.12 * s, 0.1], [-0.02 * s, 0.6]], true, 6)[s > 0 ? "slice" : "reverse"](), thick: 0.05, bevel: 0.012, material: "blade" });
    film.strands(`${g}s`, [{ material: "handle", points: at3(through([[0, -0.05], [-0.1 * s, -0.55], [-0.3 * s, -0.95]], false, 8), 0.03), radius: 0.062, thin: 0, start: -1 }], { parent: g, round: 3 });
    ring(film, `${g}r`, ellipse(-0.42 * s, -1.42, 0.3, 0.46, s * 0.12, 48), rounded(0.13, 0.11, 0.05).map(([a, b]) => [a, b + 0.03]), { parent: g, material: "handle" });
  }
  film.add({ kind: "ball", radius: 0.075, parent: "scissors", scale: [1, 1, 0.45], loc: [0, 0, 0.115], material: "blade" }); film.material("blade", METAL.steel); film.material("handle", METAL[metal]);
}
function spool(film, id, { at, turn = 0, thread, look, z = 0, size = 1 }) {
  film.add({ id, kind: "group", loc: [at[0], at[1], z + 0.56 * size], rot: [0, 0, turn], scale: size }); const P = [[-0.75, 0], [-0.75, 0.5], [-0.72, 0.56], [-0.62, 0.56], [-0.55, 0.42], [0.55, 0.42], [0.62, 0.56], [0.72, 0.56], [0.75, 0.5], [0.75, 0]]; turned(film, `${id}w`, P, { parent: id, material: "spool" });
  if (!film.materials.spool) film.material("spool", { color: "#dcbb8c", rough: 0.5, spec: 0.3, vary: { scale: 5, amount: 0.1 } });
  const wound = []; for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 25; i++) { const x = -0.5 + (i + (layer ? 0.5 : 0)) * 0.0405, r = 0.445 + layer * 0.034; if (x > 0.5) continue; wound.push(strand(Array.from({ length: 25 }, (_, k) => { const a = (k / 24) * TAU; return [x + (k / 24) * 0.04, Math.cos(a) * r, Math.sin(a) * r]; }), thread, 0.0235)); } threads(film, `${id}t`, wound, look, { parent: id });
}
export function needleShape(film, id, o = {}) { // its point at 0,0,0, its eye up along z
  film.add({ id, kind: "group", ...o }); film.add({ kind: "rod", parent: id, radius: 0.004, top: 0.021, length: 1.0, material: "needle" }); film.add({ kind: "rod", parent: id, radius: 0.021, top: 0.0235, length: 0.72, loc: [0, 0, 1.0], material: "needle" });
  ring(film, `${id}e`, ellipse(0, 0, 0.03, 0.13, 0, 32), rounded(0.02, 0.026, 0.009, 2), { parent: id, loc: [0, 0, 1.82], rot: [Math.PI / 2, 0, 0], material: "needle" }); if (!film.materials.needle) film.material("needle", { ...METAL.steel, rough: 0.2 });
}

// ---- where it all lies

export const HOOPS = { "16:9": [6.75, 4.12], "9:16": [4.05, 6.5], "4:5": [4.35, 5.15], "1:1": [4.75, 4.75] }, VIEW = { "16:9": [17.1, 9.62], "9:16": [9.5, 16.9], "4:5": [10.3, 12.9], "1:1": [11, 11] };
/** How much of VIEW is in the last picture: a frame needs its rails, a patch should be large. */
export const CLOSER = { frame: 1.13, wall: 1.13, jacket: 0.74, tote: 0.8 };
export const ENDS = { table: "the hoop lies on the cloth among scissors, a spool and the needle", wall: "the hoop is lifted and hung on a nail", frame: "a wooden frame is set around it", jacket: "it turns out to be on the chest of a denim jacket", tote: "it turns out to be on a canvas bag" };

const LIFT = 0.75; // how far the hoop goes up to its nail
/** P: { look, format, size, seconds, end, close (when the last stitch is done), sewn, view(t), patch?, samples } */
export function stage(P) {
  const { look, format, end } = P, [a, b] = HOOPS[format], ch = rng(P.seed ?? 1), film = new Film({ fps: P.fps ?? 24, seconds: P.seconds, size: P.size, samples: P.samples ?? 8, world: { color: "#dfe7ef", strength: look.dim ? (t) => lerp(0.5, look.dim, smooth((t - P.close + 1.6) / 1.8)) : 0.5 } });
  film.file("twist.png", twist()); const T = P.close, side = look.light?.side ?? -1, worn = end === "jacket" || end === "tote", ground = -0.3;
  const W = weave(look.cloth, 1); lay(film, "cloth", W);
  let root, lie = () => 0;

  if (end === "table") {
    const N = 240, M = Math.round(N * 0.8), sx = 30, sy = 24, wave = Array.from({ length: 9 }, () => [ch() * TAU, ch.of(0.6, 1)]);
    lie = (x, y) => { const q = ovalAt(x, y, a, b), d = (q - 1) * Math.min(a, b) * (1 + 0.25 * Math.abs(Math.cos(Math.atan2(y, x)))), th = Math.atan2(y / b, x / a); if (d <= 0.12) return 0; const out = smooth((d - 0.12) / 1.5), fall = ground * smooth((d - 0.12) / 1.1); let f = 0; [5, 8, 11, 14].forEach((k, i) => { f += Math.sin(th * k + wave[i][0] + d * 0.35 * (i % 2 ? 1 : -1)) * wave[i][1] / (1 + i * 0.5); }); const far = Math.sin(x * 0.42 + y * 0.31 + wave[5][0]) * 0.5 + Math.sin(x * 0.27 - y * 0.55 + wave[6][0]) * 0.5; return fall + out * (0.16 * f * Math.exp(-d * 0.22) + 0.14 * far + 0.12); }; film.grid("cloth0", { nx: N, ny: M, material: "cloth", at: (u, v) => { const x = (u - 0.5) * sx, y = (v - 0.5) * sy; return [x, y, lie(x, y)]; } });
  } else if (end === "wall") {
    lay(film, "wall", look.place?.kind === "wood" ? plaster(mixHex(look.place.color, "#ffffff", 0.25)) : plaster(look.place?.color ?? "#e9e4da")); film.add({ kind: "plane", id: "wall0", size: [44, 44], loc: [0, 0, ground], material: "wall" });
    const hook = b + 1.08, nail = [0, hook + LIFT], tHang = T + 0.15, swing = (t) => (t < tHang + 0.95 ? 0 : 0.028 * Math.exp(-(t - tHang - 0.95) * 1.7) * Math.sin((t - tHang - 0.95) * 5.2));
    film.add({ id: "pivot", kind: "group", loc: (t) => { const up = between(t, tHang - 0.35, tHang + 0.3), down = between(t, tHang + 0.3, tHang + 0.95, (x) => x * x * (3 - 2 * x)); return [nail[0], nail[1] - LIFT * (1 - up), 0.95 * up * (1 - down)]; }, rot: (t) => [0, 0, swing(t)] }); film.add({ id: "work", kind: "group", parent: "pivot", loc: [0, -hook, 0] }); root = "work"; /* while it is sewn it lies where the plan has it: the needle and the camera go by that */ film.rise = (t) => LIFT * between(t, tHang - 0.35, tHang + 0.3);
    film.add({ kind: "rod", id: "nail", radius: 0.05, length: 0.42, loc: [nail[0], nail[1] + 0.03, ground], material: "brass" }); film.add({ kind: "ball", radius: 0.12, scale: [1, 1, 0.4], loc: [nail[0], nail[1] + 0.03, ground + 0.44], material: "brass" });
    threads(film, "cord", [-1, 1].map((s) => strand(at3(through([[s * 0.3, b + 0.42], [s * 0.18, (b + 0.42 + hook) / 2], [s * 0.075, hook - 0.05], [0, hook + 0.07]], false, 8), -0.02), look.threads[look.words] ? look.soft ?? look.words : "snow", 0.034)), look, { parent: root });
    disc(film, a + 0.1, b + 0.1, root);
  } else if (end === "frame") {
    lay(film, "wall", plaster(look.place?.color ?? "#e9e4da")); film.add({ kind: "plane", id: "wall0", size: [44, 44], loc: [0, 0, ground], material: "wall" }); const [w, h] = [a + 0.15, b + 0.1];
    film.add({ kind: "plane", id: "cloth0", size: [w * 2 + 0.6, h * 2 + 0.6], loc: [0, 0, 0], material: "cloth" }); film.add({ kind: "box", id: "board", size: [w * 2 + 0.58, h * 2 + 0.58, 0.24], loc: [0, 0, -0.27], material: "wall" });
    lay(film, "framewood", { ...grain(look.hoop), tile: 1 }, { spec: 0.3, map: { scale: 1 } }); const far = Math.max(...VIEW[format]) * CLOSER.frame * (50 / 36) * 0.33, drop = (t) => lerp(far, 0, between(t, T - 0.15, T + 1.05, (x) => 1 - (1 - x) ** 3)); /* it comes from beside the camera, larger than the picture */ film.add({ id: "frame", kind: "group", loc: (t) => [0, 0, drop(t)], show: (t) => t > T - 0.15 });
    const prof = [[0, 0.02], [0.02, 0.1], [0.06, 0.15], [0.12, 0.17], [0.16, 0.17], [0.18, 0.2], [0.3, 0.235], [0.42, 0.29], [0.48, 0.34], [0.54, 0.365], [0.6, 0.36], [0.65, 0.33], [0.67, 0.28], [0.67, -0.28], [0, -0.28]], run = prof.reduce((l, [d, z], j) => [...l, j ? l[j - 1] + Math.hypot(d - prof[j - 1][0], z - prof[j - 1][1]) : 0], []); // four sides, cut at 45 degrees, the grain along each
    for (const [k, [x0, y0, x1, y1]] of [[-w, -h, w, -h], [w, -h, w, h], [w, h, -w, h], [-w, h, -w, -h]].entries()) { const L = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / L, uy = (y1 - y0) / L; const positions = [], uv = [], faces = []; for (let j = 0; j < prof.length - 1; j++) for (const e of [0, 1]) for (const i of [0, 1]) { const [d, z] = prof[j + e], s = i ? L + d - 0.007 : 0.007 - d; positions.push(x0 + ux * s + uy * d, y0 + uy * s - ux * d, z); uv.push(s / 5.2 + k * 0.37, run[j + e] / 1.35 + k * 0.29); } for (let j = 0; j < prof.length - 1; j++) faces.push(j * 4, j * 4 + 1, j * 4 + 3, j * 4 + 2); film.mesh(`side${k}`, { positions, uv, faces, sides: 4, smooth: false, parent: "frame", material: "framewood" }); }
  } else if (worn) wear(film, P, end, look, ch);

  if (end === "table" || end === "wall") { // the hoop: two rings of bent wood and a brass screw
    lay(film, "hoopwood", wood(look.hoop, { seed: 3, boards: 1, tile: 4 }), { spec: 0.35, rough: 0.42, map: { scale: [3, 0.16, 1] } }); const line = oval(a, b, 240);
    ring(film, "hoop", line, rounded(0.24, 0.5, 0.07, 3).map(([d, z]) => [d + 0.12, z - 0.1]), { parent: root, material: "hoopwood" }); film.material("brass", METAL.brass); film.material("slit", { color: "#2a1d12", rough: 0.9 });
    film.add({ kind: "box", size: [0.055, 0.236, 0.5], loc: [0, b + 0.12, -0.097], material: "slit", parent: root }); for (const s of [-1, 1]) film.add({ kind: "box", size: [0.14, 0.34, 0.36], loc: [s * 0.16, b + 0.36, -0.06], bevel: 0.03, material: "brass", parent: root });
    turned(film, "screw", [[-0.42, 0], [-0.42, 0.045], [0.34, 0.045], [0.36, 0.11], [0.4, 0.125], [0.58, 0.125], [0.62, 0.1], [0.62, 0]], { loc: [0, b + 0.4, -0.04], material: "brass", parent: root });
  }
  threads(film, "sewn", P.sewn, look, root ? { parent: root } : {});
  if (P.drawn?.length) { // the pattern in pencil, each line until it is sewn over
    const c = look.cloth.color; film.material("pencil", { color: contrast("#ffffff", c) > 2.6 ? mixHex("#ffffff", c, 0.5) : mixHex("#2b3a55", c, 0.56), rough: 0.95, spec: 0 }); const groups = new Map(); for (const d of P.drawn) { const k = Math.min(999, Math.ceil(d.gone * 5) / 5); groups.set(k, [...(groups.get(k) ?? []), d]); }
    for (const [k, list] of groups) film.strands(`pencil${k}`, list.map(({ pts, closed }) => ({ material: "pencil", points: simplify(closed ? [...pts, pts[0]] : pts, 0.0012).map(([x, y]) => [x, y, -0.0056]) /* sunk in: a line on the cloth, not a wire */, radius: 0.0084, thin: 0, start: -1 })), { round: 1, ...(k < 999 ? { show: (t) => t < k } : {}), ...(root ? { parent: root } : {}) }); }
  if (P.jobs?.length) addNeedle(film, P.jobs, { material: threadMaterial(film, P.jobs[0].thread, 2.4, look), radius: P.jobs[0].r, needleShape });
  if (end === "table") props(film, P, look, a, b, lie);

  const warm = look.light?.color ?? "#fff1dc", dim = look.dim ? (v) => (t) => v * lerp(1, 0.5, smooth((t - P.close + 1.6) / 1.8)) : (v) => v;
  film.light({ type: "sun", loc: [side * 9, 6.2, 7.4], look: [0, 0, 0], energy: dim(3.15), angle: 0.1, color: warm }); film.light({ type: "area", loc: [side * 9, 6, 7], look: [0, 0, 0], energy: dim(390), size: 4, color: warm }); film.light({ type: "area", loc: [-side * 7, -5, 7], look: [0, 0, 0], energy: 120, size: 7, color: "#dfeaff" });
  if (film.rise) { const follow = (t) => LIFT * between(t, T - 0.2, T + 1.3); film.cameraBy((t) => { const v = P.view(t), y = follow(t); return { ...v, loc: [v.loc[0], v.loc[1] + y, v.loc[2]], look: [v.look[0], v.look[1] + y, v.look[2]] }; }); } else film.cameraBy(P.view); return film;
}

function disc(film, a, b, parent) { const n = 120, m = 14, v = [], f = [], line = oval(a, b, n); for (let j = 0; j <= m; j++) for (let i = 0; i < n; i++) { const r = j / m; v.push([line[i][0] * r, line[i][1] * r, 0]); } for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) f.push(j * n + i, (j + 1) * n + i, (j + 1) * n + ((i + 1) % n), j * n + ((i + 1) % n)); film.mesh("cloth0", { positions: v.flat(), faces: f, sides: 4, material: "cloth", parent }); }

/** What lies round the hoop, where the picture leaves room: scissors, a spool, and the needle at rest with the end of its thread. */
function props(film, P, look, a, b, lie) {
  const on = (x, y, r) => Math.max(...[[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([u, v]) => lie(x + u, y + v))), [[sx, sy, sr], [px, py, pr], [nx, ny, nr], tail] = {
    "16:9": [[a - 0.35, -b + 0.72, 0.72], [-a + 0.35, b - 0.62, 0.5], [-a + 0.2, -b + 0.02, 0.62], [[0.3, 0.35], [1.1, 0.72], [2.1, 0.5], [3, 0.85]]],
    "9:16": [[a - 0.75, -b - 0.6, 0.55], [-a + 0.85, b + 0.8, -0.35], [-a + 1.2, -b - 0.35, -0.42], [[0.5, -0.4], [1.4, -0.1], [2.2, 0.35], [3.2, 0.1]]],
    "4:5": [[a - 0.6, -b - 0.1, 0.62], [-a + 0.55, b + 0.15, 0.55], [-a + 0.75, -b + 0.25, -0.62], [[0.4, 0.3], [1.1, 0.5], [2, 0.3], [2.8, 0.5]]],
    "1:1": [[a - 0.5, -b + 0.5, 0.72], [-a + 0.4, b - 0.35, 0.55], [-a + 0.7, -b + 0.62, -0.72], [[0.3, 0.35], [1, 0.62], [1.8, 0.45], [2.5, 0.7]]] }[P.format];
  scissors(film, { at: [sx, sy], turn: sr + 1.57, metal: look.scissors ?? "brass", size: 0.95, z: on(sx, sy, 0.5) + 0.02 }); spool(film, "spool", { at: [px, py], turn: pr, thread: look.words, look, z: on(px, py, 0.5) - 0.05 }); const over = (pts) => through(pts, false, 10).map(([x, y]) => [x, y, lie(x, y) + 0.025]);
  threads(film, "tail", [strand(over(tail.map(([x, y]) => [px + x, py + y])), look.words, 0.02)], look);
  const c = Math.cos(nr), s = Math.sin(nr), e = [nx + c * 0.92, ny + s * 0.92], z = on(nx, ny, 0.7) + 0.035; needleShape(film, "rest", { loc: [nx - c * 0.92, ny - s * 0.92, z], rot: [0, Math.PI / 2, nr] }); const w = [e, [e[0] + c * 0.3 - s * 0.05, e[1] + s * 0.3 + c * 0.12], [e[0] + c * 0.35 + s * 0.45, e[1] + s * 0.35 - c * 0.4], [e[0] - c * 0.35 + s * 0.62, e[1] - s * 0.35 - c * 0.55], [e[0] - c * 1.0 + s * 0.42, e[1] - s - c * 0.36], [e[0] - c * 1.7 + s * 0.66, e[1] - s * 1.7 - c * 0.6]]; threads(film, "end", [strand(over(w).map((p, i) => (i < 4 ? [p[0], p[1], Math.max(p[2], z - i * 0.01)] : p)), look.words, 0.02)], look);
}

function wear(film, P, end, look, ch) {
  const shape = P.patch, denim = end === "jacket", base = denim ? weave({ weave: "twill", color: look.denim ?? "#2f4b7c", second: "#a9b8cc" }, 5) : weave({ weave: "canvas", color: "#e6dcc6", second: "#ddd2ba" }, 5); lay(film, "base", base); const seam = denim ? "honey" : "snow", th = denim ? { ...look, threads: { ...look.threads, honey: "#d08c33" } } : look, [vw, vh] = VIEW[P.format].map((v) => v * CLOSER[end]), w0 = [ch() * 6, ch() * 6, ch() * 6];
  const drape = (x, y) => 0.1 * Math.sin(x * 0.5 + y * 0.22 + w0[0]) + 0.08 * Math.sin(x * 0.21 - y * 0.6 + w0[1]), top = -0.14; const flat = (x, y) => { const q = smooth((Math.hypot(x, y) - 4) / 4); return top + drape(x, y) * q; };
  film.grid("base0", { nx: 160, ny: 160, material: "base", at: (u, v) => { const x = (u - 0.5) * 34, y = (v - 0.5) * 34; return [x, y, flat(x, y)]; } });
  const lines = [], stitchLine = (p, gap = 0.12, long = 0.2, z = 0.02) => { const q = walk(p, gap + long); for (let i = 1; i < q.length; i++) { const A = q[i - 1], B = [lerp(A[0], q[i][0], long / (gap + long)), lerp(A[1], q[i][1], long / (gap + long))], k = (t) => { const x = lerp(A[0], B[0], t), y = lerp(A[1], B[1], t); return [x, y, flat(x, y) + z + 0.03 * Math.sin(Math.PI * t) - 0.012]; }; lines.push(strand([k(0), k(0.25), k(0.5), k(0.75), k(1)], seam, 0.026, { thin: 0.3 })); } };
  if (denim) { // a chest pocket: its panel, two rows of stitching, rivets, the placket with its buttons
    const w = Math.min(vw * 0.4, 5.6), h = Math.min(vh * 0.41, 5.4), up = h * 0.92, out = [[-w, up], [w, up], [w, -h * 0.62], [w * 0.72, -h], [-w * 0.72, -h], [-w, -h * 0.62]]; film.add({ id: "pocket", kind: "slab", outline: out, thick: 0.09, bevel: 0.03, loc: [0, 0, top - 0.005], material: "base" });
    const inset = (d) => [[-w + d, up - d], [-w + d, -h * 0.62 + d * 0.4], [-w * 0.72 + d * 0.4, -h + d], [w * 0.72 - d * 0.4, -h + d], [w - d, -h * 0.62 + d * 0.4], [w - d, up - d]]; for (const d of [0.16, 0.42]) stitchLine(inset(d), 0.1, 0.2, 0.1); for (const y of [up - 0.62, up - 0.9]) stitchLine([[-w + 0.16, y], [w - 0.16, y]], 0.1, 0.2, 0.1);
    film.material("copper", METAL.copper); for (const s of [-1, 1]) { film.add({ kind: "ball", radius: 0.2, scale: [1, 1, 0.38], loc: [s * (w - 0.3), up - 0.32, top + 0.1], material: "copper" }); film.add({ kind: "ball", radius: 0.085, scale: [1, 1, 0.6], loc: [s * (w - 0.3), up - 0.32, top + 0.17], material: "copper" }); }
    const px = Math.max(w + 1.05, vw * 0.5 - 1.25); if (vw > 12) { stitchLine([[px - 0.55, 17], [px - 0.55, -17]]); stitchLine([[px - 0.3, 17], [px - 0.3, -17]]); for (const y of [2.6, -3.2]) { film.add({ kind: "ball", radius: 0.42, scale: [1, 1, 0.3], loc: [px + 0.55, y, flat(px, y) + 0.08], material: "copper" }); film.add({ kind: "ball", radius: 0.27, scale: [1, 1, 0.2], loc: [px + 0.55, y, flat(px, y) + 0.175], material: "copper" }); } stitchLine([[-px + 0.4, 17], [-px + 0.4, -17]]); stitchLine([[-px + 0.65, 17], [-px + 0.65, -17]]); }
  } else { const w = Math.min(vw * 0.43, 7.2), up = vh * 0.33; for (const y of [up, up + 0.25]) stitchLine([[-17, y + 0.2], [17, y + 0.2]]); for (const s of [-1, 1]) { const x = s * Math.min(w * 0.55, 3.4); film.grid(`strap${s}`, { nx: 8, ny: 60, material: "base", solid: 0.08, at: (u, v) => { const q = v * 14; return [x + (u - 0.5) * 1.15 - s * 0.012 * q * q * 0.4, up - 1.5 + q, flat(x, up - 1.5 + q) + 0.12]; } }); const X = [[x - 0.45, up - 1.36], [x + 0.45, up - 1.36], [x + 0.45, up - 0.4], [x - 0.45, up - 0.4], [x - 0.45, up - 1.36]]; stitchLine(X, 0.08, 0.15, 0.13); stitchLine([X[0], X[2]], 0.08, 0.15, 0.13); stitchLine([X[1], X[3]], 0.08, 0.15, 0.13); } }
  threads(film, "seams", lines, th);
  if (shape) { film.add({ id: "patch", kind: "slab", outline: shape, thick: 0.12, loc: [0, 0, -0.12], material: "cloth" }); film.material("pin", METAL.steel); const q = box([shape]); film.material("pinhead", { color: look.threads.red, rough: 0.25, spec: 0.5, coat: 0.5 });
    for (const [k, r] of [2.35, 0.62].entries()) { // two pins across the edge, drawn out when it is sewn
      const far = shape.reduce((m, p) => (Math.abs(Math.atan2(p[1] - q.cy, p[0] - q.cx) - r) < Math.abs(Math.atan2(m[1] - q.cy, m[0] - q.cx) - r) ? p : m)), T = P.pins + k * 0.4, go = (t) => between(t, T, T + 0.75, (v) => v * v * v), c = Math.cos(r), s = Math.sin(r); film.add({ id: `pin${k}`, kind: "group", loc: (t) => [far[0] + c * go(t) * 8, far[1] + s * go(t) * 8, 0.15 + go(t) * 1.4], rot: [0, 0, r], show: (t) => go(t) < 1 });
      film.add({ kind: "rod", parent: `pin${k}`, radius: 0.016, length: 1.15, loc: [-0.62, 0, -0.11], rot: [0, Math.PI / 2 - 0.12, 0], material: "pin" }); film.add({ kind: "ball", parent: `pin${k}`, radius: 0.105, loc: [0.58, 0, 0.03], material: "pinhead" }); } }
}
export { METAL, strand, at3, keys, mixHex, hex };
