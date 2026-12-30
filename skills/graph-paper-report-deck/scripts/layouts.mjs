// The layouts of graph-paper-report-deck: all 17 common layouts plus the signature square-index.
//
// A trend report printed in one ink on cream paper, with the 40 px graph-paper grid on every slide.
// The grid is the layout system: margins, blocks, cards, table rows and chart cells sit on its lines
// (the stage is 48 x 27 cells; the content runs from x 120 to 1800 and y 120 to 960, between a mono
// running head ruled at y 80 and a foot ruled at y 1000). Colour comes in three kinds of block: solid
// ink with paper type, a pale tint of the ink, and a 2 px outlined box. A `*highlighted*` phrase in a
// headline sits in an ink block, like a riso highlight. Data is counted in grid cells where it can be.
//
// Blocks, tints and boxes are painted (or bordered on all four sides), so they are plates: text that
// runs out of one fails the checks in any palette.
//
// Fill: each layout knows its geometry, estimates how text wraps at a candidate size (measure.mjs, with
// the bundled faces' advance widths) and takes the largest size on a ladder that fits. Floors are the
// family's speaker floors (32 px single-column text and content labels, 26 px card bodies, 24 px team
// roles), 24 px in reading density. Blocks are sized to their content and snapped to the grid, so no
// card or column is taller than what it holds.
import { DeckError } from "./deck/build.mjs";
import { fmt } from "./deck/charts.mjs";
import { mixRgb } from "./sketo-lint/color.mjs";
import { tones } from "./tones.mjs";
import { measure, lineCount, widestLine, blockH, fitSize, plain, setOf, runsOf } from "./measure.mjs";
import { wordCount as words } from "./deck/schema.mjs";

export const FLOORS = { body: 32, card: 26, label: 32, role: 24 };
/** square-index's own limits. */
export const INDEX = { min: 2, max: [6, 5], note: 6, cells: 16, title: 10 };

export const W = 1920, H = 1080, G = 40;
const X0 = 120, X1 = 1800, CW = X1 - X0; // content left, right, width
const Y0 = 120, Y1 = 960; // content top and bottom (between the running head and the foot)
const KICK = 28, RUN = 24, FOOTZ = 22, TAG = 26, FN = 24;
const px = (n) => `${Math.round(n)}px`;
const snapUp = (v) => Math.ceil(v / G - 1e-6) * G;
const snapDown = (v) => Math.floor(v / G + 1e-6) * G;
const reading = (ctx) => ctx.theme.density === "reading";
const floor = (ctx, kind = "body") => (reading(ctx) ? 24 : FLOORS[kind]);
const cap = (ctx, v) => Math.round(reading(ctx) ? v * 0.8 : v);
const T = (ctx) => tones(ctx.theme);
const th = (ctx) => ctx.theme;
const pad2 = (n) => String(n).padStart(2, "0");
const LEAD = (ctx) => setOf(th(ctx)).display.lead;
const LH = { body: 1.3, card: 1.3, mono: 1.2 };

/** Where a display line's cap tops sit below its line box top (em): half-leading + ascent - cap height. */
const CAPOFF = { "Source Serif 4": [1.036, 0.335, 0.67], "Space Grotesk": [0.984, 0.292, 0.7] };
function capOff(ctx, lh = LEAD(ctx)) {
  const [a, d, c] = CAPOFF[th(ctx).fonts.display.family] ?? [0.95, 0.25, 0.7];
  return (lh - (a + d)) / 2 + a - c;
}

/**
 * Display text as HTML. A headline with a highlighted phrase is set word by word: each word an
 * inline-block of its own, the phrase one ink block. The checks then judge each word on what is behind
 * it (paper for the words, ink for the phrase), not one box that is half paper and half ink.
 */
function disp(ctx, text) {
  const raw = String(text ?? "");
  if (!/(^|[^*])\*(?=[^*\s])([^*]+?)(?<=\S)\*(?!\*)/.test(raw)) return ctx.inline(raw);
  const out = [];
  for (const r of runsOf(raw, "display")) {
    if (r.em) { out.push(`<em>${ctx.esc(r.text.trim()).replace(/ /g, "&nbsp;")}</em>`); continue; }
    const tag = r.role === "strong" ? "strong" : "span";
    const lead = /^\s/.test(r.text), trail = /\s$/.test(r.text);
    const ws = r.text.trim() ? r.text.trim().split(/\s+/) : [];
    let h = ws.map((w) => `<${tag} class="gp-w">${ctx.esc(w)}</${tag}>`).join(" ");
    if (lead && out.length) h = " " + h;
    if (trail) h += " ";
    if (!ws.length && (lead || trail)) h = " ";
    out.push(h);
  }
  return out.join("");
}

// ---------------------------------------------------------------- the page: grid, ornament, chrome

/** The graph paper: one path of 1 px lines every 40 px, in the ink at low opacity. No ids, no patterns. */
function grid() {
  let d = "";
  for (let x = G; x < W; x += G) d += `M${x} 0V${H}`;
  for (let y = G; y < H; y += G) d += `M0 ${y}H${W}`;
  return `<svg class="gp-grid" aria-hidden="true" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path d="${d}"/></svg>`;
}

// The stair-stepped scanline column: vertical 4 px lines every 10 px, in steps snapped to the grid and
// aligned right. The step pattern is picked from the slide number, so slides vary but a build is stable.
const STEP_W = [[1, 0.62, 0.88, 0.38, 0.62, 1], [1, 0.5, 0.83, 0.33, 0.67, 1], [1, 0.75, 0.38, 0.88, 0.5, 1]];
const STEP_H = [[3, 2, 3, 2, 3, 4], [4, 2, 5, 2, 4, 4], [2, 3, 2, 4, 2, 4]];
/** Steps of a column `w` x `h` px: [{ h, w }] from the top, every size on the grid. */
export function scanSteps(w, h, seed) {
  const ws = STEP_W[seed % 3], hs = STEP_H[(seed + 1) % 3];
  const rows = Math.round(h / G);
  const out = [];
  if (rows <= 8) {
    // a short column: one-cell steps that walk in and out
    const short = [1, 0.75, 0.5, 0.88, 0.62, 1, 0.38, 0.75];
    for (let r = 0; r < rows; r++) out.push({ h: G, w: Math.max(2 * G, snapDown(w * short[(r + seed) % short.length])) });
    out[0].w = w;
    return out;
  }
  let used = 0, i = 0;
  while (used < rows) {
    let r = hs[i % hs.length];
    if (rows - used - r < 2) r = rows - used; // no sliver of one cell at the foot
    const f = i === 0 ? 1 : ws[i % ws.length];
    out.push({ h: r * G, w: Math.max(2 * G, snapDown(w * f)) });
    used += r; i++;
  }
  out[out.length - 1].w = w; // the foot is full width, like the head
  return out;
}
function scan(ctx, x, y, w, h) {
  const steps = scanSteps(w, h, ctx.index);
  let d = "", yy = 0;
  for (const s of steps) {
    for (let lx = w - s.w + 2; lx < w; lx += 10) d += `M${lx} ${yy}v${s.h}`;
    yy += s.h;
  }
  return `<svg class="gp-scan" data-ornament data-ornament-name="scanline column" aria-hidden="true" style="left:${x}px;top:${y}px" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><path d="${d}"/></svg>`;
}

/** Grid cells in a row: `on` filled (a fraction fills part of the last one), the rest outlined. */
function cellRow(ctx, { x, y, n, on, size = G, cls = "" }) {
  const t = T(ctx);
  const inset = Math.max(3, Math.round(size * 0.075));
  let body = "";
  for (let i = 0; i < n; i++) {
    const fill = Math.max(0, Math.min(1, on - i));
    const cx = i * size + inset, s = size - 2 * inset;
    if (fill < 1) body += `<rect class="gp-off" x="${cx + 1}" y="${inset + 1}" width="${s - 2}" height="${s - 2}"/>`;
    if (fill > 0) body += `<rect x="${cx}" y="${inset}" width="${Math.max(4, (s * fill).toFixed(1))}" height="${s}" fill="${t.block}" data-mark="bar"/>`;
  }
  return `<svg class="gp-cells${cls ? " " + cls : ""}" aria-hidden="true" style="left:${x}px;top:${y}px" width="${n * size}" height="${size}" viewBox="0 0 ${n * size} ${size}">${body}</svg>`;
}

/** Sections of the deck: the indexes of section slides, and which one this slide falls in. */
function sectionInfo(ctx) {
  const idx = [];
  (ctx.deck.slides ?? []).forEach((s, i) => { if (s?.layout === "section") idx.push(i + 1); });
  const k = idx.filter((i) => i <= ctx.index).length;
  const sec = k ? ctx.deck.slides[idx[k - 1] - 1] : null;
  return { n: idx.length, k, sec };
}

