// film.json -> a normalised film, listing every problem in plain words (exit 1).
// Inputs can be written in the spec, read from a CSV file (tables page automatically) or from a text
// file (blank lines separate pages).
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { DRUMS, drumOf } from '../assets/mechanics.mjs';
import { PALETTES, DEFAULT_PALETTE, resolvePalette, CUSTOM_KEYS } from '../assets/palettes.mjs';

export const FORMATS = { '16:9': [1920, 1080], '9:16': [1080, 1920], '1:1': [1080, 1080], '4:5': [1080, 1350] };
export const LOOKS = ['splitflap', 'felt', 'trivision', 'enamel'];
export const CAMERAS = ['push', 'locked', 'three-quarter'];
export const SPEEDS = ['real', 'slow'];
export const MAX_SECONDS = 120;

// Templates: a default look and the board's columns. Widths left out are sized to the longest text.
export const TEMPLATES = {
  departures: { look: 'splitflap', header: 'Departures', columns: [{ label: 'Time', width: 5 }, { label: 'Destination' }, { label: 'Plat', align: 'right' }, { label: 'Remarks' }] },
  arrivals: { look: 'splitflap', header: 'Arrivals', columns: [{ label: 'Time', width: 5 }, { label: 'From' }, { label: 'Remarks' }] },
  agenda: { look: 'splitflap', header: 'Programme', columns: [{ label: 'Time', width: 5 }, { label: 'Session' }, { label: 'Room' }] },
  results: { look: 'splitflap', header: 'Results', columns: [{ label: 'Pos', align: 'right' }, { label: 'Name' }, { label: 'Time', align: 'right' }] },
  announcement: { look: 'splitflap', columns: [{ align: 'center' }] },
  countdown: { look: 'splitflap' },
  menu: { look: 'felt' },
  launch: { look: 'trivision' },
  schedule: { look: 'enamel', header: 'Order of the day' },
};
const SCENE_KEYS = new Set(['template', 'look', 'header', 'headerRight', 'columns', 'pages', 'csv', 'text', 'rows', 'lines', 'drum', 'accentChars', 'hold', 'camera', 'units', 'from', 'to', 'ticks', 'interval', 'loop', 'yaw', 'slats', 'lead', 'note']);
const FILM_KEYS = new Set(['name', 'title', 'formats', 'palette', 'camera', 'speed', 'sound', 'scenes', 'fps', 'brand', 'poster', 'note', 'notes']);

// characters a felt letter set and the enamel sign writer can make
const FELT_SET = new Set([...' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,:;-\'"!?&$%#@/+()€£→']);
const SUBS = { '·': '-', '•': '-', '—': '-', '–': '-', '’': "'", '‘': "'", '“': "'", '”': "'", '"': "'", '…': '.', '×': 'X', '|': '/', '_': '-', '*': '+', '(': '-', ')': '-', ';': ',', '€': '', '£': '' };
export function suggest(ch, drum) {
  const plain = ch.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  if (plain !== ch.toUpperCase() && drum.includes(plain)) return plain;
  if (SUBS[ch] !== undefined && (SUBS[ch] === '' || drum.includes(SUBS[ch]))) return SUBS[ch] === '' ? 'leave it out' : SUBS[ch];
  return null;
}

// RFC 4180-ish CSV: quotes, doubled quotes, commas and newlines inside quotes; BOM and CRLF tolerated.
export function parseCsv(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.map((r) => r.map((v) => v.trim())).filter((r) => r.some((v) => v !== ''));
}
// text: blank lines separate pages; each line is a row
export const parseText = (text) => text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);

const clock = (s) => s.split(':').map((v) => +v);
// countdown pages: one tick per interval, borrowing across units
export function countdownPages(from, ticks, units) {
  const max = { days: 999, hrs: 23, min: 59, sec: 59 };
  let v = clock(from); const pages = [];
  for (let k = 0; k <= ticks; k++) {
    pages.push(v.map((x) => String(x).padStart(2, '0')));
    const n = [...v]; let i = n.length - 1;
    while (i >= 0) { if (n[i] > 0) { n[i]--; break; } n[i] = max[units[i]] ?? 59; i--; }
    if (i < 0) break; v = n;
  }
  return pages;
}

