// Variety-show SFX synthesised locally (no samples, no API): ding, boing, pop, whoosh, stamp, hit,
// sparkle, rewind, tick. Adapted from Sketo's sticker-explainer-film foley (same pure-buffer approach).
export const RATE = 48000;
function noise(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2147483648 - 1; }; }
const env = (t, a, d) => (t < a ? t / a : Math.exp(-(t - a) / d));
function lowpass(buf, hz) { const k = 1 - Math.exp((-2 * Math.PI * hz) / RATE); let y = 0; for (let i = 0; i < buf.length; i++) { y += k * (buf[i] - y); buf[i] = y; } return buf; }
function highpass(buf, hz) { const k = Math.exp((-2 * Math.PI * hz) / RATE); let y = 0, px = 0; for (let i = 0; i < buf.length; i++) { y = k * (y + buf[i] - px); px = buf[i]; buf[i] = y; } return buf; }
const make = (sec, f) => { const n = Math.round(sec * RATE), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = f(i / RATE, i); return b; };

export function synth(type, { seed = 1, pitch = 1 } = {}) {
  const r = noise(seed);
  switch (type) {
    case "ding": { // small bell: inharmonic partials, quick attack, ringing decay
      const f = 1320 * pitch;
      return make(0.9, (t) => (Math.sin(2 * Math.PI * f * t) * 0.5 + Math.sin(2 * Math.PI * f * 2.76 * t) * 0.18 * Math.exp(-t * 9) + Math.sin(2 * Math.PI * f * 5.4 * t) * 0.08 * Math.exp(-t * 18)) * env(t, 0.002, 0.28) * 0.55);
    }
    case "boing": { // spring: a sine whose pitch wobbles and rises, cartoon style
      let ph = 0;
      return make(0.55, (t) => { const fr = (170 + 260 * t) * pitch * (1 + 0.32 * Math.sin(2 * Math.PI * 13 * t) * Math.exp(-t * 4)); ph += (2 * Math.PI * fr) / RATE; return Math.sin(ph) * env(t, 0.004, 0.18) * 0.55; });
    }
    case "pop": { let ph = 0; return make(0.12, (t) => { ph += (2 * Math.PI * (420 + 1600 * t) * pitch) / RATE; return Math.sin(ph) * env(t, 0.002, 0.03) * 0.5; }); }
    case "whoosh": { const b = make(0.42, (t) => r() * Math.sin(Math.PI * Math.min(1, t / 0.42)) ** 2); return highpass(lowpass(b, 2600 * pitch), 300).map((v) => v * 0.5); }
    case "stamp": { // rubber stamp / sticker slap: thump + papery click
      const th = make(0.12, (t) => Math.sin(2 * Math.PI * (110 - 300 * t) * t) * env(t, 0.002, 0.03) * 0.75);
      const cl = lowpass(make(0.05, (t) => r() * env(t, 0.0008, 0.01)), 4200);
      for (let i = 0; i < cl.length; i++) th[i] += cl[i];
      return th;
    }
    case "hit": { // freeze-frame impact: sub drop + crash noise tail
      const b = make(0.9, (t) => Math.sin(2 * Math.PI * (70 - 25 * t) * t) * env(t, 0.003, 0.22) * 0.9);
      const cr = highpass(make(0.9, (t) => r() * env(t, 0.002, 0.16)), 1800);
      for (let i = 0; i < b.length; i++) b[i] += cr[i] * 0.35;
      return b;
    }
    case "sparkle": { // three quick high glints
      return make(0.5, (t) => [0, 0.08, 0.17].reduce((s, o, k) => s + (t > o ? Math.sin(2 * Math.PI * (2600 + k * 520) * pitch * (t - o)) * env(t - o, 0.001, 0.05) : 0), 0) * 0.22);
    }
    case "rewind": { // tape rewind: fast descending chirps over a hiss
      const b = make(0.7, (t) => { const f = 2400 - 1900 * (t / 0.7); return (Math.sin(2 * Math.PI * f * t * (1 + 0.3 * Math.sin(t * 90))) * 0.25 * (Math.sin(t * 2 * Math.PI * 22) > 0 ? 1 : 0.3) + r() * 0.12) * Math.sin(Math.PI * Math.min(1, t / 0.7)); });
      return highpass(b, 400);
    }
    case "tick": return make(0.05, (t) => Math.sin(2 * Math.PI * 1500 * pitch * t) * env(t, 0.0005, 0.012) * 0.4);
  }
  throw new Error(`unknown sound ${type}`);
}

