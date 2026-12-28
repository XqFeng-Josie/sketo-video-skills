// The director: from screens and matches to a camera plan. It chooses how long each screen gets, what
// the camera looks at, how close it comes and where the frame's edges fall, so that nothing is enlarged
// past its pixels and no line of text is cut through while there is time to read it.
import { edgeFlow, plan, shotAt } from "./camera.mjs";
import { cutText, LIMITS } from "./checks.mjs";
import { ncc, patch } from "./image.mjs";
import { bestCut, cover, detail, grade, REST, WEAK } from "./match.mjs";
import { FORMATS, SpecError } from "./spec.mjs";

const clamp = (v, a, b) => (a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v))), ctr = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2], median = (a) => [...a].sort((p, q) => p - q)[a.length >> 1];
const isPhone = (s) => s.size[1] > s.size[0] * 1.3;
/** Letters on a line of text are about 0.74 of its box, unless the page told us the font size. */
export const letter = (t) => t.size ?? t.h * 0.78;

/** What it costs to put the frame at this view: text cut by its edges, weighted by how big it is on screen. */
export function edgeCost(shot, cx, cy, z, W, H, { sides = "lrtb", bottom = Infinity } = {}) {
  const hw = W / 2 / z, hh = H / 2 / z, U = Math.min(W, H), m = (0.012 * U) / z; let c = 0;
  const L = cx - hw, R = cx + hw, T = cy - hh, B = Math.min(cy + hh, bottom);
  for (const t of shot.texts) {
    const r = t.x + t.w, b = t.y + t.h; if (r < L - m || t.x > R + m || b < T - m || t.y > B + m) continue;
    const w = 0.4 + (letter(t) * z) / U * 40 * ((t.small ??= /^[\d.,:%+-]{1,3}$/.test(t.t)) ? 0.25 : 1), cut = (lo, hi, e) => (lo < e - 0.5 && hi > e + 0.5 ? (Math.min(e - lo, hi - e) > 1.5 ? 1 : 0.5) : lo < e + m && hi > e - m ? 0.3 : 0);
    if (sides.includes("l")) c += w * cut(t.x, r, L); if (sides.includes("r")) c += w * cut(t.x, r, R); if (sides.includes("t")) c += w * cut(t.y, b, T); if (sides.includes("b")) c += w * cut(t.y, b, B);
  }
  return c;
}

