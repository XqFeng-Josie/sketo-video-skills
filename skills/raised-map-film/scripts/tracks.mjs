// Lines people bring: GPX, KML and GeoJSON files, or a few places joined by a curve. All come out as [latitude, longitude, height?].
import { readFileSync } from "node:fs";
import { extname } from "node:path";

const num = (s) => { const v = Number(s); return Number.isFinite(v) ? v : undefined; };
export function parseTrack(text, kind) {
  if (kind === ".gpx") {
    const pts = (tag) => [...text.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, "g"))].map((m) => [num(m[1].match(/\blat\s*=\s*["']([^"']+)/)?.[1]), num(m[1].match(/\blon\s*=\s*["']([^"']+)/)?.[1]), num(m[2]?.match(/<ele>\s*([-\d.]+)/)?.[1])]);
    const a = pts("trkpt"); return a.length > 1 ? a : pts("rtept");
  }
  if (kind === ".kml") return [...text.matchAll(/<coordinates>([\s\S]*?)<\/coordinates>/g)].map((m) => m[1].trim().split(/\s+/).map((c) => { const [lon, lat, e] = c.split(",").map(Number); return [lat, lon, e]; })).filter((l) => l.length > 1).flat();
  const out = [], walk = (g) => { if (!g || typeof g !== "object") return; if (g.type === "LineString") out.push(...g.coordinates.map(([lon, lat, e]) => [lat, lon, e])); else if (g.type === "MultiLineString") for (const l of g.coordinates) out.push(...l.map(([lon, lat, e]) => [lat, lon, e])); else for (const x of g.features ?? g.geometries ?? (g.geometry ? [g.geometry] : [])) walk(x); };
  walk(JSON.parse(text)); return out;
}
export const TRACKS = [".gpx", ".kml", ".geojson", ".json"];
export function readTrack(file) {
  const p = parseTrack(readFileSync(file, "utf8"), extname(file).toLowerCase()).filter((q) => Math.abs(q[0]) <= 90 && Math.abs(q[1]) <= 180);
  if (p.length < 2) throw new Error("no line with at least two places was found in it"); return p;
}
/** A smooth curve through a few places. */
export function through(p, n = 24) {
  if (p.length < 3) return p; const out = [];
  for (let k = 0; k < p.length - 1; k++) { const [a, b, c, d] = [p[Math.max(0, k - 1)], p[k], p[k + 1], p[Math.min(p.length - 1, k + 2)]]; for (let i = 0; i < n; i++) { const t = i / n, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((j) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3))); } }
  out.push(p.at(-1).slice(0, 2)); return out;
}
