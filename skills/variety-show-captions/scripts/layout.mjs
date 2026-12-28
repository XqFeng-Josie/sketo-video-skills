// Formats, platform safe frames, how the source fits each output, and automatic caption placement.

export const SIZES = { "9:16": [1080, 1920], "16:9": [1920, 1080], "1:1": [1080, 1080], "4:5": [1080, 1350], "3:4": [1080, 1440] };
// Conservative frames that keep text clear of Douyin / Xiaohongshu / Channels / Shorts UI (px at the size above).
export const SAFE = {
  "9:16": { top: 230, bottom: 400, left: 60, right: 150 },
  "16:9": { top: 70, bottom: 120, left: 96, right: 96 },
  "1:1": { top: 60, bottom: 100, left: 60, right: 60 },
  "4:5": { top: 80, bottom: 140, left: 60, right: 60 },
  "3:4": { top: 80, bottom: 140, left: 60, right: 60 },
};

/** The output aspect closest to the source's. */
export function aspectOf(w, h) {
  const r = w / h;
  return Object.entries(SIZES).map(([k, [a, b]]) => [k, Math.abs(Math.log(r / (a / b)))]).sort((x, y) => x[1] - y[1])[0][0];
}

/** Output variants for a spec's formats (["source", "9:16"]), deduplicated, each with its fit. */
export function variants(formats, src, opts = {}) {
  const srcAspect = aspectOf(src.width, src.height);
  const list = [];
  for (const f of formats ?? ["source"]) {
    const aspect = f === "source" ? srcAspect : f;
    if (!SIZES[aspect] || list.some((v) => v.aspect === aspect)) continue;
    const k = opts.draft ? 0.5 : 1, W = SIZES[aspect][0] * k, H = SIZES[aspect][1] * k;
    const landscapeIntoPortrait = src.width > src.height && H > W;
    list.push({ aspect, W, H, k, fit: landscapeIntoPortrait ? "band" : "cover", bandY: opts.bandY ?? 0.5, isSource: aspect === srcAspect });
  }
  return list;
}

/** Where the source frame lands in an output: cover (cropped around focus) or band (full width, letterboxed). */
export function fitRect(v, src, focus = [0.5, 0.5]) {
  if (v.fit === "band") {
    const h = Math.round((v.W * src.height) / src.width / 2) * 2;
    const y = Math.round(((v.H - h) * v.bandY) / 2) * 2;
    return { x: 0, y, w: v.W, h, scale: v.W / src.width, band: true };
  }
  const s = Math.max(v.W / src.width, v.H / src.height);
  const w = src.width * s, h = src.height * s;
  return { x: -(w - v.W) * focus[0], y: -(h - v.H) * focus[1], w, h, scale: s, band: false };
}
/** A box in source-normalised coords [x, y, w, h] to output pixels. */
export function mapBox(box, rect) { return [rect.x + box[0] * rect.w, rect.y + box[1] * rect.h, box[2] * rect.w, box[3] * rect.h]; }

// ---------- size estimates (the stage measures exactly; these drive auto-placement) ----------
const isWide = (c) => /[⺀-鿿豈-﫿＀-￯　-〿]/.test(c);
export function textWidth(text, size) { return [...String(text ?? "")].reduce((w, c) => w + (isWide(c) ? size * 0.98 : size * 0.6), 0); }

