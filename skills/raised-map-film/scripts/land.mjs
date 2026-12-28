// The shape of a real place: public elevation tiles for a rectangle of land, as one field of heights in metres.
// Asks one host, s3.amazonaws.com, for numbered map tiles. Nothing but tile numbers is sent.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { decodePng } from "./sketo-lint/png.mjs";
import { open as sharper } from "./dem30.mjs";
import { Grid, blur, distance, resize } from "./grid.mjs";

const HOST = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium", AGENT = { "user-agent": "raised-map-film/1.0" }, R = 6371.0088, rad = Math.PI / 180;

/** Flat kilometres around a point, true to distance and direction from it. up: the compass direction at the top of the sheet, 0 for north. */
export function plane([lat0, lon0], up = 0) {
  const p0 = lat0 * rad, l0 = lon0 * rad, c = Math.cos(up * rad), s = Math.sin(up * rad), S0 = Math.sin(p0), C0 = Math.cos(p0);
  return {
    to([lat, lon]) { const p = lat * rad, l = lon * rad - l0, cc = S0 * Math.sin(p) + C0 * Math.cos(p) * Math.cos(l), a = Math.acos(Math.min(1, Math.max(-1, cc))), k = a < 1e-9 ? 1 : a / Math.sin(a), x = R * k * Math.cos(p) * Math.sin(l), y = R * k * (C0 * Math.sin(p) - S0 * Math.cos(p) * Math.cos(l)); return [x * c - y * s, x * s + y * c]; },
    from([u, v]) { const x = u * c + v * s, y = -u * s + v * c, r = Math.hypot(x, y); if (r < 1e-9) return [lat0, lon0]; const a = r / R, sa = Math.sin(a), ca = Math.cos(a); return [Math.asin(ca * S0 + (y * sa * C0) / r) / rad, (l0 + Math.atan2(x * sa, r * C0 * ca - y * S0 * sa)) / rad]; },
  };
}

// where the heights came from: how fine they are in metres, and the credit each source asks for
export const SOURCES = [
  [/^ned_topobathy|^ned\/ned19/, 3, "USGS"], [/^ned/, 10, "USGS"], [/^uk_lidar/, 2, "Environment Agency"], [/^nzlinz/, 8, "LINZ"], [/^(austria|data_gv_at|at_)/, 10, "Land Österreich"], [/^(kartverket|norway|no_)/, 10, "Kartverket"],
  [/^(ausgeo|au_|australia)/, 5, "Geoscience Australia"], [/^arcticdem/, 5, "ArcticDEM"], [/^(cdem|canada|nrcan)/, 20, "Government of Canada"], [/^(mx|inegi|mexico)/, 30, "INEGI"], [/^eudem/, 25, "Copernicus EU-DEM"], [/^srtm/, 30, "USGS"], [/^gmted/, 250, "USGS"], [/^etopo1/, 1800, "NOAA"],
];
export const source = (name) => { const s = SOURCES.find(([re]) => re.test(name)); return s ? { metres: s[1], credit: s[2] } : { metres: 30, credit: "Mapzen terrain tiles" }; };
export const LEGAL = {
  "USGS": "Terrain: 3DEP, SRTM and GMTED2010 data courtesy of the U.S. Geological Survey.", "Environment Agency": "Terrain: © Environment Agency copyright and/or database right 2015. All rights reserved.", "LINZ": "Terrain: Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved).",
  "Land Österreich": "Terrain: © offene Daten Österreichs, Digitales Geländemodell (DGM) Österreich.", "Kartverket": "Terrain: © Kartverket.", "Geoscience Australia": "Terrain: © Commonwealth of Australia (Geoscience Australia) 2017.", "ArcticDEM": "Terrain: ArcticDEM, created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736.",
  "Government of Canada": "Terrain: contains information licensed under the Open Government Licence, Canada.", "INEGI": "Terrain: INEGI, Continental relief, 2016.", "Copernicus EU-DEM": "Terrain: produced using Copernicus data and information funded by the European Union, EU-DEM layers.", "Copernicus DEM": "Terrain: produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.", "NOAA": "Sea floor: ETOPO1, U.S. National Oceanic and Atmospheric Administration.", "Mapzen terrain tiles": "Terrain: Mapzen terrain tiles, see github.com/tilezen/joerd for the sources.",
};

