// The layouts of campaign-placard-deck: all 17 common layouts plus the signature placard.
//
// A campaign placard: one loud flat field colour and cream paper, huge capitals in the widest, heaviest
// Archivo, a lower-case brush aside as the human voice (the slide's kicker), DM Mono for labels, 6 px
// rules, and one hard, flat offset under hero type (a screen-print misregistration). Field slides (cover,
// sections' panel, big numbers, pictures, the closing) alternate with paper slides; the signature placard
// stacks a few huge words beside practical notes over a ribbon carrying the campaign line.
//
// Fill: each layout knows its geometry, estimates how text wraps at a candidate size (fit.mjs, with the
// bundled faces' advance widths or a brand face's measured ones) and takes the largest size on a ladder
// that fits. Floors are the family's speaker floors (32 px single-column text and content labels, 26 px
// card bodies, 24 px team roles), 24 px in reading density.
//
// Panels, steps, tiles and pills are painted (or bordered on all sides), so they are plates: text that
// runs out of one fails the checks in any palette. The offset is an aria-hidden copy of the headline
// marked as lettered art under the text, so the contrast check measures the headline against it.
import { DeckError, initials as deckInitials } from "./deck/build.mjs";
import { fmt } from "./deck/charts.mjs";
import { wordCount } from "./deck/schema.mjs";
import { tones } from "./tones.mjs";
import { measure, lineCount, widestLine, linesOf, blockH, fitSize, plain, leadFor, capOff, offsetPx, lineWidth, drawWidth } from "./fit.mjs";

export const FLOORS = { body: 32, card: 26, label: 32, role: 24 };
/** placard's own limits: the stacked words, the practical points, the ribbon line. */
export const PLACARD = { words: 6, points: 2, pointWords: [16, 24], ribbonWords: 8, ribbonChars: 48 };

export const W = 1920, H = 1080;
const X0 = 96, X1 = 1824, CW = X1 - X0;
const Y0 = 96, Y1 = 976; // content top and bottom (the foot sits under Y1)
const MONO = 24, FOOTZ = 22, FN = 24;
const px = (n) => `${Math.round(n)}px`;
const reading = (ctx) => ctx.theme.density === "reading";
const floor = (ctx, kind = "body") => (reading(ctx) ? 24 : FLOORS[kind]);
const cap = (ctx, v) => Math.round(reading(ctx) ? v * 0.8 : v);
const T = (ctx) => tones(ctx.theme);
const th = (ctx) => ctx.theme;
const pad2 = (n) => String(n).padStart(2, "0");
const LH = { body: 1.3, card: 1.28, bold: 1.2, brush: 1.04 };

// ---------------------------------------------------------------- type helpers

/** The colour class of display type at `z` px on a ground: under 36 px it takes the 4.5:1 ink of that ground. */
const dcls = (on, z) => (z < 36 ? (on === "field" ? "cp-o" : "cp-i") : on === "field" ? "cp-f" : on === "ink" ? "cp-i" : "cp-p");

/** Display text fitted to w x h in at most maxLines: { z, lead, n }. */
function fitDisplay(ctx, text, { w, h, max, min, maxLines = 3, press = false }) {
  const t = th(ctx);
  let last = null;
  for (const z of ladderOf(max, min)) {
    const lead = leadFor(t, "display", text, { offset: press, size: z });
    const n = lineCount(t, "display", text, z, w);
    last = { z, lead, n: Math.max(1, Math.min(n, 99)) };
    if (n <= maxLines && n * z * lead <= h) return last;
  }
  return last;
}
function ladderOf(max, min) {
  const out = [];
  for (let v = Math.round(max); v > min; v -= v > 160 ? 8 : v > 90 ? 4 : 2) out.push(v);
  out.push(Math.round(min));
  return out;
}

/**
 * Display text at x, y (the box top), w wide. on: "paper" (head ink), "field" (type ink) or "ink".
 * press: the one hard offset under it (when the palette has an offset ink for that ground).
 */
function display(ctx, text, { x, y, w, z, lead, on = "paper", press = false, tag = "h2", bal = true, extra = "", lines = 0, fitLines }) {
  const t = T(ctx);
  const c = on === "field" ? "cp-f" : on === "ink" ? "cp-i" : "cp-p";
  // the element is as wide as the estimate wrapped, so it prints the lines the layout planned for
  const n = fitLines ?? Math.max(1, lineCount(th(ctx), "display", text, z, w));
  const ml = ` data-fit-lines="${n}"` + (Math.max(lines, n) > 3 ? ` data-max-lines="${Math.max(lines, n)}"` : "");
  w = drawWidth(th(ctx), "display", w);
  const off = press ? (on === "field" ? t.off && "var(--cp-off)" : on === "paper" ? t.paperOff && "var(--cp-paper-off)" : null) : null;
  const st = `font-size:${px(z)};line-height:${lead}`;
  const inner = ctx.inline(text);
  const b = bal ? " cp-bal" : "";
  if (!off) return `<${tag} class="cp-d ${c} cp-abs${b}"${ml} style="left:${px(x)};top:${px(y)};width:${w}px;${st}${extra}">${inner}</${tag}>`;
  const o = offsetPx(z);
  return `<div class="cp-hero" style="left:${px(x)};top:${px(y)};width:${w}px;--cp-o:${o}px;--cp-oc:${off}"><div class="cp-d ${c} cp-copy${b}" aria-hidden="true" data-lint="art" data-under data-name="offset" data-art-group="offset" style="${st};text-shadow:${o}px ${o}px 0 ${off}">${inner}</div><${tag} class="cp-d ${c}${b}"${ml} style="${st}${extra}">${inner}</${tag}></div>`;
}

/** A brush aside fitted to w (at most maxLines lines, at most h tall): { z, lines, w, h } or null when it does not fit at min. */
function fitBrush(ctx, text, { w, h = 1e9, max = 104, min = 56, maxLines = 2 }) {
  const t = th(ctx);
  if (!plain(text).trim()) return null;
  for (const z of ladderOf(cap(ctx, max), cap(ctx, min))) {
    const n = lineCount(t, "brush", text, z, w);
    if (n <= maxLines && n * z * LH.brush <= h) return { z, lines: n, w: Math.min(w, Math.ceil(widestLine(t, "brush", text, z, w) * 1.04 + 12)), h: n * z * LH.brush };
  }
  return null;
}
/** How far the right end of a brush aside `fb` rises when tilted by `rot` degrees about its left middle. */
const rise = (fb, rot) => (fb ? fb.w * Math.sin((Math.abs(rot) * Math.PI) / 180) : 0);
/** The brush aside at x, y (box top-left), rotated a few degrees about its left middle. */
function brush(ctx, text, fb, { x, y, on = "paper", rot = -4 }) {
  return `<p class="cp-brush ${on === "field" ? "cp-f" : "cp-p"} cp-abs" style="left:${px(x)};top:${px(y)};width:${px(fb.w)};font-size:${px(fb.z)};line-height:${LH.brush};transform:rotate(${rot}deg)">${ctx.esc(plain(text))}</p>`;
}

/** Mono text at the largest size from `z` down to `min` that fits `w` on one line, else null. */
function monoFit(ctx, text, z, w, min = 20) {
  const t = plain(text).trim();
  if (!t) return null;
  for (let q = z; q >= min; q -= 1) if (measure(th(ctx), "mono", t, q) <= w) return q;
  return null;
}
function mono(ctx, text, { x, y, z = MONO, cls = "", style = "", on = "" }) {
  const c = on === "field" ? ";color:var(--cp-on-field)" : "";
  return `<p class="cp-m cp-abs${cls ? " " + cls : ""}" style="left:${px(x)};top:${px(y)};font-size:${px(z)}${c}${style}">${ctx.esc(plain(text))}</p>`;
}

/** Sections of the deck: their indexes and the one this slide falls in. */
function sectionInfo(ctx) {
  const idx = [];
  (ctx.deck.slides ?? []).forEach((s, i) => { if (s?.layout === "section") idx.push(i + 1); });
  const k = idx.filter((i) => i <= ctx.index).length;
  return { n: idx.length, k, sec: k ? ctx.deck.slides[idx[k - 1] - 1] : null };
}

/**
 * The foot: the deck's footer (else its title) at the left, the page at the right, in mono, marked as
 * footnote. left/right: which ground each end sits on ("paper" or "field").
 */
function foot(ctx, { left = "paper", right = "paper", maxLeft = CW - 200 } = {}) {
  const d = ctx.deck;
  const label = plain(d.footer || d.title || "");
  const z = monoFit(ctx, label, FOOTZ, maxLeft, 18);
  const col = (g) => (g === "field" ? "color:var(--cp-on-field)" : "color:var(--cp-soft)");
  const L = z ? `<p class="cp-m cp-abs" data-role="footnote" style="left:${X0}px;top:1012px;font-size:${z}px;${col(left)}">${ctx.esc(label)}</p>` : "";
  const R = `<p class="cp-m cp-abs" data-role="footnote" style="right:${W - X1}px;top:1012px;font-size:${FOOTZ}px;${col(right)}">${pad2(ctx.index)}</p>`;
  return L + R;
}

