// Flip-board render page: four mechanical sign looks drawn in Canvas 2D, deterministic per time t.
// The sign is drawn on a "world" canvas (a lit wall with the object on it), then a camera films it:
//   push          : locked-off tripod with a slow push-in (default)
//   locked        : locked-off, no move
//   three-quarter : the wall seen at an angle (exact plane projection, drawn in vertical strips),
//                   with a slow push and a small drift in angle
import { DRUM_52, drumOf, restOf, planScene, cellAt, FALL, rng, prismTurn, plateAngle, SPLIT, cellText } from './mechanics.mjs';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const rgba = (h, a) => { const [r, g, b] = hex(h); return `rgba(${r},${g},${b},${a})`; };
const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
const lum = (h) => { const [r, g, b] = hex(h).map((v) => v / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ease = (u) => (u <= 0 ? 0 : u >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * u));

function grainTile(size, seed, amt = 1) {
  const c = mk(size, size), g = c.getContext('2d'), d = g.createImageData(size, size), r = rng(seed);
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255 * amt; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0); return c;
}
function mottle(w, h, seed, cells = 18) {
  const s = mk(Math.max(2, cells * (w / h)), cells), g = s.getContext('2d'), d = g.createImageData(s.width, s.height), r = rng(seed);
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (r() - 0.5) * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  g.putImageData(d, 0, 0);
  const c = mk(w, h), G = c.getContext('2d'); G.imageSmoothingQuality = 'high'; G.filter = `blur(${Math.round(h / cells / 2)}px)`; G.drawImage(s, -20, -20, w + 40, h + 40); return c;
}
function overlay(g, tile, x, y, w, h, alpha, mode = 'overlay') {
  g.save(); g.globalAlpha = alpha; g.globalCompositeOperation = mode; g.fillStyle = g.createPattern(tile, 'repeat'); g.fillRect(x, y, w, h); g.restore();
}

export class FB {
  constructor(canvas, W, H) {
    this.c = canvas; canvas.width = W; canvas.height = H; this.W = W; this.H = H; this.out = canvas.getContext('2d');
    this.grain = grainTile(256, 3, 0.55);
  }

  // scene: one normalised scene; o: { palette, camera, speed, fps, accentChars }
  init(scene, o = {}) {
    this.s = scene; this.o = o; this.P = o.palette;
    this.fps = o.fps ?? 30;
    const cam = this.camMode = scene.camera ?? o.camera ?? 'push';
    // world size: overscan for the push-in, a wider plane for the angled view
    this.Z = cam === 'three-quarter' ? 1.05 : 1.07;
    const k = cam === 'three-quarter' ? 1.3 : this.Z;
    // the angled view sees past the board on its far side: give the wall plane room to cover the frame
    this.WW = Math.round(this.W * (cam === "three-quarter" ? 1.9 : k)); this.HH = Math.round(this.H * (cam === "three-quarter" ? 1.6 : k));
    this.world = mk(this.WW, this.HH); this.g = this.world.getContext('2d');
    this.plan = planScene(scene, { W: this.W, H: this.H, speed: o.speed ?? 'real' });
    this.wall = this.makeWall();
    const look = scene.look;
    this.fit = cam === 'three-quarter' ? { w: 0.8, h: 0.8 } : { w: SPLIT.fitW, h: SPLIT.fitH };
    this.k = k;
    if (look === 'splitflap') this.initSplit();
    if (look === 'felt') this.initFelt();
    if (look === 'trivision') this.initTri();
    if (look === 'enamel') this.initEnamel();
    this.setupCamera();
    return { duration: this.plan.duration, events: this.plan.events, pages: this.plan.pages, measures: this.measure(), look };
  }
  capture(q = 0.93, type = 'image/jpeg') { return this.c.toDataURL(type, q); }

  // ---------------------------------------------------------------- camera
  setupCamera() {
    const b = this.box; // the object's box in world px
    this.bc = [b.x + b.w / 2, b.y + b.h / 2];
    if (this.camMode !== 'three-quarter') return;
    // yaw about a vertical axis through the board centre, left side nearer the lens
    const f = (this.focal = Math.max(b.w, b.h) * 1.7), th = this.yaw(0);
    const X = (x) => (f * x * Math.cos(th)) / (f + x * Math.sin(th)), K = (x) => f / (f + x * Math.sin(th));
    const xl = X(-b.w / 2), xr = X(b.w / 2), hl = b.h * K(-b.w / 2);
    this.s34 = Math.min((this.W * 0.86) / (xr - xl), (this.H * 0.76) / hl);
    this.off34 = -(xl + xr) / 2;
  }
  yaw(u) { return ((this.s.yaw ?? 24) - 5 * u) * Math.PI / 180; }
  zoomAt(t) {
    const u = Math.min(1, Math.max(0, t / Math.max(1, this.plan.duration))), a = 0.15;
    if (this.camMode === 'locked') return (1 + this.Z) / 2;
    // a dolly push: eases in, then keeps a steady speed to the cut (it never stops, so holds stay alive)
    const g = u < a ? (u * u) / (2 * a) / (1 - a / 2) : (u - a / 2) / (1 - a / 2);
    return 1 + (this.Z - 1) * g;
  }
  project(t) {
    const o = this.out, W = this.W, H = this.H;
    o.setTransform(1, 0, 0, 1, 0, 0); o.fillStyle = this.P.wall; o.fillRect(0, 0, W, H);
    const z = this.zoomAt(t);
    if (this.camMode !== 'three-quarter') {
      const sc = z / this.Z; o.imageSmoothingQuality = 'high';
      o.drawImage(this.world, W / 2 - this.bc[0] * sc, H / 2 - this.bc[1] * sc, this.WW * sc, this.HH * sc);
      return;
    }
    const u = Math.min(1, t / Math.max(1, this.plan.duration)), th = this.yaw(u), f = this.focal, s = this.s34 * z, sn = Math.sin(th), cs = Math.cos(th);
    const [cx0, cy0] = this.bc, step = 2;
    for (let px = 0; px < W; px += step) {
      const Xa = (px - W / 2) / s - this.off34, Xb = (px + step - W / 2) / s - this.off34;
      const den0 = f * cs - Xa * sn, den1 = f * cs - Xb * sn; if (den0 <= 0 || den1 <= 0) continue;
      const xa = (Xa * f) / den0, xb = (Xb * f) / den1, k = (f / (f + ((xa + xb) / 2) * sn)) * s;
      const wx = cx0 + xa, ww = xb - xa; if (wx + ww < 0 || wx > this.WW) continue;
      o.drawImage(this.world, wx, 0, ww, this.HH, px, H / 2 - cy0 * k, step + 0.75, this.HH * k);
    }
  }
  // world px -> output px (approximate for the angled view; used for probes and type size)
  toOut(x, y, t) {
    const z = this.zoomAt(t);
    if (this.camMode !== 'three-quarter') { const sc = z / this.Z; return [this.W / 2 + (x - this.bc[0]) * sc, this.H / 2 + (y - this.bc[1]) * sc, sc]; }
    const u = Math.min(1, t / Math.max(1, this.plan.duration)), th = this.yaw(u), f = this.focal, s = this.s34 * z, dx = x - this.bc[0], k = f / (f + dx * Math.sin(th));
    return [this.W / 2 + (dx * Math.cos(th) * k + this.off34) * s, this.H / 2 + (y - this.bc[1]) * k * s, k * s];
  }
  // smallest on-screen scale a piece of text at world x gets during the scene
  minScaleAt(x) {
    let m = Infinity; for (const t of [0, this.plan.duration * 0.5, this.plan.duration]) m = Math.min(m, this.toOut(x, this.bc[1], t)[2]); return m;
  }

