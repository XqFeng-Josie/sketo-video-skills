// The stage: one SVG per frame. The palette ground, the section's pictures in its layout (full, split,
// under a line, in a porthole, or through the letters of a word), the text spans on screen with their
// tone and plate, the end-hold logo, and a pre-rendered grain tile over everything.
// Driven from render.mjs over CDP: setup(...) once, then frame(f) per captured frame. Every size and
// place comes from render.mjs (frameplan.mjs, layouts.mjs); the page only draws.
(() => {
  const NS = "http://www.w3.org/2000/svg";
  const GRAIN_OPACITY = 0.035;
  const GRAIN_TILE = 512;
  const MAX_PUSH = 0.04; // photos push in by at most 4% across a shot
  const PUSH_PER_S = 0.02;
  const FPS = 30;
  const RISE_FRAMES = 4; // a text's rise (style.rise x H) ends this many frames after it cuts in
  const PLATE_ALPHA = 0.85;
  const UNDERLINE = 3; // px, the underline plate's rule
  const SHADE = { alpha: 0.45, blur: 0.06 }; // light text over a photo: the tone's shade colour at 45%, blurred 0.06 em, no offset

  // A tight dark shade under light text (no offset, no spread): blur the glyphs, fill with the colour, then the text.
  function shadeFilter(defs, id, colour, size) {
    const f = el("filter", { id, x: "-5%", y: "-15%", width: "110%", height: "130%", "color-interpolation-filters": "sRGB" }, defs);
    el("feGaussianBlur", { in: "SourceAlpha", stdDeviation: (SHADE.blur * size).toFixed(2), result: "b" }, f);
    el("feFlood", { "flood-color": colour, "flood-opacity": SHADE.alpha, result: "c" }, f);
    el("feComposite", { in: "c", in2: "b", operator: "in", result: "s" }, f);
    const m = el("feMerge", {}, f);
    el("feMergeNode", { in: "s" }, m);
    el("feMergeNode", { in: "SourceGraphic" }, m);
    return `url(#${id})`;
  }

  let S = null;

  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  const show = (node, on) => (on ? node.removeAttribute("display") : node.setAttribute("display", "none"));

  // A line's stage data crosses CDP as plain data; edgeAt and the region box are rebuilt here.
  function withEdge(st) {
    const edgeAt = st.shape === "horizon"
      ? () => st.crestY
      : (x) => (Math.abs(x - st.cx) > st.R ? null : st.cy - Math.sqrt(st.R * st.R - (x - st.cx) ** 2));
    const box = st.shape === "porthole"
      ? { x: st.cx - st.R, y: st.crestY, w: 2 * st.R, h: 2 * st.R }
      : { x: 0, y: st.crestY, w: st.W, h: st.H - st.crestY };
    return { ...st, edgeAt, box };
  }

  // The line itself, for edge: "rule".
  function edgePath(st) {
    if (st.shape === "horizon") return `M0 ${st.crestY}L${st.W} ${st.crestY}`;
    if (st.shape === "porthole") return st.belowPath;
    return `M0 ${st.edgeAt(0)}A${st.R} ${st.R} 0 0 1 ${st.W} ${st.edgeAt(st.W)}`;
  }

  // One 512 px tile of grey noise, deterministic, as a data URL.
  function grainTile() {
    const c = document.createElement("canvas");
    c.width = c.height = GRAIN_TILE;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(GRAIN_TILE, GRAIN_TILE);
    let s = 20261204;
    for (let i = 0; i < img.data.length; i += 4) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const v = 255 - (s >>> 24);
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return c.toDataURL("image/png");
  }

  // Decoded images stay referenced here, so Chrome paints them without decoding again.
  async function decoded(url, cache = S.cache) {
    if (cache.has(url)) return cache.get(url);
    const im = new Image();
    im.src = url;
    await im.decode();
    cache.set(url, im);
    return im;
  }

  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  // Faces: { family, url (a brand font file, registered under `family`), weight, stretch, italic, smallCaps }.
  const addedFonts = new Set();
  async function ensureFace(face) {
    if (face.url && !addedFonts.has(face.family)) {
      addedFonts.add(face.family);
      const ff = new FontFace(face.family, `url("${face.url}")`, { weight: "1 1000" });
      document.fonts.add(await ff.load());
    }
    await document.fonts.load(`${face.italic ? "italic " : ""}${face.weight ?? 400} 100px "${face.family}"`);
    await document.fonts.ready;
  }
  const faceAttrs = (face) => ({
    "font-family": `"${face.family}", serif`, "font-weight": face.weight ?? 400, "font-stretch": `${face.stretch ?? 100}%`,
    "font-style": face.italic ? "italic" : "normal", ...(face.smallCaps ? { "font-variant": "small-caps" } : {}),
  });

  // Set an SVG <image> href and wait for its load (or give up after 3 s and count it).
  function setHref(img, url) {
    if (img.getAttribute("href") === url) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(() => { S.timeouts++; resolve(); }, 3000);
      img.addEventListener("load", () => { clearTimeout(t); resolve(); }, { once: true });
      img.addEventListener("error", () => { clearTimeout(t); S.errors.push(url); resolve(); }, { once: true });
      img.setAttribute("href", url);
    });
  }

  // Lines of a text as <tspan>s (a trailing space keeps the words apart in textContent).
  // A line may carry its own size (a stacked portrait knockout). The space after a line keeps the probe's text
  // whole; a clip text (clip: true) has none, so a centred line is not pulled aside by it.
  function setLines(node, lines, clip = false) {
    node.textContent = "";
    lines.forEach((l, k) => {
      const t = el("tspan", { x: l.x, y: l.y, ...(l.size ? { "font-size": l.size } : {}) }, node);
      t.textContent = k < lines.length - 1 && !clip ? `${l.text} ` : l.text;
    });
  }

  // One section's picture layer, by layout.
  function buildSection(sec, lb, si, defs, parent) {
    const g = el("g", { display: "none", "data-section": sec.name }, parent);
    const out = { g, layout: sec.layout, regions: [], stage: null, rule: null, clipText: null, glyphOf: -1, dim: null };
    if (sec.layout === "line" || sec.layout === "porthole") {
      const st = withEdge({ W: lb.W, H: lb.H, ...lb.line });
      const cp = el("clipPath", { id: `s${si}-below` }, defs);
      el("path", { d: st.belowPath }, cp);
      const under = el("g", { "clip-path": `url(#s${si}-below)` }, g);
      el("rect", { x: st.box.x, y: st.box.y, width: st.box.w, height: st.box.h, fill: S.pal.shade }, under);
      out.regions.push({ g: el("g", {}, under), shot: -1, pic: null });
      out.dim = el("rect", { width: lb.W, height: lb.H, opacity: 0, "data-dim": "" }, under);
      out.rule = el("path", { d: edgePath(st), fill: "none", stroke: S.pal.ink, "stroke-width": 2, display: "none" }, g);
      out.stage = st;
    } else if (sec.layout === "word") {
      const cp = el("clipPath", { id: `s${si}-glyphs` }, defs);
      out.clipText = el("text", {}, cp);
      // a portrait title's photo band: the same picture full-bleed below the word box (no text in it)
      if (lb.photoBand) el("rect", { x: lb.photoBand.x, y: lb.photoBand.y, width: lb.photoBand.w, height: lb.photoBand.h, "data-photo-band": "" }, cp);
      const cut = el("g", { "clip-path": `url(#s${si}-glyphs)` }, g);
      out.regions.push({ g: el("g", {}, cut), shot: -1, pic: null });
      out.dim = el("rect", { width: lb.W, height: lb.H, opacity: 0, "data-dim": "" }, cut);
    } else {
      lb.pictures.forEach((b, r) => {
        const cp = el("clipPath", { id: `s${si}-r${r}` }, defs);
        el("rect", { x: b.x, y: b.y, width: b.w, height: b.h }, cp);
        out.regions.push({ g: el("g", { "clip-path": `url(#s${si}-r${r})` }, g), shot: -1, pic: null });
      });
      out.dim = el("rect", { width: lb.W, height: lb.H, opacity: 0, "data-dim": "" }, g);
    }
    return out;
  }

  /**
   * W, H: frame. pal: 5 roles. faces: { display, anchor, caption } (see ensureFace). style: { rise }.
   * sections: [{ name, startFrame, endFrame, shotIdx, layout, lead? }] (lead, split only: { shot, place }, what region B shows during the first shot). layoutBoxes: layoutBox(...) per section name.
   * shots: [{ i, startFrame, endFrame, kind }]. sources[i]: { kind: "photo", url, place } |
   * { kind: "frames", urls, place } | { kind: "motif", id, seed }, each with edge ("rule" | null) and r
   * (its region in a split); place: { x, y, scale, w, h, pivot: [x, y], push }.
   * texts: [{ role, text, section, startFrame, endFrame, face, size, anchor, lines: [{ text, x, y }], rect,
   * glyph, lint, plate? }]; tones[i]: { fill: "ink" | "ground", plate, shape, shade (a colour as hex, render's dimColour, or null: a tight
   * shade of that colour under light text over a photo, drawn on frames of full and split sections only) }. shotDims[k]: the opacity of a flat layer of
   * dimFill (else pal[layer]) over shot k's picture (under every text on screen in that shot; 0 for none). logo: { url, box, plate
   * ({ x, y, w, h, rx } or null: a ground plate behind it over a picture), shape (the style's plate shape), colour (its dominant colour) } or null.
   */
  async function setup({ W, H, pal, faces = {}, style = {}, sections, layoutBoxes, shots, sources, texts = [], tones = [], shotDims = [], layer: dimLayer = "ink", dimFill = null, logo = null, grain = true }) {
    const svg = document.getElementById("stage");
    svg.innerHTML = "";
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    S = { W, H, pal, faces, rise: style.rise ?? 0, sections, shots, sources, texts, tones, shotDims, dimLayer, dimFill, cache: new Map(), clipCache: new Map(), sec: -1, timeouts: 0, errors: [] };
    for (const face of Object.values(faces)) await ensureFace(face);

    const defs = el("defs", {}, svg);
    el("rect", { width: W, height: H, fill: pal.ground }, svg);
    const pictures = el("g", { id: "pictures" }, svg);
    S.secEls = sections.map((sec, si) => buildSection(sec, layoutBoxes[sec.name], si, defs, pictures));
    S.sectionOf = [];
    sections.forEach((sec, si) => { for (const i of sec.shotIdx) S.sectionOf[i] = si; });

    // Texts: a group per span (plate, then the text), hidden until its span.
    const layer = el("g", { id: "texts" }, svg);
    S.textEls = texts.map((t, i) => {
      const tone = tones[i] ?? { fill: "ink", plate: false };
      const color = pal[tone.fill];
      const g = el("g", { display: "none", "data-text": i }, layer);
      let plate = null;
      if (tone.plate && t.plate) {
        const b = t.plate;
        const rect = el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: b.rx, ry: b.rx, fill: pal.ground, "fill-opacity": PLATE_ALPHA, "data-plate": "" }, g);
        const rule = tone.shape === "underline" ? el("rect", { x: b.x, y: b.y + b.h - UNDERLINE, width: b.w, height: UNDERLINE, fill: color }, g) : null;
        plate = { b, rect, rule, line: t.plateLine ?? null, cut: false };
      }
      const shade = tone.shade ? shadeFilter(defs, `shade-${i}`, tone.shade, t.size) : null;
      const node = el("text", { ...faceAttrs(faces[t.face]), "font-size": t.size, "text-anchor": t.anchor, "data-lint": "text", "data-role": t.lint, "data-font": faces[t.face].family, style: `fill: currentColor; color: ${color}` }, g);
      setLines(node, t.lines);
      return { g, node, shade, shaded: false, plate };
    });

    if (grain) {
      const pat = el("pattern", { id: "grain", width: GRAIN_TILE, height: GRAIN_TILE, patternUnits: "userSpaceOnUse" }, defs);
      el("image", { href: grainTile(), width: GRAIN_TILE, height: GRAIN_TILE }, pat);
      el("rect", { width: W, height: H, fill: "url(#grain)", opacity: GRAIN_OPACITY, style: "mix-blend-mode: multiply", "pointer-events": "none" }, svg);
    }
    S.logo = null;
    if (logo) {
      // The logo, and when it sits over a picture it cannot read on, a small ground plate behind it (the style's shape).
      const g = el("g", { display: "none", "data-logo": "" }, svg);
      if (logo.plate) {
        const p = logo.plate;
        // data-lint "box" (logo-plate): the probe reports it, so the safe-area check sees the plate too
        el("rect", { x: p.x, y: p.y, width: p.w, height: p.h, rx: p.rx, ry: p.rx, fill: pal.ground, "fill-opacity": PLATE_ALPHA, "data-plate": "", "data-lint": "box", "data-name": "logo-plate" }, g);
        if (logo.shape === "underline") el("rect", { x: p.x, y: p.y + p.h - UNDERLINE, width: p.w, height: UNDERLINE, fill: logo.colour }, g);
      }
      const b = logo.box;
      const img = el("image", { x: b.x, y: b.y, width: b.w, height: b.h, preserveAspectRatio: "xMidYMid meet", "data-lint": "logo", "data-name": "logo" }, g);
      await setHref(img, logo.url);
      S.logo = g;
    }
    for (const src of sources) if (src.kind === "photo") await decoded(src.url);
    return {};
  }

  /**
   * Width of each text at 100 px. { faces: { name: face }, items: [{ face: name, text }] }, or the
   * short form { font, fontFile, stretch, texts } (one face).
   */
  async function measure(o) {
    const faces = o.faces ?? { one: { family: o.font, url: o.fontFile ?? null, stretch: o.stretch ?? 100, weight: 400 } };
    const items = o.items ?? o.texts.map((text) => ({ face: "one", text }));
    for (const f of Object.values(faces)) await ensureFace(f);
    const svg = document.getElementById("stage");
    const widths = items.map(({ face, text }) => {
      const t = el("text", { ...faceAttrs(faces[face]), "font-size": 100 }, svg);
      t.textContent = text;
      const w = t.getComputedTextLength();
      t.remove();
      return w;
    });
    return { widths, loaded: Object.values(faces).every((f) => document.fonts.check(`${f.italic ? "italic " : ""}${f.weight ?? 400} 100px "${f.family}"`)) };
  }

  function shotAt(f) {
    const { shots } = S;
    for (let k = shots.length - 1; k >= 0; k--) if (f >= shots[k].startFrame) return k;
    return 0;
  }

  // Split: the shots regions A and B show while shot k runs (A the even places, B the odd; each holds
  // its last). During the first shot B is null: it shows the section's lead. Same as render.mjs splitPair.
  function splitPair(list, k) {
    const j = list.indexOf(k);
    return [list[j - (j % 2)], j === 0 ? null : list[j % 2 ? j : j - 1]];
  }

  // A photo or clip frame inside a push-in group.
  function pictureGroup(place) {
    const g = el("g");
    const img = el("image", { x: place.x, y: place.y, width: place.w * place.scale, height: place.h * place.scale, preserveAspectRatio: "none" }, g);
    return { g, img };
  }

  // place: where the picture sits (a split lead shows a shot's picture in region B, held).
  async function drawRegion(se, region, k, f, place = S.sources[k].place) {
    const src = S.sources[k];
    const sh = S.shots[k];
    const key = place === src.place ? k : `lead-${k}`;
    if (region.shot !== key) {
      region.shot = key;
      region.g.innerHTML = "";
      region.pic = null;
      if (src.kind !== "motif") {
        region.pic = pictureGroup(place);
        region.g.appendChild(region.pic.g);
      }
    }
    const len = Math.max(1, sh.endFrame - sh.startFrame);
    const t = Math.min(1, Math.max(0, (f - sh.startFrame) / len));
    if (src.kind === "motif") {
      if (!se.stage) { S.errors.push(`motif ${src.id} outside a line section`); return; }
      region.g.innerHTML = window.MOTIFS.get(src.id).draw({ stage: se.stage, pal: S.pal, seed: src.seed, t });
    } else if (src.kind === "photo") {
      await setHref(region.pic.img, src.url);
      const { pivot, push } = place;
      const s = push ? 1 + Math.min(MAX_PUSH, PUSH_PER_S * (len / FPS)) * t : 1;
      region.pic.g.setAttribute("transform", `translate(${pivot[0]} ${pivot[1]}) scale(${s}) translate(${-pivot[0]} ${-pivot[1]})`);
    } else {
      const url = src.urls[Math.min(src.urls.length - 1, Math.max(0, f - sh.startFrame))];
      await decoded(url, S.clipCache);
      await setHref(region.pic.img, url);
      // keep only the last few clip frames decoded
      if (S.clipCache.size > 8) S.clipCache.delete(S.clipCache.keys().next().value);
    }
  }

  // The rise: a text cuts in style.rise x H low and settles within RISE_FRAMES frames (ease-out).
  // A word cut out of the picture does not rise: it is the picture's frame, and it cuts in on the beat.
  function riseAt(t, f) {
    const p = (f - t.startFrame) / RISE_FRAMES;
    if (!S.rise || p >= 1) return 0;
    return S.rise * S.H * (1 - (1 - (1 - p) ** 3));
  }

  async function frame(f) {
    const k = shotAt(f);
    const si = S.sectionOf[k];
    const sec = S.sections[si];
    const se = S.secEls[si];
    if (si !== S.sec) {
      S.secEls.forEach((x, j) => show(x.g, j === si));
      S.sec = si;
      if (S.logo) show(S.logo, sec.name === "end");
    }
    if (sec.layout === "split") {
      const [a, b] = splitPair(sec.shotIdx, k);
      await drawRegion(se, se.regions[0], a, f);
      if (b === null) await drawRegion(se, se.regions[1], sec.lead.shot, f, sec.lead.place);
      else await drawRegion(se, se.regions[1], b, f);
    } else await drawRegion(se, se.regions[0], k, f);
    if (se.rule) show(se.rule, S.sources[k].edge === "rule");

    let glyph = -1;
    const photoText = sec.layout === "full" || sec.layout === "split"; // where light text gets its shade
    S.texts.forEach((t, i) => {
      const on = f >= t.startFrame && f < t.endFrame;
      const cut = on && t.glyph && sec.layout === "word";
      if (cut) glyph = i;
      const te = S.textEls[i];
      show(te.g, on && !cut);
      show(te.node, on && !cut);
      if (on && !cut) te.g.setAttribute("transform", `translate(0 ${riseAt(t, f)})`);
      // Over a line or porthole a plate stops above the line, so it never lays a band over the picture there.
      const p = te.plate;
      const cutPlate = Boolean(p && p.line != null && (sec.layout === "line" || sec.layout === "porthole"));
      if (p && cutPlate !== p.cut) {
        p.cut = cutPlate;
        const h = cutPlate ? Math.max(0, Math.min(p.b.h, p.line - p.b.y)) : p.b.h;
        const rx = p.b.rx ? Math.round(0.3 * h) : 0;
        p.rect.setAttribute("height", h);
        p.rect.setAttribute("rx", rx);
        p.rect.setAttribute("ry", rx);
        if (p.rule) p.rule.setAttribute("y", p.b.y + h - UNDERLINE);
      }
      const shaded = Boolean(te.shade && photoText);
      if (shaded !== te.shaded) {
        te.shaded = shaded;
        if (shaded) te.node.setAttribute("filter", te.shade);
        else te.node.removeAttribute("filter");
      }
    });
    // The shot's flat dim layer, over the picture and under every text (one level per shot, so it changes on the cut).
    if (se.dim) {
      const level = S.shotDims[k] ?? 0;
      se.dim.setAttribute("opacity", level);
      if (level) se.dim.setAttribute("fill", S.dimFill ?? S.pal[S.dimLayer]);
    }
    if (se.clipText) {
      if (glyph !== se.glyphOf) {
        se.glyphOf = glyph;
        const ct = se.clipText;
        for (const a of [...ct.attributes]) ct.removeAttribute(a.name);
        ct.textContent = "";
        if (glyph >= 0) {
          const t = S.texts[glyph];
          for (const [a, v] of Object.entries({ ...faceAttrs(S.faces[t.face]), "font-size": t.size, "text-anchor": t.anchor })) ct.setAttribute(a, v);
          setLines(ct, t.lines, true);
        }
      }
    }
    await nextFrame();
  }

  // Ink extents of a text element: the advance of each line across, the glyphs' own ascent and descent up and down.
  function inkBox(node) {
    const ctx = document.createElement("canvas").getContext("2d");
    const cs = getComputedStyle(node);
    ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const middle = node.getAttribute("text-anchor") === "middle";
    for (const ts of node.querySelectorAll("tspan")) {
      const ts_ = getComputedStyle(ts);
      ctx.font = `${ts_.fontStyle} ${ts_.fontWeight} ${ts_.fontSize} ${ts_.fontFamily}`;
      const len = ts.getComputedTextLength();
      const x = +ts.getAttribute("x"), y = +ts.getAttribute("y");
      const m = ctx.measureText(ts.textContent.trim());
      const a = middle ? x - len / 2 : x;
      x0 = Math.min(x0, a); x1 = Math.max(x1, a + len);
      y0 = Math.min(y0, y - m.actualBoundingBoxAscent); y1 = Math.max(y1, y + m.actualBoundingBoxDescent);
    }
    return { x0, y0, x1, y1 };
  }

  // The probe's own visibility test, so its items and these elements pair up in order.
  const visible = (e) => {
    const st = getComputedStyle(e);
    if (st.display === "none" || st.visibility === "hidden" || +st.opacity === 0) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  /** Probe items (shared lint format) for the text on screen now, with tight glyph boxes. */
  function probe() {
    const fonts = { headline: S.faces.anchor?.family ?? S.faces.display?.family, body: S.faces.caption?.family };
    const items = globalThis.__sketoProbe.collect({ root: "#stage", fonts }).items;
    const nodes = [...document.querySelectorAll('#stage [data-lint]')].filter((e) => e.dataset.lint === "text" && visible(e));
    let j = 0;
    for (const it of items) if (it.kind === "text") Object.assign(it, inkBox(nodes[j++]));
    return items;
  }

  /**
   * What the page drew on this frame, read back from the DOM for the film's checks: the shown section's
   * dim layer (opacity, fill as rgb()) and, per text on screen, its index, drawn fill and whether a plate shows.
   */
  function drawn() {
    const sec = [...document.querySelectorAll("#pictures > g")].find((g) => g.getAttribute("display") !== "none");
    const d = sec?.querySelector("[data-dim]");
    const dim = d ? { opacity: Number(d.getAttribute("opacity") ?? 0), fill: d.getAttribute("fill") ? getComputedStyle(d).fill : null } : { opacity: 0, fill: null };
    const texts = [...document.querySelectorAll("#texts > g[data-text]")].filter((g) => g.getAttribute("display") !== "none").map((g) => {
      const plate = g.querySelector("[data-plate]");
      return { i: Number(g.dataset.text), fill: getComputedStyle(g.querySelector("text")).fill, plate: Boolean(plate && plate.getAttribute("display") !== "none") };
    });
    // the logo, when it shows: which file and whether its plate is drawn
    const lg = document.querySelector("#stage [data-logo]");
    const logo = lg && lg.getAttribute("display") !== "none" ? { href: lg.querySelector("image").getAttribute("href"), plate: Boolean(lg.querySelector("[data-plate]")) } : null;
    return { dim, texts, logo };
  }

  /** The dominant colour (most common opaque pixel at 256 px wide) of each image URL (data: URLs, so the canvas stays readable), as hex. */
  async function logoColours(urls) {
    const out = [];
    for (const url of urls) {
      const im = new Image();
      im.src = url;
      await im.decode();
      const w = 256, h = Math.max(1, Math.round((256 * (im.naturalHeight || 1)) / (im.naturalWidth || 1)));
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d");
      g.drawImage(im, 0, 0, w, h);
      const d = g.getImageData(0, 0, w, h).data, counts = new Map();
      for (let i = 0; i < d.length; i += 4) if (d[i + 3] >= 200) { const k = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]; counts.set(k, (counts.get(k) ?? 0) + 1); }
      let best = null, n = 0;
      for (const [k, v] of counts) if (v > n) { n = v; best = k; }
      out.push(best == null ? null : `#${best.toString(16).padStart(6, "0")}`);
    }
    return out;
  }

  const health = () => ({ timeouts: S.timeouts, errors: S.errors.slice() });

  Object.assign(window, { setup, measure, frame, probe, drawn, health, logoColours });
})();