export function loadSpec(path) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  return { raw, ...normalize(raw, dirname(resolve(path))) };
}

export function normalize(raw, dir = '.') {
  const problems = [], warnings = [];
  const bad = (m) => problems.push(m);
  if (!raw || typeof raw !== 'object') return { problems: ['film.json must be a JSON object'], warnings };
  for (const k of Object.keys(raw)) if (!FILM_KEYS.has(k)) bad(`unknown field "${k}" (fields: ${[...FILM_KEYS].join(', ')})`);
  const name = String(raw.name ?? 'flip-board').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'flip-board';
  const formats = raw.formats ?? ['16:9'];
  if (!Array.isArray(formats) || !formats.length) bad('formats must be a list such as ["16:9", "9:16"]');
  else for (const f of formats) if (!FORMATS[f]) bad(`format "${f}" is not one of ${Object.keys(FORMATS).join(', ')}`);
  const camera = raw.camera ?? 'push'; if (!CAMERAS.includes(camera)) bad(`camera "${camera}" is not one of ${CAMERAS.join(', ')}`);
  const speed = raw.speed ?? 'real'; if (!SPEEDS.includes(speed)) bad(`speed "${speed}" is not one of ${SPEEDS.join(', ')}`);
  const sound = raw.sound ?? 'mechanism'; if (!['mechanism', 'off'].includes(sound)) bad(`sound "${sound}" must be "mechanism" or "off"`);
  const fps = raw.fps ?? 30; if (![24, 25, 30].includes(fps)) bad('fps must be 24, 25 or 30');
  let palette = null, paletteName = DEFAULT_PALETTE;
  try { ({ palette, name: paletteName } = resolvePalette(raw.palette ?? DEFAULT_PALETTE)); } catch (e) { bad(e.message); }
  if (!Array.isArray(raw.scenes) || !raw.scenes.length) { bad('scenes must be a list with at least one scene (see SKILL.md section 4)'); return { problems, warnings }; }
  const scenes = raw.scenes.map((sc, i) => normScene(sc, i, dir, bad, warnings));
  if (scenes.at(-1)) scenes.at(-1).final = true;
  scenes.forEach((sc, i) => sc?.pages?.forEach((p, k) => { if (p.hold > 2.2 && !(sc.final && k === sc.pages.length - 1)) warnings.push(`scene ${i + 1} page ${k + 1}: a ${p.hold} s hold mid-film reads as a frozen picture; 2.2 s or less keeps it alive`); }));
  return { problems, warnings, film: { name, title: raw.title ?? null, formats, camera, speed, sound, fps, palette, paletteName, scenes, poster: raw.poster ?? null } };
}

function normScene(sc, si, dir, bad, warnings) {
  const where = `scene ${si + 1}`;
  if (!sc || typeof sc !== 'object') { bad(`${where}: must be an object`); return null; }
  for (const k of Object.keys(sc)) if (!SCENE_KEYS.has(k)) bad(`${where}: unknown field "${k}"`);
  const tpl = sc.template ? TEMPLATES[sc.template] : null;
  if (sc.template && !tpl) bad(`${where}: template "${sc.template}" is not one of ${Object.keys(TEMPLATES).join(', ')}`);
  const look = sc.look ?? tpl?.look ?? 'splitflap';
  if (!LOOKS.includes(look)) { bad(`${where}: look "${look}" is not one of ${LOOKS.join(', ')}`); return null; }
  if (sc.camera && !CAMERAS.includes(sc.camera)) bad(`${where}: camera "${sc.camera}" is not one of ${CAMERAS.join(', ')}`);
  let pages = sc.pages;
  // inputs from files
  const file = (p) => { const f = resolve(dir, p); if (!existsSync(f)) { bad(`${where}: file not found: ${p}`); return null; } return readFileSync(f, 'utf8'); };
  let csvRows = null;
  if (sc.csv) { const t = file(sc.csv); if (t != null) { csvRows = parseCsv(t); if (csvRows.length < 2) bad(`${where}: ${sc.csv} needs a header row and at least one data row`); } }
  if (sc.text) { const t = sc.text.includes('\n') || !/\.(txt|md)$/i.test(sc.text) ? sc.text : file(sc.text); if (t != null) pages = parseText(t); }
  const base = { look, template: sc.template ?? null, camera: sc.camera ?? null, lead: sc.lead, note: sc.note };
  if (look === 'splitflap') return normSplit(sc, tpl, pages, csvRows, where, bad, warnings, base);
  if (look === 'felt') return normFelt(sc, pages, where, bad, base);
  if (look === 'trivision') return normTri(sc, pages, where, bad, base);
  return normEnamel(sc, tpl, pages, where, bad, base);
}