/** Views of one screen worth resting on, best first: [{at, z, cost}]. */
export function framings(shot, target, W, H, { keep = 10, near = null, bottom = shot.size[1] } = {}) {
  const [w, h] = [shot.size[0], bottom], U = Math.min(W, H), lo = cover(shot, W, H), hi = Math.max(lo, shot.density * REST), font = median(shot.texts.filter((t) => t.t.length > 2).map(letter).concat(shot.texts.length ? [] : [15])) || 15;
  // close enough to read (body text about 2.4% of the short side), not closer than the target needs
  const read = (0.024 * U) / font, fill = Math.min((0.84 * W) / target[2], (0.8 * H) / target[3]), ideal = clamp(Math.max(Math.min(fill, read * 1.9), read * 0.92), lo, hi), [tx, ty] = ctr(target), out = [];
  for (let i = 0; i < 9; i++) {
    const z = clamp(ideal * 0.62 * 1.075 ** i, lo, hi), hw = W / 2 / z, hh = H / 2 / z; if (out.some((o) => Math.abs(o.z - z) < 1e-6)) continue;
    const xs = new Set(), ys = new Set(); for (let k = -6; k <= 6; k++) { xs.add(clamp(tx + (k * hw) / 9, hw, w - hw)); ys.add(clamp(ty + (k * hh) / 9, hh, h - hh)); }
    // frame edges that fall just clear of a line of text are the interesting ones
    const gap = (0.02 * U) / z; for (const t of shot.texts) { if (t.t.length <= 3) continue; for (const x of [t.x - gap + hw, t.x + t.w + gap - hw, t.x + t.w + gap + hw, t.x - gap - hw]) if (Math.abs(x - tx) < hw * 0.8 && x >= hw - 0.01 && x <= w - hw + 0.01) xs.add(+x.toFixed(1)); for (const y of [t.y - gap + hh, t.y + t.h + gap - hh, t.y + t.h + gap + hh, t.y - gap - hh]) if (Math.abs(y - ty) < hh * 0.8 && y >= hh - 0.01 && y <= h - hh + 0.01) ys.add(+y.toFixed(1)); }
    const side = [...xs].map((x) => [x, edgeCost(shot, x, ty, z, W, H * 1.0, { sides: "lr" })]), base = 1.4 * Math.abs(Math.log(z / ideal)) ;
    const rows = [...ys].map((y) => [y, edgeCost(shot, tx, y, z, W, H, { sides: "tb" })]).sort((p, q) => p[1] - q[1]).slice(0, 26);
    for (const [x] of side.sort((p, q) => p[1] - q[1]).slice(0, 26)) for (const [y] of rows) {
      const whole = target[2] < 1.8 * hw && target[3] < 1.8 * hh && (target[0] < x - hw * 0.93 || target[0] + target[2] > x + hw * 0.93 || target[1] < y - hh * 0.91 || target[1] + target[3] > y + hh * 0.91) ? 1.6 : 0, inX = Math.max(0, Math.min(target[0] + target[2], x + hw) - Math.max(target[0], x - hw)) / Math.min(target[2], 2 * hw), inY = Math.max(0, Math.min(target[1] + target[3], y + hh) - Math.max(target[1], y - hh)) / Math.min(target[3], 2 * hh);
      const c = base + whole + 2.2 * (1 - inX * inY) * 2 + 0.7 * Math.hypot((x - tx) / hw, (y - ty) / hh) + edgeCost(shot, x, y, z * 0.97, W, H) * 0.5 + edgeCost(shot, x, y, z * 1.03, W, H) * 0.5 + (near ? 0.15 * Math.hypot((x - near[0]) / hw, (y - near[1]) / hh) : 0);
      out.push({ at: [x, y], z, cost: c });
    }
  }
  // a small thing in the middle of a bare screen is a dull rest: of the good views, prefer the ones with something round it
  out.sort((p, q) => p.cost - q.cost); out.length = Math.min(out.length, 160); if (shot.pic) for (const o of out) { const hw = W / 2 / o.z, hh = H / 2 / o.z; o.cost += 1.6 * Math.max(0, 1 - detail(shot, [Math.max(0, o.at[0] - hw), Math.max(0, o.at[1] - hh), Math.min(w, 2 * hw), Math.min(h, 2 * hh)]) / 0.12);
    // a bare strip along one side looks like a mistake
    const x0 = Math.max(0, o.at[0] - hw), y0 = Math.max(0, o.at[1] - hh), vw = Math.min(w - x0, 2 * hw), vh = Math.min(h - y0, 2 * hh); for (const r of [[x0, y0, vw, vh * 0.27], [x0, y0 + vh * 0.73, vw, vh * 0.27], [x0, y0, vw * 0.27, vh], [x0 + vw * 0.73, y0, vw * 0.27, vh]]) o.cost += 1.3 * Math.max(0, 1 - detail(shot, r) / 0.02); }
  out.sort((p, q) => p.cost - q.cost); const best = [];
  for (const o of out) { if (!best.some((b) => Math.abs(Math.log(b.z / o.z)) < 0.05 && Math.hypot(b.at[0] - o.at[0], b.at[1] - o.at[1]) < (0.09 * U) / o.z)) best.push(o); if (best.length >= keep) break; }
  return best;
}

