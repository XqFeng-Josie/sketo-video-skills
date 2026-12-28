// text-landscape page engine: typography and pixels. Node owns geometry, the story and physics.
//   TL.setup(layout)  sets the text into the template's slots (total-fit Latin justification with Liang
//                     hyphenation, Chinese 横排 and 竖排 with kinsoku and vertical punctuation) and returns every
//                     glyph with its collision hull (convex, from the glyph's own pixels) and its rest pose.
//   world.js          paints frames (camera, letters, the friend) on top of this state.
(() => {
  "use strict";
  const TL = (window.TL = {});
  let S = null;
  let REPORT = { lines: [], unfilled: 0 };

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
  const mctx = canvas(8, 8).getContext("2d");
  const fontCss = (f, size) => `${f.style || "normal"} ${f.weight || 400} ${size}px "${f.family}"`;
  const width = (s, css) => { mctx.font = css; mctx.fontKerning = "normal"; return mctx.measureText(s).width; };

  // ---------------------------------------------------------------- Latin setting (total fit)
  const HANG = new Set([".", ",", ";", ":", "’", "”", "-", "–", "!", "?"]);
  function setLatin(L) {
    const f = L.font, size = f.size, css = fontCss(f, size), sp = width(" ", css);
    if (L.natural) { // one line at its natural spacing (a capital, the kept sentence)
      const s = L.slots[0], out = [], words = L.text.trim().split(/\s+/);
      const total = words.reduce((a, t) => a + width(t, css), 0) + sp * (words.length - 1);
      let x = L.align === "center" ? (s.x0 + s.x1) / 2 - total / 2 : L.align === "right" ? s.x1 - total : s.x0;
      let gx = sp; // v2: a line justified to its exact measure (a step of the stairs), word spaces only
      if (L.justify && words.length > 1 && ((s.x1 - s.x0) - total) / (words.length - 1) < sp * 0.75) { gx = sp + ((s.x1 - s.x0) - total) / (words.length - 1); x = s.x0; }
      words.forEach((t, j) => { for (let c = 0; c < t.length; c++) out.push({ ch: t[c], x: x + width(t.slice(0, c), css), y: s.y, f: f.key, size, line: 0, word: j, keep: !!L.keepAll, token: t }); x += width(t, css) + gx; });
      REPORT.lines.push({ block: L.id, slot: 0, x0: s.x0, x1: s.x1, y: s.y, natural: true, words: words.length, width: total });
      return out;
    }
    let tokens = L.text.trim().split(/\s+/);
    if (L.offset && L.repeat !== false) { // start part-way through, at a sentence start near the offset
      let k = Math.floor(tokens.length * L.offset);
      for (let q = 0; q < tokens.length; q++) { const j = (k + q) % tokens.length; if (/[.!?…]["”’)]*$/.test(tokens[(j + tokens.length - 1) % tokens.length])) { k = j; break; } }
      tokens = [...tokens.slice(k), ...tokens.slice(0, k)];
    }
    const cap = L.slots.reduce((a, s) => a + (s.x1 - s.x0), 0);
    const avg = tokens.reduce((a, t) => a + width(t, css), 0) / tokens.length + sp;
    const once = L.repeat === false;
    const need = once ? tokens.length : Math.ceil((cap / avg) * 1.6) + tokens.length;
    const stream = []; while (stream.length < need) stream.push(...tokens);
    stream.length = need;
    const N = stream.length;
    const wcache = new Map(), wd = (s) => { let v = wcache.get(s); if (v === undefined) { v = width(s, css); wcache.set(s, v); } return v; };
    const hy = L.hyphenate !== false && window.HY ? window.HY : null;
    const breaks = stream.map((t) => (hy && t.length >= 6 ? hy(t) : []));
    const hangOf = (t) => (HANG.has(t.at(-1)) ? wd(t.at(-1)) * 0.85 : 0);
    const K = (w, o) => w * 64 + o;
    let layer = new Map([[K(0, 0), { c: 0, p: -1, hy: false }]]);
    const layers = [layer];
    const cost = (s, pieces, nat, fit, chars, endsHy, last) => {
      const w = s.x1 - s.x0, gaps = pieces - 1;
      if (s.rag || last) { const room = w - fit - gaps * sp; return room < -0.5 ? null : 2 + (room / size) * (last ? 0.2 : 1.5); }
      if (!gaps) return fit > w + 0.5 ? null : s.side ? 1500 + ((w - fit) / size) * 40 : 20000 + ((w - fit) / size) * 600; // a lone word on a justified line is a last resort
      const over = Math.max(0, w - fit - gaps * sp * 1.45), absorbed = Math.min(over, (s.track ?? 0.07) * size * Math.max(0, chars - pieces));
      const r = (w - fit - absorbed) / (gaps * sp);
      if (r < 0.72) return null;
      if (r > 2.3) { if (!s.side) return r > 4 ? null : 20000 + 4000 * (r - 2.3); const room = w - fit - gaps * sp; return 380 + (room / size) * 6; } // a flank line too loose to justify is set flush to the core, ragged outward
      return 100 * Math.abs(r - 1) ** 3 * (r < 1 ? 3 : 1) + (r > 1.7 ? 300 * (r - 1.7) : 0);
    };
    L.slots.forEach((s, li) => {
      const w = s.x1 - s.x0, next = new Map();
      const put = (key, c, p, hyEnd) => { const prev = next.get(key); if (!prev || c < prev.c) next.set(key, { c, p, hy: hyEnd }); };
      for (const [k0, st] of layer) {
        const w0 = Math.floor(k0 / 64), o0 = k0 % 64;
        if (w0 >= N) { put(k0, st.c + (once ? 0 : 1e9), k0, false); continue; } // text has run out: the slot stays empty
        let nat = 0, chars = 0;
        for (let wi = w0, pieces = 1; wi < N; wi++, pieces++) {
          const a = wi === w0 ? o0 : 0, piece = stream[wi].slice(a);
          // a break inside this word, with a hyphen (never in ragged slots, never twice running)
          if (!s.rag && !s.noHyph) for (const b of breaks[wi]) {
            if (b <= a + 1) continue;
            const frag = stream[wi].slice(a, b) + "-", natB = nat + wd(frag), fitB = natB - (s.noHang ? 0 : wd("-") * 0.85);
            if (fitB + (pieces - 1) * sp * 0.78 > w) break;
            const bad = cost(s, pieces, natB, fitB, chars + frag.length, true, false);
            if (bad === null) continue;
            put(K(wi, b), st.c + (1 + bad) ** 2 / 100 + 60 + (st.hy ? 2000 : 0), k0, true);
          }
          nat += wd(piece); chars += piece.length;
          const fit = nat - (s.noHang ? 0 : hangOf(piece)), last = once && wi === N - 1;
          if (fit + (pieces - 1) * sp * (s.rag ? 1 : 0.78) > w && pieces > 1) break;
          const bad = cost(s, pieces, nat, fit, chars, false, last);
          if (bad !== null) put(K(wi + 1, 0), st.c + (1 + bad) ** 2 / 100, k0, false);
          if (bad === null && pieces === 1 && fit > w) break;
        }
      }
      layer = new Map([...next.entries()].sort((a, b) => a[1].c - b[1].c).slice(0, 120));
      layers.push(layer);
    });
    let end = -1, best = Infinity;
    for (const [k, st] of layer) { const done = Math.floor(k / 64) >= N; if (once && !done) continue; if (k % 64) continue; /* never end mid-word */ const w = Math.floor(k / 64), c = st.c + (!once && !/[.!?…]["”’)]*$/.test(stream[w - 1] || ".") ? 400 : 0); /* a repeated text ends at a sentence's end */ if (c < best) { best = c; end = k; } }
    if (end < 0) { REPORT.overflow = true; return []; }
    const ranges = [];
    for (let i = L.slots.length; i > 0; i--) { const st = layers[i].get(end); ranges.unshift([st.p, end]); end = st.p; }
    const glyphs = [];
    ranges.forEach(([ka, kb], li) => {
      const s = L.slots[li], wslot = s.x1 - s.x0;
      let wa = Math.floor(ka / 64), oa = ka % 64; const wb = Math.floor(kb / 64), ob = kb % 64;
      const pieces = [];
      for (let wi = wa; wi < N && (wi < wb || (wi === wb && ob > 0)); wi++) {
        const a = wi === wa ? oa : 0, b = wi === wb ? ob : stream[wi].length;
        pieces.push({ wi, a, b, text: stream[wi].slice(a, b), hyphen: wi === wb && ob > 0 });
      }
      if (!pieces.length) { REPORT.lines.push({ block: L.id, slot: li, x0: s.x0, x1: s.x1, y: s.y, empty: true }); return; }
      const shown = pieces.map((p) => p.text + (p.hyphen ? "-" : ""));
      const nat = shown.reduce((a, t) => a + wd(t), 0), lastP = shown.at(-1);
      const fit = nat - (s.noHang ? 0 : pieces.at(-1).hyphen ? wd("-") * 0.85 : hangOf(lastP)), gaps = pieces.length - 1;
      const chars = shown.reduce((a, t) => a + t.length, 0);
      const lastLine = once && pieces.at(-1).wi === N - 1 && !pieces.at(-1).hyphen;
      let gap = gaps ? (wslot - fit) / gaps : 0, track = 0;
      const ratio = gaps ? (wslot - fit - Math.min(Math.max(0, wslot - fit - gaps * sp * 1.45), (s.track ?? 0.07) * size * Math.max(0, chars - pieces.length))) / (gaps * sp) : Infinity;
      const loose = !s.rag && !lastLine && !!s.side && ratio > 2.3;
      const rag = s.rag || (loose ? (s.side < 0 ? "left" : "right") : null);
      if (rag || lastLine) gap = sp;
      else if (!gaps) track = Math.min(0.12 * size, (wslot - fit) / Math.max(1, chars - 1));
      else if (gap > sp * 1.45) { track = Math.min((s.track ?? 0.07) * size, ((gap - sp * 1.45) * gaps) / Math.max(1, chars - pieces.length)); gap = (wslot - fit - track * (chars - pieces.length)) / gaps; }
      const lineW = nat + gaps * gap + track * (chars - pieces.length);
      let x = rag === "left" ? s.x1 - lineW : !rag && !lastLine && !gaps && !s.side ? s.x0 + (wslot - lineW) / 2 : s.x0; // a lone word is centred
      const x0line = x;
      pieces.forEach((p, q) => {
        const t = shown[q];
        for (let c = 0; c < t.length; c++) glyphs.push({ ch: t[c], x: x + wd(t.slice(0, c)) + track * c, y: s.y, f: f.key, size, line: li, word: p.wi, token: stream[p.wi], piece: p.a, hyphen: p.hyphen && c === t.length - 1, seg: s.seg, side: s.side, tone: s.tone });
        x += wd(t) + track * (t.length - 1) + gap;
      });
      REPORT.lines.push({ block: L.id, slot: li, x0: s.x0, x1: s.x1, y: s.y, rag: !!rag, last: lastLine, words: pieces.length, gap: gaps ? gap / sp : null, track: track / size, single: !gaps, hyphen: pieces.at(-1).hyphen, left: x0line, right: x0line + lineW });
    });
    REPORT.unfilled += ranges.filter(([ka, kb]) => ka === kb).length;
    REPORT.used = Math.max(REPORT.used || 0, Math.floor(ranges.at(-1)[1] / 64));
    if (L.keep) {
      const kt = L.keep.trim().split(/\s+/), lineOf = new Map(glyphs.map((g) => [g.word, g.line]));
      let pick = -1, d = Infinity;
      for (let j = 0; j + kt.length <= N; j++) {
        if (!lineOf.has(j) || !lineOf.has(j + kt.length - 1)) continue;
        if (kt.every((t, q) => stream[j + q] === t)) {
          const dd = Math.abs(lineOf.get(j) - (L.keepLine ?? 0)) + (lineOf.get(j + kt.length - 1) - lineOf.get(j)) * 40;
          if (dd < d) { d = dd; pick = j; }
        }
      }
      if (pick >= 0) for (const g of glyphs) if (g.word >= pick && g.word < pick + kt.length) g.keep = true;
    }
    return glyphs;
  }

  // ---------------------------------------------------------------- Chinese setting
  const NO_START = new Set([..."，。、；：！？）」』》〉”’…—·"]);
  const NO_END = new Set([..."（「『《〈“‘"]);
  const V_ROT = new Set([..."（）「」『』《》〈〉—…～：；“”‘’"]); // turned a quarter for vertical setting
  const V_SHIFT = new Set([..."，。、"]); // moved to the upper right of their cell
  function setHan(L) {
    const f = L.font, size = f.size, em = size * (L.cell ?? 1);
    const chars = [...L.text.replace(/\s+/g, "")];
    const glyphs = []; let p = 0, kept = -1;
    if (L.natural) { // one line or column at the face's own pitch (a kept sentence, a key word, a tower)
      const s = L.slots[0], n = chars.length, pitch = em + (L.track ?? 0) * size;
      const len = L.vertical ? s.y1 - s.y0 : s.x1 - s.x0, total = (n - 1) * pitch + em;
      const start = L.align === "center" ? (len - total) / 2 : L.align === "right" || L.align === "bottom" ? len - total : 0;
      chars.forEach((ch, q) => {
        const g = { ch, f: f.key, size, line: 0, word: q, keep: !!L.keepAll, token: ch };
        if (L.vertical) { g.x = s.x - size / 2; g.y = s.y0 + start + q * pitch + size * 0.88; if (V_ROT.has(ch)) g.rot = Math.PI / 2; if (V_SHIFT.has(ch)) { g.x += size * 0.55; g.y -= size * 0.6; } }
        else { g.x = s.x0 + start + q * pitch; g.y = s.y; }
        glyphs.push(g);
      });
      REPORT.lines.push({ block: L.id, slot: 0, natural: true, han: true, chars: n });
      return glyphs;
    }
    const at = (i) => chars[i % chars.length];
    L.slots.forEach((s, li) => {
      if (L.keepColumn && li === L.keepLine) {
        // the column that breaks free carries exactly the sentence, set solid from the foot up
        const k = [...L.keep.replace(/\s+/g, "")];
        const rows = Math.max(k.length, Math.floor((s.y1 - s.y0) / em + 0.02));
        for (let q = 0; q < rows; q++) {
          const kept = q < k.length, ch = kept ? k[q] : at(p++);
          const g = { ch, f: f.key, size, line: li, word: kept ? -1 - q : p - 1, keep: kept, x: s.x - size / 2, y: s.y0 + q * em + size * 0.88 };
          if (V_ROT.has(ch)) g.rot = Math.PI / 2; if (V_SHIFT.has(ch)) { g.x += size * 0.55; g.y -= size * 0.6; }
          glyphs.push(g);
        }
        return;
      }
      const len = L.vertical ? s.y1 - s.y0 : s.x1 - s.x0;
      const once = L.repeat === false, left = chars.length - p;
      if (once && left <= 0) { REPORT.lines.push({ block: L.id, slot: li, empty: true }); return; }
      let n = Math.max(1, Math.floor(len / em + 0.02));
      const last = once && left <= n + (NO_START.has(at(p + left - 1)) ? 1 : 0);
      if (last) n = Math.min(n, left);
      else {
        if (NO_END.has(at(p + n - 1))) n -= 1;
        if (once && left - n === 1 && !NO_START.has(at(p + n))) n -= 1; // never leave one character alone on the last line
      }
      let hang = !last && NO_START.has(at(p + n)) ? 1 : 0; // a closing mark hangs past the end of the line
      if (once && p + n + hang > chars.length) hang = 0;
      if (last && NO_START.has(at(p + n - 1)) && n > 1 && n * em > len + 0.5) { n -= 1; hang = 1; }
      const step = last ? em : n > 1 ? (len - em) / (n - 1) : 0;
      REPORT.lines.push({ block: L.id, slot: li, han: true, chars: n + hang, step: step / em, last, first: at(p), end: at(p + n + hang - 1) });
      for (let q = 0; q < n + hang; q++) {
        const ch = at(p + q), along = (q < n ? q * step : (n - 1) * step + em * 0.92);
        const g = { ch, f: f.key, size, line: li, word: p + q, idx: (p + q) % chars.length };
        if (L.vertical) { g.x = s.x - size / 2; g.y = s.y0 + along + size * 0.88; if (V_ROT.has(ch)) g.rot = Math.PI / 2; if (V_SHIFT.has(ch)) { g.x += size * 0.55; g.y -= size * 0.6; } }
        else { g.x = s.x0 + along; g.y = s.y; }
        glyphs.push(g);
      }
      p += n + hang;
    });
    if (L.repeat === false && !L.keepColumn && p < chars.length) { REPORT.overflow = true; REPORT.left = chars.length - p; }
    REPORT.used = Math.max(REPORT.used || 0, p);
    if (L.keep && !L.keepColumn) {
      const k = [...L.keep.replace(/\s+/g, "")], src = chars.join("");
      const at0 = src.indexOf(k.join(""));
      if (at0 < 0) throw new Error(`the sentence to keep ("${L.keep}") was not found in the text`);
      // nearest occurrence (in the repeated stream) to the target line
      let best = null;
      for (let base = 0; base < p; base += chars.length) {
        const g0 = glyphs.find((g) => g.word === base + at0);
        if (!g0) continue;
        const d = Math.abs(g0.line - (L.keepLine ?? 0));
        if (!best || d < best.d) best = { d, w: base + at0 };
      }
      kept = best ? best.w : -1;
      for (const g of glyphs) if (g.word >= kept && g.word < kept + k.length) g.keep = true;
    }
    return glyphs;
  }

  // ---------------------------------------------------------------- glyph sprites and hulls
  function hull(pts) {
    pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const lo = [], up = [];
    for (const p of pts) { while (lo.length >= 2 && cr(lo.at(-2), lo.at(-1), p) <= 0) lo.pop(); lo.push(p); }
    for (const p of pts.slice().reverse()) { while (up.length >= 2 && cr(up.at(-2), up.at(-1), p) <= 0) up.pop(); up.push(p); }
    const h = lo.slice(0, -1).concat(up.slice(0, -1));
    // Visvalingam: drop the least important corner until 14 remain
    while (h.length > 14) {
      let mi = 0, ma = Infinity;
      for (let i = 0; i < h.length; i++) { const a = h[(i + h.length - 1) % h.length], b = h[i], c = h[(i + 1) % h.length]; const ar = Math.abs(cr(a, b, c)); if (ar < ma) { ma = ar; mi = i; } }
      h.splice(mi, 1);
    }
    return h;
  }
  function centroid(h) {
    let A = 0, cx = 0, cy = 0;
    for (let i = 0; i < h.length; i++) { const [x0, y0] = h[i], [x1, y1] = h[(i + 1) % h.length], c = x0 * y1 - x1 * y0; A += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c; }
    if (Math.abs(A) < 1e-6) return [h[0][0], h[0][1]];
    return [cx / (3 * A), cy / (3 * A)];
  }
  function glyphShape(ch, f, size) {
    const K = 4, s = size * K, pad = Math.ceil(s * 0.4), wd = width(ch, fontCss(f, s)) + pad * 2, ht = s * 1.9 + pad * 2;
    const c = canvas(wd, ht), g = c.getContext("2d", { willReadFrequently: true });
    g.font = fontCss(f, s); g.fillStyle = "#000"; g.textBaseline = "alphabetic";
    const ox = pad, oy = pad + s * 1.2;
    g.fillText(ch, ox, oy);
    const d = g.getImageData(0, 0, c.width, c.height).data, pts = [];
    let any = false;
    for (let y = 0; y < c.height; y++) {
      let l = -1, r = -1;
      for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 110) { if (l < 0) l = x; r = x; }
      if (l >= 0) { any = true; pts.push([(l - ox) / K, (y - oy) / K], [(r + 1 - ox) / K, (y - oy) / K], [(l - ox) / K, (y + 1 - oy) / K], [(r + 1 - ox) / K, (y + 1 - oy) / K]); }
    }
    if (!any) return null;
    const h = hull(pts), [cx, cy] = centroid(h);
    return { hull: h.map(([x, y]) => [x - cx, y - cy]), cx, cy };
  }

  function grainTile(seed, n = 256) {
    const c = canvas(n, n), g = c.getContext("2d"), im = g.createImageData(n, n), r = rng(seed);
    for (let i = 0; i < n * n; i++) { const v = 128 + (r() - 0.5) * 120 + (r() < 0.015 ? (r() - 0.5) * 200 : 0); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
    return c;
  }

  function makeSprites(glyphs, pal, sc, fonts) {
    const shapes = new Map(), sprites = new Map(), tile = grainTile(91);
    const sh = S.shadow;
    for (const gl of glyphs) {
      const f = fonts[gl.f], key = `${gl.f}|${gl.size}|${gl.ch}`;
      if (!shapes.has(key)) shapes.set(key, glyphShape(gl.ch, f, gl.size));
      const shp = shapes.get(key);
      if (!shp) { gl.skip = true; continue; }
      gl.hull = shp.hull; gl.cx = gl.x + shp.cx; gl.cy = gl.y + shp.cy; gl.key = key; gl.a = gl.rot || 0;
      if (gl.rot) { // rotate the rest pose about the glyph's cell centre
        const ccx = gl.x + gl.size / 2, ccy = gl.y - gl.size * 0.38, dx = gl.cx - ccx, dy = gl.cy - ccy;
        gl.cx = ccx - dy; gl.cy = ccy + dx;
      }
      const tone = gl.keep && pal.accent ? "accent" : gl.tone && pal[gl.tone] ? gl.tone : "ink";
      const variant = (gl.word * 7 + gl.line) % 3, skey = `${key}|${tone}|${variant}`;
      gl.sprite = skey;
      if (sprites.has(skey)) continue;
      const size = gl.size * sc, pad = Math.ceil(size * 0.5 + sh.blur * sc * 2 + 4), wd = width(gl.ch, fontCss(f, size)) + pad * 2, ht = size * 1.9 + pad * 2;
      const ox = pad, oy = pad + size * 1.2;
      const ink = canvas(wd, ht), g = ink.getContext("2d");
      g.font = fontCss(f, size); g.fillStyle = pal[tone]; g.fillText(gl.ch, ox, oy);
      // ink is not flat: a fine grain lightens and darkens it a little, as cut card or pressed ink would
      g.globalCompositeOperation = "source-atop"; g.globalAlpha = pal.inkGrain ?? 0.16;
      g.drawImage(tile, -variant * 61, -variant * 37); g.drawImage(tile, 256 - variant * 61, -variant * 37);
      g.globalAlpha = 1; g.globalCompositeOperation = "source-atop"; g.fillStyle = pal[tone]; g.globalAlpha = 0.55; g.fillRect(0, 0, wd, ht);
      if (pal.chalk) { // chalk type: the stick skips over the slate's tooth, so the letter is speckled with holes and soft at the edge
        g.globalAlpha = 1; g.globalCompositeOperation = "destination-out";
        const cr = rng(variant * 31 + ht), n = Math.round(wd * ht * 0.022);
        for (let k = 0; k < n; k++) { const v = cr(); g.fillStyle = `rgba(0,0,0,${0.25 + v * 0.6})`; const r0 = (0.7 + cr() * 1.0) * sc; g.fillRect(cr() * wd, cr() * ht, r0, r0 * (0.6 + cr())); }
        g.globalCompositeOperation = "source-over";
        const soft = canvas(wd, ht), so = soft.getContext("2d"); so.filter = `blur(${0.45 * sc}px)`; so.drawImage(ink, 0, 0); g.clearRect(0, 0, wd, ht); g.globalAlpha = 1; g.drawImage(soft, 0, 0); g.globalAlpha = 0.55; g.drawImage(ink, 0, 0); g.globalAlpha = 1;
      }
      const shd = canvas(wd, ht), h = shd.getContext("2d");
      h.filter = `blur(${sh.blur * sc}px)`; h.font = g.font; h.fillStyle = pal.shade; h.fillText(gl.ch, ox, oy);
      const tight = canvas(wd, ht), t = tight.getContext("2d"); // a tight contact shadow under the blur
      t.filter = `blur(${0.5 * sc}px)`; t.font = g.font; t.fillStyle = pal.shade; t.fillText(gl.ch, ox, oy);
      // body origin = hull centroid; store where it sits in sprite pixels
      sprites.set(skey, { ink, shd, tight, ox: ox + shp.cx * sc, oy: oy + shp.cy * sc });
    }
    return sprites;
  }

  // ---------------------------------------------------------------- grounds: paper and stone
  function noiseLayer(g, W, H, cells, amp, r, mode) {
    const cw = Math.max(2, Math.round(cells * (W / Math.max(W, H)))) + 1, ch = Math.max(2, Math.round(cells * (H / Math.max(W, H)))) + 1;
    const c = canvas(cw, ch), x = c.getContext("2d"), im = x.createImageData(cw, ch);
    for (let i = 0; i < cw * ch; i++) { const v = 128 + (r() - 0.5) * 255; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0);
    g.save(); g.globalCompositeOperation = mode || "soft-light"; g.globalAlpha = amp; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(c, 0, 0, cw - 1, ch - 1, 0, 0, W, H); g.restore();
  }
  function makeGround(pal, W, H, sc, seed) {
    const c = canvas(W * sc, H * sc), g = c.getContext("2d"), r = rng(seed), w = c.width, h = c.height;
    g.fillStyle = pal.ground; g.fillRect(0, 0, w, h);
    if (pal.texture === "slate") return slateGround(g, w, h, r, sc, W, H, seed);
    if (pal.texture === "newsprint") newsprintGround(g, w, h, r, sc, W, H);
    const stone = pal.texture === "stone";
    for (const [cells, amp] of stone ? [[5, 0.16], [14, 0.14], [40, 0.13], [140, 0.12], [420, 0.1]] : [[4, 0.1], [16, 0.08], [60, 0.08], [220, 0.07]]) noiseLayer(g, w, h, cells, amp, r);
    if (stone) {
      // limestone: pale and dark speckle, small shell fragments, and a few faint hairline veins
      const n = (W * H) / 140;
      for (let i = 0; i < n; i++) {
        const x = r() * w, y = r() * h, rad = (0.3 + r() ** 3 * 1.6) * sc, dark = r() < 0.62;
        g.fillStyle = dark ? `rgba(60,55,48,${0.08 + r() * 0.22})` : `rgba(255,252,244,${0.18 + r() * 0.3})`;
        g.beginPath(); g.ellipse(x, y, rad, rad * (0.6 + r() * 0.4), r() * 3, 0, 7); g.fill();
      }
      for (let i = 0; i < (W * H) / 9000; i++) {
        const x = r() * w, y = r() * h, rad = (1.5 + r() * 3.5) * sc; g.strokeStyle = `rgba(90,82,70,${0.08 + r() * 0.08})`; g.lineWidth = 0.6 * sc;
        g.beginPath(); g.arc(x, y, rad, r() * 6, r() * 6 + 1.5 + r() * 2); g.stroke();
      }
      g.lineCap = "round";
      for (let v = 0; v < 4; v++) {
        let x = r() * w, y = r() * h, a = r() * 6; g.strokeStyle = `rgba(80,74,66,${0.05 + r() * 0.05})`; g.lineWidth = (0.5 + r() * 0.8) * sc;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 160; k++) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 6 * sc; y += Math.sin(a) * 6 * sc; g.lineTo(x, y); }
        g.stroke();
      }
    } else {
      // paper: long pale fibres and short dark ones, then the tooth
      g.lineCap = "round";
      for (let i = 0; i < (W * H) / 420; i++) {
        const x = r() * w, y = r() * h, len = (4 + r() ** 2 * 26) * sc, a = r() * Math.PI, bend = (r() - 0.5) * 0.6, light = r() < 0.7;
        g.strokeStyle = light ? `rgba(255,253,248,${0.05 + r() * 0.08})` : `rgba(70,60,50,${0.03 + r() * 0.05})`;
        g.lineWidth = (0.35 + r() * 0.5) * sc;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + bend) * len / 2, y + Math.sin(a + bend) * len / 2, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
      }
      for (let i = 0; i < (W * H) / 30000; i++) { g.fillStyle = `rgba(80,66,50,${0.06 + r() * 0.1})`; g.beginPath(); g.arc(r() * w, r() * h, (0.4 + r() * 0.8) * sc, 0, 7); g.fill(); }
    }
    const tile = grainTile(seed + 3, 512), pat = g.createPattern(tile, "repeat"); pat.setTransform(new DOMMatrix().scale(sc * 0.7));
    g.save(); g.globalCompositeOperation = "soft-light"; g.globalAlpha = stone ? 0.36 : 0.26; g.fillStyle = pat; g.fillRect(0, 0, w, h); g.restore();
    return c;
  }

  // slate: dark honed slate, a cleaned board's ghosts of old chalk (broad, faint, wiped in arcs), dust in the tooth
  function slateGround(g, w, h, r, sc, W, H, seed) {
    for (const [cells, amp] of [[4, 0.12], [12, 0.1], [50, 0.1], [200, 0.09], [600, 0.08]]) noiseLayer(g, w, h, cells, amp, r);
    g.lineCap = "round";
    for (let i = 0; i < 9; i++) { // wiped arcs: the eraser's sweep left a pale bloom
      const cx = r() * w, cy = r() * h, rad = (180 + r() * 420) * sc, a0 = r() * 6.3, span = 0.8 + r() * 1.6;
      g.strokeStyle = `rgba(235,232,222,${0.018 + r() * 0.02})`; g.lineWidth = (60 + r() * 110) * sc; g.filter = `blur(${18 * sc}px)`;
      g.beginPath(); g.arc(cx, cy, rad, a0, a0 + span); g.stroke();
    }
    g.filter = "none";
    // dust in the tooth: sparse and soft, a little larger than a device pixel, so it holds still on screen
    // (fine per-pixel speckle shimmers as the camera moves and costs the encoder dearly)
    for (let i = 0; i < (W * H) / 220; i++) { const v = r(); g.fillStyle = `rgba(230,226,216,${0.03 + v * v * 0.07})`; const s0 = (0.5 + r() * 0.7) * sc; g.beginPath(); g.arc(r() * w, r() * h, s0, 0, 6.29); g.fill(); }
    for (let v = 0; v < 3; v++) { // faint natural veins of the slate
      let x = r() * w, y = r() * h, a = r() * 6; g.strokeStyle = `rgba(0,0,0,${0.08 + r() * 0.06})`; g.lineWidth = (0.6 + r() * 0.8) * sc;
      g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 120; k++) { a += (r() - 0.5) * 0.35; x += Math.cos(a) * 8 * sc; y += Math.sin(a) * 8 * sc; g.lineTo(x, y); } g.stroke();
    }
    const tile = grainTile(seed + 3, 512), pat = g.createPattern(tile, "repeat"); pat.setTransform(new DOMMatrix().scale(sc * 0.8));
    g.save(); g.globalCompositeOperation = "soft-light"; g.globalAlpha = 0.32; g.fillStyle = pat; g.fillRect(0, 0, w, h); g.restore();
    return g.canvas;
  }
  // newsprint: groundwood paper and short grey fibres
  function newsprintGround(g, w, h, r, sc, W, H) {
    // (no show-through of the other side: at film scale it read as a muddy double exposure)
    g.lineCap = "round";
    for (let i = 0; i < (W * H) / 260; i++) { const x = r() * w, y = r() * h, len = (2 + r() * 7) * sc, a = r() * Math.PI; g.strokeStyle = `rgba(${r() < 0.5 ? "90,82,70" : "255,252,240"},${0.05 + r() * 0.08})`; g.lineWidth = (0.3 + r() * 0.5) * sc; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke(); }
  }

  TL._state = () => S;
  TL._helpers = { canvas, rng, grainTile, fontCss, width };

  // ---------------------------------------------------------------- public API
  TL.setup = async (L) => {
    await document.fonts.ready;
    // every character must be loaded before hulls are taken, or a fallback face gives the wrong shape
    for (const f of Object.values(L.fonts)) for (let k = 0; k < (L.sample || "Ag").length; k += 60) await document.fonts.load(fontCss(f, 40), (L.sample || "Ag").slice(k, k + 60));
    const W = L.W, H = L.H, sc = L.scale || 1;
    const el = document.getElementById("stage"); el.width = W * sc; el.height = H * sc; el.style.width = W + "px"; el.style.height = H + "px";
    S = { L, W, H, sc, pal: L.palette, ctx: el.getContext("2d"), shadow: L.shadow || { dx: 1.1, dy: 1.8, blur: 2.2, alpha: 0.32, tight: 0.35 } };
    REPORT = { lines: [], unfilled: 0, overflow: false };
    const glyphs = [];
    for (const block of L.blocks) {
      const B = { ...block, font: L.fonts[block.font] };
      B.font.key = block.font;
      const set = block.script === "han" ? setHan(B) : setLatin(B);
      set.forEach((g) => { g.block = block.id; g.role = block.role; if (block.tone && !g.tone) g.tone = block.tone; });
      glyphs.push(...set);
    }
    if (L.layoutOnly) return { report: REPORT, count: glyphs.length };
    S.sprites = makeSprites(glyphs, S.pal, sc, L.fonts);
    S.glyphs = glyphs.filter((g) => !g.skip && g.ch.trim());
    S.ground = makeGround(S.pal, W, H, sc, L.seed || 7);
    // static captions (credit) are printed straight on the ground
    const gg = S.ground.getContext("2d");
    const capBoxes = [];
    for (const cap of L.captions || []) {
      const f = L.fonts[cap.font];
      { mctx.font = fontCss(f, cap.size); mctx.letterSpacing = `${(cap.tracking || 0) * cap.size}px`; const w = mctx.measureText(cap.text).width; mctx.letterSpacing = "0px"; const x0 = cap.align === "center" ? cap.x - w / 2 : cap.align === "right" ? cap.x - w : cap.x; capBoxes.push({ text: cap.text, x0, x1: x0 + w, y0: cap.y - cap.size * 0.8, y1: cap.y + cap.size * 0.25, size: cap.size, tone: cap.tone || "ink" }); } gg.font = fontCss(f, cap.size * sc); gg.fillStyle = S.pal[cap.tone || "ink"]; gg.globalAlpha = cap.alpha ?? 1;
      gg.letterSpacing = `${(cap.tracking || 0) * cap.size * sc}px`; gg.textAlign = cap.align || "left";
      gg.fillText(cap.text, cap.x * sc, cap.y * sc); gg.globalAlpha = 1;
    }
    return { W, H, report: REPORT, captions: capBoxes, glyphs: S.glyphs.map((g) => ({ ch: g.ch, x: g.cx, y: g.cy, a: g.a, hull: g.hull, size: g.size, line: g.line, word: g.word, keep: !!g.keep, role: g.role, block: g.block, left: g.x, base: g.y, seg: g.seg, side: g.side, token: g.token, piece: g.piece, hyphen: !!g.hyphen, tone: g.tone || (g.keep && S.pal.accent ? "accent" : "ink") })) };
  };

  /** Advance width of a text in a face at a size (Node sizes the landform from real measurements). */
  TL.measure = async (items, fonts, sample) => {
    await document.fonts.ready;
    for (const f of Object.values(fonts)) await document.fonts.load(fontCss(f, 40), sample || "Ag");
    return items.map(({ text, font, size }) => width(text, fontCss(fonts[font], size)));
  };

})();
