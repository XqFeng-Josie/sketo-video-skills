// Where each text and picture goes in one format. Pure: no I/O. Widths come in measured at 100 px
// (render.mjs measures them in Chrome, in the faces the stage draws with).
//
// Sizes (the fit rule, for every role): each role has a size rule; a text too wide or too tall for
// its box at the rule is set smaller, but never under its floor (60% of the rule), otherwise it is refused.
//   anchor   WORD_FIT.emPerW x W x style.scale, one line, at most 0.70 W; the phrases share one size
//   title    the anchor rule, up to 2 lines. Cut out of the picture (a `word` title or end, in the
//            style's heavy `word` face) the rule is the size a two-line title of ~12 letters a line fills
//            the box at (~85% of W), and a short title may grow up to the box's height. In portrait formats
//            (9:16, 4:5) the knockout is a stacked cover title (fitStack): up to 4 lines, each sized on its
//            own to span the word box, the stack within the box's height (the largest lines capped at one
//            size when it would not be), every line at least the 60% floor of that rule
//   caption  5% of the short side, and never under 3.2% of it (its floor: H at 16:9, so it reads); small
//            caps (editorial) only while the small letters keep that floor, else plain
//   endLine  5.5% of the short side; cta 4.5% (one line, at most 0.70 W)
import { WORD_FIT } from "./geometry.mjs";

export const SIZE_FLOOR = 0.6;
export const MAX_TEXT_W = 0.7;
export const LINE_BOX = 1.2; // a one-line box is 1.2 x the size
export const LINE_STEP = 1.05; // baseline to baseline in a two-line headline
// A word cut out of the picture is set tight: heavy letters, lines 0.92 em apart, the block 1 em per line.
export const KNOCKOUT = { box: 1.0, step: 0.92 };
const LINES = { box: LINE_BOX, step: LINE_STEP };
export const ASC = 0.85; // ink above the baseline, share of the size (generous: the contrast box)
export const DESC = 0.25; // ink below it
const STACK_GAP = 0.3; // between the end block's lines, share of the upper line's size
const SMALL = { caption: 0.05, endLine: 0.055, cta: 0.045 }; // share of the short side
export const CAPTION_MIN = 0.032; // a caption is never under 3.2% of the short side (H at 16:9, ≈35 px at 1080)
export const SMALL_CAP_X = 0.72; // synthesized small caps are ~72% of the size
const WORD_EM_PER_LINE = 6.6; // ~12 letters at ~0.55 em in a heavy knockout face

export const HEADLINE_ROLES = new Set(["title", "anchor"]);
/** The lint role: headline for the title and the anchor, body for the rest. */
export const lintRole = (role) => (HEADLINE_ROLES.has(role) ? "headline" : "body");

/** The text as drawn: the style's case for the title and the anchor; the other roles as typed. */
export function shownText(role, text, style) {
  if (!HEADLINE_ROLES.has(role)) return text;
  const c = style.display.case;
  return c === "lower" ? text.toLowerCase() : c === "upper" ? text.toUpperCase() : text;
}

/**
 * The face a text is set in: `word` for a title or last phrase cut out of the picture, display for
 * the title, anchor (display, italic for warm) for phrases, caption (small caps when the style has
 * them) for captions, captionPlain for the endLine and cta.
 */
export function faceOf(role, knockout = false) {
  if (knockout) return "word";
  return role === "title" ? "display" : role === "anchor" ? "anchor" : role === "caption" ? "caption" : "captionPlain";
}
/** Every face a role may be drawn in (what render.mjs measures). */
export const facesFor = (role) => (role === "title" || role === "anchor" ? [faceOf(role), "word"] : role === "caption" ? ["caption", "captionPlain"] : ["captionPlain"]);

/** One line, or the words split at spaces into up to maxLines lines (every split, in order). */
export function lineOptions(text, maxLines = 2) {
  const words = text.split(" ");
  const out = [];
  const walk = (from, lines) => {
    if (from === words.length) { out.push(lines); return; }
    if (lines.length === maxLines) return;
    for (let k = from + 1; k <= words.length; k++) walk(k, [...lines, words.slice(from, k).join(" ")]);
  };
  walk(0, []);
  return out.sort((a, b) => a.length - b.length);
}

