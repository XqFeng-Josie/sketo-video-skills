import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { checkSettle, checkTypeSize, checkContrast, checkFill, checkSoundSync } from '../checks.mjs';
import { normalize } from '../spec.mjs';
import { planScene } from '../../assets/mechanics.mjs';
import { PALETTES } from '../../assets/palettes.mjs';
import { contrast } from '../sketo-lint/color.mjs';

const FX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const load = (n) => normalize(JSON.parse(readFileSync(join(FX, n), 'utf8')), FX);

test('settle: a hold shorter than 1.2 s fails and names the page', () => {
  const { film } = load('short-hold.json');
  const e = checkSettle(film.scenes.map((s) => planScene(s, {})));
  assert.equal(e.length, 1); assert.match(e[0], /scene 1 page 1/);
  const ok = load('csv-agenda.json').film;
  assert.deepEqual(checkSettle(ok.scenes.map((s) => planScene(s, {}))), []);
});

test('type size: a flap below 3.2% of the short side fails with a fix', () => {
  const m = { look: 'splitflap', items: [{ role: 'flap', text: 'row 1', capPx: 20 }, { role: 'header', text: 'Results', capPx: 40 }] };
  const e = checkTypeSize(m, 1080, 1920);
  assert.equal(e.length, 1); assert.match(e[0], /lines.*2|fewer/);
  assert.deepEqual(checkTypeSize({ look: 'splitflap', items: [{ role: 'flap', text: 'r', capPx: 40 }] }, 1920, 1080), []);
});

test('contrast: pale ink on a pale flap fails', () => {
  const e = checkContrast({ items: [{ role: 'flap', text: 'r', fg: '#A39A8A', bg: '#D8D2C4' }] });
  assert.equal(e.length, 1); assert.match(e[0], /contrast/);
});

test('every built-in palette passes contrast for every look', () => {
  for (const [n, P] of Object.entries(PALETTES)) {
    const pairs = [[P.flapInk, P.flap, 4.5], [P.accent, P.flap, 4.5], [P.housingInk, P.housing, 3], [P.felt.letter, P.felt.felt, 4.5], [P.enamel.ink, P.enamel.plate, 4.5], [P.enamel.headerInk, P.enamel.header, 3], ...P.tri.faces.map((f, i) => [P.tri.inks[i], f, 4.5])];
    for (const [a, b, need] of pairs) assert.ok(contrast(a, b) >= need, `${n}: ${a} on ${b} is ${contrast(a, b).toFixed(2)}`);
  }
});

test('fill: a board that covers too little of the frame fails', () => {
  assert.equal(checkFill({ look: 'felt', box: { end: [700, 400, 1220, 700], W: 1920, H: 1080 } }).length, 1);
  assert.equal(checkFill({ look: 'felt', box: { end: [80, 100, 1840, 980], W: 1920, H: 1080 } }).length, 0);
});

test('sound sync: bursts heard on time pass; a late track and noise in a hold fail', () => {
  const sr = 48000, n = sr * 4, mk = (at) => { const x = new Float32Array(n); for (const t of at) for (let i = 0; i < 2400; i++) x[Math.round(t * sr) + i] = Math.sin(i * 0.3) * Math.exp(-i / 600); return x; };
  assert.deepEqual(checkSoundSync(mk([1.0, 2.5]), sr, [1.0, 2.5], 30).errors, []);
  assert.equal(checkSoundSync(mk([1.12, 2.62]), sr, [1.0, 2.5], 30).errors.length, 2);
  assert.equal(checkSoundSync(mk([1.0, 3.2]), sr, [1.0], 30, [[1.5, 3.8]]).errors.length, 1);
});
