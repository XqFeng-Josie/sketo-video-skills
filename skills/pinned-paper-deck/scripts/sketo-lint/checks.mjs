// sketo-shared lint 1.1.2 sha256:09c883942ed080c56b67817af0d5805be7f619ee9a5f435399d402312801c0a3: copied from skills/_shared; edit there and re-sync
// Hard checks C1-C5, C8-C10 and C12 as pure functions over probe items and decoded pixels.
// C6, C7 and C11 need the file itself: see media.mjs (ffmpeg/ffprobe) and filefacts.mjs.
// Each check returns a list of results { id, status: "pass"|"fail"|"skip", value?, limit?, where?, message?, fix? }.
// A failure's message names the place and the fix in plain words.
import { contrast, hexToOklch, lumContrast, parseHex, pixelLuminance } from "./color.mjs";

// ---------------------------------------------------------------- shared helpers
const q = (t) => `"${String(t.text ?? t.name ?? "").replace(/\s+/g, " ").trim().slice(0, 60)}"`;
const r1 = (v) => Math.round(v * 10) / 10;
const box = (i) => `(${Math.round(i.x0)},${Math.round(i.y0)})-(${Math.round(i.x1)},${Math.round(i.y1)})`;
export const texts = (items) => (items ?? []).filter((i) => i.kind === "text" && String(i.text ?? "").trim());
export const arts = (items) => (items ?? []).filter((i) => i.kind === "art");
export const boxes = (items) => (items ?? []).filter((i) => i.kind === "box");
const isLogo = (i) => i.kind === "art" && (i.role === "logo" || i.name === "logo");
export const overlap = (a, b, pad = 2) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > pad && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > pad;
export const inside = (a, b, tol = 6) => a.x0 >= b.x0 - tol && a.y0 >= b.y0 - tol && a.x1 <= b.x1 + tol && a.y1 <= b.y1 + tol;
const escapeRe = (s) => s.replace(/[.*+?^$()|[\]{}\\]/g, "\\$&");
const pass = (id, extra = {}) => ({ id, status: "pass", ...extra });
const skip = (id, note) => ({ id, status: "skip", note });
const fail = (id, where, message, extra = {}) => ({ id, status: "fail", where, message, ...extra });

/** "#RRGGBB", "#RGB", "rgb(r, g, b)" or "rgba(...)" to [r, g, b]; null if unreadable. */
export function parseColour(v) {
  if (Array.isArray(v)) return v.slice(0, 3);
  const h = parseHex(v);
  if (h) return h;
  const m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(String(v ?? ""));
  return m ? [+m[1], +m[2], +m[3]].map((x) => Math.round(Math.min(255, x))) : null;
}
const hexOf = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("").toUpperCase();

// ---------------------------------------------------------------- C1 contrast on real pixels

/**
 * The worst-decile contrast of a text colour against the pixels behind its box.
 * img: { width, height, data RGBA }. b: the box in image pixels. bgImg: the same frame rendered without
 * text (preferred); without it, glyph and anti-aliasing pixels (the text colour, or a mix of it with the
 * box's main background colour) are left out.
 */