// A knockout in a portrait format: a stacked cover title. Each line is sized on its own to span the word box
// (~85% of W), up to this many lines; when the stack would be taller than the box, the largest lines are
// capped at one size (shorter lines then stand narrower), and no line is more than maxRatio x the smallest.
export const PORTRAIT_KNOCKOUT = { lines: 4, maxRatio: 2 };
// Below a line's baseline before the next line's (share of the upper line's size); the rest of KNOCKOUT.step
// is above the next baseline (share of the lower line's size). Equal sizes give KNOCKOUT.step.
const KO_BELOW = 0.22;
// Words a line should not end on: they read with the word after them.
const LEAD_WORDS = new Set(["a", "an", "the", "of", "in", "&", "and", "to", "at", "on", "for", "by"]);
const LEAD_PENALTY = 0.9;
const portrait = (W, H) => H > W;
/** How a knockout word may be set: 16:9 (landscape) at most two lines, one size; portrait formats stack. */
export const stacksKnockout = (W, H) => portrait(W, H);

/**
 * The splits a stacked knockout may use (up to maxLines), each with its break weight: a line that is one
 * word of 1-2 characters is never allowed (a number, like "48", may stand alone; a one-word title is one
 * line), and each line but the last that ends on a lead word (in, of, the, a, & ...) weighs LEAD_PENALTY.
 * Returns [{ lines, weight }].
 */
export function stackOptions(text, maxLines = PORTRAIT_KNOCKOUT.lines) {
  const one = !text.includes(" ");
  return lineOptions(text, maxLines).flatMap((lines) => {
    if (!one && lines.some((l) => !l.includes(" ") && l.length <= 2 && !/^\d+$/.test(l))) return [];
    const weight = lines.slice(0, -1).reduce((w, l) => (LEAD_WORDS.has(l.split(" ").at(-1).toLowerCase()) ? w * LEAD_PENALTY : w), 1);
    return [{ lines, weight }];
  });
}

/** Height of a stack of line sizes as placed (ASC over the first, DESC under the last, KNOCKOUT.step between). */
export const stackHeight = (sizes) => sizes.length && ASC * sizes[0] + sizes.slice(1).reduce((h, s, k) => h + KO_BELOW * sizes[k] + (KNOCKOUT.step - KO_BELOW) * s, 0) + DESC * sizes.at(-1);

/**
 * A stacked knockout in box (portrait formats): the split that fills the most of the box, each line at its
 * own size. width(str): width at 100 px; floor: the smallest line size allowed (60% of the single-size rule).
 * Every line is sized to span box.w; while the stack is taller than box.h the largest lines are capped at one
 * size c (and none may exceed maxRatio x the smallest). Filled area: sum of each line's width x size, times
 * the split's break weight. Returns { lines, sizes, size (the largest), floor, ok }.
 */
export function fitStack(text, width, { box, floor, maxLines = PORTRAIT_KNOCKOUT.lines, maxRatio = PORTRAIT_KNOCKOUT.maxRatio }) {
  let best = null;
  for (const { lines, weight } of stackOptions(text, maxLines)) {
    const ws = lines.map(width);
    if (ws.some((w) => !(w > 0))) continue;
    const full = ws.map((w) => Math.floor((box.w * 100) / w));
    const sizesAt = (c) => full.map((f) => Math.min(f, c));
    // the largest cap c (an integer) whose stack fits box.h, at most maxRatio x the smallest line
    let lo = 0, hi = Math.min(Math.max(...full), Math.floor(maxRatio * Math.min(...full)));
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (stackHeight(sizesAt(mid)) <= box.h) lo = mid; else hi = mid - 1;
    }
    const sizes = sizesAt(lo);
    if (!lo || Math.min(...sizes) < floor) continue;
    const area = weight * sizes.reduce((a, s, k) => a + (s * ws[k] * s) / 100, 0);
    if (!best || area > best.area + 1e-9) best = { lines, sizes, area };
  }
  if (!best) return { lines: null, sizes: null, size: 0, floor, ok: false };
  return { lines: best.lines, sizes: best.sizes, size: Math.max(...best.sizes), floor, ok: true };
}
// The endLine and cta under a `word` end take at most this share of the space from the word box's top to the safe bottom.
const WORD_STACK_MAX = 0.3;
const endStackHeight = (sizes) => sizes.reduce((h, s, k) => h + s * (k < sizes.length - 1 ? ASC + DESC + STACK_GAP : ASC + DESC), 0);

const blockEm = (n, m = LINES) => m.box + m.step * (n - 1);

