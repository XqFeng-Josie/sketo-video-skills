// sketo-shared beat 1.0.0 sha256:b2ce5140e957005b53b2c650c68b092cbc3258223255e2edd30de631b27a86ce: copied from skills/_shared; edit there and re-sync
// beat: shared music analysis (module "beat"). Edit here, then run skills:sync-shared.
// Music analysis with no dependencies beyond FFmpeg: decode, onset strength, tempo, beats,
// downbeats, per-bar intensity, sections, accents and per-video-frame spectrum bands.
// The beat tracker follows Ellis (2007), "Beat tracking by dynamic programming".
import { spawnSync } from "node:child_process";

export const SR = 22050;
export const HOP = 256; // 11.6 ms per onset frame
const N = 1024; // short window: sharper onsets (46 ms)

/** Decode any audio file to mono float32 at `sr` Hz with FFmpeg. Returns Float32Array. */
export function decode(file, { sr = SR, start = 0, duration = null } = {}) {
  const args = ["-v", "error", "-nostdin"];
  if (start > 0) args.push("-ss", String(start));
  args.push("-i", file);
  if (duration) args.push("-t", String(duration));
  args.push("-vn", "-ac", "1", "-ar", String(sr), "-f", "f32le", "-");
  const r = spawnSync("ffmpeg", args, { maxBuffer: 1024 * 1024 * 1024 });
  if (r.error?.code === "ENOENT") throw Object.assign(new Error("FFmpeg was not found"), { code: "NOFFMPEG" });
  if (r.status !== 0) throw new Error(`FFmpeg could not read ${file}: ${String(r.stderr).trim().split("\n").pop()}`);
  const b = r.stdout;
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

/** In-place radix-2 FFT on re/im arrays of length n (a power of two). */
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const tr = re[b] * cr - im[b] * ci, ti = re[b] * ci + im[b] * cr;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
        const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
      }
    }
  }
}

/**
 * Short-time features on centred frames (frame i is centred on sample i*HOP):
 * flux (all bands), low (kick band < 150 Hz), mid (snare/hat band), rms, and a coarse
 * 12-bin pitch-class profile (chroma) for chord-change detection.
 */
export function features(x, sr = SR) {
  const frames = Math.floor(x.length / HOP) + 1;
  const win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  const bins = N / 2 + 1, hz = sr / N;
  const lowTop = Math.round(160 / hz), midLo = Math.round(1500 / hz), midHi = Math.round(8000 / hz), bodyTop = Math.round(5000 / hz), hiLo = Math.round(7000 / hz), snLo = Math.round(200 / hz);
  const chromaOf = new Int8Array(bins).fill(-1);
  for (let k = 1; k < bins; k++) {
    const f = k * hz;
    if (f >= 80 && f <= 2000) chromaOf[k] = ((Math.round(12 * Math.log2(f / 440)) % 12) + 12 + 9) % 12; // 0 = C
  }
  const flux = new Float32Array(frames), lowE = new Float32Array(frames), body = new Float32Array(frames), snr = new Float32Array(frames), high = new Float32Array(frames), low = new Float32Array(frames), mid = new Float32Array(frames), rms = new Float32Array(frames);
  const chroma = new Float32Array(frames * 12);
  const re = new Float32Array(N), im = new Float32Array(N);
  let prev = new Float32Array(bins), cur = new Float32Array(bins);
  for (let f = 0; f < frames; f++) {
    const c = f * HOP - N / 2;
    let e = 0;
    for (let i = 0; i < N; i++) {
      const s = c + i >= 0 && c + i < x.length ? x[c + i] : 0;
      re[i] = s * win[i]; im[i] = 0; e += s * s;
    }
    rms[f] = Math.sqrt(e / N);
    fft(re, im);
    let fl = 0, lo = 0, mi = 0, bo = 0, sn = 0, hi = 0, le = 0;
    for (let k = 0; k < bins; k++) {
      const m = Math.hypot(re[k], im[k]);
      cur[k] = Math.log1p(100 * m);
      if (k >= 2 && k <= lowTop) le += m * m;
      const d = cur[k] - prev[k];
      if (d > 0) { fl += d; if (k <= bodyTop) bo += d; if (k >= snLo && k <= bodyTop) sn += d; if (k >= hiLo) hi += d; if (k <= lowTop) lo += d; else if (k >= midLo && k <= midHi) mi += d; }
      if (chromaOf[k] >= 0) chroma[f * 12 + chromaOf[k]] += m;
    }
    flux[f] = fl; lowE[f] = Math.sqrt(le); body[f] = bo; snr[f] = sn; high[f] = hi; low[f] = lo; mid[f] = mi;
    [prev, cur] = [cur, prev];
  }
  return { frames, flux, lowE, body, snr, high, low, mid, rms, chroma, fps: sr / HOP };
}

