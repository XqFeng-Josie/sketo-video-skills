// The film's own sound, made here: soft, wooden, dry. Events from plan.mjs: [name, seconds, value].
import { track, writeWav } from "./synth.mjs";
export function sound(ev, dur, file) {
  const tr = track(dur), S = (f, x) => Math.sin(2 * Math.PI * f * x); let s = 9; const n = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x3fffffff - 1);
  const wood = (t, f, g, d = 34) => { let lp = 0; tr.add(t, (x) => { lp += (n() - lp) * 0.25; return (S(f, x) + 0.35 * S(f * 2.76, x) * Math.exp(-x * 60) + (x < 0.006 ? lp * 1.4 : 0)) * Math.exp(-x * d) * Math.min(1, x * 900); }, 0.3, g); };
  const air = (t, len, g, lo = 0.02, hi = 0.16) => { let a = 0, b = 0; tr.add(t, (x) => { const k = x / len, e = Math.sin(Math.PI * k) ** 2; a += (n() - a) * (lo + (hi - lo) * e); b += (a - b) * 0.5; return b * e; }, len, g); };
  const bell = (t, f, g) => tr.add(t, (x) => (S(f, x) + 0.25 * S(f * 2, x) + 0.1 * S(f * 3.01, x)) * Math.exp(-x * 5.5) * Math.min(1, x * 400), 0.9, g);
  const P = [392, 440, 523.25, 587.33, 783.99];
  for (const [k, t, a] of ev) { if (t > dur - 0.2) continue;
    if (k === "key") wood(t, 620 + ((t * 977) % 90), 0.16, 60); else if (k === "drop") wood(t, [300, 360, 420, 480][a] ?? 340, 0.26); else if (k === "knock") wood(t, 230, 0.34, 24);
    else if (k === "thunk") { wood(t, 110, 0.62, 16); wood(t, 390, 0.2, 40); } else if (k === "ok") bell(t, P[a], a === 4 ? 0.2 : 0.11); else if (k === "no") { wood(t, 165, 0.34, 14); wood(t + 0.13, 147, 0.34, 14); }
    else if (k === "whoosh") air(t - 0.05, 0.6, 1.5); else if (k === "slide") air(t, 0.9, 1.1, 0.02, 0.1); else if (k === "sweep") { air(t, a, 2.2, 0.02, 0.22); bell(t + a * 0.8, 261.63, 0.1); } else if (k === "tick") wood(t, 1150, a ?? 0.05, 90);
  }
  writeWav(tr, file, { peak: 0.8, fade: 0.5 });
}
