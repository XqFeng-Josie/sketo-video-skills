// The friend's rig in Node: the shared doodle.js (the same file the page draws with) loaded here with a
// stand-in window, so the director can check every drawing before a pixel is painted. fitArms() nudges an arm
// written as an angle until the rig check passes (no arm lying along the body, dress or head), so a pose that
// suits one friend also suits the others.

// doodle.js is a page script: it hangs its exports on window as it loads, and never looks at it again.
const page = {};
const before = globalThis.window;
globalThis.window = page;
try { await import("./doodle.js"); } finally { if (before === undefined) delete globalThis.window; else globalThis.window = before; }
export const DOODLE = page.DOODLE;

/** the friend's geometry for one drawing (feet, limbs, head, spine) and the rig check's findings */
export function geometry(kind, pose, root, U, facing, lag = null, t = 0, b = 0) {
  DOODLE.rigCheck(true); DOODLE.setTime(t, b);
  const g = DOODLE.drawFriend(new DOODLE.Strokes(), kind, Object.assign({}, DOODLE.BASE, pose), root, U, facing, lag ? Object.assign({}, DOODLE.BASE, lag) : null, {});
  return { feet: g.feet, limbs: g.limbs, head: g.head, spine: g.spine, issues: DOODLE.issues() };
}

/** turn an arm written as angles outward (or, raised high, inward) until it stands clear of the body */
export function fitArms(kind, pose, last = false) {
  let p = pose;
  for (let k = 0; k < 10; k++) {
    const is = geometry(kind, p, [0, 0], 1, 1).issues;
    if (!is.length) return p;
    const next = { ...p }; let moved = false;
    for (const side of ["armL", "armR"]) {
      if (!is.some((i) => i.limb === (side === "armL" ? "left arm" : "right arm"))) continue;
      const a = next[side]; if (!a) continue;
      // a hand that can't hold without crossing the body lets go for that drawing (the other hand holds on)
      if (a[0] > 200) {
        const other = next[side === "armL" ? "armR" : "armL"];
        if (!next._flip) { next.elbow = -(next.elbow || 1); next._flip = 1; moved = true; }
        else if (other && other[0] > 200) { next[side] = [64, 26]; moved = true; }
        else if (next._flip === 1) { next.elbow = -(next.elbow || 1); next._flip = 2; next[side] = [64, 26]; moved = true; }
        continue;
      }
      // the nearest angle, out or in, at which this arm stands clear
      const limb = side === "armL" ? "left arm" : "right arm";
      for (const d of [10, -10, 20, -20, 30, -30, 45, -45, 60]) { if (a[0] + d < 0 || a[0] + d > 178) continue; const t = { ...next, [side]: [a[0] + d, a[1]] }; if (!geometry(kind, t, [0, 0], 1, 1).issues.some((i) => i.limb === limb)) { next[side] = t[side]; break; } }
      if (next[side] === a) next[side] = [Math.min(178, a[0] > 105 ? a[0] - 8 : a[0] + 8), a[1]];
      moved = true;
    }
    for (const [limb, knee] of [["left leg", "kneeL"], ["right leg", "kneeR"]]) if (is.some((i) => i.limb === limb)) {
      if (!next["_" + knee]) { next[knee] = -(next[knee] ?? (knee === "kneeL" ? -1 : 1)); next["_" + knee] = 1; moved = true; }
      else if (next.pelvis && next.pelvis[1] > -46) { next.pelvis = [next.pelvis[0], next.pelvis[1] - 3]; moved = true; } // a shallower crouch
    }
    if (!moved) break;
    p = next;
  }
  // still not clear: a hand that holds lets go for this drawing, and its arm is fitted as an angle
  const is = geometry(kind, p, [0, 0], 1, 1).issues;
  if (!is.length || last) return p;
  const next = { ...p };
  for (const side of ["armL", "armR"]) if (is.some((i) => i.limb === (side === "armL" ? "left arm" : "right arm")) && next[side]?.[0] > 200) next[side] = [64, 26];
  return fitArms(kind, next, true);
}
