// The cards of the recap (needs stage-base.js loaded first: fonts, numerals, textures).
// Data: <script id="data">. API: window.__stage.{ready, still, frame, check, sheet}.

// ---- card context and layout ----
const M = 84, HEAD = 104;
function context(ctx, F, c, t, video) {
  const P = PAL[c.scheme];
  return { ctx, F, W: F.w, H: F.h, c, t, video, P, dur: c.seconds, tall: F.h / F.w > 1.6, sq: F.h <= F.w, y0: F.top + (c.type === "cover" ? 0 : HEAD), y1: F.h - F.bottom, k: 1 };
}
/** The running header: period · title on the left, the name on the right, a hairline under. */
function header(S, { periodOnly = false } = {}) {
  const { ctx, W, F, P } = S, y = F.top + 26, spec = sp.caps(25);
  const nameW = R.name ? measure(ctx, R.name, { ...spec, caps: false, spacing: 0.02 }) : 0;
  let left = periodOnly ? R.period : R.title.includes(R.period) ? R.title : `${R.period}  ·  ${R.title}`;
  if (measure(ctx, left, spec) + nameW + 48 > W - 2 * M) left = R.period;
  text(ctx, left, M, y, spec, { color: P.muted });
  if (R.name) text(ctx, R.name, W - M, y, { ...spec, caps: false, spacing: 0.02 }, { color: P.muted, align: "right" });
  ctx.fillStyle = rgba(P.ink, 0.22); ctx.fillRect(M, y + 26, W - 2 * M, 1.5);
}
/** The card's label: a short accent tick, then the label in the display face. */
function kicker(S, str, { size = 74 } = {}) {
  const { ctx, W, P } = S;
  const f = fit(ctx, str, sp.display(size * (ZH ? 0.92 : 1)), W - 2 * M, { maxLines: 2, what: "the label" });
  const h = 34 + blockH(f, 1.1);
  return {
    h, pin: true, draw: (y) => {
      const p = seg(S.t, 0.05, 0.75);
      ctx.fillStyle = P.accent; ctx.fillRect(M, y, 64 * E.expoOut(seg(S.t, 0, 0.5)), 7);
      drawLines(ctx, f, M - f.spec.size * 0.02, y + 34, { color: P.ink, p, lh: 1.1 });
    },
  };
}
function noteBlock(S, str, at) {
  const { ctx, W, P } = S;
  const f = fit(ctx, str, sp.sans(S.sq ? 34 : 38, 450), W - 2 * M, { maxLines: 3, what: "the note" });
  return {
    h: 30 + blockH(f, 1.3), gap: 56 * S.k, draw: (y) => {
      const p = seg(S.t, at, at + 0.7);
      ctx.fillStyle = rgba(P.ink, 0.35); ctx.fillRect(M, y, 110 * E.expoOut(p), 2);
      drawLines(ctx, f, M, y + 30, { color: P.ink, p, lh: 1.3 });
    },
  };
}
/**
 * Lay out blocks between y0 and y1 at the largest scale k that fits: pinned blocks stack at
 * the top, the rest is centred (slightly high) in what's left; one block may flex.
 */
function layout(S, build, { bias = 0.42, minK = 0.6 } = {}) {
  const outer = REPORT;
  for (let k = 1; ; k -= 0.04) {
    S.k = Math.max(minK, k);
    REPORT = outer ? [] : null;
    const blocks = build(S).filter(Boolean);
    const issues = REPORT; REPORT = outer;
    let top = S.y0;
    const pinned = blocks.filter((b) => b.pin), flow = blocks.filter((b) => !b.pin);
    for (const b of pinned) top += (b.gap ?? 0) + b.h;
    const need = flow.reduce((a, b) => a + (b.gap ?? 0) + (b.flex ? b.min : b.h), 0), avail = S.y1 - top;
    if (need <= avail || S.k <= minK) {
      if (outer) {
        outer.push(...issues);
        if (need > avail + 1) outer.push(`the content needs ${Math.round(need)}px of height but the card has ${Math.round(avail)}px (shorten the text or drop an item)`);
      }
      let extra = Math.max(0, avail - need);
      for (const b of flow) if (b.flex) { const add = Math.min(extra, b.max - b.min); b.h = b.min + add; extra -= add; }
      let y = S.y0;
      for (const b of pinned) { y += b.gap ?? 0; b.y = y; y += b.h; }
      y = top + extra * bias;
      for (const b of flow) { y += b.gap ?? 0; b.y = y; y += b.h; }
      return blocks;
    }
  }
}
const run = (blocks) => blocks.forEach((b) => b.draw(b.y, b.h));

// ---- the cards ----
const CARDS = {};