const tileX = (lon, n) => ((lon + 180) / 360) * n, tileY = (lat, n) => ((1 - Math.asinh(Math.tan(lat * rad)) / Math.PI) / 2) * n;
/** The zoom at which one point of the data is about as wide as one point of the field, never finer than there is. */
export const zoomFor = (metres, lat) => Math.min(15, Math.max(4, Math.ceil(Math.log2((156543.034 * Math.cos(lat * rad)) / metres) - 0.25)));

export class NetworkError extends Error {}
async function tile(z, x, y, cache, notes) {
  const id = `${z}-${x}-${y}`, file = join(cache, "terrain", `${id}.png`);
  if (existsSync(file) && notes[id]) return readFileSync(file);
  for (let go = 0; ; go++) {
    try {
      const r = await fetch(`${HOST}/${z}/${x}/${y}.png`, { headers: AGENT, signal: AbortSignal.timeout(40000) });
      if (!r.ok) throw new Error(`answered ${r.status}`);
      const data = Buffer.from(await r.arrayBuffer()); decodePng(data); notes[id] = r.headers.get("x-amz-meta-x-imagery-sources") ?? "unknown"; writeFileSync(file, data); return data;
    } catch (e) { if (go >= 6) throw new NetworkError(`The elevation tiles at s3.amazonaws.com can't be reached (${e.message}). Check the connection and run this again; what was fetched is kept.`); await new Promise((r) => setTimeout(r, Math.min(9000, 700 * 2 ** go) * (0.7 + Math.random() * 0.6))); }
  }
}

