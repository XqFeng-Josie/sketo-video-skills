import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { normalize, parseCsv, parseText, countdownPages, suggest } from '../spec.mjs';
import { DRUM_52 } from '../../assets/mechanics.mjs';
import { resolvePalette } from '../../assets/palettes.mjs';

const FX = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');
const load = (n) => normalize(JSON.parse(readFileSync(join(FX, n), 'utf8')), FX);

test('CSV: quotes, commas inside quotes, CRLF and BOM', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi"""\r\n'), [['a', 'b'], ['x, y', 'say "hi"']]);
});

test('a long CSV table pages into boards of "rows" rows', () => {
  const r = load('csv-agenda.json');
  assert.deepEqual(r.problems, []);
  const sc = r.film.scenes[0];
  assert.equal(sc.pages.length, 2);
  assert.equal(sc.pages[0].rows.length, 4);
  assert.equal(sc.pages[0].rows[0][1], 'Doors, coffee');
  assert.equal(sc.columns[1].label, 'Session');
});

test('text input: blank lines separate pages', () => {
  assert.deepEqual(parseText('a\nb\n\nc\n'), [['a', 'b'], ['c']]);
  const r = load('text-menu.json');
  assert.deepEqual(r.problems, []);
  assert.equal(r.film.scenes[0].pages.length, 2);
});

test('drum check: characters off the drum are listed with a substitution', () => {
  const r = load('bad-drum.json');
  const drum = r.problems.filter((p) => p.startsWith('drum:'));
  assert.ok(drum.some((p) => p.includes('"Ü"') && p.includes('"U"')), drum.join('\n'));
  assert.ok(drum.some((p) => p.includes('"·"') && p.includes('"-"')));
  assert.ok(drum.some((p) => p.includes('"Ã"') && p.includes('"A"')));
  assert.equal(suggest('é', DRUM_52), 'E');
});

test('fit check: text longer than its column is an error, never a silent cut', () => {
  const r = load('too-long.json');
  assert.ok(r.problems.some((p) => p.startsWith('fit:') && p.includes('PORTO CAMPANHA') === false && p.includes('Porto Campanha')), r.problems.join('\n'));
});

test('unknown fields and options are listed together', () => {
  const r = normalize({ palette: 'neon', camera: 'drone', formats: ['3:2'], scenes: [{ template: 'gallery' }], colour: 1 });
  assert.equal(r.problems.length >= 5, true, r.problems.join('\n'));
});

test('countdown pages borrow across units', () => {
  assert.deepEqual(countdownPages('01:00:01', 2, ['hrs', 'min', 'sec']), [['01', '00', '01'], ['01', '00', '00'], ['00', '59', '59']]);
  const r = normalize({ scenes: [{ template: 'countdown', units: ['min', 'sec'], from: '00:05', to: '00:00' }] });
  assert.deepEqual(r.problems, []);
  const sc = r.film.scenes[0];
  assert.equal(sc.pages.length, 6);
  assert.equal(sc.pages.at(-1).rows[0].join(':'), '00:00');
  assert.ok(sc.pages.slice(1, -1).every((p) => p.tick && p.interval === 1));
});

test('tri-vision takes at most three faces', () => {
  const r = normalize({ scenes: [{ template: 'launch', pages: [['A'], ['B'], ['C'], ['D']] }] });
  assert.ok(r.problems.some((p) => p.includes('three faces')));
  const ok = normalize({ scenes: [{ template: 'launch', loop: true, pages: [['A'], ['B'], ['C']] }] });
  assert.deepEqual(ok.film.scenes[0].pages.map((p) => p.face), [0, 1, 2, 0]);
});

test('enamel plates accept [text, right], "text | right" and objects', () => {
  const r = normalize({ scenes: [{ template: 'schedule', pages: [{ plates: [['Ceremony', '2 PM'], 'Supper | 6 PM', { text: 'Dancing', right: '9 PM' }] }] }] });
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.film.scenes[0].pages[0].plates.map((p) => p.right), ['2 PM', '6 PM', '9 PM']);
});

test('palettes: four light palettes plus night, custom palettes start from a base', () => {
  for (const n of ['ivory', 'rail', 'sage', 'terracotta']) assert.equal(resolvePalette(n).palette.light, true);
  const c = resolvePalette({ base: 'rail', accent: '#335577' }).palette;
  assert.equal(c.accent, '#335577'); assert.equal(c.enamel.header, '#335577');
  assert.throws(() => resolvePalette({ glow: '#fff' }), /unknown colour/);
  assert.throws(() => resolvePalette({ accent: 'red' }), /#rrggbb/);
});

test('brand map returns only spec fields the user could type, and they pass validation', async () => {
  const { fromBrand, BRAND_SUPPORT } = await import('../brand-map.mjs');
  const { withBrand } = await import('../brand.mjs');
  assert.equal(BRAND_SUPPORT, 'accent');
  for (const roles of [{ ground: '#F4EFE6', ink: '#1E2A44', accent: '#C2502E' }, { accent: '#2563EB' }, { ground: '#0A0A0A', accent: '#C6FF3D' }]) {
    const m = fromBrand({ name: 'x', roles });
    assert.deepEqual(Object.keys(m), ['palette']);
    const r = normalize(withBrand({ scenes: [{ template: 'announcement', pages: [['Hello']] }] }, m));
    assert.deepEqual(r.problems, []); assert.equal(r.film.palette.accent, roles.accent);
  }
  // the user's own palette wins
  const r = normalize(withBrand({ palette: 'sage', scenes: [{ template: 'announcement', pages: [['Hi']] }] }, fromBrand({ roles: { accent: '#2563EB' } })));
  assert.equal(r.film.paletteName, 'sage');
});