/** Share of the smaller box that two boxes have in common. */
const overlap = (a, b) => { const w = Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), h = Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]); return w <= 0 || h <= 0 ? 0 : (w * h) / Math.min(a[2] * a[3], b[2] * b[3]); };
/** The most telling part of a screen away from `seen`, so that a screen entered and left on the same thing still shows its own. */
export function elsewhere(shot, seen, aspect, others = []) {
  // menus and headers that stay put from screen to screen are not what a screen is about
  const look = (q, b) => patch(q.pic.grey, b.map((v) => v * q.pic.k), 32, 32), fixed = (b) => { const t = look(shot, b); return others.some((o) => { if (o.size[0] !== shot.size[0]) return false; const u = look(o, b); return t && u && ncc(t, u) > 0.6; }); };
  const [w, h] = shot.size, all = w * h; let best = null;
  for (const { box: b } of shot.regions) {
    const a = (b[2] * b[3]) / all; if (a < 0.02 || a > 0.45 || overlap(b, seen) > 0.2) continue;
    const words = shot.texts.filter((t) => t.x >= b[0] - 2 && t.y >= b[1] - 2 && t.x + t.w <= b[0] + b[2] + 2 && t.y + t.h <= b[1] + b[3] + 2).length, full = detail(shot, b);
    // ... and near enough to get to without a race
    const wide = Math.min(w, h * aspect) / 1.3, d = Math.hypot(...ctr(b).map((q, i) => q - ctr(seen)[i])), near = 1 / (1 + 1.5 * Math.max(0, d / wide - 0.6));
    const side = near * (b[0] < 2 && b[3] > 0.8 * h ? 0.35 : 1) * (others.length && fixed(b) ? 0.15 : 1), v = side * (0.3 + full) * Math.min(1, a / 0.12) * (1 + 0.12 * Math.min(8, words)) * (1 - 0.25 * Math.min(2, Math.abs(Math.log(b[2] / b[3] / aspect)))); if (!best || v > best.v) best = { v, b };
  }
  return best?.b ?? null;
}

/** The last picture: the product as wide as reads well, cut at a clean line, over the band with the name. */
export function closing(shot, W, H, format, { hero = null, always = 0, least = 0 } = {}) {
  const U = Math.min(W, H), [w, h] = shot.size, font = median(shot.texts.filter((t) => t.t.length > 2).map(letter)) || 15, full = W / w;
  const [b0, b1, bi] = always ? [0, 0, 0] : { "16:9": [0.13, 0.19, 0.145], "9:16": [0.24, 0.37, 0.3], "1:1": [0.2, 0.29, 0.23] }[format];
  const lo = isPhone(shot) && W > H ? H / h : full, read = clamp((0.0185 * U) / font, lo, Math.max(lo, shot.density * REST)); let best = null;
  for (let i = 0; i <= 14; i++) {
    const words = shot.texts.filter((t) => t.t.length > 3), z = clamp(read * 0.72 * 1.05 ** i, lo, Math.max(lo, shot.density * REST)), hw = W / 2 / z, xs = new Set([hw, clamp(w - hw, hw, Math.max(hw, w - hw)), w / 2]), gap = (0.02 * U) / z;
    if (2 * hw >= w - 0.5) { xs.clear(); xs.add(w / 2); } else { for (const t of words) for (const x of [t.x - gap + hw, t.x + t.w + gap - hw, t.x - gap - hw, t.x + t.w + gap + hw]) if (x >= hw && x <= w - hw) xs.add(+x.toFixed(1)); if (hero) xs.add(clamp(hero[0] + hero[2] / 2, hw, w - hw)); }
    for (let b = b0; b <= b1 + 1e-9; b += always ? 1 : 0.005) {
      const vh = (H * (1 - b)) / z, tops = h - vh <= 0 ? [0] : [...new Set([0, h - vh, ...(hero ? [clamp(hero[1] + hero[3] / 2 - vh / 2, 0, h - vh)] : []), ...words.map((t) => t.y - gap).filter((y) => y > 0 && y < h - vh)])]; if (vh > h + 0.5 && !isPhone(shot)) continue;
      for (const x of xs) for (const y0 of tops) {
        if (y0 + vh < Math.min(least, h) - 0.5) continue; const cy = y0 + vh / 2, seen = hero ? (Math.max(0, Math.min(hero[0] + hero[2], x + hw) - Math.max(hero[0], x - hw)) * Math.max(0, Math.min(hero[1] + hero[3], y0 + vh) - Math.max(hero[1], y0))) / (hero[2] * hero[3]) : 1;
        const c = 2.4 * Math.abs(Math.log(z / read)) + (always ? 0 : 14 * Math.abs(b - bi)) + (y0 ? 0.9 : 0) + (x > hw + 1 && 2 * hw < w - 1 ? 0.35 : 0) + 3 * (1 - seen) + 0.8 * edgeCost(shot, x, cy, z, W, H * (1 - b), { sides: y0 ? "lrtb" : "lrb" });
        if (!best || c < best.cost) best = { cost: c, z, x, y0, vh, band: b };
      }
    }
  }
  return best;
}

