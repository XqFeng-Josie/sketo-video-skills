// Flip-board mechanics: pure functions shared by the render page and Node (plan, sound, checks).
// Every look follows its real mechanism:
//   split-flap : each cell's drum only turns forward, one flap at a time, through every character
//                between the old and the new one, so cells stop at different times. A stepper
//                motor ramps up, cruises and ramps down; each released flap falls under gravity,
//                hits the stop and rebounds a little.
//   felt       : letters are pulled off and pressed into the felt grooves by hand, one at a time in
//                reading order, with human pauses at word gaps.
//   trivision  : triangular prisms turn in 120 degree steps, fastest mid-change and slow on approach
//                (geared drive with a detent), in a wave across the slats.
//   enamel     : drop-plate indicator: hinged enamel plates are released, swing down, strike the board
//                and settle; changed plates are raised first.

// 52-flap drum (the size of a common modern module). Order matters: it is the order the flaps pass.
export const DRUM_52 = [' ', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...'0123456789', ...".,:-/&!?'+%#$@", '→'];
// 40-flap drum (an older, smaller module): blank, letters, digits, three marks.
export const DRUM_40 = [' ', ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ', ...'0123456789', '.', '-', ':'];
// countdown module: ten digits printed in descending order, so each tick is one flap.
export const DRUM_COUNT = [...'9876543210'];
export const DRUMS = { full: DRUM_52, short: DRUM_40, countdown: DRUM_COUNT };
export const drumOf = (name) => DRUMS[name] ?? DRUM_52;
export const restOf = (name) => (name === 'countdown' ? '0' : ' ');

// speed presets: real is the default (about 14 flaps a second at cruise); slow is a cinematic licence
export const SPEEDS = {
  real: { cruise: 0.072, felt: 0.1, triDur: 0.4, sweep: 1.3, plate: 0.42 },
  slow: { cruise: 0.115, felt: 0.18, triDur: 0.62, sweep: 2.0, plate: 0.62 },
};
export const MIN_HOLD = 1.2;   // seconds every change must stay still before the next one or the end

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function stepsBetween(drum, from, to) {
  const i = drum.indexOf(from), j = drum.indexOf(to);
  if (i < 0 || j < 0) throw new Error(`character not on the drum: ${i < 0 ? from : to}`);
  return (j - i + drum.length) % drum.length;
}

// Stepper ramp: the interval between flap releases for flap k of n (seconds).
// Starts slow, reaches cruise within ~4 flaps, slows for the last 2 so the stop is clean.
export function flapInterval(k, n, cruise) {
  const up = Math.min(1, (k + 1) / 4), down = Math.min(1, (n - k) / 2.2);
  const f = Math.min(up, down);
  return cruise * (1 + 0.85 * (1 - f) * (1 - f));
}

// Schedule every cell's flaps for one change of message.
// cells: [{ from, to, col, row, drum }]; returns per cell { times: [release times], chars: [char after each flap] }.
export function scheduleSplitFlap(cells, { drum = DRUM_52, t0 = 0, cruise = 0.072, stagger = 0.12, wave = 0.016, seed = 7 } = {}) {
  const r = rng(seed);
  return cells.map((c) => {
    const d = c.drum ?? drum, n = stepsBetween(d, c.from, c.to);
    const speed = 1 + (r() - 0.5) * 0.08;                  // motor and friction tolerance, +-4%
    let t = t0 + r() * stagger + (c.col ?? 0) * wave + (c.row ?? 0) * wave * 0.6;
    const times = [], chars = [];
    let idx = d.indexOf(c.from);
    for (let k = 0; k < n; k++) {
      t += flapInterval(k, n, cruise * speed);
      idx = (idx + 1) % d.length;
      times.push(t); chars.push(d[idx]);
    }
    return { ...c, n, times, chars, end: times.length ? times[times.length - 1] + FALL + 0.06 : t0 };
  });
}

// One flap's fall: angle in radians from 0 (upright, top half showing) to PI (resting on the lower
// half), as a function of seconds since release. Gravity on a hinged half-flap that is released just
// past top dead centre, then a damped rebound off the stop.
export const FALL = 0.052;
export function flapAngle(dt) {
  if (dt <= 0) return 0;
  if (dt < FALL) { const u = dt / FALL; return Math.PI * (0.06 * u + 0.94 * u * u); }
  const s = dt - FALL, amp = 0.16 * Math.exp(-s / 0.018);
  return Math.PI - Math.abs(amp * Math.sin(s * Math.PI / 0.022));
}
// Whole-cell state at time t: current resting character, and the falling flap (if any).
export function cellAt(sched, t) {
  const { times, chars, from } = sched;
  let k = 0; while (k < times.length && times[k] <= t) k++;
  if (k === 0) return { rest: from, falling: null };
  const prev = k >= 2 ? chars[k - 2] : from;
  const dt = t - times[k - 1];
  if (dt < FALL + 0.09) return { rest: chars[k - 1], under: prev, falling: { angle: flapAngle(dt), front: prev, back: chars[k - 1], dt } };
  return { rest: chars[k - 1], falling: null };
}

// Tri-vision: rotation progress 0..1 for a 120 degree step that started at t0 and lasts dur.
// Speed peaks mid-change and is lowest approaching the new face (geared drive, detent).
export function prismTurn(t, t0, dur = 0.8) {
  const u = Math.min(1, Math.max(0, (t - t0) / dur));
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

// Felt board: hand-placement times for letters in reading order.
export function scheduleFelt(lines, { t0 = 0.3, per = 0.14, gap = 0.22, line = 0.35, seed = 11 } = {}) {
  const r = rng(seed), out = []; let t = t0;
  lines.forEach((ln, row) => {
    if (ln == null) return;
    [...ln].forEach((ch, col) => {
      if (ch === ' ') { t += gap * (0.7 + r() * 0.6); return; }
      t += per * (0.75 + r() * 0.6);
      out.push({ ch, row, col, t, tilt: (r() - 0.5) * 2.4 + (r() < 0.08 ? (r() - 0.5) * 5 : 0), dy: (r() - 0.5) * 0.06 });
    });
    t += line;
  });
  return out;
}

// ------------------------------------------------------------------ split-flap grid
// The board's cell grid for one format. Each entry (table row) takes one line, or two lines when the
// columns don't fit the frame at a readable size (tall formats): the columns are split into two lines
// and the second line is indented under the second column.
export const SPLIT = { side: 0.75, fieldGap: 0.42, aspect: 1.42, rowPitch: 1.1, pairPitch: 1.04, fitW: 0.88, fitH: 0.84, capPerCw: 0.87, minCap: 0.034 };
export function splitGrid(scene, W, H) {
  const cols = scene.columns, short = Math.min(W, H);
  const lineW = (cs) => cs.reduce((a, c) => a + c.width, 0) + (cs.length - 1) * SPLIT.fieldGap;
  const one = lineW(cols) + SPLIT.side * 2;
  const cwMin = (SPLIT.minCap * short) / SPLIT.capPerCw;
  let lineOf = cols.map(() => 0), indent = 0, lines = 1;
  // a short board (one to three rows) in a tall frame also stacks, so its cells can be bigger
  const tallShort = H > W * 1.2 && scene.rows <= 3 && cols.length >= 2;
  if (scene.lines !== 1 && cols.length > 1 && (scene.lines === 2 || tallShort || (W * SPLIT.fitW) / one < cwMin)) {
    let best = null;
    for (let k = 1; k < cols.length; k++) {
      const a = lineW(cols.slice(0, k)), b = lineW(cols.slice(k)), ind = cols[0].width + SPLIT.fieldGap;
      const useInd = b + ind <= a ? ind : 0, w = Math.max(a, b + useInd);
      if (!best || w < best.w) best = { k, w, ind: useInd };
    }
    lineOf = cols.map((_, i) => (i < best.k ? 0 : 1)); indent = best.ind; lines = 2;
  }
  // x position of each column in cell units from the left window edge
  const x = []; const cur = [0, indent];
  cols.forEach((c, i) => { const l = lineOf[i]; x.push(cur[l]); cur[l] += c.width + SPLIT.fieldGap; });
  const width = Math.max(...cur.map((v, l) => (cur[l] > (l ? indent : 0) ? v - SPLIT.fieldGap : 0)));
  const cells = [];
  for (let e = 0; e < scene.rows; e++) cols.forEach((c, fi) => {
    for (let k = 0; k < c.width; k++) cells.push({ fi, k, entry: e, line: lineOf[fi], row: e * lines + lineOf[fi], col: x[fi] + k, drum: c.drum ?? scene.drum ?? 'full' });
  });
  // a one-entry board stacked onto two lines paints the second line's labels between the lines
  const labels2 = lines === 2 && scene.rows === 1 && cols.some((c, i) => lineOf[i] === 1 && c.label);
  return { lines, lineOf, x, width, cells, displayRows: scene.rows * lines, pair: SPLIT.pairPitch + (labels2 ? 0.42 : 0), labels2 };
}

// Text in one cell on one page.
export function cellText(scene, page, cell) {
  const c = scene.columns[cell.fi], raw = String(page.rows?.[cell.entry]?.[cell.fi] ?? '').toUpperCase();
  const lead = c.align === 'right' ? c.width - raw.length : c.align === 'center' ? Math.floor((c.width - raw.length) / 2) : 0;
  const pad = (' '.repeat(Math.max(0, lead)) + raw).padEnd(c.width);
  const ch = pad[cell.k] ?? ' ';
  return ch === ' ' ? restOf(cell.drum) : ch;
}

// default hold after a change: time to read what changed
// (2.2 s at most mid-film: a longer still reads as a frozen picture; only the film's last page holds longer)
export function autoHold(changed, last) { return last ? 3.2 : Math.min(2.2, Math.max(1.8, 1.4 + changed * 0.02)); }

// ------------------------------------------------------------------ plans
// planScene(scene, { W, H, speed }) -> { duration, pages: [{ start, settle, hold, tick }], events, ... }
// Events: { t, kind: 'flap'|'press'|'pull'|'detent'|'motor'|'clank'|'lift', pan, v, dur? } in scene seconds.
export function planScene(scene, { W = 1920, H = 1080, speed = 'real' } = {}) {
  const sp = SPEEDS[speed] ?? SPEEDS.real;
  if (scene.look === 'felt') return planFelt(scene, sp);
  if (scene.look === 'trivision') return planTri(scene, sp, W, H);
  if (scene.look === 'enamel') return planEnamel(scene, sp);
  return planSplit(scene, sp, W, H);
}

// A one-column message board (an announcement) in a tall frame: each row that is longer than the best
// width breaks once more at its spaces (the author's own breaks are kept), so the cells can be bigger.
export function tallReflow(scene, W, H) {
  if (!(H > W * 1.05) || scene.columns.length !== 1 || scene.reflow === false || scene.columns[0].drum === 'countdown') return scene;
  const wrap = (row, w) => { const out = []; let cur = ''; for (const word of row.split(/\s+/).filter(Boolean)) { if (!cur) cur = word; else if ((cur + ' ' + word).length <= w) cur += ' ' + word; else { out.push(cur); cur = word; } } if (cur) out.push(cur); return out.length ? out : ['']; };
  const rowsOf = (p, w) => p.rows.flatMap((r) => (String(r[0] ?? '').length > w ? wrap(String(r[0]), w) : [String(r[0] ?? '')]));
  const words = scene.pages.flatMap((p) => p.rows.flatMap((r) => String(r[0] ?? '').split(/\s+/))), minW = Math.max(1, ...words.map((x) => x.length));
  const size = (w, n) => Math.min((W * SPLIT.fitW) / (w + SPLIT.side * 2), (H * SPLIT.fitH) / (n * SPLIT.rowPitch * SPLIT.aspect + 1));
  let best = { w: scene.columns[0].width, n: scene.rows }; best.s = size(best.w, best.n);
  for (let w = minW; w < scene.columns[0].width; w++) { const n = Math.max(...scene.pages.map((p) => rowsOf(p, w).length)); if (n > 6) continue;
    // never leave a lone one- or two-letter word on a line of its own
    if (scene.pages.some((p) => p.rows.some((r) => String(r[0] ?? '').length > w && wrap(String(r[0]), w).some((l) => l.length <= 2)))) continue; const sz = size(w, n); if (sz > best.s * 1.08) best = { w, n, s: sz }; }
  if (best.w === scene.columns[0].width) return scene;
  return { ...scene, columns: [{ ...scene.columns[0], width: best.w }], rows: best.n, pages: scene.pages.map((p) => ({ ...p, rows: rowsOf(p, best.w).map((r) => [r]) })) };
}

function planSplit(scene0, sp, W, H) {
  const scene = tallReflow(scene0, W, H);
  const grid = splitGrid(scene, W, H), cells = grid.cells;
  let state = cells.map((c) => restOf(c.drum));
  const scheds = cells.map(() => []), pages = [], events = [];
  const maxCol = Math.max(1, ...cells.map((c) => c.col));
  let t = scene.lead ?? 0.6;
  scene.pages.forEach((pg, pi) => {
    const target = cells.map((c) => cellText(scene, pg, c));
    const changing = cells.map((c, i) => ({ i, from: state[i], to: target[i], col: c.col, row: c.row, drum: drumOf(c.drum) })).filter((c) => c.from !== c.to);
    const sch = scheduleSplitFlap(changing, { t0: t, cruise: (scene.cruise ?? sp.cruise), seed: 31 + pi, wave: scene.wave ?? 0.016, stagger: pg.tick ? 0.03 : 0.12 });
    let settle = t;
    for (const sc of sch) { scheds[sc.i].push(sc); settle = Math.max(settle, sc.end); for (const tt of sc.times) events.push({ t: tt + FALL, kind: 'flap', pan: (cells[sc.i].col / maxCol) * 1.6 - 0.8, v: 0.75 + 0.25 * Math.sin(sc.i * 7.3 + tt * 13) }); }
    const last = !!scene.final && pi === scene.pages.length - 1;
    const hold = pg.hold ?? autoHold(changing.length, last);
    pages.push({ start: t, settle, hold, tick: !!pg.tick, interval: pg.interval, changed: changing.length, first: sch.length ? Math.min(...sch.map((s) => s.times[0] ?? Infinity)) + FALL : null });
    t = pg.tick && pg.interval ? t + pg.interval : settle + hold;
    state = target;
  });
  events.sort((a, b) => a.t - b.t);
  return { look: 'splitflap', duration: t, pages, events, grid, scheds, scene };
}

function planFelt(scene, sp) {
  const slots = Math.max(...scene.pages.map((p) => p.lines.length));
  const placed = [];                      // every letter ever placed, with its on/off times
  let cur = new Array(slots).fill(null);  // text per slot
  let curLetters = new Array(slots).fill(null).map(() => []);
  const pages = [], events = [], r = rng(5);
  let t = scene.lead ?? 0.6;
  scene.pages.forEach((pg, pi) => {
    const off = Math.floor((slots - pg.lines.length) / 2), next = new Array(slots).fill(null);
    pg.lines.forEach((l, i) => { next[off + i] = l.toUpperCase(); });
    const changed = [];
    for (let s = 0; s < slots; s++) if ((cur[s] ?? '') !== (next[s] ?? '')) changed.push(s);
    // pull the old letters of changed lines, last first, quickly
    let tt = t; const pullStart = t;
    for (const s of [...changed].reverse()) for (const L of [...curLetters[s]].reverse()) { tt += sp.felt * 0.42 * (0.8 + r() * 0.4); L.off = tt; events.push({ t: tt, kind: 'pull', pan: 0, v: 0.55 }); }
    if (tt > pullStart) tt += 0.35;
    const lines = new Array(slots).fill(null); for (const s of changed) lines[s] = next[s];
    const sch = scheduleFelt(lines, { t0: tt, per: sp.felt, seed: 11 + pi });
    for (const s of changed) curLetters[s] = [];
    for (const L of sch) { const o = { ...L, slot: L.row, off: Infinity }; placed.push(o); curLetters[L.row].push(o); events.push({ t: L.t + 0.11, kind: 'press', pan: 0, v: 0.8 }); }
    const settle = (sch.length ? sch[sch.length - 1].t + 0.3 : tt);
    const last = !!scene.final && pi === scene.pages.length - 1, hold = pg.hold ?? autoHold(sch.length, last);
    pages.push({ start: t, settle, hold, changed: sch.length, first: events.find((e) => e.t >= t)?.t ?? null });
    t = settle + hold; cur = next;
  });
  events.sort((a, b) => a.t - b.t);
  return { look: 'felt', duration: t, pages, events, slots, letters: placed, texts: scene.pages.map((p) => p.lines) };
}

// slats: about 3% of the sign's long side each (a real sign has 30-40 aluminium prisms); the wave
// sweeps the sign in a fixed time, so each prism turns quickly and only a narrow band is mid-turn
export const triSlats = (W, H) => (W > H * 1.5 ? 32 : W >= H ? 26 : 22);
function planTri(scene, sp, W, H) {
  const n = scene.slats ?? triSlats(W, H), dur = scene.turn ?? sp.triDur, cascade = scene.cascade ?? sp.sweep / (n - 1);
  const order = scene.pages.map((p) => p.face), pages = [], events = [], turns = [];
  let t = scene.lead ?? 0, face = order[0];
  pages.push({ start: 0, settle: 0, hold: scene.pages[0].hold ?? 2.4, changed: 0, first: null, face });
  t = scene.pages[0].hold ?? 2.4;
  for (let pi = 1; pi < order.length; pi++) {
    const steps = ((order[pi] - face) % 3 + 3) % 3 || 3;
    const t0 = t;
    for (let s = 0; s < steps; s++) turns.push({ t0: t0 + s * dur * 0.92, dur });
    const travel = (steps - 1) * dur * 0.92 + dur;
    events.push({ t: t0, kind: 'motor', dur: travel + (n - 1) * cascade, v: 0.9 });
    for (let s = 0; s < steps; s++) for (let i = 0; i < n; i++) events.push({ t: t0 + s * dur * 0.92 + dur * 0.97 + i * cascade, kind: 'detent', pan: (i / (n - 1)) * 1.6 - 0.8, v: 0.5 });
    const settle = t0 + travel + (n - 1) * cascade + 0.05, last = !!scene.final && pi === order.length - 1;
    const hold = scene.pages[pi].hold ?? (last ? 3.2 : 2.4);
    pages.push({ start: t0, settle, hold, changed: n, first: t0, face: order[pi] });
    t = settle + hold; face = order[pi];
  }
  events.sort((a, b) => a.t - b.t);
  return { look: 'trivision', duration: t, pages, events, turns, n, cascade, start: order[0] };
}

function planEnamel(scene, sp) {
  const slots = Math.max(...scene.pages.map((p) => p.plates.length));
  const plates = [];                          // { slot, text, right, down, up }
  let cur = new Array(slots).fill(null);
  const pages = [], events = [];
  let t = scene.lead ?? 0.6;
  scene.pages.forEach((pg, pi) => {
    const next = new Array(slots).fill(null); pg.plates.forEach((p, i) => { next[i] = p; });
    const key = (p) => (p ? `${p.text}|${p.right ?? ''}` : '');
    const changed = []; for (let s = 0; s < slots; s++) if (key(cur[s]) !== key(next[s])) changed.push(s);
    let tt = t;
    const raising = changed.filter((s) => cur[s]);
    raising.forEach((s, i) => { const p = plates.findLast((q) => q.slot === s && q.up === Infinity); p.up = tt + i * 0.12; events.push({ t: p.up + 0.05, kind: 'lift', pan: 0, v: 0.6 }); });
    if (raising.length) tt += (raising.length - 1) * 0.12 + 0.55;
    let k = 0;
    for (const s of changed) {
      if (!next[s]) continue;
      const down = tt + k * sp.plate; k++;
      plates.push({ slot: s, text: next[s].text, right: next[s].right ?? '', down, up: Infinity });
      for (const [dt, v] of [[0.2, 1], [0.39, 0.38], [0.52, 0.14]]) events.push({ t: down + dt, kind: 'clank', pan: 0, v });
    }
    const settle = k ? tt + (k - 1) * sp.plate + 0.9 : tt;
    const last = !!scene.final && pi === scene.pages.length - 1, hold = pg.hold ?? autoHold(k * 8, last);
    pages.push({ start: t, settle, hold, changed: changed.length, first: k ? tt + 0.2 : null });
    t = settle + hold; cur = next;
  });
  events.sort((a, b) => a.t - b.t);
  return { look: 'enamel', duration: t, pages, events, slots, plates };
}

// angle of a drop plate at time t (0 = hanging flat on the board, PI/2 = horizontal toward the viewer)
export function plateAngle(p, t) {
  if (t < p.down) return null;                       // not yet released: held up, edge-on (hidden)
  if (t >= p.up) { const u = (t - p.up) / 0.3; return u >= 1 ? null : (Math.PI / 2) * Math.min(1, u * u * (3 - 2 * u)); }
  const dt = t - p.down;
  if (dt < 0.2) { const u = dt / 0.2; return (Math.PI / 2) * (1 - u * u); }
  const s = dt - 0.2; return 0.42 * Math.exp(-s / 0.09) * Math.abs(Math.sin(s * Math.PI / 0.19));
}
