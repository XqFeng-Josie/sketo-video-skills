// sketo-shared lint 1.1.2 sha256:589248ab1059fad9fae6082ba3ad7648b3018d1fc2285af9485dd11ffa338beb: copied from skills/_shared; edit there and re-sync
// Page-side probe for sketo-lint. The skill sends this file's text into its own Chrome page with CDP
// Runtime.evaluate (lint never launches a browser), then calls:
//   __sketoProbe.collect({ root: "#stage", fonts: { headline: "Fraunces" } })
// and passes the result to lint as an output's `probe` (items) and `style`.
//
// Mark elements to make the probe exact (otherwise every element with its own text is a text item):
//   data-lint="text" | "art" | "logo" | "box"   data-role="headline"   data-within="card-1"
//   data-name="card-1" (boxes and art)   data-under (art that may sit under text)   data-font="Fraunces"
//   data-max-lines="3"   data-need="7" (contrast needed for long reading)
(() => {
  const ROLE_BY_TAG = { H1: "headline", H2: "title", H3: "title", H4: "title", LI: "item", P: "body", FIGCAPTION: "caption", BUTTON: "button", A: "link" };
  const first = (fam) => String(fam || "").split(",")[0].replace(/["']/g, "").trim();
  const describe = (el) => el.tagName.toLowerCase() + (el.id ? "#" + el.id : "") + (el.classList.length ? "." + [...el.classList].slice(0, 2).join(".") : "");
  const visible = (el) => {
    const st = getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || +st.opacity === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());

  // Characters drawn by a fallback font: measure each in "Family, monospace" against plain monospace,
  // and again against serif. If both match, the family has no glyph for it.
  const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d");
  const missingGlyphs = (text, family, weight, style) => {
    const out = [];
    const chars = [...new Set([...String(text)].filter((c) => c.trim()))].slice(0, 200);
    for (const c of chars) {
      let same = 0;
      for (const generic of ["monospace", "serif"]) {
        ctx.font = `${style} ${weight} 64px "${family}", ${generic}`;
        const a = ctx.measureText(c.repeat(4)).width;
        ctx.font = `${style} ${weight} 64px ${generic}`;
        const b = ctx.measureText(c.repeat(4)).width;
        if (Math.abs(a - b) < 0.01) same++;
      }
      if (same === 2) out.push(c);
    }
    return out;
  };

  function textItem(el, origin, opts) {
    const st = getComputedStyle(el);
    const range = document.createRange();
    range.selectNodeContents(el);
    const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
    const rb = range.getBoundingClientRect();
    const tops = new Set(rects.map((r) => Math.round(r.top / 4)));
    const role = el.dataset.role || ROLE_BY_TAG[el.tagName] || "text";
    const family = first(st.fontFamily);
    const font = el.dataset.font || (opts.fonts && opts.fonts[role]) || null;
    const size = parseFloat(st.fontSize);
    const text = el.innerText || el.textContent || "";
    const check = font || family;
    let fontsOk = null;
    try { fontsOk = document.fonts.check(`${st.fontStyle} ${st.fontWeight} ${size}px "${check}"`, text); } catch (e) { fontsOk = null; }
    return {
      kind: "text", text: text.trim(), role, where: describe(el),
      x0: rb.left - origin.x, y0: rb.top - origin.y, x1: rb.right - origin.x, y1: rb.bottom - origin.y,
      size, weight: +st.fontWeight || 400, lines: Math.max(1, tops.size), fg: st.color,
      within: el.dataset.within || undefined, maxLines: el.dataset.maxLines ? +el.dataset.maxLines : undefined,
      need: el.dataset.need ? +el.dataset.need : undefined,
      font, family, fontsOk, missing: missingGlyphs(text, check, st.fontWeight, st.fontStyle),
    };
  }
  function boxItem(el, origin, kind) {
    const r = el.getBoundingClientRect();
    return {
      kind: kind === "logo" ? "art" : kind, role: kind === "logo" ? "logo" : el.dataset.role, name: el.dataset.name || (kind === "logo" ? "logo" : describe(el)),
      under: el.hasAttribute("data-under") || undefined, where: describe(el),
      x0: r.left - origin.x, y0: r.top - origin.y, x1: r.right - origin.x, y1: r.bottom - origin.y,
    };
  }

  /** Probe items and style facts. opts: { root, fonts: { role: family }, maxElements } */
  function collect(opts = {}) {
    const root = opts.root ? document.querySelector(opts.root) : document.body;
    if (!root) throw new Error(`sketo probe: no element matches ${opts.root}`);
    const rr = root.getBoundingClientRect();
    const origin = { x: rr.left, y: rr.top };
    const all = [...root.querySelectorAll("*")].slice(0, opts.maxElements || 5000);
    const marked = all.filter((e) => e.dataset && e.dataset.lint);
    const items = [];
    if (marked.length) {
      for (const el of marked) {
        if (!visible(el)) continue;
        const k = el.dataset.lint;
        if (k === "text") items.push(textItem(el, origin, opts));
        else if (k === "art" || k === "logo" || k === "box") items.push(boxItem(el, origin, k));
      }
    } else {
      for (const el of all) if (visible(el) && ownText(el)) items.push(textItem(el, origin, opts));
    }
    return { frame: { w: rr.width, h: rr.height }, items, style: collectStyle(root, all) };
  }

  /** Gradients, glass, glows, gloss and easing, for the taste rules. */
  function collectStyle(root, all) {
    const gradients = [], elements = [], animations = [];
    for (const el of [root, ...all]) {
      if (!visible(el)) continue;
      const st = getComputedStyle(el);
      const where = describe(el);
      if (/gradient\(/.test(st.backgroundImage)) gradients.push({ where, value: st.backgroundImage });
      const clip = st.backgroundClip || st.webkitBackgroundClip || "";
      const fx = {
        where, role: el.dataset.role,
        backdrop: st.backdropFilter && st.backdropFilter !== "none" ? st.backdropFilter : (st.webkitBackdropFilter && st.webkitBackdropFilter !== "none" ? st.webkitBackdropFilter : null),
        bg: st.backgroundColor, bgImage: st.backgroundImage !== "none" ? st.backgroundImage : null,
        border: st.borderTopColor, borderWidth: parseFloat(st.borderTopWidth) || 0,
        textShadow: st.textShadow !== "none" ? st.textShadow : null,
        filter: st.filter !== "none" ? st.filter : null,
        boxShadow: st.boxShadow !== "none" ? st.boxShadow : null,
        clip: /text/.test(clip) ? clip : null,
      };
      if (fx.backdrop || fx.textShadow || (fx.filter && /drop-shadow/.test(fx.filter)) || fx.boxShadow || fx.clip) elements.push(fx);
    }
    for (const a of document.getAnimations ? document.getAnimations() : []) {
      const target = a.effect && a.effect.target;
      if (!target || (target !== root && !root.contains(target))) continue;
      const timing = a.effect.getTiming ? a.effect.getTiming() : {};
      const frames = a.effect.getKeyframes ? a.effect.getKeyframes() : [];
      const easing = [timing.easing, ...frames.map((f) => f.easing)].filter((e) => e && e !== "linear").join(" ") || "linear";
      animations.push({ where: describe(target), role: target.dataset ? target.dataset.role : undefined, easing });
    }
    return { gradients, elements, animations };
  }

  globalThis.__sketoProbe = { collect, collectStyle, missingGlyphs };
})();
