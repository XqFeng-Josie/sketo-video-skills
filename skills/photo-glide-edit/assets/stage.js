// The glide stage: photo analysis (faces with pico.js, saliency, light point) and a WebGL2 renderer.
// Driven over CDP by render.mjs: stage.analyze(url), stage.init(opts), await stage.frame(spec), stage.capture(q).
"use strict";
(() => {
  const S = {};
  let cascade = null;

  // ---------- analysis ----------
  async function loadCascade() {
    if (cascade) return cascade;
    const r = await fetch("vendor/facefinder");
    const bytes = new Int8Array(await r.arrayBuffer());
    cascade = pico.unpack_cascade(bytes);
    return cascade;
  }

  function grayOf(bmp, long) {
    const k = long / Math.max(bmp.width, bmp.height);
    const w = Math.max(8, Math.round(bmp.width * k)), h = Math.max(8, Math.round(bmp.height * k));
    const c = new OffscreenCanvas(w, h), x = c.getContext("2d", { willReadFrequently: true });
    x.drawImage(bmp, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data;
    const g = new Uint8Array(w * h), rgb = new Float32Array(w * h * 3);
    for (let i = 0; i < w * h; i++) {
      g[i] = (2 * d[i * 4] + 7 * d[i * 4 + 1] + d[i * 4 + 2]) / 10;
      rgb[i * 3] = d[i * 4] / 255; rgb[i * 3 + 1] = d[i * 4 + 1] / 255; rgb[i * 3 + 2] = d[i * 4 + 2] / 255;
    }
    return { w, h, g, rgb };
  }

  // Frontal faces with pico.js. One scan is fragile (a face found at 480 rows can vanish at 479), so the
  // photo is scanned at two sizes with a fine step, and overlapping hits are merged, keeping the best
  // score. False positives score 2-11 on the test sets; real faces 12-80.
  function faces(bmp) {
    const all = [];
    for (const long of [640, 800]) {
      const { w, h, g } = grayOf(bmp, long);
      const short = Math.min(w, h);
      const params = { shiftfactor: 0.07, minsize: Math.max(24, Math.round(short * 0.04)), maxsize: Math.round(short * 0.9), scalefactor: 1.06 };
      let dets = pico.run_cascade({ pixels: g, nrows: h, ncols: w, ldim: w }, cascade, params);
      // weak hits never make a face, and clustering is quadratic: drop them first
      dets = pico.cluster_detections(dets.filter((d) => d[3] > 2), 0.2);
      for (const d of dets) all.push({ x: d[1] / w, y: d[0] / h, s: d[2] / w, sy: d[2] / h, q: d[3] });
    }
    all.sort((a, b) => b.q - a.q);
    const kept = [];
    for (const d of all) {
      const near = kept.find((k) => Math.hypot(k.x - d.x, (k.y - d.y) * (k.sy / k.s)) < 0.5 * Math.max(k.s, d.s));
      if (near) { near.hits++; continue; }
      kept.push({ ...d, hits: 1 });
    }
    // a face must score 12, or 9 when both scans agree, and be mostly skin-toned at its
    // centre (pico finds "faces" in lemons and flowers; their colour gives them away)
    const { w, h, rgb } = grayOf(bmp, 320);
    const skinAt = (i) => { const R = rgb[i] * 255, G = rgb[i + 1] * 255, B = rgb[i + 2] * 255;
      const cb = 128 - 0.1687 * R - 0.3313 * G + 0.5 * B, cr = 128 + 0.5 * R - 0.4187 * G - 0.0813 * B;
      return cb > 77 && cb < 130 && cr > 133 && cr < 180 && R > 45; };
    // in warm light (a lamp-lit bar, steam over a counter) half the photo is "skin": then a face must be
    // clearly more skin-toned than the photo around it
    let skinN = 0; for (let i = 0; i < w * h; i++) if (skinAt(i * 3)) skinN++;
    const base = skinN / (w * h);
    const skinShare = (d) => {
      let n = 0, k = 0;
      const r = d.s * 0.3 * w;
      for (let y = Math.round(d.y * h - r); y <= Math.round(d.y * h + r); y++) for (let x = Math.round(d.x * w - r); x <= Math.round(d.x * w + r); x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        const i = (y * w + x) * 3, R = rgb[i] * 255, G = rgb[i + 1] * 255, B = rgb[i + 2] * 255;
        const cb = 128 - 0.1687 * R - 0.3313 * G + 0.5 * B, cr = 128 + 0.5 * R - 0.4187 * G - 0.0813 * B;
        n++; if (cb > 77 && cb < 130 && cr > 133 && cr < 180 && R > 45) k++;
      }
      return n ? k / n : 0;
    };
    // a large face is a close-up, which pico scores far higher (a daisy filling the frame scored 16; real
    // close-ups 75-350)
    return kept.filter((d) => { if (!(d.q >= 12 || (d.q >= 9 && d.hits >= 2))) return false; if (d.s > 0.22 && d.q < 40) return false; const sk = skinShare(d); return sk >= 0.3 && sk >= Math.min(0.85, base * 1.8); }).map(({ hits, ...d }) => d);
  }

  // Subject without a face: frequency-tuned colour saliency (distance of the blurred colour from the
  // photo's mean, Achanta et al. 2009) plus edge density, a skin-tone bonus and a centre prior. The
  // focus is the weighted centre of the strongest 30%, and the box their 10-90% spread.
  function saliency(bmp) {
    const { w, h, rgb } = grayOf(bmp, 64);
    const N = w * h, lab = new Float32Array(N * 3), skin = new Float32Array(N), g = new Float32Array(N);
    const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    for (let i = 0; i < N; i++) {
      const [r, gg, b] = [rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]].map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
      const X = (0.4124 * r + 0.3576 * gg + 0.1805 * b) / 0.9505, Y = 0.2126 * r + 0.7152 * gg + 0.0722 * b, Z = (0.0193 * r + 0.1192 * gg + 0.9505 * b) / 1.089;
      lab[i * 3] = 116 * f(Y) - 16; lab[i * 3 + 1] = 500 * (f(X) - f(Y)); lab[i * 3 + 2] = 200 * (f(Y) - f(Z));
      const R = rgb[i * 3] * 255, G = rgb[i * 3 + 1] * 255, B = rgb[i * 3 + 2] * 255;
      const cb = 128 - 0.1687 * R - 0.3313 * G + 0.5 * B, cr = 128 + 0.5 * R - 0.4187 * G - 0.0813 * B;
      skin[i] = cb > 77 && cb < 127 && cr > 136 && cr < 173 && R > 60 ? 1 : 0;
      g[i] = Y;
    }
    const blur = (src, ch) => { // 5x5 box, per channel
      const o = new Float32Array(src.length);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < ch; c++) {
        let s = 0, n = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; s += src[(yy * w + xx) * ch + c]; n++; }
        o[(y * w + x) * ch + c] = s / n;
      }
      return o;
    };
    const lb = blur(lab, 3), sk = blur(skin, 1);
    const mean = [0, 0, 0];
    for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) mean[c] += lab[i * 3 + c] / N;
    const ft = new Float32Array(N), e = new Float32Array(N);
    const at = (x, y) => g[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];
    let mf = 1e-6, me = 1e-6;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      ft[i] = Math.hypot(lb[i * 3] - mean[0], lb[i * 3 + 1] - mean[1], lb[i * 3 + 2] - mean[2]);
      e[i] = Math.hypot(at(x + 1, y) - at(x - 1, y), at(x, y + 1) - at(x, y - 1));
      mf = Math.max(mf, ft[i]);
    }
    const eb = blur(e, 1);
    for (let i = 0; i < N; i++) me = Math.max(me, eb[i]);
    const S = new Float32Array(N);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, dx = (x + 0.5) / w - 0.5, dy = (y + 0.5) / h - 0.5;
      S[i] = (0.55 * ft[i] / mf + 0.45 * eb[i] / me) * (1 + 0.8 * sk[i]) * (1 - 1.6 * (dx * dx + dy * dy));
    }
    const sorted = Array.from(S).sort((a, b) => b - a), cut = sorted[Math.floor(N * 0.3)];
    let sx = 0, sy = 0, sw = 0; const xs = [], ys = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = S[y * w + x]; if (v < cut) continue;
      const k = v * v; sx += k * (x + 0.5) / w; sy += k * (y + 0.5) / h; sw += k; xs.push((x + 0.5) / w); ys.push((y + 0.5) / h);
    }
    xs.sort((a, b) => a - b); ys.sort((a, b) => a - b);
    const q = (a, t) => a[Math.min(a.length - 1, Math.floor(a.length * t))];
    // how much the subject stands out: the strongest tenth against the photo's median (0 flat, 1 a clear subject)
    const top = sorted[Math.floor(N * 0.1)], med = sorted[Math.floor(N * 0.5)];
    const salient = Math.max(0, Math.min(1, (top / Math.max(1e-6, med) - 1.6) / 2.4));
    return { focus: [sx / sw, sy / sw], box: [q(xs, 0.1), q(ys, 0.1), q(xs, 0.9), q(ys, 0.9)], salient };
  }

  // Where the light comes from: the brightest, warmest soft blob, favouring the upper part of the photo.
  function lightPoint(bmp) {
    const { w, h, rgb } = grayOf(bmp, 48);
    let L = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) L[i] = 0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2];
    for (let pass = 0; pass < 3; pass++) {
      const o = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        let s = 0, n = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { const xx = x + i, yy = y + j; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; s += L[yy * w + xx]; n++; }
        o[y * w + x] = s / n;
      }
      L = o;
    }
    let best = -1, bi = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, warm = 1 + 0.4 * (rgb[i * 3] - rgb[i * 3 + 2]);
      const v = L[i] ** 3 * warm * (1.15 - 0.5 * (y / h));
      if (v > best) { best = v; bi = i; }
    }
    const sorted = Array.from(L).sort((a, b) => b - a);
    const peak = sorted[Math.floor(sorted.length * 0.02)];
    const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    const med = sorted[Math.floor(sorted.length * 0.5)];
    // Real light: a bright, compact source (the sun, a window, a lamp, light breaking through leaves) that
    // stands well above its own surroundings. A flat bright sky or a white wall is not a source: it gets
    // glow, never shafts (owner, 2026-12-20: shafts come only from light in the photo).
    const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const bx = bi % w, by = Math.floor(bi / w), c0 = L[bi];
    // the source's size: connected pixels within 6% of its brightness (flood fill)
    const seen = new Uint8Array(w * h), stack = [bi]; seen[bi] = 1; let area = 0;
    while (stack.length) { const j = stack.pop(); area++; const x = j % w, y = Math.floor(j / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const k = yy * w + xx; if (!seen[k] && L[k] >= c0 * 0.94) { seen[k] = 1; stack.push(k); } } }
    const share = area / (w * h);
    // its surroundings: a ring a little beyond the source
    const rad = Math.sqrt(area / Math.PI), r0 = rad + 2, r1 = rad + 2 + Math.max(3, w * 0.12);
    let rs = 0, rn = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const d = Math.hypot(x - bx, y - by); if (d >= r0 && d <= r1) { rs += L[y * w + x]; rn++; } }
    const ring = rn ? rs / rn : med;
    const shaft = ss(0.72, 0.9, c0) * ss(0.12, 0.3, c0 - ring) * (1 - ss(0.05, 0.16, share));
    return { x: ((bi % w) + 0.5) / w, y: (Math.floor(bi / w) + 0.5) / h, peak, mean, med, share, ring, shaft };
  }

  // For pair-aware ordering: the photo's mean colour (Lab) and a 12x12 grid of how busy each area is
  // (mean gradient of luminance, 0 = flat sky, 1 = foliage or berries).
  function texture12(bmp) {
    const { w, h, rgb } = grayOf(bmp, 96);
    const L = new Float32Array(w * h); let r = 0, g = 0, b = 0;
    for (let i = 0; i < w * h; i++) { L[i] = 0.2126 * rgb[i * 3] + 0.7152 * rgb[i * 3 + 1] + 0.0722 * rgb[i * 3 + 2]; r += rgb[i * 3]; g += rgb[i * 3 + 1]; b += rgb[i * 3 + 2]; }
    const N = 12, grid = new Array(N * N).fill(0), cnt = new Array(N * N).fill(0);
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const gm = Math.hypot(L[y * w + x + 1] - L[y * w + x - 1], L[(y + 1) * w + x] - L[(y - 1) * w + x]);
      const k = Math.min(N - 1, Math.floor(y / h * N)) * N + Math.min(N - 1, Math.floor(x / w * N));
      grid[k] += gm; cnt[k]++;
    }
    const busy = grid.map((v, k) => Math.min(1, v / Math.max(1, cnt[k]) / 0.12));
    // lightness per cell (L*, 0-100), for how pale the part of the photo on screen is
    const lsum = new Array(N * N).fill(0), lcnt = new Array(N * N).fill(0);
    const fL = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), linC = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, Y = 0.2126 * linC(rgb[i * 3]) + 0.7152 * linC(rgb[i * 3 + 1]) + 0.0722 * linC(rgb[i * 3 + 2]);
      const k = Math.min(N - 1, Math.floor(y / h * N)) * N + Math.min(N - 1, Math.floor(x / w * N));
      lsum[k] += 116 * fL(Y) - 16; lcnt[k]++;
    }
    const light = lsum.map((v, k) => +(v / Math.max(1, lcnt[k])).toFixed(1));
    const n = w * h, f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
    const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    const R = lin(r / n), G = lin(g / n), B = lin(b / n);
    const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.9505, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.089;
    // an 8x8 grey thumbnail, for spotting near-duplicates
    const thumb = [];
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) {
      let s = 0, c = 0;
      for (let y = Math.floor(j * h / 8); y < Math.floor((j + 1) * h / 8); y++) for (let x = Math.floor(i * w / 8); x < Math.floor((i + 1) * w / 8); x++) { s += L[y * w + x]; c++; }
      thumb.push(+(s / Math.max(1, c)).toFixed(3));
    }
    return { busy, light, thumb, lab: [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))] };
  }

  S.analyze = async (url) => {
    await loadCascade();
    const bmp = await createImageBitmap(await (await fetch(url)).blob());
    const f = faces(bmp);
    const light = lightPoint(bmp);
    let focus, box, hasFaces = false, salient = 0;
    const qmax = Math.max(0, ...f.map((d) => d.q));
    const big = f.filter((d) => d.s > 0.035 && d.q >= Math.max(12, 0.35 * qmax));
    if (big.length) {
      hasFaces = true;
      // head and shoulders around every face
      let x0 = 1, y0 = 1, x1 = 0, y1 = 0, wx = 0, wy = 0, ws = 0;
      for (const d of big) {
        x0 = Math.min(x0, d.x - d.s * 0.8); x1 = Math.max(x1, d.x + d.s * 0.8);
        y0 = Math.min(y0, d.y - d.sy * 0.8); y1 = Math.max(y1, d.y + d.sy * 1.2);
        wx += d.x * d.s; wy += d.y * d.s; ws += d.s;
      }
      box = [Math.max(0, x0), Math.max(0, y0), Math.min(1, x1), Math.min(1, y1)];
      focus = [wx / ws, wy / ws];
    } else {
      const sal = saliency(bmp);
      focus = sal.focus; salient = sal.salient;
      // the subject box for framing: the salient core, never larger than a third of the photo each way
      const cx = focus[0], cy = focus[1];
      const hw = Math.min(0.17, (sal.box[2] - sal.box[0]) / 2), hh = Math.min(0.17, (sal.box[3] - sal.box[1]) / 2);
      box = [cx - hw, cy - hh, cx + hw, cy + hh];
    }
    const tx = texture12(bmp);
    const out = { w: bmp.width, h: bmp.height, faces: hasFaces, faceList: big, focus, box, salient, light, busy: tx.busy, lgrid: tx.light, lab: tx.lab, thumb: tx.thumb };
    bmp.close();
    return out;
  };

  // ---------- GL ----------
  let gl, W, H, prog = {}, fbo = {}, quad, look, photos = [], cache = new Map(), capTex = null, capAspect = 1;

  const VS = `#version 300 es
  const vec2 P[3] = vec2[3](vec2(-1.,-1.), vec2(3.,-1.), vec2(-1.,3.));
  out vec2 v_uv;
  void main(){ vec2 p = P[gl_VertexID]; v_uv = p*.5+.5; gl_Position = vec4(p,0.,1.); }`;

  const HEAD = `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec2 v_uv; out vec4 o;
  float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
  `;

  // Layers: each photo sampled along its own motion over the shutter (box filter), in linear light.
  const FS_COMP = HEAD + `
  uniform sampler2D t0, t1, t2;
  uniform vec2 res;
  uniform vec4 L0, L1, L2;   // offset.xy (px from frame centre, y down), zoom-scaled size w, h (px)
  uniform vec4 V0, V1, V2;   // velocity.xy (px per frame), zoom rate (per frame, relative), alpha
  uniform vec3 G0, G1, G2;   // echo ghost: offset.xy (px) and its share of the layer (0 = none)
  uniform float shutter;     // share of a frame the shutter is open
  uniform int n;             // layers in use
  uniform vec3 ground;       // linear colour shown where no photo is
  const int K = 16;
  vec3 layer(sampler2D t, vec2 p, vec4 L, vec4 V, float jit){
    // a soft (Gaussian-weighted) shutter: streaks fade at their ends instead of stopping hard
    vec3 acc = vec3(0.); float ws = 0.;
    for (int i=0;i<K;i++){
      float x = (float(i)+jit)/float(K)*2.-1.;
      float w = exp(-x*x*2.2);
      float dt = x*.5*shutter;
      vec2 off = L.xy + V.xy*dt;
      float zs = 1. + V.z*dt;
      vec2 uv = (p - off)/(L.zw*zs) + .5;
      acc += textureLod(t, uv, 0.).rgb*w; ws += w;
    }
    return acc/ws;
  }
  // a layer and, for the echo, one trailing ghost of the same photo mixed in at its share
  vec3 lay(sampler2D t, vec2 p, vec4 L, vec4 V, vec3 G, float jit){
    vec3 c = layer(t, p, L, V, jit);
    if (G.z > 0.){ vec4 L2 = L; L2.xy += G.xy; c = mix(c, layer(t, p, L2, V, jit), G.z); }
    return c;
  }
  void main(){
    vec2 p = vec2(gl_FragCoord.x, res.y - gl_FragCoord.y) - res*.5;
    float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715))));
    vec3 c = vec3(0.); float a = 0.;
    // the dissolve mixes in display space, as an editor's opacity does: two bright photos stay two
    // photos instead of averaging up into a pale haze (blur and light stay linear)
    const float G = 1./2.2;
    if (n>0){ c += pow(lay(t0,p,L0,V0,G0,jit), vec3(G))*V0.w; a += V0.w; }
    if (n>1){ c += pow(lay(t1,p,L1,V1,G1,jit), vec3(G))*V1.w; a += V1.w; }
    if (n>2){ c += pow(lay(t2,p,L2,V2,G2,jit), vec3(G))*V2.w; a += V2.w; }
    c += pow(ground, vec3(G))*max(0.,1.-a);
    o = vec4(pow(c, vec3(2.2)),1.);
  }`;

  // Bright part of the frame, the source of the light shafts.
  const FS_BRIGHT = HEAD + `
  uniform sampler2D src, meanTex, localTex; uniform float thr; uniform vec3 tint;
  void main(){
    vec3 c = texture(src, v_uv).rgb;
    float l = lum(c);
    float m = 0.;
    for (int j=0;j<9;j++){ vec2 q = vec2(float(j%3), float(j/3))*.33 + .17; m += lum(texture(meanTex, q).rgb); }
    m /= 9.;
    float t = max(thr, m*1.7);
    // light that breaks around edges (leaves, hair, window bars) makes shafts; a flat bright sky only
    // glows: weight the bright pass by local contrast against a 1/8-resolution blur
    float lb = lum(texture(localTex, v_uv).rgb);
    float edge = smoothstep(.03, .2, abs(l - lb)/(lb + .05));
    float k = smoothstep(t, t+.3, l) * mix(.3, 1., edge);
    o = vec4(c*k*mix(vec3(1.), tint, .6), 1.);
  }`;

  // Highlights only: the glow lives in the light parts of the frame, never over shadows.
  const FS_HI = HEAD + `
  uniform sampler2D src, meanTex; uniform float hiThr;
  void main(){
    vec3 c = texture(src, v_uv).rgb;
    float m = 0.;
    for (int j=0;j<9;j++){ vec2 q = vec2(float(j%3), float(j/3))*.33 + .17; m += lum(texture(meanTex, q).rgb); }
    m /= 9.;
    float t = max(hiThr, m*1.3);
    o = vec4(c*smoothstep(t, t+.5, lum(c)), 1.);
  }`;

  // Light shafts: radial blur of the bright pass toward the light point (volumetric light scattering,
  // GPU Gems 3 ch. 13), with a fixed per-pixel jitter so it never bands.
  const FS_RAYS = HEAD + `
  uniform sampler2D src; uniform vec2 light; uniform float density, decay, weight; uniform vec2 res;
  const int N = 72;
  float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
  void main(){
    vec2 uv = v_uv;
    vec2 d = (uv - light) * density / float(N);
    uv -= d * ign(gl_FragCoord.xy);
    float ill = 1.; vec3 acc = vec3(0.);
    for (int i=0;i<N;i++){
      uv -= d;
      vec2 q = clamp(uv, vec2(0.), vec2(1.));
      acc += texture(src, q).rgb * ill * weight;
      ill *= decay;
    }
    o = vec4(acc, 1.);
  }`;

  // Bloom pyramid (13-tap down, 9-tap tent up).
  const FS_DOWN = HEAD + `
  uniform sampler2D src; uniform vec2 texel;
  void main(){
    vec2 t = texel;
    vec3 a = texture(src, v_uv + t*vec2(-2.,2.)).rgb, b = texture(src, v_uv + t*vec2(0.,2.)).rgb, c = texture(src, v_uv + t*vec2(2.,2.)).rgb;
    vec3 d = texture(src, v_uv + t*vec2(-2.,0.)).rgb, e = texture(src, v_uv).rgb, f = texture(src, v_uv + t*vec2(2.,0.)).rgb;
    vec3 g = texture(src, v_uv + t*vec2(-2.,-2.)).rgb, h = texture(src, v_uv + t*vec2(0.,-2.)).rgb, i = texture(src, v_uv + t*vec2(2.,-2.)).rgb;
    vec3 j = texture(src, v_uv + t*vec2(-1.,1.)).rgb, k = texture(src, v_uv + t*vec2(1.,1.)).rgb, l = texture(src, v_uv + t*vec2(-1.,-1.)).rgb, m = texture(src, v_uv + t*vec2(1.,-1.)).rgb;
    vec3 s = e*.125 + (a+c+g+i)*.03125 + (b+d+f+h)*.0625 + (j+k+l+m)*.125;
    o = vec4(s,1.);
  }`;
  const FS_UP = HEAD + `
  uniform sampler2D low, high; uniform vec2 texel; uniform float mixHigh;
  void main(){
    vec2 t = texel;
    vec3 s = texture(low, v_uv).rgb*4.;
    s += (texture(low, v_uv+vec2(-t.x,0.)).rgb + texture(low, v_uv+vec2(t.x,0.)).rgb + texture(low, v_uv+vec2(0.,t.y)).rgb + texture(low, v_uv+vec2(0.,-t.y)).rgb)*2.;
    s += texture(low, v_uv+t).rgb + texture(low, v_uv-t).rgb + texture(low, v_uv+vec2(t.x,-t.y)).rgb + texture(low, v_uv+vec2(-t.x,t.y)).rgb;
    o = vec4(s/16. + texture(high, v_uv).rgb*mixHigh, 1.);
  }`;

  // Finish: swirl focus toward the edges, soft-focus glow, shafts, tone, grain, caption.
  const FS_FINISH = HEAD + `
  uniform sampler2D comp, rays, bloom, soft, cap, meanTex;
  uniform vec2 res; uniform float frameNo;
  uniform float swirl, defocus, rayGain, bloomGain, flash, capAlpha, lift, white, shoulder, sat, grain, curve, blackPull;
  uniform vec3 rayTint, bloomTint, shadowTint, highTint;
  uniform vec4 capRect; // x, y, w, h in uv (y down)
  float hash(uvec3 v){ v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; return float(v.x & 0xffffffu)/16777215.; }
  // the reference's tone curve on sRGB codes (16->25 ... 240->220), extended linearly at both ends
  float refCurve(float x){
    float X[10] = float[10](0., 16., 48., 80., 112., 144., 176., 208., 240., 255.);
    float Y[10] = float[10](6.5, 25., 62., 97., 125., 152., 175., 200., 220., 229.4);
    float c = clamp(x, 0., 1.)*255.;
    for (int i=0;i<9;i++){ if (c <= X[i+1]) return mix(Y[i], Y[i+1], (c - X[i])/(X[i+1]-X[i]))/255.; }
    return Y[9]/255.;
  }
  vec3 toSRGB(vec3 c){ c = max(c, 0.); return mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-.055, step(.0031308, c)); }
  void main(){
    vec2 px = v_uv*res; vec2 c = res*.5;
    vec2 d = px - c; float hd = length(c);
    float r = length(d)/hd;
    // swirl: rotational blur that grows toward the edges (the "swirl focus" of old Petzval lenses)
    float th = swirl * pow(smoothstep(.28, 1.05, r), 1.4);
    vec3 col = vec3(0.);
    const int M = 24;
    float jit = fract(52.9829189*fract(dot(px, vec2(.06711056,.00583715))));
    for (int i=0;i<M;i++){
      float a = ((float(i)+jit)/float(M) - .5) * th;
      float ca = cos(a), sa = sin(a);
      vec2 q = c + vec2(ca*d.x - sa*d.y, sa*d.x + ca*d.y);
      col += texture(comp, q/res).rgb;
    }
    col /= float(M);
    // soft focus toward the edges: blend with the blurred frame
    vec3 sf = texture(soft, v_uv).rgb;
    col = mix(col, sf, defocus*smoothstep(.45, 1.15, r));
    // frame brightness (from the smallest bloom level) decides how much light can still be added
    float mean = 0.;
    for (int j=0;j<9;j++){ vec2 q = vec2(float(j%3), float(j/3))*.33 + .17; mean += lum(texture(meanTex, q).rgb); }
    mean /= 9.;
    float room = 1. - smoothstep(.18, .62, mean);
    // glow: the blurred highlights added back as light (they never lift the shadows)
    vec3 b = texture(bloom, v_uv).rgb/5.*bloomTint;
    // the glow spills into the darker surroundings of a light and rolls off where the frame is already
    // near white, so a sun or a white wall doesn't swell into a blown patch
    col += b*bloomGain*(.25 + .75*room)*(1. - .75*smoothstep(.35, .9, lum(col)));
    // light shafts, screened, stronger when the frame has room for light
    vec3 ry = texture(rays, v_uv).rgb*rayTint*rayGain*(.3 + .7*room)*(1. + 2.5*flash*(.3 + .7*room));
    col = 1. - (1. - col)*(1. - min(ry, vec3(1.)));
    // the flash: an exposure burst made of the frame's own light (its highlights and itself), never a white card
    // scaled by the room the frame has for light, so a bright window photo flares without blowing out
    col += flash*(b*1.4 + col*.2)*(1. - .35*r)*(.15 + .85*room);
    // tone in display space: lifted blacks, a soft shoulder, gentle saturation, split tint
    vec3 s = toSRGB(col);
    // keep deep tones: if even the darkest part of the frame (from the 1/64 pyramid level) sits high, as
    // when two pale photos cross or a hazy photo fills the frame, pull the black point down to meet it
    float dmin = 1.;
    for (int j=0;j<25;j++){ vec2 q = vec2(float(j%5), float(j/5))*.2 + .1; dmin = min(dmin, lum(toSRGB(texture(meanTex, q).rgb))); }
    float bp = clamp(dmin - .08, 0., .22)*blackPull;
    s = (s - bp)/(1. - bp);
    s = s*(1.+shoulder)/(s+shoulder);
    s = lift + (white-lift)*s;
    s = mix(s, vec3(refCurve(s.r), refCurve(s.g), refCurve(s.b)), curve);
    float l = lum(s);
    s = mix(vec3(l), s, sat);
    s += shadowTint*(1.-smoothstep(.0,.55,l)) + highTint*smoothstep(.45,1.,l);
    // caption (premultiplied, display space)
    vec2 cu = (vec2(v_uv.x, 1.-v_uv.y) - capRect.xy)/capRect.zw;
    if (capAlpha > 0. && all(greaterThanEqual(cu, vec2(0.))) && all(lessThanEqual(cu, vec2(1.)))){
      vec4 t = texture(cap, cu);
      s = s*(1.-t.a*capAlpha) + t.rgb*capAlpha;
    }
    // grain, fine and moving
    uvec2 ip = uvec2(px); uint fn = uint(frameNo); float g = hash(uvec3(ip, fn)) + hash(uvec3(ip.yx + 7u, fn + 911u)) - 1.;
    s += g*grain*(1.-.6*l);
    o = vec4(clamp(s,0.,1.), 1.);
  }`;

  function compile(fs) {
    const mk = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, mk(gl.VERTEX_SHADER, VS)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
    return { p, u };
  }
  function target(w, h) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h };
  }
  function pass(pr, out, bind) {
    gl.useProgram(pr.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, out ? out.f : null);
    gl.viewport(0, 0, out ? out.w : W, out ? out.h : H);
    let unit = 0;
    const tex = (name, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(pr.u[name], unit); unit++; };
    bind(pr.u, tex);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  async function photoTex(i) {
    if (cache.has(i)) return cache.get(i);
    const p = photos[i];
    const bmp = await createImageBitmap(await (await fetch(p.url)).blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    bmp.close();
    cache.set(i, t);
    return t;
  }
  function evict(keep) {
    for (const [i, t] of cache) if (!keep.has(i)) { gl.deleteTexture(t); cache.delete(i); }
  }

  S.init = async (o) => {
    W = o.W; H = o.H; look = o.look; photos = o.photos;
    const cv = document.getElementById("c"); cv.width = W; cv.height = H; cv.style.width = W + "px"; cv.style.height = H + "px";
    gl = cv.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false, alpha: false, premultipliedAlpha: false });
    if (!gl) throw new Error("WebGL2 is not available");
    if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("float render targets are not available");
    gl.getExtension("OES_texture_float_linear");
    prog.comp = compile(FS_COMP); prog.bright = compile(FS_BRIGHT); prog.rays = compile(FS_RAYS);
    prog.down = compile(FS_DOWN); prog.hi = compile(FS_HI); prog.up = compile(FS_UP); prog.finish = compile(FS_FINISH);
    fbo.comp = target(W, H);
    const hw = Math.round(W / 2), hh = Math.round(H / 2);
    fbo.bright = target(hw, hh); fbo.rays = target(hw, hh);
    fbo.down = []; fbo.up = [];
    let w = W, h = H;
    for (let i = 0; i < 6; i++) { w = Math.max(2, Math.round(w / 2)); h = Math.max(2, Math.round(h / 2)); fbo.down.push(target(w, h)); fbo.up.push(target(w, h)); }
    fbo.hi = target(hw, hh); fbo.gdown = []; fbo.gup = [];
    w = hw; h = hh;
    for (let i = 0; i < 5; i++) { w = Math.max(2, Math.round(w / 2)); h = Math.max(2, Math.round(h / 2)); fbo.gdown.push(target(w, h)); fbo.gup.push(target(w, h)); }
    cache.clear();
    capTex = null;
    if (o.caption && o.caption.text) await makeCaption(o.caption);
    return true;
  };

  // The caption: one line on the held last photo, light type with a soft shade and no plate. `shade` (1
  // by default) is raised by render.mjs when the measured contrast is short of 4.5:1.
  const loadedFonts = new Set();
  async function makeCaption(c) {
    for (const f of c.fonts || []) {
      const key = f.family + f.url;
      if (loadedFonts.has(key)) continue;
      const ff = new FontFace(f.family, `url(${f.url})`, f.range ? { unicodeRange: f.range } : {});
      await ff.load(); document.fonts.add(ff); loadedFonts.add(key);
    }
    const size = Math.round(c.size * W);
    const cv = new OffscreenCanvas(W, Math.round(size * 2.6)), x = cv.getContext("2d");
    x.font = `${c.weight || 400} ${size}px ${c.stack}`;
    x.textAlign = "center"; x.textBaseline = "middle";
    if (c.tracking) x.letterSpacing = `${c.tracking * size}px`;
    const k = c.shade ?? 1, cx = W / 2, cy = cv.height / 2;
    x.fillStyle = c.color || "#fbf6ee";
    // a wide, faint shade first (only when asked for more), then the tight one, then the type itself
    if (k > 1) { x.shadowColor = `rgba(10,7,4,${Math.min(0.5, 0.22 * (k - 1) + 0.12)})`; x.shadowBlur = size * 0.55; x.fillText(c.text, cx, cy); x.fillText(c.text, cx, cy); }
    x.shadowColor = `rgba(12,8,4,${Math.min(0.9, 0.55 * k)})`; x.shadowBlur = size * 0.12;
    x.fillText(c.text, cx, cy);
    x.shadowBlur = 0; x.shadowColor = "transparent"; x.fillText(c.text, cx, cy);
    const m = x.measureText(c.text);
    S.capBox = [(cx - m.width / 2) / W, c.y - (m.actualBoundingBoxAscent || size * 0.7) / H, (cx + m.width / 2) / W, c.y + (m.actualBoundingBoxDescent || size * 0.2) / H];
    const bmp = await createImageBitmap(cv, { premultiplyAlpha: "premultiply" });
    if (capTex) gl.deleteTexture(capTex);
    capTex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, capTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bmp);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    S.capRect = [0, c.y - cv.height / H / 2, 1, cv.height / H];
    return S.capBox;
  }
  S.caption = async (c) => makeCaption(c);

  // Contrast of the caption as drawn: the frame is drawn without and with it. Text pixels are those the
  // caption brightened most; the background is the rest of the caption's tight box, at its 60th
  // percentile (a little brighter than typical, so a glint behind a word counts). Returns the WCAG ratio, and the box (0-1, y down).
  const rel = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const lumOf = (d, i) => 0.2126 * rel(d[i]) + 0.7152 * rel(d[i + 1]) + 0.0722 * rel(d[i + 2]);
  function band() {
    const b = S.capBox, pad = 0.002;
    const x0 = Math.max(0, Math.floor((b[0] - pad) * W)), x1 = Math.min(W, Math.ceil((b[2] + pad) * W));
    const y0 = Math.max(0, Math.floor((b[1] - pad) * H)), y1 = Math.min(H, Math.ceil((b[3] + pad) * H));
    const d = new Uint8Array((x1 - x0) * (y1 - y0) * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.readPixels(x0, H - y1, x1 - x0, y1 - y0, gl.RGBA, gl.UNSIGNED_BYTE, d);
    return d;
  }
  S.captionContrast = async (spec) => {
    if (!capTex || !S.capBox) return null;
    await S.frame({ ...spec, cap: 0 }); const a = band();
    await S.frame({ ...spec, cap: 1 }); const b = band();
    const text = [], rest = [];
    for (let i = 0; i < a.length; i += 4) {
      const la = lumOf(a, i), lb = lumOf(b, i);
      if (lb - la > 0.12 && lb > 0.45) text.push(lb); else rest.push(lb);
    }
    if (text.length < 20) return { ratio: 0, text: text.length, box: S.capBox };
    text.sort((p, q) => p - q); rest.sort((p, q) => p - q);
    const t = text[Math.floor(text.length * 0.5)], g = rest[Math.floor(rest.length * 0.6)] ?? 0;
    return { ratio: +((Math.max(t, g) + 0.05) / (Math.min(t, g) + 0.05)).toFixed(2), text: +t.toFixed(3), ground: +g.toFixed(3), box: S.capBox };
  };

  // spec: { layers: [{ i, o:[x,y], size:[w,h], v:[vx,vy], dz, a }], light:[x,y] (0-1, y down), lightGain, flash, cap, frameNo }
  S.frame = async (spec) => {
    const ls = spec.layers.slice(0, 3);
    const texs = [];
    for (const l of ls) texs.push(await photoTex(l.i));
    evict(new Set([...ls.map((l) => l.i), ...(spec.prefetch || [])]));
    for (const i of spec.prefetch || []) await photoTex(i);
    const k = look;
    pass(prog.comp, fbo.comp, (u, tex) => {
      for (let j = 0; j < 3; j++) {
        const l = ls[j] || ls[0];
        tex("t" + j, texs[j] || texs[0] || null);
        if (l) { gl.uniform4f(u["L" + j], l.o[0], l.o[1], l.size[0], l.size[1]); gl.uniform4f(u["V" + j], l.v[0], l.v[1], l.dz || 0, ls[j] ? l.a : 0); }
        const g = ls[j] && ls[j].g; gl.uniform3f(u["G" + j], g ? g[0] : 0, g ? g[1] : 0, g ? g[2] : 0);
      }
      gl.uniform2f(u.res, W, H); gl.uniform1f(u.shutter, spec.shutter ?? 0.5); gl.uniform1i(u.n, ls.length);
      gl.uniform3fv(u.ground, k.groundLin);
    });
    // bloom pyramid from the composite
    let src = fbo.comp;
    for (const d of fbo.down) { pass(prog.down, d, (u, tex) => { tex("src", src.t); gl.uniform2f(u.texel, 1 / src.w, 1 / src.h); }); src = d; }
    pass(prog.bright, fbo.bright, (u, tex) => { tex("src", fbo.comp.t); tex("meanTex", fbo.down[fbo.down.length - 1].t); tex("localTex", fbo.down[2].t); gl.uniform1f(u.thr, k.thr); gl.uniform3fv(u.tint, k.rayTint); });
    pass(prog.rays, fbo.rays, (u, tex) => {
      tex("src", fbo.bright.t); gl.uniform2f(u.light, spec.light[0], 1 - spec.light[1]);
      gl.uniform1f(u.density, k.density); gl.uniform1f(u.decay, k.decay); gl.uniform1f(u.weight, k.weight * (spec.lightGain ?? 1)); gl.uniform2f(u.res, W / 2, H / 2);
    });
    // glow pyramid from the highlights only
    pass(prog.hi, fbo.hi, (u, tex) => { tex("src", fbo.comp.t); tex("meanTex", fbo.down[fbo.down.length - 1].t); gl.uniform1f(u.hiThr, k.hiThr ?? 0.4); });
    let gs = fbo.hi;
    for (const d of fbo.gdown) { pass(prog.down, d, (u, tex) => { tex("src", gs.t); gl.uniform2f(u.texel, 1 / gs.w, 1 / gs.h); }); gs = d; }
    for (let i = fbo.gdown.length - 2; i >= 0; i--) {
      const low = i === fbo.gdown.length - 2 ? fbo.gdown[i + 1] : fbo.gup[i + 1];
      pass(prog.up, fbo.gup[i], (u, tex) => { tex("low", low.t); tex("high", fbo.gdown[i].t); gl.uniform2f(u.texel, 1 / low.w, 1 / low.h); gl.uniform1f(u.mixHigh, 1); });
    }
    pass(prog.finish, null, (u, tex) => {
      tex("comp", fbo.comp.t); tex("rays", fbo.rays.t); tex("bloom", fbo.gup[0].t); tex("soft", fbo.down[1].t); tex("cap", capTex || fbo.rays.t); tex("meanTex", fbo.down[fbo.down.length - 1].t);
      gl.uniform2f(u.res, W, H); gl.uniform1f(u.frameNo, spec.frameNo || 0);
      gl.uniform1f(u.swirl, k.swirl); gl.uniform1f(u.defocus, k.defocus); gl.uniform1f(u.rayGain, k.rayGain); gl.uniform1f(u.bloomGain, k.bloomGain);
      gl.uniform1f(u.flash, spec.flash || 0); gl.uniform1f(u.capAlpha, capTex ? spec.cap || 0 : 0);
      gl.uniform1f(u.lift, k.lift); gl.uniform1f(u.white, k.white); gl.uniform1f(u.shoulder, k.shoulder); gl.uniform1f(u.sat, k.sat); gl.uniform1f(u.grain, k.grain); gl.uniform1f(u.curve, k.curve ?? 0); gl.uniform1f(u.blackPull, k.blackPull ?? 0.7);
      gl.uniform3fv(u.rayTint, k.rayTint); gl.uniform3fv(u.bloomTint, k.bloomTint); gl.uniform3fv(u.shadowTint, k.shadowTint); gl.uniform3fv(u.highTint, k.highTint);
      const r = S.capRect || [0, 0, 1, 1]; gl.uniform4f(u.capRect, r[0], r[1], r[2], r[3]);
    });
    gl.finish();
    return true;
  };

  S.capture = (q = 0.95) => document.getElementById("c").toDataURL("image/jpeg", q);
  S.ready = true;
  window.stage = S;
})();