/** Remove the slow trend (local mean over ~0.4 s), half-wave rectify and normalise to unit std. */
function onsetEnvelope(flux) {
  const n = flux.length, w = 17, out = new Float32Array(n);
  let s = 0;
  const pre = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + flux[i];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - w), b = Math.min(n, i + w + 1);
    out[i] = Math.max(0, flux[i] - (pre[b] - pre[a]) / (b - a));
    s += out[i] * out[i];
  }
  const sd = Math.sqrt(s / n) || 1;
  for (let i = 0; i < n; i++) out[i] /= sd;
  return out;
}

/** Tempo in BPM from the autocorrelation of the onset envelope, with a prior around 120 BPM. */
export function tempo(env, fps, { hint = null, min = 60, max = 200 } = {}) {
  if (hint) { min = hint * 0.94; max = hint * 1.06; }
  const lagMin = Math.floor((60 * fps) / max), lagMax = Math.ceil((60 * fps) / min);
  const top = Math.min(env.length - 1, 4 * lagMax + 2);
  const ac = new Float64Array(top + 1);
  for (let lag = Math.max(1, lagMin - 1); lag <= top; lag++) {
    let s = 0;
    for (let i = lag; i < env.length; i++) s += env[i] * env[i - lag];
    ac[lag] = s / (env.length - lag);
  }
  // A comb over the lag and its multiples (2, 3, 4 beats): the true beat period repeats at all
  // of them, while a 3:2 swing artefact does not. Then a broad prior around 120 BPM.
  const acAt = (l) => { const i = Math.floor(l), f = l - i; return i + 1 <= top ? ac[i] * (1 - f) + ac[i + 1] * f : 0; };
  let best = -1, bestLag = lagMin;
  for (let lag = lagMin; lag <= lagMax; lag++) {
    const bpm = (60 * fps) / lag;
    const prior = hint ? 1 : Math.exp(-0.5 * Math.pow(Math.log2(bpm / 120) / 1.0, 2));
    let comb = 0;
    for (let k = 1; k <= 4; k++) comb += Math.max(acAt(k * lag - 1), acAt(k * lag), acAt(k * lag + 1)) / (1 + 0.25 * (k - 1));
    const v = comb * prior;
    if (v > best) { best = v; bestLag = lag; }
  }
  // Parabolic refinement for a fractional lag.
  const a = ac[bestLag - 1], b = ac[bestLag], c = ac[bestLag + 1];
  const d = a - 2 * b + c;
  const lag = d < 0 ? bestLag + (0.5 * (a - c)) / d : bestLag;
  return (60 * fps) / lag;
}

