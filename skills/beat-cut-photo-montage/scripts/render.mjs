// Renderer: joins the planner, the text timeline, layouts, sound and pictures into a film, one format at a time.
//   prepare(spec, dir, { work, formats }) → ctx: beats, plan, sections and texts (timeline.mjs), the
//     layout of each section, pictures, and per format the text sizes and places, each picture's place
//     and one tone per text span (contrast.mjs, from the source pixels); warnings, errors (never renders a frame)
//   render(spec, dir, { format, out, preview, prepared }) → { mp4, cutFrames, probes, contactSheet, sections, texts, tones, ... }
// Frames come from Chrome (stage.html) as JPEG and go straight into ffmpeg with the soundtrack.
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { FORMATS, stageFor, stageOfLine } from "./geometry.mjs";
import { PALETTES, ROLES } from "./palettes.mjs";
import { STYLES, fontsOf as fontsOfStyle } from "./styles.mjs";
import { MontageError, validate } from "./spec.mjs";
import { planCuts, assignPictures } from "./rhythm.mjs";
import { buildTimeline } from "./timeline.mjs";
import { chooseLayouts, layoutBox } from "./layouts.mjs";
import { allPaper, boxSamples, colourRatio, darkerOf, DIM_LEVELS_LARGE, dimColour, gateOf, MIN_RATIO, pushAmount, resolveTones, toneRatio } from "./contrast.mjs";
import { topInset } from "./platform.mjs";
import { anchorSection, facesFor, fitSizes, HEADLINE_ROLES, lineOptions, PORTRAIT_KNOCKOUT, placeTexts, plateBox, regionIndex, shownText } from "./frameplan.mjs";
import { bedBeats, songBeats, writeSoundtrack } from "./sound.mjs";
import { prepPhoto, readRgba, focusPoint, placeInBox, topBandCrop, pictureChecks, pickClipIn, extractClip, coverBox } from "./pictures.mjs";
import { imageSize } from "./sketo-lint/png.mjs";
import { loudness } from "./sketo-lint/media.mjs";
import { analyseLogo } from "./brand.mjs";
import { hexToOklch } from "./sketo-lint/color.mjs";
import { loadMotifs } from "./motifs.mjs";

export const FPS = 30;
export const DEFAULT_LENGTH = 20; // seconds, when montage.json has no length
export const DEFAULT_BED = "pulse";
const HERE = import.meta.dirname;
const STAGE_URL = pathToFileURL(join(HERE, "stage.html")).href;
const FOCUS_W = 96; // focus point is found on a 96 px wide copy
const SHEET_W = 320; // contact sheet tile width
const SAMPLE_PAD = 8; // contrast is measured over the text box plus this many px around it

// What a signal must clean up: Chromes running, the encoder, and a half-written film (the .tmp.mp4).
const live = { chromes: new Set(), ffmpeg: null, partial: null };

/** End every Chrome and encoder this process started and delete a half-written film. Synchronous. */
export function abortSync() {
  for (const c of live.chromes) removeProfileSync(c.proc, c.profile);
  live.chromes.clear();
  if (live.ffmpeg) { try { live.ffmpeg.kill("SIGKILL"); } catch {} }
  if (live.partial) rmSync(live.partial, { force: true });
}

/**
 * On SIGINT / SIGTERM: abortSync(), then cleanup() (e.g. remove the work dir), then exit 130 / 143.
 * Install before launching Chrome, so chrome.mjs leaves the exit to this handler. Returns uninstall.
 */
export function onSignals(cleanup) {
  const handler = (sig) => {
    abortSync();
    try { cleanup(); } catch {}
    process.exit(sig === "SIGINT" ? 130 : 143);
  };
  process.on("SIGINT", handler);
  process.on("SIGTERM", handler);
  return () => { process.off("SIGINT", handler); process.off("SIGTERM", handler); };
}

export async function openStage(profile, W, H) {
  const chrome = findChrome();
  if (!chrome) throw new MontageError("Chrome was not found. Install Google Chrome or set CHROME_PATH.");
  const b = await launch({ chrome, profile, width: W, height: H, scale: 1, extraArgs: ["--allow-file-access-from-files"] });
  const entry = { proc: b.proc, profile };
  live.chromes.add(entry);
  const s = b.session;
  await s.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await s.send("Page.enable");
  const loaded = new Promise((r) => s.on("Page.loadEventFired", r));
  await s.send("Page.navigate", { url: STAGE_URL });
  await loaded;
  return {
    session: s,
    close() {
      if (!live.chromes.has(entry)) return;
      live.chromes.delete(entry);
      b.close();
      removeProfileSync(b.proc, profile);
    },
  };
}

/**
 * The faces the film's text is set in, as the page loads them: display (the title), anchor (display;
 * the italic face for warm), word (a title or last phrase cut out of the picture: the style's heavy
 * knockout face), caption (captions; small caps when the style has them) and captionPlain (the endLine
 * and cta, and captions too small for small caps). A brand or hand-picked display font is set at
 * weight 400 and never in italics (its italic face is not known); it does not replace the word face.
 */
export function facesOf(style, fonts) {
  const own = !fonts.display.brand && fonts.display.family === style.display.family;
  const display = { family: fonts.display.family, url: fonts.display.brand ? fonts.display.url : null, weight: own ? style.display.weight : 400, stretch: fonts.display.stretch, italic: false };
  const caption = { family: fonts.caption.family, url: null, weight: style.caption.weight, stretch: 100, italic: false, smallCaps: Boolean(style.caption.smallCaps) };
  return {
    display,
    anchor: { ...display, italic: own && Boolean(style.display.italicAnchor) },
    word: { family: style.word.family, url: null, weight: style.word.weight, stretch: style.word.stretch, italic: false },
    caption,
    captionPlain: { ...caption, smallCaps: false },
  };
}

/** Width at 100 px of each { face, text }, measured in Chrome in the faces the stage draws with. */
export async function measureTexts({ faces, items, work }) {
  if (!items.length) return [];
  const page = await openStage(join(work, "chrome-measure"), 1920, 1080);
  try {
    return (await page.session.evaluate(`measure(${JSON.stringify({ faces, items })})`)).widths;
  } finally {
    page.close();
  }
}

/** The strings a film's texts may be drawn as (headlines: one line or any two-line split). */
function textItems(texts) {
  const seen = new Set(), items = [];
  for (const t of texts) {
    const strings = HEADLINE_ROLES.has(t.role) ? [...new Set(lineOptions(t.shown, PORTRAIT_KNOCKOUT.lines).flat())] : [t.shown];
    for (const face of facesFor(t.role)) for (const text of strings) {
      const key = `${face}\u0000${text}`;
      if (!seen.has(key)) { seen.add(key); items.push({ face, text }); }
    }
  }
  return items;
}

/**
 * Text sizes for every role, per format, measured in Chrome before any frame (frameplan.mjs has the
 * rules: shrink to fit, never under 60% of the rule, otherwise refuse naming the text and format; a
 * title wraps to at most 2 lines).
 * texts: timeline texts with `shown`; layouts: { title, body, flash, end }.
 * Returns { sizes: { [format]: ... }, width(face, text), warnings, errors }.
 */
export async function fitWords({ faces, style, texts, layouts, frame = "arc", formats, work, anchorAt = "body" }) {
  const items = textItems(texts);
  const widths = await measureTexts({ faces, items, work });
  const map = new Map(items.map((it, k) => [`${it.face}\u0000${it.text}`, widths[k]]));
  const width = (face, text) => {
    const w = map.get(`${face}\u0000${text}`);
    if (w === undefined) throw new Error(`no width measured for ${face} "${text}"`);
    return w;
  };
  const st = typeof style === "string" ? STYLES[style] : style;
  const sizes = {}, warnings = [], errors = [];
  const sectionNames = [...new Set(texts.map((t) => t.section))];
  for (const format of formats) {
    const [W, H] = FORMATS[format];
    const lbs = {};
    for (const name of new Set([...sectionNames, "body", "end", anchorAt])) if (layouts[name]) lbs[name] = layoutBox(format, layouts[name], frame, { slot: name });
    const f = fitSizes({ format, W, H, style: st, texts, layouts, lbs, width, anchorAt });
    warnings.push(...f.warnings);
    errors.push(...f.errors);
    if (!f.errors.length) sizes[format] = f.sizes;
  }
  return { sizes, width, warnings, errors };
}

