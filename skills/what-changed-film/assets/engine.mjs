// The 3D set every story plays on: thick pieces on a flat coloured wall, one light, true soft shadows and
// motion blur by averaging several sub-frames. Units: 1 = 100 px of the finished frame at camera zoom 1.
import * as THREE from "three";
export { THREE };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, k) => a + (b - a) * k;
export const seg = (t, a, b) => clamp((t - a) / (b - a));
export const ease = {
  out: (k) => 1 - (1 - k) ** 3, in: (k) => k ** 3, io: (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2),
  outBack: (k, s = 1.4) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2, out5: (k) => 1 - (1 - k) ** 5,
};
export const mv = (t, a, b, from, to, e = ease.io) => lerp(from, to, e(seg(t, a, b)));
const FOV = 16;
export const SANS = '"Bric","SCB",sans-serif', MONO = '"JBM","SCB",monospace';

export async function createEngine({ W, H, pal, glyphs, samples = 12 }) {
  const canvas = document.getElementById("c"); canvas.width = W; canvas.height = H;
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(W, H); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.autoClear = false;
  R.toneMapping = THREE.NoToneMapping;
  const w = W / 100, h = H / 100, D = h / 2 / Math.tan((FOV * Math.PI) / 360);
  const cam = new THREE.PerspectiveCamera(FOV, W / H, 1, 400);
  const C = (hex) => new THREE.Color(hex);
  const mix = (a, b, k) => "#" + C(a).lerp(C(b), k).getHexString();

  // studio environment: a big soft box above-left, a low fill; gives the pieces a quiet satin edge light
  const envScene = new THREE.Scene(); envScene.background = C("#8d8d8d");
  const box = (x, y, z, sx, sy, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(sx, sy), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i, i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); envScene.add(m); };
  box(-6, 8, 7, 9, 6, 3.4); box(8, -2, 6, 5, 9, 0.9); box(0, 0, 12, 14, 8, 0.55);
  const env = new THREE.PMREMGenerator(R).fromScene(envScene, 0.03).texture;

  // paper: faint fibres and flecks, so large pale faces are not flat white
  const fib = document.createElement("canvas"); fib.width = fib.height = 1024; { const g = fib.getContext("2d"); let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; g.fillStyle = "#f6f6f6"; g.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 5200; i++) { const x = r() * 1024, y = r() * 1024, a = r() * 6.28, l = 6 + r() * 26; g.strokeStyle = r() < 0.5 ? `rgba(120,116,108,${0.05 + r() * 0.09})` : `rgba(255,255,255,${0.25 + r() * 0.4})`; g.lineWidth = 0.6 + r() * 1.1; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + r() * 5, y + Math.sin(a) * l * 0.5 + r() * 5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } }
  const fibre = new THREE.CanvasTexture(fib); fibre.wrapS = fibre.wrapT = THREE.RepeatWrapping; fibre.repeat.set(0.16, 0.16); fibre.colorSpace = THREE.SRGBColorSpace; fibre.anisotropy = 8;
  const lum = (hex) => { const c = C(hex); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
  const mats = new Map();
  const mat = (hex, o = {}) => { const k = hex + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshPhysicalMaterial({ color: C(hex), roughness: o.r ?? (lum(hex) < 0.05 ? 0.7 : 0.55), clearcoat: o.cc ?? (lum(hex) > 0.6 || lum(hex) < 0.05 ? 0 : 0.25), clearcoatRoughness: 0.4, envMapIntensity: o.env ?? (lum(hex) < 0.05 ? 0.06 : 0.4), map: lum(hex) > 0.6 ? fibre : null })); return mats.get(k); };

  function world(shadow = pal.shadow, op = 0.3) {
    const s = new THREE.Scene(); s.environment = env;
    const key = new THREE.DirectionalLight("#fffaf2", 1.85); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048); const e = Math.max(w, h) / 2 + 4; Object.assign(key.shadow.camera, { left: -e, right: e, top: e, bottom: -e, near: 1, far: 70 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.006;
    s.add(key, key.target); s.add(new THREE.AmbientLight("#ffffff", 0.58));
    const g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.ShadowMaterial({ color: C(shadow), opacity: op })); g.receiveShadow = true; s.add(g);
    s.userData = { key, plane: g }; return s;
  }

  // glyph pieces
  const geo = new Map();
  function shapesOf(face, ch) {
    const g = glyphs[face].g[ch] ?? glyphs[face].g["?"], p = new THREE.ShapePath(), k = 1 / glyphs[face].upm;
    for (const [op, ...a] of g.d) { const v = a.map((x) => x * k); if (op === "M") p.moveTo(...v); else if (op === "L") p.lineTo(...v); else if (op === "Q") p.quadraticCurveTo(...v); else if (op === "C") p.bezierCurveTo(...v); else p.currentPath?.closePath?.(); }
    return p.toShapes();
  }
  const extr = (shapes, d, b, cs = 12) => { const g = d > 0 ? new THREE.ExtrudeGeometry(shapes, { depth: Math.max(0.001, d - b), bevelEnabled: b > 0, bevelThickness: b, bevelSize: b * 0.8, bevelOffset: -b * 0.8, bevelSegments: 4, curveSegments: cs }) : new THREE.ShapeGeometry(shapes, 12); return g; };
  function glyphGeo(face, ch, d, b) { const k = [face, ch, d, b].join(); if (!geo.has(k)) geo.set(k, extr(shapesOf(face, ch), d, b)); return geo.get(k); }
  const mesh = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; return o; };

  const mctx = document.createElement("canvas").getContext("2d");
  const FACE = { mono: '800 200px "JBM"', monom: '600 200px "JBM"', display: '800 200px "Bric"' };
  function positions(str, face, track) { mctx.font = FACE[face]; const n = [...str]; return n.map((c, i) => mctx.measureText(n.slice(0, i + 1).join("")).width / 200 - mctx.measureText(c).width / 200 + i * track); }
  /** A line of glyph pieces; group origin = baseline, x aligned; .chars[i] = {mesh, ch, x, adv}. depth is in em. */
  function text(str, { face = "display", size = 1, depth = 0.12, bevel = 0.012, color = pal.ink, align = "l", track, m, tight = false } = {}) {
    const G = new THREE.Group(), chars = [...str]; track ??= face === "display" ? -0.018 : 0; const xs = positions(str, face, track); if (tight) { let d = 0; chars.forEach((c, i) => { const dot = /[.,'’]/.test(c); xs[i] -= d + (dot ? 0.15 : 0); if (dot) d += 0.3; }); }
    const advs = chars.map((c) => glyphs[face].g[c]?.a / glyphs[face].upm || 0.5), width = xs.at(-1) + advs.at(-1), off = align === "c" ? -width / 2 : align === "r" ? -width : 0;
    G.chars = chars.map((ch, i) => { const o = new THREE.Group(), x = xs[i] + off; if (ch !== " ") o.add(mesh(glyphGeo(face, ch, depth, depth ? bevel : 0), m ?? mat(color), depth > 0)); o.position.x = x; G.add(o); return { o, ch, x, adv: advs[i] }; });
    G.scale.setScalar(size); G.width = width * size; G.cap = (glyphs[face].cap / glyphs[face].upm) * size; return G;
  }
  const has = (str, face) => [...str].every((c) => glyphs[face].g[c]);
  /** Words lying flat on the wall or on a piece: type outlines when the face has them, else a crisp picture (Chinese). */
  const pics = new Map();
  function picture(str, { size, color, mono = false }) {
    const k = [str, color, mono].join("|"), px = 220; let q = pics.get(k);
    if (!q) { const c = document.createElement("canvas"), g = c.getContext("2d"), font = `800 ${px}px ${mono ? MONO : SANS}`; g.font = font; const wd = g.measureText(str).width; c.width = Math.ceil(wd + 24); c.height = Math.ceil(px * 1.5); g.font = font; g.fillStyle = color; g.textBaseline = "alphabetic"; g.fillText(str, 12, px * 1.1); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; q = { t, wd, cw: c.width, ch: c.height }; pics.set(k, q); }
    const e = size / px, G = new THREE.Group(), m = new THREE.Mesh(new THREE.PlaneGeometry(q.cw * e, q.ch * e), new THREE.MeshBasicMaterial({ map: q.t, transparent: true, depthWrite: false })); m.renderOrder = 2;
    m.position.set((q.cw / 2 - 12) * e, (px * 1.1 - q.ch / 2) * e, 0.004); G.add(m); G.width = q.wd * e; G.cap = 0.72 * size; G.flat = true; return G;
  }
  /** One line at the origin's baseline, left edge at 0. solid: thick pieces if every character is Latin, a digit or a symbol. */
  function line(str, { size = 1, color = pal.ink, mono = false, solid = 0, weight, tight } = {}) {
    /* tight: a big typed number whose point doesn't take a whole digit's room */ const face = mono ? (weight === "m" ? "monom" : "mono") : "display"; if (!has(str, face)) return picture(str, { size, color, mono });
    return text(str, { face, size, depth: solid, bevel: Math.min(0.016, solid / 6), color, tight });
  }
  /** Text fitted into a box and centred on the origin: explicit line breaks, then the largest size that fits. */
  function fitted(str, { w: bw, h: bh, max = 2, min = 0.36, lh = 1.12, align = "c", accent = null, name, ...o }) {
    const rows = String(str).split("\n"), probe = rows.map((l) => line(l || " ", { ...o, size: 1 })), wd = Math.max(...probe.map((g) => g.width)), size = Math.min(max, bw / wd, bh / (rows.length * lh)), G = new THREE.Group();
    if (size < min) { const s = rows.join(" "), k = name ?? s, o = small.get(k); if (!o || o.wd < wd) small.set(k, { wd, text: `"${s.slice(0, 40)}"${name ? ` (${name})` : ""} would be ${Math.round(size * 100)} px high; at least ${Math.round(min * 100)} is readable. Shorten it or break it into lines` }); }
    rows.forEach((l, i) => { const parts = accent?.[i] ?? [[l, null]]; let x = 0; const R2 = new THREE.Group(); for (const [s2, col] of parts) { if (!s2) continue; const g = line(s2, { ...o, size, color: col ?? o.color ?? pal.ink }); g.position.x = x; x += g.width; R2.add(g); } R2.position.set(align === "l" ? 0 : -x / 2, ((rows.length - 1) / 2 - i) * size * lh - 0.36 * size, 0); G.add(R2); G.width = Math.max(G.width ?? 0, x); });
    G.size = size; G.height = rows.length * size * lh; return G;
  }
  const small = new Map();
  const rr = (P, W2, H2, r) => { const x = -W2 / 2, y = -H2 / 2; P.moveTo(x + r, y); P.lineTo(x + W2 - r, y); P.absarc(x + W2 - r, y + r, r, -Math.PI / 2, 0); P.lineTo(x + W2, y + H2 - r); P.absarc(x + W2 - r, y + H2 - r, r, 0, Math.PI / 2); P.lineTo(x + r, y + H2); P.absarc(x + r, y + H2 - r, r, Math.PI / 2, Math.PI); P.lineTo(x, y + r); P.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return P; };
  const slab = (W2, H2, d, r, color, o = {}) => mesh(extr([rr(new THREE.Shape(), W2, H2, r)], d, o.b ?? 0.035), mat(color, o));
  /** A raised frame round a sunken floor. open: no top wall (a bin). */
  function tray(W2, H2, d, wall, r, rim, floor, { open = false } = {}) {
    const G = new THREE.Group(), s = new THREE.Shape();
    if (open) { const x = W2 / 2, y = H2 / 2, ri = Math.max(0.02, r - wall); s.moveTo(-x, y); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y); s.lineTo(x - wall, y); s.lineTo(x - wall, -y + r); s.absarc(x - r, -y + r, ri, 0, -Math.PI / 2, true); s.lineTo(-x + r, -y + wall); s.absarc(-x + r, -y + r, ri, -Math.PI / 2, -Math.PI, true); s.lineTo(-x + wall, y); }
    else { rr(s, W2, H2, r); s.holes.push(rr(new THREE.Path(), W2 - 2 * wall, H2 - 2 * wall, Math.max(0.02, r - wall))); }
    G.add(mesh(extr([s], d, 0.035), mat(rim)));
    if (floor) { const f = mesh(new THREE.ShapeGeometry([rr(new THREE.Shape(), W2 - wall, H2 - wall, r * 0.9)]), mat(floor, { r: 0.9, cc: 0, env: 0.3 }), false); f.position.z = 0.015; G.add(f); }
    return G;
  }
  const poly = (pts, d, color, o = {}) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); return mesh(extr([s], d, o.b ?? 0.03), mat(color, o)); };
  const disc = (r, d, color, o = {}) => { const s = new THREE.Shape(); s.absarc(0, 0, r, 0, Math.PI * 2); return mesh(extr([s], d, 0.03, 72), mat(color, o)); };
  function mark(kind, r, color, on) { const G = new THREE.Group(); G.add(disc(r, 0.2, color)); const k = r / 0.5; const a = kind === "tick" ? [[-0.27, 0.0], [-0.17, 0.1], [-0.07, 0.0], [0.17, 0.24], [0.27, 0.14], [-0.07, -0.2]] : [[-0.22, 0.12], [-0.12, 0.22], [0, 0.1], [0.12, 0.22], [0.22, 0.12], [0.1, 0], [0.22, -0.12], [0.12, -0.22], [0, -0.1], [-0.12, -0.22], [-0.22, -0.12], [-0.1, 0]]; const m = poly(a.map(([x, y]) => [x * k, y * k]), 0.1, on, { b: 0.015 }); m.position.z = 0.2; G.add(m); return G; }

  // render targets: MSAA scene -> float accumulation -> sRGB with a little grain
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  const acc = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, depthBuffer: false });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene().add(q), qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); q.frustumCulled = false;
  const vs = "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}";
  const add = new THREE.ShaderMaterial({ uniforms: { t: { value: rt.texture }, k: { value: 1 } }, vertexShader: vs, fragmentShader: "varying vec2 v;uniform sampler2D t;uniform float k;void main(){gl_FragColor=vec4(texture2D(t,v).rgb*k,1.);}", blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, depthTest: false, depthWrite: false, toneMapped: false });
  const fin = new THREE.ShaderMaterial({ uniforms: { t: { value: acc.texture }, o: { value: null } }, vertexShader: vs, fragmentShader: `varying vec2 v;uniform sampler2D t;uniform sampler2D o;
    float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    void main(){vec3 c=clamp(texture2D(t,v).rgb,0.,1.);c=mix(c*12.92,1.055*pow(max(c,1e-5),vec3(1./2.4))-.055,step(.0031308,c));
    vec2 p=gl_FragCoord.xy;float g=h(floor(p))*.6+h(floor(p/2.)+7.)*.4-.5;vec4 w=texture2D(o,vec2(v.x,1.-v.y));c=c*(1.-w.a)+w.rgb;gl_FragColor=vec4(c+g*.022,1.);}`, depthTest: false, depthWrite: false, toneMapped: false });
  // the words, drawn on a 2D canvas and laid over the finished picture
  const wc = document.createElement("canvas"); wc.width = W; wc.height = H; const wt = new THREE.CanvasTexture(wc); wt.premultiplyAlpha = true; wt.flipY = false; wt.generateMipmaps = false; wt.minFilter = THREE.LinearFilter; wt.colorSpace = THREE.NoColorSpace; fin.uniforms.o.value = wt;
  const outRT = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), px = new Uint8Array(W * H * 4);
  const view = { x: 0, y: 0, zoom: 1, yaw: 0, pitch: 0 };
  function setCam() { const d = D / view.zoom; cam.position.set(view.x + Math.sin(view.yaw) * d, view.y + Math.sin(view.pitch) * d, Math.cos(view.yaw) * Math.cos(view.pitch) * d); cam.lookAt(view.x, view.y, 0); cam.updateMatrixWorld(); }
  const project = (x, y, z = 0) => { setCam(); const v = new THREE.Vector3(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };

  /** story: { scenes, update(t), parts(t) -> [{ scene, ground, y0, y1 }], over, draw(ctx, t) }. Rows come out bottom first, so the shader draws the picture upside down. */
  function frame(story, t, fps = 30) {
    const N = samples; R.setRenderTarget(acc); R.setClearColor(0x000000, 1); R.clear();
    for (let i = 0; i < N; i++) {
      const ts = Math.max(0, t + ((i + 0.5) / N - 0.5) * 0.5 / fps); story.update(ts); setCam();
      cam.setViewOffset(W, H, ((i * 0.754877) % 1) - 0.5, ((i * 0.569840) % 1) - 0.5, W, H);
      const a = i * 2.39996, r = 2.6 * Math.sqrt((i + 0.5) / N);
      for (const s of [...story.scenes, story.over]) { const k = s.userData.key; k.target.position.set(view.x, view.y, 0); k.position.set(view.x - 9 + Math.cos(a) * r, view.y + 13 + Math.sin(a) * r, 21); }
      R.setRenderTarget(rt);
      for (const p of story.parts(ts)) { const y0 = Math.round(clamp(p.y0, 0, H)), y1 = Math.round(clamp(p.y1, 0, H)); if (y1 <= y0) continue; rt.scissorTest = true; rt.scissor.set(0, H - y1, W, y1 - y0); R.setRenderTarget(rt); R.setClearColor(C(p.ground), 1); R.clear(); R.render(p.scene, cam); }
      rt.scissorTest = false; R.setRenderTarget(rt); R.clearDepth(); R.render(story.over, cam);
      q.material = add; add.uniforms.k.value = 1 / N; R.setRenderTarget(acc); R.render(qs, qc);
    }
    cam.clearViewOffset(); story.update(t); const g = wc.getContext("2d"); g.clearRect(0, 0, W, H); story.draw(g, t); wt.needsUpdate = true;
    q.material = fin; R.setRenderTarget(outRT); R.render(qs, qc);
  }
  /** The finished frame as RGBA rows, bottom row first. */
  function pixels() { R.readRenderTargetPixels(outRT, 0, 0, W, H, px); return px; }
  // the pieces on screen, for the overlap and edge checks
  const tags = []; const tag = (o, name, opt = {}) => { tags.push({ o, name, ...opt }); return o; };
  const bb = new THREE.Box3(), v3 = new THREE.Vector3(); const shown = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  function boxes(live) { setCam(); const out = []; for (const g of tags) { if (!shown(g.o)) continue; let top = g.o; while (top.parent) top = top.parent; if (!live.includes(top)) continue; bb.setFromObject(g.o); if (bb.isEmpty()) continue; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { v3.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).project(cam); const X = (v3.x + 1) / 2 * W, Y = (1 - v3.y) / 2 * H; x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); } out.push({ name: g.name, bleed: !!g.bleed, scene: live.indexOf(top), x0, x1, y0, y1, id: g.o.id }); } return out; }
  return { W, H, w, h, pal, THREE, mat, mix, world, text, slab, tray, poly, disc, mark, view, project, frame, glyphs, portrait: H > W, line, fitted, has, small, tag, boxes, pixels, wc };
}
