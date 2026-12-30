// sketo-shared deck 1.4.1 sha256:988d5f2ae63d5fd1f6e66ad02565f79e3c827645c64d2bee9836577e8671ce11: copied from skills/_shared; edit there and re-sync
// The characters a font file draws, read from its cmap: woff2 (Brotli), woff (zlib), ttf and otf. The
// build uses it to give each face the engine's stand-in glyphs for exactly the characters it lacks
// (deck/build.mjs, companions), so no character falls back to a system font. Node built-ins only.
//
//   import { fontChars } from "./deck/cmap.mjs";
//   fontChars(readFileSync("League-Gothic.woff2")).has(0x2713)   // false: no check mark
import { brotliDecompressSync, inflateSync } from "node:zlib";

const tag = (b, o) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);

// the cmap table's bytes, or null
function cmapTable(buf) {
  const b = buf instanceof Uint8Array ? Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength) : Buffer.from(buf);
  if (b.length < 12) return null;
  const sig = tag(b, 0);
  if (sig === "wOF2") return woff2Cmap(b);
  if (sig === "wOFF") {
    const n = b.readUInt16BE(12);
    for (let i = 0; i < n; i++) {
      const e = 44 + i * 20;
      if (tag(b, e) !== "cmap") continue;
      const off = b.readUInt32BE(e + 4), comp = b.readUInt32BE(e + 8), orig = b.readUInt32BE(e + 12);
      const raw = b.subarray(off, off + comp);
      return comp < orig ? inflateSync(raw) : raw;
    }
    return null;
  }
  if (sig === "ttcf") return null;
  const n = b.readUInt16BE(4);
  for (let i = 0; i < n; i++) {
    const e = 12 + i * 16;
    if (tag(b, e) === "cmap") { const off = b.readUInt32BE(e + 8), len = b.readUInt32BE(e + 12); return b.subarray(off, off + len); }
  }
  return null;
}

// woff2: the table directory (flags, optional tag, UIntBase128 lengths), then one Brotli stream holding
// every table in directory order; cmap is never transformed
function woff2Cmap(b) {
  const n = b.readUInt16BE(12), compressed = b.readUInt32BE(20);
  let p = 48;
  const base128 = () => { let v = 0; for (let k = 0; k < 5; k++) { const c = b[p++]; v = v * 128 + (c & 0x7f); if (!(c & 0x80)) return v; } throw new Error("bad UIntBase128"); };
  const tables = [];
  for (let i = 0; i < n; i++) {
    const flags = b[p++];
    const idx = flags & 0x3f, version = flags >> 6;
    let t = null;
    if (idx === 0x3f) { t = tag(b, p); p += 4; }
    const orig = base128();
    const glyfLoca = idx === 10 || idx === 11 || t === "glyf" || t === "loca";
    const transformed = glyfLoca ? version === 0 : version !== 0;
    const len = transformed ? base128() : orig;
    tables.push({ cmap: idx === 0 || t === "cmap", len });
  }
  if (b.readUInt32BE(4) === 0x74746366) return null; // a collection
  const data = brotliDecompressSync(b.subarray(p, p + compressed));
  let off = 0;
  for (const t of tables) { if (t.cmap) return data.subarray(off, off + t.len); off += t.len; }
  return null;
}

/** The code points a font maps (cmap formats 4 and 12, plus 0 and 6), as a Set; empty when unreadable. */
export function fontChars(buf) {
  const out = new Set();
  let c;
  try { c = cmapTable(buf); } catch { return out; }
  if (!c || c.length < 4) return out;
  const n = c.readUInt16BE(2);
  const subs = [];
  for (let i = 0; i < n; i++) {
    const e = 4 + i * 8;
    const pid = c.readUInt16BE(e), eid = c.readUInt16BE(e + 2), off = c.readUInt32BE(e + 4);
    if (pid === 0 || (pid === 3 && (eid === 1 || eid === 10)) ) subs.push(off);
  }
  for (const off of subs) {
    const fmt = c.readUInt16BE(off);
    if (fmt === 4) {
      const segs = c.readUInt16BE(off + 6) / 2;
      const ends = off + 14, starts = ends + segs * 2 + 2, deltas = starts + segs * 2, ranges = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = c.readUInt16BE(ends + s * 2), start = c.readUInt16BE(starts + s * 2);
        const delta = c.readInt16BE(deltas + s * 2), ro = c.readUInt16BE(ranges + s * 2);
        for (let cp = start; cp <= end && cp !== 0xffff; cp++) {
          let g;
          if (ro === 0) g = (cp + delta) & 0xffff;
          else { const gi = ranges + s * 2 + ro + (cp - start) * 2; g = gi + 1 < c.length ? c.readUInt16BE(gi) : 0; if (g) g = (g + delta) & 0xffff; }
          if (g) out.add(cp);
        }
      }
    } else if (fmt === 12) {
      const groups = c.readUInt32BE(off + 12);
      for (let k = 0; k < groups; k++) {
        const e = off + 16 + k * 12;
        const start = c.readUInt32BE(e), end = c.readUInt32BE(e + 4), g0 = c.readUInt32BE(e + 8);
        for (let cp = start; cp <= end && cp - start < 0x30000; cp++) if (g0 + (cp - start)) out.add(cp);
      }
    } else if (fmt === 0) {
      for (let cp = 0; cp < 256; cp++) if (c[off + 6 + cp]) out.add(cp);
    } else if (fmt === 6) {
      const first = c.readUInt16BE(off + 6), count = c.readUInt16BE(off + 8);
      for (let k = 0; k < count; k++) if (c.readUInt16BE(off + 10 + k * 2)) out.add(first + k);
    }
  }
  return out;
}
