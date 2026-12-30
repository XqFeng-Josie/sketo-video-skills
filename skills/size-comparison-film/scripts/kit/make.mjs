// A thing from its file to meshes, brought to a height of 1 with its feet on the floor.
import { carved } from "./carve.mjs";
import { beams, frame, lathe, sawn } from "./hard.mjs";
import { cells, field, skin } from "./soft.mjs";
import { stamp } from "../logo.mjs";

export const WAYS = ["shapes", "cells", "sawn", "turned", "bars", "frame", "carved", "mark"];

/** Without a logo a plain picture stands in its place: a sun over a hill, in paint. */
const sawnDot = (m) => { const s = Math.min(m.width, m.height), t = (m.thick ?? s * 0.02) * 0.8, at = (dx, dz, k) => ({ thick: t, round: t * 0.3, turn: m.turn, at: [m.at[0] + dx, m.at[1] - t * k, m.at[2] + dz] }); return [{ paint: "yellow", ...sawn([{ outline: { ring: s * 0.2 }, ...at(s * 0.14, s * 0.12, 1) }]) }, { paint: "sea", ...sawn([{ outline: [[-s * 0.45, -s * 0.36, s * 0.02], [s * 0.45, -s * 0.36, s * 0.02], [s * 0.45, -s * 0.12, s * 0.1], [-s * 0.12, s * 0.08, s * 0.16], [-s * 0.45, -s * 0.1, s * 0.1]], ...at(0, 0, 1.4) }]) }]; };

/** lay: a thing that was made standing on its end is put on its belly, head to the left.
 *  parts: [{ paint, verts, faces, sides, smooth, joint }], box: the size at height 1. `mark` tells where a logo belongs. */
export function make(thing, { fine = 1, logo, lay = false } = {}) {
  const made = [], named = {}, marks = [];
  for (const p of thing.parts) {
    const steps = Math.round((p.fine ?? 160) * fine), base = { paint: p.paint, joint: p.joint, name: p.name };
    if (p.mark) { if (logo) made.push(...stamp(logo, { thick: Math.min(p.mark.width, p.mark.height) * 0.02, ...p.mark })); else if (p.mark.plain !== false) made.push(...sawnDot(p.mark)); marks.push(p.mark); continue; }
    if (p.raw) { made.push({ joint: undefined, ...p.raw }); continue; }
    if (p.carved) { for (const m of carved(p.carved)) made.push({ ...base, ...m }); continue; }
    if (p.sawn) { made.push({ ...base, ...sawn(p.sawn) }); continue; }
    if (p.turned) { made.push({ ...base, ...lathe(p.turned) }); continue; }
    if (p.bars) { made.push({ ...base, ...beams(p.bars) }); continue; }
    if (p.frame) { made.push({ ...base, ...frame(p.frame) }); continue; }
    if (p.cells) { const host = named[p.on]; if (!host) throw new Error(`"on": "${p.on}" is not the name of an earlier part`); const f = cells(host.field, host.mesh, p.cells); made.push({ ...base, ...skin(f, steps) }); continue; }
    if (!p.shapes?.length) throw new Error(`A part needs one of ${WAYS.join(", ")}`);
    const f = field(p), mesh = skin(f, steps); if (p.name) named[p.name] = { field: f, mesh };
    made.push({ ...base, ...mesh });
  }
  if (lay) for (const m of made) for (let i = 0; i < m.verts.length; i += 3) { const [x, y, z] = m.verts.slice(i, i + 3); m.verts[i] = -z; m.verts[i + 1] = -x; m.verts[i + 2] = y; }
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const m of made) for (let i = 0; i < m.verts.length; i += 3) for (let k = 0; k < 3; k++) { const v = m.verts[i + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
  if (thing.parts.some((p) => p.carved)) lo[2] = 0;
  const s = 1 / (hi[2] - lo[2]), z0 = lo[2], flat = (p) => [p[0] * s, p[1] * s, (p[2] - z0) * s];
  for (const m of made) { for (let i = 0; i < m.verts.length; i += 3) { m.verts[i] *= s; m.verts[i + 1] *= s; m.verts[i + 2] = (m.verts[i + 2] - z0) * s; } if (m.joint) m.joint = { ...m.joint, at: flat(m.joint.at) }; }
  return { parts: made, box: [flat(lo), flat(hi)], marks: marks.map((m) => ({ ...m, at: flat(m.at), width: m.width * s, height: m.height * s, thick: (m.thick ?? 0.004) * s })) };
}