/** Ellis dynamic-programming beat tracker. Returns beat frame positions (fractional). */
export function trackBeats(env, period, tightness = 120) {
  const n = env.length, score = new Float64Array(n), back = new Int32Array(n).fill(-1);
  const lo = Math.round(period / 2), hi = Math.round(period * 2);
  for (let t = 0; t < n; t++) {
    let best = -Infinity, arg = -1;
    for (let p = t - hi; p <= t - lo; p++) {
      if (p < 0) continue;
      const v = score[p] - tightness * Math.pow(Math.log((t - p) / period), 2);
      if (v > best) { best = v; arg = p; }
    }
    score[t] = env[t] + (arg >= 0 ? Math.max(0, best) : 0);
    back[t] = arg >= 0 && best > 0 ? arg : -1;
  }
  // Start from the best-scoring frame within the last beat period.
  let t = n - 1, bestEnd = -Infinity;
  for (let i = Math.max(0, n - Math.round(period)); i < n; i++) if (score[i] > bestEnd) { bestEnd = score[i]; t = i; }
  const beats = [];
  for (; t >= 0; t = back[t]) beats.push(t);
  beats.reverse();
  // Sub-frame refinement on the onset peak.
  return beats.map((b) => {
    if (b <= 0 || b >= n - 1) return b;
    const a = env[b - 1], c = env[b], d = env[b + 1], den = a - 2 * c + d;
    return den < 0 ? b + Math.max(-0.5, Math.min(0.5, (0.5 * (a - d)) / den)) : b;
  });
}

const mean = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
function quantile(arr, q) {
  const s = [...arr].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))] : 0;
}
const at = (arr, f) => arr[Math.max(0, Math.min(arr.length - 1, Math.round(f)))];
const peakNear = (arr, f, r = 3) => { let m = 0; for (let i = Math.round(f) - r; i <= Math.round(f) + r; i++) if (i >= 0 && i < arr.length) m = Math.max(m, arr[i]); return m; };

