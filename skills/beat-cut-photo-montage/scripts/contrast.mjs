// Text contrast over pictures: one colour decision (ink, ground or a flat plate) per text span.
import { readRgba } from "./pictures.mjs";
import { hexToOklch, lch, luminance, pixelLuminance, lumContrast } from "./sketo-lint/color.mjs";

export const MIN_RATIO = { title: 3, anchor: 3, caption: 4.5, endLine: 4.5, cta: 4.5, logo: 3 }; // a logo over a picture is judged as large text on its dominant colour
// Tones are decided against MIN_RATIO x 1.05 (3.15 and 4.725): the source picture under the box and the
// encoded frame the shared lint's C1 reads can differ by a few percent. A drawn tone fails only under MIN_RATIO.
export const GATE_MARGIN = 1.05;
const need = (role) => MIN_RATIO[role] * GATE_MARGIN;
export const PLATE_ALPHA = 0.85;
export const PUSH_IN = 0.04; // a still's push-in goes from zoom 1.00 (t = 0) to at most 1.04 (t = 1)
const PUSH_PER_S = 0.02; // the stage pushes in 2% a second, up to PUSH_IN (stage.js)
/** How far a still of `frames` frames pushes in by its last frame, as the stage draws it: min(0.04, 0.02 x seconds). */
export const pushAmount = (frames, fps) => Math.min(PUSH_IN, PUSH_PER_S * (Math.max(1, frames) / fps));
// Every role is judged on the 10th percentile of contrast, as the shared lint's C1 measures the rendered
// frame (which leaves out the glyphs and their edges, so this, on the bare picture plus 8 px, is the stricter of the two).
const PERCENTILE = 0.1;
// Before a plate: a flat layer of the darker palette colour over the picture, at these opacities,
// under the lighter text colour. Paper samples (flagged .paper) are not under the layer.
export const DIM_LEVELS = [0.15, 0.25, 0.35, 0.45]; // every role
export const DIM_LEVELS_LARGE = [...DIM_LEVELS, 0.55, 0.65]; // title and anchor, only on the shots that need them
const LARGE = new Set(["title", "anchor"]);
// Samples are read at about one per frame pixel (the shared lint's C1 point-samples the frame; averaging
// the source down further would soften the bright and dark specks the 10th percentile is about), at most
// this many on the long side.
const SAMPLE_LONG = 1024;

/** `placed` at push-in progress t (of `amount`): scaled about the centre of the frame region the picture fills. */
function placedAt(placed, t, region, amount = PUSH_IN) {
  const k = 1 + amount * t;
  if (k === 1) return placed;
  const cx = region.x + region.w / 2, cy = region.y + region.h / 2;
  return { ...placed, scale: placed.scale * k, x: cx - (cx - placed.x) * k, y: cy - (cy - placed.y) * k };
}

function cropSynthetic({ rgba, w, h }, rect, ow, oh) {
  const data = rgba.data ?? rgba, out = new Uint8Array(ow * oh * 4);
  for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const sx = Math.min(w - 1, Math.floor(rect.x + ((x + 0.5) * rect.w) / ow));
    const sy = Math.min(h - 1, Math.floor(rect.y + ((y + 0.5) * rect.h) / oh));
    out.set(data.subarray((sy * w + sx) * 4, (sy * w + sx) * 4 + 4), (y * ow + x) * 4);
  }
  return out;
}

/**
 * RGBA of the source picture under `box` (frame coordinates, + pad px, clamped to the placed picture),
 * one Uint8Array per sample.
 *  picture: a file path, a synthetic { rgba, w, h } (motif or ground), or an array of those
 *           (a clip's start / middle / end frames: one sample each, all through the one `placed`).
 *  placed:  placeIn(...) result (frame = source * scale + offset), or an array with one per sample.
 *  times:   still push-in progress per sample, default [0, 1] for a single picture (zoom 1.00 and 1 + push,
 *           computed from `placed` about `region`'s centre; region = the frame box the picture fills, required for a still).
 *  push:    how far the still has pushed in at t = 1 (pushAmount of its shot; default 0.04).
 * A synthetic picture without `placed` is taken as already in frame coordinates (w x h = the frame).
 * Each sample carries .frame = { x0, y0, x1, y1, ow, oh }: the frame box its ow x oh pixels cover.
 */
