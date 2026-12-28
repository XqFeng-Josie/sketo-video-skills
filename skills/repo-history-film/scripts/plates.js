// repo-history-film plate engine. Plain browser JS, canvas 2D, deterministic: a frame is a pure
// function of film time. window.__film.setup(...) once per format, then __film.frame(s) draws time s.
// Plates: title, gridWeeks (whole history, a square a week), grid (a square a day, 1-2 years),
// stars, releases, credits, end. 16:9 and 9:16 have their own compositions.
// Every number drawn is computed here from history.json / stars.json and carries its source (src),
// which the probe hands back to render.mjs for the traced-numbers check.
(function () {
  "use strict";
  const cv = document.getElementById("stage");
  const ctx = cv.getContext("2d");
  const SERIF = "EBG", MONO = "GMono";

  // ---------- utilities ----------
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const lerp = (a, b, k) => a + (b - a) * k;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const ease = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
  const fmt = (n) => Number(n).toLocaleString("en-US");
  const kfmt = (v) => (v >= 1000 ? `${fmt(v / 1000)}k` : fmt(v));
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const MON = MONTHS.map((m) => m.slice(0, 3));
  const longDate = (d) => `${+d.slice(8, 10)} ${MONTHS[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const shortDate = (d) => `${+d.slice(8, 10)} ${MON[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
  const dayNum = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10)) / 864e5;
  const fromDayNum = (n) => new Date(Math.round(n) * 864e5).toISOString().slice(0, 10);
  function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  const rgba = (c, a) => { const [r, g, b] = hex(c); return `rgba(${r},${g},${b},${a})`; };
  function noise1(seed) { const r = rng(seed), v = Array.from({ length: 256 }, r); return (x) => { const i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return lerp(v[i & 255], v[(i + 1) & 255], s) * 2 - 1; }; }
  const dow = (d) => (new Date(d + "T00:00:00Z").getUTCDay() + 6) % 7;   // Monday = 0
  function* daysOfYear(y) { for (let n = dayNum(`${y}-01-01`); fromDayNum(n).startsWith(String(y)); n++) yield fromDayNum(n); }
  const colOf = (d) => Math.floor((dayNum(d) - dayNum(d.slice(0, 4) + "-01-01") + dow(d.slice(0, 4) + "-01-01")) / 7);

  // ---------- state ----------
  let S = null;            // { W, H, land, pal, hs, stars, spec, scenes, L }
  let REC = null;          // probe items while recording
  let ALPHA = 1;           // global alpha for fades (text is recorded only when fully shown)
  let NOTEXT = false;      // draw everything but the text: the text-free frame the contrast check measures against
  let ZOOM = 1;            // the slow push-in on the plate body, set per frame

  // ---------- type ----------
  function font(size, { weight = 400, italic = false, mono = false, caps = false } = {}) {
    ctx.font = `${italic ? "italic " : ""}${weight} ${size}px ${mono ? MONO : SERIF}`;
    ctx.fontVariantCaps = caps ? "all-small-caps" : "normal";
    ctx.letterSpacing = caps ? `${(size * 0.1).toFixed(1)}px` : "0px";
  }
  function measure(s, size, f = {}) { font(size, f); return ctx.measureText(s).width; }
  // Shrink a size until the string fits maxW (never below min).
  function fit(s, maxW, size, min, f = {}) { let z = size; while (z > min && measure(s, z, f) > maxW) z -= 1; return z; }
  /** Draw text and record its probe box. o: size, color, align, weight, italic, mono, caps, role, src, alpha. */
  function T(s, x, y, o = {}) {
    const { size = 30, color = S.pal.ink, align = "left", alpha = 1, role = "label", src = null, ...f } = o;
    font(size, f); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = "alphabetic";
    const a = alpha * ALPHA; ctx.globalAlpha = a;
    if (!NOTEXT) ctx.fillText(s, x, y); ctx.globalAlpha = 1;
    const m = ctx.measureText(s), w = m.width;
    if (REC && a > 0.99 && String(s).trim()) {
      const x0 = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
      const b = box(x0, y - Math.max(m.actualBoundingBoxAscent, size * 0.5), x0 + w, y + Math.max(m.actualBoundingBoxDescent, 1));
      REC.push({ kind: "text", text: String(s), role, ...b, size: size * ctx.getTransform().a, lines: 1, fg: color, within: "plate", src: src ?? (/\d/.test(s) ? null : "words") });
    }
    return w;
  }
  function wrap(s, maxW, size, f = {}) {
    font(size, f); const words = String(s).split(/\s+/), lines = []; let line = "";
    for (const w of words) { const t = line ? line + " " + w : w; if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line); return lines;
  }
  // probe boxes in frame pixels (the plate body is drawn under a slow push-in transform)
  function box(x0, y0, x1, y1) { const m = ctx.getTransform(); return { x0: m.a * x0 + m.e, y0: m.d * y0 + m.f, x1: m.a * x1 + m.e, y1: m.d * y1 + m.f }; }
  const art = (name, x0, y0, x1, y1, under = false) => { if (REC && ALPHA > 0.99) REC.push({ kind: "art", name, ...box(x0, y0, x1, y1), ...(under ? { under: true } : {}) }); };

  // ---------- paper: grain, fibres, soft mottling (cached per size and palette) ----------
  const paperCache = new Map();
  function paper(w, h, pal) {
    const key = `${w}x${h}${pal.ground}${pal.ink}`;
    if (paperCache.has(key)) return paperCache.get(key);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const g = c.getContext("2d"); g.fillStyle = pal.ground; g.fillRect(0, 0, w, h);
    const r = rng(7), img = g.getImageData(0, 0, w, h), d = img.data;
    const nA = noise1(11), nB = noise1(23);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const v = (nA(x / 180 + nB(y / 240) * 2) + nB(y / 150 + x / 400)) * 3 + (r() - 0.5) * 8;
      d[i] += v; d[i + 1] += v; d[i + 2] += v * 0.92;
    }
    g.putImageData(img, 0, 0);
    for (let k = 0; k < (w * h) / 1400; k++) {
      const x = r() * w, y = r() * h, a = r() * Math.PI, L = 6 + r() * 22;
      g.strokeStyle = r() < 0.5 ? rgba(pal.ink, 0.035 + r() * 0.03) : "rgba(255,255,255,0.12)";
      g.lineWidth = 0.6 + r() * 0.5; g.beginPath(); g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 4, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 4, x + Math.cos(a) * L, y + Math.sin(a) * L); g.stroke();
    }
    paperCache.set(key, c); return c;
  }

  // ---------- layout per orientation ----------
  function layout(W, H) {
    if (W > H) return { land: true, m: 40, head: 104, rule: 124, x0: 96, x1: W - 96, top: 150, bottom: 930, src: 1002, srcW: W - 192, kick: 194, hl: 258, hlSize: 60 };
    return { land: false, m: 40, head: 274, rule: 296, x0: 80, x1: W - 80, top: 330, bottom: 1400, src: 1482, srcW: W - 160, kick: 370, hl: 440, hlSize: 58 };
  }

  // The plate frame: paper, a double rule, a running head and the source line.
  // 16:9: the source line sits at the foot. 9:16: under the running head, so the lowest 22% (where the
  // apps put captions and buttons) holds no text; only the day grid runs on into it.
  function frame({ no, kicker, right, source, rightSrc }) {
    const { W, H, L, pal } = S;
    S.bottom = L.land ? L.bottom : 1488; S.kick = L.kick; S.hl = L.hl;
    ctx.drawImage(paper(W, H, pal), 0, 0);
    const m = L.m;
    rules();
    if (REC) REC.push({ kind: "box", name: "plate", x0: m + 8, y0: m + 8, x1: W - m - 8, y1: H - m - 8 });
    if (!no) { pushIn(); return; }
    const y = L.head;
    if (L.land) {
      T(`Plate ${no}`, L.x0, y, { size: 30, color: pal.mark, caps: true, weight: 500, role: "head" });
      if (kicker) T(kicker, W / 2, y, { size: 30, color: pal.ink, caps: true, align: "center", weight: 500, role: "head" });
    } else {
      const w = T(`Plate ${no}`, L.x0, y, { size: 30, color: pal.mark, caps: true, weight: 500, role: "head" });
      if (kicker) T(kicker, L.x0 + w + 18, y, { size: 30, color: pal.ink, caps: true, weight: 500, role: "head" });
    }
    if (right) T(right, L.x1, y, { size: 30, color: pal.ink, align: "right", italic: true, role: "head", src: rightSrc });
    ctx.strokeStyle = pal.ink; ctx.lineWidth = 1; ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(L.x0, y + 20); ctx.lineTo(L.x1, y + 20); ctx.stroke(); ctx.globalAlpha = 1;
    if (source) {
      const lines = wrap(source.text, L.srcW, 30, { mono: true });
      if (L.land) {
        S.bottom = Math.min(L.bottom, L.src - (lines.length - 1) * 34 - 72);
        lines.forEach((l, i) => T(l, L.x0, L.src - (lines.length - 1 - i) * 34, { size: 30, color: pal.muted, mono: true, role: "source", src: source.src }));
      } else {
        lines.forEach((l, i) => T(l, L.x0, L.head + 66 + i * 34, { size: 30, color: pal.muted, mono: true, role: "source", src: source.src }));
        S.kick = L.head + 66 + (lines.length - 1) * 34 + 86; S.hl = S.kick + 72;
      }
    }
    pushIn();
  }
  // The double rule round the plate (it stays put through the transitions).
  function rules() {
    const { W, H, L, pal } = S, m = L.m;
    ctx.strokeStyle = pal.ink; ctx.globalAlpha = 0.9; ctx.lineWidth = 2.2; ctx.strokeRect(m, m, W - 2 * m, H - 2 * m);
    ctx.lineWidth = 0.9; ctx.strokeRect(m + 7, m + 7, W - 2 * m - 14, H - 2 * m - 14); ctx.globalAlpha = 1;
  }
  // From here on the plate body is drawn under a slow push-in (the paper, rules, running head and source stay put).
  function pushIn() { const { W, H } = S; ctx.setTransform(ZOOM, 0, 0, ZOOM, (W / 2) * (1 - ZOOM), (H / 2) * (1 - ZOOM)); }
  // Kicker (small italic) and headline (large); returns the y below the headline.
  function header(txt, fallbackKicker, fallback, src) {
    const { L, pal } = S;
    const k = txt?.kicker ?? fallbackKicker, hl = txt?.headline ?? fallback;
    const kSrc = txt?.kicker ? "your words" : src, hSrc = txt?.headline ? "your words" : src;
    if (k) T(k, L.x0, S.kick, { size: 36, color: pal.mark, italic: true, role: "kicker", src: kSrc });
    if (!hl) return S.kick + 30;
    if (L.land) {
      const z = fit(hl, L.x1 - L.x0, L.hlSize, 44, { weight: 500 });
      T(hl, L.x0, S.hl, { size: z, color: pal.ink, weight: 500, role: "headline", src: hSrc });
      return S.hl + 30;
    }
    const lines = wrap(hl, L.x1 - L.x0, L.hlSize, { weight: 500 }).slice(0, 3);
    lines.forEach((l, i) => T(l, L.x0, S.hl + i * 64, { size: L.hlSize, color: pal.ink, weight: 500, role: "headline", src: hSrc }));
    return S.hl + (lines.length - 1) * 64 + 30;
  }

  // ---------- data helpers ----------
  function model(h) {
    const first = h.span.first.value, last = h.span.last.value, d0 = dayNum(first), d1 = dayNum(last);
    const years = Object.keys(h.commits.byYear), months = Object.entries(h.commits.byMonth), total = h.commits.total.value;
    const byCommits = (t) => { let c = 0; const goal = clamp(t) * total; for (const [ym, n] of months) { if (c + n >= goal) { const k = n ? (goal - c) / n : 0; return Math.max(d0, Math.min(d1, dayNum(ym + "-01") + k * 30)); } c += n; } return d1; };
    // film time -> date: 60% by commits (busy years get more screen time), 40% by the calendar
    const dateAt = (t) => (t >= 1 ? last : t <= 0 ? first : fromDayNum(Math.round(0.6 * byCommits(t) + 0.4 * lerp(d0, d1, clamp(t)))));
    return { first, last, d0, d1, years, dateAt };
  }
  const PRI = { "first-commit": 0, "first-release": 1, "latest-release": 1, release: 2, "second-contributor": 3, "commit-count": 4 };
  function pick(ms, max) {
    const seen = new Set(), out = [];
    for (const m of [...ms].sort((a, b) => (PRI[a.kind] ?? 5) - (PRI[b.kind] ?? 5) || a.date.localeCompare(b.date))) { if (seen.has(m.date)) continue; seen.add(m.date); out.push(m); }
    return out.slice(0, max).sort((a, b) => a.date.localeCompare(b.date));
  }
  // Four levels from the quartiles of the non-zero values shown, so the scale is the repo's own.
  function levels(values) {
    const v = values.filter((x) => x > 0).sort((a, b) => a - b);
    if (!v.length) return { cut: [1, 1, 1], label: ["1+", "", "", ""], of: (x) => (x > 0 ? 1 : 0) };
    const q = (p) => v[Math.min(v.length - 1, Math.floor(p * v.length))];
    const c1 = Math.max(1, q(0.25)), c2 = Math.max(c1 + 1, q(0.5)), c3 = Math.max(c2 + 1, q(0.8));
    const lab = [`1${c1 > 1 ? "–" + c1 : ""}`, `${c1 + 1}${c2 > c1 + 1 ? "–" + c2 : ""}`, `${c2 + 1}${c3 > c2 + 1 ? "–" + c3 : ""}`, `${c3 + 1}+`];
    return { cut: [c1, c2, c3], label: lab, of: (x) => (x <= 0 ? 0 : x <= c1 ? 1 : x <= c2 ? 2 : x <= c3 ? 3 : 4) };
  }
  // A printed square: ink-pressed fill with a little grain and a soft edge; an empty day is a hairline.
  function cell(x, y, s, lvl, pal, seed, scale = 1) {
    if (scale <= 0) return;
    const r = rng(seed), k = s * scale, o = (s - k) / 2, rad = Math.max(1.5, s * 0.14);
    ctx.globalAlpha = ALPHA;
    ctx.beginPath(); ctx.roundRect(x + o + (r() - 0.5) * 0.5, y + o + (r() - 0.5) * 0.5, k, k, rad);
    if (lvl === 0) { ctx.fillStyle = pal.ramp[0]; ctx.fill(); ctx.strokeStyle = rgba(pal.ink, 0.12); ctx.lineWidth = 0.8; ctx.stroke(); ctx.globalAlpha = 1; return; }
    ctx.fillStyle = pal.ramp[lvl]; ctx.fill();
    const n = Math.round((k * k) / 30);
    for (let i = 0; i < n; i++) { ctx.fillStyle = r() < 0.6 ? rgba(pal.ink, 0.06 + r() * 0.06) : "rgba(255,255,255,0.18)"; ctx.fillRect(x + o + r() * (k - 1.5), y + o + r() * (k - 1.5), 1.3, 1.3); }
    ctx.strokeStyle = rgba(pal.ink, 0.1 + lvl * 0.04); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // The red-pencil ring: two passes, slightly uneven, drawn on as k goes 0 -> 1.
  function pencilRing(x, y, rx, ry, seed, k = 1) {
    if (k <= 0) return;
    const r = rng(seed); ctx.strokeStyle = S.pal.mark; ctx.lineCap = "round";
    for (let pass = 0; pass < 2; pass++) {
      ctx.lineWidth = 2.4 - pass * 0.7; ctx.globalAlpha = (0.92 - pass * 0.3) * ALPHA; ctx.beginPath();
      const a0 = -0.4 + r() * 0.3, n = Math.max(2, Math.round(46 * clamp(k)));
      for (let i = 0; i <= n; i++) { const a = a0 + (i / 40) * Math.PI * 2, w = 1 + (r() - 0.5) * 0.07; const px = x + Math.cos(a) * rx * w, py = y + Math.sin(a) * ry * w; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    art("ring", x - rx - 2, y - ry - 2, x + rx + 2, y + ry + 2);
  }
  function legend(x, y, lv, unit, src, s = 28) {
    const pal = S.pal; let cx = x + T(unit, x, y, { size: 30, color: pal.muted, italic: true, role: "legend" }) + 22;
    for (let i = 0; i < 5; i++) {
      cell(cx, y - s + 6, s, i, pal, 99 + i);
      if (i && lv.label[i - 1]) cx += s + 10 + T(lv.label[i - 1], cx + s + 10, y, { size: 30, color: pal.ink, role: "legend", src }) + 24; else cx += s + 14;
    }
    return cx;
  }
  function longestStreak(dates) {
    const s = [...dates].sort(); let best = { n: 0, end: null }, run = 0, prev = null;
    for (const d of s) { const n = dayNum(d); run = prev != null && n === prev + 1 ? run + 1 : 1; prev = n; if (run > best.n) best = { n: run, end: d }; }
    return best;
  }
  // Big numerals with captions, in a row (16:9) or a 2x2 block (9:16).
  function record(stats, y, x0, x1, size) {
    const { pal, L } = S;
    if (L.land) {
      const w = (x1 - x0) / stats.length;
      stats.forEach(([n, l, src, alpha = 1], i) => { const x = x0 + i * w; T(n, x, y, { size, color: pal.ink, weight: 500, role: "numeral", src, alpha }); T(l, x, y + 42, { size: fit(l, w - 24, 30, 30, { italic: true }), color: pal.muted, italic: true, role: "caption", src, alpha }); });
      return y + 50;
    }
    const w = (x1 - x0) / 2;
    stats.slice(0, 4).forEach(([n, l, src, alpha = 1], i) => {
      const x = x0 + (i % 2) * w, yy = y + Math.floor(i / 2) * (size + 70);
      T(n, x, yy, { size, color: pal.ink, weight: 500, role: "numeral", src, alpha });
      const lines = wrap(l, w - 30, 30, { italic: true }).slice(0, 2);
      lines.forEach((ln, j) => T(ln, x, yy + 38 + j * 34, { size: 30, color: pal.muted, italic: true, role: "caption", src, alpha }));
    });
    return y + 2 * (size + 70);
  }
  const tagFilt = (h) => [h.read.filters.since && ` from ${h.read.filters.since}`, h.read.filters.until && ` to ${h.read.filters.until}`].filter(Boolean).join("");
  const histOf = (sc) => S.hs[sc.history ?? "main"] ?? S.hs.main;
  const readSrc = (h) => `read ${h.read.at}`;
  const filt = (h) => [h.read.filters.author && `--author="${h.read.filters.author}"`, h.read.filters.path && `-- ${h.read.filters.path}`, h.read.filters.since && `--since=${h.read.filters.since}`, h.read.filters.until && `--until=${h.read.filters.until}`].filter(Boolean).join(" ");

  // A strip of squares shaded by commits: one a year, or one a month when the history is a single year.
  function strip(h, sy, k, labels) {
    const { W, L, pal } = S, ys = Object.keys(h.commits.byYear);
    const monthly = ys.length === 1;
    const keys = monthly ? Array.from({ length: 12 }, (_, i) => `${ys[0]}-${String(i + 1).padStart(2, "0")}`) : ys;
    const val = (k) => (monthly ? h.commits.byMonth[k] ?? 0 : h.commits.byYear[k]);
    // room for the end labels ("2009", "Dec") inside the safe area on both sides
    const s = Math.min(L.land ? 44 : 50, Math.floor(Math.min(L.land ? 1100 : 820, L.x1 - L.x0 - 2 * 96) / keys.length)), lv = levels(keys.map(val)), sx = W / 2 - (keys.length * s) / 2;
    // each square grows in turn; all are full size once k reaches 1
    keys.forEach((key, i) => cell(sx + i * s, sy, s - 6, lv.of(val(key)), pal, i + 3, k >= 1 ? 1 : ease(k * (1 + 0.05 * keys.length) - 0.05 * i)));
    if (labels) {
      T(monthly ? "Jan" : ys[0], sx - 16, sy + s * 0.62, { size: 30, color: pal.muted, align: "right", role: "label", src: monthly ? "calendar" : h.span.first.src });
      if (keys.length > 1) T(monthly ? "Dec" : ys.at(-1), sx + keys.length * s + 10, sy + s * 0.62, { size: 30, color: pal.muted, role: "label", src: monthly ? "calendar" : h.span.last.src });
      T(`one square a ${monthly ? "month" : "year"}, shaded by its commits`, W / 2, sy + s + 40, { size: 30, color: pal.muted, italic: true, align: "center", role: "caption" });
    }
    return s;
  }

  // =====================================================================================
  // TITLE: name, exact span, totals, a strip of one square a year shaded by its commits.
  // =====================================================================================
  function title(h, t, sc) {
    const { W, H, L, pal } = S, M = model(h);
    frame({});
    const k1 = ease(t * 2.2), k2 = ease(t * 2.2 - 0.6), k3 = ease(t * 2.2 - 1.1);
    const name = sc.name ?? h.repo.name, kicker = sc.kicker ?? "The history of";
    const cy = L.land ? H / 2 : 800;
    const nameSize = fit(name, W * (L.land ? 0.78 : 0.84), L.land ? 220 : 190, 72, { italic: true });
    T(kicker, W / 2, cy - nameSize * 0.62 - 40 + (1 - k1) * 12, { size: L.land ? 46 : 44, color: pal.mark, italic: true, align: "center", alpha: k1, role: "kicker", src: sc.kicker ? "your words" : "words" });
    T(name, W / 2, cy + (1 - k1) * 18, { size: nameSize, color: pal.ink, italic: true, align: "center", alpha: k1, role: "title", src: sc.name ? "your words" : "package name or folder" });
    ctx.globalAlpha = k2; ctx.strokeStyle = pal.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(W / 2 - 330 * k2, cy + 70); ctx.lineTo(W / 2 + 330 * k2, cy + 70); ctx.stroke(); ctx.globalAlpha = 1;
    const span = `${longDate(M.first)} – ${longDate(M.last)}`;
    T(span, W / 2, cy + 136, { size: fit(span, L.x1 - L.x0, 42, 30), color: pal.ink, align: "center", alpha: k2, role: "label", src: `${h.span.first.src}; ${h.span.last.src}` });
    const np = creditList(h).length;
    const who = h.read.filters.author ? `${fmt(h.commits.activeDays.value)} days` : `${fmt(np)} ${np === 1 ? "person" : "people"}`;
    const parts = [`${fmt(h.commits.total.value)} commits`, who, ...(h.releases.total.value ? [`${fmt(h.releases.total.value)} release${h.releases.total.value === 1 ? "" : "s"}`] : [])];
    const tsrc = `${h.commits.total.src}; git log authors, after your merges and exclusions; ${h.releases.total.src}`;
    if (L.land) T(parts.join(" · "), W / 2, cy + 196, { size: 36, color: pal.muted, align: "center", italic: true, alpha: k3, role: "label", src: tsrc });
    else parts.forEach((p, i) => T(p, W / 2, cy + 200 + i * 46, { size: 36, color: pal.muted, align: "center", italic: true, alpha: k3, role: "label", src: tsrc }));
    // the year strip
    const sy = L.land ? cy + 238 : cy + 200 + parts.length * 46 + 30;
    strip(h, sy, t >= 1 ? 1 : clamp(t * 2.2 - 1.1), k3 > 0.99);
  }

  // =====================================================================================
  // GRID, whole history: a square a week. 16:9 one row a year; 9:16 two rows a year (half-years).
  // =====================================================================================
  function weekKey(d) { return d.slice(0, 4) + ":" + colOf(d); }
  function gridWeeks(h, t, sc) {
    const { W, L, pal } = S, M = model(h), by = h.commits.byDay, cur = t >= 1 ? M.last : M.dateAt(easeOut(t) * 0.25 + t * 0.75), curN = dayNum(cur);
    const years = M.years, n = years.length;
    frame({ no: sc.no, kicker: "Commits, week by week", right: t >= 1 ? `${years[0]} – ${years.at(-1)}` : longDate(cur), rightSrc: "git log --format=%as", source: { text: `Source: git log${filt(h) ? " " + filt(h) : ""}, added up per week (weeks from Monday) · git tag · ${readSrc(h)}`, src: "git log" } });
    let y = header(sc, h.repo.name, `${fmt(h.commits.total.value)} commits, one square a week`, h.commits.total.src);
    const allWk = {}; for (const [d, v] of Object.entries(by)) { const k = weekKey(d); allWk[k] = (allWk[k] ?? 0) + v; }
    const lv = levels(Object.values(allWk));
    const wk = {}; for (const [d, v] of Object.entries(by)) { if (dayNum(d) > curN) continue; const k = weekKey(d); wk[k] = (wk[k] ?? 0) + v; }
    const half = !L.land, cols = half ? 27 : 54, rowsPerYear = half ? 2 : 1;
    const labelW = 96, totW = L.land ? 140 : 0;
    // 9:16: the legend sits above the grid, and the grid takes the height down to the text limit
    // 9:16: the legend and a line naming the ringed weeks sit above the grid (no labels inside it)
    let noteLines = [];
    if (!L.land) {
      legend(L.x0, y + 50, lv, "a week", "quartiles of the weekly counts shown", 26);
      const noteOf = (upTo) => {
        const wk2 = new Map();
        for (const m of pick(h.milestones.filter((m) => m.version || m.kind === "first-commit"), 6)) { if (dayNum(m.date) > upTo) continue; const k = weekKey(m.date); const e = wk2.get(k) ?? { names: [], date: m.date }; e.names.push(m.version ?? "the first commit"); wk2.set(k, e); }
        const n = [...wk2.values()].map((e) => `${e.names.join(" and ")} (${MON[+e.date.slice(5, 7) - 1]} ${e.date.slice(0, 4)})`).join(" · ");
        return n ? wrap(`Ringed: ${n}`, L.x1 - L.x0, 30, { italic: true }).slice(0, 2) : [];
      };
      noteLines = noteOf(Infinity);   // the room is set by the whole list, so the grid never moves
      noteOf(curN).forEach((l, k) => T(l, L.x0, y + 100 + k * 36, { size: 30, color: pal.mark, italic: true, role: "caption", src: "git tag dates" }));
    }
    let Y0 = y + (L.land ? 72 : 150 + noteLines.length * 36);
    const availH = (L.land ? S.bottom - 62 : S.bottom + 10) - Y0;
    const gap = half ? 0.55 : 0;
    let P = Math.floor(Math.min(L.land ? 34 : 40, (L.x1 - L.x0 - labelW - totW) / cols, availH / (n * (rowsPerYear + gap))));
    // 16:9 with few years: the grid, legend and record sit in the middle of the room, not at its top
    if (L.land) { const block = n * P + 58 + (S.bottom - (Y0 + n * P + 58) > 200 ? 200 : 0); Y0 += Math.max(0, Math.min(90, (S.bottom - Y0 - block) / 2)); }
    const gridW = cols * P, X0 = L.land ? L.x0 + labelW : Math.round((W - gridW) / 2 + labelW / 2);
    // month labels (every other month on 16:9; half-year labels in 9:16)
    if (L.land) MON.forEach((m, i) => { if (i % 2) return; const c = colOf(`2001-${String(i + 1).padStart(2, "0")}-01`); T(m, X0 + c * P, Y0 - 16, { size: 30, color: pal.muted, caps: true, role: "axis" }); });
    else T("Each year: January to June, then July to December", X0, Y0 - 30, { size: fit("Each year: January to June, then July to December", gridW + 40, 30, 30, { italic: true }), color: pal.muted, italic: true, role: "axis" });
    const rowY = (r, half2) => Y0 + r * P * (rowsPerYear + gap) + (half2 ? P : 0);
    years.forEach((yr, r) => {
      if (dayNum(`${yr}-01-01`) > curN) return;
      const yy = rowY(r, false);
      const ls = Math.min(30, Math.max(30, P + 2));
      if (P * rowsPerYear >= 26 || r % 2 === 0 || r === n - 1) T(yr, X0 - 18, yy + (half ? P * 1.1 : P * 0.8), { size: ls, color: pal.ink, align: "right", weight: 500, role: "axis", src: "git log (year)" });
      for (let c = 0; c < 54; c++) {
        const startN = dayNum(`${yr}-01-01`) - dow(`${yr}-01-01`) + c * 7;
        if (startN + 6 < M.d0 || startN > M.d1 || !fromDayNum(Math.max(startN, dayNum(`${yr}-01-01`))).startsWith(yr)) continue;
        if (startN > curN) continue;
        const v = wk[`${yr}:${c}`] ?? 0;
        const cx = X0 + (half ? c % 27 : c) * P, cyy = half && c >= 27 ? yy + P : yy;
        cell(cx, cyy, P - 3, lv.of(v), pal, startN + r, t >= 1 ? 1 : v ? clamp((curN - startN) / 40 + 0.45) : 1);
      }
      if (L.land) { const done = Object.entries(by).filter(([d]) => d.startsWith(yr) && dayNum(d) <= curN).reduce((a, [, v]) => a + v, 0); T(fmt(done), X0 + 54 * P + 16, yy + P * 0.8, { size: 30, color: pal.muted, role: "axis", src: `git log, commits in ${yr}` }); }
    });
    art("grid", X0, Y0, X0 + gridW, rowY(n - 1, half) + P, true);
    // releases and the first commit, ringed on their week; each label goes right of its ring, else left,
    // clear of every other label and ring (placed once, so labels never jump between frames)
    const rel = [];
    for (const m of pick(h.milestones.filter((m) => m.version || m.kind === "first-commit"), L.land ? 8 : 6)) {
      const r = years.indexOf(m.date.slice(0, 4)), c = colOf(m.date); if (r < 0) continue;
      const same = rel.find((x) => x.r === r && x.c === c);   // two milestones in one week share a ring: "first commit · 0.2.0"
      if (same) { same.text = `${same.text} · ${m.version ?? "first commit"}`; continue; }
      rel.push({ m, r, c, text: m.version ?? "first commit", cx: X0 + (half ? c % 27 : c) * P + (P - 3) / 2, cy: rowY(r, half && c >= 27) + (P - 3) / 2 });
    }
    const rings = rel.map((x) => ({ x0: x.cx - P * 0.8, y0: x.cy - P * 0.8, x1: x.cx + P * 0.8, y1: x.cy + P * 0.8 }));
    const hit = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    const placed = [];
    for (const [k, x] of rel.entries()) {
      x.lbl = null;
      // the full label, else only its version ("first commit · 0.2.0" -> "0.2.0") when the full one has no room
      for (const lbl of [...new Set([x.text, x.text.split(" · ").at(-1)])]) for (const right of [true, false]) {
        if (x.lbl) break;
        const lw = measure(lbl, 30, { weight: 600 });
        const lx = right ? x.cx + P * 0.85 + 6 : x.cx - P * 0.85 - 6 - lw, box = { x0: lx - 4, y0: x.cy - 22, x1: lx + lw + 4, y1: x.cy + 12 };
        if (box.x0 < X0 - 4 || box.x1 > L.x1 + 20) continue;   // never over the year labels
        if (placed.some((b) => hit(b, box)) || rings.some((b, q) => q !== k && hit(b, box))) continue;
        placed.push(box); x.lbl = { lx, box, text: lbl };
      }
    }
    for (const x of rel) {
      if (dayNum(x.m.date) > curN) continue;
      const ringK = t >= 1 ? 1 : clamp((curN - dayNum(x.m.date)) / 60);
      pencilRing(x.cx, x.cy, P * 0.72, P * 0.72, dayNum(x.m.date), ringK);
      if (ringK >= 1 && x.lbl && L.land) { const b = x.lbl.box; ctx.fillStyle = rgba(pal.ground, 0.94); ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); T(x.lbl.text, x.lbl.lx, x.cy + 9, { size: 30, color: pal.mark, weight: 600, role: "label", src: x.m.src }); }
    }
    let ly = rowY(n - 1, half) + P + (L.land ? 58 : 70);
    const lvSrc = "quartiles of the weekly counts shown";
    // record numerals when there is room
    // the record counts up with the grid; the busiest year and week appear once the grid is full
    const doneC = Object.values(wk).reduce((p, q) => p + q, 0), doneW = Object.values(wk).filter((v) => v > 0).length;
    const best = Object.entries(allWk).sort((a, b) => b[1] - a[1])[0], [by_, bc_] = best[0].split(":");
    const bestDate = fromDayNum(dayNum(`${by_}-01-01`) - dow(`${by_}-01-01`) + +bc_ * 7);
    const peak = h.commits.peakYear, late = t >= 1 ? 1 : ease((t - 0.85) / 0.15);
    const stats = [[fmt(t >= 1 ? h.commits.total.value : doneC), "commits", h.commits.total.src], [fmt(doneW), "weeks with a commit", "git log, weeks with at least one commit"], [fmt(peak.value), `in ${peak.year}, the busiest year`, peak.src, late], [fmt(best[1]), `in the week of ${shortDate(bestDate)}`, "git log, commits per week", late]];
    const room = S.bottom - ly;
    if (L.land) {
      legend(X0, ly, lv, "commits a week", lvSrc);
      if (room > 200) record(stats, ly + 120, X0, L.x1, 84);
    } else {
      if (room > 250) record(stats, ly + 60, L.x0, L.x1, 64);
    }
  }

  // =====================================================================================
  // GRID, day by day: one or two years. 16:9 a strip per year (53 weeks x 7 days);
  // 9:16 two half-year blocks per year. Busiest days ringed, releases flagged, a record row.
  // =====================================================================================
  function gridDays(h, t, sc) {
    const { W, L, pal } = S, M = model(h), by = h.commits.byDay;
    let years = (sc.years ?? M.years.slice(-2)).map(String).filter((y) => M.years.includes(y));
    if (!years.length) years = M.years.slice(-1);
    years = years.slice(-2);
    const w0 = Math.max(M.d0, dayNum(`${years[0]}-01-01`)), w1 = Math.min(M.d1, dayNum(`${years.at(-1)}-12-31`));
    const curN = t >= 1 ? w1 : Math.round(lerp(w0, w1, clamp(t))), cur = fromDayNum(curN);
    const span = years.length > 1 ? `${years[0]} – ${years.at(-1)}` : years[0];
    frame({ no: sc.no, kicker: "Commits, day by day", right: t >= 1 ? span : longDate(cur), rightSrc: "git log --format=%as", source: { text: `Source: git log${filt(h) ? " " + filt(h) : ""}, a square a day (weeks from Monday) · git tag · ${readSrc(h)}`, src: "git log" } });
    const inYears = (d) => years.includes(d.slice(0, 4));
    const allDays = Object.entries(by).filter(([d]) => inYears(d));
    const shown = allDays.filter(([d]) => dayNum(d) <= curN);
    const total = allDays.reduce((a, [, v]) => a + v, 0);
    const fallback = `${fmt(total)} commits on ${fmt(allDays.length)} days${years.length > 1 ? `, ${span}` : ` in ${span}`}`;
    const y = header(sc, h.read.filters.author ? `${h.read.filters.author} in ${h.repo.name}` : h.repo.name, fallback, "git log, commits and active days in the years shown");
    const vals = []; for (const yr of years) for (const d of daysOfYear(yr)) vals.push(by[d] ?? 0);
    const lv = levels(vals);
    const top = shown.slice().sort((a, b) => b[1] - a[1]).slice(0, 3).map(([d]) => d);
    const half = !L.land, nY = years.length;
    const gutter = L.land ? (nY > 1 ? 190 : 110) : 0;
    // the record (computed up front: 9:16 sets it above the grid)
    const shownDates = shown.map(([d]) => d), streak = longestStreak(shownDates);
    const busiest = shown.slice().sort((a, b) => b[1] - a[1])[0];
    const stats = [
      [fmt(shown.reduce((a, [, v]) => a + v, 0)), "commits", "git log, commits in the days shown"],
      [fmt(shownDates.length), "days with a commit", "git log, days with at least one commit"],
      [fmt(streak.n), streak.n ? `days in a row, to ${shortDate(streak.end)}` : "days in a row", "git log, longest run of days with a commit"],
      ...(busiest ? [[fmt(busiest[1]), `on the busiest day, ${shortDate(busiest[0])}`, "git log, commits on one day"]] : []),
    ];
    const relAll = pick(h.milestones.filter((m) => m.version && inYears(m.date) && dayNum(m.date) <= curN), 6);
    let P, Y0;
    if (L.land) { Y0 = y + 70; P = Math.floor(Math.min(34, (L.x1 - L.x0 - gutter) / 53)); }
    else {
      // 9:16: the legend, the releases and (one year) the record sit above the grid; the grid runs on
      // into the lowest part of the frame, which carries no text
      let yy = y + 50;
      legend(L.x0, yy, lv, "a day", "quartiles of the daily counts shown", 26);
      if (relAll.length) { const s2 = `Released: ${relAll.map((m) => `${m.version} on ${shortDate(m.date).slice(0, -5)}`).join(" · ")}`; const ls = wrap(s2, L.x1 - L.x0, 30, { italic: true }).slice(0, 2); ls.forEach((l, j2) => T(l, L.x0, yy + 50 + j2 * 36, { size: 30, color: pal.mark, italic: true, role: "caption", src: "git tag dates" })); yy += 50 + (ls.length - 1) * 36; }
      if (nY === 1) { record(stats, yy + 110, L.x0, L.x1, 76); yy += 110 + 76 + 70 + 72; }
      Y0 = yy + 84;
      P = Math.floor(Math.min(36, (L.x1 - L.x0) / 27, nY > 1 ? (S.H - 90 - Y0 - nY * 76) / (nY * 14.6) : (S.H - 90 - Y0 - 56) / 14));
    }
    const blockW = (half ? 27 : 53) * P, X0 = L.land ? L.x0 + gutter : Math.round((W - blockW) / 2);
    const hg = nY === 1 ? Math.max(1.6 * P, 56) : 0.6 * P;    // gap between the half-year blocks (9:16)
    const strip = L.land ? 7 * P + (nY > 1 ? 92 : 70) : 14 * P + hg + 76;
    const pos = (d, yi) => { const c = colOf(d); if (!half) return [X0 + c * P, Y0 + yi * strip + dow(d) * P]; const hh = c >= 27 ? 1 : 0; return [X0 + (c - 27 * hh) * P, Y0 + yi * strip + hh * (7 * P + hg) + dow(d) * P]; };
    years.forEach((yr, yi) => {
      const by0 = Y0 + yi * strip;
      // labels: months (first block only on 16:9), the year and its total
      if (L.land) {
        if (yi === 0) MON.forEach((m, i) => { const c = colOf(`${yr}-${String(i + 1).padStart(2, "0")}-01`); T(m, X0 + c * P, by0 - 14, { size: 30, color: pal.muted, caps: true, role: "axis" }); });
        if (nY > 1) { const done = shown.filter(([d]) => d.startsWith(yr)).reduce((a, [, v]) => a + v, 0); T(yr, L.x0, by0 + P * 2.4, { size: 40, color: pal.ink, weight: 600, role: "axis", src: "git log (year)" }); T(`${fmt(done)} commits`, L.x0, by0 + P * 2.4 + 40, { size: 30, color: pal.muted, italic: true, role: "caption", src: `git log, commits in ${yr}` }); }
        else ["Mon", "Wed", "Fri"].forEach((d, i) => T(d, X0 - 16, by0 + i * 2 * P + P * 0.75, { size: 30, color: pal.muted, align: "right", italic: true, role: "axis" }));
      } else {
        const done = shown.filter(([d]) => d.startsWith(yr)).reduce((a, [, v]) => a + v, 0);
        if (nY > 1) { const w = T(yr, X0, by0 - 18, { size: 34, color: pal.ink, weight: 600, role: "axis", src: "git log (year)" }); T(`${fmt(done)} commits`, X0 + w + 14, by0 - 18, { size: 30, color: pal.muted, italic: true, role: "caption", src: `git log, commits in ${yr}` }); }
        else { T("January – June", X0, by0 - 16, { size: 30, color: pal.muted, caps: true, role: "axis" }); T("July – December", X0, by0 + 7 * P + hg - 16, { size: 30, color: pal.muted, caps: true, role: "axis" }); }
      }
      for (const d of daysOfYear(yr)) {
        const dn = dayNum(d), [x, yy] = pos(d, yi);
        const inSpan = dn >= M.d0 && dn <= M.d1;
        if (dn > curN || !inSpan) { cell(x, yy, P - 3, 0, pal, dn); continue; }
        const v = by[d] ?? 0, pop = t >= 1 ? 1 : clamp((curN - dn) / 8 + 0.3);
        cell(x, yy, P - 3, lv.of(v), pal, dn, v ? Math.min(1.16, pop < 1 ? 0.45 + pop * 0.71 : 1) : 1);
      }
      art("grid", X0, by0, X0 + blockW, by0 + (half ? 14 * P + hg : 7 * P), true);
    });
    for (const d of top) { const [x, yy] = pos(d, years.indexOf(d.slice(0, 4))); pencilRing(x + (P - 3) / 2, yy + (P - 3) / 2, P * 0.86, P * 0.86, dayNum(d), t >= 1 ? 1 : clamp((curN - dayNum(d)) / 25)); }
    // releases in the years shown: a small flag under the day, the version beside it
    const placed = [];
    for (const m of relAll) {
      if (half) { const [x, yy] = pos(m.date, years.indexOf(m.date.slice(0, 4))); ctx.fillStyle = pal.mark; ctx.beginPath(); ctx.moveTo(x + (P - 3) / 2, yy - 2); ctx.lineTo(x + P - 2, yy + (P - 3) / 2); ctx.lineTo(x + (P - 3) / 2, yy + P - 1); ctx.lineTo(x - 1, yy + (P - 3) / 2); ctx.closePath(); ctx.fill(); continue; }
      const yi = years.indexOf(m.date.slice(0, 4)), [x, yy] = pos(m.date, yi), cx = x + (P - 3) / 2;
      const blockBottom = half ? Y0 + yi * strip + (colOf(m.date) >= 27 ? 14 * P + hg : 7 * P) : Y0 + yi * strip + 7 * P;
      const lw = measure(m.version, 30, { weight: 600 }), ly = blockBottom + 34;
      const lx = Math.min(cx - 6, X0 + blockW - lw), box = { x0: lx - 26, y0: ly - 22, x1: lx + lw + 4, y1: ly + 6 };
      if (placed.some((b) => b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) continue;
      placed.push(box);
      ctx.strokeStyle = pal.mark; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cx, yy + P / 2); ctx.lineTo(cx, ly - 22); ctx.stroke();
      ctx.fillStyle = pal.mark; ctx.beginPath(); ctx.arc(cx, yy + (P - 3) / 2, 3.4, 0, 7); ctx.fill();
      ctx.beginPath(); ctx.moveTo(lx - 20, ly - 9); ctx.lineTo(lx - 8, ly - 16); ctx.lineTo(lx - 8, ly - 2); ctx.fill();
      T(m.version, lx, ly, { size: 30, color: pal.mark, weight: 600, role: "label", src: m.src });
    }
    const below = Y0 + nY * strip - (nY > 1 ? 30 : 10);
    if (L.land) {
      const ry = Math.max(below + 120, 760);
      if (nY === 1) { record(stats, ry, X0, L.x1, 92); legend(X0, ry + 112, lv, "commits a day", "quartiles of the daily counts shown"); }
      else legend(L.x0, Math.min(S.bottom - 10, below + 62), lv, "commits a day", "quartiles of the daily counts shown");
    }
  }

  // =====================================================================================
  // STARS: cumulative stars as an ink line over an engraved hatch, round milestones ringed,
  // the steepest week and the user's moments annotated, the count set large.
  // stars.json: source "github" (weekly counts, exact) or "given" (points the user typed).
  // =====================================================================================
  function starsPlate(h, t, sc) {
    const { W, L, pal } = S, St = S.stars; if (!St) return;
    const given = St.source === "given";
    let pts = [];
    if (given) pts = St.points.map(([d, v]) => [dayNum(d), v]);
    else { let c = 0; pts.push([dayNum(St.weeks[0][0]), 0]); for (const [d, v] of St.weeks) { c += v; pts.push([dayNum(d) + 7, c]); } }
    const valAt = (dn) => { let v = 0; for (let i = 0; i < pts.length; i++) { if (pts[i][0] <= dn) v = pts[i][1]; else { const [pd, pv] = pts[i - 1] ?? pts[0]; return i ? pv + (pts[i][1] - pv) * ((dn - pd) / Math.max(1, pts[i][0] - pd)) : 0; } } return v; };
    const readN = dayNum(St.read);
    let a = pts[0][0], b = Math.max(pts.at(-1)[0], readN);
    if (sc.since) a = Math.max(a, dayNum(sc.since)); if (sc.until) b = Math.min(b, dayNum(sc.until) + 1);
    const ranged = !!(sc.since || sc.until);
    const final = ranged ? Math.round(valAt(Math.min(b, readN))) : St.total.value, startV = ranged ? Math.round(valAt(a)) : 0;
    const curD = t >= 1 ? b : lerp(a, b, ease(t));
    const srcLine = given ? { text: `Stars given by you (${St.points.length} points), drawn straight between them; not read from GitHub · ${St.read}`, src: "given by you" } : { text: `Source: GitHub API /repos/${St.repo}/stargazers/history, weekly, exact · read ${St.read}`, src: St.src };
    frame({ no: sc.no, kicker: "Stars over time", right: given ? "given by you" : t >= 1 ? `${fromDayNum(a).slice(0, 4)} – ${fromDayNum(b - 1).slice(0, 4)}` : longDate(fromDayNum(curD)), rightSrc: "GitHub weekly star counts", source: srcLine });
    // the stars gained in a range: the sum of GitHub's weekly counts for the weeks that start inside it (as the fact table counts them)
    const gained = !ranged ? final - startV : given ? final - startV : St.weeks.filter(([d]) => d >= fromDayNum(a) && d < fromDayNum(b)).reduce((p, [, v]) => p + v, 0);
    const fb = given ? "Stars, by your count" : ranged ? `+${fmt(gained)} stars, ${fromDayNum(a).slice(0, 4)}` : `Stars, ${fromDayNum(a).slice(0, 4)} to ${fromDayNum(b - 1).slice(0, 4)}`;
    const y = header(sc, given ? (sc.kicker ?? h.repo.name) : h.repo.name, fb, given ? "given by you" : "GitHub weekly star counts");
    // chart box
    let X0, X1, Y0, Y1, RX = null;
    if (L.land) { X0 = L.x0 + 104; X1 = 1400; Y0 = y + 70; Y1 = S.bottom - (given ? 40 : 96); RX = 1484; }
    else { X0 = L.x0 + 96; X1 = L.x1 - 8; Y0 = y + 260; Y1 = S.bottom - 52; }
    const lo = ranged ? startV : 0, span = Math.max(1, final - lo);
    const niceStep = (r) => { const p = Math.pow(10, Math.floor(Math.log10(r))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= r) return m * p; return 10 * p; };
    const step = niceStep(span / 4), ymin = Math.floor(lo / step) * step, ymax = ymin + Math.ceil((final * 1.02 - ymin) / step) * step;
    const X = (d) => X0 + ((d - a) / (b - a)) * (X1 - X0), Y = (v) => Y1 - ((v - ymin) / (ymax - ymin)) * (Y1 - Y0);
    for (let v = ymin; v <= ymax + 1e-6; v += step) {
      ctx.strokeStyle = rgba(pal.ink, v > ymin ? 0.16 : 0.8); ctx.lineWidth = v > ymin ? 1 : 1.6; ctx.setLineDash(v > ymin ? [2, 6] : []); ctx.beginPath(); ctx.moveTo(X0, Y(v)); ctx.lineTo(X1, Y(v)); ctx.stroke(); ctx.setLineDash([]);
      T(kfmt(v), X0 - 16, Y(v) + 9, { size: 30, color: pal.muted, align: "right", role: "axis", src: "axis scale" });
    }
    // time axis: years (or months inside one year)
    const yA = +fromDayNum(a).slice(0, 4), yB = +fromDayNum(b - 1).slice(0, 4);
    if (yB - yA >= 1) { const every = Math.ceil((yB - yA + 1) / (L.land ? 9 : 5)); for (let yy = yA + 1; yy <= yB; yy++) { const x = X(dayNum(`${yy}-01-01`)); ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, Y1); ctx.lineTo(x, Y1 + 12); ctx.stroke(); if ((yy - yA) % every === 0 && x > X0 + 30 && x < X1 - 30) T(String(yy), x, Y1 + 46, { size: 30, color: pal.ink, align: "center", weight: 500, role: "axis", src: "calendar" }); } }
    else for (let mo = 0; mo < 12; mo += L.land ? 2 : 3) { const x = X(dayNum(`${yA}-${String(mo + 1).padStart(2, "0")}-01`)); if (x < X0 || x > X1 - 20) continue; ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, Y1); ctx.lineTo(x, Y1 + 12); ctx.stroke(); T(MON[mo], x, Y1 + 46, { size: 30, color: pal.ink, align: "center", caps: true, role: "axis" }); }
    // the curve so far
    const vis = [[a, valAt(a)]]; for (const [d, v] of pts) if (d > a && d < curD) vis.push([d, v]); vis.push([curD, valAt(curD)]);
    ctx.save(); ctx.beginPath(); ctx.moveTo(X(vis[0][0]), Y1); for (const [d, v] of vis) ctx.lineTo(X(d), Y(v)); ctx.lineTo(X(vis.at(-1)[0]), Y1); ctx.closePath();
    ctx.fillStyle = rgba(pal.ramp[1], 0.55); ctx.fill(); ctx.clip();
    ctx.strokeStyle = rgba(pal.line, 0.4); ctx.lineWidth = 1;
    for (let x = X0 - (Y1 - Y0); x < X1; x += 8) { ctx.beginPath(); ctx.moveTo(x, Y1); ctx.lineTo(x + (Y1 - Y0), Y0); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = pal.line; ctx.lineWidth = 3.2; ctx.lineJoin = "round"; ctx.beginPath(); vis.forEach(([d, v], i) => (i ? ctx.lineTo(X(d), Y(v)) : ctx.moveTo(X(d), Y(v)))); ctx.stroke();
    art("chart", X0, Y0, X1, Y1, true);
    if (given) for (const [d, v] of pts) if (d <= curD && d >= a) { ctx.fillStyle = pal.ground; ctx.strokeStyle = pal.line; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(X(d), Y(v), 8, 0, 7); ctx.fill(); ctx.stroke(); }
    if (t < 1) { const [d, v] = vis.at(-1); ctx.fillStyle = pal.mark; ctx.beginPath(); ctx.arc(X(d), Y(v), 7, 0, 7); ctx.fill(); }
    const curV = vis.at(-1)[1];
    const occupied = [];
    const free = (bx) => !occupied.some((o) => o.x0 < bx.x1 && bx.x0 < o.x1 && o.y0 < bx.y1 && bx.y0 < o.y1);
    // round milestones crossed inside the range (given points only when typed exactly)
    const marks = [100, 250, 500, 1000, 2000, 2500, 5000, 10000, 15000, 20000, 25000, 30000, 40000, 50000, 75000, 100000, 150000, 200000].filter((m) => m > lo && m <= final);
    const crossed = [];
    for (const m of marks) { const i = pts.findIndex(([, v]) => v >= m); if (i <= 0) continue; const d1 = pts[i][0]; if (given && pts[i][1] !== m) continue; if (d1 < a || d1 > b) continue; crossed.push({ m, d: d1, x: X(d1), y: Y(m) }); }
    const keep = (sc.milestones ? crossed.filter((c) => sc.milestones.includes(c.m)) : crossed).slice(L.land ? -4 : -3);
    // headline releases under the axis (16:9)
    if (L.land && !given) { let lastX = -1e9; for (const m of pick(h.milestones.filter((m) => m.version), 8)) { const d = dayNum(m.date); if (d < a || d > Math.min(b, curD)) continue; const x = X(d); const w = measure(m.version, 30, { weight: 600 }); if (x - w / 2 < lastX + 24) continue; lastX = x + w / 2; ctx.fillStyle = pal.mark; ctx.beginPath(); ctx.moveTo(x, Y1 + 58); ctx.lineTo(x - 7, Y1 + 70); ctx.lineTo(x + 7, Y1 + 70); ctx.fill(); T(m.version, x, Y1 + 100, { size: 30, color: pal.ink, weight: 600, align: "center", role: "label", src: m.src }); } }
    // the count, large
    let ry;
    const countSrc = given ? "given by you" : ranged ? "sum of GitHub's weekly star counts in the range" : St.total.src;
    const big = ranged ? `+${fmt(Math.round(t >= 1 ? gained : Math.min(gained, curV - startV)))}` : fmt(Math.round(t >= 1 ? final : curV));
    const cap = t >= 1 ? (given ? "stars, as you gave it" : ranged ? `stars from ${shortDate(fromDayNum(a))} to ${shortDate(fromDayNum(Math.min(b - 1, readN)))}` : `stars on ${longDate(St.read)}`) : "stars so far";
    if (L.land) { T(big, RX, Y0 + 96, { size: fit(big, L.x1 - RX, 104, 60, { weight: 500 }), color: pal.ink, weight: 500, role: "numeral", src: countSrc }); const cl = wrap(cap, L.x1 - RX, 30, { italic: true }); cl.forEach((l, i) => T(l, RX, Y0 + 142 + i * 34, { size: 30, color: pal.muted, italic: true, role: "caption", src: countSrc })); ry = Y0 + 160 + cl.length * 32 + 40; }
    else { T(big, L.x0, y + 140, { size: 120, color: pal.ink, weight: 500, role: "numeral", src: countSrc }); T(cap, L.x0, y + 190, { size: 30, color: pal.muted, italic: true, role: "caption", src: countSrc }); }
    for (const c of keep) {
      if (c.d > curD) continue;
      pencilRing(c.x, c.y, 9, 9, c.m, 1);
      const lab = kfmt(c.m), lw = measure(lab, 30, { weight: 600 });
      const bx = { x0: c.x - 16 - lw, y0: c.y - 38, x1: c.x - 12, y1: c.y - 12 };
      if (free(bx) && bx.x0 > X0) { occupied.push(bx); ctx.fillStyle = rgba(pal.ground, 0.92); ctx.fillRect(bx.x0 - 4, bx.y0 - 2, bx.x1 - bx.x0 + 6, bx.y1 - bx.y0 + 6); T(lab, c.x - 14, c.y - 16, { size: 30, color: pal.mark, weight: 600, align: "right", role: "label", src: "running sum of GitHub's weekly star counts" }); }
      if (L.land && ry < Y1 + 20) { T(`${fmt(c.m)} stars`, RX, ry, { size: 32, color: pal.ink, weight: 600, role: "label", src: given ? "given by you" : "running sum of GitHub's weekly star counts" }); T(given ? `${shortDate(fromDayNum(c.d))}, given by you` : `week of ${shortDate(fromDayNum(c.d - 7))}`, RX, ry + 34, { size: 30, color: pal.muted, italic: true, role: "caption", src: given ? "given by you" : "GitHub weekly star counts" }); ry += 84; }
    }
    if (given && L.land && t >= 1) for (const [d, v] of St.points.slice(-5)) { if (ry > Y1 + 20) break; T(fmt(v), RX, ry, { size: 32, color: pal.ink, weight: 600, role: "label", src: "given by you" }); T(shortDate(d), RX, ry + 34, { size: 30, color: pal.muted, italic: true, role: "caption", src: "given by you" }); ry += 84; }
    // annotations: the steepest week (computed) and the user's moments; placed left of and above the point
    const notes = [];
    if (!given && t >= 0.85) {
      const wk = St.weeks.filter(([d]) => dayNum(d) >= a - 7 && dayNum(d) < b);
      const first = St.weeks.find((w) => w[1] > 0), idx = St.weeks.indexOf(first);
      const med = St.weeks.slice(idx + 1, idx + 11).map((w) => w[1]).sort((p, q) => p - q)[5] ?? 0;
      const odd = first && first[1] > 20 * Math.max(1, med) && !ranged;
      const best = wk.filter((w) => !(odd && w === first)).reduce((p, w) => (w[1] > p[1] ? w : p), [null, -1]);
      if (best[0] && (sc.steepest ?? true)) notes.push({ d: dayNum(best[0]) + 7, text: `+${fmt(best[1])} stars in the week of ${shortDate(best[0])}`, src: "GitHub weekly star counts (largest week)" });
      if (odd && L.land) { const tx = `${fmt(first[1])} stars are dated to the first week, ${shortDate(first[0])}, in the weekly counts`; const w = T(tx, X0 + 14, Y0 + 30, { size: 30, color: pal.muted, italic: true, role: "caption", src: "GitHub weekly star counts (first week)" }); occupied.push({ x0: X0 + 10, y0: Y0 + 4, x1: X0 + 18 + w, y1: Y0 + 40 }); }
    }
    for (const mo of S.spec.moments ?? []) { const d = dayNum(mo.date); if (d >= a && d <= b) notes.push({ d, text: mo.text, src: "given by you (moment)", moment: true }); }
    if (t >= 0.85) {
      const k = ease((t - 0.85) / 0.15);
      notes.sort((p, q) => p.d - q.d).slice(0, L.land ? 3 : 2).forEach((nt, i) => {
        const px = X(nt.d), py = Y(valAt(nt.d));
        const size = 30, maxW = L.land ? 520 : 600;
        const lines = wrap(nt.text, maxW, size, { italic: true }).slice(0, 2), lw = Math.max(...lines.map((l) => measure(l, size, { italic: true })));
        let ty = py - 70 - i * 6, alignRight = px - 20 - lw > X0 + 10;
        let tx = alignRight ? px - 20 : Math.min(px + 20, X1 - lw);
        let bx = { x0: alignRight ? tx - lw : tx, y0: ty - 24 - (lines.length - 1) * 34, x1: alignRight ? tx : tx + lw, y1: ty + 8 };
        for (let tries = 0; tries < 8 && !free(bx); tries++) { ty -= 40; bx.y0 -= 40; bx.y1 -= 40; }
        if (bx.y0 < Y0 - 30 || !free(bx)) return;
        occupied.push(bx);
        ctx.globalAlpha = k; ctx.strokeStyle = pal.mark; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(px, py - 10); ctx.lineTo(px, ty + 14); ctx.lineTo(alignRight ? px - 12 : px + 12, ty + 14); ctx.stroke();
        ctx.fillStyle = pal.mark; ctx.beginPath(); ctx.arc(px, py, 5, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
        ctx.globalAlpha = k; ctx.fillStyle = rgba(pal.ground, 0.92); ctx.fillRect(bx.x0 - 6, bx.y0 - 4, bx.x1 - bx.x0 + 12, bx.y1 - bx.y0 + 6); ctx.globalAlpha = 1;
        lines.forEach((l, j) => T(l, tx, ty - (lines.length - 1 - j) * 34, { size, color: pal.mark, italic: true, align: alignRight ? "right" : "left", alpha: k, role: "note", src: nt.src }));
      });
    }
  }

  // =====================================================================================
  // RELEASES. Lanes: one per major version (or minor, with one major line); a dot per tag at its
  // real date, a new line red, pre-releases hollow. Few releases in a short span: a flag timeline.
  // =====================================================================================
  function releasesPlate(h, t, sc) {
    const { W, L, pal } = S, M = model(h), list = h.releases.list.map((r) => ({ ...r }));
    if (!list.length) return;
    const stable = list.filter((r) => !r.pre);
    const d0 = Math.min(dayNum(list[0].date), M.d0), d1 = Math.max(dayNum(list.at(-1).date), M.d1);
    const shortSpan = d1 - d0 <= 400 && stable.length <= 8;
    const cur = t >= 1 ? d1 : lerp(d0, d1, ease(t));
    frame({ no: sc.no, kicker: "Every release", right: shortSpan ? fromDayNum(d0).slice(0, 4) : `${fromDayNum(d0).slice(0, 4)} – ${fromDayNum(d1).slice(0, 4)}`, rightSrc: "git tag dates", source: { text: `Source: git tags (semver, dated by their commit)${tagFilt(h)} · ${readSrc(h)}`, src: "git tag" } });
    const y = header(sc, h.repo.name, shortSpan ? `${fmt(stable.length)} release${stable.length === 1 ? "" : "s"} in ${fromDayNum(d0).slice(0, 4)}` : `${fmt(stable.length)} releases since ${list[0].date.slice(0, 4)}`, h.releases.total.src);
    if (shortSpan) return flagTimeline(h, t, sc, list, d0, d1, cur, y);
    const majors = new Set(stable.filter((r) => r.major >= 1).map((r) => r.major));
    const byMajor = majors.size >= 2, laneOf = (r) => (byMajor ? `${r.major}.x` : `${r.major}.${r.minor}`);
    let lanes = [...new Set(list.map(laneOf))];
    const order = (p, q) => { const [A, B] = [p, q].map((s) => s.split(".").map((x) => (x === "x" ? 0 : +x))); return A[0] - B[0] || A[1] - B[1]; };
    lanes.sort(order);
    const maxL = L.land ? 8 : 7;
    if (lanes.length > maxL) { const early = lanes.slice(0, -(maxL - 1)); const name = `${early[0]} – ${early.at(-1)}`; list.forEach((r) => { if (early.includes(laneOf(r))) r._lane = name; }); lanes = [name, ...lanes.slice(-(maxL - 1))]; }
    const Ln = (r) => r._lane ?? laneOf(r);
    let X0, X1, Y0, Y1, LH;
    if (L.land) { X0 = L.x0 + 340; X1 = L.x1 - 30; Y0 = y + 60; Y1 = S.bottom - 92; LH = Math.min(120, (Y1 - Y0) / lanes.length); Y0 += Math.max(0, (Y1 - Y0 - LH * lanes.length) / 2); }
    else { X0 = L.x0 + 10; X1 = L.x1 - 10; Y0 = y + 70; Y1 = S.bottom - 96; LH = Math.min(190, (Y1 - Y0) / lanes.length); Y0 += Math.max(0, (Y1 - Y0 - LH * lanes.length) / 2); }
    const X = (d) => X0 + ((d - d0) / Math.max(1, d1 - d0)) * (X1 - X0);
    const yEnd = Y0 + lanes.length * LH;
    const yA = +fromDayNum(d0).slice(0, 4), yB = +fromDayNum(d1).slice(0, 4), every = Math.ceil((yB - yA) / (L.land ? 9 : 5));
    for (let yy = yA + 1; yy <= yB; yy++) { const x = X(dayNum(`${yy}-01-01`)); ctx.strokeStyle = rgba(pal.ink, 0.14); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, Y0 - 10); ctx.lineTo(x, yEnd); ctx.stroke(); if ((yy - yA) % every === 0 && x < X1 - 30) T(String(yy), x, yEnd + 40, { size: 30, color: pal.muted, align: "center", role: "axis", src: "calendar" }); }
    lanes.forEach((ln, i) => {
      const yy = Y0 + i * LH + LH * (L.land ? 0.55 : 0.68), rs = list.filter((r) => Ln(r) === ln), st = rs.filter((r) => !r.pre);
      const cnt = st.length ? `${fmt(st.length)} release${st.length === 1 ? "" : "s"}` : `${fmt(rs.length)} pre-release${rs.length === 1 ? "" : "s"}`;
      if (L.land) {
        // the count right against the lane, the lane's name to its left in whatever room is left
        const cw = T(cnt, X0 - 24, yy + 10, { size: 30, color: pal.muted, italic: true, align: "right", role: "caption", src: "git tag, releases in this line" });
        const nx = X0 - 24 - cw - 18, room = nx - L.x0;
        T(ln, nx, yy + 13, { size: fit(ln, room, Math.min(56, Math.round(LH * 0.5)), 30, { weight: 500 }), color: pal.ink, weight: 500, align: "right", role: "label", src: "git tag (version line)" });
      }
      const a = dayNum(rs[0].date), b = dayNum(rs.at(-1).date); if (a > cur) return;
      ctx.strokeStyle = pal.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X(a), yy); ctx.lineTo(X(Math.min(b, cur)), yy); ctx.stroke();
      for (const r of rs) {
        const d = dayNum(r.date); if (d > cur) continue; const x = X(d);
        const head = (r.minor === 0 && r.patch === 0) || (!byMajor && r.patch === 0);
        ctx.beginPath(); ctx.arc(x, yy, r.pre ? 5 : head ? 10 : r.patch === 0 ? 6.5 : 4.5, 0, 7);
        if (r.pre) { ctx.fillStyle = pal.ground; ctx.fill(); ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.4; ctx.stroke(); } else { ctx.fillStyle = head ? pal.mark : pal.ink; ctx.fill(); }
      }
      art("lane", X(a) - 10, yy - 10, X(b) + 10, yy + 10, true);
      const fs0 = st[0] ?? rs[0], fs = { ...fs0, version: fs0.pre ? `${fs0.version}-${fs0.pre}` : fs0.version };
      if (dayNum(fs.date) <= cur) {
        const x = X(dayNum(fs.date)), vw = measure(fs.version, 30, { weight: 600 }), dw = measure(shortDate(fs.date), 30, { italic: true });
        if (L.land) {
          // on the lane, left of its first dot (the lane is empty there); above the line only when there is no room
          const xa = X(a), onLane = xa - 18 - dw - 12 - vw > X0 + 10, vx = onLane ? xa - 18 - dw - 12 - vw : x + 14 + vw + 12 + dw > X1 ? x - 14 - dw - 12 - vw : x + 14, by = onLane ? yy + 10 : yy - 18;
          T(fs.version, vx, by, { size: 30, color: pal.ink, weight: 600, role: "label", src: fs.src }); T(shortDate(fs.date), vx + vw + 12, by, { size: 30, color: pal.muted, italic: true, role: "caption", src: fs.src });
        }
        else { const lw = T(ln, X0, yy - 24, { size: Math.min(46, Math.max(34, Math.round(LH * 0.3))), color: pal.ink, weight: 600, role: "label", src: "git tag (version line)" }); const s2 = `${cnt} · first ${fs.version}, ${shortDate(fs.date)}`; T(s2, X0 + lw + 16, yy - 22, { size: fit(s2, X1 - X0 - lw - 16, 30, 30, { italic: true }), color: pal.muted, italic: true, role: "caption", src: fs.src }); }
      }
    });
    // key
    const ky = L.land ? yEnd + 92 : yEnd + 96; let kx = L.land ? X0 : L.x0;
    if (ky <= S.bottom + 4) for (const [kind, lab] of [["head", "a new line"], ["minor", "minor"], ["patch", "patch"], ["pre", "pre-release"]]) {
      if (kind === "pre" && !list.some((r) => r.pre)) continue;
      ctx.beginPath(); ctx.arc(kx + 9, ky - 9, kind === "head" ? 10 : kind === "minor" ? 6.5 : kind === "patch" ? 4.5 : 5, 0, 7);
      if (kind === "pre") { ctx.strokeStyle = pal.ink; ctx.lineWidth = 1.4; ctx.stroke(); } else { ctx.fillStyle = kind === "head" ? pal.mark : pal.ink; ctx.fill(); }
      kx += 28 + T(lab, kx + 26, ky, { size: 30, color: pal.muted, italic: true, role: "legend" }) + 30;
    }
  }
  // A short span (a year): each release a flag on a month axis, its version large.
  // probe-only records the skill's own checks read (lint ignores kinds it does not know)
  const meta = (name, data) => { if (REC) REC.push({ kind: "meta", name, ...data }); };
  // the frame-space box of a label block, for the crowding check
  const flagBox = (x0, y0, x1, y1) => { if (REC && ALPHA > 0.99) REC.push({ kind: "meta", name: "flag", ...box(x0, y0, x1, y1) }); };

  // 9:16, one year: months run down the plate, each release a flag to the right of the line. Labels sit
  // at their date and are spread apart (never overlapping, a clear gap between them) with an elbow leader.
  function flagTimelineTall(h, t, sc, list, cur, y) {
    const { L, pal } = S, yr = (list.find((r) => !r.pre)?.date ?? list[0].date).slice(0, 4);
    const a = dayNum(`${yr}-01-01`), b = dayNum(`${yr}-12-31`) + 1;
    const AX = L.x0 + 130, YT = y + 70, YB = S.bottom - 10, LX = AX + 120;
    const Y = (d) => YT + ((d - a) / (b - a)) * (YB - YT);
    meta("content", { x0: L.x0, y0: YT, x1: L.x1, y1: YB });
    ctx.strokeStyle = pal.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(AX, YT); ctx.lineTo(AX, YB); ctx.stroke();
    MON.forEach((m, i) => {
      const y0 = Y(dayNum(`${yr}-${String(i + 1).padStart(2, "0")}-01`)), y1 = Y(i < 11 ? dayNum(`${yr}-${String(i + 2).padStart(2, "0")}-01`) : b);
      ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(AX - 12, y0); ctx.lineTo(AX, y0); ctx.stroke();
      // a ledger rule across the page at each month
      ctx.strokeStyle = rgba(pal.ink, 0.1); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(AX + 2, y0); ctx.lineTo(L.x1, y0); ctx.stroke(); ctx.strokeStyle = pal.ink;
      T(m, AX - 24, (y0 + y1) / 2 + 10, { size: 30, color: pal.muted, caps: true, align: "right", role: "axis" });
    });
    art("axis", AX - 14, YT, AX + 2, YB, true);
    // the largest numerals that let every release keep its own flag; below that, close releases share one
    const nRel = list.filter((q) => !q.pre).length, gapMin = 16;
    const vs = [80, 72, 64].find((v) => nRel * (v + 58 + gapMin) <= YB - YT) ?? 64, H = vs + 58;
    // releases a few days apart share a flag only when the plate cannot hold them all
    const group = (days) => {
      const g = [];
      for (const r of list.filter((q) => !q.pre)) {
        const last = g.at(-1);
        if (last && dayNum(r.date) - dayNum(last.last.date) <= days) { last.last = r; last.version = `${last.first.version} – ${r.version}`; last.label = last.first.date.slice(0, 7) === r.date.slice(0, 7) ? `${+last.first.date.slice(8, 10)} – ${shortDate(r.date)}` : `${shortDate(last.first.date).slice(0, -5)} – ${shortDate(r.date)}`; last.all.push(r); }
        else g.push({ first: r, last: r, version: r.version, label: shortDate(r.date), src: r.src, all: [r] });
      }
      return g;
    };
    let st = group(0);
    for (const days of [0, 3, 7, 14, 31, 62, 400]) { st = group(days); if (st.length * (H + gapMin) <= YB - YT) break; }
    // spread: each label as near its date as it can be, top to bottom, then pushed back up from the foot
    const ys = st.map((g) => Y(dayNum(g.first.date)) + 6);
    for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + H + gapMin);
    const lo = YB - (vs * 0.2) - 44;
    if (ys.length && ys.at(-1) > lo) { ys[ys.length - 1] = lo; for (let i = ys.length - 2; i >= 0; i--) ys[i] = Math.min(ys[i], ys[i + 1] - H - gapMin); }
    for (let i = 0; i < ys.length; i++) ys[i] = Math.max(ys[i], YT + vs * 0.8);
    meta("flags", { placed: st.length, total: st.length });
    st.forEach((g, i) => {
      const d = dayNum(g.first.date); if (d > cur) return;
      const k = t >= 1 ? 1 : clamp((cur - d) / 20), dy = Y(d), ly = ys[i] - 2 - vs * 0.35;
      ctx.globalAlpha = k; ctx.strokeStyle = pal.mark; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.moveTo(AX, dy); ctx.lineTo(AX + 40, dy); ctx.lineTo(LX - 30, ly); ctx.lineTo(LX - 12, ly); ctx.stroke();
      ctx.fillStyle = pal.mark; for (const r of g.all) { ctx.beginPath(); ctx.arc(AX, Y(dayNum(r.date)), r === g.first ? 9 : 6, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      const wv = T(g.version, LX, ys[i], { size: fit(g.version, L.x1 - LX, vs, 40, { weight: 500 }), color: pal.ink, weight: 500, alpha: k, role: "numeral", src: g.src });
      const wl = T(g.label, LX, ys[i] + 46, { size: 32, color: pal.muted, italic: true, alpha: k, role: "caption", src: g.src });
      // how long after the one before it (from the two tag dates), set flush right on the ledger
      const prev = i ? st[i - 1].last : null, gap = prev ? dayNum(g.first.date) - dayNum(prev.date) : null;
      const note = prev ? `${fmt(gap)} day${gap === 1 ? "" : "s"} after ${prev.version}` : "the year's first";
      const wn = T(note, L.x1, ys[i] + 46, { size: 30, color: pal.muted, italic: true, align: "right", alpha: k, role: "caption", src: "git tag dates (days between them)" });
      if (k > 0.99) flagBox(LX, ys[i] - vs * 0.75, Math.max(LX + Math.max(wv, wl), L.x1 - (LX + wl + 24 < L.x1 - wn ? 0 : wn)), ys[i] + 52);
    });
  }
  function flagTimeline(h, t, sc, list, d0, d1, cur, y) {
    if (!S.L.land) return flagTimelineTall(h, t, sc, list, cur, y);
    const { L, pal } = S, yr = fromDayNum(d0).slice(0, 4);
    const a = dayNum(`${yr}-01-01`), b = dayNum(`${yr}-12-31`);
    const X0 = L.x0 + 20, X1 = L.x1 - 20, AY = S.bottom - 60;
    const X = (d) => X0 + ((d - a) / (b - a)) * (X1 - X0);
    ctx.strokeStyle = pal.ink; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(X0, AY); ctx.lineTo(X1, AY); ctx.stroke();
    MON.forEach((m, i) => { const x = X(dayNum(`${yr}-${String(i + 1).padStart(2, "0")}-01`)); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(x, AY); ctx.lineTo(x, AY + 12); ctx.stroke(); if (L.land || i % 2 === 0) T(m, x + 4, AY + 46, { size: 30, color: pal.muted, caps: true, role: "axis" }); });
    art("axis", X0, AY - 2, X1, AY + 12, true);
    // releases close together (10.4.0, 10.4.1, 10.4.2) share one flag: "10.4.0 – 10.4.2"; the gap that
    // groups them widens until every flag finds a place
    const group = (gap) => {
      const g = [];
      for (const r of list.filter((q) => !q.pre)) {
        const last = g.at(-1);
        if (last && X(dayNum(r.date)) - X(dayNum(last.last.date)) < gap) { last.last = r; last.n++; last.version = `${last.first.version} – ${r.version}`; last.label = last.first.date.slice(0, 7) === r.date.slice(0, 7) ? `${+last.first.date.slice(8, 10)} – ${shortDate(r.date)}` : `${shortDate(last.first.date).slice(0, -5)} – ${shortDate(r.date)}`; }
        else g.push({ first: r, last: r, n: 1, version: r.version, date: r.date, label: shortDate(r.date), src: r.src });
      }
      return g.slice(-8);
    };
    let st = group(46);
    const vs = L.land ? (st.length > 4 ? 56 : st.length > 2 ? 64 : 80) : 64, top = y + 40, rowH = vs + 64;   // 18 px clear between stacked labels
    const levels = Math.max(1, Math.floor((AY - 40 - top) / rowH));
    // try left to right, then right to left; keep the order that places more flags
    const place = (order) => {
      const spots = new Array(st.length).fill(null), placed = [], stems = [];
      for (const idx of order) {
        const r = st[idx], x = X(dayNum(r.date)), w = Math.max(measure(r.version, vs, { weight: 500 }), measure(r.label, 30, { italic: true })) + 24;
        let best = null;
        // from the top level down: tall stems, so the flags use the plate's height
        for (let lvl = 0; lvl < levels && !best; lvl++) for (const right of [true, false]) {
          if (right ? x + w > X1 + 20 : x - w < X0 - 20) continue;
          const fy = top + lvl * rowH + vs, q = { x0: right ? x + 8 : x - w, y0: fy - vs, x1: right ? x + w : x - 8, y1: fy + 46 };
          const hit = placed.some((p) => p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1)
            || stems.some((sx) => sx.x > q.x0 - 4 && sx.x < q.x1 + 4 && sx.top < q.y1)          // another flag's stem through this label
            || placed.some((p) => x > p.x0 + 4 && x < p.x1 + 4 && p.y0 > fy - vs - 4);          // this stem through a lower label
          if (!hit) { best = { fy, right, q }; break; }
        }
        if (best) { placed.push(best.q); stems.push({ x, top: best.fy - vs }); spots[idx] = best; }
      }
      return spots;
    };
    let spots = null;
    for (const gap of [46, 100, 160, 240, 400]) {
      st = group(gap);
      const idx = st.map((_, k) => k), a1 = place(idx), a2 = place([...idx].reverse());
      spots = a2.filter(Boolean).length > a1.filter(Boolean).length ? a2 : a1;
      if (spots.every(Boolean)) break;
    }
    meta("flags", { placed: spots.filter(Boolean).length, total: st.length });
    meta("content", { x0: L.x0, y0: top, x1: L.x1, y1: AY + 46 });
    st.forEach((r, i) => {
      const d = dayNum(r.date); if (d > cur || !spots[i]) return;
      const x = X(d), k = t >= 1 ? 1 : clamp((cur - d) / 20), { fy, right } = spots[i];
      if (k > 0.99) flagBox(spots[i].q.x0, spots[i].q.y0, spots[i].q.x1, spots[i].q.y1);
      ctx.globalAlpha = k; ctx.strokeStyle = pal.mark; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, AY); ctx.lineTo(x, fy - vs + 6); ctx.stroke();
      ctx.fillStyle = pal.mark; ctx.beginPath(); ctx.arc(x, AY, 8, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      const tx = right ? x + 16 : x - 16, al = right ? "left" : "right";
      T(r.version, tx, fy, { size: vs, color: pal.ink, weight: 500, align: al, alpha: k, role: "numeral", src: r.src });
      T(r.label, tx, fy + 38, { size: 30, color: pal.muted, italic: true, align: al, alpha: k, role: "caption", src: r.src });
      if (r.n > 1 && k > 0) { ctx.globalAlpha = k; ctx.fillStyle = pal.mark; for (const q of list.filter((q) => !q.pre && q.date > r.first.date && q.date <= r.last.date)) { ctx.beginPath(); ctx.arc(X(dayNum(q.date)), AY, 5, 0, 7); ctx.fill(); } ctx.globalAlpha = 1; }
    });
  }

  // =====================================================================================
  // CREDITS: real contributors in first-commit order, grouped by the year they arrived, rolling up.
  // Aliases merge names the user confirmed; excluded names are left out; bots are counted apart.
  // =====================================================================================
  // an author name that is an email address is shown by its local part: the film never shows an address
  const shown = (n) => (/@/.test(n) ? n.split("@")[0] : n);
  function creditList(h) {
    const sp = S.spec, excl = new Set((sp.exclude ?? []).map((s) => s.toLowerCase()));
    const alias = sp.aliases ?? {};
    const merged = new Map();
    for (const p of h.people.list) {
      if (excl.has(p.name.toLowerCase())) continue;
      const to = shown(alias[p.name] ?? p.name);
      if (excl.has(to.toLowerCase())) continue;
      const m = merged.get(to);
      if (m) { m.commits += p.commits; if (p.first < m.first) m.first = p.first; } else merged.set(to, { name: to, first: p.first, commits: p.commits });
    }
    const list = [...merged.values()];
    if ((sp.credits?.order ?? "first-commit") === "most-commits") list.sort((p, q) => q.commits - p.commits || p.first.localeCompare(q.first));
    else list.sort((p, q) => p.first.localeCompare(q.first) || q.commits - p.commits);
    return list;
  }
  function credits(h, t, sc, secs) {
    const { W, L, pal } = S, sp = S.spec, M = model(h);
    const list = creditList(h), byYear = (sp.credits?.order ?? "first-commit") === "first-commit";
    const nEx = (sp.exclude ?? []).length, nAl = Object.keys(sp.aliases ?? {}).length;
    frame({ no: sc.no, kicker: "With thanks", right: `${fmt(list.length)} ${list.length === 1 ? "person" : "people"}`, rightSrc: "git log authors after your merges and exclusions", source: { text: `Source: git log authors${filt(h) ? " " + filt(h) : ""}, ${byYear ? "by first commit" : "most commits first"}${h.commits.bots.value ? ` · bots and coding agents left out (${fmt(h.commits.bots.value)} commits)` : ""}${nEx ? ` · ${nEx} left out at your request` : ""}${nAl ? ` · ${nAl} name${nAl > 1 ? "s" : ""} merged at your request` : ""}`, src: "git log" } });
    const cx = W / 2;
    T(sc.kicker ?? h.repo.name, cx, L.land ? 196 : S.kick, { size: 38, color: pal.mark, italic: true, align: "center", role: "kicker", src: sc.kicker ? "your words" : "package name" });
    const hl = sc.headline ?? `Written by ${fmt(list.length)} ${list.length === 1 ? "person" : "people"}`;
    const hz = fit(hl, L.x1 - L.x0, L.land ? 72 : 66, 44, { weight: 500 });
    T(hl, cx, L.land ? 276 : S.kick + 90, { size: hz, color: pal.ink, align: "center", weight: 500, role: "headline", src: sc.headline ? "your words" : "git log authors" });
    const oy = L.land ? 312 : S.kick + 132;
    ctx.strokeStyle = pal.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(cx - 170, oy); ctx.lineTo(cx - 14, oy); ctx.moveTo(cx + 14, oy); ctx.lineTo(cx + 170, oy); ctx.stroke();
    ctx.save(); ctx.translate(cx, oy); ctx.rotate(Math.PI / 4); ctx.fillStyle = pal.mark; ctx.fillRect(-5, -5, 10, 10); ctx.restore();
    // the roll: rows of names; a year heading spans a row
    const fits3 = () => list.every((p) => measure(p.name, 30) <= (L.x1 - L.x0 - 40) / 3 - 24);
    const cols = L.land ? (list.length > 120 ? 4 : 3) : list.length > 40 && fits3() ? 3 : 2;
    const size = L.land ? (cols === 4 ? 36 : 42) : cols === 3 ? 34 : 40, rowH = Math.round(size * 1.42);
    const colW = (L.x1 - L.x0 - 40) / cols, gx = L.x0 + 20;
    const winTop = oy + 40, winBot = S.bottom, winH = winBot - winTop;
    const rows = []; let yr = null, row = [];
    for (const p of list) {
      const py = p.first.slice(0, 4);
      if (byYear && py !== yr) { if (row.length) rows.push({ names: row }); row = []; rows.push({ head: py }); yr = py; }
      row.push(p.name); if (row.length === cols) { rows.push({ names: row }); row = []; }
    }
    if (row.length) rows.push({ names: row });
    // how far can it roll and still be read? about 2.2 rows a second
    const anim = Math.max(1, secs - 1.6), maxRows = Math.floor(winH / rowH + anim * (L.land ? 2.2 : 3));   // rows a second that still read (9:16 rows hold two or three names)
    let shownRows = rows, more = 0;
    if (rows.length > maxRows) { shownRows = rows.slice(0, maxRows - 1); while (shownRows.at(-1)?.head) shownRows.pop(); const nShown = shownRows.reduce((a2, r) => a2 + (r.names?.length ?? 0), 0); more = list.length - nShown; }
    const tail = more ? 2 : 1;
    const few = list.length <= (L.land ? 12 : 10);
    if (few) {
      const c2 = L.land ? Math.min(3, list.length) : Math.min(2, list.length), rH = 132, nR = Math.ceil(list.length / c2);
      const cw = (L.x1 - L.x0 - 40) / c2, top0 = winTop + Math.max(0, (winH - nR * rH) / 2) + 56;
      list.forEach((p, i) => {
        const x = L.x0 + 20 + (i % c2) * cw + cw / 2, yy = top0 + Math.floor(i / c2) * rH;
        const k = t >= 1 ? 1 : ease(t * 3 - i * 0.15);
        T(p.name, x, yy, { size: fit(p.name, cw - 30, L.land ? 56 : 50, 30), color: pal.ink, align: "center", alpha: k, role: "name", src: "git log author" });
        T(`since ${shortDate(p.first)}`, x, yy + 42, { size: 30, color: pal.muted, italic: true, align: "center", alpha: k, role: "caption", src: "git log, first commit" });
      });
      return;
    }
    const contentH = (shownRows.length + tail) * rowH;
    const scroll = Math.ceil(Math.max(0, contentH - winH + rowH * 0.3) / rowH) * rowH * (t >= 1 ? 1 : ease(t));   // ends on a whole row
    ctx.save(); ctx.beginPath(); ctx.rect(0, winTop - 8, W, winH + 8); ctx.clip();
    const fadeIn = 46;
    const alphaAt = (yy) => clamp((yy - (winTop + size * 0.95 - fadeIn)) / fadeIn) * clamp((winBot - yy) / fadeIn);
    shownRows.forEach((r, i) => {
      const yy = winTop + size + i * rowH - scroll;
      if (yy < winTop - rowH || yy > winBot + rowH) return;
      const al = alphaAt(yy);
      if (r.head) {
        T(r.head, gx, yy, { size: 32, color: pal.mark, weight: 600, caps: true, alpha: al, role: "label", src: "git log, year of first commit" });
        ctx.strokeStyle = rgba(pal.mark, 0.55 * al); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(gx + 100, yy - 10); ctx.lineTo(L.x1 - 20, yy - 10); ctx.stroke();
      } else r.names.forEach((nm, j) => T(nm, gx + j * colW, yy, { size: fit(nm, colW - 24, size, 30), color: pal.ink, alpha: al, role: "name", src: "git log author" }));
    });
    const endY = winTop + size + (shownRows.length + 0.3) * rowH - scroll;
    if (more) T(`and ${fmt(more)} more, every one of them in the git log`, cx, endY, { size: 32, color: pal.muted, italic: true, align: "center", alpha: alphaAt(endY), role: "caption", src: "git log authors not shown" });
    ctx.restore();
  }

  // =====================================================================================
  // END: the closing line, the totals, the strip of years and a colophon.
  // =====================================================================================
  function endPlate(h, t, sc) {
    const { W, H, L, pal } = S, M = model(h);
    frame({});
    const k1 = ease(t * 2), k2 = ease(t * 2 - 0.5), k3 = ease(t * 2 - 0.9);
    const cy = L.land ? 450 : 820;
    const kick = sc.kicker ?? h.repo.name;
    T(kick, W / 2, cy - 110, { size: 42, color: pal.mark, italic: true, align: "center", alpha: k1, role: "kicker", src: sc.kicker ? "your words" : "package name" });
    const line = sc.line ?? "Thank you to everyone who wrote it.";
    const size = L.land ? 92 : 80, lines = wrap(line, L.x1 - L.x0 - 40, size, { italic: true }).slice(0, 3);
    lines.forEach((l, i) => T(l, W / 2, cy + i * size * 1.08 + (1 - k1) * 14, { size, color: pal.ink, italic: true, align: "center", alpha: k1, role: "title", src: sc.line ? "your words" : "words" }));
    const ly = cy + (lines.length - 1) * size * 1.08 + 70;
    ctx.globalAlpha = k2; ctx.strokeStyle = pal.ink; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(W / 2 - 260 * k2, ly); ctx.lineTo(W / 2 + 260 * k2, ly); ctx.stroke(); ctx.globalAlpha = 1;
    const y0 = M.first.slice(0, 4), y1 = M.last.slice(0, 4);
    const np = creditList(h).length;
    const who = h.read.filters.author ? `${fmt(h.commits.activeDays.value)} days with a commit` : `${fmt(np)} ${np === 1 ? "person" : "people"}`;
    const tot = `${fmt(h.commits.total.value)} commits · ${who} · ${y0 === y1 ? y0 : `${y0} – ${y1}`}`;
    T(tot, W / 2, ly + 62, { size: fit(tot, L.x1 - L.x0, 38, 30, { italic: true }), color: pal.muted, italic: true, align: "center", alpha: k2, role: "label", src: `${h.commits.total.src}; git log authors after your merges / active days; ${h.span.first.src}` });
    const sy = ly + 110, s = strip(h, sy, t >= 1 ? 1 : clamp(t * 2 - 0.9), false);
    const col = sc.colophon ?? `Drawn from its own git history, read ${longDate(h.read.at)}`;
    T(col, W / 2, sy + s + 62, { size: 30, color: pal.muted, italic: true, align: "center", alpha: k3, role: "caption", src: sc.colophon ? "your words" : "the date the history was read" });
  }

  const PLATES = { title, gridWeeks, grid: gridDays, stars: starsPlate, releases: releasesPlate, credits, end: endPlate };
  const HOLD = { title: 1.2, end: 0, credits: 1.2 };
  const XF = 0.7;   // the dip through the paper between scenes, seconds
  const PUSH = 0.022;   // the push-in over a scene: 2.2%, slow enough to keep type crisp

  function drawScene(i, s) {
    const sc = S.scenes[i], local = s - sc.start, anim = Math.max(0.5, sc.seconds - (HOLD[sc.plate] ?? 1.5) - (i ? XF : 0));
    const t = sc.plate === "end" ? clamp(local / Math.max(1, sc.seconds * 0.6)) : clamp((local - (i ? XF * 0.45 : 0)) / anim);
    ZOOM = 1 - PUSH * (1 - clamp(local / sc.seconds));   // grows to the designed layout, so nothing ever leaves the safe area
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    PLATES[sc.plate](histOf(sc), t, sc, sc.seconds);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return t;
  }
  const snap = new Map();
  function sceneAt(s) { let i = S.scenes.findIndex((sc) => s < sc.start + sc.seconds); if (i < 0) i = S.scenes.length - 1; return i; }
  function draw(s) {
    const { W, H } = S;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
    const i = sceneAt(s), sc = S.scenes[i], local = s - sc.start;
    if (i > 0 && local < XF) {
      // a dip through the paper: the old plate fades to bare paper, then the new one prints in
      let c = snap.get(`${i - 1}:${NOTEXT}`);
      if (!c) { const rec = REC; REC = null; c = document.createElement("canvas"); c.width = W; c.height = H; const prev = S.scenes[i - 1]; drawScene(i - 1, prev.start + prev.seconds - 0.001); c.getContext("2d").drawImage(cv, 0, 0); snap.set(`${i - 1}:${NOTEXT}`, c); REC = rec; ctx.clearRect(0, 0, W, H); }
      const cut = XF * 0.45;
      if (local < cut) {
        ctx.drawImage(paper(W, H, S.pal), 0, 0);
        ctx.globalAlpha = 1 - ease(local / cut); ctx.drawImage(c, 0, 0); ctx.globalAlpha = 1;
      } else {
        const rec = REC; REC = null; drawScene(i, s); REC = rec;
        ctx.globalAlpha = 1 - ease((local - cut) / (XF - cut)); ctx.drawImage(paper(W, H, S.pal), 0, 0); ctx.globalAlpha = 1;
      }
      rules();
      return i;
    }
    drawScene(i, s);
    return i;
  }

  window.__film = {
    ready: document.fonts.ready.then(() => Promise.all([document.fonts.load("400 30px EBG"), document.fonts.load("italic 400 30px EBG"), document.fonts.load("600 30px EBG"), document.fonts.load("400 30px GMono")])),
    setup({ W, H, palette, histories, stars, spec }) {
      if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
      let at = 0;
      const scenes = spec.scenes.map((sc, i) => { const o = { ...sc, start: at }; at += sc.seconds; return o; });
      const romans = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"]; let k = 0;
      for (const sc of scenes) if (!["title", "end"].includes(sc.plate)) sc.no = romans[k++] ?? String(k);
      S = { W, H, L: layout(W, H), pal: palette, hs: histories, stars, spec, scenes, total: at };
      snap.clear();
      return { total: at, scenes: scenes.map((s) => ({ plate: s.plate, start: s.start, seconds: s.seconds })) };
    },
    frame(s, noText = false) { REC = null; NOTEXT = noText; draw(s); NOTEXT = false; return true; },
    probe(s) { REC = []; const i = draw(s); const items = REC; REC = null; return { scene: i, plate: S.scenes[i].plate, items }; },
  };
})();