/** Full analysis. Returns the beats.json object. */
export function analyze(x, { sr = SR, bpm: hint = null, beatsPerBar = 4, downbeatShift = 0 } = {}) {
  const F = features(x, sr);
  // Beats live in kicks and snares more than in hats: weight the low band and drop the top.
  const envA = onsetEnvelope(F.body), envB = onsetEnvelope(F.low);
  const env = envA.map((v, i) => v + 0.8 * envB[i]);
  const fps = F.fps, dur = x.length / sr;
  // Where the music actually is: frames above -45 dB of the loud level.
  const loud = quantile(F.rms, 0.95) || 1e-9;
  const active = (f) => F.rms[Math.max(0, Math.min(F.frames - 1, Math.round(f)))] > loud * 0.0056;
  let bpm = tempo(env, fps, { hint });
  const period = (60 * fps) / bpm;
  let frames = trackBeats(env, period).filter((f) => active(f));
  // Drop leading and trailing beats with almost no onset energy (silence or a long fade).
  const strength = frames.map((f) => peakNear(env, f));
  const floor = quantile(strength, 0.5) * 0.12;
  while (frames.length && peakNear(env, frames[0]) < floor) frames.shift();
  while (frames.length && peakNear(env, frames[frames.length - 1]) < floor) frames.pop();
  if (frames.length < beatsPerBar * 2) throw new Error("Couldn't find a steady beat. Is this music with a pulse (not speech or ambient sound)?");
  // Most produced music has one fixed tempo. If the beats the tracker is surest of (strong
  // kick or snare) fit one straight grid, use that grid everywhere: it fixes intros and breaks
  // where the tracker drifts onto off-beat hats. Live, drifting music keeps the tracked beats.
  let steady = false;
  {
    const w = frames.map((f) => peakNear(envB, f, 2) + 0.5 * peakNear(envA, f, 2));
    const wCut = quantile(w, 0.6);
    const strong = frames.map((f, i) => ({ f, i, w: w[i] })).filter((b) => b.w >= wCut);
    // Robust line fit f = a + P*k through strong beats, with k the beat count from the first beat.
    const gaps = frames.slice(1).map((f, i) => f - frames[i]).sort((a, b) => a - b);
    let P = gaps[Math.floor(gaps.length / 2)];
    // Index beats from the strongest one, so a half-beat slip in the intro can't skew the count.
    let a0 = strong.reduce((m, b) => (b.w > m.w ? b : m), strong[0]).f;
    const idx = (f) => Math.round((f - a0) / P);
    for (let it = 0; it < 4; it++) {
      let sw = 0, sk = 0, sf = 0, skk = 0, skf = 0;
      for (const b of strong) { const k = idx(b.f); sw += b.w; sk += b.w * k; sf += b.w * b.f; skk += b.w * k * k; skf += b.w * k * b.f; }
      const den = sw * skk - sk * sk;
      if (Math.abs(den) < 1e-9) break;
      P = (sw * skf - sk * sf) / den;
      a0 = (sf - P * sk) / sw;
    }
    {
      const res = strong.map((b) => b.f - (a0 + P * idx(b.f)));
      const absRes = res.map(Math.abs).sort((x, y) => x - y);
      // Steady if 80% of strong beats sit within 25 ms of the grid.
      steady = absRes[Math.floor(absRes.length * 0.8)] < 0.025 * fps;
      if (steady) {
        // Extend the grid into quiet intros and outros as long as there is sound with onsets
        // (the intro beat itself may be silent between off-beat hats, so look half a beat around).
        const g = (k) => a0 + P * k;
        const alive = (k) => g(k) >= 0 && g(k) < F.frames && active(g(k)) && peakNear(env, g(k), Math.round(P / 2)) > floor;
        let k0 = Math.floor((frames[0] - a0) / P + 0.1), k1 = Math.ceil((frames[frames.length - 1] - a0) / P - 0.1);
        while (alive(k0 - 1)) k0--;
        while (alive(k1 + 1)) k1++;
        while (k0 < k1 && !active(g(k0))) k0++;
        while (k1 > k0 && !active(g(k1))) k1--;
        const grid = [];
        for (let k = k0; k <= k1; k++) grid.push(a0 + P * k);
        frames = grid.filter((f) => f >= 0 && f < F.frames);
      }
    }
  }
  const gaps = frames.slice(1).map((f, i) => f - frames[i]).sort((a, b) => a - b);
  bpm = (60 * fps) / gaps[Math.floor(gaps.length / 2)];
  // Onset peaks of a 46 ms window land a few ms before the hit; nudge to the hit.
  const LAG = 0.007;
  const beats = frames.map((f) => f / fps + LAG);

  // Downbeat phase: kick on the one, snare off it, chord changes on it, louder bars after it.
  const lowZ = frames.map((f) => peakNear(F.low, f, 2)), midZ = frames.map((f) => peakNear(F.mid, f, 2));
  const chromaAt = (f0, f1) => {
    const v = new Float64Array(12);
    for (let f = Math.max(0, Math.round(f0)); f < Math.min(F.frames, Math.round(f1)); f++) for (let k = 0; k < 12; k++) v[k] += F.chroma[f * 12 + k];
    const s = Math.hypot(...v) || 1;
    return v.map((u) => u / s);
  };
  const harm = frames.map((f, i) => {
    if (i === 0 || i === frames.length - 1) return 0;
    const a = chromaAt(frames[i - 1], f), b = chromaAt(f, frames[i + 1]);
    let dot = 0;
    for (let k = 0; k < 12; k++) dot += a[k] * b[k];
    return 1 - dot;
  });
  const z = (a) => { const m = mean(a), s = Math.sqrt(mean(a.map((v) => (v - m) ** 2))) || 1; return a.map((v) => (v - m) / s); };
  const [lz, mz, hz] = [z(lowZ), z(midZ), z(harm)];
  const phaseScore = [];
  for (let p = 0; p < beatsPerBar; p++) {
    const on = [], off = [];
    for (let i = 0; i < frames.length; i++) ((i - p) % beatsPerBar + beatsPerBar) % beatsPerBar === 0 ? on.push(i) : off.push(i);
    const s = mean(on.map((i) => lz[i])) - mean(on.map((i) => mz[i])) * 0.5 + mean(on.map((i) => hz[i])) * 1.2;
    phaseScore.push(s);
  }
  let phase = phaseScore.indexOf(Math.max(...phaseScore));
  const sorted = [...phaseScore].sort((a, b) => b - a);
  const confidence = sorted.length > 1 ? Math.max(0, Math.min(1, (sorted[0] - sorted[1]) / 0.6)) : 1;
  phase = (((phase + downbeatShift) % beatsPerBar) + beatsPerBar) % beatsPerBar;
  const downIdx = [];
  for (let i = phase; i < beats.length; i += beatsPerBar) downIdx.push(i);

  // Per-bar loudness and onset density -> intensity 0..1.
  const bars = downIdx.map((i, k) => {
    const end = k + 1 < downIdx.length ? beats[downIdx[k + 1]] : Math.min(dur, beats[i] + (60 / bpm) * beatsPerBar);
    const f0 = Math.round(beats[i] * fps), f1 = Math.max(f0 + 1, Math.round(end * fps));
    let e = 0, o = 0, lo = 0;
    for (let f = f0; f < f1 && f < F.frames; f++) { e += F.rms[f] ** 2; o += env[f]; lo += F.lowE[f]; }
    const n = f1 - f0;
    return { t: beats[i], end, beat: i, db: 10 * Math.log10(e / n + 1e-12), busy: o / n, lowE: lo / n };
  });
  const dbLo = quantile(bars.map((b) => b.db), 0.08), dbHi = quantile(bars.map((b) => b.db), 0.95);
  const buLo = quantile(bars.map((b) => b.busy), 0.08), buHi = quantile(bars.map((b) => b.busy), 0.95);
  const cl = (v) => Math.max(0, Math.min(1, v));
  for (const b of bars) b.raw = cl(0.65 * cl((b.db - dbLo) / (dbHi - dbLo || 1)) + 0.35 * cl((b.busy - buLo) / (buHi - buLo || 1)));
  // Low end (kick and bass) per bar, 0..1: drops are where it comes back.
  const loLo = quantile(bars.map((b) => b.lowE), 0.08), loHi = quantile(bars.map((b) => b.lowE), 0.95);
  for (const b of bars) b.low = +cl((b.lowE - loLo) / (loHi - loLo || 1)).toFixed(3);
  // Light smoothing from the previous bar only, so a lift shows on the bar where it happens.
  bars.forEach((b, k) => { b.intensity = +(b.raw * 0.8 + (bars[k - 1]?.raw ?? b.raw) * 0.2).toFixed(3); });
  const level = (v) => (v < 0.38 ? "calm" : v < 0.72 ? "build" : "peak");
  // Sections: runs of the same level, at least 2 bars; short runs join the previous one.
  const sections = [];
  for (const [k, b] of bars.entries()) {
    const lv = level(b.intensity), last = sections[sections.length - 1];
    if (last && last.level === lv) last.bars++;
    else sections.push({ bar: k, bars: 1, level: lv });
  }
  for (let i = 1; i < sections.length; i++) if (sections[i].bars < 2) { sections[i - 1].bars += sections[i].bars; sections.splice(i--, 1); }
  for (let i = 1; i < sections.length; i++) if (sections[i].level === sections[i - 1].level) { sections[i - 1].bars += sections[i].bars; sections.splice(i--, 1); }
  for (const s of sections) { s.start = +bars[s.bar].t.toFixed(4); s.end = +bars[s.bar + s.bars - 1].end.toFixed(4); }
  // Drops: bars where intensity jumps up sharply.
  const drops = bars.filter((b, k) => k > 0 && b.low - bars[k - 1].low > 0.35 && b.raw > 0.5).map((b) => +b.t.toFixed(4));
  // Accents: the strongest onsets (snare hits, stabs, fills), at least half a beat apart.
  const thr = quantile(env, 0.985);
  const accents = [];
  for (let f = 1; f < env.length - 1; f++) if (env[f] > thr && env[f] >= env[f - 1] && env[f] >= env[f + 1] && active(f)) {
    const t = f / fps;
    if (!accents.length || t - accents[accents.length - 1] > 30 / bpm) accents.push(+t.toFixed(4));
  }
  return {
    version: 1,
    duration: +dur.toFixed(4),
    bpm: +bpm.toFixed(2),
    beatsPerBar,
    steady,
    downbeatConfidence: +confidence.toFixed(2),
    beats: beats.map((t) => +t.toFixed(4)),
    downbeats: downIdx.map((i) => +beats[i].toFixed(4)),
    bars: bars.map((b) => ({ t: +b.t.toFixed(4), intensity: b.intensity, low: b.low })),
    sections,
    drops,
    accents,
  };
}

