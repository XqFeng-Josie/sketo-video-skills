// sketo-shared deck 1.4.1 sha256:21bd085a04b517df2d195dc3675d5e37341307607b22e64073e457fa354abe33: copied from skills/_shared; edit there and re-sync
// The deck export: deck.html in headless Chrome -> deck.pdf (vector), slides/slide-NN.png,
// contact-sheet.jpg and cover.png, plus everything the checks measure (check.mjs judges it).
//
//   import { exportDeck } from "./deck/export.mjs";
//   const ex = await exportDeck({ html: "<out>/deck.html", out, chrome: findChrome() });
//   // ex = { pdf, pngs: [abs paths], contactSheet, cover, probes }
//
// One page at 1920×1080, device pixel ratio 1, opened from file:// with the network off. In order:
//   1. the runtime smoke test: from slide 1, press → (total steps + slides − 1) times and record each state;
//   2. deck.finalState() (every step shown, no transitions), then every declared @font-face is loaded and
//      checked, and every <img> is checked;
//   3. for each slide: deck.go(i), a PNG, the lint probe items and the deck measures (text boxes, sizes,
//      clipping, ornaments, visible text) inside the slide, and a text-free PNG (glyphs made transparent;
//      images, ornaments, plates and backgrounds stay) for the lint's exact `bg`. A slide where an
//      ornament marked data-ornament="overlap" meets a text box gets two more PNGs, with ornaments hidden
//      (with and without text), so the check can find glyph ink under the ornament; a slide with chart
//      marks (data-mark) gets one with marks and text hidden, the ground each mark is judged against;
//   4. Page.printToPDF with the page size from runtime.css (@page 1920px 1080px) and backgrounds;
//   5. the contact sheet (a grid of the slide PNGs) and the cover (slide 1).
// probes.tmp holds the text-free PNGs; checkDeck removes it (or call removeProbes(probes)).
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { findChrome, launch, removeProfileSync } from "../chrome.mjs";
import { probeSource } from "../sketo-lint/lint.mjs";

export const STAGE = { width: 1920, height: 1080 };
const pad2 = (n) => String(n).padStart(2, "0");
const LOCAL = /^(file|data|about|blob|chrome|devtools):/i;

/** Remove the temporary folder of an export's probes (the text-free PNGs). */
export function removeProbes(probes) {
  if (probes?.tmp) { try { rmSync(probes.tmp, { recursive: true, force: true }); } catch {} }
}

// ---------------------------------------------------------------- page-side helpers (sent with Runtime.evaluate)

