import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DRUM_52, DRUM_COUNT, stepsBetween, scheduleSplitFlap, cellAt, flapAngle, FALL, planScene, splitGrid, prismTurn, plateAngle } from '../../assets/mechanics.mjs';

test('drums turn forward only and wrap', () => {
  assert.equal(stepsBetween(DRUM_52, 'A', 'B'), 1);
  assert.equal(stepsBetween(DRUM_52, 'O', 'D'), DRUM_52.length - 11);   // through P..Z, digits, marks, blank, A..D
  assert.equal(stepsBetween(DRUM_52, 'B', 'B'), 0);
  assert.equal(stepsBetween(DRUM_COUNT, '7', '6'), 1);                   // a countdown tick is one flap
  assert.equal(stepsBetween(DRUM_COUNT, '0', '9'), 1);                   // and 0 wraps to 9
  assert.throws(() => stepsBetween(DRUM_52, 'A', 'é'), /not on the drum/);
});

test('every flap passes the next drum position: no skips, no backward moves', () => {
  const [s] = scheduleSplitFlap([{ from: 'O', to: 'D' }]);
  let i = DRUM_52.indexOf('O');
  for (const ch of s.chars) { i = (i + 1) % DRUM_52.length; assert.equal(ch, DRUM_52[i]); }
  assert.equal(s.chars.at(-1), 'D');
  for (let k = 1; k < s.times.length; k++) assert.ok(s.times[k] > s.times[k - 1]);
});

test('travel time grows with distance, so a change settles in a ripple', () => {
  const sch = scheduleSplitFlap([{ from: ' ', to: 'B', col: 0 }, { from: ' ', to: 'M', col: 0 }, { from: ' ', to: '9', col: 0 }], { stagger: 0 });
  assert.ok(sch[0].end < sch[1].end && sch[1].end < sch[2].end);
  assert.ok(new Set(sch.map((s) => s.end.toFixed(3))).size >= 2);
});

test('a stepper ramp: first and last flaps are slower than the cruise', () => {
  const [s] = scheduleSplitFlap([{ from: ' ', to: 'Z' }], { stagger: 0, cruise: 0.072 });
  const d = s.times.slice(1).map((t, k) => t - s.times[k]);
  const mid = d[Math.floor(d.length / 2)];
  assert.ok(d[0] > mid * 1.2 && d.at(-1) > mid * 1.2);
  assert.ok(Math.abs(mid - 0.072) < 0.072 * 0.06);
});

test('a falling flap reaches the stop, rebounds and rests', () => {
  assert.equal(flapAngle(0), 0);
  assert.ok(flapAngle(FALL * 0.5) < Math.PI / 2);
  assert.ok(Math.abs(flapAngle(FALL) - Math.PI) < 1e-9);
  assert.ok(flapAngle(FALL + 0.011) < Math.PI);                    // rebound
  assert.ok(Math.PI - flapAngle(FALL + 0.2) < 0.01);                // settled
  const [s] = scheduleSplitFlap([{ from: 'A', to: 'C' }]);
  assert.equal(cellAt(s, s.times[0] - 0.01).rest, 'A');
  assert.equal(cellAt(s, s.end + 1).rest, 'C');
});

const dep = { look: 'splitflap', columns: [{ width: 5, label: 'Time' }, { width: 12, label: 'Destination' }, { width: 2, label: 'Plat' }, { width: 10, label: 'Remarks' }], rows: 2,
  pages: [{ rows: [['08:42', 'LISBON', '4', 'ON TIME'], ['09:05', 'PORTO', '2', 'BOARDING']] }, { rows: [['08:42', 'LISBON', '4', 'DEPARTED'], ['09:05', 'PORTO', '2', 'BOARDING']] }] };

test('split-flap: wide tables stack onto two lines in tall frames, one line in wide frames', () => {
  assert.equal(splitGrid(dep, 1920, 1080).lines, 1);
  const g = splitGrid(dep, 1080, 1920);
  assert.equal(g.lines, 2);
  assert.equal(g.displayRows, 4);
  assert.equal(splitGrid({ ...dep, lines: 1 }, 1080, 1920).lines, 1);
});