CARDS.cover = (S) => {
  const { ctx, W, P, c, t } = S;
  if (c.name) text(ctx, c.name, M, S.y0 + 26, { ...sp.caps(25), caps: false, spacing: 0.04 }, { color: P.muted, alpha: E.out3(seg(t, 0.1, 0.6)) });
  const year = /^\d{4}$/.test(c.period);
  const split = year && S.tall;
  const series = R.cards.find((x) => x.type === "series");
  run(layout(S, (S) => {
    const blocks = [];
    // the period, as huge numerals (a four-digit year rises digit by digit out of a mask)
    const parts = split ? [c.period.slice(0, 2), c.period.slice(2)] : [c.period];
    const room = S.y1 - S.y0 - 560 * S.k;
    if (year) {
      const base = (split ? 900 : 560) * S.k, cap0 = metric(sp.num(100)).cap;
      let size = Math.min(base, (room / parts.length / 1.06) / cap0);
      for (const p of parts) size = Math.min(size, ((W - 2 * M) / numW(ctx, p, sp.num(100))) * 100 * 0.995);
      const spec = sp.num(size), cap = size * cap0, lh = cap * 1.06;
      blocks.push({ h: lh * parts.length - (lh - cap), gap: 70 * S.k, draw: (y) => parts.forEach((str, li) => {
        const baseY = y + cap + li * lh, slot = slotW(ctx, spec), gap = spec.spacing * size;
        [...str].forEach((d, di) => {
          const i = li * 2 + di, p = E.expoOut(seg(t, 0.12 + i * 0.11, 1.05 + i * 0.11));
          const x = M + di * (slot + gap) - size * 0.01;
          ctx.save(); ctx.beginPath(); ctx.rect(x - 8, baseY - cap - size * 0.04, slot + 16, cap + size * 0.07); ctx.clip();
          const cw = measure(ctx, d, { ...spec, spacing: 0 });
          text(ctx, d, x + (slot - cw) / 2, baseY + (1 - p) * cap * 1.12, { ...spec, spacing: 0 }, { color: P.accent });
          ctx.restore();
        });
      }) });
    } else {
      // one line if it holds at half size or more ("2026年10月", "October 2026"), else two
      const one = measure(ctx, c.period, sp.display(260 * S.k)) <= (W - 2 * M) / 0.5;
      const f = one ? fit(ctx, c.period, sp.display(260 * S.k), W - 2 * M, { min: 0.5, what: "the period" }) : fit(ctx, c.period, sp.display(260 * S.k), W - 2 * M, { maxLines: 2, what: "the period" });
      blocks.push({ h: blockH(f, 1.0), gap: 70 * S.k, draw: (y) => drawLines(ctx, f, M, y, { color: P.accent, p: seg(t, 0.15, 1.0), lh: 1.0 }) });
    }
    blocks.push({ h: 0, flex: true, min: 40 * S.k, max: 2000, draw: () => {} });
    // a signature of the year's data: the first series as a row of hairline bars
    if (series) {
      const vals = series.points.map((p) => p.value), max = Math.max(...vals), n = vals.length, h = (S.tall ? 170 : 88) * S.k;
      blocks.push({ h, gap: 0, draw: (y) => {
        const bw = (W - 2 * M) / n;
        vals.forEach((v, i) => {
          const g = E.expoOut(seg(t, 0.7 + i * 0.035, 1.5 + i * 0.035)), bh = Math.max(3, (v / max) * h) * g;
          ctx.fillStyle = i === series.peak ? P.accent : P.mark;
          ctx.fillRect(M + i * bw + bw * 0.3, y + h - bh, Math.max(2, bw * 0.4), bh);
        });
      } });
    }
    const title = fit(ctx, c.title, sp.display((ZH ? 112 : 124) * S.k), W - 2 * M, { maxLines: 3, what: "the title" });
    blocks.push({ h: 36 + blockH(title, 1.04), gap: 48 * S.k, draw: (y) => {
      ctx.fillStyle = P.ink; ctx.fillRect(M, y, (W - 2 * M) * E.expoOut(seg(t, 0.45, 1.3)), 2);
      drawLines(ctx, title, M - title.spec.size * 0.03, y + 36, { color: P.ink, p: seg(t, 0.55, 1.4), lh: 1.04 });
    } });
    if (c.subtitle) {
      const sub = fit(ctx, c.subtitle, sp.sans(S.sq ? 34 : 40, 450), W - 2 * M, { maxLines: 2, what: "the subtitle" });
      blocks.push({ h: blockH(sub, 1.3), gap: 26 * S.k, draw: (y) => drawLines(ctx, sub, M, y, { color: P.muted, p: seg(t, 0.85, 1.6), lh: 1.3 }) });
    }
    return blocks;
  }, { bias: 0 }));
};

CARDS.stat = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const k1 = kicker(S, c.label);
    const avail = S.y1 - S.y0 - k1.h - (c.note ? 220 : 0) - 80;
    const z = sizeNum(ctx, c.number, c.unit, 640 * S.k, W - 2 * M, Math.min(avail * 0.62, S.tall ? 520 : 420), "the value");
    return [k1,
      { h: z.cap, gap: 40 * S.k, draw: (y) => {
        const k = E.out4(seg(t, 0.3, 1.8));
        reveal(ctx, seg(t, 0.2, 0.75), y - z.spec.size * 0.12, z.cap + z.spec.size * 0.24, () => drawSized(ctx, z, c.number, c.unit, M - z.spec.size * 0.02, y + z.cap, k, { color: P.accent, unitColor: P.ink }));
      } },
      c.note ? noteBlock(S, c.note, 1.2) : null];
  }));
};

