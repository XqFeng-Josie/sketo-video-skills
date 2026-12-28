// Everything in the film is a flat quad: a picture, a word, a plate, the mark. One small WebGL2 program draws them all,
// with rounded corners, soft shadows and perspective. Each film frame is the average of several moments (in linear light),
// which is what gives fast moves their blur.
const VS = `#version 300 es
layout(location=0) in vec2 q; uniform mat4 M; uniform vec2 size, R; uniform float pad; out vec2 v;
void main(){ v=(q-.5)*(size+2.*pad); vec4 p=M*vec4(v,0.,1.); gl_Position=vec4((2.*p.x-R.x*p.w)/R.x,(R.y*p.w-2.*p.y)/R.y,0.,p.w); }`;
const FS = `#version 300 es
precision highp float; precision highp int; in vec2 v; out vec4 o;
uniform sampler2D T; uniform vec2 size, R; uniform vec4 uv, rad, clip, col, view, front; uniform float a, lw, soft, dim, bias; uniform int mode;
uniform vec4 blk; uniform vec3 blc;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float corner(float d, vec2 p, vec2 b, float r){ vec2 q=p-b+r; return min(q.x,q.y)>0.?max(d,length(q)-r):d; }
float box(vec2 p, vec2 b, vec4 r){ vec2 e=abs(p)-b; float d=min(max(e.x,e.y),0.)+length(max(e,0.)); d=corner(d,-p,b,r.x); d=corner(d,vec2(p.x,-p.y),b,r.y); d=corner(d,p,b,r.z); return corner(d,vec2(-p.x,p.y),b,r.w); } // a corner may be as round as the whole side: that is a quarter circle
void main(){
  vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y); if(f.x<clip.x||f.y<clip.y||f.x>clip.z||f.y>clip.w) discard;
  float d=box(v,size*.5,rad), w=max(fwidth(d),1e-4), m;
  if(mode==1) m=clamp(.5-(abs(d+lw*.5)-lw*.5)/w,0.,1.);                 // an outline
  else if(mode==2){ m=smoothstep(soft,-soft,d); m*=m; }                 // a soft shadow
  else m=clamp(.5-d/w,0.,1.);
  vec4 c;
  if(mode==3){ vec2 s=(f-view.xy)/view.z+R*.5; vec4 t=texture(T,vec2(s.x,R.y-s.y)/R); c=mix(t,vec4(col.rgb,1.)*t.a,col.a); m*=step(0.,s.x)*step(0.,s.y)*step(s.x,R.x)*step(s.y,R.y); } // a whole scene seen through this shape
  else if(mode==4){ // tiles turning over from one point outwards: blk = origin, tile size, progress
    vec2 g=floor(f/blk.z), mid=(g+.5)*blk.z; float far=max(max(length(blk.xy),length(R-blk.xy)),max(length(vec2(R.x-blk.x,blk.y)),length(vec2(blk.x,R.y-blk.y))));
    float k=length(mid-blk.xy)/far*.72+h1(g+3.)*.28, q=blk.w*1.18; vec2 l=f-mid; float e=box(l,vec2(blk.z*.5),front*blk.z);
    if(k<q-.13) c=texelFetch(T,ivec2(gl_FragCoord.xy),0); else if(k<q) { float z=clamp(.5-e,0.,1.); c=vec4(blc,1.)*z; } else discard; }
  else if(mode==5){ vec2 t=mix(uv.xy,uv.zw,v/size+.5); float s=textureLod(T,t,soft).a; c=vec4(col.rgb,1.)*s; m=1.; } // the shadow of a cut-out: its own outline, blurred by reading a small copy
  else if(col.a>1.5){ vec2 t=mix(uv.xy,uv.zw,v/size+.5); c=texture(T,t,bias)*vec4(col.rgb,1.); }     // tinted (type)
  else if(uv.z>uv.x||uv.z<uv.x){ vec2 t=mix(uv.xy,uv.zw,v/size+.5); c=texture(T,t,bias); c.rgb=mix(c.rgb,col.rgb*c.a,dim); }
  else c=vec4(col.rgb,1.);
  o=c*(m*a);
}`;
const FULL = `#version 300 es
layout(location=0) in vec2 q; void main(){ gl_Position=vec4(q*2.-1.,0.,1.); }`;
const ADD = `#version 300 es
precision highp float; uniform sampler2D T; uniform float w; out vec4 o;
void main(){ vec3 c=texelFetch(T,ivec2(gl_FragCoord.xy),0).rgb; o=vec4(mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c))*w,w); }`;
const OUT = `#version 300 es
precision highp float; uniform sampler2D T; uniform float n; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec4 t=texelFetch(T,ivec2(gl_FragCoord.xy),0); vec3 c=t.rgb/max(t.a,1e-5); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); o=vec4(c+(h(gl_FragCoord.xy+n)-.5)/255.,1.); }`;

export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const NONE = [-1e6, -1e6, 1e6, 1e6], ZERO = [0, 0, 0, 0];