/**
 * Shared size for a set of headline texts in one box.
 * width(str): width at 100 px. rule: the reference size (the 60% floor is taken from it); grow: the
 * largest size allowed. Returns { size, lines: [[...]] per text, worst: index of the text that set it }.
 */
export function fitHeadlines(texts, width, { rule, grow = rule, maxW, maxH, maxLines = 1, floor = Math.ceil(SIZE_FLOOR * rule), metrics = LINES }) {
  const best = texts.map((t) => {
    const opts = lineOptions(t, maxLines).map((lines) => {
      const w = Math.max(...lines.map(width));
      return { lines, w, size: Math.min(grow, w > 0 ? (maxW * 100) / w : grow, maxH / blockEm(lines.length, metrics)) };
    });
    return opts;
  });
  const top = best.map((opts) => Math.max(...opts.map((o) => o.size)));
  let worst = 0;
  top.forEach((s, i) => { if (s < top[worst]) worst = i; });
  const size = Math.floor(top.length ? top[worst] : rule);
  // Each text: the fewest lines that reach the shared size, the most even split among them.
  const lines = best.map((opts) => opts.filter((o) => o.size >= size).sort((a, b) => a.lines.length - b.lines.length || a.w - b.w)[0].lines);
  return { size, lines, worst, floor, ok: size >= floor };
}

/** The size rules of one format. */
export function rules(W, H, style) {
  const short = Math.min(W, H);
  return {
    anchor: Math.round(WORD_FIT.emPerW * W * (style.scale ?? 1)),
    caption: Math.max(Math.round(SMALL.caption * short), Math.ceil(CAPTION_MIN * short)),
    captionFloor: Math.ceil(CAPTION_MIN * short),
    endLine: Math.round(SMALL.endLine * short),
    cta: Math.round(SMALL.cta * short),
  };
}

/** Rule and growth cap of a headline set in a `word` box. */
export function wordRule(box) {
  const rule = Math.floor(Math.min(box.h / blockEm(2, KNOCKOUT), box.w / WORD_EM_PER_LINE));
  return { rule, grow: Math.floor(box.h / KNOCKOUT.box), metrics: KNOCKOUT };
}

// A box shorter than one line at the rule lowers the rule itself (the split seam band), so only
// width sets a phrase smaller than its rule.
const lineRule = (rule, box) => {
  const r = Math.min(rule, Math.floor(box.h / LINE_BOX));
  return { rule: r, grow: r };
};

const q = (s) => `"${s}"`;

const UNDER_LINE = new Set(["line", "porthole"]);
/**
 * Which section's layout places the body phrases: "flash" when the film has a flash run in `line` or
 * `porthole` and the body is in neither (the last body phrase runs on over that line, so every body
 * phrase sits above it, in one place for the whole body and flash run), else "body".
 * names: the sections the film has.
 */
export function anchorSection(layouts, names) {
  return names.includes("flash") && UNDER_LINE.has(layouts.flash) && !UNDER_LINE.has(layouts.body) ? "flash" : "body";
}

/**
 * Sizes for every role in one format.
 * texts: timeline texts with `shown`. layouts: { title, body, flash, end } (`word` only for title and end).
 * lbs: layoutBox per section name. width(face, str): width at 100 px. Returns { sizes, warnings, errors }.
 * sizes: { title?: {size, lines}, anchor?: {size, lines[]}, endAnchor?: {size, lines}, caption?: {size, face},
 * endLine?, cta?: {size} }
 */
