// What the skill promises, checked on the camera plan before anything is rendered. Every finding is one
// plain sentence with the time, the screen and what to do.
import { apply, edgeFlow, inv, len, magnification, matrix, quad, shotAt, sub } from "./camera.mjs";
import { grade, MOVING, WEAK } from "./match.mjs";

export const LIMITS = { gapPx: 1, stepPx: 1, turnDeg: 3, readSpeed: 6.5, cutSeconds: 0.25, cutError: 0.4, stillSeconds: 0.55, stillFlow: 0.7, holdMin: 1, holdMax: 2.6, fast: 85, smallText: 0.0145, emptySeconds: 0.4 };
const box = (t) => [[t.x, t.y], [t.x + t.w, t.y], [t.x + t.w, t.y + t.h], [t.x, t.y + t.h]];

/**
 * Lines of text the frame's edge cuts through while the picture is slow enough to read (point: at the
 * text itself). Returns [{shot, text, from, seconds, px, edge, weight}].
 */
export function cutText(st, { step = 3, edgeOf = null } = {}) {
  const open = new Map(), out = [], { W, H } = st, U = Math.min(W, H), dt = step / st.fps, close = (k, r) => { if (r.seconds >= LIMITS.cutSeconds) out.push(r); open.delete(k); };
  for (let f = 0; f < st.N - 1; f += step) {
    const k = shotAt(st, f), s = st.shots[k], m = matrix(st, f, k), n = matrix(st, f + 1, k), live = new Set(), q = quad(st, f, k), xs = q.map((p) => p[0]), ys = q.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    (s.texts ?? []).forEach((t, i) => {
      if (t.x > x1 || t.x + t.w < x0 || t.y > y1 || t.y + t.h < y0 || /^[\d.,:%+-]{1,3}$/.test(t.t)) return;
      if (s.open && t.y + t.h > s.size[1] - 0.5) { if (t.y > s.size[1] - 1) return; }
      const p = box(t).map((c) => apply(m, ...c)), L = Math.min(...p.map((v) => v[0])), R = Math.max(...p.map((v) => v[0])), T = Math.min(...p.map((v) => v[1])), B = Math.max(...p.map((v) => v[1])), px = len(sub(p[3], p[0])); if (px < 0.017 * U) return;
      const w = Math.max(0, Math.min(R, W) - Math.max(L, 0)) / (R - L), h = Math.max(0, Math.min(B, H) - Math.max(T, 0)) / (B - T); let edge = null, part = 1;
      if (w > 0 && h > 0) { if (w < 0.985) { edge = L < 0 ? "left" : "right"; part = w; } if (h < 0.82) { edge = T < 0 ? "top" : "bottom"; part = Math.min(part, h); } }
      if (s.open && h > 0 && t.y + t.h > s.size[1] + 0.5) { edge = "bottom"; part = (s.size[1] - t.y) / t.h; }
      // a sliver nobody can recognise, or a hair off the end, doesn't read as cut text
      if (!edge || part * (edge === "left" || edge === "right" ? (R - L) : px) < 0.006 * U) return;
      const c = [t.x + t.w / 2, t.y + t.h / 2], v = len(sub(apply(n, ...c), apply(m, ...c))) * (1080 / U) * (st.fps / 60); if (v > LIMITS.readSpeed) return;
      const id = k + ":" + i; live.add(id); const r = open.get(id) ?? { shot: s.id, text: t.t, from: f / st.fps, seconds: 0, px: 0, edge, weight: 0 }; r.seconds += dt; r.px = Math.max(r.px, px); r.edge = edge; r.long = (r.long ?? true) && H >= W && (edge === "left" || edge === "right") && R - L > 0.7 * W && px < 0.05 * U; r.weight = r.px / U * 30; open.set(id, r);
    });
    for (const [k2, r] of [...open]) if (!live.has(k2)) close(k2, r);
  }
  for (const [k2, r] of [...open]) close(k2, r); void edgeOf; return out;
}

