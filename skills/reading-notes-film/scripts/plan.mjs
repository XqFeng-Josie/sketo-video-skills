// Time the beats and move the camera, from the geometry the page renderer measured (report()).
// Pure: compose() output + report + format (+ narration clip lengths) → a timed scene.
import { FORMATS } from "./spec.mjs";

export const PW = 1100, PH = 1700;
const PACE = { slow: 1.25, normal: 1, brisk: 0.82 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const union = (bs) => { const v = bs.filter(Boolean); return v.length ? { x0: Math.min(...v.map((b) => b.x0)), y0: Math.min(...v.map((b) => b.y0)), x1: Math.max(...v.map((b) => b.x1)), y1: Math.max(...v.map((b) => b.y1)) } : null; };
const pad = (b, p) => b && { x0: b.x0 - p, y0: b.y0 - p, x1: b.x1 + p, y1: b.y1 + p };

/** The part of the desk a camera sees (world units). */
export function view(cam, W, H) { return { x0: cam.x - W / 2 / cam.z, x1: cam.x + W / 2 / cam.z, y0: cam.y - H / 2 / cam.z, y1: cam.y + H / 2 / cam.z }; }
export const inside = (b, v, tol = 0) => b.x0 >= v.x0 - tol && b.x1 <= v.x1 + tol && b.y0 >= v.y0 - tol && b.y1 <= v.y1 + tol;

/** Hero size of the type: about 4.8% of the frame's short side for the passage's body size. */
export function heroZoom(size, W, H) { return (0.048 * Math.min(W, H)) / size; }

export function plan({ spec, format, composed, report, voice = null }) {
  const [W, H] = FORMATS[format];
  const portrait = format !== "16:9";
  const k = PACE[spec.pace] ?? 1;
  const pages = new Map(report.pages.map((p) => [`${p.spread}-${p.side}`, p]));
  const markGeo = new Map(report.pages.flatMap((p) => p.marks.map((m) => [m.id, { ...m, page: p }])));
  const timing = new Map(); // mark id -> {t0, t1}
  const extra = new Map(); // mark id -> fields to merge (card stamps)
  const cam = [], turns = [], sounds = [], framing = [], voiceAt = [], shots = [];
  let t = 0;
  const rotFor = (si) => [-1.1, 0.8, -0.5, 1.0, -0.8][si % 5];
  // keep a zoomed-in camera over the book: no strip of desk at the top or bottom when the page can fill it
  const clampCam = (c) => {
    const hh = H / 2 / c.z, hw = W / 2 / c.z;
    let { x, y } = c;
    if (2 * hh < PH + 60) y = clamp(y, hh - 30, PH + 30 - hh);
    if (2 * hw < 2 * PW + 60) x = clamp(x, -PW - 30 + hw, PW + 30 - hw);
    return { ...c, x, y };
  };
  const fit = (box, si, fillW = 0.86, fillH = 0.8, zMax = 9) => {
    const z = Math.min(zMax, (W * fillW) / (box.x1 - box.x0), (H * fillH) / (box.y1 - box.y0));
    return clampCam({ x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, z, rot: rotFor(si) });
  };
  const pageBox = (side) => (side === "left" ? { x0: -PW, x1: 0, y0: 0, y1: PH } : { x0: 0, x1: PW, y0: 0, y1: PH });
  const wide = (si) => (portrait ? fit(pad(pageBox("right"), 50), si, 1, 1) : fit({ x0: -PW - 60, x1: PW + 60, y0: -50, y1: PH + 50 }, si, 1, 1));
  const key = (c, at, ease) => { cam.push({ t: Math.round(at * 1000) / 1000, x: c.x, y: c.y, z: c.z, rot: c.rot ?? 0, ...(ease ? { ease } : {}) }); };
  const drift = (c, f = 1.03, dx = 8) => ({ ...c, z: c.z * f, x: c.x + dx });
  const set = (id, t0, t1) => { if (id && markGeo.has(id)) timing.set(id, { t0, t1 }); };
  const natural = (id, d = 1) => markGeo.get(id)?.natural ?? d;
  let current = null;
  const moveTo = (c, dur) => { if (current) key(current, t); key(c, t + dur); current = c; t += dur; };

  const turnTo = (from, to) => {
    const w = wide(to);
    moveTo(drift(w, 0.98, 0), 0.7);
    const t0 = t + 0.05, t1 = t0 + 1.4 * Math.sqrt(k);
    turns.push({ t0, t1, from, to });
    sounds.push({ kind: "turn", t0, t1 });
    key(current, t0); current = { ...w, rot: rotFor(to) }; key(current, t1);
    t = t1 + 0.1;
  };

  let spreadNow = 0;
  const beats = composed.beats;
  beats.forEach((b, bi) => {
    if (b.spread !== spreadNow && b.type !== "open") { turnTo(spreadNow, b.spread); spreadNow = b.spread; }
    const pg = (side) => pages.get(`${b.spread}-${side}`);
    if (b.type === "open") {
      const tp = pg("right");
      const c0 = portrait ? fit(pad(pageBox("right"), 40), 0, 1, 1) : fit({ x0: -330, x1: PW + 330, y0: -40, y1: PH + 40 }, 0, 1, 1);
      current = { ...c0, z: c0.z * 0.94 }; key(current, 0);
      const ex = markGeo.get("exlibris");
      t = 0.9;
      if (ex) { const d = clamp(natural("exlibris") * k, 1.2, 2.6); set("exlibris", t, t + d); sounds.push({ kind: "write", t0: t, t1: t + d, tool: ex.page ? "pencil" : "pencil" }); t += d; }
      t += 1.0 * k;
      key({ ...c0, z: c0.z * 1.01 }, t); current = { ...c0, z: c0.z * 1.01 };
      void tp;
      shots.push({ t: t - 0.3, what: "title page" });
    } else if (b.type === "contents") {
      const p = pg("right");
      const c0 = portrait ? fit(pad(pageBox("right"), 40), 0, 1, 1) : fit({ x0: -100, x1: PW + 100, y0: -40, y1: PH + 40 }, 0, 1, 1);
      current = { ...c0, z: c0.z * 0.97 }; key(current, 0); t = 0.8;
      for (const id of b.ticks) { set(id, t, t + 0.28); sounds.push({ kind: "tick", t0: t, t1: t + 0.28 }); t += 0.36 * k; }
      t += 0.4;
      if (b.fav) {
        const g = markGeo.get(b.fav);
        const target = fit(pad(union([g?.world, markGeo.get(b.favNote)?.world]) ?? pageBox("right"), 120), 0, 0.9, 0.7, heroZoom(46, W, H) * 1.1);
        moveTo(target, 1.2);
        set(b.fav, t, t + 0.8); sounds.push({ kind: "write", t0: t, t1: t + 0.8 }); t += 1.0;
        if (b.favNote) { const d = clamp(natural(b.favNote) * k, 1.4, 3.2); set(b.favNote, t, t + d); sounds.push({ kind: "write", t0: t, t1: t + d }); t += d; }
        t += 1.2 * k; key(drift(current), t); current = drift(current);
      } else { t += 1.5; key(drift(c0), t); current = drift(c0); }
      shots.push({ t: t - 0.3, what: "contents" });
      void p;
    } else if (b.type === "card") {
      // book-club: the library card slides onto the page and the club's own stamp lands on it
      const cg = markGeo.get("card");
      moveTo(fit(pad(cg.world, 80), b.spread, 0.9, 0.86, heroZoom(31, W, H) * 0.9), 1.1);
      set("card", t, t + 0.6); sounds.push({ kind: "slide", t0: t, t1: t + 0.6 });
      const at = t + 1.3;
      extra.set("card", { memoAt: at }); sounds.push({ kind: "stamp", t0: at, t1: at + 0.1 });
      t = at + 1.8;
      const d = drift(current, 1.02, 4); key(d, t); current = d;
      shots.push({ t: t - 0.2, what: "card" });
    } else if (b.type === "passage") {
      const p = pg(b.side);
      if (!current) { current = portrait ? fit(pad(pageBox(b.side), 40), b.spread, 1, 1) : wide(b.spread); key(current, 0); t = 0.5; }
      const ids = p.marks.filter((m) => m.passage === b.passage).map((m) => m.id);
      const main = ids.find((id) => id.endsWith("-mark")), under = ids.find((id) => id.endsWith("-under")), word = ids.find((id) => id.endsWith("-word")), note = ids.find((id) => id.endsWith("-note")), tab = ids.find((id) => id.endsWith("-tab"));
      const mg = markGeo.get(main);
      const size = p.size ?? 31;
      const zMax = Math.max(heroZoom(size, W, H), 0.6);
      const qBox = union([mg?.world, markGeo.get(main)?.worldMark, p.worldHead]);
      const nBox = note ? markGeo.get(note)?.world : null;
      const both = union([qBox, nBox]);
      const heroQ = fit(pad(qBox ?? pageBox(b.side), 50), b.spread, portrait ? 0.9 : 0.8, 0.7, zMax);
      const heroBoth = both ? fit(pad(both, 50), b.spread, 0.9, 0.78, zMax) : heroQ;
      const useBoth = heroBoth.z >= heroQ.z * 0.86;
      let hero = useBoth ? heroBoth : heroQ;
      if (b.solo && portrait) {
        // one line: the whole page, its top a little below the frame's top, the credit on the desk below
        const z = Math.min(W / (PW + 80), (H * 0.9) / PH);
        hero = { x: PW / 2, y: (H / 2 - (format === "9:16" ? 120 : 40)) / z, z, rot: 0.6 };
        if (!cam.length || cam.length === 1) { cam.length = 0; current = { ...hero, z: hero.z * 0.9, y: hero.y + 60, rot: -0.4 }; key(current, 0); }
      }
      moveTo(hero, (bi > 0 && beats[bi - 1].spread === b.spread && beats[bi - 1].type === "passage" ? 1.3 : 1.1) * Math.sqrt(k));
      if (tab) { set(tab, t - 0.3, t); sounds.push({ kind: "tab", t0: t - 0.3, t1: t }); }
      t += 0.15;
      const words = Number(b.words) || 0; void words;
      const clip = voice?.clips?.find((c) => c.id === b.passage);
      const nat = natural(main, 2) * k;
      const montage = spec.template === "year"; // a year film moves faster: many books, one passage each
      let dur = clamp(nat * 0.85, 1.2, montage ? 3.4 : 4.6);
      if (clip) { dur = Math.max(dur * 0.8, clip.duration - 0.2); voiceAt.push({ id: clip.id, file: clip.file, t }); }
      const markStart = t;
      set(main, t, t + dur);
      sounds.push({ kind: mg?.type === "highlight" ? "felt" : "write", t0: t, t1: t + dur, tool: spec.tool });
      t += dur;
      framing.push({ passage: b.passage, t: markStart + dur * 0.5, cam: { ...hero }, box: qBox, size });
      if (under) { set(under, t + 0.1, t + 0.1 + clamp(natural(under) * k, 0.6, 1.6)); t += 0.2 + clamp(natural(under) * k, 0.6, 1.6); }
      if (word) { set(word, t + 0.15, t + 0.85); sounds.push({ kind: "write", t0: t + 0.15, t1: t + 0.85 }); t += 1.0; }
      // reading time: about 4.6 words or 7 字 a second from the mark's start
      const read = (spec.lang === "zh" ? (b.units ?? 0) / 8 : (b.units ?? 0) / 5.2) * k;
      // with the note in the same shot it is written while the passage is still being read
      const readEnd = Math.max(markStart + read, clip ? voiceAt.at(-1).t + clip.duration + 0.2 : 0);
      if (!(note && useBoth)) t = Math.max(t, readEnd);
      if (note) {
        t += 0.15;
        if (!useBoth && nBox) {
          const pan = fit(pad(union([nBox, qBox && { ...qBox, x0: (qBox.x0 + qBox.x1) / 2 - 1, x1: (qBox.x0 + qBox.x1) / 2 + 1 }]), 60), b.spread, 0.9, 0.78, hero.z);
          moveTo({ ...pan, z: Math.min(pan.z, hero.z) }, 0.9); t -= 0.5;
        }
        const d = clamp(natural(note) * k * 0.85, 1.2, montage ? 2.3 : 3.0);
        set(note, t, t + d); sounds.push({ kind: "write", t0: t, t1: t + d, tool: spec.tool === "pen" ? "pen" : "pencil" });
        framing.push({ passage: b.passage, t: t + d * 0.6, cam: { ...current }, box: nBox, size: null, note: true });
        t += d;
      }
      t = Math.max(t, readEnd);
      t += (b.hold ?? (montage ? 0.5 : 0.8)) * k;
      // after a pan to the note, ease back to show the passage and the note together
      let end = drift(current, 1.05, 14);
      if (note && !useBoth && nBox) end = heroBoth.z >= heroQ.z * 0.8 ? { ...heroBoth, z: Math.min(heroBoth.z, current.z) } : drift(heroQ, 0.97, 0);
      key(end, t + (note && !useBoth ? 0.6 : 0)); current = end;
      if (note && !useBoth) t += 0.6;
      shots.push({ t: t - 0.15, what: b.passage });
    } else if (b.type === "close") {
      const c0 = portrait ? fit(pad(pageBox("right"), 40), b.spread, 1, 1) : fit({ x0: -160, x1: PW + 160, y0: -40, y1: PH + 40 }, b.spread, 1, 1);
      moveTo(c0, 1.0);
      t += 0.5;
      if (markGeo.has("signature")) { const d = clamp(natural("signature") * k, 0.7, 1.6); set("signature", t, t + d); sounds.push({ kind: "write", t0: t, t1: t + d }); t += d; }
      const hold = 2.6;
      key(drift(current, 1.02, 0), t + hold, "linear"); current = drift(current, 1.02, 0);
      t += hold;
      shots.push({ t: t - 0.3, what: "colophon" });
    }
  });
  if (composed.credit) composed.credit.t0 = composed.credit.t0 ?? 0.6;
  const duration = Math.round(t * 100) / 100;
  // apply timings
  const spreads = composed.spreads.map((sp) => Object.fromEntries(["left", "right"].map((side) => [side, sp[side] && { ...sp[side], marks: (sp[side].marks ?? []).map((m) => {
    const tm = timing.get(m.id);
    const base = tm ? { ...m, t0: tm.t0, t1: m.type === "tab" || m.type === "card" ? undefined : tm.t1 } : { ...m, t0: m.type === "tab" || m.type === "card" ? -1 : 1e9 };
    return { ...base, ...(extra.get(m.id) ?? {}) };
  }) }])));
  // A mark that was never timed (shouldn't happen) stays undrawn; the checks list it.
  const untimed = composed.spreads.flatMap((sp) => ["left", "right"].flatMap((s) => (sp[s]?.marks ?? []).filter((m) => !timing.has(m.id) && m.type !== "tab" && m.type !== "card").map((m) => m.id)));
  return { duration, camera: dedupe(cam), turns, spreads, credit: composed.credit, sounds, framing, voiceAt, shots, finalHold: 2.4, untimed, W, H };
}
function dedupe(keys) {
  const out = [];
  for (const k of keys.sort((a, b) => a.t - b.t)) { if (out.length && Math.abs(out.at(-1).t - k.t) < 1e-3) out[out.length - 1] = k; else out.push(k); }
  // never hold a dead still: a held camera keeps creeping in, about 1% a second
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i];
    if (b.t - a.t > 1.2 && Math.abs(a.x - b.x) < 2 && Math.abs(a.y - b.y) < 2 && Math.abs(a.z / b.z - 1) < 0.005) out[i] = { ...b, z: b.z * (1 + 0.02 * (b.t - a.t)), ease: "linear" };
  }
  return out;
}
