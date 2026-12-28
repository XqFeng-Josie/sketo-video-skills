// stick-figure-friends: the engine. A film is 1–4 scenes (one photo each) on one beat grid. Each scene
// has one or two friends whose motion is a timeline of clips built from the scene's template arc.
// Every frame of the film is drawn (no holds), so motion is continuous; key poses land on beats.
(function () {
  "use strict";
  const C = window.CAST, M = window.MOTION;
  const TAU = Math.PI * 2, D2R = Math.PI / 180;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ss = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(...xs) { let h = 2166136261; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x9e37; } return h >>> 0; }
  function relLumRGB(r, g, b) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
  function relLum(hex) { const c = C.hex2rgb(hex); return relLumRGB(c[0], c[1], c[2]); }
  const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  const mk = C.mk;
  // eases that overshoot can take a radius a hair below zero; canvas throws on that, so clamp it
  { const P = CanvasRenderingContext2D.prototype, arc = P.arc, ell = P.ellipse;
    P.arc = function (x, y, r, a0, a1, ccw) { return arc.call(this, x, y, Math.max(0, r), a0, a1, ccw); };
    P.ellipse = function (x, y, rx, ry, ro, a0, a1, ccw) { return ell.call(this, x, y, Math.max(0, rx), Math.max(0, ry), ro, a0, a1, ccw); }; }
  const INK = { white: "#FFFDF8", dark: "#2E2624" };
  // the soft paper fill for closed shapes on dark or busy photos, and when it is used (relative luminance)
  const PAPER = "#EFE8DC", FILL = { dark: 0.12, vivid: 0.35, black: 0.05, body: 0.25 }; // (a vivid colour stays hollow unless it is nearly black)
  const WEIGHT = { regular: 1.3, bold: 1.75 };
  const KID_H = 72; // a kid friend's height in units; a friend's size share is this height

  function cover(iw, ih, W, H, focus, zoom) { const s = Math.max(W / iw, H / ih) * zoom; const sw = W / s, sh = H / s; const sx = clamp(focus[0] * iw - sw / 2, 0, iw - sw), sy = clamp(focus[1] * ih - sh / 2, 0, ih - sh); return { sx, sy, sw, sh }; }
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }

  // ---------- springs (secondary motion), stepped at 120 Hz from the start of the scene ----------
  const DT = 1 / 120;
  function spring1(x, v, target, w, z, dt, force = 0) { const a = w * w * (target - x) - 2 * z * w * v + force; v += a * dt; x += v * dt; return [x, v]; }

  // The words are written on a whole word at a time (a Chinese line a character at a time): each word
  // pops in from 70% size and fades up, so a lone stray letter or a tiny glyph never shows.
  // Returns, per line and per character, { alpha, scale }.
  function revealUnits(lines, reveal) {
    const groups = []; lines.forEach((line, li) => { const chars = [...line]; let cur = null;
      chars.forEach((c, ci) => { const cjk = /[\u3000-\u9fff\uff00-\uffef]/.test(c), space = /\s/.test(c);
        if (space) { cur = null; return; } if (!cur || cjk || cur.cjk) { cur = { cjk, members: [] }; groups.push(cur); } cur.members.push([li, ci]); }); });
    const out = lines.map((l) => [...l].map(() => ({ alpha: 0, scale: 0 }))), n = groups.length, pop = 0.35;
    groups.forEach((g, gi) => { const t0 = n > 1 ? (gi / n) * (1 - 0.12) : 0, k = clamp((reveal - t0) / (pop / Math.max(1, n) + 0.12)), e = reveal >= 1 ? 1 : k;
      const st = e <= 0 ? { alpha: 0, scale: 0 } : { alpha: clamp(e * 1.6), scale: 0.7 + 0.3 * M.EZ.back(e) };
      for (const [li, ci] of g.members) out[li][ci] = st; });
    // spaces show with their word's neighbours (they draw nothing)
    return out; }
  const E = {
    W: 0, H: 0, film: null, scenes: [], fps: 30,
    async init(film) {
      this.film = film; const [W, H] = film.size; this.W = W; this.H = H; this.fps = film.fps || 30;
      this.cv = document.getElementById("c"); this.cv.width = W; this.cv.height = H; this.ctx = this.cv.getContext("2d", { willReadFrequently: true });
      for (const [fam, url] of Object.entries(film.fonts || {})) { const f = new FontFace(fam, `url(${url})`); await f.load(); document.fonts.add(f); }
      this.beats = film.beats; this.scenes = [];
      for (const sc of film.scenes) {
        const s = Object.assign({}, sc);
        s.photo = await loadImg(sc.photo);
        s.place = cover(s.photo.width, s.photo.height, W, H, sc.focus || [0.5, 0.5], sc.zoom || 1);
        s.photoCv = mk(W, H); const pc = s.photoCv.getContext("2d", { willReadFrequently: true }); pc.drawImage(s.photo, s.place.sx, s.place.sy, s.place.sw, s.place.sh, 0, 0, W, H);
        s.small = mk(64, Math.round((64 * H) / W)); s.small.getContext("2d").drawImage(s.photoCv, 0, 0, s.small.width, s.small.height);
        s.smallData = s.small.getContext("2d").getImageData(0, 0, s.small.width, s.small.height).data;
        s.mid = mk(240, Math.round((240 * H) / W)); s.mid.getContext("2d").drawImage(s.photoCv, 0, 0, s.mid.width, s.mid.height); s.midData = s.mid.getContext("2d").getImageData(0, 0, s.mid.width, s.mid.height).data;
        s.toF = ([u, v]) => [((u * s.photo.width - s.place.sx) / s.place.sw) * W, ((v * s.photo.height - s.place.sy) / s.place.sh) * H];
        s.stagePx = (sc.stage || []).map(s.toF).sort((a, b) => a[0] - b[0]);
        s.U = sc.sizePx / KID_H;
        if (sc.cup) {
          const c = s.toF(sc.cup.c), rx = (sc.cup.rx * s.photo.width / s.place.sw) * W, ry = (sc.cup.ry * s.photo.height / s.place.sh) * H, depth = ((sc.cup.depth ?? sc.cup.ry * 2.4) * s.photo.height / s.place.sh) * H;
          s.cupPx = { c, rx, ry, depth };
          if (!sc.sizeGiven) s.U = (rx * 2 * 0.5) / 29; // the head is about half the cup's width
          const wl = c[1] + ry * 0.1, k = Math.sqrt(1 - 0.01);
          s.occ = [[[c[0] - rx * k, wl], [c[0] + rx * k, wl], [c[0] + rx * 1.03, wl], [c[0] + rx * 1.0, c[1] + depth * 0.5], [c[0] + rx * 0.75, c[1] + depth * 0.95], [c[0], c[1] + depth], [c[0] - rx * 0.75, c[1] + depth * 0.95], [c[0] - rx * 1.0, c[1] + depth * 0.5], [c[0] - rx * 1.03, wl]]];
          s.waterline = wl;
        } else s.occ = [];
        this.scenes.push(s);
      }
      this.scenes.forEach((s, i) => { this.buildScene(s, i); });
      this.auto = this.scenes.map((s) => this.autoChoices(s));
      // one friend looks the same all film long: filled in one scene, filled in every scene (unless a scene says "none")
      for (let i = 0; i < (this.scenes[0] ? this.scenes[0].actors.length : 0); i++) if (this.scenes.some((s) => s.actors[i] && s.actors[i].fill))
        this.scenes.forEach((s, si) => { const a = s.actors[i]; if (a && !a.fill && s.fill !== "none") { a.fill = PAPER; this.auto[si].fills[i] = "paper"; } });
      return { W, H, auto: this.auto, plan: this.scenes.map((s) => ({ home: s.actors[0].clips[0].x0, sizes: s.actors.map((a) => { const sk = C.skeleton(a.S.K, a.S.toSk(a.S.base)); return +(((-(sk.headC[1] - a.S.K.head.ry) - a.S.so * 0) * s.U) / this.H).toFixed(3); }), actors: s.actors.map((a) => ({ key: a.key, ink: a.ink, fill: a.fill ? "paper" : "none", clips: a.clips.map((c) => [c.name, +c.b0.toFixed(2), c.clip.len]) })), error: s.error || null })) };
    },
    beatPos(t) {
      const B = this.beats; if (!B || B.length < 2) return t * 2;
      if (t <= B[0]) return (t - B[0]) / (B[1] - B[0]);
      let lo = 0, hi = B.length - 1; if (t >= B[hi]) return hi + (t - B[hi]) / (B[hi] - B[hi - 1]);
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m] <= t) lo = m; else hi = m; }
      return lo + (t - B[lo]) / (B[hi] - B[lo]);
    },
    timeOf(b) { const B = this.beats; if (!B || B.length < 2) return b / 2; const i = Math.floor(b); if (i < 0) return B[0] + b * (B[1] - B[0]); if (i >= B.length - 1) return B[B.length - 1] + (b - (B.length - 1)) * (B[B.length - 1] - B[B.length - 2]); return lerp(B[i], B[i + 1], b - i); },
    sceneColor(s, x, y, r = 3) { const sm = s.small, d = s.smallData; let R = 0, G = 0, Bb = 0, n = 0;
      const cx = Math.round((x / this.W) * sm.width), cy = Math.round((y / this.H) * sm.height);
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const xx = clamp(cx + i, 0, sm.width - 1), yy = clamp(cy + j, 0, sm.height - 1), k = (yy * sm.width + xx) * 4; R += d[k]; G += d[k + 1]; Bb += d[k + 2]; n++; }
      return [R / n, G / n, Bb / n]; },
    ground(s, x) { if (s.cupPx) return s.cupPx.c[1] + s.cupPx.ry * 0.1 + 11 * s.U; const S = s.stagePx; if (!S.length) return this.H * 0.75; let y;
      if (x <= S[0][0]) y = S[0][1]; else if (x >= S[S.length - 1][0]) y = S[S.length - 1][1]; else { for (let i = 1; i < S.length; i++) if (x <= S[i][0]) { y = lerp(S[i - 1][1], S[i][1], (x - S[i - 1][0]) / (S[i][0] - S[i - 1][0])); break; } }
      return y + (s.stageShift || 0); },
    sceneOf(d) { return this.scenes.find((s) => d >= s.d0 && d < s.d1) || this.scenes[this.scenes.length - 1]; },

    // ---------- the scene's timelines ----------
    buildScene(s, si) {
      const W = this.W, U = s.U, loop = !!this.film.loop, last = si === this.scenes.length - 1, G = M.G, T = M.TEMPLATES[s.template];
      const span = s.cupPx ? [s.cupPx.c[0], s.cupPx.c[0]] : s.stagePx.length ? [Math.max(s.stagePx[0][0], 0), Math.min(s.stagePx[s.stagePx.length - 1][0], W)] : [0, W];
      const lo = s.cupPx ? span[0] : Math.max(span[0] + 8 * U, 10 * U), hi = s.cupPx ? span[1] : Math.min(span[1] - 8 * U, W - 10 * U);
      const xs = s.xs.map((x) => (s.cupPx ? s.cupPx.c[0] : clamp(x * W, lo, Math.max(lo, hi))));
      s.actors = s.friends.map((f, i) => { const wear = C.resolveWear(f.key, f.wear); if (s.template === "fishing") delete wear.hold; // the rod takes that hand
        const S = M.Poser(f.key, wear);
        return { i, key: f.key, wear, S, U, x: xs[i], dir: s.facings[i], seated: false, holds: wear.hold ? wear.hold.item : null, hat: !!(wear.head && C.ITEMS[wear.head.item].hat), cup: !!s.cupPx, horizon: !!s.horizon, dream: s.dream, variant: i, clips: [], sim: null, lo, hi }; });
      const dropFrom = (this.ground(s, xs[0]) + 30) / U;
      // two friends keep to their own halves of the stage (they meet only for the bump)
      if (s.actors.length > 1) { const [A, B] = s.actors[0].x <= s.actors[1].x ? s.actors : [s.actors[1], s.actors[0]], mid = (A.x + B.x) / 2; A.hi = Math.max(A.x, mid - 14 * U); B.lo = Math.min(B.x, mid + 14 * U); }
      for (const a of s.actors) { a.dropFrom = dropFrom; a.headroom = (this.ground(s, a.x) - this.H * 0.06) / U; a.room = { left: (a.x - a.lo) / U, right: (a.hi - a.x) / U }; }
      const push = (a, name, clip) => { const prev = a.clips[a.clips.length - 1], b0 = prev ? prev.b0 + prev.clip.len : 0;
        const c = { name, clip, b0, x0: a.x, prevEnd: prev ? prev.end : null }; c.end = clip.endPose || clip.at(clip.len).pose; a.clips.push(c);
        a.x = clip.endX ?? a.x; a.dir = clip.endDir ?? a.dir; a.seated = clip.endSeated ?? a.seated; a.room = { left: (a.x - a.lo) / U, right: (a.hi - a.x) / U }; };
      const n0 = s.b1 - s.b0, enter = !loop && s.enter ? 2 : 0, exit = !loop && s.exit ? 3 : 0, steady = n0 - enter - exit - (enter ? 1 : 0);
      const A0 = s.actors[0], duo = s.actors.length > 1;
      const arc = M.arcFor(s.template, A0, steady, { last: last && !loop, loop, gags: s.gags, duo: s.actors.length > 1 });
      if (arc.error) { s.error = arc.error; }
      const plan = arc.error ? { chosen: [], closer: null, closeLen: 0, lens: [steady], startSeated: T.seated, sitFirst: 0 } : arc;
      for (const a of s.actors) a.seated = plan.startSeated;
      if (enter) for (const a of s.actors) { push(a, "enter", G.enter(a, 2, a.seated)); push(a, "land", G.land(a, 1, a.seated)); }
      const filler = (a, n) => { if (n <= 0) return; const f = T.filler; push(a, f, a.cup ? G["bath-bits"](a, n) : G[f](a, n)); };
      if (plan.sitFirst) for (const a of s.actors) push(a, "sit-down", G["sit-down"](a));
      // gags in turn: with two friends, one does it while the other watches (and laughs), then they swap
      const react = (a, n) => (T.seated || a.seated || a.cup ? push(a, T.filler, a.cup ? G["bath-bits"](a, n) : G[T.filler](a, n)) : push(a, "laugh", G.laugh(a, n)));
      plan.chosen.forEach((g, i) => { for (const a of s.actors) filler(a, plan.lens[i]);
        let doer = duo ? s.actors[i % 2] : A0; if (duo && !M.canDo(g, doer, { loop })) doer = s.actors[(i + 1) % 2];
        for (const a of s.actors) { if (a === doer && M.canDo(g, a, { loop })) push(a, g, G[g](a, M.GAGS[g].len)); else if (duo) react(a, M.GAGS[g].len); else push(a, T.filler, G[T.filler](a, M.GAGS[g].len)); } });
      for (const a of s.actors) filler(a, plan.lens[plan.lens.length - 1]);
      if (plan.closer === "bump" && duo) { const pair = G.bump(s.actors[0], s.actors[1]); s.actors.forEach((a, i) => push(a, "bump", pair[i])); }
      else if (plan.closer) for (const a of s.actors) push(a, plan.closer, G[plan.closer](a, plan.closeLen));
      for (const a of s.actors) {
        const have = a.clips.reduce((t, c) => t + c.clip.len, 0), want = enter + (enter ? 1 : 0) + steady;
        if (have < want) push(a, "hold", M.holdClip(a, want - have, Object.assign({}, a.clips[a.clips.length - 1].end)));
        if (exit) push(a, "exit", G.exit(a, 3));
      }
      s.span = [lo, hi];
    },

    // ---------- one actor at a beat ----------
    // kinematic state (no springs): the clip's pose, blended in from the previous clip's end
    kin(s, a, lb) {
      let seg = a.clips[0]; for (const c of a.clips) if (lb >= c.b0) seg = c;
      const u = lb - seg.b0, r = seg.clip.at(Math.min(seg.clip.len, Math.max(0, u)));
      const BL = 0.3; let pose = r.pose;
      // a clip that starts facing the other way turns with a little hop first (feet off the ground)
      if (seg.prevEnd && Math.sign(seg.prevEnd.fx || 1) !== Math.sign(seg.startFx ?? (seg.startFx = Math.sign(seg.clip.at(0).pose.fx || 1))) && u < 0.5) {
        const e = M.EZ.io(u / 0.5), h = Math.sin(Math.PI * u / 0.5); pose = M.mix(seg.prevEnd, pose, e, e); pose.fx = u < 0.25 ? Math.sign(seg.prevEnd.fx || 1) : Math.sign(r.pose.fx || 1);
        pose.rise = (pose.rise || 0) + h * 2.2; pose.fLy += h * 1.5; pose.fRy += h * 1.5;
        return { pose, x: r.x ?? seg.x0, feet: null, slide: true, fx: r.fx || [], acc: r.acc || {}, hidden: !!r.hidden, air: true, roll: false, hang: false, bath: !!r.bath, rod: r.rod, notes: !!r.notes, name: seg.name, clip: seg.clip, cu: u, swing: false }; }
      if (seg.prevEnd && u < BL) { const e = M.EZ.sine(clamp(u / BL)), keep = pose; pose = M.mix(seg.prevEnd, pose, e, e); if (r.feet) for (const k of ["fLx", "fLy", "fRx", "fRy", "fx"]) pose[k] = keep[k]; }
      return { pose, x: r.x ?? seg.x0, feet: r.feet, slide: !!r.slide, fx: r.fx || [], acc: r.acc || {}, hidden: !!r.hidden, air: !!r.air, roll: !!r.roll, hang: !!r.hang, bath: !!r.bath, free: r.free || 0, rod: r.rod, notes: !!r.notes, shadowGrow: r.shadowGrow, name: seg.name, clip: seg.clip, cu: u, swing: !!r.swing };
    },
    // A snap (a double-take, a sneeze) lasts a set share of a beat, so in a fast song it can fall between
    // two frames and look like a cut. Halfway to the frame before, it always takes two frames.
    soft(s, a, t, k) {
      const j = this.kin(s, a, this.beatPos(t - 1 / this.fps) - s.b0), p = k.pose, q = j.pose;
      if (j.clip !== k.clip || k.hidden || j.hidden || Math.sign(p.fx || 1) !== Math.sign(q.fx || 1)) return k;
      const pose = Object.assign({}, p), turn = 360 * Math.round(((p.spin || 0) - (q.spin || 0)) / 360); // a full turn ends where it began
      for (const c of M.NUM) if (c !== "fx" && c !== "seated") pose[c] = ((p[c] ?? 0) + (q[c] ?? 0) + (c === "spin" ? turn : 0)) / 2;
      return Object.assign({}, k, { pose, x: (k.x + j.x) / 2 });
    },
    // the pose as the skeleton wants it, in the friend's own units, plus where it stands
    place(s, a, k) {
      const U = s.U, S = a.S, P = Object.assign({}, k.pose), so = S.so, sq = P.sq || 1, sx = 1 / Math.sqrt(Math.max(0.3, sq)), fx = Math.abs(P.fx) < 0.02 ? 0.02 : P.fx, dir = Math.sign(fx);
      const gx = this.ground(s, k.x);
      // feet: ground space to ankle targets; grounded feet follow the stage's slope; squash undone
      for (const [fxk, fyk] of [["fLx", "fLy"], ["fRx", "fRy"]]) {
        const wx = k.x + P[fxk] * U * dir, lift = P[fyk], w = clamp(1 - Math.abs(lift) / 3) * (P.seated > 0.5 ? 0 : 1), slope = (this.ground(s, wx) - gx) / U * w;
        P[fxk] = P[fxk] / sx; P[fyk] = (-so - lift + slope) / sq;
      }
      let rise = P.rise || 0;
      // a roll: lift the root so the tumbling drawing stays on the ground
      if (P.spin % 360) { const sk = C.skeleton(S.K, P), pv = sk.bc, c = Math.cos(P.spin * D2R), sn = Math.sin(P.spin * D2R);
        const pts = [[sk.headC[0], sk.headC[1] - S.K.head.ry], [sk.headC[0], sk.headC[1] + S.K.head.ry], [sk.headC[0] - S.K.head.rx, sk.headC[1]], [sk.headC[0] + S.K.head.rx, sk.headC[1]], sk.legs[0].foot, sk.legs[1].foot, sk.legs[0].knee, sk.legs[1].knee, sk.arms[0].hand, sk.arms[1].hand];
        let low = -1e9; for (const p of pts) { const dx = (p[0] - pv[0]) * sx, dy = (p[1] - pv[1]) * sq, y = pv[1] * sq + dx * sn * dir + dy * c; low = Math.max(low, y); } rise = Math.max(rise, low - 0 + 0.5); }
      const root = [k.x, gx - rise * U];
      return { P, root, sq, sx, fx, dir, rise, gy: gx };
    },
    // the full state at time t, with the springs stepped up to t
    state(s, a, t) {
      const b = this.beatPos(t), lb = b - s.b0, k = this.soft(s, a, t, this.kin(s, a, lb)), pl = this.place(s, a, k);
      const sec = this.stepSim(s, a, t);
      const P = pl.P, S = a.S;
      // overlap: the head settles after the body, the forearms drag behind the upper arms
      if (sec.ok) { P.tilt = sec.tilt - (P.lean || 0) * 0.6; P.aLe += clamp((sec.aL - P.aLa) * 0.45, -35, 35); P.aRe += clamp((sec.aR - P.aRa) * 0.45, -35, 35); }
      // in the cup the arms rest on the rim
      if (k.bath && s.cupPx) { const cp = s.cupPx, Uu = s.U; for (const side of [0, 1]) { const sg = side ? 1 : -1, tx = (cp.c[0] + sg * cp.rx * 0.78 - pl.root[0]) / Uu * pl.dir, ty = (cp.c[1] + cp.ry * 0.62 - pl.root[1]) / Uu / pl.sq;
          // the grip lets go as it sinks (a dunk), so the arms never snap
          const r = C.reach(S.K, P, side, [tx / pl.sx, ty], side ? 1 : -1), w = clamp(1 + (k.pose.rise || 0) / 10) * (1 - (k.free || 0)); if (side) { P.aRa = lerp(P.aRa, r.a, w); P.aRe = lerp(P.aRe, r.e, w); } else { P.aLa = lerp(P.aLa, r.a, w); P.aLe = lerp(P.aLe, r.e, w); } } }
      P.t = t;
      return { k, pl, P, sec, b, lb };
    },
    resetSim(s, a, t0) { a.sim = { t: t0, v: null }; },
    // springs: head tilt, forearm drag, a point on the head (pompom, ears), one at the pelvis (scarf,
    // tail, hem, bell), the held item's sway, and the balloon on its string
    stepSim(s, a, t) {
      const t0 = this.timeOf(s.b0) - (this.film.loop ? (this.timeOf(s.b1) - this.timeOf(s.b0)) : 0);
      if (!a.sim || t < a.sim.t - 1e-6) this.resetSim(s, a, t0);
      const sim = a.sim, U = s.U;
      const sample = (tt) => { const b = this.beatPos(tt), k = this.kin(s, a, b - s.b0), pl = this.place(s, a, k), sk = C.skeleton(a.S.K, pl.P);
        const w = (p) => [pl.root[0] + p[0] * U * pl.fx * pl.sx, pl.root[1] + p[1] * U * pl.sq];
        return { k, pl, head: w([sk.headC[0], sk.headC[1] - a.S.K.head.ry]), pel: w(sk.bc), hand: w(sk.arms[1].hand), tilt: (pl.P.tilt || 0) + (pl.P.lean || 0) * 0.6, aL: pl.P.aLa, aR: pl.P.aRa, acc: k.acc }; };
      if (!sim.v) { const q = sample(sim.t); sim.v = { tilt: [q.tilt, 0], aL: [q.aL, 0], aR: [q.aR, 0], head: [q.head.slice(), [0, 0]], pel: [q.pel.slice(), [0, 0]], sway: [0, 0], hand: q.hand.slice(), handV: [0, 0], bal: [[q.hand[0] + 4 * U, q.hand[1] - 26 * U], [0, 0]], last: q }; }
      const V = sim.v;
      while (sim.t < t - 1e-9) {
        const dt = Math.min(DT, t - sim.t); sim.t += dt; const q = sample(sim.t);
        V.tilt = spring1(V.tilt[0], V.tilt[1], q.tilt, 15, 0.45, dt);
        V.aL = spring1(V.aL[0], V.aL[1], q.aL, 17, 0.55, dt); V.aR = spring1(V.aR[0], V.aR[1], q.aR, 17, 0.55, dt);
        for (const [key, w, z] of [["head", 13, 0.22], ["pel", 10, 0.3]]) { const p = V[key][0], v = V[key][1], tg = q[key];
          const nx = spring1(p[0], v[0], tg[0], w, z, dt), ny = spring1(p[1], v[1], tg[1], w, z, dt); V[key] = [[nx[0], ny[0]], [nx[1], ny[1]]]; }
        const hv = [(q.hand[0] - V.hand[0]) / dt, (q.hand[1] - V.hand[1]) / dt], ha = [(hv[0] - V.handV[0]) / dt, (hv[1] - V.handV[1]) / dt]; V.hand = q.hand.slice(); V.handV = hv;
        const gust = (q.acc.gust || 0) * 0.5;
        V.sway = spring1(V.sway[0], V.sway[1], gust, 7, 0.35, dt, clamp(-ha[0] / U * 0.012, -40, 40)); V.sway[0] = clamp(V.sway[0], -0.7, 0.7);
        if (a.holds === "balloon") { const L = 26 + (q.acc.pull || 0) * 4, tg = [q.hand[0] + (4 + Math.sin(sim.t * 1.7) * 2) * U * q.pl.dir, q.hand[1] - (L + (q.acc.pull || 0) * 8) * U];
          const nx = spring1(V.bal[0][0], V.bal[1][0], tg[0], 4.6, 0.32, dt), ny = spring1(V.bal[0][1], V.bal[1][1], tg[1], 4.6, 0.32, dt); V.bal = [[nx[0], ny[0]], [nx[1], ny[1]]];
          const dx = V.bal[0][0] - q.hand[0], dy = V.bal[0][1] - q.hand[1], dd = Math.hypot(dx, dy), max = (L + 2) * U; if (dd > max) { V.bal[0] = [q.hand[0] + dx / dd * max, q.hand[1] + dy / dd * max]; } }
        V.last = q;
      }
      const q = V.last, dir = q.pl.dir, r = a.S.K.head.rx;
      const offH = [(V.head[0][0] - q.head[0]) / U * dir, (V.head[0][1] - q.head[1]) / U], offP = [(V.pel[0][0] - q.pel[0]) / U * dir, (V.pel[0][1] - q.pel[1]) / U];
      const pl = Math.hypot(offH[0], offH[1]), pm = r * 0.32, pk = pl > pm ? pm / pl : 1;
      return { ok: true, tilt: V.tilt[0], aL: V.aL[0], aR: V.aR[0], pom: [offH[0] * pk * 1.4, offH[1] * pk * 1.4], ear: clamp(offH[0] * 0.08 + offH[1] * 0.02, -0.75, 0.75), flow: clamp(-0.3 + offP[0] * 0.22, -1.3, 1.3),
        swish: clamp(offP[0] * 0.3, -3, 3), tail: clamp(offP[0] * 0.5, -5, 5), bell: clamp(offP[0] * 0.07, -0.6, 0.6), holdSway: V.sway[0], balloon: a.holds === "balloon" ? { p: V.bal[0], v: V.bal[1] } : null };
    },

    // ---------- drawing ----------
    draw(d) {
      const s = this.sceneOf(d), { ctx, W, H } = this, t = d / this.fps; this.cur = s;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.filter = "none";
      ctx.drawImage(s.photoCv, 0, 0);
      const sts = s.actors.map((a) => Object.assign(this.state(s, a, t), { a }));
      this.meas = this.measuring ? { line: mk(W, H) } : null;
      // balloons behind their friends
      for (const st of sts) if (st.sec.balloon && !st.k.hidden) this.drawBalloon(s, st);
      // in the cup, everything under the liquid's surface is hidden (the arms are drawn again over the rim below)
      for (const st of sts) { const clip = st.k.bath && s.cupPx; if (clip) { ctx.save(); ctx.beginPath(); ctx.rect(0, 0, W, s.waterline); ctx.clip(); } st.rig = this.drawActor(s, st); if (clip) ctx.restore(); }
      for (const poly of s.occ) { ctx.save(); ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.clip(); ctx.drawImage(s.photoCv, 0, 0); ctx.restore(); }
      for (const st of sts) if (st.k.bath && !st.k.hidden && st.rig && (st.k.pose.rise || 0) > -8) this.drawActor(s, st, "arms");
      for (const st of sts) this.drawFlyingHat(s, st);
      for (const st of sts) this.drawFX(s, st, sts);
      this.drawWords(s, t);
      if (this.measuring) this.finishMeasure(s);
      this.lastStates = sts;
    },
    style(s, a) { return { ink: a.ink, w: WEIGHT[s.weight] || 1.3, halo: 0.5, haloColor: a.ink === INK.dark ? "rgb(255,250,242)" : "rgb(30,22,22)", fill: a.fill || null, faceInk: INK.dark, fillMask: a.ink === INK.dark ? "rgba(0,0,0,0.4)" : "#000" }; },
    drawActor(s, st, only) {
      const { k, pl, P, sec, a } = st; if (k.hidden) return null; const U = s.U;
      const shadows = []; const air = clamp(1 - pl.rise / 26);
      if (!s.cupPx && !only) {
        if (P.seated > 0.5 && !k.hang) shadows.push({ x: pl.root[0], y: pl.gy + 1, r: a.S.hw * 1.3 * U, a: air });
        else if (!k.hang) { for (const [fxk, fyk] of [["fLx", "fLy"], ["fRx", "fRy"]]) { const lift = (-a.S.so - P[fyk] * pl.sq); const wx = pl.root[0] + (P[fxk] * pl.sx + 1.8) * U * pl.dir; shadows.push({ x: wx, y: this.ground(s, wx) + 1, r: 4.6 * U, a: clamp(1 - (lift + pl.rise) / 12) }); }
          shadows.push({ x: pl.root[0], y: pl.gy + 1, r: a.S.hw * 1.4 * U, a: 0.45 * air }); }
        if (k.shadowGrow != null && k.air) { shadows.length = 0; shadows.push({ x: pl.root[0], y: pl.gy + 1, r: a.S.hw * 1.6 * U * (0.3 + 0.7 * k.shadowGrow), a: k.shadowGrow * 0.8 }); }
      }
      const sc = this.sceneColor(s, pl.root[0], pl.gy + 6), shadowCol = sc.map((v) => Math.round(v * 0.32));
      const tint = this.sceneColor(s, pl.root[0], pl.gy - 40 * U, 4);
      const secOut = { pom: sec.pom, ear: sec.ear, flow: sec.flow, swish: sec.swish, tail: sec.tail, bell: sec.bell, holdSway: sec.holdSway, umbOpen: k.acc.umbOpen ?? 1, hat: k.acc.hat, hatOff: k.acc.hatOff };
      if (a.key === "miso") secOut.tail = sec.tail;
      const pivot = C.skeleton(a.S.K, P).bc;
      const ctx = this.ctx;
      const r = C.renderFriend(ctx, a.key, P, { root: pl.root, U, M: { fx: pl.fx, sq: pl.sq, spin: (P.spin || 0) % 360, pivot }, style: this.style(s, a), tint, tintA: 0.06, wear: a.wear, sec: secOut, shadows, shadowCol, measure: !!this.meas && !only, only });
      if (r.mask && this.meas) this.meas.line.getContext("2d").drawImage(r.mask.canvas, r.mask.dx, r.mask.dy);
      return r;
    },
    // ---- held items in the world: the balloon on its string; the umbrella is drawn with the friend ----
    drawBalloon(s, st) {
      const { sec, a } = st, ctx = this.ctx, U = s.U, b = sec.balloon, it = a.wear.hold;
      // the hand: from the skeleton of this frame's pose
      const sk = C.skeleton(a.S.K, st.P), pl = st.pl, hand = [pl.root[0] + sk.arms[1].hand[0] * U * pl.fx * pl.sx, pl.root[1] + sk.arms[1].hand[1] * U * pl.sq];
      const knot = [b.p[0], b.p[1] + 10.2 * U * 1.35], mid = [(hand[0] + knot[0]) / 2 - b.v[0] * 0.04, (hand[1] + knot[1]) / 2 - b.v[1] * 0.02];
      const st2 = this.style(s, a);
      ctx.save(); this.inkShadow(ctx, s, a); ctx.strokeStyle = st2.ink; ctx.lineWidth = 0.32 * U * 1.3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(hand[0], hand[1]); ctx.quadraticCurveTo(mid[0], mid[1], knot[0], knot[1]); ctx.stroke(); ctx.restore();
      const ang = Math.atan2(knot[0] - hand[0], hand[1] - knot[1]) * 0.6;
      ctx.save(); ctx.translate(b.p[0], b.p[1]); ctx.rotate(ang); this.inkShadow(ctx, s, a, 0.6);
      const fr = new C.Frame(([x, y]) => [x * U * 1.35, y * U * 1.35], U * 1.35); C.ACC.balloon(ctx, fr, it.color); ctx.restore();
      st.balloonAt = b.p;
    },
    drawFlyingHat(s, st) {
      const { k, a } = st; const fl = k.clip && k.clip.flight; if (!fl || !a.wear.head) return; const u0 = k.cu; if (u0 < fl.b0 || u0 >= fl.b1) return;
      // a cubic path: off the head fast, up and ahead, then drifting back down onto the head
      const u = (u0 - fl.b0) / (fl.b1 - fl.b0), e = u < 0.35 ? M.EZ.out(u / 0.35) * 0.35 : 0.35 + M.EZ.sine((u - 0.35) / 0.65) * 0.65, q = 1 - e, U = s.U;
      const bz = (k0) => q * q * q * fl.p0[k0] + 3 * q * q * e * fl.c1[k0] + 3 * q * e * e * fl.c2[k0] + e * e * e * fl.p1[k0];
      const x = bz("x") + Math.sin(u * Math.PI * 6) * 2.2 * U * Math.sin(u * Math.PI), up = bz("up");
      const y = this.ground(s, x) - up, rot = lerp(0, 16, u) + 38 * Math.sin(u * Math.PI * 4.5) * Math.sin(u * Math.PI);
      const ctx = this.ctx, r = a.S.K.head.rx, ry = a.S.K.head.ry; ctx.save(); ctx.translate(x, y - 0.9 * r * U); ctx.rotate(rot * D2R * fl.dir); ctx.scale(fl.dir, 1); ctx.translate(0, 0.9 * r * U); this.inkShadow(ctx, s, a, 0.7);
      const fr = new C.Frame(([px, py]) => [px * U, py * U], U); C.drawHeadItem(ctx, fr, a.wear.head, r, {}, ry); ctx.restore();
      st.flyingHat = [x, y - r * U];
    },
    inkShadow(ctx, s, a, k = 1) { const U = s.U, dark = a.ink === INK.dark; ctx.shadowColor = dark ? `rgba(255,250,242,${0.22 * k})` : `rgba(30,22,22,${0.22 * k})`; ctx.shadowBlur = 1.8 * U; ctx.shadowOffsetX = 0.25 * U; ctx.shadowOffsetY = 0.45 * U; },

    // ---------- effects: notes, sparkles, marks, wind, dust, clouds, zzz, bath and fishing props ----------
    drawFX(s, st, all) {
      const { k, a, pl, P } = st; if (k.hidden && !k.fx.length) return;
      const ctx = this.ctx, U = s.U, ink = a.ink, lw = (WEIGHT[s.weight] || 1.3) * U, dir = pl.dir;
      const sk = C.skeleton(a.S.K, P), W2 = (p) => [pl.root[0] + p[0] * U * pl.fx * pl.sx, pl.root[1] + p[1] * U * pl.sq];
      const head = W2(sk.headC), hr = a.S.K.head.rx * U, anchors = { head, handL: W2(sk.arms[0].hand), handR: W2(sk.arms[1].hand), root: pl.root, shL: W2(sk.arms[0].sh), shR: W2(sk.arms[1].sh) };
      if (all && all.length > 1) { const o = all.find((x) => x !== st); if (o) anchors.partnerMid = [(pl.root[0] + o.pl.root[0]) / 2, pl.root[1] - 40 * U]; }
      ctx.save(); this.inkShadow(ctx, s, a); ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = lw;
      const at = (f) => { const A = f.at ? anchors[f.at] : [pl.root[0], pl.gy]; return [A[0] + (f.x || 0) * U * dir, A[1] - (f.y || 0) * U]; };
      const fade = (age, a0 = 0.75) => (age < a0 ? 1 : clamp(1 - (age - a0) / (1 - a0)));
      // the dance's notes (pop, or a ribbon of staff lines)
      if (k.notes && s.notes) this.notes(ctx, s, st, lw);
      for (const f of k.fx) {
        const p = at(f), age = f.age ?? 0;
        ctx.globalAlpha = 1;
        switch (f.k) {
          case "bang": { const sc = M.EZ.back(clamp(age * 5)), al = fade(age, 0.7); ctx.globalAlpha = al; const x = p[0] + 0 * U, y = p[1]; ctx.lineWidth = lw * 1.1;
            ctx.beginPath(); ctx.moveTo(x, y - 9 * U * sc); ctx.lineTo(x + 0.4 * U, y - 2.6 * U * sc); ctx.stroke(); ctx.beginPath(); ctx.arc(x + 0.5 * U, y + 0.6 * U * sc, 0.95 * U * sc, 0, TAU); ctx.fill(); break; }
          case "burst": { const al = fade(age, 0.5); ctx.globalAlpha = al; const r0 = (f.r || 18) * U, e = M.EZ.out(clamp(age * 1.6)); for (let i = 0; i < 8; i++) { const an = -Math.PI / 2 + (i - 3.5) * 0.36; if (i % 8 === 0 && false) continue; const a1 = r0 * (0.85 + e * 0.25), a2 = r0 * (1.0 + e * 0.45); if (Math.abs(Math.sin(an)) > 0.98 && i % 2) continue; ctx.beginPath(); ctx.moveTo(p[0] + Math.cos(an) * a1, p[1] + Math.sin(an) * a1); ctx.lineTo(p[0] + Math.cos(an) * a2, p[1] + Math.sin(an) * a2); ctx.stroke(); } break; }
          case "sweat": { const al = fade(age, 0.6); ctx.globalAlpha = al; const x = head[0] + dir * (hr * 0.95 + age * 3 * U), y = head[1] - hr * 0.55 + age * age * 10 * U, sz = 2.6 * U; ctx.lineWidth = lw * 0.8;
            ctx.beginPath(); ctx.moveTo(x, y - sz * 1.3); ctx.quadraticCurveTo(x + sz * 0.9, y + sz * 0.1, x, y + sz * 0.75); ctx.quadraticCurveTo(x - sz * 0.9, y + sz * 0.1, x, y - sz * 1.3); ctx.closePath(); ctx.stroke(); break; }
          case "spray": { const r = mulberry32(7); for (let i = 0; i < 12; i++) { const an = (r() - 0.5) * 0.9, sp = (18 + r() * 22) * U, x = head[0] + dir * (hr * 0.6 + Math.cos(an) * sp * M.EZ.out(age)), y = head[1] + 4 * U + Math.sin(an) * sp * M.EZ.out(age) + age * age * 6 * U, rr = (0.5 + r() * 0.7) * U * (1 - age * 0.6); ctx.globalAlpha = fade(age, 0.5); ctx.beginPath(); ctx.arc(x, y, rr, 0, TAU); ctx.fill(); } break; }
          case "wind": { // two or three thin gusts sweeping over the friend's head, each ending in a curl
            const c0 = f.dir || 1; ctx.lineWidth = lw * 0.6;
            for (let i = 0; i < 3; i++) { const ag = clamp(age * 1.35 - i * 0.14); if (ag <= 0 || ag >= 1) continue; ctx.globalAlpha = Math.sin(ag * Math.PI) * 0.95;
              const yy = head[1] - hr * (1.5 + i * 0.55), len = (24 + i * 6) * U, xc = pl.root[0] + c0 * lerp(-70, 70, ag) * U, x0 = xc - c0 * len / 2;
              ctx.beginPath(); for (let j = 0; j <= 16; j++) { const u = j / 16, x = x0 + c0 * u * len, y = yy + Math.sin(u * 4.5 + i * 2) * 1.4 * U; j ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }
              const ex = x0 + c0 * len, ey = yy + Math.sin(4.5 + i * 2) * 1.4 * U, rr = 2.6 * U; ctx.arc(ex, ey - rr, rr, Math.PI / 2, Math.PI / 2 - c0 * Math.PI * 1.4, c0 > 0); ctx.stroke(); } break; }
          case "swoosh": { const A0 = anchors[f.at], sh = f.at === "handL" ? anchors.shL : anchors.shR, R = Math.hypot(A0[0] - sh[0], A0[1] - sh[1]), an = Math.atan2(A0[1] - sh[1], A0[0] - sh[0]), sp = (f.flip ? -1 : 1) * 0.9;
            ctx.globalAlpha = 0.85; ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.arc(sh[0], sh[1], R + 3 * U, an - sp * 1.1, an - sp * 0.25, sp < 0); ctx.stroke(); ctx.beginPath(); ctx.arc(sh[0], sh[1], R - 1 * U, an - sp * 0.9, an - sp * 0.4, sp < 0); ctx.stroke(); break; }
          case "skid": { ctx.globalAlpha = fade(age, 0.4); ctx.lineWidth = lw * 0.7; for (let i = 0; i < 3; i++) { const x = pl.root[0] + dir * (6 + i * 4 - age * 4) * U, y = pl.gy - (1 + i * 1.6) * U; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - dir * 5 * U, y); ctx.stroke(); } break; }
          case "dust": { const al = fade(age, 0.3); ctx.globalAlpha = al; ctx.lineWidth = lw * 0.7; for (const s2 of [-1, 1]) for (let i = 0; i < 2; i++) { const x = p[0] + s2 * (8 + age * 12 + i * 5) * U, y = p[1] - (1.5 + i * 2.2 + age * 2) * U, r = (1.6 + i * 0.6) * U * (0.6 + age * 0.6); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); } break; }
          case "speed": { ctx.globalAlpha = fade(age, 0.3); ctx.lineWidth = lw * 0.7; for (let i = -1; i <= 1; i++) { const x = pl.root[0] + i * 6 * U, y0 = pl.gy - (6 + age * 30) * U; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y0 - 14 * U * (1 - age)); ctx.stroke(); } break; }
          case "dizzy": { ctx.lineWidth = lw * 0.7; for (let i = 0; i < 3; i++) { const an = age * TAU * 1.2 + (i * TAU) / 3, x = head[0] + Math.cos(an) * hr * 1.0, y = head[1] - hr * 1.05 + Math.sin(an) * hr * 0.28; this.star(ctx, x, y, 2.6 * U, an, false); } break; }
          case "zzz": { const n = f.n || 1; for (let i = 0; i < n; i++) { let ag = f.loop ? ((age / 2.4 - i / n) % 1 + 1) % 1 : age - i * 0.25; if (ag < 0 || ag > 1) continue; ctx.globalAlpha = Math.sin(ag * Math.PI); ctx.lineWidth = lw * 0.75; const sz = (3 + ag * 3.5) * U, x = head[0] + dir * (hr * 0.8 + ag * 14 * U), y = head[1] - hr * 0.9 - ag * 22 * U;
              ctx.beginPath(); ctx.moveTo(x - sz / 2, y - sz / 2); ctx.lineTo(x + sz / 2, y - sz / 2); ctx.lineTo(x - sz / 2, y + sz / 2); ctx.lineTo(x + sz / 2, y + sz / 2); ctx.stroke(); } break; }
          case "dots": { for (let i = 0; i < f.n; i++) { ctx.beginPath(); ctx.arc(head[0] + dir * (hr * 0.4 + i * 3.6 * U), head[1] - hr - 6 * U, 1.1 * U, 0, TAU); ctx.fill(); } break; }
          case "sparkles": case "twinkle": { const n = f.n || 4, r0 = (f.r || 24) * U; for (let i = 0; i < n; i++) { const an = -Math.PI / 2 + (i - (n - 1) / 2) * (2.4 / Math.max(1, n - 1)) * 1.1, ph = clamp(age * 1.6 - i * 0.12), sc = Math.sin(ph * Math.PI);
              if (sc <= 0.01) continue; const x = p[0] + Math.cos(an) * r0 * (1 + 0.15 * ph), y = p[1] + Math.sin(an) * r0 * (1 + 0.15 * ph); this.sparkle(ctx, x, y, (i % 2 ? 2.4 : 3.4) * U * sc, lw * 0.75); } break; }
          case "whistle": { const x = head[0] + dir * (hr * 0.5 + age * 8 * U), y = head[1] + 2 * U - age * 14 * U; ctx.globalAlpha = Math.sin(clamp(age) * Math.PI); this.note(ctx, x, y, 1.6 * U, -0.2, false, lw * 0.7); break; }
          case "roll": { ctx.globalAlpha = 0.85; ctx.lineWidth = lw * 0.6; const c = [pl.root[0], pl.root[1] - 26 * U], R = 30 * U, an = age * TAU * dir; ctx.beginPath(); ctx.arc(c[0], c[1], R, an + Math.PI * 0.6, an + Math.PI * 1.15); ctx.stroke(); ctx.beginPath(); ctx.arc(c[0], c[1], R, an - Math.PI * 0.4, an + Math.PI * 0.1); ctx.stroke(); break; }
          case "cloud": this.cloud(ctx, s, st, f, lw); break;
          case "pop": { const c = this.cloudAt(st), al = fade(age, 0.4); ctx.globalAlpha = al; ctx.lineWidth = lw * 0.8; for (let i = 0; i < 10; i++) { const an = (i / 10) * TAU, a1 = 16 * U * (0.6 + age), a2 = a1 + 6 * U; ctx.beginPath(); ctx.moveTo(c[0] + Math.cos(an) * a1, c[1] + Math.sin(an) * a1 * 0.7); ctx.lineTo(c[0] + Math.cos(an) * a2, c[1] + Math.sin(an) * a2 * 0.7); ctx.stroke(); } break; }
          case "rain": { const c = this.cloudAt(st); for (let i = 0; i < 3; i++) { const ag = clamp(age * 1.3 - i * 0.15); if (ag <= 0) continue; const x = c[0] + (i - 1) * 9 * U + Math.sin(ag * 6 + i) * 2.5 * U, y = c[1] + ag * ag * (head[1] - c[1] + 30 * U) * (i === 1 ? 0.95 : 1.2); if (i === 1 && ag > 0.8) continue; ctx.globalAlpha = i === 1 ? 1 : fade(ag, 0.7); this.heartOrStar(ctx, f.what, x, y, 2.6 * U, lw * 0.7); } break; }
          case "bonk": { const x = head[0] + dir * 2 * U, y = head[1] - hr - 3.2 * U - Math.abs(Math.sin(age * Math.PI * 2)) * 4 * U * (1 - age); ctx.globalAlpha = fade(age, 0.8); this.heartOrStar(ctx, f.what, x, y, 3.0 * U, lw * 0.75); break; }
          case "ripple": { if (!s.cupPx) break; const cp = s.cupPx, wl = s.waterline; ctx.lineWidth = lw * 0.6; for (const [r0, al] of [[0, 1], [age, 1 - age]]) { const rr = (16 + r0 * 16) * U; ctx.globalAlpha = al * 0.9; ctx.beginPath(); ctx.ellipse(pl.root[0], wl, rr, rr * (cp.ry / cp.rx), 0, 0.05 * Math.PI, 0.95 * Math.PI); ctx.stroke(); }
            ctx.globalAlpha = 0.85; for (const dx of [-0.5, 0.55]) { const x0 = cp.c[0] + dx * cp.rx, y0 = cp.c[1] - cp.ry * 1.1 - 4 * U; ctx.beginPath(); for (let i = 0; i <= 14; i++) { const u = i / 14, x = x0 + Math.sin(u * 5 + this.curT * 2.4 + dx * 3) * 3 * U * (0.4 + u), y = y0 - u * 26 * U; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.globalAlpha = 0.6; ctx.lineWidth = lw * 0.6; ctx.stroke(); } break; }
          case "splash": { if (!s.cupPx) break; const wl = s.waterline; for (let i = 0; i < (f.small ? 4 : 7); i++) { const an = -Math.PI * (0.12 + 0.76 * i / ((f.small ? 4 : 7) - 1)), v = (24 + (i % 3) * 8) * U * (f.small ? 0.6 : 1), x = pl.root[0] + Math.cos(an) * v * age * 1.3, y = wl + Math.sin(an) * v * age * 2.0 + 70 * U * age * age, sz = 2.2 * U * (1 - age * 0.5);
              ctx.globalAlpha = fade(age, 0.6); ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.moveTo(x, y - sz); ctx.quadraticCurveTo(x + sz * 0.7, y, x, y + sz * 0.6); ctx.quadraticCurveTo(x - sz * 0.7, y, x, y - sz); ctx.stroke(); } break; }
          case "bubbles": { const wl = s.waterline ?? pl.gy; ctx.lineWidth = lw * 0.6; for (let i = 0; i < 3; i++) { const ag = (age * 2 + i * 0.33) % 1, x = pl.root[0] + (i - 1) * 4 * U + Math.sin(ag * 6 + i) * U, y = wl - ag * 8 * U, r = (1.2 + i * 0.4) * U * (0.6 + ag * 0.5); ctx.globalAlpha = Math.sin(ag * Math.PI); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke(); } break; }
          case "noseBubble": { const x = head[0] + dir * 3 * U, y = head[1] + 6 * U, r = (1 + age * 3.4) * U; ctx.lineWidth = lw * 0.6; ctx.globalAlpha = age > 0.92 ? 0 : 1; ctx.beginPath(); ctx.arc(x + dir * r * 0.8, y, r, 0, TAU); ctx.stroke(); break; }
          case "flystar": { const fs = this.fishSpots(s, st), u = clamp(age), x = lerp(fs.water[0], head[0], u) - dir * Math.sin(u * Math.PI) * 10 * U, y = lerp(fs.water[1], head[1] - hr - 5 * U, u) - Math.sin(u * Math.PI) * 60 * U; this.star(ctx, x, y, 6 * U, u * TAU * 1.5, true); break; }
          case "heldstar": { const pt = f.where === "head" ? [head[0], head[1] - hr - 5 * U] : [anchors.handL[0], anchors.handL[1] - 6 * U]; this.star(ctx, pt[0], pt[1], 6 * U, f.where === "head" ? 0.2 : Math.sin(age * 3) * 0.15, true); break; }
          case "splashline": { const fs = this.fishSpots(s, st); ctx.lineWidth = lw * 0.6; ctx.globalAlpha = 0.9; for (const s2 of [-1, 1]) { const x = fs.water[0] + s2 * (4 + (age * 3 % 1) * 6) * U; ctx.beginPath(); ctx.moveTo(x, fs.water[1]); ctx.lineTo(x + s2 * 3 * U, fs.water[1] - 3 * U); ctx.stroke(); } break; }
        }
      }
      ctx.globalAlpha = 1;
      // in a fishing scene the rod stays in hand through every gag
      const rod = k.rod || (s.template === "fishing" && !k.hidden ? { bend: 0, bob: 0, line: P.seated > 0.5 ? 1 : 0 } : null); if (rod) this.rod(ctx, s, Object.assign({}, st, { k: Object.assign({}, k, { rod }) }), lw);
      if (k.acc.foam) this.foam(ctx, s, st, k.acc.foam);
      ctx.restore();
    },
    sparkle(ctx, x, y, s, lw) { ctx.save(); ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x - s, y); ctx.lineTo(x + s, y); ctx.moveTo(x, y - s * 1.25); ctx.lineTo(x, y + s * 1.25); ctx.stroke(); ctx.restore(); },
    star(ctx, x, y, s, rot, big) { ctx.save(); ctx.beginPath(); for (let i = 0; i <= 10; i++) { const a = -Math.PI / 2 + rot + (i * Math.PI) / 5, r = i % 2 ? s * 0.45 : s; const px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); if (big) { ctx.save(); ctx.shadowColor = "transparent"; ctx.fillStyle = "rgba(246,214,120,0.95)"; ctx.fill(); ctx.restore(); } ctx.lineWidth = Math.max(1, ctx.lineWidth * (big ? 0.85 : 0.7)); ctx.stroke(); ctx.restore(); },
    heartOrStar(ctx, what, x, y, s, lw) { ctx.save(); ctx.lineWidth = lw; if (what === "star") this.star(ctx, x, y, s * 1.2, 0, false); else { ctx.beginPath(); for (let i = 0; i <= 40; i++) { const t = (i / 40) * TAU; const px = x + s * Math.sin(t) ** 3, py = y - s * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.closePath(); ctx.stroke(); } ctx.restore(); },
    note(ctx, x, y, s, rot, dbl, lw) { ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.lineWidth = lw; ctx.beginPath(); ctx.ellipse(0, 0, 1.3 * s, 0.95 * s, -0.45, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(1.15 * s, -0.2 * s); ctx.lineTo(1.25 * s, -4.4 * s); ctx.stroke();
      if (dbl) { ctx.beginPath(); ctx.ellipse(3.5 * s, 0.5 * s, 1.3 * s, 0.95 * s, -0.45, 0, TAU); ctx.fill(); ctx.beginPath(); ctx.moveTo(4.6 * s, 0.2 * s); ctx.lineTo(4.7 * s, -3.9 * s); ctx.moveTo(1.25 * s, -4.4 * s); ctx.lineTo(4.7 * s, -3.9 * s); ctx.stroke(); }
      else { ctx.beginPath(); ctx.moveTo(1.25 * s, -4.4 * s); ctx.quadraticCurveTo(3.2 * s, -3.4 * s, 2.6 * s, -1.6 * s); ctx.stroke(); } ctx.restore(); },
    // the dance's notes: pop (one rises from each beat) or a ribbon of five staff lines beside the friend
    notes(ctx, s, st, lw) {
      const { pl, a, k } = st, U = s.U, b = k.cu, x = pl.root[0], gy = pl.gy;
      if (s.notes === "staff") { const want = a.dir, dir = (want > 0 ? x + 116 * U < this.W : x - 116 * U > 0) ? want : -want, gap = 3.6 * U, len = 80 * U, sx = x + dir * 40 * U, sy = gy - 46 * U, t = b;
        const wave = (i) => Math.sin(i * 3.4 + t * 1.6) * 6 * U - i * 22 * U, P = (i, kk) => [sx + dir * i * len, sy + wave(i) + (kk - 2) * gap * (1 - i * 0.18)];
        ctx.save(); ctx.lineWidth = lw * 0.55; for (let kk = 0; kk < 5; kk++) { ctx.beginPath(); for (let i = 0; i <= 24; i++) { const q = P(i / 24, kk); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); } ctx.stroke(); }
        const spots = [[0.22, 3.5], [0.42, 1.5], [0.62, 3], [0.82, 1]], show = (Math.floor(b) % 4) + 1;
        spots.forEach(([i, kk], n) => { if (n >= show) return; const pop = n === show - 1 ? clamp((b % 1) / 0.25) : 1; const q = P(i, kk); this.note(ctx, q[0], q[1] - gap * 0.3, U * 2.0 * (0.6 + 0.4 * M.EZ.back(pop)), -0.18, n === 2, lw * 0.75); });
        ctx.restore(); return; }
      for (let i = 0; i < 4; i++) { const age = ((b - i) % 4 + 4) % 4; if (age > 3.2 || b < i) continue; const side = i % 2 ? 1 : -1, sc = M.EZ.back(clamp(age * 3));
        ctx.globalAlpha = age > 2.4 ? clamp((3.2 - age) / 0.8) : 1; this.note(ctx, x + side * (24 + age * 9) * U + Math.sin(age * 2 + i) * 4 * U, gy - (66 + age * 24) * U, U * 1.9 * sc, Math.sin(age * 1.7 + i) * 0.25, i % 3 === 1, lw * 0.75); }
      ctx.globalAlpha = 1;
    },
    cloudAt(st) { const { pl, a } = st, U = this.cur.U, sk = C.skeleton(a.S.K, st.P), hx = pl.root[0] + sk.headC[0] * U * pl.fx, hy = pl.root[1] + sk.headC[1] * U * pl.sq;
      // the side the friend faces if the cloud fits there, else the other side; then nudged inside the frame
      const fits = (sd) => { const c = hx + sd * 30 * U; return c - 28 * U > 0 && c + 28 * U < this.W; }, side = fits(pl.dir) ? pl.dir : fits(-pl.dir) ? -pl.dir : pl.dir;
      const cx = clamp(hx + side * 30 * U, 28 * U, this.W - 28 * U), cy = Math.max(hy - 36 * U, 20 * U); return [cx, cy, side, hx, hy]; },
    cloud(ctx, s, st, f, lw) { const U = s.U, [cx, cy, side, hx, hy] = this.cloudAt(st), pop = M.EZ.back(clamp(f.pop)), b = st.k.cu;
      ctx.save(); ctx.lineWidth = lw * 0.85;
      const bub = (x, y, r, show) => { if (show <= 0) return; ctx.beginPath(); ctx.arc(x, y, r * M.EZ.back(clamp(show)), 0, TAU); ctx.stroke(); };
      bub(hx + side * 15 * U, hy - 15 * U, 1.8 * U, f.pop * 3); bub(hx + side * 21 * U, hy - 22 * U, 2.8 * U, f.pop * 3 - 0.6);
      const w = 22 * U * pop, h = 14 * U * pop; if (w > 1) { ctx.beginPath(); const n = 7; for (let i = 0; i <= n * 12; i++) { const t = i / (n * 12), an = t * TAU, bump = Math.abs(Math.sin(t * n * Math.PI)) ** 0.6; const x = cx + Math.cos(an) * (w + bump * w * 0.16), y = cy + Math.sin(an) * (h + bump * h * 0.26); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.closePath(); ctx.stroke();
        if (f.pop > 0.7) { const beat = 1 + 0.16 * Math.max(0, Math.cos((b % 1) * TAU)); this.heartOrStar(ctx, f.what, cx, cy + 1 * U, 6 * U * beat, lw * 0.85); } }
      ctx.restore(); },
    fishSpots(s, st) { const { pl } = st, U = s.U, sk = C.skeleton(st.a.S.K, st.P), hand = [pl.root[0] + sk.arms[1].hand[0] * U * pl.fx * pl.sx, pl.root[1] + sk.arms[1].hand[1] * U * pl.sq];
      // the bobber sits on the water past the end of the rock (or pier) the friend sits on, never over the rock itself
      const S = s.stagePx, edge = S.length ? (pl.dir > 0 ? S[S.length - 1][0] : S[0][0]) : pl.root[0], wx = pl.dir > 0 ? Math.max(pl.root[0] + 66 * U, edge + 16 * U) : Math.min(pl.root[0] - 66 * U, edge - 16 * U);
      return { hand, water: [clamp(wx, 8 * U, this.W - 8 * U), pl.gy + 30 * U] }; },
    rod(ctx, s, st, lw) { const { k, pl } = st, U = s.U, r = k.rod, fs = this.fishSpots(s, st), dir = pl.dir;
      const ang = -0.95 - r.bend * 0.5 + (r.bob || 0) * 0.05 - (r.lift || 0) * 1.5, L = 44 * U, base = fs.hand, tipStraight = [base[0] + dir * Math.cos(ang) * L, base[1] + Math.sin(ang) * L];
      const tip = [tipStraight[0] + dir * r.bend * 6 * U, tipStraight[1] + r.bend * 16 * U], mid = [lerp(base[0], tipStraight[0], 0.55), lerp(base[1], tipStraight[1], 0.55) + r.bend * 4 * U];
      ctx.save(); ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(base[0], base[1]); ctx.quadraticCurveTo(mid[0], mid[1], tip[0], tip[1]); ctx.stroke();
      if (r.cast != null) { const w = fs.water, e = M.EZ.out(clamp(r.cast)), mid = [lerp(tip[0], w[0], 0.5), Math.min(tip[1], w[1]) - 24 * U], q = 1 - e, end = [q * q * tip[0] + 2 * q * e * mid[0] + e * e * w[0], q * q * tip[1] + 2 * q * e * mid[1] + e * e * w[1]];
        ctx.lineWidth = lw * 0.35; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo(lerp(tip[0], mid[0], e), lerp(tip[1], mid[1], e), end[0], end[1]); ctx.stroke(); ctx.lineWidth = lw * 0.6; ctx.beginPath(); ctx.arc(end[0], end[1] - 1.4 * U, 1.6 * U, 0, TAU); ctx.stroke(); }
      else if (r.line) { const bob = (r.bob || 0) * 2 * U, w = [fs.water[0], fs.water[1] + bob + (r.tug ? 4 * U * Math.abs(Math.sin(st.k.cu * 8)) : 0)];
        ctx.lineWidth = lw * 0.35; ctx.beginPath(); ctx.moveTo(tip[0], tip[1]); ctx.quadraticCurveTo(lerp(tip[0], w[0], 0.5), lerp(tip[1], w[1], 0.5) + (r.tug ? 0 : 6 * U), w[0], w[1]); ctx.stroke();
        this.bobber(ctx, w[0], w[1], U, lw);
        if (!r.tug) { const ph = (st.k.cu % 1); ctx.globalAlpha = 1 - ph; ctx.beginPath(); ctx.ellipse(w[0], w[1] + 0.6 * U, (4 + ph * 8) * U, (1 + ph * 1.4) * U, 0, 0, Math.PI); ctx.stroke(); ctx.globalAlpha = 1; } }
      ctx.restore(); },
    // the float: a little red-and-white bobber sitting on the water with a ripple line under it, so the line clearly ends in the water
    bobber(ctx, x, y, U, lw) { if (this.propMode) return; /* the float sits on the water by design: not judged as a prop */ ctx.save(); ctx.shadowColor = "transparent"; const r = 2.1 * U;
      ctx.lineWidth = lw * 0.5; ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.moveTo(x - 5 * U, y + 0.6 * U); ctx.quadraticCurveTo(x, y + 1.6 * U, x + 5 * U, y + 0.6 * U); ctx.stroke(); ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.arc(x, y - r * 0.6, r, Math.PI, TAU); ctx.closePath(); ctx.fillStyle = "#F4EFE6"; ctx.fill();
      ctx.beginPath(); ctx.arc(x, y - r * 0.6, r, 0, Math.PI); ctx.closePath(); ctx.fillStyle = "#D2483E"; ctx.fill();
      ctx.lineWidth = lw * 0.45; ctx.strokeStyle = "#3A2A26"; ctx.beginPath(); ctx.arc(x, y - r * 0.6, r, 0, TAU); ctx.stroke(); ctx.restore(); },
    foam(ctx, s, st, k) { const U = s.U, sk = C.skeleton(st.a.S.K, st.P), pl = st.pl, hx = pl.root[0] + sk.headC[0] * U * pl.fx, top = pl.root[1] + (sk.headC[1] - st.a.S.K.head.ry) * U * pl.sq;
      ctx.save(); ctx.shadowColor = "rgba(40,25,15,0.25)"; ctx.shadowBlur = 1.5 * U; ctx.shadowOffsetY = 0.5 * U; const sc = M.EZ.back(clamp(k));
      const blobs = [[0, 0, 6.5], [-5, 1.6, 4.2], [5.2, 1.4, 4.4], [-1.5, -4.2, 4.2], [2.5, -6.8, 2.6]];
      for (const [bx, by, br] of blobs) { const x = hx + bx * U * sc, y = top + (by - 1) * U * sc, r = br * U * sc; const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r); g.addColorStop(0, "#FFFBF2"); g.addColorStop(0.7, "#F1E4CE"); g.addColorStop(1, "#D9C3A2"); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); }
      ctx.restore(); },

    // ---------- the handwritten words (solid ink, written on letter by letter) ----------
    drawWords(s, t) {
      if (!s.words) return; const T = s.words, ctx = this.ctx, { W, H } = this;
      const tStart = this.timeOf(s.b0 + (s.enter ? 2 : 0.5)), reveal = this.film.loop ? 1 : clamp((t - tStart) / 1.6);
      const ink = s.wordsInk, size = T.sizePx, lh = size * (T.leading || 1.05);
      ctx.save(); ctx.font = `${size}px "${T.font}"`; ctx.fillStyle = ink; ctx.textBaseline = "alphabetic";
      const dark = relLum(ink) < 0.3; ctx.shadowColor = dark ? "rgba(255,250,242,0.35)" : "rgba(30,22,22,0.35)"; ctx.shadowBlur = size * 0.08; ctx.shadowOffsetX = size * 0.012; ctx.shadowOffsetY = size * 0.02;
      const mctx = this.meas ? (this.meas.text = this.meas.text || mk(W, H)).getContext("2d") : null; if (mctx) { mctx.font = ctx.font; mctx.fillStyle = "#000"; }
      const units = revealUnits(T.lines, reveal);
      T.lines.forEach((line, li) => {
        const chars = [...line], widths = chars.map((c) => ctx.measureText(c).width), tw = widths.reduce((a, b) => a + b, 0);
        let x = T.at[0] * W - (T.align === "right" ? tw : T.align === "center" ? tw / 2 : 0); const y0 = T.at[1] * H + size + li * lh;
        chars.forEach((c, ci) => { const u = units[li][ci]; if (u.alpha <= 0) { x += widths[ci]; return; } const base = mulberry32(hash("tb", li, ci));
          for (const cx of [ctx, mctx]) { if (!cx) continue; cx.save(); cx.globalAlpha = cx === ctx ? u.alpha : 1; cx.translate(x + widths[ci] / 2, y0 + (base() - 0.5) * size * 0.06); cx.rotate(((T.rot || 0) + (base() - 0.5) * 4) * D2R); cx.scale(u.scale, u.scale); cx.fillText(c, -widths[ci] / 2, 0); cx.restore(); }
          x += widths[ci]; });
      });
      ctx.restore();
    },
    textBox(s) { if (!s.words) return null; const c = this.ctx, T = s.words; c.save(); c.font = `${T.sizePx}px "${T.font}"`; const w = Math.max(...T.lines.map((l) => c.measureText(l).width)); c.restore();
      const x0 = T.at[0] * this.W - (T.align === "right" ? w : T.align === "center" ? w / 2 : 0), y0 = T.at[1] * this.H; return { x0, y0, x1: x0 + w, y1: y0 + T.sizePx * (1 + (T.lines.length - 1) * (T.leading || 1.05)) + T.sizePx * 0.3 }; },

    // ---------- legibility: the drawn line against a ring of photo just around it, in the finished frame ----------
    finishMeasure(s) {
      const { W, H } = this, img = this.ctx.getImageData(0, 0, W, H).data, out = {};
      const L = (i) => relLumRGB(img[i * 4], img[i * 4 + 1], img[i * 4 + 2]);
      for (const role of ["line", "text"]) {
        const cv = this.meas[role]; if (!cv) continue; const md = cv.getContext("2d").getImageData(0, 0, W, H).data, m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = md[i * 4 + 3];
        const R = Math.round(6 * s.U / 4), inS = [], ringS = [];
        const near = new Uint8Array(W * H), rowMax = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (m[y * W + x] > 128) last = x; rowMax[y * W + x] = x - last <= R ? 1 : 0; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (m[y * W + x] > 128) last = x; if (last - x <= R) rowMax[y * W + x] = 1; } }
        for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (rowMax[y * W + x]) last = y; if (y - last <= R) near[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (rowMax[y * W + x]) last = y; if (last - y <= R) near[y * W + x] = 1; } }
        // the photo behind a friend is above the stage: the ledge or seat it stands on is its contact, not its background
        const gy = role === "line" && !s.cupPx ? Array.from({ length: W }, (_, x) => this.ground(s, x) - 2 * s.U) : null;
        for (let i = 0; i < W * H; i += 3) { if (m[i] > 200) inS.push(L(i)); else if (near[i] && m[i] < 8 && (!gy || Math.floor(i / W) < gy[i % W])) ringS.push(L(i)); }
        if (inS.length < 50 || ringS.length < 50) continue;
        inS.sort((a, b) => a - b); ringS.sort((a, b) => a - b);
        const li = inS[inS.length >> 1], lr = ringS[ringS.length >> 1]; out[role] = +ratio(li, lr).toFixed(2);
        const q = li < lr ? ringS[Math.floor(ringS.length * 0.2)] : ringS[Math.floor(ringS.length * 0.8)]; out[role + "Busy"] = +ratio(li, q).toFixed(2);
      }
      out.filled = s.actors.some((a) => !!a.fill); this.lastMeasure = out;
    },
    // ink for each friend and the words: whichever of white and dark ink stands out more from the photo
    // where it will be (white wins on vivid greens and blues when it is at least 2.5:1)
    autoChoices(s) {
      const U = s.U, pick = (c, force) => { if (force && force !== "auto") return force === "dark" ? INK.dark : force === "white" ? INK.white : force;
        // white by default; dark ink only where the photo around the friend is bright (white would read under 2:1)
        const lum = relLumRGB(...c), pale = ratio(relLum(INK.white), lum);
        return pale >= 2.0 ? INK.white : INK.dark; };
      const out = { inks: [], lums: [], fills: [], head: [] };
      for (const a of s.actors) { let xs = a.clips.map((c) => c.x0).concat([a.x]); const x0 = Math.min(...xs), x1 = Math.max(...xs); let R = 0, G = 0, B = 0, n = 0; const Ls = [];
        for (let x = x0 - 10 * U; x <= x1 + 10 * U; x += 6 * U) for (let dy = 8; dy <= 64; dy += 8) { const c = this.sceneColor(s, x, this.ground(s, x) - dy * U, 1); R += c[0]; G += c[1]; B += c[2]; n++; Ls.push(relLumRGB(...c)); }
        const c = [R / n, G / n, B / n]; a.ink = pick(c, s.ink); out.inks.push(a.ink); const lum = relLumRGB(...c); out.lums.push(+lum.toFixed(3));
        // What shows inside the head. A dark, dull photo there (coffee, shadow, a dark pot) reads as a dark
        // face, so the head gets a soft paper fill and a dark-ink face. A vivid mid-tone (a green hedge, a
        // blue sky) reads fine through white lines and stays hollow; a nearly black one does not. The build also fills a friend whose
        // hollow lines fail the legibility check (fill "auto" tries hollow first).
        const sk = C.skeleton(a.S.K, a.S.toSk(a.S.base)); let hr = 0, hg = 0, hb = 0, hn = 0;
        for (const x of [x0, (x0 + x1) / 2, x1]) { const c2 = this.sceneColor(s, x, this.ground(s, x) + sk.headC[1] * U, 2); hr += c2[0]; hg += c2[1]; hb += c2[2]; hn++; }
        const hc = [hr / hn, hg / hn, hb / hn], hl = relLumRGB(...hc), mx = Math.max(...hc), sat = mx > 0 ? (mx - Math.min(...hc)) / mx : 0;
        const darkFace = a.ink === INK.white && hl < FILL.dark && (sat < FILL.vivid || hl < FILL.black);
        // a closed body (a pear, a dress) over a mid-dark photo reads as a grey body: it gets the fill too
        let bl = 1; if (a.S.B.type !== "stick" && a.S.K.fillBody !== false) { let br = 0, bg = 0, bb = 0, bn = 0; for (const x of [x0, (x0 + x1) / 2, x1]) { const c3 = this.sceneColor(s, x, this.ground(s, x) + sk.bc[1] * U, 2); br += c3[0]; bg += c3[1]; bb += c3[2]; bn++; } bl = relLumRGB(br / bn, bg / bn, bb / bn); }
        const greyBody = a.ink === INK.white && bl < FILL.body;
        a.fill = s.fill === "paper" || s.fillAuto === "paper" ? PAPER : s.fill === "none" ? null : darkFace || greyBody ? PAPER : null;
        out.fills.push(a.fill ? "paper" : "none"); out.head.push([+hl.toFixed(3), +sat.toFixed(2)]); }
      if (s.words) { const T = s.words; let at = T.at;
        const zoneLum = (y) => { let l = 0, n = 0; for (let i = 1; i < 10; i++) for (const dy of [0.3, 0.9, 1.6]) { const cc = this.sceneColor(s, (i / 10) * this.W, y * this.H + dy * T.sizePx); l += relLumRGB(...cc); n++; } return l / n; };
        if (s.wordsAuto && !s.wordsFixed) {
          // where the words read best: calm photo, good contrast (in either ink), clear of the friends; tried at
          // the top, the middle and the bottom of the safe zone, on the left or the right
          const c = this.ctx; c.save(); c.font = `${T.sizePx}px "${T.font}"`; const tw = Math.max(...T.lines.map((l2) => c.measureText(l2).width)); c.restore();
          const hgt = T.sizePx * (1 + (T.lines.length - 1) * (T.leading || 1.05)) + T.sizePx * 0.3, inkL = s.wordsInkGiven ? relLum(s.wordsInkGiven) : null;
          const boxes = s.actors.map((a) => { const xs = a.clips.map((cl) => cl.x0).concat([a.x]), sk = C.skeleton(a.S.K, a.S.toSk(a.S.base)), tall = -(sk.headC[1] - a.S.K.head.ry) + 34; // ears, hats and hops above the head
            return [Math.min(...xs) - 24 * U, this.ground(s, a.x) - Math.max(100, tall) * U, Math.max(...xs) + 24 * U, this.ground(s, a.x) + 30 * U]; });
          const cands = []; for (const y of [T.topY, T.topY + 0.1, 0.32, 0.44, T.botY]) if (y >= T.topY - 1e-6 && y <= T.botY + 1e-6) for (const al of ["left", "right"]) cands.push({ y, al, x: al === "left" ? 0.07 : 0.93 });
          const score = (cd) => { const x0 = cd.al === "left" ? cd.x * this.W : cd.x * this.W - tw, y0 = cd.y * this.H, x1 = x0 + tw, y1 = y0 + hgt; let L = [], n = 0;
            const mw = s.mid.width, mh = s.mid.height; for (let i = 0; i <= 24; i++) for (let k = 0; k <= 6; k++) { const px = clamp(Math.round(lerp(x0, x1, i / 24) / this.W * mw), 0, mw - 1), py = clamp(Math.round(lerp(y0, y1, k / 6) / this.H * mh), 0, mh - 1), q = (py * mw + px) * 4; L.push(relLumRGB(s.midData[q], s.midData[q + 1], s.midData[q + 2])); }
            const mean = L.reduce((a, b) => a + b, 0) / L.length, sd = Math.sqrt(L.reduce((a, b) => a + (b - mean) ** 2, 0) / L.length);
            const con = inkL != null ? ratio(inkL, mean) : Math.max(ratio(relLum(INK.white), mean), ratio(relLum(INK.dark), mean));
            const clash = boxes.some((bx) => x1 > bx[0] && x0 < bx[2] && y1 > bx[1] && y0 < bx[3]);
            return (Math.min(con, 6) / (1 + 10 * sd)) * (clash ? 0.05 : 1) * (cd.y === T.topY ? 1.15 : 1); };
          let best = cands[0], bs = -1; for (const cd of cands) { const v = score(cd); if (v > bs) { bs = v; best = cd; } }
          T.align = best.al; at = [best.x, best.y]; T.at = at; }
        let l = 0, n = 0; for (let i = 1; i < 8; i++) for (const dy of [0.3, 0.9, 1.6]) { const cc = this.sceneColor(s, (at[0] + (T.align === "right" ? -1 : 1) * i * 0.06) * this.W, at[1] * this.H + dy * T.sizePx); l += relLumRGB(...cc); n++; }
        const lum = l / n; s.wordsInk = s.wordsInkGiven || (ratio(relLum(INK.white), lum) >= ratio(relLum(INK.dark), lum) ? INK.white : INK.dark); out.wordsAt = at; out.wordsInk = s.wordsInk; out.wordsLum = +lum.toFixed(3); }
      return out;
    },
    grab(type = "image/jpeg", q = 0.93) { return this.cv.toDataURL(type, q).split(",")[1]; },
  };

  // ---------- checks over every frame, without drawing ----------
  // limbs clear of the body; planted feet that never slide; no pops; where the feet and seat touch the
  // stage; that the friend stays in the frame
  // An arm reads as missing when it runs along the body's outline (the two lines merge) or its hand ends
  // inside the body. Outlines are the real shapes: the pear, the dress, the stick spine (an arm that
  // crosses the round head still reads).
  function rigIssues(a, P) {
    const K = a.S.K, sk = C.skeleton(K, P), B = K.body, out = [], MIN = 2.2;
    const bl = (q) => { const c = Math.cos(sk.Lr), s = Math.sin(sk.Lr); return [sk.bc[0] + q[0] * c - q[1] * s, sk.bc[1] + q[0] * s + q[1] * c]; };
    let poly = null, seg = null;
    if (B.type === "pear") { poly = []; for (let j = 0; j < 64; j++) { const th = (j / 64) * TAU, sn = Math.sin(th), cs = Math.cos(th), k = B.pear || 0; poly.push(bl([B.hw * cs * (1 + k * sn), B.hh * sn * (1 - (B.flat ?? 0.06) * Math.max(0, sn) ** 2)])); } }
    else if (B.type === "dress") { const c = [[-B.tw, -B.hh], [B.tw, -B.hh], [B.hw, B.hh], [-B.hw, B.hh]]; poly = []; for (let i = 0; i < 4; i++) for (let k = 0; k < 12; k++) { const p0 = c[i], p1 = c[(i + 1) % 4]; poly.push(bl([lerp(p0[0], p1[0], k / 12), lerp(p0[1], p1[1], k / 12)])); } }
    else seg = [sk.bb, sk.top];
    const head = []; for (let j = 0; j < 48; j++) { const th = (j / 48) * TAU; head.push([sk.headC[0] + Math.cos(th) * K.head.rx, sk.headC[1] + Math.sin(th) * K.head.ry]); }
    const dPoly = (q, P2) => Math.min(...P2.map((o) => Math.hypot(o[0] - q[0], o[1] - q[1])));
    const inPoly = (q, P2) => { let c = false; for (let i = 0, j = P2.length - 1; i < P2.length; j = i++) { const [xi, yi] = P2[i], [xj, yj] = P2[j]; if ((yi > q[1]) !== (yj > q[1]) && q[0] < ((xj - xi) * (q[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
    const dSeg = (q, [p0, p1]) => { const dx = p1[0] - p0[0], dy = p1[1] - p0[1], u = clamp(((q[0] - p0[0]) * dx + (q[1] - p0[1]) * dy) / (dx * dx + dy * dy || 1)); return Math.hypot(q[0] - p0[0] - u * dx, q[1] - p0[1] - u * dy); };
    for (const [i, nm] of [[0, "left arm"], [1, "right arm"]]) {
      if (i === 1 && a.holds) continue; // the held umbrella, balloon or lollipop makes that arm read
      const g = sk.arms[i], pts = []; for (const [p0, p1, from] of [[g.sh, g.el, 0.5], [g.el, g.hand, 0]]) for (let k = 0; k <= 6; k++) { const t = k / 6; if (t < from) continue; pts.push([lerp(p0[0], p1[0], t), lerp(p0[1], p1[1], t)]); }
      const near = pts.filter((q) => (poly ? dPoly(q, poly) < MIN : dSeg(q, seg) < MIN * 0.8)).length / pts.length;
      if (poly && inPoly(g.hand, poly) && dPoly(g.hand, poly) > 1.2) out.push({ limb: nm, issue: "the hand ends inside the body" });
      else if (near > 0.45) out.push({ limb: nm, issue: `runs along the outline (${Math.round(near * 100)}% of it within ${MIN} units)` });
    }
    return out;
  }
  E.motionCheck = function (step = 1) {
    const res = { issues: [], issueCount: 0, slideMax: 0, slides: [], pops: [], popMax: 0, plants: [], bounds: [], seats: [], words: [], sinks: [], sinkCount: 0 };
    const N = Math.round(this.film.drawings), prev = new Map(), vel = new Map(), runs = new Map();
    for (let d = 0; d < N; d += step) {
      const s = this.sceneOf(d), t = d / this.fps, si = this.scenes.indexOf(s);
      for (const a of s.actors) {
        const st = this.state(s, a, t), { k, pl, P } = st, key = `${si}:${a.i}`, U = s.U;
        if (k.hidden) { prev.delete(key); continue; }
        const sk = C.skeleton(a.S.K, P), w = (p) => [pl.root[0] + p[0] * U * pl.fx * pl.sx, pl.root[1] + p[1] * U * pl.sq];
        // the rig: arms clear of the body (not while rolling, hanging or in the cup)
        // an arm on the outline for 0.2 s or more reads as missing; a pass during fast motion doesn't
        { const iss = !(P.spin % 360) && !k.roll && !k.hang && !k.bath && !k.rod ? rigIssues(a, P) : [], run = runs.get(key) || { "left arm": 0, "right arm": 0 };
          for (const nm of ["left arm", "right arm"]) { const hit = iss.find((x) => x.limb === nm); run[nm] = hit ? run[nm] + 1 : 0;
            if (hit && run[nm] >= Math.round(this.fps * 0.2)) { res.issueCount++; if (res.issues.length < 40) res.issues.push(Object.assign({ t: +t.toFixed(2), scene: si + 1, friend: a.key, clip: k.name }, hit)); } }
          runs.set(key, run); }
        // feet: planted feet must not move
        const feet = [0, 1].map((i) => { const f = w(sk.legs[i].foot), lift = i ? P.fRy : P.fLy; return { x: f[0], grounded: !k.air && !k.hang && P.seated < 0.5 && pl.rise < 0.05 && Math.abs(-a.S.so - lift * pl.sq - (this.ground(s, f[0]) - pl.gy) / U) < 0.35 }; });
        // a standing scene keeps its feet on top of the edge: a foot (or the whole friend) below it reads as sunk into the stage
        if (!s.cupPx && !M.TEMPLATES[s.template].seated && !k.hang && !k.air) { const low = Math.min(k.pose.fLy ?? 0, k.pose.fRy ?? 0) + Math.min(0, pl.rise);
          if (low < -1.5) { res.sinkCount++; if (res.sinks.length < 10) res.sinks.push({ t: +t.toFixed(2), scene: si + 1, friend: a.key, clip: k.name, units: +low.toFixed(1) }); } }
        const pv = prev.get(key);
        if (pv && pv.scene === si) { for (const i of [0, 1]) if (feet[i].grounded && pv.feet[i].grounded && !k.slide && !pv.slide) { const dx = Math.abs(feet[i].x - pv.feet[i].x); if (dx > res.slideMax) res.slideMax = dx; if (dx > 0.8) { if (res.slides.length < 20) res.slides.push({ t: +t.toFixed(2), scene: si + 1, friend: a.key, clip: k.name, px: +dx.toFixed(1) }); } } }
        // pops: a joint that jumps in one frame far more than in the frames around it
        const J = [w(sk.headC), w(sk.arms[0].hand), w(sk.arms[1].hand), w(sk.legs[0].foot), w(sk.legs[1].foot), w(sk.bc)];
        if (pv && pv.scene === si) { const v = J.map((p, i) => Math.hypot(p[0] - pv.J[i][0], p[1] - pv.J[i][1]) / U); const vp = vel.get(key);
          if (vp && vp.prev) for (let i = 0; i < v.length; i++) { const spike = vp.v[i], around = Math.max(vp.prev[i], v[i]); if (spike > 4 && spike > 3.5 * around && !vp.spin && vp.dir === pl.dir) { res.pops.push({ t: +vp.t.toFixed(2), scene: si + 1, friend: a.key, clip: vp.clip, joint: ["head", "left hand", "right hand", "left foot", "right foot", "body"][i], units: +spike.toFixed(1) }); } res.popMax = Math.max(res.popMax, spike); }
          const flip = !!(vp && vp.dir !== pl.dir); // the drawing swapping sides at the top of a hop is a cut, not a pop
          vel.set(key, { v, prev: vp ? vp.v : null, t, clip: k.name, spin: !!(P.spin % 360) || flip, dir: pl.dir }); }
        prev.set(key, { feet, J, scene: si, slide: k.slide });
        // the words: a head (with ears, hat and hair) under the handwritten words
        { const tb = this.textBox(s); if (tb) { const hc = w(sk.headC), hx = a.S.K.head.rx * U * 1.25, hyT = a.S.K.head.ry * U * 1.9, hyB = a.S.K.head.ry * U; const wc = res.words[si] || (res.words[si] = { scene: si + 1, frames: 0, hits: 0, t: null });
          wc.frames++; if (hc[0] + hx > tb.x0 && hc[0] - hx < tb.x1 && hc[1] + hyB > tb.y0 && hc[1] - hyT < tb.y1) { wc.hits++; if (wc.t == null) wc.t = +t.toFixed(2); } } }
        // where it touches the stage
        if (!s.cupPx) { for (const f of feet) if (f.grounded) res.plants.push({ scene: si, x: Math.round(f.x / 4) * 4 });
          if (P.seated > 0.5 && !k.hang && pl.rise < 0.1) res.seats.push({ scene: si, x: Math.round(pl.root[0] / 4) * 4 }); }
        // in the frame: the head's top and the sides
        const top = w([sk.headC[0], sk.headC[1] - a.S.K.head.ry * 1.6])[1], xs = J.map((p) => p[0]);
        if (!k.air && top < this.H * 0.03) res.bounds.push({ t: +t.toFixed(2), scene: si + 1, what: "head cut off at the top" });
        if (Math.min(...xs) < -2 * U || Math.max(...xs) > this.W + 2 * U) res.bounds.push({ t: +t.toFixed(2), scene: si + 1, what: "goes out of the frame at the side" });
      }
    }
    const dedupe = (L) => { const seen = new Set(); return L.filter((p) => { const k = `${p.scene}:${p.x}`; if (seen.has(k)) return false; seen.add(k); return true; }); };
    res.plants = dedupe(res.plants); res.seats = dedupe(res.seats);
    res.pops = res.pops.slice(0, 20); res.bounds = res.bounds.slice(0, 10);
    return res;
  };
  // does a real edge lie under these points? compare the photo just above a line with just below it,
  // for lines from 40 px above the stage to 40 px below; returns the strongest change's offset and strength
  E.contact = function (si, x, half) {
    const s = this.scenes[si], W = this.W, H = this.H, k = H / 1920, data = s._data || (s._data = s.photoCv.getContext("2d").getImageData(0, 0, W, H).data), gy = this.ground(s, x);
    const hw = Math.max(4, half || 4 * s.U);
    const band = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (let xx = Math.round(x - hw); xx <= x + hw; xx += 2) for (let y = Math.round(y0); y <= y1; y++) { if (xx < 0 || xx >= W || y < 0 || y >= H) continue; const i = (y * W + xx) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; } return n ? [r / n, g / n, b / n] : [0, 0, 0]; };
    const stepAt = (o) => { const y = gy + o, a = band(y - 14 * k, y - 3 * k), b = band(y + 3 * k, y + 14 * k); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    let best = 0, bo = 0; for (let o = -40 * k; o <= 40 * k; o += 2 * k) { const v = stepAt(o); if (v > best) { best = v; bo = o; } }
    return { offset: +(bo / k).toFixed(0), strength: +best.toFixed(1), atStage: +stepAt(0).toFixed(1) };
  };
  // props (staff, cloud, balloon, umbrella, a flying hat, a fishing line) must lie in clear space, not
  // across objects: the share of their ink that falls on strong edges in the photo
  // strong edges in the photo (a third of the frame's size), shared by the props check and the words' placement
  E.edgeMap = function (s) {
    if (s._edges) return s._edges; const S = 3, w = Math.ceil(this.W / S), h = Math.ceil(this.H / S);
    const c = mk(w, h), x = c.getContext("2d", { willReadFrequently: true }); x.filter = "blur(1px)"; x.drawImage(s.photoCv, 0, 0, w, h); const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); for (let i = 0; i < w * h; i++) g[i] = 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2];
    const e = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx, gx = g[i + 1 - w] + 2 * g[i + 1] + g[i + 1 + w] - g[i - 1 - w] - 2 * g[i - 1] - g[i - 1 + w], gy = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1]; if (Math.hypot(gx, gy) > 150) { e[i] = 1; } }
    const e2 = new Uint8Array(w * h); for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx; if (e[i] || e[i - 1] || e[i + 1] || e[i - w] || e[i + w]) e2[i] = 1; }
    return (s._edges = { e: e2, w, h, S }); };
  // how cluttered the photo is under the words: the share of their box that lies on strong edges (leaves, slats)
  E.clutterAt = function (s, x0, y0, x1, y1) { const m = this.edgeMap(s); let n = 0, hit = 0;
    for (let y = Math.max(0, Math.floor(y0 / m.S)); y < Math.min(m.h, Math.ceil(y1 / m.S)); y++) for (let x = Math.max(0, Math.floor(x0 / m.S)); x < Math.min(m.w, Math.ceil(x1 / m.S)); x++) { n++; hit += m.e[y * m.w + x]; }
    return n ? hit / n : 0; };
  E.wordsClutter = function (si) { const s = this.scenes[si], b = this.textBox(s); return b ? this.clutterAt(s, b.x0, b.y0, b.x1, b.y1) : 0; };
  // the calmest place for the words: tried every 2% down the words' zone, on the left and the right, clear of the friends
  E.calmWords = function (si) { const s = this.scenes[si], T = s.words, U = s.U, c = this.ctx; c.save(); c.font = `${T.sizePx}px "${T.font}"`; const tw = Math.max(...T.lines.map((l) => c.measureText(l).width)); c.restore();
    const hgt = T.sizePx * (1 + (T.lines.length - 1) * (T.leading || 1.05)) + T.sizePx * 0.3;
    // where the friends' heads (with ears, hats and a held umbrella's canopy) actually go during the scene,
    // sampled every sixth frame: the words may not sit over them for more than 5% of it (as words-clear)
    const heads = []; for (let d = s.d0; d < s.d1; d += 6) { const t = d / this.fps; for (const a of s.actors) { const st = this.state(s, a, t); if (st.k.hidden) continue; const sk = C.skeleton(a.S.K, st.P), pl = st.pl;
      const hc = [pl.root[0] + sk.headC[0] * U * pl.fx * pl.sx, pl.root[1] + sk.headC[1] * U * pl.sq], hx = a.S.K.head.rx * U * 1.25, up = (a.holds === "umbrella" ? 2.9 : 1.9) * a.S.K.head.ry * U;
      heads.push([hc[0] - hx * (a.holds === "umbrella" ? 1.8 : 1), hc[1] - up, hc[0] + hx * (a.holds === "umbrella" ? 1.8 : 1), pl.root[1]]); } } // (head to feet)
    const cands = []; for (let y = T.topY; y <= T.botY + 1e-6; y += 0.02) for (const al of ["left", "right"]) { const x = al === "left" ? 0.07 : 0.93, x0 = al === "left" ? x * this.W : x * this.W - tw, y0 = y * this.H, x1 = x0 + tw, y1 = y0 + hgt;
      const hits = heads.filter((bx) => x1 > bx[0] && x0 < bx[2] && y1 > bx[1] && y0 < bx[3]).length; if (hits > heads.length * 0.05) continue;
      // and never down on the stage or the object under it (a bench, a wall)
      if (!s.cupPx && [x0, (x0 + x1) / 2, x1].some((xx) => y1 > this.ground(s, clamp(xx, 0, this.W)) - 6 * U)) continue;
      const cl = this.clutterAt(s, x0, y0, x1, y1);
      cands.push({ cl, at: [x, +y.toFixed(3)], align: al, dist: Math.abs(y - T.at[1]) + (al === T.align ? 0 : 0.03) }); }
    // the nearest calm spot (under half the limit on edges), else the calmest one
    const calm = cands.filter((c) => c.cl <= 0.06).sort((p, q) => p.dist - q.dist);
    return calm[0] || cands.sort((p, q) => p.cl - q.cl)[0] || null; };
  E.propCheck = function (step) {
    const out = []; const S = 3, w = Math.ceil(this.W / S), h = Math.ceil(this.H / S);
    const edges = this.scenes.map((s) => this.edgeMap(s).e);
    const mc = mk(w, h), mx = mc.getContext("2d", { willReadFrequently: true });
    const res = this.scenes.map(() => ({ hit: 0, n: 0, worst: 0, at: 0, clip: 0, clipAt: 0 }));
    // every effect (cloud, notes, sparkles, stars, a flying hat, a balloon) drawn on a canvas a quarter bigger on
    // each side: ink that lands outside the frame is cut off by the frame's edge
    const pad = Math.round(Math.max(w, h) * 0.25), cc = mk(w + 2 * pad, h + 2 * pad), cx = cc.getContext("2d", { willReadFrequently: true });
    for (let d = 0; d < this.film.drawings; d += step) {
      const s = this.sceneOf(d), si = this.scenes.indexOf(s), t = d / this.fps;
      mx.setTransform(1, 0, 0, 1, 0, 0); mx.clearRect(0, 0, w, h); mx.setTransform(1 / S, 0, 0, 1 / S, 0, 0);
      const sts = s.actors.map((a) => Object.assign(this.state(s, a, t), { a }));
      const real = this.ctx; this.ctx = mx; this.propMode = true;
      for (const st of sts) { if (st.k.hidden) continue; mx.save(); if (st.sec.balloon) this.drawBalloon(s, st); this.drawFlyingHat(s, st);
        const keep = st.k.fx; st.k.fx = keep.filter((f) => f.k === "cloud" || f.k === "flystar"); const notes = st.k.notes; if (s.notes !== "staff") st.k.notes = false; const rod = st.k.rod; this.drawFX(s, st, sts); st.k.fx = keep; st.k.notes = notes; st.k.rod = rod; mx.restore();
        if (st.a.holds === "umbrella") { const r = C.renderFriend(mx, st.a.key, st.P, { root: st.pl.root, U: s.U, M: { fx: st.pl.fx, sq: st.pl.sq, spin: st.P.spin || 0 }, style: { ink: "#000", w: 1.3, halo: 0 }, wear: { hold: st.a.wear.hold }, sec: { umbOpen: st.k.acc.umbOpen ?? 1, holdSway: st.sec.holdSway }, onlyHeld: true }); } }
      cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cc.width, cc.height); cx.setTransform(1 / S, 0, 0, 1 / S, pad, pad); this.ctx = cx;
      for (const st of sts) { if (st.k.hidden) continue; cx.save(); if (st.sec.balloon) this.drawBalloon(s, st); this.drawFlyingHat(s, st); this.drawFX(s, st, sts); cx.restore(); }
      { const cd = cx.getImageData(0, 0, cc.width, cc.height).data; let all = 0, outn = 0; for (let y = 0; y < cc.height; y++) for (let x = 0; x < cc.width; x++) { if (cd[(y * cc.width + x) * 4 + 3] <= 100) continue; all++; if (x < pad || x >= pad + w || y < pad || y >= pad + h) outn++; }
        const r0 = res[si]; if (all > 20 && outn / all > r0.clip) { r0.clip = outn / all; r0.clipAt = t; } }
      this.ctx = real; this.propMode = false;
      const md = mx.getImageData(0, 0, w, h).data, E2 = edges[si]; let n = 0, hit = 0; for (let i = 0; i < w * h; i++) if (md[i * 4 + 3] > 100) { n++; if (E2[i]) hit++; }
      const r = res[si]; r.hit += hit; r.n += n; if (n > 40 && hit / n > r.worst) { r.worst = hit / n; r.at = t; }
    }
    return res.map((r, i) => ({ scene: i + 1, share: r.n ? +(r.hit / r.n).toFixed(3) : 0, worst: +r.worst.toFixed(3), at: +r.at.toFixed(2), clipped: +r.clip.toFixed(3), clippedAt: +r.clipAt.toFixed(2) }));
  };

  // the stage finder's overlay: the photo with a coordinate grid and numbered candidate stages
  async function overlay(photoUrl, cands, W) {
    const img = await loadImg(photoUrl), H = Math.round((W * img.height) / img.width), c = mk(W, H), x = c.getContext("2d");
    x.drawImage(img, 0, 0, W, H); x.fillStyle = "rgba(0,0,0,0.18)"; x.fillRect(0, 0, W, H);
    x.lineWidth = 1; x.font = `${Math.round(W / 70)}px sans-serif`; x.fillStyle = "#ffef9a";
    for (let i = 1; i < 20; i++) { const u = i / 20; x.strokeStyle = i % 2 ? "rgba(255,239,154,0.25)" : "rgba(255,239,154,0.6)"; x.beginPath(); x.moveTo(u * W, 0); x.lineTo(u * W, H); x.stroke(); x.beginPath(); x.moveTo(0, u * H); x.lineTo(W, u * H); x.stroke();
      if (i % 2 === 0) { x.fillText(u.toFixed(1), u * W + 3, 14); x.fillText(u.toFixed(1), 3, u * H - 3); } }
    const cols = ["#ff4d4d", "#4dd2ff", "#7dff6a", "#ff8af0", "#ffd24d", "#ffffff", "#b38cff", "#ff9e4d"];
    cands.forEach((cd, i) => { x.strokeStyle = cols[i % cols.length]; x.lineWidth = Math.max(3, W / 300); x.beginPath(); cd.pts.forEach(([u, v], k) => (k ? x.lineTo(u * W, v * H) : x.moveTo(u * W, v * H))); x.stroke();
      const [u, v] = cd.pts[0]; x.fillStyle = cols[i % cols.length]; x.font = `bold ${Math.round(W / 45)}px sans-serif`; x.fillText(`${i + 1} ${cd.kind}`, u * W + 6, v * H - 8); });
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  }

  window.PDF = {
    init: (f) => E.init(f), draw: (d) => { E.curT = d / E.fps; E.draw(d); }, grab: (t, q) => E.grab(t, q),
    measure: (d) => { E.measuring = true; E.curT = d / E.fps; E.draw(d); E.measuring = false; return Object.assign({}, E.lastMeasure || {}); },
    motionCheck: (step) => E.motionCheck(step || 1), contact: (si, x, half) => E.contact(si, x, half), propCheck: (step) => E.propCheck(step || 15),
    textBox: (i) => E.textBox(E.scenes[i]), wordsClutter: (i) => E.wordsClutter(i), calmWords: (i) => E.calmWords(i), overlay,
    // a contact strip of frames (for the preview): cols across, each frame at a third of its size
    strip(ds, cols = 4) { const k = 1 / 3, w = Math.round(E.W * k), h = Math.round(E.H * k), rows = Math.ceil(ds.length / cols), c = mk(cols * w + (cols + 1) * 6, rows * h + (rows + 1) * 6), x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height);
      ds.forEach((d, i) => { E.curT = d / E.fps; E.draw(d); x.drawImage(E.cv, 6 + (i % cols) * (w + 6), 6 + Math.floor(i / cols) * (h + 6), w, h); x.fillStyle = "rgba(0,0,0,0.55)"; x.fillRect(6 + (i % cols) * (w + 6), 6 + Math.floor(i / cols) * (h + 6), 64, 22); x.fillStyle = "#fff"; x.font = "14px sans-serif"; x.fillText(`${(d / E.fps).toFixed(1)}s`, 12 + (i % cols) * (w + 6), 22 + Math.floor(i / cols) * (h + 6)); });
      return c.toDataURL("image/jpeg", 0.88).split(",")[1]; },
    // for the tests: every gag for one friend on a flat stage, through the rig and foot checks
    testGags(key, names, wear, U = 4, beat = 0.5, off = 0) {
      const film = { size: [1080, 1080], fps: 30, beats: Array.from({ length: 200 }, (_, i) => off + i * beat), drawings: 0, scenes: [] };
      E.film = film; E.W = 1080; E.H = 1080; E.fps = 30; E.beats = film.beats; const out = [];
      for (const nm of names) { const [g0, nn] = nm.split(":"), [g, from] = g0.split("@"); const s = { template: "dance", stagePx: [[0, 800], [1080, 800]], U, b0: 0, b1: 60, d0: 0, d1: 900, friends: [{ key, wear }], xs: [0.5], facings: [1], actors: [] };
        const wr = C.resolveWear(key, wear), S = M.Poser(key, wr), a = { i: 0, key, wear: wr, S, U, x: 540, dir: 1, seated: !!M.GAGS[g]?.sit, holds: wr.hold ? wr.hold.item : null, hat: !!(wr.head && C.ITEMS[wr.head.item].hat), room: { left: 60, right: 60 }, clips: [], dropFrom: 200, cup: false, horizon: false, lo: 300, hi: 780, headroom: 150 };
        if (from) a.grooveBar = +from; // "groove@3" starts the dance routine at its fourth move
        const clip = g === "bump" ? null : M.G[g](a, nn ? +nn : M.GAGS[g] ? M.GAGS[g].len : 8); if (!clip) continue; // "bits:6" tries a clip six beats long
        a.clips = [{ name: g, clip, b0: 0, x0: 540, prevEnd: null }]; s.actors = [a]; E.scenes = [s]; film.drawings = Math.round((off + clip.len * beat) * 30); s.d1 = film.drawings + 1;
        const r = E.motionCheck(1); out.push({ gag: nm, issues: r.issueCount, sinks: r.sinkCount, firstSink: r.sinks[0] || null, first: r.issues[0] || null, slideMax: +r.slideMax.toFixed(2), firstSlide: r.slides[0] || null, pops: r.pops.length, firstPop: r.pops[0] || null }); }
      return out; },
    // for the tests: two friends bump into each other (adventure's closer) on a flat ledge
    testBump(keyA, keyB) {
      const film = { size: [1080, 1080], fps: 30, beats: Array.from({ length: 200 }, (_, i) => i * 0.5), drawings: 0, scenes: [] };
      E.film = film; E.W = 1080; E.H = 1080; E.fps = 30; E.beats = film.beats;
      const s = { template: "adventure", stagePx: [[0, 800], [1080, 800]], U: 4, b0: 0, b1: 60, d0: 0, d1: 900, actors: [] };
      const mkA = (key, i, x, dir) => { const wr = C.resolveWear(key, {}), S = M.Poser(key, wr); return { i, key, wear: wr, S, U: 4, x, dir, seated: false, holds: wr.hold ? wr.hold.item : null, hat: !!(wr.head && C.ITEMS[wr.head.item].hat), room: { left: 60, right: 60 }, clips: [], dropFrom: 200, cup: false, horizon: false, lo: 200, hi: 880, headroom: 150 }; };
      const A = mkA(keyA, 0, 420, 1), B = mkA(keyB, 1, 660, -1), pair = M.G.bump(A, B);
      [A, B].forEach((a, i) => { a.clips = [{ name: "bump", clip: pair[i], b0: 0, x0: a.i ? 660 : 420, prevEnd: null }]; a.x = a.clips[0].x0; });
      s.actors = [A, B]; E.scenes = [s]; film.drawings = Math.round(12 * 0.5 * 30); s.d1 = film.drawings + 1;
      const r = E.motionCheck(1); return { issues: r.issueCount, first: r.issues[0] || null, sinks: r.sinkCount, firstSink: r.sinks[0] || null, slideMax: +r.slideMax.toFixed(2), pops: r.pops.length, firstPop: r.pops[0] || null }; },
    // for the tests: a pose with an arm hanging along the body must be caught by the rig check
    testArmsDown(key) { const wr = C.resolveWear(key, {}), S = M.Poser(key, wr), p = S.stand({ aLa: key === "poppy" ? -17 : 0, aLe: 0 }), a = { S, holds: null };
      return rigIssues(a, S.toSk(p)).length; },
    revealUnits, faceGeom: (key, P) => C.faceGeom(C.CAST[key], P),
    gags: () => Object.keys(M.GAGS), templates: () => Object.keys(M.TEMPLATES), cast: () => Object.keys(C.CAST), items: () => C.ITEMS,
  };
})();