export function pixelContrast(img, fgRgb, b, { bgImg = null, maxSamples = 6000 } = {}) {
  const src = bgImg ?? img;
  const x0 = Math.max(0, Math.floor(b.x0)), y0 = Math.max(0, Math.floor(b.y0));
  const x1 = Math.min(src.width, Math.ceil(b.x1)), y1 = Math.min(src.height, Math.ceil(b.y1));
  if (x1 <= x0 || y1 <= y0) return null;
  const step = Math.max(1, Math.floor(Math.sqrt(((x1 - x0) * (y1 - y0)) / maxSamples)));
  const px = [];
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const o = (y * src.width + x) * 4; px.push([src.data[o], src.data[o + 1], src.data[o + 2]]); }
  const [fr, fg, fb] = fgRgb;
  const Lf = pixelLuminance(fr, fg, fb);
  let keep = px;
  if (!bgImg) {
    const d2 = (p, c) => (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
    const far = px.filter((p) => d2(p, fgRgb) > 40 * 40);
    // Glyphs cover well under half of a text box. Pixels like the text colour beyond that share are
    // background of the text's own colour (a dark photo behind dark type), so they are measured too.
    const near = px.filter((p) => d2(p, fgRgb) <= 40 * 40).sort((a, z) => d2(z, fgRgb) - d2(a, fgRgb));
    const excess = near.slice(0, Math.max(0, near.length - Math.floor(px.length * 0.5)));
    if (far.length) {
      // main background colour: the most common quantised colour among pixels unlike the text
      const counts = new Map();
      for (const p of far) { const k = ((p[0] >> 3) << 10) | ((p[1] >> 3) << 5) | (p[2] >> 3); counts.set(k, (counts.get(k) ?? 0) + 1); }
      const k = [...counts.entries()].sort((a, z) => z[1] - a[1])[0][0];
      const m = [((k >> 10) & 31) * 8 + 4, ((k >> 5) & 31) * 8 + 4, (k & 31) * 8 + 4];
      const d = [fgRgb[0] - m[0], fgRgb[1] - m[1], fgRgb[2] - m[2]], dd = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1;
      keep = far.filter((p) => {
        const v = [p[0] - m[0], p[1] - m[1], p[2] - m[2]];
        const t = (v[0] * d[0] + v[1] * d[1] + v[2] * d[2]) / dd;
        const res = Math.sqrt((v[0] - t * d[0]) ** 2 + (v[1] - t * d[1]) ** 2 + (v[2] - t * d[2]) ** 2);
        return !(t > 0.12 && t <= 1.1 && res < 18); // an anti-aliased edge between text and background
      });
      if (keep.length < far.length * 0.05) keep = far;
      keep = keep.concat(excess);
    }
    // nothing unlike the text colour: the text sits on its own colour, so measure against everything
  }
  const cs = keep.map((p) => lumContrast(Lf, pixelLuminance(p[0], p[1], p[2]))).sort((a, z) => a - z);
  return cs.length ? cs[Math.floor(cs.length * 0.1)] : null;
}

/** C1 over one probe. scale: image pixels per probe unit. need: 3:1 at or above 3% of the short side, else 4.5:1. */
export function checkContrast({ items, img, bgImg, bgNote = null, scale = 1, W, H, where }) {
  const ts = texts(items).filter((t) => t.fg);
  if (!img) return [skip("C1", "no pixels to measure (the image could not be decoded)")];
  if (!ts.length) return [skip("C1", "no text items with a colour (fg) in the probe")];
  // A text-free background of another size cannot be sampled at the same boxes: measure by colour instead, and say so.
  let note = bgNote; // a bg that could not be read (lint.mjs)
  if (bgImg && (bgImg.width !== img.width || bgImg.height !== img.height)) {
    note = `the text-free background (bg) is ${bgImg.width}x${bgImg.height} but the frame is ${img.width}x${img.height}, so it was not used; glyphs were left out by colour`;
    bgImg = null;
  }
  const noted = (c) => (note ? { ...c, note } : c);
  const out = [];
  let min = Infinity;
  const short = Math.min(W, H);
  for (const t of ts) {
    const rgb = parseColour(t.fg);
    if (!rgb) continue;
    const k = pixelContrast(img, rgb, { x0: t.x0 * scale, y0: t.y0 * scale, x1: t.x1 * scale, y1: t.y1 * scale }, { bgImg });
    if (k == null) continue;
    const need = t.need ?? (t.size >= 0.03 * short ? 3 : 4.5);
    min = Math.min(min, k);
    if (k < need) out.push(noted(fail("C1", `${where} ${q(t)}`, `${where}: ${q(t)} reaches only ${k.toFixed(1)}:1 against what's behind it (needs ${need}:1)`, { value: r1(k), limit: need, fix: "use a darker (or lighter) text tone, or put a plate behind the text" })));
  }
  if (!out.length) out.push(noted(pass("C1", { value: min === Infinity ? null : r1(min), where })));
  return out;
}

// ---------------------------------------------------------------- C2 overflow

export function checkOverflow({ items, where, lineLimits = { headline: 3, title: 3 } }) {
  const out = [];
  const bx = boxes(items);
  for (const t of texts(items)) {
    if (t.within) {
      const b = bx.find((x) => x.name === t.within);
      if (b && !inside(t, b)) out.push(fail("C2", `${where} ${q(t)}`, `${where}: ${q(t)} spills out of ${t.within} ${box(t)}; shorten it`, { fix: "shorten the text or let the box grow" }));
    }
    const max = t.maxLines ?? lineLimits[t.role];
    if (max && t.lines > max) out.push(fail("C2", `${where} ${q(t)}`, `${where}: ${q(t)} wraps to ${t.lines} lines (max ${max} for ${t.role}); shorten it`, { value: t.lines, limit: max, fix: "shorten the text" }));
  }
  return out.length ? out : [pass("C2", { where })];
}