/** Mono text cut at a word to fit `w` px at `z`, with an ellipsis when cut. */
function fitMono(ctx, text, z, w) {
  const t = plain(text).trim();
  if (measure(th(ctx), "mono", t, z) <= w) return t;
  const ws = t.split(/\s+/);
  while (ws.length > 1) {
    ws.pop();
    const s = ws.join(" ") + " …";
    if (measure(th(ctx), "mono", s, z) <= w) return s;
  }
  return "";
}

/** The running head (publication at the left, section at the right, ruled under) and the foot (deck title and page). */
function chrome(ctx, { sectionLabel = true } = {}) {
  const d = ctx.deck;
  const { k, sec } = sectionInfo(ctx);
  const right = sectionLabel && k && sec ? `§ ${sec.number ?? k}  ${plain(sec.title)}` : "";
  const rw = right ? Math.min(CW * 0.5, measure(th(ctx), "mono", right, RUN) + 4) : 0;
  const rTxt = right ? fitMono(ctx, right, RUN, rw) : "";
  const left = fitMono(ctx, d.footer || d.title || "", RUN, CW - rw - 60);
  const page = `${pad2(ctx.index)} / ${pad2(ctx.total ?? (d.slides ?? []).length)}`;
  const pw = measure(th(ctx), "mono", page, FOOTZ) + 4;
  const footL = d.footer ? fitMono(ctx, d.title || "", FOOTZ, CW - pw - 60) : "";
  return `<div class="gp-head"><span class="gp-mono">${ctx.esc(left)}</span>${rTxt ? `<span class="gp-mono">${ctx.esc(rTxt)}</span>` : ""}</div>`
    + `<div class="gp-foot" data-role="footnote"><span>${ctx.esc(footL)}</span><span>${page}</span></div>`;
}

/** The footnote, set on the line above the foot rule: { html, h } (h: the rows it takes, snapped). */
function footnote(ctx, s, { x = X0, w = CW } = {}) {
  if (!s.footnote) return { html: "", h: 0 };
  const n = Math.max(1, lineCount(th(ctx), "body", s.footnote, FN, w));
  const h = snapUp(n * FN * 1.3 + 8);
  return { html: `<p class="gp-note" data-role="footnote" style="left:${x}px;width:${w}px;top:${Y1 - n * FN * 1.3}px;font-size:${FN}px">${ctx.esc(s.footnote)}</p>`, h };
}

/** The reading-density paragraph above the footnote: { html, h }. */
function bodyPara(ctx, s, { x = X0, w = Math.min(CW, 1200), bottom }) {
  if (!reading(ctx) || !s.body) return { html: "", h: 0 };
  const z = 26;
  const hh = blockH(th(ctx), "body", s.body, z, w, LH.body);
  const h = snapUp(hh + 20);
  return { html: `<p class="gp-body" style="left:${x}px;width:${w}px;top:${bottom - h + 20}px;font-size:${z}px">${ctx.inline(s.body)}</p>`, h };
}

/** The room under the content: footnote and reading paragraph, both snapped. Returns { html, bottom }. */
function under(ctx, s, { x = X0, w = CW, bw, body = true } = {}) {
  const fn = footnote(ctx, s, { x, w });
  const bottom0 = Y1 - fn.h;
  const bd = body ? bodyPara(ctx, s, { x, w: bw ?? Math.min(w, 1200), bottom: bottom0 }) : { html: "", h: 0 };
  return { html: fn.html + bd.html, bottom: bottom0 - bd.h };
}

/** A mono kicker at the top of the content: { html, h }. */
function kicker(ctx, text, { x = X0, y = 160, w = CW } = {}) {
  if (!text) return { html: "", h: 0 };
  const t = fitMono(ctx, text, KICK, w);
  return { html: `<p class="gp-mono gp-kick" style="left:${x}px;top:${y}px;font-size:${KICK}px">${ctx.esc(t)}</p>`, h: KICK * LH.mono };
}

/** The largest display size at which `text` takes at most `maxLines` lines of `w` px within `h` px. */
function fitDisplay(ctx, text, { max, min, w, h, maxLines = 3 }) {
  const t = th(ctx), lead = LEAD(ctx);
  return fitSize(max, min, (z) => { const n = lineCount(t, "display", text, z, w); return n <= maxLines && n * z * lead <= h; });
}

/**
 * A headline whose first cap top sits on the grid line `y` (the box starts a little above it):
 * { html, bottom } with bottom the line box's bottom.
 */
function headline(ctx, text, { x = X0, y, w, z, tag = "h2", cls = "", style = "" }) {
  const n = Math.max(1, lineCount(th(ctx), "display", text, z, w));
  const top = y - capOff(ctx) * z;
  return { html: `<${tag} class="gp-d${cls ? " " + cls : ""}" style="left:${x}px;top:${px(top)};width:${w}px;font-size:${px(z)}${style}">${disp(ctx, text)}</${tag}>`, bottom: top + n * z * LEAD(ctx), lines: n };
}

/**
 * The top of a content slide: an optional kicker at y 160 and the headline under it. The headline's
 * size is the largest that fits `maxH` px in at most `maxLines` lines. Returns { html, bottom } with
 * bottom snapped to the next grid line.
 */
function top(ctx, s, { title = s.title, x = X0, w = CW, max = 112, min = 64, maxH = 260, maxLines = 2, kick = s.kicker, side = false } = {}) {
  // side: in reading density the slide's paragraph sits beside the headline, not under the content
  const para = side && reading(ctx) && s.body;
  const BW = 880, hw = para ? w - BW - 80 : w;
  const k = kicker(ctx, kick, { x, w: hw });
  let html = k.html, bottom = k.h ? 240 : Y0 + 40, z = 0;
  if (title) {
    z = fitDisplay(ctx, title, { max: cap(ctx, max), min: cap(ctx, min), w: hw, h: maxH, maxLines: para ? 3 : maxLines });
    const kb = k.h ? 160 + k.h + 6 : Y0;
    const y = Math.max(k.h ? 240 : 200, snapUp(kb + capOff(ctx) * z));
    const hd = headline(ctx, title, { x, y, w: hw, z });
    html += hd.html;
    bottom = snapUp(hd.bottom + 0.1 * z + 4);
  }
  if (para) {
    const bz = 24, bx = x + w - BW, by = 160;
    const bh = blockH(th(ctx), "body", s.body, bz, BW, LH.body);
    html += `<p class="gp-body" style="left:${bx}px;width:${BW}px;top:${by}px;font-size:${bz}px">${ctx.inline(s.body)}</p>`;
    bottom = Math.max(bottom, snapUp(by + bh + 20));
  }
  return { html, bottom, z };
}

/** Body text sized to fit `h`: the largest size from max to the floor. */
const fillBody = (ctx, text, { max, min, w, h, lh = LH.body }) => fitSize(max, min, (z) => blockH(th(ctx), "body", text, z, w, lh) <= h);

/** The width of a card grid: n cards of width `cw` with gutter `g`, both on the grid, as wide as fits in `total`. */
export function cardGrid(n, total = CW) {
  // the widest card; of equal widths, the gutter that fills the measure best
  let best = null;
  for (const g of [40, 80]) {
    const cw = snapDown((total - g * (n - 1)) / n);
    const used = n * cw + (n - 1) * g;
    if (!best || cw > best.cw || (cw === best.cw && used > best.used)) best = { cw, g, used };
  }
  // the last card takes what is left, so the grid ends on the right margin
  best.widths = Array.from({ length: n }, (_, i) => (i === n - 1 ? total - (n - 1) * (best.cw + best.g) : best.cw));
  best.xs = best.widths.map((_, i) => X0 + i * (best.cw + best.g));
  best.used = total;
  return best;
}

/** Cards that touch (no gutter), the last taking what is left. */
function touching(n) {
  const cw = snapDown(CW / n);
  const widths = Array.from({ length: n }, (_, i) => (i === n - 1 ? CW - (n - 1) * cw : cw));
  return { cw, g: 0, used: CW, widths, xs: widths.map((_, i) => X0 + i * cw) };
}

