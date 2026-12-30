// Engraved botanicals for the holiday advent deck: holly, fir, juniper, a foil ribbon bow, the
// folded julstjärna star and cut-paper spruce. Every function returns an SVG string and is
// deterministic from its seed, so the same deck.json always draws the same art.

export function mulberry(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
export const F=n=>Math.round(n*10)/10;
export const D2R=Math.PI/180;

/* ---------- engraving toolkit ---------- */
// holly leaf in local space: base (0,0) → apex (L,0)
export function holly(L,W,o){
  const s0=o.seed||1, rnd=mulberry(s0), ink=o.ink, bend=o.bend??.18, sw=o.sw||1.5;
  const hw=t=>{t=Math.max(0,Math.min(1,t));return W*Math.pow(Math.sin(Math.PI*t),.72)*(1-.25*t)};
  const mp=(x,y)=>{const t=x/L;return [F(x),F(y+bend*L*t*(1-t))]};
  const P=(x,y)=>mp(x,y).join(' ');
  function side(s){
    const seg=[]; const tips=[.17,.37,.57,.77];
    let prev=[0,0];
    tips.forEach((tk,k)=>{
      const tip=[L*(tk+.04),s*hw(tk)*1.12];
      const c1=[(prev[0]+tip[0])/2,((prev[1]+tip[1])/2)*(k?0.82:1.05)];
      seg.push([prev,c1,tip]);
      const tv=tk+.1,v=[L*tv,s*hw(tv)*.62];
      const c2=[(tip[0]+v[0])/2-L*.01,((tip[1]+v[1])/2)*.84];
      seg.push([tip,c2,v]); prev=v;
    });
    const apex=[L,0]; seg.push([prev,[L*.95,prev[1]*.45],apex]);
    return seg;
  }
  const up=side(-1), lo=side(1).reverse().map(([a,c,b])=>[b,c,a]);
  let d='M'+P(0,0);
  [...up,...lo].forEach(([a,c,b])=>{d+=' Q'+P(c[0],c[1])+' '+P(b[0],b[1])});
  let out=`<path d="${d}Z" fill="${o.fill||'none'}" stroke="${ink}" stroke-width="${sw}" stroke-linejoin="round"/>`;
  // midrib + petiole
  out+=`<path d="M${P(-L*.16,0)} Q${P(L*.5,0)} ${P(L*.97,0)}" fill="none" stroke="${ink}" stroke-width="${sw*.8}"/>`;
  // secondary veins
  let v='';
  [.17,.37,.57,.77].forEach(tk=>{[-1,1].forEach(s=>{
    const a=[L*(tk-.07),0],b=[L*(tk+.03),s*hw(tk)*.92],c=[L*(tk-.01),s*hw(tk)*.4];
    v+=`M${P(...a)} Q${P(...c)} ${P(...b)} `;})});
  out+=`<path d="${v}" fill="none" stroke="${ink}" stroke-width="${sw*.45}" opacity=".85"/>`;
  // engraved shading on the lower half
  let h='';
  for(let x=L*.05;x<L*.9;x+=L/30){
    const t=x/L,t2=(x+L*.045)/L;
    h+=`M${P(x,hw(t)*.06+1)} L${P(x+L*.045,hw(t2)*.56)} `;
  }
  // short hatch near the rib on the upper half
  for(let x=L*.08;x<L*.85;x+=L/20){const t=x/L;h+=`M${P(x,-1.5)} L${P(x+L*.02,-hw(t)*.22)} `;}
  out+=`<path d="${h}" fill="none" stroke="${ink}" stroke-width="${sw*.42}" opacity=".9"/>`;
  return out;
}
export function berry(cx,cy,r,o){
  const ink=o.ink; let s=`<circle cx="${F(cx)}" cy="${F(cy)}" r="${F(r)}" fill="${o.fill||'none'}" stroke="${ink}" stroke-width="${o.sw||1.3}"/>`;
  let d='';
  for(let i=0;i<4;i++){const rr=r*(.84-i*.17),a0=-15*D2R,a1=125*D2R,ox=r*.06*i,oy=r*.06*i;
    d+=`M${F(cx+ox+rr*Math.cos(a0))} ${F(cy+oy+rr*Math.sin(a0))} A${F(rr)} ${F(rr)} 0 0 1 ${F(cx+ox+rr*Math.cos(a1))} ${F(cy+oy+rr*Math.sin(a1))} `;}
  s+=`<path d="${d}" fill="none" stroke="${o.hatch||ink}" stroke-width=".8" opacity=".8"/>`;
  s+=`<circle cx="${F(cx-r*.36)}" cy="${F(cy-r*.36)}" r="${F(r*.17)}" fill="${o.hi||'#fff7dc'}" opacity=".9"/>`;
  s+=`<path d="M${F(cx+r*.55)} ${F(cy-r*.55)} l${F(r*.25)} ${F(-r*.25)}" stroke="${ink}" stroke-width="1"/>`;
  return s;
}
// needles along a parametric curve pt(t): fir-style, irregular, with a back layer
export function needles(pt,o){
  const rnd=mulberry(o.seed||3), ink=o.ink, nl=o.len||32, sw=o.sw||.85;
  let L=0,pp=pt(0);for(let i=1;i<=40;i++){const q=pt(i/40);L+=Math.hypot(q[0]-pp[0],q[1]-pp[1]);pp=q}
  const N=o.n||Math.round(L/(o.gap||3.1));
  let d='',back='',stem='M'+pt(0).map(F).join(' ');
  for(let i=1;i<=40;i++){stem+=' L'+pt(i/40).map(F).join(' ')}
  for(let i=0;i<N;i++){
    const t=i/N*.985+.01, p=pt(t), q=pt(Math.min(1,t+.004)), a=Math.atan2(q[1]-p[1],q[0]-p[0]);
    const taper=Math.min(1,.35+t*3)*(t>.85?1-(t-.85)*3.2:1);
    for(const s of [-1,1]){
      const ang=a+s*(30+rnd()*30)*D2R, l=nl*taper*(.7+rnd()*.5);
      const e=[p[0]+l*Math.cos(ang),p[1]+l*Math.sin(ang)];
      const c=[p[0]+l*.5*Math.cos(ang-s*.18),p[1]+l*.5*Math.sin(ang-s*.18)];
      const seg=`M${F(p[0])} ${F(p[1])} Q${F(c[0])} ${F(c[1])} ${F(e[0])} ${F(e[1])} `;
      if(rnd()<.28) back+=seg; else d+=seg;
    }
  }
  return `<path d="${back}" fill="none" stroke="${ink}" stroke-width="${sw*.8}" stroke-linecap="round" opacity="${(o.op||1)*.45}"/><path d="${stem}" fill="none" stroke="${ink}" stroke-width="${o.stemw||1.7}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="${sw}" stroke-linecap="round" opacity="${o.op||1}"/>`;
}
export const quad=(a,c,b)=>t=>[(1-t)*(1-t)*a[0]+2*(1-t)*t*c[0]+t*t*b[0],(1-t)*(1-t)*a[1]+2*(1-t)*t*c[1]+t*t*b[1]];
// a fir branch: main stem plus alternating side shoots
export function branch(a,c,b,o){
  const pt=quad(a,c,b), rnd=mulberry((o.seed||1)*7+1); let s='';
  const shoots=o.shoots||[[.3,1],[.48,-1],[.64,1],[.78,-1]];
  shoots.forEach(([t,side],k)=>{
    const p=pt(t),q=pt(t+.01),ang=Math.atan2(q[1]-p[1],q[0]-p[0])+side*(32+rnd()*14)*D2R;
    const len=(o.shootLen||180)*(1-t*.55)*(.85+rnd()*.3);
    const e=[p[0]+len*Math.cos(ang),p[1]+len*Math.sin(ang)];
    const cc=[p[0]+len*.5*Math.cos(ang-side*.25),p[1]+len*.5*Math.sin(ang-side*.25)];
    s+=needles(quad(p,cc,e),{...o,seed:(o.seed||1)*13+k,len:(o.len||32)*.85,stemw:1.2});
  });
  s+=needles(pt,o);
  return s;
}
// juniper: a scale-leaf branch with tufted branchlets and clustered, stippled berries
export function juniper(a,c,b,o){
  const rnd=mulberry(o.seed||9), ink=o.ink, pt=quad(a,c,b), bg=o.bg||'none'; let d='', s='', stems='';
  const scales=(f,n,l0)=>{for(let i=0;i<n;i++){const t=i/n+.004,p=f(t),q=f(Math.min(1,t+.02)),ang=Math.atan2(q[1]-p[1],q[0]-p[0]);
    for(const sd of [-1,1]){const g=ang+Math.PI+sd*(140+rnd()*20)*D2R,l=l0*(.7+rnd()*.5)*(1-t*.35);
      const m=[p[0]+l*.55*Math.cos(g+sd*.5),p[1]+l*.55*Math.sin(g+sd*.5)];
      d+=`M${F(p[0])} ${F(p[1])} Q${F(m[0])} ${F(m[1])} ${F(p[0]+l*Math.cos(g))} ${F(p[1]+l*Math.sin(g))} `;}}};
  stems+=`M${a.map(F).join(' ')} Q${c.map(F).join(' ')} ${b.map(F).join(' ')} `;
  scales(pt,110,15);
  const tips=[];
  for(let k=0,t=.14;t<.92;t+=.1,k++){
    const p=pt(t),q=pt(t+.01),side=k%2?1:-1,ang=Math.atan2(q[1]-p[1],q[0]-p[0])+side*(40+rnd()*15)*D2R;
    const len=(o.twig||84)*(1-t*.4)*(.8+rnd()*.4);
    const e=[p[0]+len*Math.cos(ang),p[1]+len*Math.sin(ang)],cc=[p[0]+len*.5*Math.cos(ang-side*.3),p[1]+len*.5*Math.sin(ang-side*.3)];
    const f=quad(p,cc,e); stems+=`M${F(p[0])} ${F(p[1])} Q${F(cc[0])} ${F(cc[1])} ${F(e[0])} ${F(e[1])} `; scales(f,26,12); tips.push([p,e,ang]);
  }
  s+=`<path d="${stems}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${ink}" stroke-width="1" stroke-linecap="round"/>`;
  (o.clusters||[]).forEach(k=>{const [p,e]=tips[k%tips.length];const m=[(p[0]+e[0])/2,(p[1]+e[1])/2];
    [[0,0,13],[18,8,12],[4,21,11.5],[-14,12,11]].slice(0,o.per||3).forEach(([dx,dy,r])=>{const cx=m[0]+dx,cy=m[1]+dy;
      s+=`<circle cx="${F(cx)}" cy="${F(cy)}" r="${r}" fill="${bg}" stroke="${ink}" stroke-width="1.2"/>`;
      let st='';for(let j=0;j<34;j++){const an=rnd()*Math.PI*2,rr=Math.sqrt(rnd())*r*.85;const x=cx+rr*Math.cos(an),y=cy+rr*Math.sin(an);
        if((x-cx)+(y-cy)>-r*.15) st+=`M${F(x)} ${F(y)}h.1`;}
      s+=`<path d="${st}" stroke="${ink}" stroke-width="1.5" stroke-linecap="round"/><circle cx="${F(cx-r*.35)}" cy="${F(cy-r*.35)}" r="${F(r*.16)}" fill="${ink}" opacity=".8"/>`;});
  });
  return s;
}
// ribbon bow in gold foil, with the loop interiors in shadow and engraved folds
export function bow(x,y,sc,rot,o){
  const ink=o.ink||'#4f3a12';
  const loops=['M0 0 C-22 -44 -92 -78 -128 -58 C-152 -44 -146 -10 -116 2 C-82 14 -32 10 0 0 Z',
               'M0 0 C22 -44 92 -78 128 -58 C152 -44 146 -10 116 2 C82 14 32 10 0 0 Z'];
  const inner=['M-16 -6 C-40 -34 -88 -56 -114 -46 C-96 -32 -60 -14 -16 -6 Z','M16 -6 C40 -34 88 -56 114 -46 C96 -32 60 -14 16 -6 Z'];
  const tails=['M-6 6 C-20 48 -44 92 -40 160 L-26 146 L-14 166 C-20 104 2 56 6 8 Z',
               'M6 6 C24 44 52 86 66 150 L50 140 L42 162 C34 104 10 56 -4 8 Z'];
  const folds='M-20 -10 C-52 -36 -92 -50 -120 -40 M-26 4 C-62 4 -100 0 -130 -14 M20 -10 C52 -36 92 -50 120 -40 M26 4 C62 4 100 0 130 -14 M-10 30 C-22 70 -32 110 -32 150 M12 30 C26 70 42 106 54 142';
  let g=`<g transform="translate(${x} ${y}) rotate(${rot}) scale(${sc})">`;
  for(const p of tails) g+=`<path d="${p}" fill="url(#foil)" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/><path d="${p}" fill="url(#hatch)" opacity=".3"/>`;
  for(const p of loops) g+=`<path d="${p}" fill="url(#foil)" stroke="${ink}" stroke-width="1.3" stroke-linejoin="round"/>`;
  for(const p of inner) g+=`<path d="${p}" fill="#5e4516" opacity=".55"/><path d="${p}" fill="url(#hatch)" opacity=".6"/>`;
  g+=`<path d="${folds}" fill="none" stroke="${ink}" stroke-width=".8" opacity=".55"/>`;
  g+=`<path d="M-15 -12 C-6 -16 6 -16 15 -12 C18 0 18 8 14 16 C4 19 -4 19 -14 16 C-18 6 -18 -2 -15 -12Z" fill="url(#foil)" stroke="${ink}" stroke-width="1.3"/><path d="M-7 -12 C-9 0 -9 8 -6 16 M3 -13 C1 0 1 8 4 17" stroke="${ink}" stroke-width=".7" fill="none" opacity=".6"/></g>`;
  return g;
}
export const leaf=(x,y,rot,L,W,o)=>`<g transform="translate(${F(x)} ${F(y)}) rotate(${F(rot)})">${holly(L,W,o)}</g>`;
export const GB={ink:'#3b2c0e',fill:'url(#foil)',hatch:'#5b4418'};


// The folded Swedish paper star: each ray is a light and a shaded half, with foil cut-outs.
export function julstar(cx, cy, R, thread = true) {
  const P = (r, a) => [cx + r * Math.cos(a * D2R), cy + r * Math.sin(a * D2R)], p = (q) => F(q[0]) + " " + F(q[1]);
  let s = thread ? `<line x1="${cx}" y1="0" x2="${cx}" y2="${F(cy - R + 6)}" stroke="#a98538" stroke-width="2"/>` : "";
  s += `<circle cx="${cx}" cy="${cy}" r="${F(R * 1.45)}" fill="url(#halo)"/>`;
  [...Array(16).keys()].sort((a, b) => (b % 2) - (a % 2)).forEach((i) => {
    const a = i * 22.5 - 90, long = !(i % 2), rr = long ? R : R * 0.64, w = long ? 16 : 14, Rv = long ? R * 0.4 : R * 0.34;
    const c = P(0, a), tip = P(rr, a), vl = P(Rv, a - w), vr = P(Rv, a + w);
    s += `<path d="M${p(c)} L${p(vl)} L${p(tip)}Z" fill="${long ? "#A8473A" : "#8a352b"}"/><path d="M${p(c)} L${p(tip)} L${p(vr)}Z" fill="#6E261d"/>`;
    if (long) {
      s += `<path d="M${p(P(R * 0.5, a - 3.6))} L${p(P(R * 0.8, a))} L${p(P(R * 0.5, a + 3.6))}Z" fill="url(#foil)"/>`;
      const d = P(R * 0.38, a);
      s += `<circle cx="${F(d[0])}" cy="${F(d[1])}" r="${F(R * 0.03)}" fill="url(#foil)"/>`;
    }
  });
  let st = "";
  for (let i = 0; i < 16; i++) st += (i ? "L" : "M") + p(P(i % 2 ? R * 0.2 : R * 0.34, i * 22.5 - 90));
  return s + `<path d="${st}Z" fill="url(#foil)"/><circle cx="${cx}" cy="${cy}" r="${F(R * 0.07)}" fill="#8a352b"/>`;
}

// Cut-paper ground and spruce silhouettes (for the strip along the foot of the calendar).
export function hill(base, amp, seed, step = 120) {
  const r = mulberry(seed), pts = [];
  for (let x = -60; x <= 1980; x += step) pts.push([x, base - amp * (0.3 + 0.7 * r())]);
  let d = `M-60 1100 L${pts[0][0]} ${F(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    const m = [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
    d += ` Q${pts[i - 1][0]} ${F(pts[i - 1][1])} ${F(m[0])} ${F(m[1])}`;
  }
  d += ` L1980 ${F(pts[pts.length - 1][1])} L1980 1100Z`;
  const y = (x) => { const i = Math.max(0, Math.min(pts.length - 2, Math.floor((x + 60) / step))); const t = (x - pts[i][0]) / step; return pts[i][1] * (1 - t) + pts[i + 1][1] * t; };
  return { d, y };
}
export function spruce(x, base, h, w, tiers = 6) {
  const top = base - h, R = [], L = [];
  for (let i = 1; i <= tiers; i++) {
    const f = i / tiers, y = top + h * 0.86 * f, wo = (w / 2) * (0.25 + 0.75 * f), wi = wo * 0.52;
    R.push([x + wo, y + h * 0.03], [x + wi, y - h * 0.018]);
    L.unshift([x - wi, y - h * 0.018], [x - wo, y + h * 0.03]);
  }
  R.pop(); L.shift();
  const tw = Math.max(4, w * 0.07);
  return `M${F(x)} ${F(top)} ` + R.map((p) => "L" + F(p[0]) + " " + F(p[1])).join(" ") + ` L${F(x + tw)} ${F(top + h * 0.89)} L${F(x + tw)} ${F(base + 8)} L${F(x - tw)} ${F(base + 8)} L${F(x - tw)} ${F(top + h * 0.89)} ` + L.map((p) => "L" + F(p[0]) + " " + F(p[1])).join(" ") + "Z";
}
export function forestStrip() {
  let s = "";
  const layer = (base, amp, seed, col, n, h0, h1) => {
    const r = mulberry(seed + 100), H = hill(base, amp, seed, 160);
    let d = H.d;
    for (let i = 0; i < n; i++) { const x = -30 + (1980 * (i + 0.5)) / n + (r() - 0.5) * 40, h = h0 + (h1 - h0) * r(); d += " " + spruce(x, H.y(x) + 5, h, h * 0.44, 5); }
    return `<path d="${d}" fill="${col}"/>`;
  };
  s += layer(1052, 14, 3, "#8a9e8c", 44, 46, 78);
  s += layer(1066, 10, 5, "#1F3A2E", 30, 52, 96);
  return s + `<path d="${hill(1074, 6, 9, 200).d}" fill="#F7F2E7"/>`;
}

// Ink and leaf-fill colours for each ground.
export const GROUND_ART = {
  cream: { ink: "#1F3A2E", fill: "#F3EDE0" },
  evergreen: { ink: "#EEE6D2", fill: "#1f3b2d" },
  brick: { ink: "#F3E6D2", fill: "#8d3a2f" },
};

// Compositions. Each returns { svg, box:[x,y,w,h] } where box bounds the drawing on the
// 1920×1080 slide, so the fit check can prove it never touches text.
function corsage(X, Y, c, seed, scale = 1) {
  const k = scale, o = { ink: c.ink, op: 0.95 };
  const P = (dx, dy) => [X + dx * k, Y + dy * k];
  let g = "";
  g += branch(P(0, 0), P(-160, -170), P(-370, -360), { ...o, seed: seed + 1, len: 30 * k, shootLen: 170 * k, shoots: [[0.32, -1], [0.5, 1], [0.68, -1], [0.82, 1]] });
  g += branch(P(0, 0), P(0, -260), P(-60, -540), { ...o, seed: seed + 2, len: 30 * k, shootLen: 160 * k, shoots: [[0.3, 1], [0.48, -1], [0.66, 1], [0.82, -1]] });
  g += branch(P(0, 0), P(200, -170), P(300, -390), { ...o, seed: seed + 3, len: 28 * k, shootLen: 140 * k, shoots: [[0.36, -1], [0.58, 1], [0.78, -1]] });
  g += juniper(P(0, 10), P(-140, 170), P(-350, 190), { ink: c.ink, seed: seed + 4, bg: c.fill, twig: 84 * k, clusters: [1, 4, 6], per: 3 });
  g += juniper(P(10, 10), P(180, 110), P(310, 190), { ink: c.ink, seed: seed + 5, bg: c.fill, twig: 66 * k, clusters: [2], per: 3 });
  [[-145, 200, 60, 0.14, 2], [-95, 180, 56, -0.16, 3], [-35, 170, 54, 0.12, 4], [160, 150, 48, -0.1, 5], [70, 140, 46, 0.12, 6]].forEach(([r, L, W, b, sd]) => (g += leaf(X, Y, r, L * k, W * k, { ink: c.ink, seed: seed + sd, bend: b, fill: c.fill })));
  [[-26, -34, 17], [4, -46, 16], [-8, -14, 15], [28, -24, 15], [-40, -6, 14]].forEach(([x, y, r]) => (g += berry(X + x * k, Y + y * k, r * k, GB)));
  g += bow(X + 6 * k, Y + 22 * k, 0.7 * k, -6, {});
  return { svg: g, box: [X - 400 * k, Y - 570 * k, 720 * k, 790 * k] };
}
function laidSprig(x, y, c, seed, dir = 1, len = 1) {
  const P = (dx, dy) => [x + dir * dx * len, y + dy];
  let g = "";
  g += branch(P(0, 0), P(280, -50), P(620, 10), { ink: c.ink, op: 0.9, seed: seed + 1, len: 26, shootLen: 120 * len, shoots: [[0.35, -1], [0.55, 1], [0.75, -1]] });
  g += juniper(P(40, 10), P(220, 90), P(440, 60), { ink: c.ink, seed: seed + 2, bg: c.fill, twig: 70, clusters: [3, 5], per: 3 });
  [[dir > 0 ? -190 : 10, 160, 48, 0.12, 3], [dir > 0 ? -140 : -40, 140, 44, -0.12, 4], [dir > 0 ? 150 : 30, 120, 40, 0.1, 5]].forEach(([r, L, W, b, sd]) => (g += leaf(P(40, 2)[0], y + 2, r, L, W, { ink: c.ink, seed: seed + sd, bend: b, fill: c.fill })));
  [[26, -20, 14], [52, -28, 13], [38, -6, 12]].forEach(([dx, dy, r]) => (g += berry(x + dir * dx, y + dy, r, GB)));
  const x0 = dir > 0 ? x - 200 : x - 660 * len, w = 860 * len;
  return { svg: g, box: [Math.min(x0, x - 200), y - 190, w + 40, 330] };
}
function hollyCluster(x, y, c, seed, rot = 0, scale = 1) {
  let g = "";
  g += branch([x, y], [x + 90 * scale, y - 70 * scale], [x + 220 * scale, y - 94 * scale], { ink: c.ink, op: 0.9, seed: seed + 1, len: 26 * scale, shootLen: 90 * scale, shoots: [[0.45, -1], [0.7, 1]] });
  [[-60 + rot, 170, 52, 0.14, 2], [-5 + rot, 160, 50, -0.12, 3], [-120 + rot, 140, 44, 0.1, 4]].forEach(([r, L, W, b, sd]) => (g += leaf(x, y, r, L * scale, W * scale, { ink: c.ink, seed: seed + sd, bend: b, fill: c.fill })));
  [[-10, -16, 15], [14, -28, 14], [-24, -38, 13]].forEach(([dx, dy, r]) => (g += berry(x + dx * scale, y + dy * scale, r * scale, GB)));
  return { svg: g, box: [x - 120 * scale, y - 210 * scale, 360 * scale, 250 * scale] };
}
function cornerSprig(x, y, c, seed, side) {
  // a small sprig resting in a lower corner: side -1 = left corner, +1 = right corner
  const d = side < 0 ? 1 : -1;
  let g = branch([x, y], [x + d * 130, y - 80], [x + d * 330, y - 110], { ink: c.ink, op: 0.9, seed: seed + 1, len: 26, shootLen: 110, shoots: [[0.4, -d], [0.65, d]] });
  [[side < 0 ? -40 : -140, 150, 46, 0.12, 2], [side < 0 ? -100 : -80, 130, 42, -0.12, 3]].forEach(([r, L, W, b, sd]) => (g += leaf(x + d * 60, y - 20, r, L, W, { ink: c.ink, seed: seed + sd, bend: b, fill: c.fill })));
  [[50, -40, 13], [74, -48, 12]].forEach(([dx, dy, r]) => (g += berry(x + d * dx, y + dy, r, GB)));
  const bx = side < 0 ? x - 110 : x - 360;
  return { svg: g, box: [bx, y - 230, 480, 260] };
}
function wreath(cx, cy, R, c, seed) {
  let w = `<path d="M${cx - 7} 0 L${cx - 7} ${cy - R - 6} M${cx + 7} 0 L${cx + 7} ${cy - R - 6}" stroke="#4f3a12" stroke-width="1.2"/><rect x="${cx - 7}" y="0" width="14" height="${cy - R - 6}" fill="url(#foil)"/>`;
  for (let k = 0; k < 18; k++) {
    const a0 = (k / 18) * 360 - 86, a1 = a0 + 40, rr = R + ((k % 3) - 1) * 12;
    const pt = (t) => { const a = (a0 + (a1 - a0) * t) * D2R, r = rr + Math.sin(t * Math.PI) * 10 * (k % 2 ? 1 : -1); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    w += needles(pt, { ink: c.ink, len: 30, seed: seed + 40 + k, op: 0.9, stemw: 1.3, sw: 0.8, gap: 2.6 });
  }
  [[-28, 1], [-152, 2], [150, 3], [30, 4], [90, 5]].forEach(([ang, s]) => {
    const a = ang * D2R, x = cx + R * Math.cos(a), y = cy + R * Math.sin(a);
    w += leaf(x, y, ang + 80, 118, 38, { ink: c.ink, seed: seed + 50 + s, bend: 0.12, fill: c.fill });
    w += leaf(x, y, ang - 80, 108, 36, { ink: c.ink, seed: seed + 60 + s, bend: -0.12, fill: c.fill });
    w += leaf(x, y, ang + 180, 92, 32, { ink: c.ink, seed: seed + 70 + s, bend: 0.1, fill: c.fill });
    w += berry(x - 8, y - 6, 12, GB) + berry(x + 12, y + 4, 11, GB) + berry(x, y + 16, 10, GB);
  });
  w += bow(cx, cy - R + 4, 0.78, 0, {});
  return { svg: w, ring: [cx, cy, R] };
}

// Placement presets per layout. Each preset lists the pieces it draws. The first is the default.
export const PRESETS = {
  title: ["spray-right", "spray-low", "none"],
  bignumber: ["sprig-under", "holly-top-right", "none"],
  list: ["sprig-left", "holly-top-right", "none"],
  photo: ["holly-corner", "none"],
  photos: ["holly-top-right", "none"],
  quote: ["corners", "holly-top-left", "none"],
  thanks: ["corners", "holly-top-right", "none"],
  timeline: ["corners", "holly-top-right", "none"],
  closing: ["star", "wreath", "corners", "none"],
};

export function art(layout, preset, ground, seed) {
  const c = GROUND_ART[ground];
  const pieces = [];
  const add = (p) => pieces.push(p);
  switch (preset) {
    case "spray-right": add(corsage(1560, 690, c, seed)); break;
    case "spray-low": add(corsage(1640, 900, c, seed, 0.62)); break;
    case "sprig-under": add(laidSprig(200, 930, c, seed)); break;
    case "sprig-left": add(laidSprig(190, 900, c, seed, 1, 0.85)); break;
    case "holly-top-right": add(hollyCluster(1690, 190, c, seed, 0, 0.9)); break;
    case "holly-top-left": add(hollyCluster(150, 190, c, seed, 0, 0.9)); break;
    case "holly-corner": add(hollyCluster(1110, 186, c, seed)); break;
    case "sprig-low-right": add(cornerSprig(1840, 1030, c, seed, 1)); break;
    case "corners": add(cornerSprig(80, 1030, c, seed, -1)); add(cornerSprig(1840, 1030, c, seed + 9, 1)); break;
    case "star": { const s = julstar(960, 232, 150); add({ svg: s, box: [960 - 150, 70, 300, 320] }); add(cornerSprig(80, 1030, c, seed, -1)); add(cornerSprig(1840, 1030, c, seed + 9, 1)); break; }
    case "wreath": { const w = wreath(960, 470, 318, c, seed); add({ svg: w.svg, box: null, ring: w.ring }); break; }
    default: break;
  }
  return { svg: pieces.map((p) => p.svg).join(""), boxes: pieces.map((p) => p.box).filter(Boolean), ring: pieces.find((p) => p.ring)?.ring ?? null };
}

// A tiny engraved sprig printed in the corner of some calendar doors.
export function doorSprig(ink, fill, w, h, k) {
  const x = w - 18, y = h - 16;
  let g = "";
  if (k % 2) {
    g += leaf(x, y, -150, 46, 15, { ink, seed: 90 + k, bend: 0.12, fill, sw: 1 }) + leaf(x, y, -105, 40, 13, { ink, seed: 91 + k, bend: -0.12, fill, sw: 1 });
    g += berry(x - 6, y - 8, 5, { ...GB, sw: 0.8 }) + berry(x + 2, y - 12, 4.5, { ...GB, sw: 0.8 });
  } else g += needles(quad([x, y], [x - 26, y - 14], [x - 58, y - 12]), { ink, len: 12, seed: 95 + k, op: 0.85, stemw: 1, sw: 0.6, gap: 2.4 });
  return g;
}
// The inside of a door: cream paper, engraved hatch, a foil frame and a holly sprig.
export function doorBack(w, h, num) {
  const cx = w / 2, cy = h / 2, ink = "#1F3A2E", paper = "#f6efdf";
  let g = `<rect width="${F(w)}" height="${F(h)}" fill="${paper}"/><rect width="${F(w)}" height="${F(h)}" fill="url(#engr)"/>`;
  g += `<rect x="10" y="10" width="${F(w - 20)}" height="${F(h - 20)}" fill="none" stroke="url(#foil)" stroke-width="3"/><rect x="17" y="17" width="${F(w - 34)}" height="${F(h - 34)}" fill="none" stroke="#b8913f" stroke-width=".8" opacity=".7"/>`;
  const k = Math.min(1, h / 228);
  g += `<rect x="${F(cx - 120 * k)}" y="${F(cy - 62 * k)}" width="${F(240 * k)}" height="${F(124 * k)}" fill="${paper}"/>`;
  [[-160, 92, 30, 0.12, 1], [-20, 92, 30, -0.12, 2], [-90, 80, 26, 0.1, 3]].forEach(([r, L, W, b, sd]) => (g += leaf(cx, cy + 6 * k, r, L * k, W * k, { ink: ink, seed: 200 + num + sd, bend: b, fill: paper, sw: 1.1 })));
  [[-6, -4, 9], [8, -10, 8], [4, 6, 7.5]].forEach(([x, y, r]) => (g += berry(cx + x * k, cy + y * k, r * k, { ...GB, sw: 1 })));
  g += `<text x="${F(cx)}" y="${F(h - 30 * k)}" text-anchor="middle" font-family="Bodoni Moda" font-style="italic" font-size="${F(20 * k)}" fill="#6E5221">No. ${num}</text>`;
  return g;
}
export function giftRibbon(w, h) {
  return `<rect x="${F(w * 0.74)}" y="0" width="22" height="${F(h)}" fill="url(#foil)"/><rect x="${F(w * 0.74)}" y="0" width="22" height="${F(h)}" fill="url(#hatch)" opacity=".25"/>${bow(w * 0.74 + 11, h * 0.32, Math.min(0.42, h / 540), 0, {})}`;
}
