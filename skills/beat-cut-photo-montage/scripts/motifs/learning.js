// Learning and books motifs (group "learning"), cut paper. Each is a surface seen at its rim: the first layer fills the
// region and its top edge is the stage's line. How to write one: the header of motifs/index.js.
(() => {
  const { add, kit, r1, smooth } = window.MOTIFS;
  const RAD = Math.PI / 180;

  // A point at depth d under the line, at s in [0, 1] along it. Arc and horizon: s runs across the
  // region's width; porthole: s runs once round the circle, clockwise from the top.
  function rimAt(k, s, d) {
    const { stage, box, shape, cx, cy, R } = k;
    if (shape === "horizon") return [box.x + s * box.w, stage.crestY + d];
    const a = shape === "porthole" ? s * 2 * Math.PI : Math.asin(Math.max(-1, Math.min(1, (box.x + s * box.w - cx) / R)));
    return [cx + (R - d) * Math.sin(a), cy - (R - d) * Math.cos(a)];
  }

  // A tapered sliver hugging the line between s0 and s1, at depth d, up to th thick.
  function sliver(k, s0, s1, d, th, n = 24) {
    const top = [], bot = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, s = s0 + (s1 - s0) * u;
      top.push(rimAt(k, s, d));
      bot.push(rimAt(k, s, d + th * Math.sin(Math.PI * u)));
    }
    return smooth([...top, ...bot.reverse().slice(1, -1)], true);
  }

  // A disc of radius Rs whose top is bent onto the line (exact in a porthole, where Rs = R):
  // unit coordinates (X right, Y up, centre 0, 0) → screen point.
  // lam < 1 blends towards a plain circle hanging from the crest (rounder marks on a wide frame).
  function bender(k, Rs, lam = 1) {
    const { stage } = k;
    const edge = (x) => stage.edgeAt(x) ?? stage.crestY;
    return (X, Y) => {
      const x = stage.cx + Rs * X;
      const bent = edge(x) + Rs * (Math.sqrt(Math.max(0, 1 - X * X)) - Y);
      const plain = stage.crestY + Rs * (1 - Y);
      return [x, lam * bent + (1 - lam) * plain];
    };
  }

  const poly = (pts) => `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}Z`;

  // An open book seen from the reader's side: the far edges of its two pages, bowed up towards the
  // spine, make the line; the headband peeps in a notch at the gutter, rows of text bend with the
  // pages and a ribbon bookmark lies across the right-hand page.
  add({
    id: "book",
    group: "learning",
    tags: ["book", "reading", "library", "study", "school", "story", "literature", "learning"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "book");
      const { pal, rand, box, shape, stage, H, cx, cy, R } = k;
      const porthole = shape === "porthole";
      const page = pal.dark ? pal.ink : pal.shade;
      const text = pal.mid;
      const cover = pal.accent;
      const unit = Math.min(box.w, box.h);
      const lh = Math.max(0.055 * unit, 0.028 * H); // line pitch
      const gm = 1.3 * lh, mo = porthole ? 0 : 0.07 * box.w; // gutter and outer margins
      const out = [k.defs, k.base(page)];
      // rows of text: parallel to the line, dipping a little into the gutter
      const dip = (u) => 0.6 * lh * Math.exp(-(((u - 0.5) / 0.07) ** 2));
      const rows = [];
      const bars = [];
      for (let d = 2.4 * lh; d < box.h + lh; d += lh) {
        if (rand() < 0.08) continue; // a paragraph break
        const pts = k.curve(d, dip, 120);
        for (const side of [-1, 1]) {
          let run = pts.filter(([x, y]) => (side < 0 ? x < cx - gm : x > cx + gm) && x > box.x + mo && x < box.x + box.w - mo && k.inside(x, y, porthole ? 0.09 * R : 0));
          if (run.length < 3) continue;
          if (rand() < 0.16) { const keep = Math.max(3, Math.round(run.length * (0.35 + 0.35 * rand()))); run = side < 0 ? run.slice(0, keep) : run.slice(0, keep); }
          bars.push(`M${run.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}`);
        }
        rows.push(d);
      }
      out.push(k.group(`<path d="${bars.join("")}"/>`, `fill="none" stroke="${text}" stroke-width="${r1(0.36 * lh)}"`));
      // the gutter: a fold line down the middle, the headband in a notch at the top
      const top = stage.edgeAt(cx) ?? stage.crestY;
      const gw = 0.0045 * H;
      out.push(k.layer(`M${r1(cx - gw)} ${r1(top)}L${r1(cx + gw)} ${r1(top)}L${r1(cx + 1.6 * gw)} ${r1(box.y + box.h + 0.05 * H)}L${r1(cx - 1.6 * gw)} ${r1(box.y + box.h + 0.05 * H)}Z`, text));
      out.push(k.layer(`M${r1(cx - 0.9 * lh)} ${r1(top - 4)}L${r1(cx + 0.9 * lh)} ${r1(top - 4)}L${r1(cx)} ${r1(top + 1.5 * lh)}Z`, cover));
      // the ribbon: from the head of the gutter across the right-hand page and out of the frame
      const sway = k.idle(0.006, 0.5, -0.25);
      const end = porthole ? [cx + 0.42 * R + sway, cy + 1.1 * R] : [cx + Math.min(0.16 * box.w, 0.5 * box.h) + sway, box.y + box.h + 0.05 * H];
      const st = [cx + 0.5 * lh, top + 0.6 * lh];
      const mid = [st[0] + 0.25 * (end[0] - st[0]) + 1.5 * lh, (st[1] + end[1]) / 2];
      const spine = [st, mid, end];
      const rw = 0.42 * lh;
      const L = spine.map(([x, y]) => [x - rw, y]), Rr = spine.map(([x, y]) => [x + rw, y]).reverse();
      out.push(k.layer(`${smooth(L)}L${r1(Rr[0][0])} ${r1(Rr[0][1])}${smooth(Rr).replace(/^M[^C]*/, "")}Z`, cover));
      return out.join("");
    },
  });

  // Coarse coastlines, [lon, lat] in degrees: cut-paper shapes, not a map.
  const LANDS = [
    [[-168, 66], [-128, 70], [-80, 73], [-62, 60], [-66, 45], [-81, 25], [-97, 19], [-79, 8], [-105, 20], [-124, 40], [-135, 58], [-165, 60]],
    [[-79, 8], [-60, 8], [-35, -7], [-48, -28], [-65, -55], [-74, -40], [-81, -5]],
    [[-45, 60], [-20, 75], [-60, 82], [-70, 76]],
    [[-9, 43], [5, 53], [5, 62], [30, 71], [80, 73], [140, 72], [180, 66], [142, 52], [121, 30], [105, 10], [80, 15], [57, 25], [44, 12], [51, 11], [40, -15], [20, -35], [12, -5], [-17, 14], [-6, 35.6], [30, 31], [36, 37], [12, 44]],
    [[114, -22], [137, -12], [146, -19], [153, -25], [150, -37], [129, -32], [115, -35]],
  ];
  function dense(ring, step = 3) {
    const out = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / step));
      for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
    });
    return out;
  }
  const RINGS = LANDS.map((r) => dense(r));

  // A desk globe from the front: its brass meridian ring with degree marks is the line, the tilted
  // axis comes through a hub on the ring; continents and a graticule lean with the axis.
  add({
    id: "deskglobe",
    group: "learning",
    tags: ["globe", "geography", "school", "classroom", "world", "study", "atlas", "learning"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "deskglobe");
      const { pal, box, shape, stage, H } = k;
      const h = box.h;
      const ocean = pal.mid;
      const land = pal.shade;
      const grid = pal.ground;
      const brass = pal.accent, mark = pal.dark ? pal.ground : pal.ink;
      const ringW = 0.034 * H;
      const porthole = shape === "porthole";
      const Rs = porthole ? stage.R - ringW : Math.min(0.62 * stage.W, 1.5 * h);
      const bend = bender(k, Rs);
      // the pole well behind the ring's top (the view centres near 30°N), the axis leaning 20° to the right
      const tilt = -38 * RAD;
      const lean = -20 * RAD;
      const lon0 = 20 + k.idle(0.02, 0.5, -0.25) / Rs / RAD;
      const ct = Math.cos(tilt), st = Math.sin(tilt), cl = Math.cos(lean), sl = Math.sin(lean);
      const project = (lon, lat) => {
        const p = lat * RAD, l = (lon - lon0) * RAD;
        const X = Math.cos(p) * Math.sin(l), Y = Math.sin(p), Z = Math.cos(p) * Math.cos(l);
        let Yt = Y * ct - Z * st;
        const Zt = Y * st + Z * ct;
        let Xr = X * cl - Yt * sl, Yr = X * sl + Yt * cl;
        if (Zt < 0) { const n = Math.hypot(Xr, Yr) || 1; Xr /= n; Yr /= n; }
        const s = 1 - ringW / Rs / 2; // keep the globe just inside the ring
        const [x, y] = bend(Xr * s, Yr * s);
        return { x, y: y + ringW * 0.5, vis: Zt >= 0 };
      };
      const lands = RINGS.map((ring) => {
        const pts = ring.map(([lo, la]) => project(lo, la));
        if (!pts.some((p) => p.vis)) return "";
        return smooth(pts.map((p) => [p.x, p.y]), true);
      }).filter(Boolean);
      const lines = [];
      const run = (pts) => {
        let cur = [];
        for (const p of pts) {
          if (p.vis) cur.push(`${r1(p.x)} ${r1(p.y)}`);
          else if (cur.length) { if (cur.length > 1) lines.push(`M${cur.join("L")}`); cur = []; }
        }
        if (cur.length > 1) lines.push(`M${cur.join("L")}`);
      };
      for (let la = -60; la <= 80; la += 20) run(Array.from({ length: 181 }, (_, i) => project(-180 + i * 2, la)));
      for (let lo = -180; lo < 180; lo += 30) run(Array.from({ length: 81 }, (_, i) => project(lo, -80 + i * 2)));
      const pole = project(lon0, 90);
      // the ring's marks: every few degrees, longer every fifth
      const n = porthole ? 120 : Math.round(box.w / (0.022 * H));
      const ticks = [];
      for (let i = 0; i <= n; i++) {
        const s = i / n, long = i % 5 === 0;
        const a = rimAt(k, s, 0.004 * H), b = rimAt(k, s, (long ? 0.6 : 0.35) * ringW);
        ticks.push(`M${r1(a[0])} ${r1(a[1])}L${r1(b[0])} ${r1(b[1])}`);
      }
      // the hub on the ring where the axis comes through, and a short stub of the axis inside it
      const hs = porthole ? 0.5 + Math.atan2(pole.x - stage.cx, stage.cy - pole.y) / (2 * Math.PI) : (pole.x - box.x) / box.w;
      const hub = rimAt(k, porthole ? hs - 0.5 : hs, 0.5 * ringW);
      const stub = rimAt(k, porthole ? hs - 0.5 : hs, 2.4 * ringW);
      const sw = r1(2.6 * k.px);
      const axisW = r1(0.012 * H);
      return k.defs + k.base(ocean) +
        `<path d="${lines.join("")}" fill="none" stroke="${grid}" stroke-width="${sw}" stroke-linecap="round"/>` +
        k.layer(lands.join(""), land) +
        k.group(`<path d="M${r1(stub[0])} ${r1(stub[1])}L${r1(hub[0])} ${r1(hub[1])}" stroke="${mark}" stroke-width="${axisW}" stroke-linecap="round"/>`) +
        `<path d="${k.ring(0, ringW, k.wobble(), k.wobble())}" fill="${brass}" fill-rule="evenodd" ${k.cut}/>` +
        `<path d="${ticks.join("")}" stroke="${mark}" stroke-width="${r1(2.2 * k.px)}" fill="none"/>` +
        k.group(`<circle cx="${r1(hub[0])}" cy="${r1(hub[1])}" r="${r1(0.85 * ringW)}" fill="${brass}"/>` +
          `<circle cx="${r1(hub[0])}" cy="${r1(hub[1])}" r="${r1(0.32 * ringW)}" fill="${mark}"/>`);
    },
  });

  // A magnifying glass: its rim is the line, a flat glint inside the rim, and under the glass a
  // fingerprint, magnified until each ridge is a cut strip.
  add({
    id: "magnifier",
    group: "learning",
    tags: ["magnifier", "search", "research", "detail", "investigate", "clue", "discover", "science"],
    mood: "calm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "magnifier");
      const { pal, rand, box, shape, stage, H, cx, cy, R } = k;
      const porthole = shape === "porthole";
      const glass = pal.shade;
      const ridge = pal.mid;
      const rimFill = pal.dark ? pal.mid : pal.ink;
      const glint = pal.dark ? pal.ink : pal.ground;
      const rimW = 0.04 * H;
      // the fingerprint's core, its ridge spacing and its reach
      const F = porthole ? [cx + 0.12 * R, cy + 0.12 * R] : [cx + (rand() - 0.5) * 0.15 * box.w, box.y + 0.72 * box.h];
      const g = (porthole ? 0.09 * R : 0.075 * Math.min(box.h, 0.8 * box.w)) * (0.95 + 0.1 * rand());
      const reach = Math.max(...[[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]].map(([x, y]) => Math.hypot(x - F[0], y - F[1])));
      const n = Math.min(60, Math.ceil(reach / g) + 1);
      const drift = k.idle(0.006, 0.5);
      const paths = [];
      for (let i = 1; i <= n; i++) {
        // inner ridges close into loops; outer ones open at the lower left, like a print's delta
        const r = i * g, open = i > 3;
        const a0 = open ? -230 : -180, a1 = open ? 40 : 180;
        const w = k.wobble(0.18 * g);
        const pts = [];
        const steps = Math.max(24, Math.round(r / (0.25 * g)));
        for (let j = 0; j <= steps; j++) {
          const a = (a0 + ((a1 - a0) * j) / steps) * RAD;
          const rr = r + w(j / steps);
          pts.push([F[0] + drift + rr * Math.cos(a) * 0.92, F[1] + rr * Math.sin(a) * 1.12]);
        }
        const dash = Array.from({ length: 6 }, () => r1((2 + 6 * rand()) * g)).join(" ") + " " + r1(0.5 * g);
        paths.push(`<path d="${open ? smooth(pts) : smooth(pts.slice(0, -1), true)}"${open && i % 2 ? ` stroke-dasharray="${dash} ${r1(0.4 * g)}"` : ""}/>`);
      }
      const out = [k.defs, k.base(glass)];
      out.push(k.group(paths.join(""), `fill="none" stroke="${ridge}" stroke-width="${r1(0.42 * g)}" stroke-linecap="round"`));
      // the glint: two flat slivers inside the rim, upper left
      const sA = porthole ? [0.83, 0.93] : [0.14, 0.34], sB = porthole ? [0.94, 0.97] : [0.36, 0.41];
      const gd = rimW + 0.03 * H;
      out.push(k.group(`<path d="${sliver(k, sA[0], sA[1], gd, 0.035 * H)}"/><path d="${sliver(k, sB[0], sB[1], gd, 0.022 * H)}"/>`, `fill="${glint}"`));
      // the rim and a thin bezel inside it
      out.push(`<path d="${k.ring(0, rimW, k.wobble(), k.wobble())}" fill="${rimFill}" fill-rule="evenodd" ${k.cut}/>`);
      out.push(`<path d="${k.ring(rimW + 0.006 * H, rimW + 0.014 * H, k.wobble(), k.wobble())}" fill="${pal.accent}" fill-rule="evenodd" ${k.cut}/>`);
      return out.join("");
    },
  });

  // A protractor: its curved edge is the line. A pale plate with ticks every 2° along the edge (longer
  // every 10°), a dot every 10°, the window cut out round the centre and the baseline with
  // its centre mark where the frame reaches them. In a porthole it is a full 360° protractor.
  add({
    id: "protractor",
    group: "learning",
    tags: ["protractor", "math", "geometry", "angle", "measure", "school", "classroom", "homework"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "protractor");
      const { pal, box, shape, stage, H, px } = k;
      const porthole = shape === "porthole";
      const plate = pal.dark ? pal.mid : pal.shade;
      const desk = pal.ground; // the paper shows through the window and under the baseline
      const markC = pal.ink;
      const Rs = porthole ? stage.R : Math.min(1.3 * box.h, 0.48 * box.w);
      const C = bender(k, Rs)(0, 0);
      const rIn = (porthole ? 0.42 : 0.5) * Rs;
      const drift = k.idle(0.004, 0.5); // the plate slides a hair on the desk
      const out = [k.defs, k.base(desk)];
      // the plate, its window cut out
      let platePath, window;
      if (porthole) {
        platePath = `M${r1(C[0] - Rs - 20)} ${r1(C[1])}A${r1(Rs + 20)} ${r1(Rs + 20)} 0 1 1 ${r1(C[0] + Rs + 20)} ${r1(C[1])}A${r1(Rs + 20)} ${r1(Rs + 20)} 0 1 1 ${r1(C[0] - Rs - 20)} ${r1(C[1])}Z`;
        window = `M${r1(C[0] - rIn)} ${r1(C[1])}A${r1(rIn)} ${r1(rIn)} 0 1 0 ${r1(C[0] + rIn)} ${r1(C[1])}A${r1(rIn)} ${r1(rIn)} 0 1 0 ${r1(C[0] - rIn)} ${r1(C[1])}Z`;
      } else {
        const yb = C[1] + 0.1 * Rs;
        platePath = `M${r1(box.x - 20)} ${r1(box.y - 20)}H${r1(box.x + box.w + 20)}V${r1(yb)}H${r1(box.x - 20)}Z`;
        window = `M${r1(C[0] - rIn)} ${r1(C[1])}A${r1(rIn)} ${r1(rIn)} 0 0 1 ${r1(C[0] + rIn)} ${r1(C[1])}Z`;
      }
      out.push(`<g transform="translate(${r1(drift)} 0)">`);
      out.push(`<path d="${platePath}${window}" fill="${plate}" fill-rule="evenodd" ${k.cut}/>`);
      // the scale: ticks radial to the centre, standing on the line wherever each ray meets it
      const toLine = (sx, cy_) => {
        if (shape === "horizon") return cy_ > 0.05 ? (C[1] - stage.crestY) / cy_ : null;
        const ox = C[0] - stage.cx, oy = C[1] - stage.cy, dx = sx, dy = -cy_;
        const bq = ox * dx + oy * dy, cq = ox * ox + oy * oy - stage.R * stage.R;
        return -bq + Math.sqrt(Math.max(0, bq * bq - cq));
      };
      const span = porthole ? 360 : 180;
      const ticks = [], dots = [];
      for (let i = 0; i < span + (porthole ? 0 : 1); i += 2) {
        const a = (porthole ? i : i - 90) * RAD; // 0 at the top
        const sx = Math.sin(a), cy_ = Math.cos(a);
        const T = toLine(sx, cy_);
        if (T == null) continue;
        const len = (i % 10 === 0 ? 0.1 : 0.045) * Rs;
        const t0 = T - 0.012 * Rs, t1 = t0 - len;
        const p = [C[0] + t0 * sx, C[1] - t0 * cy_], q = [C[0] + t1 * sx, C[1] - t1 * cy_];
        if (!k.inside(p[0], p[1], 0) || !k.inside(q[0], q[1], 0)) continue;
        ticks.push(`M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}`);
        if (i % 10 === 0) {
          const td = T - 0.2 * Rs, d = [C[0] + td * sx, C[1] - td * cy_];
          if (td > rIn * 1.15 && k.inside(d[0], d[1], 4)) dots.push(`<circle cx="${r1(d[0])}" cy="${r1(d[1])}" r="${r1(0.009 * Rs + 1.5 * px)}"/>`);
        }
      }
      // an inner scale round the window: a tick every 10°
      for (let i = 0; i <= span; i += 10) {
        if (!porthole && (i === 0 || i === span)) continue;
        const a = (porthole ? i : i - 90) * RAD, sx = Math.sin(a), cy_ = Math.cos(a);
        const r0 = rIn / Rs + 0.01, r1_ = r0 + 0.05;
        const p = [C[0] + r0 * Rs * sx, C[1] - r0 * Rs * cy_], q = [C[0] + r1_ * Rs * sx, C[1] - r1_ * Rs * cy_];
        if (k.inside(q[0], q[1], 0)) ticks.push(`M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}`);
      }
      const sw = r1(Math.max(1.6 * px, 0.0045 * Rs));
      out.push(`<path d="${ticks.join("")}" stroke="${markC}" stroke-width="${sw}" fill="none"/>`);
      out.push(`<g fill="${markC}">${dots.join("")}</g>`);
      // the baseline and centre mark (crosshair in a porthole)
      const cross = porthole
        ? `M${r1(C[0] - rIn)} ${r1(C[1])}H${r1(C[0] + rIn)}M${r1(C[0])} ${r1(C[1] - rIn)}V${r1(C[1] + rIn)}`
        : `M${r1(box.x - 20)} ${r1(C[1] + 0.035 * Rs)}H${r1(box.x + box.w + 20)}M${r1(C[0])} ${r1(C[1] - 0.06 * Rs)}V${r1(C[1] + 0.035 * Rs)}`;
      out.push(`<path d="${cross}" stroke="${markC}" stroke-width="${sw}" fill="none"/>`);
      out.push(`<circle cx="${r1(C[0])}" cy="${r1(C[1])}" r="${r1(0.018 * Rs)}" fill="none" stroke="${pal.accent}" stroke-width="${r1(1.6 * sw)}"/>`);
      out.push("</g>");
      return out.join("");
    },
  });

  // A wall clock: its case rim is the line; hour bars and minute marks round a face that is bent
  // onto the line, two hands at ten past ten and a second hand that ticks.
  add({
    id: "clock",
    group: "learning",
    tags: ["clock", "time", "deadline", "schedule", "school", "hour", "punctual", "countdown"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "clock");
      const { pal, box, shape, stage, H } = k;
      const porthole = shape === "porthole";
      const face = pal.dark ? pal.ink : pal.shade;
      const rimFill = pal.dark ? pal.accent : pal.ink;
      const markC = pal.dark ? pal.ground : pal.ink;
      const rimW = 0.032 * H;
      const Rs = porthole ? stage.R : Math.min(0.85 * box.h, 0.46 * box.w);
      const bend = bender(k, Rs, porthole ? 1 : 0.3);
      const inset = (rimW + 0.026 * H) / Rs;
      const out = [k.defs, k.base(face)];
      // marks: unit-circle positions, bent onto the line
      const marks = [];
      for (let i = 0; i < 60; i++) {
        const a = i * 6 * RAD, hour = i % 5 === 0;
        const r0 = 1 - inset, r1_ = r0 - (hour ? 0.13 : 0.035);
        const wv = (hour ? 0.022 : 0.007);
        if (Math.abs(Math.sin(a)) * r0 > 0.985) continue;
        const sx = Math.sin(a), cy_ = Math.cos(a), px = -cy_, py = sx; // radial direction and its normal
        const q = [[r0 * sx + wv * px, r0 * cy_ + wv * py], [r0 * sx - wv * px, r0 * cy_ - wv * py], [r1_ * sx - wv * px, r1_ * cy_ - wv * py], [r1_ * sx + wv * px, r1_ * cy_ + wv * py]].map(([X, Y]) => bend(X, Y));
        if (!q.some(([x, y]) => k.inside(x, y, 0))) continue;
        marks.push(`<path d="${poly(q)}"/>`);
      }
      out.push(k.group(marks.join(""), `fill="${markC}"`));
      // hands: tapered blades in unit coordinates, then bent
      const hand = (deg, len, w, tail) => {
        const a = deg * RAD, sx = Math.sin(a), cyy = Math.cos(a), px = -cyy, py = sx;
        const pts = [[-tail * sx + w * px, -tail * cyy + w * py], [len * 0.92 * sx + 0.45 * w * px, len * 0.92 * cyy + 0.45 * w * py], [len * sx, len * cyy], [len * 0.92 * sx - 0.45 * w * px, len * 0.92 * cyy - 0.45 * w * py], [-tail * sx - w * px, -tail * cyy - w * py]];
        return poly(pts.map(([X, Y]) => bend(X, Y)));
      };
      out.push(k.group(`<path d="${hand(-55, 0.5, 0.04, 0.08)}"/><path d="${hand(50, 0.78, 0.028, 0.1)}"/>`, `fill="${markC}"`));
      // the second hand ticks: whole steps, the sweep kept inside the idle budget
      const step = 1.2;
      const sec = 168 + Math.round((k.idle(0.02, 0.5, -0.25) / (0.85 * Rs)) / RAD / step) * step;
      const C = bend(0, 0);
      out.push(k.group(`<path d="${hand(sec, 0.86, 0.008, 0.2)}"/><circle cx="${r1(C[0])}" cy="${r1(C[1])}" r="${r1(0.035 * Rs)}"/>`, `fill="${pal.accent}"`));
      out.push(`<circle cx="${r1(C[0])}" cy="${r1(C[1])}" r="${r1(0.014 * Rs)}" fill="${markC}"/>`);
      // the case rim and a thin bezel
      out.push(`<path d="${k.ring(0, rimW, k.wobble(), k.wobble())}" fill="${rimFill}" fill-rule="evenodd" ${k.cut}/>`);
      out.push(`<path d="${k.ring(rimW + 0.005 * H, rimW + 0.011 * H, k.wobble(), k.wobble())}" fill="${pal.mid}" fill-rule="evenodd" ${k.cut}/>`);
      return out.join("");
    },
  });

  // A ringed planet model: its limb is the line, one flat body with two faint cut belts (same fill,
  // only their shadow edges show), and a thin tilted ring crossing in front of it low down, a
  // narrow shadow gap above it.
  add({
    id: "planet",
    group: "learning",
    tags: ["planet", "space", "astronomy", "science", "saturn", "universe", "solar system", "cosmos"],
    mood: "bold",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "planet");
      const { pal, box, shape, H, cx, cy, R } = k;
      const porthole = shape === "porthole";
      const tall = k.H > k.W; // a portrait frame: a steeper ring
      const h = porthole ? 2 * R : box.h;
      const body = pal.dark ? pal.mid : pal.shade;
      const gapC = pal.dark ? pal.ground : pal.mid;
      const ringA = pal.accent, ringB = pal.dark ? pal.ink : pal.ground;
      const out = [k.defs, k.base(body)];
      // two faint belts: the body's own fill, cut and laid on, so only a soft edge shows
      const shift = k.idle(0.008, 0.5) / box.w;
      [[0.2, 0.08], [0.34, 0.05]].forEach(([d, th]) => {
        const r = k.roll(0.004 * h), w = k.wobble();
        out.push(k.layer(k.ribbon(d * h, (d + th) * h, (u) => r(u + shift) + w(u), (u) => r(u + shift) - w(u)), body));
      });
      // the ring's near half: a very flat ellipse, tilted, low in the region
      const E = porthole ? { x: cx, y: cy + 0.3 * R, rx: 1.6 * R, ry: 0.16 * R, rot: -20 }
        : tall ? { x: cx, y: box.y + 0.6 * box.h, rx: 0.85 * box.w, ry: 0.07 * box.w, rot: -22 }
        : { x: cx, y: box.y + 0.62 * box.h, rx: 0.8 * box.w, ry: 0.05 * box.w, rot: -5 };
      const rot = E.rot * RAD, c = Math.cos(rot), s = Math.sin(rot);
      const at = (p, off) => {
        const x = E.rx * Math.cos(p), y = E.ry * Math.sin(p) + off;
        const X = E.x + x * c - y * s;
        return [X, E.y + x * s + y * c];
      };
      // a strip of the ring from off0 to off1 (px, negative is up)
      const band = (off0, off1) => {
        const a = [], b = [];
        for (let i = 0; i <= 72; i++) { const p = Math.PI * (i / 72); a.push(at(p, off0)); b.push(at(p, off1)); }
        b.reverse();
        return `${smooth(a)}L${r1(b[0][0])} ${r1(b[0][1])}${smooth(b).replace(/^M[^C]*/, "")}Z`;
      };
      const tA = 0.03 * H, gap = 0.006 * H, tB = 0.018 * H, sh = 0.012 * H;
      out.push(`<path d="${band(-tA - sh, -tA)}" fill="${gapC}"/>`);
      out.push(k.layer(band(-tA, 0), ringA));
      out.push(k.layer(band(gap, gap + tB), ringB));
      return out.join("");
    },
  });
})();
