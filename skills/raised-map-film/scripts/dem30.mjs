// A sharper source for places that the public tiles know only coarsely: the Copernicus model of the whole earth, one height every 30 metres,
// read in pieces out of its files at copernicus-dem-30m.s3.amazonaws.com. Only the numbers of the pieces are sent.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateSync } from "node:zlib";

const HOST = "https://copernicus-dem-30m.s3.amazonaws.com", two = (v, n) => String(Math.abs(v)).padStart(n, "0");
export const nameOf = (lat, lon) => `Copernicus_DSM_COG_10_${lat < 0 ? "S" : "N"}${two(lat, 2)}_00_${lon < 0 ? "W" : "E"}${two(lon, 3)}_00_DEM`;

/** What the head of a TIFF says about its first picture. */
export function header(b) {
  if (b.toString("latin1", 0, 2) !== "II" || b.readUInt16LE(2) !== 42) throw new Error("not a TIFF this can read"); const at = b.readUInt32LE(4), n = b.readUInt16LE(at), tag = {};
  for (let i = 0; i < n; i++) { const p = at + 2 + i * 12, id = b.readUInt16LE(p), type = b.readUInt16LE(p + 2), many = b.readUInt32LE(p + 4), size = { 1: 1, 2: 1, 3: 2, 4: 4, 12: 8 }[type]; if (!size) continue; const from = size * many <= 4 ? p + 8 : b.readUInt32LE(p + 8); if (from + size * many > b.length) throw new Error("the head is longer than what was read"); tag[id] = Array.from({ length: many }, (_, k) => (type === 3 ? b.readUInt16LE(from + k * 2) : type === 4 ? b.readUInt32LE(from + k * 4) : type === 12 ? b.readDoubleLE(from + k * 8) : b[from + k])); }
  const one = (id, v) => tag[id]?.[0] ?? v; if (one(258) !== 32 || one(339, 3) !== 3 || ![8, 32946].includes(one(259)) || ![1, 3].includes(one(317, 1)) || !tag[324]) throw new Error("this TIFF is packed in a way this can't read");
  return { w: one(256), h: one(257), tw: one(322), th: one(323), at: tag[324], long: tag[325], step: tag[33550].slice(0, 2), from: tag[33922].slice(3, 5), predictor: one(317, 1), half: (tag[34735] ?? []).some((v, i, a) => i % 4 === 0 && v === 1025 && a[i + 3] === 2) ? 0 : 0.5 };
} // half: whether a height stands for the middle of its cell or for its corner
/** One piece, unpacked to heights. */
export function piece(data, { tw, th, predictor }) {
  const d = inflateSync(data, { maxOutputLength: tw * th * 4 + 64 }), out = new Float32Array(tw * th), row = tw * 4, v = new DataView(new ArrayBuffer(4));
  for (let j = 0; j < th; j++) { const o = j * row; if (predictor === 1) { for (let i = 0; i < tw; i++) out[j * tw + i] = d.readFloatLE(o + i * 4); continue; } for (let i = 1; i < row; i++) d[o + i] = (d[o + i] + d[o + i - 1]) & 255; for (let i = 0; i < tw; i++) { for (let k = 0; k < 4; k++) v.setUint8(k, d[o + k * tw + i]); out[j * tw + i] = v.getFloat32(0); } }
  return out;
}

async function get(url, range, agent) { for (let go = 0; ; go++) { try { const r = await fetch(url, { headers: { ...agent, range: `bytes=${range[0]}-${range[1]}` }, signal: AbortSignal.timeout(90000) }); if (r.status === 404 || r.status === 403) return null; if (r.status !== 206) throw new Error(`answered ${r.status}`); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (go >= 5) throw e; await new Promise((q) => setTimeout(q, Math.min(9000, 1200 * 2 ** go) * (0.7 + Math.random() * 0.6))); } } }

const curve = (a, b, c, d, t) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
/** A way to read the height at any of these places, [lat, lon], along a curve between the measured ones, so that ridges stay sharp. Null where the model has a gap. */
export async function open(points, cache, agent, log = () => {}) {
  const dir = join(cache, "terrain"); mkdirSync(dir, { recursive: true }); const files = new Map(), want = new Map(), key = (la, lo) => (la + 90) * 720 + lo + 180;
  const head = async (la, lo) => { const id = key(la, lo); if (files.has(id)) return files.get(id); const name = nameOf(la, lo), f = join(dir, `${name}.head`), b = existsSync(f) ? readFileSync(f) : await get(`${HOST}/${name}/${name}.tif`, [0, 32767], agent); if (b && !existsSync(f)) writeFileSync(f, b); const q = b?.length ? { name, ...header(b), parts: [] } : null; if (q) q.across = Math.ceil(q.w / q.tw); files.set(id, q); return q; };
  const col = (q, lon) => Math.min(q.w - 1, Math.max(0, Math.round((lon - q.from[0]) / q.step[0] - q.half))), row = (q, lat) => Math.min(q.h - 1, Math.max(0, Math.round((q.from[1] - lat) / q.step[1] - q.half))), part = (q, i, j) => Math.floor(j / q.th) * q.across + Math.floor(i / q.tw);
  for (const [lat, lon] of points) for (const a of [-1, 1]) for (const b of [-1, 1]) { const la = lat + a * 0.0006, lo = lon + b * 0.0009, q = await head(Math.floor(la), Math.floor(lo)); if (!q) continue; const k = part(q, col(q, lo), row(q, la)); want.set(`${q.name}-${k}`, { q, k }); }
  if (!want.size) return null; const todo = [...want], fresh = todo.filter(([id]) => !existsSync(join(dir, `${id}.bin`))); if (fresh.length) log(`Fetching ${fresh.length} pieces of the Copernicus height model, about ${Math.max(1, Math.round(fresh.reduce((s, [, { q, k }]) => s + q.long[k], 0) / 1e6))} MB`);
  await Promise.all(Array.from({ length: 3 }, async () => { for (let t; (t = todo.shift());) { const [id, { q, k }] = t, f = join(dir, `${id}.bin`), b = existsSync(f) ? readFileSync(f) : await get(`${HOST}/${q.name}/${q.name}.tif`, [q.at[k], q.at[k] + q.long[k] - 1], agent); if (b && !existsSync(f)) writeFileSync(f, b); if (b) q.parts[k] = piece(b, q); } }));
  const cell = (lat, lon) => { const q = files.get(key(Math.floor(lat), Math.floor(lon))); if (!q) return 0; const i = col(q, lon), j = row(q, lat), p = q.parts[part(q, i, j)]; return p ? p[(j % q.th) * q.tw + (i % q.tw)] : 0; }, tiny = 1e-7;
  return (lat, lon) => { const q = files.get(key(Math.floor(lat), Math.floor(lon))); if (!q) return 0; const [sx, sy] = q.step, x = (lon - q.from[0]) / sx - q.half, y = (q.from[1] - lat) / sy - q.half, i = Math.floor(x), j = Math.floor(y), line = (b) => { const la = q.from[1] - (j + b + q.half) * sy + tiny, at = (a) => cell(la, q.from[0] + (i + a + q.half) * sx + tiny); return curve(at(-1), at(0), at(1), at(2), x - i); }; return curve(line(-1), line(0), line(1), line(2), y - j); };
}