const SLUG_MAX = 60; // file names stay well under the 255-byte limit with the format tag and suffixes

/** Kebab-case name for output files, from the topic: at most 60 characters, cut at a word where it can be. */
export function slugOf(topic) {
  let s = String(topic ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (s.length > SLUG_MAX) {
    const cut = s.slice(0, SLUG_MAX + 1);
    const at = cut.lastIndexOf("-");
    s = (at > SLUG_MAX / 2 ? cut.slice(0, at) : cut.slice(0, SLUG_MAX)).replace(/-+$/, "");
  }
  return s || "montage";
}
export const formatTag = (format) => format.replace(":", "x");

/** Ids of the motifs registered in motifs/*.js (loaded in a sandbox, as the page would). */
export function motifIds() {
  return new Set(loadMotifs().list().map((d) => d.id));
}

export function paletteOf(spec) {
  if (typeof spec.palette === "string") return { ...PALETTES[spec.palette] };
  const p = { ...spec.palette };
  p.dark = hexToOklch(p.ground)[0] < 0.5;
  return p;
}

/** The words' faces, as the page loads them: the style's display face (or the brand/explicit font) and its caption face. */
export function fontsOf(spec, style, dir = ".") {
  try {
    return fontsOfStyle(spec, style, dir);
  } catch (e) {
    throw new MontageError(e.message);
  }
}

export { PLATFORM, topInset } from "./platform.mjs";

const LOGO_H = 0.06; // logo height, share of the frame height
const LOGO_SMALL = 0.04; // the smaller try when the first size meets the words
const LOGO_MAX_W = 0.4; // and at most this share of the width

/**
 * Where the end-shot logo sits: centred at the top safe edge, or lower when `top` (share of H) asks for it.
 * aspect = width / height; minPx from the brand.
 */
export function logoBox(stage, { aspect, minPx = null, share = LOGO_H, top = 0 }) {
  let h = Math.round(share * stage.H);
  let w = h * aspect;
  if (w > LOGO_MAX_W * stage.W) { w = LOGO_MAX_W * stage.W; h = w / aspect; }
  if (minPx && w < minPx) { w = minPx; h = w / aspect; }
  w = Math.round(w); h = Math.round(h);
  // stage.left: a left-aligned end block (the landscape porthole end) puts the logo at its left edge
  return { x: Math.round(stage.left ?? stage.cx - w / 2), y: Math.max(stage.safe.y0, Math.ceil(top * stage.H)), w, h };
}

/** The two logo sizes the page tries (6%, then 4% of H), below the format's platform top inset. */
export function logoBoxes(stage, format, logo) {
  return [LOGO_H, LOGO_SMALL].map((share) => logoBox(stage, { ...logo, share, top: topInset(format) }));
}

const fail = (ctx, e) => {
  if (e instanceof MontageError) ctx.errors.push(e.message);
  else throw e;
};

const HEADLINE_OF = { title: "title", end: "anchor" }; // what a `word` section cuts out of its picture

/**
 * Everything before the first frame: beats, the cut plan, picture assignment, the text timeline, the
 * layout of each section, photo prep, clip extraction, and per format (formats, default spec.formats)
 * the text sizes and places, the picture places, the picture checks and one tone per text span.
 * Input problems land in ctx.errors (never thrown); layout fallbacks are warnings.
 */
export async function prepare(spec, dir, { work, formats, logoMinPx: minPx = null, logoVariants = [] } = {}) {
  const ctx = { spec, dir, work, warnings: [], errors: [], plan: null, sources: [], frames: {} };
  const v = validate(spec);
  ctx.errors.push(...v.errors);
  ctx.warnings.push(...v.warnings);
  if (ctx.errors.length) return ctx;
  formats = formats ?? spec.formats;

  ctx.pal = paletteOf(spec);
  ctx.styleName = spec.style ?? "editorial";
  ctx.style = STYLES[ctx.styleName];
  try {
    ctx.fonts = fontsOf(spec, ctx.styleName, dir);
    ctx.font = ctx.fonts.display.family;
    ctx.faces = facesOf(ctx.style, ctx.fonts);
  } catch (e) {
    fail(ctx, e);
    return ctx;
  }
  if (spec.logo) {
    const file = resolve(dir, spec.logo);
    if (!existsSync(file)) { ctx.errors.push(`logo ${spec.logo} not found`); return ctx; }
    try {
      const a = analyseLogo(file);
      if (!a.width || !a.height) ctx.warnings.push(`${spec.logo} has no width and height or viewBox, so it is placed as if it were 3:1`);
      ctx.logo = { file, url: pathToFileURL(file).href, aspect: a.width && a.height ? a.width / a.height : 3, minPx };
    } catch (e) {
      ctx.errors.push(`logo ${spec.logo} cannot be read: ${e.message}`);
      return ctx;
    }
    // The other versions of the brand's logo (on-dark / on-light), tried when the end shot shows a picture
    // under the logo and the first one does not read there.
    ctx.logoVariants = [ctx.logo];
    for (const v of logoVariants) {
      const file = resolve(dir, v);
      if (ctx.logoVariants.some((x) => x.file === file) || !existsSync(file)) continue;
      try {
        const a = analyseLogo(file);
        ctx.logoVariants.push({ file, url: pathToFileURL(file).href, aspect: a.width && a.height ? a.width / a.height : 3, minPx });
      } catch {}
    }
  }
  ctx.length = spec.length ?? DEFAULT_LENGTH;

  // Beats: the user's song, else a built-in bed.
  try {
    if (spec.audio?.song) {
      const file = resolve(dir, spec.audio.song);
      const sb = songBeats(file, ctx.length, { rhythm: spec.rhythm });
      ctx.beats = { bpm: sb.bpm, beats: sb.beats, downbeats: sb.downbeats, beatsPerBar: sb.beatsPerBar };
      ctx.audio = { file, clip: sb.clip, bpm: sb.bpm, beatsPerBar: sb.beatsPerBar };
    } else {
      const bed = spec.audio?.bed ?? DEFAULT_BED;
      ctx.beats = bedBeats(bed, ctx.length);
      ctx.audio = { bed };
    }
  } catch (e) {
    fail(ctx, e);
    return ctx;
  }
  const sfx = spec.sfx ?? "auto";
  ctx.sfx = sfx === "auto" ? Boolean(ctx.audio.bed) : sfx === true || sfx === "on";

  const plan = planCuts({ ...ctx.beats, length: ctx.length, rhythm: spec.rhythm, fps: FPS });
  ctx.errors.push(...plan.errors);
  if (plan.errors.length) return ctx;
  ctx.plan = plan;

  const assigned = assignPictures(plan.shots, spec.shots, { fill: spec.fill });
  ctx.errors.push(...assigned.errors);
  ctx.warnings.push(...assigned.warnings);
  if (assigned.errors.length) return ctx;

  // Text: sections and spans, captions from each shot's picture.
  const tl = buildTimeline({
    shots: plan.shots, downbeats: ctx.beats.downbeats, beats: ctx.beats.beats, beatsPerBar: ctx.beats.beatsPerBar ?? 4, fps: FPS,
    title: spec.title ?? spec.topic, words: spec.words ?? [], captions: assigned.sources.map((s) => s.ref.caption),
    endLine: spec.endLine, cta: spec.cta,
  });
  ctx.errors.push(...tl.errors);
  if (tl.errors.length) return ctx;

  // Layouts, after the pictures are assigned. A `word` section with no title or phrase to cut the
  // picture out with shows the picture full.
  let chosen;
  try {
    chosen = chooseLayouts({ sections: tl.sections, sources: assigned.sources, style: ctx.styleName, layouts: spec.layouts ?? "auto", frame: spec.frame });
  } catch (e) {
    ctx.errors.push(e.message);
    return ctx;
  }
  ctx.layouts = { ...chosen.bySection };
  const notes = [...chosen.notes];
  for (const sec of tl.sections) {
    if (ctx.layouts[sec.name] !== "word") continue;
    const role = HEADLINE_OF[sec.name];
    if (!tl.texts.some((t) => t.role === role && t.startFrame < sec.endFrame && t.endFrame > sec.startFrame)) {
      notes.push(`${sec.name}: word needs a ${role === "title" ? "title" : "last phrase"} to show the picture through; using full`);
      ctx.layouts[sec.name] = "full";
    }
  }
  ctx.layoutNotes = notes;
  ctx.warnings.push(...notes.map((n) => (n.startsWith("every section") ? `layouts: ${n}` : `layout ${n}`)));
  ctx.sections = tl.sections.map((s) => ({ ...s, layout: ctx.layouts[s.name] }));
  ctx.anchorAt = anchorSection(ctx.layouts, ctx.sections.map((s) => s.name));
  ctx.sectionOfShot = [];
  ctx.sections.forEach((s, k) => { for (const i of s.shotIdx) ctx.sectionOfShot[i] = k; });
  ctx.texts = tl.texts.map((t) => ({ ...t, shown: shownText(t.role, t.text, ctx.style) }));

  // Resolve each shot's picture. Photos are prepared once per file; clips once per shot.
  const known = motifIds();
  const photos = new Map();
  const focusOf = async (path, w, h) => {
    const fw = Math.min(FOCUS_W, w), fh = Math.max(1, Math.round((fw * h) / w));
    return focusPoint(await readRgba(path, { w: fw, h: fh }), fw, fh);
  };
  for (const [i, shot] of plan.shots.entries()) {
    const { ref, repeat } = assigned.sources[i];
    const edge = ref.edge === "rule" ? "rule" : null;
    try {
      if (ref.motif !== undefined) {
        if (!known.has(ref.motif)) throw new MontageError(`motif "${ref.motif}" is not drawn by any motifs/*.js file. Pick an id from assets/library.json.`);
        ctx.sources.push({ kind: "motif", id: ref.motif, seed: ref.seed ?? i, edge, ref, repeat });
      } else if (ref.photo !== undefined) {
        const file = resolve(dir, ref.photo);
        if (!photos.has(file)) {
          const p = await prepPhoto(file, join(work, "photos"));
          photos.set(file, { ...p, autoFocus: await focusOf(p.path, p.w, p.h) });
        }
        const p = photos.get(file);
        ctx.sources.push({ kind: "photo", file, path: p.path, w: p.w, h: p.h, focus: ref.focus ?? p.autoFocus, zoom: ref.zoom ?? 1, edge, ref, repeat });
      } else {
        const file = resolve(dir, ref.clip);
        const seconds = (shot.endFrame - shot.startFrame) / FPS;
        const inT = ref.in ?? (await pickClipIn(file, seconds));
        const regions = formats.map((f) => shotRegion(ctx, f, i));
        const cover = coverBox(formats, spec.frame, ref.zoom ?? 1, regions);
        const { frames, short, have } = await extractClip(file, inT, seconds, FPS, join(work, `clip-${i}`), { cover });
        if (short) ctx.warnings.push(`${ref.clip} is too short for its shot: from ${inT.toFixed(2)} s it has ${have.toFixed(2)} s; the shot needs ${seconds.toFixed(2)} s, so its last frame holds. Set an earlier "in" or use a longer clip.`);
        const size = imageSize(readFileSync(frames[0]));
        const focus = ref.focus ?? (await focusOf(frames[0], size.width, size.height));
        ctx.sources.push({ kind: "frames", file, frames, in: inT, w: size.width, h: size.height, focus, zoom: ref.zoom ?? 1, edge, ref, repeat });
      }
    } catch (e) {
      fail(ctx, e);
      ctx.sources.push(null);
    }
  }
  if (ctx.errors.length) return ctx;

  // Text sizes in every format, measured once.
  const fit = await fitWords({ faces: ctx.faces, style: ctx.style, texts: ctx.texts, layouts: ctx.layouts, frame: spec.frame, formats, work, anchorAt: ctx.anchorAt });
  ctx.fit = fit.sizes;
  ctx.width = fit.width;
  ctx.errors.push(...fit.errors);
  ctx.warnings.push(...fit.warnings);
  if (fit.errors.length) return ctx;
  if (ctx.logo) {
    const colours = await logoColours(ctx.logoVariants.map((v) => v.file), work);
    ctx.logoVariants.forEach((v, k) => (v.colour = colours[k] ?? "#000000"));
  }

  for (const format of formats) {
    await prepareFormat(ctx, format);
    if (ctx.errors.length) return ctx;
  }
  checkPictures(ctx, formats);
  await pictureEdges(ctx, formats);
  return ctx;
}

/** The layoutBox of every section the film has, in one format. */
function sectionBoxes(ctx, format) {
  const lbs = {};
  for (const s of ctx.sections) lbs[s.name] = layoutBox(format, s.layout, ctx.spec.frame, { slot: s.name });
  return lbs;
}

/** The frame region (x, y, w, h) shot i's picture fills in `format`. */
function shotRegion(ctx, format, i) {
  const sec = ctx.sections[ctx.sectionOfShot[i]];
  const lb = layoutBox(format, sec.layout, ctx.spec.frame, { slot: sec.name });
  return lb.pictures[regionIndex(sec.layout, sec, i)];
}

/** Cover `region` with a source's picture: under a line or in a porthole the focus goes a quarter of the way down the region (as before layouts), elsewhere to its centre. */
function placeSource(src, region, layout, lb) {
  const target = lb.line ? [lb.line.cx, lb.line.crestY + 0.25 * (lb.H - lb.line.crestY)] : undefined;
  return placeInBox(region, src.w, src.h, { focus: src.focus, zoom: src.zoom, file: src.ref.photo ?? src.ref.clip, target });
}

const boxOf = (r) => ({ x: r.x, y: r.y, w: r.w, h: r.h });

/** Where each shot's picture sits in one format: region index, region, placement, push-in. */
function placePictures(ctx, format, lbs) {
  return ctx.sources.map((src, i) => {
    const sec = ctx.sections[ctx.sectionOfShot[i]];
    const r = regionIndex(sec.layout, sec, i);
    const region = boxOf(lbs[sec.name].pictures[r]);
    if (src.kind === "motif") return { r, region, layout: sec.layout };
    // Stills push in about the region's centre (as contrast.mjs samples them); flashes, clips and split halves hold still.
    const push = src.kind === "photo" && ctx.plan.shots[i].kind !== "flash" && sec.layout !== "split";
    return { r, region, layout: sec.layout, placed: placeSource(src, region, sec.layout, lbs[sec.name]), push };
  });
}

/**
 * Split sections: what region B shows while the section's first shot runs (region A has it): the
 * picture just before the section, held, so the first odd cut changes B. A motif before it, or no shot,
 * leaves the first shot's picture in both halves. { [section name]: { shot, region, placed } }.
 */
function splitLeads(ctx, lbs) {
  const leads = {};
  for (const sec of ctx.sections) {
    if (sec.layout !== "split") continue;
    const before = sec.shotIdx[0] - 1;
    const shot = before >= 0 && ctx.sources[before].kind !== "motif" ? before : sec.shotIdx[0];
    const region = boxOf(lbs[sec.name].pictures[1]);
    leads[sec.name] = { shot, region, placed: placeSource(ctx.sources[shot], region, "split", lbs[sec.name]) };
  }
  return leads;
}

/**
 * One format's text sizes (from ctx.fit, measured now when this format was not prepared), text places,
 * picture places and tones, into ctx.frames[format]. Errors land in ctx.errors.
 */
export async function prepareFormat(ctx, format) {
  if (!ctx.fit[format]) {
    const fit = await fitWords({ faces: ctx.faces, style: ctx.style, texts: ctx.texts, layouts: ctx.layouts, frame: ctx.spec.frame, formats: [format], work: ctx.work, anchorAt: ctx.anchorAt });
    ctx.errors.push(...fit.errors);
    ctx.warnings.push(...fit.warnings);
    if (fit.errors.length) return;
    ctx.fit[format] = fit.sizes[format];
    ctx.width ??= fit.width;
  }
  const lbs = sectionBoxes(ctx, format);
  const sizes = ctx.fit[format];
  const placed = placeTexts({ style: ctx.style, texts: ctx.texts, layouts: ctx.layouts, lbs, sizes, width: ctx.width, sections: ctx.sections, anchorAt: ctx.anchorAt });
  const places = placePictures(ctx, format, lbs);
  const fr = { format, lbs, sizes, placed, places, leads: splitLeads(ctx, lbs), tones: [], shotDims: [] };
  const sampler = makeSampler(ctx, fr);
  const { tones, shotDims, spans } = await decideTones(ctx, fr, sampler);
  Object.assign(fr, { tones, shotDims, spans });
  await decideLogo(ctx, fr, sampler);
  ctx.frames[format] = fr;
}

const grow = (r, d) => ({ x0: r.x0 - d, y0: r.y0 - d, x1: r.x1 + d, y1: r.y1 + d });
const meet = (r, b) => {
  const x0 = Math.max(r.x0, b.x), y0 = Math.max(r.y0, b.y), x1 = Math.min(r.x1, b.x + b.w), y1 = Math.min(r.y1, b.y + b.h);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
};
const area = (r) => (r ? r.w * r.h : 0);
const parseRgb = (hex) => hex.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
/** A flat sample: these colours, the same number of pixels each. */
const flat = (hexes) => {
  const out = new Uint8Array(hexes.length * 4 * 16);
  for (let k = 0; k < hexes.length * 16; k++) out.set([...parseRgb(hexes[Math.floor(k / 16)]), 255], k * 4);
  return out;
};

/** The pictures on screen during shot i: [{ shot, region, placed }] (split: both halves, see splitPair). */
function onScreen(ctx, fr, i) {
  const sec = ctx.sections[ctx.sectionOfShot[i]];
  const own = (k) => ({ shot: k, region: fr.places[k].region, placed: fr.places[k].placed, push: fr.places[k].push });
  if (sec.layout !== "split") return [own(i)];
  const [a, b] = splitPair(sec.shotIdx, i);
  return [own(a), b === null ? { ...fr.leads[sec.name], push: false } : own(b)];
}

/**
 * Split: the shots regions A and B show while shot k runs. A takes the even places in the section and B
 * the odd ones, each holding its last picture; while the first shot runs B is null (it shows the
 * section's lead, see splitLeads), so every cut changes one half. stage.js has the same function.
 */
export function splitPair(list, k) {
  const j = list.indexOf(k);
  return [list[j - (j % 2)], j === 0 ? null : list[j % 2 ? j : j - 1]];
}

/** Under a line or in a porthole, which frame points are picture (the rest is paper); null elsewhere. */
export function pictureMask(lb) {
  const L = lb.line;
  if (!L) return null;
  if (L.shape === "porthole") return (x, y) => (x - L.cx) ** 2 + (y - L.cy) ** 2 <= L.R ** 2;
  if (L.shape === "horizon") return (x, y) => y >= L.crestY;
  return (x, y) => Math.abs(x - L.cx) <= L.R && y >= L.cy - Math.sqrt(L.R ** 2 - (x - L.cx) ** 2);
}

/** Share of box (x, y, w, h) inside mask, on a 48 x 48 grid of cell centres. */
function maskShare(box, mask) {
  const n = 48;
  let k = 0;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (mask(box.x + ((i + 0.5) * box.w) / n, box.y + ((j + 0.5) * box.h) / n)) k++;
  return k / (n * n);
}

/** The pixels of a boxSamples sample (with .frame) in frame rows [y0, y1) and, with a mask, inside it. */
function bandPixels(s, y0, y1, mask) {
  const f = s.frame, fh = f.y1 - f.y0, fw = f.x1 - f.x0;
  const r0 = Math.max(0, Math.floor(((y0 - f.y0) / fh) * f.oh)), r1 = Math.min(f.oh, Math.ceil(((y1 - f.y0) / fh) * f.oh));
  if (r1 <= r0) return new Uint8Array(0);
  if (!mask) return s.subarray(r0 * f.ow * 4, r1 * f.ow * 4);
  const keep = [];
  for (let y = r0; y < r1; y++) for (let x = 0; x < f.ow; x++) if (mask(f.x0 + ((x + 0.5) * fw) / f.ow, f.y0 + ((y + 0.5) * fh) / f.oh)) keep.push(y * f.ow + x);
  const out = new Uint8Array(keep.length * 4);
  keep.forEach((p, k) => out.set(s.subarray(p * 4, p * 4 + 4), k * 4));
  return out;
}

// The text's glyphs fill only part of its box (no caps or descenders in "more to"), and a 10th percentile
// over a larger box can be milder than over the ink. So the box is judged whole and in bands of 50% and
// 70% of its height at its top, middle and bottom; the worst counts.
const BANDS = [[1, 0], ...[0.5, 0.7].flatMap((h) => [0, 0.5, 1].map((at) => [h, at]))];

/**
 * What lies under a box on one shot, as contrast samples (see textSamples): sampler(rect, i, { rise, glyph })
 * for frame rect { x0, y0, x1, y1 } on shot i. rise: px the style's rise starts the text below its place;
 * glyph: the box is a title or phrase cut out of a `word` section's picture (no samples: it is the picture).
 * The box is grown by 8 px; stills are read at both push-in ends, clips at start, middle and end, motifs and
 * the paper as flat colours; under a line or in a porthole only the picture inside the line counts as picture.
 */
function makeSampler(ctx, fr) {
  const { pal } = ctx;
  const cache = new Map();
  const ground = Object.assign(flat([pal.ground]), { paper: true });
  const motif = flat(ROLES.map((r) => pal[r]));
  // One sample per moment of the shot (push-in ends, clip start / middle / end): the pictures and the
  // paper under the box, each in proportion to the area it covers, so a sliver of picture under a line
  // weighs as a sliver. Paper pixels come last (paperFrom) and are not under a dim layer.
  const PIXELS = 4000;
  const take = (arr, n) => {
    const d = arr.data ?? arr, m = d.length >> 2, out = new Uint8Array(n * 4);
    if (!m) return new Uint8Array(0);
    for (let k = 0; k < n; k++) { const j = Math.min(m - 1, Math.floor(((k + 0.5) * m) / n)); out.set(d.subarray(j * 4, j * 4 + 4), k * 4); }
    return out;
  };
  return async (r, i, { rise = 0, glyph = false } = {}) => {
    const sec = ctx.sections[ctx.sectionOfShot[i]];
    if (sec.layout === "word") return glyph ? [] : [ground];
    const mask = pictureMask(fr.lbs[sec.name]);
    const rect = grow(r, SAMPLE_PAD);
    rect.y1 += rise;
    const pieces = []; // [{ box, samples: (Uint8Array with .frame)[] | null (a motif) }]
    for (const { shot, region, placed: pp, push } of onScreen(ctx, fr, i)) {
      const box = meet(rect, region);
      if (!box) continue;
      const src = ctx.sources[shot];
      if (src.kind === "motif") { pieces.push({ box, samples: null }); continue; }
      const placed = { x: pp.x, y: pp.y, scale: pp.scale, w: src.w, h: src.h };
      const key = `${shot}|${placed.x},${placed.y},${placed.scale}|${box.x},${box.y},${box.w},${box.h}|${push}`;
      if (!cache.has(key)) {
        let s;
        // a still at both ends of its push-in: the zoom the stage ends the shot on, 1 + min(0.04, 0.02 x seconds)
        const sh = ctx.plan.shots[shot];
        if (src.kind === "photo") s = await boxSamples({ picture: src.path, placed, box, pad: 0, region, times: push ? [0, 1] : [0], push: pushAmount(sh.endFrame - sh.startFrame, FPS) });
        else {
          const f = src.frames;
          const pick = [...new Set([0, Math.floor((f.length - 1) / 2), f.length - 1])].map((k) => f[k]);
          s = await boxSamples({ picture: pick.length > 1 ? pick : pick[0], placed: pick.map(() => placed), box, pad: 0 });
        }
        cache.set(key, s);
      }
      pieces.push({ box, samples: cache.get(key) });
    }
    if (!pieces.length) return [ground];
    const out = [];
    const H = rect.y1 - rect.y0;
    for (const [h, at] of BANDS) {
      const band = { ...rect, y0: rect.y0 + at * (1 - h) * H };
      band.y1 = band.y0 + h * H;
      const whole = (band.x1 - band.x0) * (band.y1 - band.y0);
      const parts = []; // [{ area, samples: Uint8Array[] }]
      let covered = 0;
      for (const pc of pieces) {
        const sub = meet(band, pc.box);
        if (!sub) continue;
        const a = (mask ? maskShare(sub, mask) : 1) * area(sub);
        if (!a) continue;
        const samples = pc.samples ? pc.samples.map((x) => bandPixels(x, band.y0, band.y1, mask)).filter((x) => x.length) : [motif];
        if (!samples.length) continue;
        covered += a;
        parts.push({ area: a, samples });
      }
      if (!parts.length) { out.push(ground); continue; }
      const paperN = Math.round((PIXELS * Math.max(0, whole - covered)) / whole);
      const moments = Math.max(...parts.map((x) => x.samples.length));
      for (let m = 0; m < moments; m++) {
        const got = parts.map((x) => take(x.samples[Math.min(m, x.samples.length - 1)], Math.max(1, Math.round((PIXELS * x.area) / whole))));
        const n = got.reduce((acc, x) => acc + x.length, 0);
        const merged = Object.assign(new Uint8Array(n + paperN * 4), { paperFrom: n >> 2 });
        let o = 0;
        for (const x of got) { merged.set(x, o); o += x.length; }
        if (paperN) merged.set(take(ground, paperN), o);
        out.push(merged);
      }
    }
    return out;
  };
}

/**
 * Per text span, what lies under it on each of its shots (null for a title or phrase cut out of the
 * picture in a `word` section: it is the picture, so it is not judged): [{ role, shots: [{ shot, samples }] }].
 * Samples (makeSampler) of every shot under the text's box (+8 px, and as far below as the style's rise
 * starts it), whole and in bands (BANDS).
 */
async function textSamples(ctx, fr, sampler = makeSampler(ctx, fr)) {
  const rise = Math.ceil((ctx.style.rise ?? 0) * FORMATS[fr.format][1]);
  const spans = [];
  for (const [ti, t] of ctx.texts.entries()) {
    const p = fr.placed[ti], shots = [];
    for (const i of t.shotIdx) shots.push({ shot: i, samples: await sampler(p.rect, i, { rise, glyph: p.glyph }) });
    spans.push(shots.some((x) => x.samples.length) ? { role: t.role, shots } : null);
  }
  return spans;
}

/**
 * One tone per text span and one dim per shot (contrast.mjs resolveTones, over textSamples): the stage
 * lays a shot's dim over its whole picture, so every span on screen in that shot is judged under it.
 * A span no colour, dim or plate makes readable is an input error naming the text and the shot.
 * Returns { tones, shotDims }; tones[i].judged is false for a word cut out of the picture.
 */
export async function decideTones(ctx, fr, sampler) {
  const { pal } = ctx;
  const spans = await textSamples(ctx, fr, sampler);
  const res = resolveTones({ spans, pal, nShots: ctx.plan.shots.length });
  const shape = ctx.style.plate === "none" ? "bar" : ctx.style.plate;
  const tones = res.tones.map((tone, ti) => {
    const t = ctx.texts[ti];
    if (!tone) return { fill: "ink", plate: false, dim: 0, dims: {}, ratio: null, ok: true, judged: false };
    if (!tone.ok) {
      let worst = null, low = Infinity;
      for (const x of spans[ti].shots) {
        if (!x.samples.length) continue;
        const r = toneRatio({ shots: [x], tone, shotDims: res.shotDims, pal });
        if (r < low) { low = r; worst = x.shot; }
      }
      const src = ctx.sources[worst];
      const what = src.kind === "motif" ? `motif ${src.id}` : relative(ctx.dir, src.file);
      ctx.errors.push(`${fr.format}: no colour or plate makes '${t.text}' readable over shot ${worst} (${what}); choose another picture or move the text`);
    }
    return {
      fill: tone.fill, plate: tone.plate, ...(tone.plate ? { shape } : {}), dim: tone.dim, dims: tone.dims, ...(tone.dim ? { layer: tone.layer } : {}),
      ratio: Math.round(tone.ratio * 100) / 100, ok: tone.ok, judged: true,
    };
  });
  return { tones, shotDims: res.shotDims, spans };
}

/**
 * Contrast of a drawn tone over a text span's samples (the ones its tone was decided on, kept from
 * prepare: no second sampling pass), for checkTextContrast. ratioOf(i, tone, shotDims, shot?) is the worst
 * 10th-percentile contrast of text i drawn as tone ({ fill, plate }) under shotDims, over its shots or just
 * `shot`; null for a word cut out of the picture.
 */
export function toneMeter(ctx, format) {
  const fr = ctx.frames[format];
  return (i, tone, dims, shot) => {
    const sp = fr.spans[i];
    if (!sp) return null;
    const shots = shot == null ? sp.shots : sp.shots.filter((x) => x.shot === shot);
    return toneRatio({ shots, tone, shotDims: dims, pal: ctx.pal });
  };
}

/**
 * Picture checks, once per picture, over every requested format and the regions it fills there: a crop
 * that is fine in 16:9 can be enlarged too far in 9:16. The worst format is reported and named.
 */
function checkPictures(ctx, formats) {
  const worst = new Map(); // ref -> { value, fmt, message, level }
  for (const fmt of formats) {
    const fr = ctx.frames[fmt];
    ctx.sources.forEach((src, i) => {
      if (src.kind === "motif") return;
      const r = pictureChecks({ shape: fr.places[i].layout }, ctx.pal, fr.places[i].placed, null);
      for (const [level, list] of [["error", r.errors], ["warning", r.warnings]]) for (const x of list) {
        const w = worst.get(src.ref);
        if (x.code === "upscale" && (!w || x.value > w.value)) worst.set(src.ref, { ...x, level, fmt });
      }
    });
  }
  for (const up of worst.values()) (up.level === "error" ? ctx.errors : ctx.warnings).push(`${up.fmt}: ${up.message}`);
}

/** Where a picture's top meets the paper under a line or porthole, it must not blend into the paper. */
async function pictureEdges(ctx, formats) {
  const seen = new Map(); // ref -> worst edge
  for (const fmt of formats) {
    const fr = ctx.frames[fmt];
    for (const [i, src] of ctx.sources.entries()) {
      const pl = fr.places[i];
      if (src.kind === "motif" || !fr.lbs[ctx.sections[ctx.sectionOfShot[i]].name].line) continue;
      const stage = stageOfLine(fmt, fr.lbs[ctx.sections[ctx.sectionOfShot[i]].name].line);
      const band = topBandCrop(stage, pl.placed);
      const bw = Math.max(1, Math.min(256, band.w)), bh = Math.max(1, Math.round((bw * band.h) / band.w));
      const rgba = await readRgba(src.kind === "photo" ? src.path : src.frames[0], { w: bw, h: bh, crop: band });
      const r = pictureChecks(stage, ctx.pal, { ...pl.placed, upscale: 1 }, rgba);
      for (const x of r.warnings) if (x.code === "edge-blends") {
        const w = seen.get(src.ref);
        if (!w || x.value < w.value) seen.set(src.ref, { ...x, fmt });
      }
    }
  }
  for (const [ref, edge] of seen) if (ref.edge !== "rule") ctx.warnings.push(`${edge.fmt}: ${edge.message} Or set "edge": "rule" on that shot to draw a line along the edge.`);
}

export const PEAK_LIMIT = -1; // dBTP, the shared lint's C7 limit
export const PEAK_TARGET = -1.5; // where a hot film's audio is brought down to

/**
 * After the mux: measure the film's true peak (ebur128). The AAC encode can overshoot the limited WAV,
 * so if the peak is over PEAK_LIMIT the audio alone is re-encoded with gain (PEAK_TARGET - peak) dB and
 * the video stream is copied. Returns { before, after, adjusted }; a film still over the limit is left
 * for the loudness check (lint C7) to fail.
 */
export async function guardTruePeak(mp4) {
  const before = (await loudness(mp4)).truePeak;
  if (before == null || before <= PEAK_LIMIT) return { before, after: before, adjusted: false };
  const tmp = `${mp4}.peak.mp4`;
  try {
    await run("ffmpeg", ["-y", "-v", "error", "-i", mp4, "-map", "0:v", "-map", "0:a", "-c:v", "copy",
      "-af", `volume=${(PEAK_TARGET - before).toFixed(2)}dB`, "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", tmp]);
    renameSync(tmp, mp4);
  } finally {
    rmSync(tmp, { force: true });
  }
  return { before, after: (await loudness(mp4)).truePeak, adjusted: true };
}

/** Each shot's picture for the page: what it is and where it sits in its section's region. */
function pageSources(ctx, fr) {
  return ctx.sources.map((src, i) => {
    const pl = fr.places[i];
    if (src.kind === "motif") return { kind: "motif", id: src.id, seed: src.seed, edge: src.edge, r: pl.r };
    const p = pl.placed, R = pl.region;
    const place = { x: p.x, y: p.y, scale: p.scale, w: src.w, h: src.h, pivot: [R.x + R.w / 2, R.y + R.h / 2], push: pl.push };
    if (src.kind === "photo") return { kind: "photo", url: pathToFileURL(src.path).href, place, edge: src.edge, r: pl.r };
    return { kind: "frames", urls: src.frames.map((f) => pathToFileURL(f).href), place, edge: src.edge, r: pl.r };
  });
}

/** Sections for the page; a split section carries its lead (what region B shows during its first shot). */
function pageSections(ctx, fr) {
  return ctx.sections.map((sec) => {
    const lead = fr.leads[sec.name];
    if (!lead) return sec;
    const p = lead.placed, R = lead.region, src = ctx.sources[lead.shot];
    return { ...sec, lead: { shot: lead.shot, place: { x: p.x, y: p.y, scale: p.scale, w: src.w, h: src.h, pivot: [R.x + R.w / 2, R.y + R.h / 2], push: false } } };
  });
}

/** Each text for the page: its span, face, size, lines and, with a plate, the plate's box. */
// A clipped plate ends this far above the line's crest, so its edge (an editorial underline is drawn in ink
// there, 3 px thick) stays clear, encoder blur included, of the band the line check reads just above the line (3-8 px out from the edge).
const PLATE_LINE_GAP = 24;
/** Where a plate must end: above the line its text is placed over (its placing layout is line or porthole), else Infinity. */
function lineOf(ctx, fr, t) {
  const lb = fr.lbs[t.role === "anchor" && t.section === "body" ? ctx.anchorAt ?? "body" : t.section];
  return lb?.line && !lb.line.side ? lb.line.crestY - PLATE_LINE_GAP : Infinity; // a side porthole has no text above it
}

function pageTexts(ctx, fr) {
  return ctx.texts.map((t, i) => {
    const p = fr.placed[i], tone = fr.tones[i];
    return {
      role: t.role, text: t.shown, section: t.section, startFrame: t.startFrame, endFrame: t.endFrame,
      face: p.face, size: p.size, anchor: p.anchor, lines: p.lines, rect: p.rect, ...(p.lineRects ? { lineRects: p.lineRects } : {}), glyph: p.glyph, lint: p.lint,
      // The plate is whole; on frames of a line or porthole section the stage stops it at plateLine (lineOf).
      ...(tone.plate ? { plate: plateBox(p.rect, p.size, tone.shape), plateLine: Number.isFinite(lineOf(ctx, fr, t)) ? lineOf(ctx, fr, t) : null } : {}),
    };
  });
}

/** The ink of the end hold's texts (their rects, or their plates), as { x0, y0, x1, y1 }, for placing the logo clear of it. */
function endInk(ctx, fr) {
  return ctx.texts.flatMap((t, i) => {
    if (t.section !== "end") return [];
    const r = fr.placed[i].rect, tone = fr.tones[i];
    if (!tone.plate) return [r];
    const b = plateBox(r, fr.placed[i].size, tone.shape, lineOf(ctx, fr, t));
    return [{ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h }];
  });
}

/** The logo boxes (6%, then 4% of H) of one logo version, each clear of every end text by 1% of H. */
function clearLogoBoxes(ctx, fr, version, ink) {
  const [W, H] = FORMATS[fr.format];
  const safe = fr.lbs[ctx.sections[0].name].safe;
  const st = { W, H, cx: W / 2, safe, ...(fr.lbs.end?.line?.side ? { left: safe.x0 } : {}) };
  return logoBoxes(st, fr.format, version).filter((b) => clearLogo([b], ink, H));
}

const rectOfBox = (b) => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h });