/** Mix cues [{ type, t, pitch?, gain? }] into a mono buffer of `total` seconds with a soft limiter. */
export function mixCues(cues, total, gain = 0.7) {
  const out = new Float32Array(Math.ceil(total * RATE));
  cues.forEach((c, k) => {
    const s = synth(c.type, { seed: 7 + k * 13, pitch: c.pitch ?? 1 }), at = Math.round(c.t * RATE), gg = gain * (c.gain ?? 1);
    for (let i = 0; i < s.length && at + i < out.length; i++) if (at + i >= 0) out[at + i] += s[i] * gg;
  });
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.1) / 1.1;
  return out;
}

export function wav(samples) {
  const n = samples.length, buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVE", 8); buf.write("fmt ", 12);
  buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22); buf.writeUInt32LE(RATE, 24); buf.writeUInt32LE(RATE * 2, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
  buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return buf;
}

/** Default cues for captions (output times t0) and edit pieces; a caption may set "sfx": false. */
export function cuesFor(items, pieces = []) {
  const cues = [];
  for (const it0 of items) {
    if (it0.sfx === false) continue;
    const it = { ...it0, t: it0.t0 ?? it0.t };
    switch (it.type) {
      case "pop": cues.push({ type: "boing", t: it.t + 0.02 }); if (it.sparkles) cues.push({ type: "sparkle", t: it.t + 0.45, gain: 0.8 }); break;
      case "nametag": cues.push({ type: "pop", t: it.t }, { type: "boing", t: it.t + 0.12, pitch: 1.15 }); break;
      case "marks": (it.marks ?? []).forEach((m, k) => cues.push({ type: "ding", t: it.t + k * (it.gap ?? 0.22), pitch: 1 + k * 0.19 })); break;
      case "vertical": [...it.text].forEach((c, k) => cues.push({ type: "tick", t: it.t + k * 0.08, pitch: 1.3 - k * 0.07, gain: 0.7 })); break;
      case "badge": cues.push({ type: "whoosh", t: it.t - 0.05 }, { type: "stamp", t: it.t + 0.3 }); break;
      case "burst": cues.push({ type: "stamp", t: it.t, gain: 0.9 }); break;
      case "ticket": cues.push({ type: "whoosh", t: it.t - 0.12, pitch: 1.4, gain: 0.6 }, { type: "stamp", t: it.t + 0.1 }); break;
      case "whisper": [...it.text].forEach((c, k) => { if (k % 2 === 0) cues.push({ type: "tick", t: it.t + 0.15 + k / (it.cps ?? 14), pitch: 1.8, gain: 0.35 }); }); break;
      case "callout": cues.push({ type: "pop", t: it.t, pitch: 1.3 }, { type: "pop", t: it.t + 0.24 }); break;
      case "stars": for (let i = 0; i < it.score; i++) cues.push({ type: "ding", t: it.t + 0.25 + i * 0.12, pitch: 1 + i * 0.12, gain: 0.6 }); break;
      case "pin": cues.push({ type: "pop", t: it.t + 0.22, pitch: 0.8 }); break;
      case "stamp": cues.push({ type: "stamp", t: it.t + 0.1 }); break;
      case "sticker": cues.push({ type: it.kind === "bulb" || it.kind === "check" ? "ding" : it.kind === "cross" || it.kind === "anger" ? "stamp" : "pop", t: it.t + 0.05, pitch: it.kind === "cross" ? 0.7 : 1 }); break;
    }
  }
  for (const p of pieces) {
    if (p.kind === "freeze") cues.push({ type: "hit", t: p.out0 });
    if (p.kind === "rewind") cues.push({ type: "rewind", t: p.out0, gain: 0.8 });
  }
  return cues.filter((c) => c.t >= 0);
}
