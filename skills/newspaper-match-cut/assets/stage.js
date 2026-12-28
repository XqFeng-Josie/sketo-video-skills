// Turns flat page images into print: paper, ink, a marker stroke, a shallow lens. One frame per call.
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float; precision highp int; out vec4 o;
uniform sampler2D T, B; uniform vec2 R, C, A, TS, BS; // frame, where the phrase sits, the same point in the page image, image sizes
uniform float Z, rot, k, seed, grainSeed, dof, wob, lit, U; uniform vec2 pw, hl; uniform float prog; // pw: phrase width+font size; hl: stroke top/bottom from the baseline
uniform vec3 paper, ink, mark, desk; uniform vec4 sheet; // sheet: the page's edges in image px (0 = fills the frame)
uniform float ring, calm, cutting; // ring: a pencil loop instead of the marker; calm: how far print fades away from the phrase; cutting: a clipping on another page
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.1; a*=.5; } return s; }
float inkAt(vec2 q, float lod){ return 1.-dot(textureLod(T,q/TS,lod).rgb,vec3(.299,.587,.114)); }
void main(){
  vec2 f=vec2(gl_FragCoord.x,R.y-gl_FragCoord.y), d=f-C; float cs=cos(rot), sn=sin(rot); d=vec2(cs*d.x+sn*d.y,-sn*d.x+cs*d.y)/Z;
  vec2 q=A+d; // the point on the page image
  vec2 n=(f-C)/R; float far=length(n*vec2(1.,R.y/R.x*1.35)*2.), blur=dof*smoothstep(.40,1.35,far)*U*7.5;
  vec2 g=q/U; // paper space, so the sheet's texture moves with the sheet
  float rough=clamp(.15*k,.45,1.0)*U; vec2 j=(vec2(vn(g*.42+seed),vn(g*.42+seed+40.))-.5)*rough*1.5+(vec2(vn(g*.11+seed),vn(g*.11+seed+9.))-.5)*rough*1.1;
  float D=0.; float base=max(0.,log2(1./Z));
  if(blur<.6*U) D=inkAt(q+j,base);
  else { float w=0.; for(int i=0;i<24;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/24.); D+=inkAt(q+j+vec2(cos(a),sin(a))*r*blur/Z,max(base,log2(blur/U*.42))); w+=1.; } D/=w; }
  float sharp=1.-smoothstep(.5*U,3.*U,blur), press=vn(g*.9+seed*3.)*.55+vn(g*.23+seed)*.45;
  float solid=smoothstep(.30,.62,D+(press-.5)*.24), pin=smoothstep(.80,.97,vn(g*1.35+seed*7.))*.30;
  float I=mix(D,solid*(1.-pin),sharp*smoothstep(.72,.98,Z)*lit); I*=.90+.08*fbm(g*.02+seed); I*=1.-calm*smoothstep(.20,.62,length(n*vec2(1.,R.y/R.x*2.2)*2.));
  // paper: cloudy pulp, short fibres, the odd fleck, the other side showing through
  float pulp=fbm(g*.013+seed)*.6+fbm(g*.08+3.)*.4, fib=vn(vec2(g.x*.06+g.y*.5,g.y*.9-g.x*.12))*vn(g*.7+2.), fleck=smoothstep(.985,1.,h1(floor(g*.55)+seed))*vn(g*1.3);
  vec3 P=paper*(1.+(pulp-.5)*.055+(fib-.25)*.045)-fleck*.10;
  float thru=1.-dot(textureLod(B,vec2(1.-q.x/BS.x,q.y/BS.y),3.2).rgb,vec3(.333)); P*=1.-thru*.019*(1.-step(.5,sheet.z));
  // the marker: one pull of a chisel tip. Slanted, soft-cornered ends, faint streaks along the pull, ink pooling at the rim
  vec2 m=vec2(q.x-A.x,q.y-A.y); float fsz=pw.y, soft=1.6*U+blur*.6, inside=0.; vec3 c;
  if(ring<.5){ float tilt=(h1(vec2(seed,2.))-.5)*.008, mid=(hl.x+hl.y)*.5+(h1(vec2(seed,5.))-.5)*fsz*.03, hh=(hl.y-hl.x)*.5, L=pw.x*.5+fsz*.115;
    float y=m.y-mid+m.x*tilt+(vn(vec2(m.x*.010/U,seed))-.5)*fsz*.035, x0=-L+(h1(vec2(seed,6.))-.5)*fsz*.05, x1=mix(x0,L+(h1(vec2(seed,7.))-.5)*fsz*.06,prog), xs=m.x+y*.09+(vn(vec2(y*.05/U,seed+3.))-.5)*fsz*.045;
    vec2 hb=vec2((x1-x0)*.5,hh), qb=abs(vec2(xs-(x0+x1)*.5,y))-hb+fsz*.075; float sd=length(max(qb,0.))+min(max(qb.x,qb.y),0.)-fsz*.075;
    inside=(1.-smoothstep(-soft,soft,sd))*step(.004,prog); float streak=vn(vec2(xs*.0035/U,y*.20/U+seed*5.))*.6+vn(vec2(xs*.010/U,y*.55/U+seed))*.4, rim=smoothstep(fsz*.07,0.,-sd);
    float dry=smoothstep(fsz*.55,0.,x1-xs)*smoothstep(.42,.70,streak)*.42, dens=inside*(.90+.12*(streak-.5)+.07*rim-dry);
    P=mix(P,mark*(1.+(pulp-.5)*.05+(fib-.25)*.04-rim*.035),clamp(dens,0.,1.)); c=mix(P,ink*(1.-.3*inside*(1.-mark)),I*.94);
  } else { // a wax pencil going once round and a little further
    vec2 e=vec2(pw.x*.5+fsz*.50,fsz*(.73+.04*h1(vec2(seed,8.)))), u=(m-vec2(0.,-fsz*.28))/e; u=vec2(u.x+u.y*.05*(h1(vec2(seed,9.))-.5),u.y); float rr=max(length(u),.001), turn=mod(atan(u.y,u.x)+2.25+(h1(vec2(seed,4.))-.5)*.5,6.28318), whole=6.28318+.62, a=0.;
    float sq=pow(pow(abs(u.x),2.6)+pow(abs(u.y),2.6),1./2.6), slope=max(length(u/e)/rr,1e-5); // a hand's loop is a little squarer than an ellipse
    for(int i=0;i<2;i++){ float s=turn+6.28318*float(i); if(s>whole*prog) continue;
      float want=.985+.085*(s/whole-.35)+(vn(vec2(s*1.1,seed*3.))-.5)*.10, dd=abs(sq-want)/slope, wd=fsz*.036*(.75+.6*vn(vec2(s*2.4,seed)))*smoothstep(0.,.16,s)*smoothstep(whole*prog+.02,whole*prog-.20,s)+.6*U;
      a=max(a,1.-smoothstep(wd-soft*.8,wd+soft*.9,dd)); }
    float wax=smoothstep(.22,.62,vn(g*1.25+seed)*.55+vn(g*.38+seed*2.)*.45+.17); a*=mix(.50,1.,wax)*.93;
    c=mix(P,ink,I*.94); c=mix(c,mark*(.93+.14*(pulp-.5))*mix(vec3(1.),c/max(paper,vec3(.01)),.30),a);
  }
  // a sheet lying on a table, for the last page
  if(sheet.z>0.){ vec2 lo=sheet.xy, hi=sheet.zw; vec2 rag=vec2(vn(vec2(q.y*.05/U,1.)),vn(vec2(q.x*.05/U,2.)))*2.*U; if(cutting>.5){ vec2 sn2=vec2(q.y,q.x)/((hi-lo).yx)*vec2(5.,4.)+seed, i2=floor(sn2), f2=fract(sn2); rag=mix(vec2(h1(vec2(i2.x,1.)),h1(vec2(i2.y,2.))),vec2(h1(vec2(i2.x+1.,1.)),h1(vec2(i2.y+1.,2.))),f2)*9.*U/max(Z,.4); } vec2 e2=min(q-lo-rag,hi-q-rag); float in2=smoothstep(-1./Z,1./Z,min(e2.x,e2.y));
    vec2 sq=q-vec2(-10.,16.)*U/Z*.9, dd=max(max(lo-sq,sq-hi),0.); float sh=exp(-length(dd)*Z/(26.*U))*.34+exp(-length(dd)*Z/(90.*U))*.16; vec3 t=desk*(1.+(fbm(f*.006/U)-.5)*.05+(h1(f)-.5)*.018);
    if(cutting>.5){ vec2 w=f-R*.5; w=vec2(.992*w.x+.125*w.y,-.125*w.x+.992*w.y)*.90+R*.5; float pr=1.-dot(textureLod(B,w/BS,1.3).rgb,vec3(.333)); t=mix(mix(desk,paper,.62)*(1.+(fbm(f*.012/U)-.5)*.05),ink,pr*.50)*.93; }
    t*=1.-sh;
    float fold=(q.y-mix(lo.y,hi.y,.5))/U*Z; if(cutting<.5) c*=1.-.10*exp(-abs(fold)/5.)-.05*smoothstep(60.,0.,fold)*step(0.,fold)+.02*smoothstep(-60.,0.,fold)*step(fold,0.);
    c*=1.-.05*smoothstep(26.,0.,min(e2.x,e2.y)*Z/U); c=mix(t,c,in2); }
  vec2 v=(f/R-.5); float vig=1.-smoothstep(.18,.98,length(v*vec2(1.05,1.)))*.24*wob; c*=vig*(1.+.03*(.5-f.y/R.y)-.02*(f.x/R.x-.5));
  c+=(h1(f+grainSeed*vec2(13.7,7.3))-.5)*.022; o=vec4(clamp(c,0.,1.),1.);
}`;
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const LIN = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
let gl, U = {}, W, H, tex = new Map(), S;
const load = async (u) => createImageBitmap(await (await fetch(u)).blob());
async function texture(i) { if (tex.has(i)) return tex.get(i); const b = await load(S.pages[i].src), t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const r = { t, w: b.width, h: b.height }; b.close(); tex.set(i, r); if (tex.size > 6) { const [k, v] = tex.entries().next().value; gl.deleteTexture(v.t); tex.delete(k); } return r; }
window.stage = {
  setup(s) { S = s; W = s.W; H = s.H; const cv = document.getElementById("c"); cv.width = W; cv.height = H; gl = cv.getContext("webgl2", { preserveDrawingBuffer: true, antialias: false }); if (!gl) return "no WebGL";
    const sh = (t, x) => { const q = gl.createShader(t); gl.shaderSource(q, x); gl.compileShader(q); if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); return q; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); const l = gl.getAttribLocation(p, "p"); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p, i).name; U[u] = gl.getUniformLocation(p, u); } gl.viewport(0, 0, W, H); return "ok"; },
  draw: async (f) => {
    const pg = S.pages[f.page], a = await texture(f.page), b = await texture(pg.under ?? (f.page ? f.page - 1 : Math.min(1, S.pages.length - 1))), L = S.look, one = (n, ...v) => U[n] && gl[`uniform${v.length}f`](U[n], ...v);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a.t); gl.uniform1i(U.T, 0); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b.t); gl.uniform1i(U.B, 1); gl.activeTexture(gl.TEXTURE0);
    one("R", W, H); one("C", f.x, f.y); one("A", pg.ax, pg.ay); one("TS", a.w, a.h); one("BS", b.w, b.h); one("Z", f.z); one("rot", f.rot ?? 0); one("k", pg.k); one("seed", pg.seed); one("grainSeed", f.i % 97); one("dof", f.dof ?? 1); one("wob", f.vig ?? 1); one("lit", 1); one("U", Math.min(W, H) / 1080);
    one("pw", S.phrase.w, S.phrase.fs); one("hl", -S.phrase.fs * 0.86 , S.phrase.fs * 0.30); one("prog", f.prog ?? 1); one("paper", ...rgb(pg.paper ?? L.paper)); one("ink", ...rgb(L.ink)); one("mark", ...rgb(L.mark)); one("desk", ...rgb(L.desk)); one("sheet", ...(pg.sheet ?? [0, 0, 0, 0])); one("ring", L.stroke === "ring" ? 1 : 0); one("calm", f.fast ? S.calm ?? 0 : 0); one("cutting", pg.under == null ? 0 : 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3); const px = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); return px;
  },
  async frame(f, to) { await fetch(to, { method: "POST", body: await stage.draw(f) }); return true; },
  calm(v) { S.calm = v; },
  /** The picture's brightness (relative luminance) on a coarse grid, to foresee flashing. */
  async grid(f, gw, gh) {
    const px = await stage.draw(f), sum = new Float64Array(gw * gh), n = new Float64Array(gw * gh);
    for (let y = 1; y < H; y += 3) for (let x = 1; x < W; x += 3) { const o = (y * W + x) * 4, i = Math.floor(((H - 1 - y) * gh) / H) * gw + Math.floor((x * gw) / W); sum[i] += 0.2126 * LIN[px[o]] + 0.7152 * LIN[px[o + 1]] + 0.0722 * LIN[px[o + 2]]; n[i]++; }
    return Array.from(sum, (v, i) => +(v / n[i]).toFixed(4));
  },
};