/**
 * The end-hold logo of one format: where it sits, which version of it, and, when the end shot shows a
 * picture under it, how it reads there. Over paper the logo sits as before: the first box (6%, then 4% of H)
 * clear of the end texts, in the version the palette asks for. Over a picture it is judged like large text
 * (role "logo", MIN_RATIO 3 at the 10th percentile, decided with the 5% margin) on its dominant colour,
 * over the logo box + 8 px on every end shot under that shot's dim:
 *   1. the first version (the palette's, then the brand's other one) that reads as it is;
 *   2. else a version that reads once the end shot's dim is raised within the large ladder (up to 65%),
 *      when every text on that shot still reads under the raised dim;
 *   3. else a small ground plate behind the logo, in the style's plate shape, clear of the end texts, with
 *      the version that reads best on it.
 * Sets fr.logo ({ url, file, colour, box, plate, shape } or null: left off, render warns) and fr.logoTone
 * (recorded with the tones; judged false over paper), fr.logoSpan (its samples, for the read-back check).
 */
async function decideLogo(ctx, fr, sampler) {
  fr.logo = null; fr.logoTone = null; fr.logoSpan = null;
  const end = ctx.sections.find((s) => s.name === "end");
  if (!ctx.logo || !end) return;
  const { pal } = ctx;
  const H = FORMATS[fr.format][1];
  const ink = endInk(ctx, fr);
  const shape = ctx.style.plate === "none" ? "bar" : ctx.style.plate;
  const cands = []; // per version: its clear boxes, each with its samples on the end shots
  for (const v of ctx.logoVariants) {
    const boxes = [];
    for (const box of clearLogoBoxes(ctx, fr, v, ink)) {
      const shots = [];
      for (const i of end.shotIdx) shots.push({ shot: i, samples: await sampler(rectOfBox(box), i) });
      boxes.push({ box, shots });
    }
    if (boxes.length) cands.push({ v, boxes });
  }
  if (!cands.length) return;
  const settle = (c, b, extra) => {
    fr.logo = { url: c.v.url, file: c.v.file, colour: c.v.colour, box: b.box, plate: null, ...extra };
    fr.logoSpan = { role: "logo", shots: b.shots };
  };
  const first = cands[0], firstBox = first.boxes[0];
  const tone = (extra) => {
    const dims = {};
    for (const { shot } of fr.logoSpan.shots) if (fr.shotDims[shot] > 0) dims[shot] = fr.shotDims[shot];
    const ratio = colourRatio({ shots: fr.logoSpan.shots, colour: fr.logo.colour, plate: Boolean(fr.logo.plate), shotDims: fr.shotDims, pal });
    fr.logoTone = {
      role: "logo", file: relative(ctx.dir, fr.logo.file), colour: fr.logo.colour, plate: Boolean(fr.logo.plate), ...(fr.logo.plate ? { shape } : {}),
      dims, dim: Math.max(0, ...Object.values(dims)), ratio: Math.round(ratio * 100) / 100, ok: ratio >= MIN_RATIO.logo, ...extra,
    };
  };
  if (!firstBox.shots.some((x) => x.samples.some((smp) => !allPaper(smp)))) {
    settle(first, firstBox);
    tone({ picture: false, judged: false, ok: true });
    return;
  }
  const need = gateOf("logo");
  const reads = (v, b, dims, plate = false) => colourRatio({ shots: b.shots, colour: v.colour, plate, shotDims: dims, pal });
  // 1. a version that reads as it is
  for (const c of cands) {
    if (reads(c.v, c.boxes[0], fr.shotDims) >= need) { settle(c, c.boxes[0]); tone({ picture: true, judged: true }); return; }
  }
  // 2. a raised dim on the end shots, if every text on them still reads under it
  const textsStillRead = (shot, dims) => fr.spans.every((sp, ti) => {
    if (!sp || !fr.tones[ti].judged) return true;
    const on = sp.shots.filter((x) => x.shot === shot);
    if (!on.some((x) => x.samples.length)) return true;
    const was = toneRatio({ shots: on, tone: fr.tones[ti], shotDims: fr.shotDims, pal });
    return toneRatio({ shots: on, tone: fr.tones[ti], shotDims: dims, pal }) >= Math.min(gateOf(sp.role), was);
  });
  for (const c of cands) {
    const b = c.boxes[0], raise = {};
    let ok = true;
    for (const { shot, samples } of b.shots) {
      if (!samples.length) continue;
      const cur = fr.shotDims[shot] ?? 0;
      const level = [cur, ...DIM_LEVELS_LARGE.filter((a) => a > cur)].find((a) => {
        const dims = [...fr.shotDims]; dims[shot] = a;
        return reads(c.v, { shots: [{ shot, samples }] }, dims) >= need && (a === cur || textsStillRead(shot, dims));
      });
      if (level === undefined) { ok = false; break; }
      if (level > cur) raise[shot] = level;
    }
    if (!ok) continue;
    for (const [shot, a] of Object.entries(raise)) fr.shotDims[shot] = a;
    refreshTones(ctx, fr);
    settle(c, b);
    tone({ picture: true, judged: true });
    return;
  }
  // 3. a ground plate behind the logo, clear of the end texts, in the version that reads best on it
  const opts = [];
  // The plate pads inward: a logo at the top (or left edge) of the text area moves in by the pad, so its plate
  // stays inside the text area, below the band the platform keeps clear (9:16: the top 14%).
  const safe = fr.lbs.end.safe;
  for (const c of cands) for (const b0 of c.boxes) {
    let b = b0, plate = plateBox(rectOfBox(b.box), b.box.h, shape);
    if (plate.y < safe.y0 || plate.x < safe.x0) {
      const box = { ...b.box, x: b.box.x + Math.max(0, safe.x0 - plate.x), y: b.box.y + Math.max(0, safe.y0 - plate.y) };
      const shots = [];
      for (const i of end.shotIdx) shots.push({ shot: i, samples: await sampler(rectOfBox(box), i) });
      b = { box, shots };
      plate = plateBox(rectOfBox(box), box.h, shape);
    }
    if (!clearLogo([plate], ink, H)) continue;
    opts.push({ c, b, plate, r: reads(c.v, b, fr.shotDims, true) });
  }
  if (!opts.length) {
    const w = `${fr.format}: the logo is left off the end shot because it needs a plate over the picture and the plate would touch the words.`;
    if (!ctx.warnings.includes(w)) ctx.warnings.push(w);
    fr.logoOff = "plate";
    return;
  }
  // the first (the palette's version, the larger box first) that reads on its plate, else the one that reads best
  const best = opts.find((o) => o.r >= need) ?? opts.reduce((a, o) => (o.r > a.r + 1e-9 ? o : a));
  settle(best.c, best.b, { plate: best.plate, shape });
  tone({ picture: true, judged: true });
  if (!fr.logoTone.ok) ctx.errors.push(`${fr.format}: no version of the logo, dim or plate makes it readable over the end shot; choose another end picture or a logo with an on-dark version`);
}

