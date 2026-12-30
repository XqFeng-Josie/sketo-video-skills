// Celebration motifs (group "celebration"), cut paper. Each is a surface seen at its rim: the first layer fills the
// region and its top edge is the stage's line. How to write one: the header of motifs/index.js.
(() => {
  const { add, kit, r1, clamp } = window.MOTIFS;
  const RAD = Math.PI / 180;

  // A sphere whose top limb is the line (as globe in city.js): porthole, the true sphere; arc and
  // horizon, a sphere of radius Rs whose limb is bent onto the line. Pole tilted toward us by tilt°.
  function sphereOf(k, tiltDeg, lon0 = 0) {
    const { stage, box, shape } = k;
    const Rs = shape === "porthole" ? stage.R : Math.min(0.6 * stage.W, 1.5 * box.h);
    const ct = Math.cos(tiltDeg * RAD), st = Math.sin(tiltDeg * RAD);
    const edge = (x) => stage.edgeAt(x) ?? stage.crestY;
    function project(lon, lat) {
      const p = lat * RAD, l = (lon - lon0) * RAD;
      const X = Math.cos(p) * Math.sin(l), Y = Math.sin(p), Z = Math.cos(p) * Math.cos(l);
      let Yt = Y * ct - Z * st;
      const Zt = Y * st + Z * ct;
      let x = X;
      if (Zt < 0) { const n = Math.hypot(x, Yt) || 1; x /= n; Yt /= n; }
      if (shape === "porthole") return { x: stage.cx + Rs * x, y: stage.cy - Rs * Yt, vis: Zt >= 0, z: Math.max(0, Zt) };
      const sx = stage.cx + Rs * x;
      return { x: sx, y: edge(sx) + Rs * (Math.sqrt(Math.max(0, 1 - x * x)) - Yt), vis: Zt >= 0, z: Math.max(0, Zt) };
    }
    return { Rs, project };
  }

  const pl = (pts) => `M${pts.map((p) => `${r1(p.x ?? p[0])} ${r1(p.y ?? p[1])}`).join("L")}`;

  // Visible runs of a projected polyline, as one path of open strokes.
  function runs(pts) {
    const out = [];
    let cur = [];
    for (const p of pts) {
      if (p.vis) cur.push(p);
      else if (cur.length) { if (cur.length > 1) out.push(pl(cur)); cur = []; }
    }
    if (cur.length > 1) out.push(pl(cur));
    return out.join("");
  }

  // The ray from (ox, oy) at angle a (radians, screen y down) meets the line at this distance (≤ max).
  function toLine(k, ox, oy, a, max) {
    const dx = Math.cos(a), dy = Math.sin(a);
    if (k.depthOf(ox + dx * max, oy + dy * max) > 0) return max;
    let lo = 0, hi = max;
    for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (k.depthOf(ox + dx * m, oy + dy * m) > 0) lo = m; else hi = m; }
    return hi;
  }

  // A paper lantern's round top is the line: red paper, ribs converging on a dark cap with a trim.
  add({
    id: "lantern",
    group: "celebration",
    tags: ["lantern", "festival", "new year", "celebration", "night", "lights", "party", "tradition"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "lantern");
      const { pal, px } = k;
      const sway = k.idle(0.01, 0.5, -0.25);
      const { Rs, project } = sphereOf(k, 22, 0);
      const turn = (sway / Rs) / RAD; // the lantern turns slowly
      const P = (lon, lat) => project(lon + turn, lat);
      const body = pal.accent;
      const rib = pal.dark ? pal.shade : pal.ink;
      const cap = pal.dark ? pal.shade : pal.ink;
      const trim = pal.dark ? pal.ink : pal.mid;
      // ribs: meridians every 15°, from the cap down
      const ribs = [];
      for (let lo = -180; lo < 180; lo += 12) ribs.push(runs(Array.from({ length: 90 }, (_, i) => P(lo, 74 - i * 1.8)).map((p) => ({ ...p, vis: p.vis && p.z > 0.12 }))));
      const ringPts = (lat, n = 120) => Array.from({ length: n }, (_, i) => P(-180 + (i * 360) / n, lat));
      const capD = `${pl(ringPts(75))}Z`;
      const trimD = `${pl(ringPts(70))}Z${pl(ringPts(75.5))}Z`;
      // a lower band (porthole shows the whole lantern)
      const lowD = k.shape === "porthole" ? `${pl(ringPts(-62))}Z` : "";
      const sw = r1(Math.max(1.5, 3.6 * px));
      return k.defs + k.base(body) +
        `<path d="${ribs.join("")}" fill="none" stroke="${rib}" stroke-width="${sw}" stroke-linecap="round"/>` +
        `<path d="${trimD}" fill="${trim}" fill-rule="evenodd" ${k.cut}/>` +
        k.layer(capD, cap) +
        (lowD ? k.layer(lowD, cap) : "");
    },
  });

  // A birthday cake's top is the line: cream icing with sprinkles, lit candles, icing dripping
  // over the side, a filling stripe below.
  add({
    id: "caketop",
    group: "celebration",
    tags: ["birthday", "cake", "candles", "party", "anniversary", "celebration", "sweet", "wish"],
    mood: "bright",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "caketop");
      const { pal, rand, box, unit, px } = k;
      const h = box.h;
      const icing = pal.dark ? pal.ink : pal.shade;
      const side = pal.accent;
      const fill = pal.dark ? pal.shade : pal.ground;
      const port = k.shape === "porthole";
      const edgeD = (port ? 0.62 : 0.6) * h;
      // the side of the cake under the near rim, then icing drips over it
      const sideD = k.under(edgeD, k.wobble());
      const nd = port ? 9 : Math.max(9, Math.round(box.w / (0.11 * h)));
      const dl = Array.from({ length: nd }, () => (0.04 + 0.09 * rand()) * h);
      const dw = k.wobble();
      const drip = (u) => {
        const s = u * nd, i = clamp(Math.floor(s), 0, nd - 1), f = s - i;
        return dl[i] * Math.pow(Math.max(0, Math.sin(f * Math.PI)), 0.6);
      };
      const drips = k.ribbon(edgeD - 0.02 * h, edgeD, dw, (u) => drip(u) + dw(u));
      const stripe = k.ribbon(edgeD + 0.2 * h, edgeD + 0.245 * h, k.wobble(), k.wobble());
      // sprinkles on the top, lying flat on it
      const sp = [pal.accent, pal.mid, pal.dark ? pal.shade : pal.ink];
      const sprinkles = k.spots(port ? 34 : 70, { m: 0.03 * unit, gap: 0.035 * unit, ok: (x, y) => k.depthOf(x, y) < edgeD - 0.05 * h }).map(([x, y], i) => {
        const l = 0.022 * unit, w = 0.007 * unit, a = rand() * 180;
        return k.onSurface(x, y, `<rect x="${r1(x - l / 2)}" y="${r1(y - w / 2)}" width="${r1(l)}" height="${r1(w)}" rx="${r1(w / 2)}" fill="${sp[i % 3]}" transform="rotate(${r1(a)} ${r1(x)} ${r1(y)})"/>`);
      });
      // candles: a short row on the top, flames well under the line
      const nc = port ? 3 : clamp(Math.round(box.w / (0.45 * h)), 3, 5);
      const line = k.curve(0.44 * h);
      const cw = 0.06 * Math.min(h, 0.6 * box.w), ch = 0.26 * h;
      const candles = [], flames = [], stripes = [];
      for (let i = 0; i < nc; i++) {
        const u = port ? 0.3 + (0.4 * i) / (nc - 1) : 0.5 + (i - (nc - 1) / 2) * Math.min(0.13, 0.7 / nc);
        const p = line[Math.round(u * (line.length - 1))];
        const x = p[0], y = p[1] + (i % 2 ? 0.03 * h : 0);
        candles.push(`<rect x="${r1(x - cw / 2)}" y="${r1(y - ch)}" width="${r1(cw)}" height="${r1(ch)}" rx="${r1(0.15 * cw)}"/>`);
        for (let s = 0; s < 3; s++) {
          const sy = y - ch + (0.18 + 0.3 * s) * ch;
          stripes.push(`<path d="M${r1(x - cw / 2)} ${r1(sy + 0.12 * ch)}L${r1(x + cw / 2)} ${r1(sy)}L${r1(x + cw / 2)} ${r1(sy + 0.1 * ch)}L${r1(x - cw / 2)} ${r1(sy + 0.22 * ch)}Z"/>`);
        }
        const fx = x + k.idle(0.003, 2, i * 0.3), fy = y - ch - 0.02 * h, fh = 0.085 * h + k.idle(0.004, 3, i * 0.21), fw = 0.75 * cw;
        flames.push(`<path d="M${r1(fx)} ${r1(fy - fh)}C${r1(fx + fw)} ${r1(fy - 0.45 * fh)} ${r1(fx + 0.7 * fw)} ${r1(fy)} ${r1(fx)} ${r1(fy)}C${r1(fx - 0.7 * fw)} ${r1(fy)} ${r1(fx - fw)} ${r1(fy - 0.45 * fh)} ${r1(fx)} ${r1(fy - fh)}Z" fill="${pal.accent}"/>` +
          `<path d="${k.blob(fx, fy - 0.3 * fh, 0.3 * fw, 0.3 * fh, { lobes: 2, irregular: 0.05 })}" fill="${pal.dark ? pal.ink : pal.ground}"/>` +
          `<rect x="${r1(fx - 0.6 * px)}" y="${r1(fy - 0.02 * h)}" width="${r1(Math.max(1, 1.6 * px))}" height="${r1(0.04 * h)}" fill="${pal.dark ? pal.ground : pal.ink}"/>`);
      }
      return k.defs + k.base(icing) + k.group(sprinkles.join("")) +
        k.layer(sideD, side) + k.layer(stripe, fill) + k.layer(drips, icing) +
        k.group(candles.join(""), `fill="${pal.dark ? pal.mid : pal.ground}"`) + `<g fill="${pal.accent}">${stripes.join("")}</g>` + k.group(flames.join(""));
    },
  });

  // A firework's burst: flat paper sparks fly out from a centre and stop at the line, so the
  // burst's upper rim is the line; two small bursts lower down.
  add({
    id: "firework",
    group: "celebration",
    tags: ["fireworks", "new year", "celebration", "night", "festival", "party", "countdown", "launch"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "firework");
      const { pal, rand, box, stage, unit, px } = k;
      const h = box.h;
      const sky = pal.dark ? pal.shade : pal.ink;
      const cols = pal.dark ? [pal.accent, pal.ink, pal.mid] : [pal.accent, pal.ground, pal.mid];
      const port = k.shape === "porthole";
      const pulse = 1 + k.idle(0.01, 1) / h; // the burst breathes a little
      const spark = (ox, oy, n, rmax, w, phase, toRim) => {
        const out = [[], [], []];
        for (let i = 0; i < n; i++) {
          const a = phase + (i / n) * Math.PI * 2;
          const L = toRim ? toLine(k, ox, oy, a, rmax) - 0.004 * h : rmax;
          const inner = toRim ? 0.22 * rmax : 0.25 * rmax;
          const long = i % 2 === 0;
          const r0 = inner * (long ? 1 : 1.5), r1_ = (long ? L : Math.min(L, 0.72 * rmax)) * pulse;
          if (r1_ <= r0) continue;
          const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, ww = w * (long ? 1 : 0.75);
          const tipX = ox + dx * r1_, tipY = oy + dy * r1_;
          const d = `M${r1(ox + dx * r0)} ${r1(oy + dy * r0)}L${r1(ox + dx * (r1_ - 2 * ww) + nx * ww)} ${r1(oy + dy * (r1_ - 2 * ww) + ny * ww)}` +
            `L${r1(tipX)} ${r1(tipY)}L${r1(ox + dx * (r1_ - 2 * ww) - nx * ww)} ${r1(oy + dy * (r1_ - 2 * ww) - ny * ww)}Z`;
          out[long ? 0 : 1].push(d);
          // a dot beyond the short sparks
          if (!long) { const rr = r1_ + 3 * ww; if (!toRim || k.depthOf(ox + dx * rr, oy + dy * rr) > 1.6 * ww) out[2].push(`M${r1(ox + dx * rr + 1.2 * ww)} ${r1(oy + dy * rr)}a${r1(1.2 * ww)} ${r1(1.2 * ww)} 0 1 0 ${r1(-2.4 * ww)} 0a${r1(1.2 * ww)} ${r1(1.2 * ww)} 0 1 0 ${r1(2.4 * ww)} 0Z`); }
        }
        return out;
      };
      const parts = [];
      // the main burst: centre low in the region, rays clipped by the line
      const ox = stage.cx, oy = port ? stage.cy + 0.08 * stage.R : box.y + (k.round ? 0.78 : 0.82) * h + (stage.edgeAt(stage.cx) ?? stage.crestY) - box.y;
      const up = k.depthOf(ox, oy);
      const big = spark(ox, oy, port ? 36 : 44, (port ? 1.2 : 1.45) * up, 0.012 * Math.max(unit, 0.5 * h), rand() * 0.2, true);
      parts.push(k.group(`<path d="${big[0].join("")}" fill="${cols[0]}"/><path d="${big[1].join("")}" fill="${cols[1]}"/><path d="${big[2].join("")}" fill="${cols[2]}"/>`));
      // the heart of the burst
      parts.push(k.layer(k.blob(ox, oy, 0.06 * up, 0.06 * up, { lobes: 5, irregular: 0.15 }), cols[0]));
      // small bursts low at the sides
      if (!port) {
        [[-1, 0.27], [1, 0.3]].forEach(([s, f]) => {
          const bx = stage.cx + s * Math.min(0.36 * box.w, 1.3 * h), by = box.y + h * (0.55 + 0.25 * rand()) + ((stage.edgeAt(bx) ?? stage.crestY) - box.y) * 0.5;
          if (!k.inside(bx, by)) return;
          const r = f * h, sm = spark(bx, by, 20, r, 0.008 * h, rand(), false);
          parts.push(k.group(`<path d="${sm[0].join("")}" fill="${cols[2]}"/><path d="${sm[1].join("")}" fill="${cols[1]}"/><path d="${sm[2].join("")}" fill="${cols[0]}"/>`));
        });
      }
      // falling glitter: small four-point stars
      const st = k.spots(port ? 7 : 12, { m: 0.04 * unit, gap: 0.12 * unit }).map(([x, y], i) => {
        const s = (0.012 + 0.01 * rand()) * unit, yy = y + k.idle(0.004, 1, i * 0.17);
        return `<path d="M${r1(x)} ${r1(yy - s)}L${r1(x + 0.28 * s)} ${r1(yy - 0.28 * s)}L${r1(x + s)} ${r1(yy)}L${r1(x + 0.28 * s)} ${r1(yy + 0.28 * s)}L${r1(x)} ${r1(yy + s)}L${r1(x - 0.28 * s)} ${r1(yy + 0.28 * s)}L${r1(x - s)} ${r1(yy)}L${r1(x - 0.28 * s)} ${r1(yy - 0.28 * s)}Z" fill="${cols[i % 3]}"/>`;
      });
      void px;
      return k.defs + k.base(sky) + parts.join("") + k.group(st.join(""));
    },
  });

  // A wrapped present's top edge is the line: polka-dot paper crossed by a ribbon, tied in a bow
  // just under the line, two tails cut in a V.
  add({
    id: "ribbon",
    group: "celebration",
    tags: ["ribbon", "bow", "gift", "present", "wrapping", "birthday", "celebration", "opening"],
    mood: "warm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "ribbon");
      const { pal, box, stage, unit } = k;
      const h = box.h;
      const port = k.shape === "porthole";
      const wrap = pal.dark ? pal.mid : pal.shade;
      const dot = pal.dark ? pal.shade : pal.ground;
      const rib = pal.accent;
      const fold = pal.dark ? pal.ink : pal.mid;
      const S = port ? 0.78 * stage.R : Math.min(h, 0.75 * box.w);
      const cx = stage.cx;
      const top = stage.edgeAt(cx) ?? stage.crestY;
      // polka dots on a regular grid
      const g = 0.11 * S, dr = 0.018 * S, dots = [];
      for (let y = top + 0.5 * g, row = 0; y < box.y + h + g; y += g, row++)
        for (let x = cx - Math.ceil(box.w / g) * g + (row % 2 ? g / 2 : 0); x < box.x + box.w + g; x += g)
          if (k.inside(x, y, -dr)) dots.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(dr)}"/>`);
      // the ribbon across: one band down the middle, one round the box
      const bw = 0.13 * S;
      const w1 = k.wobble(), w2 = k.wobble();
      const vband = `M${r1(cx - bw / 2 + w1(0))} ${r1(box.y - 10)}L${r1(cx + bw / 2 + w1(0.3))} ${r1(box.y - 10)}L${r1(cx + bw / 2 + w1(0.6))} ${r1(box.y + h + 0.05 * k.H)}L${r1(cx - bw / 2 + w1(0.9))} ${r1(box.y + h + 0.05 * k.H)}Z`;
      const hd = port ? 0.62 * h : 0.66 * h;
      const hband = k.ribbon(hd, hd + bw, w1, w2);
      // the bow: two loops with their inner folds, two tails, a knot
      const ky = top + 0.4 * S, sway = k.idle(0.004, 0.5);
      const loop = (s) => {
        const tx = cx + s * 0.6 * S, ty = ky - 0.2 * S;
        return `M${r1(cx)} ${r1(ky)}C${r1(cx + s * 0.08 * S)} ${r1(ky - 0.32 * S)} ${r1(tx + s * 0.05 * S)} ${r1(ty - 0.14 * S)} ${r1(tx)} ${r1(ty)}` +
          `C${r1(tx + s * 0.1 * S)} ${r1(ty + 0.16 * S)} ${r1(cx + s * 0.3 * S)} ${r1(ky + 0.14 * S)} ${r1(cx)} ${r1(ky)}Z`;
      };
      const inner = (s) => {
        const tx = cx + s * 0.42 * S, ty = ky - 0.13 * S;
        return `M${r1(cx + s * 0.04 * S)} ${r1(ky - 0.02 * S)}C${r1(cx + s * 0.1 * S)} ${r1(ky - 0.2 * S)} ${r1(tx)} ${r1(ty - 0.06 * S)} ${r1(tx)} ${r1(ty)}` +
          `C${r1(tx - s * 0.02 * S)} ${r1(ty + 0.06 * S)} ${r1(cx + s * 0.14 * S)} ${r1(ky + 0.01 * S)} ${r1(cx + s * 0.04 * S)} ${r1(ky - 0.02 * S)}Z`;
      };
      const tail = (s) => {
        const ex = cx + s * 0.3 * S + s * sway, ey = ky + 0.5 * S, tw = 0.09 * S;
        // a band from the knot to (ex, ey), its end cut in a V
        const dx = ex - cx, dy = ey - ky, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy * tw / 2, ny = ux * tw / 2;
        return `M${r1(cx + nx)} ${r1(ky + ny)}L${r1(ex + nx)} ${r1(ey + ny)}L${r1(ex - ux * 0.7 * tw)} ${r1(ey - uy * 0.7 * tw)}L${r1(ex - nx)} ${r1(ey - ny)}L${r1(cx - nx)} ${r1(ky - ny)}Z`;
      };
      const knot = k.blob(cx, ky, 0.07 * S, 0.08 * S, { lobes: 3, irregular: 0.06 });
      void unit;
      return k.defs + k.base(wrap) + `<g fill="${dot}">${dots.join("")}</g>` +
        k.layer(hband, rib) + k.layer(vband, rib) +
        k.group(`<path d="${tail(-1)}"/><path d="${tail(1)}"/>`, `fill="${rib}"`) +
        k.group(`<path d="${loop(-1)}" fill="${rib}"/><path d="${loop(1)}" fill="${rib}"/><path d="${inner(-1)}" fill="${fold}"/><path d="${inner(1)}" fill="${fold}"/>`) +
        k.layer(knot, rib);
    },
  });

  // A glass bauble's shoulder is the line: a fluted cap on top, a painted band round the middle
  // with a zigzag and dots.
  add({
    id: "ornament",
    group: "celebration",
    tags: ["christmas", "ornament", "bauble", "holiday", "winter", "gift", "december", "festive"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "ornament");
      const { pal, px, shape } = k;
      const turn = k.idle(0.01, 0.5, -0.25);
      const { Rs, project } = sphereOf(k, 22, 0);
      const P = (lon, lat) => project(lon + (turn / Rs) / RAD, lat);
      const body = pal.mid;
      const band = pal.accent;
      const deco = pal.dark ? pal.ink : pal.ground;
      const capFill = pal.ink;
      const flute = pal.dark ? pal.shade : pal.mid;
      const port = shape === "porthole";
      // band latitudes: around the middle in a porthole, lower on the shoulder under an arc
      const [b0, b1] = port ? [-8, 12] : [34, 50];
      const ring = (lat, a = -180, b = 180, n = 120) => Array.from({ length: n + 1 }, (_, i) => P(a + ((b - a) * i) / n, lat));
      const bandD = `${pl(ring(b1))}Z${pl(ring(b0))}Z`;
      const zig = [];
      for (let i = 0; i <= 96; i++) zig.push(P(-180 + i * 3.75, i % 2 ? b0 + 0.3 * (b1 - b0) : b1 - 0.3 * (b1 - b0)));
      const dots = [];
      for (let lo = -180; lo < 180; lo += 15) {
        for (const la of [b1 + 5, b0 - 5]) {
          const p = P(lo + 7.5, la);
          if (!p.vis || p.z < 0.15) continue;
          const r = 0.022 * Rs * Math.sqrt(p.z);
          dots.push(`<circle cx="${r1(p.x)}" cy="${r1(p.y)}" r="${r1(r)}"/>`);
        }
      }
      // the cap: a short fluted cylinder on the pole, reaching up past the line
      const capLat = 73, capH = 0.45 * Rs; // tall enough to pass the line (the stage clips it)
      const base = ring(capLat, -180, 180, 72).filter((p) => p.vis);
      const xs = base.map((p) => p.x);
      const xl = Math.min(...xs), xr = Math.max(...xs);
      const lower = ring(capLat, -90, 90, 36); // the cap's near half, left to right
      const capD = `${pl(lower)}L${r1(xr)} ${r1(Math.min(...lower.map((p) => p.y)) - capH)}L${r1(xl)} ${r1(Math.min(...lower.map((p) => p.y)) - capH)}Z`;
      const fl = [];
      for (let i = 1; i < 6; i++) {
        const x = xl + ((xr - xl) * i) / 6;
        const yb = lower.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a)).y;
        fl.push(`M${r1(x)} ${r1(yb - 0.012 * Rs)}L${r1(x)} ${r1(yb - capH)}`);
      }
      // scalloped lower edge of the cap
      // a rim at the foot of the cap
      const rimPts = lower.map((p) => [p.x, p.y]);
      const rh = 0.035 * Rs;
      const sc = [`<path d="M${rimPts.map((p) => `${r1(p[0])} ${r1(p[1] - rh)}`).join("L")}L${rimPts.slice().reverse().map((p) => `${r1(p[0])} ${r1(p[1] + 0.3 * rh)}`).join("L")}Z" fill="${band}"/>`];
      const sw = r1(Math.max(1.5, 3 * px));
      return k.defs + k.base(body) +
        `<path d="${bandD}" fill="${band}" fill-rule="evenodd" ${k.cut}/>` +
        `<path d="${runs(zig)}" fill="none" stroke="${deco}" stroke-width="${r1(Math.max(2, 4 * px))}" stroke-linejoin="round"/>` +
        `<g fill="${deco}">${dots.join("")}</g>` +
        k.group(`<path d="${capD}" fill="${capFill}"/><path d="${fl.join("")}" fill="none" stroke="${flute}" stroke-width="${sw}"/>${sc.join("")}`);
    },
  });

  // A pleated paper fan rosette: accordion pleats in two values radiate from a round centre and
  // their tips run along the line, with a small notch between pleats.
  add({
    id: "sunburst",
    group: "celebration",
    tags: ["rosette", "paper fan", "party", "decoration", "festive", "garden party", "wedding", "celebration"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "sunburst");
      const { pal, box, stage } = k;
      const h = box.h;
      const port = k.shape === "porthole";
      const backing = pal.accent;
      const light = pal.dark ? pal.mid : pal.shade, dark = pal.dark ? pal.shade : pal.mid;
      const ox = stage.cx;
      const oy = port ? stage.cy : (stage.edgeAt(stage.cx) ?? stage.crestY) + 0.92 * h;
      const up = k.depthOf(ox, oy);
      const rmax = (port ? 1.05 : 1.3) * up;
      const n = port ? 28 : 40;
      const spin = k.idle(0.004, 0.5) / up; // a slight turn
      const notch = 0.05 * up;
      const tip = (a) => {
        const L = Math.min(toLine(k, ox, oy, a, rmax), rmax);
        return [ox + Math.cos(a) * L, oy + Math.sin(a) * L, L];
      };
      const lightP = [], darkP = [];
      for (let i = 0; i < n; i++) {
        const a0 = -Math.PI / 2 + spin + (i / n) * Math.PI * 2, a1 = a0 + Math.PI / n, a2 = a0 + (2 * Math.PI) / n;
        const p0 = tip(a0), p2 = tip(a2);
        const L1 = Math.min(p0[2], p2[2]) - notch;
        const v = [ox + Math.cos(a1) * L1, oy + Math.sin(a1) * L1];
        lightP.push(`M${r1(ox)} ${r1(oy)}L${r1(p0[0])} ${r1(p0[1])}L${r1(v[0])} ${r1(v[1])}Z`);
        darkP.push(`M${r1(ox)} ${r1(oy)}L${r1(v[0])} ${r1(v[1])}L${r1(p2[0])} ${r1(p2[1])}Z`);
      }
      const cr = 0.2 * up;
      const centre = `<path d="${k.blob(ox, oy, cr, cr, { lobes: 6, irregular: 0.03 })}" fill="${pal.accent}"/>` +
        `<path d="${k.blob(ox, oy, 0.62 * cr, 0.62 * cr, { lobes: 6, irregular: 0.03 })}" fill="${pal.dark ? pal.ink : pal.ground}"/>` +
        `<path d="${k.blob(ox, oy, 0.3 * cr, 0.3 * cr, { lobes: 6, irregular: 0.03 })}" fill="${pal.accent}"/>`;
      return k.defs + k.base(backing) +
        k.group(`<path d="${lightP.join("")}" fill="${light}"/><path d="${darkP.join("")}" fill="${dark}"/>`) +
        k.group(centre);
    },
  });
})();