export async function boxSamples({ picture, placed, box, pad = 8, times, region, push = PUSH_IN }) {
  const pics = Array.isArray(picture) ? picture : [picture];
  const n = pics.length > 1 ? pics.length : Array.isArray(placed) ? placed.length : (times ?? [0, 1]).length;
  const out = [];
  for (let i = 0; i < n; i++) {
    const pic = pics.length > 1 ? pics[i] : pics[0];
    const synth = typeof pic !== "string";
    let p = Array.isArray(placed) ? placed[i] : placed;
    if (!Array.isArray(placed) && pics.length === 1 && p) {
      if (!region) throw new Error("boxSamples: a still needs `region` (the frame box its picture fills) to compute the push-in.");
      p = placedAt(p, (times ?? [0, 1])[i], region, push);
    }
    if (!p) p = { x: 0, y: 0, scale: 1, w: pic.w, h: pic.h };
    const sw = p.w ?? pic.w, sh = p.h ?? pic.h;
    // frame box + pad, clamped to the picture's extent in the frame, then into source pixels
    const fx0 = Math.max(box.x - pad, p.x), fy0 = Math.max(box.y - pad, p.y);
    const fx1 = Math.min(box.x + box.w + pad, p.x + sw * p.scale), fy1 = Math.min(box.y + box.h + pad, p.y + sh * p.scale);
    let sx = (fx0 - p.x) / p.scale, sy = (fy0 - p.y) / p.scale;
    let rw = (fx1 - fx0) / p.scale, rh = (fy1 - fy0) / p.scale;
    if (!(rw > 0 && rh > 0)) { out.push(new Uint8Array(0)); continue; }
    sx = Math.max(0, Math.min(sw - 1, sx)); sy = Math.max(0, Math.min(sh - 1, sy));
    rw = Math.max(1, Math.min(sw - sx, rw)); rh = Math.max(1, Math.min(sh - sy, rh));
    const f = Math.min(1, p.scale, SAMPLE_LONG / Math.max(rw, rh)); // source px -> sample px: one per frame px, at most one per source px
    const ow = Math.max(1, Math.round(rw * f)), oh = Math.max(1, Math.round(rh * f));
    const px = synth ? cropSynthetic(pic, { x: sx, y: sy, w: rw, h: rh }, ow, oh) : (await readRgba(pic, { w: ow, h: oh, crop: { x: sx, y: sy, w: rw, h: rh } })).data;
    // the frame box these ow x oh pixels cover, so a caller can mask them by frame position
    out.push(Object.assign(px, { frame: { x0: fx0, y0: fy0, x1: fx1, y1: fy1, ow, oh } }));
  }
  return out;
}