const holdOf = (p, sc) => (p && typeof p === 'object' && !Array.isArray(p) && p.hold != null ? +p.hold : undefined);

function normSplit(sc, tpl, pages, csvRows, where, bad, warnings, base) {
  let columns, rowsPages;
  const drumName = sc.drum === 40 || sc.drum === '40' || sc.drum === 'short' ? 'short' : 'full';
  if (sc.template === 'countdown') {
    const units = sc.units ?? ['days', 'hrs', 'min', 'sec'];
    const from = String(sc.from ?? '');
    if (!/^\d{1,3}(:\d{2})*$/.test(from) || clock(from).length !== units.length) { bad(`${where}: countdown "from" must be ${units.map(() => 'NN').join(':')} for units ${units.join(', ')} (for example "03:14:22:10")`); return null; }
    let ticks = sc.ticks;
    if (sc.to != null) { const sec = (s) => clock(s).reduce((a, v, i, arr) => a * (i === 0 ? 1 : (units[i] === 'hrs' ? 24 : 60)) + v, 0); ticks = sec(from) - sec(String(sc.to)); }
    ticks = ticks ?? 8;
    if (!(ticks >= 0 && ticks <= 60)) bad(`${where}: a countdown film ticks 0 to 60 times (one a second); it was ${ticks}`);
    const L = { days: 'Days', hrs: 'Hrs', min: 'Min', sec: 'Sec' };
    columns = units.map((u, i) => ({ label: L[u] ?? u, width: i === 0 ? Math.max(2, clock(from)[0].toString().length) : 2, align: 'right', drum: 'countdown' }));
    const interval = sc.interval ?? 1;
    const cp = countdownPages(from, Math.max(0, Math.min(60, ticks)), units), n = cp.length;
    // the first page fills the board, then one tick per interval; the last page holds
    rowsPages = cp.map((v, k) => ({ rows: [v], tick: k > 0, interval: k > 0 && k < n - 1 ? interval : undefined, hold: k === n - 1 ? (sc.hold != null ? +sc.hold : undefined) : k === 0 ? 1.4 : undefined }));
  } else {
    columns = (sc.columns ?? tpl?.columns ?? null)?.map((c) => (typeof c === 'string' ? { label: c } : { ...c }));
    if (csvRows) {
      const head = csvRows[0], data = csvRows.slice(1);
      if (!columns) columns = head.map((h) => ({ label: h }));
      const idx = columns.map((c, i) => { const j = head.findIndex((h) => h.toLowerCase() === String(c.label ?? '').toLowerCase()); return j >= 0 ? j : (head.length === columns.length ? i : -1); });
      idx.forEach((j, i) => { if (j < 0) bad(`${where}: the CSV has no column "${columns[i].label}" (it has ${head.join(', ')}); rename the column or set "columns"`); });
      const per = sc.rows ?? 5, list = data.map((r) => idx.map((j) => (j >= 0 ? r[j] ?? '' : '')));
      pages = []; for (let i = 0; i < list.length; i += per) pages.push({ rows: list.slice(i, i + per) });
      if (pages.length > 1) warnings.push(`${where}: ${data.length} CSV rows shown as ${pages.length} pages of ${per}`);
    }
    if (!Array.isArray(pages) || !pages.length) { bad(`${where}: pages must be a list with at least one page (or give "csv" or "text")`); return null; }
    rowsPages = pages.map((p, pi) => {
      const rows = Array.isArray(p) ? p : p?.rows;
      if (!Array.isArray(rows) || !rows.length) { bad(`${where} page ${pi + 1}: needs "rows", a list of rows`); return { rows: [] }; }
      return { rows: rows.map((r) => (Array.isArray(r) ? r.map((v) => String(v ?? '')) : [String(r ?? '')])), hold: holdOf(p) };
    });
    const nCols = Math.max(...rowsPages.flatMap((p) => p.rows.map((r) => r.length)));
    if (!columns) columns = Array.from({ length: nCols }, () => ({}));
    if (columns.length === 1 && nCols > 1) bad(`${where}: rows have ${nCols} values but the board has 1 column; give "columns" or write each row as one string`);
    else if (nCols > columns.length) bad(`${where}: rows have ${nCols} values but there are ${columns.length} columns (${columns.map((c) => c.label ?? '?').join(', ')})`);
  }
  // widths: given, or the longest text (at least the label's length for short columns)
  columns.forEach((c, i) => {
    const longest = Math.max(1, ...rowsPages.flatMap((p) => p.rows.map((r) => String(r[i] ?? '').length)));
    if (c.width == null) c.width = Math.max(longest, Math.ceil(String(c.label ?? '').length * 0.27));
    else if (!(Number.isInteger(c.width) && c.width >= 1 && c.width <= 40)) bad(`${where}: column "${c.label ?? i + 1}" width must be a whole number 1-40`);
    c.drum = c.drum ?? drumName;
    if (c.align && !['left', 'right', 'center'].includes(c.align)) bad(`${where}: column "${c.label ?? i + 1}" align must be "left", "right" or "center"`);
  });
  const total = columns.reduce((a, c) => a + c.width, 0);
  if (total > 48) bad(`${where}: the board is ${total} characters wide; keep it to 48 or fewer (shorten texts, drop a column, or split into two scenes)`);
  // drum and fit checks: every character on its drum, every text within its width
  rowsPages.forEach((p, pi) => p.rows.forEach((r, ri) => r.forEach((v, ci) => {
    const c = columns[ci]; if (!c) return;
    const txt = v.toUpperCase(), drum = drumOf(c.drum);
    if (txt.length > c.width) bad(`fit: ${where} page ${pi + 1} row ${ri + 1} column "${c.label ?? ci + 1}": "${v}" is ${txt.length} characters but the column is ${c.width} wide; shorten it (for example "${txt.slice(0, c.width).trim()}") or widen the column`);
    for (const ch of new Set(txt)) if (!drum.includes(ch) && !(c.drum === 'countdown')) {
      const s = suggest(ch, drum);
      bad(`drum: ${where} page ${pi + 1} row ${ri + 1} column "${c.label ?? ci + 1}": "${ch}" in "${v}" is not on the ${c.drum === 'short' ? '40' : '52'}-flap drum${s ? `; use ${s === 'leave it out' ? 'nothing (leave it out)' : `"${s}"`}` : ''}${c.drum === 'short' && DRUMS.full.includes(ch) ? ' or set "drum": 52' : ''}`);
    }
    if (c.drum === 'countdown' && /[^0-9]/.test(txt)) bad(`drum: ${where}: countdown digits only, got "${v}"`);
  })));
  const rows = Math.max(sc.rows ?? 0, ...rowsPages.map((p) => p.rows.length));
  if (rows > 10) bad(`${where}: ${rows} rows on one page is too many to read; page the table (set "rows": 5 with a CSV, or split the pages)`);
  if (sc.header && String(sc.header).length > 32) bad(`${where}: header "${sc.header}" is longer than 32 characters`);
  if (sc.lines != null && ![1, 2].includes(sc.lines)) bad(`${where}: lines must be 1 or 2`);
  return { ...base, header: sc.header === undefined ? tpl?.header ?? null : sc.header, headerRight: sc.headerRight ?? null, columns, rows, pages: rowsPages, accentChars: sc.accentChars ?? '', lines: sc.lines ?? null, drum: drumName };
}

