// Music and events motifs (group "music"), cut paper. Each is a surface seen at its rim: the first layer fills the
// region and its top edge is the stage's line. How to write one: the header of motifs/index.js.
(() => {
  const { add, kit, r1, clamp } = window.MOTIFS;
  const DEG = 180 / Math.PI;

  // A sampler on a row of curve points: y and tangent angle (deg) at x.
  function track(pts) {
    return (x) => {
      let i = 1;
      while (i < pts.length - 1 && pts[i][0] < x) i++;
      const a = pts[i - 1], b = pts[i];
      const f = clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1);
      return { x, y: a[1] + f * (b[1] - a[1]), deg: Math.atan2(b[1] - a[1], b[0] - a[0]) * DEG };
    };
  }

  // A rounded rect hanging from p along its normal (local y points into the region).
  const hang = (p, w, l, r, dy = 0) =>
    `<rect x="${r1(-w / 2)}" y="${r1(dy)}" width="${r1(w)}" height="${r1(l)}" rx="${r1(r)}" transform="translate(${r1(p.x)} ${r1(p.y)}) rotate(${r1(p.deg)})"/>`;

  // A hand-cut circle.
  const disc = (k, x, y, r, irregular = 0.01) => k.blob(x, y, r, r, { lobes: 5, irregular, n: 44 });

  // Scale for a motif: the region's depth, or most of the radius in a porthole.
  const scaleOf = (k) => (k.shape === "porthole" ? 0.9 * k.R : k.box.h);

  // Points on the rim at depth d, tangent-aligned (local y points inward), about `gap` px apart.
  // Round shapes: polar around the line's centre (a porthole goes all the way round); horizon: flat.
  function rimPoints(k, d, gap, phase = 0) {
    const out = [];
    const { box, stage } = k;
    if (!k.round) {
      const n = Math.max(2, Math.round(box.w / gap));
      for (let i = 0; i < n; i++) out.push({ x: box.x + ((i + 0.5 + phase) / n) * box.w, y: stage.crestY + d, deg: 0 });
      return out;
    }
    const r = k.R - d;
    const step = gap / r;
    const full = k.shape === "porthole";
    const n = full ? Math.max(6, Math.round((2 * Math.PI) / step)) : Math.ceil(Math.PI / step);
    const da = full ? (2 * Math.PI) / n : step;
    for (let i = -n; i <= n; i++) {
      if (full && (i < 0 || i >= n)) continue;
      const a = Math.PI / 2 + (i + phase) * da;
      const x = k.cx + r * Math.cos(a), y = k.cy - r * Math.sin(a);
      if (!full && (x < box.x - gap || x > box.x + box.w + gap || y > k.bottom + gap)) continue;
      out.push({ x, y, deg: 90 - a * DEG });
    }
    return out;
  }

  // A drum seen side-on: the top hoop is the line, a coloured shell with chrome lugs and tension
  // rods, the bottom hoop low in the frame.
  add({
    id: "drum",
    group: "music",
    tags: ["drum", "music", "band", "rhythm", "beat", "concert", "percussion", "parade"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "drum");
      const { pal, box, rand } = k;
      const g = scaleOf(k);
      const hoop = pal.ink, shell = pal.accent, metal = pal.dark ? pal.ink : pal.ground;
      const floor = pal.dark ? pal.mid : pal.shade;
      const th = 0.075 * g;
      const low = (k.shape === "porthole" ? 1.35 : 0.8) * g;
      const out = [k.defs, k.base(hoop)];
      out.push(k.layer(k.under(th, k.wobble()), shell));
      // a thin wrap stripe round the shell
      out.push(k.layer(k.ribbon(0.2 * g, 0.235 * g, k.wobble(), k.wobble()), pal.mid));
      out.push(k.layer(k.under(low, k.wobble()), hoop));
      out.push(k.layer(k.under(low + th, k.wobble()), floor));
      // rods and lugs, one sheet of chrome
      const drift = k.idle(0.004, 0.5, -0.25);
      const top = track(k.curve(0.5 * th, undefined, 144));
      const mid = track(k.curve(0.5 * low, undefined, 144));
      const gap = 0.42 * g, n = Math.max(3, Math.round(box.w / gap));
      const ph = rand();
      const parts = [];
      for (let i = 0; i < n; i++) {
        const x = box.x + ((i + ph) / n) * box.w + drift;
        const p0 = { ...top(x), deg: 0 }, pm = { ...mid(x), deg: 0 };
        if (!k.inside(pm.x, pm.y, 0.04 * g)) continue;
        const len = pm.y - p0.y;
        parts.push(hang(p0, 0.022 * g, 2 * len, 0.011 * g));
        parts.push(hang(pm, 0.085 * g, 0.24 * g, 0.03 * g, -0.12 * g));
      }
      out.push(k.group(parts.join(""), `fill="${metal}"`));
      return out.join("");
    },
  });

  // A speaker seen face-on: the cabinet's edge is the line; the cone, its rolled surround and the
  // dust cap pulse gently. Porthole: the whole driver, its frame ring is the line.
  add({
    id: "speaker",
    group: "music",
    tags: ["speaker", "music", "sound", "party", "loud", "bass", "audio", "festival"],
    mood: "bold",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "speaker");
      const { pal, box, stage } = k;
      const cab = pal.dark ? pal.mid : pal.ink;
      const trim = pal.dark ? pal.ink : pal.ground;
      const surround = pal.dark ? pal.ground : pal.mid;
      const roll = pal.dark ? pal.mid : pal.shade;
      const cone = pal.shade;
      const ridge = pal.dark ? pal.ink : pal.ground;
      const cap = pal.accent;
      let ox, oy, Rs;
      if (k.shape === "porthole") {
        ox = stage.cx; oy = stage.cy; Rs = 0.84 * k.R;
      } else {
        Rs = Math.min(0.72 * box.h, 0.44 * box.w);
        ox = stage.cx; oy = stage.crestY + 0.06 * box.h + Rs;
      }
      const pulse = k.idle(0.006, 2);
      const out = [k.defs, k.base(cab)];
      const ringPath = (r0, r1_) => `${disc(k, ox, oy, r0, 0.004)}${disc(k, ox, oy, r1_, 0.004)}`;
      // screws on the cabinet / frame
      const screws = [];
      const sr = k.shape === "porthole" ? 0.92 * k.R : Rs * 1.16;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const x = ox + sr * Math.cos(a), y = oy - sr * Math.sin(a);
        if (k.inside(x, y, 0.04 * Rs)) screws.push(`<path d="${disc(k, x, y, 0.035 * Rs)}"/>`);
      }
      if (screws.length) out.push(k.group(screws.join(""), `fill="${trim}"`));
      out.push(`<path d="${ringPath(Rs + 0.035 * Rs, Rs)}" fill="${trim}" fill-rule="evenodd" ${k.cut}/>`);
      out.push(k.layer(disc(k, ox, oy, Rs, 0.004), surround));
      out.push(`<path d="${ringPath(0.9 * Rs + 0.3 * pulse, 0.84 * Rs + 0.3 * pulse)}" fill="${roll}" fill-rule="evenodd" ${k.cut}/>`);
      out.push(k.layer(disc(k, ox, oy, 0.76 * Rs + 0.5 * pulse, 0.004), cone));
      out.push(k.layer(disc(k, ox, oy, 0.36 * Rs + pulse, 0.006), cap));
      // a cut sheen on the dust cap's dome
      out.push(k.layer(k.blob(ox - 0.14 * Rs, oy - 0.16 * Rs, 0.1 * Rs, 0.045 * Rs, { lobes: 2, irregular: 0.05, rot: -0.6 }), ridge));
      return out.join("");
    },
  });

  // A stage: the proscenium's curve is the line; a scalloped valance, curtains drawn aside with
  // their folds, the dark backstage between them, and the stage's curved front edge with footlights.
  add({
    id: "stage",
    group: "music",
    tags: ["stage", "theatre", "concert", "show", "performance", "event", "curtain", "premiere"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "stage");
      const { pal, box, stage } = k;
      const g = scaleOf(k);
      const port = k.shape === "porthole";
      const curtain = pal.accent, fold = pal.mid;
      const back = pal.dark ? pal.ground : pal.ink;
      const floor = pal.dark ? pal.mid : pal.shade;
      const apron = pal.dark ? pal.shade : pal.ink;
      const hood = pal.dark ? pal.ground : pal.ink;
      const lamp = pal.dark ? pal.ink : pal.ground;
      const dv = (port ? 0.42 : 0.2) * g; // valance bottom
      const fb = (port ? 1.2 : 0.7) * g; // floor's back edge (curtain foot)
      const ff = (port ? 1.5 : 0.86) * g; // floor's front edge
      const out = [k.defs, k.base(curtain)];
      // folds: vertical strips, tapered, from behind the valance to the floor
      const topT = track(k.curve(0.6 * dv, undefined, 144)), botT = track(k.curve(fb + 0.02 * g, undefined, 144));
      const sway = k.idle(0.003, 0.5);
      const step = (port ? 0.16 : 0.2) * g;
      const n = Math.round(box.w / step);
      const folds = [];
      for (let i = 0; i <= n; i++) {
        const x = box.x + (i / n) * box.w + (k.rand() - 0.5) * 0.2 * step;
        const yT = topT(x).y, yB = botT(x).y, w = 0.18 * step;
        folds.push(`<path d="M${r1(x - w / 2)} ${r1(yT)}L${r1(x + w / 2)} ${r1(yT)}L${r1(x + 0.8 * w + sway)} ${r1(yB)}L${r1(x - 0.8 * w + sway)} ${r1(yB)}Z"/>`);
      }
      out.push(k.group(folds.join(""), `fill="${fold}"`));
      // the backstage between the curtains, widening toward the floor (tied-back drapes)
      const open = k.idle(0.004, 0.5, 0.25);
      const g0 = (port ? 0.06 : 0.05) * g, g1 = port ? 0.5 * g : Math.min(0.3 * box.w, 1.05 * g);
      const left = [], right = [];
      const yA = track(k.curve(0.5 * dv))(stage.cx).y, yB = track(k.curve(fb + 0.02 * g))(stage.cx).y;
      for (let i = 0; i <= 24; i++) {
        const v = i / 24;
        // nearly straight drapes, pinched in at the tie-backs
        const y = yA + v * (yB - yA), wv = g1 * (0.8 + 0.2 * Math.sqrt(v) - 0.05 * Math.exp(-(((v - 0.62) / 0.16) ** 2))) + open;
        left.push([stage.cx - wv, y]); right.push([stage.cx + wv, y]);
      }
      out.push(k.layer(`${k.smooth(left)}L${r1(right[24][0])} ${r1(right[24][1])}${k.smooth([...right].reverse()).replace(/^M[^C]*/, "")}Z`, back));
      // floor, its curved front edge, the apron face
      out.push(k.layer(k.under(fb, k.wobble()), floor));
      // a pool of light on the boards
      const pool = track(k.curve(0.5 * (fb + ff)))(stage.cx);
      out.push(k.layer(k.blob(stage.cx, pool.y, 0.5 * g1 + g0, 0.22 * (ff - fb), { lobes: 2, irregular: 0.04, n: 36 }), lamp));
      out.push(k.layer(k.under(ff, k.wobble()), apron));
      // footlights along the front edge
      const lip = track(k.curve(ff - 0.004 * g, undefined, 144));
      const fl = [];
      const m = Math.max(4, Math.round(box.w / ((port ? 0.22 : 0.3) * g)));
      for (let i = 0; i < m; i++) {
        const p = lip(box.x + ((i + 0.5) / m) * box.w);
        if (!k.inside(p.x, p.y, 0.03 * g)) continue;
        const a = 0.055 * g, b = 0.045 * g;
        const tf = `transform="translate(${r1(p.x)} ${r1(p.y)}) rotate(${r1(p.deg)})"`;
        fl.push(`<path d="M${r1(-a)} 0A${r1(a)} ${r1(b)} 0 0 1 ${r1(a)} 0Z" fill="${hood}" ${tf}/>`);
        fl.push(`<path d="M${r1(-0.55 * a)} 0A${r1(0.55 * a)} ${r1(0.5 * b)} 0 0 1 ${r1(0.55 * a)} 0Z" fill="${lamp}" ${tf}/>`);
      }
      out.push(k.group(fl.join("")));
      // the valance: scalloped swags under the line, trimmed with a thin band
      const sc = Math.max(3, Math.round(box.w / ((port ? 0.45 : 0.6) * g)));
      const swag = (u) => 0.1 * g * Math.sin(Math.PI * ((u * sc) % 1));
      const w1 = k.wobble();
      out.push(k.layer(k.ribbon(-0.05 * g, dv, () => 0, (u) => swag(u) + w1(u)), curtain));
      out.push(k.layer(k.ribbon(dv - 0.03 * g, dv, (u) => swag(u) + w1(u), (u) => swag(u) + w1(u)), fold));
      return out.join("");
    },
  });

  // Balloons: the line is the top of one big balloon; a bunch of smaller ones crowd in front, a
  // flat cut sheen near the big one's rim. They bob.
  add({
    id: "balloon",
    group: "music",
    tags: ["balloon", "party", "birthday", "celebration", "kids", "fun", "event", "surprise"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "balloon");
      const { pal, box, rand } = k;
      const g = scaleOf(k);
      const port = k.shape === "porthole";
      const big = pal.mid;
      const sheen = pal.dark ? pal.ink : pal.ground;
      const out = [k.defs, k.base(big)];
      // the sheen: a tapered crescent just inside the rim, left of centre
      const u0 = port ? 0.24 : 0.2, u1 = port ? 0.44 : 0.4;
      const taper = (u) => (u <= u0 || u >= u1 ? 0 : Math.sin((Math.PI * (u - u0)) / (u1 - u0)));
      const d0 = 0.07 * g, th = 0.05 * g;
      const a = k.curve(d0, undefined, 144).filter((p) => k.uOf(p[0]) > u0 && k.uOf(p[0]) < u1);
      const b = k.curve(d0, (u) => th * taper(u), 144).filter((p) => k.uOf(p[0]) > u0 && k.uOf(p[0]) < u1).reverse();
      if (a.length > 3) out.push(k.layer(`${k.smooth(a)}L${r1(b[0][0])} ${r1(b[0][1])}${k.smooth(b).replace(/^M[^C]*/, "")}Z`, sheen));
      // the crowd in front
      const fills = pal.dark ? [pal.accent, pal.ink, pal.shade, pal.accent] : [pal.accent, pal.shade, pal.ink, pal.accent];
      // whole small balloons, tops well under the line, knots and strings showing
      const s = port ? 0.36 * g : Math.min(0.23 * g, 0.11 * box.w);
      const spots = port
        ? [[0.3, 0.5], [0.5, 0.42], [0.7, 0.52]]
        : box.w / box.h > 2.2
          ? [[0.2, 0.56], [0.28, 0.44], [0.36, 0.6], [0.66, 0.5], [0.74, 0.4], [0.82, 0.56]]
          : [[0.16, 0.5], [0.38, 0.62], [0.66, 0.46], [0.86, 0.6]];
      spots.forEach(([fx, fd], i) => {
        const x = box.x + (fx + (rand() - 0.5) * 0.03) * box.w;
        const yl = track(k.curve(fd * (port ? 2 * k.R : g)))(x).y + k.idle(0.006, 1, i * 0.27);
        const rx = s * (0.8 + 0.2 * rand()), ry = 1.18 * rx;
        const pts = [];
        for (let j = 0; j < 40; j++) {
          const t = (j / 40) * Math.PI * 2, sy = Math.sin(t);
          pts.push([x + rx * Math.cos(t) * (sy > 0 ? 1 - 0.18 * sy * sy : 1), yl + ry * sy * (sy > 0 ? 1.08 : 1)]);
        }
        const knotY = yl + 1.08 * ry;
        const knot = `<path d="M${r1(x)} ${r1(knotY - 0.02 * rx)}L${r1(x + 0.09 * rx)} ${r1(knotY + 0.1 * rx)}L${r1(x - 0.09 * rx)} ${r1(knotY + 0.1 * rx)}Z"/>`;
        const str = `<path d="M${r1(x)} ${r1(knotY + 0.1 * rx)}C${r1(x + 0.15 * rx)} ${r1(knotY + 0.6 * rx)} ${r1(x - 0.15 * rx)} ${r1(knotY + 1.1 * rx)} ${r1(x + 0.05 * rx)} ${r1(knotY + 1.8 * rx)}" fill="none" stroke="${pal.ink}" stroke-width="${r1(2 * k.px)}"/>`;
        const shine = `<path d="${k.blob(x - 0.45 * rx, yl - 0.45 * ry, 0.09 * rx, 0.2 * ry, { lobes: 2, irregular: 0.05, rot: 0.6 })}" fill="${sheen}"/>`;
        out.push(k.group(`<path d="${k.smooth(pts, true)}"/>${knot}${str}${shine}`, `fill="${fills[i % fills.length]}"`));
      });
      return out.join("");
    },
  });

  // A stage microphone: the top of its round grille head is the line, against a warm backdrop. The
  // grille is a lattice of small cut holes following the ball, a ring band under it and, where the
  // region is deep enough, the top of the handle. It tilts a hair.
  add({
    id: "microphone",
    group: "music",
    tags: ["microphone", "mic", "singing", "podcast", "interview", "karaoke", "voice", "concert"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "microphone");
      const { pal, box, stage } = k;
      const back = pal.accent;
      const head = pal.dark ? pal.mid : pal.shade;
      const hole = pal.dark ? pal.shade : pal.mid;
      const band = pal.dark ? pal.ink : pal.mid;
      const body = pal.dark ? pal.ground : pal.ink;
      let ox, oy, Rh;
      if (k.shape === "porthole") {
        Rh = 0.5 * k.R; ox = stage.cx; oy = stage.crestY + Rh;
      } else {
        Rh = Math.min(0.38 * box.h, 0.26 * box.w); ox = stage.cx; oy = stage.crestY + Rh;
      }
      const tilt = (k.idle(0.01, 0.5) / k.H) * 120; // about a degree
      const rot = (m) => `<g transform="rotate(${r1(tilt)} ${r1(ox)} ${r1(oy)})">${m}</g>`;
      const out = [k.defs, k.base(back)];
      // handle and band first, the head over them
      const hy = oy + 1.0 * Rh, hb = oy + 3.4 * Rh;
      const handle = `<path d="M${r1(ox - 0.46 * Rh)} ${r1(hy)}L${r1(ox + 0.46 * Rh)} ${r1(hy)}L${r1(ox + 0.3 * Rh)} ${r1(hb)}L${r1(ox - 0.3 * Rh)} ${r1(hb)}Z"/>`;
      out.push(k.group(rot(handle), `fill="${body}"`));
      const by0 = oy + 0.8 * Rh, by1 = oy + 1.18 * Rh;
      const ring = `<path d="M${r1(ox - 0.66 * Rh)} ${r1(by0)}L${r1(ox + 0.66 * Rh)} ${r1(by0)}L${r1(ox + 0.54 * Rh)} ${r1(by1)}Q${r1(ox)} ${r1(by1 + 0.08 * Rh)} ${r1(ox - 0.54 * Rh)} ${r1(by1)}Z"/>`;
      out.push(k.group(rot(ring), `fill="${band}"`));
      out.push(k.layer(disc(k, ox, oy, Rh, 0.003), head));
      // the mesh: diamonds on a lat/lon lattice over the ball, shrinking toward the rim
      const holes = [];
      const step = 8 * (Math.PI / 180), a = 0.38 * Rh * step;
      for (let lat = -84; lat <= 84; lat += 8) for (let lon = -84; lon <= 84; lon += 8) {
        const la = lat * (Math.PI / 180) + 0.5 * step * ((lon / 8) % 2 ? 1 : 0), lo = lon * (Math.PI / 180);
        const cl = Math.cos(la), z = cl * Math.cos(lo);
        if (z < 0.18) continue;
        const x = ox + Rh * cl * Math.sin(lo), y = oy - Rh * Math.sin(la);
        const w = a * Math.cos(lo), h = a * Math.cos(la);
        holes.push(`M${r1(x)} ${r1(y - h)}L${r1(x + w)} ${r1(y)}L${r1(x)} ${r1(y + h)}L${r1(x - w)} ${r1(y)}Z`);
      }
      out.push(rot(`<path d="${holes.join("")}" fill="${hole}"/>`));
      // a thin seam round the ball's widest part
      out.push(rot(`<path d="M${r1(ox - Rh)} ${r1(oy)}A${r1(Rh)} ${r1(0.16 * Rh)} 0 0 0 ${r1(ox + Rh)} ${r1(oy)}" fill="none" stroke="${band}" stroke-width="${r1(0.035 * Rh)}"/>`));
      return out.join("");
    },
  });

  // A tambourine seen face-on: its wooden rim is the line, pairs of jingles in slots round the rim,
  // a few tacks, the skin inside. The jingles shiver.
  add({
    id: "tambourine",
    group: "music",
    tags: ["tambourine", "music", "folk", "dance", "rhythm", "festival", "percussion", "band"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "tambourine");
      const { pal } = k;
      const g = scaleOf(k);
      const port = k.shape === "porthole";
      const rim = pal.accent, slot = pal.dark ? pal.ground : pal.ink;
      const jingle = pal.dark ? pal.ink : pal.ground, skin = pal.dark ? pal.shade : pal.shade;
      const edge = pal.mid;
      const th = (port ? 0.26 : 0.3) * g;
      const out = [k.defs, k.base(rim)];
      out.push(k.layer(k.below(th, k.wobble()), edge));
      out.push(k.layer(k.below(th + 0.025 * g, k.wobble()), skin));
      const sw = 0.8 * th, sh = 0.56 * th;
      const pts = rimPoints(k, 0.5 * th, port ? 0.75 * th : 1.9 * th, 0.5);
      const slots = [], discs = [], tacks = [];
      pts.forEach((p, i) => {
        const tf = `transform="translate(${r1(p.x)} ${r1(p.y)}) rotate(${r1(p.deg)})"`;
        slots.push(`<rect x="${r1(-sw / 2)}" y="${r1(-sh / 2)}" width="${r1(sw)}" height="${r1(sh)}" rx="${r1(0.25 * sh)}" ${tf}/>`);
        const jr = 0.4 * sh, sh2 = k.idle(0.0025, 6, i * 0.37);
        discs.push(`<g ${tf}><circle cx="${r1(-0.48 * jr + sh2)}" cy="0" r="${r1(jr)}" fill="${jingle}"/>` +
          `<circle cx="${r1(0.48 * jr - sh2)}" cy="0" r="${r1(jr)}" fill="${jingle}" stroke="${edge}" stroke-width="${r1(1.5 * k.px)}"/>` +
          `<rect x="${r1(-0.52 * sw)}" y="${r1(-0.06 * jr)}" width="${r1(1.04 * sw)}" height="${r1(0.12 * jr)}" fill="${slot}"/></g>`);
      });
      // tacks between the slots
      rimPoints(k, 0.5 * th, port ? 0.75 * th : 1.9 * th, 0).forEach((p) => {
        if (k.inside(p.x, p.y, 0.02 * g)) tacks.push(`<circle cx="${r1(p.x)}" cy="${r1(p.y)}" r="${r1(0.045 * th)}"/>`);
      });
      out.push(k.group(slots.join(""), `fill="${slot}"`));
      out.push(k.group(discs.join("")));
      out.push(`<g fill="${edge}">${tacks.join("")}</g>`);
      return out.join("");
    },
  });
})();
