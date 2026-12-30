// The picture itself. Every film frame is the average, in linear light, of several moments of the camera's move: that is
// its motion blur. At each moment the shader looks up where a screen point lies in the picture being left, whether that
// is inside the opening, and if so where it lies in the next picture.
const QUAD = `#version 300 es
layout(location=0) in vec2 q; void main(){ gl_Position=vec4(q*2.-1.,0.,1.); }`;
const FLY = `#version 300 es
precision highp float; out vec4 o;
uniform sampler2D A, B, LA, LB, F;           // left, next, the words lying on each, the distance to the opening's edge
uniform vec2 R, sA, sB; uniform vec4 cA, cB, mA, mB, mH, fb; // frame; texture sizes; crops; screen to picture (a, b, x, y); steadying; the field's place
uniform vec3 iA, iB; uniform vec4 ink; uniform float zoom, open, deep, dark, w; uniform bool two, la, lb;
vec2 go(vec4 m, vec2 p){ return vec2(m.x*p.x-m.y*p.y+m.z, m.y*p.x+m.x*p.y+m.w); }
vec4 cubic(float v){ vec4 n=vec4(1.,2.,3.,4.)-v, s=n*n*n; float x=s.x, y=s.y-4.*s.x, z=s.z-4.*s.y+6.*s.x; return vec4(x,y,z,6.-x-y-z)/6.; }
vec4 soft(sampler2D T, vec2 uv, vec2 size){ vec2 p=uv*size-.5, f=fract(p); p-=f; vec4 x=cubic(f.x), y=cubic(f.y), c=p.xxyy+vec2(-.5,1.5).xyxy, s=vec4(x.xz+x.yw,y.xz+y.yw), k=(c+vec4(x.yw,y.yw)/s)/size.xxyy; float a=s.x/(s.x+s.y), b=s.z/(s.z+s.w); return mix(mix(textureLod(T,k.yw,0.),textureLod(T,k.xw,0.),a),mix(textureLod(T,k.yz,0.),textureLod(T,k.xz,0.),a),b); }
vec4 look(sampler2D T, vec2 p, vec4 c, vec2 size, float per){ vec2 uv=(p-c.xy)/c.zw; uv=1.-abs(1.-mod(uv,2.)); float l=log2(max(1e-6,per*size.x/c.z)); return l<-.6 ? soft(T,uv,size) : textureLod(T,uv,max(0.,l)); }
vec3 pic(sampler2D T, sampler2D L, bool words, vec3 k, vec2 p, vec4 c, vec2 size, float per){ vec3 v=look(T,p,c,size,per).rgb; if(words){ vec2 u=p/R; if(u.x>0.&&u.y>0.&&u.x<1.&&u.y<1.){ vec2 z=vec2(textureSize(L,0)); v=mix(v,k,look(L,p,vec4(0.,0.,R),z,per).a); } } return v; }
void main(){
  vec2 s=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y); float pa=length(mA.xy); vec2 a=go(mA,s); vec3 c;
  float h=0., d=-1e3; if(two){ vec2 f=(go(mH,a)-fb.xy)/fb.zw; vec2 e=clamp(f,0.,1.); d=texture(F,e).r-length((f-e)*fb.zw); h=clamp(.5+d*zoom,0.,1.)*open; }
  if(h<1.){ c=pic(A,LA,la,iA,a,cA,sA,pa); if(ink.a>0.&&two){ float r=clamp(.5+(d+2.5)*zoom,0.,1.)*open; c=mix(c,ink.rgb,r); } } else c=vec3(0.);
  if(h>0.){ vec3 n=pic(B,LB,lb,iB,go(mB,s),cB,sB,length(mB.xy)); float q=clamp(d/deep,0.,1.); n*=1.-dark*(1.-q)*(1.-q); c=mix(c,n,h); }
  o=vec4(c*w,w);
}`;
const OUT = `#version 300 es
precision highp float; uniform sampler2D T; uniform float n; uniform vec4 q[2]; uniform vec2 cut[2]; uniform vec2 R; uniform sampler2D P0, P1; out vec4 o;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
vec3 tab(vec3 c, sampler2D P, vec4 b, vec2 k, vec2 s){ if(b.z<=0.) return c; vec2 u=(s-b.xy)/b.zw; if(u.x<k.x||u.x>k.y||u.y<0.||u.y>1.||u.x<0.||u.x>1.) return c; vec4 t=texture(P,u); return c*(1.-t.a)+t.rgb; }
void main(){ vec4 t=texelFetch(T,ivec2(gl_FragCoord.xy),0); vec3 c=clamp(t.rgb/max(t.a,1e-5),0.,1.); c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); vec2 s=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y); c=tab(c,P0,q[0],cut[0],s); c=tab(c,P1,q[1],cut[1],s); o=vec4(c+(h(gl_FragCoord.xy+n)-.5)/255.,1.); }`;