function feltCheck(txt, where, bad) {
  for (const ch of new Set(txt.toUpperCase())) if (!FELT_SET.has(ch)) { const s = suggest(ch, [...FELT_SET]); bad(`drum: ${where}: "${ch}" in "${txt}" is not in the letter set${s ? `; use ${s === 'leave it out' ? 'nothing' : `"${s}"`}` : ''}`); }
}

function normFelt(sc, pages, where, bad, base) {
  if (!Array.isArray(pages) || !pages.length) { bad(`${where}: pages must be a list of pages, each a list of lines (or give "text")`); return null; }
  const out = pages.map((p, pi) => {
    const lines = Array.isArray(p) ? p : p?.lines;
    if (!Array.isArray(lines) || !lines.length) { bad(`${where} page ${pi + 1}: needs "lines"`); return { lines: [] }; }
    lines.forEach((l) => { feltCheck(String(l), `${where} page ${pi + 1}`, bad); if (String(l).length > 26) bad(`fit: ${where} page ${pi + 1}: "${l}" is ${String(l).length} characters; a felt line holds up to 26`); });
    if (lines.length > 8) bad(`fit: ${where} page ${pi + 1}: ${lines.length} lines; a felt board holds up to 8, page the rest`);
    return { lines: lines.map(String), hold: holdOf(p) };
  });
  return { ...base, pages: out };
}

