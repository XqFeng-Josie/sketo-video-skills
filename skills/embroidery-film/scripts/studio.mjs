// A page in the user's own Chrome, fed by a small local server. Everything that needs a canvas happens here:
// letters, logos and pictures become shapes, and the flat drawing of a piece is made.
import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { findChrome, launch, removeProfileSync } from "./chrome.mjs";

const TYPES = { ".html": "text/html; charset=utf-8", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".svg": "image/svg+xml" };
export class NoChrome extends Error {}

export async function openStudio({ width = 1600, height = 1000 } = {}) {
  const chrome = findChrome(); if (!chrome) throw new NoChrome("Google Chrome, Chromium or Edge is needed. Install one, or set CHROME_PATH to where it is.");
  const held = new Map(), server = createServer((req, res) => { const p = new URL(req.url, "http://x").pathname; if (p === "/") return res.writeHead(200, { "content-type": TYPES[".html"] }).end("<!doctype html><meta charset=utf-8><title>studio</title><body style='margin:0'>"); const h = held.get(p); if (h) return res.writeHead(200, { "content-type": h.type }).end(h.data); res.writeHead(404).end(); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r)); const origin = `http://127.0.0.1:${server.address().port}`, profile = mkdtempSync(join(tmpdir(), "stitch-")); let browser;
  try { browser = await launch({ chrome, profile, width, height, scale: 1 }); } catch (e) { server.close(); removeProfileSync(null, profile); throw e; }
  const { session } = browser; let n = 0; await session.send("Runtime.enable"); await session.send("Page.enable");
  const studio = {
    give(data, type) { const p = `/held/${++n}`; held.set(p, { data, type }); return origin + p; },
    file(path) { return studio.give(readFileSync(path), TYPES[extname(path).toLowerCase()] ?? "application/octet-stream"); },
    async run(fn, ...args) { const r = await session.send("Runtime.evaluate", { expression: `(${fn})(${args.map((a) => JSON.stringify(a)).join(",")})`, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
    /** Which of the computer's typefaces some words are really shown in: the names it answers to, the first for most of them. */
    async typeface(text, family, weight = 400) { const id = `t${++n}`; await studio.run("(o) => { const s = document.body.appendChild(document.createElement('span')); s.id = o.id; s.textContent = o.text; s.style.font = o.weight + ' 40px ' + o.family; s.getBoundingClientRect(); }", { id, text, family, weight }); await session.send("DOM.enable"); await session.send("CSS.enable"); const { root } = await session.send("DOM.getDocument"), { nodeId } = await session.send("DOM.querySelector", { nodeId: root.nodeId, selector: `#${id}` }), ask = async () => (await session.send("CSS.getPlatformFontsForNode", { nodeId })).fonts; let fonts = await ask(); for (let i = 0; i < 20 && !fonts.length; i++) { await new Promise((r) => setTimeout(r, 40)); fonts = await ask(); } /* it answers only once the words have been drawn */ await studio.run("(id) => document.getElementById(id).remove()", id); return fonts.sort((a, b) => b.glyphCount - a.glyphCount).map((f) => f.familyName).join(" and "); },
    close() { browser.close(); server.closeAllConnections?.(); server.close(); removeProfileSync(browser.proc, profile); },
  };
  await session.send("Page.navigate", { url: origin }); for (let i = 0; i < 100; i++) { await new Promise((r) => setTimeout(r, 50)); if (await studio.run("() => document.title === 'studio' && document.readyState === 'complete'").catch(() => false)) return studio; } throw new Error("Chrome never opened its page");
}

/**
 * The flat drawing: every stitch as a line in its color. Quick to make, so it is what one looks at while composing.
 * pictures: [{ sewn, colors, cloth, view: { x0, y0, x1, y1 }, w, title, grid }] on one sheet. Returns a PNG.
 */
export async function drawFlat(studio, pictures, { across = 1, back = "#ffffff" } = {}) {
  const data = studio.give(JSON.stringify(pictures.map((p) => ({ ...p, sewn: p.sewn.reduce((l, s) => (s.under ? l.splice(l.length - s.under, 0, s) : l.push(s), l), []).map((s) => [p.colors(s.thread), +s.r.toFixed(4), s.pts.flatMap(([x, y]) => [+x.toFixed(3), +y.toFixed(3)])]), colors: undefined }))), "application/json");
  const url = await studio.run(async function (src, across, back) {
    const list = await (await fetch(src)).json(), gap = 18, head = 30, sizes = list.map((p) => ({ w: p.w, h: Math.round((p.w * (p.view.y1 - p.view.y0)) / (p.view.x1 - p.view.x0)) })), rows = []; for (let i = 0; i < list.length; i += across) rows.push(sizes.slice(i, i + across));
    const W = Math.max(...rows.map((r) => r.reduce((a, s) => a + s.w + gap, gap))), H = rows.reduce((a, r) => a + Math.max(...r.map((s) => s.h)) + gap + (list[0].title ? head : 0), gap), c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"); g.fillStyle = back; g.fillRect(0, 0, W, H);
    const shade = (h, k) => { const v = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return `rgb(${v.map((q) => Math.round(k < 1 ? q * k : q + (255 - q) * (k - 1))).join(",")})`; }; let y = gap, i = 0;
    for (const r of rows) { let x = gap; for (const s of r) { const p = list[i++], k = s.w / (p.view.x1 - p.view.x0), top = y + (p.title ? head : 0); g.fillStyle = "#222"; g.font = "600 17px system-ui"; if (p.title) g.fillText(p.title, x, y + 20); g.save(); g.beginPath(); g.rect(x, top, s.w, s.h); g.clip(); g.fillStyle = p.cloth; g.fillRect(x, top, s.w, s.h); g.lineCap = "round"; g.lineJoin = "round";
      const X = (v) => x + (v - p.view.x0) * k, Y = (v) => top + (p.view.y1 - v) * k;
      if (p.grid) { g.font = "12px system-ui"; g.lineWidth = 1; for (let v = Math.ceil(p.view.x0); v <= p.view.x1; v++) { g.strokeStyle = v ? "rgba(128,128,128,.35)" : "rgba(128,128,128,.8)"; g.beginPath(); g.moveTo(X(v), top); g.lineTo(X(v), top + s.h); g.stroke(); g.fillStyle = "rgba(128,128,128,.95)"; g.fillText(v, X(v) + 3, top + 13); } for (let v = Math.ceil(p.view.y0); v <= p.view.y1; v++) { g.strokeStyle = v ? "rgba(128,128,128,.35)" : "rgba(128,128,128,.8)"; g.beginPath(); g.moveTo(x, Y(v)); g.lineTo(x + s.w, Y(v)); g.stroke(); g.fillText(v, x + 3, Y(v) - 3); } }
      if (p.ring) { g.strokeStyle = "rgba(120,90,50,.75)"; g.lineWidth = 5; g.beginPath(); p.ring.forEach(([a, b], j) => (j ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b)))); g.closePath(); g.stroke(); }
      for (const [col, rad, q] of p.sewn) { const w = Math.max(0.8, 2 * rad * k), line = (o) => { g.beginPath(); for (let j = 0; j < q.length; j += 2) (j ? g.lineTo : g.moveTo).call(g, X(q[j]) + o, Y(q[j + 1]) + o); g.stroke(); }; if (w > 2.2) { g.strokeStyle = shade(col, 0.72); g.lineWidth = w; line(0); g.strokeStyle = col; g.lineWidth = w * 0.72; line(-w * 0.06); g.strokeStyle = shade(col, 1.22); g.lineWidth = w * 0.26; line(-w * 0.16); } else { g.strokeStyle = shade(col, 0.9); g.lineWidth = w; line(0); } }
      g.restore(); x += s.w + gap; } y += Math.max(...r.map((s) => s.h)) + gap + (list[0].title ? head : 0); }
    return c.toDataURL("image/png");
  }, data, across, back);
  return Buffer.from(url.split(",")[1], "base64");
}