/** Group cut lines into findings: one big line, or several small ones along the same edge. */
export function textFindings(st) {
  const cut = cutText(st), U = Math.min(st.W, st.H), f = [], say = (r) => `"${r.text.length > 34 ? r.text.slice(0, 33) + "…" : r.text}"`;
  // (a line of small print longer than a tall frame is wide can't be whole in it: only noted)
  const held = cut.filter((r) => !r.long && r.seconds >= LIMITS.cutError - 0.01), big = held.filter((r) => r.px >= 0.036 * U), rest = held.filter((r) => r.px < 0.036 * U), by = new Map();
  for (const r of big) f.push({ check: "cut text", t: r.from, shot: r.shot, text: `${r.from.toFixed(1)} s, "${r.shot}": ${say(r)} is cut by the ${r.edge} edge for ${r.seconds.toFixed(1)} s, slow enough to read. Point "show" at a region that has it whole, or one without it.` });
  for (const r of rest) { const k = r.shot + r.edge; by.set(k, [...(by.get(k) ?? []), r]); }
  for (const long of by.values()) { if (long.length >= 3) f.push({ check: "cut text", t: long[0].from, shot: long[0].shot, text: `${long[0].from.toFixed(1)} s, "${long[0].shot}": ${long.length} lines (${long.slice(0, 3).map(say).join(", ")}) are cut by the ${long[0].edge} edge, slow enough to read. Point "show" at another region.` }); }
  return { findings: f, all: cut };
}

const corners = (r) => [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]];
/** Continuity at every cut, from the matrices that are really drawn. */
export function continuity(st) {
  return st.shots.slice(1).map((s, i) => {
    const k = i + 1, c = Math.round(s.from * st.fps), a = (f) => corners(s.match.from).map((p) => apply(matrix(st, f, k - 1), ...p)), b = (f) => corners(s.match.to).map((p) => apply(matrix(st, f, k), ...p)), mid = (q) => [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2], wide = (q) => len(sub(q[1], q[0]));
    const v0 = sub(mid(a(c - 1)), mid(a(c - 2))), vx = sub(mid(b(c)), mid(a(c - 1))), v1 = sub(mid(b(c + 1)), mid(b(c))), want = [(v0[0] + v1[0]) / 2, (v0[1] + v1[1]) / 2], turn = (u, v) => { const d = Math.abs(Math.atan2(u[1], u[0]) - Math.atan2(v[1], v[0])) * 57.29578; return Math.min(d, 360 - d); }, g = (q, p) => (wide(q) / wide(p) - 1) * 100;
    return { cut: `${st.shots[k - 1].id} > ${s.id}`, t: s.from, state: !!s.state, gapPx: +Math.max(...a(c).map((p, j) => len(sub(p, b(c)[j])))).toFixed(2), stepPx: +len(sub(vx, want)).toFixed(3), turnDeg: +(len(vx) > 1 ? turn(vx, want) : 0).toFixed(2), speedPxPerFrame: [v0, vx, v1].map((v) => +len(v).toFixed(2)), zoomPctPerFrame: [g(a(c - 1), a(c - 2)), g(b(c), a(c - 1)), g(b(c + 1), b(c))].map((v) => +v.toFixed(2)) };
  });
}