/** A number split for setting: a currency sign before and a unit after are set smaller. */
export function splitNumber(v) {
  const s = String(v ?? "");
  const m = /^([$£€¥₹#~≈+−-]?)(.*?)([%×x]|[kKMB]|bn|pts|pp)?$/u.exec(s);
  if (!m || !/\d/.test(m[2])) return { pre: "", core: s, post: "" };
  return { pre: m[1], core: m[2], post: m[3] ?? "" };
}
const numHtml = (ctx, v) => {
  const { pre, core, post } = splitNumber(v);
  return `${pre ? `<span class="gp-unit">${ctx.esc(pre)}</span>` : ""}${ctx.esc(core)}${post ? `<span class="gp-unit">${ctx.esc(post)}</span>` : ""}`;
};
const numW = (ctx, v, z) => {
  const { pre, core, post } = splitNumber(v);
  const t = th(ctx);
  return measure(t, "display", core, z) + (pre ? measure(t, "display", pre, z * 0.6) : 0) + (post ? measure(t, "display", post, z * 0.6) : 0);
};
/** The largest size at which a number fits `w` on one line, from `max` down. */
const fitNum = (ctx, v, w, max, min = 40) => { let z = max; while (z > min && numW(ctx, v, z) > w * 0.96) z -= 4; return z; };
/** A number's value as a percentage 0-100, or null. */
export function percentOf(v) {
  const m = /^\s*(\d{1,3}(?:\.\d+)?)\s*%\s*$/.exec(String(v ?? ""));
  if (!m) return null;
  const p = +m[1];
  return p >= 0 && p <= 100 ? p : null;
}

const page = (ctx, s, inner, { section = true } = {}) => `${grid()}${chrome(ctx, { sectionLabel: section })}${inner}`;

// ---------------------------------------------------------------- title (the cover)

/** The contents the cover lists: the first agenda's items, else the section titles. */
function contents(ctx) {
  const sl = ctx.deck.slides ?? [];
  const ag = sl.find((s) => s?.layout === "agenda");
  if (ag && Array.isArray(ag.items) && ag.items.length >= 2) return ag.items.map(String);
  const secs = sl.filter((s) => s?.layout === "section" && s.title).map((s) => String(s.title));
  return secs.length >= 2 ? secs : [];
}

/** The cover's contents strip: 2-4 cells, the first in ink; null when they do not fit at the floor. */
function strip(ctx, list, y) {
  const n = list.length;
  if (n < 2 || n > 4) return null;
  const t = th(ctx), cw = snapDown(1280 / n), pad = 24, iw = cw - 2 * pad;
  const z = fitSize(cap(ctx, 38), floor(ctx, "label"), (q) => list.every((it) => lineCount(t, "body", it, q, iw) <= 2));
  if (!list.every((it) => lineCount(t, "body", it, z, iw) <= 2)) return null;
  const cells = list.map((it, i) => `<div class="gp-cell ${i ? "gp-box" : "gp-ink"}" style="left:${X0 + i * cw}px;top:${y}px;width:${i === n - 1 ? 1280 - i * cw : cw}px;height:160px;padding:20px ${pad}px"><p class="gp-mono gp-tag" style="font-size:${TAG}px">${pad2(i + 1)}</p><p class="gp-celltext" style="font-size:${px(z)}">${ctx.esc(plain(it))}</p></div>`).join("");
  return cells;
}

function title(s, ctx) {
  const t = th(ctx);
  const LW = 1280;
  const list = contents(ctx);
  const fn = footnote(ctx, s, { w: LW });
  const stripY = Y1 - fn.h - 160;
  const st = strip(ctx, list, stripY);
  const bd = bodyPara(ctx, s, { w: 1200, bottom: st ? stripY - 40 : Y1 - fn.h });
  const bottom = (st ? stripY - 40 : Y1 - fn.h) - bd.h;
  const k = kicker(ctx, s.kicker, { w: LW });
  // the headline's cap tops sit on a grid line under the kicker: 240, or 280 when a large serif headline's
  // line box (it starts capOff above the cap tops) would reach up into the kicker's line
  const yAt = (zz) => (!k.h ? 200 : 240 - capOff(ctx) * zz >= 160 + k.h ? 240 : 280);
  // the headline and the lede share the column above the strip; the headline takes what the lede leaves
  let tz = 0, sz = 0, subH = 0;
  const subW = 1200;
  for (const z of [240, 224, 208, 192, 180, 168, 156, 144, 132, 120, 112, 104, 96, 88, 80, 72, 64, 56]) {
    const zz = cap(ctx, z);
    const n = lineCount(t, "display", s.title, zz, LW);
    if (n > 3) continue;
    const y0 = yAt(zz);
    const hh = n * zz * LEAD(ctx) - capOff(ctx) * zz;
    if (s.subtitle) {
      sz = fitSize(cap(ctx, 48), floor(ctx), (q) => y0 + hh + 0.1 * zz + 52 + blockH(t, "body", s.subtitle, q, subW, 1.28) <= bottom);
      subH = blockH(t, "body", s.subtitle, sz, subW, 1.28);
      if (y0 + hh + 0.1 * zz + 52 + subH > bottom) continue;
    } else if (y0 + hh > bottom) continue;
    tz = zz; break;
  }
  if (!tz) { tz = cap(ctx, 56); sz = floor(ctx); }
  const hd = headline(ctx, s.title, { y: yAt(tz), w: LW, z: tz, tag: "h1", cls: "gp-hero" });
  const subTop = snapUp(hd.bottom + 0.1 * tz + 12);
  const sub = s.subtitle ? `<p class="gp-lede" style="left:${X0}px;top:${subTop}px;width:${subW}px;font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>` : "";
  // the edition block: how many parts the report has (the contents, else the sections)
  const { n: nSec } = sectionInfo(ctx);
  // (never the slide count: a deck with no parts has the scanline column at full height instead)
  const parts = list.length || (nSec >= 2 ? nSec : 0);
  const BX = 1480, BW = 320;
  let side = scan(ctx, BX, Y0, BW, Y1 - Y0);
  if (parts) {
    const num = pad2(parts);
    const nz = fitNum(ctx, num, BW - 72, cap(ctx, 220));
    side = `<div class="gp-blk gp-ink gp-edition" style="left:${BX}px;top:${Y0}px;width:${BW}px;height:320px"><p class="gp-mono gp-tag" style="font-size:${KICK}px">Parts</p><p class="gp-d gp-num" style="font-size:${px(nz)}">${ctx.esc(num)}</p></div>${scan(ctx, BX, Y0 + 320, BW, Y1 - Y0 - 320)}`;
  }
  return page(ctx, s, `${k.html}${hd.html}${sub}${bd.html}${st ?? ""}${fn.html}${side}`, { section: false });
}

// ---------------------------------------------------------------- agenda

function agenda(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const LBW = 440, x = X0 + LBW + 80, w = X1 - x;
  const u = under(ctx, s, { x, w });
  const avail = u.bottom - 160;
  const rowH = Math.min(240, snapDown(avail / n));
  const nw = 120, tw = w - nw;
  const z = fitSize(cap(ctx, 72), floor(ctx, "label"), (q) => items.every((it) => lineCount(t, "display", it, q, tw) <= 2 && lineCount(t, "display", it, q, tw) * q * LEAD(ctx) <= rowH - 24));
  const y0 = u.bottom - rowH * n;
  const rows = items.map((it, i) => `<li style="top:${i * rowH}px;height:${rowH}px"><span class="gp-mono gp-rn" style="font-size:${KICK}px">${pad2(i + 1)}</span><p class="gp-d" style="font-size:${px(z)};width:${tw}px">${disp(ctx, it)}</p></li>`).join("");
  const cz = fitNum(ctx, pad2(n), LBW - 64, cap(ctx, 300));
  const block = `<div class="gp-blk gp-ink gp-col" style="left:${X0}px;top:160px;width:${LBW}px;height:${Y1 - 160}px"><p class="gp-mono gp-tag" style="font-size:${KICK}px">Contents</p><p class="gp-d gp-num gp-end" style="font-size:${px(cz)}">${pad2(n)}</p><p class="gp-mono gp-tag" style="font-size:${KICK}px">${n === 1 ? "Part" : "Parts"}</p></div>`;
  return page(ctx, s, `${block}<ol class="gp-rows" style="left:${x}px;top:${y0}px;width:${w}px;height:${rowH * n}px">${rows}</ol>${u.html}`, { section: false });
}

// ---------------------------------------------------------------- section

function section(s, ctx) {
  const t = th(ctx);
  const { n, k } = sectionInfo(ctx);
  const num = String(s.number ?? pad2(k || ctx.index));
  const BW = 640, x = X0 + BW + 80, w = X1 - x;
  const u = under(ctx, s, { x, w });
  const nz = fitNum(ctx, num, BW - 72, cap(ctx, 420), 120);
  const block = `<div class="gp-blk gp-ink gp-col" style="left:${X0}px;top:160px;width:${BW}px;height:${Y1 - 160}px"><p class="gp-mono gp-tag" style="font-size:${KICK}px">Section</p><p class="gp-d gp-num gp-end" style="font-size:${px(nz)}">${ctx.esc(num)}</p></div>`;
  // the title stands on the progress cells: one cell per section, filled up to this one
  const cellsY = u.bottom - 40;
  const prog = n >= 2 ? `${cellRow(ctx, { x, y: cellsY, n, on: k })}<p class="gp-mono gp-tag gp-abs" style="left:${x + n * G + 24}px;top:${cellsY + 4}px;font-size:${TAG}px">Part ${k} of ${n}</p>` : "";
  const room = cellsY - (s.kicker ? 260 : 200) - 60;
  const z = fitDisplay(ctx, s.title, { max: cap(ctx, 180), min: cap(ctx, 72), w, h: room, maxLines: 3 });
  const lines = Math.max(1, lineCount(t, "display", s.title, z, w));
  const hb = (n >= 2 ? cellsY - 60 : u.bottom);
  const hy = hb - lines * z * LEAD(ctx) + capOff(ctx) * z;
  const hd = headline(ctx, s.title, { x, y: hy, w, z, cls: "gp-hero" });
  const k2 = kicker(ctx, s.kicker, { x, w });
  return page(ctx, s, `${block}${k2.html}${hd.html}${prog}${u.html}`);
}

// ---------------------------------------------------------------- statement

function statement(s, ctx) {
  const t = th(ctx);
  const SX = 1560, w = SX - 80 - X0;
  const u = under(ctx, s, { w });
  const k = kicker(ctx, s.kicker, { w });
  const y0 = k.h ? 240 : 200;
  const lead = LEAD(ctx);
  const z = fitSize(cap(ctx, 150), floor(ctx), (q) => lineCount(t, "display", s.text, q, w) * q * lead - capOff(ctx) * q <= u.bottom - y0);
  const n = Math.max(1, lineCount(t, "display", s.text, z, w));
  // centred in the room, its first cap top on a grid line
  const free = u.bottom - y0 - (n * z * lead - capOff(ctx) * z);
  const y = y0 + snapDown(Math.max(0, free) / 2);
  const top = y - capOff(ctx) * z;
  const say = `<p class="gp-d gp-say" style="left:${X0}px;top:${px(top)};width:${w}px;font-size:${px(z)}">${disp(ctx, s.text)}</p>`;
  return page(ctx, s, `${k.html}${say}${u.html}${scan(ctx, SX, Y0, X1 - SX, Y1 - Y0)}`);
}

// ---------------------------------------------------------------- bullets

function bullets(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const hd = top(ctx, s, { max: 112, min: 64, maxH: 260, side: true });
  const u = under(ctx, s, { body: false });
  const tagW = 120, tw = CW - tagW;
  const avail = u.bottom - hd.bottom;
  // each row as tall as its text plus some air, on the grid: the largest text that fits, with the most air
  const need = (z, pad) => items.reduce((a, it) => a + snapUp(blockH(t, "body", it, z, tw, LH.body) + pad), 0);
  let z = floor(ctx), pad = 8;
  search: for (const q of [56, 52, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 56) && v >= floor(ctx))) {
    for (const p of [32, 16, 8]) if (need(q, p) <= avail) { z = q; pad = p; break search; }
  }
  // the spare rows go evenly between them
  const hs = items.map((it) => snapUp(blockH(t, "body", it, z, tw, LH.body) + pad));
  // equal rows (an even rhythm) when the tallest fits n times; else each as tall as its text
  const even = Math.max(...hs) * n <= avail;
  const base = even ? hs.map(() => Math.max(...hs)) : hs;
  const spare = Math.max(0, avail - base.reduce((a, b) => a + b, 0));
  const extra = snapDown(Math.min(spare / n, 120));
  const rows = base.map((h) => h + extra);
  const total = rows.reduce((a, b) => a + b, 0);
  let y = 0;
  const lis = items.map((it, i) => {
    const li = `<li${ctx.step(i + 1)} style="top:${y}px;height:${rows[i]}px"><span class="gp-ink gp-chip gp-mono" style="font-size:${TAG}px">${pad2(i + 1)}</span><p style="font-size:${px(z)};width:${tw}px;padding-top:${Math.round((rows[i] - blockH(t, "body", it, z, tw, LH.body)) / 2)}px">${ctx.inline(it)}</p></li>`;
    y += rows[i];
    return li;
  }).join("");
  return page(ctx, s, `${hd.html}<ol class="gp-list" style="left:${X0}px;top:${u.bottom - total}px;width:${CW}px;height:${total}px">${lis}</ol>${u.html}`);
}

// ---------------------------------------------------------------- columns and process (cards)

const KINDS = { 1: ["ink"], 2: ["ink", "tint"], 3: ["ink", "box", "tint"], 4: ["ink", "box", "box", "tint"] };

/** Card text sizes: the largest title and body (same for every card) at which the tallest card fits `h`. */
function cardSizes(ctx, items, iw, h, { head = 0, titleMax = 60, bodyMax = 44 }) {
  const t = th(ctx), lead = LEAD(ctx);
  const hOf = (tz, bz, it) => head + lineCount(t, "display", it.title, tz, iw) * tz * lead + 16 + blockH(t, "body", it.body, bz, iw, LH.card);
  for (const bz of [52, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, bodyMax) && v >= floor(ctx, "card"))) {
    const tz = Math.min(cap(ctx, titleMax), Math.max(floor(ctx, "label"), Math.round(bz * 1.45)));
    const tzz = fitSize(tz, floor(ctx, "label"), (q) => items.every((it) => lineCount(t, "display", it.title, q, iw) <= 3));
    if (items.every((it) => hOf(tzz, bz, it) <= h)) return { tz: tzz, bz, hOf: (it) => hOf(tzz, bz, it), ok: true };
  }
  const bz = floor(ctx, "card"), tz = floor(ctx, "label");
  return { tz, bz, hOf: (it) => hOf(tz, bz, it), ok: items.every((it) => hOf(tz, bz, it) <= h) };
}

