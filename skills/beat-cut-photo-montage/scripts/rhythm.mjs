// Rhythm planner and picture assignment. Pure: no I/O, never throws on user input.
//
// planCuts turns a beat grid (seconds from the film's start) into a shot timeline:
//   hold · slow cuts · fast cuts · flash run · end hold, every section starting on a downbeat.
// Cuts always land on beats[k] (or a subdivision of one beat inside the flash run), never on
// k × period, because songs drift.

export const FALLBACK_MOTIFS = ["moon", "hill", "sea", "sun", "globe"];

const HOLD_BEATS = 4; // opening hold and end hold
const MIN_FLASH_FRAMES = 3;
const BUILD_SLOW_SHARE = 0.6; // build: ≈60% slow (2-beat) / 40% fast (1-beat) bars

function pickRhythm(rhythm, length) {
  if (rhythm !== "auto") return rhythm;
  if (length < 15) return "steady";
  if (length > 30) return "two-part";
  return "build";
}

function median(xs) {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

/**
 * Downbeat positions as indices into beats, extended past the last given one by the bar length.
 * beatsPerBar: the bar length when the downbeats give no gap to measure (a single downbeat).
 * Shared with timeline.mjs, so the text changes on the same bars the cuts use.
 * @returns {{ bars: number[], perBar: number }}
 */
export function barIndices(beats, downbeats, beatsPerBar = 4) {
  const near = (t) => {
    let best = 0;
    for (let k = 1; k < beats.length; k++) if (Math.abs(beats[k] - t) < Math.abs(beats[best] - t)) best = k;
    return best;
  };
  const idx = [...new Set((downbeats ?? []).map(near))].sort((a, b) => a - b);
  if (!idx.length) idx.push(0);
  const gaps = idx.slice(1).map((v, k) => v - idx[k]);
  const perBar = gaps.length ? median(gaps) : beatsPerBar;
  while (idx.at(-1) + perBar < beats.length) idx.push(idx.at(-1) + perBar);
  return { bars: idx, perBar };
}

/**
 * Text is placed by timeline.mjs, not here.
 * @returns {{ shots: Array<{i:number,start:number,end:number,startFrame:number,endFrame:number,kind:string}>,
 *             cutFrames: number[], totalFrames: number, shape: string, errors: string[] }}
 */
export function planCuts({ beats, downbeats, beatsPerBar = 4, length, rhythm = "auto", fps = 30 }) {
  const fail = (msg) => ({ shots: [], cutFrames: [], totalFrames: 0, errors: [msg] });
  if (!Array.isArray(beats) || beats.length < 2 || beats.some((b, k) => typeof b !== "number" || (k && b <= beats[k - 1]))) {
    return fail("beats must be a list of at least 2 increasing times in seconds");
  }
  if (typeof length !== "number" || !(length > 0)) return fail("length must be a positive number of seconds");
  const shape = pickRhythm(rhythm, length);
  if (!["build", "steady", "two-part"].includes(shape)) return fail(`unknown rhythm "${rhythm}"`);

  const { bars, perBar } = barIndices(beats, downbeats, beatsPerBar);
  const period = median(beats.slice(1).map((b, k) => b - beats[k]));
  const bpm = 60 / period;

  // Bars per section. Hold and end hold are 4 beats, rounded up to whole bars.
  const holdBars = Math.ceil(HOLD_BEATS / perBar);
  const flashBars = shape !== "steady" && length >= 20 ? 2 : 1;
  const minBars = 2 * holdBars + flashBars + 1; // at least one bar of slow cuts

  // The film ends on the downbeat nearest to `length` that leaves room for every section.
  let endBar = -1;
  for (let j = minBars; j < bars.length; j++) {
    if (endBar < 0 || Math.abs(beats[bars[j]] - length) < Math.abs(beats[bars[endBar]] - length)) endBar = j;
  }
  if (endBar < 0) {
    const need = (beats[0] + minBars * perBar * period).toFixed(1);
    return fail(`the beats run out at ${beats.at(-1).toFixed(1)} s; a ${shape} film needs at least ${need} s of beats (${minBars} bars)`);
  }

  const rest = endBar - 2 * holdBars - flashBars;
  let slowBars, fastBars;
  if (shape === "steady") [slowBars, fastBars] = [rest, 0];
  else {
    const share = shape === "build" ? BUILD_SLOW_SHARE : 0.5;
    slowBars = rest < 2 ? rest : Math.min(rest - 1, Math.max(1, Math.round(rest * share)));
    fastBars = rest - slowBars;
  }

  // Flash subdivision: ½ beat (¼ under 100 BPM in build), coarsened until no flash is under 3 frames.
  const flashFrom = bars[endBar - holdBars - flashBars];
  const flashTo = bars[endBar - holdBars];
  const flashSplit = (n) => {
    const times = [];
    for (let k = flashFrom; k < flashTo; k++) {
      for (let j = 0; j < n; j++) times.push(beats[k] + ((beats[k + 1] - beats[k]) * j) / n);
    }
    return times;
  };
  const ladder = [4, 2, 1].filter((n) => n <= (shape === "build" && bpm < 100 ? 4 : 2));
  let flashStarts;
  for (const n of ladder) {
    flashStarts = flashSplit(n);
    const frames = [...flashStarts, beats[flashTo]].map((t) => Math.round(t * fps));
    if (frames.slice(1).every((f, k) => f - frames[k] >= MIN_FLASH_FRAMES)) break;
  }

  // Lay out cut start times per section.
  const pieces = [];
  const add = (kind, times) => times.forEach((t) => pieces.push({ kind, start: t }));
  const everyBeats = (fromBar, toBar, step) => {
    const out = [];
    for (let k = bars[fromBar]; k < bars[toBar]; k += step) out.push(beats[k]);
    return out;
  };
  let b = 0;
  add("hold", [0]);
  b += holdBars;
  add("slow", everyBeats(b, b + slowBars, shape === "two-part" ? 4 : 2));
  b += slowBars;
  add("fast", everyBeats(b, b + fastBars, 1));
  b += fastBars;
  add("flash", flashStarts);
  b += flashBars;
  add("end", [beats[bars[b]]]);
  const filmEnd = beats[bars[endBar]];

  const shots = pieces.map((p, i) => {
    const end = i + 1 < pieces.length ? pieces[i + 1].start : filmEnd;
    return { i, start: p.start, end, startFrame: Math.round(p.start * fps), endFrame: Math.round(end * fps), kind: p.kind };
  });

  return { shots, cutFrames: shots.slice(1).map((s) => s.startFrame), totalFrames: Math.round(filmEnd * fps), shape, errors: [] };
}

/**
 * Non-flash shots get one picture each, in order. Flash shots take any pictures left over, then cycle
 * the pictures again (repeat: true). If non-flash shots need up to 2× the pictures, the pictures cycle
 * across non-flash shots too (repeat: true, never the same picture on two adjacent shots). Over 2×,
 * fill: "library" fills the gap with fallback motifs and fill: "none" refuses.
 * `repeat` marks a user picture shown a second time; fill motifs are never marked.
 * Pictures with `hold: true` go to the opening hold and the end shot first: the first one opens,
 * the second (or the same one, when only one is marked) ends; the others keep their order.
 */
export function assignPictures(shots, pics, { fill = "library" } = {}) {
  const errors = [];
  const warnings = [];
  const given = pics ?? [];
  const held = given.filter((p) => p && p.hold === true);
  if (held.length > 2) {
    warnings.push(`${held.length} pictures have "hold": true, but only the first two are held (opening and end shot); the others take their place in order`);
  }
  const opening = held[0];
  const closing = held[1] ?? held[0];
  // Held pictures lead and close the order, so the plain assignment below puts them near their shots;
  // they are then pinned to the opening and end shots exactly.
  const list = held.length
    ? [opening, ...given.filter((p) => p !== opening && p !== closing), ...(closing !== opening ? [closing] : [])]
    : given;
  const isFlash = (s) => s.kind === "flash";
  const nonFlash = shots.filter((s) => !isFlash(s)).length;
  const flashes = shots.length - nonFlash;

  const P = list.length;
  const overTwice = nonFlash > P * 2;
  if (overTwice && fill !== "library") {
    errors.push(
      `this film needs ${nonFlash} pictures (one per shot outside the flash run, more than twice the ${P} given); ` +
        `add at least ${Math.ceil(nonFlash / 2) - P} more (${nonFlash} to avoid any repeats), or set "fill": "library"`,
    );
    return { sources: [], errors, warnings };
  }

  // Non-flash shots, in order: one picture each; within 2× short, cycle the pictures (no two adjacent
  // are the same, since P ≥ 2 here); over 2× short with fill "library", fallback motifs fill the gap.
  const sources = new Array(shots.length);
  let used = 0; // non-flash shots assigned so far
  let motif = 0;
  const fills = new Set(); // fallback motifs: never marked as repeats
  const fill1 = () => { const ref = { motif: FALLBACK_MOTIFS[motif++ % FALLBACK_MOTIFS.length] }; fills.add(ref); return ref; };
  let filled = 0;
  let reused = 0;
  shots.forEach((s, k) => {
    if (isFlash(s)) return;
    const n = used++;
    if (n < P) sources[k] = { ref: list[n], repeat: false };
    else if (!overTwice) {
      sources[k] = { ref: list[n % P], repeat: true };
      reused++;
    } else {
      sources[k] = { ref: fill1(), repeat: false };
      filled++;
    }
  });

  // Flash shots: unused pictures first, then cycle the pictures, skipping one that matches a neighbour.
  let next = Math.min(nonFlash, P);
  let cycle = 0;
  let repeats = 0;
  shots.forEach((s, k) => {
    if (!isFlash(s)) return;
    if (next < P) {
      sources[k] = { ref: list[next++], repeat: false };
      return;
    }
    if (!P) {
      sources[k] = { ref: fill1(), repeat: false };
      filled++;
      return;
    }
    const prev = keyOf(sources[k - 1]?.ref);
    const after = keyOf(sources[k + 1]?.ref); // set only when the next shot is non-flash
    const order = Array.from({ length: P }, (_, t) => cycle + t);
    const pick =
      order.find((c) => keyOf(list[c % P]) !== prev && keyOf(list[c % P]) !== after) ??
      order.find((c) => keyOf(list[c % P]) !== prev) ??
      cycle;
    sources[k] = { ref: list[pick % P], repeat: true };
    cycle = pick + 1;
    repeats++;
  });

  if (held.length) pinHeld(shots, sources, opening, closing);
  separate(shots, sources, held.length > 0);
  markRepeats(sources, fills);

  if (filled) {
    warnings.push(`${filled} of ${shots.length} shots use library fallback motifs (${P} pictures given for ${nonFlash} shots outside the flash run)`);
  }
  if (reused) {
    warnings.push(
      `${reused} shots outside the flash run reuse pictures (${P} given); ${nonFlash} pictures would avoid repeats outside the flash run`,
    );
  } else if (repeats) {
    warnings.push(`${repeats} of ${flashes} flash shots repeat pictures (${P} pictures for ${shots.length} shots)`);
  }
  return { sources, errors, warnings };
}

// The same file or motif, whatever object it came in (a photo listed twice is the same photo).
export function keyOf(ref) {
  if (!ref) return undefined;
  if (ref.photo !== undefined) return `photo:${ref.photo}`;
  if (ref.clip !== undefined) return `clip:${ref.clip}`;
  return `motif:${ref.motif}`;
}

// Put `opening` on the first shot and `closing` on the end shot, swapping with wherever they landed.
function pinHeld(shots, sources, opening, closing) {
  const pin = (k, pic) => {
    if (k < 0 || sources[k].ref === pic) return;
    const at = sources.findIndex((s, j) => j !== 0 && j !== k && s.ref === pic);
    if (at >= 0) [sources[k], sources[at]] = [sources[at], sources[k]];
    else sources[k] = { ref: pic, repeat: false };
  };
  pin(0, opening);
  pin(shots.length - 1, closing);
}

// Where two adjacent shots show the same file or motif, swap the second with a shot further on (of the
// same kind, flash or not, when one will do) so that neither place meets its neighbours. The opening and
// (when pictures are held) the end shot stay put. Left as is when no swap helps (one picture only).
function separate(shots, sources, pinned) {
  const n = sources.length;
  const last = pinned ? n - 2 : n - 1;
  const clash = (k) => (k > 0 && keyOf(sources[k].ref) === keyOf(sources[k - 1].ref)) || (k + 1 < n && keyOf(sources[k].ref) === keyOf(sources[k + 1].ref));
  const flash = (k) => shots[k].kind === "flash";
  for (let k = 1; k < n; k++) {
    if (keyOf(sources[k].ref) !== keyOf(sources[k - 1].ref)) continue;
    const at = k > last ? k - 1 : k; // the end shot is pinned: move the one before it
    if (at < 1) continue;
    const order = [...Array(n).keys()].filter((j) => j >= 1 && j <= last && j !== at).sort((a, b) => (flash(a) !== flash(at)) - (flash(b) !== flash(at)) || Math.abs(a - at) - Math.abs(b - at));
    for (const j of order) {
      [sources[at], sources[j]] = [sources[j], sources[at]];
      if (!clash(at) && !clash(j)) break;
      [sources[at], sources[j]] = [sources[j], sources[at]];
    }
  }
}

// `repeat`: a user picture (by file or motif) already shown on an earlier shot. Fill motifs never are.
function markRepeats(sources, fills) {
  const seen = new Set();
  for (const s of sources) {
    if (fills.has(s.ref)) { s.repeat = false; continue; }
    const key = keyOf(s.ref);
    s.repeat = seen.has(key);
    seen.add(key);
  }
}