export function fitSizes({ format, W, H, style, texts, layouts, lbs, width, anchorAt = "body" }) {
  const R = rules(W, H, style);
  const sizes = {}, warnings = [], errors = [];
  const capW = MAX_TEXT_W * W;
  const of = (role, section) => texts.filter((t) => t.role === role && (!section || t.section === section));
  // A knockout word in box; its rule and 60% floor come from ruleBox (the whole word box). 16:9: one size,
  // at most two lines; portrait formats: a stack, each line at its own size (fitStack).
  const fitKnockout = (text, w, box, ruleBox) => {
    const r = wordRule(ruleBox), floor = Math.ceil(SIZE_FLOOR * r.rule);
    if (!stacksKnockout(W, H)) return { maxLines: 2, ...fitHeadlines([text], w, { ...r, grow: Math.min(r.grow, Math.floor(box.h / KNOCKOUT.box)), maxW: box.w, maxH: box.h, maxLines: 2, floor }) };
    const f = fitStack(text, w, { box, floor });
    return { ...f, maxLines: PORTRAIT_KNOCKOUT.lines, lines: [f.lines] };
  };

  // Title: cut out of the picture in a `word` section, else set in the display face.
  const [title] = of("title");
  if (title) {
    const box = lbs[title.section].text.title, word = layouts[title.section] === "word";
    const face = faceOf("title", word);
    const f = word ? fitKnockout(title.shown, (s) => width(face, s), box, box) : fitHeadlines([title.shown], (s) => width(face, s), { ...lineRule(R.anchor, box), maxW: Math.min(capW, box.w), maxH: box.h, maxLines: 2 });
    if (!f.ok) errors.push(`The title ${q(title.text)} is too long for ${format}: even on ${f.maxLines === 4 ? "4" : "two"} lines at the smallest allowed size (${f.floor} px) it does not fit ${word ? "the word title box" : "its box"}. Shorten it.`);
    else sizes.title = { size: f.size, lines: f.lines[0], ...(f.sizes ? { lineSizes: f.sizes } : {}) };
  }

  // Body anchors (they run on through the flash run): one shared size.
  const body = of("anchor", "body");
  if (body.length) {
    const box = lbs[anchorAt].text.anchor, r = lineRule(R.anchor, box), maxW = Math.min(capW, box.w);
    const f = fitHeadlines(body.map((t) => t.shown), (s) => width("anchor", s), { ...r, maxW, maxH: box.h });
    const t = body[f.worst];
    if (!f.ok) errors.push(`${q(t.text)} is too wide for ${format}: even at the smallest allowed size (${f.floor} px) it does not fit ${Math.round(maxW)} px. Shorten the phrase or split it across two bars.`);
    else {
      if (f.size < r.rule) warnings.push(`${format}: ${q(t.text)} is too wide at the usual size, so every phrase is set smaller (${f.size} px instead of ${r.rule} px). A shorter phrase keeps the words large.`);
      sizes.anchor = { size: f.size, lines: f.lines };
    }
  }

  // Captions: one shared size, never under 3.2% of H; small caps only while the small letters keep that floor.
  const caps = of("caption");
  if (caps.length) {
    const maxW = Math.min(capW, ...caps.map((c) => lbs[c.section].text.caption.w));
    const maxH = Math.min(...caps.map((c) => lbs[c.section].text.caption.h));
    const fitIn = (face) => fitHeadlines(caps.map((t) => t.shown), (s) => width(face, s), { rule: R.caption, maxW, maxH, floor: R.captionFloor });
    let face = style.caption.smallCaps ? "caption" : "captionPlain";
    let f = fitIn(face);
    if (face === "caption" && f.size * SMALL_CAP_X < R.captionFloor) { face = "captionPlain"; f = fitIn(face); }
    if (!f.ok) errors.push(`The caption ${q(caps[f.worst].text)} is too wide for ${format}: even at the smallest allowed size (${f.floor} px) it is over ${Math.round(maxW)} px. Shorten it.`);
    else sizes.caption = { size: f.size, face };
  }

  // End block: phrase n, endLine and cta.
  const wordEnd = layouts.end === "word" && lbs.end;
  const endBox = lbs.end ? (wordEnd ? lbs.end.text.caption : lbs.end.text.end) : null;
  for (const role of ["endLine", "cta"]) {
    const [t] = of(role);
    if (!t) continue;
    const maxW = Math.min(capW, endBox.w);
    const f = fitHeadlines([t.shown], (s) => width("captionPlain", s), { rule: R[role], maxW, maxH: Infinity });
    if (!f.ok) errors.push(`The ${role} ${q(t.text)} is too wide for ${format}: even at the smallest allowed size (${f.floor} px) it is over ${Math.round(maxW)} px. Shorten it.`);
    else sizes[role] = { size: f.size, floor: f.floor };
  }
  // Under a `word` end the endLine and cta stack below the cut-out word: the stack gets at most
  // WORD_STACK_MAX of the room from the word box's top to the safe bottom (shrunk together, never under
  // their floors, else refused), and the word box ends above it (sizes.endWordBox).
  if (wordEnd) {
    const title = lbs.end.text.title, safe = lbs.end.safe;
    const pad = Math.max(0, lbs.end.text.caption.y - (title.y + title.h));
    const roles = ["endLine", "cta"].filter((r) => sizes[r]);
    if (roles.length) {
      const room = Math.floor(WORD_STACK_MAX * (safe.y1 - title.y));
      const need = endStackHeight(roles.map((r) => sizes[r].size));
      if (need > room) {
        const k = room / need;
        for (const r of roles) sizes[r].size = Math.floor(sizes[r].size * k);
        const low = roles.find((r) => sizes[r].size < sizes[r].floor);
        if (low) errors.push(`The ${low} ${q(of(low)[0].text)} does not fit under the last phrase of the ${format} film: even at the smallest allowed size (${sizes[low].floor} px) the endLine and cta need more than ${room} px. Shorten them.`);
      }
      const stackH = Math.ceil(endStackHeight(roles.map((r) => sizes[r].size)));
      sizes.endWordBox = { ...title, h: Math.min(title.h, safe.y1 - stackH - pad - title.y) };
    }
  }
  for (const r of ["endLine", "cta"]) if (sizes[r]) delete sizes[r].floor;
  const [endA] = of("anchor", "end");
  if (endA) {
    if (layouts.end === "word") {
      // The rule (and its 60% floor) comes from the whole word box; the word is fitted in what the stack leaves.
      const full = lbs.end.text.title, box = sizes.endWordBox ?? full;
      const f = fitKnockout(endA.shown, (s) => width("word", s), box, full);
      if (!f.ok) errors.push(`The last phrase ${q(endA.text)} is too long for ${format}: even on ${f.maxLines === 4 ? "4" : "two"} lines at the smallest allowed size (${f.floor} px) it does not fit the word box${sizes.endWordBox ? " above the endLine and cta" : ""}. Shorten it.`);
      else sizes.endAnchor = { size: f.size, lines: f.lines[0], ...(f.sizes ? { lineSizes: f.sizes } : {}) };
    } else {
      // The stack (placeTexts): phrase n, then endLine and cta, each but the last followed by a gap;
      // under a line it ends on the line's baseline.
      const rest = ["endLine", "cta"].filter((r) => sizes[r]).map((r) => sizes[r].size);
      const restH = rest.reduce((h, s, k) => h + s * (k < rest.length - 1 ? ASC + DESC + STACK_GAP : ASC + DESC), 0);
      const lb = lbs.end;
      const room = lb.line && !lb.line.side ? lb.line.baselineY + DESC * (rest.at(-1) ?? 0) - endBox.y : endBox.h;
      const em = rest.length ? ASC + DESC + STACK_GAP : ASC + DESC;
      const maxH = ((room - restH) / em) * LINE_BOX;
      // Beside a landscape porthole the end block has half the width, so the phrase may take two lines there.
      const f = fitHeadlines([endA.shown], (s) => width("anchor", s), { rule: R.anchor, maxW: Math.min(capW, endBox.w), maxH, maxLines: lb.line?.side ? 2 : 1 });
      if (!f.ok) errors.push(`The last phrase ${q(endA.text)} does not fit the end of the ${format} film with its endLine and cta: even at the smallest allowed size (${f.floor} px). Shorten it.`);
      else sizes.endAnchor = { size: f.size, lines: f.lines[0] };
    }
  }
  return { sizes, warnings, errors };
}