// Marks text, measures a slide and toggles the text-free and ornament-free passes. Installed once.
const PAGE_HELPERS = String.raw`(() => {
  if (window.__deckExport) return true;
  const css = document.createElement("style");
  css.textContent = [
    ".deck-notext .deck [data-lint=text], .deck-notext .deck [data-lint=text] * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; text-decoration-color: transparent !important; -webkit-text-stroke-color: transparent !important; caret-color: transparent !important; }",
    ".deck-notext .deck svg [data-lint=text], .deck-notext .deck svg [data-lint=text] * { fill: transparent !important; stroke: transparent !important; }",
    ".deck-notext .deck li::marker { color: transparent !important; }",
    ".deck-noorn .deck [data-ornament] { visibility: hidden !important; }",
    ".deck-nomark .deck [data-mark] { visibility: hidden !important; }",
    ".deck-capture *, .deck-capture *::before, .deck-capture *::after { animation-play-state: paused !important; }",
  ].join("\n");
  document.head.appendChild(css);
  document.documentElement.classList.add("deck-capture");

  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const visible = (el) => {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || +st.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const slideOf = (i) => document.querySelector('.deck > .slide[data-index="' + i + '"]');
  const isSvgInner = (el) => el instanceof SVGElement && !!el.ownerSVGElement;
  const INLINE = new Set(["inline", "contents"]);

  // Animations and transitions end (finite) or hold (looping), so every pass draws the same frame.
  function settle() {
    for (const a of document.getAnimations ? document.getAnimations() : []) {
      try { if ((a.effect && a.effect.getComputedTiming().endTime) !== Infinity) a.finish(); else { a.pause(); a.currentTime = 0; } } catch (e) { try { a.pause(); } catch (e2) {} }
    }
    return true;
  }

  // Text becomes data-lint="text", one item per block: an element with its own text, or for text in
  // inline children (strong, em, span) the nearest block ancestor; a whole SVG <text>. Text inside an
  // element the style marked data-lint="text" stays with it; other data-lint marks (art, box) stay as they are.
  function mark(slide) {
    const all = [...slide.querySelectorAll("*")].filter((e) => !e.closest("aside.notes"));
    const inMarked = (el) => { for (let a = el; a && a !== slide; a = a.parentElement) if (a.dataset && a.dataset.lint === "text") return true; return false; };
    const targets = new Set();
    for (const el of all) {
      let t = null;
      if (el instanceof SVGElement) { if (el.tagName.toLowerCase() === "text" && el.textContent.trim()) t = el; }
      else if (ownText(el)) {
        t = el;
        while (t !== slide && INLINE.has(getComputedStyle(t).display) && t.parentElement && t.parentElement !== slide) t = t.parentElement;
      }
      if (t && !inMarked(t)) targets.add(t);
    }
    for (const t of targets) {
      let nested = false;
      for (let a = t.parentElement; a && a !== slide; a = a.parentElement) if (targets.has(a)) { nested = true; break; }
      if (!nested && !t.hasAttribute("data-lint")) t.setAttribute("data-lint", "text"); // a style's logo, box or art mark stays
    }
    for (const el of slide.querySelectorAll("svg [data-lint=text]")) {
      const fill = getComputedStyle(el).fill;
      if (/^rgb/.test(fill)) el.style.color = fill;
    }
  }

  // ---- geometry: transforms are undone to read layout boxes, then each box is mapped back as a quad
  function angle(v) { const n = parseFloat(v); return /rad$/.test(v) ? n * 180 / Math.PI : /turn$/.test(v) ? n * 360 : /grad$/.test(v) ? n * 0.9 : n; }
  function ownMatrix(el) {
    const st = getComputedStyle(el);
    let m = new DOMMatrix();
    if (st.translate && st.translate !== "none") {
      const [x = "0", y = "0"] = st.translate.split(/\s+/);
      const px = (v, size) => (/%$/.test(v) ? parseFloat(v) / 100 * size : parseFloat(v) || 0);
      m = m.translate(px(x, el.offsetWidth || 0), px(y, el.offsetHeight || 0));
    }
    if (st.rotate && st.rotate !== "none") { const p = st.rotate.trim().split(/\s+/); m = m.rotate(angle(p[p.length - 1])); }
    if (st.scale && st.scale !== "none") { const [sx, sy] = st.scale.split(/\s+/).map(parseFloat); m = m.scale(sx, sy === undefined || isNaN(sy) ? sx : sy); }
    if (st.transform && st.transform !== "none") m = m.multiply(new DOMMatrix(st.transform));
    return m.isIdentity ? null : m;
  }
  const PROPS = ["transform", "translate", "rotate", "scale"];
  const SAVE = [...PROPS, "transition"];
  function untransformed(slide, fn) {
    const list = [];
    for (const el of [slide, ...slide.querySelectorAll("*")]) {
      if (isSvgInner(el)) continue;
      const m = ownMatrix(el);
      if (!m) continue;
      const [ox, oy] = getComputedStyle(el).transformOrigin.split(" ").map(parseFloat);
      list.push({ el, m, ox: ox || 0, oy: oy || 0, saved: SAVE.map((p) => [p, el.style.getPropertyValue(p), el.style.getPropertyPriority(p)]) });
    }
    // transition: none in the same change, so no transform transition starts (and none on the way back)
    for (const t of list) for (const p of SAVE) t.el.style.setProperty(p, "none", "important");
    try {
      for (const t of list) { const r = t.el.getBoundingClientRect(); t.o = { x: r.left + t.ox, y: r.top + t.oy }; }
      const chain = (el) => list.filter((t) => t.el === el || t.el.contains(el)).reverse(); // innermost first (document order is outer first)
      const maps = new Map();
      const map = (el) => { if (maps.has(el)) return maps.get(el); const c = chain(el); const f = (x, y) => { let p = new DOMPoint(x, y); for (const t of c) { const q = t.m.transformPoint(new DOMPoint(p.x - t.o.x, p.y - t.o.y)); p = new DOMPoint(q.x + t.o.x, q.y + t.o.y); } return [p.x, p.y]; }; maps.set(el, f); return f; };
      const scaleOf = (el) => { let m = new DOMMatrix(); for (const t of chain(el)) m = t.m.multiply(m); return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)); };
      return fn({ map, scaleOf });
    } finally {
      const put = (t, keep) => { for (const [p, v, pr] of t.saved) { if (keep(p)) continue; if (v) t.el.style.setProperty(p, v, pr); else t.el.style.removeProperty(p); } };
      for (const t of list) put(t, (p) => p === "transition");
      for (const t of list) getComputedStyle(t.el).transform; // apply the transforms before transitions return
      for (const t of list) put(t, (p) => p !== "transition");
    }
  }
  const quadOf = (f, b) => [f(b.x0, b.y0), f(b.x1, b.y0), f(b.x1, b.y1), f(b.x0, b.y1)];
  const svgQuad = (el, trimEm) => {
    const b = el.getBBox(), m = el.getScreenCTM();
    if (!m) return null;
    let y0 = b.y, y1 = b.y + b.height;
    if (trimEm) { const cut = Math.max(0, (b.height / trimEm.lines - trimEm.size * 1.1) / 2); y0 += cut; y1 = Math.max(y0 + 1, y1 - cut); }
    return [[b.x, y0], [b.x + b.width, y0], [b.x + b.width, y1], [b.x, y1]].map(([x, y]) => { const p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y]; });
  };
  const aabb = (quads) => { const xs = quads.flat().map((p) => p[0]), ys = quads.flat().map((p) => p[1]); return { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }; };

  // Line boxes of an element's text in layout space: each text-node rect, less the part of the glyph
  // content area outside the line box (line-height below ascent + descent). Text inside an ornament it
  // holds is left out.
  function lineBoxes(el) {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const out = [];
    let n;
    while ((n = walker.nextNode())) {
      if (!n.textContent.trim()) continue;
      const p = n.parentElement;
      if (p && p !== el && p.closest("[data-ornament]") && !el.closest("[data-ornament]")) continue;
      if (p && p !== el && !visible(p)) continue;
      const lh = parseFloat(getComputedStyle(p || el).lineHeight);
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        if (!(r.width > 0 && r.height > 0)) continue;
        const cut = lh > 0 ? Math.max(0, (r.height - lh) / 2) : 0;
        out.push({ x0: r.left, y0: r.top + cut, x1: r.right, y1: Math.max(r.top + cut + 1, r.bottom - cut), top: r.top });
      }
    }
    return out;
  }
  const clipping = (st) => [st.overflowX, st.overflowY].some((v) => v !== "visible");
  const ROLE_BY_TAG = { H1: "headline", H2: "title", H3: "title", H4: "title", LI: "item", P: "body", FIGCAPTION: "caption", BUTTON: "button", A: "link" };
  const first = (fam) => String(fam || "").split(",")[0].replace(/["']/g, "").trim();
  const describe = (el) => el.tagName.toLowerCase() + (el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : "");

  // A plate: a card or panel that text sits on. The nearest element from the text up (itself included,
  // the slide excluded) with [data-plate], a painted background (alpha > 0.05 or an image) or a visible
  // border on 3 or more sides; data-plate="none" opts an element out, and anything covering 90% or more
  // of the slide (a full-bleed field) is never a plate. SVG text starts from its nearest HTML ancestor.
  // The alpha of a computed colour: "transparent", legacy rgba(r, g, b, a), and any modern form with a
  // "/ a" suffix (rgb, color(), oklch(), lab() …), the alpha as a number or a percentage.
  function alpha(c) {
    c = String(c || "").trim();
    if (!c || c === "transparent" || c === "none") return 0;
    const pct = (v) => (/%$/.test(v) ? parseFloat(v) / 100 : parseFloat(v));
    const slash = /\/\s*([-\d.e]+%?)\s*\)\s*$/.exec(c);
    if (slash) return pct(slash[1]);
    const legacy = /^rgba?\(([^)]*)\)$/.exec(c);
    if (legacy && legacy[1].includes(",")) { const p = legacy[1].split(",").map((x) => x.trim()); return p.length > 3 ? pct(p[3]) : 1; }
    return 1;
  }
  const painted = (st) => {
    if (alpha(st.backgroundColor) > 0.05 || (st.backgroundImage && st.backgroundImage !== "none")) return true;
    let sides = 0;
    for (const s of ["Top", "Right", "Bottom", "Left"]) if (parseFloat(st["border" + s + "Width"]) > 0 && !/none|hidden/.test(st["border" + s + "Style"]) && alpha(st["border" + s + "Color"]) > 0.05) sides++;
    return sides >= 3;
  };
  // a ::before or ::after that paints the panel: painted by the same rules and covering 80% of the element
  function pseudoPanel(a) {
    const area = a.offsetWidth * a.offsetHeight;
    if (!(area > 0)) return false;
    for (const which of ["::before", "::after"]) {
      const st = getComputedStyle(a, which);
      if (!st || st.content === "none" || st.content === "normal" || st.display === "none" || st.visibility === "hidden") continue;
      if (!painted(st)) continue;
      const px = (v) => parseFloat(v) || 0;
      let w = px(st.width), h = px(st.height);
      if (st.boxSizing !== "border-box") { w += px(st.paddingLeft) + px(st.paddingRight) + px(st.borderLeftWidth) + px(st.borderRightWidth); h += px(st.paddingTop) + px(st.paddingBottom) + px(st.borderTopWidth) + px(st.borderBottomWidth); }
      if (w * h >= 0.8 * area) return true;
    }
    return false;
  }
  const plateCache = new Map();
  function isPlate(a) {
    if (plateCache.has(a)) return plateCache.get(a);
    const mark = a.getAttribute("data-plate");
    const v = mark === "none" || mark === "free" ? false : mark !== null ? true : painted(getComputedStyle(a)) || pseudoPanel(a);
    plateCache.set(a, v);
    return v;
  }
  // The plate a text sits on: from the text's parent outward (SVG text: from its nearest HTML ancestor).
  // data-plate="none" lets the walk pass an element; zero-area elements and fields of 90% of the slide or
  // more are passed too. None when the text, or an element on the way, is data-plate="free".
  function plateOf(el, slide, slideArea) {
    let a;
    if (el instanceof SVGElement) { a = el; while (a && a instanceof SVGElement) a = a.parentElement; }
    else { if (el.getAttribute("data-plate") === "free") return null; a = el.parentElement; }
    for (; a && a !== slide; a = a.parentElement) {
      if (a.getAttribute("data-plate") === "free") return null;
      if (!isPlate(a)) continue;
      const r = a.getBoundingClientRect();
      if (!(r.width * r.height > 0) || r.width * r.height >= 0.9 * slideArea) continue;
      return a;
    }
    return null;
  }

  // D11: glyph ink of stacked display lines (48 px and up). Each character's box comes from a Range (its
  // x-extent and the content area of its line); its ink above and below the baseline from canvas
  // measureText in the same face, weight, style and size (times the element's scale). Characters of every
  // display text and lettered art on the slide are grouped into lines by baseline (within 4 px); for two
  // lines one above the other, characters that overlap horizontally must keep their ink apart. Text under
  // a rotation is measured with the transforms undone (untransformed) and compared only with lines of the
  // same rotated element, where rotation keeps distances; SVG text is left out. Returns the worst gap per
  // pair of lines that come within 2 px or 0.08 em of the larger size (CLOSE_EM: a taste note).
  const inkCv = document.createElement("canvas").getContext("2d");
  const DISPLAY_PX = 48, CLOSE_EM = 0.08;
  const rotates = (m) => !!m && (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6);
  // the nearest element from el outward (el included, the slide's parent excluded) that rotates or skews
  function turnedRoot(el, slide) {
    for (let a = el; a && a !== slide.parentElement; a = a.parentElement) if (rotates(ownMatrix(a))) return a;
    return null;
  }
  function turned(el, slide) { return !!turnedRoot(el, slide); }
  // The glyph ink of every character in els at minPx and up: [{ ch, owner, x0, x1, base, top, bot, px }].
  // opts.turned: measure rotated elements too (call inside untransformed; opts.scaleOf gives each one's scale).
  function charInks(slide, els, minPx, opts = {}) {
    const chars = [];
    const range = document.createRange();
    for (const { el, owner } of els) {
      if (el instanceof SVGElement || (!opts.turned && turned(el, slide))) continue;
      const k = opts.scaleOf ? opts.scaleOf(el) || 1 : 1;
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const p = node.parentElement;
        if (!p || !node.data.trim()) continue;
        if (p !== el && p.closest("[data-ornament]") && !el.closest("[data-ornament]")) continue;
        if (p !== el && !visible(p)) continue;
        const cs = getComputedStyle(p);
        const css = parseFloat(cs.fontSize);
        inkCv.font = cs.fontStyle + " " + cs.fontWeight + " " + css + "px " + cs.fontFamily;
        const fm = inkCv.measureText("Hg");
        const content = fm.fontBoundingBoxAscent + fm.fontBoundingBoxDescent;
        const upper = cs.textTransform === "uppercase", lower = cs.textTransform === "lowercase";
        for (let j = 0; j < node.length; j++) {
          let ch = node.data[j];
          if (/\s/.test(ch)) continue;
          if (/[\uD800-\uDBFF]/.test(ch)) { ch = node.data.slice(j, j + 2); }
          range.setStart(node, j); range.setEnd(node, j + ch.length);
          if (ch.length === 2) j++;
          const rect = [...range.getClientRects()].find((q) => q.width > 0 && q.height > 0);
          if (!rect) continue;
          let sc = content > 0 ? rect.height / content : 1;
          if (!(sc > 0) || Math.abs(sc - 1) < 0.03) sc = 1;
          if (css * sc * k < minPx) continue;
          const shown = upper ? ch.toUpperCase() : lower ? ch.toLowerCase() : ch;
          const m = inkCv.measureText(shown);
          if (!(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent > 0)) continue;
          const base = rect.top + fm.fontBoundingBoxAscent * sc;
          chars.push({ ch: shown, owner, k, rot: !!opts.turned, px: css * sc * k, x0: rect.left - m.actualBoundingBoxLeft * sc, x1: rect.left + m.actualBoundingBoxRight * sc, base, top: base - m.actualBoundingBoxAscent * sc, bot: base + m.actualBoundingBoxDescent * sc });
        }
      }
    }
    return chars;
  }
  // the worst gap per pair of lines among chars (all in one coordinate space), in drawn px
  function linePairs(chars, sr, out) {
    const lines = [];
    for (const c of chars.sort((a, b) => a.base - b.base)) {
      const l = lines.find((q) => Math.abs(q.base - c.base) < 4);
      if (l) l.chars.push(c); else lines.push({ base: c.base, chars: [c] });
    }
    for (let a = 0; a < lines.length; a++) for (let b = a + 1; b < lines.length; b++) {
      let worst = Infinity, at = null;
      for (const u of lines[a].chars) for (const v of lines[b].chars) {
        if (u.x1 - v.x0 <= 1 || v.x1 - u.x0 <= 1) continue;
        // the vertical distance between the two inks (negative: they overlap); a glyph that sits high
        // (a quotation mark) can be on the lower baseline and still clear the line above it
        const gap = Math.max(v.top - u.bot, u.top - v.bot) * Math.min(u.k, v.k);
        if (gap < worst) { worst = gap; at = { upper: u, lower: v }; }
      }
      if (!at) continue;
      const px = Math.max(at.upper.px, at.lower.px);
      if (worst < Math.max(2, CLOSE_EM * px)) out.push({ gap: Math.round(worst * 10) / 10, em: Math.round((worst / px) * 1000) / 1000, size: Math.round(px), at: at.upper.ch + " over " + at.lower.ch, upper: at.upper.owner, lower: at.lower.owner, y: Math.round(at.upper.bot - sr.top), turned: at.upper.rot || undefined });
    }
    return out;
  }
  function inkClearance(slide, els, sr) {
    const out = [];
    linePairs(charInks(slide, els, DISPLAY_PX), sr, out);
    // rotated text: per rotated element, its lines in layout space (rotation keeps their distances)
    const groups = new Map();
    for (const e of els) {
      if (e.el instanceof SVGElement) continue;
      const root = turnedRoot(e.el, slide);
      if (!root) continue;
      if (!groups.has(root)) groups.set(root, []);
      groups.get(root).push(e);
    }
    if (groups.size) untransformed(slide, ({ scaleOf }) => {
      const s0 = slide.getBoundingClientRect();
      for (const list of groups.values()) linePairs(charInks(slide, list, DISPLAY_PX, { turned: true, scaleOf }), s0, out);
    });
    return out;
  }

  function measure(i) {
    settle();
    const slide = slideOf(i);
    const sr = slide.getBoundingClientRect();
    const relQ = (q) => q.map(([x, y]) => [x - sr.left, y - sr.top]);
    const ornEls = [...slide.querySelectorAll("[data-ornament]")];
    const textEls = [...slide.querySelectorAll("[data-lint=text]")].filter(visible);
    const artEls = [...slide.querySelectorAll("[data-lint=art], [data-lint=logo], [data-lint=box]")].filter(visible);
    const geo = new Map();
    // SVG text and inner SVG ornaments/art: their own box through the screen CTM, transforms in place
    for (const el of textEls) if (el instanceof SVGElement) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      const lines = Math.max(1, el.querySelectorAll("tspan").length);
      const m = el.getScreenCTM();
      const q = svgQuad(el, { size, lines });
      if (q) geo.set(el, { quads: [q], lines, scale: m ? Math.hypot(m.a, m.b) : 1 });
    }
    for (const el of [...ornEls, ...artEls]) if (isSvgInner(el)) { const q = svgQuad(el); if (q) geo.set(el, { quad: q }); }
    // HTML: layout boxes with transforms undone, mapped back
    const plates = new Map();
    const glyphArt = new Map();
    untransformed(slide, ({ map, scaleOf }) => {
      const sa = slide.getBoundingClientRect();
      for (const el of textEls) {
        const p = plateOf(el, slide, sa.width * sa.height);
        if (!p) continue;
        const r = p.getBoundingClientRect();
        // a painted text element (a chip, a pill, a filled cell) is checked by its own box
        const own = !(el instanceof SVGElement) && isPlate(el) ? el.getBoundingClientRect() : null;
        plates.set(el, { name: describe(p), quad: quadOf(map(p), { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }), self: own ? quadOf(map(el), { x0: own.left, y0: own.top, x1: own.right, y1: own.bottom }) : null });
      }
      for (const el of textEls) {
        if (el instanceof SVGElement) continue;
        const f = map(el);
        const lb = lineBoxes(el);
        if (!lb.length) continue;
        geo.set(el, { quads: lb.map((b) => quadOf(f, b)), lines: new Set(lb.map((b) => Math.round(b.top / 4))).size, scale: scaleOf(el) });
      }
      for (const el of [...ornEls, ...artEls]) {
        if (isSvgInner(el)) continue;
        const r = el.getBoundingClientRect();
        geo.set(el, { quad: quadOf(map(el), { x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }) });
      }
      // lettered art (data-lint="art" with text: an overprint copy, a drawn word): its text's line boxes,
      // the whole box even where a clip-path shows only part of it
      for (const el of artEls) {
        if (isSvgInner(el) || el.dataset.lint !== "art" || !(el.textContent || "").trim()) continue;
        const lb = lineBoxes(el);
        if (lb.length) glyphArt.set(el, { quads: lb.map((b) => quadOf(map(el), b)), scale: scaleOf(el) });
      }
    });
    const texts = [], items = [], itemEls = [];
    lastItems = itemEls;
    for (const el of textEls) {
      const g = geo.get(el);
      if (!g) continue;
      const st = getComputedStyle(el);
      const css = parseFloat(st.fontSize);
      const size = css * (g.scale || 1);
      const quads = g.quads.map(relQ);
      const box = aabb(quads);
      const spans = el instanceof SVGElement ? [...el.querySelectorAll("tspan")] : [];
      const text = (spans.length ? spans.map((t) => t.textContent).join(" ") : el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
      if (!text) continue;
      let clippedBy = null;
      for (let a = el; a && a !== document.body; a = a.parentElement) {
        if (a !== slide && !clipping(getComputedStyle(a))) continue;
        const r = a.getBoundingClientRect();
        const c = { x0: r.left - sr.left, y0: r.top - sr.top, x1: r.right - sr.left, y1: r.bottom - sr.top };
        if (box.x0 < c.x0 - 1 || box.y0 < c.y0 - 1 || box.x1 > c.x1 + 1 || box.y1 > c.y1 + 1) { clippedBy = a === slide ? "slide" : describe(a); break; }
        if (a === slide) break;
      }
      const role = el.dataset.role || ROLE_BY_TAG[el.tagName] || "text";
      const family = first(st.fontFamily);
      const font = el.dataset.font || null;
      let fontsOk = null;
      try { fontsOk = document.fonts.check(st.fontStyle + " " + st.fontWeight + " " + css + 'px "' + (font || family) + '"', text); } catch (e) { fontsOk = null; }
      texts.push({ text, size: Math.round(size * 100) / 100, footnote: !!el.closest('[data-role="footnote"]'), clippedBy, host: ornEls.indexOf(el.closest("[data-ornament]")), inArt: artEls.filter((a) => a.contains(el)).map((a) => artEls.indexOf(a)), plate: plates.has(el) ? { name: plates.get(el).name, quad: relQ(plates.get(el).quad), self: plates.get(el).self ? relQ(plates.get(el).self) : null } : null, quads, ...box });
      items.push({ kind: "text", text, role, where: describe(el), ...box, size, weight: +st.fontWeight || 400, lines: Math.max(1, g.lines), fg: st.color,
        maxLines: el.dataset.maxLines ? +el.dataset.maxLines : undefined, need: el.dataset.need ? +el.dataset.need : undefined,
        font, family, fontsOk, missing: [] });
      itemEls.push([items.length - 1, el]);
    }
    const arts = [];
    for (const el of artEls) {
      const g = geo.get(el);
      if (!g) continue;
      const k = el.dataset.lint, quad = relQ(g.quad);
      const it = { kind: k === "logo" ? "art" : k, role: k === "logo" ? "logo" : el.dataset.role, name: el.dataset.name || (k === "logo" ? "logo" : describe(el)), under: el.hasAttribute("data-under") || undefined, where: describe(el), ...aabb([quad]) };
      items.push(it);
      const ga = glyphArt.get(el);
      let inkBox = null;
      if (ga) {
        const cs = charInks(slide, [{ el, owner: "" }], 0);
        if (cs.length) inkBox = { x0: Math.min(...cs.map((c) => c.x0)) - sr.left, y0: Math.min(...cs.map((c) => c.top)) - sr.top, x1: Math.max(...cs.map((c) => c.x1)) - sr.left, y1: Math.max(...cs.map((c) => c.bot)) - sr.top };
      }
      const lettered = ga ? { glyphs: true, inkBox, text: (el.textContent || "").replace(/\s+/g, " ").trim(), size: Math.round(parseFloat(getComputedStyle(el).fontSize) * (ga.scale || 1) * 100) / 100, textQuads: ga.quads.map(relQ), bleed: el.hasAttribute("data-bleed") || undefined, group: el.getAttribute("data-art-group") || undefined, inArt: artEls.filter((a) => a !== el && a.contains(el)).map((a) => artEls.indexOf(a)) } : {};
      arts.push({ ...it, id: artEls.indexOf(el), quad, ...lettered });
    }
    const ornaments = [];
    for (const el of ornEls) {
      if (!visible(el)) continue;
      const g = geo.get(el);
      if (!g) continue;
      const quad = relQ(g.quad);
      ornaments.push({ name: el.getAttribute("data-ornament-name") || (el.getAttribute("data-ornament") !== "overlap" && el.getAttribute("data-ornament")) || describe(el), overlap: el.getAttribute("data-ornament") === "overlap", id: ornEls.indexOf(el), quad, ...aabb([quad]) });
    }
    // chart marks (data-mark: bar, line, dot): their drawn colour and alpha, and their box on the slide
    const marks = [];
    for (const el of slide.querySelectorAll("[data-mark]")) {
      if (!visible(el) && !(el instanceof SVGElement && el.getBoundingClientRect().width + el.getBoundingClientRect().height > 0)) continue;
      const st = getComputedStyle(el);
      let paint = el instanceof SVGElement ? (st.fill && st.fill !== "none" && !/^url/.test(st.fill) && alpha(st.fill) > 0 ? st.fill : st.stroke) : st.backgroundColor;
      let a = 1;
      for (let e = el; e && e !== slide; e = e.parentElement) a *= +getComputedStyle(e).opacity;
      if (el instanceof SVGElement) a *= +(paint === st.fill ? st.fillOpacity : st.strokeOpacity) || 1;
      const rgb = /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(paint || "");
      const r = el.getBoundingClientRect();
      marks.push({ kind: el.getAttribute("data-mark") || "mark", color: rgb && alpha(paint) > 0 ? [+rgb[1], +rgb[2], +rgb[3]] : null, alpha: Math.round(a * alpha(paint || "") * 1000) / 1000,
        x0: r.left - sr.left, y0: r.top - sr.top, x1: r.right - sr.left, y1: r.bottom - sr.top, where: describe(el) });
    }
    const inkEls = [...textEls.map((el) => ({ el, owner: (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40) })),
      ...[...glyphArt.keys()].map((el) => ({ el, owner: (el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40) }))];
    const ink = inkClearance(slide, inkEls, sr);
    const visibleText = [slide.innerText || "", ...texts.map((t) => t.text)].join("\n");
    const style = __sketoProbe.collectStyle(slide, [...slide.querySelectorAll("*")]);
    return { index: i, frame: { w: sr.width, h: sr.height }, items, style, texts, arts, ornaments, marks, ink, visibleText };
  }

  // C10, exact: the export asks Chrome (CSS.getPlatformFontsForNode) which fonts drew each text node.
  // glyphTargets marks every element of the last measured slide's text items that holds text of its own
  // (data-glyph="item:n"); glyphChars adds one probe element per distinct character of a flagged element
  // (data-glyph-char="item:n:k"), so the export can name the characters a system font drew.
  let lastItems = [];
  const ownTextNodes = (e) => [...e.childNodes].filter((n) => n.nodeType === 3 && n.data.trim());
  function glyphTargets() {
    const out = [];
    for (const [k, el] of lastItems) {
      let n = 0;
      for (const e of [el, ...el.querySelectorAll("*")]) {
        if (!ownTextNodes(e).length || (e !== el && !visible(e) && !(e instanceof SVGElement))) continue;
        const id = k + ":" + n++;
        e.setAttribute("data-glyph", id);
        out.push(id);
      }
    }
    return out;
  }
  function glyphChars(id) {
    const e = document.querySelector('[data-glyph="' + id + '"]');
    if (!e) return [];
    const chars = [...new Set(ownTextNodes(e).map((t) => t.data).join("").replace(/\s+/g, ""))];
    return chars.map((c, j) => {
      const p = e instanceof SVGElement ? document.createElementNS(e.namespaceURI, "tspan") : document.createElement("span");
      p.setAttribute("data-glyph-char", id + ":" + j);
      p.textContent = c;
      e.appendChild(p);
      return c;
    });
  }
  function glyphClear() {
    for (const p of document.querySelectorAll("[data-glyph-char]")) p.remove();
    for (const e of document.querySelectorAll("[data-glyph]")) e.removeAttribute("data-glyph");
    return true;
  }

  window.__deckExport = {
    mark, measure, settle, glyphTargets, glyphChars, glyphClear,
    setPass(pass) {
      const r = document.documentElement;
      r.classList.toggle("deck-notext", pass === "bg" || pass === "bare" || pass === "nomark");
      r.classList.toggle("deck-noorn", pass === "noorn" || pass === "bare");
      r.classList.toggle("deck-nomark", pass === "nomark");
      return settle();
    },
  };
  return true;
})()`;

