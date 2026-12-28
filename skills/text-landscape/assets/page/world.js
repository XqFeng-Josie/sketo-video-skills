// text-landscape: the frame painter, with a camera. The page (ground, every letter, the friend's ink) lives in
// world pixels and is drawn at `sc` device pixels per world pixel, so type stays sharp when the camera is close.
// Speed: everything that does not move is baked once into a static layer (ground + resting letters with their
// shadows), kept at full and reduced resolutions; a frame draws the level that matches the camera's zoom, then
// repairs only the patches where a resting letter jolts or pops (ground and neighbours redrawn under a clip),
// then draws the moving letters and the friend. The friend is drawn on twos: its ink is reused for the second
// frame of each drawing. The friend itself comes from the shared doodle rig (window.DOODLE).
(() => {
  "use strict";
  const D = window.DOODLE;
  const grains = {};
  let C = null; // bake state

  TL.bake = (opts) => {
    const S = TL._state(), { canvas } = TL._helpers;
    const el = document.getElementById("stage"); el.width = opts.OW; el.height = opts.OH; el.style.width = opts.OW + "px"; el.style.height = opts.OH + "px";
    S.out = el.getContext("2d", { alpha: false }); S.OW = opts.OW; S.OH = opts.OH;
    S.ink = canvas(8, 8); S.tmp = canvas(8, 8); // the friend's ink, sized to its box each drawing
    const movers = new Set(opts.movers || []), G = S.glyphs, sc = S.sc;
    // rest boxes (world px) of every letter's sprite, shadow included
    const box = G.map((g) => {
      const sp = S.sprites.get(g.sprite), w = sp.ink.width / sc, h = sp.ink.height / sc, ox = sp.ox / sc, oy = sp.oy / sc, a = g.a || 0, c = Math.cos(a), s = Math.sin(a);
      const pts = [[-ox, -oy], [w - ox, -oy], [w - ox, h - oy], [-ox, h - oy]].map(([x, y]) => [g.cx + c * x - s * y, g.cy + s * x + c * y]);
      return [Math.min(...pts.map((p) => p[0])), Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[1]))];
    });
    // ink boxes (tight, from the hull) to find neighbours whose ink reaches into a repaired patch
    const statics = [...G.keys()].filter((i) => !movers.has(i));
    const cell = 64, grid = new Map();
    for (const i of statics) { const b = box[i]; for (let gx = Math.floor(b[0] / cell); gx <= Math.floor(b[2] / cell); gx++) for (let gy = Math.floor(b[1] / cell); gy <= Math.floor(b[3] / cell); gy++) { const k = gx * 100000 + gy; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); } }
    const near = (b) => { const out = new Set(); for (let gx = Math.floor(b[0] / cell); gx <= Math.floor(b[2] / cell); gx++) for (let gy = Math.floor(b[1] / cell); gy <= Math.floor(b[3] / cell); gy++) for (const i of grid.get(gx * 100000 + gy) || []) { const o = box[i]; if (o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1]) out.add(i); } return out; };
    // the static layer at full resolution, then halved twice (each level drawn from the one above, smoothed)
    const base = canvas(S.W * sc, S.H * sc), bg = base.getContext("2d");
    bg.drawImage(S.ground, 0, 0);
    drawGlyphs(bg, S, statics, null, sc, 0, 0, 1);
    const levels = [{ sc, img: base, ground: S.ground }];
    for (let k = 1; k <= 2; k++) {
      const prev = levels[k - 1], s2 = prev.sc / 2, w = Math.ceil(S.W * s2), h = Math.ceil(S.H * s2);
      const lv = { sc: s2, img: canvas(w, h), ground: canvas(w, h) };
      for (const [dst, src] of [[lv.img, prev.img], [lv.ground, prev.ground]]) { const g = dst.getContext("2d"); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high"; g.drawImage(src, 0, 0, w, h); }
      levels.push(lv);
    }
    C = { movers, box, near, levels, statics: new Set(statics), friendKey: null, friendBox: null };
    return { levels: levels.map((l) => l.sc) };
  };

  // letters at poses: shadow, contact shadow, ink (flat looks such as slate: ink only)
  function drawGlyphs(g, S, ids, poses, k, Tx, Ty, scale) {
    const { glyphs, sprites, shadow: sh } = S, q = (k * scale) / S.sc, flat = !!S.pal.flat;
    const poseOf = (i) => (poses && i in poses ? poses[i] : [glyphs[i].cx, glyphs[i].cy, glyphs[i].a || 0, 0]);
    for (const pass of flat ? ["ink"] : ["shd", "tight", "ink"]) {
      const base = pass === "shd" ? sh.alpha : pass === "tight" ? sh.tight : 1;
      for (const i of ids) {
        const p = poseOf(i); if (!p) continue;
        const [x, y, a, lift] = p, L = lift || 0, sp = sprites.get(glyphs[i].sprite), sca = p[4] ?? 1;
        let dx = 0, dy = 0, img = sp.ink;
        if (pass === "shd") { dx = sh.dx * (1 + 4 * L); dy = sh.dy * (1 + 4 * L); img = sp.shd; g.globalAlpha = base * (1 - 0.35 * L); }
        else if (pass === "tight") { if (L >= 0.95) continue; dx = sh.dx * 0.3; dy = sh.dy * 0.3; img = sp.tight; g.globalAlpha = base * (1 - L); }
        else g.globalAlpha = 1;
        const c = Math.cos(a) * q * sca, s = Math.sin(a) * q * sca;
        g.setTransform(c, s, -s, c, Tx + (x + dx) * k * scale, Ty + (y + dy) * k * scale); g.drawImage(img, -sp.ox, -sp.oy);
      }
    }
    g.globalAlpha = 1;
  }

  function grainFor(media) { const k = media.label + media.ink; if (!grains[k]) grains[k] = D.makeGrain(1024, 7, media); return grains[k]; }

  // strokes -> ink layer (world x sc), softened, eaten by grain; returns the device bbox in the ink layer
  function inkPass(S, st, seed, media, ls) {
    if (!st.list.length) return null;
    const sc = S.sc, Wd = S.W * sc, Hd = S.H * sc;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const s of st.list) for (const [x, y] of s.pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
    const pad = 24 * ls;
    const bx = Math.max(0, Math.floor((x0 - pad) * sc)), by = Math.max(0, Math.floor((y0 - pad) * sc));
    const bw = Math.min(Wd, Math.ceil((x1 + pad) * sc)) - bx, bh = Math.min(Hd, Math.ceil((y1 + pad) * sc)) - by;
    if (bw <= 0 || bh <= 0) return null;
    if (S.ink.width < bw || S.ink.height < bh) { S.ink.width = S.tmp.width = Math.max(S.ink.width, bw); S.ink.height = S.tmp.height = Math.max(S.ink.height, bh); }
    const ic = S.ink.getContext("2d", { willReadFrequently: true });
    ic.setTransform(1, 0, 0, 1, 0, 0); ic.globalCompositeOperation = "source-over"; ic.globalAlpha = 1; ic.filter = "none"; ic.clearRect(0, 0, S.ink.width, S.ink.height);
    ic.setTransform(sc, 0, 0, sc, -bx, -by);
    const amp = (media.boilAmp ?? 1.4) * ls;
    st.list.forEach((s, i) => {
      let P = s.smooth && s.pts.length > 2 && s.pts.length < 40 ? D.catmull(s.pts, 5) : s.pts;
      P = D.resample(P, 2.2 * ls); P = D.boil(P, D.hash("s", i, seed), amp * s.boil);
      ic.fillStyle = s.ink === "accent" ? media.accent : s.ink === "ink" ? media.ink : s.ink;
      ic.globalAlpha = s.alpha ?? 1;
      if (s.fill) { ic.globalAlpha = 0.9 * (s.alpha ?? 1); ic.beginPath(); P.forEach(([x, y], k) => (k ? ic.lineTo(x, y) : ic.moveTo(x, y))); ic.closePath(); ic.fill(); ic.globalAlpha = s.alpha ?? 1; }
      D.ribbon(ic, P, s.w * media.width * ls * (media.weight ?? 1.35), D.hash("w", i, seed), s, media);
    });
    ic.setTransform(1, 0, 0, 1, 0, 0); ic.globalAlpha = 1;
    const tc = S.tmp.getContext("2d", { willReadFrequently: true });
    tc.setTransform(1, 0, 0, 1, 0, 0); tc.globalCompositeOperation = "source-over"; tc.clearRect(0, 0, S.tmp.width, S.tmp.height);
    tc.filter = `blur(${(media.soft * ls * sc).toFixed(2)}px)`; tc.drawImage(S.ink, 0, 0, bw, bh, 0, 0, bw, bh); tc.filter = "none";
    const img = tc.getImageData(0, 0, bw, bh), px = img.data, G = grainFor(media), GS = 1024;
    const r = D.mulberry32(D.hash("grain", seed)), ox = Math.floor(r() * GS), oy = Math.floor(r() * GS);
    const cover = media.cover, e = media.edge;
    for (let y = 0; y < bh; y++) {
      const gr = ((y + by + oy) & (GS - 1)) * GS, row = y * bw * 4;
      for (let x = 0; x < bw; x++) {
        const k = row + x * 4 + 3, a = px[k]; if (a === 0) continue;
        const gv = G[gr + ((x + bx + ox) & (GS - 1))], v = (a / 255) * cover, t = Math.min(1, Math.max(0, (v - gv + e) / (2 * e)));
        px[k] = Math.round(255 * t * t * (3 - 2 * t) * Math.min(1, v * 1.25));
      }
    }
    tc.putImageData(img, 0, 0);
    return [bx, by, bw, bh];
  }

  /**
   * One frame. F = { cam: [cx, cy, zoom], poses: { [glyph]: [x, y, a, lift] | null }, front: [ids],
   *   crumbs: [[x, y, size, alpha, tone]], friend: { kind, pose, lag, root, U, facing, ls, seed, medium, media, props, marks } }
   * Returns the friend's geometry (feet, limbs, head) for the checks.
   */
  TL.frame = (F) => {
    const S = TL._state(), g = S.out;
    const [cx, cy, z] = F.cam || [S.W / 2, S.H / 2, 1], k = (z * S.OW) / S.W, Tx = S.OW / 2 - cx * k, Ty = S.OH / 2 - cy * k;
    // the static layer at the level that matches this zoom (at least one device pixel per output pixel)
    let lv = C.levels[0]; for (const l of C.levels) if (l.sc >= k * 0.98) lv = l;
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = "source-over"; g.filter = "none";
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = lv.sc / k > 1.2 ? "medium" : "low";
    g.fillStyle = S.pal.ground; g.fillRect(0, 0, S.OW, S.OH);
    const ql = k / lv.sc;
    g.setTransform(ql, 0, 0, ql, Tx, Ty); g.drawImage(lv.img, 0, 0);
    g.imageSmoothingQuality = "low";
    const poses = F.poses || {}, front = new Set(F.front || []); C.lastPoses = poses;
    // repair: resting letters that jolt or pop this frame
    const dirty = Object.keys(poses).map(Number).filter((i) => C.statics.has(i));
    if (dirty.length) {
      const rects = dirty.map((i) => C.box[i]), redraw = new Set();
      for (const b of rects) for (const j of C.near(b)) if (!(j in poses)) redraw.add(j);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath();
      for (const b of rects) { const x0 = Math.floor(Tx + b[0] * k), y0 = Math.floor(Ty + b[1] * k); g.rect(x0, y0, Math.ceil(Tx + b[2] * k) - x0, Math.ceil(Ty + b[3] * k) - y0); }
      g.clip();
      g.setTransform(ql, 0, 0, ql, Tx, Ty); g.drawImage(lv.ground, 0, 0);
      drawGlyphs(g, S, [...redraw], null, k, Tx, Ty, 1);
      g.restore();
    }
   
    const vx0 = cx - S.W / z / 2 - 160, vx1 = cx + S.W / z / 2 + 160, vy0 = cy - S.H / z / 2 - 160, vy1 = cy + S.H / z / 2 + 160;
    const moving = [...new Set([...dirty, ...[...C.movers].filter((i) => !(i in poses) || poses[i])])].filter((i) => !front.has(i) && !(i in poses && poses[i] === null));
    const inView = (i) => { const p = i in poses ? poses[i] : [S.glyphs[i].cx, S.glyphs[i].cy]; return p && p[0] > vx0 && p[0] < vx1 && p[1] > vy0 && p[1] < vy1; };
    drawGlyphs(g, S, moving.filter(inView), poses, k, Tx, Ty, 1);
    // crumbs: small specks of ink, chalk or stone knocked off by an impact
    for (const [x, y, s0, al, tone] of F.crumbs || []) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = al; g.fillStyle = S.pal[tone || "ink"]; const X = Tx + x * k, Y = Ty + y * k, R = s0 * k; g.beginPath(); g.ellipse(X, Y, R * 0.6, R * 0.42, (x * 7 + y) % 3, 0, 6.29); g.fill(); }
    g.globalAlpha = 1;
    let out = null;
    const fr = F.friend;
    if (fr) {
      const media = Object.assign({}, D.MEDIA[fr.medium || "pencil"], fr.media || {});
      const key = JSON.stringify([fr.pose, fr.lag, fr.root, fr.facing, fr.seed, fr.props, fr.marks, fr.kind, fr.U]);
      let geo = C.friendGeo;
      if (key !== C.friendKey) {
        const st = new D.Strokes();
        D.setTime(F.t ?? 0, F.b ?? 0);
        geo = fr.pose ? D.drawFriend(st, fr.kind, Object.assign({}, D.BASE, fr.pose), fr.root, fr.U, fr.facing, fr.lag ? Object.assign({}, D.BASE, fr.lag) : null, { w: fr.w, blush: fr.blush }) : null;
        for (const p of fr.props || []) D.PROPS[p.name](st, ...p.args);
        for (const m of fr.marks || []) if (m.pts.length > 1) { st.add(m.pts, m.w ?? 4.2, { ink: m.ink || "ink", taper: m.taper ?? 1, press: m.press ?? 1, smooth: m.smooth ?? false, boil: m.boil ?? 1 }); st.list[st.list.length - 1].alpha = m.alpha ?? 0.85; }
        C.friendBox = inkPass(S, st, fr.seed, media, fr.ls); C.friendKey = key; C.friendGeo = geo;
      }
     
      const bb = C.friendBox;
      if (bb) {
        const [bx, by, bw, bh] = bb, q = k / S.sc;
        g.setTransform(q, 0, 0, q, Tx, Ty);
        if (media.dust > 0) { g.save(); g.globalAlpha = media.dust; g.filter = `blur(${(1.4 * fr.ls * k).toFixed(2)}px)`; g.drawImage(S.tmp, 0, 0, bw, bh, bx, by, bw, bh); g.restore(); }
        g.save(); g.globalCompositeOperation = media.blend; g.globalAlpha = media.alpha; g.drawImage(S.tmp, 0, 0, bw, bh, bx, by, bw, bh); g.restore();
      }
      if (geo) out = { feet: geo.feet, headC: geo.headC, limbs: geo.limbs, head: geo.head, spine: geo.spine, hands: [geo.handL, geo.handR] };
    }
    if (front.size) drawGlyphs(g, S, [...front], poses, k, Tx, Ty, 1);
    g.setTransform(1, 0, 0, 1, 0, 0);
    return out;
  };

  /**
   * Exact overlap of the friend's ink (as drawn, after grain) with the letters' ink (their sprites at this frame's
   * poses), counted in device pixels where both are solid. ex: { allow: [[x0, y0, x1, y1]] world boxes not counted
   * (a planted sole on the letter top, a seat, hands holding the word), pieceIds: the moving word's glyphs }.
   * Returns { letters, piece, at } (pixel counts, and where the worst overlap is, in world px).
   */
  const ovA = document.createElement("canvas"), ovB = document.createElement("canvas");
  TL.overlap = (ex = {}) => {
    const S = TL._state(), bb = C.friendBox; if (!bb) return { letters: 0, piece: 0 };
    const [bx, by, bw, bh] = bb, sc = S.sc, poses = C.lastPoses || {}, G = S.glyphs, piece = new Set(ex.pieceIds || []);
    const wx0 = bx / sc, wy0 = by / sc, wx1 = (bx + bw) / sc, wy1 = (by + bh) / sc;
    const count = (canvas, ids) => {
      canvas.width = bw; canvas.height = bh; const g = canvas.getContext("2d", { willReadFrequently: true });
      for (const i of ids) {
        const p = i in poses ? poses[i] : [G[i].cx, G[i].cy, G[i].a || 0]; if (!p) continue;
        const [x, y, a] = p, sp = S.sprites.get(G[i].sprite), r = Math.max(sp.ink.width, sp.ink.height) / sc;
        if (x + r < wx0 || x - r > wx1 || y + r < wy0 || y - r > wy1) continue;
        const c = Math.cos(a), s = Math.sin(a); g.setTransform(c, s, -s, c, x * sc - bx, y * sc - by); g.drawImage(sp.ink, -sp.ox, -sp.oy);
      }
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "destination-in"; g.drawImage(S.tmp, 0, 0, bw, bh, 0, 0, bw, bh); g.globalCompositeOperation = "destination-out";
      for (const [x0, y0, x1, y1] of ex.allow || []) g.fillRect(x0 * sc - bx, y0 * sc - by, (x1 - x0) * sc, (y1 - y0) * sc);
      g.globalCompositeOperation = "source-over";
      const d = g.getImageData(0, 0, bw, bh).data; let n = 0, sx = 0, sy = 0;
      for (let k = 3; k < d.length; k += 4) if (d[k] > 110) { n++; const q = (k - 3) / 4; sx += q % bw; sy += Math.floor(q / bw); }
      return { n, at: n ? [(bx + sx / n) / sc, (by + sy / n) / sc] : null };
    };
    const ids = [...G.keys()], a = count(ovA, ids.filter((i) => !piece.has(i))), b = piece.size ? count(ovB, [...piece]) : { n: 0 };
    return { letters: a.n, piece: b.n, at: a.at || b.at };
  };

  /** the friend's drawn ink in the last frame, as a world box [x, y, w, h] (null without one) */
  TL.friendBox = () => { const S = TL._state(), b = C.friendBox; return b ? b.map((v) => v / S.sc) : null; };

  /** draw a friend off-screen (ink only) and measure its overlap with the letters: for choosing spots and seats */
  TL.probe = (fr, ex = {}) => {
    const S = TL._state(), media = Object.assign({}, D.MEDIA[fr.medium || "pencil"], fr.media || {}), st = new D.Strokes();
    D.drawFriend(st, fr.kind, Object.assign({}, D.BASE, fr.pose), fr.root, fr.U, fr.facing, fr.lag ? Object.assign({}, D.BASE, fr.lag) : null, { w: fr.w });
    const keepBox = C.friendBox, keepKey = C.friendKey, keepPoses = C.lastPoses;
    C.friendBox = inkPass(S, st, fr.seed ?? 1, media, fr.ls); C.lastPoses = ex.poses || {};
    const o = TL.overlap(ex);
    C.friendBox = keepBox; C.friendKey = null; C.lastPoses = keepPoses; void keepKey;
    return o;
  };

  /** empty bands at the frame's edges: the share of height (top, bottom) and width (left, right) with no ink */
  TL.bands = (ground, skip = []) => {
    const c = document.getElementById("stage"), W = c.width, H = c.height, d = c.getContext("2d").getImageData(0, 0, W, H).data;
    const gr = [1, 3, 5].map((i) => parseInt(ground.slice(i, i + 2), 16)), lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b, L0 = lum(...gr);
    const rows = new Uint8Array(H), cols = new Uint8Array(W);
    const skipped = (x, y) => skip.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1); // the credit line doesn't fill a band
    for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const k = (y * W + x) * 4; if (Math.abs(lum(d[k], d[k + 1], d[k + 2]) - L0) > 60 && !skipped(x, y)) { rows[y] = 1; cols[x] = 1; } }
    const run = (a, step) => { let n = 0; for (let i = step > 0 ? 0 : a.length - 1; i >= 0 && i < a.length; i += step) { if (a[i]) break; n++; } return n; };
    return { top: run(rows, 1) / H, bottom: run(rows, -1) / H, left: run(cols, 1) / W, right: run(cols, -1) / W };
  };

  /** spread of luminance over the frame (a blank or failed canvas has none) */
  TL.spread = () => { const c = document.getElementById("stage"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; let n = 0, s = 0, s2 = 0; for (let i = 0; i < d.length; i += 4 * 97) { const v = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; s += v; s2 += v * v; n++; } return Math.sqrt(Math.max(0, s2 / n - (s / n) ** 2)); };

  TL.jpeg = (q = 0.92) => document.getElementById("stage").toDataURL("image/jpeg", q).split(",")[1];
  TL.png = () => document.getElementById("stage").toDataURL("image/png").split(",")[1];
})();
