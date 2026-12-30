// Layouts: which layout each section of the film gets, and per format where its pictures and text slots sit.
// Pure functions, no I/O. Everything returned is plain JSON (the page receives it).
import { keyOf } from "./rhythm.mjs";
import { FORMATS, sidePorthole, stageFor, WORD_FIT } from "./geometry.mjs";
import { textArea } from "./platform.mjs";
import { LAYOUTS, LAYOUT_SLOTS, STYLES } from "./styles.mjs";

export { LAYOUTS };

const MOTIF_LAYOUTS = ["line", "porthole"];
const WORD_SLOTS = ["title", "end"]; // a knockout word holds one title or last phrase, not changing phrases
const SPLIT_MIN = 4; // distinct user pictures a split section needs

const isMotif = (ref) => ref?.motif !== undefined;

/**
 * Pick the layout of each section, after pictures are assigned.
 * Order: the style's defaults, then the explicit `layouts` entries, then the fallbacks:
 *   - a section with any motif shot (a `word` title included) -> `line` (`porthole` when frame is porthole);
 *     an explicit or style-default `line`/`porthole` is kept as it is, whatever the frame;
 *   - `split` with fewer than 4 distinct user pictures in the section -> `full`.
 * Each fallback adds a note. Sections the film doesn't have keep the chosen layout.
 * @param {{ sections: Array<{name:string, shotIdx:number[]}>, sources: Array<{ref:object}>, style?: string|object,
 *           layouts?: "auto"|object, frame?: string }} o
 * @returns {{ bySection: {title:string, body:string, flash:string, end:string}, notes: string[] }}
 */