const FRAMES = `new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok(true))))`;

// ---------------------------------------------------------------- export

const KEY = { key: "ArrowRight", code: "ArrowRight", windowsVirtualKeyCode: 39 };
async function pressRight(s) {
  await s.send("Input.dispatchKeyEvent", { type: "keyDown", ...KEY });
  await s.send("Input.dispatchKeyEvent", { type: "keyUp", ...KEY });
}

async function shot(s, path, params = {}) {
  const { data } = await s.send("Page.captureScreenshot", { format: "png", fromSurface: true, ...params });
  writeFileSync(path, Buffer.from(data, "base64"));
  return path;
}

// ---------------------------------------------------------------- C10: the fonts Chrome really used

// A font Chrome drew with that the deck did not declare (a system fallback): isCustomFont is false.
const systemFont = (fonts) => (fonts ?? []).some((f) => !f.isCustomFont && f.glyphCount > 0);
async function fontsOf(s, root, selector) {
  const { nodeId } = await s.send("DOM.querySelector", { nodeId: root, selector });
  if (!nodeId) return null;
  const { fonts } = await s.send("CSS.getPlatformFontsForNode", { nodeId });
  return fonts;
}
/**
 * C10 made exact: for every element holding text of the slide's text items, ask Chrome which fonts drew
 * it; where a system font drew any glyph, find the characters it drew (one probe element each) and set
 * them as the item's `missing`. Needs DOM and CSS enabled on the session.
 */