/**
 * Place lines of one size in a box. align: "left" | "center". valign: "center", or a number: the
 * baseline of the last line. Returns { size, anchor, lines: [{ text, x, y }], rect: { x0, y0, x1, y1 } }.
 */
export function placeLines(lines, size, widthAt100, box, align, valign = "center", step = LINE_STEP) {
  const n = lines.length;
  let base0;
  if (typeof valign === "number") base0 = valign - step * size * (n - 1);
  else {
    const inkH = (ASC + DESC + step * (n - 1)) * size;
    base0 = box.y + (box.h - inkH) / 2 + ASC * size;
  }
  const x = align === "left" ? box.x : box.x + box.w / 2;
  const out = lines.map((text, k) => ({ text, x: Math.round(x), y: Math.round(base0 + step * size * k) }));
  let x0 = Infinity, x1 = -Infinity;
  for (const l of lines) {
    const w = (widthAt100(l) * size) / 100;
    const a = align === "left" ? x : x - w / 2;
    x0 = Math.min(x0, a); x1 = Math.max(x1, a + w);
  }
  const rect = { x0: Math.round(x0), y0: Math.round(out[0].y - ASC * size), x1: Math.round(x1), y1: Math.round(out.at(-1).y + DESC * size) };
  return { size, anchor: align === "left" ? "start" : "middle", lines: out, rect };
}