/** After a shot's dim was raised (decideLogo): every judged tone's dims, largest dim and ratio again. */
function refreshTones(ctx, fr) {
  fr.tones = fr.tones.map((t, ti) => {
    const sp = fr.spans[ti];
    if (!t.judged || !sp) return t;
    const dims = {};
    for (const { shot } of sp.shots) if (fr.shotDims[shot] > 0) dims[shot] = fr.shotDims[shot];
    const dim = Math.max(0, ...Object.values(dims));
    const ratio = toneRatio({ shots: sp.shots, tone: t, shotDims: fr.shotDims, pal: ctx.pal });
    const { layer, ...rest } = t;
    return { ...rest, dims, dim, ...(dim ? { layer: darkerOf(ctx.pal) } : {}), ratio: Math.round(ratio * 100) / 100, ok: ratio >= MIN_RATIO[sp.role] };
  });
}

/** Dominant colour (the most common opaque pixel, drawn in Chrome at 256 px wide) of each logo file, as hex. */
export async function logoColours(files, work) {
  const urls = files.map((f) => `data:${extname(f).toLowerCase() === ".svg" ? "image/svg+xml" : "image/png"};base64,${readFileSync(f).toString("base64")}`);
  const page = await openStage(join(work, "chrome-logo"), 320, 240);
  try {
    return await page.session.evaluate(`logoColours(${JSON.stringify(urls)})`);
  } finally {
    page.close();
  }
}