/** Best windows of about `seconds` long that start on a phrase (4-bar) boundary. */
export function suggest(a, seconds) {
  const barDur = (60 / a.bpm) * a.beatsPerBar;
  const nb = Math.max(4, Math.round(seconds / barDur / 2) * 2);
  const out = [];
  for (let s = 0; s + nb <= a.bars.length; s++) {
    const win = a.bars.slice(s, s + nb);
    const m = mean(win.map((b) => b.intensity));
    // Reward a lift (calm/build to peak) landing between 20% and 65% of the window.
    let lift = 0;
    for (let k = Math.ceil(nb * 0.2); k <= Math.floor(nb * 0.65); k++) lift = Math.max(lift, win[k].intensity - win[k - 1].intensity);
    const phrase = s % 4 === 0 ? 0.08 : 0;
    const startsSilent = win[0].intensity < 0.05 ? -0.3 : 0;
    out.push({ start: a.bars[s].t, bar: s, bars: nb, seconds: +(nb * barDur).toFixed(2), score: +(m + lift * 0.8 + phrase + startsSilent).toFixed(3) });
  }
  return out.sort((x, y) => y.score - x.score)[0] ?? null;
}

/** Per-video-frame loudness and `nb` log-spaced band levels (0..1), for audio-reactive visuals. */
export function frameBands(x, sr, fps, nb = 8) {
  const n = 2048, hop = sr / fps, count = Math.floor(x.length / hop);
  const win = new Float32Array(n).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  const edges = Array.from({ length: nb + 1 }, (_, i) => Math.round((50 * Math.pow(12000 / 50, i / nb)) / (sr / n)));
  const re = new Float32Array(n), im = new Float32Array(n);
  const bands = [], level = [];
  for (let f = 0; f < count; f++) {
    const c = Math.round(f * hop) - n / 2;
    let e = 0;
    for (let i = 0; i < n; i++) { const s = c + i >= 0 && c + i < x.length ? x[c + i] : 0; re[i] = s * win[i]; im[i] = 0; e += s * s; }
    fft(re, im);
    const row = [];
    for (let b = 0; b < nb; b++) {
      let s = 0;
      for (let k = edges[b]; k < Math.max(edges[b] + 1, edges[b + 1]); k++) s += Math.hypot(re[k], im[k]);
      row.push(Math.log1p(s / Math.max(1, edges[b + 1] - edges[b])));
    }
    bands.push(row);
    level.push(Math.sqrt(e / n));
  }
  // Normalise each band to its own 98th percentile; loudness to the clip's.
  for (let b = 0; b < nb; b++) {
    const hi = quantile(bands.map((r) => r[b]), 0.98) || 1, lo = quantile(bands.map((r) => r[b]), 0.1);
    for (const r of bands) r[b] = +Math.max(0, Math.min(1, (r[b] - lo) / (hi - lo || 1))).toFixed(2);
  }
  const lhi = quantile(level, 0.98) || 1;
  return { fps, bands, level: level.map((v) => +Math.min(1, v / lhi).toFixed(2)) };
}

