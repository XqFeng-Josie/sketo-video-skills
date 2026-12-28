// Letters as bodies (Rapier 2D deterministic, vendored by the shipped skill, Apache-2.0). Every set glyph is
// a fixed convex hull, so a word that falls bounces on real letters; a key word is one compound body with a
// hull per glyph. While the friend carries or slides a word it is moved on a script; when let go it becomes
// a dynamic body and physics takes over from the scripted pose and velocity.
import RAPIER from "./vendor/rapier2d/rapier.mjs";

export const PX = 40; // pixels per metre (as the shipped skill)
let ready = null;

export async function makeWorld({ glyphs, statics, gravity = 15, air = 1.2 }) {
  if (!ready) ready = RAPIER.init(); await ready;
  const world = new RAPIER.World({ x: 0, y: gravity });
  world.integrationParameters.numSolverIterations = 8;
  const hullDesc = (g, lx = 0, ly = 0, la = 0, fr = 0.6, rest = 0.2) => {
    const a = air * (g.size / 40);
    const pts = new Float32Array(g.hull.flatMap(([x, y]) => { const d = Math.hypot(x, y) || 1; return [(x + (x / d) * a) / PX, (y + (y / d) * a) / PX]; }));
    const d = RAPIER.ColliderDesc.convexHull(pts) ?? RAPIER.ColliderDesc.ball((g.size * 0.25) / PX);
    return d.setTranslation(lx, ly).setRotation(la).setFriction(fr).setRestitution(rest).setDensity(1);
  };
  const ground = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());
  for (const i of statics) { const g = glyphs[i]; world.createCollider(hullDesc(g, g.x / PX, g.y / PX, g.a || 0, 0.7, 0.15), ground); }
  return { world, RAPIER, hullDesc, dt: 1 / 60 };
}

/** A word: glyph ids and their offsets from the word's origin (the mean of their rest centroids). */
export function makeWord(glyphs, ids) {
  const cx = ids.reduce((s, i) => s + glyphs[i].x, 0) / ids.length, cy = ids.reduce((s, i) => s + glyphs[i].y, 0) / ids.length;
  const local = ids.map((i) => [glyphs[i].x - cx, glyphs[i].y - cy, glyphs[i].a || 0]);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  ids.forEach((i, k) => { for (const [hx, hy] of glyphs[i].hull) { x0 = Math.min(x0, local[k][0] + hx); x1 = Math.max(x1, local[k][0] + hx); y0 = Math.min(y0, local[k][1] + hy); y1 = Math.max(y1, local[k][1] + hy); } });
  // the x-height band (where most letters sit) gives the word's working bottom and top for holding it
  return { ids, local, rest: [cx, cy, 0], box: { x0, x1, y0, y1 }, pose: [cx, cy, 0], body: null };
}

export function glyphPoses(word, pose = word.pose, lift = 0) {
  const [x, y, a] = pose, c = Math.cos(a), s = Math.sin(a), out = {};
  word.ids.forEach((i, k) => { const [lx, ly, la] = word.local[k]; out[i] = [x + c * lx - s * ly, y + s * lx + c * ly, a + la, lift]; });
  return out;
}

/** let a word go: it becomes a dynamic body at its pose with this velocity (px/s, rad/s) */
export function release(P, glyphs, word, { vx = 0, vy = 0, w = 0, friction = 0.55, restitution = 0.25, density = 1, damping = [0.12, 0.35] } = {}) {
  const { world, RAPIER, hullDesc } = P, [x, y, a] = word.pose;
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x / PX, y / PX).setRotation(a).setLinvel(vx / PX, vy / PX).setAngvel(w).setLinearDamping(damping[0]).setAngularDamping(damping[1]).setCcdEnabled(true));
  word.ids.forEach((i, k) => { const [lx, ly, la] = word.local[k]; world.createCollider(hullDesc(glyphs[i], lx / PX, ly / PX, la, friction, restitution).setDensity(density), b); });
  word.body = b; word.lastV = [vx, vy];
  return b;
}

/** take a word back from physics (the friend picks it up) */
export function capture(P, word) { if (word.body) { P.world.removeRigidBody(word.body); word.body = null; } }

/** step the world over dt seconds; returns impacts [{ word, e }] (a sharp change in a word's velocity) */
export function step(P, words, seconds) {
  const n = Math.max(1, Math.round(seconds / P.dt)), hits = [];
  P.world.timestep = seconds / n;
  for (let k = 0; k < n; k++) {
    P.world.step();
    for (const w of words) {
      if (!w.body) continue;
      const v = w.body.linvel(), nv = [v.x * PX, v.y * PX], dv = Math.hypot(nv[0] - w.lastV[0], nv[1] - w.lastV[1]);
      if (dv > 70) hits.push({ word: w, e: Math.min(1, dv / 600) });
      w.lastV = nv;
    }
  }
  for (const w of words) if (w.body) { const p = w.body.translation(); w.pose = [p.x * PX, p.y * PX, w.body.rotation()]; }
  return hits;
}

export const speed = (w) => { if (!w.body) return 0; const v = w.body.linvel(); return Math.hypot(v.x, v.y) * PX + Math.abs(w.body.angvel()) * 40; };
