// Nature motifs, cut paper: moon, hill, sea, sun. Each is a surface seen at its rim or horizon,
// so the first layer fills the region and its top edge is the stage's line (see index.js).
(() => {
  const { add, kit, r1 } = window.MOTIFS;

  // The moon's limb is the line: grey maria and foreshortened craters on a pale surface.
  add({
    id: "moon",
    group: "nature",
    tags: ["moon", "night", "sky", "space", "dream", "quiet", "fallback"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "moon");
      const { pal, rand, unit } = k;
      const surface = pal.dark ? pal.ink : pal.shade;
      const maria = pal.mid;
      const rim = pal.dark ? pal.shade : pal.ground;
      const drift = k.idle(0.01, 0.5, -0.25); // the surface turns slowly
      // true foreshortening near a huge limb turns features into slivers; soften it so they read
      const squash = (x, y) => { const f = k.fore(x, y); return { ...f, f: 0.45 + 0.55 * f.f }; };
      const big = k.shape === "porthole" ? 1 : 1.5;
      const seas = k.spots(4, { m: 0.06 * unit, gap: 0.5 * unit * big }).map(([x, y]) => {
        const rx = (0.2 + 0.1 * rand()) * unit * big, ry = (0.13 + 0.06 * rand()) * unit * big;
        return k.onSurface(x + drift, y, `<path d="${k.blob(x + drift, y, rx, ry, { lobes: 3, irregular: 0.28, rot: rand() * 3 })}"/>`, squash(x, y));
      });
      const craters = k.spots(9, { m: 0.07 * unit, gap: 0.17 * unit * big }).map(([x, y], i) => {
        const r = (i < 2 ? 0.09 : 0.035 + 0.035 * rand()) * unit * big;
        const X = x + drift;
        return k.onSurface(X, y,
          `<path d="${k.blob(X, y, r, r, { lobes: 4, irregular: 0.05 })}" fill="${rim}"/>` +
          `<path d="${k.blob(X + 0.12 * r, y + 0.12 * r, 0.76 * r, 0.76 * r, { lobes: 3, irregular: 0.05 })}" fill="${maria}"/>`, squash(x, y));
      });
      return k.defs + k.base(surface) + k.group(seas.join(""), `fill="${maria}"`) + k.group(craters.join(""));
    },
  });

  // A hill's crest is the line: a row of round trees just under it, then two nearer hills
  // overlapping in close values, crossed by one thin hedge.
  add({
    id: "hill",
    group: "nature",
    tags: ["hill", "landscape", "countryside", "farm", "field", "outdoors", "walk", "fallback"],
    mood: "calm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "hill");
      const { pal, rand, box, unit } = k;
      const h = box.h;
      const far = pal.mid, near = pal.shade;
      const tree = pal.ink;
      // nearer hills: big slow bumps, each one a single cut sheet
      const amp = (k.shape === "porthole" ? 0.05 : 0.08) * h;
      const r2 = k.roll(amp), w2 = k.wobble();
      const r3 = k.roll(0.8 * amp), w3 = k.wobble();
      const drift = k.idle(0.004, 0.5);
      const hill2 = k.under(0.42 * h, (u) => r2(u + drift / box.w) + w2(u));
      const hill3 = k.under(0.72 * h, (u) => r3(u) + w3(u));
      // one hedge: a thin accent strip along the middle hill's shoulder
      const hedge = k.ribbon(0.5 * h, 0.535 * h, (u) => r2(u + drift / box.w) + w2(u), (u) => r2(u + drift / box.w) + w2(u) * 0.5);
      // the tree row along the crest
      const sway = k.idle(0.003, 1);
      const line = k.curve(0.17 * h);
      const n = k.shape === "porthole" ? 5 : Math.round(box.w / (0.3 * h));
      const trees = [];
      for (let i = 0; i < n; i++) {
        const p = line[Math.round(((i + 0.25 + 0.5 * rand()) / n) * (line.length - 1))];
        if (!k.inside(p[0], p[1], 0.06 * h)) continue;
        const s = (0.09 + 0.05 * rand()) * Math.min(unit, 0.5 * box.w);
        const [x, y] = p;
        trees.push(`<rect x="${r1(x - 0.06 * s)}" y="${r1(y - 0.4 * s)}" width="${r1(0.12 * s)}" height="${r1(0.7 * s)}"/>` +
          `<path d="${k.blob(x + sway, y - 0.85 * s, 0.5 * s, 0.62 * s, { lobes: 3, irregular: 0.08 })}"/>`);
      }
      return k.defs + k.base(far) + k.group(trees.join(""), `fill="${tree}"`) +
        k.layer(hill2, near) + k.layer(hedge, pal.accent) + k.layer(hill3, far);
    },
  });

  // The sea's horizon is the line: a pale far band, swell ribbons growing nearer, a distant sail.
  add({
    id: "sea",
    group: "nature",
    tags: ["sea", "ocean", "water", "coast", "travel", "summer", "horizon", "fallback"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "sea");
      const { pal, rand, box } = k;
      const far = pal.dark ? pal.mid : pal.shade;
      const swell = pal.dark ? pal.shade : pal.mid;
      const foam = pal.dark ? pal.ink : pal.ground;
      const near = swell;
      const h = box.h;
      const out = [];
      const n = 5;
      for (let i = 0; i < n; i++) {
        const d0 = (0.16 + 0.8 * Math.pow(i / n, 1.2)) * h;
        const th = (0.05 + 0.035 * i) * h;
        const waves = 9 - i; // nearer swells are longer
        const ph = rand(), bob = k.idle(0.004, 1, i * 0.2);
        // swells roll sideways, within the idle budget: px of drift turned into a share of one wave
        const shift = k.idle(0.01, 0.5, -0.25) / (box.w / waves);
        // pointed crests, round troughs
        const crest = (u) => bob - (0.45 + 0.05 * i) * th * Math.pow(1 - Math.abs(Math.sin((u * waves + ph + shift) * Math.PI)), 1.6);
        const w = k.wobble();
        out.push(k.layer(k.ribbon(d0, d0 + th, crest, (u) => bob + w(u)), i === n - 1 ? near : swell));
      }
      // a small sail on the far band
      const sx = box.x + box.w * (k.shape === "porthole" ? 0.56 + 0.1 * rand() : 0.62 + 0.2 * rand());
      const pts = k.curve(0.1 * h);
      const p = pts.reduce((a, b) => (Math.abs(b[0] - sx) < Math.abs(a[0] - sx) ? b : a));
      const s = 0.11 * Math.min(box.h, box.w), bx = p[0], by = p[1] + k.idle(0.002, 2);
      const boat =
        `<path d="M${r1(bx - 0.55 * s)} ${r1(by)}L${r1(bx + 0.55 * s)} ${r1(by)}L${r1(bx + 0.38 * s)} ${r1(by + 0.22 * s)}L${r1(bx - 0.4 * s)} ${r1(by + 0.22 * s)}Z" fill="${near}"/>` +
        `<path d="M${r1(bx - 0.05 * s)} ${r1(by - 0.05 * s)}L${r1(bx - 0.05 * s)} ${r1(by - 0.95 * s)}L${r1(bx + 0.45 * s)} ${r1(by - 0.05 * s)}Z" fill="${foam}"/>`;
      return k.defs + k.base(far) + out.join("") + k.group(boat);
    },
  });

  // The sun's rim is the line: one flat disc, two thin cut-paper rings just inside the rim and two
  // low strips of haze across it. Under a flat horizon the sun sits on the line as a
  // half disc.
  add({
    id: "sun",
    group: "nature",
    tags: ["sun", "summer", "morning", "warm", "energy", "start", "fallback"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "sun");
      const { pal, rand, box, stage } = k;
      const h = box.h;
      const disc = pal.accent;
      // the haze: lighter than the disc, and than the shade sky under a flat horizon
      const light = pal.dark ? pal.ink : k.round ? pal.shade : pal.ground;
      const tint = pal.mid; // the rings, close to the disc
      const sky = pal.dark ? pal.shade : pal.ground;
      const pulse = k.idle(0.003, 1); // the rings shimmer in and out
      const out = [k.defs];
      if (k.round) {
        out.push(k.base(disc));
        const g = Math.min(h, k.shape === "porthole" ? 2 * stage.R : h);
        out.push(`<path d="${k.ring(0.045 * g + pulse, 0.06 * g + pulse, k.wobble(), k.wobble())}" fill="${tint}" fill-rule="evenodd" ${k.cut}/>`);
        out.push(`<path d="${k.ring(0.1 * g - pulse, 0.11 * g - pulse, k.wobble(), k.wobble())}" fill="${tint}" fill-rule="evenodd" ${k.cut}/>`);
      } else {
        // a half disc on the line, rings inside its rim
        out.push(k.base(sky === pal.ground ? pal.shade : sky));
        const r = 0.82 * h, ox = stage.cx, oy = stage.crestY;
        const half = (rr, w) => { const pts = []; for (let i = 0; i <= 64; i++) { const a = (i / 64) * Math.PI; pts.push([ox + (rr + w(i / 64)) * Math.cos(a), oy + (rr + w(i / 64)) * Math.sin(a)]); } return `${k.smooth(pts)}Z`; };
        out.push(k.layer(half(r, k.wobble()), disc));
        out.push(`<path d="${half(r - 0.045 * h + pulse, k.wobble())}${half(r - 0.06 * h + pulse, k.wobble())}" fill="${tint}" fill-rule="evenodd" ${k.cut}/>`);
        out.push(`<path d="${half(r - 0.1 * h - pulse, k.wobble())}${half(r - 0.11 * h - pulse, k.wobble())}" fill="${tint}" fill-rule="evenodd" ${k.cut}/>`);
      }
      // haze: two long low strips cut across the lower part, drifting
      const drift = k.idle(0.015, 0.5, -0.25);
      [[0.66, 0.5, 0.035], [0.82, 0.62, 0.042]].forEach(([at, len, th], i) => {
        const hy = box.y + at * h, hw = len * box.w, hx = box.x + box.w * (0.08 + 0.3 * rand()) + drift * (i ? 1 : -0.7);
        out.push(k.layer(k.blob(hx + hw / 2, hy, hw / 2, th * h, { lobes: 2, irregular: 0.1, n: 40 }), light));
      });
      return out.join("");
    },
  });
  // A field's far edge is the line: crop rows parallel to it, thin and packed far off, wide and
  // tufted near, soil between them, flower spikes fanning from the nearest bushes and one lone tree
  // standing in the far rows.
  add({
    id: "field",
    group: "nature",
    tags: ["field", "farm", "harvest", "lavender", "crops", "countryside", "summer", "growth"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "field");
      const { pal, rand, box, unit } = k;
      const h = box.h;
      const soil = pal.shade;
      const crop = pal.mid;
      const bloom = pal.accent;
      const out = [];
      const n = 5;
      const across = Math.min(1.7, box.w / h);
      const depth = (a) => (0.03 + 0.97 * Math.pow(a, 1.7)) * h;
      // one lone tree standing in the far rows, wholly under the line
      const s = 0.2 * Math.min(unit, 0.6 * box.w);
      const treeAt = Math.max(depth(1 / n), 1.75 * s + 0.03 * h);
      const tx = box.x + box.w * (k.shape === "porthole" ? 0.64 : 0.7 + 0.08 * rand());
      const line = k.curve(treeAt, () => 0, 240);
      const [x, y] = line.reduce((m, q) => (Math.abs(q[0] - tx) < Math.abs(m[0] - tx) ? q : m));
      const sway = k.idle(0.003, 1);
      const tree = `<rect x="${r1(x - 0.06 * s)}" y="${r1(y - 0.6 * s)}" width="${r1(0.12 * s)}" height="${r1(0.66 * s)}"/>` +
        `<path d="${k.blob(x + sway, y - 1.05 * s, 0.6 * s, 0.55 * s, { lobes: 3, irregular: 0.1 })}"/>`;
      const treeFill = pal.dark ? pal.ground : pal.ink; // a dark silhouette in every palette
      let planted = false;
      for (let i = 0; i < n; i++) {
        const d0 = depth(i / n), gap = depth((i + 1) / n) - d0;
        const th = 0.7 * gap;
        const tufts = Math.max(3, Math.round((3 + 22 * Math.pow(1 - i / (n - 1), 1.6)) * across));
        const ph = rand();
        const amp = 0.45 * th;
        // rounded bushes: a scalloped top
        const top = (u) => amp * (0.5 - Math.pow(Math.abs(Math.sin((u * tufts + ph) * Math.PI)), 0.5));
        const w = k.wobble(0.5 * k.px * (1 + i));
        if (!planted && d0 > treeAt) { out.push(k.group(tree, `fill="${treeFill}"`)); planted = true; }
        out.push(k.layer(k.ribbon(d0 + 0.5 * amp, d0 + th, top, w), crop));
        if (i < n - 2) continue;
        const spikes = [];
        // flower spikes fanning up from each bush top
        const pts = k.curve(d0, () => 0, 480);
        const at = (x) => pts.reduce((m, q) => (Math.abs(q[0] - x) < Math.abs(m[0] - x) ? q : m));
        const bw = box.w / tufts;
        for (let j = -1; j <= tufts; j++) {
          const u = (j + 0.5 - ph) / tufts;
          const [x, y] = at(box.x + u * box.w);
          const m = Math.max(3, Math.min(7, Math.round(bw / (0.4 * th)))) + Math.round(rand()); // a wider bush, more spikes
          for (let q = 0; q < m; q++) {
            const f = (q / (m - 1) - 0.5) * 2; // -1..1 across the bush
            const len = (0.5 + 0.18 * (1 - Math.abs(f)) + 0.1 * rand()) * th;
            const ang = f * 0.38 + k.idle(0.0035, 1, u * 3 + i * 0.2) / h * 6; // a slight nod in the wind
            const bx = x + f * 0.32 * bw, by = y + 0.3 * amp;
            const sx = bx + Math.sin(ang) * len * 0.55, sy = by - Math.cos(ang) * len * 0.55;
            const rw = Math.max(2.5 * k.px, Math.min(0.13 * len, 0.05 * bw)); // slim spikes, never dots
            spikes.push(`<path d="${k.blob(sx, sy, rw, len * 0.5, { lobes: 4, irregular: 0.08, rot: ang })}"/>`);
          }
        }
        out.push(k.group(spikes.join(""), `fill="${bloom}"`));
      }
      if (!planted) out.push(k.group(tree, `fill="${treeFill}"`));
      return k.defs + k.base(soil) + out.join("");
    },
  });
  // A snowy rise's crest is the line: a dusky far slope, bare trees and a half-buried fence along
  // a ridge under it, then drifts of snow in one pale sheet colour, each lip casting its cut shadow.
  // (The snow can't be paper-white: it would melt into the ground around a porthole.)
  add({
    id: "snow",
    group: "nature",
    tags: ["snow", "winter", "cold", "christmas", "holiday", "december", "frost", "quiet", "landscape"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "snow");
      const { pal, rand, box, unit } = k;
      const h = box.h;
      const far = pal.mid; // the far slope at dusk
      const lit = pal.dark ? pal.ink : pal.shade; // snow
      const dark = pal.dark ? pal.ground : pal.ink; // trees and fence
      const amp = (k.shape === "porthole" ? 0.04 : 0.06) * h;
      const ridgeD = (k.shape === "porthole" ? 0.42 : 0.48) * h;
      const r1o = k.roll(amp), w1 = k.wobble();
      const ridge = (u) => r1o(u) + w1(u);
      // trees and fence posts stand on the ridge, wholly under the line
      const pts = k.curve(ridgeD, ridge, 360);
      const at = (x) => pts.reduce((m, q) => (Math.abs(q[0] - x) < Math.abs(m[0] - x) ? q : m));
      const s = Math.min(ridgeD - amp - 0.04 * h, 0.5 * Math.min(unit, box.w)); // tree height
      const sway = k.idle(0.0025, 1);
      const strokes = [];
      const seg = (x0, y0, x1, y1, w) => strokes.push(`<path d="M${r1(x0)} ${r1(y0)}L${r1(x1)} ${r1(y1)}" stroke-width="${r1(w)}"/>`);
      function branch(x, y, len, ang, w, depth) {
        const x1 = x + Math.sin(ang) * len + (depth < 3 ? sway * (3 - depth) * 0.3 : 0), y1 = y - Math.cos(ang) * len;
        seg(x, y, x1, y1, w);
        if (depth >= 4 || len < 4 * k.px) return;
        const kids = depth === 0 ? 3 : 2;
        for (let i = 0; i < kids; i++) {
          const spread = (i - (kids - 1) / 2) * (0.75 + 0.25 * rand()) + (rand() - 0.5) * 0.3;
          branch(x1, y1, len * (0.62 + 0.12 * rand()), ang + spread * 0.7, w * 0.62, depth + 1);
        }
      }
      const trees = k.shape === "porthole" ? [0.38, 0.6] : [0.22, 0.3, 0.74];
      for (const f of trees) {
        const [x, y] = at(box.x + box.w * (f + 0.04 * (rand() - 0.5)));
        const hh = s * (0.75 + 0.25 * rand());
        const trunk = 0.32 * hh;
        seg(x, y + 0.02 * hh, x, y - trunk, Math.max(3 * k.px, 0.055 * hh));
        branch(x, y - trunk, 0.32 * hh, (rand() - 0.5) * 0.15, Math.max(2.2 * k.px, 0.04 * hh), 1);
      }
      // a fence: posts leaning slightly, two rails following the ridge
      const fence = [];
      const f0 = k.shape === "porthole" ? 0.3 : 0.4, f1 = k.shape === "porthole" ? 0.7 : 0.66;
      const posts = k.shape === "porthole" ? 5 : 6, ph = 0.2 * s;
      const top = [];
      for (let i = 0; i < posts; i++) {
        const [x, y] = at(box.x + box.w * (f0 + (f1 - f0) * (i / (posts - 1))));
        const lean = (rand() - 0.5) * 0.12 * ph;
        top.push([x + lean, y - ph]);
        fence.push(`<path d="M${r1(x - 0.07 * ph)} ${r1(y + 0.1 * ph)}L${r1(x + lean - 0.06 * ph)} ${r1(y - ph)}L${r1(x + lean + 0.06 * ph)} ${r1(y - ph * 1.05)}L${r1(x + 0.07 * ph)} ${r1(y + 0.1 * ph)}Z"/>`);
      }
      const rails = [0.3, 0.68].map((q) => k.smooth(top.map(([x, y], i) => [x, y + q * ph + (i % 2 ? 0.04 : -0.02) * ph])));
      const lineW = Math.max(1.5 * k.px, 0.05 * ph);
      // drifts: the ridge sheet, then a nearer one with a blue hollow under its lip
      const r2 = k.roll(0.8 * amp), w2 = k.wobble();
      const lip2 = (u) => r2(u) + w2(u);
      const r3 = k.roll(0.7 * amp), w3 = k.wobble();
      const lip3 = (u) => r3(u) + w3(u);
      const drift = k.idle(0.004, 0.5);
      const lip2d = (u) => lip2(u + drift / box.w);
      // a thin crease along each drift's lip: light catching it (night: its shadow)
      const crease = pal.dark ? pal.mid : pal.ground;
      const th = 0.016 * h;
      const taper = (u) => th * (0.2 + 0.8 * Math.sin(Math.PI * Math.min(1, Math.max(0, u))));
      const lipLine = (d, lip) => k.ribbon(d + 0.006 * h, d + 0.006 * h, lip, (u) => lip(u) + taper(u));
      // snow falling over the far slope, drifting sideways
      const fall = k.idle(0.012, 0.5), sink = k.idle(0.008, 0.5, 0.25);
      const flakes = k.spots(k.shape === "porthole" ? 12 : 22, {
        m: 0.03 * h, gap: 0.09 * unit,
        ok: (x, y) => k.depthOf(x, y) < ridgeD - 0.6 * amp,
      }).map(([x, y]) => {
        const r = (0.011 + 0.008 * rand()) * unit;
        return `<path d="${k.blob(x + fall, y + sink, r, r, { lobes: 3, irregular: 0.08, n: 12 })}"/>`;
      });
      return k.defs + k.base(far) +
        k.group(strokes.join(""), `stroke="${dark}" stroke-linecap="round" fill="none"`) +
        k.group(flakes.join(""), `fill="${pal.dark ? pal.ink : pal.ground}"`) +
        k.layer(k.under(ridgeD, ridge), lit) +
        k.group(fence.join("") + rails.map((d) => `<path d="${d}" fill="none" stroke="${dark}" stroke-width="${r1(lineW)}"/>`).join(""), `fill="${dark}"`) +
        k.layer(k.under(0.62 * h, lip2d), lit) + k.layer(lipLine(0.62 * h, lip2d), crease) +
        k.layer(k.under(0.85 * h, lip3), lit) + k.layer(lipLine(0.85 * h, lip3), crease);
    },
  });
})();
