// One film from one spec: the moment, the cause, the real line of code, the sweep, the same moment again, the end card.
import { createEngine, clamp, lerp, seg, ease } from "./engine.mjs"; import { createWords } from "./words.mjs"; import { createProps } from "./props.mjs"; import { phrases } from "./breaks.mjs";
import { plan, live, decimals } from "/assets/plan.mjs";

export async function createFilm({ spec, ref, pal, W, H, glyphs, samples }) {
  const PL = plan(spec, ref), { T, words, race: R } = PL, E = await createEngine({ W, H, pal, glyphs, samples }), { THREE, w, h, view, portrait: P } = E, Wd = createWords({ W, H, pal, lang: spec.lang, keep: phrases(spec) });
  const docked = !!R?.unfinished, full = P ? { x0: -4.8, x1: 4.8, y1: 3.7, y0: -8.3 } : { x0: -8.8, x1: 8.8, y1: 1.45, y0: -4.85 }, box = { ...full, y0: docked ? (P ? -5.9 : -3.55) : full.y0, full };
  const before = E.world(), held = E.world(), after = E.world(pal.shadow, 0.26), over = E.world(pal.shadow, 0.3), props = createProps(E, spec, T, box);
  // the line of code
  const SY = P ? -1.4 : docked ? -0.9 : -1.35, { kind, a: A, f1: fA, old, neu, f2: fZ, z: Z } = spec.code, cut = kind === "cut", [nA, nF1, nO, nN, nF2, nZ] = [A, fA, old, neu, fZ, Z].map((x) => [...x].length), len = nA + nF1 + (cut ? nO : nN) + nF2 + nZ, N = kind === "drop" ? len : nF1 + Math.max(nO, nN) + nF2, e2 = clamp((P ? 8.4 : 14.5) / (N * 0.6 + 1.2), 0.44, P ? 1.7 : docked ? 1.5 : 1.9), capY = Math.round(E.project(0, SY - e2 * 0.875 - 0.1, 0.6)[1]) + (P ? 60 : 34);
  // the end card. A long, low hero stands above the words, a compact one beside them.
  const cells = (s) => [...s].reduce((n, c) => n + (/[.,'’]/.test(c) ? 0.5 : 1), 0), long = !P && !docked && !spec.heroUnit && spec.hero && cells(spec.hero) >= 4;
  const dockTop = P ? 1590 : 905, eb = P ? { x: 64, y: docked ? 850 : 1050, w: 952, h: docked ? 740 : 740, max: docked ? 124 : spec.lang === "zh" ? 128 : 144 } : long ? { x: 100, y: 515, w: 1720, h: 485, max: 146 } : { x: 880, y: 90, w: 950, h: (docked ? dockTop - 20 : 1000) - 90, max: spec.lang === "zh" ? 132 : 156, center: true };
  const info = Wd.layout(words, { capY, endBox: eb });
  if (docked) { const bar = Wd.one("", P ? 50 : 44, P ? 64 : 1262, P ? 1618 : 966); words.push({ ...bar, role: "bar", text: "", layer: "o", wiped: true, live: (t) => R.label(t), t: [T.cause + 0.35, 1e9] }); }

  const act = R ? props.race(before, over, R, live, decimals(spec.scene)) : props.moment(before, 0), was = props.moment(held, 1, R), now = props.moment(after, 2, R), why = spec.cause ? props.cause(before, over, act.same ? act.chars : null) : null;
  const strip = new THREE.Group(), ADV = 0.6; over.add(strip);
  const room = P ? 9.4 : 17.8, e1 = Math.min(e2, clamp(room / (len * ADV), P ? 0.44 : 0.4, P ? 0.62 : 0.72)), hold = why?.hero && why.odd === neu;
  const board = E.slab(w + 24, 1, 0.2, 0.06, pal.paper, { r: 0.75, cc: 0.05 }); strip.add(board);
  const run = (s, o = {}) => { const g = new THREE.Group(), q = s ? E.line(s, { size: 1, mono: true, solid: o.solid ?? 0.03, weight: o.weight ?? "m", color: o.color ?? pal.ink }) : null; if (q) g.add(q); strip.add(g); return g; };
  const quiet = E.mix(pal.ink, pal.paper, 0.26), gA = run(A, { color: quiet }), gZ = run(Z, { color: quiet }), gN = run(neu, { solid: 0.16, weight: "b", color: pal.accent }), gO = run(old, { solid: cut ? 0.16 : 0.08, weight: "b", color: pal.ink }), [f1, f2] = [fA, fZ].map((x) => run(x, { color: quiet })), [F1, F2] = [fA, fZ].map((x) => run(x, { solid: 0.16, weight: "b", color: pal.accent }));
  const bar = (c) => { const q = E.slab(1, 1, 0.05, 0.01, c, { b: 0.005 }); strip.add(q); return q; }, tile = kind === "close" && !old.trim() && nO ? bar(E.mix(pal.ink, pal.paper, 0.62)) : null, strike = kind === "drop" ? bar(pal.ink) : null;
  const sweepE = (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2); let sy = 99, half = 1;
  T.rise = T.up + 0.42;
  function stripAt(t) {
    const inn = ease.out5(seg(t, T.strip, T.strip + 0.9)), zm = ease.io(seg(t, T.zoom, T.zoom + 0.95)) - ease.io(seg(t, T.up - 0.15, T.up + 0.42)), em = lerp(e1, e2, zm), bh = lerp(P ? 1.5 : 1.35, e2 * 1.75, zm); half = bh / 2; const hi = h / 2 + 1.4, lo = -h / 2 - 1.4;
    sy = t < T.up ? SY : t < T.rise ? lerp(SY, lo, ease.io(seg(t, T.up, T.rise))) : t < T.sweep ? lerp(lo, hi, ease.io(seg(t, T.rise, T.sweep))) : lerp(hi, lo, sweepE(seg(t, T.sweep, T.swept)));
    strip.visible = t > T.strip && t < T.swept; strip.position.set((1 - inn) * (w + 16), sy, 0.6); board.scale.y = bh;
    // the line as it was; then the old part goes, the gap opens, closes or changes width, and the new part drops in
    const d = seg(t, T.seat - 0.38, T.seat), g = cut ? nO * (1 - ease.io(seg(t, T.seat + 0.15, T.seat + 0.7))) : kind === "insert" ? nN * ease.outBack(seg(t, T.seat - 0.75, T.seat - 0.3), 1.05) : kind === "close" ? lerp(nO, nN, ease.in(seg(t, T.seat - 0.42, T.seat))) : lerp(nO, nN, ease.io(seg(t, T.seat - 0.75, T.seat - 0.3))), gapW = g * ADV, fixed = len - (cut ? nO : nN), fw = (nF1 + nF2) * ADV + gapW, centre = lerp((fixed * ADV + gapW) / 2, kind === "drop" ? len * ADV / 2 : nA * ADV + fw / 2, len * ADV * e1 > room + 0.4 ? 1 : zm);
    const put = (q, x) => { q.scale.setScalar(em); q.position.set((x - centre) * em, -0.36 * em, 0.2); }, xF = nA * ADV, xG = xF + nF1 * ADV, on = t >= T.seat, rise = ease.out(seg(t, T.seat, T.seat + 0.25)), hop = kind === "line" ? Math.sin(Math.PI * seg(t, T.seat, T.seat + 0.4)) * 0.8 : 0; put(gA, 0); put(gN, xG); put(gO, xG); put(gZ, xG + gapW + nF2 * ADV);
    for (const [q, x, lit] of [[f1, xF, false], [F1, xF, true], [f2, xG + gapW, false], [F2, xG + gapW, true]]) { put(q, x); q.visible = lit === on; if (lit) { q.scale.z = em * Math.max(0.05, rise); q.position.z += hop; } }
    if (cut) { const k = ease.in(seg(t, T.seat - 0.1, T.seat + 0.6)); gO.visible = k < 1; gO.position.z += Math.sin(Math.PI * Math.min(1, k * 2)) * 0.5 + 0.4 * (k > 0); gO.position.y -= k * 9; gO.rotation.z = -k * 0.35; }
    else { const k = ease.in(seg(t, T.seat - 1.0, T.seat - 0.4)); gO.visible = k < 1; gO.position.z += Math.sin(Math.PI * Math.min(1, k * 2)) * 0.4 + 0.4 * (k > 0); gO.position.y -= k * 9; gO.rotation.z = -k * 0.3; }
    if (tile) { tile.visible = g > 0.02 && zm > 0.02 && !on; tile.scale.set(Math.max(0.01, gapW * em * 0.9), Math.max(0.01, em * 1.02 * Math.min(1, zm * 1.4)), 1); tile.position.set((xG + gapW / 2 - centre) * em, 0, 0.2); }
    if (strike) { const k = ease.io(seg(t, T.seat - 0.35, T.seat + 0.15)), wd = len * ADV * em * k; strike.visible = k > 0.01; strike.scale.set(Math.max(0.01, wd), em * 0.13, 1); strike.position.set(-centre * em + wd / 2, -0.06 * em, 0.24); }
    { gN.visible = t >= T.seat - 0.38; const k = ease.in(d); const g2 = hold ? 1 : 0.35 + 0.65 * ease.out(clamp(d * 1.6)); gN.scale.setScalar(em * g2); gN.position.x += (1 - g2) * nN * ADV * em / 2; gN.position.y += (1 - k) * (hold ? 0 : half + 0.35); gN.position.z += (1 - k) * 2; if (hold) gN.visible = t >= T.seat; }
    return { em, x: gN.position.x + strip.position.x, y: sy - 0.36 * em, z: 0.8 };
  }
  // the odd piece waits alone, then drops into the line, or leaves if it isn't what was added
  const heroPiece = why?.hero ? (t, s) => { const g = why.hero; if (t < T.strip - 0.2) return; if (!hold) { const k = ease.in(seg(t, T.strip - 0.25, T.strip + 0.15)); g.position.y -= k * 13; g.visible = k < 1; return; } const a = why.loneAt, k = ease.io(seg(t, T.strip - 0.15, T.strip + 0.55)), hs = Math.min(P ? 3 : 2.3, (P ? 8 : 12) / why.width), hx = -why.width * hs / 2, hy = SY + half + (P ? 0.75 : 0.25) + 0.15, d = seg(t, T.seat - 0.38, T.seat), e = ease.in(d), o = ease.out(d); const top = P ? Math.min(hy, SY + 3) : Math.min(hy, 0.15); g.scale.setScalar(lerp(lerp(a.s, hs, k), s.em, o)); g.position.set(lerp(lerp(a.x, hx, k), s.x, o), lerp(lerp(a.y, top, k), s.y, e), lerp(0.95, s.z, e)); g.rotation.z = 0; g.visible = t < T.seat; } : null;
  // the hero of the end card: the changed piece itself, grown large, or a tick
  const from = spec.hero ? now.heroFrom?.() : null, HB = P ? { x0: -4.7, x1: 4.7, y1: docked ? 8.4 : 7.5, y0: docked ? 3.6 : spec.heroUnit ? 1.5 : -0.2 } : long ? { x0: -8.8, x1: 8.8, y1: 4.5, y0: 1.0 } : { x0: -8.8, x1: -1.6, y1: 4.3, y0: docked ? -3.1 : -4.1 }; if (!P && spec.heroUnit) HB.y0 += 1.3;
  const hg = new THREE.Group(); after.add(hg); let hs, hx, hyy; if (spec.hero) { const n = cells(spec.hero); hs = Math.min((HB.x1 - HB.x0) / (n * ADV), (HB.y1 - HB.y0) / 0.86, 9.6); hg.add(E.line(spec.hero, { size: 1, mono: true, solid: 0.2, color: pal.accent, tight: true })); hx = P || long ? HB.x0 - (n < 3 || long ? 0.06 * hs : 0) : (HB.x0 + HB.x1) / 2 - n * ADV * hs / 2; hyy = (HB.y0 + HB.y1) / 2 - 0.36 * hs; } else { hs = P ? 3.0 : 3.1; hg.add(E.mark("tick", 1, pal.accent, pal.paper)); hx = P ? HB.x0 + hs + 0.1 : (HB.x0 + HB.x1) / 2; hyy = (HB.y0 + HB.y1) / 2; }
  const card = !spec.hero && !docked ? now.heroCard : null; if (card) { after.attach(card.o); hg.clear(); }
  let unitY = HB.y0 - 0.75; if (spec.heroUnit && spec.hero) { const lo = HB.y0 - 1.3, hh = 0.72 * hs + 1.75; hyy = (HB.y1 + lo) / 2 + hh / 2 - 0.72 * hs; if (P) hyy = HB.y1 - 0.72 * hs; unitY = hyy - 1.1; }
  E.tag(hg, "the hero"); const unit = spec.heroUnit ? E.fitted(spec.heroUnit, { w: P ? 9 : 7.4, h: 1.6, max: P ? 1.5 : 1.35, color: pal.accent, name: "heroUnit" }) : null; if (unit) { after.add(unit); E.tag(unit, "the hero's unit"); }

  const drift = R ? -1 : 1;
  function update(t) {
    view.yaw = drift * lerp(-0.07, 0.07, ease.io(seg(t, 0, T.dur))); view.pitch = 0.05; view.x = view.y = 0; view.zoom = 1;
    act.update(t); if (!R) { const k = act.same ? 0 : ease.in(seg(t, T.cause - 0.28, T.cause + 0.12)); act.G.position.y = -k * 13; if (act.same) { const f = ease.io(seg(t, T.cause - 0.3, T.cause)); act.G.scale.y = Math.max(0.01, 1 - f); act.G.position.y = 0; act.G.visible = f < 0.9; if (t > T.cause - 0.35) act.chars.forEach((c) => (c.visible = false)); } else act.G.visible = k < 1; } else act.G.visible = t < T.cause + 0.1;
    why?.update(t); const s = stripAt(t); heroPiece?.(t, s); was.update(t); now.update(t);
    const e = ease.io(seg(t, T.end, T.end + 0.75)); now.G.position.y = -e * 13; now.G.visible = e < 1;
    if (card) { const o = card.o, k = Math.min((HB.x1 - HB.x0) / card.w, (HB.y1 - HB.y0) / card.h, 1.9); o.position.set(lerp(o.position.x, (HB.x0 + HB.x1) / 2, e), lerp(o.position.y, (HB.y0 + HB.y1) / 2, e), o.position.z + Math.sin(Math.PI * e) * 1.2); o.scale.setScalar(lerp(1, k, e)); hg.visible = false; }
    else if (from) { hg.visible = e > 0; from.hide.forEach((g) => { g.visible = e <= 0; }); hg.position.set(lerp(from.x, hx, e), lerp(from.y, hyy, e), lerp(0.03, -0.06, e)); hg.scale.setScalar(lerp(from.s, hs, e)); }
    else { const k = ease.outBack(seg(t, T.end + 0.3, T.end + 0.85), 1.1); hg.visible = k > 0.01; hg.scale.setScalar(Math.max(0.01, hs * k)); hg.position.set(spec.hero ? hx + cells(spec.hero) * ADV * hs / 2 * (1 - k) : hx, hyy + (spec.hero ? 0.36 * hs * (1 - k) : 0), -0.02); }
    if (unit) { const k = ease.outBack(seg(t, T.end + 0.7, T.end + 1.1), 1); unit.visible = k > 0.01; unit.scale.setScalar(Math.max(0.01, k)); unit.position.set((P ? HB.x0 : spec.hero ? hx + 0.06 * hs : (HB.x0 + HB.x1 - unit.width) / 2) + unit.width / 2 + 0.05, unitY, 0.02); }
  }
  const edge = (y) => E.project(0, y, 0.7)[1], band = () => [clamp(edge(sy + half), 0, H), clamp(edge(sy - half), 0, H)];
  function parts() { const t = now_; if (t < T.rise) return [{ scene: before, ground: pal.before, y0: 0, y1: H }]; if (t >= T.swept) return [{ scene: after, ground: pal.after, y0: 0, y1: H }]; const y = clamp(edge(sy), 0, H); return [t < T.sweep ? { scene: before, ground: pal.before, y0: 0, y1: y } : { scene: after, ground: pal.after, y0: 0, y1: y }, { scene: held, ground: pal.before, y0: y, y1: H }]; }
  let now_ = 0; const up0 = update; const upd = (t) => { now_ = t; up0(t); };
  function clip(layer) { const t = now_, [a, b] = band(); if (layer === "o") return t < T.strip || t >= T.swept ? [[0, H]] : [[0, a], [b, H]]; if (layer === "a") return t < T.rise ? [[0, H]] : t < T.sweep ? [[0, a]] : null; if (layer === "b") return t < T.rise || t >= T.swept ? null : [[b, H]]; return t >= T.swept ? [[0, H]] : t >= T.sweep ? [[0, a]] : null; }
  for (const x of words) if (x.role === "headline") { if (x.t[1] === T.sweep) x.wiped = true; if (x.layer === "b") x.wiped = true; }
  const story = { scenes: [before, held, after], over, update: upd, parts, draw: (g, t) => Wd.draw(g, words, t, clip) };
  const lineAt = (l) => { const c = clip(l); return c; };
  return { E, PL, story, problems: () => [...Wd.problems, ...[...E.small.values()].map((x) => x.text)], headBottom: info.headBottom, words: () => words.map((x) => ({ role: x.role, text: x.live ? x.live(T.dur) : x.text, t: x.t, size: x.size })),
    boxes(t) { upd(t); const live = [...parts().map((p) => p.scene), over]; return { text: Wd.boxes(words, t).filter((b) => lineAt(b.layer)), pieces: E.boxes(live), moving: t > T.up && t < T.swept, clocks: act.clocks?.(t) ?? [] }; } };
}