CARDS.stats = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const k1 = c.label ? kicker(S, c.label) : null;
    const n = c.items.length, avail = S.y1 - S.y0 - (k1?.h ?? 0) - 60;
    const rowH = avail / n, cols = S.sq && n > 2 ? 2 : 1, cw = cols === 2 ? (W - 2 * M - 48) / 2 : W - 2 * M;
    const rows = c.items.map((it, i) => {
      const lab = fit(ctx, it.label, sp.sans(S.sq ? 34 : 40, 500), cw, { maxLines: 2, what: `the label of item ${i + 1}` });
      const z = sizeNum(ctx, it.number, it.unit, 300 * S.k, cw, Math.max(70, Math.min(260, (rowH * (cols === 2 ? 2 : 1) - blockH(lab) - 70) * 0.9)) * S.k, `item ${i + 1}`);
      return { lab, z, h: 26 + z.cap + Math.max(24, z.spec.size * 0.2) + blockH(lab, 1.25) };
    });
    const blocks = k1 ? [k1] : [];
    if (cols === 2) {
      for (let r = 0; r < Math.ceil(n / 2); r++) {
        const pair = rows.slice(r * 2, r * 2 + 2), h = Math.max(...pair.map((x) => x.h));
        blocks.push({ h, gap: (r ? 36 : 40) * S.k, draw: (y) => pair.forEach((row, j) => drawStatRow(S, row, c.items[r * 2 + j], r * 2 + j, M + j * (cw + 48), y, cw)) });
      }
    } else rows.forEach((row, i) => blocks.push({ h: row.h, gap: (i ? 30 : 40) * S.k, draw: (y) => drawStatRow(S, row, c.items[i], i, M, y, cw) }));
    return blocks;
  }));
};
function drawStatRow(S, row, it, i, x, y, w) {
  const { ctx, P, t } = S, a = 0.2 + i * 0.22;
  ctx.fillStyle = rgba(P.ink, 0.3); ctx.fillRect(x, y, w * E.expoOut(seg(t, a, a + 0.6)), 1.5);
  const z = row.z, base = y + 26 + z.cap;
  reveal(ctx, seg(t, a + 0.05, a + 0.6), base - z.cap - z.spec.size * 0.1, z.cap + z.spec.size * 0.2, () => drawSized(ctx, z, it.number, it.unit, x - z.spec.size * 0.015, base, E.out4(seg(t, a + 0.1, a + 1.5)), { color: i === 0 ? P.accent : P.ink, unitColor: P.ink }));
  drawLines(ctx, row.lab, x, base + Math.max(24, z.spec.size * 0.2), { color: P.muted, p: seg(t, a + 0.3, a + 0.9), lh: 1.25 });
}

CARDS.series = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const k1 = kicker(S, c.label);
    const blocks = [k1];
    if (c.headline) {
      const word = sp.caps(24), z = sizeNum(ctx, c.headline, c.unit, 300 * S.k, W - 2 * M, (S.tall ? 230 : 170) * S.k, "the headline");
      blocks.push({ h: 44 + z.cap, gap: 36 * S.k, draw: (y) => {
        text(ctx, c.headline.word, M, y + 22, word, { color: P.muted, alpha: E.out3(seg(t, 0.25, 0.7)) });
        reveal(ctx, seg(t, 0.25, 0.8), y + 44 - z.spec.size * 0.1, z.cap + z.spec.size * 0.2, () => drawSized(ctx, z, c.headline, c.unit, M - z.spec.size * 0.02, y + 44 + z.cap, E.out4(seg(t, 0.35, 1.9)), { color: P.accent, unitColor: P.ink }));
      } });
    }
    blocks.push({ h: 0, flex: true, min: (S.sq ? 240 : 300) * S.k, max: S.tall ? 760 : 620, gap: 56 * S.k, draw: (y, h) => chart(S, y, h) });
    const cap = c.caption, cw = sp.sans(S.sq ? 32 : 36, 500);
    const capStr = `${cap.label} · ${cap.number.text}${c.unit ? " " + c.unit : ""}`;
    blocks.push({ h: 40, gap: 30 * S.k, draw: (y) => {
      const a = E.out3(seg(t, 1.7, 2.3));
      const w0 = text(ctx, `${cap.word}  `, M, y + 32, { ...cw, weight: 500 }, { color: P.muted, alpha: a });
      text(ctx, capStr, M + w0, y + 32, { ...cw, weight: 600 }, { color: P.ink, alpha: a });
    } });
    if (c.note) blocks.push(noteBlock(S, c.note, 1.9));
    return blocks;
  }));
};
function chart(S, y, h) {
  const { ctx, W, P, c, t } = S;
  const pts = c.points, n = pts.length, vals = pts.map((p) => p.value), max = Math.max(...vals) || 1;
  const labSpec = sp.mono(S.sq ? 24 : 27), labH = 48, valH = 52, x0 = M, x1 = W - M, top = y + valH, bot = y + h - labH, ch = bot - top;
  const slot = (x1 - x0) / n;
  // axis labels: all of them when they fit, otherwise every other one (the peak always)
  const widest = Math.max(...pts.map((p) => measure(ctx, p.label, labSpec)));
  const every = c.chart === "line" ? Math.ceil(n / 6) : widest > slot * 0.92 ? 2 : 1;
  const la = E.out3(seg(t, 0.5, 1.0));
  pts.forEach((p, i) => {
    if (i % every && i !== c.peak && i !== n - 1) return;
    if (every > 1 && i !== c.peak && Math.abs(i - c.peak) < every && i !== 0) return;
    text(ctx, p.label, x0 + slot * (i + 0.5), bot + 38, labSpec, { color: i === c.peak ? P.ink : P.muted, align: "center", alpha: la });
  });
  ctx.fillStyle = P.ink; ctx.fillRect(x0, bot, (x1 - x0) * E.expoOut(seg(t, 0.35, 1.0)), 2);
  const peakVal = c.peakNumber, pv = (x, yy) => {
    const a = E.out3(seg(t, 1.5, 1.9));
    text(ctx, peakVal.text, clamp(x, x0 + 40, x1 - 40), yy - 18, { ...sp.mono(S.sq ? 26 : 30), weight: 600 }, { color: P.ink, align: "center", alpha: a });
  };
  if (c.chart === "bars") {
    const bw = slot * (n > 12 ? 0.64 : 0.58);
    pts.forEach((p, i) => {
      const g = E.expoOut(seg(t, 0.55 + i * 0.05, 1.35 + i * 0.05)), bh = Math.max(2, (p.value / max) * ch) * g;
      ctx.fillStyle = i === c.peak ? P.accent : P.mark;
      ctx.fillRect(x0 + slot * i + (slot - bw) / 2, bot - bh, bw, bh);
    });
    pv(x0 + slot * (c.peak + 0.5), bot - ch);
  } else {
    const X = (i) => x0 + slot * (i + 0.5), Y = (v) => bot - (v / max) * ch;
    const p = E.inOut3(seg(t, 0.5, 1.7)), reach = x0 + (x1 - x0) * p;
    ctx.save(); ctx.beginPath(); ctx.rect(x0 - 10, y - 10, reach - x0 + 10, h + 20); ctx.clip();
    ctx.beginPath(); ctx.moveTo(X(0), bot); pts.forEach((q, i) => ctx.lineTo(X(i), Y(q.value))); ctx.lineTo(X(n - 1), bot); ctx.closePath();
    ctx.fillStyle = rgba(P.accent, 0.14); ctx.fill();
    ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(X(i), Y(q.value)) : ctx.moveTo(X(i), Y(q.value))));
    ctx.strokeStyle = P.ink; ctx.lineWidth = 4.5; ctx.lineJoin = "round"; ctx.lineCap = "round"; ctx.stroke();
    ctx.restore();
    const d = E.out3(seg(t, 1.45, 1.8));
    if (d > 0) { ctx.fillStyle = P.accent; ctx.beginPath(); ctx.arc(X(c.peak), Y(max), 13 * d, 0, Math.PI * 2); ctx.fill(); }
    pv(X(c.peak), Y(max) - 8);
  }
}