/**
 * Every text's placement in one format: face, size, lines (x, baseline y), rect, glyph (cut out of the
 * picture: a title or last phrase in a `word` section) and the lint role. texts as for fitSizes, sizes from it.
 * sections ({ name, shotIdx }) place a split section's captions on their shots' halves. anchorAt (see
 * anchorSection) is the section whose layout places the body phrases; fitSizes takes the same.
 */
export function placeTexts({ style, texts, layouts, lbs, sizes, width, sections = [], anchorAt = "body" }) {
  const alignIn = (layout) => (layout === "porthole" || layout === "line" ? "center" : style.align);
  const out = new Array(texts.length);
  const at = (i, face, p, glyph = false) => (out[i] = { ...p, face, role: texts[i].role, lint: lintRole(texts[i].role), glyph });
  const bodyAnchors = texts.filter((t) => t.role === "anchor" && t.section === "body");
  texts.forEach((t, i) => {
    const L = layouts[t.section], lb = lbs[t.section];
    if (t.role === "title") {
      const face = faceOf("title", L === "word"), s = sizes.title;
      if (s.lineSizes) return at(i, face, placeStack(s.lines, s.lineSizes, (x) => width(face, x), lb.text.title, alignIn(L)), true);
      return at(i, face, placeLines(s.lines, s.size, (x) => width(face, x), lb.text.title, alignIn(L), "center", L === "word" ? KNOCKOUT.step : LINE_STEP), L === "word");
    }
    if (t.role === "anchor" && t.section === "body") {
      const s = sizes.anchor, alb = lbs[anchorAt], AL = layouts[anchorAt];
      return at(i, "anchor", placeLines(s.lines[bodyAnchors.indexOf(t)], s.size, (x) => width("anchor", x), alb.text.anchor, alignIn(AL), alb.line ? alb.line.baselineY : "center"));
    }
    if (t.role === "caption") {
      const { size, face } = sizes.caption;
      // In a split section the caption goes on the half that shows its shot.
      const sec = sections.find((s) => s.name === t.section);
      let box = L === "split" && lb.captions && sec ? lb.captions[regionIndex(L, sec, t.shotIdx[0])] : lb.text.caption;
      // Body phrases placed above a line or porthole flash run (anchorAt "flash") take that run's anchor
      // slot, so a body caption moves clear of it: below it when there is room in the safe area, else above.
      if (anchorAt !== "body" && t.section === "body") {
        const alb = lbs[anchorAt], slot = alb.text.anchor;
        // the phrases sit on the line's baseline, so their letters may rise above the slot's top
        const top = alb.line && sizes.anchor ? Math.min(slot.y, Math.floor(alb.line.baselineY - ASC * sizes.anchor.size)) : slot.y;
        box = clearOfSlot(box, { ...slot, y: top, h: slot.y + slot.h - top }, lb.safe);
      }
      return at(i, face, placeLines([t.shown], size, (x) => width(face, x), box, L === "full" || L === "split" ? style.align : "center"));
    }
  });
  // End block, top to bottom: phrase n, endLine, cta. In a `word` end the phrase is the cut-out word
  // and the endLine and cta stack under it.
  const endItems = ["anchor", "endLine", "cta"].map((role) => texts.findIndex((t) => t.role === role && t.section === "end")).filter((i) => i >= 0);
  if (endItems.length) {
    const L = layouts.end, lb = lbs.end, align = lb.line?.side ? "left" : alignIn(L);
    const stack = [];
    for (const i of endItems) {
      const t = texts[i];
      if (t.role === "anchor") {
        const s = sizes.endAnchor, face = faceOf("anchor", L === "word");
        if (L === "word" && s.lineSizes) at(i, face, placeStack(s.lines, s.lineSizes, (x) => width(face, x), sizes.endWordBox ?? lb.text.title, align), true);
        else if (L === "word") at(i, face, placeLines(s.lines, s.size, (x) => width(face, x), sizes.endWordBox ?? lb.text.title, align, "center", KNOCKOUT.step), true);
        else stack.push({ i, face, size: s.size, lines: s.lines });
      } else stack.push({ i, face: "captionPlain", size: sizes[t.role].size, lines: [t.shown] });
    }
    if (stack.length) {
      // Under a word end the stack starts a pad below the (shrunk) word box and may run to the safe bottom.
      const wb = sizes.endWordBox, capY = wb ? wb.y + wb.h + (lb.text.caption.y - (lb.text.title.y + lb.text.title.h)) : lb.text.caption.y;
      const box = L === "word" ? { ...lb.text.caption, y: capY, h: lb.safe.y1 - capY } : lb.text.end;
      const heights = stack.map((s, k) => s.size * ((s.lines.length - 1) * LINE_STEP + (k < stack.length - 1 ? ASC + DESC + STACK_GAP : ASC + DESC)));
      const total = heights.reduce((a, b) => a + b, 0);
      let top;
      if (L === "word") top = box.y;
      else if (lb.line && !lb.line.side) top = lb.line.baselineY + DESC * stack.at(-1).size - total;
      else top = box.y + (box.h - total) / 2;
      for (const [k, s] of stack.entries()) {
        at(s.i, s.face, placeLines(s.lines, s.size, (x) => width(s.face, x), box, align, top + (ASC + (s.lines.length - 1) * LINE_STEP) * s.size));
        top += heights[k];
      }
    }
  }
  return out;
}