// ---------------------------------------------------------------- C3 collisions

export function checkCollisions({ items, where }) {
  const out = [];
  const ts = texts(items), as = arts(items).filter((a) => !a.under);
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) if (overlap(ts[i], ts[j])) out.push(fail("C3", `${where} ${q(ts[i])}`, `${where}: ${q(ts[i])} overlaps ${q(ts[j])}; move or shorten one`, { fix: "move or shorten one of them" }));
  for (const t of ts) for (const a of as) if (overlap(t, a)) out.push(fail("C3", `${where} ${q(t)}`, `${where}: ${q(t)} collides with the ${a.name ?? "artwork"}; move the text or mark the art as under text`, { fix: "move the text, or declare the art under: true if it is meant to sit behind" }));
  return out.length ? out : [pass("C3", { where })];
}

// ---------------------------------------------------------------- C4 safe areas

/** Resolve a platform name to its profile (aliases honoured); unknown names fall back to the default. */
export function platformProfile(platforms, name) {
  const id = platforms.aliases?.[name] ?? name ?? platforms.default;
  const p = platforms.profiles[id];
  return p ? { id, ...p } : { id: platforms.default, unknown: name, ...platforms.profiles[platforms.default] };
}

export function checkSafeArea({ items, W, H, profile, dpi, where }) {
  if (!W || !H) return [skip("C4", "frame size unknown")];
  let ins = profile.insets;
  if (profile.marginMm && dpi) { const m = (profile.marginMm / 25.4) * dpi; ins = { top: m / H, right: m / W, bottom: m / H, left: m / W }; }
  const safe = { x0: ins.left * W, y0: ins.top * H, x1: W - ins.right * W, y1: H - ins.bottom * H };
  const outs = [];
  for (const t of [...texts(items), ...arts(items).filter(isLogo)]) {
    const label = t.kind === "text" ? q(t) : "the logo";
    if (t.x0 < safe.x0 - 1 || t.y0 < safe.y0 - 1 || t.x1 > safe.x1 + 1 || t.y1 > safe.y1 + 1) {
      const sides = [t.y0 < safe.y0 - 1 && `top ${Math.round(ins.top * 100)}%`, t.y1 > safe.y1 + 1 && `bottom ${Math.round(ins.bottom * 100)}%`, t.x0 < safe.x0 - 1 && `left ${Math.round(ins.left * 100)}%`, t.x1 > safe.x1 + 1 && `right ${Math.round(ins.right * 100)}%`].filter(Boolean);
      outs.push(fail("C4", `${where} ${label}`, `${where}: ${label} runs into the ${sides.join(" and ")} that ${profile.label} keeps clear; move it inward`, { fix: "move it inside the safe area" }));
      continue;
    }
    for (const k of profile.keepouts ?? []) {
      const kb = { x0: k.x * W, y0: k.y * H, x1: (k.x + k.w) * W, y1: (k.y + k.h) * H };
      if (overlap(t, kb, 0)) outs.push(fail("C4", `${where} ${label}`, `${where}: ${label} sits where ${profile.label} puts its buttons; move it away from that area`, { fix: "move it out of the app's button area" }));
    }
  }
  return outs.length ? outs : [pass("C4", { value: profile.label, where })];
}

// ---------------------------------------------------------------- C5 minimum type

/**
 * minType: the skill's table of role -> share of the short side. The floor is 2.6% for video and social
 * outputs and 7 pt for print (needs dpi). Sizes are font sizes in probe units.
 */
