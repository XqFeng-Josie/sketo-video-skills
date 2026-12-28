// Puts the scenes on the film's clock: which one is on, how it hands over to the next, and the mark that never leaves.
import { inOut, kit, lerp, outBack, seg } from "./kit.js";
import { SCENES } from "./scenes.js";
import { SCORE, VIA } from "./score.mjs";

const LIN = Float64Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
let K, film, list, px;

function pose(i, u) { // where the mark is, carried over from the scene before
  const s = list[i], m = { ...s.S.mark(u) }; m.color ??= m.on ? K.mark(m.on) : s.S.bg ? K.mark(s.S.bg) : K.look.accent; const was = list[i - 1];
  if (was && (s.via === "open") && u < 0.45) m.w *= Math.max(0.001, outBack(seg(u, 0, 0.4)));
  else if (was && s.via !== "open" && s.via !== "close" && u < 0.5) { const a = was.S.mark(was.L), q = seg(u, 0, 0.48, inOut); if (a.a !== 0 && q < 1) { const far = Math.hypot(m.x - a.x, m.y - a.y), ah = a.h ?? a.w, mh = m.h ?? m.w; m.x = lerp(a.x, m.x, q); m.y = lerp(a.y, m.y, q) - Math.sin(Math.PI * q) * Math.min(150 * K.U, far * 0.28); m.w = lerp(a.w, m.w, q); m.h = lerp(ah, mh, q); m.rot = lerp(a.rot % 90 || 0, (m.rot ?? 0) + (far > 60 * K.U ? 180 : 0), q); m.tick = (a.tick ?? 0) > 0 && far < 4 ? m.tick : (m.tick ?? 0); m.stroke = q < 0.5 ? a.stroke : m.stroke; } }
  return m;
}
function moment(b) { // one instant of the film, into the frame buffer
  const { E, W, H } = K; let i = 0; while (i < list.length - 1 && b >= list[i + 1].from - 1e-9) i++; const s = list[i], u = b - s.from, next = list[i + 1], d = next ? VIA[next.via] : 0, over = next && d && b > next.from - d ? (b - next.from + d) / d : 0; let m = pose(i, u), info = s.S.note?.(u) ?? {}, bg = s.S.bg;
  E.into(E.main);
  if (!over) { if (s.S.cover && i && u < s.S.cover) list[i - 1].S.draw(list[i - 1].L + u); s.S.draw(u); }
  else if (next.via === "reveal") { next.S.draw(b - next.from); s.S.draw(u, { leave: true }); }
  else if (next.via === "blocks") { s.S.draw(u); E.into(E.layers[0]); next.S.draw(b - next.from); E.into(E.main, false); const cell = Math.round(Math.min(W, H) / 18), st = Math.floor(over * 14 + 1e-6) / 14; E.quad({ x: W / 2, y: H / 2, w: W, h: H, tex: E.layers[0], blocks: { x: m.x, y: m.y, size: cell, p: st, color: K.look.accent, shape: K.shape } }); }
  else { const to = next.S.mark(0), open = next.via === "open", at = open ? m : to, e = open ? over ** 2.3 : 1 - over ** 0.62 * (0.4 + 0.6 * over), ah = at.h ?? at.w, w = lerp(at.w, W * 1.002, e), h = lerp(ah, H * 1.002, e), below = open ? s : next, above = open ? next : s; below.S.draw(open ? u : b - next.from); E.into(E.layers[0]); above.S.draw(open ? b - next.from : u); E.into(E.main, false);
    const x = lerp(at.x, W / 2, e), y = lerp(at.y, H / 2, e); E.quad({ x, y, w, h, r: K.corners(w, h, 1 - e), tex: E.layers[0], view: { x, y, z: open ? lerp(1.12, 1, e) : lerp(Math.max(0.09, (at.w / W) * 1.2), 1, e), fill: open ? 1 - seg(over, 0.1, 0.5) : seg(over, 0.72, 1) }, color: open ? K.look.accent : next.S.bg ? K.mark(next.S.bg) : K.look.accent }); m = null; if (!open && over > 0.5) info = { hide: true }; }
  if (m) K.drawMark(m);
  const N = info; if (!N.hide && film.notes) { const color = bg ? K.ink(bg) : "#FFFFFF", plate = N.plate; if (!N.low) { K.note(film.name, "left", "top", { color, plate }); K.note(film.tag, "right", "top", { color, plate }); } if (N.title) K.note(N.title, N.low ? "right" : "left", N.low ? "top" : "bottom", { color, plate }); }
  return m;
}
const beatOf = (f) => { const F = film.beatFrames; if (!F) return f / film.fpb; let i = 0; while (i < F.length - 2 && f >= F[i + 1]) i++; return i + (f - F[i]) / (F[i + 1] - F[i]); };

window.stage = {
  async setup(x) {
    film = x; K = await kit(document.getElementById("c"), film); const words = film.scenes.map((s) => s.p.word).filter(Boolean), room = K.W - 2 * K.mx; K.film.wordSize = words.length ? Math.floor(Math.min(K.tall ? K.W * 0.2 : K.wide ? 250 * K.U : 190 * K.U, ...words.map((w) => (room / (K.measure(w, 1000) + 1270 * K.cap.H)) * 1000))) : 100;
    list = film.scenes.map((s) => { K.scene = s.i; const T = SCORE[s.type].t(s.p, s.L, film.fpb); return { ...s, T, S: SCENES[s.type](s.p, K, T, s.L) }; }); px = new Uint8Array(K.W * K.H * 4); return "ok";
  },
  /** Draw frame f as the average of n moments while the shutter is open. */
  async draw(f, n = 1) { for (let tries = 0; tries < 40; tries++) { K.frameStart(); K.E.start(); for (let k = 0; k < n; k++) { moment(beatOf(f + (n > 1 ? ((k + 0.5) / n) * 0.55 : 0))); K.E.add(1 / n); if (K.misses()) break; } if (!K.misses()) break; await K.load(); } K.E.end(f); return true; },
  async frame(f, n, to) { await stage.draw(f, n); await fetch(to, { method: "POST", body: K.E.read(px) }); return true; },
  mark(f) { K.frameStart(); K.E.start(); const m = moment(beatOf(f)); return m && { x: m.x, y: m.y, w: m.w, h: m.h ?? m.w, a: m.a ?? 1 }; },
  sizes: () => K.sizes,
  /** How much each piece was enlarged at its largest. */
  enlarged: () => Object.fromEntries(K.soften),
  /** Brightness on a coarse grid, to foresee flashing. */
  async grid(f, gw, gh) { await stage.draw(f, 1); K.E.read(px); const { W, H } = K, sum = new Float64Array(gw * gh), c = new Float64Array(gw * gh); for (let y = 1; y < H; y += 4) for (let x = 1; x < W; x += 4) { const o = (y * W + x) * 4, i = Math.floor(((H - 1 - y) * gh) / H) * gw + Math.floor((x * gw) / W); sum[i] += 0.2126 * LIN[px[o]] + 0.7152 * LIN[px[o + 1]] + 0.0722 * LIN[px[o + 2]]; c[i]++; } return Array.from(sum, (v, i) => +(v / c[i]).toFixed(4)); },
};