function cards(s, ctx, { process = false } = {}) {
  const items = s.items ?? [], n = items.length;
  const hd = top(ctx, s, { max: 104, min: 64, maxH: 240, side: true });
  const u = under(ctx, s, { body: false });
  const head = process ? 80 + 28 : TAG * 1.2 + 22;
  const avail = u.bottom - hd.bottom;
  // cards with gutters and 32 px of padding; when the text is long, less padding, then cards that touch
  const plans = [[cardGrid(n), 32], [cardGrid(n), 24], [touching(n), 24]];
  let plan = null;
  for (const [gr, pd] of plans) {
    const zz = cardSizes(ctx, items, gr.cw - 2 * pd, avail - 2 * pd, { head, titleMax: n <= 2 ? 72 : 60, bodyMax: n <= 2 ? 52 : n === 3 ? 46 : 40 });
    plan = { ...gr, pad: pd, z: zz };
    if (zz.ok) break;
  }
  const { cw, g, pad, z, widths, xs } = plan;
  const ch = Math.min(avail, snapUp(Math.max(...items.map((it) => z.hOf(it))) + 2 * pad));
  // cards their text keeps short stand in the middle of the room, on the grid
  const y = u.bottom - ch - snapDown(Math.max(0, avail - ch) / 2);
  const kinds = process ? items.map((_, i) => (i === n - 1 ? "ink" : "box")) : KINDS[n];
  const html = items.map((it, i) => {
    const kind = kinds[i];
    const tag = process
      ? `<p class="gp-step ${kind === "ink" ? "gp-inv" : "gp-ink"}"><span class="gp-d" style="font-size:52px">${i + 1}</span></p>`
      : `<p class="gp-mono gp-tag" style="font-size:${TAG}px">${pad2(i + 1)}</p>`;
    const arrow = process && i < n - 1 && g ? `<span class="gp-arrow" aria-hidden="true" style="left:${xs[i] + widths[i]}px;top:${y + pad + 20}px;width:${g}px"></span>` : "";
    return `<div class="gp-card gp-${kind}"${ctx.step(i + 1)} style="left:${xs[i]}px;top:${y}px;width:${widths[i]}px;height:${ch}px;padding:${pad}px">${tag}<h3 class="gp-d" style="font-size:${px(z.tz)}">${disp(ctx, it.title)}</h3><p class="gp-cb" style="font-size:${px(z.bz)}">${ctx.inline(it.body)}</p></div>${arrow}`;
  }).join("");
  return page(ctx, s, `${hd.html}${html}${u.html}`);
}
const columns = (s, ctx) => cards(s, ctx);
const processL = (s, ctx) => cards(s, ctx, { process: true });

// ---------------------------------------------------------------- bignumber