/**
 * Place a stacked knockout (each line at its own size, fitStack) centred in box: KNOCKOUT.step between
 * baselines, split KO_BELOW of the upper size and the rest of the lower. Returns placeLines' shape with
 * size the largest, each line's own size, and lineRects (one ink rect per line, for the safe-area check).
 */
export function placeStack(lines, sizes, widthAt100, box, align) {
  const base = [ASC * sizes[0]];
  for (let k = 1; k < sizes.length; k++) base.push(base[k - 1] + KO_BELOW * sizes[k - 1] + (KNOCKOUT.step - KO_BELOW) * sizes[k]);
  const top = box.y + (box.h - stackHeight(sizes)) / 2;
  const x = align === "left" ? box.x : box.x + box.w / 2;
  const out = lines.map((text, k) => ({ text, x: Math.round(x), y: Math.round(top + base[k]), size: sizes[k] }));
  const lineRects = out.map((l, k) => {
    const w = (widthAt100(l.text) * sizes[k]) / 100, a = align === "left" ? x : x - w / 2;
    return { x0: Math.round(a), y0: Math.round(l.y - ASC * sizes[k]), x1: Math.round(a + w), y1: Math.round(l.y + DESC * sizes[k]) };
  });
  const rect = { x0: Math.min(...lineRects.map((r) => r.x0)), y0: Math.min(...lineRects.map((r) => r.y0)), x1: Math.max(...lineRects.map((r) => r.x1)), y1: Math.max(...lineRects.map((r) => r.y1)) };
  return { size: Math.max(...sizes), anchor: align === "left" ? "start" : "middle", lines: out, rect, lineRects };
}

/** box moved off slot (vertically, keeping x and size): below it if that fits in safe, else above it; as is when clear. */
export function clearOfSlot(box, slot, safe, gap = 8) {
  const hit = box.x < slot.x + slot.w && slot.x < box.x + box.w && box.y < slot.y + slot.h && slot.y < box.y + box.h;
  if (!hit) return box;
  const below = slot.y + slot.h + gap;
  if (below + box.h <= safe.y1) return { ...box, y: below };
  return { ...box, y: Math.max(safe.y0, slot.y - gap - box.h) };
}

/** The picture region a shot fills: split sections alternate A (even places in the section) and B (odd). */
export function regionIndex(layout, section, shot) {
  return layout === "split" ? section.shotIdx.indexOf(shot) % 2 : 0;
}

/**
 * The plate drawn behind a text: the style's shape, a bar when the style has none. Covers the rect plus pad.
 * maxY: the line the text sits above (line and porthole layouts); the plate stops there, so it never lays a
 * pale band over the picture under the line.
 */
export function plateBox(rect, size, shape, maxY = Infinity) {
  const px = Math.max(16, Math.round((shape === "bar" ? 0.35 : 0.25) * size));
  const py = Math.max(12, Math.round(0.12 * size));
  const y = rect.y0 - py;
  const h = Math.max(0, Math.min(rect.y1 - rect.y0 + 2 * py, Math.floor(maxY) - y));
  return { x: rect.x0 - px, y, w: rect.x1 - rect.x0 + 2 * px, h, rx: shape === "label" ? Math.round(0.3 * h) : 0 };
}