export function engine(canvas, W, H) {
  canvas.width = W; canvas.height = H;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) throw new Error("no WebGL2");
  if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("no float buffers");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const program = (vs, fs) => {
    const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); } return { p, u };
  };
  const quadP = program(VS, FS), addP = program(FULL, ADD), outP = program(FULL, OUT), U = quadP.u;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const target = (half) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); if (half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null); else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w: W, h: H }; };
  const main = target(), layers = [target(), target(), target()], sum = target(true), blank = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, blank); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  gl.viewport(0, 0, W, H); gl.disable(gl.DEPTH_TEST);
  let now = main, draws = 0;
  const M = new Float32Array(16), flat = (x, y, rot, sx, sy) => { const c = Math.cos(rot), s = Math.sin(rot); M.fill(0); M[0] = c * sx; M[1] = s * sx; M[4] = -s * sy; M[5] = c * sy; M[10] = 1; M[12] = x; M[13] = y; M[15] = 1; return M; };

  const E = {
    gl, W, H, layers, main, aniso,
    /** Draw into one of the layers (or back into the frame), so a scene can be shown through a shape. */
    into(t, clear = true) { now = t; gl.bindFramebuffer(gl.FRAMEBUFFER, t.f); if (clear) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } },
    get target() { return now; },
    /** x,y: the centre. rot in degrees. m: a 4x4 matrix instead of x,y,rot,scale (for perspective). tex: { t, w, h }; crop: [x0,y0,x1,y1] in 0..1. */
    quad({ x = 0, y = 0, w, h, rot = 0, sx = 1, sy = 1, m, tex, crop, tint, color, a = 1, r = 0, clip, stroke = 0, soft = 0, shadow = 0, dim = 0, view, blocks, bias = 0 }) {
      if (a <= 0 || !(w > 0) || !(h > 0)) return; draws++;
      gl.useProgram(quadP.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniformMatrix4fv(U.M, false, m ?? flat(x, y, (rot * Math.PI) / 180, sx, sy)); gl.uniform2f(U.size, w, h); gl.uniform2f(U.R, W, H); gl.uniform1f(U.pad, soft && !shadow ? soft : 1.5);
      const k = Array.isArray(r) ? r : [r, r, r, r], c = color ? (typeof color === "string" ? rgb(color) : color) : tint ? (typeof tint === "string" ? rgb(tint) : tint) : [0, 0, 0], cl = clip ?? NONE;
      gl.uniform4f(U.rad, k[0], k[1], k[2], k[3]); gl.uniform4f(U.clip, cl[0], cl[1], cl[2], cl[3]); gl.uniform1f(U.a, a); gl.uniform1f(U.lw, stroke); gl.uniform1f(U.soft, shadow || soft); gl.uniform1f(U.dim, dim); gl.uniform1f(U.bias, bias);
      const mode = blocks ? 4 : view ? 3 : shadow ? 5 : stroke ? 1 : soft ? 2 : 0; gl.uniform1i(U.mode, mode); gl.uniform4f(U.col, c[0], c[1], c[2], view ? view.fill ?? 0 : tint ? 2 : 1);
      const t = crop ?? (tex ? [0, 0, 1, 1] : ZERO); gl.uniform4f(U.uv, t[0], t[1], t[2], t[3]); if (view) gl.uniform4f(U.view, view.x ?? W / 2, view.y ?? H / 2, view.z ?? 1, 0);
      if (blocks) { gl.uniform4f(U.blk, blocks.x, blocks.y, blocks.size, blocks.p); gl.uniform3f(U.blc, ...rgb(blocks.color)); gl.uniform4f(U.front, ...blocks.shape); }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tex ? tex.t : blank); gl.uniform1i(U.T, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },
    fill(color, a = 1) { E.quad({ x: W / 2, y: H / 2, w: W + 4, h: H + 4, color, a }); },
    /** Average the moments of one frame. */
    start() { gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); draws = 0; },
    add(weight) { gl.bindFramebuffer(gl.FRAMEBUFFER, sum.f); gl.useProgram(addP.p); gl.blendFunc(gl.ONE, gl.ONE); gl.bindTexture(gl.TEXTURE_2D, main.t); gl.uniform1i(addP.u.T, 0); gl.uniform1f(addP.u.w, weight); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); },
    end(n = 0) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.useProgram(outP.p); gl.disable(gl.BLEND); gl.bindTexture(gl.TEXTURE_2D, sum.t); gl.uniform1i(outP.u.T, 0); gl.uniform1f(outP.u.n, n % 61); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); return draws; },
    read(px) { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; },
    texture(src, w, h) {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      if (aniso) gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); return { t, w, h, px: w * h };
    },
    drop(x) { gl.deleteTexture(x.t); },
  };
  return E;
}

// ---- 4x4 matrices (column-major), only what the turning ring needs
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
export const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
export const turnY = (d) => { const c = Math.cos((d * Math.PI) / 180), s = Math.sin((d * Math.PI) / 180); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]); };
export const turnX = (d) => { const c = Math.cos((d * Math.PI) / 180), s = Math.sin((d * Math.PI) / 180); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]); };
export const turnZ = (d) => { const c = Math.cos((d * Math.PI) / 180), s = Math.sin((d * Math.PI) / 180); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]); };
export const size = (k) => new Float32Array([k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, 0, 0, 0, 1]);
/** A camera looking straight at (cx,cy) from distance d. */
export const lens = (cx, cy, d) => mul(move(cx, cy, 0), mul(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, -1 / d, 0, 0, 0, 1]), move(-cx, -cy, 0)));