CARDS.top = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const k1 = kicker(S, c.label);
    const n = c.items.length, rowAvail = (S.y1 - S.y0 - k1.h - 80) / n;
    const rank = sp.num(Math.min(210, rowAvail * 0.6) * S.k), nameSize = clamp(rowAvail * 0.25, 52, 76);
    const rankW = Math.max(...c.items.map((_, i) => numW(ctx, String(i + 1), rank))) + 36 * S.k;
    const valSpec = { ...sp.num(clamp(rowAvail * 0.28, 60, 84) * S.k) };
    const hasVal = c.max !== null, bars = hasVal && c.items.some((it) => it.value !== c.max), valW = hasVal ? Math.max(...c.items.map((it) => numW(ctx, it.number.text, valSpec))) + (c.unit ? measure(ctx, c.unit, sp.sans(30, 600)) + 10 : 0) + 30 : 0;
    const nameW = W - 2 * M - rankW - valW;
    const rows = c.items.map((it, i) => {
      const name = fit(ctx, it.name, sp.display(nameSize * (ZH ? 0.93 : 1) * S.k), nameW, { maxLines: 2, what: `item ${i + 1}` });
      const det = it.detail ? fit(ctx, it.detail, sp.sans(clamp(nameSize * 0.56, 28, 38) * S.k, 450), nameW, { what: `the detail of item ${i + 1}` }) : null;
      const h = Math.max(rank.size * metric(rank).cap, blockH(name, 1.08) + (det ? 12 + blockH(det) : 0) + (bars ? 30 : 0)) + 34 * S.k;
      return { name, det, h };
    });
    // reveal from the last place up to number one
    return [k1, ...rows.map((r, i) => ({ h: r.h, gap: i ? 0 : 30 * S.k, draw: (y) => {
      const a = 0.4 + (n - 1 - i) * 0.4, p = seg(t, a, a + 0.75), it = c.items[i];
      ctx.fillStyle = rgba(P.ink, 0.22); ctx.fillRect(M, y, (W - 2 * M) * E.expoOut(p), 1.5);
      const top = y + 24 * S.k, rc = rank.size * metric(rank).cap;
      reveal(ctx, p, top - 6, rc + 16, () => drawNum(ctx, String(i + 1), M, top + rc, rank, { color: i === 0 ? P.accent : P.mark }));
      drawLines(ctx, r.name, M + rankW, top, { color: P.ink, p: seg(t, a + 0.08, a + 0.8), lh: 1.08 });
      let yy = top + blockH(r.name, 1.08);
      if (r.det) { yy += 12; drawLines(ctx, r.det, M + rankW, yy, { color: P.muted, p: seg(t, a + 0.15, a + 0.85) }); yy += blockH(r.det); }
      if (hasVal) {
        if (bars) {
          const g = E.expoOut(seg(t, a + 0.2, a + 1.1));
          ctx.fillStyle = i === 0 ? P.accent : P.mark;
          ctx.fillRect(M + rankW, yy + 16, Math.max(4, (nameW - 20) * (it.value / c.max)) * g, 8);
        }
        const vy = top + valSpec.size * metric(valSpec).cap, ux = W - M;
        let uw = 0;
        if (c.unit) uw = text(ctx, c.unit, ux, vy, sp.sans(30, 600), { color: P.muted, align: "right", alpha: E.out3(p) }) + 10;
        drawNum(ctx, shown(it.number, E.out4(seg(t, a + 0.1, a + 1.2))), ux - uw, vy, valSpec, { color: P.ink, align: "right", alpha: E.out3(p) });
      }
    } }))];
  }));
};

