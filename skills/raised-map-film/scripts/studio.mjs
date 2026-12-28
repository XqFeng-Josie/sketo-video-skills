// A page in the user's own Chrome, fed by a small local server. Everything with type in it is drawn here, on a canvas.
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";
import { FACES } from "./fonts.mjs";

export class NoChrome extends Error {}
const TYPES = { woff2: "font/woff2", woff: "font/woff", ttf: "font/ttf", otf: "font/otf" };

/** Runs in the page: paints a list of marks on a canvas and sends the PNG back. */
async function paint({ w, h, ground, back, marks, to, images = {} }) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); x.lineJoin = "round"; x.lineCap = "round";
  if (back) x.putImageData(new ImageData(new Uint8ClampedArray(await (await fetch(back)).arrayBuffer()), w, h), 0, 0); else if (ground) { x.fillStyle = ground; x.fillRect(0, 0, w, h); }
  const pictures = {}; for (const [k, src] of Object.entries(images)) { const i = new Image(); i.src = src; await i.decode(); pictures[k] = i; }
  const font = (m) => `${m.italic ? "italic " : ""}${m.weight ?? 400} ${m.size}px ${m.font}`, set = (m) => { x.font = font(m); x.letterSpacing = `${m.track ?? 0}px`; x.fontKerning = "normal"; };
  const path = (l, close) => { x.beginPath(); l.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); if (close) x.closePath(); }, taken = [], report = [];
  let slope = null; const calm = (b) => { if (!slope) return true; let sum = 0, n = 0; for (let j = Math.floor(b[1] / slope.cell); j * slope.cell < b[3]; j++) for (let i = Math.floor(b[0] / slope.cell); i * slope.cell < b[2]; i++) { const v = slope.v[j * slope.cols + i] ?? 99; if (v < 62) return false; sum += v; n++; } return sum / n > 89; };
  const free = (b) => b[0] > 0 && b[1] > 0 && b[2] < w && b[3] < h && !taken.some((t) => b[0] < t[2] && b[2] > t[0] && b[1] < t[3] && b[3] > t[1]);
  for (const m of marks) {
    x.globalAlpha = m.alpha ?? 1; x.globalCompositeOperation = m.blend ?? "source-over";
    if (m.do === "line") { path(m.at); x.strokeStyle = m.color; x.lineWidth = m.width; x.setLineDash(m.dash ?? []); x.lineCap = m.cap ?? "round"; x.stroke(); x.setLineDash([]); }
    else if (m.do === "area") { x.beginPath(); for (const r of m.rings) { r.forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); } if (m.color) { x.fillStyle = m.color; x.fill("evenodd"); } if (m.edge) { x.strokeStyle = m.edge; x.lineWidth = m.width; x.stroke(); } }
    else if (m.do === "rect") { if (m.color) { x.fillStyle = m.color; x.fillRect(...m.box); } if (m.edge) { x.strokeStyle = m.edge; x.lineWidth = m.width; x.setLineDash(m.dash ?? []); x.strokeRect(...m.box); x.setLineDash([]); } }
    else if (m.do === "image") x.drawImage(pictures[m.src], ...m.box);
    else if (m.do === "dot") { x.beginPath(); x.arc(m.at[0], m.at[1], m.r, 0, 7); if (m.color) { x.fillStyle = m.color; x.fill(); } if (m.edge) { x.strokeStyle = m.edge; x.lineWidth = m.width; x.stroke(); } }
    else if (m.do === "keep") taken.push(m.box);
    else if (m.do === "slope") slope = m;
    else if (m.do === "text") { // one line of type, set where it is told; `fit` shrinks it to a width
      set(m); let s = m.size; const wide = () => x.measureText(m.text).width - (m.track ?? 0); if (m.fit && wide() > m.fit) { s = (m.size * m.fit) / wide(); x.font = font({ ...m, size: s }); x.letterSpacing = `${((m.track ?? 0) * s) / m.size}px`; }
      x.save(); x.translate(m.at[0], m.at[1]); if (m.turn) x.rotate(m.turn); x.fillStyle = m.color; x.textAlign = m.align ?? "left"; x.textBaseline = m.base ?? "alphabetic"; x.fillText(m.text, 0, 0); const q = x.measureText(m.text); x.restore();
      report.push({ id: m.id, size: s, width: q.width, up: q.actualBoundingBoxAscent, down: q.actualBoundingBoxDescent, left: q.actualBoundingBoxLeft, right: q.actualBoundingBoxRight });
    } else if (m.do === "name") { // a name on the map: tries its places in turn, then a little smaller, and gives way to whatever is there already. One the story needs is printed even on a slope
      for (const [k, steep] of m.must ? [[1], [0.82], [0.68], [0.82, true], [0.6, true]] : m.mark === "town" ? [[1], [0.82], [0.68]] : [[1]]) if (name({ ...m, size: m.size * k, r: m.r && m.r * Math.sqrt(k) }, steep)) break;
    }
  }
  function name(m, steep) {
    set(m); const lines = m.text.split("\n"), tw = Math.max(...lines.map((l) => x.measureText(l).width)), lh = m.size * 1.02, th = lh * (lines.length - 1) + m.size * 0.74, pad = m.size * (m.pad ?? 0.22);
    const spots = m.over ? [[-tw / 2, th / 2]] : [m.gap ?? 0, ...(m.clear ? [m.clear] : [])].flatMap((g) => [[g, m.size * 0.3], [-g - tw, m.size * 0.3], [-tw / 2, -g], [-tw / 2, g + th], [g * 0.8, -g * 0.6], [-g * 0.8 - tw, -g * 0.6]]); // clear: the way round a pin that stands there
    for (const [dx, dy] of spots) { const b = [m.at[0] + dx - pad, m.at[1] + dy - th - pad, m.at[0] + dx + tw + pad, m.at[1] + dy + pad]; if (!free(b) || (!steep && !calm(b))) continue; taken.push(b); if (m.r) taken.push([m.at[0] - m.r, m.at[1] - m.r, m.at[0] + m.r, m.at[1] + m.r]);
      if (m.mark === "peak") { const r = m.r; x.fillStyle = m.color; x.beginPath(); x.moveTo(m.at[0], m.at[1] - r); x.lineTo(m.at[0] + r * 0.95, m.at[1] + r * 0.7); x.lineTo(m.at[0] - r * 0.95, m.at[1] + r * 0.7); x.fill(); } else if (m.mark === "town") { x.fillStyle = m.ground; x.strokeStyle = m.color; x.lineWidth = m.r * 0.5; x.beginPath(); x.arc(m.at[0], m.at[1], m.r * 0.8, 0, 7); x.fill(); x.stroke(); }
      x.textAlign = "left"; x.textBaseline = "alphabetic"; lines.forEach((l, i) => { const px = m.at[0] + dx + (dx < -tw * 0.7 ? tw - x.measureText(l).width : m.over || dx === -tw / 2 ? (tw - x.measureText(l).width) / 2 : 0), py = m.at[1] + dy - th + m.size * 0.74 + i * lh; if (m.halo) { x.strokeStyle = m.halo; x.lineWidth = m.size * 0.16; x.globalAlpha = 0.75; x.strokeText(l, px, py); x.globalAlpha = 1; } x.fillStyle = m.color; x.fillText(l, px, py); }); report.push({ id: m.id, name: m.text, at: b }); return true; } return false;
  }
  const blob = await new Promise((r) => c.toBlob(r, "image/png")); await fetch(to, { method: "POST", body: blob }); return report;
}