  makeWall() {
    const W = this.WW, H = this.HH, c = mk(W, H), g = c.getContext('2d'), P = this.P;
    g.fillStyle = P.wall; g.fillRect(0, 0, W, H);
    overlay(g, mottle(W, H, 21, 9), 0, 0, W, H, 0.10, 'soft-light');
    overlay(g, mottle(W, H, 22, 40), 0, 0, W, H, 0.07, 'soft-light');
    overlay(g, this.grain, 0, 0, W, H, 0.10, 'soft-light');
    // the room light falls off toward the floor (a lamp above the frame)
    const lg = g.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, 'rgba(255,255,255,0.05)'); lg.addColorStop(1, 'rgba(0,0,0,0.07)'); g.fillStyle = lg; g.fillRect(0, 0, W, H);
    return c;
  }

  // ---------------------------------------------------------------- split-flap
  initSplit() {
    this.s = this.plan.scene;   // a tall frame may have re-broken a message board's rows
    const s = this.s, P = this.P, WW = this.WW, HH = this.HH, grid = this.plan.grid, short = Math.min(this.W, this.H);
    const lines = grid.lines, entryPitch = lines === 1 ? SPLIT.rowPitch : grid.pair + 1.24;
    const rowY = (row) => { const e = Math.floor(row / lines), l = row % lines; return (e * entryPitch + l * grid.pair) * SPLIT.aspect; };
    this.rowY = rowY;
    const hasLabels = s.columns.some((f, i) => f.label && grid.lineOf[i] === 0);
    const headerU = (s.header ? 1.25 : 0) + (hasLabels ? 0.7 : 0) + 0.42, footU = 0.55, side = SPLIT.side;
    const unitsW = grid.width + side * 2, unitsH = rowY(grid.displayRows - 1) + SPLIT.aspect + headerU + footU;
    const cw = Math.min((this.W * this.k * this.fit.w) / unitsW, (this.H * this.k * this.fit.h) / unitsH);
    const ch = cw * SPLIT.aspect, bw = unitsW * cw, bh = unitsH * cw, bx = (WW - bw) / 2, by = (HH - bh) / 2;
    const L = this.L = { cw, ch, bx, by, bw, bh, cells: [], fields: [], headerU, side };
    this.box = { x: bx, y: by, w: bw, h: bh };
    const x0 = bx + side * cw, y0 = by + headerU * cw;
    s.columns.forEach((f, fi) => L.fields.push({ x: x0 + grid.x[fi] * cw, w: f.width * cw, label: f.label, line: grid.lineOf[fi] }));
    for (const c of grid.cells) L.cells.push({ ...c, x: x0 + c.col * cw, y: y0 + rowY(c.row) * cw });
    L.win = { w: cw * 0.95, h: ch * 0.97 }; L.flap = { w: cw * 0.905, h: ch * 0.925 }; L.gap = Math.max(1.2, ch * 0.016);
    L.hh = (L.flap.h - L.gap) / 2;
    // painted lettering sizes: a large header, readable column labels
    // floors in frame terms; the angled view's far side is about 15% smaller on screen
    const far = this.camMode === 'three-quarter' ? 1.2 : 1; this.far = far;
    L.headPx = Math.max(cw * 0.66, (0.0215 * short * this.k * far) / 0.72); L.labelPx = Math.max(cw * 0.3, (0.0132 * short * this.k * far) / 0.72);
    this.font = (px) => `700 ${px}px Archivo`;
    this.tex = new Map();
    this.board = this.makeSplitHousing();
    this.acc = mk(L.win.w * 1.6, L.win.h * 1.6); this.one = mk(this.acc.width, this.acc.height); this.ff = mk(this.acc.width, this.acc.height);
  }

  makeSplitHousing() {
    const { P, L, s } = this, short = Math.min(this.W, this.H), c = mk(this.WW, this.HH), g = c.getContext('2d'), { cw, ch, bx, by, bw, bh } = L;
    g.drawImage(this.wall, 0, 0);
    this.rods(g, bx, by, bw, cw * 0.11);
    g.save(); g.shadowColor = 'rgba(30,25,20,0.28)'; g.shadowBlur = cw * 1.1; g.shadowOffsetY = cw * 0.45; g.fillStyle = P.housing; rr(g, bx, by, bw, bh, cw * 0.18); g.fill(); g.restore();
    g.save(); rr(g, bx, by, bw, bh, cw * 0.18); g.clip();
    overlay(g, this.grain, bx, by, bw, bh, P.light ? 0.09 : 0.16, 'soft-light');
    overlay(g, mottle(Math.round(bw), Math.round(bh), 5, 12), bx, by, bw, bh, 0.05, 'soft-light');
    g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = Math.max(1, cw * 0.03); g.beginPath(); g.moveTo(bx + cw * 0.2, by + 1); g.lineTo(bx + bw - cw * 0.2, by + 1); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,0.18)'; g.beginPath(); g.moveTo(bx + cw * 0.2, by + bh - 1); g.lineTo(bx + bw - cw * 0.2, by + bh - 1); g.stroke();
    g.restore();
    for (const [sx, sy] of [[bx + cw * 0.32, by + cw * 0.32], [bx + bw - cw * 0.32, by + cw * 0.32], [bx + cw * 0.32, by + bh - cw * 0.32], [bx + bw - cw * 0.32, by + bh - cw * 0.32]]) this.screw(g, sx, sy, cw * 0.09);
    g.fillStyle = P.housingInk; g.textBaseline = 'alphabetic';
    const left = L.fields[0].x + (cw - L.win.w) / 2, right = bx + bw - L.side * cw - (cw - L.win.w) / 2;
    let ty = by + cw * 0.42 + L.headPx * 0.74;
    L.texts = [];
    if (s.header) {
      let px = L.headPx; const H1 = s.header.toUpperCase();
      g.font = `700 ${px}px Archivo`; g.fontStretch = 'semi-expanded';
      const fitHead = () => { g.font = `700 ${px}px Archivo`; g.letterSpacing = `${px * 0.15}px`; };
      fitHead(); while (g.measureText(H1).width > (right - left) * (s.headerRight ? 0.62 : 1) && px > cw * 0.3) { px *= 0.95; fitHead(); }
      g.fillText(H1, left, ty);
      const hw = g.measureText(H1).width;
      L.texts.push({ role: 'header', text: s.header, x0: left, y0: ty - px * 0.72, x1: left + hw, y1: ty, cap: px * 0.72, fg: P.housingInk, bg: P.housing });
      if (s.headerRight) {
        const room = right - (left + hw) - cw * 0.9, H2 = s.headerRight.toUpperCase();
        let p2 = px; const fit2 = () => { g.font = `700 ${p2}px Archivo`; g.letterSpacing = `${p2 * 0.15}px`; };
        fit2(); while (p2 > (0.0205 * short * this.k * (this.far ?? 1)) / 0.72 && g.measureText(H2).width > room) { p2 *= 0.95; fit2(); }
        g.textAlign = 'right'; g.fillText(H2, right, ty); g.textAlign = 'left';
        L.texts.push({ role: 'header', text: s.headerRight, x0: right - g.measureText(H2).width, y0: ty - p2 * 0.72, x1: right, y1: ty, cap: p2 * 0.72, fg: P.housingInk, bg: P.housing });
      }
      g.fillStyle = P.accent; g.fillRect(left, ty + cw * 0.2, cw * 1.2, Math.max(2, cw * 0.07)); g.fillStyle = P.housingInk;
      ty += cw * 1.25 - L.headPx * 0.74 + L.labelPx * 0.74 + cw * 0.1;
    } else ty = by + cw * 0.42 + L.labelPx * 0.74;
    if (L.fields.some((f) => f.label && f.line === 0)) {
      g.font = `600 ${L.labelPx}px Archivo`; g.fontStretch = 'normal'; g.letterSpacing = `${L.labelPx * 0.2}px`;
      for (const f of L.fields) if (f.label && f.line === 0) {
        const lx = f.x + (cw - L.win.w) / 2, room = f.w + cw * 0.3, txt = f.label.toUpperCase();
        let lp = L.labelPx; while (g.measureText(txt).width > room && lp > L.labelPx * 0.7) { lp *= 0.95; g.font = `600 ${lp}px Archivo`; g.letterSpacing = `${lp * 0.2}px`; }
        g.fillText(txt, lx, ty);
        L.texts.push({ role: 'label', text: f.label, x0: lx, y0: ty - lp * 0.72, x1: lx + g.measureText(txt).width, y1: ty, cap: lp * 0.72, fg: P.housingInk, bg: P.housing });
        g.font = `600 ${L.labelPx}px Archivo`; g.letterSpacing = `${L.labelPx * 0.2}px`;
      }
    }
    if (this.plan.grid.labels2) {
      g.font = `600 ${L.labelPx}px Archivo`; g.fontStretch = 'normal'; g.letterSpacing = `${L.labelPx * 0.2}px`;
      const y2 = by + L.headerU * cw + this.rowY(1) * cw - cw * 0.14;
      for (const f of L.fields) if (f.label && f.line === 1) {
        const lx = f.x + (cw - L.win.w) / 2, txt = f.label.toUpperCase(); g.fillText(txt, lx, y2);
        L.texts.push({ role: 'label', text: f.label, x0: lx, y0: y2 - L.labelPx * 0.72, x1: lx + g.measureText(txt).width, y1: y2, cap: L.labelPx * 0.72, fg: P.housingInk, bg: P.housing });
      }
    }
    g.letterSpacing = '0px'; g.fontStretch = 'normal';
    for (const cl of L.cells) {
      const wx = cl.x + (cw - L.win.w) / 2, wy = cl.y + (ch - L.win.h) / 2;
      g.fillStyle = P.light ? mix(P.recess, P.housing, 0.42) : P.recess; rr(g, wx, wy, L.win.w, L.win.h, cw * 0.05); g.fill();
      g.save(); rr(g, wx, wy, L.win.w, L.win.h, cw * 0.06); g.clip();
      const sg = g.createLinearGradient(0, wy, 0, wy + ch * 0.12); sg.addColorStop(0, 'rgba(0,0,0,0.45)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(wx, wy, L.win.w, ch * 0.12);
      g.restore();
      g.strokeStyle = P.light ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.10)'; g.lineWidth = 1; g.beginPath(); g.moveTo(wx + 2, wy + L.win.h + 0.5); g.lineTo(wx + L.win.w - 2, wy + L.win.h + 0.5); g.stroke();
    }
    return c;
  }
  // a tall frame leaves wall above the board: the board hangs from two steel rods (a concourse sign)
  rods(g, bx, by, bw, rw) {
    if (by < this.HH * 0.22 || this.H < this.W * 1.1) return;
    rw = Math.max(rw, this.WW * 0.007);
    for (const x of [bx + bw * 0.16, bx + bw * 0.84]) {
      g.save(); g.filter = `blur(${rw * 1.2}px)`; g.fillStyle = 'rgba(30,25,20,0.16)'; g.fillRect(x + rw * 1.6, 0, rw, by + rw * 2); g.filter = 'none'; g.restore();
      const lg = g.createLinearGradient(x - rw / 2, 0, x + rw / 2, 0);
      lg.addColorStop(0, '#6d6a64'); lg.addColorStop(0.35, '#b9b5ac'); lg.addColorStop(0.6, '#8e8a83'); lg.addColorStop(1, '#55524d');
      g.fillStyle = lg; g.fillRect(x - rw / 2, 0, rw, by + 2);
      overlay(g, this.grain, x - rw / 2, 0, rw, by, 0.15, 'soft-light');
      // clamp block where the rod meets the board
      g.fillStyle = '#5f5b55'; rr(g, x - rw * 1.4, by - rw * 1.6, rw * 2.8, rw * 1.8, rw * 0.3); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.22)'; g.fillRect(x - rw * 1.2, by - rw * 1.5, rw * 2.4, Math.max(1, rw * 0.15));
    }
  }
  screw(g, x, y, r, base = this.P.housing) {
    g.save(); g.fillStyle = mix(base, '#000000', 0.18); g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    g.strokeStyle = mix(base, '#000000', 0.45); g.lineWidth = r * 0.28; g.beginPath(); g.moveTo(x - r * 0.65, y - r * 0.2); g.lineTo(x + r * 0.65, y + r * 0.2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.25)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, Math.PI * 2); g.fill(); g.restore();
  }
  // one half-flap texture: card, printed glyph (cut at the hinge), hinge shading, edge wear
  half(chr, which) {
    const key = chr + '|' + which; if (this.tex.has(key)) return this.tex.get(key);
    const { L, P } = this, fw = L.flap.w, hh = L.hh, c = mk(fw, hh), g = c.getContext('2d'), rad = fw * 0.07;
    g.fillStyle = P.flap; g.beginPath(); g.roundRect(0, 0, fw, hh, which === 'top' ? [rad, rad, 1, 1] : [1, 1, rad, rad]); g.fill();
    g.save(); g.globalCompositeOperation = 'source-atop';
    overlay(g, this.grain, 0, 0, fw, hh, P.light ? 0.07 : 0.12, 'soft-light');
    const r = rng([...chr].reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7)), size = L.flap.h * 0.92;
    g.font = this.font(size); g.fontStretch = 'semi-condensed'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const cap = g.measureText('H').actualBoundingBoxAscent; L.capPx = cap;
    const cy = (which === 'top' ? hh + L.gap / 2 : -L.gap / 2), base = cy + cap / 2;
    g.fillStyle = (this.s.accentChars ?? '').includes(chr) ? P.accent : P.flapInk;
    if (chr === '→') { g.font = `600 ${size * 0.9}px 'Inter Tight'`; }
    g.fillText(chr, fw / 2 + (r() - 0.5) * fw * 0.012, base + (r() - 0.5) * hh * 0.01);
    const hg = which === 'top' ? g.createLinearGradient(0, hh, 0, hh - hh * 0.14) : g.createLinearGradient(0, 0, 0, hh * 0.14);
    hg.addColorStop(0, 'rgba(0,0,0,0.16)'); hg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = hg; g.fillRect(0, 0, fw, hh);
    if (which === 'bottom') { g.fillStyle = 'rgba(0,0,0,0.045)'; g.fillRect(0, 0, fw, hh); }
    else { g.fillStyle = 'rgba(255,255,255,0.03)'; g.fillRect(0, 0, fw, hh); }
    g.restore();
    this.tex.set(key, c); return c;
  }
  drawCellState(g, st, ox, oy) {
    const { L } = this, fw = L.flap.w, hh = L.hh, gap = L.gap, x0 = ox - fw / 2;
    g.fillStyle = mix(this.P.flap, '#000000', 0.35); g.fillRect(x0 + 1, oy - gap / 2 - hh - 1.5, fw - 2, 1.2);
    g.fillStyle = mix(this.P.flap, '#000000', 0.28); g.fillRect(x0 + 1, oy + gap / 2 + hh + 0.6, fw - 2, 1.3);
    const topChr = st.rest, botChr = st.falling ? st.under : st.rest;
    g.drawImage(this.half(topChr, 'top'), x0, oy - gap / 2 - hh);
    g.drawImage(this.half(botChr, 'bottom'), x0, oy + gap / 2);
    g.fillStyle = mix(this.P.recess, '#ffffff', 0.25); for (const px of [x0 - gap * 0.6, x0 + fw + gap * 0.6]) { g.beginPath(); g.arc(px, oy, gap * 1.1, 0, Math.PI * 2); g.fill(); }
    if (!st.falling) return;
    const th = st.falling.angle, front = th < Math.PI / 2;
    const sh = Math.sin(Math.min(th, Math.PI)) * 0.3;
    if (sh > 0.01) { const sg = g.createLinearGradient(0, oy, 0, oy + hh * (0.4 + 0.6 * Math.abs(Math.cos(th)))); sg.addColorStop(0, `rgba(0,0,0,${sh})`); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(x0, oy + gap / 2, fw, hh); }
    const tex = front ? this.half(st.falling.front, 'top') : this.half(st.falling.back, 'bottom');
    const F = L.ch * 6, strips = Math.ceil(hh / 1.5), Lp = [0, L.ch * 3, L.ch * 2.2], Cp = [0, 0, F];
    const ff = this.ff, fg = ff.getContext('2d'); fg.setTransform(1, 0, 0, 1, 0, 0); fg.clearRect(0, 0, ff.width, ff.height);
    const fox = ff.width / 2, foy = ff.height / 2;
    const n = front ? [0, Math.sin(th), Math.cos(th)] : [0, -Math.sin(th), -Math.cos(th)];
    for (let i = 0; i < strips; i++) {
      const s0 = i / strips, s1 = (i + 1) / strips;
      const P0 = [0, s0 * hh * Math.cos(th), s0 * hh * Math.sin(th)], P1 = [0, s1 * hh * Math.cos(th), s1 * hh * Math.sin(th)];
      const k0 = F / (F - P0[2]), k1 = F / (F - P1[2]), y0 = -P0[1] * k0, y1 = -P1[1] * k1, wk = (k0 + k1) / 2;
      const sy0 = front ? hh * (1 - s1) : hh * s0, sh2 = hh / strips;
      const dy = Math.min(y0, y1) - 0.5, dh = Math.max(0.6, Math.abs(y1 - y0)) + 1.2;
      fg.drawImage(tex, 0, sy0, fw, sh2, fox - fw / 2 * wk, foy + dy, fw * wk, dh);
      const Pm = [0, (P0[1] + P1[1]) / 2, (P0[2] + P1[2]) / 2];
      const l = norm(sub(Lp, Pm)), v = norm(sub(Cp, Pm)), hv = norm(add(l, v));
      const dif = 0.55 + 0.45 * Math.max(0, dot(n, l)), dif0 = 0.55 + 0.45 * norm(Lp)[2], f = dif / dif0;
      const spec = Math.pow(Math.max(0, dot(n, hv)), 70) * (this.P.light ? 0.22 : 0.3);
      fg.save(); fg.globalCompositeOperation = 'source-atop';
      if (f < 1) { fg.fillStyle = `rgba(0,0,0,${Math.min(0.6, (1 - f) * 0.8)})`; fg.fillRect(fox - fw, foy + dy, fw * 2, dh); }
      else if (f > 1) { fg.fillStyle = `rgba(255,255,255,${Math.min(0.18, (f - 1) * 0.4)})`; fg.fillRect(fox - fw, foy + dy, fw * 2, dh); }
      if (spec > 0.004) { fg.fillStyle = `rgba(255,255,255,${spec})`; fg.fillRect(fox - fw, foy + dy, fw * 2, dh); }
      fg.restore();
    }
    g.drawImage(ff, ox - fox, oy - foy);
  }
  drawSplit(t) {
    const g = this.g, { L } = this, shutter = 0.5 / this.fps, N = 6, scheds = this.plan.scheds;
    g.drawImage(this.board, 0, 0);
    const A = this.acc, ag = A.getContext('2d'), O = this.one, og = O.getContext('2d'), ax = A.width / 2, ay = A.height / 2;
    L.cells.forEach((cl, i) => {
      const sch = scheds[i];
      let active = null;
      for (const sc of sch) if (sc.times.length && t >= sc.times[0] - shutter - 0.001) active = sc;
      const cx = cl.x + L.cw / 2, cy = cl.y + L.ch / 2;
      const rest0 = sch[0]?.from ?? restOf(cl.drum);
      const stateAt = (tt) => (active ? cellAt(active, tt) : { rest: rest0, falling: null });
      const moving = active && t - shutter < active.end && t + 0.001 >= active.times[0] - shutter;
      if (!moving) { this.drawCellState(g, stateAt(t), cx, cy); return; }
      ag.clearRect(0, 0, A.width, A.height);
      for (let k = 0; k < N; k++) {
        const tt = t - shutter + shutter * (k + 0.5) / N;
        og.clearRect(0, 0, O.width, O.height); this.drawCellState(og, stateAt(tt), ax, ay);
        ag.globalAlpha = 1 / (k + 1); ag.drawImage(O, 0, 0); ag.globalAlpha = 1;
      }
      g.save(); g.beginPath(); g.rect(cl.x + (L.cw - L.win.w) / 2, cl.y + (L.ch - L.win.h) / 2, L.win.w, L.win.h); g.clip();
      g.drawImage(A, cx - ax, cy - ay); g.restore();
    });
  }

  // ---------------------------------------------------------------- felt letterboard
  initFelt() {
    const s = this.s, WW = this.WW, HH = this.HH, plan = this.plan, slots = plan.slots;
    const all = s.pages.flatMap((p) => p.lines.map((l) => l.toUpperCase()));
    const g0 = mk(10, 10).getContext('2d'); g0.font = `600 100px 'Inter Tight'`; const capR = g0.measureText('H').actualBoundingBoxAscent / 100;
    const adv = (str, px) => { g0.font = `600 ${px}px 'Inter Tight'`; g0.letterSpacing = `${px * 0.08}px`; return g0.measureText(str).width; };
    this.adv = adv;
    // board shape from the content: grooves (cap = 3, line pitch = 4) and the longest line
    const groovesH = slots * 5 + 2, widest = Math.max(...all.map((l) => adv(l, 100))) / 100;
    const wantAspect = ((widest * 3) / capR / 0.84 + 0.11 * groovesH) / (groovesH * 1.11);
    const portrait = this.H > this.W;
    const k = this.camMode === 'three-quarter' ? 1.3 : this.Z, fw = this.W * k * this.fit.w, fh = this.H * k * this.fit.h;
    // a board wider than the frame allows would be width-limited anyway: make it as tall as the frame
    // takes (same letter size, more felt), never narrower than the content needs
    const aspect = Math.min((fw / fh) * 0.96, Math.max(portrait ? 0.7 : 1.2, wantAspect));
    let bh = fh, bw = bh * aspect; if (bw > fw) { bw = fw; bh = bw / aspect; }
    const fr = Math.min(bw, bh) * 0.055, bx = (WW - bw) / 2, by = (HH - bh) / 2;
    const inner = { x: bx + fr, y: by + fr, w: bw - 2 * fr, h: bh - 2 * fr };
    let gp = inner.h / groovesH;
    for (; gp > 2; gp *= 0.97) { const px = (gp * 3) / capR; if (Math.max(...all.map((l) => adv(l, px))) < inner.w * 0.88) break; }
    const px = (gp * 3) / capR;
    // lines sit five grooves apart; when long lines make the letters smaller than the board's height
    // allows, the lines spread out (up to nine grooves) so the message fills the felt, as people set them
    // (a tall frame keeps the message in the band a Stories or Reels overlay leaves clear: above the bottom 35%)
    const G = Math.floor(inner.h / gp), tall = this.H > this.W * 1.5, room = tall ? Math.floor((this.H * k * 0.42) / gp) : G * 0.66;
    const pitch = Math.max(5, Math.min(9, Math.floor((room + 2) / Math.max(1, slots))));
    this.F = { bx, by, bw, bh, fr, inner, gp, px, capPx: gp * 3, pitch };
    this.box = { x: bx, y: by, w: bw, h: bh };
    this.feltLayer = this.makeFelt();
    // vertical: the slot block centred on the grooves
    const P5 = this.F.pitch, lift = this.H > this.W * 1.5 ? this.H * k * 0.07 : 0, top = inner.y + Math.round(((inner.h - (slots * P5 - (P5 - 3)) * gp) / 2 - lift) / gp) * gp;
    const pageLines = s.pages.map((p) => { const off = Math.floor((slots - p.lines.length) / 2), a = new Array(slots).fill(null); p.lines.forEach((l, i) => (a[off + i] = l.toUpperCase())); return a; });
    // a letter keeps the x of the line it was placed in
    let pi = 0; const startOf = plan.pages.map((p) => p.start);
    // two or more spaces in a line work as a tab: the rest of the line sets flush right to the block's
    // edge (prices, times), so a menu's figures line up; other lines are centred
    const blockW = Math.max(...all.map((l) => adv(l, px))), bl = inner.x + (inner.w - blockW) / 2, br = bl + blockW;
    const xOf = (line, col) => {
      const m = /\s{2,}/.exec(line);
      if (!m) { const w = adv(line, px); return inner.x + (inner.w - w) / 2 + adv(line.slice(0, col), px); }
      const rs = m.index + m[0].length;
      return col < rs ? bl + adv(line.slice(0, col), px) : br - adv(line.slice(rs), px) + adv(line.slice(rs, col), px);
    };
    this.feltX = xOf;
    for (const Lr of plan.letters) {
      while (pi + 1 < startOf.length && Lr.t >= startOf[pi + 1]) pi++;
      const line = pageLines[pi][Lr.slot] ?? '';
      Lr.x = xOf(line, Lr.col); Lr.w = adv(Lr.ch, px); Lr.base = top + Lr.slot * P5 * gp + 3 * gp;
    }
    for (const e of plan.events) if (e.kind === 'press' || e.kind === 'pull') { const Lr = plan.letters.find((q) => Math.abs(q.t + 0.11 - e.t) < 1e-6); if (Lr) e.pan = ((Lr.x - WW / 2) / WW) * 1.2; }
    this.F.texts = pageLines.at(-1).map((l, i) => (l ? { role: 'letters', text: l, x0: /\s{2,}/.test(l) ? bl : inner.x + (inner.w - adv(l, px)) / 2, x1: /\s{2,}/.test(l) ? br : inner.x + (inner.w + adv(l, px)) / 2, y0: top + i * P5 * gp, y1: top + i * P5 * gp + 3 * gp, cap: gp * 3, fg: this.P.felt.letter, bg: this.P.felt.felt } : null)).filter(Boolean);
  }
  makeFelt() {
    const P = this.P.felt, F = this.F, c = mk(this.WW, this.HH), g = c.getContext('2d'), r = rng(44);
    g.drawImage(this.wall, 0, 0);
    g.save(); g.shadowColor = 'rgba(30,22,15,0.3)'; g.shadowBlur = F.fr * 1.2; g.shadowOffsetY = F.fr * 0.45; g.fillStyle = P.frame; g.fillRect(F.bx, F.by, F.bw, F.bh); g.restore();
    g.save(); g.beginPath(); g.rect(F.bx, F.by, F.bw, F.bh); g.clip();
    const I0 = F.inner, bars = [
      [[F.bx, F.by], [F.bx + F.bw, F.by], [I0.x + I0.w, I0.y], [I0.x, I0.y], false],
      [[F.bx, F.by + F.bh], [F.bx + F.bw, F.by + F.bh], [I0.x + I0.w, I0.y + I0.h], [I0.x, I0.y + I0.h], false],
      [[F.bx, F.by], [F.bx, F.by + F.bh], [I0.x, I0.y + I0.h], [I0.x, I0.y], true],
      [[F.bx + F.bw, F.by], [F.bx + F.bw, F.by + F.bh], [I0.x + I0.w, I0.y + I0.h], [I0.x + I0.w, I0.y], true]];
    for (const [p1, p2, p3, p4, vert] of bars) {
      g.save(); g.beginPath(); g.moveTo(...p1); g.lineTo(...p2); g.lineTo(...p3); g.lineTo(...p4); g.closePath(); g.clip();
      const len = vert ? F.bh : F.bw, across = F.fr;
      g.fillStyle = vert ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.03)'; g.fillRect(F.bx, F.by, F.bw, F.bh);
      for (let i = 0; i < 70; i++) {
        const o = r() * across, ph = r() * 9, amp = 0.6 + r() * 2.2;
        g.strokeStyle = rgba(P.grain, 0.10 + r() * 0.22); g.lineWidth = 0.5 + r() * 1.4; g.beginPath();
        for (let u = 0; u <= len; u += 6) { const w = o + Math.sin(u / 90 + ph) * amp + Math.sin(u / 17 + ph * 2) * 0.5; const X = vert ? (p1[0] === F.bx ? F.bx + w : F.bx + F.bw - w) : F.bx + u, Y = vert ? F.by + u : (p1[1] === F.by ? F.by + w : F.by + F.bh - w); u === 0 ? g.moveTo(X, Y) : g.lineTo(X, Y); }
        g.stroke();
      }
      g.restore();
    }
    overlay(g, this.grain, F.bx, F.by, F.bw, F.bh, 0.12, 'soft-light');
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1.2; const I = F.inner;
    for (const [a, b] of [[[F.bx, F.by], [I.x, I.y]], [[F.bx + F.bw, F.by], [I.x + I.w, I.y]], [[F.bx, F.by + F.bh], [I.x, I.y + I.h]], [[F.bx + F.bw, F.by + F.bh], [I.x + I.w, I.y + I.h]]]) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    g.restore();
    g.save(); g.beginPath(); g.rect(I.x, I.y, I.w, I.h); g.clip();
    g.fillStyle = P.felt; g.fillRect(I.x, I.y, I.w, I.h);
    overlay(g, mottle(Math.round(I.w), Math.round(I.h), 9, 30), I.x, I.y, I.w, I.h, 0.18, 'soft-light');
    const dark = lum(P.felt) < 0.2;
    for (let i = 0; i < (I.w * I.h) / 55; i++) {
      const x = I.x + r() * I.w, y = I.y + r() * I.h, a = r() * Math.PI * 2, l = 2 + r() * 7;
      g.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${dark ? 0.05 : 0.10})` : 'rgba(0,0,0,0.08)'; g.lineWidth = 0.5 + r() * 0.5;
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 1) * l * 0.6, y + Math.sin(a + 1) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
    overlay(g, this.grain, I.x, I.y, I.w, I.h, 0.2, 'soft-light');
    for (let y = I.y + F.gp; y < I.y + I.h; y += F.gp) {
      g.fillStyle = 'rgba(0,0,0,0.30)'; g.fillRect(I.x, y - 0.8, I.w, 1.4);
      g.fillStyle = dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.18)'; g.fillRect(I.x, y + 0.8, I.w, 1.0);
    }
    const sg = g.createLinearGradient(0, I.y, 0, I.y + F.fr * 0.6); sg.addColorStop(0, 'rgba(0,0,0,0.35)'); sg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = sg; g.fillRect(I.x, I.y, I.w, F.fr * 0.6);
    g.restore();
    return c;
  }
  drawFelt(t) {
    const g = this.g, F = this.F, P = this.P.felt; g.drawImage(this.feltLayer, 0, 0);
    g.font = `600 ${F.px}px 'Inter Tight'`; g.letterSpacing = '0px'; g.textBaseline = 'alphabetic';
    for (const L of this.plan.letters) {
      const u = (t - L.t) / 0.16; if (u < 0) continue;
      // pulled off: lifted toward the lens and away
      const v = (t - L.off) / 0.14; if (v >= 1) continue;
      const e = Math.min(1, u), lift = Math.max((1 - e) * (1 - e), v > 0 ? v : 0), settle = u < 1 || v > 0 ? 0 : Math.exp(-(u - 1) * 4) * Math.sin((u - 1) * 9) * 0.4;
      const alpha = Math.min(1, u * 3) * (v > 0 ? 1 - v : 1);
      const cx = L.x + L.w / 2, cy = L.base - F.px * 0.36 + L.dy * F.gp - (v > 0 ? v * F.gp * 2 : 0);
      g.save(); g.globalAlpha = alpha; g.translate(cx, cy); g.rotate(((L.tilt + settle) * Math.PI) / 180); g.scale(1 + lift * 0.07, 1 + lift * 0.07);
      g.shadowColor = 'rgba(0,0,0,0.38)'; g.shadowBlur = F.px * (0.03 + lift * 0.12); g.shadowOffsetX = F.px * (0.018 + lift * 0.05); g.shadowOffsetY = F.px * (0.03 + lift * 0.1);
      g.fillStyle = P.letter; g.textAlign = 'center'; g.fillText(L.ch, 0, F.px * 0.36);
      g.shadowColor = 'transparent'; g.strokeStyle = 'rgba(0,0,0,0.16)'; g.lineWidth = Math.max(0.6, F.px * 0.006); g.strokeText(L.ch, 0, F.px * 0.36);
      g.restore();
    }
  }

  // ---------------------------------------------------------------- tri-vision prism sign
  initTri() {
    const s = this.s, T0 = this.P.tri, portrait = this.H > this.W;
    const k = this.camMode === 'three-quarter' ? 1.3 : this.Z, fw = this.W * k * this.fit.w, fh = this.H * k * this.fit.h;
    const aspect = s.aspect ?? (portrait ? 0.78 : this.W / this.H > 1.5 ? 2.05 : 1.2);
    let pw = fw / 1.12, ph = pw / aspect; if (ph > fh / 1.12) { ph = fh / 1.12; pw = ph * aspect; }
    const n = this.plan.n, sw = pw / n, fr = Math.min(pw, ph) * 0.06;
    this.T = { px: (this.WW - pw) / 2, py: (this.HH - ph) / 2, pw, ph, n, sw, fr, texts: [] };
    this.box = { x: this.T.px - fr, y: this.T.py - fr, w: pw + 2 * fr, h: ph + 2 * fr };
    this.faces = [0, 1, 2].map((i) => this.makeTriFace(s.faces[i] ?? s.faces[0], i));
    this.triFrame = this.makeTriFrame();
  }
  makeTriFace(f, i) {
    const { pw, ph } = this.T, T = this.P.tri, c = mk(pw, ph), g = c.getContext('2d'), tone = f.tone ?? i;
    g.fillStyle = T.faces[tone % 3]; g.fillRect(0, 0, pw, ph);
    overlay(g, this.grain, 0, 0, pw, ph, 0.08, 'soft-light');
    const ink = T.inks[tone % 3];
    g.fillStyle = ink; g.textBaseline = 'alphabetic';
    const pad = Math.min(pw, ph) * 0.09;
    const small = f.small ? f.small.toUpperCase() : null, smallPx = Math.max(ph * 0.055, Math.min(this.W, this.H) * 0.03 * (this.WW / this.W));
    const room = ph - pad * 2 - (small ? smallPx * 2.4 : 0);
    g.fontStretch = f.stretch ?? 'semi-condensed';
    const sizeFor = (ls) => { let sz = Math.min(ph * 0.42, room / (ls.length * 0.72 * 1.3)); g.font = `800 ${sz}px Archivo`; const w = Math.max(...ls.map((l) => g.measureText(l).width)); return w > pw - pad * 2 ? sz * (pw - pad * 2) / w : sz; };
    // the given line breaks, or (in a narrow sign) each long line broken once more at its most even space
    const given = f.lines.map((l) => l.toUpperCase()), cands = [given];
    const split = (l) => { const sp = [...l.matchAll(/ /g)].map((m) => m.index); if (!sp.length) return [l]; const k = sp.reduce((b, i) => (Math.abs(i - l.length / 2) < Math.abs(b - l.length / 2) ? i : b)); return [l.slice(0, k), l.slice(k + 1)]; };
    const re = given.flatMap(split); if (re.length > given.length && re.length <= 4) cands.push(re);
    const lines = cands.reduce((b, c) => (sizeFor(c) > sizeFor(b) * 1.12 ? c : b));
    let size = sizeFor(lines) * 0.995; g.font = `800 ${size}px Archivo`;
    const cap = g.measureText('H').actualBoundingBoxAscent, lh = cap * 1.3, total = cap + (lines.length - 1) * lh;
    const center = (f.align ?? 'left') === 'center';
    let y = pad + (room - total) / 2 + cap;
    g.textAlign = center ? 'center' : 'left';
    for (const l of lines) { g.fillText(l, center ? pw / 2 : pad, y); this.T.texts.push({ face: i, role: 'face', text: l, cap, fg: ink, bg: T.faces[tone % 3], x0: this.T.px + (center ? (pw - g.measureText(l).width) / 2 : pad), x1: this.T.px + (center ? (pw + g.measureText(l).width) / 2 : pad + g.measureText(l).width), y0: this.T.py + y - cap, y1: this.T.py + y }); y += lh; }
    if (small) {
      let sp = smallPx; const setS = () => { g.font = `600 ${sp}px Archivo`; g.fontStretch = 'semi-expanded'; g.letterSpacing = `${sp * 0.14}px`; };
      setS(); while (g.measureText(small).width > pw - pad * 2 && sp > smallPx * 0.5) { sp *= 0.95; setS(); }
      g.fillText(small, center ? pw / 2 : pad, ph - pad);
      this.T.texts.push({ face: i, role: 'small', text: f.small, cap: sp * 0.72, fg: ink, bg: T.faces[tone % 3], x0: this.T.px + pad, x1: this.T.px + pad + g.measureText(small).width, y0: this.T.py + ph - pad - smallPx * 0.72, y1: this.T.py + ph - pad });
      g.letterSpacing = '0px';
      g.fillRect(center ? pw / 2 - pad * 0.6 : pad, ph - pad - sp * 1.45, pad * 1.2, Math.max(2, sp * 0.12));
    }
    g.fontStretch = 'normal';
    return c;
  }
  makeTriFrame() {
    const c = mk(this.WW, this.HH), g = c.getContext('2d'), T = this.T, fr = T.fr, P = this.P.tri;
    g.drawImage(this.wall, 0, 0);
    this.rods(g, T.px - fr, T.py - fr, T.pw + 2 * fr, fr * 0.2);
    g.save(); g.shadowColor = 'rgba(30,25,20,0.3)'; g.shadowBlur = fr * 1.4; g.shadowOffsetY = fr * 0.5; g.fillStyle = P.frame; g.fillRect(T.px - fr, T.py - fr, T.pw + 2 * fr, T.ph + 2 * fr); g.restore();
    overlay(g, this.grain, T.px - fr, T.py - fr, T.pw + 2 * fr, T.ph + 2 * fr, 0.1, 'soft-light');
    g.fillStyle = '#24211c'; g.fillRect(T.px, T.py, T.pw, T.ph);
    const X = T.px - fr, Y = T.py - fr, Wd = T.pw + 2 * fr, Hd = T.ph + 2 * fr;
    g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(X, Y, Wd, Math.max(1.5, fr * 0.05));
    g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(X, Y + Hd - Math.max(1.5, fr * 0.05), Wd, Math.max(1.5, fr * 0.05));
    g.strokeStyle = 'rgba(0,0,0,0.14)'; g.lineWidth = 1; g.strokeRect(T.px - fr * 0.35, T.py - fr * 0.35, T.pw + fr * 0.7, T.ph + fr * 0.7);
    g.strokeStyle = 'rgba(255,255,255,0.3)'; g.strokeRect(T.px - fr * 0.35 + 1, T.py - fr * 0.35 + 1, T.pw + fr * 0.7, T.ph + fr * 0.7);
    for (const [bx, by] of [[X + fr * 0.5, Y + fr * 0.5], [X + Wd - fr * 0.5, Y + fr * 0.5], [X + fr * 0.5, Y + Hd - fr * 0.5], [X + Wd - fr * 0.5, Y + Hd - fr * 0.5]]) this.screw(g, bx, by, fr * 0.12, P.frame);
    return c;
  }
  drawTri(t) {
    const g = this.g, T = this.T, P = this.P.tri, plan = this.plan;
    g.drawImage(this.triFrame, 0, 0);
    // a prism's faces are a band of width sw when flat; it turns about its axis. Face j sits at angle
    // a = j*120deg - phi from the viewer; it is seen when it faces us (cos a > 0) and spans the
    // projected positions of its two edges. Light comes from the upper left: a face turned away
    // from the lamp darkens, one turned toward it brightens a little.
    const R = T.sw / Math.sqrt(3), Lang = -0.75;
    for (let i = 0; i < T.n; i++) {
      let steps = 0; for (const tr of plan.turns) steps += prismTurn(t, tr.t0 + i * plan.cascade, tr.dur);
      const phi = steps * (2 * Math.PI / 3) + plan.start * (2 * Math.PI / 3), cx = T.px + (i + 0.5) * T.sw;
      const moving = steps % 1 > 0.001 && steps % 1 < 0.999;
      for (let j = 0; j < 3; j++) {
        const a = j * (2 * Math.PI / 3) - phi, ca = Math.cos(a); if (ca <= 0.02) continue;
        const xa = cx + R * Math.sin(a - Math.PI / 3) * 1.0, xb = cx + R * Math.sin(a + Math.PI / 3);
        const lo = Math.min(xa, xb), w = Math.abs(xb - xa); if (w < 0.4) continue;
        g.drawImage(this.faces[j], i * T.sw, 0, T.sw, T.ph, lo, T.py, w, T.ph);
        const dif = 0.5 + 0.5 * Math.cos(a - Lang), d0 = 0.5 + 0.5 * Math.cos(Lang), f = dif / d0;
        if (f < 1) { g.fillStyle = `rgba(12,10,8,${Math.min(0.5, (1 - f) * 0.9)})`; g.fillRect(lo, T.py, w, T.ph); }
        else if (f > 1) { g.fillStyle = `rgba(255,250,240,${Math.min(0.07, (f - 1) * 0.35)})`; g.fillRect(lo, T.py, w, T.ph); }
        if (moving && w > 2) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(lo, T.py, 1, T.ph); }
      }
      g.fillStyle = 'rgba(0,0,0,0.20)'; g.fillRect(cx + T.sw / 2 - 0.6, T.py, 1.2, T.ph);
    }
    g.fillStyle = P.frame; g.fillRect(T.px - 2, T.py - 2, T.pw + 4, T.fr * 0.18); g.fillRect(T.px - 2, T.py + T.ph - T.fr * 0.18 + 2, T.pw + 4, T.fr * 0.18);
    g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(T.px, T.py + T.fr * 0.18 - 2, T.pw, 2);
  }

  // ---------------------------------------------------------------- enamel drop-plate indicator
  initEnamel() {
    const s = this.s, E = this.P.enamel, slots = this.plan.slots, portrait = this.H > this.W, short = Math.min(this.W, this.H);
    const k = this.camMode === 'three-quarter' ? 1.3 : this.Z, fw = this.W * k * this.fit.w, fh = this.H * k * this.fit.h;
    const g0 = mk(10, 10).getContext('2d');
    const advP = (str, px, hdr) => { g0.font = `700 ${px}px Archivo`; g0.fontStretch = hdr ? 'expanded' : 'semi-expanded'; g0.letterSpacing = `${px * (hdr ? 0.16 : 0.06)}px`; return g0.measureText(str).width; };
    // plate width wanted per unit plate height, from the longest plate text
    const texts = s.pages.flatMap((p) => p.plates.map((q) => q.text.toUpperCase() + (q.right ? '   ' + q.right.toUpperCase() : '')));
    const want = Math.max(...texts.map((t) => advP(t, 50, false))) / 100 + 0.22 + 0.9;  // text at half the plate height + margins
    const headWant = s.header ? advP(s.header.toUpperCase(), 50, true) / 100 * (0.13 / 0.115) + 0.5 : 0;
    // board in units of plate height: pad 0.52, header 1.13, gaps 0.22
    const units = (pwU) => ({ w: pwU + 1.04, h: 0.52 + (s.header ? 1.13 + 0.36 : 0) + slots + (slots - 1) * 0.22 + 0.52 });
    let pwU = Math.max(want, headWant, portrait ? 4.4 : this.W > this.H * 1.5 ? 7.6 : 5.8);
    const u = units(pwU); let ph = Math.min(fw / u.w, fh / u.h);
    // a wide frame with few plates: let the plates grow taller up to the frame height
    const E0 = this.E = { ph, pad: ph * 0.52, headH: s.header ? ph * 1.13 : 0, gapY: ph * 0.22 };
    E0.pw = pwU * ph; E0.bw = u.w * ph; E0.bh = u.h * ph;
    // a tall frame: the slots spread out down a taller board (real indicators space their slots)
    E0.padY = E0.pad;
    if (E0.bh < fh * 0.7 && slots > 1) { const extra = Math.min(ph * (slots <= 3 ? 0.4 : 0.9), (fh * 0.72 - E0.bh) / (slots + 1)); E0.gapY += extra; E0.padY += extra; E0.bh += extra * (slots + 1); }
    E0.bx = (this.WW - E0.bw) / 2; E0.by = (this.HH - E0.bh) / 2;
    this.box = { x: E0.bx, y: E0.by, w: E0.bw, h: E0.bh };
    E0.texts = [];
    this.header = s.header ? this.makePlate(s.header, E0.pw, E0.headH, E.header, E.headerInk, 99, true) : null;
    const y0 = E0.by + E0.padY + (s.header ? E0.headH + E0.pad * 0.7 : 0);
    E0.slotY = (sl) => y0 + sl * (ph + E0.gapY);
    this.imgs = new Map();
    for (const p of this.plan.plates) { const key = p.text + '|' + p.right; if (!this.imgs.has(key)) this.imgs.set(key, this.makePlate(p.text, E0.pw, ph, E.plate, E.ink, this.imgs.size, false, p.right)); p.img = this.imgs.get(key); }
    this.enBoard = this.makeEnBoard();
    const lastPage = s.pages.at(-1).plates;
    lastPage.forEach((q, i) => { const tx = E0.bx + E0.pad + ph * 0.56; E0.texts.push({ role: 'plate', text: q.text + (q.right ? ' ' + q.right : ''), cap: E0.capPx, fg: E.ink, bg: E.plate, x0: tx, x1: E0.bx + E0.pad + E0.pw - ph * 0.56, y0: E0.slotY(i) + ph / 2 - E0.capPx / 2, y1: E0.slotY(i) + ph / 2 + E0.capPx / 2 }); });
  }
  makePlate(text, w, h, ground, ink, seed, header, right) {
    const c = mk(w, h), g = c.getContext('2d'), r = rng(seed * 13 + 5), rad = h * 0.16;
    g.fillStyle = ground; rr(g, 0, 0, w, h, rad); g.fill();
    g.save(); rr(g, 0, 0, w, h, rad); g.clip();
    overlay(g, this.grain, 0, 0, w, h, 0.06, 'soft-light');
    g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.ellipse(w * 0.3, h * 0.1, w * 0.35, h * 0.35, -0.05, 0, Math.PI * 2); g.fill();
    const bi = h * 0.11, bl = Math.max(1.5, h * 0.028); g.strokeStyle = ink; g.lineWidth = bl; rr(g, bi, bi, w - 2 * bi, h - 2 * bi, rad * 0.55); g.stroke();
    g.fillStyle = ink; g.textBaseline = 'alphabetic';
    let size = h * (header ? 0.46 : 0.5); const sp = header ? 0.16 : 0.06;
    const setF = () => { g.font = `700 ${size}px Archivo`; g.fontStretch = header ? 'expanded' : 'semi-expanded'; g.letterSpacing = `${size * sp}px`; };
    setF();
    const T = text.toUpperCase(), R = (right ?? '').toUpperCase(), maxW = w - bi * 2 - h * 0.9;
    while (g.measureText(T + (R ? '   ' + R : '')).width > maxW) { size *= 0.97; setF(); }
    const cap = g.measureText('H').actualBoundingBoxAscent, base = h / 2 + cap / 2;
    if (header) this.E.headCap = cap; else this.E.capPx = Math.min(this.E.capPx ?? Infinity, cap);
    if (header || !R) { g.textAlign = header ? 'center' : 'left'; g.fillText(T, header ? w / 2 + size * sp / 2 : bi + h * 0.45, base); }
    else { g.textAlign = 'left'; g.fillText(T, bi + h * 0.45, base); g.textAlign = 'right'; g.fillText(R, w - bi - h * 0.45, base); }
    g.letterSpacing = '0px'; g.fontStretch = 'normal';
    const chip = (x, y, rad0) => { g.fillStyle = '#1d1a18'; g.beginPath(); const k = 9; for (let i = 0; i <= k; i++) { const a = (i / k) * Math.PI * 2, rr2 = rad0 * (0.6 + r() * 0.6); g.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); } g.fill(); g.fillStyle = 'rgba(122,72,40,0.55)'; g.beginPath(); g.arc(x + rad0 * 0.15, y + rad0 * 0.1, rad0 * 0.35, 0, Math.PI * 2); g.fill(); };
    const holes = [[h * 0.24, h / 2], [w - h * 0.24, h / 2]];
    for (const [hx, hy] of holes) if (r() < 0.75) chip(hx + (r() - 0.5) * h * 0.06, hy + (r() - 0.5) * h * 0.06, h * (0.08 + r() * 0.06));
    if (r() < 0.6) chip(h + r() * (w - 2 * h), r() < 0.5 ? 0 : h, h * (0.04 + r() * 0.05));
    g.restore();
    for (const [hx, hy] of holes) { g.fillStyle = '#9B7A45'; g.beginPath(); g.arc(hx, hy, h * 0.065, 0, Math.PI * 2); g.fill(); g.fillStyle = '#2a2622'; g.beginPath(); g.arc(hx, hy, h * 0.035, 0, Math.PI * 2); g.fill(); g.fillStyle = 'rgba(255,240,200,0.35)'; g.beginPath(); g.arc(hx - h * 0.02, hy - h * 0.025, h * 0.018, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 1; rr(g, 0.5, 0.5, w - 1, h - 1, rad); g.stroke();
    return c;
  }
  makeEnBoard() {
    const c = mk(this.WW, this.HH), g = c.getContext('2d'), e = this.E, E = this.P.enamel;
    g.drawImage(this.wall, 0, 0);
    g.save(); g.shadowColor = 'rgba(25,20,15,0.32)'; g.shadowBlur = e.pad * 1.3; g.shadowOffsetY = e.pad * 0.5; g.fillStyle = E.board; rr(g, e.bx, e.by, e.bw, e.bh, e.pad * 0.25); g.fill(); g.restore();
    g.save(); rr(g, e.bx, e.by, e.bw, e.bh, e.pad * 0.25); g.clip(); overlay(g, this.grain, e.bx, e.by, e.bw, e.bh, 0.16, 'soft-light'); overlay(g, mottle(Math.round(e.bw), Math.round(e.bh), 17, 14), e.bx, e.by, e.bw, e.bh, 0.12, 'soft-light'); g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = e.pad * 0.12; rr(g, e.bx + e.pad * 0.3, e.by + e.pad * 0.3, e.bw - e.pad * 0.6, e.bh - e.pad * 0.6, e.pad * 0.15); g.stroke();
    if (this.header) this.shadowPlate(g, this.header, e.bx + e.pad, e.by + e.padY, 1);
    for (let sl = 0; sl < this.plan.slots; sl++) { const y = e.slotY(sl); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(e.bx + e.pad * 0.8, y - e.ph * 0.06, e.bw - e.pad * 1.6, e.ph * 0.05); g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(e.bx + e.pad * 0.8, y - e.ph * 0.06, e.bw - e.pad * 1.6, 1); }
    return c;
  }
  shadowPlate(g, img, x, y, k) { g.save(); g.shadowColor = 'rgba(0,0,0,0.4)'; g.shadowBlur = img.height * 0.12 * k; g.shadowOffsetY = img.height * 0.07 * k; g.shadowOffsetX = img.height * 0.03 * k; g.drawImage(img, x, y); g.restore(); }
  drawEnamel(t) {
    const g = this.g, e = this.E; g.drawImage(this.enBoard, 0, 0);
    for (const p of this.plan.plates) {
      const a = plateAngle(p, t); if (a == null) continue;
      const h = p.img.height, w = p.img.width, F = h * 9, yv = Math.cos(a) * h;
      const x0 = e.bx + e.pad, hy = e.slotY(p.slot), strips = 24;
      g.save();
      g.fillStyle = `rgba(0,0,0,${0.32 - 0.2 * Math.sin(a)})`; g.filter = `blur(${h * (0.08 + 0.3 * Math.sin(a))}px)`; g.fillRect(x0 + h * 0.04, hy + h * 0.07 + Math.sin(a) * h * 0.2, w, yv); g.filter = 'none';
      for (let i = 0; i < strips; i++) {
        const s0 = i / strips, s1 = (i + 1) / strips, z0 = Math.sin(a) * h * s0, z1 = Math.sin(a) * h * s1, k0 = F / (F - z0), k1 = F / (F - z1);
        const y0 = hy + Math.cos(a) * h * s0 * k0, y1 = hy + Math.cos(a) * h * s1 * k1, kk = (k0 + k1) / 2;
        g.drawImage(p.img, 0, s0 * h, w, h / strips, x0 + w / 2 - (w / 2) * kk, y0, w * kk, y1 - y0 + 0.7);
      }
      const shade = Math.sin(a) * 0.35; if (shade > 0.01) { g.fillStyle = `rgba(255,255,255,${shade * 0.4})`; g.fillRect(x0, hy, w, yv); }
      g.restore();
    }
  }

  // ---------------------------------------------------------------- measures for the checks
  // Every text's cap height in output pixels (smallest over the camera move) and its box at the end.
  measure() {
    const look = this.s.look, out = { look, items: [], box: null, cam: this.camMode };
    const end = this.plan.duration;
    const push = (it) => {
      const sMin = Math.min(this.minScaleAt(it.x0), this.minScaleAt(it.x1));
      const [ox0, oy0] = this.toOut(it.x0, it.y0, end), [ox1, oy1] = this.toOut(it.x1, it.y1, end);
      out.items.push({ role: it.role, text: it.text, capPx: +(it.cap * sMin).toFixed(1), fg: it.fg, bg: it.bg, x0: Math.round(ox0), y0: Math.round(oy0), x1: Math.round(ox1), y1: Math.round(oy1) });
    };
    if (look === 'splitflap') {
      const L = this.L; this.half('H', 'top');
      const rows = new Map(); for (const c of L.cells) { const r = rows.get(c.row) ?? { x0: Infinity, x1: -Infinity, y: c.y }; r.x0 = Math.min(r.x0, c.x); r.x1 = Math.max(r.x1, c.x + L.cw); rows.set(c.row, r); }
      for (const [row, r] of rows) push({ role: 'flap', text: `row ${row + 1}`, cap: L.capPx, fg: this.P.flapInk, bg: this.P.flap, x0: r.x0, x1: r.x1, y0: r.y + (L.ch - L.capPx) / 2, y1: r.y + (L.ch + L.capPx) / 2 });
      for (const t of L.texts) push(t);
    }
    if (look === 'felt') for (const t of this.F.texts) push(t);
    if (look === 'trivision') for (const t of this.T.texts) push(t);
    if (look === 'enamel') { for (const t of this.E.texts) push(t); if (this.s.header) push({ role: 'header', text: this.s.header, cap: this.E.headCap, fg: this.P.enamel.headerInk, bg: this.P.enamel.header, x0: this.E.bx + this.E.pad, x1: this.E.bx + this.E.pad + this.E.pw, y0: this.E.by + this.E.padY, y1: this.E.by + this.E.padY + this.E.headH }); }
    const b = this.box, [a0, b0] = this.toOut(b.x, b.y, 0), [a1, b1] = this.toOut(b.x + b.w, b.y + b.h, 0), [c0, d0] = this.toOut(b.x, b.y, end), [c1, d1] = this.toOut(b.x + b.w, b.y + b.h, end);
    out.box = { start: [a0, b0, a1, b1].map(Math.round), end: [c0, d0, c1, d1].map(Math.round), W: this.W, H: this.H };
    return out;
  }

  frame(t) {
    const look = this.s.look;
    if (look === 'splitflap') this.drawSplit(t);
    if (look === 'felt') this.drawFelt(t);
    if (look === 'trivision') this.drawTri(t);
    if (look === 'enamel') this.drawEnamel(t);
    this.project(t);
    return true;
  }
  // the same frame with every text hidden is not needed: lint measures colours itself
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
