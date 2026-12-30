// Sport and health motifs (group "sport"), cut paper. Each is a surface seen at its rim: the first layer fills the
// region and its top edge is the stage's line. How to write one: the header of motifs/index.js.
(() => {
  const { add, kit, r1 } = window.MOTIFS;

  // The point at depth d under the line, above (or below) x: concentric with a round line, flat on a horizon.
  const atDepth = (k, x, d) => {
    if (!k.round) return k.stage.crestY + d;
    const r = Math.max(0, k.R - d);
    return k.cy - Math.sqrt(Math.max(0, r * r - (x - k.cx) ** 2));
  };
  const poly = (pts) => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}`;

  // A basketball's top is the line: a flat orange skin with dark seams, turning slowly.
  add({
    id: "ball",
    group: "sport",
    tags: ["ball", "basketball", "sport", "game", "team", "play", "court", "match"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "ball");
      const { pal, box, stage } = k;
      const skin = pal.accent;
      const seam = pal.dark ? pal.ground : pal.ink;
      const sw = r1(Math.max(3, 0.011 * Math.min(box.h, box.w)));
      const spin = k.idle(0.012, 0.5, -0.25);
      let seams;
      if (k.shape === "porthole") {
        // the whole ball, tilted: a meridian, the equator and two side seams
        const R = stage.R, cx = stage.cx + spin, cy = stage.cy;
        const side = (s) => {
          const ox = cx + s * 1.32 * R, rr = 1.02 * R;
          const pts = [];
          for (let i = 0; i <= 40; i++) { const a = (-0.62 + (1.24 * i) / 40) * Math.PI / 2; pts.push([ox - s * rr * Math.cos(a), cy + rr * Math.sin(a)]); }
          return k.smooth(pts);
        };
        seams = `<g transform="rotate(-18 ${r1(stage.cx)} ${r1(cy)})">` +
          `<path d="M${r1(cx)} ${r1(cy - 1.1 * R)}L${r1(cx)} ${r1(cy + 1.1 * R)}M${r1(cx - 1.1 * R)} ${r1(cy)}L${r1(cx + 1.1 * R)} ${r1(cy)}${side(-1)}${side(1)}"/></g>`;
      } else {
        // the cap of the ball: a meridian down from the crest, a latitude seam, two side seams bowing out
        const h = box.h, w = Math.min(box.w, 1.9 * h);
        const x0 = stage.cx + spin;
        const mer = []; for (let i = 0; i <= 24; i++) { const d = (i / 24) * 1.2 * h; mer.push([x0, atDepth(k, x0, d)]); }
        const wl = k.wobble(0.6 * k.px * 3);
        const lat = k.curve(0.58 * h, (u) => wl(u));
        const side = (s) => {
          const pts = [];
          for (let i = 0; i <= 30; i++) {
            const v = i / 30, d = v * 1.2 * h;
            const x = x0 + s * w * (0.34 - 0.16 * Math.sin(v * Math.PI * 0.9));
            pts.push([x, atDepth(k, x, d)]);
          }
          return k.smooth(pts);
        };
        seams = `<path d="${k.smooth(mer)}${k.smooth(lat)}${side(-1)}${side(1)}"/>`;
      }
      return k.defs + k.base(skin) +
        k.group(seams, `fill="none" stroke="${seam}" stroke-width="${sw}" stroke-linecap="round"`);
    },
  });

  // A running track's outer edge is the line: lanes in a red-clay band, white lane lines that open
  // out with depth, one start line across them, the grass of the infield at the bottom.
  add({
    id: "track",
    group: "sport",
    tags: ["track", "running", "race", "athletics", "run", "fitness", "marathon", "start"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "track");
      const { pal, box, px } = k;
      const h = k.shape === "porthole" ? 0.9 * box.h : box.h;
      const clay = pal.accent;
      const paint = pal.dark ? pal.ink : pal.ground;
      const grass = pal.dark ? pal.shade : pal.mid;
      // lane lines: spacing opens with depth (perspective)
      const ds = [];
      for (let i = 0, d = 0.05 * h; i < 7; i++) { ds.push(d); d += (0.075 + 0.022 * i) * h; }
      const inner = ds[ds.length - 1] + 0.05 * h;
      const lines = ds.map((d, i) => {
        const w = k.wobble(0.5 * px);
        return `<path d="${k.smooth(k.curve(d, w))}" stroke-width="${r1((3 + 1.4 * i) * px)}"/>`;
      }).join("");
      // one start line straight across all the lanes, and a short arrow in the second lane
      const slide = k.idle(0.006, 0.5, -0.25);
      const N = 240;
      const a = k.curve(ds[0], () => 0, N), b = k.curve(ds[ds.length - 1], () => 0, N);
      const j = Math.round((k.shape === "porthole" ? 0.62 : 0.66) * N);
      const marks = [`<path d="M${r1(a[j][0] + slide)} ${r1(a[j][1])}L${r1(b[j][0] + slide)} ${r1(b[j][1])}" stroke-width="${r1(9 * px)}"/>`];
      const kerb = k.ribbon(inner, inner + 0.03 * h, k.wobble(), k.wobble());
      return k.defs + k.base(clay) +
        k.group(lines + marks.join(""), `fill="none" stroke="${paint}" stroke-linecap="butt"`) +
        k.layer(k.under(inner, k.wobble()), grass) + k.layer(kerb, paint);
    },
  });

  // A pool's far edge is the line: a stone coping, then the water with lane ropes of red and white
  // floats running toward us, dark floor stripes between them and a few ripples.
  add({
    id: "pool",
    group: "sport",
    tags: ["pool", "swimming", "swim", "water", "summer", "lanes", "training", "laps"],
    mood: "calm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "pool");
      const { pal, box, px, rand, stage } = k;
      const h = k.shape === "porthole" ? 0.7 * box.h : box.h;
      const water = pal.dark ? pal.shade : pal.mid;
      const coping = pal.dark ? pal.mid : pal.shade;
      const floor = pal.dark ? pal.ground : pal.ink;
      const red = pal.accent, white = pal.dark ? pal.ink : pal.ground;
      const dc = 0.09 * h;
      const vx = stage.cx;
      const lanes = k.shape === "porthole" ? 4 : Math.max(3, Math.round(box.w / (0.75 * box.h)));
      const span = k.shape === "porthole" ? 1.7 * stage.R : box.w;
      const left = vx - span / 2;
      const spread = 3.2;
      const yb = box.y + box.h + 0.05 * k.H;
      // a line from the far wall toward us: x at the wall, fans out with depth
      const run = (xt) => { const yt = atDepth(k, xt, dc); return { xt, yt, xb: vx + (xt - vx) * spread, yb }; };
      const at = (r, v) => [r.xt + (r.xb - r.xt) * v, r.yt + (r.yb - r.yt) * v];
      // floor stripes, a T at the wall end
      const stripes = [];
      for (let i = 0; i < lanes; i++) {
        const r = run(left + ((i + 0.5) / lanes) * span);
        const ww = 0.018 * box.w / Math.max(1, lanes / 4);
        const t0 = 0.12;
        const p0 = at(r, t0), p1 = at(r, 1);
        const w0 = ww, w1 = ww * spread;
        stripes.push(`M${r1(p0[0] - w0)} ${r1(p0[1])}L${r1(p0[0] + w0)} ${r1(p0[1])}L${r1(p1[0] + w1)} ${r1(p1[1])}L${r1(p1[0] - w1)} ${r1(p1[1])}Z`);
        const q = at(r, t0), tw = 3.2 * w0, th = 0.35 * w0 + 2 * px;
        stripes.push(`M${r1(q[0] - tw)} ${r1(q[1] - th)}L${r1(q[0] + tw)} ${r1(q[1] - th)}L${r1(q[0] + tw)} ${r1(q[1] + th)}L${r1(q[0] - tw)} ${r1(q[1] + th)}Z`);
      }
      // ripples: short wavy strokes, drifting
      const drift = k.idle(0.008, 0.5, -0.25);
      const ripples = k.spots(k.shape === "porthole" ? 6 : 9, { m: 0.06 * h, gap: 0.16 * k.unit, ok: (x, y) => k.depthOf(x, y) > 0.25 * h }).map(([x, y]) => {
        const len = (0.05 + 0.04 * rand()) * k.unit * (0.6 + k.depthOf(x, y) / h), a = 0.12 * len;
        const X = x + drift;
        return `M${r1(X - len)} ${r1(y)}Q${r1(X - len / 2)} ${r1(y - a)} ${r1(X)} ${r1(y)}T${r1(X + len)} ${r1(y)}`;
      }).join("");
      // lane ropes: floats that grow toward us, red at the wall, then red and white
      const floats = { red: [], white: [] };
      for (let i = 1; i < lanes; i++) {
        const r = run(left + (i / lanes) * span);
        let v = 0.015;
        let n = 0;
        while (v < 1.05) {
          const s = 0.011 * h * (1 + spread * v * 0.9);
          const [x, y] = at(r, v);
          const bob = k.idle(0.0015, 2, i * 0.3 + n * 0.11);
          (n < 4 || n % 3 === 0 ? floats.red : floats.white).push(`<ellipse cx="${r1(x)}" cy="${r1(y + bob)}" rx="${r1(1.05 * s)}" ry="${r1(0.8 * s)}"/>`);
          v += (2.05 * s) / Math.hypot(r.xb - r.xt, r.yb - r.yt);
          n++;
        }
      }
      // the coping: a stone band at the far wall, with joints
      const cw = k.wobble();
      const cop = k.ribbon(-0.02 * h, dc, () => 0, cw);
      const joints = [];
      const top = k.curve(0, () => 0, 240), bot = k.curve(dc * 0.75, () => 0, 240);
      for (let j = 12 + Math.floor(rand() * 10); j < 240; j += 26) joints.push(`M${r1(top[j][0])} ${r1(top[j][1] + 3 * px)}L${r1(bot[j][0])} ${r1(bot[j][1])}`);
      return k.defs + k.base(water) +
        `<path d="${stripes.join("")}" fill="${floor}"/>` +
        `<path d="${ripples}" fill="none" stroke="${white}" stroke-width="${r1(3 * px)}" stroke-linecap="round"/>` +
        k.group(`<g fill="${red}">${floats.red.join("")}</g><g fill="${white}">${floats.white.join("")}</g>`) +
        k.layer(cop, coping) +
        `<path d="${joints.join("")}" stroke="${water}" stroke-width="${r1(2.5 * px)}" fill="none"/>`;
    },
  });

  // A disc whose rim is the line: the stage's circle (arc, porthole), or on a flat horizon a disc
  // centred on the line, hanging below it. Points on it by angle (0 = the top, clockwise) and radius.
  const disc = (k) => {
    const { stage, box } = k;
    const d = k.round ? { ox: stage.cx, oy: stage.cy, Rd: stage.R } : { ox: stage.cx, oy: stage.crestY, Rd: 0.9 * box.h };
    d.at = (phi, r) => [d.ox + r * Math.sin(phi), d.oy - r * Math.cos(phi)];
    d.circle = (r, w = () => 0, n = 240) => {
      const pts = [];
      for (let i = 0; i < n; i++) pts.push(d.at((i / n) * Math.PI * 2, r + w(i / n)));
      return k.smooth(pts, true);
    };
    // the half-angle of the disc that the region shows (the whole disc in a porthole)
    d.span = k.shape === "arc" ? Math.asin(Math.min(1, (0.5 * box.w) / d.Rd)) + 0.05 : Math.PI;
    return d;
  };

  // A bike wheel's tyre is the line: a dark knobby tyre with tread blocks, a thin metal rim, and
  // the wheel see-through: tangent-laced spokes running in to the hub (the whole wheel in a
  // porthole, a half wheel on a flat horizon, a crop of a big wheel under the arc). It rolls slowly.
  add({
    id: "bike",
    group: "sport",
    tags: ["bike", "bicycle", "cycling", "ride", "wheel", "commute", "tour", "outdoors"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "bike");
      const { pal, box, px } = k;
      const D = disc(k);
      const { ox, oy, Rd } = D;
      const wall = pal.dark ? pal.shade : pal.shade; // behind the half wheel on a horizon
      const air = pal.ground; // seen through the wheel
      const tyre = pal.dark ? pal.mid : pal.ink;
      const groove = pal.dark ? pal.shade : pal.shade;
      const rim = pal.dark ? pal.ink : pal.mid;
      const spoke = pal.ink;
      const g = k.shape === "porthole" ? Rd : Math.min(box.h, 0.6 * box.w);
      const tw = 0.13 * g, rw = 0.035 * g;
      const turn = k.idle(0.012, 0.5, -0.25) / Rd; // rolls a little
      const rIn = Rd - tw - rw;
      // the hub: flange radius sets how far the spokes cross
      const hubR = k.shape === "arc" ? 0.1 * Rd : 0.08 * Rd;
      const count = k.shape === "arc" ? 2 * Math.round((D.span * Rd) / (0.055 * box.w)) : 32;
      const phi0 = k.shape === "arc" ? -D.span : 0, phi1 = k.shape === "arc" ? D.span : 2 * Math.PI;
      let spokes = "";
      for (let i = 0; i < count; i++) {
        const phi = phi0 + ((i + 0.5) / count) * (phi1 - phi0) + turn;
        const s = i % 2 ? 1 : -1;
        // tangent to the flange: leaves the hub at 90° to its radius
        const a = D.at(phi, rIn + 2 * px);
        const b = D.at(phi + s * 0.55 * Math.PI, hubR);
        spokes += `M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`;
      }
      // tread blocks: grooves cut across the outer half of the tyre
      let grooves = "";
      const tn = Math.round((2 * Math.PI * Rd) / (0.055 * g));
      for (let i = 0; i < tn; i++) {
        const phi = (i / tn) * Math.PI * 2 + turn;
        if (k.shape === "arc" && Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))) > D.span) continue;
        const gw = 0.012 * g / Rd;
        const p = [D.at(phi - gw, Rd + 4 * px), D.at(phi + gw, Rd + 4 * px), D.at(phi + gw, Rd - 0.045 * g), D.at(phi - gw, Rd - 0.045 * g)];
        grooves += `M${p.map((q) => `${r1(q[0])} ${r1(q[1])}`).join("L")}Z`;
      }
      const hub = k.shape === "arc" ? "" : k.group(
        `<circle cx="${r1(ox)}" cy="${r1(oy)}" r="${r1(hubR * 1.25)}" fill="${rim}"/>` +
        `<circle cx="${r1(ox)}" cy="${r1(oy)}" r="${r1(hubR * 0.5)}" fill="${tyre}"/>`);
      // the valve: a short stem inside the rim
      const vp = k.shape === "arc" ? 0.35 * D.span : 0.9;
      const [vx, vy] = D.at(vp + turn, rIn);
      const valve = `<rect x="${r1(vx - 0.012 * g)}" y="${r1(vy)}" width="${r1(0.024 * g)}" height="${r1(0.05 * g)}" transform="rotate(${r1(((vp + turn) * 180) / Math.PI)} ${r1(vx)} ${r1(vy)})"/>`;
      const back = k.round ? k.base(air) : k.base(wall) + `<path d="${D.circle(Rd)}" fill="${air}"/>`;
      return k.defs + back +
        `<path d="${spokes}" fill="none" stroke="${spoke}" stroke-width="${r1(Math.max(2, 2.6 * px))}" stroke-linecap="round"/>` +
        hub + k.group(valve, `fill="${rim}"`) +
        `<path d="${D.circle(Rd - tw + 1, k.wobble())}${D.circle(rIn)}" fill="${rim}" fill-rule="evenodd" ${k.cut}/>` +
        `<path d="${D.circle(Rd + 6 * px)}${D.circle(Rd - tw, k.wobble())}" fill="${tyre}" fill-rule="evenodd" ${k.cut}/>` +
        `<path d="${grooves}" fill="${groove}"/>`;
    },
  });

  // A tennis racket's head is the line: a thick frame with string holes, then a square grid of
  // straight strings over the court seen through them.
  add({
    id: "racket",
    group: "sport",
    tags: ["tennis", "racket", "court", "match", "sport", "game", "squash", "badminton"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "racket");
      const { pal, box, px, stage } = k;
      const court = pal.dark ? pal.shade : pal.mid;
      const frame = pal.dark ? pal.accent : pal.ink;
      const bumper = pal.accent;
      const string = pal.dark ? pal.ink : pal.ground;
      const g = k.shape === "porthole" ? stage.R : Math.min(box.h, 0.6 * box.w);
      const fw = 0.1 * g;
      const gap = 0.12 * g;
      const sway = k.idle(0.004, 1);
      // strings: straight mains and crosses, one sheet
      let d = "";
      const x0 = stage.cx - Math.ceil((box.w / 2 + gap) / gap) * gap + sway;
      for (let x = x0; x <= box.x + box.w + gap; x += gap) d += `M${r1(x)} ${r1(box.y - 10)}L${r1(x)} ${r1(box.y + box.h + 10)}`;
      for (let y = stage.crestY + fw + 0.5 * gap + sway; y <= box.y + box.h + gap; y += gap) d += `M${r1(box.x - 10)} ${r1(y)}L${r1(box.x + box.w + 10)} ${r1(y)}`;
      // holes in the frame: where each main meets it
      let holes = "";
      for (let x = x0; x <= box.x + box.w + gap; x += gap) {
        const y = atDepth(k, x, 0.62 * fw);
        if (k.inside(x, y, 0.3 * fw)) holes += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(0.11 * fw + px)}"/>`;
      }
      const wr = k.wobble();
      return k.defs + k.base(court) +
        k.group(`<path d="${d}"/>`, `fill="none" stroke="${string}" stroke-width="${r1(Math.max(3, 0.012 * g))}"`) +
        `<path d="${k.ring(-4 * px, fw, () => 0, wr)}" fill="${frame}" fill-rule="evenodd" ${k.cut}/>` +
        `<path d="${k.ring(0.3 * fw, 0.42 * fw, k.wobble(), k.wobble())}" fill="${bumper}" fill-rule="evenodd"/>` +
        `<g fill="${court}">${holes}</g>`;
    },
  });

  // A medal's rim is the line: a flat disc with a raised lip, a raised inner ring, and a laurel
  // wreath round a star in relief, all in close values (a half medal on a flat horizon).
  add({
    id: "medal",
    group: "sport",
    tags: ["medal", "win", "award", "champion", "race", "finish", "sport", "victory"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "medal");
      const { pal, box, px } = k;
      const D = disc(k);
      const { ox, oy, Rd } = D;
      const metal = pal.accent;
      const relief = pal.dark ? pal.ink : pal.mid;
      const wall = pal.shade;
      const g = k.shape === "porthole" ? Rd : Math.min(box.h, 0.6 * box.w);
      const shine = k.idle(0.004, 1); // the wreath catches the light, a breath of movement
      // lip and inner ring
      const lip = `${D.circle(Rd + 6 * px)}${D.circle(Rd - 0.045 * g, k.wobble())}`;
      const ring = `${D.circle(Rd - 0.11 * g, k.wobble())}${D.circle(Rd - 0.14 * g, k.wobble())}`;
      // the wreath: two branches along a circle, open at the top, leaves pointing up the branch
      const rW = Rd - (k.shape === "porthole" ? 0.36 : 0.3) * g;
      const lo = k.shape === "arc" ? 0.08 * D.span : 0.32, hi = k.shape === "arc" ? 0.92 * D.span : (k.shape === "porthole" ? Math.PI - 0.32 : Math.PI);
      const from = k.shape === "horizon" ? 0.5 * Math.PI + 0.25 : lo;
      const L = (k.shape === "porthole" ? 0.09 : 0.12) * g, n = Math.max(5, Math.round(((hi - from) * rW) / (0.6 * L)));
      let leaves = "", stems = "";
      for (const s of [-1, 1]) {
        const pts = [];
        for (let i = 0; i <= 40; i++) pts.push(D.at(s * (from + ((hi - from) * i) / 40), rW));
        stems += k.smooth(pts);
        for (let i = 0; i < n; i++) {
          const phi = s * (from + ((hi - from) * (i + 0.5)) / n);
          const [x, y] = D.at(phi, rW);
          // tangent toward the top (the branch tip)
          const deg = ((Math.atan2(-s * Math.sin(phi), -s * Math.cos(phi)) * 180) / Math.PI);
          const sz = L * (0.75 + 0.35 * (i / n)) * (k.shape === "porthole" ? 1 : 1.1);
          for (const side of [-1, 1]) {
            const rot = deg + s * side * 30 + shine * 0.2;
            leaves += `<path transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(rot)})" d="M0 0Q${r1(0.45 * sz)} ${r1(-0.36 * sz)} ${r1(sz)} 0Q${r1(0.45 * sz)} ${r1(0.36 * sz)} 0 0Z"/>`;
          }
        }
      }
      // the star: at the centre in a porthole, under the crest otherwise
      const sr = (k.shape === "porthole" ? 0.3 : 0.17) * g;
      const [sx, sy] = k.shape === "porthole" ? [ox, oy] : k.shape === "arc" ? D.at(0, Rd - 0.62 * g) : [ox, oy + 0.42 * Rd];
      const star = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2; const r = i % 2 ? 0.42 * sr : sr; star.push([sx + r * Math.cos(a), sy + r * Math.sin(a)]); }
      const back = k.round ? k.base(metal) : k.base(wall) + k.layer(D.circle(Rd), metal);
      return k.defs + back +
        k.group(`<path d="${star.map((p, i) => `${i ? "L" : "M"}${r1(p[0])} ${r1(p[1])}`).join("")}Z"/>`, `fill="${relief}"`) +
        k.group(`<path d="${stems}" fill="none" stroke="${relief}" stroke-width="${r1(0.012 * g)}" stroke-linecap="round"/>${leaves}`, `fill="${relief}"`) +
        `<path d="${ring}" fill="${relief}" fill-rule="evenodd" ${k.cut}/>` +
        `<path d="${lip}" fill="${relief}" fill-rule="evenodd" ${k.cut}/>`;
    },
  });
})();