/** Estimated settled box [x, y, w, h] in px for a caption at its centre point (cx, cy). */
export function estimateBox(cap, cx, cy, U = 1) {
  const s = (cap.size ?? 100) * U, tw = textWidth(cap.text, s);
  const at = (w, h, ox = 0, oy = 0) => [cx - w / 2 + ox, cy - h / 2 + oy, w, h];
  switch (cap.type) {
    case "pop": return at(tw + s * 1.3, s * 1.7);
    case "whisper": { const w = Math.max(tw, textWidth(cap.kicker, s * 0.7)) + s * 0.3; return [cx, cy - s * 1.9, w, s * 2.3]; }
    case "marks": { const ms = cap.marks ?? [{}], k = 1080 * U, xs = ms.map((m) => (m.dx ?? 0) * k), ys = ms.map((m) => (m.dy ?? 0) * k); return [cx + Math.min(...xs) - s * 0.6, cy + Math.min(...ys) - s * 0.65, Math.max(...xs) - Math.min(...xs) + s * 1.2, Math.max(...ys) - Math.min(...ys) + s * 1.3]; }
    case "vertical": { const n = [...String(cap.text)].length; return at(s * 1.5, n * s + s * 0.4); }
    case "badge": return at(tw + s * 2.3, s * 1.75);
    case "burst": { const R = tw * 0.5 + s * 0.42; return at(R * 2.5, R * 1.9); }
    case "ticket": return at(tw + s * 2.1, s * 2.0);
    case "stamp": return at(s * 2.8, s * 2.8);
    case "nametag": return at(Math.max(tw, s * 2) + s * 0.6, s * 2.6, s * 0.1, 0);
    case "callout": return at(tw + s * 1.1, s * 1.65);
    case "stars": return at(textWidth(cap.label, s * 0.62) + (cap.of ?? 5) * s * 1.05 + s * 0.9, s * 1.55);
    case "pin": return [cx - s * 0.6, cy - s * 1.6, textWidth(cap.text, s * 0.7) + s * 1.9, s * 2.0];
    case "subtitle": return at(tw + s * 0.4, s * 1.4);
    case "bug": return [cx, cy - s * 0.85, textWidth(cap.text, s) + s * 2.9, s * 1.7];
    case "sticker": return at(s * 1.9 + (cap.label ? textWidth(cap.label, s * 0.42) * 0.6 : 0), s * 2.0);
    default: return at(s, s);
  }
}

// ---------- auto placement ----------
// Candidate centres (fractions of the frame) per caption type, best first; portrait and landscape.
const SLOTS = {
  portrait: {
    pop: [[0.46, 0.7], [0.46, 0.27], [0.46, 0.6], [0.46, 0.36]], whisper: [[0.08, 0.27], [0.08, 0.62], [0.08, 0.45]], marks: [[0.46, 0.3], [0.46, 0.62], [0.7, 0.45]],
    vertical: [[0.13, 0.5], [0.8, 0.5]], badge: [[0.44, 0.63], [0.44, 0.27], [0.44, 0.45]], burst: [[0.46, 0.7], [0.46, 0.3], [0.46, 0.5]], ticket: [[0.46, 0.7], [0.46, 0.29], [0.46, 0.5]],
    stamp: [[0.7, 0.36], [0.26, 0.36], [0.7, 0.62], [0.26, 0.62]], nametag: [[0.42, 0.66], [0.42, 0.3], [0.42, 0.48]], callout: [[0.3, 0.75], [0.6, 0.25], [0.6, 0.7]],
    stars: [[0.45, 0.76], [0.45, 0.25]], pin: [[0.12, 0.7], [0.12, 0.3]], subtitle: [[0.46, 0.77], [0.46, 0.25]], bug: [[0.075, 0.155]], sticker: [[0.72, 0.33], [0.22, 0.33], [0.72, 0.6], [0.22, 0.6]],
  },
  landscape: {
    pop: [[0.5, 0.78], [0.5, 0.24], [0.3, 0.76]], whisper: [[0.06, 0.32], [0.6, 0.3]], marks: [[0.75, 0.3], [0.25, 0.3]],
    vertical: [[0.92, 0.45], [0.08, 0.45]], badge: [[0.24, 0.17], [0.76, 0.17]], burst: [[0.72, 0.3], [0.28, 0.3], [0.72, 0.7]], ticket: [[0.68, 0.76], [0.32, 0.76]],
    stamp: [[0.86, 0.3], [0.14, 0.3]], nametag: [[0.25, 0.72], [0.75, 0.72]], callout: [[0.2, 0.82], [0.82, 0.18]],
    stars: [[0.76, 0.84], [0.24, 0.84]], pin: [[0.08, 0.76], [0.6, 0.76]], subtitle: [[0.5, 0.86]], bug: [[0.06, 0.12]], sticker: [[0.85, 0.3], [0.15, 0.3]],
  },
};
// Default sizes (px at a 1080 short side), big on purpose: captions are read on a phone.
export const DEFAULT_SIZE = { pop: 150, whisper: 72, marks: 160, vertical: 88, badge: 86, burst: 170, ticket: 140, stamp: 100, nametag: 120, callout: 66, stars: 76, pin: 92, subtitle: 60, bug: 52, sticker: 130 };