export function chooseLayouts({ sections = [], sources = [], style = "editorial", layouts = "auto", frame = "arc" }) {
  const st = typeof style === "string" ? STYLES[style] : style;
  if (!st?.layouts) throw new Error(`unknown style "${style}"`);
  const explicit = layouts && typeof layouts === "object" ? layouts : {};
  for (const [k, v] of Object.entries(explicit)) {
    if (!LAYOUT_SLOTS.includes(k)) throw new Error(`layouts.${k} is not a section; use ${LAYOUT_SLOTS.join(", ")}`);
    if (!LAYOUTS.includes(v)) throw new Error(`layouts.${k} "${v}" is not one of ${LAYOUTS.join(", ")}`);
    if (v === "word" && !WORD_SLOTS.includes(k)) throw new Error(`layouts.${k} "word" is for the title and the end only (a word cut out of the picture); use full, line, porthole or split for the ${k}`);
  }
  const motifLayout = frame === "porthole" ? "porthole" : "line";
  const bySection = {};
  const notes = [];
  const motifFalls = []; // [slot, chosen] for every section that fell back for a motif
  for (const slot of LAYOUT_SLOTS) {
    let chosen = explicit[slot] ?? st.layouts[slot];
    const sec = sections.find((s) => s.name === slot);
    if (sec) {
      const refs = sec.shotIdx.map((i) => sources[i]?.ref).filter(Boolean);
      if (refs.some(isMotif) && !MOTIF_LAYOUTS.includes(chosen)) {
        notes.push(chosen === "word"
          ? `${slot}: word on a motif shot; using ${motifLayout}`
          : `${slot}: ${chosen} needs user pictures but the section has a motif shot; using ${motifLayout}`);
        motifFalls.push([slot, chosen]);
        chosen = motifLayout;
      } else if (chosen === "split") {
        const n = new Set(refs.filter((r) => !isMotif(r)).map(keyOf)).size;
        if (n < SPLIT_MIN) {
          notes.push(`${slot}: split needs ${SPLIT_MIN} pictures, the section has ${n}; using full`);
          chosen = "full";
        }
      }
    }
    bySection[slot] = chosen;
  }
  // Every section on motifs: one line instead of one per section.
  if (sections.length > 1 && motifFalls.length === sections.length) {
    const list = motifFalls.map(([slot, was]) => `${slot} ${was}`);
    const named = list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list.at(-1)}` : list[0];
    return { bySection, notes: [`every section has a motif shot, so the film uses ${motifLayout} throughout (${named} need user pictures)`, ...notes.filter((n) => !motifFalls.some(([slot]) => n.startsWith(`${slot}: `)))] };
  }
  return { bySection, notes };
}

const box = (x, y, w, h, align) => ({ x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), align });

/**
 * Where a layout puts its pictures and text in one format.
 * pictures: regions { x, y, w, h, clip? }. clip is the SVG path the picture is clipped to (line, porthole),
 *   or "glyphs" for `word`: the stage clips the picture to the title's letters.
 * text: boxes { x, y, w, h, align } for title, anchor, caption and end (the block holding the last phrase,
 *   endLine and cta), all inside `safe`. Slots shown in the same section never overlap: the caption (body
 *   shots) stays clear of the anchor. Title, anchor and end each belong to their own sections (title hold,
 *   body + flash, end hold), so they may share space; in full, word and split the caption is clear of all three,
 *   in line and porthole the title and end blocks take the whole space above the line.
 * line (line and porthole only): the stage line, { shape, cx, cy, R, crestY, baselineY, belowPath }.
 * captions (split only): one caption box per picture region, [A, B]; placeTexts puts a caption on its shot's half.
 * frame: the film's frame. `line` draws it (arc or horizon; arc when the film's frame is porthole).
 * slot: the section the box is for. A `porthole` end in a landscape format puts the circle on the right half
 * (line.side) and the end block left-aligned in the left half; elsewhere the porthole stays under the text.
 */
// The gap between a portrait word title's box and the photo band under it, share of H.
export const PHOTO_BAND_GAP = 0.03;

export function layoutBox(format, layout, frame = "arc", { slot = null } = {}) {
  if (!FORMATS[format]) throw new Error(`unknown format "${format}"`);
  if (!LAYOUTS.includes(layout)) throw new Error(`unknown layout "${layout}"`);
  const [W, H] = FORMATS[format];
  // Text sits in the format's text area: the 5% safe area, shrunk to the lint platform's insets (9:16 keeps
  // the top 14% and bottom 35% free for Reels and Stories). Pictures still fill their regions.
  const safe = textArea(format);
  const sw = safe.x1 - safe.x0;
  const capH = Math.round(0.07 * Math.min(W, H)); // one caption line
  const pad = Math.round(0.02 * H);
  const caption = box(safe.x0, safe.y1 - capH, sw, capH, "left"); // lower left; Task 5's style alignment may centre it
  // end block: centred, above the caption band
  const bandY1 = safe.y1 - capH - pad; // the space above the caption band
  const endY = Math.max(0.22 * H, safe.y0);
  const endBlock = box(safe.x0, endY, sw, bandY1 - endY, "center");
  // a box from y0 to y1 clamped into [safe.y0, bandY1]
  const band = (y0, y1, align = "center") => { const a = Math.max(y0, safe.y0), b = Math.min(y1, bandY1); return box(safe.x0, a, sw, b - a, align); };
  const full = { x: 0, y: 0, w: W, h: H };

  if (layout === "full") {
    return {
      W, H, safe, pictures: [full],
      text: {
        title: band(0.3 * H, 0.7 * H),
        anchor: band(0.34 * H, 0.66 * H),
        caption,
        end: endBlock,
      },
    };
  }

  if (layout === "word") {
    // The knockout word spans ~85% of W (or two lines) and most of the height: it is the picture.
    const x = Math.max(Math.round(0.075 * W), safe.x0, W - safe.x1);
    const ty = Math.max(0.1 * H, safe.y0);
    const title = box(x, ty, W - 2 * x, Math.min(0.85 * H, bandY1) - ty, "center");
    // A portrait title shows its picture full-bleed below the word box too (a gap of 3% of H under it, to the
    // frame's bottom), in the band the platform keeps free of text, rather than leaving it empty paper. Not
    // in an end: the endLine and cta stack there.
    const gap = Math.round(PHOTO_BAND_GAP * H), by = title.y + title.h + gap;
    const photoBand = H > W && slot === "title" ? { x: 0, y: by, w: W, h: H - by } : null;
    return {
      W, H, safe, pictures: [{ ...full, clip: "glyphs" }], ...(photoBand ? { photoBand } : {}),
      text: { title, anchor: { ...title }, caption: box(x, title.y + title.h + pad, W - 2 * x, capH, "center"), end: { ...title } },
    };
  }

  if (layout === "split") {
    const side = W > H; // 16:9 side by side; 9:16 and 4:5 stacked
    const pictures = side
      ? [{ x: 0, y: 0, w: W / 2, h: H }, { x: W / 2, y: 0, w: W / 2, h: H }]
      : [{ x: 0, y: 0, w: W, h: H / 2 }, { x: 0, y: H / 2, w: W, h: H / 2 }];
    // the anchor spans the seam, centred on it
    const anchor = side ? box(0.15 * W, 0.38 * H, 0.7 * W, 0.24 * H, "center") : box(safe.x0, 0.41 * H, sw, 0.18 * H, "center");
    // Each half has its own caption box, so a caption sits on the picture it names: side by side, the
    // bottom of each half; stacked, either side of the anchor on the seam (clear of the top and bottom
    // bands vertical platforms keep free of text). Both are the size of text.caption, which the caption
    // size is fitted to.
    const captions = side
      ? [box(safe.x0, safe.y1 - capH, W / 2 - pad - safe.x0, capH, "left"), box(W / 2 + pad, safe.y1 - capH, safe.x1 - W / 2 - pad, capH, "left")]
      : [box(safe.x0, anchor.y - pad - capH, sw, capH, "left"), box(safe.x0, anchor.y + anchor.h + pad, sw, capH, "left")];
    return { W, H, safe, pictures, captions, text: { title: { ...anchor }, anchor, caption: { ...captions[0] }, end: endBlock } };
  }

  // A landscape porthole end: the circle on the right half, the end block left-aligned beside it.
  if (layout === "porthole" && slot === "end" && W > H) {
    const st = sidePorthole(format);
    const line = { shape: "porthole", cx: st.cx, cy: st.cy, R: st.R, crestY: st.crestY, baselineY: st.baselineY, belowPath: st.belowPath, side: true };
    const left = box(safe.x0, safe.y0, W / 2 - pad - safe.x0, safe.y1 - safe.y0, "left");
    const capLeft = box(safe.x0, safe.y1 - capH, left.w, capH, "left");
    return {
      W, H, safe, line,
      pictures: [{ x: st.cx - st.R, y: st.crestY, w: 2 * st.R, h: 2 * st.R, clip: st.belowPath }],
      text: { title: { ...left }, anchor: box(safe.x0, 0.34 * H, left.w, 0.32 * H, "left"), caption: capLeft, end: { ...left } },
    };
  }

  // line / porthole: the existing stage. Title, anchor and end sit above the line.
  const shape = layout === "porthole" ? "porthole" : frame === "horizon" ? "horizon" : "arc";
  const st = stageFor(format, shape);
  const R = Number.isFinite(st.R) ? st.R : null;
  const line = { shape, cx: st.cx, cy: st.cy, R, crestY: st.crestY, baselineY: st.baselineY, belowPath: st.belowPath };
  const pictures = shape === "porthole"
    ? [{ x: st.cx - st.R, y: st.crestY, w: 2 * st.R, h: 2 * st.R, clip: st.belowPath }]
    : [{ x: 0, y: st.crestY, w: W, h: H - st.crestY, clip: st.belowPath }];
  const above = box(safe.x0, safe.y0, sw, st.crestY - safe.y0, "center");
  // the phrase box ends at the line, so its baseline lands on stageFor's baselineY as before
  const anchorH = Math.round(WORD_FIT.lineHeight * WORD_FIT.emPerW * W);
  const anchor = box(safe.x0, st.crestY - anchorH, sw, anchorH, "center");
  const overAnchor = box(safe.x0, anchor.y - pad - capH, sw, capH, "center");
  let cap = overAnchor;
  if (shape === "porthole") {
    const below = st.cy + st.R + pad;
    // below the circle when there is room (9:16), otherwise above the anchor (16:9, 4:5; the test checks it fits)
    if (below + capH <= safe.y1) cap = box(safe.x0, Math.ceil(below), sw, capH, "center");
  }
  return { W, H, safe, pictures, line, text: { title: above, anchor, caption: cap, end: { ...above } } };
}