/** The footnote, on the lines above `bottom`: { html, h }. */
function footnote(ctx, s, { x = X0, w = CW, bottom = Y1, on = "paper" } = {}) {
  if (!s.footnote) return { html: "", h: 0 };
  const n = Math.max(1, lineCount(th(ctx), "body", s.footnote, FN, w));
  const h = n * FN * 1.3;
  const c = on === "field" ? "color:var(--cp-on-field)" : "color:var(--cp-soft)";
  return { html: `<p class="cp-note cp-b" data-role="footnote" style="left:${px(x)};width:${px(w)};top:${px(bottom - h)};font-size:${FN}px;${c}">${ctx.esc(s.footnote)}</p>`, h: h + 20 };
}

/** The reading-density paragraph above `bottom`: { html, h }. */
function bodyPara(ctx, s, { x = X0, w = Math.min(CW, 1200), bottom }) {
  if (!reading(ctx) || !s.body) return { html: "", h: 0 };
  const z = 26;
  const hh = blockH(th(ctx), "body", s.body, z, w, LH.body);
  return { html: `<p class="cp-b cp-abs" style="left:${px(x)};width:${px(w)};top:${px(bottom - hh)};font-size:${z}px">${ctx.inline(s.body)}</p>`, h: hh + 28 };
}

/** The room under the content: footnote and reading paragraph. Returns { html, bottom }. */
function under(ctx, s, { x = X0, w = CW, bw, body = true, on = "paper", bottom = Y1 } = {}) {
  const fn = footnote(ctx, s, { x, w, bottom, on });
  const b0 = bottom - fn.h;
  const bd = body ? bodyPara(ctx, s, { x, w: bw ?? Math.min(w, 1200), bottom: b0 }) : { html: "", h: 0 };
  return { html: fn.html + bd.html, bottom: b0 - bd.h };
}

/** The headline at the top of a paper slide: { html, bottom, z }. */
function top(ctx, s, { title = s.title, x = X0, w = CW, y = Y0, max = 112, min = 56, maxH = 250, maxLines = 2, on = "paper" } = {}) {
  if (!title) return { html: "", bottom: y, z: 0 };
  const f = fitDisplay(ctx, title, { w, h: maxH, max: cap(ctx, max), min: cap(ctx, min), maxLines });
  const html = display(ctx, title, { x, y: y - capOff(th(ctx), f.lead).cap * f.z + 4, w, z: f.z, lead: f.lead, on });
  return { html, bottom: y + f.n * f.z * f.lead - capOff(th(ctx), f.lead).cap * f.z, z: f.z };
}

/** The reading paragraph beside a headline (card, list and table slides): returns the extra room it takes. */
function sidePara(ctx, s, { x = X1 - 760, w = 760, y = Y0 }) {
  if (!reading(ctx) || !s.body) return { html: "", w: 0, bottom: 0 };
  const z = 24, hh = blockH(th(ctx), "body", s.body, z, w, LH.body);
  return { html: `<p class="cp-b cp-abs" style="left:${px(x)};width:${px(w)};top:${px(y)};font-size:${z}px">${ctx.inline(s.body)}</p>`, w: w + 64, bottom: y + hh };
}

const ground = (kind, inner) => `<div class="cp-g cp-g-${kind}">${inner}</div>`;
const frame = () => `<div class="cp-frame" aria-hidden="true"></div>`;

/** A five-point star, drawn (the fonts have no star). */
function star(size, fill, extra = "") {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? size * 0.2 : size * 0.5, a = -Math.PI / 2 + (i * Math.PI) / 5;
    pts.push(`${(size / 2 + r * Math.cos(a)).toFixed(1)},${(size / 2 + 0.04 * size + r * Math.sin(a)).toFixed(1)}`);
  }
  return `<svg class="cp-star" aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"${extra}><polygon points="${pts.join(" ")}" fill="${fill}"/></svg>`;
}