export function engine(canvas, W, H) {
  canvas.width = W; canvas.height = H; const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!gl) throw new Error("no WebGL2"); if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) throw new Error("no float buffers");
  const program = (fs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, QUAD], [gl.FRAGMENT_SHADER, fs]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace("[0]", "")] = gl.getUniformLocation(p, n); } return { p, u }; };
  const fly = program(FLY), out = program(OUT); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const T = gl.TEXTURE_2D, par = (min) => { gl.texParameteri(T, gl.TEXTURE_MIN_FILTER, min); gl.texParameteri(T, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(T, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(T, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); };
  const sum = gl.createTexture(), fb = gl.createFramebuffer(); gl.bindTexture(T, sum); gl.texImage2D(T, 0, gl.RGBA16F, W, H, 0, gl.RGBA, gl.HALF_FLOAT, null); par(gl.NEAREST); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T, sum, 0);
  const none = gl.createTexture(); gl.bindTexture(T, none); gl.texImage2D(T, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); par(gl.NEAREST);
  /** A picture on the graphics card, in linear light, with smaller copies for shrinking. `was` is reused when the size is the same. */
  const picture = (src, was) => { const w = src.width, h = src.height, same = was && was.w === w && was.h === h, t = same ? was.t : gl.createTexture(); if (was && !same) gl.deleteTexture(was.t); gl.bindTexture(T, t); if (same) gl.texSubImage2D(T, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); else { gl.texStorage2D(T, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.SRGB8_ALPHA8, w, h); gl.texSubImage2D(T, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, src); } gl.generateMipmap(T); par(gl.LINEAR_MIPMAP_LINEAR); return { t, w, h }; };
  const plain = (src) => { const t = gl.createTexture(); gl.bindTexture(T, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(T, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); par(gl.LINEAR); return { t, w: src.width, h: src.height }; };
  const field = (F) => { const t = gl.createTexture(); gl.bindTexture(T, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(T, 0, gl.R16F, F.w, F.h, 0, gl.RED, gl.FLOAT, F.sd); par(gl.LINEAR); return { t }; };
  const bind = (P, unit, name, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(T, t ?? none); gl.uniform1i(P.u[name], unit); };
  const v4 = (P, n, a) => gl.uniform4fv(P.u[n], a), v2 = (P, n, a) => gl.uniform2fv(P.u[n], a);
  /** moments: [{ mA, mB, mH, zoom, open, dark }] of one frame; the same two pictures for all of them. */
  function draw({ A, B, F, ink, deep }, moments, tabs, n) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, W, H); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(fly.p); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); v2(fly, "R", [W, H]); const P = fly;
    bind(P, 0, "A", A.pic.t); bind(P, 1, "B", B?.pic.t); bind(P, 2, "LA", A.words?.t); bind(P, 3, "LB", B?.words?.t); bind(P, 4, "F", F?.tex.t); v4(P, "cA", A.crop); v2(P, "sA", [A.pic.w, A.pic.h]); gl.uniform1i(P.u.la, A.words ? 1 : 0); if (A.words) gl.uniform3fv(P.u.iA, A.ink); gl.uniform1i(P.u.two, B ? 1 : 0);
    if (B) { v4(P, "cB", B.crop); v2(P, "sB", [B.pic.w, B.pic.h]); gl.uniform1i(P.u.lb, B.words ? 1 : 0); if (B.words) gl.uniform3fv(P.u.iB, B.ink); v4(P, "fb", [F.x, F.y, F.w * F.s, F.h * F.s]); gl.uniform1f(P.u.deep, deep); } v4(P, "ink", ink ?? [0, 0, 0, 0]); gl.uniform1f(P.u.w, 1 / moments.length);
    for (const m of moments) { const q = (x) => [x.a, x.b, x.x, x.y]; v4(P, "mA", q(m.mA)); if (B) { v4(P, "mB", q(m.mB)); v4(P, "mH", q(m.mH)); gl.uniform1f(P.u.zoom, m.zoom); gl.uniform1f(P.u.open, m.open); gl.uniform1f(P.u.dark, m.dark); } gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.BLEND); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, W, H); gl.useProgram(out.p); bind(out, 0, "T", sum); bind(out, 1, "P0", tabs[0]?.tex.t); bind(out, 2, "P1", tabs[1]?.tex.t); v2(out, "R", [W, H]); gl.uniform1f(out.u.n, n % 64); const z = [0, 0, 0, 0]; gl.uniform4fv(out.u.q, [...(tabs[0]?.box ?? z), ...(tabs[1]?.box ?? z)]); gl.uniform2fv(out.u.cut, [...(tabs[0]?.cut ?? [0, 1]), ...(tabs[1]?.cut ?? [0, 1])]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const read = () => { const b = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  return { gl, picture, plain, field, draw, read, drop: (x) => x && gl.deleteTexture(x.t), most: gl.getParameter(gl.MAX_TEXTURE_SIZE) };
}