/** How many heights have to lie across a sheet, so that a mountain looks like one and not like a cone of sugar. The coarse tiles are softer than their spacing says and need more. */
export const least = (got) => (got.sharp || got.metres < 20 ? 280 : 480);
/** frame: { at, up, km: [across, down] }. Gives heights at w points across, with the names of their sources. */
export async function readLand(frame, w, cache, log = () => {}) {
  const [W, H] = frame.km, h = Math.round((w * H) / W), P = plane(frame.at, frame.up), z = zoomFor((W * 1000) / w, frame.at[0]), n = 2 ** z; mkdirSync(join(cache, "terrain"), { recursive: true });
  const xs = new Float64Array(w * h), ys = new Float64Array(w * h); let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { const [lat, lon] = P.from([(i / (w - 1) - 0.5) * W, (0.5 - j / (h - 1)) * H]), x = tileX(lon, n) * 256 - 0.5, y = tileY(lat, n) * 256 - 0.5; xs[k] = x; ys[k] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const tx0 = Math.floor((x0 - 1) / 256), tx1 = Math.floor((x1 + 2) / 256), ty0 = Math.floor((y0 - 1) / 256), ty1 = Math.floor((y1 + 2) / 256), list = [], noteFile = join(cache, "terrain", "sources.json"), notes = existsSync(noteFile) ? JSON.parse(readFileSync(noteFile, "utf8")) : {};
  for (let y = ty0; y <= ty1; y++) for (let x = tx0; x <= tx1; x++) list.push([x, y]);
  // where the tiles only know a height every 25 metres or more, a sheet that shows a small piece of land takes the sharper model
  const mid = [...list].sort((a, b) => Math.hypot(a[0] - (tx0 + tx1) / 2, a[1] - (ty0 + ty1) / 2) - Math.hypot(b[0] - (tx0 + tx1) / 2, b[1] - (ty0 + ty1) / 2))[0], nameAt = ([x, y]) => [((x % n) + n) % n, Math.min(n - 1, Math.max(0, y))]; if (W < 90) { const [x, y] = nameAt(mid); try { await tile(z, x, y, cache, notes); } finally { writeFileSync(noteFile, JSON.stringify(notes)); }
    if (source(String(notes[`${z}-${x}-${y}`]).split(",")[0].trim()).metres >= 25) { const net = [], many = Math.max(8, Math.ceil(W / 4)); for (let j = 0; j <= many; j++) for (let i = 0; i <= many; i++) net.push(P.from([(i / many - 0.5) * W, (0.5 - j / many) * H])); let at = null; try { at = await sharper(net, cache, AGENT, log); } catch (e) { log(`The sharper heights can't be had (${e.message}), so softer ones are used. Run this again later for sharper rock`); } if (at) { const a = Math.min(w, Math.ceil((W * 1000) / 13)), b = Math.max(2, Math.round((a * h) / w)), g = Grid.from(a, b, (i, j) => at(...P.from([(i / (a - 1) - 0.5) * W, (0.5 - j / (b - 1)) * H]))); return { h: a < w ? resize(g, w, h) : g, metres: 30, credits: ["Copernicus DEM"], points: Math.round((W * 1000) / 30), sharp: true }; } } }
  const big = new Grid((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256), todo = [...list], fresh = list.filter(([x, y]) => !notes[`${z}-${((x % n) + n) % n}-${y}`]).length; if (fresh) log(`Fetching ${fresh} elevation tiles`);
  try {
    await Promise.all(Array.from({ length: 6 }, async () => { for (let t; (t = todo.shift());) { const [x, y] = t, p = decodePng(await tile(z, ((x % n) + n) % n, Math.min(n - 1, Math.max(0, y)), cache, notes)).data, ox = (x - tx0) * 256, oy = (y - ty0) * 256; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const q = (j * 256 + i) * 4; big.d[(oy + j) * big.w + ox + i] = p[q] * 256 + p[q + 1] + p[q + 2] / 256 - 32768; } } }));
  } finally { writeFileSync(noteFile, JSON.stringify(notes)); }
  const g = Grid.from(w, h, () => 0); for (let k = 0; k < g.d.length; k++) g.d[k] = big.at(xs[k] - tx0 * 256, ys[k] - ty0 * 256);
  const used = list.map(([x, y]) => String(notes[`${z}-${((x % n) + n) % n}-${y}`]).split(",").map((s) => source(s.trim()))), first = used.map((u) => u[0].metres).sort((a, b) => a - b), metres = first[first.length >> 1], hollow = g.d.some((v) => v < -2);
  const credits = [...new Set(used.flatMap((u) => u.filter((s) => s.metres <= Math.max(metres, 30) || (hollow && s.credit === "NOAA")).map((s) => s.credit)))];
  return { h: g, metres: Math.max(metres, (156543.034 * Math.cos(frame.at[0] * rad)) / n), credits, points: Math.round((W * 1000) / Math.max(metres, 1)) };
}

/** Land data is grainy at its own spacing. Smooths by about that much, a little more on flat ground than on ridges. */
export function calm(g, cells) {
  const soft = blur(g, cells), softer = blur(g, cells * 2.6), out = new Grid(g.w, g.h);
  for (let j = 0, k = 0; j < g.h; j++) for (let i = 0; i < g.w; i++, k++) { const a = i ? k - 1 : k, b = i < g.w - 1 ? k + 1 : k, c = j ? k - g.w : k, d = j < g.h - 1 ? k + g.w : k, s = Math.hypot(softer.d[b] - softer.d[a], softer.d[d] - softer.d[c]), q = Math.min(1, s / 9); out.d[k] = softer.d[k] * (1 - q) + soft.d[k] * q; }
  return out;
}
export { Grid, blur, distance, resize };