function normTri(sc, pages, where, bad, base) {
  if (!Array.isArray(pages) || !pages.length) { bad(`${where}: pages must be a list of up to 3 faces`); return null; }
  if (pages.length > 3) bad(`${where}: a tri-vision prism has three faces; ${pages.length} pages given. Use up to 3 (and "loop": true to come back to the first), or another scene`);
  const faces = pages.slice(0, 3).map((p, pi) => {
    const lines = Array.isArray(p) ? p : p?.lines;
    if (!Array.isArray(lines) || !lines.length) { bad(`${where} page ${pi + 1}: needs "lines"`); return { lines: [''] }; }
    if (lines.length > 4) bad(`fit: ${where} page ${pi + 1}: ${lines.length} lines; a face holds up to 4`);
    lines.forEach((l) => { feltCheck(String(l), `${where} page ${pi + 1}`, bad); if (String(l).length > 22) bad(`fit: ${where} page ${pi + 1}: "${l}" is ${String(l).length} characters; a face line holds up to 22`); });
    if (p.small && String(p.small).length > 40) bad(`fit: ${where} page ${pi + 1}: small line is longer than 40 characters`);
    if (p.tone != null && ![0, 1, 2].includes(p.tone)) bad(`${where} page ${pi + 1}: tone must be 0, 1 or 2`);
    return { lines: lines.map(String), small: p.small ?? null, align: p.align ?? 'left', tone: p.tone };
  });
  const order = faces.map((_, i) => i); if (sc.loop) order.push(0);
  return { ...base, faces, slats: sc.slats, yaw: sc.yaw, pages: order.map((f, k) => ({ face: f, hold: k < pages.length ? holdOf(pages[k]) : sc.hold })) };
}

function normEnamel(sc, tpl, pages, where, bad, base) {
  if (!Array.isArray(pages) || !pages.length) { bad(`${where}: pages must be a list of pages, each a list of plates`); return null; }
  const out = pages.map((p, pi) => {
    const plates = Array.isArray(p) ? p : p?.plates;
    if (!Array.isArray(plates) || !plates.length) { bad(`${where} page ${pi + 1}: needs "plates"`); return { plates: [] }; }
    if (plates.length > 7) bad(`fit: ${where} page ${pi + 1}: ${plates.length} plates; the board holds up to 7`);
    return { hold: holdOf(p), plates: plates.map((q) => {
      const [text, right] = Array.isArray(q) ? q : typeof q === 'string' ? q.split(/\s+\|\s+/) : [q?.text, q?.right];
      const t = String(text ?? ''), r = right == null ? '' : String(right);
      feltCheck(t + r, `${where} page ${pi + 1}`, bad);
      if ((t + r).length > 26) bad(`fit: ${where} page ${pi + 1}: plate "${t}${r ? ' | ' + r : ''}" is ${(t + r).length} characters; a plate holds up to 26`);
      return { text: t, right: r };
    }) };
  });
  const header = sc.header === undefined ? tpl?.header ?? null : sc.header;
  if (header) feltCheck(header, where, bad);
  if (header && header.length > 22) bad(`fit: ${where}: header "${header}" is longer than 22 characters`);
  return { ...base, header, pages: out };
}

export { PALETTES, CUSTOM_KEYS };