const partColors = (P) => [P.accent, P.accent2, P.mark, P.accent === P.ink ? P.muted : P.ink];
CARDS.ratio = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const k1 = kicker(S, c.label);
    const legSpec = sp.sans(S.sq ? 34 : 40, 500), rowH = (S.sq ? 58 : 70) * S.k;
    const legend = c.parts ? c.parts.length * rowH : 0;
    const maxD = Math.min(W - 2 * M - (S.tall ? 120 : 260), 660);
    const blocks = [k1, { h: 0, flex: true, min: 360 * S.k, max: maxD, gap: 50 * S.k, draw: (y, h) => ring(S, y, h) }];
    if (c.parts) blocks.push({ h: legend, gap: 54 * S.k, draw: (y) => {
      const colors = partColors(P), order = ringOrder(c);
      order.forEach((pi, r) => {
        const part = c.parts[pi], a = 0.9 + r * 0.15, al = E.out3(seg(t, a, a + 0.5)), yy = y + r * rowH + rowH * 0.62;
        ctx.globalAlpha = al; ctx.fillStyle = colors[r]; ctx.beginPath(); ctx.arc(M + 14, yy - legSpec.size * 0.33, 14, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
        text(ctx, part.name, M + 46, yy, legSpec, { color: P.ink, alpha: al });
        // the raw value only when it adds something (a count with a unit, not a percentage)
        const wr = c.unit && c.unit !== "%" ? text(ctx, `${part.number.text} ${c.unit}`, W - M, yy, { ...sp.mono(legSpec.size * 0.8) }, { color: P.muted, align: "right", alpha: al }) : -40;
        drawNum(ctx, `${c.shares[pi]}%`, W - M - wr - 40, yy, { ...sp.num(legSpec.size * 1.05) }, { color: P.ink, align: "right", alpha: al });
      });
    } });
    else if (!(c.unit === "%" && c.of.value === 100)) blocks.push({ h: 56, gap: 40 * S.k, draw: (y) => text(ctx, `${c.number.text} ${c.ofWord} ${c.of.text}${c.unit ? " " + c.unit : ""}`, W / 2, y + 42, sp.sans(S.sq ? 34 : 40, 500), { color: P.muted, align: "center", alpha: E.out3(seg(t, 1.3, 1.8)) }) });
    return blocks;
  }));
};
const ringOrder = (c) => [c.lead, ...c.parts.map((_, i) => i).filter((i) => i !== c.lead)];
function ring(S, y, h) {
  const { ctx, W, P, c, t } = S;
  const d = h, r = d / 2, cx = W / 2, cy = y + r, th = d * 0.13;
  const sweep = E.inOut3(seg(t, 0.35, 1.5));
  ctx.lineWidth = th; ctx.lineCap = "butt";
  ctx.strokeStyle = P.soft; ctx.beginPath(); ctx.arc(cx, cy, r - th / 2, 0, Math.PI * 2); ctx.stroke();
  const start = -Math.PI / 2, gapA = c.parts ? 0.035 : 0;
  if (c.parts) {
    const colors = partColors(P), order = ringOrder(c), total = c.parts.reduce((a, p) => a + p.value, 0);
    let a0 = 0;
    order.forEach((pi, k) => {
      const frac = c.parts[pi].value / total, a1 = a0 + frac;
      const s = Math.min(a1, sweep);
      if (s > a0) { ctx.strokeStyle = colors[k]; ctx.beginPath(); ctx.arc(cx, cy, r - th / 2, start + a0 * Math.PI * 2 + gapA / 2, start + Math.max(a0 * Math.PI * 2 + gapA / 2 + 0.001, s * Math.PI * 2 - gapA / 2)); ctx.stroke(); }
      a0 = a1;
    });
    const lead = c.parts[c.lead], z = sizeNum(ctx, { value: c.shares[c.lead], text: `${c.shares[c.lead]}%`, plan: { div: 1, suffix: "", decimals: 0, group: false } }, "", 230, (r - th) * 1.5, (r - th) * 0.62, "the share");
    const k = E.out4(seg(t, 0.4, 1.6)), str = `${Math.round(c.shares[c.lead] * k)}%`;
    const name = fit(ctx, lead.name, sp.sans(r * 0.13 + 10, 500), (r - th) * 1.5, { what: "the part name" });
    const total2 = z.cap + 24 + name.spec.size;
    drawNum(ctx, str, cx, cy - total2 / 2 + z.cap, z.spec, { color: P.ink, align: "center", alpha: E.out3(seg(t, 0.3, 0.7)) });
    text(ctx, name.lines[0], cx, cy - total2 / 2 + z.cap + 24 + name.spec.size * 0.8, name.spec, { color: P.muted, align: "center", alpha: E.out3(seg(t, 0.9, 1.4)) });
  } else {
    const s = c.share * sweep;
    if (s > 0) { ctx.strokeStyle = P.accent; ctx.beginPath(); ctx.arc(cx, cy, r - th / 2, start, start + s * Math.PI * 2); ctx.stroke(); }
    const u = c.unit && [...c.unit].length <= 2 ? c.unit : "";
    const z = sizeNum(ctx, c.number, u, 260, (r - th) * 1.55, (r - th) * 0.6, "the value");
    drawSized(ctx, z, c.number, u, cx, cy + z.cap / 2, E.out4(seg(t, 0.35, 1.6)), { color: P.ink, unitColor: P.ink, align: "center" });
  }
}