/** Frame size, and whether the band is there from the start, for these screenshots. */
export function stageFor(spec, shots) {
  const [W, H] = FORMATS[spec.format], need = (w, h) => Math.max(...shots.map((s) => cover(s, w, h) / s.density)), notes = [];
  for (const k of [1, 0.75, 2 / 3]) {
    const w = Math.round((W * k) / 2) * 2, h = Math.round((H * k) / 2) * 2; if (need(w, h) <= REST + 0.001) { if (k < 1) notes.push(`These screenshots are too small for a sharp ${W} x ${H} film, so this one is ${w} x ${h}. Bigger ones (or the running page) would give full size.`); return { W: w, H: h, always: 0, notes }; }
    // a wide screen in a tall frame: a lower picture over a band that is there all the time needs fewer pixels
    if (H >= W) for (const b of spec.format === "9:16" ? [0.16, 0.2, 0.24, 0.28, 0.32] : [0.18, 0.22, 0.26]) if (need(w, Math.round(h * (1 - b))) <= REST + 0.001) { notes.push(`These screenshots don't have enough pixels to fill a ${spec.format} frame top to bottom, so the band with the name is there from the start and the picture above it stays sharp.${k < 1 ? ` The film is ${w} x ${h}.` : ""}`); return { W: w, H: h, always: b, notes }; }
  }
  const worst = shots.map((s) => [s, cover(s, W * 2 / 3, H * 2 / 3) / s.density]).sort((a, b) => b[1] - a[1])[0];
  throw new SpecError([`"${worst[0].id}" is only ${worst[0].px[0]} x ${worst[0].px[1]} pixels: even a ${Math.round(W * 2 / 3)} x ${Math.round(H * 2 / 3)} film would have to enlarge it ${worst[1].toFixed(1)} times and look soft. Take a bigger screenshot (a browser at 200% zoom, or a retina screen), or give the page's address so it can be captured at 4-5x.`]);
}

/** Beats for every screen; a beat is half a second unless the music says otherwise. */
export function beatsFor(shots, groups, pace, seconds, beat) {
  const n = groups.map((g, i) => { const last = i === groups.length - 1, clip = Math.max(0, ...g.map((k) => (shots[k].clip ? shots[k].clip.count / shots[k].clip.fps : 0))); return { b: last ? 7 : (i ? 4 : 5) + 2 * (g.length - 1), min: last ? 6 : Math.max(clip ? Math.ceil(clip / beat - 0.2) : 0, 3 + 2 * (g.length - 1)), max: last ? 8 : (i ? 7 : 7) + 2 * (g.length - 1) }; });
  n.forEach((q, i) => { q.b = Math.max(q.min, Math.min(q.max, i === n.length - 1 ? q.b : Math.round(q.b * pace))); });
  const total = () => n.reduce((s, q) => s + q.b, 0) * beat, order = [...n.keys()].filter((i) => i < n.length - 1), lo = seconds ? seconds - beat / 2 : 9.8, hi = seconds ? seconds + beat / 2 : 15;
  for (let r = 0, go = true; go && r < 60; r++) { go = false; for (const i of order) { if (total() < lo && n[i].b < n[i].max) { n[i].b++; go = true; } else if (total() > hi && n[i].b > n[i].min) { n[i].b--; go = true; } } }
  return n.map((q) => q.b);
}

