// stick-figure-friends: the cast. A plain stick figure and six line-drawn friends (solid, even, round-capped strokes; hollow
// bodies the photo shows through) wearing filled, made accessories (knit, fur, straw, felt, satin,
// rubber, canvas). One rig: head, body, two 2-joint arms, two 2-joint legs. Accessories hang on slots
// (head, hair, face, neck, body, hands, hold, feet) and can be swapped from the spec.
(function () {
  "use strict";
  const TAU = Math.PI * 2, D = Math.PI / 180;
  const lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
  const rot = (p, a) => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
  function mk(w, h) { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; }
  function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
  function hex2rgb(h) { h = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); }
  function rgb2hex(c) { return "#" + c.map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join(""); }
  function shade(h, k) { const c = hex2rgb(h); if (k < 0) { const dk = [30, 18, 20]; return rgb2hex(c.map((v, i) => lerp(v, dk[i], -k))); } return rgb2hex(c.map((v) => lerp(v, 255, k))); }

  // ---------- frames and paths (character units -> pixels) ----------
  function Frame(T, U, o = [0, 0], a = 0) { this.T = T; this.U = U; this.o = o; this.a = a; }
  Frame.prototype.p = function (x, y) { return this.T(add(this.o, rot([x, y], this.a))); };
  Frame.prototype.loc = function (x, y) { return add(this.o, rot([x, y], this.a)); };
  Frame.prototype.sub = function (o, a = 0) { return new Frame(this.T, this.U, this.loc(o[0], o[1]), this.a + a); };
  function PB(fr) { this.fr = fr; this.p = new Path2D(); }
  PB.prototype.M = function (x, y) { const q = this.fr.p(x, y); this.p.moveTo(q[0], q[1]); return this; };
  PB.prototype.L = function (x, y) { const q = this.fr.p(x, y); this.p.lineTo(q[0], q[1]); return this; };
  PB.prototype.Q = function (cx, cy, x, y) { const c = this.fr.p(cx, cy), q = this.fr.p(x, y); this.p.quadraticCurveTo(c[0], c[1], q[0], q[1]); return this; };
  PB.prototype.C = function (ax, ay, bx, by, x, y) { const a = this.fr.p(ax, ay), b = this.fr.p(bx, by), q = this.fr.p(x, y); this.p.bezierCurveTo(a[0], a[1], b[0], b[1], q[0], q[1]); return this; };
  PB.prototype.A = function (x1, y1, x2, y2, r) { const a = this.fr.p(x1, y1), b = this.fr.p(x2, y2); this.p.arcTo(a[0], a[1], b[0], b[1], r * this.fr.U); return this; };
  PB.prototype.E = function (cx, cy, rx, ry, r = 0, a0 = 0, a1 = TAU, ccw = false) { const c = this.fr.p(cx, cy); this.p.ellipse(c[0], c[1], rx * this.fr.U, ry * this.fr.U, r + this.fr.a, a0, a1, ccw); return this; };
  PB.prototype.Z = function () { this.p.closePath(); return this; };
  const ellP = (fr, cx, cy, rx, ry, r = 0) => new PB(fr).E(cx, cy, rx, ry, r).p;
  function blobP(fr, P, k = 1) { const pb = new PB(fr), n = P.length; pb.M(P[0][0], P[0][1]);
    for (let i = 0; i < n; i++) { const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n], t = k / 6; pb.C(p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t, p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t, p2[0], p2[1]); }
    return pb.Z().p; }
  function curveP(fr, P, k = 1) { const pb = new PB(fr), n = P.length; pb.M(P[0][0], P[0][1]);
    for (let i = 0; i < n - 1; i++) { const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(n - 1, i + 2)], t = k / 6; pb.C(p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t, p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t, p2[0], p2[1]); }
    return pb.p; }
  function rpolyP(fr, P, R) { const pb = new PB(fr), n = P.length, m = mul(add(P[n - 1], P[0]), 0.5); pb.M(m[0], m[1]); for (let i = 0; i < n; i++) { const r = Array.isArray(R) ? R[i] : R; pb.A(P[i][0], P[i][1], P[(i + 1) % n][0], P[(i + 1) % n][1], r); } return pb.Z().p; }
  function sampled(fr, fn, n = 120) { const pb = new PB(fr); for (let i = 0; i < n; i++) { const q = fn((i / n) * TAU); i ? pb.L(q[0], q[1]) : pb.M(q[0], q[1]); } return pb.Z().p; }
  const quadAt = (a, c, b, t) => { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; };
  function lg(ctx, fr, a, b, stops) { const p = fr.p(a[0], a[1]), q = fr.p(b[0], b[1]); const g = ctx.createLinearGradient(p[0], p[1], q[0], q[1]); stops.forEach(([o, c]) => g.addColorStop(o, c)); return g; }
  function rg(ctx, fr, c, r0, r1, stops, c1) { const p = fr.p(c[0], c[1]), q = c1 ? fr.p(c1[0], c1[1]) : p; const g = ctx.createRadialGradient(q[0], q[1], r0 * fr.U, p[0], p[1], r1 * fr.U); stops.forEach(([o, cc]) => g.addColorStop(o, cc)); return g; }

  // ---------- material textures (deterministic: the same every frame, so nothing boils) ----------
  function knit(ctx, fr, x0, x1, y0, y1, sw, sh, base, seed = 1) {
    const r = rng(seed), lt = shade(base, 0.16), dk = shade(base, -0.28);
    ctx.fillStyle = dk; ctx.fill(new PB(fr).M(x0, y0).L(x1, y0).L(x1, y1).L(x0, y1).Z().p);
    for (let y = y0 + sh * 0.5; y < y1 + sh; y += sh) for (let x = x0 + sw * 0.5; x < x1 + sw; x += sw) {
      const j = (r() - 0.5) * 0.06;
      for (const s of [-1, 1]) { ctx.fillStyle = s < 0 ? base : lt; ctx.fill(ellP(fr, x + s * sw * 0.23, y, sw * 0.27, sh * 0.62, s * 0.55 + j)); }
    }
  }
  function speckle(ctx, fr, box, n, col, rmax, seed) { const r = rng(seed); ctx.fillStyle = col; for (let i = 0; i < n; i++) { const x = lerp(box[0], box[2], r()), y = lerp(box[1], box[3], r()); ctx.fill(ellP(fr, x, y, rmax * (0.4 + r() * 0.6), rmax * (0.4 + r() * 0.6))); } }
  function fluff(ctx, fr, c, R, base, seed, k = 1) {
    const r = rng(seed), U = fr.U; ctx.save(); ctx.lineCap = "round";
    ctx.fillStyle = shade(base, -0.12); ctx.fill(ellP(fr, c[0], c[1], R * 0.86, R * 0.86));
    for (let i = 0; i < 220 * k; i++) { const a = r() * TAU, d = Math.sqrt(r()) * R * 0.8, L = R * (0.2 + r() * 0.32), s = [c[0] + Math.cos(a) * d, c[1] + Math.sin(a) * d], e = [s[0] + Math.cos(a + (r() - 0.5)) * L, s[1] + Math.sin(a + (r() - 0.5)) * L];
      const lit = 0.5 - 0.5 * Math.sin(a + 0.8) * (d / R); ctx.strokeStyle = shade(base, lerp(-0.14, 0.14, lit + (r() - 0.5) * 0.3)); ctx.lineWidth = (0.32 + r() * 0.22) * U;
      ctx.stroke(new PB(fr).M(s[0], s[1]).L(e[0], e[1]).p); }
    ctx.restore();
  }
  function fluffBand(ctx, fr, box, base, seed) { const r = rng(seed); ctx.save(); ctx.lineCap = "round";
    for (let i = 0; i < 700; i++) { const x = lerp(box[0], box[2], r()), y = lerp(box[1], box[3], r()), a = r() * TAU, L = (box[3] - box[1]) * (0.1 + r() * 0.16); ctx.strokeStyle = shade(base, lerp(-0.18, 0.08, (y - box[1]) / (box[3] - box[1])) + (r() - 0.5) * 0.08); ctx.lineWidth = (0.3 + r() * 0.2) * fr.U; ctx.stroke(new PB(fr).M(x, y).L(x + Math.cos(a) * L, y + Math.sin(a) * L).p); }
    ctx.restore(); }
  function gloss(ctx, fr, P, w, a = 0.75) { ctx.save(); ctx.strokeStyle = `rgba(255,255,255,${a})`; ctx.lineWidth = w * fr.U; ctx.lineCap = "round"; ctx.stroke(curveP(fr, P)); ctx.restore(); }
  function dashes(ctx, fr, P, col, w, on, off) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w * fr.U; ctx.lineCap = "round"; ctx.setLineDash([on * fr.U, off * fr.U]); ctx.stroke(curveP(fr, P)); ctx.restore(); }
  function edge(ctx, p, col, w, U) { ctx.save(); ctx.strokeStyle = col; ctx.lineWidth = w * U; ctx.lineJoin = "round"; ctx.stroke(p); ctx.restore(); }

  // ---------- the accessory library (filled, made) ----------
  // Head items take a frame at the head's centre and the head's radius. o: { pom: [dx, dy] } moves a
  // pompom or a hat's tip with its own follow-through.
  const ACC = {
    beanie(ctx, fr, r, c = "#B8433A", o = {}) {
      const crown = blobP(fr, [[-r * 1.04, -r * 0.3], [-r * 0.92, -r * 0.86], [-r * 0.46, -r * 1.2], [r * 0.08, -r * 1.3], [r * 0.6, -r * 1.16], [r * 0.98, -r * 0.82], [r * 1.04, -r * 0.3], [0, -r * 0.42]]);
      const pom = add([r * 0.12, -r * 1.36], o.pom || [0, 0]);
      fluff(ctx, fr, pom, r * 0.36, "#F2ECE2", 7);
      ctx.save(); ctx.clip(crown); knit(ctx, fr, -r * 1.3, r * 1.3, -r * 1.5, -r * 0.2, r * 0.25, r * 0.19, c, 3);
      ctx.fillStyle = lg(ctx, fr, [-r, -r * 1.2], [r, -r * 0.3], [[0, "rgba(255,240,225,0.22)"], [0.5, "rgba(255,255,255,0)"], [1, "rgba(40,10,10,0.28)"]]); ctx.fill(crown); ctx.restore();
      edge(ctx, crown, shade(c, -0.45), 0.3, fr.U);
      const cuff = rpolyP(fr, [[-r * 1.12, -r * 0.6], [r * 1.12, -r * 0.6], [r * 1.14, -r * 0.06], [0, -r * 0.16], [-r * 1.14, -r * 0.06]], [r * 0.16, r * 0.16, r * 0.18, r * 2, r * 0.18]);
      const cc = shade(c, -0.08);
      ctx.save(); ctx.clip(cuff); ctx.fillStyle = shade(cc, -0.25); ctx.fill(cuff); const cf = fr.sub([0, -r * 0.33], 0);
      for (let x = -r * 1.3; x < r * 1.3; x += r * 0.2) { ctx.fillStyle = shade(cc, 0.06); ctx.fill(rpolyP(cf, [[x - r * 0.05, -r * 0.4], [x + r * 0.05, -r * 0.4], [x + r * 0.05, r * 0.4], [x - r * 0.05, r * 0.4]], r * 0.04)); }
      ctx.fillStyle = lg(ctx, fr, [0, -r * 0.6], [0, -r * 0.06], [[0, "rgba(255,255,255,0.18)"], [1, "rgba(40,10,10,0.3)"]]); ctx.fill(cuff); ctx.restore(); edge(ctx, cuff, shade(cc, -0.45), 0.3, fr.U);
      // the pompom sits on the crown: drawn again on top where it overlaps the knit
      fluff(ctx, fr, pom, r * 0.36, "#F2ECE2", 7, 0.6);
    },
    // a long striped sleeping cap: its tip hangs down one side and swings
    stocking(ctx, fr, r, c = "#3F7A5A", o = {}) {
      const c2 = "#F3ECDD", p = o.pom || [0, 0], tip = add([r * 1.42, -r * 0.5], p), mid = add([r * 0.5, -r * 1.42], mul(p, 0.4));
      const cap = blobP(fr, [[-r * 1.02, -r * 0.4], [-r * 0.88, -r * 0.98], [-r * 0.26, -r * 1.42], mid, add([r * 1.18, -r * 1.12], mul(p, 0.7)), [tip[0] + r * 0.14, tip[1]], [tip[0] - r * 0.16, tip[1] - r * 0.02], add([r * 0.84, -r * 0.8], mul(p, 0.4)), [r * 1.02, -r * 0.4], [0, -r * 0.5]]);
      ctx.save(); ctx.clip(cap); ctx.fillStyle = c; ctx.fill(cap); ctx.fillStyle = c2; for (let i = 0; i < 4; i++) { const a = -1.72 + i * 0.52, q = fr.sub([-r * 0.05 + i * r * 0.36, -r * 0.8 - r * 0.1 * Math.sin(i * 1.5)], a + 1.72); ctx.fill(rpolyP(q, [[-r * 0.1, -r * 1.2], [r * 0.1, -r * 1.2], [r * 0.1, r * 1.2], [-r * 0.1, r * 1.2]], r * 0.02)); } ctx.restore(); edge(ctx, cap, shade(c, -0.5), 0.3, fr.U);
      const band = rpolyP(fr, [[-r * 1.12, -r * 0.62], [r * 1.12, -r * 0.62], [r * 1.14, -r * 0.1], [0, -r * 0.2], [-r * 1.14, -r * 0.1]], [r * 0.18, r * 0.18, r * 0.2, r * 2, r * 0.2]); ctx.fillStyle = c2; ctx.fill(band); edge(ctx, band, "#B3A78F", 0.3, fr.U); fluff(ctx, fr, tip, r * 0.3, c2, 9);
    },
    // the beanie's turned-up edge on its own (for a hat that is being pulled off)
    beanieCuff(ctx, fr, r, c = "#B8433A") {
      const cuff = rpolyP(fr, [[-r * 1.12, -r * 0.6], [r * 1.12, -r * 0.6], [r * 1.14, -r * 0.06], [0, -r * 0.16], [-r * 1.14, -r * 0.06]], [r * 0.16, r * 0.16, r * 0.18, r * 2, r * 0.18]), cc = shade(c, -0.08);
      ctx.save(); ctx.clip(cuff); ctx.fillStyle = shade(cc, -0.25); ctx.fill(cuff); const cf = fr.sub([0, -r * 0.33], 0);
      for (let x = -r * 1.3; x < r * 1.3; x += r * 0.2) { ctx.fillStyle = shade(cc, 0.06); ctx.fill(rpolyP(cf, [[x - r * 0.05, -r * 0.4], [x + r * 0.05, -r * 0.4], [x + r * 0.05, r * 0.4], [x - r * 0.05, r * 0.4]], r * 0.04)); }
      ctx.fillStyle = lg(ctx, fr, [0, -r * 0.6], [0, -r * 0.06], [[0, "rgba(255,255,255,0.18)"], [1, "rgba(40,10,10,0.3)"]]); ctx.fill(cuff); ctx.restore(); edge(ctx, cuff, shade(cc, -0.45), 0.3, fr.U);
    },
    santa(ctx, fr, r, c = "#C8302C", o = {}) {
      const p = o.pom || [0, 0], tip = add([r * 1.35, -r * 0.62], p);
      const cap = blobP(fr, [[-r * 1.02, -r * 0.42], [-r * 0.82, -r * 1.02], [-r * 0.1, -r * 1.36], add([r * 0.7, -r * 1.22], mul(p, 0.4)), [tip[0] - r * 0.1, tip[1] - r * 0.12], add([r * 0.62, -r * 0.66], mul(p, 0.3)), [r * 1.02, -r * 0.42], [0, -r * 0.5]]);
      ctx.fillStyle = rg(ctx, fr, [-r * 0.2, -r * 1.0], 0, r * 1.5, [[0, shade(c, 0.12)], [0.7, c], [1, shade(c, -0.3)]], [-r * 0.4, -r * 1.15]); ctx.fill(cap);
      ctx.save(); ctx.clip(cap); speckle(ctx, fr, [-r, -r * 1.4, r * 1.6, -r * 0.3], 160, "rgba(90,10,10,0.18)", 0.18, 4); ctx.restore();
      gloss(ctx, fr, [[-r * 0.62, -r * 0.7], [-r * 0.5, -r * 0.98], [-r * 0.28, -r * 1.12]], r * 0.11, 0.8);
      edge(ctx, cap, shade(c, -0.5), 0.3, fr.U);
      const trim = rpolyP(fr, [[-r * 1.15, -r * 0.7], [r * 1.15, -r * 0.7], [r * 1.18, -r * 0.1], [-r * 1.18, -r * 0.1]], r * 0.3);
      ctx.save(); ctx.clip(trim); ctx.fillStyle = "#EFE8DE"; ctx.fill(trim); fluffBand(ctx, fr, [-r * 1.2, -r * 0.7, r * 1.2, -r * 0.1], "#F6F1EA", 5); ctx.restore();
      fluff(ctx, fr, tip, r * 0.32, "#F6F1EA", 9);
    },
    cap(ctx, fr, r, c = "#C7372F") {
      const dome = blobP(fr, [[-r * 1.02, -r * 0.36], [-r * 0.9, -r * 0.92], [-r * 0.36, -r * 1.2], [r * 0.3, -r * 1.18], [r * 0.86, -r * 0.88], [r * 1.0, -r * 0.4], [0, -r * 0.48]]);
      ctx.fillStyle = rg(ctx, fr, [0, -r * 0.8], 0, r * 1.3, [[0, shade(c, 0.1)], [0.75, c], [1, shade(c, -0.32)]], [-r * 0.3, -r * 1.05]); ctx.fill(dome);
      ctx.save(); ctx.clip(dome); ctx.strokeStyle = shade(c, -0.35); ctx.lineWidth = 0.28 * fr.U; for (const k of [-0.42, 0.12, 0.6]) ctx.stroke(curveP(fr, [[k * r * 0.5, -r * 1.2], [k * r * 1.1, -r * 0.8], [k * r * 1.5, -r * 0.4]]));
      dashes(ctx, fr, [[-r * 0.98, -r * 0.5], [0, -r * 0.6], [r * 0.98, -r * 0.5]], shade(c, 0.25), 0.2, 0.5, 0.5); ctx.restore();
      gloss(ctx, fr, [[-r * 0.66, -r * 0.62], [-r * 0.6, -r * 0.88], [-r * 0.36, -r * 1.06]], r * 0.09, 0.6);
      edge(ctx, dome, shade(c, -0.5), 0.3, fr.U);
      const brim = blobP(fr, [[r * 0.4, -r * 0.5], [r * 1.0, -r * 0.62], [r * 1.72, -r * 0.5], [r * 1.78, -r * 0.34], [r * 1.0, -r * 0.3], [r * 0.4, -r * 0.36]]);
      ctx.fillStyle = lg(ctx, fr, [0, -r * 0.62], [0, -r * 0.3], [[0, shade(c, 0.05)], [1, shade(c, -0.35)]]); ctx.fill(brim); edge(ctx, brim, shade(c, -0.5), 0.3, fr.U);
      dashes(ctx, fr, [[r * 0.6, -r * 0.46], [r * 1.2, -r * 0.48], [r * 1.66, -r * 0.42]], shade(c, 0.3), 0.18, 0.45, 0.45);
      ctx.fillStyle = shade(c, -0.1); ctx.fill(ellP(fr, -r * 0.04, -r * 1.2, r * 0.13, r * 0.09));
    },
    straw(ctx, fr, r, c = "#E2C07A", band = "#B5473A") {
      const brim = ellP(fr, 0, -r * 0.6, r * 1.62, r * 0.32);
      const weave = (P, box) => { ctx.save(); ctx.clip(P); ctx.fillStyle = c; ctx.fill(P); const st = r * 0.11, rr = rng(11);
        for (let y = box[1]; y < box[3]; y += st) for (let x = box[0] + (Math.round(y / st) % 2 ? st / 2 : 0); x < box[2]; x += st) { ctx.fillStyle = shade(c, (rr() - 0.5) * 0.2 + 0.08); ctx.fill(ellP(fr, x, y, st * 0.46, st * 0.26, 0)); ctx.fillStyle = shade(c, -0.12 + (rr() - 0.5) * 0.1); ctx.fill(ellP(fr, x + st / 2, y + st * 0.05, st * 0.2, st * 0.36)); }
        ctx.restore(); };
      weave(brim, [-r * 1.7, -r * 1.0, r * 1.7, -r * 0.2]);
      ctx.save(); ctx.clip(brim); ctx.fillStyle = rg(ctx, fr, [0, -r * 0.6], r * 0.5, r * 1.6, [[0, "rgba(60,30,0,0.25)"], [0.5, "rgba(0,0,0,0)"], [1, "rgba(60,30,0,0.2)"]]); ctx.fill(brim); ctx.restore(); edge(ctx, brim, shade(c, -0.45), 0.28, fr.U);
      const crown = blobP(fr, [[-r * 0.74, -r * 0.6], [-r * 0.7, -r * 1.06], [-r * 0.2, -r * 1.24], [r * 0.3, -r * 1.22], [r * 0.7, -r * 1.06], [r * 0.74, -r * 0.6], [0, -r * 0.52]]);
      weave(crown, [-r, -r * 1.3, r, -r * 0.5]);
      ctx.save(); ctx.clip(crown); ctx.fillStyle = band; ctx.fill(new PB(fr).M(-r, -r * 0.88).L(r, -r * 0.88).L(r, -r * 0.62).L(-r, -r * 0.62).Z().p); ctx.fillStyle = lg(ctx, fr, [-r * 0.7, 0], [r * 0.7, 0], [[0, "rgba(255,240,200,0.25)"], [1, "rgba(60,20,0,0.3)"]]); ctx.fill(crown); ctx.restore(); edge(ctx, crown, shade(c, -0.45), 0.28, fr.U);
    },
    beret(ctx, fr, r, c = "#8E2F35") {
      const b = blobP(fr, [[-r * 1.0, -r * 0.66], [-r * 0.82, -r * 1.06], [-r * 0.1, -r * 1.26], [r * 0.7, -r * 1.16], [r * 1.12, -r * 0.84], [r * 0.95, -r * 0.6], [0, -r * 0.74]]);
      ctx.fillStyle = rg(ctx, fr, [0, -r * 0.9], 0, r * 1.3, [[0, shade(c, 0.12)], [0.7, c], [1, shade(c, -0.35)]], [-r * 0.3, -r * 1.1]); ctx.fill(b);
      ctx.save(); ctx.clip(b); speckle(ctx, fr, [-r * 1.2, -r * 1.3, r * 1.2, -r * 0.5], 400, "rgba(255,220,220,0.12)", 0.12, 21); speckle(ctx, fr, [-r * 1.2, -r * 1.3, r * 1.2, -r * 0.5], 400, "rgba(30,0,0,0.14)", 0.12, 22);
      ctx.strokeStyle = shade(c, -0.3); ctx.lineWidth = 0.6 * fr.U; ctx.stroke(curveP(fr, [[-r * 0.98, -r * 0.7], [0, -r * 0.8], [r * 0.98, -r * 0.64]])); ctx.restore(); edge(ctx, b, shade(c, -0.5), 0.3, fr.U);
      ctx.save(); ctx.strokeStyle = shade(c, -0.15); ctx.lineCap = "round"; ctx.lineWidth = 0.7 * fr.U; ctx.stroke(curveP(fr, [[-r * 0.08, -r * 1.22], [-r * 0.06, -r * 1.36], [r * 0.1, -r * 1.42]])); ctx.restore();
    },
    party(ctx, fr, r, c = "#E8B64E", o = {}) { // a cone on the head, leaning a little forward
      const c2 = "#C84A4A", pf = fr.sub([r * 0.22, -r * 0.86], 0.22), h = r * 1.0, w = r * 0.44, cone = rpolyP(pf, [[-w, 0], [0, -h], [w, 0]], [r * 0.08, r * 0.05, r * 0.08]);
      ctx.save(); ctx.clip(cone); ctx.fillStyle = c; ctx.fill(cone); ctx.fillStyle = c2; for (let i = -6; i < 6; i++) ctx.fill(new PB(pf).M(-w * 2, -h * 0.18 * i).L(w * 2, -h * 0.18 * i - h * 0.5).L(w * 2, -h * 0.18 * i - h * 0.5 - h * 0.07).L(-w * 2, -h * 0.18 * i - h * 0.07).Z().p);
      ctx.fillStyle = lg(ctx, pf, [-w, 0], [w, 0], [[0, "rgba(255,255,240,0.3)"], [0.45, "rgba(255,255,255,0)"], [1, "rgba(40,20,0,0.35)"]]); ctx.fill(cone); ctx.restore(); edge(ctx, cone, shade(c2, -0.4), 0.28, fr.U);
      fluff(ctx, pf, add([0, -h - r * 0.12], o.pom ? mul(o.pom, 0.5) : [0, 0]), r * 0.22, "#F3E9DA", 13, 0.7);
    },
    flowerCrown(ctx, fr, r, c, o = {}, ry = r * 0.9) {
      const cols = ["#E58C8C", "#F3E0B5", "#D96A6A", "#F0B6C0"], leaf = "#6E9A5A";
      const P = []; for (let i = 0; i <= 6; i++) { const a = lerp(-2.6, -0.54, i / 6); P.push([Math.cos(a) * r * 1.0, Math.sin(a) * ry * 0.94]); }
      for (let i = 0; i < 6; i++) { const m = mul(add(P[i], P[i + 1]), 0.5), a = Math.atan2(P[i + 1][1] - P[i][1], P[i + 1][0] - P[i][0]) + (i % 2 ? 0.5 : -0.5); const lf = fr.sub(m, a);
        const p = blobP(lf, [[-2.4, 0], [0, -1.1], [2.4, 0], [0, 1.1]]); ctx.fillStyle = lg(ctx, lf, [0, -1], [0, 1], [[0, shade(leaf, 0.15)], [1, shade(leaf, -0.25)]]); ctx.fill(p); ctx.save(); ctx.strokeStyle = shade(leaf, 0.3); ctx.lineWidth = 0.18 * fr.U; ctx.stroke(new PB(lf).M(-2, 0).L(2, 0).p); ctx.restore(); }
      P.forEach(([x, y], i) => { const fl = fr.sub([x, y], i * 0.7), sz = i % 2 ? 1.9 : 2.35, fc = (c && i % 2 === 0) ? c : cols[i % cols.length];
        for (let k = 0; k < 5; k++) { const a = (k / 5) * TAU, pc = [Math.cos(a) * sz * 0.62, Math.sin(a) * sz * 0.62]; const pp = ellP(fl, pc[0], pc[1], sz * 0.58, sz * 0.48, a);
          ctx.fillStyle = rg(ctx, fl, pc, 0, sz * 0.62, [[0, shade(fc, 0.25)], [1, shade(fc, -0.12)]], [pc[0] * 0.6, pc[1] * 0.6]); ctx.fill(pp); }
        ctx.fillStyle = rg(ctx, fl, [0, 0], 0, sz * 0.36, [[0, "#F6D77E"], [1, "#C98F2E"]], [-0.2, -0.2]); ctx.fill(ellP(fl, 0, 0, sz * 0.34, sz * 0.34)); });
    },
    headphones(ctx, fr, r, c = "#3E4A57", o = {}, ry = r) {
      const cup = "#D9A441", arc = []; for (let i = 0; i <= 30; i++) { const a = lerp(Math.PI + 0.15, TAU - 0.15, i / 30); arc.push([Math.cos(a) * (r + 1.5), Math.sin(a) * (ry + 1.9)]); }
      ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = shade(c, -0.3); ctx.lineWidth = 2.5 * fr.U; ctx.stroke(curveP(fr, arc)); ctx.strokeStyle = c; ctx.lineWidth = 1.9 * fr.U; ctx.stroke(curveP(fr, arc));
      ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 0.4 * fr.U; ctx.stroke(curveP(fr, arc.slice(4, 20).map(([x, y]) => [x * 0.98, y * 0.98 - 0.4]))); ctx.restore();
      for (const s of [-1, 1]) { const cf = fr.sub([s * (r + 0.9), 1], 0);
        ctx.fillStyle = "#B9B5AE"; ctx.fill(rpolyP(cf, [[-0.6, -7.6], [0.6, -7.6], [0.6, -4], [-0.6, -4]], 0.3));
        const cu = rpolyP(cf, [[-2.9, -5], [2.9, -5], [2.9, 5], [-2.9, 5]], 2.7); ctx.fillStyle = lg(ctx, cf, [-3, -5], [3, 5], [[0, shade(cup, 0.2)], [1, shade(cup, -0.3)]]); ctx.fill(cu); edge(ctx, cu, shade(cup, -0.5), 0.25, fr.U);
        const pad = rpolyP(cf, [[s * 1.2 - 1.5, -4.2], [s * 1.2 + 1.5, -4.2], [s * 1.2 + 1.5, 4.2], [s * 1.2 - 1.5, 4.2]], 1.4); ctx.fillStyle = shade(c, -0.05); ctx.fill(pad);
        dashes(ctx, cf, [[s * 1.2, -3.4], [s * 1.2, 3.4]], "rgba(255,255,255,0.35)", 0.18, 0.5, 0.5);
        gloss(ctx, cf, [[-s * 1.4, -3.4], [-s * 1.6, -1]], 0.4, 0.55); }
    },
    bow(ctx, fr, s = 1, c = "#E07C8A") {
      const wing = (sx) => blobP(fr, [[0, 0], [sx * 1.6 * s, -2.6 * s], [sx * 4.4 * s, -2.8 * s], [sx * 5.2 * s, 0], [sx * 4.4 * s, 2.6 * s], [sx * 1.6 * s, 2.2 * s]]);
      for (const sx of [-1, 1]) { const tail = blobP(fr, [[0, 0.5 * s], [sx * 1.6 * s, 3.4 * s], [sx * 2.4 * s, 5.4 * s], [sx * 1.0 * s, 5.0 * s], [sx * 0.2 * s, 2 * s]]); ctx.fillStyle = shade(c, -0.15); ctx.fill(tail); edge(ctx, tail, shade(c, -0.5), 0.22, fr.U); }
      for (const sx of [-1, 1]) { const w = wing(sx); ctx.fillStyle = rg(ctx, fr, [sx * 3 * s, 0], 0, 4 * s, [[0, shade(c, 0.22)], [0.6, c], [1, shade(c, -0.3)]], [sx * 2.4 * s, -1 * s]); ctx.fill(w);
        ctx.save(); ctx.clip(w); ctx.strokeStyle = shade(c, -0.3); ctx.lineWidth = 0.22 * fr.U; ctx.lineCap = "round"; ctx.stroke(curveP(fr, [[sx * 1 * s, -0.4 * s], [sx * 3 * s, -1.2 * s], [sx * 4.4 * s, -1.0 * s]])); ctx.stroke(curveP(fr, [[sx * 1 * s, 0.6 * s], [sx * 3 * s, 1.2 * s], [sx * 4.2 * s, 1.4 * s]])); ctx.restore();
        gloss(ctx, fr, [[sx * 1.8 * s, -1.6 * s], [sx * 3.2 * s, -2.1 * s]], 0.35 * s, 0.6); edge(ctx, w, shade(c, -0.5), 0.22, fr.U); }
      const k = ellP(fr, 0, 0, 1.3 * s, 1.6 * s); ctx.fillStyle = shade(c, -0.08); ctx.fill(k); edge(ctx, k, shade(c, -0.5), 0.22, fr.U); gloss(ctx, fr, [[-0.4 * s, -0.8 * s], [0.2 * s, -0.9 * s]], 0.3 * s, 0.6);
    },
    glasses(ctx, fr, ex, ey, rr, c = "#2F2622") {
      const hi = "#C9A15A"; ctx.save(); ctx.lineCap = "round";
      for (const s of [-1, 1]) { const p = ellP(fr, s * ex, ey, rr, rr * 0.94); ctx.fillStyle = "rgba(235,245,255,0.16)"; ctx.fill(p); ctx.strokeStyle = c; ctx.lineWidth = 0.75 * fr.U; ctx.stroke(p);
        ctx.strokeStyle = hi; ctx.lineWidth = 0.22 * fr.U; ctx.stroke(new PB(fr).E(s * ex, ey, rr, rr * 0.94, 0, -2.6, -1.4).p);
        ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 0.35 * fr.U; ctx.stroke(new PB(fr).M(s * ex + rr * 0.15, ey - rr * 0.55).L(s * ex + rr * 0.55, ey - rr * 0.12).p); }
      ctx.strokeStyle = c; ctx.lineWidth = 0.7 * fr.U; ctx.stroke(new PB(fr).M(-ex + rr * 0.96, ey - 0.4).Q(0, ey - 1.8, ex - rr * 0.96, ey - 0.4).p); ctx.restore();
    },
    scarf(ctx, fr, w, c = "#B93A35", flow = 0, stripe = "#F1E9DE") { // fr: neck frame; the tail trails with flow
      const wrap = blobP(fr, [[-w, -1.6], [-w * 0.4, -2.4], [w * 0.4, -2.4], [w, -1.6], [w * 1.05, 1.4], [w * 0.4, 2.8], [-w * 0.4, 2.8], [-w * 1.05, 1.4]]);
      const t0 = [w * 0.35, 1.5], t1 = [w * 0.6 + flow * 3, 6 - Math.abs(flow) * 1.5], t2 = [w * 0.5 + flow * 7, 11 - Math.abs(flow) * 3.5];
      const N = 24, wd = 2.0, Lp = [], Rp = []; for (let i = 0; i <= N; i++) { const t = i / N, p = quadAt(t0, t1, t2, t), q = quadAt(t0, t1, t2, Math.min(1, t + 0.01)), d = norm(sub(q, p)), n = [-d[1], d[0]], ww = wd * (1 - t * 0.08) * (1 + 0.06 * Math.sin(t * 9)); Lp.push(add(p, mul(n, ww))); Rp.push(add(p, mul(n, -ww))); }
      const tailP = new PB(fr); Lp.forEach(([x, y], i) => (i ? tailP.L(x, y) : tailP.M(x, y))); Rp.reverse().forEach(([x, y]) => tailP.L(x, y)); tailP.Z();
      const end = quadAt(t0, t1, t2, 1), dEnd = norm(sub(end, quadAt(t0, t1, t2, 0.95)));
      ctx.save(); ctx.lineCap = "round"; const rr = rng(5); for (let i = 0; i < 9; i++) { const k = lerp(-0.9, 0.9, i / 8), n = [-dEnd[1], dEnd[0]], s = add(end, mul(n, k * wd * 0.92)), e = add(s, add(mul(dEnd, 1.6 + rr() * 0.8), mul(n, flow * 0.3)));
        ctx.strokeStyle = shade(c, -0.12 + rr() * 0.1); ctx.lineWidth = 0.45 * fr.U; ctx.stroke(new PB(fr).M(s[0], s[1]).L(e[0], e[1]).p); } ctx.restore();
      for (const [P, seed, rotA] of [[tailP.p, 8, Math.atan2(dEnd[1], dEnd[0]) - Math.PI / 2], [wrap, 9, 0]]) { ctx.save(); ctx.clip(P); const kf = fr.sub(P === wrap ? [0, 0] : t1, rotA); knit(ctx, kf, -w * 1.6, w * 1.6, -14, 14, 1.5, 1.15, c, seed);
        if (P !== wrap && stripe) { ctx.fillStyle = stripe; for (const t of [0.72, 0.84]) { const p = quadAt(t0, t1, t2, t); ctx.globalAlpha = 0.95; ctx.fill(ellP(fr, p[0], p[1], wd * 1.3, 0.45, Math.atan2(dEnd[1], dEnd[0]) + Math.PI / 2)); } ctx.globalAlpha = 1; }
        ctx.fillStyle = lg(ctx, fr, [0, -2.4], [0, 3], [[0, "rgba(255,230,220,0.2)"], [1, "rgba(30,0,0,0.3)"]]); ctx.fill(P); ctx.restore(); edge(ctx, P, shade(c, -0.5), 0.25, fr.U); }
      ctx.save(); ctx.clip(wrap); ctx.strokeStyle = shade(c, -0.4); ctx.lineWidth = 0.35 * fr.U; ctx.stroke(curveP(fr, [[-w * 0.2, -2.2], [w * 0.05, 0.4], [-w * 0.1, 2.8]])); ctx.restore();
    },
    collar(ctx, fr, w, c = "#7A4B2E", swing = 0) {
      const bell = "#D9A93E", band = blobP(fr, [[-w, -1.0], [0, -1.4], [w, -1.0], [w * 1.02, 0.9], [0, 1.6], [-w * 1.02, 0.9]]);
      ctx.fillStyle = lg(ctx, fr, [0, -1.4], [0, 1.6], [[0, shade(c, 0.2)], [1, shade(c, -0.25)]]); ctx.fill(band); edge(ctx, band, shade(c, -0.5), 0.22, fr.U);
      dashes(ctx, fr, [[-w * 0.92, -0.2], [0, 0.2], [w * 0.92, -0.2]], shade(c, 0.45), 0.16, 0.45, 0.4);
      const bf = fr.sub([0, 1.2], swing), b = ellP(bf, 0, 2.2, 2.1, 2.1); ctx.fillStyle = rg(ctx, bf, [0, 2.2], 0, 2.3, [[0, "#FFF1C2"], [0.35, bell], [1, shade(bell, -0.45)]], [-0.7, 1.4]); ctx.fill(b); edge(ctx, b, shade(bell, -0.55), 0.22, fr.U);
      ctx.save(); ctx.strokeStyle = shade(bell, -0.6); ctx.lineWidth = 0.3 * fr.U; ctx.lineCap = "round"; ctx.stroke(new PB(bf).M(-1.4, 2.6).L(1.4, 2.6).p); ctx.fillStyle = shade(bell, -0.6); ctx.fill(ellP(bf, 0, 3.5, 0.45, 0.45)); ctx.restore();
      gloss(ctx, bf, [[-1.1, 1.4], [-0.6, 0.9]], 0.4, 0.85);
    },
    // feet: a frame at the ankle, +x toward the toe, y down
    boots(ctx, fr, c = "#25252A") { const P = rpolyP(fr, [[-2.4, -6.4], [2.0, -6.4], [2.2, -1.6], [5.6, -0.8], [6.2, 2.3], [-2.8, 2.3]], [0.8, 0.8, 1.6, 2.0, 0.9, 0.9]);
      ctx.fillStyle = lg(ctx, fr, [-2.6, -6], [5, 2], [[0, shade(c, 0.22)], [0.6, c], [1, shade(c, -0.4)]]); ctx.fill(P);
      ctx.fillStyle = shade(c, -0.25); ctx.fill(rpolyP(fr, [[-2.9, 1.2], [6.3, 1.2], [6.3, 2.4], [-2.9, 2.4]], 0.5));
      ctx.fillStyle = shade(c, 0.12); ctx.fill(rpolyP(fr, [[-2.6, -6.6], [2.2, -6.6], [2.2, -5.3], [-2.6, -5.3]], 0.6));
      gloss(ctx, fr, [[-1.4, -4.6], [-1.5, -1.6], [-0.6, 0.2]], 0.55, 0.65); gloss(ctx, fr, [[3.2, -0.6], [4.6, -0.3]], 0.4, 0.5); edge(ctx, P, shade(c, -0.6), 0.22, fr.U); },
    sneakers(ctx, fr, c = "#C93A33") { const up = rpolyP(fr, [[-2.8, -3.4], [1.4, -3.6], [3.0, -1.4], [6.2, -0.4], [6.6, 1.2], [-3.0, 1.2]], [1.0, 1.2, 1.2, 1.6, 0.8, 0.8]);
      ctx.fillStyle = lg(ctx, fr, [0, -3.6], [0, 1.2], [[0, shade(c, 0.15)], [1, shade(c, -0.25)]]); ctx.fill(up); edge(ctx, up, shade(c, -0.55), 0.22, fr.U);
      const toe = blobP(fr, [[3.6, -0.6], [5.6, -0.4], [6.6, 0.6], [5.6, 1.2], [3.4, 1.0]]); ctx.fillStyle = "#F4F0E8"; ctx.fill(toe);
      const sole = rpolyP(fr, [[-3.2, 0.9], [6.9, 0.9], [6.9, 2.5], [-3.2, 2.5]], 0.8); ctx.fillStyle = "#F7F4EE"; ctx.fill(sole); edge(ctx, sole, "#BDB5AA", 0.2, fr.U);
      ctx.save(); ctx.strokeStyle = "#CFC7BC"; ctx.lineWidth = 0.22 * fr.U; ctx.stroke(new PB(fr).M(-3, 1.7).L(6.8, 1.7).p); ctx.strokeStyle = "#FFFFFF"; ctx.lineWidth = 0.38 * fr.U; ctx.lineCap = "round";
      for (let i = 0; i < 3; i++) { const x = 0.2 + i * 1.1, y = -2.7 + i * 0.75; ctx.stroke(new PB(fr).M(x - 0.6, y - 0.4).L(x + 0.6, y + 0.4).p); ctx.stroke(new PB(fr).M(x - 0.6, y + 0.4).L(x + 0.6, y - 0.4).p); } ctx.restore();
      ctx.fillStyle = "#F4F0E8"; ctx.fill(ellP(fr, -1.6, -0.9, 0.9, 0.9)); ctx.fillStyle = c; ctx.fill(ellP(fr, -1.6, -0.9, 0.5, 0.5)); },
    maryjanes(ctx, fr, c = "#1F1C1E") { const s = blobP(fr, [[-2.6, -1.6], [1.6, -2.4], [5.2, -1.0], [6.0, 1.0], [5, 2.2], [-2.8, 2.2]]);
      ctx.fillStyle = lg(ctx, fr, [-2, -2.4], [5, 2], [[0, shade(c, 0.25)], [1, c]]); ctx.fill(s); edge(ctx, s, "#000", 0.2, fr.U);
      ctx.save(); ctx.strokeStyle = shade(c, 0.12); ctx.lineWidth = 0.7 * fr.U; ctx.lineCap = "round"; ctx.stroke(new PB(fr).M(-1.6, -1.8).Q(0.6, -3.4, 2.4, -2).p); ctx.restore();
      ctx.fillStyle = "#E7D9C6"; ctx.fill(ellP(fr, 2.3, -2.0, 0.42, 0.42)); gloss(ctx, fr, [[1.8, -1.2], [3.8, -0.8]], 0.4, 0.7); ctx.fillStyle = "#4A3E38"; ctx.fill(rpolyP(fr, [[-2.9, 1.6], [6, 1.6], [6, 2.5], [-2.9, 2.5]], 0.4)); },
    mittens(ctx, fr, c = "#B93A35") { // fr: hand frame, +x along the forearm
      const P = blobP(fr, [[-0.8, -1.9], [1.6, -2.2], [3.2, -1.2], [3.3, 1.2], [1.8, 2.1], [-0.8, 1.8]]); const th = blobP(fr, [[0.6, -1.4], [1.2, -3.4], [2.2, -3.6], [2.4, -2.0]]);
      for (const p of [th, P]) { ctx.save(); ctx.clip(p); knit(ctx, fr, -2, 4, -4, 3, 1.2, 0.95, c, 31); ctx.fillStyle = lg(ctx, fr, [0, -2], [0, 2], [[0, "rgba(255,230,220,0.2)"], [1, "rgba(30,0,0,0.3)"]]); ctx.fill(p); ctx.restore(); edge(ctx, p, shade(c, -0.5), 0.2, fr.U); }
      const cuff = rpolyP(fr, [[-1.8, -2.1], [-0.2, -2.1], [-0.2, 2.1], [-1.8, 2.1]], 0.6); ctx.fillStyle = "#EFE6DA"; ctx.fill(cuff); edge(ctx, cuff, "#B8AC9C", 0.18, fr.U); },
    backpack(ctx, fr, c = "#B8734A") { // fr: the body's back, origin at the body centre
      const flap = shade(c, -0.18), P = rpolyP(fr, [[-8.4, -8], [6, -8], [6.4, 8.4], [-8.8, 8.4]], [3.4, 3.4, 2.6, 2.6]);
      ctx.fillStyle = lg(ctx, fr, [-8, -8], [6, 8], [[0, shade(c, 0.15)], [1, shade(c, -0.25)]]); ctx.fill(P); ctx.save(); ctx.clip(P); speckle(ctx, fr, [-9, -9, 7, 9], 220, "rgba(255,255,255,0.08)", 0.15, 41); speckle(ctx, fr, [-9, -9, 7, 9], 220, "rgba(0,0,0,0.08)", 0.15, 42); ctx.restore(); edge(ctx, P, shade(c, -0.5), 0.25, fr.U);
      const F = rpolyP(fr, [[-8.6, -8.2], [6.2, -8.2], [6.2, -1.6], [-8.6, -1.6]], [3.4, 3.4, 1.6, 1.6]); ctx.fillStyle = lg(ctx, fr, [0, -8], [0, -1.6], [[0, shade(flap, 0.12)], [1, shade(flap, -0.15)]]); ctx.fill(F); edge(ctx, F, shade(flap, -0.5), 0.25, fr.U);
      dashes(ctx, fr, [[-7.6, -2.6], [-1, -2.6], [5.2, -2.6]], "rgba(255,255,255,0.45)", 0.18, 0.5, 0.45);
      ctx.fillStyle = "#C9A15A"; ctx.fill(rpolyP(fr, [[-2.2, -3.0], [0.2, -3.0], [0.2, -0.6], [-2.2, -0.6]], 0.4));
      const pk = rpolyP(fr, [[-6.6, 2.4], [4.2, 2.4], [4.2, 7.0], [-6.6, 7.0]], 1.4); ctx.fillStyle = shade(c, -0.08); ctx.fill(pk); dashes(ctx, fr, [[-6, 3.1], [-1, 3.1], [3.6, 3.1]], "rgba(255,255,255,0.35)", 0.16, 0.45, 0.45); },
    strap(ctx, fr, a, b, c = "#9A5C38") { ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = shade(c, -0.4); ctx.lineWidth = 1.9 * fr.U; const p = new PB(fr).M(a[0], a[1]).Q((a[0] + b[0]) / 2 + 0.8, (a[1] + b[1]) / 2, b[0], b[1]).p; ctx.stroke(p); ctx.strokeStyle = c; ctx.lineWidth = 1.45 * fr.U; ctx.stroke(p); ctx.restore(); },
    // umbrella: origin at the hand, shaft up (-y). open 1 is a normal dome; -1 is blown inside out.
    umbrella(ctx, fr, c1 = "#C9473F", open = 1, shaft = 33) {
      const c2 = "#F2E8DA", wood = "#7A5236", n = 6, h = 11 * open, w = 19 * lerp(0.82, 1, clamp((open + 1) / 2)), cf = fr.sub([0, -shaft - (11 - h) * 0.95], 0);
      ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = wood; ctx.lineWidth = 0.75 * fr.U; ctx.stroke(new PB(fr).M(0, -shaft - 10.45).L(0, 1).p);
      ctx.lineWidth = 0.95 * fr.U; ctx.stroke(new PB(fr).M(0, 1).Q(0, 4.6, -2.0, 4.6).Q(-3.6, 4.6, -3.6, 2.8).p); ctx.restore();
      const pb = new PB(cf).M(-w, 0).C(-w, -h * 1.3, w, -h * 1.3, w, 0); for (let i = n - 1; i >= 0; i--) { const x0 = -w + (2 * w * (i + 1)) / n, x1 = -w + (2 * w * i) / n; pb.Q((x0 + x1) / 2, -2.4 * Math.sign(open || 1), x1, 0); }
      const can = pb.Z().p; ctx.save(); ctx.clip(can); ctx.fillStyle = c1; ctx.fill(can);
      for (let i = 1; i < n; i += 2) { const x0 = -w + (2 * w * i) / n, x1 = x0 + (2 * w) / n; ctx.fillStyle = c2; ctx.fill(new PB(cf).M(0, -h * 1.1).L(x0 * 1.25, 3 * Math.sign(open || 1)).L(x1 * 1.25, 3 * Math.sign(open || 1)).Z().p); }
      ctx.fillStyle = open >= 0 ? lg(ctx, cf, [-w, -h], [w, 0], [[0, "rgba(255,250,240,0.3)"], [0.5, "rgba(255,255,255,0)"], [1, "rgba(40,10,0,0.3)"]]) : lg(ctx, cf, [0, 0], [0, -h], [[0, "rgba(40,10,0,0.42)"], [1, "rgba(40,10,0,0.12)"]]); ctx.fill(can);
      ctx.strokeStyle = "rgba(60,20,10,0.35)"; ctx.lineWidth = 0.22 * fr.U; for (let i = 1; i < n; i++) { const x = -w + (2 * w * i) / n; ctx.stroke(new PB(cf).M(x, 0).L(0, -h * 1.02).p); } ctx.restore();
      edge(ctx, can, shade(c1, -0.5), 0.25, fr.U);
      if (open < 0.2) { ctx.save(); ctx.strokeStyle = "#5A4636"; ctx.lineWidth = 0.32 * fr.U; ctx.lineCap = "round"; for (let i = 0; i <= n; i++) { const x = -w + (2 * w * i) / n; ctx.stroke(new PB(cf).M(x * 0.2, -h * 0.85).L(x, 0).L(x * 1.06, 1.2).p); } ctx.restore(); }
      ctx.fillStyle = wood; ctx.fill(ellP(cf, 0, -h * 1.06, 0.8, 0.8));
      if (open > 0) gloss(ctx, cf, [[-w * 0.62, -h * 0.5], [-w * 0.36, -h * 0.86]], 0.5, 0.5);
    },
    balloon(ctx, fr, c = "#5E8FA8") { // fr: the balloon's centre; the string is drawn by the caller from (0, 10.2)
      const b = blobP(fr, [[0, -9.4], [6.6, -5.8], [7.2, 1.0], [3.0, 7.6], [0, 8.8], [-3.0, 7.6], [-7.2, 1.0], [-6.6, -5.8]]);
      ctx.fillStyle = rg(ctx, fr, [0, 0], 0, 9.5, [[0, shade(c, 0.35)], [0.45, c], [1, shade(c, -0.4)]], [-2.8, -3.6]); ctx.fill(b);
      ctx.fillStyle = shade(c, -0.2); ctx.fill(rpolyP(fr, [[-1.3, 10.4], [1.3, 10.4], [0, 8.4]], 0.4)); gloss(ctx, fr, [[-4.4, -2.4], [-3.6, -5.2], [-1.8, -6.6]], 1.0, 0.7); ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.fill(ellP(fr, -4.6, -0.4, 0.45, 0.45)); },
    lolly(ctx, fr, c = "#D84B5C") { // fr: origin at the hand, stick up (-y)
      const c2 = "#F6EBDC"; ctx.save(); ctx.lineCap = "round"; ctx.strokeStyle = "#EDE4D4"; ctx.lineWidth = 0.75 * fr.U; ctx.stroke(new PB(fr).M(0, 1).L(0, -9).p); ctx.restore();
      const cf = fr.sub([0, -13], 0), d = ellP(cf, 0, 0, 4.6, 4.6); ctx.fillStyle = c2; ctx.fill(d); ctx.save(); ctx.clip(d); ctx.strokeStyle = c; ctx.lineWidth = 1.3 * fr.U; ctx.lineCap = "round"; const P = []; for (let i = 0; i < 90; i++) { const a = i * 0.21, rr = 0.12 + i * 0.05; P.push([Math.cos(a) * rr, Math.sin(a) * rr]); } ctx.stroke(curveP(cf, P));
      ctx.fillStyle = rg(ctx, cf, [0, 0], 0, 4.8, [[0, "rgba(255,255,255,0.15)"], [1, "rgba(60,0,10,0.3)"]], [-1.4, -1.6]); ctx.fill(d); ctx.restore(); edge(ctx, d, shade(c, -0.45), 0.22, fr.U); gloss(ctx, cf, [[-2.6, -1.4], [-1.4, -2.9]], 0.6, 0.75); },
    raincoat(ctx, fr, B, c = "#E9B93E", swish = 0) { // fr: body frame
      const s = swish, P = blobP(fr, [[-B.hw * 0.6, -B.hh * 1.02], [B.hw * 0.6, -B.hh * 1.02], [B.hw * 1.08, -B.hh * 0.2], [B.hw * 1.28 + s, B.hh * 0.95], [s * 0.6, B.hh * 1.12], [-B.hw * 1.28 + s, B.hh * 0.95], [-B.hw * 1.08, -B.hh * 0.2]]);
      ctx.fillStyle = lg(ctx, fr, [-B.hw, -B.hh], [B.hw, B.hh], [[0, shade(c, 0.18)], [0.55, c], [1, shade(c, -0.25)]]); ctx.fill(P); edge(ctx, P, shade(c, -0.5), 0.28, fr.U);
      ctx.save(); ctx.clip(P); ctx.strokeStyle = shade(c, -0.3); ctx.lineWidth = 0.3 * fr.U; ctx.stroke(new PB(fr).M(0.8, -B.hh).L(1.2 + s * 0.4, B.hh * 1.2).p);
      const pk = rpolyP(fr, [[-B.hw * 0.86, B.hh * 0.25], [-B.hw * 0.3, B.hh * 0.25], [-B.hw * 0.3, B.hh * 0.68], [-B.hw * 0.86, B.hh * 0.68]], 0.8); ctx.fillStyle = shade(c, -0.06); ctx.fill(pk); edge(ctx, pk, shade(c, -0.4), 0.22, fr.U); ctx.restore();
      for (const y of [-0.5, 0, 0.5]) { ctx.fillStyle = "#3B3A3F"; ctx.fill(rpolyP(fr, [[-0.2, y * B.hh - 0.45], [2.6, y * B.hh - 0.45], [2.6, y * B.hh + 0.45], [-0.2, y * B.hh + 0.45]], 0.4)); }
      gloss(ctx, fr, [[-B.hw * 0.72, -B.hh * 0.4], [-B.hw * 0.86, B.hh * 0.3], [-B.hw * 0.9, B.hh * 0.7]], 0.6, 0.55);
      const col = blobP(fr, [[-B.hw * 0.66, -B.hh * 1.06], [0, -B.hh * 0.7], [B.hw * 0.66, -B.hh * 1.06], [B.hw * 0.42, -B.hh * 0.66], [0, -B.hh * 0.42], [-B.hw * 0.42, -B.hh * 0.66]]); ctx.fillStyle = shade(c, -0.1); ctx.fill(col); edge(ctx, col, shade(c, -0.5), 0.25, fr.U);
    },
    sleeve(ctx, fr, a, j, b, c = "#E9B93E", t1 = 0.6) { // a filled tube over the upper part of an arm
      const N = 24, w0 = 1.9, Lp = [], Rp = [], cc = sub(mul(j, 2), mul(add(a, b), 0.5)); for (let i = 0; i <= N; i++) { const t = (i / N) * t1, p = quadAt(a, cc, b, t), q = quadAt(a, cc, b, t + 0.01), d = norm(sub(q, p)), n = [-d[1], d[0]], ww = w0 * (1 + 0.25 * (i / N) ** 2); Lp.push(add(p, mul(n, ww))); Rp.push(add(p, mul(n, -ww))); }
      const pb = new PB(fr); Lp.forEach(([x, y], i) => (i ? pb.L(x, y) : pb.M(x, y))); Rp.reverse().forEach(([x, y]) => pb.L(x, y)); pb.Z(); ctx.fillStyle = lg(ctx, fr, Lp[0], Rp[Rp.length - 1], [[0, shade(c, 0.15)], [1, shade(c, -0.2)]]); ctx.fill(pb.p); edge(ctx, pb.p, shade(c, -0.5), 0.25, fr.U); },
    socks(ctx, fr, k, f, c1 = "#C8453D") { // a striped sock over the lower shin
      const c2 = "#F1E8DA", a = add(k, mul(sub(f, k), 0.38)), d = norm(sub(f, a)), L = len(sub(f, a)) + 1.1, w = 1.5; const sf = fr.sub(a, Math.atan2(d[1], d[0]) - Math.PI / 2);
      const P = rpolyP(sf, [[-w, 0], [w, 0], [w, L], [-w, L]], [0.5, 0.5, 1.2, 1.2]); ctx.save(); ctx.clip(P); for (let y = 0, i = 0; y < L + 2; y += 1.2, i++) { ctx.fillStyle = i % 2 ? c2 : c1; ctx.fill(new PB(sf).M(-3, y).L(3, y).L(3, y + 1.2).L(-3, y + 1.2).Z().p); }
      ctx.fillStyle = lg(ctx, sf, [-w, 0], [w, 0], [[0, "rgba(255,255,255,0.2)"], [1, "rgba(40,0,0,0.25)"]]); ctx.fill(P); ctx.restore(); edge(ctx, P, shade(c1, -0.5), 0.2, fr.U); },
  };
  // the library, by slot, as the spec names it
  const ITEMS = {
    stocking: { slot: "head", hat: true, color: "#3F7A5A" }, beanie: { slot: "head", hat: true, color: "#B93A35" }, santa: { slot: "head", hat: true, color: "#C8302C" }, cap: { slot: "head", hat: true, color: "#C7372F" },
    straw: { slot: "head", hat: true, color: "#E2C07A" }, beret: { slot: "head", hat: true, color: "#8E2F35" }, party: { slot: "head", hat: true, color: "#E8B64E" },
    "flower-crown": { slot: "head", hat: true, color: null }, headphones: { slot: "head", color: "#3E4A57" },
    bow: { slot: "hair", color: "#E07C8A" }, glasses: { slot: "face", color: "#2F2622" },
    scarf: { slot: "neck", color: "#B93A35" }, collar: { slot: "neck", color: "#7A4B2E" },
    raincoat: { slot: "body", color: "#E9B93E" }, backpack: { slot: "body", color: "#B8734A" },
    mittens: { slot: "hands", color: "#B93A35" },
    umbrella: { slot: "hold", color: "#C9473F" }, balloon: { slot: "hold", color: "#5E8FA8" }, lollipop: { slot: "hold", color: "#D84B5C" },
    boots: { slot: "feet", color: "#25252A" }, sneakers: { slot: "feet", color: "#C93A33" }, "mary-janes": { slot: "feet", color: "#1F1C1E" }, socks: { slot: "feet", color: "#C8453D" },
  };
  const SLOTS = ["head", "hair", "face", "neck", "body", "hands", "hold", "feet"];
  const HEAD_FN = { stocking: "stocking", beanie: "beanie", santa: "santa", cap: "cap", straw: "straw", beret: "beret", party: "party", "flower-crown": "flowerCrown", headphones: "headphones" };
  // draw a head item in a frame at the head's centre (used on the friend and when it flies off)
  function drawHeadItem(ctx, fr, it, r, o = {}, ry = r) { const fn = ACC[HEAD_FN[it.item]]; if (fn) fn(ctx, fr, r, it.color, o, ry); }

  // ---------- skeleton ----------
  function ik2(hip, foot, l1, l2, s) { const dx = foot[0] - hip[0], dy = foot[1] - hip[1], Dd = clamp(Math.hypot(dx, dy), 0.01, l1 + l2 - 0.02);
    const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + Dd * Dd - l2 * l2) / (2 * l1 * Dd), -1, 1), off = Math.acos(c); return [[hip[0] + Math.cos(a - s * off) * l1, hip[1] + Math.sin(a - s * off) * l1], [hip[0] + Math.cos(a) * Dd, hip[1] + Math.sin(a) * Dd]]; }
  const dirA = (deg) => [Math.sin(deg * D), Math.cos(deg * D)];
  function pearPt(B, th) { const s = Math.sin(th), c = Math.cos(th), k = B.pear || 0; return [B.hw * c * (1 + k * s), B.hh * s * (1 - (B.flat ?? 0.06) * Math.max(0, s) ** 2)]; }
  // P: a flat pose (see motion.js): pelvis, lean, head tilt, ankle targets, knee sides, foot angles, arm angles
  function skeleton(K, P) {
    const L = P.lean || 0, Lr = L * D, up = [Math.sin(Lr), -Math.cos(Lr)], B = K.body, pel = [P.px, P.py];
    const bb = add(pel, mul(up, -B.below)), bc = add(bb, mul(up, B.hh)), top = add(bb, mul(up, B.hh * 2));
    const tilt = ((P.tilt || 0) + L * 0.6) * D, bl = (p) => add(bc, rot(p, Lr));
    const headC = add(top, mul([Math.sin(tilt), -Math.cos(tilt)], K.head.ry * (K.head.sink ?? 0.92)));
    let hips, shs;
    if (B.type === "stick") { hips = [bb, bb]; const n = add(top, mul(up, -2.4)); shs = [n, n]; }
    else if (B.type === "dress") { hips = [-1, 1].map((s) => bl([s * K.hip, B.hh * 1.04])); shs = [-1, 1].map((s) => bl([s * B.tw * 0.92, -B.hh + 1.2])); }
    else { hips = [-1, 1].map((s) => bl(pearPt(B, Math.PI / 2 - s * (K.hipA ?? 0.42)))); shs = [-1, 1].map((s) => bl(pearPt(B, -Math.PI / 2 + s * (K.shA ?? 1.05)))); }
    const legs = [0, 1].map((i) => { const f = i ? [P.fRx, P.fRy] : [P.fLx, P.fLy], kb = i ? P.kR : P.kL; const [knee, ft] = ik2(hips[i], f, K.thigh, K.shin, kb); return { hip: hips[i], knee, foot: ft, fa: (i ? P.faR : P.faL) || 0 }; });
    const arms = [0, 1].map((i) => { const a = i ? P.aRa : P.aLa, e = i ? P.aRe : P.aLe, sh = shs[i];
      const el = add(sh, mul(dirA(a - L), K.upper)), hand = add(el, mul(dirA(a + e - L), K.fore)); return { sh, el, hand }; });
    return { pel, bb, bc, top, up, Lr, tilt, headC, legs, arms, hips, shs };
  }
  // arm angles that put a hand on a target (character units), for a given pose
  function reach(K, P, side, target, bend) {
    const sk = skeleton(K, P), sh = sk.shs[side], [el] = ik2(sh, target, K.upper, K.fore, bend ?? (side ? 1 : -1));
    const L = P.lean || 0, ang = (v) => Math.atan2(v[0], v[1]) / D; let a = ang(sub(el, sh)) + L; const a2 = ang(sub(target, el)) + L;
    // keep angles on the arm's own side, so poses blend without swinging round through the body
    if (side) { while (a < -90) a += 360; while (a >= 270) a -= 360; } else { while (a > 90) a -= 360; while (a <= -270) a += 360; }
    let e = a2 - a; while (e > 180) e -= 360; while (e < -180) e += 360; return { a, e };
  }

  // ---------- one friend: parts drawn in order onto its layer ----------
  // { knock: Path2D (erases what is behind: hollow), line: Path2D (stroke), draw: fn(ctx, ink) (fills) }
  function build(ch, P, T, U, st, wear, sec) {
    const K = ch.K, sk = skeleton(K, P), fr = new Frame(T, U), parts = [], W = st.w * (K.w ?? 1);
    const look = faceGeom(ch, P).look, hf = fr.sub(sk.headC, sk.tilt), bf = fr.sub(sk.bc, sk.Lr);
    const J = { K, sk, fr, hf, bf, U, P, look, W, st, wear, sec: sec || {}, parts,
      line: (p, w = W, o = {}) => parts.push(Object.assign({ line: p, w }, o)), knock: (p) => parts.push({ knock: p }), draw: (fn, o = {}) => parts.push(Object.assign({ draw: fn }, o)) };
    const bez = (a, j, b) => { const c = sub(mul(j, 2), mul(add(a, b), 0.5)); return new PB(fr).M(a[0], a[1]).Q(c[0], c[1], b[0], b[1]).p; };
    J.bez = bez;
    const it = (slot) => wear[slot];
    // the body's own pieces behind it (a tail, a held balloon's string end)
    if (ch.back) ch.back(J);
    if (it("body") && it("body").item === "backpack") J.draw((c) => ACC.backpack(c, fr.sub(add(sk.bc, rot([-K.body.hw * 0.55, 0], sk.Lr)), sk.Lr - 0.06), it("body").color), { acc: true });
    // legs and feet
    for (const i of [0, 1]) { const g = sk.legs[i]; J.line(bez(g.hip, g.knee, g.foot));
      const fw = it("feet"), u = norm(sub(g.knee, g.foot)), fl = i ? (P.flR ?? 0) : (P.flL ?? 0), sa = Math.atan2(u[1], u[0]) + Math.PI / 2, ff = fr.sub(g.foot, lerp(Math.atan2(Math.sin(sa), Math.cos(sa)) * 0.75, 0, fl) + g.fa * D);
      if (fw && fw.item !== "socks") J.draw((c) => ACC[{ boots: "boots", sneakers: "sneakers", "mary-janes": "maryjanes" }[fw.item]](c, ff, fw.color), { acc: true });
      else { const d = [Math.cos(g.fa * D), Math.sin(g.fa * D)]; J.line(new PB(fr).M(g.foot[0] - d[0] * 0.3, g.foot[1] - d[1] * 0.3).L(g.foot[0] + d[0] * (K.footLen ?? 2.6), g.foot[1] + d[1] * (K.footLen ?? 2.6)).p);
        if (fw) J.draw((c) => ACC.socks(c, fr, g.knee, g.foot, fw.color), { acc: true }); } }
    // body
    const B = K.body; let bodyP = null;
    if (B.type === "pear") bodyP = sampled(bf, (th) => pearPt(B, th));
    else if (B.type === "dress") { const sw = (P.swish || 0) + (J.sec.swish || 0); bodyP = rpolyP(bf, [[-B.tw, -B.hh], [B.tw, -B.hh], [B.hw + sw, B.hh], [sw * 0.5, B.hh + 1.4], [-B.hw + sw, B.hh]], [1.6, 1.6, 2.4, 30, 2.4]); }
    if (B.type === "stick") J.line(new PB(fr).M(sk.bb[0], sk.bb[1]).L(sk.top[0], sk.top[1]).p);
    else { parts.push({ knock: bodyP, body: true }); J.line(bodyP); }
    if (it("body") && it("body").item === "raincoat") J.draw((c) => ACC.raincoat(c, bf, B, it("body").color, J.sec.swish || 0), { acc: true });
    if (it("body") && it("body").item === "backpack") for (const s of [-1, 1]) { const a = add(sk.bc, rot([s * 3.6, -B.hh * 0.98], sk.Lr)), b = add(sk.bc, rot([s * 4.6, B.hh * 0.15], sk.Lr)); J.draw((c) => ACC.strap(c, fr, a, b, shade(it("body").color, -0.18)), { acc: true }); }
    // arms and hands
    const mitts = it("hands") && it("hands").item === "mittens";
    for (const i of [0, 1]) { const g = sk.arms[i], c = sub(mul(g.el, 2), mul(add(g.sh, g.hand), 0.5)), d = norm(sub(g.hand, c)), hr = K.handR ?? 1.55; g.dir = d;
      J.line(bez(g.sh, g.el, g.hand), W, { arm: true });
      if (mitts) { const mf = fr.sub(g.hand, Math.atan2(d[1], d[0])); J.draw((cx) => ACC.mittens(cx, mf, it("hands").color), { acc: true, arm: true }); }
      else if (hr > 0) J.line(ellP(fr, g.hand[0] + d[0] * hr, g.hand[1] + d[1] * hr, hr, hr), W, { arm: true });
      if (it("body") && it("body").item === "raincoat") J.draw((cx) => ACC.sleeve(cx, fr, g.sh, g.el, g.hand, it("body").color), { acc: true, arm: true }); }
    // the held item, in the right hand (index 1): its frame follows the forearm, plus its own sway
    const hold = it("hold");
    // (a friend with a bill leans its umbrella or lollipop back over its shoulder, clear of the bill)
    if (hold) { const g = sk.arms[1], hd = add(g.hand, mul(g.dir, 1.4)), sway = (J.sec.holdSway || 0) + (K.face && K.face.bill ? -0.4 : 0);
      if (hold.item === "umbrella") J.draw((c) => ACC.umbrella(c, fr.sub(hd, sway), hold.color, J.sec.umbOpen ?? 1, K.face && K.face.bill ? 44 : 33), { acc: true, held: true });
      else if (hold.item === "lollipop") J.draw((c) => ACC.lolly(c, fr.sub(hd, 0.15 + sway), hold.color), { acc: true, held: true }); }
    if (ch.headBack) ch.headBack(J);
    const hp = ch.headShape ? ch.headShape(J) : ellP(hf, 0, 0, K.head.rx, K.head.ry); J.headP = hp; J.knock(hp); J.line(hp);
    face(J, ch);
    if (ch.headFront) ch.headFront(J);
    if (it("face") && it("face").item === "glasses") J.draw((c) => ACC.glasses(c, hf.sub([look, 0], 0), K.face.ex + 0.4, K.face.ey, 3.2, it("face").color), { acc: true });
    const head = it("head");
    if (head && !J.sec.hatOff) { const ho = J.sec.hat || {}; const hfr = hf.sub(ho.off || [0, 0], (ho.rot || 0) * D);
      J.draw((c) => drawHeadItem(c, hfr, head, K.head.rx, { pom: J.sec.pom }, K.head.ry), { acc: true }); }
    if (it("hair") && it("hair").item === "bow") { const ry = K.head.ry; J.draw((c) => ACC.bow(c, hf.sub([4.6, -ry * 0.98], 0.45), 0.95, it("hair").color), { acc: true }); }
    const neck = it("neck");
    if (neck) { const nf = fr.sub(add(sk.top, mul(sk.up, neck.item === "collar" ? -1.4 : -0.8)), sk.Lr);
      if (neck.item === "scarf") J.draw((c) => ACC.scarf(c, nf, B.type === "stick" ? 5.2 : B.type === "dress" ? 5.6 : 7.4, neck.color, J.sec.flow ?? -0.3), { acc: true });
      else J.draw((c) => ACC.collar(c, nf, B.type === "stick" ? 4 : 6.0, neck.color, J.sec.bell || 0), { acc: true }); }
    if (ch.front) ch.front(J);
    return { parts, sk, J };
  }
  // ---------- the face: one geometry for drawing and for the checks ----------
  // The head's outline in head-frame units (+x is the side the friend faces, y down).
  function headPoly(ch) { const K = ch.K, r = K.head.rx, ry = K.head.ry; if (ch.headPts) return ch.headPts(r, ry);
    const P = []; for (let i = 0; i < 64; i++) { const a = (i / 64) * TAU; P.push([Math.cos(a) * r, Math.sin(a) * ry]); } return P; }
  // how far the outline reaches to the facing side at height y
  function edgeX(poly, y) { let best = 0; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [x0, y0] = poly[j], [x1, y1] = poly[i]; if ((y0 > y) !== (y1 > y)) { const x = x0 + ((y - y0) * (x1 - x0)) / (y1 - y0); if (x > best) best = x; } } return best; }
  // Where the eyes, cheeks, mouth and a duck's bill sit for a pose. The eyes and mouth slide toward
  // where the friend looks, but the slide stops before an eye or a cheek reaches the outline (or the
  // bill). The bill is part of the head: rooted in the outline on the facing side, between the eyes'
  // height and the chin, and it barely moves with the look, so it never floats or jumps.
  function faceGeom(ch, P) {
    const K = ch.K, F = K.face || {}, poly = headPoly(ch), ex = F.ex ?? 4.6, ey0 = F.ey ?? 1.2, ey = ey0 + (P.lookY || 0) * 1.4, es = P.eye || 1, er = (F.er ?? 1.05) * es;
    let bill = null, billX = null;
    if (F.bill) { const by = ey0 + 3.4, bx = edgeX(poly, by); billX = bx - 1.8; }
    let cap = edgeX(poly, ey) - 1.7 - ex - er;
    if (F.cheek) cap = Math.min(cap, edgeX(poly, ey0 + 3.4) - 1.3 - (ex + 2.8 + 1.9));
    if (billX != null) cap = Math.min(cap, billX - 1.2 - ex - er);
    const look = clamp((P.look ?? 0.35) * 2.4, -Math.max(0, cap), Math.max(0, cap));
    if (F.bill) { const by = ey0 + 3.4, bx = edgeX(poly, by) + clamp(look * 0.12, -0.5, 0.5), open = ["oh", "shock", "yawn", "sneeze"].includes(P.face) ? 1.4 : 0;
      // an upper and a lower half, flat and rounded, sticking out of the face toward where it faces
      bill = { open, upper: [[bx - 1.8, by - 2.2], [bx + 2.0, by - 3.0], [bx + 7.6, by - 2.2], [bx + 10.0, by - 0.4], [bx + 8.2, by + 0.6], [bx - 1.8, by + 0.6]],
        lower: [[bx - 1.8, by + 0.6], [bx + 7.4, by + 0.7 + open * 0.2], [bx + 8.4, by + 2.0 + open], [bx + 5.6, by + 3.4 + open], [bx - 3.2, by + 3.2 + open * 0.6]] }; }
    const eyes = [-1, 1].map((s) => ({ x: s * ex + look, y: ey, r: er, ry: er * 1.18 }));
    const cheeks = F.cheek ? [-1, 1].map((s) => ({ x: s * (ex + 2.8) + look, y: ey0 + 3.4, rx: 1.9, ry: 1.15 })) : [];
    const mouth = F.noMouth ? null : { x: look, y: (F.my ?? 5.4) + 1, w: (F.mw ?? 2.2) * 1.2 };
    return { look, ex, ey, ey0, er, es, eyes, cheeks, mouth, bill, poly, wink: F.wink || 1 };
  }
  // faces: eyes, mouth, cheeks; P.face names the expression; P.eye scales the eyes (shock), P.blink
  function face(J, ch) {
    const { hf, P, K, W } = J, F = K.face || {}, G = faceGeom(ch, P), look = G.look, ex = G.ex, ey = G.ey, fc = P.face || "smile", blink = (P.blink || 0) > 0.5;
    J.draw((ctx, ink) => { ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.fillStyle = ink; ctx.strokeStyle = ink;
      const X = (x) => x + look, lw = W * J.U;
      if (F.cheek && !["flat", "shock", "sneeze"].includes(fc)) { ctx.fillStyle = F.cheek; for (const c of G.cheeks) ctx.fill(ellP(hf, c.x, c.y, c.rx, c.ry)); ctx.fillStyle = ink; }
      const closedEye = (x, y, up = 1) => { ctx.lineWidth = lw * 0.8; ctx.stroke(new PB(hf).M(x - 1.5, y + 0.2 * up).Q(x, y - 1.5 * up, x + 1.5, y + 0.2 * up).p); };
      for (const s of [-1, 1]) { const x = X(s * ex);
        if (blink || ["closed", "yawn", "sleep", "laugh"].includes(fc) || (fc === "wink" && s > 0)) closedEye(x, ey, fc === "sleep" ? -1 : 1);
        else if (fc === "sneeze" || fc === "squint") { ctx.lineWidth = lw * 0.8; ctx.stroke(new PB(hf).M(x - s * 1.6, ey - 1.2).L(x + s * 0.8, ey).L(x - s * 1.6, ey + 1.2).p); }
        else if (fc === "flat" || fc === "smug") { ctx.lineWidth = lw * 0.8; ctx.stroke(new PB(hf).M(x - 1.4, ey).L(x + 1.4, ey).p); if (fc === "flat") ctx.fill(ellP(hf, x, ey + 0.9, 0.8, 0.8)); }
        else { const er = G.er; ctx.fill(ellP(hf, x, ey, er, er * 1.18)); if (G.es > 1.25) { ctx.save(); ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fill(ellP(hf, x - er * 0.35, ey - er * 0.4, er * 0.28, er * 0.28)); ctx.restore(); } } }
      if (!F.noMouth) { const my = F.my ?? 5.4, mw = F.mw ?? 2.2; ctx.lineWidth = lw * 0.78;
        if (fc === "grin" || fc === "laugh" || fc === "wink") { const m = new PB(hf).M(X(-mw * 1.2), my - 0.6).C(X(-mw), my + 3.2, X(mw), my + 3.2, X(mw * 1.2), my - 0.6).Z().p; ctx.stroke(m); ctx.save(); ctx.clip(m); ctx.lineWidth = lw * 0.55; ctx.stroke(new PB(hf).M(X(-mw * 1.2), my + 0.5).Q(X(0), my + 1.1, X(mw * 1.2), my + 0.5).p); ctx.restore(); }
        else if (fc === "oh" || fc === "shock" || fc === "sneeze") { const r = fc === "oh" ? 0.9 : 1.3; ctx.stroke(ellP(hf, X(0), my + 0.6, r, r * 1.25)); }
        else if (fc === "yawn") ctx.stroke(ellP(hf, X(0), my + 1.0, 1.5, 2.3));
        else if (fc === "flat") ctx.stroke(new PB(hf).M(X(-mw * 0.8), my + 0.4).L(X(mw * 0.8), my + 0.4).p);
        else if (fc === "worried") ctx.stroke(new PB(hf).M(X(-mw), my + 0.8).Q(X(-mw * 0.5), my - 0.2, X(0), my + 0.6).Q(X(mw * 0.5), my + 1.4, X(mw), my + 0.4).p);
        else if (fc === "smug") ctx.stroke(new PB(hf).M(X(-mw * 0.6), my + 0.6).Q(X(mw * 0.5), my + 1.6, X(mw * 1.1), my - 0.4).p);
        else if (fc === "sleep") ctx.stroke(new PB(hf).M(X(-0.9), my + 0.4).Q(X(0), my + 1.0, X(0.9), my + 0.4).p);
        else ctx.stroke(new PB(hf).M(X(-mw), my).Q(X(0), my + 1.9, X(mw), my).p); }
      if (F.whisk) { ctx.lineWidth = lw * 0.55; for (const s of [-1, 1]) for (const k of [-1, 1]) ctx.stroke(new PB(hf).M(X(s * (ex + 3.6)), (F.ey ?? 1.2) + 3.4 + k * 0.7).L(X(s * (ex + 7.2)), (F.ey ?? 1.2) + 3.0 + k * 1.6).p); }
      ctx.restore(); }, { face: true });
    // a duck's bill: two filled halves (they hide the outline behind them), drawn on the head
    if (G.bill) { const w = W; for (const half of [G.bill.lower, G.bill.upper]) { const p = blobP(hf, half, 0.55); J.knock(p); J.line(p, w * 0.9); }
      if (G.bill.open) J.line(new PB(hf).M(G.bill.upper[0][0] + 1.8, G.bill.upper[5][1] + 0.3).L(G.bill.upper[3][0] - 1.2, G.bill.upper[4][1] + 0.4).p, w * 0.5, { detail: true }); }
  }

  // ---------- the cast ----------
  const kid = (o = {}) => Object.assign({ head: { rx: 14.5, ry: 14.5, sink: 0.92 }, body: { type: "pear", hw: 9.6, hh: 10.6, pear: 0.14, below: 1.2 }, thigh: 9.4, shin: 9.4, upper: 9.2, fore: 8.6, face: { ex: 4.8, ey: 1.4, my: 5.6, mw: 2.3 } }, o);
  const W = (slots) => Object.fromEntries(Object.entries(slots).map(([s, item]) => [s, { item, color: ITEMS[item].color }]));
  const CAST = {
    // the plain stick figure: a round head, a bean of a body, thin limbs, no accessories at all
    stick: { name: "Stick", about: "a plain stick figure: a round head with a smiley face, a bean-shaped body, thin arms and legs, nothing to wear",
      K: { sole: 0.9, head: { rx: 11.2, ry: 11.2, sink: 0.98 }, body: { type: "pear", hw: 7.0, hh: 11.0, pear: 0.2, flat: 0, below: 0.6 }, hipA: 0.34, shA: 0.72, armOut: 12, sitOut: 6,
        thigh: 11.2, shin: 11.2, upper: 10.8, fore: 10.2, footLen: 2.4, handR: 0, fillBody: false, face: { ex: 3.5, ey: 0.4, my: 4.4, mw: 2.6, er: 0.95 } },
      wear: {} },
    snowy: { name: "Snowy", about: "a round kid in a knit beanie with a pompom, a knit scarf, mittens and rubber boots",
      K: kid({ sole: 2.4, face: { ex: 4.8, ey: 1.4, my: 5.6, mw: 2.3, cheek: "rgba(236,140,130,0.75)" } }),
      wear: W({ head: "beanie", neck: "scarf", hands: "mittens", feet: "boots" }) },
    rio: { name: "Rio", about: "a stick-figure kid in a red cap and red-and-white sneakers",
      K: { sole: 2.5, head: { rx: 12, ry: 12, sink: 1.0 }, body: { type: "stick", hw: 5, hh: 11.5, below: 0 }, thigh: 12.6, shin: 12.6, upper: 10.4, fore: 9.6, face: { ex: 4.0, ey: 0.8, my: 4.6, mw: 2.4 }, w: 0.96, straight: true },
      wear: W({ head: "cap", feet: "sneakers" }) },
    poppy: { name: "Poppy", about: "the doodle girl: a top bun, a dress outline, a satin bow and Mary Janes",
      K: { sole: 2.4, head: { rx: 12.8, ry: 12.6, sink: 0.96 }, body: { type: "dress", tw: 4.6, hw: 12.6, hh: 12.4, below: 0 }, hip: 3.6, armOut: 14, thigh: 10, shin: 10, upper: 10, fore: 9.4, face: { ex: 4.3, ey: 1.2, my: 5, mw: 2, cheek: "rgba(236,140,140,0.7)" } },
      wear: W({ hair: "bow", feet: "mary-janes" }),
      headBack(J) { const h = J.wear.head; if (h && ["beanie", "santa", "cap", "straw", "beret"].includes(h.item) && !J.sec.hatOff) return; const bun = ellP(J.hf, 0, -J.K.head.ry - 3.4, 4.2, 4.0); J.knock(bun); J.line(bun); } },
    bun: { name: "Bun", about: "a line bunny with long ear loops and a flower crown",
      K: kid({ head: { rx: 14, ry: 12.8, sink: 0.92 }, face: { ex: 4.6, ey: 1.4, my: 5.0, mw: 1.8, cheek: "rgba(240,150,150,0.7)" } }),
      wear: W({ head: "flower-crown" }),
      headBack(J) { const { hf, K } = J, sw = J.sec.ear || 0; for (const s of [-1, 1]) { const ef = hf.sub([s * 5, -K.head.ry * 0.62], s * 0.2 + sw * (s > 0 ? 1 : 0.75)); const ear = blobP(ef, [[-2.9, 0], [-3.4, -9], [-2.2, -17], [0, -19.4], [2.2, -17], [3.4, -9], [2.9, 0]]); J.knock(ear); J.line(ear); J.line(curveP(ef, [[0, -4], [-0.4, -10], [0, -15.5]]), J.W * 0.75, { detail: true }); } } },
    miso: { name: "Miso", about: "a line cat with whiskers and a tail, round glasses and a bell collar",
      K: kid({ head: { rx: 15, ry: 12.8, sink: 0.9 }, face: { ex: 5.0, ey: 1.2, my: 4.8, mw: 1.6, whisk: true } }),
      wear: W({ face: "glasses", neck: "collar" }),
      headPts: (r, ry) => [[0, -ry], [r * 0.72, -ry * 0.82], [r, -ry * 0.05], [r * 0.85, ry * 0.62], [0, ry], [-r * 0.85, ry * 0.62], [-r, -ry * 0.05], [-r * 0.72, -ry * 0.82]],
      headShape(J) { return blobP(J.hf, CAST.miso.headPts(J.K.head.rx, J.K.head.ry)); },
      back(J) { const { sk, K } = J, b = add(sk.bc, rot([-K.body.hw * 0.85, K.body.hh * 0.45], sk.Lr)), sw = (J.sec.tail || 0) + Math.sin((J.P.t || 0) * 2.4) * 1.2; J.line(curveP(J.fr, [b, [b[0] - 5, b[1] - 1], [b[0] - 8.6, b[1] - 6 - sw * 0.3], [b[0] - 8 + sw, b[1] - 12], [b[0] - 5 + sw * 1.4, b[1] - 13.4]])); },
      headBack(J) { const { hf, K } = J; for (const s of [-1, 1]) { const ear = rpolyP(hf.sub([s * K.head.rx * 0.55, -K.head.ry * 0.62], s * 0.3 + (J.sec.ear || 0) * 0.4), [[-4.6, 2], [0.4, -7.2], [4.6, 2]], [1.6, 1.4, 1.6]); J.knock(ear); J.line(ear); } } },
    puddle: { name: "Puddle", about: "a line duck in a yellow raincoat and rubber boots, holding an umbrella",
      K: kid({ sole: 2.4, head: { rx: 12.6, ry: 12.4, sink: 0.94 }, body: { type: "pear", hw: 10, hh: 10.6, pear: 0.2, below: 1.2 }, thigh: 8, shin: 8, face: { ex: 3.8, ey: 0.4, noMouth: true, bill: true } }),
      wear: Object.assign(W({ body: "raincoat", feet: "boots", hold: "umbrella" }), { feet: { item: "boots", color: "#2E4A5A" } }),
      // a little tuft on top; it stays put (it doesn't slide with the look)
      headFront(J) { J.line(curveP(J.hf, [[-0.4, -12.2], [-1.6, -15.4], [1.4, -16.2]]), J.W * 0.85); } },
  };
  // resolve a friend's accessories: its defaults, then the spec's changes ("none" removes a slot)
  function resolveWear(key, over = {}) {
    const out = {}; for (const [s, v] of Object.entries(CAST[key].wear)) out[s] = Object.assign({}, v);
    for (const [s, v] of Object.entries(over || {})) { if (v == null || v === "none") { delete out[s]; continue; } const o = typeof v === "string" ? { item: v } : v; out[s] = { item: o.item, color: o.color || ITEMS[o.item].color }; }
    return out;
  }

  // ---------- render one friend ----------
  // o: { root: [x, y] frame px (the ground point), U, M: {fx, sq, spin, pivot: [x, y] units}, style: {ink, w, halo, haloColor},
  //      tint: [r,g,b], tintA, wear, sec, shadows: [{x, y, r, a}], shadowCol: [r,g,b], measure: bool }
  const BOX = [-75, -160, 75, 70];
  function renderFriend(ctx, key, P, o) {
    const ch = CAST[key], U = o.U, pad = 4 * U, bw = Math.ceil((BOX[2] - BOX[0]) * U + pad * 2), bh = Math.ceil((BOX[3] - BOX[1]) * U + pad * 2), ox = -BOX[0] * U + pad, oy = -BOX[1] * U + pad;
    const T = ([x, y]) => [ox + x * U, oy + y * U];
    const st = Object.assign({ ink: "#FFFDF8", w: 1.3, halo: 0.5, fill: null, faceInk: "#2E2624" }, o.style || {});
    const { parts, J, sk } = build(ch, P, T, U, st, o.wear, o.sec);
    // facing, squash and stretch about the feet, a spin about the body's centre
    const m = o.M || {}, fx = m.fx ?? 1, sq = m.sq ?? 1, sx = 1 / Math.sqrt(Math.max(0.3, sq)), pv = T(m.pivot || [0, -30]);
    let M = new DOMMatrix().translate(ox, oy).scale(fx * sx, sq).translate(-ox, -oy);
    if (m.spin) M = new DOMMatrix().translate(pv[0], pv[1]).rotate(m.spin).translate(-pv[0], -pv[1]).multiply(M);
    const Lc = layer(bw, bh), L = Lc.getContext("2d"); L.setTransform(1, 0, 0, 1, 0, 0); L.clearRect(0, 0, bw, bh);
    const tp = (p) => { const q = new Path2D(); q.addPath(p, M); return q; };
    const only = o.only === "arms" ? (p) => p.arm : o.onlyHeld ? (p) => p.held : null;
    const draw = (Lx, linesOnly) => { Lx.lineCap = "round"; Lx.lineJoin = "round";
      for (const p of parts) { if (only && !only(p)) continue;
        if (p.knock) { Lx.save(); Lx.globalCompositeOperation = "destination-out"; Lx.fillStyle = "#000"; Lx.fill(tp(p.knock)); Lx.restore();
          // on a dark or busy photo the closed shapes get a soft paper fill, so the friend still reads as a light doodle
          if (st.fill && !(p.body && ch.K.fillBody === false)) { Lx.fillStyle = linesOnly ? (st.fillMask || "#000") : st.fill; Lx.fill(tp(p.knock)); } } // (in the legibility mask a fill is part of the drawing, or with dark ink neither drawing nor photo)
        if (p.line) { Lx.strokeStyle = p.ink || (p.detail && st.fill ? st.faceInk : st.ink); Lx.lineWidth = p.w * U; Lx.stroke(tp(p.line)); }
        if (p.draw && !(linesOnly && p.acc)) { Lx.save(); Lx.setTransform(M); p.draw(Lx, p.face && st.fill && !linesOnly ? st.faceInk : st.ink); Lx.restore(); }
      } };
    draw(L, false);
    if (o.tint) { L.save(); L.globalCompositeOperation = "source-atop"; L.globalAlpha = o.tintA ?? 0.06; L.fillStyle = rgb2hex(o.tint); L.fillRect(0, 0, bw, bh); L.restore(); }
    const dx = o.root[0] - ox, dy = o.root[1] - oy;
    if (st.key > 0) { const Kc = layer(bw, bh, 2), Kx = Kc.getContext("2d"), R = st.key * U; Kx.setTransform(1, 0, 0, 1, 0, 0); Kx.globalCompositeOperation = "source-over"; Kx.clearRect(0, 0, bw, bh);
      for (let i = 0; i < 20; i++) Kx.drawImage(Lc, Math.cos((i / 20) * TAU) * R, Math.sin((i / 20) * TAU) * R);
      Kx.globalCompositeOperation = "source-in"; Kx.fillStyle = st.keyColor || "#FFFFFF"; Kx.fillRect(0, 0, bw, bh); Kx.globalCompositeOperation = "source-over"; ctx.drawImage(Kc, dx, dy); }
    // contact shadows on the surface, then the soft under-shadow, then the drawing
    for (const s of o.shadows || []) { if (s.a <= 0.01) continue; const col = o.shadowCol || [40, 30, 30]; ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.translate(s.x, s.y); ctx.scale(1, 0.25);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, s.r); g.addColorStop(0, `rgba(${col.join(",")},${0.38 * s.a})`); g.addColorStop(0.55, `rgba(${col.join(",")},${0.19 * s.a})`); g.addColorStop(1, `rgba(${col.join(",")},0)`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, s.r, 0, TAU); ctx.fill(); ctx.restore(); }
    if (st.halo > 0 && !o.onlyHeld) { const Ac = layer(bw, bh, 1), A = Ac.getContext("2d"); A.globalCompositeOperation = "copy"; A.drawImage(Lc, 0, 0); A.globalCompositeOperation = "source-in"; A.fillStyle = st.haloColor || "rgb(30,22,22)"; A.fillRect(0, 0, bw, bh); A.globalCompositeOperation = "source-over";
      ctx.save(); ctx.globalAlpha = 0.3 * st.halo; ctx.filter = `blur(${(0.9 * U).toFixed(1)}px)`; ctx.drawImage(Ac, dx + 0.25 * U, dy + 0.45 * U); ctx.restore(); }
    ctx.drawImage(Lc, dx, dy);
    let mask = null;
    if (o.measure) { const Mc = mk(bw, bh), Mx = Mc.getContext("2d"); draw(Mx, true); mask = { canvas: Mc, dx, dy }; }
    const W2 = (p) => { const q = M.transformPoint(new DOMPoint(...T(p))); return [q.x + dx, q.y + dy]; };
    return { sk, J, toWorld: W2, mask };
  }
  // layer canvases are reused (one per size)
  const layers = {}; function layer(w, h, k = 0) { const id = `${w}x${h}:${k}`; if (!layers[id]) layers[id] = mk(w, h); return layers[id]; }

  window.CAST = { build, fluff, CAST, faceGeom, headPoly, edgeX, ACC, ITEMS, SLOTS, resolveWear, renderFriend, drawHeadItem, skeleton, reach, ik2, Frame, PB, ellP, blobP, curveP, mk, shade, hex2rgb, rgb2hex, BOX };
})();
