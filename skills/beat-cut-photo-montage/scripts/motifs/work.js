// Work and tech motifs (group "work"), cut paper: dial, lens, gear, screen, lamp, coin. Each is a surface
// seen at its rim: the first layer fills the region and its top edge is the stage's line. How to write one:
// the header of motifs/index.js.
(() => {
  const { add, kit, r1, smooth } = window.MOTIFS;
  const TAU = Math.PI * 2;

  /**
   * The round object whose rim is the line, as positions along the rim.
   *   mode "rim": on a horizon the rim is the flat line itself (a strip, a rack, a linear scale).
   *   mode "disc": on a horizon the object is a disc centred on the line, so its lower half shows
   *   on a base (like the sun); on arc and porthole it is the stage circle.
   * pos(u, d): the point u px along the rim from the middle (clockwise), d px in from the rim.
   * fill(d, w): closed path of everything deeper than d (w(u01) px of wobble).
   * s: the motif's size unit (porthole R; else the depth of the region, capped by its width).
   */
  function rim(k, mode = "rim") {
    const { stage, box, shape, W } = k;
    const flat = shape === "horizon" && mode === "rim";
    const half = shape === "horizon" && mode === "disc";
    const ox = stage.cx;
    const s = shape === "porthole" ? stage.R : half ? Math.min(0.95 * box.h, 0.45 * box.w) : Math.min(box.h, 0.6 * box.w);
    if (flat) {
      const umax = 0.5 * box.w + 0.03 * W;
      return {
        flat, half, s, r: Infinity, ox, oy: stage.crestY, umin: -umax, umax, full: false,
        pos: (u, d) => [ox + u, stage.crestY + d],
        ang: () => 0,
        fill(d, w = () => 0) {
          const pts = [];
          for (let i = 0; i <= 48; i++) { const u = -umax + (i / 48) * 2 * umax; pts.push([ox + u, stage.crestY + d + w(i / 48)]); }
          const yb = k.bottom + 0.05 * k.H;
          return `${smooth(pts)}L${r1(ox + umax)} ${r1(yb)}L${r1(ox - umax)} ${r1(yb)}Z`;
        },
      };
    }
    const r = half ? s : stage.R;
    const oy = half ? stage.crestY : stage.cy;
    const full = shape === "porthole" || half;
    const span = full ? Math.PI : Math.min(Math.PI, Math.asin(Math.min(1, (0.5 * box.w + 0.04 * W) / r)) * 1.08);
    const umax = span * r;
    const pos = (u, d) => { const a = u / r, q = r - d; return [ox + q * Math.sin(a), oy - q * Math.cos(a)]; };
    return {
      flat, half, s, r, ox, oy, umin: -umax, umax, full,
      pos,
      ang: (u) => u / r,
      fill(d, w = () => 0) {
        // always the whole circle, so the deeper rings reach the sides of a tall frame
        const n = full ? 120 : 360, pts = [];
        for (let i = 0; i < n; i++) pts.push(pos(-Math.PI * r + (i / n) * TAU * r, d + w(i / n)));
        return smooth(pts, true);
      },
    };
  }

  /** A quad (4 points) as a path. */
  const quad = (p) => `M${p.map((q) => `${r1(q[0])} ${r1(q[1])}`).join("L")}Z`;
  /** A radial bar from depth d0 to d1 at u, widths w0 (at d0) and w1 (at d1). */
  function bar(g, u, d0, d1, w0, w1 = w0) {
    const a = g.ang(u), tx = Math.cos(a), ty = Math.sin(a);
    const [x0, y0] = g.pos(u, d0), [x1, y1] = g.pos(u, d1);
    return quad([[x0 - (tx * w0) / 2, y0 - (ty * w0) / 2], [x0 + (tx * w0) / 2, y0 + (ty * w0) / 2], [x1 + (tx * w1) / 2, y1 + (ty * w1) / 2], [x1 - (tx * w1) / 2, y1 - (ty * w1) / 2]]);
  }
  const circle = (x, y, r) => `M${r1(x - r)} ${r1(y)}a${r1(r)} ${r1(r)} 0 1 0 ${r1(2 * r)} 0a${r1(r)} ${r1(r)} 0 1 0 ${r1(-2 * r)} 0Z`;
  /** u positions every `step` px across the visible rim (centred on 0, offset by `off`). */
  function steps(g, step, off = 0, lim = 1) {
    const out = [];
    const n = Math.floor((g.umax * lim) / step) + 1;
    for (let i = -n; i <= n; i++) {
      const u = i * step + off;
      if (g.full && Math.abs(u) > g.umax * lim) continue;
      out.push({ i, u });
    }
    return out;
  }

  // A gauge's rim is the line: a dark bezel, a pale face with minor and major ticks, a red zone,
  // and a long needle from the pivot that flickers a little.
  add({
    id: "dial",
    group: "work",
    tags: ["dial", "gauge", "speed", "speedometer", "performance", "measure", "metrics", "progress", "car"],
    mood: "bold",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "dial");
      const { pal, shape } = k;
      const g = rim(k, "rim");
      const s = g.s;
      const face = pal.shade;
      const bezel = pal.dark ? pal.mid : pal.ink;
      const tick = pal.ink;
      const out = [k.defs, k.base(bezel)];
      out.push(k.layer(g.fill(0.035 * s, k.wobble(0.6 * k.px)), face));
      // ticks: a gauge sweep of 270° in a porthole, the whole visible rim elsewhere
      const lim = shape === "porthole" ? 0.75 : 1;
      const step = shape === "porthole" ? (g.umax * 2 * 0.75) / 40 : 0.085 * s;
      const zone = 0.62; // the red zone starts here (share of the sweep, right side)
      const ticks = steps(g, step, 0, lim).map(({ i, u }) => {
        const major = i % 5 === 0;
        return bar(g, u, 0.065 * s, (major ? 0.19 : 0.12) * s, (major ? 0.026 : 0.011) * s);
      });
      // red zone: a band under the ticks on the right of the sweep
      const z0 = g.umax * lim * (2 * zone - 1), z1 = g.umax * lim;
      const zpts = [], zn = 40;
      for (let i = 0; i <= zn; i++) zpts.push(g.pos(z0 + ((z1 - z0) * i) / zn, 0.072 * s));
      for (let i = zn; i >= 0; i--) zpts.push(g.pos(z0 + ((z1 - z0) * i) / zn, 0.1 * s));
      out.push(k.layer(`M${zpts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}Z`, pal.accent));
      out.push(k.group(ticks.map((d) => `<path d="${d}"/>`).join(""), `fill="${tick}"`));
      // a few dots at the major ticks: the face's numerals as plain marks
      const dots = steps(g, step * 5, 0, lim).map(({ u }) => { const [x, y] = g.pos(u, 0.25 * s); return `<path d="${circle(x, y, 0.022 * s)}"/>`; });
      out.push(k.group(dots.join(""), `fill="${pal.mid}"`));
      // the needle: from the pivot to just under the ticks, flickering
      const tipD = 0.09 * s;
      let px, py, ang;
      if (g.flat) {
        // a linear scale: the pivot sits below the frame
        const L = 1.6 * k.box.h;
        px = g.ox + 0.12 * k.box.w; py = g.oy + L;
        ang = 0.08 + k.idle(0.008, 1.5) / L;
        const tip = [px + (L - tipD) * Math.sin(ang), py - (L - tipD) * Math.cos(ang)];
        const tx = Math.cos(ang), ty = Math.sin(ang), wb = 0.05 * s;
        out.push(k.layer(quad([tip, [px + (tx * wb) / 2, py + (ty * wb) / 2], [px - (tx * wb) / 2, py - (ty * wb) / 2]]), pal.accent));
      } else {
        const lenTip = g.r - tipD;
        const u = g.umax * lim * (shape === "porthole" ? 0.3 : 0.32) + (k.idle(0.008, 1.5) / lenTip) * g.r;
        const a = u / g.r, tx = Math.cos(a), ty = Math.sin(a);
        const tip = g.pos(u, tipD);
        const pv = [g.ox, g.oy];
        const tail = shape === "porthole" ? 0.22 * s : 0;
        const wb = shape === "porthole" ? 0.08 * s : 0.09 * s * (g.r / (1.3 * s));
        const back = [pv[0] - tail * Math.sin(a), pv[1] + tail * Math.cos(a)];
        out.push(k.layer(quad([tip, [back[0] + (tx * wb) / 2, back[1] + (ty * wb) / 2], [back[0] - (tx * wb) / 2, back[1] - (ty * wb) / 2]]), pal.accent));
        if (shape === "porthole") {
          out.push(k.group(`<path d="${circle(pv[0], pv[1], 0.11 * s)}" fill="${bezel}"/><path d="${circle(pv[0], pv[1], 0.04 * s)}" fill="${pal.mid}"/>`));
        }
      }
      return out.join("");
    },
  });

  // A camera lens seen from the front, its rim the line: a metal lip, a ribbed focus grip, a thin
  // coloured ring, a stepped inner barrel and dark glass with two soft reflections.
  add({
    id: "lens",
    group: "work",
    tags: ["lens", "camera", "photography", "photo", "focus", "film", "vision", "creative"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "lens");
      const { pal, shape, rand } = k;
      const g = rim(k, "disc");
      const s = g.s;
      const deep = pal.dark ? pal.ground : pal.ink;
      const metal = pal.dark && g.half ? pal.ink : pal.mid; // night: a pale lip against the mid body
      const step = pal.dark ? pal.mid : pal.shade;
      const grip = pal.dark ? pal.shade : pal.ink;
      const ring = (a, b, fill) => `<path d="${g.fill(a)}${g.fill(b)}" fill-rule="evenodd" fill="${fill}" ${k.cut}/>`;
      const out = [k.defs];
      if (g.half) out.push(k.base(pal.dark ? pal.mid : pal.shade)); // the camera body
      if (g.half) out.push(k.layer(g.fill(0), metal)); else out.push(k.base(metal));
      out.push(k.layer(g.fill(0.05 * s), grip));
      // the grip's ribs
      const ribs = steps(g, 0.035 * s).map(({ u }) => `<path d="${bar(g, u, 0.065 * s, 0.175 * s, 0.012 * s)}"/>`);
      out.push(k.group(ribs.join(""), `fill="${pal.mid}"`));
      out.push(ring(0.19 * s, 0.205 * s, pal.accent));
      out.push(k.layer(g.fill(0.205 * s), step));
      out.push(k.layer(g.fill(0.29 * s, k.wobble(0.5 * k.px)), deep));
      // inner element ring
      out.push(`<path d="${g.fill(0.43 * s)}" fill="none" stroke="${pal.dark ? pal.shade : pal.mid}" stroke-width="${r1(2.5 * k.px)}"/>`);
      // reflections: a long crescent upper left, a small spot right; they drift a little
      const drift = k.idle(0.006, 0.5, -0.25);
      const [ax, ay] = g.pos(-0.32 * (g.full ? s : g.umax * 0.6) - 0.1 * s + drift, (g.full ? 0.4 : 0.45) * s);
      const [bx, by] = g.pos(0.22 * (g.full ? s : g.umax * 0.6) + drift, (g.full ? 0.55 : 0.62) * s);
      const rot = g.ang(-0.3 * s);
      out.push(k.group(
        `<path d="${k.blob(ax, ay, 0.3 * s, 0.06 * s, { lobes: 2, irregular: 0.08, rot: rot + 0.15 * rand() })}" fill="${metal}"/>` +
        `<path d="${circle(bx, by, 0.045 * s)}" fill="${step}"/>`));
      return out.join("");
    },
  });

  // A big gear's toothed rim is the line: a dark backing shows between the teeth, then the rim,
  // a recessed web with round lightening holes (and the hub in a porthole). On a horizon: a rack.
  add({
    id: "gear",
    group: "work",
    tags: ["gear", "machine", "engineering", "industry", "mechanism", "process", "teamwork", "factory"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "gear");
      const { pal, shape } = k;
      const g = rim(k, "rim");
      const s = g.s;
      const back = pal.dark ? pal.shade : pal.ink; // between the teeth
      const hole = pal.dark ? pal.ground : pal.ink; // through the web
      const metal = pal.mid;
      const web = pal.dark ? pal.shade : pal.accent;
      const td = (shape === "porthole" ? 0.13 : 0.1) * s;
      const pitch = shape === "porthole" ? (TAU * g.r) / 22 : 0.2 * s;
      const turn = k.idle(0.01, 0.5, -0.25);
      const out = [k.defs, k.base(back)];
      const teeth = steps(g, pitch, turn).map(({ u }) => bar(g, u, -2 * k.px, td + 2 * k.px, 0.3 * pitch, 0.5 * pitch));
      out.push(k.layer(g.fill(td) + teeth.join(""), metal));
      out.push(k.layer(g.fill(td + 0.17 * s, k.wobble(0.6 * k.px)), web));
      // lightening holes on the web, showing the backing
      const holes = [];
      if (shape === "porthole") {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU + turn / g.r + 0.3;
          holes.push(`<path d="${circle(g.ox + 0.5 * s * Math.sin(a), g.oy - 0.5 * s * Math.cos(a), 0.15 * s)}" fill="${hole}"/>`);
        }
        holes.push(`<path d="${circle(g.ox, g.oy, 0.24 * s)}" fill="${metal}"/><path d="${circle(g.ox, g.oy, 0.08 * s)}" fill="${hole}"/>`);
      } else {
        const hd = td + 0.62 * s, hr = 0.24 * s;
        for (const { u } of steps(g, 0.72 * s, turn + 0.36 * s)) {
          const [x, y] = g.pos(u, hd);
          holes.push(`<path d="${g.flat ? k.blob(x, y, 1.6 * hr, hr, { lobes: 2, irregular: 0.0 }) : circle(x, y, hr)}" fill="${hole}"/>`);
        }
      }
      out.push(k.group(holes.join("")));
      return out.join("");
    },
  });

  // A monitor's top seen close, its bezel the line: a pale bezel with a small camera dot and a
  // plain dark screen with rounded top corners.
  add({
    id: "screen",
    group: "work",
    tags: ["screen", "computer", "laptop", "monitor", "office", "digital", "remote", "tech", "desk"],
    mood: "calm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "screen");
      const { pal, box, shape } = k;
      const s = shape === "porthole" ? k.R : Math.min(box.h, 0.6 * box.w);
      const bezel = pal.dark ? pal.mid : pal.shade;
      const glass = pal.dark ? pal.shade : pal.ink;
      const bz = (shape === "porthole" ? 0.26 : 0.13) * s;
      const side = shape === "porthole" ? 0.84 * k.R : Math.max(0.06 * box.w, 0.1 * s);
      const x0 = box.x + (shape === "porthole" ? box.w / 2 - side : side), x1 = box.x + box.w - (shape === "porthole" ? box.w / 2 - side : side);
      const top = k.curve(bz, k.wobble(0.4 * k.px), 160);
      const yAt = (x) => {
        for (let i = 1; i < top.length; i++) if (top[i][0] >= x) { const [a, b] = [top[i - 1], top[i]]; return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1); }
        return top[top.length - 1][1];
      };
      const rc = 0.07 * s, yb = k.bottom + 0.05 * k.H;
      const run = top.filter((p) => p[0] > x0 + rc && p[0] < x1 - rc);
      const d = `M${r1(x0)} ${r1(yb)}L${r1(x0)} ${r1(yAt(x0) + rc)}Q${r1(x0)} ${r1(yAt(x0))} ${r1(x0 + rc)} ${r1(yAt(x0 + rc))}` +
        run.map((p) => `L${r1(p[0])} ${r1(p[1])}`).join("") +
        `L${r1(x1 - rc)} ${r1(yAt(x1 - rc))}Q${r1(x1)} ${r1(yAt(x1))} ${r1(x1)} ${r1(yAt(x1) + rc)}L${r1(x1)} ${r1(yb)}Z`;
      const cam = k.curve(0.5 * bz);
      const cp = cam.reduce((a, b) => (Math.abs(b[0] - k.cx) < Math.abs(a[0] - k.cx) ? b : a));
      return k.defs + k.base(bezel) + k.layer(d, glass) +
        k.group(`<path d="${circle(cp[0], cp[1], 0.032 * s)}" fill="${glass}"/><path d="${circle(cp[0], cp[1], 0.012 * s)}" fill="${pal.mid === bezel ? pal.shade : pal.mid}"/>`);
    },
  });

  // A desk lamp's shade seen close from a little below: the dome is the line,
  // a soft stripe of light along the metal, and the rolled rim round the dark opening
  // with the bulb inside.
  add({
    id: "lamp",
    group: "work",
    tags: ["lamp", "desk", "idea", "study", "office", "light", "night", "work", "home"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "lamp");
      const { pal, box, shape } = k;
      const g = rim(k, "rim");
      const s = g.s;
      const shell = pal.accent;
      const lip = pal.mid;
      const hollow = pal.dark ? pal.ground : pal.ink;
      const bulb = pal.dark ? pal.ink : pal.ground;
      const out = [k.defs, k.base(shell)];
      // a stripe of light down the dome's left shoulder
      const drift = k.idle(0.004, 0.5, -0.25);
      const lim = shape === "porthole" ? 0.32 : 1;
      const su = -0.42 * g.umax * lim + drift;
      const dEnd = (shape === "porthole" ? 0.7 : 0.48) * s, sw = 0.05 * s, sn = 24, L = [], Rt = [];
      for (let i = 0; i <= sn; i++) {
        const f = i / sn, d = 0.06 * s + f * (dEnd - 0.06 * s), w = sw * Math.pow(Math.sin(Math.PI * f), 0.6), c = su - 0.06 * s * f;
        L.push(g.pos(c - w, d)); Rt.push(g.pos(c + 0.5 * w, d));
      }
      const stripe = smooth([...L, ...Rt.reverse()], true);
      out.push(k.layer(stripe, pal.mid));
      // the opening: an ellipse at the bottom, its rolled rim, the dark inside, the bulb
      const ex = k.cx;
      const ey = shape === "porthole" ? k.cy + 0.62 * k.R : box.y + 1.02 * box.h;
      const rx = shape === "porthole" ? 1.05 * k.R : 0.58 * box.w, ry = shape === "porthole" ? 0.3 * k.R : 0.46 * box.h;
      const el = (a, b, w) => k.blob(ex, ey, a, b, { lobes: 2, irregular: w, n: 48 });
      out.push(k.layer(el(rx, ry, 0.004), lip));
      out.push(k.layer(el(rx - 0.035 * s, ry - 0.035 * s, 0.004), hollow));
      const br = Math.min(0.36 * ry, 0.17 * s);
      const by = ey - (shape === "porthole" ? 0.1 : 0.42) * ry;
      out.push(k.group(`<rect x="${r1(ex - 0.45 * br)}" y="${r1(ey - ry)}" width="${r1(0.9 * br)}" height="${r1(by - (ey - ry))}" fill="${pal.dark ? pal.mid : pal.shade}"/>` +
        `<path d="${circle(ex, by, br)}" fill="${bulb}"/>`));
      return out.join("");
    },
  });

  // A coin seen face on, its rim the line: a raised milled lip, a ring of beads, a plain field and
  // a simple laurel in low relief round a star. No real currency marks.
  add({
    id: "coin",
    group: "work",
    tags: ["coin", "money", "finance", "savings", "price", "business", "investment", "budget"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "coin");
      const { pal, shape } = k;
      const g = rim(k, "disc");
      const s = g.s;
      const field = pal.accent;
      const lip = pal.dark ? pal.ink : pal.mid;
      const relief = pal.dark ? pal.ink : pal.mid;
      const turn = k.idle(0.006, 0.5, -0.25);
      const out = [k.defs];
      if (g.half) { out.push(k.base(pal.shade)); out.push(k.layer(g.fill(0), lip)); } else out.push(k.base(lip));
      // milling across the lip
      const mill = steps(g, 0.022 * s, turn).map(({ u }) => `<path d="${bar(g, u, 0.005 * s, 0.045 * s, 0.007 * s)}"/>`);
      out.push(`<g fill="${field}">${mill.join("")}</g>`);
      out.push(k.layer(g.fill(0.065 * s, k.wobble(0.5 * k.px)), field));
      // beads
      const beads = steps(g, 0.045 * s, turn).map(({ u }) => { const [x, y] = g.pos(u, 0.1 * s); return `<path d="${circle(x, y, 0.012 * s)}"/>`; });
      out.push(k.group(beads.join(""), `fill="${relief}"`));
      // the laurel: paired leaves along a curve, and a star
      const leaves = [];
      const rd = g.full ? 0.62 * s : 0.5 * s; // depth of the wreath line
      const span = g.full ? 0.78 * Math.PI * g.r : 0.8 * g.umax; // in rim units (u)
      const n = g.full ? 9 : Math.round(span / (0.13 * s));
      for (const side of [-1, 1]) {
        for (let i = 0; i < n; i++) {
          // in a porthole the branches run up both sides from the bottom
          const u = g.full ? side * (Math.PI * g.r - ((i + 1.2) / (n + 1)) * span) + turn : side * (0.08 * s + (i / n) * span) + turn;
          if (!g.full && side < 0 && i === 0) continue;
          const [x, y] = g.pos(u, rd);
          const a = g.ang(u) * 180 / Math.PI;
          const L = 0.075 * s, Wd = 0.03 * s;
          for (const fl of [-1, 1]) {
            // leaves point up the branch (porthole, half disc) or out from the middle (arc, horizon)
            const flip = g.full ? side > 0 : u < 0;
            const rot = a + fl * 35 + (flip ? 180 : 0);
            const lx = x, ly = y;
            leaves.push(`<g transform="rotate(${r1(rot)} ${r1(lx)} ${r1(ly)})"><path d="${k.blob(lx + 0.6 * L, ly, 0.6 * L, Wd, { lobes: 2, irregular: 0.05, n: 20 })}"/></g>`);
          }
        }
      }
      // the stem along the wreath line
      const stem = [];
      const st = g.full ? [-1, 1].map((side) => Array.from({ length: 25 }, (_, i) => g.pos(side * (Math.PI * g.r - (i / 24) * span * 1.02) + turn, rd))) : [Array.from({ length: 41 }, (_, i) => g.pos(-span + (i / 40) * 2 * span + turn, rd))];
      st.forEach((pts) => stem.push(`<path d="${smooth(pts)}" fill="none" stroke="${relief}" stroke-width="${r1(0.012 * s)}" stroke-linecap="round"/>`));
      out.push(k.group(stem.join("") + leaves.join(""), `fill="${relief}"`));
      // a five-point star in the middle of the field
      const [cxs, cys] = g.full ? (g.half ? g.pos(0 + Math.PI * g.r, 0.45 * s) : [g.ox, g.oy]) : g.pos(turn, 0.27 * s);
      const sr = (g.full && !g.half ? 0.22 : 0.08) * s;
      const sp = [];
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, q = i % 2 ? 0.42 * sr : sr; sp.push([cxs + q * Math.sin(a), cys - q * Math.cos(a)]); }
      out.push(k.layer(quad(sp), relief));
      return out.join("");
    },
  });
})();