export function checkMinType({ items, W, H, minType = {}, floor = 0, printDpi = null, where }) {
  if (!W || !H) return [skip("C5", "frame size unknown")];
  const short = Math.min(W, H);
  const out = [];
  let smallest = null;
  for (const t of texts(items)) {
    if (!(t.size > 0)) continue;
    if (!smallest || t.size < smallest.size) smallest = t;
    const share = Math.max(minType[t.role] ?? 0, floor);
    const need = Math.ceil(share * short);
    if (share && t.size + 1e-6 < need) out.push(fail("C5", `${where} ${q(t)}`, `${where}: ${q(t)} is set at ${r1(t.size)} px (${r1((t.size / short) * 100)}% of the short side), below the ${need} px (${r1(share * 100)}%) minimum for ${t.role ?? "text"}; shorten it so it can be larger`, { value: r1(t.size), limit: need, fix: "make the type larger or the text shorter" }));
    if (printDpi) {
      const pt = (t.size * 72) / printDpi;
      if (pt < 7) out.push(fail("C5", `${where} ${q(t)}`, `${where}: ${q(t)} prints at ${r1(pt)} pt, below the 7 pt minimum for print`, { value: r1(pt), limit: 7, fix: "set it at 7 pt or larger" }));
    }
  }
  if (out.length) return out;
  return [pass("C5", { value: smallest ? `${r1((smallest.size / short) * 100)}% (${Math.round(smallest.size)} px)` : null, where })];
}

// ---------------------------------------------------------------- C8 numbers only from facts

export const numberTokens = (s) => String(s ?? "").match(/\d+(?:[.,:]\d+)*/g) ?? [];

/** Every number in on-screen text must appear in a fact, the brand name, the URL or the brand's legal lines. */
export function checkNumbers({ items, facts, brand, allow = [], where }) {
  if (!Array.isArray(facts)) return [skip("C8", "no facts were passed, so numbers can't be traced")];
  const ok = new Set(allow.map(String));
  const add = (s) => { for (const n of numberTokens(s)) ok.add(n); };
  for (const f of facts) add(typeof f === "string" ? f : f?.text);
  if (brand) { add(brand.name); add(brand.fullName); add(brand.web); add(brand.legal?.copyright); add(brand.legal?.trademark); add(brand.legal?.disclaimer); }
  const out = [];
  for (const t of texts(items)) for (const n of numberTokens(t.text)) if (!ok.has(n)) out.push(fail("C8", `${where} ${q(t)}`, `${where}: ${q(t)} shows ${n}, which is in no fact; numbers come only from the user, so add it to the facts with the user's wording or take it out`, { value: n, fix: "add the number to the facts, or remove it" }));
  return out.length ? out : [pass("C8", { where })];
}

// ---------------------------------------------------------------- C9 weekdays and dates

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const DAY_RE = "(sun|mon|tue|tues|wed|thu|thur|thurs|fri|sat)(?:day|nesday|sday|urday|rsday)?";
const MON_RE = "(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*";
const ORD = "(\\d{1,2})(?:st|nd|rd|th)?";
const DATE_RES = [
  new RegExp(`\\b${DAY_RE}\\.?,?\\s+${ORD}\\s+${MON_RE}\\.?(?:,?\\s+(\\d{4}))?`, "gi"),   // Friday 6 March 2027
  new RegExp(`\\b${DAY_RE}\\.?,?\\s+${MON_RE}\\.?\\s+${ORD}(?:,?\\s+(\\d{4}))?`, "gi"),   // Friday, March 6, 2027
];

/** Dates that name a weekday, with what the calendar says. year: used when the text has none. */
export function findDates(text, year = null) {
  const out = [];
  DATE_RES.forEach((re, form) => {
    for (const m of String(text ?? "").matchAll(re)) {
      const wd = DAYS.findIndex((d) => d.startsWith(m[1].toLowerCase().slice(0, 3)));
      const dayStr = form === 0 ? m[2] : m[3], monStr = form === 0 ? m[3] : m[2];
      const mi = MONTHS.findIndex((x) => x.startsWith(monStr.toLowerCase().slice(0, 3)));
      if (wd < 0 || mi < 0) continue;
      const y = m[4] ? +m[4] : year;
      out.push({ text: m[0], weekday: wd, day: +dayStr, month: mi, year: y });
    }
  });
  return out;
}