/** A logo's samples, for checkLogoContrast: ratioOf(colour, plate, dims, shot?) over the end shots (or one). */
export function logoMeter(ctx, format) {
  const fr = ctx.frames[format];
  return (colour, plate, dims, shot) => {
    if (!fr.logoSpan) return null;
    const shots = shot == null ? fr.logoSpan.shots : fr.logoSpan.shots.filter((x) => x.shot === shot);
    return colourRatio({ shots, colour, plate, shotDims: dims, pal: ctx.pal });
  };
}

/** The first logo box ({ x, y, w, h }) at least 1% of H clear of every ink rect ({ x0, y0, x1, y1 }); null when none is. */
export function clearLogo(boxes, ink, H) {
  const pad = 0.01 * H;
  const hit = (b, l) => l.x < b.x1 + pad && l.x + l.w > b.x0 - pad && l.y < b.y1 + pad && l.y + l.h > b.y0 - pad;
  return boxes.find((l) => !ink.some((b) => hit(b, l))) ?? null;
}

function run(cmd, args) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err += d));
    p.on("error", rej);
    p.on("close", (code) => (code === 0 ? res() : rej(new Error(`${cmd} failed: ${err.trim().split("\n").pop()}`))));
  });
}

/** Tile the shot stills (JPEG buffers) into one contact sheet. */
async function contactSheet(stills, dir, out) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  stills.forEach((b, k) => writeFileSync(join(dir, `s-${String(k).padStart(3, "0")}.jpg`), b));
  const cols = Math.min(6, stills.length), rows = Math.ceil(stills.length / cols);
  await run("ffmpeg", ["-y", "-v", "error", "-framerate", "1", "-i", join(dir, "s-%03d.jpg"), "-vf", `scale=${SHEET_W}:-2,tile=${cols}x${rows}:padding=8:margin=8:color=white`, "-frames:v", "1", "-q:v", "3", out]);
  return out;
}