function bignumber(s, ctx) {
  const t = th(ctx);
  const p = percentOf(s.number);
  const k = kicker(ctx, s.kicker, { w: p === null ? 1360 : 800 });
  if (p !== null) {
    // the number at the left, and a 10 x 10 waffle of 80 px squares at the right: one square is 1%
    const LW = 800;
    const u = under(ctx, s, { w: LW });
    const nz = fitNum(ctx, s.number, LW, cap(ctx, 400), 120);
    const y0 = k.h ? 240 : 200;
    const ny = Math.max(y0, snapUp((k.h ? 160 + k.h + 6 : Y0) + capOff(ctx, 1) * nz)) - capOff(ctx, 1) * nz;
    const nb = snapUp(ny + nz * 1.0);
    const legY = u.bottom - 40;
    const lz = fillBody(ctx, s.label, { max: cap(ctx, 52), min: floor(ctx), w: LW, h: legY - 40 - nb });
    const num = `<p class="gp-d gp-big" style="left:${X0}px;top:${px(ny)};font-size:${px(nz)}">${numHtml(ctx, s.number)}</p>`;
    const label = `<p class="gp-lede" style="left:${X0}px;top:${nb}px;width:${LW}px;font-size:${px(lz)}">${ctx.inline(s.label)}</p>`;
    const legend = `${cellRow(ctx, { x: X0, y: legY, n: 1, on: 1 })}<p class="gp-mono gp-tag gp-abs" style="left:${X0 + 60}px;top:${legY + 4}px;font-size:${TAG}px">Each square is 1%</p>`;
    let body = "";
    const S = 80, inset = 6;
    const filled = Math.round(p);
    for (let c = 0; c < 10; c++) for (let r = 0; r < 10; r++) {
      const idx = c * 10 + (9 - r); // column by column, from the bottom
      const x = c * S + inset, y = r * S + inset;
      body += idx < filled ? `<rect x="${x}" y="${y}" width="${S - 2 * inset}" height="${S - 2 * inset}" fill="${T(ctx).block}" data-mark="bar"/>` : `<rect class="gp-off" x="${x + 1}" y="${y + 1}" width="${S - 2 * inset - 2}" height="${S - 2 * inset - 2}"/>`;
    }
    const waffle = `<svg class="gp-cells" aria-hidden="true" style="left:1000px;top:160px" width="800" height="800" viewBox="0 0 800 800">${body}</svg>`;
    return page(ctx, s, `${k.html}${num}${label}${legend}${waffle}${u.html}`);
  }
  // any other number: set across the slide, the label under it, the scanline column at the right
  const SX = 1560, w = SX - 80 - X0;
  const u = under(ctx, s, { w });
  const y0 = k.h ? 240 : 200;
  const nz = fitNum(ctx, s.number, w, cap(ctx, 420), 120);
  const ny = Math.max(y0, snapUp((k.h ? 160 + k.h + 6 : Y0) + capOff(ctx, 1) * nz)) - capOff(ctx, 1) * nz;
  const nb = snapUp(ny + nz * 1.0);
  const lz = fillBody(ctx, s.label, { max: cap(ctx, 60), min: floor(ctx), w: Math.min(w, 1200), h: u.bottom - nb - 56 });
  const num = `<p class="gp-d gp-big" style="left:${X0}px;top:${px(ny)};font-size:${px(nz)}">${numHtml(ctx, s.number)}</p>`;
  const lh = blockH(t, "body", s.label, lz, Math.min(w, 1200), LH.body);
  const label = `<p class="gp-lede gp-tintbox" style="left:${X0}px;top:${nb}px;width:${Math.min(w, 1200) + 64}px;font-size:${px(lz)};height:${snapUp(lh + 48)}px">${ctx.inline(s.label)}</p>`;
  return page(ctx, s, `${k.html}${num}${label}${u.html}${scan(ctx, SX, Y0, X1 - SX, Y1 - Y0)}`);
}

// ---------------------------------------------------------------- stats

function stats(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const hd = top(ctx, s, { max: 104, min: 64, maxH: 240, side: true });
  const u = under(ctx, s, { body: false });
  const cols = n === 4 ? 2 : n, rowsN = n === 4 ? 2 : 1;
  const { cw, widths, xs } = cardGrid(cols);
  const avail = u.bottom - hd.bottom - (rowsN - 1) * G;
  const pad = 36, iw = cw - 2 * pad;
  const kinds = n === 4 ? ["ink", "tint", "box", "ink"] : n === 3 ? ["ink", "tint", "box"] : n === 2 ? ["ink", "tint"] : ["ink"];
  // tiles fill the room under the headline: the label at the top, the value set as large as the tile
  // allows at the foot, as on a report's stat panel
  const tileH = snapDown(avail / rowsN);
  let lz = floor(ctx, "label"), vz = 56;
  for (const q of [52, 48, 44, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 52) && v >= floor(ctx, "label"))) {
    const lh = Math.max(...items.map((it) => blockH(t, "body", it.label, q, iw, LH.body)));
    const room = tileH - 2 * pad - lh - 24;
    const v = Math.min(...items.map((it) => fitNum(ctx, it.value, iw, Math.max(56, Math.min(cap(ctx, 260), room)), 56)));
    lz = q; vz = v;
    if (v >= 96 && v <= room) break;
    if (v >= 56 && v <= room && q <= floor(ctx, "label")) break;
  }
  const html = items.map((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    return `<div class="gp-card gp-stat gp-${kinds[i]}"${ctx.step(i + 1)} style="left:${xs[c]}px;top:${hd.bottom + r * (tileH + G)}px;width:${widths[c]}px;height:${tileH}px;padding:${pad}px"><p class="gp-statl" style="font-size:${px(lz)}">${ctx.inline(it.label)}</p><p class="gp-d gp-val" style="font-size:${px(vz)}">${numHtml(ctx, it.value)}</p></div>`;
  }).join("");
  return page(ctx, s, `${hd.html}${html}${u.html}`);
}

// ---------------------------------------------------------------- bars and line

const wordUnit = (u) => { const v = String(u ?? "").trim(); return /\p{L}{2,}/u.test(v) && !/^[$£€¥₹]?(bn)$/.test(v) ? v : ""; };