const overlap = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1]));
export const boxOverlap = overlap;
const inside = (b, f) => b[0] >= f[0] - 1 && b[1] >= f[1] - 1 && b[0] + b[2] <= f[0] + f[2] + 1 && b[1] + b[3] <= f[1] + f[3] + 1;
export const safeRect = (v) => { const s = SAFE[v.aspect], k = v.k ?? 1; return [s.left * k, s.top * k, v.W - (s.left + s.right) * k, v.H - (s.top + s.bottom) * k]; };
export const boxInside = inside;

/**
 * Give every caption without x/y a position: the first slot whose estimated box sits in the safe frame
 * and clears avoid boxes and captions on screen at the same time. Positioned captions are kept.
 * caps carry output times t0/t1; avoid: [{ t0, t1, box(px) }]. Returns placed captions (new objects).
 */
export function autoPlace(caps, v, avoid = []) {
  const U = Math.min(v.W, v.H) / 1080, orient = v.H > v.W ? "portrait" : "landscape", safe = safeRect(v);
  const placed = [];
  for (let c of caps) {
    // shrink a default-sized caption that is wider or taller than the safe frame allows (never below 60 %)
    const probe = estimateBox(c, v.W / 2, v.H / 2, U);
    const fitK = Math.min(1, (safe[2] * 0.94) / probe[2], (safe[3] * (c.type === "vertical" ? 0.9 : 0.45)) / probe[3]);
    if (!c.sizeSet && fitK < 1 && c.type !== "bug") c = { ...c, size: c.size * Math.max(0.6, fitK) };
    if (c.x !== undefined && c.y !== undefined) { placed.push(c); continue; }
    const live = (o) => o.t0 < c.t1 && c.t0 < o.t1;
    const others = placed.filter(live).map((o) => estimateBox(o, o.x * v.W, o.y * v.H, U));
    const blocks = avoid.filter(live).map((a) => a.box);
    // preferred slots first, then a scan down the safe frame; at each, the default size, then smaller
    // (auto-sized captions only) before accepting any overlap with the subject or another caption
    const pad = (bx) => [bx[0] - v.W * 0.015, bx[1] - v.H * 0.015, bx[2] + v.W * 0.03, bx[3] + v.H * 0.03];
    const cx0 = (safe[0] + safe[2] / 2) / v.W, scan = [];
    for (let y = safe[1] / v.H + 0.05; y < (safe[1] + safe[3]) / v.H - 0.03; y += 0.05) scan.push([cx0, +y.toFixed(3)]);
    const slots = [...(SLOTS[orient][c.type] ?? [[0.5, 0.5]]), ...(["whisper", "pin", "bug", "vertical"].includes(c.type) ? [] : scan)];
    const scales = c.sizeSet ? [1] : [1, 0.85, 0.72];
    let best = null;
    for (const k of scales) {
      const ck = { ...c, size: c.size * k };
      for (const [sx, sy] of slots) {
        const b = estimateBox(ck, sx * v.W, sy * v.H, U), area = b[2] * b[3];
        const cost = (inside(b, safe) ? 0 : 1) + others.reduce((s, o) => s + overlap(b, o) / area, 0) * 2 + blocks.reduce((s, o) => s + overlap(b, pad(o)) / area, 0) * 3;
        const score = cost + (1 - k) * 0.05; // prefer the full size when both are clear
        if (!best || score < best.score - 1e-6) best = { score, cost, x: sx, y: sy, size: ck.size };
      }
      if (best.cost === 0) break;
    }
    c = { ...c, size: best.size };
    placed.push({ ...c, x: best.x, y: best.y, autoPlaced: true });
  }
  return placed;
}