/**
 * The plan. cuts[k] is the chosen match for shot k (k > 0): {from, to, score, state?}.
 * Returns the film for camera.plan plus what the report needs.
 */
export function direct(spec, shots, cuts, look, opts) {
  // a screen the camera has to race across gets more time, a beat at a time; settle that on quick plans, then polish
  const topOf = (d) => { const U = Math.min(d.st.W, d.st.H); let top = 0, where = 0; for (let f = 0; f < d.st.N - 1; f++) { const v = (edgeFlow(d.st, f, shotAt(d.st, f)) * 1080) / U; if (v > top) { top = v; where = shotAt(d.st, f); } } return { top, where }; };
  let more = {}, best = null; opts = { ...opts, seen: new Map() };
  for (let i = 0; i < 4; i++) {
    const d = attempt(spec, shots, cuts, look, { ...opts, more, tries: 0 }), { top, where } = topOf(d); if (!best || top < best.top - 1) best = { top, more: { ...more } }; if (top <= 80) break;
    const g = d.groups.findIndex((q) => q.includes(where)); more = { ...more, [g]: (more[g] ?? 0) + 1 };
  }
  let d = attempt(spec, shots, cuts, look, { ...opts, more: best.more, tries: 220 }); const t = topOf(d);
  if (t.top > 84) { const g = d.groups.findIndex((q) => q.includes(t.where)), e = attempt(spec, shots, cuts, look, { ...opts, more: { ...best.more, [g]: (best.more[g] ?? 0) + 1 }, tries: 220 }); if (topOf(e).top < t.top) d = e; }
  return d;
}
/** Other ways into the first screen (how far off it starts, up or down, from which side), if the first one drags its edge through text. */
const OPENINGS = [[1, 1, 1], [1, -1, 1], [0.7, 1, 1], [0.7, -1, 1], [1.25, 0.4, 1], [1, 1, -1], [0.7, -1, -1], [0.3, 1, 1]];
function attempt(spec, shots, cuts, look, { stage, beats: clock = null, regionOf, more = {}, tries = 220, seen = new Map(), strict = 1 }) {
  const { W, H, always } = stage, U = Math.min(W, H), bandH = Math.round(H * always), Hv = H - bandH, last = shots.length - 1, beat = 0.5, T = clock ?? ((n) => n * beat);
  const groups = []; shots.forEach((s, k) => { if (k && cuts[k].state && k !== last) groups.at(-1).push(k); else groups.push([k]); });
  const counts = beatsFor(shots, groups, look.pace ?? 1, spec.seconds, beat).map((n, i) => n + (more[i] ?? 0)), at = [0]; for (const c of counts) at.push(at.at(-1) + c);
  const from = [], endT = T(at.at(-1)); groups.forEach((g, i) => { const a = at[i], n = counts[i]; g.forEach((k, j) => { from[k] = T(a + (j ? Math.round((n * j) / g.length) : 0)); }); });
  // the closing view first: it decides how much of the last screen is ever shown
  // ... and enough of it must stay for the last cut to fill the frame
  delete shots[last].bottom; const hero = cuts[last]?.to, room = Math.min(shots[last].density, (shots[last - 1].density * cuts[last].from[2]) / cuts[last].to[2]) * 1.1, end = seen.get("end") ?? closing(shots[last], W, Hv, spec.format, { hero, always, least: Math.max(Hv / room, cuts[last].to[1] + Math.min(cuts[last].to[3], 0.5 * Hv / room), cuts[last].to[1] - (cuts[last].from[1] * cuts[last].to[2]) / cuts[last].from[2] + Hv / room) }) ?? closing(shots[last], W, Hv, spec.format, { hero, always }), z1 = shots[last]; seen.set("end", end); z1.bottom = Math.min(z1.size[1], end.y0 + end.vh);
  const cutAt = cuts.map((c, k) => (k && !groups.some((g) => g.indexOf(k) > 0) ? { ...bestCut(shots[k - 1], shots[k], c.from, c.to, W, Hv), state: false } : null));
  for (let k = 1; k <= last; k++) if (cutAt[k] && !cutAt[k].z) throw new SpecError([`The cut from "${shots[k - 1].id}" to "${shots[k].id}" isn't possible there: ${cutAt[k].needs.join("; ")}.${cuts[k].score < WEAK ? ` The two screens share very little anyway: only ${Math.round(cuts[k].score * 100)}% of the picture would carry across.` : ""} Choose another match from the sheet, change the order, or use a bigger screenshot.`]);
  // what to look at on each screen: what the user named, or what the next cut leaves from
  const rests = groups.slice(0, -1).map((g, i) => { const k = g.at(-1), s = shots[g[0]], next = cuts[g.at(-1) + 1], prev = cuts[g[0]], want = shots[g[0]].show ?? shots[k].show; const again = prev && i && next && overlap(prev.to, next.from) > 0.3 ? elsewhere(s, prev.to, W / Hv, [shots[g[0] - 1], shots[k + 1]].filter((q) => q?.pic && s.pic)) : null, t = want ? regionOf(s, want) : again ? again : next && next.from[2] * next.from[3] < 0.55 * s.size[0] * s.size[1] ? next.from : prev && i ? prev.to : [s.size[0] * 0.2, s.size[1] * 0.12, s.size[0] * 0.6, s.size[1] * 0.6]; const near = next && !again && ctr(next.from), key = JSON.stringify([s.id, t, near]); if (!seen.has(key)) seen.set(key, framings(s, t, W, Hv, { near })); return seen.get(key); });
  const openPick = [0], pick = rests.map(() => 0), cutPick = cutAt.map((c, k) => { if (!c) return 0; const g = groups.findIndex((q) => q[0] === k), zb = g < rests.length ? rests[g][0].z : end.z, za = rests[g - 1][0].z; const ok = c.options.filter((q) => q.score >= c.score * 0.72 && grade(q.score) !== "weak"), o = ok.length ? ok : c.options.filter((q) => q.score >= c.score * 0.82), v = (q) => 1.6 * Math.abs(Math.log((q.z / zb))) + 1.6 * Math.abs(Math.log((q.z * c.r) / za)) - 6 * strict * q.score + 0.3 * edgeCost(shots[k], q.centre[0], q.centre[1], q.z, W, Hv); c.options = o.sort((p, q) => v(p) - v(q)); return 0; });
  const build = () => {
    const keys = [], tl = look.tilt; let sign = 1;
    groups.forEach((g, i) => {
      const k = g[0], s = shots[k], t0 = from[k], t1 = i + 1 < groups.length ? from[groups[i + 1][0]] : endT, len = t1 - t0;
      // leaning brings a corner closer, so the camera leans less where every pixel is already used
      if (cutAt[k]) { const o = cutAt[k].options[cutPick[k]]; sign = -sign; const lean = Math.max(o.z / s.density, (o.z * cutAt[k].r) / shots[k - 1].density) > 0.93 ? 0.35 : 1; keys.push({ t: t0, shot: s.id, at: o.centre, z: o.z, yaw: sign * 4 * tl * lean, pitch: 3 * tl * lean }); }
      if (i < rests.length) {
        const v = rests[i][pick[i]], mid = i ? t0 + 0.46 * len : t0 + 0.6 * len, half = Math.min(0.62, 0.17 * len), next = cuts[g.at(-1) + 1], p = look.push, room = (z) => Math.max(cover(s, W, Hv), Math.min(s.density * REST, z));
        if (!i) { const d = next ? [ctr(next.from)[0] - v.at[0], ctr(next.from)[1] - v.at[1]] : [1, 0], n = Math.hypot(...d) || 1, op = OPENINGS[openPick[0]], reach = (0.34 * U * op[0]) / v.z, u = n > 8 ? [d[0] / n, d[1] / n] : [0.8, -0.6], [ya, pi, ro] = look.open; keys.push({ t: 0, shot: s.id, at: [v.at[0] - op[2] * (u[0] || 0.6) * reach * 1.2, v.at[1] - op[1] * (Math.abs(u[1]) > 0.2 ? u[1] : -0.5) * reach], z: Math.min(room(v.z * 1.1), s.density), yaw: -Math.sign(u[0] || 1) * ya, pitch: pi, roll: -Math.sign(u[0] || 1) * ro }); }
        keys.push({ t: mid - half, shot: s.id, at: v.at, z: room(v.z * (1 - p)), yaw: 0.8 * tl * sign, pitch: 1.4 * tl, dwell: 0.3 }, { t: mid + half, shot: s.id, at: v.at, z: room(v.z * (1 + p)), yaw: 0.4 * tl * sign, pitch: 1.2 * tl, dwell: 0.3 });
      } else keys.push({ t: t0 + settleAfter, shot: s.id, at: [end.x, end.y0 + Hv / 2 / end.z], z: end.z });
    });
    return keys;
  };
  const settleAfter = Math.max(1.4, Math.min(2, (endT - from[last]) * 0.5)), fps = 60;
  const film = { size: [W, Hv], fps, seconds: endT, settle: from[last] + settleAfter, shutter: 0.6, shots: shots.map((s, k) => ({ id: s.id, scale: s.density, from: from[k], to: k < last ? from[k + 1] : 1e6, size: k === last && !always ? [s.size[0], s.bottom] : [...s.size], open: k === last && !always, loose: W > Hv && isPhone(s), state: !!cuts[k]?.state, match: k ? { from: cuts[k].from, to: cuts[k].to } : null, texts: s.texts })) };
  const lost = () => cutAt.reduce((n, q, k) => n + (q?.options.length ? 2 * strict * (q.score - q.options[cutPick[k]].score) : 0), 0);
  const solve = () => plan({ ...film, keys: build() }), cost = (st) => lost() + cutText(st).reduce((n, c) => n + c.weight * c.seconds + (!c.long && c.seconds >= LIMITS.cutError - 0.01 && c.px >= 0.036 * U ? 1.5 : 0), 0) + (st.worst > 0.6 ? st.worst : 0) * 0.2;
  let st = solve(), c = cost(st);
  // try the other framings where the finished move still cuts through text
  const extra = (l, j) => 0.04 * j + 0.2 * ((l[j].cost ?? 0) - (l[0].cost ?? 0));   // ... but not for a much worse view
  let left = tries; for (let round = 0; round < 3 && c > 0.02 && left > 0; round++) for (const [list, sel] of [[rests, pick], [[OPENINGS], openPick], [cutAt.map((q) => q?.options.slice(0, 9) ?? []), cutPick]]) for (let i = 0; i < list.length && c > 0.02; i++) { const was = sel[i]; let best = was; for (let j = 0; j < list[i].length; j++) { if (j === was || left-- <= 0) continue; sel[i] = j; const t = solve(), d = cost(t) + extra(list[i], j); if (d < c - 0.02) { c = d; st = t; best = j; } } sel[i] = best; }
  cutAt.forEach((q, k) => { if (q?.options.length) q.used = q.options[cutPick[k]]; });
  return { film: { ...film, keys: build() }, st, end: { ...end, bandH: always ? bandH : Math.round(Hv - end.vh * end.z), always: !!always }, cutAt, groups, beats: counts, from, seconds: endT, textCost: c };
}