CARDS.calendar = (S) => {
  const { ctx, W, P, c, t } = S;
  const m = c.model;
  run(layout(S, (S) => {
    const k1 = kicker(S, c.label);
    const z = sizeNum(ctx, c.number, c.unit, 300 * S.k, W - 2 * M, (S.tall ? 220 : 150) * S.k, "the count");
    const blocks = [k1, { h: z.cap, gap: 40 * S.k, draw: (y) => reveal(ctx, seg(t, 0.25, 0.8), y - z.spec.size * 0.1, z.cap + z.spec.size * 0.2, () => drawSized(ctx, z, c.number, c.unit, M - z.spec.size * 0.02, y + z.cap, E.out4(seg(t, 0.35, 2.0)), { color: P.accent, unitColor: P.ink })) }];
    if (m.mode === "year") {
      const labW = ZH ? 78 : 58, cell = (W - 2 * M - labW) / 31, gridH = 12 * cell * 1.42;
      blocks.push({ h: gridH, gap: 54 * S.k, draw: (y) => yearGrid(S, y, labW, cell) });
    } else {
      const rows = Math.ceil((m.firstWeekday + m.days) / 7), headH = 52;
      blocks.push({ h: 0, flex: true, min: headH + rows * 60 * S.k, max: headH + rows * ((W - 2 * M) / 7), gap: 54 * S.k, draw: (y, h) => monthGrid(S, y, h, rows, headH) });
    }
    if (c.caption) blocks.push({ h: 40, gap: 36 * S.k, draw: (y) => {
      const a = E.out3(seg(t, 1.9, 2.4)), cw = sp.sans(S.sq ? 32 : 36, 500);
      const w0 = text(ctx, `${c.caption.word}  `, M, y + 32, cw, { color: P.muted, alpha: a });
      text(ctx, `${c.caption.number.text} ${c.caption.unit}`, M + w0, y + 32, { ...cw, weight: 600 }, { color: P.ink, alpha: a });
    } });
    if (c.note) blocks.push(noteBlock(S, c.note, 2.0));
    return blocks;
  }));
};
const levelColor = (P, l) => mixHex(P.soft, P.accent, [0, 0.4, 0.62, 0.82, 1][l]);
function yearGrid(S, y, labW, cell) {
  const { ctx, P, c, t } = S, m = c.model, size = cell * 0.8, rowH = cell * 1.42, lab = sp.mono(Math.min(24, cell * 0.95));
  for (let mo = 1; mo <= 12; mo++) {
    const yy = y + (mo - 1) * rowH, nd = daysIn(m.year, mo);
    text(ctx, monthName(mo, ZH ? "zh" : "en", "short"), M, yy + size * 0.82, lab, { color: P.muted, alpha: E.out3(seg(t, 0.4, 0.9)) });
    for (let d = 1; d <= nd; d++) {
      const iso = `${m.year}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`, l = m.level[iso] ?? 0;
      const doy = (mo - 1) * 31 + d, g = E.out3(seg(t, 0.45 + doy * 0.0042, 0.75 + doy * 0.0042));
      if (g <= 0) continue;
      const s = size * (l ? 0.6 + 0.4 * g : 1), x = M + labW + (d - 1) * cell + (cell - s) / 2, cy = yy + (size - s) / 2;
      ctx.globalAlpha = l ? 1 : g; ctx.fillStyle = l ? levelColor(P, l) : P.soft;
      roundRect(ctx, x, cy, s, s, s * 0.22); ctx.fill(); ctx.globalAlpha = 1;
    }
  }
}
function monthGrid(S, y, h, rows, headH) {
  const { ctx, W, P, c, t } = S, m = c.model;
  const cw = (W - 2 * M) / 7, ch = (h - headH) / rows, s = Math.min(cw, ch) * 0.84;
  const names = ZH ? ["一", "二", "三", "四", "五", "六", "日"] : ["M", "T", "W", "T", "F", "S", "S"];
  names.forEach((nm, i) => text(ctx, nm, M + cw * (i + 0.5), y + 30, sp.mono(26), { color: P.muted, align: "center", alpha: E.out3(seg(t, 0.4, 0.9)) }));
  for (let d = 1; d <= m.days; d++) {
    const k = m.firstWeekday + d - 1, col = k % 7, row = Math.floor(k / 7);
    const iso = `${m.year}-${String(m.month).padStart(2, "0")}-${String(d).padStart(2, "0")}`, l = m.level[iso] ?? 0;
    const g = E.out3(seg(t, 0.5 + d * 0.03, 0.85 + d * 0.03));
    if (g <= 0) continue;
    const ss = s * (l ? 0.55 + 0.45 * g : 1), x = M + cw * col + (cw - ss) / 2, yy = y + headH + ch * row + (ch - ss) / 2;
    ctx.globalAlpha = l ? 1 : g; ctx.fillStyle = l ? levelColor(P, l) : P.soft;
    roundRect(ctx, x, yy, ss, ss, ss * 0.16); ctx.fill(); ctx.globalAlpha = 1;
  }
}
function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }

CARDS.quote = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const qs = 300 * S.k, qSpec = { family: `"Fraunces", serif`, size: qs, weight: 500, italic: !ARCHIVO, stretch: "normal", spacing: 0 };
    if (ARCHIVO) Object.assign(qSpec, { family: `"Archivo", serif`, weight: 860, stretch: TY.num.stretch });
    const len = [...c.text].length, qBase = ZH ? clamp(118 - len * 1.2, 68, 104) : clamp(132 - len * 0.45, 76, 116);
    const body = fit(ctx, c.text, sp.text(qBase * S.k), W - 2 * M, { maxLines: S.sq ? 6 : 7, min: 0.55, what: "the quote" });
    const blocks = [];
    if (c.label) blocks.push(kicker(S, c.label, { size: 56 }));
    blocks.push({ h: qs * 0.42, draw: (y) => text(ctx, "“", M - qs * 0.04, y + qs * 0.72, qSpec, { color: P.accent, alpha: E.out3(seg(t, 0.1, 0.6)) }) });
    blocks.push({ h: blockH(body, ZH ? 1.42 : 1.2), gap: 24 * S.k, draw: (y) => drawLines(ctx, body, M, y, { color: P.ink, p: seg(t, 0.3, 1.6), lh: ZH ? 1.42 : 1.2, stagger: 0.12 }) });
    if (c.source) {
      const src = fit(ctx, `— ${c.source}`, sp.sans(S.sq ? 32 : 38, 500), W - 2 * M, { what: "the source" });
      blocks.push({ h: blockH(src), gap: 50 * S.k, draw: (y) => drawLines(ctx, src, M, y, { color: P.muted, p: seg(t, 1.5, 2.1) }) });
    }
    return blocks;
  }));
};

CARDS.summary = (S) => {
  const { ctx, W, P, c, t } = S;
  run(layout(S, (S) => {
    const title = fit(ctx, c.title, sp.display((ZH ? 88 : 96) * S.k), W - 2 * M, { maxLines: 2, what: "the title" });
    const n = c.items.length, cols = S.sq ? Math.min(n, 2) : n <= (S.tall ? 6 : 3) ? 1 : 2;
    // rows of cell indexes; in a two-column grid with an odd count the first number spans the row
    const rowsOf = [];
    let k0 = 0;
    if (cols === 2 && n % 2) { rowsOf.push([0]); k0 = 1; }
    for (let k = k0; k < n; k += cols) rowsOf.push(c.items.slice(k, k + cols).map((_, j) => k + j));
    const rows = rowsOf.length, gap = 44, full = W - 2 * M, half = (full - gap) / 2;
    const widthOf = (i) => (cols === 1 || rowsOf.some((r) => r.length === 1 && r[0] === i) ? full : half);
    const avail = S.y1 - S.y0 - blockH(title, 1.04) - 120, cellH = avail / rows;
    const capMax = cols === 1 ? (n <= 2 ? 330 : 240) : 190, base = cols === 1 ? (n <= 2 ? 420 : 300) : 230;
    const cells = c.items.map((it, i) => {
      const cw = widthOf(i);
      const lab = fit(ctx, it.label, sp.sans((S.sq ? 30 : 36) * Math.max(0.85, S.k), 500), cw, { maxLines: 2, what: `the summary label "${it.label}"` });
      const z = sizeNum(ctx, it, it.unit, base * S.k, cw, Math.max(60, Math.min(capMax, cellH - blockH(lab, 1.2) - 60)) * S.k, `summary item ${i + 1}`);
      return { lab, z, cw };
    });
    // one numeral size for the grid so it reads as a set (a spanning first number may stay larger)
    const grid = cells.filter((x) => x.cw !== full || cols === 1);
    const size = Math.min(...grid.map((x) => x.z.spec.size));
    cells.forEach((cell, i) => {
      if (cell.cw === full && cols === 2) cell.z = sizeNum(ctx, c.items[i], c.items[i].unit, Math.min(cell.z.spec.size, size * 1.6), full, 0, "");
      else cell.z = sizeNum(ctx, c.items[i], c.items[i].unit, size, cell.cw, 0, "");
      cell.h = 22 + cell.z.cap + Math.max(20, cell.z.spec.size * 0.2) + blockH(cell.lab, 1.2);
    });
    const blocks = [{ h: blockH(title, 1.04), pin: true, gap: 10, draw: (y) => drawLines(ctx, title, M - title.spec.size * 0.02, y, { color: P.ink, p: seg(t, 0.1, 0.9), lh: 1.04 }) }];
    rowsOf.forEach((idx, r) => {
      const h = Math.max(...idx.map((i) => cells[i].h));
      blocks.push({ h, gap: (r ? 34 : 44) * S.k, draw: (y) => idx.forEach((i, j) => {
        const cell = cells[i], it = c.items[i], x = M + j * (half + gap), a = 0.35 + i * 0.16;
        ctx.fillStyle = rgba(P.ink, 0.3); ctx.fillRect(x, y, cell.cw * E.expoOut(seg(t, a, a + 0.6)), 1.5);
        const baseY = y + 22 + cell.z.cap;
        reveal(ctx, seg(t, a, a + 0.55), baseY - cell.z.cap - cell.z.spec.size * 0.1, cell.z.cap + cell.z.spec.size * 0.2, () => drawSized(ctx, cell.z, it, it.unit, x - cell.z.spec.size * 0.015, baseY, E.out4(seg(t, a + 0.05, a + 1.4)), { color: i === 0 ? P.accent : P.ink, unitColor: P.ink }));
        drawLines(ctx, cell.lab, x, baseY + Math.max(20, cell.z.spec.size * 0.2), { color: P.muted, p: seg(t, a + 0.25, a + 0.8), lh: 1.2 });
      }) });
    });
    return blocks;
  }, { bias: 0.5 }));
};