/** The chart, drawn so its baseline lands on a grid line. Bars are cut into grid cells by paper gaps. */
function chart(kind, s, ctx, { x, y, w, h }) {
  const t = T(ctx), tt = th(ctx);
  const fs = reading(ctx) ? 28 : 34;
  const hi = (s.data ?? []).findIndex((d) => d.highlight);
  const quiet = ctx.chart.markTone(mixRgb(t.block, t.paper, 0.5), t.paper);
  const colors = kind === "bars"
    ? { bar: hi >= 0 ? quiet : t.block, highlight: t.block, axis: t.text, label: t.text, value: t.text, surface: t.paper }
    : { line: t.block, dot: t.block, axis: t.text, label: t.text, value: t.text, surface: t.paper };
  const opts = { width: Math.round(w), height: Math.round(h - G), colors, unit: s.unit ?? "", font: tt.fonts.body.family, fontSize: fs, title: plain(s.title) };
  if (kind === "line") Object.assign(opts, { lineWidth: 6, dot: 11 });
  else { opts.gap = (s.data ?? []).length <= 4 ? 0.6 : 0.4; if (hi >= 0) opts.highlight = hi; }
  let svg = ctx.chart[kind](s.data, opts);
  // the baseline: the axis line's y in the chart
  const base = +(/<line x1="0" y1="([\d.]+)"/.exec(svg)?.[1] ?? h);
  const shift = snapUp(y + base) - (y + base);
  if (kind === "bars") {
    // paper gaps every 40 px up from the baseline turn each bar into a stack of grid cells
    const cuts = [];
    for (const m of svg.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"[^>]*data-mark="bar"\/>/g)) {
      const [bx, by, bw, bh] = [+m[1], +m[2], +m[3], +m[4]];
      if (by + bh <= base + 0.5) for (let cy = base - G; cy > by + 6; cy -= G) cuts.push(`M${bx.toFixed(1)} ${cy.toFixed(1)}h${bw.toFixed(1)}`);
    }
    if (cuts.length) svg = svg.replace(/<\/svg>$/, `<path class="gp-cuts" d="${cuts.join("")}"/></svg>`);
  } else {
    // square dots, on the grid's own terms
    svg = svg.replace(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)" fill="([^"]+)" data-mark="dot"\/>/g, (m0, cx, cy, r, f) => `<rect x="${(+cx - 12).toFixed(1)}" y="${(+cy - 12).toFixed(1)}" width="24" height="24" fill="${f}" data-mark="dot"/>`);
  }
  return `<div class="gp-chart" style="left:${x}px;top:${px(y + shift)};width:${Math.round(w)}px;height:${Math.round(h - G)}px">${svg}</div>`;
}

function chartSlide(kind, s, ctx) {
  const unit = wordUnit(s.unit);
  const uw = unit ? Math.min(560, measure(th(ctx), "mono", unit, TAG) + 60) : 0;
  const hd = top(ctx, s, { w: CW - uw, max: 104, min: 60, maxH: 240 });
  const u = under(ctx, s);
  const legend = unit ? `<p class="gp-mono gp-tag gp-abs gp-right" style="right:${W - X1}px;top:${hd.bottom - 40}px;font-size:${TAG}px">${ctx.esc(unit)}</p>` : "";
  const y = hd.bottom + 20;
  return page(ctx, s, `${hd.html}${legend}${chart(kind, s, ctx, { x: X0, y, w: CW, h: u.bottom - y })}${u.html}`);
}
const bars = (s, ctx) => chartSlide("bars", s, ctx);
const line = (s, ctx) => chartSlide("line", s, ctx);

// ---------------------------------------------------------------- timeline

function timeline(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const hd = top(ctx, s, { max: 104, min: 64, maxH: 240, side: true });
  const u = under(ctx, s, { body: false });
  const sw = snapDown(CW / n), iw = sw - 40;
  const lead = LEAD(ctx);
  // the dates above a row of grid cells, one filled cell per stop; what happened under it
  const wz = Math.min(cap(ctx, 112), ...items.map((it) => fitNum(ctx, it.when, iw, cap(ctx, 112), 32)));
  const whenH = Math.max(...items.map((it) => Math.max(1, lineCount(t, "display", it.when, wz, iw)))) * wz * lead;
  const room = u.bottom - hd.bottom - 40 - snapUp(whenH) - 80;
  // the stops grow into the room in either density (a short entry is set large rather than leave it empty)
  const bz = fitSize(n <= 3 ? 72 : n === 4 ? 64 : n === 5 ? 52 : 44, floor(ctx, "card"), (q) => items.every((it) => blockH(t, "body", it.what, q, iw, LH.card) <= room));
  const whatH = Math.max(...items.map((it) => blockH(t, "body", it.what, bz, iw, LH.card)));
  const blockHt = snapUp(whenH) + 40 + 40 + snapUp(whatH);
  // anchored under the headline on the grid; the type grows into the room below
  const y0 = hd.bottom + (u.bottom - hd.bottom - blockHt >= 40 ? 40 : 0);
  const axisY = y0 + snapUp(whenH);
  const cellsN = CW / G;
  const onAt = new Set(items.map((_, i) => (i * sw) / G));
  let row = "";
  for (let c = 0; c < cellsN; c++) row += onAt.has(c) ? `<rect x="${c * G + 3}" y="3" width="34" height="34" fill="${T(ctx).block}" data-mark="dot"/>` : `<rect class="gp-off" x="${c * G + 4}" y="4" width="32" height="32"/>`;
  const axis = `<svg class="gp-cells" aria-hidden="true" style="left:${X0}px;top:${axisY}px" width="${CW}" height="${G}" viewBox="0 0 ${CW} ${G}">${row}</svg>`;
  const stops = items.map((it, i) => `<div class="gp-stop"${ctx.step(i + 1)} style="left:${X0 + i * sw}px;top:${y0}px;width:${iw}px"><p class="gp-d gp-when" style="font-size:${px(wz)};height:${snapUp(whenH)}px">${ctx.esc(it.when)}</p><p class="gp-what" style="font-size:${px(bz)};margin-top:${80}px">${ctx.inline(it.what)}</p></div>`).join("");
  return page(ctx, s, `${hd.html}${axis}${stops}${u.html}`);
}

// ---------------------------------------------------------------- comparison

function comparison(s, ctx) {
  const t = th(ctx);
  const L = s.left ?? { items: [] }, R = s.right ?? { items: [] };
  const hd = top(ctx, s, { max: 104, min: 64, maxH: 240, side: true });
  const u = under(ctx, s, { body: false });
  const half = CW / 2, pad = 36, iw = half - 2 * pad;
  const lead = LEAD(ctx);
  const rowsN = Math.max(L.items?.length ?? 0, R.items?.length ?? 0);
  const avail = u.bottom - hd.bottom;
  const sz = fitSize(cap(ctx, 64), floor(ctx, "label"), (q) => [L.title, R.title].every((v) => lineCount(t, "display", v, q, iw) <= 2));
  const headH = snapUp(Math.max(...[L.title, R.title].map((v) => lineCount(t, "display", v, sz, iw))) * sz * lead + 40);
  const rowH = (z, i, rp) => snapUp(Math.max(blockH(t, "body", L.items?.[i] ?? "", z, iw, LH.card), blockH(t, "body", R.items?.[i] ?? "", z, iw, LH.card)) + rp);
  const need = (z, rp) => headH + Array.from({ length: rowsN }, (_, i) => rowH(z, i, rp)).reduce((a, b) => a + b, 0);
  let bz = floor(ctx, "card"), rp = 12;
  search: for (const q of [52, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 52) && v >= floor(ctx, "card"))) {
    for (const r of [36, 24, 12]) if (need(q, r) <= avail) { bz = q; rp = r; break search; }
  }
  const hs = Array.from({ length: rowsN }, (_, i) => rowH(bz, i, rp));
  const total = headH + hs.reduce((a, b) => a + b, 0);
  const y0 = u.bottom - total;
  const side = (c, kind, x) => {
    let y = headH;
    const cells = hs.map((h, i) => { const it = c.items?.[i]; const r = `<li style="top:${y}px;height:${h}px">${it ? `<p style="font-size:${px(bz)}">${ctx.inline(it)}</p>` : ""}</li>`; y += h; return r; }).join("");
    return `<div class="gp-half gp-${kind}" style="left:${x}px;top:${y0}px;width:${half}px;height:${total}px"><h3 class="gp-d" style="font-size:${px(sz)};height:${headH}px;padding:20px ${pad}px 0">${disp(ctx, c.title)}</h3><ul style="padding:0 ${pad}px">${cells}</ul></div>`;
  };
  return page(ctx, s, `${hd.html}${side(L, "tint", X0)}${side(R, "ink", X0 + half)}${u.html}`);
}

// ---------------------------------------------------------------- quote

function quote(s, ctx) {
  const t = th(ctx);
  const QX = X0 + 240, w = X1 - QX;
  const u = under(ctx, s, { x: QX, w });
  const who = String(s.who ?? "");
  const cut = who.indexOf(",");
  const name = cut > 0 ? who.slice(0, cut).trim() : who.trim();
  const role = cut > 0 ? who.slice(cut + 1).trim() : "";
  // the attribution box at the foot: "Said by", the name, the role
  const AW = 760, apad = 32, aw = AW - 2 * apad;
  const nz = name ? fitSize(cap(ctx, 60), floor(ctx, "label"), (q) => lineCount(t, "display", name, q, aw) <= 1) : 0;
  const rz = role ? fitSize(cap(ctx, 36), floor(ctx), (q) => lineCount(t, "body", role, q, aw) <= 2) : 0;
  const ah = name ? snapUp(2 * apad + TAG * 1.2 + 14 + nz * LEAD(ctx) + (role ? 8 + blockH(t, "body", role, rz, aw, 1.25) : 0)) : 0;
  const aTop = u.bottom - ah;
  const qTop = 160, qBottom = name ? aTop - 40 : u.bottom;
  const lead = LEAD(ctx);
  const z = fitSize(cap(ctx, 120), floor(ctx), (q) => lineCount(t, "display", s.text, q, w) * q * lead - capOff(ctx) * q <= qBottom - qTop);
  const qy = qTop - capOff(ctx) * z;
  const mark = `<div class="gp-blk gp-ink gp-qm" aria-hidden="true" style="left:${X0}px;top:160px;width:160px;height:160px"><svg width="96" height="80" viewBox="0 0 96 80"><path d="M4 76h36v-36l-18-34h-12l10 34h-16zM56 76h36v-36l-18-34h-12l10 34h-16z"/></svg></div>`;
  const q = `<blockquote class="gp-d gp-q" style="left:${QX}px;top:${px(qy)};width:${w}px;font-size:${px(z)}">${disp(ctx, s.text)}</blockquote>`;
  const attr = name ? `<div class="gp-card gp-box" style="left:${QX}px;top:${aTop}px;width:${AW}px;height:${ah}px;padding:${apad}px"><p class="gp-mono gp-tag" style="font-size:${TAG}px">Said by</p><p class="gp-d gp-name" style="font-size:${px(nz)}">${ctx.esc(name)}</p>${role ? `<p class="gp-who" style="font-size:${px(rz)}">${ctx.esc(role)}</p>` : ""}</div>` : "";
  const sc = name ? scan(ctx, QX + AW + 80, aTop, X1 - QX - AW - 80, ah) : "";
  return page(ctx, s, `${mark}${q}${attr}${sc}${u.html}`);
}

// ---------------------------------------------------------------- image