const lums = (rgba) => {
  const d = rgba.data ?? rgba, out = new Float64Array(d.length >> 2);
  for (let i = 0; i < out.length; i++) out[i] = pixelLuminance(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  return out;
};
const pct = (vals, q) => { const s = Float64Array.from(vals).sort(); return s.length ? s[Math.floor(q * (s.length - 1))] : Infinity; };

/** Score of one text colour over the samples: the q-th percentile contrast, worst across samples. */
function score(samples, colour, q, under) {
  const lc = luminance(colour);
  let worst = samples.length ? Infinity : 0;
  for (const rgba of samples) {
    const l = lums(rgba);
    if (!l.length) return 0; // nothing sampled under the box: cannot vouch for it
    worst = Math.min(worst, pct(Array.from(l, (v, i) => lumContrast(under ? under(rgba, i) : v, lc)), q));
  }
  return worst;
}

const rgbOf = (hex) => hex.match(/[0-9a-f]{2}/gi).map((h) => parseInt(h, 16));
const isPaper = (rgba, i) => rgba.paper === true || (rgba.paperFrom != null && i >= rgba.paperFrom);

/** The darker of the palette's ink and ground, by WCAG relative luminance: the dim layer and the shade colour. */
export const darkerOf = (pal) => (luminance(pal.ink) <= luminance(pal.ground) ? "ink" : "ground");

const DIM_MAX_C = 0.019, DIM_MAX_L = 0.195; // under 0.02 and 0.2 once the colour is rounded to hex
/**
 * The colour of the flat dim over a picture and of the shade under light text: the darker palette colour
 * made near-neutral (OKLCH chroma at most 0.02, lightness at most 0.2, its hue kept), so a coloured ink
 * (sage's green, harbour's blue) darkens a photo without tinting it.
 */
export function dimColour(pal) {
  const [L, C, h] = hexToOklch(pal[darkerOf(pal)]);
  return lch(Math.min(L, DIM_MAX_L), Math.min(C, DIM_MAX_C), h).toLowerCase();
}

/**
 * Luminance of each pixel as the stage draws it under the text: the picture, then a flat dim of dimColour
 * at `dim` (not over paper: samples flagged .paper, or from .paperFrom on), then, with a
 * plate, the ground at 85% over that. Undefined when there is neither.
 */
function under(pal, dim, plate) {
  if (!dim && !plate) return undefined;
  const g = rgbOf(dimColour(pal)), p = rgbOf(pal.ground);
  return (rgba, i) => {
    const d = rgba.data ?? rgba;
    let c = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
    if (dim && !isPaper(rgba, i)) c = c.map((v, k) => Math.round(dim * g[k] + (1 - dim) * v));
    if (plate) c = c.map((v, k) => Math.round(PLATE_ALPHA * p[k] + (1 - PLATE_ALPHA) * v));
    return pixelLuminance(c[0], c[1], c[2]);
  };
}

/**
 * One decision for a text span: one text colour and, if need be, one plate for the whole span; the dim
 * is chosen per shot.
 * shots: [{ shot, samples }] (boxSamples output per shot of the span; a sample flagged .paper is the
 * palette ground, and in one with .paperFrom the pixels from that index on are: neither is under a dim).
 * Or samples: one pooled list, taken as one shot (shot 0).
 * Each shot of a colour gets the smallest flat dim of the darker colour (0, then the ladder) under which
 * its 10th-percentile contrast reaches MIN_RATIO[role] x GATE_MARGIN. The colour, in order:
 *   1. the lighter of ink and ground, if every shot reads with a dim of at most 45%;
 *   2. the darker one, if every shot reads with it as it is;
 *   3. (title, anchor) the lighter one with dims up to 65%, on the shots that need them;
 *   4. else a flat plate (ground at 85% over the box) for the whole span, no dim.
 * Returns { fill: "ink"|"ground", plate, dims: { [shot]: opacity } (shots with a dim only), dim (the
 * largest), layer ("ink"|"ground", with a dim), ratio (the worst shot's contrast), ok }.
 * ok = ratio >= MIN_RATIO[role] (a plate under the margin but over the floor is ok); callers must not ignore ok:false.
 */
export function decideTone({ role, samples, shots, pal, plate = true }) {
  if (MIN_RATIO[role] == null) throw new Error(`Unknown text role "${role}".`);
  const min = need(role);
  const q = PERCENTILE;
  const list = (shots ?? [{ shot: 0, samples }]).filter((x) => x.samples.length || !shots);
  const dark = darkerOf(pal), light = dark === "ink" ? "ground" : "ink";
  const lightWith = (ladder) => {
    const dims = {};
    let worst = Infinity;
    for (const { shot, samples: s } of list) {
      let got = null;
      for (const alpha of [0, ...ladder]) {
        const r = score(s, pal[light], q, under(pal, alpha, false));
        if (r >= min) { got = { alpha, r }; break; }
      }
      if (!got) return null;
      if (got.alpha) dims[shot] = got.alpha;
      worst = Math.min(worst, got.r);
    }
    const dim = Math.max(0, ...Object.values(dims));
    return { fill: light, plate: false, dims, dim, ...(dim ? { layer: dark } : {}), ratio: list.length ? worst : 0, ok: list.length > 0 && worst >= min };
  };
  const soft = lightWith(DIM_LEVELS);
  if (soft) return soft;
  const all = list.flatMap((x) => x.samples);
  const darkRatio = score(all, pal[dark], q);
  if (darkRatio >= min) return { fill: dark, plate: false, dims: {}, dim: 0, ratio: darkRatio, ok: true };
  if (LARGE.has(role)) {
    const deep = lightWith(DIM_LEVELS_LARGE);
    if (deep) return deep;
  }
  const lightAs = score(all, pal[light], q);
  const best = lightAs >= darkRatio ? { fill: light, ratio: lightAs } : { fill: dark, ratio: darkRatio };
  if (!plate) return { fill: best.fill, plate: false, dims: {}, dim: 0, ratio: best.ratio, ok: false };
  // plate: per pixel, ground at 85% alpha over the picture, then the text colour that reads best on it
  const blended = under(pal, 0, true);
  const onPlate = ["ink", "ground"].map((fill) => ({ fill, ratio: score(all, pal[fill], q, blended) }));
  onPlate.sort((a, b) => b.ratio - a.ratio);
  return { fill: onPlate[0].fill, plate: true, dims: {}, dim: 0, ratio: onPlate[0].ratio, ok: onPlate[0].ratio >= MIN_RATIO[role] };
}

/**
 * The worst 10th-percentile contrast of a drawn tone over its shots, as the stage draws them: each shot
 * under that shot's dim (shotDims[shot]) and, with a plate, the plate over it.
 * shots: [{ shot, samples }]; tone: { fill, plate }. 0 when nothing was sampled.
 */
export function toneRatio({ shots, tone, shotDims, pal }) {
  return colourRatio({ shots, colour: pal[tone.fill], plate: tone.plate, shotDims, pal });
}

/** toneRatio for any colour (a logo's dominant colour): the worst 10th-percentile contrast over its shots at shotDims, with or without a plate. */
export function colourRatio({ shots, colour, plate = false, shotDims, pal }) {
  const list = shots.filter((x) => x.samples.length);
  if (!list.length) return 0;
  let worst = Infinity;
  for (const { shot, samples } of list) worst = Math.min(worst, score(samples, colour, PERCENTILE, under(pal, shotDims[shot] ?? 0, plate)));
  return worst;
}

/** The ratio a role is decided against: MIN_RATIO x GATE_MARGIN. */
export const gateOf = (role) => need(role);

/** Whether a sample (from render's sampler) is all paper: nothing of a picture under the box. */
export const allPaper = (s) => s.paper === true || s.paperFrom === 0;

/**
 * Every span of a film, with one dim per shot. The stage lays one flat dim over the whole picture of a shot,
 * so every span on screen during that shot sits under it.
 *   1. Each span is decided alone (decideTone).
 *   2. A shot's dim is the strongest dim any span on screen during it asked for.
 *   3. Every span is judged again at its shots' dims. One that fails there switches colour if the other
 *      colour passes on all its shots at their dims (light text may also raise a shot's dim, up to its
 *      role's ladder), once; otherwise it gets a plate (over the dim).
 *   4. Repeat 2-3 until nothing changes. Dims only go up and a span switches at most once, so this ends
 *      (it throws if it has not after 100 rounds). Then each plate takes the text colour that reads best
 *      on it under the settled dims.
 * "Passes" is against MIN_RATIO x GATE_MARGIN; ok is against MIN_RATIO.
 * spans: per text, null (not judged: a word cut out of the picture) or { role, shots: [{ shot, samples }] }.
 * nShots: shots in the film.
 * Returns { tones, shotDims }. tones[i]: null for a span not judged, else { fill, plate, dims (its shots
 * with a dim > 0), dim (the largest), layer (with a dim), ratio (worst shot, at the shots' dims), ok }.
 */
export function resolveTones({ spans, pal, nShots }) {
  const dark = darkerOf(pal), light = dark === "ink" ? "ground" : "ink";
  const shotDims = new Array(nShots).fill(0);
  const state = spans.map((sp) => {
    if (!sp) return null;
    const t = decideTone({ role: sp.role, shots: sp.shots, pal });
    for (const [k, a] of Object.entries(t.dims)) shotDims[k] = Math.max(shotDims[k], a);
    return { fill: t.fill, plate: t.plate, switched: false };
  });
  const passes = (sp, tone) => toneRatio({ shots: sp.shots, tone, shotDims, pal }) >= need(sp.role);
  // Light text over every shot of the span: the shot's dim as it is, else raised as little as the span's
  // role ladder allows (a dim another span already laid is always fine); null if some shot cannot.
  const lightDims = (sp) => {
    const ladder = LARGE.has(sp.role) ? DIM_LEVELS_LARGE : DIM_LEVELS;
    const raise = {};
    for (const { shot, samples } of sp.shots) {
      if (!samples.length) continue;
      const tries = [shotDims[shot], ...ladder.filter((a) => a > shotDims[shot])];
      const level = tries.find((a) => score(samples, pal[light], PERCENTILE, under(pal, a, false)) >= need(sp.role));
      if (level === undefined) return null;
      if (level > shotDims[shot]) raise[shot] = level;
    }
    return raise;
  };
  const ROUNDS = 100;
  let changed = true;
  for (let round = 0; changed; round++) {
    if (round === ROUNDS) throw new Error(`resolveTones: no fixed point after ${ROUNDS} rounds (dims ${JSON.stringify(shotDims)})`);
    changed = false;
    spans.forEach((sp, i) => {
      const st = state[i];
      if (!sp || passes(sp, st)) return;
      if (st.plate) return; // nothing further: ok is false below
      if (st.fill === light) {
        const raise = lightDims(sp);
        if (raise) { Object.assign(shotDims, raise); changed = true; return; }
      }
      if (!st.switched) {
        const other = st.fill === light ? dark : light;
        if (other === dark && passes(sp, { fill: dark, plate: false })) { Object.assign(st, { fill: dark, switched: true }); changed = true; return; }
        if (other === light) {
          const raise = lightDims(sp);
          if (raise) { Object.assign(shotDims, raise); Object.assign(st, { fill: light, switched: true }); changed = true; return; }
        }
      }
      // a plate over the shots' dims, in the colour that reads best on it
      const best = ["ink", "ground"].map((fill) => ({ fill, r: toneRatio({ shots: sp.shots, tone: { fill, plate: true }, shotDims, pal }) })).sort((a, b) => b.r - a.r)[0];
      Object.assign(st, { fill: best.fill, plate: true });
      changed = true;
    });
  }
  // Dims have settled: a plate takes the text colour that reads best on it now.
  spans.forEach((sp, i) => {
    if (!sp || !state[i].plate) return;
    const best = ["ink", "ground"].map((fill) => ({ fill, r: toneRatio({ shots: sp.shots, tone: { fill, plate: true }, shotDims, pal }) })).sort((a, b) => b.r - a.r)[0];
    state[i].fill = best.fill;
  });
  const tones = spans.map((sp, i) => {
    if (!sp) return null;
    const st = state[i];
    const dims = {};
    for (const { shot } of sp.shots) if (shotDims[shot] > 0) dims[shot] = shotDims[shot];
    const dim = Math.max(0, ...Object.values(dims));
    const ratio = toneRatio({ shots: sp.shots, tone: st, shotDims, pal });
    return { fill: st.fill, plate: st.plate, dims, dim, ...(dim ? { layer: dark } : {}), ratio, ok: ratio >= MIN_RATIO[sp.role] };
  });
  return { tones, shotDims };
}