async function platformGlyphs(s, items) {
  const ids = await s.evaluate("window.__deckExport.glyphTargets()");
  try {
    const { root } = await s.send("DOM.getDocument", { depth: 0 });
    for (const id of ids) {
      const fonts = await fontsOf(s, root.nodeId, `[data-glyph="${id}"]`);
      if (!systemFont(fonts)) continue;
      const chars = await s.evaluate(`window.__deckExport.glyphChars(${JSON.stringify(id)})`);
      const item = items[Number(id.split(":")[0])];
      for (let j = 0; j < chars.length; j++) {
        if (systemFont(await fontsOf(s, root.nodeId, `[data-glyph-char="${id}:${j}"]`)) && item && !item.missing.includes(chars[j])) item.missing.push(chars[j]);
      }
      await s.evaluate(`(document.querySelectorAll('[data-glyph-char^="${id}:"]').forEach((p) => p.remove()), true)`);
    }
  } finally {
    await s.evaluate("window.__deckExport.glyphClear()");
  }
}

// ---------------------------------------------------------------- polygons (quads are convex)

/** Area of a polygon [[x, y], …]. */
export function polyArea(p) {
  let a = 0;
  for (let i = 0; i < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[(i + 1) % p.length]; a += x0 * y1 - x1 * y0; }
  return Math.abs(a) / 2;
}
/** The intersection of two convex polygons (Sutherland–Hodgman), [] when they do not meet. */
export function polyClip(subject, clip) {
  const sign = Math.sign(clip.reduce((a, [x0, y0], i) => { const [x1, y1] = clip[(i + 1) % clip.length]; return a + x0 * y1 - x1 * y0; }, 0)) || 1;
  let out = subject;
  for (let i = 0; i < clip.length && out.length; i++) {
    const [ax, ay] = clip[i], [bx, by] = clip[(i + 1) % clip.length];
    const side = ([x, y]) => sign * ((bx - ax) * (y - ay) - (by - ay) * (x - ax));
    const inp = out;
    out = [];
    for (let k = 0; k < inp.length; k++) {
      const P = inp[k], Q = inp[(k + 1) % inp.length], sp = side(P), sq = side(Q);
      if (sp >= 0) out.push(P);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]); }
    }
  }
  return out.length >= 3 ? out : [];
}
const boxQuad = (b) => [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1]];
const quadsOf = (t) => t.quads ?? [boxQuad(t)];
const quadOfItem = (o) => o.quad ?? boxQuad(o);
/** How two sets of quads meet: total intersection area, its box, and the largest single piece. */
export function meet(as, bs) {
  let area = 0, box = null, piece = null;
  for (const a of as) for (const b of bs) {
    const p = polyClip(a, b);
    if (!p.length) continue;
    const ar = polyArea(p);
    const xs = p.map((v) => v[0]), ys = p.map((v) => v[1]);
    const pb = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    area += ar;
    box = box ? { x0: Math.min(box.x0, pb.x0), y0: Math.min(box.y0, pb.y0), x1: Math.max(box.x1, pb.x1), y1: Math.max(box.y1, pb.y1) } : pb;
    if (!piece || ar > piece.area) piece = { area: ar, w: pb.x1 - pb.x0, h: pb.y1 - pb.y0 };
  }
  return { area, box, piece };
}

