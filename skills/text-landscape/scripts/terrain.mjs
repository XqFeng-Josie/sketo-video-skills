// Footing on type. Every set glyph's collision hull (convex, taken from its own pixels by the page) is a
// little block of ground. The friend's foot rests on the highest glyph top under the sole that is not
// above the step it can make; between words (a space) it rests on the neighbours. Moving words add their
// posed hulls, so the friend can walk on a word that fell or was laid down as a bridge.

export function polyOf(g, pose) {
  const [x, y, a] = pose || [g.x, g.y, g.a || 0], c = Math.cos(a), s = Math.sin(a);
  return g.hull.map(([hx, hy]) => [x + c * hx - s * hy, y + s * hx + c * hy]);
}

/** top (smallest y) of a convex polygon along the vertical line at x, or null */
function topOf(poly, x) {
  let best = null;
  for (let i = 0; i < poly.length; i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length];
    if ((x < Math.min(ax, bx)) || (x > Math.max(ax, bx)) || ax === bx) continue;
    const y = ay + ((x - ax) / (bx - ax)) * (by - ay);
    if (best === null || y < best) best = y;
  }
  return best;
}

export class Terrain {
  constructor(polys, bucket = 16, sole = 9) {
    this.B = bucket; this.map = new Map(); this.dyn = []; this.sole = sole;
    for (const p of polys) this.add(p, this.map);
  }
  add(p, map) {
    const xs = p.map((q) => q[0]), b0 = Math.floor(Math.min(...xs) / this.B), b1 = Math.floor(Math.max(...xs) / this.B);
    for (let b = b0; b <= b1; b++) { if (!map.has(b)) map.set(b, []); map.get(b).push(p); }
  }
  /** moving words for this moment (their posed hulls) */
  setDynamic(polys) { this.dmap = new Map(); for (const p of polys) this.add(p, this.dmap); }
  tops(x) {
    const out = [], b = Math.floor(x / this.B);
    for (const m of [this.map, this.dmap]) for (const p of m?.get(b) || []) { const y = topOf(p, x); if (y !== null) out.push(y); }
    return out;
  }
  /** the surface at x nearest below yRef - up (a foot can rise `up` px onto it, or step down `down` px) */
  at(x, yRef, up = 30, down = 40) {
    let best = null;
    for (const y of this.tops(x)) if (y >= yRef - up && y <= yRef + down && (best === null || y < best)) best = y;
    return best;
  }
  /** a plant point near x where the ground under the whole sole is letters (no word space) and level (not the
   *  edge of an ascender, so the leg never stands in front of a taller letter) */
  flat(x, yRef, range = 10, half = this.sole + 2) {
    let best = x, bs = 1e9;
    for (let dx = -range; dx <= range; dx += 1) {
      let lo = 1e9, hi = -1e9, ok = true;
      for (let e = -half; e <= half; e += 2) { const y = this.at(x + dx + e, yRef); if (y === null) { ok = false; break; } lo = Math.min(lo, y); hi = Math.max(hi, y); }
      // a taller letter just beside the sole (an ascender) would stand in front of the leg: avoid it
      let tall = 0; if (ok) for (const e of [-half - 10, -half - 5, half + 5, half + 10]) { const y = this.at(x + dx + e, yRef); if (y !== null && y < lo - 5) tall += lo - y; }
      const sc = ok ? hi - lo + Math.abs(dx) * 0.15 + tall * 0.6 : 1e6 + Math.abs(dx);
      if (sc < bs) { bs = sc; best = x + dx; }
    }
    return best;
  }
  /** a foot planted at x stands clear: no taller letter within r on either side (its leg would stand in front of it) */
  safe(x, yRef, r) {
    if (this.at(x, yRef) === null) return false; // over a word space: nothing right under the foot
    const top = this.foot(x, yRef); if (top === null) return false;
    for (let dx = -r; dx <= r; dx += 2) { const y = this.at(x + dx, yRef, 60, 5); if (y !== null && y < top - 4) return false; }
    return true;
  }
  /** the highest point under a sole of half-width `half` centred at x; null if there is nothing under it */
  foot(x, yRef, half = this.sole, up = 30, down = 40) {
    let best = null;
    for (let dx = -half; dx <= half; dx += 1.5) { const y = this.at(x + dx, yRef, up, down); if (y !== null && (best === null || y < best)) best = y; }
    if (best !== null) return best;
    // a word space: rest on the nearest letters either side
    for (let d = half; d < 40; d += 2) { const l = this.at(x - d, yRef, up, down), r = this.at(x + d, yRef, up, down); if (l !== null || r !== null) return l === null ? r : r === null ? l : Math.min(l, r); }
    return null;
  }
}
