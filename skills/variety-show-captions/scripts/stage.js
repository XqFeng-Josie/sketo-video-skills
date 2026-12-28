// Caption layer for variety-show captions (综艺花字). Draws window.SPEC's captions at time t on a
// transparent canvas; FFmpeg composites it over the footage. Freeze panels are drawn here opaque (rays +
// a tilted panel holding the frozen frame). Every drawing is a pure function of t (deterministic).
(() => {
  const S = window.SPEC, P = S.palette, R = S.rhythm ?? { spring: [17, 8.5], stagger: 0.055, idle: 1 };
  const [W, H] = S.size;
  const cv = document.getElementById("c");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  const U = (Math.min(W, H) / 1080);
  const FONT = { bold: '"Douyin Sans"', round: '"ZCOOL KuaiLe"', impact: '"ZCOOL QingKe HuangYou"', slant: '"Smiley Sans"', brush: '"Ma Shan Zheng"', latin: '"Archivo"' };
  const fontOf = (k, px) => (k === "latin" ? `900 ${px}px ${FONT.latin}, ${FONT.bold}` : `${px}px ${FONT[k] ?? FONT.bold}, ${FONT.bold}`);

  // ---------- maths ----------
  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (k) => 1 - Math.pow(1 - clamp(k), 3);
  const easeIn = (k) => Math.pow(clamp(k), 3);
  const backOut = (k, s = 1.9) => { k = clamp(k) - 1; return k * k * ((s + 1) * k + s) + 1; };
  const spring = (u, f = R.spring[0], d = R.spring[1]) => (u <= 0 ? 0 : 1 - Math.exp(-d * u) * Math.cos(f * u));
  const rng = (seed) => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
  const hashStr = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
  const exitK = (it, u, len = 0.18) => { const e = u - (it.dur - len); return e > 0 ? 1 - easeIn(e / len) : 1; };

  // ---------- measuring (settled boxes for the layout checks) ----------
  let BOXES = null;
  const reg = (x, y, w, h) => { if (BOXES) BOXES.push([x, y, w, h]); };

  // ---------- shapes ----------
  const roundRect = (x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
  function star4(x, y, r) { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, rr = i % 2 ? r * 0.28 : r; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.closePath(); }
  function burstPath(R0, r0, n, seed) {
    const rnd = rng(seed); g.beginPath();
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2 + (rnd() - 0.5) * 0.12, rr = i % 2 ? r0 * (0.9 + rnd() * 0.2) : R0 * (0.82 + rnd() * 0.3);
      g.lineTo(Math.cos(a) * rr * 1.18, Math.sin(a) * rr * 0.86);
    }
    g.closePath();
  }
  /** Sticker treatment for the current path: hard ink shadow, paper rim, flat fill, ink line. */
  function sticker(fill, rim, line, depth = 10 * U) {
    g.save(); g.lineJoin = "round";
    g.translate(depth * 0.55, depth); g.lineWidth = rim * 2; g.strokeStyle = P.ink; g.stroke(); g.fillStyle = P.ink; g.fill();
    g.restore();
    g.save(); g.lineJoin = "round"; g.lineWidth = rim * 2; g.strokeStyle = P.paper; g.stroke(); g.fillStyle = fill; g.fill();
    if (line) { g.lineWidth = line; g.strokeStyle = P.ink; g.stroke(); }
    g.restore();
  }

  // ---------- 花字 text engine ----------
  function layout(text, font, size, vertical, track = -0.02) {
    g.font = fontOf(font, size);
    const chars = [...text], adv = chars.map((c) => (vertical ? size : g.measureText(c).width + size * track));
    let o = -adv.reduce((a, b) => a + b, 0) / 2;
    return chars.map((c, i) => { const p = o + adv[i] / 2; o += adv[i]; return { c, x: vertical ? 0 : p, y: vertical ? p : 0, w: adv[i] }; });
  }
  /** Draw chars in passes so outlines merge: extrude -> paper rim -> ink line -> flat fill (+ hard split). */
  function huazi(items, o) {
    const size = o.size, outer = (o.outer ?? 0.2) * size, inner = (o.inner ?? 0.075) * size, depth = (o.depth ?? 0.09) * size;
    const rim = o.rimInk ? P.ink : (o.rim ?? P.paper), line = o.rimInk ? P.paper : (o.line ?? P.ink), shadow = o.rimInk ? P.paper : (o.shadow ?? P.ink);
    const each = (fn) => { for (const it of items) { if (it.s <= 0.001 || it.a <= 0) continue; g.save(); g.globalAlpha = it.a; g.translate(it.x, it.y); g.rotate(it.r); g.scale(it.s, it.s); fn(it); g.restore(); } };
    g.save(); g.font = fontOf(o.font, size); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.miterLimit = 2;
    if (depth > 0) {
      const steps = Math.max(2, Math.round(depth / (2.2 * U)));
      for (let k = steps; k >= 1; k--) each((it) => { const d = (depth * k) / steps; g.strokeStyle = g.fillStyle = shadow; g.lineWidth = outer * 2; g.strokeText(it.c, d * 0.5, d); g.fillText(it.c, d * 0.5, d); });
    }
    each((it) => { g.strokeStyle = rim; g.lineWidth = outer * 2; g.strokeText(it.c, 0, 0); });
    if (inner > 0) each((it) => { g.strokeStyle = line; g.lineWidth = inner * 2; g.strokeText(it.c, 0, 0); });
    each((it) => {
      g.fillStyle = o.fill; g.fillText(it.c, 0, 0);
      if (o.fill2) { g.save(); g.beginPath(); g.rect(-size, size * (o.split ?? 0.08), size * 2, size); g.clip(); g.fillStyle = o.fill2; g.fillText(it.c, 0, 0); g.restore(); }
      if (o.gloss) { g.save(); g.strokeStyle = P.paper; g.lineCap = "round"; g.lineWidth = size * 0.045; g.beginPath(); g.arc(-size * 0.18, -size * 0.16, size * 0.12, Math.PI * 1.05, Math.PI * 1.35); g.stroke(); g.restore(); }
    });
    g.restore();
    for (const it of items) if (it.s > 0.5) reg(it.x - size * 0.5 - outer, it.y - size * 0.55 - outer, size + outer * 2 + depth * 0.5, size * 1.1 + outer * 2 + depth);
  }
  function charAnim(i, n, u, dur, o = {}) {
    const st = o.stagger ?? R.stagger, ui = u - i * st, sp = spring(ui, o.f, o.d);
    const exitU = u - (dur - 0.2) + (n - 1 - i) * 0.015, out = exitU > 0 ? 1 - easeIn(exitU / 0.18) : 1, wob = i % 2 ? 1 : -1;
    return {
      s: Math.max(0, sp) * out,
      r: wob * (o.tilt ?? 0.05) + (1 - clamp(ui / 0.35)) * wob * 0.35 * (ui > 0 ? 1 : 0),
      dy: (1 - easeOut(ui / 0.22)) * -(o.drop ?? 0.35) + (o.wave ?? 0.05) * wob + Math.sin(u * 4.2 + i * 0.9) * 0.012 * R.idle,
      a: ui > 0 ? 1 : 0,
    };
  }
  const col = (k, d) => P[k ?? d];
  const px = (it) => [it.x * W, it.y * H];

  // ---------- caption types ----------
  const T = {};
  T.pop = (it, u) => {
    const [x, y] = px(it), size = it.size * U, chars = layout(it.text, it.font, size, false, it.track ?? (it.font === "latin" ? 0 : -0.04));
    const items = chars.map((ch, i) => { const a = charAnim(i, chars.length, u, it.dur, it); return { c: ch.c, x: x + ch.x, y: y + ch.y + a.dy * size, s: a.s, r: a.r + (it.rot ?? 0), a: a.a }; });
    huazi(items, { size, font: it.font, fill: col(it.fill, "a"), fill2: it.fill2 ? P[it.fill2] : null, split: it.split ?? 0.1, gloss: it.gloss ?? true, depth: it.depth, rimInk: it.rim === "ink" });
    if (it.sparkles) sparkles(x, y, size * chars.length * 0.55, size * 0.9, u, hashStr(it.text));
  };
  T.vertical = (it, u) => {
    const [x, y] = px(it), size = it.size * U, chars = layout(it.text, it.font, size, true);
    const items = chars.map((ch, i) => { const a = charAnim(i, chars.length, u, it.dur, { stagger: 0.08, drop: 0.6, wave: 0, tilt: 0.03 }); return { c: ch.c, x: x + (i % 2 ? 4 : -4) * U, y: y + ch.y + a.dy * size, s: a.s, r: a.r * 0.5, a: a.a }; });
    huazi(items, { size, font: it.font, fill: col(it.fill, "paper"), line: P.ink, rim: col(it.rimFill, "b"), depth: 0.06, outer: 0.14, inner: 0.06 });
  };
  T.marks = (it, u) => {
    const size = it.size * U, [x, y] = px(it), gap = it.gap ?? 0.22;
    it.marks.forEach((m, k) => {
      const ui = u - k * gap; if (ui <= 0) return;
      const s = spring(ui, 15, 7) * exitK(it, u, 0.15), rock = Math.sin(ui * 5 + k) * 0.12 + (m.r ?? 0);
      huazi([{ c: m.c ?? it.c, x: x + (m.dx ?? 0) * Math.min(W, H), y: y + (m.dy ?? 0) * Math.min(W, H) + Math.sin(ui * 3.4 + k) * 6 * U * R.idle, s: s * (m.s ?? 1), r: rock, a: 1 }],
        { size, font: it.font, fill: P[m.fill ?? ["b", "a", "c"][k % 3]], depth: 0.07, gloss: true, rimInk: it.rim === "ink" });
    });
  };
  T.whisper = (it, u) => {
    const [x, y] = px(it), size = it.size * U, al = u > it.dur - 0.2 ? clamp((it.dur - u) / 0.2) : clamp(u / 0.12);
    const shown = Math.floor(clamp((u - 0.15) * (it.cps ?? 14), 0, 999));
    g.save(); g.globalAlpha = al; g.textAlign = "left"; g.textBaseline = "alphabetic"; g.lineJoin = "round";
    const line = (txt, yy, sz, fill) => { g.font = fontOf(it.font, sz); g.lineWidth = sz * 0.26; g.strokeStyle = P.ink; g.strokeText(txt, x, yy); g.fillStyle = fill; g.fillText(txt, x, yy); return g.measureText(txt).width; };
    let kw = 0;
    if (it.kicker) kw = line(it.kicker, y - size * 1.2, size * (it.font === "latin" ? 0.8 : 0.72), P[it.kickerFill ?? "c"]);
    g.font = fontOf(it.font, size); const fullW = g.measureText(it.text).width;
    line([...it.text].slice(0, shown).join(""), y, size, P.paper);
    g.restore();
    reg(x - size * 0.15, y - size * 1.2 - size * 0.8, Math.max(kw, fullW) + size * 0.3, size * 2.2);
  };
  T.badge = (it, u) => {
    const [x, y] = px(it), size = it.size * U;
    g.font = fontOf(it.font, size);
    const tw = g.measureText(it.text).width, w = tw + size * 2.1, h = size * 1.5;
    const k = backOut(u / 0.32, 1.6), e = u - (it.dur - 0.2), ox = (1 - k) * -W * 0.8 + (e > 0 ? easeIn(e / 0.2) * W : 0);
    const squash = 1 + Math.max(0, Math.sin(clamp((u - 0.3) / 0.16) * Math.PI)) * 0.08;
    g.save(); g.translate(x + ox, y); g.rotate(it.rot ?? -0.07); g.scale(squash, 1 / squash);
    roundRect(-w / 2, -h / 2, w, h, h * 0.18); sticker(col(it.fill, "c"), 9 * U, 4.5 * U, 9 * U);
    g.save(); roundRect(-w / 2, -h / 2, w, h, h * 0.18); g.clip(); g.fillStyle = P.ink;
    const step = h * 0.42, off = (u * 60 * U) % (step * 2);
    for (let sx = -w / 2 - h * 2 + off; sx < w / 2 + h; sx += step * 2) for (const [ya, yb] of [[-h / 2, -h / 2 + h * 0.16], [h / 2 - h * 0.16, h / 2]]) { g.beginPath(); g.moveTo(sx, ya); g.lineTo(sx + step, ya); g.lineTo(sx + step - h * 0.5, yb); g.lineTo(sx - h * 0.5, yb); g.fill(); }
    g.restore();
    const tx = -w / 2 + size * 0.85, ts = size * 0.5;
    g.beginPath(); g.moveTo(tx, -ts); g.lineTo(tx + ts * 1.1, ts * 0.85); g.lineTo(tx - ts * 1.1, ts * 0.85); g.closePath();
    g.lineJoin = "round"; g.lineWidth = 5 * U; g.fillStyle = col(it.icon, "b"); g.fill(); g.strokeStyle = P.ink; g.stroke();
    g.fillStyle = P.paper; g.font = fontOf("impact", ts * 1.3); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("!", tx, ts * 0.12);
    g.textAlign = "left"; g.font = fontOf(it.font, size); g.lineWidth = size * 0.16; g.strokeStyle = P.ink; g.strokeText(it.text, -w / 2 + size * 1.55, size * 0.04);
    g.fillStyle = P.paper; g.fillText(it.text, -w / 2 + size * 1.55, size * 0.04);
    g.restore();
    reg(x - w / 2 - 12 * U, y - h / 2 - 16 * U, w + 30 * U, h + 36 * U);
  };
  T.burst = (it, u) => {
    const [x, y] = px(it), size = it.size * U, out = exitK(it, u, 0.16), k = spring(u, 15, 6.5) * out;
    g.font = fontOf(it.font, size);
    const tw = g.measureText(it.text).width, R0 = (tw * 0.5 + size * 0.42) * (it.radius ?? 1);
    g.save(); g.translate(x, y); g.rotate((it.rot ?? -0.08) + (1 - clamp(u / 0.3)) * 0.4); g.scale(k, k);
    burstPath(R0, R0 * 0.72, it.points ?? 13, 3 + (Math.floor(u * 15) % 3));
    sticker(col(it.fill, "a"), 10 * U, 5 * U, 14 * U);
    g.restore();
    const chars = layout(it.text, it.font, size, false, -0.06);
    const items = chars.map((ch, i) => { const a = charAnim(i, chars.length, u - 0.08, it.dur - 0.08, { stagger: 0.04, drop: 0.2, wave: 0.07, tilt: 0.06 }); return { c: ch.c, x: x + ch.x * k, y: y + ch.y + a.dy * size, s: a.s * out, r: a.r + (it.rot ?? -0.08), a: a.a }; });
    const saved = BOXES; BOXES = null;
    huazi(items, { size, font: it.font, fill: col(it.textFill, "paper"), fill2: it.textFill2 ? P[it.textFill2] : null, depth: 0.1, gloss: false });
    BOXES = saved;
    reg(x - R0 * 1.25, y - R0 * 0.95, R0 * 2.5, R0 * 1.9);
  };
  T.ticket = (it, u) => {
    const [x, y] = px(it), size = it.size * U;
    g.font = fontOf(it.font, size);
    const tw = g.measureText(it.text).width, w = tw + size * 1.9, h = size * 1.75, nr = h * 0.16, rot = it.rot ?? 0.06;
    const k = 1 + (1 - spring(u, 16, 9)) * 0.6, lift = clamp(1 - u / 0.18), out = exitK(it, u, 0.2);
    g.save(); g.translate(x, y); g.rotate(rot + lift * 0.25); g.scale(k * out, k * out); g.globalAlpha = clamp(u / 0.06);
    const path = () => { const x0 = -w / 2, y0 = -h / 2, r = h * 0.12; g.beginPath(); g.moveTo(x0 + r, y0); g.lineTo(w / 2 - r, y0); g.arcTo(w / 2, y0, w / 2, y0 + r, r); g.lineTo(w / 2, -nr); g.arc(w / 2, 0, nr, -Math.PI / 2, Math.PI / 2, true); g.lineTo(w / 2, h / 2 - r); g.arcTo(w / 2, h / 2, w / 2 - r, h / 2, r); g.lineTo(x0 + r, h / 2); g.arcTo(x0, h / 2, x0, h / 2 - r, r); g.lineTo(x0, nr); g.arc(x0, 0, nr, Math.PI / 2, -Math.PI / 2, true); g.lineTo(x0, y0 + r); g.arcTo(x0, y0, x0 + r, y0, r); g.closePath(); };
    path(); sticker(P.paper, 8 * U, 4 * U, (8 + lift * 26) * U);
    const perf = w / 2 - size * 0.95;
    g.save(); path(); g.clip(); g.fillStyle = col(it.fill, "c"); g.fillRect(-w / 2, -h / 2, perf + w / 2, h); g.restore();
    g.strokeStyle = P.ink; g.lineWidth = 3.5 * U; g.setLineDash([9 * U, 8 * U]); g.beginPath(); g.moveTo(perf, -h / 2 + 10 * U); g.lineTo(perf, h / 2 - 10 * U); g.stroke(); g.setLineDash([]);
    g.save(); g.translate(perf + size * 0.47, 0); g.rotate(Math.PI / 2); g.fillStyle = P.ink; g.font = `700 ${size * 0.26}px "Archivo"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.stub ?? "No.01", 0, 0); g.restore();
    // the words travel with the ticket from the first frame (never a blank ticket), then settle with a bounce
    const chars = layout(it.text, it.font, size, false, it.font === "latin" ? 0 : -0.03), cx = -size * 0.48;
    const items = chars.map((ch, i) => { const a = charAnim(i, chars.length, u + 0.3, it.dur + 0.3, { stagger: 0.02, drop: 0.15, wave: 0.04, tilt: 0.04 }); return { c: ch.c, x: cx + ch.x, y: ch.y + a.dy * size, s: a.s, r: a.r, a: 1 }; });
    const saved = BOXES; BOXES = null;
    huazi(items, { size, font: it.font, fill: col(it.textFill, "b"), fill2: it.textFill2 ? P[it.textFill2] : null, depth: 0.08, gloss: true });
    BOXES = saved;
    g.restore();
    reg(x - w / 2 - 14 * U, y - h / 2 - 14 * U - Math.abs(Math.sin(rot)) * w / 2, w + 36 * U, h + 40 * U + Math.abs(Math.sin(rot)) * w);
  };
  T.stamp = (it, u) => {
    const [x, y] = px(it), size = it.size * U, R0 = size * 1.25, out = exitK(it, u, 0.2);
    const k = (1 + (1 - easeOut(u / 0.14)) * 1.2) * out, al = clamp(u / 0.06) * 0.92;
    g.save(); g.globalAlpha = al; g.translate(x, y); g.rotate(it.rot ?? -0.25); g.scale(k, k);
    // paper disc under the ink so the stamp reads on any footage
    g.beginPath(); g.arc(0, 0, R0 * 1.08, 0, 6.283); g.fillStyle = P.paper; g.globalAlpha = al * 0.88; g.fill(); g.globalAlpha = al;
    g.strokeStyle = g.fillStyle = col(it.fill, "b"); g.lineWidth = 7 * U;
    g.beginPath(); g.arc(0, 0, R0, 0, 6.283); g.stroke(); g.lineWidth = 3 * U; g.beginPath(); g.arc(0, 0, R0 * 0.82, 0, 6.283); g.stroke();
    g.font = fontOf(it.font, size * (([...it.text].length > 3) ? 0.62 : 0.8)); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.text, 0, size * 0.05);
    if (it.ring) { g.font = `800 ${size * 0.24}px "Archivo"`; const cs = [...it.ring]; cs.forEach((c, i) => { const ang = -Math.PI * 0.85 + (i / Math.max(1, cs.length - 1)) * Math.PI * 0.7; g.save(); g.rotate(ang + Math.PI / 2); g.fillText(c, 0, -R0 * 0.91 + size * 0.05); g.restore(); }); }
    g.restore();
    reg(x - R0 * 1.1, y - R0 * 1.1, R0 * 2.2, R0 * 2.2);
  };
  T.nametag = (it, u) => {
    const [x, y] = px(it), size = it.size * U, out = exitK(it, u, 0.2), kp = backOut(u / 0.3) * out;
    let minX = x, maxX = x;
    if (it.kicker) {
      g.save(); g.translate(x - size * 0.6, y - size * 0.98); g.rotate(-0.06); g.scale(kp, kp);
      g.font = fontOf("bold", size * 0.42); const kw = g.measureText(it.kicker).width + size * 0.55;
      roundRect(-kw / 2, -size * 0.3, kw, size * 0.6, size * 0.3); sticker(col(it.kickerFill, "b"), 6 * U, 3.5 * U, 6 * U);
      g.fillStyle = P.paper; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.kicker, 0, size * 0.02); g.restore();
      minX = Math.min(minX, x - size * 0.6 - kw / 2);
    }
    const saved = BOXES; BOXES = null;
    T.pop({ ...it, fill: it.fill ?? "a", rot: -0.05, sparkles: false, fill2: null }, u - 0.12);
    BOXES = saved;
    g.font = fontOf(it.font, size); const nw = g.measureText(it.text).width; minX = Math.min(minX, x - nw / 2 - size * 0.3); maxX = Math.max(maxX, x + nw / 2 + size * 0.3);
    if (it.sub) {
      const su = u - 0.45, ks = backOut(su / 0.3) * out;
      g.font = fontOf("slant", size * 0.44); const sw = g.measureText(it.sub).width + size * 0.7;
      if (su > 0) {
        g.save(); g.translate(x + size * 0.5, y + size * 0.9); g.rotate(-0.05); g.scale(ks, ks);
        g.beginPath(); g.moveTo(-sw / 2, -size * 0.29); g.lineTo(sw / 2, -size * 0.29); g.lineTo(sw / 2 - size * 0.16, 0); g.lineTo(sw / 2, size * 0.29); g.lineTo(-sw / 2, size * 0.29); g.lineTo(-sw / 2 + size * 0.16, 0); g.closePath();
        sticker(col(it.subFill, "c"), 6 * U, 3.5 * U, 6 * U);
        g.fillStyle = P.ink; g.font = fontOf("slant", size * 0.44); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.sub, 0, size * 0.02); g.restore();
      }
      maxX = Math.max(maxX, x + size * 0.5 + sw / 2);
    }
    reg(minX, y - size * 1.4, maxX - minX + 10 * U, size * 2.75);
  };
  T.callout = (it, u) => {
    const [ax, ay] = [it.axOut * W, it.ayOut * H], [x, y] = px(it), size = it.size * U, out = exitK(it, u);
    const kd = backOut(u / 0.2) * out, kl = easeOut((u - 0.08) / 0.22) * out;
    g.save(); g.lineCap = "round";
    if (kl > 0) { const ex = lerp(ax, x, kl), ey = lerp(ay, y, kl); g.lineWidth = 11 * U; g.strokeStyle = P.paper; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke(); g.lineWidth = 4.5 * U; g.strokeStyle = P.ink; g.stroke(); }
    g.beginPath(); g.arc(ax, ay, 14 * U * kd, 0, 6.283); g.fillStyle = P.paper; g.fill(); g.lineWidth = 5 * U; g.strokeStyle = P.ink; g.stroke();
    g.restore();
    const kp = backOut((u - 0.22) / 0.26, 1.7) * out;
    g.font = fontOf(it.font, size); const w = g.measureText(it.text).width + size * 0.9, h = size * 1.45;
    if (kp > 0) {
      g.save(); g.translate(x, y); g.rotate(it.rot ?? -0.04); g.scale(kp, kp);
      roundRect(-w / 2, -h / 2, w, h, h * 0.22); sticker(col(it.fill, "paper"), 7 * U, 4 * U, 8 * U);
      g.fillStyle = col(it.textFill, "ink"); g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(it.text, 0, size * 0.04);
      g.restore();
    }
    reg(x - w / 2 - 10 * U, y - h / 2 - 10 * U, w + 24 * U, h + 26 * U);
  };
  T.stars = (it, u) => {
    const [x, y] = px(it), size = it.size * U, m = it.of ?? 5, n = it.score, out = exitK(it, u, 0.2);
    g.font = fontOf(it.font, size * 0.62);
    const lw = it.label ? g.measureText(it.label).width + size * 0.55 : 0, sw = size * 1.05, w = lw + m * sw + size * 0.55, h = size * 1.4;
    const k = backOut(u / 0.28) * out;
    g.save(); g.translate(x, y); g.rotate(it.rot ?? 0.03); g.scale(k, k);
    roundRect(-w / 2, -h / 2, w, h, h / 2); sticker(P.paper, 7 * U, 4 * U, 8 * U);
    if (it.label) { g.fillStyle = P.ink; g.textBaseline = "middle"; g.fillText(it.label, -w / 2 + size * 0.42, size * 0.03); }
    for (let i = 0; i < m; i++) {
      const cx = -w / 2 + lw + size * 0.28 + sw * (i + 0.5), ks = i < n ? spring(u - 0.25 - i * 0.12, 16, 7) : 1;
      g.save(); g.translate(cx, 0); g.scale(ks, ks); g.beginPath();
      for (let j = 0; j < 10; j++) { const a = -Math.PI / 2 + (j * Math.PI) / 5, r = j % 2 ? size * 0.2 : size * 0.44; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.lineJoin = "round"; g.lineWidth = 4 * U; g.fillStyle = i < n ? col(it.fill, "a") : P.paper; g.fill(); g.strokeStyle = P.ink; g.stroke(); g.restore();
    }
    g.restore();
    reg(x - w / 2 - 10 * U, y - h / 2 - 12 * U, w + 24 * U, h + 26 * U);
  };
  T.pin = (it, u) => {
    const [x, y] = px(it), size = it.size * U, out = exitK(it, u, 0.2), drop = (1 - easeOut(u / 0.25)) * -size * 2.2, kp = clamp(u / 0.05) * out;
    g.save(); g.translate(x, y + drop); g.scale(kp, kp);
    const r = size * 0.48; g.beginPath(); g.arc(0, -r * 1.25, r, Math.PI * 0.82, Math.PI * 2.18); g.lineTo(0, 0); g.closePath();
    sticker(col(it.fill, "b"), 6 * U, 4 * U, 6 * U);
    g.beginPath(); g.arc(0, -r * 1.25, r * 0.38, 0, 6.283); g.fillStyle = P.paper; g.fill(); g.lineWidth = 3 * U; g.strokeStyle = P.ink; g.stroke();
    g.restore();
    g.font = fontOf(it.font, size * 0.66); const w = g.measureText(it.text).width + size * 0.75, h = size * 1.02;
    const kt = backOut((u - 0.2) / 0.3) * out;
    if (kt > 0) {
      g.save(); g.translate(x + size * 0.7, y - size * 0.62); g.rotate(it.rot ?? -0.03); g.scale(kt, kt);
      roundRect(0, -h / 2, w, h, h * 0.2); sticker(P.paper, 6 * U, 4 * U, 7 * U);
      g.fillStyle = P.ink; g.textBaseline = "middle"; g.fillText(it.text, size * 0.37, size * 0.03);
      if (it.sub) { g.font = `800 ${size * 0.42}px "Archivo"`; const sw = g.measureText(it.sub).width + size * 0.45; roundRect(size * 0.2, h / 2 - size * 0.06, sw, size * 0.6, size * 0.12); g.fillStyle = P.ink; g.fill(); g.fillStyle = P.paper; g.fillText(it.sub, size * 0.42, h / 2 + size * 0.25); }
      g.restore();
    }
    reg(x - size * 0.6, y - size * 1.6, w + size * 1.5, size * 2.3);
  };
  T.subtitle = (it, u) => {
    const [x, y] = px(it), size = it.size * U, al = clamp(u / 0.08) * (u > it.dur - 0.08 ? clamp((it.dur - u) / 0.08) : 1);
    g.save(); g.globalAlpha = al; g.font = fontOf(it.font, size); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
    g.lineWidth = size * 0.2; g.strokeStyle = P.ink; g.strokeText(it.text, x, y); g.fillStyle = P.paper; g.fillText(it.text, x, y);
    const w = g.measureText(it.text).width; g.restore();
    reg(x - w / 2 - size * 0.2, y - size * 0.7, w + size * 0.4, size * 1.4);
  };
  T.bug = (it, u) => {
    const [x, y] = px(it), size = it.size * U, k = backOut(u / 0.35);
    g.save(); g.translate(x, y); g.scale(k, k);
    g.font = fontOf("bold", size); const w = g.measureText(it.text).width + size * 0.9;
    roundRect(0, -size * 0.75, w, size * 1.5, size * 0.75); sticker(P.paper, 5 * U, 4 * U, 6 * U);
    g.fillStyle = P.ink; g.textBaseline = "middle"; g.fillText(it.text, size * 0.45, size * 0.04);
    let ew = 0;
    if (it.ep) {
      g.save(); g.translate(w + size * 0.25, size * 0.05); g.rotate(0.08);
      g.font = `800 ${size * 0.72}px "Archivo"`; ew = g.measureText(it.ep).width + size * 0.5;
      roundRect(0, -size * 0.52, ew, size * 1.04, size * 0.22); sticker(P.b, 4 * U, 3 * U, 4 * U);
      g.fillStyle = P.paper; g.fillText(it.ep, size * 0.25, size * 0.04); g.restore();
    }
    g.restore();
    reg(x - 6 * U, y - size * 0.85, w + ew + size * 0.5, size * 1.75);
  };

  // ---------- small sticker library (drawn in code) ----------
  const STK = {
    battery(s, u, it) { // charging battery; level animates to it.value (0–1)
      const w = s * 1.5, h = s * 0.78, lv = clamp(it.value ?? 0.15) * easeOut(u / 0.8);
      roundRect(-w / 2, -h / 2, w, h, h * 0.18); sticker(P.paper, 6 * U, 5 * U, 7 * U);
      g.fillStyle = P.ink; g.fillRect(w / 2 + 2 * U, -h * 0.2, s * 0.12, h * 0.4);
      g.fillStyle = lv < 0.25 ? P.b : P.c; g.fillRect(-w / 2 + 9 * U, -h / 2 + 9 * U, (w - 18 * U) * Math.max(0.04, lv), h - 18 * U);
      if ((it.charging ?? true) && Math.floor(u * 3) % 2 === 0) { g.fillStyle = P.a; g.beginPath(); g.moveTo(s * 0.05, -h * 0.42); g.lineTo(-s * 0.16, s * 0.04); g.lineTo(0, s * 0.04); g.lineTo(-s * 0.05, h * 0.42); g.lineTo(s * 0.18, -s * 0.06); g.lineTo(0, -s * 0.06); g.closePath(); g.fill(); g.lineWidth = 3 * U; g.strokeStyle = P.ink; g.stroke(); }
    },
    meter(s, u, it) { // gauge with a needle that swings to it.value (0–1)
      const r = s * 0.8, v = clamp(it.value ?? 0.85);
      g.beginPath(); g.arc(0, s * 0.25, r, Math.PI, 0); g.closePath(); sticker(P.paper, 6 * U, 5 * U, 7 * U);
      [[0, 0.33, "c"], [0.33, 0.66, "a"], [0.66, 1, "b"]].forEach(([a, b, k]) => { g.beginPath(); g.arc(0, s * 0.25, r * 0.78, Math.PI + a * Math.PI, Math.PI + b * Math.PI); g.lineWidth = r * 0.22; g.strokeStyle = P[k]; g.stroke(); });
      const ang = Math.PI + Math.PI * lerp(0.05, v, spring(u, 12, 5)) + Math.sin(u * 30) * 0.03;
      g.lineCap = "round"; g.lineWidth = 7 * U; g.strokeStyle = P.ink; g.beginPath(); g.moveTo(0, s * 0.25); g.lineTo(Math.cos(ang) * r * 0.85, s * 0.25 + Math.sin(ang) * r * 0.85); g.stroke();
      g.beginPath(); g.arc(0, s * 0.25, 9 * U, 0, 6.283); g.fillStyle = P.ink; g.fill();
    },
    heart(s, u) { const b = 1 + Math.max(0, Math.sin(u * 9)) * 0.12; g.scale(b, b); g.beginPath(); g.moveTo(0, s * 0.55); g.bezierCurveTo(-s * 1.1, -s * 0.1, -s * 0.55, -s * 0.85, 0, -s * 0.35); g.bezierCurveTo(s * 0.55, -s * 0.85, s * 1.1, -s * 0.1, 0, s * 0.55); g.closePath(); sticker(P.b, 6 * U, 5 * U, 7 * U); },
    sweat(s, u) { const d = (u * 0.6) % 1 * s * 0.25; g.translate(0, d); g.beginPath(); g.moveTo(0, -s * 0.7); g.bezierCurveTo(s * 0.55, -s * 0.05, s * 0.45, s * 0.55, 0, s * 0.55); g.bezierCurveTo(-s * 0.45, s * 0.55, -s * 0.55, -s * 0.05, 0, -s * 0.7); g.closePath(); sticker(P.c, 6 * U, 5 * U, 7 * U); },
    anger(s, u) { const p = 1 + Math.abs(Math.sin(u * 10)) * 0.12; g.scale(p, p); for (let q = 0; q < 4; q++) { g.save(); g.rotate((q * Math.PI) / 2); g.beginPath(); g.moveTo(s * 0.18, -s * 0.62); g.quadraticCurveTo(s * 0.18, -s * 0.18, s * 0.62, -s * 0.18); g.lineCap = "round"; g.lineWidth = s * 0.3; g.strokeStyle = P.paper; g.stroke(); g.lineWidth = s * 0.17; g.strokeStyle = P.b; g.stroke(); g.restore(); } },
    bulb(s, u) {
      const on = Math.floor(u * 4) % 2 === 0 || u > 0.8;
      if (on) for (let q = 0; q < 7; q++) { const a = -Math.PI / 2 + (q - 3) * 0.42; g.lineCap = "round"; g.lineWidth = 7 * U; g.strokeStyle = P.ink; g.beginPath(); g.moveTo(Math.cos(a) * s * 0.85, -s * 0.15 + Math.sin(a) * s * 0.85); g.lineTo(Math.cos(a) * s * 1.1, -s * 0.15 + Math.sin(a) * s * 1.1); g.stroke(); }
      g.beginPath(); g.arc(0, -s * 0.15, s * 0.55, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(s * 0.22, s * 0.6); g.lineTo(-s * 0.22, s * 0.6); g.closePath(); sticker(on ? P.a : P.paper, 6 * U, 5 * U, 7 * U);
      g.fillStyle = P.ink; g.fillRect(-s * 0.24, s * 0.62, s * 0.48, s * 0.2);
    },
    check(s) { g.beginPath(); g.arc(0, 0, s * 0.75, 0, 6.283); sticker(P.c, 6 * U, 5 * U, 7 * U); g.lineCap = "round"; g.lineJoin = "round"; g.lineWidth = s * 0.2; g.strokeStyle = P.ink; g.beginPath(); g.moveTo(-s * 0.35, 0); g.lineTo(-s * 0.08, s * 0.28); g.lineTo(s * 0.4, -s * 0.3); g.stroke(); },
    cross(s) { g.beginPath(); g.arc(0, 0, s * 0.75, 0, 6.283); sticker(P.b, 6 * U, 5 * U, 7 * U); g.lineCap = "round"; g.lineWidth = s * 0.2; g.strokeStyle = P.paper; g.beginPath(); g.moveTo(-s * 0.3, -s * 0.3); g.lineTo(s * 0.3, s * 0.3); g.moveTo(s * 0.3, -s * 0.3); g.lineTo(-s * 0.3, s * 0.3); g.stroke(); },
    arrow(s, u, it) { const b = Math.sin(u * 8) * s * 0.12; g.rotate(it.angle ?? 0); g.translate(b, 0); g.beginPath(); g.moveTo(-s * 0.8, -s * 0.2); g.lineTo(s * 0.15, -s * 0.2); g.lineTo(s * 0.15, -s * 0.5); g.lineTo(s * 0.8, 0); g.lineTo(s * 0.15, s * 0.5); g.lineTo(s * 0.15, s * 0.2); g.lineTo(-s * 0.8, s * 0.2); g.closePath(); sticker(P.a, 6 * U, 5 * U, 7 * U); },
  };
  T.sticker = (it, u) => {
    const [x, y] = px(it), s = it.size * U * 0.7, k = spring(u, 15, 7) * exitK(it, u, 0.18);
    g.save(); g.translate(x, y); g.rotate(it.rot ?? 0); g.scale(k, k); STK[it.kind](s, u, it); g.restore();
    let lw = 0;
    if (it.label) {
      g.save(); g.font = fontOf(it.font, it.size * U * 0.5); lw = g.measureText(it.label).width; g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round";
      g.globalAlpha = clamp((u - 0.15) / 0.15) * exitK(it, u, 0.18); g.lineWidth = it.size * U * 0.1; g.strokeStyle = P.ink; g.strokeText(it.label, x, y + s * 1.25); g.fillStyle = P.paper; g.fillText(it.label, x, y + s * 1.25); g.restore();
    }
    reg(x - Math.max(s * 1.2, lw / 2 + 10 * U), y - s * 1.2, Math.max(s * 2.4, lw + 20 * U), s * 2.4 + (it.label ? it.size * U * 0.6 : 0));
  };

  function sparkles(x, y, rx, ry, u, seed) {
    const r = rng(seed);
    for (let k = 0; k < 5; k++) {
      const a = r() * Math.PI * 2, d = 0.75 + r() * 0.35, ph = r() * 6, sz = (16 + r() * 16) * U;
      const tw = Math.max(0, Math.sin(u * 5 + ph)) * clamp((u - 0.3 - k * 0.07) / 0.15);
      if (tw <= 0) continue;
      g.save(); star4(x + Math.cos(a) * rx * d, y + Math.sin(a) * ry * d, sz * tw); g.lineJoin = "round"; g.lineWidth = 4 * U; g.strokeStyle = P.ink; g.stroke(); g.fillStyle = k % 2 ? P.paper : P.a; g.fill(); g.restore();
    }
  }
  T.sparkle = (it, u) => sparkles(it.x * W, it.y * H, (it.rx ?? 0.3) * W, (it.ry ?? 0.08) * H, u, it.seed ?? 5);
  T.focus = (it, u) => { // 集中线, re-drawn on twos
    const r = rng(17 + Math.floor(u * 15)), cx = it.x * W, cy = it.y * H, n = it.n ?? 70, al = clamp(u / 0.08) * clamp((it.dur - u) / 0.1);
    g.save(); g.globalAlpha = al * (it.alpha ?? 0.8); g.fillStyle = P.ink; const Rm = Math.hypot(W, H);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + r() * 0.05, inner = (it.inner ?? 0.7) * Math.min(W, H) * 0.5 * (0.85 + r() * 0.45), wd = 0.004 + r() * 0.01; g.beginPath(); g.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner); g.lineTo(cx + Math.cos(a - wd) * Rm, cy + Math.sin(a - wd) * Rm); g.lineTo(cx + Math.cos(a + wd) * Rm, cy + Math.sin(a + wd) * Rm); g.fill(); }
    g.restore();
  };

  // ---------- freeze panel and rewind overlay ----------
  function rays(cx, cy, t, n = 22) {
    g.fillStyle = P.rayA; g.fillRect(0, 0, W, H);
    g.fillStyle = P.rayB; const Rm = Math.hypot(W, H), rot = t * 0.35;
    for (let i = 0; i < n; i += 2) { const a0 = (i / n) * Math.PI * 2 + rot, a1 = ((i + 1) / n) * Math.PI * 2 + rot; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a0) * Rm, cy + Math.sin(a0) * Rm); g.lineTo(cx + Math.cos(a1) * Rm, cy + Math.sin(a1) * Rm); g.closePath(); g.fill(); }
    g.fillStyle = P.ink; g.globalAlpha = 0.07; const step = 22 * U;
    for (let yy = step / 2; yy < H; yy += step) for (let xx = step / 2; xx < W; xx += step) { const d = Math.hypot(xx - cx, yy - cy) / (Rm * 0.5), rr = clamp(d - 0.25) * step * 0.32; if (rr > 0.5) { g.beginPath(); g.arc(xx, yy, rr, 0, 6.283); g.fill(); } }
    g.globalAlpha = 1;
  }
  const imgs = new Map();
  const loadImg = (url) => { if (!imgs.has(url)) { const im = new Image(); im.src = url; imgs.set(url, im.decode().then(() => im)); } return imgs.get(url); };
  async function freezePanel(p, t) {
    const im = await loadImg(p.image), u = t - p.out0, k = backOut(clamp(u / 0.22), 1.3);
    const [fx, fy] = p.at ?? [0.5, 0.42];
    rays(W * fx, H * fy, t);
    const r = p.rect, sc = lerp(1, p.inset ?? 0.8, k), tilt = (p.tilt ?? -0.045) * k;
    const pw = r.w * sc, ph = r.h * sc, cx = r.x + r.w / 2, cy = r.y + r.h / 2 + (p.dy ?? -0.03) * H * k;
    g.save(); g.translate(cx, cy); g.rotate(tilt); g.beginPath(); g.rect(-pw / 2, -ph / 2, pw, ph); sticker(P.paper, 14 * U, 0, 18 * U * k);
    g.drawImage(im, r.x, r.y, r.w, r.h, -pw / 2, -ph / 2, pw, ph);
    g.lineWidth = 7 * U; g.strokeStyle = P.ink; g.strokeRect(-pw / 2, -ph / 2, pw, ph); g.restore();
  }
  function rewindOverlay(p, t) {
    const u = t - p.out0, s = 70 * U;
    g.save(); g.globalAlpha = 0.18; g.fillStyle = P.paper; const r = rng(31 + Math.floor(u * 15));
    for (let i = 0; i < 6; i++) g.fillRect(0, r() * H, W, (2 + r() * 5) * U);
    g.globalAlpha = 1; g.translate(W - (S.safe.right + 40 * U) - s * 2.2, S.safe.top + s * 0.9);
    roundRect(0, -s * 0.6, s * 3.6, s * 1.2, s * 0.3); sticker(P.paper, 5 * U, 4 * U, 6 * U);
    g.fillStyle = P.b; for (const ox of [0.35, 0.95]) { g.beginPath(); g.moveTo(s * (ox + 0.55), -s * 0.32); g.lineTo(s * ox, 0); g.lineTo(s * (ox + 0.55), s * 0.32); g.closePath(); g.fill(); }
    g.fillStyle = P.ink; g.font = fontOf("bold", s * 0.6); g.textBaseline = "middle"; g.fillText(S.lang === "en" ? "REWIND" : "倒带", s * 1.65, s * 0.04);
    g.restore();
  }

  // ---------- band texture and corner sticker (9:16 band version of a landscape video) ----------
  function bandDecor(t, active) {
    const B = S.bands;
    g.save(); g.fillStyle = P.ink; g.globalAlpha = 0.05; const step = 26 * U;
    for (const [y0, y1] of [B.top, B.bottom]) for (let yy = y0 + step / 2; yy < y1; yy += step) for (let xx = step / 2 + ((Math.round(yy / step) % 2) * step) / 2; xx < W; xx += step) { g.beginPath(); g.arc(xx, yy, 2.2 * U, 0, 6.283); g.fill(); }
    g.restore();
    const d = B.deco; if (!d) return;
    // fades out (0.2 s) around any caption that sits in the bottom band; a pure function of t
    const dy = d.y * H, busy = items.filter((it) => it.type !== "bug" && it.y * H > B.bottom[0] && it.y * H < B.bottom[1]);
    const gap = busy.reduce((m, it) => Math.min(m, t < it.t0 ? it.t0 - t : t > it.t0 + it.dur ? t - it.t0 - it.dur : 0), 9);
    const alpha = clamp(gap / 0.2);
    if (alpha <= 0) return;
    g.save(); g.globalAlpha = alpha * 0.9; g.translate(d.x * W, dy + Math.sin(t * 2.2) * 5 * U); g.rotate(Math.sin(t * 1.3) * 0.06);
    STK[d.kind](d.size * U * 0.6, t + 2, { value: 0.8, angle: Math.PI });
    g.restore();
  }

  // ---------- frame ----------
  const items = S.items;
  async function render(t) {
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H);
    let drew = false;
    const piece = (S.pieces ?? []).find((p) => t >= p.out0 && t < p.out1);
    if (piece?.kind === "freeze" && piece.style === "panel" && piece.image) { await freezePanel(piece, t); drew = true; }
    if (piece?.kind === "rewind") { rewindOverlay(piece, t); drew = true; }
    const active = items.filter((it) => t >= it.t0 && t <= it.t0 + it.dur);
    if (S.bands && !(piece?.kind === "freeze" && piece.style === "panel")) { bandDecor(t, active); drew = true; }
    for (const it of active) { T[it.type](it, t - it.t0); drew = true; }
    return drew;
  }
  /** Settled boxes: each caption drawn alone at its settle time, extents recorded. */
  function boxes() {
    const out = [];
    for (const it of items) {
      if (["sparkle", "focus"].includes(it.type)) continue;
      const u = Math.min(it.dur * 0.6, 0.9);
      BOXES = []; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, W, H); T[it.type](it, u);
      const b = BOXES; BOXES = null;
      if (!b.length) continue;
      const x0 = Math.min(...b.map((q) => q[0])), y0 = Math.min(...b.map((q) => q[1])), x1 = Math.max(...b.map((q) => q[0] + q[2])), y1 = Math.max(...b.map((q) => q[1] + q[3]));
      out.push({ id: it.id, box: [x0, y0, x1 - x0, y1 - y0] });
    }
    g.clearRect(0, 0, W, H);
    return out;
  }
  const families = ["Douyin Sans", "ZCOOL KuaiLe", "ZCOOL QingKe HuangYou", "Smiley Sans", "Ma Shan Zheng", "Archivo"];
  const sample = items.map((i) => [i.text, i.kicker, i.sub, i.label, i.c, i.stub, i.ep, ...(i.marks ?? []).map((m) => m.c)].filter(Boolean).join("")).join("") + "?!？！倒带REWINDNo.0123456789";
  const ready = Promise.all(families.map((f) => document.fonts.load(`40px "${f}"`, sample))).then(() => Promise.all((S.pieces ?? []).filter((p) => p.image).map((p) => loadImg(p.image)))).then(() => true);
  window.__stage = { render, boxes, ready };
})();
