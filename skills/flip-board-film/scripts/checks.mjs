// The skill's own quality checks. Each returns a list of plain-language failures (empty = pass).
// Input problems (drum, fit) are found in spec.mjs and exit 1; these exit 3.
import { contrast } from './sketo-lint/color.mjs';
import { MIN_HOLD } from '../assets/mechanics.mjs';

// type size, as a share of the frame's short side, per role
export const MIN_TYPE = { flap: 0.032, letters: 0.026, plate: 0.026, face: 0.026, header: 0.02, small: 0.016, label: 0.012 };
// contrast needed per pair
export const MIN_CONTRAST = { flap: 4.5, letters: 4.5, plate: 4.5, face: 4.5, header: 3, small: 3, label: 3 };

/** Settle: every change comes to rest, then holds still long enough to read, before the next change or the end. */
export function checkSettle(plans) {
  const out = [];
  plans.forEach((plan, si) => plan.pages.forEach((p, pi) => {
    const where = `scene ${si + 1} page ${pi + 1}`, next = plan.pages[pi + 1];
    if (p.tick && p.interval) { if (p.settle > p.start + p.interval - 0.05) out.push(`settle: ${where}: the tick takes ${(p.settle - p.start).toFixed(2)} s but ticks come every ${p.interval} s; use "speed": "real" or a longer "interval"`); return; }
    const until = next ? next.start : plan.duration, hold = until - p.settle;
    if (hold < MIN_HOLD - 1e-6) out.push(`settle: ${where}: the last cell stops at ${p.settle.toFixed(2)} s and the board holds only ${hold.toFixed(2)} s before ${next ? 'the next change' : 'the end'}; hold at least ${MIN_HOLD} s ("hold": ${MIN_HOLD} or more)`);
  }));
  return out;
}

/** Type size: every text's cap height at its smallest on screen (start of the push, far side of the angled view). */
export function checkTypeSize(measures, W, H, where = '') {
  const short = Math.min(W, H), out = [];
  for (const it of measures.items) {
    const need = (MIN_TYPE[it.role] ?? 0.02) * short;
    if (it.capPx + 1e-6 < need) out.push(`type size: ${where}${it.role} "${String(it.text).slice(0, 40)}" is ${it.capPx.toFixed(1)} px tall (cap height) but needs ${need.toFixed(1)} px (${((MIN_TYPE[it.role] ?? 0.02) * 100).toFixed(1)}% of ${short} px). ${fixFor(measures.look, it.role)}`);
  }
  return out;
}
function fixFor(look, role) {
  if (look === 'splitflap' && role === 'flap') return 'Use fewer or narrower columns, shorter texts, or "lines": 2 to stack the columns; or page the table.';
  if (look === 'felt') return 'Use shorter lines or fewer lines per page.';
  if (look === 'enamel') return 'Use shorter plate texts or fewer plates per page.';
  if (look === 'trivision') return 'Use fewer or shorter lines on the face.';
  return 'Shorten the text.';
}

/** Contrast: printed ink against its ground for every text the scene shows. */
export function checkContrast(measures, where = '') {
  const out = [], seen = new Set();
  for (const it of measures.items) {
    const key = `${it.role}|${it.fg}|${it.bg}`; if (seen.has(key) || !it.fg || !it.bg) continue; seen.add(key);
    const c = contrast(it.fg, it.bg), need = MIN_CONTRAST[it.role] ?? 4.5;
    if (c + 1e-9 < need) out.push(`contrast: ${where}${it.role} ink ${it.fg} on ${it.bg} is ${c.toFixed(2)}:1, needs ${need}:1; pick a darker ink or lighter ground in the palette (or another palette)`);
  }
  return out;
}

/** Fill: the object should fill the frame (owner's note): at the end of the camera move its box covers enough of the frame. */
export function checkFill(measures) {
  const { end, W, H } = measures.box, w = (end[2] - end[0]) / W, h = (end[3] - end[1]) / H;
  const out = [];
  const need = measures.cam === 'three-quarter' ? 0.7 : 0.8;   // the angled view keeps air around the far corner
  if (Math.max(w, h) < need) out.push(`fill: the ${measures.look} board covers only ${(w * 100).toFixed(0)}% x ${(h * 100).toFixed(0)}% of the frame; add rows or lines, or use another format`);
  if (end[0] < -2 || end[1] < -2 || end[2] > W + 2 || end[3] > H + 2) out.push(`fill: the ${measures.look} board runs off the frame at the end of the camera move`);
  return out;
}

// ------------------------------------------------------------------ sound sync (on the encoded file)
// pcm: Float32Array mono at sr. Each expected burst (the first landing of a change) must start in the
// audio within one frame; nothing loud may play in a still hold.
export function envelope(pcm, sr, win = 0.005) {
  const n = Math.round(sr * win), out = new Float32Array(Math.floor(pcm.length / n));
  for (let i = 0; i < out.length; i++) { let s = 0; for (let j = 0; j < n; j++) { const v = pcm[i * n + j]; s += v * v; } out[i] = Math.sqrt(s / n); }
  return { env: out, step: win };
}
export function checkSoundSync(pcm, sr, bursts, fps, holds = [], early = 0.06) {
  const { env, step } = envelope(pcm, sr), out = [], tol = 1 / fps;
  const sorted = [...env].sort((a, b) => a - b), floor = Math.max(sorted[Math.floor(sorted.length * 0.1)] ?? 0, 1e-5), peak = sorted[sorted.length - 1] ?? 0;
  const thr = Math.max(floor * 10, peak * 0.012);
  for (const b of bursts) {
    const i0 = Math.max(0, Math.floor((b - 0.25) / step)), i1 = Math.min(env.length, Math.ceil((b + 0.25) / step));
    let on = null; for (let i = i0; i < i1; i++) if (env[i] > thr) { on = i * step; break; }
    if (on == null) out.push(`sound sync: no sound found for the change landing at ${b.toFixed(2)} s`);
    // the motor starts when the first flap is released, one fall (52 ms) before it lands
    else if (on < b - early - tol - step || on > b + tol + step) out.push(`sound sync: the change landing at ${b.toFixed(2)} s is heard at ${on.toFixed(2)} s (${((on - b) * 1000).toFixed(0)} ms off; one frame is ${(tol * 1000).toFixed(0)} ms)`);
  }
  for (const [a, z] of holds) {
    if (z - a < 0.4) continue;
    const i0 = Math.ceil((a + 0.3) / step), i1 = Math.floor((z - 0.05) / step);
    for (let i = i0; i < i1; i++) if (env[i] > thr * 4) { out.push(`sound sync: sound at ${(i * step).toFixed(2)} s while the board is still (${a.toFixed(2)}-${z.toFixed(2)} s)`); break; }
  }
  return { errors: out, threshold: thr, bursts: bursts.length };
}
