// The CLI's exit codes on the failing fixtures. The type-size and contrast runs need Chrome; they skip without it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { findChrome } from '../chrome.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), CLI = join(HERE, '..', 'flipboard.mjs'), FX = join(HERE, 'fixtures');
const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8' });

test('bad input exits 1 and lists every problem', () => {
  const r = run(join(FX, 'bad-drum.json'), '--check');
  assert.equal(r.status, 1); assert.match(r.stderr, /3 problems/);
  assert.equal(run(join(FX, 'too-long.json'), '--check').status, 1);
});

test('a hold too short to read exits 3 before rendering', () => {
  const r = run(join(FX, 'short-hold.json'), '--check');
  assert.equal(r.status, 3); assert.match(r.stderr, /settle/);
});

test('a valid spec passes --check and prints its timeline', () => {
  const r = run(join(FX, 'csv-agenda.json'), '--check');
  assert.equal(r.status, 0, r.stderr); assert.match(r.stdout, /page 2/);
});

const chrome = findChrome();
test('type too small for the frame exits 3 (needs Chrome)', { skip: !chrome && 'no Chrome' }, () => {
  const out = mkdtempSync(join(tmpdir(), 'fb-test-'));
  try { const r = run(join(FX, 'tiny-type.json'), '--check', '--stills', '1', '--out', out); assert.equal(r.status, 3, r.stderr); assert.match(r.stderr, /type size/); }
  finally { rmSync(out, { recursive: true, force: true }); }
});
test('pale ink exits 3 on contrast (needs Chrome)', { skip: !chrome && 'no Chrome' }, () => {
  const out = mkdtempSync(join(tmpdir(), 'fb-test-'));
  try { const r = run(join(FX, 'low-contrast.json'), '--check', '--stills', '1', '--out', out); assert.equal(r.status, 3, r.stderr); assert.match(r.stderr, /contrast/); }
  finally { rmSync(out, { recursive: true, force: true }); }
});
