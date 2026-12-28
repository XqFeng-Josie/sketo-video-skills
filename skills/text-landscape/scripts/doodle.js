// text-landscape's own copy of the hand-drawn friend from stick-figure-friends, formerly photo-doodle-friend (assets/doodle.js, same repo and
// author), adapted here: window.DOODLE exposes the rig for the type world, drawFriend returns limb geometry for
// the checks, and pose.reach lets the arms hold a word overhead. Credited in NOTICE.md. Everything is drawn as stroke data in pixels; boil (re-tracing), pressure and the medium's texture
// are applied per drawing (12 drawings a second, each held for two frames).
(function () {
  "use strict";
  const TAU = Math.PI * 2;
  const D2R = Math.PI / 180;

  // ---------- random ----------
  function mulberry32(a) { return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(...xs) { let h = 2166136261; for (const x of xs) { const s = String(x); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= 0x9e37; } return h >>> 0; }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  // ---------- easing ----------
  const EASE = {
    linear: (t) => t,
    smooth: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
    snap: (t) => { const c = 2.2; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; }, // back-out: lands with overshoot
    in: (t) => t * t * t,
    out: (t) => 1 - (1 - t) ** 3,
    hold: (t) => (t < 1 ? 0 : 1),
  };

  // ---------- media (palettes) ----------
  // ink: line colour. accent: second stick (props, blush). blend: how the medium sits on the photo.
  // grain: how much the surface eats the line. pickup: share of the scene colour the line takes on.
  const MEDIA = {
    chalk:     { label: "Chalk",          ink: "#FBF7F0", accent: "#F7B7A3", blend: "source-over", alpha: 0.96, cover: 0.86, edge: 0.06, soft: 1.3, wTooth: 0.5, wClump: 0.3, wWhite: 0.25, toothCell: 1.6, width: 1.0, pickup: 0.12, dust: 0.1, shadow: 0.22 },
    gel:       { label: "White gel pen",  ink: "#FFFFFF", accent: "#FFE3A3", blend: "source-over", alpha: 1.0,  cover: 1.02, edge: 0.05, soft: 0.6, wTooth: 0.3, wClump: 0.5, wWhite: 0.1, toothCell: 3, width: 0.8, pickup: 0.04, dust: 0.0, shadow: 0.2, pool: 0.35 },
    pencil:    { label: "Soft pencil",    ink: "#2F2C2B", accent: "#B4533C", blend: "multiply",    alpha: 0.9, cover: 0.9, edge: 0.08, soft: 0.9, wTooth: 0.55, wClump: 0.15, wWhite: 0.35, toothCell: 1.2, width: 0.72, pickup: 0.0, dust: 0.0, shadow: 0.16 },
    ballpoint: { label: "Blue ballpoint", ink: "#22346F", accent: "#BF412F", blend: "multiply",    alpha: 0.95, cover: 1.0, edge: 0.05, soft: 0.5, wTooth: 0.3, wClump: 0.5, wWhite: 0.1, toothCell: 3, width: 0.62, pickup: 0.0, dust: 0.0, shadow: 0.16, pool: 0.5 },
    crayon:    { label: "Wax crayon",     ink: "#A9452E", accent: "#E58C7A", blend: "source-over", alpha: 0.95, cover: 0.78, edge: 0.05, soft: 1.6, wTooth: 0.6, wClump: 0.25, wWhite: 0.15, toothCell: 2.2, width: 1.3, pickup: 0.1, dust: 0.04, shadow: 0.2 },
  };


  // ---------- geometry ----------
  function resample(P, spacing) {
    const out = [P[0]]; let carry = 0;
    for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], b = P[i]; const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L === 0) continue; let d = spacing - carry;
      while (d <= L) { out.push([a[0] + (dx * d) / L, a[1] + (dy * d) / L]); d += spacing; }
      carry = L - (d - spacing);
    }
    const l = P[P.length - 1], p = out[out.length - 1]; if (Math.hypot(l[0] - p[0], l[1] - p[1]) > spacing * 0.3) out.push(l);
    return out;
  }
  function catmull(P, n = 6) {
    if (P.length < 3) return P;
    const out = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[Math.max(0, i - 1)], p1 = P[i], p2 = P[i + 1], p3 = P[Math.min(P.length - 1, i + 2)];
      for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
                  0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]); }
    }
    out.push(P[P.length - 1]); return out;
  }
  function normals(P) {
    return P.map((_, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)]; let tx = b[0] - a[0], ty = b[1] - a[1]; const L = Math.hypot(tx, ty) || 1; return [-ty / L, tx / L, tx / L, ty / L]; });
  }
  // re-trace a line: smooth drift along its length, a small whole-line shift, ends that over/under-shoot
  function boil(P, seed, amp) {
    if (amp <= 0 || P.length < 2) return P;
    const r = mulberry32(seed); let total = 0; const S = [0];
    for (let i = 1; i < P.length; i++) { total += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); S.push(total); }
    const waves = [[1, 90], [0.45, 34], [0.1, 11]].map(([a, L]) => ({ a: amp * a * (0.6 + 0.8 * r()), L: L * (0.7 + 0.6 * r()) * (amp / 1.6 + 0.5), p: r() * TAU, q: r() * TAU }));
    const ox = (r() - 0.5) * amp * 0.8, oy = (r() - 0.5) * amp * 0.8, N = normals(P);
    const out = P.map((p, i) => { let dn = 0, dt = 0; for (const w of waves) { dn += w.a * Math.sin((TAU * S[i]) / w.L + w.p); dt += w.a * 0.4 * Math.sin((TAU * S[i]) / w.L + w.q); } return [p[0] + N[i][0] * dn + N[i][2] * dt + ox, p[1] + N[i][1] * dn + N[i][3] * dt + oy]; });
    if (out.length > 2) {
      const e0 = (r() - 0.3) * amp * 1.6, e1 = (r() - 0.3) * amp * 1.6, a = out[0], b = out[1], c = out[out.length - 1], d = out[out.length - 2];
      const la = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1, lc = Math.hypot(c[0] - d[0], c[1] - d[1]) || 1;
      out[0] = [a[0] + ((a[0] - b[0]) / la) * e0, a[1] + ((a[1] - b[1]) / la) * e0];
      out[out.length - 1] = [c[0] + ((c[0] - d[0]) / lc) * e1, c[1] + ((c[1] - d[1]) / lc) * e1];
    }
    return out;
  }
  // a hand-drawn loop: starts somewhere, goes round once and a little past, lumpy
  function loopPts(cx, cy, rx, ry, seed, over = 0.28, rot = 0) {
    const r = mulberry32(seed), a0 = r() * TAU, n = Math.max(18, Math.round((rx + ry) * 0.9)), lump = [r() * TAU, r() * TAU];
    const P = [];
    for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * (TAU + over); const k = 1 + 0.04 * Math.sin(a * 2 + lump[0]) + 0.025 * Math.sin(a * 3 + lump[1]) + (t > 0.9 ? (t - 0.9) * 0.5 : 0);
      const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k; P.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]); }
    return P;
  }

  // ---------- the stroke list (one drawing) ----------
  // each stroke: { pts, w (px), ink: "ink"|"accent", fill?: bool (closed solid), press?: 0..1 }
  function Strokes() { this.list = []; }
  Strokes.prototype.add = function (pts, w, o = {}) { this.list.push({ pts, w, ink: o.ink || "ink", fill: !!o.fill, press: o.press ?? 1, smooth: o.smooth ?? true, taper: o.taper ?? 1, boil: o.boil ?? 1 }); };

  // ---------- engine ----------
  // ---------- engine ----------
  // A film is a list of scenes (one photo each) on one beat grid. Drawing d (12 a second) belongs to
  // one scene; time t = d / drawFps; beat position b comes from the music's own beat times.
  const E = {
    W: 0, H: 0, film: null, issues: [], cv: null, ctx: null, scenes: [], cur: null, curT: 0, curB: 0, measuring: false, meas: null,
    async init(film) {
      this.film = film; const [W, H] = film.size; this.W = W; this.H = H;
      this.cv = document.getElementById("c"); this.cv.width = W; this.cv.height = H; this.ctx = this.cv.getContext("2d", { willReadFrequently: true });
      this.ink = mk(W, H); this.tmp = mk(W, H); this.film8 = makeFilm(512, 11);
      for (const [fam, url] of Object.entries(film.fonts || {})) { const f = new FontFace(fam, `url(${url})`); await f.load(); document.fonts.add(f); }
      this.drawFps = film.drawFps || 12; this.fps = film.fps || 24; this.beats = film.beats; this.issues = [];
      this.grains = {};
      this.scenes = [];
      for (const sc of film.scenes) {
        const s = Object.assign({}, sc);
        s.photo = await loadImg(sc.photo);
        s.place = cover(s.photo.width, s.photo.height, W, H, sc.focus || [0.5, 0.5], sc.zoom || 1);
        s.photoCv = mk(W, H); const pc = s.photoCv.getContext("2d"); pc.filter = sc.grade || "none";
        pc.drawImage(s.photo, s.place.sx, s.place.sy, s.place.sw, s.place.sh, 0, 0, W, H); pc.filter = "none";
        s.small = mk(48, Math.round((48 * H) / W)); s.small.getContext("2d").drawImage(s.photoCv, 0, 0, s.small.width, s.small.height);
        s.smallData = s.small.getContext("2d").getImageData(0, 0, s.small.width, s.small.height).data;
        const toF = ([u, v]) => [((u * s.photo.width - s.place.sx) / s.place.sw) * W, ((v * s.photo.height - s.place.sy) / s.place.sh) * H];
        s.toF = toF;
        s.stagePx = (sc.stage || []).map(toF).sort((a, b) => a[0] - b[0]);
        if (sc.cup) { // the cup: its liquid ellipse, and the cup's front put back over the friend
          const c = toF(sc.cup.c), rx = (sc.cup.rx * s.photo.width / s.place.sw) * W, ry = (sc.cup.ry * s.photo.height / s.place.sh) * H, depth = ((sc.cup.depth ?? sc.cup.ry * 2.4) * s.photo.height / s.place.sh) * H;
          s.cupPx = { c, rx, ry, depth };
          const wl = c[1] + ry * 0.25, k = Math.sqrt(1 - 0.0625);
          const poly = [[c[0] - rx * k, wl], [c[0] + rx * k, wl], [c[0] + rx * 1.03, wl], [c[0] + rx * 1.0, c[1] + depth * 0.5], [c[0] + rx * 0.75, c[1] + depth * 0.95], [c[0], c[1] + depth], [c[0] - rx * 0.75, c[1] + depth * 0.95], [c[0] - rx * 1.0, c[1] + depth * 0.5], [c[0] - rx * 1.03, wl]];
          s.occ = [poly];
        } else s.occ = (sc.occluders || []).map((p) => p.map(toF));
        this.scenes.push(s);
      }
      // "auto" medium and line placement read the photo; then each scene gets its medium's grain
      this.auto = autoChoices(this);
      this.scenes.forEach((s, i) => { const a = this.auto[i]; s.medium = a.medium; if (s.line) s.line.at = a.lineAt;
        s.media = Object.assign({}, MEDIA[s.medium], s.ink ? { ink: s.ink } : {}, s.accent ? { accent: s.accent } : {});
        const key = s.medium; if (!this.grains[key]) this.grains[key] = makeGrain(1024, 7, s.media); s.grain = this.grains[key]; });
      return { W, H, auto: this.auto };
    },
    beatPos(t) {
      const B = this.beats; if (!B || B.length < 2) return t * 2;
      if (t <= B[0]) return (t - B[0]) / (B[1] - B[0]);
      let lo = 0, hi = B.length - 1; if (t >= B[hi]) return hi + (t - B[hi]) / (B[hi] - B[hi - 1]);
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (B[m] <= t) lo = m; else hi = m; }
      return lo + (t - B[lo]) / (B[hi] - B[lo]);
    },
    sceneColor(s, x, y) { const sm = s.small, d = s.smallData; let r = 0, g = 0, b = 0, n = 0;
      const cx = Math.round((x / this.W) * sm.width), cy = Math.round((y / this.H) * sm.height);
      for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) { const xx = clamp(cx + i, 0, sm.width - 1), yy = clamp(cy + j, 0, sm.height - 1), k = (yy * sm.width + xx) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++; }
      return [r / n, g / n, b / n]; },
    stageAt(s, x) { const r = this.stageAt0(s, x); return [r[0] + (s.stageShift || 0), r[1]]; },
    stageAt0(s, x) {
      const S = s.stagePx; if (!S.length) return [this.H * 0.75, 0];
      if (x <= S[0][0]) return [S[0][1], 0]; if (x >= S[S.length - 1][0]) return [S[S.length - 1][1], 0];
      for (let i = 1; i < S.length; i++) if (x <= S[i][0]) { const t = (x - S[i - 1][0]) / (S[i][0] - S[i - 1][0]); return [lerp(S[i - 1][1], S[i][1], t), Math.atan2(S[i][1] - S[i - 1][1], S[i][0] - S[i - 1][0])]; }
      return [S[S.length - 1][1], 0];
    },
    sceneOf(d) { return this.scenes.find((s) => d >= s.d0 && d < s.d1) || this.scenes[this.scenes.length - 1]; },
    // draw drawing d of the film
    draw(d) {
      const s = this.sceneOf(d), { ctx, W, H } = this; this.cur = s;
      const t = d / this.drawFps, b = this.beatPos(t); this.curT = t; this.curB = b;
      // in a loop, the seed for the line's wobble repeats with the loop; in a story it never repeats
      const seedD = this.film.loop ? d % this.film.drawings : d;
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1; ctx.filter = "none";
      ctx.drawImage(s.photoCv, 0, 0);
      const st = runScene(this, s, b);
      this.meas = this.measuring ? {} : null;
      for (const sh of st.shadows || []) this.shadow(s, sh);
      const S1 = new Strokes(); st.character(S1);
      this.inkPass(s, S1, seedD, st.inkAt, null, "line");
      for (const poly of s.occ) { ctx.save(); ctx.beginPath(); poly.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.clip(); ctx.drawImage(s.photoCv, 0, 0); ctx.restore(); }
      const S2 = new Strokes(); if (st.props) st.props(S2);
      this.inkPass(s, S2, seedD + 7919, st.inkAt, null, "props");
      if (s.line && st.lineReveal > 0) { const S3 = new Strokes(); this.inkPass(s, S3, seedD + 104729, this.lineAnchor(s), () => this.text(s, seedD, st.lineReveal), "text"); }
      ctx.globalCompositeOperation = "overlay"; ctx.globalAlpha = this.film.filmGrain ?? 0.2;
      const r = mulberry32(hash("film", seedD)); const ox = Math.floor(r() * 512), oy = Math.floor(r() * 512);
      ctx.fillStyle = ctx.createPattern(this.film8, "repeat"); ctx.save(); ctx.translate(-ox, -oy); ctx.fillRect(ox, oy, W, H); ctx.restore();
      ctx.globalCompositeOperation = "source-over"; ctx.globalAlpha = 1;
      if (this.measuring) this.finishMeasure();
      if (this.film.debug) this.debugOverlay(s);
    },
    debugOverlay(s) { const ctx = this.ctx; ctx.save(); ctx.lineWidth = 3; ctx.strokeStyle = "#f0f"; ctx.beginPath(); s.stagePx.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); ctx.strokeStyle = "#0f0"; for (const p of s.occ) { ctx.beginPath(); p.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke(); } ctx.restore(); },
    shadow(s, { x, y, w, a }) {
      if (a <= 0.02 || w <= 0) return;
      const { ctx } = this, c = this.sceneColor(s, x, y), m = s.media;
      const g = ctx.createRadialGradient(x, y, 0, x, y, w);
      const col = `rgba(${Math.round(c[0] * 0.35)},${Math.round(c[1] * 0.3)},${Math.round(c[2] * 0.32)},`;
      g.addColorStop(0, col + (m.shadow * a).toFixed(3) + ")"); g.addColorStop(1, col + "0)");
      ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.translate(x, y); ctx.scale(1, 0.22); ctx.translate(-x, -y); ctx.fillStyle = g; ctx.fillRect(x - w, y - w, w * 2, w * 2); ctx.restore();
    },
    lineScale(s) { return clamp((s.sizePx || 300) / 260, 0.6, 2.4); },
    // strokes into the ink layer, textured like the medium, then laid on the photo
    inkPass(s, S, d, at, extra, role) {
      const { W, H } = this, media = s.media, ic = this.ink.getContext("2d", { willReadFrequently: true });
      if (!S.list.length && !extra) return;
      ic.globalCompositeOperation = "source-over"; ic.globalAlpha = 1; ic.filter = "none"; ic.clearRect(0, 0, W, H);
      const pick = this.sceneColor(s, at[0], at[1]);
      const col = (name) => mixHex(name === "accent" ? media.accent : name === "ink" ? media.ink : name, pick, media.pickup);
      const ls = this.lineScale(s), amp = (this.film.boil ?? 1.4) * ls;
      S.list.forEach((st, i) => {
        let P = st.smooth && st.pts.length > 2 && st.pts.length < 40 ? catmull(st.pts, 5) : st.pts;
        P = resample(P, 2.2 * ls); P = boil(P, hash("s", i, d, this.film.seed || 1), amp * st.boil);
        ic.fillStyle = col(st.ink);
        if (st.fill) { ic.globalAlpha = 0.9; ic.beginPath(); P.forEach(([x, y], k) => (k ? ic.lineTo(x, y) : ic.moveTo(x, y))); ic.closePath(); ic.fill(); }
        ribbon(ic, P, st.w * media.width * ls * (this.film.weight ?? 1.35), hash("w", i, d), st, media);
      });
      ic.globalAlpha = 1;
      if (extra) extra(ic, col);
      const tc = this.tmp.getContext("2d", { willReadFrequently: true }); tc.globalCompositeOperation = "source-over"; tc.clearRect(0, 0, W, H);
      tc.filter = `blur(${(media.soft * ls).toFixed(2)}px)`; tc.drawImage(this.ink, 0, 0); tc.filter = "none";
      const img = tc.getImageData(0, 0, W, H), px = img.data, G = s.grain, GS = 1024;
      const bg = this.sceneColor(s, at[0], at[1]), lum = (0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) / 255;
      const inkLum = relLum(role === "text" && s.lineInk ? s.lineInk : media.ink), bright = inkLum > 0.5 ? clamp((lum - 0.5) * 2.5) : 0;
      const r = mulberry32(hash("grain", d)); const ox = Math.floor(r() * GS), oy = Math.floor(r() * GS);
      const cover = media.cover + bright * 0.1, e = media.edge;
      for (let y = 0; y < H; y++) { const gr = ((y + oy) & (GS - 1)) * GS; const row = y * W * 4;
        for (let x = 0; x < W; x++) { const k = row + x * 4 + 3; const a = px[k]; if (a === 0) continue;
          const g = G[gr + ((x + ox) & (GS - 1))]; const v = (a / 255) * cover;
          const t = clamp((v - g + e) / (2 * e)); px[k] = Math.round(255 * t * t * (3 - 2 * t) * Math.min(1, v * 1.25)); } }
      tc.putImageData(img, 0, 0);
      if (this.meas) { const m = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) m[i] = px[i * 4 + 3]; this.meas[role] = m; }
      const ctx = this.ctx;
      // a pale line on a bright patch: two soft burns (wide, and close where the patch is bright), like
      // the grey a stick of chalk leaves in the tooth around its mark; no outline, no sticker shadow
      const halo = this.film.halo ?? (inkLum > 0.5 ? clamp((lum - 0.45) * 1.0, 0, 0.28) : 0), tight = this.film.halo === 0 ? 0 : bright * 0.42;
      if (halo > 0.01 || tight > 0.01) {
        ic.globalCompositeOperation = "source-over"; ic.clearRect(0, 0, W, H); ic.drawImage(this.tmp, 0, 0);
        ic.globalCompositeOperation = "source-in"; ic.fillStyle = `rgb(${bg.map((v) => Math.round(v * 0.4)).join(",")})`; ic.fillRect(0, 0, W, H); ic.globalCompositeOperation = "source-over";
        if (halo > 0.01) { ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = halo; ctx.filter = `blur(${(6 * ls).toFixed(1)}px)`; ctx.drawImage(this.ink, 0, 0); ctx.restore(); }
        if (tight > 0.01) { ctx.save(); ctx.globalCompositeOperation = "multiply"; ctx.globalAlpha = tight; ctx.filter = `blur(${(2.2 * ls).toFixed(1)}px)`; ctx.drawImage(this.ink, 0, 0); ctx.restore(); }
      }
      if (media.dust > 0) { ctx.save(); ctx.globalAlpha = media.dust; ctx.filter = `blur(${(1.4 * ls).toFixed(2)}px)`; ctx.drawImage(this.tmp, 0, 0); ctx.restore(); }
      const blend = role === "text" && s.lineInk ? (relLum(s.lineInk) > 0.5 ? "source-over" : "multiply") : media.blend;
      ctx.save(); ctx.globalCompositeOperation = blend; ctx.globalAlpha = media.alpha; ctx.drawImage(this.tmp, 0, 0); ctx.restore();
    },
    // legibility: median luminance of the drawn line against a ring of photo just around it, in the
    // finished frame (burns, grain and all). WCAG contrast ratio.
    finishMeasure() {
      const { W, H } = this, img = this.ctx.getImageData(0, 0, W, H).data, out = {};
      const L = (i) => relLumRGB(img[i * 4], img[i * 4 + 1], img[i * 4 + 2]);
      for (const role of ["line", "text"]) {
        const m = this.meas[role]; if (!m) continue;
        // ring: within R px of the mask but not on it (separable max filter on a 1/2-res grid)
        const R = Math.round(6 * this.lineScale(this.cur)), inS = [], ringS = [];
        const near = new Uint8Array(W * H), rowMax = new Uint8Array(W * H);
        for (let y = 0; y < H; y++) { let last = -1e9; for (let x = 0; x < W; x++) { if (m[y * W + x] > 128) last = x; rowMax[y * W + x] = x - last <= R ? 1 : 0; } last = 1e9; for (let x = W - 1; x >= 0; x--) { if (m[y * W + x] > 128) last = x; if (last - x <= R) rowMax[y * W + x] = 1; } }
        for (let x = 0; x < W; x++) { let last = -1e9; for (let y = 0; y < H; y++) { if (rowMax[y * W + x]) last = y; if (y - last <= R) near[y * W + x] = 1; } last = 1e9; for (let y = H - 1; y >= 0; y--) { if (rowMax[y * W + x]) last = y; if (last - y <= R) near[y * W + x] = 1; } }
        for (let i = 0; i < W * H; i += 3) { if (m[i] > 200) inS.push(L(i)); else if (near[i] && m[i] < 8) ringS.push(L(i)); }
        if (inS.length < 50 || ringS.length < 50) continue;
        inS.sort((a, b) => a - b); ringS.sort((a, b) => a - b);
        const li = inS[inS.length >> 1], lr = ringS[ringS.length >> 1], ratio = (x, y) => (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
        out[role] = +ratio(li, lr).toFixed(2);
        // a busy photo (slats, leaves, flowers) has patches as dark or as light as the line: measure
        // against the ring's darker fifth for a dark line, its lighter fifth for a pale one
        const q = li < lr ? ringS[Math.floor(ringS.length * 0.2)] : ringS[Math.floor(ringS.length * 0.8)];
        out[role + "Busy"] = +ratio(li, q).toFixed(2);
      }
      this.lastMeasure = out;
    },
    lineAnchor(s) { return [s.line.at[0] * this.W + (s.line.align === "right" ? -this.W * 0.2 : this.W * 0.2), s.line.at[1] * this.H + s.line.sizePx]; },
    text(s, d, reveal) {
      const ic = this.ink.getContext("2d"), T = s.line, media = s.media, { W, H } = this;
      const size = T.sizePx, lh = size * (T.leading || 1.05);
      ic.save(); ic.fillStyle = s.lineInk || media.ink; ic.textBaseline = "alphabetic";
      ic.font = `${size}px "${T.font}"`; ic.strokeStyle = ic.fillStyle; ic.lineJoin = "round"; ic.lineWidth = size * (T.weight ?? s.media.textWeight ?? 0.035);
      const totalChars = T.lines.reduce((a, l) => a + [...l].length, 0); let shown = Math.floor(totalChars * clamp(reveal));
      T.lines.forEach((line, li) => {
        const chars = [...line], widths = chars.map((c) => ic.measureText(c).width), total = widths.reduce((a, b) => a + b, 0);
        let x = T.at[0] * W - (T.align === "right" ? total : T.align === "center" ? total / 2 : 0); const y0 = T.at[1] * H + size + li * lh;
        chars.forEach((c, ci) => { if (shown-- <= 0) return; const r = mulberry32(hash("t", li, ci, d)), base = mulberry32(hash("tb", li, ci));
          ic.save(); ic.translate(x + widths[ci] / 2, y0 + (base() - 0.5) * size * 0.06 + (r() - 0.5) * size * 0.025); ic.rotate(((T.rot || 0) + (base() - 0.5) * 4 + (r() - 0.5) * 2.2) * D2R);
          ic.fillText(c, -widths[ci] / 2, 0); if (ic.lineWidth > 0.5) ic.strokeText(c, -widths[ci] / 2, 0); ic.restore(); x += widths[ci]; });
      });
      ic.restore();
    },
    // the text block's box in frame pixels, for the safe-area check
    textBox(s) { const c = this.ink.getContext("2d"), T = s.line; if (!T) return null; c.save(); c.font = `${T.sizePx}px "${T.font}"`;
      const w = Math.max(...T.lines.map((l) => c.measureText(l).width)); c.restore();
      const x0 = T.at[0] * this.W - (T.align === "right" ? w : T.align === "center" ? w / 2 : 0), y0 = T.at[1] * this.H; return { x0, y0, x1: x0 + w, y1: y0 + T.sizePx * (1 + (T.lines.length - 1) * (T.leading || 1.05)) + T.sizePx * 0.3 }; },
    grab(type = "image/jpeg", q = 0.93) { return this.cv.toDataURL(type, q).split(",")[1]; },
  };
  // Does the friend touch a real edge? Under its contact points (the seat, or both feet) compare the
  // photo just above a line with the photo just below it, for lines from 40 px above the stage to 40 px
  // below; a support edge is where the two differ most. Returns that line's offset from the stage (px)
  // and how strong the change is there and at the stage itself (RGB distance, 0–441).
  function contactStep(E, s, f) {
    const W = E.W, H = E.H, k = H / 1920, data = s.photoCv.getContext("2d").getImageData(0, 0, W, H).data;
    const xs = f.seated ? [f.x] : [f.x - 6 * f.U, f.x + 6 * f.U], half = Math.max(4, 4 * f.U);
    const band = (y0, y1) => { let r = 0, g = 0, b = 0, n = 0; for (const cx of xs) for (let x = Math.round(cx - half); x <= cx + half; x += 2) for (let y = Math.round(y0); y <= y1; y++) { if (x < 0 || x >= W || y < 0 || y >= H) continue; const i = (y * W + x) * 4; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; } return n ? [r / n, g / n, b / n] : [0, 0, 0]; };
    const stepAt = (o) => { const y = f.gy + o, a = band(y - 14 * k, y - 3 * k), b = band(y + 3 * k, y + 14 * k); return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); };
    let best = 0, bo = 0; for (let o = -40 * k; o <= 40 * k; o += 2 * k) { const v = stepAt(o); if (v > best) { best = v; bo = o; } }
    return { offset: +(bo / k).toFixed(0), strength: +best.toFixed(1), atStage: +stepAt(0).toFixed(1) };
  }
  function relLumRGB(r, g, b) { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); }
  function relLum(hex) { const h = hex.replace("#", ""); return relLumRGB(parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)); }

  function ribbon(c, P, w, seed, s, media) {
    const n = P.length; if (n < 2) return;
    const r = mulberry32(seed), f1 = 0.05 + r() * 0.05, ph = r() * TAU, N = normals(P), Wd = [];
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const taper = s.taper ? Math.min(1, 0.5 + t * 7) * Math.min(1, 0.4 + (1 - t) * 5) : 1;
      const press = 1 + 0.16 * Math.sin(i * f1 + ph) + 0.06 * Math.sin(i * f1 * 3.7 + ph * 2);
      let ww = w * taper * press * s.press;
      if (media.pool && (t < 0.04 || t > 0.97)) ww *= 1 + media.pool * 0.6; // ink pools where the pen lands and lifts
      Wd.push(Math.max(0.5, ww));
    }
    c.beginPath();
    for (let i = 0; i < n; i++) { const x = P[i][0] + N[i][0] * Wd[i] / 2, y = P[i][1] + N[i][1] * Wd[i] / 2; i ? c.lineTo(x, y) : c.moveTo(x, y); }
    for (let i = n - 1; i >= 0; i--) c.lineTo(P[i][0] - N[i][0] * Wd[i] / 2, P[i][1] - N[i][1] * Wd[i] / 2);
    c.closePath(); c.globalAlpha = clamp(0.82 + 0.18 * s.press, 0, 1); c.fill();
    c.beginPath(); c.arc(P[0][0], P[0][1], Wd[0] / 2, 0, TAU); c.arc(P[n - 1][0], P[n - 1][1], Wd[n - 1] / 2, 0, TAU); c.fill();
  }

  // ---------- textures ----------
  function mk(W, H) { const c = document.createElement("canvas"); c.width = W; c.height = H; return c; }
  function valueNoise(S, cell, r) { const g = []; const n = Math.ceil(S / cell) + 2; for (let i = 0; i < n * n; i++) g.push(r());
    const out = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const fx = x / cell, fy = y / cell, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty); const a = g[iy * n + ix], b = g[iy * n + ix + 1], c = g[(iy + 1) * n + ix], d = g[(iy + 1) * n + ix + 1];
      out[y * S + x] = lerp(lerp(a, b, sx), lerp(c, d, sx), sy); }
    return out; }
  // alpha = how much of the line the surface removes at this pixel
  // a grain field in 0..1, equalised so a threshold of c lets about c of a solid line through
  function makeGrain(S, seed, m) {
    const r = mulberry32(seed);
    const tooth = valueNoise(S, m.toothCell || 1.7, r), clump = valueNoise(S, 6, r), big = valueNoise(S, 48, r);
    const F = new Float32Array(S * S);
    for (let i = 0; i < S * S; i++) F[i] = tooth[i] * m.wTooth + clump[i] * m.wClump + big[i] * 0.12 + r() * m.wWhite;
    const sample = []; for (let i = 0; i < S * S; i += 97) sample.push(F[i]); sample.sort((a, b) => a - b);
    const q = (v) => { let lo = 0, hi = sample.length - 1; while (lo < hi) { const mid = (lo + hi) >> 1; if (sample[mid] < v) lo = mid + 1; else hi = mid; } return lo / sample.length; };
    for (let i = 0; i < S * S; i++) F[i] = q(F[i]);
    return F;
  }
  function makeFilm(S, seed) {
    const c = mk(S, S), x = c.getContext("2d"), img = x.createImageData(S, S), d = img.data, r = mulberry32(seed);
    for (let i = 0; i < S * S; i++) { const v = 128 + (r() + r() + r() - 1.5) * 40; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v; d[i * 4 + 3] = 255; }
    x.putImageData(img, 0, 0); return c;
  }
  function mixHex(hex, rgb, k) { const h = hex.replace("#", ""); const a = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)); const m = a.map((v, i) => Math.round(v * (1 - k) + rgb[i] * k)); return `rgb(${m[0]},${m[1]},${m[2]})`; }
  function cover(iw, ih, W, H, focus, zoom) { const s = Math.max(W / iw, H / ih) * zoom; const sw = W / s, sh = H / s; const sx = clamp(focus[0] * iw - sw / 2, 0, iw - sw), sy = clamp(focus[1] * ih - sh / 2, 0, ih - sh); return { sx, sy, sw, sh }; }
  function loadImg(src) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; }); }

  // ================= the friends =================
  // A pose is in character units (the friend is ~100 units tall), root = point on the ground between
  // the feet, y up is negative. Legs use two-bone IK to foot targets; arms use angles or hand targets.
  const BASE = { pelvis: [0, -40], lean: 0, tilt: 0, footL: [-7, 0], footR: [7, 0], armL: [70, 24], armR: [70, 24], sq: 1, face: "smile", look: 0, kneeL: -1, kneeR: 1 };
  function mixPose(a, b, t) {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const x = a[k] ?? BASE[k], y = b[k] ?? BASE[k];
      // an arm given as a hand target ([1000 + x, y]) can't be blended with one given as angles: switch at halfway
      if ((k === "armL" || k === "armR") && (x[0] > 200) !== (y[0] > 200)) o[k] = t < 0.5 ? x : y;
      else if (Array.isArray(x)) o[k] = x.map((v, i) => lerp(v, y[i], t)); else if (typeof x === "number") o[k] = lerp(x, y, t); else o[k] = t < 0.5 ? x : y;
    }
    return o;
  }
  // keys: [{b, pose, ease}] over a cycle of `len` beats; returns pose at beat position bp
  function track(keys, len, bp) {
    const p = ((bp % len) + len) % len;
    let i = keys.length - 1; for (let k = 0; k < keys.length; k++) if (keys[k].b <= p) i = k;
    const a = keys[i], b = keys[(i + 1) % keys.length]; const bEnd = b.b <= a.b ? b.b + len : b.b; const t = (p - a.b) / (bEnd - a.b);
    return mixPose(Object.assign({}, BASE, a.pose), Object.assign({}, BASE, b.pose), (EASE[b.ease || "smooth"])(clamp(t)));
  }
  // Rig check: a limb must sit clearly off the body. Sample the limb past its root; fail when much of
  // it runs within MIN units of a body or head outline (or along a stick spine), or when the hand or
  // foot ends inside the body outline.
  function limbIssue(L3, outlines, isLeg) {
    const MIN = 3.5, pts = [];
    // a dress is checked as its two sides, and an arm inside it counts as on it
    const inTri = (q, [a, b, c]) => { const sg = (p1, p2) => (q[0] - p2[0]) * (p1[1] - p2[1]) - (p1[0] - p2[0]) * (q[1] - p2[1]); const d1 = sg(a, b), d2 = sg(b, c), d3 = sg(c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
    const tris = isLeg ? [] : outlines.filter((o) => o.tri).map((o) => o.tri);
    outlines = outlines.flatMap((o) => o.tri ? [{ seg: [o.tri[0], o.tri[1]] }, { seg: [o.tri[0], o.tri[2]] }] : [o]); // legs skip segs
    for (let i = 0; i < 2; i++) for (let k = 0; k <= 6; k++) { const t = k / 6; if (i === 0 && t < (isLeg ? 0.45 : 0.4)) continue; const a = L3[i], b = L3[i + 1]; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
    const dist = (q) => Math.min(...outlines.map((o) => { if (o.seg) { if (isLeg) return 1e9; const [a, b] = o.seg, dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(q[0] - a[0] - u * dx, q[1] - a[1] - u * dy); }
      const r = Math.hypot((q[0] - o.c[0]) / o.rx, (q[1] - o.c[1]) / o.ry); return r < 1 ? 0 : (r - 1) * Math.min(o.rx, o.ry); }));
    const near = (q) => outlines.some((o) => { if (o.seg) { if (isLeg) return false; const [a, b] = o.seg, dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((q[0] - a[0]) * dx + (q[1] - a[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(q[0] - a[0] - u * dx, q[1] - a[1] - u * dy) < MIN; }
      const r = Math.hypot((q[0] - o.c[0]) / o.rx, (q[1] - o.c[1]) / o.ry); return Math.abs(r - 1) * Math.min(o.rx, o.ry) < MIN || r < 1; });
    const share = pts.filter((q) => near(q) || tris.some((t) => inTri(q, t))).length / pts.length;
    const end = L3[2], inside = outlines.some((o) => !o.seg && Math.hypot((end[0] - o.c[0]) / o.rx, (end[1] - o.c[1]) / o.ry) < 1.05);
    if (inside) return "ends inside the body outline";
    if (!isLeg && dist(end) < 6) return `hand ends ${dist(end).toFixed(1)} units from the body outline (needs 6)`;
    if (share > 0.34) return `runs along the body outline (${Math.round(share * 100)}% of it within ${MIN} units)`;
    return null;
  }
  // hand targets are written for a stick body; a wide body holds them further out
  function holdTarget(K, spec) { const x = spec[0] - 1000, w = K.bean ? K.bean[0] * 0.75 : K.body ? K.body[0] * 0.5 : K.dress ? K.dress * 0.6 : 0; return [x + Math.sign(x || 1) * w, spec[1]]; }
  // a longer reach stretches mostly the forearm, so the elbows stay close to the body
  function reachArm(K, R = 1) { if (!R || R <= 1) return [K.upper, K.fore]; const tot = (K.upper + K.fore) * R, u = K.upper * Math.min(R, 1.25); return [u, tot - u]; }
  function ik2(hip, foot, l1, l2, bend) {
    const dx = foot[0] - hip[0], dy = foot[1] - hip[1]; let D = Math.hypot(dx, dy); D = Math.min(D, l1 + l2 - 0.01);
    const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), off = Math.acos(c) * bend;
    return [hip[0] + Math.cos(a - off) * l1, hip[1] + Math.sin(a - off) * l1];
  }
  const KIND = {
    pip:   { head: 15, spine: 24, thigh: 18, shin: 18, upper: 14, fore: 13, neck: 2 },
    mochi: { head: 0, spine: 40, thigh: 11, shin: 10, upper: 11, fore: 10, neck: 0, bean: [19, 23] },
    bun:   { head: 15.5, spine: 19, thigh: 14, shin: 14, upper: 12, fore: 11, neck: 1, ears: [22, 5.8], body: [10, 12.5] },
    scout: { head: 14, spine: 23, thigh: 18, shin: 18, upper: 14, fore: 13, neck: 2, beanie: true, scarf: true },
    poppy: { head: 12.5, spine: 29, thigh: 17, shin: 17, upper: 15.5, fore: 14.5, neck: 2, dress: 13, curl: true, noBlush: true, w: 1.3 },
  };
  // lag: pose of a moment earlier, for ears and scarf ends (overlapping action). pose.reach (default 1) lengthens the
  // arms for a hand target out of normal reach (mostly the forearm), so a held thing can be lifted overhead.
  function drawFriend(S, kind, pose, root, U, facing, lagPose, o = {}) {
    const K = KIND[kind], f = facing, start = S.list.length, outlines = [];
    // poses are written for legs 42 units long; scale heights to this friend's legs
    const ls = (K.thigh + K.shin) / 42; pose = Object.assign({}, pose, { pelvis: [pose.pelvis[0], pose.pelvis[1] * ls], footL: [pose.footL[0], pose.footL[1] * ls], footR: [pose.footR[0], pose.footR[1] * ls] });
    if (lagPose) lagPose = Object.assign({}, lagPose, { pelvis: [lagPose.pelvis[0], lagPose.pelvis[1] * ls] });
    const sq = pose.sq, sx = 1 / Math.sqrt(sq);
    const P = (x, y) => [root[0] + x * U * sx * (f < 0 ? -1 : 1), root[1] + y * U * sq]; // facing flips x
    const pel = pose.pelvis, L = pose.lean * D2R;
    const neck = [pel[0] + Math.sin(L) * K.spine, pel[1] - Math.cos(L) * K.spine];
    const hl = [pel[0] - 3, pel[1]], hr = [pel[0] + 3, pel[1]];
    // legs (IK)
    const legL = [hl, ik2(hl, pose.footL, K.thigh, K.shin, pose.kneeL), pose.footL];
    const legR = [hr, ik2(hr, pose.footR, K.thigh, K.shin, pose.kneeR), pose.footR];
    const W = (o.w || 5.2) * (K.w || 1);
    // limbs drawn as lines; the slight joint stays (a doodler's knee), smoothed by catmull
    for (const leg of [legL, legR]) { S.add(leg.map((q) => P(q[0], q[1])), W, { press: 0.95 });
      const ft = leg[2]; S.add([P(ft[0], ft[1]), P(ft[0] + 3.2, ft[1] + 0.2)], W * 0.95, { taper: 0 }); }
    // arms
    const sh = [neck[0] - Math.sin(L) * 6, neck[1] + Math.cos(L) * 6];
    const shMid = sh;
    const arm = (side, spec0) => {
      let el, hd, spec = spec0, sh0 = shMid;
      // friends with a round body: the arm starts at the side of the body, not inside it
      if (K.body) { const bc = [lerp(pel[0], neck[0], 0.45), lerp(pel[1], neck[1], 0.45)]; sh0 = [bc[0] + side * K.body[0] * 0.8, bc[1] - K.body[1] * 0.45]; }
      const sh = sh0;
      if (spec.length === 2 && spec[0] > 200) { // hand target [x+1000, y]
        const tgt = holdTarget(K, spec), [u1, f1] = reachArm(K, pose.reach); el = ik2(sh, tgt, u1, f1, side * (pose.elbow || 1)); hd = tgt;
      } else {
        const a = (spec[0] * D2R) * side + L, e = (spec[0] + spec[1]) * D2R * side + L;
        el = [sh[0] + Math.sin(a) * K.upper, sh[1] + Math.cos(a) * K.upper];
        hd = [el[0] + Math.sin(e) * K.fore, el[1] + Math.cos(e) * K.fore];
      }
      return [sh, el, hd];
    };
    const aL = arm(-1, pose.armL), aR = arm(1, pose.armR);
    // body
    let headC;
    if (K.bean) {
      const [bw, bh] = K.bean; const c = [lerp(pel[0], neck[0], 0.55), lerp(pel[1], neck[1], 0.55) - 4];
      const pts = loopPts(0, 0, bw, bh, hash("bean", kind), 0.22, L).map(([x, y]) => [c[0] + x * (1 + (1 - sq) * 0.5), c[1] + y]);
      // bean: a little narrower at the top
      S.add(pts.map(([x, y]) => P(x + (y < c[1] ? (x - c[0]) * -0.08 : 0), y)), W, { taper: 0 });
      headC = [c[0] + Math.sin(L) * 6, c[1] - bh * 0.42]; outlines.push({ c, rx: bw, ry: bh });
      aL[0] = [c[0] - bw * 0.92, c[1] + 2]; aR[0] = [c[0] + bw * 0.92, c[1] + 2];
      legL[0] = [c[0] - 6, c[1] + bh * 0.95]; legR[0] = [c[0] + 6, c[1] + bh * 0.95];
      // redo legs from the bean's bottom
      S.list.splice(start, 4);
      for (const leg of [legL, legR]) { const k = ik2(leg[0], leg[2], K.thigh, K.shin, leg === legL ? pose.kneeL : pose.kneeR); S.add([P(...leg[0]), P(...k), P(...leg[2])], W, {}); S.add([P(...leg[2]), P(leg[2][0] + 3, leg[2][1] + 0.2)], W, { taper: 0 }); }
      // re-aim arms from the bean's sides
      for (const [a, side, spec] of [[aL, -1, pose.armL], [aR, 1, pose.armR]]) {
        if (spec[0] > 200) { const tgt = holdTarget(K, spec), [u1, f1] = reachArm(K, pose.reach); a[1] = ik2(a[0], tgt, u1, f1, side * (pose.elbow || 1)); a[2] = tgt; continue; }
        const ang = spec[0] * D2R * side + L, e = (spec[0] + spec[1]) * D2R * side + L;
        a[1] = [a[0][0] + Math.sin(ang) * K.upper, a[0][1] + Math.cos(ang) * K.upper]; a[2] = [a[1][0] + Math.sin(e) * K.fore, a[1][1] + Math.cos(e) * K.fore]; }
    } else {
      // spine: one slightly curved line
      const mid = [lerp(pel[0], neck[0], 0.5) + Math.cos(L) * 1.5, lerp(pel[1], neck[1], 0.5)];
      // dress: a triangle from the neck to a hem level with the hips, where the legs start
      const dr = K.dress && (() => { const ax = Math.cos(L), ay = Math.sin(L), d = K.dress, top = [neck[0] - Math.sin(L) * 1, neck[1] + Math.cos(L) * 1];
        return { top, l: [pel[0] - ax * d, pel[1] - ay * d], r: [pel[0] + ax * d, pel[1] + ay * d] }; })();
      if (K.body) S.add(loopPts(lerp(pel[0], neck[0], 0.45), lerp(pel[1], neck[1], 0.45), K.body[0], K.body[1], hash("bd", kind), 0.2, L).map(([x, y]) => P(x, y)), W, { taper: 0 });
      else if (dr) { const bow = (a, b, k) => [lerp(a[0], b[0], 0.5) + (b[1] - a[1]) * k, lerp(a[1], b[1], 0.5) - (b[0] - a[0]) * k];
        S.add([P(...dr.top), P(...bow(dr.top, dr.l, 0.04)), P(...dr.l), P(...bow(dr.l, dr.r, 0.05)), P(...dr.r), P(...bow(dr.r, dr.top, 0.04)), P(...dr.top)], W, { taper: 0 }); }
      else S.add([P(...pel), P(...mid), P(...neck)], W);
      const T = (pose.tilt + pose.lean * 0.6) * D2R;
      headC = [neck[0] + Math.sin(T) * (K.head + K.neck), neck[1] - Math.cos(T) * (K.head + K.neck)];
      outlines.push({ c: headC, rx: K.head, ry: K.head * 1.02 });
      if (K.body) outlines.push({ c: [lerp(pel[0], neck[0], 0.45), lerp(pel[1], neck[1], 0.45)], rx: K.body[0], ry: K.body[1] });
      else if (dr) outlines.push({ tri: [dr.top, dr.l, dr.r] });
      else outlines.push({ seg: [pel, neck] });
      S.add(loopPts(0, 0, K.head, K.head * 1.02, hash("head", kind), 0.3, T).map(([x, y]) => P(headC[0] + x, headC[1] + y)), W, { taper: 0 });
    }
    if (!o.noArms) { S.add(aL.map((q) => P(...q)), W * 0.95); S.add(aR.map((q) => P(...q)), W * 0.95); }
    // face
    const T = (pose.tilt + pose.lean * 0.6) * D2R, look = pose.look * 3.2;
    const fc = (x, y) => { const xx = x + look, yy = y; return P(headC[0] + xx * Math.cos(T) - yy * Math.sin(T), headC[1] + xx * Math.sin(T) + yy * Math.cos(T)); };
    const eye = (x) => {
      if (pose.face === "sleep") S.add([fc(x - 2.2, 0.5), fc(x, 1.6), fc(x + 2.2, 0.5)], W * 0.8, { taper: 0 });
      else if (pose.face === "squint") S.add([fc(x - 2, 1), fc(x, -0.6), fc(x + 2, 1)], W * 0.8, { taper: 0 });
      else S.add(loopPts(0, 0, 0.9, 1.25, hash("eye", x), 0.5).map(([a, b2]) => fc(x + a, b2 - 0.5)), W * 1.15, { taper: 0, fill: true, boil: 0.4 });
    };
    eye(-4.6); eye(4.6);
    if (pose.face === "oh") S.add(loopPts(0, 0, 1.4, 1.8, 3, 0.3).map(([a, b2]) => fc(a, 5 + b2)), W * 0.75, { taper: 0, boil: 0.5 });
    else if (pose.face === "sleep") S.add([fc(-1.2, 5.2), fc(0, 5.6), fc(1.2, 5.2)], W * 0.7, { taper: 0, boil: 0.4 });
    else if (pose.face === "grin") S.add([fc(-3.4, 3.6), fc(-1, 6.6), fc(1.6, 6.6), fc(3.6, 3.6)], W * 0.8, { taper: 0, boil: 0.5 });
    else S.add([fc(-2.6, 4.2), fc(0, 6), fc(2.6, 4.2)], W * 0.8, { taper: 0, boil: 0.5 });
    if (K.curl) S.add([fc(-1.5 - look, -K.head + 0.4), fc(-3.2 - look, -K.head - 3.2), fc(-0.6 - look, -K.head - 5.6), fc(1.8 - look, -K.head - 3.4), fc(-0.2 - look, -K.head - 2)], W * 0.9, { taper: 0 });
    if (o.blush !== false && !K.noBlush) for (const bx of [-8.6, 8.6]) S.add(loopPts(0, 0, 1.9, 1.1, hash("bl", bx), 0.6).map(([a, c2]) => fc(bx + a, 3.6 + c2)), W * 0.9, { ink: "accent", taper: 0, boil: 0.4, fill: true });
    // ears (bun) with follow-through: they trail the head's motion
    const lagT = lagPose ? (lagPose.tilt + lagPose.lean * 0.6) * D2R : T;
    const dv = lagPose ? (pose.pelvis[1] - lagPose.pelvis[1]) : 0; // + when moving down: ears lift
    if (K.ears) for (const s of [-1, 1]) {
      const swing = (T - lagT) * -1.6 + s * 0.22 + clamp(dv * 0.05, -0.5, 0.5) * -s;
      const base = [s * 6, -K.head * 0.8]; const ang = swing - s * 0.12;
      const tip = [base[0] + Math.sin(ang) * K.ears[0], base[1] - Math.cos(ang) * K.ears[0]];
      const mid = [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2];
      const ear = loopPts(0, 0, K.ears[1], K.ears[0] / 2, hash("ear", s), 0.18, ang).map(([x, y]) => fc(mid[0] - look + x, mid[1] + y));
      S.add(ear, W, { taper: 0 });
    }
    if (K.beanie) { const hb = [[-K.head - 1, -3], [-K.head * 0.7, -K.head * 1.05], [0, -K.head * 1.32], [K.head * 0.7, -K.head * 1.05], [K.head + 1, -3]];
      S.add(hb.map(([x, y]) => fc(x - look, y)), W); S.add([fc(-K.head - 1.5 - look, -3), fc(-look, -1.5), fc(K.head + 1.5 - look, -3)], W * 0.9);
      const pom = [0, -K.head * 1.32 - 3.5]; S.add(loopPts(0, 0, 3, 3, 91, 0.4).map(([x, y]) => fc(pom[0] - look + x, pom[1] + y)), W * 0.9, { taper: 0, ink: "accent" }); }
    if (K.scarf) { const n0 = [neck[0], neck[1] + 1];
      S.add([P(n0[0] - 6, n0[1] - 1), P(n0[0], n0[1] + 2), P(n0[0] + 6, n0[1] - 1)], W * 1.6, { ink: "accent", taper: 0 });
      const vx = lagPose ? (pose.pelvis[0] - lagPose.pelvis[0]) : 0; const fl = clamp(-vx * 0.25 - dv * 0.1, -1.2, 1.2);
      const t0 = [n0[0] - 4, n0[1]]; const t1 = [t0[0] - 6 + fl * 6, t0[1] + 6 - Math.abs(fl) * 4]; const t2 = [t1[0] - 4 + fl * 8, t1[1] + 7 - Math.abs(fl) * 5];
      S.add([P(...t0), P(...t1), P(...t2)], W * 1.25, { ink: "accent" }); }
    if (o.extra) o.extra(P, { headC, aL, aR, neck, pel, legL, legR });
    if (o.check !== false && E.film && E.film.rigCheck !== false) {
      const limbs = []; if (!o.noArms) limbs.push(["left arm", aL], ["right arm", aR]); if (!K.bean) limbs.push(["left leg", legL], ["right leg", legR]);
      for (const [name, L3] of limbs) { const issue = limbIssue(L3, outlines, name.includes("leg")); if (issue) E.issues.push({ t: +(E.curT ?? 0).toFixed(3), b: +(E.curB ?? 0).toFixed(2), friend: kind, limb: name, issue }); }
    }
    return { shL: P(...aL[0]), shR: P(...aR[0]), elL: P(...aL[1]), elR: P(...aR[1]), headC: P(...headC), handL: P(...aL[2]), handR: P(...aR[2]), feet: [P(...pose.footL), P(...pose.footR)], P,
      // the limbs and body outlines in pixels, for checks against the world around the friend
      limbs: { armL: aL.map((q) => P(...q)), armR: aR.map((q) => P(...q)), legL: legL.map((q) => P(...q)), legR: legR.map((q) => P(...q)) },
      head: { c: P(...headC), r: K.head * U }, spine: [P(...pose.pelvis), P(...neck)] };
  }

  // ================= props =================
  const PROPS = {
    note(S, x, y, s, rot = 0, double = false) {
      const c = Math.cos(rot), sn = Math.sin(rot), T = ([a, b]) => [x + (a * c - b * sn) * s, y + (a * sn + b * c) * s];
      S.add(loopPts(0, 0, 1.25, 0.9, hash("nh", x | 0), 0.4, -0.45).map(T), 3.4, { fill: true, taper: 0 });
      S.add([[1.1, -0.3], [1.2, -2.6], [1.25, -4.4]].map(T), 3.6, {});
      if (double) { S.add(loopPts(0, 0, 1.25, 0.9, 5, 0.4, -0.45).map(([a, b]) => T([a + 3.4, b + 0.5])), 3.4, { fill: true, taper: 0 }); S.add([[4.5, 0.2], [4.6, -3.9]].map(T), 3.6, {}); S.add([[1.25, -4.4], [3, -4.2], [4.6, -3.9]].map(T), 4.6, { taper: 0 }); }
      else S.add([[1.25, -4.4], [2.3, -3.6], [2.9, -2.4], [2.5, -1.6]].map(T), 3.6, {});
    },
    heart(S, x, y, s, ink = "accent") { const P = []; for (let i = 0; i <= 40; i++) { const t = (i / 40) * TAU + 0.2; P.push([x + s * 16 * Math.sin(t) ** 3 / 16, y - s * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) / 16]); } S.add(P, 4.2, { ink, taper: 0 }); },
    star(S, x, y, s, rot = 0, ink = "ink") { const P = []; for (let i = 0; i <= 5.15; i += 0.5) { const a = rot - Math.PI / 2 + (i * TAU * 2) / 5 / 2 * 2; const k = Math.round(i * 2) % 2 === 0 ? 1 : 0.42; P.push([x + Math.cos(-Math.PI / 2 + rot + (i * TAU) / 5) * s * k, y + Math.sin(-Math.PI / 2 + rot + (i * TAU) / 5) * s * k]); } S.add(P, 4, { ink, smooth: false, taper: 0 }); },
    sparkle(S, x, y, s, ink = "ink") { S.add([[x - s, y], [x + s, y]], 3.4, { ink }); S.add([[x, y - s], [x, y + s]], 3.4, { ink }); },
    zzz(S, x, y, s) { S.add([[x, y], [x + s, y], [x, y + s], [x + s, y + s]], 4, { smooth: false }); },
    cloud(S, x, y, w, h) { const P = []; const n = 7; for (let i = 0; i <= n * 10 + 3; i++) { const t = i / (n * 10), a = t * TAU; const bump = Math.abs(Math.sin(t * n * Math.PI)) ** 0.6; P.push([x + Math.cos(a) * (w + bump * w * 0.16), y + Math.sin(a) * (h + bump * h * 0.24)]); } S.add(P, 4.2, { taper: 0 }); },
    steam(S, x, y, h, ph, press = 1) { const P = []; for (let i = 0; i <= 14; i++) { const t = i / 14; P.push([x + Math.sin(t * 5 + ph) * h * 0.16 * (0.4 + t), y - t * h]); } S.add(P, 3.2, { press }); },
    // a ribbon of five staff lines drifting off to one side, its notes popping on one per beat
    staff(S, x, y, len, U, dir, t, show = 4) {
      const gap = 3.6 * U, wave = (i) => Math.sin(i * 3.4 + t * 1.6) * 6 * U - i * 22 * U, at = (i, k) => [x + dir * i * len, y + wave(i) + (k - 2) * gap * (1 - i * 0.18)];
      for (let k = 0; k < 5; k++) { const P = []; for (let i = 0; i <= 24; i++) P.push(at(i / 24, k)); S.add(P, 3.2, { taper: 0.5, press: 0.9 }); }
      const spots = [[0.22, 3.5], [0.42, 1.5], [0.62, 3], [0.82, 1]];
      spots.forEach(([i, k], n) => { if (n >= show) return; const pop = n === show - 1 ? clamp((t % 1) / 0.25) : 1; if (pop <= 0) return;
        const [nx, ny] = at(i, k); this.note(S, nx, ny - gap * 0.3, U * 2.3 * (0.6 + 0.4 * EASE.snap(pop)), -0.18, n === 2); });
    },
    drop(S, x, y, s) { S.add([[x, y - s], [x - s * 0.55, y + s * 0.2], [x, y + s * 0.62], [x + s * 0.55, y + s * 0.2], [x, y - s]], 3.6, { taper: 0 }); },
  };

  // A line held in a hand (kite string, fishing line): a small closed fist, a gap, a thinner line in the
  // accent tone, and a start direction kept at least 40 degrees off the forearm so the two never merge.
  function holdLine(S, elbow, hand, end, U, { sag = 8, w = 1.8 } = {}) {
    const fx = hand[0] - elbow[0], fy = hand[1] - elbow[1], fl = Math.hypot(fx, fy) || 1, f = [fx / fl, fy / fl];
    let sx = end[0] - hand[0], sy = end[1] - hand[1]; const sl = Math.hypot(sx, sy) || 1; let sd = [sx / sl, sy / sl];
    const ang = Math.acos(clamp(f[0] * sd[0] + f[1] * sd[1], -1, 1)), MIN = 40 * D2R;
    if (ang < MIN) { const side = f[0] * sd[1] - f[1] * sd[0] >= 0 ? 1 : -1, a = Math.atan2(f[1], f[0]) + side * MIN; sd = [Math.cos(a), Math.sin(a)]; }
    S.add(loopPts(0, 0, 2.3 * U, 2.0 * U, hash("fist", hand[0] | 0), 0.5).map(([a, c]) => [hand[0] + f[0] * 1.2 * U + a, hand[1] + f[1] * 1.2 * U + c]), 4.2, { taper: 0, fill: true, boil: 0.5 });
    const s0 = [hand[0] + f[0] * 1.2 * U + sd[0] * 3.6 * U, hand[1] + f[1] * 1.2 * U + sd[1] * 3.6 * U];
    const c1 = [s0[0] + sd[0] * Math.min(sl * 0.3, 30 * U), s0[1] + sd[1] * Math.min(sl * 0.3, 30 * U)];
    const mid = [lerp(c1[0], end[0], 0.5), lerp(c1[1], end[1], 0.5) + sag * U];
    S.add([s0, c1, mid, end], w, { ink: "accent", taper: 0, press: 0.85 });
  }

  // ================= templates (moods) =================
  // Each template gives the friend's steady motion, written in beats since it landed (t), and its
  // props. Story scenes add an entrance (it drops, floats or plops in, landing on a downbeat) and an
  // exit (it jumps or is blown out of the frame) around the steady part. Loops use the steady part only.
  const DANCE_KEYS = [
    { b: 0, pose: { pelvis: [0, -40], footL: [-7, 0], footR: [7, 0], armL: [86, 4], armR: [86, 4], face: "smile" }, ease: "snap" },
    { b: 0.7, pose: { pelvis: [0, -36], sq: 0.92, footL: [-8, 0], footR: [8, 0], armL: [74, 26], armR: [74, 26] }, ease: "smooth" },
    { b: 1, pose: { pelvis: [-2, -41], lean: -8, tilt: -8, footL: [-7, 0], footR: [6, -13], kneeR: -1, armL: [90, 22], armR: [82, -26], face: "grin" }, ease: "snap" },
    { b: 1.7, pose: { pelvis: [0, -37], sq: 0.93, footL: [-8, 0], footR: [8, 0], armL: [74, 26], armR: [74, 26] }, ease: "smooth" },
    { b: 2, pose: { pelvis: [2, -41], lean: 8, tilt: 10, footL: [-6, -13], footR: [7, 0], kneeL: 1, armL: [82, -26], armR: [90, 22], face: "grin" }, ease: "snap" },
    { b: 2.7, pose: { pelvis: [0, -35], sq: 0.9, footL: [-8, 0], footR: [8, 0], armL: [70, 28], armR: [70, 28] }, ease: "smooth" },
    { b: 3, pose: { pelvis: [0, -52], sq: 1.06, footL: [-9, -11], footR: [9, -11], kneeL: -1, kneeR: 1, armL: [104, 26], armR: [104, 26], face: "oh" }, ease: "snap" },
    { b: 3.55, pose: { pelvis: [0, -38], sq: 0.94, footL: [-8, 0], footR: [8, 0], armL: [96, 18], armR: [96, 18], face: "smile" }, ease: "in" },
  ];
  const FALL = { pelvis: [0, -40], footL: [-6, -6], footR: [7, -8], kneeL: -1, kneeR: 1, armL: [112, 20], armR: [112, 20], face: "oh" };
  const CROUCH = { pelvis: [0, -31], sq: 0.88, footL: [-8, 0], footR: [8, 0], armL: [96, 22], armR: [96, 22], face: "grin" };
  const JUMP = { pelvis: [0, -42], sq: 1.06, footL: [-6, -9], footR: [7, -9], armL: [118, 15], armR: [118, 15], face: "grin" };
  const SIT = (sw, tilt = 6) => ({ pelvis: [0, -1], lean: -4, tilt, footL: [4 + sw * 7, 30 - Math.abs(sw) * 2], footR: [10 - sw * 7, 29 - Math.abs(sw) * 2], kneeL: 1, kneeR: 1, armL: [70, 26], armR: [70, 26], face: "smile", look: 0.2 });
  const air = (pose) => -Math.min(0, Math.min(pose.footL[1], pose.footR[1]));
  const waveArm = (t) => { const bi = Math.floor(t), bf = t - bi; return bi % 2 === 0 ? EASE.snap(clamp(bf / 0.35)) : 1 - EASE.snap(clamp(bf / 0.35)); };

  const TPL = {
    dance: { needs: "ledge", cycle: 4, size: 1,
      steady(c, t) { const pose = track(DANCE_KEYS, 4, t); return { pose, lag: track(DANCE_KEYS, 4, t - 0.12), root: [c.x, c.gy], air: air(pose) }; },
      props(c, t, rig, S) { if (t < 0) return; const { U, x, gy } = c;
        if (c.s.notes === "staff") { const want = c.s.facing || 1, dir = (want > 0 ? x + 116 * U < c.W : x - 116 * U < 0) ? want : -want, beat = ((Math.floor(t) % 4) + 4) % 4;
          PROPS.staff(S, x + dir * 40 * U, gy - 46 * U, 80 * U, U, dir, t, c.loop || t >= 4 ? beat + 1 : Math.min(4, Math.floor(t) + 1)); return; }
        for (let i = 0; i < 4; i++) { const age = ((t - i) % 4 + 4) % 4; if (age > 3.2 || (!c.loop && t < i)) continue;
          const side = i % 2 ? 1 : -1; PROPS.note(S, x + side * (22 + age * 9) * U + Math.sin(age * 2 + i) * 4 * U, gy - (62 + age * 26) * U, U * (2.2 - age * 0.15), Math.sin(age * 1.7 + i) * 0.25, i % 3 === 1); }
        const p = ((t % 4) + 4) % 4; if (p > 3 && p < 3.6) { PROPS.sparkle(S, x - 18 * U, gy - 88 * U, 3.5 * U); PROPS.sparkle(S, x + 20 * U, gy - 80 * U, 2.6 * U, "accent"); } } },

    kite: { needs: "ledge", cycle: 4, size: 0.95,
      kitePos(c, t, lift = 0, u = 0) { const k = c.s.kite || [0.3, 0.16], sway = Math.sin((t * Math.PI) / 2);
        return [c.x + k[0] * c.W + sway * 14 * c.U + lift * 0.1 * c.W, k[1] * c.H + Math.cos((t * Math.PI) / 2) * 10 * c.U - lift * (c.gy + 0.35 * c.H) - u * 0.05 * c.H]; },
      steady(c, t) { const p = ((t % 4) + 4) % 4, hop = p < 1 ? Math.sin(p * Math.PI) : 0, pre = p > 3.6 ? (p - 3.6) / 0.4 : 0, wave = waveArm(t);
        const pose = Object.assign({}, BASE, { pelvis: [0, -40 - hop * 10 + pre * 6], sq: 1 - pre * 0.1 + hop * 0.05, footL: [-6, -hop * 12], footR: [7, -hop * 12],
          armL: [lerp(82, 112, wave), lerp(-28, 24, wave)], armR: [1000 + 27 - hop * 4, -40 + hop * 7], lean: 6, tilt: -14 + wave * 4, face: hop > 0.3 ? "grin" : "smile", look: 0.6 });
        return { pose, lag: Object.assign({}, pose, { tilt: pose.tilt - Math.sin((t * Math.PI) / 2) * 8 }), root: [c.x, c.gy], air: hop * 12 }; },
      enter(c, u, t) { const k = Math.sin(t * Math.PI * 2);
        const pose = Object.assign({}, BASE, { pelvis: [0, -40], footL: [-5 + k * 3, -6], footR: [6 - k * 3, -4], armL: [86 + k * 10, 18], armR: [1000 + 27, -62], tilt: -6, face: "oh", look: 0.2 });
        return { pose, lag: Object.assign({}, pose, { pelvis: [0, -46] }), root: [c.x + (1 - u) * 0.12 * c.W, lerp(-0.12 * c.H, c.gy, EASE.out(u))], air: 60 }; },
      exit(c, u, t) { const crouch = u < 0.25 ? Math.sin((u / 0.25) * Math.PI) : 0, rise = EASE.in(clamp((u - 0.25) / 0.75)), sway = Math.sin((t * Math.PI) / 2), k = Math.sin(t * Math.PI * 2);
        const pose = u < 0.25 ? Object.assign({}, BASE, { pelvis: [0, -40 + crouch * 6], sq: 1 - crouch * 0.1, armL: [100, 25], armR: [1000 + 27, -44], lean: 6 - crouch * 4, tilt: -14, face: "grin", look: 0.6 })
          : Object.assign({}, BASE, { pelvis: [0, -40], footL: [-5 + k * 4, -8], footR: [6 - k * 4, -5], armL: [86 + k * 10, 18], armR: [1000 + 27, -64], lean: sway * 6, tilt: -8, face: "oh", look: 0.4 });
        const lift = rise * (c.gy + 0.35 * c.H);
        return { pose, lag: Object.assign({}, pose, { pelvis: [0, pose.pelvis[1] + (u > 0.25 ? 6 : 0)], tilt: pose.tilt - sway * 8 }), root: [c.x + rise * 0.18 * c.W, c.gy - lift], air: lift / c.U, gust: u, lift: rise }; },
      props(c, t, rig, S, ph) { const { U } = c; const lift = ph.lift || 0, u = ph.gust || 0;
        let kx, ky; if (ph.phase === "enter") { kx = rig.root[0] + 0.2 * c.W; ky = rig.root[1] - 0.22 * c.H; } else [kx, ky] = this.kitePos(c, t, lift, u);
        const bot = kiteAt(S, kx, ky, 15 * U, Math.sin((t * Math.PI) / 2) * 0.18 - 0.25 - u * 0.2, t, U);
        holdLine(S, rig.elR, rig.handR, bot, U, { sag: 12 * (1 - u) });
        if (ph.phase === "steady") { const p = ((t % 4) + 4) % 4; if (p < 1 && Math.sin(p * Math.PI) > 0.2) { PROPS.sparkle(S, rig.root[0] - 16 * U, rig.root[1] - 70 * U, 3 * U); PROPS.sparkle(S, rig.root[0] + 14 * U, rig.root[1] - 96 * U, 2.2 * U, "accent"); } }
        if (u > 0 && u < 1) for (let i = 0; i < 3; i++) { const w0 = clamp((u - 0.05 - i * 0.12) / 0.5); if (w0 <= 0 || w0 >= 1) continue;
          const yy = rig.root[1] + (-20 + i * 22) * U, xs = -0.3 * c.W + w0 * 1.5 * c.W, P = []; for (let k = 0; k <= 10; k++) P.push([xs + k * 9 * U, yy + Math.sin(k * 0.7 + i) * 3 * U]); P.push([xs + 96 * U, yy - 6 * U], [xs + 90 * U, yy - 12 * U]); S.add(P, 2.6, { press: 0.8 }); } } },

    fish: { needs: "horizon", cycle: 8, size: 0.85, seated: true,
      steady(c, t) { const p = ((t % 8) + 8) % 8, bob = Math.sin(p * Math.PI) * 0.5, tug = p >= 4 && p < 5 ? EASE.snap(clamp((p - 4) / 0.6)) : 0, reel = p >= 5 && p < 7 ? (p - 5) / 2 : p >= 7 ? 1 : 0, sw = Math.sin(p * Math.PI) * 10;
        const pose = Object.assign({}, BASE, { pelvis: [0, -1], lean: -6 - tug * 14 - reel * 4, tilt: -4 + bob * 4 - tug * 6, footL: [10 + sw * 0.6, 26], footR: [15 - sw * 0.6, 24], kneeL: 1, kneeR: 1, armL: [64, 30], armR: [1000 + 24, -26 + tug * -4], face: tug > 0.2 ? "oh" : reel >= 1 ? "grin" : "smile", look: 0.5 });
        return { pose, root: [c.x, c.gy], air: 0, bob, tug, reel }; },
      props(c, t, rig, S, ph) { if (ph.phase === "enter") return; const { U, gy } = c, p = ((t % 8) + 8) % 8, bob = rig.m.bob ?? 0, tug = rig.m.tug ?? 0, reel = ph.phase === "exit" ? 0 : rig.m.reel ?? 0;
        const hand = rig.handR, tipA = -0.95 - tug * 0.35 + bob * 0.04, rl = 46 * U, base = [hand[0] + 3 * U, hand[1] - 1 * U], tip = [base[0] + Math.cos(tipA) * rl, base[1] + Math.sin(tipA) * rl];
        S.add(loopPts(0, 0, 2.3 * U, 2.0 * U, 51, 0.5).map(([a, q]) => [hand[0] + a, hand[1] + q]), 4.2, { taper: 0, fill: true, boil: 0.5 });
        S.add([base, [lerp(base[0], tip[0], 0.5), lerp(base[1], tip[1], 0.5) + 2 * U * (1 + tug * 2)], tip], 4.2, {});
        if (ph.phase === "exit") return; // the rod leaves with the friend, reeled in
        const water = [tip[0] + 6 * U, gy + 40 * U + bob * 3 * U];
        const end = reel > 0 ? [lerp(water[0], tip[0] + 2 * U, EASE.out(reel)), lerp(water[1], tip[1] + 22 * U, EASE.out(reel))] : [water[0], water[1] - tug * 6 * U];
        S.add([tip, [lerp(tip[0], end[0], 0.5) + (reel > 0 ? 0.6 : 1.8) * U, lerp(tip[1], end[1], 0.5)], end], 1.8, { taper: 0, ink: "accent", press: 0.85 });
        if (reel > 0) { PROPS.star(S, end[0], end[1] + 6 * U, 6 * U, Math.sin(t * 2) * 0.2, "accent"); if (reel >= 1) { PROPS.sparkle(S, end[0] - 10 * U, end[1], 2.4 * U); PROPS.sparkle(S, end[0] + 11 * U, end[1] + 10 * U, 1.8 * U); } }
        else { S.add(loopPts(0, 0, 1.6 * U, 1.6 * U, 4, 0.4).map(([a, q]) => [end[0] + a, end[1] + q]), 3, { taper: 0, ink: "accent" }); const rp = p % 1; if (tug === 0) S.add([[end[0] - (5 + rp * 8) * U, end[1] + 2 * U], [end[0], end[1] + (2.6 + rp) * U], [end[0] + (5 + rp * 8) * U, end[1] + 2 * U]], 2.6, { taper: 0 }); } } },

    daydream: { needs: "ledge", cycle: 4, size: 0.85, seated: true,
      steady(c, t) { const sw = Math.sin(t * Math.PI), pose = Object.assign({}, BASE, SIT(sw, 12 + Math.sin((t * Math.PI) / 2) * 4), { armL: [64, 34], armR: [64, 34] });
        return { pose, root: [c.x, c.gy], air: 0 }; },
      props(c, t, rig, S, ph) { if (ph.phase !== "steady") return; const { U } = c, f = rig.facing, hx = rig.headC[0], hy = rig.headC[1];
        const pop = c.loop ? 1 : EASE.snap(clamp(t / 0.6)), cx = hx + f * 34 * U, cy = hy - 34 * U;
        S.add(loopPts(0, 0, 2.2 * U, 2.2 * U, 1).map(([a, q]) => [hx + f * 16 * U + a, hy - 14 * U + q]), 3.2, { taper: 0 });
        S.add(loopPts(0, 0, 3.6 * U, 3.4 * U, 2).map(([a, q]) => [hx + f * 23 * U + a, hy - 22 * U + q]), 3.4, { taper: 0 });
        PROPS.cloud(S, cx, cy, 24 * U * pop, 15 * U * pop);
        if (pop > 0.8) { const beat = 1 + 0.14 * Math.max(0, Math.cos((t % 1) * TAU)); if ((c.s.dream || "heart") === "heart") PROPS.heart(S, cx, cy + 1 * U, 7 * U * beat); else PROPS.star(S, cx, cy, 8 * U * beat, 0, "accent"); } } },

    bath: { needs: "cup", cycle: 4, size: 1.2, seated: true,
      steady(c, t) { const sleepy = c.sleepAt != null ? clamp((t - c.sleepAt) / 1.5) : 0, br = 0.5 - 0.5 * Math.cos((((t % 2) + 2) % 2 / 2) * TAU), bob = !c.loop && t < 2 ? Math.exp(-t * 1.6) * Math.cos(t * Math.PI * 2) : 0;
        const pose = Object.assign({}, BASE, { pelvis: [0, 14], tilt: 6 + sleepy * 14 + br * 3 * sleepy, sq: 1 + br * 0.03, footL: [-6, 40], footR: [6, 40], face: sleepy > 0.5 ? "sleep" : "smile", look: -0.1 });
        return { pose, root: [c.wl[0], c.wl[1] + bob * 10 * c.U], air: 0, noArms: true, sleepy }; },
      enter(c, u) { return { pose: Object.assign({}, BASE, FALL), root: [c.wl[0], lerp(-0.15 * c.H, c.wl[1], EASE.in(u))], air: 60 }; },
      props(c, t, rig, S, ph) { const { U } = c, { c: cc, rx, ry } = c.cup;
        if (ph.phase === "steady") {
          const root = rig.root, lipY = cc[1] + ry * 0.98;
          for (const [s, sh] of [[-1, rig.shL], [1, rig.shR]]) { const hand = [root[0] + s * 24 * U, lipY + 1.5 * U], elbow = [root[0] + s * 36 * U, root[1] + 5 * U];
            S.add([sh, elbow, hand], 5.0, {}); S.add(loopPts(0, 0, 2.6 * U, 2.2 * U, 77 + s, 0.4).map(([a, q]) => [hand[0] + a, hand[1] + 1.5 * U + q]), 4.4, { taper: 0 }); }
          const ring = (r, k, press) => { const P = []; for (let i = 0; i <= 20; i++) { const a = Math.PI * (0.02 + 0.96 * i / 20); P.push([root[0] + Math.cos(a) * r, root[1] + Math.sin(a) * r * (ry / rx) + 2]); } S.add(P, 2.6 * k, { press }); };
          ring(16 * U, 1, 1); const age = ((t % 1) + 1) % 1; if (age < 0.85) ring((19 + age * 18) * U, 1 - age, 1 - age * 0.7);
          if (!c.loop && t > 0 && t < 1.2) for (let i = 0; i < 6; i++) { const a = -Math.PI * (0.15 + 0.7 * i / 5), v = (26 + (i % 3) * 8) * U; PROPS.drop(S, root[0] + Math.cos(a) * v * t * 1.3, root[1] + Math.sin(a) * v * t * 2.2 + 90 * U * t * t, 2.4 * U * (1 - t * 0.5)); }
          if (rig.m.sleepy > 0.3) for (let i = 0; i < 2; i++) { const age2 = (((t - c.sleepAt) / 2 - i * 0.5) % 1.5 + 1.5) % 1.5; if (t - c.sleepAt < i) continue; PROPS.zzz(S, root[0] + (16 + age2 * 14) * U, root[1] - (60 + age2 * 34) * U, U * (5 + age2 * 3)); }
        }
        for (const [dx, phs] of [[-0.5, 0], [0.55, 2.2]]) PROPS.steam(S, cc[0] + dx * rx, cc[1] - ry * 1.05 - 6 * U, 30 * U, t * 0.9 + phs, 0.6); } },
  };

  const kiteAt = (S, kx, ky, ks, rot, b, U) => {
    const R = ([a, c]) => [kx + a * Math.cos(rot) - c * Math.sin(rot), ky + a * Math.sin(rot) + c * Math.cos(rot)];
    const top = R([0, -ks * 1.3]), lf = R([-ks, -ks * 0.2]), rt = R([ks, -ks * 0.2]), bot = R([0, ks * 1.5]);
    S.add([top, rt, bot, lf, top], 4.4, { smooth: false, taper: 0 }); S.add([top, bot], 3, {}); S.add([lf, rt], 3, {});
    S.add([R([-ks * 0.5, -ks * 0.75]), R([0, -ks * 0.2]), R([-ks * 0.5, ks * 0.65])], 2.4, { ink: "accent" });
    const tail = []; for (let i = 0; i <= 12; i++) { const s2 = i / 12; tail.push([bot[0] - s2 * 30 * U + Math.sin(s2 * 6 - b * Math.PI) * 4 * U, bot[1] + s2 * 34 * U]); } S.add(tail, 2.6, {});
    for (const i of [4, 8, 12]) { const q = tail[i]; S.add([[q[0] - 3 * U, q[1] - 2 * U], [q[0] + 3 * U, q[1] + 2 * U], [q[0] + 3 * U, q[1] - 2 * U], [q[0] - 3 * U, q[1] + 2 * U], [q[0] - 3 * U, q[1] - 2 * U]], 2.6, { ink: "accent", smooth: false, taper: 0 }); }
    return bot;
  };

  // the usual way out: settle into a crouch from wherever the steady motion was, then jump off the top
  function exitMotion(st, u, H) { let pose, root = st.root;
    if (u < 0.4) pose = mixPose(Object.assign({}, BASE, st.pose), Object.assign({}, BASE, CROUCH), EASE.smooth(u / 0.4));
    else { const r = EASE.in(clamp((u - 0.4) / 0.45)); pose = Object.assign({}, BASE, JUMP); root = [st.root[0], st.root[1] - r * (st.root[1] + 0.35 * H)]; }
    return { pose, lag: Object.assign({}, pose, { pelvis: [0, pose.pelvis[1] + 8] }), root, air: u > 0.4 ? 40 : 0 }; }
  // one scene at beat b: entrance, steady part, exit; the friend, its props and the line's reveal
  function runScene(E, s, b) {
    const tpl = TPL[s.template], W = E.W, H = E.H, U = s.sizePx / 100, lb = b - s.b0, n = s.b1 - s.b0, loop = !!E.film.loop;
    const c = { E, s, U, W, H, loop, x: s.x * W, gy: 0, sleepAt: s.sleepAt };
    if (s.cupPx) { c.cup = s.cupPx; c.wl = [s.cupPx.c[0] + (s.x - 0.5) * 0 , s.cupPx.c[1] + s.cupPx.ry * 0.25]; c.x = c.wl[0]; c.gy = c.wl[1]; }
    else c.gy = E.stageAt(s, c.x)[0];
    const enterLen = !loop && s.enter ? 4 : 0, exitLen = !loop && s.exit ? 4 : 0;
    let m, phase, t;
    if (lb < enterLen) { phase = "enter"; const u = clamp(lb / enterLen); t = lb - enterLen;
      if (tpl.enter) m = tpl.enter(c, u, lb);
      else { const target = tpl.steady(c, 0); m = { pose: Object.assign({}, BASE, FALL), lag: Object.assign({}, BASE, FALL, { pelvis: [0, -48] }), root: [target.root[0], lerp(-0.25 * H, target.root[1], EASE.in(u))], air: 60 }; } }
    else if (exitLen && lb >= n - exitLen) { phase = "exit"; const u = clamp((lb - (n - exitLen)) / exitLen); t = lb - enterLen;
      if (tpl.exit) m = tpl.exit(c, u, t);
      else m = exitMotion(tpl.steady(c, n - exitLen - enterLen), u, H); }
    else { phase = "steady"; t = lb - enterLen; m = tpl.steady(c, t);
      const land = enterLen ? t : 99; // the squash of landing, half a beat
      if (land >= 0 && land < 0.5) { const q = Math.sin((land / 0.5) * Math.PI); m.pose = Object.assign({}, m.pose, { sq: (m.pose.sq ?? 1) * (1 - q * 0.14), pelvis: [m.pose.pelvis[0], m.pose.pelvis[1] + (tpl.seated ? 0 : q * 7)] }); } }
    const facing = s.facing || 1;
    let rig = null;
    const lineStart = enterLen ? enterLen : 0.5;
    const lineReveal = loop ? 1 : clamp((lb - lineStart) / 3);
    const shadowA = m.air != null ? clamp(1 - m.air / 30) : 1;
    return {
      inkAt: [m.root[0], m.root[1] - 40 * U],
      shadows: tpl.seated || s.cupPx ? [] : [{ x: m.root[0], y: c.gy + 2, w: 15 * U * (0.7 + 0.3 * shadowA), a: shadowA * (m.root[1] < c.gy - 30 * U ? 0 : 1) }],
      character: (S) => { E.frameInfo = { headTop: m.root[1] - (tpl.seated ? 0.62 : 1.0) * s.sizePx, root: m.root, gy: c.gy, phase, seated: !!tpl.seated, cup: !!s.cupPx, U, x: m.root[0] }; if (m.root[1] < -0.3 * H) return; rig = drawFriend(S, E.film.friend, Object.assign({}, BASE, m.pose), m.root, U, facing, m.lag ? Object.assign({}, BASE, m.lag) : null, { noArms: m.noArms && phase === "steady" }); rig.root = m.root; rig.m = m; rig.facing = facing; },
      props: (S) => { if (!rig) return; tpl.props && tpl.props(c, t, rig, S, { phase, lift: m.lift, gust: m.gust }); },
      lineReveal,
    };
  }

  // stage finder overlay: the photo with a coordinate grid and numbered candidate stages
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

  // medium and line placement when the spec says "auto": read the photo where they will sit
  function autoChoices(E) {
    const out = [];
    for (const s of E.scenes) {
      const U = s.sizePx / 100, x = s.x * E.W, gy = s.cupPx ? s.cupPx.c[1] : E.stageAt(s, x)[0];
      const c = s.cupPx ? E.sceneColor(s, s.cupPx.c[0], s.cupPx.c[1]) : E.sceneColor(s, x, gy - 45 * U), lum = relLumRGB(...c), blue = c[2] > c[0] + 18;
      let medium = s.medium;
      // the pen that stands out most here: a pale one (chalk, or gel on blue) or a dark one (pencil, or
      // ballpoint on blue), whichever has the higher contrast with the photo where the friend stands
      if (s.mediumAuto) { const ratio = (ink) => (Math.max(ink, lum) + 0.05) / (Math.min(ink, lum) + 0.05);
        const pale = ratio(relLum(MEDIA.chalk.ink)), dark = ratio(relLum(MEDIA.pencil.ink));
        // a pale pen reads better than contrast ratios suggest on vivid colour (a green meadow, a blue sky)
        const sat = (Math.max(...c) - Math.min(...c)) / Math.max(1, Math.max(...c)), vivid = sat > 0.35 && pale >= 2.5 && (c[1] >= c[0] || c[2] >= c[0]); // greens and blues, not a warm sunset
        medium = pale >= dark || vivid ? (blue ? "gel" : "chalk") : (blue ? "ballpoint" : "pencil"); }
      let at = s.line && s.line.at;
      if (s.line && s.lineAuto && !s.lineFixed) {
        const ink = relLum(s.lineInk || MEDIA[medium].ink), score = (y) => { let l = 0, n = 0; for (let i = 1; i < 10; i++) { const cc = E.sceneColor(s, (i / 10) * E.W, y * E.H); l += relLumRGB(...cc); n++; } l /= n; return (Math.max(l, ink) + 0.05) / (Math.min(l, ink) + 0.05); };
        const top = score(s.line.topY + 0.05), bot = score(s.line.botY + 0.05);
        at = [s.line.at[0], top >= bot * 0.9 ? s.line.topY : s.line.botY];
      }
      let lineLum = null;
      if (s.line && at) { let l = 0, n = 0; for (let i = 1; i < 8; i++) for (const dy of [0.3, 0.9, 1.6]) { const cc = E.sceneColor(s, (at[0] + (s.line.align === "right" ? -1 : 1) * i * 0.06) * E.W, at[1] * E.H + dy * s.line.sizePx); l += relLumRGB(...cc); n++; } lineLum = +(l / n).toFixed(3); }
      out.push({ medium, lineAt: at, lum: +lum.toFixed(3), lineLum });
    }
    return out;
  }

  // the rig, the line and the medium for a consumer that draws the friend into its own world (text-landscape).
  // rigCheck(true) turns on the limb-on-body check for drawings made through drawFriend; issues() lists them.
  window.DOODLE = { drawFriend, Strokes, BASE, MEDIA, KIND, PROPS, ribbon, boil, catmull, resample, loopPts, makeGrain, hash, mulberry32, relLum, clamp, lerp, EASE,
    rigCheck: (on) => { if (on && !E.film) E.film = { rigCheck: true }; if (!on && E.film && !E.scenes.length) E.film = null; E.issues = []; },
    setTime: (t, b) => { E.curT = t; E.curB = b; }, issues: () => E.issues.slice(0, 60), issueCount: () => E.issues.length };
  window.PDF = {
    init: (f) => E.init(f), draw: (d) => E.draw(d), grab: (t, q) => E.grab(t, q),
    issues: () => E.issues.slice(0, 60), issueCount: () => E.issues.length, clearIssues: () => { E.issues = []; },
    measure: (d) => { E.measuring = true; E.frameInfo = null; E.draw(d); E.measuring = false; const f = E.frameInfo; return Object.assign({}, E.lastMeasure || {}, { frame: f, H: E.H, contact: f && !f.cup ? contactStep(E, E.cur, f) : null }); },
    textBox: (i) => E.textBox(E.scenes[i]), overlay,
    // for the tests: draw one friend in one pose and return the rig check's findings
    // for the tests: every pose a template's steady motion makes, for one friend, through the rig check
    testTemplate: (kind, name) => { const keep = E.issues; E.issues = []; if (!E.film) E.film = {}; const tpl = TPL[name];
      const c = { E, s: {}, U: 3, W: 1080, H: 1920, loop: true, x: 500, gy: 800, wl: [500, 800], cup: { c: [500, 790], rx: 200, ry: 60, depth: 150 } };
      for (let t = 0; t < tpl.cycle * 2; t += 0.1) { E.curT = t; E.curB = t; const m = tpl.steady(c, t); drawFriend(new Strokes(), kind, Object.assign({}, BASE, m.pose), m.root, 3, 1, m.lag ? Object.assign({}, BASE, m.lag) : null, { noArms: m.noArms }); }
      for (let u = 0; u <= 1; u += 0.02) { E.curT = u; E.curB = u; for (const f of [tpl.exit, tpl.enter]) if (f) { const m = f.call(tpl, c, u, u * 4); drawFriend(new Strokes(), kind, Object.assign({}, BASE, m.pose), m.root, 3, 1, m.lag ? Object.assign({}, BASE, m.lag) : null, {}); } }
      if (!tpl.exit) for (let t0 = 0; t0 < tpl.cycle; t0 += 0.5) for (let u = 0; u <= 1; u += 0.05) { const m = exitMotion(tpl.steady(c, t0), u, 1920); drawFriend(new Strokes(), kind, Object.assign({}, BASE, m.pose), m.root, 3, 1, null, {}); }
      for (const [nm, P] of [["fall", FALL], ["crouch", CROUCH], ["jump", JUMP]]) drawFriend(new Strokes(), kind, Object.assign({}, BASE, P), [500, 800], 3, 1, null, {});
      const out = E.issues; E.issues = keep; return out; },
    testPose: (kind, pose) => { const keep = E.issues; E.issues = []; if (!E.film) E.film = {}; drawFriend(new Strokes(), kind, Object.assign({}, BASE, pose), [500, 800], 3, 1, null, {}); const out = E.issues; E.issues = keep; return out; }, MEDIA, TPL: Object.fromEntries(Object.entries(TPL).map(([k, v]) => [k, { needs: v.needs, cycle: v.cycle, size: v.size, seated: !!v.seated }])),
  };
})();