export async function openStudio() {
  const chrome = findChrome(); if (!chrome) throw new NoChrome("Google Chrome, Chromium or Edge is needed to draw the type. Install one, or set CHROME_PATH to where it is.");
  const held = new Map(), got = new Map(); let n = 0;
  const server = createServer((q, r) => {
    const path = new URL(q.url, "http://x").pathname;
    if (q.method === "POST") { const c = []; q.on("data", (d) => c.push(d)); q.on("end", () => { got.set(path, Buffer.concat(c)); r.writeHead(204).end(); }); return; }
    if (path === "/") return r.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html><meta charset=utf-8><title>map</title><body>");
    const h = held.get(path); return h ? r.writeHead(200, { "content-type": h.type }).end(h.data) : r.writeHead(404).end();
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  const site = `http://127.0.0.1:${server.address().port}`, profile = mkdtempSync(join(tmpdir(), "raised-map-")); let br;
  try { br = await launch({ chrome, profile, width: 800, height: 600, scale: 1, startSeconds: 60 }); } catch (e) { server.close(); removeProfileSync(null, profile); throw new NoChrome(`Chrome didn't start: ${e.message}`); }
  const X = br.session; await X.send("Runtime.enable"); await X.send("Page.enable"); await X.send("Page.navigate", { url: `${site}/` });
  for (let i = 0; i < 200; i++) { if (await X.evaluate("document.readyState === 'complete' && location.protocol === 'http:'").catch(() => false)) break; await new Promise((r) => setTimeout(r, 50)); }
  const give = (data, type) => { const p = `/held/${++n}`; held.set(p, { data, type }); return p; }, run = (fn, ...a) => X.evaluate(`(${fn})(${a.map((v) => JSON.stringify(v)).join(",")})`), loaded = new Set();
  return {
    /** Loads typefaces by the names in fonts.mjs, or a user's own file as { family, file }. */
    async fonts(list) {
      for (const f of list) {
        const faces = typeof f === "string" ? FACES[f].files.map((x) => ({ family: FACES[f].family, ...x })) : [{ ...f, weight: "100 900" }];
        for (const q of faces) { const id = `${q.family}/${q.style ?? "normal"}/${q.file}`; if (loaded.has(id)) continue; if (!existsSync(q.file)) throw new Error(`The font file ${q.file} isn't there`); const url = give(readFileSync(q.file), TYPES[q.file.split(".").pop().toLowerCase()] ?? "font/ttf");
          await run(async (fam, src, d) => { const x = new FontFace(fam, `url(${src})`, d); await x.load(); document.fonts.add(x); }, q.family, url, { weight: q.weight ?? "400", style: q.style ?? "normal" }).catch((e) => { throw new Error(`The font ${q.file} can't be read: ${e.message.split("\n")[0]}`); }); loaded.add(id); }
      }
    },
    /** Draws marks on a canvas of w × h, over raw RGBA pixels if given. Returns the PNG and what the type measures. */
    async picture({ w, h, ground, pixels, marks, images = {} }) { const kept = Object.fromEntries(Object.entries(images).map(([k, i]) => [k, i.url ??= give(i.data, i.type)])), back = pixels && give(Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength), "application/octet-stream"), to = `/took/${++n}`, said = await run(paint, { w, h, ground, back, marks, to, images: kept }); if (back) held.delete(back); const png = got.get(to); got.delete(to); return { png, said }; },
    /** How wide some lines are at 100 pixels, for choosing sizes. */
    measure: (lines) => run((l) => { const x = document.createElement("canvas").getContext("2d"); return l.map((m) => { x.font = `${m.italic ? "italic " : ""}${m.weight ?? 400} 100px ${m.font}`; x.letterSpacing = `${(m.track ?? 0) * 100}px`; const q = x.measureText(m.text); return { width: q.width / 100, up: q.actualBoundingBoxAscent / 100, down: q.actualBoundingBoxDescent / 100 }; }); }, lines),
    close() { br.close(); server.closeAllConnections?.(); server.close(); removeProfileSync(br.proc, profile); },
  };
}
