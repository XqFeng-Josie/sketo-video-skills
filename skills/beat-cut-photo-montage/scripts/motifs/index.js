// Motif registry and the cut-paper kit every motif draws with.
// Plain browser script: stage.html loads it first; library.mjs and render.mjs also load it in node:vm.
//
// ── Groups and files ───────────────────────────────────────────────────────────────────────────────
// One file per group, motifs/<group>.js, group ids: nature, food, city, work, music, sport, learning,
// celebration. Every file already exists and stage.html already loads it. To add a motif you edit
// only your group's file:
//   1. add({...}) in motifs/<group>.js (see "How to write a motif" below);
//   2. node scripts/library.mjs index        (rewrites assets/library.json; a test compares them)
//   3. node scripts/library.mjs sheet <group> --frame all, then look at .library/<group>*.jpg.
// (A brand-new group file would also need a <script src="motifs/<group>.js"> line in stage.html;
// a test checks that every motifs/*.js file is loaded.)
//
// ── The def ────────────────────────────────────────────────────────────────────────────────────────
//   add({ id, group, tags, mood, tone, draw })
//   id: kebab-case, unique across all groups. group: the file's group id. tags: ≥ 3 plain words an
//   agent would match a topic with. mood: "calm" | "bright" | "warm" | "bold".
//   tone: "light" | "dark": rendered in chalk under the arc, the mass under the line is "light" when
//   its mean OKLCH L is 74 or more (close to the paper), else "dark". The test measures it.
//   draw({ stage, pal, seed, t }) → SVG markup string, called once per frame, t running 0–1 over the
//   shot. It draws the region under the line; the stage clips it to the frame shape.
//
// ── What draw() may read ───────────────────────────────────────────────────────────────────────────
//   stage: W, H, shape ("arc" | "porthole" | "horizon"), cx, cy, R (null on horizon), crestY,
//          edgeAt(x) (the line's y at x; null outside a porthole), box {x, y, w, h} (the region's
//          bounding box). pal: ground, ink, shade, mid, accent (hex), dark (true for night).
//   seed: integer (use k.rand, never Math.random). t: 0–1.
//
// ── How to write a motif ───────────────────────────────────────────────────────────────────────────
//   draw(ctx) {
//     const k = kit(ctx, "<id>");              // always first; "<id>" names the shadow filter
//     const { pal, box, rand } = k;
//     return k.defs                            // ALWAYS include: it holds the shadow filter
//       + k.base(pal.shade)                    // 1st layer fills the region: its top edge IS the line
//       + k.layer(k.under(0.4 * box.h, k.roll(0.06 * box.h)), pal.mid)   // a cut sheet, with shadow
//       + k.group(shapes, `fill="${pal.ink}"`); // several small shapes, one shadow
//   }
//   Kit (k = kit(ctx, id)):
//     defs              <defs> with the drop-shadow filter; cut is its filter="url(#…)" attribute
//     base(fill)        the whole region in one fill (first layer)
//     layer(d, fill)    one path, one shadow;  group(markup, attrs) several shapes, one shadow
//     curve(d, off)     points at depth d (+ off(u) px) under the line: parallel to the arc, flat on a
//                       horizon, a gentle dome in a porthole
//     below(d, off)     everything deeper than d (porthole: the inner disc, concentric)
//     under(d, off)     everything under curve(d, off) down to the bottom (hills, swells, also porthole)
//     ring(d0, d1)      concentric band inside the rim; draw with fill-rule="evenodd"
//     ribbon(d0, d1, top, bot)  a strip between two curves
//     wobble(amp)       seeded hand-cut edge noise u → px (default 0.22% of H); roll(amp) slow bumps
//     spots(n, {m, gap, ok})  seeded points inside the region; inside(x, y, m); depthOf(x, y)
//     fore(x, y), onSurface(x, y, markup)  foreshortening on the surface (sphere or ground)
//     blob(x, y, rx, ry, {lobes, irregular})  an organic closed shape;  smooth(points, closed)
//     idle(amp, cycles, phase)  idle offset in px, amp as a share of H, clamped to 2%
//     rand, t, pal, stage, box, shape, round, px (H / 1080), unit (min of box w, h), W, H, cx, cy, R
//
// ── Style rules (every motif; tests/library.test.mjs checks what it can) ───────────────────────────
//   - the main object is a surface seen at its rim or horizon: its top edge IS the line; the strip
//     under the line differs from the ground by ΔL ≥ 8 in every palette and shape (tested);
//   - flat fills and strokes from the 5 roles only; no gradients (tested);
//   - shadows only through k.defs / k.layer / k.group / k.cut: down-right, blur ≤ 6 px, ink at 18%
//     (dark palettes: the ground at 50%) (tested);
//   - inner edges wobble slightly (k.wobble); idle motion within 2% of H (k.idle);
//   - restrained detail that reads as its object at 1 s, at 9:16, in all 4 palettes incl. night;
//     no glossy, 3D, neon or "AI look".
(() => {
  const MOODS = ["calm", "bright", "warm", "bold"];
  const TONES = ["light", "dark"];
  const defs = new Map();

  function add(def) {
    const bad = [];
    if (typeof def?.id !== "string" || !/^[a-z][a-z0-9-]*$/.test(def.id)) bad.push("id");
    if (typeof def?.group !== "string" || !/^[a-z][a-z0-9-]*$/.test(def.group)) bad.push("group");
    if (!Array.isArray(def?.tags) || !def.tags.length || def.tags.some((t) => typeof t !== "string" || !t)) bad.push("tags");
    if (!MOODS.includes(def?.mood)) bad.push("mood");
    if (!TONES.includes(def?.tone)) bad.push("tone");
    if (typeof def?.draw !== "function") bad.push("draw");
    if (bad.length) throw new Error(`motif ${def?.id ?? "?"}: bad ${bad.join(", ")}`);
    if (defs.has(def.id)) throw new Error(`motif ${def.id} is registered twice`);
    defs.set(def.id, def);
  }

  // Seeded random numbers in [0, 1), for motifs that vary with the shot's seed.
  function rng(seed) {
    let s = (seed >>> 0) ^ 0x9e3779b9;
    return () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let x = Math.imul(s ^ (s >>> 15), 1 | s);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }

  const r1 = (v) => Math.round(v * 10) / 10;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // The house style, in pixels at 1080 high (scaled with the frame, blur capped at 6 px).
  const STYLE = {
    shadow: { dx: 3, dy: 4, blur: 3, opacity: 0.18, darkOpacity: 0.5 },
    wobble: 0.0022, // edge wobble amplitude, share of H
    idle: 0.02, // idle motion budget, share of H
  };

  /** Catmull-Rom through the points as cubic Béziers: a smooth cut line. */
  function smooth(pts, closed = false) {
    const n = pts.length;
    if (n < 3) return `M${pts.map((p) => `${r1(p[0])} ${r1(p[1])}`).join("L")}${closed ? "Z" : ""}`;
    const at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
    let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
    const last = closed ? n : n - 1;
    for (let i = 0; i < last; i++) {
      const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${r1(c1[0])} ${r1(c1[1])} ${r1(c2[0])} ${r1(c2[1])} ${r1(p2[0])} ${r1(p2[1])}`;
    }
    return closed ? `${d}Z` : d;
  }

  /**
   * The kit for one draw call. id names the motif (for unique filter ids).
   * Geometry: the line is the rim of a circle (arc, porthole: centre cx, cy, radius R) or a flat
   * horizon. depth d is measured inward from the line, along the normal.
   */
  function kit({ stage, pal, seed = 0, t = 0 }, id) {
    const rand = rng(seed);
    const { W, H, box, shape } = stage;
    const px = H / 1080; // pixel scale against a 1080-high frame
    const round = shape !== "horizon";
    const { cx, cy } = stage;
    const R = round ? stage.R : Infinity;
    const unit = Math.min(box.w, box.h);
    const bottom = box.y + box.h;
    const fid = `${id}-cut`;
    const sh = STYLE.shadow;
    const filter =
      `<filter id="${fid}" x="-10%" y="-10%" width="130%" height="140%">` +
      `<feDropShadow dx="${r1(sh.dx * px)}" dy="${r1(sh.dy * px)}" stdDeviation="${r1(Math.min(6, sh.blur * px))}" ` +
      `flood-color="${pal.dark ? pal.ground : pal.ink}" flood-opacity="${pal.dark ? sh.darkOpacity : sh.opacity}"/></filter>`;
    const cut = `filter="url(#${fid})"`;

    // A smooth seeded wobble along u in [0, 1] (amplitude in px): sum of three sines.
    function wobble(amp = STYLE.wobble * H) {
      const w = [0, 1, 2].map((i) => ({ f: Math.round([2, 7, 17][i] + rand() * [2, 4, 6][i]), p: rand() * Math.PI * 2, a: [0.55, 0.3, 0.15][i] }));
      return (u) => amp * w.reduce((s, c) => s + c.a * Math.sin(c.f * u * Math.PI * 2 + c.p), 0);
    }

    // A slow roll along u (1-3 bumps across the region), for contours and swells; amplitude in px.
    function roll(amp) {
      const a = { f: 1 + Math.round(rand()), p: rand() * Math.PI * 2 }, b = { f: 3 + Math.round(rand()), p: rand() * Math.PI * 2 };
      return (u) => amp * (0.7 * Math.sin(a.f * u * Math.PI * 2 + a.p) + 0.3 * Math.sin(b.f * u * Math.PI * 2 + b.p));
    }

    // Position u in [0, 1] across the region, for a point at x.
    const uOf = (x) => (x - box.x) / box.w;

    /**
     * Points across the region at depth d + off(u) (off: px, positive goes deeper), for rows,
     * swells and bands. Arc: parallel to the line, along its normal. Horizon: flat. Porthole: a
     * gentle dome under the circle's top (radius 1.6 R), across the full box, clipped by the circle.
     */
    function curve(d, off = () => 0, steps = 72) {
      const pts = [];
      if (shape === "porthole") {
        const Rd = 1.6 * R;
        for (let i = 0; i <= steps; i++) {
          const x = box.x - 0.02 * box.w + (i / steps) * 1.04 * box.w;
          pts.push([x, stage.crestY + d + Rd - Math.sqrt(Rd * Rd - (x - cx) ** 2) + off(uOf(x))]);
        }
        return pts;
      }
      const pad = 0.02 * W;
      for (let i = 0; i <= steps; i++) {
        const x = box.x - pad + (i / steps) * (box.w + 2 * pad);
        const u = uOf(x);
        if (!round) {
          pts.push([x, stage.crestY + d + off(u)]);
          continue;
        }
        // the depth-d point above x, then pushed by off(u) along the rim's normal
        const r = R - d - off(u);
        const y0 = cy - Math.sqrt(Math.max(0, (R - d) ** 2 - (x - cx) ** 2));
        const nx = x - cx, ny = y0 - cy, len = Math.hypot(nx, ny) || 1;
        pts.push([cx + (nx / len) * r, cy + (ny / len) * r]);
      }
      return pts;
    }

    /**
     * Closed path: everything deeper than d + off(u). Arc and horizon: down to the bottom of the
     * region. Porthole: the inner disc of radius R - d (u runs once round it).
     */
    function below(d, off = () => 0, steps = 96) {
      if (shape === "porthole") {
        const pts = [];
        for (let i = 0; i < steps; i++) {
          const a = (i / steps) * Math.PI * 2, r = R - d - off(i / steps);
          pts.push([cx + r * Math.cos(a), cy - r * Math.sin(a)]);
        }
        return smooth(pts, true);
      }
      return under(d, off, steps);
    }

    /** Closed path: everything under curve(d, off), down to the bottom (porthole too: a hill or a swell). */
    function under(d, off = () => 0, steps = 96) {
      const pts = curve(d, off, steps);
      const yb = bottom + 0.05 * H;
      const a = pts[0], b = pts[pts.length - 1];
      return `${smooth(pts)}L${r1(b[0])} ${r1(yb)}L${r1(a[0])} ${r1(yb)}Z`;
    }

    /** Closed path (fill-rule evenodd): the ring between depth d0 and d1, concentric with the line. */
    const ring = (d0, d1, w0, w1) => `${below(d0, w0)}${below(d1, w1)}`;

    /** Closed path: a ribbon between depth d0 + top(u) and depth d1 + bot(u). */
    function ribbon(d0, d1, top = () => 0, bot = () => 0, steps) {
      const a = curve(d0, top, steps);
      const b = curve(d1, bot, steps).reverse();
      return `${smooth(a)}L${r1(b[0][0])} ${r1(b[0][1])}${smooth(b).replace(/^M[^C]*/, "")}Z`;
    }

    /** Is (x, y) inside the region, at least m px from its edges? */
    function inside(x, y, m = 0) {
      if (round) {
        const rho = Math.hypot(x - cx, y - cy);
        if (rho > R - m) return false;
      } else if (y < stage.crestY + m) return false;
      if (shape === "porthole") return true;
      return x >= box.x + m && x <= box.x + box.w - m && y <= bottom - m;
    }

    /** Depth of (x, y) below the line, in px (negative above it). */
    const depthOf = (x, y) => (round ? R - Math.hypot(x - cx, y - cy) : y - stage.crestY);

    /**
     * Seeded spots spread over the region: n points at least gap px apart, at least m px inside
     * (and only where `ok(x, y)`). Fewer come back if they don't fit.
     */
    function spots(n, { m = 0, gap = 0, ok = () => true, tries = 400 } = {}) {
      const out = [];
      for (let k = 0; k < tries && out.length < n; k++) {
        const x = box.x + rand() * box.w, y = box.y + rand() * box.h;
        if (!inside(x, y, m) || !ok(x, y)) continue;
        if (out.some((p) => Math.hypot(p[0] - x, p[1] - y) < gap)) continue;
        out.push([x, y]);
      }
      return out;
    }

    /**
     * Foreshortening at (x, y) on the surface: f is how much a round feature squashes along the
     * normal (1 = seen face on), deg the rotation that puts an ellipse's ry along the normal.
     */
    function fore(x, y) {
      if (!round) return { f: 0.18 + 0.82 * clamp(depthOf(x, y) / box.h, 0, 1), deg: 0 };
      const rho = Math.hypot(x - cx, y - cy);
      const a = Math.atan2(y - cy, x - cx);
      return { f: Math.sqrt(Math.max(0.03, 1 - (rho / R) ** 2)), deg: (a * 180) / Math.PI - 90 };
    }

    /** An organic closed blob around (x, y): radii rx, ry, lobes bumps, irregularity 0-1. */
    function blob(x, y, rx, ry, { lobes = 5, irregular = 0.25, n = 28, rot = 0 } = {}) {
      const ph = [rand() * 6.28, rand() * 6.28, rand() * 6.28];
      const k2 = lobes + 2 + Math.floor(rand() * 3);
      const pts = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const s = 1 + irregular * (0.6 * Math.sin(lobes * a + ph[0]) + 0.3 * Math.sin(k2 * a + ph[1]) + 0.1 * Math.sin(2 * a + ph[2]));
        const ex = rx * s * Math.cos(a), ey = ry * s * Math.sin(a);
        pts.push([x + ex * Math.cos(rot) - ey * Math.sin(rot), y + ex * Math.sin(rot) + ey * Math.cos(rot)]);
      }
      return smooth(pts, true);
    }

    /** Wrap markup so that it lies on the surface at (x, y): squashed along the normal. */
    const onSurface = (x, y, markup, f = fore(x, y)) =>
      `<g transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(f.deg)}) scale(1 ${Math.round(f.f * 1000) / 1000}) rotate(${r1(-f.deg)}) translate(${r1(-x)} ${r1(-y)})">${markup}</g>`;

    /** Idle offset: amp (share of H, clamped to the 2% budget) along a slow sine through t. */
    const idle = (amp, cycles = 0.5, phase = 0) => clamp(amp, -STYLE.idle, STYLE.idle) * H * Math.sin((t * cycles + phase) * Math.PI * 2);

    /** The first layer: the whole region in one fill (its top edge is the stage's line). */
    const base = (fill) => `<rect x="${r1(box.x - 4)}" y="${r1(box.y - 4)}" width="${r1(box.w + 8)}" height="${r1(box.h + 8)}" fill="${fill}"/>`;

    /** One cut-paper layer: a flat fill with the drop shadow. */
    const layer = (d, fill, extra = "") => `<path d="${d}" fill="${fill}" ${cut}${extra ? ` ${extra}` : ""}/>`;

    /** Several shapes cut from one sheet: one shadow for the group. */
    const group = (inner, extra = "") => `<g ${cut}${extra ? ` ${extra}` : ""}>${inner}</g>`;

    return {
      rand, t, pal, stage, box, shape, round, px, unit, H, W, cx, cy, R, bottom,
      defs: `<defs>${filter}</defs>`, cut, base, layer, group, wobble, roll, curve, below, under, ring, ribbon,
      inside, depthOf, spots, fore, blob, onSurface, idle, smooth, uOf,
    };
  }

  window.MOTIFS = {
    add,
    get: (id) => defs.get(id),
    has: (id) => defs.has(id),
    list: () => [...defs.values()],
    rng,
    r1,
    clamp,
    smooth,
    kit,
    STYLE,
  };
})();