// ---- drawing a card, with the video's transitions ----
const settle = (c) => c.seconds - 0.42;
function drawCard(ctx, F, i, t, { video = false } = {}) {
  const c = R.cards[i], S = context(ctx, F, c, t, video);
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  ctx.drawImage(ground(F.w, F.h, S.P), 0, 0);
  if (c.type !== "cover") header(S, { periodOnly: c.type === "summary" });
  const last = i === R.cards.length - 1;
  const q = video && !last ? seg(t, c.seconds - 0.36, c.seconds) : 0;
  ctx.save();
  if (q > 0) { ctx.globalAlpha = 1 - E.in3(q); ctx.translate(0, -E.in3(q) * 70); }
  CARDS[c.type](S);
  ctx.restore();
  ctx.restore();
}
/** A frame of the story video at time T (seconds). A card on a new ground wipes up over the last one. */
function drawAt(ctx, F, T) {
  let i = R.cards.findIndex((c) => T >= c.start && T < c.start + c.seconds);
  if (i < 0) i = R.cards.length - 1;
  const c = R.cards[i], t = Math.min(T - c.start, c.seconds), prev = R.cards[i - 1];
  const wipe = prev && prev.scheme !== c.scheme ? E.expoInOut(seg(t, 0, 0.5)) : 1;
  if (wipe >= 1) { drawCard(ctx, F, i, t, { video: true }); return; }
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(ground(F.w, F.h, PAL[prev.scheme]), 0, 0);
  const [lc, lx] = layer("wipe", F.w, F.h);
  drawCard(lx, F, i, t, { video: true });
  const h = F.h * wipe;
  ctx.drawImage(lc, 0, F.h - h, F.w, h, 0, F.h - h, F.w, h);
  ctx.fillStyle = PAL[c.scheme].accent; ctx.fillRect(0, F.h - h - 6, F.w, wipe < 0.98 ? 6 : 0);
  ctx.restore();
}

const FMT = { w: D.w, h: D.h, top: D.fmt.top, bottom: D.fmt.bottom };
function still(i) { drawCard(CTX, FMT, i, settle(R.cards[i])); }
let LAST = null;
/** Draw the story at T; say whether the frame changed (holds reuse the last capture). */
function frame(T, first) {
  drawAt(CTX, FMT, T);
  const [c, x] = layer("probe", 270, Math.round((270 * D.h) / D.w));
  x.drawImage(canvas, 0, 0, c.width, c.height);
  const px = x.getImageData(0, 0, c.width, c.height).data;
  let same = !first && LAST && LAST.length === px.length;
  if (same) for (let k = 0; k < px.length; k++) if (px[k] !== LAST[k]) { same = false; break; }
  LAST = px;
  return !same;
}
/** Lay out card i at this format and return what doesn't fit. */
function check(i) {
  REPORT = [];
  drawCard(CTX, FMT, i, settle(R.cards[i]));
  const out = [...new Set(REPORT)]; REPORT = null; return out;
}
/** The contact sheet: every card as a 3:4 slide, plus the square summary. */
function sheet() {
  const ctx = CTX, P = PAL.main, F34 = D.formats.xhs, FSQ = D.formats.square, tw = 420, th = (tw * F34.h) / F34.w, gap = 40, per = 5;
  ctx.fillStyle = mixHex(P.ground, isDark(P.ground) ? "#000000" : "#ffffff", 0.3); ctx.fillRect(0, 0, D.w, D.h);
  text(ctx, R.title.includes(R.period) ? R.title : `${R.period} · ${R.title}`, 60, 92, sp.display(52), { color: P.ink });
  text(ctx, D.paletteLabel, 62, 140, sp.caps(22), { color: P.muted });
  const items = R.cards.map((_, i) => [i, F34]);
  items.push([R.cards.length - 1, FSQ]);
  items.forEach(([i, F], k) => {
    const [lc, lx] = layer(`sheet-${F.w}x${F.h}`, F.w, F.h);
    drawCard(lx, F, i, settle(R.cards[i]));
    const col = k % per, row = Math.floor(k / per), x = 60 + col * (tw + gap), y = 190 + row * (th + gap + 50), h = (tw * F.h) / F.w;
    ctx.save(); ctx.shadowColor = "rgba(0,0,0,0.18)"; ctx.shadowBlur = 24; ctx.shadowOffsetY = 8; ctx.fillStyle = "#000"; ctx.fillRect(x, y, tw, h); ctx.restore();
    ctx.drawImage(lc, x, y, tw, h);
    text(ctx, `${R.cards[i].file}${F === FSQ ? " · 1:1" : ""}`, x, y + h + 34, sp.mono(20), { color: P.muted });
  });
}

const ready = (async () => {
  const all = JSON.stringify(R);
  const faces = [`500 40px "Geist"`, `500 40px "Geist Mono"`, `400 40px "Fraunces"`, `italic 400 40px "Fraunces"`, `400 40px "Instrument Serif"`, `italic 400 40px "Instrument Serif"`, `700 40px "Archivo"`, `400 40px "Newsreader"`];
  if (ZH) faces.push(`400 40px "YIN Sans SC"`, `400 40px "YIN Sans SC Black"`, `400 40px "YIN Serif SC"`, `400 40px "YIN Serif SC Bold"`);
  await Promise.all(faces.map((f) => document.fonts.load(f, all + "0123456789%“—·").catch(() => null)));
  await document.fonts.ready;
})();
window.__stage = { ready, still, frame, check, sheet };
