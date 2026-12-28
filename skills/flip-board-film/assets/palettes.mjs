// Palettes: each names the wall, the object's materials and the ink for every look.
// Four light palettes lead; `night` (black housing) is the classic extra and never one of the four.
export const PALETTES = {
  ivory: {
    name: 'Ivory enamel', light: true,
    wall: '#E7E0D2', wallInk: '#4A4339',
    housing: '#F2EDE1', housingInk: '#5B5246', recess: '#2B2824', flap: '#FBF8F1', flapInk: '#1F1D1A', accent: '#9E3A2C',
    felt: { felt: '#D5CBB8', letter: '#24211D', frame: '#C6A47A', grain: '#8E6740' },
    tri: { faces: ['#F4EFE4', '#9E3A2C', '#2F3B35'], inks: ['#1F1D1A', '#F4EFE4', '#EDE5D3'], frame: '#D9D1C1' },
    enamel: { plate: '#F3EBD9', ink: '#7E2C22', board: '#2F3B35', header: '#7E2C22', headerInk: '#F3EBD9' },
  },
  rail: {
    name: 'Rail white', light: true,
    wall: '#D9DCDA', wallInk: '#3D4244',
    housing: '#F6F7F5', housingInk: '#4B5154', recess: '#1D2022', flap: '#FFFFFE', flapInk: '#121416', accent: '#C2412F',
    felt: { felt: '#C9CDCB', letter: '#15181A', frame: '#9EA4A6', grain: '#7E8587' },
    tri: { faces: ['#FAFAF8', '#C2412F', '#15181A'], inks: ['#15181A', '#FAFAF8', '#FAFAF8'], frame: '#E3E5E3' },
    enamel: { plate: '#F7F7F2', ink: '#1E2A44', board: '#1E2A44', header: '#C2412F', headerInk: '#F7F7F2' },
  },
  sage: {
    name: 'Sage', light: true,
    wall: '#D7DBCD', wallInk: '#38443B',
    housing: '#E6E9DD', housingInk: '#4E5A50', recess: '#252B26', flap: '#F5F4EC', flapInk: '#22332A', accent: '#9A522D',
    felt: { felt: '#55685A', letter: '#F4F1E6', frame: '#C9A97C', grain: '#A07F55' },
    tri: { faces: ['#F2F0E6', '#4E6B57', '#9A522D'], inks: ['#22332A', '#F2F0E6', '#F7EFE3'], frame: '#CFD3C5' },
    enamel: { plate: '#EEEDE0', ink: '#22332A', board: '#4E6B57', header: '#22332A', headerInk: '#EEEDE0' },
  },
  terracotta: {
    name: 'Terracotta', light: true,
    wall: '#EAD9C8', wallInk: '#5A3526',
    housing: '#F1E6D8', housingInk: '#6B4636', recess: '#2E221C', flap: '#FCF6EC', flapInk: '#7A321F', accent: '#2F4A57',
    felt: { felt: '#985038', letter: '#FBF2E4', frame: '#D8B489', grain: '#B08C60' },
    tri: { faces: ['#FBF3E7', '#985038', '#2F4A57'], inks: ['#7A321F', '#FBF3E7', '#F5EADB'], frame: '#E2D2BF' },
    enamel: { plate: '#FAF1E2', ink: '#2F4A57', board: '#8C4632', header: '#2F4A57', headerInk: '#FAF1E2' },
  },
  night: {
    name: 'Night (classic black)', light: false,
    wall: '#CEC8BC', wallInk: '#3A3631',
    housing: '#1E1E1D', housingInk: '#B9B3A6', recess: '#0B0B0B', flap: '#2A2A28', flapInk: '#F1ECDF', accent: '#E0AE3E',
    felt: { felt: '#232322', letter: '#F2EEE4', frame: '#2E2C29', grain: '#1E1C1A' },
    tri: { faces: ['#1F1F1E', '#E0AE3E', '#F1ECDF'], inks: ['#F1ECDF', '#1F1F1E', '#1F1F1E'], frame: '#2B2B2A' },
    enamel: { plate: '#1F2A36', ink: '#F1ECDF', board: '#141414', header: '#E0AE3E', headerInk: '#141414' },
  },
};
export const DEFAULT_PALETTE = 'ivory';

// A palette is a name, or { base, wall, housing, flap, ink, accent, felt, letter, plate, plateInk, board }:
// a custom palette starts from a base palette and replaces the colours it names.
export const CUSTOM_KEYS = ['base', 'wall', 'housing', 'flap', 'ink', 'accent', 'felt', 'letter', 'frame', 'plate', 'plateInk', 'board'];
const HEX = /^#[0-9a-fA-F]{6}$/;
export function resolvePalette(p) {
  if (typeof p === 'string') {
    if (!PALETTES[p]) throw new Error(`palette "${p}" is not one of ${Object.keys(PALETTES).join(', ')} (or give a custom palette object)`);
    return { name: p, palette: structuredClone(PALETTES[p]) };
  }
  if (!p || typeof p !== 'object') throw new Error('palette must be a name or an object');
  const bad = Object.keys(p).filter((k) => !CUSTOM_KEYS.includes(k));
  if (bad.length) throw new Error(`palette: unknown colour ${bad.map((k) => `"${k}"`).join(', ')} (colours: ${CUSTOM_KEYS.slice(1).join(', ')})`);
  const baseName = p.base ?? DEFAULT_PALETTE; if (!PALETTES[baseName]) throw new Error(`palette base "${baseName}" is not one of ${Object.keys(PALETTES).join(', ')}`);
  for (const [k, v] of Object.entries(p)) if (k !== 'base' && !HEX.test(v)) throw new Error(`palette: ${k} must be a #rrggbb colour, got "${v}"`);
  const P = structuredClone(PALETTES[baseName]);
  if (p.wall) P.wall = p.wall;
  if (p.housing) P.housing = p.housing;
  if (p.flap) P.flap = p.flap;
  if (p.ink) { P.flapInk = p.ink; P.housingInk = p.ink; }
  if (p.accent) { P.accent = p.accent; P.tri.faces[1] = p.accent; P.enamel.header = p.accent; }
  if (p.felt) P.felt.felt = p.felt;
  if (p.letter) P.felt.letter = p.letter;
  if (p.frame) P.felt.frame = p.frame;
  if (p.plate) P.enamel.plate = p.plate;
  if (p.plateInk) P.enamel.ink = p.plateInk;
  if (p.board) P.enamel.board = p.board;
  // a light housing stays a light-housing look (recess, sheen); a dark one takes the night treatment
  const l = (h) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  P.light = l(P.housing) > 0.3;
  P.name = 'Custom';
  return { name: 'custom', palette: P };
}