/**
 * Render one format. Without `prepared`, runs prepare() in its own temp dir (removed after, also on
 * SIGINT / SIGTERM) and throws MontageError listing every input error. preview: one still per shot
 * (frame start + 3) as a contact sheet, no film. The film is encoded to <name>.tmp.mp4 and renamed on
 * success: a failed or interrupted render removes only that and keeps an earlier film of the same name.
 * Returns { mp4, cutFrames, probes, contactSheet, stills (JPEG per shot, at stillAt frames), stillAt, sizes, totalFrames, plan, clipShots, sections, texts,
 * tones, shotDims, layouts, layoutBoxes }. texts carry their place in this format; tones are this format's, by text index;
 * shotDims the dim the stage laid over each shot's picture.
 * Each probe carries drawn (stage.js drawn(): the dim, each on-screen text's fill and plate, read from the DOM).
 * Each probe of a film rendered from a prepared ctx carries bg: a PNG (in the work dir) of the same frame with the letters hidden (plates kept).
 */
export async function render(spec, dir, { format = "16:9", out, preview = false, prepared = null, onFrame, pageHook = null } = {}) {
  const own = !prepared;
  const work = own ? mkdtempSync(join(tmpdir(), "bcpm-")) : prepared.work;
  const offSignals = own ? onSignals(() => rmSync(work, { recursive: true, force: true })) : () => {};
  let page = null;
  let finished = false;
  try {
    const ctx = prepared ?? (await prepare(spec, dir, { work, formats: [format] }));
    if (ctx.errors.length) throw new MontageError(ctx.errors.join("\n"));
    if (!ctx.frames[format]) {
      await prepareFormat(ctx, format);
      if (ctx.errors.length) throw new MontageError(ctx.errors.join("\n"));
    }
    const fr = ctx.frames[format];
    out = out ?? join(dir, "out");
    mkdirSync(out, { recursive: true });

    const [W, H] = FORMATS[format];
    const { plan } = ctx;
    const name = `${slugOf(spec.topic)}-${formatTag(format)}`;
    const stillAt = plan.shots.map((s) => Math.min(s.endFrame - 1, s.startFrame + 3));
    const logo = fr.logo ? fr.logo.box : null;
    if (ctx.logo && !logo && !fr.logoOff && ctx.sections.some((x) => x.name === "end")) {
      const w = `${format}: the logo is left off the end shot because it would touch the words (even at ${LOGO_SMALL * 100}% of the height).`;
      if (!ctx.warnings.includes(w)) ctx.warnings.push(w);
    }
    const texts = pageTexts(ctx, fr);
    // Light text over a photo (no plate) gets a tight dark shade, like the reference film; the stage draws
    // it only on frames of full and split sections (the layout of the shot it is on). Visual insurance
    // only: the contrast gates do not count it.
    // The shade, like the dim, is dimColour: the darker palette colour made near-neutral.
    const darker = darkerOf(ctx.pal), dimFill = dimColour(ctx.pal);
    const tones = fr.tones.map((t) => ({
      fill: t.fill, plate: t.plate, shape: t.shape ?? null,
      shade: t.judged && !t.plate && t.fill !== darker ? dimFill : null,
    }));

    page = await openStage(join(work, `chrome-${formatTag(format)}-${preview ? "p" : "f"}`), W, H);
    const s = page.session;
    await s.evaluate(`setup(${JSON.stringify({
      W, H, pal: ctx.pal, faces: ctx.faces, style: { rise: ctx.style.rise ?? 0 },
      sections: pageSections(ctx, fr), layoutBoxes: fr.lbs, shots: plan.shots, sources: pageSources(ctx, fr),
      texts, tones, shotDims: fr.shotDims, layer: darker, dimFill, grain: true,
      logo: fr.logo ? { url: fr.logo.url, box: fr.logo.box, plate: fr.logo.plate, shape: fr.logo.shape ?? null, colour: fr.logo.colour } : null,
    })})`);
    if (pageHook) await s.evaluate(pageHook); // tests only: script run on the page after setup (e.g. a faulty stage)
    const capture = async () => Buffer.from((await s.send("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true })).data, "base64");

    const probes = [];
    const stills = new Array(plan.shots.length);
    // A film's probes also carry bg: the same frame with the letters hidden (pictures, dim, plates, logo and
    // grain kept; the shade goes with the letters), a PNG for the shared lint's C1 to measure against exactly.
    // Only with a prepared ctx (build.mjs): its work dir outlives the render, so the lint can read them.
    const withBg = !preview && !own;
    const bgDir = join(work, `bg-${formatTag(format)}`);
    if (withBg) mkdirSync(bgDir, { recursive: true });
    const probeAt = async (k, f) => {
      const on = texts.filter((t) => f >= t.startFrame && f < t.endFrame);
      // the end shot is probed for its logo too, even with no text on it
      if (!on.length && !(fr.logo && ctx.sections[ctx.sectionOfShot[k]].name === "end")) return;
      const p = await s.evaluate(`({ items: probe(), style: __sketoProbe.collect({ root: "#stage" }).style })`);
      const layout = ctx.sections[ctx.sectionOfShot[k]].layout;
      // a word title's glyph boxes: one per line of a stacked (portrait) knockout, else its whole rect
      const glyphs = layout === "word" ? on.filter((t) => t.glyph).flatMap((t) => (t.lineRects ? t.lineRects.map((r, k) => ({ text: t.lines[k].text, ...r })) : [{ text: t.text, ...t.rect }])) : [];
      let bg = null;
      if (withBg) {
        const vis = (v) => `(() => { for (const t of document.querySelectorAll("#texts text")) t.style.visibility = "${v}"; return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); })()`;
        await s.evaluate(vis("hidden"));
        bg = join(bgDir, `f${String(f).padStart(5, "0")}.png`);
        writeFileSync(bg, Buffer.from((await s.send("Page.captureScreenshot", { format: "png" })).data, "base64"));
        await s.evaluate(vis(""));
      }
      // what the page drew (dim, text fills, plates), read back from the DOM for checkTextContrast
      const drawn = await s.evaluate("drawn()");
      probes.push({ t: f / FPS, shot: k, layout, ...p, glyphs, drawn, ...(bg ? { bg } : {}) });
    };

    let mp4 = null;
    if (preview) {
      for (const [k, f] of stillAt.entries()) {
        await s.evaluate(`frame(${f})`);
        stills[k] = await capture();
        await probeAt(k, f);
      }
    } else {
      const wav = join(work, "sound.wav");
      if (!ctx.wav) ctx.wav = writeSoundtrack({ plan, audio: ctx.audio, sfx: ctx.sfx, out: wav });
      // Encode beside the film and rename on success, so a failed or stopped render keeps the last good film.
      mp4 = join(out, `${name}.mp4`);
      const tmpMp4 = join(out, `${name}.tmp.mp4`);
      live.partial = tmpMp4;
      const ff = spawn("ffmpeg", [
        "-y", "-v", "error",
        "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "mjpeg", "-i", "-",
        "-i", ctx.wav,
        "-map", "0:v", "-map", "1:a",
        "-c:v", "libx264", "-crf", "18", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "192k",
        "-t", (plan.totalFrames / FPS).toFixed(4),
        "-movflags", "+faststart", tmpMp4,
      ], { stdio: ["pipe", "ignore", "pipe"] });
      live.ffmpeg = ff;
      let ffErr = "";
      ff.stderr.on("data", (d) => (ffErr += d));
      const done = new Promise((res, rej) => {
        ff.on("error", rej);
        ff.on("close", (code) => (code === 0 ? res() : rej(new Error(`ffmpeg failed: ${ffErr.trim().split("\n").pop()}`))));
      });
      done.catch(() => {}); // awaited below; avoid an unhandled rejection if the loop throws first
      ff.stdin.on("error", () => {}); // reported through `done`
      const stillShot = new Map(stillAt.map((f, k) => [f, k]));
      try {
        for (let f = 0; f < plan.totalFrames; f++) {
          await s.evaluate(`frame(${f})`);
          const jpg = await capture();
          if (stillShot.has(f)) {
            const k = stillShot.get(f);
            stills[k] = jpg;
            await probeAt(k, f);
          }
          if (!ff.stdin.write(jpg)) await Promise.race([once(ff.stdin, "drain"), done]);
          onFrame?.(f, plan.totalFrames);
        }
      } catch (e) {
        try { ff.kill("SIGKILL"); } catch {}
        throw e;
      } finally {
        ff.stdin.end();
      }
      await done;
      live.ffmpeg = null;
      const peak = await guardTruePeak(tmpMp4);
      renameSync(tmpMp4, mp4);
      live.partial = null;
      if (peak.adjusted) ctx.warnings.push(`${format}: the encoded sound peaked at ${peak.before.toFixed(1)} dBTP, so its level was lowered to ${peak.after.toFixed(1)} dBTP (limit ${PEAK_LIMIT}).`);
    }
    const health = await s.evaluate("health()");
    if (health.errors.length) throw new MontageError(`The stage could not load: ${health.errors.join(", ")}`);
    if (health.timeouts) ctx.warnings.push(`${format}: ${health.timeouts} frames waited over 3 s for a picture`);
    page.close();
    page = null;
    finished = true;

    const sheet = await contactSheet(stills, join(work, `sheet-${formatTag(format)}`), join(out, `${name}-sheet.jpg`));
    const clipShots = ctx.sources.flatMap((src, k) => (src.kind === "frames" ? [k] : []));
    return {
      mp4, cutFrames: plan.cutFrames, probes, contactSheet: sheet, stills, stillAt, sizes: fr.sizes, logo, logoTone: fr.logoTone, logoUrl: fr.logo?.url ?? null,
      logoColours: Object.fromEntries((ctx.logoVariants ?? []).map((v) => [v.url, v.colour])), totalFrames: plan.totalFrames, plan, clipShots,
      sections: ctx.sections, layouts: ctx.layouts, layoutBoxes: fr.lbs,
      texts: ctx.texts.map((t, i) => ({ ...t, ...fr.placed[i] })), tones: fr.tones, shotDims: fr.shotDims,
    };
  } finally {
    page?.close();
    if (live.ffmpeg) { try { live.ffmpeg.kill("SIGKILL"); } catch {} live.ffmpeg = null; }
    if (live.partial && !finished) rmSync(live.partial, { force: true });
    live.partial = null;
    if (own) rmSync(work, { recursive: true, force: true });
    offSignals();
  }
}
