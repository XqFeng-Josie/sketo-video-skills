// The film's timeline: which beats and drawings belong to which scene. Pure functions, no I/O.
//
// Story: scene boundaries fall on downbeats. Each later scene spends its first bar arriving (it lands
// on a downbeat) and each scene but the last spends its last bar leaving. With the user's whole track
// ("full"), the scenes share its bars and the last scene runs on to the end of the track.
// Loop: one scene, a window of whole bars; the motion repeats exactly, so the film loops.

export const FPS = 30; // every frame of the film is drawn

/** extend a beat list both ways by its median spacing, so beat positions exist for every frame */
export function padBeats(beats, start, end) {
  const iv = beats.slice(1).map((t, i) => t - beats[i]).sort((a, b) => a - b), med = iv[iv.length >> 1] || 0.5;
  const pre = []; let t = beats[0] - med; while (t > start - med) { pre.unshift(+t.toFixed(4)); t -= med; }
  const post = []; t = beats[beats.length - 1] + med; while (t < end + med) { post.push(+t.toFixed(4)); t += med; }
  return { beats: [...pre, ...beats, ...post], shift: pre.length, med };
}

/**
 * beats: beat times (s) of the audio actually used, from 0; downbeats: times of bar starts;
 * duration: audio length (s); scenes: [{ bars|null, template }]; mode: "story" | "loop".
 * Returns { beats (padded), scenes: [{ b0, b1, d0, d1, enter, exit }], drawings (frames), seconds } or { error }.
 */
export function planStory({ beats, downbeats, duration, scenes, endOnTrack = true }) {
  const P = padBeats(beats, 0, duration), B = P.beats;
  const idx = (t) => { let best = 0; for (let i = 0; i < B.length; i++) if (Math.abs(B[i] - t) < Math.abs(B[best] - t)) best = i; return best; };
  const first = idx(downbeats[0]);
  const lastReal = P.shift + beats.length - 1;
  const totalBars = Math.floor((lastReal - first) / 4);
  const k = scenes.length;
  const given = scenes.map((s) => s.bars).filter((v) => v != null).reduce((a, b) => a + b, 0);
  const free = scenes.filter((s) => s.bars == null).length;
  if (given > totalBars) return { error: `the scenes ask for ${given} bars but the music has ${totalBars}; shorten scene bars or use a longer song` };
  const minBars = (i) => (i > 0 ? 1 : 0) + (i < k - 1 ? 1 : 0) + 1;
  const each = free ? Math.floor((totalBars - given) / free) : 0;
  const bars = scenes.map((s) => s.bars ?? each);
  // the remainder goes to the last scene, which also runs on to the end of the track
  const used = bars.reduce((a, b) => a + b, 0); bars[k - 1] += totalBars - used;
  for (let i = 0; i < k; i++) if (bars[i] < minBars(i)) return { error: `scene ${i + 1} gets ${bars[i]} bars, too short (needs ${minBars(i)}); use fewer scenes or a longer song` };
  const totalDraw = Math.ceil(duration * FPS);
  let b = first; const out = [];
  for (let i = 0; i < k; i++) {
    const b0 = b, b1 = i === k - 1 ? Math.max(b + bars[i] * 4, lastReal) : b + bars[i] * 4;
    const d0 = i === 0 ? 0 : Math.round(B[b0] * FPS), d1 = i === k - 1 ? totalDraw : Math.round(B[b1] * FPS);
    const enter = i > 0, exit = i < k - 1;
    out.push({ b0, b1, d0, d1, enter, exit, bars: bars[i] });
    b = b1;
  }
  return { beats: B, scenes: out, drawings: totalDraw, seconds: duration, firstBeat: first };
}

/** a loop: one scene over `bars` whole bars that start on beat 0 of the cut audio */
export function planLoop({ beats, duration }) {
  const nBeats = beats.length - 1; // beats includes the loop's end point
  if (nBeats % 4) return { error: `the loop has ${nBeats} beats; a loop must be whole bars of 4 beats` };
  const drawings = Math.round(duration * FPS);
  return { beats, scenes: [{ b0: 0, b1: nBeats, d0: 0, d1: drawings, enter: false, exit: false }], drawings, seconds: drawings / FPS, loop: true };
}

/** how many bars make a 6–12 s loop at this bar length (an even number, so a gag fits with room around it) */
export function loopBars(barSeconds) {
  const step = 2;
  let best = null;
  for (let n = step; n <= 16; n += step) { const s = n * barSeconds; if (s >= 6 && s <= 12.5) { if (!best || Math.abs(s - 9) < Math.abs(best * barSeconds - 9)) best = n; } }
  return best ?? Math.max(step, Math.round(9 / barSeconds / step) * step);
}

/** the worst gap between a frame and the beat it should land on (s) */
export function landingError(beats, fps = FPS) { let worst = 0; for (const t of beats) worst = Math.max(worst, Math.abs(Math.round(t * fps) / fps - t)); return worst; }