function image(s, ctx) {
  const t = th(ctx);
  const PW = 1120, CX = X0 + PW + 80, cw = X1 - CX;
  const fn = footnote(ctx, s, { x: CX, w: cw });
  const figN = (ctx.deck.slides ?? []).slice(0, ctx.index).filter((x) => x?.layout === "image").length;
  const k = kicker(ctx, s.kicker ?? `Figure ${figN}`, { x: CX, w: cw });
  const bd = bodyPara(ctx, s, { x: CX, w: cw, bottom: Y1 - fn.h - (fn.h ? 40 : 0) });
  const capRoom = Math.min(520, Y1 - fn.h - bd.h - 280);
  const cz = s.caption ? fitSize(cap(ctx, 64), floor(ctx), (q) => blockH(t, "display", s.caption, q, cw, LEAD(ctx)) <= capRoom) : 0;
  const cl = s.caption ? Math.max(1, lineCount(t, "display", s.caption, cz, cw)) : 0;
  const capTop = 240 - capOff(ctx) * cz;
  const capB = s.caption ? snapUp(capTop + cl * cz * LEAD(ctx) + 40) : 240;
  const caption = s.caption ? `<p class="gp-d gp-cap" style="left:${CX}px;top:${px(capTop)};width:${cw}px;font-size:${px(cz)}">${disp(ctx, s.caption)}</p>` : "";
  const scB = Y1 - fn.h - (fn.h ? 40 : 0) - bd.h;
  const sc = scB - capB >= 160 ? scan(ctx, CX, capB, cw, scB - capB) : "";
  const photo = `<div class="gp-photo" style="left:${X0}px;top:${Y0}px;width:${PW}px;height:${Y1 - Y0}px"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></div>`;
  return page(ctx, s, `${photo}${k.html}${caption}${sc}${bd.html}${fn.html}`);
}

// ---------------------------------------------------------------- team

const HONORIFICS = /^(dr|mr|mrs|ms|mx|prof|sir|dame)\.?$/i;
export function initials(name) {
  const all = plain(name).trim().split(/\s+/).filter(Boolean);
  const ws = all.filter((w) => !HONORIFICS.test(w)).length ? all.filter((w) => !HONORIFICS.test(w)) : all;
  return ((ws[0]?.[0] ?? "") + (ws.length > 1 ? ws[ws.length - 1][0] : "")).toUpperCase();
}

function team(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const hd = top(ctx, s, { max: 104, min: 64, maxH: 240, side: true });
  const u = under(ctx, s, { body: false });
  // one row of up to four; five are three over two and six three over three, each row across the measure
  const counts = n <= 4 ? [n] : [3, n - 3];
  const grids = counts.map((c) => cardGrid(c));
  const rowsN = counts.length;
  const cw = Math.min(...grids.map((gr) => gr.cw));
  const avail = u.bottom - hd.bottom - (rowsN - 1) * G;
  const room = snapDown(avail / rowsN);
  const lead = LEAD(ctx);
  // one row: the face above the name; two rows: the face beside it. The first face size and padding at
  // which every name takes at most two lines and the card holds its text.
  const sideBy = rowsN > 1;
  const faces = sideBy ? [160, 120, 80] : [280, 240, 200, 160, 120];
  let best = null;
  for (const pad of [32, 24]) for (const f of faces) {
    const av = sideBy ? Math.min(f, room - 2 * pad) : Math.min(f, snapDown(cw - 2 * pad));
    const iw = sideBy ? cw - 2 * pad - av - 32 : cw - 2 * pad;
    // names on one line when they can be set at 40 px or more, else on two
    const sizes = [64, 60, 56, 52, 48, 44, 40, 36, 32, 28, 24].filter((v) => v <= cap(ctx, 64) && v >= floor(ctx, "label"));
    const oneLine = sizes.filter((q) => q >= cap(ctx, 40) && items.every((it) => lineCount(t, "display", it.name, q, iw) <= 1));
    for (const q of oneLine.length ? oneLine : sizes) {
      if (!items.every((it) => lineCount(t, "display", it.name, q, iw) <= 2)) continue;
      const rz = fitSize(Math.min(cap(ctx, 40), Math.max(FLOORS.role, Math.round(q * 0.7))), reading(ctx) ? 24 : FLOORS.role, (z) => items.every((it) => lineCount(t, "body", it.role, z, iw) <= 3));
      const textH = Math.max(...items.map((it) => lineCount(t, "display", it.name, q, iw) * q * lead + 10 + blockH(t, "body", it.role, rz, iw, 1.25)));
      const need = 2 * pad + (sideBy ? Math.max(av, textH) : av + 28 + textH);
      const plan = { pad, av, iw, nz: q, rz, need };
      if (need <= room) { best = plan; break; }
      if (!best || need < best.need) best = { ...plan, over: true };
    }
    if (best && !best.over) break;
  }
  const { pad, av, nz, rz } = best;
  const cardH = Math.min(room, snapUp(best.need));
  const total = rowsN * cardH + (rowsN - 1) * G;
  const y0 = u.bottom - total - snapDown(Math.max(0, u.bottom - hd.bottom - total) / 2);
  const html = items.map((it, i) => {
    const r = i < counts[0] ? 0 : 1, c = r ? i - counts[0] : i, gr = grids[r];
    const face = it.photo ? `<span class="gp-face" style="width:${av}px;height:${av}px"><img src="${ctx.img(it.photo)}" alt="${ctx.esc(it.name)}"></span>`
      : `<span class="gp-face gp-ink" style="width:${av}px;height:${av}px"><span class="gp-d" style="font-size:${px(av * 0.42)}">${ctx.esc(initials(it.name))}</span></span>`;
    return `<div class="gp-card gp-box gp-person${sideBy ? " gp-side" : ""}" style="left:${gr.xs[c]}px;top:${y0 + r * (cardH + G)}px;width:${gr.widths[c]}px;height:${cardH}px;padding:${pad}px">${face}<div class="gp-who-t"><h3 class="gp-d" style="font-size:${px(nz)}">${ctx.esc(it.name)}</h3><p class="gp-role" style="font-size:${px(rz)}">${ctx.esc(it.role)}</p></div></div>`;
  }).join("");
  return page(ctx, s, `${hd.html}${html}${u.html}`);
}

// ---------------------------------------------------------------- closing

function closing(s, ctx) {
  const t = th(ctx);
  const SX = 1560, LW = SX - 80 - X0;
  const fn = footnote(ctx, s, { w: LW });
  const contactH = s.contact ? 120 : 0;
  const bd = bodyPara(ctx, s, { w: Math.min(LW, 1200), bottom: Y1 - fn.h - (contactH ? contactH + 40 : 0) });
  const bottom = Y1 - fn.h - (contactH ? contactH + 40 : 0) - bd.h;
  const y0 = 200;
  let tz = 0, sz = 0;
  const subW = Math.min(LW, 1200);
  for (const z of [240, 224, 208, 192, 180, 168, 156, 144, 132, 120, 112, 104, 96, 88, 80, 72, 64, 56]) {
    const zz = cap(ctx, z), n = lineCount(t, "display", s.title, zz, LW);
    if (n > 3) continue;
    const hh = n * zz * LEAD(ctx) - capOff(ctx) * zz;
    if (s.subtitle) {
      sz = fitSize(cap(ctx, 48), floor(ctx), (q) => y0 + hh + 0.1 * zz + 52 + blockH(t, "body", s.subtitle, q, subW, 1.28) <= bottom);
      if (y0 + hh + 0.1 * zz + 52 + blockH(t, "body", s.subtitle, sz, subW, 1.28) > bottom) continue;
    } else if (y0 + hh > bottom) continue;
    tz = zz; break;
  }
  if (!tz) { tz = cap(ctx, 56); sz = floor(ctx); }
  const hd = headline(ctx, s.title, { y: y0, w: LW, z: tz, tag: "h2", cls: "gp-hero" });
  const sub = s.subtitle ? `<p class="gp-lede" style="left:${X0}px;top:${snapUp(hd.bottom + 0.1 * tz + 12)}px;width:${subW}px;font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>` : "";
  let contact = "";
  if (s.contact) {
    const cwid = LW - 64;
    // one line that never breaks: the size steps down to the floor, and a contact wider than the block there fails the build
    const cfit = (q) => measure(t, "body", s.contact, q) <= cwid - 40;
    const cz = fitSize(cap(ctx, 44), floor(ctx), cfit);
    if (!cfit(cz)) throw new DeckError(`slide ${ctx.index}: the contact "${s.contact}" does not fit its block on one line even at ${cz}px; shorten it`);
    contact = `<div class="gp-blk gp-ink gp-contact" style="left:${X0}px;top:${Y1 - fn.h - contactH}px;width:${snapUp(Math.min(LW, measure(t, "body", s.contact, cz) + 120))}px;height:${contactH}px"><p style="font-size:${px(cz)}">${ctx.esc(s.contact)}</p></div>`;
  }
  return page(ctx, s, `${kicker(ctx, s.kicker, { w: LW }).html}${hd.html}${sub}${bd.html}${contact}${fn.html}${scan(ctx, SX, Y0, X1 - SX, Y1 - Y0)}`);
}

// ---------------------------------------------------------------- square-index (signature)

