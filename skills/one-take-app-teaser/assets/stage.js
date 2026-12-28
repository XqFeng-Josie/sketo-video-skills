// Draws one frame: the current screenshot through up to 64 shutter samples, in linear light.
const c = document.getElementById("c"), gl = c.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true, alpha: false });
const an = gl.getExtension("EXT_texture_filter_anisotropic"), $f = (n) => gl.getUniformLocation(P, n);
const VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;
const FS = `#version 300 es
precision highp float; precision highp sampler2D;
uniform mat3 M[64]; uniform int n; uniform vec2 out_, size, full; uniform vec4 card; uniform float radius, hasCard, bias, bandTop;
uniform vec3 ground; uniform sampler2D shot, card_; out vec4 o;
vec4 tap(sampler2D s, vec2 uv, vec2 dx, vec2 dy){ float b=exp2(bias); return textureGrad(s,uv,dx*b,dy*b); }
void main(){
  vec3 sum=vec3(0.); vec2 fc=vec2(gl_FragCoord.x,out_.y-gl_FragCoord.y);
  // a band that is on screen all the time lies flat on the frame, not on the plane
  if(fc.y>bandTop){ vec2 u=(fc-vec2(0.,bandTop))/vec2(out_.x,out_.y-bandTop); sum=texture(card_,u).rgb*float(n); } else for(int i=0;i<n;i++){
    float fi=float(i); vec2 j=fract(vec2(.5)+fi*vec2(.7548776662,.5698402910))-.5;      // sub-pixel jitter: the shutter samples also anti-alias
    vec2 s=fc+j; vec3 q=M[i]*vec3(s,1.), qx=M[i]*vec3(s+vec2(1,0),1.), qy=M[i]*vec3(s+vec2(0,1),1.);
    vec2 p=q.xy/q.z, dx=qx.xy/qx.z-p, dy=qy.xy/qy.z-p; float px=max(length(dx),length(dy));
    vec3 col=ground;
    if(hasCard>.5){ vec2 u=(p-card.xy)/card.zw; if(all(greaterThan(u,vec2(0.)))&&all(lessThan(u,vec2(1.)))){ col=tap(card_,u,dx/card.zw,dy/card.zw).rgb; } }
    // a hair past the edge of a screenshot shows its last pixels, never the ground behind it
    if(radius<.5){ if(p.x>-3.&&p.x<size.x+3.) p.x=clamp(p.x,.01,size.x-.01); if(p.y>-3.) p.y=max(p.y,.01); if(size.y==full.y&&p.y<size.y+3.) p.y=min(p.y,size.y-.01); }
    vec2 h=size*.5, d=abs(p-h)-h+radius; float sd=length(max(d,0.))+min(max(d.x,d.y),0.)-radius; float a=clamp(1.-sd/px,0.,1.);
    if(a>0.) col=mix(col,tap(shot,p/full,dx/full,dy/full).rgb,a);
    sum+=col;
  }
  vec3 v=sum/float(n); v=mix(v*12.92,1.055*pow(max(v,vec3(1e-6)),vec3(1./2.4))-.055,step(vec3(.0031308),v));
  o=vec4(v,1.);
}`;
const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(P)); gl.useProgram(P); gl.bindVertexArray(gl.createVertexArray());
const tex = {}, lin = (h) => [1, 3, 5].map((k) => { const v = parseInt(h.slice(k, k + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
function upload(id, img, pre = false) {
  const t = (tex[id] ??= gl.createTexture()); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  if (an) gl.texParameteri(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, 16);
}
/** Set one line of words: returns its box and how to draw it. Letter spacing is in shares of the size. */
const setLine = (x, t, face, weight, size) => { x.font = `${weight} ${size}px ${face.stack}`; x.fontStretch = face.stretch ?? "normal"; x.letterSpacing = `${/[\u2e80-\uffef]/.test(t) ? 0 : (face.track * size).toFixed(2)}px`; const m = x.measureText(t); return { l: -m.actualBoundingBoxLeft, r: m.actualBoundingBoxRight, a: m.actualBoundingBoxAscent, d: m.actualBoundingBoxDescent, w: m.actualBoundingBoxRight + m.actualBoundingBoxLeft }; };
window.stage = {
  size(w, h) { c.width = w; c.height = h; gl.viewport(0, 0, w, h); return gl.getParameter(gl.MAX_TEXTURE_SIZE); },
  async font(family, url, desc) { const f = new FontFace(family, `url(${url})`, desc); await f.load(); document.fonts.add(f); return 1; },
  async load(id, url) { const b = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: "none" }); upload(id, b); const r = [b.width, b.height]; b.close(); return r; },
  drop(id) { gl.deleteTexture(tex[id]); delete tex[id]; },
  /**
   * The closing words on their band, drawn at twice their final size. The name is as big as the band and
   * the line allow; side by side in a wide film, one under the other in a tall or square one.
   * willReadFrequently keeps Chrome from drawing the letters on the GPU, where the same words come out a shade different now and then.
   * Returns what was drawn, in output pixels: [{text, size, box}].
   */
  async words({ w, h, U, name, line, face, ground, ink, wide }) {
    const k = 2, v = new OffscreenCanvas(Math.round(w * k), Math.round(h * k)), x = v.getContext("2d", { willReadFrequently: true }), m = 0.042 * U, room = w - 2 * m, out = [];
    for (const t of [name, line]) if (t) { await document.fonts.load(`${face.weight} 40px ${face.stack}`, t); await document.fonts.load(`${face.line} 40px ${face.stack}`, t); }
    x.scale(k, k); x.fillStyle = ground; x.fillRect(0, 0, w, h); x.fillStyle = ink; x.textBaseline = "alphabetic";
    const put = (t, weight, s, left, y, right) => { const q = setLine(x, t, face, weight, s), X = right ? left - q.r : left - q.l; x.fillText(t, X, y); out.push({ text: t, size: s, box: [X + q.l, y - q.a, X + q.r, y + q.d].map((p) => +p.toFixed(1)) }); };
    const cap = (s) => { x.font = `${face.weight} ${s}px ${face.stack}`; const q = x.measureText(/[\u2e80-\uffef]/.test(name) ? "国" : "H"); return q.actualBoundingBoxAscent; };
    if (wide) {
      const tail = Math.max(0, setLine(x, name, face, face.weight, 100).d - 2); let s = Math.min((0.6 * h) / (cap(100) / 100), (0.76 * h) / ((cap(100) + tail) / 100)); s = Math.min(s, 0.118 * U); let q = setLine(x, name, face, face.weight, s), ls = s * 0.48, l = line ? setLine(x, line, face, face.line, ls) : null;
      const gap = 0.05 * U; if (l) { if (q.w + gap + l.w > room) { ls = Math.max(0.031 * U, ls * Math.max(0.2, (room - gap - q.w) / l.w)); l = setLine(x, line, face, face.line, ls); } if (q.w + gap + l.w > room) { s *= (room - gap - l.w) / q.w; } } else if (q.w > room) s *= room / q.w;
      const y = Math.min((h + cap(s)) / 2, 0.88 * h - (tail * s) / 100); put(name, face.weight, s, m, y); if (line) put(line, face.line, ls, w - m, y, true);
    } else {
      let s = Math.min(0.165 * U, (line ? 0.36 : 0.5) * h / (cap(100) / 100)), q = setLine(x, name, face, face.weight, s); if (q.w > room) s *= room / q.w;
      let ls = Math.min(0.058 * U, s * 0.6), l = line ? setLine(x, line, face, face.line, ls) : null; if (l && l.w > room) ls = Math.max(0.03 * U, (ls * room) / l.w);
      let g = line ? 0.05 * U : 0; const over = (cap(s) + g + (line ? ls * 0.74 : 0)) / (0.68 * h); if (over > 1) { s /= over; ls = Math.max(0.03 * U, ls / over); g /= over; }   // a shallow band
      const a = cap(s), b = line ? ls * 0.74 : 0, y = (h - a - g - b) / 2 + a; put(name, face.weight, s, m, y); if (line) put(line, face.line, ls, m, y + g + b);
    }
    upload("card", v); return out;
  },
  async frame(f) {
    const bind = (u, id, name) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_2D, tex[id] ?? null); gl.uniform1i($f(name), u); };
    bind(0, f.shot, "shot"); bind(1, tex.card ? "card" : f.shot, "card_");
    const m = new Float32Array(f.m.length * 9); f.m.forEach((q, i) => { for (let r = 0; r < 3; r++) for (let k = 0; k < 3; k++) m[i * 9 + k * 3 + r] = q[r * 3 + k]; });
    gl.uniformMatrix3fv($f("M"), false, m); gl.uniform1i($f("n"), f.m.length); gl.uniform2f($f("out_"), c.width, c.height); gl.uniform2f($f("size"), ...f.size); gl.uniform2f($f("full"), ...f.full); gl.uniform1f($f("radius"), f.radius); gl.uniform1f($f("bias"), f.m.length > 3 ? -0.6 : 0); gl.uniform1f($f("bandTop"), f.bandTop);
    gl.uniform1f($f("hasCard"), f.card ? 1 : 0); gl.uniform4f($f("card"), ...(f.card ?? [0, 0, 1, 1])); gl.uniform3f($f("ground"), ...lin(f.ground));
    gl.drawArrays(gl.TRIANGLES, 0, 3); const e = gl.getError(); if (e) throw new Error("WebGL error " + e);
  },
  async send(url) { const b = new Uint8Array(c.width * c.height * 4); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, b); const r = await fetch(url, { method: "POST", body: b }); if (!r.ok) throw new Error("frame not taken"); },
};
document.body.dataset.ready = 1;