/** Ornaments that meet a text's line quads (not the text's own host), with the share of its text area. */
export function ornamentHits(m) {
  const hits = [];
  for (const o of m.ornaments) for (const t of m.texts) {
    if (t.host >= 0 && t.host === o.id) continue; // text drawn on the ornament (a note, a card) is the ornament's own
    const tq = quadsOf(t);
    const r = meet(tq, [quadOfItem(o)]);
    if (r.area <= 0.5) continue;
    const total = tq.reduce((a, q) => a + polyArea(q), 0);
    hits.push({ o, t, rect: r.box, share: r.area / Math.max(1, total) });
  }
  return hits;
}

/**
 * Export a built deck. html: the deck.html path; out: the output folder (usually the same folder);
 * chrome: the Chrome binary (default: findChrome()). Throws when Chrome is missing or fails.
 */
export async function exportDeck({ html, out, chrome = findChrome(), pdf: wantPdf = true } = {}) {
  if (!chrome) throw new Error("Chrome not found; install Google Chrome or set CHROME_PATH");
  if (!html || !existsSync(html)) throw new Error(`exportDeck: no deck.html at ${html}`);
  out = resolve(out ?? resolve(html, ".."));
  const slidesDir = join(out, "slides");
  mkdirSync(slidesDir, { recursive: true });
  for (const f of readdirSync(slidesDir)) if (/^slide-\d+\.png$/.test(f)) unlinkSync(join(slidesDir, f));
  const tmp = mkdtempSync(join(tmpdir(), "sketo-deck-export-"));
  const profile = join(tmp, "profile");
  const requests = [], errors = [];
  let browser = null, ok = false;
  try {
    browser = await launch({ chrome, profile, width: STAGE.width, height: STAGE.height, scale: 1 });
    const s = browser.session;
    await s.send("Page.enable");
    await s.send("Runtime.enable");
    await s.send("Network.enable");
    await s.send("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    s.on("Network.requestWillBeSent", (p) => { if (!LOCAL.test(p.request.url)) requests.push(p.request.url); });
    s.on("Runtime.exceptionThrown", (p) => errors.push(String(p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? "error").split("\n")[0]));
    await s.send("Emulation.setDeviceMetricsOverride", { width: STAGE.width, height: STAGE.height, deviceScaleFactor: 1, mobile: false });
    await s.send("Emulation.setEmulatedMedia", { media: "", features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const loaded = new Promise((r) => { const off = s.on("Page.loadEventFired", () => { off(); r(); }); });
    await s.send("Page.navigate", { url: pathToFileURL(html).href });
    await loaded;
    const ready = await s.evaluate(`new Promise((ok) => { const t0 = Date.now(); (function w() { if (document.body && document.body.dataset.ready && window.deck) ok(true); else if (Date.now() - t0 > 15000) ok(false); else setTimeout(w, 20); })(); })`);
    if (!ready) throw new Error("the deck did not become ready in 15 s (no window.deck or body[data-ready])");
    await s.evaluate("document.fonts.ready.then(() => true)");

    // 1. the smoke test, before finalState
    const facts = await s.evaluate(`(() => {
      const slides = [...document.querySelectorAll(".deck > .slide")];
      return { title: document.title, total: slides.length, maxSteps: slides.map((sl) => Math.max(0, ...[...sl.querySelectorAll("[data-step]")].map((e) => parseInt(e.getAttribute("data-step"), 10) || 0))) };
    })()`);
    await s.evaluate("(window.deck.go(1), true)");
    const start = await s.evaluate("window.deck.state()");
    const presses = facts.maxSteps.reduce((a, b) => a + b, 0) + facts.total - 1;
    const states = [];
    for (let k = 0; k < presses; k++) { await pressRight(s); states.push(await s.evaluate("window.deck.state()")); }
    await pressRight(s);
    const after = await s.evaluate("window.deck.state()");
    const smoke = { start, presses, states, after, total: facts.total, maxSteps: facts.maxSteps };

    // 2. final state, fonts, images
    await s.evaluate("(window.deck.finalState(), window.deck.go(1), true)");
    const fonts = await s.evaluate(`(async () => {
      const faces = [...document.fonts];
      const out = [];
      for (const f of faces) {
        try { await f.load(); } catch (e) {}
        out.push({ family: f.family.replace(/^["']|["']$/g, ""), weight: f.weight, style: f.style, status: f.status });
      }
      await document.fonts.ready;
      return out.map((f) => ({ ...f, check: document.fonts.check('16px "' + f.family + '"') }));
    })()`);
    const images = await s.evaluate(`(async () => {
      const imgs = [...document.querySelectorAll(".deck > .slide img")];
      await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((r) => { i.onload = i.onerror = r; setTimeout(r, 5000); }))));
      return imgs.map((i) => ({ slide: Number(i.closest(".slide").dataset.index), src: (i.getAttribute("src") || "").slice(0, 60), ok: i.complete && i.naturalWidth > 0 }));
    })()`);

    // 3. slides
    await s.send("DOM.enable");
    await s.send("CSS.enable");
    await s.evaluate(probeSource());
    await s.evaluate(PAGE_HELPERS);
    await s.evaluate(`(document.querySelectorAll(".deck > .slide").forEach((sl) => window.__deckExport.mark(sl)), true)`);
    const slides = [], pngs = [];
    for (let i = 1; i <= facts.total; i++) {
      await s.evaluate(`(window.deck.go(${i}), window.__deckExport.setPass("full"))`);
      await s.evaluate(FRAMES);
      const png = join(slidesDir, `slide-${pad2(i)}.png`);
      await shot(s, png);
      pngs.push(png);
      const m = await s.evaluate(`window.__deckExport.measure(${i})`);
      await platformGlyphs(s, m.items);
      await s.evaluate(`window.__deckExport.setPass("bg")`);
      await s.evaluate(FRAMES);
      const bg = await shot(s, join(tmp, `bg-${pad2(i)}.png`));
      let noorn = null, bare = null;
      if (ornamentHits(m).some((h) => h.o.overlap)) {
        await s.evaluate(`window.__deckExport.setPass("noorn")`);
        await s.evaluate(FRAMES);
        noorn = await shot(s, join(tmp, `noorn-${pad2(i)}.png`));
        await s.evaluate(`window.__deckExport.setPass("bare")`);
        await s.evaluate(FRAMES);
        bare = await shot(s, join(tmp, `bare-${pad2(i)}.png`));
      }
      let nomark = null;
      if (m.marks.length) {
        await s.evaluate(`window.__deckExport.setPass("nomark")`);
        await s.evaluate(FRAMES);
        nomark = await shot(s, join(tmp, `nomark-${pad2(i)}.png`));
      }
      await s.evaluate(`window.__deckExport.setPass("full")`);
      const { items, style, frame, ...measure } = m;
      slides.push({ index: i, png: relative(out, png), bg, noorn, bare, nomark, frame, items, style, measure });
    }

    // 4. PDF
    let pdf = null;
    if (wantPdf) {
      const r = await s.send("Page.printToPDF", { preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 });
      pdf = join(out, "deck.pdf");
      writeFileSync(pdf, Buffer.from(r.data, "base64"));
    }

    // 5. contact sheet and cover
    const cover = join(out, "cover.png");
    copyFileSync(pngs[0], cover);
    const contactSheet = join(out, "contact-sheet.jpg");
    await contactSheetShot(s, pngs, join(tmp, "contact.html"), contactSheet, facts.title);

    const probes = { tmp, html: resolve(html), title: facts.title, total: facts.total, slides, smoke, fonts, images, requests: [...new Set(requests)], errors };
    ok = true;
    return { pdf, pngs, contactSheet, cover, probes };
  } finally {
    if (browser) { try { browser.close(); } catch {} }
    removeProfileSync(browser?.proc, profile);
    // on success the text-free PNGs stay for checkDeck (it removes probes.tmp); on any failure all goes
    if (!ok) { try { rmSync(tmp, { recursive: true, force: true }); } catch {} }
  }
}

// A plain grid of the slides: four across, numbered, on a light neutral ground.
async function contactSheetShot(s, pngs, htmlPath, jpgPath, title) {
  const cols = Math.min(4, pngs.length), tw = 480, th = 270, gap = 24, padX = 40, label = 30;
  const rows = Math.ceil(pngs.length / cols);
  const width = padX * 2 + cols * tw + (cols - 1) * gap;
  const height = padX * 2 + rows * (th + label) + (rows - 1) * gap;
  const esc = (v) => String(v).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const cells = pngs.map((p, i) => `<figure><img src="${esc(pathToFileURL(p).href)}" alt=""><figcaption>${i + 1}</figcaption></figure>`).join("");
  writeFileSync(htmlPath, `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>
html,body{margin:0;background:#EEECE7}
main{display:grid;grid-template-columns:repeat(${cols},${tw}px);gap:${gap}px;padding:${padX}px}
figure{margin:0}
img{display:block;width:${tw}px;height:${th}px;outline:1px solid #D6D2CA}
figcaption{height:${label}px;line-height:${label}px;font:15px/30px system-ui,-apple-system,"Segoe UI",sans-serif;color:#5A564F}
</style><main>${cells}</main>`);
  await s.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  const loaded = new Promise((r) => { const off = s.on("Page.loadEventFired", () => { off(); r(); }); });
  await s.send("Page.navigate", { url: pathToFileURL(htmlPath).href });
  await loaded;
  await s.evaluate(`Promise.all([...document.images].map((i) => i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))).then(() => true)`);
  const { data } = await s.send("Page.captureScreenshot", { format: "jpeg", quality: 88, fromSurface: true, clip: { x: 0, y: 0, width, height, scale: 1 } });
  writeFileSync(jpgPath, Buffer.from(data, "base64"));
}