/** Check a square-index slide against its own limits; throws a DeckError naming the slide. */
export function checkIndex(s, ctx) {
  const at = `slide ${ctx.index}: square-index`;
  const err = (m) => { throw new DeckError(`${at}: ${m}`); };
  const d = Array.isArray(s.data) ? s.data : [];
  const max = INDEX.max[reading(ctx) ? 1 : 0];
  if (d.length < INDEX.min || d.length > max) err(`${INDEX.min} to ${max} rows in ${reading(ctx) ? "reading" : "speaker"} density, got ${d.length}`);
  if (words(s.title) > INDEX.title) err(`the headline is at most ${INDEX.title} words, got ${words(s.title)}`);
  d.forEach((p, i) => {
    if (typeof p.value !== "number" || !Number.isFinite(p.value) || p.value < 0) err(`row ${i + 1}: value must be a number of 0 or more`);
    if (p.note !== undefined && (typeof p.note !== "string" || words(p.note) > INDEX.note)) err(`row ${i + 1}: note is at most ${INDEX.note} words`);
  });
  if (s.of !== undefined) {
    if (!Number.isInteger(s.of) || s.of < 2 || s.of > INDEX.cells) err(`of must be a whole number from 2 to ${INDEX.cells}, got ${JSON.stringify(s.of)}`);
    d.forEach((p, i) => { if (p.value > s.of) err(`row ${i + 1}: value ${p.value} is more than of (${s.of})`); });
  }
}

const STEPS = [1, 2, 5];
/**
 * How the values are counted in cells: { cells, per } with `per` units in each cell. With `of`, there
 * are `of` cells of one unit each. Without, whole numbers up to 16 are one unit a cell (at least 10
 * cells); anything else takes the smallest round step (1, 2 or 5 times a power of ten) that puts the
 * largest value in at most 16 cells.
 */
export function cellScale(values, of) {
  if (of) return { cells: of, per: 1 };
  const max = Math.max(...values, 0);
  if (values.every((v) => Number.isInteger(v)) && max <= INDEX.cells) return { cells: Math.max(10, max), per: 1 };
  for (let e = -2; e < 12; e++) for (const k of STEPS) {
    const per = k * 10 ** e;
    const n = Math.ceil(max / per - 1e-9);
    if (n <= INDEX.cells) return { cells: Math.max(10, n), per: +per.toPrecision(6) };
  }
  return { cells: INDEX.cells, per: max / INDEX.cells };
}

function squareIndex(s, ctx) {
  checkIndex(s, ctx);
  const t = th(ctx), data = s.data, n = data.length;
  const { cells, per } = cellScale(data.map((d) => d.value), s.of);
  const lead = LEAD(ctx);
  const numW = 80;
  const valTexts = data.map((d) => fmt(d.value, s.unit ?? ""));
  const vz = cap(ctx, 40);
  const valW = snapUp(Math.max(...valTexts.map((v) => measure(t, "display", v, vz))) + 24);
  const k = kicker(ctx, s.kicker, { w: 1400 });
  const y0h = k.h ? 240 : 200;
  const per1 = per === 1 ? "one" : fmt(per, s.unit ?? "");
  const headTxt = fitMono(ctx, `Each square = ${per1}${s.of ? `, out of ${s.of}` : ""}`, TAG, 1400 - numW - 200);
  const headW = measure(t, "mono", headTxt, TAG) + 40;
  // The index runs beside the scanline column in rows of 160 or 120 px under a headline of at least
  // 56 px. When that does not fit, rows of 80 px take the full width (the column steps aside). The
  // column head takes a grid row of its own, or sits beside the headline's last line.
  // the rows hold their names and notes at the floors (a note is one line in rows of 80 px)
  const rowsFit = (rowH, labW) => {
    const q = floor(ctx, "label"), nzz = floor(ctx, "body");
    return data.every((d) => {
      const ln = lineCount(t, "display", d.label, q, labW);
      return ln <= (rowH > 80 ? 2 : 1) && (rowH > 80 || lineCount(t, "body", d.note ?? "", nzz, labW) <= 1) && ln * q * lead + (d.note ? 2 + blockH(t, "body", d.note, nzz, labW, 1.15) : 0) <= rowH - (rowH > 80 ? 16 : 4);
    });
  };
  const plan = (rowH, beside) => {
    const cellsW = cells * (rowH >= 160 && cells * 2 * G <= 800 ? 2 * G : G);
    if (1400 - numW - cellsW - valW - 40 < 360) return { ok: false, rowH, beside, wide: false, w: 1400, u: under(ctx, s, { w: 1400 }), z: cap(ctx, 56), tw: 1400 };
    const wide = rowH === 80, w = wide ? CW : 1560 - 40 - X0;
    const u = under(ctx, s, { w });
    const room = u.bottom - n * rowH - (beside ? 0 : 40) - y0h; // from the cap top to the rows
    const tw = beside ? w - headW : w;
    const min = cap(ctx, wide ? 48 : 56);
    const fits = (q) => { const ln = lineCount(t, "display", s.title, q, tw); return ln <= 2 && ln * q * lead - capOff(ctx) * q + 0.1 * q + 8 <= room; };
    const z = fitSize(cap(ctx, 104), min, fits);
    const ok = fits(z) && rowsFit(rowH, w - numW - cellsW - valW - 40);
    return { rowH, beside, wide, w, u, z, tw, ok };
  };
  const plans = [];
  for (const r of [240, 200, 160, 120, 80]) for (const b of [false, true]) plans.push(plan(r, b));
  const pick = plans.find((p) => p.ok) ?? plans.at(-1);
  const { rowH, w, u } = pick;
  // few rows of 160 px or more count in big cells: 2 x 2 grid cells each
  const cs = rowH >= 160 && cells * 2 * G <= 800 ? 2 * G : G;
  const cellsW = cells * cs;
  const labW = w - numW - cellsW - valW - 40;
  const cellsX = X0 + numW + labW + 40;
  const hd = headline(ctx, s.title, { y: y0h, w: pick.tw, z: pick.z });
  const yRows = u.bottom - rowH * n;
  // the row title in the display face, the note under it; both fit the row
  let lz = floor(ctx, "label"), nz = floor(ctx, "body");
  for (const q of [64, 60, 56, 52, 48, 44, 40, 36, 32].filter((v) => v <= cap(ctx, 64) && v >= floor(ctx, "label"))) {
    const nzz = Math.max(floor(ctx, "body"), Math.min(cap(ctx, 36), Math.round(q * 0.66)));
    const fits = data.every((d) => {
      const ln = lineCount(t, "display", d.label, q, labW);
      return ln <= (rowH > 80 ? 2 : 1) && (rowH > 80 || lineCount(t, "body", d.note ?? "", nzz, labW) <= 1) && ln * q * lead + (d.note ? 2 + blockH(t, "body", d.note, nzz, labW, 1.15) : 0) <= rowH - (rowH > 80 ? 16 : 4);
    });
    if (fits) { lz = q; nz = nzz; break; }
  }
  const colHead = `<p class="gp-mono gp-tag gp-abs gp-right" style="right:${W - X0 - w}px;top:${yRows - 40 + 6}px;font-size:${TAG}px">${ctx.esc(headTxt)}</p>`;
  const rows = data.map((d, i) => {
    const y = yRows + i * rowH;
    const cy = y + snapDown((rowH - cs) / 2);
    const hi = d.highlight ? " gp-hirow" : "";
    return `<div class="gp-irow${hi}" style="top:${y}px;height:${rowH}px;width:${w}px"><span class="gp-mono gp-rn" style="font-size:${TAG}px">${pad2(i + 1)}</span><div class="gp-ilab" style="width:${labW}px"><p class="gp-d" style="font-size:${px(lz)}">${ctx.esc(d.label)}</p>${d.note ? `<p class="gp-inote" style="font-size:${px(nz)}">${ctx.inline(d.note)}</p>` : ""}</div></div>`
      + cellRow(ctx, { x: cellsX, y: cy, n: cells, on: d.value / per, size: cs })
      + `<p class="gp-d gp-ival" style="left:${cellsX + cellsW + 24}px;top:${px(cy + cs / 2 - vz * lead / 2)};font-size:${px(vz)}">${ctx.esc(valTexts[i])}</p>`;
  }).join("");
  const frame = `<div class="gp-index" style="left:${X0}px;top:${yRows}px;width:${w}px;height:${rowH * n}px"></div>`;
  const orn = pick.wide ? "" : scan(ctx, 1560, Y0, X1 - 1560, Y1 - Y0);
  return page(ctx, s, `${k.html}${hd.html}${colHead}${frame}${rows}${u.html}${orn}`);
}

export const layouts = {
  title, agenda, section, statement, bullets, columns, bignumber, stats,
  bars, line, timeline, process: processL, comparison, quote, image, team, closing,
  "square-index": squareIndex,
};