test('split-flap plan: only changed cells move on a later page, and each page settles before the next', () => {
  const p = planScene(dep, { W: 1920, H: 1080 });
  assert.equal(p.pages.length, 2);
  assert.ok(p.pages[1].changed > 0 && p.pages[1].changed <= 10);
  for (let k = 0; k < p.pages.length; k++) { const nx = p.pages[k + 1]; assert.ok((nx ? nx.start : p.duration) - p.pages[k].settle >= 1.2); }
  assert.ok(p.events.every((e, i) => i === 0 || e.t >= p.events[i - 1].t));
  // one sound per flap
  const flaps = p.scheds.flat().reduce((a, s) => a + s.times.length, 0);
  assert.equal(p.events.filter((e) => e.kind === 'flap').length, flaps);
});

test('slow speed takes longer than real speed', () => {
  assert.ok(planScene(dep, { speed: 'slow' }).pages[0].settle > planScene(dep, { speed: 'real' }).pages[0].settle + 1);
});

test('countdown ticks land within the interval', () => {
  const sc = { look: 'splitflap', columns: [{ width: 2, drum: 'countdown' }, { width: 2, drum: 'countdown' }], rows: 1,
    pages: [{ rows: [['01', '02']] }, { rows: [['01', '01']], tick: true, interval: 1 }, { rows: [['01', '00']], tick: true, interval: 1 }, { rows: [['00', '59']], tick: true }] };
  const p = planScene(sc, {});
  for (const g of p.pages.slice(1, -1)) assert.ok(g.settle - g.start < 1);
  assert.ok(Math.abs(p.pages[2].start - p.pages[1].start - 1) < 1e-9);
});

test('felt: changed lines are pulled first, then pressed in reading order', () => {
  const p = planScene({ look: 'felt', pages: [{ lines: ['SOUP 6', 'TART 5'] }, { lines: ['SOUP 6', 'CAKE 4'] }] }, {});
  const page2 = p.letters.filter((l) => l.t > p.pages[1].start);
  assert.equal(page2.map((l) => l.ch).join(''), 'CAKE4');
  const pulled = p.letters.filter((l) => Number.isFinite(l.off));
  assert.equal(pulled.map((l) => l.ch).join(''), 'TART5');
  assert.ok(Math.max(...pulled.map((l) => l.off)) < Math.min(...page2.map((l) => l.t)));
});

test('tri-vision: turns are 120 degree steps, slow at the ends, in a wave', () => {
  assert.equal(prismTurn(0, 0, 1), 0); assert.equal(prismTurn(1, 0, 1), 1);
  assert.ok(prismTurn(0.5, 0, 1) - prismTurn(0.45, 0, 1) > prismTurn(0.1, 0, 1) - prismTurn(0.05, 0, 1));
  const p = planScene({ look: 'trivision', faces: [{}, {}, {}], pages: [{ face: 0 }, { face: 1 }, { face: 2 }, { face: 0 }] }, { W: 1920, H: 1080 });
  assert.equal(p.turns.length, 3);
  assert.ok(p.n >= 24 && p.cascade > 0);
});

test('enamel: a changed plate is raised before its new plate drops', () => {
  const p = planScene({ look: 'enamel', pages: [{ plates: [{ text: 'A' }, { text: 'B' }] }, { plates: [{ text: 'A' }, { text: 'C' }] }] }, {});
  const b = p.plates.find((q) => q.text === 'B'), c = p.plates.find((q) => q.text === 'C');
  assert.ok(Number.isFinite(b.up) && b.up < c.down);
  assert.equal(plateAngle(c, c.down - 0.01), null);
  assert.ok(plateAngle(c, c.down + 2) < 0.01);
});

test('a message board in a tall frame re-breaks long rows (keeping the author\'s breaks, no lone short words)', async () => {
  const { tallReflow } = await import('../../assets/mechanics.mjs');
  const sc = { look: 'splitflap', columns: [{ width: 11, align: 'center' }], rows: 2, pages: [{ rows: [['HAVE A GOOD'], ['TRIP']] }] };
  const r = tallReflow(sc, 1080, 1920);
  assert.deepEqual(r.pages[0].rows.map((x) => x[0]), ['HAVE A', 'GOOD', 'TRIP']);
  assert.equal(tallReflow(sc, 1920, 1080), sc);                          // wide frames keep the rows as written
});