export function checkDates({ items, year = null, where }) {
  const out = [];
  let seen = 0;
  for (const t of texts(items)) for (const d of findDates(t.text, year)) {
    seen++;
    if (!d.year) { out.push(skip("C9", `${where}: "${d.text}" names a weekday but no year; pass the year to lint to check it`)); continue; }
    const date = new Date(Date.UTC(d.year, d.month, d.day));
    if (date.getUTCMonth() !== d.month) out.push(fail("C9", `${where} ${q(t)}`, `${where}: "${d.text}": ${cap(MONTHS[d.month])} has no day ${d.day} in ${d.year}`, { fix: "correct the date" }));
    else if (date.getUTCDay() !== d.weekday) out.push(fail("C9", `${where} ${q(t)}`, `${where}: ${q(t)} names ${cap(DAYS[d.weekday])}, but ${d.day} ${cap(MONTHS[d.month])} ${d.year} is a ${cap(DAYS[date.getUTCDay()])}`, { fix: `say ${cap(DAYS[date.getUTCDay()])}, or check the date with the user` }));
  }
  if (out.length) return out;
  return [seen ? pass("C9", { where }) : skip("C9", "no dates with a weekday")];
}

// ---------------------------------------------------------------- C10 fonts loaded

const famKey = (f) => String(f ?? "").split(",")[0].replace(/["']/g, "").trim().toLowerCase();

/** item.font: the intended family; item.family: the computed one; item.fontsOk: document.fonts.check; item.missing: glyphs drawn by a fallback. */
export function checkFonts({ items, where }) {
  const out = [];
  let checked = 0;
  for (const t of texts(items)) {
    if (t.font == null && t.fontsOk == null && t.missing == null) continue;
    checked++;
    if (t.font && t.family && famKey(t.font) !== famKey(t.family)) out.push(fail("C10", `${where} ${q(t)}`, `${where}: ${q(t)} is set in ${famKey(t.family)} instead of ${famKey(t.font)}`, { fix: "load the intended font before rendering" }));
    else if (t.fontsOk === false) out.push(fail("C10", `${where} ${q(t)}`, `${where}: ${q(t)}: the font ${famKey(t.font ?? t.family)} was not loaded when the frame was taken`, { fix: "wait for document.fonts.ready and the font files before rendering" }));
    if (t.missing?.length) out.push(fail("C10", `${where} ${q(t)}`, `${where}: ${q(t)} has characters the font can't draw (${t.missing.slice(0, 8).map((c) => JSON.stringify(c)).join(" ")}); they fall back to a system font`, { value: t.missing.join(""), fix: "rewrite those characters or use a font that has them" }));
  }
  if (out.length) return out;
  return [checked ? pass("C10", { where }) : skip("C10", "no font information in the probe")];
}

// ---------------------------------------------------------------- C12 brand

/** Clear space around the logo in probe units, from brand.logo.clearSpace and the logo's placed box. */
export function clearSpace(logoBrand, item) {
  const h = item.y1 - item.y0, w = item.x1 - item.x0;
  const cs = logoBrand?.clearSpace ?? "auto";
  if (cs === "cap-height") return h * 0.5;
  if (cs === "quarter") return Math.max(w, h) * 0.25;
  if (cs && typeof cs === "object" && cs.share) return h * cs.share;
  if (cs && typeof cs === "object" && cs.units && logoBrand?.height) return (cs.units / logoBrand.height) * h;
  return h * 0.25;
}

export function checkBrand({ items, brand, uses = [], scale = 1, where }) {
  if (!brand) return [skip("C12", "no brand.json in use")];
  const out = [];
  const L = brand.logo;
  for (const lg of arts(items).filter(isLogo)) {
    const px = Math.max(lg.x1 - lg.x0, lg.y1 - lg.y0) * scale;
    if (L?.minSize?.px && px + 0.5 < L.minSize.px) out.push(fail("C12", `${where} the logo`, `${where}: the logo is ${Math.round(px)} px across, below the brand's minimum of ${L.minSize.px} px; make it larger`, { value: Math.round(px), limit: L.minSize.px, fix: "place the logo larger" }));
    const cs = clearSpace(L, lg);
    const zone = { x0: lg.x0 - cs, y0: lg.y0 - cs, x1: lg.x1 + cs, y1: lg.y1 + cs };
    for (const o of items.filter((i) => i !== lg && (i.kind === "text" || (i.kind === "art" && !i.under && !isLogo(i))))) {
      if (overlap(o, zone, 0.5)) out.push(fail("C12", `${where} the logo`, `${where}: ${o.kind === "text" ? q(o) : `the ${o.name ?? "artwork"}`} is inside the logo's clear space (${Math.round(cs)} px around it); give the logo room`, { fix: "move it away from the logo" }));
    }
  }
  const all = texts(items).map((t) => String(t.text)).join("\n");
  const norm = (s) => s.replace(/\s+/g, " ").trim().toLowerCase();
  if (uses.some((u) => brand.legal?.requiredOn?.includes(u))) {
    for (const k of ["copyright", "trademark", "disclaimer"]) {
      const line = brand.legal[k];
      if (line && !norm(all).includes(norm(line))) out.push(fail("C12", `${where} legal`, `${where}: the brand's ${k} line ("${line}") is required on ${uses.filter((u) => brand.legal.requiredOn.includes(u)).join(", ")} but is not on it`, { fix: `add the ${k} line` }));
    }
  }
  for (const w of brand.voice?.avoidWords ?? []) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRe(w)}(?=$|[^\\p{L}\\p{N}])`, "iu");
    const hit = texts(items).find((t) => re.test(String(t.text)));
    if (hit) out.push(fail("C12", `${where} ${q(hit)}`, `${where}: ${q(hit)} uses "${w}", a word the brand avoids; reword it`, { value: w, fix: "reword without it" }));
  }
  return out.length ? out : [pass("C12", { where })];
}

// ---------------------------------------------------------------- C6 frozen frames

/**
 * Runs where the picture holds still (flat-explainer-film's constants): two samples are "still" when fewer
 * than 0.15% of the thumbnail's pixels change by more than 6 levels. thumbs = [{ t, px }]. Returns [[a, b]].
 */
export function stillRuns(thumbs, { frac = 0.0015, level = 6 } = {}) {
  const runs = [];
  let start = null;
  for (let i = 1; i < thumbs.length; i++) {
    const a = thumbs[i - 1].px, b = thumbs[i].px;
    let n = 0;
    for (let k = 0; k < a.length; k++) if (Math.abs(a[k] - b[k]) > level) n++;
    const still = n / a.length < frac;
    if (still && start == null) start = thumbs[i - 1].t;
    if ((!still || i === thumbs.length - 1) && start != null) { runs.push([start, still ? thumbs[i].t : thumbs[i - 1].t]); start = null; }
  }
  return runs;
}

/** Holds longer than maxHold fail, except the part inside a declared final hold at the end. */
export function checkFrozen({ runs, duration, finalHold = 0, maxHold = 2.5, where }) {
  const out = [];
  const endHold = duration != null && finalHold > 0 ? duration - finalHold - 0.3 : Infinity;
  let longest = 0;
  for (const [a, b0] of runs) {
    const b = b0 ?? duration ?? a;
    const counted = Math.min(b, endHold) - a;
    longest = Math.max(longest, counted);
    if (counted > maxHold) out.push(fail("C6", `${where} ${a.toFixed(1)}-${b.toFixed(1)} s`, `${where}: the picture holds still from ${a.toFixed(1)} to ${b.toFixed(1)} s (${(b - a).toFixed(1)} s, max ${maxHold} s)${finalHold ? "" : "; if this is the closing hold, declare it as finalHold"}`, { value: +(b - a).toFixed(1), limit: maxHold, fix: "add motion, shorten the hold, or split the scene" }));
  }
  return out.length ? out : [pass("C6", { value: `${Math.max(0, longest).toFixed(1)} s longest hold`, where })];
}

// ---------------------------------------------------------------- C7 loudness

/** Integrated loudness -14 LUFS +-1 and true peak at or below -1 dBTP. */
export function checkLoudness({ integrated, truePeak, target = -14, tolerance = 1, maxPeak = -1, where }) {
  const out = [];
  if (integrated === -Infinity) return [fail("C7", where, `${where}: the audio track is silent`, { fix: "add the sound, or render without an audio track" })];
  if (Math.abs(integrated - target) > tolerance) out.push(fail("C7", where, `${where}: loudness is ${integrated.toFixed(1)} LUFS; it should be ${target} LUFS (within ${tolerance})`, { value: integrated, limit: target, fix: `normalise to ${target} LUFS` }));
  if (truePeak != null && truePeak > maxPeak) out.push(fail("C7", where, `${where}: true peak is ${truePeak.toFixed(1)} dBTP, above ${maxPeak} dBTP`, { value: truePeak, limit: maxPeak, fix: "add a true-peak limiter at -1 dBTP" }));
  return out.length ? out : [pass("C7", { value: `${integrated.toFixed(1)} LUFS`, where })];
}

export { hexOf, hexToOklch, contrast };
