// City and travel motifs, cut paper: globe, dome, bridge, wheel, stadium, roofline. A surface seen at its rim: the first layer fills the region
// and its top edge is the stage's line (see index.js).
(() => {
  const { add, kit, r1, smooth } = window.MOTIFS;
  const RAD = Math.PI / 180;

  // Coarse coastlines, [lon, lat] in degrees: cut-paper shapes, not a map.
  const LANDS = [
    // North America
    [[-168, 66], [-156, 71], [-128, 70], [-95, 72], [-80, 73], [-62, 60], [-55, 52], [-66, 45], [-76, 35], [-81, 25], [-97, 26], [-97, 19], [-87, 15], [-79, 8], [-92, 15], [-105, 20], [-112, 30], [-117, 32], [-124, 40], [-124, 48], [-135, 58], [-150, 60], [-165, 60]],
    // South America
    [[-79, 8], [-72, 12], [-60, 8], [-50, 0], [-35, -7], [-40, -22], [-48, -28], [-58, -38], [-65, -55], [-72, -50], [-74, -40], [-71, -18], [-81, -5]],
    // Greenland
    [[-45, 60], [-20, 70], [-20, 82], [-60, 82], [-72, 78], [-55, 68]],
    // Europe, Asia and Africa, one sheet (the Mediterranean cut in from Gibraltar)
    [[-9, 43], [-2, 49], [5, 53], [8, 57], [5, 62], [15, 69], [30, 71], [45, 68], [60, 70], [80, 73], [100, 77], [120, 73], [140, 72], [170, 70], [180, 66], [163, 60], [155, 58], [142, 52], [140, 40], [128, 35], [121, 30], [110, 20], [105, 10], [100, 13], [98, 8], [92, 22], [80, 15], [77, 8], [72, 20], [65, 25], [57, 25], [50, 30], [48, 29], [55, 22], [44, 12], [51, 11], [40, -3], [40, -15], [35, -25], [20, -35], [15, -27], [12, -5], [8, 4], [-8, 5], [-17, 14], [-17, 21], [-10, 30], [-6, 35.6], [10, 37], [20, 32], [32, 31], [35, 34], [36, 37], [28, 37], [22, 40], [18, 40], [12, 44], [8, 44], [3, 42], [-5, 36.4], [-9, 37]],
    // Australia
    [[114, -22], [122, -18], [130, -12], [137, -12], [142, -11], [146, -19], [153, -25], [150, -37], [140, -38], [135, -35], [129, -32], [115, -35], [113, -26]],
  ];
  const FACES = [15, -75, 105]; // longitudes the globe can face (seeded)

  // Densify a ring so long edges bend with the sphere.
  function dense(ring, step = 2) {
    const out = [];
    ring.forEach((a, i) => {
      const b = ring[(i + 1) % ring.length];
      const n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / step));
      for (let j = 0; j < n; j++) out.push([a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n]);
    });
    return out;
  }
  const RINGS = LANDS.map((r) => dense(r));

  // The globe's limb is the line: continents and a graticule on a curved ocean.
  add({
    id: "globe",
    group: "city",
    tags: ["globe", "world", "travel", "earth", "international", "map", "fallback"],
    mood: "calm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "globe");
      const { pal, rand, box, stage, shape } = k;
      const ocean = pal.shade;
      const land = pal.accent;
      const grid = pal.dark ? pal.mid : pal.ground;
      // Porthole: the true sphere. Arc and horizon: a globe of radius Rs whose limb is bent onto the
      // line (each point keeps its depth under the limb), so the whole near side fits the region.
      const Rs = shape === "porthole" ? stage.R : Math.min(0.6 * stage.W, 1.5 * box.h);
      // Tilt so that the middle of the region sits near 20°N (30°N under a line, so coasts show).
      const midY = shape === "porthole" ? 0 : 1 - (0.5 * box.h) / Rs;
      const tilt = (shape === "porthole" ? 20 : 30) * RAD - Math.asin(Math.max(-1, Math.min(1, midY)));
      const lon0 = FACES[Math.floor(rand() * FACES.length)] + k.idle(0.02, 0.5, -0.25) / Rs / RAD;
      const ct = Math.cos(tilt), st = Math.sin(tilt);
      const edge = (x) => stage.edgeAt(x) ?? stage.crestY;
      // [lon, lat] → screen point; points behind the limb fall onto it.
      function project(lon, lat) {
        const p = lat * RAD, l = (lon - lon0) * RAD;
        const X = Math.cos(p) * Math.sin(l), Y = Math.sin(p), Z = Math.cos(p) * Math.cos(l);
        let Yt = Y * ct - Z * st;
        const Zt = Y * st + Z * ct;
        let x = X;
        if (Zt < 0) { const n = Math.hypot(x, Yt) || 1; x /= n; Yt /= n; }
        if (shape === "porthole") return { x: stage.cx + Rs * x, y: stage.cy - Rs * Yt, vis: Zt >= 0 };
        const sx = stage.cx + Rs * x;
        return { x: sx, y: edge(sx) + Rs * (Math.sqrt(Math.max(0, 1 - x * x)) - Yt), vis: Zt >= 0 };
      }
      const lands = RINGS.map((ring) => {
        const pts = ring.map(([lo, la]) => project(lo, la));
        if (!pts.some((p) => p.vis)) return "";
        return smooth(pts.map((p) => [p.x, p.y]), true);
      }).filter(Boolean);
      // graticule: parallels every 20°, meridians every 30°; visible runs only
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
      const sw = r1(3 * k.px);
      return k.defs + k.base(ocean) +
        `<path d="${lines.join("")}" fill="none" stroke="${grid}" stroke-width="${sw}" stroke-linecap="round"/>` +
        k.layer(lands.join(""), land);
    },
  });

  // ── Shared helpers for the city motifs ────────────────────────────────────────────────────────

  // Lay upright drawings along the line: P(x, d) is d px straight down from the line at column x,
  // so walls stay vertical while tops and waterlines follow the curve. Arc: the stage circle.
  // Horizon: flat. Porthole: the kit's gentle dome (radius 1.6 R) under the circle's top.
  function bender(k) {
    const { stage, shape, box } = k;
    const Rd = 1.6 * (stage.R || 0);
    const top = shape === "horizon" ? () => stage.crestY
      : shape === "porthole" ? (x) => stage.crestY + Rd - Math.sqrt(Math.max(0, Rd * Rd - (x - stage.cx) ** 2))
      : (x) => stage.edgeAt(x) ?? stage.crestY;
    return { P: (x, d) => [x, top(x) + d], span: [box.x - 0.03 * k.W, box.x + box.w + 0.03 * k.W] };
  }

  // A closed polygon given in (x, d), edges cut into short steps so they bend with the line.
  function bent(P, pts, step = 10) {
    const out = [];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / step));
      for (let j = 0; j < n; j++) out.push(P(a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n));
    });
    return `M${out.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}Z`;
  }

  // The dome's shell is the line: ribs running up to a crown just under the crest, a drum with a
  // ring of arched windows near the base, a cornice and the building below.
  add({
    id: "dome",
    group: "city",
    tags: ["dome", "cathedral", "architecture", "landmark", "city", "history", "travel", "culture"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "dome");
      const { pal, box, stage, shape } = k;
      const shell = pal.accent;
      const rib = pal.dark ? pal.shade : pal.mid;
      const drum = pal.dark ? pal.mid : pal.shade;
      const pane = pal.dark ? pal.ground : pal.ink;
      const below = pal.dark ? pal.shade : pal.mid;
      const e = 14 * RAD, ce = Math.cos(e), se = Math.sin(e);
      // Porthole: a true sphere. Arc and horizon: the limb bent onto the line, the dome's base
      // bowing down to about 0.55 of the region under the crest.
      const A = shape === "porthole" ? stage.R : Math.max(0.62 * box.w, 0.9 * box.h);
      const D = shape === "porthole" ? stage.R : (0.5 * box.h) / (1 + se);
      const edge = (x) => stage.edgeAt(x) ?? stage.crestY;
      const map = (X, Y, Z) => {
        const sx = stage.cx + A * X, Yt = Y * ce - Z * se;
        return shape === "porthole" ? [sx, stage.cy - D * Yt] : [sx, edge(sx) + D * (Math.sqrt(Math.max(0, 1 - X * X)) - Yt)];
      };
      const path = (pts, close) => `M${pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}${close ? "Z" : ""}`;
      // a band of the cylinder of radius rc between heights y0 and y1 (sphere units, Y down < 0)
      const band = (rc, y0, y1) => {
        const top = [], bot = [];
        for (let i = 0; i <= 90; i++) { const l = -Math.PI / 2 + (i / 90) * Math.PI; top.push(map(rc * Math.sin(l), y0, rc * Math.cos(l))); bot.push(map(rc * Math.sin(l), y1, rc * Math.cos(l))); }
        return path([...top, ...bot.reverse()], true);
      };
      const deep = -3; // far below the frame
      // the shell's base: the equator's front half, closed down the sides
      const out = [k.defs, k.base(shell)];
      // ribs: meridians from the base up to the crown
      const n = 16, turn = k.idle(0.003, 0.5) / A;
      const ribs = [];
      for (let i = 0; i < n; i++) {
        const l = ((i + 0.5) / n) * Math.PI * 2 - Math.PI + turn;
        if (Math.cos(l) < 0.05) continue;
        const pts = [];
        for (let j = 0; j <= 40; j++) { const p = (j / 40) * 86 * RAD; pts.push(map(Math.cos(p) * Math.sin(l), Math.sin(p), Math.cos(p) * Math.cos(l))); }
        ribs.push(path(pts));
      }
      const sw = r1(Math.max(2, 0.012 * Math.min(box.h, 2 * D)));
      out.push(k.group(`<path d="${ribs.join("")}" fill="none" stroke="${rib}" stroke-width="${sw}" stroke-linecap="round"/>`));
      // drum, cornice, then the building
      out.push(k.layer(band(1, 0, deep), drum));
      out.push(k.layer(band(1.04, -0.02, -0.06), rib));
      out.push(k.layer(band(1.08, -0.34, deep), below));
      out.push(k.layer(band(1.12, -0.34, -0.38), shell));
      // arched windows round the drum, between the ribs
      const wins = [];
      for (let i = 0; i < n; i++) {
        const l0 = (i / n) * Math.PI * 2 - Math.PI;
        if (Math.cos(l0) < 0.2) continue;
        const w = 0.07, yb = -0.29, yt = -0.15;
        const pts = [[l0 + w, yb], [l0 + w, yt]];
        for (let j = 1; j < 12; j++) { const th = (j / 12) * Math.PI; pts.push([l0 + w * Math.cos(th), yt + 0.9 * w * Math.sin(th)]); }
        pts.push([l0 - w, yt], [l0 - w, yb]);
        wins.push(path(pts.map(([l, y]) => map(Math.sin(l), y, Math.cos(l))), true));
      }
      out.push(k.group(`<path d="${wins.join("")}"/>`, `fill="${pane}"`));
      return out.join("");
    },
  });

  // An arched bridge: its parapet is the line, a string course under it, stone arches cut through
  // to the paper behind, the river below with the arches' broken reflections.
  add({
    id: "bridge",
    group: "city",
    tags: ["bridge", "river", "city", "travel", "connection", "crossing", "stone", "architecture"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "bridge");
      const { pal, box, rand, stage, shape } = k;
      const stone = pal.dark ? pal.mid : pal.shade;
      const trim = pal.dark ? pal.shade : pal.mid;
      const water = pal.dark ? pal.shade : pal.mid;
      const ripple = pal.dark ? pal.mid : pal.shade;
      const sky = pal.ground;
      const { P, span } = bender(k);
      const h = box.h;
      const s = shape === "porthole" ? 0.55 * h : Math.min(h, 0.75 * box.w);
      const dW = (shape === "porthole" ? 0.6 : 0.7) * h; // the waterline
      const step = 6 * k.px;
      const out = [k.defs, k.base(stone)];
      // string course and parapet coping
      out.push(k.layer(bent(P, [[span[0], 0.07 * s], [span[1], 0.07 * s], [span[1], 0.095 * s], [span[0], 0.095 * s]], step), trim));
      // arches: the middle one largest, the others smaller towards the banks
      const r0 = 0.36 * s, pier = 0.16 * s;
      const arches = [{ x: stage.cx, r: r0 }];
      for (const dir of [-1, 1]) {
        let x = stage.cx + dir * r0, r = r0;
        for (let i = 0; i < 6; i++) {
          r *= 0.82;
          x += dir * (pier + r);
          if (Math.abs(x - stage.cx) - r > span[1] - stage.cx) break;
          arches.push({ x, r });
          x += dir * r;
        }
      }
      const arch = (a, grow) => {
        const pts = [[a.x + a.r + grow, dW + 2]];
        for (let j = 0; j <= 36; j++) { const th = (j / 36) * Math.PI; pts.push([a.x + (a.r + grow) * Math.cos(th), dW - (a.r + grow) * 0.92 * Math.sin(th)]); }
        pts.push([a.x - a.r - grow, dW + 2]);
        return bent(P, pts, step);
      };
      out.push(k.group(arches.map((a) => `<path d="${arch(a, 0.07 * s)}"/>`).join(""), `fill="${trim}"`));
      out.push(`<path d="${arches.map((a) => arch(a, 0)).join("")}" fill="${sky}"/>`);
      // the river, cut level with the springing of the arches
      const w = k.wobble();
      out.push(k.layer(bent(P, [[span[0], dW + w(0)], [span[1], dW + w(1)], [span[1], 2 * h], [span[0], 2 * h]], step), water));
      // reflections: each arch mirrored in three broken strips, drifting
      const drift = k.idle(0.006, 0.5);
      const refl = [];
      for (const a of arches) {
        [[0.06, 0.2, 0.85], [0.3, 0.44, 0.7], [0.55, 0.66, 0.5]].forEach(([t0, t1, wid], j) => {
          const off = (j % 2 ? -1 : 1) * drift + (rand() - 0.5) * 0.04 * a.r;
          const y0 = dW + t0 * a.r * 0.92, y1 = dW + t1 * a.r * 0.92;
          const half0 = a.r * Math.sqrt(Math.max(0, 1 - t0 * t0)) * wid, half1 = a.r * Math.sqrt(Math.max(0, 1 - t1 * t1)) * wid;
          refl.push(`<path d="${bent(P, [[a.x - half0 + off, y0], [a.x + half0 + off, y0], [a.x + half1 + off, y1], [a.x - half1 + off, y1]], step)}"/>`);
        });
      }
      out.push(k.group(refl.join(""), `fill="${ripple}"`));
      return out.join("");
    },
  });

  // A ferris wheel's rim is the line: a trussed double rim, spokes running to the hub, cabins
  // hanging from the inner rim and turning slowly. Porthole: the whole wheel on its A-frame.
  add({
    id: "wheel",
    group: "city",
    tags: ["ferris wheel", "fair", "fun", "city", "holiday", "travel", "summer", "festival"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "wheel");
      const { pal, box, stage, shape } = k;
      const sky = pal.shade;
      const steel = pal.ink;
      const cabin = pal.accent;
      const glass = pal.dark ? pal.shade : pal.ground;
      const port = shape === "porthole";
      // the wheel's circle: the stage circle, or (horizon) a vast one whose top sits on the line
      const Rw = shape === "horizon" ? 3 * stage.W : stage.R;
      const hx = stage.cx, hy = stage.crestY + Rw;
      const s = port ? 0.9 * box.h : Math.min(box.h, 0.8 * box.w);
      const at = (a, d) => [hx + (Rw - d) * Math.sin(a), hy - (Rw - d) * Math.cos(a)];
      const circ = (d) => {
        const pts = [];
        const a0 = port ? Math.PI : Math.asin(Math.min(1, (0.5 * box.w + 0.05 * k.W) / Rw)) + 0.02;
        const m = port ? 120 : 160;
        for (let i = 0; i <= m; i++) pts.push(at(-a0 + (i / m) * 2 * a0, d));
        return pts;
      };
      const P = (pts) => pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L");
      const o0 = 0, o1 = 0.03 * s, i0 = 0.12 * s, i1 = 0.145 * s;
      const ring = (d0, d1) => (port ? `M${P(circ(d0))}ZM${P(circ(d1))}Z` : `M${P(circ(d0))}L${P(circ(d1).reverse())}Z`);
      const lw = r1(Math.max(2, 0.008 * s));
      const out = [k.defs, k.base(sky)];
      // rotation: the wheel turns a little over the shot (arc length ≤ 2% of H)
      const rot = k.idle(0.015, 0.5, -0.25) / Rw;
      const pitch = (0.34 * s) / Rw; // angle between cabins
      const nA = port ? Math.round((2 * Math.PI) / pitch) : 0;
      const step = port ? (2 * Math.PI) / nA : pitch;
      const halfA = port ? Math.PI : Math.asin(Math.min(1, (0.5 * box.w + 0.1 * s) / Rw));
      const angles = [];
      for (let a = -Math.floor(halfA / step) * step; a <= halfA + 1e-9; a += step) angles.push(a + rot);
      // spokes: to the hub, between cabins; the truss zig-zags between the rims
      const lines = [];
      const sub = step / 2;
      for (let a = angles[0] - step; a <= angles[angles.length - 1] + step; a += sub) {
        const p = at(a + sub / 2, i1), q = port ? [hx, hy] : at(a + sub / 2, 0.9 * box.h + 2 * s);
        lines.push(`M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}`);
        const t0 = at(a, o1), t1 = at(a + sub / 2, i0), t2 = at(a + sub, o1);
        lines.push(`M${r1(t0[0])} ${r1(t0[1])}L${r1(t1[0])} ${r1(t1[1])}L${r1(t2[0])} ${r1(t2[1])}`);
      }
      if (port) {
        // the A-frame from the hub to the ground
        for (const sgn of [-1, 1]) { const f = at(Math.PI + sgn * 0.42, -0.2 * s); lines.push(`M${r1(hx)} ${r1(hy)}L${r1(f[0])} ${r1(f[1])}`); }
      }
      out.push(k.group(`<path d="${lines.join("")}" fill="none" stroke="${steel}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"/>`));
      out.push(`<path d="${ring(o0 - 0.05 * s, o1)}${ring(i0, i1)}" fill="${steel}" fill-rule="evenodd" ${k.cut}/>`);
      if (port) out.push(k.layer(k.blob(hx, hy, 0.06 * s, 0.06 * s, { lobes: 3, irregular: 0.04 }), steel));
      // cabins hang straight down from pivots on the inner rim
      const cw = 0.15 * s, ch = 0.17 * s, rod = 0.03 * s;
      const cabs = [], panes = [];
      for (const a of angles) {
        const [x, y] = at(a, i1);
        const top = y + rod, bot = top + ch;
        if (port && k.depthOf(x, bot) < 0.04 * s) continue;
        const r = 0.28 * cw;
        cabs.push(`<path d="M${r1(x - 0.12 * lw)} ${r1(y)}h${r1(0.24 * lw + 2)}v${r1(rod + 2)}h${r1(-0.24 * lw - 2)}Z"/>` +
          `<path d="M${r1(x - cw / 2)} ${r1(top + r)}Q${r1(x - cw / 2)} ${r1(top)} ${r1(x - cw / 2 + r)} ${r1(top)}H${r1(x + cw / 2 - r)}Q${r1(x + cw / 2)} ${r1(top)} ${r1(x + cw / 2)} ${r1(top + r)}V${r1(bot - 0.5 * r)}Q${r1(x + cw / 2)} ${r1(bot)} ${r1(x + cw / 2 - r)} ${r1(bot)}H${r1(x - cw / 2 + r)}Q${r1(x - cw / 2)} ${r1(bot)} ${r1(x - cw / 2)} ${r1(bot - 0.5 * r)}Z"/>`);
        panes.push(`<rect x="${r1(x - 0.36 * cw)}" y="${r1(top + 0.24 * ch)}" width="${r1(0.72 * cw)}" height="${r1(0.3 * ch)}" rx="${r1(0.06 * cw)}"/>`);
      }
      out.push(k.group(cabs.join(""), `fill="${cabin}"`));
      out.push(`<g fill="${glass}">${panes.join("")}</g>`);
      return out.join("");
    },
  });

  // A stadium's bowl, its roof edge the line: floodlights under the roof, two tiers of coloured
  // seats in rows, cut by aisles, a white balcony band, then the pitch. Porthole: seen from above.
  add({
    id: "stadium",
    group: "city",
    tags: ["stadium", "football", "sport", "match", "crowd", "arena", "game", "event"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "stadium");
      const { pal, box, stage, shape } = k;
      const roof = pal.dark ? pal.mid : pal.shade;
      const seats = pal.accent;
      const row = pal.dark ? pal.shade : pal.mid;
      const band = pal.dark ? pal.ink : pal.ground;
      const grass = pal.dark ? pal.shade : pal.mid;
      const stripe = pal.dark ? pal.mid : pal.shade;
      const port = shape === "porthole";
      const h = port ? stage.R : box.h; // depth scale: from the rim to the pitch
      const lw = r1(Math.max(2, 0.008 * h));
      const out = [k.defs, k.base(roof)];
      // the bowl's tiers, deepest drawn last
      const dS = 0.16 * h, dB = 0.44 * h, dB2 = 0.475 * h, dP = (port ? 0.72 : 0.76) * h;
      out.push(k.layer(k.below(dS, k.wobble()), seats));
      // seat rows
      const rows = [];
      for (let d = dS + 0.035 * h; d < dP - 0.02 * h; d += 0.035 * h) if (d < dB - 0.01 * h || d > dB2 + 0.02 * h) rows.push(k.ring(d, d + 0.008 * h));
      out.push(`<path d="${rows.join("")}" fill="${row}" fill-rule="evenodd"/>`);
      // aisles: radial cuts through the seats, towards the bowl's centre
      const V = shape === "horizon" ? 4 * box.h : stage.R;
      const hx = stage.cx, hy = stage.crestY + V;
      const at = (a, d) => [hx + (V - d) * Math.sin(a), hy - (V - d) * Math.cos(a)];
      const gap = (port ? 0.42 : 0.55) * h / (V - dS);
      const aisles = [];
      const half = port ? Math.PI : Math.asin(Math.min(1, (0.5 * box.w) / V)) + gap;
      for (let a = -Math.floor(half / gap) * gap; a <= half; a += gap) {
        for (const [d0, d1] of [[dS, dB], [dB2, dP]]) {
          const p = at(a, d0), q = at(a, d1);
          aisles.push(`M${r1(p[0])} ${r1(p[1])}L${r1(q[0])} ${r1(q[1])}`);
        }
      }
      out.push(`<path d="${aisles.join("")}" stroke="${roof}" stroke-width="${r1(2.2 * lw)}"/>`);
      // the balcony band between the tiers, then the pitch with mowing stripes
      out.push(k.layer(k.ring(dB, dB2, k.wobble(), k.wobble()), band, `fill-rule="evenodd"`));
      out.push(k.layer(k.below(dP, k.wobble()), grass));
      const st = [];
      if (port) {
        const pw = 2 * (stage.R - dP) * 0.62;
        for (let i = -3; i <= 3; i += 2) st.push(`<rect x="${r1(stage.cx + (i * pw) / 7 - pw / 14)}" y="${r1(stage.cy - (stage.R - dP))}" width="${r1(pw / 7)}" height="${r1(2 * (stage.R - dP))}"/>`);
      } else {
        for (let i = 1; i < 8; i += 2) st.push(k.ring(dP + i * 0.06 * h, dP + (i + 1) * 0.06 * h));
      }
      out.push(port ? `<g fill="${stripe}" clip-path="none">${st.join("")}</g>` : `<path d="${st.join("")}" fill="${stripe}" fill-rule="evenodd"/>`);
      // pitch markings: the touchline and the centre circle
      const mk = [];
      if (port) {
        const pr = stage.R - dP, pw = 1.24 * pr, ph = 0.8 * pr;
        mk.push(`<rect x="${r1(stage.cx - pw)}" y="${r1(stage.cy - ph)}" width="${r1(2 * pw)}" height="${r1(2 * ph)}"/>`);
        mk.push(`<path d="M${r1(stage.cx)} ${r1(stage.cy - ph)}V${r1(stage.cy + ph)}"/>`);
        mk.push(`<circle cx="${r1(stage.cx)}" cy="${r1(stage.cy)}" r="${r1(0.25 * pr)}"/>`);
      } else {
        const tl = k.curve(dP + 0.05 * h);
        mk.push(`<path d="M${tl.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L")}"/>`);
        const c = k.curve(dP + 0.05 * h)[36];
        mk.push(`<path d="M${r1(c[0])} ${r1(c[1])}L${r1(c[0])} ${r1(c[1] + h)}"/>`);
        mk.push(`<ellipse cx="${r1(c[0])} " cy="${r1(c[1] + 0.13 * h)}" rx="${r1(0.32 * h)}" ry="${r1(0.08 * h)}"/>`);
      }
      out.push(`<g fill="none" stroke="${band}" stroke-width="${lw}">${mk.join("")}</g>`);
      // floodlights along the roof edge, flickering gently
      const lights = [];
      const nl = port ? 28 : Math.round(box.w / (0.22 * h));
      const lv = port ? 2 * Math.PI : 2 * half;
      for (let i = 0; i < nl; i++) {
        const a = -lv / 2 + ((i + 0.5) / nl) * lv;
        const [x, y] = at(a, 0.08 * h);
        lights.push(`<rect x="${r1(x - 0.03 * h)}" y="${r1(y - 0.012 * h)}" width="${r1(0.06 * h)}" height="${r1(0.024 * h)}" rx="${r1(0.008 * h)}" transform="rotate(${r1((a * 180) / Math.PI)} ${r1(x)} ${r1(y)})"/>`);
      }
      out.push(k.group(lights.join(""), `fill="${band}"`));
      return out.join("");
    },
  });

  // A row of tall townhouses follows the line: pointed, stepped, bell and flat gables, each house
  // its own sheet, with windows, a door and a canal quay below. Rooftops further back fill the gaps.
  add({
    id: "roofline",
    group: "city",
    tags: ["houses", "street", "town", "city", "neighbourhood", "home", "rooftops", "europe"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "roofline");
      const { pal, box, rand, shape } = k;
      const back = pal.shade;
      const fronts = [pal.mid, pal.mid, pal.accent];
      const quay = pal.dark ? pal.mid : pal.ink;
      const canal = pal.shade;
      const { P, span } = bender(k);
      const h = shape === "porthole" ? 0.68 * box.h : box.h;
      const s = shape === "porthole" ? 0.6 * box.h : Math.min(box.h, 0.7 * box.w);
      const dQ = 0.8 * h; // the quay under the houses
      const step = 6 * k.px;
      const out = [k.defs, k.base(back)];
      const houses = [], wins = [];
      let x = span[0] - rand() * 0.1 * s, i = 0;
      const kinds = ["point", "step", "bell", "flat"];
      while (x < span[1]) {
        const w = (0.2 + 0.08 * rand()) * s;
        const top = (-0.015 + 0.06 * rand()) * s;
        const kind = kinds[Math.floor(rand() * kinds.length)];
        const fill = fronts[(i + (rand() < 0.25 ? 1 : 0)) % 3];
        const x0 = x, x1 = x + w, xm = x + w / 2;
        let outline;
        if (kind === "point") outline = [[x0, dQ], [x0, top + 0.45 * w], [xm, top], [x1, top + 0.45 * w], [x1, dQ]];
        else if (kind === "step") {
          const st = w / 7, sh = 0.1 * w;
          outline = [[x0, dQ], [x0, top + 3 * sh]];
          for (let j = 0; j < 3; j++) outline.push([x0 + j * st, top + (3 - j) * sh], [x0 + (j + 1) * st, top + (3 - j) * sh]);
          outline.push([x0 + 3 * st, top], [x1 - 3 * st, top]);
          for (let j = 2; j >= 0; j--) outline.push([x1 - (j + 1) * st, top + (3 - j) * sh], [x1 - j * st, top + (3 - j) * sh]);
          outline.push([x1, top + 3 * sh], [x1, dQ]);
        } else if (kind === "bell") {
          outline = [[x0, dQ], [x0, top + 0.42 * w]];
          for (let j = 0; j <= 10; j++) { const th = (j / 10) * Math.PI / 2; outline.push([x0 + 0.25 * w * Math.sin(th), top + 0.42 * w - 0.17 * w * Math.sin(th) - 0.0 * w]); }
          outline.push([x0 + 0.27 * w, top + 0.2 * w]);
          for (let j = 0; j <= 10; j++) { const th = Math.PI + (j / 10) * Math.PI; outline.push([xm + 0.23 * w * Math.cos(th), top + 0.2 * w + 0.2 * w * Math.sin(th)]); }
          outline.push([x1 - 0.27 * w, top + 0.2 * w]);
          for (let j = 10; j >= 0; j--) { const th = (j / 10) * Math.PI / 2; outline.push([x1 - 0.25 * w * Math.sin(th), top + 0.42 * w - 0.17 * w * Math.sin(th)]); }
          outline.push([x1, top + 0.42 * w], [x1, dQ]);
        } else outline = [[x0, dQ], [x0, top + 0.08 * w], [x0 - 0.03 * w, top + 0.08 * w], [x0 - 0.03 * w, top], [x1 + 0.03 * w, top], [x1 + 0.03 * w, top + 0.08 * w], [x1, top + 0.08 * w], [x1, dQ]];
        houses.push(k.layer(bent(P, outline, step), fill));
        // windows: two or three tall panes a floor, a door at the foot
        const cols = w > 0.25 * s ? 3 : 2;
        const ww = 0.15 * w, wh = 0.22 * w, gx = (w - cols * ww) / (cols + 1);
        const pane = fill === pal.accent ? (pal.dark ? pal.shade : pal.ground) : pal.dark ? pal.accent : pal.ground;
        const firstFloor = top + (kind === "flat" ? 0.25 : 0.62) * w;
        const g = [];
        for (let fy = firstFloor; fy + wh < dQ - 0.42 * w; fy += wh + 0.16 * w)
          for (let c = 0; c < cols; c++) { const wx = x0 + gx + c * (ww + gx); g.push(bent(P, [[wx, fy], [wx + ww, fy], [wx + ww, fy + wh], [wx, fy + wh]], step)); }
        if (kind !== "flat") g.push(bent(P, [[xm - 0.06 * w, top + 0.3 * w], [xm + 0.06 * w, top + 0.3 * w], [xm + 0.06 * w, top + 0.42 * w], [xm - 0.06 * w, top + 0.42 * w]], step));
        const dx = cols === 3 ? xm - 0.1 * w : x0 + gx;
        g.push(bent(P, [[dx, dQ - 0.32 * w], [dx + 0.2 * w, dQ - 0.32 * w], [dx + 0.2 * w, dQ], [dx, dQ]], step));
        wins.push(`<path d="${g.join("")}" fill="${pane}"/>`);
        x = x1 - 0.002 * s;
        i++;
      }
      out.push(houses.join(""), k.group(wins.join("")));
      // the quay edge and the canal, with ripples drifting
      const w = k.wobble();
      out.push(k.layer(bent(P, [[span[0], dQ], [span[1], dQ], [span[1], dQ + 0.035 * h], [span[0], dQ + 0.035 * h]], step), quay));
      out.push(k.layer(bent(P, [[span[0], dQ + 0.035 * h + w(0)], [span[1], dQ + 0.035 * h + w(1)], [span[1], 3 * h], [span[0], 3 * h]], step), canal));
      const drift = k.idle(0.008, 0.5);
      const rip = [];
      for (let j = 0; j < 14; j++) {
        const rx = span[0] + rand() * (span[1] - span[0]) + drift * (j % 2 ? 1 : -1), ry = dQ + (0.08 + 0.12 * rand()) * h, rl = (0.08 + 0.1 * rand()) * s;
        rip.push(bent(P, [[rx, ry], [rx + rl, ry], [rx + rl, ry + 0.012 * h], [rx, ry + 0.012 * h]], step));
      }
      out.push(`<path d="${rip.join("")}" fill="${pal.dark ? pal.mid : pal.ground}"/>`);
      return out.join("");
    },
  });
})();
