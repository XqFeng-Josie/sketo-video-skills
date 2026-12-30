// Food and drink motifs (group "food"), cut paper. Each is a surface seen at its rim: the first layer fills the
// region and its top edge is the stage's line. How to write one: the header of motifs/index.js.
(() => {
  const { add, kit, r1 } = window.MOTIFS;

  // A size for rim bands: the region's height, or the porthole's diameter.
  const span = (k) => (k.shape === "porthole" ? Math.min(k.box.h, 2 * k.stage.R) : k.box.h);

  // The middle of the surface: the porthole's centre, else low in the middle of the region.
  const middle = (k, at = 0.58) => (k.shape === "porthole" ? [k.cx, k.cy] : [k.stage.cx, k.box.y + at * k.box.h]);

  // A closed lens (a slash, a leaf, a noodle end): centre (x, y), length len, width w, angle ang (rad),
  // bend (share of len the spine bows by).
  function lens(k, x, y, len, w, ang, bend = 0, n = 14) {
    const pts = [];
    const c = Math.cos(ang), s = Math.sin(ang);
    for (let side = 0; side < 2; side++) {
      for (let i = 0; i <= n; i++) {
        const v = side ? 1 - i / n : i / n;
        const a = (v - 0.5) * len;
        const half = 0.5 * w * Math.sin(v * Math.PI) ** 0.8;
        const b = bend * len * (1 - (2 * v - 1) ** 2) + (side ? -half : half);
        pts.push([x + a * c - b * s, y + a * s + b * c]);
      }
    }
    return k.smooth(pts, true);
  }

  // A heart (latte art), centre (x, y), width wd, height ht, point down.
  function heart(k, x, y, wd, ht, n = 40) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const hx = 16 * Math.sin(a) ** 3;
      const hy = 13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a);
      pts.push([x + (hx / 32) * wd, y - (hy / 30) * ht]);
    }
    return k.smooth(pts, true);
  }

  // A coffee cup seen close from above: a porcelain rim, a dark edge of coffee, crema and a latte
  // tulip that sways slightly.
  add({
    id: "cup",
    group: "food",
    tags: ["coffee", "cup", "cafe", "latte", "morning", "drink", "break", "barista", "breakfast"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "cup");
      const { pal } = k;
      const g = span(k);
      const rim = pal.dark ? pal.ink : pal.shade;
      const edge = pal.dark ? pal.ground : pal.ink;
      const crema = pal.dark ? pal.accent : pal.mid;
      const art = pal.dark ? pal.ink : pal.ground;
      const d0 = 0.15 * g;
      const coffee = k.layer(k.below(d0, k.wobble()), edge);
      const foam = k.layer(k.below(d0 + 0.05 * g, k.wobble()), crema);
      // the heart: wide and a little squat under a long line
      const [x, y] = middle(k);
      const size = k.shape === "porthole" ? 0.95 * k.stage.R : Math.min(0.78 * k.box.h, 0.34 * k.box.w);
      const flat = k.shape === "porthole" ? 1 : 0.8;
      const sway = k.idle(0.004, 0.5);
      const h1 = heart(k, x + sway, y, 1.05 * size, size * flat);
      const h2 = heart(k, x + sway, y - 0.03 * size, 0.62 * size, 0.58 * size * flat);
      const tulip = `<path d="${h1}" fill="${art}"/><path d="${h2}" fill="${crema}"/>` +
        `<path d="${heart(k, x + sway, y - 0.06 * size, 0.3 * size, 0.28 * size * flat)}" fill="${art}"/>`;
      return k.defs + k.base(rim) + coffee + foam + k.group(tulip);
    },
  });

  // A ramen bowl seen from above: a dark glazed rim with one thin band, broth, wavy noodles, half
  // an egg, a sheet of nori and a few spring onion rings.
  add({
    id: "bowl",
    group: "food",
    tags: ["ramen", "noodles", "soup", "bowl", "dinner", "lunch", "comfort", "restaurant", "asian food"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "bowl");
      const { pal, rand, box } = k;
      const g = span(k);
      const rim = pal.ink;
      const band = pal.accent;
      const broth = pal.mid;
      const noodle = pal.dark ? pal.ink : pal.ground;
      const white = pal.dark ? pal.ink : pal.ground;
      const nori = pal.dark ? pal.shade : pal.ink;
      const out = [k.defs, k.base(rim)];
      out.push(`<path d="${k.ring(0.05 * g, 0.065 * g, k.wobble(), k.wobble())}" fill="${band}" fill-rule="evenodd"/>`);
      out.push(k.layer(k.below(0.1 * g, k.wobble()), broth));
      // noodles: wavy strands across the broth
      const ph = k.idle(0.004, 0.5);
      const sw = r1(Math.max(3, 0.022 * g));
      const strands = [];
      const n = 7;
      for (let i = 0; i < n; i++) {
        const d = (0.18 + 0.75 * (i / (n - 1)) ** 1.1) * (k.shape === "porthole" ? 0.95 * g : box.h);
        const f = 6 + Math.round(4 * rand()), p = rand() * 6.3, a = (0.02 + 0.012 * rand()) * g;
        const pts = k.curve(d, (u) => a * Math.sin(u * f * Math.PI * 2 + p) + ph, 120);
        // each strand runs for part of the width
        const s0 = Math.floor(rand() * 0.25 * pts.length), s1 = pts.length - Math.floor(rand() * 0.25 * pts.length);
        strands.push(`<path d="${k.smooth(pts.slice(s0, s1).filter(([x, y]) => k.inside(x, y, 0.11 * g)))}"/>`);
      }
      out.push(k.group(strands.join(""), `fill="none" stroke="${noodle}" stroke-width="${sw}" stroke-linecap="round"`));
      // toppings around the middle
      const [mx, my] = middle(k, 0.6);
      const s = k.shape === "porthole" ? 0.7 * k.stage.R : Math.min(0.7 * box.h, 0.28 * box.w);
      const ex = mx + 0.55 * s, ey = my + 0.05 * s;
      const egg = `<path d="${k.blob(ex, ey, 0.42 * s, 0.32 * s, { lobes: 2, irregular: 0.05 })}" fill="${white}"/>` +
        `<path d="${k.blob(ex - 0.02 * s, ey + 0.01 * s, 0.2 * s, 0.17 * s, { lobes: 3, irregular: 0.06 })}" fill="${band}"/>`;
      const nx = mx - 0.55 * s, ny = my - 0.05 * s;
      const sheet = `<path d="M${r1(nx - 0.25 * s)} ${r1(ny - 0.42 * s)}L${r1(nx + 0.22 * s)} ${r1(ny - 0.36 * s)}L${r1(nx + 0.18 * s)} ${r1(ny + 0.4 * s)}L${r1(nx - 0.3 * s)} ${r1(ny + 0.34 * s)}Z" fill="${nori}"/>`;
      const rings = [];
      for (let i = 0; i < 6; i++) {
        const rx = mx + (rand() - 0.5) * 0.5 * s, ry = my + (rand() - 0.2) * 0.6 * s, rr = (0.06 + 0.03 * rand()) * s;
        rings.push(`<circle cx="${r1(rx)}" cy="${r1(ry)}" r="${r1(rr)}" fill="none" stroke="${pal.dark ? pal.accent : pal.shade}" stroke-width="${r1(0.035 * s)}"/>`);
      }
      out.push(k.group(sheet), k.group(egg), k.group(rings.join("")));
      return out.join("");
    },
  });

  // A plate seen from above: a wide rim with one fine line, the well cut a step lower, and a
  // simple breakfast in the middle: a fried egg, a few leaves and two tomato slices.
  add({
    id: "plate",
    group: "food",
    tags: ["plate", "breakfast", "brunch", "meal", "dinner", "kitchen", "cooking", "restaurant", "food"],
    mood: "calm",
    tone: "light",
    draw(ctx) {
      const k = kit(ctx, "plate");
      const { pal, rand, box } = k;
      const g = span(k);
      const china = pal.dark ? pal.mid : pal.shade;
      const line = pal.dark ? pal.ink : pal.mid;
      const white = pal.dark ? pal.ink : pal.ground;
      const leaf = pal.dark ? pal.shade : pal.mid;
      const out = [k.defs, k.base(china)];
      const dw = 0.2 * g;
      out.push(`<path d="${k.ring(0.07 * g, 0.078 * g, k.wobble(), k.wobble())}" fill="${line}" fill-rule="evenodd"/>`);
      out.push(`<path d="${k.ring(dw - 0.016 * g, dw, k.wobble(), k.wobble())}" fill="${line}" fill-rule="evenodd"/>`);
      out.push(k.layer(k.below(dw, k.wobble()), china));
      const [mx, my] = middle(k, 0.64);
      const s = k.shape === "porthole" ? 0.6 * k.stage.R : Math.min(0.62 * box.h, 0.26 * box.w);
      const bob = k.idle(0.003, 1);
      // leaves on the left
      const leaves = [];
      for (let i = 0; i < 3; i++) {
        const ang = -2.4 + i * 0.55 + 0.2 * rand();
        const lx = mx - 0.8 * s + Math.cos(ang) * 0.25 * s, ly = my + Math.sin(ang) * 0.2 * s;
        leaves.push(`<path d="${lens(k, lx, ly, 0.7 * s, 0.3 * s, ang, 0.05)}"/>`);
      }
      out.push(k.group(leaves.join(""), `fill="${leaf}"`));
      // tomato slices on the right
      const tom = [[mx + 0.85 * s, my - 0.15 * s], [mx + 0.95 * s, my + 0.28 * s]].map(([x, y]) =>
        `<path d="${k.blob(x, y, 0.22 * s, 0.22 * s, { lobes: 5, irregular: 0.04 })}" fill="${pal.accent}"/>` +
        `<path d="${k.blob(x, y, 0.13 * s, 0.13 * s, { lobes: 3, irregular: 0.1 })}" fill="${pal.mid}"/>`);
      out.push(k.group(tom.join("")));
      // the egg
      const egg = `<path d="${k.blob(mx, my + bob, 0.55 * s, 0.45 * s, { lobes: 5, irregular: 0.12 })}" fill="${white}"/>` +
        `<path d="${k.blob(mx + 0.05 * s, my - 0.02 * s + bob, 0.2 * s, 0.19 * s, { lobes: 3, irregular: 0.04 })}" fill="${pal.accent}"/>`;
      out.push(k.group(egg));
      return out.join("");
    },
  });

  // A round cake seen at its top edge: a dark glaze running over the rim in drips, the iced side
  // under it with one cream filling line, and berries set into the glaze.
  add({
    id: "cake",
    group: "food",
    tags: ["cake", "birthday", "dessert", "bakery", "baking", "party", "sweet", "celebration"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "cake");
      const { pal, rand, box } = k;
      const g = span(k);
      const glaze = pal.dark ? pal.accent : pal.ink;
      const side = pal.dark ? pal.mid : pal.mid;
      const cream = pal.dark ? pal.ink : pal.ground;
      const berry = pal.dark ? pal.ground : pal.accent;
      // drips: narrow round-ended tongues hanging from a glaze band
      // (in a porthole the cake is seen from above: short drips round the rim, piped cream inside)
      const top = k.shape === "porthole";
      const nd = top ? 26 : Math.max(7, Math.round(box.w / (0.17 * box.h)));
      const drips = Array.from({ length: nd }, (_, i) => ({ c: (i + 0.2 + 0.6 * rand()) / nd, len: (top ? 0.015 + 0.04 * rand() : 0.04 + 0.13 * rand()) * g, w: (0.35 + 0.2 * rand()) / nd }));
      const stretch = k.idle(0.004, 0.5, -0.25);
      const dripOff = (u) => drips.reduce((m, d) => {
        const x = Math.abs(u - d.c) / d.w;
        return x < 1 ? Math.max(m, (d.len + stretch) * Math.sqrt(1 - x * x)) : m;
      }, 0);
      const dg = (top ? 0.06 : 0.08) * g;
      const out = [k.defs, k.base(glaze)];
      // the iced side: everything under the glaze line
      const glazeEdge = k.wobble();
      out.push(k.layer(k.below(dg, (u) => dripOff(u) + glazeEdge(u), 240), side));
      const r = (top ? 0.05 : 0.045) * g;
      const berries = [];
      const berry1 = (x, y, rr = r) => `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(rr)}" fill="${berry}"/>` +
        `<circle cx="${r1(x - 0.35 * rr)}" cy="${r1(y - 0.35 * rr)}" r="${r1(0.18 * rr)}" fill="${cream}"/>`;
      if (top) {
        // a ring of piped cream with a berry on every other dollop, a heap of berries in the middle
        const nr = 12, rr = k.stage.R - 0.22 * g, dollops = [];
        for (let i = 0; i < nr; i++) {
          const a = (i / nr) * Math.PI * 2 + 0.2;
          const x = k.cx + rr * Math.cos(a), y = k.cy + rr * Math.sin(a);
          dollops.push(`<path d="${k.blob(x, y, 0.065 * g, 0.065 * g, { lobes: 6, irregular: 0.12 })}"/>`);
          if (i % 2 === 0) berries.push(berry1(x, y, 0.7 * r));
        }
        out.push(k.group(dollops.join(""), `fill="${cream}"`));
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + rand(), d = i ? 0.11 * g : 0;
          berries.push(berry1(k.cx + d * Math.cos(a), k.cy + d * Math.sin(a), 1.1 * r));
        }
      } else {
        // a cream filling line low down, berries set into the glaze band
        out.push(k.layer(k.ribbon(0.62 * box.h, 0.66 * box.h, k.wobble(), k.wobble()), cream));
        const line = k.curve(0.045 * g);
        const nb = Math.max(5, Math.round(box.w / (0.3 * box.h)));
        for (let i = 0; i < nb; i++) {
          const p = line[Math.round(((i + 0.3 + 0.4 * rand()) / nb) * (line.length - 1))];
          if (k.inside(p[0], p[1], 0.5 * r)) berries.push(berry1(p[0], p[1]));
        }
      }
      out.push(k.group(berries.join("")));
      return out.join("");
    },
  });

  // A round loaf's crust seen close: a baked crust, three long scored slashes opened up to pale
  // crumb with a paler lip, and a dusting of flour.
  add({
    id: "bread",
    group: "food",
    tags: ["bread", "bakery", "loaf", "sourdough", "baking", "breakfast", "kitchen", "homemade"],
    mood: "warm",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "bread");
      const { pal, rand, box, unit } = k;
      const g = span(k);
      const crust = pal.accent;
      const bloom = pal.dark ? pal.mid : pal.shade;
      const crumb = pal.dark ? pal.ink : pal.ground;
      const out = [k.defs, k.base(crust)];
      // three slashes, staggered across the middle
      const [mx, my] = middle(k, 0.58);
      const L = k.shape === "porthole" ? 1.05 * k.stage.R : Math.min(1.0 * box.h, 0.4 * box.w);
      const gapx = k.shape === "porthole" ? 0.38 * k.stage.R : Math.min(0.7 * box.h, 0.28 * box.w);
      const ang = -0.45;
      const open = 1 + k.idle(0.002, 0.5) / (0.1 * L);
      const slashes = [], lips = [];
      [-1, 0, 1].forEach((j) => {
        const x = mx + j * gapx, y = my + j * 0.05 * L + 0.04 * L * (rand() - 0.5);
        lips.push(`<path d="${lens(k, x, y, 1.05 * L, 0.22 * L * open, ang, 0.06)}"/>`);
        slashes.push(`<path d="${lens(k, x + 0.01 * L, y + 0.02 * L, 0.92 * L, 0.13 * L * open, ang, 0.06)}"/>`);
      });
      out.push(k.group(lips.join(""), `fill="${bloom}"`));
      out.push(k.group(slashes.join(""), `fill="${crumb}"`));
      // flour dust: small specks scattered over the crust
      const dust = k.spots(26, { m: 0.03 * g, gap: 0.05 * unit }).map(([x, y]) =>
        `<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1((0.004 + 0.006 * rand()) * g)}"/>`);
      out.push(`<g fill="${crumb}">${dust.join("")}</g>`);
      return out.join("");
    },
  });

  // An orange slice seen close: the rind is the line, a pale pith band, then rounded segments
  // fanning from the core with pith between them, and a few juice cells.
  add({
    id: "orange",
    group: "food",
    tags: ["orange", "fruit", "citrus", "juice", "summer", "fresh", "healthy", "vitamin"],
    mood: "bright",
    tone: "dark",
    draw(ctx) {
      const k = kit(ctx, "orange");
      const { pal, rand, box, stage } = k;
      const g = span(k);
      const rind = pal.accent;
      const pith = pal.dark ? pal.ink : pal.ground;
      const flesh = pal.accent;
      const cell = pal.mid;
      const dR = 0.07 * g, dP = 0.11 * g;
      const out = [k.defs, k.base(rind)];
      out.push(k.layer(k.below(dR, k.wobble()), pith));
      // segments: rounded tongues fanning from a centre O, pith showing between them
      const port = k.shape === "porthole";
      const Rv = k.round ? stage.R : 2.5 * box.h;
      const O = k.round ? [k.cx, k.cy] : [stage.cx, stage.crestY + Rv];
      const rTop = (a) => (k.round ? Rv - dP : (Rv - dP) / Math.max(0.05, -Math.sin(a)));
      const gap = (k.shape === "porthole" ? 0.022 : 0.04) * g;
      const step = port ? (2 * Math.PI) / 10 : (0.38 * box.h) / (Rv - dP);
      const turn = k.idle(0.002, 0.5) / Rv;
      const a0 = -Math.PI / 2 + turn + (rand() - 0.5) * step;
      const n = port ? 10 : 2 * Math.ceil((0.6 * box.w) / ((Rv - dP) * step)) + 1;
      const segs = [], cells = [];
      for (let i = 0; i < n; i++) {
        const ai = a0 + (i - (port ? 0 : (n - 1) / 2)) * step;
        if (!k.round && -Math.sin(ai) < 0.1) continue;
        const top = rTop(ai);
        const hw = step / 2 - gap / 2 / top;
        const capH = 0.85 * hw * top;
        const rIn = port ? 0.17 * Rv : Math.max(0.05 * Rv, top - 1.8 * box.h);
        const capIn = port ? 0.5 * hw * rIn : 0;
        const at = (a, r) => [O[0] + r * Math.cos(a), O[1] + r * Math.sin(a)];
        const pts = [];
        for (let m = 0; m <= 16; m++) {
          const v = -1 + (2 * m) / 16, a = ai + v * hw;
          pts.push(at(a, rTop(a) - capH * (1 - Math.sqrt(1 - v * v))));
        }
        for (let m = 0; m <= 8; m++) {
          const v = 1 - (2 * m) / 8, a = ai + v * hw;
          pts.push(at(a, rIn + capIn * (1 - Math.sqrt(1 - v * v))));
        }
        segs.push(`<path d="${k.smooth(pts, true)}"/>`);
        // juice cells: a few small lenses along the segment, pointing out
        const len = port ? top - rIn : Math.min(box.h, top - rIn);
        [0.2, 0.42, 0.64].forEach((f, j) => {
          const off = (j % 2 ? 0.3 : -0.3) * hw;
          const [x, y] = at(ai + off, top - f * len);
          if (k.inside(x, y, dP)) cells.push(`<path d="${lens(k, x, y, 0.08 * g, 0.02 * g, ai + off, 0)}"/>`);
        });
      }
      out.push(k.group(segs.join(""), `fill="${flesh}"`));
      out.push(`<g fill="${cell}">${cells.join("")}</g>`);
      return out.join("");
    },
  });
})();