/**
 * Individual drum hits: kicks, snares/claps and hats, from audio at 44.1 kHz (so hats show).
 * Onsets come from the log spectral flux; each is classified by where the new energy of its attack
 * sits (linear power rise per band: < 150 Hz, 150 Hz-1 kHz, 1-6 kHz, > 6 kHz), each band scaled by
 * its own typical attack. Returns { kick, snare, hat }: lists of { t, v } with v 0..1 in its kind.
 */
export function hits(x44, sr = 44100) {
  const n = 2048, hop = 441, fps = sr / hop, bins = n / 2 + 1, hz = sr / n;
  const win = new Float32Array(n).map((_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n));
  const edges = [0, Math.round(150 / hz), Math.round(1000 / hz), Math.round(6000 / hz), bins];
  const frames = Math.floor(x44.length / hop);
  const flux = new Float32Array(frames), band = [0, 1, 2, 3].map(() => new Float32Array(frames));
  const re = new Float32Array(n), im = new Float32Array(n);
  let prevP = new Float32Array(bins), prevL = new Float32Array(bins);
  for (let f = 0; f < frames; f++) {
    const c = f * hop - n / 2;
    for (let i = 0; i < n; i++) { const v = c + i >= 0 && c + i < x44.length ? x44[c + i] : 0; re[i] = v * win[i]; im[i] = 0; }
    fft(re, im);
    const P = new Float32Array(bins), Lg = new Float32Array(bins);
    let fl = 0;
    for (let k = 1; k < bins; k++) {
      P[k] = re[k] * re[k] + im[k] * im[k];
      Lg[k] = Math.log1p(1000 * Math.sqrt(P[k]));
      const d = Lg[k] - prevL[k];
      if (d > 0) fl += d;
    }
    flux[f] = fl;
    for (let b = 0; b < 4; b++) {
      let s = 0;
      for (let k = Math.max(1, edges[b]); k < edges[b + 1]; k++) { const d = P[k] - prevP[k]; if (d > 0) s += d; }
      band[b][f] = Math.sqrt(s);
    }
    prevP = P; prevL = Lg;
  }
  const env = onsetEnvelope(flux);
  const thr = quantile(Array.from(env).filter((v) => v > 0.05), 0.45);
  const cands = [];
  for (let f = 1; f < frames - 1; f++) {
    if (env[f] < thr || env[f] < env[f - 1] || env[f] < env[f + 1]) continue;
    if (cands.length && f - cands[cands.length - 1] < 0.045 * fps) { if (env[f] > env[cands[cands.length - 1]]) cands[cands.length - 1] = f; continue; }
    cands.push(f);
  }
  const at = (sig, f) => Math.max(sig[f - 1] ?? 0, sig[f], sig[f + 1] ?? 0, sig[f + 2] ?? 0);
  const B = band.map((sig) => cands.map((f) => at(sig, f)));
  const Q = B.map((a) => quantile(a, 0.85) || 1);
  const out = { kick: [], snare: [], hat: [] };
  cands.forEach((f, i) => {
    const [lo, lm, mi, hi] = B.map((a, b) => a[i] / Q[b]);
    const t = +(f / fps + 0.012).toFixed(4); // the attack peaks a little after the frame centre
    if (lo >= 0.5 && lo >= lm * 0.8) out.kick.push({ t, v: lo });
    if (mi >= 0.45 && (lm >= 0.3 || hi >= 0.4) && mi >= lo * 0.5) out.snare.push({ t, v: mi });
    else if (hi >= 0.4 && lo < 0.35 && mi < 0.6) out.hat.push({ t, v: hi });
  });
  for (const k of Object.keys(out)) {
    const top = quantile(out[k].map((e) => e.v), 0.9) || 1;
    // Weak "hits" (vinyl crackle, ghost notes, bleed) would make the picture twitch: drop them.
    out[k] = out[k].map((e) => ({ t: e.t, v: +Math.min(1, e.v / top).toFixed(2) })).filter((e) => e.v >= 0.35);
  }
  return out;
}