/** A number split for setting: a currency sign before and a unit after are set smaller. */
export function splitNumber(v) {
  const s = String(v ?? "");
  const m = /^([$£€¥₹#~≈+−-]?)(.*?)([%×x¢]|[kKMB]|bn|pts|pp)?$/u.exec(s);
  if (!m || !/\d/.test(m[2])) return { pre: "", core: s, post: "" };
  return { pre: m[1], core: m[2], post: m[3] ?? "" };
}

/** The largest display size at which `v` fits `w` on one line, from max down to min. */
function fitNum(ctx, v, w, max, min = 40) {
  let z = max;
  while (z > min && lineWidth(th(ctx), "display", String(v), z) > w * 0.97) z -= 4;
  return Math.max(min, z);
}

// ---------------------------------------------------------------- title (the cover)

function title(s, ctx) {
  const t = th(ctx);
  const d = ctx.deck;
  // the top bar: the footer in a pill at the left; the deck title at the right when it is not the cover's
  let bar = "";
  const fz = d.footer ? monoFit(ctx, d.footer, MONO, 900, 20) : null;
  if (fz) bar += `<p class="cp-m cp-pill cp-abs" style="left:${X0}px;top:88px;font-size:${fz}px">${ctx.esc(plain(d.footer))}</p>`;
  const norm = (v) => plain(v).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const same = !norm(d.title) || norm(d.title).includes(norm(s.title)) || norm(s.title).includes(norm(d.title));
  const usedL = fz ? measure(t, "mono", d.footer, fz) + 56 + 64 : 0;
  const rz = !same && d.title ? monoFit(ctx, d.title, MONO, CW - usedL, 24) : null;
  if (rz) bar += `<p class="cp-m cp-abs" style="right:${W - X1}px;top:${88 + 10}px;font-size:${rz}px">${ctx.esc(plain(d.title))}</p>`;
  // the base: a rule and the subtitle
  const subW = 1240;
  let sz = 0, subH = 0, base = "";
  const bd = bodyPara(ctx, s, { x: X0, w: 1240, bottom: 960 });
  const fn = footnote(ctx, s, { x: X0, w: 1240, bottom: 960 - bd.h, on: "field" });
  const baseBottom = 960 - bd.h - fn.h;
  if (s.subtitle) {
    sz = fitSize(cap(ctx, 44), floor(ctx), (q) => lineCount(t, "body", s.subtitle, q, subW) <= 3);
    subH = blockH(t, "body", s.subtitle, sz, subW, LH.body);
  }
  const ruleY = s.subtitle ? baseBottom - subH - 30 : baseBottom;
  if (s.subtitle) base = `<div class="cp-rule" style="left:${X0}px;top:${px(ruleY)};width:${CW}px"></div><p class="cp-b cp-abs" style="left:${X0}px;top:${px(ruleY + 30)};width:${subW}px;font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>`;
  const areaTop = 176, areaBot = ruleY - 36;
  const hero = heroBlock(ctx, s.title, s.kicker, { top: areaTop, bottom: areaBot, max: 240, maxLines: 4 }).html;
  return ground("field", `${frame()}${bar}${hero}${base}${fn.html}${bd.html}`);
}

/**
 * A hero headline on the field with its offset, and the kicker as a brush aside: beside the last line
 * when it is short enough, else under the headline at the right. The block is centred in top..bottom.
 */
function heroBlock(ctx, text, kicker, { top: y0, bottom: y1, max, maxLines = 3, on = "field", x = X0, w = CW - 12 }) {
  const t = th(ctx);
  const room = y1 - y0;
  const SIN = Math.sin((5 * Math.PI) / 180);
  let plan = null;
  for (const z of ladderOf(cap(ctx, max), cap(ctx, 64))) {
    const lead = leadFor(t, "display", text, { offset: true, size: z });
    const n = lineCount(t, "display", text, z, w);
    if (n > maxLines) continue;
    const hh = n * z * lead;
    if (hh > room) continue;
    if (!kicker) { plan = { z, lead, n, hh, total: hh }; break; }
    // beside the last line: clear of the line above (its ink and the rise of the tilted right end)
    const lines = linesOf(t, "display", text, z, w);
    const lastW = lineWidth(t, "display", lines[lines.length - 1] ?? "", z);
    const co = capOff(t, lead);
    const lastBaseRel = (n - 1) * z * lead + co.base * z;
    const b = fitBrush(ctx, kicker, { w: w - lastW - 112, h: Math.min(1.3 * z * lead, room), max: 110, min: 60 });
    if (b) {
      const topRel = n > 1 ? lastBaseRel - z * lead + 0.14 * z + 12 + b.w * SIN : co.cap * z;
      const total = Math.max(hh, topRel + b.h + 8);
      if (total <= room && topRel + b.h >= lastBaseRel - 0.3 * z) { plan = { z, lead, n, hh, total, beside: b, topRel }; break; }
    }
    const below = fitBrush(ctx, kicker, { w: Math.min(w, 1100), max: 100, min: 56, maxLines: 2 });
    if (below && hh + 24 + below.w * SIN + below.h <= room) { plan = { z, lead, n, hh, total: hh + 24 + below.w * SIN + below.h, below }; break; }
  }
  if (!plan) {
    // nothing fits with the aside at its sizes: the headline steps down until it fits with the aside at its floor
    const below = kicker ? fitBrush(ctx, kicker, { w: Math.min(w, 1300), max: 56, min: 48, maxLines: 2 }) : null;
    const bh = below ? 24 + below.w * SIN + below.h : 0;
    let z = cap(ctx, 64), lead, n;
    for (z of ladderOf(cap(ctx, max), cap(ctx, 48))) {
      lead = leadFor(t, "display", text, { offset: true, size: z });
      n = Math.max(1, lineCount(t, "display", text, z, w));
      if (n <= maxLines + 1 && n * z * lead + bh <= room) break;
    }
    plan = { z, lead, n, hh: n * z * lead, total: n * z * lead + bh, below };
  }
  const { z, lead, n, hh, total } = plan;
  const y = y0 + Math.max(0, (room - total) / 2);
  let html = display(ctx, text, { x, y, w, z, lead, on, press: true, tag: "h1", bal: !plan.beside, lines: n });
  if (plan.beside) {
    const b = plan.beside;
    html += brush(ctx, kicker, b, { x: X1 - b.w - 8, y: y + plan.topRel, on, rot: -5 });
  } else if (plan.below) {
    const b = plan.below;
    html += brush(ctx, kicker, b, { x: X1 - b.w - 8, y: y + hh + 24 + b.w * SIN, on, rot: -4 });
  }
  return { html, y, total };
}

// ---------------------------------------------------------------- agenda

function agenda(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const PW = 720, x = PW + 80, w = X1 - x;
  // the panel: a mono label at the top, the count of items set huge and standing low in the panel
  const num = pad2(n);
  const nz = fitNum(ctx, num, PW - 2 * X0 - 16, cap(ctx, 420), 120);
  const nlead = leadFor(t, "display", num, { offset: true, size: nz });
  const panel = `<div class="cp-pf" style="left:0;top:0;width:${PW}px;height:${H}px"></div>`
    + mono(ctx, "On the agenda", { x: X0, y: Y0, z: 28, on: "field" })
    + display(ctx, num, { x: X0, y: Math.round(H * 0.58 - nz * nlead / 2), w: PW - 2 * X0, z: nz, lead: nlead, on: "field", press: true, tag: "p", bal: false });
  const u = under(ctx, s, { x, w });
  const avail = u.bottom - Y0;
  const rowH = Math.min(220, Math.floor(avail / n));
  const numW = 120, tw = w - numW - 12;
  const z = fitSize(cap(ctx, 64), floor(ctx, "label"), (q) => items.every((it) => { const k = lineCount(t, "bold", it, q, tw); return k <= 2 && k * q * LH.bold <= rowH - 28; }));
  const dz = Math.min(cap(ctx, 80), Math.round(rowH * 0.5));
  const y0 = Y0 + Math.max(0, (avail - rowH * n) / 2);
  const rows = items.map((it, i) => `<li class="cp-row${i === n - 1 ? " cp-last" : ""}" style="left:${x}px;top:${px(y0 + i * rowH)};width:${w}px;height:${px(rowH + (i === n - 1 ? 6 : 0))}"><span class="cp-d cp-p cp-num" style="font-size:${px(dz)};width:${numW}px">${i + 1}</span><p class="cp-bold" style="font-size:${px(z)};width:${tw}px">${ctx.inline(it)}</p></li>`).join("");
  return ground("paper", `${panel}<ol>${rows}</ol>${u.html}${foot(ctx, { left: "field" })}`);
}

// ---------------------------------------------------------------- section

function section(s, ctx) {
  const t = th(ctx);
  const { k } = sectionInfo(ctx);
  const num = String(s.number ?? pad2(k || ctx.index));
  const PW = 760, x = PW + 96, w = X1 - x;
  const nz = fitNum(ctx, num, PW - 2 * X0 - 16, cap(ctx, 460), 120);
  const nlead = leadFor(t, "display", num, { offset: true, size: nz });
  const panel = `<div class="cp-pf" style="left:0;top:0;width:${PW}px;height:${H}px"></div>`
    + mono(ctx, "Part", { x: X0, y: Y0, z: 28, on: "field" })
    + display(ctx, num, { x: X0, y: Y1 - nz * nlead - 24, w: PW - 2 * X0, z: nz, lead: nlead, on: "field", press: true, tag: "p", bal: false });
  const u = under(ctx, s, { x, w, bw: w });
  // the kicker is a brush aside on the panel, in the band between "Part" and the numeral; when it will
  // not fit there it goes under the title on paper
  const numTop = Y1 - nz * nlead - 24;
  const bandTop = Y0 + 80, bandBot = numTop - 40, pw = PW - 2 * X0;
  const kp = s.kicker ? fitBrush(ctx, s.kicker, { w: pw, h: Math.max(0, bandBot - bandTop - pw * Math.sin(Math.PI / 30)), max: 120, min: 56, maxLines: 3 }) : null;
  let panelBrush = "";
  if (kp) panelBrush = brush(ctx, s.kicker, kp, { x: X0, y: bandTop + (bandBot - bandTop - kp.h + rise(kp, 6)) / 2, on: "field", rot: -6 });
  const kb = s.kicker && !kp ? fitBrush(ctx, s.kicker, { w, max: 96, min: reading(ctx) && s.body ? 48 : 56, maxLines: 2 }) : null;
  const kh = kb ? kb.h + 32 + rise(kb, 3) : 0;
  const room = u.bottom - Y0 - kh;
  const f = fitDisplay(ctx, s.title, { w, h: room, max: cap(ctx, 176), min: 36, maxLines: 5 });
  const hh = f.n * f.z * f.lead;
  const y = Y0 + Math.max(0, (u.bottom - Y0 - hh - kh) / 2);
  let html = display(ctx, s.title, { x, y, w, z: f.z, lead: f.lead, on: "paper", lines: f.n });
  if (kb) html += brush(ctx, s.kicker, kb, { x, y: y + hh + 32 + rise(kb, 3), on: "paper", rot: -3 });
  return ground("paper", `${panel}${panelBrush}${html}${u.html}${foot(ctx, { left: "field" })}`);
}

// ---------------------------------------------------------------- statement

function statement(s, ctx) {
  const t = th(ctx);
  const { sec } = sectionInfo(ctx);
  const BAR = 140;
  let bar = `<div class="cp-pi" style="left:0;top:0;width:${W}px;height:${BAR}px"></div>`;
  // the bar names where the slide sits: the section, else the deck title when the foot does not already say it
  const foot0 = plain(ctx.deck.footer || ctx.deck.title || "").trim().toLowerCase();
  const left = sec ? plain(sec.title) : plain(ctx.deck.title || "").trim().toLowerCase() !== foot0 ? plain(ctx.deck.title || "") : "";
  const right = "";
  const rz = right ? monoFit(ctx, right, MONO, 760, 22) : null;
  const lz = monoFit(ctx, left, MONO, CW - (rz ? measure(t, "mono", right, rz) + 80 : 0), 22);
  if (lz) bar += `<p class="cp-m cp-abs" data-role="footnote" style="left:${X0}px;top:${px((BAR - lz * 1.2) / 2)};font-size:${lz}px;color:var(--cp-paper)">${ctx.esc(left)}</p>`;
  if (rz) bar += `<p class="cp-m cp-abs" data-role="footnote" style="right:${W - X1}px;top:${px((BAR - rz * 1.2) / 2)};font-size:${rz}px;color:var(--cp-paper)">${ctx.esc(right)}</p>`;
  const u = under(ctx, s);
  const kb = s.kicker ? fitBrush(ctx, s.kicker, { w: 1200, max: 96, min: 56, maxLines: 2 }) : null;
  const y0 = BAR + 72;
  const kh = kb ? kb.h + 32 + rise(kb, 3) : 0;
  const room = u.bottom - y0 - kh;
  const f = fitDisplay(ctx, s.text, { w: CW, h: room, max: cap(ctx, 150), min: floor(ctx), maxLines: 8 });
  const hh = f.n * f.z * f.lead;
  const y = y0 + Math.max(0, (room - hh) / 2);
  let html = display(ctx, s.text, { x: X0, y, w: CW, z: f.z, lead: f.lead, on: "paper", tag: "p", extra: "" }).replace('class="cp-d', 'class="cp-say cp-d');
  if (kb) html += brush(ctx, s.kicker, kb, { x: X0, y: y + hh + 32 + rise(kb, 3), on: "paper", rot: -3 });
  return ground("paper", `${bar}${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- bullets

function bullets(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - sp.w, max: 112, min: 56, maxH: sp.w ? 330 : 250, maxLines: sp.w ? 3 : 2 });
  const u = under(ctx, s, { body: false });
  const y0 = Math.max(hd.bottom, sp.bottom) + 44;
  const avail = u.bottom - y0;
  const SW = 96, tw = CW - SW;
  const need = (z, pad) => items.reduce((a, it) => a + blockH(t, "body", it, z, tw, LH.body) + 2 * pad + 6, 0) + 6;
  let z = floor(ctx), pad = 10;
  search: for (const q of [56, 52, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 56) && v >= floor(ctx))) {
    for (const p of [28, 20, 14, 10]) if (need(q, p) <= avail) { z = q; pad = p; break search; }
  }
  const hs = items.map((it) => blockH(t, "body", it, z, tw, LH.body) + 2 * pad + 6);
  const spare = Math.max(0, avail - hs.reduce((a, b) => a + b, 0) - 6);
  const extra = Math.min(spare / n, 60);
  let y = y0;
  const ss = Math.round(Math.min(48, z * 1.05));
  const rows = items.map((it, i) => {
    const h = hs[i] + extra;
    const r = `<li class="cp-row${i === n - 1 ? " cp-last" : ""}"${ctx.step(i + 1)} style="left:${X0}px;top:${px(y)};width:${CW}px;height:${px(h + (i === n - 1 ? 6 : 0))};align-items:center">${star(ss, "var(--cp-field)", ` style="margin-right:${SW - ss}px" data-ornament data-ornament-name="star"`)}<p class="cp-b" style="font-size:${px(z)};width:${tw}px">${ctx.inline(it)}</p></li>`;
    y += h;
    return r;
  }).join("");
  return ground("paper", `${hd.html}${sp.html}<ul>${rows}</ul>${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- columns (the platform planks)

function columns(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - sp.w, max: 112, min: 56, maxH: sp.w ? 330 : 230, maxLines: sp.w ? 3 : 2 });
  const u = under(ctx, s, { body: false });
  const y0 = Math.max(hd.bottom, sp.bottom) + 48;
  const avail = u.bottom - y0 - 12;
  const pw = (CW - (n - 1) * 6) / n;
  const pad = n === 1 ? 0 : 34;
  const iw = (i) => pw - (i === 0 ? 0 : pad) - (i === n - 1 ? 0 : pad);
  const iwMin = Math.min(...items.map((_, i) => iw(i)));
  const nzMax = n <= 2 ? 280 : n === 3 ? 260 : 240;
  // the numeral, the title and the body of the tallest plank fit the room: the largest body first
  let plan = null;
  for (const bz of [52, 50, 48, 46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 52) && v >= floor(ctx, "card"))) {
    const tz = fitSize(Math.min(cap(ctx, 56), Math.max(floor(ctx, "label"), Math.round(bz * 1.2))), floor(ctx, "label"), (q) => items.every((it) => lineCount(t, "sub", it.title, q, iwMin) <= 3));
    const tl = leadFor(t, "sub", items.map((it) => it.title).join(" "), { size: tz });
    const hOf = (nz) => Math.max(...items.map((it) => nz * 0.86 + 28 + lineCount(t, "sub", it.title, tz, iwMin) * tz * tl + 20 + blockH(t, "body", it.body, bz, iwMin, LH.card)));
    let nz = cap(ctx, nzMax);
    while (nz > 96 && hOf(nz) > avail) nz -= 8;
    if (hOf(nz) <= avail && items.every((it) => lineCount(t, "sub", it.title, tz, iwMin) <= 4)) { plan = { bz, tz, tl, nz, h: hOf(nz) }; break; }
  }
  if (!plan) { const bz = floor(ctx, "card"), tz = floor(ctx, "label"); plan = { bz, tz, tl: leadFor(t, "display", "A", { size: tz }), nz: 96, h: avail }; }
  const { bz, tz, tl, nz } = plan;
  const h = Math.min(avail, plan.h + 40);
  const y = y0 + Math.max(0, (avail - h) / 2);
  let x = X0;
  const html = items.map((it, i) => {
    const l = i === 0 ? 0 : pad, r = i === n - 1 ? 0 : pad;
    const p = `<div class="cp-plank"${ctx.step(i + 1)} style="left:${px(x)};top:${px(y + 6)};width:${px(pw)};height:${px(h - 6)};padding:24px ${r}px 0 ${l}px"><p class="cp-d cp-p cp-n" style="font-size:${px(nz)}">${i + 1}</p><h3 class="cp-d cp-sub cp-i" data-max-lines="4" style="font-size:${px(tz)};line-height:${tl};margin-top:28px">${ctx.inline(it.title)}</h3><p class="cp-b" style="font-size:${px(bz)};line-height:${LH.card};margin-top:20px">${ctx.inline(it.body)}</p></div>`
      + (i < n - 1 ? `<div class="cp-vrule" style="left:${px(x + pw)};top:${px(y + 6)};height:${px(h - 6)}"></div>` : "");
    x += pw + 6;
    return p;
  }).join("");
  const rules = `<div class="cp-rule" style="left:${X0}px;top:${px(y)};width:${CW}px"></div><div class="cp-rule" style="left:${X0}px;top:${px(y + h)};width:${CW}px"></div>`;
  return ground("paper", `${hd.html}${sp.html}${rules}${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- process (steps on the field)

function processL(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - sp.w, max: 112, min: 56, maxH: sp.w ? 330 : 230, maxLines: sp.w ? 3 : 2 });
  const u = under(ctx, s, { body: false });
  const y0 = Math.max(hd.bottom, sp.bottom) + 48;
  const avail = u.bottom - y0;
  const G = n === 1 ? 0 : 56;
  const cw = (CW - (n - 1) * G) / n;
  let plan = null;
  for (const pad of [36, 28]) {
    const iw = cw - 2 * pad;
    for (const bz of [46, 44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 46) && v >= floor(ctx, "card"))) {
      const tz = fitSize(Math.min(cap(ctx, 52), Math.max(floor(ctx, "label"), Math.round(bz * 1.15))), floor(ctx, "label"), (q) => items.every((it) => lineCount(t, "sub", it.title, q, iw) <= 3));
      const tl = leadFor(t, "sub", items.map((it) => it.title).join(" "), { size: tz });
      const nz = Math.min(cap(ctx, 120), Math.round(iw * 0.5));
      const hOf = (it) => 2 * pad + nz * 0.86 + 24 + lineCount(t, "sub", it.title, tz, iw) * tz * tl + 18 + blockH(t, "body", it.body, bz, iw, LH.card);
      const hmax = Math.max(...items.map(hOf));
      if (hmax <= avail && items.every((it) => lineCount(t, "sub", it.title, tz, iw) <= 4)) { plan = { pad, bz, tz, tl, nz, h: hmax }; break; }
    }
    if (plan) break;
  }
  if (!plan) { const pad = 24; plan = { pad, bz: floor(ctx, "card"), tz: floor(ctx, "label"), tl: 1, nz: 72, h: avail }; }
  const { pad, bz, tz, tl, nz } = plan;
  const h = Math.min(avail, plan.h + 8);
  const y = y0 + Math.max(0, (avail - h) / 2);
  const html = items.map((it, i) => {
    const x = X0 + i * (cw + G);
    const arrow = i < n - 1 ? `<svg class="cp-abs" aria-hidden="true" style="left:${px(x + cw + 14)};top:${px(y + h / 2 - 24)}" width="36" height="48" viewBox="0 0 36 48"><path d="M0 0L36 24L0 48z" fill="var(--cp-text)"/></svg>` : "";
    return `<div class="cp-step cp-pf"${ctx.step(i + 1)} style="left:${px(x)};top:${px(y)};width:${px(cw)};height:${px(h)};padding:${pad}px"><p class="cp-d cp-f cp-n" style="font-size:${px(nz)}">${i + 1}</p><h3 class="cp-d cp-sub ${dcls("field", tz)}" data-max-lines="4" style="font-size:${px(tz)};line-height:${tl};margin-top:24px">${ctx.inline(it.title)}</h3><p class="cp-b" style="font-size:${px(bz)};line-height:${LH.card};margin-top:18px">${ctx.inline(it.body)}</p></div>${arrow}`;
  }).join("");
  return ground("paper", `${hd.html}${sp.html}${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- bignumber

function bignumber(s, ctx) {
  const t = th(ctx);
  const u = under(ctx, s, { on: "field", w: 1100, bw: 1100 });
  const kb = s.kicker ? fitBrush(ctx, s.kicker, { w: CW - 1100 - 96, max: 96, min: 56, maxLines: 3 }) : null;
  const numText = String(s.number);
  // the number across the slide as large as it fits; the label under it at the left, the brush aside
  // beside the label at the right
  const lw = kb ? 1100 : 1240;
  let nz = fitNum(ctx, numText, CW - 24, cap(ctx, 520), 120);
  const labelZ = (z) => fitSize(cap(ctx, 64), floor(ctx), (q) => blockH(t, "bold", s.label, q, lw, LH.bold) <= Math.max(0, u.bottom - (Y0 + z * 0.95 + 48)));
  let lz = labelZ(nz);
  while (nz > 120 && Y0 + nz * 0.95 + 48 + Math.max(blockH(t, "bold", s.label, lz, lw, LH.bold), kb ? kb.h + 24 + rise(kb, 4) : 0) > u.bottom) { nz -= 8; lz = labelZ(nz); }
  const lead = leadFor(t, "display", numText, { offset: true, size: nz });
  const lh = blockH(t, "bold", s.label, lz, lw, LH.bold);
  const under2 = Math.max(lh, kb ? kb.h + 24 + rise(kb, 4) : 0);
  const blockHt = nz * lead + 40 + under2;
  const y = Y0 + Math.max(0, (u.bottom - Y0 - blockHt) / 2) - 16;
  let html = display(ctx, numText, { x: X0, y, w: CW, z: nz, lead, on: "field", press: true, tag: "p", bal: false });
  const ly = y + nz * lead + 40;
  html += `<p class="cp-bold cp-abs" style="left:${X0}px;top:${px(ly)};width:${lw}px;font-size:${px(lz)}">${ctx.inline(s.label)}</p>`;
  if (kb) html += brush(ctx, s.kicker, kb, { x: X1 - kb.w - 8, y: ly + 16 + rise(kb, 4), on: "field", rot: -4 });
  return ground("field", `${html}${u.html}${foot(ctx, { left: "field", right: "field" })}`);
}

// ---------------------------------------------------------------- stats (tiles on a field band)

function stats(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - sp.w, max: 112, min: 56, maxH: sp.w ? 330 : 230, maxLines: sp.w ? 3 : 2 });
  const bandTop = Math.max(hd.bottom, sp.bottom) + (s.title || sp.w ? 56 : 0);
  const fn = footnote(ctx, s, { on: "field" });
  const inner = Y1 - fn.h - bandTop - 56;
  // one row, or two rows of two when four values would be set too small side by side
  const plan = (cols) => {
    const rows = Math.ceil(n / cols), cw = (CW - (cols - 1) * 6) / cols, pad = cols === 1 ? 0 : 40;
    const iw = cw - 2 * pad, rh = (inner - (rows - 1) * 40) / rows;
    for (const lz of [44, 42, 40, 38, 36, 34, 32, 30, 28, 26, 24].filter((v) => v <= cap(ctx, 44) && v >= floor(ctx, "label"))) {
      const lh = Math.max(...items.map((it) => blockH(t, "body", it.label, lz, iw, LH.body)));
      const room = rh - lh - 24;
      let vz = Math.min(...items.map((it) => fitNum(ctx, it.value, iw - 16, Math.min(cap(ctx, 240), Math.max(56, room / 1.05)), 48)));
      const leadAt = (z) => leadFor(t, "display", items.map((it) => it.value).join(""), { offset: true, size: z });
      while (vz > 48 && vz * leadAt(vz) > room) vz -= 4;
      if (vz * leadAt(vz) <= room || lz === floor(ctx, "label")) return { cols, rows, cw, pad, iw, rh, lz, vz, lh };
    }
    return null;
  };
  const cands = [plan(n), n === 4 ? plan(2) : null].filter(Boolean);
  const best = cands.reduce((a, b) => (b.vz >= a.vz * 1.25 ? b : a));
  const { cols, rows, cw, pad, iw, lz, vz } = best;
  // each tile as tall as its value and label; the rows stand in the middle of the band
  const lead = leadFor(t, "display", items.map((it) => it.value).join(""), { offset: true, size: vz });
  const lhMax = Math.max(...items.map((it) => blockH(t, "body", it.label, lz, iw, LH.body)));
  const th1 = vz * lead + 24 + lhMax;
  const gapR = 56;
  const total = rows * th1 + (rows - 1) * gapR;
  const y0 = bandTop + 56 + Math.max(0, (inner - total) / 2);
  const band = `<div class="cp-pf" style="left:0;top:${px(bandTop)};width:${W}px;height:${px(H - bandTop)}"></div>`;
  let html = "";
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = X0 + c * (cw + 6), y = y0 + r * (th1 + gapR);
    html += `<div class="cp-tile"${ctx.step(i + 1)} style="left:${px(x)};top:${px(y)};width:${px(cw)};height:${px(th1)};padding:0 ${c === cols - 1 ? 0 : pad}px 0 ${c === 0 ? 0 : pad}px">`
      + `<div style="position:relative;height:${px(vz * lead)}">${display(ctx, it.value, { x: 0, y: 0, w: cw - (c === 0 ? 0 : pad) - (c === cols - 1 ? 0 : pad), z: vz, lead, on: "field", press: true, tag: "p", bal: false })}</div>`
      + `<p class="cp-b" style="font-size:${px(lz)};margin-top:24px;color:var(--cp-on-field)">${ctx.inline(it.label)}</p></div>`;
    if (c < cols - 1) html += `<div class="cp-vrule" style="left:${px(x + cw)};top:${px(y - 8)};height:${px(th1 + 16)};color:var(--cp-on-field)"></div>`;
  });
  return ground("paper", `${hd.html}${sp.html}${band}${html}${fn.html}${foot(ctx, { left: "field", right: "field" })}`);
}

// ---------------------------------------------------------------- bars and line (a field panel beside the chart)

const wordUnit = (u) => { const v = String(u ?? "").trim(); return /\p{L}{2,}/u.test(v) && !/^[$£€¥₹]?(bn)$/.test(v) ? v : ""; };

/** The field panel with the slide's headline and its unit: { html } . */
function chartPanel(s, ctx, PW) {
  const t = th(ctx);
  const w = PW - X0 - 64;
  const unit = wordUnit(s.unit);
  const uz = unit ? monoFit(ctx, unit, 28, w, 22) : null;
  const sp = reading(ctx) && s.body ? blockH(t, "body", s.body, 24, w, LH.body) + 40 : 0;
  const room = Y1 - Y0 - (uz ? 80 : 0) - sp;
  const f = fitDisplay(ctx, s.title, { w, h: room, max: cap(ctx, 104), min: cap(ctx, 48), maxLines: 6 });
  let html = `<div class="cp-pf" style="left:0;top:0;width:${PW}px;height:${H}px"></div>`;
  html += display(ctx, s.title, { x: X0, y: Y0 - capOff(t, f.lead).cap * f.z + 4, w, z: f.z, lead: f.lead, on: "field", lines: f.n });
  if (sp) html += `<p class="cp-b cp-abs" style="left:${X0}px;top:${px(Y0 + f.n * f.z * f.lead + 32)};width:${w}px;font-size:24px;color:var(--cp-on-field)">${ctx.inline(s.body)}</p>`;
  if (uz) html += mono(ctx, unit, { x: X0, y: Y1 - uz * 1.2, z: uz, on: "field" });
  return html;
}

function bars(s, ctx) {
  const t = th(ctx), tn = T(ctx), data = s.data ?? [], n = data.length;
  const PW = 720, x = PW + 96, w = X1 - x;
  const u = under(ctx, s, { x, w, body: false });
  const panel = chartPanel(s, ctx, PW);
  if (data.some((d) => d.value < 0)) {
    // values below zero: the engine's chart, which draws them under its baseline
    const svg = ctx.chart.bars(data, { width: w, height: u.bottom - Y0, colors: { bar: tn.text, highlight: tn.mark, axis: tn.text, label: tn.text, value: tn.text, surface: tn.paper }, unit: s.unit ?? "", font: t.fonts.body.family, fontSize: reading(ctx) ? 28 : 34, highlight: data.findIndex((d) => d.highlight), title: plain(s.title) });
    return ground("paper", `${panel}<div class="cp-chart" style="left:${x}px;top:${Y0}px">${svg}</div>${u.html}${foot(ctx, { left: "field" })}`);
  }
  const max = Math.max(...data.map((d) => d.value), 0) || 1;
  const vals = data.map((d) => fmt(d.value, s.unit ?? ""));
  const avail = u.bottom - Y0;
  const slot = avail / n;
  const lz = fitSize(cap(ctx, 48), floor(ctx, "label"), (q) => q * 1.25 + Math.max(18, q * 0.7) + 14 <= slot - 20 && data.every((d, i) => measure(t, "body", d.label, q) + measure(t, "display", vals[i], q * 1.15) + 40 <= w));
  const vz = Math.round(lz * 1.15);
  const trackH = Math.round(Math.min(56, Math.max(18, slot - lz * 1.25 - 14 - 28)));
  const rowH = lz * 1.25 + 10 + trackH;
  const gap = n > 1 ? Math.min(112, (avail - rowH * n) / (n - 1)) : 0;
  const total = rowH * n + gap * (n - 1);
  const y0 = Y0 + Math.max(0, (avail - total) / 2);
  const html = data.map((d, i) => {
    const y = y0 + i * (rowH + gap);
    const fw = Math.max(4, (Math.max(0, d.value) / max) * w);
    const fill = d.highlight ? "var(--cp-mark-on-track)" : "var(--cp-text)";
    return `<div class="cp-bar" style="left:${x}px;top:${px(y)};width:${w}px"><div class="cp-lab"><p class="cp-b" style="font-size:${px(lz)};line-height:1.25">${ctx.esc(d.label)}</p><b class="cp-d cp-i" style="font-size:${px(vz)}">${ctx.esc(vals[i])}</b></div><div class="cp-track" style="height:${trackH}px;margin-top:10px"><div class="cp-fill" data-mark="bar" style="width:${px(fw)};background:${fill}"></div></div></div>`;
  }).join("");
  return ground("paper", `${panel}${html}${u.html}${foot(ctx, { left: "field" })}`);
}

function line(s, ctx) {
  const t = th(ctx), tn = T(ctx);
  // the headline across the top with its unit beside it, the line across the full measure under it
  const unit = wordUnit(s.unit);
  const uz = unit ? monoFit(ctx, unit, 28, 560, 22) : null;
  const uw = uz ? measure(t, "mono", unit, uz) + 64 : 0;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - Math.max(uw, sp.w), max: 112, min: 56, maxH: sp.w ? 330 : 230, maxLines: sp.w ? 3 : 2 });
  const u = under(ctx, s, { body: false });
  const y0 = Math.max(hd.bottom, sp.bottom) + 56 + (uz && sp.w ? uz * 1.2 + 16 : 0);
  let html = hd.html + sp.html;
  if (uz) html += `<p class="cp-m cp-abs cp-soft" style="right:${W - X1}px;top:${px(sp.w ? y0 - uz * 1.2 - 16 : Y0 + 8)};font-size:${uz}px">${ctx.esc(unit)}</p>`;
  const h = u.bottom - y0;
  const svg = ctx.chart.line(s.data ?? [], { width: CW, height: h, colors: { line: tn.mark, dot: tn.mark, axis: tn.text, label: tn.text, value: tn.text, surface: tn.paper }, unit: s.unit ?? "", font: t.fonts.body.family, fontSize: reading(ctx) ? 28 : 32, title: plain(s.title), lineWidth: 8, dot: 12, values: (s.data ?? []).length > 8 ? "ends" : "all" });
  html += `<div class="cp-chart" style="left:${X0}px;top:${px(y0)}">${svg}</div>`;
  return ground("paper", `${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- timeline (the road)

function timeline(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - sp.w, max: 112, min: 56, maxH: sp.w ? 330 : 230, maxLines: sp.w ? 3 : 2 });
  const u = under(ctx, s, { body: false });
  const y0 = Math.max(hd.bottom, sp.bottom) + 56;
  const sw = CW / n, iw = sw - 40;
  const wz = Math.min(...items.map((it) => fitNum(ctx, it.when, iw, cap(ctx, 128), 32)));
  const wlead = leadFor(t, "display", items.map((it) => it.when).join(""), { size: wz });
  const whenH = wz * wlead;
  const ROAD = 24, STOP = 48;
  const room = u.bottom - y0 - whenH - 28 - STOP - 32;
  const bz = fitSize(cap(ctx, n <= 3 ? 72 : n === 4 ? 64 : n === 5 ? 54 : 46), floor(ctx, "card"), (q) => items.every((it) => blockH(t, "body", it.what, q, iw, LH.card) <= room));
  const whatH = Math.max(...items.map((it) => blockH(t, "body", it.what, bz, iw, LH.card)));
  const blockHt = whenH + 28 + STOP + 32 + whatH;
  const y = y0 + Math.max(0, (u.bottom - y0 - blockHt) / 2);
  const roadY = y + whenH + 28 + STOP / 2 - ROAD / 2;
  let html = `<div class="cp-road" style="left:0;top:${px(roadY)};width:${W}px;height:${ROAD}px"></div>`;
  items.forEach((it, i) => {
    const x = X0 + i * sw;
    html += `<div class="cp-stop" style="left:${px(x)};top:${px(y + whenH + 28)};width:${STOP}px;height:${STOP}px"></div>`;
    html += `<div class="cp-abs"${ctx.step(i + 1)} style="left:${px(x)};top:${px(y)};width:${px(iw)}"><p class="cp-d ${dcls("paper", wz)} cp-when" style="font-size:${px(wz)};line-height:${wlead}">${ctx.esc(it.when)}</p><p class="cp-b" style="font-size:${px(bz)};line-height:${LH.card};margin-top:${28 + STOP + 32}px">${ctx.inline(it.what)}</p></div>`;
  });
  return ground("paper", `${hd.html}${sp.html}${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- comparison (paper against the field)

/** "Label: value" with a short value (a figure or a word or three): { k, v }, else null. */
export function pairOf(item) {
  const m = /^([^:]{1,60}):\s+(\S.*)$/.exec(plain(item).trim());
  if (!m || wordCount(m[2]) > 3 || m[2].length > 14) return null;
  return { k: m[1].trim(), v: m[2].trim() };
}

function comparison(s, ctx) {
  const t = th(ctx);
  const L = s.left ?? { items: [] }, R = s.right ?? { items: [] };
  const HW = W / 2, pad = X0, iw = HW - 2 * pad;
  const rowsN = Math.max(L.items?.length ?? 0, R.items?.length ?? 0);
  const pairs = [...(L.items ?? []), ...(R.items ?? [])].every((it) => pairOf(it));
  // the slide's title spans both halves, in an ink bar across the top
  const BAR = 150;
  const tf = fitDisplay(ctx, s.title, { w: CW, h: BAR - 44, max: cap(ctx, 72), min: 32, maxLines: 1 });
  const fnL = footnote(ctx, s, { x: pad, w: iw });
  const bd = bodyPara(ctx, s, { x: pad, w: iw, bottom: Y1 - fnL.h });
  const bottom = Y1 - fnL.h - bd.h;
  const headTop = BAR + 64;
  const sz = Math.min(fitNum(ctx, plain(L.title), iw, cap(ctx, 120), 48), fitNum(ctx, plain(R.title), iw, cap(ctx, 120), 48));
  const sl = leadFor(t, "display", `${L.title} ${R.title}`, { size: sz });
  const rowsTop = headTop + sz * sl + 36;
  const avail = bottom - rowsTop;
  const rowH = avail / rowsN;
  let bz, vz = 0;
  if (pairs) {
    bz = fitSize(cap(ctx, 44), floor(ctx, "label"), (q) => [...L.items, ...R.items].every((it) => { const p = pairOf(it); return lineCount(t, "body", p.k, q, iw * 0.55) <= 2 && lineCount(t, "body", p.k, q, iw * 0.55) * q * LH.body <= rowH - 30; }));
    vz = Math.min(cap(ctx, 72), ...[...L.items, ...R.items].map((it) => fitNum(ctx, pairOf(it).v, iw * 0.42, cap(ctx, 72), 32)), Math.round((rowH - 30) * 0.8));
  } else {
    bz = fitSize(cap(ctx, 44), floor(ctx, "card"), (q) => [...L.items, ...R.items].every((it) => blockH(t, "body", it, q, iw, LH.card) <= rowH - 30));
  }
  const side = (c, x, on) => {
    let html = display(ctx, c.title, { x: x + pad, y: headTop, w: iw, z: sz, lead: sl, on, tag: "h3", bal: false });
    (c.items ?? []).forEach((it, i) => {
      const y = rowsTop + i * rowH;
      const last = i === (c.items.length - 1);
      const p = pairs ? pairOf(it) : null;
      const inner = p ? `<dt class="cp-b" style="font-size:${px(bz)}">${ctx.esc(p.k)}</dt><dd class="cp-d ${on === "field" ? dcls("field", vz) : "cp-i"}" style="font-size:${px(vz)}">${ctx.esc(p.v)}</dd>` : `<p class="cp-b" style="font-size:${px(bz)};line-height:${LH.card}">${ctx.inline(it)}</p>`;
      html += `<${p ? "dl" : "div"} class="cp-row${p ? " cp-dl" : ""}${last ? " cp-last" : ""}" style="left:${x + pad}px;top:${px(y)};width:${iw}px;height:${px(rowH + (last ? 6 : 0))}">${inner}</${p ? "dl" : "div"}>`;
    });
    return html;
  };
  let html = `<div class="cp-pf" style="left:${HW}px;top:${BAR}px;width:${HW}px;height:${H - BAR}px"></div><div class="cp-pi" style="left:0;top:0;width:${W}px;height:${BAR}px"></div>`;
  html += display(ctx, s.title, { x: X0, y: (BAR - tf.n * tf.z * tf.lead) / 2, w: CW, z: tf.z, lead: tf.lead, on: "ink", tag: "h2", bal: false, extra: ";color:var(--cp-paper)" });
  html += side(L, 0, "paper");
  html += `<div class="cp-abs" style="left:${HW}px;top:0;width:${HW}px;height:${H}px;color:var(--cp-on-field)">${side(R, 0, "field")}</div>`;
  const oz = cap(ctx, 72);
  html += `<p class="cp-or cp-brush" style="left:${HW - 64}px;top:${px(rowsTop + (avail - 112) / 2)};width:128px;height:112px;font-size:${oz}px;line-height:1;padding-bottom:10px">or</p>`;
  return ground("paper", `${html}${fnL.html}${bd.html}${foot(ctx, { right: "field" })}`);
}

// ---------------------------------------------------------------- quote

function quote(s, ctx) {
  const t = th(ctx);
  const QX = X0 + 300, w = X1 - QX;
  const u = under(ctx, s, { x: QX, w });
  const who = String(s.who ?? "").trim();
  const cut = who.indexOf(",");
  const name = cut > 0 ? who.slice(0, cut).trim() : who;
  const role = cut > 0 ? who.slice(cut + 1).trim() : "";
  const nb = name ? fitBrush(ctx, name, { w, max: 88, min: 52, maxLines: 1 }) || fitBrush(ctx, name, { w, max: 64, min: 48, maxLines: 2 }) : null;
  const rz = role ? fitSize(cap(ctx, 36), floor(ctx), (q) => lineCount(t, "body", role, q, w) <= 2) : 0;
  const rh = role ? blockH(t, "body", role, rz, w, LH.body) : 0;
  const attrH = name ? 6 + 28 + (nb ? nb.h : 0) + (role ? 10 + rh : 0) : 0;
  const qTop = Y0 + 8, qBottom = u.bottom - (attrH ? attrH + 48 : 0);
  const z = fitSize(cap(ctx, 104), floor(ctx), (q) => blockH(t, "bold", s.text, q, w, LH.bold) <= qBottom - qTop);
  const qh = blockH(t, "bold", s.text, z, w, LH.bold);
  const y = qTop + Math.max(0, (qBottom - qTop - qh) / 2);
  const mark = `<svg class="cp-abs" aria-hidden="true" data-ornament data-ornament-name="quote mark" style="left:${X0}px;top:${Y0 + 8}px" width="220" height="190" viewBox="0 0 220 190"><path d="M8 186h88v-92h-40c0-34 14-56 44-66l-12-26c-52 14-80 54-80 116zM124 186h88v-92h-40c0-34 14-56 44-66l-12-26c-52 14-80 54-80 116z" fill="var(--cp-mark)"/></svg>`;
  let html = `${mark}<blockquote class="cp-bold cp-abs" style="left:${QX}px;top:${px(y)};width:${w}px;font-size:${px(z)};line-height:${LH.bold}">${ctx.inline(s.text)}</blockquote>`;
  if (name) {
    const ay = y + qh + 48;
    html += `<div class="cp-rule" style="left:${QX}px;top:${px(ay)};width:160px;color:var(--cp-text)"></div>`;
    if (nb) html += brush(ctx, name, nb, { x: QX, y: ay + 28, on: "paper", rot: -2 });
    if (role) html += `<p class="cp-b cp-soft cp-abs" style="left:${QX}px;top:${px(ay + 28 + (nb ? nb.h : 0) + 10)};width:${w}px;font-size:${px(rz)}">${ctx.esc(role)}</p>`;
  }
  return ground("paper", `${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- image (a print pinned on the field)

function image(s, ctx) {
  const t = th(ctx);
  const capW = s.caption ? 600 : 0;
  const PW = s.caption ? CW - capW - 80 : CW;
  const photo = `<div class="cp-photo" style="left:${X0}px;top:${Y0}px;width:${PW}px;height:${Y1 - Y0}px"><img src="${ctx.img(s.src)}" alt="${ctx.esc(s.alt ?? "")}"></div>`;
  let html = photo;
  if (s.caption) {
    const cx = X1 - capW;
    const u = under(ctx, s, { x: cx, w: capW, bw: capW, on: "field" });
    const room = u.bottom - Y0;
    const f = fitDisplay(ctx, s.caption, { w: capW, h: room, max: cap(ctx, 80), min: cap(ctx, 44), maxLines: 9 });
    const fits = f.n <= 9 && f.n * f.z * f.lead <= room;
    if (fits) html += display(ctx, s.caption, { x: cx, y: Y0 - capOff(t, f.lead).cap * f.z + 4, w: capW, z: f.z, lead: f.lead, on: "field", tag: "p" });
    else {
      const bz = fitSize(cap(ctx, 48), floor(ctx), (q) => blockH(t, "bold", s.caption, q, capW, LH.bold) <= room);
      html += `<p class="cp-bold cp-abs" style="left:${cx}px;top:${Y0}px;width:${capW}px;font-size:${px(bz)}">${ctx.inline(s.caption)}</p>`;
    }
    html += u.html;
  } else html += under(ctx, s, { on: "field" }).html;
  return ground("field", `${html}${foot(ctx, { left: "field", right: "field" })}`);
}

// ---------------------------------------------------------------- team (campaign buttons)

// the engine's one rule for avatars: first and last word, titles left out
export const initials = (name) => deckInitials(plain(name));

function team(s, ctx) {
  const t = th(ctx), items = s.items ?? [], n = items.length;
  const sp = sidePara(ctx, s, {});
  const hd = top(ctx, s, { w: CW - sp.w, max: 112, min: 56, maxH: sp.w ? 330 : 230, maxLines: sp.w ? 3 : 2 });
  const u = under(ctx, s, { body: false });
  const y0 = Math.max(hd.bottom, sp.bottom) + (s.title || sp.w ? 56 : 0);
  const avail = u.bottom - y0;
  // up to four in a row with the button above the name; five and six are three over two, the button beside
  const cols = n <= 4 ? n : 3, rows = Math.ceil(n / cols);
  const G = 48, cw = (CW - (cols - 1) * G) / cols;
  const sideBy = rows > 1;
  const rh = (avail - (rows - 1) * 40) / rows;
  let best = null;
  for (const d of (sideBy ? [220, 200, 180, 160, 140, 120, 100] : [340, 300, 280, 240, 200, 160])) {
    if (d > rh) continue;
    const iw = sideBy ? cw - d - 32 : cw;
    for (const nz of [64, 60, 56, 52, 48, 44, 40, 36, 32, 28, 26, 24].filter((v) => v <= cap(ctx, 64) && v >= floor(ctx, "label"))) {
      const nl = leadFor(t, "sub", items.map((it) => it.name).join(" "), { size: nz });
      if (!items.every((it) => lineCount(t, "sub", it.name, nz, iw) <= 2)) continue;
      const rz = fitSize(Math.min(cap(ctx, 36), Math.max(FLOORS.role, Math.round(nz * 0.75))), reading(ctx) ? 24 : FLOORS.role, (z) => items.every((it) => lineCount(t, "body", it.role, z, iw) <= 3));
      const textH = Math.max(...items.map((it) => lineCount(t, "sub", it.name, nz, iw) * nz * nl + 10 + blockH(t, "body", it.role, rz, iw, LH.body)));
      const need = sideBy ? Math.max(d, textH) : d + 32 + textH;
      if (need <= rh) { best = { d, iw, nz, nl, rz, need }; break; }
    }
    if (best) break;
  }
  if (!best) { const d = 100; best = { d, iw: sideBy ? cw - d - 32 : cw, nz: floor(ctx, "label"), nl: 1.1, rz: reading(ctx) ? 24 : FLOORS.role, need: rh }; }
  const { d, iw, nz, nl, rz, need } = best;
  const total = rows * need + (rows - 1) * 40;
  const yy = y0 + Math.max(0, (avail - total) / 2);
  const html = items.map((it, i) => {
    const r = Math.floor(i / cols), c = i % cols;
    const inRow = r === rows - 1 ? n - r * cols : cols;
    const rowW = inRow * cw + (inRow - 1) * G;
    const x = X0 + (CW - rowW) / 2 + c * (cw + G);
    const y = yy + r * (need + 40);
    const face = it.photo ? `<img src="${ctx.img(it.photo)}" alt="${ctx.esc(it.name)}">` : `<span class="cp-d cp-f" style="font-size:${px(d * 0.36)}">${ctx.esc(initials(it.name))}</span>`;
    const bx = x, by = sideBy ? y + (need - d) / 2 : y;
    const th1 = lineCount(t, "sub", it.name, nz, iw) * nz * nl + 10 + blockH(t, "body", it.role, rz, iw, LH.body);
    const tx = sideBy ? x + d + 32 : x, ty = sideBy ? y + (need - th1) / 2 : y + d + 32;
    return `<div class="cp-button" style="left:${px(bx)};top:${px(by)};width:${d}px;height:${d}px">${face}</div><div class="cp-abs" style="left:${px(tx)};top:${px(ty)};width:${px(iw)}"><h3 class="cp-d cp-sub cp-i" style="font-size:${px(nz)};line-height:${nl}">${ctx.esc(it.name)}</h3><p class="cp-b cp-soft" style="font-size:${px(rz)};margin-top:10px">${ctx.esc(it.role)}</p></div>`;
  }).join("");
  return ground("paper", `${hd.html}${sp.html}${html}${u.html}${foot(ctx)}`);
}

// ---------------------------------------------------------------- closing

function closing(s, ctx) {
  const t = th(ctx);
  const bd = bodyPara(ctx, s, { x: X0, w: 1240, bottom: 960 });
  const fn = footnote(ctx, s, { x: X0, w: 1240, bottom: 960 - bd.h, on: "field" });
  const bottom = 960 - bd.h - fn.h;
  // the headline, the subtitle and the contact stand together in the middle of the frame
  let cz = 0, cw = 0, ch = 0, sz = 0, sh = 0;
  if (s.contact) {
    // one line that never breaks (nowrap): the size steps down to the floor, and a contact wider than the
    // frame there fails the build
    const cfit = (q) => measure(t, "body", s.contact, q) <= CW - 120;
    cz = fitSize(cap(ctx, 44), floor(ctx), cfit);
    if (!cfit(cz)) throw new DeckError(`slide ${ctx.index}: the contact "${s.contact}" does not fit its pill on one line even at ${cz}px; shorten it`);
    cw = Math.min(CW, measure(t, "body", s.contact, cz) + 80);
    ch = cz * 1.3 + 30;
  }
  if (s.subtitle) {
    sz = fitSize(cap(ctx, 52), floor(ctx), (q) => lineCount(t, "body", s.subtitle, q, 1240) <= 2);
    sh = blockH(t, "body", s.subtitle, sz, 1240, LH.body);
  }
  const belowH = (sh ? sh + 48 : 0) + (ch ? ch + 40 : 0);
  const TOP = 120;
  const fit = heroBlock(ctx, s.title, null, { top: TOP, bottom: bottom - belowH, max: 280, maxLines: 4 });
  const gTop = TOP + Math.max(0, (bottom - TOP - fit.total - belowH) / 2);
  const hero = heroBlock(ctx, s.title, null, { top: gTop, bottom: gTop + fit.total, max: 280, maxLines: 4 });
  let y = gTop + fit.total + 48;
  let sub = "", contact = "";
  if (s.subtitle) { sub = `<p class="cp-b cp-abs" style="left:${X0}px;top:${px(y)};width:1240px;font-size:${px(sz)}">${ctx.inline(s.subtitle)}</p>`; y += sh + 40; }
  if (s.contact) contact = `<p class="cp-b cp-pill cp-abs" style="left:${X0}px;top:${px(y)};width:${px(cw)};height:${px(ch)};font-size:${px(cz)};white-space:nowrap;padding:${px(11)} 36px 0;line-height:1.3">${ctx.esc(s.contact)}</p>`;
  return ground("field", `${frame()}${hero.html}${sub}${contact}${fn.html}${bd.html}`);
}

// ---------------------------------------------------------------- placard (signature)

/** Check a placard slide against its own limits; throws a DeckError naming the slide. */
export function checkPlacard(s, ctx) {
  const at = `slide ${ctx.index}: placard`;
  const err = (m) => { throw new DeckError(`${at}: ${m}`); };
  const max = PLACARD.pointWords[reading(ctx) ? 1 : 0];
  if (wordCount(plain(s.text)) > PLACARD.words) err(`the placard words are at most ${PLACARD.words}, got ${wordCount(plain(s.text))}`);
  if (s.points !== undefined) {
    if (!Array.isArray(s.points) || s.points.some((p) => typeof p !== "string" || !p.trim())) err("points must be a list of short texts");
    if (s.points.length > PLACARD.points) err(`at most ${PLACARD.points} points, got ${s.points.length}`);
    s.points.forEach((p, i) => { if (wordCount(p) > max) err(`point ${i + 1}: at most ${max} words in ${reading(ctx) ? "reading" : "speaker"} density, got ${wordCount(p)}`); });
  }
  if (s.ribbon !== undefined) {
    if (typeof s.ribbon !== "string") err("ribbon must be text");
    if (wordCount(s.ribbon) > PLACARD.ribbonWords) err(`the ribbon is at most ${PLACARD.ribbonWords} words, got ${wordCount(s.ribbon)}`);
    if (s.ribbon.length > PLACARD.ribbonChars) err(`the ribbon is at most ${PLACARD.ribbonChars} characters, got ${s.ribbon.length}`);
  }
}

/** The ribbon: the line repeated as many whole times as fit, with stars between: { html, h }. */
function ribbon(ctx, text, { y, h = 140 }) {
  const tn = T(ctx);
  const line = plain(text).trim();
  const avail = W - 2 * 64;
  let z = 40, k = 1;
  const starW = (q) => Math.round(q * 0.9);
  const gap = (q) => Math.round(q * 0.9);
  const widthOf = (q, m) => m * measure(th(ctx), "mono", line, q) + (m + 1) * (starW(q) + 2 * gap(q)) - 2 * gap(q);
  // as many whole repeats as fit at 30 px or more (up to three), else one line at the size that fits
  search: for (const m of [3, 2]) for (let q = 40; q >= 30; q -= 2) if (widthOf(q, m) <= avail * 0.92) { z = q; k = m; break search; }
  if (k === 1) for (z = 40; z > 26 && widthOf(z, 1) > avail; z -= 2);
  const parts = [];
  for (let i = 0; i < k; i++) { parts.push(star(starW(z), tn.markOnField)); parts.push(`<p class="cp-m" style="font-size:${z}px">${ctx.esc(line)}</p>`); }
  parts.push(star(starW(z), tn.markOnField));
  return `<div class="cp-ribbon cp-pf" style="top:${px(y)};height:${h}px;padding:0 64px">${parts.join("")}</div>`;
}

function placard(s, ctx) {
  checkPlacard(s, ctx);
  const t = th(ctx);
  const rib = s.ribbon ?? ctx.deck.footer ?? "";
  const RH = 140;
  const bottom = rib ? H - RH - 48 : Y1;
  // the right column: the brush aside, then the practical points, each under a 6 px rule; the column
  // widens (and the placard words narrow) when the points would not fit at the floor
  const points = s.points ?? [];
  const colTop = Y0 + 40;
  const ptsOf = (q, rw) => points.reduce((a, p) => a + 6 + 28 + blockH(t, "body", p, q, rw, LH.body) + 40, 0);
  let RX = 1200, rw, kb, fn, bd, colBottom, roomPts, pz = 0;
  // the narrowest column whose points read at 34 px or more gives the placard words the most room;
  // failing that, the column widens and the aside shrinks until the points fit at the floor
  const want = reading(ctx) ? 26 : 34;
  const tryCol = (rx, kmax) => {
    const rw0 = X1 - rx;
    const kb0 = s.kicker ? fitBrush(ctx, s.kicker, { w: rw0, max: kmax, min: Math.min(60, kmax), maxLines: 2 }) : null;
    if (s.kicker && !kb0) return null;
    const fn0 = footnote(ctx, s, { x: rx, w: rw0, bottom });
    const bd0 = bodyPara(ctx, s, { x: rx, w: rw0, bottom: bottom - fn0.h });
    const cb = bottom - fn0.h - bd0.h;
    const room0 = cb - colTop - (kb0 ? kb0.h + rise(kb0, 6) + 48 : 0);
    const pz0 = points.length ? fitSize(cap(ctx, 44), floor(ctx), (q) => ptsOf(q, rw0) <= room0) : 0;
    return { rx, rw: rw0, kb: kb0, fn: fn0, bd: bd0, colBottom: cb, roomPts: room0, pz: pz0, ok: !points.length || ptsOf(pz0, rw0) <= room0 };
  };
  let pick = null;
  for (const rx of [1360, 1300, 1240]) { const c = tryCol(rx, 120); if (c && c.ok && (c.pz >= want || !points.length)) { pick = c; break; } }
  if (pick) ({ rx: RX, rw, kb, fn, bd, colBottom, roomPts, pz } = pick);
  else search: for (const rx of [1200, 1120, 1040, 960, 880]) {
    for (const kmax of [120, 84, 64]) {
      RX = rx; rw = X1 - RX;
      kb = s.kicker ? fitBrush(ctx, s.kicker, { w: rw, max: kmax, min: Math.min(60, kmax), maxLines: 2 }) : null;
      fn = footnote(ctx, s, { x: RX, w: rw, bottom });
      bd = bodyPara(ctx, s, { x: RX, w: rw, bottom: bottom - fn.h });
      colBottom = bottom - fn.h - bd.h;
      roomPts = colBottom - colTop - (kb ? kb.h + rise(kb, 6) + 48 : 0);
      pz = points.length ? fitSize(cap(ctx, 44), floor(ctx), (q) => ptsOf(q, rw) <= roomPts) : 0;
      if (!points.length || ptsOf(pz, rw) <= roomPts) break search;
    }
  }
  // the placard words: one word a line when they are few, as large as the room allows
  const LW = (points.length || kb || fn.h || bd.h ? RX - 80 : X1) - X0 - 16;
  const text = String(s.text ?? "");
  const ws = text.trim().split(/\s+/);
  const stacked = ws.length <= 4;
  const room = bottom - Y0 + 20;
  let best = null;
  for (const z of ladderOf(cap(ctx, 280), cap(ctx, 72))) {
    const lead = leadFor(t, "display", text, { offset: true, size: z });
    const n = stacked ? ws.length : lineCount(t, "display", text, z, LW);
    const fitsW = stacked ? ws.every((w) => lineWidth(t, "display", w, z) <= LW * 0.97) : n < 99;
    if (fitsW && n * z * lead <= room) { best = { z, lead, n }; break; }
  }
  if (!best) { const z = cap(ctx, 72); best = { z, lead: leadFor(t, "display", text, { offset: true, size: z }), n: lineCount(t, "display", text, z, LW) }; }
  const shown = stacked ? ws.map((w) => ctx.inline(w)).join("<br>") : null;
  const hy = Y0 - 16 + Math.max(0, (room - best.n * best.z * best.lead) / 2);
  let words = display(ctx, text, { x: X0 - 12, y: hy, w: LW, z: best.z, lead: best.lead, on: "paper", press: true, tag: "p", bal: !stacked, fitLines: best.n });
  if (stacked) words = words.split(ctx.inline(text)).join(shown);
  // the column moves left into the room the words leave (their real right edge, offset included),
  // and its aside and points are fitted again there, up to 44 px
  if (points.length || kb) {
    const raw = stacked ? Math.max(...ws.map((w) => lineWidth(t, "display", w, best.z))) : widestLine(t, "display", text, best.z, LW);
    const right0 = X0 - 12 + raw / 1.02 + offsetPx(best.z);
    const rx2 = Math.round(Math.min(RX, Math.max(X1 - 900, right0 + 96)));
    if (rx2 < RX) { const c = tryCol(rx2, 120); if (c && c.ok && c.pz >= pz) ({ rx: RX, rw, kb, fn, bd, colBottom, roomPts, pz } = c); }
  }
  const ptsH = points.length ? ptsOf(pz, rw) : 0;
  const colH = (kb ? kb.h + rise(kb, 6) + 48 : 0) + ptsH;
  let y = colTop + Math.max(0, (colBottom - colTop - colH) / 2);
  let right = "";
  if (kb) { right += brush(ctx, s.kicker, kb, { x: RX, y: y + rise(kb, 6), on: "paper", rot: -6 }); y += kb.h + rise(kb, 6) + 48; }
  for (const p of points) {
    const ph = blockH(t, "body", p, pz, rw, LH.body);
    right += `<div class="cp-rule" style="left:${RX}px;top:${px(y)};width:${rw}px;color:var(--cp-text)"></div><p class="cp-b cp-abs" style="left:${RX}px;top:${px(y + 34)};width:${rw}px;font-size:${px(pz)}">${ctx.inline(p)}</p>`;
    y += 6 + 28 + ph + 40;
  }
  const rb = rib ? ribbon(ctx, rib, { y: H - RH }) : "";
  return ground("paper", `${words}${right}${fn.html}${bd.html}${rb}${rib ? "" : foot(ctx)}`);
}

export const layouts = {
  title, agenda, section, statement, bullets, columns, bignumber, stats, bars, line, timeline,
  process: processL, comparison, quote, image, team, closing, placard,
};