/** Everything that can be said before rendering. ctx: {cuts (with score), shots (with pictures), end, content(shot, quad) }. */
export function lint(st, { cuts, end, visible, words = [], priv = [] }) {
  const errors = [], notes = [], U = Math.min(st.W, st.H), err = (check, text, t) => errors.push({ check, text, t }), cont = continuity(st);
  for (const c of cont) if (c.gapPx > LIMITS.gapPx || c.stepPx > LIMITS.stepPx || c.turnDeg > LIMITS.turnDeg) err("continuity", `${c.t.toFixed(1)} s, ${c.cut}: the picture jumps (${c.gapPx} px apart, ${c.stepPx} px off its speed, ${c.turnDeg} degrees). If the two regions have different proportions, mark a tighter one that is the same on both screens.`, c.t);
  cuts.forEach((c, k) => { if (!k || c.state) return; const s = st.shots[k], g = grade(c.score), said = `${s.from.toFixed(1)} s, ${st.shots[k - 1].id} > ${s.id}: only ${Math.round(c.score * 100)}% of the picture carries across this cut (${c.what ?? "your match"})`; if (g === "weak") err("weak match", `${said}, so it looks like a jump even though the movement is exact.${c.better ? ` ${c.better}` : " Pick another match from the sheet, change the order, or leave one of the two screens out."}`, s.from); else if (g === "fair") notes.push(`${said}. It works, but it is the softer kind of cut.`); });
  const text = textFindings(st); errors.push(...text.findings); for (const r of text.all) if (!text.findings.some((f) => f.shot === r.shot && Math.abs(f.t - r.from) < 0.3)) notes.push(`${r.from.toFixed(1)} s, "${r.shot}": the ${r.edge} edge cuts "${r.text.slice(0, 40)}" for ${r.seconds.toFixed(1)} s.`);
  // speed: dead stretches, and movement too fast to follow
  const flow = Array.from({ length: st.N - 1 }, (_, f) => edgeFlow(st, f, shotAt(st, f)) * (1080 / U)), settled = flow.findLastIndex((v) => v > LIMITS.stillFlow) + 1; let run = 0;
  for (let f = 0; f <= settled; f++) { if (f < settled && flow[f] < LIMITS.stillFlow) run++; else { if (run / st.fps > LIMITS.stillSeconds) err("still", `${((f - run) / st.fps).toFixed(1)} s, "${st.shots[shotAt(st, f - 1)].id}": the camera stands still for ${(run / st.fps).toFixed(1)} s. Give this screen less time, or a second thing to "show".`, (f - run) / st.fps); run = 0; } }
  const hold = (st.N - 1 - settled) / st.fps; if (hold < LIMITS.holdMin || hold > LIMITS.holdMax) err("end hold", `the last picture stands for ${hold.toFixed(1)} s; it should be ${LIMITS.holdMin}-${LIMITS.holdMax} s.`, settled / st.fps);
  const top = Math.max(...flow), tf = flow.indexOf(top); if (top > LIMITS.fast) err("too fast", `${(tf / st.fps).toFixed(1)} s: the picture moves ${top.toFixed(0)} px a frame, which smears. Give that screen more time or a match nearer the middle.`, tf / st.fps);
  // sharpness, everywhere, at the tightest corner of the frame
  const sharp = st.shots.map((s, k) => { let m = 0, at = 0; for (let f = Math.round(s.from * st.fps); f < Math.min(st.N - 1, Math.round(s.to * st.fps)); f += 2) { const v = magnification(st, f, k) / s.scale; if (v > m) { m = v; at = f / st.fps; } } return { shot: s.id, closest: +m.toFixed(2), at: +at.toFixed(2) }; });
  for (const s of sharp) if (s.closest > MOVING * 1.12) err("soft", `${s.at.toFixed(1)} s, "${s.shot}": enlarged ${s.closest} times, so it looks soft. Use a bigger screenshot or a wider match.`, s.at);
  if (st.worst > 2.5) err("edge", `the frame looks ${st.worst.toFixed(1)} px past the edge of a screenshot.`);
  // small type and empty frames, where the picture rests
  let empty = 0; for (let f = 0; f < settled; f += 6) { const k = shotAt(st, f), v = visible(k, quad(st, f, k)); if (v.content < 0.05) empty += 0.1; else { if (empty >= LIMITS.emptySeconds) err("empty", `${(f / st.fps - empty).toFixed(1)} s, "${st.shots[k].id}": the frame is almost empty for ${empty.toFixed(1)} s. Point "show" at something.`, f / st.fps - empty); empty = 0; } }
  for (const [i, s] of st.shots.entries()) { if (i === st.shots.length - 1) continue; const a = Math.round(s.from * st.fps), b = Math.round(s.to * st.fps); let f = a; for (let j = a; j < b; j++) if (flow[j] < flow[f]) f = j; const m = matrix(st, f, i), sizes = (s.texts ?? []).filter((t) => t.t.length > 2).map((t) => { const p = apply(m, t.x, t.y), q = apply(m, t.x, t.y + (t.size ?? t.h * 0.78)); return p[0] < st.W && p[1] < st.H && p[0] > -20 && p[1] > -20 ? len(sub(q, p)) : 0; }).filter(Boolean).sort((p, q) => q - p); const mid = sizes[Math.floor(sizes.length * 0.4)]; if (mid && mid < LIMITS.smallText * U) err("small type", `${(f / st.fps).toFixed(1)} s, "${s.id}": most of the text is ${mid.toFixed(0)} px high, too small for a phone. Point "show" at a smaller region.`, f / st.fps); }
  for (const p of priv) err("private", p); for (const w of words) err("words", w); void end;
  return { errors: errors.sort((a, b) => (a.t ?? 99) - (b.t ?? 99)), notes, cuts: cont, sharp, flow, hold: +hold.toFixed(2), settled: settled / st.fps };
}
